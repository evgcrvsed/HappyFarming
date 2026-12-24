// Ветки, снег и листва для деревьев на 16 состояний года. Ствол, ветки и места листьев у дерева всегда одни и те же,
// меняется только то, какие листья видны, какого они размера и цвета, есть ли цветы и сколько лежит снега.
import { smooth, ell, rnd, mix } from './lib.mjs';
import { Pile, obj, sil, silLine, inside, tone, fill, flat, pen, lg, M, n2, pol, lerp, clamp } from './things-kit.mjs';

const RAD = Math.PI / 180;
export const deg = a => { a = ((a % 360) + 360) % 360; return a > 270 ? a - 360 : a; };

// ------------------------------------------------------------ ветки
/** Плавная кривая через точки [x, y, толщина]. */
export function flow(pts, n = 9) {
  const P = i => pts[clamp(i, 0, pts.length - 1)], out = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(u)), t = u - k, [a, b, e, f] = [P(k - 1), P(k), P(k + 1), P(k + 2)];
    out.push([0, 1].map(j => .5 * (2 * b[j] + (e[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * e[j] - f[j]) * t * t + (3 * b[j] - a[j] - 3 * e[j] + f[j]) * t ** 3)).concat(lerp(b[2], e[2], t)));
  }
  return out;
}
/** Рисует все ветки разом: отрезки одной толщины собираются в один контур. size(a, b) возвращает [толщина, сдвиг x, сдвиг y] или null. */
function strokes(list, size, c) {
  const G = new Map();
  for (const p of list) for (let i = 0; i + 1 < p.length; i++) { const r = size(p[i], p[i + 1], i, p); if (!r) continue; const k = Math.round(r[0] * 6) / 6; if (k > 0) G.set(k, (G.get(k) || '') + M([p[i][0] + r[1], p[i][1] + r[2]], [p[i + 1][0] + r[1], p[i + 1][1] + r[2]])); }
  return [...G].sort((a, b) => a[0] - b[0]).map(([w, d]) => pen(d, c, w)).join('');
}
const wide = (a, b) => (a[2] + b[2]) / 2;
export function wood(list, c, { line = .8 } = {}) {
  const s = strokes(list, (a, b) => [wide(a, b) + line, 0, 0], tone(c, -.62)) + strokes(list, (a, b) => [wide(a, b), 0, 0], tone(c, -.3)) + strokes(list, (a, b) => { const w = wide(a, b); return [w * .68, -w * .14, -w * .1]; }, c) + strokes(list, (a, b) => { const w = wide(a, b); return w > .9 ? [w * .26, -w * .27, -w * .16] : null; }, tone(c, .36));
  return obj(s, strokes(list, (a, b) => [wide(a, b) + line, 0, 0], 'currentColor'));
}
/** Ствол с корнями, сужается к макушке. X(y) - где середина ствола на высоте y (y > 0 вверх). */
export function bole(c, { w = 11, top = 70, h = 40, X = () => 0, roots = 1, end = 2 } = {}) {
  const hw = y => w / 2 * (1 + .85 * roots * Math.max(0, 1 - y / (h * .24)) ** 2) * (y < h * .7 ? 1 - .12 * y / h : lerp(1 - .084, end / w, clamp((y - h * .7) / (top - h * .7)) ** .85));
  const N = 13, ys = [...Array(N)].map((_, i) => top * (i / (N - 1)) ** 1.25), edge = (k, dx) => smooth([[X(0) - w * .3 * k + dx, 1.2 * k], ...ys.map(y => [X(y) - hw(y) * k + dx * hw(y) * 2 / w, -y]), ...ys.slice().reverse().map(y => [X(y) + hw(y) * k + dx * hw(y) * 2 / w, -y]), [X(0) + w * .35 * k + dx, 1.4 * k], [X(0) + dx, .4]], true, 7);
  const d = edge(1, 0), g = rnd('bark' + w + h); let b = '';
  for (let i = 0; i < 11; i++) { const u = (g() - .5) * .8, y = g() * h * .85; b += `M${n2(X(y) + u * hw(y) * 2)} ${n2(-y)}q${n2((g() - .5) * 2)} ${n2(-h * .07)} ${n2((g() - .5) * 1.4)} ${n2(-h * (.12 + g() * .08))}`; }
  return obj(`<path d="${d}" fill="${tone(c, -.4)}" stroke="${tone(c, -.66)}" stroke-width=".7"/>` + inside(sil(d), flat(edge(.76, -w * .13), tone(c, -.04)) + flat(edge(.5, -w * .2), tone(c, .14)) + flat(edge(.2, -w * .29), tone(c, .4)) + pen(b, tone(c, -.5), .7, .5)), sil(d) + silLine(d, .7));
}
/**
 * Скелет кроны. S - комья листвы [x, y, радиус], stems - стволы [[x, y, толщина], ...] снизу вверх.
 * К каждому кому идёт ветка от ближайшего удобного места ствола, а в самом коме она рассыпается на прутики до края кроны.
 */
export function skeleton(S, stems, { seed = '', limb = 3.8, cy = -52, n = 7, sq = .9, twig = 1.35 } = {}) {
  const g = rnd('sk' + seed), smoothStems = stems.map(q => flow(q, 24)), out = [];
  S.forEach(([x, y, r], i) => {
    let best, bd = 1e9; for (const q of smoothStems) for (const a of q) { const dx = Math.abs(x - a[0]), rise = a[1] - y, need = 5 + dx * .55, dist = Math.hypot(dx, rise) + Math.max(0, need - rise) * 3; if (dist < bd) { bd = dist; best = a; } }
    const dx = x - best[0], dy = y - best[1], w = Math.min(best[2] * .8, limb * (.7 + r / 45)), side = Math.sign(dx) || 1;
    const L = flow([[best[0], best[1], w], [best[0] + dx * .42 + side * 1.2, best[1] + dy * .3, w * .78], [best[0] + dx * .82, best[1] + dy * .68, w * .55], [x, y + r * .1, twig * 1.3], [x + side * r * .3 * Math.min(1, Math.abs(x) / 16), y - r * .42, twig * .8]], 14), wood = [L], tw = [];
    const out0 = Math.abs(x) < 7 && y > cy - 14 ? 90 : Math.atan2(-(y - cy - 6), x) / RAD, base = lerp(out0, 90, .22), used = new Map(); let best2 = 0;
    for (let k = 0; k < n; k++) {
      const u = n === 1 ? 0 : k / (n - 1) * 2 - 1, a = base + u * 122 + (g() - .5) * 18, len = r * (1.02 - .1 * Math.abs(u) + (g() - .5) * .1), [ex, ey] = pol(a, len), X = x + ex, Y = y + ey * sq, up = Math.abs(u) * r * .1 + 1;
      let f = L[10], fd = 1e9; for (let i = 6; i < 14; i++) { const q = L[i], z = L[i + 1], d = Math.abs(((Math.atan2(-(Y - q[1]), X - q[0]) - Math.atan2(-(z[1] - q[1]), z[0] - q[0])) / RAD + 540) % 360 - 180), v = Math.abs(d - 38) + Math.hypot(X - q[0], Y - q[1]) * 1.1 + (used.get(i) || 0) * 9; if (v < fd) { fd = v; f = q; best2 = i; } } used.set(best2, (used.get(best2) || 0) + 1);
      const T = flow([[f[0], f[1], twig], [lerp(f[0], X, .5) + (g() - .5) * 1.4, lerp(f[1], Y, .5) - up, twig * .74], [X, Y, twig * .4]], 6); wood.push(T); tw.push(...T);
      for (const [t, s] of [[2, k % 2 ? 1 : -1], [4, k % 2 ? -1 : 1]]) { const b = T[t], q = Math.atan2(-(T[t + 1][1] - b[1]), T[t + 1][0] - b[0]) / RAD + s * (30 + g() * 16), l = r * (t === 2 ? .5 : .36), [qx, qy] = pol(q, l, b[0], b[1]); const Z = flow([[b[0], b[1], twig * .56], [lerp(b[0], qx, .5), lerp(b[1], qy, .5) - .5, twig * .44], [qx, qy, twig * .3]], 3); wood.push(Z); tw.push(...Z.slice(1)); }
    }
    out.push({ wood, tw, tips: wood.slice(1).map(q => q.at(-1)) });
  });
  return out;
}

// ------------------------------------------------------------ снег
export const SNOW = { shade: '#a7b6dc', body: '#e8eefb', light: '#ffffff' };
/** Снег на ветках. k - толщина (1 тонкий, 3 шапки), patch - доля веток, с которых он сошёл. */
export function snowWood(list, k, { seed = '', patch = 0 } = {}) {
  const g = rnd('snow' + seed), rows = list.map(p => { const f = g() * 9, q = .8 + g() * .5; return p.map((_, i) => { const v = Math.sin(i * q + f); return patch ? clamp((v - patch) * 3 + .2, 0, 1.15) : .82 + .3 * v; }); }), at = new Map(list.map((p, i) => [p, rows[i]]));
  const rad = (a, b, i, p) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = wide(a, b), h = Math.abs(b[0] - a[0]) / l, v = k * (w > 2.4 ? Math.max(0, h * 1.25 - .3) : .24 + .76 * h) * Math.min(1, .42 + w * .3) * at.get(p)[i] * .62; return v > .16 ? [v, w] : null; };
  const pass = (f, c) => strokes(list, (a, b, i, p) => { const r = rad(a, b, i, p); return r && f(r[0], r[1]); }, c), under = (r, w) => [r * 2 + .7, .1, -(w / 2 + r * .3) + .3];
  return obj(pass(under, SNOW.shade) + pass((r, w) => [r * 2, 0, -(w / 2 + r * .3)], SNOW.body) + pass((r, w) => [r * 1.15, -r * .16, -(w / 2 + r * .3) - r * .3], SNOW.light), pass(under, 'currentColor'));
}
/** Подушка снега на ветке: широкая, с мягкими боками. */
export const pillow = (x, y, r, g) => { const q = .8 + g() * .3; return [[x - r * q, y + r * .3, r * .62], [x + r * q * 1.05, y + r * .34, r * .6], [x - r * .42, y + r * .06, r * .84], [x + r * .46, y + r * .1, r * .82], [x, y - r * .12, r * .9]]; };
/** Пухлая снежная шапка из слитых кругов [x, y, радиус]. */
export function drift(list) {
  const c = (f, col) => `<path d="${list.map(f).join('')}" fill="${col}"/>`, u = ([x, y, r, q = 1]) => ell(x + .15, y + .5, r + .35, r * .92 * q + .35);
  return obj(c(u, SNOW.shade) + c(([x, y, r, q = 1]) => ell(x, y, r, r * .92 * q), SNOW.body) + c(([x, y, r, q = 1]) => ell(x - r * .13, y - r * .16 * q, r * .74, r * .66 * q), SNOW.light), c(u, 'currentColor'));
}
/** Снег на коме листвы: k 1 тонкий, 2 подтаявший, 3 толстые подушки. Возвращает кучки от дальней к ближней, между ними видна листва. */
export function snowClump(x, y, r, k, seed, sq = .9) {
  const g = rnd('cap' + seed), out = [], row = (list, size, flat) => { const L = []; for (const [a, d] of list) { const q = pol(a + (g() - .5) * 12, r * d), s = r * size * (.8 + g() * .4); L.push(...pillow(x + q[0], y + q[1] * sq - s * .3, s, g).map(([X, Y, R]) => [X, y + q[1] * sq + (Y - y - q[1] * sq) * flat, R, flat])); } if (L.length) out.push(drift(L)); };
  if (k === 3) { row([[158, .82], [122, .78], [88, .8], [54, .78], [22, .82]], .235, .82); row([[150, .42], [84, .3], [28, .44]], .25, .82); row([[214, .5], [322, .5]], .17, .8); }
  else if (k === 1) { row([[146, .86], [112, .86], [74, .88], [38, .86]].filter(() => g() < .8), .13, .62); row([[128, .42], [48, .44]].filter(() => g() < .7), .12, .6); }
  else { row([[140, .82], [98, .8], [50, .82]].filter(() => g() < .72), .19, .8); row([[140, .36], [40, .4]].filter(() => g() < .5), .16, .78); }
  return out;
}

// ------------------------------------------------------------ листва
/** Места листьев в каждом коме: кольцами от края к середине, как в things-trees. rank - очередь опадания (0 падает первым), q и h - случайные числа для цвета. */
export function foliage(S, sk, { len = 8.5, n = 1, seed = '', sq = .9, rings = [[.82, 15, .34], [.58, 11, .3], [.34, 7, .28], [.1, 3, .26]] } = {}) {
  const all = [], out = S.map(([x, y, r], ci) => {
    const g = rnd('cl' + seed + ci + x + ',' + y), base = smooth([...Array(9)].map((_, i) => { const q = pol(i * 40 + g() * 20, r * (.8 + g() * .1), x, y); return [q[0], y + (q[1] - y) * sq]; })), L = [];
    for (const [t, m, s] of rings) { const k = Math.round(m * n * Math.sqrt(r / 16)), R = [];
      for (let i = 0; i < k; i++) { const a = (i + g() * .5) / k * 360 + t * 90, [ux, uy] = pol(a, 1); R.push({ x: x + ux * (r * t - len * .3), y: y + (uy * (r * t - len * .3) - (1 - t) * r * .22) * sq, a: deg(a + (g() - .5) * 26), len: len * (.88 + g() * .24), lit: (-ux * .4 - uy * .8) * (.26 + t * .28) + (1 - t) * .12 + (g() - .5) * .09, t, s, q: g(), h: g(), fall: g() * .8 + (1 - t) * .2 }); }
      R.sort((a, b) => a.y - b.y); L.push(...R); }
    for (const f of L) { let b, bd = 1e9; for (const p of sk?.[ci]?.tw || []) { const d = (p[0] - f.x) ** 2 + (p[1] - f.y) ** 2; if (d < bd) { bd = d; b = p; } } f.bx = b ? b[0] : f.x; f.by = b ? b[1] : f.y; all.push(f); }
    return { x, y, r, base, L };
  });
  all.sort((a, b) => a.fall - b.fall).forEach((f, i) => { f.rank = i / all.length; });
  return out;
}
/** Подложка между комьями, чтобы в щелях не копилась темнота. */
export const filler = (S, c) => { let d = ''; S.forEach(([x, y, r], i) => S.slice(i + 1).forEach(([X, Y, R]) => { const q = Math.hypot(X - x, Y - y), m = Math.min(r, R); if (q < (r + R) * .92) { const v = Math.sqrt(m * m - q * q / 4); d += ell((x + X) / 2, (y + Y) / 2, v * .98 + 1.4, v * .9 + 1.4); } })); return obj(flat(d, c), sil(d)); };
