// Проверка очереди, ходьбы, Помощника и трактора без графики:  node tests/sim.ts
import { Sim } from '../client/sim.ts';
import { D } from '../shared/data.ts';
import { Farm } from '../shared/farm.ts';
import { Game, newSave } from '../shared/game.ts';
import { cost } from '../shared/path.ts';

let bad = 0, good = 0;
const ok = (what: string, cond: unknown, more: unknown = '') => { if (cond) good++; else { bad++; console.log('НЕ ТАК:', what, more); } };
const make = (gold = 1e6, level = 40, size = 10) => { const s = newSave(0); s.gold = gold; s.level = level; s.opts.speed = 1; s.farm = new Farm(size).dump(); s.tut = 8; const g = new Game(s); g.rnd = () => .99; return { g, sim: new Sim(g) }; };
/** Крутит время, пока не выполнится условие. Возвращает секунды. */
const run = (sim: Sim, until: () => boolean, max = 300, each?: () => void) => { let t = 0; while (!until() && t < max) { sim.update(1 / 60); each?.(); t += 1 / 60; } return t; };

{ // очередь: всё сделано по порядку, длинная быстрее
  const { g, sim } = make();
  const order: string[] = [];
  g.on = e => { if (e.t === 'fx' && e.kind === 'dig') order.push(`${e.x - 1},${e.y - 1}`); };
  for (let i = 0; i < 10; i++) sim.add('dig', i % 5 * 2 + 2, Math.floor(i / 5) * 2 + 2);
  ok('повторно не добавляется', !sim.add('dig', 2, 2));
  const want = sim.jobs.map(j => `${j.x},${j.y}`), t = run(sim, () => !sim.jobs.length);
  ok('десять грядок вскопаны по порядку', want.join(' ') === order.join(' '), order);
  ok('не слишком долго', t < 13, t);
  for (let y = 0; y < 20; y += 2) for (let x = 0; x < 20; x += 2) sim.add(g.home.at(x, y) ? 'sow' : 'dig', x, y, 'radish');
  const n = sim.jobs.length, t2 = run(sim, () => !sim.jobs.length);
  ok('сто дел меньше минуты', t2 < 60, [n, t2]);
}
{ // «вскопать и сразу посадить» это одно дело
  const { g, sim } = make();
  const beds = [2, 4, 6].map(x => g.home.plot(x, 4, 'used'));
  beds.forEach(o => sim.add('dig', o.x, o.y, null, { act: 'sow', arg: 'carrot' }));
  ok('цепочка занимает по одному номеру', sim.jobs.length === 3, sim.jobs.length);
  run(sim, () => !sim.jobs.length, 60);
  ok('вскопано и посажено', beds.every(o => { const n = g.home.at(o.x, o.y); return n?.state === 'crop' && n.id === 'carrot'; }), g.home.objs.map(o => o.state + o.id));
  ok('за всё заплачено', g.s.gold === 1e6 - 3 * (D.DIG_COST + D.CROPS.carrot.cost), g.s.gold);
}
{ // кончились деньги: одинаковые дела снимаются
  const { g, sim } = make(25);
  for (let i = 0; i < 6; i++) sim.add('dig', i * 2, 4);
  run(sim, () => !sim.jobs.length, 60);
  ok('вскопал на что хватило', g.home.objs.length === 2 && g.s.gold === 5, [g.home.objs.length, g.s.gold]);
}
{ // прогулка не теряет очередь
  const { g, sim } = make();
  sim.add('dig', 2, 2); sim.add('dig', 14, 2);
  run(sim, () => sim.phase === 'work');
  sim.walkTo({ x: 10.5, y: 21.5 });
  let near = false;
  run(sim, () => !sim.jobs.length && !sim.stroll, 60, () => { if (Math.hypot(sim.me.x - 10.5, sim.me.y - 21.5) < .2) near = true; });
  ok('дошёл до точки', near); ok('потом закончил дела', g.home.objs.length === 2, g.home.objs.length);
}
{ // обходит преграды и ни разу не заходит внутрь
  const { g, sim } = make();
  for (let x = 0; x < 19; x++) g.home.place('decor', 'fence', x, 10);
  g.home.place('build', 'mill', 4, 12);
  sim.me.x = 5.5; sim.me.y = 18.5;
  sim.walkTo({ x: 5.5, y: 3.5 });
  let inside = 0;
  const t = run(sim, () => !sim.stroll, 60, () => { if (!cost(g.home, Math.floor(sim.me.x), Math.floor(sim.me.y))) inside++; });
  ok('обошёл забор', Math.hypot(sim.me.x - 5.5, sim.me.y - 3.5) < .3 && t < 15, [sim.me.x, sim.me.y, t]);
  ok('сквозь предметы не ходит', inside === 0, inside);
}
{ // дорогу загородили на ходу
  const { g, sim } = make();
  sim.me.x = 10.5; sim.me.y = 19.5; sim.walkTo({ x: 10.5, y: 2.5 });
  run(sim, () => sim.me.y < 14);
  for (let x = 2; x < 18; x++) g.home.place('decor', 'hay', x, 9);
  run(sim, () => !sim.stroll, 60);
  ok('нашёл новую дорогу', Math.hypot(sim.me.x - 10.5, sim.me.y - 2.5) < .5, [sim.me.x, sim.me.y]);
}
{ // спина и бок
  const { sim } = make();
  sim.me.x = 10.5; sim.me.y = 10.5;
  const go = (dx: number, dy: number) => { sim.walkTo({ x: 10.5 + dx, y: 10.5 + dy }); sim.update(.05); const r = [sim.me.back, sim.me.dir]; sim.me.x = 10.5; sim.me.y = 10.5; return r.join(); };
  ok('вверх спиной', go(-4, -4).startsWith('true')); ok('вниз лицом', go(4, 4).startsWith('false'));
  ok('вправо зеркально', go(4, -4) === 'false,-1'); ok('влево как нарисован', go(-4, 4) === 'false,1');
}
{ // Помощник: по кругу собирает, копает, сажает, поливает и слушается предела трат
  const { g, sim } = make(1000);
  for (let x = 0; x < 12; x += 2) for (let y = 0; y < 6; y += 2) { const o = g.home.plot(x, y, 'crop', 'radish'); o.age = o.hours; o.prev = 'radish'; }
  Object.assign(g.s.helper, { on: true, keep: 700, crop: 'same' });
  run(sim, () => false, 90);
  const grown = g.home.objs.filter(o => o.state === 'crop' && !o.ready).length, spent = 1000 - g.s.gold;
  ok('собрал весь урожай', g.s.items.radish === 18, g.s.items.radish);
  ok('посадил на разрешённые деньги', g.s.gold >= 700 && grown > 0, [g.s.gold, grown, spent]);
  ok('полил всё посаженное', g.home.objs.filter(o => o.growing).every(o => o.wet > 0));
}
{ // область и галочки
  const { g, sim } = make();
  for (let x = 0; x < 12; x += 2) { const o = g.home.plot(x, 0, 'crop', 'radish'); o.age = o.hours; }
  Object.assign(g.s.helper, { on: true, dig: false, area: [[0, 0], [2, 0]] });
  run(sim, () => false, 25);
  ok('работает только в рамке', g.s.items.radish === 2 && g.home.at(4, 0)!.ready, g.s.items.radish);
  ok('галочка «вскапывать» выключена', g.home.at(0, 0)!.state === 'used');
}
{ // игрок важнее: занятая им грядка Ивану не нужна
  const { g, sim } = make();
  const o = g.home.plot(8, 8, 'crop', 'radish'); o.age = o.hours;
  g.s.helper.on = true;
  run(sim, () => !!sim.chore, 5);
  ok('Иван взял грядку', sim.chore?.x === 8);
  sim.add('harvest', 8, 8);
  sim.update(1 / 60);
  ok('Иван уступил', !sim.chore);
  run(sim, () => !sim.jobs.length, 20);
  ok('собрал игрок', o.state !== 'crop');
}
{ // Помощник работает, пока игрок в гостях
  const { g, sim } = make();
  for (let x = 0; x < 6; x += 2) { const o = g.home.plot(x, 0, 'crop', 'radish'); o.age = o.hours; }
  g.s.helper.on = true;
  g.goVisit(D.NEIGHBOURS[0]); sim.enterVisit();
  const v = g.visit!.farm.objs.find(o => g.visitAct(o))!;
  sim.add(g.visitAct(v)!, v.x, v.y);
  run(sim, () => (g.s.items.radish || 0) === 3 && !sim.jobs.length, 60);
  ok('дома собрано без игрока', g.s.items.radish === 3, g.s.items.radish);
  ok('и соседу помог', (g.s.stats.help || 0) >= 1, g.s.stats.help);
  g.goHome(); sim.leaveVisit();
  ok('вернулся на своё место', cost(g.home, Math.floor(sim.me.x), Math.floor(sim.me.y)) > 0);
}
{ // трактор
  const { g, sim } = make();
  const fuel = g.s.fuel = 5;
  const cells = g.tractorCells('dig', 6, 6);
  ok('девять клеток', cells.length === 9, cells);
  sim.startRig('dig', cells, null);
  run(sim, () => !sim.rig, 30);
  ok('хватило топлива на пять', g.home.objs.length === fuel && g.s.fuel === 0, [g.home.objs.length, g.s.fuel]);
}
{ // большая ферма: думать надо быстро
  const { g, sim } = make(1e7, 40, 18);
  for (let y = 0; y < 36; y += 2) for (let x = 0; x < 36; x += 2) { const o = g.home.plot(x, y, 'crop', 'radish'); o.age = o.hours; }
  g.s.helper.on = true;
  for (let y = 0; y < 36; y += 2) sim.add('harvest', 0, y);
  const t0 = performance.now(); let worst = 0;
  for (let i = 0; i < 3600; i++) { const a = performance.now(); sim.update(1 / 60); worst = Math.max(worst, performance.now() - a); }
  const ms = (performance.now() - t0) / 3600;
  ok('минута на поле 18x18 считается быстро', ms < 1.5, ms); console.log(`кадр ${ms.toFixed(3)} мс, худший ${worst.toFixed(1)} мс, собрано за минуту: ${g.s.stats.harvest}`);
}
console.log(bad ? `Ошибок: ${bad}, верно: ${good}` : `Движение и очередь: всё верно, ${good} проверок`);
process.exit(bad ? 1 : 0);
