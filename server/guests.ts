// В гостях друг у друга: кто сейчас на чьей ферме. Ферму гость получает целиком, а дальше сервер только пересылает, что на ней происходит.
import { D } from '../shared/data.ts';
import { Farm } from '../shared/farm.ts';
import { catchUp, helpSaved, isAid, upgrade, type Save } from '../shared/game.ts';
import { cleanLook, cleanRow, cleanWord, type Presence, type Soul } from '../shared/live.ts';
import type { Who } from './auth.ts';
import { AWAY } from '../shared/nick.ts';
import * as db from './db.ts';
import { ask, inTurn, known, live, now, send, type Live } from './farms.ts';

export interface Card { login: string; look: ReturnType<typeof cleanLook>; level: number }
export const card = (login: string, s: Save): Card => ({ login, look: cleanLook(s.look), level: Number(s.level) || 1 });
/** Хозяева, к которым пришли гости: самих их может и не быть в игре. */
const hosts = new Map<number, Card>();
/** Вкладка на связи или только что моргнула: перезагрузка страницы не должна выглядеть как уход. */
export const present = (l: Live | undefined): l is Live => !!l && (!!l.res || !!l.bye);
const inRoom = (room: number) => [...live].filter(([, l]) => l.room === room && present(l));

function soul(id: number, l: Live, room: number): Soul {
  const t = now(), host = id === room;
  return { ...l.card, host, state: l.away ? 'away' : 'here', ...(l.m ? { m: l.m, ago: t - l.mt } : {}), ...(host && l.ivan ? { ivan: l.ivan, iago: t - l.it } : {}), ...(host && l.pet ? { pet: l.pet, pago: t - l.pt } : {}) };
}
/** Все, кого игрок видит рядом с собой. Хозяин в списке есть всегда, даже если он не в игре или сам ушёл в гости. */
function around(user: number, room: number): Soul[] {
  const list = inRoom(room).filter(([id]) => id !== user).map(([id, l]) => soul(id, l, room)), h = live.get(room), c = hosts.get(room);
  if (room !== user && c && !list.some(s => s.host)) {
    const state: Presence = present(h) ? 'out' : 'off';
    list.unshift({ ...(present(h) ? h.card : c), host: true, state, ...(state === 'out' && h?.ivan ? { ivan: h.ivan, iago: now() - h.it } : {}), ...(state === 'out' && h?.pet ? { pet: h.pet, pago: now() - h.pt } : {}) });
  }
  return list;
}
const people = (user: number, l: Live) => ({ room: l.room === user ? l.card.login : hosts.get(l.room)?.login ?? '', list: around(user, l.room), home: inRoom(user).filter(([id]) => id !== user).length });
/** Чья это ферма: по этому имени страница узнаёт, где сказаны слова. У соседей, которых придумала игра, каждый игрок один. */
export const placeOf = (user: number, l: Live) => l.room === user ? l.card.login : l.room < 0 ? AWAY : hosts.get(l.room)?.login ?? '';
/** Рассказать всем на ферме, кто на ней теперь есть. Хозяину говорим, даже если он сам в гостях. */
export function crowd(room: number) {
  for (const [id, l] of live) if (l.res && (l.room === room || id === room)) send(l.res, 'people', people(id, l));
  if (![...live].some(([id, l]) => l.room === room && id !== room)) hosts.delete(room);
}
function go(user: number, l: Live, room: number) {
  const old = l.room;
  l.room = room; l.m = undefined;
  if (old !== room) crowd(old);
  crowd(room);
}

/** Игрок сменил имя: его карточка новая и у тех, кто рядом, и у его гостей. */
export function renamed(user: number, login: string) {
  const l = live.get(user), h = hosts.get(user); list = null;
  if (h) hosts.set(user, { ...h, login });
  if (l) { l.card = { ...l.card, login }; crowd(l.room); }
  if (!l || l.room !== user) crowd(user);
}
/** Вкладка на связи. Если она только моргнула, её владелец остаётся там, где был. */
export function arrived(user: number) { const l = live.get(user); if (l) { clearTimeout(l.bye); l.bye = undefined; crowd(l.room); if (l.room !== user) crowd(user); } }
export function left(user: number, l: Live) {
  clearTimeout(l.bye);
  l.bye = setTimeout(() => { l.bye = undefined; if (live.get(user) !== l || l.res) return; const room = l.room; l.room = user; l.m = l.ivan = l.pet = undefined; crowd(room); if (room !== user) crowd(user); }, 7000);
}
export function away(user: number, lease: unknown, on: boolean) {
  const l = live.get(user);
  if (!l || l.lease !== lease || l.away === on) return;
  l.away = on; crowd(l.room);
}

/** Список игроков один на всех и живёт секунду: ради него база читает все фермы. */
let list: { t: number; rows: ReturnType<typeof db.players> } | null = null;
/** Все, к кому можно прийти. Кто закрыл ферму от гостей, того в списке нет. */
export async function players(user: number) {
  const t = now();
  if (!list || t - list.t > 1) { list = { t, rows: db.players() }; list.rows.catch(() => { list = null; }); }
  return (await list.rows).filter(r => r.id !== user).map(r => {
    const l = live.get(r.id), on = present(l) && !l.away, at = on && l.room !== r.id ? live.get(l.room)?.card.login ?? hosts.get(l.room)?.login ?? '' : '';
    return { login: r.login, level: r.level ?? 1, look: cleanLook(r.look), on, at, ago: Math.max(0, Math.round(t - r.saved_at.getTime() / 1000)) };
  }).sort((a, b) => Number(b.on) - Number(a.on) || a.ago - b.ago);
}

/** Скорость времени на ферме. Самодельная вкладка могла прислать что угодно. */
const pace = (s: Save) => D.SPEEDS.some(([v]) => v === s.opts?.speed) ? s.opts.speed : 1;
/** Прийти на ферму игрока to. Пустое имя - вернуться к себе, звёздочка - к соседу, которого придумала игра: там его никто не видит. */
/** Время года на ферме: гости видят его таким же, как хозяин. */
const sky = (s: Save) => ({ season: String(s.opts?.season ?? 'summer'), hours: Number(s.hours) || 0 });
export async function visit(who: Who, b: { lease?: unknown; to?: unknown }) {
  const l = await known(who, b.lease), to = typeof b.to === 'string' ? b.to.slice(0, 400) : '';
  if (!l) return { taken: true };
  if (!to || to === AWAY) { go(who.id, l, to ? -who.id : who.id); return { home: !to }; }
  if (!calm(l)) return { no: 'Слишком быстро. Подожди немного' };
  const host = await db.userByLogin(to), row = host && host.id !== who.id ? await db.farm(host.id) : undefined;
  if (!host || !row) return { no: 'Такой фермы больше нет' };
  if (row.archived_at) return { no: `${host.login} давно не заходит, ферма отдыхает в архиве` };
  if (row.state.opts?.guests === false) return { no: `${host.login} сейчас не принимает гостей` };
  hosts.set(host.id, card(host.login, row.state));
  go(who.id, l, host.id);
  // хозяин играет прямо сейчас: просим его сохраниться, чтобы ферма была свежей до последней грядки
  const h = live.get(host.id);
  if (h?.res && !h.away) await ask(h, 700);
  else if (!present(h)) db.note(host.id, who.login, 0).catch(e => console.error('записка хозяину:', e.message));
  const t = now(), s = upgrade((await db.farm(host.id))!.state, t);
  catchUp(s, t);
  const objs = s.farm.objs.map(r => cleanRow(r, s.farm.size * 2)).filter(r => r !== null);
  return { login: host.login, level: s.level, speed: pace(s), ...sky(s), farm: { ...s.farm, objs }, n: h?.n ?? 0, ...people(who.id, l) };
}

/** Не чаще пятнадцати известий в секунду: больше живому человеку не нужно. */
function calm(l: Live) { const t = now(); l.calm = Math.min(40, l.calm + (t - l.spoke) * 15) - 1; l.spoke = t; if (l.calm < 0) { l.calm = 0; return false; } return true; }
/** Пересылает, что делает игрок, тем, кто рядом, а перемены на его ферме тем, кто у него в гостях. Отвечает, есть ли кому слушать. */
export function word(user: number, b: { lease?: unknown }): { near: boolean; home: boolean } {
  const l = live.get(user), res = { near: false, home: false };
  if (!l || l.lease !== b.lease) return res;
  const w = calm(l) ? cleanWord(b) : {}, t = now(), { m, hi, ...mine } = w;
  if (m) { l.m = m; l.mt = t; }
  if (w.ivan) { l.ivan = w.ivan; l.it = t; }
  if (w.pet) { l.pet = w.pet; l.pt = t; }
  for (const [id, q] of live) {
    if (id === user || !q.res) continue;
    const near = q.room === l.room, home = q.room === user, say = { ...(near ? { ...(m ? { m } : {}), ...(hi ? { hi } : {}) } : {}), ...(home ? mine : {}) };
    res.near ||= near; res.home ||= home;
    if (Object.keys(say).length) send(q.res, 'word', { who: l.card.login, ...say });
  }
  return res;
}
/** Хозяин сохранился: гостям приходит вся ферма, чтобы ничего не потерялось по дороге. */
export function saved(user: number, l: Live, s: Save, n: unknown) {
  const old = JSON.stringify(l.card);
  l.card = card(l.card.login, s); l.n = Number(n) || 0;
  const near = [...live].filter(([id, q]) => id !== user && q.room === user);
  if (s.opts?.guests === false) { list = null; for (const [id, q] of near) go(id, q, id); }                          // закрыл двери: кто был внутри, тоже уходит
  else for (const [, q] of near) if (q.res) send(q.res, 'farm', { who: l.card.login, farm: s.farm, n: l.n, level: l.card.level, speed: pace(s), ...sky(s) });
  if (JSON.stringify(l.card) !== old) { if (hosts.has(user)) hosts.set(user, l.card); crowd(l.room); }
}

/** Гость прогнал ворону, полил или удобрил. Хозяин в игре - передаём ему, нет - правим его сохранение. lost - не знаем, у кого он в гостях: пусть повторит, когда придёт заново. */
export async function help(who: Who, b: { lease?: unknown; act?: unknown; x?: unknown; y?: unknown }) {
  const l = await known(who, b.lease), { act, x, y } = b;
  if (l && l.room === who.id) return { lost: true };
  if (!l || !isAid(act) || !Number.isInteger(x) || !Number.isInteger(y) || !calm(l)) return {};
  const host = l.room, h = live.get(host);
  if (h?.res && !h.away) { send(h.res, 'help', { who: l.card.login, act, x, y }); return {}; }
  return inTurn(host, async () => {
    const f = await db.farm(host);
    if (!f) return {};
    const t = now(), s = upgrade(f.state, t), since = s.time;
    catchUp(s, t);
    // его вкладка может спать с прежней фермой: записываем помощь отдельно, и когда вкладка проснётся, помощь повторится там
    if (!helpSaved(s, act, x as number, y as number) || !await db.patchFarm(host, s, f.version, { who: who.login, act, x: x as number, y: y as number, since })) return {};
    await db.note(host, who.login, 1);
    const farm = Farm.load(s.farm).dump();
    for (const [id, q] of live) if (id !== who.id && id !== host && q.room === host && q.res) send(q.res, 'farm', { who: hosts.get(host)?.login ?? '', farm, n: h?.n ?? 0, level: s.level, speed: pace(s), ...sky(s) });
    return {};
  });
}
