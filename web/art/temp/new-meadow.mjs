// Мелочи на лугу и окрестности в четырёх временах года (листы 98-100), облака и дождевые тучи (7, 250).
import { smooth, ell, rnd } from './lib.mjs';
import { Pile, obj, sil, silLine, at, inside, ink, orb, grain, sphere, shine, tone, blade, palm, LOBES, tube, horn, fill, flat, pen, lg, rg, M, open, n2, pol, lerp, uid, SOFT } from './things-kit.mjs';
import * as F from './things-fruit.mjs';
import * as T from './things-treefruit.mjs';
import { stump, moss } from './things-trees.mjs';

/** Мягкая подача: контуры кусочков тоньше, тени между ними слабее. */
const soft = f => { const was = { ...SOFT }; Object.assign(SOFT, { k: .5, sh: .72 }); try { return f(); } finally { Object.assign(SOFT, was); } };
const GREEN = { summer: '#a3bc60', spring: '#b5d56a', autumn: '#d6ba74', winter: '#d3c298' }, EDGE = { summer: '#6b8040', spring: '#6c8a3c', autumn: '#8f713e', winter: '#8c8996' };
const deg = a => { a = ((a % 360) + 360) % 360; return a > 270 ? a - 360 : a; };
const hair = (x, y, a, l, w, c, bend = 34) => blade(x, y, a, l, w, c, { prof: t => t < .7 ? .75 + .25 * Math.sin(t * Math.PI) : Math.cos((t - .7) / .3 * Math.PI / 2) ** .8, veins: 0, mid: w > 1 ? .25 : 0, line: .24, bend, fold: 1, n: 9 });
const FALL = ['#e3b85a', '#d98f4e', '#c9654a', '#e0a63f', '#cf7a45', '#c8b04c'];

// ------------------------------------------------------------ снег
const S = { hi: '#fffefb', body: '#f2f5fc', lo: '#cbd9f0', lilac: '#d3cfeb', edge: '#a9b9da' };
const snowFill = (d, x0, y0, x1, y1) => fill(d, lg(x0, y0, x1, y1, [[0, S.hi], [.42, S.body], [.8, S.lo], [1, S.lilac]]), `stroke="${S.edge}" stroke-width=".35" stroke-linejoin="round"`);
/** Мягкий холмик снега шириной w и высотой h, низ почти плоский. */
function mound(w, h, x = 0, y = 0, seed = 1) {
  const g = rnd('mnd' + seed), k = () => .92 + g() * .14, d = smooth([[x - w / 2, y - h * .06], [x - w * .43, y - h * .5 * k()], [x - w * .23, y - h * .9 * k()], [x + w * .05, y - h], [x + w * .28, y - h * .8 * k()], [x + w * .44, y - h * .42 * k()], [x + w / 2, y - h * .04], [x + w * .3, y + h * .16], [x - w * .28, y + h * .16]], true, 6.5);
  const spark = [[-.22, .62], [.12, .74], [.3, .42], [-.36, .3], [0, .34]].map(([u, v]) => `<circle cx="${n2(x + u * w)}" cy="${n2(y - v * h)}" r="${n2(.3 + g() * .3)}" fill="#fff"/>`).join('');
  return obj(snowFill(d, x - w * .12, y - h, x + w * .12, y + h * .16) + inside(sil(d), flat(ell(x - w * .16, y - h * .74, w * .22, h * .2), '#ffffff', .85) + spark), sil(d));
}
/** Шапка снега по точкам контура: верх пухлый, низ волнистый. */
function snowOn(pts, k = 5) { const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), d = smooth(pts, true, k); return obj(snowFill(d, lerp(x0, x1, .4), y0, lerp(x0, x1, .62), y1) + inside(sil(d), flat(ell(lerp(x0, x1, .36), lerp(y0, y1, .26), (x1 - x0) * .24, (y1 - y0) * .13), '#ffffff', .8)), sil(d)); }
/** Круглая шапочка на головке цветка, ягоде, камыше. */
const cap = (x, y, rx, ry) => snowOn([[x - rx, y + ry * .2], [x - rx * .8, y - ry * .62], [x, y - ry], [x + rx * .8, y - ry * .6], [x + rx, y + ry * .22], [x + rx * .5, y + ry * .1], [x + rx * .1, y + ry * .46], [x - rx * .4, y + ry * .12]], 6);

// ------------------------------------------------------------ листья осени
const mapleLeaf = (r, c, rot = 60, sq = .74) => { const p = new Pile('#4a2410'), q = pol(rot + 180, r * .95); p.add(tube([[0, 0], [q[0] * .6, q[1] * .5], [q[0], q[1] * sq]], Math.max(.4, r * .1), tone(c, -.3), { line: .2 }), 0); p.add(palm(0, 0, r, c, { rot, sq, lobes: LOBES.maple, cut: .62, teeth: .09, tn: 18, line: .3, vein: .4, vc: tone(c, .5) }), .2, .2, .4); return p.obj(); };
const roundLeaf = (l, c, a = 20) => { const q = pol(a, l * -.5), s = pol(a, l * -.72); const p = new Pile('#4a2410'); p.add(tube([[...s], [...q]], Math.max(.4, l * .06), tone(c, -.3), { line: .2 }), 0); p.add(blade(q[0], q[1], deg(a), l, l * .3, c, { prof: 'egg', veins: 3, vein: .3, mid: .4, line: .3, bend: 8, vc: tone(c, .5) }), .2, .2, .4); return p.obj(); };

// ------------------------------------------------------------ мелочи на траве
const TUFT1 = [[96, 14.6, -.2], [74, 13.6, -.16], [118, 13, -.06], [56, 11.6, -.1], [136, 11, .06], [86, 12, .12], [106, 10.6, .2], [40, 8.4, 0], [152, 8, .16], [68, 9, .18]];
const tuft1 = (c, k = 1) => { const p = new Pile(tone(c, -.7)); TUFT1.forEach(([a, l, t]) => p.add(hair((90 - a) * .02, 0, a, l * k, 1.05, tone(c, t)), .22, .3, .5)); return p; };
const tuft2 = (c, dy = 0) => { const p = new Pile(tone(c, -.7)), g = rnd('tuft2'); for (let i = 0; i < 19; i++) { const u = ((i * .618) % 1 - .5) * 2; p.add(hair(u * 9, dy, 90 - u * 52 + (g() - .5) * 14, 11.6 - Math.abs(u) * 3.4 + g() * 1.6, 1, tone(c, (i / 19 - .5) * .5), 30), .2, .3, .5); } return p; };
/** Высокие травинки с колосками: seed - цвет семян, puffy - пушистые, frost - в инее. */
function tall(c, seed, { puffy = 0, frost = 0, stem = tone(c, .3) } = {}) {
  const p = new Pile(tone(c, -.7)); for (const [a, l, t] of [[104, 15, -.18], [70, 16, -.2], [130, 11, 0], [48, 11, -.1], [90, 13, .1]]) p.add(hair(0, 0, a, l, 1, tone(c, t)), .2, .3, .5);
  for (const [x, y, r] of [[-5.4, -21, -16], [1, -24.6, 2], [6.6, -19.6, 20], [-1.8, -17.6, -6]]) {
    p.add(tube([[x * .1, 0], [x * .5, y * .55], [x, y]], .6, stem, { line: .2 }), .15, .2, .4); const o = new Pile(tone(seed, -.7));
    if (puffy) { let h = ''; const g = rnd('pf' + x); for (let i = 0; i < 34; i++) { const t = g(), q = pol(90 + (g() - .5) * 150, 1.6 + g() * 1.5, 0, -t * 6.4); h += M([0, -t * 6.4 + 1], q); } const d = smooth([[-1.5, .6], [-2.2, -3], [-1.3, -6.6], [0, -8.4], [1.4, -6.6], [2.2, -3], [1.4, .6]]); o.add(obj(pen(h, tone(seed, -.25), .55) + flat(d, seed) + inside(sil(d), flat(ell(-.8, -4, 1.1, 3), tone(seed, .5), .8)) + pen(h, tone(seed, .4), .3), sil(d) + silLine(h, .55)), 0); }
    else for (let i = 0; i < 5; i++) for (const s of [-1, 1]) o.add(blade(0, -i * .95, 90 - s * 30, 2.4, .62, tone(seed, s < 0 ? .12 : -.1), { veins: 0, mid: 0, line: .2 }), .15, 0, .2);
    p.add(at(o.obj(), x, y + 3, { r }), .2, .2, .4); if (frost) p.over(pen(open([[x * .1 - .3, -2], [x * .5 - .35, y * .55], [x - .3, y]]), '#ffffff', .4, .75) + [0, 1, 2, 3, 4].map(i => `<circle cx="${n2(x + (i % 2 ? .9 : -.8))}" cy="${n2(y + 2.4 - i * 1.6)}" r=".55" fill="#fff" opacity=".95"/>`).join(''));
  }
  return p;
}
const stems = [[-6.4, -9.4, 3.7], [5.6, -11.4, 3.8], [-.6, -13.6, 4], [9.4, -5, 3.3], [.6, -6, 3.6], [-9.6, -4.2, 3]];
/** Кучка цветов: листики внизу, головки make(радиус, номер) на стебельках. */
function bunch(c, make, { k = 1, dy = 0, stem = tone(c, .2), leaves = [[150, 8, .05], [30, 8, -.12], [120, 7, .1], [62, 7, 0], [172, 7, .1], [8, 7, -.1]], w = 1.5, teeth = .24 } = {}) {
  const p = new Pile(tone(c, -.7)); for (const [a, l, t] of leaves) p.add(blade(0, 0, a, l, w, tone(c, t), { teeth, tn: 4, veins: 0, mid: .25, line: .24, bend: 24 }), .2, .3, .5);
  stems.forEach(([x, y, r], i) => { y += dy; p.add(tube([[x * .1, 0], [x * .6, y * .5], [x, y]], .7, stem, { line: .22 }), .15, .2, .4); p.add(at(make(r * k, i), x, y, { r: x * 2 }), .28, .2, .7); }); return p;
}
const STONES = [[[[-1, -1.4], [-.4, -6.4], [4, -8.8], [8.4, -7], [9.6, -2.8], [5, -.8]], '#b3b1a8', 0], [[[-9.4, -.4], [-9.8, -3.8], [-5.8, -6.2], [-1.4, -4.8], [-.4, -1.6], [-4.4, .2]], '#c4beb0', .3], [[[2.4, .4], [2.4, -2], [5.2, -3.4], [8.2, -2.2], [8, 0], [5, .8]], '#a3a49c', .3]];
const stone = (pts, c) => { const d = smooth(pts), xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), x = (Math.min(...xs) + Math.max(...xs)) / 2, y = (Math.min(...ys) + Math.max(...ys)) / 2; return obj(orb(d, c, [x, y, (Math.max(...xs) - Math.min(...xs)) / 2, (Math.max(...ys) - Math.min(...ys)) / 2], { hi: .55, lo: .42, line: .24 }) + shine(x - 1.6, y - 1.6, 1.5, .6, .55, -20), sil(d)); };
const pebbles = () => { const p = new Pile('#4a4a44'); for (const [pts, c, a] of STONES) p.add(stone(pts, c), a, .4, .6); return p; };
const fern = (x0, R, H, dir, c) => { // молодой завиток папоротника
  const cx = x0 + dir * (R + H * .1), cy = -H + R, up = [[x0, 0], [x0 - dir * R * .1, -H * .35], [cx - dir * R * 1.04, cy + R * .7]], sp = [...Array(17)].map((_, i) => { const t = i / 16, a = 180 - t * 520, r = R * (1 - .8 * t); return [cx + dir * Math.cos(a * Math.PI / 180) * r, cy - Math.sin(a * Math.PI / 180) * r]; }), p = new Pile(tone(c, -.7)), all = [...up, ...sp];
  for (let i = 0; i < 9; i++) { const t = .22 + i * .075, y = -H * t, X = x0 - dir * R * .1 * Math.sin(t * 3); for (const s of [-1, 1]) p.add(blade(X, y, 90 + s * 52, 2.3 + t * 1.2, .75, tone(c, s < 0 ? .12 : -.12), { veins: 0, mid: 0, line: .2 }), .12, .1, .2); }
  p.add(horn(all, H * .075, H * .035, c, { line: .26 }), .24, .3, .5); let fr = ''; for (let i = 5; i < 14; i++) { const [x, y] = all[i], a = Math.atan2(-(y - cy), x - cx); fr += M([x, y], [x + Math.cos(a) * R * .24, y - Math.sin(a) * R * .24]); } const q = new Pile(tone(c, -.7)); q.add(obj(pen(fr, tone(c, -.35), R * .15), silLine(fr, R * .15)), 0); q.add(p.obj(), 0); return q.obj();
};
const snowdrop = (r, i) => { const p = new Pile('#5a6a80'), k = r / 3.6; for (const a of [246, 294]) p.add(blade(0, 0, a, 6.2 * k, 1.9 * k, '#f3f6fc', { prof: 'drop', veins: 0, mid: 0, line: .24, bend: 0 }), .16, .1, .3); p.add(blade(0, 0, 270, 6.6 * k, 2.1 * k, '#fbfcfe', { prof: 'drop', veins: 0, mid: 0, line: .24, bend: 0 }), .2, .1, .3); p.over(`<ellipse cx="0" cy="${n2(5.6 * k)}" rx=".5" ry=".7" fill="#9cc65a"/>`); p.add(sphere(0, 0, 1.15 * k, 1.25 * k, '#8fbf52', { line: .22, gloss: .4 }), .2, .1, .3); return p.obj(); };
const morel = (h, lean = 0) => { const p = new Pile('#4a2f14'), w = h * .27, c = '#b98e58', y = -h * .42; p.add(horn([[0, 0], [lean * .5, y * .6], [lean, y - h * .06]], h * .22, h * .2, '#f3e4c4'), 0); const d = smooth([[-w, y + h * .02], [-w * 1.04, y - h * .16], [-w * .6, y - h * .44], [0, y - h * .56], [w * .6, y - h * .44], [w * 1.04, y - h * .16], [w, y + h * .02], [0, y + h * .07]].map(([a, b]) => [a + lean, b])); let s = ''; for (let j = 0; j < 5; j++) for (let i = -2; i <= 2; i++) { const t = j / 4, W = w * (1 - t * .6), x = (i + (j % 2) * .5) * W * .52, Y = y - h * (.03 + t * .43); s += `<ellipse cx="${n2(x + lean)}" cy="${n2(Y)}" rx="${n2(W * .19)}" ry="${n2(h * .042)}" fill="#7d5830" stroke="${tone(c, .5)}" stroke-width=".3"/>`; } p.add(obj(orb(d, c, [lean, y - h * .2, w, h * .34], { hi: .45, lo: .4, line: .3 }) + inside(sil(d), s), sil(d)), .3, 0, .5); return p.obj(); };
const agaric = (h, w, lean) => { const o = at(T.mushroom(h, { c: '#e0503a', w, lean }), 0, 0), Y = -h * .74, X = lean * h * .2, dots = [[-.62, -.02, .1], [-.3, -.15, .12], [.08, -.08, .13], [.44, -.15, .1], [.68, -.02, .09], [-.06, -.225, .085], [.32, .035, .08], [-.36, .03, .085]].map(([u, v, r]) => `<ellipse cx="${n2(X + u * w)}" cy="${n2(Y + v * h)}" rx="${n2(r * w * 1.2)}" ry="${n2(r * w * .8)}" fill="#fff8ee" stroke="#d8b8a4" stroke-width=".2"/>`).join(''); return obj(o.s + dots, o.m); };
const berry = (x, y, r, c = '#db4530') => sphere(x, y, r, r, c, { line: .26, gloss: .8 });
const grassy = (p, list, c, y = .4, w = .8) => { for (const [x, a, l] of list) p.add(hair(x, y, a, l, w, tone(c, a > 90 ? .1 : -.08)), .2, .3, .5); return p; };

const DECO = {
  tuft1: {
    summer: () => tuft1(GREEN.summer), spring: () => tuft1(GREEN.spring, .94), autumn: () => tuft1('#d5b76a', .97),
    winter: () => { const p = tuft1(GREEN.winter, 1); p.add(mound(27, 6.4, 0, 1.4, 't1'), .1, 0, .3); p.add(hair(-3, -2, 118, 6, .9, '#d6c79c'), .15); p.add(hair(2, -2.4, 66, 7, .9, '#cbb98a'), .15); return p; },
  },
  tuft2: {
    summer: () => tuft2(GREEN.summer),
    spring: () => { const p = tuft2(tone(GREEN.spring, .06)); p.over([[-9, -6.4, .85], [-3.6, -9.2, .8], [2.6, -8, .95], [8.4, -7.4, .8], [-12.6, -3.6, .7], [5.6, -4.6, .75], [13, -3.8, .7], [-.6, -5, .7]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#dff1fb" stroke="#8fb6cc" stroke-width=".2"/><circle cx="${x - r * .3}" cy="${y - r * .35}" r="${r * .4}" fill="#fff"/>`).join('')); return p; },
    autumn: () => { const p = tuft2('#ddb95e'); p.add(mapleLeaf(4.6, '#d2734a', 40), 0); p.s = p.s; const q = new Pile('#6a4218'); q.add(p.obj(), 0); q.add(at(mapleLeaf(4.8, '#cf6a48', 128), -8, -2.6), .3, .4, .7); q.add(at(roundLeaf(8.4, '#e0913f', 24), 8.4, -2.4), .3, .4, .7); return q; },
    winter: () => { const p = new Pile('#8a94b0'); for (const [x, a, l, t] of [[-6.4, 116, 10, .1], [-5.4, 74, 11, -.06], [-4.6, 48, 8.4, .04], [6.4, 126, 8.4, .1], [7.2, 96, 10.6, 0], [8, 60, 9.4, -.08]]) p.add(hair(x, -3, a, l, 1.1, tone('#d2bf8e', t)), .1); p.add(mound(34, 7.6, 0, 0, 't2'), 0); return p; },
  },
  tuft3: {
    summer: () => tall(GREEN.summer, '#dcc77c'), autumn: () => tall('#cda95c', '#efdcb4', { puffy: 1 }), winter: () => tall('#cdbb92', '#eef2fa', { frost: 1, stem: '#c4ae82' }),
    spring: () => { const p = new Pile('#4c6420'), c = '#a5c658'; for (const [x, R, H, d, t] of [[-4.6, 3.1, 19, -1, .08], [4.8, 3, 17, 1, -.1], [-.6, 4, 26, 1, 0], [-7.6, 2.1, 10.4, -1, .14], [8, 2, 9.4, 1, -.04]]) p.add(fern(x, R, H, d, tone(c, t)), .24, .5, .8); return grassy(p, [[-3, 124, 5], [2.6, 58, 5], [0, 96, 4.4]], GREEN.spring); },
  },
  daisy: {
    summer: () => bunch(GREEN.summer, r => F.daisy(r, { sq: .8, n: 10 })), autumn: () => bunch('#a3a25a', (r, i) => F.daisy(r * 1.02, { sq: .8, n: 14, c: ['#c9b3ea', '#b89ee0', '#d6c4f0'][i % 3], centre: '#efb53c', shade: '#8a72ba' })),
    spring: () => { const p = new Pile('#3f5c2c'), c = '#8dbb5e'; for (const [x, a, l, t] of [[-1, 128, 12, .06], [1, 54, 12, -.12], [-.4, 106, 13, .1], [.6, 74, 13, -.04], [0, 146, 9, .1], [0, 34, 9, -.1]]) p.add(blade(x, 0, a, l, 1.25, tone(c, t), { prof: 'strap', veins: 0, mid: .35, line: .24, bend: 26, vc: '#dcefc0' }), .2, .3, .5);
      for (const [x, y, d, r] of [[-7.4, -13.4, -1, 3.4], [-1.6, -17, -1, 3.7], [6.2, -15, 1, 3.6], [11, -9.6, 1, 3.1], [-12, -8, -1, 3]]) { const sx = x - d * 2.4; p.add(tube([[sx * .16, 0], [sx * .7, y * .62], [sx, y - 1.2], [x - d * .6, y - 1.9], [x, y - .2]], .8, '#9cc868', { line: .22 }), .15, .2, .4); p.add(at(snowdrop(r), x, y, { r: -d * 8 }), .24, .2, .6); } return p; },
    winter: () => { const p = new Pile('#6a7290'); p.add(mound(33, 7.4, 0, 1.2, 'rw'), 0); p.add(tube([[-15, -4.6], [-5, -9.4], [6, -12.6], [13, -14.8]], 1.25, '#8a5c3e', { line: .3 }), .28, .3, .9); p.add(tube([[1, -11], [3, -8.4], [4.4, -6.6]], .9, '#8a5c3e', { line: .28 }), .2); for (const [x, y, a, t] of [[-8, -8.2, 118, '#c9804e'], [9, -13.6, 66, '#b9604a'], [-12.6, -6, 150, '#d39a58']]) p.add(blade(x, y, a, 6, 1.7, t, { teeth: .24, tn: 5, veins: 0, mid: .35, line: .28, bend: 20 }), .22);
      for (const [x, y] of [[-1.6, -6.4], [2.2, -9.4], [6.4, -9], [1.2, -5.6], [4.4, -5.6], [7.8, -5.8], [2.8, -3], [6, -2.8], [4.6, -8]]) p.add(berry(x, y, 2.05), .24, .2, .6); p.add(cap(-3.4, -10.6, 3.6, 1.6), .1); p.add(cap(4.4, -10.6, 3.6, 2), .1); return p; },
  },
  yellow: {
    summer: () => bunch('#86aa4c', r => F.floret(r * .8, { c: '#ffdf4a', shade: '#efb02c', centre: '#f6b83a', w: .56, sq: .8 })),
    spring: () => bunch('#94bf50', (r, i) => i % 2 ? F.floret(r * .94, { c: '#fff3b0', shade: '#e8cf72', centre: '#f8c23c', w: .54, sq: .82 }) : F.daisy(r * 1.02, { sq: .8, n: 18, c: '#ffd63a', centre: '#f2ac26', shade: '#e09a1c' }), { w: 1.9, teeth: .34 }),
    autumn: () => { const p = new Pile('#4a4218'), c = '#8f9a4a', g = rnd('tansy'); for (const [a, l, t] of [[150, 9, .05], [30, 9, -.12], [116, 9, .1], [66, 9, 0], [90, 7, .1]]) { const sp = pol(a, l); for (let i = 1; i < 5; i++) for (const s of [-1, 1]) p.add(blade(sp[0] * i / 5, sp[1] * i / 5, deg(a + s * 46), 3.2 - i * .3, .6, tone(c, t), { veins: 0, mid: 0, line: .18 }), .1, .1, .2); p.add(tube([[0, 0], sp], .5, tone(c, .1), { line: .18 }), .1); }
      for (const [x, y] of [[-6.6, -11.6], [5.8, -13.4], [-.6, -16], [10.6, -7.6], [-11, -6.6]]) { p.add(tube([[x * .1, 0], [x * .6, y * .5], [x, y + 1]], .7, '#8a8a48', { line: .22 }), .15); for (const [u, v] of [[-2.2, .5], [2.2, .6], [0, 1.1], [-1.2, -1], [1.3, -.9], [0, -.1]]) p.add(sphere(x + u, y + v, 1.45, 1.25, tone('#f3c244', (g() - .4) * .22), { line: .24, gloss: .3 }), .2, .1, .4); } return p; },
    winter: () => { const p = new Pile('#5a4a50'), c = '#a98a60'; for (const [x, y, r] of [[-7, -11, 2.4], [6.4, -12.4, 2.5], [-.4, -15.6, 2.8], [11, -7, 2.1], [-11.4, -6.4, 2]]) { p.add(tube([[x * .12, 0], [x * .6, y * .5], [x, y]], .75, tone(c, -.1), { line: .24 }), .15, .2, .4); const d = smooth([[x - r, y - r * .2], [x - r * .7, y + r * .7], [x, y + r], [x + r * .7, y + r * .7], [x + r, y - r * .2], [x, y - r * .7]]); p.add(obj(orb(d, '#a87f55', [x, y, r, r], { hi: .3, lo: .4, line: .3 }) + pen([-.5, 0, .5].map(u => M([x + u * r, y + r * .8], [x + u * r * 1.2, y - r * .3])).join(''), '#6e4c2e', .35, .7), sil(d)), .24); p.add(cap(x, y - r * .5, r * 1.42, r * 1.22), .16, .1, .5); } grassy(p, [[-3, 128, 6], [2, 60, 6], [5, 40, 5], [-5, 148, 5]], '#c9b484'); p.add(mound(20, 3.4, 0, 1.3, 'yw'), 0); return p; },
  },
  clover: {
    summer: () => { const p = new Pile('#3c5a22'), c = '#7bab4c', tre = (x, y, r, t) => { const o = new Pile('#3c5a22'); for (const a of [90, 210, 330]) o.add(blade(0, 0, deg(a), r, r * .56, tone(c, t + (a === 210 ? .08 : a === 330 ? -.08 : .02)), { prof: q => Math.sin(Math.PI * Math.min(1, q ** 1.3)) ** .6, veins: 0, mid: .22, line: .22, vc: '#d5ecac', bend: 0 }), .2, .1, .3); return at(o.obj(), x, y, { k: .78, kx: 1 }); };
      for (const q of [[-9, -5, 3.6, .02], [-2, -7.4, 3.6, -.1], [6, -6.6, 3.7, -.12], [11, -3.6, 3.4, -.08], [-12, -2.2, 3.3, .1], [-5, -2.6, 3.6, .1], [2.6, -3, 3.7, .06], [8, -1.8, 3.3, 0]]) p.add(tre(...q), .26, .3, .7);
      for (const [x, y] of [[-6.4, -9.6], [4, -11.2], [10, -7.4]]) { p.add(tube([[x * .7, -2], [x, y]], .7, '#9cc45c', { line: .2 }), .15, .2, .4); const o = new Pile('#5a3a7a'); for (const [t, n] of [[1, 9], [.6, 6], [.2, 3]]) for (let i = 0; i < n; i++) o.add(blade(0, 0, deg(i / n * 360 + t * 40), 2.7 * t + .6, .8, i % 2 ? '#e2c8f0' : '#cfaee6', { veins: 0, mid: 0, line: .18, bend: 0 }), .14, 0, .2); p.add(at(o.obj(), x, y - .4, { k: .92 }), .3, .2, .7); } return p; },
    spring: () => { const p = new Pile('#4a3a6a'); for (const [x, a, l] of [[-11, 128, 7], [-10, 74, 8], [-4, 116, 8], [-3, 62, 8], [3, 120, 8], [4, 66, 8], [10, 110, 7], [11, 52, 7], [0, 96, 6]]) p.add(blade(x, 0, a, l, .8, tone('#8fbb58', a > 90 ? .1 : -.08), { prof: 'strap', veins: 0, mid: .35, line: .2, bend: 34, vc: '#eaf6d4' }), .16, .2, .4);
      for (const [x, y, h, c, r] of [[-10.4, -3.4, 6.4, '#bda2ea', -10], [-3.8, -5.2, 7.4, '#a98be0', -4], [3.4, -4.4, 7.2, '#c8b2f0', 5], [10.6, -3, 6.4, '#b094e4', 11], [-7, -1.4, 5.8, '#d3c2f4', -8], [7, -1, 5.8, '#a98be0', 8], [0, -1.2, 6, '#bda2ea', 0]]) { p.add(tube([[x * .96, 0], [x, y + .6]], 1, '#e6e0f4', { line: .2 }), .15); const o = new Pile('#4a3a7a'); o.add(F.tulip(h, { c, bud: .5 }), 0); o.over(pen(`M0 ${n2(-h * .8)}l0 ${n2(-h * .26)}M${n2(-h * .08)} ${n2(-h * .82)}l${n2(-h * .05)} ${n2(-h * .2)}M${n2(h * .08)} ${n2(-h * .82)}l${n2(h * .05)} ${n2(-h * .2)}`, '#f6a030', .6)); p.add(at(o.obj(), x, y + .6, { r }), .26, .3, .6); } return p; },
    autumn: () => { const p = new Pile('#5a2c14'); [[-11, -3, 5, 0, 150], [11, -3, 5, 1, 30], [-5, -5.4, 5.4, 3, 110], [5, -5.6, 5.4, 2, 70], [0, -8.4, 5.2, 4, 96], [-13, -1, 4, 5, 190], [13.4, -.8, 4, 2, -14], [-7, -1.6, 5, 2, 210], [7.4, -1.4, 5, 0, -36], [0, -2.4, 5.6, 1, 250], [-2.6, -5.4, 4.2, 5, 20]].forEach(([x, y, r, c, a], i) => p.add(i % 3 === 2 ? at(roundLeaf(r * 1.9, FALL[c], deg(a)), x, y) : at(mapleLeaf(r, FALL[c], a, .7), x, y), i ? .3 : 0, .4, .8)); return p; },
    winter: () => { const p = new Pile('#5a6c80'), c = '#86a886'; p.add(mound(34, 8, 0, .8, 'cw'), 0); for (const [x, k] of [[-7.4, .86], [6.8, .92], [-.4, 1.1]]) for (const [a, l, t] of [[164, 7, .1], [16, 7, -.1], [132, 7.4, .08], [48, 7.4, -.06], [92, 7.6, .02]]) { const y = -3.6 * k - 1.4; p.add(blade(x, y, a, l * k, 2.5 * k, '#e9f3f3', { prof: 'egg', veins: 0, mid: 0, line: .3, bend: 20 }), .24, .3, .6); p.over(blade(x, y, a, l * k * .82, 1.8 * k, tone(c, t), { prof: 'egg', veins: 2, vein: .3, mid: .4, line: 0, vc: '#eaf5f0', bend: 20 }).s); } p.add(mound(11, 2.6, -9.6, 1.6, 'c1'), .08); p.add(mound(12, 2.8, 9, 1.8, 'c2'), .08); return p; },
  },
  pebbles: {
    summer: pebbles,
    spring: () => { const p = pebbles(); p.add(moss([[-.2, -6.4], [3.6, -9], [8, -7.6], [6, -5.6], [3.4, -6.4], [1.4, -4.8]], '#a4c950', 'ps1'), .22, .2, .5); p.add(moss([[-9.6, -4], [-6, -6.4], [-2, -5.2], [-4.4, -3.8], [-7, -4]], '#96be48', 'ps2'), .22, .2, .5); p.add(moss([[2.6, -2.2], [5.2, -3.7], [8, -2.4], [5.6, -1.5]], '#a4c950', 'ps3'), .2, .2, .4); return grassy(p, [[-10.4, 120, 3.4], [10.2, 64, 3.6]], GREEN.spring, .4, .6); },
    autumn: () => { const p = new Pile('#4a3a2c'); for (const [pts, c, a] of STONES) p.add(stone(pts.map(([x, y]) => [x * .92 - 3, y * .92]), c), a, .4, .6); p.add(at(mapleLeaf(4.6, '#d98044', 62), 10.4, -4.2), .3, .4, .7); p.add(at(T.acorn(8.4), 6.2, -1.8, { r: 62 }), .3, .3, .6); p.add(at(T.acorn(7.6, { c: '#d79a4c' }), -11.4, -1.6, { r: -70 }), .3, .3, .6); return p; },
    winter: () => { const p = new Pile('#6a7290'); p.add(at(pebbles().obj(), 0, 0), 0); p.add(cap(4.4, -8, 5, 2.4), .16, .1, .5); p.add(cap(-5.4, -5.6, 4.6, 2), .16, .1, .5); p.add(cap(5.4, -2.8, 3.1, 1.4), .16, .1, .4); return p; },
  },
  mushroom: {
    summer: () => { const p = new Pile('#4a2c14'); p.add(at(T.mushroom(14, { c: '#c0855a', w: 5.6 }), -2.4, 0), 0); p.add(at(T.mushroom(9.6, { c: '#cb9264', w: 4.2, lean: .5 }), 5.2, .3), .3, .4, .8); return grassy(p, [[-7, 118, 6], [-6, 80, 7], [1.4, 100, 5], [1.8, 66, 5], [8.6, 60, 5], [8, 96, 5.6]], GREEN.summer); },
    spring: () => { const p = new Pile('#4a2f14'); p.add(at(morel(14.6), -3, 0), 0); p.add(at(morel(10, .5), 4.8, .3), .3, .4, .8); return grassy(p, [[-8, 120, 6], [-7, 84, 6.6], [1, 100, 5], [8.6, 62, 5], [8, 96, 5.4]], GREEN.spring); },
    autumn: () => { const p = new Pile('#4a1c10'); p.add(at(agaric(14, 6.2, 0), -2.6, 0), 0); p.add(at(agaric(9.4, 4.3, .5), 5.8, .3), .3, .4, .8); return grassy(p, [[-8, 118, 5], [-7, 80, 6], [1.6, 100, 4.6], [9.4, 60, 5], [9, 96, 5]], '#cdb067'); },
    winter: () => { const p = new Pile('#5a4a5a'); p.add(mound(32, 7, 0, 1.2, 'cn'), 0); p.add(at(T.cone(12.4, { c: '#b98256' }), -9.6, -9, { r: -58 }), .28, .3, .9); p.add(at(T.cone(11.4, { c: '#a8744a' }), 5.6, -13, { r: 24 }), .28, .3, .9); p.add(cap(-4, -10.4, 3.4, 1.3), .1); p.add(cap(4.4, -13.4, 2.6, 1.3), .1); p.add(mound(14, 3, 3, 1.6, 'cn2'), .08); return p; },
  },
};
const HEM = { tuft1: 1, tuft2: 1, tuft3: 1 };
export const deco = (id, season = 'summer') => soft(() => ink(DECO[id][season]().obj().s, .42, id === 'pebbles' ? '#6a665c' : id === 'mushroom' && season !== 'winter' ? '#5e4024' : EDGE[season]));

// ------------------------------------------------------------ окрестности
const facet = (pts, c1, c2, v) => { const d = smooth(pts, true, 9); return fill(d, lg(...v, [[0, c1], [1, c2]]), `stroke="${c2}" stroke-width=".4"`); };
const foot = (p, list, season, w = 1, y = 1) => { if (season === 'winter') return p; for (const [x, a, l] of list) p.add(hair(x, y, a, l, w, tone(GREEN[season], a > 90 ? .08 : -.08)), .22); return p; };
const primrose = (x, y, r = 2.6) => at(F.floret(r, { c: '#fff2a4', shade: '#e6c95e', centre: '#f7bd38', w: .54, sq: .8 }), x, y), violet = (x, y, r = 2.3) => at(F.violet(r, { c: '#9a86e0' }), x, y);
const leavesOn = (p, list, k = 1) => { list.forEach(([x, y, r, c, a], i) => p.add(i % 3 === 1 ? at(roundLeaf(r * 1.9 * k, FALL[c], deg(a)), x, y) : at(mapleLeaf(r * k, FALL[c], a, .68), x, y), .3, .4, .8)); return p; };
function rock(season) {
  const p = new Pile('#3a3a34'), c = '#b2b0a8', D = smooth([[-27, -1], [-29, -12], [-21, -27], [-9, -37], [6, -39], [18, -32], [27, -18], [30, -4], [22, 1.4], [2, 2.6], [-17, 2]], true, 7);
  let s = flat(D, tone(c, -.2)) + facet([[-27, -1], [-29, -12], [-21, -27], [-11, -20], [-9, 2.4], [-18, 2.6]], tone(c, .34), tone(c, -.16), [-24, -26, -16, 2]) + facet([[-11, -20], [2, -24], [13, -29], [13, -9], [6, 3], [-9, 2.6]], tone(c, .04), tone(c, -.32), [0, -26, 4, 3]) + facet([[13, -29], [18, -32], [27, -18], [31, -4], [23, 2], [6, 3], [13, -9]], tone(c, -.26), tone(c, -.5), [12, -28, 24, 0]) + facet([[-21, -27], [-9, -37], [6, -39], [18, -32], [13, -29], [2, -24], [-11, -20]], tone(c, .62), tone(c, .22), [-8, -39, 4, -22]);
  s += pen('M-4 -17l3 6l-2 5M17 -20l3 7l-1 5M-20 -13l3 5', tone(c, -.52), .6, .6) + pen('M-3.3 -17l3 6M17.7 -20l3 7', tone(c, .5), .45, .6);
  p.add(obj(grain(inside(sil(D), s), { f: .22, a: .22, seed: 4 }), sil(D)), 0); const m = { summer: '#9ab356', spring: '#a9cb58', autumn: '#a3a254', winter: '#93a07a' }[season];
  if (season !== 'winter') p.add(moss([[-24, -25], [-14, -35], [-3, -39], [5, -37], [-2, -31], [-8, -30], [-13, -23], [-19, -22]], m, 'r1'), .24);
  p.add(moss([[12, 1], [17, -6], [25, -5], [30, -1], [24, 2.4]], tone(m, -.06), 'r2'), .24); p.add(moss([[-29, 0], [-26, -6], [-20, -5], [-17, 1.6], [-24, 2.4]], tone(m, -.06), 'r3'), .24);
  foot(p, [[-24, 120, 8], [-22, 84, 9], [-20, 58, 7], [22, 112, 8], [24, 78, 9], [27, 50, 7]], season, 1, 1.6);
  if (season === 'autumn') leavesOn(p, [[-12, -33, 5.4, 1, 130], [3, -33.4, 5.2, 0, 8], [14, -31.6, 5.2, 2, 30], [-2, -29, 5, 3, 200], [-20, -23.6, 4.6, 0, 160], [-26, -1.4, 4.8, 2, 150], [18, -.8, 4.8, 1, 20], [27, -1.4, 4.2, 3, 60], [23, -19, 4.4, 1, -30]]);
  if (season === 'spring') for (const [x, y, r] of [[-26, -2.4, 3], [-21, .6, 2.8], [-15.4, 1.8, 2.6], [15, 2.4, 2.7], [20.6, 0, 3], [26.4, .8, 2.7]]) { p.add(at(blade(0, 0, 150, 5.4, 1.7, '#9cc552', { teeth: .2, tn: 4, veins: 0, mid: .3, line: .24 }), x, y + 1), .2); p.add(at(blade(0, 0, 30, 5.4, 1.7, '#8ab548', { teeth: .2, tn: 4, veins: 0, mid: .3, line: .24 }), x, y + 1), .2); p.add(primrose(x, y - 1.4, r), .26, .2, .7); }
  if (season === 'winter') { p.add(snowOn([[-28, -14], [-26, -25], [-17, -34.4], [-4, -39], [10, -38.2], [21, -31.6], [28.4, -19], [27.6, -13.6], [23.4, -13], [20, -19], [15.6, -23.4], [11, -17.4], [6.6, -13.6], [2, -20], [-3.4, -23.4], [-8, -18], [-12.6, -14.6], [-17, -20], [-22, -14.4], [-25.4, -11]], 7), .3, .4, 1.4); p.add(mound(23, 6, -22, 1.8, 'rk1'), .12, 0, .3); p.add(mound(25, 6.4, 21, 2.2, 'rk2'), .12, 0, .3); }
  return p;
}
function oldStump(season) {
  const p = new Pile('#4a3018'); p.add(stump(15.5, 6.6, 24, '#a07c5c', 'env'), 0); const m = { summer: '#9ab356', spring: '#a9cb58', autumn: '#a3a254', winter: '#93a07a' }[season];
  p.add(moss([[-16, -24], [-11, -28], [-3, -27], [-6, -21], [-11, -14], [-16, -8], [-18, -14]], m, 'e1'), .24);
  if (season === 'summer') { p.add(at(T.mushroom(13, { c: '#cf7a52', w: 6.4, lean: .3 }), 15, -3), .32); p.add(at(T.mushroom(8.6, { c: '#d98a60', w: 4.4, lean: .7 }), 20.4, -.6), .32); }
  foot(p, [[-20, 126, 8], [-18, 92, 10], [-16, 60, 8], [8, 110, 7], [10, 78, 8], [24, 60, 7]], season);
  if (season === 'autumn') { for (const [x, y, h, w, l] of [[13, -4, 11, 4.4, .1], [18, -2.6, 9.6, 4, .4], [22.4, -.6, 8, 3.4, .8], [9.6, -1.6, 8.4, 3.6, -.3], [15.4, .8, 8, 3.6, .1]]) p.add(at(T.mushroom(h, { c: '#dba458', w, lean: l }), x, y), .3); leavesOn(p, [[-4, -25.6, 5, 0, 120], [6, -23.4, 4.8, 1, 20], [-19, 0, 5, 2, 160], [-9, 2, 4.8, 3, 60], [2, 3, 4.4, 0, 200]]); }
  if (season === 'spring') { p.add(tube([[13, -8], [18.4, -11.4], [20.4, -19.6]], 1.3, '#8fae58', { line: .26 }), .26); for (const [x, y, a, l, t] of [[16.6, -10.6, 118, 8, .1], [18.8, -12.6, 8, 8, -.06], [20.2, -17.6, 146, 8, .12], [20.6, -18.4, 30, 8, 0], [20.4, -19.4, 86, 7.6, .06]]) p.add(blade(x, y, a, l, 2.3, tone('#a9d060', t), { prof: 'egg', veins: 3, vein: .3, mid: .4, line: .26, bend: 18 }), .24); for (const [x, y, r] of [[-21, -2, 2.6], [-16, .4, 2.5], [-10.4, 1.8, 2.4], [16, -1.2, 2.6], [21, .8, 2.4], [10.4, 2, 2.4]]) { p.add(at(blade(0, 0, 156, 5, 1.8, '#94c050', { prof: 'heart', veins: 0, mid: .3, line: .24 }), x, y + 1.6), .2); p.add(at(blade(0, 0, 24, 5, 1.8, '#84b048', { prof: 'heart', veins: 0, mid: .3, line: .24 }), x, y + 1.6), .2); p.add(violet(x, y - 1.2, r), .26, .2, .7); } }
  if (season === 'winter') { p.add(snowOn([[-17, -22], [-17.8, -27.6], [-14, -33], [-4, -35.8], [7.6, -35], [15.8, -30.6], [18, -24], [15.6, -17.6], [11, -19.4], [7.4, -14.6], [2.6, -17.4], [-2, -13.4], [-7, -17.4], [-12, -14.6], [-15.4, -18]], 6.5), .3, .3, 1.2); p.add(mound(24, 5.6, -17, 1.6, 'sk1'), .12, 0, .3); p.add(mound(26, 6, 15, 2, 'sk2'), .12, 0, .3); }
  return p;
}
function sign(season) {
  const p = new Pile('#4a3018'), c = '#c79a68', po = tube([[0, 0], [0, -54]], 5.2, '#a87a52', { smoothing: false }); p.add(po, 0); p.over(inside(po.m, pen('M-1.4 -2v-46M1.2 -4v-40', '#7d5838', .5, .5)));
  const b = 'M-19 -48.6Q-19.6 -50 -18 -50L14.6 -51.4Q16 -51.4 17 -50.4L25.4 -41.4Q26 -40.6 25.4 -39.8L17 -30.8Q16 -30 14.6 -30L-18 -31.2Q-19.4 -31.2 -19.2 -32.6L-17.6 -36.4L-19.4 -41z';
  p.add(obj(fill(b, lg(0, -52, 0, -30, [[0, tone(c, .42)], [.45, c], [1, tone(c, -.3)]]), `stroke="${tone(c, -.6)}" stroke-width=".4"`) + inside(sil(b), pen('M-20 -44Q0 -46 24 -45M-20 -37.4Q4 -38.6 24 -37M-8 -41q6 -1.6 12 0M6 -48.6q5 -1 9 0M-14 -34q7 -1 12 0', tone(c, -.4), .55, .5) + pen('M-18 -49L15 -50.4L24.4 -40.8', tone(c, .7), .8, .7)) + [[-3.4, -45.6], [3.2, -35.4]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.1" fill="#8a8680" stroke="#5a4a3a" stroke-width=".3"/><circle cx="${x - .3}" cy="${y - .3}" r=".4" fill="#eee"/>`).join(''), sil(b)), .3, .8, 1.8);
  foot(p, [[-4, 128, 9], [-3, 96, 11], [-2, 66, 8], [3, 112, 8], [4, 78, 10], [5, 46, 8]], season, 1.1, .6);
  if (season === 'autumn') { const G = [[-18, -49], [-12, -45.4], [-5, -43.6], [2, -44], [9, -46.4], [15.6, -50]]; p.add(tube(G, .7, '#8a6a42', { line: .2 }), .2); G.slice(0, -1).forEach(([x, y], i) => { const [u, v] = G[i + 1]; for (const [t, d] of [[.2, 1.4], [.7, -.6]]) p.add(at(mapleLeaf(3.7, FALL[(i * 2 + (t > .5)) % 6], 250 + (i * 47 + t * 60) % 60 - 30, .84), lerp(x, u, t), lerp(y, v, t) + d), .26, .3, .6); }); for (const [x, y] of [[-15, -46], [-1.6, -42.6], [12.4, -47]]) for (const [a, e] of [[-1, 0], [1, -.2], [0, 1.5]]) p.add(berry(x + a, y + e, 1.2), .2, .1, .4); leavesOn(p, [[-7, 1, 4.6, 0, 150], [6.4, 1.4, 4.6, 1, 20], [0, 2.4, 4.2, 2, 80]]); }
  if (season === 'spring') { const q = new Pile('#3a3f52'), bl = '#8fb0e0'; q.add(blade(6, -1, 8, 8, 1.8, '#7596cc', { veins: 0, mid: .3, line: .3, bend: -10 }), 0); const bd = smooth([[-5.4, -4.6], [-3, -.6], [3, .4], [7, -1.6], [6, -5.4], [1, -8], [-3.6, -7.6]]); q.add(obj(orb(bd, bl, [0, -4, 6, 4.4], { hi: .45, lo: .35, line: .3 }) + inside(sil(bd), flat(ell(-4, -.6, 6, 3.6), '#ffe3c2', .95)), sil(bd)), .2); q.add(blade(1, -5, -12, 7.6, 2.4, '#7596cc', { prof: 'egg', veins: 2, mid: .3, line: .28, bend: 8 }), .24); q.add(sphere(-4.6, -9.2, 4.1, 3.8, bl, { line: .3, gloss: .3 }), .24); q.add(obj(flat('M-8 -9.6L-11.2 -8.4L-8 -7.4z', '#f0a83c') + pen('M-8 -9.6L-11.2 -8.4L-8 -7.4z', '#8a5a1c', .3), sil('M-8 -9.6L-11.2 -8.4L-8 -7.4z')), 0); q.over(`<circle cx="-6.4" cy="-9.8" r=".9" fill="#33261a"/><circle cx="-6.7" cy="-10.1" r=".32" fill="#fff"/><circle cx="-3" cy="-9.8" r=".95" fill="#33261a"/><circle cx="-3.3" cy="-10.1" r=".34" fill="#fff"/>` + flat(ell(-1.8, -7.8, .9, .6), '#f2a08a', .7)); q.over(pen('M-1 .2v1.8M2 .3v1.7', '#b5763a', .7)); p.add(at(q.obj(), 11.6, -51.4, { k: .84 }), .24, .4, 1); for (const [x, y] of [[-6, .4], [-2.4, 1.8], [5.4, 1]]) p.add(primrose(x, y - .6, 2.3), .24, .2, .6); }
  if (season === 'winter') { p.add(snowOn([[-20.4, -48.4], [-19.6, -53], [-12, -55.4], [0, -55.2], [10, -56.4], [17, -55], [23, -48.6], [26.6, -42.6], [24, -41.6], [19.4, -46.4], [15.4, -48.4], [12, -45.4], [7, -48.6], [2, -46], [-3, -48.8], [-8, -45.6], [-13, -48.4], [-17, -45.8]], 6.5), .28, .3, 1.1); p.add(mound(28, 6, 0, 2.6, 'sg'), .12, 0, .3); }
  return p;
}
const CAT = [[-3, -13, -42, -12], [1, 1, -52, 0], [4, 14, -45, 12], [-1, -6, -34, -5], [3, 8.6, -35, 7]];
function iris(r, c = '#ffd84a') { const p = new Pile('#7a5a14'); for (const [a, l] of [[90, 1.1], [58, 1], [122, 1]]) p.add(blade(0, 0, a, r * l, r * .36, tone(c, .16), { prof: 'spoon', veins: 0, mid: .3, line: .26, bend: 0 }), .16, .1, .3); for (const a of [196, -16, 270]) p.add(blade(0, -.2, deg(a), r * 1.05, r * .46, c, { prof: 'spoon', veins: 0, mid: .5, line: .26, vc: '#e08a24', bend: 30 }), .2, .1, .4); return p.obj(); }
function reeds(season) {
  const p = new Pile(tone(GREEN[season], -.7)), g = rnd('reeds'), c = { summer: '#8aa950', spring: '#9cc658', autumn: '#d3ae5c', winter: '#c9b27c' }[season];
  for (let i = 0; i < 15; i++) { const u = ((i * .618) % 1 - .5) * 2; p.add(blade(u * 8, 0, 90 - u * 24 + (g() - .5) * 8, 44 - Math.abs(u) * 9 + g() * 6, 1.7, tone(c, (i / 15 - .6) * .5 - u * .05), { prof: 'strap', veins: 0, mid: .5, line: .34, bend: 20 + Math.abs(u) * 26, n: 12 }), .22, .4, .9); }
  CAT.forEach(([x0, x, y, r], i) => {
    p.add(tube([[x0, 0], [lerp(x0, x, .5), y * .5], [x, y]], 1.4, tone(c, .12), { line: .3 }), .2);
    if (season === 'spring') return p.add(at(iris(i === 1 ? 7 : 6), x, y - 4, { r }), .28, .4, 1);
    const o = new Pile('#4a2c14'), fluffy = season === 'autumn', b = season === 'winter' ? '#a57850' : fluffy ? '#b98a5c' : '#a06a40'; o.add(tube([[0, 0], [0, -4.4]], .9, '#d5bf7c', { line: .3 }), 0); const w = fluffy ? 3 : 2.4, d = smooth([[-w, 1], [-w - .2, 6], [-w, 12], [0, 14], [w, 12], [w + .2, 6], [w, 1], [0, -.8]]);
    if (fluffy) { let h = ''; for (let q = 0; q < 46; q++) { const t = g(), s = g() < .5 ? -1 : 1; h += M([s * w * .7, 1 + t * 12], [s * (w + 1 + g() * 1.5), t * 12 - .4 + g() * 2]); } o.add(obj(pen(h, '#e0c294', .6), silLine(h, .6)), 0); }
    o.add(obj(fill(d, lg(-w, 0, w, 0, [[0, tone(b, -.1)], [.3, tone(b, .36)], [.62, b], [1, tone(b, -.4)]]), `stroke="${tone(b, -.6)}" stroke-width=".35"`), sil(d)), 0); if (season === 'winter') o.add(cap(0, 1.6, 3.5, 3.4), .16, .1, .5); p.add(at(o.obj(), x, y - 1, { r: season === 'winter' ? r * .7 : r }), .3, .5, 1.2);
  });
  for (const [x, a, l, t] of [[-6, 140, 17, .1], [6, 40, 17, -.08], [-2, 112, 20, .12], [3, 66, 20, 0]]) p.add(blade(x, 0, a, l, 1.7, tone(c, t), { prof: 'strap', veins: 0, mid: .5, line: .34, bend: 40 }), .24);
  if (season === 'winter') p.add(mound(30, 6.4, 0, 2.4, 'rd'), .12, 0, .3); return p;
}
const ENV = { rock: [rock, '#6e6a62'], stump: [oldStump, '#6a4c30'], sign: [sign, '#6a4c30'], reeds: [reeds, '#5c5a2c'] };
export const surround = (id, season = 'summer') => soft(() => ink(ENV[id][0](season).obj().s, .5, season === 'winter' ? '#857f8c' : ENV[id][1]));

// ------------------------------------------------------------ облака: твёрдый край, голубой низ; тучи серо-голубые с сиреневым низом
const CLOUDS = { // [x, y, радиус]: сзади вперёд, низ у всех на одной линии
  cloud1: { w: 114, b: [[0, -44, 26], [-24, -32, 20], [25, -33, 21], [-42, -16, 15], [43, -15, 14], [-13, -20, 19], [16, -19, 18], [-28, -11, 12], [30, -11, 12], [2, -11, 12]] },
  cloud2: { w: 146, b: [[8, -27, 19], [-20, -23, 20], [34, -19, 17], [-43, -15, 15], [54, -11, 11], [-59, -8, 9], [66, -6, 7], [-6, -12, 13], [20, -11, 12], [43, -8, 9], [-31, -10, 11]] },
  cloud3: { w: 66, b: [[-7, -24, 16], [11, -20, 14], [-21, -10, 10], [23, -9, 9], [2, -9, 10], [-10, -8, 9]] },
  cloud4: { w: 150, b: [[16, -55, 28], [-17, -44, 25], [41, -36, 21], [-41, -27, 20], [58, -16, 15], [-58, -13, 14], [1, -23, 20], [-25, -16, 16], [27, -18, 17], [45, -11, 12], [-44, -9, 10], [12, -10, 11]] },
};
const AIR = { day: { base: '#e4eefb', hi: '#ffffff', rim: '#edf4fd', gap: '#9dbce8', low: '#a3bfea', deep: '#8fb0e4', edge: '#a9c3ea' }, rain: { base: '#bcc6da', hi: '#dfe5f0', rim: '#c8d1e2', gap: '#7f8cb0', low: '#9d9cc6', deep: '#8a86b6', edge: '#8d97b8' } };
export function cloud(name, sky = 'day') {
  const { w, b } = CLOUDS[name], A = AIR[sky], H = Math.max(...b.map(([, y, r]) => -y + r)), circ = (x, y, r) => ell(x, y, r, r * .96), i1 = uid('q'), m = b.map(([x, y, r]) => sil(circ(x, y, r))).join('');
  const def = `<defs><filter id="${i1}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.9"/></filter></defs>`;
  const puffs = b.map(([x, y, r], i) => (i ? `<g filter="url(#${i1})">${flat(circ(x + r * .06, y + r * .16, r * 1.03), A.gap, sky === 'day' ? .32 : .4)}</g>` : '') + fill(circ(x, y, r), rg(x - r * .16, y - r * .3, r * 1.32, [[0, A.hi], [.5, A.hi], [.84, A.hi, .7], [1, A.rim, .35]]))).join('');
  const s = inside(m, def + `<rect x="${-w / 2 - 20}" y="${-H - 10}" width="${w + 40}" height="${H + 30}" fill="${A.base}"/>` + puffs + fill(`M${-w / 2 - 20} ${-H}h${w + 40}v${H + 20}h${-w - 40}z`, lg(0, -H * .5, 0, 1, [[0, A.low, 0], [.6, A.low, .34], [1, A.deep, .82]])));
  return ink(s, .4, A.edge);
}
export { mound, mapleLeaf, roundLeaf, FALL };
