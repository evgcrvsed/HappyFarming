// Лошади: гнедая, в яблоках и жеребёнок. Одно устройство, разные масти и пропорции.
import { smooth } from './lib.mjs';
import { form, flat, ln, soft, oval, at, tube, hull, F, LIVE } from './living-kit.mjs';
import { gaze, nibble, smile, lying, haunch } from './living-beasts.mjs';

const BAY = { h: '#b97346', m: '#8b4d29', s: '#673418', l: '#34180a', sh: '#2c1307', hl: '#e9b98f' }, JET = { h: '#6b5a58', m: '#372b2a', s: '#251b1a', l: '#140d0c', sh: '#100a09', hl: '#ab9793' };
const GREY = { h: '#f8f9fb', m: '#d5d9e0', s: '#adb4c0', l: '#4b505e', sh: '#6c7384', hl: '#ffffff' }, IRON = { h: '#8d93a3', m: '#5f6575', s: '#454a58', l: '#262933', sh: '#22252e', hl: '#c6ccda' };
const CHEST = { h: '#eda56c', m: '#c8743c', s: '#a05024', l: '#532410', sh: '#6b2f13', hl: '#ffdcb6' }, GINGER = { h: '#ffcf7c', m: '#f3a03a', s: '#d0741f', l: '#7a3a0e', sh: '#a0500f', hl: '#fff0c4' };
const HOOVES = { h: '#7d6a60', m: '#54433b', s: '#3b2e28', l: '#1f1612', sh: '#1a120e', hl: '#b7a398' };
const lock = (pts, c, o) => form(tube(pts, [1, 1], 7), c, { v: 1, o: .45, ha: .5, ...o });

/** c масть, m грива, muz морда, blaze белая полоса, k размер головы, foal - жеребёнок. */
function horse({ c, m: M, muz, inner = '#d99a82', blaze, sock, foal, dapple }) {
  const k = foal ? .9 : 1, W = foal ? .62 : 1;
  const S = foal ? { a: 6.8, b: 3.8, body: [[5, 26.4, 8.4, 8.6], [0, 25.8, 8.4, 8.2], [-5.6, 26.8, 8.6, 8.8]], leg: [4, 2.8, 2.5], legTop: 22, step: 5, tailU: 31.6, lie: 17, lieHaunch: 6, neck: [[4.6, 30, 6.6], [7.6, 35.4, 5.6]], nape: [3, 2.4, 5], napeB: [1.4, 4.4, 5], eatDrop: 17, sleepDrop: 5 }
    : { a: 10.6, b: 4.8, body: [[7.6, 35, 11.2, 11.8], [0, 34, 11.4, 11.2], [-8.4, 35.6, 11.6, 12]], leg: [5.2, 3.7, 3.1], legTop: 29, step: 6.2, tailU: 42, lie: 22.6, lieHaunch: 7.6, neck: [[7, 40, 9.4], [11.6, 47.6, 7.8]], nape: [3.6, 2.6, 6.2], napeB: [1.6, 5, 6.2], eatDrop: 23, sleepDrop: 7 };
  Object.assign(S, { color: c, hoof: HOOVES, sock });
  S.pos = (p, d) => d === 'f' ? (foal ? { eat: [-17.4, -13.4, -14], happy: [-11.6, -46, 6], sleep: [-14.4, -19.6, -5], step1: [-11.6, -42.6, -2], step2: [-11, -43.8, 1] }[p] || [-11, -43.4, 0]
    : { eat: [-23.6, -15.4, -14], happy: [-15, -60, 6], sleep: [-18.6, -24, -5], step1: [-15, -56.4, -2], step2: [-14.4, -57.6, 1] }[p] || [-14.4, -57.2, 0])
    : (foal ? { eat: [-18.4, -16.4, -8], happy: [-10.4, -46.4, 5], sleep: [-12, -24.4, -4], step1: [-10.4, -43.6, -2], step2: [-10, -44.6, 1] }[p] || [-10, -44.2, 0]
      : { eat: [-24.6, -19, -8], happy: [-13.4, -61, 5], sleep: [-15, -30.6, -4], step1: [-13.4, -57.6, -2], step2: [-13, -58.6, 1] }[p] || [-13, -58.2, 0]);
  if (dapple) S.marks = (d, p, [x, y]) => { const s = d === 'f' ? 1 : 1; return soft(x + 8, y - 1, 13, 11, '#8f97a8', .5) + soft(x - 8, y + 3, 10, 9, '#8f97a8', .35) +
    [[4, -7, 2.4], [10, -8, 2.2], [15, -4, 2.4], [7.4, -2, 2.7], [13, 2.4, 2.4], [2, 1.4, 2.3], [8, 5, 2.4], [-3.6, -5, 2.2], [-4.4, 3.6, 2.2], [-9.4, 0, 2.3], [16.6, 6, 2], [-8.6, 7, 2]].map(([a, b, r]) => soft(x + a * s, y + b, r * 1.25, r * 1.15, '#ffffff', 1) + oval(x + a * s, y + b, r * .62, r * .55, '#ffffff', .85)).join(''); };
  S.folded = (d, V) => d === 'f' ? '' : lying(S, c, HOOVES)(d, V);
  S.foldedTop = (d, V) => (d === 'f' ? lying(S, c, HOOVES)(d, V) : '') + haunch(S, c, HOOVES, foal ? .8 : 1.05)(d, V);
  S.tail = (d, p, [x, y]) => {
    const sw = { step1: -2, step2: 2.2 }[p] || 0, q = (...a) => a.map(([u, v, r]) => [x + u * (foal ? .74 : 1), y + v * W, r * (foal ? .86 : 1)]);
    if (d === 'f') {
      if (p === 'happy') return lock(q([0, 2, 3], [9, -5, 4.2], [16, 0, 4], [18, 11, .5]), M) + lock(q([1, 3, 3], [10, -1, 3.8], [14, 5, 3.2], [14, 14, .5]), M);
      if (p === 'sleep') return lock(q([2, 4, 3], [9, 8, 4.4], [11, 16, 4], [6, 22, .6]), M);
      return lock(q([1, 3, 3], [9, 4, 4.4], [12 + sw, 17, 4.2], [10 + sw, 32, .5]), M) + lock(q([1, 4, 3], [7, 7, 3.6], [8.4 + sw, 19, 3.4], [5 + sw, 28, .5]), M);
    }
    if (p === 'happy') return lock(q([-3, -2, 2.8], [1, -11, 4.4], [8, -11, 4.4], [12, 0, .6]), M) + lock(q([-3, -1, 2.8], [0, -7, 4], [5, -5, 3.8], [8, 6, .6]), M);
    if (p === 'sleep') return lock(q([-3, -2, 2.8], [2, 4, 4.4], [2, 13, 4.2], [-4, 20, .6]), M);
    return lock(q([-3, -2, 2.8], [.6, 6, 4.8], [.6 + sw, 18, 4.8], [2 + sw, 31, .5]), M) + lock(q([-3, -1, 2.8], [-2, 7, 4.6], [-2.6 + sw, 18, 4.4], [-5 + sw, 29, .5]), M) + ln(`M${F(x - 2.4)} ${F(y + 2)}Q${F(x + 1)} ${F(y + 10 * W)} ${F(x - .6 + sw)} ${F(y + 24 * W)}`, M.hl, .6, .5);
  };
  // грива: пряди вдоль шеи
  S.maneF = (p, [hx, hy], n) => {
    const top = [hx + 4.6 * k, hy - 7.6 * k], w = [n[0][0] + n[0][2] * .5, n[0][1] - n[0][2] * .82], N = foal ? 4 : 5, dr = p === 'eat' ? [.2, 1] : [.62, 1]; let s = '';
    for (let i = N; i >= 0; i--) { const t = i / N, x = top[0] + (w[0] - top[0]) * t + Math.sin(t * Math.PI) * (p === 'eat' ? 1 : 4.4) * k, y = top[1] + (w[1] - top[1]) * t, l = (foal ? 6.4 : 11) * (1 - Math.abs(t - .45) * .3); s += lock(foal ? [[x - 1.6, y + .6, 2.6], [x + l * .55, y + .4, 2.7], [x + l * (.95 + (i % 2) * .2), y + l * .5, .4]] : [[x - 2, y, 3.2], [x + l * .42 * dr[0] + 1, y + l * .4, 3.4], [x + l * .5 * dr[0] + (i % 2), y + l * 1.1, .5]], M); }
    return s;
  };
  S.maneB = (p, [hx, hy], n) => {
    const top = [hx + 1.4 * k, hy - 8.4 * k], w = [n[0][0] + (foal ? 1 : 1.6), n[0][1] - n[0][2] * .78], N = foal ? 4 : 5; let s = '';
    for (let i = N; i >= 0; i--) { const t = i / N, x = top[0] + (w[0] - top[0]) * t + Math.sin(t * Math.PI) * 1.6, y = top[1] + (w[1] - top[1]) * t, l = (foal ? 6 : 10) * (1 - Math.abs(t - .4) * .3); for (const q of [1, -1]) s += lock(foal ? [[x, y, 2.5], [x + q * l * .5, y + l * .2, 2.7], [x + q * l * .95, y + l * .7, .4]] : [[x, y, 3], [x + q * l * .42, y + l * .42, 3.3], [x + q * l * .42, y + l * 1.1, .5]], M); }
    return s + lock([[top[0], top[1] - 1, 2], [(top[0] + w[0]) / 2 + 1, (top[1] + w[1]) / 2, 2.6], [w[0], w[1] + 1, 1]], M, { v: .8 });
  };
  const earD = 'M-3.2 1.6C-4.8 -3.4 -3.2 -8.4 .2 -11.6C3.4 -8.6 4.8 -3.4 3.4 1.6z', ear = (x, y, r, f) => at(form(earD, c, { v: 1, inner: f ? flat('M-1.6 1.4C-2.6 -2.6 -1.5 -6 .2 -8.6C2 -6 2.6 -2.6 1.8 1.4z', inner) : '' }), x, y, r);
  S.head = (d, m) => {
    if (d === 'b') return at(ear(-5.6, -8, -12) + ear(5.4, -8.6, 12) + form(smooth([[-8.8, -3], [-5, -9.4], [1, -10.8], [6.6, -8.4], [9.2, -2], [8, 6], [1, 11], [-7, 8.6], [-10.6, 3]]), c, { v: 1.8 }) + ln('M-8.6 4.4Q-5 8.4 -.6 8.8', c.s, .7, .9), 0, 0, 0, k);
    const e = m === 'sleep' ? 12 : m === 'joy' ? -4 : 0;
    return at(ear(-5.6, -8.4, -14 - e, 1) + ear(5.2, -9, 14 + e + LIVE.ear, 1) +
      form(smooth([[-8.8, -4.6], [-5, -9.8], [1, -11], [7, -8.6], [9.8, -2.4], [9, 4], [4.6, 9.4], [-.6, 14], [-7, 15.8], [-12.4, 13.6], [-13.8, 8.6], [-11.4, 2.6]]), c, { v: 2, inner: blaze ? flat(smooth([[-4.8, -9], [-.2, -9.6], [.6, -3], [-2.2, 4], [-5.6, 9], [-9.4, 8], [-7.4, 1.4]]), '#fffaf0') : '' }) +
      form(hull([[-8.8, 10.6, 4.9, 4.3, 24], [-4.6, 9.6, 4.6, 4.2, 0]]), muz, { v: 1.3, o: .4 }) + oval(-11.2, 9.2, 1, 1.4, '#4a2418', .85, 20) + oval(-5.4, 9, 1.1, 1.5, '#4a2418', .85, -16) +
      gaze(-7.2, -1.2, 2.1, 3.1, { mood: m, lash: -1 }) + gaze(3.2, -1.2, 2.7, 3.7, { mood: m, lash: 1 }) + soft(5.4, 4.4, 2.6, 2, '#ff8a6a', .5) + (m === 'down' ? smile(-7.6, 12.6, 2.6, 'open') + nibble(-10.4, 13.6) : smile(-7.6, 12.6, 3.4, m)) +
      lock([[2.4, -10.4, 1.8], [3.8, -7, 2.2], [2.6, -2.8, .4]], M, { v: .7 }) + lock([[-1.4, -10.4, 1.8], [-3.8, -7, 2.2], [-5.6, -2.4, .4]], M, { v: .7 }) + lock([[.8, -11, 2], [.2, -6.4, 2.6], [-1.6, -.8, .4]], M, { v: .7 }), 0, 0, 0, k);
  };
  return S;
}
const muz = (h, m, s, l) => ({ h, m, s, l, sh: s, hl: '#fff4e8' });
export const HORSES = {
  horse: horse({ c: BAY, m: JET, muz: muz('#d7a98c', '#bb8364', '#96603f', '#4a2614'), blaze: 1, sock: { c: '#fff6e8', from: 11, skip: ['FR', 'RR'] } }),
  dapple: horse({ c: GREY, m: IRON, muz: muz('#e9d9d8', '#cdb3b2', '#a78c8f', '#55434c'), inner: '#e2b3a8', dapple: 1, sock: { c: '#7d8496', from: 11 } }),
  foal: horse({ c: CHEST, m: GINGER, muz: muz('#ffe7cc', '#f7cda2', '#dba677', '#7a4320'), foal: 1, sock: { c: '#ffeccf', from: 11 } }),
};
