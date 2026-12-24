// Добавка к lib.mjs для живых рисунков: мягкий объём, трубки (руки, ноги, шеи), оболочки, пятна.
// Координаты те же, что в lib.mjs: ноги в (0,0), вверх это минус.
import { mix, lighten, darken, ell, LINE } from './lib.mjs';

/** Живые мелочи поверх любой позы: blink глаза закрыты, half полузакрыты, awake глаза открыты и на радостях, look взгляд, ear взмах уха (градусы), ears оба уха выше или ниже, flap взмах раскрытых крыльев, tongue язык наружу, yawn зевок. */
export const LIVE = { blink: 0, half: 0, awake: 0, look: null, ear: 0, ears: 0, flap: 0, tongue: 0, yawn: 0 };
/** Рисует f с этими мелочами и возвращает всё как было. */
export const live = (o, f) => { const was = { ...LIVE }; Object.assign(LIVE, o); try { return f(); } finally { Object.assign(LIVE, was); } };
let n = 0;
export const uid = () => 'q' + (++n) + '_';
export const F = v => typeof v === 'number' ? +v.toFixed(2) : v;
export const RAD = Math.PI / 180;

/** Набор тонов одного цвета: h свет, m основной, s тень, l линия, sh цвет затемнения, hl цвет блика. */
export const tone = c => typeof c === 'object' ? c
  : { h: lighten(c, .36), m: c, s: darken(c, .26), l: darken(c, .62), sh: darken(c, .72), hl: lighten(c, .8) };

/** Фильтр объёма: свет вдоль левого верхнего края, тень вдоль правого нижнего. d - глубина в единицах игры. */
function volume(id, t, d, sa, ha) {
  return `<filter id="${id}" x="-.3" y="-.3" width="1.6" height="1.6" color-interpolation-filters="sRGB">` +
    `<feGaussianBlur in="SourceAlpha" stdDeviation="${F(d * .75)}" result="a"/>` +
    `<feOffset in="a" dx="${F(-d)}" dy="${F(-d * 1.15)}" result="b"/><feComposite in="SourceAlpha" in2="b" operator="out" result="c"/>` +
    `<feFlood flood-color="${t.sh}" flood-opacity="${sa}"/><feComposite in2="c" operator="in" result="s"/>` +
    `<feOffset in="a" dx="${F(d * .8)}" dy="${F(d)}" result="e"/><feComposite in="SourceAlpha" in2="e" operator="out" result="k"/>` +
    `<feFlood flood-color="${t.hl}" flood-opacity="${ha}"/><feComposite in2="k" operator="in" result="w"/>` +
    `<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="s"/><feMergeNode in="w"/></feMerge></filter>`;
}

/**
 * Главная кисть: раскрашенная фигура с мягким объёмом.
 * d - контур или список контуров (они сливаются в одно целое), c - цвет или набор тонов,
 * inner - детали внутри (обрезаются по контуру, объём ложится поверх них), o - толщина линии, v - глубина объёма,
 * box [x0, y0, x1, y1] - общий перелив на несколько контуров сразу, чтобы между ними не было шва,
 * join - детали видны и там, где контуры накладываются друг на друга (обычная обрезка их там теряет).
 */
export function form(d, c, { o = .55, inner = '', v = 1.5, sa = .42, ha = .42, line, g = .6, over = '', box, join = 0 } = {}) {
  const t = tone(c), id = uid(), ds = Array.isArray(d) ? d : [d];
  const all = a => ds.map(p => `<path d="${p}" ${a}/>`).join(''), cut = join && ds.length > 1 ? 'mask' : 'clip-path';
  return `<defs><linearGradient id="${id}g" ${box ? `gradientUnits="userSpaceOnUse" x1="${F(box[0] * .75 + box[2] * .25)}" y1="${F(box[1])}" x2="${F(box[0] * .25 + box[2] * .75)}" y2="${F(box[3])}"` : 'x1=".25" y1="0" x2=".75" y2="1"'}><stop offset="0" stop-color="${mix(t.m, t.h, g)}"/><stop offset=".5" stop-color="${t.m}"/>` +
    `<stop offset="1" stop-color="${mix(t.m, t.s, g)}"/></linearGradient>${v ? volume(id + 'v', t, v, sa, ha) : ''}` +
    (inner || over ? cut === 'mask' ? `<mask id="${id}c" maskUnits="userSpaceOnUse" x="-400" y="-400" width="800" height="800">${all('fill="#fff"')}</mask>` : `<clipPath id="${id}c">${ds.map(p => `<path d="${p}"/>`).join('')}</clipPath>` : '') + '</defs>' +
    (o ? all(`fill="none" stroke="${line || t.l}" stroke-width="${F(o * 2)}" stroke-linejoin="round" stroke-linecap="round"`) : '') +
    `<g${v ? ` filter="url(#${id}v)"` : ''}>${all(`fill="url(#${id}g)"`)}${inner ? `<g ${cut}="url(#${id}c)">${inner}</g>` : ''}</g>` +
    (over ? `<g ${cut}="url(#${id}c)">${over}</g>` : '');
}

/** Общая обводка вокруг всего рисунка: скруглённая, у тонких кончиков сходит на нет. w - толщина в единицах игры. */
export function rim(s, w = .75, c = LINE) {
  const id = uid(), b = w * .8;
  return `<defs><filter id="${id}" x="-.15" y="-.15" width="1.3" height="1.3" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="${F(b)}" result="b"/>` +
    `<feComponentTransfer in="b" result="t"><feFuncA type="linear" slope="9" intercept="-.62"/></feComponentTransfer><feFlood flood-color="${c}"/><feComposite in2="t" operator="in" result="l"/>` +
    `<feMerge><feMergeNode in="l"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><g filter="url(#${id})">${s}</g>`;
}

/** Плоская фигура без объёма. */
export const flat = (d, c, a = 1, extra = '') => `<path d="${d}" fill="${c}"${a < 1 ? ` opacity="${a}"` : ''} ${extra}/>`;
/** Линия. */
export const ln = (d, c = LINE, w = .6, a = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${F(w)}" stroke-linecap="round" stroke-linejoin="round"${a < 1 ? ` opacity="${a}"` : ''}/>`;
/** Размытое пятно: румянец, мягкая тень, отсвет. */
export function soft(x, y, rx, ry, c, a = .5, rot = 0) {
  const id = uid();
  return `<defs><radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity="${a}"/><stop offset=".55" stop-color="${c}" stop-opacity="${F(a * .6)}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs>` +
    `<ellipse cx="${F(x)}" cy="${F(y)}" rx="${F(rx)}" ry="${F(ry)}" fill="url(#${id})"${rot ? ` transform="rotate(${F(rot)} ${F(x)} ${F(y)})"` : ''}/>`;
}
export const oval = (x, y, rx, ry, c, a = 1, rot = 0) => `<ellipse cx="${F(x)}" cy="${F(y)}" rx="${F(rx)}" ry="${F(ry)}" fill="${c}"${a < 1 ? ` opacity="${a}"` : ''}${rot ? ` transform="rotate(${F(rot)} ${F(x)} ${F(y)})"` : ''}/>`;
/** Повёрнутый эллипс как контур. */
export function ellR(x, y, rx, ry, rot = 0) {
  if (!rot) return ell(x, y, rx, ry);
  const c = Math.cos(rot * RAD), s = Math.sin(rot * RAD);
  return `M${F(x - rx * c)} ${F(y - rx * s)}A${F(rx)} ${F(ry)} ${F(rot)} 1 1 ${F(x + rx * c)} ${F(y + rx * s)}A${F(rx)} ${F(ry)} ${F(rot)} 1 1 ${F(x - rx * c)} ${F(y - rx * s)}z`;
}
export const at = (s, x, y, rot = 0, sx = 1, sy = sx) => `<g transform="translate(${F(x)} ${F(y)})${rot ? ` rotate(${F(rot)})` : ''}${sx !== 1 || sy !== 1 ? ` scale(${F(sx)} ${F(sy)})` : ''}">${s}</g>`;

// ------------------------------------------------------------ трубки
/** Плавная середина трубки через точки [x, y, радиус]. step - сколько отрезков между точками. */
export function spine(pts, step = 8) {
  const out = [], at = i => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let j = 0; j < step; j++) {
      const t = j / step, t2 = t * t, t3 = t2 * t;
      out.push([0, 1, 2].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3)));
    }
  }
  out.push(at(pts.length - 1).slice());
  return out;
}
const dirAt = (s, i) => { const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
/** Контур трубки по готовой середине. caps: скруглять начало и конец. */
export function tubeOf(s, caps = [1, 1]) {
  const L = [], R = [];
  s.forEach((p, i) => { const [dx, dy] = dirAt(s, i); L.push([p[0] - dy * p[2], p[1] + dx * p[2]]); R.push([p[0] + dy * p[2], p[1] - dx * p[2]]); });
  const cap = (i, sgn) => { const [dx, dy] = dirAt(s, i), p = s[i], o = []; for (let k = 1; k < 8; k++) { const a = Math.PI * k / 8; const cx = Math.cos(a), sx = Math.sin(a); o.push([p[0] + p[2] * (-dy * cx * sgn + dx * sx * sgn), p[1] + p[2] * (dx * cx * sgn + dy * sx * sgn)]); } return o; };
  const pts = [...L, ...(caps[1] ? cap(s.length - 1, 1) : []), ...R.reverse(), ...(caps[0] ? cap(0, -1) : [])];
  return 'M' + pts.map(p => F(p[0]) + ' ' + F(p[1])).join('L') + 'z';
}
export const tube = (pts, caps, step) => tubeOf(spine(pts, step), caps);
/** Поперечная дуга на трубке в месте i: манжета, полоска. bow - выпуклость. */
export function ring(s, i, bow = .5, wide = 1) {
  const p = s[i], [dx, dy] = dirAt(s, i), r = p[2] * wide;
  return `M${F(p[0] - dy * r)} ${F(p[1] + dx * r)}Q${F(p[0] + dx * bow * r)} ${F(p[1] + dy * bow * r)} ${F(p[0] + dy * r)} ${F(p[1] - dx * r)}`;
}
/** Угол трубки в месте i, градусы. */
export const angleAt = (s, i) => { const [dx, dy] = dirAt(s, i); return Math.atan2(dy, dx) / RAD; };

/** Выпуклая оболочка вокруг эллипсов [x, y, rx, ry, поворот]: тело из шаров. */
export function hull(list, m = 64) {
  const pts = [];
  for (const [x, y, rx, ry = rx, rot = 0] of list) {
    const c = Math.cos(rot * RAD), s = Math.sin(rot * RAD);
    for (let i = 0; i < m; i++) { const a = i / m * Math.PI * 2, u = rx * Math.cos(a), v = ry * Math.sin(a); pts.push([x + u * c - v * s, y + u * s + v * c]); }
  }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = ps => { const h = []; for (const p of ps) { while (h.length > 1 && cr(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return 'M' + [...half(pts), ...half(pts.slice().reverse())].map(p => F(p[0]) + ' ' + F(p[1])).join('L') + 'z';
}

/** Локоть или колено: сустав между точками a и b (трёхмерными) при длинах l1 и l2, согнут в сторону hint. */
export function joint(a, b, l1, l2, hint) {
  const d = b.map((v, i) => v - a[i]), len = Math.max(.01, Math.hypot(...d)), u = d.map(v => v / len), L = Math.min(len, (l1 + l2) * .999);
  const k = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), p = hint.reduce((s, v, i) => s + v * u[i], 0);
  const q = hint.map((v, i) => v - p * u[i]), ql = Math.hypot(...q) || 1;
  return a.map((v, i) => v + u[i] * k * len / L + q[i] / ql * h);
}

// ------------------------------------------------------------ глаза
/**
 * Большой тёплый глаз. mood: open, closed (спокойно закрыт), joy (дугой вверх), sleep.
 * look - сдвиг зрачка в долях, lash - ресницы (-1 слева, 1 справа, 0 нет).
 */
export function bigEye(x, y, rx, ry, { look = [0, 0], mood = 'open', lash = 0, iris = '#8a4f24', lid = '#3a2013', white = '#fffdf6', lidW = .95, shut = 0, skin = '#ffcfa0' } = {}) {
  if (mood === 'closed' || mood === 'sleep') {
    const d = `M${F(x - rx * 1.05)} ${F(y + ry * .12)}Q${F(x)} ${F(y + ry * .85)} ${F(x + rx * 1.05)} ${F(y + ry * .12)}`;
    return ln(d, lid, lidW * 1.1) + (lash ? ln(`M${F(x + lash * rx * .95)} ${F(y + ry * .22)}l${F(lash * rx * .5)} ${F(ry * .22)}M${F(x + lash * rx * .5)} ${F(y + ry * .45)}l${F(lash * rx * .32)} ${F(ry * .34)}`, lid, lidW * .6) : '');
  }
  if (mood === 'joy') return ln(`M${F(x - rx * 1.05)} ${F(y + ry * .35)}Q${F(x)} ${F(y - ry * .85)} ${F(x + rx * 1.05)} ${F(y + ry * .35)}`, lid, lidW * 1.15);
  const id = uid(), ix = x + look[0] * rx * .26, iy = y + ry * .02 + look[1] * ry * .2;
  return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${darken(iris, .55)}"/><stop offset=".55" stop-color="${iris}"/><stop offset="1" stop-color="${lighten(iris, .38)}"/></linearGradient><clipPath id="${id}c"><path d="${ell(x, y, rx, ry)}"/></clipPath></defs>` +
    `<path d="${ell(x, y, rx, ry)}" fill="${white}" stroke="${lid}" stroke-width="${F(lidW * .5)}"/>` +
    `<g clip-path="url(#${id}c)"><path d="${ell(ix, iy, rx * .86, ry * .9)}" fill="url(#${id})"/>${oval(ix, iy, rx * .45, ry * .5, '#241008')}${oval(x, y - ry * .95, rx * 1.1, ry * .42, '#7a4a2c', .25)}</g>` +
    oval(ix - rx * .3, iy - ry * .36, rx * .3, ry * .27, '#fff') + oval(ix + rx * .3, iy + ry * .36, rx * .15, ry * .14, '#fff', .85) +
    (shut > .04 ? lidDown(x, y, rx, ry, shut, lid, lidW, skin) : ln(`M${F(x - rx * 1.04)} ${F(y - ry * .28)}Q${F(x - rx * .72)} ${F(y - ry * 1.12)} ${F(x)} ${F(y - ry * 1.08)}Q${F(x + rx * .74)} ${F(y - ry * 1.1)} ${F(x + rx * 1.04)} ${F(y - ry * .28)}`, lid, lidW)) +
    (lash ? ln(`M${F(x + lash * rx * .92)} ${F(y - ry * .55)}l${F(lash * rx * .62)} ${F(-ry * .3)}M${F(x + lash * rx * 1.04)} ${F(y - ry * .22)}l${F(lash * rx * .55)} ${F(-ry * .06)}`, lid, lidW * .62) : '');
}
/** Опущенное веко: shut от 0 (глаз открыт) до 1 (закрыт). */
function lidDown(x, y, rx, ry, shut, lid, w, skin) {
  const c = typeof skin === 'object' ? skin : tone(skin), Y = y - ry * 1.02 + shut * ry * 1.75, bow = ry * (.12 + shut * .42), id = uid();
  return `<defs><clipPath id="${id}"><path d="${ell(x, y, rx * 1.1, ry * 1.12)}"/></clipPath></defs><g clip-path="url(#${id})"><path d="M${F(x - rx * 1.3)} ${F(y - ry * 1.5)}H${F(x + rx * 1.3)}V${F(Y - bow * .3)}Q${F(x)} ${F(Y + bow)} ${F(x - rx * 1.3)} ${F(Y - bow * .3)}z" fill="${mix(c.m, c.s, .35)}"/></g>` +
    ln(`M${F(x - rx * 1.06)} ${F(Y - bow * .1)}Q${F(x)} ${F(Y + bow)} ${F(x + rx * 1.06)} ${F(Y - bow * .1)}`, lid, w);
}
