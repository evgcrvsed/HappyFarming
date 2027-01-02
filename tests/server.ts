// Проверка сервера на живой базе:  node tests/server.ts http://127.0.0.1:8080
// Создаёт пробных игроков со случайными именами. На настоящей базе не запускать.
import { AWAY } from '../shared/nick.ts';
import { Farm } from '../shared/farm.ts';
import { Game, type Save } from '../shared/game.ts';
import { Race, readAll } from '../shared/race.ts';
import { pulse, Snake } from '../shared/snake.ts';
import { WEAR } from '../shared/wear.ts';
import { solve } from './solve.ts';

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
  async events(lease: string, said = 0, near = 0) {
    const list: { ev: string; data: any }[] = [], stop = new AbortController();
    const r = await fetch(`${BASE}/api/events?lease=${lease}&said=${said}&near=${near}`, { headers: { cookie: this.cookie }, signal: stop.signal });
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
ok('пустое имя', (await a.post('register', { login: '  ', password: 'secret1' })).code === 400); ok('невидимое имя', (await a.post('register', { login: 'a\u200bb', password: 'secret1' })).code === 400);
ok('короткий пароль', (await a.post('register', { login: la, password: '12' })).code === 400);
let r = await a.post('register', { login: la, password: 'secret1' });
ok('регистрация', r.code === 200 && r.d.login === la, r);
ok('cookie защищён', /HttpOnly/.test(r.set) && /SameSite=Lax/.test(r.set) && !/Secure/.test(r.set), r.set);
ok('имя занято в любом регистре', (await b.post('register', { login: la.toUpperCase(), password: 'secret2' })).code === 409);
ok('чужая страница', (await a.post('open', {}, { Origin: 'http://evil.example' })).code === 403);
ok('второй игрок', (await b.post('register', { login: lb, password: 'secret2' })).code === 200);
ok('ответ потерялся, начал ещё раз с тем же паролем: пускаем', (await new Client().post('register', { login: la, password: 'secret1' })).code === 200);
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

// завод открыт не всем: закрытый сервер не отдаёт, а построенное держит у себя. За завод самого первого вида монеты возвращаются один раз
{
  const p = new Client(); await p.post('register', { login: name('zavod'), password: 'secret1' }); const s = (await p.post('open')).d;
  if (!s.works) {
    s.state.gold = 1000; s.state.plant = { lvl: 2, xp: 0, hall: 0, rows: [['belt', 1, 1, 0], ['ship', 5, 5, 0]] }; await p.post('save', { lease: s.lease, seq: 1, state: s.state });
    const t = (await p.post('open')).d; ok('закрытый завод не отдаётся, монеты за прежний вернулись', !t.works && !t.state.plant && t.state.gold > 1000, t.state.gold);
    await p.post('save', { lease: t.lease, seq: 1, state: t.state }); const u = (await p.post('open')).d; ok('и вернулись один раз', u.state.gold === t.state.gold, [t.state.gold, u.state.gold]);
  }
}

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
// скорость зависит только от уровня: до 10 час проходит за минуту, дальше 1 час = 1 час. Прошлое дорастает так, как шло
{
  const o6 = (await a.post('open')).d, old = o6.state; old.opts.speed = 60; old.level = 10; await a.post('save', { lease: o6.lease, seq: 1, state: old, grown: o6.now }); await wait(1100);
  const o7 = (await a.post('open')).d, h = o7.state.hours - old.hours; ok('с десятого уровня быстрое время доросло и стало обычным', o7.state.opts.speed === 1 && Math.abs(h - (o7.now - o6.now) / 60) < 1e-3, [o7.state.opts.speed, h, (o7.now - o6.now) / 60]);
  const back = o7.state; back.level = 9; back.opts.speed = 600; await a.post('save', { lease: o7.lease, seq: 1, state: back, grown: o7.now });
  ok('на девятом час за минуту, что бы страница ни прислала', (await a.post('open')).d.state.opts.speed === 60);
}
// растения, которые сажают только в своё время года, хранятся как все остальные
{
  const o8 = (await a.post('open')).d, f = Farm.load(o8.state.farm), q = f.objs[0]; f.remove(q); f.plot(q.x, q.y, 'crop', 'ice_rose', .1); o8.state.farm = f.dump(); o8.state.items.kale = 3;
  const sv = await a.post('save', { lease: o8.lease, seq: 1, state: o8.state, grown: o8.now }), o9 = (await a.post('open')).d;
  ok('сезонные растения сохраняются', sv.code === 200 && o9.state.items.kale === 3 && o9.state.farm.objs.some((x: unknown[]) => x[1] === 'ice_rose' && x[2] === q.x), sv);
}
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
  await aid(dry[0]); await aid(dry[0]); await wait(100);
  const back = (await lena.post('open')).d, bedOf = (d: any, q: { x: number; y: number }) => d.state.farm.objs.find((r: any[]) => r[2] === q.x && r[3] === q.y), wet = bedOf(back, dry[0]);
  ok('помощь без хозяйки дождалась её', wet[8] > 0 && back.news.length === 1 && back.news[0].guest === np && back.news[0].helped === 1, [wet, back.news]);
  ok('записку показали один раз', !(await lena.post('open')).d.news.length);
  // хозяйка свернула игру, ей помогли, а она открыла ферму на другом устройстве: и рост, и помощь на месте
  { const own = (await lena.post('open')).d, e = await lena.events(own.lease), h = new Game(own.state); await wait(1200);
    await lena.post('save', { lease: own.lease, seq: 1, state: h.dump(), grown: own.now, bye: true, away: true });
    ok('о том, что игра свёрнута, говорит и сохранение', await until(() => last(ep, 'people')?.list[0]?.state === 'away'), last(ep, 'people')?.list);
    await aid(dry[0], 'fert'); await aid(dry[1], 'fert');
    await lena.post('save', { lease: own.lease, seq: 2, state: h.dump(), grown: own.now, bye: true });
    const go = lena.post('open'); await until(() => e.has('handover'));
    const s = (await lena.post('save', { lease: own.lease, seq: 3, state: h.dump(), grown: own.now, final: true })).d, two = (await go).d, grew = (two.now - own.now) / 3600 * own.state.opts.speed;
    ok('прощальное сохранение помощь не забыло', s.aids?.length === 2, s);
    ok('на другом устройстве помощь на месте', bedOf(two, dry[0])[9] === true && bedOf(two, dry[1])[9] === true && two.news.length === 1 && two.news[0].helped === 2, [bedOf(two, dry[1]), two.news]);
    ok('и рост не потерялся', Math.abs(two.state.hours - own.state.hours - grew) < 1e-4, [two.state.hours - own.state.hours, grew]);
    e.stop(); }
  // домой, двери закрыты
  const e2 = await lena.events((await lena.post('open')).d.lease); await until(() => last(e2, 'people')?.home === 1);
  await petya.post('visit', { lease: op.lease, to: '' }); ok('гость ушёл', await until(() => last(e2, 'people')?.home === 0), last(e2, 'people'));
  const shut = (await lena.post('open')).d; shut.state.opts.guests = false; await lena.post('save', { lease: shut.lease, seq: 1, state: shut.state });
  ok('кто не пускает гостей, того нет в списке', !(await petya.get('players')).d.some((q: any) => q.login === nl)); ok('и прийти к нему нельзя', !!(await petya.post('visit', { lease: op.lease, to: nl })).d.no);
  shut.state.opts.guests = true; await lena.post('save', { lease: shut.lease, seq: 2, state: shut.state }); await petya.post('visit', { lease: op.lease, to: nl }); await until(() => last(ep, 'people')?.room === nl);
  shut.state.opts.guests = false; await lena.post('save', { lease: shut.lease, seq: 3, state: shut.state }); ok('закрыли двери, и гость оказался дома', await until(() => last(ep, 'people')?.room === np), last(ep, 'people'));
  ok('странное имя фермы ничего не ломает', (await petya.post('visit', { lease: op.lease, to: 'а\0б' })).code === 200 && (await petya.post('visit', { lease: op.lease, to: { a: 1 } })).code === 200);
  // болтун: известий больше, чем может прислать живая игра
  await third.post('visit', { lease: ot.lease, to: np }); const had = ep.list.length; await Promise.all(Array.from({ length: 120 }, (_, i) => third.post('word', { lease: ot.lease, m: { ...m, x: i / 10 } }))); await wait(200);
  ok('лишние известия не пересылаются', ep.list.length - had < 70, ep.list.length - had);
  for (const e of [ep, et, e2]) e.stop();
}

// чат: все слышат всех, порядок один, длинное и хитрое не проходит
{
  const make = async (p: string) => { const c = new Client(), login = name(p); await c.post('register', { login, password: 'secret8' }); const o = (await c.post('open')).d; return { c, login, lease: o.lease as string, e: await c.events(o.lease) }; };
  const [x, y] = await Promise.all([make('Галя'), make('Юра')]), said = (e: typeof x.e) => e.list.filter(q => q.ev === 'say').map(q => q.data), until = async (f: () => unknown, ms = 2000) => { for (let t = 0; t < ms && !f(); t += 25) await wait(25); return !!f(); };
  const say = (w: typeof x, text: unknown, key?: string) => w.c.post('say', { lease: w.lease, text, key });
  await until(() => x.e.has('hello') && y.e.has('hello')); const hi = y.e.list.find(q => q.ev === 'hello')!.data;
  ok('при входе приходит переписка и имя сборки', Array.isArray(hi.chat) && typeof hi.build === 'string', hi);
  const one = (await say(x, '  Привет,\n<b>соседи</b>! 👋 ')).d; ok('сообщение принято, лишние пробелы убраны', one.id > 0 && one.who === x.login && one.text === 'Привет, <b>соседи</b>! 👋' && Math.abs(one.at - Date.now() / 1000) < 60, one);
  ok('его услышали все', await until(() => said(y.e).some(m => m.id === one.id && m.text === one.text)) && await until(() => said(x.e).some(m => m.id === one.id)), said(y.e));
  ok('пустое не отправить', !!(await say(x, ' \u200b\n ')).d.no && !!(await say(x, 7)).d.no && !!(await say(x, null)).d.no);
  const twice = await Promise.all([say(y, 'один раз', 'k1'), say(y, 'один раз', 'k1')]); await say(y, 'один раз', 'k1');
  ok('повтор после обрыва не раздваивается', twice[0].d.id === twice[1].d.id && twice[0].d.id > one.id, twice.map(q => q.d)); await wait(150); ok('и у других оно одно', said(x.e).filter(m => m.text === 'один раз').length === 1, said(x.e));
  ok('длинное обрезано', [...(await say(y, 'ы'.repeat(3000))).d.text].length === 200);
  const many = await Promise.all(Array.from({ length: 12 }, (_, i) => say(x, 'поток ' + i))), took = many.filter(q => q.d.id).length; ok('поток придержан, и сказано почему', took >= 3 && took <= 6 && many.some(q => /быстро/.test(q.d.no)), many.map(q => q.d.no ?? q.d.id));
  await wait(200); const ids = (e: typeof x.e) => said(e).map(m => m.id); ok('порядок у всех один и по возрастанию', ids(x.e).join() === ids(y.e).join() && ids(x.e).every((n, i, l) => !i || n > l[i - 1]), [ids(x.e), ids(y.e)]);
  const late = await y.c.events(y.lease, one.id); await until(() => late.has('hello')); const rest = late.list.find(q => q.ev === 'hello')!.data.chat; ok('после обрыва приходит только пропущенное', rest.length === ids(x.e).length - 1 && rest.every((m: any) => m.id > one.id), rest); late.stop();
  const lost = await new Client().post('say', { lease: x.lease, text: 'чужой' }); ok('без входа не напишешь', lost.code === 401); ok('с чужой страницы тоже', (await y.c.post('say', { lease: x.lease, text: 'чужая аренда' })).d.taken === true);
  // чат на ферме: слышат только те, кто на ней стоит
  {
    const [h, g, far] = await Promise.all([make('Хозяин'), make('Гость'), make('Чужой')]), here = (w: typeof x, text: string, at: string) => w.c.post('say', { lease: w.lease, text, here: at }), heard = (w: typeof x, text: string) => said(w.e).some(m => m.text === text);
    const solo = (await here(h, 'тишина', h.login)).d; ok('слова на ферме помечены её именем', solo.here === h.login && solo.id > 1e12, solo);
    await g.c.post('visit', { lease: g.lease, to: h.login });
    const first = (await here(h, 'заходи, гость', h.login)).d; ok('гость слышит хозяина', await until(() => heard(g, 'заходи, гость')) && said(g.e).at(-1).here === h.login, said(g.e)); ok('что было до него, гость не слышит', !heard(g, 'тишина'));
    await here(g, 'спасибо', h.login); ok('хозяин слышит гостя', await until(() => heard(h, 'спасибо')));
    const all = (await say(far, 'всем привет')).d; ok('общий чат слышат и в гостях', await until(() => heard(g, 'всем привет') && heard(h, 'всем привет')) && all.here === undefined, all);
    ok('кто на своей ферме, чужого разговора не слышит', !heard(far, 'заходи, гость') && !heard(far, 'спасибо'), said(far.e));
    ok('чужое место не пройдёт', !!(await here(far, 'подслушал', h.login)).d.no); ok('и на чужой ферме нельзя сказать как на своей', !!(await here(g, 'где я', g.login)).d.no);
    const blink = await g.c.events(g.lease, all.id, first.id); await until(() => blink.has('hello')); const back = blink.list.find(q => q.ev === 'hello')!.data; ok('после обрыва приходит пропущенное на ферме', back.near.map((m: any) => m.text).join() === 'спасибо' && !back.chat.length, back); g.e = blink;
    await g.c.post('visit', { lease: g.lease, to: '' }); await here(h, 'уже ушёл?', h.login); await wait(150); ok('ушёл и больше не слышит', !heard(g, 'уже ушёл?')); ok('дома у него свой разговор', (await here(g, 'я дома', g.login)).d.here === g.login);
    await g.c.post('visit', { lease: g.lease, to: AWAY }); ok('у придуманных соседей он один', (await here(g, 'эй', AWAY)).d.here === AWAY && !(await until(() => heard(h, 'эй') || heard(far, 'эй'), 200)));
    const hello = await far.c.events(far.lease, 0, 1); await until(() => hello.has('hello')); ok('в общую переписку слова с ферм не попали', !hello.list.find(q => q.ev === 'hello')!.data.chat.some((m: any) => m.here !== undefined || /гость|спасибо/.test(m.text)));
    for (const w of [h, g, far]) w.e.stop(); hello.stop();
  }
  // новое имя и новый пароль
  {
    const [a, b, c] = await Promise.all([make('Старый'), make('Сосед'), make('Тихий')]), fresh = name('Новый'), ev = (w: typeof x, e: string) => w.e.list.filter(q => q.ev === e).map(q => q.data);
    const quiet = (await c.c.post('open')).d; quiet.state.opts.mute = [a.login, 'Кто-то']; await c.c.post('save', { lease: quiet.lease, seq: 1, state: quiet.state, final: true }); c.e.stop();
    await b.c.post('visit', { lease: b.lease, to: a.login }); await say(a, 'я ещё старый');
    ok('плохое имя не пройдёт', (await a.c.post('rename', { login: 'я'.repeat(31) })).code === 400 && (await a.c.post('rename', { login: '\u2800' })).code === 400 && (await a.c.post('rename', {})).code === 400); ok('занятое имя не пройдёт, даже другими буквами', (await a.c.post('rename', { login: b.login.toUpperCase() })).code === 409);
    const r = await a.c.post('rename', { login: ` ${fresh} ` }); ok('имя сменилось', r.code === 200 && r.d.login === fresh, r); ok('все об этом узнали', await until(() => ev(b, 'renamed').some(q => q.from === a.login && q.to === fresh)));
    ok('гость видит новое имя хозяина', await until(() => ev(b, 'people').at(-1).room === fresh && ev(b, 'people').at(-1).list.some((s: any) => s.login === fresh)), ev(b, 'people').at(-1)); ok('сессия цела, имя новое', (await a.c.get('me')).d.login === fresh);
    ok('слова на ферме идут под новым именем', (await a.c.post('say', { lease: a.lease, text: 'я уже новый', here: fresh })).d.who === fresh); const old = await b.c.events(b.lease); await until(() => old.has('hello')); ok('прежние слова подписаны новым', old.list.find(q => q.ev === 'hello')!.data.chat.some((m: any) => m.text === 'я ещё старый' && m.who === fresh)); old.stop();
    const inn = new Client(); ok('старое имя для входа не годится', (await inn.post('login', { login: a.login, password: 'secret8' })).code === 401); ok('а новое годится', (await inn.post('login', { login: fresh, password: 'secret8' })).d.login === fresh);
    const mute = (await c.c.post('open')).d.state.opts.mute; ok('у кого он заглушён, у того и остался', mute.includes(fresh) && !mute.includes(a.login) && mute.includes('Кто-то'), mute);
    const free = new Client(); ok('старое имя свободно', (await free.post('register', { login: a.login, password: 'secret8' })).code === 200); ok('в гости ходят по новому имени', (await b.c.post('visit', { lease: b.lease, to: fresh })).d.login === fresh);
    const odd = `😀 <b>"${fresh.slice(-6)}'&\\ 👨‍👩‍👧!`, o = await a.c.post('rename', { login: odd.replace(' ', '   ') }); ok('имя из любых символов, лишние пробелы убраны', o.d.login === odd, o); ok('в гости к такому имени', (await b.c.post('visit', { lease: b.lease, to: odd })).d.login === odd);
    ok('вход с таким именем', (await inn.post('login', { login: ` ${odd} `, password: 'secret8' })).d.login === odd); ok('имя вернулось', (await a.c.post('rename', { login: fresh })).d.login === fresh);
    ok('чужой пароль не подойдёт', (await a.c.post('password', { old: 'nope', password: 'secret9' })).code === 403); ok('короткий не пройдёт', (await a.c.post('password', { old: 'secret8', password: '12' })).code === 400);
    ok('тридцать символов можно', (await b.c.post('rename', { login: '🦊'.repeat(20) + fresh.slice(-10) })).code === 200 && (await b.c.post('rename', { login: b.login })).code === 200);
    ok('пароль сменился', (await a.c.post('password', { old: 'secret8', password: 'secret9' })).code === 200); ok('здесь вход остался, на другом устройстве нужен заново', (await a.c.get('me')).d.login === fresh && !(await inn.get('me')).d.login);
    ok('старый пароль больше не подходит', (await inn.post('login', { login: fresh, password: 'secret8' })).code === 401); ok('новый подходит', (await inn.post('login', { login: fresh, password: 'secret9' })).code === 200);
    for (const w of [a, b]) w.e.stop();
  }
  const raw = async (w: typeof x, name: string, more = {}) => (await w.c.post('game', { lease: w.lease, act: name, ...more })).d, act: typeof raw = async (w, name, more) => { for (let r; ; await wait(300)) if (!(r = await raw(w, name, more)).no?.startsWith('Слишком быстро')) return r; }, news = (w: typeof x) => w.e.list.filter(q => q.ev === 'game').map(q => q.data), tab = (w: typeof x) => news(w).filter(d => d.table).at(-1)?.table;
  // сапёр вдвоём: приглашение, ходы, уход
  {
    const [a, b, c, d] = await Promise.all([make('Аня'), make('Боря'), make('Вика'), make('Гена')]);
    await until(() => [a, b, c, d].every(w => w.e.has('hello'))); ok('сначала стола нет', a.e.list.find(q => q.ev === 'hello')!.data.game.table === null); ok('без входа нельзя', (await new Client().post('game', { act: 'open' })).code === 401); ok('чужая вкладка не ходит', (await a.c.post('game', { lease: 'x', act: 'open' })).d.taken === true);
    ok('друзья в списке, меня в нём нет', await (async () => { const m = (await a.c.get('mates')).d; return [b, c].every(w => m.some((q: any) => q.login === w.login && !q.busy && !q.away)) && !m.some((q: any) => q.login === a.login); })());
    let t = (await act(a, 'call', { to: b.login, size: 'm' })).table; ok('позвала: стол готов, ждём друга', t?.size === 'm' && t.cells === '.'.repeat(160) && t.calls.join() === b.login && t.seats.length === 1, t);
    ok('приглашение дошло', await until(() => news(b).some(d => d.call?.from === a.login && d.call.size === 'm'))); const { room } = news(b).find(d => d.call).call; ok('сразу второй раз не дёргаем', !!(await act(a, 'call', { to: b.login })).no); ok('кого нет в игре, не позвать', !!(await act(a, 'call', { to: 'никого такого нет' })).no);
    ok('без приглашения не сесть', !!(await act(c, 'join', { room })).no && !!(await act(c, 'join', { room: 'нет' })).no); await act(a, 'call', { to: c.login }); ok('позвать можно нескольких', await until(() => news(c).some(d => d.call)));
    t = (await act(b, 'join', { room })).table; ok('сел рядом', t.seats.length === 2 && t.seats.map((s: any) => s.side).join() === 'a,b' && !t.calls.length, t); ok('подруга это видит', await until(() => tab(a)?.seats.length === 2)); ok('третьей места нет, и плашка у неё пропала', await until(() => news(c).some(d => d.off === room)) && !!(await act(c, 'join', { room })).no);
    ok('в списке видно, что они заняты', (await c.c.get('mates')).d.find((q: any) => q.login === a.login)?.busy === b.login); ok('занятого не позвать', !!(await act(c, 'call', { to: a.login })).no);
    ok('кривой номер стола', !!(await act(c, 'join', { room: { toString: 1 } })).no && (await act(c, 'no', { room: [room] })).table === null);
    t = (await act(b, 'dig', { i: 75, first: true })).table; ok('друг копнул первым', t.phase === 'play' && t.cells[75] === '0' && t.seats[1].dug > 3 && t.last.side === 'b' && t.t0 > 0, t); ok('у обоих одно поле', await until(() => tab(a)?.cells === t.cells));
    ok('где жабы, страница не знает', !/toad|flag"/.test(JSON.stringify([news(a), news(b)])) && !/[*+]/.test(t.cells)); const shut = [...t.cells].map((v, i) => v === '.' ? i : -1).filter(i => i >= 0);
    await Promise.all([act(a, 'flag', { i: shut[0] }), act(b, 'flag', { i: shut[1] })]); ok('флажки своего цвета видны обоим', await until(() => [a, b].every(w => tab(w).cells[shut[0]] === 'a' && tab(w).cells[shut[1]] === 'b')) && tab(a).left === 24, tab(a)?.left); t = (await act(b, 'flag', { i: shut[0] })).table; ok('друг может убрать мой флажок', t.cells[shut[0]] === '.');
    for (const i of [-1, 160, 1.5, '3', null, 1e9]) await act(a, 'dig', { i }); ok('кривые ходы ничего не меняют', (await act(a, 'dig', { i: -5 })).table.cells === t.cells); ok('непонятный ход', !!(await act(a, 'съесть')).no); ok('посреди игры поле не сменить', (await act(a, 'again', { size: 's' })).table.size === 'm');
    await act(a, 'at', { i: 12 }); ok('друг видит, куда я смотрю', await until(() => news(b).some(d => d.at === 12 && d.side === 'a')) && !news(a).some(d => d.at !== undefined)); await act(a, 'say', { text: ' <b>Сюда!</b>\n ' + 'я'.repeat(200) }); ok('слова дошли только другу', await until(() => news(b).some(d => d.who === a.login && d.say.startsWith('<b>Сюда!</b> я') && d.say.length === 90)) && !news(a).some(d => d.say)); 
    ok('копнули первыми разом: второе нажатие не будит жабу', (await act(a, 'dig', { i: shut[0], first: true })).table.cells === t.cells); ok('отказ приходит вместе со столом', (await act(a, 'join', { room: 'нет' })).table?.cells === t.cells);
    const [f0, f1] = [shut[2], shut[3]]; await Promise.all([act(a, 'flag', { i: f0, on: true }), act(b, 'flag', { i: f0, on: true })]); await act(b, 'flag', { i: f1, on: false }); ok('отметили одну клетку разом: флажок на месте', await until(() => 'ab'.includes(tab(b).cells[f0]) && tab(b).cells[f1] === '.')); await act(a, 'flag', { i: f0, on: false });
    // кто-то моргнул, кто-то сменил имя
    a.e.stop(); await wait(300); const again = await a.c.events(a.lease); ok('страница перезагрузилась: стол на месте', await until(() => again.has('hello')) && again.list.find(q => q.ev === 'hello')!.data.game.table.cells === t.cells); a.e = again; const nick = name('Анна'); await a.c.post('rename', { login: nick }); ok('друг видит новое имя', await until(() => tab(b).seats[0].login === nick)); await a.c.post('away', { lease: a.lease, on: true }); ok('и что игра свёрнута', await until(() => tab(b).seats[0].state === 'away')); await a.c.post('away', { lease: a.lease, on: false });
    // до конца: копаем всё подряд, пока не кончатся сердечки или клетки
    for (let i = 0; i < 160 && !['won', 'lost'].includes(t.phase); i++) t = (await act(i % 2 ? a : b, 'dig', { i })).table; ok('игра доиграна', ['won', 'lost'].includes(t.phase) && t.t1 >= t.t0 && await until(() => tab(a).phase === t.phase && tab(a).cells === t.cells), t.phase); if (t.phase === 'lost') ok('в конце жабы видны', t.hearts === 0 && t.cells.replace(/[^*]/g, '').length === 3 && /[+]/.test(t.cells), t.cells);
    // играем, пока не победим: награда тем, кто сидел за столом, и вдвое больше, потому что вдвоём
    for (let k = 0; k < 6 && t.phase !== 'won'; k++) {
      await wait(600); t = (await act(a, 'again', { size: 's' })).table;
      for (let i = 0; i < 80 && !['won', 'lost'].includes(t.phase); i++) {
        const s = solve('s', t.cells), at = { i: t.phase === 'new' ? 36 : s.safe[0] ?? s.guess }, two = (await Promise.all([act(a, 'dig', at), act(b, 'dig', at)])).map(r => r.table).sort((x, y) => y.v - x.v);
        t = two[0];
      }
    }
    ok('победа: обоим двойная награда', t.phase === 'won' && t.seats.every((s: any) => s.prize === 2) && t.seats[0].dug + t.seats[1].dug === 70, t.seats);
    const was = t.round; await act(b, 'quit'); t = (await act(a, 'call', { to: d.login, size: 'm' })).table; ok('зову с доигранного стола: на нём сразу новое поле, и то, что выбрано', t.phase === 'new' && t.size === 'm' && t.round === was + 1 && t.cells === '.'.repeat(160) && t.hearts === 3, t);
    ok('место свободно: зовём другого, и он видит это поле', await until(() => news(d).some(q => q.call?.room === room && q.call.size === 'm'))); const late = (await act(d, 'join', { room })).table; ok('сел после победы: играем заново, чужой награды нет', late?.phase === 'new' && late.seats.length === 2 && late.seats.every((s: any) => !s.prize), late?.seats);
    t = (await act(a, 'again', { size: 's' })).table; ok('ещё раз: новое чистое поле', t.phase === 'new' && t.round === was + 2 && t.cells === '.'.repeat(80) && t.seats.every((s: any) => !s.dug && !s.prize) && t.hearts === 3, t);
    ok('ушла: у неё стола нет', (await act(a, 'quit')).table === null); ok('друг остался один и может позвать ещё кого-то', await until(() => tab(d).seats.length === 1 && tab(d).seats[0].side === 'b')); await act(d, 'call', { to: c.login }); ok('приглашение от него', await until(() => news(c).filter(q => q.call).at(-1)?.call.from === d.login)); const other = name('Виктория'); await c.c.post('rename', { login: other }); ok('позванная сменила имя: зовущий это видит', await until(() => tab(d).calls.join() === other), tab(d)?.calls); c.login = other;
    await act(c, 'no', { room }); ok('отказалась: он это видит', await until(() => news(d).some(q => q.no === c.login) && !tab(d).calls.length)); ok('после отказа сразу снова не позвать', !!(await act(d, 'call', { to: c.login })).no); ok('стол закрыт: по старому приглашению не сесть', (await act(d, 'quit')).table === null && !!(await act(c, 'join', { room })).no);
    a.e.stop(); await wait(250); a.e = await a.c.events(a.lease); await until(() => a.e.has('hello')); const prize = a.e.list.find(q => q.ev === 'hello')!.data.game.results.at(-1); ok('о победе помнят, даже если за столом уже новая игра', prize?.key === `${room}/${was}` && prize.size === 's' && prize.prize === 2 && prize.sec >= 1, prize);
    t = (await act(b, 'call', { to: c.login, size: 'm' })).table; for (let i = 0; i < 160 && t.phase !== 'lost' && t.phase !== 'won'; i++) t = (await act(b, 'dig', { i })).table; await act(b, 'call', { to: d.login, size: 'l' }); ok('доиграл один и позвал второго на другое поле: первый тоже видит новое', await until(() => [c, d].every(w => news(w).filter(q => q.call?.from === b.login).at(-1)?.call.size === 'l')), [c, d].map(w => news(w).filter(q => q.call).at(-1))); await act(b, 'quit');
    const lone = (await act(c, 'open', { size: 'нет такого' })).table; ok('одному тоже можно, странное поле становится обычным', lone.size === 's' && lone.seats.length === 1); const fast = await Promise.all(Array.from({ length: 120 }, () => raw(c, 'flag', { i: 3 }))); ok('слишком быстрые ходы не проходят', fast.some(r => r.no) && fast.some(r => r.table)); d.e.stop(); for (const w of [a, b, c]) w.e.stop();
  }
  // шахматы вдвоём и с Иваном
  {
    const [a, b, c] = await Promise.all([make('Инга'), make('Олег'), make('Тася')]), go = (w: typeof x, m: unknown, n: unknown, more = {}) => act(w, 'move', { m, n, ...more }).then(r => r.table), both = (moves: string) => until(() => [a, b].every(w => tab(w)?.moves === moves));
    await until(() => [a, b, c].every(w => w.e.has('hello'))); let t = (await act(a, 'call', { to: b.login, game: 'chess', color: 'b' })).table; ok('шахматы: доска готова, ждём друга', t?.game === 'chess' && t.moves === '' && t.phase === 'new' && t.white === 'b' && t.ivan === 0 && t.calls.join() === b.login, t);
    ok('позванному играть белыми', await until(() => news(b).some(d => d.call?.game === 'chess' && d.call.white === true))); const { room } = news(b).find(d => d.call).call; t = (await act(b, 'join', { room })).table; ok('сели за доску', t.seats.length === 2 && t.phase === 'new');
    ok('чёрные первыми не ходят', (await go(a, 'e7e5', 0)).moves === ''); t = await go(b, 'e2e4', 0); ok('белые пошли', t.moves === 'e2e4' && t.phase === 'play' && t.t0 > 0 && await both('e2e4')); for (const [m, n] of [['e7e4', 1], ['e7e9', 1], ['', 1], [7, 1], [null, 1], ['e7e5', 0], ['e7e5', 2], ['e7e5', '1'], ['e7e5q', 1]] as const) await go(a, m, n); ok('кривые ходы ничего не меняют', (await go(b, 'd2d4', 1)).moves === 'e2e4');
    await go(a, 'e7e5', 1); ok('чужими фигурами не ходят', (await go(a, 'g1f3', 2, { ivan: true })).moves === 'e2e4 e7e5' && await both('e2e4 e7e5')); ok('сапёр за доской не копает', (await act(a, 'dig', { i: 3 })).table.game === 'chess' && (await act(a, 'flag', { i: 3 })).table.moves === 'e2e4 e7e5');
    t = (await act(a, 'ask', { what: 'back' })).table; ok('просит вернуть ход', t.ask?.side === 'a' && t.ask.what === 'back' && await until(() => !!tab(b).ask)); ok('сам себе не ответит', !!(await act(a, 'answer', { yes: true, what: 'back', n: 2 })).table.ask); ok('ответ на другой вопрос не считается', (await act(b, 'answer', { yes: true, what: 'draw', n: 2 })).table.phase === 'play' && !!(await act(b, 'answer', { yes: true, what: 'back', n: 1 })).table.ask); await act(b, 'answer', { yes: false, what: 'back', n: 2 }); ok('отказ дошёл', await until(() => news(a).some(d => d.nope === 'back' && d.who === b.login)) && !tab(a).ask);
    ok('до следующего хода о том же больше не просят', !!(await act(a, 'ask', { what: 'back' })).no && !tab(a).ask); t = (await act(a, 'ask', { what: 'draw' })).table; ok('а о другом можно', t.ask?.what === 'draw'); await act(b, 'answer', { yes: false, what: 'draw', n: 2 }); t = (await act(b, 'ask', { what: 'back' })).table; ok('кто отказал, сам просить может', t.ask?.side === 'b' && t.ask.what === 'back', t); await act(a, 'answer', { yes: false, what: 'back', n: 2 });
    await go(b, 'g1f3', 2); await act(a, 'ask', { what: 'back' }); t = (await act(b, 'answer', { yes: true, what: 'back', n: 3 })).table; ok('разрешил: вернулись оба хода', t.moves === 'e2e4' && !t.ask && await both('e2e4')); await go(a, 'c7c5', 1); await act(a, 'ask', { what: 'draw' }); t = (await act(b, 'ask', { what: 'draw' })).table; ok('оба предложили ничью', t.phase === 'over' && t.end === 'agreed' && t.winner === '' && t.seats.every((q: any) => q.prize === 1), t); ok('после конца не ходят', (await go(b, 'g1f3', 2)).moves === 'e2e4 c7c5');
    t = (await act(b, 'again')).table; ok('ещё раз: цвета поменялись', t.round === 2 && t.white === 'a' && t.phase === 'new' && t.moves === '' && t.seats.every((q: any) => !q.prize)); await go(a, 'f2f3', 0); await go(b, 'e7e5', 1); await go(a, 'g2g4', 2); t = await go(b, 'd8h4', 3); ok('мат', t.phase === 'over' && t.end === 'mate' && t.winner === 'b' && t.t1 >= t.t0, t);
    const last = async (w: typeof x) => { w.e.stop(); await wait(250); w.e = await w.c.events(w.lease); await until(() => w.e.has('hello')); return w.e.list.find(q => q.ev === 'hello')!.data.game; }, [ha, hb] = await Promise.all([last(a), last(b)]); ok('итог помнят оба', hb.results.length === 2 && hb.results[1].game === 'chess' && hb.results[1].score === 1 && hb.results[1].gold === 60 && hb.results[0].score === 0 && ha.results[1].score === -1 && ha.results[1].gold === 0 && ha.results[1].key === `${room}/2` && ha.table.moves === 'f2f3 e7e5 g2g4 d8h4', [ha.results, hb.results]);
    t = (await act(a, 'again', { game: 'mines', size: 's' })).table; ok('за тем же столом сели в сапёра', t.game === 'mines' && t.cells.length === 80 && t.round === 3 && t.seats.length === 2); t = (await act(a, 'again', { game: 'chess' })).table; ok('и обратно в шахматы', t.game === 'chess' && t.round === 4); const [w, k] = t.white === 'a' ? [a, b] : [b, a]; await go(w, 'e2e4', 0); ok('начатую партию заново не начать', (await act(k, 'again')).table.round === 4); t = (await act(k, 'resign')).table; ok('сдался', t.end === 'resign' && t.winner === t.white, t);
    const five = await Promise.all([a, b].map(w => raw(w, 'again', { round: 4 }))); t = five[0].table; ok('оба нажали «Ещё раз» разом: партия одна', five.every(r => r.table.round === 5 && r.table.white === t.white), five); await until(() => tab(b).round === 5); const first = t.white === 'a' ? a : b; await go(first, 'e2e4', 0); await act(b, 'quit'); ok('друг ушёл посреди партии: победа', await until(() => tab(a).end === 'left' && tab(a).winner === 'a' && tab(a).seats.length === 1), tab(a)); ok('ушедшему сразу говорят о поражении', news(b).some(d => d.results?.at(-1)?.key === `${room}/5` && d.results.at(-1).score === -1)); const lb = await last(b); ok('у ушедшего стола нет, а поражение записано', lb.table === null && lb.results.at(-1).score === -1 && lb.results.length === 4, lb);
    t = (await act(a, 'again', { ivan: 2, color: 'w' })).table; ok('вместо друга сел Иван', t.ivan === 2 && t.white === 'a' && t.phase === 'new', t); await go(a, 'e2e4', 0); t = await go(a, 'e7e5', 1, { ivan: true }); ok('страница ходит за Ивана', t.moves === 'e2e4 e7e5'); ok('но не за него в свой ход', (await go(a, 'd7d5', 2, { ivan: true })).moves === 'e2e4 e7e5'); t = (await act(a, 'ask', { what: 'back' })).table; ok('Иван разрешает вернуть ход сразу', t.moves === '' && t.phase === 'new' && !t.ask); ok('вернуть больше нечего', (await act(a, 'ask', { what: 'back' })).table.moves === ''); await go(a, 'd2d4', 0); t = (await act(a, 'resign')).table; ok('сдалась Ивану', t.end === 'resign' && t.winner === 'b');
    t = (await act(a, 'again', { ivan: 9 })).table; ok('странная сила Ивана не меняет прежнюю', t.ivan === 2 && t.white === 'b', t); await act(a, 'call', { to: c.login }); await until(() => news(c).some(d => d.call)); const { white } = news(c).find(d => d.call).call; t = (await act(c, 'join', { room })).table; ok('друг сел вместо Ивана: новая партия, и фигуры те, какие обещали', t.ivan === 0 && t.seats.length === 2 && t.moves === '' && t.round === 8 && (t.white === t.seats.find((s: any) => s.login === c.login).side) === white, [t, white]);
    // ждали друга в одной игре, а потом передумали: плашка у него меняется, а выбранный цвет остаётся
    await act(a, 'quit'); await act(c, 'quit'); const wish = news(c).length; t = (await act(a, 'open', { game: 'chess', color: 'w' })).table; ok('друг ушёл, стол новый', t.round === 1 && t.white === 'a'); await wait(8200); await act(a, 'call', { to: c.login }); await until(() => news(c).slice(wish).some(d => d.call)); await act(a, 'again', { game: 'mines', size: 'l' }); ok('теперь его зовут в сапёра', await until(() => news(c).slice(wish).filter(d => d.call).at(-1)?.call.size === 'l')); await act(a, 'again', { game: 'chess', color: 'b' }); ok('и снова в шахматы, белыми', await until(() => news(c).slice(wish).filter(d => d.call).at(-1)?.call.white === true)); t = (await act(a, 'again', { ivan: 1 })).table; ok('не дождались: вместо друга Иван, цвет прежний', t.ivan === 1 && t.white === 'b' && !t.calls.length && await until(() => news(c).at(-1)?.off === t.id), t);
    t = (await raw(a, 'again', { round: t.round - 1, ivan: 3 })).table; ok('второй выбор уровня важнее первого, даже если пришёл вдогонку', t.ivan === 3, t); const lone = (await act(b, 'open', { game: 'chess', ivan: 3, color: 'w' })).table; ok('с Иваном можно начать сразу', lone.ivan === 3 && lone.white === 'a' && lone.seats.length === 1); for (const w of [a, b, c]) w.e.stop();
  }
  // шашки вдвоём и с Иваном
  {
    const [a, b] = await Promise.all([make('Зина'), make('Яша')]), go = (w: typeof x, m: unknown, n: unknown, more = {}) => act(w, 'move', { m, n, ...more }).then(r => r.table), both = (moves: string) => until(() => [a, b].every(w => tab(w)?.moves === moves)), run = async (list: string, t: any, from = 0) => { for (const [i, m] of list.split(' ').entries()) t = await go(((i + from) % 2 ? 'b' : 'a') === t.white ? a : b, m, i + from); return t; };
    await until(() => [a, b].every(w => w.e.has('hello'))); let t = (await act(a, 'call', { to: b.login, game: 'checkers', color: 'w' })).table; ok('шашки: доска готова, ждём друга', t?.game === 'checkers' && !('size' in t) && t.moves === '' && t.phase === 'new' && t.white === 'a' && t.calls.join() === b.login, t); ok('позванный знает игру и что играет чёрными', await until(() => news(b).some(d => d.call?.game === 'checkers' && d.call.white === false)), news(b).filter(d => d.call));
    t = (await act(b, 'join', { room: news(b).find(d => d.call).call.room })).table; ok('сели', t.seats.length === 2 && t.phase === 'new'); ok('чёрные первыми не ходят', (await go(b, 'f6g5', 0)).moves === ''); t = await run('e3d4 f6g5 g3f4', t); ok('ходы дошли до обоих', t.phase === 'play' && await both('e3d4 f6g5 g3f4'));
    for (const m of ['h6g7', 'b6a5', 'g5e3', 'g5c5', 'g5e3c5a3', 'G5E3C5', 'g5:c5', 'g5 e3 c5', '', 5, null, ['g5e3c5']]) await go(b, m, 3); for (const n of [2, 4, '3', undefined]) await go(b, 'g5e3c5', n); ok('бить надо, и до конца: остальное не принимается', (await go(a, 'c3b4', 3)).moves === 'e3d4 f6g5 g3f4'); t = await go(b, 'g5e3c5', 3); ok('побил две', t.moves.endsWith('g5e3c5') && t.phase === 'play');
    t = await run('d2e3 d6e5 e1d2 e7d6 c3d4 e5c3e1h4 a3b4 c5a3 c1d2 a3c1 g1f2 h4e1c3 h2g3 c1f4h2 a1b2 c3a1', t, 4); ok('все съедены: победа чёрных', t.phase === 'over' && t.end === 'beat' && t.winner === 'b' && t.tally.b === 1 && t.tally.a === 0, t);
    const last = async (w: typeof x) => { w.e.stop(); await wait(250); w.e = await w.c.events(w.lease); await until(() => w.e.has('hello')); return w.e.list.find(q => q.ev === 'hello')!.data.game; }, [ha, hb] = await Promise.all([last(a), last(b)]); ok('итоги у обоих, монеты у победителя', hb.results.map((q: any) => [q.game, q.score, q.gold]).join() === 'checkers,1,50' && ha.results.map((q: any) => [q.game, q.score, q.gold]).join() === 'checkers,-1,0', [ha.results, hb.results]);
    t = (await act(b, 'again')).table; ok('ещё раз: белые у другого, счёт прежний', t.white === 'b' && t.phase === 'new' && t.tally.b === 1); t = await run('c3d4 h6g5', t); await act(b, 'ask', { what: 'draw' }); t = (await act(a, 'answer', { yes: false, what: 'draw', n: 2 })).table; ok('от ничьей отказались', t.phase === 'play' && !t.ask, t); await act(a, 'ask', { what: 'back' }); t = (await act(b, 'answer', { yes: true, what: 'back', n: 2 })).table; ok('вернули ход', t.moves === 'c3d4', t); t = (await act(a, 'resign')).table; ok('сдался', t.end === 'resign' && t.winner === 'b' && (await last(b)).results.at(-1).gold === 0, t);
    t = (await act(a, 'again', { game: 'xo' })).table; ok('пересели в крестики-нолики и обратно', t.game === 'xo' && t.size === 's' && (t = (await act(b, 'again', { game: 'checkers' })).table).game === 'checkers' && !('size' in t) && t.moves === '', t); await act(b, 'quit');
    t = (await act(a, 'again', { ivan: 2, color: 'w' })).table; ok('с Иваном', t.ivan === 2 && t.white === 'a' && t.game === 'checkers', t); await go(a, 'c3d4', 0); t = await go(a, 'b6a5', 1, { ivan: true }); ok('страница ходит за Ивана', t.moves === 'c3d4 b6a5'); ok('Иван возвращает ход сразу', (await act(a, 'ask', { what: 'back' })).table.moves === ''); for (const w of [a, b]) w.e.stop();
  }
  // крестики-нолики вдвоём и с Иваном
  {
    const [a, b, c] = await Promise.all([make('Рита'), make('Гоша'), make('Лиза')]), go = (w: typeof x, m: unknown, n: unknown, more = {}) => act(w, 'move', { m, n, ...more }).then(r => r.table), both = (moves: string) => until(() => [a, b].every(w => tab(w)?.moves === moves)), run = async (list: string, t: any) => { for (const [i, m] of list.split(' ').entries()) t = await go((i % 2 ? 'b' : 'a') === t.white ? a : b, m, i); return t; };
    await until(() => [a, b, c].every(w => w.e.has('hello'))); let t = (await act(a, 'call', { to: b.login, game: 'xo', size: 'l', color: 'b' })).table; ok('крестики-нолики: большое поле готово, ждём друга', t?.game === 'xo' && t.size === 'l' && t.moves === '' && t.phase === 'new' && t.white === 'b' && t.ivan === 0 && t.calls.join() === b.login, t);
    ok('позванный знает поле и что играет крестиками', await until(() => news(b).some(d => d.call?.game === 'xo' && d.call.size === 'l' && d.call.white === true))); await act(a, 'again', { size: 's' }); ok('передумал о поле: приглашение другое', await until(() => news(b).filter(d => d.call).at(-1)?.call.size === 's' && news(b).filter(d => d.call).at(-1)?.call.white === true)); const { room } = news(b).filter(d => d.call).at(-1)!.call; t = (await act(b, 'join', { room })).table; ok('сели', t.seats.length === 2 && t.size === 's' && t.phase === 'new' && t.white === 'b');
    ok('нолики первыми не ходят', (await go(a, '4', 0)).moves === ''); t = await go(b, '4', 0); ok('крестик в середине', t.moves === '4' && t.phase === 'play' && await both('4')); for (const m of ['4', '9', '-1', '04', ' 5', '1.5', '', 'e2e4', 5, null, [5], '5 6']) await go(a, m, 1); for (const n of [0, 2, '1', undefined]) await go(a, '0', n); ok('кривые ходы ничего не меняют', (await go(b, '0', 1)).moves === '4');
    await go(a, '0', 1); await go(b, '2', 2); await go(a, '3', 3); t = await go(b, '6', 4); ok('три в ряд', t.phase === 'over' && t.end === 'line' && t.winner === 'b' && t.tally.b === 1 && t.tally.a === 0 && t.seats.every((q: any) => q.prize === 1), t); ok('после конца не ходят', (await go(a, '8', 5)).moves === '4 0 2 3 6');
    const two = await Promise.all([a, b].map(w => raw(w, 'again', { round: t.round }))); t = two[0].table; ok('оба нажали «Ещё раз» разом: партия одна, крестики перешли', two.every(r => r.table.round === t.round && r.table.white === 'a') && t.phase === 'new' && t.tally.b === 1, two.map(r => [r.table.round, r.table.white]));
    t = await run('0 1 2 4 3 5 7 6 8', t); ok('клетки кончились: ничья', t.end === 'full' && t.winner === '' && t.tally.a === 0 && t.tally.b === 1, t); t = (await act(a, 'again', { size: 'l' })).table; ok('пересели на большое поле, счёт прежний', t.size === 'l' && t.white === 'b' && t.tally.b === 1); t = await run('44 45 54 55 64 65 74 75', t); ok('четыре в ряд это ещё не победа', t.phase === 'play'); t = await go(b, '84', 8); ok('пять в ряд', t.end === 'line' && t.winner === 'b' && t.tally.b === 2, t);
    const last = async (w: typeof x) => { w.e.stop(); await wait(250); w.e = await w.c.events(w.lease); await until(() => w.e.has('hello')); return w.e.list.find(q => q.ev === 'hello')!.data.game; }, [ha, hb] = await Promise.all([last(a), last(b)]); ok('итоги помнят оба, и монеты разные', hb.results.map((q: any) => q.gold).join() === '10,0,40' && hb.results.every((q: any) => q.game === 'xo') && ha.results.map((q: any) => q.score).join() === '-1,0,-1' && ha.table.size === 'l', [ha.results, hb.results]);
    t = (await act(a, 'again')).table; await run('0 1', t); await act(a, 'ask', { what: 'back' }); t = (await act(b, 'answer', { yes: true, what: 'back', n: 2 })).table; ok('вернули ход', t.moves === (t.white === 'a' ? '' : '0'), t); if (t.white === 'a') await go(a, '0', 0); await go(b, '1', 1); await act(a, 'ask', { what: 'draw' }); t = (await act(b, 'answer', { yes: true, what: 'draw', n: 2 })).table; ok('согласились на ничью', t.end === 'agreed' && !t.winner, t);
    t = (await act(b, 'again', { game: 'chess' })).table; ok('за тем же столом сели в шахматы, счёт заново', t.game === 'chess' && !t.tally?.b, t); t = (await act(b, 'again', { game: 'xo' })).table; ok('и обратно', t.game === 'xo' && t.size === 's' && t.moves === ''); t = await run('0 4', t); await act(b, 'quit'); ok('друг ушёл посреди партии: победа', await until(() => tab(a).end === 'left' && tab(a).winner === 'a')); ok('за короткую партию без монет', (await last(a)).results.at(-1).gold === 0);
    t = (await act(a, 'call', { to: c.login, size: 'l' })).table; const ask = () => news(c).filter(d => d.call).at(-1)?.call, { round } = t; ok('позвала с доигранного стола: на нём уже новая партия, и поле то, что выбрано', t.phase === 'new' && t.size === 'l' && t.moves === '' && t.calls.join() === c.login, t);
    ok('позванная видит это поле и чем играет', await until(() => ask()?.size === 'l' && ask().white === (t.white !== 'a')), ask()); t = (await act(c, 'join', { room: ask().room })).table; ok('села, и партия та самая', t.size === 'l' && t.round === round && t.seats.length === 2 && t.phase === 'new', t);
    await act(a, 'again', { game: 'mines' }); t = (await raw(c, 'again', { round, size: 'l', of: 'xo' })).table; ok('подруга в тот же миг выбрала поле для крестиков-ноликов: сапёру оно не достаётся', t.game === 'mines' && t.size === 's' && t.round === round + 1, t); t = (await raw(c, 'again', { round, size: 'l', of: 'mines' })).table; ok('а выбор для этой игры важен, даже если пришёл вдогонку', t.size === 'l' && t.round === round + 2, t);
    await act(c, 'quit'); await act(a, 'again', { game: 'xo' }); t = (await act(a, 'again', { ivan: 3, size: 'l', color: 'w' })).table; ok('вместо друга сел Иван', t.ivan === 3 && t.size === 'l' && t.white === 'a' && t.phase === 'new' && !t.tally?.a, t); await go(a, '44', 0); t = await go(a, '45', 1, { ivan: true }); ok('страница ходит за Ивана', t.moves === '44 45' && (await go(a, '46', 2, { ivan: true })).moves === '44 45'); ok('Иван возвращает ход сразу', (await act(a, 'ask', { what: 'back' })).table.moves === ''); for (let i = 0; i < 9; i++) t = await go(a, String(i % 2 ? 50 + i * 3 : i / 2), i, i % 2 ? { ivan: true } : {}); ok('победа над Иваном на большом поле', t.end === 'line' && t.winner === 'a' && (await last(a)).results.at(-1).gold === 70, t);
    t = (await act(a, 'again', { ivan: 1, size: 'x' })).table; ok('странное поле не меняет прежнее', t.size === 'l' && t.ivan === 1 && t.white === 'b', t); for (const w of [a, b, c]) w.e.stop();
  }
  // змейка вдвоём: готовность, отсчёт, повороты, сверка полей, пауза, уход, мирная игра
  {
    const [a, b, c] = await Promise.all([make('Улита'), make('Фёкла'), make('Хома')]); await until(() => [a, b, c].every(w => w.e.has('hello'))); const heard = (w: typeof x) => news(w).filter(d => d.turn).map(d => d.turn.join(' '));
    let t = (await act(a, 'call', { to: b.login, game: 'snake', rules: { size: 's', pace: 3, food: 3, duo: 'two', mods: ['чушь', 'open'] }, skin: 2 })).table; ok('змейка: поле готово', t.game === 'snake' && t.phase === 'new' && t.rules.mods.join() === 'open' && t.rules.size === 's' && t.seats[0].skin === 2 && Number.isInteger(t.seed), t); ok('позванный видит правила', await until(() => news(b).some(d => d.call?.game === 'snake' && d.call.rules.pace === 3 && d.call.rules.duo === 'two')));
    const room = t.id; t = (await act(b, 'join', { room, skin: 99 })).table; ok('друг сел: новая игра, правила те же', t.phase === 'new' && t.seats.length === 2 && t.rules.food === 3 && t.ready === '' && t.seats[1].skin === undefined, t); ok('пока не поехали, повороты не нужны', (await raw(a, 'turn', { round: t.round, n: 2, d: 0 })).step === 0);
    t = (await act(a, 'ready', { round: t.round })).table; ok('один готов', t.ready === 'a' && t.phase === 'new'); ok('передумал', (await act(a, 'ready', { round: t.round, on: false })).table.ready === ''); await act(a, 'ready', { round: t.round }); t = (await act(b, 'ready', { round: t.round })).table; const now = (await raw(a, 'beat')).now; ok('оба готовы: отсчёт три секунды', t.phase === 'play' && Math.abs(t.t0 - now - 3) < .5, [t.t0, now]); const { round, e } = t;
    ok('поворот записан', (await raw(a, 'turn', { round, e, n: 3, d: 0 })).step === 3); ok('друг о нём узнал', await until(() => heard(b).includes(`${round} 3a0`))); ok('повторили тот же: ответ тот же, а запись одна', (await raw(a, 'turn', { round, e, n: 3, d: 0 })).step === 3); ok('на занятый шаг второй не встаёт', (await raw(a, 'turn', { round, e, n: 3, d: 1 })).step === 4); ok('чушь не принимаем', (await Promise.all([{ n: 1.5, d: 0 }, { n: 8, d: 7 }, { n: 9999, d: 0 }, { n: 8 }, { n: 8, d: 0, round: round - 1 }, { n: 8, d: 0, e: e - 1 }].map(q => raw(a, 'turn', { round, e, ...q })))).every(r => r.step === 0));
    const same = (r: any, log: string) => { const q = new Race(() => new Snake(t.rules, t.seed, 'two', t.helm), readAll(log)); while (q.now.n < r.step) q.to(q.now.next); return q.now.mark === r.mark; }, ahead = now - Date.now() / 1000, sure = (w: typeof x) => raw(w, 'beat', { round, e, upto: Math.max(0, Math.floor((Date.now() / 1000 + ahead - t.t0) * 1000 / 95)) }), idle = async (ms: number) => { for (let k = 0; k < ms; k += 300) { await wait(300); await Promise.all([a, b].map(sure)); } };
    await idle(3300); ok('один подтвердил, второй молчит: сервер ждёт', await (async () => { const from = (await sure(a)).step; await wait(600); return from > 0 && (await sure(a)).step - from < 3; })()); await idle(1200); let r = await sure(b); ok('страница и сервер считают одно и то же поле', r.step > 3 && same(r, '3a0 4a1'), r); r = await raw(b, 'turn', { round, e, n: 1, d: 0 }); ok('поворот из прошлого достался ближайшему шагу', r.step > 5 && await until(() => heard(a).includes(`${round} ${r.step}b0`)), r); const log = `3a0 4a1 ${r.step}b0`; await idle(600);
    t = (await act(b, 'pause')).table; ok('пауза у обоих, и видно, кто попросил', t.stop > 1000 && t.why === b.login && await until(() => tab(a).stop === t.stop), t.stop); ok('сверка говорит, что игра стоит', (await raw(a, 'beat')).at === pulse(t) && (await raw(a, 'beat')).step === 0); ok('на паузе не рулят', (await raw(a, 'turn', { round, e, n: 90, d: 0 })).step === 0); ok('журнал на столе целиком', t.log === log, t.log); const stop = t.stop; t = (await act(a, 'resume')).table; ok('поворот, застрявший в пути до паузы, уже не годится', t.e === e + 1 && (await raw(a, 'turn', { round, e, n: 90, d: 0 })).step === 0); ok('снова отсчёт', t.stop === undefined && Math.abs(t.t0 + stop / 1000 - (await raw(a, 'beat')).now - 3) < .5);
    t = (await act(b, 'pause', { away: true })).table; ok('ушёл в другое окно: так и сказано', t.away === true && t.why === b.login && !t.cut && t.stop !== undefined, t); t = (await act(a, 'resume')).table; ok('продолжили: этого уже нет', t.stop === undefined && t.away === undefined && (await raw(b, 'beat')).at === pulse(t), t);
    await act(a, 'ready', { round, on: false, skin: 5 }); ok('цвет сменил посреди игры: видно обоим, игра идёт дальше', await until(() => [a, b].every(w => tab(w).seats.find((s: any) => s.side === 'a').skin === 5)) && [a, b].every(w => tab(w).phase === 'play' && tab(w).stop === undefined), tab(b));
    ok('кто-то замолчал: пауза сама', await until(() => tab(a).stop !== undefined, 11000) && !!tab(a).why && tab(a).cut === true); await act(b, 'quit'); t = await until(() => tab(a).phase === 'over') && tab(a); ok('друг ушёл: игра окончена', t.why === 'left' && t.seats.length === 1 && t.seats[0].prize === 1, t); const won = news(b).filter(d => d.results).at(-1)?.results.at(-1); ok('итог записан и ушедшему', won?.game === 'snake' && won.score === t.score && won.gold === t.score * 2 && won.key === `${room}/${round}` && /^s33t/.test(won.code), won);
    t = (await act(a, 'call', { to: c.login, rules: { size: 'm', pace: 2, food: 1, duo: 'one', mods: ['calm'] } })).table; ok('зовёт другого в мирную, одну на двоих', t.phase === 'new' && t.rules.duo === 'one' && t.rules.mods.join() === 'calm'); await until(() => news(c).some(d => d.call)); t = (await act(c, 'join', { room })).table; const { helm } = t; ok('закончить раньше начала нельзя', (await act(c, 'finish')).table.phase === 'new'); await act(a, 'ready', { round: t.round }); await act(a, 'pause', { shut: true }); ok('закрыл окно до начала: он уже не на старте', await until(() => tab(c).ready === '' && tab(c).seats.find((s: any) => s.side === 'a').state === 'away')); await act(a, 'ready', { round: t.round }); ok('открыл: снова здесь', await until(() => tab(c).seats.every((s: any) => s.state === 'here')));
    await act(c, 'ready', { round: t.round }); await act(a, 'pause', { shut: true }); ok('закрыл окно посреди игры: пауза', await until(() => tab(c).stop !== undefined && tab(c).seats.find((s: any) => s.side === 'a').state === 'away')); let bad = await act(c, 'resume'); ok('один друг её не продолжит', /ещё не здесь/.test(bad.no) && bad.table.stop !== undefined, bad.no); ok('а того, кто закрыл окно, позвали назад', await until(() => news(a).some(d => d.wait === c.login))); await raw(a, 'beat'); ok('вернулся к столу: можно', await until(() => tab(c).seats.every((s: any) => s.state === 'here')) && (await act(c, 'resume')).table.stop === undefined);
    t = (await act(c, 'finish')).table; ok('мирную заканчивают кнопкой, монет нет', t.phase === 'over' && t.why === 'done' && await until(() => news(a).some(d => d.table?.why === 'done')), t);
    t = (await act(a, 'again', { ready: true })).table; ok('ещё раз: первый уже готов, рулят наоборот', t.phase === 'new' && t.ready === 'a' && t.helm !== helm && t.rules.duo === 'one', t); t = (await raw(c, 'again', { ready: true, round: t.round - 1 })).table; ok('оба нажали разом: игра одна и сразу началась', t.phase === 'play' && t.round === tab(a).round, [t.phase, t.round]); ok('начатую другой не заменить', (await act(a, 'again', { game: 'xo' })).table.game === 'snake'); await act(a, 'pause', { shut: true }); await act(c, 'finish'); t = (await act(c, 'again', { game: 'xo' })).table; ok('закрыл окно со змейкой, а за столом другая игра: он снова здесь', t.game === 'xo' && t.seats.every((s: any) => s.state === 'here'), t.seats); await act(c, 'quit'); t = (await act(a, 'again', { game: 'mines' })).table; ok('после змейки можно в сапёра', t.game === 'mines' && !('log' in t)); for (const w of [a, b, c]) w.e.stop();
  }
  // архив: только когда у проверки есть доступ к базе
  if (process.env.PGHOST) {
    const db = await import('../server/db.ts'), seen = async () => { const v = (await x.c.post('visit', { lease: x.lease, to: y.login })).d; if (!v.no) await x.c.post('visit', { lease: x.lease, to: '' }); return !v.no; }, age = (days: number) => db.pool.query(`update farms set saved_at = now() - make_interval(secs => $2) where user_id = (select id from users where login = $1)`, [y.login, days * 86400]);
    const mine = (await y.c.post('open')).d; mine.state.gold = 777; mine.state.items = { carrot: 5 }; await y.c.post('save', { lease: mine.lease, seq: 1, state: mine.state, final: true }); y.e.stop();
    await age(6.9); await db.archive(); ok('неделя ещё не прошла: ферма на виду', await seen());
    await age(7.1); await db.archive(); ok('не заходил неделю: в списке его нет', !(await x.c.get('players')).d.some((q: any) => q.login === y.login)); const no = (await x.c.post('visit', { lease: x.lease, to: y.login })).d; ok('в гости не пускают и говорят почему', /архив/.test(no.no), no);
    const home = (await y.c.post('open')).d; ok('вернулся: ферма цела', home.stored === true && home.state.gold === 777 && home.state.items.carrot === 5 && home.away > 6e5, [home.stored, home.state?.gold, home.away]); ok('и его снова видно', await seen());
    ok('второй раз про архив не говорим', !(await y.c.post('open')).d.stored); await db.pool.end();
  }
  x.e.stop(); y.e.stop();
}

// гардероб: список картинок и чужой облик
{
  const list = await fetch(BASE + '/art/wear.json'), tag = list.headers.get('etag') || '', body = await list.json() as any; ok('описание вещей отдаётся, даже если картинок ещё нет', list.status === 200 && typeof body.v === 'string' && !!body.items && typeof body.items === 'object', body);
  ok('его надолго не запоминают', /no-cache/.test(list.headers.get('cache-control') || '') && !!tag, [...list.headers]); ok('а если не менялось, второй раз не шлют', (await fetch(BASE + '/art/wear.json', { headers: { 'If-None-Match': tag } })).status === 304);
  const bad = ['wear/..%2fwear.json', 'wear/..%2f..%2fpackage.json', 'wear/нет.webp', 'wear/a.b.webp', 'wear/x.png', 'wear/x/y.webp', 'wear/', 'wear', 'wear/.webp', 'other/x.webp'], got = await Promise.all(bad.map(async n => (await fetch(`${BASE}/art/${n}`)).status)); ok('странные имена вещей не проходят', got.every(c => c === 404), bad.map((n, i) => n + ' ' + got[i]));
  const vera = new Client(), gena = new Client(), nv = name('Вера'), ng = name('gena'); await vera.post('register', { login: nv, password: 'secret9' }); await gena.post('register', { login: ng, password: 'secret9' });
  const ov = (await vera.post('open')).d, og = (await gena.post('open')).d, eg = await gena.events(og.lease); for (let i = 0; i < 80 && !eg.has('hello'); i++) await wait(25); ok('при входе говорят версию вещей', typeof eg.list.find(q => q.ev === 'hello')?.data.wear === 'string' && eg.list.find(q => q.ev === 'hello')!.data.wear === body.v, eg.list[0]?.data);
  const h = new Game(ov.state); h.setOwn(true); h.dye('hair', '6c98d4'); const s = h.dump() as any; s.look = { ...s.look, note: '<b>', doll: { ...s.look.doll, wear: { ...s.look.doll.wear, hat: ['cap', 'red;}'], tail: ['нет'] } } };
  await vera.post('save', { lease: ov.lease, seq: 1, state: s }); await wait(1100); let her = (await gena.get('players')).d.find((q: any) => q.login === nv); ok('в списке игроков виден её человек, мусор отброшен', her?.look.own === true && her.look.doll.hair === '6c98d4' && her.look.doll.wear.hat.join() === 'cap' && !her.look.doll.wear.tail && her.look.note === undefined, her?.look);
  const v = (await gena.post('visit', { lease: og.lease, to: nv })).d, host = v.list?.find((q: any) => q.login === nv); ok('и в гостях тоже', host?.look.own === true && host.look.doll.wear.hat.join() === 'cap' && !host.look.doll.wear.tail && v.wardrobe === undefined, host?.look);
  const seen = () => eg.list.filter(q => q.ev === 'people').at(-1)?.data.list.find((q: any) => q.login === nv)?.look; h.putOn(WEAR.hair[3]); await vera.post('save', { lease: ov.lease, seq: 2, state: h.dump() }); for (let i = 0; i < 80 && seen()?.doll?.wear.hair[0] !== WEAR.hair[3].id; i++) await wait(25); ok('переоделась: гость видит это сразу', seen()?.doll.wear.hair.join() === WEAR.hair[3].id, seen());
  h.setOwn(false); await vera.post('save', { lease: ov.lease, seq: 3, state: h.dump() }); await wait(1100); her = (await gena.get('players')).d.find((q: any) => q.login === nv); ok('вернула прежнего фермера: другим о человеке не говорят', her && her.look.own === undefined && her.look.doll === undefined, her?.look);
  await vera.post('save', { lease: ov.lease, seq: 4, state: { ...h.dump(), look: 'x', wardrobe: 5, outfits: 'x' } }); const again = (await vera.post('open')).d; ok('сломанный гардероб игру не ломает', Array.isArray(again.state?.wardrobe) && Array.isArray(again.state.outfits) && Array.isArray(again.state.look.hair), again); eg.stop();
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
