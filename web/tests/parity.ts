// Сверка новых правил со старой игрой на pygame. Запуск:  node tests/parity.ts
// Ответы старой игры лежат в old-rules.json.gz, их записал parity.py. Знак «-» читает свежие ответы из потока.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { neighbourCount, xpNeed } from '../shared/data.ts';
import { Farm, Obj, type Kind, type Row } from '../shared/farm.ts';
import { catchUp, Game, newSave, upgrade, type Act, type Save } from '../shared/game.ts';

const A = JSON.parse(process.argv[2] === '-' ? readFileSync(0, 'utf8') : gunzipSync(readFileSync(new URL('old-rules.json.gz', import.meta.url))).toString());
let checks = 0, bad = 0;
const near = (a: unknown, b: unknown): boolean => typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-5 * Math.max(1, Math.abs(a)) : a === b;
function same(got: unknown, want: unknown, where: string) {
  checks++;
  const ok = Array.isArray(want) ? Array.isArray(got) && got.length === want.length && want.every((w, i) => Array.isArray(w) ? w.every((x, j) => near((got as unknown[][])[i][j], x)) : near(got[i], w)) : near(got, want);
  if (!ok && bad++ < 15) console.log('НЕ СОВПАЛО', where, '\n  новая: ', JSON.stringify(got), '\n  старая:', JSON.stringify(want));
}
const full = (o: Obj): Row => [o.kind, o.id, o.x, o.y, o.w, o.h, o.age, o.state, o.wet, o.fert, o.pest, o.cared];
const farmSame = (f: Farm, want: Row[], where: string) => { same(f.objs.length, want.length, where + ' число предметов'); f.objs.forEach((o, i) => same(full(o), want[i], `${where} предмет ${i}`)); };
const snap = (o: Obj, w: Record<string, unknown>, where: string) => {
  same(full(o), w.row, where);
  for (const k of ['hours', 'growing', 'withered', 'ready'] as const) same(o[k], w[k], `${where} ${k}`);
  same(o.left(), w.left, where + ' left');
  if (w.stage !== null) same(o.stage, w.stage, where + ' stage');
};

for (const [crop, steps] of A.stories) {
  const f = new Farm(8), o = f.plot(2, 2, 'crop', crop, 0);
  steps.forEach(([what, dh, safe, w]: [string, number, boolean, Record<string, unknown>], i: number) => {
    if (what === 'time') f.advance(dh, safe); else if (what === 'water') f.water(o); else if (what === 'fert') f.fertilize(o); else o.pest = what === 'pest' ? 'crow' : '';
    snap(o, w, `${crop} шаг ${i} ${what}`);
  });
}
{
  const f = new Farm(18), first = A.others[0][2] as { row: Row }[];
  for (const s of first) { const r = s.row; const o = f.add(new Obj(r[0] as Kind, r[1] as string, r[2] as number, r[3] as number, r[4] as number, r[5] as number)); if (r[0] === 'build') o.state = r[7] as string; }
  for (const [dh, safe, ws] of A.others) { f.advance(dh, safe); ws.forEach((w: Record<string, unknown>, i: number) => snap(f.objs[i], w, 'прочее ' + i)); }
}
for (const [d, now, w] of A.away) {
  const s = upgrade(structuredClone(d), now);
  catchUp(s, now);
  const where = `отсутствие ${now - d.time} с, скорость ${d.opts.speed}`;
  farmSame(Farm.load(s.farm), w.farm.objs, where);
  same(s.hours, w.hours, where + ' часы');
  same(s.fuel, w.fuel, where + ' топливо');
}
A.runs.forEach(([start, log, end]: [{ level: number; gold: number; save: Save | null }, unknown[][], Record<string, unknown>], n: number) => {
  const s = start.save ? upgrade(structuredClone(start.save), 1.8e9) : newSave(1.8e9);
  if (start.save) catchUp(s, 1.8e9);
  s.level = start.level; s.gold = start.gold;
  const g = new Game(s);
  log.forEach((e, i) => {
    const where = `игра ${n} шаг ${i} ${JSON.stringify(e.slice(0, -1))}`, w = e[e.length - 1] as Record<string, number>;
    if (e[0] === 'time') g.home.advance(e[1] as number);
    else if (e[0] === 'place') same(g.home.free(e[3] as number, e[4] as number, 1, 1) && !!g.place(e[1] as 'tree', e[2] as string, e[3] as number, e[4] as number, 0, 'shop'), e[5], where);
    else if (e[0] === 'sell') g.sell(e[1] as string, 1e9);
    else if (e[0] === 'pest') g.home.at(e[1] as number, e[2] as number)!.pest = 'toad';
    else same(!!e[1] && g.perform(e[1] as Act, e[2] as number, e[3] as number, e[4] as string), e[5], where);
    if (typeof w === 'object') for (const k of ['gold', 'gems', 'xp', 'level'] as const) same(g.s[k], w[k], where + ' ' + k);
  });
  farmSame(g.home, (end.farm as { objs: Row[] }).objs, `игра ${n} итог`);
  for (const k of ['stats', 'items', 'awards'] as const) {
    const a = g.s[k] as Record<string, number>, b = end[k] as Record<string, number>;
    for (const x of new Set([...Object.keys(a), ...Object.keys(b)])) same(a[x] || 0, b[x] || 0, `игра ${n} ${k}.${x}`);
  }
  same(g.s.tut, end.tut, `игра ${n} обучение`);
});
A.xp.forEach((v: number, i: number) => same(xpNeed(i + 1), v, 'опыт ' + (i + 1)));
A.nb.forEach((v: number, i: number) => same(neighbourCount(i + 1), v, 'соседи ' + (i + 1)));
// сохранение и загрузка ничего не теряют
{
  const s = upgrade(structuredClone(A.away[5][0]), 1.8e9), g = new Game(s), again = new Game(JSON.parse(JSON.stringify(g.dump())));
  g.home.objs.forEach((o, i) => same([...full(again.home.objs[i]), again.home.objs[i].rot, again.home.objs[i].prev], [...full(o), o.rot, o.prev], 'после сохранения ' + i));
}
console.log(bad ? `Не совпало: ${bad} из ${checks}` : `Всё совпало: ${checks} проверок`);
process.exit(bad ? 1 : 0);
