// Кукусик, рыжий пушистый питомец. Ходит на общем скелете четвероногих, сидит, ест, прыгает и спит отдельно.
import { smooth } from './lib.mjs';
import { form, flat, ln, soft, oval, at, spine, tubeOf, tube, hull, rim, F, LIVE, live } from './living-kit.mjs';
import { gait } from './living-film.mjs';
import { quad, gaze, tuftD } from './living-beasts.mjs';

const fur = (h, m, s, l, sh, hl) => ({ h, m, s, l, sh, hl });
const RED = fur('#ffc985', '#f59a43', '#d9752a', '#7d3813', '#a94c17', '#fff0d0'), MILK = fur('#fffdf7', '#fff0d8', '#efcfa4', '#a06c3c', '#c08a56', '#ffffff'), PINK = '#f3ab92';

/** Большое мягкое ухо, основание в (0,0), смотрит вверх. */
const ear = (x, y, rot, front, m = 1, k = 1) => at(form(['M-5 2.4C-8.6 -4.4 -7.6 -13 -1.4 -19.4C5.2 -14.4 8.2 -5.4 5.2 2.6z', ...tuftD(-6.2, -5, [[196, 3.4, 1.5], [168, 3, 1.4]])], RED, { v: 1.7, o: .6, join: 1, inner: front ? flat('M-3 2.6C-5.8 -3.6 -5 -10.4 -1.2 -15C3.4 -11 5.4 -4.4 3.4 2.6z', MILK.m) + soft(-.6, -2, 3.4, 8, PINK, .75) : soft(-1, 1, 6, 6, RED.s, .5) + ln('M-1 -14Q-1.4 -8 -.4 -2', RED.s, .7, .7) }) +
  (front ? form(tuftD(-1.6, 3, [[104, 9, 1.8, .6], [82, 7.6, 1.7, -.6]]), MILK, { v: .5, o: .35 }) : ''), x, y, rot, m * k, k);
/** Голова, центр в (0,0). ears - поворот ушей: 0 спокойно, 1 торчком, -1 опущены. */
function head(d, m, ears = 0) {
  const e = ears + LIVE.ears, to = e > 0 ? [-16, 14] : [-66, 58], a = [-34, 30].map((v, i) => v + (to[i] - v) * Math.min(1, Math.abs(e))); a[1] += LIVE.ear;
  const yawn = LIVE.yawn; if (LIVE.awake && m === 'joy') m = 'glad'; const eyes = yawn ? 'sleep' : m === 'glad' ? 'open' : m;
  const cheeks = [...tuftD(10, 3.6, [[-4, 4.6, 2.4], [-32, 5, 2.4], [-62, 4, 2.2]]), ...tuftD(-10, 3.6, [[184, 4.4, 2.4], [212, 4.8, 2.4], [240, 4, 2.2]])];
  if (d === 'b') return ear(-7.4, -5.6, a[0], 0) + ear(7.6, -6, a[1], 0, -1) + form([hull([[0, 0, 11.4, 10]]), ...cheeks], RED, { v: 2, join: 1, inner: soft(0, -7, 6, 4, RED.h, .6) }) + form(tuftD(0, -8, [[60, 5, 1.7, -.8], [92, 6, 1.9], [124, 5, 1.7, .8]]), RED, { v: .7, o: .45 }) + ln('M-3 -2q.8 2 .2 3.8M2.6 -1.4q.4 1.8 -.4 3.4M-.4 1.6q.6 1.8 0 3.2', RED.s, .7, .75);
  return ear(-7.4, -5.6, a[0], 1) + ear(7.6, -6.2, a[1], 1, -1) +
    form([hull([[0, 0, 11.4, 9.8], [-1.6, 3.2, 10.4, 7.2]]), ...cheeks], RED, { v: 2, join: 1, inner: flat(smooth([[-12, 6.4], [-9.4, 2.8], [-5.4, 2.6], [-3.4, -1.4], [-2, -1.6], [-.2, 2.4], [4.6, 2.6], [7.6, 6.4], [4, 14], [-8, 14]]), MILK.m) }) +
    form(tuftD(0, -8.4, [[62, 5, 1.7, -.8], [96, 6.4, 2], [130, 5, 1.7, .8]]), RED, { v: .7, o: .45 }) +
    gaze(-6.8, -.6, 2.7, 3.8, { mood: eyes, iris: '#5c3018', white: false }) + gaze(4, -.8, 3.1, 4.2, { mood: eyes, iris: '#5c3018', white: false }) + soft(-8.6, 4.4, 2.6, 1.8, '#ff7f5c', .6) + soft(7.4, 4.2, 3.2, 2, '#ff7f5c', .6) +
    form('M-4.6 3.2C-3.6 2.2 -1.4 2.2 -.4 3.1C-.6 4.6 -1.8 5.4 -2.5 5.4C-3.2 5.4 -4.4 4.6 -4.6 3.2z', fur('#c8705c', '#96463a', '#6f3028', '#4a1c16', '#4a1c16', '#ffc9b8'), { v: .5, o: .35 }) +
    (m === 'joy' || m === 'glad' || yawn ? (() => { const q = 'M-6 6.2C-4 7.4 -.6 7.4 1.6 6C1.4 9.6 -.6 11.2 -2.4 11.2C-4.4 11.2 -6 9.4 -6 6.2z'; const w = flat(q, '#8a2e22') + oval(-2.4, 10, 2.1, 1.5, '#f07f70') + ln(q, '#6b2c1c', .6); return yawn ? `<g transform="translate(-2.4 6) scale(1.12 1.42) translate(2.4 -6)">${w}</g>` : w; })() : ln('M-6 5.8Q-4.4 8 -2.5 6.2Q-.6 8 1.2 5.6', '#6b2c1c', .8) + (LIVE.tongue ? form('M-4.6 6.8C-4.8 9.4 -3.8 10.8 -2.6 10.8C-1.4 10.8 -.6 9.4 -.8 6.9Q-1.8 7.4 -2.5 6.6Q-3.4 7.4 -4.6 6.8z', '#f58a7c', { v: .5, o: .35 }) : ''));
}
/** Пушистый хвост с молочным кончиком. */
const tail = pts => { const s = spine(pts, 8), e = s.at(-1), b = s.at(-6), a = -Math.atan2(e[1] - b[1], e[0] - b[0]) * 180 / Math.PI, n = s.length; return form([tubeOf(s), ...tuftD(e[0], e[1], [[a - 26, 4, 1.7], [a, 5.4, 2], [a + 26, 4, 1.7]])], RED, { v: 1.8, o: .6, join: 1, inner: form([tubeOf(s.slice(Math.round(n * .7)), [1, 1]), hull([[e[0], e[1], 5, 5]])], MILK, { v: 0, o: 0 }) }); };
const chest = (x, y, k = 1) => at(form([hull([[0, 0, 5.4, 4.6]]), ...tuftD(-.6, 1.6, [[-54, 6.4, 2, .6], [-90, 7.4, 2.4], [-126, 6.4, 2, -.6]]), ...tuftD(0, 0, [[-20, 6, 2], [200, 6, 2]])], MILK, { v: 1, o: .4, join: 1 }), x, y, 0, k);

const S = {
  a: 5, b: 3.5, body: [[3.6, 12, 8.8, 8.4], [0, 11.8, 9, 8.6], [-4, 12.6, 9.2, 9]], leg: [3.5, 3, 2.6], legTop: 8, foot: 'mitt', lift: 2.2, step: 4.2, color: RED, tailU: 14, lie: 4, hoof: MILK,
  pos: (p, d) => d === 'f' ? { eat: [-11, -14.6, -12], happy: [-7.6, -25.6, 5], step1: [-7.8, -23, -2.5], step2: [-7.2, -23, 2.5], up: [-7.4, -24.4, 0], down: [-7.6, -22.4, 0] }[p] || [-7.4, -23.6, 0] : { eat: [-11.6, -16.8, -8], happy: [-7.6, -25.6, 5], step1: [-7.6, -22.6, -2.5], step2: [-7.2, -22.6, 2.5], up: [-7.4, -24, 0], down: [-7.6, -22, 0] }[p] || [-7.4, -23.2, 0],
  tail: (d, p, [x, y]) => {
    const w = { step1: -1.6, step2: 1.6, up: 0, down: .4 }[p] || 0;
    if (d === 'f') return tail(p === 'happy' ? [[x - 2, y + 2, 2.6], [x + 6, y - 3, 4.8], [x + 7, y - 12, 5], [x + 3, y - 18, 1.6]] : [[x - 2, y + 2, 2.6], [x + 6, y - .4, 4.8], [x + 9 + w, y - 8, 5], [x + 6 + w, y - 15, 1.6]]);
    return tail(p === 'happy' ? [[x - 3, y, 2.6], [x + 2, y - 7, 4.8], [x + 2, y - 15, 5], [x - 3, y - 20, 1.6]] : [[x - 3, y, 2.6], [x + 3, y - 3, 4.8], [x + 6 + w, y - 9, 5.2], [x + 3 + w, y - 16.4, 1.8]]);
  },
  collar: (d, p, [x, y]) => p === 'eat' ? '' : chest(x + 1.4, y + 10.6),
  head: (d, m, p) => head(d, m, p === 'happy' ? 1 : 0),
};
const bowl = (x, y) => at(form('M-8.4 -4.6L8.4 -4.6C8 -1.4 6.4 .8 4.4 1.2L-4.4 1.2C-6.4 .8 -8 -1.4 -8.4 -4.6z', { h: '#d69a5c', m: '#b0733a', s: '#875224', l: '#4a2810', sh: '#5a3010', hl: '#f6d2a0' }, { v: 1.1, inner: ln('M-7.4 -1.6Q0 1 7.4 -1.6', '#875224', .6, .7) }) + form(hull([[0, -4.8, 8.8, 2.8]]), { h: '#d69a5c', m: '#c0834a', s: '#96602e', l: '#4a2810', sh: '#5a3010', hl: '#f6d2a0' }, { v: .8 }) + oval(0, -4.6, 7, 1.9, '#6b3d1a') + [[-3.6, -5.2], [0, -5.8], [3.4, -5.2], [-1.4, -4.4], [1.8, -4.3]].map(([a, b]) => form(hull([[a, b, 1.7, 1.3]]), '#e0a040', { v: .6, o: .35 })).join(''), x, y);
const pawF = (x, y, r = 0) => at(form(hull([[-.6, -1.9, 3.5, 2]]), MILK, { v: .7, inner: ln('M-2.4 -1.6l-.1 1.3M-.6 -1.6l0 1.4', MILK.l, .45, .8) }), x, y, r);

/** Питомец. action: walk (кадры 1-4), sit, eat, happy, sleep; dir: f лицом, b спиной. */
export function pet(action = 'sit', dir = 'f', frame = 1) {
  const front = dir === 'f';
  if (action === 'walk') return quad(S, ['step1', 'up', 'step2', 'down'][frame - 1], dir);
  if (action === 'happy') return at(quad(S, 'happy', dir), 0, -5);
  if (action === 'eat') return front ? quad(S, 'eat', dir) + rim(bowl(-15.4, 1.4)) : rim(bowl(-17.6, -4.4)) + quad(S, 'eat', dir);
  if (action === 'sleep') {
    if (front) return rim(form([hull([[3, -8.4, 11.6, 8.6], [6, -7.4, 10.6, 7.6]])], RED, { v: 2.3 }) + head('f', 'sleep', -1).replace(/^/, '<g transform="translate(-6.6 -9.6) rotate(-5)">') + '</g>' + tail([[14.6, -4, 3.4], [9, -.4, 4.6], [0, .4, 4.4], [-7, -.2, 1.8]]));
    return rim('<g transform="translate(-6 -14) rotate(-4)">' + head('b', 'sleep', -1) + '</g>' + form([hull([[2, -8.8, 12, 8.8], [6, -7.8, 10.6, 7.8]])], RED, { v: 2.3, inner: soft(4, -13, 8, 4, RED.h, .6) }) + ln('M-1 -12q1.4 1.4 1 3.4M4.6 -13.4q1.4 1.4 1 3.4', RED.s, .7, .75) + tail([[14.4, -6, 3.4], [10.6, -1, 4.6], [2.6, .2, 4.4], [-4, -1.4, 1.8]]));
  }
  if (front) return rim(tail([[6, -4.6, 2.8], [13.4, -5.4, 4.8], [15.4, -12.6, 5], [12, -19, 1.6]]) + pawF(6.4, -.6) + form([hull([[1.4, -8, 9, 7.6], [.2, -13.4, 7, 6.6]])], RED, { v: 2.2 }) + form(hull([[5.4, -4.8, 5, 4.4]]), RED, { v: 1.4, o: 0 }) + ln('M2 -7.6Q3.6 -10 7 -9.4', RED.l, .55, .5) + form(tube([[-5, -11, 3], [-5.8, -5.6, 2.7], [-6, -2, 2.6]], [1, 0], 6), RED, { v: 1.1 }) + pawF(-6.2, -.8) + form(tube([[.2, -10.6, 3.2], [-.4, -5, 2.9], [-.6, -1.4, 2.8]], [1, 0], 6), RED, { v: 1.2 }) + pawF(-.8, 0) + chest(-2.4, -12, 1.08) + at(head('f', 'open', 0), -3, -22.6));
  return rim(at(head('b', 'open', 0), -3.4, -22.6) + form([hull([[1.4, -8, 9.4, 8], [-.6, -14, 7.2, 6.8]])], RED, { v: 2.2, inner: soft(-1, -15, 6, 5, RED.h, .5) }) + ln('M-2.6 -13q1 1.6 .6 3.6M2.6 -12.4q1 1.6 .4 3.6', RED.s, .7, .75) + pawF(-6.6, -.8) + pawF(7.4, 0) + ln('M-4.4 -2.4Q-3.6 -7.6 .4 -8.4', RED.l, .55, .5) + tail([[4.4, -5, 2.8], [12, -4.2, 4.8], [16, -10.4, 5.2], [13, -17.4, 1.8]]));
}

// ------------------------------------------------------------ кадры для нового списка листов
const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, turnAt = (svg, a, x, y) => a ? `<g transform="rotate(${F(a)} ${x} ${y})">${svg}</g>` : svg, STAND = S.pos('stand', 'f');
/** Шаг: 16 кадров, хвост и уши мягко качаются. */
function petWalk(dir, n) {
  const t = (n - 1) / 16, c = (k, p) => Math.cos(TAU * (t * k - p)), [x, y] = S.pos('stand', dir);
  return live({ ears: -.3 * c(2, .27) }, () => quad(S, 'stand', dir, { legs: { FL: gait(t), RR: gait(t - .05), FR: gait(t + .5), RL: gait(t + .45) }, bob: -.75 * c(2, .25), head: [x - .4 * Math.sin(TAU * (t * 2 - .1)), y + .85 * c(2, .31), 1.9 * c(1, .1)], tail: 9 * Math.sin(TAU * (t + .1)), mood: 'open' }));
}
const TAIL_F = [[[6, -4.6, 2.8], [13.4, -5.4, 4.8], [15.4, -12.6, 5], [12, -19, 1.6]], [[6, -4.6, 2.8], [13.8, -3.4, 4.8], [19, -8, 5], [19.8, -15.4, 1.6]]];
/** Сидит лицом. h [сдвиг x, сдвиг y, поворот] головы, wag хвост 0-1, paw куда поднята лапка [локоть, кисть], up стоит столбиком. */
function sitF({ h = [0, 0, 0], m = 'open', wag = 0, paw = null, ears = 0, up = 0, far = null } = {}) {
  const tl = TAIL_F[0].map((p, i) => p.map((v, j) => lerp(v, TAIL_F[1][i][j], wag))), U = up * 5.4, arm = q => form(tube(q, [1, 0], 6), RED, { v: 1.2 }), hand = (q, r = 0) => at(form(hull([[0, 0, 2.9, 2.6]]), MILK, { v: .8, inner: ln('M-1.4 -.2l-.2 1.4M.4 0l0 1.5', MILK.l, .45, .8) }), q[0], q[1], r);
  const farArm = far ? arm([[-4.6, -12.6 - U, 2.9], [far[0][0], far[0][1], 2.6], [far[1][0], far[1][1], 2.4]]) + hand(far[1], -30) : form(tube([[-5, -11, 3], [-5.8, -5.6, 2.7], [-6, -2, 2.6]], [1, 0], 6), RED, { v: 1.1 }) + pawF(-6.2, -.8);
  const lifted = paw ? arm([[.4, -11.6 - U, 3.2], [paw[0][0], paw[0][1], 2.8], [paw[1][0], paw[1][1], 2.5]]) + hand(paw[1], paw[2] || 0) : '', face = at(head('f', m, ears), -3 + h[0], -22.6 - U + h[1], h[2]);
  return rim(tail(tl) + pawF(6.4, -.6) + (up ? pawF(-5.4, 0) : '') + form([hull([[1.4, -8 - U * .3, 9 - up, 7.6 + U * .3], [.2, -13.4 - U, 7, 6.6]])], RED, { v: 2.2 }) + (far ? '' : farArm) + form(hull([[5.4, -4.8, 5, 4.4]]), RED, { v: 1.4, o: 0 }) + ln('M2 -7.6Q3.6 -10 7 -9.4', RED.l, .55, .5) +
    (paw ? '' : form(tube([[.2, -10.6, 3.2], [-.4, -5, 2.9], [-.6, -1.4, 2.8]], [1, 0], 6), RED, { v: 1.2 }) + pawF(-.8, 0)) + chest(-2.4, -12 - U, 1.08) + face + (far ? farArm : '') + lifted);
}
/** Сидит спиной: хвост 0 посередине, -1 слева, 1 справа. */
function sitB(wag = 0, h = [0, 0, 0]) {
  const Q = { m: [[3, -5, 2.8], [9, -2.8, 4.8], [12.4, -9.4, 5.2], [9.4, -16.6, 1.8]], l: [[1.6, -5, 2.8], [-6, -2.4, 4.8], [-13, -6.4, 5.2], [-13.6, -14, 1.8]], r: [[4.4, -5, 2.8], [12, -4, 4.8], [17.6, -9, 5.2], [16.4, -16.4, 1.8]] }, to = wag < 0 ? Q.l : Q.r, tl = Q.m.map((p, i) => p.map((v, j) => lerp(v, to[i][j], Math.abs(wag))));
  return rim(at(head('b', 'open', 0), -3.4 + h[0], -22.6 + h[1], h[2]) + form([hull([[1.4, -8, 9.4, 8], [-.6, -14, 7.2, 6.8]])], RED, { v: 2.2, inner: soft(-1, -15, 6, 5, RED.h, .5) }) + ln('M-2.6 -13q1 1.6 .6 3.6M2.6 -12.4q1 1.6 .4 3.6', RED.s, .7, .75) + pawF(-6.6, -.8) + pawF(7.4, 0) + ln('M-4.4 -2.4Q-3.6 -7.6 .4 -8.4', RED.l, .55, .5) + tail(tl));
}
/** Клубочком: br вдох, h голова. */
const curl = (br, h = [0, 0, 0]) => rim(turnAt(form([hull([[3, -8.4 * br, 11.6 * (1 + (br - 1) * .4), 8.6 * br], [6, -7.4 * br, 10.6, 7.6 * br]])], RED, { v: 2.3 }), 0) + at(head('f', 'sleep', -1), -6.6 + h[0], -9.6 + h[1], -5 + h[2]) + tail([[14.6, -4, 3.4], [9, -.4, 4.6], [0, .4, 4.4], [-7, -.2, 1.8]]));
/** Лапы вперёд, передняя половина тела ниже: потягушки и припадание перед прыжком. low 0-1. */
const bow = (low, h, P) => quad({ ...S, collar: P.long ? () => '' : S.collar, body: [[3.6 + low * 1.6, 12 - low * 4.6, 8.8, 8.4 - low], [low * .6, 11.8 - low * 1.4, 9, 8.6], [-4, 12.6 + low * 1.2, 9.2, 9]] }, P.up ? 'happy' : 'stand', 'f', { legs: { FL: [low * (P.long ? 2.9 : 1.75), 0, 0], FR: [low * (P.long ? 2.7 : 1.6), 0, 0], RL: [-.1, 0, 0], RR: [0, 0, 0] }, head: h, ...P });
const FILM = {
  sit: [() => sitF(), () => live({ blink: 1 }, () => sitF({ h: [0, .3, 0] })), () => live({ ear: 30 }, () => sitF({ h: [.6, -.1, 9], wag: .35 })), () => sitF({ h: [-.2, 0, -3], wag: 1 })],
  eat: [.5, 1, 1, .12].map((e, i) => () => {
    const a = S.pos('eat', 'f'), h = [lerp(STAND[0], a[0], e), lerp(STAND[1], a[1], e), lerp(0, a[2], e)]; if (i === 2) { h[0] += 1.5; h[1] -= .7; h[2] += 5; }
    return live({ tongue: i === 3 ? 1 : 0, ears: [-.1, -.3, -.15, .1][i] }, () => quad(S, e > .6 ? 'eat' : 'stand', 'f', { head: h, eat: e, mood: ['open', 'down', 'down', 'open'][i], tail: [0, 6, -5, 4][i] }) + rim(bowl(-15.4, 1.4)));
  }),
  happy: [() => live({ awake: 1, ears: -.45 }, () => quad(S, 'stand', 'f', { bob: -2.2, head: [STAND[0] - .3, STAND[1] + 2.4, -4], mood: 'joy', tail: 14 })), () => live({ awake: 1 }, () => quad(S, 'happy', 'f', { lift: 5, bob: .6, head: S.pos('happy', 'f'), mood: 'joy', legs: { FL: [.9, .5, -20], FR: [.8, .5, -20], RL: [-.95, .1, -26], RR: [-.9, .16, -26] } })), () => quad(S, 'happy', 'f', { lift: 9.4, bob: .3, head: [-7.2, -25, 8], mood: 'joy', tail: 10, legs: { FL: [.55, .4, -14], FR: [.4, .45, -14], RL: [-.35, .4, -18], RR: [-.5, .32, -18] } }), () => live({ awake: 1, ears: -.75 }, () => quad(S, 'stand', 'f', { bob: -1.4, head: [STAND[0] - .2, STAND[1] + 1.6, -1], mood: 'joy', tail: 18, legs: { FL: [.45, 0, 0], FR: [.35, 0, 0], RL: [-.3, 0, 0], RR: [-.35, 0, 0] } }))],
  sleep: [() => live({ half: 1, ears: .25 }, () => curl(1.01, [.2, -1.2, 2])), () => curl(1.05, [0, -.5, 0]), () => curl(.965, [0, .3, -1]), () => live({ ear: -26 }, () => curl(1.01))],
  wash: [() => sitF({ h: [.2, .3, -2], paw: [[-4, -8.4], [-6.4, -13.6], -20] }), () => live({ tongue: 1, half: 1 }, () => sitF({ h: [0, .8, -4], m: 'sleep', paw: [[-4.4, -9.6], [-6.8, -14.6], -30] })), () => live({ ear: 34, blink: 1 }, () => sitF({ h: [-.6, .8, -9], paw: [[8.8, -16], [5.4, -27.6], 10], ears: -.2 })), () => live({ ear: -12 }, () => sitF({ h: [.3, -.3, 4], m: 'joy', wag: .5, paw: [[1.6, -9], [-2.4, -7.6], 0] }))],
  stretch: [() => quad(S, 'stand', 'f', { head: STAND, mood: 'open' }), () => live({ ears: -.35, half: 1 }, () => bow(.62, [-9, -19.4, -4], { mood: 'sleep', tail: 8, long: 1 })), () => live({ ears: -.8, yawn: 1 }, () => bow(1, [-9.6, -18.2, 4], { mood: 'open', tail: 20, up: 1, long: 1 })), () => live({ ears: .1 }, () => quad(S, 'stand', 'f', { bob: .4, head: [STAND[0], STAND[1] - .4, 3], mood: 'joy', tail: 10, legs: { FL: [.5, 0, 0], FR: [.3, 0, 0], RL: [0, 0, 0], RR: [0, 0, 0] } }))],
  play: [() => live({ look: [-.35, -1.5], ears: .7 }, () => bow(.7, [-10, -18.6, 9], { mood: 'open', tail: 6 })), () => live({ look: [-.35, -1.5], ears: .85 }, () => bow(.85, [-10.8, -17.6, 7], { mood: 'open', tail: -12, up: 1 })), () => live({ awake: 1, look: [-.35, -1.4], ears: .9 }, () => sitF({ up: 1, m: 'joy', h: [-.4, -.8, 7], wag: .8, far: [[-12, -18], [-17.4, -25.4]], paw: [[4.8, -21.4], [8.6, -29.4], 26] })), () => live({ look: [1.1, .1], ear: 14 }, () => sitF({ h: [.8, 0, 14], wag: .2 }))],
};
/** Кадр Кукусика по имени движения: walk (16), sit, eat, happy, sleep, wash, stretch, play (по 4), со спины walk и sit. */
export const filmPet = (act, dir, n) => act === 'walk' ? petWalk(dir, n) : dir === 'b' ? [() => sitB(0), () => sitB(-1, [-.3, 0, -3]), () => sitB(1, [.3, 0, 3]), () => live({ ear: 26 }, () => sitB(.25, [0, .1, 0]))][n - 1]() : FILM[act][n - 1]();
