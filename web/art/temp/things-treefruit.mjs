// Временные картинки: плоды деревьев, грибы, шишки и орехи. Центр в (0,0), размер числом.
import { smooth, ell, rnd } from './lib.mjs';
import { Pile, obj, sil, silLine, at, join, inside, orb, sphere, shine, tone, vary, blade, tube, horn, fill, flat, pen, lg, rg, M, open, n2, pol, lerp } from './things-kit.mjs';
import { cap, mirror } from './things-fruit.mjs';

const body = (d, c, box, o) => obj(orb(d, c, box, o), sil(d));
const TWIG = '#7a5228';
const stemTo = (r, h = .8, c = TWIG) => tube([[0, -r * .7], [r * .08, -r * (.8 + h * .5)], [r * .3, -r * (.8 + h)]], Math.max(.8, r * .16), c, { line: .35 });
const pores = (r, c, n = 26, k = .84, seed = 'po') => { const g = rnd(seed); let s = ''; for (let i = 0; i < n; i++) { const q = pol(i * 137.5, r * k * Math.sqrt((i + .5) / n)); s += `<circle cx="${n2(q[0])}" cy="${n2(q[1])}" r="${n2(r * (.03 + g() * .015))}" fill="${tone(c, -.35)}" opacity=".5"/>`; } return s; };

export function apple(r, { c = '#e0301f', stem = true } = {}) {
  const d = smooth(mirror([[0, -r * .72], [r * .45, -r * .93], [r * .98, -r * .42], [r * .9, r * .36], [r * .42, r * .9], [0, r * .8]])), p = new Pile('#3a0a04');
  if (stem) p.add(stemTo(r), 0);
  p.add(body(d, c, [0, 0, r, r * .95], { hi: .48 }), 0);
  p.over(inside(sil(d), fill(d, rg(r * .5, r * .7, r * 1.1, [[0, '#ffc23a', .5], [1, '#ffc23a', 0]])) + flat(ell(0, -r * .74, r * .34, r * .13), tone(c, -.7), .6)));
  if (stem) p.add(tube([[0, -r * .72], [r * .08, -r * 1.2], [r * .3, -r * 1.5]], Math.max(.8, r * .16), TWIG, { line: .35 }), 0);
  p.over(shine(-r * .44, -r * .36, r * .26, r * .17, .85) + shine(-r * .66, r * .02, r * .07, r * .09, .5));
  return p.obj();
}
export function cherries(r, { c = '#b8142a', leafy = false } = {}) { // пара вишен, центр между ягодами
  const p = new Pile('#30040a'), st = (x, y) => tube([[x, y - r * .7], [x * .55, y - r * 1.9], [r * .15, -r * 3]], Math.max(.7, r * .2), '#7f9a3a', { line: .3 });
  p.add(st(-r * .95, 0), 0); p.add(st(r * .95, r * .35), 0);
  if (leafy) p.add(blade(r * .15, -r * 2.9, 14, r * 2.3, r * .62, '#5fae34', { prof: 'egg', veins: 3, bend: 24 }), .2);
  for (const [x, y] of [[-r * .95, 0], [r * .95, r * .35]]) { p.add(at(sphere(0, 0, r, r * .97, c, { hi: .5, lo: .5, gloss: .85 }), x, y), .3, .4, .8); p.over(flat(ell(x, y - r * .74, r * .26, r * .1), tone(c, -.7), .6)); }
  return p.obj();
}
export function pomegranate(r, { c = '#d8372b', up = false } = {}) { // up: коронка сверху (для значка), иначе висит коронкой вниз
  const p = new Pile('#3a0a04'), d = smooth(mirror([[0, -r * .92], [r * .6, -r * .84], [r * 1.02, -r * .1], [r * .74, r * .68], [r * .24, r * .94], [0, r * .95]])), s = up ? -1 : 1, crown = `M${n2(-r * .24)} ${n2(r * .84 * s)}L${n2(-r * .4)} ${n2(r * 1.4 * s)}L${n2(-r * .14)} ${n2(r * 1.18 * s)}L0 ${n2(r * 1.46 * s)}L${n2(r * .14)} ${n2(r * 1.18 * s)}L${n2(r * .4)} ${n2(r * 1.4 * s)}L${n2(r * .24)} ${n2(r * .84 * s)}z`;
  p.add(obj(fill(crown, [tone(c, -.08), ''], `stroke="${tone(c, -.75)}" stroke-width=".45" stroke-linejoin="round"`), sil(crown)), 0);
  if (!up) p.add(tube([[0, -r * .8], [r * .06, -r * 1.3]], Math.max(.9, r * .2), TWIG, { line: .35 }), 0);
  p.add(body(up ? smooth(mirror([[0, -r * .95], [r * .24, -r * .94], [r * .78, -r * .66], [r * 1.02, r * .1], [r * .62, r * .84], [0, r * .92]])) : d, c, [0, 0, r, r * .94], { hi: .48 }), .2);
  p.over(inside(p.m, fill(ell(0, 0, r * 1.05, r), rg(r * .4, r * .5, r, [[0, '#ffb03a', .4], [1, '#ffb03a', 0]]))) + shine(-r * .42, -r * .36, r * .24, r * .17, .8) + shine(-r * .66, 0, r * .07, r * .1, .45));
  return p.obj();
}
export function pear(h, { c = '#c9d63c', stem = true } = {}) {
  const w = h * .36, p = new Pile('#3a3008'), d = smooth(mirror([[0, -h * .48], [w * .4, -h * .44], [w * .58, -h * .18], [w * .98, h * .16], [w * .8, h * .42], [0, h * .5]]));
  if (stem) p.add(tube([[0, -h * .44], [w * .06, -h * .56], [w * .26, -h * .64]], Math.max(.8, h * .05), TWIG, { line: .35 }), 0);
  p.add(body(d, c, [0, h * .1, w, h * .44], { hi: .5 }), 0);
  const g = rnd('pear'); let s = ''; for (let i = 0; i < 16; i++) { const q = pol(g() * 360, w * .9 * Math.sqrt(g())); s += `<circle cx="${n2(q[0])}" cy="${n2(q[1] * 1.1 + h * .14)}" r="${n2(h * .013)}" fill="#8a7a1c" opacity=".6"/>`; }
  p.over(inside(sil(d), fill(d, rg(w * .8, h * .2, w * 1.4, [[0, '#f08a3a', .55], [1, '#f08a3a', 0]])) + s) + shine(-w * .42, h * .06, w * .2, h * .13, .8, 10) + shine(-w * .2, -h * .26, w * .12, h * .06, .6, 10));
  return p.obj();
}
export function plum(r, { c = '#5a49ae', stem = true } = {}) {
  const p = new Pile('#120a34'), d = ell(0, 0, r * .92, r * 1.08);
  if (stem) p.add(stemTo(r, .7), 0);
  p.add(body(d, c, [0, 0, r * .92, r * 1.08], { hi: .5 }), 0);
  p.over(inside(sil(d), pen(`M${n2(r * .06)} ${n2(-r)}Q${n2(r * .62)} ${n2(-r * .1)} ${n2(r * .12)} ${n2(r)}`, tone(c, -.6), r * .1, .6) + `<ellipse cx="${n2(-r * .2)}" cy="${n2(r * .3)}" rx="${n2(r * .5)}" ry="${n2(r * .5)}" fill="#d9e2ff" opacity=".16"/>`) + shine(-r * .4, -r * .4, r * .2, r * .22, .75));
  return p.obj();
}
export function lemon(r, { c = '#ffdc26' } = {}) { // лежит слегка наискось
  const p = new Pile('#5a4004'), d = smooth([[-r * 1.28, 0], [-r * 1.06, -r * .26], [-r * .62, -r * .78], [0, -r * .94], [r * .62, -r * .78], [r * 1.06, -r * .28], [r * 1.36, 0], [r * 1.06, r * .28], [r * .62, r * .78], [0, r * .94], [-r * .62, r * .78], [-r * 1.06, r * .26]]);
  p.add(body(d, c, [0, 0, r * 1.2, r * .94], { hi: .55, lo: .42 }), 0);
  p.over(inside(sil(d), pores(r * 1.05, c, 26, .9)) + shine(-r * .42, -r * .42, r * .32, r * .15, .85, -14) + shine(-r * .82, -r * .1, r * .1, r * .07, .55));
  return p.obj();
}
export const lime = (r, { c = '#9bd634' } = {}) => lemon(r, { c });
export function round(r, c, { green = true, blush, gloss = .8, stem = 0 } = {}) { // апельсин, грейпфрут
  const p = new Pile('#4a1c04');
  if (stem) p.add(stemTo(r, stem), 0);
  p.add(sphere(0, 0, r, r * .97, c, { gloss: 0, hi: .5, lo: .46 }), 0);
  p.over(inside(p.m, (blush ? fill(ell(0, 0, r, r), rg(r * .45, r * .4, r * 1.1, [[0, blush, .6], [1, blush, 0]])) : '') + pores(r, c)) + shine(-r * .42, -r * .42, r * .26, r * .17, gloss) + shine(-r * .66, -r * .02, r * .07, r * .09, .45));
  if (green) p.add(cap(r * .1, -r * .74, r * .34, { n: 5, stem: .5, sw: .3, w: .3, c: '#5c9a34' }), .25, 0, r * .05);
  return p.obj();
}
export const orange = (r, o = {}) => round(r, '#ff9218', o);
export const grapefruit = (r, o = {}) => round(r, '#ffa04e', { blush: '#f0605a', ...o });
/** Половинка цитруса: кожура, белый ободок, дольки. */
export function half(r, rind, flesh, { sq = .92, n = 9, pith = '#fff6dc' } = {}) {
  const p = new Pile('#4a1c04');
  p.add(obj(orb(ell(0, 0, r, r), rind, [0, 0, r, r], { hi: .3, lo: .4 }), sil(ell(0, 0, r, r))), 0);
  p.over(flat(ell(0, 0, r * .89, r * .89), pith));
  for (let i = 0; i < n; i++) {
    const a = i * 360 / n + 6, w = 360 / n * .43, d = smooth([pol(a, r * .12), pol(a - w * .8, r * .5), pol(a - w, r * .74), pol(a, r * .82), pol(a + w, r * .74), pol(a + w * .8, r * .5)], true, 7);
    p.over(fill(d, lg(...pol(a, r * .1), ...pol(a, r * .84), [[0, tone(flesh, .42)], [1, tone(flesh, -.1)]]), `stroke="${tone(flesh, -.4)}" stroke-width=".25"`) + pen(M(pol(a - w * .3, r * .4), pol(a - w * .4, r * .66)) + M(pol(a + w * .3, r * .46), pol(a + w * .3, r * .68)), '#fff', r * .035, .6));
  }
  p.over(shine(-r * .36, -r * .42, r * .22, r * .1, .5));
  return at(p.obj(), 0, 0, { k: sq, kx: 1 });
}
export function gooseberry(r, { c = '#c9df62' } = {}) {
  const p = new Pile('#2c3a0c'), d = ell(0, 0, r, r * 1.02);
  p.add(obj(flat(`M${n2(-r * .1)} ${n2(r * .9)}L${n2(-r * .22)} ${n2(r * 1.42)}L0 ${n2(r * 1.3)}L${n2(r * .2)} ${n2(r * 1.44)}L${n2(r * .1)} ${n2(r * .9)}z`, '#8a6a34'), sil(`M${n2(-r * .1)} ${n2(r * .9)}L${n2(-r * .22)} ${n2(r * 1.42)}L0 ${n2(r * 1.3)}L${n2(r * .2)} ${n2(r * 1.44)}L${n2(r * .1)} ${n2(r * .9)}z`)), 0);
  p.add(body(d, c, [0, 0, r, r], { hi: .6, lo: .4, rim: .3 }), 0);
  let s = ''; for (const u of [-.8, -.42, 0, .42, .8]) s += `M0 ${n2(-r)}Q${n2(u * r * 1.5)} 0 0 ${n2(r)}`;
  p.over(inside(sil(d), pen(s, '#f4fbd0', Math.max(.35, r * .06), .85) + `<ellipse cx="${n2(r * .3)}" cy="${n2(r * .4)}" rx="${n2(r * .4)}" ry="${n2(r * .3)}" fill="#f6ffc8" opacity=".5"/>`) + shine(-r * .4, -r * .42, r * .24, r * .16, .9));
  return p.obj();
}
export function apricot(r, { c = '#ffad3c', stem = true } = {}) {
  const p = new Pile('#4a1c04'), d = ell(0, 0, r, r * .98);
  if (stem) p.add(stemTo(r, .5), 0);
  p.add(body(d, c, [0, 0, r, r], { hi: .5, lo: .4 }), 0);
  p.over(inside(sil(d), fill(d, rg(r * .55, r * .25, r * 1.05, [[0, '#f0502c', .62], [1, '#f0502c', 0]])) + pen(`M${n2(r * .04)} ${n2(-r)}Q${n2(-r * .5)} ${n2(-r * .1)} ${n2(r * .02)} ${n2(r)}`, tone(c, -.6), r * .1, .55)) + shine(-r * .5, -r * .4, r * .18, r * .2, .7));
  return p.obj();
}
export function hazelnut(r, { c = '#c88a48', cup = true } = {}) {
  const p = new Pile('#2c1606'), d = smooth(mirror([[0, r * 1.08], [r * .52, r * .82], [r * .98, r * .1], [r * .8, -r * .6], [0, -r * .8]]));
  p.add(body(d, c, [0, 0, r, r], { hi: .45 }), 0);
  p.over(inside(sil(d), pen(`M${n2(-r * .5)} ${n2(-r * .5)}Q${n2(-r * .6)} ${n2(r * .3)} 0 ${n2(r)}M${n2(r * .45)} ${n2(-r * .5)}Q${n2(r * .6)} ${n2(r * .3)} 0 ${n2(r)}M0 ${n2(-r * .5)}V${n2(r)}`, tone(c, -.5), r * .06, .45)) + shine(-r * .4, r * .1, r * .16, r * .26, .6, 12));
  if (cup) for (const [a, l, li] of [[196, .92, 0], [-16, .92, -.12], [228, .8, .1], [-48, .8, -.05], [262, .56, .1], [-82, .56, 0]]) p.add(blade(0, -r * .84, a, r * l, r * .28, tone('#8cc24a', li), { prof: 'egg', teeth: .3, tn: 4, veins: 0, mid: .3, line: .32, bend: 0 }), .25, 0, r * .07);
  return p.obj();
}
export const nuts = r => { const p = new Pile('#2c1606'); p.add(at(hazelnut(r), -r * .9, r * .2, { r: 24 }), 0); p.add(at(hazelnut(r), r * .9, r * .2, { r: -24 }), .3); p.add(at(hazelnut(r), 0, r * .7), .35, 0, r * .14); return p.obj(); };
export function acorn(h, { c = '#c98a3c', cupC = '#8a5c34' } = {}) { // висит шляпкой вверх
  const w = h * .3, p = new Pile('#2c1606'), d = smooth(mirror([[0, h * .52], [w * .2, h * .46], [w * .86, h * .24], [w * .96, -h * .12], [0, -h * .2]])), cu = smooth(mirror([[0, -h * .46], [w * .7, -h * .38], [w * 1.2, -h * .12], [w * 1.06, h * .02], [0, h * .06]]));
  p.add(tube([[0, -h * .4], [w * .1, -h * .54], [w * .5, -h * .64]], Math.max(.8, h * .07), cupC, { line: .35 }), 0);
  p.add(body(d, c, [0, h * .12, w, h * .4], { hi: .5 }), 0);
  p.over(shine(-w * .42, h * .14, w * .18, h * .14, .75, 6));
  p.add(body(cu, cupC, [0, -h * .16, w * 1.2, h * .26], { hi: .3, lo: .4 }), .35, 0, h * .04);
  let s = ''; for (let j = 0; j < 4; j++) for (let i = -3; i <= 3; i++) s += `M${n2((i + (j % 2) * .5) * w * .36 - w * .14)} ${n2(-h * .36 + j * h * .11)}q${n2(w * .14)} ${n2(h * .07)} ${n2(w * .3)} 0`;
  p.over(inside(sil(cu), pen(s, tone(cupC, -.6), Math.max(.3, h * .02), .7)));
  return p.obj();
}
export function passion(r, { c = '#4d2c68', stem = true } = {}) {
  const p = new Pile('#14062a');
  if (stem) p.add(stemTo(r, .6, '#7f9a3a'), 0);
  p.add(sphere(0, 0, r, r * 1.02, c, { hi: .5, lo: .45, gloss: .75 }), 0);
  p.over(inside(p.m, pores(r, tone(c, .5), 14)));
  p.add(cap(0, -r * .8, r * .46, { n: 5, a0: 54, stem: 0, c: '#8cb84a', w: .32 }), .25, 0, r * .06);
  return p.obj();
}
export function olive(r, { c = '#5f7a2c', leafy = false } = {}) {
  const p = new Pile('#14180a'), d = ell(0, 0, r * .8, r * 1.1);
  p.add(tube([[0, -r * .9], [r * .1, -r * 1.5]], Math.max(.7, r * .2), '#8a8a4a', { line: .3 }), 0);
  p.add(body(d, c, [0, 0, r * .8, r * 1.1], { hi: .5 }), 0);
  p.over(shine(-r * .32, -r * .36, r * .18, r * .28, .75, 8));
  return p.obj();
}
export function avocado(h, { c = '#44702c' } = {}) {
  const w = h * .33, p = new Pile('#0c1a08'), g = rnd('avo'), d = smooth(mirror([[0, -h * .5], [w * .46, -h * .44], [w * .66, -h * .16], [w * 1.02, h * .16], [w * .78, h * .43], [0, h * .5]]));
  p.add(tube([[0, -h * .46], [w * .06, -h * .58], [w * .24, -h * .64]], Math.max(.8, h * .06), '#8a7a3a', { line: .35 }), 0);
  p.add(body(d, c, [0, h * .08, w, h * .46], { hi: .42 }), 0);
  let s = ''; for (let i = 0; i < 26; i++) { const q = pol(g() * 360, w * .94 * Math.sqrt(g())); s += `<ellipse cx="${n2(q[0])}" cy="${n2(q[1] * 1.3 + h * .08)}" rx="${n2(h * .016)}" ry="${n2(h * .012)}" fill="${tone(c, i % 3 ? .45 : -.5)}" opacity=".7"/>`; }
  p.over(inside(sil(d), s) + shine(-w * .42, h * .08, w * .18, h * .13, .55, 10) + shine(-w * .2, -h * .24, w * .11, h * .06, .45, 10));
  return p.obj();
}
export function banana(l, { c = '#ffd52a', bend = 1 } = {}) { // один банан: хвостик в (0,0), дуга вниз и вбок
  const w = l * .13, s = bend, d = smooth([[-w * .32 * s, 0], [w * .42 * s, -w * .1], [l * .3 * s, l * .24], [l * .44 * s, l * .56], [l * .36 * s, l * .86], [l * .24 * s, l * .93], [l * .2 * s, l * .84], [l * .2 * s, l * .58], [l * .08 * s, l * .3]]), p = new Pile('#4a3004');
  p.add(obj(fill(d, lg(-w * s, l * .4, l * .5 * s, l * .4, s > 0 ? [[0, tone(c, -.3)], [.45, c], [1, tone(c, .45)]] : [[0, tone(c, -.42)], [.55, c], [1, tone(c, .3)]]), `stroke="${tone(c, -.75)}" stroke-width=".5" stroke-linejoin="round"`) + inside(sil(d), pen(`M0 0Q${n2(l * .28 * s)} ${n2(l * .34)} ${n2(l * .3 * s)} ${n2(l * .9)}`, tone(c, -.45), l * .035, .5) + flat(ell(l * .28 * s, l * .92, w * .7, w * .5), '#5a3a1c', .9) + flat(ell(w * .1 * s, -w * .1, w * .6, w * .5), '#a8b83a', .9)), sil(d)), 0);
  return p.obj();
}
/** Гроздь бананов, верх в (0,0). */
export function bananas(l, { n = 5 } = {}) {
  const p = new Pile('#4a3004');
  p.add(tube([[0, l * .1], [0, -l * .16]], l * .16, '#a8a03a'), 0);
  const A = n === 5 ? [[-1, 26], [1, -26], [-1, 6], [1, -6], [1, 16]] : [[-1, 14], [1, -14], [1, 8]];
  for (const [s, r] of A) p.add(at(banana(l, { bend: s }), s * l * .02, 0, { r }), .32, 0, l * .03);
  p.add(sphere(0, l * .02, l * .11, l * .07, '#a8a03a', { gloss: 0 }), .2);
  return p.obj();
}
export function cone(h, { c = '#a8703a' } = {}) { // шишка висит, верх в (0,0)
  const p = new Pile('#2c1606'), w = h * .27;
  p.add(tube([[0, -h * .1], [0, h * .1]], Math.max(.8, h * .08), '#6d4a28'), 0);
  const rows = 10, W = t => w * (t < .3 ? .66 + .34 * Math.sin(t / .3 * Math.PI / 2) : Math.cos((t - .3) / .7 * Math.PI / 2 * .9) ** .85); // к низу сужается
  const core = smooth([[-w * .5, h * .06], [-W(.3) * .92, h * .3], [-W(.6) * .92, h * .6], [0, h * .96], [W(.6) * .92, h * .6], [W(.3) * .92, h * .3], [w * .5, h * .06]]); p.add(obj(flat(core, tone(c, -.62)), sil(core)), 0);
  for (let j = rows - 1; j >= 0; j--) {
    const t = j / (rows - 1), k = W(t), m = Math.max(1, Math.round(k / w * 3.4) + (j % 2)), q = .74 + .26 * k / w;
    for (let i = 0; i < m; i++) { const u = m === 1 ? 0 : (i - (m - 1) / 2) / ((m - 1) / 2), d = smooth([[-w * .32 * q, -h * .06], [w * .32 * q, -h * .06], [w * .34 * q, h * .025], [0, h * .085], [-w * .34 * q, h * .025]], true, 7); p.add(at(obj(fill(d, lg(-w * .2, -h * .05, w * .1, h * .08, [[0, tone(c, -.5 - Math.max(0, u) * .12)], [.55, tone(c, .02 - u * .16)], [1, tone(c, .5 - u * .2)]]), `stroke="${tone(c, -.74)}" stroke-width="${n2(Math.max(.32, h * .012))}"`), sil(d)), Math.sin(u * 1.25) / Math.sin(1.25) * k * .74, h * (.07 + t * .8), { r: -u * 20 }), .24, 0, h * .012); }
  }
  return p.obj();
}
export function mushroom(h, { c = '#dc9c4c', w = h * .42, lean = 0 } = {}) { // опёнок, низ ножки в (0,0)
  const p = new Pile('#3a1c08'), y = -h * .74;
  p.add(horn([[0, 0], [lean * h * .12, y * .5], [lean * h * .2, y]], h * .2, h * .15, '#f1dfb8'), 0);
  p.add(at(obj(fill(ell(0, 0, h * .15, h * .055), ['#e2c48e', ''], 'stroke="#8a6434" stroke-width=".35"'), sil(ell(0, 0, h * .15, h * .055))), lean * h * .15, y * .74), .15, 0, .3);
  const d = smooth([[-w, h * .06], [-w * .82, -h * .13], [-w * .3, -h * .26], [w * .3, -h * .26], [w * .82, -h * .13], [w, h * .06], [w * .5, h * .11], [-w * .5, h * .11]]), o = new Pile('#3a1c08'), g = rnd('mu' + h);
  o.add(obj(orb(d, c, [0, -h * .06, w, h * .2], { hi: .45, lo: .45 }), sil(d)), 0);
  let s = ''; for (let i = 0; i < 9; i++) { const q = pol(g() * 180, w * .7 * Math.sqrt(g())); s += `<ellipse cx="${n2(q[0])}" cy="${n2(q[1] * .3 - h * .06)}" rx="${n2(w * .07)}" ry="${n2(h * .016)}" fill="${tone(c, -.5)}" opacity=".7"/>`; }
  o.over(inside(sil(d), s + fill(ell(0, h * .1, w * 1.02, h * .06), ['#c98a48', ''], 'opacity=".55"') + fill(ell(0, -h * .2, w * .5, h * .12), rg(0, -h * .2, w * .5, [[0, '#8a4a1c', .5], [1, '#8a4a1c', 0]]))) + shine(-w * .4, -h * .13, w * .2, h * .045, .6, -18));
  p.add(at(o.obj(), lean * h * .2, y), .3, 0, h * .04);
  return p.obj();
}
/** Веточка облепихи: ягоды плотно вокруг прутика длиной l. */
export function seaberries(l, { c = '#ff9c1c', r = l * .13, n = 9, seed = 1 } = {}) {
  const p = new Pile('#4a1c04'), g = rnd('sb' + seed);
  p.add(tube([[0, -l * .5], [l * .03, 0], [0, l * .5]], Math.max(.8, l * .06), '#8a6a4a', { line: .3 }), 0);
  const L = []; for (let i = 0; i < 900 && L.length < n; i++) { const y = (g() - .5) * l * .94, w = l * .2 * Math.sqrt(Math.max(.05, 1 - (y / l * 2) ** 2)) + r * .3, x = (g() - .5) * 2 * w; if (L.every(q => (q[0] - x) ** 2 + (q[1] - y) ** 2 > (r * 1.45) ** 2)) L.push([x, y]); }
  L.sort((q, w) => q[1] - w[1]).forEach(([x, y]) => p.add(sphere(x, y, r, r * 1.08, vary(c, g, .03, 7), { hi: .5, lo: .45, line: .34, gloss: .8 }), .3, .2, .6));
  return p.obj();
}
