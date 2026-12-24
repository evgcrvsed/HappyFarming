// Временные картинки: здания (листы 36-38): домик трёх уровней, мельница, кухня, соковыжималка.
// Стоят на ромбе 192x96, передний угол основания в (0,0). Дверь и крыльцо на левой нижней стене.
import { smooth, ell, rnd } from './lib.mjs';
import { Pile, obj, sil, silLine, at, join, inside, ink, blur, sphere, orb, shine, tone, vary, blade, tube, horn, fill, flat, pen, lg, rg, M, open, n2, pol, lerp, clamp, uid } from './things-kit.mjs';
import { MOOD, P, onL, onR, onTop, poly, rect, logs, logEnds, planks, stones, bricks, eaveShade, cornerShade, win, flowerBox, door, thatch, ridge, verge, tiles, awning, crate, post, slab, barrel, sack, edge, STRAW } from './things-iso.mjs';
import * as F from './things-fruit.mjs';
import * as T from './things-treefruit.mjs';

const BLOOMS = ['#e8483e', '#ffd23c', '#ffffff', '#f58fa6', '#ff9a3a'];
const DARK = '#3f2412';
/** Кустик цветов: холмик листьев и шапка цветов. Низ в (0,0). */
export function posy(w, h, { c = '#5fa33a', colors = BLOOMS, seed = 'p', r = 2.3, dens = 1 } = {}) {
  const g = rnd('posy' + seed), p = new Pile();
  for (let i = 0, n = Math.round(w * 1.1 + 5); i < n; i++) { const u = (i * .618 % 1 - .5) * 2, a = 90 - u * 74 + (g() - .5) * 16; p.add(blade(u * w * .26, -h * .06, a, Math.min(h * .86, (Math.abs(u) > .5 ? w * .42 : h * .8)) * (.8 + g() * .3), 1.5 + h * .03, vary(tone(c, (g() - .5) * .3 - u * .12), g, .03, 8), { veins: 0, mid: .25, line: .26, bend: 24 }), .22, .3, .6); }
  const n = Math.max(3, Math.round(w * h / (r * r * 5.6) * dens)), P2 = [];
  for (let i = 0; i < n * 6 && P2.length < n; i++) { const u = (g() - .5) * 2, v = g(), x = u * w * .46, y = -h * (.3 + v * .66 * Math.sqrt(1 - u * u * .8)); if (P2.every(q => Math.hypot(q[0] - x, (q[1] - y) * 1.15) > r * 1.55)) P2.push([x, y]); }
  P2.sort((a, b) => a[1] - b[1]).forEach(([x, y], i) => { const k = colors[Math.floor(g() * colors.length)]; p.add(at(F.floret(r * (.88 + g() * .26), { c: tone(k, -x / w * .16), centre: k === '#ffd23c' ? '#e8892a' : '#ffd84a', sq: .92 }), x, y, { r: g() * 60 }), .3, .3, .9); });
  return p.obj();
}
const grass = (pts, c = '#79aa2c') => { const p = new Pile(); for (const [x, y, a, l] of pts) p.add(blade(x, y, a, l, 1, tone(c, a > 90 ? .1 : -.1), { prof: 'strap', veins: 0, mid: 0, line: .24, bend: 26 }), .2, .3, .5); return p.obj().s; };

// ------------------------------------------------------------ детали домов
/** Каменная труба: левый передний угол (a,b), ширина w, от z0 до z1. */
function chimney(a, b, w, z0, z1, { c = '#b9ae9c', seed = 'ch', brick = false } = {}) {
  const h = z1 - z0, cap = 4.6, o = 2, up = s => `<g transform="translate(0 ${n2(-z0)})">${s}</g>`;
  const face = (lit, sd) => brick ? bricks(w, h, { c, bw: 6, bh: 3.4, lit, seed: sd }) : stones(w, h, { c, size: 7, lit, seed: sd });
  let s = up(onL(face(.06, seed), b, a - w) + onR(face(-.34, seed + 'r'), a, b));
  s += `<path d="${poly([P(a, b, z0), P(a - w, b, z0), P(a - w, b, z1), P(a, b, z1), P(a, b - w, z1), P(a, b - w, z0)])}" fill="none" ${edge(c, .6)}/>`;
  const q = z1 - cap; // плита сверху и тёмное жерло
  s += fill(poly([P(a + o, b + o, q), P(a - w - o, b + o, q), P(a - w - o, b + o, z1), P(a + o, b + o, z1)]), [tone(c, .1), ''], edge(c, .5)) + fill(poly([P(a + o, b + o, q), P(a + o, b - w - o, q), P(a + o, b - w - o, z1), P(a + o, b + o, z1)]), [tone(c, -.36), ''], edge(c, .5));
  s += fill(poly([P(a + o, b + o, z1), P(a - w - o, b + o, z1), P(a - w - o, b - w - o, z1), P(a + o, b - w - o, z1)]), [tone(c, .42), ''], edge(c, .5)) + flat(poly([P(a - 1.6, b - 1.6, z1), P(a - w + 1.6, b - 1.6, z1), P(a - w + 1.6, b - w + 1.6, z1), P(a - 1.6, b - w + 1.6, z1)]), '#3a2a22');
  return s;
}
/** Балясины с перилами вдоль a (левая сторона) или вдоль b (правая). from..to по оси, k - вторая координата. */
function rail(axis, from, to, k, z, { h = 15, c = '#e3b877', n } = {}) {
  const len = to - from, g = axis === 'a' ? s => onL(s, k, from) : s => onR(s, k, to), m = n ?? Math.max(2, Math.round(len / 5)), lit = axis === 'a' ? .08 : -.24; let s = '';
  for (let i = 0; i <= m; i++) { const x = i / m * len, w = i === 0 || i === m ? 2.8 : 1.7, hh = i === 0 || i === m ? h + 1.6 : h; s += fill(rect(x - w / 2, -z - hh, w, hh, .5), lg(x - w / 2, 0, x + w / 2, 0, [[0, tone(c, .3 + lit)], [1, tone(c, -.2 + lit)]]), edge(c, .4)); if (i === 0 || i === m) s += `<circle cx="${n2(x)}" cy="${n2(-z - hh - 1)}" r="1.9" fill="${tone(c, .2 + lit)}" ${edge(c, .4)}/>`; }
  s += fill(rect(-.6, -z - h, len + 1.2, 2.4, .8), [tone(c, .26 + lit), ''], edge(c, .45)) + fill(rect(0, -z - 4, len, 1.7, .5), [tone(c, lit), ''], edge(c, .4));
  return g(s);
}
/** Ступеньки к крыльцу: вдоль a, спускаются по +b. */
function steps(a0, a1, b, z, n = 2, { c = '#d09a5e', d = 5 } = {}) {
  let s = ''; for (let i = n - 1; i >= 0; i--) { const h = z * (n - i) / (n + 1), bb = b + d * (i + 1); s = s + `<g transform="translate(${P(a1, bb).map(n2).join(' ')})">` + '</g>'; }
  for (let i = 0; i < n; i++) { const h = z * (n - i) / (n + 1), b1 = b + d * (i + 1), b0 = b + d * i, q = [[a0, b1], [a1, b1], [a1, b0], [a0, b0]].map(([a, bb]) => P(a, bb, h)); s += fill(poly([P(a0, b1, h), P(a1, b1, h), P(a1, b1, 0), P(a0, b1, 0)]), [tone(c, -.06), ''], edge(c, .5)) + fill(poly([P(a1, b1, h), P(a1, b0, h), P(a1, b0, 0), P(a1, b1, 0)]), [tone(c, -.4), ''], edge(c, .5)) + fill(poly(q), [tone(c, .26), ''], edge(c, .5)); }
  return s;
}
/** Помост крыльца из досок: a0..a1, b0..b1, высота z. */
function deck(a0, a1, b0, b1, z, { c = '#d3a062', seed = 'dk' } = {}) {
  const [x, y] = P(a1, b1); return `<g transform="translate(${n2(x)} ${n2(y)})">${slab(a1 - a0, b1 - b0, z, { c, seed })}</g>`;
}
/** Стена с фронтоном: всё, что рисует draw, обрезается по пятиугольнику. */
const gable = (len, H, rise, draw) => inside(sil(poly([[0, 0], [len, 0], [len, -H], [len / 2, -H - rise], [0, -H]])), draw);
/** Крыша с коньком вдоль левой стены: скат к зрителю, торец справа, конёк. lip - толщина каждого слоя соломы. */
function roof({ aL, aR, bm, bf, Zr, ze, rows = 4, seed, lip = 0, thick = 9, w = 13 }) {
  const th = thatch({ r1: P(aL, bm, Zr), r2: P(aR, bm, Zr), e1: P(aL, bf, ze), e2: P(aR, bf, ze), rows, thick, seed, lip, lit: .05 }), fr = [], bk = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8, q = th.pt(1, t), u = th.pt(1, t * .92); fr.push(q); bk.push([u[0] + 2 * t * .92 * (bf - bm), u[1] - t * .92 * (bf - bm)]); }
  return verge([...fr.reverse(), ...bk.slice(1)], thick + 2, { seed: seed + 'v' }).s + th.s + ridge(P(aL - 1, bm, Zr + 1), P(aR + 2, bm, Zr + 1), { w, seed: seed + 'd' }).s;
}
/** Щипец на левой стене: треугольный фронтон со своей крышей, врезанной в главный скат. */
function cross({ ac, hw, bw, zg, z0, s2 = 1.25, ov = 4, so = 6, bm, bf, Zr, ze, seed, thick = 8, wall }) {
  const s1 = (Zr - ze) / (bf - bm), hit = x => Math.max(bm, bm + (Zr - (zg - s2 * x)) / s1), X = hw + so, zs = zg - s2 * X, b = bw + ov;
  const F0 = P(ac, b, zg), K = P(ac, hit(0), zg), G = P(ac + X, b, zs), V = P(ac + X, hit(X), zs), L0 = P(ac - X, b, zs), top = zg - 5, side = zg - s2 * hw - 5; let s = '';
  s += onL(inside(sil(poly([[-hw, -z0], [hw, -z0], [hw, -side], [0, -top], [-hw, -side]])), wall(top) + fill(poly([[-hw, -side + 16], [0, -top + 16], [hw, -side + 16], [hw, -side - 8], [0, -top - 8], [-hw, -side - 8]]), lg(0, -top, 0, -side + 16, [[0, '#3a1c08', .55], [1, '#3a1c08', .12]]))), bw, ac);
  s += blur(flat(poly([[F0[0] + 6, F0[1] + 6], K, [V[0] + 7, V[1] + 5], [G[0] + 5, G[1] + 3]]), '#5a2c06', .5), 2.4);
  const th = thatch({ r1: F0, r2: K, e1: G, e2: V, rows: 3, thick: thick - 1, seed: seed + 's', lit: -.2, bulge: 3 });
  const rt = [], lt = []; for (let i = 0; i <= 7; i++) { const t = i / 7, q = th.pt(0, t); rt.push(q); lt.push([q[0] - 2 * t * X, q[1] - t * X]); }
  s += th.s + verge([...lt.reverse(), ...rt.slice(1)], thick, { seed: seed + 'g', lit: .02 }).s;
  return s + ridge([F0[0] - 2, F0[1]], [K[0] + 1, K[1]], { w: 10, seed: seed + 'k', drop: [.42, .9], lit: -.06 }).s;
}
/** Фонарик: низ в (0,0). */
export function lantern(h = 9, { lit = MOOD.lamp } = {}) {
  const w = h * .5, p = new Pile('#2c1808'), body = `M${n2(-w * .5)} 0L${n2(-w * .62)} ${n2(-h * .62)}h${n2(w * 1.24)}L${n2(w * .5)} 0z`, cap = `M${n2(-w * .8)} ${n2(-h * .6)}Q0 ${n2(-h * 1.02)} ${n2(w * .8)} ${n2(-h * .6)}z`;
  p.add(obj(fill(body, rg(0, -h * .3, h * .5, lit ? [[0, '#fffef0'], [.45, '#ffe98f'], [1, '#fbb84c']] : [[0, '#fbf6e2'], [.5, '#e9e2c4'], [1, '#bdb894']]), 'stroke="#4a3428" stroke-width=".8"') + pen(`M0 0V${n2(-h * .6)}`, '#4a3428', .5), sil(body)), 0);
  p.add(obj(fill(cap, [('#6a5040'), ''], 'stroke="#33221a" stroke-width=".5"') + `<rect x="${n2(-w * .6)}" y="-.8" width="${n2(w * 1.2)}" height="1.6" rx=".6" fill="#6a5040" stroke="#33221a" stroke-width=".4"/><circle cx="0" cy="${n2(-h * .92)}" r="${n2(h * .09)}" fill="none" stroke="#4a3428" stroke-width=".7"/>`, sil(cap)), 0);
  return p.obj();
}

const put = (o, a, b) => { const [x, y] = P(a, b); return at(o, x, y).s; };
// ------------------------------------------------------------ домик, уровень 1
function house1() {
  const a0 = -82, a1 = -14, b0 = -80, b1 = -26, A = a1 - a0, B = b1 - b0, H = 56, bm = (b0 + b1) / 2, base = 6; let s = '';
  s += chimney(-56, -58, 11, 60, 113);
  s += onR(gable(B, H, B / 2 * 1.06, logs(B, H + B / 2 * 1.06, { lit: -.3, seed: 'h1r' }) + stones(B, base, { lit: -.3, seed: 'h1b' }) + eaveShade(B, H + 26, 40, .34) + cornerShade(B, H + 30, .16)) + win(B * .5, -22, 14, 17, { frame: '#f6ead2', shut: '#4f8f7c', lit: -.18, box: 1, seed: 'h1w' }), a1, b1);
  s += onL(logs(A, H, { lit: .06, seed: 'h1l' }) + stones(A, base, { lit: .04, seed: 'h1c' }) + eaveShade(A, H - 5, 15, .46) + win(15, -20, 15, 18, { shut: '#4f8f7c', box: 1, seed: 'h1f' }) + door(42, 17, 37, { y: -8, c: '#a4673a' }), b1, a0);
  s += onL(logEnds(-.8, H - 4, { lit: .02, c: '#e2b67a' }), b1, a0) + onL(logEnds(A + .2, H - 4, { c: '#e6bb80' }), b1, a0);
  { const [lx, ly] = P(-25.4, b1, 31); s += pen(`M${n2(lx)} ${n2(ly)}q2.4 -3.4 5 -1`, '#5a4334', 1.1) + at(lantern(9.4), lx + 5, ly + 8.6).s; }
  s += roof({ aL: a0 - 9, aR: a1 + 8, bm, bf: b1 + 8, Zr: 88, ze: 52, seed: 'h1t' });
  s += deck(-62, -24, b1, -5, 8, { seed: 'h1p' });
  s += rail('b', b1 + 1, -6, -61, 8) + rail('a', -61, -51, -6, 8, { n: 2 }) + steps(-49, -36, -5, 8, 2) + rail('a', -35, -25, -6, 8, { n: 2 }) + rail('b', b1 + 1, -6, -25, 8);
  s += put(posy(15, 12, { seed: 'a1' }), -73, -20) + put(posy(17, 13, { seed: 'a2', colors: ['#ffd23c', '#ffffff', '#ff9a3a'] }), -11, -34) + put(posy(14, 11, { seed: 'a3' }), -9, -62) + put(posy(12, 10, { seed: 'a4', colors: ['#f58fa6', '#ffffff'] }), -16, -18);
  return s;
}
// ------------------------------------------------------------ уровень 2: комната на чердаке над крыльцом
function house2() {
  const a0 = -96, a1 = -12, b0 = -90, b1 = -30, A = a1 - a0, B = b1 - b0, H = 60, bm = (b0 + b1) / 2, bf = b1 + 8, Zr = 99, ze = 56, base = 7, ac = -54, hw = 25, bw = b1 + 8, sh = '#4a82b4'; let s = '';
  s += chimney(-26, bm - 7, 13, 70, 132, { seed: 'c2' });
  s += onR(gable(B, H, B / 2 * 1.12, logs(B, H + B / 2 * 1.12, { lit: -.3, seed: 'h2r' }) + stones(B, base, { lit: -.3, seed: 'h2b' }) + eaveShade(B, H + 30, 44, .34) + cornerShade(B, H + 34, .16)) + win(B * .3, -22, 13, 17, { frame: '#f6ead2', shut: sh, lit: -.18, box: 1, seed: 'h2w' }) + win(B * .74, -22, 13, 17, { frame: '#f6ead2', shut: sh, lit: -.18, box: 1, seed: 'h2v' }) + win(B * .5, -62, 10, 11, { frame: '#f6ead2', lit: -.18, arch: 4 }), a1, b1);
  s += onL(logs(A, H, { lit: .06, seed: 'h2l' }) + stones(A, base, { lit: .04, seed: 'h2c' }) + eaveShade(A, H - 5, 15, .46) + fill(rect(0, -46, 72, 22), lg(0, -46, 0, -24, [[0, '#2a1408', .5], [1, '#2a1408', 0]])) + win(13, -21, 14, 18, { shut: sh, box: 1, seed: 'h2f' }) + win(70, -21, 14, 18, { shut: sh, box: 1, seed: 'h2g' }) + door(43, 17, 34, { y: -8, c: '#b06a34', glass: 1 }), b1, a0);
  s += onL(logEnds(-.8, H - 4, { lit: .02, c: '#e2b67a' }), b1, a0) + onL(logEnds(A + .2, H - 4, { c: '#e6bb80' }), b1, a0);
  s += roof({ aL: a0 - 9, aR: a1 + 8, bm, bf, Zr, ze, seed: 'h2t', rows: 5 });
  s += deck(-84, -24, b1, -5, 8, { seed: 'h2p' });
  for (const a of [ac - hw + 4, ac + hw]) s += post(a, bw, 4, 42, { c: '#c98a4e', z: 8 });
  s += cross({ ac, hw, bw, zg: 100, z0: 48, bm, bf, Zr: Zr + 3, ze, seed: 'h2x', wall: top => `<g transform="translate(${-hw} 0)">${planks(hw * 2, top, { c: '#e6ba7e', w: 6.2, lit: .08, seed: 'h2a' })}</g>` + fill(rect(-hw, -52, hw * 2, 4.4), ['#a9703c', ''], edge('#a9703c')) + win(-3, -58, 14, 16, { shut: sh, box: 1, seed: 'h2z', arch: 4 }) });
  s += rail('b', b1 + 1, -6, -83, 8) + rail('a', -83, -61, -6, 8) + steps(-59, -46, -5, 8, 2) + rail('a', -45, -25, -6, 8) + rail('b', b1 + 1, -6, -25, 8);
  { const [lx, ly] = P(-40.4, b1, 34); s += pen(`M${n2(lx)} ${n2(ly)}q2.4 -3.4 5 -1`, '#5a4334', 1.1) + at(lantern(9.6), lx + 5, ly + 8.8).s; }
  s += onL(flowerBox(0, -22, 17, { seed: 'b1' }), -5, -72) + onL(flowerBox(0, -22, 16, { seed: 'b2' }), -5, -35);
  s += put(posy(15, 13, { seed: 'b3' }), -90, -22) + put(posy(17, 14, { seed: 'b4', colors: ['#ffd23c', '#ffffff', '#ff9a3a'] }), -9, -38) + put(posy(15, 12, { seed: 'b5' }), -7, -76) + put(posy(13, 11, { seed: 'b6', colors: ['#f58fa6', '#ffffff'] }), -13, -20);
  return s;
}
// ------------------------------------------------------------ уровень 3: два этажа, балкон, двухслойная крыша
function house3() {
  const a0 = -120, a1 = -12, b0 = -104, b1 = -32, A = a1 - a0, B = b1 - b0, H = 98, bm = (b0 + b1) / 2, bf = b1 + 8, Zr = 141, ze = 96, base = 8, ac = -76, hw = 25, sh = '#3f7fb8', F2 = 55; let s = '';
  const belt = (len, lit) => fill(rect(-1, -F2 - 2, len + 2, 4.4, .6), lg(0, -F2 - 2, 0, -F2 + 2.4, [[0, tone('#a9703c', .3 + lit)], [1, tone('#a9703c', -.2 + lit)]]), edge('#a9703c'));
  s += chimney(-36, bm - 8, 14, 110, 188, { seed: 'c3' });
  s += onR(gable(B, H, B / 2 * 1.12, logs(B, H + B / 2 * 1.12, { lit: -.3, seed: 'h3r' }) + `<g transform="translate(0 ${-F2})">${planks(B, H - F2 + B / 2 * 1.12, { c: '#e0b478', w: 7, lit: -.28, seed: 'h3s' })}</g>` + stones(B, base, { lit: -.3, seed: 'h3b' }) + belt(B, -.26) + eaveShade(B, H + 34, 48, .34) + cornerShade(B, H + 40, .16)) + [[.28, -21], [.74, -21], [.28, -65], [.74, -65]].map(([t, y], i) => win(B * t, y, 14, 18, { frame: '#f6ead2', shut: sh, carved: 1, lit: -.18, box: 1, seed: 'h3w' + i })).join('') + win(B * .5, -103, 11, 12, { frame: '#f6ead2', lit: -.18, arch: 5 }), a1, b1);
  s += onL(logs(A, F2, { lit: .06, seed: 'h3l' }) + `<g transform="translate(0 ${-F2})">${planks(A, H - F2, { c: '#e8c088', w: 7, lit: .08, seed: 'h3m' })}</g>` + stones(A, base, { lit: .04, seed: 'h3c' }) + eaveShade(A, H - 5, 15, .46) + belt(A, .04) + win(14, -21, 15, 18, { shut: sh, carved: 1, box: 1, seed: 'h3f' }) + win(84, -21, 16, 18, { shut: sh, carved: 1, box: 1, seed: 'h3g' }) + win(88, -62, 15, 16, { shut: sh, carved: 1, box: 1, seed: 'h3h' }) + fill(rect(A + ac - a1 - hw - 14, -48, hw * 2 + 14, 20), lg(0, -48, 0, -28, [[0, '#2a1408', .5], [1, '#2a1408', 0]])) + door(46, 18, 34, { y: -8, c: '#b06a34', glass: 1 }), b1, a0);
  s += onL(logEnds(-.8, F2, { lit: .02, c: '#e2b67a' }), b1, a0) + onL(logEnds(A + .2, F2, { c: '#e6bb80' }), b1, a0) + onL(fill(rect(-2, -H, 4, H - F2), ['#c98a4e', ''], edge('#c98a4e')) + fill(rect(A - 2, -H, 4, H - F2), ['#c98a4e', ''], edge('#c98a4e')), b1, a0);
  s += roof({ aL: a0 - 9, aR: a1 + 9, bm, bf, Zr, ze, seed: 'h3t', rows: 4, lip: 3.6, thick: 11, w: 15 });
  s += cross({ ac, hw, bw: b1 + .6, zg: 141, z0: F2 + 2, bm, bf, Zr, ze, seed: 'h3x', thick: 9, wall: top => `<g transform="translate(${-hw} 0)">${planks(hw * 2, top, { c: '#e8c088', w: 7, lit: .1, seed: 'h3a' })}</g>` + `<g transform="translate(0 ${-F2})">${door(-2, 17, 32, { c: '#4a8cc0', frame: '#f8efdc', glass: 1, y: -1 })}</g>` + `<path d="M-5 -103c-7 -5 -6 -11 0 -8c6 -3 7 3 0 8z" fill="#d8483a" stroke="#6a1c12" stroke-width=".5"/>` });
  // балкон: помост на консолях, перила, цветы
  const bz = F2, bb = b1 + 13, l = ac - hw - 3, r = ac + hw + 3;
  s += deck(-106, -34, b1, -5, 8, { seed: 'h3p' });
  for (const a of [l + 4, r]) s += post(a, bb - 1, 4, bz - 10, { c: '#c98a4e', z: 8 });
  s += `<g transform="translate(0 ${-bz + 2})">${deck(l, r, b1 + .6, bb, 4, { c: '#d3a062', seed: 'h3q' })}</g>` + rail('b', b1 + 1.6, bb - .6, l + .8, bz + 2, { h: 13, c: '#f3e4c4' }) + rail('a', l + .8, r - .8, bb - .6, bz + 2, { h: 13, c: '#f3e4c4', n: 10 }) + rail('b', b1 + 1.6, bb - .6, r - .8, bz + 2, { h: 13, c: '#f3e4c4' }) + onL(flowerBox(0, -bz - 13, hw * 2 + 1, { seed: 'c4' }), bb + .6, ac);
  // крыльцо
  s += rail('b', b1 + 1, -6, -105, 8) + rail('a', -105, -83, -6, 8) + steps(-81, -66, -5, 8, 2) + rail('a', -65, -35, -6, 8) + rail('b', b1 + 1, -6, -35, 8);
  s += onL(flowerBox(0, -22, 18, { seed: 'c5' }), -5, -94) + onL(flowerBox(0, -22, 24, { seed: 'c6' }), -5, -50);
  const [lx, ly] = P(-60, b1, 38); s += pen(`M${n2(lx)} ${n2(ly)}q3 -4 6 -1`, '#4a3428', 1.2) + at(lantern(11), lx + 6, ly + 10).s;
  s += put(posy(16, 14, { seed: 'c7' }), -113, -24) + put(posy(15, 13, { seed: 'c12', colors: ['#ffffff', '#ffd23c'] }), -27, -22) + put(posy(18, 15, { seed: 'c8', colors: ['#ffd23c', '#ffffff', '#ff9a3a'] }), -9, -40) + put(posy(16, 13, { seed: 'c9' }), -7, -66) + put(posy(15, 12, { seed: 'c10', colors: ['#f58fa6', '#ffffff'] }), -7, -90) + put(posy(14, 12, { seed: 'c11', colors: ['#e8483e', '#ffd23c'] }), -14, -20);
  return s;
}
export const house = lvl => [{ svg: ink(house1(), .8, DARK), w: 190, h: 172 }, { svg: ink(house2(), .84, DARK), w: 212, h: 200 }, { svg: ink(house3(), .9, DARK), w: 250, h: 240 }][lvl - 1];

// ------------------------------------------------------------ мельница: круглая башня. th - угол: 90 к зрителю, 180 влево
const CY = -27; // середина круга основания на экране
const on = (R, z, th) => { const [x, y] = pol(th, R); return [x, CY - y / 2 - z]; };
const roundLit = th => -.16 + .42 * Math.cos((th - 142) * Math.PI / 180);
/** Кольцо стены между высотами: доски или камни. */
function boards(R0, R1, z0, z1, c, n, seed) {
  const g = rnd(seed); let s = '';
  for (let i = 0; i < n; i++) { const t0 = 180 - i / n * 180, t1 = 180 - (i + 1) / n * 180, tm = (t0 + t1) / 2, cc = vary(tone(c, roundLit(tm)), g, .02, 5), q = [on(R0, z0, t0), on(R1, z1, t0), on(R1, z1, t1), on(R0, z0, t1)]; s += fill(poly(q), [cc, ''], `stroke="${tone(cc, -.5)}" stroke-width=".55" stroke-linejoin="round"`) + pen(M(on(lerp(R0, R1, .04), lerp(z0, z1, .03), t0 - 1), on(lerp(R0, R1, .97), lerp(z0, z1, .97), t0 - 1)), tone(cc, .42), .55, .6);
    let v = ''; for (let k = 0; k < 3; k++) { const a = lerp(t0, t1, .25 + g() * .5), h = g() * .75, l = .08 + g() * .14; v += M(on(lerp(R0, R1, h), lerp(z0, z1, h), a), on(lerp(R0, R1, h + l), lerp(z0, z1, h + l), a)); } s += pen(v, tone(cc, -.42), .55, .6); }
  return s;
}
function ringStones(R0, R1, z0, z1, c, rows, seed) {
  const g = rnd(seed), arc = (R, z) => [...Array(13)].map((_, i) => on(R, z, 180 - i * 15)); let s = flat(M(...arc(R0, z0), ...arc(R1, z1).reverse()) + 'z', '#5f584c');
  for (let j = 0; j < rows; j++) { let th = 184 + g() * 8; const zz = k => lerp(z0, z1, k / rows), RR = k => lerp(R0, R1, k / rows); while (th > -4) { const w = 13 + g() * 9, a = Math.min(180, th), b = Math.max(0, th - w + 1.6); if (a - b > 4) { const m = (a + b) / 2, cc = vary(tone(c, roundLit(m)), g, .04, 14), q = (t, k) => on(RR(j + k), zz(j + k), t), e = (a - b) * .14, d = smooth([q(a, .24), q(a, .76), q(a - e, .94), q(m, .96), q(b + e, .94), q(b, .76), q(b, .24), q(b + e, .06), q(m, .05), q(a - e, .06)], true, 7), [x0, y0] = q(a, .9), [x1, y1] = q(b, .1); s += fill(d, lg(x0, y0, x1, y1, [[0, tone(cc, .42)], [.45, cc], [1, tone(cc, -.36)]]), `stroke="${tone(cc, -.6)}" stroke-width=".4"`); } th -= w; } }
  return s;
}
const hoop = (R, z, h, c) => { const arc = zz => [...Array(19)].map((_, i) => on(R, zz, 180 - i * 10)), d = M(...arc(z), ...arc(z + h).reverse()) + 'z'; return fill(d, lg(-R, 0, R, 0, [[0, tone(c, .1)], [.28, tone(c, .34)], [.6, tone(c, -.12)], [1, tone(c, -.56)]]), edge(c, .5)); };
/** Поставить плоский рисунок на круглую стену: он сжимается к краю. */
const wrap = (s, R, z, th) => { const [x, y] = on(R, z, th), a = th * Math.PI / 180; return `<g transform="matrix(${n2(Math.sin(a) * 1000) / 1000} ${n2(-Math.cos(a) * 500) / 1000} 0 1 ${n2(x)} ${n2(y)})">${s}</g>`; };
/** Соломенный купол: ряды от свеса к макушке. */
function strawCap(R, z, h, { rows = 4, seed = 'cap', c = STRAW, thick = 9 } = {}) {
  const g = rnd(seed), prof = t => Math.cos(t * Math.PI / 2) ** .72, zt = t => z + h * t, pt = (th, t) => on(R * prof(t), zt(t), th), full = (t, lo = 0) => [...Array(37)].map((_, i) => { const th = i * 10; const [x, y] = on(R * prof(t), zt(t), th); return [x, y + lo]; });
  let s = '', m = ''; const front = [...Array(25)].map((_, i) => pt(180 - i * 7.5, 0)), lip = front.map(([x, y], i) => [x * .985, y + thick * (.8 + .2 * Math.sin(i * 1.9) ** 2) * (.3 + .7 * Math.sin(i / 24 * Math.PI) ** .5)]), d = M(...front, ...lip.slice().reverse()) + 'z';
  s += fill(d, lg(-R, 0, R, 0, [[0, tone(c, -.24)], [.3, tone(c, -.12)], [.65, tone(c, -.42)], [1, tone(c, -.72)]])); m += sil(d);
  let v = '', v2 = ''; for (let i = 0; i < R * 3; i++) { const q = pt(g() * 180, 0), l = thick * (.3 + g() * .6), o = `M${n2(q[0] * .99)} ${n2(q[1] + 1)}v${n2(l)}`; if (g() < .5) v += o; else v2 += o; } s += inside(sil(d), pen(v, tone(c, .2), .8, .7) + pen(v2, tone(c, -.7), .8, .55));
  for (let j = 0; j < rows; j++) { const t0 = j / rows, t1 = 1, N = 64, low = [...Array(N + 1)].map((_, i) => { const q = pt(180 - i / N * 180, Math.max(0, t0 + (j ? (i % 2 ? -.03 : .012) + (g() - .5) * .02 : 0))); return q; }), up = [];
    // верхняя граница: силуэт купола
    for (let i = 0; i <= 24; i++) { const t = lerp(t0, t1, i / 24); up.push([-R * prof(t), CY - zt(t) - 0]); } const dome = []; for (let i = 0; i <= 24; i++) { const t = lerp(t0, .999, i / 24); dome.push([R * prof(t), CY - zt(t)]); }
    const D = M(...low, ...dome, ...up.reverse()) + 'z'; if (j) s += `<g transform="translate(0 1.8)">${flat(D, '#6a3408', .4)}</g>`; m += sil(D);
    s += fill(D, lg(-R, 0, R, 0, [[0, tone(c, .02)], [.3, tone(c, .3)], [.6, tone(c, -.04)], [1, tone(c, -.5)]]));
    const T3 = ['', '', '', '']; for (let i = 0; i < R * 5; i++) { const th = g() * 180, t = lerp(t0, Math.min(1, t0 + 1.2 / rows), g()), a = pt(th, t), b = pt(th + (g() - .5) * 3, Math.max(t0 - .02, t - .3 / rows - g() * .3 / rows)), l = roundLit(th), k = Math.max(0, Math.min(3, Math.floor(l * 3 + 1.6 + g() * 1.8 - .4))); T3[k] += M(a, b); }
    s += inside(sil(D), pen(T3[0], tone(c, -.62), .9, .6) + pen(T3[1], tone(c, -.26), .9, .7) + pen(T3[2], tone(c, .34), .9, .8) + pen(T3[3], tone(c, .66), .8, .8)); }
  return { s, m };
}
const ivy = (pts, seed, c = '#5c9a38') => { const g = rnd(seed), p = new Pile(); for (const [x0, y0, x1, y1, n] of pts) for (let i = 0; i < n; i++) { const t = i / (n - 1), x = lerp(x0, x1, t) + (g() - .5) * 6, y = lerp(y0, y1, t) + (g() - .5) * 4; p.add(blade(x, y, 270 - 360 + (g() - .5) * 120 + 0, 4.6 + g() * 1.6, 2.3, vary(tone(c, (g() - .5) * .3 - t * .05), g, .02, 8), { prof: 'heart', veins: 0, mid: .3, line: .26 }), .3, .3, .8); } return p.obj().s; };
const earMark = (k = 1) => { let s = pen('M0 5V-4', '#b5822e', .9); for (let i = 0; i < 4; i++) for (const q of [-1, 1]) s += `<ellipse cx="${q * 1.5}" cy="${n2(2 - i * 2)}" rx="1.5" ry=".85" transform="rotate(${q * -40} ${q * 1.5} ${n2(2 - i * 2)})" fill="#d9a441" stroke="#8a5a1c" stroke-width=".3"/>`; return `<g transform="scale(${k})">${s}</g>`; };
/** Мучная пыль: светлые пухлые облачка [x, y, радиус]. */
const flour = (list, a = .9) => `<g opacity="${a}">` + list.map(([x, y, r]) => `<ellipse cx="${x}" cy="${n2(y + r * .12)}" rx="${n2(r * 1.06)}" ry="${n2(r * .8)}" fill="#ddd0c0"/>`).join('') + list.map(([x, y, r]) => fill(ell(x, y, r, r * .74), rg(x - r * .2, y - r * .3, r * 1.2, [[0, '#ffffff'], [.6, '#fffaf0'], [1, '#f3e8da']]))).join('') + '</g>';
/** Распахнутая дверь мельницы: тёплая темнота, внутри мешок, створка отведена влево. */
const openDoor = () => { const d = 'M-10 0V-34Q-10 -38 0 -38T10 -34V0z'; return `<path d="${d}" fill="none" stroke="#7a5a3a" stroke-width="5" stroke-linejoin="round"/><path d="${d}" fill="#e8cfa2" stroke="#e8cfa2" stroke-width="4" stroke-linejoin="round"/>` + fill(d, rg(2, -16, 26, [[0, '#d89a52'], [.4, '#a4693a'], [1, '#5c3a24']])) + inside(sil(d), at(sack(13, 15, { c: '#efe0be', opened: '#fffdf6' }), 3, -1).s + flat('M-12 -40h24v5h-24z', '#3c2414', .4)) + `<g transform="translate(-14.6 .6) scale(.46 1.02)">${door(0, 20, 38, { c: '#a4673a' })}</g>`; };
function mill(back, work = 0) {
  const c = '#d6a564', st = '#b4aa9a', zb = 36, zt = 112; let s = '';
  s += ringStones(53, 47, 0, zb, st, 5, 'ms') + fill(ell(0, CY - zb - 3.4, 48.4, 24.2), lg(-48, 0, 48, 0, [[0, tone('#a9703c', .3)], [1, tone('#a9703c', -.4)]]), edge('#a9703c', .5)) + boards(44, 33, zb, zt, c, 15, 'mb' + back);
  s += fill(M(...[...Array(19)].map((_, i) => on(44, zb, 180 - i * 10)), ...[...Array(19)].map((_, i) => on(43, zb + 12, i * 10))) + 'z', lg(0, on(44, zb, 90)[1], 0, on(44, zb + 12, 90)[1], [[0, '#2a1408', .32], [1, '#2a1408', 0]])) + hoop(48.4, zb - 1, 4.4, '#a9703c') + hoop(38.9, 73, 2.6, '#8a5a30');
  s += fill(M(...[...Array(19)].map((_, i) => on(33, zt, 180 - i * 10)), ...[...Array(19)].map((_, i) => on(35.6, zt - 20, i * 10))) + 'z', lg(0, on(33, zt, 90)[1], 0, on(33, zt - 24, 90)[1], [[0, '#2a1408', .6], [1, '#2a1408', 0]]));
  if (!back) {
    s += wrap((work ? openDoor() : door(0, 20, 38, { y: 0, c: '#a4673a' })) + fill(rect(-13, 0, 26, 3.4, 1), ['#cfc6b6', ''], edge('#8a8274')), 49.6, 4, 128) + wrap(win(0, 0, 14, 16, { shut: '#4f8f7c', box: 1, seed: 'mw', glow: work || MOOD.lamp }), 40, 62, 122) + wrap(win(0, 0, 11, 13, { lit: -.16, arch: 4, glow: work || MOOD.lamp }), 41, 52, 48);
  } else s += wrap(win(0, 0, 14, 16, { shut: '#4f8f7c', box: 1, seed: 'mw2' }), 40, 60, 118) + pen('M-48 -24Q-50 -48 -42 -70T-34 -100M-40 -18Q-42 -44 -34 -66T-26 -84M42 -20Q46 -44 38 -62', '#6a5a2c', 1.1) + ivy([[-49, -26, -43, -70, 26], [-43, -66, -35, -102, 20], [-41, -18, -34, -66, 26], [-33, -62, -27, -86, 12], [43, -22, 38, -62, 22], [40, -16, 47, -34, 8]], 'iv');
  const cap = strawCap(45, 108, 58, { rows: 4 }); s += cap.s;
  s += at(obj(`<path d="M-1.6 0h3.2v-6h-3.2z" fill="#a9703c" stroke="#5a3416" stroke-width=".5"/>` + orb(ell(0, -8, 4, 4), '#e8b04a', [0, -8, 4, 4]), ''), 0, CY - 164).s;
  if (!back) { // вал: бревенчатый щит с круглой ступицей, точно по середине и на трёх четвертях высоты
    const y = HUB; const arch = `M-17 ${y + 15}V${y - 2}Q-17 ${y - 19} 0 ${y - 19}T17 ${y - 2}V${y + 15}Q0 ${y + 23} -17 ${y + 15}z`;
    s += `<g transform="translate(1 3)">${flat(arch, '#4a2408', .4)}</g><path d="${arch}" fill="${tone(STRAW, -.3)}" stroke="${tone(STRAW, -.7)}" stroke-width="7.4" stroke-linejoin="round"/><path d="${arch}" fill="none" stroke="${tone(STRAW, .14)}" stroke-width="6" stroke-linejoin="round"/>`;
    let v = ''; for (let i = 0; i < 46; i++) { const t = i / 46 * Math.PI * 1.36 - .56, x = -Math.cos(t) * 17, yy = y - 2 - Math.sin(t) * 17; if (yy > y + 12) continue; v += `M${n2(x * .88)} ${n2(y - 2 + (yy - y + 2) * .88)}L${n2(x * 1.16)} ${n2(y - 2 + (yy - y + 2) * 1.16)}`; } s += pen(v, tone(STRAW, -.36), .8, .6);
    s += inside(sil(arch), `<g transform="translate(-18 ${y + 24})">${planks(36, 48, { c: '#c08a50', w: 6, lit: -.06, seed: 'mh' })}</g>` + fill(rect(-20, y - 22, 40, 14), lg(0, y - 20, 0, y - 8, [[0, '#2a1408', .55], [1, '#2a1408', 0]]))) + `<path d="${arch}" fill="none" ${edge('#8a5a30', .8)}/>`;
    s += orb(ell(0, y, 9.4, 9.4), '#9a6434', [0, y, 9.4, 9.4], { hi: .4 }) + `<circle cx="0" cy="${y}" r="6.4" fill="none" stroke="#5a3416" stroke-width=".7" opacity=".7"/>` + orb(ell(0, y, 3.4, 3.4), '#c9ccd2', [0, y, 3.4, 3.4]);
    // мешки с мукой у двери
    s += at(sack(17, 21, { mark: at(obj(earMark(.9), ''), 0, -8).s, opened: work ? '#fffdf6' : null }), -7, -4).s + at(sack(18, 20, { c: '#f0e2c0', opened: '#fffdf6' }), 11, -1).s + at(sack(15, 14, { mark: at(obj(earMark(.65), ''), 0, -5).s, c: '#e6d2a6', opened: work ? '#fffdf6' : null }), 27, -5).s;
    if (work) s += flour([[-41, -12.4, 5], [-34, -8.6, 6.4], [-24.6, -6, 5.6], [-17.4, -4.6, 4], [-29, -13, 4.4]]) + flour([[-33, -42, 3], [-27, -46, 2.2], [-37.4, -37, 2]], .7) + flour([[19.6, -2.8, 2.8], [2.6, -2.2, 2.6]], .85);
    s += grass([[-46, -9, 120, 8], [-44, -9, 90, 9], [-41, -8, 60, 8], [40, -10, 120, 8], [43, -11, 84, 9], [46, -13, 56, 7]]);
  } else s += grass([[-46, -9, 120, 8], [-44, -9, 90, 9], [-41, -8, 60, 8], [40, -10, 120, 8], [43, -11, 84, 9], [46, -13, 56, 7], [-4, 0, 110, 7], [-1, 0, 80, 8], [2, 0, 55, 7]]) + put(posy(18, 14, { seed: 'mp' }), -28, -4) + (work ? flour([[15, -6, 5], [23, -8.6, 6], [31.6, -11.4, 4.8], [21.6, -13.6, 3.8]]) + flour([[27, -52, 3], [32, -47.6, 2.2], [23, -55.6, 2]], .65) : '');
  return s;
}
// верх мельницы на экране: шарик на макушке; середина ступицы ровно на 3/4 высоты от низа
const MILL_H = 203.4, HUB = -MILL_H * .75;
/** Крылья: крест из четырёх одинаковых лопастей, середина в (0,-60), размах 120. */
export function millWings() {
  const c = '#b5793f', one = () => {
    const w0 = 7.6, w1 = 12.4, y0 = -17, y1 = -58.6, sail = `M${-w0} ${y0}L${-w1} ${y1}h${w1 * 2}L${w0} ${y0}z`; let s = fill(sail, lg(0, y0, 0, y1, [[0, '#efdcb4'], [.5, '#fff6de'], [1, '#f7e7c2']]), edge('#a9703c', .7)), v = '';
    s += inside(sil(sail), flat(`M${-w1 - 2} ${y1 + 6.4}h${w1 * 2 + 4}v-9h${-w1 * 2 - 4}z`, '#e2683c') + flat(`M${-w1 - 2} ${y1 + 8.8}h${w1 * 2 + 4}v-1.2h${-w1 * 2 - 4}z`, '#e2683c'));
    for (let i = 1; i < 6; i++) { const y = lerp(y0, y1, i / 6), w = lerp(w0, w1, i / 6); v += `M${n2(-w)} ${n2(y)}h${n2(w * 2)}`; } v += `M${-w0 * .52} ${y0}L${-w1 * .52} ${y1}M${w0 * .52} ${y0}L${w1 * .52} ${y1}`; s += pen(v, '#7a4a22', 1.2, .45) + pen(v, tone(c, .24), .7);
    s += `<path d="${sail}" fill="none" stroke="#5a3416" stroke-width="2.3" stroke-linejoin="round"/><path d="${sail}" fill="none" stroke="${tone(c, .16)}" stroke-width="1.3" stroke-linejoin="round"/>`;
    return s + fill(`M-2.3 0L-1.5 -59.6h3L2.3 0z`, lg(-2.3, 0, 2.3, 0, [[0, tone(c, .34)], [.5, c], [1, tone(c, -.34)]]), edge(c, .6));
  };
  let s = ''; for (const r of [0, 90, 180, 270]) s += `<g transform="rotate(${r})">${one()}</g>`;
  s += orb(ell(0, 0, 9, 9), '#a86c38', [0, 0, 9, 9], { hi: .4 }) + `<circle r="6.2" fill="none" stroke="#5a3416" stroke-width=".8" opacity=".7"/>` + [45, 135, 225, 315].map(a => { const [x, y] = pol(a, 6.2); return `<circle cx="${n2(x)}" cy="${n2(y)}" r="1" fill="#f0d080" stroke="#5a3416" stroke-width=".3"/>`; }).join('') + orb(ell(0, 0, 3.6, 3.6), '#e8b04a', [0, 0, 3.6, 3.6]);
  return `<g transform="translate(0 -60)">${s}</g>`;
}
export const millFront = work => ({ svg: ink(mill(0, work), .84, DARK), w: 116, h: MILL_H }), millBack = work => ({ svg: ink(mill(1, work), .84, DARK), w: 116, h: MILL_H });

// ------------------------------------------------------------ навесы на столбах
/** Валик черепицы по ребру крыши. */
function capLine(p, q, c, w = 5.4, lit = 0) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(L / 6); let s = pen(M(p, q), tone(c, -.7), w + 1) + pen(M(p, q), tone(c, .06 + lit), w) + `<g transform="translate(-.7 -1)">${pen(M(p, q), tone(c, .46 + lit), w * .3, .8)}</g>`, v = ''; const nx = -(q[1] - p[1]) / L * w * .5, ny = (q[0] - p[0]) / L * w * .5; for (let i = 1; i < n; i++) { const x = lerp(p[0], q[0], i / n), y = lerp(p[1], q[1], i / n); v += `M${n2(x + nx)} ${n2(y + ny)}L${n2(x - nx)} ${n2(y - ny)}`; } return s + pen(v, tone(c, -.6), .8, .8); }
/** Кирпичная печь: угол (a,b), размеры, высота; fire - топка на левой грани. */
function stove(a, b, da, db, h, { fire = true, z = 5 } = {}) {
  const c = '#cf6f52', up = s => `<g transform="translate(0 ${-z})">${s}</g>`; let s = up(onL(bricks(da, h, { c, lit: .05, seed: 'st' }), b, a - da) + onR(bricks(db, h, { c, lit: -.32, seed: 'su' }), a, b));
  const top = k => poly([P(a + k, b + k, z + h), P(a - da - k, b + k, z + h), P(a - da - k, b - db - k, z + h), P(a + k, b - db - k, z + h)]);
  s += fill(poly([P(a + 1.6, b + 1.6, z + h - 3), P(a - da - 1.6, b + 1.6, z + h - 3), P(a - da - 1.6, b + 1.6, z + h), P(a + 1.6, b + 1.6, z + h)]), ['#d9cdb6', ''], edge('#8a7f6a', .5)) + fill(poly([P(a + 1.6, b + 1.6, z + h - 3), P(a + 1.6, b - db - 1.6, z + h - 3), P(a + 1.6, b - db - 1.6, z + h), P(a + 1.6, b + 1.6, z + h)]), ['#a89a80', ''], edge('#8a7f6a', .5)) + fill(top(1.6), ['#efe5cf', ''], edge('#8a7f6a', .5));
  if (fire) { const x = -da * .5, w = da * .5, d = `M${n2(x - w / 2)} -4V${n2(-h * .42)}Q${n2(x - w / 2)} ${n2(-h * .72)} ${n2(x)} ${n2(-h * .72)}T${n2(x + w / 2)} ${n2(-h * .42)}V-4z`; s += up(onL(`<path d="${d}" fill="none" stroke="#7a3a26" stroke-width="5.4"/><path d="${d}" fill="none" stroke="#e8a184" stroke-width="4"/>` + (fire === 2 ? fill(d, lg(0, -h * .7, 0, -4, [[0, '#3c2a24'], [1, '#6a4a3c']])) + inside(sil(d), pen(`M${n2(x - 7)} -5.4l13 -2M${n2(x - 6)} -7.4l13 2`, '#8a5a38', 3.2) + pen(`M${n2(x - 7)} -5.8l13 -2M${n2(x - 6)} -7.8l13 2`, '#b98a5e', 1.1)) : fill(d, rg(x, -7, h * .5, [[0, '#ffe68a'], [.35, '#ff9a2e'], [.75, '#b8391a'], [1, '#4a1a10']])) + inside(sil(d), flat(`M${n2(x - 6)} -4q-2 -7 2 -11q0 4 3 5q0 -8 4 -12q0 7 3 9q2 -2 2 -5q4 7 0 14z`, '#ffd23c') + flat(`M${n2(x - 3)} -4q-1 -5 2 -7q1 3 3 1q2 3 1 6z`, '#fff6c8') + pen(`M${n2(x - 7)} -5.4l13 -2M${n2(x - 6)} -7.4l13 2`, '#5a2f18', 2.6))), b, a)); }
  return s;
}
/** Чугунок с крышкой, низ в (0,0). */
export function pot(r, { c = '#5a5f6a', lid = true, soup = '#e8873a' } = {}) {
  const p = new Pile('#1c1410'), d = `M${n2(-r)} ${n2(-r * 1.1)}C${n2(-r * 1.16)} ${n2(-r * .3)} ${n2(-r * .7)} ${n2(r * .1)} 0 ${n2(r * .12)}S${n2(r * 1.16)} ${n2(-r * .3)} ${n2(r)} ${n2(-r * 1.1)}z`;
  for (const k of [-1, 1]) p.add(tube([[k * r * .9, -r * .95], [k * r * 1.32, -r * .98], [k * r * 1.26, -r * .6], [k * r * .94, -r * .56]], r * .17, tone(c, -.1), { line: .3 }), .1);
  p.add(obj(orb(d, c, [0, -r * .5, r * 1.05, r * .72], { hi: .55, lo: .5 }) + shine(-r * .5, -r * .62, r * .16, r * .34, .5, 14), sil(d)), 0);
  const e = ell(0, -r * 1.1, r, r * .36); p.add(obj(fill(e, [tone(c, .16), ''], edge(c, .6)) + fill(ell(0, -r * 1.08, r * .84, r * .27), [lid ? tone(c, .3) : soup, ''], edge(c, .5)), sil(e)), 0);
  if (lid) { const l = `M${n2(-r * .86)} ${n2(-r * 1.1)}Q${n2(-r * .6)} ${n2(-r * 1.62)} 0 ${n2(-r * 1.64)}T${n2(r * .86)} ${n2(-r * 1.1)}Q0 ${n2(-r * .74)} ${n2(-r * .86)} ${n2(-r * 1.1)}z`; p.add(obj(orb(l, tone(c, .16), [0, -r * 1.24, r * .86, r * .4], { hi: .6 }) + shine(-r * .36, -r * 1.36, r * .2, r * .07, .6, -16), sil(l)), 0); p.add(sphere(0, -r * 1.7, r * .17, r * .15, '#e8b04a', { line: .3 }), .2); }
  return p.obj();
}
/** Кипящий чугунок без крышки: пузырьки и черпак. */
const boiling = r => { const p = new Pile('#1c1410'); p.add(pot(r, { lid: false, soup: '#f2a552' }), 0); p.over([[-.42, -1.1, .15], [.1, -1.16, .19], [.44, -1.06, .13], [-.12, -1, .13], [.28, -.96, .1], [-.62, -1.02, .09]].map(([x, y, q]) => `<ellipse cx="${n2(x * r)}" cy="${n2(y * r)}" rx="${n2(q * r)}" ry="${n2(q * r * .8)}" fill="#ffcf86" stroke="#c9742a" stroke-width=".35"/><ellipse cx="${n2(x * r - q * r * .3)}" cy="${n2(y * r - q * r * .3)}" rx="${n2(q * r * .3)}" ry="${n2(q * r * .2)}" fill="#fff"/>`).join('')); p.add(tube([[r * .3, -r * 1.05], [r * .85, -r * 1.75], [r * 1.12, -r * 2.05]], r * .16, '#b98450', { line: .4 }), .2); return p.obj(); };
/** Стол: угол (a,b), размеры, высота. */
function table(a, b, da, db, h, { z = 5, c = '#cf9455' } = {}) {
  let s = ''; for (const [x, y] of [[a - da + 4, b - db + 4], [a - 1, b - db + 4], [a - da + 4, b - 1], [a - 1, b - 1]]) s += post(x, y, 3.4, h - 3, { c: '#a9703c', z });
  const [x, y] = P(a, b, z + h - 3.4); return s + `<g transform="translate(${n2(x)} ${n2(y)})">${slab(da, db, 3.4, { c, seed: 'tb' })}</g>`;
}
const spot = (o, a, b, z, q) => { const [x, y] = P(a, b, z); return at(o, x, y, q).s; };
/** Поленница на правой стене: круглые торцы рядами. */
function woodpile(len, h, seed, { r = 3.5, lit = -.12 } = {}) { const g = rnd(seed); let s = ''; const rows = Math.round(h / (r * 1.76)); for (let j = 0; j < rows; j++) for (let x = r + (j % 2 ? r : 0); x < len - r * .6; x += r * 2.04) { const c = vary('#dba566', g, .04, 8), R = r * (.92 + g() * .16), y = -r - j * r * 1.76; s += `<ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(R)}" ry="${n2(R)}" fill="${tone(c, lit)}" stroke="#6a3f20" stroke-width="1.1"/><circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(R * .58)}" fill="none" stroke="${tone(c, -.36 + lit)}" stroke-width=".5"/><circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(R * .2)}" fill="${tone(c, -.42 + lit)}"/>`; } return s; }
const braid = (n, make) => { const p = new Pile('#2c1808'); p.add(tube([[0, 0], [0, n * 3.2 + 2]], 1, '#c9a860', { line: .25 }), 0); for (let i = n - 1; i >= 0; i--) for (const k of [-1, 1]) p.add(at(make(), k * 1.9, 3.4 + i * 3.3 + (k > 0 ? 1.4 : 0)), .3, .2, .6); return p.obj(); };
const garlic = () => F.onion(2.6, { c: '#f3e6e2', neck: 1.6, roots: 0 }), onionB = () => F.onion(2.7, { c: '#d9822e', neck: 1.6, roots: 0 });
const stoneSlab = () => `<g transform="translate(${P(-4, -4).map(n2).join(' ')})">${slab(90, 90, 5, { c: '#c9bca4', kind: 'stone', seed: 'ks' })}</g>`;
const RED = '#dc5a3c';

// ------------------------------------------------------------ летняя кухня
/** Хлеб на доске и нарезанные овощи: кухня за работой. Точки стола (a, b). */
function cooking(put2, T1) {
  const c = '#e6b56c', bd = poly([P(-60, -5, T1 + 1.4), P(-88, -5, T1 + 1.4), P(-88, -19, T1 + 1.4), P(-60, -19, T1 + 1.4)]), low = poly([P(-60, -5, T1 + 1.4), P(-88, -5, T1 + 1.4), P(-88, -5, T1), P(-60, -5, T1)]); let s = flat(low, tone(c, -.3)) + fill(bd, lg(-60, 0, -20, 0, [[0, tone(c, .3)], [1, c]]), edge(c, .5));
  const disk = (a, b, r, col, mid) => { const [x, y] = P(a, b, T1 + 1.6); return `<ellipse cx="${n2(x)}" cy="${n2(y + .7)}" rx="${r}" ry="${n2(r * .62)}" fill="${tone(col, -.4)}"/><ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${r}" ry="${n2(r * .6)}" fill="${col}"/><ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(r * .6)}" ry="${n2(r * .34)}" fill="${mid}"/>`; };
  for (const [a, b] of [[-84, -16], [-80.6, -14.6], [-77.4, -16.4], [-83, -11.6]]) s += disk(a, b, 2.5, '#f5913a', '#ffb562'); for (const [a, b] of [[-73.4, -14.6], [-70, -16], [-71.6, -11.4], [-67.4, -13]]) s += disk(a, b, 2.7, '#7fbf4a', '#d9efab'); for (const [a, b] of [[-79, -8.6], [-74.4, -7.6], [-66, -8.4]]) s += disk(a, b, 2.9, '#e2513a', '#f59a7c');
  const loaf = smooth([[-9, 0], [-9.6, -4.4], [-6, -8], [0, -9], [6, -8], [9.6, -4.4], [9, 0], [0, 1.6]]), o = obj(orb(loaf, '#dc9a4e', [0, -4, 10, 6], { hi: .55, lo: .42, line: .5 }) + inside(sil(loaf), pen('M-6 -7.4l3 5M-1 -9l3 6M4 -8.4l3 5', '#fbe3b4', 1.7) + pen('M-5.4 -7l3 5M-.4 -8.6l3 6M4.6 -8l3 5', '#a8642c', .5, .7)), sil(loaf));
  return s + put2(o, -53, -22, { r: 8 });
}
export function kitchenFront(work = 0) {
  const z = 5, ze = 66, bF = -45, bB = -95, aL = -99, aR = -2, bm = -70, R1 = P(-72, bm, 106), R2 = P(-28, bm, 106), FL = P(aL, bF, ze), FR = P(aR, bF, ze), BR = P(aR, bB, ze); let s = stoneSlab();
  s += `<g transform="translate(0 ${-z})">${onL(bricks(84, 60, { c: '#c9694e', lit: -.18, seed: 'kw' }), -88, -92)}</g>` + post(-6, -88, 5, 60, { z });
  s += stove(-11, -30, 34, 34, 30, { fire: work ? 1 : 2 }) + (work ? spot(boiling(10), -30, -46, z + 30) : spot(pot(10), -30, -46, z + 30)) + spot(pot(5.6, { c: '#c8763c' }), -15, -37, z + 30);
  for (const [a, b] of [[-91, -50], [-4, -50]]) s += post(a, b, 5, 61, { z, c: '#b87a42' });
  s += onL(fill(rect(0, -z - 59, 86, 5), lg(0, -z - 59, 0, -z - 54, [[0, tone('#b87a42', .3)], [1, tone('#b87a42', -.2)]]), edge('#b87a42')), -49.6, -92);
  const hang = (o, x, y = -z - 54) => { const [X, Y] = P(-92 + x, -49, 0); return at(o, X, Y + y).s; };
  const ladle = at(obj(pen('M0 0V11', '#6a5040', 1.8) + pen('M0 0V11', '#d8dce4', 1) + orb(ell(0, 12.6, 3, 2.4), '#c9ced8', [0, 12.6, 3, 2.4], { line: .4 }), silLine('M0 0V11', 1.8) + sil(ell(0, 12.6, 3, 2.4))), 0, 0);
  const pan = obj(pen('M0 0V8', '#4a3428', 2.4) + orb(ell(0, 12.4, 5, 5), '#d88a4a', [0, 12.4, 5, 5], { line: .5, hi: .6 }) + `<circle cx="0" cy="12.4" r="3.6" fill="none" stroke="#8a4a20" stroke-width=".5" opacity=".7"/>`, '');
  s += hang(braid(4, onionB), 18) + hang(braid(4, garlic), 29) + hang(pan, 42) + hang(ladle, 51) + hang(ladle, 57);
  const L = tiles({ r1: R1, r2: R2, e1: FL, e2: FR, rows: 7, c: RED, lit: .06, seed: 'kt' }), Q = tiles({ r1: R2, r2: R2, e1: FR, e2: BR, rows: 7, c: RED, lit: -.3, seed: 'kr' });
  s += Q.s + L.s + capLine(R2, FR, RED) + capLine(R1, FL, RED, 4.6) + capLine(R2, BR, RED, 4.6, -.3) + capLine(R1, R2, RED, 6);
  s += chimney(-36, -64, 12, 98, 137, { c: '#d9785a', seed: 'kc', brick: true });
  // стол с овощами
  s += table(-46, -10, 42, 22, 21);
  const T1 = z + 21, put2 = (o, a, b, q) => spot(o, a, b, T1, q);
  if (work) s += put2(F.cabbage(6.6), -83, -27) + put2(F.tomato(4.2), -70, -27) + cooking(put2, T1);
  else s += put2(F.cabbage(7.4), -80, -23) + put2(F.pumpkin(6.4), -52, -25) + put2(F.tomato(4.2), -66, -22) + put2(F.tomato(4), -60, -16) + put2(F.pepper(9), -56, -11, { r: 62 }) + put2(F.carrot(13), -86, -13, { r: -68 }) + put2(F.carrot(12), -81, -8, { r: -60 }) + put2(F.cucumber(11, {}), -64, -8, { r: -62 });
  // корзина картошки у стола и цветы
  s += spot(basket(17, 11, [F.potato(4, { seed: 1 }), F.potato(4.2, { seed: 2 }), F.potato(3.8, { seed: 3 }), F.potato(4, { seed: 4 })]), -16, -12, z) + put(posy(14, 11, { seed: 'k1' }), 0, -44) + put(posy(13, 10, { seed: 'k2', colors: ['#ffd23c', '#ffffff'] }), 0, -72);
  return { svg: ink(s, .84, DARK), w: 196, h: 190 };
}
/** Плетёная корзина с содержимым. */
export function basket(w, h, items = [], { c = '#cf9a55', handle = false } = {}) {
  const p = new Pile('#2c1808'), d = `M${n2(-w * .5)} ${-h}Q${n2(-w * .5)} ${n2(-h * .2)} ${n2(-w * .36)} 0Q0 ${n2(h * .16)} ${n2(w * .36)} 0Q${n2(w * .5)} ${n2(-h * .2)} ${n2(w * .5)} ${-h}z`, e = ell(0, -h, w * .5, w * .17);
  if (handle) p.add(tube([[-w * .46, -h], [-w * .4, -h - w * .56], [0, -h - w * .8], [w * .4, -h - w * .56], [w * .46, -h]], Math.max(1.4, w * .08), c), 0);
  p.add(obj(fill(e, [tone(c, -.6), ''], edge(c, .5)), sil(e)), 0);
  items.forEach((o, i) => { const n = items.length, u = n === 1 ? 0 : i / (n - 1) * 2 - 1; p.add(at(o, u * w * .3, -h - w * .06 - (1 - u * u) * w * .1), .3, .3, .8); });
  let v = '', q = ''; const rows = Math.max(3, Math.round(h / 2.6)), n = Math.round(w / 2.4); for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const y = -h + h * (j + .5) / rows, k = lerp(.5, .37, (j + .5) / rows), x0 = lerp(-w * k, w * k, i / n), x1 = lerp(-w * k, w * k, (i + 1) / n), yy = y + Math.sin(Math.PI * (i + .5) / n) * h * .13; ((i + j) % 2) ? (v += `M${n2(x0)} ${n2(yy)}Q${n2((x0 + x1) / 2)} ${n2(yy - h / rows * .5)} ${n2(x1)} ${n2(yy)}`) : (q += `M${n2(x0)} ${n2(yy)}Q${n2((x0 + x1) / 2)} ${n2(yy + h / rows * .4)} ${n2(x1)} ${n2(yy)}`); }
  const front = `M${n2(-w * .5)} ${-h}Q0 ${n2(-h + w * .34)} ${n2(w * .5)} ${-h}Q${n2(w * .5)} ${n2(-h * .2)} ${n2(w * .36)} 0Q0 ${n2(h * .16)} ${n2(-w * .36)} 0Q${n2(-w * .5)} ${n2(-h * .2)} ${n2(-w * .5)} ${-h}z`;
  p.add(obj(fill(front, lg(-w * .5, 0, w * .5, 0, [[0, tone(c, .06)], [.3, tone(c, .2)], [.6, tone(c, -.06)], [1, tone(c, -.46)]]), edge(c, .5)) + inside(sil(front), pen(v, tone(c, .5), h / rows * .52, .8) + pen(q, tone(c, -.42), h / rows * .4, .7)), sil(front)), .1);
  p.over(pen(`M${n2(-w * .5)} ${-h}Q0 ${n2(-h + w * .34)} ${n2(w * .5)} ${-h}`, tone(c, -.66), w * .1 + .8) + pen(`M${n2(-w * .5)} ${-h}Q0 ${n2(-h + w * .34)} ${n2(w * .5)} ${-h}`, tone(c, .26), w * .1)); return { s: p.s, m: p.m + silLine(`M${n2(-w * .5)} ${-h}Q0 ${n2(-h + w * .34)} ${n2(w * .5)} ${-h}`, w * .1 + .8) };
}
export function kitchenBack(work = 0) {
  const z = 5, ze = 66, aL = -66, aR = -2, bF = -2, bB = -95, am = -34, R1 = P(am, -70, 104), R2 = P(am, -32, 104), FL = P(aL, bF, ze), FR = P(aR, bF, ze), BR = P(aR, bB, ze); let s = stoneSlab();
  s += spot(barrel(8, 19, { top: '#7cc4e8' }), -80, -16, z) + stove(-24, -26, 28, 34, 32, { fire: false }) + spot(pot(9), -38, -42, z + 32);
  for (const a of [-61, -15]) s += post(a, -7, 5, 61, { z, c: '#b87a42' });
  s += onL(fill(rect(0, -z - 59, 46, 5), lg(0, -z - 59, 0, -z - 54, [[0, tone('#b87a42', .3)], [1, tone('#b87a42', -.2)]]), edge('#b87a42')), -6.6, -62) + onL(planks(41, 17, { c: '#d3a062', w: 5.8, hor: true, seed: 'kb' }) + `<path d="${rect(0, -17, 41, 17)}" fill="none" ${edge('#d3a062')}/>`, -7, -61).replace('matrix(', 'translate(0 -5) matrix(');
  s += `<g transform="translate(0 ${-z})">${onR(bricks(82, 60, { c: '#cf6f52', lit: -.2, seed: 'kd' }) + eaveShade(82, 54, 16, .5) + cornerShade(82, 60, .14) + win(56, -24, 12, 12, { frame: '#f6ead2', lit: -.18, arch: 4, glow: work || MOOD.lamp }), -14, -8)}</g>`;
  if (work) s += `<g transform="translate(0 ${-z})">${onR(blur(pen('M50 -22v-14M62 -22v-14', '#ffb03a', 2.4, .75), 1) + pen('M20 -30h7M24 -38h6M33 -34h5M70 -30h6', '#ffc765', 1.1, .95), -14, -8)}</g>` + `<g transform="translate(0 ${-z})">${onL(blur(flat('M2 0h26v-26h-26z', '#ffab3c', .42), 2), -26, -52)}</g>`;
  s += `<g transform="translate(0 ${-z})">${onR(woodpile(26, 25, 'w1'), -6, -10) + onR(woodpile(34, 19, 'w2'), -6, -56)}</g>`;
  const L = tiles({ r1: R2, r2: R2, e1: FL, e2: FR, rows: 7, c: RED, lit: .06, seed: 'kt' }), Q = tiles({ r1: R2, r2: R1, e1: FR, e2: BR, rows: 7, c: RED, lit: -.24, seed: 'kr' });
  s += Q.s + L.s + capLine(R2, FR, RED) + capLine(R2, FL, RED, 4.6) + capLine(R1, BR, RED, 4.6, -.3) + capLine(R2, R1, RED, 6);
  s += chimney(-2, -36, 12, z, 167, { c: '#d9785a', seed: 'kc', brick: true }) + put(posy(14, 11, { seed: 'k3' }), -46, 0) + put(posy(13, 11, { seed: 'k4', colors: ['#ffd23c', '#ffffff'] }), 2, -92);
  return { svg: ink(s, .84, DARK), w: 196, h: 190 };
}

// ------------------------------------------------------------ соковыжималка
/** Бутылка сока, низ в (0,0). */
export function bottle(h, c, { label = '#fff4dc', cork = '#c9935a', w = h * .4 } = {}) {
  const n = w * .32, d = `M${n2(-w / 2)} ${n2(-h * .04)}V${n2(-h * .5)}C${n2(-w / 2)} ${n2(-h * .68)} ${n2(-n / 2)} ${n2(-h * .66)} ${n2(-n / 2)} ${n2(-h * .8)}V${n2(-h * .92)}H${n2(n / 2)}V${n2(-h * .8)}C${n2(n / 2)} ${n2(-h * .66)} ${n2(w / 2)} ${n2(-h * .68)} ${n2(w / 2)} ${n2(-h * .5)}V${n2(-h * .04)}Q0 ${n2(h * .06)} ${n2(-w / 2)} ${n2(-h * .04)}z`, p = new Pile('#2c1808');
  const ck = rect(-n * .5, -h, n, h * .13, n * .2); p.add(obj(fill(ck, lg(-n, 0, n, 0, [[0, tone(cork, .3)], [1, tone(cork, -.4)]]), edge(cork, .4)), sil(ck)), 0);
  p.add(obj(fill(d, lg(-w / 2, 0, w / 2, 0, [[0, tone(c, .04)], [.24, tone(c, .44)], [.55, c], [1, tone(c, -.48)]]), edge(c, Math.max(.4, h * .014))) + inside(sil(d), flat(rect(-w, -h, w * 2, h * .3), '#eaf7f2', .5)), sil(d)), 0);
  if (label) p.over(inside(sil(d), fill(`M${-w} ${n2(-h * .42)}Q0 ${n2(-h * .36)} ${w} ${n2(-h * .42)}V${n2(-h * .16)}Q0 ${n2(-h * .1)} ${-w} ${n2(-h * .16)}z`, lg(-w / 2, 0, w / 2, 0, [[0, label], [.6, label], [1, tone(label, -.24)]]), edge('#b98a5a', .35)) + `<circle cx="0" cy="${n2(-h * .26)}" r="${n2(w * .2)}" fill="${tone(c, .1)}"/>`));
  p.over(pen(`M${n2(-w * .3)} ${n2(-h * .48)}V${n2(-h * .12)}`, '#ffffff', w * .1, .6)); return p.obj();
}
/** Большой фруктовый пресс, низ в (0,0): поддон, решётчатая корзина с обручами, рама, винт с рукояткой. */
/** down - на сколько опущена плита (0 или 9), juice - течёт ли сок. */
export function press({ down = 0, juice = 1 } = {}) {
  const p = new Pile('#2c1808'), w = '#c08548', leg = x => obj(fill(rect(x - 3, -76, 6, 78, 1), lg(x - 3, 0, x + 3, 0, [[0, tone(w, .34)], [.5, w], [1, tone(w, -.36)]]), edge(w, .6)) + pen(`M${x - .8} -70V-10M${x + 1} -60V-20`, tone(w, -.5), .5, .6), sil(rect(x - 3, -76, 6, 78, 1)));
  p.add(leg(-20), 0).add(leg(20), 0);
  const tub = `M-19 -13Q-19 -2 -15 2Q0 9 15 2Q19 -2 19 -13z`; p.add(obj(fill(tub, lg(-19, 0, 19, 0, [[0, tone(w, 0)], [.28, tone(w, .34)], [.6, w], [1, tone(w, -.5)]]), edge(w, .6)) + inside(sil(tub), pen('M-12 -14V8M-5 -14V9M2 -14V9M9 -14V8M15 -14V4', tone(w, -.5), .7, .7) + pen('M-20 -6Q0 4 20 -6', '#3c3c42', 3.2) + pen('M-20 -6Q0 4 20 -6', '#9aa0aa', 2.1)), sil(tub)), .3);
  p.add(obj(fill(ell(0, -13, 19, 7), [tone(w, .24), ''], edge(w, .6)) + fill(ell(0, -12.6, 16.4, 5.4), lg(-16, 0, 16, 0, juice ? [[0, '#ffc04a'], [1, '#ef8a1e']] : [[0, tone(w, -.1)], [1, tone(w, -.45)]]), edge('#b8651a', .5)), sil(ell(0, -13, 19, 7))), 0);
  // корзина: щели между рейками, внутри мякоть
  const cage = 'M-13 -42V-14Q0 -8.6 13 -14V-42z'; p.add(obj(fill(cage, lg(-13, 0, 13, 0, [[0, '#f08a2a'], [.5, '#e8731c'], [1, '#a8430f']]), edge(w, .5)), sil(cage)), .2);
  let sl = ''; for (let i = 0; i < 9; i++) { const u = -1 + (i + .5) / 9 * 2, x = Math.sin(u * 1.4) / Math.sin(1.4) * 12, ww = 2.7 * Math.cos(u * 1.15), y1 = -14.2 + Math.sqrt(1 - (x / 13.4) ** 2) * 4.2, t = .2 - Math.max(0, u) * .6 - (u < -.7 ? .1 : 0); sl += fill(rect(x - ww / 2, -43.4, ww, y1 + 43.4, .5), [tone('#d9a562', t), ''], edge(w, .45)); } p.over(sl);
  for (const y of [-38, -20]) p.over(pen(`M-13.4 ${y}Q0 ${y + 6} 13.4 ${y}`, '#3c3c42', 3.4) + pen(`M-13.4 ${y}Q0 ${y + 6} 13.4 ${y}`, '#a4aab4', 2.3) + pen(`M-9 ${y + 2}Q-4 ${y + 3.4} -1 ${y + 3.4}`, '#eef2f8', .8, .8));
  p.add(obj(fill(ell(0, -43, 13.2, 4.6), [tone(w, .3), ''], edge(w, .5)), sil(ell(0, -43, 13.2, 4.6))), 0);
  if (down) p.over(fill(ell(0, -43, 12, 4), ['#ffb43c', ''])); else for (const [x, y] of [[-7, -45], [6, -45], [-1, -46.6], [2, -43.4], [-4, -43]]) p.add(at(T.orange(4), x, y), .3, .2, .6);
  const plate = 'M-10.6 -50.6Q0 -47 10.6 -50.6V-47.4Q0 -43.6 -10.6 -47.4z'; p.add(at(obj(fill(plate, [tone(w, -.1), ''], edge(w, .5)) + fill(ell(0, -50.6, 10.6, 3.6), [tone(w, .3), ''], edge(w, .5)), sil(plate) + sil(ell(0, -50.6, 10.6, 3.6))), 0, down ? 5.4 : 0), .3);
  const sc = rect(-3.2, -92 + down, 6.4, 41 - (down ? 3.6 : 0)); p.add(obj(fill(sc, lg(-3.2, 0, 3.2, 0, [[0, '#d7dbe2'], [.4, '#f4f6fa'], [1, '#747a86']]), 'stroke="#3c3c42" stroke-width=".6"') + pen([...Array(down ? 10 : 12)].map((_, i) => `M-3.2 ${-90 + down + i * 3.4}l6.4 2`).join(''), '#5a606c', .9, .8), sil(sc)), .1);
  const beam = rect(-25, -77, 50, 10, 2); p.add(obj(fill(beam, lg(0, -77, 0, -67, [[0, tone(w, .42)], [.4, w], [1, tone(w, -.4)]]), edge(w, .7)) + pen('M-22 -73.6q10 1 18 0M4 -71q9 1 17 0', tone(w, -.5), .6, .7) + [-20, 20].map(x => `<circle cx="${x}" cy="-72" r="1.7" fill="#9aa0aa" stroke="#3c3c42" stroke-width=".5"/>`).join(''), sil(beam)), .4, .6, 2);
  const hy = down ? 7 : 0, tw = down ? -1 : 1; p.add(tube([[-20, -92 + 2 * tw + hy], [20, -92 - 2 * tw + hy]], 4, '#a9703c', { smoothing: false }), .3); p.add(sphere(-20.6, -92 + 2 * tw + hy, 3.2, 3.2, '#e0703a', { line: .5 }), .1).add(sphere(20.6, -92 - 2 * tw + hy, 3.2, 3.2, '#e0703a', { line: .5 }), .1); p.add(sphere(0, -94 + hy, 4.4, 4.2, '#8a5a30', { line: .5 }), .1);
  // носик со струёй сока
  p.add(tube([[-13, -3], [-23, -1]], 5, w), .3); if (juice) p.over(pen('M-23.6 -.6Q-26 1 -26 8', '#d9741a', 3.4) + pen('M-23.6 -.6Q-26 1 -26 8', '#ffb43a', 2.2));
  return p.obj();
}
const ORANGE = '#f28a2e';
function tent(ap, FL, FR, BR, { lit = 0 } = {}) {
  const L = awning({ r1: ap, r2: ap, e1: FL, e2: FR, n: 9, c1: ORANGE, lit: .04, fall: 10 }), R = awning({ r1: ap, r2: ap, e1: FR, e2: BR, n: 7, c1: ORANGE, lit: -.24, fall: 10 }); return R.s + L.s + pen(M(ap, FR), tone(ORANGE, .5), 1.2, .6) + at(sphere(0, -5.4, 6.6, 6.2, '#ff9d2e', { line: .6 }), ap[0], ap[1]).s + at(join(blade(0, -11, 40, 7, 1.8, '#5fa836', { veins: 0 }), blade(0, -11, 150, 6, 1.6, '#6fb83e', { veins: 0 })), ap[0], ap[1]).s;
}
const woodDeck = () => `<g transform="translate(${P(-4, -4).map(n2).join(' ')})">${slab(90, 90, 5, { c: '#cf9a5c', seed: 'js' })}</g>`;
const heap = (n, make, w, d, seed) => { const g = rnd(seed), p = new Pile('#2c1808'), q = [...Array(n)].map(() => [(g() - .5) * 2, (g() - .5) * 2]).filter(([x, y]) => Math.abs(x) + Math.abs(y) < 1.25).sort((a, b) => a[1] + a[0] * 0 - b[1]); q.forEach(([x, y]) => p.add(at(make(), x * w, y * d - (1 - Math.min(1, Math.abs(x) + Math.abs(y) * .6)) * 4), .3, .3, .8)); return p.obj(); };
const fruitCrate = (a, b, z, make, seed, h = 12, n = 22) => { const [x, y] = P(a, b, z); return `<g transform="translate(${n2(x)} ${n2(y)})">${crate(0, 0, 22, 18, h, { fillWith: at(heap(n, make, 14, 6, seed), -2, -10 - h + 1).s })}</g>`; };
export function juicerFront(work = 0) {
  const z = 5, ze = 68, bF = -30, bB = -94, aL = -98, aR = -2, ap = P(-50, -62, 110), FL = P(aL, bF, ze), FR = P(aR, bF, ze), BR = P(aR, bB, ze), w = '#c08548'; let s = woodDeck();
  s += `<g transform="translate(0 ${-z})">${onR(planks(46, 60, { c: '#c9935a', lit: -.34, seed: 'jv' }), -92, -40) + onL(planks(84, 60, { c: '#c9935a', lit: -.18, seed: 'jw' }), -88, -92)}</g>` + post(-6, -88, 5, 62, { z, c: w });
  s += spot(barrel(9.6, 22, {}), -14, -74, z) + fruitCrate(-6, -46, z, () => T.apple(3.6, {}), 'j3', 11);
  // прилавок с бутылками
  s += `<g transform="translate(0 ${-z})">${onL(planks(50, 19, { c: '#d3a062', w: 6.2, seed: 'jc' }) + `<path d="${rect(0, -19, 50, 19)}" fill="none" ${edge('#d3a062')}/>`, -42, -88) + onR(planks(13, 19, { c: '#d3a062', w: 6.2, lit: -.3, seed: 'jd' }) + `<path d="${rect(0, -19, 13, 19)}" fill="none" ${edge('#d3a062')}/>`, -38, -42)}</g>`;
  { const [x, y] = P(-36, -40, z + 19); s += `<g transform="translate(${n2(x)} ${n2(y)})">${slab(54, 17, 2.4, { c: '#e0b070', seed: 'jt' })}</g>`; }
  ['#ff9a2e', '#d8323c', '#8a3f86', '#b6cf3a', '#ffcf3a', '#e8602e'].forEach((c, i) => { s += spot(bottle(18, c), -84 + i * 8.6, -47, z + 21.4); });
  for (const a of [-91, -5]) s += post(a, -35, 5, 63, { z, c: w });
  s += tent(ap, FL, FR, BR);
  s += fruitCrate(-66, -10, z, () => T.orange(3.7, {}), 'j1') + fruitCrate(-40, -4, z, () => T.lemon(3.6, {}), 'j2', 10);
  s += spot(press(work ? { down: 9, juice: 1 } : { down: 0, juice: 0 }), -19, -37, z) + spot(barrel(9, 10, { top: work ? '#ffa02e' : null }), -17, -8, z - 1) + (work ? spot(obj(pen('M-24 -1Q-26.4 1 -26.4 8.6', '#d9741a', 3.2) + pen('M-24 -1Q-26.4 1 -26.4 8.6', '#ffb43a', 2.1) + flat(ell(-26.4, 9, 3.4, 1.2), '#ffe0a0', .95), ''), -19, -37, z) : '') + put(posy(13, 11, { seed: 'j4', colors: ['#ff9a3a', '#ffffff', '#ffd23c'] }), 0, -84);
  return { svg: ink(s, .84, DARK), w: 196, h: 190 };
}
export function juicerBack(work = 0) {
  const z = 5, ze = 68, aL = -67, aR = -2, bF = -2, bB = -95, ap = P(-34, -48, 124), FL = P(aL, bF, ze), FR = P(aR, bF, ze), BR = P(aR, bB, ze), w = '#c08548'; let s = woodDeck();
  s += fruitCrate(-72, -8, z, () => T.orange(3.7, {}), 'j1');
  s += `<g transform="translate(0 ${-z})">${onL(planks(36, 19, { c: '#d3a062', w: 6.2, lit: -.1, seed: 'je' }), -34, -62)}</g>`; ['#ff9a2e', '#d8323c', '#8a3f86', '#b6cf3a'].forEach((c, i) => { s += spot(bottle(18, c), -58 + i * 9, -36, z + 19); });
  for (const a of [-61, -21]) s += post(a, -7, 5, 63, { z, c: w });
  s += `<g transform="translate(0 ${-z})">${onL(planks(37, 22, { c: '#d3a062', w: 5.6, hor: true, seed: 'jf' }) + `<path d="${rect(0, -22, 37, 22)}" fill="none" ${edge('#d3a062')}/>`, -7, -60)}</g>`;
  s += `<g transform="translate(0 ${-z})">${onR(planks(82, 62, { c: '#d09a5c', lit: -.2, w: 7.4, seed: 'jg' }) + fill(rect(0, -48, 82, 4, .5), [tone('#a9703c', -.1), ''], edge('#a9703c')) + fill(rect(0, -14, 82, 4, .5), [tone('#a9703c', -.1), ''], edge('#a9703c')) + eaveShade(82, 56, 18, .5) + cornerShade(82, 62, .12), -20, -8)}</g>`;
  s += tent(ap, FL, FR, BR);
  const drip = (h, r) => obj([[-.5, .2], [-.08, .36], [.36, .24]].map(([u, l]) => { const x = u * r, y = -h + Math.sqrt(1 - u * u) * r * .42; return pen(`M${n2(x)} ${n2(y)}V${n2(y + h * l)}`, '#e88a26', 2.2) + pen(`M${n2(x - .2)} ${n2(y)}V${n2(y + h * l)}`, '#ffbc52', 1.3) + `<circle cx="${n2(x - .2)}" cy="${n2(y + h * l + .3)}" r="1.15" fill="#ffbc52"/>`; }).join(''), '');
  s += spot(barrel(10.4, 25, {}), -9, -80, z) + spot(barrel(10.4, 25, { top: work ? '#ffa02e' : null }), -9, -60, z); if (work) s += spot(drip(25, 10.4), -9, -80, z) + spot(drip(25, 10.4), -9, -60, z);
  const cr = (a, b, zz, h) => { const [x, y] = P(a, b, zz); return `<g transform="translate(${n2(x)} ${n2(y)})">${crate(0, 0, 15, 22, h)}</g>`; };
  s += cr(-3, -24, z, 13) + cr(-4, -25, z + 13, 12) + spot(barrel(8, 17, { top: work ? '#ffa02e' : null }), -9, -14, z - 1) + (work ? spot(drip(17, 8), -9, -14, z - 1) : '') + put(posy(14, 11, { seed: 'j5', colors: ['#ff9a3a', '#ffffff', '#ffd23c'] }), -46, 0);
  return { svg: ink(s, .84, DARK), w: 196, h: 190 };
}
