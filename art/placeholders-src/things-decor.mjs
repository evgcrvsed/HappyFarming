// Временные картинки: украшения (листы 85-87). Низ предмета в (0,0). «_f» смотрит в левый нижний угол, «_b» в левый верхний (видна спина).
import { smooth, ell, rnd } from './lib.mjs';
import { Pile, obj, sil, silLine, at, join, inside, ink, blur, grain, sphere, orb, shine, tone, vary, blade, tube, horn, fill, flat, pen, lg, rg, M, open, n2, pol, lerp, clamp } from './things-kit.mjs';
import { P, onL, onR, onTop, poly, rect, planks, stones, bricks, thatch, ridge, tiles, post, slab, barrel, edge, STRAW } from './things-iso.mjs';
import { posy, basket } from './things-build.mjs';
import { clump, leafy } from './things-trees.mjs';
import * as F from './things-fruit.mjs';

const DARK = '#3f2412', WOOD = '#c08548', STONE = '#b9b1a2';
const deg = a => { a = ((a % 360) + 360) % 360; return a > 270 ? a - 360 : a; };
const out = (o, w, h, line = .7) => ({ svg: ink(o.s, line, DARK), w, h });
const stone = (x, y, rx, ry, c, g) => { const d = smooth([...Array(9)].map((_, i) => { const q = pol(i * 40 + g() * 14, .9 + g() * .16); return [x + q[0] * rx, y + q[1] * ry]; })); return obj(orb(d, c, [x, y, rx, ry], { hi: .5, lo: .46, line: .4 }) + shine(x - rx * .3, y - ry * .42, rx * .28, ry * .14, .5, -14), sil(d)); };
/** Кольцо камней: half 'back' | 'front'. */
function ringOf(p, cx, cy, rx, ry, n, size, half, seed, c = STONE) { const g = rnd(seed), L = []; for (let i = 0; i < n; i++) { const a = i / n * 360 + g() * 5, q = pol(a, 1), k = .86 + g() * .3, cc = vary(c, g, .05, 14); L.push([cx + q[0] * rx, cy + q[1] * ry, size * k, size * k * (.66 + g() * .1), cc, q[1]]); } L.filter(s => half === 'back' ? s[5] < -.02 : s[5] >= -.02).sort((a, b) => a[1] - b[1]).forEach(([x, y, w, h, cc]) => p.add(stone(x, y, w, h, cc, g), .3, .5, 1.3)); }
const wood = (d, c, x0, x1, w = .5) => obj(fill(d, lg(x0, 0, x1, 0, [[0, tone(c, .3)], [.45, c], [1, tone(c, -.38)]]), edge(c, w)), sil(d));
const blob = (pts, c, o = {}) => { const d = smooth(pts, true, o.k || 6), xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); return obj(orb(d, c, [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2], { hi: .4, lo: .42, line: .45, ...o }), sil(d)); };
const eyeDot = (x, y, r, look = -.2) => `<ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(r * .82)}" ry="${n2(r)}" fill="#2a1a12"/><circle cx="${n2(x + look * r)}" cy="${n2(y - r * .36)}" r="${n2(r * .32)}" fill="#fff"/>`;

export const decor = {
  // ------------------------------------------------------------ лист 85
  decor_flowers: () => {
    const p = new Pile(), g = rnd('bed'); ringOf(p, 0, -10.5, 19.6, 8.6, 17, 3.5, 'back', 'b1');
    p.add(obj(fill(ell(0, -11.6, 18.6, 7.8), rg(-5, -14, 22, [[0, '#8a5a34'], [1, '#4a2a14']])), sil(ell(0, -11.6, 18.6, 7.8))), 0);
    for (let i = 0; i < 40; i++) { const u = (g() - .5) * 2, x = u * 16, y = -11 - (g() - .3) * 5; p.add(blade(x, y, 90 - u * 50 + (g() - .5) * 24, 9 + g() * 8 * (1 - Math.abs(u) * .6), 2, vary(tone('#5ba236', (g() - .5) * .34 - u * .1), g, .03, 8), { veins: 0, mid: .3, line: .3, bend: 20 }), .2, .3, .6); }
    const stem = (x, y, x0) => p.add(tube([[x0, -11], [lerp(x0, x, .6), lerp(-11, y, .55)], [x, y]], 1, '#6fae3c', { line: .26 }), .16, .3, .5);
    for (const [x, y, c] of [[-6, -29, '#f2453a'], [4, -31, '#ffcf2e'], [12, -26, '#f2453a'], [-14, -25, '#ffcf2e']]) { stem(x, y + 2, x * .5); p.add(at(F.tulip(7.6, { c }), x, y + 2), .3, .3, .9); }
    const mk = [r => F.daisy(r, { n: 11 }), r => F.gerbera(r, { c: '#ff7a2a' }), r => F.floret(r, { c: '#f7a3b8', shade: '#e0708c', centre: '#ffe06a', sq: .92 }), r => F.floret(r, { c: '#7aa0f0', shade: '#4a68c8', centre: '#fff0b0', sq: .92 }), r => F.rose(r, { c: '#e23a34' }), r => F.floret(r, { c: '#ffffff', shade: '#d6dcf0', sq: .92 })];
    for (const [x, y, r, k] of [[-1, -25, 3.7, 0], [-10, -21, 3.7, 2], [8, -22, 3.8, 1], [-17, -17, 3.5, 5], [16.4, -19, 3.6, 0], [-3.6, -18.6, 3.9, 4], [3.4, -18, 3.6, 3], [11, -15.6, 3.7, 2], [-11, -14.4, 3.8, 0], [-17.4, -11.6, 3.2, 3], [17.6, -12.6, 3.3, 5], [-4.6, -11.6, 3.6, 1], [3.2, -11, 3.7, 5], [10, -9, 3.4, 4]]) p.add(at(mk[k](r), x, y, { r: g() * 40 }), .34, .4, 1.1);
    ringOf(p, 0, -10.5, 20, 7.6, 15, 3.7, 'front', 'b2');
    return out(p.obj(), 47, 37);
  },
  decor_hay: () => {
    const g = rnd('hay'), p = new Pile('#5a2c06'), W = 40, H = 64, top = u => H * (1 - Math.abs(u) ** 2.2) ** .72, c = '#e8b94e';
    const pts = []; for (let i = 0; i <= 26; i++) { const u = -1 + i / 13; pts.push([u * W * (1 + .012 * Math.sin(i * 2.3)), -9 - 5 * (1 - Math.abs(u) ** 4) - top(u) * .84 * (1 + .012 * Math.sin(i * 1.7))]); } for (let i = 1; i < 14; i++) { const a = Math.PI * i / 14; pts.push([Math.cos(a) * W * .97, Math.sin(a) ** .6 * 10 - 9.6]); }
    const d = smooth(pts, true, 6); p.add(obj(fill(d, rg(-14, -46, 76, [[0, tone(c, .42)], [.4, tone(c, .06)], [.78, tone(c, -.36)], [1, tone(c, -.6)]]), edge(c, .5)), sil(d)), 0);
    const T4 = ['', '', '', '', '']; for (let i = 0; i < 1500; i++) { const u = (g() - .5) * 2, v = g() ** .8, x = u * W * .98, yT = -13 - top(u) * .84, y = lerp(yT - 6, 8 * Math.sqrt(1 - u * u) - 8.6, v), a = -90 - u * 42 * (1 - v * .3) + (g() - .5) * 62, l = 4.5 + g() * 6, q = pol(a, l, x, y), L = (-u * .5 + (1 - v) * .75 - .28) * 1.5 + (g() - .5) * 1.5; T4[clamp(Math.floor(L * 2 + 2.4), 0, 4)] += M([x, y], [q[0], q[1]]); }
    p.over(inside(sil(d), pen(T4[0], tone(c, -.72), 1.1, .7) + pen(T4[1], tone(c, -.42), 1.1, .8) + pen(T4[2], tone(c, -.08), 1.1, .9) + pen(T4[3], tone(c, .36), 1.1, .95) + pen(T4[4], tone(c, .7), 1, .95)));
    // верёвка вокруг и торчащие соломинки
    let st = '', st2 = ''; for (let i = 0; i < 44; i++) { const u = (g() - .5) * 1.9, y = -9 - 5 * (1 - Math.abs(u) ** 4) - top(u) * .84, q = pol(90 - u * 60 + (g() - .5) * 70, 1.6 + g() * 2.4, u * W, y + 1); if (g() < .5) st += M([u * W, y + 2], q); else st2 += M([u * W, y + 2], q); } for (let i = 0; i < 30; i++) { const a = (205 + g() * 130) * Math.PI / 180, x = Math.cos(a) * W * .98, y = Math.abs(Math.sin(a)) ** .6 * 10 - 10, q = pol(270 + Math.cos(a) * 60 + (g() - .5) * 60, 1.2 + g() * 1.8, x, y); if (g() < .5) st += M([x, y - 1], q); else st2 += M([x, y - 1], q); }
    p.s = pen(st, tone(c, -.1), 1.1) + pen(st2, tone(c, .4), 1) + p.s; p.m += silLine(st + st2, 1.1);
    
    { const f = new Pile('#4a2006'), tn = 'M0 0V-6M-5 -14.6V-9.6Q-5 -5.6 0 -5.6T5 -9.6V-14.6M0 -5.6V-15.4'; f.add(tube([[0, 44], [0, -1]], 2.4, '#a9703c', { smoothing: false }), 0); f.over(pen(tn, '#3f434c', 2.5) + pen(tn, '#b4bac6', 1.4)); f.m += silLine(tn, 2.5); p.add(at(f.obj(), 21.6, -44, { r: -11 }), .34, 1.6, 2.2); }
    return { svg: ink(p.obj().s, .66, '#6a3c10'), w: 88, h: 70 };
  },
  decor_bush: () => {
    const p = new Pile(), c = '#58a43a', L = leafy({ prof: 'oval', line: .3 })(c, .44); p.add(clump(0, -18.6, 20, { c, leaf: L, len: 5.6, n: 1.9, seed: 'db', sq: .97 }), 0);
    const g = rnd('dbf'); for (const [x, y] of [[-10, -29], [1, -33], [11, -28], [-15, -19], [-4, -23], [7, -20], [15.4, -17], [-10, -10], [1, -12], [11, -8], [-1, -3.6]]) p.add(at(F.floret(2.9, { c: g() < .5 ? '#ffffff' : '#ffd0d8', shade: '#eea4b4', centre: '#ffd23c', sq: .95 }), x, y, { r: g() * 70 }), .34, .4, 1.1);
    return out(p.obj(), 42, 39);
  },
  decor_lamp: () => {
    const c = '#3f6a5c', p = new Pile('#10201a'), m = (d, x0, x1, l = 0) => obj(fill(d, lg(x0, 0, x1, 0, [[0, tone(c, .14 + l)], [.3, tone(c, .5 + l)], [.55, tone(c, l)], [1, tone(c, -.52 + l)]]), edge(c, .5)), sil(d));
    p.add(m('M-8.4 -1.4Q-8.4 -5 -5.6 -5.4L-4.6 -10Q-3 -11.6 -2.6 -15H2.6Q3 -11.6 4.6 -10L5.6 -5.4Q8.4 -5 8.4 -1.4Q0 2.6 -8.4 -1.4z', -8, 8), 0); p.add(m('M-1.9 -14V-60H1.9V-14Q0 -13 -1.9 -14z', -2, 2), .2); for (const [y, w] of [[-15, 3.4], [-34, 2.9], [-58, 3.4]]) p.add(m(ell(0, y, w, 1.7), -w, w, .08), .2);
    // кованые завитки с корзинками цветов по обе стороны: столб ровно посередине
    for (const k of [1, -1]) {
      const d = `M${k} -47Q${k * 7} -53 ${k * 12} -49.4Q${k * 14.4} -46.4 ${k * 12} -44.8Q${k * 10} -44.6 ${k * 10.2} -46.6`; p.over(pen(d, tone(c, -.7), 2.3) + pen(d, tone(c, k > 0 ? .1 : .34), 1.2)); p.m += silLine(d, 2.3);
      const o = new Pile('#1c1408'), bk = 'M-5.4 -5.6Q-5 0 0 .4Q5 0 5.4 -5.6z'; o.over(pen('M-5 -5.6L0 -14L5 -5.6', '#5a5f68', .9)); o.m += silLine('M-5 -5.6L0 -14L5 -5.6', .9); o.add(at(posy(13, 9.4, { seed: 'lamp' + k, r: 2, colors: k > 0 ? ['#ffd23c', '#ffffff', '#ff9a3a'] : ['#e8483e', '#ffffff', '#f58fa6'] }), 0, -4), 0); o.add(obj(fill(bk, lg(-5, 0, 5, 0, [[0, tone('#b87a42', .3)], [1, tone('#b87a42', -.4)]]), edge('#b87a42', .5)) + pen('M-4.4 -3.4Q0 -2 4.4 -3.4', tone('#b87a42', -.5), .6, .7), sil(bk)), .2); p.add(at(o.obj(), k * 12, -31.6), .2);
    }
    // фонарь: стекло светится, середина на 84% высоты
    p.add(m('M-4.4 -64.6Q-2.4 -61.6 -2 -60H2Q2.4 -61.6 4.4 -64.6z', -4, 4), .1);
    const gl = 'M-4.6 -64.6L-7.4 -79H7.4L4.6 -64.6Q0 -62.8 -4.6 -64.6z'; p.add(obj(fill(gl, rg(0, -71, 11, [[0, '#fffde8'], [.34, '#ffeb9a'], [.8, '#ffc24a'], [1, '#e8983a']]), edge('#6a4a1a', .5)) + flat('M-4.4 -78L-3 -66l1.6 .4L-1.6 -78z', '#ffffff', .7), sil(gl)), 0);
    p.over(`<path d="M0 -63.6V-79M-4.6 -64.6L-7.4 -79M4.6 -64.6L7.4 -79" stroke="${tone(c, -.7)}" stroke-width="1.9" fill="none" stroke-linecap="round"/><path d="M0 -63.6V-79M-4.6 -64.6L-7.4 -79M4.6 -64.6L7.4 -79" stroke="${tone(c, .12)}" stroke-width="1" fill="none" stroke-linecap="round"/>`); p.m += silLine('M-4.6 -64.6L-7.4 -79M4.6 -64.6L7.4 -79', 1.9);
    p.add(m('M-9 -78.4Q-7 -80.4 -4.6 -84Q-2 -86 0 -86T4.6 -84Q7 -80.4 9 -78.4Q0 -75.8 -9 -78.4z', -9, 9), .3); p.add(sphere(0, -87.4, 1.7, 1.7, '#e8b84a', { line: .35 }), .1);
    return out(p.obj(), 42, 90);
  },
  decor_pond: () => {
    const p = new Pile('#22301a'), g = rnd('pond');
    for (const [x, a, l, w] of [[-26, 104, 17, 1.5], [-23, 88, 18, 1.6], [-29, 118, 14, 1.5], [-20, 72, 15, 1.5], [-25, 96, 20, 1.4], [-32, 128, 11, 1.4], [27, 72, 12, 1.4], [24, 94, 14, 1.4], [30, 58, 10, 1.4]]) p.add(blade(x, -31, a, l, w, tone('#6fa33a', a > 90 ? .1 : -.1), { prof: 'strap', veins: 0, mid: .4, line: .3, bend: 22 }), .2);
    for (const [x, y, r] of [[-27, -45, -8], [-20.4, -47, 4], [-32, -41, -16]]) { p.add(tube([[-25, -30], [lerp(-25, x, .5), -36], [x, y + 4]], .9, '#8fa64a', { line: .24 }), .1); const d = smooth([[-1.5, 0], [-1.6, 4], [-1.4, 8], [0, 9.4], [1.4, 8], [1.6, 4], [1.5, 0], [0, -.6]]); p.add(at(obj(fill(d, lg(-1.6, 0, 1.6, 0, [[0, '#9a6238'], [.4, '#c08250'], [1, '#5a341c']]), 'stroke="#3a1e0e" stroke-width=".35"'), sil(d)), x, y, { r }), .3, .3, .8); }
    ringOf(p, 0, -20.6, 39, 15.4, 27, 5, 'back', 'pd1');
    const w = smooth([[-38, -19], [-34, -29], [-18, -34.6], [2, -35.6], [22, -34], [36, -28], [39, -19], [32, -9.6], [14, -5], [-6, -4.4], [-25, -7], [-35, -12]]); p.add(obj(fill(w, lg(0, -36, 0, -4, [[0, '#3f97cc'], [.3, '#5cb8e4'], [.7, '#7fd0f0'], [1, '#a4e2f6']]), 'stroke="#2f6f96" stroke-width=".7"') + inside(sil(w), `<g transform="translate(0 4.4)">${flat(w, '#1c6fa4', 0)}</g><path d="${w}" fill="none" stroke="#1f6c9c" stroke-width="5" opacity=".4" transform="translate(0 -1.6)"/>` + pen('M-14 -26q6 -2 12 0t12 0M8 -13q5 -1.6 10 0t10 0M-26 -15q4 -1.4 8 0t8 0M20 -23q4 -1.4 8 0', '#ffffff', 1.1, .65)), sil(w)), 0);
    const pad = (x, y, r, c, a) => { const pts = []; for (let i = 0; i <= 20; i++) { const q = pol(a + 16 + i / 20 * 328, r); pts.push([x + q[0], y + q[1] * .52]); } const d = M([x, y], ...pts) + 'z'; let v = ''; for (let i = 1; i < 7; i++) { const q = pol(a + i * 51, r * .8); v += M([x, y], [x + q[0], y + q[1] * .52]); } return obj(fill(d, lg(x - r, y - r * .4, x + r, y + r * .4, [[0, tone(c, .4)], [.5, c], [1, tone(c, -.26)]]), edge(c, .4)) + pen(v, tone(c, .55), .4, .7), sil(d)); };
    for (const [x, y, r, a] of [[-21, -21, 6.4, 40], [-11, -14.6, 7, 200], [-25, -12.6, 4.6, 320]]) p.add(pad(x, y, r, '#5cae40', a), .4, .3, 1.4);
    const lily = new Pile('#5a2a3a'); for (const [r, n, l] of [[4.6, 9, 0], [3.4, 7, .3], [2, 5, .5]]) for (let i = 0; i < n; i++) { const a = i / n * 180 + 90 / n; lily.add(blade(0, 0, a, r * (1.02 - Math.abs(Math.cos(a * Math.PI / 180)) * .02), 1.3, tone('#ffc2cc', l + (a > 90 ? .1 : -.06)), { veins: 0, mid: 0, line: .3, prof: 'lance', bend: -8 }), .2, .1, .3); } lily.add(sphere(0, -.8, 1.4, 1.1, '#ffd23c', { line: .25 }), .2); p.add(at(lily.obj(), -13, -16.4, { k: 1.25 }), .4, .3, 1.2);
    // уточка
    const dk = new Pile('#7a4a06'), y0 = '#ffd52e'; dk.add(blob([[-7, -3], [-4, -6.4], [2, -6], [6.4, -8.6], [8, -7.4], [7, -2.6], [3, .6], [-3.6, .8]], y0), 0); dk.add(blob([[-1.6, -4.4], [2.6, -5], [5, -3.8], [2.6, -1.6], [-.6, -1.8]], tone(y0, -.1), { line: .35 }), .2, .2, .5); dk.add(sphere(-4.4, -9.4, 4.1, 3.9, y0, { line: .42 }), .2, .2, .6); dk.add(blob([[-8, -9.4], [-11.4, -8.6], [-10.6, -7.2], [-7.6, -7.2]], '#f58a1e', { line: .35 }), .2, .1, .4); dk.over(eyeDot(-5.6, -10.4, .95)); p.over(flat(ell(14, -18.4, 9, 2.6), '#1f6c9c', .35) + pen('M4 -18q10 4 20 0', '#ffffff', .9, .8)); p.add(at(dk.obj(), 14, -19), 0);
    ringOf(p, 0, -20, 39.6, 14.6, 25, 5.2, 'front', 'pd2');
    p.add(at(posy(13, 9, { seed: 'pd', r: 2 }), -37, -8), .2).add(at(posy(11, 8, { seed: 'pe', r: 2, colors: ['#ffd23c', '#ffffff'] }), 37, -10), .2);
    return out(p.obj(), 94, 56, .74);
  },
  decor_well: () => {
    const p = new Pile('#2c1808'), R = 27, h = 25, cy = -14, g = rnd('well'), on = (r, z, a) => { const q = pol(a, r); return [q[0], cy + q[1] * -.5 * -1 - z]; }, pt = (r, z, a) => [Math.cos(a * Math.PI / 180) * r, cy + Math.sin(a * Math.PI / 180) * r * .5 - z];
    const wall = M(...[...Array(19)].map((_, i) => pt(R, 0, 180 - i * 10)), ...[...Array(19)].map((_, i) => pt(R, h, i * 10))) + 'z'; let s = flat(wall, '#5f584c');
    for (let j = 0; j < 4; j++) { let a = 186 + g() * 8; while (a > -4) { const w = 19 + g() * 12, a1 = Math.min(180, a), a0 = Math.max(0, a - w + 2.4); if (a1 - a0 > 6) { const m = (a0 + a1) / 2, L = -.14 + .42 * Math.cos((m - 142) * Math.PI / 180), c = vary(tone(STONE, L), g, .04, 14), z = k => (j + k) * h / 4, e = (a1 - a0) * .16, d = smooth([pt(R, z(.24), a1), pt(R, z(.76), a1), pt(R, z(.94), a1 - e), pt(R, z(.96), m), pt(R, z(.94), a0 + e), pt(R, z(.76), a0), pt(R, z(.24), a0), pt(R, z(.06), a0 + e), pt(R, z(.05), m), pt(R, z(.06), a1 - e)], true, 7), q = pt(R, z(.9), a1), q2 = pt(R, z(.1), a0); s += fill(d, lg(...q, ...q2, [[0, tone(c, .44)], [.45, c], [1, tone(c, -.36)]]), edge(c, .4)); } a -= w; } }
    const back = x => post(x, 0, 4.4, 58, { c: '#b87a42', z: 0 });
    p.add(obj(s, sil(wall)), 0);
    const rim = ell(0, cy - h, R + 2.4, (R + 2.4) / 2), hole = ell(0, cy - h - .6, R - 5, (R - 5) / 2);
    p.add(obj(`<g transform="translate(0 3)">${flat(rim, tone(STONE, -.4))}</g>` + fill(rim, lg(-R, 0, R, 0, [[0, tone(STONE, .5)], [1, tone(STONE, .06)]]), edge(STONE, .6)) + [...Array(12)].map((_, i) => { const a = i * 30 + 8; return pen(M(pt(R - 5, h + .6, a), pt(R + 2.2, h, a)), tone(STONE, -.5), .7, .7); }).join('') + fill(hole, lg(0, cy - h - 11, 0, cy - h + 11, [[0, '#22303a'], [.5, '#2f5a74'], [1, '#5aaed4']]), edge(STONE, .7)), sil(rim) + `<g transform="translate(0 3)">${sil(rim)}</g>`), 0);
    // столбы по бокам, ворот, верёвка с ведром
    const y0 = cy - h; for (const [x, y] of [[-24, -5], [24, 6]]) p.add(wood(rect(x - 2.4, y0 + y - 36, 4.8, 40, .8), '#b87a42', x - 2.4, x + 2.4), .2);
    p.add(tube([[-24, y0 - 23], [24, y0 - 12]], 4.4, '#a9703c', { smoothing: false }), .3); let rp = ''; for (let i = 0; i < 7; i++) rp += `M${n2(-5 + i * 1.7)} ${n2(y0 - 20.8 + i * .39)}q1.4 2.4 .6 5`; p.over(pen(rp, '#8a6a3a', 1.7) + pen(rp, '#e2c48a', 1)); p.add(tube([[1, y0 - 15], [1, y0 - 1]], 1, '#d9b878', { line: .3 }), .2);
    p.over(pen(`M24 ${y0 - 12}l6 1.4v7l4 1`, '#33261c', 2.8) + pen(`M24 ${y0 - 12}l6 1.4v7l4 1`, '#8a8f9a', 1.6)); p.m += silLine(`M24 ${y0 - 12}l6 1.4v7l4 1`, 2.8);
    const bk = new Pile('#2c1808'), bd = 'M-5.6 -9L-4.4 -.6Q0 1.6 4.4 -.6L5.6 -9z'; bk.over(pen('M-5.4 -9Q0 -18 5.4 -9', '#4a4e58', 1.5) + pen('M-5.4 -9Q0 -18 5.4 -9', '#b4bac6', .8)); bk.m += silLine('M-5.4 -9Q0 -18 5.4 -9', 1.4); bk.add(obj(fill(bd, lg(-5, 0, 5, 0, [[0, tone(WOOD, .3)], [.5, WOOD], [1, tone(WOOD, -.42)]]), edge(WOOD, .5)) + inside(sil(bd), pen('M-6 -6.4Q0 -4.4 6 -6.4M-6 -2.4Q0 -.4 6 -2.4', '#5a606c', 1.5) + pen('M-2 -9L-1.6 1M2 -9L1.6 1', tone(WOOD, -.5), .5, .7)) + fill(ell(0, -9, 5.6, 1.9), ['#6fc4ea', ''], edge(WOOD, .6)), sil(bd) + sil(ell(0, -9, 5.6, 1.9))), 0); p.add(at(bk.obj(), 1, y0 + 4), .4, .4, 1.4);
    // двускатная крыша из досок-дранки
    const zr = 0, A = [-33, y0 - 47], B2 = [21, y0 - 34], eL = [-45, y0 - 25], eR = [12, y0 - 11], bL = [-21, y0 - 32], bR = [35, y0 - 17];
    const gr = poly([B2, eR, bR]); p.add(obj(fill(gr, lg(eR[0], 0, bR[0], 0, [[0, '#8a5a30'], [1, '#6a4020']]), edge('#8a5a30')), sil(gr)), .2);
    const t = tiles({ r1: A, r2: B2, e1: eL, e2: eR, rows: 4, c: '#d9683c', lit: .08, tw: 7, thick: 3, seed: 'wt' }); p.add(t, .4); const vr = poly([B2, [B2[0] + 2, B2[1]], [bR[0] + 2, bR[1]], [bR[0], bR[1] + 3], [B2[0], B2[1] + 4], [eR[0], eR[1] + 3], eR]); p.add(obj(fill(vr, [tone('#b3522c', -.1), ''], edge('#b3522c')), sil(vr)), 0);
    p.add(tube([[A[0], A[1]], [B2[0] + 1, B2[1]]], 4.6, '#c4552e', { smoothing: false }), .2);
    p.add(at(posy(15, 11, { seed: 'wl', r: 2.2 }), -21, -3), .2).add(at(posy(12, 9, { seed: 'wm', r: 2.1, colors: ['#ffd23c', '#ffffff'] }), 20, -2), .2);
    return out(p.obj(), 84, 90, .76);
  },
  decor_balloons: () => {
    const p = new Pile('#3a2030'), B = [[-13, -62, '#ffb12e'], [12, -64, '#59b8ea'], [0, -78, '#ef4b3f'], [-15, -76, '#7ccb4a'], [15, -79, '#ffd93a'], [-1, -56, '#f78aa0'], [2, -66, '#9a76d8']]; let st = '';
    for (const [x, y] of B) st += `M${x} ${n2(y + 11.4)}Q${n2(x * .5)} ${n2(y * .5 - 6)} 0 -11`; p.over(pen(st, '#6a5a4a', 1.1) + pen(st, '#f4ecd8', .6)); p.m += silLine(st, 1.1);
    const pg = 'M-2 -13L-1.4 -1Q0 .8 1.4 -1L2 -13z'; p.add(wood(pg, '#b87a42', -2, 2), 0); p.add(at(obj('', ''), 0, 0), 0); const bow = 'M0 -11Q-6 -15.4 -6.6 -11.4Q-6.4 -7.6 0 -11Q6 -15.4 6.6 -11.4Q6.4 -7.6 0 -11z'; p.add(obj(pen('M0 -11Q-3 -7 -3.6 -4M0 -11Q3 -7 4 -4.4', '#a8281e', 1.9) + pen('M0 -11Q-3 -7 -3.6 -4M0 -11Q3 -7 4 -4.4', '#ef4b3f', 1.2) + fill(bow, ['#ef4b3f', ''], edge('#ef4b3f', .5)) + `<circle cx="0" cy="-11" r="1.5" fill="#ff8a78" stroke="#8a1c14" stroke-width=".35"/>`, sil(bow)), .2);
    for (const [x, y, c] of B) { const d = `M${x} ${y - 11.4}C${x + 8} ${y - 11.4} ${x + 9.4} ${y - 4} ${x + 8} ${y + 1}C${x + 6.6} ${y + 6} ${x + 2.4} ${y + 9.4} ${x} ${y + 10.4}C${x - 2.4} ${y + 9.4} ${x - 6.6} ${y + 6} ${x - 8} ${y + 1}C${x - 9.4} ${y - 4} ${x - 8} ${y - 11.4} ${x} ${y - 11.4}z`, k = `M${x} ${y + 10}l-1.7 2.4q1.7 .9 3.4 0z`; p.add(obj(fill(k, [tone(c, -.2), ''], edge(c, .4)) + orb(d, c, [x, y - 1, 8.8, 11], { hi: .5, lo: .42, rim: .3 }) + shine(x - 3.4, y - 6, 1.6, 3, .85, 24) + shine(x - 4.8, y - .6, .7, 1.1, .6, 14), sil(d) + sil(k)), .24, .8, 2); }
    return out(p.obj(), 46, 93);
  },
  decor_fountain: () => {
    const p = new Pile('#2a2418'), c = '#cfc6b4', E = (y, r) => ell(0, y, r, r * .5), ring = (y, r, h, l = 0) => { const d = `M${-r} ${y}V${y + h}A${r} ${r * .5} 0 0 0 ${r} ${y + h}V${y}z`; return obj(fill(d, lg(-r, 0, r, 0, [[0, tone(c, -.04 + l)], [.26, tone(c, .42 + l)], [.55, tone(c, l)], [1, tone(c, -.5 + l)]]), edge(c, .6)), sil(d)); };
    const bowl = (y, r, h, foot) => { const d = `M${-r} ${y}Q${n2(-r * .86)} ${n2(y + h * .8)} ${-foot} ${y + h}A${foot} ${foot * .5} 0 0 0 ${foot} ${y + h}Q${n2(r * .86)} ${n2(y + h * .8)} ${r} ${y}z`; return obj(fill(d, lg(-r, 0, r, 0, [[0, tone(c, -.1)], [.26, tone(c, .4)], [.55, tone(c, -.04)], [1, tone(c, -.56)]]), edge(c, .6)), sil(d)); };
    const water = (y, r) => obj(fill(E(y, r), lg(0, y - r * .5, 0, y + r * .5, [[0, '#3f9ace'], [.5, '#6cc6ec'], [1, '#a6e4f8']]), 'stroke="#3a7a9e" stroke-width=".6"') + inside(sil(E(y, r)), `<path d="${E(y - 1.6, r)}" fill="none" stroke="#1f6c9c" stroke-width="${n2(r * .13)}" opacity=".4"/>` + pen(`M${n2(-r * .7)} ${n2(y + r * .1)}q${n2(r * .16)} -1.6 ${n2(r * .32)} 0t${n2(r * .32)} 0M${n2(r * .16)} ${n2(y + r * .26)}q${n2(r * .13)} -1.4 ${n2(r * .26)} 0`, '#ffffff', 1, .7)), sil(E(y, r)));
    const rim = (y, r, w) => obj(`<g transform="translate(0 2.6)">${flat(E(y, r), tone(c, -.42))}</g>` + fill(E(y, r), lg(-r, 0, r, 0, [[0, tone(c, .62)], [.5, tone(c, .4)], [1, tone(c, -.02)]]), edge(c, .6)), sil(E(y, r)) + `<g transform="translate(0 2.6)">${sil(E(y, r))}</g>`);
    p.add(ring(-20.4, 39.4, 1.4, -.1), 0); p.add(ring(-28, 37, 7.6), .2); let v = ''; for (let i = 1; i < 12; i++) { const a = Math.PI * i / 12, x = Math.cos(a) * 37, y = Math.sin(a) * 18.5; v += `M${n2(x)} ${n2(y - 27)}v7`; } p.over(pen(v, tone(c, -.5), .7, .6)); p.add(rim(-29.6, 41, 6), .3); p.add(water(-29, 34.6), 0);
    p.over(flat(ell(1.4, -25, 12.6, 5.2), '#1f6c9c', .32)); { const d = 'M-4.2 -49Q-3.8 -43 -7.4 -39.6Q-10.8 -36 -10.8 -29.6A10.8 5 0 0 0 10.8 -29.6Q10.8 -36 7.4 -39.6Q3.8 -43 4.2 -49z'; p.add(obj(fill(d, lg(-10, 0, 10, 0, [[0, tone(c, -.04)], [.28, tone(c, .46)], [.55, c], [1, tone(c, -.5)]]), edge(c, .6)) + pen('M-7.6 -38.6A7.6 3.4 0 0 0 7.6 -38.6', tone(c, -.5), .8, .7), sil(d)), 0); }
    p.add(bowl(-57, 20, 10, 4.6), .4, .5, 2); p.add(rim(-58, 21, 3), .3); p.add(water(-57.7, 17), 0); p.add(ring(-66, 2.8, 8), .1); p.add(blob([[-5.4, -68.6], [-3, -66], [3, -66], [5.4, -68.6], [2.4, -70.4], [-2.4, -70.4]], c), .2); p.add(blob([[-3.4, -70.6], [-2.6, -74], [0, -78.6], [2.6, -74], [3.4, -70.6], [0, -69.4]], c, { hi: .6 }), .2);
    for (const [x, y, k] of [[-27, -11, 1], [25, -10, 1]]) p.add(at(posy(14, 9, { seed: 'fo' + x, r: 2.1, colors: x < 0 ? ['#f58fa6', '#ffffff'] : ['#ffd23c', '#ffffff'] }), x, y + 3), .2);
    return out(p.obj(), 86, 79, .74);
  },
  // ------------------------------------------------------------ лист 86
  decor_bench_f: () => bench(false), decor_bench_b: () => bench(true),
  decor_scarecrow_f: () => scarecrow(false), decor_scarecrow_b: () => scarecrow(true),
  decor_gnome_f: () => gnome(false), decor_gnome_b: () => gnome(true),
  decor_fence: () => { // плоская секция: столб посередине и две доски до краёв. Край чёткий: нарезка режет её по столбу
    const c = '#d39a56', k = '#b87a3e', rim = (d, w) => pen(d, DARK, w).replace(/round/g, 'miter'); let s = '';
    for (const [y, sd] of [[-28.6, 'f1'], [-15.4, 'f2']]) { const d = rect(-13, y, 26, 6.4), g = rnd(sd); let v = ''; for (let i = 0; i < 4; i++) v += `M${n2(-12 + i * 6.6 + g() * 1.6)} ${n2(y + 1.6 + g() * 3.4)}q2.4 ${n2((g() - .5) * 1.6)} 4.6 0`; s += rim(d, 1.3) + fill(d, lg(0, y, 0, y + 6.4, [[0, tone(c, .5)], [.24, tone(c, .2)], [.62, c], [1, tone(c, -.34)]])) + inside(sil(d), pen(v, tone(c, -.46), .55, .7) + flat(rect(3.6, y, 1.8, 7), '#3a1f0a', .3)); }
    const po = 'M-3.6 0V-32.4Q-3.4 -36 0 -36.4Q3.4 -36 3.6 -32.4V0z';
    s += rim(po, 1.3) + fill(po, lg(-3.6, 0, 3.6, 0, [[0, tone(k, .24)], [.3, tone(k, .4)], [.6, k], [1, tone(k, -.42)]])) + pen('M-1.2 -30V-6M1.2 -26V-12M.4 -6V-2', tone(k, -.5), .5, .6) + [-25.4, -12.2].map(y => `<circle cx="0" cy="${y}" r="1.05" fill="#8a8f9a" stroke="#33261c" stroke-width=".4"/><circle cx="-.3" cy="${y - .3}" r=".36" fill="#fff"/>`).join('');
    return { svg: s, w: 102, h: 136 }; // три точки листа на единицу игры: тогда нарезка не уменьшает рисунок и край столба не размывается
  },
  decor_barrel: () => {
    const p = new Pile('#2c1808'); p.add(at(barrel(14.6, 29, { top: '#6cc4ea' }), 0, -5), 0); p.over(pen('M-7 -35q3 -1.4 6 0t6 0M-2 -31.6q2.6 -1 5 0', '#ffffff', .9, .8)); p.add(at(blade(0, 0, 168, 5.6, 1.9, '#6fb83e', { mid: .4, veins: 0, line: .3, bend: 0 }), 7, -33.6, { k: .7 }), .3);
    const drip = 'M-9 -29.4q-.6 4 -.4 6q.8 1.8 1.7 0q.3 -3 -.2 -6z'; p.over(fill(drip, ['#8fd6f2', ''], 'stroke="#3a86ae" stroke-width=".35"')); p.add(at(posy(11, 8, { seed: 'br', r: 1.9 }), -12, -1), .2).add(at(posy(9, 7, { seed: 'bq', r: 1.8, colors: ['#ffd23c', '#ffffff'] }), 13, -1.4), .2);
    return out(p.obj(), 38, 42);
  },
  // ------------------------------------------------------------ лист 87
  decor_pinwheel: () => { // столбик с двумя листьями; ось колеса на 13.6 ниже верха
    const p = new Pile(), c = '#7cc048', d = 'M-1.7 0L-1.4 -49Q0 -50.6 1.4 -49L1.7 0Q0 1 -1.7 0z'; p.add(obj(fill(d, lg(-1.7, 0, 1.7, 0, [[0, tone(c, .3)], [.4, tone(c, .2)], [1, tone(c, -.45)]]), edge(c, .45)), sil(d)), 0);
    const lf = k => { const b = blade(0, 0, k > 0 ? 34 : 146, 14.4, 4.4, k > 0 ? '#57aa38' : '#69bc42', { bend: 12, veins: 3, mid: .8, line: .5, fold: .9 }); return b; }; p.add(at(lf(1), .6, -9), .24).add(at(lf(-1), -.6, -9), .24); p.add(sphere(0, -36.4, 2.7, 2.7, '#ffcf3a', { line: .45 }), .2);
    return { svg: ink(p.obj().s, .64, '#2c3a14'), w: 27, h: 50.6 };
  },
  decor_pinwheel_wings: () => { // восемь лепестков, середина ровно в центре рисунка
    const C = ['#f2483c', '#ffb02e', '#ffe23c', '#7ccc44', '#4fc4d8', '#4f8cf0', '#a07ae0', '#ff8fa0'], pt = (a, r) => pol(a, r); let s = '', m = ''; const Z = 17;
    for (let i = 0; i < 8; i++) { const a = i * 45, c = C[i], d = 'M' + [0, 0].join(' ') + `C${pt(a - 4, Z * .4).map(n2).join(' ')} ${pt(a - 13, Z * .86).map(n2).join(' ')} ${pt(a + 2, Z).map(n2).join(' ')}C${pt(a + 20, Z * 1.0).map(n2).join(' ')} ${pt(a + 41, Z * .84).map(n2).join(' ')} ${pt(a + 40, Z * .62).map(n2).join(' ')}Q${pt(a + 30, Z * .3).map(n2).join(' ')} 0 0z`; s += fill(d, lg(...pt(a + 40, Z * .6), ...pt(a - 4, Z * .8), [[0, tone(c, -.34)], [.5, c], [1, tone(c, .4)]]), edge(c, .5)); const f = `M0 0C${pt(a - 4, Z * .4).map(n2).join(' ')} ${pt(a - 13, Z * .86).map(n2).join(' ')} ${pt(a + 2, Z).map(n2).join(' ')}Q${pt(a + 14, Z * .56).map(n2).join(' ')} 0 0z`; s += flat(f, tone(c, .56), .75); m += sil(d); }
    s += orb(ell(0, 0, 3, 3), '#ffd23c', [0, 0, 3, 3], { line: .5 }) + shine(-.9, -1.1, .9, .6, .85);
    return { svg: ink(`<g transform="translate(0 -17)">${s}</g>`, .6, '#4a2a3a'), w: 35, h: 35 };
  },
  decor_campfire: () => {
    const p = new Pile('#1c1008'); ringOf(p, 0, -9.6, 19, 6.8, 13, 4.1, 'back', 'cf1', '#aaa294'); p.add(obj(fill(ell(0, -9.4, 16.4, 6), rg(0, -9, 17, [[0, '#33261e'], [.6, '#5a4636'], [1, '#7a6248']])), sil(ell(0, -9.4, 16.4, 6))), 0);
    const lg2 = (x0, y0, x1, y1, w, sd) => { const c = vary('#a56a3a', rnd(sd), .04, 8), o = new Pile('#1c1008'), L = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / L * w / 2, ny = (x1 - x0) / L * w / 2; o.add(tube([[x0, y0], [x1, y1]], w, c, { smoothing: false, line: .5 }), 0); let b = ''; for (let i = 0; i < 5; i++) { const t = .12 + i * .16, k = (i % 3 - 1) * .5; b += M([lerp(x0, x1, t) + nx * k, lerp(y0, y1, t) + ny * k], [lerp(x0, x1, t + .1) + nx * k, lerp(y0, y1, t + .1) + ny * k]); } o.over(pen(b, tone(c, -.6), .6, .7)); const e = ell(x0, y0, w * .52, w * .52); o.add(obj(fill(e, ['#ecc48a', ''], edge('#a56a3a', .6)) + `<circle cx="${x0}" cy="${y0}" r="${n2(w * .3)}" fill="none" stroke="#a8743c" stroke-width=".5"/><circle cx="${x0}" cy="${y0}" r="${n2(w * .1)}" fill="#a8743c"/>`, sil(e)), 0); return o.obj(); };
    p.add(lg2(-13, -13, 7, -22, 4.8, 'l1'), .3).add(lg2(13, -14, -6, -23, 4.8, 'l2'), .3).add(lg2(-10, -7, 9, -15, 5.2, 'l3'), .4).add(lg2(11, -7, -7, -15.6, 5.2, 'l4'), .4).add(lg2(0, -5, 1, -20, 5, 'l5'), .4);
    p.over(flat(ell(0, -16, 4.6, 2.4), '#1c1410', .35)); ringOf(p, 0, -9, 19.4, 6.6, 13, 4.4, 'front', 'cf2', '#aaa294');
    return out(p.obj(), 50, 30);
  },
  decor_birdhouse: () => {
    const p = new Pile('#2c1808'), k = '#b87a42'; p.add(wood('M-2.5 0L-2.2 -46H2.2L2.5 0Q0 1 -2.5 0z', k, -2.5, 2.5), 0); p.over(pen('M-.7 -48V-6M.9 -40V-14', tone(k, -.5), .5, .6));
    const g = rnd('vine'); let v = 'M-3 -1'; for (let i = 0; i < 6; i++) v += `Q${i % 2 ? -6 : 6} ${-5 - i * 7} ${i % 2 ? 2.4 : -2.4} ${-8 - i * 7}`; p.over(pen(v, '#3f7a28', 1.2)); for (let i = 0; i < 12; i++) p.add(blade((i % 2 ? -1 : 1) * 1.8, -4 - i * 3.6, i % 2 ? 160 - g() * 30 : 20 + g() * 30, 5, 1.9, tone('#63ac3c', (g() - .5) * .3), { prof: 'heart', veins: 0, mid: .3, line: .26 }), .24, .3, .7); for (const [x, y] of [[3.4, -13], [-3.6, -22], [3.2, -33]]) p.add(at(F.floret(2.4, { c: '#ffd23c', centre: '#e8892a', sq: .95 }), x, y), .3, .3, .8);
    // домик в три четверти: лицевая стенка смотрит влево вниз
    const T0 = `<g transform="translate(2.6 -44)">`, a = 20, b = 15, h = 19, c = '#f0d9a8', rf = '#e0503a'; let s = '';
    s += onR(inside(sil(poly([[0, 0], [b, 0], [b, -h], [0, -h]])), planks(b, h, { c, w: 5, lit: -.3, seed: 'bh1' })) + `<path d="${rect(0, -h, b, h)}" fill="none" ${edge(c)}/>`);
    const face = poly([[-a, 0], [0, 0], [0, -h], [-a / 2, -h - 11], [-a, -h]]); s += onL(inside(sil(face), `<g transform="translate(${-a} 0)">${planks(a, h + 12, { c, w: 5, lit: .1, seed: 'bh2' })}</g>`) + `<path d="${face}" fill="none" ${edge(c)}/>` + `<circle cx="${-a / 2 - 2}" cy="-14" r="4.8" fill="${tone('#5a9ad0', .1)}" stroke="#2c4a6a" stroke-width=".6"/><circle cx="${-a / 2 - 2}" cy="-14" r="3.4" fill="#2e1c12"/>`);
    s += pen(M(P(-a / 2 - 2, 1, 6), P(-a / 2 - 2, 6.4, 6)), '#5a3416', 2.7) + pen(M(P(-a / 2 - 2, 1, 6), P(-a / 2 - 2, 6.4, 6)), '#d39a56', 1.6);
    const o = 2, R0 = P(-a / 2, o, h + 12.4), R1 = P(-a / 2, -b - o, h + 12.4), E0 = P(o, o, h - 2), E1 = P(o, -b - o, h - 2), W0 = P(-a - o, o, h - 2); const tl = tiles({ r1: R0, r2: R1, e1: E0, e2: E1, rows: 4, c: rf, lit: -.16, tw: 5, thick: 2, seed: 'bt' });
    s += tl.s + pen(M(W0, R0, E0), tone(rf, -.75), 4.4) + pen(M(W0, R0, E0), tone(rf, .14), 3.1) + pen(M(R0, R1), tone(rf, -.75), 4) + pen(M(R0, R1), tone(rf, .3), 2.8);
    s += fill(poly([P(o - 1, o - 1, 0), P(-a - o + 1, o - 1, 0), P(-a - o + 1, o - 1, -2.4), P(o - 1, o - 1, -2.4)]), [tone(k, .14), ''], edge(k)) + fill(poly([P(o - 1, o - 1, 0), P(o - 1, -b - o + 1, 0), P(o - 1, -b - o + 1, -2.4), P(o - 1, o - 1, -2.4)]), [tone(k, -.36), ''], edge(k));
    p.add(obj(T0 + s + '</g>', T0 + s.replace(/fill="none"/g, 'fill="none"') + '</g>'), 0); const r = p.s;
    return { svg: ink(r, .72, DARK), w: 46, h: 92 };
  },
  decor_cart_f: () => cart(false), decor_cart_b: () => cart(true),
  decor_snowman_f: () => snowman(false), decor_snowman_b: () => snowman(true),
};

// ------------------------------------------------------------ скамейка: спереди длина вдоль a, сиденьем к зрителю; сзади вдоль b, спинкой к зрителю
function bench(back) {
  const c = '#d0924e', ir = '#4e6a5e', L = 50, D = 18, zs = 10.5, zb = [14.6, 20.4], T = 4.8; let s = '';
  // точка: l вдоль скамейки, d от спинки к переду
  const Q = (l, d, z) => back ? P(-d, -l, z) : P(-l, -D + d, z), bar = (pts, w, col, lit = 0) => { const q = M(...pts.map(t => Q(...t))); return pen(q, tone(col, -.76), w + 1.4) + pen(q, tone(col, lit), w) + pen(q, tone(col, lit + .5), w * .26, .8).replace('<path', `<path transform="translate(${n2(-w * .2)} ${n2(-w * .1)})"`); };
  const leg = l => bar([[l, 1, 0], [l, 1, 22]], 2.5, ir) + bar([[l, 1, zs - 1.6], [l, D - 2, zs - 1.6], [l, D - 2, 0]], 2.5, ir);
  const seat = () => { let t = ''; const n = 3, w = (D - 2) / n; for (let i = back ? n - 1 : 0; back ? i >= 0 : i < n; i += back ? -1 : 1) { const d0 = 2 + i * w, d1 = d0 + w - .9; t += fill(poly([Q(0, d0, zs), Q(L, d0, zs), Q(L, d1, zs), Q(0, d1, zs)]), lg(...Q(L, d0, zs), ...Q(0, d0, zs), [[0, tone(c, .52)], [1, tone(c, .26)]]), edge(c, .5)); const e = back ? [Q(L, d1, zs), Q(L, d0, zs)] : [Q(0, d0, zs), Q(0, d1, zs)]; t += back ? fill(poly([Q(0, d0, zs), Q(0, d1, zs), Q(0, d1, zs - 2), Q(0, d0, zs - 2)]), [tone(c, .1), ''], edge(c, .4)) : fill(poly([...e, [e[1][0], e[1][1] + 2], [e[0][0], e[0][1] + 2]]), [tone(c, -.42), ''], edge(c, .4)) + (i === n - 1 ? fill(poly([Q(L, d1, zs), Q(0, d1, zs), Q(0, d1, zs - 2), Q(L, d1, zs - 2)]), [tone(c, -.08), ''], edge(c, .4)) : ''); } return t; };
  const backrest = () => zb.map(z => { const f = back ? 0 : 2.2, on = back ? t => onR(t, 0, 0) : t => onL(t, -D + 2.2, -L), l = back ? -.2 : .06; // доска спинки: лицо, торец, верх
    return on(fill(rect(0, -z - T, L, T, 1), lg(0, -z - T, 0, -z, [[0, tone(c, .48 + l)], [.45, tone(c, .06 + l)], [1, tone(c, -.3 + l)]]), edge(c, .5)) + pen(`M4 ${n2(-z - 2.6)}q8 1 16 0M27 ${n2(-z - 1.8)}q9 -1 17 0`, tone(c, -.5), .5, .6)) + fill(poly([Q(0, 0, z), Q(0, 2.2, z), Q(0, 2.2, z + T), Q(0, 0, z + T)]), [tone(c, back ? .14 : -.44), ''], edge(c, .4)) + fill(poly([Q(0, 0, z + T), Q(0, 2.2, z + T), Q(L, 2.2, z + T), Q(L, 0, z + T)]), [tone(c, .56), ''], edge(c, .4)); }).join('');
  const arm = l => bar([[l, 1.6, 18], [l, D - 3, 17.4], [l, D - 2, zs]], 2.8, c, -.04);
  if (back) s += arm(L - 3) + arm(3) + seat() + leg(L - 3) + backrest() + bar([[L - 3, -.4, 0], [L - 3, -.4, 25.6]], 2.5, ir) + bar([[3, -.4, 0], [3, -.4, 25.6]], 2.5, ir); else s += leg(L - 3) + leg(3) + backrest() + seat() + arm(L - 3) + arm(3);
  return { svg: ink(`<g transform="translate(${back ? -(L - D) / 2 : (L - D) / 2} 0)">${s}</g>`, .7, DARK), w: 70, h: 56 };
}
// ------------------------------------------------------------ пугало
function straws(x, y, a, n, l, seed) { const g = rnd(seed), p = new Pile('#5a2c06'); for (let i = 0; i < n; i++) p.add(blade(x, y, a + (i / (n - 1) - .5) * 86 + (g() - .5) * 12, l * (.8 + g() * .4), .8, tone('#eec05a', (g() - .5) * .6), { prof: 'strap', veins: 0, mid: 0, line: .26, bend: 6, n: 6 }), .2, .2, .4); return p.obj(); }
function scarecrow(back) {
  const p = new Pile('#2c1808'), m = back ? -1 : 1, coat = '#5b86b8', A = [-25 * m, -47], B = [25 * m, -38]; // руки: спереди левая выше, сзади наоборот
  p.add(tube([[0, 0], [0, -56]], 3.6, '#a9703c', { smoothing: false }), 0);
  p.add(straws(A[0], A[1], A[0] < 0 ? 180 : 0, 9, 8, 's1'), 0).add(straws(B[0], B[1], B[0] < 0 ? 180 : 0, 9, 8, 's2'), 0); p.add(straws(-4, -17, -100, 7, 8, 's3'), 0).add(straws(5, -17, -80, 7, 8, 's4'), 0);
  const sl = (E, k) => { const sx = 7 * Math.sign(E[0]), sy = -46 + (E[1] + 42.5) * .3, x = E[0], y = E[1]; return blob([[sx * .4, sy - 4], [lerp(sx, x, .5), lerp(sy, y, .5) - 5], [x, y - 5.6], [x + Math.sign(x) * 1.4, y], [x, y + 5.4], [lerp(sx, x, .5), lerp(sy, y, .5) + 4.6], [sx * .6, sy + 6]], tone(coat, k), { hi: .3 }); };
  p.add(sl(A[0] < B[0] ? B : A, -.14), 0).add(sl(A[0] < B[0] ? A : B, .06), 0); for (const [x, y] of [A, B]) p.over(pen(`M${x} ${y - 5}q${Math.sign(x) * 1.6} 5 0 10`, tone(coat, -.6), 2) + pen(`M${x} ${y - 5}q${Math.sign(x) * 1.6} 5 0 10`, '#e8b04a', 1.2));
  const body = blob([[-8, -51], [-10, -40], [-11, -27], [-12.6, -17], [-6, -15.4], [0, -17], [6, -15], [12.6, -17], [11, -27], [10, -40], [8, -51], [0, -53]], coat, { hi: .34 }); p.add(body, .3); p.over(inside(body.m, pen('M-13 -19.4q6 2.4 13 .4q7 2 13 0', tone(coat, -.5), .6, .7) + (back ? pen('M0 -52Q.6 -34 0 -17', tone(coat, -.55), .8, .8) : pen('M-3 -52Q-4 -34 -3.4 -16', tone(coat, -.6), 1, .9))));
  const patch = (x, y, w, h, c, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx=".7" fill="${c}" stroke="${tone(c, -.6)}" stroke-width=".45"/><rect x="${-w / 2 + .9}" y="${-h / 2 + .9}" width="${w - 1.8}" height="${h - 1.8}" fill="none" stroke="#fff3d0" stroke-width=".5" stroke-dasharray="1.1 1"/></g>`;
  p.over(back ? patch(4.4, -35, 7.4, 7, '#d8623c', 8) + patch(-5, -24, 6, 5.6, '#7cae48', -10) : patch(4.6, -26, 7, 6.6, '#d8623c', -8) + patch(-7.6, -33, 4.4, 5, '#7cae48', 6) + [-44, -36, -28].map(y => `<circle cx="-1" cy="${y}" r="1.35" fill="#ffd23c" stroke="#8a5a10" stroke-width=".4"/>`).join('')); p.over(patch(lerp(0, B[0], .66), lerp(-44, B[1], .66), 5.4, 5, '#e8b04a', m * 14));
  // шарф, голова-тыква, шляпа
  p.add(blob([[-9, -53], [-4, -50], [4, -50], [9, -53], [8, -56.4], [0, -54.6], [-8, -56.4]], '#e0483a'), .3); p.add(blob(back ? [[3, -51], [7, -50.6], [9, -42], [5, -41.4]] : [[-6, -51], [-2.4, -50.4], [-3, -41], [-7, -41.4]], '#e0483a'), .3); p.over(pen(back ? 'M5 -43.6l3.6 -.6M4.6 -46.6l3.6 -.6' : 'M-6.4 -44l3.4 .4M-6 -47l3.4 .4', '#ffd98a', 1.1));
  p.add(at(F.pumpkin(11.4, { stem: false }), 0, -63.4, { k: .92, kx: 1.02 }), .36);
  if (!back) p.over(`<g transform="translate(-2.4 2.3)">` + flat('M-6.6 -65.4l3 -4l2.4 4.4q-2.6 1 -5.4 -.4zM2.4 -65l3 -4.2l2.4 4q-2.4 1.2 -5.4 .2zM-1.4 -62.6l1.6 -2.2l1.4 2.4z', '#4a1c08') + flat('M-6 -64.9l2.4 -2.6l1.6 2.8zM3 -64.6l2.4 -2.8l1.6 2.6z', '#ffd84a') + flat('M-7.4 -60.6Q0 -56 7.4 -60.4Q5 -54.6 0 -54.4T-7.4 -60.6z', '#4a1c08') + flat('M-6 -59.4Q0 -56.6 6 -59.2Q4 -55.6 0 -55.4T-6 -59.4z', '#ffd84a') + flat('M-3.4 -58.4h2.4v2h-2.2zM1.6 -55.2v-2h2.2l-.4 1.6z', '#4a1c08') + '</g>');
  p.over('<!--шляпа-->'); const hat = '#dba94a', br = ell(0, -71.6, 16, 4.6), cr = 'M-8.4 -72Q-8 -82 -2 -83.4Q6 -84 7.6 -78Q8.6 -75 8.6 -72Q0 -69 -8.4 -72z', UP = -2.8; p.add(at(obj(fill(br, lg(-16, 0, 16, 0, [[0, tone(hat, .3)], [.5, hat], [1, tone(hat, -.4)]]), edge(hat, .5)) + inside(sil(br), pen([...Array(16)].map((_, i) => { const q = pol(i * 22.5, 1); return M([q[0] * 8, -71.6 + q[1] * 2.6], [q[0] * 16, -71.6 + q[1] * 4.8]); }).join(''), tone(hat, -.4), .6, .6)), sil(br)), 0, UP), .4, .4, 1.6); p.add(at(obj(orb(cr, hat, [-1, -77, 9, 7], { hi: .5 }) + inside(sil(cr), pen('M-6 -72q.4 -6 3 -10M-1 -71q.4 -7 1 -12M4 -71q0 -6 -1 -11', tone(hat, -.4), .6, .6) + pen('M-9 -73.4Q0 -70.4 9 -73.4', '#a8341f', 3.2) + pen('M-9 -73.4Q0 -70.4 9 -73.4', '#e0483a', 2.4)), sil(cr)), 0, UP), .1); p.add(at(F.daisy(3, { n: 10 }), back ? 5 : -6, -73.6 + UP), .3, .3, .8);
  return { svg: ink(p.obj().s, .72, DARK), w: 68, h: 88 };
}
// ------------------------------------------------------------ гном
function gnome(back) {
  const p = new Pile('#2c1420'), coat = '#4f8fd0', red = '#e23b30', hx = back ? 1.4 : -1.6;
  for (const [x, y] of back ? [[5, -.6], [-5, .4]] : [[5.4, -1.4], [-5, 0]]) p.add(blob([[x - 5.4, y - 1], [x - 5.6, y - 4], [x - 1, y - 6.6], [x + 4, y - 6], [x + 5, y - 1.6], [x, y + .4]], '#7a4a28'), .1);
  p.add(blob([[-9, -30], [-13.4, -20], [-14, -8], [-8, -4], [0, -3], [8, -4], [14, -8], [13.4, -20], [9, -30], [0, -32]], coat, { hi: .4 }), .3);
  p.over(back ? pen('M0 -13V-4', tone(coat, -.55), .8, .8) : pen('M-1.6 -13Q-2 -8 -1.6 -3.4', tone(coat, -.55), .8, .8)); p.over(inside(p.m, pen('M-15 -12.6Q0 -8.6 15 -12.6', '#4a2a14', 4.2) + pen('M-15 -12.6Q0 -8.6 15 -12.6', '#7a4a24', 3))); if (!back) p.over(`<rect x="-5" y="-13" width="6.2" height="4.8" rx="1" fill="#ffd23c" stroke="#7a4a10" stroke-width=".6"/><rect x="-3.6" y="-11.7" width="3.4" height="2.2" rx=".4" fill="#7a4a24"/>`);
  const arm = (pts, k, hand) => { p.add(tube(pts, 6.2, tone(coat, k)), .3); p.add(sphere(...hand, 2.9, 2.8, '#ffcfa4', { line: .4, gloss: .4 }), .2); };
  if (!back) {
    arm([[10, -25], [13.4, -18], [8, -14.6]], -.1, [6.6, -14.4]); arm([[-10, -25], [-14, -18.6], [-10, -13.6]], .08, [-9.6, -13]);
    p.add(tube([[-9.6, -13], [-10.4, -29]], 1.2, '#6fae3c', { line: .3 }), .1); p.add(blade(-9.8, -19, 156, 6, 1.6, '#6fae3c', { veins: 0, mid: .3, line: .28 }), .2); p.add(at(F.daisy(4.7, { n: 11 }), -10.6, -31), .3, .3, .9);
    p.add(sphere(hx, -33, 8.8, 8.2, '#ffcfa4', { line: .45, gloss: 0 }), .3);
    const bd = 'M-10.4 -31.4Q-12 -20 -5 -12.4Q-2 -10 .6 -12Q8 -18 7.6 -31Q3 -27.4 -1.6 -28.4Q-6 -27.4 -10.4 -31.4z'; p.add(obj(orb(bd, '#fbf7ee', [-2, -22, 10, 11], { hi: .3, lo: .34 }) + pen('M-7.4 -27Q-8 -20 -4.6 -15M-3.4 -26.6Q-4 -20 -2.4 -13.6M1.4 -26.6Q1.4 -20 -.4 -14M5 -27.6Q4.6 -20 2 -16', '#c8c2d4', .8, .8), sil(bd)), .34, .4, 1.4);
    p.add(blob([[-7.4, -28.6], [-3, -30.4], [-1.6, -28.8], [0, -30.4], [4.6, -28.8], [2, -26.4], [-1.6, -27.4], [-5, -26.2]], '#ffffff', { line: .4 }), .2, .2, .6); p.over(pen('M-7.4 -36.6q1.6 -1.4 3.2 -.6M.4 -37.2q1.8 -.8 3.2 .6', '#fbf7ee', 1.5) + eyeDot(-5.6, -34, 1.6) + eyeDot(1.8, -34, 1.6) + `<ellipse cx="-8" cy="-30.6" rx="1.7" ry="1.1" fill="#ff8f7a" opacity=".7"/><ellipse cx="4.6" cy="-30.6" rx="1.7" ry="1.1" fill="#ff8f7a" opacity=".7"/>`); p.add(sphere(-2, -31, 2.7, 2.3, '#ffb48a', { line: .42 }), .24, .2, .7);
  } else { arm([[-10, -25], [-14, -18], [-11.6, -13]], .08, [-11.4, -12]); arm([[10, -25], [14, -18], [11.6, -13]], -.12, [11.4, -12]); p.add(blob([[-9.4, -40], [-10.4, -31], [-5, -27], [0, -26], [6, -27], [10.4, -31], [9.8, -40]], '#fbf7ee', { lo: .3 }), .3); p.over(pen('M-5 -34q-.6 4 0 7M0 -34v8M5 -34q.6 4 0 7', '#c8c2d4', .8, .8)); }
  const H = new Pile('#4a0c0c'), hat = back ? 'M-11.6 -35Q-9.6 -45 -4 -51Q2 -56 9 -54.4Q12 -53 10.6 -50.6Q7 -50.6 7.6 -47Q11 -41 12.4 -35Q0 -30.6 -11.6 -35z' : 'M-13 -35Q-11 -46 -4 -52Q1 -57 7.6 -55.6Q11.6 -54 10 -51Q6 -51.4 6.6 -47Q9.6 -41 10.4 -35Q-1 -31 -13 -35z'; H.add(obj(orb(hat, red, [-2, -43, 11, 12], { hi: .42 }) + pen(back ? 'M-3 -48q4 2 9 .6M-6.6 -42q6 2.6 13 .4' : 'M-3 -48.6q4 2 8.6 .4M-7 -42.6q6 2.6 13 .4', tone(red, -.5), .8, .7), sil(hat)), 0);
  const bandD = back ? 'M-12.4 -35.4Q0 -31 13 -35.4' : 'M-13.8 -35.4Q-1.4 -31 11.2 -35.4'; H.over(pen(bandD, tone(red, -.72), 4.6) + pen(bandD, tone(red, .12), 3.5) + pen(bandD, tone(red, .55), .9, .7).replace('<path', '<path transform="translate(-.4 -1)"')); H.m += silLine(bandD, 4.6); H.add(sphere(back ? 10.6 : 9.8, back ? -52.4 : -53.2, 2.6, 2.5, '#fff6e4', { line: .4 }), .2, .2, .6); p.add(at(H.obj(), 0, -3.8), .34, .3, 1.4);
  return { svg: ink(p.obj().s, .72, '#3a1c1c'), w: 36, h: 62 };
}
// ------------------------------------------------------------ тележка с цветами
function wheel(x, y, r, sk, lit = 0) { // колесо в плоскости стены: sk наклон плоскости (.5 или -.5)
  const c = tone('#b87a42', lit); let s = `<circle r="${r}" fill="none" stroke="${tone('#b87a42', -.78)}" stroke-width="4"/><circle r="${r}" fill="none" stroke="${c}" stroke-width="2.8"/><circle r="${n2(r + .4)}" fill="none" stroke="${tone('#b87a42', .5 + lit)}" stroke-width=".7" opacity=".8"/>`, v = ''; for (let i = 0; i < 8; i++) v += M(pol(i * 45 + 10, 2.4), pol(i * 45 + 10, r - 1)); s += pen(v, tone('#b87a42', -.78), 2.5) + pen(v, c, 1.5) + `<circle r="2.9" fill="${tone('#b87a42', .1 + lit)}" stroke="${tone('#b87a42', -.78)}" stroke-width=".7"/><circle r="1.1" fill="#c9ced8" stroke="#3c3c42" stroke-width=".4"/>`;
  const t = `matrix(1 ${sk} 0 1 ${n2(x)} ${n2(y)})`; return obj(`<g transform="${t}">${s}</g>`, `<g transform="${t}"><circle r="${r + 2}" fill="currentColor"/></g>`);
}
function cart(back) {
  const c = '#dba45a', z0 = 11, h = 12; let s = ''; const L = 42, W = 20; // спереди длина вдоль a, сзади вдоль b
  const A = back ? W : L, B = back ? L : W, ox = back ? -2 : -5, oy = back ? -4 : -2, Q = (a, b, z) => P(a + ox, b + oy, z);
  const hd = back ? [[-3, -L + 4, 14], [-3, -L - 12, 18]] : [[-L + 4, -3, 14], [-L - 12, -3, 18]], hd2 = back ? [[-W + 3, -L + 4, 14], [-W + 3, -L - 12, 18]] : [[-L + 4, -W + 3, 14], [-L - 12, -W + 3, 18]];
  const bar = q => { const d = M(...q.map(t => Q(...t))); return pen(d, tone('#a9703c', -.75), 3.8) + pen(d, '#a9703c', 2.5) + pen(d, tone('#a9703c', .5), .7, .7).replace('<path', '<path transform="translate(-.3 -.7)"'); };
  s += bar(hd2) + wheel(...(back ? Q(-W, -L * .42, 9) : Q(-L * .58, -W, 9)), 9, back ? -.5 : .5, -.3).s;
  // кузов
  const wallL = onL(planks(A, h, { c, w: 4, hor: true, lit: .08, seed: 'ct1' }) + `<path d="${rect(0, -h, A, h)}" fill="none" ${edge(c, .7)}/>` + [2, A - 2].map(x => fill(rect(x - 1.6, -h - 1, 3.2, h + 1, .4), ['#a9703c', ''], edge('#a9703c'))).join(''), oy, -A + ox), wallR = onR(planks(B, h, { c, w: 4, hor: true, lit: -.26, seed: 'ct2' }) + `<path d="${rect(0, -h, B, h)}" fill="none" ${edge(c, .7)}/>` + [2, B - 2].map(x => fill(rect(x - 1.6, -h - 1, 3.2, h + 1, .4), [tone('#a9703c', -.3), ''], edge('#a9703c'))).join(''), ox, oy);
  const inn = poly([Q(0, 0, z0 + h), Q(-A, 0, z0 + h), Q(-A, -B, z0 + h), Q(0, -B, z0 + h)]); s += flat(inn, '#5a3418') + `<path d="${inn}" fill="none" ${edge(c, .7)}/>`;
  // цветы горкой
  const g = rnd('cart' + back), p = new Pile(), mk = [r => F.daisy(r, { n: 11 }), r => F.gerbera(r, { c: '#ff7a2a' }), r => F.floret(r, { c: '#f7a3b8', shade: '#e0708c', centre: '#ffe06a', sq: .92 }), r => F.rose(r, { c: '#e23a34' }), r => F.floret(r, { c: '#ffd42e', shade: '#f0a018', centre: '#e8892a', sq: .92 }), r => F.floret(r, { c: '#86a8f4', shade: '#4a68c8', centre: '#fff0b0', sq: .92 })], spots = [];
  for (let i = 0; i < 400 && spots.length < 21; i++) { const u = g(), v = g(), hh = 4 + 12 * Math.sin(Math.PI * u) ** .7 * Math.sin(Math.PI * v) ** .7, q = Q(-A * u, -B * v, z0 + h + hh); if (spots.every(o => Math.hypot(o[0] - q[0], (o[1] - q[1]) * 1.1) > 6)) spots.push([...q, u, v]); }
  for (let i = 0; i < 60; i++) { const u = .04 + g() * .92, v = .04 + g() * .92, q = Q(-A * u, -B * v, z0 + h - 1), a = 90 + ((u - v) * (1) * 90) * 1 + (g() - .5) * 40; p.add(blade(q[0], q[1], deg(clamp(a, 10, 170)), 9 + g() * 6, 2.2, vary(tone('#5ba236', (g() - .5) * .34), g, .03, 8), { veins: 0, mid: .3, line: .3, bend: 24 }), .2, .3, .6); }
  spots.sort((a, b) => a[1] - b[1]).forEach(([x, y], i) => p.add(at(mk[i * 5 % 6](3.5 + g() * .7), x, y, { r: g() * 40 }), .34, .4, 1.1)); s += p.s;
  s += `<g transform="translate(0 ${-z0})">${wallL}${wallR}</g>`; const rimD = M(Q(-A, 0, z0 + h), Q(0, 0, z0 + h), Q(0, -B, z0 + h)); s += pen(rimD, tone(c, -.78), 3) + pen(rimD, tone(c, .34), 1.9);
  // свисающие листья и цветы через край
  for (let i = 0; i < 7; i++) { const t = (i + .5) / 7, q = back ? Q(0, -B * t, z0 + h) : Q(-A * t, 0, z0 + h); s += blade(q[0], q[1], (back ? -60 : 240 - 360 + 360) + (g() - .5) * 40, 6 + g() * 3, 1.8, tone('#5ba236', back ? -.14 : .06), { veins: 0, mid: .3, line: .3, bend: 10 }).s; if (i % 2) s += at(mk[(i * 3 + 1) % 6](3), q[0], q[1] + 1.6).s; }
  s += wheel(...(back ? Q(1.4, -L * .42, 9) : Q(-L * .58, 1.4, 9)), 9, back ? -.5 : .5, back ? -.2 : .06).s + bar(hd);
  const lg3 = back ? Q(-3, -4, 0) : Q(-5, -3, 0); s += pen(M(back ? Q(-3, -4, 11) : Q(-5, -3, 11), lg3), tone('#a9703c', -.75), 3.6) + pen(M(back ? Q(-3, -4, 11) : Q(-5, -3, 11), lg3), '#a9703c', 2.4);
  return { svg: ink(`<g transform="translate(${back ? -14 : 14} 0)">${s}</g>`, .74, DARK), w: 88, h: 62 };
}
// ------------------------------------------------------------ снеговик
function snowman(back) {
  const p = new Pile('#4a6a94'), sn = '#eaf3fc', ball = (x, y, r) => { const d = ell(x, y, r, r * .94); return obj(fill(d, rg(x - r * .3, y - r * .4, r * 1.5, [[0, '#ffffff'], [.5, '#f6fafe'], [.8, '#cfe0f2'], [1, '#a9c4e2']]), 'stroke="#6f8fb4" stroke-width=".5"'), sil(d)); }, hx = back ? .8 : -1;
  p.add(blob([[-19, -2], [-15, -5.6], [0, -6.4], [15, -5.6], [19, -2], [10, .8], [-10, .8]], '#f2f8ff', { hi: .2, lo: .2, line: .4 }), 0);
  const twig = (x0, y0, x1, y1, f) => { const o = new Pile(); o.add(tube([[x0, y0], [lerp(x0, x1, .5), lerp(y0, y1, .5) - 1.6], [x1, y1]], 1.7, '#8a5a34', { line: .35 }), 0); for (const [a, b] of f) o.add(tube([[lerp(x0, x1, .74), lerp(y0, y1, .74) - 1], [a, b]], 1.2, '#8a5a34', { line: .3 }), 0); return o.obj(); };
  const m = back ? -1 : 1; p.add(twig(9 * m, -30, 22 * m, -30, [[20 * m, -36], [22 * m, -25]]), 0);
  p.add(ball(0, -13.6, 14.4), .2).add(ball(0, -31, 10.8), .26, .6, 1.6);
  p.add(twig(-9 * m, -32, -23 * m, -40, [[-23 * m, -34.6], [-17 * m, -43]]), .2);
  if (!back) for (const [x, y] of [[-2.4, -33.6], [-2.6, -28], [-2.6, -17]]) p.add(sphere(x, y, 1.6, 1.6, '#4a4a58', { line: .3, gloss: .6 }), .24, .2, .6);
  p.add(ball(hx, -45.4, 9.2), .26, .6, 1.6);
  // красный шарф
  const r = '#e0382e', sc = M([0, 0]) && `M${hx - 8.8} -40.4Q${hx} -35.6 ${hx + 8.8} -40.4`; p.over(pen(sc, tone(r, -.75), 6) + pen(sc, r, 4.8) + pen(sc, tone(r, .5), 1.1, .7).replace('<path', '<path transform="translate(-.4 -1.3)"')); p.m += silLine(sc, 6); const tail = back ? [[3.4, -39], [8, -39.4], [9.4, -28], [5, -27]] : [[-7.6, -38.6], [-3, -37.8], [-3.6, -26.4], [-8.4, -27]]; p.add(blob(tail, r, { k: 8 }), .3); p.over(pen(back ? 'M4.8 -30.4l4.4 -.8M4.4 -33.8l4.4 -.8' : 'M-8 -30.2l4.6 .6M-7.6 -33.6l4.4 .6', '#ffe0a0', 1.4));
  if (!back) {
    p.over(eyeDot(-5, -47.6, 1.5) + eyeDot(2, -47.6, 1.5) + pen('M-5.6 -42.4Q-1.6 -39.6 2.6 -42.6', '#4a3a4a', 1) + `<ellipse cx="-7.4" cy="-44" rx="1.8" ry="1.1" fill="#ff9a92" opacity=".6"/><ellipse cx="4.6" cy="-44" rx="1.8" ry="1.1" fill="#ff9a92" opacity=".6"/>`);
    p.add(horn([[-1.4, -45.4], [-6, -44.6], [-11.6, -43.4]], 4.2, .8, '#ff8a22'), .3, .2, 1);
  }
  // ведро на голове
  const b = '#6f9ccc', bd = `M${hx - 7} -51.4L${hx - 5} -62H${hx + 5.6}L${hx + 7} -51.4Q${hx} -48.4 ${hx - 7} -51.4z`, o = new Pile('#1c2c44'); o.add(obj(fill(bd, lg(hx - 7, 0, hx + 7, 0, [[0, tone(b, .2)], [.28, tone(b, .56)], [.55, b], [1, tone(b, -.46)]]), edge(b, .55)) + inside(sil(bd), pen(`M${hx - 8} -53.6Q${hx} -50.6 ${hx + 8} -53.6M${hx - 7} -59.6Q${hx} -57 ${hx + 7} -59.6`, tone(b, -.5), .8, .8)), sil(bd)), 0); o.add(obj(fill(ell(hx + .3, -62, 5.4, 1.9), [tone(b, .4), ''], edge(b, .55)), sil(ell(hx + .3, -62, 5.4, 1.9))), 0); o.over(pen(`M${hx - 6.4} -53Q${hx - 10} -47 ${hx - 4} -46`, 'none', 0)); p.add(at(o.obj(), 0, 0, { r: back ? 4 : -4 }), .3, .4, 1.4);
  return { svg: ink(p.obj().s, .7, '#3a4a6a'), w: 50, h: 65 };
}
export const DECOR_IDS = Object.keys(decor);
