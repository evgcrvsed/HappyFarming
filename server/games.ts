// Мини-игры на двоих: столы, за которыми сидят игроки, приглашения и ходы. Игра живёт здесь. В сапёре страницам уходит только то, что на поле уже открыто.
import { randomBytes } from 'node:crypto';
import { isLevel, type Level } from '../shared/duel.ts';
import { begin, isDuel, revive, settle, type DuelTable, type Party } from '../shared/duels.ts';
import { cleanSay } from '../shared/live.ts';
import { Field, isSize, type MinesTable } from '../shared/mines.ts';
import { across, took, type Call, type Game, type Mate, type Result, type Seat, type Side, type Table } from '../shared/table.ts';
import { isGrid } from '../shared/xo.ts';
import type { Who } from './auth.ts';
import * as db from './db.ts';
import { known, live, now, send, type Live } from './farms.ts';
import { present, type Card } from './guests.ts';

/** Сколько секунд ждём ответа на приглашение. */
const ASK = 60;
/** Сколько секунд место за столом ждёт того, у кого пропала связь. Партию, где ходят по очереди, можно отложить на три дня, и доигранную без друга он тоже должен увидеть. А доигранную с Иваном беречь незачем. */
const patience = ({ match: m }: Pick<Room, 'match'>) => m && !(m.ivan && m.phase === 'over') ? 3 * 86400 : 300;
/** gone - когда пропала связь, 0 - игрок здесь. card - каким его видели последний раз. */
interface Sit { id: number; side: Seat['side']; card: Card; dug: number; prize: number; gone: number }
/** Приглашение: кто позвал, сколько его ждать и кто будет ходить первым. */
interface Ask { by: number; till: number; white?: Side }
/** За столом либо поле сапёра, либо партия, где ходят по очереди. tally - сколько партий выиграла каждая сторона, пока за столом те же двое и та же игра. */
interface Room { id: string; v: number; round: number; field: Field | null; match: Party | null; tally: Record<Side, number>; sits: Sit[]; calls: Map<number, Ask>; last?: MinesTable['last'] }
const rooms = new Map<string, Room>();
/** За каким столом игрок. Больше чем за одним никто не сидит. */
const at = new Map<number, Room>();
/** Последние итоги каждого. Связь моргнула как раз в ту минуту, а друг уже начал новую игру: о награде страница узнает, когда вернётся. */
const results = new Map<number, Result[]>();

const tell = (id: number, d: unknown) => { const l = live.get(id); if (l?.res) send(l.res, 'game', d); };
function seat(s: Sit): Seat {
  const l = live.get(s.id);
  if (l) s.card = l.card;
  return { ...s.card, side: s.side, dug: s.dug, ...(s.prize ? { prize: s.prize } : {}), state: !present(l) ? 'off' : l.away ? 'away' : 'here' };
}
function table(r: Room): Table {
  const base = { id: r.id, v: r.v, round: r.round, seats: r.sits.map(seat), calls: [...r.calls.keys()].map(id => live.get(id)?.card.login ?? '').filter(Boolean) };
  if (r.match) {
    const { match: m, tally } = r, { white, phase, winner, ivan, ask, t0, t1 } = m, all = { ...base, moves: m.moves.join(' '), white, phase, winner, ivan, t0, t1, tally, ...(ask ? { ask } : {}) };
    return { ...all, game: m.game, end: m.end, ...(m.game === 'xo' ? { size: m.size } : {}) } as DuelTable;
  }
  const f = r.field!, { size, left, hearts, phase, t0, t1 } = f;
  return { ...base, game: 'mines', size, cells: f.view(), left, hearts, phase, t0, t1, ...(r.last ? { last: r.last } : {}) };
}
let dirty = false, stored = 0;
/** За столом что-то изменилось: рассказываем всем, кто за ним сидит. */
function changed(r: Room) { dirty = true; r.v++; const t = table(r); for (const s of r.sits) tell(s.id, { table: t }); }
/** На столе новая партия: позванные видят, во что их теперь зовут. */
function recall(r: Room) { for (const [k, c] of r.calls) { c.white = r.match?.white; tell(k, { call: callOf(r, c) }); } }
/** Позванных больше не ждём: плашка с приглашением у них исчезает. */
function hush(r: Room, id?: number) { for (const k of id === undefined ? [...r.calls.keys()] : [id]) if (r.calls.delete(k)) tell(k, { off: r.id }); }

function leave(id: number) {
  const r = at.get(id);
  if (!r) return;
  const pal = r.sits.find(s => s.id !== id);
  // недоигранная партия: победил тот, кто остался. Если его самого нет на связи, партия просто закончилась
  if (pal && r.match?.phase === 'play') { r.match.stop('left', present(live.get(pal.id)) ? pal.side : '', now()); if (r.match.winner) { done(r); tell(id, { results: results.get(id) }); } }
  at.delete(id); r.sits = r.sits.filter(s => s.id !== id);
  if (r.sits.length) changed(r); else { hush(r); rooms.delete(r.id); dirty = true; }
}
/** Игра закончилась: она засчитана всем, кто сейчас за столом. */
function done(r: Room) {
  const { match: m } = r, key = `${r.id}/${r.round}`;
  if (m?.winner) r.tally[m.winner]++;
  for (const s of r.sits) {
    s.prize = m || r.sits.length < 2 ? 1 : 2;
    results.set(s.id, [...results.get(s.id) ?? [], m ? { key, sec: took(m), ...settle(m, s.side) } : { key, sec: took(r.field!), game: 'mines' as const, size: r.field!.size, prize: s.prize }].slice(-5));
  }
}
function sit(id: number, l: Live, r: Room) {
  leave(id); r.tally = { a: 0, b: 0 };
  r.sits.push({ id, side: r.sits.some(s => s.side === 'a') ? 'b' : 'a', card: l.card, dug: 0, prize: 0, gone: 0 }); at.set(id, r);
}
/** Кто ходит первым в следующей партии: доиграли эту - меняемся. */
const next = (m: Party): Side => m.phase === 'over' ? across(m.white) : m.white;
/** Новая игра за столом. Во что играть и кто ходит первым, выбирает side, который её начал. Если он не сказал, игра остаётся прежней, а белые и чёрные, крестики и нолики меняются. */
function deal(r: Room, side: Side, b: Record<string, unknown>) {
  const was = r.match, old: Game = was?.game ?? 'mines', game: Game = b.game === 'mines' || isDuel(b.game) ? b.game : old;
  r.round++; r.last = undefined; for (const s of r.sits) s.dug = s.prize = 0;
  const ivan: Level = r.sits.length > 1 ? 0 : isLevel(b.ivan) ? b.ivan : was?.ivan ?? 0;
  if (game !== old || !ivan !== !was?.ivan) r.tally = { a: 0, b: 0 };
  if (game === 'mines') { r.field = new Field(isSize(b.size) ? b.size : r.field?.size ?? 's'); r.match = null; return; }
  const white = b.color === 'w' ? side : b.color === 'b' ? across(side) : was && b.color === undefined ? next(was) : Math.random() < .5 ? 'a' : 'b';
  r.match = begin(game, white, ivan, isGrid(b.size) ? b.size : was?.game === 'xo' ? was.size : 's'); r.field = null;
}
function open(id: number, l: Live, b: Record<string, unknown>): Room {
  const r: Room = { id: randomBytes(9).toString('base64url'), v: 0, round: 0, field: null, match: null, tally: { a: 0, b: 0 }, sits: [], calls: new Map() };
  sit(id, l, r); deal(r, 'a', b); rooms.set(r.id, r);
  return r;
}
function callOf(r: Room, { by, white }: Ask, l?: Card): Call {
  const s = r.sits.find(s => s.id === by) ?? r.sits[0], c = l ?? s.card, who = { room: r.id, from: c.login, look: c.look };
  if (!r.match) return { ...who, game: 'mines', size: r.field!.size };
  const first = (white ?? next(r.match)) !== s.side;
  return r.match.game === 'xo' ? { ...who, game: 'xo', size: r.match.size, white: first } : { ...who, game: r.match.game, white: first };
}
/** С кем игрок сейчас играет. Отложенная партия не в счёт: пока друга нет, можно позвать и другого. */
const palOf = (id: number) => at.get(id)?.sits.find(s => s.id !== id && present(live.get(s.id)))?.card.login ?? '';

/** Не чаще двадцати дел в секунду, с запасом на сорок разом: быстрее нажимает только сломанная страница. */
const pace = new Map<number, { n: number; t: number }>();
function brisk(id: number, t: number) { const p = pace.get(id) ?? { n: 40, t }; p.n = Math.min(40, p.n + (t - p.t) * 20) - 1; p.t = t; pace.set(id, p); if (p.n < 0) { p.n = 0; return false; } return true; }
/** Кого и когда звали: одного и того же человека подряд не дёргаем, а после отказа ждём подольше. */
const rang = new Map<string, number>();

/** no - почему не вышло. Стол приходит и тогда: пока игрок ждал ответа, на нём могло что-то измениться. */
export type Played = { table: Table | null; no?: string } | { taken: true } | Record<string, never>;
/** Всё, что игрок делает в мини-играх: сесть за стол, позвать, ответить, походить, сказать, уйти. */
export async function play(who: Who, b: Record<string, unknown>): Promise<Played> {
  const l = await known(who, b.lease), { id } = who, t = now();
  if (!l) return { taken: true };
  const no = (text: string) => ({ no: text, table: at.has(id) ? table(at.get(id)!) : null }), room = typeof b.room === 'string' ? rooms.get(b.room) : undefined;
  if (!brisk(id, t) && b.act !== 'quit') return b.act === 'at' ? {} : no('Слишком быстро. Подожди немного');
  const r = at.get(id), me = r?.sits.find(s => s.id === id), f = r?.field, m = r?.match, i = Number.isInteger(b.i) ? b.i as number : -1;
  const others = (d: unknown) => { for (const s of r?.sits ?? []) if (s.id !== id) tell(s.id, d); };
  switch (b.act) {
    case 'open': open(id, l, b); break;
    case 'call': {
      const [to, h] = [...live].find(([, q]) => q.card.login === b.to && present(q)) ?? [];
      if (!to || !h || to === id) return no('Этот игрок уже вышел из игры');
      if (r?.sits.some(s => s.id === to)) break;
      if (r && r.sits.length > 1) return no('За столом уже двое');
      if (palOf(to)) return no(`${h.card.login} уже играет с другом`);
      if (t - (rang.get(`${id} ${to}`) ?? -99) < 8) return no('Звать снова пока рано. Подожди немного');
      const q = r ?? open(id, l, b);
      if (r && (f ? f.over : m!.phase === 'over' && !m!.ivan)) { deal(r, me!.side, { size: b.size }); recall(r); }          // зовут с доигранного стола: на нём сразу новая партия
      const c: Ask = { by: id, till: t + ASK, white: q.match ? next(q.match) : undefined };
      rang.set(`${id} ${to}`, t); q.calls.set(to, c); tell(to, { call: callOf(q, c, l.card) }); changed(q);
      break;
    }
    case 'uncall': if (r) { const to = [...r.calls.keys()].find(k => live.get(k)?.card.login === b.to); if (to) { hush(r, to); changed(r); } } break;
    case 'join': {
      if (!room?.calls.has(id) || room.sits.length > 1) { if (room) hush(room, id); return no('Приглашение уже не действует'); }
      const { white } = room.calls.get(id)!; room.calls.delete(id); hush(room); sit(id, l, room);
      if (room.match && (room.match.ivan || room.match.phase === 'over')) deal(room, white ?? 'a', { color: white && 'w' });          // с другом начинаем новую партию, и фигуры у него те, какие обещали
      changed(room); break;
    }
    case 'no': { const c = room?.calls.get(id); if (room && c) { room.calls.delete(id); rang.set(`${c.by} ${id}`, t + 22); for (const s of room.sits) tell(s.id, { no: l.card.login }); changed(room); } break; }
    case 'quit': leave(id); break;
    // оба разом нажали «Ещё раз»: второе нажатие лишнее. А если выбрали другое поле, игру или уровень, важен последний выбор. Поле выбирали для той игры, что была на столе (of), другой оно не подходит
    case 'again': if (me && (b.round === undefined || b.round === r!.round || b.game !== undefined || b.size !== undefined && b.of === (m?.game ?? 'mines') || b.ivan !== undefined) && (f ? f.over || f.phase === 'new' : m!.phase !== 'play' || r!.sits.length < 2 && !m!.ivan)) {
      deal(r!, me.side, b); if (r!.match?.ivan) hush(r!);
      recall(r!); changed(r!);
    } break;
    case 'dig': {
      if (b.first === true && f?.phase !== 'new') break;                               // двое копнули первыми разом: поляна уже открыта, и под вторым нажатием могла бы оказаться жаба
      const d = me && f && f.open[i] === (b.near === true) && f.dig(i, t);          // near - нажали на цифру. Без него клетку мог мгновением раньше открыть друг, и второе нажатие лишнее
      if (!d) break;
      me.dug += d.dug; r!.last = { side: me.side, i, act: d.hit ? 'hit' : 'dig' };
      if (f!.phase === 'won') done(r!);
      changed(r!); break;
    }
    case 'flag': if (me && f?.mark(i, me.side, typeof b.on === 'boolean' ? b.on : undefined)) { r!.last = { side: me.side, i, act: 'flag' }; changed(r!); } break;
    // Игры, где ходят по очереди. n - сколько ходов было на доске, когда игрок пошёл: если их уже больше или меньше, ход сделан по старой доске. За Ивана думает и ходит страница игрока
    case 'move': if (me && m && b.n === m.moves.length && typeof b.m === 'string' && m.play(b.ivan === true && m.ivan ? across(me.side) : me.side, b.m, t)) { if (m.phase as string === 'over') done(r!); changed(r!); } break;
    case 'resign': if (me && m?.phase === 'play' && (m.ivan || r!.sits.length > 1)) { m.stop('resign', across(me.side), t); done(r!); changed(r!); } break;
    case 'ask': {
      const what = b.what === 'draw' ? 'draw' : 'back';
      if (!me || m?.phase !== 'play' || what === 'back' && !m.spare(me.side)) break;
      if (r!.sits.length < 2) { if (what === 'back' && m.back(me.side)) changed(r!); break; }          // Иван всегда разрешает вернуть ход, а ничьих не предлагает
      if (m.ask && m.ask.side !== me.side) { if (m.ask.what !== what || what !== 'draw') break; m.stop('agreed', '', t); done(r!); }      // оба предложили ничью
      else { if (m.refused.includes(me.side + what)) return no('Друг только что отказал. Спросить снова можно после следующего хода'); m.ask = { side: me.side, what }; }
      changed(r!); break;
    }
    case 'answer': {
      const q = m?.ask;
      if (!me || !m || !q || q.side === me.side || b.what !== q.what || b.n !== m.moves.length) break;          // ответили на прежний вопрос, а на столе уже другой
      m.ask = undefined;
      if (b.yes !== true) { m.refused.push(q.side + q.what); others({ nope: q.what, who: l.card.login }); }
      else if (q.what === 'back') m.back(q.side);
      else { m.stop('agreed', '', t); done(r!); }
      changed(r!); break;
    }
    case 'at': if (me) others({ at: i, side: me.side }); return {};
    case 'say': { const text = [...cleanSay(b.text)].slice(0, 90).join(''); if (me && text) others({ say: text, who: l.card.login }); return {}; }
    default: return no('Непонятный ход');
  }
  const n = at.get(id);
  return { table: n ? table(n) : null };
}

/** Кого можно позвать: все, кто сейчас в игре. */
export const mates = (user: number): Mate[] => [...live].filter(([id, l]) => id !== user && present(l)).map(([id, l]) => {
  const { login, look, level } = l.card;
  return { login, look, level, away: l.away, busy: palOf(id) };
}).sort((a, b) => Number(a.away) - Number(b.away) || a.login.localeCompare(b.login, 'ru'));

/** Страница подключилась: за каким она столом, кто её зовёт и чем кончилась последняя игра. */
export function hello(id: number): { table: Table | null; calls: Call[]; results?: Result[] } {
  const r = at.get(id), me = r?.sits.find(s => s.id === id);
  if (me && live.get(id)?.res) { me.gone = 0; changed(r!); }                  // сосед видит, что я здесь: до этого у меня могла быть пропавшая связь или свёрнутая игра на другом устройстве
  return { table: r ? table(r) : null, calls: [...rooms.values()].filter(q => q.calls.has(id)).map(q => callOf(q, q.calls.get(id)!)), results: results.get(id) };
}
/** Игрок свернул игру, вернулся или сменил имя: это увидят и сосед по столу, и те, кто его ждёт. */
export function seen(id: number) { for (const r of rooms.values()) if (r === at.get(id) || r.calls.has(id)) changed(r); }
/** Связь закрылась. Перезагрузка страницы не считается: ждём столько же, сколько и на ферме. */
export function gone(id: number) {
  setTimeout(() => { const r = at.get(id), me = r?.sits.find(s => s.id === id); if (me && !me.gone && !present(live.get(id))) { me.gone = now(); changed(r!); } }, 7200).unref();
}
/** Раз в несколько секунд: на приглашение не ответили, или игрок пропал надолго. */
function tidy() {
  const t = now();
  for (const r of rooms.values()) {
    const late = [...r.calls].filter(([, c]) => c.till < t).map(([id]) => id);
    for (const id of late) { hush(r, id); for (const s of r.sits) tell(s.id, { late: live.get(id)?.card.login ?? '' }); }
    if (late.length) changed(r);
    for (const s of r.sits) if (s.gone && t - s.gone > patience(r)) leave(s.id);
  }
  for (const [k, at] of rang) if (t - at > 60) rang.delete(k);
  if (dirty && t - stored > 9) sleep().catch(e => console.error('мини-игры не сохранены:', e.message));      // отложенная партия не должна пропасть, даже если выключат свет
}

// Обновление игры перезапускает сервер: столы пережидают его в базе, и начатая игра не пропадает.
const KEPT = 1;
export function sleep() { dirty = false; stored = now(); return db.keep('games', { v: KEPT, t: stored, results: [...results], rooms: [...rooms.values()].map(r => ({ ...r, calls: [] })) }); }
export async function wake() {
  setInterval(tidy, 5000).unref();
  try {
    const d = await db.kept('games') as { v: number; t: number; results?: [number, Result[]][]; rooms: Room[] } | undefined, t = now();
    if (d?.v !== KEPT) return;
    for (const [id, list] of d.results ?? []) results.set(id, list);
    for (const q of d.rooms) {      // v с запасом: если сервер упал, страницы видели столы новее сохранённых, а верить теперь надо этим
      if (t - d.t > patience(q) + 600) continue;
      const r: Room = { ...q, v: q.v + 1e6, field: q.field && Object.assign(new Field(q.field.size), q.field), match: q.match && revive(q.match), tally: q.tally ?? { a: 0, b: 0 }, calls: new Map() };
      rooms.set(r.id, r); for (const s of r.sits) { s.gone ||= t; at.set(s.id, r); }
    }
    dirty = true;                                                                // чего уже не ждём, из базы тоже уйдёт
  } catch (e) { console.error('мини-игры не восстановлены:', (e as Error).message); }
}
