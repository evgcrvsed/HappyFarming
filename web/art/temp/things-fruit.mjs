// Временные картинки: плоды, овощи и головки цветов. Одни и те же рисунки идут на грядки, на деревья и в значки.
// Каждая функция возвращает кусочек { s, m } с центром в (0,0). Размер задаётся числом, толщина линий от него не зависит.
import { smooth, ell, rnd } from './lib.mjs';
import { Pile, obj, sil, silLine, at, join, inside, orb, sphere, shine, tone, vary, blade, tube, horn, fill, flat, pen, lg, rg, M, open, n2, pol, lerp, PROF } from './things-kit.mjs';

export const mirror = pts => [...pts, ...pts.slice().reverse().filter(p => Math.abs(p[0]) > .001).map(([x, y]) => [-x, y])];
const body = (d, c, box, o) => obj(orb(d, c, box, o), sil(d));
const GREEN = '#5fa82c';
/** Незрелый урожай: пока RAW.c задан, все плоды рисуются этим цветом. */
export const RAW = { c: null };
const raw = c => RAW.c || c;

/** Чашелистики звёздочкой и черешок: томат, клубника, перец. */
export function cap(x, y, r, { n = 6, c = GREEN, w = .24, sq = .55, a0 = 20, stem = .55, sw = .2, lean = .12, bend = 20, line = .4 } = {}) {
  const p = new Pile('#3a1408');
  for (let i = 0; i < n; i++) { let a = a0 + 360 / n * i; if (a > 270) a -= 360; p.add(blade(0, 0, a, r, r * w, c, { veins: 0, mid: r > 5 ? .4 : 0, line, bend, prof: 'lance', lit: a > 60 && a < 200 ? .1 : -.05 }), .3, 0, r * .14); }
  const star = at(p.obj(), x, y, { k: sq, kx: 1 });
  if (!stem) return star;
  return join(star, tube([[x, y], [x + r * lean * .4, y - r * stem * .55], [x + r * lean * 1.6, y - r * stem]], Math.max(.9, r * sw), c, { line }));
}

// ------------------------------------------------------------ овощи с грядки
export function tomato(r, { c = '#e2331d', leafy = true } = {}) {
  c = raw(c);
  const d = smooth(mirror([[0, -r * .8], [r * .48, -r * .9], [r * .97, -r * .38], [r * .94, r * .32], [r * .5, r * .82], [0, r * .9]]));
  const p = new Pile('#3a0d08').add(body(d, c, [0, 0, r, r * .9], { hi: .42 }), 0);
  p.over(inside(sil(d), pen(M([0, -r * .8]) + `Q${n2(r * .5)} ${n2(-r * .5)} ${n2(r * .58)} ${n2(r * .1)}M0 ${n2(-r * .8)}Q${n2(-r * .45)} ${n2(-r * .55)} ${n2(-r * .55)} ${n2(-r * .1)}`, tone(c, -.5), r * .1, .28)));
  p.over(shine(-r * .42, -r * .34, r * .3, r * .17, .8) + shine(-r * .62, r * .02, r * .09, r * .07, .55));
  if (leafy) p.add(cap(0, -r * .7, r * .62, { n: 6 }), .3, 0, r * .1);
  return p.obj();
}
export function pepper(h, { c = '#fbb813' } = {}) { // h - высота без черешка, центр посередине
  c = raw(c);
  const w = h * .42, d = smooth(mirror([[0, -h * .4], [w * .5, -h * .5], [w * 1.02, -h * .3], [w * .98, h * .06], [w * .72, h * .4], [w * .36, h * .5], [0, h * .42]]));
  const p = new Pile('#4a2006').add(body(d, c, [0, 0, w, h * .5], { hi: .45, lo: .55 }), 0);
  p.over(inside(sil(d), pen(`M${n2(-w * .28)} ${n2(-h * .46)}Q${n2(-w * .62)} 0 ${n2(-w * .22)} ${n2(h * .46)}M${n2(w * .3)} ${n2(-h * .46)}Q${n2(w * .66)} 0 ${n2(w * .24)} ${n2(h * .46)}`, tone(c, -.62), h * .045, .5) +
    pen(`M${n2(w * .12)} ${n2(-h * .36)}Q${n2(w * .3)} 0 ${n2(w * .06)} ${n2(h * .32)}`, tone(c, .6), h * .06, .5)));
  p.over(shine(-w * .6, -h * .18, w * .13, h * .16, .85, 6) + shine(-w * .02, -h * .22, w * .1, h * .1, .6, 6));
  p.add(cap(0, -h * .43, h * .24, { n: 6, stem: .9, sw: .42, c: '#4f9a2a', w: .34, sq: .5 }), .3, 0, h * .03);
  return p.obj();
}
export function eggplant(h, { c = '#5b2a86' } = {}) {
  c = raw(c);
  const w = h * .3, d = smooth([[-w * .42, -h * .4], [w * .42, -h * .42], [w * .72, -h * .1], [w * 1.02, h * .2], [w * .62, h * .47], [-w * .1, h * .5], [-w * .8, h * .38], [-w * .98, h * .08], [-w * .66, -h * .18]]);
  const p = new Pile('#14062a').add(body(d, c, [0, h * .06, w, h * .46], { hi: .5, lo: .5 }), 0);
  p.over(shine(-w * .46, h * .08, w * .2, h * .16, .62, 12) + shine(-w * .24, -h * .16, w * .12, h * .07, .5, 12));
  p.add(cap(0, -h * .38, h * .26, { n: 5, a0: 54, stem: .75, sw: .3, c: '#58993a', w: .3, sq: .75, bend: 10 }), .3, 0, h * .03);
  return p.obj();
}
export function chili(h, { c = '#e5241a', bend = 1 } = {}) { // висит вниз, верх в -h/2
  c = raw(c);
  const w = h * .15, b = bend * h * .16, d = smooth([[-w, -h * .4], [0, -h * .46], [w, -h * .4], [w * 1.05, -h * .1], [w * .72 + b * .2, h * .2], [b + w * .05, h * .5], [-w * .3 + b * .1, h * .22], [-w * .95, -h * .08]]);
  const p = new Pile('#3a0d08').add(body(d, c, [0, 0, w * 1.6, h * .5], { hi: .42 }), 0);
  p.over(shine(-w * .42, -h * .14, w * .24, h * .15, .75, 4));
  p.add(cap(0, -h * .4, h * .15, { n: 5, a0: 54, stem: 1.3, sw: .38, w: .42, sq: .6, bend: 10 }), .25, 0, h * .02);
  return p.obj();
}
export function cucumber(l, { c = '#4c9a2e', seed = 1 } = {}) { // висит вертикально, центр посередине
  c = raw(c);
  const w = l * .15, r = rnd('cu' + seed), d = smooth([[-w * .7, -l * .44], [0, -l * .5], [w * .7, -l * .44], [w, -l * .2], [w * 1.05, l * .15], [w * .8, l * .42], [0, l * .5], [-w * .8, l * .42], [-w * .98, l * .15], [-w * .96, -l * .2]]);
  const p = new Pile().add(body(d, c, [0, 0, w * 1.05, l * .5], { hi: .3, lo: .55 }), 0);
  let st = '', bumps = '';
  for (const u of [-.62, -.2, .25, .66]) st += `M${n2(u * w * .6)} ${n2(l * .46)}Q${n2(u * w * 1.2)} ${n2(l * .2)} ${n2(u * w * 1.05)} ${n2(-l * .05)}`;
  p.over(inside(sil(d), pen(st, tone(c, .55), w * .16, .55)));
  for (let i = 0; i < 13; i++) { const y = lerp(-l * .4, l * .4, i / 12), x = (r() - .5) * w * 1.5; bumps += `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(w * .12)}" fill="${tone(c, .5)}"/><circle cx="${n2(x + w * .07)}" cy="${n2(y + w * .1)}" r="${n2(w * .09)}" fill="${tone(c, -.6)}" opacity=".6"/>`; }
  p.over(bumps + shine(-w * .42, -l * .16, w * .16, l * .13, .6, 3));
  p.add(tube([[0, -l * .48], [w * .1, -l * .56], [w * .5, -l * .62]], Math.max(.8, w * .34), GREEN), .2, 0, .5);
  return p.obj();
}
export function zucchini(l, { c = '#2f7a34', w = l * .14 } = {}) { // лежит: цветочный конец слева, черешок справа
  c = raw(c);
  const d = smooth([[-l * .5, 0], [-l * .45, -w * .8], [-l * .2, -w * 1.02], [l * .2, -w * .84], [l * .4, -w * .56], [l * .44, 0], [l * .4, w * .56], [l * .2, w * .84], [-l * .2, w * 1.05], [-l * .45, w * .8]]);
  const p = new Pile().add(body(d, c, [0, 0, l * .5, w * 1.15], { hi: .26, lo: .55 }), 0);
  let dots = '';
  const r = rnd('zu');
  for (const u of [-.6, -.15, .35, .75]) for (let i = 0; i < 12; i++) { const t = (i + r() * .5) / 12; dots += `<ellipse cx="${n2(lerp(-l * .45, l * .4, t))}" cy="${n2(u * w * (1 - .35 * t))}" rx="${n2(l * .021)}" ry="${n2(w * .07)}" fill="${tone(c, .62)}" opacity=".75"/>`; }
  p.over(inside(sil(d), dots) + shine(-l * .16, -w * .5, l * .15, w * .13, .55, 2));
  p.add(horn([[l * .4, 0], [l * .5, -w * .1], [l * .58, -w * .5]], w * 1.05, w * .8, '#8fbf4a'), .25, 0, .6);
  return p.obj();
}
export function pumpkin(r, { c = '#f0801c', stem = true, leafy = false } = {}) {
  c = raw(c);
  const p = new Pile('#4a1a04');
  const h = r * .8;
  for (const [i, w, k] of [[-.62, .4, .84], [.62, .4, .84], [-.34, .42, .95], [.36, .42, .95], [0, .42, 1]]) {
    const x = i * r, d = smooth(mirror([[0, -h * k * .93], [r * w * .62, -h * k * .86], [r * w, -h * k * .1], [r * w * .72, h * k * .74], [0, h * k]]).map(([a, b]) => [a + x, b]));
    p.add(body(d, i > .3 ? tone(c, -.12) : c, [x, 0, r * w * 1.15, h * k], { hi: .36, lo: .55, line: .45 }), .3, i ? -Math.sign(i) * r * .03 : r * .04, r * .03);
  }
  p.over(shine(-r * .42, -h * .4, r * .1, h * .22, .55, 14) + shine(-r * .08, -h * .46, r * .1, h * .18, .6, 6));
  p.over(`<ellipse cx="0" cy="${n2(-h * .86)}" rx="${n2(r * .3)}" ry="${n2(r * .1)}" fill="${tone(c, -.75)}" opacity=".6"/>`);
  if (stem) p.add(horn([[0, -h * .8], [r * .02, -h * 1.1], [r * .2, -h * 1.34]], r * .26, r * .2, '#7da03a'), .25, 0, .6);
  return p.obj();
}
export function melon(r, { c = '#f3bd35' } = {}) {
  c = raw(c);
  const rx = r * 1.1, ry = r * .86, d = ell(0, 0, rx, ry), g = rnd('melon');
  const p = new Pile('#4a2c04').add(body(d, c, [0, 0, rx, ry], { hi: .45, lo: .5 }), 0);
  let net = '';
  for (const u of [-.95, -.68, -.36, 0, .36, .68, .95]) { const q = []; for (let i = 0; i <= 10; i++) { const f = -90 + 18 * i; q.push([Math.cos(f * Math.PI / 180) * u * rx + (g() - .5) * r * .09, Math.sin(f * Math.PI / 180) * ry]); } net += open(q); }
  for (let j = -3; j <= 3; j++) for (let i = -4; i < 4; i++) { const y = j * ry * .26 + (g() - .5) * r * .14, w = Math.sqrt(Math.max(0, 1 - (y / ry) ** 2)) * rx, x = i / 4 * w; net += M([x, y], [x + w / 4, y + (g() - .5) * r * .24]); }
  p.over(inside(sil(d), pen(net, '#fff0b8', Math.max(.4, r * .045), .8)));
  p.over(shine(-rx * .4, -ry * .46, rx * .22, ry * .15, .7));
  p.add(horn([[rx * .3, -ry * .88], [rx * .4, -ry * 1.12], [rx * .62, -ry * 1.24]], r * .16, r * .12, '#7da03a'), .2, 0, .5);
  return p.obj();
}
export function watermelon(r, { c = '#86c440' } = {}) {
  c = raw(c);
  const rx = r * 1.04, ry = r * .92, d = ell(0, 0, rx, ry), g = rnd('wm3'), dk = '#1f6a2d';
  const p = new Pile('#0f2408').add(body(d, c, [0, 0, rx, ry], { hi: .4, lo: .5 }), 0);
  let st = '';
  for (const u of [-1, -.62, -.2, .25, .66, 1]) {
    const L = [], R = [];
    for (let i = 0; i <= 12; i++) { const f = (-90 + 15 * i) * Math.PI / 180, w = .105 + (i % 2 ? .045 : -.03) + (g() - .5) * .05, x = Math.cos(f); L.push([x * (u - w) * rx, Math.sin(f) * ry]); R.push([x * (u + w) * rx, Math.sin(f) * ry]); }
    st += M(...L, ...R.reverse()) + 'z';
  }
  p.over(inside(sil(d), flat(st, dk, .92) + fill(d, rg(-r * .3, -r * .4, r * 1.6, [[0, '#fff', .28], [.35, '#fff', 0], [.6, '#0a2a14', 0], [1, '#0a2a14', .55]]))));
  p.over(shine(-rx * .4, -ry * .48, rx * .24, ry * .14, .75) + shine(-rx * .68, -ry * .1, rx * .07, ry * .08, .5));
  p.add(tube([[0, -ry * .95], [r * .08, -ry * 1.18], [r * .3, -ry * 1.24], [r * .34, -ry * 1.08]], Math.max(.8, r * .1), '#7da03a'), .2, 0, .5);
  return p.obj();
}
export function cabbage(r, { c = '#a6d45c' } = {}) {
  c = raw(c);
  const p = new Pile('#1c3a10'), v = '#eefad0';
  p.add(sphere(0, 0, r, r * .92, c, { gloss: 0, hi: .5, lo: .45 }), 0);
  // обёрнутые листья кочана
  const lay = (pts, veins, lit) => {
    const d = smooth(pts.map(([x, y]) => [x * r, y * r])), cc = tone(c, lit);
    p.add(obj(fill(d, lg(-r * .7, -r, r * .8, r, [[0, tone(cc, .5)], [.5, cc], [1, tone(cc, -.36)]]), `stroke="${tone(c, -.75)}" stroke-width=".45"`) + inside(sil(d), pen(veins.map(q => open(q.map(([x, y]) => [x * r, y * r]))).join(''), v, Math.max(.4, r * .05), .75)), sil(d)), .28, r * -.02, r * .06);
  };
  lay([[-.98, -.1], [-.72, -.72], [-.1, -.94], [.2, -.7], [-.02, -.1], [-.2, .6], [-.62, .7]], [[[-.5, .66], [-.62, 0], [-.42, -.8]], [[-.6, .1], [-.82, -.24]], [[-.57, -.2], [-.24, -.56]], [[-.56, .3], [-.32, .02]]], .06);
  lay([[1, 0], [.84, -.62], [.3, -.95], [-.12, -.72], [.04, -.12], [.3, .7], [.72, .62]], [[[.5, .7], [.52, 0], [.3, -.82]], [[.52, .1], [.8, -.2]], [[.5, -.2], [.16, -.5]]], -.05);
  lay([[-.56, .52], [-.62, -.04], [-.3, -.5], [.14, -.62], [.52, -.36], [.66, .12], [.52, .62], [0, .92]], [[[0, .9], [.04, .2], [.06, -.5]], [[.02, .4], [-.36, .04]], [[.03, .1], [-.2, -.26]], [[.02, .46], [.42, .12]], [[.04, .1], [.32, -.2]]], .12);
  p.over(shine(-r * .28, -r * .3, r * .16, r * .09, .4));
  return p.obj();
}
export function broccoli(r, { c = '#3e8f33', stalk = true } = {}) { // шапка с центром в (0,0), ножка вниз
  c = raw(c);
  const p = new Pile('#0f2a10'), g = rnd('broc');
  if (stalk) {
    const sc = '#a8d070';
    for (const [x, a] of [[-r * .62, -28], [r * .62, 28], [0, 0]]) p.add(horn([[x * .35, r * 1.25], [x * .5, r * .7], [x, r * .1]], r * .46, r * .36, sc), .25);
  }
  const bumps = [];
  for (const [t, n] of [[1, 15], [.74, 12], [.45, 8], [.12, 3]]) for (let i = 0; i < n; i++) { const a = (i + (n % 2) * .5) / n * 360 + g() * 8, q = pol(a, 1); bumps.push([q[0] * r * t * .84, -r * .12 + q[1] * r * t * .56 - (1 - t) * r * .2, r * (.24 + g() * .07), t]); }
  for (const [x, y, q] of bumps) {
    const lit = -x / r * .16 - y / r * .4 + .04, cc = tone(c, lit), d = ell(x, y, q, q * .92);
    let s = orb(d, cc, [x, y, q, q], { hi: .4, lo: .55, line: .36 });
    for (let i = 0; i < 9; i++) { const o = pol(g() * 360, q * .72 * Math.sqrt(g()), x, y); s += `<circle cx="${n2(o[0])}" cy="${n2(o[1])}" r="${n2(q * .13)}" fill="${tone(cc, i % 3 ? .42 : -.5)}" opacity=".7"/>`; }
    p.add(obj(s, sil(d)), .3, .3, r * .07);
  }
  return p.obj();
}
export function onion(r, { c = '#dc952f', neck = true, roots = true } = {}) {
  c = raw(c);
  const top = neck ? 1.3 : 1.02, d = smooth(mirror([[0, -r * top], [r * .17, -r * (top - .22)], [r * .72, -r * .62], [r * 1.03, 0], [r * .74, r * .6], [0, r * .84]]));
  const p = new Pile('#3a1606');
  if (roots) for (const a of [-116, -98, -82, -64]) p.add(tube([pol(a, r * .74), pol(a, r * .95), pol(a - 6, r * 1.12)], Math.max(.5, r * .06), '#e6cf9a', { line: .3 }), 0);
  p.add(body(d, c, [0, 0, r, r * .92], { hi: .5, lo: .5 }), .2);
  let v = '';
  for (const u of [-.86, -.55, -.22, .14, .5, .84]) v += `M${n2(u * r * .1)} ${n2(-r * (top - .06))}C${n2(u * r * .4)} ${n2(-r * .62)} ${n2(u * r * 1.18)} ${n2(-r * .3)} ${n2(u * r * .98)} ${n2(r * .16)}S${n2(u * r * .4)} ${n2(r * .72)} ${n2(u * r * .16)} ${n2(r * .84)}`;
  p.over(inside(sil(d), pen(v, tone(c, -.55), Math.max(.35, r * .035), .5) + pen(v, tone(c, .6), Math.max(.3, r * .03), .35).replace('<path', `<path transform="translate(${n2(-r * .05)} 0)"`)));
  p.over(shine(-r * .46, -r * .22, r * .15, r * .24, .72, 16) + shine(-r * .66, r * .14, r * .06, r * .1, .5, 0));
  return p.obj();
}
export function radish(r, { c = '#e5325c', tailLen = .8 } = {}) {
  c = raw(c);
  const d = smooth(mirror([[0, -r * .86], [r * .62, -r * .78], [r * 1, -r * .08], [r * .7, r * .66], [r * .16, r * 1.02], [0, r * 1.06]]));
  const p = new Pile('#3a0a14');
  if (tailLen) p.add(horn([[0, r * .9], [r * .1, r * (1 + tailLen * .5)], [-r * .06, r * (1 + tailLen)]], r * .3, r * .05, '#f7dfe0'), 0);
  p.add(body(d, c, [0, 0, r, r], { hi: .42, lo: .42 }), 0);
  p.over(fill(d, lg(0, r * .25, 0, r * 1.05, [[0, '#fff4f2', 0], [.55, '#fff4f2', .65], [1, '#fff4f2', .95]])));
  p.over(shine(-r * .42, -r * .32, r * .25, r * .17, .85) + shine(-r * .66, r * .02, r * .07, r * .08, .5));
  return p.obj();
}
export function beet(r, { c = '#8d1d43', tailLen = .8 } = {}) {
  c = raw(c);
  const d = smooth(mirror([[0, -r * .84], [r * .62, -r * .8], [r * 1.02, -r * .1], [r * .72, r * .62], [r * .18, r * 1], [0, r * 1.05]]));
  const p = new Pile('#24040f');
  if (tailLen) p.add(horn([[0, r * .9], [r * .14, r * (1 + tailLen * .5)], [-r * .08, r * (1 + tailLen)]], r * .32, r * .05, c), 0);
  p.add(body(d, c, [0, 0, r, r], { hi: .42, lo: .42 }), 0);
  p.over(inside(sil(d), pen(`M${n2(-r * .8)} ${n2(-r * .42)}Q0 ${n2(-r * .2)} ${n2(r * .8)} ${n2(-r * .42)}M${n2(-r * .5)} ${n2(r * .62)}Q0 ${n2(r * .8)} ${n2(r * .4)} ${n2(r * .7)}`, tone(c, -.6), Math.max(.35, r * .05), .55)));
  p.over(shine(-r * .42, -r * .34, r * .25, r * .16, .7) + shine(-r * .66, 0, r * .07, r * .08, .4));
  return p.obj();
}
export function carrot(h, { c = '#f5821b', w = h * .2 } = {}) { // верх в (0,0), кончик вниз
  c = raw(c);
  const d = smooth([[-w * .5, -h * .03], [w * .5, -h * .03], [w * 1.02, h * .1], [w * .8, h * .4], [w * .38, h * .76], [0, h], [-w * .38, h * .76], [-w * .8, h * .4], [-w * 1.02, h * .1]]);
  const p = new Pile('#4a1804').add(body(d, c, [0, h * .36, w * 1.05, h * .6], { hi: .42, lo: .5 }), 0);
  let v = '';
  for (const [t, s, l] of [[.12, -1, .7], [.2, 1, .8], [.33, -1, .75], [.44, 1, .6], [.55, -1, .6], [.68, 1, .5], [.8, -1, .5]]) { const q = w * (1 - t * .75); v += `M${n2(s * q)} ${n2(h * t)}Q${n2(s * q * .5)} ${n2(h * t + w * .16)} ${n2(s * q * (1 - l))} ${n2(h * t + w * .06)}`; }
  p.over(inside(sil(d), pen(v, tone(c, -.55), Math.max(.4, w * .09), .7)) + shine(-w * .46, h * .2, w * .14, h * .12, .7, 6));
  return p.obj();
}
export function potato(r, { c = '#cf9450', seed = 1 } = {}) {
  c = raw(c);
  const g = rnd('pot' + seed), pts = [];
  for (let i = 0; i < 9; i++) { const q = pol(i * 40, r * (.92 + g() * .16)); pts.push([q[0] * 1.18, q[1] * .86]); }
  const d = smooth(pts), p = new Pile('#3a1c08').add(body(d, c, [0, 0, r * 1.16, r * .86], { hi: .4, lo: .45 }), 0);
  let s = '';
  for (const [x, y, a] of [[-.62, .1, 60], [.1, -.42, -20], [.66, -.18, -70], [.34, .34, 15], [-.2, .5, 35]]) s += `<g transform="translate(${n2(x * r)} ${n2(y * r)}) rotate(${a + seed * 25})">` + flat(ell(0, 0, r * .11, r * .05), tone(c, -.7), .7) + pen(`M${n2(-r * .12)} ${n2(-r * .06)}q${n2(r * .12)} ${n2(-r * .07)} ${n2(r * .24)} 0`, tone(c, .5), Math.max(.3, r * .04), .7) + '</g>';
  for (let i = 0; i < 14; i++) { const q = pol(g() * 360, r * .85 * Math.sqrt(g())); s += `<circle cx="${n2(q[0] * 1.1)}" cy="${n2(q[1] * .8)}" r="${n2(r * .035)}" fill="${tone(c, -.5)}" opacity=".55"/>`; }
  p.over(inside(sil(d), s) + shine(-r * .46, -r * .36, r * .26, r * .13, .5));
  return p.obj();
}

// ------------------------------------------------------------ ягоды
export function strawberry(r, { c = '#e32b26', leafy = true } = {}) {
  c = raw(c);
  const d = smooth(mirror([[0, -r * .74], [r * .52, -r * .84], [r * .94, -r * .42], [r * .74, r * .3], [r * .28, r * .92], [0, r * 1.06]]));
  const p = new Pile('#3a0808').add(body(d, c, [0, 0, r * .96, r], { hi: .42, lo: .5 }), 0);
  let s = '';
  for (const [y, xs] of [[-.42, [-.6, -.2, .22, .62]], [-.12, [-.68, -.38, .02, .42, .7]], [.2, [-.52, -.18, .22, .54]], [.5, [-.32, .02, .34]], [.78, [-.1, .14]]])
    for (const x of xs) s += `<ellipse cx="${n2(x * r + r * .02)}" cy="${n2(y * r + r * .035)}" rx="${n2(r * .062)}" ry="${n2(r * .085)}" fill="${tone(c, -.7)}" opacity=".6"/><ellipse cx="${n2(x * r)}" cy="${n2(y * r)}" rx="${n2(r * .05)}" ry="${n2(r * .078)}" fill="#ffe07a"/>`;
  p.over(inside(sil(d), s) + shine(-r * .5, -r * .3, r * .2, r * .13, .7));
  if (leafy) p.add(cap(0, -r * .66, r * .72, { n: 7, a0: 12, w: .22, sq: .58, stem: .6 }), .3, 0, r * .08);
  return p.obj();
}
function drupes(r, c, rows, k = .27) { // малина и ежевика: ягода из шариков
  const p = new Pile('#200410');
  for (const [y, xs, z] of rows) for (const x of xs) p.add(sphere(x * r, y * r, r * k * z, r * k * z * .96, tone(c, -x * .12 - y * .06), { hi: .5, lo: .5, line: Math.min(.4, r * .06), gloss: .75 }), .28, 0, r * .04);
  return p;
}
export function raspberry(r, { c = '#d93a5f', leafy = true } = {}) {
  c = raw(c);
  const p = drupes(r, c, [[-.62, [-.5, -.17, .17, .5], 1], [.86, [0], .95], [.6, [-.24, .24], 1], [.3, [-.46, 0, .46], 1.06], [-.02, [-.64, -.22, .22, .64], 1.06], [-.34, [-.72, -.42, 0, .42, .72], 1.02]]);
  if (leafy) p.add(cap(0, -r * .74, r * .7, { n: 6, w: .2, sq: .5, stem: .6 }), .3, 0, r * .08);
  return p.obj();
}
export function blackberry(r, { c = '#4a2763', leafy = true } = {}) {
  c = raw(c);
  const p = drupes(r, c, [[-.6, [-.5, -.17, .17, .5], 1.04], [.7, [-.2, .2], 1.02], [.44, [-.5, 0, .5], 1.1], [.1, [-.7, -.26, .26, .7], 1.12], [-.26, [-.72, -.4, 0, .4, .72], 1.08]], .29);
  if (leafy) p.add(cap(0, -r * .72, r * .7, { n: 6, w: .2, sq: .5, stem: .6 }), .3, 0, r * .08);
  return p.obj();
}
export function blueberry(r, { c = '#5270c8' } = {}) {
  c = raw(c);
  const p = new Pile('#0c1230').add(sphere(0, 0, r, r * .95, c, { hi: .5, lo: .5, gloss: .5 }), 0);
  let star = [];
  for (let i = 0; i < 10; i++) { const q = pol(i * 36 + 18, r * (i % 2 ? .2 : .42)); star.push([q[0] + r * .16, q[1] * .62 - r * .42]); }
  p.over(flat(M(...star) + 'z', tone(c, -.75), .85) + `<ellipse cx="${n2(r * .16)}" cy="${n2(-r * .41)}" rx="${n2(r * .12)}" ry="${n2(r * .07)}" fill="${tone(c, -.45)}"/>`);
  p.over(`<ellipse cx="${n2(-r * .1)}" cy="${n2(r * .3)}" rx="${n2(r * .6)}" ry="${n2(r * .36)}" fill="#dfe8ff" opacity=".18"/>`);
  return p.obj();
}
export function grapes(r, { c = '#6a3fa8', rows = [4, 5, 4, 3, 2, 1], stem = true, seed = 1 } = {}) { // r - радиус ягоды, верх грозди в (0,0)
  c = raw(c);
  const p = new Pile('#160a2c'), g = rnd('gr' + seed);
  if (stem) p.add(tube([[0, r * .4], [r * .2, -r * .9], [r * .5, -r * 1.7]], Math.max(.8, r * .34), '#8a6a34'), 0);
  rows.forEach((n, j) => { const xs = [...Array(n)].map((_, i) => i - (n - 1) / 2).sort((a, b) => Math.abs(b) - Math.abs(a)); for (const x of xs) p.add(sphere(x * r * 1.36 + (g() - .5) * r * .3, r * (.9 + j * 1.32) + (g() - .5) * r * .24, r, r, vary(tone(c, -x * .05 - j * .02), g, .02, 5), { hi: .5, lo: .5, line: .4, gloss: .7 }), .3, r * .08, r * .16); });
  return p.obj();
}

// ------------------------------------------------------------ стручки, початки, колосья, побеги
export function corn(h, { c = '#fbc526', husk = 1, silk = true } = {}) { // стоит, низ в (0,0)
  c = raw(c);
  const w = h * .2, p = new Pile('#4a2a04'), hc = '#9ccb48';
  if (husk) { p.add(blade(-w * .2, -h * .04, 122, h * .72, w * .72, tone(hc, -.12), { bend: -12, prof: 'lance', veins: 0, mid: .5 }), 0); p.add(blade(w * .2, -h * .04, 58, h * .72, w * .72, tone(hc, -.2), { bend: -12, prof: 'lance', veins: 0, mid: .5 }), 0); }
  const d = smooth(mirror([[0, -h], [w * .5, -h * .93], [w * .92, -h * .68], [w, -h * .4], [w * .8, -h * .08], [0, 0]]));
  let k = '';
  const N = Math.max(8, Math.round(h / 2.6)), nx = 5;
  for (let j = 0; j < N; j++) for (let i = 0; i < nx; i++) {
    const y = -h * (.03 + .95 * (j + .5) / N), a = (i - (nx - 1) / 2 + (j % 2 ? .25 : -.25)) / nx * 2, W = w * (1.05 - Math.max(0, (-y / h - .62)) * 1.5), x = Math.sin(a * 1.35) * W, q = Math.cos(a * 1.35);
    k += `<ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(W * .235 * (.4 + .6 * q))}" ry="${n2(h / N * .56)}" fill="${tone(c, .16 * q - a * .16)}" stroke="${tone(c, -.6)}" stroke-width=".28"/><ellipse cx="${n2(x - W * .05)}" cy="${n2(y - h / N * .16)}" rx="${n2(W * .1 * q)}" ry="${n2(h / N * .17)}" fill="#fff" opacity=".6"/>`;
  }
  p.add(obj(`<path d="${d}" fill="${tone(c, -.45)}" stroke="${tone(c, -.78)}" stroke-width=".5"/>` + inside(sil(d), k + fill(d, lg(-w, 0, w, 0, [[0, '#fff8c0', .25], [.4, '#fff8c0', 0], [.7, '#7a3a00', 0], [1, '#7a3a00', .4]]))), sil(d)), .3);
  if (husk) { p.add(blade(-w * .1, 0, 103, h * .62, w * .78, hc, { bend: -18, prof: 'lance', veins: 0, mid: .5, lit: .06 }), .3); p.add(blade(w * .1, 0, 74, h * .54, w * .74, hc, { bend: -16, prof: 'lance', veins: 0, mid: .5, lit: -.06 }), .3); }
  if (silk) { let s = ''; for (const a of [60, 78, 95, 112, 128]) s += open([[0, -h * .97], pol(a, h * .1, 0, -h * .98), pol(a + (a < 90 ? -26 : 26), h * .17, 0, -h * .98)]); p.add(obj(pen(s, '#8a4a1c', 1.1) + pen(s, '#d08a3c', .6), silLine(s, 1.1)), 0); }
  return p.obj();
}
export function peapod(l, { c = '#6cbf35', isOpen = true, n = 5, pea = '#8fdc4a' } = {}) { // висит, верх в (0,0)
  c = raw(c);
  const w = l * .15, p = new Pile(), d = smooth([[0, 0], [w * .85, l * .16], [w * 1.08, l * .5], [w * .6, l * .84], [-w * .1, l], [-w * .95, l * .82], [-w * 1.15, l * .48], [-w * .8, l * .14]]);
  p.add(body(d, c, [0, l * .5, w * 1.1, l * .5], { hi: .34, lo: .5 }), 0);
  if (isOpen) {
    const q = smooth([[0, l * .08], [w * .62, l * .24], [w * .7, l * .52], [w * .3, l * .82], [-w * .1, l * .92], [-w * .5, l * .78], [-w * .68, l * .48], [-w * .5, l * .2]]);
    p.over(flat(q, tone(c, -.55)) + pen(q, tone(c, .55), .4, .8));
    for (let i = 0; i < n; i++) { const t = (i + .5) / n, e = 1 - Math.abs(t - .5) * .7; p.over(sphere(w * .02 - w * .06 * Math.sin(t * 3), l * lerp(.14, .88, t), l * .37 / n * (1 + e * .5), l * .37 / n * (1 + e * .5), pea, { hi: .5, lo: .45, line: .35 }).s); }
  } else {
    for (let i = 0; i < n; i++) { const t = (i + .5) / n; p.over(`<ellipse cx="${n2(-w * .05)}" cy="${n2(l * lerp(.16, .86, t))}" rx="${n2(w * .56)}" ry="${n2(l * .36 / n * 1.25)}" fill="${tone(c, .32)}" opacity=".75"/>` + shine(-w * .2, l * lerp(.16, .86, t) - l * .02, w * .16, l * .022, .55)); }
    p.over(pen(`M${n2(w * .3)} ${n2(l * .06)}Q${n2(w * 1)} ${n2(l * .5)} ${n2(w * .1)} ${n2(l * .94)}`, tone(c, -.6), .4, .6));
  }
  p.add(cap(0, l * .02, l * .13, { n: 4, a0: 200, sq: .8, stem: .9, sw: .3, w: .3 }), .2, 0, .4);
  return p.obj();
}
export function beanpod(l, { c = '#f4dcae', sp = '#b3253c', bend = 1, w = l * .1 } = {}) { // висит, верх в (0,0)
  c = raw(c);
  const b = bend * l * .1, g = rnd('bean' + l), d = smooth([[0, 0], [w * .9, l * .12], [w * .8 + b * .7, l * .4], [w * .85 + b * .8, l * .7], [b * .3, l], [-w * .8 + b * .55, l * .72], [-w * .95 + b * .6, l * .42], [-w * .9, l * .13]]);
  const p = new Pile('#2c1008').add(body(d, c, [b * .3, l * .5, w * 1.5, l * .5], { hi: .35, lo: .42 }), 0);
  let s = '';
  for (let i = 0; i < 26; i++) { const t = (i + .3 + g() * .4) / 26, x = b * Math.sin(t * Math.PI) * .72 + ((i * .37) % 1 - .5) * w * 1.6; s += `<ellipse cx="${n2(x)}" cy="${n2(t * l)}" rx="${n2(w * (.14 + g() * .16))}" ry="${n2(l * (.02 + g() * .022))}" fill="${sp}" opacity=".9" transform="rotate(${n2((g() - .5) * 40)} ${n2(x)} ${n2(t * l)})"/>`; }
  p.over(inside(sil(d), s) + shine(b * .3 - w * .4, l * .34, w * .16, l * .13, .5, -2));
  p.add(cap(0, l * .01, l * .1, { n: 4, a0: 200, sq: .8, stem: 1, sw: .34, w: .34 }), .2, 0, .4);
  return p.obj();
}
export function asparagus(h, { c = '#6fb03a', w = h * .09 } = {}) { // стоит, низ в (0,0)
  c = raw(c);
  const p = new Pile(), d = smooth([[-w, 0], [-w * 1.02, -h * .4], [-w * 1.12, -h * .72], [-w * .72, -h * .9], [0, -h], [w * .72, -h * .9], [w * 1.12, -h * .72], [w * 1.02, -h * .4], [w, 0], [0, w * .3]]);
  p.add(obj(fill(d, lg(-w, 0, w, 0, [[0, tone(c, .2)], [.3, tone(c, .38)], [.6, c], [1, tone(c, -.45)]]), `stroke="${tone(c, -.8)}" stroke-width=".45"`), sil(d)), 0);
  const scale = (x, y, q, v) => blade(x, y, 90 + x / w * 10, q * 1.9, q * .62, tone(mixV(c, v), .05), { prof: 'egg', veins: 0, mid: 0, line: .35, grad: .8 });
  p.over(inside(p.m, [[-w * .3, -h * .16, w, .15], [w * .4, -h * .3, w, .2], [-w * .35, -h * .44, w * 1.05, .3], [w * .4, -h * .56, w * 1.05, .4]].map(q => scale(...q).s).join('')));
  for (const q of [[-w * .7, -h * .66, w * 1, .55], [w * .7, -h * .68, w * 1, .6], [0, -h * .7, w * 1.1, .6], [-w * .5, -h * .78, w * .9, .8], [w * .5, -h * .79, w * .9, .8], [0, -h * .84, w * .85, .95]]) p.add(scale(...q), .25, 0, .4);
  return p.obj();
}
const mixV = (c, v) => { const A = [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)], B = [146, 100, 172]; return '#' + A.map((a, i) => Math.round(lerp(a, B[i], v * .85)).toString(16).padStart(2, '0')).join(''); };
/** Колос пшеницы: растёт вдоль дуги из точки (0,0) вверх. */
export function wheatEar(h, { c = '#eab13a', awn = 1, lean = 0, n = 6 } = {}) {
  const p = new Pile('#4a2a08'), g = Math.PI / 180;
  let aw = '';
  const pt = t => [Math.sin(lean * t * g) * h * t, -Math.cos(lean * t * g) * h * t];
  if (awn) { for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const q = pt(i / n), a = 90 - lean * (i / n) - s * 17; aw += M(q, pol(a, h * .72, ...q)); } p.add(obj(pen(aw, tone(c, -.5), .75) + pen(aw, tone(c, .3), .4), silLine(aw, .7)), 0); }
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const q = pt(i / n * .84), a = 90 - lean * (i / n) - s * 27; p.add(blade(q[0], q[1], a, h * .36, h * .085, tone(c, s < 0 ? .12 : -.1), { prof: 'egg', veins: 0, mid: 0, line: .4, grad: .7, bend: 0 }), .3, 0, .5); }
  const q = pt(.84); p.add(blade(q[0], q[1], 90 - lean, h * .34, h * .085, tone(c, .15), { prof: 'egg', veins: 0, mid: 0, line: .4 }), .3, 0, .5);
  return p.obj();
}

// ------------------------------------------------------------ головки цветов. sq - наклон к зрителю (1 = анфас)
export function daisy(r, { sq = .9, c = '#ffffff', centre = '#fbc02a', n = 13, shade = '#c3cfe6' } = {}) {
  const p = new Pile('#3b4a6a');
  for (const [k, a0, lit] of [[1, 0, 0], [.9, .5, 1]]) for (let i = 0; i < n; i++) {
    const a = (i + a0) * 360 / n, d = smooth([[0, 0], [r * .45, -r * .15], [r * .86, -r * .17], [r, 0], [r * .86, r * .17], [r * .45, r * .15]]);
    p.add(at(obj(fill(d, lg(r * .2, 0, r, 0, [[0, shade], [.45, c], [1, '#fff']]), `stroke="#7f8db0" stroke-width=".3"`) + pen(M([r * .4, 0], [r * .85, 0]), shade, r * .03, .8), sil(d)), 0, 0, { r: a, k }), .16, 0, r * .05);
  }
  p.add(sphere(0, 0, r * .33, r * .33, centre, { hi: .5, lo: .55, gloss: .45 }), .3, 0, r * .06);
  let s = ''; for (let i = 0; i < 12; i++) { const q = pol(i * 137.5, r * .27 * Math.sqrt(i / 12)); s += `<circle cx="${n2(q[0])}" cy="${n2(q[1])}" r="${n2(r * .035)}" fill="#c2731a" opacity=".75"/>`; }
  p.over(s);
  return at(p.obj(), 0, 0, { k: sq, kx: 1 });
}
function rays(p, r, n, c, { w = .16, r0 = .25, a0 = 0, tip = 1, lit = 0, sh = .25 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = (i + a0) * 360 / n, up = Math.sin((a + 40) * Math.PI / 180) * -.1;
    const d = tip ? smooth([[r * r0, 0], [r * .55, -r * w], [r * .86, -r * w * .62], [r, 0], [r * .86, r * w * .62], [r * .55, r * w]], true, 5) : smooth([[r * r0, 0], [r * .6, -r * w], [r * .92, -r * w * .9], [r, 0], [r * .92, r * w * .9], [r * .6, r * w]]);
    const cc = tone(c, lit - up);
    p.add(at(obj(fill(d, lg(r * r0, 0, r, 0, [[0, tone(cc, -.45)], [.5, cc], [1, tone(cc, .32)]]), `stroke="${tone(c, -.72)}" stroke-width=".36"`) + pen(M([r * (r0 + .15), 0], [r * .82, 0]), tone(cc, -.4), r * .025, .55), sil(d)), 0, 0, { r: a }), sh, 0, r * .04);
  }
}
export function sunflower(r, { sq = .94, c = '#fdbb1a' } = {}) {
  const p = new Pile('#4a2204');
  rays(p, r, 17, tone(c, -.18), { a0: .5, w: .13 }); rays(p, r * .93, 17, c, { w: .14 });
  p.add(sphere(0, 0, r * .5, r * .5, '#6b3a16', { hi: .3, lo: .5, gloss: 0 }), .4, 0, r * .05);
  let s = `<circle r="${n2(r * .3)}" fill="#4a2410" opacity=".75"/>`;
  for (let i = 4; i < 86; i++) { const q = pol(i * 137.5, r * .475 * Math.sqrt(i / 86)); s += `<circle cx="${n2(q[0])}" cy="${n2(q[1])}" r="${n2(r * .026)}" fill="${i > 48 ? '#e09a34' : '#a8652a'}" opacity=".9"/>`; }
  p.over(s + shine(-r * .18, -r * .24, r * .14, r * .08, .25));
  return at(p.obj(), 0, 0, { k: sq, kx: 1 });
}
export function gerbera(r, { sq = .84, c = '#f77a1e' } = {}) {
  const p = new Pile('#5a1c04');
  rays(p, r, 15, tone(c, -.12), { a0: .5, w: .135, tip: 0 }); rays(p, r * .86, 15, tone(c, .06), { w: .13, tip: 0 }); rays(p, r * .52, 12, tone(c, .28), { w: .11, tip: 0, a0: .3 });
  p.add(sphere(0, 0, r * .22, r * .22, '#7a3414', { hi: .4, gloss: .3 }), .35, 0, r * .05);
  let s = ''; for (let i = 0; i < 14; i++) { const q = pol(i * 360 / 14, r * .2); s += `<circle cx="${n2(q[0])}" cy="${n2(q[1])}" r="${n2(r * .035)}" fill="#ffd86a"/>`; }
  p.over(s);
  return at(p.obj(), 0, 0, { k: sq, kx: 1 });
}
export function rose(r, { c = '#d8202a', sq = .92 } = {}) {
  const p = new Pile('#3a0408');
  const petal = (a, R, w, lit, k = 1) => { // лепесток: широкая чашечка с отогнутым краем
    const d = smooth([[-w * R * .5, 0], [-w * R, -R * .5], [-w * R * .72, -R * .95], [0, -R * 1.06], [w * R * .72, -R * .95], [w * R, -R * .5], [w * R * .5, 0]]), cc = tone(c, lit);
    const rim = `M${n2(-w * R * .93)} ${n2(-R * .6)}Q${n2(-w * R * .6)} ${n2(-R * .98)} 0 ${n2(-R * .98)}T${n2(w * R * .93)} ${n2(-R * .6)}`;
    p.add(at(obj(fill(d, lg(0, 0, 0, -R, [[0, tone(cc, -.6)], [.55, cc], [1, tone(cc, .22)]]), `stroke="${tone(c, -.8)}" stroke-width=".4"`) + pen(rim, tone(cc, .5), R * .09, .7), sil(d)), 0, 0, { r: a, k }), .32, 0, r * .06);
  };
  for (const a of [36, 108, 180, 252, 324]) petal(a, r, .62, a > 90 && a < 200 ? -.16 : .02);
  for (const a of [0, 72, 144, 216, 288]) petal(a, r * .78, .62, a > 90 && a < 200 ? -.1 : .06);
  for (const a of [40, 130, 220, 310]) petal(a, r * .55, .66, a > 90 && a < 200 ? -.05 : .1);
  p.add(sphere(0, -r * .04, r * .34, r * .32, tone(c, .04), { gloss: 0, hi: .3, lo: .6 }), .35, 0, r * .05);
  p.over(pen(`M${n2(-r * .2)} ${n2(-r * .02)}a${n2(r * .2)} ${n2(r * .18)} 0 1 1 ${n2(r * .3)} ${n2(r * .14)}M${n2(-r * .08)} ${n2(-r * .02)}a${n2(r * .1)} ${n2(r * .09)} 0 1 1 ${n2(r * .13)} ${n2(r * .07)}`, tone(c, -.75), r * .055, .85) + pen(`M${n2(-r * .25)} ${n2(-r * .1)}a${n2(r * .24)} ${n2(r * .2)} 0 0 1 ${n2(r * .4)} ${n2(-r * .08)}`, tone(c, .55), r * .05, .8));
  return at(p.obj(), 0, 0, { k: sq, kx: 1 });
}
export function tulip(h, { c = '#fdc81f', bud = 0 } = {}) { // низ чашечки в (0,0)
  const w = h * (.42 - bud * .12), p = new Pile('#5a3204');
  const pt = (pts, lit) => { const d = smooth(pts.map(([x, y]) => [x * w, -y * h]), true, 5.5), cc = tone(c, lit); return obj(fill(d, lg(-w * .6, -h, w * .7, 0, [[0, tone(cc, .42)], [.5, cc], [1, tone(cc, -.42)]]), `stroke="${tone(c, -.74)}" stroke-width=".45"`), sil(d)); };
  if (!bud) p.add(pt([[-.5, .3], [-.42, .8], [0, 1.02], [.42, .8], [.5, .3], [0, .06]], -.3), 0);
  p.add(pt([[0, 0], [-.72, .1], [-1, .5], [-.86, .84], [bud ? -.3 : -.72, 1.02], [-.36, .72], [.1, .3]], .02), .2);
  p.add(pt([[0, 0], [.72, .1], [1, .5], [.86, .84], [bud ? .3 : .72, 1.02], [.36, .72], [-.1, .3]], -.14), .2);
  p.add(pt([[0, 0], [-.46, .2], [-.52, .56], [-.2, .84], [0, .95], [.2, .84], [.52, .56], [.46, .2]], .1), .28, 0, h * .03);
  p.over(pen(`M0 ${n2(-h * .12)}V${n2(-h * .72)}`, tone(c, -.4), .4, .5) + shine(-w * .24, -h * .52, w * .1, h * .15, .6, 6) + shine(-w * .72, -h * .5, w * .07, h * .12, .5, 4));
  return p.obj();
}
export function violet(r, { c = '#6a5ae0' } = {}) {
  const p = new Pile('#1c1450');
  const pe = (a, R, w, lit) => { const d = smooth([[0, 0], [-w * R, -R * .5], [-w * R * .8, -R * .95], [0, -R * 1.04], [w * R * .8, -R * .95], [w * R, -R * .5]]), cc = tone(c, lit); p.add(at(obj(fill(d, lg(0, 0, 0, -R, [[0, tone(cc, -.5)], [.45, cc], [1, tone(cc, .3)]]), `stroke="${tone(c, -.75)}" stroke-width=".34"`), sil(d)), 0, 0, { r: a }), .28, 0, r * .05); };
  pe(-34, r, .56, .02); pe(34, r, .56, -.06); pe(-98, r * .92, .5, .14); pe(98, r * .92, .5, .02); pe(180, r * .95, .66, .2);
  p.over(pen(`M0 ${n2(r * .16)}V${n2(r * .6)}M${n2(-r * .1)} ${n2(r * .14)}L${n2(-r * .24)} ${n2(r * .5)}M${n2(r * .1)} ${n2(r * .14)}L${n2(r * .24)} ${n2(r * .5)}`, '#2a1e78', r * .05, .8));
  p.over(`<ellipse cx="0" cy="${n2(r * .06)}" rx="${n2(r * .19)}" ry="${n2(r * .16)}" fill="#ffd23c" stroke="#8a5a10" stroke-width=".25"/><ellipse cx="0" cy="${n2(-r * .08)}" rx="${n2(r * .13)}" ry="${n2(r * .1)}" fill="#fff"/>`);
  return p.obj();
}
export function orchid(r, { c = '#f6b3c4', lip = '#c8456c' } = {}) {
  const p = new Pile('#6a2238');
  const pe = (a, R, w, lit, k = .5) => { const d = smooth([[0, 0], [-w * R, -R * k], [-w * R * .74, -R * .9], [0, -R * 1.03], [w * R * .74, -R * .9], [w * R, -R * k]]), cc = tone(c, lit); p.add(at(obj(fill(d, lg(0, 0, 0, -R, [[0, tone(cc, -.36)], [.5, cc], [1, tone(cc, .42)]]), `stroke="${tone(c, -.66)}" stroke-width=".34"`) + pen(M([0, -R * .2], [0, -R * .8]) + M([0, -R * .25], [-w * R * .5, -R * .72]) + M([0, -R * .25], [w * R * .5, -R * .72]), tone(cc, -.3), R * .025, .55), sil(d)), 0, 0, { r: a }), .25, 0, r * .05); };
  pe(0, r * .98, .36, -.02); pe(132, r * .9, .34, -.12); pe(-132, r * .9, .34, 0); pe(-72, r, .62, .12, .6); pe(72, r, .62, .02, .6);
  const d = smooth([[0, -r * .1], [r * .26, 0], [r * .3, r * .26], [r * .12, r * .5], [0, r * .42], [-r * .12, r * .5], [-r * .3, r * .26], [-r * .26, 0]]);
  p.add(body(d, lip, [0, r * .15, r * .32, r * .34], { hi: .45 }), .3, 0, r * .05);
  p.over(`<ellipse cx="0" cy="${n2(-r * .02)}" rx="${n2(r * .13)}" ry="${n2(r * .1)}" fill="#ffe08a" stroke="#a8622a" stroke-width=".25"/>`);
  return p.obj();
}
/** Простой мелкий цветок с n лепестками: картофель, томат, горох, яблоня. */
export function floret(r, { n = 5, c = '#ffffff', centre = '#fbc02a', shade, sq = .85, w = .46, a0 = -90, pointed = false } = {}) {
  const p = new Pile('#3a3a5a');
  for (let i = 0; i < n; i++) { const d = pointed ? smooth([[0, 0], [r * .4, -r * w], [r, 0], [r * .4, r * w]], true, 5) : smooth([[0, 0], [r * .42, -r * w], [r * .88, -r * w * .74], [r, 0], [r * .88, r * w * .74], [r * .42, r * w]]); p.add(at(obj(fill(d, lg(0, 0, r, 0, [[0, shade || (c === '#ffffff' ? '#c9d3ea' : tone(c, -.3))], [.55, c], [1, tone(c, .4)]]), `stroke="${tone(c, -.6)}" stroke-width=".3"`), sil(d)), 0, 0, { r: a0 + i * 360 / n }), .16, 0, r * .06); }
  if (centre) p.add(sphere(0, 0, r * .28, r * .28, centre, { line: .25, gloss: .5 }), .2, 0, r * .06);
  return at(p.obj(), 0, 0, { k: sq, kx: 1 });
}
