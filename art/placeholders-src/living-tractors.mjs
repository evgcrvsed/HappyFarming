// Игрушечные тракторы и комбайн. Машина описана один раз в своих осях: f вперёд, l влево, u вверх,
// а виды спереди и сзади получаются поворотом. Проекция 2:1, как у клеток игры.
import { form, flat, ln, soft, tube, rim, tone, F } from './living-kit.mjs';

/** Кадр движения: i номер (null - стоит), y насколько корпус подпрыгнул, spin поворот мотовила комбайна, shake дрожь плуга и сеялки. */
const RUN = { i: null, y: 0, spin: 0, shake: 0 };
const C = .8, pal = (h, m, s, l, sh = l, hl = '#ffffff') => ({ h, m, s, l, sh, hl });
const RUBBER = pal('#7a7684', '#514d5a', '#3a3742', '#1c1a22', '#15131a', '#a9a5b4'), STEEL = pal('#f2f5fa', '#bcc4d1', '#8c95a6', '#3b4250', '#525b6b'), GOLD = pal('#ffe88a', '#f9c72f', '#d99a14', '#6f4606', '#8f5c0a', '#fffbe0'), WOOD = pal('#e6b77c', '#c18a4e', '#936030', '#4a2a10', '#5e3614', '#ffe6c0'), GREYD = pal('#8d8996', '#625e6c', '#48444f', '#1f1d25', '#1a1820', '#bdb9c8');
const GLASS = pal('#eafaff', '#aee0f2', '#74b8d6', '#2d5c74', '#4c8aa8');
const PAINT = {
  dig: pal('#ff8d74', '#e5402f', '#b22319', '#5a0f0a', '#6a120c', '#ffd8cc'), sow: pal('#86b8ff', '#3478e0', '#1e55b0', '#0d2a62', '#113272', '#d8e8ff'),
  water: pal('#8af0e4', '#22bfb6', '#108e8c', '#07464a', '#085458', '#dcfffa'), harvest: pal('#a6e27c', '#52b13c', '#35852a', '#153f12', '#1b4c16', '#e6ffd6'),
};

const convex = pts => {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = q => { const h = []; for (const v of q) { while (h.length > 1 && cr(h.at(-2), h.at(-1), v) <= .001) h.pop(); h.push(v); } return h.slice(0, -1); };
  return [...half(p), ...half(p.slice().reverse())];
};
/** Многоугольник со скруглёнными углами. */
const poly = (pts, r = 1.2) => {
  const n = pts.length; let d = '';
  pts.forEach((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]) || 1, lb = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1, ka = Math.min(r, la / 2) / la, kb = Math.min(r, lb / 2) / lb; d += `${i ? 'L' : 'M'}${F(p[0] + (a[0] - p[0]) * ka)} ${F(p[1] + (a[1] - p[1]) * ka)}Q${F(p[0])} ${F(p[1])} ${F(p[0] + (b[0] - p[0]) * kb)} ${F(p[1] + (b[1] - p[1]) * kb)}`; });
  return d + 'z';
};
const line = pts => 'M' + pts.map(p => p.map(F).join(' ')).join('L');
const turn = n => [...Array(n)].map((_, i) => i / n * Math.PI * 2);

/** Набор кистей для выбранного вида. */
function kit(dir) {
  const front = dir === 'f', P = front ? (f, l, u) => [(-f + l) * C, (f + l) * C / 2 - u - RUN.y] : (f, l, u) => [(-f - l) * C, (-f + l) * C / 2 - u - RUN.y];
  /** Брусок: f, l, u - пары границ; uF - высота переднего края крыши; k - насколько низ уже верха. art рисует детали по граням. */
  const box = (f, l, u, c, { uF = u[1], r = 1.4, v = 1.4, k = 0, o = .6, art } = {}) => {
    const t = tone(c), [f0, f1] = f, [l0, l1] = l, [u0, u1] = u, b = (x, a, z) => a + (z - a) * k * (x === a ? 1 : 0), fb0 = f0 + (f1 - f0) * k, fb1 = f1 - (f1 - f0) * k, lb0 = l0 + (l1 - l0) * k * .4, lb1 = l1 - (l1 - l0) * k * .4;
    const top = [P(f0, l0, u1), P(f1, l0, uF), P(f1, l1, uF), P(f0, l1, u1)], side = [P(fb0, lb1, u0), P(fb1, lb1, u0), P(f1, l1, uF), P(f0, l1, u1)], end = front ? [P(fb1, lb0, u0), P(fb1, lb1, u0), P(f1, l1, uF), P(f1, l0, uF)] : [P(fb0, lb0, u0), P(fb0, lb1, u0), P(f0, l1, u1), P(f0, l0, u1)];
    const all = convex([...top, ...side, ...end]), edge = front ? [top[1], top[2], top[3]] : [top[0], top[3], top[2]], down = front ? [top[2], side[1]] : [top[3], side[0]];
    // боковая грань смотрит вправо вниз в виде спереди и влево вниз в виде сзади, поэтому свет на ней разный
    return form(poly(all, r), c, { v, o, g: 0, inner: flat(line(top) + 'z', t.h) + flat(line(side) + 'z', front ? t.s : t.m) + flat(line(end) + 'z', front ? t.m : t.s) + (art ? art() : '') + ln(line(edge), t.hl, .8, .75) + ln(line(down), t.hl, .6, .4) });
  };
  const onSide = l => (f, u) => P(f, l, u), onEnd = f => (l, u) => P(f, l, u);
  const disk = (f, l, u, r, n = 40) => 'M' + turn(n).map(a => P(f + r * Math.cos(a), l, u + r * Math.sin(a)).map(F).join(' ')).join('L') + 'z';
  const diskE = (f, l, u, r, n = 28) => 'M' + turn(n).map(a => P(f, l + r * Math.cos(a), u + r * Math.sin(a)).map(F).join(' ')).join('L') + 'z';
  /** Колесо: центр (f,u), внутренний край l, ширина w. */
  const wheel = (f, l, r, w, { rimC = GOLD, phase = 0, far } = {}) => {
    const up = RUN.y, big = r >= 9, holes = RUN.i == null ? 5 : big ? 4 : 3; RUN.y = 0; // колесо стоит на земле, подпрыгивает только корпус
    if (RUN.i != null) phase = -RUN.i * (big ? 22.5 : 30) * Math.PI / 180;         // за четыре кадра узор ступицы и протектора возвращается на место
    try {
    const A = turn(40), a = A.map(q => P(f + r * Math.cos(q), l, r + r * Math.sin(q))), b = A.map(q => P(f + r * Math.cos(q), l + w, r + r * Math.sin(q))), n = RUN.i == null ? Math.round(r * 1.7) : big ? 20 : 15;
    const tread = turn(n).map(q => { const z = q + phase, p = [Math.cos(z), Math.sin(z)], y = [Math.cos(z + .1), Math.sin(z + .1)]; return line([P(f + r * p[0], l + w * .05, r + r * p[1]), P(f + r * y[0], l + w * .95, r + r * y[1])]); }).join('');
    return form(poly(convex([...a, ...b]), .6), RUBBER, { v: 1.6, o: .6, inner: ln(tread, RUBBER.l, 1.3, .8) }) + form(disk(f, l + w, r, r * .93), far ? GREYD : pal('#87838f', '#5e5a68', '#45414d', '#1c1a22'), { v: 1.1, o: .3 }) +
      form(disk(f, l + w, r, r * .6), far ? GREYD : rimC, { v: 1.2, o: .5 }) + (far ? '' : flat(disk(f, l + w, r, r * .4), tone(rimC).s, .75) + turn(holes).map(q => { const z = q + phase * (RUN.i == null ? 3 : 1); return flat(disk(f + r * .28 * Math.cos(z), l + w, r + r * .28 * Math.sin(z), r * (RUN.i == null ? .06 : .085)), tone(rimC).l, .7); }).join('') + form(disk(f, l + w, r, r * .17), rimC, { v: .6, o: .35 }));
    } finally { RUN.y = up; }
  };
  /** Крыло над колесом. */
  const fender = (f, l, r, w, c, a0 = 12, a1 = 158) => { const q = [...Array(15)].map((_, i) => (a0 + (a1 - a0) * i / 14) * Math.PI / 180), R = r + 2, arc = (R, l) => q.map(a => P(f + R * Math.cos(a), l, r + R * Math.sin(a))), A = arc(R, l), B = arc(R, l + w), D = arc(R - 3.2, l + w).reverse(); return form([poly([...A, ...B.slice().reverse()], .5), poly([...B, ...D], .5)], c, { v: 1, o: .55, join: 1, inner: flat(line([...B, ...D]) + 'z', front ? tone(c).s : tone(c).m) + ln(line(B), tone(c).hl, .7, .7) }); };
  const bar = (a, b, r, c = STEEL) => form(tube([[...P(...a), r], [...P(...b), r]], [1, 1], 2), c, { v: r * .7, o: .5 });
  const lamp = (l, u, r, f, c) => form(diskE(f, l, u, r), c, { v: .8, o: .5 }) + flat(diskE(f, l - r * .3, u + r * .35, r * .3), '#ffffff', .95);
  return { front, P, box, onSide, onEnd, disk, diskE, wheel, fender, bar, lamp, convex };
}

const LAMP = pal('#fffef0', '#ffeeb0', '#f0c860', '#6f4606', '#c08a20');
/** Кабина со стёклами: стойки цвета машины, внутри видно пусто. */
function cab(K, f, l, u, c, roofC) {
  const { box, onSide, onEnd, front } = K, t = tone(c), mid = u[0] + (u[1] - u[0]) * .44, S = onSide(l[1]), E = onEnd(front ? f[1] : f[0]);
  const pane = q => form(poly(q, 1.1), GLASS, { v: .9, o: .45, inner: flat(line([[q[0][0] * .75 + q[1][0] * .25, q[0][1] * .75 + q[1][1] * .25], [q[0][0] * .5 + q[1][0] * .5, q[0][1] * .5 + q[1][1] * .5], [q[3][0] * .3 + q[2][0] * .7, q[3][1] * .3 + q[2][1] * .7], [q[3][0] * .55 + q[2][0] * .45, q[3][1] * .55 + q[2][1] * .45]]) + 'z', '#ffffff', .6) }), i = 1.5;
  return box(f, l, u, c, { r: 1.6 }) + pane([S(f[0] + i, mid), S(f[1] - i, mid), S(f[1] - i, u[1] - 1), S(f[0] + i, u[1] - 1)]) + pane([E(l[0] + i, mid), E(l[1] - i, mid), E(l[1] - i, u[1] - 1), E(l[0] + i, u[1] - 1)]) +
    ln(line([S(f[0] + 1.6, mid - 3), S(f[1] - 1.6, mid - 3)]), t.hl, .7, .45) + box([f[0] - 1.6, f[1] + 2.4], [l[0] - 1.4, l[1] + 1.4], [u[1], u[1] + 3], roofC, { r: 1.6 });
}

// ------------------------------------------------------------ навесные орудия: h - высота подъёма
const TOOLS = {
  dig: (K, work) => {
    const h = (work ? 0 : 9) + RUN.shake, { P, bar, box, front } = K, f = -27; let s = bar([-12, 3, 10], [f + 2, 3, h + 11], 1.2, GREYD) + bar([-12, -3, 10], [f + 2, -3, h + 11], 1.2, GREYD);
    const share = l => bar([f, l, h + 11], [f - 1, l, h + 4], 1.3, GREYD) + form(poly([P(f + 5.4, l + 1, h - 1.4), P(f + 1.6, l + 2.6, h - .6), P(f - 4, l + 3.4, h + 2.4), P(f - 5, l + 2.4, h + 8), P(f - 1.6, l, h + 8.4), P(f + 1.6, l - .6, h + 3.6)], 1.6), STEEL, { v: 1.4, o: .6 }) + ln(line([P(f + 3.4, l + 1.2, h), P(f - 3, l + 2.8, h + 3.6), P(f - 4, l + 2.2, h + 7)]), '#ffffff', .8, .8);
    const beam = box([f - 1.4, f + 1.4], [-13, 13], [h + 10, h + 13], PAINT.dig, { r: .9, v: .8 });
    return s + (front ? [-9, 0, 9].map(share).join('') + beam : [-9, 0, 9].map(share).join('') + beam);
  },
  sow: (K, work) => {
    const h = (work ? 0 : 7) + RUN.shake, { P, bar, box, wheel, front, onSide } = K, f0 = -30, f1 = -19, tubes = [-10, -5, 0, 5, 10].map(l => bar([-25, l, h + 10], [-26.5, l, h + 1.4], .95, STEEL) + form(K.disk(-26.6, l + .6, h + 2, 2), STEEL, { v: .6, o: .45 })).join('');
    const seeds = () => { const q = [P(f0 + 1.6, -11.4, h + 21), P(f1 - 1.6, -11.4, h + 21), P(f1 - 1.6, 11.4, h + 21), P(f0 + 1.6, 11.4, h + 21)]; let g = flat(line(q) + 'z', '#8a5a2a') + flat(line(q.map(([x, y]) => [x, y + .8])) + 'z', '#f3d590'); for (let i = 0; i < 26; i++) { const p = P(f0 + 2.6 + (i * 3.7) % 6.4, -10 + (i * 7.9) % 20.4, h + 20.6); g += flat(`M${F(p[0] - .8)} ${F(p[1])}a.8 .55 0 1 0 1.6 0a.8 .55 0 1 0 -1.6 0z`, i % 2 ? '#d9ac58' : '#fff0c4'); } return g; };
    const plank = (() => { const S = onSide(13), E = K.onEnd(front ? f1 : f0); return () => [14.6, 18].map(u => ln(line([S(f0 + .8, h + u), S(f1 - .8, h + u)]) + line([E(-13, h + u), E(13, h + u)]), WOOD.l, .55, .55)).join(''); })();
    return bar([-12, 3, 10], [f1, 3, h + 12], 1.2, GREYD) + bar([-12, -3, 10], [f1, -3, h + 12], 1.2, GREYD) + tubes + box([f0, f1], [-13, 13], [h + 10, h + 21], WOOD, { r: 1.4, k: .16, art: () => plank() + seeds() });
  },
  water: (K, work) => {
    const { P, bar, front } = K, f = -25, r = 8.6, u = 16.6, L = 11, A = turn(40), end = l => A.map(q => P(f + r * Math.cos(q), l, u + r * Math.sin(q))), arc = (l, k = 1) => line([...Array(19)].map((_, i) => { const a = ((front ? -40 : 40) + 180 * i / 18) * Math.PI / 180; return P(f + r * k * Math.cos(a), l, u + r * k * Math.sin(a)); }));
    const barrel = form(poly(K.convex([...end(-L), ...end(L)]), .8), WOOD, { v: 2.2, o: .6, inner: [...Array(9)].map((_, i) => { const a = ((front ? -30 : 50) + i * 20) * Math.PI / 180; return ln(line([P(f + r * Math.cos(a), -L, u + r * Math.sin(a)), P(f + r * Math.cos(a), L, u + r * Math.sin(a))]), WOOD.l, .5, .45); }).join('') + [-7.4, 0, 7.4].map(l => ln(arc(l), '#6c7484', 2.5) + ln(arc(l), '#c3cad6', 1.3)).join('') }) + form(K.disk(f, L, u, r * .94), WOOD, { v: 1.2, o: .5, inner: [-5, -1.6, 1.8, 5.2].map(x => ln(line([P(f + x, L, u - 9), P(f + x, L, u + 9)]), WOOD.l, .5, .5)).join('') }) + form(K.disk(f, L, u, 2), GOLD, { v: .6, o: .4 }) + form(poly(K.convex(turn(16).map(q => P(f + 2.6 * Math.cos(q), 2.6 * Math.sin(q), u + r + 1.6)).concat(turn(16).map(q => P(f + 2.6 * Math.cos(q), 2.6 * Math.sin(q), u + r - .6)))), .5), STEEL, { v: .7, o: .45 });
    const fb = f - 11, nozzle = l => form(poly([P(fb, l - 1, 9), P(fb, l + 1, 9), P(fb, l + 1.7, 5.6), P(fb, l - 1.7, 5.6)], .4), GOLD, { v: .5, o: .45 });
    const boom = work ? bar([fb, -19, 10], [fb, 19, 10], 1.15, STEEL) + [-17, -11.4, -5.7, 0, 5.7, 11.4, 17].map(nozzle).join('') + bar([fb, 8, 10], [fb, 8, 13], 1.5, PAINT.water) + bar([fb, -8, 10], [fb, -8, 13], 1.5, PAINT.water) : bar([fb, -9, 10], [fb, 9, 10], 1.15, STEEL) + [-5.7, 0, 5.7].map(nozzle).join('') + [[-9, -7], [9, 7]].map(([a, b]) => bar([fb, a, 10], [fb, b, 28], 1.1, STEEL) + [15, 20, 25].map(q => form(K.disk(fb, a + (b - a) * (q - 10) / 18, q, 1.2), GOLD, { v: .4, o: .4 })).join('')).join('');
    const frame = bar([-12, 4, 9], [fb, 4, 9], 1.2, GREYD) + bar([-12, -4, 9], [fb, -4, 9], 1.2, GREYD), prop = bar([fb, 0, 10], [f, 0, 10], 1.2, GREYD);
    return front ? frame + prop + boom + barrel : frame + barrel + boom;
  },
};

/** Трактор. kind: dig (плуг), sow (сеялка), water (поливалка). */
function tractor(kind, work, dir) {
  const K = kit(dir), { front, P, box, wheel, fender, bar, lamp, onSide, onEnd } = K, c = PAINT[kind], t = tone(c), ph = work ? .22 : 0, cream = pal('#ffffff', '#fff3d6', '#e0c79a', t.l, t.sh);
  const S = onSide(5.8), E = onEnd(18), hood = box([1, 18], [-5.8, 5.8], [9, 25], c, { uF: 21.6, r: 2, art: () => flat(line([S(1, 17.4), S(18, 16), S(18, 13.6), S(1, 15)]) + 'z', cream.m, .95) }) +
    (front ? form(poly([E(-2.4, 9.8), E(2.4, 9.8), E(2.4, 18.6), E(-2.4, 18.6)], 1.2), GREYD, { v: .6, o: .45, inner: [12, 14.2, 16.4].map(u => ln(line([E(-3, u), E(3, u)]), '#d5d9e2', .8)).join('') }) + lamp(-4, 17, 2.5, 18, LAMP) + lamp(4, 17, 2.5, 18, LAMP) : '') + [5, 8, 11].map(f => ln(line([S(f, 20), S(f + 1.6, 22.4)]), t.l, .8, .65)).join('');
  const pipe = bar([10, 1.6, 23], [10, 1.6, 36], 1.35, GREYD) + bar([10, 1.6, 34], [10, 1.6, 36.4], 1.9, STEEL), bump = box([18, 20.4], [-5.6, 5.6], [6.4, 9.6], STEEL, { r: 1, v: .8 }), chassis = box([-11, 17], [-4, 4], [6, 10], GREYD, { r: 1, v: .8 });
  const cabin = cab(K, [-12, 1.4], [-7, 7], [10, 39], c, cream), rear = onEnd(-12), tail = front ? '' : [-5, 5].map(l => form(poly([rear(l - 1.3, 13), rear(l + 1.3, 13), rear(l + 1.3, 17), rear(l - 1.3, 17)], .6), pal('#ff9a86', '#e8402f', '#b22319', '#5a0f0a'), { v: .5, o: .4 })).join('') + form(poly([rear(-2.4, 13), rear(2.4, 13), rear(2.4, 16.4), rear(-2.4, 16.4)], .5), GOLD, { v: .5, o: .4 });
  const big = 11.6, R = [wheel(-6, -11, big, 4.6, { far: 1, phase: ph }), wheel(11.4, -10, 7, 3.6, { far: 1, phase: ph })], N = [wheel(-6, 7.2, big, 5, { phase: ph }) + fender(-6, 7, big, 5.4, c), wheel(11.4, 6.6, 7, 4, { phase: ph })], tool = TOOLS[kind](K, work), axle = bar([11.4, -7, 7], [11.4, 8, 7], 1.4, GREYD);
  return front ? tool + R[0] + fender(-6, -11.4, big, 4.6, c) + chassis + axle + R[1] + cabin + hood + pipe + bump + N[0] + N[1] : R[1] + bump + axle + R[0] + chassis + hood + pipe + fender(-6, -11.4, big, 4.6, c) + cabin + tail + N[1] + N[0] + tool;
}

/** Комбайн с жёлтым мотовилом впереди. */
function combine(work, dir) {
  const K = kit(dir), { front, P, box, wheel, bar, lamp, onSide, onEnd } = K, c = PAINT.harvest, t = tone(c), ph = work ? .22 : 0, h = work ? 0 : 7, f = 25, r = 6.4, a0 = (work ? .55 : 0) + RUN.spin;
  const corners = turn(6).map(a => [f + r * Math.cos(a + a0), h + 8 + r * Math.sin(a + a0)]), spokes = l => corners.map(([x, u]) => bar([f, l, h + 8], [x, l, u], .75, GOLD)).join('') + ln(line([...corners, corners[0]].map(([x, u]) => P(x, l, u))), GOLD.l, 1.9) + ln(line([...corners, corners[0]].map(([x, u]) => P(x, l, u))), GOLD.m, 1);
  const near = q => front ? q[0] : -q[0], bars = corners.slice().sort((a, b) => near(a) - near(b)), slat = ([x, u]) => bar([x, -14, u], [x, 14, u], 1.05, GOLD), mid = front ? 3 : 3;
  const reel = spokes(-14) + bars.slice(0, mid).map(slat).join('') + bar([f, -14, h + 8], [f, 14, h + 8], 1.2, STEEL) + bars.slice(mid).map(slat).join('') + spokes(14);
  const header = box([15.4, 20], [-14.6, 14.6], [h + 1.4, h + 11], c, { r: 1.2, uF: h + 6 }) + box([19, 30], [-14.6, 14.6], [h + .4, h + 2.6], STEEL, { r: .8, v: .7 }), feeder = box([8, 17], [-4.6, 4.6], [h * .6 + 4, 14], t.s, { uF: h + 9, r: 1.2 });
  const S = onSide(8.6), stripe = () => flat(line([S(-19, 18), S(7, 18), S(7, 15.4), S(-19, 15.4)]) + 'z', GOLD.m), body = box([-19, 6], [-8.6, 8.6], [8, 27], c, { r: 2.2, art: stripe }) + [-15, -12, -9].map(x => ln(line([S(x, 21), S(x + 1.8, 24.4)]), t.l, .8, .65)).join('');
  const grain = () => { let g = flat(line([P(-15.6, -6, 32), P(-1.4, -6, 32), P(-1.4, 6, 32), P(-15.6, 6, 32)]) + 'z', '#f6c94a'); for (let i = 0; i < 24; i++) { const p = P(-14.6 + (i * 5.3) % 12.6, -5 + (i * 3.7) % 10.4, 32); g += flat(`M${F(p[0] - .8)} ${F(p[1])}a.8 .55 0 1 0 1.6 0a.8 .55 0 1 0 -1.6 0z`, i % 2 ? '#d99a14' : '#fff0b0'); } return g; };
  const tank = box([-17, 0], [-7.4, 7.4], [27, 32], t.h, { r: 1.4, art: grain }), cabin = cab(K, [1, 12.4], [-7.6, 7.6], [13, 39], c, pal('#ffffff', '#fff3d6', '#e0c79a', t.l, t.sh)), chute = bar([-8, 9.4, 29], [-24, 9.4, 33], 1.9, GOLD);
  const E = onEnd(12.4), eyes = front ? lamp(-5, 16.6, 2.3, 12.4, LAMP) + lamp(5, 16.6, 2.3, 12.4, LAMP) : '', B = onEnd(-19), tail = front ? '' : form(poly([B(-5, 9.4), B(5, 9.4), B(5, 15), B(-5, 15)], 1), GREYD, { v: .8, o: .45, inner: [11, 13].map(u => ln(line([B(-6, u), B(6, u)]), '#d5d9e2', .8)).join('') }) + [-6.4, 6.4].map(l => form(K.diskE(-19, l, 21, 1.7), pal('#ff9a86', '#e8402f', '#b22319', '#5a0f0a'), { v: .5, o: .4 })).join('');
  const R = [wheel(-13, -10.6, 6.6, 3.6, { far: 1, phase: ph }), wheel(5, -12, 10, 4.4, { far: 1, phase: ph })], N = [wheel(-13, 7, 6.6, 3.8, { phase: ph }), wheel(5, 8.4, 10, 5, { phase: ph })];
  return front ? R[0] + R[1] + body + tank + chute + N[0] + feeder + cabin + eyes + N[1] + header + reel : reel + header + feeder + R[1] + R[0] + cabin + body + tank + tail + chute + N[1] + N[0];
}

/** Машина: kind dig, sow, water, harvest; action drive или work; dir f или b. Колёса касаются земли в (0,0). */
export const machine = (kind, action = 'drive', dir = 'f') => rim(`<g transform="translate(0 -9)">${kind === 'harvest' ? combine(action === 'work', dir) : tractor(kind, action === 'work', dir)}</g>`, .8);

const HOP = [0, .8, .15, -.55];
/** Кадр 1-4 машины: колёса крутятся, корпус подпрыгивает, за работой дрожит плуг и крутится мотовило. */
export function filmMachine(kind, action, dir, n) {
  const work = action === 'work'; Object.assign(RUN, { i: n - 1, y: HOP[n - 1], spin: work ? -(n - 1) * Math.PI / 12 : 0, shake: work ? [0, .35, -.25, .15][n - 1] : 0 });
  try { return machine(kind, action, dir); } finally { Object.assign(RUN, { i: null, y: 0, spin: 0, shake: 0 }); }
}
