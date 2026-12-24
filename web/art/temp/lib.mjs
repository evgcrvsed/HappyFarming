// Временные картинки: общий набор для рисования в SVG.
//
// Координаты в рисунках: точка (0,0) это «ноги» предмета, то есть низ по центру; y вверх отрицательный.
// Единица равна пикселю игры при масштабе 1 (фермер 62 в высоту, курица 36, грядка 96x48).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(process.env.DEPS || import.meta.url);
export const sharp = require('sharp');
export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const OUT = path.join(HERE, '..', 'placeholders');
mkdirSync(OUT, { recursive: true });

// ------------------------------------------------------------ цвет
export const rgb = c => Array.isArray(c) ? c : [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
export const hex = c => '#' + rgb(c).map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { a = rgb(a); b = rgb(b); return hex(a.map((v, i) => v + (b[i] - v) * t)); };
export const lighten = (c, t = .3) => mix(c, '#fff6dc', t);
export const darken = (c, t = .3) => mix(c, '#3a1f10', t); // тень уходит в тёплый коричневый, а не в чёрный
export const LINE = '#4a2a16';

// случайность, одинаковая при каждом запуске
export function rnd(seed) {
  let s = 0;
  for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ------------------------------------------------------------ фигуры
let uid = 0;
const f = v => typeof v === 'number' ? +v.toFixed(2) : v;

/** Объёмная заливка: светлее слева сверху, темнее справа снизу. */
export function grad(c, { hi = .38, lo = .34, flat = false } = {}) {
  const id = 'g' + (++uid);
  const stops = `<stop offset="0" stop-color="${lighten(c, hi)}"/><stop offset=".5" stop-color="${hex(c)}"/><stop offset="1" stop-color="${darken(c, lo)}"/>`;
  return [id, flat ? `<linearGradient id="${id}" x1=".2" y1="0" x2=".7" y2="1">${stops}</linearGradient>`
    : `<radialGradient id="${id}" cx=".34" cy=".26" r=".85">${stops}</radialGradient>`];
}

/** Фигура по контуру: объём и тонкая внутренняя обводка своим тёмным цветом. o - толщина обводки. */
export function shape(d, c, { o = .7, line, ...g } = {}) {
  const [id, def] = grad(c, g);
  return `<defs>${def}</defs><path d="${d}" fill="url(#${id})"${o ? ` stroke="${line || darken(c, .55)}" stroke-width="${o}" stroke-linejoin="round" stroke-linecap="round"` : ''}/>`;
}
export const ell = (x, y, rx, ry) => `M${f(x - rx)} ${f(y)}a${f(rx)} ${f(ry)} 0 1 0 ${f(rx * 2)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-rx * 2)} 0z`;
export const poly = pts => 'M' + pts.map(p => p.map(f).join(' ')).join('L') + 'z';
/** Мягкий замкнутый контур через точки (Catmull-Rom). */
export function smooth(pts, closed = true, k = 6) {
  const n = pts.length, at = i => closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${f(p1[0] + (p2[0] - p0[0]) / k)} ${f(p1[1] + (p2[1] - p0[1]) / k)} ${f(p2[0] - (p3[0] - p1[0]) / k)} ${f(p2[1] - (p3[1] - p1[1]) / k)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + (closed ? 'z' : '');
}
/** Шарик с бликом. */
export const ball = (x, y, rx, ry, c, opt = {}) => shape(ell(x, y, rx, ry), c, opt) + (opt.gloss === false ? '' : gloss(x - rx * .34, y - ry * .42, rx * .3, ry * .2, opt.gloss ?? .55));
export const gloss = (x, y, rx, ry, a = .55, rot = -25) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="#fff" opacity="${a}" transform="rotate(${rot} ${f(x)} ${f(y)})"/>`;
export const dot = (x, y, r, c, a = 1) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${c}" opacity="${a}"/>`;
export const flatShape = (d, c, a = 1) => `<path d="${d}" fill="${c}" opacity="${a}"/>`;
/** Линия без обводки. */
export const stroke = (d, c, w, a = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round" opacity="${a}"/>`;
/** Толстая линия с обводкой и светлым краем: ноги, ветки, рукоятки. */
export const limb = (d, c, w, o = .7) => stroke(d, darken(c, .55), w + o * 2) + stroke(d, c, w) + `<g transform="translate(${f(-w * .14)} ${f(-w * .1)})">${stroke(d, lighten(c, .3), w * .38, .7)}</g>`;
/** Лист: от точки x,y под углом ang (градусы, 90 вверх), длина ln, половина ширины wd, bend изгиб. */
export function leaf(x, y, ang, ln, wd, c, { bend = 0, vein = true, o = .6 } = {}) {
  const a = ang * Math.PI / 180, dx = Math.cos(a), dy = -Math.sin(a), nx = -dy, ny = dx;
  const p = (t, s) => [x + dx * ln * t + nx * (s + bend * t * t), y + dy * ln * t + ny * (s + bend * t * t)];
  const [m1, m2, tip, m3, m4] = [p(.3, wd), p(.65, wd * .85), p(1, 0), p(.65, -wd * .85), p(.3, -wd)];
  const d = `M${f(x)} ${f(y)}C${m1.map(f)} ${m2.map(f)} ${tip.map(f)}C${m3.map(f)} ${m4.map(f)} ${f(x)} ${f(y)}z`;
  return shape(d, c, { o }) + (vein ? stroke(`M${f(x)} ${f(y)}Q${p(.5, 0).map(f)} ${p(.88, 0).map(f)}`, lighten(c, .4), .5, .8) : '');
}
/** Добрый глаз. look: сдвиг зрачка. closed: закрыт. */
export function eye(x, y, r, { look = [-.2, .1], closed = false, color = '#4a2a18' } = {}) {
  if (closed) return stroke(`M${f(x - r)} ${f(y)}q${f(r)} ${f(r * .9)} ${f(r * 2)} 0`, LINE, r * .42);
  return `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r * .92)}" ry="${f(r * 1.12)}" fill="#fff" stroke="${LINE}" stroke-width="${f(r * .22)}"/>` +
    `<ellipse cx="${f(x + look[0] * r)}" cy="${f(y + look[1] * r)}" rx="${f(r * .66)}" ry="${f(r * .84)}" fill="${color}"/>` + dot(x + look[0] * r - r * .22, y + look[1] * r - r * .34, r * .26, '#fff');
}
export const g = (s, t) => `<g transform="${t}">${s}</g>`;
export const flip = s => g(s, 'scale(-1 1)');
/** Обрезка: рисунок s виден только внутри контура d. Удобно для пятен, полос и теней на теле. */
export function clip(d, s) { const id = 'c' + (++uid); return `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs><g clip-path="url(#${id})">${s}</g>`; }
/** Мягкая собственная тень снизу справа внутри контура. */
export function shadeIn(d, a = .22, dx = -2.5, dy = -3) {
  const id = 'm' + (++uid);
  return `<defs><mask id="${id}" maskUnits="userSpaceOnUse" x="-400" y="-400" width="800" height="800"><path d="${d}" fill="#fff"/><path d="${d}" fill="#000" transform="translate(${dx} ${dy})"/></mask></defs>` +
    `<path d="${d}" fill="#3a1f10" opacity="${a}" mask="url(#${id})"/>`;
}
