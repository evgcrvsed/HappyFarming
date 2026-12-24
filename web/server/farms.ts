// Фермы игроков: открыть, сохранить, передать на другое устройство.
// Главным считается устройство, которое открыло ферму последним: у него «аренда» (lease). Сохранения остальных отклоняются.
import { randomBytes } from 'node:crypto';
import type { ServerResponse } from 'node:http';
import { D, info } from '../shared/data.ts';
import { catchUp, newSave, upgrade, type Save } from '../shared/game.ts';
import * as db from './db.ts';

export const now = () => Date.now() / 1000;
interface Live { lease: string; res: ServerResponse | null; seq: number; final?: () => void }
const live = new Map<number, Live>();
const queue = new Map<number, Promise<unknown>>();

/** Дела одного игрока идут строго по очереди. */
function inTurn<T>(user: number, fn: () => Promise<T>): Promise<T> {
  const run = (queue.get(user) || Promise.resolve()).then(fn, fn);
  queue.set(user, run);
  run.catch(() => {}).then(() => { if (queue.get(user) === run) queue.delete(user); });
  return run;
}
export const send = (res: ServerResponse, ev: string, data: unknown = {}) => { res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`); };

export type Opened = { state: Save; now: number; away: number; lease: string; version: number } | { taken: true };

/** Открывает ферму. Без lease это новая вкладка, она забирает ферму себе. С lease проснувшаяся: ферма ей отдаётся, если её не забрали. */
export async function open(user: number, lease?: string): Promise<Opened> {
  if (!lease) {
    // просим прежнее устройство досохранить последнее и недолго ждём
    const old = live.get(user);
    if (old?.res) await new Promise<void>(done => {
      const t = setTimeout(done, 1500);
      old.final = () => { clearTimeout(t); done(); };
      send(old.res!, 'handover');
    });
  }
  return inTurn(user, async () => {
    let f = await db.farm(user);
    if (!f) { await db.createFarm(user, newSave(now())); f = await db.farm(user); }
    if (lease && f.lease !== lease) return { taken: true as const };
    const t = now(), state = upgrade(f.state, t), away = catchUp(state, t);
    if (!lease) {
      lease = randomBytes(12).toString('base64url');
      await db.setLease(user, lease);
      const old = live.get(user);
      if (old?.res) { send(old.res, 'taken'); old.res.end(); }
      live.set(user, { lease, res: null, seq: 0 });
    }
    return { state, now: t, away, lease, version: f.version };
  });
}

/** Постоянная связь с открытой вкладкой: по ней приходит «ферму открыли на другом устройстве». */
export async function listen(user: number, lease: string, res: ServerResponse) {
  let l = live.get(user);
  if (!l || l.lease !== lease) {
    const f = await db.farm(user);
    if (!f || f.lease !== lease) { send(res, 'taken'); res.end(); return; }
    l = { lease, res: null, seq: 0 };
    live.set(user, l);
  }
  if (l.res && l.res !== res) l.res.end();
  l.res = res;
  const beat = setInterval(() => res.write(':\n\n'), 20_000);
  res.on('close', () => { clearInterval(beat); if (l.res === res) l.res = null; });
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
    if (kind === 'plot' ? id && !D.CROPS[id] : !['tree', 'animal', 'decor', 'build'].includes(kind) || !info(kind, id)) return `предмет ${kind}/${id}`;
    if (kind === 'build' && state && !D.RECIPES[state]) return `рецепт ${state}`;
    if (![x, y, w, h].every(Number.isInteger) || x < 0 || y < 0 || w < 1 || h < 1 || w > 4 || h > 4 || x + w > n || y + h > n || !finite(age ?? 0, 0)) return 'место предмета';
    for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) { if (used.has(j * 64 + i)) return 'предметы друг на друге'; used.add(j * 64 + i); }
  }
  return '';
}

export type Saved = { version: number; now: number } | { taken: true } | { stale: true } | { bad: string } | { skipped: true };
export function save(user: number, body: { lease: string; seq: number; state: Save; final?: boolean }): Promise<Saved> {
  return inTurn(user, async () => {
    const f = await db.farm(user), l = live.get(user);
    if (!f || !body.lease || f.lease !== body.lease) return { taken: true as const };
    if (l && l.lease === body.lease) {
      if (body.seq <= l.seq) return { skipped: true as const };      // запоздавший повтор
    }
    const bad = check(body.state);
    if (bad) return { bad };
    const t = now(), state = { ...body.state, time: t };
    await db.backup(user);
    const version = await db.saveFarm(user, state, body.lease, f.version);
    if (version === null) return { stale: true as const };
    if (l && l.lease === body.lease) { l.seq = body.seq; if (body.final) l.final?.(); }
    return { version, now: t };
  });
}
