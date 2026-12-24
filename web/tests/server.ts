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

// вместе с фермой приходит, до какого момента она выросла: остальное дорастает при следующем открытии
await wait(1100);
await a.post('save', { lease: o3.lease, seq: 1, state: r.d.state, grown: r.d.now });
const o4 = (await a.post('open')).d, dh = (o4.now - r.d.now) * r.d.state.opts.speed / 3600;
ok('время, пока вкладка спала, не пропало', o4.away > 1 && Math.abs(o4.state.hours - r.d.state.hours - dh) < 1e-6, [o4.away, o4.state.hours - r.d.state.hours, dh]);
await a.post('save', { lease: o4.lease, seq: 1, state: o4.state, grown: o4.now + 9000 });
const o5 = (await a.post('open')).d;
ok('из будущего не растёт', o5.away >= 0 && o5.away < 1, o5.away);

// рост без игрока и большая ферма
const big = new Farm(18);
for (let y = 0; y < 36; y += 2) for (let x = 0; x < 36; x += 2) big.plot(x, y, 'crop', 'radish', .1);
const sb = { ...g.dump(), farm: big.dump() }, text = JSON.stringify(sb);
r = await a.post('save', { lease: o5.lease, seq: 1, state: sb });
ok('поле 18x18 сохраняется', r.code === 200, r);
ok('влезает в прощальный запрос', text.length < 60000, text.length);
ok('выход', (await a.post('logout')).code === 200 && (await a.get('me')).d.login === undefined);

// перебор пароля
const thief = new Client();
let code = 0;
for (let i = 0; i < 9 && code !== 429; i++) code = (await thief.post('login', { login: lb, password: 'guess' + i })).code;
ok('перебор остановлен', code === 429, code);
const c = new Client(), lc = name('vera'), ld = name('oleg'); await c.post('register', { login: lc, password: 'secret3' }); await c.post('register', { login: ld, password: 'secret4' });
const many = await Promise.all(Array.from({ length: 30 }, (_, i) => new Client().post('login', { login: lc, password: 'разом' + i })));
ok('тридцать догадок разом не проходят', many.filter(x => x.code === 401).length <= 6 && many.every(x => x.code === 401 || x.code === 429), many.map(x => x.code).join(' '));
for (let k = 0; k < 2; k++) { for (let i = 0; i < 4; i++) await thief.post('login', { login: ld, password: 'мимо' + i }); code = (await thief.post('login', { login: ld, password: 'secret4' })).code; }
ok('верный пароль обнуляет ошибки', code === 200, code);
ev.stop();

// в гостях: Лена хозяйка, Петя пришёл посмотреть
{
  const lena = new Client(), petya = new Client(), third = new Client(), nl = name('Лена'), np = name('Петя'), nt = name('kolya');
  await Promise.all([lena.post('register', { login: nl, password: 'secret5' }), petya.post('register', { login: np, password: 'secret6' }), third.post('register', { login: nt, password: 'secret7' })]);
  const ol = (await lena.post('open')).d, op = (await petya.post('open')).d, ot = (await third.post('open')).d, el = await lena.events(ol.lease), ep = await petya.events(op.lease), et = await third.events(ot.lease);
  await wait(200);
  const last = (e: typeof el, ev: string) => e.list.filter(q => q.ev === ev).at(-1)?.data, until = async (f: () => unknown, ms = 2000) => { for (let t = 0; t < ms && !f(); t += 25) await wait(25); return !!f(); };
  let list = (await petya.get('players')).d as any[], her = list.find(q => q.login === nl);
  ok('список игроков', her?.on === true && her.level === 1 && Array.isArray(her.look.hair) && !list.some(q => q.login === np), her);
  ok('без входа списка нет', (await new Client().get('players')).code === 401);
  ok('с чужой арендой в гости не пойти', (await petya.post('visit', { lease: 'x', to: nl })).d.taken === true);
  ok('к самому себе и к выдуманному не прийти', !!(await petya.post('visit', { lease: op.lease, to: np })).d.no && !!(await petya.post('visit', { lease: op.lease, to: 'никого-такого-нет' })).d.no);
  // пока Петя входит, хозяйка досохраняет последнее: он видит её ферму свежей
  const gl = new Game(ol.state); gl.s.gold = 5000; gl.perform('harvest', 4, 6);
  const go = petya.post('visit', { lease: op.lease, to: nl.toLowerCase() });
  ok('хозяйку просят сохраниться', await until(() => el.has('handover')));
  await lena.post('save', { lease: ol.lease, seq: 1, state: gl.dump(), final: true, n: 7 });
  const v = (await go).d, bed = (v.farm?.objs ?? []).find((q: any[]) => q[2] === 4 && q[3] === 6);
  ok('ферма хозяйки пришла свежей, без лишнего', v.login === nl && bed?.[7] === 'used' && v.n === 7 && v.speed === 60 && v.gold === undefined && v.farm.objs.length === gl.home.objs.length, [v.login, bed, v.n]);
  ok('хозяйка узнала о госте', await until(() => last(el, 'people')?.list.some((q: any) => q.login === np && !q.host && q.state === 'here')) && last(el, 'people').home === 1, last(el, 'people'));
  ok('гость видит хозяйку', v.list.some((q: any) => q.login === nl && q.host && q.state === 'here') && v.room === nl, v.list);
  ok('в списке видно, кто где', (await third.get('players')).d.find((q: any) => q.login === np)?.at === nl);
  // движения
  const m = { x: 3, y: 4, path: [[5, 4], [6.5, 7]], v: 5.5, pose: 'walk', dur: 1, back: false, dir: 1, hi: false };
  let w = await petya.post('word', { lease: op.lease, m, rows: [['plot', 'radish', 0, 0, 2, 2, 1, 'crop']], gone: [[4, 6]] });
  ok('гость рассказал, куда идёт', w.d.near === true && await until(() => last(el, 'word')?.m?.path.length === 2) && last(el, 'word').who === np, last(el, 'word'));
  ok('чужую ферму гость не меняет', !last(el, 'word').rows && !last(el, 'word').gone);
  await lena.post('word', { lease: ol.lease, m: { ...m, x: 'нет' }, ivan: { ...m, x: 1 }, rows: [['plot', 'radish', 4, 6, 2, 2, .5, 'crop'], ['tree', 'constructor', 0, 0, 1, 1], ['plot', 'radish', 40, 0, 2, 2], null], fx: [{ t: 'fx', kind: 'dig', x: 5, y: 7 }, { t: 'fx', kind: '<b>', x: 1, y: 1 }], n: 8 });
  ok('перемены у хозяйки видны гостю, мусор отброшен', await until(() => last(ep, 'word')?.rows) && last(ep, 'word').rows.length === 1 && last(ep, 'word').fx.length === 1 && !last(ep, 'word').m && last(ep, 'word').ivan.x === 1 && last(ep, 'word').n === 8, last(ep, 'word'));
  ok('посторонний ничего не слышит', !et.has('word'));
  await lena.post('save', { lease: ol.lease, seq: 2, state: gl.dump(), n: 9 });
  ok('после сохранения гостю пришла вся ферма', await until(() => last(ep, 'farm')?.n === 9) && last(ep, 'farm').farm.objs.length === gl.home.objs.length);
  // помощь: хозяйка в игре, свернула игру, вышла
  const dry = gl.home.objs.filter(q => q.growing && q.wet <= 0), aid = (q: { x: number; y: number }, act = 'water') => petya.post('help', { lease: op.lease, act, x: q.x, y: q.y });
  await aid(dry[0]); ok('помощь передали хозяйке', await until(() => last(el, 'help')?.x === dry[0].x) && last(el, 'help').act === 'water' && last(el, 'help').who === np);
  await aid(dry[0], 'harvest'); ok('собрать чужое нельзя', el.list.filter(q => q.ev === 'help').length === 1);
  await lena.post('away', { lease: ol.lease, on: true });
  ok('гость видит, что хозяйка отошла', await until(() => last(ep, 'people')?.list[0]?.state === 'away'));
  await aid(dry[1]); await wait(100);
  r = await lena.post('save', { lease: ol.lease, seq: 3, state: gl.dump(), n: 9 });
  ok('проснувшейся вкладке сказали, чем помогли', r.d.aids?.length === 1 && r.d.aids[0].x === dry[1].x && r.d.aids[0].who === np, r.d);
  await lena.post('away', { lease: ol.lease, on: false }); el.stop();
  ok('хозяйка вышла не сразу: страница могла просто перезагрузиться', last(ep, 'people').list[0].state !== 'off');
  ok('хозяйки нет в игре', await until(() => last(ep, 'people')?.list[0]?.state === 'off', 9000), last(ep, 'people'));
  await aid(dry[1]); await aid(dry[1]); await wait(100);
  const back = (await lena.post('open')).d, wet = back.state.farm.objs.find((q: any[]) => q[2] === dry[1].x && q[3] === dry[1].y);
  ok('помощь без хозяйки дождалась её', wet[8] > 0 && back.news.length === 1 && back.news[0].guest === np && back.news[0].helped === 1, [wet, back.news]);
  ok('записку показали один раз', !(await lena.post('open')).d.news.length);
  // домой, двери закрыты
  const e2 = await lena.events((await lena.post('open')).d.lease); await until(() => last(e2, 'people')?.home === 1);
  await petya.post('visit', { lease: op.lease, to: '' }); ok('гость ушёл', await until(() => last(e2, 'people')?.home === 0), last(e2, 'people'));
  const shut = (await lena.post('open')).d; shut.state.opts.guests = false; await lena.post('save', { lease: shut.lease, seq: 1, state: shut.state });
  ok('кто не пускает гостей, того нет в списке', !(await petya.get('players')).d.some((q: any) => q.login === nl)); ok('и прийти к нему нельзя', !!(await petya.post('visit', { lease: op.lease, to: nl })).d.no);
  // болтун: известий больше, чем может прислать живая игра
  await third.post('visit', { lease: ot.lease, to: np }); const had = ep.list.length; await Promise.all(Array.from({ length: 120 }, (_, i) => third.post('word', { lease: ot.lease, m: { ...m, x: i / 10 } }))); await wait(200);
  ok('лишние известия не пересылаются', ep.list.length - had < 70, ep.list.length - had);
  for (const e of [ep, et, e2]) e.stop();
}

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
