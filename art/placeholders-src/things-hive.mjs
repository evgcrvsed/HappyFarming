// Улей для листа 259: плетёный колпак на деревянной подставке, осенью с листьями, зимой в шарфе и под снегом.
import { ell, rnd } from './lib.mjs';
import { Pile, obj, sil, at, ink, inside, orb, tone, vary, tube, blade, sphere, fill, flat, pen, lg, rg, n2 } from './things-kit.mjs';
import { posy } from './things-build.mjs';

const STRAW = '#ecbb5c', WOOD = '#b98350', DARK = '#3f2817', N = 7, Z = 4.9, SQ = .36;
const radius = i => 18.4 * Math.sqrt(1 - (i / (N + .35)) ** 2.5), low = i => -10.5 - i * Z;
/** Дуга по передней стороне колпака на высоте y: от левого края до правого. */
const arc = (r, y, back = false) => `M${n2(-r)} ${n2(y)}A${n2(r)} ${n2(r * SQ)} 0 0 ${back ? 1 : 0} ${n2(r)} ${n2(y)}`;

function coil(i) {                                             // один виток соломенного жгута со стежками
  const r = radius(i), y = low(i), h = Z + 1.5, g = rnd('coil' + i), c = vary(STRAW, g, .02, 3);
  const d = `M${n2(-r + 1.4)} ${n2(y - h)}Q${n2(-r - 1.5)} ${n2(y - h / 2)} ${n2(-r)} ${n2(y)}A${n2(r)} ${n2(r * SQ)} 0 0 0 ${n2(r)} ${n2(y)}Q${n2(r + 1.5)} ${n2(y - h / 2)} ${n2(r - 1.4)} ${n2(y - h)}A${n2(r)} ${n2(r * SQ)} 0 0 1 ${n2(-r + 1.4)} ${n2(y - h)}z`;
  let s = fill(d, lg(-r, 0, r, 0, [[0, tone(c, -.05)], [.2, tone(c, .42)], [.45, tone(c, .12)], [.76, tone(c, -.26)], [1, tone(c, -.5)]]), `stroke="${tone(c, -.7)}" stroke-width=".34" stroke-linejoin="round"`), st = '';
  const n = Math.max(4, Math.round(r * .8));
  for (let k = 0; k <= n; k++) { const a = (-82 + 164 * (k + (i % 2) * .5) / n) * Math.PI / 180, x = Math.sin(a) * r, yy = y + Math.cos(a) * r * SQ; st += `M${n2(x + 1)} ${n2(yy - h * .78)}Q${n2(x - .1)} ${n2(yy - h * .5)} ${n2(x - .9)} ${n2(yy - h * .16)}`; }
  s += inside(sil(d), pen(st, tone(c, -.5), .62, .5) + pen(arc(r, y - .5), tone(c, -.62), 1.5, .34) + pen(arc(r, y - h * .66), tone(c, .7), 1, .5));
  return obj(s, sil(d));
}

export function hive(back, season = '') {
  const p = new Pile('#2c1808'), cold = season === 'winter';
  for (const [x, y] of [[-13, -.6], [13.4, -.8], [.6, 2.4]]) p.add(tube([[x * .94, -8], [x, y]], 3.6, WOOD, { smoothing: false }), .2);
  const top = ell(0, -9.6, 22, 8.2), edge = `M-22 -9.6A22 8.2 0 0 0 22 -9.6V-6.6A22 8.2 0 0 1 -22 -6.6z`;                          // доска под ульем
  p.add(obj(fill(edge, lg(-22, 0, 22, 0, [[0, tone(WOOD, .1)], [.35, tone(WOOD, -.06)], [1, tone(WOOD, -.5)]]), `stroke="${tone(WOOD, -.7)}" stroke-width=".4"`), sil(edge)), .25);
  p.add(obj(fill(top, lg(-20, -16, 18, -3, [[0, tone(WOOD, .55)], [.5, tone(WOOD, .28)], [1, tone(WOOD, -.1)]]), `stroke="${tone(WOOD, -.6)}" stroke-width=".4"`) + inside(sil(top), pen('M-20 -7.4H20M-21 -11.4H21M-14 -4.4H14', tone(WOOD, -.4), .5, .5)), sil(top)), 0);
  if (!back) { const b = 'M-15.4 -5.6L-7 -9.4L-1.6 -6.4L-9.8 -2.2z'; p.add(obj(fill(b, lg(-15, -8, -3, -3, [[0, tone(WOOD, .6)], [1, tone(WOOD, .1)]]), `stroke="${tone(WOOD, -.6)}" stroke-width=".45" stroke-linejoin="round"`), sil(b)), .34); }
  for (let i = 0; i < N; i++) p.add(coil(i), i ? .1 : .42, 0, i ? .5 : 1.8);
  const rr = radius(N - 1) - .6, y0 = low(N) + 1.2, dome = `M${n2(-rr)} ${n2(y0)}C${n2(-rr * .92)} ${n2(y0 - 7.4)} ${n2(rr * .92)} ${n2(y0 - 7.4)} ${n2(rr)} ${n2(y0)}A${n2(rr)} ${n2(rr * SQ)} 0 0 1 ${n2(-rr)} ${n2(y0)}z`;      // макушка
  p.add(obj(fill(dome, lg(-rr, y0 - 6, rr, y0 + 3, [[0, tone(STRAW, .3)], [.35, tone(STRAW, .36)], [.7, tone(STRAW, -.08)], [1, tone(STRAW, -.42)]]), `stroke="${tone(STRAW, -.7)}" stroke-width=".34"`) + inside(sil(dome), pen(arc(rr * .78, y0 - 2), tone(STRAW, -.5), .9, .5) + pen(arc(rr * .74, y0 - 3), tone(STRAW, .7), .9, .5) + pen([-.8, -.45, -.1, .25, .6].map(k => `M${n2(k * rr + 1.2)} ${n2(y0 - 1 + (1 - k * k) * 2)}l-1.6 2.6`).join(''), tone(STRAW, -.5), .6, .5)), sil(dome)), .1, 0, .5);
  p.add(tube([[-2.6, low(N) - 3], [-1.8, low(N) - 6.8], [1.8, low(N) - 6.8], [2.6, low(N) - 3]], 2.1, tone(STRAW, -.06)), .2);
  if (!back) {                                                 // вход смотрит влево вниз, из него выглядывает капля мёда
    const x = -6.6, y = -14.8;
    p.over(fill(ell(x, y, 5.7, 6.1), rg(x - 1, y - 2, 7, [[0, tone(STRAW, .5)], [.8, tone(STRAW, .1)], [1, tone(STRAW, -.4)]]), `stroke="${tone(STRAW, -.72)}" stroke-width=".4"`) + fill(ell(x + .3, y + .2, 4, 4.5), rg(x + 1.4, y + 1.6, 6, [[0, '#6b3d1c'], [1, '#33190c']])));
    p.over(orb('M-9.6 -11.6q.2 -1.2 1.5 -1.1t1.5 1q.1 1.6 -.3 3t-1.4 .3q-.9 -1.2 -1.3 -3.2z', '#f6a821', [-8.1, -10.6, 1.8, 2.4], { line: .3, hi: .7 }));
  }
  const g = rnd('hive' + season);
  if (season === 'autumn') {
    const leaves = ['#e07a2c', '#d2492e', '#f0b334', '#c9692b', '#eaa03a'];
    for (let i = 0; i < 15; i++) { const a = (-86 + i * 12.3) * Math.PI / 180, x = Math.sin(a) * 18.8, y = low(3) + Math.cos(a) * 18.8 * SQ * .9; p.add(blade(x, y, 40 + g() * 260, 6.6, 2.5, leaves[i % 5], { prof: 'egg', veins: 2, mid: .4, line: .3 }), .24, .4, .8); }
    p.add(at(sphere(0, 0, 5.4, 4.4, '#ee8a2c', { gloss: .4 }), 15.6, -3.4), .3).over(pen('M15.6 -7.8v3.4M13 -7q-1.6 3 0 6.6M18.2 -7q1.6 3 0 6.6', '#b9571a', .7, .6) + pen('M15.6 -7.6q.2 -1.8 1.4 -2.4', '#5f7a2c', 1.3));
    for (const [x, y, c] of [[-17, -1, 0], [-12, .8, 2], [9, 2, 1]]) p.add(blade(x, y, 20 + g() * 140, 6, 2.3, leaves[c], { prof: 'egg', veins: 2, mid: .4, line: .3 }), .2);
  } else if (cold) {
    const red = '#d5504a', r = radius(2) + .9, y = low(2) - .4, d = `M${n2(-r)} ${n2(y - 5)}Q${n2(-r - 1.2)} ${n2(y - 2)} ${n2(-r)} ${n2(y)}A${n2(r)} ${n2(r * SQ)} 0 0 0 ${n2(r)} ${n2(y)}Q${n2(r + 1.2)} ${n2(y - 2)} ${n2(r)} ${n2(y - 5)}A${n2(r)} ${n2(r * SQ)} 0 0 1 ${n2(-r)} ${n2(y - 5)}z`;
    let rib = ''; for (let k = -8; k <= 8; k++) { const a = k * 10 * Math.PI / 180, x = Math.sin(a) * r, yy = y + Math.cos(a) * r * SQ; rib += `M${n2(x)} ${n2(yy - 5)}V${n2(yy)}`; }
    p.add(obj(fill(d, lg(-r, 0, r, 0, [[0, tone(red, .1)], [.25, tone(red, .4)], [.6, red], [1, tone(red, -.42)]]), `stroke="${tone(red, -.7)}" stroke-width=".36"`) + inside(sil(d), pen(rib, tone(red, -.35), .5, .6) + pen(arc(r, y - 2.6), '#fff4e2', 1.5, .85)), sil(d)), .3);
    if (!back) p.add(obj(fill('M6 -21.6q4 1.4 5.8 .4l1.8 11.6q-3 1.4 -6 .2z', lg(5, -20, 14, -10, [[0, tone(red, .35)], [1, tone(red, -.2)]]), `stroke="${tone(red, -.7)}" stroke-width=".36"`) + pen('M8 -9.6v2.4M10 -9.4v2.4M12 -9.6v2.4', tone(red, -.1), .9), sil('M6 -21.6q4 1.4 5.8 .4l1.8 11.6q-3 1.4 -6 .2z')), .3);
    const cap = `M${n2(-radius(4) - 1.4)} ${n2(low(4) - 1)}Q${n2(-radius(5) - 3)} ${n2(low(N) - 3)} -4 ${n2(low(N) - 8.4)}Q1 ${n2(low(N) - 10.6)} 6 ${n2(low(N) - 7.6)}Q${n2(radius(5) + 2.6)} ${n2(low(N) - 3)} ${n2(radius(4) + 1.2)} ${n2(low(4) - 1.4)}q.4 3.6 -2.4 3.8t-3.4 -1q-1.4 3.8 -4.2 3.4t-3.2 -1.6q-1.6 3 -4.4 2.6t-3.6 -2.4q-1.8 2.6 -4.6 1.6t-2.6 -3.4q-2.6 .8 -2.8 -3z`;
    p.add(obj(fill(cap, lg(-12, -50, 12, -26, [[0, '#ffffff'], [.5, '#fbf9ff'], [1, '#c9cfe8']]), 'stroke="#8f98bd" stroke-width=".34"') + inside(sil(cap), pen('M-13 -33q3 -11 11 -15', '#ffffff', 2.4, .9)), sil(cap)), .26);
    for (const [x, w] of [[-16, 8], [15, 9]]) { const d2 = `M${x - w} .6q1 -4.6 ${w * .8} -5t${w * 1.2} 5q-${w} 1.6 -${w * 2} 0z`; p.add(obj(fill(d2, lg(x, -5, x, 1, [[0, '#ffffff'], [1, '#d5daee']]), 'stroke="#98a1c4" stroke-width=".3"'), sil(d2)), .16); }
  } else p.add(at(posy(12, 9, { seed: 'hv1', r: 2 }), -15, .4), .2).add(at(posy(10, 7, { seed: 'hv2', r: 1.9, colors: ['#ffd23c', '#ffffff', '#f59bb4'] }), 15, .2), .2);
  return ink(p.s, .6, DARK);
}
