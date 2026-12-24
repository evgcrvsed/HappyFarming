// Четвероногие: общий скелет и позы, у каждого зверя своя голова, хвост, окрас.
// Лицом зверь смотрит в левый нижний угол, спиной в левый верхний. Ближний к зрителю бок левый.
import { smooth, darken, lighten, mix } from './lib.mjs';
import { form, flat, ln, soft, oval, at, spine, tubeOf, tube, hull, rim, tone, F, RAD, uid, LIVE } from './living-kit.mjs';

// ------------------------------------------------------------ общее
/** Блестящий глаз зверя. mood: open, joy, sleep, down (смотрит вниз, жуёт). */
export function gaze(x, y, rx, ry, { mood = 'open', iris = '#6d3c1c', lash = 0, look = [-.25, .1], white = true, w = .95 } = {}) {
  const lid = '#2c170c';
  if (LIVE.look) look = LIVE.look;
  if (LIVE.awake && mood === 'joy') mood = 'open';
  if (LIVE.blink && mood !== 'joy') mood = 'sleep';
  else if (LIVE.half && mood === 'sleep') { mood = 'open'; y += ry * .36; ry *= .56; look = [look[0], .5]; }
  if (mood === 'joy') return ln(`M${F(x - rx * 1.1)} ${F(y + ry * .4)}Q${F(x)} ${F(y - ry * .95)} ${F(x + rx * 1.1)} ${F(y + ry * .4)}`, lid, w * 1.25);
  if (mood === 'sleep') return ln(`M${F(x - rx * 1.1)} ${F(y)}Q${F(x)} ${F(y + ry * .85)} ${F(x + rx * 1.1)} ${F(y)}`, lid, w * 1.15) + (lash ? ln(`M${F(x + lash * rx * .8)} ${F(y + ry * .32)}l${F(lash * rx * .55)} ${F(ry * .3)}`, lid, w * .7) : '');
  const id = uid(), ix = x + look[0] * rx * .35, iy = y + (mood === 'down' ? ry * .16 : look[1] * ry * .3);
  return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a0d07"/><stop offset=".55" stop-color="${darken(iris, .45)}"/><stop offset="1" stop-color="${lighten(iris, .25)}"/></linearGradient><clipPath id="${id}c"><ellipse cx="${F(x)}" cy="${F(y)}" rx="${F(rx)}" ry="${F(ry)}"/></clipPath></defs>` +
    `<ellipse cx="${F(x)}" cy="${F(y)}" rx="${F(rx)}" ry="${F(ry)}" fill="${white ? '#fffdf6' : '#1a0d07'}" stroke="${lid}" stroke-width="${F(w * .7)}"/><g clip-path="url(#${id}c)"><ellipse cx="${F(ix)}" cy="${F(iy)}" rx="${F(rx * .9)}" ry="${F(ry * .94)}" fill="url(#${id})"/></g>` +
    oval(ix - rx * .28, iy - ry * .36, rx * .36, ry * .3, '#fff') + oval(ix + rx * .34, iy + ry * .4, rx * .17, ry * .15, '#fff', .85) +
    ln(`M${F(x - rx * 1.08)} ${F(y - ry * .25)}Q${F(x - rx * .7)} ${F(y - ry * 1.14)} ${F(x)} ${F(y - ry * 1.1)}Q${F(x + rx * .72)} ${F(y - ry * 1.12)} ${F(x + rx * 1.08)} ${F(y - ry * .25)}`, lid, w) +
    (lash ? ln(`M${F(x + lash * rx * .95)} ${F(y - ry * .5)}l${F(lash * rx * .5)} ${F(-ry * .28)}M${F(x + lash * rx * 1.05)} ${F(y - ry * .15)}l${F(lash * rx * .5)} ${F(-ry * .04)}`, lid, w * .65) : '');
}
/** Травинки во рту. */
export const nibble = (x, y, k = 1) => at(ln('M0 0Q-3 1.4 -5.4 .4M.4 .4Q-2 3 -5 3.4M1 .6Q0 3.4 -2.4 5.2', '#2f6b18', 1.9) + ln('M0 0Q-3 1.4 -5.4 .4M.4 .4Q-2 3 -5 3.4M1 .6Q0 3.4 -2.4 5.2', '#7cc23c', 1), x, y, 0, k);
/** Улыбка: рот открыт, когда зверь радуется. */
export function smile(x, y, w, mood, c = '#6b2c1c') {
  if (mood === 'joy') { const d = `M${F(x - w)} ${F(y - .4)}Q${F(x)} ${F(y + w * .35)} ${F(x + w)} ${F(y - .6)}Q${F(x + w * .7)} ${F(y + w * 1.05)} ${F(x)} ${F(y + w * 1.05)}Q${F(x - w * .8)} ${F(y + w * 1.05)} ${F(x - w)} ${F(y - .4)}z`; return flat(d, '#8a2e22') + oval(x, y + w * .82, w * .5, w * .26, '#f07f70') + ln(d, c, .6); }
  return ln(`M${F(x - w)} ${F(y - .4)}Q${F(x)} ${F(y + w * .62)} ${F(x + w)} ${F(y - .7)}`, c, .8);
}
/** Клочок шерсти, хвостика, чёлки: острые завитки из точки. */
export const tuftD = (x, y, list) => list.map(([a, l, w, b = 0]) => { const c = Math.cos(a * RAD), s = -Math.sin(a * RAD), nx = -s, ny = c; return `M${F(x + nx * w)} ${F(y + ny * w)}Q${F(x + c * l * .55 + nx * (w + b))} ${F(y + s * l * .55 + ny * (w + b))} ${F(x + c * l)} ${F(y + s * l)}Q${F(x + c * l * .5 + nx * (b - w))} ${F(y + s * l * .5 + ny * (b - w))} ${F(x - nx * w)} ${F(y - ny * w)}z`; });
/** Пушистый край: волнистый контур вокруг эллипса, n зубцов. */
export function fluffy(x, y, rx, ry, n, amp, rot = 0, sharp = .5) {
  let d = '';
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2 + rot, b = (i + .5) / n * Math.PI * 2 + rot, p = [x + Math.cos(a) * rx, y + Math.sin(a) * ry], m = [x + Math.cos(b - .5 / n) * (rx + amp), y + Math.sin(b - .5 / n) * (ry + amp)], q = [x + Math.cos(a + (1 / n) * Math.PI * 2) * rx, y + Math.sin(a + (1 / n) * Math.PI * 2) * ry];
    if (!i) d = `M${F(p[0])} ${F(p[1])}`;
    if (i < n) d += `Q${F(m[0] + (m[0] - x) * .04 * sharp)} ${F(m[1] + (m[1] - y) * .04 * sharp)} ${F(q[0])} ${F(q[1])}`;
  }
  return d + 'z';
}
export const horn = (d, c = '#e9d6ae') => form(d, c, { v: .7, o: .5 });
/** Копыто или лапа в конце ноги: низ в (0,0). */
export const hoof = (r, c, dir) => form(`M${F(-r * 1.05)} -3.4L${F(r * .95)} -3.4C${F(r * 1.1)} -2 ${F(r * 1.2)} -.9 ${F(r * 1.15)} -.2C${F(r * .5)} .35 ${F(-r * .7)} .35 ${F(-r * 1.35)} -.2C${F(-r * 1.4)} -1.2 ${F(-r * 1.15)} -2.4 ${F(-r * 1.05)} -3.4z`, c, { v: .6, o: .45 }) + (dir === 'f' ? ln(`M${F(-r * .25)} -2.4L${F(-r * .35)} -.1`, c.l || darken(c, .5), .45, .8) : '');
export const paw = (r, c, dir) => form(`M${F(-r * 1.1)} -3C${F(-r * 1.9)} -2.6 ${F(-r * 1.95)} -.1 ${F(-r * 1.2)} 0L${F(r * .9)} 0C${F(r * 1.5)} -.3 ${F(r * 1.3)} -2.6 ${F(r)} -3z`, c, { v: .7, o: .45 }) + (dir === 'f' ? ln(`M${F(-r * 1.05)} -1.5l-.1 1.2M${F(-r * .35)} -1.5l0 1.2`, c.l || darken(c, .5), .45, .8) : '');

/** Мягкая лапка-варежка поверх конца ноги. */
const mitt = (x, y, r, c, front, rot) => at(form(hull(front ? [[-.8, -2, r * 1.22, 2.1], [.2, -2.6, r * 1.04, 2.4]] : [[-.2, -2.2, r * 1.1, 2.3]]), c, { v: .8, o: .5, inner: front ? ln(`M${F(-r * .9)} -1.9l-.1 1.5M${F(-r * .2)} -1.8l0 1.6`, tone(c).l, .5, .75) : '' }), x, y, rot);

// ------------------------------------------------------------ скелет и позы
/** Шаг: сдвиги ног вперёд и вверх в долях шага. Ноги идут по диагонали. */
const GAIT = { stand: {}, eat: {}, step1: { FL: [1, .28], RR: [.85, .22], FR: [-.9, 0], RL: [-.95, 0] }, step2: { FL: [-.9, 0], RR: [-.95, 0], FR: [1, .28], RL: [.85, .22] }, happy: { FL: [.75, .85] } };

/**
 * Четвероногое. S - описание зверя, pose: stand, step1, step2, eat, happy, sleep; dir: f, b.
 * S.a и S.b - полудлина и полуширина между ногами, S.body - шары тела [вперёд, вверх, rx, ry], S.neck - шея [вперёд, вверх, r],
 * S.head(dir, mood), S.pos(pose, dir) -> [x, y, поворот головы], S.tail(dir, pose), S.marks(dir, pose) - окрас в координатах экрана.
 * P - числовая поза для кадров: legs { FL: [вперёд, вверх, наклон ступни], ... } в долях шага, bob тело вверх, lift весь зверь над землёй,
 * head [x, y, поворот], mood лицо, eat насколько опущена шея (0-1), tail поворот хвоста, breath вдох (1 - как есть).
 */
export function quad(S, pose, dir, P = null) {
  const front = dir === 'f', th = (S.yaw || 50) * RAD, si = Math.sin(th), co = Math.cos(th), T = S.tilt || .33, lie = pose === 'sleep', low = (co * S.a + si * S.b) * T;
  const V = front ? (f, l, u) => [-si * f + co * l, (co * f + si * l) * T - u - low] : (f, l, u) => [-si * f - co * l, (-co * f + si * l) * T - u - low];
  const bob = P ? P.bob || 0 : { step1: -.5, step2: .4, happy: 1.2 }[pose] || 0, drop = lie ? S.lie : -bob, G = P ? P.legs || {} : GAIT[pose] || {}, st = S.step || 4.4, c = S.color, t = tone(c), far = S.far || { ...t, h: t.m, m: mix(t.m, t.s, .7), s: darken(t.s, .12) };
  const legs = {}, [r0, r1, r2] = S.leg, mk = S.foot === 'paw' ? paw : hoof, stub = S.foot === 'stub' || S.foot === 'mitt', fh = stub ? S.leg[2] * .82 : S.foot === 'paw' ? 1.7 : 2.5, L = [];
  for (const [n, f, l] of [['FL', S.a, S.b], ['FR', S.a, -S.b], ['RL', -S.a, S.b], ['RR', -S.a, -S.b]]) {
    if (lie) continue;
    const [df, up, tip] = G[n] || [0, 0], hind = n[0] === 'R', k = front || P || !(pose === 'happy') ? 1 : .6, lf = up * k * st * (S.lift || 1), top = V(f + (hind ? 1 : -1), l * .8, S.legTop + bob), foot = V(f + df * st, l, lf), mid = V(f + df * st * .45 + (hind ? -.9 : .7) + (P ? up * 5 : pose === 'happy' && up ? 3 * k : 0), l, S.legTop * .46 + lf * .7);
    const s = spine([[...top, r0], [...mid, r1], [foot[0], foot[1] - fh, r2]], 7), tilt = tip ?? (up > .5 ? -24 * k : df < 0 ? -8 : 0);
    legs[n] = { s, d: tubeOf(s, [1, stub ? 1 : 0]), foot: stub ? '' : at(mk(r2, S.hoof || c, dir), foot[0], foot[1], tilt), sock: S.foot === 'mitt' ? mitt(foot[0], foot[1], r2, S.hoof || c, front, tilt * .5) : stub ? (front || n === 'FL' ? [-.62, 0, .62].map(q => form(hull([[foot[0] + (q - (front ? .2 : 0)) * r2, foot[1] - 1.1 + Math.abs(q) * -.7, 1, .9]]), '#fbeec8', { v: 0, o: .35 })).join('') : '') : S.sock && !S.sock.skip?.includes(n) ? form(tubeOf(s.slice(S.sock.from || 9), [0, 0]), S.sock.c || S.sock, { v: .7, o: 0 }) : '' };
  }
  // край ноги, продолженный вверх по телу: видно, где кончается нога
  const edge = (n, side, a = 8, b = 2) => { const s = legs[n]?.s, p = []; if (!s) return ''; for (let i = a; i >= b; i--) { const q = s[i - 1] || s[i], w = s[i + 1] || s[i], l = Math.hypot(w[0] - q[0], w[1] - q[1]) || 1; p.push([s[i][0] + side * (w[1] - q[1]) / l * s[i][2], s[i][1] - side * (w[0] - q[0]) / l * s[i][2]]); } return ln('M' + p.map(q => F(q[0]) + ' ' + F(q[1])).join('L'), t.l, .55, .5); };
  const parts = S.body.map(([f, u, rx, ry]) => { const p = V(f, 0, u - drop); const br = P?.breath ?? 1; return [p[0], p[1] - (lie ? ry * .92 * (br - 1) * .8 : 0), rx * (1 + (br - 1) * .4), (lie ? ry * .92 : ry) * br, S.slant ? (front ? -S.slant : S.slant) : 0]; }), body = hull(parts);
  const [hx, hy, hr = 0] = P?.head || S.pos(pose, dir), mood = P?.mood ?? ({ eat: 'down', happy: 'joy', sleep: 'sleep' }[pose] || 'open'), np = front ? S.nape || [3, 2, 6] : S.napeB || [2, 4, 6];
  const dip = (P?.eat != null ? (S.eatDrop ?? 9) * P.eat : pose === 'eat' ? S.eatDrop ?? 9 : lie ? S.sleepDrop || 0 : 0) / Math.max(1, (S.neck?.length || 2) - 1);   // шея опускается вместе с головой
  const neckPts = S.neck && [...S.neck.map(([f, u, r], i) => [...V(f + (dip ? 1.5 * i : 0), 0, u - drop - dip * i), r]), [hx + np[0], hy + np[1], np[2]]], neck = neckPts ? neckPts.slice(1).map((p, i) => hull([[...neckPts[i]], [...p]])) : [];
  const top = Math.min(...parts.map(p => p[1] - p[3])), o = { v: S.v || 2.2, sa: .4, ha: .42, join: 1, box: [-S.a * 2, top, S.a * 2, lie ? 4 : 1] }, C = V(0, 0, S.body[0][1] - drop), marks = S.marks ? S.marks(dir, pose, C, V, neckPts) : '';
  const add = (z, x) => x && L.push([z, x]), near = front ? ['RL', 'FL'] : ['FL', 'RR', 'RL'], back = front ? ['RR', 'FR'] : ['FR'], over = legs => legs.map(n => legs_(n).sock).join(''), legs_ = n => legs[n] || { d: '', foot: '', sock: '' };
  if (!lie) { for (const n of back) add(front ? 1 : 1.5, legs[n].foot + form(legs[n].d, far, { ...o, box: undefined }) + legs[n].sock); for (const n of near) add(2, legs[n].foot); } else add(2, S.folded(dir, V));
  add(3, form([body, ...neck, ...(lie ? [] : near.map(n => legs[n].d))], c, { ...o, inner: marks }) + (lie ? '' : over(near)) + (front ? edge('RL', -1) + edge('FL', 1, 7, 3) : edge('RL', 1) + edge('FL', 1, 7, 3)) + (S.crease ? S.crease(dir, V, pose) : ''));
  if (lie && S.foldedTop) add(4, S.foldedTop(dir, V));
  if (S.cover) add(S.coverZ || 3.4, S.cover(dir, pose, V, drop));
  const root = V(-S.a - 4, 0, S.tailU - drop), tail0 = S.tail(dir, pose, root), tail = P?.tail && tail0 ? `<g transform="rotate(${F(P.tail)} ${F(root[0])} ${F(root[1])})">${tail0}</g>` : tail0, head = at(S.head(dir, mood, pose), hx, hy, hr);
  if (front) { add(0, tail); if (S.collar) add(4.5, S.collar(dir, pose, [hx, hy], V)); if (S.maneF) add(S.maneFz || 3.5, S.maneF(pose, [hx, hy, hr], neckPts)); add(5, head); } else { add(S.headOver && pose !== 'eat' ? S.headOver : 1, head); if (S.maneB) add(4.4, S.maneB(pose, [hx, hy, hr], neckPts)); add(4.6, tail); }
  const all = rim(L.sort((x, y) => x[0] - y[0]).map(x => x[1]).join(''));
  return P?.lift ? at(all, 0, -P.lift) : all;
}
/** Подогнутые ноги лежащего зверя: передняя вытянута вперёд, задняя сложена у бедра. */
export const lying = (S, c, hoofC, { r = S.leg[2] + .3 } = {}) => (dir, V) => {
  const p = (f, l, u) => V(f, l, u), t = (a, b, rr) => form(tube([[...a, rr], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - .4, rr], [...b, rr * .92]], [1, 1], 5), c, { v: 1.2 });
  if (dir === 'f') { const a = p(S.a - 2, S.b * .7, 3), b = p(S.a + 6.5, S.b * .9, 1.8); return at(form(hull([[0, 0, r * 1.05, r * .95]]), hoofC, { v: .5, o: .45 }), b[0] - r * .9, b[1] + .5) + t(a, b, r); }
  const a = p(S.a - 1, S.b * .8, 3), b = p(S.a + 5, S.b * 1.1, 2); return at(form(hull([[0, 0, r, r * .9]]), hoofC, { v: .5, o: .45 }), b[0] - r * .8, b[1]) + t(a, b, r);
};
export const haunch = (S, c, hoofC, k = 1) => (dir, V) => {
  const h = V(-S.a + 1.5, S.b + 1.5, S.lieHaunch || 6), foot = V(-S.a + (dir === 'f' ? 7 : 6), S.b + 3, 1.6), r = S.leg[2] + .4;
  return at(form(hull([[0, 0, r * 1.05, r * .85]]), hoofC, { v: .5, o: .45 }), foot[0] - r * 1.1, foot[1] + .3) + form([hull([[h[0], h[1], 7.4 * k, 6.4 * k]]), tube([[h[0] + 1, h[1] + 3.4 * k, r], [foot[0], foot[1], r]], [1, 1], 4)], c, { v: 1.7 });
};

// ------------------------------------------------------------ корова
export const WHITE = { h: '#ffffff', m: '#fbf6ec', s: '#d9cdbb', l: '#4a2f1d', sh: '#8f7a66', hl: '#ffffff' };
export const INK = { h: '#5b4f49', m: '#352b28', s: '#231b19', l: '#15100e', sh: '#0f0b09', hl: '#a09088' };
export const PINK = { h: '#ffd9c8', m: '#f7b39e', s: '#dc8b78', l: '#8a4436', sh: '#b05c4c', hl: '#fff0e8' };
export const HOOF = { h: '#8b7466', m: '#5e4a3f', s: '#43332a', l: '#241812', sh: '#1e130d', hl: '#c4ae9f' };
const cow = {
  a: 9.6, b: 5, body: [[7.6, 24.6, 12.4, 12], [0, 23.6, 13, 12.6], [-8.4, 25, 12.8, 12.6]], leg: [5, 4.2, 3.7], legTop: 17, step: 4.8, color: WHITE, hoof: HOOF, far: { ...WHITE, h: '#e9dfd0', m: '#d6c9b6', s: '#b9a993' }, tailU: 30, lie: 12,
  pos: (p, d) => d === 'f' ? { eat: [-19, -14.4, -10], happy: [-13.4, -36.6, 5], sleep: [-17.6, -15, -4], step1: [-13.4, -34.6, -2], step2: [-13, -35.6, 1] }[p] || [-13, -35.4, 0]
    : { eat: [-21.6, -20.4, -8], happy: [-12.6, -38, 5], sleep: [-13.4, -21, -4], step1: [-12.6, -36.4, -2], step2: [-12.2, -37.2, 1] }[p] || [-12.2, -37, 0],
  marks: (d, p, [x, y]) => flat(d === 'f' ? smooth([[x + 1, y - 15], [x + 9, y - 16], [x + 13, y - 9], [x + 8, y - 3], [x + 1.6, y - 5], [x - 1.6, y - 10]]) : smooth([[x - 7, y - 16], [x + 1, y - 17], [x + 4.6, y - 10], [x - .4, y - 4.6], [x - 6.6, y - 6]]), INK.m) +
    flat(d === 'f' ? smooth([[x + 13, y + 1], [x + 21, y - 4], [x + 22, y + 7], [x + 15, y + 9]]) : smooth([[x + 8, y - 6], [x + 16, y - 9], [x + 22, y - 1], [x + 17, y + 6], [x + 9.6, y + 4]]), INK.m) + flat(d === 'f' ? smooth([[x - 5, y + 4], [x + 1.6, y + 3], [x + 3.4, y + 9], [x - 3, y + 11]]) : smooth([[x - 17, y - 1], [x - 10, y - 1], [x - 9.6, y + 6], [x - 16, y + 7]]), INK.m),
  tail: (d, p, [x, y]) => {
    const up = p === 'happy', sl = p === 'sleep', sw = p === 'step1' ? -1.6 : p === 'step2' ? 1.8 : 0;
    const pts = d === 'f' ? (sl ? [[x + 1, y + 2], [x + 6, y + 6], [x + 4, y + 11.6]] : up ? [[x, y], [x + 7, y - 6], [x + 9, y - 13]] : [[x, y], [x + 5.4, y + 3], [x + 6 + sw, y + 13]]) : (sl ? [[x - 1, y + 2], [x + 7, y + 7], [x + 1, y + 13]] : up ? [[x - 1, y - 1], [x + 3, y - 8], [x - 2, y - 14]] : [[x - 2, y - 1], [x + 1, y + 4], [x - .6 + sw, y + 13]]);
    const e = pts[2]; return form(tuftD(e[0], e[1] - 1, up ? [[70, 8, 2], [100, 9, 2.2], [130, 7.6, 2]] : [[-70, 8, 2], [-95, 9, 2.3], [-120, 7.6, 2]]), INK, { v: .8, o: .5 }) + form(tube(pts.map((q, i) => [...q, [1.9, 1.5, 1.4][i]]), [1, 1], 7), WHITE, { v: .7, o: .5 });
  },
  crease: (d, V, p) => p === 'sleep' ? '' : d === 'b' ? (q => form(smooth([[q[0] - 4.4, q[1] - 1], [q[0] + 4.4, q[1] - 1], [q[0] + 3.4, q[1] + 3.4], [q[0], q[1] + 4.6], [q[0] - 3.4, q[1] + 3.4]]), PINK, { v: .8, o: .45 }) + ln(`M${F(q[0] - 1.6)} ${F(q[1] + 4)}l-.2 1.6M${F(q[0] + 1.8)} ${F(q[1] + 4)}l.2 1.6`, PINK.l, 1))(V(-8.6, 0, 12.6)) : '',
  collar: (d, p, [x, y]) => p === 'eat' || p === 'sleep' ? '' : at(form('M-1 -2.6L12.6 -3.6L12.6 -.2C8 2.2 3 2.2 -1 .8z', { h: '#f2705c', m: '#d9382e', s: '#a4231f', l: '#5e1410', sh: '#6a1512', hl: '#ffc0ae' }, { v: .6, o: .5 }) + form('M2.6 2.4C2.8 -.6 7.6 -.6 7.8 2.4L8.8 6.4C7 7.8 3.4 7.8 1.6 6.4z', '#f2bd3f', { v: .9, o: .5 }) + oval(5.2, 7.6, 1.2, .9, '#7a4a10') + oval(4, 3, .7, 1.4, '#fff6cc', .9, 12), x - 2, y + 13.4),
  head: (d, m) => {
    const earD = 'M0 0C4 -5.4 11 -6 12.4 -2.4C13 2 5.4 5 .4 3.4z';
    if (d === 'b') return at(form(earD, INK, { v: .9 }), 9, -5.4, -8) + at(form(earD, INK, { v: .9 }), -9, -5.4, 8, -1, 1) + horn('M-7.4 -9.6C-9.8 -12.4 -9.6 -16.4 -7.2 -18.4C-6.6 -15.4 -5 -13 -2.6 -11z') + horn('M7.4 -9.6C9.8 -12.4 9.6 -16.4 7.2 -18.4C6.6 -15.4 5 -13 2.6 -11z') +
      form(smooth([[-10.6, -6], [-5.6, -11.4], [1, -12.6], [7, -10.8], [11, -5], [11.4, 3], [7, 10], [-6, 10.6], [-11, 4]]), WHITE, { v: 1.8, inner: flat(smooth([[-14, -8], [-6, -14], [1, -13], [.6, -5], [-3, 3], [-12, 5]]), INK.m) + flat(smooth([[8, -9], [14, -6], [13, 5], [8.4, 2]]), INK.m) }) + form(tuftD(.6, -10.4, [[200, 5.4, 1.8, 1], [240, 6.4, 2], [275, 6.8, 2], [310, 6, 1.9, -1]]), INK, { v: .6, o: .45 });
    const sl = m === 'sleep' ? 14 : 0;
    return at(form(earD, INK, { v: .9, inner: at(flat('M2 .4C5 -2.6 9 -3 10 -1C9.6 1.4 5 2.6 2.4 2z', PINK.m), 0, 0) }), -9.4, -5, 6 - sl, -.86, 1) + horn('M-7.6 -9C-10.4 -12 -10.2 -16.4 -7.6 -18.6C-7 -15.4 -5.4 -12.6 -3 -10.8z') + horn('M6.4 -10C9.2 -12.8 9.6 -16.8 7.6 -19.2C6.2 -16.2 4.4 -13.6 1.8 -11.8z') +
      at(form(earD, INK, { v: 1, inner: flat('M2 .4C5 -2.8 9.6 -3.2 10.6 -1.2C10 1.6 5 2.8 2.4 2.2z', PINK.m) }), 9.6, -5.6, -6 + sl - LIVE.ear) +
      form(smooth([[-10.8, -6], [-6, -11.2], [1.6, -12.4], [8.6, -9.8], [11.8, -2.4], [10.6, 6], [5, 12], [-6, 12.6], [-11.8, 5.4], [-12, -1]]), WHITE, { v: 1.9, inner: flat(smooth([[1.4, -14], [10, -13], [14, -3], [10, 3.6], [4, 4], [.4, -1], [-1, -8]]), INK.m) + flat(smooth([[-14, -8], [-9, -9], [-10.4, -2], [-14, 1]]), INK.m) }) +
      form(tuftD(-1, -10.6, [[215, 6.4, 2, 1], [250, 7.4, 2.2], [285, 6.6, 2, -1]]), INK, { v: .6, o: .45 }) + gaze(-7.4, -1.8, 2.5, 3.4, { mood: m, lash: -1 }) + gaze(4.6, -2, 2.8, 3.6, { mood: m, lash: 1 }) +
      form(smooth([[-14.2, 7.6], [-11, 3], [-3.6, 1.8], [4, 3.2], [7.6, 8], [5, 13], [-3, 15.2], [-11.4, 13.4]]), PINK, { v: 1.6 }) + oval(-8.8, 6.6, 1.2, 1.5, '#8a4436', .9, 16) + oval(.2, 6.4, 1.3, 1.6, '#8a4436', .9, -16) + (m === 'down' ? smile(-4, 11, 4, 'open') + nibble(-8, 12.6) : smile(-3.8, 10.6, 5, m)) + (m === 'joy' ? '' : soft(9.6, 4.6, 2.6, 2, '#ff8a72', .5));
  },
};
cow.folded = (d, V) => d === 'f' ? '' : lying(cow, WHITE, HOOF)(d, V);
cow.foldedTop = (d, V) => (d === 'f' ? lying(cow, WHITE, HOOF)(d, V) : '') + haunch(cow, WHITE, HOOF, 1)(d, V);

// ------------------------------------------------------------ свинья
const PIG = { h: '#ffe0d0', m: '#f9bfa8', s: '#e39a84', l: '#8f4c3c', sh: '#bd6a58', hl: '#fff4ec' }, PIG2 = { h: '#ffcfbc', m: '#f3a48e', s: '#d9826e', l: '#8f4c3c', sh: '#a95746', hl: '#ffe8de' };
const pig = {
  a: 7.6, b: 4.8, body: [[6, 17, 12.4, 11.6], [-1, 17, 13.4, 12.6], [-7, 17.6, 12.6, 12]], leg: [4.4, 3.8, 3.3], legTop: 11, step: 3.8, color: PIG, hoof: { h: '#c98f7c', m: '#a06553', s: '#7d4a3b', l: '#4a2419', sh: '#46221a', hl: '#efc4b4' }, tailU: 20, lie: 5.6, lieHaunch: 5,
  pos: (p, d) => d === 'f' ? { eat: [-15.4, -9.6, -10], happy: [-10.4, -26, 6], sleep: [-13.4, -11.6, -3], step1: [-10.8, -23.6, -2], step2: [-10.4, -24.6, 1] }[p] || [-10.4, -24.4, 0]
    : { eat: [-17, -14.6, -8], happy: [-11.4, -26.4, 5], sleep: [-12.4, -16.6, -3], step1: [-11.6, -24, -2], step2: [-11.2, -24.8, 1] }[p] || [-11.2, -24.6, 0],
  marks: (d, p, [x, y]) => soft(x + (d === 'b' ? 8 : -2), y - 5, 9, 6, '#fff0e8', .55),
  tail: (d, p, [x, y]) => { const q = d === 'f' ? [x + 1.6, y] : [x - 2, y - .4], s = `M${F(q[0])} ${F(q[1])}c2.6 -3.4 6.4 -2 5 .8c-1.4 2.4 -4.4 .6 -2.6 -1.8c1.6 -2 4.8 -2.6 6 -.6`; return at(ln(s, PIG.l, 2.9) + ln(s, PIG.m, 1.8) + ln(s, PIG.h, .6, .9), 0, 0); },
  head: (d, m) => {
    if (d === 'b') return form(smooth([[-11.4, -4], [-6, -10.4], [1, -11.6], [7.6, -9.6], [11.8, -3], [11, 6], [0, 11], [-10.6, 6]]), PIG, { v: 1.8 }) + form('M-9.6 -6.4C-11.6 -11.4 -9.6 -15.4 -6.6 -16.4C-3.6 -15 -2 -11 -2.6 -7.4C-4.4 -5.4 -7.6 -5 -9.6 -6.4z', PIG2, { v: 1 }) + form('M3.6 -7.8C3.4 -12.4 6 -16.2 9.4 -16.4C12 -14 12.6 -9.6 10.8 -5.8C8.4 -5 5.4 -5.8 3.6 -7.8z', PIG2, { v: 1 });
    const e = m === 'joy' ? -8 : m === 'sleep' ? 10 : 0;
    return form(smooth([[-11.8, -4], [-7, -10.2], [1, -11.8], [8.4, -9.4], [12.4, -2.4], [11.6, 5.4], [5, 11], [-5, 11.2], [-11.6, 5.6]]), PIG, { v: 1.9 }) + soft(-9.8, 4.6, 2.8, 2.2, '#ff7f68', .55) + soft(7.4, 4.8, 3.4, 2.4, '#ff7f68', .55) +
      at(form('M-3.4 1.6C-6 -2.6 -5.4 -8.4 -2.4 -10C1.4 -9 5 -3.4 4.4 2.8C2.6 5.2 -1.4 4.8 -3.4 1.6z', PIG2, { v: 1.1, inner: flat('M-1.8 1.4C-3.4 -2 -3 -5.6 -1.6 -7C1 -5.4 3 -1.6 2.6 2.4z', '#e8907c', .75) }), -8.4, -8.4, -34 - e, .8) + at(form('M4.4 1.6C6.6 -2.8 5.4 -8.6 2.2 -10.2C-2 -9 -5.4 -3.4 -4.6 3C-2.6 5.4 2 5 4.4 1.6z', PIG2, { v: 1.1, inner: flat('M2.6 1.4C4 -2 3.2 -5.8 1.6 -7.2C-1.2 -5.4 -3.2 -1.6 -2.6 2.6z', '#e8907c', .75) }), 8.2, -9, 38 + e + LIVE.ear, .94) +
      gaze(-7.2, -1.4, 2.3, 3.2, { mood: m }) + gaze(3.8, -1.6, 2.7, 3.5, { mood: m }) + form(hull([[-2.6, 4, 5.6, 4.1, -4]]), PIG2, { v: 1.2 }) + oval(-4.6, 4, .95, 1.5, '#8f4c3c', .95) + oval(-.6, 3.8, 1, 1.55, '#8f4c3c', .95) + (m === 'down' ? nibble(-5.6, 9) : '') + smile(-2.4, 8.6, 3.6, m);
  },
};
pig.folded = (d, V) => d === 'f' ? '' : lying(pig, PIG, pig.hoof)(d, V);
pig.foldedTop = (d, V) => (d === 'f' ? lying(pig, PIG, pig.hoof)(d, V) : '') + haunch(pig, PIG, pig.hoof, .9)(d, V);

// ------------------------------------------------------------ коза
const GOAT = { h: '#ffffff', m: '#f7ecd6', s: '#dcc6a2', l: '#6b4a2c', sh: '#a98a62', hl: '#ffffff' };
const goat = {
  a: 7, b: 4, body: [[5.6, 19, 9.6, 9.4], [0, 18.4, 9.8, 9.4], [-6.4, 19.4, 9.8, 9.6]], leg: [3.5, 2.8, 2.4], legTop: 14, step: 4, color: GOAT, hoof: HOOF, tailU: 24, lie: 9.6, lieHaunch: 5, neck: [[6, 21, 7.4], [9, 25, 6.2]], nape: [3, 3, 5.4], napeB: [1.6, 4.4, 5],
  pos: (p, d) => d === 'f' ? { eat: [-16, -9.4, -14], happy: [-12.6, -30.4, 6], sleep: [-13.6, -15.4, -4], step1: [-12.6, -28, -2], step2: [-12, -29, 1] }[p] || [-12, -28.8, 0]
    : { eat: [-16.6, -13, -8], happy: [-11.6, -31, 5], sleep: [-11.4, -20, -4], step1: [-11.6, -29, -2], step2: [-11.2, -29.8, 1] }[p] || [-11.2, -29.6, 0],
  marks: (d, p, [x, y]) => ln(`M${F(x - 3)} ${F(y + 5)}q1 2 2.4 2.6M${F(x + 3)} ${F(y + 6)}q1 1.8 2.4 2.2M${F(x + 8)} ${F(y + 3)}q.8 2 2 2.6`, GOAT.s, .7, .9),
  tail: (d, p, [x, y]) => form(tuftD(...(d === 'f' ? [x + 1, y] : [x - 2, y]), p === 'happy' ? [[60, 8, 2.2], [85, 8.4, 2.2], [35, 7, 2]] : [[20, 7, 2.2, -.6], [48, 7.6, 2.2], [75, 6.4, 1.8]]), GOAT, { v: .9 }),
  head: (d, m) => {
    const hornL = 'M-4.6 -7C-6.8 -11 -5.6 -15.4 -1.8 -17C-2.4 -13.6 -1.6 -10.4 -.6 -7.6z', hornR = 'M.6 -7.4C.8 -11.6 2.6 -15.6 6.8 -16.2C5 -13.4 4.6 -10.2 4.4 -6.8z', HN = '#a98f6c', earD = 'M0 0C3.4 -3.6 9 -3.4 10.2 -.4C10.2 2.6 4.4 4 .6 2.8z';
    const rings = ln('M-5.2 -10.4l3.8 .4M-4.6 -13l3 .6M1 -10.6l3.8 -.2M2 -13.2l3 .2', '#7d654a', .5, .8);
    if (d === 'b') return at(form(earD, GOAT, { v: .8 }), 6.4, -3.4, 12) + at(form(earD, GOAT, { v: .8 }), -6.4, -3.4, -12, -1, 1) + horn(hornL, HN) + horn(hornR, HN) + rings + form(smooth([[-7.4, -3], [-4, -8], [1, -8.8], [5.4, -7.4], [7.8, -2], [6.4, 5], [0, 8], [-6.4, 5]]), GOAT, { v: 1.4 }) + form(tuftD(.4, -8.4, [[215, 4.6, 1.5, .6], [255, 5.4, 1.6], [295, 5, 1.6, -.6]]), { ...GOAT, m: '#ecd9b6' }, { v: .5, o: .4 });
    return at(form(earD, GOAT, { v: .8, inner: flat('M1.6 .4C4 -1.8 7.4 -1.8 8.4 -.2C8 1.6 4.4 2.4 2 1.8z', PINK.m) }), -6.8, -3, -14, -.86, 1) + horn(hornL, HN) + horn(hornR, HN) + rings + at(form(earD, GOAT, { v: .8, inner: flat('M1.6 .4C4 -2 7.8 -2 8.8 -.2C8.4 1.8 4.4 2.6 2 2z', PINK.m) }), 6.8, -3.2, 14 - LIVE.ear) +
      form(tuftD(-4.6, 9.4, [[-70, 7, 1.8, .6], [-92, 8.4, 2], [-114, 7, 1.8, -.6]]), { ...GOAT, m: '#ecd9b6' }, { v: .7, o: .5 }) +
      form(smooth([[-7.8, -3.6], [-4, -8], [1.6, -8.8], [6.4, -6.6], [8.2, -1], [5.6, 4.6], [1.6, 9.4], [-4, 11.6], [-9.2, 9.4], [-9.6, 4]]), GOAT, { v: 1.5 }) + soft(-5.4, 7.6, 4.4, 3.6, '#f0b9a0', .7) + form('M-9 6.6C-7.6 5.2 -4.4 5 -3.2 6.4C-3.4 8.2 -5.2 9 -6.2 9C-7.4 9 -9 8.2 -9 6.6z', '#dd8f7c', { v: .5, o: .4 }) +
      form(tuftD(0, -8.2, [[205, 5, 1.5, .8], [240, 5.8, 1.6], [278, 4.8, 1.5, -.6]]), { ...GOAT, m: '#ecd9b6' }, { v: .5, o: .4 }) + gaze(-5.6, 0, 1.9, 2.7, { mood: m, iris: '#b87a22' }) + gaze(3.2, -.6, 2.2, 2.9, { mood: m, iris: '#b87a22' }) + soft(4.6, 4, 2.4, 1.8, '#ff8a72', .5) + (m === 'down' ? nibble(-8, 9.6, .85) : '') + smile(-5, 10, 2.4, m);
  },
};
goat.folded = (d, V) => d === 'f' ? '' : lying(goat, GOAT, HOOF)(d, V);
goat.foldedTop = (d, V) => (d === 'f' ? lying(goat, GOAT, HOOF)(d, V) : '') + haunch(goat, GOAT, HOOF, .8)(d, V);

export const BEASTS = { cow, pig, goat };
