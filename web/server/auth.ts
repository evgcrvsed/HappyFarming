// Пароли и сессии. Пароль хранится только хешем scrypt, ключ сессии в базе тоже только хешем.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import * as db from './db.ts';

const LN = 15, R = 8, P = 1, YEAR = 365 * 86400_000;
let running = 0;
const waiting: (() => void)[] = [];
/** scrypt тяжёлый нарочно, поэтому больше четырёх сразу не считаем. */
async function derive(pass: string, salt: Buffer, ln: number, r: number, p: number): Promise<Buffer> {
  if (running >= 4) await new Promise<void>(ok => waiting.push(ok));
  running++;
  try {
    return await new Promise((ok, no) => scrypt(pass.normalize('NFKC'), salt, 32, { N: 2 ** ln, r, p, maxmem: 128 * 2 ** ln * r * 2 }, (e, k) => e ? no(e) : ok(k)));
  } finally { running--; waiting.shift()?.(); }
}
export async function hashPassword(pass: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${LN}$${R}$${P}$${salt.toString('base64')}$${(await derive(pass, salt, LN, R, P)).toString('base64')}`;
}
export async function checkPassword(pass: string, stored: string): Promise<boolean> {
  const [, ln, r, p, salt, key] = stored.split('$'), want = Buffer.from(key, 'base64');
  return timingSafeEqual(await derive(pass, Buffer.from(salt, 'base64'), +ln, +r, +p), want);
}

export function badLogin(l: unknown): string {
  if (typeof l !== 'string' || !/^[\p{L}\p{N}_.-]{3,20}$/u.test(l.trim().normalize('NFC'))) return 'Логин: от 3 до 20 букв и цифр, без пробелов';
  return '';
}
export function badPassword(p: unknown): string {
  if (typeof p !== 'string' || p.length < 4) return 'Пароль: не короче 4 символов';
  return p.length > 200 ? 'Пароль слишком длинный' : '';
}

// ------------------------------------------------------------ защита от перебора
const tries = new Map<string, { n: number; until: number; last: number }>();
/** Сколько секунд ещё ждать перед новой попыткой. Все игроки могут быть видны с одного адреса, поэтому считаем в основном по логину. */
export function mustWait(...keys: string[]): number {
  const now = Date.now();
  return Math.max(0, ...keys.map(k => Math.ceil(((tries.get(k)?.until || 0) - now) / 1000)));
}
export function failed(key: string, free: number) {
  const now = Date.now(), t = tries.get(key) || { n: 0, until: 0, last: now };
  if (now - t.last > 3600_000) t.n = 0;
  t.n++; t.last = now;
  if (t.n >= free) t.until = now + Math.min(900, 15 * 2 ** Math.floor((t.n - free) / 2)) * 1000;
  tries.set(key, t);
  if (tries.size > 5000) for (const [k, v] of tries) if (now - v.last > 3600_000) tries.delete(k);
}
export const succeeded = (key: string) => tries.delete(key);

// ------------------------------------------------------------ сессии
export interface Who { id: number; login: string; key: string }
const known = new Map<string, { who: Who; until: number; fresh: number }>();       // чтобы не спрашивать базу на каждый запрос
const digest = (token: string) => createHash('sha256').update(token).digest();
/** Secure ставим только под https: по http такой cookie с телефона не сохранится. Caddy и nginx сообщают об https заголовком. */
export const cookie = (token: string, proto: unknown, age = YEAR / 1000) => `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${age}${process.env.HTTPS === '1' || proto === 'https' ? '; Secure' : ''}`;

export async function startSession(user: number): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await db.addSession(digest(token), user, new Date(Date.now() + YEAR));
  return token;
}
export function tokenOf(header: string | undefined): string {
  return /(?:^|;\s*)sid=([\w-]{20,100})/.exec(header || '')?.[1] || '';
}
export async function whoIs(header: string | undefined): Promise<Who | null> {
  const token = tokenOf(header);
  if (!token) return null;
  const h = digest(token), key = h.toString('hex'), c = known.get(key), now = Date.now();
  if (c && c.fresh > now && c.until > now) return c.who;
  const s = await db.session(h);
  if (!s) { known.delete(key); return null; }
  let until = s.expires_at.getTime();
  if (until - now < YEAR * .8) { until = now + YEAR; await db.prolong(h, new Date(until)); }
  const who = { id: s.user_id, login: s.login, key };
  known.set(key, { who, until, fresh: now + 60_000 });                              // сброс пароля подействует не позже чем через минуту
  if (known.size > 2000) known.delete(known.keys().next().value!);
  return who;
}
/** Игрок сменил имя. */
export function renamed(user: number, login: string) { for (const c of known.values()) if (c.who.id === user) c.who.login = login; }
/** Игрок сменил пароль: остальные его устройства должны войти заново. */
export function forget(user: number, keep: string) { for (const [k, c] of known) if (c.who.id === user && k !== keep) known.delete(k); }
export async function endSession(header: string | undefined) {
  const token = tokenOf(header);
  if (!token) return;
  const h = digest(token);
  known.delete(h.toString('hex'));
  await db.dropSession(h);
}
