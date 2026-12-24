// Временные картинки: 37 растений в четырёх стадиях и четыре засохших.
// Каждое растение это функция от стадии: 0 ростки, 1 молодое, 2 взрослое без урожая, 3 созревшее.
// Вместо номера можно передать рост { k, n, lf, bloom, fruit, ripe, step }: так new-crops.mjs рисует 16 плавных шагов.
import { smooth, ell, rnd, rgb, hex } from './lib.mjs';
import { Pile, obj, sil, silLine, at, join, inside, ink, sphere, shine, tone, vary, blade, palm, WILT, LOBES, tube, horn, fill, flat, pen, lg, M, open, n2, pol, lerp, PROF } from './things-kit.mjs';
import * as F from './things-fruit.mjs';

const G = [.36, .64, .96, 1]; // рост по стадиям
// ------------------------------------------------------------ плавный рост
const num = s => typeof s === 'number';
const kOf = (s, list) => num(s) ? list[s] : s.k * (list[3] > .9 ? 1 : list[3]);
const grown = s => !num(s) || s > 1;                       // взрослая форма куста: и в старых стадиях 2-3, и во всех плавных шагах
/** Листья появляются по одному: у каждого своя очередь, новый лист вырастает от нуля до полного размера. */
export const sizeOf = (i, n, ri = 0) => { const r = (i * .618 + ri * .37) % 1 * .84; return n >= 1 ? 1 : Math.min(1, Math.max(0, (n - r) / .16)); };
const thin = (list, s, q = 1) => num(s) ? list.map(v => [v, 1]) : list.map((v, i) => [v, sizeOf(i, s.n, q)]).filter(v => v[1] > .25);
/** То же, но по порядку key: сначала появляются листья с меньшим числом (обычно середина куста). */
const thinBy = (list, s, key) => { if (num(s)) return list.map(v => [v, 1]); const rank = list.map((v, i) => [key(v), i]).sort((a, b) => a[0] - b[0]).map(v => v[1]); return list.map((v, i) => { const r = rank.indexOf(i) / list.length * .84; return [v, s.n >= 1 ? 1 : Math.min(1, Math.max(0, (s.n - r) / .16))]; }).filter(v => v[1] > .25); };
const up90 = v => Math.abs(v[0] - 90);
let NOW = null;                                            // какой шаг рисуется сейчас
const lum = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255); return v[0] * .3 + v[1] * .55 + v[2] * .15; };
/** Перекраска по яркости: t = 1 предмет цвета to, t = 0 свой цвет. c0 - главный цвет предмета. */
export function dye(o, c0, to, t) {
  if (t < .02) return o;
  const id = 'dye' + (++dyes), L = Math.max(.12, lum(c0)), w = [.3, .55, .15], v = [1, 3, 5].map(i => parseInt(to.slice(i, i + 2), 16) / 255);
  const rows = v.map((q, r) => [0, 1, 2].map(j => (t * q / L * w[j] + (r === j ? 1 - t : 0)).toFixed(3)).join(' ') + ' 0 0').join(' ');
  return obj(`<defs><filter id="${id}" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${rows} 0 0 0 1 0"/></filter></defs><g filter="url(#${id})">${o.s}</g>`, o.m);
}
let dyes = 0;
/** Урожай на своём месте: пока растёт, он меньше (цвет незрелого задаёт F.RAW). x, y - точка, от которой он растёт. */
const crop1 = (o, x = 0, y = 0) => { const f = NOW?.fruit ?? 1; return f < 1 ? at(at(at(o, -x, -y), 0, 0, { k: f }), x, y) : o; };
/** Бутоны и цветы: шаг 11 мелкие зелёные, 12 толстые, 13 виден цвет, 14 первые раскрываются, 15 почти все, 16 пышный куст. spots: [x, y, размер] */
function heads(p, s, spots, { bud, flower, c, early = false, budY = 0, sh = .34, lean = .5, order = spots.map((q, i) => (i * .618) % 1) }) {
  const st = s.step;
  spots.forEach((q, i) => {
    const [x, y, r = 1] = q, open = st >= 16 ? 1 : st === 15 ? (order[i] < .7 ? .92 : .62) : st === 14 ? (order[i] < .4 ? .62 : 0) : 0;
    if (open) p.add(at(flower(r, i), x, y, { k: open, r: x * lean }), sh, .5, 1.4);
    else if (early && st < 13) p.add(at(greenBud(), x * .95, y * .95 + budY, { k: st === 11 ? 1.05 : 1.6, r: x * lean }), .28, .4, 1);
    else { const b = { 11: .62, 12: .9, 13: 1, 14: 1.06 }[st] || 1; p.add(at(dye(bud(r, i), c, '#9ccb62', st < 12 ? 1 : st < 13 ? .9 : st < 14 ? .3 : 0), x * .95, y * .95 + budY, { k: b, r: x * lean }), .28, .4, 1); }
  });
}
/** Смесь двух цветов. */
const blend = (a, b, t) => { const A = rgb(a), B = rgb(b); return hex(A.map((v, i) => lerp(v, B[i], t))); };
const deg = a => { a = ((a % 360) + 360) % 360; return a > 270 ? a - 360 : a; };

// ------------------------------------------------------------ сборщики
/** Купол листвы: кольца от края к середине, верх и левый бок светлее. rings: [[доля радиуса, сколько листьев], ...] */
function dome(p, { x = 0, y, rx, ry, rings, mk, seed = 1, up = .5, sh = .28, jit = 7, lo = 1, low = .72, base, grow = 1 }) {
  const g = rnd('dome' + seed);
  if (base) p.add(obj(flat(ell(x, y - ry * .1, rx * .8, ry * .78), base), sil(ell(x, y - ry * .1, rx * .8, ry * .78))), 0); // тёмная гуща внутри куста, чтобы не было дыр
  rings.forEach(([t, n], ri) => {
    const L = [];
    for (let i = 0; i < n; i++) {
      const a = (i + (ri % 2) * .5) / n * 360 + 90 + (g() - .5) * 2 * jit, [ux, uy] = pol(a, 1);
      L.push({ a, z: .9 + g() * .2, X: x + ux * rx * t, Y: y - (1 - t) * ry * up + uy * ry * t * (uy > 0 ? low : 1), lit: (-ux * .3 - uy * .7) * .4 * (.3 + t * .7) * lo + (1 - t) * .14 + (g() - .5) * .08, t, up: sizeOf(i, grow, ri) });
    }
    L.sort((a, b) => a.Y - b.Y);
    for (const q of L) if (q.up > .25) p.add(mk(q.X, q.Y, deg(q.a), q.lit, q.t, g, q.z * q.up), sh);
  });
}
/** Веер листьев из одной точки: дальние первыми, крайние раньше средних. list: [[угол, длина, ...], ...] */
const fan = (p, list, mk, sh = .28) => list.forEach((q, i) => p.add(mk(...q, i), sh));
/** Сложный лист: черешок и парные листочки. mk(x, y, угол, длина, свет) рисует листочек. */
function frond(x, y, a, len, c, { pairs = 3, bend = 30, leaf = .42, spread = 62, mk, stem = .9, t0 = .3, end = 1.15, lit = 0 }) {
  const p = new Pile(), side = a <= 90 ? -1 : 1, pts = [];
  let X = x, Y = y;
  for (let i = 0; i <= 10; i++) { const A = a + side * bend * (i / 10) ** 1.2; pts.push([X, Y, A]); X += Math.cos(A * Math.PI / 180) * len / 10; Y -= Math.sin(A * Math.PI / 180) * len / 10; }
  p.add(tube(pts.map(q => q.slice(0, 2)), stem, tone(c, -.1 + lit), { line: .3 }), 0);
  for (let i = 0; i < pairs; i++) {
    const q = pts[Math.round(lerp(t0, .88, pairs > 1 ? i / (pairs - 1) : 1) * 10)], k = leaf * len * (.72 + .28 * Math.sin((i + 1) / (pairs + 1) * Math.PI));
    for (const s of [1, -1]) p.add(mk(q[0], q[1], deg(q[2] + s * spread), k, lit + (s === (a <= 90 ? 1 : -1) ? .08 : -.1)), .22, .4, .8);
  }
  const q = pts[10]; p.add(mk(q[0], q[1], deg(q[2]), leaf * len * end, lit + .06), .22, .4, .8);
  return p.obj();
}
/** Перистая ботва моркови: ствол и мелкие изрезанные листочки. */
const fern = (x, y, a, len, c, { bend = 40, lit = 0, w = 1, n = 6 } = {}) => frond(x, y, a, len, c, { pairs: n, bend, leaf: .34 * w, spread: 52, t0: .28, stem: .8, end: .9, lit, mk: (X, Y, A, l, s) => blade(X, Y, A, l, l * .32, tone(c, s), { teeth: .62, tn: 4, veins: 0, mid: .35, line: .28, bend: 12, fold: .9 }) });
/** Три ростка: так засеянная грядка сразу заметна. */
function sprouts(mk, H, { spots = NOW ? NOW.step < 2 ? [[-7.4, -1.2], [7.6, -1.9], [0, 0]] : [[-9.6, -1.4], [9.8, -2.2], [0, 0]] : [[-20, -2], [19, -2.8], [0, 0]], k = .88 } = {}) { const p = new Pile(); spots.forEach(([x, y], i) => p.add(at(mk(i), x, y, { r: [-4, 5, 0][i % 3], kx: i % 2 ? -k : k, k }), 0)); return p.obj(); }
/** Росток: две семядоли на ножке и серединка. */
function sprout(h, c, { w = .24, open: op = 38, mid = true, prof = 'egg', stemC = '#b9d878', extra } = {}) {
  const p = new Pile(), y = -h * .42;
  if (NOW?.step === 1) { // совсем маленький: две семядоли почти сложены
    p.add(tube([[0, 0], [.3, y * .5], [0, y]], h * .12, stemC, { line: .3 }), 0);
    p.add(blade(0, y, 62, h * .5, h * w * .56, tone(c, .06), { prof, veins: 0, mid: .4, line: .38, bend: 14 }), 0);
    p.add(blade(0, y, 118, h * .5, h * w * .56, tone(c, .2), { prof, veins: 0, mid: .4, line: .38, bend: 14 }), .22);
    return p.obj();
  }
  p.add(tube([[0, 0], [.3, y * .5], [0, y]], h * .11, stemC, { line: .3 }), 0);
  if (extra) p.add(extra(0, y, h), .2);
  else if (mid) p.add(blade(0, y, 92, h * .56, h * .13, tone(c, .12), { prof, veins: 0, mid: .3, line: .35 }), .2);
  p.add(blade(0, y, op, h * .62, h * w * .62, tone(c, -.02), { prof, veins: 0, mid: .45, line: .38, bend: 22 }), .25);
  p.add(blade(0, y, 180 - op, h * .62, h * w * .62, tone(c, .14), { prof, veins: 0, mid: .45, line: .38, bend: 22 }), .25);
  return p.obj();
}
// p.v - во сколько раз куст сплющен по высоте: плоды и цветы садятся на него с той же поправкой
const flowerAt = (p, f, spots, sh = .3) => { const S = NOW; if (S && !S.bloom && !S.keep) return; spots.forEach(([x, y, k = 1, r = 0]) => p.add(S && S.bloom < 1 ? at(greenBud(), x * S.k, y * (p.v ?? 1) * S.k, { k: k * .9, r: x }) : at(f, x, y * (p.v ?? 1), { k, r }), sh, .5, 1.4)); };
/** Маленький закрытый бутон. */
const greenBud = () => { const o = new Pile(); o.add(blade(0, 2.6, 112, 4.6, 1.3, '#a8d274', { prof: 'egg', veins: 0, mid: 0, line: .2, bend: -8 }), 0); o.add(blade(0, 2.6, 68, 4.6, 1.3, '#8cc05c', { prof: 'egg', veins: 0, mid: 0, line: .2, bend: -8 }), .12, 0, .3); o.add(blade(0, 2.4, 90, 5.2, 1.4, '#c9e6a0', { prof: 'egg', veins: 0, mid: 0, line: .2 }), .12, 0, .3); return o.obj(); };
/** Плоды списком [x, y, размер, поворот] с лёгким разнобоем, чтобы куст не был зеркальным. */
function put(p, list, mk, { sh = .38, seed = 1, j = .9 } = {}) { const g = rnd('put' + seed); list.forEach(([x, y, r, a = 0], i) => p.add(at(crop1(mk(r, i)), x + (g() - .5) * 2 * j, (y + (g() - .5) * 2 * j) * (p.v ?? 1), { r: a + (g() - .5) * 9 }), sh, .6, 1.4)); }

// ------------------------------------------------------------ корнеплоды: ботва веером и три корешка впереди
const tuft = (p, x, y, k, list, mk) => fan(p, list, (a, l, lit = 0) => mk(x, y, a, l * k, lit));
/** Три растения рядом: xs - места, mk ботва, root - корешок. Сначала вся ботва, корешки поверх. */
function roots(stage, { fans, mk, root, xs = [[-17.5, -9], [17.5, -9], [0, -7]], w = 1 }) {
  const p = new Pile(), S = num(stage) ? null : stage, k = kOf(stage, [0, .7, .97, 1]) * w, near = S ? lerp(.5, 1, S.k) : 1;
  if (stage === 1) { for (const [x, y, q] of [[-13, -2, .82], [13, -2, .82], [0, 0, 1]]) tuft(p, x, y, k * q, fans[2], mk); return p.obj(); }
  xs.forEach(([x, y], i) => { const o = new Pile(); tuft(o, x * near, y * near + (S ? 5 * (1 - S.fruit) * S.k : stage === 3 ? 0 : 5), k, S ? thinBy(fans[i], S, up90).map(([v, q]) => [v[0], v[1] * (.5 + .5 * q) * lerp(1.25, 1, S.k), (v[2] || 0) + (1 - S.k) * .1]) : fans[i], mk); p.add(o.obj(), .3); });
  if (S ? S.fruit : stage === 3) xs.forEach(([x, y], i) => p.add(S ? crop1(root(i, x, y), x, y + 3) : root(i, x, y), .4, .6, 1.1));
  return p.obj();
}
const FAN = [ // угол, длина, свет
  [[84, 26, -.12], [116, 27, -.02], [58, 23, -.12], [146, 25, .06], [168, 23, .05], [102, 23, .1], [132, 20, .16], [70, 20, .02]],
  [[96, 26, -.1], [64, 27, -.14], [122, 23, -.02], [34, 25, -.12], [12, 23, -.16], [78, 23, .04], [48, 20, 0], [110, 20, .1]],
  [[90, 31, -.06], [112, 30, 0], [68, 30, -.1], [134, 27, .06], [46, 27, -.1], [154, 22, .1], [26, 22, -.12], [100, 24, .12], [80, 23, .04], [122, 20, .18], [60, 19, .02]],
];
const crops = {};
crops.radish = s => {
  const c = '#69b32f';
  // лист редиса: широкая верхушка и маленькие лопасти у черешка
  const leaf = (x, y, a, l, lit) => blade(x, y, a, l, l * .3, tone(c, lit), { prof: t => t < .16 ? .13 : t < .3 ? .32 : t < .36 ? .2 : t < .48 ? .52 : t < .54 ? .4 : .42 + .6 * Math.sin((t - .54) / .46 * Math.PI) ** .7 * (t < .99 ? 1 : 0), bend: 34, veins: 4, mid: .8, vc: '#d9f0a0', n: 14, teeth: 0, wave: .05 });
  if (s === 0) return sprouts(() => sprout(12.6, '#8ccc45', { w: .34, prof: 'heart' }));
  return roots(s, { fans: FAN, mk: leaf, root: (i, x, y) => at(F.radish(i === 2 ? 10 : 8.8, { tailLen: 0 }), x, y + (i === 2 ? -3 : -.4), { r: [-12, 10, 3][i] }) });
};
crops.beet = s => {
  const c = '#4a9a38', v = '#c02c58';
  const leaf = (x, y, a, l, lit) => join(tube([[x, y], pol(a, l * .3, x, y)], 1.7, '#b3264f', { line: .35 }), blade(...pol(a, l * .24, x, y), a, l * .78, l * .2, tone(c, lit), { prof: 'egg', bend: 30, veins: 4, mid: 1.15, vc: v, vein: .55, wave: .1, wn: 4 }));
  if (s === 0) return sprouts(() => sprout(12.6, '#6cb040', { w: .22, prof: 'lance', stemC: '#c8406a' }));
  return roots(s, { fans: FAN, mk: leaf, root: (i, x, y) => at(F.beet(i === 2 ? 10.2 : 9, { tailLen: 0 }), x, y + (i === 2 ? -3 : -.6), { r: [-12, 10, 3][i] }) });
};
crops.carrot = s => {
  const c = '#58b33a';
  const leaf = (x, y, a, l, lit) => fern(x, y, a, l * .86, tone(c, lit), { bend: 30 });
  if (s === 0) return sprouts(() => sprout(13, '#7cc648', { w: .12, prof: 'lance', open: 30, extra: (x, y, h) => join(fern(x, y, 104, h * .62, '#6cbc40', { n: 3, bend: 10, w: 1.3 }), fern(x, y, 74, h * .58, '#5fb03a', { n: 3, bend: 10, w: 1.3 })) }));
  return roots(s, { fans: FAN, mk: leaf, root: (i, x, y) => {
    const p = new Pile('#4a1804'), r = i === 2 ? 9 : 7.8, d = smooth([[-r * .96, -r * .3], [-r * .5, -r * .92], [r * .5, -r * .92], [r * .96, -r * .3], [r * .86, r * .5], [r * .5, r * 1.1], [-r * .5, r * 1.1], [-r * .86, r * .5]]), cc = F.RAW.c || '#f7801a';
    p.add(obj(fill(d, lg(-r, -r * .6, r, r * .9, [[0, tone(cc, .5)], [.42, cc], [1, tone(cc, -.5)]]), `stroke="${tone(cc, -.75)}" stroke-width=".5"`) + inside(sil(d), pen(`M${n2(-r)} ${n2(-r * .1)}q${n2(r * .4)} ${n2(r * .16)} ${n2(r * .8)} ${n2(r * .06)}M${n2(r)} ${n2(r * .34)}q${n2(-r * .4)} ${n2(r * .16)} ${n2(-r * .8)} ${n2(r * .06)}M${n2(-r)} ${n2(r * .72)}q${n2(r * .4)} ${n2(r * .16)} ${n2(r * .7)} ${n2(r * .06)}`, tone(cc, -.6), .65, .7)) + shine(-r * .46, -r * .3, r * .18, r * .3, .7, 12), sil(d)), 0);
    return at(p.obj(), x, y + (i === 2 ? -2.6 : 0), { r: [-11, 10, 3][i] });
  } });
};
const onionLeaf = (c, w = 1.9) => (x, y, a, l, lit) => blade(x, y, a, l * 1.12, w, tone(c, lit), { prof: t => t < .75 ? .72 + .28 * Math.sin(t / .75 * Math.PI) : Math.cos((t - .75) / .25 * Math.PI / 2) ** .7, bend: Math.abs(a - 90) * .75 + 6, veins: 0, mid: .7, vc: tone(c, .62), fold: 1 });
const ONION_FAN = [
  [[92, 27, -.08], [120, 27, .02], [72, 23, -.12], [142, 25, .08], [104, 23, .14], [58, 18, -.06]],
  [[88, 27, -.08], [60, 27, -.12], [108, 23, .02], [38, 25, -.1], [76, 23, .08], [122, 18, .08]],
  [[90, 31, -.04], [106, 31, .04], [74, 31, -.08], [124, 28, .1], [56, 28, -.08], [97, 25, .16], [82, 25, .08], [142, 21, .14], [40, 21, -.06]],
];
const onions = (c, skin, extra = {}) => s => {
  if (s === 0) return sprouts(() => { const p = new Pile(), m = onionLeaf(tone(c, .15), 1); p.add(m(0, 0, 104, 9.6, .1), 0); p.add(m(0, 0, 70, 8.6, -.05), .2); p.add(m(0, 0, 88, 11.4, .05), .2); return p.obj(); });
  return roots(s, { fans: ONION_FAN, mk: onionLeaf(c), root: (i, x, y) => at(F.onion(i === 2 ? 10.6 : 9.2, { c: skin, roots: false }), x, y + (i === 2 ? -1.4 : .6), { r: [-10, 9, 2][i] }), ...extra });
};
crops.onion = onions('#63b244', '#e09a30');
crops.red_onion = onions('#4fa585', '#8f2452', { });

// ------------------------------------------------------------ кусты
const wood = '#a9713a';
/** Куст: общий купол листьев, цветы на стадии 2, плоды на стадии 3. v - насколько купол приплюснут взглядом сверху. */
function bush(stage, { heads: H, seed, rx = 33, ry = 20, cy = -23, v = .82, c = '#3f8e36', leaf, rings = [[.74, 15], [.52, 12], [.3, 8], [.08, 3]], under, flowers, fruits, up, low }) {
  const S = num(stage) ? null : stage, k = S ? S.k : [0, .62, .97, 1][stage], p = new Pile(), d = new Pile(), young = stage === 1;
  p.v = v;
  if (under) under(d, k, stage);
  dome(d, { y: cy * k, rx: rx * k, ry: ry * k, rings: young ? rings.map(([t, n]) => [t, Math.max(1, Math.round(n * .68))]) : rings, seed, up, low, grow: S ? S.n : 1, base: tone(c, young ? -.4 : S ? lerp(-.3, -.46, S.k) : -.52), mk: (x, y, a, lit, t, g, z) => leaf(x, y, a, (S ? S.lf : young ? .78 : 1) * z, lit + (young ? .08 : S ? (1 - S.k) * .14 : 0), t, g) });
  p.add(at(d.obj(), 0, 0, { k: v, kx: 1 }), 0);
  if (S) { if (H) { if (S.step > 10) heads(p, S, H.spots.map(([x, y, ...r]) => [x, y * v, ...r]), H); } else { if (S.bloom && flowers) flowers(p); if (S.fruit && fruits) fruits(p); } return p.obj(); }
  if (stage === 2 && flowers) flowers(p);
  if (stage === 3 && fruits) fruits(p);
  return p.obj();
}
crops.potato = s => {
  const c = '#3f9038';
  const leaf = (x, y, a, k, lit) => frond(x, y, a, 12.5 * k, tone(c, lit), { pairs: 2, bend: 24, leaf: .56, spread: 64, stem: .8, mk: (X, Y, A, l, q) => blade(X, Y, A, l, l * .4, tone(c, lit + q), { prof: 'egg', veins: 2, mid: .45, line: .34 }) });
  if (s === 0) return sprouts(() => sprout(13, '#5fa840', { w: .32, prof: 'heart' }));
  return bush(s, { c, seed: 'potato', rx: 37, ry: 15.6, cy: -18.4, v: .74, leaf, rings: [[.8, 18], [.6, 15], [.38, 11], [.14, 5], [0, 1]],
    flowers: p => flowerAt(p, F.floret(4.4, { c: '#ffffff', shade: '#d6d2ee' }), [[-21, -26], [-13, -31, .9], [7, -33], [14, -30, .9], [31, -21], [-34, -16], [0, -22, .9], [18, -14, .9], [-16, -12, .9]]),
    fruits: p => { flowerAt(p, F.floret(3.8, { c: '#ffffff', shade: '#d6d2ee' }), [[-15, -33], [16, -34], [33, -23, .9], [-32, -23, .9]]); put(p, [[-24, -10, 8.6, 10], [24, -10, 8.6, -14], [0, -17, 9, 6], [-12, -8.4, 9.4, -10], [13, -7.6, 9.4, 14]], (r, i) => F.potato(r, { seed: i + 1, c: i % 2 ? '#e0a45c' : '#d2954c' }), { seed: 'po', sh: .42 }); } });
};
const stake = (p, k, H, x = 0) => p.add(join(tube([[x, 0], [x, -H * k]], 2.8, wood, { smoothing: false }), at(sphere(0, 0, 1.8, 1.1, tone(wood, .3), { gloss: 0, line: .3 }), x, -H * k)), 0);
crops.tomato = s => {
  const c = '#5aa638';
  const leaf = (x, y, a, k, lit) => blade(x, y, a, 17 * k, 6.6 * k, tone(c, lit), { teeth: .42, tn: 4, bend: 32, veins: 3, mid: .7 });
  if (s === 0) return sprouts(() => sprout(15, '#7fc142', { w: .2, prof: 'lance', extra: (x, y, h) => blade(x, y, 90, h * .6, h * .2, '#6cb23a', { teeth: .4, tn: 3, veins: 0, mid: .4 }) }));
  return bush(s, { c, seed: 'tomato', v: .8, leaf, under: (p, k) => stake(p, k, 56),
    flowers: p => flowerAt(p, F.floret(3.8, { c: '#ffe03a', pointed: true, centre: '#ffb52e' }), [[-21, -23], [-14, -30, .9], [4, -39], [10, -35, .9], [22, -26], [17, -17, .9], [-6, -19], [-28, -14, .9], [-1, -27, .8]]),
    fruits: p => put(p, [[-26, -14, 7.2], [26, -15, 7], [-10, -36, 6.8], [11, -37, 6.6], [-16, -24, 7.6], [17, -25, 7.6], [1, -27, 7.8], [-9, -11, 8.2], [10, -11, 8]], r => F.tomato(r), { seed: 'to' }) });
};
crops.pepper = s => {
  const c = '#2f9040';
  const leaf = (x, y, a, k, lit) => blade(x, y, a, 17 * k, 5.6 * k, tone(c, lit), { prof: 'egg', bend: 40, veins: 3, mid: .7, vc: '#bfe88a' });
  if (s === 0) return sprouts(() => sprout(15, '#58b048', { w: .26, prof: 'egg' }));
  return bush(s, { c, seed: 'pepper', v: .82, leaf,
    flowers: p => flowerAt(p, F.floret(3.7, { c: '#ffffff', pointed: true, n: 6 }), [[-20, -25], [-6, -38, .9], [8, -33], [22, -24], [2, -19, .9], [-13, -14], [27, -13, .9]]),
    fruits: p => put(p, [[-25, -18, 16, 9], [26, -19, 16, -9], [-11, -35, 15, 6], [12, -36, 15, -6], [-12, -14.5, 18, 5], [12, -14, 18, -5], [0, -25, 17, 0]], h => F.pepper(h), { seed: 'pe' }) });
};
crops.chili = s => {
  const c = '#5cae34';
  const leaf = (x, y, a, k, lit) => blade(x, y, a, 17.5 * k, 3.6 * k, tone(c, lit), { prof: 'lance', bend: 38, veins: 0, mid: .6 });
  if (s === 0) return sprouts(() => sprout(15, '#86c84a', { w: .16, prof: 'lance' }));
  return bush(s, { c, seed: 'chili', v: .78, leaf, rings: [[.74, 19], [.54, 15], [.32, 10], [.1, 4]],
    flowers: p => flowerAt(p, F.floret(3.4, { c: '#ffffff', pointed: true }), [[-19, -27], [-7, -39, .9], [9, -34], [21, -23], [1, -21, .9], [-12, -14], [27, -14, .9]]),
    fruits: p => put(p, [[-29, -17, 18, 19], [29, -18, 18, -19], [-13, -38, 17, 22], [14, -38, 17, -22], [-20, -27, 18, 14], [21, -28, 18, -14], [-4, -33, 18, 7], [7, -27, 18, -7], [-12, -17, 19, 9], [14, -16, 19, -8], [-23, -10, 17, 12], [23, -10, 17, -12], [0, -14, 19, 2]], (h, i) => F.chili(h, { bend: i % 2 ? 1 : -1 }), { seed: 'ch' }) });
};
crops.eggplant = s => {
  const c = '#5c9f58';
  const leaf = (x, y, a, k, lit) => blade(x, y, a, 18.5 * k, 7.8 * k, tone(c, lit), { prof: 'egg', bend: 34, veins: 3, mid: .8, vc: '#cbb3dc', wave: .13, wn: 2 });
  if (s === 0) return sprouts(() => sprout(15, '#77b265', { w: .3, prof: 'heart', stemC: '#a78bc0' }));
  return bush(s, { c, seed: 'egg', v: .78, leaf, rings: [[.74, 12], [.5, 10], [.26, 6], [.04, 2]],
    flowers: p => flowerAt(p, F.floret(4.6, { c: '#b9a2ee', centre: '#ffc83a', pointed: true }), [[-20, -26], [-3, -38, .9], [13, -32], [24, -20], [2, -21, .9], [-13, -14]]),
    fruits: p => put(p, [[-26, -19, 20, 12], [26, -19, 20, -12], [-9, -35, 18, 6], [11, -35, 18, -6], [-11, -15, 22, 6], [11, -14.5, 22, -5], [0, -25, 20, 0]], h => F.eggplant(h), { seed: 'eg', sh: .42 }) });
};
const teaFlowers = p => flowerAt(p, F.floret(4.4, { c: '#ffffff', centre: '#fbc02a', n: 6 }), [[-21, -15], [22, -16], [1, -12], [-10, -33, .9], [13, -32, .9], [-31, -21, .8], [32, -27, .8]]);
crops.tea = s => {
  const c = '#2c7f3a', yng = '#a9e04c';
  const leaf = (x, y, a, k, lit) => blade(x, y, a, 11.5 * k, 3.6 * k, tone(c, lit), { prof: 'egg', bend: 18, veins: 0, mid: .5, vc: '#8fd06a' });
  if (s === 0) return sprouts(() => sprout(15, '#4fa648', { w: .24, prof: 'egg' }));
  return bush(s, { c, seed: 'tea', cy: -23, rx: 35, ry: 21, v: .9, leaf, rings: [[.84, 26], [.68, 22], [.5, 17], [.32, 11], [.12, 5]], up: .4, flowers: p => { if (!NOW || NOW.step < 13) teaFlowers(p); },
    fruits: p => { // свежие светлые верхушки по всему куполу
      const g = rnd('teatop'), L = [];
      for (const [t, n] of [[.9, 15], [.66, 12], [.38, 8], [.08, 2]]) for (let i = 0; i < n; i++) { const q = pol((i + g() * .5) / n * 360, 1); if (t > .8 && q[1] > .45) continue; L.push([q[0] * 32 * t, -24 + q[1] * 16 * t - (1 - t) * 5]); }
      L.sort((a, b) => a[1] - b[1]).forEach(([x, y]) => { const o = new Pile(); o.add(blade(0, 0, 38, 7.6, 2.3, tone(yng, -.1), { prof: 'egg', veins: 0, mid: .4, line: .36 }), 0); o.add(blade(0, 0, 142, 7.6, 2.3, tone(yng, .1), { prof: 'egg', veins: 0, mid: .4, line: .36 }), .2); o.add(blade(0, .3, 92, 8.8, 2, tone(yng, .25), { prof: 'lance', veins: 0, mid: .4, line: .36 }), .25, 0, .5); p.add(at(crop1(o.obj()), x, y, { r: x * .5 }), .34, .4, 1.4); });
      if (!NOW || NOW.fruit === 1) teaFlowers(p);
    } });
};
crops.blueberry = s => {
  const c = '#4a9a62';
  const leaf = (x, y, a, k, lit, t, g) => blade(x, y, a, 10.5 * k, 3.7 * k, (num(s) ? g() : Math.abs(Math.sin(a * 12.9898 + t * 78.233) * 43758.5453) % 1) < .1 ? tone('#c9603c', lit) : tone(c, lit), { prof: 'oval', bend: 14, veins: 0, mid: .45 });
  if (s === 0) return sprouts(() => sprout(13.2, '#62ad68', { w: .3, prof: 'oval' }));
  return bush(s, { c, seed: 'blue', cy: -19, rx: 36, ry: 18, v: .88, leaf, rings: [[.84, 24], [.66, 20], [.46, 14], [.26, 9], [.06, 3]],
    flowers: p => flowerAt(p, F.floret(3, { c: '#fff3ee', shade: '#f0c8c0' }), [[-20, -22], [-16, -20, .9], [-4, -32], [0, -30, .9], [14, -27], [18, -25, .9], [25, -14], [4, -16], [-12, -11], [8, -14, .9], [-30, -13, .9]]),
    fruits: p => { [[-23, -22], [-28, -11], [-9, -31], [8, -32], [23, -23], [29, -12], [-9, -18], [10, -19], [-13, -7.5], [13, -8], [0, -10]].forEach(([x, y], j) => { for (const [dx, dy, r] of [[-3.8, -1.6, 4], [3.6, -2, 4], [-.2, 2, 4.4], ...(j % 2 ? [] : [[.2, -5, 3.7]])]) p.add(at(crop1(F.blueberry(r)), x + dx, y * p.v + dy, { r: (j * 40) % 60 - 30 }), .34, .4, 1.1); }); } });
};
const trefoil = (x, y, a, l, c, lit, o = {}) => { // тройчатый лист клубники
  const p = new Pile(), mk = (A, k, q) => blade(x, y, deg(A), l * k, l * .34 * k, tone(c, lit + q), { prof: 'egg', teeth: .14, tn: 6, veins: 3, mid: .55, vein: .34, ...o });
  p.add(mk(a + 62, .86, .05), 0); p.add(mk(a - 62, .86, -.07), 0); p.add(mk(a, 1, .03), .24, .3, .7);
  return p.obj();
};
crops.strawberry = s => {
  const c = '#4aa338';
  const leaf = (x, y, a, k, lit) => trefoil(x, y, a, 13.6 * k, c, lit);
  if (s === 0) return sprouts(() => sprout(13.2, '#6cba40', { w: .3, extra: (x, y, h) => trefoil(x, y, 90, h * .5, '#5db03c', .05) }));
  return bush(s, { c, seed: 'straw', cy: -20, rx: 36, ry: 18, v: .84, leaf, rings: [[.72, 13], [.46, 9], [.16, 5]],
    flowers: p => flowerAt(p, F.floret(4.8, { c: '#ffffff', shade: '#dfe6c8' }), [[-21, -24], [-2, -35], [18, -28], [29, -14], [-10, -14], [8, -17, .9], [-31, -13, .8]]),
    fruits: p => { flowerAt(p, F.floret(4.2, { c: '#ffffff', shade: '#dfe6c8' }), [[-13, -37], [14, -37], [-33, -23, .9], [34, -24, .8]]); put(p, [[-29, -12, 7, 14], [30, -12.5, 7, -14], [-17, -24, 7.2, 8], [18, -25, 7.2, -8], [0, -28, 7.4, 0], [-14, -10, 8, 6], [15, -10, 8, -6], [1, -13, 8.4, 0]], r => F.strawberry(r), { seed: 'st' }); } });
};
const cane3 = (p, k, c, list, w = 1.7) => list.forEach(([x0, x1, y1, x2, y2]) => p.add(tube([[x0 * k, 0], [x1 * k, y1 * k], [x2 * k, y2 * k]], w, c, { line: .35 }), 0));
crops.raspberry = s => {
  const c = '#78b24a';
  const leaf = (x, y, a, k, lit) => blade(x, y, a, 14.5 * k, 5.8 * k, tone(c, lit), { prof: 'egg', teeth: .16, tn: 7, bend: 26, veins: 4, mid: .6, vc: '#e2f4b4' });
  if (s === 0) return sprouts(() => sprout(13.2, '#8cc450', { w: .26 }));
  return bush(s, { c, seed: 'rasp', cy: -21, rx: 34, ry: 18.5, v: .79, leaf, rings: [[.78, 16], [.56, 12], [.32, 8], [.08, 3]], under: (p, k) => cane3(p, k, '#b98a52', [[-4, -14, -16, -26, -26], [4, 14, -16, 27, -25], [0, -2, -20, -6, -38], [2, 5, -20, 10, -38]]),
    flowers: p => flowerAt(p, F.floret(3.6, { c: '#ffffff', shade: '#e4e8c8' }), [[-24, -24], [-8, -37], [10, -37, .9], [25, -23], [0, -21], [-14, -13], [16, -13, .9]]),
    fruits: p => put(p, [[-30, -21, 6, 12], [30, -21, 6, -12], [-14, -36, 6.2, 6], [14, -37, 6.2, -6], [0, -32, 6.4, 0], [-21, -12, 6.6, 9], [21, -12, 6.6, -9], [-10, -23, 6.6, 4], [11, -23, 6.6, -4], [0, -13, 7, 0], [-11, -7, 6, 4], [12, -7, 6, -4]], r => F.raspberry(r), { seed: 'ra' }) });
};
crops.blackberry = s => {
  const c = '#3f8450';
  const leaf = (x, y, a, k, lit) => trefoil(x, y, a, 12 * k, c, lit, { vc: '#a9d48c' });
  if (s === 0) return sprouts(() => sprout(13.2, '#4f9355', { w: .28, stemC: '#a8607a', extra: (x, y, h) => trefoil(x, y, 90, h * .46, '#458a4e', .05) }));
  return bush(s, { c, seed: 'black', cy: -20, rx: 33, ry: 18, v: .86, leaf, rings: [[.78, 14], [.52, 11], [.22, 6]], under: (p, k) => cane3(p, k, '#8d4a5e', [[-3, -16, -30, -38, -18], [3, 18, -30, 39, -17], [-1, -8, -32, -20, -36], [2, 9, -32, 22, -35]], 1.9),
    flowers: p => flowerAt(p, F.floret(4.2, { c: '#fdeef2', shade: '#e8bccb' }), [[-25, -21], [-9, -33], [9, -35, .9], [25, -22], [1, -20], [-14, -11], [15, -11, .9]]),
    fruits: p => put(p, [[-30, -20, 6.8, 12], [30, -20, 6.8, -12], [-14, -32, 6.8, 5], [15, -32, 6.8, -5], [0, -31, 7, 0], [-20, -11, 7.2, 8], [21, -11, 7.2, -8], [-9, -21, 7.2, 3], [11, -21, 7.2, -3], [1, -10.5, 7.6, 0]], r => F.blackberry(r), { seed: 'bl', sh: .42 }) });
};

// ------------------------------------------------------------ цветы кустом
crops.daisy = s => {
  const c = '#5ea53c';
  const leaf = (x, y, a, k, lit) => blade(x, y, a, 15 * k, 3.4 * k, tone(c, lit), { teeth: .34, tn: 5, bend: 26, veins: 0, mid: .6 });
  const bud = (() => { const o = new Pile(); o.add(tube([[0, 7], [0, 0]], 1.2, '#7dbb4a'), 0); for (const a of [128, 52, 108, 72, 90]) o.add(blade(0, 0, a, 6, 1.5, '#ffffff', { prof: 'drop', veins: 0, mid: 0, line: .3, grad: .5 }), .15, 0, .4); const d = 'M-3.1 -1.6Q-3 1.8 0 1.8T3.1 -1.6Q0 -.2 -3.1 -1.6z'; o.add(obj(fill(d, ['#86c24e', ''], 'stroke="#2f5a1c" stroke-width=".4"'), sil(d)), .2, 0, -.4); return o.obj(); })();
  if (s === 0) return sprouts(() => sprout(15, '#84c04c', { w: .2, prof: 'oval' }));
  const spots = [[-28, -14, 7.4], [29, -15, 7.4], [-14, -10, 7.8], [16, -10, 7.8], [0, -14, 8.2], [-30, -28, 7.6], [30, -29, 7.6], [-13, -24, 8.2], [14, -25, 8.2], [-20, -38, 7.6], [20, -39, 7.6], [0, -31, 8.4], [-6, -44, 7.4], [9, -45, 7.2]];
  return bush(s, { heads: { early: true, spots: spots.slice().sort((a, b) => a[1] - b[1]), bud: () => bud, flower: r => F.daisy(r, { sq: .82 }), c: '#ffffff' }, c, seed: 'daisy', v: .85, leaf, rings: [[.76, 20], [.56, 16], [.34, 11], [.1, 5]],
    flowers: p => spots.forEach(([x, y]) => p.add(at(bud, x * .92, y * .92 * p.v), .3, .4, 1)),
    fruits: p => put(p, spots.slice().sort((a, b) => a[1] - b[1]).map(([x, y, r]) => [x, y, r, x * .5]), r => F.daisy(r, { sq: .82 }), { seed: 'da', sh: .34 }) });
};
crops.violet = s => {
  const c = '#3c9148';
  const leaf = (x, y, a, k, lit) => blade(x, y, a, 13 * k, 6 * k, tone(c, lit), { prof: 'heart', bend: 24, veins: 3, mid: .6 });
  if (s === 0) return sprouts(() => sprout(15, '#5bab50', { w: .32, prof: 'heart' }));
  const g = rnd('viol'), spots = [];
  for (const [t, n] of [[.98, 13], [.66, 9], [.34, 5], [0, 1]]) for (let i = 0; i < n; i++) { const q = pol((i + (n % 2 ? .25 : 0)) / n * 360 + g() * 8, 1); spots.push([q[0] * 29 * t, -25 + q[1] * 15 * t - (1 - t) * 6, 6.2 + g() * .9]); }
  return bush(s, { heads: { early: true, spots: spots.slice().sort((a, b) => a[1] - b[1]).map(([x, y, r]) => [x, y / .93, r]), bud: () => join(tube([[0, 5], [.6, 0]], 1, '#7cb85a'), blade(0, 1, 80, 6, 1.9, '#7566dd', { veins: 0, mid: 0 })), flower: (r, i) => at(F.violet(r, { c: ['#7d70e4', '#9484f0', '#6b63d8'][i % 3] }), 0, 0, { k: .92, kx: 1, r: (i % 3 - 1) * 10 }), c: '#7566dd' }, c, seed: 'violet', cy: -21, rx: 36, ry: 19, v: .93, leaf, rings: [[.76, 17], [.52, 13], [.3, 8], [.08, 3]],
    flowers: p => spots.filter((_, i) => i % 2 === 0).forEach(([x, y]) => p.add(at(join(tube([[0, 5], [.6, 0]], 1, '#7cb85a'), blade(0, 1, 80, 6, 1.9, '#7566dd', { veins: 0, mid: 0 })), x, y), .3, .4, 1)),
    fruits: p => spots.sort((a, b) => a[1] - b[1]).forEach(([x, y, r], i) => p.add(at(F.violet(r, { c: ['#6b5be2', '#8572ee', '#584fd2'][i % 3] }), x, y, { r: x * .5 + (i % 3 - 1) * 10, k: .92, kx: 1 }), .38, .5, 1.5)) });
};
crops.rose = s => {
  const c = '#2f7f3c';
  const leaf = (x, y, a, k, lit) => blade(x, y, a, 14 * k, 5.2 * k, tone(c, lit), { prof: 'egg', teeth: .1, tn: 6, bend: 22, veins: 3, mid: .6, vc: '#a5d888' });
  const bud = join(tube([[0, 7], [0, 0]], 1.2, '#4f9a40'), blade(0, 2, 90, 8.4, 2.9, '#d5242e', { prof: 'egg', veins: 0, mid: 0 }), blade(0, 2.6, 118, 6, 1.5, '#5fae48', { veins: 0, mid: 0, bend: -14 }), blade(0, 2.6, 62, 6, 1.5, '#4f9a40', { veins: 0, mid: 0, bend: -14 }));
  if (s === 0) return sprouts(() => sprout(15, '#4f9c46', { w: .26, stemC: '#b7705a' }));
  const spots = [[-28, -15, 8.4], [29, -16, 8.4], [-10, -11, 9], [12, -11, 9], [-22, -31, 8.8], [23, -32, 8.8], [0, -26, 9.4], [-8, -41, 8.2], [11, -42, 8.2]];
  return bush(s, { heads: { early: true, spots: spots.slice().sort((a, b) => a[1] - b[1]), bud: () => bud, flower: (r, i) => at(F.rose(r, { sq: .9 }), 0, 0, { r: i * 31 }), c: '#d5242e', budY: -1.6, lean: .3 }, c, seed: 'rose', rx: 35, v: .9, leaf, rings: [[.76, 18], [.55, 14], [.32, 9], [.1, 4]],
    flowers: p => spots.forEach(([x, y]) => p.add(at(bud, x * .95, (y * .95 - 2) * p.v, { r: x * .4 }), .3, .4, 1)),
    fruits: p => put(p, spots.sort((a, b) => a[1] - b[1]).map((q, i) => [...q, i * 31]), r => F.rose(r, { sq: .9 }), { seed: 'ro', sh: .42 }) });
};

// ------------------------------------------------------------ цветы на ножках
const stalk = (p, x0, x1, y1, w, c) => p.add(tube([[x0, 0], [lerp(x0, x1, .35), y1 * .5], [x1, y1]], w, c, { line: .38 }), .2);
crops.tulip = s => {
  const c = '#6cb070', k = kOf(s, [0, .8, .97, 1]);
  const leaf = (x, a, l, w, lit) => blade(x, 0, a, l * k, w * k, tone(c, lit), { prof: t => t < .1 ? .5 + 5 * t : Math.cos((t - .1) / .9 * Math.PI / 2) ** .6, bend: 34, veins: 0, mid: .7, vc: '#d8f0c0' });
  if (s === 0) return sprouts(() => { const p = new Pile(); p.add(blade(0, 0, 66, 11, 2.6, tone(c, .05), { prof: 'egg', veins: 0, mid: .4 }), 0); p.add(blade(0, 0, 108, 14.5, 3, tone(c, .2), { prof: 'egg', veins: 0, mid: .4 }), .25); return p.obj(); });
  const p = new Pile(), st = [[-10, -28, -23], [10, 29, -22], [-5, -16, -30], [6, 17, -31], [0, 1, -33.5], [-6, -10, -17], [7, 11, -17.5]];
  for (const [q, z] of (num(s) ? thin([[-8, 104, 34, 5, -.1], [8, 78, 34, 5, -.14], [-13, 128, 31, 5.4, 0], [13, 52, 31, 5.4, -.12]], s) : thinBy([[-3, 100, 39, 5.2, -.14], [4, 76, 38, 5.2, -.18], [-8, 116, 38, 5.2, -.06], [9, 62, 38, 5.2, -.14], [-13, 132, 33, 5.4, 0], [13, 48, 33, 5.4, -.12]], s, v => Math.abs(v[1] - 89) * .8))) p.add(leaf(q[0] * k, q[1], q[2] * z, q[3] * z, q[4]), .26);
  if (!num(s)) { if (s.step > 10) { const T = st.map(([x0, x1, y1]) => [x1, (y1 + 1.5) * (s.step < 13 ? .93 : 1), 1]); st.forEach(([x0, x1, y1]) => stalk(p, x0, x1, y1 * (s.step < 13 ? .93 : 1), 1.9, '#79bb62')); heads(p, s, T, { bud: () => F.tulip(11.6, { bud: 1, c: '#ffd94a' }), flower: () => F.tulip(14.8, { c: '#ffe04a' }), c: '#ffd94a', lean: .55 }); } }
  else if (s > 1) st.forEach(([x0, x1, y1], i) => { stalk(p, x0, x1, y1, 1.9, '#79bb62'); p.add(at(s === 3 ? F.tulip(14.8, { c: '#ffdb2b' }) : F.tulip(11, { bud: 1, c: '#a5d05c' }), x1, y1 + 1.5, { r: x1 * .55 }), .32, .5, 1.2); });
  for (const [q, z] of (num(s) ? thin([[-17, 146, 25, 5, .06], [17, 34, 25, 5, -.08], [-9, 120, 24, 5, .12], [9, 60, 24, 5, -.02], [0, 92, 18, 4.6, .14]], s, 1) : thinBy([[-17, 146, 25, 5, .06], [17, 34, 25, 5, -.08], [-9, 120, 25, 5, .12], [9, 60, 25, 5, -.02], [0, 92, 20, 4.8, .14]], s, v => Math.abs(v[1] - 91)))) p.add(leaf(q[0] * k, q[1], q[2] * z, q[3] * z, q[4]), .3);
  return p.obj();
};
crops.gerbera = s => {
  const c = '#5ca23a', k = kOf(s, [0, .64, .97, 1]);
  const leaf = (x, a, l, w, lit) => blade(x, 0, a, l * k, w * k, tone(c, lit), { prof: 'drop', teeth: .3, tn: 5, bend: 46, veins: 3, mid: .8, vc: '#d5eea0' });
  if (s === 0) return sprouts(() => sprout(15, '#7dbb46', { w: .26, extra: (x, y, h) => blade(x, y, 90, h * .58, h * .16, '#6cb03c', { prof: 'drop', teeth: .2, tn: 4, veins: 0 }) }));
  const p = new Pile();
  if (!num(s) || s === 1) { for (const [[x, a, l, w, lit], z] of thinBy([[-1, 98, 42, 7, -.12], [2, 70, 42, 7, -.12], [-2, 124, 43, 7.4, 0], [3, 48, 42, 7.4, -.1], [-3, 150, 42, 7.4, .08], [4, 26, 42, 7.4, -.06], [0, 108, 30, 6.4, .14], [1, 76, 30, 6.4, .06], ...(num(s) ? [] : [[-3, 138, 32, 6.2, .16], [3, 40, 32, 6.2, .02]])], s, v => Math.abs(v[1] - 89))) p.add(blade(x * k, 0, a, l * k * z, w * k * z, tone(c, lit), { prof: 'drop', teeth: .3, tn: 5, bend: 30, veins: 3, mid: .8, vc: '#d5eea0' }), .28); if (num(s) || s.step < 11) return p.obj(); }
  if (num(s)) for (const q of [[-2, 102, 30, 5, -.12], [2, 76, 30, 5, -.14], [-6, 132, 33, 5.6, -.02], [6, 46, 33, 5.6, -.12], [-8, 158, 34, 5.6, .06], [8, 20, 34, 5.6, -.08]]) p.add(leaf(...q), .26);
  const gbud = (() => { const o = new Pile(); for (const a of [140, 40, 120, 60, 104, 76, 90]) o.add(blade(0, 0, a, 7.4, 1.7, tone('#f77a1e', (a - 90) * .003), { prof: 'drop', veins: 0, mid: 0, line: .3 }), .2, 0, .4); const d = 'M-3.7 -2Q-3.6 2 0 2T3.7 -2Q0 -.2 -3.7 -2z'; o.add(obj(fill(d, ['#8bc452', ''], 'stroke="#2f5a1c" stroke-width=".4"'), sil(d)), .2, 0, -.4); return o.obj(); })();
  const st = [[-4, -28, -25, 8.6], [4, 28, -26, 8.6], [-2, -14, -38, 8.6], [3, 15, -39, 8.6], [-1, -13, -18, 9], [2, 14, -18, 9], [0, 0, -28, 9.6]];
  if (!num(s)) { const T = [...st].sort((a, b) => a[2] - b[2]); T.forEach(([x0, x1, y1]) => stalk(p, x0, x1, y1, 1.8, '#8cc258')); heads(p, s, T.map(q => [q[1], q[2] - .5, q[3]]), { bud: () => gbud, flower: r => F.gerbera(r), c: '#f77a1e', lean: .35 }); }
  else if (s > 1) st.forEach(([x0, x1, y1, r]) => { stalk(p, x0, x1, y1, 1.8, '#8cc258'); p.add(at(s === 3 ? F.gerbera(r) : gbud, x1, y1 + (s === 3 ? 0 : 1.5), { r: s === 3 ? 0 : x1 * .8 }), .36, .5, 1.6); });
  for (const q of [[-4, 146, 20, 4.6, .12], [4, 34, 20, 4.6, -.02], [0, 92, 14, 4, .14]]) p.add(leaf(...q), .3);
  return p.obj();
};
crops.orchid = s => {
  const c = '#3f9c50', k = kOf(s, [0, .66, .97, 1]);
  const leaf = (x, a, l, w, lit) => blade(x, 0, a, l * k, w * k, tone(c, lit), { prof: 'strap', bend: 62, veins: 0, mid: .9, vc: '#b8e6a0' });
  if (s === 0) return sprouts(() => { const p = new Pile(); for (const [a, l, lit] of [[52, 11, -.05], [128, 11, .1], [94, 15, .1]]) p.add(blade(0, 0, a, l, 2.5, tone('#58b05a', lit), { prof: 'strap', veins: 0, mid: .5, bend: 20 }), .22); return p.obj(); });
  const p = new Pile();
  if (!num(s) || s === 1) { for (const [[a, l, w, lit], z] of thinBy([[98, 42, 6, -.12], [72, 42, 6, -.14], [124, 44, 6.4, 0], [50, 44, 6.4, -.1], [148, 44, 6.4, .1], [28, 44, 6.4, -.06], [104, 28, 5.6, .16], [78, 26, 5.6, .06]], s, up90)) p.add(blade(0, 0, a, l * k * z, w * k * z, tone(c, lit), { prof: 'strap', bend: 46, veins: 0, mid: .9, vc: '#b8e6a0' }), .28); if (num(s) || s.step < 11) return p.obj(); }
  if (num(s)) for (const q of [[-2, 112, 31, 5.4, -.12], [2, 68, 31, 5.4, -.16], [-3, 136, 35, 6, -.02], [3, 44, 35, 6, -.14]]) p.add(leaf(...q), .28);
  const arcs = [[[-3, 0], [-7, -24], [-19, -37], [-33, -29]], [[3, 0], [8, -25], [21, -38], [34, -29]], [[0, 0], [0, -20], [-2, -32], [-7, -39]]];
  const fl = [[[-33.5, -26, .88], [-27, -35, .95], [-17, -36, 1], [-22, -22, 1]], [[34.5, -26, .88], [28, -35, .95], [18, -36.5, 1], [23, -22, 1]], [[-6, -39, .92], [5, -35, 1], [-7, -26, 1.05], [7, -23, 1.05], [-1, -13, 1]]];
  if (!num(s)) { arcs.forEach(a => p.add(tube(a, 1.7, '#86b24e', { line: .38 }), .25)); heads(p, s, fl.flat().sort((a, b) => a[1] - b[1]).map(([x, y, q]) => [x, y, q]), { bud: q => blade(0, 2, 90, 7.4 * q, 2.7 * q, '#f2b8c8', { veins: 0, mid: 0, prof: 'egg' }), flower: q => F.orchid(7.6 * q, { c: '#f8c4d0' }), c: '#f2b8c8', lean: .35 }); }
  else if (s > 1) arcs.forEach((a, i) => { p.add(tube(a, 1.7, '#86b24e', { line: .38 }), .25); for (const [x, y, q] of fl[i]) p.add(at(s === 3 ? F.orchid(7.6 * q) : join(blade(0, 2, 90, 7 * q, 2.4 * q, '#b8cf6e', { veins: 0, mid: 0, prof: 'egg' })), x, y, { r: x * .35 }), .34, .5, 1.4); });
  for (const q of [[-5, 158, 33, 5.6, .08], [5, 22, 33, 5.6, -.08], [-1, 108, 14, 4.6, .16]]) p.add(leaf(...q), .3);
  return p.obj();
};

// ------------------------------------------------------------ капуста и брокколи
crops.cabbage = s => {
  const c = '#79ba83', k = kOf(s, [0, .7, .97, 1]);
  const leaf = (a, l, w, lit, x = 0, y = -6, bend = 26) => blade(x * k, y * k, a, l * k, w * k, tone(c, lit), { prof: t => t < .16 ? .4 : .4 + .62 * Math.sin((t - .16) / .84 * Math.PI) ** .55 * (t < 1 ? 1 : 0), wave: .07, wn: 5, bend, veins: 5, mid: 1.3, vc: '#e4f6dc', vein: .6, n: 14 });
  if (s === 0) return sprouts(() => sprout(13.2, '#8ec992', { w: .4, prof: 'heart' }));
  const p = new Pile();
  for (const q of [[96, 30, 12, -.2], [70, 31, 12, -.24], [122, 32, 13, -.1], [48, 33, 13, -.22], [146, 36, 13, .02], [26, 36, 13, -.14], [166, 38, 12, .1], [10, 38, 12, -.1]].flatMap((q, i) => { const z = num(s) ? 1 : sizeOf(i, s.n); return z > .25 ? [[q[0], q[1] * z, q[2] * z, q[3]]] : []; })) p.add(leaf(...q), .32);
  if (!num(s)) {
    for (const [q, z] of thin([[108, 28, 11, 0], [76, 28, 11, -.08], [134, 26, 11, .1], [48, 26, 11, -.02], [92, 23, 10, .14], [118, 18, 9, .24], [66, 18, 9, .12], [92, 13, 8, .3]], s, 1)) p.add(leaf(q[0], q[1] * z, q[2] * z, q[3], 0, -9), .32);
    if (s.fruit) p.add(crop1(at(F.cabbage(16.8, { c: '#b7e066' }), 0, -21.6), 0, -11), .4, .4, 1.5);
  } else if (s === 1) { for (const q of [[112, 25, 10, .04], [70, 25, 10, -.04], [92, 19, 9, .16]]) p.add(leaf(...q), .32); return p.obj(); }
  else if (s === 2) { for (const q of [[108, 28, 11, 0], [76, 28, 11, -.08], [134, 26, 11, .1], [48, 26, 11, -.02], [92, 23, 10, .14], [118, 18, 9, .24], [66, 18, 9, .12], [92, 13, 8, .3]]) p.add(leaf(...q, 0, -9), .32); }
  else { for (const q of [[128, 27, 12, .08], [54, 27, 12, -.06]]) p.add(leaf(...q, 0, -8), .32); p.add(at(F.cabbage(16.8, { c: '#b7e066' }), 0, -21.6), .44, .4, 1.5); }
  for (const q of [[172, 30, 10, .16, -5, -4, 12], [8, 30, 10, -.04, 5, -4, 12], [214, 14, 9, .2, -5, -8, 0], [-34, 14, 9, 0, 5, -8, 0], [262, 9, 9.5, .16, -.5, -9.5, 0]].filter((q, i) => num(s) || s.k > .5 || i < 2)) p.add(leaf(...q), .34);
  return p.obj();
};
crops.broccoli = s => {
  const c = '#4a9a7c', k = kOf(s, [0, .7, .97, 1]);
  const leaf = (a, l, w, lit, x = 0, y = -5, bend = 30) => blade(x * k, y * k, a, l * k, w * k, tone(c, lit), { prof: t => t < .2 ? .16 : .16 + .84 * Math.sin((t - .2) / .8 * Math.PI) ** .7 * (t < 1 ? 1 : 0), wave: .12, wn: 5, bend, veins: 5, mid: 1.2, vc: '#cdeedd', vein: .55, n: 14 });
  if (s === 0) return sprouts(() => sprout(13.2, '#66b08c', { w: .3, prof: 'spoon' }));
  const p = new Pile();
  for (const q of [[94, 34, 9, -.18], [70, 35, 9, -.22], [118, 36, 9.4, -.1], [48, 37, 9.4, -.2], [142, 38, 9.4, 0], [28, 38, 9.4, -.14], [162, 39, 9, .08], [12, 39, 9, -.1]].flatMap((q, i) => { const z = num(s) ? 1 : sizeOf(i, s.n); return z > .25 ? [[q[0], q[1] * z, q[2] * z, q[3]]] : []; })) p.add(leaf(...q), .32);
  if (!num(s)) {
    for (const [q, z] of thin([[104, 31, 8, .02], [78, 31, 8, -.06], [130, 28, 8, .12], [52, 28, 8, 0], [92, 24, 7.4, .16], [114, 18, 6.4, .24], [70, 18, 6.4, .12]], s, 1)) p.add(leaf(q[0], q[1] * z, q[2] * z, q[3], 0, -7), .32);
    if (s.fruit) p.add(crop1(at(F.broccoli(18, { c: '#3f9636', stalk: false }), 0, -21), 0, -11), .4, .4, 1.6);
  } else if (s === 1) { for (const q of [[108, 26, 7, .1], [74, 26, 7, 0], [91, 20, 6, .16]]) p.add(leaf(...q), .32); return p.obj(); }
  else if (s === 2) { for (const q of [[104, 31, 8, .02], [78, 31, 8, -.06], [130, 28, 8, .12], [52, 28, 8, 0], [92, 24, 7.4, .16], [114, 18, 6.4, .24], [70, 18, 6.4, .12]]) p.add(leaf(...q, 0, -7), .32); }
  else p.add(at(F.broccoli(18, { c: '#3f9636', stalk: false }), 0, -21), .44, .4, 1.6);
  for (const q of [[170, 29, 8, .16, -5, -4, 14], [10, 29, 8, -.02, 5, -4, 14], [206, 17, 7, .18, -4, -7, 0], [-26, 17, 7, 0, 4, -7, 0], [262, 9, 6.6, .12, -.5, -9.5, 0]].filter((q, i) => num(s) || s.k > .5 || i < 2)) p.add(leaf(...q), .36);
  return p.obj();
};

// ------------------------------------------------------------ тыквенные: зонтики листьев и большой плод впереди
function gourd(stage, { leaf, spots, more = [], fruit, flower, flowers = [], fs = [] }) {
  const S = num(stage) ? null : stage, p = new Pile(), k = kOf(stage, [0, .66, .97, 1]);
  const r1 = spots[0][2], L = stage === 1 ? [[-3, -30, r1, 96, -.1], [-19, -23, r1, 130, .02], [18, -24, r1, 52, -.12], [-28, -11, r1 * .92, 165, .1], [28, -11, r1 * .92, 15, -.1], [1, -15, r1 * .96, 88, .1]] : spots;
  const back = L.filter(q => !q[5]), front = L.filter(q => q[5]);
  const put = ([x, y, r, rot, lit], z = 1) => { p.add(tube([[x * .15 * k, 0], [x * .7 * k, y * .4 * k], [x * k, y * k + r * .1]], S ? lerp(.7, 1.6, S.k) : 1.7, '#8fbf52', { line: .36 }), .2); p.add(leaf(x * k, y * k, r * k * (S ? z * lerp(1.5, 1.08, S.k) : stage === 1 ? 1.08 : 1), rot, lit + (stage === 1 ? .08 : S ? (1 - S.k) * .12 : 0)), .32, .7, 1.8); };
  if (S) { // большие листья появляются по одному, плод растёт от земли
    thinBy([...back, ...more], S, q => Math.abs(q[0] + 2) + (q[1] < -28 ? 4 : 0)).forEach(([q, z]) => put(q, z));
    if (S.bloom) flowers.forEach(([x, y, q = 1, r = 0]) => p.add(at(flower, x * k, y * k, { k: q * S.bloom, r }), .34, .5, 1.4));
    if (S.fruit) fruit(p);
    thin(front, S, 1).forEach(([q, z]) => put(q, z)); return p.obj();
  }
  back.forEach(put);
  if (stage === 2) flowers.forEach(([x, y, q = 1, r = 0]) => p.add(at(flower, x, y, { k: q, r }), .34, .5, 1.4));
  if (stage === 3) { fs.forEach(([x, y, q = 1, r = 0]) => p.add(at(flower, x, y, { k: q, r }), .34, .5, 1.4)); fruit(p); }
  front.forEach(put);
  return p.obj();
}
const curl = (x, y, s = 1) => obj(pen(`M${x} ${y}q${6 * s} -3 ${7 * s} 1t${-3 * s} 2t${5 * s} 1`, '#4d7a2a', 1.5) + pen(`M${x} ${y}q${6 * s} -3 ${7 * s} 1t${-3 * s} 2t${5 * s} 1`, '#a5d05c', .8), silLine(`M${x} ${y}q${6 * s} -3 ${7 * s} 1t${-3 * s} 2t${5 * s} 1`, 1.5));
const gsprout = (h, c) => () => sprout(h, c, { w: .42, prof: 'oval', open: 26 });
crops.pumpkin = s => {
  const c = '#5da233', leaf = (x, y, r, rot, lit) => palm(x, y, r, tone(c, lit), { rot, sq: .7, lobes: LOBES.round, cut: .3, teeth: .035, vc: '#d6ee9c' });
  const fl = F.floret(8, { c: '#ff9a1e', pointed: true, centre: '#ffd23a', w: .5, sq: .8 });
  if (s === 0) return sprouts(gsprout(13.2, '#7fbf46'));
  return gourd(s, { leaf, spots: [[-3, -29, 13, 95, -.12], [-20, -26, 13, 120, .02], [17, -26, 13, 62, -.12], [-30, -15, 12.5, 160, .08], [30, -15, 12.5, 20, -.12], [2, -20, 12.5, 90, .06], [-13, -10, 12, 210, .1], [14, -10, 12, -30, -.02]], more: [[-24, -7, 9.6, 190, .12], [25, -7, 9.6, -10, -.02], [1, -8, 10.5, 270, .1]], flower: fl, flowers: [[-12, -21], [22, -21, .9], [2, -8, .9]], fs: [[-29, -25, .9]],
    fruit: p => { if (!NOW || NOW.fruit > .8) p.add(curl(16, -24), .2); p.add(crop1(at(F.pumpkin(20.5), 0, -16.6)), .42, .6, 1.2); } });
};
crops.melon = s => {
  const c = '#8fc24a', leaf = (x, y, r, rot, lit) => palm(x, y, r, tone(c, lit), { rot, sq: .72, lobes: LOBES.penta, cut: .32, teeth: .05, vc: '#eef8c0' });
  const fl = F.floret(4.6, { c: '#ffd83a', centre: '#f0a020', w: .5 });
  if (s === 0) return sprouts(gsprout(13.2, '#a3cf5c'));
  return gourd(s, { leaf, spots: [[-8, -31, 9.6, 105, -.08], [9, -31, 9.6, 72, -.14], [-22, -26, 10, 135, .04], [23, -25, 10, 48, -.1], [-31, -15, 10, 165, .1], [32, -14, 10, 14, -.1], [0, -22, 10, 90, .06], [-16, -12, 10, 200, .12], [17, -11, 10, -22, 0], [-31, -5.4, 7.6, 190, .14, 1], [31, -5.2, 7.6, -10, -.04, 1]], more: [[-11, -21, 10, 120, .04], [12, -21, 10, 60, -.02], [-23, -15, 9.6, 170, .1], [24, -14, 9.6, 10, -.04], [1, -13, 10, 95, .12], [-7, -6, 8.6, 230, .16], [9, -5.6, 8.6, -50, .06]], flower: fl, flowers: [[-14, -19], [12, -27, .9], [25, -18], [2, -11, .9], [-27, -21, .8]], fs: [[-28, -23], [25, -24, .9]],
    fruit: p => { p.add(crop1(at(F.melon(18.4), 0, -15.6, { r: -8 })), .42, .6, 1.2); } });
};
crops.watermelon = s => {
  const c = '#5f9f5e', leaf = (x, y, r, rot, lit) => palm(x, y, r, tone(c, lit), { rot, sq: .76, lobes: [[0, 1, 28], [46, .92, 26], [90, .8, 26], [130, .64, 30]], cut: .68, teeth: .09, tn: 30, vc: '#a9d39a', vein: .55 });
  const fl = F.floret(4.4, { c: '#ffe04a', centre: '#f0a020', w: .5 });
  if (s === 0) return sprouts(gsprout(13.2, '#83b578'));
  return gourd(s, { leaf, spots: [[-7, -31, 12, 105, -.1], [10, -31, 12, 72, -.16], [-23, -26, 12, 135, .02], [24, -25, 12, 48, -.12], [-31, -14, 12, 165, .08], [32, -14, 12, 14, -.12], [0, -21, 12, 90, .06], [-15, -11, 12, 205, .12], [16, -10, 12, -25, 0], [-32, -5, 8.6, 190, .14, 1], [32, -5, 8.6, -10, -.04, 1]], more: [[-11, -20, 12, 120, .02], [13, -20, 12, 60, -.04], [-23, -14, 11, 170, .08], [24, -13, 11, 10, -.06], [1, -12, 12, 95, .1], [-8, -5.6, 10, 230, .14], [10, -5.2, 10, -50, .04]], flower: fl, flowers: [[-13, -19], [12, -26, .9], [25, -18], [3, -10, .9], [-28, -21, .8]], fs: [[27, -25, .9]],
    fruit: p => { if (!NOW || NOW.fruit > .8) p.add(curl(14, -28), .2); p.add(crop1(at(F.watermelon(19), 0, -17.4)), .42, .6, 1.2); } });
};
crops.zucchini = s => {
  const c = '#6fb246', leaf = (x, y, r, rot, lit) => palm(x, y, r, tone(c, lit), { rot, sq: .8, lobes: LOBES.star, cut: .55, teeth: .08, vc: '#e2f4c0', spots: .4 });
  const fl = F.floret(8, { c: '#ffc21e', pointed: true, centre: '#ffe27a', w: .44, sq: .82 });
  if (s === 0) return sprouts(gsprout(13.2, '#66ae48'));
  return gourd(s, { leaf, spots: [[0, -32, 13, 92, -.14], [-18, -29, 13.5, 125, 0], [19, -29, 13.5, 55, -.14], [-31, -19, 13, 160, .08], [31, -19, 13, 20, -.12], [-8, -20, 12, 110, .1], [10, -20, 12, 70, 0]], more: [[-21, -15, 12, 165, .06], [22, -15, 12, 15, -.08], [1, -13, 12, 92, .1], [-12, -7, 10.5, 220, .14], [13, -7, 10.5, -40, .02], [-30, -8, 9.5, 180, .12], [30, -8, 9.5, 0, -.04]], flower: fl, flowers: [[-16, -14], [17, -13, .95], [1, -9]], fs: [[-33, -24, .85], [33, -24, .85]],
    fruit: p => { if (!NOW) p.add(at(fl, 0, -37, { k: .8 }), .34, .5, 1.4); for (const [x, y, l, r, m] of [[1, -20, 31, 86, 1], [-17, -14.5, 35, 27, 1], [17, -14.5, 35, -27, -1], [0, -6.6, 33, 5, 1]]) p.add(at(crop1(F.zucchini(l, { w: l * .165, c: '#2c8038' })), x, y, { r, kx: m, k: 1 }), .44, .6, 1.4); } });
};

// ------------------------------------------------------------ вьющиеся на палочках
const pole = (p, x0, y0, x1, y1, w = 2.1) => NOW && NOW.step < 5 ? p.add(tube([[x0, y0], [x1, y1]], .9, '#9ccb62', { smoothing: false, line: .4 }), .1) : p.add(tube([[x0, y0], [x1, y1]], NOW ? w * lerp(.62, 1, NOW.k) : w, '#b98246', { smoothing: false, line: .4 }), .2);
const tendril = (x, y, s, r = 0) => { const d = `M0 0q${4 * s} -1 ${5 * s} -4t${-2 * s} -2t${1 * s} 3`; return at(obj(pen(d, '#4d7a2a', 1.3) + pen(d, '#b5dc6c', .7), silLine(d, 1.3)), x, y, { r }); };
crops.pea = s => {
  const c = '#74b866', k = kOf(s, [0, .66, .97, 1]);
  const leaf = (x, y, a, l, lit) => { const p = new Pile(); for (const q of [58, -58]) p.add(blade(x, y, deg(a + q), l, l * .42, tone(c, lit + (q > 0 ? .06 : -.08)), { prof: 'oval', veins: 0, mid: .5, line: .36 }), .2); return p.obj(); };
  if (s === 0) return sprouts(() => { const p = new Pile(); p.add(tube([[0, 0], [1, -7], [0, -15]], 1.2, '#9fd070', { line: .3 }), 0); p.add(leaf(0, -7, 90, 6, -.02), .2); p.add(leaf(0, -13.4, 90, 6.6, .1), .2); return p.obj(); });
  const p = new Pile(), H = 50 * k;
  pole(p, -31 * k, -1, 5 * k, -H); pole(p, 32 * k, -1, -5 * k, -H); pole(p, 1 * k, 0, 0, -H - 1.4 * k);
  const g = rnd('pea'), L = [];
  for (let i = 0; i < (s === 1 ? 20 : 42); i++) { const t = (i + .5) / (s === 1 ? 20 : 42), y = -H * lerp(.05, .94, t), w = lerp(35, 8, t) * k, x = Math.sin(i * 2.4) * w; L.push([x, y, 90 + x * 1.1 * (1 - t) + (g() - .5) * 40, (7.4 - t * 1.6) * (num(s) ? (s === 1 ? .85 : 1) : s.lf * lerp(1.25, 1, s.k) * sizeOf(i, lerp(.45, 1, s.n))), -x / 32 * .16 + t * .22 - .1]); }
  L.sort((a, b) => a[1] - b[1]).forEach(q => q[3] > 1.8 && p.add(leaf(...q), .28));
  if (s === 1) { p.add(tendril(6, -34, 1), 0); return p.obj(); }
  if (!num(s) && s.k < .7) return p.obj();
  for (const q of [[20, -30, 1], [-20, -32, -1], [8, -50, 1]]) p.add(tendril(q[0] * k, q[1] * k, q[2]), 0);
  if (num(s) ? s === 2 : !s.fruit) flowerAt(p, F.floret(4, { c: '#ffffff', shade: '#d8d4ee', n: 4, w: .6 }), [[-20, -15], [-10, -27], [2, -18], [12, -29], [21, -14], [-3, -40], [-27, -6, .9], [8, -8, .9]]);
  else [[-9, -42, 12, 0], [9, -43, -12, 1], [-23, -28, 18, 1], [22, -29, -18, 0], [0, -34, 4, 1], [-13, -22, 9, 0], [12, -22.5, -9, 1], [-29, -17, 16, 0], [28, -17.5, -16, 1], [0, -18, 0, 1]].forEach(([x, y, r, o], i) => p.add(at(crop1(F.peapod(16.5, { isOpen: !!o && (!NOW || NOW.step > 15), n: 5, c: '#8ed83a', pea: '#b9ef5e' })), x, y, { r }), .44, .6, 1.4));
  return p.obj();
};
crops.bean = s => {
  const c = '#4fa53c', k = kOf(s, [0, .66, .97, 1]);
  const leaf = (x, y, a, l, lit) => { const p = new Pile(), m = (q, z, e) => blade(x, y, deg(a + q), l * z, l * .4 * z, tone(c, lit + e), { prof: 'heart', bend: 26, veins: 3, mid: .6, vein: .35 }); p.add(m(66, .86, .05), 0); p.add(m(-66, .86, -.08), 0); p.add(m(0, 1, .02), .24, .3, .7); return p.obj(); };
  if (s === 0) return sprouts(() => sprout(17.6, '#72bb48', { w: .34, prof: 'heart' }));
  const p = new Pile(), H = 52 * k; // три столбика из листвы
  const cols = [[-26, .84], [26, .84], [0, 1]];
  cols.forEach(([x0, q], j) => {
    const x = x0 * k, h = H * q, y0 = j < 2 ? -4 * k : 0;
    pole(p, x, y0, x, y0 - h - 1);
    const N = s === 1 ? 6 : 10;
    for (let i = 0; i < N; i++) { const t = (i + .4) / N, sd = i % 2 ? 1 : -1, z = num(s) ? 1 : sizeOf(i, s.n, j) * s.lf; if (z > .25) p.add(leaf(x + sd * 2.5 * k, y0 - h * (.94 - t * .86), deg(90 - sd * (52 + t * 30)), (s === 1 ? 9 : 11.6) * z * (1 - .2 * (1 - t)), .16 - t * .22 - sd * .05), .3); }
    if (num(s) ? s === 2 : s.bloom) for (const q of [0]) flowerAt(p, F.floret(3.6, { c: '#fbe9ee', shade: '#e2b0c0', n: 4, w: .6 }), [[x - 5, y0 - h * .72], [x + 6, y0 - h * .52], [x - 6, y0 - h * .34], [x + 3, y0 - h * .88, .8]]);
    if (num(s) ? s === 3 : s.fruit) for (const [dx, dy, l, r] of [[-7, .82, 21, 12], [7.4, .78, 21, -12], [0, .96, 20, 2], [-5, .5, 22, 8], [5.6, .47, 22, -9]]) p.add(at(crop1(F.beanpod(l, { bend: dx > 0 ? 1 : -1, w: l * .125 })), x + dx, y0 - h * dy, { r }), .38, .6, 1.2);
  });
  return p.obj();
};
crops.cucumber = s => {
  const c = '#7cbc46', k = kOf(s, [0, .66, .97, 1]);
  const leaf = (x, y, r, rot, lit) => palm(x, y, r, tone(c, lit), { rot, sq: .86, lobes: LOBES.penta, cut: .42, teeth: .07, vc: '#d8f0a8' });
  if (s === 0) return sprouts(gsprout(17.6, '#80bd4a'));
  const p = new Pile(), H = 53 * k;
  // шпалера домиком: две пары скрещённых палок и перекладина
  for (const x of [-24, 24]) { pole(p, (x - 9) * k, x < 0 ? -3 : -1, (x + 3) * k, -H); pole(p, (x + 9) * k, x < 0 ? -1 : -3, (x - 3) * k, -H); }
  pole(p, -31 * k, -H + 3, 31 * k, -H + 3, 2.4);
  const g = rnd('cuc'), L = [];
  for (const [x, y] of [[-29, -46], [-15, -49], [0, -47], [15, -49], [29, -46], [-33, -33], [-21, -36], [-7, -36], [8, -36], [22, -36], [33, -33], [-31, -19], [-17, -23], [-1, -23], [16, -23], [31, -19], [-24, -8], [-8, -10], [9, -10], [25, -8]]) if (grown(s) || y > -40) L.push([x * k, y * k, (8.6 + g() * 1.2) * (num(s) ? (s === 1 ? .86 : 1) : s.lf * lerp(1.2, 1.02, s.k) * sizeOf(L.length, lerp(.3, 1, s.n))), 270 + x * 1.2 + (g() - .5) * 40, -x / 33 * .1 + (-y / 50) * .24 - .12]);
  L.forEach(q => q[2] > 2 && p.add(leaf(...q), .3, .6, 1.5));
  if (s === 1 || (!num(s) && s.step < 11)) return p.obj();
  const fl = F.floret(4.4, { c: '#ffd42e', centre: '#f0a020', w: .5 });
  if (num(s) ? s === 2 : !s.fruit) flowerAt(p, fl, [[-25, -40], [-9, -29], [6, -42], [21, -28], [-20, -15], [12, -15], [30, -40, .9], [0, -5, .8]]);
  else { flowerAt(p, fl, [[-32, -26, .8], [2, -44, .9], [32, -27, .8]]); [[-26, -36, 7], [27, -36, -7], [-10, -37, 3], [11, -37, -3], [-19, -17, 6], [19, -17, -6], [0, -19, 0]].forEach(([x, y, r], i) => p.add(at(crop1(F.cucumber(23.5, { seed: i, c: '#358c30' }), 0, -12), x, y, { r }), .46, .6, 1.5)); }
  return p.obj();
};
crops.grape = s => {
  const c = '#7db741', k = kOf(s, [0, .66, .97, 1]);
  const leaf = (x, y, r, rot, lit) => palm(x, y, r, tone(c, lit), { rot, sq: .88, lobes: LOBES.maple, cut: .55, teeth: .1, tn: 24, vc: '#e8f6b0' });
  if (s === 0) return sprouts(() => { const p = new Pile(); p.add(tube([[0, 0], [1, -6], [0, -12]], 1.4, '#a5764a', { line: .3 }), 0); p.add(palm(-3, -10, 5.4, tone(c, .1), { rot: 150, sq: .85, lobes: LOBES.maple, cut: .5, teeth: .08, tn: 14 }), .2); p.add(palm(3.4, -12, 5.8, tone(c, .02), { rot: 40, sq: .85, lobes: LOBES.maple, cut: .5, teeth: .08, tn: 14 }), .2); return p.obj(); });
  const p = new Pile(), H = 54 * k;
  const wq = num(s) ? 1 : lerp(.6, 1, s.k), bars = num(s) || s.step > 4; // у ростка шпалеры ещё нет
  if (bars) for (const y of [-.4, -.86]) p.add(tube([[-35 * k, H * y], [35 * k, H * y]], 3 * wq, wood, { smoothing: false }), .2);
  if (bars) for (const x of [-31, 31]) p.add(join(tube([[x * k, 0], [x * k, -H]], 4.2 * wq, '#9a6432', { smoothing: false }), at(sphere(0, 0, 2.6 * wq, 1.3 * wq, '#c58d52', { gloss: 0 }), x * k, -H)), .25);
  p.add(tube([[2, 0], [-1, -12 * k], [2, -26 * k], [-1, -44 * k]], 3.2 * wq, '#8a5a34'), .25);
  p.add(tube([[1, -20 * k], [-14 * k, -25 * k], [-30 * k, -22 * k]], 2 * wq, '#8a5a34'), .2); p.add(tube([[1, -20 * k], [14 * k, -26 * k], [30 * k, -22 * k]], 2 * wq, '#8a5a34'), .2);
  const g = rnd('grape'), L = [];
  for (const [x, y] of [[-30, -48], [-17, -51], [-3, -50], [11, -51], [25, -49], [33, -41], [-35, -38], [-22, -41], [-8, -41], [6, -41], [19, -41], [-32, -25], [-18, -29], [16, -29], [32, -26], [-2, -31]]) if (grown(s) || Math.abs(x) > 9 || y > -45) L.push([x * k, y * k, (8.4 + g() * 1.4) * (num(s) ? (s === 1 ? .86 : 1) : s.lf * lerp(1.2, 1.02, s.k) * sizeOf(L.length, lerp(.3, 1, s.n))), 270 + x * 1.3 + (g() - .5) * 50, -x / 35 * .1 + (-y / 50) * .26 - .14]);
  L.forEach(q => q[2] > 2 && p.add(leaf(...q), .3, .6, 1.5));
  if (s === 1 || (!num(s) && s.step < 11)) return p.obj();
  if (!num(s) && !s.fruit) { for (const [x, y] of [[-24, -37], [0, -40], [23, -37], [-13, -26], [13, -26], [-30, -21], [30, -20], [0, -20]]) p.add(at(F.grapes(s.step > 11 ? 1.25 : .95, { c: s.step > 11 ? '#dff0a8' : '#a8d25a', rows: [3, 4, 3, 2, 1] }), x * k, y * k), .3); }
  else if (s === 2) { for (const [x, y] of [[-22, -20], [-5, -22], [12, -21], [27, -18]]) p.add(at(F.grapes(1.3, { c: '#a8d25a', rows: [3, 4, 3, 2, 1] }), x, y), .3); }
  else { [[-24, -39, 2.7], [0, -42, 2.7], [23, -39, 2.7], [-13, -27, 3], [13, -27, 3], [-30, -22, 2.5], [30, -21, 2.5], [0, -21, 2.8]].forEach(([x, y, r], i) => p.add(at(crop1(F.grapes(r, { rows: i > 4 ? [3, 4, 3, 2, 1] : [4, 5, 4, 3, 2, 1], seed: i, stem: false })), x, y), .4, .6, 1.4)); for (const [x, y, r] of [[-20, -43, 6], [18, -44, 6], [-3, -46, 6]]) p.add(leaf(x, y, r, 270 + x, .16), .3, .4, 1.2); }
  return p.obj();
};

// ------------------------------------------------------------ высокие
crops.corn = s => {
  const c = '#6db53c', k = kOf(s, [0, .66, .97, 1]), tassel = num(s) ? +(s > 1) : s.step < 11 ? 0 : s.step === 11 ? .5 : s.step === 12 ? .85 : 1;
  const leaf = (x, y, a, l, w, lit) => blade(x, y, a, l, w, tone(c, lit), { prof: t => t < .15 ? .6 + 2.6 * t : Math.cos((t - .15) / .85 * Math.PI / 2) ** .7, bend: 92, veins: 0, mid: .9, vc: '#e2f5a8', n: 16 });
  if (s === 0) return sprouts(() => { const p = new Pile(); p.add(tube([[0, 0], [0, -10]], 2, '#a9d668', { line: .3 }), 0); for (const [a, l, lit] of [[54, 15, -.05], [128, 15, .1], [86, 19, .05]]) p.add(blade(0, -8, a, l, 2.1, tone('#7cc244', lit), { prof: 'lance', veins: 0, mid: .5, bend: 46 }), .22); return p.obj(); });
  const p = new Pile(), one = (X, Y, q, seed) => {
    const o = new Pile(), H = 60 * k * q, g = rnd('corn' + seed), m = seed % 2 ? 1 : -1;
    if (tassel) { let t = ''; for (const a of [90, 70, 110, 52, 128]) { const e = pol(a, 13 * q * tassel, 0, -H - 1); t += open([[0, -H + 3], [e[0] * .5, -H - 6 * q], [e[0], e[1] + (a === 90 ? 0 : 4)]]); } const tc = num(s) ? '#e2b659' : blend('#c6da84', '#e2b659', Math.min(1, Math.max(0, (s.step - 11) / 3))); o.add(obj(pen(t, tone(tc, -.55), 2) + pen(t, tc, 1.2) + pen(t, tone(tc, .5), .5), silLine(t, 2)), 0); }
    o.add(tube([[0, 0], [0, -H]], 3.6 * q * (num(s) ? 1 : lerp(.5, 1, s.k)), '#86c04a'), 0);
    for (let i = 1; i < 6; i++) o.over(pen(`M-1.7 ${n2(-H * i / 6)}h3.4`, tone(c, -.5), .6, .7));
    const N = s === 1 ? 4 : 6;
    for (let i = 0; i < N; i++) { const t = (i + .2) / N, sd = (i % 2 ? 1 : -1) * m, z = num(s) ? 1 : sizeOf(i, s.n, seed) * lerp(1.25, 1, s.k); if (z > .3) o.add(leaf(0, -H * (.14 + .8 * t), sd > 0 ? 58 + t * 14 : 122 - t * 14, (33 - t * 12) * k * q * z, 3.7 * q * (num(s) ? 1 : lerp(.55, 1, s.k)), -sd * .06 + t * .16 - .1), .28); }
    if (num(s) ? s === 3 : s.fruit) for (const [t, sd] of [[.36, m], [.55, -m]]) { o.add(at(crop1(F.corn(26 * q)), sd * 3.2 * q, -H * t + 5, { r: sd * 19, kx: sd }), .42, .6, 1.3); }
    p.add(at(o.obj(), X, Y), .3);
  };
  one(-19 * k, -4, .92, 1); one(19 * k, -4.6, .94, 2); one(0, 0, 1, 3);
  return at(p.obj(), 0, -.5, { k: .92 });
};
/** Бутон подсолнуха: зелёные листочки корзинкой, из середины показываются жёлтые лепестки. */
const sunBud = r => { const o = new Pile(); for (let i = 0; i < 9; i++) o.add(blade(0, 0, deg(i * 40 + 90), r * 1.2, r * .36, tone('#8cc850', i > 1 && i < 6 ? .1 : -.1), { prof: 'lance', veins: 0, mid: .4 }), .2); if (NOW?.step > 12) for (let i = 0; i < 10; i++) o.add(blade(0, 0, deg(i * 36 + 72), r * .92, r * .24, '#ffcf3a', { prof: 'lance', veins: 0, mid: 0 }), .14); o.add(sphere(0, 0, r * .62, r * .58, NOW?.step > 12 ? '#e8c04a' : '#a8d668', { gloss: .3 }), .24); return o.obj(); };
crops.sunflower = s => {
  const c = '#62ab38', k = kOf(s, [0, .66, .97, 1]), up = num(s) ? +(s > 1) : Math.min(1, Math.max(0, (s.step - 9) / 3));
  const leaf = (x, y, a, l, w, lit) => blade(x, y, a, l * k, w * k, tone(c, lit), { prof: 'heart', bend: 44, veins: 4, mid: .9, vc: '#dcf2a4' });
  if (s === 0) return sprouts(() => sprout(24, '#7dc244', { w: .3, prof: 'oval' }));
  const p = new Pile(), H = 54 * k, bud = r => { const o = new Pile(); for (let i = 0; i < 9; i++) o.add(blade(0, 0, deg(i * 40 + 90), r * 1.15, r * .34, tone('#7dbb46', i > 1 && i < 6 ? .1 : -.1), { prof: 'lance', veins: 0, mid: .4 }), .2); o.add(sphere(0, 0, r * .72, r * .7, '#96cc52', { gloss: .4 }), .3); return o.obj(); };
  if (up) { p.add(tube([[4, 0], [16 * up, -14 * up], [25 * up, -32 * up]], 2.8, '#7cb948'), 0); p.add(tube([[-4, 0], [-16 * up, -14 * up], [-25 * up, -30 * up]], 2.8, '#7cb948'), 0); }
  p.add(tube([[0, 0], [1, -H * .5], [0, -H]], 4.2 * (num(s) ? (s === 1 ? .8 : 1) : lerp(.5, 1, s.k)), '#74b442'), .2);
  for (const [q, z] of thinBy([[0, -36, 34, 21, 8, -.14], [0, -33, 150, 22, 8.4, .02], [0, -25, 22, 28, 9.4, -.12], [0, -21, 163, 29, 9.6, .06], [0, -13, 14, 31, 10, -.08], [0, -10, 168, 31, 10, .1], [0, -6, 52, 18, 7, 0], [0, -5, 126, 17, 7, .14]], s, v => [10, 13, 25, 21, 33, 36, 6, 5].indexOf(-v[1]))) p.add(leaf(q[0], q[1] * k, q[2], q[3] * z * (num(s) ? 1 : lerp(1.2, 1, s.k)), q[4] * z * (num(s) ? 1 : lerp(1.15, 1, s.k)), q[5]), .3);
  if (WILT.v) { // засохший: головка надломилась и свисает
    p.add(tube([[0, -H * .94], [2, -H - 6], [10, -H - 9], [17, -H - 2]], 3.4, '#74b442'), .2); p.add(at(F.sunflower(13.5, { sq: .8 }), 19, -H + 7, { r: 24 }), .34, .6, 1.8);
    return p.obj();
  }
  if (!num(s)) { // макушка: листочки прячутся, когда раскрывается цветок
    const e = s.step < 11 ? 1 : s.step < 13 ? .8 : .6; if (s.step < 14) for (const [a, l, w, lit] of [[60, 17, 5.4, 0], [122, 17, 5.4, .12], [40, 15, 5, -.06], [142, 15, 5, .08], [92, 14, 4.4, .12]]) p.add(leaf(0, -H, a, l * e, w * e, lit), .2);
    if (s.step > 10) heads(p, s, [[26, -33, 12.4], [-26, -31, 12.4], [0, s.step < 14 ? -H - 4 : -55.4, 20.5]], { bud: r => sunBud(r * (r > 15 ? .56 : .6)), flower: r => F.sunflower(r), c: '#f5b62a', lean: .3, order: [.1, .9, .05] });
    return p.obj();
  }
  if (s === 1) { p.add(leaf(0, -H, 60, 15, 5, 0), .2); p.add(leaf(0, -H, 122, 15, 5, .12), .2); p.add(leaf(0, -H, 92, 13, 4, .12), .2); return p.obj(); }
  if (s === 2) { p.add(at(bud(5.6), 25, -33), .3); p.add(at(bud(5.6), -25, -31), .3); p.add(at(bud(9.4), 0, -H - 6), .34, .6, 1.6); }
  else { p.add(at(F.sunflower(12.4), 26, -33, { r: 8 }), .36, .6, 1.8); p.add(at(F.sunflower(12.4), -26, -31, { r: -8 }), .36, .6, 1.8); p.add(at(F.sunflower(20.5), 0, -55.4), .42, .7, 2.2); }
  return p.obj();
};
crops.cane = s => {
  const S = num(s) ? null : s, k = kOf(s, [0, .66, .97, 1]), ripe = s === 3 || (S && S.ear > 0), gold = S ? S.gold : +(s === 3), c = blend('#86ba46', '#cfd04a', gold), lc = '#74b544', E = S ? lerp(.45, 1, S.ear) : 1;
  const leaf = (x, y, a, l, lit) => blade(x, y, a, l, 2.2, tone(lc, lit), { prof: 'lance', bend: 96, veins: 0, mid: .6, vc: '#e4f4b0', n: 16 });
  if (s === 0) return sprouts(() => { const p = new Pile(); for (const [a, l, lit] of [[62, 17, -.05], [120, 17, .1], [92, 23, .05]]) p.add(blade(0, 0, a, l, 1.9, tone('#8cc850', lit), { prof: 'lance', veins: 0, mid: .5, bend: 34 }), .22); return p.obj(); });
  const p = new Pile(), H = 44 * k;
  const one = (X, Y, q, lean, i) => {
    const o = new Pile(), h = H * q, n = 5, w = S ? lerp(1.9, 3.5, S.k) : (ripe ? 3.5 : 3) * (s === 1 ? .8 : 1);
    if (ripe) { // пушистая метёлка
      const f = new Pile('#5a4420'); for (const [a, l, lit] of [[70, 11, -.2], [110, 11, -.06], [80, 14, -.1], [100, 14, .04], [90, 17, .1]]) f.add(blade(0, -h + 1, a, l * E, 1.9 * lerp(.6, 1, E), tone(blend('#c3dc8e', '#ead9b0', gold), lit), { prof: 'oval', teeth: .3, tn: 6, veins: 0, mid: .5, vc: '#fffbe8', bend: 16, line: .3 }), .2);
      o.add(f.obj(), 0);
    }
    for (const [a, l, lit] of [[136, 22, .08], [44, 22, -.1], [112, 21, .12], [68, 21, 0]]) o.add(leaf(0, -h + 1, a, l * (S ? lerp(.55, 1, k) : k), lit), .24);
    for (let j = 0; j < n; j++) { // коленца
      const y0 = -h * j / n, y1 = -h * (j + 1) / n, d = smooth([[-w * .86, y0], [-w * .8, (y0 + y1) / 2], [-w, y1 + .4], [-w * .9, y1], [w * .9, y1], [w, y1 + .4], [w * .8, (y0 + y1) / 2], [w * .86, y0]], true, 8);
      o.add(obj(fill(d, lg(-w, 0, w, 0, [[0, tone(c, .24)], [.3, tone(c, .46)], [.6, c], [1, tone(c, -.45)]]), `stroke="${tone(c, -.8)}" stroke-width="${S ? .2 : .42}"`) + pen(`M${n2(-w * .9)} ${n2(y1 + 1)}h${n2(w * 1.8)}`, S ? tone(c, -.42) : ripe ? '#8d6a2a' : tone(c, -.6), S ? .8 : 1, S ? .6 : .8), sil(d)), 0);
    }
    if (i > 3) o.add(leaf(0, -h * .62, i % 2 ? 40 : 140, 17 * k, i % 2 ? -.04 : .12), .26);
    p.add(at(o.obj(), X, Y, { r: lean }), .34);
  };
  for (const [q, z] of thin([[-6, -6, 1, -3, 0], [8, -6, .98, 3, 1], [-21, -4, .9, -7, 2], [22, -4, .92, 7, 3], [-12, 0, .8, -4, 4], [13, 0, .82, 4, 5], [0, 1, .74, 0, 6]], s)) one(q[0] * k, q[1], q[2] * z, ...q.slice(3));
  for (const [x, a, l, lit] of [[-22, 146, 17, .1], [22, 34, 17, -.08], [-6, 118, 14, .14], [7, 58, 14, 0]]) p.add(leaf(x * k, -1, a, l * k, lit), .3);
  return at(p.obj(), 0, 0, { k: s === 3 || S ? .95 : .93 });
};

// ------------------------------------------------------------ злаки и спаржа
const straw = (x, y, a, l, c, w = 1.1, bend = 26) => blade(x, y, a, l, w, c, { prof: t => t < .8 ? .7 + .3 * Math.sin(t * Math.PI) : Math.cos((t - .8) / .2 * Math.PI / 2) ** .7, veins: 0, mid: 0, line: .32, bend, fold: 1, n: 10 });
crops.wheat = s => {
  const S = num(s) ? null : s, ripe = S ? S.gold > .5 : s === 3, gold = S ? S.gold : +(s === 3), c = blend('#8cc04c', '#e8b23a', gold), k = kOf(s, [0, .64, .96, 1]), g = rnd('wheat'), E = S ? S.ear : +(s > 1), bow = S ? lerp(.45, 1.15, S.droop) : 1;
  if (s === 0) return sprouts(() => { const p = new Pile(); for (const [a, l, lit] of [[60, 13, -.08], [122, 13, .08], [76, 17, 0], [106, 18, .14], [90, 20, .06]]) p.add(straw(0, 0, a, l, tone('#8cc44a', lit), .95), .2); return p.obj(); });
  const p = new Pile(ripe ? '#4a2a08' : '#17260c');
  const L = [];
  for (const [row, n, h, spread] of [[0, 15, 60, 31], [1, 14, 53, 30], [2, 12, 45, 27]]) for (let i = 0; i < n; i++) { const u = (i / (n - 1) - .5) * 2 + (g() - .5) * .08; L.push([u, h * (1 - Math.abs(u) ** 2 * .16) * (1 + (g() - .5) * .07) * k, spread, row]); }
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 12; i++) { const u = (i / 11 - .5) * 2; p.add(straw(u * 15 * k, 0, 90 - u * 40, (34 - r * 5) * k, tone(c, -.3 + r * .1 - u * .05), 1.3, 30), .22, .4, .9); }
    for (const [u, h, sp, row] of L.filter((q, i) => q[3] === r && (!S || sizeOf(i, S.n) > .3)).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))) {
      const x1 = u * sp * k, x0 = u * 13 * k, ear = 17 * E, y1 = -h + ear * .95, lean = u * 20 * bow;
      p.add(tube([[x0, 0], [lerp(x0, x1, .55), y1 * .55], [x1, y1]], 1.25, tone(c, -.12 + r * .06 - u * .06), { line: .34 }), .2, .4, .9);
      if (E) p.add(at(F.wheatEar(17 * lerp(.45, 1, E), { c: vary(tone(blend('#a9d25e', '#efb83c', gold), r * .06 - u * .08), g, .03, 5), lean: u * 14 * bow * (S && S.droop > .5 ? 2 : 1), awn: 1, n: 5 }), x1, y1, { r: lean }), .32, .5, 1);
      else p.add(straw(x1, y1, 90 - lean * 1.4, 12 * (S ? lerp(.6, 1, S.k) : 1), tone(c, .1), 1), .2);
    }
  }
  for (const [x, a, l, lit] of [[-16, 142, 17, .1], [16, 38, 17, -.1], [-8, 118, 17, .12], [8, 62, 17, 0], [0, 92, 18, .1]]) p.add(straw(x * k, 0, a, l * k, tone(c, lit), 1.5, 40), .28);
  return at(p.obj(), 0, 0, { k: s === 1 ? .78 : .88 });
};
crops.rice = s => {
  const S = num(s) ? null : s, ripe = S ? S.ear > 0 : s === 3, gold = S ? S.gold : 1, c = S ? blend('#74bd48', '#a8c450', S.gold) : s === 3 ? '#93c24c' : '#74bd48', k = kOf(s, [0, .76, 1.05, 1]), g = rnd('rice'), E0 = S ? S.ear : 1, bow = S ? S.droop : 1;
  if (s === 0) return sprouts(() => { const p = new Pile(); for (const [a, l, lit] of [[52, 13, -.1], [130, 13, .06], [70, 17, -.02], [112, 17, .12], [84, 20, .02], [98, 21, .1]]) p.add(straw(0, 0, a, l, tone('#7cc65a', lit), .8, 34), .18); return p.obj(); });
  const p = new Pile(ripe ? '#3c2c08' : '#17260c');
  // лист риса тонкий и сильно изогнут, метёлки свисают дугой
  for (let i = 0; i < 46; i++) { const u = ((i * .618) % 1 - .5) * 2, r = i / 46; if (S && sizeOf(Math.floor((i * 17) % 46), S.n) < .3) { g(); continue; } p.add(straw(u * 8 * k, 0, 90 - u * 52, (56 - Math.abs(u) * 9) * k * (1 - r * .22) * (.94 + g() * .1), tone(c, -.26 + r * .4 - u * .08), S ? lerp(.9, 1.35, S.k) : 1.35, S ? 8 + Math.abs(u) * 70 : 34 + Math.abs(u) * 44), .2, .4, .9); }
  if (ripe) { // тяжёлые метёлки свисают во все стороны, в середине - на зрителя
    const E = [];
    for (let i = 0; i < 9; i++) E.push([(i / 8 - .5) * 2, 0]);
    for (let i = 0; i < 8; i++) E.push([(i / 7 - .5) * 1.8, 1]);
    for (let i = 0; i < 7; i++) E.push([(i / 6 - .5) * 1.5, 2]);
    for (const u of [-.3, .32, .02]) E.push([u, 3]); // середина свисает на зрителя
    for (const [u, row] of E) {
      const sd = u >= 0 ? 1 : -1, x1 = u * (24 - row * 2), y1 = -(58 - row * 9 - Math.abs(u) ** 1.6 * 15 + (g() - .5) * 3), fx = sd * (4 + Math.abs(u) * 7), mv = (a, b) => [x1 + fx * lerp(a[0], b[0], bow), y1 + lerp(a[1], b[1], bow) * lerp(.55, 1, E0)], arc = [[u * 7, 0], [x1 * .6, y1 * .7], [x1, y1], mv([.12, -4.4], [.5, -1.2]), mv([.3, -8.8], [.95, 4.6]), mv([.55, -13], [1.12, 14.5])];
      p.add(tube(arc.slice(0, 4), 1, blend('#8cc456', '#b9c050', gold), { line: .3 }), .2);
      const o = new Pile('#4a2a08'), seed = vary(tone(blend('#bcdc7c', '#f3da8c', gold), row * .05 - .06), g, .02, 4), n = 11, Q = [arc[2], arc[3], arc[4], arc[5]];
      const bz = t => { const f = t * 3, i = Math.min(2, Math.floor(f)), q = f - i; return [lerp(Q[i][0], Q[i + 1][0], q), lerp(Q[i][1], Q[i + 1][1], q)]; };
      for (let j = 0; j < n; j++) for (const q of [-1, 1]) { const t = .1 + .9 * j / (n - 1), a = bz(Math.max(0, t - .12)), b = bz(t), an = Math.atan2(-(b[1] - a[1]), b[0] - a[0]) * 180 / Math.PI; o.add(blade(b[0], b[1], deg(an + q * 40), 4.5 * lerp(.5, 1, E0), 1.45 * lerp(.45, 1, E0), tone(seed, q * sd > 0 ? .16 : -.12), { prof: 'oval', veins: 0, mid: 0, line: .34 }), .24, 0, .4); }
      p.add(o.obj(), .34, .4, 1);
    }
  }
  return at(p.obj(), 0, 0, { k: s === 3 || S ? .92 : 1, kx: .84 });
};
crops.asparagus = s => {
  const S = num(s) ? null : s, c = S ? blend('#55a852', '#4b9c51', S.ear) : s === 3 ? '#3f9150' : '#55a852', k = S ? S.k * lerp(1, .88, S.ear) : [0, .66, .97, .86][s];
  const plume = (x, y, a, l, lit) => { // воздушная веточка: тонкие иголочки
    const p = new Pile(), sd = a <= 90 ? -1 : 1; let X = x, Y = y, d1 = '', d2 = '', d3 = ''; const pts = [[x, y]], g = rnd('pl' + a + x + l);
    for (let i = 1; i <= 12; i++) { const A = a + sd * 30 * (i / 12) ** 1.3; X += Math.cos(A * Math.PI / 180) * l / 12; Y -= Math.sin(A * Math.PI / 180) * l / 12; pts.push([X, Y]); if (i > 2) for (const q of [1, -1]) { const L = l * .3 * Math.sin((i - 1) / 12 * Math.PI) ** .7 + 1.6, e = pol(A + q * 46, L, X, Y); d1 += M([X, Y], e); for (const t of [.35, .6, .85]) for (const z of [1, -1]) { const b = [lerp(X, e[0], t), lerp(Y, e[1], t)]; const w = M(b, pol(A + q * 46 + z * 40, L * .34, ...b)); if (g() < .5) d2 += w; else d3 += w; } } }
    const cc = tone(c, lit), all = d1 + d2 + d3 + open(pts);
    p.add(obj(pen(all, tone(cc, -.72), 1.5) + pen(open(pts), tone(cc, .1), 1) + pen(d1 + d2, cc, .85) + pen(d3, tone(cc, .36), .8), silLine(all, 1.3)), 0);
    return p.obj();
  };
  if (s === 0) return sprouts(() => { const p = new Pile(); p.add(at(F.asparagus(11, { w: 1.5 }), -3.4, 0, { r: -10 }), 0); p.add(at(F.asparagus(12, { w: 1.5 }), 3.4, 0, { r: 9 }), 0); p.add(at(F.asparagus(20, { w: 1.9 }), 0, 0), .25); return p.obj(); });
  const p = new Pile();
  const L = [[92, 56, -.14], [110, 55, -.06], [72, 55, -.16], [128, 50, .02], [54, 50, -.12], [144, 45, .08], [36, 45, -.1], [156, 38, .12], [24, 38, -.06]];
  for (const [[a, l, lit], z] of (S ? thin(L, s) : (s === 1 ? L.filter((_, i) => i > 0 && i < 7) : L).map(q => [q, 1]))) p.add(plume((90 - a) * .06, 0, a, l * k * z, lit + (s === 1 ? .08 : 0)), .24);
  if (S) {
    for (const [[a, l, lit], z] of thin([[100, 40, .08], [80, 40, 0], [122, 34, .14], [58, 34, .02], [90, 26, .16]], s, 1)) p.add(plume(0, 0, a, l * k * z, lit), .24);
    if (S.ear) for (const [x, h, r, y = 0] of [[-13, 50, -11, -4], [13, 51, 11, -4], [0, 57, 0, -5], [-23, 39, -19, -2], [23, 40, 19, -2], [-7, 45, -5, -1], [8, 46, 6, -1], [-16, 32, -13], [16, 33, 13], [0, 37, 1, 1]]) p.add(at(F.asparagus(h * S.ear, { w: 4.1 * lerp(.45, 1, S.ear), c: blend('#c4e08c', '#94cf4a', S.gold) }), x * lerp(.7, 1, S.ear), y, { r }), .34, .7, 1);
    return at(p.obj(), 0, 0, { k: .96, kx: .84 });
  }
  if (s === 1) { p.add(plume(0, 0, 100, 20, .16), .24); p.add(plume(0, 0, 76, 20, .08), .24); return at(p.obj(), 0, 0, { k: .84 }); }
  if (s === 2) { for (const [a, l, lit] of [[100, 40, .08], [80, 40, 0], [122, 34, .14], [58, 34, .02], [90, 26, .16]]) p.add(plume(0, 0, a, l, lit), .28); return at(p.obj(), 0, 0, { k: .92, kx: .8 }); }
  for (const [x, h, r, y = 0] of [[-13, 50, -11, -4], [13, 51, 11, -4], [0, 57, 0, -5], [-23, 39, -19, -2], [23, 40, 19, -2], [-7, 45, -5, -1], [8, 46, 6, -1], [-16, 32, -13], [16, 33, 13], [0, 37, 1, 1]]) p.add(at(F.asparagus(h, { w: 4.1, c: '#94cf4a' }), x, y, { r }), .4, .7, 1);
  return at(p.obj(), 0, 0, { k: .96, kx: .84 });
};

// ------------------------------------------------------------ засохшие
const DRY = ['#b98a4e', '#a5763e', '#c79a5c', '#94683a'];
const dryLeaf = (x, y, a, l, w, i, bend = 80) => blade(x, y, a, l, w, DRY[i % 4], { prof: 'lance', wave: .3, wn: 2, bend, veins: 2, mid: .6, vc: '#e6c890' });
export const withered = {
  withered_low: () => { const p = new Pile('#2c1808'); [[90, 21, 3.6], [116, 25, 4], [64, 25, 4], [140, 29, 4], [40, 29, 4], [160, 32, 3.8], [20, 32, 3.8], [104, 17, 3.6], [74, 17, 3.6], [150, 19, 3.6], [30, 19, 3.6]].forEach(([a, l, w], i) => p.add(dryLeaf(0, -1, a, l, w, i, 86), .3)); return p.obj(); },
  withered_bush: () => {
    const p = new Pile('#2c1808'), st = [[[0, 0], [-9, -14], [-24, -27]], [[0, 0], [9, -15], [25, -26]], [[0, 0], [-2, -18], [-8, -36]], [[0, 0], [4, -18], [12, -36]], [[-6, -12], [-20, -14], [-33, -12]], [[6, -12], [20, -14], [33, -11]], [[1, -18], [2, -28], [1, -38]]];
    for (const q of st) p.add(horn(q, 2.8, 1, '#8d6238'), .2);
    const g = rnd('wb'); st.forEach((q, i) => { for (const t of [.55, .8, 1]) for (const z of [0, 1]) { const b = [lerp(q[1][0], q[2][0], (t - .5) * 2), lerp(q[1][1], q[2][1], (t - .5) * 2)]; p.add(dryLeaf(b[0], b[1], deg(z ? 210 + g() * 40 : -30 - g() * 40), 9 + g() * 4, 2.6, i + z, 40), .28); } });
    return p.obj();
  },
  withered_tall: () => {
    const p = new Pile('#2c1808');
    const one = (X, Y, H, m, i) => { // стебель надломлен, верхушка свисает
      const o = new Pile('#2c1808'), bx = m * 5, by = -H * .72;
      o.add(tube([[bx, by], [bx + m * 9, by - 4], [bx + m * 16, by + 10]], 2.4, '#b58a4c'), 0); o.add(tube([[0, 0], [m * 1, by * .5], [bx, by]], 3.2, '#a87c42'), .2);
      o.add(obj(flat(`M${bx - 1.8} ${by + 1}l-1 -5l2 2l1 -4l1.4 4l2 -2l-1 5z`, '#d9b476') + pen(`M${bx - 1.8} ${by + 1}l-1 -5l2 2l1 -4l1.4 4l2 -2l-1 5`, '#5a3a18', .45), sil(`M${bx - 1.8} ${by + 1}l-1 -5l2 2l1 -4l1.4 4l2 -2l-1 5z`)), 0);
      [[.25, 1], [.36, -1], [.55, 1], [.64, -1]].forEach(([t, sd], j) => o.add(dryLeaf(bx * t, by * t * 1.35, sd > 0 ? 48 : 132, 22, 2.8, i + j, 118), .28));
      o.add(dryLeaf(bx + m * 14, by + 5, m > 0 ? -50 : 230, 15, 2.6, i, 30), .28); o.add(dryLeaf(bx + m * 9, by - 3, m > 0 ? -70 : 250, 14, 2.4, i + 1, 20), .28);
      p.add(at(o.obj(), X, Y), .28);
    };
    one(-15, -3, 60, -1, 0); one(16, -3, 62, 1, 2); one(0, 0, 77, 1, 1);
    return p.obj();
  },
  withered_flower: () => {
    const p = new Pile('#2c1808');
    const head = r => { const o = new Pile('#2c1808'); for (let i = 0; i < 9; i++) o.add(dryLeaf(0, 0, deg(180 + i * 22.5), r, r * .2, i, 10), .25); o.add(sphere(0, -.6, r * .46, r * .4, '#7a4e28', { gloss: 0 }), .3); return o.obj(); };
    for (const q of [[122, 24, 3.4, 1], [58, 24, 3.4, 2], [150, 26, 3.4, 3], [30, 26, 3.4, 0]]) p.add(dryLeaf(0, 0, q[0], q[1], q[2], q[3], 96), .28);
    for (const [x0, x1, h, m] of [[-2, -13, 34, -1], [2, 14, 35, 1], [0, 1, 40, 1]]) { p.add(tube([[x0, 0], [x1 * .8, -h * .7], [x1, -h], [x1 + m * 7, -h + 1], [x1 + m * 9.4, -h + 8]], 1.9, '#a17a40'), .22); p.add(at(head(9), x1 + m * 9.6, -h + 9, { r: -m * 14 }), .32, .4, 1.2); }
    for (const q of [[108, 15, 3, 2], [70, 15, 3, 1]]) p.add(dryLeaf(0, 0, q[0], q[1], q[2], q[3], 90), .28);
    return p.obj();
  },
};

export const CROP_IDS = Object.keys(crops);
export const cropObj = (id, stage) => crops[id](stage);
/** Общий свет: сверху слева солнце, у земли полумрак. Так ряды читаются даже в сплошном поле. H - высота растения. */
export const sunny = (o, H, a = 1) => inside(o.m, o.s + fill(`M-120 ${-H - 20}h240v${H + 40}h-240z`, lg(-H * .3, -H, H * .18, 3, [[0, '#fffbd0', .24 * a], [.4, '#fffbd0', 0], [.6, '#0c1f10', 0], [1, '#0c1f10', .3 * a]])));
const ROOTS = new Set(['radish', 'beet', 'carrot', 'onion', 'red_onion', 'potato', 'pumpkin', 'melon', 'watermelon', 'zucchini']); // плоды лежат на земле, их не затемняем
const HEIGHT = { corn: 72, sunflower: 76, wheat: 64, rice: 64, cane: 64, asparagus: 64, pea: 56, bean: 56, cucumber: 56, grape: 56 };
/** Растение с обводкой: crop('tomato', 3). Ноги в (0,0). */
export const crop = (id, stage) => ink(sunny(crops[id](stage), (HEIGHT[id] || 45) * [.36, .64, .96, 1][stage], stage ? (stage === 3 && ROOTS.has(id) ? .5 : 1) : .6), .62, '#33280f');
export const dry = name => ink(sunny(withered[name](), 44, .8), .62, '#3a2410');

// ------------------------------------------------------------ шестнадцать шагов роста
/** Рост в долях полного: ту же лестницу высот задаёт pictures.py. */
export const STEP = [0, .05, .11, .18, .26, .35, .45, .56, .67, .78, .87, .92, .95, .97, .99, 1];
const FAMILY = { roots: ['radish', 'potato', 'carrot', 'onion', 'beet', 'red_onion'], heads: ['cabbage', 'zucchini', 'broccoli', 'pumpkin', 'melon', 'watermelon'], flowers: ['daisy', 'violet', 'sunflower', 'orchid', 'rose', 'tulip', 'gerbera'], ears: ['wheat', 'cane', 'rice', 'asparagus'] };
export const familyOf = id => Object.keys(FAMILY).find(f => FAMILY[f].includes(id)) || 'fruits';
/** Каким урожай бывает по дороге: совсем маленький, наполовину выросший, начинающий краснеть. */
const HALF = { radish: '#f08ba4', potato: '#e6c894', carrot: '#fbb46c', onion: '#eccb88', beet: '#c4637f', red_onion: '#bf7a9c', tomato: '#f2a24a', pepper: '#e8d860', corn: '#f3dc84', pea: '#a4dc62', strawberry: '#f29a86', chili: '#f4a24a', cucumber: '#62a842', raspberry: '#f0a0a6', eggplant: '#a184c0', grape: '#ab98cc', blackberry: '#c2586a', blueberry: '#9db0dc', bean: '#dfe0a4', cabbage: '#b0da6a', zucchini: '#57a04a', broccoli: '#5aa84a', pumpkin: '#f0bf62', melon: '#dfdc86', watermelon: '#9bcc5a' };
const YOUNG_ROOT = ['#f6f0d6', '#f4e9c8'], YOUNG = ['#d6e8a6', '#b4d672'];
/** Все числа шага: рост k, доля листьев n, размер листа lf, цветы bloom, урожай fruit, колосья ear, их золото gold и наклон droop. */
export function growth(id, step) {
  const fam = familyOf(id), H = HEIGHT[id] || { radish: 38, potato: 38, carrot: 38, onion: 38, beet: 38, red_onion: 38, cabbage: 42, zucchini: 42, broccoli: 42, pumpkin: 42, melon: 42, watermelon: 42, strawberry: 42, raspberry: 42, blackberry: 42, blueberry: 42 }[id] || 48;
  const k = (12 + STEP[step - 1] * (H - 12)) / H, pick = (list, from) => step < from ? 0 : list[Math.min(list.length - 1, step - from)];
  const S = { step, k, n: [.2, .24, .3, .38, .46, .55, .65, .76, .88][step - 1] ?? 1, lf: .3 + .7 * k, bloom: 0, fruit: 0, ear: 0, gold: 0, droop: 0, raw: null };
  if (fam === 'fruits') { S.bloom = step === 11 ? .6 : step === 12 ? 1 : 0; S.fruit = pick([.38, .6, .87, 1], 13); S.raw = [YOUNG[0], YOUNG[1], HALF[id]][step - 13] || null; if (id === 'tea') { S.fruit = pick([.42, .62, .84, 1], 13); S.raw = null; if (step === 16) S.bloom = 1; } }
  if (fam === 'roots') { S.fruit = pick([.3, .43, .62, .88, 1], 12); S.raw = [YOUNG_ROOT[0], YOUNG_ROOT[1], blend(YOUNG_ROOT[1], HALF[id], .6), HALF[id]][step - 12] || null; if (id === 'potato' && step === 11) S.bloom = 1; }
  if (fam === 'heads') { S.bloom = step === 11 ? 1 : 0; S.fruit = pick([.22, .4, .62, .88, 1], 12); S.raw = ['#e2efb6', '#cbe394', '#b4d876', HALF[id]][step - 12] || null; }
  if (fam === 'ears') { S.ear = pick(id === 'asparagus' ? [.3, .5, .7, .9, 1] : [.42, .7, .86, .96, 1], 12); S.gold = pick([0, .12, .42, .74, 1], 12); S.droop = pick([0, .08, .25, .62, 1], 12); }
  return S;
}
/** Растение id на шаге 1..16 без обводки. wilt - увядание (засохшее). */
export function step16(id, step, { wilt = 0, bare = false } = {}) {
  const S = growth(id, step); if (bare) Object.assign(S, { fruit: 0, bloom: 0, ear: id === 'asparagus' ? 0 : S.ear, step: 10 });
  NOW = S; F.RAW.c = S.raw; WILT.v = wilt;
  try {
    if (step <= 2) return crops[id](0);
    if (step < 5) { // три маленьких кустика почти касаются друг друга, потом срастаются в один
      const one = familyOf(id) === 'roots' || id === 'bean' || id === 'pea' || id === 'corn', a = step === 3, o = crops[id]({ ...S, k: a ? .27 : .33, n: (a ? .34 : .42) + (familyOf(id) === 'roots' ? .08 : 0), lf: a ? .46 : .52 });
      if (one) return at(o, 0, 0, { kx: a ? .72 : .84 });
      const p = new Pile(); for (const [x, y, z] of a ? [[-6.6, -1.4, .7], [7, -2, .68], [0, 0, .92]] : [[-4.6, -1.2, .7], [4.8, -1.8, .7], [0, 0, 1]]) p.add(at(o, x, y, { k: z, kx: (x > 0 ? -z : z) * (a ? .82 : .9) }), .18); return p.obj();
    }
    return crops[id](S);
  } finally { NOW = null; F.RAW.c = null; WILT.v = 0; }
}
