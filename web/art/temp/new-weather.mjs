// Времена года и погода: значки (171), падающее с неба (214), лежащее на земле (215) и иконка игры (8).
import { smooth, ell, rnd } from './lib.mjs';
import { Pile, obj, sil, silLine, at, inside, ink, blur, orb, sphere, shine, tone, blade, palm, LOBES, tube, fill, flat, pen, lg, rg, M, open, n2, pol, lerp, uid } from './things-kit.mjs';
import { edge, rect } from './things-iso.mjs';
import * as F from './things-fruit.mjs';
import { soft, building } from './new-build.mjs';
import { mound, mapleLeaf, roundLeaf, FALL, deco } from './new-meadow.mjs';

const deg = a => { a = ((a % 360) + 360) % 360; return a > 270 ? a - 360 : a; };
/** Линия с цветным краем и бликом: снежинка, ветер. */
const band = (d, dark, c, w, hi = '#ffffff', e = 1.7) => obj(pen(d, dark, w + e) + pen(d, c, w) + `<g transform="translate(${n2(-w * .12)} ${n2(-w * .16)})">${pen(d, hi, w * .34, .95)}</g>`, silLine(d, w + e));

// ------------------------------------------------------------ облачко значка
const SKY = { day: ['#ffffff', '#eef4fd', '#a9c4ec', '#8fb0e2'], rain: ['#e2e8f3', '#c9d3e6', '#929fc4', '#8488b4'] };
function cloudlet(kind) {
  const [hi, body, gap, low] = SKY[kind], b = [[-4.4, -5.4, 9.8], [7.4, -3.4, 8.6], [-12, 2.4, 7.8], [13.4, 3.6, 6.4], [1.6, 3.8, 7.6], [-5.6, 4.6, 6]], c = ([x, y, r]) => ell(x, y, r, r * .96), m = b.map(q => sil(c(q))).join(''), i = uid('w');
  const puffs = b.map(([x, y, r], j) => (j ? `<g filter="url(#${i})">${flat(ell(x + .3, y + 1, r * 1.02, r), gap, .42)}</g>` : '') + fill(c([x, y, r]), rg(x - r * .18, y - r * .32, r * 1.34, [[0, hi], [.56, hi], [.86, hi, .7], [1, body, .4]]))).join('');
  return obj(inside(m, `<defs><filter id="${i}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation=".8"/></filter></defs>` + `<rect x="-24" y="-20" width="48" height="34" fill="${body}"/>` + puffs + fill('M-24 -20h48v34h-48z', lg(0, -1, 0, 11, [[0, low, 0], [.5, low, .28], [1, low, .8]]))), m);
}
const STARF = (R, r, n = 5) => smooth([...Array(n * 2)].map((_, i) => pol(90 + i * 180 / n, i % 2 ? r : R)), true, 11);
const DROP = 'M0 -5.4C1.7 -2.4 3.5 -.2 3.5 2.1A3.5 3.5 0 0 1 -3.5 2.1C-3.5 -.2 -1.7 -2.4 0 -5.4z';
const flakeArms = (R, k = 1) => [...Array(6)].map((_, i) => { const a = 90 + i * 60, p = (r, da = 0) => pol(a + da, r); return M([0, 0], p(R)) + (k ? M(p(R * .95, 19), p(R * .6), p(R * .95, -19)) + (k > 1 ? M(p(R * .56, 30), p(R * .32), p(R * .56, -30)) : '') : ''); }).join('');

const ICON = {
  spring: () => {
    const p = new Pile('#9a4a66'); for (const [a, l] of [[214, 17], [-30, 17], [96, 15]]) p.add(blade(...pol(a, 6), deg(a), l, 5, '#93c65a', { prof: 'egg', veins: 3, vein: .5, mid: .8, line: .55, bend: 0 }), 0);
    const d = 'M0 1.6C-8.6 -1.6 -11 -11 -6.6 -15.8C-4.2 -18.2 -1.2 -17.4 0 -14.8C1.2 -17.4 4.2 -18.2 6.6 -15.8C11 -11 8.6 -1.6 0 1.6z';
    for (const i of [0, 2, 4, 1, 3]) p.add(at(obj(fill(d, lg(0, -18, 0, 1, [[0, '#ffe9ef'], [.5, '#fbc4d3'], [1, '#ee93b0']]), `stroke="#d2708f" stroke-width=".5" stroke-linejoin="round"`) + pen('M0 -3V-12M-2 -4L-4.6 -11.4M2 -4L4.6 -11.4', '#f3a5bd', .7, .8), sil(d)), 0, 0, { r: i * 72 + 36 }), .22, .3, .9);
    for (let i = 0; i < 11; i++) { const [x, y] = pol(i * 360 / 11 + 8, 5.8 + (i % 2) * 1.6); p.over(pen(M([0, 0], [x, y]), '#fff6e0', .8) + `<circle cx="${n2(x)}" cy="${n2(y)}" r="1.15" fill="#f6b62e" stroke="#c07c14" stroke-width=".25"/>`); }
    p.over(orb(ell(0, 0, 2.7, 2.7), '#b9d160', [0, 0, 2.7, 2.7], { line: .4 })); return [p.obj(), '#8a4260'];
  },
  summer: () => {
    const p = new Pile('#8a5a10'); for (const [r0, l, w, t, o] of [[7.6, 12.4, 4, -.1, 11.25], [7.6, 11.6, 4, .08, 0]]) for (let i = 0; i < 16; i++) { const a = i * 22.5 + o; p.add(blade(...pol(a, r0), deg(a), l, w, tone('#ffc42e', t), { prof: 'egg', veins: 0, mid: .5, line: .5, bend: 0, vc: '#ffe88a' }), .16, .2, .7); }
    p.add(sphere(0, 0, 11.4, 11.4, '#cd8a4c', { line: .6, gloss: .35 }), .28, 0, .8); let s = ''; for (let i = 0; i < 40; i++) { const [x, y] = pol(i * 137.5, 9.6 + (i % 3) * .6); s += `<circle cx="${n2(x)}" cy="${n2(y)}" r=".7" fill="#9a5c28" opacity=".55"/>`; } p.over(inside(sil(ell(0, 0, 11, 11)), s));
    p.over([-4, 4].map(x => `<ellipse cx="${x}" cy="-1.8" rx="1.65" ry="2.3" fill="#3a2416"/><circle cx="${x - .5}" cy="-2.7" r=".7" fill="#fff"/>`).join('') + pen('M-4.8 3Q0 8 4.8 3', '#5a2c14', 1.4) + flat(ell(-7, 2.6, 1.9, 1.3), '#f58a5e', .7) + flat(ell(7, 2.6, 1.9, 1.3), '#f58a5e', .7)); return [p.obj(), '#8a5a14'];
  },
  autumn: () => { const p = new Pile('#6a2410'); p.add(tube([[0, 4], [.8, 12], [4, 19.4]], 2.3, '#b5653a', { line: .5 }), 0); p.add(palm(0, 1, 20.4, '#e4683e', { rot: 90, sq: 1, lobes: LOBES.maple, cut: .62, teeth: .1, tn: 20, line: .6, vein: 1, vc: '#ffd09a' }), .2); return [p.obj(), '#8a3a1c']; },
  winter: () => { const d = flakeArms(18.4, 2), p = new Pile('#3f78ae'); p.add(band(d, '#5f9ad0', '#cfe9fc', 2.9), 0); p.over(fill(STARF(4.8, 3.2, 6), ['#ffffff', ''], 'stroke="#8fc0e8" stroke-width=".5"')); return [p.obj(), '#4f88bd']; },
  sun: () => { const p = new Pile('#9a5a0a'); for (let i = 0; i < 12; i++) { const big = i % 2 === 0, d = smooth([[-3.1, -11.6], [-1.5, big ? -17.4 : -15.6], [0, big ? -20 : -17.8], [1.5, big ? -17.4 : -15.6], [3.1, -11.6]], true, 7); p.add(at(obj(fill(d, lg(0, -20, 0, -11, [[0, '#ffd75e'], [1, '#ffae2e']]), edge('#e09422', .7)), sil(d)), 0, 0, { r: i * 30 }), .14, .2, .6); } p.add(obj(orb(ell(0, 0, 12.6, 12.6), '#ffcb3a', [0, 0, 12.6, 12.6], { hi: .6, lo: .3, line: .7 }) + shine(-4.6, -5.6, 3.6, 2.1, .85), sil(ell(0, 0, 12.6, 12.6))), .2, 0, .8); return [p.obj(), '#b06a14']; },
  cloud: () => [cloudlet('day'), '#6f94c8'],
  rain: () => { const p = new Pile('#3f5a8a'); p.add(at(cloudlet('rain'), 0, -5.6), 0); for (const [x, y] of [[-10, 11.4], [0, 14], [10, 11.4]]) p.add(at(obj(orb(DROP, '#5fb2ee', [0, 1, 3.5, 4.4], { hi: .6, line: .45 }) + shine(-1.1, .6, .6, 1.2, .9, 12), sil(DROP)), x, y, { r: 8 }), 0); return [p.obj(), '#56709f']; },
  snow: () => { const p = new Pile('#5f86b8'); p.add(at(cloudlet('day'), 0, -5.6), 0); for (const [x, y] of [[-10.4, 11.6], [0, 14.4], [10.4, 11.6]]) p.add(at(band(flakeArms(4.4, 0), '#6fa6da', '#e6f4ff', 1.25, '#ffffff', 1), x, y), 0); return [p.obj(), '#6f94c8']; },
  wind: () => {
    const p = new Pile('#3f78ae'); p.add(band('M-19 -1.4H5.4C13 -1.4 14.6 -11.6 7.6 -13C2.6 -13.8 1 -8 5 -6.6', '#6fa6d8', '#d9eefc', 3.2), 0); p.add(band('M-14.6 6.6H12.4C20.4 6.6 20 17.6 12.6 16.6C8.4 16 8.8 11.4 12.2 11.6', '#6fa6d8', '#d9eefc', 3.2), 0); p.add(band('M-19 14.4H1', '#6fa6d8', '#d9eefc', 2.7), 0);
    p.add(at(roundLeaf(14.6, '#8cc04e', 28), -9, -11.6), 0); return [p.obj(), '#4f86ba'];
  },
  moon: () => { const d = 'M3.4 -18.6A18.4 18.4 0 1 0 18 8.6A15 15 0 0 1 3.4 -18.6z', p = new Pile('#8a6414'); p.add(obj(fill(d, lg(-16, -16, 10, 18, [[0, '#fff3c0'], [.45, '#ffdf82'], [1, '#f2b848']]), edge('#e0a83a', .8)) + inside(sil(d), flat(ell(-11, 5, 2.6, 2.2), '#eebc56', .6) + flat(ell(-4, 12.4, 1.8, 1.5), '#eebc56', .6) + flat(ell(-9.6, -6, 1.5, 1.3), '#eebc56', .5)), sil(d)), 0); for (const [x, y, r] of [[11.6, -11, 6.6], [6.6, 1.4, 4.2]]) { const s = STARF(r, r * .52); p.add(at(obj(fill(s, lg(-r, -r, r, r, [[0, '#fff6cc'], [.5, '#ffdc5e'], [1, '#f6b53a']]), edge('#e6a930', .7)), sil(s)), x, y, { r: 10 }), 0); } return [p.obj(), '#a87420']; },
  sunset: () => {
    const p = new Pile('#8a4a14'); for (let i = 0; i < 7; i++) { const a = 90 + (i - 3) * 27, d = smooth([[-2.6, -13.6], [-1.3, -17.6], [0, i % 2 ? -21.4 : -19.6], [1.3, -17.6], [2.6, -13.6]], true, 7); p.add(at(obj(fill(d, ['#ffb648', '']), sil(d)), 0, 5.4, { r: 90 - a }), 0); }
    p.add(obj(orb(ell(0, 5.4, 12, 12), '#ff9440', [0, 5.4, 12, 12], { hi: .6, lo: .28, line: .6 }) + shine(-4, -.6, 3.2, 1.8, .7), sil(ell(0, 5.4, 12, 12))), 0); const h = 'M-20 17C-15 8.6 -7.6 5.4 -.6 7.6C5.4 9.6 9 6.6 13 8C17.6 9.6 19.4 13 20 17Q0 20.4 -20 17z'; p.add(obj(fill(h, lg(0, 6, 0, 19, [[0, '#c0da74'], [.5, '#93bd50'], [1, '#6f9c3c']]), edge('#7fa844', .7)) + inside(sil(h), pen('M-20 14.6Q-8 6.4 1 10.6T20 12.6', '#d9ec9c', 1.1, .7)), sil(h)), .26, 0, -1); return [p.obj(), '#8a5a24'];
  },
  calendar: () => {
    const p = new Pile('#5a3418'); p.add(obj(fill(rect(-15.4, -14.4, 31, 33.6, 3), ['#e2cfae', ''], edge('#c9a878', .6)), sil(rect(-15.4, -14.4, 31, 33.6, 3))), 0); const pg = 'M-16.6 -13.4Q-16.6 -16.4 -13.6 -16.4H13.6Q16.6 -16.4 16.6 -13.4V10.4L9.4 17.6H-13.6Q-16.6 17.6 -16.6 14.6z'; p.add(obj(fill(pg, lg(-14, -14, 14, 18, [[0, '#ffffff'], [1, '#f6ead2']]), edge('#cdb48a', .7)), sil(pg)), .24, .4, 1);
    const hd = 'M-16.6 -13.4Q-16.6 -16.4 -13.6 -16.4H13.6Q16.6 -16.4 16.6 -13.4V-6.6H-16.6z'; p.add(obj(fill(hd, lg(0, -16, 0, -6, [[0, '#f58a72'], [1, '#dc5a44']]), edge('#c84a38', .6)), sil(hd)), 0); const fold = 'M16.6 10.4L9.4 17.6V12.4Q9.4 10.4 11.4 10.4z'; p.add(obj(fill(fold, lg(9, 10, 14, 16, [[0, '#e9d9b8'], [1, '#c9b48c']]), edge('#b89c6c', .5)), sil(fold)), 0);
    let s = ''; for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) { if (j === 3 && i > 2) continue; const x = -11.6 + i * 5.8, y = -2.4 + j * 5; s += i === 2 && j === 1 ? `<circle cx="${n2(x)}" cy="${n2(y)}" r="2.7" fill="#f0705a"/><circle cx="${n2(x)}" cy="${n2(y)}" r="1.1" fill="#fff"/>` : `<rect x="${n2(x - 1.5)}" y="${n2(y - 1.5)}" width="3" height="3" rx=".8" fill="${(i + j) % 4 ? '#c9b89c' : '#a9c47a'}"/>`; } p.over(s);
    for (const x of [-8, 8]) p.add(obj(`<rect x="${x - 1.7}" y="-19.6" width="3.4" height="8" rx="1.7" fill="#d9dde6" stroke="#7d8290" stroke-width=".6"/><rect x="${x - .9}" y="-18.8" width="1" height="5" rx=".5" fill="#fff"/>`, sil(rect(x - 1.7, -19.6, 3.4, 8, 1.7))), .2); return [p.obj(), '#8a5a34'];
  },
};
export const weatherIcon = id => soft(() => { const [o, c] = ICON[id](); return ink(at(o, 0, -21).s, .8, c); });

// ------------------------------------------------------------ падает с неба
const WATER = ['#f4fbff', '#c9e6fa', '#94c6ee'], wet = (d, y0, y1, w = .22) => obj(fill(d, lg(0, y0, 0, y1, [[0, WATER[0]], [.5, WATER[1]], [1, WATER[2]]]), `stroke="#7fb2de" stroke-width="${w}" stroke-linejoin="round"`), sil(d));
const tiny = (x, y, r) => wet(ell(x, y, r, r * 1.1), y - r, y + r, .18);
/** Дубовый лист: волнистые лопасти по бокам. Черешок в (0,0), лист вверх. */
function oakLeaf(l, c) { const e = k => [...Array(23)].map((_, i) => { const t = i / 22; return [k * l * (.05 + .26 * Math.sin(Math.PI * t ** .8) ** .8) * (1 + .3 * Math.sin(t * Math.PI * 7.4 - .6)), -l * (.12 + .88 * t)]; }), p = new Pile('#5a3010'), d = smooth([...e(-1), ...e(1).reverse()], true, 6); p.add(tube([[0, 0], [0, -l * .2]], l * .055, tone(c, -.25), { line: .2 }), 0); p.add(obj(fill(d, lg(-l * .3, -l, l * .3, 0, [[0, tone(c, .4)], [.5, c], [1, tone(c, -.3)]]), `stroke="${tone(c, -.55)}" stroke-width=".25"`) + inside(sil(d), pen(M([0, -l * .1], [0, -l * .94]) + [.3, .48, .66, .82].map(t => M([-l * .2, -l * (t + .13)], [0, -l * t], [l * .2, -l * (t + .13)])).join(''), tone(c, .55), l * .026, .85)), sil(d)), .1); return p.obj(); }
const lacy = (R, dark = '#8fbbe4') => { const p = new Pile('#5f8fc0'); p.add(band(flakeArms(R, 2), dark, '#ffffff', R * .125, '#ffffff', .34), 0); for (let i = 0; i < 6; i++) { const [x, y] = pol(90 + i * 60, R); p.add(obj(`<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(R * .12)}" fill="#fff" stroke="${dark}" stroke-width=".3"/>`, sil(ell(x, y, R * .12, R * .12))), 0); } p.over(fill(ell(0, 0, R * .22, R * .22), ['#ffffff', ''], `stroke="${dark}" stroke-width=".3"`)); return p.obj(); };
const starFlake = R => { const d = STARF(R, R * .46, 6), o = [...Array(6)].map((_, i) => M([0, 0], pol(90 + i * 60, R * .78))).join(''); return obj(fill(d, rg(-R * .2, -R * .3, R * 1.3, [[0, '#ffffff'], [.6, '#f2f8ff'], [1, '#c6dcf5']]), 'stroke="#96bce4" stroke-width=".3" stroke-linejoin="round"') + pen(o, '#bcd6f2', R * .07, .9), sil(d)); };
const FALLING = {
  raindrop: () => { const d = 'M0 -6.2C.5 -3 1 .6 1 3.6A1 1.5 0 0 1 -1 3.6C-1 .6 -.5 -3 0 -6.2z', o = wet(d, -6, 5, .2); return at(obj(o.s + pen('M-.3 -.6V3.2', '#ffffff', .4, .9), o.m), 0, -5.6, { r: 14 }); },
  rainsplash1: () => { const p = new Pile('#5f93c4'); p.add(wet('M-4.6 -.8C-5 -2.6 -5.6 -3.6 -6.4 -4.6C-4.8 -4.4 -3.6 -3.4 -2.8 -2.2C-2.2 -4 -1.4 -5.4 0 -6.8C1.4 -5.4 2.2 -4 2.8 -2.2C3.6 -3.4 4.8 -4.4 6.4 -4.6C5.6 -3.6 5 -2.6 4.6 -.8C3.4 .8 -3.4 .8 -4.6 -.8z', -6.6, .8), 0); p.over(flat(ell(0, -.9, 3, .8), '#ffffff', .8)); for (const q of [[-4.2, -7, .75], [3.8, -7.6, .85], [.4, -9.4, .7]]) p.add(tiny(...q), 0); return p.obj(); },
  rainsplash2: () => { const o = ell(0, -1.8, 7, 2.6), i = ell(0, -1.7, 5, 1.5), p = new Pile('#5f93c4'); p.add(obj(`<path d="${o + i}" fill-rule="evenodd" fill="#d3eafb" stroke="#7fb2de" stroke-width=".25"/>` + pen('M-5.8 -2.4Q-4.4 -4 -.6 -4.1', '#ffffff', .6, .95), `<path d="${o + i}" fill-rule="evenodd" fill="currentColor"/>`), 0); p.add(wet('M-1.5 -1.4C-1.2 -3.4 -.7 -5 0 -6.6C.7 -5 1.2 -3.4 1.5 -1.4C.9 -.8 -.9 -.8 -1.5 -1.4z', -6.4, -1), 0); for (const q of [[-4.6, -5.8, .8], [4.4, -6.2, .85], [0, -8.4, .9]]) p.add(tiny(...q), 0); return p.obj(); },
  fluff: () => { const p = new Pile('#7f8aa0'), y = -6; let h = '', dots = ''; for (let i = 0; i < 15; i++) { const [a, b] = pol(12 + i * 156 / 14, 5.6 + (i % 2) * .7, 0, y); h += M([0, y], [a, b]); dots += `<circle cx="${n2(a)}" cy="${n2(b)}" r=".55" fill="#ffffff" stroke="#b5c4da" stroke-width=".14"/>`; } p.add(obj(pen(h, '#a9b8d0', .5) + pen(h, '#ffffff', .3) + dots, silLine(h, .9)), 0); p.add(tube([[0, y], [.2, -3.2], [0, -1.6]], .36, '#dfe4ee', { line: .14 }), 0); p.add(obj(fill('M0 -2.2C.8 -1.4 .7 -.3 0 .2C-.7 -.3 -.8 -1.4 0 -2.2z', ['#b08a5a', ''], 'stroke="#7a5a34" stroke-width=".16"'), sil('M0 -2.2C.8 -1.4 .7 -.3 0 .2C-.7 -.3 -.8 -1.4 0 -2.2z')), 0); return p.obj(); },
  flake1: () => { const b = [[0, 0, 4.4], ...[...Array(8)].map((_, i) => [...pol(i * 45 + 10, 3.5), 2.1])], m = b.map(([x, y, r]) => sil(ell(x, y, r, r))).join(''); return at(obj(inside(m, `<rect x="-7" y="-7" width="14" height="14" fill="#eaf2fc"/>` + b.slice(1).map(([x, y, r]) => fill(ell(x, y, r, r), rg(x - .5, y - .7, r * 1.3, [[0, '#ffffff'], [.7, '#fbfdff'], [1, '#d6e4f6']]))).join('') + fill(ell(0, 0, 4.2, 4.2), rg(-1, -1.4, 5, [[0, '#ffffff'], [.7, '#ffffff', .9], [1, '#e6effb', .2]]))), m), 0, -5.8); },
  flake2: () => at(starFlake(6), 0, -6), flake3: () => at(lacy(5.6), 0, -6),
  flake4: () => { const p = new Pile('#5f8fc0'); p.add(at(starFlake(3.6), 2.6, -7.6, { r: 14 }), 0); p.add(at(starFlake(4), -2.4, -4, { r: -10 }), .14, .2, .3); return p.obj(); },
  leaf_maple: () => at(mapleLeaf(6.4, '#d9563e', 74, .96), 0, -5), leaf_oak: () => at(oakLeaf(12, '#cc8648'), -2.4, 0, { r: 22 }),
  leaf_birch: () => { const p = new Pile('#7a5a14'); p.add(tube([[-3.6, 0], [-1.6, -2.8]], .5, '#b98a3a', { line: .16 }), 0); p.add(blade(-1.9, -2.4, 56, 9.4, 3.3, '#eec350', { prof: 'heart', teeth: .12, tn: 9, veins: 4, vein: .3, mid: .42, line: .26, bend: 6, vc: '#fff0b0' }), 0); return p.obj(); },
  leaf_rowan: () => { const p = new Pile('#6a3010'), c = '#e88c42', S = [[-5, 0], [-1, -4.6], [4.4, -8.8]]; p.add(tube(S, .5, '#b9653a', { line: .16 }), 0); for (let i = 0; i < 4; i++) { const t = .2 + i * .2, x = lerp(-5, 4.4, t), y = -8.8 * (t ** .95); for (const s of [-1, 1]) p.add(blade(x, y, 43 + s * 62, 4.6 - i * .4, 1.15, tone(c, s < 0 ? -.1 : .12), { prof: 'oval', veins: 0, mid: .26, line: .2, bend: 0, vc: '#ffd9a0' }), .1, .1, .2); } p.add(blade(4, -8.5, 40, 4.4, 1.2, c, { prof: 'oval', veins: 0, mid: .26, line: .2, bend: 0, vc: '#ffd9a0' }), .1, .1, .2); return p.obj(); },
};
const LINEC = { leaf_maple: '#8a2f1e', leaf_oak: '#7a4c22', leaf_birch: '#8f6a1e', leaf_rowan: '#8f4c1e' };
export const falling = id => soft(() => ink(FALLING[id]().s, id === 'flake3' || id === 'fluff' ? .16 : .3, LINEC[id] || '#8fb2dc'));

// ------------------------------------------------------------ лежит на земле
const lay = (o, x, y, k = .5) => ({ s: `<g transform="translate(${n2(x)} ${n2(y)}) scale(1 ${k})">${o.s}</g>`, m: `<g transform="translate(${n2(x)} ${n2(y)}) scale(1 ${k})">${o.m}</g>` });
const PUDDLE = { 1: [[-20, -7], [-17, -11.4], [-7, -13.6], [6, -13.8], [16.4, -11.4], [20.4, -7], [16, -2.4], [5, -.2], [-8, -.2], [-17, -2.8]], 2: [[-34, -9], [-30, -15.4], [-19, -17.6], [-8, -20.6], [5, -21.4], [15, -18.4], [27, -18], [34, -12.4], [31, -6.6], [21, -4.4], [12, -.6], [-3, .2], [-14, -2.6], [-26, -3]] };
/** Лужа: мокрый край, небо и облака внутри. ice - замёрзла. */
function puddle(n, ice) {
  const q = PUDDLE[n], d = smooth(q), xs = q.map(p => p[0]), ys = q.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), w = x1 - x0, inner = smooth(q.map(([x, y]) => { const cx = (x0 + x1) / 2, cy = y0 / 2; return [cx + (x - cx) * .93, cy + (y - cy) * .88 + .3]; }));
  let s = flat(d, ice ? '#b9cce2' : '#8d7a5c') + fill(inner, lg(0, y0, 0, 0, ice ? [[0, '#f6fbff'], [.5, '#dcebf8'], [1, '#bcd5ee']] : [[0, '#dcebfb'], [.45, '#b3d0f1'], [1, '#86afe0']])), g = '';
  const cl = (x, y, r) => [[0, 0, 1], [-1.1, .16, .7], [1.1, .2, .74], [.4, -.24, .66]].map(([a, b, k]) => ell(x + a * r, y + b * r * .5, r * k, r * k * .42)).join('');
  if (!ice) g = blur(flat(cl(x0 + w * .34, y0 * .66, w * .1) + cl(x0 + w * .7, y0 * .42, w * .08), '#ffffff', .85), .4) + pen(`M${n2(x0 + w * .16)} ${n2(y0 * .3)}q${n2(w * .12)} 1.6 ${n2(w * .28)} 1.8`, '#ffffff', .9, .8) + pen(`M${n2(x0 + w * .6)} ${n2(y0 * .82)}h${n2(w * .16)}`, '#ffffff', .7, .7);
  else g = flat(`M${n2(x0 + w * .2)} 2L${n2(x0 + w * .44)} ${n2(y0 - 2)}h${n2(w * .1)}L${n2(x0 + w * .32)} 2z`, '#ffffff', .55) + pen('M-6 -10L-14 -13.6L-22 -13M-14 -13.6L-15.6 -17M-6 -10L-9 -5.6L-17 -4.4M-9 -5.6L-7 -2.4M-6 -10L4 -12.4L10 -17.4M4 -12.4L16 -10.4L24 -12.6M16 -10.4L20 -6.6M-6 -10L3 -6L9 -3.4M3 -6L12 -6.6', '#ffffff', .95) + pen('M-6 -9.6L4 -12L16 -10L24 -12.2M-6 -9.6L-14 -13.2', '#9fbedd', .3, .8);
  return obj(s + inside(sil(inner), g), sil(d));
}
const twig = (x, y, a, l, side, c) => { const p = new Pile('#4a2c18'), e = pol(a, l, x, y), m = pol(a, l * .5, x, y), v = (q, k) => [q[0], y + (q[1] - y) * k], E = v(e, .5), C = v(m, .5); p.add(tube([[x, y], [C[0], C[1] - .8], E], 1.05, c, { line: .26 }), 0); const br = pol(a + side * 34, l * .4, C[0], C[1]), B = [br[0], C[1] + (br[1] - C[1]) * .6]; p.add(tube([[C[0], C[1] - .8], B], .75, tone(c, .1), { line: .22 }), .1, 0, .3); for (const [bx, by] of [E, B, [lerp(x, E[0], .3), lerp(y, E[1], .3) - 1], [lerp(x, E[0], .76), lerp(y, E[1], .76) - 1.1]]) p.add(obj(orb(ell(bx, by - .2, 1.15, .95), '#a9b25a', [bx, by, 1.15, .95], { line: .24 }), sil(ell(bx, by - .2, 1.15, .95))), .12, 0, .3); return p.obj(); };
const GROUND = {
  leaves1: () => { const p = new Pile('#5a4a24'); [[-15, -2, 5.2, 0, 150], [-6.4, -5.2, 4.8, 1, 60], [-1, -.8, 5.4, 2, 200], [7, -4.6, 5, 0, 20], [15.4, -1.4, 5, 3, 110], [-11, -7.4, 4.2, 4, -30], [13, -7.6, 4, 1, 80]].forEach(([x, y, r, c, a], i) => p.add(i % 3 === 1 ? lay(roundLeaf(r * 2, FALL[c], a), x, y, .56) : lay(mapleLeaf(r, FALL[c], a, 1), x, y, .5), i ? .24 : 0, .3, .6)); return [p.obj(), '#8a5a30']; },
  leaves2: () => {
    const p = new Pile('#5a2c14'), g = rnd('pile'), top = x => 21 * Math.max(0, Math.cos(x / 28.6 * Math.PI / 2)) ** .72, L = [], leaf = (x, y, r) => L.push([x, y, r, Math.floor(g() * 6), g() * 360]);
    for (let i = 0; i < 15; i++) { const x = (i / 14 - .5) * 51; leaf(x, -top(x) * .92 - 1.2, 5 + g()); leaf(x * .98 + (g() - .5) * 2, -1.8 - g() * 1.2, 5 + g() * .8); } // по краю кучи и по низу
    for (let i = 0; i < 58; i++) { const x = (i * .618 % 1 - .5) * 47; leaf(x + (g() - .5) * 2, -2 - (top(x) - 3) * g(), 4.8 + g() * 1.6); }
    L.sort((q, w) => q[1] - w[1]); const base = smooth([[-23, -2], [-19, -9], [-10, -16], [0, -18.6], [10, -16], [19, -9], [23, -2], [12, -.6], [-12, -.6]]); p.add(obj(fill(base, lg(0, -20, 0, 0, [[0, '#d2844a'], [1, '#a85f36']])), sil(base)), 0);
    L.forEach(([x, y, r, c, a], i) => p.add(i % 4 === 3 ? at(roundLeaf(r * 1.9, FALL[c], deg(a)), x, y) : at(mapleLeaf(r, FALL[c], a, .74), x, y), .28, .3, .8)); return [p.obj(), '#8a4a28'];
  },
  drift1: () => { const p = new Pile('#7f8fb4'); p.add(mound(38, 13, 0, 0, 'g1'), 0); return [p.obj(), '#a3b2d6']; },
  drift2: () => { const p = new Pile('#7f8fb4'); p.add(mound(54, 17, 17, -2.6, 'g2'), 0); p.add(mound(70, 23, -10, 0, 'g3'), .12, 0, .6); p.add(mound(34, 9, 26, 1.4, 'g4'), .12, 0, .5); return [p.obj(), '#a3b2d6']; },
  puddle1: () => [puddle(1), '#a8946e'], puddle2: () => [puddle(2), '#a8946e'],
  ice: () => { const p = new Pile('#7f8fb4'); p.add(puddle(2, 1), 0); p.add(mound(24, 5.6, -25, -1.6, 'i1'), .1, 0, .3); p.add(mound(28, 5.4, 16, 1.2, 'i2'), .1, 0, .3); p.add(mound(17, 4.4, 31, -8, 'i3'), .1, 0, .3); p.add(mound(16, 4, -9, .8, 'i4'), .1, 0, .3); return [p.obj(), '#9fb0d2']; },
  twigs: () => { const p = new Pile('#4a2c18'); p.add(twig(-22, -3.4, 18, 27, 1, '#96694a'), 0); p.add(twig(23, -2.6, 165, 25, -1, '#a8785a'), .2, .2, .7); p.add(twig(-13, .4, 8, 25, -1, '#8a5f44'), .2, .2, .7); return [p.obj(), '#6f4a30']; },
};
export const onGround = id => soft(() => { const [o, c] = GROUND[id](); return ink(o.s, .44, c); });

// ------------------------------------------------------------ иконка игры: домик и большой подсолнух на мягком зелёном
export function appIcon() {
  let s = `<rect width="100" height="100" fill="#c5d594"/>` + fill('M0 0h100v100h-100z', rg(50, 36, 74, [[0, '#f6f8d6'], [.42, '#dbe7ad'], [1, '#a9bf6e']])), rays = ''; for (let i = 0; i < 14; i++) { const a = i * 360 / 14 + 6, p = pol(a - 5.4, 120, 48, 40), q = pol(a + 5.4, 120, 48, 40); rays += M([48, 40], p, q) + 'z'; } s += blur(flat(rays, '#ffffff', .24), .5);
  s += fill('M-2 73C16 64 38 62 58 66C76 69.6 90 68 102 63V102H-2z', lg(0, 62, 0, 100, [[0, '#cfe08c'], [.4, '#aecb68'], [1, '#86a94a']])) + blur(flat(ell(43, 84.5, 37, 5.6), '#5f7f2e', .38), 1.1);
  s += `<g transform="translate(39.5 87.5) scale(.44)">${building('house_1')}</g>`;
  s += fill('M-2 91C22 84 40 91 60 90C78 89 92 85 102 86V102H-2z', lg(0, 85, 0, 100, [[0, '#c3da7c'], [1, '#93b554']]));
  const p = new Pile('#4a5a1c'); p.add(tube([[80, 104], [78.6, 84], [75.6, 62]], 3.4, '#8ab64a', { line: .3 }), 0); for (const [x, y, a, l, t] of [[79, 88, 150, 19, .1], [79.6, 91, 28, 18, -.06]]) p.add(blade(x, y, a, l, 6.4, tone('#8fc04e', t), { prof: 'heart', veins: 4, vein: .4, mid: .6, line: .34, bend: 26, vc: '#dff0ac' }), .2, .3, .8); p.add(at(F.sunflower(23.5, { sq: .98, c: '#ffc832' }), 74.6, 52, { r: -8 }), .3, .4, 1.6); s += soft(() => ink(p.obj().s, .42, '#7a5a1e'));
  for (const [id, x, y, k] of [['tuft2', 26, 97.4, .5], ['daisy', 11, 97, .66], ['tuft1', 60, 97, .5], ['daisy', 49, 98.4, .56]]) s += `<g transform="translate(${x} ${y}) scale(${k})">${deco(id)}</g>`; return s;
}
