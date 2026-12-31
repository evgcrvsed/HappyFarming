// Поиск пути фермера: обходит деревья, животных и постройки, по траве идёт охотнее, чем по грядкам.
import type { Farm, Obj } from './farm.ts';

export interface Pt { x: number; y: number }
export const MARGIN = 9;                       // сколько полуклеток вокруг участка доступно для прогулок

/** Где за верхним краем участка стоит завод: левая клетка. */
export const plantX = (n: number) => Math.round(n * .3) - 1;
export const atPlant = (n: number, x: number, y: number) => { const a = plantX(n); return y >= -7 && y < -3 && x >= a && x < a + 5; };
/** Цена шага по клетке; 0 - пройти нельзя. */
export function cost(f: Farm, x: number, y: number): number {
  const n = f.n;
  if (x < -MARGIN || y < -MARGIN || x >= n + MARGIN || y >= n + MARGIN) return 0;
  if (x < 0 && y < 0) return 0;                // здесь стоит домик
  if (y < 0 && atPlant(n, x, y)) return 0;
  const o = f.at(x, y);
  if (!o) return 1;
  if (o.kind === 'plot') return 1.9;
  return o.kind === 'decor' && o.id === 'path' ? .75 : 0;
}

/** Путь из точки в одну из целей (центры клеток). Если дойти нельзя, ведёт в ближайшее доступное место. */
export function findPath(f: Farm, from: Pt, goals: Pt[]): Pt[] {
  const S = f.n + MARGIN * 2, id = (x: number, y: number) => (y + MARGIN) * S + x + MARGIN;
  const inside = (v: number) => Math.max(-MARGIN, Math.min(f.n + MARGIN - 1, Math.floor(v)));
  const sx = inside(from.x), sy = inside(from.y);
  const goal = new Set<number>();
  for (const g of goals) goal.add(id(inside(g.x), inside(g.y)));
  const h = (x: number, y: number) => {
    let best = 1e9;
    for (const g of goals) { const dx = Math.abs(g.x - x - .5), dy = Math.abs(g.y - y - .5); best = Math.min(best, Math.max(dx, dy) + .414 * Math.min(dx, dy)); }
    return best;
  };
  const N = S * S, dist = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  const heap: [number, number][] = [];         // [оценка, клетка]
  const push = (k: number, v: number) => {
    let i = heap.push([k, v]) - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= k) break; heap[i] = heap[p]; i = p; }
    heap[i] = [k, v];
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      let i = 0;
      for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[i] = heap[c]; i = c; }
      heap[i] = last;
    }
    return top;
  };
  const start = id(sx, sy);
  dist[start] = 0;
  push(h(sx, sy) * .75, start);
  let near = start, nearH = h(sx, sy), end = -1;
  while (heap.length) {
    const [, v] = pop();
    if (done[v]) continue;
    done[v] = 1;
    const x = v % S - MARGIN, y = Math.floor(v / S) - MARGIN;
    if (goal.has(v)) { end = v; break; }
    const hv = h(x, y);
    if (hv < nearH - 1e-6) { nearH = hv; near = v; }
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy, c = cost(f, nx, ny);
      if (!c || dx && dy && (!cost(f, nx, y) || !cost(f, x, ny))) continue;      // углы не срезаем
      const w = id(nx, ny), d = dist[v] + c * (dx && dy ? 1.414 : 1);
      if (d < dist[w] - 1e-6) { dist[w] = d; prev[w] = v; push(d + h(nx, ny) * .75, w); }
    }
  }
  const cells: Pt[] = [];
  for (let v = end >= 0 ? end : near; v >= 0; v = prev[v]) cells.push({ x: v % S - MARGIN + .5, y: Math.floor(v / S) - MARGIN + .5 });
  cells.reverse();
  // спрямляем ступеньки там, где по прямой ничего не мешает и дорога не хуже
  const out: Pt[] = [];
  let i = 0;
  let cur: Pt = { x: from.x, y: from.y };
  while (i < cells.length - 1) {
    let j = cells.length - 1;
    while (j > i + 1 && !clear(f, cur, cells[j], cells, i, j)) j--;
    cur = cells[j]; out.push(cur); i = j;
  }
  if (end >= 0) {
    const g = goals.find(g => inside(g.x) === cells[cells.length - 1].x - .5 && inside(g.y) === cells[cells.length - 1].y - .5);
    if (g) { if (out.length) out[out.length - 1] = { x: g.x, y: g.y }; else out.push({ x: g.x, y: g.y }); }
  }
  return out;
}

function clear(f: Farm, a: Pt, b: Pt, cells: Pt[], i: number, j: number): boolean {
  let worst = 0;
  for (let k = i; k <= j; k++) worst = Math.max(worst, cost(f, Math.floor(cells[k].x), Math.floor(cells[k].y)));
  const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d / .2);
  for (let k = 1; k < n; k++) {
    const x = a.x + (b.x - a.x) * k / n, y = a.y + (b.y - a.y) * k / n;
    for (const [ox, oy] of [[-.24, 0], [.24, 0], [0, -.24], [0, .24]]) {
      const c = cost(f, Math.floor(x + ox), Math.floor(y + oy));
      if (!c || c > worst + .01) return false;
    }
  }
  return true;
}

/** Где встать, чтобы работать с предметом: точки вокруг него. */
export function standPoints(f: Farm, o: { x: number; y: number; w: number; h: number }, plot: boolean): Pt[] {
  const out: Pt[] = [], put = (x: number, y: number) => { if (cost(f, Math.floor(x), Math.floor(y))) out.push({ x, y }); };
  if (plot) {
    const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
    put(cx, o.y - .3); put(cx, o.y + o.h + .3); put(o.x - .3, cy); put(o.x + o.w + .3, cy);
    return out.length ? out : [{ x: cx, y: cy }];
  }
  for (let i = 0; i < o.w; i++) { put(o.x + i + .5, o.y - .5); put(o.x + i + .5, o.y + o.h + .5); }
  for (let j = 0; j < o.h; j++) { put(o.x - .5, o.y + j + .5); put(o.x + o.w + .5, o.y + j + .5); }
  return out.length ? out : [{ x: o.x + o.w / 2, y: o.y + o.h / 2 }];
}
export type { Obj };
