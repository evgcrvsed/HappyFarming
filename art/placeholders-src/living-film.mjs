// Живые движения зверей по кадрам. Рисунки те же, что в living-*.mjs, а поза здесь считается числами:
// фаза шага, наклон, дыхание, моргание. Поэтому соседние кадры отличаются совсем чуть-чуть.
import { at, live } from './living-kit.mjs';
import { quad, BEASTS } from './living-beasts.mjs';
import { HORSES } from './living-horses.mjs';
import { WILD, mouse } from './living-wild.mjs';
import { bird, BIRDS } from './living-birds.mjs';

const TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, blend = (a, b, t) => a.map((v, i) => mix(v, b[i] ?? 0, t)), wave = (t, k = 1, p = 0) => Math.sin(TAU * (t * k - p)), comb = (t, k = 1, p = 0) => Math.cos(TAU * (t * k - p));
/** Одна нога: phase 0 - вынесена вперёд и встаёт на землю. Возвращает [вперёд -1..1, вверх 0.., наклон ступни]. */
export function gait(phase, duty = .56, high = .5) {
  const p = phase - Math.floor(phase);
  if (p < duty) { const u = p / duty; return [1 - 2 * u, 0, u > .78 ? -(u - .78) / .22 * 12 : 0]; }
  const u = (p - duty) / (1 - duty), s = u * u * (3 - 2 * u);
  return [-1 + 2 * s, Math.sin(Math.PI * u) ** .85 * high, -12 * (1 - u) - 22 * Math.sin(Math.PI * u) * (1 - u * .8)];
}

// ------------------------------------------------------------ четвероногие
const QUADS = { ...BEASTS, ...HORSES, ...WILD };
const pos = (S, p, d) => { const q = S.pos(p, d); return [q[0], q[1], q[2] || 0]; };
function quadWalk(S, dir, t) {
  const [x, y, r] = pos(S, 'stand', dir), slow = S.foot === 'stub' ? .6 : 1;
  return quad(S, 'stand', dir, {
    legs: { FL: gait(t), RR: gait(t - .05), FR: gait(t + .5), RL: gait(t + .45) }, bob: -.62 * comb(t, 2, .25) * slow,
    head: [x - .55 * wave(t, 2, .1), y + .9 * comb(t, 2, .33) * slow, r + 1.7 * comb(t, 1, .1)], tail: 8 * wave(t, 1, -.1), mood: 'open',
  });
}
/** Четыре движения по четыре кадра: idle, eat, happy, sleep. */
function quadLife(S, act, n) {
  const st = pos(S, 'stand', 'f'), turtle = S.foot === 'stub';
  if (act === 'idle') return [
    () => quad(S, 'stand', 'f', { head: st }),
    () => live({ blink: 1 }, () => quad(S, 'stand', 'f', { head: [st[0], st[1] + .3, st[2]], bob: -.2 })),
    () => live({ look: [1.1, -.1] }, () => quad(S, 'stand', 'f', { head: [st[0] + 1.7, st[1] - .5, st[2] + 8], tail: 6 })),
    () => live({ ear: 26 }, () => quad(S, 'stand', 'f', { head: [st[0] + .5, st[1] - .1, st[2] + (turtle ? -6 : 2)], tail: 26 })),
  ][n - 1]();
  if (act === 'eat') {
    const e = pos(S, 'eat', 'f'), way = [.55, 1, 1, .5][n - 1], h = blend(st, e, way); if (n === 3) { h[0] += 1.8; h[1] -= .5; h[2] += 4; } if (n === 4) h[0] -= .8;
    return quad(S, way > .6 ? 'eat' : 'stand', 'f', { head: h, eat: way, mood: n === 1 ? 'open' : 'down', tail: [0, 5, -4, 3][n - 1], bob: [0, -.5, -.5, -.1][n - 1] });
  }
  if (act === 'happy') {
    const j = pos(S, 'happy', 'f'), k = S.legTop / 17;
    return [
      () => live({ awake: 1 }, () => quad(S, 'stand', 'f', { bob: -2.4 * k, head: [st[0] - .3, st[1] + 2.6 * k, st[2] - 3], mood: 'joy', tail: 14 })),
      () => live({ awake: 1, ear: -8 }, () => quad(S, 'happy', 'f', { lift: 4.6, bob: .6, head: [j[0], j[1], j[2]], mood: 'joy', legs: { FL: [.8, .55, -20], FR: [.7, .5, -20], RL: [-.95, .1, -26], RR: [-.9, .16, -26] } })),
      () => quad(S, 'happy', 'f', { lift: 8.6, bob: .3, head: [j[0] + .4, j[1] + .6, j[2] + 2], mood: 'joy', tail: 10, legs: { FL: [.55, .42, -14], FR: [.4, .5, -14], RL: [-.35, .42, -18], RR: [-.5, .34, -18] } }),
      () => live({ awake: 1 }, () => quad(S, 'stand', 'f', { bob: -1.5 * k, head: [st[0] - .2, st[1] + 1.7 * k, st[2] - 1], mood: 'joy', tail: 20, legs: { FL: [.45, 0, 0], FR: [.35, 0, 0], RL: [-.3, 0, 0], RR: [-.35, 0, 0] } })),
    ][n - 1]();
  }
  const z = pos(S, 'sleep', 'f');
  return [
    () => live({ half: 1 }, () => quad(S, 'sleep', 'f', { head: [z[0] + .3, z[1] - 1.2, z[2] + 2], mood: 'sleep' })),
    () => quad(S, 'sleep', 'f', { head: [z[0], z[1] - .5, z[2]], breath: 1.05, mood: 'sleep', tail: 2 }),
    () => quad(S, 'sleep', 'f', { head: [z[0], z[1] + .3, z[2] - 1], breath: .97, mood: 'sleep' }),
    () => live({ ear: 24 }, () => quad(S, 'sleep', 'f', { head: [z[0], z[1], z[2] + (turtle ? 2 : 0)], breath: 1.01, mood: 'sleep', tail: 5 })),
  ][n - 1]();
}

// ------------------------------------------------------------ птицы
function birdWalk(S, dir, t) {
  const a = pos(S, 'stand', dir), f1 = pos(S, 'step1', dir), f2 = pos(S, 'step2', dir), c = comb(t), peck = S.long ? .5 : 1; // головой птица кивает вперёд на каждый шаг
  return bird(S, 'stand', dir, {
    st: c, near: gait(t, .56, .62), far: gait(t + .5, .56, .62), hop: .3 - .55 * comb(t, 2, .25), tilt: -2.2 * c,
    head: [a[0] + (f1[0] - f2[0]) / 2 * c - .9 * peck * wave(t, 2, .02), a[1] + .5 * comb(t, 2, .3), a[2] + (f1[2] - f2[2]) / 2 * c + 1.4 * peck * wave(t, 2, .02)], mood: 'open',
  });
}
function birdLife(S, act, n) {
  const st = pos(S, 'stand', 'f'), tl = p => S.tilt?.(p, 'f') ?? { eat: -14, happy: 6 }[p] ?? 0, big = S.leg > 12;
  if (act === 'idle') return [
    () => bird(S, 'stand', 'f', { head: st, tilt: 0 }),
    () => live({ blink: 1 }, () => bird(S, 'stand', 'f', { head: [st[0], st[1] + .3, st[2]], tilt: 0, hop: -.2 })),
    () => live({ look: [1.1, -.1] }, () => bird(S, 'stand', 'f', { head: [st[0] + 1.3, st[1] - .5, st[2] + 10], tilt: 0, tail: 3 })),
    () => bird(S, 'stand', 'f', { head: [st[0] + .3, st[1] + .5, st[2] - 2], tilt: 1.5, tail: 9, breath: 1.055, st: .8 }),
  ][n - 1]();
  if (act === 'eat') {
    const e = pos(S, 'eat', 'f'), way = [.55, 1, 1, .45][n - 1], h = blend(st, e, way); if (n === 3) { h[0] += 1.6; h[1] -= .7; h[2] += 5; }
    return bird(S, way > .6 ? 'eat' : 'stand', 'f', { head: h, eat: way, tilt: tl('eat') * way, mood: n === 1 ? 'open' : 'down', tail: [0, 3, 8, 0][n - 1] });
  }
  if (act === 'happy') {
    const j = pos(S, 'happy', 'f'), lo = Math.min(2.2, S.leg * .3);
    return [
      () => live({ awake: 1 }, () => bird(S, 'stand', 'f', { hop: -lo, head: [st[0] - .2, st[1] + lo * 1.1, st[2] - 3], tilt: -3, mood: 'joy', tail: 3 })),
      () => live({ awake: 1, flap: -12 }, () => bird(S, 'happy', 'f', { joy: 1, lift: 4.2, hop: .6, head: j, tilt: tl('happy'), mood: 'joy', near: [.35, .35, -16], far: [-.3, .3, -20] })),
      () => live({ flap: 16 }, () => bird(S, 'happy', 'f', { joy: 1, lift: 8, hop: .8, head: [j[0] + .3, j[1] + .5, j[2] + 2], tilt: tl('happy'), mood: 'joy', near: [.1, .4, -20], far: [-.45, .3, -24], tail: 5 })),
      () => live({ awake: 1, flap: 30 }, () => bird(S, 'happy', 'f', { joy: 1, lift: .6, hop: -lo * .5, head: [mix(st[0], j[0], .5), mix(st[1], j[1], .3) + lo * .5, st[2]], tilt: 0, mood: 'joy', near: [.35, 0, 0], far: [-.25, 0, 0] })),
    ][n - 1]();
  }
  const z = pos(S, 'sleep', 'f');
  return [
    () => live({ half: 1 }, () => bird(S, 'sleep', 'f', { head: [z[0] + .2, z[1] - 1, z[2] + 3], mood: 'sleep', tilt: 0 })),
    () => bird(S, 'sleep', 'f', { head: [z[0], z[1] - .5, z[2]], breath: 1.05, mood: 'sleep', tilt: 0 }),
    () => bird(S, 'sleep', 'f', { head: [z[0], z[1] + .3, z[2] - 1], breath: .97, mood: 'sleep', tilt: 0 }),
    () => bird(S, 'sleep', 'f', { head: z, breath: 1.01, mood: 'sleep', tilt: 0, tail: 6 }),
  ][n - 1]();
}

// ------------------------------------------------------------ мышка
const mouseWalk = (dir, t) => mouse('stand', dir, { st: comb(t), near: gait(t, .56, .55), far: gait(t + .5, .56, .55), bob: .25 - .6 * comb(t, 2, .25), head: [0, .35 * comb(t, 2, .33), 0], tail: 9 * wave(t, 1, -.1), mood: 'open' });
const mouseLife = (act, n) => ({
  idle: [() => mouse('stand', 'f', {}), () => live({ blink: 1 }, () => mouse('stand', 'f', { head: [0, .3, 0] })), () => live({ look: [1.1, -.1] }, () => mouse('stand', 'f', { head: [1.4, -.4, 9], tail: 6 })), () => live({ ear: 26 }, () => mouse('stand', 'f', { head: [.3, 0, 2], tail: 24 }))],
  eat: [() => mouse('eat', 'f', { eat: .5, mood: 'open' }), () => mouse('eat', 'f', { eat: 1, chew: .4, mood: 'down', tail: 4 }), () => mouse('eat', 'f', { eat: 1, chew: 1.7, mood: 'down', head: [.6, -.5, 4], tail: -3 }), () => mouse('eat', 'f', { eat: .42, chew: 1.7, mood: 'joy', head: [0, .2, 0] })],
  happy: [() => live({ awake: 1 }, () => mouse('stand', 'f', { bob: -2, mood: 'joy', head: [0, .4, -3], tail: 10 })), () => live({ awake: 1 }, () => mouse('happy', 'f', { bob: 1, lift: 4, mood: 'joy', near: [.3, .3, -20], far: [-.3, .2, -20] })), () => mouse('happy', 'f', { bob: 1, lift: 7.4, mood: 'joy', head: [.4, .5, 3], near: [0, .35, -26], far: [-.5, .2, -26] }), () => live({ awake: 1 }, () => mouse('stand', 'f', { bob: -1.2, mood: 'joy', head: [0, .3, 0], near: [.4, 0, 0], far: [-.2, 0, 0], tail: 16 }))],
  sleep: [() => live({ half: 1 }, () => mouse('sleep', 'f', { head: [.3, -1.1, 2], mood: 'sleep' })), () => mouse('sleep', 'f', { head: [0, -.5, 0], breath: 1.05 }), () => mouse('sleep', 'f', { head: [0, .3, -1], breath: .97 }), () => live({ ear: 24 }, () => mouse('sleep', 'f', { breath: 1.01 }))],
})[act][n - 1]();

export const KINDS = [...Object.keys(QUADS), ...Object.keys(BIRDS), 'mouse'];
/** Кадр животного. act: walk (n 1-8, dir f или b), idle, eat, happy, sleep (n 1-4, только лицом). */
export function filmAnimal(kind, act, dir, n) {
  const t = (n - 1) / 8;
  if (kind === 'mouse') return act === 'walk' ? mouseWalk(dir, t) : mouseLife(act, n);
  if (BIRDS[kind]) return act === 'walk' ? birdWalk(BIRDS[kind], dir, t) : birdLife(BIRDS[kind], act, n);
  return act === 'walk' ? quadWalk(QUADS[kind], dir, t) : quadLife(QUADS[kind], act, n);
}
/** Сколько единиц вперёд животное проходит за один цикл шага. */
export const stride = kind => { const S = QUADS[kind] || BIRDS[kind]; return (kind === 'mouse' ? 3.7 / .766 : S.step || (QUADS[kind] ? 4.4 : 3.4)) * 2 / .56; };
