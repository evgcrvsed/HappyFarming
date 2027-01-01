// Проверка сети лент: скорость, повороты, кольца, мосты, развилки, перекрёстки и сотни случайных сетей, в которых ничего не должно пропасть.
import { crossed, Net, slot, TICK, Want, NEED, OPEN, type Fork, type Gate, type Tile, DX, DY } from '../shared/belts.ts';
let bad = 0, n = 0; const ok = (t: string, v: boolean, x?: unknown) => { n++; if (!v) { bad++; console.log('НЕ ТАК:', t, x ?? ''); } };
const run = (x: number, y: number, rot: number, len: number, slow = true): Tile[] => Array.from({ length: len }, (_, i) => ({ x: x + DX[rot] * i, y: y + DY[rot] * i, rot, slow, kind: 'belt', of: null, part: 0 }));
const router = (x: number, y: number): Tile[] => [{ x, y, rot: 0, slow: false, kind: 'router', of: null, part: 0 }], cross = (x: number, y: number, rot = 0): Tile[] => [0, 1].map(part => ({ x, y, rot: crossed(rot, part), slow: false, kind: 'cross', of: null, part }));
const bridge = (x: number, y: number, rot: number, len: number): Tile[] => Array.from({ length: len + 1 }, (_, i) => ({ x: x + DX[rot] * i, y: y + DY[rot] * i, rot, slow: false, kind: i ? i === len ? 'rise' : 'dark' : 'dive', of: null, part: i }));
/** Кто берёт груз: всё подряд или только эти товары, и не больше стольких. */
const ANY = Want.make(() => OPEN), only = (...l: number[]) => Want.make(k => l.includes(k) ? NEED : 0), sink = (got: number[], want = ANY, cap = Infinity): Gate => ({ want, pass: k => got.length < cap && want.of[k] ? (got.push(k), true) : false });
const at = (o: Record<string, Gate>) => (x: number, y: number) => o[`${x},${y}`] ?? null, plain = (): Fork => ({ mode: 0, only: 0 }), none = () => null;
const count = (w: Net) => w.item.reduce((a, b) => a + +!!b, 0), sort = (a: number[]) => [...new Set(a)].sort().join();
const go = (w: Net, ticks: number, t0 = 0, each?: (t: number) => void) => { for (let t = t0 + 1; t <= t0 + ticks; t++) { each?.(t); w.step(t, t % 2 === 0); } return t0 + ticks; };
const feed = (w: Net, tile: number, k: number | ((lane: number, t: number) => number)) => (t: number) => { for (const l of [0, 1]) if (!w.item[slot(tile, l, 0)]) w.drop(slot(tile, l, 0), typeof k === 'number' ? k : k(l, t)); };
{ // прямая: скорость 2 клетки в секунду, 8 штук в секунду
  const got: number[] = [], w = new Net(run(0, 0, 0, 10), at({ '10,0': sink(got) }), plain); w.drop(slot(0, 0, 0), 5); let when = 0; go(w, 200, 0, t => { if (got.length && !when) when = t; }); ok('проехал 10 клеток за 5 с', Math.abs(when * TICK - 5) < .5, when * TICK);
  got.length = 0; go(w, 800, 200, feed(w, 0, 3)); ok('8 штук в секунду', Math.abs(got.length / 100 - 8) < .4, got.length / 100);
}
{ // поворот, боковой подъезд, полная лента двигается вся разом
  const w = new Net([...run(0, 0, 0, 3), ...run(3, 0, 1, 4)], none, plain); ok('поворот', w.bend[3] === 0 && w.bend[4] === -1, [...w.bend]); ok('внутренний ряд короче', w.skip[slot(3, 1, 0)] === 1 && !w.skip[slot(3, 0, 0)]);
  go(w, 400, 0, feed(w, 0, 3)); ok('забилась полностью', count(w) === 7 * 4 - 1, count(w));
  const s = new Net([...run(0, 1, 0, 6), ...run(2, 3, 3, 2)], none, plain); s.drop(slot(6, 0, 0), 1); s.drop(slot(6, 1, 0), 2); go(s, 40);
  const lanes = [0, 1].map(l => Array.from({ length: 12 }, (_, i) => s.item[slot(i >> 1, l, i & 1)]).filter(Boolean)); ok('сбоку только ближний ряд', !lanes[0].length && lanes[1].length === 2, lanes);
}
{ // кольцо полное и неполное
  const ring = [...run(0, 0, 0, 4), ...run(4, 0, 1, 4), ...run(4, 4, 2, 4), ...run(0, 4, 3, 4)], w = new Net(ring, none, plain);
  for (let i = 0; i < w.item.length; i++) if (!w.skip[i]) w.item[i] = 1 + i % 7; const was = count(w), before = [...w.item].join(); go(w, 20); ok('полное кольцо крутится и ничего не теряет', count(w) === was && [...w.item].join() !== before, [count(w), was]);
  w.item[slot(3, 0, 0)] = 0; go(w, 200, 20); ok('кольцо с дыркой тоже', count(w) === was - 1);
}
{ // мост над чужой лентой
  const got: number[] = [], w = new Net([...run(0, 0, 0, 2), ...bridge(2, 0, 0, 3), ...run(6, 0, 0, 2), ...run(3, -2, 1, 5)], at({ '8,0': sink(got) }), plain), under = w.tile(3, 0); w.drop(slot(0, 0, 0), 7); w.drop(slot(0, 1, 0), 8); w.drop(slot(under, 0, 0), 9); go(w, 100); ok('мост над лентой', sort(got) === '7,8' && w.item.includes(9), got);
}
{ // перекрёсток: оба потока насквозь, во все стороны и два подряд
  for (const [d, e] of [[0, 1], [0, 3], [2, 1], [2, 3]]) { const a: number[] = [], b: number[] = [], sx = d ? 6 : 0, sy = e === 1 ? 0 : 6, w = new Net([...run(sx, 3, d, 3), ...cross(3, 3), ...run(3 + DX[d], 3, d, 3), ...run(3, sy, e, 3), ...run(3, 3 + DY[e], e, 3)], at({ [`${d ? -1 : 7},3`]: sink(a), [`3,${e === 1 ? 7 : -1}`]: sink(b) }), plain), A = w.tile(sx, 3), B = w.tile(3, sy); go(w, 400, 0, t => { feed(w, A, 1)(t); feed(w, B, 2)(t); }); ok(`перекрёсток ${d}${e}`, sort(a) === '1' && sort(b) === '2' && a.length > 340 && b.length > 340, [a.length, b.length]); }
  const a: number[] = [], b: number[] = [], c: number[] = [], w = new Net([...run(0, 3, 0, 3), ...cross(3, 3), ...cross(4, 3), ...run(5, 3, 0, 2), ...run(3, 0, 1, 3), ...run(3, 4, 1, 2), ...run(4, 6, 3, 3), ...run(4, 2, 3, 2)], at({ '7,3': sink(a), '3,6': sink(b), '4,0': sink(c) }), plain); go(w, 400, 0, t => { feed(w, w.tile(0, 3), 1)(t); feed(w, w.tile(3, 0), 2)(t); feed(w, w.tile(4, 6), 3)(t); }); ok('два перекрёстка подряд', sort(a) === '1' && sort(b) === '2' && sort(c) === '3' && Math.min(a.length, b.length, c.length) > 300, [a.length, b.length, c.length]);
}
{ // между двумя развилками перекрёсток едет туда, куда его поставили
  for (const rot of [0, 1]) { const a: number[] = [], w = new Net([...run(0, 0, 0, 2), ...router(2, 0), ...cross(3, 0, rot), ...router(4, 0), ...run(5, 0, 0, 2)], at({ '7,0': sink(a) }), plain); go(w, 200, 0, feed(w, 0, 1)); ok(`перекрёсток помнит сторону ${rot}`, rot ? !a.length : a.length > 100, a.length); }
}
{ // развилка: поровну, каждому своё, сначала станку, сначала прямо, отобранный товар, никуда назад
  const make = (A: Gate, B: Gate, C: Gate | null = null, set = plain()) => new Net([...run(0, 3, 0, 3), ...router(3, 3), ...run(4, 3, 0, 3), ...run(3, 4, 1, 3), ...run(3, 2, 3, 2)], at({ '7,3': A, '3,7': B, ...(C ? { '3,0': C } : {}) }), () => set), box = () => [[], [], []] as number[][];
  let g = box(), w = make(sink(g[0]), sink(g[1]), sink(g[2])); go(w, 900, 0, feed(w, 0, 1)); ok('поровну на троих', g.every(q => Math.abs(q.length - 275) < 20), g.map(q => q.length));
  g = box(); w = make(sink(g[0], only(1)), sink(g[1], only(2))); go(w, 800, 0, feed(w, 0, l => 1 + l)); ok('каждому своё', sort(g[0]) === '1' && sort(g[1]) === '2' && g[0].length > 350 && g[1].length > 350, g.map(q => q.length));
  g = box(); w = make(sink(g[0], only(1, 2)), sink(g[1])); go(w, 800, 0, feed(w, 0, (_, t) => 1 + (t >> 1) % 3)); ok('станку нужное, остальное в продажу', !g[0].includes(3) && g[1].includes(3) && g[0].length > g[1].length, g.map(q => q.length));
  g = box(); w = make(sink(g[0], only(1), 40), sink(g[1])); go(w, 800, 0, feed(w, 0, 1)); ok('станок сыт: дальше в продажу', g[0].length === 40 && g[1].length > 600, g.map(q => q.length));
  g = box(); w = make(sink(g[0], ANY, 60), sink(g[1]), sink(g[2]), { mode: 1, only: 0 }); go(w, 800, 0, feed(w, 0, 1)); ok('сначала прямо, потом в стороны поровну', g[0].length === 60 && Math.abs(g[1].length - g[2].length) < 12 && g[1].length > 250, g.map(q => q.length));
  g = box(); w = make(sink(g[0]), sink(g[1]), null, { mode: 2, only: 5 }); go(w, 800, 0, feed(w, 0, (_, t) => t % 6 < 2 ? 5 : 6)); ok('отобранный прямо, остальное вбок', sort(g[0]) === '5' && sort(g[1]) === '6' && g[0].length > 100, g.map(q => q.length));
  g = box(); w = make(sink(g[0]), sink(g[1]), null, { mode: 3, only: 5 }); go(w, 800, 0, feed(w, 0, (_, t) => t % 6 < 2 ? 5 : 6)); ok('и наоборот', sort(g[0]) === '6' && sort(g[1]) === '5', g.map(q => q.length));
  const a: number[] = [], b: number[] = [], z = new Net([...run(0, 0, 0, 2), ...router(2, 0), ...router(3, 0), ...router(4, 0), ...run(5, 0, 0, 2)], at({ '7,0': sink(a), '3,1': sink(b, only(2)) }), plain); go(z, 800, 0, feed(z, 0, l => 1 + l)); ok('развилки подряд груз назад не гоняют', a.length + b.length > 700 && sort(b) === '2' && a.filter(k => k === 1).length > 350, [a.length, b.length]);
}
{ // груз знает, что впереди: туда, где он не нужен, ни развилка, ни сосед его не отдадут, а лента без конца просто копит
  const got: number[] = [], w = new Net([...run(0, 0, 0, 3), ...router(3, 0), ...run(4, 0, 0, 2), ...run(3, 1, 1, 2)], at({ '6,0': sink(got, only(4)) }), plain); ok('видно с начала ленты', w.want[0].of[4] === (NEED | 8) && w.want[4].of[4] === NEED && !w.want[4].of[5], [w.want[0].of[4], w.want[4].of[4]]);
  go(w, 400, 0, feed(w, 0, 5)); ok('ненужное ушло на ленту без конца', !got.length && w.item[slot(w.tile(3, 2), 0, 1)] === 5); const p = new Net(run(0, 0, 0, 3), at({ '3,0': { want: only(1, 2), picky: true, pass: k => k === 2 && !!got.push(k) } }), plain); p.drop(slot(2, 0, 1), 1); p.drop(slot(2, 0, 0), 2); go(p, 6); ok('станок достал нужное из-за чужой спины', got.join() === '2' && p.item[slot(2, 0, 1)] === 1);
}
{ // быстрая и обычная рядом
  const a: number[] = [], w = new Net([...run(0, 0, 0, 4, false), ...run(4, 0, 0, 4)], at({ '8,0': sink(a) }), plain); go(w, 800, 0, feed(w, 0, 3)); ok('обычная тормозит быструю', Math.abs(a.length / 100 - 8) < .6, a.length / 100);
  const b: number[] = [], f = new Net(run(0, 0, 0, 40, false), at({ '40,0': sink(b) }), plain); f.item.fill(1); go(f, 40); ok('быстрая 16 в секунду', Math.abs(b.length / 5 - 16) < 1, b.length / 5);
}
{ // один и тот же боковой подъезд во всех поворотах и зеркально: главный ход всегда первый
  const got: string[] = [];
  for (const mirror of [0, 1]) for (let r = 0; r < 4; r++) for (const flip of [0, 1]) {
    const turn = (x: number, y: number) => { if (mirror) y = -y; for (let i = 0; i < r; i++) [x, y] = [-y, x]; return [x + 50, y + 50]; }, dir = (d: number) => { if (mirror && d & 1) d = (d + 2) & 3; return (d + r) & 3; };
    let t: Tile[] = [...run(0, 0, 0, 12), ...run(6, 6, 3, 6)].map(q => { const [x, y] = turn(q.x, q.y); return { ...q, x, y, rot: dir(q.rot) }; }); if (flip) t = t.reverse();
    const seen: number[] = [], w = new Net(t, at({ [turn(12, 0).join()]: sink(seen) }), plain), a = turn(0, 0), b = turn(6, 6), A = w.tile(a[0], a[1]), B = w.tile(b[0], b[1]);
    go(w, 1600, 0, () => { for (const l of [0, 1]) { if (!w.item[slot(A, l, 0)]) w.drop(slot(A, l, 0), 1); if (!w.item[slot(A, l, 1)]) w.drop(slot(A, l, 1), 1); if (!w.item[slot(B, l, 0)]) w.drop(slot(B, l, 0), 2); } }); got.push([1, 2].map(k => seen.filter(q => q === k).length).join(':'));
  }
  ok('подъезд одинаков во всех поворотах', new Set(got).size === 1 && +got[0].split(':')[0] > 1500, [...new Set(got)]);
}
{ // случайные сети с кольцами, развилками, перекрёстками и мостами: ничего не теряется, не двоится и не прыгает через место
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, int = (n: number) => Math.floor(rnd() * n); let rings = 0, lazy = 0, forks = 0, wrong = 0;
  for (let g = 0; g < 1800; g++) {
    const W = 7, used = new Set<number>(), t: Tile[] = [], busy = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= W || used.has(y * W + x);
    for (let i = 0; i < 46; i++) {
      const x = int(W), y = int(W), rot = int(4), q = rnd(); if (busy(x, y)) continue; if (q < .12) { used.add(y * W + x); t.push(...router(x, y)); forks++; } else if (q < .2) { used.add(y * W + x); t.push(...cross(x, y, rot)); }
      else if (q < .28) { const n = 2 + int(3), ex = x + DX[rot] * n, ey = y + DY[rot] * n; if (busy(ex, ey)) continue; used.add(y * W + x); used.add(ey * W + ex); t.push(...bridge(x, y, rot, n)); } else { used.add(y * W + x); t.push(...run(x, y, rot, 1, rnd() < .5)); }
    }
    const spots = [int(W * W), int(W * W)].filter(s => !used.has(s)), wants = [ANY, only(1), only(2, 3)]; let out = 0; const doors = Object.fromEntries(spots.map(s => { const want = wants[int(3)]; return [`${s % W},${Math.floor(s / W)}`, { want, pass: (k: number) => { if (!want.of[k]) return false; out++; return true; } } as Gate]; }));
    const w = new Net(t, at(doors), () => ({ mode: int(4), only: 1 + int(3) })), ring = (w as unknown as { ring: Uint8Array }).ring; if (ring.includes(1)) rings++;
    const fill = rnd(); for (let s = 0; s < w.item.length; s++) if (!w.skip[s] && rnd() < fill) w.item[s] = 1 + int(3); const was = count(w);
    for (let k = 1; k <= 60; k++) { const old = [...w.item]; w.step(k, k % 2 === 0); if (count(w) + out !== was) { ok('груз сохраняется', false, [g, k, count(w), out, was]); break; }
      for (let s = 0; s < w.item.length; s++) if (w.item[s] && w.at[s] === k) { const f = w.from[s]; if (f < 0 || old[f] !== w.item[s]) { ok('груз едет по одному месту', false, [g, k, s]); break; } if (w.tiles[f >> 2].kind === 'router' && f >> 2 !== s >> 2 && !w.want[s >> 2].of[w.item[s]]) wrong++; }
      const priv = w as unknown as { to: Int32Array; what: Uint8Array; first: Int32Array }; for (let s = 0; s < w.item.length; s++) if (w.item[s] && w.at[s] !== k && priv.what[s] === 0 && !w.item[priv.to[s]] && (k % 2 === 0 || !w.heavy[s] && !w.heavy[priv.to[s]]) && priv.first[s] < 0) lazy++; }
  }
  ok('колец и развилок в проверке много', rings > 60 && forks > 3000, [rings, forks]); ok('никто не стоит перед пустым местом', !lazy, lazy); ok('развилка не шлёт туда, где не нужно', !wrong, wrong);
}
{ // полное кольцо с развилкой разгружается целиком
  const got: number[] = [], w = new Net([...run(0, 0, 0, 5), ...run(5, 0, 1, 2), ...router(5, 2), ...run(5, 3, 1, 1), ...run(5, 4, 2, 5), ...run(0, 4, 3, 4), ...run(6, 2, 0, 2)], at({ '8,2': sink(got, only(2)) }), plain); let put = 0;
  for (let s = 0; s < w.item.length; s++) if (!w.skip[s] && w.tiles[s >> 2].x < 6) { w.item[s] = 2; put++; } go(w, 600); ok('с полного кольца съехало всё', got.length === put && sort(got) === '2', [got.length, put]);
}
{ // скорость счёта
  const t: Tile[] = [], gates: Record<string, Gate> = {}; for (let y = 0; y < 100; y++) { t.push(...run(0, y, 0, 300)); gates[`300,${y}`] = { want: ANY, pass: () => true }; } let a = performance.now(); const w = new Net(t, at(gates), plain); console.log('30000 клеток: сборка', Math.round(performance.now() - a), 'мс'); for (let i = 0; i < w.item.length; i++) w.item[i] = 1;
  a = performance.now(); go(w, 2400); console.log('300 секунд игры:', Math.round(performance.now() - a), 'мс');
}
console.log(bad ? `Ленты: ошибок ${bad} из ${n}` : `Ленты: всё верно, ${n} проверок`); if (bad) process.exit(1);
