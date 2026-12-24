// Временные картинки: строительный набор для изометрии 2:1 (стены, крыши, окна, двери, доски, камень).
// Точка (0,0) это передний нижний угол основания. a - вдоль левой стены (влево вверх, отрицательные), b - вдоль правой (вправо вверх, отрицательные), z - вверх.
import { smooth, ell, rnd } from './lib.mjs';
import { SOFT, Pile, obj, sil, silLine, at, join, inside, grain, blur, sphere, orb, shine, tone, vary, blade, tube, horn, fill, flat, pen, lg, rg, M, open, n2, pol, lerp, clamp, uid } from './things-kit.mjs';
import * as F from './things-fruit.mjs';

export const P = (a, b, z = 0) => [a - b, (a + b) / 2 - z];
/** Рисунок на левой стене (смотрит влево вниз): x вдоль стены от переднего угла (отрицательный), y вверх отрицательный. */
export const onL = (s, b = 0, a = 0) => `<g transform="matrix(1 .5 0 1 ${n2(a - b)} ${n2((a + b) / 2)})">${s}</g>`;
/** Рисунок на правой стене (смотрит вправо вниз): x вправо от переднего угла, y вверх отрицательный. */
export const onR = (s, a = 0, b = 0) => `<g transform="matrix(1 -.5 0 1 ${n2(a - b)} ${n2((a + b) / 2)})">${s}</g>`;
/** Рисунок на горизонтальной плоскости высоты z: x = a, y = b. */
export const onTop = (s, z = 0) => `<g transform="matrix(1 .5 -1 .5 0 ${n2(-z)})">${s}</g>`;
export const poly = pts => M(...pts) + 'z';
export const rect = (x, y, w, h, r = 0) => r ? `M${n2(x + r)} ${n2(y)}h${n2(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${n2(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${n2(2 * r - w)}a${r} ${r} 0 0 1 ${-r} ${-r}v${n2(2 * r - h)}a${r} ${r} 0 0 1 ${r} ${-r}z` : `M${n2(x)} ${n2(y)}h${n2(w)}v${n2(h)}h${n2(-w)}z`;
const edge = (c, w = .5) => `stroke="${tone(c, SOFT.k < 1 ? -.56 : -.78)}" stroke-width="${SOFT.k < 1 ? n2(w * .8) : w}" stroke-linejoin="round"`;

// ------------------------------------------------------------ стены в своих координатах: x от 0 до len, y от -h до 0
/** Бревенчатая стена. lit - общий свет стены. */
export function logs(len, h, { c = '#c98f52', lh = 7.4, lit = 0, seed = 'log' } = {}) {
  const g = rnd(seed), n = Math.round(h / lh), H = h / n; let s = flat(rect(0, -h, len, h), tone(c, -.7 + lit));
  for (let i = 0; i < n; i++) {
    const y = -H * (i + 1), cc = vary(tone(c, lit), g, .025, 4);
    s += fill(rect(-.4, y + .3, len + .8, H - .5, H * .42), lg(0, y, 0, y + H, [[0, tone(cc, .12)], [.28, tone(cc, .42)], [.6, cc], [1, tone(cc, -.52)]]));
    let v = ''; for (let k = 0; k < len / 13; k++) { const x = g() * len * .9, l = 5 + g() * 12; v += `M${n2(x)} ${n2(y + H * (.35 + g() * .4))}q${n2(l / 2)} ${n2((g() - .5) * 1.2)} ${n2(l)} 0`; } s += pen(v, tone(cc, -.45), .55, .55);
    if (g() < .5) { const x = 6 + g() * (len - 12); s += `<ellipse cx="${n2(x)}" cy="${n2(y + H * .5)}" rx="1.7" ry="1.1" fill="${tone(cc, -.5)}" opacity=".7"/>`; }
  }
  return s;
}
/** Торцы брёвен столбиком: x - где, вдоль стены. */
export function logEnds(x, h, { c = '#e0b478', lh = 7.4, lit = 0, r = .52, odd = 0 } = {}) {
  const n = Math.round(h / lh), H = h / n; let s = '';
  for (let i = odd; i < n; i += 1) { const y = -H * (i + .5), R = H * r; s += `<ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(R)}" ry="${n2(R)}" fill="${tone(c, lit)}" stroke="${tone(c, -.7)}" stroke-width=".7"/><circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(R * .6)}" fill="none" stroke="${tone(c, -.4 + lit)}" stroke-width=".55"/><circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(R * .2)}" fill="${tone(c, -.45 + lit)}"/>`; }
  return s;
}
/** Доски: вертикальные или горизонтальные. */
export function planks(len, h, { c = '#d3a062', w = 7, lit = 0, seed = 'pl', hor = false } = {}) {
  const g = rnd(seed), L = hor ? h : len, n = Math.max(1, Math.round(L / w)), W = L / n; let s = flat(rect(0, -h, len, h), tone(c, -.7 + lit));
  for (let i = 0; i < n; i++) {
    const cc = vary(tone(c, lit), g, .03, 5), r = hor ? rect(0, -W * (i + 1) + .25, len, W - .5) : rect(W * i + .25, -h, W - .5, h);
    s += fill(r, hor ? lg(0, -W * (i + 1), 0, -W * i, [[0, tone(cc, .24)], [.3, cc], [1, tone(cc, -.24)]]) : lg(W * i, 0, W * (i + 1), 0, [[0, tone(cc, .22)], [.35, cc], [1, tone(cc, -.2)]]));
    let v = ''; for (let k = 0; k < (hor ? len : h) / 16; k++) { const l = 5 + g() * 9; if (hor) v += `M${n2(g() * (len - l))} ${n2(-W * (i + .3 + g() * .4))}q${n2(l / 2)} ${n2(g() - .5)} ${n2(l)} 0`; else v += `M${n2(W * (i + .3 + g() * .4))} ${n2(-h + g() * (h - l))}q${n2(g() - .5)} ${n2(l / 2)} 0 ${n2(l)}`; }
    s += pen(v, tone(cc, -.45), .5, .5);
  }
  return s;
}
/** Каменная кладка из округлых булыжников. */
export function stones(len, h, { c = '#b3aea0', size = 8, lit = 0, seed = 'stn', mortar = '#6e675a' } = {}) {
  const g = rnd(seed), rows = Math.max(1, Math.round(h / (size * .72))), H = h / rows; let s = flat(rect(0, -h, len, h), tone(mortar, lit * .8));
  for (let j = 0; j < rows; j++) { let x = -g() * size * .6; while (x < len) { const w = size * (.75 + g() * .7), x0 = Math.max(.2, x), x1 = Math.min(len - .2, x + w - .7); if (x1 - x0 > 1.4) { const y = -H * (j + 1) + .35, cc = vary(tone(c, lit), g, .05, 14), hh = H - .7, r = Math.min(hh, x1 - x0) * .36; s += fill(rect(x0, y, x1 - x0, hh, n2(r)), lg(x0, y, x0 + (x1 - x0) * .5, y + hh, [[0, tone(cc, .46)], [.45, cc], [1, tone(cc, -.42)]]), `stroke="${tone(cc, -.6)}" stroke-width=".35"`); } x += w; } }
  return s;
}
export function bricks(len, h, { c = '#c8634a', bw = 9, bh = 4.4, lit = 0, seed = 'br', mortar = '#e0c9a8' } = {}) {
  const g = rnd(seed), rows = Math.round(h / bh), H = h / rows; let s = flat(rect(0, -h, len, h), tone(mortar, lit - .1));
  for (let j = 0; j < rows; j++) for (let x = (j % 2 ? -bw / 2 : 0); x < len; x += bw) { const x0 = Math.max(0, x + .3), x1 = Math.min(len, x + bw - .3), cc = vary(tone(c, lit), g, .045, 9); if (x1 > x0 + .5) s += fill(rect(x0, -H * (j + 1) + .3, x1 - x0, H - .6, .5), lg(0, -H * (j + 1), 0, -H * j, [[0, tone(cc, .24)], [.4, cc], [1, tone(cc, -.24)]])); }
  return s;
}
/** Тень под свесом крыши: сверху вниз. */
export const eaveShade = (len, h, d = 14, a = .5) => fill(rect(0, -h, len, d), lg(0, -h, 0, -h + d, [[0, '#2a1408', a], [1, '#2a1408', 0]]));
export const cornerShade = (len, h, a = .22) => fill(rect(0, -h, len, h), lg(0, 0, len, 0, [[0, '#2a1408', 0], [1, '#2a1408', a]]));

// ------------------------------------------------------------ окна, двери, ящики с цветами (координаты стены, x - середина, y - низ)
/** Настроение здания: lamp - горят окна и фонарь. */
export const MOOD = { lamp: 0 };
export function win(x, y, w, h, { frame = '#f8efdc', shut, lit = 0, arch = 0, cross = 1, carved = 0, box, seed = 'w', glow = MOOD.lamp } = {}) {
  const X = x - w / 2, Y = y - h, fr = 1.9, d = arch ? `M${n2(X)} ${n2(y)}V${n2(Y + arch)}Q${n2(X)} ${n2(Y)} ${n2(x)} ${n2(Y)}T${n2(X + w)} ${n2(Y + arch)}V${n2(y)}z` : rect(X, Y, w, h, .8); let s = '';
  if (shut) for (const k of [-1, 1]) { // ставни
    const sx = k < 0 ? X - w * .5 - 1.6 : X + w + 1.6, sw = w * .5, c = tone(shut, lit);
    s += fill(rect(sx, Y - .4, sw, h + .8, .7), lg(sx, 0, sx + sw, 0, [[0, tone(c, .26)], [1, tone(c, -.16)]]), edge(shut)) + pen([.2, .4, .6, .8].map(t => `M${n2(sx + 1.4)} ${n2(Y + h * t)}h${n2(sw - 2.8)}`).join(''), tone(c, -.5), .6, .8);
    if (carved) { const cx = sx + sw / 2, cy = Y + h * .5; s += `<path d="M${n2(cx)} ${n2(cy + 2.6)}C${n2(cx - 4)} ${n2(cy - .6)} ${n2(cx - 2)} ${n2(cy - 3.6)} ${n2(cx)} ${n2(cy - 1.4)}C${n2(cx + 2)} ${n2(cy - 3.6)} ${n2(cx + 4)} ${n2(cy - .6)} ${n2(cx)} ${n2(cy + 2.6)}z" fill="${tone(frame, lit)}" stroke="${tone(shut, -.6)}" stroke-width=".4"/>`; }
  }
  const fc = tone(frame, lit);
  if (carved) { // резной наличник
    const top = `M${n2(X - 4)} ${n2(Y - 1)}L${n2(X - 3)} ${n2(Y - 4)}Q${n2(X + w * .2)} ${n2(Y - 5)} ${n2(x)} ${n2(Y - 9)}Q${n2(X + w * .8)} ${n2(Y - 5)} ${n2(X + w + 3)} ${n2(Y - 4)}L${n2(X + w + 4)} ${n2(Y - 1)}z`;
    s += flat(top, fc) + `<path d="${top}" fill="none" ${edge('#b98a5a', .5)}/>` + [.2, .5, .8].map(t => `<circle cx="${n2(X + w * t)}" cy="${n2(Y - (t === .5 ? 4.4 : 2.7))}" r="1" fill="${tone('#4a8ac0', lit)}"/>`).join('');
    const bot = `M${n2(X - 3)} ${n2(y + 1)}h${n2(w + 6)}l-1.6 3.4q${n2(-w * .16)} -2 ${n2(-w * .24)} 1q${n2(-w * .13)} 2.6 ${n2(-w * .26)} 0q${n2(-w * .1)} -3 ${n2(-w * .26)} -1z`; if (!box) s += flat(bot, fc) + `<path d="${bot}" fill="none" ${edge('#b98a5a', .4)}/>`;
  }
  s += `<path d="${d}" fill="${fc}" stroke="${fc}" stroke-width="${fr * 2}" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${tone('#b98a5a', -.6)}" stroke-width="${fr * 2 + 1}" stroke-linejoin="round" opacity="0"/>`;
  s = s.replace(`<path d="${d}" fill="${fc}" stroke="${fc}"`, `<path d="${d}" fill="none" stroke="${tone('#9a6a3a', -.6)}" stroke-width="${fr * 2 + 1}" stroke-linejoin="round"/><path d="${d}" fill="${fc}" stroke="${fc}"`);
  s += fill(d, lg(X, Y, X + w, y, glow ? [[0, '#fff9d8'], [.45, '#ffe795'], [1, '#fbbf58']] : [[0, '#d8f2fa'], [.45, '#8fcbe6'], [1, '#4f90b8']]), `stroke="#3a4a56" stroke-width=".5"`);
  s += inside(sil(d), flat(`M${n2(X)} ${n2(Y + h * .62)}L${n2(X + w * .62)} ${n2(Y)}h${n2(w * .22)}L${n2(X)} ${n2(Y + h * .9)}z`, '#ffffff', glow ? .3 : .45) + flat(`M${n2(X)} ${n2(Y)}h${n2(w * .3)}q${n2(-w * .02)} ${n2(h * .34)} ${n2(-w * .3)} ${n2(h * .52)}zM${n2(X + w)} ${n2(Y)}h${n2(-w * .3)}q${n2(w * .02)} ${n2(h * .34)} ${n2(w * .3)} ${n2(h * .52)}z`, glow ? '#ffe9b8' : '#fff6ea', .8));
  if (cross) s += pen(`M${n2(x)} ${n2(Y)}V${n2(y)}M${n2(X)} ${n2(Y + h * .42)}h${n2(w)}`, fc, 1.5) + pen(`M${n2(x + .9)} ${n2(Y + 1)}V${n2(y)}M${n2(X)} ${n2(Y + h * .42 + .95)}h${n2(w)}`, '#5a4a3a', .35, .6);
  if (box) s += flowerBox(x, y + 1.4, w + 7, { lit, seed });
  return s;
}
const BLOOMS = ['#e8483e', '#ffd23c', '#ffffff', '#f58fa6', '#ff8a2a'];
/** Ящик с цветами под окном или на перилах. y - верх ящика. */
export function flowerBox(x, y, w, { lit = 0, seed = 'fb', c = '#a8683a', h = 5, colors = BLOOMS } = {}) {
  const g = rnd(seed), X = x - w / 2; let s = fill(rect(X, y, w, h, .8), lg(0, y, 0, y + h, [[0, tone(c, .24 + lit)], [1, tone(c, -.24 + lit)]]), edge(c, .5)) + pen(`M${n2(X + 1)} ${n2(y + h * .5)}h${n2(w - 2)}`, tone(c, -.5), .45, .6);
  const n = Math.round(w / 2.5), p = new Pile(); for (let i = 0; i < n; i++) { const fx = X + 1 + (w - 2) * i / (n - 1); for (const a of [60 + g() * 20, 110 + g() * 20, 240 + g() * 60]) p.add(blade(fx, y + .4, a > 200 ? a - 360 + (g() < .5 ? 360 : 0) : a, 4 + g() * 1.6, 1.1, tone('#5fa836', lit + (g() - .5) * .4), { veins: 0, mid: 0, line: .25 }), .2, .2, .5); }
  for (let i = 0; i < n; i++) { const fx = X + 1 + (w - 2) * (i + .3 * g()) / (n - 1), c2 = colors[Math.floor(g() * colors.length)]; p.add(at(F.floret(1.9 + g() * .5, { c: tone(c2, lit * .7), centre: c2 === '#ffd23c' ? '#e8892a' : '#ffd84a', sq: .95 }), fx, y - 1.6 - (i % 2) * 2.1 + g()), .3, .2, .7); }
  return s + p.obj().s;
}
export function door(x, w, h, { c = '#a4673a', lit = 0, arch = 4, frame = '#e8cfa2', glass = 0, y = 0 } = {}) {
  const X = x - w / 2, Y = y - h, d = `M${n2(X)} ${n2(y)}V${n2(Y + arch)}Q${n2(X)} ${n2(Y)} ${n2(x)} ${n2(Y)}T${n2(X + w)} ${n2(Y + arch)}V${n2(y)}z`; let s = `<path d="${d}" fill="none" stroke="${tone(frame, -.72)}" stroke-width="5.2" stroke-linejoin="round"/><path d="${d}" fill="${tone(frame, lit)}" stroke="${tone(frame, lit)}" stroke-width="4" stroke-linejoin="round"/>`;
  s += fill(d, lg(X, 0, X + w, 0, [[0, tone(c, .2 + lit)], [.6, tone(c, lit)], [1, tone(c, -.3 + lit)]]), edge(c)); let v = ''; for (let i = 1; i < 4; i++) v += `M${n2(X + w * i / 4)} ${n2(Y + 1)}V${n2(y)}`; s += pen(v, tone(c, -.6), .7, .8);
  s += pen(`M${n2(X + 1)} ${n2(Y + h * .24)}h${n2(w * .62)}M${n2(X + 1)} ${n2(Y + h * .78)}h${n2(w * .62)}`, '#4a4a4e', 1.4) + `<circle cx="${n2(X + w * .82)}" cy="${n2(Y + h * .56)}" r="1.4" fill="#f2c23c" stroke="#6a4310" stroke-width=".4"/>`;
  if (glass) s += win(x, Y + h * .46, w * .44, h * .24, { frame, lit, cross: 1, arch: 2 });
  return s;
}

// ------------------------------------------------------------ соломенная крыша
const STRAW = '#e2b558';
/** Скат соломы. r1,r2 - конёк слева и справа, e1,e2 - свес слева и справа (точки экрана). */
export function thatch({ r1, r2, e1, e2, rows = 4, lit = 0, thick = 9, seed = 'th', bulge = 5, c = STRAW, dens = 1, lip: lp = 0 }) {
  const g = rnd(seed), nx = e1[1] - r1[1], up = [(r1[0] + r2[0] - e1[0] - e2[0]) / 2, (r1[1] + r2[1] - e1[1] - e2[1]) / 2];
  const pt = (s, t) => { const x = lerp(lerp(r1[0], r2[0], s), lerp(e1[0], e2[0], s), t), y = lerp(lerp(r1[1], r2[1], s), lerp(e1[1], e2[1], s), t), k = Math.sin(Math.PI * t) * bulge, rr = (1 - Math.min(1, Math.min(s, 1 - s) / .05)) ** 2 * t * 3; return [x - k * .4, y + k * .55 - rr + Math.sin(s * 9 + t * 3) * .5]; };
  const W = Math.hypot(e2[0] - e1[0], e2[1] - e1[1]), cc = tone(c, lit); let s = '', m = '';
  // толщина свеса: срез соломы, виден снизу
  const lip = []; for (let i = 0; i <= 24; i++) { const q = pt(i / 24, 1); lip.push([q[0], q[1] + thick * (.92 + .12 * Math.sin(i * 1.7))]); }
  const eave = []; for (let i = 0; i <= 24; i++) eave.push(pt(i / 24, .985));
  const lipD = open(eave) + 'L' + open(lip.reverse()).slice(1) + 'z'; m += sil(lipD); s += fill(lipD, lg(0, (e1[1] + e2[1]) / 2, 0, (e1[1] + e2[1]) / 2 + thick, [[0, tone(cc, -.3)], [1, tone(cc, -.72)]]));
  let v = '', v2 = ''; for (let i = 0; i < W * .9 * dens; i++) { const q = pt(g(), .99), l = thick * (.35 + g() * .6); (g() < .5 ? (v += `M${n2(q[0])} ${n2(q[1] + 1)}v${n2(l)}`) : (v2 += `M${n2(q[0])} ${n2(q[1] + 1)}v${n2(l)}`)); } s += inside(sil(lipD), pen(v, tone(cc, .1), .8, .75) + pen(v2, tone(cc, -.8), .8, .6));
  // ряды снизу вверх, верхний лежит на нижнем
  for (let j = rows - 1; j >= 0; j--) {
    const t0 = j / rows, t1 = (j + 1) / rows, last = j === rows - 1, jag = [], N = Math.round(W / 2.6); for (let i = 0; i <= N; i++) jag.push(pt(i / N, clamp(t1 + (last ? (i % 2 ? .012 : -.004) : (i % 2 ? .03 : -.004) + (g() - .5) * .024), 0, 1.03)));
    const top = []; for (let i = 0; i <= 12; i++) top.push(pt(i / 12, t0)); const L = [], R = []; for (let i = 1; i < 5; i++) { L.push(pt(0, lerp(t0, t1, i / 5))); R.push(pt(1, lerp(t1, t0, i / 5))); }
    const d = M(...top.slice().reverse(), ...L, ...jag, ...R) + 'z'; if (!last) s += `<g transform="translate(-.5 ${n2(3 + lp)})">${flat(d, '#8a4a10', .24)}</g><g transform="translate(-.4 ${n2(1.5 + lp)})">${flat(d, '#6a3408', .42)}</g>` + (lp ? `<g transform="translate(0 ${lp})">${flat(d, tone(cc, -.5))}</g><g transform="translate(0 ${n2(lp * .5)})">${flat(d, tone(cc, -.3))}</g>` : '');
    const A = pt(.5, t0), B = pt(.5, t1); m += sil(d); s += fill(d, lg(A[0], A[1], B[0], B[1], [[0, tone(cc, -.34)], [.32, tone(cc, -.02)], [.78, tone(cc, .2)], [1, tone(cc, .06)]]));
    const T3 = ['', '', '', '']; for (let i = 0; i < W * 1.5 * dens; i++) { const u = g(), t = lerp(t0, t1, g() * .8), a = pt(u, t), b = pt(clamp(u + (g() - .5) * .012), Math.min(t1 + .02, t + (t1 - t0) * (.25 + g() * .4))), k = Math.floor(g() * 4); T3[k] += M(a, b); }
    s += inside(sil(d), pen(T3[0], tone(cc, -.5), .9, .55) + pen(T3[1], tone(cc, -.22), .9, .7) + pen(T3[2], tone(cc, .38), .9, .8) + pen(T3[3], tone(cc, .66), .8, .75));
  }
  return { s: inside(m, s), m, pt };
}
/** Конёк: толстый валик соломы с зубчиками и перехватами. from, to - точки, w - ширина. */
export function ridge(p1, p2, { w = 11, lit = 0, c = STRAW, seed = 'rd', drop = [-.42, .9] } = {}) {
  const g = rnd(seed), L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), N = Math.round(L / 6), cc = tone(c, lit + .1), at1 = t => [lerp(p1[0], p2[0], t), lerp(p1[1], p2[1], t) + Math.sin(t * Math.PI) * 1.6], T = [], B = [];
  for (let i = 0; i <= N; i++) { const q = at1(i / N); T.push([q[0] - drop[0] * w * .28, q[1] - w * .4 + Math.sin(i) * .3]); B.push([q[0] + drop[0] * w * .9, q[1] + drop[1] * w * .72]); }
  let d = open([[p1[0] - 2, p1[1] + 1], ...T, [p2[0] + 2, p2[1] + 1]]), low = `L${n2(B[N][0])} ${n2(B[N][1])}`; for (let i = N; i > 0; i--) { const a = B[i], b = B[i - 1]; low += `Q${n2((a[0] + b[0]) / 2 + drop[0] * 3)} ${n2((a[1] + b[1]) / 2 + drop[1] * 4.6)} ${n2(b[0])} ${n2(b[1])}`; } d += low + 'z';
  let s = `<g transform="translate(-.6 2.4)">${flat(d, '#4a2408', .4)}</g>` + fill(d, lg(0, (p1[1] + p2[1]) / 2 - w * .5, 0, (p1[1] + p2[1]) / 2 + w * .9, [[0, tone(cc, .5)], [.4, tone(cc, .12)], [1, tone(cc, -.36)]]), `stroke="${tone(c, -.62)}" stroke-width=".6"`);
  let a = '', b = ''; for (let i = 0; i < L * 1.5; i++) { const t = g(), q = at1(t), o = `M${n2(q[0] - drop[0] * w * .2 * g())} ${n2(q[1] - w * .3 * g())}l${n2(drop[0] * w * .7)} ${n2(drop[1] * w * .62)}`; if (g() < .5) a += o; else b += o; }
  let x = ''; for (let i = 0; i < N; i++) { const q = at1((i + .5) / N), dx = L / N * .4; x += `M${n2(q[0] - dx + drop[0] * 1)} ${n2(q[1] + 1)}l${n2(dx * 2 + drop[0] * 3)} ${n2(w * .42)}M${n2(q[0] + dx + drop[0] * 1)} ${n2(q[1] + 1)}l${n2(-dx * 2 + drop[0] * 3)} ${n2(w * .42)}`; }
  return { s: s + inside(sil(d), pen(a, tone(cc, .6), .8, .7) + pen(b, tone(cc, -.4), .8, .5) + pen(x, '#9a5f2c', 1.05, .8)), m: sil(d) };
}
/** Торец соломы над фронтоном: толстая полоса вдоль линии pts, толщина t вниз. */
export function verge(pts, t = 10, { lit = -.3, c = STRAW, seed = 'vg' } = {}) {
  const g = rnd(seed), up = pts, dn = pts.map(([x, y], i) => [x + (i === 0 ? -1 : i === pts.length - 1 ? 1 : 0), y + t]), d = M(...up, ...dn.slice().reverse()) + 'z', cc = tone(c, lit); let v = '', v2 = '', s = fill(d, lg(0, Math.min(...pts.map(p => p[1])), 0, Math.max(...dn.map(p => p[1])), [[0, tone(cc, .1)], [1, tone(cc, -.36)]]), `stroke="${tone(c, -.7)}" stroke-width=".5" stroke-linejoin="round"`);
  for (let i = 0; i < pts.length - 1; i++) { const [p, q] = [pts[i], pts[i + 1]], L = Math.hypot(q[0] - p[0], q[1] - p[1]); for (let k = 0; k < L * 1.7; k++) { const u = g(), h = g(); const o = `M${n2(lerp(p[0], q[0], u))} ${n2(lerp(p[1], q[1], u) + t * h)}l${n2((g() - .5) * 1.4)} ${n2(1.4 + g() * 2)}`; if (g() < .5) v += o; else v2 += o; } }
  return { s: s + inside(sil(d), pen(v, tone(cc, .42), .8, .8) + pen(v2, tone(cc, -.6), .8, .7)), m: sil(d) };
}

// ------------------------------------------------------------ черепица и полосатый навес
/** Скат из рядов черепицы. r1,r2 верх (могут совпадать), e1,e2 низ. */
export function tiles({ r1, r2, e1, e2, rows = 8, c = '#d8573a', lit = 0, tw = 8, thick = 3.4, seed = 'ti' }) {
  const g = rnd(seed), pt = (s, t) => [lerp(lerp(r1[0], r2[0], s), lerp(e1[0], e2[0], s), t), lerp(lerp(r1[1], r2[1], s), lerp(e1[1], e2[1], s), t)], D = poly([r1, r2, e2, e1]), W = Math.hypot(e2[0] - e1[0], e2[1] - e1[1]), sl = (e2[1] - e1[1]) / (e2[0] - e1[0]);
  let s = flat(poly([e1, e2, [e2[0], e2[1] + thick], [e1[0], e1[1] + thick]]), tone(c, -.6 + lit)), b = flat(D, tone(c, -.5 + lit)); const m = sil(D) + sil(poly([e1, e2, [e2[0], e2[1] + thick], [e1[0], e1[1] + thick]]));
  for (let j = rows - 1; j >= 0; j--) { const t0 = j / rows, t1 = (j + 1) / rows, a = pt(0, t0), z = pt(0, t1), dy = [z[0] - a[0], z[1] - a[1]], n = Math.ceil(W / tw) + 2; // ряд рисуется по нижней кромке, ширина плитки постоянная
    for (let i = -1; i < n; i++) { const base = lerp(e1[0], e2[0], .5) + (i - n / 2 + (j % 2) * .5) * tw, p = pt(.5, t1), x0 = p[0] + base - lerp(e1[0], e2[0], .5), y0 = p[1] + (x0 - p[0]) * sl, h = (pt(.5, t1)[1] - pt(.5, t0)[1]) * 1.5, ox = (pt(.5, t1)[0] - pt(.5, t0)[0]) * 1.5, cc = vary(tone(c, lit + (1 - t1) * .1), g, .035, 7);
      const d = `M${n2(x0 - ox)} ${n2(y0 - h)}L${n2(x0)} ${n2(y0)}Q${n2(x0 + tw * .06)} ${n2(y0 + tw * sl * .1 + 2.6)} ${n2(x0 + tw / 2)} ${n2(y0 + tw * sl / 2 + 2.8)}Q${n2(x0 + tw * .94)} ${n2(y0 + tw * sl * .9 + 2.6)} ${n2(x0 + tw)} ${n2(y0 + tw * sl)}L${n2(x0 + tw - ox)} ${n2(y0 + tw * sl - h)}z`;
      b += fill(d, lg(x0, y0 - h * .6, x0 + tw * .4, y0 + 3, [[0, tone(cc, -.34)], [.5, cc], [1, tone(cc, .32)]]), `stroke="${tone(c, -.66 + lit * .3)}" stroke-width=".5"`); } }
  return { s: s + inside(sil(D), b), m };
}
/** Полосатый скат из ткани с фестонами по краю. */
export function awning({ r1, r2, e1, e2, n = 9, c1 = '#f08a2c', c2 = '#fff4dc', lit = 0, fall = 9 }) {
  const mid = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)]; let s = '', m = '';
  for (let i = 0; i < n; i++) { const a = mid(r1, r2, i / n), b = mid(r1, r2, (i + 1) / n), q = mid(e1, e2, (i + 1) / n), p = mid(e1, e2, i / n), c = tone(i % 2 ? c2 : c1, lit), d = poly([a, b, q, p]), sag = `M${p.map(n2).join(' ')}L${q.map(n2).join(' ')}V${n2(q[1] + fall * .55)}Q${n2(q[0])} ${n2(q[1] + fall)} ${n2((p[0] + q[0]) / 2)} ${n2((p[1] + q[1]) / 2 + fall * 1.05)}T${n2(p[0])} ${n2(p[1] + fall * .55)}z`;
    m += sil(d) + sil(sag); s += fill(d, lg((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, [[0, tone(c, .26)], [.55, c], [1, tone(c, -.14)]]), `stroke="${tone(c1, -.5)}" stroke-width=".45"`) + fill(sag, lg(0, (p[1] + q[1]) / 2, 0, (p[1] + q[1]) / 2 + fall, [[0, tone(c, -.34)], [.3, tone(c, -.04)], [1, tone(c, .1)]]), `stroke="${tone(c1, -.6)}" stroke-width=".55"`); }
  return { s, m };
}

// ------------------------------------------------------------ коробки, столбы, бочки
/** Ящик из досок: угол (a,b), размеры da, db, высота h, на высоте z. */
export function crate(a, b, da, db, h, { z = 0, c = '#c9935a', slat = 3, open: op = true, fillWith } = {}) {
  let s = onL(planks(da, h, { c, w: h / slat, hor: true, lit: .06, seed: 'cr' + a }), b, a - da) + onR(planks(db, h, { c, w: h / slat, hor: true, lit: -.28, seed: 'cs' + a }), a, b);
  const top = poly([P(a, b, h), P(a - da, b, h), P(a - da, b - db, h), P(a, b - db, h)]); s += flat(top, op ? tone(c, -.62) : tone(c, .24)) + `<path d="${top}" fill="none" stroke="${tone(c, .2)}" stroke-width="1.6" stroke-linejoin="round"/>`;
  s += onL(`<path d="${rect(.7, -h + .5, da - 1.4, h - 1)}" fill="none" stroke="${tone(c, -.1)}" stroke-width="1.8"/><path d="${rect(0, -h, da, h)}" fill="none" ${edge(c, .6)}/>`, b, a - da) + onR(`<path d="${rect(.7, -h + .5, db - 1.4, h - 1)}" fill="none" stroke="${tone(c, -.42)}" stroke-width="1.8"/><path d="${rect(0, -h, db, h)}" fill="none" ${edge(c, .6)}/>`, a, b);
  return `<g transform="translate(0 ${-z})">${s}${fillWith || ''}</g>`;
}
/** Столб квадратного сечения. */
export function post(a, b, w, h, { c = '#a8703c', z = 0 } = {}) {
  const p = (x, y, k) => P(a + x, b + y, z + k); let s = fill(poly([p(0, 0, 0), p(-w, 0, 0), p(-w, 0, h), p(0, 0, h)]), [tone(c, .16), ''], edge(c, .5)) + fill(poly([p(0, 0, 0), p(0, -w, 0), p(0, -w, h), p(0, 0, h)]), [tone(c, -.36), ''], edge(c, .5)) + fill(poly([p(0, 0, h), p(-w, 0, h), p(-w, -w, h), p(0, -w, h)]), [tone(c, .4), ''], edge(c, .4));
  return s;
}
/** Плита основания: дощатый или каменный пол толщиной h. */
export function slab(A, B, h, { c = '#c9935a', kind = 'wood', seed = 'sl' } = {}) {
  let s = kind === 'wood' ? onTop(`<g transform="translate(${-A} ${-B})"><g transform="translate(0 ${B})">${planks(A, B, { c, w: 9, hor: true, lit: .12, seed })}</g></g>`, h) : onTop(`<g transform="translate(${-A} 0)">${stones(A, B, { c, size: 15, lit: .16, seed })}</g>`, h);
  s += (kind === 'wood' ? onL(planks(A, h, { c, w: 30, hor: true, lit: -.02, seed }), 0, -A) + onR(planks(B, h, { c, w: 30, hor: true, lit: -.36, seed })) : onL(stones(A, h, { c, size: 11, lit: -.04, seed }), 0, -A) + onR(stones(B, h, { c, size: 11, lit: -.34, seed: seed + 'r' })));
  return s + `<path d="${poly([P(0, 0, h), P(-A, 0, h), P(-A, -B, h), P(0, -B, h)])}" fill="none" ${edge(c, .7)}/><path d="${poly([P(0, 0, 0), P(-A, 0, 0), P(-A, 0, h), P(0, 0, h)])}" fill="none" ${edge(c, .7)}/><path d="${poly([P(0, 0, 0), P(0, -B, 0), P(0, -B, h), P(0, 0, h)])}" fill="none" ${edge(c, .7)}/>`;
}
/** Бочка с обручами, низ в (0,0). top: чем наполнена (цвет) или null для крышки. */
export function barrel(r, h, { c = '#b87a42', top = null, lit = 0 } = {}) {
  const ry = r * .5, d = `M${-r * .84} ${-ry * .2}Q${n2(-r * 1.2)} ${n2(-h * .5)} ${n2(-r * .84)} ${-h}L${n2(r * .84)} ${-h}Q${n2(r * 1.2)} ${n2(-h * .5)} ${n2(r * .84)} ${n2(-ry * .2)}Q${n2(r * .5)} ${n2(ry * .62)} 0 ${n2(ry * .66)}T${n2(-r * .84)} ${n2(-ry * .2)}z`, p = new Pile('#2c1808'), cc = tone(c, lit);
  p.add(obj(fill(d, lg(-r, 0, r, 0, [[0, tone(cc, -.02)], [.26, tone(cc, .36)], [.56, cc], [1, tone(cc, -.58)]]), edge(c, .5)), sil(d)), 0);
  let v = ''; for (const u of [-.68, -.42, -.14, .16, .44, .7]) v += `M${n2(u * r * .84)} ${n2(-h)}Q${n2(u * r * 1.2)} ${n2(-h * .5)} ${n2(u * r * .84)} ${n2(ry * .6)}`; p.over(inside(sil(d), pen(v, tone(cc, -.55), .7, .8)));
  for (const t of [.12, .34, .7, .9]) { const w = r * (.84 + .19 * Math.sin(Math.PI * t)) * 1.02, y = -h * t, q = `M${n2(-w)} ${n2(y - 1.2)}Q0 ${n2(y + ry * .86)} ${n2(w)} ${n2(y - 1.2)}`; p.over(inside(sil(d) , pen(q, '#3c3c42', 2.7) + pen(q, '#8f949e', 1.7) + pen(`M${n2(-w * .7)} ${n2(y + ry * .22)}Q${n2(-w * .3)} ${n2(y + ry * .5)} 0 ${n2(y + ry * .42)}`, '#dfe4ec', .7, .8))); }
  const e = ell(0, -h, r * .84, ry * .8), e2 = ell(0, -h + .4, r * .7, ry * .64);
  p.add(obj(fill(e, [tone(cc, .3), ''], edge(c, .6)) + (top ? fill(e2, lg(-r, -h - ry, r * .6, -h + ry, [[0, tone(top, .5)], [.5, top], [1, tone(top, -.3)]]), edge(top, .5)) : fill(e2, [tone(cc, .06), ''], `stroke="${tone(cc, -.5)}" stroke-width=".5"`) + pen(M([-r * .3, -h - ry * .5], [-r * .3, -h + ry * .56]) + M([r * .22, -h - ry * .56], [r * .22, -h + ry * .56]), tone(cc, -.5), .6, .7)), sil(e)), 0);
  return p.obj();
}
/** Мешок, низ в (0,0). */
export function sack(w, h, { c = '#ead9b2', mark, tie = '#b5763a', opened = null } = {}) {
  const d = smooth([[-w * .5, -h * .06], [-w * .56, -h * .4], [-w * .42, -h * .74], [-w * .2, -h * .84], [w * .2, -h * .84], [w * .42, -h * .74], [w * .56, -h * .4], [w * .5, -h * .06], [w * .2, h * .05], [-w * .2, h * .05]]), p = new Pile('#3a2208');
  const ear = smooth([[-w * .14, -h * .82], [-w * .32, -h * 1.02], [-w * .12, -h * .98], [0, -h * 1.05], [w * .14, -h * .98], [w * .32, -h * 1.02], [w * .14, -h * .82]]);
  if (!opened) p.add(obj(fill(ear, lg(-w * .3, -h, w * .3, -h * .8, [[0, tone(c, .4)], [1, tone(c, -.3)]]), edge(c, .5)), sil(ear)), 0);
  p.add(obj(orb(d, c, [0, -h * .4, w * .56, h * .46], { hi: .5, lo: .42 }), sil(d)), 0);
  p.over(inside(sil(d), pen(`M${n2(-w * .12)} ${n2(-h * .8)}Q${n2(-w * .3)} ${n2(-h * .6)} ${n2(-w * .34)} ${n2(-h * .4)}M${n2(w * .12)} ${n2(-h * .8)}Q${n2(w * .26)} ${n2(-h * .62)} ${n2(w * .3)} ${n2(-h * .46)}M0 ${n2(-h * .8)}V${n2(-h * .62)}`, tone(c, -.5), Math.max(.5, w * .035), .5)));
  if (opened) { const e = ell(0, -h * .82, w * .3, h * .1); p.add(obj(fill(e, [opened, ''], edge(c, .6)), sil(e)), .2); } else p.over(pen(`M${n2(-w * .19)} ${n2(-h * .82)}Q0 ${n2(-h * .77)} ${n2(w * .19)} ${n2(-h * .82)}`, tone(tie, -.6), Math.max(1.4, w * .12)) + pen(`M${n2(-w * .18)} ${n2(-h * .825)}Q0 ${n2(-h * .775)} ${n2(w * .18)} ${n2(-h * .825)}`, tie, Math.max(.8, w * .075)));
  if (mark) p.over(mark);
  return p.obj();
}
export { edge, STRAW };
