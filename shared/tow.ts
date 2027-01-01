// Перенос на заводе: что переезжает вместе со станком и как потом заново соединить его с соседями.
// Кто кому отдаёт груз, видно по лентам и по тому, кто с кем стоит рядом: up - откуда груз приходит, down - куда уходит. После переноса каждая прежняя связь должна остаться, иначе игроку говорят, что она порвалась.
import { crossed, DX, DY } from './belts.ts';
import { MACHINES, MAKES } from './data.ts';
import { around, cells, IDS, KEYS, Unit, type Row } from './nodes.ts';
import { goods, line, route, touch } from './route.ts';
import type { Works } from './works.ts';

const solid = (u?: Unit): u is Unit => !!u && !u.track, rev = (d: number) => (d + 2) & 3, box = (u: Unit) => u.id === 'box' || u.id === 'bunker', gives = (u: Unit) => u.maker || u.id === 'out' || box(u);
/** Кладёт ли u на эту клетку ленты: d - в какую сторону он кладёт. Навстречу ленте не кладут, а ящик отдаёт только той, что от него уходит. */
const lays = (u: Unit, q: Unit, x: number, y: number, d: number) => gives(u) && (q.id === 'router' && !box(u) || q.id === 'cross' || q.rot === d && (q.id !== 'bridge' || q.x === x && q.y === y) || q.belt && !box(u) && q.rot !== rev(d));
/** Клетки, куда лента, мост, развилка или перекрёсток отдаёт груз, въехавший в сторону d. */
function outs(u: Unit, d: number): [number, number, number][] {
  if (u.id === 'router') return [0, 1, 2, 3].filter(e => e !== rev(d)).map(e => [u.x + DX[e], u.y + DY[e], e]); if (u.id === 'cross') return [[u.x + DX[d], u.y + DY[d], d]];
  const [x, y] = u.id === 'bridge' ? u.end : [u.x, u.y]; return [[x + DX[u.rot], y + DY[u.rot], u.rot]];
}
/** Въедет ли груз, который едет в сторону d, на q через клетку x, y. */
const enters = (q: Unit, d: number, x: number, y: number) => q.belt ? q.rot !== rev(d) : q.id === 'router' || q.id === 'cross' || q.rot === d && q.x === x && q.y === y;

/** Проезжает ли лента q мимо: к ней уже кто-то подводит груз. Вбок, в сторону d, развилка кладёт только на ту ленту, которая от неё начинается, а на чужую не сыплет. */
const passing = (w: Works, q: Unit, d: number) => { for (let e = 0; e < 4; e++) { if (e === d || e === rev(q.rot)) continue; const x = q.x - DX[e], y = q.y - DY[e], v = w.at(x, y); if (v?.track && (v.belt ? v.rot === e : v.id === 'bridge' ? v.rot === e && v.end[0] === x && v.end[1] === y : v.id === 'cross' && (w.settled ? w.net.tiles[w.net.tile(x, y, e)].rot : crossed(v.rot, e & 1)) === e)) return true; } return false; };
const forks = (w: Works, t: Unit, q: Unit, d: number) => t.id !== 'router' || !q.belt || !((q.rot ^ d) & 1) || !passing(w, q, d);
/** Развилка, которая отбирает товар: пустит ли она хоть что-то из l прямо (on) или вбок. */
const sorts = (t: Unit, on: boolean, l: number[] | null) => t.id !== 'router' || t.num < 2 || !l || l.some(k => ((KEYS[k] === t.set) === (t.num === 2)) === on);

/** Кому достаётся груз от предмета u: станки, ящики, склад, продажа. */
export function down(w: Works, u: Unit): Set<Unit> {
  const out = new Set<Unit>(), seen = new Set<string>(), todo: [Unit, number][] = [], go = (q: Unit, d: number) => { const k = `${q.uid} ${q.id === 'cross' || q.id === 'router' ? d : ''}`; if (!seen.has(k)) { seen.add(k); todo.push([q, d]); } };
  const l = u.track ? null : goods(u); if (u.track) go(u, u.rot); else for (const c of around(u)) { const q = w.at(c.x, c.y); if (!q) continue; if (q.track) { if (lays(u, q, c.x, c.y, c.d)) go(q, c.d); } else if (touch(w, u, q)) out.add(q); }
  while (todo.length) { const [t, d] = todo.pop()!; for (const [x, y, e] of outs(t, d)) { const q = w.at(x, y); if (!q || !sorts(t, e === d, l)) continue; if (q.track) { if (enters(q, e, x, y) && forks(w, t, q, e)) go(q, e); } else if (q.id !== 'out' && q.id !== 'port' && q !== u) out.add(q); } }
  if (l) for (const q of [...out]) if (q.node.want.id && !l.some(k => q.node.want.of[k])) out.delete(q); return out;
}
/** От кого груз приходит к предмету u: станки, ящики, люки. exit - в какую сторону он уходит с развилки u, если это важно. */
export function up(w: Works, u: Unit, exit = -1): Set<Unit> {
  let strict = false; const out = new Set<Unit>(), seen = new Set<string>(), todo: [Unit, number][] = [], go = (q: Unit, d: number) => { const k = `${q.uid} ${q.id === 'cross' ? d & 1 : q.id === 'router' ? d : ''}`; if (!seen.has(k)) { seen.add(k); todo.push([q, d]); } if (q.id === 'router' && q.num > 1) strict = true; };
  /** Кто отдаёт груз на клетку x, y. into - лента, которая там лежит. d - в какую сторону едет груз. */
  const from = (x: number, y: number, d: number, into?: Unit) => {
    const q = w.at(x - DX[d], y - DY[d]); if (!q || q === into) return; if (!q.track) { if (q !== u && into && lays(q, into, x, y, d)) out.add(q); return; }
    if (into && (!enters(into, d, x, y) || !forks(w, q, into, d))) return; if (q.id === 'router' || q.id === 'cross' ? true : outs(q, d).some(o => o[0] === x && o[1] === y && o[2] === d)) go(q, d);
  };
  if (u.id === 'router') for (let d = 0; d < 4; d++) { if (exit < 0 || d === exit) go(u, d); } else if (u.track) go(u, u.rot); else for (const c of around(u)) { const q = w.at(c.x, c.y); if (!q) continue; if (q.track) from(c.x - DX[c.d], c.y - DY[c.d], rev(c.d)); else if (touch(w, q, u)) out.add(q); }
  while (todo.length) { const [t, d] = todo.pop()!; for (const [x, y] of t.id === 'bridge' ? [[t.x, t.y]] : cells(t.id, t.x, t.y, t.rot)) for (let e = 0; e < 4; e++) if (t.id === 'cross' ? e === d : t.id === 'bridge' ? e === t.rot : t.id === 'router' ? e !== rev(d) : e !== rev(t.rot)) from(x, y, e, t); }
  if (!u.track && u.node.want.id) for (const q of [...out]) { const l = goods(q); if (l && !l.some(k => u.node.want.of[k])) out.delete(q); } if (strict && !u.track) for (const q of [...out]) if (!down(w, q).has(u)) out.delete(q); return out;
}
/** Кто привозит сюда товар k. */
export const brings = (w: Works, u: Unit, k: number) => [...up(w, u)].filter(q => { const l = goods(q); return !l || l.includes(k); });

/** Кто кладёт груз на ленту q: другие ленты и станки рядом, чей товар нужен на том конце. */
function feeders(w: Works, q: Unit, d: number): Unit[] {
  const out: Unit[] = [], [x, y] = [q.x, q.y];
  for (let e = 0; e < 4; e++) {
    if (q.id === 'cross' ? e !== d : q.id === 'bridge' ? e !== q.rot : e === rev(q.rot)) continue; const v = w.at(x - DX[e], y - DY[e]); if (!v || v === q) continue;
    if (v.track) { if (v.id === 'router' ? forks(w, v, q, e) : v.id === 'cross' ? w.settled && w.net.tiles[w.net.tile(v.x, v.y, e)].rot === e : outs(v, e).some(o => o[0] === x && o[1] === y && o[2] === e)) out.push(v); }
    else if (lays(v, q, x, y, e)) { const l = goods(v), i = w.settled ? w.net.tile(x, y, e) : -1; if (!l || i < 0 || l.some(k => w.net.hope(i, e).of[k])) out.push(v); }
  }
  return out;
}
/** Лента от станка до того, с кем он связан: она поедет вслед за ним. a и b - кто отдаёт и кто берёт. */
interface Strand { a: Unit; b: Unit; cells: Unit[]; belt: string; /** По какому ходу перекрёстка идёт эта лента: 1 - поперёк, 2 - вдоль. */ via: Map<Unit, number> }
/** Идёт по ленте от станка u к другому концу. Дальше развилки и места, где въезжает кто-то ещё, ленту не трогает. */
function strand(w: Works, u: Unit, q: Unit, d: number, fwd: boolean): Strand | null {
  const cells: Unit[] = [], via = new Map<Unit, number>(), take = (q: Unit, d: number) => { cells.push(q); if (q.id === 'cross') via.set(q, (via.get(q) ?? 0) | 1 << (d & 1)); }, belt = q.id === 'fast' ? 'fast' : 'belt', done = (end: Unit): Strand => fwd ? { a: u, b: end, cells, belt, via } : { a: end, b: u, cells, belt, via }; let last = u;
  for (let n = 0; n < 900; n++) {
    if (q.id === 'router' || cells.includes(q)) return done(q); const f = feeders(w, q, d);
    if (fwd) {
      if (f.some(v => v !== last)) return done(q); take(q, d); const [x, y, e] = outs(q, d)[0], v = w.at(x, y); if (!v || (v.track ? !enters(v, e, x, y) : !v.node.want.id)) return null; if (!v.track) return done(v); last = q; q = v; d = e;
    } else { if (f.length > 1) return done(q); if (!f.length) return null; take(q, d); const v = f[0]; if (!v.track) return done(v); if (v.id === 'belt' || v.id === 'fast' || v.id === 'bridge') d = v.rot; else for (let e = 0; e < 4; e++) if (v.x + DX[e] === q.x && v.y + DY[e] === q.y) d = e; q = v; }
  }
  return null;
}
/** Приезжает ли к развилке q то, что нужно станку u, который стоит от неё в стороне d. */
const sends = (w: Works, q: Unit, d: number, u: Unit) => [...up(w, q, d)].some(v => { const l = v === u ? [] : goods(v); return !l || l.some(k => u.node.want.of[k]); });
/** Все ленты, которые связывают эти станки с остальными. */
export function strands(w: Works, units: Unit[]): Strand[] {
  w.fresh(); const own = new Set(units), out: Strand[] = [], seen = new Set<Unit>(), met = new Map<Unit, Set<Unit>>();
  for (const u of units) if (solid(u)) for (const c of around(u)) {
    const q = w.at(c.x, c.y); if (!q?.track || own.has(q) || seen.has(q)) continue; if (q.id === 'router' && u.node.want.id && sends(w, q, rev(c.d), u)) out.push({ a: q, b: u, cells: [], belt: 'belt', via: new Map() }); const into = q.belt ? q.rot === rev(c.d) : q.id === 'bridge' ? q.rot === rev(c.d) && q.end[0] === c.x && q.end[1] === c.y : q.id === 'cross' && w.net.tiles[w.net.tile(q.x, q.y, c.d)].rot === rev(c.d);
    const l = goods(u), s = into ? u.node.want.id ? strand(w, u, q, rev(c.d), false) : null : lays(u, q, c.x, c.y, c.d) && (!l || l.some(k => w.net.hope(w.net.tile(c.x, c.y, c.d), c.d).of[k])) ? strand(w, u, q, c.d, true) : null; if (!s) continue;
    if (!s.cells.length && s.b !== u) { const all = met.get(u) ?? new Set<Unit>(); if (all.has(s.b)) continue; for (const v of s.b.belt ? line(w, s.b) : [s.b]) all.add(v); met.set(u, all); }          // станок стоит вдоль проезжей ленты: хватит одной связи с ней
    out.push(s); for (const v of s.cells) if (v.id !== 'cross') seen.add(v);
  }
  return out;
}
/** Что останется, если убрать эти ленты: gone уходят совсем, а перекрёсток снова становится обычной лентой, если по другому ходу ещё едут. */
function clear(w: Works, list: Strand[], own: Set<Unit>): { gone: Unit[]; back: [Unit, number][] } {
  const all = new Set(list.flatMap(s => s.cells).filter(u => !u.gone && !own.has(u))), gone: Unit[] = [], back: [Unit, number][] = [];
  for (const u of all) { if (u.id !== 'cross') { gone.push(u); continue; } const used = list.reduce((n, s) => n | (s.via.get(u) ?? 0), 0), other = [0, 1].filter(p => !(used >> p & 1)).map(p => w.net.tiles[w.net.tile(u.x, u.y, p)].rot).filter(r => w.at(u.x - DX[r], u.y - DY[r]) || w.at(u.x + DX[r], u.y + DY[r])); if (other.length) back.push([u, other[0]]); else gone.push(u); }
  return { gone, back };
}

/** Отдаёт ли лента, мост или развилка v свой груз прямо в q. */
const gets = (v: Unit, q: Unit) => v.id === 'router' || v.id === 'cross' || outs(v, v.rot).some(o => o[0] === q.x && o[1] === q.y);
/** Что переезжает вместе с этими станками: люки, которые служат только им, и ленты между ними. Если в рамку попал кусок чужой линии, он остаётся на месте. Одни ленты без станков едут как есть. */
export function crew(w: Works, list: Unit[]): Unit[] {
  const big = list.filter(solid); if (!big.length) return list; w.fresh(); const own = new Set(big), wish = new Set(list.filter(u => u.track));
  for (const u of big) for (const c of around(u)) {
    const q = w.at(c.x, c.y); if (!q || own.has(q) || !(q.id === 'out' ? touch(w, q, u) : q.id === 'in' && touch(w, u, q))) continue;
    if (around(q).every(e => { const v = w.at(e.x, e.y); return !v || own.has(v) || (q.id === 'out' ? v.track ? !lays(q, v, e.x, e.y, e.d) : !touch(w, q, v) : v.track ? !gets(v, q) : !touch(w, v, q)); })) own.add(q);
  }
  if (own.size < 2 && !wish.size) return [...own];
  const solids = new Set(own), todo = [...wish], seen = new Set<Unit>(), cross: Unit[] = [], runs = new Map<Unit, [Set<Unit>, Set<Unit>]>(); for (const u of solids) for (const c of around(u)) { const q = w.at(c.x, c.y); if (q?.track) todo.push(q); }
  while (todo.length) {
    const t = todo.pop()!; if (seen.has(t)) continue; seen.add(t); if (t.id === 'cross') { cross.push(t); continue; }
    let run = runs.get(t); if (!run) { run = [up(w, t), down(w, t)]; for (let q: Unit | undefined = t; q?.belt && !runs.has(q);) { runs.set(q, run); const v: Unit | undefined = w.at(q.x + DX[q.rot], q.y + DY[q.rot]); q = v?.belt && v.rot !== rev(q.rot) && feeders(w, v, v.rot).length < 2 ? v : undefined; } }          // у ленты без развилок и слияний всё одинаково от начала до конца
    const [a, b] = run; if ((!a.size || !b.size) && !wish.has(t) || [...a, ...b].some(q => !solids.has(q))) continue; own.add(t);
    for (const [x, y] of cells(t.id, t.x, t.y, t.rot, t.num)) for (let d = 0; d < 4; d++) { const q = w.at(x + DX[d], y + DY[d]); if (q?.track && !seen.has(q)) todo.push(q); }
  }
  // перекрёсток едет, только если обе его ленты наши
  for (let more = true; more;) { more = false; for (const t of cross) if (!own.has(t) && [0, 1, 2, 3].every(d => { const v = w.at(t.x + DX[d], t.y + DY[d]); return !v || own.has(v) || cross.includes(v) && wish.has(v) || v.track && v.belt && (v.rot ^ d) & 1; }) && [0, 1, 2, 3].some(d => { const v = w.at(t.x + DX[d], t.y + DY[d]); return v && own.has(v); })) { own.add(t); more = true; } }
  return [...own];
}
const mid = (u: Unit) => ({ x: Math.floor(u.cx), y: Math.floor(u.cy) });
/** Путь от a к b, но никогда не через чужой груз: лучше честно сказать, что связь порвалась. null - не пройти. */
function link(w: Works, a: Unit, b: Unit, belt: string): Row[] | null {
  if (solid(a) && solid(b) && touch(w, a, b)) return [];
  let r = route(w, mid(a), mid(b), { belt, pure: true }); if (r.back) r = route(w, mid(a), mid(b), { belt, pure: true, flip: true }); return r.bad || r.back || !r.near && !r.rows.length ? null : r.rows;
}
/** Что станет с лентами под предметом, которого на полу ещё нет: '' - под ним пусто, join - станок встанет в линию, loose - лента пустая и просто уберётся, cut - порвётся чужая линия, end - груз приедет сюда, а дальше лента оборвётся. */
export function falls(w: Works, id: string, x: number, y: number, rot: number, set = ''): '' | 'join' | 'loose' | 'cut' | 'end' {
  const low = w.below(id, x, y, rot); if (!low.length) return ''; w.fresh(); let out: 'join' | 'loose' | 'cut' | 'end' = 'loose';
  const ways = Object.values(MAKES).filter(m => m.by === id && (set ? m.id === set : m.lvl <= w.p.lvl)).map(m => [Object.keys(m.need), Object.keys(m.gives)].map(l => l.map(k => IDS.get(k)!))), maker = MACHINES[id].group === 'make';
  for (const q of low) { const from = [...up(w, q)]; if (!from.length) continue; const comes = (k: number) => from.some(v => goods(v)?.includes(k) ?? true), want = w.net.want[w.net.tile(q.x, q.y, q.rot)]; if (!maker) { out = 'end'; continue; } if (q.belt && ways.some(([a, b]) => a.some(comes) && b.some(k => want.of[k]))) { if (out === 'loose') out = 'join'; } else return 'cut'; }
  return out;
}
/** Что выйдет из переноса: rows - какие ленты лягут заново, ok и bad - сколько связей протянется и сколько порвётся, cost - во что это обойдётся, no - почему нельзя. Остальное нужно самому переносу. */
export interface Move { rows: Row[]; ok: number; bad: number; cost: number; no: string; gone: Unit[]; back: Row[]; over: Unit[] }
/** Как лягут ленты, если перенести предметы сюда. Завод не трогает: смотрит на цех, каким он стал бы. Сам перенос строит ровно это, поэтому показ и дело не расходятся. */
export function dream(w: Works, units: Unit[], dx: number, dy: number, spin: number, o: { tow: boolean; belt?: string } = { tow: true }): Move {
  w.fresh(); const own = new Set(units), big = units.filter(solid), ropes = o.tow ? strands(w, units).filter(s => !own.has(s.a) || !own.has(s.b)) : [], pairs: [Unit, Unit][] = [], inner: [Unit, Unit][] = [];
  if (o.tow && big.length < 200) for (const u of big) { for (const q of up(w, u)) if (!own.has(q)) pairs.push([q, u]); for (const q of down(w, u)) (own.has(q) ? inner : pairs).push([u, q]); } pairs.push(...inner);
  // перекрёсток, по которому едет ещё и чужой груз, останется лентой: на его место ничего не поставить
  const { gone, back } = clear(w, ropes, own), to = w.shifted(units, dx, dy, spin), loose = new Set([...own, ...gone]), over = landing(w, units, dx, dy, spin, loose), lost = new Set([...gone, ...over]);
  const m: Move = { rows: [], ok: 0, bad: 0, cost: 0, no: '', gone, over, back: back.map(([u, r]): Row => [[w.at(u.x - DX[r], u.y - DY[r]), w.at(u.x + DX[r], u.y + DY[r])].some(q => q?.id === 'fast') ? 'fast' : 'belt', u.x, u.y, r]) };
  if (!w.canShift(units, to, u => lost.has(u))) { m.no = 'Сюда не поставить'; return m; } if (!dx && !dy && !(spin & 3) || !ropes.length && !pairs.length) return m;
  const key = (x: number, y: number) => y * 4096 + x, spot = new Map<number, Unit | undefined>(), twin = new Map<Unit, Unit>(), fill = (u: Unit, v?: Unit) => { for (const [x, y] of cells(u.id, u.x, u.y, u.rot, u.num)) spot.set(key(x, y), v); };
  for (const u of [...units, ...lost]) fill(u); for (const r of m.back) { const u = new Unit(r); fill(u, u); }
  units.forEach((u, i) => { const v: Unit = Object.create(u, { x: { value: to[i].x }, y: { value: to[i].y }, rot: { value: to[i].rot } }); twin.set(u, v); fill(v, v); });
  const z: Works = Object.create(w, { at: { value: (x: number, y: number) => { const k = key(x, y); return spot.has(k) ? spot.get(k) : w.at(x, y); } }, settled: { value: false } }), t = (u: Unit) => twin.get(u) ?? u, holds = (a: Unit, b: Unit) => down(z, t(a)).has(t(b));
  // новая лента может пересечь ту, что легла раньше: на такой клетке останется последнее
  const laid = new Map<number, Row>(), lay = (r: Row[]) => {
    const rows = r.map((q): [number, Row | undefined] => [key(q[1], q[2]), laid.get(key(q[1], q[2]))]), floor: [number, boolean, Unit | undefined][] = [];
    for (const q of r) { const u = new Unit(q); for (const [x, y] of cells(u.id, u.x, u.y, u.rot, u.num)) { const k = key(x, y); floor.push([k, spot.has(k), spot.get(k)]); spot.set(k, u); } laid.set(key(q[1], q[2]), q); }
    return () => { for (const [k, had, u] of floor.reverse()) if (had) spot.set(k, u); else spot.delete(k); for (const [k, q] of rows.reverse()) if (q) laid.set(k, q); else laid.delete(k); };
  };
  for (const s of ropes) { if (lost.has(s.a) || lost.has(s.b) || solid(s.a) && solid(s.b) && holds(s.a, s.b) || s.a.id === 'router' && !s.cells.length && around(t(s.b)).some(c => z.at(c.x, c.y) === t(s.a))) continue; const r = link(z, t(s.a), t(s.b), s.belt); if (r) { lay(r); m.ok++; } else if (!solid(s.a) || !solid(s.b)) m.bad++; }
  for (const [a, b] of pairs) { if (lost.has(a) || lost.has(b) || holds(a, b)) continue; const r = link(z, t(a), t(b), o.belt ?? 'belt'), undo = r && lay(r); if (undo && holds(a, b)) m.ok++; else { undo?.(); m.bad++; } }
  m.rows = [...laid.values()]; m.cost = w.bill([...m.back, ...m.rows], [...lost], own); return m;
}
/** Станок можно опустить прямо на чужую ленту, если он там к месту: по ней едет его сырьё, а на том конце ждут то, что он делает. Тогда клетки под ним уберутся, и он встанет в линию. */
export function landing(w: Works, units: Unit[], dx: number, dy: number, spin: number, skip: Set<Unit>): Unit[] {
  w.fresh(); const big = units.filter(u => u.w > 1), u = big[0], made = u && goods(u), out: Unit[] = []; if (big.length !== 1 || !made?.length) return out; const l = w.shifted(units, dx, dy, spin)[units.indexOf(u)];
  for (const q of w.below(l.id, l.x, l.y, l.rot)) if (!skip.has(q) && !units.includes(q)) { const t = w.net.tile(q.x, q.y); if (!q.belt || !made.some(k => w.net.want[t].of[k]) || ![...up(w, q)].some(v => goods(v)?.some(k => u.node.want.of[k]))) return []; out.push(q); }
  return out;
}
/** Переносит предметы и возвращает им прежних соседей: ленты до них прокладываются заново, ровно так, как показал dream. Не вышло - всё остаётся, как было. */
export function haul(w: Works, units: Unit[], dx: number, dy: number, spin: number, o: { tow: boolean; belt?: string }): { no: string; ok: number; bad: number } {
  const m = dream(w, units, dx, dy, spin, o), not = (no: string) => ({ no, ok: 0, bad: 0 }); if (m.no || !dx && !dy && !(spin & 3)) return not(m.no); if (m.cost > 0 && w.s.gold < m.cost) return not('Не хватает монет на новые ленты');
  w.batch(true); for (const r of m.back) w.place(r[0], r[1], r[2], r[3]!); if (m.gone.length) w.remove(m.gone); if (m.over.length) w.remove(m.over);
  const no = w.shift(units, dx, dy, spin) || (m.rows.length ? w.build(m.rows) : ''); if (no) { w.abandon(); return not(no); }
  w.batch(false); return { no: '', ok: m.ok, bad: m.bad };
}
/** Клетки, которые освободятся, если перенести эти станки: их ленты уйдут вслед за ними. */
export const slack = (w: Works, units: Unit[]) => new Set(clear(w, strands(w, units), new Set(units)).gone);
