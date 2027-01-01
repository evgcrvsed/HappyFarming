// Сервер игры: вход, сохранения и раздача файлов. Один процесс, без лишних библиотек.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gunzip, gzip } from 'node:zlib';
import { badNick, cleanNick } from '../shared/nick.ts';
import { seasonOf } from '../shared/season.ts';
import * as auth from './auth.ts';
import * as chat from './chat.ts';
import * as db from './db.ts';
import * as farms from './farms.ts';
import * as games from './games.ts';
import * as guests from './guests.ts';

const PORT = Number(process.env.PORT || 8080), DIST = process.env.DIST || '/app/dist', ART = process.env.ART || '/art';
const br = promisify(brotliCompress), gz = promisify(gzip), ungz = promisify(gunzip);
const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', webmanifest: 'application/manifest+json',
  webp: 'image/webp', png: 'image/png', svg: 'image/svg+xml', mp3: 'audio/mpeg', m4a: 'audio/mp4', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8',
};
const FOREVER = 'public, max-age=31536000, immutable';
const CSP = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; connect-src 'self' data: blob:; media-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

// ------------------------------------------------------------ файлы: всё лежит в памяти уже сжатым
interface Packed { body: Buffer; type: string; br?: Buffer; gz?: Buffer; tag: string }
const packed = new Map<string, Packed>();
async function pack(name: string, body: Buffer): Promise<Packed> {
  const ext = name.split('.').pop()!, type = TYPES[ext] || 'application/octet-stream', p: Packed = { body, type, tag: `"${createHash('sha1').update(body).digest('base64url').slice(0, 16)}"` };
  if (/^(html|js|css|json|webmanifest|svg|txt)$/.test(ext) && body.length > 600) {
    p.br = await br(body, { params: { [constants.BROTLI_PARAM_QUALITY]: body.length > 1e6 ? 9 : 11 } });
    p.gz = await gz(body, { level: 9 });
  }
  return p;
}
function give(req: IncomingMessage, res: ServerResponse, p: Packed, cache: string) {
  const enc = String(req.headers['accept-encoding'] || '');
  res.setHeader('Content-Type', p.type);
  res.setHeader('Cache-Control', cache);
  res.setHeader('ETag', p.tag);
  if (p.br) res.setHeader('Vary', 'Accept-Encoding');
  if (req.headers['if-none-match'] === p.tag) { res.writeHead(304).end(); return; }
  let body = p.body;
  if (p.br && /\bbr\b/.test(enc)) { body = p.br; res.setHeader('Content-Encoding', 'br'); }
  else if (p.gz && /\bgzip\b/.test(enc)) { body = p.gz; res.setHeader('Content-Encoding', 'gzip'); }
  res.setHeader('Content-Length', body.length);
  res.end(req.method === 'HEAD' ? undefined : body);
}
async function loadDist(dir = DIST, base = '') {
  await Promise.all(readdirSync(dir, { withFileTypes: true }).map(async e => {
    const p = path.join(dir, e.name), name = base + e.name;
    if (e.isDirectory()) await loadDist(p, name + '/');
    else packed.set(name, await pack(name, readFileSync(p)));
  }));
}

// ------------------------------------------------------------ картинки из службы нарезки
interface Manifest { v: string; cover?: string; covers?: Record<string, string>; lawns?: Record<string, string>; images: Record<string, [string, number, number]> }
let art: { v: string; man: Packed; json: Manifest } | null = null, artStamp = 0;
async function watchArt() {
  try {
    const f = path.join(ART, 'manifest.json'), t = statSync(f).mtimeMs;
    if (t !== artStamp) {
      const body = readFileSync(f), json = JSON.parse(body.toString()) as Manifest;
      artStamp = t;
      if (json.v !== art?.v) {
        const first = !art;
        art = { v: json.v, man: await pack('manifest.json', body), json };
        await makePages();
        console.log('картинки: версия', json.v);
        if (!first) farms.broadcast('art', { v: json.v });
      }
    }
    if (dressed !== seasonOf(new Date())) await makePages();               // наступил новый сезон
  } catch (e) { if (art === null && artStamp === 0) { artStamp = -1; console.log('жду картинки от службы art:', (e as Error).message); } }
  await watchWear();
  setTimeout(watchArt, 2000);
}
/** Одежда, причёски и лица: у них своё описание wear.json и свои картинки в папке wear. Пока их нет, описание пустое. */
let wear: { v: string; man: Packed } = { v: '', man: await pack('wear.json', Buffer.from('{"v":"","items":{}}')) }, wearStamp = 0, wearWoe = '';
async function watchWear() {
  try {
    const f = path.join(ART, 'wear.json'), t = statSync(f).mtimeMs;
    if (t === wearStamp) return;
    const body = readFileSync(f), v = (JSON.parse(body.toString()) as { v?: unknown }).v;
    if (typeof v !== 'string') throw new Error('в wear.json нет версии');
    wearStamp = t;
    if (v === wear.v) return;
    wear = { v, man: await pack('wear.json', body) };
    console.log('одежда: версия', v);
    farms.broadcast('wear', { v });
    wearWoe = '';
  } catch (e) {                                                          // файла ещё нет или его как раз переписывают: посмотрим ещё раз
    const woe = (e as NodeJS.ErrnoException).code === 'ENOENT' ? '' : (e as Error).message;
    if (woe && woe !== wearWoe) console.error('одежда:', woe);
    wearWoe = woe;
  }
}

// ------------------------------------------------------------ страницы
const pages: Record<string, Packed> = {};
let dressed = '';                                                       // какой сезон на заставке
let manifestWeb: Packed;
const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
async function makePages() {
  const im = art?.json.images || {}, url = (k: string) => im[k] ? `/art/${im[k][0]}` : '';
  const blurs: Record<string, string> = { ...art?.json.covers, cover: art?.json.cover || '' };
  dressed = seasonOf(new Date());
  const c = im['cover_' + dressed] ? 'cover_' + dressed : 'cover', boot = { art: art?.v || '', cover: [url(c), url(c + '_s')], eve: [url(c + '_eve'), url(c + '_eve_s')] };
  for (const name of ['index', 'art', 'sounds']) {
    const src = packed.get(name + '.html');
    if (!src) continue;
    const html = src.body.toString().replace('{{BOOT}}', JSON.stringify(boot).replace(/</g, '\\u003c')).replaceAll('{{COVER}}', esc(blurs[c] || 'data:,')).replaceAll('{{COVER_EVE}}', esc(blurs[c + '_eve'] || blurs[c] || 'data:,')).replaceAll('{{GRASS}}', esc(art?.json.lawns?.[dressed] || art?.json.lawns?.summer || '#b9c287'))
      .replaceAll('{{ICON48}}', url('icon_48') || 'data:,').replaceAll('{{ICON180}}', url('icon_180') || 'data:,');
    pages[name] = await pack(name + '.html', Buffer.from(html));
  }
  manifestWeb = await pack('app.webmanifest', Buffer.from(JSON.stringify({
    name: 'Любимая ферма', short_name: 'Ферма', lang: 'ru', start_url: '/', display: 'fullscreen', orientation: 'any', background_color: '#b9c287', theme_color: '#dbe3c4',
    icons: ['512', '192'].filter(n => im['icon_' + n]).map(n => ({ src: url('icon_' + n), sizes: `${n}x${n}`, type: 'image/png', purpose: 'any' })),
  })));
}

// ------------------------------------------------------------ запросы
class Refuse extends Error { code: number; data: object; constructor(code: number, msg: string, data = {}) { super(msg); this.code = code; this.data = data; } }
async function body(req: IncomingMessage, limit = 900_000): Promise<Record<string, unknown>> {
  if (!/^application\/json/.test(req.headers['content-type'] || '')) throw new Refuse(415, 'нужен JSON');
  const parts: Buffer[] = [];
  let n = 0;
  for await (const c of req) { n += c.length; if (n > limit) throw new Refuse(413, 'слишком большой запрос'); parts.push(c); }
  let raw = Buffer.concat(parts);
  try { if (req.headers['content-encoding'] === 'gzip') raw = await ungz(raw, { maxOutputLength: 4_000_000 }); const v = JSON.parse(raw.toString()); if (v && typeof v === 'object') return v; } catch { /* ниже */ }
  throw new Refuse(400, 'непонятный запрос');
}
async function json(req: IncomingMessage, res: ServerResponse, data: unknown, code = 200) {
  let b = Buffer.from(JSON.stringify(data));
  res.setHeader('Content-Type', TYPES.json);
  res.setHeader('Cache-Control', 'no-store');
  if (b.length > 1500 && /\bgzip\b/.test(String(req.headers['accept-encoding']))) { b = await gz(b, { level: 6 }); res.setHeader('Content-Encoding', 'gzip'); }
  res.writeHead(code, { 'Content-Length': b.length }).end(b);
}
const human = (s: number) => s >= 90 ? `${Math.ceil(s / 60)} мин` : `${s} с`;

/** Все игроки за Docker видны с одного адреса, поэтому на адрес предел большой, а главный предел на имя. */
const MANY = 600;
async function enter(req: IncomingMessage, res: ServerResponse, isNew: boolean) {
  const b = await body(req, 5000), login = cleanNick(b.login), pass = b.password, key = (isNew ? 'r:' : 'l:') + db.loginKey(login), addr = 'a:' + req.socket.remoteAddress;
  const wait = auth.mustWait(key, addr);
  if (wait) throw new Refuse(429, `Слишком много попыток. Подожди ${human(wait)}`);
  let user: db.User | undefined;
  if (isNew) {
    const bad = badNick(login) || auth.badPassword(pass);
    if (bad) throw new Refuse(400, bad);
    user = await db.addUser(login, await auth.hashPassword(pass as string));
    if (user) console.log('новый игрок:', user.login);
    else {                                                            // логин завели только что, и пароль тот же: это он сам, просто первый ответ до него не дошёл
      auth.failed(key, 6); auth.failed(addr, MANY);
      user = await db.userByLogin(login);
      if (!user?.fresh || !await auth.checkPassword(pass as string, user.pass_hash)) throw new Refuse(409, 'Такое имя уже занято');
      auth.succeeded(key); auth.succeeded(addr);
    }
  } else {
    // попытку засчитываем до проверки: иначе сотня одновременных запросов проскочит разом. Верный пароль её снимает
    auth.failed(key, 6); auth.failed(addr, MANY);
    user = await db.userByLogin(login);
    // хеш считаем и для несуществующего логина, чтобы по времени ответа нельзя было узнать, есть ли он
    const ok = await auth.checkPassword(String(pass ?? '').slice(0, 200), user?.pass_hash || DUMMY);
    if (!user || !ok) throw new Refuse(401, 'Неверное имя или пароль');
    auth.succeeded(key); auth.succeeded(addr);
  }
  res.setHeader('Set-Cookie', auth.cookie(await auth.startSession(user.id), req.headers['x-forwarded-proto']));
  await json(req, res, { login: user.login });
}
let DUMMY = '';
/** Новое имя, оно же логин. Ферма, монеты и переписка остаются, другие игроки сразу видят новое. */
async function rename(who: auth.Who, b: { login?: unknown }) {
  const login = cleanNick(b.login), from = who.login, key = 'n:' + who.id, wait = auth.mustWait(key), bad = badNick(login);
  if (bad) throw new Refuse(400, bad);
  if (login === from) return { login };
  if (wait) throw new Refuse(429, `Имя только что менялось. Подожди ${human(wait)}`);
  if (!await db.rename(who.id, from, login)) throw new Refuse(409, 'Такое имя уже занято');
  auth.failed(key, 4); auth.renamed(who.id, login); chat.renamed(from, login);
  farms.broadcast('renamed', { from, to: login }); guests.renamed(who.id, login); games.seen(who.id);
  console.log(`новое имя: ${from} теперь ${login}`);
  return { login };
}
async function repass(who: auth.Who, b: { old?: unknown; password?: unknown }) {
  const key = 'p:' + who.id, wait = auth.mustWait(key), bad = auth.badPassword(b.password);
  if (wait) throw new Refuse(429, `Слишком много попыток. Подожди ${human(wait)}`);
  if (bad) throw new Refuse(400, bad);
  auth.failed(key, 6);
  const user = await db.userByLogin(who.login);
  if (!user || !await auth.checkPassword(String(b.old ?? '').slice(0, 200), user.pass_hash)) throw new Refuse(403, 'Нынешний пароль не подходит');
  auth.succeeded(key);
  await db.setPassword(who.id, await auth.hashPassword(b.password as string), Buffer.from(who.key, 'hex'));
  auth.forget(who.id, who.key);
  return {};
}
/** Какая игра сейчас на сервере. Открытая страница по этому имени узнаёт, что вышло обновление. */
let BUILD = '';

async function api(req: IncomingMessage, res: ServerResponse, name: string, url: URL) {
  if (req.method === 'POST') {
    const o = req.headers.origin;                                    // чужая страница не должна отправлять запросы от имени игрока
    if (o && new URL(o).host !== req.headers.host) throw new Refuse(403, 'чужая страница');
    if (name === 'register' || name === 'login') return enter(req, res, name === 'register');
    if (name === 'logout') { await auth.endSession(req.headers.cookie); res.setHeader('Set-Cookie', auth.cookie('', req.headers['x-forwarded-proto'], 0)); return json(req, res, {}); }
  }
  const who = await auth.whoIs(req.headers.cookie);
  if (name === 'me') return json(req, res, who ? { login: who.login } : {});
  if (!who) throw new Refuse(401, 'Нужно войти');
  if (req.method === 'POST') {
    const b = await body(req, name === 'save' ? 3_000_000 : undefined);          // большой завод с чертежами занимает больше мегабайта
    if (name === 'open') return json(req, res, { ...await farms.open(who, typeof b.lease === 'string' && b.lease ? b.lease : undefined), login: who.login });
    if (name === 'save') {
      const r = await farms.save(who.id, b as never);
      if ('bad' in r) console.error('не сохранено:', who.login, r.bad);
      return json(req, res, r, 'bad' in r ? 400 : 'taken' in r || 'stale' in r ? 409 : 200);
    }
    if (name === 'visit') return json(req, res, await guests.visit(who, b));
    if (name === 'word') return json(req, res, guests.word(who.id, b));
    if (name === 'help') return json(req, res, await guests.help(who, b));
    if (name === 'say') return json(req, res, await chat.say(who, b));
    if (name === 'game') return json(req, res, await games.play(who, b));
    if (name === 'rename') return json(req, res, await rename(who, b));
    if (name === 'password') return json(req, res, await repass(who, b));
    if (name === 'away') { guests.away(who.id, b.lease, !!b.on); games.seen(who.id); return json(req, res, {}); }
    if (name === 'sound-mark') {
      const id = String(b.id || '').slice(0, 60);
      if (!/^[\w-]+$/.test(id)) throw new Refuse(400, 'какой звук?');
      if (b.bad) await db.mark(id, String(b.note || '').slice(0, 300)); else await db.unmark(id);
      return json(req, res, {});
    }
  } else {
    if (name === 'events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
      res.write('retry: 3000\n\n');
      await farms.listen(who, url.searchParams.get('lease') || '', res);
      res.on('close', () => games.gone(who.id));
      return farms.send(res, 'hello', { art: art?.v || '', wear: wear.v, build: BUILD, chat: chat.since(Number(url.searchParams.get('said')) || 0), near: chat.near(who.id, Number(url.searchParams.get('near')) || 0), game: games.hello(who.id) });      // здороваемся, когда уже знаем, чья это вкладка: в ответ страница может спросить про гостей
    }
    if (name === 'players') return json(req, res, await guests.players(who.id));
    if (name === 'mates') return json(req, res, games.mates(who.id));
    if (name === 'sound-marks') return json(req, res, await db.marks());
    if (name === 'art') {
      const f = path.join(ART, 'status.json');
      return json(req, res, existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : { sheets: [], odd: [], blocks: [] });
    }
  }
  throw new Refuse(404, 'нет такого адреса');
}

// Порт открыт с первой секунды: пока файлы сжимаются, браузер просто ждёт ответа, а не видит ошибку.
let ready = () => {};
const started = new Promise<void>(r => { ready = r; });
const server = createServer(async (req, res) => {
  await started;
  try {
    const url = new URL(req.url || '/', 'http://x'), p = decodeURIComponent(url.pathname);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    if (p.startsWith('/api/')) return await api(req, res, p.slice(5), url);
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new Refuse(405, 'так нельзя');
    if (p === '/healthz') return void res.end('ok');
    if (p === '/' || p === '/art' || p === '/sounds') {
      res.setHeader('Content-Security-Policy', CSP);
      return give(req, res, pages[p.slice(1) || 'index'], 'no-cache');
    }
    if (p === '/app.webmanifest') return give(req, res, manifestWeb, 'no-cache');
    if (p === '/favicon.ico') { const i = art?.json.images.icon_48; if (i) return void res.writeHead(302, { Location: '/art/' + i[0] }).end(); throw new Refuse(404, 'нет'); }
    if (p.startsWith('/art/')) {
      const name = p.slice(5);
      // страницу могли открыть раньше, чем картинки пересобрали: на описание прежней версии отвечаем нынешним, внутри записан его настоящий номер
      if (art && /^manifest-\w+\.json$/.test(name)) return give(req, res, art.man, name === `manifest-${art.v}.json` ? FOREVER : 'no-store');
      if (name === 'wear.json') return give(req, res, wear.man, 'no-cache');
      if (!/^([\w-]+\.(webp|png)|wear\/[\w-]+\.webp)$/.test(name)) throw new Refuse(404, 'нет такого файла');
      let f = packed.get('/art/' + name);
      if (!f) {
        const file = path.join(ART, name);
        if (!existsSync(file)) throw new Refuse(404, 'нет такого файла');
        f = await pack(name, readFileSync(file));
        packed.set('/art/' + name, f);                               // имя с хешем: содержимое не меняется
        artKeep.push('/art/' + name);
        if (artKeep.length > 1200) packed.delete(artKeep.shift()!);
      }
      return give(req, res, f, FOREVER);
    }
    const f = packed.get(p.slice(1));
    if (!f || p.endsWith('.html')) throw new Refuse(404, 'нет такой страницы');
    give(req, res, f, /-[\w-]{8,}\.\w+$/.test(p) ? FOREVER : 'no-cache');
  } catch (e) {
    const r = e instanceof Refuse ? e : null;
    if (!r && !req.complete) return void res.destroy();                      // браузер оборвал запрос на полпути: отвечать некому
    if (!r) console.error(req.method, req.url, e);
    if (res.headersSent) return void res.end();
    await json(req, res, { error: r ? r.message : 'На сервере что-то сломалось, попробуй ещё раз', ...r?.data }, r ? r.code : 500);
  }
});
const artKeep: string[] = [];
// Соединения живут две минуты тишины, а не пять секунд: иначе почти каждое сообщение и каждый ход начинались бы с нового рукопожатия, и на далёком сервере ответ шёл бы вдвое дольше
server.keepAliveTimeout = 120_000;

server.listen(PORT);
await Promise.all([db.init(), loadDist(), auth.hashPassword('несуществующий игрок').then(h => { DUMMY = h; })]);
await Promise.all([chat.init(), games.wake()]);
BUILD = /data-build="([^"]*)"/.exec(packed.get('index.html')?.body.toString() ?? '')?.[1] ?? '';
await makePages();
await watchArt();
const tidy = () => db.archive().then(n => { if (n) console.log('ферм ушло в архив:', n); }, e => console.error('архив:', e.message));
tidy(); setInterval(tidy, 3600_000).unref();
ready();
console.log(`игра открыта на порту ${PORT}`);
for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, () => { server.close(); server.closeAllConnections(); games.sleep().catch(e => console.error('мини-игры не сохранены:', e.message)).then(() => db.pool.end()).finally(() => process.exit(0)); });
