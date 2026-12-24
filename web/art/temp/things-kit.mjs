// Временные картинки: помощники для растений, деревьев, зданий и предметов.
// Дополняет lib.mjs. Главная мысль: предмет это «кучка» (Pile) кусочков от дальних к ближним,
// каждый кусочек бросает мягкую тень на то, что под ним, и ничего не торчит за общий силуэт.
//
// Кусочек (Obj) это { s, m }: s - рисунок, m - силуэт (рисуется цветом currentColor).
import { rgb, hex, smooth, ell, LINE } from './lib.mjs';

let id = 0;
export const uid = (p = 'k') => p + (++id);
export const n2 = v => +v.toFixed(2);
const D = Math.PI / 180;
export const pol = (a, r, x = 0, y = 0) => [x + Math.cos(a * D) * r, y - Math.sin(a * D) * r];
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// ------------------------------------------------------------ цвет: свет теплеет, тень уходит в соседний холодный тон
const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
const gam = v => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
export function toLch(c) {
  const [r, g, b] = rgb(c).map(lin);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  const L = .2104542553 * l + .793617785 * m - .0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s;
  return [L, Math.hypot(A, B), (Math.atan2(B, A) / D + 360) % 360];
}
export function fromLch(L, C, h) {
  L = clamp(L);
  for (let i = 0; i < 40; i++) {
    const a = C * Math.cos(h * D), b = C * Math.sin(h * D);
    const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
    const p = [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
    if (p.every(v => v > -.002 && v < 1.002)) return hex(p.map(v => gam(clamp(v))));
    C *= .92;
  }
  return hex([L, L, L].map(v => gam(v ** 3)));
}
const tones = new Map();
/** Оттенок: t от -1 (глубокая тень) до 1 (почти белый блик). */
export function tone(c, t) {
  if (!t) return hex(c);
  const key = hex(c) + t.toFixed(2);
  if (tones.has(key)) return tones.get(key);
  let [L, C, h] = toLch(c);
  if (t < 0) {
    const k = -t, warm = h > 50 && h < 112; // жёлтое и оранжевое в тени рыжеет, а не грязнится
    L *= 1 - (warm ? .52 : .6) * k; C *= warm ? 1 + .1 * k : 1 - .12 * k;
    h += h < 50 ? -14 * k : warm ? -34 * k : h < 215 ? 15 * k : h < 285 ? 14 * k : -14 * k;
  } else {
    L += (1 - L) * t * .78; C *= 1 - .35 * t * t;
    h += h < 50 ? 16 * t : h < 80 ? 14 * t : h < 112 ? 0 : h < 215 ? -17 * t : h < 285 ? -14 * t : 8 * t;
  }
  const r = fromLch(L, C, (h + 360) % 360);
  tones.set(key, r);
  return r;
}
/** Чуть другой цвет: сдвиг тона и светлоты, для живого разнобоя. */
export function vary(c, r, dl = .05, dh = 8) { const [L, C, h] = toLch(c); return fromLch(Math.min(Math.max(L, .93), L + (r() - .5) * 2 * dl), C, h + (r() - .5) * 2 * dh); }

// ------------------------------------------------------------ кучка
export const sil = d => `<path d="${d}" fill="currentColor"/>`;
export const silLine = (d, w) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${n2(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const obj = (s, m) => ({ s, m });
/** Поставить кусочек в точку x,y: r поворот по часовой, k масштаб, kx отдельный масштаб по ширине (минус отражает). */
export function at(o, x, y, { r = 0, k = 1, kx = k, sk = 0 } = {}) {
  const t = `translate(${n2(x)} ${n2(y)})${r ? ` rotate(${n2(r)})` : ''}${sk ? ` skewX(${n2(sk)})` : ''}${k !== 1 || kx !== 1 ? ` scale(${n2(kx * 1000) / 1000} ${n2(k * 1000) / 1000})` : ''}`;
  return { s: `<g transform="${t}">${o.s}</g>`, m: `<g transform="${t}">${o.m}</g>` };
}
export const mat = (o, a, b, c, d, e, f) => { const t = `matrix(${[a, b, c, d, e, f].map(v => +v.toFixed(4)).join(' ')})`; return { s: `<g transform="${t}">${o.s}</g>`, m: `<g transform="${t}">${o.m}</g>` }; };
export const join = (...os) => ({ s: os.map(o => o.s).join(''), m: os.map(o => o.m).join('') });
const SHADE = '#17260c';
export class Pile {
  constructor(shade = SHADE) { this.s = ''; this.m = ''; this.c = shade; }
  /** a - сила тени под кусочком, dx/dy - куда она падает */
  add(o, a = .26, dx = 1, dy = 1.7) {
    if (!o) return this;
    if (a) this.s += `<g transform="translate(${dx} ${dy})" color="${this.c}" opacity="${n2(a * SOFT.sh)}">${o.m}</g>`;
    this.s += o.s; this.m += o.m;
    return this;
  }
  /** Рисунок поверх, который не меняет силуэт */
  over(s) { this.s += s; return this; }
  obj() { return { s: inside(this.m, this.s), m: this.m }; }
}
/** Всё, что вылезло за силуэт m, отрезается. */
export function inside(m, s) {
  const i = uid('m');
  return `<defs><mask id="${i}" maskUnits="userSpaceOnUse" x="-600" y="-600" width="2400" height="2400"><g color="#fff">${m}</g></mask></defs><g mask="url(#${i})">${s}</g>`;
}

// ------------------------------------------------------------ фильтры
/** Предел толщины обводки: на листах с крупными ячейками линия должна быть тонкой, тогда нарезка превращает её в мягкую цветную. */
export const INK = { cap: Infinity };
/** Мягкость: во сколько раз тоньше контуры кусочков (k) и слабее тени между ними (sh). 1 - как задумано в рисунке. */
export const SOFT = { k: 1, sh: 1 };
/** Тонкая тёмная обводка вокруг всего предмета, мягче на кончиках, чем в lib. */
export function ink(s, w = .62, c = LINE) {
  w = Math.min(w, INK.cap);
  const i = uid('i');
  return `<defs><filter id="${i}" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB"><feMorphology in="SourceAlpha" operator="dilate" radius="${n2(w * .5)}"/><feGaussianBlur stdDeviation="${n2(w * .5)}"/>` +
    `<feComponentTransfer result="t"><feFuncA type="linear" slope="7" intercept="-.7"/></feComponentTransfer><feFlood flood-color="${c}"/><feComposite in2="t" operator="in" result="l"/><feMerge><feMergeNode in="l"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><g filter="url(#${i})">${s}</g>`;
}
/** Объём для целой группы: мягкий свет слева сверху и тень справа снизу по её общему силуэту. */
export function vol(s, { b = 5, dx = 3, dy = 4, sh = .5, li = .4, shc = '#4c6a86', lic = '#fff3b0' } = {}) {
  const i = uid('v');
  return `<defs><filter id="${i}" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="${b}" result="b"/>` +
    `<feOffset in="b" dx="${-dx}" dy="${-dy}" result="o1"/><feComposite in="SourceAlpha" in2="o1" operator="out" result="a1"/><feFlood flood-color="${shc}" flood-opacity="${sh}"/><feComposite in2="a1" operator="in" result="c1"/>` +
    `<feOffset in="b" dx="${dx}" dy="${dy}" result="o2"/><feComposite in="SourceAlpha" in2="o2" operator="out" result="a2"/><feFlood flood-color="${lic}" flood-opacity="${li}"/><feComposite in2="a2" operator="in" result="c2"/>` +
    `<feBlend in="c1" in2="SourceGraphic" mode="multiply" result="r1"/><feBlend in="c2" in2="r1" mode="soft-light" result="r2"/><feComposite in="r2" in2="SourceAlpha" operator="in"/></filter></defs><g filter="url(#${i})">${s}</g>`;
}
/** Живописная зернистость: большие поверхности перестают быть «пластмассовыми». */
export function grain(s, { f = .35, a = .22, seed = 1, fy = f, oct = 3 } = {}) {
  const i = uid('n');
  return `<defs><filter id="${i}" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="${f} ${fy}" numOctaves="${oct}" seed="${seed}"/>` +
    `<feColorMatrix type="matrix" values="1.4 0 0 0 -.2  1.4 0 0 0 -.2  1.4 0 0 0 -.2  0 0 0 0 ${a}"/><feComposite in2="SourceAlpha" operator="in" result="n"/><feBlend in="n" in2="SourceGraphic" mode="overlay" result="r"/><feComposite in="r" in2="SourceAlpha" operator="in"/></filter></defs><g filter="url(#${i})">${s}</g>`;
}
export const blur = (s, d) => { const i = uid('b'); return `<defs><filter id="${i}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${d}"/></filter></defs><g filter="url(#${i})">${s}</g>`; };

// ------------------------------------------------------------ заливки
/** Линейная заливка в координатах рисунка. stops: [[0, цвет, прозрачность?], ...] */
export function lg(x1, y1, x2, y2, stops) {
  const i = uid('l');
  return [`url(#${i})`, `<defs><linearGradient id="${i}" gradientUnits="userSpaceOnUse" x1="${n2(x1)}" y1="${n2(y1)}" x2="${n2(x2)}" y2="${n2(y2)}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient></defs>`];
}
export function rg(x, y, r, stops, { fx = x, fy = y, t = '' } = {}) {
  const i = uid('r');
  return [`url(#${i})`, `<defs><radialGradient id="${i}" gradientUnits="userSpaceOnUse" cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}" fx="${n2(fx)}" fy="${n2(fy)}"${t ? ` gradientTransform="${t}"` : ''}>${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</radialGradient></defs>`];
}
export const fill = (d, [u, def], ex = '') => `${def}<path d="${d}" fill="${u}" ${ex}/>`;
export const flat = (d, c, a = 1) => `<path d="${d}" fill="${c}"${a < 1 ? ` opacity="${n2(a)}"` : ''}/>`;
export const pen = (d, c, w, a = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${n2(w)}" stroke-linecap="round" stroke-linejoin="round"${a < 1 ? ` opacity="${n2(a)}"` : ''}/>`;
export const M = (...p) => 'M' + p.map(q => q.slice(0, 2).map(n2).join(' ')).join('L');
export const open = pts => smooth(pts, false);
const tail = d => d.replace(/^M[^C]*/, '');

/** Глянцевый объёмный предмет по контуру: блик, цвет, тень и отсвет по краю. box: [x, y, полуширина, полувысота] */
export function orb(d, c, [x, y, rx, ry], { hi = .5, lo = .5, line = .5, rim = .16 } = {}) {
  const r = Math.max(rx, ry);
  const t = `translate(${n2(x)} ${n2(y)}) scale(${n2(rx / r)} ${n2(ry / r)}) translate(${n2(-x)} ${n2(-y)})`;
  return fill(d, rg(x - r * .22, y - r * .28, r * 1.36, [[0, tone(c, hi)], [.3, tone(c, hi * .3)], [.56, c], [.84, tone(c, -lo)], [1, tone(c, -lo + rim)]], { fx: x - r * .36, fy: y - r * .46, t }),
    line ? `stroke="${tone(c, -.78)}" stroke-width="${n2(line * SOFT.k)}" stroke-linejoin="round"` : '');
}
/** Блик: крупный мягкий и маленький яркий. */
export const shine = (x, y, rx, ry, a = .7, r = -28) => `<ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(rx)}" ry="${n2(ry)}" fill="#fff" opacity="${a}" transform="rotate(${r} ${n2(x)} ${n2(y)})"/>`;
/** Шар целиком. */
export function sphere(x, y, rx, ry, c, o = {}) {
  const d = ell(x, y, rx, ry);
  return obj(orb(d, c, [x, y, rx, ry], o) + (o.gloss === 0 ? '' : shine(x - rx * .36, y - ry * .44, rx * .27, ry * .17, o.gloss ?? .75)), sil(d));
}

// ------------------------------------------------------------ листья
export const PROF = {
  oval: t => Math.sin(Math.PI * t ** .82) ** .85,
  lance: t => t < .28 ? Math.sin(t / .28 * Math.PI / 2) ** .8 : Math.cos((t - .28) / .72 * Math.PI / 2) ** .95,
  egg: t => t < .34 ? Math.sin(t / .34 * Math.PI / 2) ** .7 : Math.cos((t - .34) / .66 * Math.PI / 2) ** .7,
  heart: t => t < .2 ? .72 + .28 * Math.sin(t / .2 * Math.PI / 2) : Math.cos((t - .2) / .8 * Math.PI / 2) ** .8,
  spoon: t => t < .4 ? .2 + .1 * t : .2 + .8 * Math.sin((t - .4) / .6 * Math.PI) ** .7 * (t < 1 ? 1 : 0),
  strap: t => t < .12 ? .55 + .45 * t / .12 : t < .6 ? 1 : Math.cos((t - .6) / .4 * Math.PI / 2) ** .8,
  wide: t => Math.sin(Math.PI * t ** .7) ** .6,
  drop: t => Math.sin(Math.PI * t ** 1.5) ** .8,
};
/** Середина листа: точки и направления вдоль дуги. bend > 0 клонит кончик к земле. */
export function spine(x, y, a, len, bend = 0, n = 12, pow = 1.2) {
  const side = a <= 90 ? -1 : 1, p = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, ang = a + side * bend * t ** pow;
    p.push([x, y, ang]);
    x += Math.cos(ang * D) * len / n; y -= Math.sin(ang * D) * len / n;
  }
  return p;
}
const along = (sp, t) => { const f = clamp(t) * (sp.length - 1), i = Math.min(sp.length - 2, Math.floor(f)), k = f - i; return [lerp(sp[i][0], sp[i + 1][0], k), lerp(sp[i][1], sp[i + 1][1], k), lerp(sp[i][2], sp[i + 1][2], k)]; };
const off = (p, s) => [p[0] - Math.sin(p[2] * D) * s, p[1] - Math.cos(p[2] * D) * s]; // s > 0 влево от направления

/** Увядание: v от 0 до 1. Все листья клонятся к земле, сужаются и сворачиваются. */
export const WILT = { v: 0 };
/**
 * Лист. a - угол (90 вверх), len - длина, w - половина ширины, c - цвет.
 * bend изгиб вниз, prof форма, teeth глубина зубчиков, tn их число, wave волнистый край, fold насколько уже теневая половина,
 * lit общий сдвиг света, veins число боковых жилок, mid толщина средней жилки, vc её цвет.
 */
export function blade(x, y, a, len, w, c, o = {}) {
  if (WILT.v) { const v = WILT.v, side = a <= 90 ? -1 : 1; o = { ...o, bend: (o.bend || 0) * (1 + v * .3) + 52 * v, wave: o.teeth ? 0 : Math.max(o.wave || 0, .16 * v), wn: o.wn || 2 }; a += side * 16 * v; w *= 1 - .3 * v; len *= 1 - .08 * v; }
  const { bend = 0, prof = PROF.oval, teeth = 0, tn = 7, wave = 0, wn = 3, fold = .82, lit = 0, veins = 4, line = .42, mid = .6, vc, n = 12, grad = 1, vein = .4 } = o;
  const sp = spine(x, y, a, len, bend, n), pf = typeof prof === 'string' ? PROF[prof] : prof;
  const edge = s => { // s = 1 слева от направления, -1 справа
    const pts = [];
    if (teeth) {
      for (let i = 0; i < tn; i++) {
        const t0 = .04 + i / tn * .94, t1 = t0 + .94 / tn * .82;
        pts.push(off(along(sp, t0), s * w * pf(t0) * (1 - teeth)), off(along(sp, t1), s * w * pf(t1) * 1.04));
      }
      return pts;
    }
    const m = wave ? wn * 6 : 10;
    for (let i = 1; i < m; i++) { const t = i / m; pts.push(off(along(sp, t), s * w * pf(t) * (1 + (wave ? Math.sin(t * wn * Math.PI * 2 + s) * wave : 0)))); }
    return pts;
  };
  // какая половина смотрит на свет (слева сверху)
  const midA = along(sp, .5)[2], litSide = (-Math.sin(midA * D) * -.55 + -Math.cos(midA * D) * -.85) > 0 ? 1 : -1;
  const f = s => s === litSide ? 1 : fold;
  const L = edge(1).map((p, i, arr) => p), R = edge(-1);
  const squeeze = (pts, s) => f(s) === 1 ? pts : pts.map(p => { let best = sp[0], bd = 1e9; for (const q of sp) { const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2; if (d < bd) { bd = d; best = q; } } return [lerp(best[0], p[0], fold), lerp(best[1], p[1], fold)]; });
  const l = squeeze(L, 1), r = squeeze(R, -1);
  const b = sp[0], tip = sp[n], curve = teeth ? (pts => M(...pts)) : open;
  const cut = teeth ? (d => d.replace(/^M[^L]*/, '')) : tail;
  const d = curve([b, ...l, tip]) + cut(curve([tip, ...r.slice().reverse(), b])) + 'z';
  const dark = litSide === 1 ? r : l;
  const mp = [.0, .2, .4, .6, .8, 1].map(t => along(sp, t));
  const half = open(mp) + cut(curve([tip, ...dark.slice().reverse(), b])) + 'z';
  let s = fill(d, lg(b[0], b[1], tip[0], tip[1], [[0, tone(c, -.42 * grad + lit)], [.42, tone(c, lit)], [1, tone(c, .26 * grad + lit)]]), `stroke="${tone(c, -.8)}" stroke-width="${n2(line * SOFT.k)}" stroke-linejoin="round"`);
  s += flat(half, tone(c, -.75), .3);
  if (veins) {
    let v = '';
    for (let i = 1; i <= veins; i++) {
      const t = i / (veins + 1) * .84, p = along(sp, t), q = along(sp, Math.min(1, t + .2));
      for (const k of [1, -1]) v += M(p, off(q, k * w * pf(Math.min(.98, t + .2)) * f(k) * .8));
    }
    s += pen(v, vc || tone(c, .5 + lit), vein, .5);
  }
  if (mid) s += pen(open(mp.slice(0, 6)), vc || tone(c, .55 + lit), mid, .85);
  return obj(s, sil(d));
}

/**
 * Лист с лопастями (тыква, виноград, огурец). r - радиус, rot - куда смотрит кончик (90 вверх), sq - сплющивание по вертикали экрана.
 * lobes: [[угол от кончика, длина 0..1, ширина в градусах], ...] для правой половины и центра; вторая половина зеркальная.
 */
export const LOBES = {
  round: [[0, 1, 62], [58, .98, 58], [118, .92, 58]],
  star: [[0, 1, 34], [58, .92, 32], [116, .72, 34]],
  penta: [[0, 1, 46], [62, .9, 44], [122, .78, 46]],
  maple: [[0, 1, 38], [52, .88, 34], [108, .7, 40]],
};
export function palm(x, y, r, c, o = {}) {
  if (WILT.v) { const v = WILT.v; y += r * .5 * v; r *= 1 - .24 * v; o = { ...o, sq: (o.sq || .72) * (1 - .12 * v), rot: 270 + ((o.rot ?? 90) - 90 > 180 ? 1 : -1) * (Math.cos((o.rot ?? 90) * D) * 40), cut: Math.min(.8, (o.cut ?? .5) + .14 * v), teeth: (o.teeth ?? .05) + .05 * v }; }
  const { rot = 90, sq = .72, lobes = LOBES.penta, cut = .5, teeth = .05, tn = 26, lit = 0, line = .42, notch = .7, vc, vein = .55, wobble = 0, seed = 1, spots = 0 } = o;
  const L = lobes.flatMap(([a, l, w]) => a ? [[a, l, w], [-a, l, w]] : [[a, l, w]]).sort((p, q) => p[0] - q[0]);
  const rad = th => {
    let m = 0;
    for (const [a, l, w] of L) { const u = Math.abs(th - a) / w; if (u < 1.6) m = Math.max(m, l * (1 - cut * Math.min(1, u * u * .9 + u * .1))); }
    const back = Math.abs(th) > 150 ? 1 - notch * ((Math.abs(th) - 150) / 30) ** 1.2 : 1;
    return Math.max(.12, m || .5) * back;
  };
  const put = (th, q) => { const a = (rot + th) * D; return [x + Math.cos(a) * r * q, y - Math.sin(a) * r * q * sq]; };
  const pts = [], N = tn * 2;
  for (let i = 0; i <= N; i++) { const th = -180 + 360 * i / N; pts.push(put(th, rad(th) * (i % 2 ? 1 + teeth : 1 - teeth))); }
  const d = smooth(pts, true, 7);
  let s = fill(d, lg(x - r * .6, y - r * sq * .8, x + r * .55, y + r * sq * .85, [[0, tone(c, .3 + lit)], [.45, tone(c, lit)], [1, tone(c, -.38 + lit)]]), `stroke="${tone(c, -.8)}" stroke-width="${n2(line * SOFT.k)}" stroke-linejoin="round"`);
  // складки между жилками
  let sh = '';
  L.forEach(([a, l], i) => { const next = L[i + 1]?.[0] ?? 180, e = (a + next) / 2, w = []; for (let k = 0; k <= 5; k++) { const th = lerp(a, e, k / 5); w.push(put(th, rad(th) * .97)); } sh += M([x, y], ...w) + 'z'; });
  s += flat(sh, tone(c, -.8), .17);
  let v = '', v2 = '';
  for (const [a, l] of L) {
    v += M([x, y], put(a, l * .86));
    for (const q of [.4, .62]) for (const k of [-1, 1]) v2 += M(put(a, l * q), put(a + k * 17 / (q + .35), Math.min(rad(a + k * 17 / (q + .35)) * .86, l * (q + .22))));
  }
  s += pen(v2, vc || tone(c, .5 + lit), vein * .55, .45) + pen(v, vc || tone(c, .55 + lit), vein, .8);
  if (spots) for (const [a, l] of L) for (const q of [.35, .55]) { const p = put(a + 14, l * q); s += `<ellipse cx="${n2(p[0])}" cy="${n2(p[1])}" rx="${n2(r * .09)}" ry="${n2(r * .06)}" fill="${tone(c, .6)}" opacity="${spots}"/>`; }
  return obj(s, sil(d));
}

/** Трубка: стебель, ветка, черенок. pts - точки, w - толщина. */
export function tube(pts, w, c, { line = .42, hi = .4, lo = .5, smoothing = true } = {}) {
  const d = smoothing ? open(pts) : M(...pts);
  return obj(pen(d, tone(c, -.78), w + line * 2 * SOFT.k) + pen(d, tone(c, -lo * .55), w) + `<g transform="translate(${n2(-w * .1)} ${n2(-w * .08)})">${pen(d, c, w * .68)}</g><g transform="translate(${n2(-w * .2)} ${n2(-w * .12)})">${pen(d, tone(c, hi), w * .26, .85)}</g>`, silLine(d, w + line));
}
/** Сужающийся стебель (к концу тоньше). */
export function horn(pts, w0, w1, c, { line = .42 } = {}) {
  const n = 14, sm = [], P = i => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i <= n; i++) { // точки по Catmull-Rom
    const u = i / n * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(u)), t = u - k, [a, b, e, f] = [P(k - 1), P(k), P(k + 1), P(k + 2)];
    sm.push([0, 1].map(j => .5 * (2 * b[j] + (e[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * e[j] - f[j]) * t * t + (3 * b[j] - a[j] - 3 * e[j] + f[j]) * t ** 3)));
  }
  const L = [], R = [];
  sm.forEach((p, i) => { const q = sm[Math.min(n, i + 1)], o = sm[Math.max(0, i - 1)], dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1, w = lerp(w0, w1, i / n) / 2; L.push([p[0] + dy / l * w, p[1] - dx / l * w]); R.push([p[0] - dy / l * w, p[1] + dx / l * w]); });
  const d = open(L) + 'L' + tail(open(R.slice().reverse())).replace(/^/, `${n2(R[n][0])} ${n2(R[n][1])}`) + 'z';
  const s = fill(d, [c, ''], `stroke="${tone(c, -.8)}" stroke-width="${n2(line * SOFT.k)}" stroke-linejoin="round"`) + inside(sil(d), `<g transform="translate(${n2(w0 * .28)} ${n2(w0 * .1)})">${pen(open(sm), tone(c, -.55), w0 * .6, .6)}</g><g transform="translate(${n2(-w0 * .2)} ${n2(-w0 * .08)})">${pen(open(sm), tone(c, .45), w0 * .2, .8)}</g>`);
  return obj(s, sil(d));
}
/** Клуб пыли, дыма или пуха: круги [x, y, r], слитые в одно мягкое облако. */
export function puff(list, c, e = -.24) {
  const d = list.map(([x, y, r]) => ell(x, y, r, r * .95)), all = d.map(q => sil(q)).join('');
  let s = d.map(q => `<path d="${q}" fill="${tone(c, e)}" stroke="${tone(c, e)}" stroke-width="2"/>`).join('') + d.map(q => flat(q, c)).join('');
  list.forEach(([x, y, r], i) => { s += fill(d[i], rg(x - r * .3, y - r * .42, r * 1.3, [[0, tone(c, .9), 1], [.5, tone(c, .4), .75], [1, c, 0]])); });
  s += inside(all, list.slice(0, 5).map(([x, y, r]) => pen(`M${n2(x + r * .2)} ${n2(y + r * .74)}Q${n2(x + r * .8)} ${n2(y + r * .56)} ${n2(x + r * .78)} ${n2(y - r * .1)}`, tone(c, e), 1.5, .5)).join(''));
  return obj(s, all + list.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="currentColor" stroke-width="2"/>`).join(''));
}
