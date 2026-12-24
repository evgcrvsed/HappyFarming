// Временные картинки: 20 плодовых деревьев в трёх состояниях (зелёное, в цвету, с плодами) и окрестности фермы.
import { smooth, ell, rnd } from './lib.mjs';
import { Pile, obj, sil, silLine, at, join, inside, ink, vol, grain, sphere, orb, shine, tone, vary, toLch, blade, palm, LOBES, tube, horn, fill, flat, pen, lg, rg, M, open, n2, pol, lerp, clamp } from './things-kit.mjs';
import * as F from './things-fruit.mjs';
import * as T from './things-treefruit.mjs';

const deg = a => { a = ((a % 360) + 360) % 360; return a > 270 ? a - 360 : a; };

// ------------------------------------------------------------ крона
/** Пышный ком листвы: тёмная гуща и листья кольцами, сверху слева светлее. leaf(x, y, угол, длина, свет, g) */
export function clump(x, y, r, { c, leaf, len = 8.5, n = 1, seed = '', lit = 0, sq = .9 }) {
  const p = new Pile(), g = rnd('cl' + seed + x + ',' + y), b = smooth([...Array(9)].map((_, i) => { const q = pol(i * 40 + g() * 20, r * (.8 + g() * .1), x, y); return [q[0], y + (q[1] - y) * sq]; }));
  p.add(obj(flat(b, tone(c, -.55 + lit)), sil(b)), 0);
  for (const [t, m, s] of [[.82, 15, .34], [.58, 11, .3], [.34, 7, .28], [.1, 3, .26]]) {
    const k = Math.round(m * n * Math.sqrt(r / 16)), L = [];
    for (let i = 0; i < k; i++) { const a = (i + g() * .5) / k * 360 + t * 90, [ux, uy] = pol(a, 1); L.push([x + ux * (r * t - len * .3), y + (uy * (r * t - len * .3) - (1 - t) * r * .22) * sq, a, (-ux * .4 - uy * .8) * (.26 + t * .28) + (1 - t) * .12 + (g() - .5) * .09, ux, uy]); }
    L.sort((q, w) => q[1] - w[1]);
    for (const [X, Y, a, l] of L) p.add(leaf(X, Y, deg(a + (g() - .5) * 26), len * (.88 + g() * .24), l + lit, g), s, .5, 1.1);
  }
  return p.obj();
}
// расположение комьев: [x, y, радиус], от дальних к ближним
const SHAPE = {
  round: [[-16, -71, 15], [15, -72, 15], [0, -77, 15.5], [-25, -56, 14], [25, -57, 14], [-10, -60, 16], [11, -61, 16], [-19, -42, 14], [20, -43, 14], [1, -47, 16]],
  wide: [[-19, -68, 14.5], [18, -69, 14.5], [0, -75, 17], [-26, -54, 14], [26, -55, 14], [-11, -60, 16], [13, -60, 16], [-21, -42, 14], [22, -43, 14], [0, -47, 16]],
  tall: [[-9, -78, 12.5], [9, -78, 12.5], [0, -82, 12], [-18, -65, 13.5], [18, -66, 13.5], [0, -68, 15.5], [-22, -49, 13.5], [22, -50, 13.5], [-8, -53, 15], [9, -54, 15], [-13, -38, 12], [14, -38, 12], [0, -41, 13]],
  oak: [[-14, -72, 14.5], [14, -73, 14.5], [0, -77, 15], [-26, -61, 14], [26, -62, 14], [-9, -62, 16], [11, -62, 16], [-26, -45, 13.5], [26, -46, 13.5], [-11, -45, 14], [13, -46, 14], [1, -50, 15]],
};
/** Ствол с корнями и ветками, уходящими в крону. */
export function trunk(c = '#9c6a3e', { w = 11, h = 40, lean = 0, twist = 0, forks = [[-15, -46], [15, -47]], roots = 1 } = {}) {
  const p = new Pile('#2c1808'), r = roots, X = t => lean * t + Math.sin(t * Math.PI * 2) * twist;
  for (const [x, y] of forks) p.add(horn([[X(.55), -h * .55], [lerp(X(.7), x, .5), lerp(-h * .7, y, .55)], [x, y]], w * .62, w * .3, tone(c, -.12)), 0);
  const L = [], R = [], hw = t => w / 2 * (1 + .85 * r * Math.max(0, 1 - t / .22) ** 2 - .16 * t);
  for (let i = 0; i <= 8; i++) { const t = i / 8; L.push([X(t) - hw(t), -h * t]); R.push([X(t) + hw(t), -h * t]); }
  const d = smooth([[X(0) - w * .3, 1.2], ...L, ...R.reverse(), [X(0) + w * .35, 1.4], [X(0), .4]], true, 7);
  let bark = ''; const g = rnd('bark' + w + h);
  for (let i = 0; i < 9; i++) { const u = (g() - .5) * .8, t = g() * .75; bark += `M${n2(X(t) + u * w)} ${n2(-h * t)}q${n2((g() - .5) * 2)} ${n2(-h * .07)} ${n2((g() - .5) * 1.4)} ${n2(-h * (.12 + g() * .08))}`; }
  p.add(obj(fill(d, lg(-w * .7, 0, w * .75, 0, [[0, tone(c, .06)], [.28, tone(c, .3)], [.55, c], [1, tone(c, -.55)]]), `stroke="${tone(c, -.8)}" stroke-width=".45"`) + inside(sil(d), pen(bark, tone(c, -.6), .7, .6) + pen(bark, tone(c, .5), .5, .35).replace('<path', '<path transform="translate(-.8 0)"') + fill(`M-60 ${-h - 4}h120v${h * .62}h-120z`, lg(0, -h * .98, 0, -h * .42, [[0, '#1a0d04', .62], [1, '#1a0d04', 0]]))), sil(d)), .2);
  return p.obj();
}
export const leafy = (o = {}) => (c, w = .34) => (x, y, a, l, lit) => blade(x, y, a, l, l * w, tone(c, lit), { prof: 'egg', veins: 0, mid: .45, line: .34, bend: 14, n: 8, ...o });

/** Подложка под крону: закрывает узкие щели между соседними комьями, иначе обводка слипается там в тёмные точки. */
const filler = (S, c) => { let d = ''; S.forEach(([x, y, r], i) => S.slice(i + 1).forEach(([X, Y, R]) => { const q = Math.hypot(X - x, Y - y), m = Math.min(r, R); if (q < (r + R) * .92) d += ell((x + X) / 2, (y + Y) / 2, Math.sqrt(m * m - q * q / 4) * .98 + 1.4, Math.sqrt(m * m - q * q / 4) * .9 + 1.4); })); return obj(flat(d, tone(c, -.42)), sil(d)); };
/** Дерево: ствол, крона из комьев, потом цветы или плоды. */
function tree(state, { c, leaf, shape = 'round', len = 8.5, n = 1, seed, tr = trunk(), bloom, ripe, spots }) {
  const j = rnd('shape' + seed), p = new Pile(), S = (typeof shape === 'string' ? SHAPE[shape] : shape).map(([x, y, r]) => [x + (j() - .5) * 4, y + (j() - .5) * 3, r + (j() - .5) * 1.6]);
  if (tr) p.add(tr, 0);
  p.add(filler(S, c), 0);
  S.forEach(([x, y, r], i) => p.add(clump(x, y, r, { c, leaf, len, n, seed: seed + i, lit: (-(y + 58) / 34) * .13 - x / 40 * .08 }), i ? .46 : 0, .7, 3));
  if (state === 'bloom') bloom(p);
  if (state === 'ripe') ripe(p);
  return p.obj();
}
/** Точки на кроне: ровно разбросаны, не ближе gap друг к другу. */
function scatter(seed, n, gap, { cx = 0, cy = -59, rx = 39, ry = 31 } = {}) {
  const g = rnd(seed), L = [];
  for (let i = 0; i < 9000 && L.length < n; i++) { const a = g() * 360, r = Math.sqrt(g()), q = pol(a, 1), x = cx + q[0] * rx * r, y = cy + q[1] * ry * r; if (L.every(b => (b[0] - x) ** 2 + ((b[1] - y) * 1.12) ** 2 > gap * gap)) L.push([x, y]); }
  return L.sort((a, b) => a[1] - b[1]);
}
const flowersOn = (mk, n = 54, gap = 7, o) => p => { const g = rnd('fl' + n + gap); scatter('bloom' + n, n, gap, o).forEach(([x, y], i) => p.add(at(mk(i, g), x, y, { r: g() * 360 }), .32, .5, 1.3)); };
/** Плоды с парой листиков над черешком, чтобы сидели в кроне, а не поверх неё. */
const fruitOn = (mk, spots, leaf, { len = 6.5, sh = .42 } = {}) => p => { const g = rnd('fr' + spots.length); spots.forEach(([x, y, k = 1], i) => { p.add(at(mk(i, g), x, y, { k, r: (g() - .5) * 16 }), sh, .7, 2); if (leaf) { p.add(leaf(x - .5, y - 4.4 * k, 150 + g() * 30, len, .12, g), .3); p.add(leaf(x + .5, y - 4.4 * k, 20 + g() * 25, len, -.02, g), .3); } }); };
const SP = [[-17, -78], [2, -83], [18, -77], [-29, -63], [-10, -67], [9, -68], [29, -63], [-19, -52], [0, -55], [19, -53], [-30, -45], [-10, -40], [10, -40], [30, -46], [0, -31]];
const flower = o => F.floret(3.7, { c: '#ffffff', shade: '#d9e0f2', centre: '#ffd84a', sq: 1, ...o });
const std = (id, c, o) => s => { const L = o.leaf || leafy(o.lo)(c, o.lw); return tree(s, { c, leaf: L, seed: id, ...o, bloom: o.bloom, ripe: o.ripe(L) }); };
const bark = { warm: '#a06c40', grey: '#8f7a62', dark: '#7d5232', red: '#a8623c', olive: '#9a8a6a' };

export const trees = {
  cherry: std('cherry', '#5fab38', { lo: { teeth: .1, tn: 6 }, lw: .36, tr: trunk(bark.red, { w: 9.5 }), bloom: flowersOn((i, g) => flower({ c: i % 3 ? '#fff4f6' : '#ffd3dc', shade: '#f4a9ba' }), 74, 6),
    ripe: L => fruitOn(() => T.cherries(3.9), SP.map(([x, y]) => [x, y + 3]), null) }),
  pomegranate: std('pome', '#3f9440', { lw: .24, len: 8.8, n: 1.15, tr: trunk(bark.grey, { w: 9, forks: [[-13, -46], [14, -48], [2, -50]] }), bloom: flowersOn(i => { const p = new Pile('#4a0c04'); p.add(F.floret(4.4, { n: 6, c: '#ff5a24', shade: '#c22a10', centre: '#ffd23a', sq: 1, w: .4 }), 0); return p.obj(); }, 40, 8.4),
    ripe: L => fruitOn(() => T.pomegranate(6.6), SP.filter((_, i) => i !== 1), L) }),
  pear: std('pear', '#6cae34', { shape: 'tall', lo: { prof: 'heart' }, lw: .4, len: 8, tr: trunk(bark.warm, { w: 9.5, h: 38 }), bloom: flowersOn(() => flower({ c: '#ffffff', shade: '#e6ecd2', centre: '#e8c04a' }), 70, 6, { rx: 31, ry: 35, cy: -60 }),
    ripe: L => fruitOn(() => T.pear(15.5), [[-10, -80], [9, -81], [-21, -66], [0, -68], [21, -67], [-25, -50], [-9, -53], [11, -54], [26, -51], [-15, -37], [2, -39], [18, -38]], L) }),
  apple: std('apple', '#5da838', { shape: 'wide', tr: trunk(bark.warm, { w: 11 }), bloom: flowersOn(i => flower({ c: i % 3 ? '#fff6f6' : '#ffd0d6', shade: '#f6b0bc' }), 66, 6.4), ripe: L => fruitOn(() => T.apple(6.6), SP, L) }),
  plum: std('plum', '#6f9c42', { lw: .3, lo: { teeth: .08, tn: 6 }, tr: trunk(bark.dark, { w: 9, lean: 2 }), bloom: flowersOn(() => flower({ c: '#ffffff', shade: '#d6dcf4', centre: '#ffe27a' }), 78, 5.8), ripe: L => fruitOn(() => T.plum(5.8), SP, L) }),
  buckthorn: std('buck', '#8fae84', { lw: .15, len: 10.5, n: 1.5, lo: { prof: 'lance', bend: 8, mid: .4 }, tr: trunk(bark.grey, { w: 8.5, forks: [[-14, -46], [14, -48], [-3, -52]] }), bloom: flowersOn(() => F.floret(2.5, { n: 4, c: '#ffe04a', centre: '#f0a020', sq: 1 }), 100, 4.8),
    ripe: () => p => { const g = rnd('buck'); [[-16, -78, 20], [2, -82, -6], [18, -76, -24], [-29, -62, 34], [-11, -65, 12], [8, -66, -10], [28, -62, -34], [-21, -47, 26], [-2, -50, 4], [17, -48, -20], [-9, -35, 14], [12, -36, -14], [32, -47, -30], [-33, -47, 30]].forEach(([x, y, r], i) => p.add(at(T.seaberries(16, { r: 2.2, n: 17, seed: i }), x, y, { r }), .42, .6, 1.6)); } }),
  lemon: std('lemon', '#74b52c', { lw: .3, lo: { mid: .55 }, tr: trunk(bark.warm, { w: 9 }), bloom: flowersOn(() => flower({ c: '#ffffff', shade: '#e4ead0', pointed: true, w: .4, centre: '#ffcf3a' }), 50, 7.4), ripe: L => fruitOn((i, g) => at(T.lemon(5.8), 0, 0, { r: 60 + g() * 50 }), SP, L) }),
  lime: std('lime', '#2f8c3e', { lw: .34, tr: trunk(bark.grey, { w: 9 }), bloom: flowersOn(() => flower({ c: '#ffffff', shade: '#d4e6d0', pointed: true, w: .4, centre: '#ffe27a' }), 54, 7), ripe: L => fruitOn((i, g) => at(T.lime(5.4, { c: '#b2ea3e' }), 0, 0, { r: 70 + g() * 40 }), SP, L) }),
  apricot: std('apri', '#7db53a', { lo: { prof: 'heart' }, lw: .42, len: 8, tr: trunk(bark.red, { w: 10 }), bloom: flowersOn(i => flower({ c: i % 4 ? '#ffe6e4' : '#ffc9c8', shade: '#f0a0a0' }), 74, 6), ripe: L => fruitOn(() => T.apricot(6.3), SP, L) }),
  hazel: std('hazel', '#6aa63c', { shape: 'wide', lo: { prof: 'heart', teeth: .1, tn: 7, veins: 2 }, lw: .46, len: 9.4, n: .86, tr: (() => { const p = new Pile('#2c1808'); for (const q of [[[-5, 0], [-9, -18], [-20, -44]], [[5, 0], [10, -18], [21, -44]], [[-2, 0], [-3, -20], [-7, -48]], [[2, 1], [4, -20], [8, -48]]]) p.add(horn(q, 6.6, 3.4, '#a87c50'), .28); return p.obj(); })(),
    bloom: () => {}, ripe: () => p => [[-17, -76], [1, -82], [18, -76], [-29, -61], [-9, -65], [11, -65], [29, -61], [-19, -48], [1, -50], [20, -48], [-8, -35], [11, -35]].forEach(([x, y], i) => p.add(at(T.nuts(4.4), x, y, { r: i % 2 ? 8 : -8 }), .46, .6, 1.8)) }),
  grapefruit: std('grape', '#3c9444', { shape: 'wide', lw: .4, len: 9.2, tr: trunk(bark.warm, { w: 11 }), bloom: flowersOn(() => flower({ c: '#ffffff', shade: '#dfe8d8', centre: '#ffd23a' }), 46, 7.8), ripe: L => fruitOn(() => T.grapefruit(7.8, { green: false }), [[-15, -75], [6, -80], [22, -71], [-28, -58], [-6, -61], [13, -58], [30, -53], [-18, -43], [1, -42], [19, -39]], L) }),
  oak: std('oak', '#5a9c36', { shape: 'oak', leaf: (x, y, a, l, lit) => blade(x, y, a, l * 1.12, l * .36, tone('#5a9c36', lit), { teeth: .34, tn: 4, veins: 0, mid: .5, line: .34, bend: 10, prof: 'drop' }), tr: trunk('#8a6038', { w: 15, h: 42, forks: [[-18, -48], [18, -49], [0, -52]] }), len: 9.4,
    bloom: () => {}, ripe: () => p => { const g = rnd('oak'); SP.forEach(([x, y]) => { p.add(at(T.acorn(9.4), x - 2.4, y, { r: 16 }), .4, .5, 1.5); p.add(at(T.acorn(9.4), x + 2.8, y + 1.4, { r: -14 }), .4, .5, 1.5); }); } }),
  orange: std('orange', '#48a036', { lw: .36, lo: { mid: .55 }, tr: trunk(bark.warm, { w: 9.5 }), bloom: flowersOn(() => flower({ c: '#ffffff', shade: '#e0e8d4', pointed: true, w: .42, centre: '#ffc23a' }), 56, 7), ripe: L => fruitOn(() => T.orange(6.5, { green: false }), SP, L) }),
  olive: std('olive', '#93ab78', { lw: .16, len: 9.6, n: 1.35, lo: { prof: 'lance', bend: 8, mid: .5 }, tr: trunk(bark.olive, { w: 12, h: 42, twist: 2.4, forks: [[-17, -46], [17, -47], [2, -50]] }), bloom: flowersOn(() => F.floret(2.4, { n: 4, c: '#fffbe0', shade: '#e6dfa8', centre: '#ffd84a', sq: 1 }), 110, 4.6),
    ripe: () => p => { const g = rnd('oliv'); SP.forEach(([x, y], i) => { for (const [dx, dy, k] of [[-3.4, 0, 0], [3.2, .8, 1], [0, 4.2, 2]]) p.add(at(T.olive(3.6, { c: (i + k) % 3 ? '#5d7a2a' : '#352c48' }), x + dx, y + dy, { r: dx * 5 }), .38, .4, 1.3); }); } }),
  avocado: std('avo', '#55a040', { lw: .34, len: 11, n: .82, lo: { mid: .6, veins: 2 }, tr: trunk(bark.grey, { w: 10 }), bloom: flowersOn(() => F.floret(2.7, { n: 6, c: '#e2ee7a', shade: '#a8c23c', centre: '#f0c23a', sq: 1, pointed: true }), 84, 5.4), ripe: L => fruitOn(() => T.avocado(16.5, { c: '#2f5722' }), [[-14, -76], [6, -80], [21, -74], [-28, -60], [-9, -62], [11, -62], [29, -58], [-19, -45], [0, -45], [19, -44], [-1, -32]], (x, y, a, l, lit, g) => blade(x, y - 2, a, l * 1.2, l * .4, tone('#7cc050', lit), { prof: 'egg', veins: 0, mid: .5, line: .34, bend: 14 })) }),
};
// серёжки у орешника и дуба: висят из листвы
const catkin = (l, c) => { const p = new Pile('#3a3008'); for (let i = 0; i < 9; i++) { const t = i / 8; p.add(sphere(Math.sin(t * 5) * .5, t * l, 1.5 * (1 - t * .3), 1.25, tone(c, i % 2 ? .1 : -.1), { gloss: 0, line: .3 }), .18, 0, .3); } return p.obj(); };
const withCatkins = (id, c, n, l) => { const f = trees[id]; trees[id] = s => { const o = f(s); if (s !== 'bloom') return o; const p = new Pile(), g = rnd('cat' + id); p.add(o, 0); scatter('cat' + id, n, 9.4, { rx: 34, ry: 27, cy: -63 }).forEach(([x, y]) => { p.add(at(catkin(l * (.85 + g() * .3), c), x - 1.6, y, { r: 6 }), .34, .4, 1.2); p.add(at(catkin(l * (.8 + g() * .3), c), x + 1.8, y + .6, { r: -8 }), .34, .4, 1.2); }); return p.obj(); }; };
withCatkins('hazel', '#f2d23c', 19, 10.5); withCatkins('oak', '#dfe65a', 24, 6.6);

// ------------------------------------------------------------ особые: крыжовник, ель, опята, маракуйя, банан
trees.gooseberry = s => {
  const c = '#6fae3c', leaf = (x, y, a, l, lit) => palm(...pol(a, l * .45, x, y), l * .56, tone(c, lit), { rot: a, sq: .92, lobes: LOBES.maple, cut: .55, teeth: .1, tn: 14, vein: .4, vc: '#def0a8', line: .34 });
  const p = new Pile('#2c1808');
  for (const q of [[[-3, 0], [-10, -12], [-24, -22]], [[3, 0], [11, -12], [25, -22]], [[-1, 1], [-4, -14], [-9, -28]], [[1, 1], [5, -14], [11, -28]]]) p.add(horn(q, 3.2, 1.6, '#a58058'), .2);
  const S = [[-14, -41, 11], [14, -42, 11], [0, -44, 12], [-27, -29, 11], [27, -30, 11], [-10, -31, 13], [12, -31, 13], [-24, -16, 10], [24, -16, 10], [0, -18, 13]]; p.add(filler(S, c), 0);
  S.forEach(([x, y, r], i) => p.add(clump(x, y, r, { c, leaf, len: 9, n: 1.12, seed: 'goose' + i, lit: (-(y + 30) / 24) * .1 - x / 40 * .08 }), i ? .42 : 0, .6, 2.2));
  if (s === 'bloom') flowersOn(() => F.floret(2.7, { c: '#f3fbdc', shade: '#c9dc92', centre: '#d8b84a', sq: 1 }), 46, 6.4, { cy: -29, rx: 34, ry: 20 })(p);
  if (s === 'ripe') { [[-15, -46], [1, -48], [16, -46], [-28, -33], [-10, -36], [9, -36], [28, -33], [-20, -22], [-1, -25], [18, -23], [-29, -13], [-9, -12], [10, -12], [29, -14]].forEach(([x, y], i) => { p.add(at(T.gooseberry(4.6), x - 2.2, y, { r: 8 }), .42, .5, 1.6); if (i % 2 === 0) p.add(at(T.gooseberry(4.2), x + 4, y + 3.4, { r: -10 }), .42, .5, 1.6); }); }
  return at(p.obj(), 0, 0, { k: .92, kx: .98 });
};
trees.spruce = s => {
  const c = '#2f8052', p = new Pile('#0c1f14'), g = rnd('spruce');
  p.add(trunk('#8a5c38', { w: 8, h: 26, forks: [] }), 0);
  const tiers = [[-15, 37, 17], [-27, 33, 16], [-39, 28, 15], [-51, 23, 14], [-62, 18, 13], [-72, 13, 11], [-81, 8, 9]], paw = (x, y, a, l, w, lit) => blade(x, y, a, l, w, tone(c, lit), { prof: t => .16 + .84 * Math.sin(Math.PI * Math.min(1, t * .92 + .06)) ** .8, teeth: .5, tn: 11, veins: 0, mid: .8, vc: tone(c, .42), line: .3, bend: 14, fold: .86 });
  tiers.forEach(([y, w, d], j) => {
    const o = new Pile('#0c1f14'), n = Math.max(4, Math.round(w / 3.3)), base = `M${n2(-w * .8)} ${n2(y + d * .1)}Q0 ${n2(y + d * .55)} ${n2(w * .8)} ${n2(y + d * .1)}L0 ${n2(y - d * 1.1)}z`;
    o.add(obj(flat(base, tone(c, -.6)), sil(base)), 0);
    const L = []; for (let i = 0; i <= n; i++) L.push((i / n - .5) * 2);
    L.sort((q, r) => Math.abs(r) - Math.abs(q));
    for (const u of L) { const tx = u * w, ty = y + d * (.62 - Math.abs(u) * .62) + (g() - .5) * 2, bx = tx * .25, by = y - d * .72, a = Math.atan2(-(ty - by), tx - bx) * 180 / Math.PI, l = Math.hypot(tx - bx, ty - by); o.add(paw(bx, by, deg(a), l * 1.06, 3.1 + w * .062, -u * .12 - .06 + j * .02 + (1 - Math.abs(u)) * .06), .3, .3, 1.1); if (s === 'bloom') { const e = pol(a, l * .84, bx, by); for (const q of [-24, 24, 0]) o.add(blade(e[0], e[1], deg(a + q), q ? 4.2 : 5.6, q ? 1.15 : 1.5, tone('#94d852', -u * .1), { prof: 'oval', veins: 0, mid: .3, line: .3 }), .2, .2, .5); } }
    p.add(o.obj(), j ? .5 : 0, .3, 2.6);
  });
  for (const a of [90, 64, 116]) p.add(paw(0, -82, a, 13, 2.6, a > 90 ? .16 : .04), .3);
  if (s === 'bloom') [[-8, -71], [7, -68], [-14, -57], [2, -59], [14, -56], [-20, -45], [-5, -47], [10, -45], [22, -43], [-25, -31], [-10, -33], [5, -34], [19, -31], [-31, -17], [-16, -19], [0, -20], [15, -18], [30, -16]].forEach(([x, y], i) => { const k = new Pile('#3a0c10'), cc = i % 3 ? '#f0705c' : '#f59a6a'; for (let j = 4; j >= 0; j--) for (const m of j % 2 ? [-1, 1] : [0]) k.add(sphere(m * 1.05, -1.3 * j, 1.75 - j * .16, 1.35, tone(cc, .24 - j * .02 - m * .1), { gloss: 0, line: .28 }), .2, 0, .4); p.add(at(k.obj(), x, y, { r: x * .5, k: 1.12 }), .42, .5, 1.4); });
  if (s === 'ripe') [[-9, -72], [8, -70], [-14, -58], [2, -60], [15, -57], [-20, -45], [-5, -47], [11, -46], [23, -44], [-26, -31], [-11, -33], [5, -34], [19, -32], [-30, -17], [-15, -19], [1, -20], [16, -19], [30, -17]].forEach(([x, y], i) => p.add(at(T.cone(12.5, { c: i % 3 ? '#b87a42' : '#a46a38' }), x, y, { r: -x * .35 }), .44, .6, 1.6));
  return p.obj();
};
/** Пень: rx, ry - срез, h - высота. */
export function stump(rx, ry, h, c = '#9a7048', seed = 'st') {
  const p = new Pile('#2c1808'), g = rnd(seed), d = smooth([[-rx, -h], [-rx * 1.02, -h * .5], [-rx * 1.14, -h * .2], [-rx * 1.5, -1.5], [-rx * 1.05, 1.5], [-rx * .5, -.6], [-rx * .1, ry * .55], [rx * .45, -.2], [rx * 1.02, 1.8], [rx * 1.46, -2], [rx * 1.12, -h * .22], [rx * 1.0, -h * .5], [rx, -h], [0, -h + ry]]);
  let b = ''; for (let i = 0; i < 26; i++) { const u = (g() - .5) * 1.9, y0 = -h * (.12 + g() * .8); b += `M${n2(u * rx)} ${n2(y0 + ry * (1 - u * u) * .5)}q${n2((g() - .5) * 2)} ${n2(h * .1)} ${n2(u * 1.6)} ${n2(h * (.14 + g() * .2))}`; }
  p.add(obj(fill(d, lg(-rx * 1.2, 0, rx * 1.3, 0, [[0, tone(c, -.05)], [.25, tone(c, .22)], [.55, tone(c, -.1)], [1, tone(c, -.6)]]), `stroke="${tone(c, -.8)}" stroke-width=".5"`) + inside(sil(d), pen(b, tone(c, -.62), 1, .65) + pen(b, tone(c, .4), .6, .4).replace('<path', '<path transform="translate(-1 0)"')), sil(d)), 0);
  const top = '#e2bd84', e = ell(0, -h, rx, ry); let r = '';
  for (const k of [.82, .64, .47, .31, .16]) r += ell(rx * .06 * (1 - k), -h, rx * k, ry * k);
  p.add(obj(fill(e, lg(-rx, -h - ry, rx, -h + ry, [[0, tone(top, .35)], [1, tone(top, -.2)]]), `stroke="${tone(c, -.6)}" stroke-width="1.1"`) + pen(r, tone(top, -.5), .55, .7) + pen(M([0, -h], [rx * .8, -h - ry * .3]) + M([0, -h], [-rx * .5, -h + ry * .7]), tone(top, -.6), .5, .7), sil(e)), 0);
  return p.obj();
}
export const moss = (pts, c = '#7fae3a', seed = 'm') => { const g = rnd(seed), d = smooth(pts), p = new Pile('#1c2a08'); p.add(obj(fill(d, lg(0, Math.min(...pts.map(q => q[1])), 0, Math.max(...pts.map(q => q[1])), [[0, tone(c, .3)], [1, tone(c, -.3)]]), `stroke="${tone(c, -.7)}" stroke-width=".4"`), sil(d)), .3); let s = ''; const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); for (let i = 0; i < 40; i++) { const x = lerp(x0, x1, g()), y = lerp(y0, y1, g()); s += `<ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(.7 + g() * .7)}" ry="${n2(.5 + g() * .4)}" fill="${tone(c, (g() - .4) * .8)}" opacity=".7"/>`; } return obj(p.s + inside(sil(d), s), sil(d)); };
trees.honey_fungus = s => {
  const p = new Pile('#2c1808');
  p.add(blade(-15, -24, 104, 15, 2.6, '#8cc24a', { veins: 0, mid: .5, bend: 12 }), 0); p.add(blade(-15, -24, 74, 13, 2.4, '#7ab53e', { veins: 0, mid: .5, bend: 12 }), .2);
  p.add(stump(23, 9.4, 24, '#9a7048', 'honey'), 0);
  p.add(moss([[-24, -24], [-18, -29], [-8, -26], [-10, -19], [-16, -11], [-20, -5], [-25, -10]], '#86b43c', 'h1'), .3); p.add(moss([[12, -4], [20, -9], [30, -4], [31, 0], [20, 1]], '#7aa836', 'h2'), .3);
  for (const [x, y, a, l] of [[-17, -25, 118, 12], [-15, -26, 90, 17], [-13, -25, 64, 13], [24, -3, 60, 9], [25, -3, 100, 10]]) p.add(blade(x, y, a, l, 2, tone('#86c446', a > 90 ? .14 : 0), { veins: 0, mid: .4, bend: 18, line: .36 }), .25);
  const M1 = [[9, -24, .6, 0], [14, -23, .5, .5], [4.6, -22.6, .44, -.5], [-3, -6, .6, 0], [2, -4.6, .48, .6], [-7.6, -4.4, .44, -.5], [18, -11, .46, .6], [-25, -2, .42, -.4], [-20.6, -1, .34, .4], [30, -1, .4, .3]];
  if (s === 'bloom') for (const [x, y, k, lean] of M1) p.add(at(T.mushroom(17, { c: '#e2a656', w: 5.2, lean }), x, y, { k: k * 1.05 }), .4, .4, 1);
  if (s === 'ripe') { // целая семья: сзади повыше, спереди пониже
    for (const [x, y, h, lean] of [[-6, -24, 15, -.6], [3, -25, 18, 0], [12, -24, 16, .5], [19, -22, 13, .8], [-1, -20, 13, -.3], [8, -19, 14, .2]]) p.add(at(T.mushroom(h, { lean, w: h * .42, c: '#eeb258' }), x, y), .46, .5, 1.5);
    for (const [x, y, h, lean] of [[-21, -5, 13, -.8], [-13, -6, 15, -.4], [-4, -6, 16.5, 0], [6, -5.6, 15, .3], [15, -5, 14, .7], [24, -4, 12, .9], [-27, -1, 12, -.8], [-17, -1, 14, -.5], [-8, .4, 15, -.2], [2, 1, 16, 0], [12, .4, 15, .3], [21, 0, 13, .6], [30, 0, 11, .7]]) p.add(at(T.mushroom(h, { lean, w: h * .44, c: x % 2 ? '#eaa94c' : '#f2bb62' }), x, y), .46, .5, 1.5);
  }
  return p.obj();
};
trees.passion = s => {
  const c = '#4c9f3e', p = new Pile(), leaf = (x, y, a, l, lit) => palm(...pol(a, l * .4, x, y), l * .6, tone(c, lit), { rot: a, sq: .92, lobes: [[0, 1, 34], [62, .84, 32], [128, .4, 40]], cut: .62, teeth: .03, tn: 16, vein: .45, vc: '#c8e89a', line: .34 });
  const post = '#b07a44';
  p.add(tube([[-29, -52], [29, -53]], 4, post, { smoothing: false }), 0);
  p.add(join(tube([[0, 0], [0, -88]], 6.4, post, { smoothing: false }), at(sphere(0, 0, 3.6, 1.8, tone(post, .3), { gloss: 0, line: .4 }), 0, -88)), .2);
  let gr = ''; for (const x of [-1.6, .4, 1.9]) gr += `M${x} -3v-14m.4 -3v-12`; p.over(pen(gr, tone(post, -.5), .5, .6));
  // лоза обвивает столб
  for (const [y, m] of [[-2, 1], [-13, 1], [-24, 1]]) p.add(tube([[-4.4, y], [0, y - 4.6], [4.6, y - 7.6]], 2.2, '#6f9a3a'), .3);
  const S = [[-14, -72, 13], [14, -73, 13], [0, -80, 13.5], [-25, -58, 12.5], [25, -59, 12.5], [-10, -62, 14.5], [11, -62, 14.5], [-24, -43, 11.5], [25, -43, 11.5], [-8, -47, 13], [10, -47, 13], [-28, -31, 8], [28, -31, 8]]; p.add(filler(S, c), 0);
  S.forEach(([x, y, r], i) => p.add(clump(x, y, r, { c, leaf, len: 10.4, n: 1.05, seed: 'pas' + i, lit: (-(y + 56) / 34) * .12 - x / 40 * .08 }), i ? .44 : 0, .7, 2.8));
  for (const [x, y, m] of [[-36, -40, -1], [36, -44, 1], [-20, -84, -1], [31, -26, 1]]) { const d = `M${x} ${y}q${4 * m} -1 ${5 * m} -4t${-2 * m} -2t${m} 3`; p.add(obj(pen(d, '#41701f', 1.5) + pen(d, '#a9d65c', .8), silLine(d, 1.5)), 0); }
  if (s === 'bloom') { // страстоцвет: белые лепестки, фиолетовая бахрома
    const f = new Pile('#241a4a'); for (let i = 0; i < 10; i++) f.add(at(blade(0, 0, 0, 6.4, 1.6, '#ffffff', { prof: 'oval', veins: 0, mid: 0, line: .32, grad: .6 }), 0, 0, { r: i * 36 }), .14, 0, .3);
    let fr = ''; for (let i = 0; i < 26; i++) fr += M(pol(i * 360 / 26, 1.4), pol(i * 360 / 26, 4)); f.over(pen(fr, '#6a4fd0', .62) + pen(fr, '#b9a6ff', .25) + `<circle r="1.5" fill="#fdf6c0" stroke="#5a3a9a" stroke-width=".4"/>`); for (const a of [90, 210, 330]) f.over(pen(M([0, 0], pol(a, 2.2)), '#4a2a7a', .55)); for (const a of [30, 102, 174, 246, 318]) f.over(`<ellipse cx="${n2(pol(a, 1.9)[0])}" cy="${n2(pol(a, 1.9)[1])}" rx=".7" ry=".42" fill="#e9d83a"/>`);
    [[-15, -76], [3, -83], [18, -74], [-28, -60], [-8, -64], [11, -62], [29, -58], [-20, -46], [0, -49], [21, -45], [-29, -33], [9, -35]].forEach(([x, y], i) => p.add(at(f.obj(), x, y, { r: i * 23, k: .98 }), .4, .5, 1.6));
  }
  if (s === 'ripe') fruitOn(() => T.passion(5.8), [[-15, -77], [2, -82], [17, -76], [-28, -60], [-9, -65], [10, -64], [28, -61], [-19, -48], [1, -51], [20, -48], [-28, -34], [-7, -36], [11, -36], [28, -33]], (x, y, a, l, lit) => blade(x, y, a, l, l * .3, tone('#8cc84c', lit), { prof: 'egg', veins: 0, mid: .4, line: .32 }), { len: 5.6 })(p);
  return p.obj();
};
trees.banana = s => {
  const c = '#5cb03a', p = new Pile(), tc = '#9db256';
  // лист: огромная лопасть с жилками и надрывами по краю
  const leaf = (a, l, w, lit, bend = 78, x = 0, y = -46) => blade(x, y, a, l, w, tone(c, lit), { prof: t => t < .1 ? .1 + t * 4 : .5 + .52 * Math.sin((t - .1) / .9 * Math.PI) ** .7 * (t < .995 ? 1 : 0) - (t > .8 ? (t - .8) * 2.4 : 0), teeth: .1, tn: 7, bend: bend + 14, veins: 9, vein: .45, mid: 1.4, vc: '#d9f0a0', n: 18, fold: .72 });
  for (const q of [[98, 46, 8.4, -.16, 52], [70, 48, 8.6, -.2, 62], [124, 48, 8.6, -.08, 64], [44, 49, 8.8, -.16, 74], [150, 49, 8.8, .02, 76]]) p.add(leaf(...q), .36, .6, 2.2);
  const st = new Pile('#2c3008'), d = smooth([[-6.4, .6], [-7.4, -4], [-5.8, -14], [-5, -32], [-4.2, -50], [4.2, -50], [5, -32], [6, -14], [7.6, -4], [6.6, .8], [0, 1.6]], true, 7);
  st.add(obj(fill(d, lg(-7, 0, 7, 0, [[0, tone(tc, .1)], [.3, tone(tc, .34)], [.6, tc], [1, tone(tc, -.5)]]), `stroke="${tone(tc, -.78)}" stroke-width=".5"`) + inside(sil(d), pen('M-6 -8Q0 -4 6.4 -11M-5.6 -20Q0 -15 5.8 -24M-5 -32Q0 -27 5.4 -36M-4.6 -43Q0 -39 5 -46', '#7a6a2c', 1, .7) + pen('M-3 -2Q-2 -20 -2.4 -46M2.6 -2Q2 -20 2 -46', tone(tc, -.4), .5, .5) + fill(d, lg(0, -52, 0, -34, [[0, '#14240a', .6], [1, '#14240a', 0]]))), sil(d)), 0);
  p.add(st.obj(), .3);
  if (s === 'ripe') { p.add(tube([[2, -47], [14, -52], [19, -44]], 2.4, '#a8b04a'), .3); p.add(tube([[-2, -47], [-13, -52], [-18, -43]], 2.4, '#a8b04a'), .3); p.add(at(T.bananas(17), -18, -42), .46, .6, 2); p.add(at(T.bananas(17), 19, -43), .46, .6, 2); p.add(at(T.bananas(18.5), 0, -39), .46, .6, 2); }
  if (s === 'bloom') { p.add(tube([[2, -47], [13, -54], [18, -46], [18, -38]], 2.6, '#a8b04a'), .3); const b = new Pile('#2a0408'); for (const [a, l, w, lit] of [[290, 15, 4.6, -.2], [250, 15, 4.6, 0], [270, 19, 6, .08]]) b.add(blade(0, 0, deg(a), l, w, tone('#a3262e', lit), { prof: 'egg', veins: 3, mid: .6, vc: '#e06a5a', line: .45, bend: 0 }), .3); b.add(blade(-1, 1, 214, 8, 2.8, '#b8343a', { prof: 'egg', veins: 0, mid: .5, bend: -20 }), .3); p.add(at(b.obj(), 18, -39), .46, .6, 2); }
  for (const q of [[108, 40, 8, .1, 66], [62, 40, 8, -.04, 72], [164, 44, 8.4, .12, 60], [18, 44, 8.4, -.08, 60], [88, 34, 7, .16, 84]]) p.add(leaf(...q), .4, .6, 2.4);
  return at(p.obj(), 0, 0, { k: .98 });
};

export const TREE_IDS = Object.keys(trees);
export const treeObj = (id, state) => trees[id](state);
const lightOn = (o, H, a = 1) => inside(o.m, o.s + fill(`M-120 ${-H - 20}h240v${H + 40}h-240z`, lg(-H * .3, -H * .98, H * .22, -H * .2, [[0, '#fffbd0', .26 * a], [.42, '#fffbd0', 0], [.6, '#0c1f10', 0], [1, '#0c1f10', .3 * a]])));
/** Дерево с обводкой: tree('apple', 'green' | 'bloom' | 'ripe'). Ноги в (0,0). */
export const treeSvg = (id, state) => ink(lightOn(trees[id](state), 96), .7, '#2f2612');
