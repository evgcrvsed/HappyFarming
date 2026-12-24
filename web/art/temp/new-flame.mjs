// Костёр: 16 кадров одного огня. Высота, наклон и язычки идут по кругу, шестнадцатый кадр переходит в первый.
import { obj, sil, fill, lg, ink, join, lerp } from './things-kit.mjs';
import { ell } from './lib.mjs';

//            1    2    3    4    5    6    7    8    9    10   11   12   13   14   15   16
const HIGH = [.64, .72, .84, .95, 1, .95, .87, .78, .75, .84, .95, 1, .91, .77, .66, .62], LEAN = [0, -.12, -.34, -.58, -.6, -.5, -.18, .1, .32, .54, .6, .42, .1, -.08, .04, .04];
const WIDE = [1, .98, .92, .86, .8, .83, .92, 1, .98, .92, .86, .8, .9, .97, 1, 1], LEFT = [.36, .36, .38, .42, .5, .46, .48, .56, .48, .42, .46, .54, .5, .52, .46, .38], RIGHT = [.38, .4, .42, .46, .52, .6, .54, .56, .5, .44, .38, .38, .42, .5, .5, .42];
const at = (a, i) => a[(i + 16) % 16], even = (a, i) => at(a, i) * .6 + (at(a, i - 1) + at(a, i + 1)) * .2, r2 = v => +v.toFixed(2);
/** Язык пламени: основание (x, полуширина w), верх (tx, -h), bend - куда выгибается середина. */
const tongue = (x, w, tx, h, bend) => `M${r2(x - w)} -4C${r2(x - w * 1.12)} ${r2(-h * .42)} ${r2(tx - w * .34 + bend)} ${r2(-h * .62)} ${r2(tx)} ${r2(-h)}C${r2(tx + w * .1 + bend * .5)} ${r2(-h * .74)} ${r2(x + w * 1.14)} ${r2(-h * .5)} ${r2(x + w)} -4C${r2(x + w)} .6 ${r2(x - w)} .6 ${r2(x - w)} -4z`;
/** Кадр n (1-16), наибольшая высота около 36, низ всегда шириной 21. */
export function campfire(n) {
  const i = n - 1, H = even(HIGH, i) * 36, L = even(LEAN, i) * 7, W = even(WIDE, i), l = even(LEFT, i), r = even(RIGHT, i), sway = Math.sin(i / 16 * Math.PI * 4) * .8;
  const layer = (k, dy, c) => { // k - размер слоя: оранжевый снаружи, золотой внутри, сливочный в середине
    const d = [ell(0, -5.2, 10.4, 5.4), tongue(0, 7.6 * W, L, H, L * .5 + sway), tongue(-5.4, 4.6, -8.6 + L * .35, H * l, -1 + sway * .5), tongue(5.4, 4.6, 8.4 + L * .35, H * r, 1 + sway * .5)];
    const g = lg(0, -H, 0, 0, c), m = d.map(sil).join(''); let s = g[1]; for (const q of d) s += `<path d="${q}" fill="${g[0]}"/>`;
    return obj(`<g transform="translate(0 ${dy}) scale(${k})">${s}</g>`, `<g transform="translate(0 ${dy}) scale(${k})">${m}</g>`);
  };
  const a = layer(1, 0, [[0, '#f7a13a'], [.45, '#f58a24'], [1, '#ee6a1c']]), b = layer(.7, -.7, [[0, '#ffd45a'], [.5, '#ffc238'], [1, '#ffae2a']]), c = layer(.4, -1.3, [[0, '#fff0b4'], [1, '#fff6d8']]);
  return ink(join(a, b, c).s, .4, '#d8591c');
}
