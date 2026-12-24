// Птицы: курица, гусь, лебедь, попугай, павлин, индюк, страус, а ещё ворона и воробей.
// Лицом птица смотрит в левый нижний угол, спиной в левый верхний. Тело рисуется от бедра (0,0) вверх, ноги отдельно.
import { smooth, darken } from './lib.mjs';
import { form, flat, ln, soft, oval, at, spine, tubeOf, tube, hull, rim, tone, F, RAD, LIVE, live } from './living-kit.mjs';
import { gaze, tuftD, fluffy } from './living-beasts.mjs';

const pal = (h, m, s, l, sh = l, hl = '#ffffff') => ({ h, m, s, l, sh, hl });
const SNOW = pal('#ffffff', '#fbf7ee', '#dcd2c2', '#5a4433', '#9a8874'), RED = pal('#ff8a70', '#e23f34', '#ad2420', '#5e1210', '#6a1512', '#ffd0c4'), ORANGE = pal('#ffc968', '#f79a28', '#cf6f12', '#7a3a08', '#8a430a', '#fff0c8'), SLATE = pal('#c8ccd6', '#9a9fad', '#757a8a', '#3a3d4a', '#4a4e5e', '#f2f4f8');
const feather = (pts, step = 6) => tubeOf(spine(pts, step));
const Y = 50 * RAD, SI = Math.sin(Y), CO = Math.cos(Y), T = .33;

/** Клюв: k размер, open открыт, wide широкий гусиный. */
const beak = (x, y, k, c, open, wide) => at((open ? form(wide ? 'M2 1.4C-1 1.8 -4.6 3 -6 4.8C-3.6 6 .4 5.4 2.4 3.4z' : 'M1.6 1C-.6 1.4 -2.6 2.6 -3.4 4C-1.8 4.6 .4 4 1.8 2.8z', c, { v: .5, o: .5 }) + flat(wide ? 'M2 .6L-4.4 2.6L1.6 3z' : 'M1.6 .4L-2.6 1.8L1.4 2.2z', '#a02c22') : '') +
  form(wide ? 'M2.6 -3C-1.2 -3.6 -6.8 -1.4 -8.2 1.2C-7.6 3.2 -3 3.8 2.4 2.8z' : 'M1.8 -2.4C-1.4 -2.6 -4.8 -.6 -5.6 1.4C-3.6 2.5 -.6 2.6 1.6 2z', c, { v: .7, o: .5, inner: open ? '' : ln(wide ? 'M-7.6 1.4Q-3 2.2 2.4 1' : 'M-5 1.2Q-2 1.6 1.6 .6', tone(c).l, .5, .7) }) + (wide ? oval(-2.6, -1.4, .7, .4, tone(c).l, .7, -14) : ''), x, y, 0, k);
/** Нога: от бедра (x,y) до ступни (fx,fy). web - перепонка, thick - толщина. */
function leg(x, y, fx, fy, front, { c, web, thick = 1, knee = 0, thigh, up = 0, rot: turn = null }) {
  const mx = (x + fx) / 2 + knee, my = (y + fy) / 2, rot = turn ?? (up ? 24 : 0), toe = (a, b) => feather([[0, -1.1, thick * .95], [a * .5 * thick ** .5, -.7 + b * .35, thick * .85], [a * thick ** .5, -.2 + b, thick * .55]], 4);
  const sole = web ? (front ? 'M1 -2.4C-1 -2.4 -5.4 -1.4 -6.4 -.4C-4.4 .5 .8 .6 2.2 -.3z' : 'M-1 -2.2C-3.4 -3 -4.6 -2.6 -4.6 -1.8C-3.6 -.2 .6 .5 2 -.3C1.8 -1.4 .8 -2.2 -1 -2.2z') : front ? [toe(-4.4, -.1), toe(-2.2, .5), toe(1.8, .2)] : [toe(-3.8, -1.2), toe(-1.2, -1.6), toe(2.2, -.8), toe(.6, .4)];
  return at(form(sole, c, { v: .5, o: .5 }), fx, fy, rot) + form(tube([[x, y, thick * 1.05], [mx, my, thick * .9], [fx, fy - 1, thick * .85]], [1, 1], 6), c, { v: .5, o: .5 }) + (thigh ? form(tube([[x, y, thigh[1]], [(x + mx) / 2 + knee * .4, (y + my) / 2, thigh[1] * .7], [mx, my, thigh[1] * .3]], [1, 1], 6), thigh[0], { v: 1 }) : '');
}
/** Сложенное крыло: плечо в (0,0), концы перьев вправо. */
const wing = (c, k = 1, c2) => at(form([hull([[1.4, .6, 5.6, 4.6, 10]]), feather([[0, -1.4, 3], [7, -1, 2.4], [12.4, -2.4, .5]]), feather([[0, 1, 3.2], [6.4, 1.8, 2.4], [11, 1.2, .5]]), feather([[0, 3, 2.6], [4.6, 4.4, 2], [8.4, 4.4, .5]])], c, { v: 1.3, inner: c2 ? flat('M5 -8L16 -8L16 9L5.4 9Q8 1 5 -8z', c2) : '' }) + ln('M2.6 .4Q6.6 .8 9.8 -.6M2 3Q5.4 3.6 8 3', tone(c).l, .5, .55), 0, 0, 0, k);
/** Раскрытое крыло, поднято вверх-вправо. tip - цвет концов перьев. */
const spread = (c, k = 1, tip) => at(form([hull([[1.6, -1.6, 4, 4]]), ...[[8, 11], [28, 14], [48, 15.6], [68, 15], [88, 12.4]].map(([a, l]) => feather([[0, 0, 2.8], [Math.cos(a * RAD) * l * .6, -Math.sin(a * RAD) * l * .6, 2.9], [Math.cos(a * RAD) * l, -Math.sin(a * RAD) * l, 1.2]]))], c, { v: 1.3, join: 1, inner: tip ? flat('M-4 -30L30 -30L30 6L10.4 4C11.6 -4 8 -9.4 0 -10.6z', tip) : '' }) + ln([18, 38, 58, 78].map(a => `M${F(Math.cos(a * RAD) * 5)} ${F(-Math.sin(a * RAD) * 5)}L${F(Math.cos(a * RAD) * 11.6)} ${F(-Math.sin(a * RAD) * 11.6)}`).join(''), tone(c).l, .5, .6), 0, 0, LIVE.flap, k);
/** Веер хвоста: перья растут из точки x,y под углами от a0 до a1 (90 вверх). */
const fan = (x, y, a0, a1, n, pen) => [...Array(n).keys()].sort((a, b) => Math.abs(b - (n - 1) / 2) - Math.abs(a - (n - 1) / 2)).map(i => at(pen(i), x, y, 90 - (a0 + (a1 - a0) * i / (n - 1)))).join('');

/**
 * Птица. S.leg высота ног, S.gap расстояние между ними, S.f и S.b - тело спереди и со спины:
 * S.join - голова со спины одного цвета с шеей, рисуется вместе с ней,
 * { body: шары, neck: точки шеи, nape: где шея входит в голову }, S.pos(поза, вид) - центр головы, S.head, S.tail, S.wings.
 */
/** Два ряда точек шеи, смешанные в доле e: 0 первый, 1 второй. */
const mixPts = (A, B, e) => { if (!B || e <= 0) return A; if (e >= 1) return B; const n = 5, take = q => { const s = q.length > 1 ? spine(q, 8) : [q[0], q[0]]; return [...Array(n)].map((_, i) => { const f = i / (n - 1) * (s.length - 1), j = Math.min(s.length - 2, Math.floor(f)), k = f - j; return [0, 1, 2].map(c => s[j][c] * (1 - k) + s[j + 1][c] * k); }); }, a = take(A), b = take(B); return a.map((p, i) => p.map((v, c) => v * (1 - e) + b[i][c] * e)); };
/** P - числовая поза для кадров: st покачивание (-1..1), near и far [вперёд, вверх, наклон ступни] ног, hop тело вверх, tilt наклон, head, mood, joy крылья раскрыты, eat шея опущена, tail поворот хвоста, breath вдох, lift над землёй. */
export function bird(S, pose, dir, P = null) {
  const front = dir === 'f', lie = pose === 'sleep', joy = P ? !!P.joy : pose === 'happy', st = P ? P.st || 0 : { step1: 1, step2: -1 }[pose] || 0, mood = P?.mood ?? ({ eat: 'down', happy: 'joy', sleep: 'sleep' }[pose] || 'open'), D = front ? S.f : S.b;
  const H = lie ? S.lie ?? 1.4 : S.leg, hop = P ? -(P.hop || 0) : joy ? -1 : st ? -.7 : 0, tilt = P?.tilt ?? S.tilt?.(pose, dir) ?? { eat: -14, happy: front ? 6 : 4, step1: -2.4, step2: 2.4 }[pose] ?? 0, a = -tilt * RAD;
  const V = front ? (f, l) => [-SI * f + CO * l, (CO * f + SI * l) * T - SI * S.gap * T] : (f, l) => [-SI * f - CO * l, (-CO * f + SI * l) * T - SI * S.gap * T];
  const [hx, hy, hr = 0] = P?.head || S.pos(pose, dir), X = hx, Yy = hy + H - hop, h = [X * Math.cos(a) - Yy * Math.sin(a), X * Math.sin(a) + Yy * Math.cos(a)];   // голова в координатах наклонённого тела
  const np = (lie && D.napeS) || D.nape, pts = [...((lie && D.neckS) || (P?.eat != null ? mixPts(D.neck, D.neckE, P.eat) : pose === 'eat' && D.neckE) || D.neck), [h[0] + np[0], h[1] + np[1], np[2]]], neck = S.long ? [tube(pts, [1, 1], 9)] : pts.slice(1).map((p, i) => hull([[...pts[i]], [...p]]));
  if (!front && S.join) neck.push(hull(S.join.map(([x, y, rx, ry = rx]) => { const q = hx + x, w = hy + y + H - hop; return [q * Math.cos(a) - w * Math.sin(a), q * Math.sin(a) + w * Math.cos(a), rx, ry]; })));
  const L = [], add = (z, s) => s && L.push([z, s]), o = { c: S.legC, web: S.web, thick: S.thick, thigh: S.thigh };
  if (!lie) for (const [l, near] of [[S.gap, 1], [-S.gap, 0]]) { const lg = P && ((near ? P.near : P.far) || [0, 0, 0]), s = lg ? lg[0] : st * (near ? 1 : -1), [x, y] = V(s * (S.step || 3.4), l), [tx] = V(0, l * .8), up = lg ? lg[1] * (S.lift || 1.2) * 2 : s > 0 ? (S.lift || 1.2) : 0; add(near ? 2 : 1, leg(tx, -S.leg - 1.4 + hop, x, y - up, front, { ...o, up: lg ? lg[1] : up, rot: lg ? -lg[2] : null, knee: (S.knee ? (front ? S.knee : -S.knee * .4) : 0) - (lg ? lg[1] * (front ? 1.8 : 1.2) * (S.leg / 7) ** .5 : 0) })); }
  const br = P?.breath ?? 1, grp = s => s && `<g transform="translate(0 ${F(-H + hop)}) rotate(${F(tilt)})${br !== 1 ? ` scale(${F(1 + (br - 1) * .5)} ${br.toFixed(3)})` : ''}">${s}</g>`, t = tone(S.color), C = { pose, dir, front, lie, joy, st, pts };
  const box = S.box || [-14, -20, 14, 2];
  add(3, grp(form(S.split ? D.body.map ? [hull(D.body)] : D.body : [Array.isArray(D.body) ? hull(D.body) : D.body, ...neck, ...(D.extra || [])], S.color, { v: S.v || 2, join: 1, box, inner: S.marks ? S.marks(C) : '' })));
  if (S.split) add(front ? 3.6 : 2.6, grp(form(neck, S.split, { v: 1.3, join: 1 }) + (S.ruff ? S.ruff(C) : '')));
  for (const [z, s] of S.wings(C)) add(z, grp(s));
  add(front ? 0 : 5, grp(P?.tail ? `<g transform="rotate(${F(P.tail)} 4 -8)">${S.tail(C)}</g>` : S.tail(C)));
  add(front ? 6 : S.headZ || (S.join ? 3.3 : 1.5), at(S.head(dir, mood, C), hx, hy, hr));
  const all = rim(L.sort((x, y) => x[0] - y[0]).map(x => x[1]).join(''), S.rim || .75);
  return P?.lift ? at(all, 0, -P.lift) : all;
}
/** Обычные крылья: сложены по бокам, на радостях раскрыты. */
const wings = (c, { k = 1, f = [1, -7], b = [[-6, -8], [8, -8]], rot = [-14, -10], tip, up = [[5, -11], [-8, -11]], upB = [[8, -10], [-8, -11]], kUp = 1 } = {}) => C => C.joy ? (C.front ? [[4, at(spread(c, kUp, tip), ...up[0], 4)], [.5, at(spread(c, kUp, tip), ...up[1], -4, -1, 1)]] : [[4, at(spread(c, kUp, tip), ...upB[0], 6)], [4, at(spread(c, kUp, tip), ...upB[1], -6, -1, 1)]])
  : C.front ? [[4, at(wing(c, k, tip), ...f, rot[0] + (C.st || 0) * 2)]] : [[4, at(wing(c, k * .86, tip), b[1][0], b[1][1], rot[1] - 14)], [4, at(wing(c, k * .92, tip), b[0][0], b[0][1], 22 + rot[1])]];

// ------------------------------------------------------------ курица
const hen = {
  join: [[0, 0, 5.7, 5.6]],
  leg: 6.6, gap: 3.2, legC: ORANGE, color: SNOW, box: [-14, -20, 14, 2],
  f: { body: [[-2, -6.8, 9.6, 8.6], [4, -8.4, 9, 7.8]], neck: [[-4.6, -13, 6.4]], nape: [.6, 1.6, 5.2] }, b: { body: [[2.4, -7, 10, 8.8], [-3.6, -9, 8.6, 7.8]], neck: [[-5, -13.6, 6]], nape: [.6, 2, 5] },
  pos: (p, d) => d === 'f' ? { eat: [-15.6, -9, -26], happy: [-7, -29.6, 7], sleep: [-7.4, -16.6, -8], step1: [-7.6, -27, -3], step2: [-6.6, -27.4, 3] }[p] || [-6.8, -27.4, 0] : { eat: [-15, -14, -16], happy: [-7.4, -29.8, 5], sleep: [-7, -18, -6], step1: [-8, -27.4, -3], step2: [-7, -27.8, 3] }[p] || [-7.2, -27.8, 0],
  tail: C => C.front ? form(tuftD(8.6, -12, [[14, 11, 3.2, -1], [34, 13, 3.4], [54, 13.4, 3.4], [76, 11, 3, 1]]), SNOW, { v: 1.4, join: 1 }) : form([hull([[5.4, -10, 5.4, 4.6]]), ...tuftD(5.4, -10, [[24, 13, 3.4, -1], [48, 14.4, 3.6], [72, 14.4, 3.6], [98, 13, 3.4, 1]])], SNOW, { v: 1.5, join: 1 }) + ln('M8 -13L12.6 -17.6M6.4 -14L8.4 -20M4.8 -13.6L4.4 -19', SNOW.s, .7, .9),
  wings: wings(SNOW, { f: [.4, -8.4], b: [[-8.4, -9.4], [9.4, -7]] }),
  head: (d, m) => {
    const comb = form([hull([[-2.6, -5.8, 2, 2.2]]), hull([[.4, -7, 2.3, 2.6]]), hull([[3.4, -5.6, 2, 2.2]])], RED, { v: .9 });
    if (d === 'b') return comb + ln('M-2 2.6q.6 1.4 0 2.6M1.6 2.8q.6 1.4 0 2.6', SNOW.s, .6, .9);
    return comb + form(hull([[0, 0, 5.8, 5.6]]), SNOW, { v: 1.3 }) + form([hull([[-5, 4, 1.5, 2.2, 10]]), hull([[-2.6, 4.6, 1.5, 2.2, -8]])], RED, { v: .7, o: .5 }) + beak(-4.6, 1.9, .88, ORANGE, m === 'joy') + gaze(-3.2, -1.7, 1.4, 2, { mood: m, w: .8 }) + gaze(2.2, -1.7, 1.8, 2.5, { mood: m, w: .85 }) + soft(3.2, 1.8, 2, 1.4, '#ff8a6a', .65);
  },
};

// ------------------------------------------------------------ гусь и лебедь
const goose = {
  join: [[0, 0, 5.4], [-1.6, 1.2, 4.8, 4.4]],
  leg: 6, gap: 3.4, legC: ORANGE, web: 1, thick: 1.15, color: SLATE, long: 1, box: [-16, -34, 16, 2],
  f: { body: [[-3.4, -7, 9.4, 8.2], [6, -8.4, 9.6, 7.4]], neck: [[-6, -9, 6], [-9.6, -17, 4.2], [-9, -25, 3.4]], neckE: [[-6, -9, 6], [-13, -13, 4]], neckS: [[-5, -8, 6], [-9, -12, 4.2]], nape: [.8, 1.4, 3.4] }, b: { body: [[4, -7.4, 10.4, 8.4], [-4, -9, 9, 7.8]], neck: [[-7, -11, 5.6], [-10.4, -19, 4.2], [-9.6, -27, 3.4]], neckE: [[-6, -10, 6], [-12.4, -13, 4]], neckS: [[-6, -10, 6], [-9.6, -14, 4.2]], nape: [.6, 1.6, 3.4] },
  marks: C => C.front ? soft(-8, -4, 8, 6, '#eef0f4', .9) : '',
  pos: (p, d) => d === 'f' ? { eat: [-21, -8, -26], happy: [-9.6, -39.4, 6], sleep: [-13.4, -18, -8], step1: [-11.4, -36.6, -3], step2: [-10, -37, 3] }[p] || [-10.4, -37, 0] : { eat: [-20.4, -12.6, -18], happy: [-10.4, -40.4, 5], sleep: [-13.4, -20.4, -6], step1: [-12, -37.6, -3], step2: [-10.6, -38, 3] }[p] || [-11, -38, 0],
  tail: C => form([...tuftD(C.front ? 12 : 9, C.front ? -10 : -9, C.front ? [[4, 9, 2.8], [24, 10, 3], [44, 8.4, 2.6]] : [[-6, 10, 3], [20, 11, 3.2], [46, 10, 3]])], pal('#ffffff', '#eceef2', '#c2c6d0', '#3a3d4a', '#7d8292'), { v: 1, join: 1 }),
  wings: wings(pal('#b9bdc9', '#848a9a', '#646a7a', '#33363f', '#3d4150', '#eceef4'), { k: 1.16, f: [1, -9], b: [[-8.4, -10], [9.4, -7.4]], tip: '#686e7f', kUp: 1.15, up: [[7, -11], [-8, -11]] }),
  head: (d, m) => d === 'b' ? ln('M-2 -1.6q.8 1.4 .2 2.8M1.6 -1.8q.6 1.4 0 2.8', SLATE.s, .7, .8) : form(hull([[0, -.4, 5.6, 5.4], [-2.4, 1.6, 4.8, 4]]), SLATE, { v: 1.3 }) + beak(-4.8, 2.5, .94, ORANGE, m === 'joy', 1) + gaze(-3, -2, 1.45, 2.1, { mood: m, w: .8 }) + gaze(2.2, -2, 1.8, 2.5, { mood: m, w: .85 }) + soft(2.8, 1.8, 2, 1.4, '#ff8a6a', .6),
};
const swan = {
  join: [[0, 0, 4.9], [-1.6, 1.2, 4.3, 3.9]],
  leg: 3.6, gap: 3.4, legC: ORANGE, web: 1, thick: 1.15, color: SNOW, long: 1, lie: .6, box: [-18, -34, 18, 2], step: 3,
  f: { body: [[-4, -7.4, 10.4, 7.8], [7, -7.6, 11, 7.2]], neck: [[-9, -9, 5], [-13.6, -16, 3.9], [-10, -23.4, 3.2], [-6.6, -29, 2.9]], neckE: [[-9, -9, 5], [-16, -15, 3.8], [-20, -11, 3.2]], neckS: [[-9, -9, 5], [-12, -15, 3.8], [-6, -18.6, 3.2]], nape: [1.8, .4, 3] }, b: { body: [[6, -7.4, 11, 7.6], [-5, -8.8, 10, 7.6]], neck: [[-9.4, -10.6, 5], [-14, -17.6, 3.9], [-10.4, -25, 3.2], [-7, -30.4, 2.9]], neckE: [[-9, -10, 5], [-15.4, -15.4, 3.8], [-19, -12, 3.2]], neckS: [[-9, -10, 5], [-12.4, -16, 3.8], [-6.6, -19.6, 3.2]], nape: [1.8, .8, 3] },
  pos: (p, d) => d === 'f' ? { eat: [-23.6, -7.4, -24], happy: [-10, -39.4, 6], sleep: [-7.6, -17, -8], step1: [-11, -36, -3], step2: [-9.8, -36.4, 3] }[p] || [-10.2, -36.4, 0] : { eat: [-22, -10.4, -16], happy: [-10.4, -40.6, 5], sleep: [-8.4, -19, -6], step1: [-11.6, -37.4, -3], step2: [-10.2, -37.8, 3] }[p] || [-10.8, -37.8, 0],
  tail: C => form(tuftD(C.front ? 14 : 11, C.front ? -9.6 : -8.6, C.front ? [[0, 10, 3], [20, 11, 3], [40, 9, 2.6]] : [[-14, 10.4, 3], [10, 12, 3.2], [36, 11, 3]]), SNOW, { v: 1.1, join: 1 }),
  wings: C => C.joy ? wings(SNOW, { kUp: 1.4, up: [[8, -11], [-8, -11]], upB: [[10, -10], [-8, -12]] })(C) : C.front ? [[4, at(wing(SNOW, 1.42), 0, -9.4, -22 + C.st * 2)]] : [[4, at(wing(SNOW, 1.2), 7, -8.6, -34)], [4, at(wing(SNOW, 1.32), -9.4, -10.4, 6)]],
  head: (d, m) => d === 'b' ? ln('M-1.8 -1.4q.8 1.4 .2 2.8M1.4 -1.6q.6 1.4 0 2.8', SNOW.s, .7, .9) : form(hull([[0, -.4, 5, 4.8], [-2.4, 1.2, 4.4, 3.6]]), SNOW, { v: 1.2 }) + beak(-5, 2.2, .86, ORANGE, m === 'joy', 1) + form('M-6 -.6C-4.8 -1.6 -3.2 -1 -2.8 .8C-2.8 2.6 -3.2 3.8 -4 4.2C-4.8 2.8 -5.2 1 -6 -.6z', '#2c2a30', { v: .5, o: .3 }) + gaze(-2.6, -2.4, 1.2, 1.8, { mood: m, w: .75 }) + gaze(2, -1.9, 1.65, 2.3, { mood: m, w: .8, lash: 1 }) + soft(2.6, 1.6, 1.8, 1.3, '#ff8a6a', .55),
};

// ------------------------------------------------------------ попугай
const SCAR = pal('#ff8068', '#e8362b', '#b41d1c', '#5c0f10', '#6e1012', '#ffd0c4'), SUN = pal('#ffee92', '#ffcf33', '#eaa016', '#7a4a06', '#a86a0c', '#fffbdc'), SKY = pal('#8cc4ff', '#2f7fe0', '#1c55ad', '#0f2a5e', '#123472', '#dcefff');
const parrotWing = (k = 1) => at(form([feather([[1, 2, 3], [7, 9.4, 2.4], [10, 15.4, .5]]), feather([[-1, 3, 3], [4, 10.6, 2.4], [6.4, 16, .5]])], SKY, { v: 1, join: 1 }) + form([feather([[.4, 1, 3.8], [4.6, 7, 2.8], [7, 11, .6]]), feather([[-1.4, 1.6, 3.4], [1.6, 7.4, 2.6], [3, 11.4, .6]])], SUN, { v: 1, join: 1, o: .5 }) + form([hull([[0, .4, 4.6, 4.4]]), feather([[0, 1, 4], [2.6, 5, 2.6], [4, 7.6, .8]])], SCAR, { v: 1.2, join: 1, o: .5 }), 0, 0, 0, k);
const parrotOpen = k => at(form([22, 40, 58, 76].map(a => feather([[0, 0, 2.4], [Math.cos(a * RAD) * 10, -Math.sin(a * RAD) * 10, 3], [Math.cos(a * RAD) * 17, -Math.sin(a * RAD) * 17, 1.3]])), SKY, { v: 1.1, join: 1 }) + form([20, 42, 64, 84].map(a => feather([[0, 0, 2.6], [Math.cos(a * RAD) * 7, -Math.sin(a * RAD) * 7, 2.8], [Math.cos(a * RAD) * 11, -Math.sin(a * RAD) * 11, 1.4]])), SUN, { v: 1, join: 1, o: .5 }) + form([hull([[1, -1.4, 4.4, 4.4]]), ...[30, 54, 78].map(a => feather([[0, 0, 3], [Math.cos(a * RAD) * 6.6, -Math.sin(a * RAD) * 6.6, 1.6]]))], SCAR, { v: 1, join: 1, o: .5 }), 0, 0, LIVE.flap, k);
const parrot = {
  join: [[0, 0, 7.8, 7.2]],
  leg: 2.6, gap: 3, legC: pal('#b7b4b4', '#8a8686', '#676363', '#2f2c2c'), thick: 1.15, color: SCAR, lie: .6, step: 3, box: [-12, -24, 12, 2],
  f: { body: [[-.6, -8.4, 8, 8.4], [.6, -14, 7.2, 6.6]], neck: [[-.6, -15, 6.8]], nape: [0, 1, 6.6] }, b: { body: [[.8, -8.6, 8.4, 8.6], [-.6, -14, 7.4, 6.6]], neck: [[-1, -15, 6.8]], nape: [0, 1.4, 6.6] },
  tilt: (p, d) => ({ eat: -20, happy: 4, step1: -3, step2: 3 })[p] || 0,
  pos: (p, d) => d === 'f' ? { eat: [-14.4, -14, -22], happy: [-2.6, -28.4, 6], sleep: [-4, -19, -8], step1: [-4, -25.4, -4], step2: [-1.8, -25.8, 3] }[p] || [-2.8, -25.8, 0] : { eat: [-14, -17, -16], happy: [-3.4, -28.6, 5], sleep: [-4.4, -20, -6], step1: [-4.4, -25.4, -4], step2: [-2.4, -25.8, 3] }[p] || [-3.4, -25.8, 0],
  marks: C => C.front ? soft(-4, -7, 5, 6, '#ff9a80', .8) : '',
  tail: C => { const s = C.st * 1.4, g = C.front ? (C.joy ? -34 : 0) : (C.joy ? -24 : 0); const f = (y, l, r, c) => form([feather([[0, y, r], [l * .5, y + 2.4, r * .95], [l + s, y + 2, .5]])], c, { v: .9 }); return C.front ? at(f(-1, 17, 2.4, SKY) + f(-3.4, 14, 2.4, SCAR), 2.4, -1, g) : at(f(1.4, 13.6, 1.9, SKY) + f(-1.6, 14.6, 1.9, SKY) + f(-.2, 11.6, 2, SCAR), 3, -4.6, g + 12); },
  wings: C => C.joy ? [[4, at(parrotOpen(1), C.front ? 5 : 6, -14, 6)], [C.front ? .5 : 4, at(parrotOpen(1), -6, -14.6, -6, -1, 1)]] : C.front ? [[4, at(parrotWing(.98), 4.6, -13.6, 4)]] : [[4, at(parrotWing(.92), 6, -14, -2)], [4, at(parrotWing(.92), -6, -14.4, 2, -1, 1)]],
  head: (d, m) => {
    const crest = form(tuftD(.6, -5.6, [[62, 6, 1.8, -.8], [88, 7.4, 2], [116, 6, 1.8, .8]]), SCAR, { v: .8 });
    if (d === 'b') return crest + ln('M-2.4 -2q.8 1.8 .2 3.4M2 -2.2q.6 1.8 0 3.4M-.2 1.4q.6 1.6 0 3', SCAR.s, .7, .8);
    return crest + form(hull([[0, 0, 7.8, 7.2]]), SCAR, { v: 1.6, inner: flat(smooth([[-8, -3.4], [-3.4, -4.6], [-1, -2], [2.4, -4.8], [7, -3], [7, 2.4], [3, 4], [-2, 3.4], [-8, 4]]), '#fff6ea') }) +
      form('M-5.4 3.6C-4.4 6.4 -2.4 6.8 -1 5.4L-1 2.4z', '#4a4048', { v: .4, o: .4 }) + form('M-2 -1.6C-5.4 -2.6 -8.6 .4 -8 4.6C-7.8 6 -7.2 6.6 -6.4 6.4C-6 4.6 -4 4 -1 4C.4 2.4 .2 -.6 -2 -1.6z', pal('#f7ead0', '#e3cda2', '#b99c6a', '#4c3a1e'), { v: 1, o: .55 }) + oval(-3.4, .2, .5, .4, '#4c3a1e', .8) + gaze(-5.2, -2, 1.3, 1.9, { mood: m, w: .75 }) + gaze(3, -.8, 2, 2.8, { mood: m, w: .85 }) + (m === 'joy' ? flat('M-5.4 4.6Q-3.4 7 -1.4 4.6z', '#a02c22') : '');
  },
};

// ------------------------------------------------------------ павлин и индюк: хвост веером
const BLUE = pal('#7fb8ff', '#2468d8', '#1746a0', '#0b2458', '#0d2a66', '#d6ebff'), FANG = pal('#7fd89a', '#37a565', '#1f7a4c', '#0c3a26', '#0f4a30', '#d6ffe0'), FANB = pal('#9fbf86', '#6b9358', '#4c7040', '#22381c', '#2a4422', '#e2f2d2');
const plume = (l, back, k = 1) => { const y = -l, c = back ? FANB : FANG; return form(`M-1.2 -5C${F(-4.4 * k)} ${F(y * .55)} ${F(-5.6 * k)} ${F(y * .8)} ${F(-4.8 * k)} ${F(y + 3.4)}C${F(-3.2 * k)} ${F(y - 1)} ${F(3.2 * k)} ${F(y - 1)} ${F(4.8 * k)} ${F(y + 3.4)}C${F(5.6 * k)} ${F(y * .8)} ${F(4.4 * k)} ${F(y * .55)} 1.2 -5z`, c, { v: 1, o: .45 }) + ln(`M0 -6L0 ${F(y + 7)}`, back ? '#dfe9c4' : '#d9e88a', back ? .8 : .55, .85) + oval(0, y + 5.4, 3.2 * k, 3.9 * k, back ? '#a8935a' : '#f0b93a') + oval(0, y + 5.8, 2.4 * k, 3 * k, back ? '#5f8f86' : '#27c1c4') + oval(0, y + 6.3, 1.5 * k, 1.9 * k, back ? '#39596e' : '#1c3f9e'); };
const crest = back => [-34, -17, 0, 17, 34].map(a => at(ln('M0 0L0 -6.4', '#0f3a7a', .7) + form(hull([[0, -7.2, 1.15, 1.3]]), back ? '#2c8f9a' : '#27b8c4', { v: .4, o: .4 }), 0, 0, a)).join('');
const peacock = {
  leg: 7.6, gap: 3, legC: pal('#c9b08a', '#a3875c', '#7a6240', '#3a2c16'), thick: 1, color: BLUE, long: 1, lie: 1, box: [-14, -30, 14, 2], headZ: 5.6,
  f: { body: [[-2.4, -6.6, 8.4, 7.6], [4, -7, 7.6, 6.6]], neck: [[-4, -9, 6], [-7, -17, 4.2], [-6.6, -23, 3.7]], neckE: [[-4, -9, 6], [-10, -13, 4.2]], neckS: [[-4, -8, 6], [-7, -12, 4.2]], nape: [.8, 1.4, 3.6] }, b: { body: [[2, -7, 8.6, 7.8], [-4, -8.6, 7.8, 7]], neck: [[-6, -10.4, 5.6], [-12, -18.6, 4.2], [-14.4, -26, 3.7]], neckE: [[-5, -10, 5.6], [-12, -13.6, 4.2]], neckS: [[-5, -9, 5.6], [-10, -13, 4.2]], nape: [.6, 1.6, 3.6] },
  pos: (p, d) => d === 'f' ? { eat: [-17.6, -10, -24], happy: [-7.6, -37, 6], sleep: [-10.4, -17, -8], step1: [-8.4, -34.4, -3], step2: [-7.2, -34.8, 3] }[p] || [-7.6, -34.8, 0] : { eat: [-19.4, -14, -16], happy: [-16.6, -39.4, 4], sleep: [-14, -18.6, -6], step1: [-17, -36.8, -3], step2: [-15.8, -37.2, 3] }[p] || [-16.4, -37.2, 0],
  tail: C => {
    if (C.lie) { const y = C.front ? -4 : -4.6; return at(fan(0, 0, -20, 30, 5, () => plume(31, !C.front, .95)) + fan(0, 0, -13, 23, 4, () => plume(22, !C.front, .9)), C.front ? 6 : 4, y); }
    const s = C.st * 1.6, w = C.joy ? 4 : 0;
    return C.front ? fan(2.6, -6, -8 - w + s, 188 + w + s, 13, () => plume(36.4, 0)) + fan(2.6, -6, 4 - w + s, 176 + w + s, 11, () => plume(26, 0, .86)) + fan(2.6, -6, 20 + s, 160 + s, 8, () => form('M-1 -3C-3.8 -9 -3.4 -14 0 -16C3.4 -14 3.8 -9 1 -3z', pal('#8ee0dc', '#2fa9b4', '#1c7c8e', '#0c3c4a'), { v: .8, o: .4 }))
      : fan(4.6, -5.6, -16 - w * .5 + s, 130 + w + s, 11, () => plume(33, 1)) + fan(4.6, -5.6, -6 + s, 118 + s, 8, () => plume(22, 1, .84)) + fan(4.6, -5.6, 8 + s, 100 + s, 6, () => form('M-1.4 -1C-4.4 -6 -4 -11 0 -13C4 -11 4.4 -6 1.4 -1z', pal('#d8b48a', '#a97f52', '#7f5a36', '#3e2812'), { v: .9, o: .45, inner: ln('M0 -2L0 -11', '#e9cfa8', .6) }));
  },
  wings: C => C.front ? [[4, at(wing(pal('#d8b890', '#b08a5c', '#86643e', '#3e2812'), .8, '#7a5a38'), 1.6, -7.6, C.joy ? -34 : -8)]] : [[4, at(wing(pal('#d8b890', '#b08a5c', '#86643e', '#3e2812'), .74, '#7a5a38'), -7, -9, 34)]],
  head: (d, m) => at(crest(d === 'b'), d === 'b' ? .6 : 1, -4.4, d === 'b' ? 0 : 4) + (d === 'b' ? form(hull([[0, 0, 5, 4.9]]), BLUE, { v: 1.2 }) : form(hull([[0, 0, 5.2, 5], [-1.6, 1, 4.6, 4]]), BLUE, { v: 1.2, inner: flat(smooth([[-6, -3], [-2.6, -4.2], [-.4, -2.6], [2.6, -4.2], [5, -2.4], [4.6, 1.6], [0, 2], [-5.6, 2]]), '#ffffff') }) + beak(-4.6, 1.6, .78, pal('#e4dcc8', '#c0b49a', '#948870', '#3a3222'), m === 'joy') + gaze(-3, -1, 1.2, 1.8, { mood: m, w: .75 }) + gaze(2, -1.1, 1.6, 2.3, { mood: m, w: .8 })),
};
const BROWN = pal('#b98657', '#87552e', '#61391b', '#2f1808', '#321a0a', '#e9c49c');
const quill = (l, back) => form(`M-1.4 -4C-4.8 ${F(-l * .5)} -6 ${F(-l * .74)} -5.4 ${F(-l * .86)}C-4 ${F(-l * 1.06)} 4 ${F(-l * 1.06)} 5.4 ${F(-l * .86)}C6 ${F(-l * .74)} 4.8 ${F(-l * .5)} 1.4 -4z`, back ? pal('#c39a6e', '#97683f', '#6e4726', '#2f1808') : BROWN, { v: 1, o: .5, inner: flat(`M-9 ${F(-l * .87)}Q0 ${F(-l * .97)} 9 ${F(-l * .87)}L9 -60L-9 -60z`, '#ffe9c6') + ln(`M-9 ${F(-l * .74)}Q0 ${F(-l * .84)} 9 ${F(-l * .74)}`, '#3a2010', 2.3) }) + ln(`M0 -6L0 ${F(-l * .72)}`, back ? '#e9cfa8' : '#c79a6a', .6, .8);
const FLESH = pal('#ffc0ae', '#ee8b78', '#c9604f', '#6e2418', '#84301f', '#ffe9e0');
const turkey = {
  leg: 5.6, gap: 3.6, legC: pal('#ffb09a', '#e07a5c', '#b4543a', '#5a2210'), thick: 1.2, color: BROWN, lie: .8, box: [-16, -24, 16, 2], headZ: 5.6,
  f: { body: [[-3, -9.6, 12, 11], [4.4, -9.6, 11, 10]], neck: [[-6.6, -16, 7]], nape: [1.2, 4, 4.8] }, b: { body: [[2, -10, 12.4, 11.4], [-4, -11, 11, 10.4]], neck: [[-9, -18, 6.6]], nape: [.8, 4, 4.8] },
  marks: C => C.front ? [[-10, -8], [-5.4, -6], [-.6, -5], [-8, -3.4], [-3, -1.6], [-7.6, -12], [-2.4, -10.4]].map(([x, y]) => ln(`M${x} ${y}q2.2 2 4.4 0`, '#e9b984', .9, .75)).join('') : '',
  pos: (p, d) => d === 'f' ? { eat: [-18.6, -12, -20], happy: [-9.6, -34.4, 6], sleep: [-11, -21.4, -8], step1: [-10.4, -31.6, -3], step2: [-9, -32, 3] }[p] || [-9.6, -32, 0] : { eat: [-20, -17, -14], happy: [-15.4, -37, 4], sleep: [-15, -24, -6], step1: [-16, -34.2, -3], step2: [-14.6, -34.6, 3] }[p] || [-15.2, -34.6, 0],
  tail: C => { const s = C.st * 1.6, w = C.joy ? 6 : 0; if (C.lie) return C.front ? fan(5, -7, -10, 76, 7, () => quill(24, 0)) : fan(6, -6, -26, 66, 7, () => quill(22, 1)); return C.front ? fan(3.4, -8, -2 - w + s, 182 + w + s, 11, () => quill(31.6, 0)) : fan(5.4, -8.6, -16 - w + s, 128 + w + s, 9, () => quill(30.6, 1)) + fan(5.4, -8.6, 4 + s, 106 + s, 6, () => form('M-1.6 -1C-4.6 -6 -4.4 -11 0 -13C4.4 -11 4.6 -6 1.6 -1z', BROWN, { v: 1, o: .5, inner: ln('M-6 -9Q0 -13 6 -9', '#e9b984', 1.2, .85) })); },
  wings: C => C.front ? [[4, at(wing(pal('#a87648', '#774822', '#553015', '#281406'), 1.14, '#e3bd8e'), 2, -11, C.joy ? -34 : -8)]] : [[4, at(wing(pal('#a87648', '#774822', '#553015', '#281406'), 1, '#e3bd8e'), -9.6, -11, 34)]],
  head: (d, m) => d === 'b' ? form(hull([[-4.4, 6.6, 1.8, 3]]), RED, { v: .7 }) + form(hull([[0, 0, 4.9, 5], [1, 4.4, 4.6, 4.4]]), FLESH, { v: 1.2, inner: [[-1.6, 3.4, 1], [1.8, 2.2, .9], [.4, 5.6, 1.1], [3.4, 5.4, .9], [-2.4, 6.4, .9], [2, 8, 1]].map(([x, y, r]) => oval(x, y, r * 1.2, r, '#d8604c', .75)).join('') + ln('M-1.8 -2.4q.8 1.4 .2 2.8M1.6 -2.6q.6 1.4 0 2.8', FLESH.s, .7, .9) }) : form(hull([[0, 0, 5.6, 5.4], [1, 4, 4.8, 4]]), FLESH, { v: 1.3 }) + form([hull([[-3.4, 6.8, 2, 3.2, 6]]), hull([[-1, 7.4, 1.9, 2.9, -8]])], RED, { v: .8 }) + beak(-4.4, 1.8, 1.04, ORANGE, m === 'joy') + form(tube([[-3.4, -.6, 1.2], [-5.4, .4, 1.35], [-6, 3.6, 1.3], [-5.6, 6, 1]], [1, 1], 6), RED, { v: .7 }) + gaze(-2.8, -2.2, 1.35, 2, { mood: m, w: .8 }) + gaze(2.4, -2.2, 1.8, 2.5, { mood: m, w: .85 }) + soft(3.4, 1.6, 1.8, 1.3, '#ff6a4a', .5),
};

// ------------------------------------------------------------ страус
const COAL = pal('#5d5a66', '#35333c', '#24222a', '#0f0e13', '#0c0b10', '#9b98a8'), SKIN = pal('#ffe3cc', '#f2bf9d', '#d49a76', '#7a4630', '#a0644a', '#fff6ec');
const ostrich = {
  join: [[0, 0, 5.2, 4.8]],
  leg: 25, gap: 3.6, legC: SKIN, thick: 1.7, knee: 1.4, step: 6, lift: 3, color: COAL, split: SKIN, long: 1, lie: 1, thigh: [SKIN, 4], box: [-18, -22, 18, 2],
  f: { body: fluffy(1.4, -9, 13.4, 10.4, 13, 3.4, .1), neck: [[-6.4, -10, 4], [-13, -17, 3.4], [-12.4, -29, 2.6]], neckE: [[-6.4, -10, 4], [-17, -13, 3.2], [-21, 4, 2.6]], neckS: [[-6, -10, 4], [-14, -14, 3.2], [-15.4, -21, 2.7]], nape: [1, 1, 2.6] }, b: { body: fluffy(1, -9.6, 13.4, 10.6, 13, 3.4, .3), neck: [[-6, -12, 4], [-13, -20, 3.4], [-12.6, -31, 2.6]], neckE: [[-6.4, -11, 4], [-16.4, -13, 3.2], [-20, 1, 2.6]], neckS: [[-6, -11, 4], [-14, -16, 3.2], [-15, -23, 2.7]], nape: [.8, 1.2, 2.6] },
  tilt: p => ({ eat: -10, happy: 5, step1: -2.4, step2: 2.4 })[p] || 0,
  ruff: C => form(tuftD(C.front ? -6.6 : -6, C.front ? -13 : -14.6, [[150, 5, 2], [120, 5.4, 2], [180, 5, 2], [90, 4.6, 1.8]]), SNOW, { v: .7, o: .45 }),
  pos: (p, d) => d === 'f' ? { eat: [-26, -8, -26], happy: [-12.6, -72.6, 6], sleep: [-18.4, -28.4, -10], step1: [-15.4, -68.6, -3], step2: [-13, -69, 3] }[p] || [-14, -69, 0] : { eat: [-24.6, -13.4, -18], happy: [-13.4, -73.6, 5], sleep: [-18, -30, -8], step1: [-15.6, -69.8, -3], step2: [-13.4, -70.2, 3] }[p] || [-14.4, -70.2, 0],
  tail: C => form([...tuftD(C.front ? 12 : 8, C.front ? -13 : -10.6, C.front ? [[-8, 11, 3.4, -1], [16, 13, 3.8], [40, 13, 3.8], [66, 11, 3.4, 1]] : [[-20, 12, 3.6, -1], [8, 14, 4], [36, 14.4, 4], [66, 12, 3.6, 1]])], SNOW, { v: 1.4, join: 1 }),
  wings: C => { const w = k => form([hull([[1, 0, 7, 5.6, 10]]), ...[[-34, 10], [-14, 13], [6, 14], [26, 12]].map(([a, l]) => feather([[0, 0, 4], [Math.cos(a * RAD) * l * .6, -Math.sin(a * RAD) * l * .6, 3.4], [Math.cos(a * RAD) * l, -Math.sin(a * RAD) * l, 1.6]]))], COAL, { v: 1.6, join: 1, inner: flat('M8.4 -14L22 -14L22 14L6 14Q10.6 0 8.4 -14z', '#fbf7ee') }); return C.joy ? [[4, at(w(), 5, -13, -52 + LIVE.flap)], [C.front ? .5 : 4, at(w(), -6, -13, 52 - LIVE.flap, -1, 1)]] : C.front ? [[4, at(w(), .6, -10, -4 + C.st * 2)]] : [[4, at(w(), 6, -9.6, -24, .86)], [4, at(w(), -8.6, -10.6, 20, .92)]]; },
  head: (d, m) => {
    const hair = form(tuftD(.4, -4, [[62, 4.6, 1.2], [88, 5.6, 1.4], [114, 5, 1.3], [138, 3.8, 1.2]]), COAL, { v: .5, o: .45 });
    if (d === 'b') return hair + ln('M-1.6 -.6q.8 1.2 .2 2.4M1.4 -.8q.6 1.2 0 2.4', SKIN.s, .6, .8);
    return hair + form(hull([[0, 0, 5.4, 4.8], [-1.6, 1.4, 4.8, 3.8]]), SKIN, { v: 1.2 }) + beak(-4.6, 1.8, .9, pal('#ffcf9a', '#f0a55a', '#c97a34', '#7a3a10'), m === 'joy', 1) + gaze(-2.8, -1.8, 1.5, 2.3, { mood: m, w: .85, lash: -1 }) + gaze(2.4, -1.9, 2, 2.8, { mood: m, w: .9, lash: 1 }) + soft(3.2, 1.6, 1.8, 1.3, '#ff7a5a', .6);
  },
};
export const BIRDS = { hen, goose, swan, parrot, peacock, turkey, ostrich };

// ------------------------------------------------------------ ворона и воробей: сидят, клюют, летят
const CROW = pal('#8390ad', '#4f5b78', '#38415a', '#171b29', '#141826', '#c9d2e6'), CROW2 = pal('#6b7794', '#3f4963', '#2c344a', '#141826'), HORN = pal('#c9ced8', '#8f97a6', '#676f7e', '#2b2f3a', '#363b48', '#f4f6fa');
const SPAR = pal('#d3996a', '#a56a3c', '#7c4a26', '#3a1f0c', '#4a2810', '#f3cfa6'), SPAR2 = pal('#a86f44', '#7a4824', '#573015', '#2c1606'), CREAM = '#fff0d6', SEED = pal('#a59a92', '#6f645d', '#50463f', '#241d18');
const ROSY = pal('#ff9d8c', '#ee5a4e', '#c43a34', '#5e1a18', '#7a2422', '#ffdcd4'), CAP = pal('#565a6c', '#343746', '#252834', '#12141c', '#10121a', '#a0a6ba'), STEELB = pal('#b4c0d4', '#8593ad', '#647089', '#2c3345', '#3a4258', '#eaf0fa');
const TINY = {
  crow: { c: CROW, w: CROW2, tip: '#2f374e', fold: '#323a52', legs: HORN, iris: '#3a3026', tuft: [[50, 6, 1.5, -1], [78, 8, 1.7, -.6], [104, 7, 1.6, .8], [134, 5, 1.5, 1]] },
  sparrow: { c: SPAR, w: SPAR2, tip: '#5f371a', fold: '#e0b27c', legs: pal('#f0b088', '#cf8a60', '#a5653f', '#4a2810'), iris: '#5a3216', tuft: [[66, 3.6, 1.6], [104, 4, 1.7]] },
  bullfinch: { c: STEELB, w: pal('#7f8ba4', '#525d76', '#3a4359', '#181c28'), tip: '#2b3142', fold: '#e8edf6', legs: pal('#d8a090', '#a86e60', '#7e4c42', '#3a1c18'), iris: '#3a2a22', tuft: [[70, 2.6, 1.6], [104, 3, 1.7]] },
};
/** Раскрытое крыло: a -1 вниз, 0 в стороны, 1 вверх. Плечо в (0,0). */
const wingAt = (c, a, tip) => { const mid = a > 0 ? 8 + 42 * a : 8 + 52 * a, gap = 13 + 7 * Math.max(0, a) + 2 * Math.max(0, -a), A = [0, 1, 2, 3, 4].map(i => mid + (i - 2) * gap), L = a >= 0 ? [11, 14, 15.6, 15, 12.4] : [12.4, 15, 15.6, 14, 11]; return at(form([hull([[1.6, -.4 - a, 4.2, 4]]), ...A.map((q, i) => feather([[0, 0, 2.9], [Math.cos(q * RAD) * L[i] * .6, -Math.sin(q * RAD) * L[i] * .6, 2.95], [Math.cos(q * RAD) * L[i], -Math.sin(q * RAD) * L[i], 1.2]]))], c, { v: 1.3, join: 1, inner: tip ? `<g transform="rotate(${F(-mid)})">${flat('M10.6 -20L30 -20L30 20L10.6 20Q13 0 10.6 -20z', tip)}</g>` : '' }) + ln([.5, 1.5, 2.5, 3.5].map(i => { const q = (mid + (i - 2) * gap) * RAD; return `M${F(Math.cos(q) * 5)} ${F(-Math.sin(q) * 5)}L${F(Math.cos(q) * 11.4)} ${F(-Math.sin(q) * 11.4)}`; }).join(''), tone(c).l, .5, .6), 0, 0, 0, 1.16); };
const SAY = { leaf: () => form('M0 0C-3 -2.4 -6.6 -1.6 -8 1.4C-5 2.6 -1.8 2.4 0 0z', '#7cc23c', { v: .6, o: .45, inner: ln('M0 0Q-4 .2 -7 1.2', '#3f7a1c', .45) }), seed: () => form(hull([[-1.6, .6, 1.9, 1.5]]), '#f0c25a', { v: .6, o: .45 }), berry: () => form(hull([[-1.4, .8, 2.5, 2.4]]), '#e8402f', { v: .8, o: .45 }) + oval(-2.1, .1, .7, .5, '#ffd8cc') };
/**
 * Маленькая птица числами: wings - угол раскрытых крыльев (-1..1) или null, если сложены; peck 0-1 насколько наклонилась;
 * h [сдвиг x, сдвиг y, поворот] головы, tl поворот хвоста, puff распушилась, food что держит в клюве, mood.
 */
export function tiny(kind, dir, { wings = null, peck = 0, h = [0, 0, 0], tl = 0, puff = 1, food = '', mood = 'open', y = 0 } = {}) {
  const Q = TINY[kind], { c, w } = Q, front = dir === 'f', crow = kind === 'crow', bull = kind === 'bullfinch', X = front ? -4 : -4.4, Y = front ? -20.4 : -21.4;
  const head = () => {
    const tuft = form(tuftD(crow ? 1 : .6, -6.6, Q.tuft), bull ? CAP : c, { v: .6, o: .5 });
    if (!front) return tuft + form(hull([[0, 0, 8.2, 7.4]]), c, { v: 1.7, inner: crow ? '' : flat(bull ? 'M-9 -9L9 -9L8.6 1Q0 6 -8.6 1z' : 'M-9 -9L9 -9L8 0Q0 5 -8 0z', bull ? CAP.m : '#8f5429') }) + (crow ? ln('M-2.4 -1.6q.8 1.6 .2 3.2M2 -1.8q.6 1.6 0 3.2', c.s, .7, .8) : '');
    const e = gaze(-4.6, -1.2, 2.1, 2.7, { mood, w: .85, iris: Q.iris }) + gaze(3, -1.4, 2.5, 3.1, { mood, w: .9, iris: Q.iris }), big = crow || bull;
    const paint = crow ? '' : bull ? flat(smooth([[-10, 2.4], [-5, 2], [-1.4, 4.6], [3.4, 2.2], [9, 2], [8, 9], [-8, 9]]), ROSY.m) + flat(smooth([[-10, -9], [9.6, -9], [9.4, -2.4], [6, -4], [1, -3.4], [-1, 1.6], [-4, 2], [-9.6, -.6]]), CAP.m) : flat(smooth([[-10, .6], [-5, 1], [-1.4, 3], [3.4, 1.4], [9, 1], [8, 9], [-8, 9]]), CREAM);
    return tuft + form(hull([[0, 0, 8.4, 7.4], [-1.4, 1.4, 7.6, 6.2]]), c, { v: 1.6, inner: paint }) + (bull ? LIVE.blink ? ln('M-6.8 -1Q-4.6 1 -2.4 -1M.4 -1.2Q3 1.2 5.6 -1.2', '#dfe3ec', 1.05) : oval(-4.6, -1.2, 2.9, 3.5, '#f4f1ee', .9) + oval(3, -1.4, 3.3, 3.9, '#f4f1ee', .9) + e : e) + (crow ? ln('M-7.4 -4.8L-2.8 -3.4M.4 -3.8L6 -5.6', c.l, 1.5) : '') + soft(5.6, 2.6, 2, 1.5, '#ff8a6a', .5) +
      form(crow ? 'M.2 .2C-3 -1 -7.6 .4 -10.4 4.6C-7 5.4 -2.6 5.6 .4 4.4z' : bull ? 'M0 .8C-2.4 -.2 -5.4 1 -6.2 3.4C-4.6 5 -1.6 5.2 .2 4.2z' : 'M-.6 1.2C-2.6 .6 -5.2 1.6 -6.6 3.8C-4.6 4.6 -2.2 4.6 -.4 3.8z', crow ? HORN : bull ? CAP : SEED, { v: .8, o: .5, inner: ln(crow ? 'M-9.8 4.2Q-5 3.6 .4 3' : 'M-6 3.6Q-3.4 3.2 -.4 2.8', big ? HORN.l : SEED.l, .5, .8) }) + (food ? at(SAY[food](), crow ? -8.6 : -5.4, crow ? 4.4 : 3.8, 0, 1) : '');
  };
  const tail = r => at(form([feather([[0, 0, 2.6], [7, .4, 2.6], [12.6, -.6, 1.4]]), feather([[0, 1.4, 2.4], [6, 3, 2.4], [11, 3, 1.4]])], w, { v: 1, join: 1 }), front ? 6 : 4, -9, r + tl);
  const belly = front ? (crow ? soft(-4, -7, 7, 6, '#a3afc9', .7) : flat(smooth([[-12, -14], [-4, -13], [1, -8], [0, 0], [-10, 2]]), bull ? ROSY.m : CREAM) + (bull ? soft(-6, -8, 5, 5, ROSY.h, .6) : '')) : bull ? flat(smooth([[-4, 0], [2, -3.4], [8, 0], [2, 3]]), '#f4f1ee') : '';
  const body = `<g transform="translate(0 -1) scale(${F(puff)}) translate(0 1)">${form(hull(front ? [[-1, -9, 9.4, 8.4], [3, -9.4, 8.4, 7.4]] : [[1.4, -9.2, 9.6, 8.6], [-2.4, -10.4, 8.6, 7.8]]), c, { v: 2, inner: belly })}</g>`;
  const claw = (x, y) => leg(x, y - 4, x, y, front, { c: Q.legs, thick: .95 }), lift = (puff - 1) * 60, fold = front ? at(wing(w, .98, Q.fold), 2.4, -10.6, -6 - lift) : at(wing(w, .82, Q.fold), 6.4, -10.4, -14 - lift) + at(wing(w, .9, Q.fold), -6.4, -11, 18 + lift);
  if (wings != null) {
    const R = at(wingAt(w, wings, Q.tip), front ? 6 : 7, -13), Lw = at(wingAt(w, wings, Q.tip), front ? -7 : -7.4, front ? -13 : -13.6, 0, -1, 1), tuck = front ? form([hull([[-.6, -1, 1.8, 1.3]]), hull([[4.4, -1.2, 1.8, 1.3]])], Q.legs, { v: .4, o: .4 }) : '';
    return rim(at(front ? tail(-8) + Lw + tuck + body + R + at(head(), X - .6 + h[0], Y + h[1], h[2]) : at(head(), X - .6 + h[0], Y + h[1], h[2]) + tuck + body + Lw + R + tail(6), 0, -9 + y), .8);
  }
  const mx = (a, b) => a + (b - a) * peck, H = front ? [mx(X, -11), mx(Y - 2.6, -10.4), mx(0, -26)] : [mx(X, -11), mx(Y - 2.6, -14), mx(0, -18)], hd = at(head(), H[0] + h[0], H[1] + h[1], H[2] + h[2]), tilt = (front ? -18 : -12) * peck;
  return rim(front ? claw(-3, -1) + claw(3.4, 0) + at(tail(mx(-6, -30)) + body + fold, 0, -2.6, tilt) + hd : hd + claw(3.4, -1) + claw(-3, 0) + at(body + fold + tail(mx(14, -26)), 0, -2.6, tilt), .8);
}
const BEAT = [1, .12, -.95, .5];                          // крылья: вверх, в стороны, вниз, на полпути вверх
/** Кадр маленькой птицы: sit, peck, fly по 4 кадра (у воробья sit и peck по 2). */
export function filmTiny(kind, act, dir, n) {
  const food = { crow: 'leaf', sparrow: 'seed', bullfinch: 'berry' }[kind], a = (o, f) => live(o, f);
  if (act === 'fly') return tiny(kind, dir, { wings: BEAT[n - 1], y: [1.6, 0, -1.8, -.4][n - 1], h: [0, [.4, 0, -.4, 0][n - 1], [-3, 0, 3, 1][n - 1]], tl: [4, 0, -5, -1][n - 1] });
  if (kind === 'sparrow') return act === 'sit' ? [() => tiny(kind, dir), () => a({ look: [1.1, 0] }, () => tiny(kind, dir, { h: [1, -.2, 10] }))][n - 1]() : [() => tiny(kind, dir, { peck: 1, mood: 'down' }), () => tiny(kind, dir, { food, h: [0, -.4, 4] })][n - 1]();
  return (act === 'sit' ? [() => tiny(kind, dir), () => a({ blink: 1 }, () => tiny(kind, dir, { h: [0, .3, 0] })), () => a({ look: [1, -.2] }, () => tiny(kind, dir, { h: [.8, -.2, -13] })), () => tiny(kind, dir, { puff: 1.1, h: [0, .8, 0], tl: 8 })]
    : [() => tiny(kind, dir, { peck: .55 }), () => tiny(kind, dir, { peck: 1, mood: 'down' }), () => tiny(kind, dir, { peck: 1, mood: 'down', tl: -16, h: [.8, -.8, 6] }), () => tiny(kind, dir, { food, h: [0, -.5, 5] })])[n - 1]();
}
/** Маленькая птица. kind: crow, sparrow; action: sit, peck, fly (кадр 1 крылья вверх, 2 вниз). Рисуется ростом около 34. */
export function flyer(kind, action, dir, frame = 1) {
  const crow = kind === 'crow', c = crow ? CROW : SPAR, w = crow ? CROW2 : SPAR2, front = dir === 'f', fly = action === 'fly', peck = action === 'peck', up = fly && frame === 1, legs = crow ? HORN : pal('#f0b088', '#cf8a60', '#a5653f', '#4a2810'), m = peck ? 'down' : 'open';
  const flap = (sx) => up ? at(spread(w, 1.2, crow ? '#2f374e' : '#5f371a'), 0, 0, sx > 0 ? 8 : -2) : at(form([hull([[1.6, 1, 4.4, 4]]), ...[[-14, 12], [-32, 15], [-50, 15.6], [-68, 13]].map(([a, l]) => feather([[0, 0, 3], [Math.cos(a * RAD) * l * .6, -Math.sin(a * RAD) * l * .6, 3], [Math.cos(a * RAD) * l, -Math.sin(a * RAD) * l, 1.2]]))], w, { v: 1.3, join: 1 }) + ln([-24, -42, -60].map(a => `M${F(Math.cos(a * RAD) * 6)} ${F(-Math.sin(a * RAD) * 6)}L${F(Math.cos(a * RAD) * 12)} ${F(-Math.sin(a * RAD) * 12)}`).join(''), w.l, .5, .6), 0, 0, 0, 1.12);
  const head = () => {
    const tuft = crow ? form(tuftD(1, -6.6, [[50, 6, 1.5, -1], [78, 8, 1.7, -.6], [104, 7, 1.6, .8], [134, 5, 1.5, 1]]), c, { v: .6, o: .5 }) : form(tuftD(.6, -6.6, [[66, 3.6, 1.6], [104, 4, 1.7]]), c, { v: .5, o: .45 });
    if (!front) return tuft + form(hull([[0, 0, 8.2, 7.4]]), c, { v: 1.7, inner: crow ? '' : flat('M-9 -9L9 -9L8 0Q0 5 -8 0z', '#8f5429') }) + (crow ? ln('M-2.4 -1.6q.8 1.6 .2 3.2M2 -1.8q.6 1.6 0 3.2', c.s, .7, .8) : '');
    const e = gaze(-4.6, -1.2, 2.1, 2.7, { mood: m, w: .85, iris: crow ? '#3a3026' : '#5a3216' }) + gaze(3, -1.4, 2.5, 3.1, { mood: m, w: .9, iris: crow ? '#3a3026' : '#5a3216' });
    return tuft + form(hull([[0, 0, 8.4, 7.4], [-1.4, 1.4, 7.6, 6.2]]), c, { v: 1.6, inner: crow ? '' : flat(smooth([[-10, .6], [-5, 1], [-1.4, 3], [3.4, 1.4], [9, 1], [8, 9], [-8, 9]]), CREAM) }) + e + (crow ? ln('M-7.4 -4.8L-2.8 -3.4M.4 -3.8L6 -5.6', c.l, 1.5) : '') + soft(5.6, 2.6, 2, 1.5, '#ff8a6a', .5) + form(crow ? 'M.2 .2C-3 -1 -7.6 .4 -10.4 4.6C-7 5.4 -2.6 5.6 .4 4.4z' : 'M-.6 1.2C-2.6 .6 -5.2 1.6 -6.6 3.8C-4.6 4.6 -2.2 4.6 -.4 3.8z', crow ? HORN : SEED, { v: .8, o: .5, inner: ln(crow ? 'M-9.8 4.2Q-5 3.6 .4 3' : 'M-6 3.6Q-3.4 3.2 -.4 2.8', crow ? HORN.l : SEED.l, .5, .8) });
  };
  const tail = r => at(form([feather([[0, 0, 2.6], [7, .4, 2.6], [12.6, -.6, 1.4]]), feather([[0, 1.4, 2.4], [6, 3, 2.4], [11, 3, 1.4]])], w, { v: 1, join: 1 }), front ? 6 : 4, front ? -9 : -9, r), belly = front ? (crow ? soft(-4, -7, 7, 6, '#a3afc9', .7) : flat(smooth([[-12, -14], [-4, -13], [1, -8], [0, 0], [-10, 2]]), CREAM)) : '';
  const body = form(hull(front ? [[-1, -9, 9.4, 8.4], [3, -9.4, 8.4, 7.4]] : [[1.4, -9.2, 9.6, 8.6], [-2.4, -10.4, 8.6, 7.8]]), c, { v: 2, inner: belly });
  const claw = (x, y) => leg(x, y - 4, x, y, front, { c: legs, thick: .95 }), fold = front ? at(wing(w, .98, crow ? '#323a52' : '#e0b27c'), 2.4, -10.6, -6) : at(wing(w, .82, crow ? '#323a52' : '#e0b27c'), 6.4, -10.4, -14) + at(wing(w, .9, crow ? '#323a52' : '#e0b27c'), -6.4, -11, 18);
  const X = front ? -4 : -4.4, Y = front ? -20.4 : -21.4;
  if (fly) { const y = up ? -7 : -9.6, L = front ? at(flap(-1), -7, -13, 0, -1, 1) : '', R = at(flap(1), front ? 6 : 7, -13), tuck = front ? form([hull([[-.6, -1, 1.8, 1.3]]), hull([[4.4, -1.2, 1.8, 1.3]])], legs, { v: .4, o: .4 }) : ''; return rim(at(front ? tail(-8) + L + tuck + body + R + at(head(), X - .6, Y, up ? -3 : 3) : at(head(), X - .6, Y, up ? -3 : 3) + tuck + body + at(flap(-1), -7.4, -13.6, 0, -1, 1) + R + tail(6), 0, y), .8); }
  if (peck) return rim(front ? claw(-3, -1) + claw(3.4, 0) + at(tail(-30) + body + fold, 0, -2.6, -18) + at(head(), -11, -10.4, -26) : at(head(), -11, -14, -18) + claw(3.4, -1) + claw(-3, 0) + at(body + fold + tail(-26), 0, -2.6, -12), .8);
  return rim(front ? claw(-3, -1) + claw(3.4, 0) + at(tail(-6) + body + fold, 0, -2.6) + at(head(), X, Y - 2.6) : at(head(), X, Y - 2.6) + claw(3.4, -1) + claw(-3, 0) + at(body + fold + tail(14), 0, -2.6), .8);
}

// ------------------------------------------------------------ жаба
const TOAD = pal('#c6e07a', '#8fbb42', '#688f2a', '#2f4710', '#44611a', '#f0fcc4'), PALE = pal('#fdfbd8', '#eef0b4', '#cdd085', '#5e6a22', '#96a04a');
/**
 * Жаба числами: sac насколько надуто горло (0-1.2), mouth рот открыт, squat присела (0-1), fly 0-1 лапы вытянуты в прыжке,
 * tilt наклон, y высота над землёй, mood.
 */
export function frog(dir, { sac = 0, mouth = 0, squat = 0, fly = 0, tilt = 0, y = 0, mood = 'open', look = [-.2, 0] } = {}) {
  const front = dir === 'f', spots = list => list.map(([x, y, r]) => oval(x, y, r * 1.2, r, '#6f972e', .75) + oval(x - r * .3, y - r * .35, r * .4, r * .3, '#d6ec94', .8)).join(''), sq = 1 - squat * .16;
  const toes = (x, y, k = 1, r = 0) => at(form([[-3.6, -.2], [-1.4, .3], [1.2, .2]].map(([a, b]) => tube([[0, -1.6, 1.3], [a, b - .8, 1.05]], [1, 1], 3)), TOAD, { v: .5, join: 1 }), x, y, r, k);
  const thigh = (x, y, k = 1, mir = 1) => at(form(hull([[0, -5, 6.2, 5.2, -18], [2.4, -3.4, 5, 3.6]]), TOAD, { v: 1.3, inner: spots([[1, -7, 1.1], [3.6, -4.6, .9]]) }) + form(tube([[4, -1.8, 1.9], [-1, -1.6, 1.8], [-5, -1.4, 1.5]], [1, 1], 5), TOAD, { v: .7 }), x, y, 0, k * mir, k);
  const eyes = () => [[-6.4, -17, 3.9], [4.2, -17.6, 4.4]].map(([x, y, r]) => form(hull([[x, y, r, r]]), TOAD, { v: 1.1 }) + (front ? mood === 'open' ? LIVE.blink ? gaze(x - .3, y + .3, r * .66, r * .7, { mood: 'sleep', w: 1 }) : gaze(x - .3, y - .1, r * .74, r * .8, { mood: 'open', iris: '#b98a1c', w: .8, look }) : gaze(x - .3, y + .3, r * .66, r * .7, { mood, w: 1 }) : '')).join('');
  const body = front ? form(hull([[1, -7.4, 11.6, 7.4], [-1.4, -11.4, 10.4, 6]]), TOAD, { v: 2, inner: flat(smooth([[-14, -8.6], [-8, -6.4], [-1, -5.6], [6, -7], [9, -9.6], [8, 2], [-13, 2]]), PALE.m) + spots([[8.6, -11.4, 1.3], [10.6, -7.4, 1], [6.4, -14.4, .9]]) }) : form(hull([[1.4, -7.6, 11.8, 7.6], [-1.6, -11.6, 10.6, 6.4]]), TOAD, { v: 2, inner: spots([[-4, -12.6, 1.6], [2.4, -13.4, 1.3], [5.6, -9.4, 1.7], [-1.6, -7.6, 1.5], [-7.4, -8.4, 1.2], [9.4, -6.4, 1.1], [2, -4, 1.3]]) });
  const lips = !front ? '' : (mouth ? (() => { const q = `M-10.4 -11C-6 -9.6 3 -9.6 7.6 -11.4C6.4 ${F(-11 + 4.6 * mouth)} 2 ${F(-10.6 + 6.2 * mouth)} -2 ${F(-10.6 + 6 * mouth)}C-6 ${F(-10.6 + 5.8 * mouth)} -9.6 ${F(-11 + 4 * mouth)} -10.4 -11z`; return flat(q, '#9a3426') + (mouth > .5 ? oval(-1.6, -10.6 + 5.2 * mouth, 4 * mouth, 1.7 * mouth, '#f4907e') : '') + ln(q, TOAD.l, .7); })() : ln('M-11 -11.4Q-9.6 -9.8 -7 -9.2Q-1.6 -7.8 4.4 -9.4Q7.4 -10.4 8.4 -12', TOAD.l, .9)) + oval(-3, -12.4, .5, .4, TOAD.l, .8) + oval(-.8, -12.5, .5, .4, TOAD.l, .8) + soft(-9, -8.6, 2, 1.4, '#ff8a5a', .6) + soft(6.6, -8.8, 2.4, 1.6, '#ff8a5a', .6);
  const throat = !sac ? '' : front ? form(hull([[-2.2, -5.6 + sac, 4.6 + 4.4 * sac, 2.6 + 4 * sac]]), PALE, { v: 1 + sac, o: .55 }) + soft(-3 - 2 * sac, -6 - sac, 1.6 + 1.8 * sac, .8 + 1.2 * sac, '#ffffff', .9) + (sac > .6 ? ln(`M${F(-2.2 - 7 * sac)} -2.6q-1 -2 0 -4M${F(-2.2 + 7 * sac)} -2.4q1 -2 0 -4`, PALE.s, .7, .8) : '') : form(hull([[-6 - 4.4 * sac, -5.6, 3 + 2.4 * sac, 2.8 + 2.4 * sac]]), PALE, { v: 1.4 });
  // лапы: k = 0 поджаты под себя, 1 вытянуты назад и вперёд
  const L = (a, b) => a.map((p, i) => p.map((v, j) => v + (b[i][j] - v) * fly)), leg2 = (a, b, tr, back) => { const q = L(a, b), e = q[q.length - 1]; return form(tube(q, [1, 1], 7), TOAD, { v: 1.2 }) + toes(e[0] + .6, e[1] + 2, 1, tr * fly); };
  let s;
  if (fly > .05) s = front ? leg2([[8, -5, 4.4], [13, -1.6, 3.2], [9, .4, 2.4], [6, 1, 2]], [[8, -5, 4.4], [14.4, 0, 3], [10, 5, 2.2], [15, 9, 1.9]], 40) + leg2([[2, -4, 4], [5, -1, 3], [1.6, .8, 2.2], [-1, .8, 1.9]], [[2, -4, 4], [6.4, 3, 2.8], [2.4, 7, 2.1], [6, 10.6, 1.8]], 40) + form(tube(L([[-8, -5, 2.4], [-9, -1.6, 1.8]], [[-8, -5, 2.4], [-13.4, -3, 1.8]]), [1, 1], 4), TOAD, { v: .7 }) + toes(-9.4 - 4.6 * fly, -.6 - .8 * fly, .95, 24 * fly) + body + eyes() + lips + form(tube(L([[1.4, -5.4, 2.6], [2.4, -1.6, 1.9]], [[1, -3, 2.6], [-3.6, 0, 1.9]]), [1, 1], 4), TOAD, { v: .8 }) + toes(2.2 - 6.6 * fly, .4 + 1.2 * fly, .95, 20 * fly)
    : form(tube(L([[-8, -9, 2.4], [-10, -4, 1.8]], [[-8, -9, 2.4], [-14, -11, 1.8]]), [1, 1], 4), TOAD, { v: .7 }) + eyes() + body + leg2([[-5, -4, 4.2], [-9, -1, 3.2], [-6, .4, 2.4], [-9, .6, 1.9]], [[-5, -4, 4.2], [-9, 3, 2.9], [-3.4, 6, 2.1], [-6, 10.4, 1.8]], 30) + leg2([[8, -4, 4.4], [12.4, -1.4, 3.2], [9, .6, 2.4], [6, .8, 2]], [[8, -4, 4.4], [13, 2.4, 3], [8, 6, 2.2], [11.6, 10, 1.9]], 24);
  else s = front ? toes(-9.4, -1) + thigh(9.4, 0) + body + eyes() + lips + throat + form(tube([[1.4, -5.4, 2.6], [2.4, -1.6, 1.9]], [1, 1], 4), TOAD, { v: .8 }) + toes(2.2, .4) : (sac ? throat : '') + eyes() + body + thigh(-7.6, -.4, 1, -1) + thigh(9, 0);
  return rim(`<g transform="translate(0 ${F(-y)}) rotate(${F(tilt)}) scale(${F(1 + squat * .07)} ${F(sq)})">${s}</g>`);
}
/** Кадр жабы: sit, croak, jump по 4 кадра. */
export const filmToad = (act, dir, n) => ({
  sit: [() => frog(dir), () => live({ blink: 1 }, () => frog(dir)), () => frog(dir, { look: [1.1, 0] }), () => frog(dir, { sac: .16 })],
  croak: [() => frog(dir, { sac: .42 }), () => frog(dir, { sac: .85 }), () => frog(dir, { sac: 1.12, mouth: .42, look: [-.3, -.8] }), () => frog(dir, { sac: .58 })],
  jump: [() => frog(dir, { squat: 1, look: [-.4, -.6] }), () => frog(dir, { fly: .62, tilt: dir === 'f' ? 12 : 16, y: 5.4, mouth: .5 }), () => frog(dir, { fly: 1, tilt: dir === 'f' ? -10 : -6, y: 11.6, mouth: 1, mood: 'joy' }), () => frog(dir, { fly: .3, tilt: dir === 'f' ? -9 : -12, y: 2.4, mouth: .5 })],
})[act][n - 1]();
/** Жаба. action: sit, croak, jump, blink. */
export function toad(action, dir) {
  const front = dir === 'f', jump = action === 'jump', croak = action === 'croak', m = action === 'blink' ? 'sleep' : jump ? 'joy' : 'open';
  const spots = list => list.map(([x, y, r]) => oval(x, y, r * 1.2, r, '#6f972e', .75) + oval(x - r * .3, y - r * .35, r * .4, r * .3, '#d6ec94', .8)).join('');
  const toes = (x, y, k = 1, r = 0) => at(form([[-3.6, -.2], [-1.4, .3], [1.2, .2]].map(([a, b]) => tube([[0, -1.6, 1.3], [a, b - .8, 1.05]], [1, 1], 3)), TOAD, { v: .5, join: 1 }), x, y, r, k);
  const thigh = (x, y, k = 1, mir = 1) => at(form(hull([[0, -5, 6.2, 5.2, -18], [2.4, -3.4, 5, 3.6]]), TOAD, { v: 1.3, inner: spots([[1, -7, 1.1], [3.6, -4.6, .9]]) }) + form(tube([[4, -1.8, 1.9], [-1, -1.6, 1.8], [-5, -1.4, 1.5]], [1, 1], 5), TOAD, { v: .7 }), x, y, 0, k * mir, k);
  const eyes = () => [[-6.4, -17, 3.9], [4.2, -17.6, 4.4]].map(([x, y, r]) => form(hull([[x, y, r, r]]), TOAD, { v: 1.1 }) + (front ? m === 'open' ? gaze(x - .3, y - .1, r * .74, r * .8, { mood: 'open', iris: '#b98a1c', w: .8, look: [-.2, 0] }) : gaze(x - .3, y + .3, r * .66, r * .7, { mood: m, w: 1 }) : '')).join('');
  const body = front ? form(hull([[1, -7.4, 11.6, 7.4], [-1.4, -11.4, 10.4, 6]]), TOAD, { v: 2, inner: flat(smooth([[-14, -8.6], [-8, -6.4], [-1, -5.6], [6, -7], [9, -9.6], [8, 2], [-13, 2]]), PALE.m) + spots([[8.6, -11.4, 1.3], [10.6, -7.4, 1], [6.4, -14.4, .9]]) }) : form(hull([[1.4, -7.6, 11.8, 7.6], [-1.6, -11.6, 10.6, 6.4]]), TOAD, { v: 2, inner: spots([[-4, -12.6, 1.6], [2.4, -13.4, 1.3], [5.6, -9.4, 1.7], [-1.6, -7.6, 1.5], [-7.4, -8.4, 1.2], [9.4, -6.4, 1.1], [2, -4, 1.3]]) });
  const mouth = front ? (jump ? (() => { const q = 'M-10.4 -11C-6 -9 3 -9 7.6 -11.4C6.4 -6.6 2 -4.4 -2 -4.6C-6 -4.8 -9.6 -7 -10.4 -11z'; return flat(q, '#9a3426') + oval(-1.6, -5.4, 4, 1.7, '#f4907e') + ln(q, TOAD.l, .7); })() : ln('M-11 -11.4Q-9.6 -9.8 -7 -9.2Q-1.6 -7.8 4.4 -9.4Q7.4 -10.4 8.4 -12', TOAD.l, .9)) + oval(-3, -12.4, .5, .4, TOAD.l, .8) + oval(-.8, -12.5, .5, .4, TOAD.l, .8) + soft(-9, -8.6, 2, 1.4, '#ff8a5a', .6) + soft(6.6, -8.8, 2.4, 1.6, '#ff8a5a', .6) : '';
  const sac = croak && front ? form(hull([[-2.4, -4.6, 9, 6.6]]), PALE, { v: 2, o: .55 }) + soft(-5, -7, 3.4, 2, '#ffffff', .9) + ln('M-9.4 -2.6q-1 -2 0 -4M5 -2.4q1 -2 0 -4', PALE.s, .7, .8) : '';
  const back = croak && !front ? form(hull([[-10.4, -5.6, 5.4, 5.2]]), PALE, { v: 1.4 }) : '';
  if (jump) return rim(front ? at(form(tube([[8, -5, 4.4], [14.4, 0, 3], [10, 5, 2.2], [15, 9, 1.9]], [1, 1], 7), TOAD, { v: 1.2 }) + toes(15.6, 11, 1, 40) + form(tube([[2, -4, 4], [6.4, 3, 2.8], [2.4, 7, 2.1], [6, 10.6, 1.8]], [1, 1], 7), TOAD, { v: 1.2 }) + toes(6.6, 12.6, 1, 40) + form(tube([[-8, -5, 2.4], [-13.4, -3, 1.8]], [1, 1], 4), TOAD, { v: .7 }) + toes(-14, -1.4, .9, 24) + body + eyes() + mouth + form(tube([[1, -3, 2.6], [-3.6, 0, 1.9]], [1, 1], 4), TOAD, { v: .8 }) + toes(-4.4, 1.6, .95, 20), 0, -10, -12)
    : at(form(tube([[-8, -9, 2.4], [-14, -11, 1.8]], [1, 1], 4), TOAD, { v: .7 }) + eyes() + body + form(tube([[-5, -4, 4.2], [-9, 3, 2.9], [-3.4, 6, 2.1], [-6, 10.4, 1.8]], [1, 1], 7), TOAD, { v: 1.2 }) + toes(-6, 12.4, 1, 30) + form(tube([[8, -4, 4.4], [13, 2.4, 3], [8, 6, 2.2], [11.6, 10, 1.9]], [1, 1], 7), TOAD, { v: 1.2 }) + toes(11.6, 12, 1, 24), 0, -10, -8));
  return rim(front ? toes(-9.4, -1) + thigh(9.4, 0) + body + eyes() + mouth + sac + form(tube([[1.4, -5.4, 2.6], [2.4, -1.6, 1.9]], [1, 1], 4), TOAD, { v: .8 }) + toes(2.2, .4) : back + eyes() + body + thigh(-7.6, -.4, 1, -1) + thigh(9, 0));
}
