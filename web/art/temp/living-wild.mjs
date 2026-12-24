// Лев, енот, черепаха на общем скелете и мышка, которая ходит на двух лапах и не выпускает сыр.
import { smooth, darken, lighten } from './lib.mjs';
import { form, flat, ln, soft, oval, at, spine, tubeOf, tube, ring, hull, rim, F, LIVE } from './living-kit.mjs';
import { gaze, nibble, smile, tuftD, fluffy, lying, haunch, paw } from './living-beasts.mjs';

const fur = (h, m, s, l, sh = l, hl = '#ffffff') => ({ h, m, s, l, sh, hl });
const swing = p => ({ step1: -1.8, step2: 2 })[p] || 0;

// ------------------------------------------------------------ лев
const TAN = fur('#ffdd9c', '#efb75f', '#cf913f', '#6b3d14', '#8a5420', '#fff4d6'), MANE = fur('#c47a40', '#93522a', '#6c3819', '#34180a', '#2c1307', '#eab584'), MANE2 = fur('#dd9a5a', '#b56d38', '#8d4d22', '#4a230e', '#57290f', '#f7cfa2'), CREAM = fur('#fffdf6', '#fff0d6', '#e6caa0', '#8a5f34', '#a87c4c');
const lion = {
  a: 8.4, b: 5, body: [[6.6, 23, 11, 11.2], [0, 22, 11, 10.4], [-7.4, 23, 10.8, 11]], leg: [5, 4.2, 3.7], legTop: 17, foot: 'mitt', lift: 1.5, step: 4.8, color: TAN, tailU: 29, lie: 11.6, lieHaunch: 5.6,
  pos: (p, d) => d === 'f' ? { eat: [-18, -20.6, -8], happy: [-11.6, -39, 5], sleep: [-15.6, -19.6, -4], step1: [-11.6, -36.6, -2], step2: [-11, -37.8, 1] }[p] || [-11, -37.4, 0]
    : { eat: [-19, -22.6, -6], happy: [-10.6, -39.6, 5], sleep: [-12, -24, -3], step1: [-10.6, -37.2, -2], step2: [-10, -38.2, 1] }[p] || [-10, -37.8, 0],
  headOver: 5,
  marks: (d, p, [x, y]) => d === 'f' ? soft(x - 9, y + 6, 9, 8, '#fff0d6', .8) : '',
  tail: (d, p, [x, y]) => {
    const sw = swing(p), t = d === 'f' ? (p === 'happy' ? [[x, y, 1.9], [x + 9, y - 4, 1.7], [x + 11, y - 14, 1.5]] : p === 'sleep' ? [[x, y + 3, 1.9], [x + 9, y + 7, 1.7], [x + 6, y + 15, 1.5]] : [[x, y + 2, 1.9], [x + 9, y + 3, 1.7], [x + 11 + sw, y - 7, 1.5]])
      : (p === 'happy' ? [[x - 2, y - 1, 1.9], [x + 4, y - 9, 1.7], [x + 1, y - 17, 1.5]] : p === 'sleep' ? [[x - 1, y + 2, 1.9], [x + 6, y + 8, 1.7], [x - 1, y + 14, 1.5]] : [[x - 2, y, 1.9], [x + 2, y + 9, 1.7], [x - 1 + sw, y + 17, 1.5]]), e = t[2], up = d === 'f' ? p !== 'sleep' : p === 'happy';
    return form(tuftD(e[0], e[1] + (up ? 1 : -1), up ? [[62, 9, 2.4], [90, 10.4, 2.8], [118, 9, 2.4]] : [[-62, 9, 2.4], [-90, 10.4, 2.8], [-118, 9, 2.4]]), MANE, { v: .9, o: .5 }) + form(tube(t, [1, 1], 7), TAN, { v: .8, o: .55 });
  },
  head: (d, m) => {
    const ears = (inner) => [[-10.4, -11, -22], [10.6, -11.6, 22]].map(([x, y, r]) => at(form(hull([[0, 0, 4.4, 4.6]]), TAN, { v: 1, inner: inner ? oval(0, .8, 2.6, 2.8, '#c98352') : '' }), x, y, r + (x > 0 ? LIVE.ear * .7 : 0))).join('');
    if (d === 'b') return form(fluffy(1, 1.6, 16.4, 16, 13, 4.6, .2), MANE, { v: 2.4 }) + [[[-12, 8], [-13, -1], [-8, 13], [11, 12], [14.6, 3], [13, -5]], [[-7.6, 4.6], [9, 6.4], [-1, 13], [4.4, 12.6], [-7.6, -3], [9.6, -2]]].map((q, i) => q.map(([x, y]) => form(tube([[1.4, -8.6, 2.2], [1.4 + (x - 1.4) * .62 + (x > 1 ? 1.4 : -1.4), -8.6 + (y + 8.6) * .5, i ? 3.6 : 4], [x, y, .5]], [1, 1], 7), i ? MANE2 : MANE, { v: 1.1, o: .4 })).join('')).join('') + form(tuftD(1.4, -9.4, [[60, 6, 2.2, 1], [92, 7, 2.4], [126, 6, 2.2, -1]]), MANE2, { v: .8, o: .4 }) + ears(0);
    const e = m === 'joy';
    return form(fluffy(1, 1, 16.4, 15.8, 13, 4.6, .1), MANE, { v: 2.4 }) + form(fluffy(0, 1.8, 12.8, 12.2, 12, 3.2, .4), MANE2, { v: 1.2, o: .35 }) + ears(1) +
      form(hull([[-1, .6, 10.4, 9.2], [-2.6, 5, 8.6, 6.6]]), TAN, { v: 1.8, inner: soft(-1, -7, 5, 4, '#fff0c8', .7) }) + form(tuftD(.4, -8.4, [[225, 5, 1.7, .8], [262, 6, 1.9], [300, 5, 1.7, -.8]]), MANE2, { v: .6, o: .4 }) +
      form(hull([[-2.4, 10, 3.4, 2.4]]), CREAM, { v: .6, o: .4 }) + (e ? smile(-2.4, 7.4, 4.6, m) : '') + form(hull([[-6, 5.4, 3.9, 3.5]]), CREAM, { v: .9, o: .35 }) + form(hull([[1.2, 5.2, 4.1, 3.6]]), CREAM, { v: .9, o: .35 }) + oval(-2.4, 5, 2.4, 2.6, CREAM.m) +
      form('M-5.4 1.4C-4 .1 -.8 .1 .6 1.3C.5 3.2 -1.4 4.6 -2.3 4.6C-3.3 4.6 -5.2 3.2 -5.4 1.4z', { h: '#a8604a', m: '#7a3a2a', s: '#592519', l: '#371409', sh: '#371409', hl: '#f0b09a' }, { v: .6, o: .4 }) + ln('M-2.4 4.6L-2.4 6.6' + (e ? '' : 'M-6 6.6Q-4.4 8.8 -2.4 6.8Q-.2 8.8 2 6.4'), '#6b2c1c', .75) +
      [[-7.4, 4.6], [-6, 6], [-8, 6.2], [2.8, 4.4], [1.6, 5.8], [3.8, 5.8]].map(([x, y]) => oval(x, y, .36, .36, '#a87c4c')).join('') +
      gaze(-6.4, -1.8, 2, 2.9, { mood: m, iris: '#a8641c' }) + gaze(3.4, -2, 2.4, 3.2, { mood: m, iris: '#a8641c' }) + ln('M-8.8 -5.8Q-6.6 -7.4 -4.6 -6.4M1.6 -6.6Q4 -7.8 6 -6', '#93522a', .9, .85) + soft(6.8, 3.4, 2.8, 2, '#ff8a5a', .55) + (m === 'down' ? nibble(-5, 11) : '');
  },
};
lion.folded = (d, V) => d === 'f' ? '' : lying(lion, TAN, TAN)(d, V);
lion.foldedTop = (d, V) => (d === 'f' ? lying(lion, TAN, TAN)(d, V) : '') + haunch(lion, TAN, TAN, .95)(d, V);

// ------------------------------------------------------------ енот
const ASH = fur('#cfced6', '#a3a1ab', '#7d7b87', '#35333c', '#4a4854'), SOOT = fur('#6a6772', '#45434d', '#302e37', '#19181e', '#16151a', '#a5a2b0'), SNOW = fur('#ffffff', '#f3f1ee', '#cfccca', '#5a5862', '#8a8894');
const ringTail = pts => { const s = spine(pts, 8), N = s.length - 1; return form(tubeOf(s), ASH, { v: 1.8, o: .55, inner: [.1, .32, .54, .76, .97].map(t => ln(ring(s, Math.round(t * N), .55, 1.25), SOOT.m, 3.1)).join('') + s.slice(-2, -1).map(([x, y, r]) => '').join('') }); };
const raccoon = {
  a: 6.4, b: 4.4, body: [[5, 15.4, 10, 9.8], [0, 15.4, 10.8, 10.4], [-5.8, 16.4, 10.8, 10.8]], leg: [4, 3.4, 3], legTop: 10, foot: 'mitt', lift: 1.8, hoof: SOOT, step: 4.2, color: ASH, tailU: 17, lie: 5, lieHaunch: 5,
  pos: (p, d) => d === 'f' ? { eat: [-14.4, -11.2, -10], happy: [-9.4, -26.4, 6], sleep: [-13, -11.4, -4], step1: [-9.6, -23.8, -2], step2: [-9.2, -24.8, 1] }[p] || [-9.2, -24.6, 0]
    : { eat: [-15.4, -15, -8], happy: [-9.4, -27.4, 5], sleep: [-10.6, -17, -3], step1: [-9.4, -25.2, -2], step2: [-9, -26, 1] }[p] || [-9, -25.8, 0],
  marks: (d, p, [x, y]) => d === 'f' ? soft(x - 6, y + 5, 8, 7, '#ffffff', .6) : soft(x + 3, y - 4, 9, 6, '#6d6b77', .45),
  tail: (d, p, [x, y]) => {
    const sw = swing(p) * .7;
    if (d === 'f') return ringTail(p === 'sleep' ? [[x - 1, y + 3, 3], [x + 7, y + 5, 4.6], [x + 6, y + 12, 4.4], [x - 3, y + 14, 2]] : p === 'happy' ? [[x, y + 1, 3.2], [x + 8, y - 3, 4.8], [x + 9, y - 13, 5], [x + 4, y - 21, 2]] : [[x, y + 1, 3.2], [x + 8, y - .6, 4.8], [x + 11 + sw, y - 9, 5], [x + 9 + sw, y - 17.6, 2]]);
    return ringTail(p === 'sleep' ? [[x - 2, y, 3], [x + 6, y + 6, 4.6], [x + 1, y + 11.6, 4.4], [x - 8, y + 11.6, 2]] : p === 'happy' ? [[x - 3, y, 3.2], [x + 2, y - 8, 4.8], [x + 1, y - 17, 5], [x - 4, y - 23, 2]] : [[x - 2, y - 1, 2.6], [x + 4, y + 1.6, 4.6], [x + 6 + sw, y + 9, 5], [x + 1 + sw, y + 16, 2.2]]);
  },
  head: (d, m) => {
    if (LIVE.awake && m === 'joy') m = 'glad'; if (LIVE.blink && m === 'open') m = 'sleep'; if (LIVE.half && m === 'sleep') m = 'doze';
    const eyes = { open: 'open', down: 'down', glad: 'open', doze: 'sleep' }[m], mouth = m === 'glad' ? 'joy' : m;
    const earD = 'M-4.4 2.4C-5.6 -2.4 -4 -6.4 -.4 -7.4C3.4 -6.8 5.4 -2.8 4.4 2.4z', ear = (x, y, r, f) => at(form(earD, f ? SNOW : SOOT, { v: .9, inner: f ? flat('M-2.8 2.6C-3.6 -1.4 -2.6 -4.4 -.4 -5.2C2 -4.6 3.4 -1.8 2.8 2.6z', SOOT.m) : flat('M-7 3L-7 -9L7 -9L7 3L3.8 3C4 -1.6 2.6 -5.4 -.2 -5.8C-3 -5.4 -4 -2 -3.6 3z', '#e4e2e4') }), x, y, r);
    if (d === 'b') return ear(-7.4, -7.6, -18) + ear(7.4, -8, 18) + form(smooth([[-11.6, -1], [-7.4, -8], [0, -10], [7.4, -8.4], [11.8, -1.6], [11, 5.4], [4, 10], [-5, 10], [-11.4, 5]]), ASH, { v: 1.8, inner: soft(0, -8, 6, 5, '#5c5a66', .75) }) + form(tuftD(.2, -8.6, [[235, 4, 1.4], [270, 5, 1.6], [305, 4, 1.4]]), ASH, { v: .4, o: .4 });
    return ear(-8, -7.4, -20, 1) + ear(7.8, -8, 20 + LIVE.ear * .8, 1) +
      form([smooth([[-11.8, -1], [-7.6, -7.8], [0, -9.8], [7.6, -8.2], [12, -1.4], [11, 5.6], [4, 10.2], [-5.4, 10.2], [-11.6, 5]]), ...tuftD(10, 3.4, [[-6, 5, 2.4], [-34, 5, 2.4]]), ...tuftD(-10.6, 3, [[188, 4, 2.2], [214, 4.4, 2.2]])], ASH, { v: 1.8, join: 1, inner: flat(smooth([[-16, 1.4], [-9, .4], [-2, 4], [5, 1], [14, 1.6], [13, 14], [-14, 14]]), '#f3f1ee') + flat(smooth([[-13, -4.6], [-6, -7.4], [-1.4, -6], [3, -7.6], [10.6, -5], [13, -2.4], [6, -4.4], [2, -4.4], [-2, -2.4], [-6, -4.2]]), '#f3f1ee', .95) + flat('M-1.6 -11C-3 -6 -3 -1 -2.6 3L.6 3C.6 -1 .4 -6 1 -11z', '#7d7b87', .7) }) +
      flat(smooth([[-12, 1.4], [-10.6, -2.8], [-6.4, -4.6], [-2.8, -2.4], [-2.4, 1.6], [-5, 3.6], [-9, 3.8]]), SOOT.m) + flat(smooth([[-.6, 1.6], [0, -2.6], [4, -5], [8.6, -3.4], [11.6, 1.4], [9, 4], [3.4, 3.8]]), SOOT.m) +
      (eyes ? gaze(-6.6, -.4, 2, 2.8, { mood: eyes, iris: '#8a5220' }) + gaze(4, -.6, 2.4, 3.1, { mood: eyes, iris: '#8a5220' }) : '') +
      (m === 'joy' ? ln('M-9 .6Q-6.6 -3.4 -4.2 .4M1.4 .4Q4 -3.8 6.6 .2', '#ffffff', 1.25) : m === 'sleep' ? ln('M-9 -.4Q-6.6 1.8 -4.2 -.4M1.4 -.6Q4 1.8 6.6 -.6', '#ffffff', 1.1) : '') +
      form(hull([[-3, 5.8, 4.4, 3.2]]), SNOW, { v: .8, o: .3 }) + form('M-6 3.4C-4.8 2.2 -2 2.2 -.8 3.3C-1 4.8 -2.6 5.8 -3.4 5.8C-4.2 5.8 -5.8 4.8 -6 3.4z', SOOT, { v: .5, o: .35 }) + smile(-3, 7.4, 2.8, mouth) + (m === 'down' ? nibble(-6, 9) : '');
  },
};
raccoon.folded = (d, V) => d === 'f' ? '' : lying(raccoon, ASH, SOOT)(d, V);
raccoon.foldedTop = (d, V) => (d === 'f' ? lying(raccoon, ASH, SOOT)(d, V) : '') + haunch(raccoon, ASH, SOOT, .85)(d, V);

// ------------------------------------------------------------ черепаха
const MOSS = fur('#dbe894', '#b3c862', '#8ba344', '#3f4f17', '#5a6d22', '#f6fbd4'), SHELL = fur('#cf925a', '#a36836', '#7a4a24', '#3b200c', '#40210c', '#f3c999'), EDGE = fur('#f3d6a0', '#dcb271', '#b98a4c', '#5e3b18', '#7a4e22', '#fff2d4');
const plate = (pts, k = .72) => { const x = pts.reduce((s, p) => s + p[0], 0) / pts.length, y = pts.reduce((s, p) => s + p[1], 0) / pts.length, q = j => pts.map(([a, b]) => [x + (a - x) * j, y + (b - y) * j]); return `<path d="M${q(.93).map(p => p.map(F).join(' ')).join('L')}z" fill="#7a4823" stroke="#7a4823" stroke-width="1.2" stroke-linejoin="round"/><path d="M${q(k).map(p => p.map(F).join(' ')).join('L')}z" fill="#d49a5f" stroke="#d49a5f" stroke-width="1.6" stroke-linejoin="round"/><path d="M${q(k * .56).map(p => p.map(F).join(' ')).join('L')}z" fill="#e7b57c" stroke="#e7b57c" stroke-width="1.6" stroke-linejoin="round"/>`; };
const turtle = {
  a: 9, b: 6.6, tilt: .3, headOver: 3.2, lift: 1.4, body: [[2, 12.4, 14, 5.6], [-4, 12.4, 12, 5.4]], leg: [4.8, 4.6, 4.4], legTop: 11, foot: 'stub', step: 4.2, color: MOSS, tailU: 11, lie: 6.4, neck: [[9, 12, 5.6], [13, 16, 5]], nape: [3, 3, 5], napeB: [2, 3, 5], eatDrop: 8, sleepDrop: 5,
  pos: (p, d) => d === 'f' ? { eat: [-21.4, -8.8, -8], happy: [-19.4, -29.4, 6], sleep: [-21, -7.8, -2], step1: [-20, -25.6, -2], step2: [-19.4, -27, 2] }[p] || [-19.6, -26.4, 0]
    : { eat: [-21.6, -13, -6], happy: [-18.6, -33, 5], sleep: [-20, -13, -2], step1: [-19, -29.6, -2], step2: [-18.6, -30.8, 2] }[p] || [-18.6, -30.4, 0],
  tail: (d, p, [x, y]) => d === 'f' ? form(tube([[x, y, 2.6], [x + 7, y + 1, 2], [x + 12, y + (p === 'happy' ? -3 : 3), .4]], [1, 1], 6), MOSS, { v: .8 }) : form(tube([[x - 2, y - .6, 2.8], [x + 2 + swing(p) * .4, y + 3.4, 2.1], [x + 4.4 + swing(p), y + (p === 'happy' ? 3 : 8), .4]], [1, 1], 6), MOSS, { v: .8 }),
  cover: (d, p, V, drop) => {
    const [x, y] = V(0, 0, 12 - drop), s = d === 'f' ? 1 : -1, o = (a, b) => [x + a, y + b];
    const dome = `M${o(-19, -1).map(F)}C${o(-19.6, -17).map(F)} ${o(-10, -27).map(F)} ${o(.6, -27).map(F)}C${o(11.4, -27).map(F)} ${o(20.4, -17).map(F)} ${o(19.6, -1).map(F)}C${o(12, 6).map(F)} ${o(-11, 6).map(F)} ${o(-19, -1).map(F)}z`;
    const edge = `M${o(-20.4, -2.4).map(F)}C${o(-14, 4).map(F)} ${o(14.4, 4).map(F)} ${o(21, -2.4).map(F)}C${o(23, 1).map(F)} ${o(21.6, 4).map(F)} ${o(19.4, 4.8).map(F)}C${o(12, 9.8).map(F)} ${o(-11, 9.8).map(F)} ${o(-18.8, 4.8).map(F)}C${o(-21, 4).map(F)} ${o(-22.4, 1).map(F)} ${o(-20.4, -2.4).map(F)}z`;
    const P = [[[-6, -21], [3, -22.6], [8.6, -16.6], [5, -9.6], [-4.6, -8.4], [-9, -14.4]], [[-9.6, -15.4], [-5.4, -8], [-9.4, -1.4], [-17, -4], [-17.4, -10]], [[-4.4, -7.4], [4.8, -8.6], [9.4, -2.4], [6, 3], [-4.4, 3.4], [-8.4, -1.2]], [[9.2, -15.6], [15.6, -14.4], [18.4, -6], [16.8, -2.4], [10.4, -2.2], [6, -9]], [[-6.6, -22], [-15.6, -15.4], [-13, -22], [-7.6, -25.6]], [[3.6, -23.6], [9.4, -17], [15, -16], [11, -22.6], [6, -25.6]]];
    return form(dome, SHELL, { v: 2.8, o: .6, inner: P.map(q => plate(q.map(([a, b]) => o(a * s + (s < 0 ? 1 : 0), b)))).join('') }) + soft(...o(-6, -19), 7, 5, '#fff2d8', .5, -20) + form(edge, EDGE, { v: 1.3, o: .55, inner: [-15, -9.6, -3.4, 3, 9.4, 15.4].map(a => ln(`M${o(a, -1).map(F)}L${o(a * 1.02, 9).map(F)}`, EDGE.l, .6, .7)).join('') });
  },
  head: (d, m) => {
    const skull = hull([[0, -.6, 8.2, 7.6], [-2.4, 2.4, 7.6, 5.6]]);
    if (d === 'b') return form(hull([[0, 0, 8.2, 7.8]]), MOSS, { v: 1.6, inner: oval(-2.6, -3.4, 1.5, 1.1, MOSS.s, .8) + oval(2, -4.4, 1.2, .9, MOSS.s, .8) + oval(1.2, -.6, 1.4, 1, MOSS.s, .8) + oval(-4.4, .8, 1, .8, MOSS.s, .8) });
    return form(skull, MOSS, { v: 1.7, inner: oval(3.4, -6, 1.3, .8, MOSS.s, .8) + oval(6.6, -3.4, 1, 1.2, MOSS.s, .8) + oval(-.4, -6.6, 1, .7, MOSS.s, .8) }) + gaze(-5, -1.6, 2.1, 3, { mood: m, lash: -1, iris: '#5a7a2a' }) + gaze(3.2, -1.8, 2.5, 3.3, { mood: m, lash: 1, iris: '#5a7a2a' }) + oval(-4.4, 2, .45, .6, MOSS.l) + oval(-2.4, 1.9, .45, .6, MOSS.l) + soft(-7.4, 2.8, 2.2, 1.7, '#ff8a5a', .6) + soft(5.4, 2.8, 2.8, 1.9, '#ff8a5a', .6) + smile(-2.4, 4, 4.4, m) + (m === 'down' ? nibble(-6.4, 6.6) : '');
  },
};
turtle.folded = (d, V) => { const a = V(turtle.a, turtle.b, 0), b = V(-turtle.a, turtle.b, 0), c = V(turtle.a, -turtle.b, 0), w = ([x, y], dx) => form(hull([[x, y - 2.4, 5.2, 3], [x + dx, y - 1.4, 4, 2.4]]), MOSS, { v: 1.1 }); return d === 'f' ? w(c, -2) + w(b, 1) + w(a, -4) : w(b, 0) + w(a, -4) + w(V(-turtle.a, -turtle.b, 0), 2); };

export const WILD = { lion, raccoon, turtle };

// ------------------------------------------------------------ мышка-обжора: стоит на двух лапках
const MOUSE = fur('#d5d7de', '#abaeb9', '#868a97', '#363845', '#4d5060'), BELLY = fur('#ffffff', '#eceef2', '#c4c7d1', '#363845', '#868a97'), PAW = fur('#ffe2d2', '#f8bfa6', '#dd967e', '#7c4031', '#a85f4c'), EARIN = '#f6b8a2';
/** Кусочек сыра: клин с дырками, левый нижний угол в (0,0). */
const cheese = (k = 1) => at(form('M0 -1.4L9.6 -4.6C12.4 -4 13.4 -1 13.2 1.6L13 5.4L.4 6.4z', fur('#ffe98a', '#ffc933', '#e79f16', '#7a4a06', '#a86a0c', '#fffbe0'), { v: 1, o: .55, inner: flat('M0 -1.4L9.6 -4.6C12.4 -4 13.4 -1 13.2 1.4L.2 2z', '#ffe06a') + oval(4, 4, 1.4, 1.2, '#d98f10') + oval(9.6, 3.6, 1.1, 1, '#d98f10') + oval(8, -1.8, 1.5, .8, '#e0a21c') }), 0, 0, 0, k);
/** P - числовая поза для кадров: st покачивание, near и far [вперёд, вверх, наклон] лапок, bob тело вверх, eat насколько мышка наклонилась к сыру, chew надутые щёки, mood, head [сдвиг x, сдвиг y, поворот], tail поворот хвоста, breath вдох, lift над землёй. */
function mouse(pose, dir, P = null) {
  const front = dir === 'f', lie = pose === 'sleep', E = P ? P.eat || 0 : +(pose === 'eat'), eat = E > .4, joy = pose === 'happy', st = P ? P.st || 0 : pose === 'step1' ? 1 : pose === 'step2' ? -1 : 0, mood = P?.mood ?? ({ eat: 'down', happy: 'joy', sleep: 'sleep' }[pose] || 'open'), hd = P?.head || [0, 0, 0], br = P?.breath ?? 1;
  const done = s => { const a = rim(s); return P?.lift ? at(a, 0, -P.lift) : a; }, wagged = (s, x, y) => P?.tail ? `<g transform="rotate(${F(P.tail)} ${x} ${y})">${s}</g>` : s, puffed = (s, y) => br !== 1 ? `<g transform="translate(0 ${F(y - y * br)}) scale(${F(1 + (br - 1) * .5)} ${br.toFixed(3)})">${s}</g>` : s;
  const ear = (x, y, r, f) => at(form(hull([[0, 0, 8, 8.2]]), MOUSE, { v: 1.6, inner: f ? oval(-.6, 1, 5.6, 5.8, EARIN) + soft(-.6, 4, 5, 4, '#d9826a', .5) : soft(0, 3, 6, 5, MOUSE.s, .5) }), x, y, r, lie ? .92 : 1);
  const arm = (a, b) => form(tube([[...a, 2.3], [(a[0] + b[0]) / 2 - .6, (a[1] + b[1]) / 2 + 1.2, 2], [...b, 1.7]], [1, 1], 6), MOUSE, { v: .9 }) + form(hull([[b[0], b[1], 2.1, 2]]), PAW, { v: .6, o: .5 });
  const foot = (x, y, r = 0) => at(form(hull([[-2.4, -1.7, 3.6, 1.8], [1, -1.9, 2.4, 1.9]]), PAW, { v: .7, o: .5, inner: ln('M-4.6 -2l.6 1.4M-3 -2.4l.4 1.4', PAW.l, .4, .7) }), x, y, r);
  const tail = pts => { const s = spine(pts, 10); return form(tubeOf(s), PAW, { v: .6, o: .5 }); };
  const head = (x, y, r) => at(front ? (() => {
    const pf = P ? P.chew || 0 : eat ? 1.6 : 0;
    return ear(-8.4, -8, -10, 1) + ear(8.4, -8.6, 10 + LIVE.ear * .7, 1) + form(hull([[0, -.4, 9.4, 8.2], [-3.4, 2.6, 7.6 + pf, 5.4 + pf * .4], [-9, 2.6, 2.4, 2]]), MOUSE, { v: 1.7, inner: soft(-5, 6, 8, 4, '#ffffff', .85) }) + ln('M3.4 4.2l5.6 .4M3.4 5.4l4.6 1.6', MOUSE.l, .4, .55) + form(hull([[-10.8, 1.8, 1.9, 1.6]]), PAW, { v: .5, o: .5 }) + gaze(-6.2, -1.6, 2, 2.9, { mood, lash: 0, iris: '#4a3426' }) + gaze(2.4, -1.8, 2.5, 3.3, { mood, iris: '#4a3426' }) + soft(-3.6, 4, 2.2, 1.6, '#ff8a72', .5) + soft(4.8, 3.6, 2.8, 2, '#ff8a72', .6) + (eat ? '' : smile(-5, 5, 2.6, mood) + (joy ? '' : flat('M-5.9 6.2L-4.1 6.2L-4.3 8L-5.7 8z', '#fff') + ln('M-5.9 6.2L-5.7 8L-4.3 8L-4.1 6.2M-5 6.4L-5 7.8', MOUSE.l, .3)));
  })() : ear(-8, -9, -10) + ear(8.4, -8.4, 10 + LIVE.ear * .7) + form(hull([[0, 0, 9.4, 8.6]]), MOUSE, { v: 1.8 }) + ln('M-1.4 -7.6Q-.6 -5 -1.2 -3M.8 -7.8Q1.2 -5.4 .8 -3.6', MOUSE.s, .6, .8), x, y, r);
  if (lie) return rim(front ? tail([[10, -3, 1.6], [16, -4, 1.3], [16, -9.6, 1], [11, -11, .5]]) + puffed(form(hull([[4, -7.4, 10.4, 7.6], [9, -6.4, 7, 6.4]]), MOUSE, { v: 2 }), 0) + foot(13, 0) + head(-6 + hd[0], -8.6 + hd[1], -4 + hd[2]) + at(cheese(.95), -13, -4.6, 0) + arm([-1.6, -4.6], [-3.4, -1.8]) : form(hull([[-5, -13.4, 9, 8]]), MOUSE, { v: 1 }) + head(-5, -14, -4) + form(hull([[1.6, -7.8, 11, 7.8], [6, -6.6, 8, 6.6]]), MOUSE, { v: 2 }) + foot(8.4, .4) + tail([[8, -3.6, 1.7], [16, -2, 1.4], [17, -8, 1.1], [13, -10, .5]]));
  const up = { step1: 0, step2: 0 }[pose] ?? 0, mixE = (a, b) => a + (b - a) * E, by = P ? -(P.bob || 0) : st ? -.6 : joy ? -1.4 : 0, tilt = st * (P ? 3 : 4), hx = mixE(-1.6, -4.6) + hd[0], hy = mixE(-24.4, -21) + by + up + hd[1];
  const step = (x, y, l) => { const [d, u, t] = l || [0, 0, 0]; return foot(x - d * 3.7, y + d * (front ? .9 : -.8) - u * 4.6, -t * .8); };
  const feet = P ? (front ? step(4.2, -1.6, P.far) + step(-3.4, 0, P.near) : step(-4, -1.2, P.far) + step(4, 0, P.near)) : front ? foot(4.2 - (st < 0 ? 5 : st > 0 ? -2.4 : 0), st < 0 ? -3.2 : -1.6, st < 0 ? 14 : 0) + foot(-3.4 - (st > 0 ? 4 : st < 0 ? -3.4 : 0), st > 0 ? -2 : 0, st > 0 ? 14 : 0) : foot(-4 - (st > 0 ? 3.6 : st < 0 ? -2.4 : 0), st > 0 ? -4 : -1.2, st > 0 ? 12 : 0) + foot(4 - (st < 0 ? 4 : st > 0 ? -1.4 : 0), st < 0 ? -3 : 0, st < 0 ? 12 : 0);
  const body = form(hull([[0, -8.6 + by, 8.8, 7.8], [-.6, -14 + by, 6.8, 6]]), MOUSE, { v: 2, inner: front ? oval(-2.6, -8.6 + by, 5.6, 7, '#eceef2') : '' }), wag = joy ? 3 : P ? 0 : st * 1.4;
  if (front) {
    const hold = joy ? [-13, -33 + by] : [mixE(-9.4, -9.6), mixE(-11.4, -14.4) + by];
    if (joy) return done(tail([[6, -4, 1.8], [13, -2.6, 1.5], [17, -9, 1.1], [14, -15, .5]]) + feet + arm([4.6, -15], [12, -23]) + body + head(hx, hy, 5 + hd[2]) + arm([-6, -15], [-12.6, -25.6]) + at(cheese(.95), -19, -29.6, -8) + at(form(hull([[0, 0, 2.1, 2]]), PAW, { v: .6, o: .5 }), -12.8, -26));
    return done(wagged(tail([[6, -4, 1.8], [13, -2, 1.5], [17 + wag, -8, 1.1], [14 + wag, -14, .5]]), 6, -4) + feet + at(body, 0, 0, tilt * .4) + head(hx, hy, (P ? tilt - 8 * E + hd[2] : eat ? -8 : tilt)) + at(cheese(), hold[0] - 4, hold[1], -6 * E) + (E === 1 ? oval(-15, -2.4, .7, .6, '#ffc933') + oval(-11.6, -1, .8, .6, '#ffc933') + oval(-14, -7, .6, .5, '#ffc933') : '') + arm([-6.4, -14 + by], [hold[0] - 2.4, hold[1] + 4]) + arm([5, -13.6 + by], [hold[0] + 8.4, hold[1] + 3.8]));
  }
  const c = eat ? at(cheese(), -16.4, -14, -4) : joy ? at(cheese(.95), -19, -31, -8) : at(cheese(), -16, -12.4 + by, 0);
  return done(c + (joy ? arm([-6, -14.6], [-12.4, -26]) + arm([6, -15], [12.4, -23]) : arm([-6, -14 + by], [-9.4, -9.4 + by])) + (eat ? head(-4.4, -21.4, -8) : '') + feet + at(body, 0, 0, tilt * .4) + (joy ? '' : arm([6.6, -14 + by], [8, -8 + by])) + (eat ? '' : head(-1 + hd[0], -23.8 + by + hd[1], (joy ? 4 : tilt) + hd[2])) + wagged(tail([[2.4, -4, 1.9], [8, -.6, 1.6], [15 + wag, -4, 1.2], [14 + wag, -11, .5]]), 2.4, -4));
}
export { mouse };
