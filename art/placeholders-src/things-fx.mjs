// Временные картинки: мелкие эффекты (листы 90-91). На экране они 5-14 точек, поэтому формы крупные, простые и без тёмной обводки.
import { smooth, ell, rnd } from './lib.mjs';
import { Pile, obj, sil, silLine, at, inside, shine, tone, blade, puff, fill, flat, pen, lg, rg, M, open, n2, pol, lerp } from './things-kit.mjs';
import { poly } from './things-iso.mjs';
import { coin, coinMark, note, heart } from './things-ui.mjs';
import { feather } from './things-items.mjs';

const WATER = '#b4e4ff', GOLD = '#ffc52e';
/** Мягкая форма: свет сверху слева, край чуть темнее самой краски. */
const soft = (d, c, [x, y, rx, ry], { hi = .7, lo = .26, w = 1, e = -.4 } = {}) => obj(fill(d, rg(x - rx * .34, y - ry * .42, Math.max(rx, ry) * 1.55, [[0, tone(c, hi)], [.42, tone(c, .14)], [1, tone(c, -lo)]]), `stroke="${tone(c, e)}" stroke-width="${w}" stroke-linejoin="round"`), sil(d));
/** Корона брызг: зубцы воды вокруг лунки и капли над ними. */
function splash(tips, w, drops) {
  const L = [[-w, 7]], n = tips.length; tips.forEach(([x, y], i) => { L.push([x, y]); if (i < n - 1) L.push([(x + tips[i + 1][0]) / 2 * .82, 1.6 + Math.abs(x + tips[i + 1][0]) * .02]); }); L.push([w, 7], [w * .66, 11.6], [0, 13.4], [-w * .66, 11.6]);
  const p = new Pile(tone(WATER, -.6)); p.add(soft(smooth(L, true, 7), WATER, [0, 0, w, 14], { lo: .34, w: 1.1 }), 0);
  p.over(`<ellipse cy="7.4" rx="${n2(w * .66)}" ry="3.2" fill="${tone(WATER, -.3)}" opacity=".7"/><ellipse cy="8.2" rx="${n2(w * .56)}" ry="2.2" fill="#ffffff" opacity=".85"/>` + tips.map(([x, y]) => pen(`M${n2(x * .94)} ${n2(y + 3)}Q${n2(x * .8)} ${n2(y * .3)} ${n2(x * .72)} 3`, '#ffffff', 1.7, .85)).join(''));
  for (const [x, y, r] of drops) p.add(soft(ell(x, y, r, r * 1.1), WATER, [x, y, r, r], { lo: .34, w: 1 }), 0); return p.obj();
}
const dropPath = 'M0 -20C4 -12 13.4 -4 13.4 6.4A13.4 13 0 0 1 -13.4 6.4C-13.4 -4 -4 -12 0 -20z';
const starPath = (R, r, n = 5) => poly([...Array(n * 2)].map((_, i) => pol(90 + i * 180 / n, i % 2 ? r : R)));
const spark = (R, k) => `M0 ${-R}Q${n2(R * k)} ${n2(-R * k)} ${R} 0Q${n2(R * k)} ${n2(R * k)} 0 ${R}Q${n2(-R * k)} ${n2(R * k)} ${-R} 0Q${n2(-R * k)} ${n2(-R * k)} 0 ${-R}z`;
const clod = (r, sd) => { const g = rnd('clod' + sd), c = '#80532e', d = smooth([...Array(8)].map((_, i) => { const q = pol(i * 45 + g() * 14, r * (.86 + g() * .22)); return [q[0], q[1] * .86]; }), true, 9); let b = ''; for (let i = 0; i < 7; i++) { const q = pol(g() * 360, r * .7 * Math.sqrt(g())); b += `<ellipse cx="${n2(q[0])}" cy="${n2(q[1] * .8)}" rx="${n2(r * .13)}" ry="${n2(r * .09)}" fill="${tone(c, i % 2 ? .5 : -.5)}" opacity=".8"/>`; } return obj(soft(d, c, [0, 0, r, r * .86], { hi: .5, lo: .44, e: -.6 }).s + inside(sil(d), b), sil(d)); };
const ring = (rx, ry, w) => { const d = ell(0, 0, rx, ry) + ell(0, 0, rx - w, ry - w * .62); return obj(`<g fill-rule="evenodd">${fill(d, lg(-rx, -ry, rx, ry, [[0, '#ffffff'], [.5, '#e4f6ff'], [1, WATER]]), `stroke="${tone(WATER, -.3)}" stroke-width=".7"`)}</g>`, `<path fill-rule="evenodd" d="${d}" fill="currentColor"/>`); };
const paper = (d, c, box, fold) => obj(soft(d, c, box, { hi: .5, lo: .2, w: .9 }).s + inside(sil(d), flat(fold, tone(c, -.36), .5)), sil(d));
/** Язык пламени. x - куда клонится верхушка; ширина у всех трёх кадров одна, чтобы костёр не прыгал. */
function flame(x) {
  const f = (k, t) => { const X = v => n2(v * k), Y = v => n2(-v * k); return `M0 0C${X(-8)} 0 ${X(-13)} ${Y(4)} ${X(-12.8)} ${Y(11)}C${X(-12.6)} ${Y(15)} ${X(-10.4)} ${Y(17)} ${X(-11 + t * .2)} ${Y(21.6 + t * .3)}C${X(-7.6)} ${Y(20)} ${X(-6)} ${Y(17.4)} ${X(-5.8)} ${Y(15)}C${X(-6.4)} ${Y(21)} ${X(-3 + t * .4)} ${Y(27)} ${X(t)} ${Y(34)}C${X(1.4 + t * .8)} ${Y(28)} ${X(6.8)} ${Y(23)} ${X(6.2)} ${Y(14)}C${X(8)} ${Y(14.6)} ${X(9.6)} ${Y(16.4)} ${X(10.8 + t * .2)} ${Y(20 - t * .3)}C${X(11.4)} ${Y(16)} ${X(13.4)} ${Y(13)} ${X(12.8)} ${Y(9)}C${X(12)} ${Y(3)} ${X(7)} 0 0 0z`; };
  const a = f(1, x), b = f(.7, x * .9), c = f(.42, x * .7); return obj(fill(a, lg(0, 0, x, -34, [[0, '#ee6a1c'], [.55, '#f58a24'], [1, '#f7a13a']]), 'stroke="#d8591c" stroke-width=".5" stroke-linejoin="round"') + `<g transform="translate(0 -.6)">${fill(b, lg(0, 0, 0, -24, [[0, '#ffae2a'], [.5, '#ffc238'], [1, '#ffd45a']]))}</g><g transform="translate(0 -1.2)">${fill(c, lg(0, 0, 0, -14, [[0, '#fff6d8'], [1, '#fff0b4']]))}</g>`, sil(a));
}
const jet = () => { // зонтик фонтана: столбик и струи по сторонам
  const p = new Pile(tone(WATER, -.6)), arc = (x, y, w, h) => { const o = open([[0, -h], [x * .56, -h + 1.4], [x * .9, -h * .62], [x, y]]); return obj(pen(o, tone(WATER, -.42), w + 1.4) + pen(o, WATER, w) + `<g transform="translate(-.5 -.7)">${pen(o, '#ffffff', w * .4, .95)}</g>`, silLine(o, w + 1.4)); };
  for (const k of [-1, 1]) { p.add(arc(k * 15, -5, 3.6, 31), 0); p.add(arc(k * 9, -9, 3.2, 31.6), 0); } const m = 'M-3 0Q-1.8 -16 -2.6 -30Q0 -35 2.6 -30Q1.8 -16 3 0z'; p.add(soft(m, WATER, [0, -16, 4, 17], { lo: .3 }), 0); p.over(pen('M-.8 -3Q0 -16 -.6 -29', '#ffffff', 1.5, .9));
  for (const [x, y, r] of [[-15.6, -1.6, 2.2], [15.6, -1.6, 2.2], [-9.4, -4.6, 1.8], [9.4, -4.6, 1.8]]) p.add(soft(ell(x, y, r, r * 1.2), WATER, [x, y, r, r]), 0); return p.obj(); };
const zed = (x, y, k) => { const d = `M${n2(x - 7 * k)} ${n2(y - 8 * k)}H${n2(x + 7 * k)}L${n2(x - 7 * k)} ${n2(y + 8 * k)}H${n2(x + 7 * k)}`; return obj(pen(d, '#4a86c8', 7.6 * k) + pen(d, '#bfe6ff', 4.6 * k) + `<g transform="translate(${n2(-.5 * k)} ${n2(-.8 * k)})">${pen(d, '#ffffff', 1.5 * k, .9)}</g>`, silLine(d, 7.6 * k)); };
const ribbon = c => { let s = '', m = ''; const N = 36, q = i => { const t = i / N; return [lerp(-19, 19, t), 7.6 * Math.sin(t * Math.PI * 3.4 + .5)]; }; for (let j = 0; j < 4; j++) { const a = [], b = []; for (let i = j * 9; i <= (j + 1) * 9; i++) { const [x, y] = q(i); a.push([x - 1.6, y - 5.4]); b.push([x + 1.6, y + 5.4]); } const d = poly([...a, ...b.reverse()]), up = j % 2; s += `<path d="${d}" fill="${tone(c, up ? -.34 : .16)}" stroke="${tone(c, -.5)}" stroke-width=".9" stroke-linejoin="round"/>`; if (!up) s += pen(open(a.slice(1, -1).map(([x, y]) => [x + .4, y + 2.4])), '#ffffff', 1.3, .55); m += sil(d); } return obj(s, m); };
const petal = (d, c, v) => obj(fill(d, lg(-6, -14, 6, 14, [[0, '#ffffff'], [.5, tone(c, .2)], [1, tone(c, -.26)]]), `stroke="${tone(c, -.34)}" stroke-width=".9"`) + pen(v, tone(c, -.3), 1.2, .6), sil(d));

export const effects = {
  fx_drop: () => obj(soft(dropPath, WATER, [0, 3, 14, 17], { hi: .9, lo: .4, w: 1.2 }).s + pen('M-8.4 6Q-7.8 12.6 -1.4 14.4', '#ffffff', 2.4, .85) + shine(-4.4, -2.6, 2.1, 4.6, .95, 24), sil(dropPath)),
  fx_splash1: () => splash([[-17, -7], [-2, -14], [16, -8]], 12.6, [[-19, -15.4, 2.7], [6, -20, 3], [20, -16.4, 2.4]]),
  fx_splash2: () => splash([[-23, -4], [-12.6, -13], [0, -17], [12.6, -13], [23, -4]], 17, [[-24.4, -12.6, 2.6], [-9, -22.6, 2.6], [8.6, -23.4, 3], [24.6, -12.8, 2.6]]),
  fx_pollen: () => { const p = new Pile('#8a5a12'), g = rnd('pollen'); for (let i = 0; i < 9; i++) { const a = i * 40 + g() * 20, q = i ? 5 + g() * 6 : 0, r = i ? 1.6 + g() * 1.7 : 4.2, x = Math.cos(a / 57.3) * q, y = Math.sin(a / 57.3) * q * .8; p.add(soft(ell(x, y, r, r), i % 3 ? GOLD : '#ffe78a', [x, y, r, r], { w: .3 }), 0); } return p.obj(); },
  fx_dust1: () => puff([[-9, 4, 9.6], [9.6, 4.4, 9], [0, -4, 11.4], [0, 6, 9.6]], '#ecd7ae'),
  fx_dust2: () => puff([[-13.6, 5, 9.6], [14, 5.4, 9], [-6.4, -5, 10.8], [7.6, -4, 10], [0, 7, 9.8], [-1, 0, 10]], '#ecd7ae'),
  fx_smoke1: () => puff([[-7, 5, 9.4], [8, 4, 9], [0, -5, 11.6], [0, 5, 9.6]], '#e4e5ea', -.16),
  fx_smoke2: () => puff([[-10, 9, 9.4], [11, 8, 9.6], [-8.4, -5, 10.4], [7.4, -9, 10.6], [0, 3, 12], [-1, -13, 7.6]], '#e4e5ea', -.16),
  fx_heart: () => heart('#f2453c'),
  fx_star: () => { const d = starPath(17, 8.4); return obj(`<path d="${d}" fill="${tone(GOLD, -.42)}" stroke="${tone(GOLD, -.42)}" stroke-width="8" stroke-linejoin="round"/><path d="${d}" fill="${GOLD}" stroke="${GOLD}" stroke-width="6" stroke-linejoin="round"/>` + fill(d, rg(-5, -7, 24, [[0, '#fffbd0'], [.5, tone(GOLD, .3)], [1, GOLD]])) + shine(-4.6, -5.6, 3.6, 2.2, .85, -30), sil(d) + `<path d="${d}" fill="none" stroke="currentColor" stroke-width="8" stroke-linejoin="round"/>`); },
  fx_spark: () => { const d = spark(20, .2); return obj(fill(d, rg(0, 0, 20, [[0, '#ffffff'], [.35, '#fff6c0'], [1, '#ffdc62']]), 'stroke="#f2c23e" stroke-width=".7" stroke-linejoin="round"') + flat(spark(12, .24), '#ffffff'), sil(d)); },
  fx_leaf1: () => blade(-16, 11, 40, 40, 10.6, '#6cbc34', { line: .7, veins: 4, mid: 1.4, vein: .9, bend: 18 }),
  fx_leaf2: () => blade(14, 13, 132, 38, 11.4, '#ffc630', { line: .7, veins: 4, mid: 1.4, vein: .9, bend: 14, prof: 'egg' }),
  fx_petal1: () => petal('M0 16C-11 9 -15 -4 -8.6 -13C-5 -17 -1.4 -14 0 -10.4C1.4 -14 5 -17 8.6 -13C15 -4 11 9 0 16z', '#ffc2c4', 'M0 13Q-1.4 4 -3.6 -3M0 13Q1.4 4 3.6 -3'),
  fx_petal2: () => petal('M-3 15C-13 10 -17 -1 -11 -10C-5 -17 8 -16 13 -7C17 3 8 14 -3 15z', '#f4f0f2', 'M-3 12Q-3 3 -5 -4M-2 12Q3 5 5 -2'),
  fx_feather: () => at(feather(46, 9.4, [[0, '#8f8c9a'], [.6, '#77747f'], [1, '#a8a5b2']], { a: 126, bend: 28, quill: '#d8d4dc' }), 14, 20),
  fx_clod1: () => clod(18, 1),
  fx_clod2: () => { const p = new Pile('#2c1608'); p.add(at(clod(12, 2), -9, 3), 0); p.add(at(clod(8.4, 3), 12.6, -5), 0); return p.obj(); },
  fx_ripple1: () => ring(20, 9.6, 4.4),
  fx_ripple2: () => { const a = ring(24, 11.6, 3.6), b = ring(14.6, 6.4, 3.4); return obj(a.s + b.s, a.m + b.m); },
  fx_zzz: () => { const L = [zed(-10, 10, 1.1), zed(6, -5, .84), zed(17, -17, .6)]; return obj(L.map(o => o.s).join(''), L.map(o => o.m).join('')); },
  fx_confetti1: () => ribbon('#ef4438'),
  fx_confetti2: () => paper('M-14 -7Q-1 -15 12 -9L15 7Q3 2 -10 10z', '#ffd034', [0, -2, 15, 10], 'M2 -13L15 -9L16 9L6 5z'),
  fx_confetti3: () => paper('M-15 -3Q-7 -13 5 -13L15 3Q5 5 -4 13z', '#8ad4fa', [0, 0, 15, 12], 'M-15 -3Q-4 -1 15 3L-4 14z'),
  fx_coin1: () => coin(18, coinMark), fx_coin2: () => coin(18, coinMark, { sx: .58 }), fx_coin3: () => coin(18, '', { sx: .16 }),
  fx_seed: () => { const c = '#d9a864', d = 'M0 -15C9 -9 11 2 7.6 10Q4.6 15 0 15T-7.6 10C-11 2 -9 -9 0 -15z'; return at(obj(soft(d, c, [0, 1, 10, 15], { hi: .6, lo: .4, w: 1.2, e: -.6 }).s + pen('M0 -11Q2.4 0 0 11', tone(c, -.5), 1.6, .6) + shine(-3.8, -2, 1.7, 4.4, .75, 10), sil(d)), 0, 0, { r: 36 }); },
  fx_flame1: () => flame(0), fx_flame2: () => flame(-6.4), fx_flame3: () => flame(6.4),
  fx_jet: () => jet(),
  fx_note: () => note(-7, 9, 32),
};
export const fx = name => effects[name]().s;
export const FX_IDS = Object.keys(effects);
