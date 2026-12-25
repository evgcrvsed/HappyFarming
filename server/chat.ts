// Чат игроков этого сервера. Общий: последние слова лежат в памяти, а в базе переживают перезапуск. На ферме: слышат только те, кто сейчас на ней, и в базу эти слова не попадают.
import { cleanSay, type Say } from '../shared/live.ts';
import type { Who } from './auth.ts';
import * as db from './db.ts';
import { broadcast, inTurn, known, live, now, send } from './farms.ts';
import { placeOf } from './guests.ts';

/** Сколько последних сообщений получает тот, кто только что вошёл. */
const KEEP = 80;
let log: Say[] = [];
/** Запас номеров для новых сообщений. */
let ids: number[] = [], more: Promise<void> | null = null;
const stock = () => more ??= db.chatIds(50).then(list => { ids.push(...list); }).finally(() => { more = null; });
export async function init() { log = await db.said(KEEP); await stock(); }
/** Чего игрок ещё не видел. last - последнее, что у него есть. */
export const since = (last: number): Say[] => last > 0 && last <= (log.at(-1)?.id ?? 0) ? log.filter(m => m.id > last) : log;

/** Слова на фермах за последние две минуты: их получит тот, у кого на мгновение пропала связь. Номера растут вместе с часами, поэтому не повторятся и после перезапуска. */
let fresh: { room: number; m: Say }[] = [], count = 0;
/** Что сказали на той же ферме после сообщения last. */
export const near = (user: number, last: number): Say[] => { const room = live.get(user)?.room; return last > 0 ? fresh.filter(q => q.room === room && q.m.id > last).map(q => q.m) : []; };
function close(room: number, who: string, text: string, here: string): Say {
  const at = now(), m: Say = { id: count = Math.max(count + 1, Math.floor(at * 1000)), who, text, at, here };
  fresh = fresh.filter(q => at - q.m.at < 120).slice(-400); fresh.push({ room, m });
  for (const l of live.values()) if (l.res && l.room === room) send(l.res, 'say', m);
  return m;
}

/** Игрок сменил имя: прежние слова подписаны новым. */
export function renamed(from: string, to: string) { for (const m of [...log, ...fresh.map(q => q.m)]) { if (m.who === from) m.who = to; if (m.here === from) m.here = to; } }

/** Сколько сообщений у игрока в запасе: живой разговор идёт свободно, а поток притормаживает. key - что он прислал последним. */
const breath = new Map<number, { n: number; t: number; key: string; said: Promise<Say> | null }>();
export async function say(who: Who, b: { lease?: unknown; text?: unknown; key?: unknown; here?: unknown }): Promise<Say | { taken: true } | { no: string }> {
  const l = await known(who, b.lease);
  if (!l) return { taken: true };
  const text = cleanSay(b.text), t = now(), key = typeof b.key === 'string' ? b.key.slice(0, 40) : '', q = breath.get(who.id) ?? { n: 5, t, key: '', said: null };
  if (!text) return { no: 'Сообщение пустое' };
  if (key && key === q.key && q.said) return q.said;                             // оно уже дошло, потерялся только ответ
  const here = placeOf(who.id, l);
  if (b.here !== undefined && b.here !== here) return { no: 'Ты уже на другой ферме, попробуй ещё раз' };      // страница и сервер пока думают о разных местах
  q.n = Math.min(5, q.n + (t - q.t) / 2); q.t = t; breath.set(who.id, q);
  if (q.n < 1) return { no: 'Слишком быстро, подожди пару секунд' };
  q.n--; q.key = key;
  if (b.here !== undefined) return q.said = Promise.resolve(close(l.room, who.login, text, here));
  // слова сразу уходят всем, а в базу записываются следом: ждать её разговору незачем
  q.said = (async () => {
    if (!ids.length) await stock();
    const m: Say = { id: ids.shift()!, who: who.login, text, at: t };
    if (ids.length < 20) stock().catch(() => {});
    log.push(m); if (log.length > KEEP) log.shift();
    broadcast('say', m);
    inTurn(0, () => db.say(m.id, who.id, text, t)).catch(e => console.error('сообщение не записано:', e.message));
    return m;
  })();
  return q.said.catch(e => { q.key = ''; throw e; });
}
