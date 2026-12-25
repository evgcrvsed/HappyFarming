// Мини-игры на двоих: столы, за которыми сидят игроки, приглашения и ходы. Поле живёт здесь, страницам уходит только то, что на нём уже открыто.
import { randomBytes } from 'node:crypto';
import { cleanSay } from '../shared/live.ts';
import { Field, isSize, took, type Call, type Mate, type Seat, type Size, type Table, type Win } from '../shared/mines.ts';
import type { Who } from './auth.ts';
import * as db from './db.ts';
import { known, live, now, send, type Live } from './farms.ts';
import { present, type Card } from './guests.ts';

/** Сколько секунд ждём ответа на приглашение и сколько место за столом ждёт того, у кого пропала связь. */
const ASK = 60, BACK = 300;
/** gone - когда пропала связь, 0 - игрок здесь. card - каким его видели последний раз. */
interface Sit { id: number; side: Seat['side']; card: Card; dug: number; prize: number; gone: number }
interface Room { id: string; v: number; round: number; field: Field; sits: Sit[]; calls: Map<number, { by: number; till: number }>; last?: Table['last'] }
const rooms = new Map<string, Room>();
/** За каким столом игрок. Больше чем за одним никто не сидит. */
const at = new Map<number, Room>();
/** Последняя победа каждого. Связь моргнула как раз в ту минуту, а друг уже начал новую игру: о награде страница узнает, когда вернётся. */
const wins = new Map<number, Win>();

const tell = (id: number, d: unknown) => { const l = live.get(id); if (l?.res) send(l.res, 'game', d); };
function seat(s: Sit): Seat {
  const l = live.get(s.id);
  if (l) s.card = l.card;
  return { ...s.card, side: s.side, dug: s.dug, ...(s.prize ? { prize: s.prize } : {}), state: !present(l) ? 'off' : l.away ? 'away' : 'here' };
}
function table(r: Room): Table {
  const { size, left, hearts, phase, t0, t1 } = r.field;
  return { id: r.id, v: r.v, round: r.round, size, cells: r.field.view(), left, hearts, phase, t0, t1, seats: r.sits.map(seat), calls: [...r.calls.keys()].map(id => live.get(id)?.card.login ?? '').filter(Boolean), ...(r.last ? { last: r.last } : {}) };
}
/** За столом что-то изменилось: рассказываем всем, кто за ним сидит. */
function changed(r: Room) { r.v++; const t = table(r); for (const s of r.sits) tell(s.id, { table: t }); }
/** Позванных больше не ждём: плашка с приглашением у них исчезает. */
function hush(r: Room, id?: number) { for (const k of id === undefined ? [...r.calls.keys()] : [id]) if (r.calls.delete(k)) tell(k, { off: r.id }); }

function leave(id: number) {
  const r = at.get(id);
  if (!r) return;
  at.delete(id); r.sits = r.sits.filter(s => s.id !== id);
  if (r.sits.length) changed(r); else { hush(r); rooms.delete(r.id); }
}
function sit(id: number, l: Live, r: Room) {
  leave(id);
  r.sits.push({ id, side: r.sits.some(s => s.side === 'a') ? 'b' : 'a', card: l.card, dug: 0, prize: 0, gone: 0 }); at.set(id, r);
}
function open(id: number, l: Live, size: Size): Room {
  const r: Room = { id: randomBytes(9).toString('base64url'), v: 0, round: 1, field: new Field(size), sits: [], calls: new Map() };
  sit(id, l, r); rooms.set(r.id, r);
  return r;
}
const callOf = (r: Room, by: number, l?: Card): Call => { const c = l ?? r.sits.find(s => s.id === by)?.card ?? r.sits[0].card; return { room: r.id, from: c.login, look: c.look, size: r.field.size }; };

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
  const r = at.get(id), me = r?.sits.find(s => s.id === id), size = isSize(b.size) ? b.size : r?.field.size ?? 's', i = Number.isInteger(b.i) ? b.i as number : -1;
  const others = (d: unknown) => { for (const s of r?.sits ?? []) if (s.id !== id) tell(s.id, d); };
  switch (b.act) {
    case 'open': open(id, l, size); break;
    case 'call': {
      const [to, h] = [...live].find(([, q]) => q.card.login === b.to && present(q)) ?? [];
      if (!to || !h || to === id) return no('Этот игрок уже вышел из игры');
      if (r?.sits.some(s => s.id === to)) break;
      if (r && r.sits.length > 1) return no('За столом уже двое');
      if ((at.get(to)?.sits.length ?? 0) > 1) return no(`${h.card.login} уже играет с другом`);
      if (t - (rang.get(`${id} ${to}`) ?? -99) < 8) return no('Звать снова пока рано. Подожди немного');
      const q = r ?? open(id, l, size);
      rang.set(`${id} ${to}`, t); q.calls.set(to, { by: id, till: t + ASK }); tell(to, { call: callOf(q, id, l.card) }); changed(q);
      break;
    }
    case 'uncall': if (r) { const to = [...r.calls.keys()].find(k => live.get(k)?.card.login === b.to); if (to) { hush(r, to); changed(r); } } break;
    case 'join': {
      if (!room?.calls.has(id) || room.sits.length > 1) { if (room) hush(room, id); return no('Приглашение уже не действует'); }
      room.calls.delete(id); hush(room); sit(id, l, room); changed(room);
      break;
    }
    case 'no': { const c = room?.calls.get(id); if (room && c) { room.calls.delete(id); rang.set(`${c.by} ${id}`, t + 22); for (const s of room.sits) tell(s.id, { no: l.card.login }); changed(room); } break; }
    case 'quit': leave(id); break;
    case 'again': if (r && (r.field.over || r.field.phase === 'new')) { r.field = new Field(size); r.round++; r.last = undefined; for (const s of r.sits) s.dug = s.prize = 0; changed(r); } break;
    case 'dig': {
      if (b.first === true && r?.field.phase !== 'new') break;                               // двое копнули первыми разом: поляна уже открыта, и под вторым нажатием могла бы оказаться жаба
      const d = me && r!.field.open[i] === (b.near === true) && r!.field.dig(i, t);          // near - нажали на цифру. Без него клетку мог мгновением раньше открыть друг, и второе нажатие лишнее
      if (!d) break;
      me.dug += d.dug; r!.last = { side: me.side, i, act: d.hit ? 'hit' : 'dig' };
      if (r!.field.phase === 'won') for (const s of r!.sits) { s.prize = r!.sits.length > 1 ? 2 : 1; wins.set(s.id, { key: `${r!.id}/${r!.round}`, size: r!.field.size, sec: took(r!.field), prize: s.prize }); }
      changed(r!); break;
    }
    case 'flag': if (me && r!.field.mark(i, me.side, typeof b.on === 'boolean' ? b.on : undefined)) { r!.last = { side: me.side, i, act: 'flag' }; changed(r!); } break;
    case 'at': if (me) others({ at: i, side: me.side }); return {};
    case 'say': { const text = [...cleanSay(b.text)].slice(0, 90).join(''); if (me && text) others({ say: text, who: l.card.login }); return {}; }
    default: return no('Непонятный ход');
  }
  const n = at.get(id);
  return { table: n ? table(n) : null };
}

/** Кого можно позвать: все, кто сейчас в игре. */
export const mates = (user: number): Mate[] => [...live].filter(([id, l]) => id !== user && present(l)).map(([id, l]) => {
  const { login, look, level } = l.card, sits = at.get(id)?.sits ?? [];
  return { login, look, level, away: l.away, busy: sits.length > 1 ? sits.find(s => s.id !== id)!.card.login : '' };
}).sort((a, b) => Number(a.away) - Number(b.away) || a.login.localeCompare(b.login, 'ru'));

/** Страница подключилась: за каким она столом, кто её зовёт и какой была последняя победа. */
export function hello(id: number): { table: Table | null; calls: Call[]; won?: Win } {
  const r = at.get(id), me = r?.sits.find(s => s.id === id);
  if (me && live.get(id)?.res) { me.gone = 0; changed(r!); }                  // сосед видит, что я здесь: до этого у меня могла быть пропавшая связь или свёрнутая игра на другом устройстве
  return { table: r ? table(r) : null, calls: [...rooms.values()].filter(q => q.calls.has(id)).map(q => callOf(q, q.calls.get(id)!.by)), won: wins.get(id) };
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
    for (const s of r.sits) if (s.gone && t - s.gone > BACK) leave(s.id);
  }
  for (const [k, at] of rang) if (t - at > 60) rang.delete(k);
}

// Обновление игры перезапускает сервер: столы пережидают его в базе, и начатая игра не пропадает.
const KEPT = 1;
export const sleep = () => db.keep('games', { v: KEPT, t: now(), wins: [...wins], rooms: [...rooms.values()].map(r => ({ ...r, calls: [] })) });
export async function wake() {
  setInterval(tidy, 5000).unref();
  try {
    const d = await db.kept('games') as { v: number; t: number; wins: [number, Win][]; rooms: Room[] } | undefined, t = now();
    if (d?.v !== KEPT || t - d.t > 900) return;
    for (const [id, w] of d.wins) wins.set(id, w);
    for (const q of d.rooms) {
      const r: Room = { ...q, field: Object.assign(new Field(q.field.size), q.field), calls: new Map() };
      rooms.set(r.id, r); for (const s of r.sits) { s.gone = t; at.set(s.id, r); }
    }
  } catch (e) { console.error('мини-игры не восстановлены:', (e as Error).message); }
}
