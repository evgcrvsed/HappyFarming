// Кузница: станки, мелкие части и товары, нарисованные кодом. Как только появится настоящий рисунок (hall_mill, item_%mayo), игра берёт его.
import { CanvasSource, Texture } from 'pixi.js';
import { GOODS, MACHINES } from '../shared/data.ts';
import { icon, snip, type Art } from './assets.ts';
import type { Bit } from './swarm.ts';
import { KEYS } from '../shared/works.ts';
import { h, weak } from './dom.ts';

export type Ink = CanvasRenderingContext2D;
/** Клетка цеха на экране: цех виден сверху, у предметов видны верх и немного перед. */
export const CELL = 64;
const part = (c: string) => [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16));
export const mix = (a: string, b: string, k: number) => { const p = part(a), q = part(b); return p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
/** Светлее - к сливочному, темнее - к лиловому: так красит тени вся игра. */
export const lit = (c: string, k: number) => '#' + (k > 0 ? mix(c, 'fff4dd', k) : mix(c, '4b3550', -k));
const STEEL = 'c3cbd1', DARK = '6d5d5a', BRASS = 'dcab55', COPPER = 'cd8457', WOOD = 'b7834f', CREAM = 'f6ead2', FIRE = 'ffb04a';

type P3 = [number, number, number];
/** Набор кубиков: коробки, бочки, трубы. На ферме здание завода стоит наискосок, как всё на ней, а в цеху станки видны сверху и чуть спереди: из одного описания выходят оба вида. Точка отсчёта - верхний угол места, z вверх. */
class Kit {
  g: Ink; private ox: number; private oy: number; private top: number; private R: number; private S: number; private Z: number; private E: number;
  /** top - сколько точек в единице, если вид сверху. Ноль - наискосок. */
  constructor(g: Ink, ox: number, oy: number, top = 0) { this.g = g; this.ox = ox; this.oy = oy; this.top = top; this.R = top || 45; this.S = top ? top / 45 : 1; this.Z = top ? top / 45 * .42 : 1; this.E = top ? .84 : .5; g.lineJoin = g.lineCap = 'round'; }
  p(x: number, y: number, z = 0): [number, number] { return this.top ? [this.ox + x * this.top, this.oy + y * this.top - z * this.Z] : [this.ox + (x - y) * 32, this.oy + (x + y) * 16 - z]; }
  poly(pts: [number, number][], fill: string | CanvasGradient, line = 1.6) { const { g } = this; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fillStyle = fill; g.fill(); if (line) { g.strokeStyle = fill; g.lineWidth = line; g.stroke(); } }
  private down(y0: number, y1: number, a: string, b: string) { const q = this.g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, a); q.addColorStop(1, b); return q; }
  private edge(pts: [number, number][], a = .6, w = 1.3 * this.S) { const { g } = this; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.strokeStyle = `rgba(255,248,228,${a})`; g.lineWidth = w; g.stroke(); }
  box(x: number, y: number, z: number, w: number, d: number, h: number, c: string) {
    const A = this.p(x, y + d, z), B = this.p(x + w, y + d, z), C = this.p(x + w, y, z), k = h * this.Z, up = (q: [number, number]): [number, number] => [q[0], q[1] - k];
    if (this.top) {                                                                         // сверху: крышка со скруглёнными углами и полоса переда
      const { g } = this, [l, t] = up(this.p(x, y, z)), r = Math.min(9, w * this.top * .14, d * this.top * .14), W = w * this.top, D = d * this.top; g.beginPath(); g.roundRect(l, t + r, W, D + k - r, [0, 0, r, r]); g.fillStyle = this.down(t + D, t + D + k, lit(c, -.1), lit(c, -.36)); g.fill();
      const q = g.createLinearGradient(l, t, l + W * .5, t + D); q.addColorStop(0, lit(c, .42)); q.addColorStop(1, lit(c, .16)); g.beginPath(); g.roundRect(l, t, W, D, r); g.fillStyle = q; g.fill(); g.beginPath(); g.roundRect(l + 1.2, t + 1.2, W - 2.4, D - 2.4, r * .9); g.strokeStyle = 'rgba(255,248,228,.5)'; g.lineWidth = 2; g.stroke(); return;
    }
    this.poly([A, B, up(B), up(A)], this.down(A[1] - h, B[1], lit(c, .16), lit(c, -.12)));
    this.poly([B, C, up(C), up(B)], this.down(C[1] - h, B[1], lit(c, -.14), lit(c, -.36)));
    this.poly([up(A), up(B), up(C), up(this.p(x, y, z))], lit(c, .36));
    this.edge([up(A), up(B), up(C)]);
  }
  /** Бочка или конус: r0 внизу, r1 вверху. */
  cyl(x: number, y: number, z: number, r0: number, h: number, c: string, r1 = r0, top = lit(c, .34)) {
    const { g, E } = this, [px, py] = this.p(x, y, z), a = r0 * this.R, b = r1 * this.R, k = h * this.Z, q = g.createLinearGradient(px - Math.max(a, b), 0, px + Math.max(a, b), 0);
    for (const [t, v] of [[0, -.06], [.24, .3], [.55, 0], [.85, -.28], [1, -.38]]) q.addColorStop(t, lit(c, v));
    g.beginPath(); g.moveTo(px - a, py); g.ellipse(px, py, a, a * E, 0, Math.PI, 0, true); g.lineTo(px + b, py - k); g.ellipse(px, py - k, b, b * E, 0, 0, Math.PI, true); g.closePath(); g.fillStyle = q; g.fill();
    if (this.top && b > a) { g.beginPath(); g.ellipse(px, py - k * .5, (a + b) / 2, (a + b) / 2 * E, 0, 0, 7); g.fillStyle = q; g.fill(); }
    g.beginPath(); g.ellipse(px, py - k, b, b * E, 0, 0, 7); g.fillStyle = top; g.fill(); g.strokeStyle = 'rgba(255,248,228,.55)'; g.lineWidth = 1.2 * this.S; g.stroke();
  }
  /** Купол сверху бочки. */
  dome(x: number, y: number, z: number, r: number, h: number, c: string) {
    const { g, E } = this, [px, py] = this.p(x, y, z), a = r * this.R, k = h * this.Z;
    if (this.top) { const q = g.createRadialGradient(px - a * .3, py - k - a * .3, a * .05, px, py - k * .6, a * 1.1); q.addColorStop(0, lit(c, .7)); q.addColorStop(.5, lit(c, .12)); q.addColorStop(1, lit(c, -.3)); g.beginPath(); g.ellipse(px, py - k * .5, a, a * E + k * .3, 0, 0, 7); g.fillStyle = q; g.fill(); return; }
    const q = g.createRadialGradient(px - a * .35, py - h * .75, 1, px, py - h * .2, a * 1.25);
    q.addColorStop(0, lit(c, .62)); q.addColorStop(.45, lit(c, .06)); q.addColorStop(1, lit(c, -.34));
    g.beginPath(); g.moveTo(px - a, py); g.bezierCurveTo(px - a, py - h * 1.28, px + a, py - h * 1.28, px + a, py); g.ellipse(px, py, a, a / 2, 0, 0, Math.PI); g.closePath(); g.fillStyle = q; g.fill();
  }
  hoop(x: number, y: number, z: number, r: number, c: string, w = 3) { const { g, E, R, S } = this, [px, py] = this.p(x, y, z); g.beginPath(); g.ellipse(px, py, r * R + .6, (r * R + .6) * E, 0, .06, Math.PI - .06); g.strokeStyle = lit(c, -.1); g.lineWidth = w * S; g.stroke(); g.beginPath(); g.ellipse(px, py - .8 * S, r * R + .6, (r * R + .6) * E, 0, 1.7, Math.PI - .5); g.strokeStyle = lit(c, .5); g.lineWidth = w * .4 * S; g.stroke(); }
  pipe(pts: P3[], w0: number, c: string) { const { g, S } = this, w = w0 * S, line = pts.map(q => this.p(...q)), go = (dx: number, dy: number) => { g.beginPath(); line.forEach(([x, y], i) => i ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy)); }; go(0, 0); g.strokeStyle = lit(c, -.34); g.lineWidth = w; g.stroke(); go(-.5 * S, -.4 * S); g.strokeStyle = lit(c, .02); g.lineWidth = w * .72; g.stroke(); go(-w * .16, -w * .16); g.strokeStyle = lit(c, .55); g.lineWidth = w * .22; g.stroke(); }
  /** Четырёхугольник на стене: l - стена к зрителю, r - правая, сверху её не видно. */
  private face(side: 'l' | 'r', x: number, y: number, z: number, w: number, h: number): [number, number][] { const e = side === 'l' ? this.p(x + w, y, z) : this.p(x, y - w, z), s = this.p(x, y, z), k = h * this.Z; return [s, e, [e[0], e[1] - k], [s[0], s[1] - k]]; }
  panel(side: 'l' | 'r', x: number, y: number, z: number, w: number, h: number, c: string, line = 1.4) { if (this.top && side === 'r') return; this.poly(this.face(side, x, y, z, w, h), c, line); }
  /** Окошко с огнём внутри. */
  mouth(side: 'l' | 'r', x: number, y: number, z: number, w: number, h: number, c = FIRE) { if (this.top && side === 'r') return; const q = this.face(side, x, y, z, w, h), [a, , , d] = q; this.poly(q, lit(DARK, -.3), 4); const f = this.g.createLinearGradient(0, d[1], 0, a[1] + 6); f.addColorStop(0, lit(c, -.05)); f.addColorStop(1, lit(c, .65)); this.poly(q, f, .5); }
  dial(side: 'l' | 'r', x: number, y: number, z: number, r = 6) { if (this.top && side === 'r') return; const { g } = this, [px, py] = this.p(x, y, z), k = r * (this.top ? this.S * .8 : 1); g.save(); g.translate(px, py); if (!this.top) g.transform(1, side === 'l' ? .5 : -.5, 0, 1, 0, 0); g.beginPath(); g.arc(0, 0, k, 0, 7); g.fillStyle = lit(BRASS, -.1); g.fill(); g.beginPath(); g.arc(0, 0, k * .74, 0, 7); g.fillStyle = '#fffaf0'; g.fill(); g.beginPath(); g.moveTo(0, 0); g.lineTo(k * .34, -k * .44); g.strokeStyle = '#b04a40'; g.lineWidth = 1.2 * this.S; g.stroke(); g.restore(); }
  /** Полосатый край площадки. */
  stripes(x: number, y: number, z: number, w: number, d: number) { for (let i = 0, n = Math.round(w * 5); i < n; i++) this.panel('l', x + w * i / n, y + d, z, w / n, 6, i & 1 ? '#6a5a55' : lit('f0c04c', .1), .4); for (let i = 0, n = Math.round(d * 5); i < n; i++) this.panel('r', x + w, y + d - d * i / n, z, d / n, 6, i & 1 ? '#584a4c' : lit('f0c04c', -.16), .4); }
  base(c = 'a3958a') { this.box(.06, .06, 0, 1.88, 1.88, 8, c); this.stripes(.08, .06, 1, 1.84, 1.88); }
  arrow(x: number, y: number, z: number, d: number, s = .3, c = 'rgba(255,250,236,.95)') { const u = [[1, 0], [0, 1], [-1, 0], [0, -1]][d], v = [-u[1], u[0]], q = (a: number, b: number) => this.p(x + (u[0] * a + v[0] * b) * s, y + (u[1] * a + v[1] * b) * s, z); this.poly([q(1, 0), q(-.1, .85), q(-.1, .32), q(-1, .32), q(-1, -.32), q(-.1, -.32), q(-.1, -.85)], c, .8); }
  /** Круглый винт сверху: вентилятор или площадка дрона. */
  ring(x: number, y: number, z: number, r: number, c: string, w = 3) { const { g, E, R, S } = this, [px, py] = this.p(x, y, z); g.beginPath(); g.ellipse(px, py, r * R, r * R * E, 0, 0, 7); g.strokeStyle = c; g.lineWidth = w * S; g.stroke(); }
}

// ------------------------------------------------------------ станки
type Draw = (k: Kit, c: string) => void;
const DRAW: Record<string, Draw> = {
  mill(k, c) { k.base(); k.box(.3, .3, 7, 1.4, 1.4, 30, c); k.panel('l', .5, 1.7, 14, .5, 14, lit(WOOD, -.1)); k.dial('r', 1.7, .75, 28); k.cyl(1, 1, 37, .62, 9, 'a9a29a'); k.cyl(1, 1, 46, .6, 9, 'c4bcb2'); k.cyl(1, 1, 55, .16, 5, DARK); k.cyl(1, 1, 58, .2, 24, COPPER, .52, lit('8a6a3c', -.1)); k.hoop(1, 1, 79, .5, BRASS, 2.4); },
  press(k, c) { k.base(); k.box(.3, .3, 7, 1.4, 1.4, 20, c); k.dial('r', 1.7, .8, 18); k.cyl(1, 1, 27, .5, 20, STEEL); k.hoop(1, 1, 33, .5, BRASS); k.box(.24, .9, 27, .18, .2, 62, BRASS); k.box(1.58, .9, 27, .18, .2, 62, BRASS); k.box(.2, .82, 87, 1.6, .36, 12, lit(c, -.1).slice(1)); k.cyl(1, 1, 99, .3, 5, BRASS); },
  evap(k, c) { k.base(); k.box(.22, .22, 7, 1.56, 1.56, 18, 'b06a50'); k.mouth('l', .62, 1.78, 11, .7, 9); k.cyl(1, 1, 25, .78, 20, COPPER, .86, lit('a7d3e4', .1)); k.hoop(1, 1, 33, .81, BRASS); k.pipe([[1.7, .3, 25], [1.7, .3, 84], [.9, .3, 84]], 7, c); k.pipe([[.4, 1.1, 48], [1.5, 1.2, 48]], 3, STEEL); k.dial('r', 1.78, .9, 17); },
  stove(k, c) { k.base(); k.box(.22, .22, 7, 1.56, 1.56, 32, c); k.mouth('l', .5, 1.78, 13, .9, 15); k.panel('l', .4, 1.78, 31, 1.2, 4, lit(DARK, .1)); k.panel('r', 1.78, 1.5, 14, 1, 18, lit(c, -.45)); k.box(.3, .3, 39, 1.4, 1.4, 3, DARK); for (const [x, y] of [[.65, .65], [1.35, .7], [.7, 1.35]]) { k.cyl(x, y, 42, .23, 2, 'e0673a', .23, lit(FIRE, .15)); } k.cyl(1.32, 1.3, 42, .3, 10, STEEL, .32, lit('f0c050', .1)); k.pipe([[.42, .42, 42], [.42, .42, 104]], 12, lit(c, -.1).slice(1)); k.cyl(.42, .42, 102, .17, 5, DARK); },
  mixer(k, c) { k.base(); k.box(.3, .3, 7, 1.4, 1.4, 14, c); k.box(.24, .24, 21, .5, .6, 62, c); k.cyl(1.1, 1.14, 21, .4, 26, STEEL, .56, lit('fbeccb', .2)); k.hoop(1.1, 1.14, 42, .53, BRASS, 2); k.box(.24, .28, 74, 1.3, .9, 18, c); k.dial('r', 1.54, .75, 84); k.cyl(1.1, 1, 62, .1, 14, DARK); k.box(.4, .4, 92, .5, .4, 5, BRASS); },
  oven(k, c) { k.base(); k.box(.16, .16, 7, 1.68, 1.68, 46, c); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) k.panel('l', .24 + j * .4 + (i & 1) * .1, 1.84, 11 + i * 10, .28, 6, lit(c, .14 - (i + j) % 3 * .06), .3); k.mouth('l', .52, 1.84, 14, .92, 20); k.panel('r', 1.84, 1.6, 16, 1.2, 22, lit(c, -.46)); k.dial('r', 1.84, .4, 40, 5); k.box(.1, .1, 53, 1.8, 1.8, 5, CREAM); k.box(.32, .32, 58, .5, .5, 50, c); k.box(.26, .26, 108, .62, .62, 5, CREAM); k.cyl(1.25, 1.2, 58, .3, 6, STEEL); },
  pot(k, c) { k.base(); k.box(.3, .3, 7, 1.4, 1.4, 12, DARK); k.mouth('l', .62, 1.7, 9, .7, 8); k.cyl(1, 1, 19, .62, 36, c, .8); k.hoop(1, 1, 28, .68, BRASS); k.hoop(1, 1, 46, .77, BRASS); k.dome(1, 1, 55, .78, 20, lit(c, .1).slice(1)); k.cyl(1, 1, 74, .13, 7, BRASS); k.pipe([[1.55, .45, 50], [1.75, .25, 74], [1.75, .25, 100]], 7, STEEL); k.dial('l', .8, 1.72, 40, 7); },
  sep(k, c) { k.base(); k.cyl(.68, .78, 7, .46, 52, c); k.hoop(.68, .78, 20, .46, BRASS); k.hoop(.68, .78, 44, .46, BRASS); k.dome(.68, .78, 59, .46, 16, c); k.cyl(1.38, 1.3, 7, .4, 34, CREAM); k.hoop(1.38, 1.3, 30, .4, BRASS); k.dome(1.38, 1.3, 41, .4, 12, CREAM); k.pipe([[.68, .78, 74], [.68, .78, 88], [1.38, 1.3, 88], [1.38, 1.3, 52]], 6, COPPER); k.dial('l', .5, 1.2, 40, 6); },
  ferm(k, c) { k.base(); for (const [x, y, r, h] of [[.62, .72, .46, 46], [1.36, 1.24, .44, 38]]) { k.cyl(x, y, 7, r * .9, h, c, r, lit(c, .2)); k.hoop(x, y, 14, r * .92, STEEL); k.hoop(x, y, 7 + h * .55, r * .97, STEEL); k.hoop(x, y, h + 1, r, STEEL); k.cyl(x, y, 7 + h, .1, 6, DARK); k.pipe([[x, y, 13 + h], [x, y, 20 + h], [x + .16, y - .16, 20 + h], [x + .16, y - .16, 15 + h]], 3.4, 'cfe6ea'); } k.pipe([[.95, 1.5, 12], [1, 1.75, 12]], 5, BRASS); },
  cutter(k, c) { k.base(); k.box(.2, .3, 7, 1.6, 1.4, 26, c); k.panel('l', .4, 1.7, 13, 1.2, 9, lit(DARK, -.1)); k.box(.3, .4, 33, 1.4, 1.2, 4, STEEL); k.box(.86, .34, 37, .2, 1.3, 7, DARK); k.box(1.45, .5, 37, .26, .9, 30, c); k.box(.5, .7, 60, 1.2, .5, 9, c); k.dial('r', 1.8, .8, 22); },
  glass(k, c) { k.base(); k.cyl(1, 1, 7, .82, 26, c, .78); for (const z of [13, 22, 30]) k.hoop(1, 1, z, .8, 'a85a34', 1.6); k.dome(1, 1, 33, .78, 34, c); k.mouth('l', .72, 1.72, 17, .55, 16, 'ff9a3c'); k.cyl(1, 1, 58, .22, 40, lit(c, -.12).slice(1), .18); k.cyl(1, 1, 96, .24, 5, DARK); k.box(1.45, 1.3, 7, .4, .4, 10, WOOD); k.cyl(1.65, 1.5, 17, .1, 13, 'bfe3df'); },
  paper(k, c) { k.base(); k.box(.2, .25, 7, 1.6, 1.5, 22, c); k.panel('l', .35, 1.75, 12, 1.3, 11, lit(c, -.3)); for (const [x, z, r] of [[.55, 38, .26], [1.05, 46, .3], [1.5, 36, .22]]) { k.pipe([[x, .4, z], [x, 1.6, z]], r * 60, 'f4ead6'); k.pipe([[x, .34, z], [x, .42, z]], r * 66, DARK); } k.box(.24, 1.3, 29, .5, .4, 7, 'fbf5e6'); k.dial('r', 1.8, .7, 20); },
  fill(k, c) { k.base(); k.box(.22, .22, 7, 1.56, 1.56, 22, c); k.dial('r', 1.78, .9, 20); k.cyl(1.05, 1.1, 29, .66, 5, STEEL); for (const [x, y, q] of [[.62, 1, 'cf2f22'], [1, 1.5, 'fff1c2'], [1.45, 1.05, 'd8c06a']] as [number, number, string][]) { k.cyl(x, y, 34, .11, 11, q); k.cyl(x, y, 45, .07, 4, CREAM); } k.box(.28, .28, 29, .4, .4, 58, c); k.box(.28, .28, 80, .95, .75, 13, c); k.cyl(1.02, .9, 64, .08, 16, BRASS); k.pipe([[.45, .45, 92], [.45, .45, 104], [1.6, .45, 104], [1.6, .45, 30]], 5, COPPER); },
  dryer(k, c) { k.base(); k.box(.2, .2, 7, 1.6, 1.6, 52, c); k.panel('l', .4, 1.8, 14, 1.2, 36, lit(c, -.24)); for (let i = 0; i < 6; i++) k.panel('r', 1.8, 1.6, 16 + i * 6, 1.2, 2.6, lit(c, -.5), .4); k.box(.34, .34, 59, 1.32, 1.32, 4, DARK); k.cyl(1.25, 1.25, 63, .3, 5, STEEL); k.pipe([[.6, .6, 63], [.6, .6, 92], [.9, .6, 97]], 9, STEEL); },
  freezer(k, c) { k.base(); k.box(.2, .2, 7, 1.6, 1.6, 58, c); k.panel('l', .36, 1.8, 14, .6, 44, lit(c, .34)); k.panel('l', 1.04, 1.8, 14, .6, 44, lit(c, .34)); k.panel('l', .9, 1.8, 30, .05, 14, lit(BRASS, 0)); k.panel('l', 1.08, 1.8, 30, .05, 14, lit(BRASS, 0)); for (let i = 0; i < 4; i++) k.panel('r', 1.8, 1.5, 18 + i * 8, 1, 3, lit(c, -.42), .4); k.box(.36, .4, 65, .8, .8, 14, STEEL); k.cyl(1.45, 1.4, 65, .22, 9, STEEL); k.poly([[0, 0], [.7, 0], [.2, .5]].map(([a, b]) => k.p(1.1 + a, 1 + b, 66)), '#fbfdff', 5); },
  robot(k, c) { k.base(); k.box(.25, .95, 7, 1.5, .8, 16, CREAM); k.box(.3, 1, 23, 1.4, .7, 2, STEEL); k.cyl(1, 1.34, 25, .26, 3, 'e8b48a'); k.cyl(1, .5, 7, .36, 12, DARK); k.cyl(1, .5, 19, .28, 16, c); k.dome(1, .5, 35, .28, 11, c); },
  still(k, c) { k.base(); k.cyl(.72, .82, 7, .5, 14, 'b06a50'); k.mouth('l', .5, 1.26, 9, .4, 8); k.cyl(.72, .82, 21, .48, 20, c, .54); k.dome(.72, .82, 41, .54, 30, c); k.pipe([[.72, .82, 74], [.72, .82, 92], [1.1, .9, 94], [1.45, 1.3, 60]], 7, c); k.cyl(1.42, 1.34, 7, .32, 40, STEEL); k.hoop(1.42, 1.34, 20, .32, BRASS); k.hoop(1.42, 1.34, 36, .32, BRASS); k.pipe([[1.55, 1.6, 14], [1.6, 1.85, 12]], 4, BRASS); k.hoop(.72, .82, 32, .52, BRASS); },
  loom(k, c) { k.base(); k.box(.25, .25, 7, 1.5, 1.5, 12, c); for (const [x, y] of [[.28, .28], [1.56, .28], [.28, 1.5], [1.56, 1.5]]) k.box(x, y, 19, .16, .18, 46, WOOD); k.box(.24, .26, 63, 1.54, .22, 7, WOOD); for (let i = 0; i < 13; i++) k.pipe([[.42 + i * .096, .36, 62], [.42 + i * .096, 1.55, 28]], 1.5, i % 3 ? 'f2c6cf' : 'cbb3e2'); k.box(.24, 1.48, 63, 1.54, .22, 7, WOOD); k.pipe([[.4, 1.66, 26], [1.6, 1.66, 26]], 15, 'cdb6e4'); for (const [x, q] of [[.45, 'e59aa8'], [1, 'a9bfe0'], [1.5, 'f0d08a']] as [number, string][]) k.cyl(x, .5, 70, .12, 10, q); },
  steam(k, c) { k.base(); k.box(.16, .5, 7, 1.68, 1.2, 14, 'a4604a'); k.mouth('l', .3, 1.7, 10, .5, 11); k.pipe([[.34, 1.05, 42], [1.62, 1.05, 42]], 44, c); for (const x of [.5, .98, 1.46]) k.pipe([[x, 1.05, 42], [x + .001, 1.05, 42]], 48, BRASS); k.pipe([[.36, 1.05, 42], [1.6, 1.05, 42]], 41, c); k.cyl(1.5, .7, 58, .15, 48, DARK, .2); k.cyl(1.5, .7, 104, .24, 5, BRASS); k.cyl(.62, .8, 60, .12, 12, BRASS); k.dome(.62, .8, 72, .14, 8, BRASS); k.dial('l', 1.15, 1.72, 40, 8); },
  bunker(k, c) { k.base(); k.box(.2, .2, 8, 1.6, 1.6, 46, c); for (const x of [.34, .86, 1.38]) k.panel('l', x, 1.8, 14, .28, 34, lit(c, -.3)); k.box(.3, .3, 54, 1.4, 1.4, 3, lit(DARK, .1).slice(1)); k.box(.42, .42, 57, 1.16, 1.16, 2, lit(DARK, -.25).slice(1)); for (const [x, y] of [[.32, .32], [1.6, .32], [.32, 1.6], [1.6, 1.6]]) k.cyl(x, y, 57, .05, 3, BRASS); },
  ship(k, c) { k.box(.03, .03, 0, 1.94, 1.94, 7, 'b2a294'); k.stripes(.05, .03, 1, 1.9, 1.94); k.box(.1, .06, 7, 1.8, .52, 58, c); k.panel('l', .3, .58, 9, 1.4, 44, lit(DARK, -.1)); for (let i = 0; i < 5; i++) k.panel('l', .3, .58, 13 + i * 8, 1.4, 2, lit(DARK, .25), .3); k.box(.1, .5, 7, .18, 1.34, 30, c); k.box(1.72, .5, 7, .18, 1.34, 30, c); k.box(.04, .02, 62, 1.92, .5, 8, CREAM); for (let i = 0; i < 6; i++) k.panel('l', .3, .74 + i * .19, 8, 1.4, .8, lit(STEEL, i & 1 ? .1 : -.2), 5); k.arrow(1, 1.2, 9, 3, .36, 'rgba(255,240,190,.95)'); },
  port(k, c) { k.base('9a9fae'); k.box(.18, .18, 8, 1.64, 1.64, 14, c); k.cyl(1, 1, 22, .7, 3, CREAM, .7); k.ring(1, 1, 25.5, .54, lit(c, -.1), 5); k.ring(1, 1, 25.5, .26, lit(BRASS, 0), 4); for (const [x, y] of [[.3, .3], [1.7, .3], [.3, 1.7], [1.7, 1.7]]) { k.cyl(x, y, 22, .09, 10, DARK); k.cyl(x, y, 32, .1, 4, 'f2b73a'); } k.box(1.36, .2, 22, .44, .3, 26, c); k.pipe([[1.58, .32, 48], [1.58, .32, 92]], 3.4, STEEL); k.cyl(1.58, .32, 92, .06, 5, 'e2726a'); },
  out(k, c) { k.box(.05, .05, 0, .9, .9, 16, c); k.cyl(.5, .5, 16, .36, 4, STEEL, .36, lit(DARK, -.2)); },
  in(k, c) { k.box(.05, .05, 0, .9, .9, 12, c); k.box(.17, .17, 12, .66, .66, 1, lit(DARK, -.3).slice(1)); for (let i = 0; i < 4; i++) k.pipe([[.24, .27 + i * .155, 13], [.76, .27 + i * .155, 13]], 2.2, STEEL); },
  box(k, c) { k.box(.09, .09, 0, .82, .82, 26, c); k.pipe([[.5, .11, 27], [.5, .89, 27]], 3, BRASS); for (const y of [.3, .5, .7]) k.pipe([[.13, y, 26.5], [.87, y, 26.5]], .8, lit(c, -.3).slice(1)); k.panel('l', .4, .91, 9, .2, 10, lit(BRASS, 0)); },
  bridge(k, c) { k.box(.02, .06, 0, .3, .88, 9, '7d706a'); k.box(.68, .06, 0, .3, .88, 9, '7d706a'); k.box(.04, .14, 17, .92, .72, 4, c); k.panel('l', .04, .86, 11, .92, 7, lit(c, -.35)); k.arrow(.5, .5, 22, 0, .24, 'rgba(255,250,236,.95)'); },
  cross(k, c) { k.box(.04, .04, 0, .92, .92, 7, c); k.box(.04, .3, 7, .92, .4, 1, '6d625e'); k.box(.3, .04, 7, .4, .92, 1, '6d625e'); k.arrow(.5, .5, 9, 0, .34, 'rgba(255,250,236,.95)'); k.arrow(.5, .24, 9, 3, .16, 'rgba(255,240,190,.95)'); k.arrow(.5, .8, 9, 3, .16, 'rgba(255,240,190,.95)'); },
  router(k, c) { k.box(.05, .05, 0, .9, .9, 9, c); k.cyl(.5, .5, 9, .24, 3, lit(DARK, .1).slice(1)); for (const [x, y, d] of [[.86, .5, 0], [.5, .86, 1], [.14, .5, 2], [.5, .14, 3]] as [number, number, number][]) k.arrow(x, y, 10, d, .12, 'rgba(255,250,236,.95)'); },
};
/** Что у станка движется и дымит: место - клетка и высота. rate - сколько раз в секунду. */
export interface Fx { k: 'gear' | 'steam' | 'smoke' | 'spark' | 'glow' | 'cold' | 'bob' | 'arm'; at: P3; r?: number; side?: 'l' | 'r' | 't'; rate?: number; color?: number; h?: number }
export const FX: Record<string, Fx[]> = {
  mill: [{ k: 'gear', at: [1.72, 1.3, 22], r: 9, side: 'r' }, { k: 'gear', at: [1, 1, 55.5], r: 20, side: 't', color: 0xd5cdc2 }], press: [{ k: 'bob', at: [1, 1, 62], r: 18, h: 13 }, { k: 'gear', at: [1.72, 1.35, 17], r: 8, side: 'r' }],
  evap: [{ k: 'steam', at: [.8, 1, 48], rate: 3 }, { k: 'steam', at: [1.2, 1.1, 48], rate: 2 }, { k: 'glow', at: [1, 1.8, 14], r: 60, color: 0xffa040 }], stove: [{ k: 'steam', at: [1.32, 1.3, 56], rate: 1.6 }, { k: 'smoke', at: [.42, .42, 110], rate: 1.2 }, { k: 'glow', at: [1, 1.8, 18], r: 74, color: 0xffa040 }],
  mixer: [{ k: 'gear', at: [1.1, 1.14, 47], r: 17, side: 't', color: 0xfff3d6 }], oven: [{ k: 'smoke', at: [.57, .57, 114], rate: 2 }, { k: 'glow', at: [1, 1.86, 20], r: 84, color: 0xff9a38 }], pot: [{ k: 'steam', at: [1.75, .25, 104], rate: 2.4 }, { k: 'steam', at: [1, 1, 82], rate: 1 }, { k: 'glow', at: [1, 1.7, 12], r: 60, color: 0xffa040 }],
  sep: [{ k: 'gear', at: [.68, .78, 76], r: 12, side: 't' }], ferm: [{ k: 'cold', at: [.8, .56, 72], rate: 1 }], cutter: [{ k: 'gear', at: [.95, 1.0, 46], r: 15, side: 'l', color: 0xe3e9ed }], glass: [{ k: 'smoke', at: [1, 1, 104], rate: 1.6 }, { k: 'spark', at: [1, 1.74, 24], rate: 3 }, { k: 'glow', at: [1, 1.74, 22], r: 96, color: 0xff8a2c }],
  paper: [{ k: 'gear', at: [1.82, 1.4, 20], r: 9, side: 'r' }], fill: [{ k: 'gear', at: [1.05, 1.1, 35], r: 14, side: 't', color: 0xdfe5e8 }], dryer: [{ k: 'gear', at: [1, 1.82, 32], r: 15, side: 'l', color: 0xf6ead2 }, { k: 'steam', at: [.95, .6, 98], rate: 1.6 }], freezer: [{ k: 'cold', at: [1, 1.86, 12], rate: 3 }, { k: 'gear', at: [.76, .8, 80], r: 12, side: 't' }],
  robot: [{ k: 'arm', at: [1, .5, 42] }], still: [{ k: 'steam', at: [.72, .82, 94], rate: 1.2 }, { k: 'glow', at: [.7, 1.28, 12], r: 50, color: 0xffa040 }], loom: [{ k: 'bob', at: [1, 1.1, 40], r: 26, h: 10, color: 0xb7834f }], steam: [{ k: 'gear', at: [1.86, 1.1, 38], r: 25, side: 'r', color: 0xb05a48 }, { k: 'smoke', at: [1.5, .7, 110], rate: 4 }, { k: 'steam', at: [.62, .8, 82], rate: 1 }, { k: 'glow', at: [.55, 1.72, 14], r: 60, color: 0xffa040 }],
};

export interface Pict { tex: Texture; ax: number; ay: number; w: number; h: number; cv: HTMLCanvasElement }
const DENSE = weak ? 2 : 2.5;
/** Рисунок предмета сверху: точка отсчёта - верхний левый угол его места. */
function canvas(id: string, k = DENSE): Pict {
  const n = MACHINES[id].size[0] > 2 ? 3 : 1, up = n > 1 ? 56 : 34, pad = 8, w = n * CELL + pad * 2, h = n * CELL + up + pad, cv = document.createElement('canvas'); cv.width = Math.ceil(w * k); cv.height = Math.ceil(h * k);
  const g = cv.getContext('2d')!; g.scale(k, k); DRAW[id]?.(new Kit(g, pad, up, n > 1 ? CELL * 1.5 : CELL), MACHINES[id].color); return { tex: null as unknown as Texture, cv, ax: pad, ay: up, w, h };
}
export const texture = (cv: HTMLCanvasElement, resolution = DENSE) => new Texture({ source: new CanvasSource({ resource: cv, resolution, autoGenerateMipmaps: true, scaleMode: 'linear' }) });
const made = new Map<string, Pict>();
/** Кадры нарисованного предмета: hall_mill_f1..f4 или одна картинка hall_box. Пусто - художник до него ещё не дошёл, рисуем сами. */
export function drawn(art: Art, id: string): string[] { const n = art.count(`hall_${id}_f`); return n ? Array.from({ length: n }, (_, i) => `hall_${id}_f${i + 1}`) : art.has('hall_' + id) ? ['hall_' + id] : []; }
/** Сколько кадров в секунду у нарисованного станка: рука, пресс и ворота движутся неспешно, шестерни быстро. */
export const BEAT: Record<string, number> = { mill: 8, press: 3, evap: 6, stove: 4, mixer: 6, oven: 2, pot: 5, steam: 8, sep: 9, ferm: 3, cutter: 9, glass: 2.5, paper: 2.5, fill: 2.5, dryer: 9, freezer: 8, robot: 2.6, still: 3, loom: 5, ship: 1.8, port: 3 };
/** Рисунок предмета кодом. */
export function machine(id: string): Pict { let p = made.get(id); if (!p) { p = canvas(id); p.tex = texture(p.cv); made.set(id, p); } return p; }

// ------------------------------------------------------------ мелкие части на одном листе: развилка, перекрёсток, мост, окошки станков, дрон, значки
type Sheet = { source: CanvasSource; bits: Record<string, Bit> };
let parts: Sheet | null = null;
/** Каждая часть рисуется в своих координатах от середины. Направление, если оно есть, вправо. */
export function trinkets(): Sheet {
  if (parts) return parts;
  const k = weak ? 2 : 3, W = 1024, H = weak ? 1024 : 2048, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d')!, bits: Record<string, Bit> = {}; let x = 0, y = 0, tall = 0;
  const cell = (name: string, w: number, h: number, fn: (g: Ink) => void) => { const pw = Math.ceil(w * k) + 4, ph = Math.ceil(h * k) + 4; if (x + pw > W) { x = 0; y += tall; tall = 0; } g.save(); g.beginPath(); g.rect(x, y, pw, ph); g.clip(); g.translate(x + 2, y + 2); g.scale(k, k); g.translate(w / 2, h / 2); g.lineJoin = g.lineCap = 'round'; fn(g); g.restore(); bits[name] = { u0: (x + 2) / W, v0: (y + 2) / H, u1: (x + 2 + w * k) / W, v1: (y + 2 + h * k) / H, w, h }; if (y + ph > H) console.error('Лист мелких частей завода полон:', name); x += pw; tall = Math.max(tall, ph); };
  const round = (g: Ink, x0: number, y0: number, w: number, h: number, r: number, c: string | CanvasGradient) => { g.beginPath(); g.roundRect(x0, y0, w, h, r); g.fillStyle = c; g.fill(); }, disc = (g: Ink, a: number, b: number, r: number, c: string | CanvasGradient) => { g.beginPath(); g.arc(a, b, r, 0, 7); g.fillStyle = c; g.fill(); };
  const tri = (g: Ink, a: number, b: number, r: number, d: number, c = 'rgba(255,250,236,.95)') => { g.save(); g.translate(a, b); g.rotate(d * Math.PI / 2); g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * .6, -r * .9); g.lineTo(-r * .6, r * .9); g.closePath(); g.fillStyle = c; g.fill(); g.restore(); };
  // развилка: поворотный круг, а вокруг стрелки во все стороны
  cell('router', 66, 70, g => { const c = MACHINES.router.color, q = g.createLinearGradient(0, -32, 0, 28); q.addColorStop(0, lit(c, .42)); q.addColorStop(1, lit(c, -.04)); round(g, -30, -28, 60, 60, 11, lit(c, -.45)); round(g, -30, -32, 60, 59, 11, q); g.strokeStyle = 'rgba(255,248,228,.6)'; g.lineWidth = 1.6; g.beginPath(); g.roundRect(-28.5, -30.5, 57, 56, 10); g.stroke(); disc(g, 0, -1, 19, lit(c, -.38)); disc(g, 0, -1, 16.6, '#6b5f5c'); g.strokeStyle = 'rgba(255,248,228,.16)'; g.lineWidth = 2; for (const r of [6, 11.5]) { g.beginPath(); g.arc(0, -1, r, 0, 7); g.stroke(); } for (let d = 0; d < 4; d++) tri(g, [24.5, 0, -24.5, 0][d], [-1, 23, -1, -25.5][d], 4.6, d); });
  // перекрёсток: две дорожки крест-накрест, стрелки на них кладёт цех, потому что ехать могут в любую сторону
  cell('cross', 66, 66, g => { const c = MACHINES.cross.color; round(g, -31, -31, 62, 62, 7, lit(c, -.4)); g.fillStyle = '#6b5f5c'; g.fillRect(-33, -20, 66, 40); g.fillRect(-20, -33, 40, 66); g.fillStyle = 'rgba(255,248,228,.13)'; g.fillRect(-20, -20, 40, 40); for (const [a, b] of [[-26, -26], [26, -26], [-26, 26], [26, 26]]) { round(g, a - 6, b - 5, 12, 12, 3.4, lit(c, -.3)); round(g, a - 6, b - 7, 12, 12, 3.4, lit(c, .3)); } });
  cell('chev', 22, 28, g => { g.strokeStyle = 'rgba(255,244,214,.62)'; g.lineWidth = 4; g.beginPath(); g.moveTo(-4, -8); g.lineTo(4, 0); g.lineTo(-4, 8); g.stroke(); });
  // мост: въезд и съезд с перилами и настил между ними. Настил полупрозрачный: видно, что под ним
  cell('ramp', 68, 74, g => { const c = MACHINES.bridge.color; for (const y0 of [-33, 23]) { round(g, -31, y0 + 3, 62, 10, 4, lit(c, -.45)); round(g, -31, y0, 62, 10, 4, lit(c, .22)); g.fillStyle = 'rgba(255,248,228,.55)'; g.fillRect(-28, y0 + 1.6, 56, 1.8); } });
  cell('span', 64, 62, g => { const c = MACHINES.bridge.color; g.fillStyle = 'rgba(122,92,72,.8)'; g.fillRect(-32, -21, 64, 42); g.fillStyle = 'rgba(255,240,210,.12)'; for (const a of [-32, -16, 0, 16]) g.fillRect(a + 1, -21, 14, 42); for (const y0 of [-28, 20]) { g.fillStyle = lit(c, -.45); g.fillRect(-32, y0 + 3, 64, 6); g.fillStyle = lit(c, .22); g.fillRect(-32, y0, 64, 6.4); g.fillStyle = 'rgba(255,248,228,.5)'; g.fillRect(-32, y0 + 1, 64, 1.5); } });
  cell('span_shade', 76, 66, g => { g.filter = 'blur(4px)'; g.fillStyle = 'rgba(60,40,60,.4)'; g.fillRect(-36, -23, 72, 46); g.filter = 'none'; });
  // окошки в стенке станка: синее берёт с ленты, рыжее выдаёт готовое. Груз едет вправо
  for (const [n, c] of [['port_in', '6f9cc0'], ['port_out', 'e8963c']]) cell(n, 28, 44, g => { round(g, -9, -17, 18, 37, 5, lit(c, -.45)); const q = g.createLinearGradient(-9, 0, 9, 0); q.addColorStop(0, lit(c, .4)); q.addColorStop(1, lit(c, -.05)); round(g, -9, -19, 18, 36, 5, q); round(g, -5.5, -14.5, 11, 27, 3.4, 'rgba(66,46,46,.8)'); tri(g, .6, -1, 5, 0, '#fff6dc'); });
  // дрон сверху: четыре винта, посередине корпус с глазком
  cell('drone', 62, 62, g => { g.strokeStyle = lit('7d9bc4', -.35); g.lineWidth = 6; for (const [a, b] of [[-17, -17], [17, -17], [-17, 17], [17, 17]]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(a, b); g.stroke(); } for (const [a, b] of [[-18, -18], [18, -18], [-18, 18], [18, 18]]) { disc(g, a, b, 11, 'rgba(255,255,255,.34)'); disc(g, a, b, 3.4, lit(DARK, 0)); } round(g, -13, -14, 26, 30, 10, lit('7d9bc4', -.4)); const q = g.createLinearGradient(0, -17, 0, 13); q.addColorStop(0, '#fffaf0'); q.addColorStop(1, lit('7d9bc4', .35)); round(g, -13, -17, 26, 30, 10, q); disc(g, 0, -7, 5, lit('7d9bc4', -.45)); disc(g, -1.4, -8.4, 1.7, '#e8f6ff'); });
  cell('blade', 26, 26, g => { g.rotate(.4); g.fillStyle = 'rgba(255,255,255,.62)'; g.beginPath(); g.ellipse(0, 0, 11.5, 2.4, 0, 0, 7); g.fill(); });
  cell('shade', 72, 72, g => { const r = g.createRadialGradient(0, 0, 4, 0, 0, 34); r.addColorStop(0, 'rgba(64,42,70,.5)'); r.addColorStop(.6, 'rgba(64,42,70,.26)'); r.addColorStop(1, 'rgba(64,42,70,0)'); disc(g, 0, 0, 35, r); });
  cell('badge', 44, 44, g => { disc(g, 0, 1.6, 19.5, 'rgba(74,48,60,.35)'); disc(g, 0, 0, 19, '#b98a58'); disc(g, 0, 0, 17, '#fffaf0'); }); cell('alarm', 48, 54, g => { g.beginPath(); g.moveTo(-6, 14); g.lineTo(0, 25); g.lineTo(6, 14); g.closePath(); g.fillStyle = '#e07a3c'; g.fill(); disc(g, 0, -3, 21, '#e07a3c'); disc(g, 0, -3, 17.6, '#fff3dc'); });
  cell('help', 34, 34, g => { g.fillStyle = '#d2562f'; g.font = '900 27px "Nunito Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 0, 1); }); cell('auto', 40, 40, g => { g.fillStyle = '#5f86b8'; g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, r = i & 1 ? 11.5 : 15; g.lineTo(Math.cos(a - .13) * r, Math.sin(a - .13) * r); g.lineTo(Math.cos(a + .13) * r, Math.sin(a + .13) * r); } g.closePath(); g.fill(); disc(g, 0, 0, 6, '#fffaf0'); });
  cell('sleep', 34, 34, g => { g.fillStyle = '#9a8f98'; g.font = '900 19px "Nunito Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('zz', 0, 0); });
  cell('arrow', 34, 34, g => { g.beginPath(); g.moveTo(13, 0); g.lineTo(-3, -12); g.lineTo(-3, -5); g.lineTo(-13, -5); g.lineTo(-13, 5); g.lineTo(-3, 5); g.lineTo(-3, 12); g.closePath(); g.strokeStyle = 'rgba(96,60,40,.75)'; g.lineWidth = 4; g.stroke(); g.fillStyle = '#fff6dc'; g.fill(); });
  cell('glow', 100, 100, g => { const r = g.createRadialGradient(0, 0, 0, 0, 0, 50); r.addColorStop(0, 'rgba(255,170,80,.95)'); r.addColorStop(.35, 'rgba(255,150,60,.4)'); r.addColorStop(1, 'rgba(255,140,50,0)'); disc(g, 0, 0, 50, r); });
  for (const [id, m] of Object.entries(MACHINES)) cell('dot_' + id, 6, 6, g => { g.fillStyle = '#' + m.color; g.fillRect(-4, -4, 8, 8); });          // издалека предметы превращаются в цветные квадратики
  for (const [n, c] of [['green', '#7cc152'], ['dark', 'rgba(74,52,60,.55)'], ['orange', '#ee9a3c'], ['blue', '#7fb4dc'], ['white', '#ffffff']]) cell('dot_' + n, 6, 6, g => { g.fillStyle = c; g.fillRect(-4, -4, 8, 8); });
  return parts = { source: new CanvasSource({ resource: cv, autoGenerateMipmaps: true, scaleMode: 'linear' }), bits };
}

// ------------------------------------------------------------ все товары и весь урожай на одном листе: тогда груз на лентах рисуется одним вызовом
export class Crate {
  private art: Art; private cv = document.createElement('canvas'); source: CanvasSource; private bits: (Bit | null)[] = []; private asked = new Set<number>(); private dirty = false; private wait = 0; private v = '';
  private static readonly SIZE = weak ? 96 : 128; private static readonly ROW = 16;
  constructor(art: Art) { const { SIZE, ROW } = Crate; this.art = art; this.cv.width = SIZE * ROW; this.cv.height = SIZE * Math.ceil(KEYS.length / ROW); this.source = new CanvasSource({ resource: this.cv, autoGenerateMipmaps: true, scaleMode: 'linear' }); }
  /** Картинка груза. Первый раз отдаёт простую, а настоящая подъедет через миг. */
  bit(k: number): Bit { if (!this.asked.has(k)) this.load(k); return this.bits[k]!; }
  private spot(k: number): [number, number] { const { SIZE, ROW } = Crate; return [k % ROW * SIZE, Math.floor(k / ROW) * SIZE]; }
  private paint(k: number, im: CanvasImageSource, w: number, h: number) { const { SIZE } = Crate, g = this.cv.getContext('2d')!, [x, y] = this.spot(k), z = (SIZE - 12) / Math.max(w, h); g.clearRect(x, y, SIZE, SIZE); g.save(); g.beginPath(); g.rect(x, y, SIZE, SIZE); g.clip(); g.imageSmoothingQuality = 'high'; g.shadowColor = 'rgba(64,42,60,.5)'; g.shadowBlur = SIZE * .045; g.shadowOffsetY = SIZE * .03; g.drawImage(im, x + (SIZE - w * z) / 2, y + (SIZE - h * z) / 2 - SIZE * .015, w * z, h * z); g.restore(); this.dirty = true; }
  private async load(k: number) {
    const { SIZE } = Crate, W = this.cv.width, H = this.cv.height, [x, y] = this.spot(k), key = KEYS[k]; this.asked.add(k); this.bits[k] ??= { u0: (x + 1) / W, v0: (y + 1) / H, u1: (x + SIZE - 1) / W, v1: (y + SIZE - 1) / H, w: 1, h: 1 };
    if (key[0] === '%' && !this.art.has('item_' + key)) { const c = this.art.goods.cell(key.slice(1)); if (c) this.paint(k, c, SIDE, SIDE); return; }
    try { const r = this.art.rec('item_' + key), c = await snip(this.art, 'item_' + key, r ? SIZE / Math.max(r.s[0], r.s[1]) : 1); if (c) this.paint(k, c.cv, c.cv.width, c.cv.height); } catch { this.asked.delete(k); }
  }
  /** Лист большой, поэтому на видеокарту он уходит не чаще трёх раз в секунду. */
  tick(dt: number) { if (this.v !== this.art.man.v) { this.v = this.art.man.v; this.asked.clear(); } if ((this.wait -= dt) > 0 || !this.dirty) return; this.wait = .3; this.dirty = false; this.source.update(); }
}

// ------------------------------------------------------------ товары: форма и цвет, а поверх то, из чего это сделано
const SIDE = 64;
type Shape = (g: Ink, c: string) => void;
const fillOf = (g: Ink, c: string, x0 = 12, x1 = 54) => { const q = g.createLinearGradient(x0, 8, x1, 58); q.addColorStop(0, lit(c, .42)); q.addColorStop(.45, '#' + c); q.addColorStop(1, lit(c, -.3)); return q; };
const path = (g: Ink, d: string, fill: string | CanvasGradient, line = '', w = 1.6) => { const p = new Path2D(d); g.fillStyle = fill; g.fill(p); if (line) { g.strokeStyle = line; g.lineWidth = w; g.stroke(p); } };
const oval = (g: Ink, x: number, y: number, a: number, b: number, fill: string | CanvasGradient) => { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fillStyle = fill; g.fill(); };
const shine = (g: Ink, d: string, a = .7, w = 3) => { g.strokeStyle = `rgba(255,253,244,${a})`; g.lineWidth = w; g.lineCap = 'round'; g.stroke(new Path2D(d)); };
const SHAPE: Record<string, Shape> = {
  can: (g, c) => { path(g, 'M15 22h28l6 6v26q0 4-4 4H15q-4 0-4-4V26q0-4 4-4z', fillOf(g, c), lit(c, -.35)); path(g, 'M18 22v-8h16v8h-5v-3h-6v3z', lit(c, -.2)); path(g, 'M43 22l6-8 5 4-5 10z', lit(c, -.1)); shine(g, 'M18 30v20'); },
  pile: (g, c) => { path(g, 'M6 52q2-14 14-22 8-12 16-8 6 2 10 12 10 8 12 18-10 6-26 6T6 52z', fillOf(g, c)); for (const [x, y, r] of [[22, 40, 5], [36, 32, 6], [44, 44, 5], [30, 48, 6], [16, 50, 4]]) oval(g, x, y, r, r * .8, lit(c, .28)); },
  logs: (g, c) => { for (const [x, y] of [[20, 46], [42, 46], [31, 28]]) { oval(g, x, y, 12, 12, lit(c, -.3)); oval(g, x - 1, y - 1, 9.5, 9.5, lit(c, .55)); oval(g, x - 1, y - 1, 5.5, 5.5, lit(c, .3)); oval(g, x - 1, y - 1, 2, 2, lit(c, -.1)); } },
  sack: (g, c) => { path(g, 'M16 20q16-7 32 0 8 18 6 34-22 8-44 0-2-16 6-34z', fillOf(g, c), lit(c, -.25)); path(g, 'M18 20q-6-8-2-10 8 4 16 0 8 4 16 0 4 2-2 10-14 5-28 0z', lit(c, .2), lit(c, -.25)); shine(g, 'M17 30q-3 10-2 18'); },
  bottle: (g, c) => { path(g, 'M27 14h10v8q9 6 9 16v16q0 5-5 5H23q-5 0-5-5V38q0-10 9-16z', fillOf(g, c), lit(c, -.32)); path(g, 'M26 6h12v9H26z', '#a9704a'); shine(g, 'M23 38v14'); },
  cube: (g, c) => { path(g, 'M8 26l24-12 24 12-24 12z', lit(c, .4)); path(g, 'M8 26l24 12v22L8 48z', lit(c, .05)); path(g, 'M56 26L32 38v22l24-12z', lit(c, -.24)); shine(g, 'M10 28l22 11 22-11', .5, 1.6); },
  bowl: (g, c) => { path(g, 'M8 32h48q0 20-16 25H24Q8 52 8 32z', fillOf(g, 'f3e6d2'), '#d5bfa2'); oval(g, 32, 32, 24, 9, '#fffaf0'); oval(g, 32, 32.6, 20.5, 6.8, fillOf(g, c)); shine(g, 'M14 38q2 9 8 13', .8); },
  lump: (g, c) => { path(g, 'M10 46Q8 26 28 20q22-4 27 18 2 16-14 18-28 4-31-10z', fillOf(g, c), lit(c, -.18)); shine(g, 'M18 38q2-9 11-12'); },
  stack: (g, c) => { for (let i = 0; i < 4; i++) { oval(g, 32, 52 - i * 8, 23, 9, lit(c, -.26)); oval(g, 32, 49.5 - i * 8, 23, 9, lit(c, i === 3 ? .3 : .08)); } },
  disc: (g, c) => { oval(g, 32, 38, 27, 17, lit('d9964c', -.1)); oval(g, 32, 35, 27, 17, lit('e8b46a', .1)); oval(g, 32, 34.5, 22, 13, fillOf(g, c)); },
  cup: (g, c) => { path(g, 'M44 28q13-2 12 9t-14 9l1-5q8 0 8-5t-7-4z', lit('f3e6d2', -.12)); path(g, 'M10 24h36v14q0 18-14 20h-8Q10 56 10 38z', fillOf(g, 'f8ecd8'), '#d5bfa2'); oval(g, 28, 24, 18, 6, '#fffaf0'); oval(g, 28, 24.6, 15, 4.4, '#' + c); shine(g, 'M15 32v10', .85); },
  wedge: (g, c) => { path(g, 'M6 40L44 16q14 6 14 20v4z', lit(c, .35)); path(g, 'M6 40h52v16H6z', fillOf(g, c)); for (const [x, y, r] of [[20, 48, 4], [38, 50, 3], [48, 44, 3.4], [40, 28, 3]]) oval(g, x, y, r, r * .9, lit(c, -.2)); },
  tin: (g, c) => { path(g, 'M12 18v34q0 7 20 7t20-7V18z', fillOf(g, c)); path(g, 'M12 27v18q20 9 40 0V27q-20 9-40 0z', '#fffaf0'); oval(g, 32, 18, 20, 7, '#e3e8ea'); oval(g, 32, 18, 15.5, 5, '#c9d0d4'); },
  loaf: (g, c) => { path(g, 'M6 42q0-20 26-20t26 20q0 14-8 14H14q-8 0-8-14z', fillOf(g, c), lit(c, -.25)); for (const x of [20, 32, 44]) shine(g, `M${x - 4} 38q3-8 8-10`, .55, 3.4); },
  bun: (g, c) => { path(g, 'M8 48q0 9 9 9h30q9 0 9-9z', fillOf(g, c)); path(g, 'M6 42q13-6 26 0t26 0v6q-13 5-26 0t-26 1z', '#8fb457'); path(g, 'M8 38q0-22 24-22t24 22q-24 6-48 0z', fillOf(g, c), lit(c, -.2)); for (const [x, y] of [[24, 26], [34, 23], [42, 29], [18, 32]]) oval(g, x, y, 1.8, 1.2, '#fff3d6'); },
  swirl: (g, c) => { oval(g, 32, 50, 22, 9, lit(c, -.18)); path(g, 'M11 47q1-13 11-13-3-9 8-12-1-8 6-13 7 9 2 15 9 3 7 11 10 2 9 12-21 10-43 0z', fillOf(g, c), lit(c, -.16)); shine(g, 'M20 42q12 4 26-1M26 30q7 2 13-1', .7, 2); },
  moon: (g, c) => { path(g, 'M6 44Q8 18 32 18t26 26q-3 8-11 4-3-12-15-12T17 48q-8 4-11-4z', fillOf(g, c), lit(c, -.25)); for (const d of ['M22 21q-3 8 1 15', 'M42 21q3 8-1 15', 'M32 18v17', 'M11 32q5 2 9 9', 'M53 32q-5 2-9 9']) { g.strokeStyle = lit(c, -.28); g.lineWidth = 1.8; g.stroke(new Path2D(d)); } },
  pie: (g, c) => { path(g, 'M6 34q4 20 12 21h28q8-1 12-21z', lit('c98a4a', -.06)); oval(g, 32, 34, 27, 12, lit('e3aa5e', .12)); oval(g, 32, 34, 22, 9, fillOf(g, c)); g.strokeStyle = lit('eec07a', .2); g.lineWidth = 3; for (const d of ['M16 30l26 12', 'M26 26l22 11', 'M48 30L22 42', 'M38 26L15 37']) g.stroke(new Path2D(d)); },
  plate: (g, c) => { oval(g, 32, 42, 28, 14, '#dcc9ae'); oval(g, 32, 39.5, 28, 14, '#fffaf0'); oval(g, 32, 38.5, 20, 9.5, fillOf(g, c)); shine(g, 'M20 36q6-4 12-4', .6); },
  box: (g, c) => { for (const [x, y] of [[20, 20], [30, 14], [40, 18], [48, 22], [26, 24], [38, 25]]) oval(g, x, y, 7, 6.5, lit('ffe39a', .35)); path(g, 'M12 24h40l-5 34H17z', fillOf(g, c)); path(g, 'M21 24h7l1 34h-6zM36 24h7l-3 34h-5z', 'rgba(255,250,236,.85)'); },
  pop: (g, c) => { path(g, 'M29 44h6v16q-3 3-6 0z', '#e3c08a'); path(g, 'M16 20Q16 5 32 5t16 15v25q0 4-4 4H20q-4 0-4-4z', fillOf(g, c), lit(c, -.25)); shine(g, 'M23 18v20', .7, 4); },
  cone: (g, c) => { path(g, 'M17 32h30L32 61z', fillOf(g, 'dea35c')); g.strokeStyle = '#b97a3c'; g.lineWidth = 1.3; for (const d of ['M22 34l14 20', 'M30 33l9 13', 'M42 34L28 54', 'M34 33l-9 13']) g.stroke(new Path2D(d)); oval(g, 23, 27, 11, 10, fillOf(g, c)); oval(g, 41, 27, 11, 10, lit(c, -.08)); oval(g, 32, 17, 12, 12, fillOf(g, c)); shine(g, 'M26 13q3-4 7-4', .8); },
  cake: (g, c) => { path(g, 'M7 30v18q0 10 25 10t25-10V30z', fillOf(g, 'f2c98c')); path(g, 'M7 38v5q25 12 50 0v-5q-25 12-50 0z', '#fff6ea'); oval(g, 32, 29, 25, 10, lit(c, .2)); path(g, 'M7 29q0 9 4 8t4 3 5 3 5 1 7 2 6-3 6-1 5-4 6-2 2-7q-25 12-50 0z', '#' + c); },
  glass: (g, c) => { path(g, 'M13 10h38l-6 46q-1 4-5 4H24q-4 0-5-4z', '#e9f1ee', '#c3d3d0'); path(g, 'M15.5 22h33l-4.4 33q-.6 3-4 3H24q-3.4 0-4-3z', fillOf(g, c)); oval(g, 32, 22, 16.5, 3.6, lit(c, .4)); shine(g, 'M21 28l3 22', .75); path(g, 'M38 2l5 2-9 32-3-1z', '#e2726a'); },
  crate: (g, c) => { path(g, 'M7 24l25-12 25 12-25 12z', lit(c, .42)); path(g, 'M7 24l25 12v24L7 48z', '#' + c); path(g, 'M57 24L32 36v24l25-12z', lit(c, -.22)); path(g, 'M17 19l25 12v9l-6 3v-9L11 22z', 'rgba(255,247,226,.75)'); },
  jar: (g, c) => { path(g, 'M14 22q-4 3-4 10v18q0 9 9 9h26q9 0 9-9V32q0-7-4-10z', fillOf(g, c), lit(c, -.24)); path(g, 'M15 10h34v11H15z', fillOf(g, 'd9b26a')); shine(g, 'M16 32v18', .8, 4); path(g, 'M19 34h26v17H19z', 'rgba(255,251,240,.92)'); },
  roll: (g, c) => { path(g, 'M14 20h34v34H14z', fillOf(g, c)); oval(g, 48, 37, 9, 17, lit(c, .1)); oval(g, 48, 37, 5, 10, lit(c, -.2)); oval(g, 14, 37, 9, 17, '#' + c); path(g, 'M14 54h30l8 6H20z', lit(c, .3)); shine(g, 'M20 26h22', .7); },
  bag: (g, c) => { path(g, 'M12 10l5 3 5-3 5 3 5-3 5 3 5-3 5 3 5-3-1 46-5-3-5 3-5-3-5 3-5-3-5 3-5-3-4 3z', fillOf(g, c), lit(c, -.22)); shine(g, 'M17 20l1 28', .6, 4); oval(g, 32, 34, 14, 13, 'rgba(255,251,240,.9)'); },
  tank: (g, c) => { path(g, 'M18 22q0-10 14-10t14 10v32q0 6-6 6H24q-6 0-6-6z', fillOf(g, c), lit(c, -.3)); path(g, 'M27 4h10v9H27z', '#8f9aa0'); path(g, 'M18 32h28v6H18z', '#e2726a'); shine(g, 'M24 24v28', .8); },
  bar: (g, c) => { path(g, 'M12 18l36-8 6 34-36 10z', fillOf(g, c)); path(g, 'M12 18l17-4 5 36-16 4z', lit('6b3f28', .02)); g.strokeStyle = 'rgba(255,225,190,.35)'; g.lineWidth = 1.6; g.stroke(new Path2D('M20 16l6 36M14 29l17-4M16 41l17-4')); },
  vial: (g, c) => { path(g, 'M28 16h8v8q14 6 14 20 0 15-18 15T14 44q0-14 14-20z', fillOf(g, c), lit(c, -.28)); path(g, 'M26 6h12v11H26z', '#e3c06a'); shine(g, 'M21 42q0-8 6-12', .85); },
  candle: (g, c) => { for (const [x, h] of [[14, 24], [28, 34], [42, 28]]) { path(g, `M${x} ${58 - h}h10v${h - 2}q-5 3-10 0z`, fillOf(g, c), lit(c, -.2)); oval(g, x + 5, 58 - h, 5, 2, lit(c, .4)); path(g, `M${x + 5} ${40 - h}q6 8 0 15-6-7 0-15z`, '#ffb347'); } },
  spool: (g, c) => { path(g, 'M14 8h36v8H14zM14 50h36v8H14z', lit(WOOD, .12)); path(g, 'M18 16h28v34H18z', fillOf(g, c)); g.strokeStyle = lit(c, -.2); g.lineWidth = 1.4; for (let i = 0; i < 6; i++) g.stroke(new Path2D(`M18 ${20 + i * 5}l28 3`)); },
  shirt: (g, c) => { path(g, 'M20 8q0 10 12 10T44 8l5 4-3 14 8 4v28H10V30l8-4-3-14z', fillOf(g, c), lit(c, -.25)); path(g, 'M22 38h20v11q-10 6-20 0z', lit(c, .25)); shine(g, 'M18 34v18', .5); },
  toy: (g, c) => { for (const s of [-1, 1]) { g.save(); g.translate(32, 0); g.scale(s, 1); path(g, 'M6 22Q12-4 27 6q2 14-14 22z', fillOf(g, c)); path(g, 'M10 20q5-14 13-10 0 9-9 14z', '#fbe3c4'); g.restore(); } oval(g, 32, 38, 21, 20, fillOf(g, c)); oval(g, 32, 45, 12, 10, '#fbe9d2'); oval(g, 24, 36, 2.8, 3.4, '#4a3428'); oval(g, 40, 36, 2.8, 3.4, '#4a3428'); oval(g, 32, 41, 2.6, 1.9, '#c4665a'); },
  basket: (g, c) => { g.strokeStyle = lit(c, -.2); g.lineWidth = 4; g.stroke(new Path2D('M14 32Q16 6 32 6t18 26')); path(g, 'M12 24q8-6 20 0 10-8 20 1v8H12z', '#f3efe2'); path(g, 'M7 32h50l-6 24q-1 3-5 3H18q-4 0-5-3z', fillOf(g, c)); g.strokeStyle = lit(c, -.24); g.lineWidth = 1.6; for (const d of ['M10 41h44', 'M12 50h40', 'M20 33l3 25', 'M32 33v25', 'M44 33l-3 25']) g.stroke(new Path2D(d)); },
  gift: (g, c) => { path(g, 'M10 28h44v28q0 3-3 3H13q-3 0-3-3z', fillOf(g, c)); path(g, 'M7 20h50v10H7z', lit(c, .12)); path(g, 'M27 20h10v39H27z', '#f3cf6e'); path(g, 'M32 20Q14 20 14 10t18 8q18-18 18-8T32 20z', '#f3cf6e', '#d9a93f'); shine(g, 'M14 34v18', .5); },
};
/** Куда лечь картинке урожая: на этикетку, сверху или сбоку. x, y - середина, s - размер. */
const SPOT: Record<string, [number, number, number]> = { jar: [32, 42, 19], bottle: [32, 44, 19], bag: [32, 34, 22], crate: [20, 40, 19], tin: [32, 37, 16], bowl: [32, 25, 21], cup: [46, 48, 21], glass: [47, 47, 24], sack: [32, 41, 24], pile: [46, 46, 22], disc: [32, 32, 20], stack: [45, 47, 21], box: [32, 43, 21], pie: [46, 48, 22], cake: [32, 20, 21], bun: [47, 48, 21], loaf: [46, 47, 21], plate: [32, 34, 26], pop: [45, 46, 20], cone: [44, 44, 19], basket: [32, 45, 18], gift: [46, 48, 18], vial: [44, 48, 19], cube: [45, 47, 18], roll: [32, 40, 18], lump: [44, 46, 18] };

const ids = Object.keys(GOODS), ROW = 16;
export class Goods {
  private art: Art; private cv = document.createElement('canvas'); private url = new Map<string, string>(); private seen = new Set<HTMLElement>();
  constructor(art: Art) {
    this.art = art; this.cv.width = ROW * SIDE; this.cv.height = Math.ceil(ids.length / ROW) * SIDE;
    const g = this.cv.getContext('2d')!; ids.forEach((id, i) => { this.on(g, i, () => SHAPE[GOODS[id].base]?.(g, GOODS[id].color)); });
    this.dress();
  }
  private on(g: Ink, i: number, fn: () => void) { g.save(); g.translate(i % ROW * SIDE, Math.floor(i / ROW) * SIDE); g.beginPath(); g.rect(0, 0, SIDE, SIDE); g.clip(); g.lineJoin = 'round'; fn(); g.restore(); }
  /** Картинки урожая приходят позже: дорисовываем их поверх. */
  private async dress() {
    const g = this.cv.getContext('2d')!, names = [...new Set(ids.flatMap(id => GOODS[id].on))], cuts = new Map<string, HTMLCanvasElement>();
    await Promise.all(names.map(async n => { try { const c = await snip(this.art, 'item_' + n, 1); if (c) cuts.set(n, c.cv); } catch { /* без неё тоже понятно */ } }));
    ids.forEach((id, i) => { const { on, base } = GOODS[id], [x, y, s] = SPOT[base] ?? [44, 46, 22], n = on.length; if (n) this.on(g, i, () => on.forEach((k, j) => { const c = cuts.get(k); if (!c) return; const z = s * (n > 1 ? .8 : 1) / Math.max(c.width, c.height), dx = (j - (n - 1) / 2) * s * .56; g.shadowColor = 'rgba(74,52,84,.35)'; g.shadowBlur = 3; g.imageSmoothingQuality = 'high'; g.drawImage(c, x + dx - c.width * z / 2, y - c.height * z / 2 + (j & 1 ? -2 : 0), c.width * z, c.height * z); })); });
    this.url.clear();
    for (const el of this.seen) if (el.isConnected) this.paint(el); else this.seen.delete(el);
  }
  /** Отдельный рисунок товара: для листа, с которого рисуется груз. */
  cell(id: string): HTMLCanvasElement | null { const i = ids.indexOf(id); if (i < 0) return null; const c = document.createElement('canvas'); c.width = c.height = SIDE; c.getContext('2d')!.drawImage(this.cv, i % ROW * SIDE, Math.floor(i / ROW) * SIDE, SIDE, SIDE, 0, 0, SIDE, SIDE); return c; }
  /** Она же для окон. */
  paint(el: HTMLElement) {
    const id = el.dataset.ic!.slice(6), i = ids.indexOf(id), inner = el.firstElementChild as HTMLElement, size = +el.dataset.size!; if (i < 0) return;
    let u = this.url.get(id); if (!u) { const c = document.createElement('canvas'); c.width = c.height = SIDE; c.getContext('2d')!.drawImage(this.cv, i % ROW * SIDE, Math.floor(i / ROW) * SIDE, SIDE, SIDE, 0, 0, SIDE, SIDE); this.url.set(id, u = c.toDataURL()); }
    this.seen.add(el); inner.className = 'real'; Object.assign(inner.style, { width: size + 'px', height: size + 'px', backgroundImage: `url(${u})`, backgroundSize: 'contain', backgroundPosition: '0 0' });
  }
}
/** Здание завода на ферме: кирпич, пилообразная крыша, трубы. snow - крыша под снегом. */
export function plantHouse(snow: boolean, lit2: boolean): Pict & { stacks: [number, number][] } {
  const w = 236, h = 236, ax = 96, ay = 128, k = weak ? 2 : 3, cv = document.createElement('canvas'); cv.width = w * k; cv.height = h * k;
  const g = cv.getContext('2d')!; g.scale(k, k); const q = new Kit(g, ax, ay), brick = 'c98468', D2 = 2.3, roof = snow ? 'f4f1f8' : '8fa58c', pane = lit2 ? '#ffd98a' : '#cfe4ee';
  for (const [x, y, z] of [[.45, .4, 96], [1.25, .35, 82]] as P3[]) { q.cyl(x, y, 30, .26, z, 'b9705a', .19); q.hoop(x, y, 30 + z * .6, .225, CREAM, 4); q.cyl(x, y, 28 + z, .22, 6, CREAM); }
  q.box(0, 0, 0, 3.9, D2, 46, brick);
  for (let j = 0; j < 5; j++) for (let i = 0; i < 9; i++) if ((i * 7 + j * 5) % 3) q.panel('l', .06 + i * .43 + (j & 1) * .1, D2, 3 + j * 8.6, .3, 5, lit(brick, (i + j) % 2 ? .12 : -.1), .2);
  for (let i = 0; i < 3; i++) { const a = i * 1.3, b = a + 1.3; q.poly([q.p(a, 0, 46), q.p(b, 0, 72), q.p(b, D2, 72), q.p(a, D2, 46)], lit(roof, .12)); q.poly([q.p(a, D2, 46), q.p(b, D2, 46), q.p(b, D2, 72)], lit(brick, .05)); q.poly([q.p(b, D2, 46), q.p(b, 0, 46), q.p(b, 0, 72), q.p(b, D2, 72)], lit('9fc0cf', lit2 ? .1 : -.05)); for (let j = 1; j < 4; j++) q.pipe([[b, D2 * j / 4, 46], [b, D2 * j / 4, 71]], 1.6, CREAM); q.pipe([[a + .02, D2, 46.5], [b, D2, 73]], 3.4, snow ? 'ffffff' : CREAM); }
  for (const x of [.3, 2.75]) { q.panel('l', x - .06, D2, 11, .84, 24, lit(CREAM, 0)); q.panel('l', x, D2, 13, .72, 20, pane); q.pipe([[x + .36, D2, 13], [x + .36, D2, 33]], 1.6, CREAM); q.pipe([[x, D2, 23], [x + .72, D2, 23]], 1.6, CREAM); }
  q.panel('l', 1.44, D2, 0, .98, 32, lit(CREAM, 0)); q.panel('l', 1.52, D2, 0, .82, 29, lit('8a5a48', -.05)); for (let i = 0; i < 4; i++) q.panel('l', 1.52, D2, 5 + i * 6.4, .82, 1.4, lit('8a5a48', .25), .2);
  q.panel('r', 3.9, 1.9, 13, .6, 20, lit2 ? '#e9bf74' : '#a9c4d2'); q.panel('r', 3.9, .95, 13, .6, 20, lit2 ? '#e9bf74' : '#a9c4d2'); q.box(3.2, D2 + .1, 0, .42, .4, 15, 'd2a269'); q.box(2.75, D2 + .16, 0, .34, .34, 11, 'c08d54');
  return { tex: texture(cv, k), cv, ax, ay, w, h, stacks: ([[.45, .4, 130], [1.25, .35, 116]] as P3[]).map(p => [(p[0] - p[1]) * 32, (p[0] + p[1]) * 16 - p[2]] as [number, number]) };
}
const shots = new Map<string, string>();
/** Рисунок ленты для кнопок. */
function strip(fast: boolean): HTMLCanvasElement { const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 128; g.fillStyle = lit(fast ? 'e0b45a' : 'c79a68', 0); g.beginPath(); g.roundRect(2, 12, 124, 104, 8); g.fill(); g.fillStyle = '#' + (fast ? '5f7f9e' : '7d706a'); g.fillRect(2, 24, 124, 80); g.fillStyle = '#' + (fast ? 'a9cfee' : 'b9ab9c'); for (const x of [14, 54, 94]) { g.beginPath(); g.moveTo(x, 34); g.lineTo(x + 24, 64); g.lineTo(x, 94); g.lineTo(x + 13, 94); g.lineTo(x + 37, 64); g.lineTo(x + 13, 34); g.closePath(); g.fill(); } return c; }
/** Предмет картинкой для кнопок и окон: обрезаем пустые края. */
export function shot(id: string): string {
  let u = shots.get(id); if (u) return u;
  if (id === 'belt' || id === 'fast') u = strip(id === 'fast').toDataURL(); else {
    const { cv } = canvas(id, 2), g = cv.getContext('2d', { willReadFrequently: true })!, { width: w, height: h } = cv, d = g.getImageData(0, 0, w, h).data; let top = h, low = 0, left = w, right = 0; for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (d[(y * w + x) * 4 + 3] > 20) { top = Math.min(top, y); low = Math.max(low, y); left = Math.min(left, x); right = Math.max(right, x); }
    const c = document.createElement('canvas'); c.width = right - left + 4; c.height = low - top + 4; c.getContext('2d')!.drawImage(cv, 2 - left, 2 - top); u = c.toDataURL();
  }
  shots.set(id, u); return u;
}
/** Он же для окон и кнопок: настоящий рисунок или свой. */
export function rig(art: Art, id: string, size: number): HTMLElement { const n = drawn(art, id)[0]; return n ? icon(art, n, size) : h('i', { class: 'ic', style: `width:${size}px;height:${size}px` }, h('b', { class: 'real', style: `width:${size}px;height:${size}px;background:url(${shot(id)}) center/contain no-repeat` })); }
export { BRASS, COPPER, CREAM, DARK, FIRE, Kit, STEEL, WOOD };
