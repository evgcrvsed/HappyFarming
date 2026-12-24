// Временные картинки: горизонт (лист 5). Небо, полоса леса, озеро между холмами, внизу луг в ровный цвет травы.
import { smooth, ell, rnd } from './lib.mjs';
import { Pile, obj, sil, at, inside, vol, tone, vary, blade, fill, flat, pen, lg, rg, M, open, n2, pol, lerp, clamp, uid } from './things-kit.mjs';
import { clump, leafy } from './things-trees.mjs';
import { GRASS } from './things-ground.mjs';

const W = 1536, H = 1024, Z = 190; // Z: у краёв полосы шириной Z одинаковые, поэтому картинка повторяется вбок (нарезка накладывает их друг на друга)
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const calm = x => ss(Z, Z + 200, x) * (1 - ss(W - Z - 200, W - Z, x)); // 0 у краёв, 1 в середине
const line = (f, step = 16) => { const p = []; for (let x = -step * 2; x <= W + step * 2; x += step) p.push([x, f(x)]); return p; };
const under = (f, y1 = H) => open(line(f)) + `L${W + 40} ${y1}L-40 ${y1}z`;

/** Дальняя ёлочка из ярусов. */
function pine(x, y, h, c, lit = 0) {
  const w = h * .3; let d = '';
  for (let i = 0; i < 4; i++) { const y0 = y - h * (.12 + i * .2), a = w * (1 - i * .2); d += `M${n2(x - a)} ${n2(y0)}Q${n2(x - a * .4)} ${n2(y0 - h * .1)} ${n2(x)} ${n2(y0 - h * .36)}Q${n2(x + a * .4)} ${n2(y0 - h * .1)} ${n2(x + a)} ${n2(y0)}Q${n2(x)} ${n2(y0 + h * .07)} ${n2(x - a)} ${n2(y0)}z`; }
  return `<rect x="${n2(x - h * .025)}" y="${n2(y - h * .16)}" width="${n2(h * .05)}" height="${n2(h * .17)}" fill="${tone(c, -.4)}"/>` + fill(d, lg(x - w, 0, x + w, 0, [[0, tone(c, .28 + lit)], [.5, tone(c, lit)], [1, tone(c, -.22 + lit)]]));
}
/** Круглый куст или дерево вдали: мягкие шары листвы без обводки. */
function puff(x, y, w, h, c, seed, trunk = 0) {
  const g = rnd('puff' + seed), L = [[-.3, .34, .3], [.3, .32, .3], [0, .3, .34], [-.2, .62, .3], [.2, .62, .3], [0, .74, .28]]; let s = '', m = '';
  if (trunk) s += pen(`M${n2(x)} ${n2(y)}V${n2(y - trunk - h * .2)}`, '#8a6a4a', w * .1);
  const y0 = y - trunk;
  for (const [u, v, r] of L) { const X = x + (u + (g() - .5) * .08) * w, Y = y0 - v * h, R = r * w * (.92 + g() * .16), d = ell(X, Y, R, R * h / w * .98); m += sil(d); s += fill(d, rg(X - R * .3, Y - R * .4, R * 1.5, [[0, tone(c, .38 + v * .1)], [.55, tone(c, v * .16 - .06)], [1, tone(c, -.34)]])); }
  let t = ''; for (let i = 0; i < w * .9; i++) { const [u, v, r] = L[Math.floor(g() * 6)], q = pol(g() * 360, r * w * Math.sqrt(g()) * .9); t += `<ellipse cx="${n2(x + u * w + q[0])}" cy="${n2(y0 - v * h + q[1] * h / w)}" rx="${n2(1.4 + g() * 1.6)}" ry="${n2(1 + g())}" fill="${tone(c, q[1] < 0 ? .34 + g() * .2 : -.3)}" opacity=".5"/>`; }
  return s + inside(m, t);
}
export const LAKE = smooth([[548, 428], [600, 412], [690, 404], [780, 407], [880, 402], [964, 411], [1010, 426], [988, 446], [910, 457], [800, 466], [690, 462], [590, 452]]);
/** bare - без неба: по нему видно, где земля (нужно для вечера). */
export function horizonSvg(bare = false) {
  const g = rnd('horizon'), HZ = 352; // линия леса
  let s = bare ? '' : fill(`M0 0h${W}v${H}h${-W}z`, lg(0, 0, 0, HZ, [[0, '#86cbf0'], [.45, '#a9dcf5'], [.85, '#d7f0fa'], [1, '#e9f7fb']]));
  // дальние голубые холмы
  s += fill(under(x => 326 - calm(x) * (18 * Math.sin(x / 150) + 12 * Math.sin(x / 61 + 1)), 420), lg(0, 296, 0, 372, [[0, '#b7dbe6'], [1, '#cfe9ec']]));
  // полоса леса: у краёв одинаковые ёлки, в середине разные
  for (const [y, c, h0, dh, n] of [[362, '#8fbcc4', 24, 14, 15], [372, '#73a9aa', 26, 16, 14]]) {
    const edge = [...Array(n)].map((_, i) => [(i + g() * .7) * Z / n, h0 + g() * dh]), mid = []; for (let x = Z; x < W - Z; x += Z / n) mid.push([x + g() * 8, h0 + g() * dh]);
    const all = [...edge, ...edge.map(([x, h]) => [x + W - Z, h]), ...edge.slice(0, 2).map(([x, h]) => [x + Z, h]), ...edge.slice(-2).map(([x, h]) => [x - Z, h]), ...edge.slice(0, 2).map(([x, h]) => [x + W, h]), ...edge.slice(-2).map(([x, h]) => [x + W - Z * 2, h]), ...mid];
    s += fill(`M-10 ${y - 14}h${W + 20}v60h${-W - 20}z`, [c, '']) + all.map(([x, h]) => pine(x, y, h, c)).join('');
  }
  // луг за озером и холмы
  const far = x => 372 - calm(x) * (22 * Math.exp(-(((x - 420) / 190) ** 2)) + 26 * Math.exp(-(((x - 1130) / 210) ** 2)) - 6 * Math.exp(-(((x - 770) / 200) ** 2)));
  s += fill(under(far, 700), lg(0, 344, 0, 470, [[0, '#b9d96c'], [.5, '#9cc548'], [1, '#86ae34']])) + pen(open(line(far)), '#d3ea8c', 2, .5);
  for (const [x, w, h, c, t] of [[352, 34, 28, '#86b552', 8], [392, 46, 36, '#79ab49', 0], [462, 40, 32, '#8aba55', 9], [1068, 38, 30, '#82b24f', 8], [1112, 50, 40, '#79ab49', 0], [1186, 42, 34, '#8aba55', 9], [1236, 30, 22, '#82b24f', 0], [300, 28, 20, '#8aba55', 0]]) s += puff(x, far(x) + 7, w, h, c, x, t);
  for (const [x, h] of [[424, 58], [444, 44], [1150, 62], [1020, 40]]) s += pine(x, far(x) + 6, h, '#5f9a5c');
  // озеро
  const lake = LAKE;
  s += flat(smooth([[532, 429], [596, 407], [690, 398], [780, 401], [882, 396], [972, 405], [1028, 427], [1000, 452], [912, 464], [800, 473], [686, 469], [580, 458]]), '#d9d49a', .9) + fill(lake, lg(0, 400, 0, 468, [[0, '#b7e4f4'], [.35, '#86cdec'], [1, '#4fa9da']]), 'stroke="#3f95c4" stroke-width="1.6"');
  let w = ''; for (const [x, y, l] of [[620, 428, 60], [700, 418, 40], [760, 440, 90], [860, 424, 70], [900, 446, 60], [680, 450, 70], [800, 414, 50], [950, 432, 34], [590, 440, 30]]) w += `M${x} ${y}q${l * .25} -2.4 ${l * .5} 0t${l * .5} 0`;
  s += inside(sil(lake), fill('M500 396h560v26h-560z', lg(0, 398, 0, 424, [[0, '#8fb964', .75], [1, '#8fb964', 0]])) + pen(w, '#ffffff', 2.2, .75) + pen(w, '#2f86b8', 1.2, .3).replace('<path', '<path transform="translate(0 3)"'));
  // ближние холмы перед озером
  const near = x => 446 - calm(x) * (34 * Math.exp(-(((x - 440) / 130) ** 2)) + 30 * Math.exp(-(((x - 1120) / 140) ** 2)) - 30 * Math.exp(-(((x - 780) / 260) ** 2)));
  s += fill(under(near), lg(0, 408, 0, 720, [[0, '#bcdb5a'], [.14, '#a6cb42'], [.5, '#97bb31'], [1, GRASS]])) + pen(open(line(near)), '#d6ec84', 2.4, .55);
  // мягкие блики и тени лугов: широкие пологие полосы, книзу пропадают
  const id = uid('q'); s += `<defs><filter id="${id}" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="16"/></filter></defs><g filter="url(#${id})">` + flat(ell(440, 452, 200, 16), '#c3e066', .8) + flat(ell(1130, 452, 210, 15), '#c3e066', .75) + flat(ell(780, 512, 300, 13), '#84aa2c', .4) + flat(ell(520, 560, 220, 10), '#a9cd44', .5) + flat(ell(1040, 566, 240, 10), '#a9cd44', .45) + '</g>';
  // кусты на ближних холмах
  for (const [x, y, r, c, sd] of [[316, 438, 20, '#7bb23e', 1], [356, 428, 30, '#6aa234', 2], [402, 424, 24, '#76ad3a', 7], [520, 446, 24, '#76ad3a', 3], [560, 456, 16, '#82b844', 8], [1034, 452, 24, '#76ad3a', 4], [1084, 432, 19, '#82b844', 9], [1190, 430, 30, '#6aa234', 5], [1234, 440, 22, '#7bb23e', 6]]) {
    const p = new Pile('#24400e'), L = leafy({ prof: 'oval', line: .5 })(c, .42); [[-.8, -.3, .62], [.8, -.32, .62], [0, -.62, .74], [-.3, -.14, .6], [.35, -.14, .6]].forEach(([u, v, k], i) => p.add(clump(x + u * r, y + v * r, r * k, { c, leaf: L, len: r * .34, n: .9, seed: 'hz' + sd + i, lit: .06 - v * .1 - u * .06 }), i ? .3 : 0, 0, 3)); s += p.obj().s;
  }
  // камыш у воды и редкие травинки с цветами: чем ниже, тем меньше
  let gr = ''; for (const x0 of [566, 582, 1000, 1014]) for (let i = 0; i < 6; i++) { const x = x0 + (g() - .5) * 12; gr += `M${n2(x)} 452q${n2((g() - .5) * 6)} -10 ${n2((g() - .5) * 10)} ${n2(-18 - g() * 10)}`; } s += pen(gr, '#6f9f36', 2);
  let a = '', b = ''; for (let i = 0; i < 420; i++) { const y = 452 + (g() ** 1.7) * 230, x = g() * W, k = 1 - (y - 452) / 260, e = x < Z || x > W - Z; if (e || g() > k + .15 || (x > 540 && x < 1020 && y < 488)) continue; const h = 4 + g() * 5; const d = `M${n2(x - 3)} ${n2(y)}q1 ${n2(-h * .5)} -1 ${n2(-h)}M${n2(x)} ${n2(y)}q0 ${n2(-h * .6)} 1 ${n2(-h * 1.2)}M${n2(x + 3)} ${n2(y)}q0 ${n2(-h * .5)} 3 ${n2(-h * .9)}`; if (g() < .5) a += d; else b += d; }
  s += pen(a, '#7fa524', 1.4, .5) + pen(b, '#bcd95e', 1.4, .55);
  for (let i = 0; i < 90; i++) { const x = Z + 20 + g() * (W - Z * 2 - 40), y = 470 + (g() ** 1.6) * 120, r = 1.5 + g() * 1.1; if (y < near(x) + 10 || (x > 530 && x < 1030 && y < 486)) continue; s += `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}" fill="${['#ffffff', '#ffe04a', '#ffffff', '#f7b9c6'][i % 4]}" opacity=".85"/>`; }
  // низ ровный
  s += fill(`M0 560h${W}v${H - 560}h${-W}z`, lg(0, 560, 0, 800, [[0, GRASS, 0], [1, GRASS, 1]]));
  return s;
}
