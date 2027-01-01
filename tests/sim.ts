// Проверка очереди, ходьбы, Помощника и трактора без графики:  node tests/sim.ts
import { existsSync, readFileSync } from 'node:fs';
import { Far, moveOf, Sim } from '../client/sim.ts';
import { BIRDS, FLOCKS, inSeason, whenSeen, whoComes } from '../shared/birds.ts';
import { D, pieces, realTime, xpNeed } from '../shared/data.ts';
import { Farm, neighbourFarm, seeded, type Obj } from '../shared/farm.ts';
import { catchUp, dressed, fodder, Game, harvest, helperStuck, helpSaved, newSave, nextChore, OUTFITS, prizeOf, upgrade, worn } from '../shared/game.ts';
import { cleanLook, cleanWord, type Move } from '../shared/live.ts';
import { Chess, Match, nameOf, outcome, replay, spot, story, to, word, write } from '../shared/chess.ts';
import { Checkers, CheckersMatch, DAME, setup, stepWord, tale } from '../shared/checkers.ts';
import { mover } from '../shared/duel.ts';
import { revive, settle } from '../shared/duels.ts';
import { cells, GRIDS, outcomeXo, rows, streak, XoMatch, type Grid } from '../shared/xo.ts';
import { thinkCheckers } from '../shared/think-checkers.ts';
import { thinkXo } from '../shared/think-xo.ts';
import { around, BOARDS, Field, HEARTS, type Size } from '../shared/mines.ts';
import { Race, read, readAll } from '../shared/race.ts';
import { back, CLASSIC, cleanRules, codeOf, fee, fits, MODS, PLOTS, pulse, Snake, type Mod, type Rules, type Turn } from '../shared/snake.ts';
import { judge, OPENINGS, solve as ponder, think } from '../shared/think.ts';
import { Crawl } from '../server/snake.ts';
import { solve } from './solve.ts';
import { cost } from '../shared/path.ts';
import { daysLeft, seasonOf, SEASONS, yearPos } from '../shared/season.ts';
import { cleanDoll, fromLook, LEVEL, MUST, paintOf, PRICE, PRIZE, SKINS, SLOTS, WEAR, wear, type Slot } from '../shared/wear.ts';

let bad = 0, good = 0;
const ok = (what: string, cond: unknown, more: unknown = '') => { if (cond) good++; else { bad++; console.log('НЕ ТАК:', what, more); } };
const make = (gold = 1e6, level = 40, size = 10) => { const s = newSave(0); s.gold = gold; s.level = level; s.opts.speed = 1; s.farm = new Farm(size).dump(); s.tut = 8; const g = new Game(s); g.rnd = () => .99; return { g, sim: new Sim(g) }; };
/** Крутит время, пока не выполнится условие. Возвращает секунды. */
const run = (sim: Sim, until: () => boolean, max = 300, each?: () => void) => { let t = 0; while (!until() && t < max) { sim.update(1 / 60); each?.(); t += 1 / 60; } return t; };

{ // очередь: всё сделано по порядку и в одном темпе, сколько бы дел ни накопилось
  const { g, sim } = make();
  const order: string[] = [];
  g.on = e => { if (e.t === 'fx' && e.kind === 'dig') order.push(`${e.x - 1},${e.y - 1}`); };
  for (let i = 0; i < 10; i++) sim.add('dig', i % 5 * 2 + 2, Math.floor(i / 5) * 2 + 2);
  ok('повторно не добавляется', !sim.add('dig', 2, 2));
  const want = sim.jobs.map(j => `${j.x},${j.y}`), t = run(sim, () => !sim.jobs.length);
  ok('десять грядок вскопаны по порядку', want.join(' ') === order.join(' '), order);
  ok('не слишком долго', t < 15, t);
  for (let y = 0; y < 20; y += 2) for (let x = 0; x < 20; x += 2) sim.add(g.home.at(x, y) ? 'sow' : 'dig', x, y, 'radish');
  const n = sim.jobs.length; let fast = 0, fastest = 0, x0 = sim.me.x, y0 = sim.me.y;
  const t2 = run(sim, () => { fast = Math.max(fast, sim.me.rate); fastest = Math.max(fastest, Math.hypot(sim.me.x - x0, sim.me.y - y0)); x0 = sim.me.x; y0 = sim.me.y; return !sim.jobs.length; }, 300);
  ok('при сотне дел фермер не торопится', n === 100 && fast === 1 && t2 / n > .7, [n, t2, fast, fastest]);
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
{ // деревья, животные, улей и кухня: Иван собирает всё сам, даже если грядки обведены
  const { g, sim } = make(500), ripe = (o: Obj) => { o.age = o.hours; return o; };
  const bed = ripe(g.home.plot(0, 0, 'crop', 'radish')), other = ripe(g.home.plot(4, 0, 'crop', 'radish'));
  const tree = ripe(g.home.place('tree', 'cherry', 6, 6)), hen = ripe(g.home.place('animal', 'hen', 10, 6)), bee = ripe(g.home.place('animal', 'bee', 14, 6)), kitchen = g.home.place('build', 'kitchen', 2, 12);
  const dish = Object.keys(D.RECIPES).find(k => D.RECIPES[k].build === 'kitchen')!; kitchen.state = dish; ripe(kitchen);
  Object.assign(g.s.helper, { on: true, dig: false, area: [[0, 0]] });
  run(sim, () => false, 60);
  ok('собрал вишню, яйца, мёд и блюдо', g.s.items['#cherry'] === 1 && g.s.items['@hen'] === 1 && g.s.items['@bee'] === 1 && g.s.items['$' + dish] === 1, g.s.items);
  ok('чужую грядку не тронул', !bed.id && other.ready && g.s.items.radish === 1, g.s.items.radish);
  ok('потом полил дерево и погладил курицу', tree.cared && hen.cared && bee.cared, [tree.cared, hen.cared, bee.cared]);
}
{ // галочки про деревья и животных
  const { g } = make(), at = { x: 5, y: 5 }, next = () => nextChore(g, at, () => false)?.act ?? '';
  const tree = g.home.place('tree', 'cherry', 6, 6), cow = g.home.place('animal', 'cow', 10, 6); tree.age = tree.hours; cow.age = cow.hours;
  Object.assign(g.s.helper, { on: true, trees: false, animals: false }); ok('выключено всё, что растёт не на грядках', next() === '');
  g.s.helper.trees = true; ok('снова собирает с дерева', next() === 'collect'); g.s.helper.trees = false; g.s.helper.animals = true; ok('и у коровы', nextChore(g, at, () => false)?.x === 10);
  tree.age = cow.age = 0; tree.cared = cow.cared = false; ok('ухаживает, когда собирать нечего', next() === 'care');
  const bed = g.home.plot(18, 18, 'crop', 'radish'); bed.age = bed.hours; ok('урожай важнее ухода', next() === 'harvest');
  Object.assign(bed, { age: 0, wet: 9, fert: false }); g.s.helper.care = false; ok('удобряет, только если попросили', next() === '' && (g.s.helper.fert = true) && next() === 'fert');
  g.s.helper.keep = g.s.gold; ok('и не из запаса', next() === '');
}
{ // раньше обводили и деревья: остаются только грядки
  const { g } = make(); g.home.plot(0, 0, 'used'); g.home.place('tree', 'cherry', 6, 6); g.s.helper.area = [[0, 0], [6, 6]];
  const s = upgrade(JSON.parse(JSON.stringify(g.dump())), 0); ok('из обведённого пропало дерево', JSON.stringify(s.helper.area) === '[[0,0]]', s.helper.area);
  g.s.helper.area = [[6, 6]]; const old = JSON.parse(JSON.stringify(g.dump())); delete old.helper.trees; const t = upgrade(old, 0); ok('если грядок не было, помогает на всех, а деревья включены', t.helper.area === null && t.helper.trees === true, t.helper);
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
{ // «Отменить всё» останавливает и трактор
  const { g, sim } = make();
  sim.startRig('dig', g.tractorCells('dig', 6, 6), null); sim.add('dig', 14, 14);
  run(sim, () => g.home.objs.length === 2, 30);
  sim.stopAll(); const gold = g.s.gold;
  run(sim, () => !sim.rig, 10);
  ok('трактор остановился и больше не тратит', !sim.rig && !sim.jobs.length && g.home.objs.length === 2 && g.s.gold === gold, [g.home.objs.length, gold, g.s.gold]);
}
{ // игрок потратил монеты, пока Иван шёл к грядке: запас Иван не трогает
  const { g, sim } = make(990);
  g.home.plot(18, 18, 'dug');
  Object.assign(g.s.helper, { on: true, keep: 600, crop: 'gerbera' });
  run(sim, () => !!sim.chore, 5);
  ok('Иван идёт сажать', sim.chore?.act === 'sow', sim.chore);
  g.s.gold = 690;
  run(sim, () => false, 20);
  ok('запас цел', g.s.gold === 690 && g.home.objs[0].state === 'dug', [g.s.gold, g.home.objs[0].state]);
}
{ // на семена не хватило: дальше не копаем
  const { g, sim } = make(120);
  for (let i = 0; i < 8; i++) { g.home.plot(i * 2, 4, 'used'); sim.add('dig', i * 2, 4, null, { act: 'sow', arg: 'melon' }); }
  run(sim, () => !sim.jobs.length, 60);
  ok('вскопана только первая грядка', g.s.gold === 120 - D.DIG_COST, g.s.gold);
}
{ // здание поставили туда, где стоят фермер, Иван и питомец
  const { g, sim } = make();
  sim.me.x = 8.5; sim.me.y = 8.5; sim.ivan.x = 9.5; sim.ivan.y = 9.5; sim.pet.x = 8.5; sim.pet.y = 9.5;
  g.place('build', 'mill', 7, 7, 0, 'shop'); sim.update(1 / 60);
  ok('все вышли наружу', [sim.me, sim.ivan, sim.pet].every(w => cost(g.home, Math.floor(w.x), Math.floor(w.y)) > 0), [sim.me.x, sim.me.y]);
  sim.walkTo({ x: 16.5, y: 16.5 }); run(sim, () => !sim.stroll, 20);
  ok('и фермер может идти', Math.hypot(sim.me.x - 16.5, sim.me.y - 16.5) < .3, [sim.me.x, sim.me.y]);
}
{ // грядка Ивана переехала, потом её убрали
  const { g } = make(), a = g.home.plot(4, 4, 'used'), b = g.home.plot(6, 4, 'used');
  g.s.helper.area = [[4, 4], [6, 4]];
  g.move(a, 10, 10, 0);
  ok('отметка переехала', JSON.stringify(g.s.helper.area) === '[[10,10],[6,4]]', g.s.helper.area);
  g.removeObj(b); g.removeObj(a);
  ok('отметок не осталось', g.s.helper.area === null, g.s.helper.area);
}
{ // пока игрок в гостях, дела дома на поле соседа не показываются
  const { g, sim } = make();
  for (let x = 0; x < 6; x += 2) g.home.plot(x, 0, 'used');
  g.s.helper.on = true; g.goVisit(D.NEIGHBOURS[0]); sim.enterVisit();
  const seen: string[] = []; g.on = e => { if (!['money', 'toast', 'tut', 'level', 'award'].includes(e.t)) seen.push(e.t); };
  run(sim, () => g.home.objs.every(o => o.state === 'dug'), 30);
  ok('дома вскопано', g.home.objs.every(o => o.state === 'dug')); ok('на чужом поле ничего лишнего', !seen.length, seen);
}
{ // вкладка спала: живая ферма дорастает так же, как закрытая
  for (const speed of [1, 60]) {
    const { g } = make();
    g.s.opts.speed = speed; g.s.fuel = 10; g.s.fuel_t = 0;
    g.home.plot(0, 0, 'crop', 'radish', .5); g.home.plot(2, 0, 'crop', 'tomato').wet = .3; g.home.plot(4, 0, 'crop', 'radish').pest = 'crow'; g.home.place('tree', 'cherry', 6, 0);
    const shut = JSON.parse(JSON.stringify(g.dump())); shut.time = 1000; catchUp(shut, 1000 + 7201);
    g.skip(7201);
    const live = g.dump(), pick = (s: typeof live) => JSON.stringify([s.farm, s.hours, s.fuel]);
    ok(`сон вкладки и закрытая игра равны, скорость ${speed}`, pick(live) === pick(shut), [pick(live), pick(shut)]);
  }
  const { g } = make(); g.s.fuel = 10; g.s.fuel_t = 0;
  for (let i = 0; i < 100; i++) g.skip(D.FUEL_REGEN_SEC / 10);
  ok('топливо за короткие отлучки не теряется', g.s.fuel === 20 || g.s.fuel === 19 && g.s.fuel_t > D.FUEL_REGEN_SEC * .99, [g.s.fuel, g.s.fuel_t]);
}
{ // пугало прогоняет ворон и жаб рядом с собой, а дальних не трогает
  const { g } = make(), go = (sec: number) => { for (let i = 0; i < sec * 60; i++) g.update(1 / 60); }, seen: string[] = [];
  const near = g.home.plot(4, 4, 'crop', 'tomato'), far = g.home.plot(12, 12, 'crop', 'tomato');
  near.pest = 'crow'; far.pest = 'toad'; near.wet = far.wet = 9; g.s.opts.speed = 1; g.on = e => seen.push(e.t === 'fx' ? e.kind : e.t);
  go(3); ok('без пугала ворона сидит', near.pest === 'crow' && far.pest === 'toad');
  ok('Иван идёт к вороне', nextChore(g, { x: 5, y: 5 }, () => false)?.act === 'shoo');
  const gold = g.s.gold, xp = g.s.xp;
  g.home.place('decor', 'scarecrow', 7, 5); go(2);
  ok('пугало прогнало ворону, дальняя жаба осталась', !near.pest && far.pest === 'toad' && seen.includes('scare'), [near.pest, far.pest]);
  ok('монет и опыта за это нет', g.s.gold === gold && g.s.xp === xp && !g.s.stats.shoo);
  near.pest = 'crow'; far.pest = ''; ok('Иван к пугалу не бежит', nextChore(g, { x: 5, y: 5 }, () => false) === null, nextChore(g, { x: 5, y: 5 }, () => false));
  far.pest = 'crow'; near.age = far.age = 0; near.wet = far.wet = 0; g.skip(3600);
  ok('пока игра закрыта, рядом с пугалом растёт в полную силу', Math.abs(near.age - 1) < 1e-9 && Math.abs(far.age - .5) < 1e-9 && !near.pest, [near.age, far.age]);
}
{ // любовь Ивана: на нуле он в десять раз медленнее, ласка возвращает силы, а очередь дел от неё не ломается
  const work = (love: number, hugs = false) => {
    const { g, sim } = make(1e6);
    for (let x = 0; x < 8; x += 2) g.home.plot(x, 4, 'used');
    Object.assign(g.s.helper, { on: true, love, sow: false });
    let t = 0;
    for (; t < 400 && g.home.objs.some(o => o.state === 'used'); t += 1 / 60) { sim.update(1 / 60); if (hugs && Math.floor(t * 60) % 150 === 60) { sim.hug(); g.petIvan(0, 0); } }
    return { t, g };
  };
  const full = work(1).t, none = work(0).t, hug = work(1, true);
  ok('на нуле работает в десять раз медленнее', none / full > 8 && none / full < 11, [full, none]); ok('ласка не мешает работать', hug.t < full * 3, [full, hug.t]);
  const { g } = make(); g.s.helper.love = .35; g.petIvan(0, 0); ok('погладил: любви больше', Math.abs(g.s.helper.love - .45) < 1e-9); for (let i = 0; i < 9; i++) g.petIvan(0, 0); ok('больше ста не бывает', g.s.helper.love === 1);
  g.s.helper.on = g.ivanBusy = true; for (let i = 0; i < 600; i++) g.update(1); ok('за десять минут работы убывает немного', g.s.helper.love > .8 && g.s.helper.love < .87, g.s.helper.love);
  { const q = make(); for (const o of [...q.g.home.objs]) q.g.home.remove(o); q.g.s.helper.on = true; for (let i = 0; i < 6000; i++) q.sim.update(1 / 10), q.g.update(1 / 10); ok('без дел любовь не убывает', q.g.s.helper.love === 1, q.g.s.helper.love); }
  const old = JSON.parse(JSON.stringify(g.dump())); delete old.helper.love; ok('в старом сохранении любовь полная', upgrade(old, 1).helper.love === 1);
}
{ // посадил, поставил ульи и ушёл: пчёлы успевают, когда грядки зацветут, а мёд прибывает как при игроке
  const { g } = make(); g.s.opts.speed = 60; for (const o of [...g.home.objs]) g.home.remove(o);
  for (let i = 0; i < 12; i++) g.home.plot(i % 6 * 2, i < 6 ? 0 : 2, 'crop', 'tomato');
  for (let i = 0; i < 3; i++) g.home.place('animal', 'bee', 12, 8 + i * 2);
  const d = JSON.parse(JSON.stringify(g.dump())), sow = JSON.parse(JSON.stringify(d)); catchUp(d, d.time + 1200);
  const beds = Farm.load(d.farm).objs.filter(o => o.kind === 'plot'), honey = Farm.load(d.farm).objs.filter(o => o.id === 'bee');
  ok('посаженное перед уходом удобрено', beds.every(o => o.fert), beds.filter(o => !o.fert).length); ok('мёд за 20 минут готов', honey.every(o => o.ready), honey.map(o => o.age));
  // по часу или разом: грядки растут одинаково
  const plain = Farm.load(sow.farm), steps = Farm.load(sow.farm); for (const f of [plain, steps]) { f.objs[0].wet = 3.5; f.objs[1].pest = 'crow'; } plain.advance(9.5, true); for (let i = 0; i < 9; i++) steps.advance(1, true); steps.advance(.5, true);
  ok('рост по часам и разом один и тот же', plain.objs.every((o, i) => o.kind !== 'plot' || Math.abs(o.age - steps.objs[i].age) < 1e-9));
  const c = make().g; c.s.opts.speed = 60; for (const o of [...c.home.objs]) c.home.remove(o); const bed = c.home.plot(0, 0, 'crop', 'tomato'); bed.age = bed.hours * .88; bed.pest = 'crow'; c.home.place('animal', 'bee', 6, 6);
  const shut = JSON.parse(JSON.stringify(c.dump())); catchUp(shut, shut.time + 180); const [r] = Farm.load(shut.farm).objs.filter(o => o.kind === 'plot'); ok('пчела дозрела грядку, и ворона улетела', r.fert && r.ready && !r.pest, [r.fert, r.ready, r.pest]);
  for (let i = 0; i < 4000 && !bed.fert; i++) c.update(1 / 20); ok('и в открытой игре тоже', bed.fert && !bed.pest, [bed.fert, bed.pest]);
}
{ // серп: срезанное освобождает грядку, созревшее идёт на склад, и Иван не сажает обратно то, что срезали
  const { g, sim } = make(); for (const o of [...g.home.objs]) g.home.remove(o);
  const young = g.home.plot(0, 0, 'crop', 'radish'), ripe = g.home.plot(2, 0, 'crop', 'radish'), dry = g.home.plot(4, 0, 'crop', 'radish'), empty = g.home.plot(6, 0, 'dug'), gold = g.s.gold, xp = g.s.xp;
  young.pest = 'crow'; young.wet = 5; ripe.age = ripe.hours + .1; dry.age = dry.hours * 2;
  ok('созревшее, пустое и чужое серп не режет', !g.can('cut', ripe, 2, 0) && !g.can('cut', empty, 6, 0) && !g.perform('cut', 6, 0) && !g.perform('cut', 20, 20));
  sim.add('cut', 0, 0); run(sim, () => !sim.jobs.length, 60);
  ok('срезанная грядка снова готова под семена', young.state === 'dug' && !young.id && !young.prev && !young.pest && !young.wet && !young.age, young);
  ok('засохшее срезано, но землю нужно копать', g.perform('cut', 4, 0) && dry.state === 'used' && g.can('dig', dry, 4, 0), dry.state);
  ok('серп бесплатный и опыта не даёт', g.s.gold === gold && g.s.xp === xp);
  Object.assign(g.s.helper, { on: true, crop: 'same', harvest: false }); run(sim, () => false, 25);
  ok('Иван не сажает срезанное обратно', young.state === 'dug' && !young.id, [young.state, young.id]);
}
{ // до 10 уровня час проходит за минуту, с 10 время настоящее
  const g = new Game(newSave(0)), hours = () => { const a = g.s.hours; g.update(60); return g.s.hours - a; }, near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  ok('новая ферма растёт быстро', near(hours(), 1), g.s.opts.speed);
  g.s.level = 8; g.s.xp = 0; g.addXp(xpNeed(8)); ok('на девятом уровне ещё быстро', g.s.level === 9 && near(hours(), 1), g.s.opts.speed);
  g.addXp(xpNeed(9)); ok('с десятого время настоящее', g.s.level === 10 && near(hours(), 1 / 60), [g.s.level, g.s.opts.speed]);
  g.graduate(); ok('обучение закрыто, говорить второй раз не нужно', g.s.seen.includes('real') && g.s.tut >= D.TUTORIAL.length, g.s.seen);
}
ok('время без лишних нулей', realTime(48, 1) === '2 д' && realTime(40, 1) === '1 д 16 ч' && realTime(4, 1) === '4 ч' && realTime(24, 1000) === '1 мин 27 с' && realTime(0, 60) === '0 с', [realTime(48, 1), realTime(40, 1), realTime(4, 1), realTime(24, 1000)]);
{ // монеты кончились: Иван останавливается и ничего не продаёт сам, а игрок узнаёт, что овощи можно продать
  const field = (gold: number) => { const { g, sim } = make(gold); g.s.helper = { ...g.s.helper, on: true, keep: 100 };
    for (let x = 0; x < 16; x += 2) for (let y = 0; y < 4; y += 2) { const o = g.home.plot(x, y, 'crop', 'radish'); o.age = o.hours; o.prev = 'radish'; } return { g, sim, green: () => g.home.objs.filter(o => o.growing).length }; };
  const no = field(110); run(no.sim, () => false, 200); ok('без монет Иван встаёт, урожай цел', no.green() === 0 && helperStuck(no.g) === 'money' && no.g.s.items.radish === 16 && no.g.s.gold >= 100, [no.green(), no.g.s.items.radish, no.g.s.gold]);
  no.g.sell('radish', 16); no.g.s.gold += 2000; run(no.sim, () => false, 200); ok('появились монеты, засаживает всё поле', no.green() === 16 && !helperStuck(no.g), no.green());
  const { g } = make(5), tips: string[] = []; g.on = e => { if (e.t === 'advice') tips.push(e.id); }; g.update(1); ok('продавать нечего - подсказки нет', !tips.length); g.s.items.radish = 3; g.update(1); g.update(1); g.pay(50); ok('монет нет, а урожай есть: подсказка один раз', tips.join() === 'sell', tips);
}
{ // вороны и жабы ждут пятого уровня
  const at = (level: number) => { const { g } = make(1e6, level), tips: string[] = []; for (let x = 0; x < 12; x += 2) g.home.plot(x, 0, 'crop', 'carrot'); g.on = e => { if (e.t === 'advice') tips.push(e.id); }; for (let i = 0; i < 20 * 300; i++) g.update(1 / 20); return { pests: g.home.objs.filter(o => o.pest).length, tips }; };
  const low = at(4), high = at(5); ok('до пятого уровня вредителей нет', low.pests === 0 && !low.tips.length, low); ok('с пятого прилетают, и Иван один раз объясняет', high.pests > 0 && high.tips.join() === 'pest', high);
  const s = newSave(0); s.farm = new Farm(8).dump(); s.farm.objs = [['plot', 'radish', 0, 0, 2, 2, 1, 'crop', 2, true, 'crow', false, 0, 'tomato']]; const old = JSON.parse(JSON.stringify(s)); old.level = 7;
  const bed = upgrade(s, 0).farm.objs[0]; ok('с фермы новичка вороны улетают, остальное на месте', bed[10] === '' && bed[8] === 2 && bed[9] === true && bed[13] === 'tomato', bed); ok('а у опытного остаются', upgrade(old, 0).farm.objs[0][10] === 'crow');
}
{ // пчёлы: удобряют цветущие грядки по одной, луг зацветает, мёд прибывает тем быстрее, чем больше цветов
  const { g } = make(), go = (sec: number) => { for (let i = 0; i < sec * 20; i++) g.update(1 / 20); }, near = (a: number, b: number, d = 1e-6) => Math.abs(a - b) < d;
  g.s.opts.speed = 60; for (const o of [...g.home.objs]) g.home.remove(o);
  const tomato = g.home.plot(4, 4, 'crop', 'tomato', 10), berry = g.home.plot(8, 4, 'crop', 'pepper', 20), radish = g.home.plot(4, 8, 'crop', 'radish', 1), young = g.home.plot(8, 8, 'crop', 'tomato', 1);
  go(90); ok('без улья пчёл нет', ![tomato, berry, radish, young].some(o => o.fert) && !g.home.bloom);
  const hive = g.home.place('animal', 'bee', 12, 12); ok('улей на ферме', g.home.hives === 1);
  go(70); ok('первая грядка удобрена', [tomato, berry].filter(o => o.fert).length === 1, [tomato.fert, berry.fert]); go(70); ok('и вторая, а редис и ростки пчёлам неинтересны', (tomato.fert || tomato.ready) && (berry.fert || berry.ready) && !radish.fert);
  ok('луг зацветает', near(g.home.bloom, 140 / 60 / 48, 1e-3), g.home.bloom);
  const slow = Farm.load({ size: 8, objs: [] }), fast = Farm.load({ size: 8, objs: [] }), a = slow.place('animal', 'bee', 0, 0), b = fast.place('animal', 'bee', 0, 0); fast.bloom = 1; for (let i = 0; i < 20; i++) fast.place('decor', 'flowers', i % 16, 4 + (i >> 4));
  slow.advance(1); fast.advance(1); ok('больше цветов, больше мёда', near(a.age, .5) && near(b.age, 2), [a.age, b.age]);
  hive.age = 24; ok('мёд можно собрать', g.can('collect', hive, 12, 12) && g.perform('collect', 12, 12) && g.s.items['@bee'] === 1 && hive.age === 0); g.s.gold = 0; g.sell('@bee', 1); ok('и продать', g.s.gold === 45, g.s.gold);
  const away = JSON.parse(JSON.stringify(g.dump())); away.farm.objs = away.farm.objs.map((r: unknown[]) => r[1] === 'tomato' ? ['plot', 'tomato', r[2], r[3], 2, 2, 10, 'crop'] : r); away.farm.bloom = 0; catchUp(away, away.time + 3600);
  const f = Farm.load(away.farm); ok('пока игра закрыта, пчёлы работают', f.at(4, 4)!.fert && f.bloom === 1 && f.objs.find(o => o.id === 'bee')!.ready, [f.at(4, 4)!.fert, f.bloom]);
  g.home.remove(hive); ok('улей убрали', g.home.hives === 0 && Farm.load(g.dump().farm).hives === 0);
  const n = make().g; n.s.level = 1; n.s.xp = 0; ok('на первом уровне улья в подарках нет', (n.update(1), !n.s.inbox.some(i => i[0] === 'animal/bee'))); n.addXp(40); n.update(1); n.update(1); ok('на втором Иван дарит улей, один раз', n.s.inbox.filter(i => i[0] === 'animal/bee').length === 1, n.s.inbox);
}
{ // человек с другого экрана идёт той же дорогой и делает то же самое, хотя известия опаздывают
  const { g, sim } = make(), far = new Far(), mail: [number, Move][] = []; g.home.plot(4, 6, 'crop', 'radish', D.CROPS.radish.hours); g.home.plot(6, 6, 'crop', 'radish', D.CROPS.radish.hours); g.home.plot(8, 6, 'crop', 'radish', 1); let told = -1, t = 0, worst = 0; const poses = new Set<string>(), seen = new Set<string>();
  const run = (sec: number) => { for (let i = 0; i < sec * 60; i++) { t += 1 / 60; g.update(1 / 60); sim.update(1 / 60); if (sim.me.turn !== told) { told = sim.me.turn; mail.push([t + .12, JSON.parse(JSON.stringify(moveOf(sim.me)))]); } while (mail[0]?.[0] <= t) far.take(mail.shift()![1]); far.follow(1 / 60); if (far.seen) { worst = Math.max(worst, Math.hypot(far.x - sim.me.x, far.y - sim.me.y)); seen.add(far.pose); } poses.add(sim.me.pose); } };
  run(1); sim.walkTo({ x: 2.5, y: 12.5 }); run(4); sim.add('harvest', 4, 6); sim.add('harvest', 6, 6); sim.add('water', 8, 6); run(9); sim.walkTo({ x: 14.5, y: 2.5 }); run(1); sim.walkTo({ x: 3.5, y: 14.5 }); run(6);
  ok('пришёл туда же', Math.hypot(far.x - sim.me.x, far.y - sim.me.y) < .05 && far.pose === 'stand', [far.x, far.y, sim.me.x, sim.me.y]); ok('по дороге не отстаёт', worst < 2.2, worst); ok('делает то же самое', [...poses].every(p => seen.has(p)) && poses.has('pick') && poses.has('water'), [[...poses], [...seen]]);
  const late = new Far(); late.take({ ...moveOf(sim.me), x: 0, y: 5, path: [[10, 5]], v: 5, pose: 'walk' }, 1); ok('кто пришёл позже, видит его уже в пути', Math.abs(late.x - 5) < .3, late.x); late.take({ ...moveOf(sim.me), x: 60, y: 5, path: [] }); ok('очень далеко переносится сразу', late.x === 60);
}
{ // дождь сам поливает грядки, но только пока идёт
  const { g } = make(), said: string[] = []; g.on = e => { if (e.t === 'toast') said.push(e.msg); };
  for (let x = 0; x < 6; x += 2) g.home.plot(x, 0, 'crop', 'pumpkin', 1);
  const dry = () => g.home.objs.filter(o => g.can('water', o, o.x, o.y, g.home)).length, n = dry(), go = (sec: number) => { for (let i = 0; i < sec * 20; i++) g.update(.05); };
  go(5); ok('без дождя сухо', n >= 3 && dry() === n, [n, dry()]); g.rain.home = true; go(.5); ok('капли падают не все разом', dry() > 0 || n < 3, dry()); go(20); ok('дождь полил всё', dry() === 0, dry()); ok('и сказано об этом один раз', said.filter(q => /дождь/.test(q)).length === 1, said);
  const gold = g.s.gold; go(5); ok('за дождь денег не берут и не дают', g.s.gold === gold); g.rain.home = false; for (const o of g.home.objs) o.wet = 0; go(5); ok('кончился: снова сохнет', dry() > 0);
}
{ // соседям помогаем без счёта: сколько грядок просит воды, столько и польём, но по второму кругу за те же сутки не выйдет
  const { g, sim } = make(), nb = D.NEIGHBOURS[0]; g.goVisit(nb); sim.enterVisit(); const n = g.todo(), gold = g.s.gold; ok('дел больше трёх', n.water > 3 && n.fert > 3 && n.shoo === 3 && n.pet === 1, n);
  const all = () => { for (const o of g.visit!.farm.objs) for (let a; (a = g.visitAct(o)); ) if (!g.perform(a, o.x, o.y)) return false; return true; };
  ok('полил и удобрил всё', all() && g.todo().water + g.todo().fert + g.todo().shoo === 0 && g.s.gold === gold + 5 * (n.water + n.fert + n.shoo), [g.todo(), g.s.gold - gold]); ok('питомец ещё ждёт', g.nbDone(nb) === 0); g.clickPet(3, 3); ok('всё сделано, до завтра', g.nbDone(nb) > 23);
  g.goHome(); g.goVisit(nb); ok('вернулся: всё так и осталось', Object.values(g.todo()).every(q => q === 0), g.todo()); g.goHome(); g.s.hours += 24; g.goVisit(nb); ok('через сутки дела снова есть', g.todo().water === n.water && g.todo().shoo === 3 && g.nbDone(nb) === 0, g.todo());
  (g.s.nb as Record<string, unknown>)[nb] = { t: g.s.hours, shoo: 0, water: 0, fert: 0, pet: 0 }; g.goHome(); g.goVisit(nb); ok('старая отметка «по три раза» не мешает', g.todo().water === n.water, g.todo());
}
{ // у настоящего игрока в гостях: ферма растёт с его скоростью, помощь считается, а дома всё идёт своим чередом
  const { g } = make(), her = Farm.load({ size: 8, objs: [] }), near = (a: number, b: number) => Math.abs(a - b) < 1e-6; g.home.plot(4, 6, 'crop', 'radish', 1); g.home.plot(6, 6, 'crop', 'radish', 1); g.home.place('decor', 'flowers', 1, 1); her.plot(2, 2, 'crop', 'tomato', 1); her.plot(4, 2, 'crop', 'radish', 1);
  g.goPlayer({ login: 'Маша', level: 9, speed: 240, farm: her.dump(), live: true }); const v = g.visit!, tomato = v.farm.at(2, 2)!, radish = v.farm.at(4, 2)!;
  g.update(1); ok('чужая ферма растёт с её скоростью', near(tomato.age, 1 + 240 / 3600), tomato.age); radish.age = radish.hours * 2 - .01; g.update(1); ok('хозяйка в игре: урожай может засохнуть', radish.withered); radish.age = radish.hours - .01; v.real!.live = false; g.update(1); ok('хозяйки нет: созревшее ждёт', near(radish.age, radish.hours), radish.age);
  const heard: string[] = [], out: string[] = []; g.on = e => heard.push(e.t); g.echo = e => out.push(e.t); const gold = g.s.gold;
  ok('полил у неё', g.perform('water', 2, 2) && tomato.wet > 0 && g.s.gold === gold + 5 && g.todo().water === 0 && heard.includes('help') && !out.length, [heard, out]); ok('собрать у неё нельзя', !g.perform('harvest', 4, 2)); ok('соседу с тем же именем помощь не засчитана', !g.nbState('Маша').water.length);
  heard.length = 0; const mine = g.home.objs.find(o => o.kind === 'plot' && g.can('water', o, o.x, o.y, g.home))!; ok('дома дела идут, об этом узнают только мои гости', g.perform('water', mine.x, mine.y, null, true) && out.includes('obj') && out.includes('fx') && !heard.includes('obj') && !heard.includes('fx'), [heard, out]);
  mine.wet = 0; out.length = 0; const other = g.home.objs.find(o => o.kind === 'plot' && o !== mine)!; ok('мне помогли, пока я в гостях', g.helped('water', mine.x, mine.y) && mine.wet > 0 && out.includes('obj') && !g.helped('water', mine.x, mine.y)); g.goHome(); mine.wet = 0; heard.length = 0; ok('помогли, когда я дома', g.helped('water', mine.x, mine.y) && heard.includes('obj') && heard.includes('fx'));
  const bed = g.home.objs.find(o => o.kind === 'decor' && o.id === 'flowers')!, was = [bed.x, bed.y]; const said: unknown[] = []; g.echo = e => said.push(e.t === 'gone' ? [e.x, e.y] : e.t); g.move(bed, 14, 14, 0); ok('перестановка: гости узнают и старое место', JSON.stringify(said.slice(0, 2)) === JSON.stringify([was, 'obj']), said);
  const s = g.dump(); s.farm = Farm.load(s.farm).dump(); const f0 = Farm.load(s.farm), dry = f0.at(other.x, other.y); ok('помощь в сохранении', !!dry && helpSaved(s, 'water', dry.x, dry.y) && Farm.load(s.farm).at(dry.x, dry.y)!.wet > 0 && !helpSaved(s, 'water', dry.x, dry.y));
  const w = cleanWord({ m: { x: NaN, y: 1, path: [], v: 1, dur: 1 }, rows: [['plot', '__proto__', 0, 0, 2, 2], ['animal', 'hen', 1, 1, 1, 1, 5, '<img>', 0, 0, 'дракон'], 'мусор'], gone: [[1, 2], [99, 1], 'x'], fx: [{ t: 'float', x: 1, y: 1 }], hi: 7 }); ok('мусор из сети отбрасывается', !w.m && w.rows?.length === 1 && w.rows[0][7] === '' && w.rows[0][10] === '' && w.gone?.length === 1 && !w.fx && w.hi === undefined, w);
}
{ // гардероб: покупка, примерка, цвета, наряды. Всё это только для красоты
  const { g } = make(500, 1), J = JSON.stringify, w = (key: string) => { const [s, id] = key.split('/'), v = wear(s, id); if (!v) throw new Error('нет вещи ' + key); return v; }, of = (s: Slot) => g.self!.wear[s];
  const old = J(g.s.look); ok('пока человека не собрали, ходит прежний фермер', !g.self && !g.s.look.own && !g.putOn(w('top/shirt')) && !g.dye('top', 'c85a50') && !g.undress() && !g.keepOutfit() && J(g.s.look) === old);
  g.setOwn(true); ok('первый человек похож на прежнего и одет в то, что есть у всех', J(g.self) === J(fromLook(g.s.look)) && SLOTS.every(s => { const v = worn(g.self!, s); return !v || g.owns(v); }), g.self);
  ok('бесплатное есть у всех, остальное нет', g.owns(w('top/shirt')) && !g.owns(w('top/tee')) && !g.owns(w('full/royal')) && SLOTS.every(s => WEAR[s].every(v => g.owns(v) === !v.tier)));
  // покупка
  const tee = w('top/tee'), xp = g.s.xp, snd: string[] = []; g.on = e => { if (e.t === 'sound') snd.push(e.id); };
  ok('чужую вещь не надеть', !g.putOn(tee) && of('top')![0] === 'shirt');
  const before = J(g.dump()), look = dressed(g.self!, tee, '8d5f83'); ok('примерка сохранение не трогает', look.wear.top!.join() === 'tee,8d5f83' && J(g.dump()) === before);
  ok('купил и сразу надел в том цвете, что примерял', g.buyWear(tee, '8d5f83') && g.s.gold === 500 - PRICE[1] && of('top')!.join() === 'tee,8d5f83' && g.s.wardrobe.join() === 'top/tee' && snd.includes('buy'), [g.s.gold, of('top')]);
  ok('опыта за одежду не дают', g.s.xp === xp && g.s.level === 1); ok('второй раз не купить', !g.buyWear(tee) && g.s.gold === 420 && g.s.wardrobe.length === 1);
  const hoodie = w('top/hoodie'); ok('рано по уровню', !g.sells(hoodie) && !g.buyWear(hoodie) && g.s.gold === 420); g.s.level = LEVEL[2]; ok('уровень подошёл', g.sells(hoodie) && g.canBuy(hoodie)); g.s.gold = PRICE[2] - 1; ok('не хватает монет', g.sells(hoodie) && !g.canBuy(hoodie) && !g.buyWear(hoodie) && g.s.gold === PRICE[2] - 1 && !g.owns(hoodie));
  // цвет
  g.putOn(w('top/shirt')); ok('рубашка вернулась своего цвета', of('top')!.join() === 'shirt,' + fromLook(g.s.look).wear.top![1], of('top')); g.putOn(tee); ok('цвет футболки запомнился', of('top')!.join() === 'tee,8d5f83', of('top'));
  g.dye('top'); ok('«Как было» возвращает заводской цвет', of('top')!.join() === 'tee' && paintOf(g.self!, tee) === tee.color); g.dye('top', tee.color); ok('заводской цвет из палитры это тоже «как было»', of('top')!.join() === 'tee');
  g.s.level = 40; g.s.gold = 1e5; const plaid = w('top/plaid'); g.buyWear(plaid); g.dye('top', 'c85a50'); ok('вещь со своим рисунком тоже красится', paintOf(g.self!, plaid) === 'c85a50'); g.dye('top'); ok('и возвращается к рисунку', paintOf(g.self!, plaid) === '');
  ok('плохой цвет не проходит', !g.dye('top', 'красный') && !g.dye('top', '#c85a50') && of('top')!.length === 1); ok('пустое место не красится', !g.dye('beard', 'c85a50'));
  g.dye('hair', '6c98d4'); const brow = w('brow/straight'); ok('цвет волос: перекрасились и брови', g.self!.hair === '6c98d4' && of('hair')!.length === 1 && paintOf(g.self!, brow) === '6c98d4'); g.dye('brow', '34303a'); ok('брови можно и отдельно', paintOf(g.self!, brow) === '34303a' && g.self!.hair === '6c98d4'); g.dye('brow'); ok('брови снова как волосы', paintOf(g.self!, brow) === '6c98d4'); g.dye('hair'); ok('волосы как были', g.self!.hair === fromLook(g.s.look).hair);
  g.dye('skin', 'bcd6a0'); ok('цвет кожи: зелёные и уши', g.self!.skin === 'bcd6a0' && paintOf(g.self!, w('ears/human')) === 'bcd6a0'); g.dye('skin'); ok('кожа как была', g.self!.skin === SKINS[1]); g.dye('eyes', '4d84b8'); ok('цвет глаз', g.self!.eyes === '4d84b8' && of('eyes')!.length === 1); g.putOn(w('eyes/heart')); g.dye('eyes', 'c85a50'); ok('у глаз с рисунком цвет свой', of('eyes')!.join() === 'heart,c85a50' && g.self!.eyes === '4d84b8', of('eyes'));
  g.lash('34303a'); ok('цвет ресниц отдельно от глаз, мусор не проходит', g.self!.lash === '34303a' && g.self!.eyes === '4d84b8' && !g.lash('красный') && g.self!.lash === '34303a' && cleanLook(g.s.look).doll!.lash === '34303a' && !('lash' in cleanDoll({ ...g.self, lash: '<b>' })!), g.self); g.lash(); ok('ресницы как были', !('lash' in g.self!));
  // снять
  ok('без кожи, глаз, рта и домашнего не бывает', MUST.every(s => !g.takeOff(s) && !!of(s))); ok('остальное снимается', g.takeOff('brow') && !of('brow') && !g.takeOff('brow')); const was = g.self!; g.undress(); ok('снять всё: лицо, волосы и домашнее остаются', !of('top') && !of('full') && !of('hat') && !of('shoes') && !!of('hair') && !!of('under') && !!of('nose')); g.dress(was); ok('и прежний облик возвращается', J(g.self) === J(cleanDoll(was)), g.self);
  // награды
  const belt = w('belt/gold'); ok('за награду не продаётся', !g.sells(belt) && !g.buyWear(belt) && !g.putOn(belt)); g.s.awards.harvest = PRIZE[belt.key][1] - 1; ok('ступени не хватает', !g.owns(belt)); g.s.awards.harvest++; ok('дали награду: вещь уже есть', g.owns(belt) && g.putOn(belt) && prizeOf('harvest', PRIZE[belt.key][1]) === belt); ok('каждой вещи пятой ступени своя награда', SLOTS.every(s => WEAR[s].every(v => v.tier !== 5 || !!D.AWARDS[PRIZE[v.key]?.[0]] && PRIZE[v.key][1] <= D.AWARDS[PRIZE[v.key][0]][2].length)));
  // полнота, наряды, случайный облик
  g.shape(7); const plump = g.self!.wide; g.shape(NaN); ok('полнота в границах', plump === 1 && g.self!.wide === 0); ok('рост у всех один', !('tall' in cleanDoll({ ...g.self, tall: 1 })!));
  for (let i = 0; i < OUTFITS; i++) ok('наряд сохранён', g.keepOutfit()); ok('седьмой не поместится', !g.keepOutfit() && g.s.outfits.length === OUTFITS); g.dropOutfit(0); ok('лишний убран', g.s.outfits.length === OUTFITS - 1);
  g.s.outfits[0] = { ...g.self!, wear: { ...g.self!.wear, full: ['royal'], hat: ['wizard'] } }; g.dress(g.s.outfits[0]); ok('чего у игрока нет, с нарядом не наденется', !of('full') && !of('hat') && of('belt')![0] === 'gold', g.self); g.rnd = Math.random; const mine = new Set<string>(); for (let i = 0; i < 300; i++) { const d = g.randomLook(); if (J(cleanDoll(d)) !== J(cleanDoll(cleanDoll(d))) || SLOTS.some(s => { const v = worn(d, s); return v && !g.owns(v); }) || MUST.some(s => !d.wear[s] && s !== 'skin')) mine.add(J(d)); } ok('случайный облик только из своего', !mine.size, [...mine][0]);
  { // первая рубашка досталась от прежнего фермера: «Как было» возвращает её цвет, а зелёный из палитры это зелёный
    const { g } = make(500, 1), at = () => g.self!.wear.top?.join(), shirt = w('top/shirt'); g.setOwn(true); const first = at(); g.dye('top', 'c85a50'); g.dye('top'); ok('рубашка как была', first === 'shirt,' + fromLook(g.s.look).wear.top![1] && at() === first && g.factory(shirt) === first.split(',')[1], [first, at()]); g.dye('top', shirt.color); ok('заводской цвет рубашки из палитры', at() === 'shirt', at());
  }
  { // цвет помнится с той минуты, как его выбрали: ни случайный облик, ни наряд, ни новый вход в игру его не меняют
    const make2 = () => { const { g } = make(500, 1); g.rnd = Math.random; g.setOwn(true); g.dye('top', 'c85a50'); return g; }, top = (g: Game) => g.self!.wear.top?.join(), shirt = w('top/shirt'), again = (g: Game) => new Game(upgrade(JSON.parse(J(g.dump())), 0));
    let a = 0, b = 0, c = 0; for (let i = 0; i < 150; i++) {
      let g = make2(); g.roll(); const on = worn(g.self!, 'top'), was = top(g); if (on) { g.takeOff('top'); g.putOn(on); if (top(g) !== was) a++; } g.takeOff('top'); g.undress(); g.putOn(shirt); if (top(g) !== 'shirt,c85a50') a++;      // снял случайную рубашку и надел: она та же, а свой цвет цел
      g = make2(); g.roll(); g = again(g); g.rnd = Math.random; g.roll(); g.undress(); g.putOn(shirt); if (top(g) !== 'shirt,c85a50') b++;      // закрыл игру в случайном облике
      g = make2(); g.keepOutfit(); g.dye('top', '7fa95e'); g.dye('top', '5a6398'); g.dress(g.s.outfits[0]); g.undress(); g.putOn(shirt); if (top(g) !== 'shirt,5a6398') c++;
    }
    ok('выбранный цвет переживает случайный облик, вход в игру и наряд', !a && !b && !c, [a, b, c]);
    const g = make2(), was = fromLook(g.s.look).wear.top![1]!; g.setOwn(false); g.s.look.shirt = [206, 60, 60]; g.s.look.hair = [10, 20, 30]; g.setOwn(true); ok('прежнего фермера перекрасили, а первый цвет человека тот же', g.factory(shirt) === was && again(g).factory(shirt) === was && g.dye('top') && top(g) === 'shirt,' + was && g.dye('hair') && g.self!.hair === fromLook(newSave(0).look).hair, [top(g), was]);
    const old = make2().dump(); old.dyes = {}; delete old.look.born; const back = new Game(upgrade(JSON.parse(J(old)), 0)); back.undress(); back.putOn(shirt); ok('цвет надетого из прежнего сохранения не теряется', top(back) === 'shirt,c85a50' && !!back.s.look.born && !Object.keys(upgrade(JSON.parse(J({ ...back.dump(), dyes: {} })), 0).dyes).length, [top(back), back.s.dyes]);
    ok('заводской цвет это вещь без цвета', cleanDoll({ ...g.self, wear: { ...g.self!.wear, top: ['shirt', shirt.color], hat: ['straw', 'c85a50'] } })!.wear.top!.length === 1 && dressed(g.self!, shirt, shirt.color).wear.top!.length === 1);
  }
  { // покрасил вещь, крутил случайный облик, пока она не снялась, надел снова: цвет прежний
    let lost = 0; for (let i = 0; i < 200; i++) { const { g } = make(500, 1); g.rnd = Math.random; g.setOwn(true); g.putOn(w('hat/straw'), 'c85a50'); for (let k = 0; k < 40; k++) { g.roll(); if (k && !g.self!.wear.hat) break; } if (g.self!.wear.hat) continue; g.putOn(w('hat/straw')); if (g.self!.wear.hat!.join() !== 'straw,c85a50') lost++; } ok('случайный облик не стирает выбранный цвет', !lost, lost);
  }
  { // случайный облик красит вещи как попало, но цвета, которые игрок выбрал сам, помнятся
    const { g } = make(500, 1), at = (s: Slot) => g.self!.wear[s]?.join(); ok('без своего человека и случайного облика нет', !g.roll() && !g.self); g.setOwn(true); g.buyWear(tee, 'c85a50'); g.putOn(w('hat/straw'), '8d5f83'); const was = g.self!; let same = 0;
    for (let i = 0; i < 200; i++) { g.roll(); if (at('top') === 'tee,c85a50') same++; } ok('случайный облик и правда меняется', same < 100, same); g.dress(was); ok('прежний облик вернулся с цветами', J(g.self) === J(cleanDoll(was)), g.self); g.putOn(w('top/shirt')); g.putOn(tee); g.takeOff('hat'); g.putOn(w('hat/straw')); ok('цвета вещей после случайного облика те же', at('top') === 'tee,c85a50' && at('hat') === 'straw,8d5f83', [at('top'), at('hat')]);
    g.roll(); g.putOn(tee, 'f0cf6a'); g.undress(); g.putOn(tee); ok('а то, что перекрасил поверх случайного, запомнилось', at('top') === 'tee,f0cf6a', at('top'));
  }
  { // под комбинезоном и платьем низа не видно, поэтому он меняется вместе с ними
    const { g } = make(5000, 1), jeans = w('bottom/jeans'), of = (s: Slot) => g.self!.wear[s]; g.setOwn(true); const over = J(of('full')); ok('на примерке брюк комбинезона нет', !dressed(g.self!, jeans).wear.full && J(of('full')) === over);
    g.owns(jeans) || g.buyWear(jeans); g.putOn(jeans); ok('надел брюки: комбинезон снялся', of('bottom')![0] === 'jeans' && !of('full')); g.putOn(w('full/overall')); ok('комбинезон поверх брюк, цвет прежний', J(of('full')) === over && of('bottom')![0] === 'jeans', of('full')); g.dye('bottom', 'c85a50'); ok('перекрасить брюки под ним можно, он останется', !!of('full') && of('bottom')!.join() === 'jeans,c85a50');
  }
  // сохранение
  const s1 = upgrade(JSON.parse(J(g.dump())), 0), g2 = new Game(s1); ok('облик, вещи, цвета и наряды в сохранении', J(g2.self) === J(cleanDoll(g.self)) && J(s1.wardrobe) === J(g.s.wardrobe) && J(s1.dyes) === J(g.s.dyes) && s1.outfits.length === OUTFITS - 1, [s1.wardrobe, s1.dyes]);
  g.setOwn(false); ok('к прежнему фермеру и обратно', !g.self && !!g.s.look.doll && (g.setOwn(true), J(g.self) === J(g2.self) || J(cleanDoll(g.self)) === J(g2.self)));
  const bare = newSave(0) as unknown as Record<string, unknown>; delete bare.wardrobe; delete bare.dyes; delete bare.outfits; const s0 = upgrade(bare as never, 0); ok('старое сохранение открывается', !s0.wardrobe.length && !s0.outfits.length && J(s0.dyes) === '{}' && !s0.look.own);
  const s2 = upgrade({ ...newSave(0), wardrobe: ['top/tee', 'top/tee', 'top/нет', '__proto__/x', 7, null], dyes: { 'top/tee': 'c85a50', 'top/shirt': 'red', 'нет/x': 'c85a50' }, outfits: [null, 'x', { wear: { hat: ['cap', '<b>'], top: ['нет'], constructor: ['a'] } }, ...Array.from({ length: 9 }, () => fromLook(newSave(0).look))], look: { ...newSave(0).look, own: 'да', doll: { skin: 'white', wide: 9, wear: { top: 5 } } } } as never, 0);
  ok('мусор из гардероба вычищен', s2.wardrobe.join() === 'top/tee' && J(s2.dyes) === '{"top/tee":"c85a50"}' && s2.outfits.length === OUTFITS && s2.outfits[0].wear.hat!.join() === 'cap' && !s2.outfits[0].wear.top && s2.look.own === false && s2.look.doll!.skin === SKINS[1] && s2.look.doll!.wide === 0, s2);
  const s3 = upgrade({ ...newSave(0), wardrobe: 'top/tee', dyes: null, outfits: {}, look: { ...newSave(0).look, own: true, doll: 'x' } } as never, 0); ok('испорченные цвета прежнего фермера становятся обычными', [null, 'x', [], {}, { hair: null }, { hair: 'red', shirt: 'red', pants: 7 }, { hair: ['a', 'b', 'c'], shirt: {}, pants: [NaN, 1, 2] }, { hair: [1, 2], shirt: [300, 0, 0], pants: [-1, 0, .5] }].every(look => { const q = new Game(upgrade({ ...newSave(0), look } as never, 0)); q.setOwn(true); return J(q.self) === J(fromLook(newSave(0).look)); }));
  ok('без наград в сохранении вещей за награды просто нет', [null, 7, 'x'].every(awards => { const q = new Game(upgrade({ ...newSave(0), awards } as never, 0)); q.setOwn(true); return !q.owns(belt) && q.roll(); }));
  ok('совсем сломанный гардероб становится пустым', !s3.wardrobe.length && !s3.outfits.length && J(s3.dyes) === '{}' && !s3.look.own && !s3.look.doll && !new Game(s3).self);
  // что увидят другие
  const seen = cleanLook({ ...g.s.look, note: 'x', doll: { ...g.self, extra: 1, wear: { ...g.self!.wear, hat: ['cap', 'javascript:'], tail: ['нет'], __proto__: { back: ['pack'] } } } }); ok('другим уходит только проверенный человек', seen.own === true && !('note' in seen) && !('extra' in seen.doll!) && seen.doll!.wear.hat!.join() === 'cap' && !seen.doll!.wear.tail && !seen.doll!.wear.back, seen);
  ok('кто ходит прежним фермером, того так и видно', !('doll' in cleanLook({ ...g.s.look, own: false })) && !('own' in cleanLook({ ...g.s.look, own: 1 })) && !('doll' in cleanLook({ own: true, doll: { wear: 5 } })) && !('own' in cleanLook(null)));
}
{ // птицы: кто, когда и как часто прилетает, и альбом
  const all = () => true, tell = (season: string, night: boolean, has: (k: string) => boolean = all, n = 60000) => { const r = seeded(season + night), m: Record<string, number> = {}; for (let i = 0; i < n; i++) { const k = whoComes(r, season, night, has); m[k] = (m[k] || 0) + 1; } return m; };
  const by = Object.fromEntries((['spring', 'summer', 'autumn', 'winter'] as const).flatMap(q => [[q, tell(q, false)], [q + '!', tell(q, true)]])), part = (m: Record<string, number>, rare: number) => Object.entries(m).reduce((a, [k, v]) => a + (BIRDS[k].rare === rare ? v : 0), 0) / 60000;
  ok('прилетают только в своё время года', Object.entries(by).every(([q, m]) => Object.keys(m).every(k => inSeason(BIRDS[k], q.replace('!', '')) > 0)));
  ok('совы и жар-птица прилетают только ночью', Object.entries(by).every(([q, m]) => q.endsWith('!') || !Object.keys(m).some(k => BIRDS[k].night)) && by['summer!'].owl > 0 && by['summer!'].firebird > 0);
  ok('ночью редкие гости это ночные птицы', Object.keys(by['summer!']).filter(k => BIRDS[k].rare > 1).sort().join() === 'firebird,owl', Object.keys(by['summer!']));
  ok('каждую птицу можно встретить', FLOCKS.every(k => Object.values(by).some(m => m[k] > 0)), FLOCKS.filter(k => !Object.values(by).some(m => m[k] > 0)));
  ok('редкие прилетают редко, очень редкие ещё реже', Object.values(by).every(m => part(m, 1) > .06 && part(m, 1) < .09 && part(m, 2) > .005 && part(m, 2) < .012 && part(m, 3) > .0006 && part(m, 3) < .0025), Object.values(by).map(m => [1, 2, 3].map(q => part(m, q))));
  const few = ['sparrow', 'crow', 'bullfinch'], now = tell('winter', false, k => few.includes(k)); ok('пока нарисованы три, прилетают только они', Object.keys(now).sort().join() === 'bullfinch,crow,sparrow', now);
  ok('хозяин и гость видят одно и то же', (() => { const a = seeded('птицы|7|5'), b = seeded('птицы|7|5'); return Array.from({ length: 50 }, () => whoComes(a, 'autumn', false, all) === whoComes(b, 'autumn', false, all)).every(Boolean); })());
  ok('о каждой есть что прочитать', FLOCKS.every(k => { const b = BIRDS[k]; return b.name && b.facts.length >= 2 && b.facts.every(f => f.length > 20 && f.length < 125 && /[.»]$/.test(f)) && whenSeen(b).length > 4 && b.flock[0] <= b.flock[1] && b.pace > 0 && b.busy > 0; }));
  const { g } = make(), heard: string[] = []; g.on = e => { if (e.t === 'advice') heard.push(e.id); };
  g.s.tut = 2; g.bird(); ok('новичка птицами не отвлекаем', !heard.length); g.s.tut = 8; g.bird(); g.bird(); ok('Иван подскажет про птиц один раз', heard.join() === 'bird', heard);
  ok('первая встреча и вторая', g.meet('pigeon') && !g.meet('pigeon') && g.s.birds.pigeon === 2); ok('альбом сохраняется', upgrade(JSON.parse(JSON.stringify(g.dump())), 0).birds.pigeon === 2);
  const old = JSON.parse(JSON.stringify(newSave(0))); delete old.birds; ok('в старой ферме альбом пуст', JSON.stringify(upgrade(old, 0).birds) === '{}'); old.birds = [1]; ok('испорченный альбом не мешает войти', JSON.stringify(upgrade(old, 0).birds) === '{}');
}
{ // шахматы: ходы по правилам. Сколько позиций получается за n ходов, давно сосчитано, и любая ошибка в правилах меняет эти числа
  const count = (c: Chess, n: number): number => { let k = 0; for (const m of c.pseudo()) if (c.make(m)) { k += n > 1 ? count(c, n - 1) : 1; c.undo(); } return k; };
  for (const [name, fen, want] of [
    ['начало', undefined, [20, 400, 8902]], ['рокировки и связки', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]], ['взятие на проходе', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
    ['превращения', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]], ['шахи', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ] as [string, string | undefined, number[]][]) { const c = new Chess(fen), { key } = c, got = want.map((_, i) => count(c, i + 1)); ok(`шахматы, ${name}`, got.join() === want.join() && c.key === key, got); }
  const end = (moves: string) => replay(moves).end; ok('детский мат', end('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7') === 'mate'); ok('трижды одно и то же', end('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8') === 'three' && end('g1f3 g8f6 f3g1 f6g8') === '');
  ok('пат', new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').end === 'stale'); ok('полсотни ходов', new Chess('4k3/8/8/8/8/8/4R3/4K3 w - - 100 80').end === 'fifty');
  ok('нечем ставить мат', ['4k3/8/8/8/8/8/8/4K3', '4k3/8/8/8/8/8/8/4KN2', '4kb2/8/8/8/8/8/8/2B1K3'].every(f => new Chess(f + ' w - - 0 1').end === 'few') && ['4k3/8/8/8/8/8/P7/4K3', '4kb2/8/8/8/8/8/8/4KB2', '4kn2/8/8/8/8/8/8/4KN2'].every(f => new Chess(f + ' w - - 0 1').end === ''));
  const c = new Chess(); ok('запись ходов', 'e2e4 d7d5 e4d5 g8f6 g1f3 f6d5 f1c4 e7e6 e1g1 f8d6 b1c3 e8g8 c3e4 d5f4 f3g5 d8g5 e4g5'.split(' ').map(w => write(c, w)).join(' ') === 'e4 d5 exd5 Кf6 Кf3 Кxd5 Сc4 e6 0-0 Сd6 Кc3 0-0 Кe4 Кf4 Кfg5 Фxg5 Кxg5', c.plies);
  const s = story('e2e4 d7d5 e4d5 d8d5 b1c3 d5e5'); ok('кто что съел', s.loot[0].join() === '1' && s.loot[1].join() === '1' && s.notes.at(-1) === 'Фe5+' && s.c.check, s.notes);
}
{ // шахматы: куда может пойти фигура, своя или чужая. Подсмотрели, а на доске всё осталось как было
  const see = (c: Chess, at: string) => { const was = [c.key, c.turn, c.ep, c.half, c.castle, c.plies, c.kings.join(), c.board.join()].join('|'), list = [...new Set(c.reach(spot(at)).map(m => nameOf(to(m))))].sort().join(' '); return [c.key, c.turn, c.ep, c.half, c.castle, c.plies, c.kings.join(), c.board.join()].join('|') === was ? list : 'доска испорчена'; };
  const c = new Chess(); ok('в начале партии', see(c, 'e2') === 'e3 e4' && see(c, 'e7') === 'e5 e6' && see(c, 'b8') === 'a6 c6' && see(c, 'd8') === '' && see(c, 'e4') === '', [see(c, 'e2'), see(c, 'e7'), see(c, 'b8'), see(c, 'd8')]);
  ok('чужой ферзь после первых ходов', see(replay('e2e4 e7e5 g1f3'), 'f3') === 'd4 e5 g1 g5 h4' && see(replay('e2e4 e7e5 g1f3 d8f6'), 'f6') === 'a6 b6 c6 d6 d8 e6 e7 f3 f4 f5 g5 g6 h4 h6', see(replay('e2e4 e7e5 g1f3 d8f6'), 'f6'));
  ok('связанная фигура стоит на месте', see(new Chess('4k3/4n3/8/8/8/8/8/K3R3 w - - 0 1'), 'e7') === '' && see(new Chess('4k3/4r3/8/8/8/8/8/K3R3 w - - 0 1'), 'e7') === 'e1 e2 e3 e4 e5 e6');
  ok('кто объявил шах: до короля', see(new Chess('4k3/8/8/8/7q/8/8/4K3 w - - 0 1'), 'h4').split(' ').includes('e1') && see(new Chess('4k3/8/8/8/7q/8/8/4K3 w - - 0 1'), 'e1') === 'd1 d2 e2 f1', see(new Chess('4k3/8/8/8/7q/8/8/4K3 w - - 0 1'), 'e1'));
  ok('связанный конь объявил шах: видно, кому', see(new Chess('4k3/8/8/8/4n3/2K5/8/4R3 w - - 0 1'), 'e4') === 'c3' && see(new Chess('4k3/8/8/8/4n3/2K5/8/4R3 b - - 0 1'), 'e4') === '' && see(replay('e2e4 e7e5 f2f4 e5f4 e1f2 g8f6 d1e2 f6e4'), 'e4') === 'f2');
  ok('чужая рокировка и превращение', see(new Chess('r3k2r/8/8/8/8/8/p7/4K3 w kq - 0 1'), 'e8') === 'c8 d7 d8 e7 f7 f8 g8' && see(new Chess('4k3/8/8/8/8/8/p7/1N2K3 w - - 0 1'), 'a2') === 'a1 b1');
  const pass = replay('e2e4 a7a6 e4e5 d7d5'); ok('взятие на проходе никуда не делось', see(pass, 'd5') === 'd4' && see(pass, 'e5') === 'd6 e6', see(pass, 'e5'));
  for (const fen of [undefined, 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1']) { const c = new Chess(fen), list = c.legal(); let n = 0; for (let i = 0; i < 120; i++) if (!(i & 0x88) && (c.board[i] & 8) === c.turn) n += c.reach(i).length; ok('свои ходы те же, что разрешены', n === list.length, [n, list.length]); }
}
{ // шахматы: партия за столом
  const m = new Match('b'), row = (side: 'a' | 'b', text: string) => m.play(side, text, 100);
  ok('первыми ходят белые', mover(m) === 'b' && !row('a', 'e2e4') && row('b', 'e2e4') && m.phase === 'play' && m.t0 === 100); ok('чужой и кривой ход', !row('b', 'd2d4') && !row('a', 'e7e4') && !row('a', '') && m.moves.length === 1);
  ok('чёрным возвращать нечего', m.spare('a') === 0 && m.spare('b') === 1); row('a', 'e7e5'); row('b', 'g1f3'); ok('вернули свой ход вместе с ответом', m.spare('a') === 2 && m.spare('b') === 1 && m.back('a') && m.moves.join(' ') === 'e2e4' && mover(m) === 'a', m.moves);
  row('a', 'e7e5'); m.ask = { side: 'a', what: 'back' }; row('b', 'g1f3'); ok('ход вместо ответа снимает просьбу', !m.ask); m.ask = { side: 'a', what: 'draw' }; row('a', 'b8c6'); ok('своё предложение ничьей ход не снимает', !!m.ask); row('b', 'f1c4'); ok('а ход соперника снимает', !m.ask);
  const back = Object.assign(new Match('a'), JSON.parse(JSON.stringify(m))) as Match; ok('партия пережила сохранение', back.play('a', 'g8f6', 200) && back.moves.length === 6 && !('c' in JSON.parse(JSON.stringify(m)))); ok('вернули всё до начала', m.back('b') && m.back('b') && m.back('b') && m.phase === 'new' && !m.moves.length && !m.back('b'), m.moves);
  const k = new Match('a', 2); for (const [i, w] of 'f2f3 e7e5 g2g4 d8h4'.split(' ').entries()) k.play(i % 2 ? 'b' : 'a', w, 10 + i); ok('мат', k.phase === 'over' && k.end === 'mate' && k.winner === 'b' && k.t1 === 13 && !k.play('a', 'a2a3', 20) && !k.back('a'));
  ok('итог партии', JSON.stringify([outcome(k, 'b'), outcome(k, 'a')]) === '[{"game":"chess","score":1,"gold":45},{"game":"chess","score":-1,"gold":0}]'); ok('за сдачу в самом начале монет нет', outcome({ moves: ['e2e4'], end: 'resign', winner: 'a', ivan: 0 }, 'a').gold === 0 && outcome({ moves: Array(20).fill('e2e4'), end: 'resign', winner: 'a', ivan: 0 }, 'a').gold === 60);
}
{ // Иван думает
  ok('начала партий по правилам', OPENINGS.every(o => replay(o).plies === o.split(' ').length)); const start = think('', 3); ok('первый ход из памяти', OPENINGS.some(o => o.startsWith(start + ' ')), start);
  ok('видит мат в один ход', think('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6', 3) === 'h5f7' && think('f2f3 e7e5 g2g4', 2) === 'd8h4'); const two = ponder(new Chess('r2qkb1r/pp2nppp/3p4/2pNN1B1/2BnP3/3P4/PPP2PPP/R2bK2R w KQkq - 1 1'), 1500); ok('и мат в два хода', word(two.move) === 'd5f6' && two.score > 29000, two);
  const odd = (fen: string) => { const [b, t] = fen.split(' '); return `${b.split('/').reverse().join('/').replace(/[a-z]/gi, q => q === q.toLowerCase() ? q.toUpperCase() : q.toLowerCase())} ${t === 'w' ? 'b' : 'w'} - - 0 1`; };
  ok('оценка не зависит от цвета', ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 1', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 b - - 0 1', '4k3/8/8/8/8/8/8/4KQ2 w - - 0 1'].every(f => judge(new Chess(f)) === judge(new Chess(odd(f)))));
  for (const [level, limit] of [[1, 1500], [2, 3000], [3, 1500]] as const) { let moves = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 a7a6', slow = 0; for (let i = 0; i < 3; i++) { const t = performance.now(), m = think(moves, level, 150); slow = Math.max(slow, performance.now() - t); if (!replay(moves).play(m)) break; moves += ' ' + m; } ok(`Иван ходит по правилам, уровень ${level}`, moves.split(' ').length === 15 && slow < limit, slow); }
  ok('ходить некуда', think('f2f3 e7e5 g2g4 d8h4', 3) === '');
}
{ // сапёр: первый ход, цифры, флажки, сердечки, победа
  const sizes = Object.keys(BOARDS) as Size[], tiles = (f: Field) => [...f.toad.keys()];
  for (const size of sizes) for (let seed = 1; seed <= 40; seed++) {
    const { w, h, toads } = BOARDS[size], f = new Field(size), rnd = seeded('жабы' + seed), i = Math.floor(rnd() * w * h), d = f.dig(i, 10, rnd), v = f.view();
    if (f.toad.filter(Boolean).length !== toads || v[i] !== '0' || !d || d.hit || d.dug < 4 || around(size, i).some(j => f.toad[j]) || f.t0 !== 10) ok('первый ход открывает полянку', false, [size, seed, v]);
    if (tiles(f).some(j => f.open[j] && v[j] !== String(around(size, j).filter(k => f.toad[k]).length)) || tiles(f).some(j => v[j] === '0' && around(size, j).some(k => !f.open[k]))) ok('цифры верны, вокруг пустых открыто всё', false, [size, seed]);
    if (/[*+]/.test(v)) ok('жаб на поле не видно', false, v);
    for (const j of tiles(f)) if (!f.toad[j]) f.dig(j, 70);
    if (f.phase !== 'won' || f.hearts !== HEARTS || f.t1 !== 70 || f.left || f.dig(0, 80) || f.mark(0, 'a')) ok('победа, когда открыто всё, кроме жаб', false, [size, seed, f.phase]);
    if (f.view().replace(/[^+]/g, '').length !== toads) ok('после победы жабы видны', false, f.view());
  }
  ok('сапёр: 120 полей сыграны до победы', true);
  const f = new Field('m'); f.dig(77, 0, seeded('поле')); const { toad } = f, bad = tiles(f).filter(j => toad[j]), num = tiles(f).find(j => f.open[j] && Number(f.view()[j]) > 1 && around('m', j).some(k => !toad[k] && !f.open[k]))!, near = around('m', num), hid = near.filter(k => toad[k]), calm = near.filter(k => !toad[k] && !f.open[k]);
  ok('пока жабы не отмечены, цифра ничего не открывает', f.dig(num, 1) === null);
  for (const k of hid) f.mark(k, 'b'); ok('флажок бережёт клетку', f.view()[hid[0]] === 'b' && f.dig(hid[0], 1) === null && f.left === BOARDS.m.toads - hid.length);
  const r = f.dig(num, 1); ok('все отмечены: цифра открывает остальное', !!r && !r.hit && calm.every(k => f.open[k]), r);
  ok('отметили вдвоём разом: флажок остаётся', !f.mark(hid[0], 'a', true) && f.view()[hid[0]] === 'b'); ok('чужой флажок можно убрать', f.mark(hid[0], 'a') && f.view()[hid[0]] === '.' && !f.mark(hid[0], 'a', false));
  const wrong = tiles(f).find(j => !f.open[j] && !toad[j])!; f.mark(wrong, 'a'); const wake = bad.filter(j => !f.flag[j]).slice(0, HEARTS);
  wake.forEach((j, n) => { const d = f.dig(j, 50 + n); ok(`жаба ${n + 1}: сердечек меньше`, d?.hit === 1 && f.hearts === HEARTS - 1 - n && f.view()[j] === '*'); });
  ok('сердечки кончились: конец, зря стоявший флажок виден', f.phase === 'lost' && f.t1 === 52 && f.view()[wrong] === 'x' && f.view().includes('+'), f.phase);
  const c = new Field('s'); c.dig(35, 0, seeded('цифра')); const n = tiles(c).find(j => c.open[j] && c.view()[j] === '1' && around('s', j).filter(k => !c.open[k]).length > 1)!, lie = around('s', n).find(k => !c.toad[k] && !c.open[k])!; c.mark(lie, 'a');
  ok('флажок не там: цифра будит жабу', c.dig(n, 1)?.hit === 1 && c.hearts === HEARTS - 1); for (const q of [-1, 80, NaN, 1.5]) ok('мимо поля ходить нельзя', c.dig(q, 1) === null && !c.mark(q, 'a'), q);
  for (const [size, least] of [['s', 27], ['m', 26], ['l', 24]] as const) {
    let won = 0;
    for (let k = 0; k < 30; k++) { const f = new Field(size), w = BOARDS[size].w; f.dig(w * (BOARDS[size].h >> 1) + (w >> 1), 1, seeded('партия' + k)); while (!f.over) { const s = solve(size, f.view()); f.dig(s.safe[0] ?? s.guess, 2); } if (f.phase === 'won') won++; }
    ok(`внимательный игрок почти всегда выигрывает (${size})`, won >= least, won);
  }
  // награда: три лучшие победы дня, вдвоём вдвое больше, за одну игру один раз
  const { g } = make(100, 5), won = (k: string, sec: number, duo: boolean, day = '2026-12-25') => g.wonGame(k, 'm', sec, duo, day);
  ok('победа вдвоём', JSON.stringify(won('a/1', 90, true)) === '{"gold":90,"best":false}' && g.s.gold === 190 && g.s.games.best.m === 90, g.s.games);
  ok('за ту же игру второй раз не платят', won('a/1', 90, true) === null && g.s.gold === 190); ok('рекорд', won('a/2', 80, false)?.best === true && g.s.gold === 235); ok('медленнее: не рекорд', won('a/3', 85, false)?.best === false && g.s.games.best.m === 80);
  ok('четвёртая победа за день: доплачивают только разницу', won('a/4', 85, true)?.gold === 45 && won('a/4b', 85, false)?.gold === 0 && g.s.games.won === 5 && g.s.games.paid.sort((a, b) => a - b).join() === '45,90,90', g.s.games); ok('на следующий день снова с монетами', won('a/5', 85, false, '2026-12-26')?.gold === 45);
  const chess = (k: string, score: number, gold: number, day = '2026-12-26') => g.played('chess', k, score, gold, day), was = g.s.gold; ok('шахматы: победа, ничья и поражение', chess('c/1', 1, 60)?.gold === 60 && chess('c/2', 0, 0)?.gold === 0 && chess('c/3', -1, 0)?.gold === 0 && JSON.stringify(g.s.games.chess) === '{"won":1,"drawn":1,"lost":1}' && g.s.gold === was + 60, g.s.games);
  ok('одну партию дважды не считаем', chess('c/3', -1, 0) === null && g.s.games.chess.lost === 1); ok('три победы в день на все игры вместе', chess('c/4', 1, 15)?.gold === 15 && chess('c/5', 1, 15)?.gold === 0 && won('a/9', 85, false, '2026-12-26')?.gold === 30 && g.s.games.chess.won === 3, g.s.games); ok('крестики-нолики считаем отдельно', g.played('xo', 'x/1', 1, 5, '2026-12-26')?.gold === 0 && g.played('xo', 'x/2', 1, 70, '2026-12-26')?.gold === 25 && g.played('xo', 'x/3', 0, 0, '2026-12-26')?.gold === 0 && JSON.stringify(g.s.games.xo) === '{"won":2,"drawn":1,"lost":0}', g.s.games);
  const back = upgrade(JSON.parse(JSON.stringify(g.dump())), 0).games; ok('победы пережили сохранение', JSON.stringify(back) === JSON.stringify(g.s.games), back);
  const odd = upgrade({ ...g.dump(), games: { won: -3, best: { m: 'x', l: 12.7, z: 5 }, day: 7 } } as never, 0).games; ok('мусор в победах не ломает игру', JSON.stringify(odd) === JSON.stringify({ won: 0, best: { l: 12 }, snake: { games: 0, ate: 0, best: {}, rules: CLASSIC, skin: 0 }, chess: { won: 0, drawn: 0, lost: 0 }, checkers: { won: 0, drawn: 0, lost: 0 }, xo: { won: 0, drawn: 0, lost: 0 }, day: '', paid: [], keys: [] }), odd); ok('у старых ферм побед ещё нет', upgrade({ ...g.dump(), games: undefined } as never, 0).games.won === 0);
}
{ // шашки: обязательный бой, дамка, конец партии, ход Ивана
  const has = (men: string, turn = 0) => new Checkers(men, turn).legal().map(stepWord).sort().join(' '), start = new Checkers();
  ok('шашки: первых ходов семь', start.legal().length === 7 && has('w c3 b h8') === 'c3b4 c3d4'); ok('деревья ходов', [1, 2, 3, 4, 5].map(function f(d: number, _i: number, _a: unknown, c = new Checkers()): number { return d < 2 ? c.legal().length : c.legal().reduce((n, m) => n + f(d - 1, 0, 0, c.after(m)), 0); }).join() === '7,49,302,1469,7482');
  ok('бить обязательно, и назад тоже', has('w c3 g1 b d4') === 'c3e5' && has('w e5 a1 b d4') === 'e5c3'); ok('бьёт до конца, а какой бой выбрать, решает сам', has('w c3 b d4 d6 h6') === 'c3e5c7' && has('w c3 b b4 d4 f6') === 'c3a5 c3e5g7'); ok('дамка ходит через всю доску', has('w a1D b h2') === 'a1b2 a1c3 a1d4 a1e5 a1f6 a1g7 a1h8');
  { const c = new Checkers('w f4 d4 h2 b g5 h6'), was = [c.board.join(), c.turn, c.quiet, c.end].join('|'), foe = c.threats(); ok('чем грозит соперник: бьёт дважды, а остальным стоять', foe.map(stepWord).join(' ') === 'g5e3c5' && foe[0].prey.length === 2 && c.legal().every(m => !(c.board[m.path[0]] & 8)) && [c.board.join(), c.turn, c.quiet, c.end].join('|') === was, foe.map(stepWord)); ok('в начале соперник ходит как мы', start.threats().length === 7 && start.turn === 0); }
  ok('дамка встаёт за побитой где хочет', has('w a1D b d4') === 'a1e5 a1f6 a1g7 a1h8'); ok('но если с какой-то клетки бьют дальше, то туда и встаёт', has('w a1D b c3 d6') === 'a1f4' || has('w a1D b c3 e7') === 'a1f6d8', [has('w a1D b c3 d6'), has('w a1D b c3 e7')]); ok('через одну шашку дважды не прыгают', has('w c1D b d2 f4 f6 d6') !== '' && new Checkers('w c1D b d2 f4 f6 d6').legal().every(m => new Set(m.prey).size === m.prey.length));
  { const c = new Checkers('w c5 b d6 f6 a1'); ok('дошла до края посреди боя и бьёт дальше дамкой', c.legal().some(m => m.path.length > 2) || has('w b6 b c7 f6') === 'b6d8g5 b6d8h4', [has('w b6 b c7 f6')]); const q = new Checkers('w b6 b c7 f6'); q.make(q.legal()[0]); ok('стала дамкой, а побитые сняты', q.board.filter(Boolean).join() === String(DAME) && q.end === 'beat'); }
  const game = (moves: string, ivan: 0 | 2 = 0) => { const m = new CheckersMatch('a', ivan); let n = 0; for (const w of moves.split(' ')) if (m.play(mover(m), w, 10 + n)) n++; return { m, n }; }, g = game('c3d4 d6c5 b2c3 f6g5 c3b4 g5h4 b4d6'); ok('бой записан, и съеденное посчитано', g.n === 7 && tale(g.m.moves.join(' ')).loot.join() === '1,0' && tale(g.m.moves.join(' ')).notes.at(-1) === 'b4:d6', [g.n, tale(g.m.moves.join(' '))?.notes]); ok('не бить нельзя', !g.m.play('b', 'h8g7', 20) && !g.m.play('b', 'e7d6', 20) && !g.m.play('b', 'c7e5', 20) && g.m.play('b', 'c7e5c3', 20));
  { const m = new CheckersMatch('a'); let s = seeded('шашки')(); const rnd = seeded('шашки' + s); let n = 0; while (m.phase !== 'over' && n++ < 400) { const l = setup(m.moves.join(' ')).legal(); s = rnd(); m.play(mover(m), stepWord(l[Math.floor(s * l.length)]), n); } ok('партия наугад когда-нибудь кончается', m.phase === 'over' && ['beat', 'stuck', 'three', 'quiet'].includes(m.end) && (!m.winner) === ['three', 'quiet'].includes(m.end), [m.end, m.winner, m.moves.length]); const kept = JSON.parse(JSON.stringify(m)); ok('партию можно сохранить и прочитать', kept.game === 'checkers' && !('c' in kept) && revive(kept).end === m.end && settle(revive(kept), m.winner || 'a').score === (m.winner ? 1 : 0)); }
  { const c = new Checkers('w a1D b h2D'); let n = 0; const go = (w: string) => { if (c.play(w)) n++; }; for (let i = 0; i < 9 && !c.end; i++) { go('a1b2'); go('h2g1'); go('b2a1'); go('g1h2'); } ok('положение в третий раз: ничья', c.end === 'three' && n === 8, [c.end, n]); const q = new Checkers('w a1D c1D e1D b h2D'); q.quiet = 29; q.play('e1d2'); ok('пятнадцать ходов одними дамками: ничья', q.end === 'quiet', q.end); ok('ходить нечем: поражение', new Checkers('w a3 b b4 c5', 0).end === 'stuck' || new Checkers('w h2 b g3 f4', 0).end === 'stuck'); }
  const quit = game('c3d4 d6c5', 2).m; quit.stop('resign', 'a', 50); ok('за сдачу в самом начале монет нет', settle(quit, 'a').score === 1 && settle(quit, 'a').gold === 0); quit.end = 'beat'; ok('награда за победу над Иваном', settle(quit, 'a').gold === 35 && settle({ ...quit, ivan: 0 } as never, 'a').gold === 50);
  for (const level of [1, 2, 3] as const) { let bad = 0; const rnd = seeded('шашки' + level); for (let k = 0; k < 4; k++) { const m = new CheckersMatch('a'); while (m.phase !== 'over' && m.moves.length < 160) { const l = setup(m.moves.join(' ')).legal(), w = (m.moves.length + k) % 2 ? thinkCheckers(m.moves.join(' '), level, 8, rnd) : stepWord(l[Math.floor(rnd() * l.length)]); if (!m.play(mover(m), w, 1)) { bad++; break; } } } ok(`Иван играет в шашки по правилам (${level})`, !bad, bad); }
}
{ // крестики-нолики: ряды, ничья, награда, ход Ивана
  const game = (size: Grid, moves: string, ivan: 0 | 2 = 0) => { const m = new XoMatch(size, 'a', ivan); let n = 0; for (const w of moves.split(' ')) if (m.play(mover(m), w, 10 + n)) n++; return { m, n }; };
  ok('крестики-нолики: рядов столько, сколько должно быть', rows('s').length === 8 && rows('l').length === 192); ok('каждый ряд это победа', (['s', 'l'] as const).every(g => rows(g).every(r => { const a = new Uint8Array(GRIDS[g].w ** 2); for (const i of r) a[i] = 2; return r.every(i => streak(a, g, i).join() === r.slice().sort((p, q) => p - q).join()); })));
  const w = game('s', '4 0 8 1 6 7 2'); ok('три в ряд наискосок', w.m.end === 'line' && w.m.winner === 'a' && w.m.t1 === 16 && streak(cells(w.m.moves, 's'), 's', 2).join() === '2,4,6', w.m); ok('после победы ходов нет', !w.m.play('b', '3', 20)); ok('награда за три в ряд', JSON.stringify([outcomeXo(w.m, 'a'), outcomeXo(w.m, 'b')]) === '[{"game":"xo","score":1,"gold":10},{"game":"xo","score":-1,"gold":0}]');
  const d = game('s', '0 1 2 4 3 5 7 6 8'); ok('ничья, когда клетки кончились', d.m.end === 'full' && !d.m.winner && d.n === 9, d.m); ok('занятая клетка, край и чушь не ход', game('s', '4 4 9 -1 04 x 1.5 5').n === 2); ok('большое поле: четырёх мало, пяти хватает', game('l', '0 10 1 11 2 12 3').m.phase === 'play' && game('l', '0 10 1 11 2 12 3 13 4').m.end === 'line'); ok('шесть подряд тоже победа', streak(cells(game('l', '0 90 1 91 2 92 4 93 5 80 3').m.moves, 'l'), 'l', 3).length === 6);
  ok('через край поля ряд не считается', game('l', '7 50 8 51 9 53 10 54 11').m.phase === 'play'); const q = new XoMatch('l', 'a'); { const order: number[] = []; for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) order.push(y * 10 + x); const odd = order.filter(i => (Math.floor(i / 10) * 2 + i % 10) % 4 < 2), even = order.filter(i => !odd.includes(i)); while (q.phase !== 'over') q.play(mover(q), String((q.moves.length % 2 ? even : odd).shift()), 1); } ok('на большом поле ничья, как только ряд уже никому не собрать', q.end === 'dead' && !q.winner && q.moves.length < 100, [q.end, q.moves.length]);
  const b = game('l', '44 45 54', 2).m; ok('вернуть ход', b.back('a') && b.moves.join() === '44,45' && b.back('a') && b.phase === 'new' && b.play('a', '44', 1)); const quit = game('l', '44 45 54', 2).m; quit.stop('resign', 'a', 50); ok('за сдачу в самом начале монет нет', outcomeXo(quit, 'a').score === 1 && outcomeXo(quit, 'a').gold === 0);
  const kept = JSON.parse(JSON.stringify(w.m)); ok('партию можно сохранить и прочитать', !('a' in kept) && Object.assign(new XoMatch(kept.size, kept.white), kept).end === 'line' && kept.game === 'xo');
  for (const size of ['s', 'l'] as const) for (const level of [1, 2, 3] as const) { let bad = 0; const rnd = seeded('xo' + size + level); for (let k = 0; k < (size === 's' ? 40 : 6); k++) { const m = new XoMatch(size, 'a'); while (m.phase !== 'over') { const free = [...cells(m.moves, size).keys()].filter(i => !cells(m.moves, size)[i]), w = (m.moves.length + k) % 2 ? thinkXo(m.moves.join(' '), size, level, 20, rnd) : String(free[Math.floor(rnd() * free.length)]); if (!m.play(mover(m), w, 1)) { bad++; break; } } } ok(`Иван ходит по правилам (${size}, ${level})`, !bad, bad); }
}
{ // змейка: правила, модификаторы, откат опоздавших поворотов, рекорды
  const J = JSON.stringify, rules = (mods: Mod[] = [], more: Partial<Rules> = {}): Rules => ({ ...CLASSIC, size: 's', mods, ...more });
  /** Ползёт сама: к ближайшему плоду или сердечку, а если туда нельзя, то куда свободно. */
  const steer = (q: Snake, i: number): Turn[] => {
    const w = q.worms[i]; if (!w || w.out) return [];
    const hard = new Set([...q.stones, ...q.skins.flat(), ...q.shut, ...q.toads.map(t => t.at), ...q.fruits.filter(f => f.lock || f.mat >= 0).map(f => f.at), ...q.live.flatMap(v => v.cells.slice(0, -1))]), head = w.warp >= 0 ? w.warp : w.cells[0], goals = q.heart >= 0 ? [q.heart] : q.keys.length ? q.keys : q.fruits.map(f => f.at);
    const ways = [0, 1, 2, 3].filter(d => d !== back(w.dirs[0])).map(d => [d, q.go(head, d)]).filter(([, c]) => c >= 0 && !hard.has(c)).sort(([, a], [, b]) => Math.min(...goals.map(g => q.dist(a, g))) - Math.min(...goals.map(g => q.dist(b, g)))), d = ways[0]?.[0];
    return d === undefined || d === w.dir ? [] : [[q.n + 1, q.play === 'one' ? (d % 2 === 0) === (q.helm === 'a') ? 'a' : 'b' : w.side, (q.reels(w) ? back(d) : d) as Turn[2]]];
  };
  const play = (r: Rules, seed: number, kind: 'solo' | 'two' | 'one' = 'solo', most = 500) => { const q = new Snake(r, seed, kind, 'a'), log: Turn[] = [], marks: string[] = []; while (!q.end && q.n < most) { const t = q.worms.flatMap((_, i) => steer(q, i)); log.push(...t); q.step(t); marks.push(q.mark); } return { q, log, marks }; };
  { const q = new Snake(rules(), 7); ok('змейка: начало', q.worms.length === 1 && q.worms[0].cells.length === PLOTS.s.len && q.fruits.length === 1 && !q.end && q.next === 0, q.worms[0]); q.step([[1, 'a', 3]]); ok('назад повернуть нельзя', q.worms[0].dir === 1 && q.worms[0].cells.length === 3); q.step([[2, 'a', 0]]); ok('повернула вверх', q.worms[0].dirs[0] === 0); while (!q.end) q.step(); ok('врезалась в забор', q.end === 'crash' && q.ev.some(e => e.t === 'crash' && e.why === 'edge') && q.n === 2 + 4, [q.n, q.ev]); const n = q.n; q.step(); ok('после конца ничего не меняется', q.n === n); }
  { const { q } = play(rules(), 3), w = q.worms[0]; ok('растёт на клетку за плод', q.score > 5 && q.score === q.ate && w.cells.length + w.grow === PLOTS.s.len + q.score, [q.score, w.cells.length, w.grow]); }
  { const q = new Snake(rules(['open']), 5); for (let i = 0; i < 12; i++) q.step(); ok('без забора выползла с другой стороны', !q.end && q.worms[0].cells[0] % 9 === (2 + 12) % 9, q.worms[0].cells); }
  { const q = new Snake(rules(['calm']), 5); for (let i = 0; i < 40; i++) q.step(); ok('в мирной игре у забора просто стоит', !q.end && q.worms[0].cells[0] % 9 === 8); const nose = q.worms[0].cells[0]; q.step([[41, 'a', 3]]); for (let i = 0; i < 6; i++) q.step(); ok('а от нажатия «назад» разворачивается', q.worms[0].dir === 3 && q.worms[0].cells[0] < nose - 2, q.worms[0]); q.step([[48, 'a', 1]]); ok('на ходу назад всё равно нельзя', q.worms[0].dir === 3); ok('и монет за неё нет', fee(50, 'two', rules(['calm'])) === 0 && fee(50, 'solo', rules()) === 50 && fee(500, 'two', rules()) === 200); }
  { const { q } = play(rules(['statue', 'walls'], { size: 'm' }), 11, 'solo', 900), hard = [...q.stones, ...q.skins.flat()]; ok('камни и шкурки не ложатся друг на друга', q.stones.length > 0 && new Set(hard).size === hard.length, [q.score, hard.length]); }
  { const q = new Snake(rules([], { size: 'm' }), 4, 'two'); let n = 0; while (!q.worms[1].out && n++ < 60) q.step(steer(q, 0)); const { ate } = q; ok('врезалась одна: спит, а сердечка ещё нет', q.worms[1].out && q.heart < 0 && q.due === ate + 1 && !q.end && !q.worms[0].out, [q.worms.map(w => w.out), q.heart, q.due]); while (q.ate === ate && !q.end && n++ < 200) q.step(steer(q, 0)); ok('друг съел плод, и сердечко появилось', q.ate === ate + 1 && q.heart >= 0 && q.worms[1].out, [q.ate, q.heart]); const was = q.score; while (q.worms[1].out && !q.end && n++ < 400) q.step(steer(q, 0)); ok('друг дополз до сердечка, и она проснулась', !q.worms[1].out && q.worms[1].hold > 0 && q.score >= was && q.heart < 0, [q.end, q.n]); }
  { const q = new Snake(rules([], { size: 'm' }), 4, 'one', 'b'); q.step([[1, 'a', 0]]); ok('одна на двоих: чужой стороной не рулят', q.worms[0].dir === 1); q.step([[2, 'b', 0]]); ok('а своей можно', q.worms[0].dir === 0); q.step([[3, 'b', 1], [3, 'a', 1]]); ok('вбок рулит второй', q.worms[0].dir === 1 && q.lives === 2); while (q.lives === 2) q.step(); ok('врезались: минус сердечко, а счёт остался', !q.end && q.worms[0].cells.length === 3 && q.worms[0].hold > 0); }
  { // положения, собранные руками. at - клетка поля 9 на 10, строка и столбец
    const at = (y: number, x: number) => y * 9 + x, put = (q: Snake, i: number, cells: number[], dirs: number[], more: object = {}) => Object.assign(q.worms[i], { cells, dirs, realm: cells.map(() => q.world), dir: dirs[0], ...more }), any = (q: Snake) => q as any, lone = (mods: Mod[], kind: 'solo' | 'two' | 'one' = 'solo', more: Partial<Rules> = {}) => { const q = new Snake(rules(mods, more), 5, kind); Object.assign(q, { fruits: [q.fruits[0]], stones: [], arrows: [], keys: [], gates: [], toads: [] }); Object.assign(q.fruits[0], { at: at(9, 0), mate: 0, lock: false, guard: 0, mat: -1 }); return q; };
    const ring = (y: number, x: number) => [[at(y, x), at(y, x + 1), at(y + 1, x + 1), at(y + 1, x), at(y + 1, x - 1), at(y, x - 1), at(y - 1, x - 1), at(y - 1, x)], [3, 0, 1, 1, 2, 3, 3, 3]] as const;          // голова в (y, x) повернётся вниз, а там собственный хвост
    { const go = (y: number, x: number, mods: Mod[]) => { const q = lone(mods); put(q, 0, [...ring(y, x)[0]], [...ring(y, x)[1]]); q.step([[1, 'a', 2]]); return q; }; const hole = [[4, 4], [4, 5]].map(([y, x]) => go(y, x, ['cheese'])); ok('сыр: сквозь дырку в хвосте проползла, о целый кусок ударилась', hole.filter(q => !q.end).length === 1 && hole.filter(q => q.end === 'crash').length === 1 && hole.every(q => q.hole(q.end ? q.ev[0].to! : q.worms[0].cells[0]) === !q.end), hole.map(q => q.end)); ok('а без сыра ударилась бы везде', go(4, 4, []).end === 'crash' && go(4, 5, []).end === 'crash'); }
    { let own = 0; for (let k = 0; k < 40; k++) { const { q, log } = play(rules(['cheese'], { size: 'm', food: 5 }), k * 7, 'solo', 0); void log; for (let i = 0; i < 900 && !q.end; i++) { const w = q.worms[0], d = [0, 1, 2, 3].filter(d => d !== back(w.dirs[0])).map(d => [d, q.go(w.cells[0], d)]).filter(([, c]) => c >= 0 && !(w.cells.slice(0, -1).includes(c) && !q.hole(c))).sort(([, a], [, b]) => Math.min(...q.fruits.map(f => q.dist(a, f.at))) - Math.min(...q.fruits.map(f => q.dist(b, f.at))))[0]?.[0]; q.step(d === undefined || d === w.dir ? [] : [[q.n + 1, 'a', d as 0 | 1 | 2 | 3]]); if (w.cells.indexOf(w.cells[0], 1) > 0) own++; } } ok('и в самой игре она сквозь себя проползает', own > 20, own); }
    { const lead = (tail: boolean) => { const q = lone(['arrows']); q.arrows = [[at(4, 4), 2]]; put(q, 0, tail ? [at(4, 4), at(4, 5), at(5, 5), at(5, 4), at(5, 3), at(6, 3)] : [at(4, 4), at(4, 5), at(4, 6)], tail ? [3, 0, 1, 1, 0, 0] : [3, 3, 3]); q.step(); return q; }; ok('стрелка поворачивает', lead(false).worms[0].cells[0] === at(5, 4)); ok('но не в собственный хвост', !lead(true).end && lead(true).worms[0].cells[0] === at(4, 3), lead(true).ev); const q = lone(['arrows']); q.arrows = [[at(4, 4), 0]]; q.stones = [at(3, 4)]; put(q, 0, [at(4, 4), at(4, 5), at(4, 6)], [3, 3, 3]); q.step(); ok('и не в камень', !q.end); }
    { const clash = (extra: number) => { const q = lone([], 'two', { size: 'm' }), row = 7 * 15; put(q, 0, Array.from({ length: 6 + extra }, (_, i) => row + 7 - i), Array(6 + extra).fill(1)); put(q, 1, Array.from({ length: 6 }, (_, i) => row + 8 + i), Array(6).fill(3)); for (let i = 0; i < 9 && !q.worms.some(w => w.out); i++) q.step(); return q; }; const q = clash(2); ok('столкнулись лбами: засыпает только та, что короче', !q.end && !q.worms[0].out && q.worms[1].out && q.ev.filter(e => e.t === 'crash').length === 1, [q.end, q.ev]); const p = clash(0); ok('а если одинаковые, то одна из них', !p.end && p.worms.filter(w => w.out).length === 1); }
    { const q = lone(['walls']); put(q, 0, [at(4, 2), at(4, 1), at(4, 0)], [1, 1, 1]); q.stones = [at(4, 4)]; q.fresh = [[at(4, 4), 5]]; q.step(); q.step(); ok('камень, который ещё падает, не бьёт', !q.end && q.worms[0].cells[0] === at(4, 4)); const p = lone(['walls']); put(p, 0, [at(4, 2), at(4, 1), at(4, 0)], [1, 1, 1]); p.stones = [at(4, 4)]; p.step(); p.step(); ok('а упавший бьёт', p.end === 'crash'); }
    { let pits = 0, laid = 0; for (const size of ['s', 'm', 'l'] as const) for (let k = 0; k < 12; k++) { const q = new Snake(rules(['walls'], { size }), k); for (let i = 0; i < 60; i++) any(q).stone(); laid += q.stones.length; const hard = new Set(q.stones); for (let c = 0; c < q.size; c++) if (!hard.has(c) && [0, 1, 2, 3].filter(d => { const z = q.go(c, d); return z >= 0 && !hard.has(z); }).length < 2) pits++; } ok('камни не делают тупиков', !pits && laid > 500, [pits, laid]); }
    { const q = lone(['mirror'], 'two', { size: 'm' }), mid = q.size >> 1; put(q, 0, [mid - 3, mid - 4, mid - 5], [1, 1, 1]); put(q, 1, [10, 11, 12], [3, 3, 3]); q.step(); q.step(); ok('сквозь чужое отражение ползти можно', !q.worms[0].out); q.step(); ok('а своё встречает в середине поля', q.worms[0].out && q.ev.some(e => e.t === 'crash' && e.why === 'mirror'), q.ev); let there = 0; for (let k = 0; k < 400; k++) if (any(q).pick(() => true) === mid) there++; ok('поэтому там ничего не лежит', !there); }
    { const q = lone(['shield']); Object.assign(q.fruits[0], { at: at(0, 4), guard: 0b1010 }); q.stones = [at(1, 4)]; q.step(); ok('к плоду не подойти: плетень падает', q.fruits[0].guard === 0); Object.assign(q.fruits[0], { guard: 0b1000 }); q.step(); ok('а пока можно, стоит', q.fruits[0].guard === 0b1000); }
    { const push = (behind: (q: Snake) => void) => { const q = lone(['boxes']); Object.assign(q.fruits[0], { at: at(4, 4), mat: at(4, 7) }); behind(q); put(q, 0, [at(4, 3), at(4, 2), at(4, 1)], [1, 1, 1]); q.step(); return q; }; const q = push(q => { q.fruits.push({ ...q.fruits[0], id: 99, at: at(4, 5), mat: -1 }); }); ok('плод за ящиком отскакивает в сторону', !q.end && q.fruits.some(f => f.id === 99 && f.at !== at(4, 5)) && q.fruits.some(f => f.at === at(4, 5) && f.mat >= 0), [q.end, q.fruits]); const g = push(q => { q.gates = [{ cells: [at(3, 5), at(4, 5), at(5, 5)], shift: 0 }]; }); ok('в открытую калитку ящик проходит', !g.end && g.fruits[0].at === at(4, 5)); const s = push(q => { q.stones = [at(4, 5)]; }); ok('в камень упёрся: можно ещё свернуть', !s.end && s.worms[0].cells[0] === at(4, 3) && s.ev.some(e => e.t === 'stop')); const side = s.copy(); side.step([[2, 'a', 0]]); ok('свернула и ползёт дальше', !side.end && side.worms[0].cells[0] === at(3, 3)); let n = 1; while (!s.end && n < 30) { s.step(); n++; } ok('а через секунду всё-таки удар', s.end === 'crash' && s.ev.some(e => e.why === 'crate') && n * s.pace >= 950 && n * s.pace <= 1200, [n, s.end]); const m = lone(['boxes', 'calm']); Object.assign(m.fruits[0], { at: at(4, 4), mat: at(4, 7) }); m.stones = [at(4, 5)]; put(m, 0, [at(4, 3), at(4, 2), at(4, 1)], [1, 1, 1]); m.step(); ok('в мирной игре такой ящик переезжает: иначе в углу можно застрять навсегда', !m.end && !m.fruits.some(f => f.at === at(4, 4)) && m.fruits.length === 1, m.fruits); }
    { const q = lone(['worlds'], 'two', { size: 'm' }); put(q, 0, [100, 99, 98, 97], [1, 1, 1, 1]); put(q, 1, [71, 86, 101, 116, 131, 146], [0, 0, 0, 0, 0, 0], { realm: [1, 1, 1, 1, 1, 1] }); q.world = 0; any(q).shift = q.n; any(q).by = 'b'; q.world = 1; q.step(); ok('друг только что сменил мир: хвост ещё мягкий', !q.worms[0].out, q.ev); const p = lone(['worlds'], 'two', { size: 'm' }); put(p, 0, [100, 99, 98, 97], [1, 1, 1, 1]); put(p, 1, [56, 71, 86, 101, 116, 131, 146], [0, 0, 0, 0, 0, 0, 0], { realm: [0, 0, 0, 0, 0, 0, 0] }); p.step(); ok('а потом твёрдый', p.worms[0].out, p.ev); }
    { const jump = (warp: boolean) => { const q = lone(['mirror']), p = at(4, 3); put(q, 0, [p, at(3, 3), at(2, 3), at(2, 4), at(2, 5), at(3, 5), at(4, 5), at(5, 5), at(6, 5)], [2, 2, 3, 3, 0, 0, 0, 0, 0], warp ? { leap: 0 } : {}); q.n = 0; q.step(); return q; }; ok('только что вынырнула: своё отражение ещё не бьёт', !jump(true).end && jump(false).end === 'crash', [jump(true).ev, jump(false).ev]); }
    { const q = lone(['portal', 'mirror']), body = [at(6, 6), at(6, 5), at(6, 4)]; put(q, 0, body, [1, 1, 1], { warp: q.flip(body[1]) }); q.step(); ok('вынырнула прямо на своём отражении: ещё не бьёт', !q.end && q.worms[0].cells[0] === q.flip(at(6, 5)), [q.end, q.ev]); }
    { const q = lone([], 'two', { size: 'm' }), row = 7 * 15; put(q, 0, [row + 7, row + 6, row + 5, row + 4], [1, 1, 1, 1]); put(q, 1, [14, 13, 12, row + 8, row + 23, row + 38, row + 53], [1, 1, 1, 0, 0, 0, 0]); q.step(); ok('врезались разом, одна в друга, другая в забор: первая ползёт дальше', !q.end && !q.worms[0].out && q.worms[1].out && q.worms[0].cells[0] === row + 8 && q.ev.filter(e => e.t === 'crash').length === 1, [q.end, q.ev]); }
    { const q = lone([], 'two', { size: 'm' }), due: number[] = []; for (let k = 0; k < 3; k++) { any(q).fall(q.worms[1]); due.push(q.due - q.ate); Object.assign(q.worms[1], { out: false, cells: [16, 17, 18], dirs: [3, 3, 3], realm: [0, 0, 0] }); } ok('будить с каждым разом труднее', due.join() === '1,2,3', due); }
    { const q = lone(['statue'], 'solo', { size: 'm' }); let most = 0, piles = 0; for (let k = 0; k < 12; k++) { const y = 1 + k % 15, cells = Array.from({ length: 13 }, (_, i) => y * 15 + 1 + i); put(q, 0, cells, Array(13).fill(3)); any(q).shedding(q.worms[0]); most = Math.max(most, q.skins.flat().length); piles = Math.max(piles, q.skins.length); } ok('шкурки копятся, но твёрдого не больше четверти поля', piles > 3 && most <= q.size / 4 && most > q.size / 8, [piles, most, q.size]); }
    { const wall = (x: number) => Array.from({ length: 10 }, (_, y) => at(y, x)).filter(c => c !== at(5, x)), q = lone(['key', 'statue']); put(q, 0, [at(2, 2), at(2, 1), at(2, 0)], [1, 1, 1]); q.skins = [wall(5)]; Object.assign(q.fruits[0], { at: at(5, 5), lock: true }); q.keys = [at(2, 7)]; q.ev = [{ t: 'shed', at: 0 }]; any(q).unbar(); ok('ключ за запертым плодом: замок открывается сам', !q.fruits[0].lock && !q.keys.length && q.ev.some(e => e.t === 'key')); const p = lone(['key', 'statue']); put(p, 0, [at(2, 2), at(2, 1), at(2, 0)], [1, 1, 1]); p.skins = [wall(5)]; Object.assign(p.fruits[0], { at: at(5, 5), lock: true }); p.keys = [at(7, 1)]; any(p).unbar(); ok('а если ключ рядом, замок держится', p.fruits[0].lock && p.keys.length === 1); }
    { const q = lone(['calm', 'boxes', 'shield']); put(q, 0, [at(4, 8), at(4, 7), at(4, 6)], [1, 1, 1]); Object.assign(q.fruits[0], { at: at(7, 3), mat: at(7, 6) }); q.fruits.push({ ...q.fruits[0], id: 77, at: at(2, 2), mat: -1, guard: 7 }); let n = 0; while (q.fruits.some(f => f.id !== 77 && f.mat === at(7, 6)) && n++ < 900) q.step(); ok('долго ничего не ели: ящик новый, плетень упал', q.time >= 45000 && q.time < 46000 && q.fruits.find(f => f.id === 77)?.guard === 0, [q.time, n]); }
    { const q = lone(['twin']); put(q, 0, [at(4, 4), at(4, 3), at(4, 2)], [1, 1, 0], { flip: true }); q.step(); ok('перевёртыш смотрит туда, откуда ушёл хвост', q.worms[0].cells[0] === at(4, 2) && q.worms[0].dir === 2, q.worms[0]); const p = lone(['twin']); put(p, 0, [at(4, 4), at(4, 3), at(4, 2)], [1, 1, 0], { flip: true }); p.stones = [at(5, 2)]; p.step(); ok('а если там камень, туда, где свободнее', p.worms[0].dir === 0 || p.worms[0].dir === 3, p.worms[0].dir); }
    { const q = lone(['poison', 'open'], 'solo', { size: 'm' }); q.shrooms = [101]; put(q, 0, [100, 99, 98], [1, 1, 1]); q.step(); const w = q.worms[0], early = !q.reels(w) && w.dizzy > 0; let n = 0; while (!q.reels(w) && n < 9) { q.step(); n++; } ok('после мухомора есть миг, чтобы это заметить', early && n * q.pace >= 280 && n * q.pace < 500, [n]); q.step([[q.n + 1, 'a', 0]]); ok('а потом рулит наоборот', w.dirs[0] === 2, w.dirs); q.shrooms = [q.go(w.cells[0], 2)]; q.step(); ok('второй мухомор: по-прежнему наоборот', q.reels(w) && w.dizzy * q.pace > 4800, w.dizzy); }
    { const gold = (more: Partial<Rules>, mods: Mod[] = ['gold'], ate = 5) => { const q = lone(mods, 'solo', more); q.ate = ate; put(q, 0, [q.fruits[0].at + 1, q.fruits[0].at + 2, q.fruits[0].at + 3], [3, 3, 3]); q.step(); return q; }; const q = gold({ size: 'm' }), far = gold({ size: 'l', pace: 1 }), fast = gold({ size: 'm' }, ['gold', 'rush'], 41); ok('золотое яблоко лежит шесть секунд, и до него всегда можно доползти', [q, far, fast].every(q => q.gold >= 0 && q.span * q.pace > 5800 && q.span >= 2 * q.dist(q.gold, q.worms[0].cells[0]) + 9 && q.till === q.n + q.span), [q, far, fast].map(q => [q.gold, q.span, q.pace])); ok('быстрее, чем за 70 мс, клетку не проползти', gold({ pace: 3 }, ['gold', 'rush'], 41).pace === 70); }
    { const q = lone(['boxes'], 'solo', { size: 'm' }); Object.assign(q.fruits[0], { at: 100, mat: 105 }); q.fruits.push({ ...q.fruits[0], id: 88, at: 160, mat: 101 }); put(q, 0, [99, 98, 97], [1, 1, 1]); q.step(); const [a, b] = [q.fruits.find(f => f.id !== 88)!, q.fruits.find(f => f.id === 88)!]; ok('ящик открывается и на коврике соседнего, а тому достаётся другой', a.at === 101 && a.mat < 0 && b.mat === 105 && q.ev.some(e => e.t === 'crate'), [a, b]); }
    { const q = lone(['worlds'], 'two', { size: 'm' }); any(q).shift = 10; any(q).by = 'a'; q.n = 10; let a = 0, b = 0; while (q.melting('a', 10 + a)) a++; while (q.melting('b', 10 + b)) b++; ok('после смены мира другу времени больше', a * q.pace >= 450 && b * q.pace >= 600 && b > a && !lone([]).melting('a'), [a, b]); }
    { const tight = (mods: Mod[]) => { let laid = 0, locked = 0; for (let k = 0; k < 25; k++) { const q = new Snake(rules(mods, { food: 3 }), k); for (let i = 0; i < 12; i++) any(q).stone(); q.fruits = []; any(q).refill(); laid += q.fruits.length; locked += q.fruits.filter(f => f.lock).length; } return locked / laid; }; ok('на тесном поле замки тоже помещаются', tight(['key', 'walls', 'gates']) > .85, tight(['key', 'walls', 'gates'])); ok('сколько плодов поместится', fits(rules(['boxes'], { food: 5 })) === 3 && fits(rules([], { food: 5 })) === 5 && fits(rules(['boxes'], { size: 'm', food: 5 })) === 5 && fits(rules(['key'], { food: 1 })) === 1); }
    { const kinds = (mods: Mod[]) => { const q = new Snake(rules(mods, { size: 'l', food: 5 }), 3), out = new Set<string>(); for (let k = 0; k < 30; k++) { q.fruits = []; any(q).refill(); for (const f of q.fruits) out.add(f.lock ? 'замок' : f.mat >= 0 ? 'ящик' : f.guard ? 'плетень' : 'простой'); } return [...out].sort().join(); }; ok('замки, ящики и плетни уживаются вместе', kinds(['key', 'boxes', 'shield']) === 'замок,плетень,ящик' && kinds(['key', 'shield']) === 'замок,плетень' && kinds(['key']) === 'замок', [kinds(['key', 'boxes', 'shield']), kinds(['key', 'shield']), kinds(['key'])]); }
    { const q = lone(['calm', 'statue']); put(q, 0, [at(2, 0), at(2, 1), at(3, 1)], [3, 0, 0]); q.skins = [[at(1, 0), at(3, 0), at(2, 2), at(3, 2), at(4, 0), at(4, 1)]]; for (let i = 0; i < 40; i++) q.step(i % 2 ? [] : [[q.n + 1, 'a', back(q.worms[0].dirs[0]) as 0 | 1 | 2 | 3]]); ok('мирная змейка, запертая с обоих концов, выбирается', q.worms[0].cells.some(c => ![at(2, 0), at(2, 1), at(3, 1)].includes(c)), [q.worms[0].cells, q.skins]); }
    for (const [name, mods, more] of [['норки', ['portal', 'key'], { size: 'm', food: 1 }], ['норки на маленьком', ['portal', 'key'], { food: 3 }], ['норки и плетень', ['portal', 'shield'], { size: 'm', food: 3 }], ['перевёртыш', ['twin', 'key'], { size: 'm', food: 3 }]] as [string, Mod[], Partial<Rules>][]) { let jumps = 0, near = 0, odd = 0; for (let k = 0; k < 24; k++) { const q = new Snake(rules(mods, more), k * 5); for (let i = 0; i < 400 && !q.end; i++) { const was = new Set(q.fruits.map(f => f.id)); q.step(steer(q, 0)); const w = q.worms[0], nose = w.warp >= 0 ? w.warp : w.flip ? w.cells[w.cells.length - 1] : -1; if (nose < 0 || q.end) continue; jumps++; near += q.fruits.filter(f => !was.has(f.id) && (f.lock || f.guard) && q.dist(f.at, nose) < 4).length; odd += q.fruits.filter(f => f.lock && f.mate && !q.fruits.find(p => p.id === f.mate)?.lock).length; } } ok(`там, где голова окажется через шаг, замок или плетень не вырастет (${name})`, jumps > 60 && !near && odd <= jumps / 50, [jumps, near, odd]); }
    { const q = lone(['arrows', 'boxes']); q.arrows = [[at(4, 4), 1]]; Object.assign(q.fruits[0], { at: at(4, 5), mat: at(7, 5) }); q.stones = [at(4, 6)]; put(q, 0, [at(4, 4), at(4, 3), at(4, 2)], [1, 1, 1]); q.step([[1, 'a', 0]]); const stuck = q.worms[0].cells[0] === at(4, 4) && !q.end; q.step(); ok('стрелка уткнула голову в ящик: свернуть всё равно можно', stuck && !q.end && q.worms[0].cells[0] === at(3, 4), [q.end, q.worms[0].cells, q.ev]); }
    for (const kind of ['solo', 'one'] as const) { const q = lone(['boxes'], kind); Object.assign(q.fruits[0], { at: at(4, 4), mat: at(7, 7) }); q.stones = [at(3, 4)]; put(q, 0, [at(5, 4), at(5, 3), at(5, 2)], [1, 1, 1]); q.step([[1, 'a', 0]]); const stuck = q.worms[0].cells[0] === at(5, 4) && !q.end; q.step([[2, kind === 'one' ? 'b' : 'a', 1]]); ok(`свернула и упёрлась: нажать прямо помогает (${kind})`, stuck && !q.end && q.worms[0].cells[0] === at(5, 5), [q.worms[0].cells, q.ev]); }
    for (const kind of ['solo', 'one'] as const) { const q = lone(['calm'], kind); put(q, 0, [at(0, 4), at(0, 3), at(0, 2)], [1, 1, 1]); q.step([[1, 'a', 0]]); const stuck = q.worms[0].cells[0] === at(0, 4); q.step([[2, kind === 'one' ? 'b' : 'a', 1]]); ok(`мирная: упёрлась в забор и поползла дальше прямо (${kind})`, stuck && q.worms[0].cells[0] === at(0, 5), [q.worms[0].cells, q.ev]); }
    { let near = 0, all = 0; for (let k = 0; k < 120; k++) { const q = new Snake(rules(['key', 'rush'], { size: 'm', pace: 3, food: 3 }), k); q.ate = 45; q.fruits = []; any(q).refill(); for (const f of q.fruits) if (f.lock) { all++; if (q.dist(f.at, q.worms[0].cells[0]) * q.pace < 500) near++; } } ok('на полном разгоне замок вырастает в полусекунде пути, а не перед самым носом', all > 200 && !near, [all, near]); }
    { let bad = 0, all = 0; for (let k = 0; k < 600; k++) { const q = new Snake(rules(['mirror', 'arrows'], { size: 'm' }), k); for (const [c, d] of q.arrows) { const to = q.go(c, d); all++; if (q.flip(to) === to) bad++; } } ok('стрелка не ведёт в середину, где своё отражение не обойти', all > 1000 && !bad, [all, bad]); }
    for (const pace of [1, 2, 3] as const) { const pass = (who: 0 | 1, hold: number, i: number) => { const q = new Snake(rules(['worlds', 'twin'], { size: 'm', pace }), 9, 'two'), still = q.worms[1 - who], goes = q.worms[who], ys = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3], y = ys[i]; q.fruits.forEach((f, i) => Object.assign(f, { at: 240 + i, from: 240 + i })); Object.assign(still, { cells: ys.map(y => y * 15 + 7), dirs: ys.map(() => 2), realm: ys.map((_, i) => i < 5 ? 0 : 1), dir: 2, hold }); Object.assign(goes, { cells: [y * 15 + 6, y * 15 + 5, y * 15 + 4], dirs: [1, 1, 1], realm: [0, 0, 0], dir: 1 }); q.step(); return !goes.out; }; const ghost = [0, 1].flatMap(who => [3, 2, 1].map(hold => pass(who as 0 | 1, hold, 5))), solid = [0, 1].map(who => pass(who as 0 | 1, 1, 4)); ok(`два мира: сквозь прозрачный хвост проползают оба, а о настоящий ударится каждый (${pace})`, ghost.every(Boolean) && !solid.some(Boolean), [ghost, solid]); }
    { const q = lone(['statue', 'pals'], 'two', { size: 'm' }), row = 7 * 15; put(q, 1, Array.from({ length: 9 }, (_, i) => (3 + i) * 15 + 6), Array(9).fill(0), { shed: true }); put(q, 0, [row + 5, row + 4, row + 3, row + 2], [1, 1, 1, 1]); q.step(); const skin = q.skins.flat(), soft = skin.includes(row + 6) && q.falling(row + 6); ok('хвост друга окаменел прямо перед носом: сквозь него ещё проползёшь', soft && !q.worms[0].out && q.worms[0].cells[0] === row + 6, [skin, q.ev]); let n = 1; while (q.falling(row + 6) && n < 20) { q.step(n === 2 ? [[q.n + 1, 'a', 0]] : []); n++; } ok('а потом шкурка твёрдая', n * q.pace >= 700 && n * q.pace < 900 && any(q).hit({ ...q.worms[0], side: 'a' }, row + 6, new Map()) === 'stone', [n, q.skins]); }
    { const q = lone(['mouse']); put(q, 0, [at(4, 3), at(4, 2), at(4, 1)], [1, 1, 1]); q.mouse = { at: at(4, 4), from: at(4, 4), since: 0, rest: 0 }; q.step(); ok('мышка тоже растит змейку', q.score === 1 && !q.ate && q.worms[0].grow === 1, [q.score, q.worms[0].grow]); }
    for (const pace of [1, 2, 3] as const) { const q = lone(['twin'], 'solo', { size: 'm', pace }); put(q, 0, [100, 99, 98], [1, 1, 1], { flip: true }); let n = 0; do { q.step(); n++; } while (q.worms[0].cells[0] === 98 && n < 20); ok(`перевернулась и постояла, чтобы глаза нашли голову (${pace})`, (n - 1) * q.pace >= 400 && (n - 1) * q.pace < 640, [n, q.pace]); }
  }
  // один и тот же журнал всегда даёт одну и ту же игру, даже если повороты пришли с опозданием
  const rnd = seeded('змейка'), sets: Mod[][] = [...MODS.map(m => [m]), ...Array.from({ length: 25 }, () => MODS.filter(() => rnd() < .25))]; let same = 0, back2 = 0, copy = 0, steps = 0, worst = '';
  for (const [i, mods] of sets.entries()) {
    const r = cleanRules({ size: (['s', 'm', 'l'] as const)[i % 3], pace: i % 3 + 1, food: [1, 3, 5][i % 3], mods }), kind = (['two', 'one', 'solo'] as const)[i % 3], { q, log, marks } = play(r, i * 97, kind, 260); steps += q.n;
    const again = new Snake(r, i * 97, kind, 'a'); for (let n = 1; n <= q.n; n++) again.step(log.filter(t => t[0] === n)); if (again.mark === q.mark && J(again.worms) === J(q.worms) && J(again.fruits) === J(q.fruits)) same++; else worst ||= r.mods.join();
    const half = new Snake(r, i * 97, kind, 'a'); let twin = half; for (let n = 1; n <= q.n; n++) { if (n === 60) twin = half.copy(); const t = log.filter(t => t[0] === n); half.step(t); if (twin !== half) twin.step(t); } if (J(twin.worms) === J(q.worms) && twin.mark === q.mark) copy++;
    const race = new Race(() => new Snake(r, i * 97, kind, 'a')), late = log.map(t => ({ t, at: t[0] + (t[1] === 'b' || kind === 'solo' ? Math.floor(rnd() * 9) : 0) })).sort((a, b) => a.at - b.at); let ms = 0;
    for (let n = 1; n <= q.n + 10; n++) { for (; late.length && late[0].at <= n;) race.add(late.shift()!.t); race.to(ms); if (race.now.end && !late.length) break; ms = race.now.next; } race.to(q.time); if (race.now.n === q.n && race.now.mark === q.mark && marks.slice(-40).every((m, k, a) => race.mark(q.n - a.length + 1 + k) === m)) back2++; else worst ||= 'откат ' + r.mods.join();
  }
  ok(`один журнал, одна игра (${steps} шагов)`, same === sets.length, [same, worst]); ok('копия живёт так же', copy === sets.length, copy); ok('опоздавшие повороты пересчитаны верно', back2 === sets.length, [back2, worst]);
  { const r = rules([], { size: 'm' }), make2 = () => new Snake(r, 9, 'two', 'a'), a = new Race(make2), b = new Race(make2, readAll('2a0 5b0 чушь 0a1 7a9')); ok('журнал словами', b.text === '2a0 5b0' && J(read('12b3')) === '[12,"b",3]' && read('12c3') === null && read(5) === null); a.to(2000); a.add([5, 'b', 0]); a.add([2, 'a', 1]); a.shift([2, 'a', 1], 0); a.add([2, 'a', 0]); b.to(2000); ok('сервер передвинул поворот', a.now.mark === b.now.mark && !a.add([5, 'b', 2])); a.adopt(readAll('2a0 6b0')); const c = new Race(make2, readAll('2a0 6b0')); c.to(2000); ok('журнал сервера главнее', a.now.mark === c.now.mark && a.text === c.text); a.to(700); c.to(3000); const d = new Race(make2, readAll('2a0 6b0')); d.to(700); ok('назад к паузе', a.now.n === d.now.n && a.now.mark === d.now.mark, [a.now.n, d.now.n]); }
  { const r = rules([], { size: 'l' }), make3 = () => new Snake(r, 9, 'two', 'a'), first = readAll('3b0 5b1 7b2'), a = new Race(make3, first); let at = 0; a.onStep = s => { if (!at && s.ev.some(e => e.t === 'crash' && e.side === 'a')) { at = s.n; a.add([at, 'a', 2]); } }; a.to(6000); const b = new Race(make3, [...first, [at, 'a', 2]]); b.to(6000); const same = [...Array(12).keys()].filter(k => a.mark(at + k) !== b.mark(at + k)); ok('повернули в последний миг, а шагов за раз прошло несколько: всё сходится', at > 0 && b.now.n > at + 4 && a.now.n === b.now.n && a.now.mark === b.now.mark && !same.length, [at, a.now.n, b.now.n, same]); }
  { // сервер ведёт ту же игру, но только до шага, который подтвердили обе страницы
    const r = rules(['open'], { size: 'm' }), q = new Crawl(r, 'a', 5); ok('до старта поворотов нет', q.turn('a', 3, 0, 9) === 0 && q.phase === 'new'); q.start(10); ok('отсчёт три секунды', q.t0 === 13 && q.e === 1 && q.going && !q.tick(12.9) && q.race.now.n === 0); ok('поворот наперёд', q.turn('a', 3, 0, 12) === 3 && q.turn('a', 3, 1, 12) === 4 && q.turn('b', 3, 2, 12) === 3); ok('повторили запрос: ответ тот же, а запись одна', q.turn('a', 3, 0, 12) === 3 && q.turn('a', 3, 1, 12) === 4 && q.race.text === '3a0 3b2 4a1', q.race.text); ok('слишком наперёд нельзя', q.turn('a', 900, 0, 12) === 0);
    q.hear('a', 9, 15); q.tick(15); ok('пока второй молчит, вслепую не ползут', q.race.now.n === 0 && q.mute(15) === '' && q.mute(15.7) === 'b', q.mute(15.7)); q.hear('b', 6, 15); ok('дошла до шага, который подтвердили оба', q.race.now.n === 6); q.hear('a', 500, 15); q.hear('b', 500, 15); q.hear('b', 'чушь', 15); ok('но не быстрее часов', q.race.now.n === 16, q.race.now.n); ok('поворот из прошлого достался ближайшему шагу', q.turn('b', 2, 3, 15) === 17);
    ok('пауза стоит на подтверждённом шаге', q.pause(16, 'Аня') && q.stop === q.race.now.time && !q.going && !q.pause(17, 'Боря') && q.why === 'Аня' && q.turn('a', 40, 0, 17) === 0, q.stop); const at = q.race.now.n, twin = Crawl.load(JSON.parse(J(q)), 50); ok('перезапуск сервера: та же игра на паузе', twin.stop === q.stop && twin.race.now.n === at && twin.race.now.mark === q.race.now.mark && twin.why === 'Аня', [twin.stop, twin.race.now.n, at]); ok('продолжили с того же места', twin.resume(60) && twin.e === q.e + 1 && Math.abs(twin.t0 - 63 + twin.race.now.time / 1000) < 1e-9 && twin.stop === undefined && !twin.tick(61) && twin.race.now.n === at);
    twin.hear('a', at + 5, 64); twin.hear('b', at + 5, 64); const third = Crawl.load(JSON.parse(J(twin)), 64); ok('сервер упал посреди игры: тоже пауза, и ни шага дальше', third.stop === twin.race.now.time && third.phase === 'play' && third.race.now.n === at + 5, [third.stop, third.race.now.n]); twin.halt(65, 'left'); ok('друг ушёл: счёт записан', twin.phase === 'over' && twin.why === 'left' && twin.score === twin.race.now.score && Math.abs(twin.t1 - twin.t0 - twin.race.now.time / 1000) < 1e-9);
    const old = JSON.parse(J(third)); ok('пауза из-за связи и после перезапуска названа так же', Crawl.load(JSON.parse(J(Object.assign(Crawl.load(old, 64), { cut: true }))), 65).cut === true); { const c = new Crawl(r, 'a', 5); c.start(0); c.hear('a', 9, 5); c.hear('b', 9, 5); c.pause(5, 'Петя', false, true); const l = Crawl.load(JSON.parse(J(c)), 6); ok('ушёл в другое окно: и это помним', c.away && l.away && !l.cut && l.why === 'Петя'); const live = pulse({ round: 2, e: l.e, phase: l.phase, stop: l.stop }); l.resume(7); ok('по слову видно, что игра снова пошла', live !== pulse({ round: 2, e: l.e, phase: l.phase, stop: l.stop })); l.hear('a', 12, 11); l.hear('b', 12, 11); l.pause(11, 'Боря'); ok('обычная пауза после неё обычная', !l.away && l.why === 'Боря'); } const fresh = Crawl.load({ ...old, mark: 'чужой', got: 25 }, 70); ok('вышло обновление с другими правилами: игра окончена, а съеденное засчитано', fresh.phase === 'over' && fresh.score === 25 && fresh.stop === undefined, [fresh.phase, fresh.score]);
    const wall = new Crawl(rules([], { size: 's', pace: 3 }), 'a', 5); wall.start(0); let t = 3; for (; t < 60 && wall.phase === 'play'; t += .15) { wall.hear('a', 999, t); wall.hear('b', 999, t); wall.tick(t); } ok('обе врезались: игра кончилась сама', wall.phase === 'over' && wall.why === '' && wall.race.now.end === 'crash' && t < 6, t);
  }
  { // на двоих: нажатия приходят в любом порядке, а лесенка выходит одна и та же
    const trail = (turns: Turn[], helm: 'a' | 'b' = 'a') => { const q = new Snake(rules(['open'], { size: 'm' }), 4, 'one', helm); let way = ''; for (let n = 1; n < 9; n++) { q.step(turns.filter(t => t[0] === n)); way += q.worms[0].dirs[0]; } return way; }, want = trail([[3, 'a', 0], [4, 'b', 1]]);
    ok('лесенка: разом, раньше и позже', want === '11011111' && [trail([[3, 'a', 0], [3, 'b', 1]]), trail([[2, 'b', 1], [3, 'a', 0]]), trail([[3, 'b', 0], [3, 'a', 1]], 'b')].every(q => q === want), want); ok('а старое нажатие вдоль хода забывается', trail([[1, 'b', 1], [5, 'a', 0]]) === trail([[5, 'a', 0]]));
    const g = rules([], { size: 'm' }), q = new Snake(g, 9, 'two'), [a, b] = q.worms; Object.assign(a, { cells: [100, 99, 98, 97], dirs: [1, 1, 1, 1], dir: 1 }); Object.assign(b, { cells: [101, 116, 131, 146], dirs: [0, 0, 0, 0], dir: 0 }); q.step(); ok('голову и шею друга задеть нельзя: на экране их здесь ещё не было', !q.end && !a.out && !b.out); const p = new Snake(g, 9, 'two'), [c, d] = p.worms; Object.assign(c, { cells: [100, 99, 98, 97], dirs: [1, 1, 1, 1], dir: 1 }); Object.assign(d, { cells: [56, 71, 86, 101, 116], dirs: [0, 0, 0, 0, 0], dir: 0 }); p.step(); ok('а о хвост ударится', c.out && !d.out, p.ev);
    for (const pace of [1, 2, 3] as const) { const bump = (y: number, hold: number) => { const q = new Snake(rules(['twin'], { size: 'm', pace }), 9, 'two'), [a, b] = q.worms; Object.assign(a, { cells: [y * 15 + 6, y * 15 + 5, y * 15 + 4], dirs: [1, 1, 1], realm: [0, 0, 0], dir: 1 }); const ys = [11, 10, 9, 8, 7, 6, 5, 4, 3]; Object.assign(b, { cells: ys.map(y => y * 15 + 7), dirs: ys.map(() => 2), realm: ys.map(() => 0), dir: 2, hold }); q.fruits.forEach((f, i) => Object.assign(f, { at: 15 * 16 + i, from: 15 * 16 + i })); q.step(); return a.out; }; ok(`друг только что перевернулся: о его бывшую голову не ударишься, а о бок да (${pace})`, !bump(3, 3) && !bump(4, 3) && bump(7, 3) && bump(5, 0), [bump(3, 3), bump(4, 3), bump(7, 3), bump(5, 0)]); }
    const spots = (jog: boolean) => { const q = new Snake(rules(['walls'], { size: 'm', food: 3 }), 77, 'two'); if (jog) q.worms[1].cells = q.worms[1].cells.map(c => c + 15); for (let i = 0; i < 6; i++) { const f = q.fruits[0]; Object.assign(q.worms[0], { cells: [f.at + 1 < q.size ? f.at + 1 : f.at - 1, ...q.worms[0].cells.slice(1)] }); q.step(); } return q.fruits.map(f => f.at).join(); }; ok('друг чуть в другом месте, а плоды там же', spots(true) === spots(false), [spots(true), spots(false)]);
  }
  // правила из сохранения, имена наборов и награда
  ok('непонятные правила становятся обычными', J(cleanRules({ size: 'xx', pace: 9, food: 2, duo: 7, mods: ['walls', 'чушь', 'walls'] })) === J({ ...CLASSIC, mods: ['walls'] }) && J(cleanRules(null)) === J(CLASSIC) && J(cleanRules({ mods: ['shy', 'magnet'] }).mods) === '["magnet"]');
  ok('у каждого набора своё имя', new Set(sets.map(m => codeOf(cleanRules({ mods: m }), 'two'))).size === new Set(sets.map(m => cleanRules({ mods: m }).mods.join())).size && codeOf(rules(['pals']), 'solo') === codeOf(rules(), 'solo'));
  { const { g } = make(100, 5), day = '2026-12-26', code = codeOf(rules(), 'solo'), one = g.crawled('', 12, 12, code, day), two = g.crawled('', 20, 20, code, day); ok('первая игра: монеты, но ещё не рекорд', one?.gold === 12 && !one.best && one.was === 0); ok('дальше рекорд', two?.best === true && two.was === 12 && g.s.games.snake.best[code] === 20 && g.s.gold === 132, g.s.games.snake); ok('вдвоём одну игру дважды не считаем', !!g.crawled('q/1', 5, 10, 's21t0', day) && g.crawled('q/1', 5, 10, 's21t0', day) === null && g.s.games.snake.games === 3 && g.s.games.snake.ate === 37); ok('мирная: без монет и рекорда', g.crawled('q/2', 90, 0, '', day)?.gold === 0 && Object.keys(g.s.games.snake.best).length === 2); for (let i = 0; i < 90; i++) g.crawled('', 1, 0, 'l31t' + i.toString(36), day); const kept = upgrade(JSON.parse(J(g.dump())), 0).games.snake; ok('помним шестьдесят последних рекордов, и они переживают сохранение', Object.keys(kept.best).length === 60 && J(kept) === J(g.s.games.snake), Object.keys(kept.best).length); }
}
{ // времена года по календарю и растения, которые сажают только в своё время
  const at = (m: number, d: number, y = 2027) => new Date(y, m - 1, d, 12), J = JSON.stringify;
  const edge: [number, number, string][] = [[1, 1, 'winter'], [2, 28, 'winter'], [3, 1, 'spring'], [5, 31, 'spring'], [6, 1, 'summer'], [8, 31, 'summer'], [9, 1, 'autumn'], [11, 30, 'autumn'], [12, 1, 'winter'], [12, 31, 'winter']];
  ok('сезон меняется первого числа', edge.every(([m, d, s]) => seasonOf(at(m, d)) === s), edge.map(([m, d]) => seasonOf(at(m, d))));
  ok('високосный февраль весь зимний', seasonOf(at(2, 29, 2028)) === 'winter' && daysLeft(at(2, 29, 2028)) === 1 && daysLeft(at(2, 28, 2028)) === 2);
  ok('сколько дней осталось', J([[12, 25, 2026], [2, 28], [3, 1], [8, 31], [11, 30], [12, 1]].map(([m, d, y]) => daysLeft(at(m, d, y)))) === '[66,1,92,1,1,91]', [[12, 25, 2026], [2, 28], [3, 1], [8, 31], [11, 30], [12, 1]].map(([m, d, y]) => daysLeft(at(m, d, y))));
  const year = Array.from({ length: 365 }, (_, i) => yearPos(new Date(2027, 2, 1 + i, 12))); ok('год идёт ровно вперёд', year[0] === 0 && year[364] < 16 && year.every((v, i) => !i || v > year[i - 1] && v - year[i - 1] < .06), [year[0], year[364]]);
  const on = (m: number, d: number, gold = 1e6, level = 40) => { const x = make(gold, level), say: string[] = []; let day = at(m, d); x.g.day = () => day; x.g.on = e => { if (e.t === 'toast') say.push(e.msg); if (e.t === 'advice') say.push('совет ' + e.id); }; return { ...x, say, go: (mm: number, dd: number, y = 2027) => { day = at(mm, dd, y); } }; };
  const odd = Object.keys(D.CROPS).filter(k => D.CROPS[k].season), months = [[4, 10], [7, 10], [10, 10], [1, 10]];
  ok('у каждого сезона свои растения', SEASONS.every(s => odd.filter(k => D.CROPS[k].season === s).length >= 4 && odd.some(k => D.CROPS[k].season === s && D.CROPS[k].lvl <= 3)), odd.length);
  ok('сезонное сажают только в своё время, обычное всегда', months.every(([m, d], i) => { const { g } = on(m, d); return Object.keys(D.CROPS).every((k, n) => { const o = g.home.at(0, 0) ?? g.home.plot(0, 0); o.state = 'dug'; o.id = ''; const gold = g.s.gold, done = g.perform('sow', 0, 0, k), want = !D.CROPS[k].season || D.CROPS[k].season === SEASONS[i]; return done === want && g.s.gold === gold - (want ? D.CROPS[k].cost : 0) && n >= 0; }); }));
  { const q = on(7, 1); q.g.home.plot(0, 0); q.g.perform('sow', 0, 0, 'kale'); ok('игра говорит, когда это сажают', q.say.join().includes('Кудрявая капуста: сажают только зимой'), q.say); }
  { const q = on(2, 28), o = q.g.home.plot(0, 0); q.g.perform('sow', 0, 0, 'mandarin'); q.go(3, 1); q.g.home.advance(D.CROPS.mandarin.hours); ok('посаженное вовремя дозревает и потом', o.ready && q.g.perform('harvest', 0, 0) && q.g.s.items.mandarin === 1); }
  { // Иван: «то же, что росло» после конца сезона
    const q = on(2, 20), beds = [0, 2, 4].map(x => q.g.home.plot(x, 4)); for (const o of beds) o.prev = 'kale'; q.g.s.helper.on = true;
    run(q.sim, () => beds.every(o => o.state === 'crop'), 60); ok('зимой Иван сажает зимнее', beds.every(o => o.id === 'kale'), beds.map(o => o.id));
    q.go(3, 2); for (const o of beds) { o.state = 'dug'; o.id = ''; o.age = 0; } const gold = q.g.s.gold; run(q.sim, () => false, 20);
    ok('весной зимнее не сажает и говорит почему', beds.every(o => o.state === 'dug') && q.g.s.gold === gold && helperStuck(q.g) === 'season/kale' && !q.say.length, [helperStuck(q.g), q.say]);
    beds[0].prev = ''; ok('грядка без прошлого не прячет причину', helperStuck(q.g) === 'season/kale'); q.g.s.helper.crop = 'radish'; run(q.sim, () => beds.every(o => o.state === 'crop'), 60); ok('скажешь другое, посадит', beds.every(o => o.id === 'radish') && !helperStuck(q.g));
    const w = on(2, 28); w.g.home.plot(0, 4); w.sim.add('sow', 0, 4, 'kale'); w.go(3, 1); run(w.sim, () => !w.sim.jobs.length, 30); ok('очередь с прошлого сезона снимается', w.g.home.at(0, 4)!.state === 'dug' && w.say.length === 1, w.say);
    const t = on(3, 1); t.g.home.plot(0, 4); t.g.home.plot(2, 4); t.g.s.fuel = 5; t.sim.startRig('sow', [[0, 4], [2, 4]], 'kale'); run(t.sim, () => !t.sim.rig, 30); ok('сеялка не жжёт топливо зря', t.g.s.fuel === 5 && t.say.length === 1, [t.g.s.fuel, t.say]);
  }
  { // Иван кормит завод: сажает то, что просят люки и «Запасы», и делит грядки поровну
    const q = on(4, 10, 1e6, 6), beds = [0, 1, 2, 3, 4, 5].map(x => q.g.home.plot(x, 4)); for (const o of beds) o.prev = 'radish'; const w = q.g.openPlant()!; q.g.s.helper.on = true; q.g.s.helper.crop = 'plant'; ok('завод ничего не просит: сажать как раньше', fodder(q.g) === '');
    w.place('out', 1, 1, 0, { s: 'corn' }); w.place('out', 3, 1, 0, { s: 'potato' }); w.place('out', 5, 1, 0, { s: '%water' }); w.place('out', 7, 1, 0, { s: 'wheat' }); w.fresh(); run(q.sim, () => beds.every(o => o.state === 'crop'), 90); const n = (k: string) => beds.filter(o => o.id === k).length; ok('кукурузу и картошку поровну, а пшеницу с 26 уровня не трогает', n('corn') === 3 && n('potato') === 3, beds.map(o => o.id));
    ok('видно, сколько растёт и когда созреет', harvest(q.g, 'corn').grows === 3 && harvest(q.g, 'corn').left <= 8, harvest(q.g, 'corn')); q.g.home.advance(8); ok('и что созрело', harvest(q.g, 'corn').ready === 3); run(q.sim, () => (q.g.s.items.corn ?? 0) >= 3, 90); q.g.s.orders = [{ who: 'Дед Матвей', item: 'corn', n: 5, gold: 1, xp: 1, gems: 0 }]; w.setRule('corn', true, false, -1); ok('то, что просит сосед, завод не трогает', w.stock('corn') === 0, w.stock('corn')); w.setRule('corn', true, false, 0); ok('собрал, и завод это видит', w.stock('corn') === 3 * pieces('corn'), [q.g.s.items.corn, w.stock('corn')]);
  }
  { // опоздавшая капуста не тянет за собой редис
    const w = on(2, 28), beds = [0, 2, 4, 6].map(x => w.g.home.plot(x, 4)); beds.forEach((o, i) => w.sim.add('sow', o.x, o.y, i ? 'radish' : 'kale')); w.go(3, 1); run(w.sim, () => !w.sim.jobs.length, 40);
    ok('капуста опоздала, а редис посажен', beds.map(o => o.id).join() === ',radish,radish,radish' && w.say.length === 1, [beds.map(o => o.id), w.say]);
    const t = on(2, 28), row = [0, 2, 4, 6].map(x => t.g.home.plot(x, 4)); t.g.s.fuel = 9; t.sim.startRig('sow', row.map(o => [o.x, o.y] as [number, number]), 'kale'); t.sim.rig!.cells.forEach((c, i) => { if (i) c.arg = 'radish'; }); t.go(3, 1); run(t.sim, () => !t.sim.rig, 40);
    ok('и сеялка тоже сеет дальше', row.filter(o => o.id === 'radish').length === 3 && t.g.s.fuel === 6, [row.map(o => o.id), t.g.s.fuel]);
    const p = on(3, 1, 30), poor = [0, 2, 4, 6].map(x => p.g.home.plot(x, 4)); for (const o of poor) p.sim.add('sow', o.x, o.y, 'tomato'); run(p.sim, () => !p.sim.jobs.length, 40); ok('кончились монеты: очередь снимается вся', p.say.length === 1 && poor.some(o => !o.id), [p.say, poor.map(o => o.id), p.g.s.gold]);
    const c = on(3, 1, 60), mix = [0, 2, 4].map(x => c.g.home.plot(x, 4)); mix.forEach((o, i) => c.sim.add('sow', o.x, o.y, i ? 'radish' : 'melon')); run(c.sim, () => !c.sim.jobs.length, 40); ok('на дыню не хватило, а редис посажен', mix.map(o => o.id).join() === ',radish,radish', [mix.map(o => o.id), c.say]);
  }
  { // Иван жалуется на деньги, только когда их нет
    const q = on(3, 2, 5000), o = q.g.home.plot(0, 4), h = q.g.s.helper; h.on = true; h.keep = 100; h.crop = 'snowdrop'; ok('денег хватает: жалобы нет', !helperStuck(q.g), helperStuck(q.g));
    q.g.s.gold = 105; ok('денег не хватает: говорит о деньгах', helperStuck(q.g) === 'money'); o.state = 'used'; q.g.s.gold = 122; ok('на вскопку с семенами хватает: жалобы нет', !helperStuck(q.g)); q.g.s.gold = 121; ok('монетой меньше: не хватает', helperStuck(q.g) === 'money', helperStuck(q.g));
  }
  { // совет, который не показали, приходит ещё раз
    const q = on(12, 25); q.g.s.tut = 99; q.g.s.seen = ['pest']; q.g.seasonNews(); q.g.seasonNews(); ok('о сезоне один раз', q.say.join() === 'совет season', q.say); q.g.unsaid('season'); q.g.seasonNews(); ok('не показали: расскажет ещё', q.say.length === 2 && q.g.s.seen.length === 2 && q.g.s.seen[0] === 'pest', [q.say, q.g.s.seen]);
    q.g.bird(); q.g.unsaid('bird'); q.g.bird(); q.g.bird(); ok('и о птицах', q.say.filter(t => t === 'совет bird').length === 2, q.say);
  }
  { // два соседа просят одно и то же, а урожая на одного: выбирает игрок, а чего уже не выполнить, того больше не просят
    const q = on(2, 28), s = q.g.s; q.g.update(.1); s.tut = 99; s.items = { kale: 6 }; const ask = (item: string, n: number) => ({ who: 'Юлька', item, n, gold: 9, xp: 1, gems: 0 }) as typeof s.orders[number]; s.orders = [ask('kale', 5), ask('kale', 6), ask('radish', 3)]; q.go(3, 1); q.g.update(.1);
    ok('оба заказа по силам: остались на выбор', s.orders.map(o => o.item + o.n).join() === 'kale5,kale6,radish3', s.orders); q.g.deliver(0); ok('отдал один, второй уже не выполнить: заменён', s.items.kale === 1 && !s.orders.some(o => o.item === 'kale') && s.orders[2].item === 'radish', s.orders);
    s.items = { kale: 6 }; s.orders = [ask('kale', 5), ask('radish', 3), ask('radish', 4)]; q.g.sell('kale', 1); ok('продал лишнее: заказ остался', s.orders[0].item === 'kale'); q.g.sell('kale', 1); ok('продал и нужное: заказ сменился', !s.orders.some(o => o.item === 'kale') && s.orders[1].item === 'radish', s.orders);
    const r = on(2, 28), z = r.g.s; r.g.update(.1); z.tut = 99; z.items = { kale: 11 }; z.orders = [ask('kale', 5), ask('kale', 6), ask('radish', 3)]; r.go(3, 1); r.g.update(.1); ok('на оба хватает: оба остались', z.orders.filter(o => o.item === 'kale').length === 2, z.orders);
  }
  { // заказы соседей
    const many = (q: ReturnType<typeof on>) => { q.g.rnd = seeded('заказы'); return Array.from({ length: 2000 }, () => D.CROPS[q.g.makeOrder().item]); }, share = (l: typeof D.CROPS[string][]) => l.filter(c => c.season).length / l.length;
    const w = many(on(1, 10)); ok('зимой просят и зимнее', Math.abs(share(w) - .25) < .04 && w.every(c => !c.season || c.season === 'winter'), share(w));
    ok('чего игроку ещё не посадить, того не просят', many(on(1, 10, 1e6, 5)).every(c => c.lvl <= 5)); ok('под конец сезона сезонного уже не просят', share(many(on(2, 26))) === 0 && share(many(on(2, 25))) > .2);
    const novice = on(1, 10); novice.g.s.tut = 7; ok('в обучении просят только обычное', share(many(novice)) === 0);
    const q = on(2, 20), ask = (item: string, n: number) => ({ who: 'Баба Нюра', item, n, gold: 1, xp: 1, gems: 0 }); q.g.s.orders = [ask('kale', 5), ask('kale', 6), ask('radish', 9)]; q.g.s.items.kale = 3; q.g.home.plot(0, 0, 'crop', 'kale'); q.g.home.plot(2, 0, 'crop', 'kale'); q.g.update(.1); ok('в сезон заказы не меняются', J(q.g.s.orders.map(o => o.n)) === '[5,6,9]');
    q.go(3, 1); q.g.update(.1); const [a, b, c] = q.g.s.orders; ok('сезон кончился: выполнимое осталось, остальное сменилось', a.item === 'kale' && a.n === 5 && b.item !== 'kale' && q.g.timely(b.item) && c.item === 'radish', q.g.s.orders.map(o => o.item + o.n));
    const s = q.g.dump(); s.orders = [ask('kale', 9), ask('нет такого', 1), ask('radish', 2)]; const again = new Game(JSON.parse(J(s)), () => at(3, 1)); ok('и при входе в игру тоже', again.s.orders.length === 3 && again.s.orders.every(o => again.timely(o.item)) && again.s.orders[2].n === 2, again.s.orders.map(o => o.item));
  }
  for (const how of ['срезали', 'засохла', 'цела']) {
    const q = on(2, 28), ask = (item: string, n: number) => ({ who: 'Баба Нюра', item, n, gold: 1, xp: 1, gems: 0 }); q.g.s.orders = [ask('kale', 2), ask('radish', 9), ask('radish', 8)]; for (const x of [0, 2]) q.g.home.plot(x, 0, 'crop', 'kale');
    q.go(3, 1); q.g.update(.1); const kept = q.g.s.orders[0].item === 'kale';
    if (how === 'срезали') q.g.perform('cut', 0, 0); if (how === 'засохла') { const o = q.g.home.at(0, 0)!; o.age = o.hours * 2; }
    for (let i = 0; i < 40; i++) q.g.update(.1); const now = q.g.s.orders[0].item;
    ok(`последняя капуста ${how}: заказ ${how === 'цела' ? 'остаётся' : 'сменился'}`, kept && (now === 'kale') === (how === 'цела') && q.g.s.orders[1].n === 9 && q.g.timely(q.g.s.orders[1].item), [kept, now]);
  }
  { // Иван рассказывает о новых семенах один раз за сезон
    const q = on(12, 20, 1e6, 5), tell = () => { q.say.length = 0; q.g.seasonNews(); return q.say.length; };
    ok('о зимних семенах', tell() === 1 && q.say[0] === 'совет season' && J(q.g.seasonal) === '["kale","sprouts","poinsettia"]', [q.say, q.g.seasonal]); q.go(1, 15, 2028); ok('в январе та же зима', tell() === 0); q.go(3, 1, 2028); ok('весной снова', tell() === 1); q.go(12, 5, 2028); ok('и следующей зимой', tell() === 1 && q.g.s.seen.filter(k => k.startsWith('season/')).length === 1, q.g.s.seen);
    const n = on(1, 5, 1e6, 1); n.g.seasonNews(); ok('новичку на первом уровне говорить не о чем', !n.say.length && !n.g.s.seen.length); n.g.s.level = 2; n.g.s.tut = 3; n.g.seasonNews(); ok('пока идёт обучение, молчит', !n.say.length);
  }
  { // цена каждого нового растения: опечатка в одном числе не должна пройти незаметно
    const own = Object.keys(JSON.parse(readFileSync(new URL('../shared/plants.json', import.meta.url), 'utf8'))), gain = (c: typeof D.CROPS[string]) => c.income - c.cost - D.DIG_COST;
    const strange = own.filter(k => {
      const c = D.CROPS[k], rest = Object.values(D.CROPS).filter(q => q !== c && q.lvl <= c.lvl && (!q.season || q.season === c.season)), top = c.lvl < 4 ? 2.1 : 1.6;
      return gain(c) < 4 || [gain, (q: typeof c) => q.xp].some(f => f(c) / c.hours > top * Math.max(...rest.map(q => f(q) / q.hours)));
    });
    ok('каждое новое растение окупается, но не затмевает остальные', own.length === 41 && !strange.length, strange);
  }
  { // новые растения на весь год: сажаются в любой месяц, их просят соседи, а цветы и травы зовут пчёл
    const all = Object.keys(D.CROPS).filter(k => !D.CROPS[k].season), fresh = ['mint', 'dill', 'basil', 'cauliflower', 'physalis', 'artichoke', 'cotton', 'pineapple', 'dandelion', 'peony', 'iris', 'cactus', 'lily', 'hydrangea', 'strelitzia', 'scarlet'];
    ok('на весь год растений пятьдесят три', all.length === 53 && fresh.every(k => all.includes(k)), all.length);
    ok('их сажают в любой месяц', [1, 4, 7, 10].every(m => { const q = on(m, 10, 1e6, 40); return fresh.every((k, i) => { q.g.home.plot((i % 6) * 2, (i / 6 | 0) * 2, 'dug'); return q.g.perform('sow', (i % 6) * 2, (i / 6 | 0) * 2, k); }); }));
    ok('соседи их тоже просят', (() => { const q = on(7, 10, 1e6, 40); q.g.rnd = seeded('соседи'); const got = new Set(Array.from({ length: 4000 }, () => q.g.makeOrder().item)); return fresh.every(k => got.has(k)); })());
    ok('чаще просят то, что открылось недавно', [10, 20, 30, 40].every(l => { const q = on(7, 10, 1e6, l); q.g.rnd = seeded('новинки'); const top = new Set(all.filter(k => D.CROPS[k].lvl <= l).sort((a, b) => D.CROPS[b].lvl - D.CROPS[a].lvl).slice(0, 9)); let n = 0, m = 0; for (let i = 0; i < 1500; i++) { const c = q.g.makeOrder().item; if (!D.CROPS[c].season) { m++; if (top.has(c)) n++; } } return n / m > .68; }));
    const f = new Farm(8), at2 = (k: string) => { const o = f.plot(0, 0, 'crop', k); o.age = o.hours * .5; const b = o.blooms; f.remove(o); return b; }; ok('мята, укроп и пион цветут, а ананас нет', at2('mint') && at2('dill') && at2('peony') && !at2('pineapple'));
    ok('чем выше уровень, тем выгоднее лучшее растение', (() => { const best = (l: number) => Math.max(...Object.values(D.CROPS).filter(c => c.lvl <= l).map(c => (c.income - c.cost) / c.hours)); return best(40) / best(35) < 1.15 && best(5) < 5.4 && best(3) < 5.4; })());
  }
  ok('у придуманных соседей растёт только обычное', D.NEIGHBOURS.every(n => neighbourFarm(n, 40).objs.every(o => o.kind !== 'plot' || !D.CROPS[o.id].season)));
  const old = upgrade({ ...newSave(0), opts: { ...newSave(0).opts, season: 'summer' } } as never, 0); ok('выбранное раньше время года забыто', !('season' in old.opts) && old.opts.evening === true);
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
{ // у каждого растения есть готовая картинка: без неё на новом сервере грядка казалась бы пустой
  const f = new URL('../art/ready/manifest.json', import.meta.url);
  if (existsSync(f)) {
    const have = JSON.parse(readFileSync(f, 'utf8')).sprites, lost = Object.keys(D.CROPS).flatMap(k => [...Array.from({ length: 16 }, (_, i) => `crop_${k}_g${i + 1}`), `crop_${k}_dry`, `item_${k}`]).filter(n => !have[n]);
    ok('картинки есть у всех растений', !lost.length, lost.slice(0, 5));
  }
}
console.log(bad ? `Ошибок: ${bad}, верно: ${good}` : `Движение и очередь: всё верно, ${good} проверок`);
process.exit(bad ? 1 : 0);
