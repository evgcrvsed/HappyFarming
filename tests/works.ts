// Проверка завода: ленты, станки, склад, продажа и расчёт без игрока.  node tests/works.ts
import { GOODS, MACHINES, MAKES, madeBy, pieceCost, pieces, SUPPLY, D } from '../shared/data.ts';
import { seeded } from '../shared/farm.ts';
import { catchUp, Game, newSave, PLANT_GIFT, PLANT_LEVEL, upgrade } from '../shared/game.ts';
import { BUNKER, cleanPlant, DX, DY, HALLS, Line, Maker, most, newPlant, READY, Steam, Unit, UPGRADE, Works, type Row } from '../shared/works.ts';

let bad = 0, good = 0;
const ok = (what: string, cond: unknown, more: unknown = '') => { if (cond) good++; else { bad++; console.log('НЕ ТАК:', what, more); } };
const J = JSON.stringify, near = (a: number, b: number, d = 1e-6) => Math.abs(a - b) <= d;
const make = (rows: Row[], items: Record<string, number> = {}, gold = 1e6, hall = 3) => { const p = newPlant(); p.rows = rows; p.lvl = 10; p.hall = hall; const s = { gold, items: { ...items } }, w = new Works(p, s); w.rnd = () => .5; return { w, s, p: w.p }; };
const belt = (x: number, y: number, rot: number, n = 1, id = 'belt'): Row[] => Array.from({ length: n }, (_, i) => [id, x + DX[rot] * i, y + DY[rot] * i, rot] as Row);
/** Подача со склада. */
const own = (x: number, y: number, rot: number, item: string): Row => ['out', x, y, rot, item, 0, '', 0, 1];
/** Ровно n штук, а докупить не на что: склад тут ни при чём. */
const send = (x: number, y: number, rot: number, item: string, n: number): Row => ['out', x, y, rot, item, 0, `${n}|`, 0, 2];
/** Сколько штук пришло в каждую приёмку. */
const count = (w: Works) => { const m: Record<string, number> = {}; w.on = e => { if (e.t === 'store') { const k = `${e.u.x},${e.u.y} ${e.item}`; m[k] = (m[k] || 0) + 1; } }; return m; };
const store = (x: number, y: number, set = '', num = 0): Row => ['in', x, y, 0, set, 0, '', 0, num];
/** Сколько штук сейчас на заводе вместе со складом. */
const all = (w: Works, item: string) => { let n = (w.s.items[item] || 0) * pieces(item) + (w.p.loose[item] || 0); for (const r of w.dump().rows) { const bag = String(r[6] ?? ''); if (!bag) continue; if (r[0] === 'out') { if (r[4] === item) n += +bag.split('|')[0]; } else for (const part of bag.split('|')) for (const q of part.split(' ')) { const [k, v] = q.split(':'); if (k === item) n += MACHINES[r[0]].group === 'move' ? 1 : +v; } } return n; };
/** Два одинаковых завода: один работает при открытой игре, другой без неё. */
const twin = (rows: Row[], items: Record<string, number>, gold: number, sec: number) => { const a = make(rows.map(r => r.slice() as Row), items, gold, 2), b = make(rows.map(r => r.slice() as Row), items, gold, 2); a.w.run(300); b.w.run(300); const g = a.s.gold; a.w.run(sec); b.w.away(sec); return { a, b, g }; };

{ // таблица: из чего угодно можно дойти до сырья, и рецепт не открывается раньше своих частей
  const ids = Object.keys(GOODS); ok('товары не путаются с растениями', !ids.some(k => k in D.CROPS));
  const early = Object.values(MAKES).filter(m => m.lvl < MACHINES[m.by].lvl || Object.keys(m.need).some(k => k[0] === '%' && !(k in SUPPLY) && !madeBy(k).some(q => q.lvl <= m.lvl)));
  ok('всё открывается по порядку', !early.length, early.map(m => m.id)); ok('у каждого товара есть рецепт или его привозят', ids.every(k => '%' + k in SUPPLY || madeBy('%' + k).length));
  const free = Object.values(MAKES).filter(m => { let a = 0, b = 0; for (const [k, n] of Object.entries(m.need)) a += pieceCost(k) * n; for (const [k, n] of Object.entries(m.gives)) b += (GOODS[k.slice(1)].cost + GOODS[k.slice(1)].gain * .1) * n; return b > a * 1.6 + m.sec; }); ok('из дешёвого другим рецептом не выходит слишком дорогое', !free.length, free.map(m => m.id));
  ok('купить и тут же продать сырьё невыгодно', [...Object.keys(D.CROPS), ...Object.keys(SUPPLY)].every(k => make([]).w.price(k) < pieceCost(k)));
}
{ // лента везёт с одной скоростью, груз не ближе друг к другу, чем можно, и ничего не теряется
  const { w, s } = make([send(1, 1, 0, 'corn', 30), ...belt(2, 1, 0, 6), ...belt(8, 1, 1, 4), store(8, 5)], {}, 0);
  w.run(2); const l = w.lines[0], pos = l.items.map((_, i) => l.at(i, w.t)); ok('угол ленту не рвёт', w.lines.length === 1 && l.cells.length === 10, w.lines.map(q => q.cells.length)); ok('груз едет с промежутком', pos.length > 2 && pos.every((p, i) => !i || pos[i - 1] - p >= .5 - 1e-6), pos);
  let jump = 0, was = new Map<number, number>(); for (let i = 0; i < 1200; i++) { w.run(1 / 60); const now = new Map(l.items.map((_, k) => [l.t0[k], l.at(k, w.t)])); for (const [k, p] of now) if (was.has(k) && (p - was.get(k)! > 2 / 60 + 1e-6 || p < was.get(k)! - 1e-6)) jump++; was = now; } ok('без рывков', !jump, jump);
  w.run(60); ok('пять ящиков доехали', s.items.corn === 5 && !w.p.loose.corn, [s.items, w.p.loose]);
}
{ // дальше занято: лента копит груз и снова едет, когда место появилось
  const { w } = make([send(1, 1, 0, 'corn', 54), ...belt(2, 1, 0, 4), store(6, 1, 'potato')], {}, 0); w.run(30); const l = w.lines[0]; ok('лента полная', l.items.length === 8 && w.state(w.at(2, 1)!) === 'full', l.items.length); ok('стоят плотно', near(l.at(0, w.t) - l.at(7, w.t), 3.5), [l.at(0, w.t), l.at(7, w.t)]);
  w.tune(w.at(6, 1)!, { set: '' }); w.run(40); ok('место появилось, всё уехало', all(w, 'corn') === 54 && w.s.items.corn === 9, [w.s.items, w.p.loose]);
  const end = make([own(1, 1, 0, 'corn'), ...belt(2, 1, 0, 3)], { corn: 9 }).w; end.run(20); ok('лента в никуда', end.state(end.at(2, 1)!) === 'end');
}
{ // слияние: две ленты в одну, никто не ждёт вечно
  const { w } = make([own(1, 1, 0, 'corn'), ...belt(2, 1, 0, 8), own(4, 4, 3, 'potato'), ...belt(4, 3, 3, 2), store(10, 1)], { corn: 200, potato: 200 }); w.run(120); const a = w.rate('stored', 'corn'), b = w.rate('stored', 'potato'); ok('обе ленты едут', a > 60 && b > 60, [a, b]); ok('не быстрее ленты', a + b < 245, a + b);
}
{ // развилка, сортировщик, перелив, перекрёсток, мостик
  const r = make([send(1, 5, 0, 'corn', 90), ...belt(2, 5, 0), ['router', 3, 5], ...belt(4, 5, 0), store(5, 5), ...belt(3, 4, 3), store(3, 3), ...belt(3, 6, 1), ['bunker', 3, 7]], {}, 0), got = count(r.w); r.w.run(80); const deep = (r.w.at(3, 7)!.node as unknown as { total: number }).total; ok('развилка делит на три поровну', deep === 30 && got['5,5 corn'] === 30 && got['3,3 corn'] === 30, [deep, got]);
  const mix: Row[] = [send(1, 5, 0, 'corn', 60), send(2, 4, 1, 'potato', 60), ...belt(2, 5, 0, 2), ['sorter', 4, 5, 0, 'corn'], ...belt(5, 5, 0), store(6, 5), ...belt(4, 6, 1), store(4, 7)];
  const q = make(mix, {}, 0), qn = count(q.w); q.w.run(300); ok('сортировщик: своё прямо, чужое вбок', J(Object.entries(qn).sort()) === '[["4,7 potato",60],["6,5 corn",60]]', qn);
  const inv = make(mix.map(r => r[0] === 'sorter' ? ['sorter', 4, 5, 0, 'potato', 0, '', 0, 1] as Row : r), {}, 0), vn = count(inv.w); inv.w.run(300); ok('наоборот: всё, кроме выбранного, прямо', vn['6,5 corn'] === 60 && vn['4,7 potato'] === 60, vn);
  const g = make([send(1, 5, 0, 'corn', 60), ...belt(2, 5, 0), ['gate', 3, 5], ...belt(4, 5, 0), store(5, 5, '', 3), ...belt(3, 6, 1), ['bunker', 3, 7]], {}, 0); g.w.run(120); ok('перелив: прямо, пока есть место, потом вбок', g.s.items.corn === 3 && (g.w.at(3, 7)!.node as unknown as { total: number }).total > 38, g.s.items);
  const x = make([send(1, 5, 0, 'corn', 60), ...belt(2, 5, 0, 2), ['cross', 4, 5], ...belt(5, 5, 0), store(6, 5, 'corn'), send(4, 2, 1, 'potato', 60), ...belt(4, 3, 1, 2), ...belt(4, 6, 1), store(4, 7, 'potato')], {}, 0); x.w.run(120); ok('перекрёсток не смешивает', x.s.items.corn === 10 && x.s.items.potato === 10, x.s.items);
  const b = make([send(1, 5, 0, 'corn', 60), ['bridge', 2, 5, 0], ['mill', 3, 5, 0], ['bridge', 6, 5, 0], store(7, 5)], {}, 0); b.w.run(120); ok('мостик перелетает через станок', b.s.items.corn === 10, b.s.items);
}
{ // станок: рецепт, запасы, выбор сторон, два товара сразу
  const { w, s } = make([own(1, 1, 0, 'corn'), ['mill', 2, 1, 0, 'flour'], store(4, 1)], { corn: 10 }); w.run(4.5); const m = w.at(2, 1)!.node as Maker; ok('мелет', m.end < Infinity && m.done(w.t) > 0 && w.state(w.at(2, 1)!) === 'work', m.done(w.t)); w.run(200); ok('из десяти ящиков кукурузы сорок муки', s.items['%flour'] === 40 && w.state(w.at(2, 1)!) === 'need', s.items); ok('жернова знают, чего нет', m.lacks.join() === 'corn');
  const side = make([own(1, 1, 0, 'corn'), ['mill', 2, 1, 0, 'flour', 0, '', 0, 2], store(4, 1), ['bunker', 2, 3]], { corn: 10 }); side.w.run(200); ok('отдаёт только вниз', !side.s.items['%flour'] && all(side.w, '%flour') === 40, side.s.items);
  const two = make([own(1, 1, 0, '@hen'), ['sep', 2, 1, 0, 'yolk'], store(4, 1, '%yolk'), store(4, 2, '%white')], { '@hen': 2 }); two.w.run(200); ok('яйца разделились', two.s.items['%yolk'] === 24 && two.s.items['%white'] === 24, two.s.items);
  const jam = make([own(1, 1, 0, '@hen'), ['sep', 2, 1, 0, 'yolk'], store(4, 1, '%yolk')], { '@hen': 9 }); jam.w.run(300); ok('белки девать некуда: станок встал и говорит об этом', jam.w.state(jam.w.at(2, 1)!) === 'full', jam.s.items);
  const no = make([own(1, 1, 0, 'potato'), ...belt(2, 1, 0), ['mill', 3, 1, 0, 'flour']], { potato: 5 }); no.w.run(20); ok('чужое сырьё станок не берёт', no.w.state(no.w.at(2, 1)!) === 'full' && all(no.w, 'potato') === 30);
  const set = make([own(1, 1, 0, 'corn'), ['mill', 2, 1, 0, 'flour'], store(4, 1, 'potato')], { corn: 10 }); set.w.run(100); const had = all(set.w, 'corn'); set.w.tune(set.w.at(2, 1)!, { set: 'salt' }); ok('чужой рецепт не ставится молча', set.w.state(set.w.at(2, 1)!) === 'set'); ok('сырьё вернулось на склад', all(set.w, 'corn') === had, [had, all(set.w, 'corn')]);
}
{ // улучшения и энергия
  const line = (lvl: number, hall = 3) => { const { w, s } = make([own(1, 1, 0, 'corn'), ['mill', 2, 1, 0, 'flour', lvl], store(4, 1)], { corn: 900 }, 1e6, hall); w.run(600); return s.items['%flour']; }, a = line(0), b = line(1), c = line(3); ok('улучшенные быстрее', near(b / a, 1.5, .05) && near(c / a, 3, .12), [a, b, c]);
  const many: Row[] = Array.from({ length: 12 }, (_, i) => ['evap', (i % 6) * 2, 4 + (i / 6 | 0) * 2, 0, 'salt'] as Row), poor = make([own(1, 1, 0, 'corn'), ['mill', 2, 1, 0, 'flour'], store(4, 1), ...many], { corn: 900 }, 1e6, 0); ok('энергии не хватает', poor.w.ratio < .7 && poor.w.state(poor.w.at(2, 1)!) !== 'off', [poor.w.demandE, poor.w.supply]); poor.w.run(600); ok('всё идёт медленнее во столько же раз', near(poor.s.items['%flour'] / a, poor.w.ratio, .05), [poor.s.items['%flour'], a, poor.w.ratio]);
  const hot = make([own(1, 1, 0, '%coal'), ['steam', 2, 1]], { '%coal': 2 }); ok('топлива ещё нет', hot.w.supply === HALLS[3][4]); hot.w.run(5); ok('топка горит', hot.w.supply === HALLS[3][4] + 20 && (hot.w.at(2, 1)!.node as Steam).burning(hot.w.t)); hot.w.run(90); ok('уголь кончился', hot.w.supply === HALLS[3][4] && hot.w.state(hot.w.at(2, 1)!) === 'need', hot.w.supply);
  const swing = make([own(1, 1, 0, 'corn'), ['mill', 2, 1, 0, 'flour'], store(4, 1), own(1, 3, 0, '%coal'), ['steam', 2, 3], ...many.map(r => ['evap', r[1], r[2] + 2, 0, 'salt'] as Row)], { corn: 900, '%coal': 4 }, 1e6, 0); swing.w.run(1); const m = swing.w.at(2, 1)!.node as Maker; let last = 0, slip = 0; for (let i = 0; i < 60 * 300; i++) { swing.w.run(1 / 60); const k = m.done(swing.w.t); if (k < last - 1e-6 && last < .97) slip++; last = k; } ok('энергия прыгает, а работа назад не откатывается', !slip, slip);
}
{ // закупка: грузовик привозит партию, запас монет не трогаем
  const { w, s } = make([['out', 1, 1, 0, '%sea'], ['evap', 2, 1, 0, 'salt'], store(4, 1)], {}, 300); const orders: string[] = []; w.on = e => { if (e.t === 'order') orders.push(e.item); }; w.p.keep = 250; w.run(8); ok('сначала едет', !s.items['%salt'] && orders.length === 1 && s.gold === 300 - 24, [s.gold, orders]); w.run(600); ok('соль из морской воды', s.items['%salt'] > 20 && s.gold >= 250, [s.items, s.gold]); ok('монеты кончились: подача говорит об этом', w.state(w.at(1, 1)!) === 'money', w.state(w.at(1, 1)!)); s.gold = 5000; w.run(60); ok('появились: закупка пошла', w.state(w.at(1, 1)!) === 'work' && s.gold < 5000);
  const mine = make([['out', 1, 1, 0, 'corn'], ['mill', 2, 1, 0, 'flour'], store(4, 1)], { corn: 2 }, 1000); let bought = 0, early = 0; mine.w.on = e => { if (e.t === 'order') { bought++; if (mine.s.items.corn) early++; } }; mine.w.run(45); ok('сначала своё, потом докупает', !early && bought > 0 && !mine.s.items.corn && mine.s.gold < 1000, [mine.s, bought, early]);
  ok('готовое не продают', (() => { const q = make([['out', 1, 1, 0, '%mayo'], ...belt(2, 1, 0)], {}, 1000); q.w.run(30); return q.s.gold === 1000 && q.w.state(q.w.at(1, 1)!) === 'need'; })()); const back = make([['out', 1, 1, 0, '%mayo'], ...belt(2, 1, 0), store(3, 1)]); back.w.run(5); back.w.put('%mayo', 3); back.w.run(5); ok('появилось на складе: подача проснулась сама', back.w.rate('stored', '%mayo') > 0);
}
{ // продажа: сначала по полной цене, потом оптом, спрос возвращается
  const { w, s } = make([own(1, 1, 0, '%salt'), ...belt(2, 1, 0), ['ship', 3, 1]], { '%salt': 400 }, 0), g = GOODS.salt, top = most(g.hour); ok('спрос накоплен', near(w.demand('%salt'), top)); w.run(60); const n = w.rate('sold', '%salt'); ok('продаётся', n > 60, n);
  while (s.items['%salt']) w.run(10); w.run(20); const extra = g.hour * w.t / 3600, want = 400 * (g.cost + g.gain * .1) + (top + extra) * g.gain * .9; ok('заработано сколько надо', near(s.gold, want, 4), [s.gold, want]); ok('спрос почти выбран', w.demand('%salt') < 4, w.demand('%salt')); w.run(1800); ok('спрос возвращается', near(w.demand('%salt'), g.hour / 2, 4), w.demand('%salt'));
  const picky = make([own(1, 1, 0, '%salt'), ...belt(2, 1, 0), ['ship', 3, 1, 0, '', 0, '', 0, 1]], { '%salt': 400 }, 0); let took = 0; picky.w.on = e => { if (e.t === 'sold') took++; }; picky.w.run(600); ok('только по полной цене', near(took, top + g.hour / 6, 2) && near(picky.s.gold, took * (g.cost + g.gain), 1.1), [took, picky.s.gold]);
  const one = make([own(1, 1, 0, '%salt'), ['ship', 2, 1, 0, '%flour']], { '%salt': 9 }, 0); one.w.run(20); ok('отгрузка только выбранного', one.s.gold === 0 && all(one.w, '%salt') === 9, one.s);
}
{ // готовые линии ставятся в первый же цех, и каждая выдаёт товар
  for (const plan of READY) { const { w, s } = make([], {}, 1e5, 1); ok(`«${plan.name}» помещается`, w.stamp(plan, 1, 1) === '', w.planFails(plan, 1, 1)); ok('цена как у частей', s.gold === 1e5 - Works.planCost(plan)); w.run(900); const item = plan.rows.map(r => r[4] ?? '').find(k => ['corncake', 'chips_bag', 'mayo_jar'].includes(k))!; ok(`«${plan.name}» работает`, (w.p.made[item] ?? 0) > 60, w.p.made); ok('энергии первого большого цеха хватает', w.ratio === 1, [w.demandE, w.supply]); ok('никто не простаивает из-за ошибки', w.units.every(u => !['set', 'end', 'money'].includes(w.state(u)) && (u.kind.group !== 'make' || w.state(u) !== 'need')), w.units.filter(u => u.kind.group !== 'move').map(u => u.id + ' ' + w.state(u))); }
  const p = newPlant(), s = { gold: 1500, items: {} }, w = new Works(p, s); w.run(60); ok('новый завод работает с первой минуты', (w.p.made.corncake ?? 0) > 3 && w.units.every(u => w.state(u) !== 'end'), w.p.made); w.run(1800); ok('и не разоряет', s.gold > 1200, s.gold); ok('уровень растёт', w.p.lvl >= 2, w.p.lvl);
}
{ // стройка: деньги, места, замена на ходу, отмена, чертежи
  const { w, s } = make([], {}, 1000); ok('поставил', w.place('mill', 2, 2, 0, 'flour') === '' && s.gold === 1000 - MACHINES.mill.cost); ok('на занятое нельзя', w.place('press', 3, 3, 0) === 'Сюда не поставить' && w.place('belt', 2, 2, 0) === 'Сюда не поставить'); ok('за стену нельзя', !!w.place('mill', w.W - 1, 0, 0) && !!w.place('belt', -1, 0, 0)); w.p.lvl = 1; ok('рано по уровню', /уровне/.test(w.place('robot', 8, 8, 0))); w.p.lvl = 10;
  w.place('belt', 6, 2, 0); const g = s.gold; ok('ленту меняем на развилку без сноса', w.place('router', 6, 2, 0) === '' && w.units.length === 2 && s.gold === g + 2 - 10, [w.units.length, s.gold]);
  ok('снос возвращает всё', w.remove(w.units.slice()) > 0 && s.gold === 1000 && !w.units.length, s.gold); ok('отмена сноса', w.undo() === '' && w.units.length === 2 && s.gold === 1000 - 130, [w.units.length, s.gold]); while (w.canUndo) w.undo(); ok('отменил всё до начала', !w.units.length && s.gold === 1000, s.gold);
  w.batch(true); for (let i = 0; i < 5; i++) w.place('belt', i, 0, 0); w.batch(false); ok('протянутая лента отменяется разом', w.units.length === 5 && w.undo() === '' && !w.units.length); w.batch(true); w.batch(false); ok('пустая правка в отмену не попадает', !w.canUndo);
  s.gold = 5; ok('нет монет', w.place('mill', 2, 2, 0) === 'Не хватает монет'); s.gold = 1e6; w.place('mill', 2, 2, 0, 'flour'); const u = w.units[0]; ok('улучшил', w.upgrade(u) === '' && u.lvl === 1 && Works.worth(u) === MACHINES.mill.cost * (1 + UPGRADE[0])); w.upgrade(u); w.upgrade(u); ok('дальше некуда', !!w.upgrade(u) && u.lvl === 3); w.remove([u]); ok('улучшения тоже возвращаются', s.gold === 1e6, s.gold);
  const plan = READY[1]; let q = plan; for (let i = 0; i < 4; i++) q = Works.spin(q); ok('чертёж после полного оборота тот же', J(q.rows) === J(plan.rows)); for (let i = 1; i < 4; i++) { q = plan; for (let k = 0; k < i; k++) q = Works.spin(q); const t = make([], {}, 1e6, 2).w; ok('повёрнутый чертёж работает', t.stamp(q, 2, 2) === '' && (t.run(900), t.p.made.chips_bag > 60), [i, t.p.made]); }
  const a = make([], {}, 1e6, 2).w; a.stamp(plan, 0, 0); const cut = a.plan(0, 0, 30, 20)!; ok('скопировал кусок цеха', cut.rows.length === plan.rows.length && cut.w === plan.w && cut.h === plan.h, [cut.w, cut.h]); ok('в чертеже нет груза', (a.run(60), a.plan(0, 0, 30, 20)!.rows.every(r => !r[6])));
  ok('цех растёт', (() => { const { w, s } = make([], {}, 1e6, 0); return w.expand() === '' && w.W === HALLS[1][0] && s.gold === 1e6 - HALLS[1][2]; })());
}
{ // перестройка на ходу и сохранение: груз на своих местах и не пропадает
  const { w, s } = make(READY[1].rows.map(r => r.slice() as Row), {}, 1e6, 1); w.run(77.3); const one = J(w.dump().rows), two = J(new Works(cleanPlant(JSON.parse(J(w.dump()))), s).dump().rows); ok('сохранил, открыл: всё как было', one === two);
  const fixed = make([send(1, 1, 0, 'corn', 90), ...belt(2, 1, 0, 8), ['bunker', 10, 1]], {}, 0); fixed.s.gold = 1e6; fixed.w.p.keep = 1e7; let wrong = 0; for (let i = 0; i < 60; i++) { fixed.w.run(.37); if (i % 3 === 0) fixed.w.place('belt', 3 + i % 5, 4, i & 3); if (i % 7 === 0) { const u = fixed.w.at(6, 1)!; fixed.w.turnTo(u, 1); fixed.w.turnTo(u, 0); } if (i % 11 === 0) fixed.w.place(i & 1 ? 'fast' : 'belt', 4, 1, 0); if (all(fixed.w, 'corn') !== 90) wrong++; } ok('сколько ни перестраивай, кукурузы столько же', !wrong, [wrong, all(fixed.w, 'corn')]);
  fixed.w.remove(fixed.w.units.slice()); ok('снёс всё: груз на складе', fixed.s.items.corn === 15, [fixed.s.items, fixed.w.p.loose]);
}
{ // игрока не было: быстрый расчёт равен честному, ничего не берётся из воздуха
  for (const plan of READY) { const { a, b, g } = twin(plan.rows, {}, 1e5, 6 * 3600), x = a.s.gold - g, y = b.s.gold - g; ok(`«${plan.name}» без игрока`, near(x, y, 400 + Math.abs(x) * .06), [x, y]); const off = Object.keys(a.w.p.made).filter(k => !near(a.w.p.made[k], b.w.p.made[k], 30 + a.w.p.made[k] * .01)); ok('сделано столько же', !off.length, off.map(k => [k, a.w.p.made[k], b.w.p.made[k]])); }
  const { a, b } = twin([own(1, 1, 0, 'corn'), ...belt(2, 1, 0), ['mill', 3, 1, 0, 'flour'], ...belt(5, 1, 0), store(6, 1)], { corn: 400 }, 100, 7 * 3600); ok('кончилось сырьё: муки сколько из него выходит', near(a.s.items['%flour'], 1600, 2) && near(b.s.items['%flour'], 1600, 8), [a.s.items, b.s.items]);
  const broke = twin([['out', 1, 1, 0, '%sea', 0, '', 0, 2], ['evap', 2, 1, 0, 'salt'], store(4, 1)], {}, 2000, 7 * 3600); ok('кончились деньги: запас цел', broke.b.s.gold >= 200 && near(broke.a.s.items['%salt'], broke.b.s.items['%salt'], 40), [broke.a.s, broke.b.s]);
  const { w } = make(READY[0].rows.map(r => r.slice() as Row), {}, 1e5, 1); w.away(30 * 86400); ok('без присмотра не дольше смены', w.t <= 8 * 3600 + 1, w.t); const t = performance.now(); const big: Row[] = []; for (let y = 0; y < 26; y += 2) big.push(['out', 0, y, 0, 'corn', 3], ...belt(1, y, 0, 3), ['mill', 4, y, 0, 'flour', 3], ...belt(6, y, 0, 34), ['ship', 40, y]); const h = make(big, {}, 1e7, 4); h.w.away(8 * 3600); const ms = performance.now() - t; ok('большой завод за ночь считается быстро', ms < 900, ms); console.log(`ночь большого завода ${ms.toFixed(0)} мс, сохранение ${(J(h.w.dump()).length / 1024).toFixed(0)} КБ`);
}
{ // мусор в сохранении не мешает войти
  ok('пустое и чужое', [null, 7, 'x', {}, { rows: 'нет' }].every(v => cleanPlant(v).rows.length === newPlant().rows.length)); const q = cleanPlant({ rows: [['mill', 1, 1, 9, 'mayo', 99, '<b>', 1, -5], ['mill', 2, 2], ['нет', 5, 5], ['belt', 500, 1], ['toString', 1, 9], ['belt', 6, 6, 1, '__proto__', 0, 'corn:20 x:1']], hall: 99, lvl: 99, xp: 'x', keep: 'x', want: { salt: ['a', 1], нет: [1, 1] }, made: { salt: 5, constructor: 1 }, deals: [{ item: 'нет', n: 1, gold: 1 }, { item: '%mayo', n: 5, gold: 50, who: 'Баба Нюра' }], plans: [{ rows: [['belt', 0, 0]] }, 5], loose: { corn: 3, __proto__: 1 } }); ok('лишнее вычищено', q.rows.length === 2 && !q.rows[0][4] && q.hall === HALLS.length - 1 && q.lvl === 10 && !Object.keys(q.want).length && J(q.made) === '{"salt":5}' && q.deals.length === 1 && q.plans.length === 1 && q.loose.corn === 3, q); const w = new Works(q, { gold: 1, items: {} }); w.run(10); ok('и такой завод работает', w.units.length === 2);
}
{ // заказы
  const { w, s } = make([], { '%mayo': 100 }, 0); ok('три заказа из того, что уже можно сделать', w.p.deals.length === 3 && w.p.deals.every(d => GOODS[d.item.slice(1)].lvl <= 10 && d.n > 3 && d.gold > d.n * GOODS[d.item.slice(1)].cost)); w.p.deals[0] = { who: 'Анечка', item: '%mayo', n: 20, gold: 500, xp: 9 }; ok('отдал со склада', w.deliver(0)?.gold === 500 && s.items['%mayo'] === 80 && w.p.deals[0].item !== undefined); w.p.deals[1] = { who: 'Анечка', item: '%mayo', n: 200, gold: 500, xp: 9 }; ok('не хватает', w.deliver(1) === null && s.items['%mayo'] === 80);
}
{ // завод внутри игры: открывается с третьего уровня, работает вместе с фермой и переживает сохранение
  const s = newSave(0), g = new Game(s); ok('рано', !g.canWork && !g.openPlant() && !g.dump().plant); s.level = PLANT_LEVEL; const gold = s.gold; ok('открыл завод', !!g.openPlant() && s.gold === gold + PLANT_GIFT && g.openPlant() === g.works && s.gold === gold + PLANT_GIFT);
  for (let i = 0; i < 60 * 40; i++) g.update(1 / 60); ok('работает, пока открыта игра', (g.works!.p.made.flour ?? 0) > 5, g.works!.p.made);
  const file = JSON.parse(J(g.dump())), back = new Game(upgrade(JSON.parse(J(file)), 0)); ok('сохранился', J(back.dump().plant!.rows) === J(file.plant.rows) && back.s.gold === s.gold);
  const shut = upgrade(JSON.parse(J(file)), 0); shut.time = 1000; catchUp(shut, 1000 + 7200); back.skip(7200); ok('сон вкладки и закрытая игра считают завод одинаково', J(shut.plant!.made) === J(back.works!.p.made) && shut.gold === back.s.gold, [shut.gold, back.s.gold]);
  ok('без завода сохранение прежнее', !('plant' in upgrade(newSave(0), 0)) && !('plant' in new Game(newSave(0)).dump()));
  g.works!.p.deals[0] = { who: 'Анечка', item: '%corncake', n: 5, gold: 300, xp: 10 }; g.s.items['%corncake'] = 5; const xp = g.s.xp + g.s.level * 1e6, had = g.s.gold; ok('заказ приносит монеты и опыт', g.deliverDeal(0)?.gold === 300 && g.s.gold >= had + 300 && g.s.xp + g.s.level * 1e6 > xp && !g.deliverDeal(0));
}
// «держать не больше» действует и тогда, когда игры нет: завод не должен скупать сырьё всю ночь
for (const [good, crop, by, top] of [['raisins', 'grape', 'dryer', 1000], ['starch', 'potato', 'evap', 300]] as const) {
  const rows: Row[] = [['out', 1, 1, 0, crop, 0, '', 0, 2], [by, 2, 1, 0, good], ...(good === 'starch' ? [['out', 2, 3, 3, '%water', 0, '', 0, 2] as Row] : []), store(4, 1, '%' + good, top)], { a, b } = twin(rows, {}, 60000, 8 * 3600);
  ok(`предел склада ночью: ${good}`, near(b.s.items['%' + good] ?? 0, a.s.items['%' + good] ?? 0, 30) && near(b.s.gold, a.s.gold, a.s.gold * .03), [a.s.items, a.s.gold, b.s.items, b.s.gold]);
}
// купленный урожай на склад фермы не попадает: иначе заказы соседей закрывались бы без единой грядки
{
  const { w, s } = make([['out', 1, 1, 0, 'corn', 0, '', 0, 2], store(2, 1), ['out', 1, 3, 0, '@hen', 0, '', 0, 2], store(2, 3)], {}, 5000); w.run(600); w.remove(w.units.slice());
  ok('купленный урожай возвращается монетами', !s.items.corn && !s.items['@hen'] && near(s.gold, 5000 + 2 * (MACHINES.out.cost + MACHINES.in.cost), 80), [s.items, s.gold]);
  const mine = make([own(1, 1, 0, 'corn'), store(2, 1)], { corn: 5 }); mine.w.run(60); ok('а свой возвращается урожаем', all(mine.w, 'corn') === 30 && mine.s.items.corn > 0, mine.s.items);
  const mill = make([['out', 1, 1, 0, 'corn', 0, '', 0, 2], ['mill', 2, 1, 0, 'flour'], store(4, 1)], {}, 5000); mill.w.run(300); ok('купленное уходит в дело', (mill.s.items['%flour'] ?? 0) > 50 && (mill.w.p.bought.corn ?? 0) < 60, [mill.s.items, mill.w.p.bought]);
  const old = cleanPlant({ ...newPlant(), bought: undefined }); ok('старое сохранение без этого счёта читается', J(old.bought) === '{}');
}
// чертёж работает, как его ни поверни
for (const plan of READY) { let q = plan, best = 0; for (let k = 0; k < 4; k++, q = Works.spin(q)) { const { w } = make([], {}, 1e5, 4); w.stamp(q, 1, 1); w.run(900); const n = Object.values(w.p.made).reduce((x, y) => x + y, 0); best ||= n; ok(`«${plan.name}», поворот ${k}`, n > 500 && near(n, best, best * .05), [n, best]); } }
// общая лента переполнена: каждому входу достаётся его доля
{
  const { w } = make([own(1, 1, 0, 'corn'), ...belt(2, 1, 0, 9), own(4, 2, 3, 'potato'), own(7, 2, 3, 'tomato'), store(11, 1)], { corn: 900, potato: 900, tomato: 900 }), n = count(w); w.run(600);
  const got = Object.fromEntries(Object.entries(n).map(([k, v]) => [k.split(' ')[1], v])); ok('полная лента: никто не ждёт вечно', ['corn', 'potato', 'tomato'].every(k => got[k] > 400), got);
}
// начатую партию станок отдаёт обратно
for (const act of ['снос', 'другой рецепт'] as const) { const need = MAKES.gift_box.need, { w, s } = make([['robot', 3, 3, 0, 'gift_box'], ...Object.keys(need).map((k, i) => own(1, 1 + i * 2, 0, k)), ...Object.keys(need).map((_, i) => ['belt', 2, 1 + i * 2, i === 1 ? 0 : i < 1 ? 1 : 3] as Row), ['belt', 2, 2, 1], ['belt', 2, 4, 3], ['belt', 2, 6, 3]], need); w.run(9); const u = w.at(3, 3)!, busy = (u.node as Maker).done(w.t) > 0; if (act === 'снос') w.remove(w.units.slice()); else { w.tune(u, { set: 'burger' }); w.remove(w.units.slice()); } ok(`начатая партия возвращается: ${act}`, busy && Object.entries(need).every(([k, q]) => s.items[k] === q), [busy, s.items]); }
// мелочи: длинный чертёж, быстрая подача, те же станки после сна
{
  const long = Works.spin({ name: 'Длинный', w: 34, h: 1, rows: [...belt(0, 0, 0, 33), ['in', 33, 0]] }), kept = cleanPlant({ ...newPlant(), plans: [long] }).plans[0]; ok('длинный чертёж цел и повёрнутым', kept.rows.length === 34, kept.rows.length);
  const flow = (lvl: number) => { const { w } = make([['out', 1, 1, 0, '%water', lvl, '', 0, 2], ['bunker', 2, 1], ...[0, 1, 2, 3].map(i => ['ship', 4, i * 2] as Row)]); w.run(120); const a = w.paid; w.run(600); return w.paid - a; }; ok('подача ×3 и покупает втрое быстрее', near(flow(3) / flow(0), 3, .35), [flow(0), flow(3)]);
  const { w } = make(READY[0].rows.map(r => r.slice() as Row), {}, 1e5, 1), u = w.units[3]; w.away(8 * 3600); ok('после сна станки те же самые', w.units.includes(u) && w.move(u, u.x, u.y) === '');
}
// заказ уже оплачен и едет: разобрали подачу, сменили товар или отменили стройку, а груз всё равно попадёт на склад
for (const act of ['снос', 'другой товар', 'отмена'] as const) {
  const { w, s } = make([], {}, 1000); w.p.keep = 0; w.place('out', 1, 1, 0, '%cocoa', 2); w.place('belt', 2, 1, 0); const was = s.gold; w.run(3); const paid = was - s.gold;
  if (act === 'снос') w.remove(w.units.slice()); else if (act === 'отмена') { w.undo(); w.undo(); } else w.tune(w.at(1, 1)!, { set: '%coal' });
  ok(`груз в пути не пропадает: ${act}`, paid > 0 && near((s.items['%cocoa'] ?? 0) * pieceCost('%cocoa'), paid, .5), [paid, s.items]);
}
// случайная стройка: деньги сходятся, станки не налезают, груз не теряется
{
  const lay = ['belt', 'belt', 'belt', 'fast', 'router', 'cross', 'sorter', 'gate', 'bridge', 'out', 'in', 'bunker']; let money = 0, over = 0, lost = 0;
  for (let seed = 0; seed < 40; seed++) {
    const r = seeded('стройка' + seed), int = (n: number) => Math.floor(r() * n), pick = <T>(l: T[]) => l[int(l.length)], { w, s } = make([], {}, 1e6, 1), sum = () => s.gold + w.units.reduce((n, u) => n + Works.worth(u), 0), ids = Object.keys(MACHINES);
    for (let i = 0; i < 90; i++) {
      const u = w.units.length ? pick(w.units) : null, k = int(8), x = int(w.W + 2) - 1, y = int(w.H + 2) - 1;
      if (k < 3 || !u) w.place(pick(ids), x, y, int(4)); else if (k === 3) w.remove(w.units.filter(() => r() < .15)); else if (k === 4) w.move(u, x, y, int(4)); else if (k === 5) w.upgrade(u); else if (k === 6) w.undo(); else { const q = w.plan(x, y, x + 7, y + 7); if (q) w.stamp(Works.spin(q), int(w.W), int(w.H)); }
      if (!near(sum(), 1e6, .5)) money++; const seen = new Set<number>(); for (const q of w.units) for (let a = q.x; a < q.x + q.w; a++) for (let b = q.y; b < q.y + q.h; b++) { if (seen.has(b * 64 + a) || a < 0 || b < 0 || a >= w.W || b >= w.H) over++; seen.add(b * 64 + a); }
    }
    const road = make([], { corn: 60 }, 1e6, 0); road.w.p.keep = 1e7;
    for (let i = 0; i < 40; i++) { const u = road.w.units.length ? pick(road.w.units) : null, k = int(9), id = pick(lay); if (k < 5 || !u) road.w.place(id, int(road.w.W), int(road.w.H), int(4), id === 'out' || id === 'sorter' ? 'corn' : '', id === 'out' ? 1 : 0); else if (k === 5) road.w.remove([u]); else if (k === 6) road.w.turnTo(u, int(4)); else if (k === 7) road.w.undo(); else road.w.empty(u); road.w.run(r() * 5); }
    road.w.remove(road.w.units.slice()); if ((road.s.items.corn ?? 0) * pieces('corn') - (road.w.p.loose.corn ?? 0) !== 360 && all(road.w, 'corn') !== 360) lost++;
  }
  ok('случайная стройка: деньги сходятся', !money, money); ok('случайная стройка: станки не налезают', !over, over); ok('случайная стройка: груз не теряется', !lost, lost);
}
ok('бункер держит сколько обещано', (() => { const { w } = make([own(1, 1, 0, 'corn'), ['bunker', 2, 1]], { corn: 90 }); w.run(300); return w.state(w.at(2, 1)!) === 'full' && all(w, 'corn') === 540 && (w.at(2, 1)!.node as unknown as { total: number }).total === BUNKER; })());
void Line; void Unit;
console.log(bad ? `Ошибок: ${bad}, верно: ${good}` : `Завод: всё верно, ${good} проверок`);
process.exit(bad ? 1 : 0);
