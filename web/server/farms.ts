// Фермы игроков: открыть, сохранить, передать на другое устройство.
// Главным считается устройство, которое открыло ферму последним: у него «аренда» (lease). Сохранения остальных отклоняются.
import { randomBytes } from 'node:crypto';
import type { ServerResponse } from 'node:http';
import { D } from '../shared/data.ts';
import { catchUp, newSave, upgrade, type Save } from '../shared/game.ts';
import { exists, type Move } from '../shared/live.ts';
import type { Who } from './auth.ts';
import * as db from './db.ts';
import * as guests from './guests.ts';

export const now = () => Date.now() / 1000;
/** Игрок с открытой игрой. Нижние поля про гостей: на чьей он ферме (room), свернул ли игру, что делают он и его Иван, номер последних перемен дома. */
export interface Live {
  lease: string; res: ServerResponse | null; seq: number; final: (() => void)[];
  card: guests.Card; room: number; away: boolean; m?: Move; mt: number; ivan?: Move; it: number; n: number; bye?: NodeJS.Timeout; calm: number; spoke: number; aids: { who: string; act: string; x: number; y: number }[];
}
export const live = new Map<number, Live>();
function put(who: { id: number; login: string }, lease: string, state: Save): Live {
  clearTimeout(live.get(who.id)?.bye);
  const l: Live = { lease, res: null, seq: 0, final: [], card: guests.card(who.login, state), room: who.id, away: false, mt: 0, it: 0, n: 0, calm: 40, spoke: 0, aids: [] };
  live.set(who.id, l);
  return l;
}
const queue = new Map<number, Promise<unknown>>();

/** Дела одного игрока идут строго по очереди. */
export function inTurn<T>(user: number, fn: () => Promise<T>): Promise<T> {
  const run = (queue.get(user) || Promise.resolve()).then(fn, fn);
  queue.set(user, run);
  run.catch(() => {}).then(() => { if (queue.get(user) === run) queue.delete(user); });
  return run;
}
const alive = (res: ServerResponse) => !res.writableEnded && !res.destroyed;
export const send = (res: ServerResponse, ev: string, data: unknown = {}) => {
  if (!alive(res)) return;
  if (res.writableLength > 2e6) { res.destroy(); return; }                      // вкладка давно не читает: пусть подключится заново
  res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
};
/** Просит открытую вкладку досохранить последнее и ждёт, но недолго. */
export const ask = (l: Live, ms: number) => new Promise<void>(done => {
  const ok = () => { clearTimeout(t); done(); }, t = setTimeout(ok, ms);
  l.final.push(ok);
  send(l.res!, 'handover');
});
const settled = (l: Live) => { for (const f of l.final.splice(0)) f(); };

export type Opened = { state: Save; now: number; away: number; lease: string; version: number; news: { guest: string; helped: number }[] } | { taken: true };

/** Открывает ферму. Без lease это новая вкладка, она забирает ферму себе. С lease проснувшаяся: ферма ей отдаётся, если её не забрали. */
export async function open(who: Who, lease?: string): Promise<Opened> {
  const user = who.id;
  if (!lease) { const old = live.get(user); if (old?.res) await ask(old, 1500); }      // прежнее устройство досохраняет последнее
  return inTurn(user, async () => {
    let f = await db.farm(user);
    if (!f) { await db.createFarm(user, newSave(now())); f = await db.farm(user); }
    if (lease && f.lease !== lease) return { taken: true as const };
    const t = now(), state = upgrade(f.state, t), away = catchUp(state, t);
    let news: { guest: string; helped: number }[] = [];
    if (!lease) {
      lease = randomBytes(12).toString('base64url');
      await db.setLease(user, lease);
      const old = live.get(user), room = old?.room;
      if (old?.res) { send(old.res, 'taken'); old.res.end(); }
      put(who, lease, state);
      if (room && room !== user) guests.crowd(room);                              // прежняя вкладка была в гостях
      news = await db.takeNotes(user);
    }
    return { state, now: t, away, lease, version: f.version, news };
  });
}

/** Постоянная связь с открытой вкладкой: по ней приходит «ферму открыли на другом устройстве». */
export async function listen(who: Who, lease: string, res: ServerResponse) {
  const user = who.id;
  let l: Live | undefined;
  const beat = setInterval(() => { if (alive(res)) res.write(':\n\n'); else clearInterval(beat); }, 20_000);
  res.on('close', () => { clearInterval(beat); if (l?.res === res) { l.res = null; settled(l); guests.left(user, l); } });       // вкладка ушла: досохранения от неё не ждём
  res.on('error', () => {});                                          // пропавшая вкладка не должна ронять сервер
  await inTurn(user, async () => {
    l = live.get(user);
    if (!l || l.lease !== lease) {
      const f = await db.farm(user);
      if (!f || f.lease !== lease) { l = undefined; send(res, 'taken'); res.end(); return; }
      l = put(who, lease, f.state);
    }
    if (l.res && l.res !== res) l.res.end();
    if (alive(res)) { l.res = res; guests.arrived(user); }
  });
}
export function broadcast(ev: string, data: unknown) { for (const l of live.values()) if (l.res) send(l.res, ev, data); }

const finite = (v: unknown, lo = -1e15, hi = 1e15) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/** Не даёт записать сломанную ферму. Честность чисел не проверяем: это игра для своих. */
export function check(s: Save): string {
  if (!s || typeof s !== 'object') return 'пустое сохранение';
  for (const k of ['gold', 'gems', 'xp', 'fuel', 'hours', 'next_gift'] as const) if (!finite(s[k])) return `поле ${k}`;
  if (!Number.isInteger(s.level) || s.level < 1 || s.level > 1000) return 'уровень';
  const f = s.farm;
  if (!f || ![8, 10, 12, 14, 16, 18].includes(f.size) || !Array.isArray(f.objs) || f.objs.length > (f.size * 2) ** 2) return 'участок';
  const n = f.size * 2, used = new Set<number>();
  for (const r of f.objs) {
    const [kind, id, x, y, w, h, age, state] = r as [string, string, number, number, number, number, number?, string?];
    if (kind === 'plot' ? id && !Object.hasOwn(D.CROPS, id) : !exists(kind, id)) return `предмет ${kind}/${id}`;
    if (kind === 'build' && state && !Object.hasOwn(D.RECIPES, state)) return `рецепт ${state}`;
    if (![x, y, w, h].every(Number.isInteger) || x < 0 || y < 0 || w < 1 || h < 1 || w > 4 || h > 4 || x + w > n || y + h > n || !finite(age ?? 0, 0)) return 'место предмета';
    for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) { if (used.has(j * 64 + i)) return 'предметы друг на друге'; used.add(j * 64 + i); }
  }
  return '';
}

export type Saved = { version: number; now: number; aids?: Live['aids'] } | { taken: true } | { stale: true } | { bad: string } | { skipped: true };
/** grown - до какого момента по часам сервера выросла присланная ферма. Недостающее дорастёт при следующем открытии. */
export function save(user: number, body: { lease: string; seq: number; state: Save; grown?: number; final?: boolean; n?: number }): Promise<Saved> {
  return inTurn(user, async () => {
    const f = await db.farm(user), l = live.get(user);
    if (!f || !body.lease || f.lease !== body.lease) return { taken: true as const };
    if (l && l.lease === body.lease) {
      if (body.seq <= l.seq) return { skipped: true as const };      // запоздавший повтор
    }
    const bad = check(body.state);
    if (bad) return { bad };
    const t = now(), time = finite(body.grown) ? Math.min(t, Math.max(f.state.time || 0, body.grown!)) : t, state = { ...body.state, time };
    await db.backup(user);
    const version = await db.saveFarm(user, state, body.lease, f.version);
    if (version === null) return { stale: true as const };
    if (l && l.lease === body.lease) { l.seq = body.seq; guests.saved(user, l, state, body.n); if (body.final) settled(l); }
    const aids = l?.aids.splice(0);
    if (aids?.length) await db.takeNotes(user);                                   // о помощи игрок узнает прямо сейчас, записки уже не нужны
    return { version, now: t, ...(aids?.length ? { aids } : {}) };
  });
}
