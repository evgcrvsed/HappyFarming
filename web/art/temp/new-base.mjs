// Листы без прозрачности: трава (3), земля (4), горизонт днём и вечером (5, 6), иконка (8).
import { sharp, rgb } from './lib.mjs';
import { clamp, lerp } from './things-kit.mjs';
import { grass, ground, rawPng, EARTH } from './things-ground.mjs';
import { horizonSvg, LAKE } from './things-sky.mjs';
import { fileOf, WEBP } from './new-sheet.mjs';

export const LAWN = '#aeb97a', OLD = '#8fb22a';
const W = 1536, H = 1024, say = (n, t, i) => console.log('лист', n, t, `${i.width}x${i.height}`, Math.round(i.size / 1024) + ' КБ');
const ramp = stops => { const q = stops.map(([t, c]) => [t, rgb(c)]); return v => { let i = 0; while (i < q.length - 2 && v > q[i + 1][0]) i++; const [a, c] = q[i], [b, d] = q[i + 1], t = clamp((v - a) / (b - a)); return c.map((x, k) => lerp(x, d[k], t)); }; };
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, lum = (r, g, b) => .3 * r + .59 * g + .11 * b;

async function lawn() { const i = await sharp(await grass(1024, LAWN, .8), { raw: { width: 1024, height: 1024, channels: 3 } }).webp({ ...WEBP, quality: 86 }).toFile(fileOf(3)); say(3, 'трава', i); }
/** Четыре квадрата земли на прозрачном листе. */
async function soil() {
  const comp = []; for (const [i, k] of ['dry', 'wet', 'used', 'path'].entries()) comp.push({ input: await rawPng(await ground(k, 400, undefined, EARTH.soft), 400), left: 56 + (i % 2) * 512, top: 56 + Math.floor(i / 2) * 512 });
  say(4, 'земля', await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(comp).webp({ ...WEBP, quality: 88 }).toFile(fileOf(4)));
}
/** Земля горизонта без неба: точки и прозрачность. */
let _land; const land = () => _land ??= sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${horizonSvg(true)}</svg>`), { unlimited: true }).ensureAlpha().raw().toBuffer();
let _pond; const pond = () => _pond ??= sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}"/><path d="${LAKE}" fill="#fff"/></svg>`)).removeAlpha().extractChannel(0).raw().toBuffer();
/** Насколько точка - вода (0-1): внутри озера, но не камыш и не куст перед ним. */
const wet = (m, r, g, b) => m ? m / 255 * (1 - ss(66, 84, g - b)) : 0;
/** День: зелень спокойнее и светлее, внизу ровно цвет новой травы. */
async function day() {
  const px = await land(), pool = await pond(), out = Buffer.alloc(W * H * 3), D = rgb(LAWN).map((v, i) => v - rgb(OLD)[i]), L0 = lum(...rgb(OLD)), sky = ramp([[0, '#a6c8f4'], [.5, '#bfd6f8'], [.82, '#dbe4f5'], [1, '#ece9f0']]), lakeDay = ramp([[0, '#c3d9f1'], [.5, '#a5c5ea'], [1, '#8bb2e0']]);
  for (let y = 0; y < H; y++) { const s = sky(y / 352); for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, j = (y * W + x) * 3, a = px[i + 3] / 255; let c = [px[i], px[i + 1], px[i + 2]];
    const wt = wet(pool[y * W + x], ...c), l = lum(...c) / 255, k = clamp((c[1] - c[2]) / 136, 0, 1.12) * clamp(l * 255 / L0, .3, 1.06); let e = c.map((v, q) => clamp(v + D[q] * k, 0, 255));
    if (wt > 0) { const w = lakeDay((y - 402) / 62), hi = clamp((l - .8) * 4, 0, .8), gr = clamp((c[1] - c[2]) / 70) * .4; const v = w.map((u, q) => lerp(lerp(u, [150, 186, 176][q], gr), 255, hi)); e = e.map((u, q) => lerp(u, v[q], wt)); }
    c = e;
    for (let q = 0; q < 3; q++) out[j + q] = lerp(s[q], c[q], a);
  } }
  say(5, 'горизонт, день', await sharp(out, { raw: { width: W, height: H, channels: 3 } }).webp(WEBP).toFile(fileOf(5)));
}
/** Вечер: то же место, краски заката. Небо розово-персиковое, солнце низко слева, вода сиреневая с огнём, луг медовый. */
async function evening() {
  const px = await land(), pool = await pond(), out = Buffer.alloc(W * H * 3), sky = ramp([[0, '#d59faf'], [.42, '#e8aaa7'], [.8, '#fabf9f'], [1, '#fdd3a6']]);
  const field = ramp([[0, '#3f3127'], [.26, '#5f4b34'], [.44, '#7e6338'], [.58, '#9b7a3d'], [.68, '#ad823f'], [.82, '#d19a50'], [1, '#f2cd8c']]), haze = ramp([[0, '#7c5f70'], [.5, '#93727f'], [.68, '#ab8590'], [.86, '#d6a3a0'], [1, '#eebfa6']]), water = ramp([[0, '#a4869b'], [.45, '#c7938f'], [1, '#f2b07e']]);
  const sun = [330, 300];
  for (let y = 0; y < H; y++) { const s0 = sky(y / 352); for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, j = (y * W + x) * 3, a = px[i + 3] / 255, r = px[i], g = px[i + 1], b = px[i + 2], l = lum(r, g, b) / 255, d = Math.hypot(x - sun[0], (y - sun[1]) * 1.08);
    const glow = Math.exp(-((d / 230) ** 2)) * .55, disk = 1 - ss(37, 40, d), s = s0.map((v, q) => lerp(lerp(v, [255, 226, 170][q], glow), [255, 243, 208][q], disk));
    let c; { const f = field(l), h = haze(l), k = 1 - ss(356, 384, y) * clamp((g - b) / 40); c = f.map((v, q) => lerp(v, h[q], k)); const warm = Math.exp(-(((x - sun[0]) / 420) ** 2)) * (1 - ss(420, 640, y)) * .16; c = c.map((v, q) => lerp(v, [255, 206, 138][q], warm * (1 - k * .4))); }
    const wt = wet(pool[y * W + x], r, g, b); if (wt > 0) { const w = water((y - 402) / 62), hi = clamp((l - .8) * 3.6, 0, .75), gr = clamp((g - b) / 70) * .3, v = w.map((u, q) => lerp(lerp(u, [128, 104, 112][q], gr), [255, 230, 186][q], hi)); c = c.map((u, q) => lerp(u, v[q], wt)); }
    for (let q = 0; q < 3; q++) out[j + q] = clamp(lerp(s[q], c[q], a), 0, 255);
  } }
  say(6, 'горизонт, вечер', await sharp(out, { raw: { width: W, height: H, channels: 3 } }).webp(WEBP).toFile(fileOf(6)));
}
/** Иконка игры: рисуем вдвое крупнее и уменьшаем, чтобы мелочи были гладкими. */
async function icon() { const { appIcon } = await import('./new-weather.mjs'), big = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048" viewBox="0 0 100 100">${appIcon()}</svg>`), { unlimited: true }).png().toBuffer(); say(8, 'иконка', await sharp(big).resize(1024, 1024).removeAlpha().webp(WEBP).toFile(fileOf(8))); }
export const BASE = { 3: lawn, 4: soil, 5: day, 6: evening, 8: icon };
