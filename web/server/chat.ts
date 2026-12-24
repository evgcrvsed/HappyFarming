// Общий чат игроков этого сервера. Последние слова лежат в памяти, а в базе переживают перезапуск.
import { cleanSay, type Say } from '../shared/live.ts';
import type { Who } from './auth.ts';
import * as db from './db.ts';
import { broadcast, inTurn, known, now } from './farms.ts';

/** Сколько последних сообщений получает тот, кто только что вошёл. */
const KEEP = 80;
let log: Say[] = [];
export async function init() { log = await db.said(KEEP); }
/** Чего игрок ещё не видел. last - последнее, что у него есть. */
export const since = (last: number): Say[] => last > 0 && last <= (log.at(-1)?.id ?? 0) ? log.filter(m => m.id > last) : log;

/** Сколько сообщений у игрока в запасе: живой разговор идёт свободно, а поток притормаживает. key - что он прислал последним. */
const breath = new Map<number, { n: number; t: number; key: string; said: Promise<Say> | null }>();
export async function say(who: Who, b: { lease?: unknown; text?: unknown; key?: unknown }): Promise<Say | { taken: true } | { no: string }> {
  if (!await known(who, b.lease)) return { taken: true };
  const text = cleanSay(b.text), t = now(), key = typeof b.key === 'string' ? b.key.slice(0, 40) : '', q = breath.get(who.id) ?? { n: 5, t, key: '', said: null };
  if (!text) return { no: 'Сообщение пустое' };
  if (key && key === q.key && q.said) return q.said;                             // оно уже дошло, потерялся только ответ
  q.n = Math.min(5, q.n + (t - q.t) / 2); q.t = t; breath.set(who.id, q);
  if (q.n < 1) return { no: 'Слишком быстро, подожди пару секунд' };
  q.n--; q.key = key;
  // пишем строго по одному: у всех игроков сообщения идут в одном порядке
  q.said = inTurn(0, async () => {
    const m: Say = { ...await db.say(who.id, text), who: who.login, text };
    log.push(m); if (log.length > KEEP) log.shift();
    broadcast('say', m);
    return m;
  });
  return q.said.catch(e => { q.key = ''; throw e; });
}
