// Временные картинки: трава, пашня, дорожка. Точки считаются напрямую, поэтому края сходятся без шва.
import { sharp, rnd, rgb } from './lib.mjs';
import { tone, lerp, clamp, n2 } from './things-kit.mjs';

export const GRASS = '#8fb22a';
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------ бесшовный шум
/** Плавный шум с периодом n клеток на единицу. */
export function noise(n, seed) {
  const r = rnd('n' + seed), g = Float32Array.from({ length: n * n }, r), at = (x, y) => g[((y % n + n) % n) * n + (x % n + n) % n];
  return (u, v) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b); return lerp(lerp(at(i, j), at(i + 1, j), s), lerp(at(i, j + 1), at(i + 1, j + 1), s), t); };
}
const fbm = (n, oct, seed) => { const L = [...Array(oct)].map((_, i) => noise(n * 2 ** i, seed + i)); let s = 0; L.forEach((_, i) => s += .5 ** i); return (u, v) => L.reduce((a, f, i) => a + f(u, v) * .5 ** i, 0) / s; };
/** Комочки: расстояние до ближайшей и второй точки, номер ближайшей. */
export function cells(n, seed, jitter = .85) {
  const r = rnd('c' + seed), P = [...Array(n * n)].map(() => [.5 + (r() - .5) * jitter, .5 + (r() - .5) * jitter, r()]);
  return (u, v) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9, id = 0, dx = 0, dy = 0;
    for (let q = -2; q <= 2; q++) for (let w = -2; w <= 2; w++) { const k = ((j + q) % n + n) % n * n + ((i + w) % n + n) % n, p = P[k], ex = i + w + p[0] - x, ey = j + q + p[1] - y, d = Math.hypot(ex, ey); if (d < a) { b = a; a = d; id = p[2]; dx = ex; dy = ey; } else if (d < b) b = d; }
    return [a, b, id, dx, dy];
  };
}
const ramp = stops => v => { v = clamp(v); let i = 0; while (i < stops.length - 2 && v > stops[i + 1][0]) i++; const [a, c] = stops[i], [b, d] = stops[i + 1], t = clamp((v - a) / (b - a)); return c.map((q, k) => lerp(q, d[k], t)); };
const R = (...s) => ramp(s.map(([t, c]) => [t, rgb(c)]));

/** Высоты пашни: мягкие борозды и рыхлые комья. flat 0..1 примять. */
function soilHeight(flat = 0) {
  const w = fbm(3, 2, 'wob'), A = cells(8, 'clodA'), B = cells(16, 'clodB'), C = cells(32, 'clodC'), f = fbm(20, 3, 'fine');
  return (u, v) => {
    const wob = (w(u, v) - .5) * .045, ridge = .5 + .5 * Math.sin((v + wob) * Math.PI * 2 * 6);
    const uu = u + (w(v, u) - .5) * .03, a = A(uu, v), b = B(uu, v), c = C(uu, v);
    const lump = (q, k) => Math.max(0, 1 - (q[0] / k) ** 2) * (.45 + .55 * q[2]);
    return ridge ** .8 * .46 * (1 - flat * .78) + lump(a, .72) * .36 * (1 - flat * .5) + lump(b, .7) * .27 * (1 - flat * .35) + lump(c, .68) * .1 + f(u, v) * .16;
  };
}
/**
 * Квадрат земли S x S точек: dry, wet, used, path. Возвращает RGB.
 * per - период рисунка в точках. Нарезка отрезает у квадрата края по 4% и смешивает края на 16%, поэтому рисунок повторяется
 * ровно через .774 стороны: тогда при смешивании одинаковое ложится на одинаковое и в игре нет ни шва, ни размытой полосы.
 */
export const PERIOD = 387 / 460 * .92;
/** Краски земли: старые насыщенные и новые мягкие (для нового списка листов). */
export const EARTH = {
  old: { wet: [[0, '#1c1008'], [.3, '#2c1a0e'], [.55, '#3c2414'], [.8, '#51331e'], [1, '#69472e']], used: [[0, '#4c321a'], [.3, '#694829'], [.55, '#7d5a36'], [.8, '#916d45'], [1, '#a98556']], dry: [[0, '#2c180a'], [.28, '#432813'], [.52, '#5a391b'], [.78, '#754d27'], [1, '#946636']], grass: [[92, 122, 28], [156, 188, 52]] },
  soft: { wet: [[0, '#33211a'], [.3, '#452e23'], [.55, '#573b2d'], [.8, '#6c4c3b'], [1, '#866351']], used: [[0, '#6b4d38'], [.3, '#86664b'], [.55, '#997859'], [.8, '#ad8d6c'], [1, '#c3a585']], dry: [[0, '#4a3022'], [.28, '#634330'], [.52, '#7a553c'], [.78, '#956c4f'], [1, '#b38a69']], grass: [[124, 134, 78], [186, 197, 138]] },
};
export async function ground(kind, S = 400, per = PERIOD * S, paint = EARTH.old) {
  const out = Buffer.alloc(S * S * 3);
  if (kind === 'path') return stones(out, S, per, paint.grass);
  const flat = kind === 'used' ? 1 : 0, H = soilHeight(flat), h = new Float32Array((S + 4) * (S + 4)), at = (x, y) => h[(y + 2) * (S + 4) + x + 2];
  for (let y = -2; y < S + 2; y++) for (let x = -2; x < S + 2; x++) h[(y + 2) * (S + 4) + x + 2] = H(x / per, y / per);
  const col = R(...paint[kind]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = at(x + 2, y) - at(x - 2, y), dy = at(x, y + 2) - at(x, y - 2), v = at(x, y);
    const l = .5 + (dx * .62 + dy * .95) * -1.7 * (per / 310) + (v - .58) * .36;
    let [r, g, b] = col(l);
    if (kind === 'wet') { const gl = smoothstep(.8, 1.06, l) * .5; r = lerp(r, 164, gl); g = lerp(g, 172, gl); b = lerp(b, 186, gl); }
    const i = (y * S + x) * 3; out[i] = clamp(r, 0, 255); out[i + 1] = clamp(g, 0, 255); out[i + 2] = clamp(b, 0, 255);
  }
  if (kind !== 'used') return out;
  // после сбора: сухие пеньки стеблей и соломинки
  const g = rnd('stub'), put = (x, y, d) => { let t = ''; for (const ox of [-per, 0, per]) for (const oy of [-per, 0, per]) if (x + ox > -40 && x + ox < S + 40 && y + oy > -40 && y + oy < S + 40) t += `<g transform="translate(${n2(x + ox)} ${n2(y + oy)})">${d}</g>`; return t; };
  let s = '';
  for (let i = 0; i < 30; i++) { const a = g() * 180, L = 8 + g() * 12, c = ['#d8b468', '#c69c52', '#e6c987'][i % 3], X = Math.cos(a * Math.PI / 180) * L, Y = Math.sin(a * Math.PI / 180) * L, q = (g() - .5) * 8; s += put(g() * per, g() * per, `<path d="M0 2.4Q${n2(X / 2 + q)} ${n2(Y / 2 + 2.4)} ${n2(X)} ${n2(Y + 2.4)}" stroke="#2c1a0a" stroke-width="3" fill="none" opacity=".4" stroke-linecap="round"/><path d="M0 0Q${n2(X / 2 + q)} ${n2(Y / 2)} ${n2(X)} ${n2(Y)}" stroke="${c}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`); }
  for (let i = 0; i < 7; i++) s += put((i * .618 % 1) * per, (i + .5) / 7 * per, `<ellipse cx="2" cy="4" rx="9" ry="6" fill="#2c1a0a" opacity=".45"/><path d="M-5 3l1 -11l3 3l2 -5l2 4l3 -2l0 11z" fill="#a98a48" stroke="#5a4320" stroke-width="1.4" stroke-linejoin="round"/><path d="M-2.6 1l.6 -7M1.6 1l0 -7" stroke="#dcc07c" stroke-width="1.2" fill="none"/>`);
  const { data } = await sharp(out, { raw: { width: S, height: S, channels: 3 } }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">${s}</svg>`) }]).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return data;
}
/** Дорожка: скруглённые плоские камни, в швах короткая трава. */
function stones(out, S, per, [g0, g1] = EARTH.old.grass) {
  const C = cells(3, 'path23', .5), f = fbm(9, 4, 'stone'), fine = noise(78, 'grs'), fine2 = noise(43, 'grs2');
  const tint = ['#d6c299', '#c7b288', '#dfcea8', '#c2b08c', '#d1ba8d', '#d9c59c'].map(rgb), hh = new Float32Array((S + 4) * (S + 4)), id = new Float32Array(S * S);
  const D = (x, y) => { const u = x / per, v = y / per, q = C(u + (f(u, v) - .5) * .045, v + (f(v, u) - .5) * .045); return [q[1] - q[0], q[2]]; };
  for (let y = -2; y < S + 2; y++) for (let x = -2; x < S + 2; x++) { const [d, i] = D(x, y); hh[(y + 2) * (S + 4) + x + 2] = d; if (x >= 0 && y >= 0 && x < S && y < S) id[y * S + x] = i; }
  const at = (x, y) => hh[(y + 2) * (S + 4) + x + 2], dome = d => smoothstep(.1, .5, d);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const d = at(x, y), i = (y * S + x) * 3, u = x / per, v = y / per, g = fine(u, v) * .55 + fine2(u, v) * .45;
    const grassy = [0, 1, 2].map(j => lerp(g0[j], g1[j], g)).map(c => c * lerp(.7, 1, 1 - smoothstep(.0, .13, d)));
    const li = clamp(-((dome(at(x + 2, y)) - dome(at(x - 2, y))) * .62 + (dome(at(x, y + 2)) - dome(at(x, y - 2))) * .95) * 1.5 * (per / 310), -.3, .24);
    const base = tint[Math.floor(id[y * S + x] * 5.99)], sh = 1 + li + (f(u, v) - .5) * .17 + (g - .5) * .05 - (1 - smoothstep(.12, .2, d)) * .3, k = smoothstep(.1, .15, d);
    for (let j = 0; j < 3; j++) out[i + j] = lerp(grassy[j], clamp(base[j] * sh, 0, 255), k);
  }
  return out;
}

/** Размытие с переносом через край: три прохода по строкам и столбцам. */
function wrapBlur(a, S, r) {
  let s = a;
  for (let pass = 0; pass < 3; pass++) for (const vert of [0, 1]) {
    const o = new Float32Array(S * S), w = 2 * r + 1, ix = (l, p) => vert ? p * S + l : l * S + p;
    for (let l = 0; l < S; l++) { let sum = 0; for (let k = -r; k <= r; k++) sum += s[ix(l, (k + S) % S)]; for (let p = 0; p < S; p++) { o[ix(l, p)] = sum / w; sum += s[ix(l, (p + r + 1) % S)] - s[ix(l, (p - r + S) % S)]; } }
    s = o;
  }
  return s;
}
/** Трава: короткие мазки-травинки с переносом через край, потом выравнивание, чтобы при повторении не было пятен. */
export async function grass(S = 1024, GRASS = '#8fb22a', soft = .85) {
  const g = rnd('grass'), layers = [[5200, -.2, .34, 17, 3.1], [5600, .02, .4, 15, 2.6], [4600, .2, .42, 13, 2.1], [1500, .34, .4, 10, 1.5]]; let s = '';
  for (const [n, t, a, len, w] of layers) for (let i = 0; i < n; i++) {
    const x = g() * S, y = g() * S, k = .7 + g() * .6, an = -90 + (g() - .5) * 150, L = len * k, ca = Math.cos(an * Math.PI / 180) * L, sa = Math.sin(an * Math.PI / 180) * L, b = (g() - .5) * 7;
    const c = tone(GRASS, clamp(t + (g() - .5) * .16, -.6, .6));
    for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) { const X = x + ox, Y = y + oy; if (X < -30 || Y < -30 || X > S + 30 || Y > S + 30) continue; s += `<path d="M${n2(X - w * .5)} ${n2(Y)}Q${n2(X + ca * .5 + b)} ${n2(Y + sa * .5)} ${n2(X + ca)} ${n2(Y + sa)}Q${n2(X + ca * .5 + b + w)} ${n2(Y + sa * .5)} ${n2(X + w * .5)} ${n2(Y)}z" fill="${c}" opacity="${a}"/>`; }
  }
  const { data } = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}"><rect width="${S}" height="${S}" fill="${GRASS}"/>${s}</svg>`), { unlimited: true }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const base = rgb(GRASS), out = Buffer.alloc(S * S * 3);
  for (let c = 0; c < 3; c++) {
    const a = Float32Array.from({ length: S * S }, (_, i) => data[i * 3 + c]), low = wrapBlur(a, S, 14);
    for (let i = 0; i < S * S; i++) out[i * 3 + c] = clamp(base[c] + (a[i] - low[i]) * soft, 0, 255);
  }
  return out;
}

export const rawPng = (buf, S) => sharp(buf, { raw: { width: S, height: S, channels: 3 } }).png().toBuffer();
