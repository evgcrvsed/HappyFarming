// Проверка сервера на живой базе:  node tests/server.ts http://127.0.0.1:8080
// Создаёт пробных игроков со случайными именами. На настоящей базе не запускать.
import { Farm } from '../shared/farm.ts';
import { Game, type Save } from '../shared/game.ts';

const BASE = process.argv[2] || 'http://127.0.0.1:8080';
let failed = 0, passed = 0;
const ok = (what: string, cond: unknown, more: unknown = '') => { if (cond) passed++; else { failed++; console.log('НЕ ТАК:', what, more); } };

class Client {
  cookie = '';
  async req(method: string, name: string, data?: unknown, headers: Record<string, string> = {}) {
    const r = await fetch(`${BASE}/api/${name}`, { method, headers: { ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}), cookie: this.cookie, ...headers }, body: data === undefined ? undefined : JSON.stringify(data) });
    const c = r.headers.get('set-cookie');
    if (c) this.cookie = c.split(';')[0];
    return { code: r.status, set: c || '', d: await r.json().catch(() => ({})) as any };
  }
  post(name: string, data: unknown = {}, headers = {}) { return this.req('POST', name, data, headers); }
  get(name: string) { return this.req('GET', name); }
  /** Слушает события и складывает их в список. */
  async events(lease: string) {
    const list: { ev: string; data: any }[] = [], stop = new AbortController();
    const r = await fetch(`${BASE}/api/events?lease=${lease}`, { headers: { cookie: this.cookie }, signal: stop.signal });
    const rd = r.body!.pipeThrough(new TextDecoderStream()).getReader();
    (async () => {
      let buf = '';
      try {
        for (;;) {
          const { value, done } = await rd.read();
          if (done) { list.push({ ev: 'closed', data: null }); return; }
          buf += value;
          for (let i; (i = buf.indexOf('\n\n')) >= 0; buf = buf.slice(i + 2)) {
            const m = /event: (\w+)\ndata: (.*)/.exec(buf.slice(0, i));
            if (m) list.push({ ev: m[1], data: JSON.parse(m[2]) });
          }
        }
      } catch { /* закрыли сами */ }
    })();
    return { list, stop: () => stop.abort(), has: (e: string) => list.some(x => x.ev === e) };
  }
}
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const name = (p: string) => p + Math.random().toString(36).slice(2, 9);

const a = new Client(), b = new Client(), la = name('Маша'), lb = name('petya');
ok('без входа нельзя', (await a.post('open')).code === 401);
ok('короткий логин', (await a.post('register', { login: 'a', password: 'secret1' })).code === 400);
ok('короткий пароль', (await a.post('register', { login: la, password: '12' })).code === 400);
let r = await a.post('register', { login: la, password: 'secret1' });
ok('регистрация', r.code === 200 && r.d.login === la, r);
ok('cookie защищён', /HttpOnly/.test(r.set) && /SameSite=Lax/.test(r.set) && !/Secure/.test(r.set), r.set);
ok('логин занят в любом регистре', (await b.post('register', { login: la.toUpperCase(), password: 'secret2' })).code === 409);
ok('чужая страница', (await a.post('open', {}, { Origin: 'http://evil.example' })).code === 403);
ok('второй игрок', (await b.post('register', { login: lb, password: 'secret2' })).code === 200);
ok('кто я', (await a.get('me')).d.login === la);
ok('неверный пароль', (await new Client().post('login', { login: la, password: 'nope1' })).code === 401);

// игра и сохранение
const o = (await a.post('open')).d as { state: Save; lease: string; now: number };
ok('новая ферма', o.state.gold === 400 || o.state.gold > 0, o.state?.gold);
const g = new Game(o.state);
const free = [[2, 2], [2, 4], [4, 2]].find(([x, y]) => g.home.free(x, y, 2, 2))!;
ok('вскопал', g.perform('dig', free[0], free[1]));
ok('посеял', g.perform('sow', free[0], free[1], 'radish'));
r = await a.post('save', { lease: o.lease, seq: 1, state: g.dump() });
ok('сохранил', r.code === 200 && r.d.version > 1, r);
ok('повтор с тем же номером пропущен', (await a.post('save', { lease: o.lease, seq: 1, state: { ...g.dump(), gold: 5 } })).d.skipped === true);
ok('чужая аренда', (await b.post('save', { lease: o.lease, seq: 9, state: g.dump() })).d.taken === true);
const broken = g.dump(); broken.farm = { ...broken.farm, objs: [...broken.farm.objs, broken.farm.objs[0]] };
ok('сломанная ферма не проходит', (await a.post('save', { lease: o.lease, seq: 2, state: broken })).code === 400);
ok('пустое не проходит', (await a.post('save', { lease: o.lease, seq: 3, state: null })).code === 400);
const ob = (await b.post('open')).d;
ok('фермы разные', ob.state.farm.objs.length !== g.home.objs.length && ob.lease !== o.lease);

// второе устройство: первое успевает досохраниться, потом получает «открыта на другом устройстве»
const ev = await a.events(o.lease);
await wait(200);
ok('приветствие', ev.has('hello'), ev.list);
const phone = new Client();
ok('вход с телефона', (await phone.post('login', { login: la.toLowerCase(), password: 'secret1' })).code === 200);
g.s.gold += 777;
const opening = phone.post('open');
for (let i = 0; i < 40 && !ev.has('handover'); i++) await wait(25);
ok('просьба досохраниться', ev.has('handover'), ev.list);
await a.post('save', { lease: o.lease, seq: 4, state: g.dump(), final: true });
const o2 = (await opening).d;
ok('последнее не потерялось', o2.state.gold === g.s.gold, [o2.state?.gold, g.s.gold]);
await wait(150);
ok('первому сказали', ev.has('taken'), ev.list);
r = await a.post('save', { lease: o.lease, seq: 5, state: g.dump() });
ok('старое устройство не затрёт', r.code === 409 && r.d.taken === true, r);
ok('спящая вкладка узнаёт', (await a.post('open', { lease: o.lease })).d.taken === true);
const o3 = (await a.post('open')).d;
ok('«Играть здесь»', o3.state.gold === g.s.gold && o3.lease !== o2.lease);
r = await a.post('open', { lease: o3.lease });
ok('проснулась та же вкладка', r.d.lease === o3.lease && !r.d.taken, r.d.taken);

// рост без игрока и большая ферма
const big = new Farm(18);
for (let y = 0; y < 36; y += 2) for (let x = 0; x < 36; x += 2) big.plot(x, y, 'crop', 'radish', .1);
const sb = { ...g.dump(), farm: big.dump() }, text = JSON.stringify(sb);
r = await a.post('save', { lease: o3.lease, seq: 1, state: sb });
ok('поле 18x18 сохраняется', r.code === 200, r);
ok('влезает в прощальный запрос', text.length < 60000, text.length);
ok('выход', (await a.post('logout')).code === 200 && (await a.get('me')).d.login === undefined);

// перебор пароля
const thief = new Client();
let code = 0;
for (let i = 0; i < 9 && code !== 429; i++) code = (await thief.post('login', { login: lb, password: 'guess' + i })).code;
ok('перебор остановлен', code === 429, code);
ev.stop();

// файлы
const page = await fetch(BASE + '/'), html = await page.text();
if (page.status === 200) {
  ok('страница без заполнителей', !html.includes('{{'), html.slice(0, 200));
  const js = /src="(\/[^"]+\.js)"/.exec(html)?.[1];
  const f = await fetch(BASE + js, { headers: { 'Accept-Encoding': 'br' } });
  ok('код игры: вечный кэш и сжатие', /immutable/.test(f.headers.get('cache-control') || '') && f.headers.get('content-encoding') === 'br', [...f.headers]);
}
ok('нет выхода из папки', (await fetch(BASE + '/art/..%2f..%2fetc%2fpasswd')).status === 404);
console.log(failed ? `Ошибок: ${failed}, верно: ${passed}` : `Сервер: всё верно, ${passed} проверок`);
process.exit(failed ? 1 : 0);
