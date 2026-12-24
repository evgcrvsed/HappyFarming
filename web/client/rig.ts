// Кости куклы: позы задаются в трёх измерениях (x к левой руке, y вверх, z вперёд), а рисуется она плоской, спереди или сзади.
// Чертёж лежит в shared/doll.json, его делает tools/doll.py вместе с манекеном, на котором нарисованы вещи.
import G from '../shared/doll.json' with { type: 'json' };
import type { Pose } from '../shared/live.ts';

export type View = 'f' | 'b';
export type V = [number, number, number];
const rad = Math.PI / 180, J = G.joints as unknown as Record<string, V>, CP = Math.cos(G.pitch * rad), SP = Math.sin(G.pitch * rad);
const TURN = Object.fromEntries((['f', 'b'] as const).map(v => [v, G.view[v].map(a => [Math.cos(a * rad), Math.sin(a * rad)])])) as Record<View, number[][]>;
export const FOOT = G.foot as [number, number], CLOSE = G.close, SPOTS = G.spots as unknown as Record<string, V>;

/** Точка куклы на клетке 320 на 320: вправо, вниз и глубина (больше - ближе к нам). */
export function flat(p: V, view: View, head = false): V {
  const [c, s] = TURN[view][head ? 1 : 0], z = p[2] * c - p[0] * s;
  return [FOOT[0] + p[0] * c + p[2] * s, FOOT[1] - (p[1] * CP - z * SP), p[1] * SP + z * CP];
}
/** Суставы в покое, на клетке. l - левая сторона, она всегда ближе к нам. */
export const REST = Object.fromEntries((['f', 'b'] as const).map(v => [v, Object.fromEntries(Object.entries(J).map(([k, p]) => [k, flat(p, v)]))])) as Record<View, Record<string, V>>;

export const BONES = ['pelvis', 'chest', 'head', 'upl', 'fol', 'hal', 'upr', 'for', 'har', 'thl', 'shl', 'ftl', 'thr', 'shr', 'ftr'] as const;
export type Bone = typeof BONES[number];
export const BONE = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<Bone, number>;

// ------------------------------------------------------------ поза
/** Числа позы: сдвиг таза, наклоны тела, голова, запястья, щиколотки, носки, предмет в руках. */
const KEYS = ['hx', 'hy', 'hz', 'lean', 'twist', 'side', 'nod', 'turn', 'tilt', 'lx', 'ly', 'lz', 'rx', 'ry', 'rz', 'flx', 'fly', 'flz', 'frx', 'fry', 'frz', 'pl', 'pr', 'free', 'ax', 'ay', 'az', 'bx', 'by', 'bz', 'spin', 'grip'] as const;
type Num = typeof KEYS[number];
const at = Object.fromEntries(KEYS.map((k, i) => [k, i])) as Record<Num, number>;
export type Stance = Float32Array;
/** Ключевая поза коротко. hip, l, r, fl, fr, a, b - точки; остальное углы в градусах. free=1: руки держат предмет и не зависят от наклона тела. */
interface Key { hip?: V; lean?: number; twist?: number; side?: number; nod?: number; turn?: number; tilt?: number; l?: V; r?: V; fl?: V; fr?: V; pl?: number; pr?: number; free?: number; a?: V; b?: V; spin?: number; grip?: number }
const POINT: [keyof Key, Num][] = [['hip', 'hx'], ['l', 'lx'], ['r', 'rx'], ['fl', 'flx'], ['fr', 'frx'], ['a', 'ax'], ['b', 'bx']];
const BASE: Required<Key> = { hip: [0, 0, 0], lean: 0, twist: 0, side: 0, nod: 0, turn: 0, tilt: 0, l: [30, 75, 5], r: [-30, 75, 5], fl: [15, 16, 0], fr: [-15, 16, 0], pl: 0, pr: 0, free: 0, a: [0, 60, 20], b: [0, 60, 20], spin: 0, grip: .5 };
function stance(k: Key): Stance {
  const s = new Float32Array(KEYS.length), q = { ...BASE, ...k } as Required<Key>;
  for (const [n, f] of POINT) s.set(q[n] as V, at[f]);
  for (const n of ['lean', 'twist', 'side', 'nod', 'turn', 'tilt', 'pl', 'pr', 'free', 'spin', 'grip'] as const) s[at[n]] = q[n];
  return s;
}
const track = (...keys: [number, Key][]) => keys.map(([t, k]) => ({ t, s: stance(k) }));
const smooth = (t: number) => t * t * (3 - 2 * t), clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
const deg = Math.sin;

/** Плавно проходит через ключевые позы. */
function play(tr: { t: number; s: Stance }[], t: number, out: Stance) {
  let i = 0;
  while (i < tr.length - 2 && t > tr[i + 1].t) i++;
  const a = tr[i], b = tr[i + 1], p = tr[i - 1] ?? a, n = tr[i + 2] ?? b, d = b.t - a.t, u = clamp((t - a.t) / d, 0, 1), u2 = u * u, u3 = u2 * u;
  const h0 = 2 * u3 - 3 * u2 + 1, h1 = u3 - 2 * u2 + u, h2 = -2 * u3 + 3 * u2, h3 = u3 - u2, ka = d / Math.max(1e-3, b.t - p.t), kb = d / Math.max(1e-3, n.t - a.t);
  for (let j = 0; j < out.length; j++) out[j] = h0 * a.s[j] + h1 * (b.s[j] - p.s[j]) * ka * .8 + h2 * b.s[j] + h3 * (n.s[j] - a.s[j]) * kb * .8;
  return out;
}

// Позы повторяют нарисованные кадры прежнего фермера: предмет всегда слева от тела, где его видно, а дальняя рука ведёт.
const DIG0: Key = { free: 1, a: [-9, 2, 31], b: [-4, 99, 22], grip: .78, nod: 5 };
const DIG = track(
  [0, DIG0],
  [.14, { free: 1, a: [-12, 24, 54], b: [0, 106, 6], grip: .76, lean: 2, nod: 4 }],
  [.28, { free: 1, a: [-10, 4, 66], b: [4, 88, 14], grip: .76, lean: 12, hip: [0, -3, 0], nod: 8, fr: [-14, 17, 14] }],
  [.42, { free: 1, a: [-9, -7, 60], b: [3, 80, 24], grip: .78, lean: 24, hip: [0, -8, 2], nod: 12, fr: [-12, 22, 30], pr: 4 }],
  [.52, { free: 1, a: [-9, -10, 56], b: [3, 78, 28], grip: .78, lean: 28, hip: [0, -10, 3], nod: 12, fr: [-12, 20, 28], pr: 8 }],
  [.62, { free: 1, a: [-9, 2, 66], b: [6, 64, -2], grip: .74, lean: 18, hip: [0, -10, -4], nod: 9, fr: [-15, 16, 10] }],
  [.74, { free: 1, a: [-16, 44, 78], b: [10, 72, -8], grip: .66, lean: 4, hip: [0, -3, -3], twist: -10, nod: 5 }],
  [.84, { free: 1, a: [-36, 54, 74], b: [12, 74, -4], grip: .66, lean: 2, twist: 4, turn: -8, nod: 3 }],
  [.93, { free: 1, a: [-16, 26, 58], b: [0, 94, 6], grip: .76, nod: 4 }],
  [1, DIG0]);
const CAN0: Key = { free: 1, a: [-6, 73, 30], nod: 5 };
const WATER = track(
  [0, CAN0], [.18, { free: 1, a: [-10, 92, 34], lean: -1, nod: 3 }], [.32, { free: 1, a: [-14, 96, 46], spin: 10, lean: 4, nod: 5 }], [.45, { free: 1, a: [-18, 91, 54], spin: 30, lean: 11, nod: 8, twist: -8, hip: [0, -2, -2] }],
  [.58, { free: 1, a: [-27, 91, 51], spin: 35, lean: 11, nod: 8, twist: 2, hip: [0, -2, -2] }], [.71, { free: 1, a: [-12, 91, 55], spin: 34, lean: 11, nod: 8, twist: -14, hip: [0, -2, -2] }], [.86, { free: 1, a: [-12, 91, 40], spin: 7, lean: 3, nod: 4 }], [1, CAN0]);
const SOW0: Key = { r: [-25, 80, 20], nod: 6, turn: -4 };
const SOW = track(
  [0, SOW0], [.18, { r: [-22, 97, 27], nod: 3 }], [.34, { r: [-38, 104, 34], twist: 5, lean: 2 }], [.48, { r: [-63, 112, 30], twist: 10, lean: 4, turn: -8 }],
  [.64, { r: [-68, 113, 19], twist: 13, lean: 3, turn: -8 }], [.8, { r: [-52, 96, 18], twist: 4 }], [1, SOW0]);
const LOW: Key = { fl: [17, 16, 2], fr: [-17, 16, 2] };
const PICK = track(
  [0, { nod: 6 }], [.15, { lean: 17, hip: [0, -7, -3], l: [17, 64, 30], r: [-17, 64, 30], nod: 8 }], [.32, { ...LOW, lean: 33, hip: [0, -35, -12], l: [9, 38, 40], r: [-11, 38, 40], nod: 8 }],
  [.46, { ...LOW, lean: 28, hip: [0, -34, -14], l: [8, 42, 38], r: [-10, 42, 38], nod: 6 }], [.56, { ...LOW, lean: 12, hip: [0, -28, -14], l: [13, 74, 34], r: [-15, 74, 34] }],
  [.67, { ...LOW, lean: 25, hip: [0, -31, -12], l: [18, 52, 38], r: [-20, 52, 38], nod: 7 }], [.83, { lean: 7, hip: [0, -10, -5], l: [16, 82, 35], r: [-20, 82, 35], nod: 3 }], [1, { l: [17, 96, 30], r: [-22, 96, 30], nod: 1 }]);
const TIP: Key = { pl: 24, pr: 24, fl: [15, 22, 0], fr: [-15, 22, 0] };
const REACH = track(
  [0, { nod: -4 }], [.14, { l: [30, 112, 24], r: [-42, 122, 26], nod: -8, turn: -4 }], [.3, { ...TIP, l: [22, 124, 32], r: [-61, 165, 26], hip: [0, 5, 0], nod: -13, lean: -3, turn: -8, side: 3 }],
  [.44, { ...TIP, l: [20, 126, 32], r: [-62, 173, 24], hip: [0, 7, 0], nod: -14, lean: -3, turn: -8, side: 4 }], [.58, { l: [16, 118, 34], r: [-57, 158, 28], hip: [0, 2, 0], nod: -7, turn: -4 }],
  [.74, { l: [11, 104, 34], r: [-22, 112, 35], nod: 5 }], [.88, { l: [11, 98, 33], r: [-14, 99, 34], nod: 3, tilt: 5 }], [1, { l: [12, 92, 30], r: [-14, 94, 30] }]);
const KNEEL: Key = { hip: [0, -36, -4], lean: 10, fl: [19, 13, -27], pl: 58, fr: [-17, 16, 17], l: [28, 70, 14], nod: 8, turn: -5 };
const PET = track(
  [0, { nod: 6 }], [.13, { r: [-34, 96, 40], nod: 8, lean: 4 }], [.3, { ...KNEEL, r: [-44, 90, 47] }], [.42, { ...KNEEL, r: [-47, 98, 43] }], [.53, { ...KNEEL, r: [-43, 83, 49], nod: 10 }], [.64, { ...KNEEL, r: [-47, 98, 43] }], [.75, { ...KNEEL, r: [-43, 83, 49], nod: 10 }],
  [.88, { hip: [0, -16, -2], lean: 6, r: [-32, 84, 30], fl: [17, 15, -8], pl: 20, fr: [-16, 16, 8], nod: 4 }], [1, { nod: 2 }]);

/** Предмет в руках для каждого дела. */
export const TOOL: Partial<Record<Pose, string>> = { dig: 'shovel', water: 'can', sow: 'bag', pick: 'full', reach: 'apple' };
/** Что нужно знать о человеке, чтобы поставить его в позу. Подходит и сам Walker, и зеркало. */
export interface Actor { pose: Pose; gait: number; t: number; dur: number; wave: number; idle: number }

/** Поза прямо сейчас. */
export function stand(k: Actor, out: Stance): Stance {
  const u = k.pose === 'stand' || k.pose === 'walk' ? 0 : clamp(k.t / Math.max(.01, k.dur), 0, 1);
  if (k.pose === 'dig') return play(DIG, u, out);
  if (k.pose === 'water') return play(WATER, u, out);
  if (k.pose === 'sow') return play(SOW, u, out);
  if (k.pose === 'pick') return play(PICK, u, out);
  if (k.pose === 'reach') return play(REACH, u, out);
  if (k.pose === 'pet') return play(PET, u, out);
  out.set(REST0);
  const put = (n: Num, v: number) => { out[at[n]] = v; }, add = (n: Num, v: number) => { out[at[n]] += v; };
  if (k.pose === 'walk') {
    const f = k.gait * 6.28318, c = Math.cos(f), s = Math.sin(f), up = (v: number) => Math.max(0, v);
    put('flz', 1 + 18 * c); put('frz', 1 - 18 * c); put('fly', 16 + 11 * up(-s) ** 1.2 + 2.5 * up(-c)); put('fry', 16 + 11 * up(s) ** 1.2 + 2.5 * up(c));
    put('flx', 11); put('frx', -11); put('pl', 26 * up(-c) + 12 * up(-s) - 16 * up(c) * up(1 - Math.abs(s) * 2)); put('pr', 26 * up(c) + 12 * up(s) - 16 * up(-c) * up(1 - Math.abs(s) * 2));
    put('hy', -2.6 + 3 * Math.abs(s)); put('hx', 1.6 * s); put('lean', 5); put('twist', -9 * c); put('side', 1.6 * s); put('nod', 1.5 * Math.cos(2 * f)); put('tilt', -1.4 * s);
    put('lx', 29); put('rx', -29); put('lz', 7 - 19 * c); put('rz', 7 + 19 * c); put('ly', 78 + 5 * up(-c) + 2 * up(c)); put('ry', 78 + 5 * up(c) + 2 * up(-c));
    return out;
  }
  // стоит: дышит, оглядывается, вытирает лоб, машет
  const b = deg(k.idle * 2.4);
  add('ly', b * .7); add('ry', b * .7); add('hy', -.5 + b * .25); add('lean', b * .5); add('tilt', deg(k.idle * .9) * 1.2); add('hx', deg(k.idle * .55) * 1.2);
  if (k.wave > 0) {
    const t = k.dur - k.wave, on = smooth(clamp(Math.min(t / .22, k.wave / .22), 0, 1)), w = deg(t * 15) * 8;
    const mix = (n: Num, v: number) => { out[at[n]] += (v - out[at[n]]) * on; };
    mix('lx', 65 + w); mix('ly', 163 - w * .5); mix('lz', 6); mix('tilt', -5); mix('side', 3); mix('nod', -2);
    return out;
  }
  const q = k.idle % 23, near = (a: number, z: number) => smooth(clamp(Math.min((q - a) / .45, (z - q) / .45), 0, 1));
  const look = near(7, 10.6), wipe = near(16.8, 19.2);
  if (look) { add('turn', look * deg((q - 7) * 2.1) * 20); add('twist', look * deg((q - 7) * 2.1) * 6); add('nod', -look * 5); }
  if (wipe) { const w = deg((q - 17) * 4) * 9; out[at.rx] += (-12 + w - out[at.rx]) * wipe; out[at.ry] += (176 - out[at.ry]) * wipe; out[at.rz] += (42 - out[at.rz]) * wipe; add('nod', wipe * 6); }
  return out;
}
const REST0 = stance({});
export const newStance = () => new Float32Array(KEYS.length) as Stance;
/** Переход из одной позы в другую. */
export function blend(a: Stance, b: Stance, k: number, out: Stance) { const t = smooth(clamp(k, 0, 1)); for (let i = 0; i < out.length; i++) out[i] = a[i] + (b[i] - a[i]) * t; return out; }

const g0 = (s: Stance, n: Num) => s[at[n]];
/** Та же поза другой рукой. Со спины человек повёрнут так, что слева от нас у него левая рука: она и должна вести. */
function flip(s: Stance, out: Stance): Stance {
  out.set(s);
  for (const n of ['hx', 'twist', 'side', 'turn', 'tilt', 'ax', 'bx'] as const) out[at[n]] = -s[at[n]];
  for (const [a, b] of [['lx', 'rx'], ['flx', 'frx']] as const) { out[at[a]] = -s[at[b]]; out[at[b]] = -s[at[a]]; }
  for (const [a, b] of [['ly', 'ry'], ['lz', 'rz'], ['fly', 'fry'], ['flz', 'frz'], ['pl', 'pr']] as const) { out[at[a]] = s[at[b]]; out[at[b]] = s[at[a]]; }
  return out;
}

// ------------------------------------------------------------ от позы к костям на клетке
const len = (a: V, b: V) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
const LU = len(J.shoulder_l, J.elbow_l), LF = len(J.elbow_l, J.wrist_l), LH = len(J.wrist_l, J.hand_l), LT = len(J.hip_l, J.knee_l), LS = len(J.knee_l, J.ankle_l);
/** Средний сустав по двум крайним: колено и локоть сами находят своё место. pole - куда сгибаться. */
function bend(a: V, c: V, l1: number, l2: number, pole: V): [V, V] {
  let x = c[0] - a[0], y = c[1] - a[1], z = c[2] - a[2];
  const full = Math.hypot(x, y, z) || 1e-3, more = clamp(full / (l1 + l2), 1, 1.14); l1 *= more; l2 *= more;      // короткие ручки чуть тянутся, чтобы достать до предмета
  const d = clamp(full, Math.abs(l1 - l2) + 3, (l1 + l2) * .998), m = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - m * m));
  x /= full; y /= full; z /= full;
  const k = pole[0] * x + pole[1] * y + pole[2] * z; let px = pole[0] - x * k, py = pole[1] - y * k, pz = pole[2] - z * k; const n = Math.hypot(px, py, pz) || 1; px /= n; py /= n; pz /= n;
  return [[a[0] + x * m + px * h, a[1] + y * m + py * h, a[2] + z * m + pz * h], [a[0] + x * d, a[1] + y * d, a[2] + z * d]];
}

/** Готовый кадр: матрицы костей, порядок частей, предмет. Место под числа одно на человека, чтобы не мусорить каждый кадр. */
export class Frame {
  /** По шесть чисел на кость: x' = a*x + c*y + e, y' = b*x + d*y + f. */
  m = new Float32Array(BONES.length * 6);
  /** Сдвиг черт лица, когда голова повёрнута. */
  faceX = 0; faceY = 0;
  /** Рука перед телом (true) или за ним. */
  armL = true; armR = false;
  /** Рука поднята выше подбородка: она поверх головы. */
  overL = false; overR = false;
  /** Левая нога ближе к нам. */
  legL = true;
  /** Предмет в руках: откуда и докуда (верх и низ), наклон. */
  tool = { x0: 0, y0: 0, x1: 0, y1: 0, x: 0, y: 0, spin: 0, on: true };
  strap = [0, 0, 0, 0];
  private view: View = 'f'; private tall = 1; private wide = 1; private back = newStance();

  /** tall и wide - рост и полнота от -1 до 1, u - какая доля дела уже сделана. */
  solve(s: Stance, view: View, tall = 0, wide = 0, pose: Pose = 'stand', u = 0): this {
    const busy = pose !== 'stand' && pose !== 'walk', lead = busy && view === 'b' ? 'l' : 'r', far = lead === 'l' ? 1 : -1;
    if (busy && view === 'b') { s = flip(s, this.back); if (g0(s, 'free') > 0) { s[at.ax] += 20; s[at.bx] += 14; } }      // со спины предмет держим сбоку, иначе его не видно
    const g = (n: Num) => s[at[n]], R = REST[view];
    this.view = view; this.tall = 1 + tall * .1; this.wide = 1 + wide * .14;
    const cl = Math.cos(g('lean') * rad), sl = Math.sin(g('lean') * rad), ct = Math.cos(g('twist') * rad), st = Math.sin(g('twist') * rad), cs = Math.cos(g('side') * rad), ss = Math.sin(g('side') * rad);
    const P: V = [g('hx'), J.pelvis[1] + g('hy'), g('hz')];
    const turned = (x: number, y: number, z: number): V => { const x1 = x * cs - y * ss, y1 = x * ss + y * cs, y2 = y1 * cl - z * sl, z2 = y1 * sl + z * cl; return [x1 * ct + z2 * st, y2, z2 * ct - x1 * st]; };
    const body = (x: number, y: number, z: number): V => { const q = turned(x, y - J.pelvis[1], z); return [P[0] + q[0], P[1] + q[1], P[2] + q[2]]; };
    const neck = body(0, J.neck[1], 0), dig = pose === 'dig', can = pose === 'water', free = g('free');
    const a: V = [g('ax'), g('ay'), g('az')], b: V = [g('bx'), g('by'), g('bz')];
    const wrist = (side: 'l' | 'r'): V => {
      const k = side === 'l' ? 1 : -1, w = body(g(`${side}x`), g(`${side}y`), g(`${side}z`));
      if (free <= 0) return w;
      let h: V;
      if (dig) { const u = side === lead ? g('grip') : .96; h = [a[0] + (b[0] - a[0]) * u + k * 1.5, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u - 9]; }      // кисть впереди запястья
      else h = [a[0] + k * 6, a[1] + 2, a[2] - 8];
      return [w[0] + (h[0] - w[0]) * free, w[1] + (h[1] - w[1]) * free, w[2] + (h[2] - w[2]) * free];
    };
    const pel = flat(P, view), nek = flat(neck, view);
    this.move('pelvis', R.pelvis, pel, g('side') * .4 * (view === 'f' ? -1 : 1));
    this.stretch('chest', R.pelvis, R.neck, pel, nek);
    const at2 = (v: V): [number, number] => { const q = flat(v, view); return this.fit(q[0], q[1]); };      // предметы держатся за тело любого роста
    let deepL = 0, deepR = 0, footL = 0, footR = 0; const chest = flat(body(0, J.chest[1], 0), view)[2];
    for (const q of ['l', 'r'] as const) {
      const k = q === 'l' ? 1 : -1, sh = body(J[`shoulder_${q}`][0], J.shoulder_l[1], 0), pole = turned(k * .6, -.35, -1), [el, wr] = bend(sh, wrist(q), LU, LF, pole);
      const f = LH / LF, hand: V = [wr[0] + (wr[0] - el[0]) * f, wr[1] + (wr[1] - el[1]) * f, wr[2] + (wr[2] - el[2]) * f];
      const A = flat(sh, view), E = flat(el, view), W = flat(wr, view), H = flat(hand, view);
      this.stretch(`up${q}`, R[`shoulder_${q}`], R[`elbow_${q}`], A, E); this.stretch(`fo${q}` as Bone, R[`elbow_${q}`], R[`wrist_${q}`], E, W); this.stretch(`ha${q}`, R[`wrist_${q}`], R[`hand_${q}`], W, H, .7, 1.2);
      const deep = (E[2] * .35 + H[2] * .65) - chest; if (q === 'l') { deepL = deep; this.overL = H[1] < nek[1] - 14; } else { deepR = deep; this.overR = H[1] < nek[1] - 14; }
      const hip: V = [P[0] + k * J.hip_l[0], P[1] - 8, P[2]], [kn, an] = bend(hip, [g(`f${q}x`), g(`f${q}y`), g(`f${q}z`)], LT, LS, [k * .28, 0, 1]);
      const pt = g(`p${q}`) * rad, toe: V = [an[0] + k * 5, an[1] - 8 * Math.cos(pt) - 24 * Math.sin(pt), an[2] + 24 * Math.cos(pt) - 8 * Math.sin(pt)];
      const T = flat(hip, view), K = flat(kn, view), N = flat(an, view), O = flat(toe, view);
      if (q === 'l') footL = K[2] + N[2]; else footR = K[2] + N[2];
      this.stretch(`th${q}`, R[`hip_${q}`], R[`knee_${q}`], T, K); this.stretch(`sh${q}`, R[`knee_${q}`], R[`ankle_${q}`], K, N); this.stretch(`ft${q}`, R[`ankle_${q}`], R[`toe_${q}`], N, O, .8, 1.12);
      if (q === lead) {
        if (pose === 'reach') { const p = this.fit(H[0], H[1]); this.tool.x = p[0]; this.tool.y = p[1] - 7; }
        [this.strap[2], this.strap[3]] = this.fit(T[0], T[1]);
      } else [this.strap[0], this.strap[1]] = this.fit(A[0], A[1] - 6);
      if (pose === 'pick') { const p = this.fit(H[0], H[1]); if (q === 'l') { this.tool.x = p[0]; this.tool.y = p[1]; } else { this.tool.x = (this.tool.x + p[0]) / 2; this.tool.y = (this.tool.y + p[1]) / 2 + 2; } }
    }
    this.armL = view === 'f' ? deepL > -30 : deepL > -9; this.armR = deepR > 12; this.legL = footL >= footR; this.tool.on = pose === 'pick' ? u > .53 : pose === 'reach' ? u > .4 : true;
    if (busy) { this.armL = view === 'f' || pose !== 'pick'; if (view === 'f') this.armR = true; }
    if (dig) { const lo = at2(a), hi = at2(b); Object.assign(this.tool, { x0: hi[0], y0: hi[1], x1: lo[0], y1: lo[1] }); }
    this.tool.spin = g('spin') * rad;
    if (can) { const q = at2(a), c = Math.cos(this.tool.spin), n = Math.sin(this.tool.spin); this.tool.x = q[0] - 5 * c + 17 * n; this.tool.y = q[1] + 5 * n + 17 * c; }      // висит на ручке
    if (pose === 'sow') { const q = at2(body(far * 25, 69, 12)); this.tool.x = q[0]; this.tool.y = q[1]; }
    if (pose === 'pick') { const q = at2([far * 2, 20, 44]), k = smooth(clamp((u - .64) / .08, 0, 1)); this.tool.x = q[0] + (this.tool.x - q[0]) * k; this.tool.y = q[1] + (this.tool.y - q[1]) * k; }      // корзина сначала стоит на земле
    // голова: держится прямее тела и качается вокруг шеи
    const up = turned(0, 1, 0), half: V = [up[0] * .45, 1, up[2] * .45], n = Math.hypot(...half), H: V = [neck[0] + half[0] / n * 49, neck[1] + half[1] / n * 49, neck[2] + half[2] / n * 49 + 2];
    const h1 = flat(H, view), h0 = R.head, side = view === 'f' ? 1 : -1;
    this.move('head', h0, h1, (g('tilt') + g('side') * .5) * side + (h1[0] - nek[0]) * .35);
    this.faceX = Math.sin(g('turn') * rad) * 24; this.faceY = Math.sin(g('nod') * rad) * 26;
    return this;
  }
  /** Точка тела после роста и полноты. */
  private fit(x: number, y: number): [number, number] { return [FOOT[0] + (x - FOOT[0]) * this.wide, FOOT[1] + (y - FOOT[1]) * this.tall]; }
  private set(b: Bone, a: number, bb: number, c: number, d: number, ax: number, ay: number, bx: number, by: number) { const i = BONE[b] * 6, m = this.m; m[i] = a; m[i + 1] = bb; m[i + 2] = c; m[i + 3] = d; m[i + 4] = bx - a * ax - c * ay; m[i + 5] = by - bb * ax - d * ay; }
  /** Кость целиком едет из a0 в a1 и поворачивается на угол. */
  private move(b: Bone, a0: V, a1: V, angle: number) {
    const c = Math.cos(angle * rad), s = Math.sin(angle * rad), [x, y] = this.fit(a1[0], a1[1]);
    if (b === 'head') this.set(b, c, s, -s, c, a0[0], a0[1], x, y + 49 * CP * (this.tall - 1)); else this.set(b, c * this.wide, s, -s, c * this.tall, a0[0], a0[1], x, y);
  }
  /** Кость из a0-b0 ложится на a1-b1. Когда она смотрит на нас, она укорачивается. */
  private stretch(bone: Bone, a0: V, b0: V, a1: V, b1: V, least = .42, most = 1.5) {
    const x0 = b0[0] - a0[0], y0 = b0[1] - a0[1], l0 = Math.hypot(x0, y0), [px, py] = this.fit(a1[0], a1[1]), [qx, qy] = this.fit(b1[0], b1[1]);
    let x1 = qx - px, y1 = qy - py; const l1 = Math.hypot(x1, y1), k = clamp(l1 / l0, least, most), ux = x0 / l0, uy = y0 / l0;
    if (l1 < 4) { const t = l1 / 4; x1 = x1 * t + ux * 4 * (1 - t); y1 = y1 * t + uy * 4 * (1 - t); }
    const n = Math.hypot(x1, y1) || 1, vx = x1 / n, vy = y1 / n, w = 1 + (this.wide - 1) * .7;
    this.set(bone, k * vx * ux + w * vy * uy, k * vy * ux - w * vx * uy, k * vx * uy - w * vy * ux, k * vy * uy + w * vx * ux, a0[0], a0[1], px, py);
  }
}
