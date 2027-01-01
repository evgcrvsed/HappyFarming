// Цех на экране: вид сверху, клетки квадратные. Пол, стена с окнами, дорога, станки, ленты, мосты и дроны. Сам ничего не решает: показывает то, что посчитал shared/works.ts.
import { Assets, BitmapText, Container, Graphics, Sprite, Text, TextStyle, Texture, TilingSprite } from 'pixi.js';
import { GOODS, MACHINES } from '../shared/data.ts';
import { seeded } from '../shared/farm.ts';
import { around, cells, DX, DY, IDS, Maker, Port, Steam, TICK, Track, Unit, type Row, type Works } from '../shared/works.ts';
import { goods as made } from '../shared/route.ts';
import { Net, type Tile } from '../shared/belts.ts';
import type { App } from './app.ts';
import { Pic, type Art } from './assets.ts';
import { clamp, weak } from './dom.ts';
import { BEAT, BRASS, CELL, COPPER, Crate, DARK, drawn, FX, Kit, lit, machine, STEEL, texture, trinkets, type Fx } from './forge.ts';
import { mood, sign, type Mood } from './moods.ts';
import { sunlight } from './shaders.ts';
import { Sparks } from './sparks.ts';
import { Floor, Swarm, Tracks } from './swarm.ts';

const T = CELL, WALL = 172, CHUNK = 16, UP = 12, hexed = (c: string) => parseInt(c.replace('#', ''), 16), rnd = (a: number, b: number) => a + Math.random() * (b - a);
const blend = (a: number, b: number, k: number) => { let v = 0; for (const s of [16, 8, 0]) v |= Math.round((a >> s & 255) + ((b >> s & 255) - (a >> s & 255)) * k) << s; return v; };
/** Стиль один на все надписи: на каждый новый PixiJS заводит свой шрифт. */
const PAY = new TextStyle({ fontFamily: 'Nunito Variable', fontSize: 34, fontWeight: '800', fill: 0xffdc6b, stroke: { color: 0x6b4310, width: 7, join: 'round' } });
/** Подсветка на полу. kind: fill - заливка с рамкой, pick - уголки вокруг предмета, zone - куда летают дроны, line - черта между концами моста. */
export interface Mark { x: number; y: number; w: number; h: number; c?: number; a?: number; kind?: 'fill' | 'pick' | 'zone' }
/** Тень того, что будет построено. Клетки в rows считаются от x, y. bad - что сюда не встанет. */
export interface Ghost { rows: Row[]; x: number; y: number; bad: (i: number) => boolean; soft?: boolean }

const paint = (w: number, h: number, fn: (g: CanvasRenderingContext2D) => void, k = 2) => { const c = document.createElement('canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); const g = c.getContext('2d')!; g.scale(k, k); fn(g); return texture(c, k); };
/** Картинка из атласа для цеха: пока открыт завод, ферма стоит, поэтому подмена размытой заготовки здесь сразу. */
const still = (art: Art, id: string) => { const p = new Pic(art, id); p.steady = true; return p; };
/** Чем заставлен двор. Нарисованное для завода наискосок здесь тоже к месту: это мелочи, а не станки. */
const YARD = [...['container', 'container2', 'forklift', 'pipes', 'gas', 'tank', 'pallets', 'bins', 'cart'].map(k => 'hall_yard_' + k), ...['barrels', 'crates', 'sacks', 'cans', 'spools', 'tools', 'pallet', 'tank', 'copper'].map(k => 'works_' + k)];
const SEG = 320;                                        // ширина одного куска стены
let common: ReturnType<typeof extras> | null = null;
function extras() {
  const truck = (c: string, load: string) => { const cv = paint(290, 130, g => {
    const k = new Kit(g, 16, 40, T); g.save(); g.filter = 'blur(5px)'; g.fillStyle = 'rgba(60,40,70,.35)'; g.beginPath(); g.roundRect(18, 66, 250, 52, 14); g.fill(); g.restore();
    for (const x of [.55, 1.25, 3.25]) { const [px, py] = k.p(x, 1.12, 6); for (const [r, q] of [[13, '#4a3d44'], [7, '#cfd5d8'], [2.6, '#8a7f80']] as [number, string][]) { g.beginPath(); g.arc(px, py, r, 0, 7); g.fillStyle = q; g.fill(); } }
    k.box(0, .12, 14, 3.95, .96, 10, DARK); k.box(-.05, .02, 22, 2.75, 1.08, 74, load); k.panel('l', .15, 1.1, 32, 2.3, 44, lit(load, .35)); k.box(2.82, .1, 20, 1.08, .92, 52, c); k.panel('l', 3.0, 1.02, 44, .62, 24, '#dceef2'); k.box(3.72, .16, 26, .2, .8, 14, lit(c, -.1).slice(1)); k.cyl(3.95, .3, 26, .07, 5, 'ffe9a8'); k.cyl(3.95, .9, 26, .07, 5, 'ffe9a8');
  }, 2.5); return cv; };
  /** Вещь во дворе: ширина и глубина в клетках, высота в точках и сам рисунок. */
  const thing = (w: number, d: number, up: number, fn: (k: Kit) => void) => ({ w, d, up, tex: paint((w + .4) * T, (d + .4) * T + up, g => { g.save(); g.filter = 'blur(6px)'; g.fillStyle = 'rgba(60,40,70,.34)'; g.beginPath(); g.roundRect(.2 * T + 5, up + .1 * T + 7, w * T, d * T, 12); g.fill(); g.restore(); fn(new Kit(g, .1 * T, up, T)); }) });
  const pallet = (k: Kit, w: number, d: number) => { for (let i = 0; i < 3; i++) k.box(0, i * (d - .16) / 2, 0, w, .16, 5, '9a6f45'); for (let i = 0; i < 5; i++) k.box(i * (w - .22) / 4, 0, 5, .22, d, 4, 'b7834f'); };
  return {
    yard: [
      thing(1.6, 1.4, 40, k => { pallet(k, 1.6, 1.4); for (const [x, y, z, c] of [[.06, .06, 9, 'd9b27a'], [.83, .08, 9, 'c99d62'], [.08, .72, 9, 'c99d62'], [.84, .74, 9, 'd9b27a'], [.4, .3, 35, 'e3c08c']] as [number, number, number, string][]) { k.box(x, y, z, .7, .6, 26, c); k.box(x + .29, y, z + 26, .12, .6, .6, 'f3e4c6'); } }),
      thing(1.5, 1.4, 30, k => { for (const [x, y, c] of [[.4, .4, '6f9cc0'], [1.1, .38, '6f9cc0'], [.42, 1.02, 'd9735c'], [1.12, 1.04, '6f9cc0']] as [number, number, string][]) { k.cyl(x, y, 0, .32, 44, c); k.hoop(x, y, 14, .32, 'c3cbd1', 2); k.hoop(x, y, 30, .32, 'c3cbd1', 2); } }),
      thing(1.6, 1.3, 26, k => { pallet(k, 1.6, 1.3); for (const [x, y, z] of [[.4, .36, 9], [1.16, .36, 9], [.4, .92, 9], [1.16, .92, 9], [.78, .62, 26]]) { k.dome(x, y, z, .4, 24, 'e6d3ac'); k.pipe([[x - .06, y, z + 22], [x + .06, y, z + 22]], 5, 'b7834f'); } }),
      thing(1.5, 3.5, 34, k => { k.box(0, 0, 0, 1.5, 3.5, 78, '5f8fb4'); for (let i = 0; i < 11; i++) k.box(.06, .12 + i * .3, 78, 1.38, .1, 2, '5480a4'); k.panel('l', .12, 3.5, 8, .6, 60, lit('5f8fb4', .2)); k.panel('l', .78, 3.5, 8, .6, 60, lit('5f8fb4', .2)); }),
      thing(1.6, 1.7, 46, k => { k.cyl(.8, .85, 0, .74, 76, 'c3cbd1'); for (const z of [14, 40, 64]) k.hoop(.8, .85, z, .74, 'dcab55', 2.4); k.dome(.8, .85, 76, .74, 26, 'c3cbd1'); k.pipe([[.8, .85, 96], [.8, .2, 96], [.8, .1, 10]], 6, 'cd8457'); }),
    ],
    gear: paint(64, 64, g => { g.translate(32, 32); g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10, r = i & 1 ? 23 : 30; g.lineTo(Math.cos(a - .1) * r, Math.sin(a - .1) * r); g.lineTo(Math.cos(a + .1) * r, Math.sin(a + .1) * r); } g.closePath(); g.fill(); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 5; i++) { const a = i * Math.PI * .4; g.beginPath(); g.arc(Math.cos(a) * 14, Math.sin(a) * 14, 4.6, 0, 7); g.fill(); } g.globalCompositeOperation = 'source-over'; g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fillStyle = '#d9d0c4'; g.fill(); g.beginPath(); g.arc(0, 0, 3, 0, 7); g.fillStyle = '#6d5d5a'; g.fill(); }),
    puff: paint(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(.4, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }, 1),
    // кусок стены: кирпич, окно (сквозь него видно небо), трубы, столб с лампой
    wall: paint(SEG, WALL, g => {
      const r = seeded('стена'); g.fillStyle = '#cf9170'; g.fillRect(0, 0, SEG, WALL); for (let j = 0; j < 17; j++) for (let x = (j & 1) * -12; x < SEG; x += 24) { g.fillStyle = `rgba(${r() < .5 ? '236,184,150' : '176,108,80'},${.22 + r() * .4})`; g.fillRect(x + 1, 4 + j * 10, 22, 8); }
      g.fillStyle = '#93ad92'; g.fillRect(0, WALL - 46, SEG, 46); g.fillStyle = '#f3e4c6'; g.fillRect(0, WALL - 52, SEG, 7); g.fillStyle = '#6f8570'; g.fillRect(0, WALL - 8, SEG, 8); g.fillStyle = 'rgba(95,117,96,.4)'; for (let x = 20; x < SEG; x += 32) g.fillRect(x, WALL - 44, 2, 34);
      g.fillStyle = '#f3e4c6'; g.fillRect(0, 0, SEG, 12); g.fillStyle = 'rgba(90,58,52,.28)'; g.fillRect(0, 12, SEG, 3);
      const X = 74, Y = 34, W = 172, H = 74; g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.beginPath(); g.roundRect(X, Y, W, H, 14); g.fill(); g.restore(); g.strokeStyle = '#f6ead2'; g.lineWidth = 8; g.beginPath(); g.roundRect(X, Y, W, H, 14); g.stroke(); g.fillStyle = '#f6ead2'; for (let k = 1; k < 5; k++) g.fillRect(X + W * k / 5 - 2, Y, 4, H); g.fillRect(X, Y + H / 2 - 2, W, 4); g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.moveTo(X + 12, Y + H - 6); g.lineTo(X + 74, Y + 6); g.lineTo(X + 104, Y + 6); g.lineTo(X + 40, Y + H - 6); g.fill(); g.fillStyle = '#e3cfa8'; g.fillRect(X - 8, Y + H + 3, W + 16, 7);
      const tube = (y: number, w: number, c: string) => { g.fillStyle = lit(c, -.25); g.fillRect(0, y, SEG, w); g.fillStyle = '#' + c; g.fillRect(0, y, SEG, w * .66); g.fillStyle = lit(c, .55); g.fillRect(0, y + w * .16, SEG, w * .2); }; tube(16, 9, COPPER); tube(114, 5, STEEL);
      g.fillStyle = '#b87a5e'; g.fillRect(-12, 0, 24, WALL); g.fillRect(SEG - 12, 0, 24, WALL); g.fillStyle = 'rgba(255,226,194,.3)'; g.fillRect(-12, 0, 6, WALL); g.fillRect(SEG - 12, 0, 6, WALL); g.fillStyle = '#8c6a58'; g.fillRect(0, WALL - 14, 15, 8); g.fillRect(SEG - 15, WALL - 14, 15, 8);
      for (const x of [34, 286]) { g.fillStyle = '#' + STEEL; g.fillRect(x - 4, 20, 8, 96); g.fillStyle = lit(STEEL, .55); g.fillRect(x - 2.4, 20, 2, 96); g.beginPath(); g.arc(x, 66, 9, 0, 7); g.fillStyle = lit(BRASS, -.1); g.fill(); g.beginPath(); g.arc(x, 66, 6.8, 0, 7); g.fillStyle = '#fffaf0'; g.fill(); g.strokeStyle = '#b04a40'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x, 66); g.lineTo(x + 3.4, 62); g.stroke(); }
      for (const x of [0, SEG]) { g.fillStyle = '#5f7560'; g.beginPath(); g.moveTo(x - 13, 82); g.lineTo(x + 13, 82); g.lineTo(x + 6, 68); g.lineTo(x - 6, 68); g.fill(); g.beginPath(); g.ellipse(x, 82, 13, 4, 0, 0, 7); g.fillStyle = '#ffe9b0'; g.fill(); }
    }, 2),
    chimney: paint(120, 330, g => { const k = new Kit(g, 60, 300); void k; const q = g.createLinearGradient(28, 0, 92, 0); q.addColorStop(0, lit('c07a5c', .1)); q.addColorStop(.3, lit('c07a5c', .3)); q.addColorStop(1, lit('c07a5c', -.35)); g.beginPath(); g.moveTo(24, 320); g.lineTo(36, 24); g.lineTo(84, 24); g.lineTo(96, 320); g.closePath(); g.fillStyle = q; g.fill(); g.fillStyle = 'rgba(120,64,50,.25)'; for (let y = 34; y < 316; y += 13) g.fillRect(26, y, 68, 2); for (const y of [96, 190]) { g.fillStyle = '#ead8b8'; g.fillRect(31, y, 58, 11); } g.fillStyle = '#f3e4c6'; g.beginPath(); g.roundRect(30, 14, 60, 14, 5); g.fill(); g.beginPath(); g.ellipse(60, 15, 27, 7, 0, 0, 7); g.fillStyle = '#5a4a50'; g.fill(); }, 2),
    supply: truck('5f8fb4', 'ead9b8'), ship: truck('c8604c', 'f3e6cc'),
  };
}

/** Большой предмет на полу: станок, ворота, ящик, люк. Есть, только пока виден. */
class Stand {
  box = new Container(); body: Sprite; u: Unit; id: string; private h: Hall; private film: string[]; private gears: { s: Sprite; v: number }[] = []; private parts: { f: Fx; o: Graphics; x: number; y: number }[] = []; private fx: { f: Fx; x: number; y: number; t: number }[] = [];
  /** Окошки в стенках: клетка снаружи, сторона и отдаёт ли сюда станок. */
  ports: { x: number; y: number; d: number; out: boolean }[] = [];
  mood: Mood = { tone: 'rest', text: '' }; since = 0; private check = 0; private t = Math.random() * 9; private level = 0; private gold = 0; private pay = 0; private pop = 1; sign = ''; seen = 0;
  constructor(h: Hall, u: Unit, fresh: boolean) {
    this.h = h; this.u = u; this.id = u.id; const { art } = h.app, film = this.film = drawn(art, u.id), k = T * 1.5, up = k / 45 * .42, big = u.kind.size[0] > 2;
    if (film[0]) { const b = this.body = still(art, film[0]); b.position.set(u.w * T / 2, u.h * T); } else { const p = machine(u.id); this.body = new Sprite(p.tex); this.body.position.set(-p.ax, -p.ay); }
    this.box.addChild(this.body);
    if (big) for (const f of FX[u.id] ?? []) { if (f.side === 'r') continue; const x = f.at[0] * k, y = f.at[1] * k - f.at[2] * up;
      if (f.k === 'gear') { if (film[0]) continue; const s = new Sprite(common!.gear); s.anchor.set(.5); s.scale.set((f.r ?? 10) / 30 * 1.7); s.tint = f.color ?? hexed(BRASS); s.position.set(x, y); this.box.addChild(s); this.gears.push({ s, v: this.gears.length & 1 ? -2.2 : 3 }); }
      else if (f.k === 'bob' || f.k === 'arm') { if (film[0]) continue; const o = new Graphics(); if (f.k === 'bob') { const r = (f.r ?? 16) * 1.8; o.ellipse(0, 0, r, r * .84).fill(f.color ? blend(f.color, 0x4b3550, .2) : 0x9aa5ac).ellipse(0, -7, r, r * .84).fill(f.color ?? 0xdfe6ea); } o.position.set(x, y); this.box.addChild(o); this.parts.push({ f, o, x, y }); }
      else this.fx.push({ f, x, y, t: Math.random() }); }
    if (fresh) this.pop = 0; h.bodies.addChild(this.box); this.place();
  }
  place() { const { u } = this; this.box.position.set(u.x * T, u.y * T); this.box.zIndex = u.y + u.h + (u.w > 1 ? 0 : 3); this.check = 0; this.holes(); }
  /** Где к предмету подходит лента и где он сам кладёт на неё готовое. */
  private holes() {
    const { u, h } = this, { works: w } = h, l = made(u); this.ports = []; for (const e of u.node.exits) if (!l || l.some(k => e.want.of[k])) this.ports.push({ x: e.x, y: e.y, d: e.dir, out: true });
    if (!(u.node instanceof Port)) for (const c of around(u)) { const t = w.net.tiles[w.net.tile(c.x, c.y, c.d)]; if (t && t.kind !== 'router' && t.rot === ((c.d + 2) & 3) && t.kind !== 'dive') this.ports.push({ x: c.x, y: c.y, d: c.d, out: false }); }
  }
  paid(gold: number) { this.gold += gold; }
  get busy() { return this.mood.tone === 'work'; }
  tick(dt: number) {
    const { u, h } = this, w = h.works, n = u.node; this.t += dt;
    if ((this.check -= dt) < 0) { this.check = .3 + Math.random() * .1; const m = mood(w, u); if (m.tone !== this.mood.tone || m.text !== this.mood.text && m.tone === 'help') this.since = h.time; this.mood = m; this.sign = sign(w, u); }
    if (this.gold && (this.pay -= dt) < 0) { const q = Math.floor(this.gold); if (q) { h.float(u.cx, u.y + .4, `+${q}`); this.gold -= q; this.pay = 1; } }
    if (this.pop < 1) { this.pop = Math.min(1, this.pop + dt * 4.5); const k = 1 + Math.sin(this.pop * Math.PI) * .12 * (1 - this.pop * .4); this.box.scale.set(k); this.box.position.set(u.x * T - (k - 1) * u.w * T / 2, u.y * T - (k - 1) * u.h * T / 2); }
    const run = this.busy ? 1 : 0, k = (n instanceof Maker ? w.ratio * (1 + u.lvl * .35) : 1); this.level += (run - this.level) * Math.min(1, dt * 3);
    if (this.film.length > 1) (this.body as Pic).show(this.film[run ? Math.floor(this.t * (BEAT[u.id] ?? 6) * Math.max(.4, k)) % this.film.length : 0]);
    for (const g of this.gears) g.s.rotation += dt * this.level * k * g.v;
    for (const { f, o, y } of this.parts) if (f.k === 'bob') o.y = y - Math.abs(Math.sin(this.t * 3.4 * k)) * (f.h ?? 10) * 1.1 * this.level; else this.arm(o);
    if (!this.busy) return;
    for (const q of this.fx) { if (q.f.k === 'glow') h.shine(u.x * T + q.x, u.y * T + q.y, (q.f.r ?? 60) / 50 * 1.5, .5 + .1 * Math.sin(this.t * 13)); else if (h.rich && (q.t -= dt) < 0) { q.t = rnd(.5, 1.5) / (q.f.rate ?? 1); h.puff(q.f.k, u.x * T + q.x, u.y * T + q.y); } }
  }
  /** Рука робота-сборщика: берёт сбоку и кладёт на стол. */
  private arm(g: Graphics) { const a = this.level * Math.sin(this.t * 2.1), b = .5 + .5 * Math.cos(this.t * 4.2), x = a * 46, y = 60 - b * 20 * this.level, ex = x * .45 - 6, ey = 22 - 8 * b; g.clear().moveTo(0, 0).lineTo(ex, ey).lineTo(x, y).stroke({ width: 15, color: 0xb98a3c, cap: 'round', join: 'round' }).moveTo(-1, -2).lineTo(ex - 1, ey - 2).lineTo(x - 1, y - 2).stroke({ width: 10, color: 0xf0cf6e, cap: 'round', join: 'round' }).circle(0, 0, 11).circle(ex, ey, 8).fill(0x7d6a60).moveTo(x - 8, y).lineTo(x - 9, y + 13).moveTo(x + 8, y).lineTo(x + 9, y + 13).stroke({ width: 5, color: 0x7d6a60, cap: 'round' }); }
  destroy() { this.box.destroy({ children: true }); }
}

interface Truck { s: Sprite; kind: 'supply' | 'ship'; x: number; stop: number; wait: number; v: number }

export class Hall {
  app: App; stage = new Container(); crate: Crate; private bits = trinkets().bits;
  private outside = new Container(); private inside = new Container(); private cover = new Container(); private ground: TilingSprite | null = null; private yard = new Graphics(); private stuff = new Container(); private back = new Container(); private near = new Container(); private lane = new Container(); private wall = new Container(); private sky = new Graphics(); private zones = new Graphics(); private spin: Sprite[] = [];
  private floor = new Floor(); private tracks = new Tracks(); private plates: Swarm; private goods: Swarm; private tops: Swarm; private shades: Swarm; bodies = new Container(); private arms: Swarm; private held: Swarm; private boards: Swarm; private icons: Swarm; private map: Swarm; private fly: Swarm; private freight: Swarm; private glows: Swarm;
  private marksG = new Graphics(); private ghosts = new Container(); private gtracks = new Tracks(); private gbad = new Tracks(); private floats = new Container(); private rise: { o: BitmapText; t: number; y: number }[] = [];
  sparks: Sparks; cam = { x: 0, y: 0, z: 1 }; private vel = { x: 0, y: 0 }; private view = { x0: 0, y0: 0, x1: 0, y1: 0 }; private goal: { x: number; y: number; z: number } | null = null;
  private stands = new Map<Unit, Stand>(); private chunks = new Map<number, Unit[]>(); private turn = -1; private size = ''; private dress = ''; private look = ''; private of: Works | null = null; private known = new Set<Unit>(); private shown: Unit[] = []; private box = '';
  private trucks: Truck[] = []; private due = { supply: 0, ship: 3 }; private orders = 0; private load = 0; time = 0; dark = 0; rich = !weak; W = 1; H = 1; build = 0; private grid = 0;
  /** Показывать ли значки над предметами (клавиша Alt). */
  signs = true;
  /** Какой гул стоит в цеху, 0..1. */
  hum = 0;

  constructor(app: App) {
    this.app = app; common ??= extras(); this.crate = new Crate(app.art); this.sparks = new Sparks(app.art, weak ? 60 : 220); this.sparks.own.set('puff', common.puff); this.sparks.gust = () => .35;
    const p = trinkets().source, c = this.crate.source, part = () => new Swarm(p), item = () => new Swarm(c); this.plates = part(); this.goods = item(); this.tops = part(); this.shades = part(); this.arms = part(); this.held = item(); this.boards = part(); this.icons = item(); this.map = part(); this.fly = part(); this.freight = item(); this.glows = part(); this.glows.view.blendMode = 'add';
    this.bodies.sortableChildren = this.near.sortableChildren = this.back.sortableChildren = true; this.gtracks.tint.set([1, 1, 1, .78]); this.gbad.tint.set([1, .62, .56, .8]);
    this.outside.addChild(this.back, this.yard, this.stuff); this.inside.addChild(this.sky, this.floor.view, this.wall, this.zones, this.tracks.view, this.plates.view, this.goods.view, this.tops.view, this.shades.view, this.bodies, this.map.view, this.arms.view, this.held.view); this.cover.addChild(this.near, this.lane);
    this.stage.addChild(this.outside, this.inside, this.cover, this.sparks.box, this.glows.view, this.fly.view, this.freight.view, this.marksG, this.gtracks.view, this.gbad.view, this.ghosts, this.boards.view, this.icons.view, this.floats);
  }
  get works(): Works { return this.app.g.works!; }
  /** Сколько точек экрана в клетке. */
  get cell() { return T * this.cam.z; }
  /** Значки над станками вблизи не растут вместе с цехом. */
  get calm() { return 1 / clamp(this.cam.z, .62, 1.35); }

  // ------------------------------------------------------------ камера
  resize() { this.W = Math.max(1, innerWidth); this.H = Math.max(1, innerHeight); this.clamp(); }
  toWorld(px: number, py: number) { const c = this.cam; return { x: ((px - this.W / 2) / c.z + c.x) / T, y: ((py - this.H / 2) / c.z + c.y) / T }; }
  at(px: number, py: number) { const p = this.toWorld(px, py); return { x: Math.floor(p.x), y: Math.floor(p.y) }; }
  screenOf(x: number, y: number) { const c = this.cam; return { x: (x * T - c.x) * c.z + this.W / 2, y: (y * T - c.y) * c.z + this.H / 2 }; }
  private get least() { const { W, H } = this.works; return clamp(Math.min(this.W / (W + 6), this.H / (H + 10)) / T, .05, .5); }
  private clamp() { const c = this.cam, { W, H } = this.works; c.z = clamp(c.z, this.least, 2.6); c.x = clamp(c.x, -T, (W + 1) * T); c.y = clamp(c.y, -WALL, (H + 3) * T); }
  pan(dx: number, dy: number) { this.goal = null; this.cam.x -= dx / this.cam.z; this.cam.y -= dy / this.cam.z; this.clamp(); }
  fling(vx: number, vy: number) { this.vel.x = -vx / this.cam.z; this.vel.y = -vy / this.cam.z; }
  get gliding() { const { goal: g, cam: c } = this; return Math.hypot(this.vel.x, this.vel.y) > 30 || !!g && Math.hypot(g.x - c.x, g.y - c.y) * c.z > 40; }
  stop() { this.vel.x = this.vel.y = 0; this.goal = null; }
  zoom(k: number, px = this.W / 2, py = this.H / 2) { const a = this.toWorld(px, py); this.goal = null; this.cam.z = clamp(this.cam.z * k, this.least, 2.6); const b = this.toWorld(px, py); this.cam.x += (a.x - b.x) * T; this.cam.y += (a.y - b.y) * T; this.clamp(); }
  /** Показывает кусок цеха между верхней плашкой и палитрой. top, foot, side - сколько экрана занято сверху, снизу и справа. px - сколько точек на клетку не больше, left - сколько занято слева. */
  frame(x0: number, y0: number, x1: number, y1: number, o: { now?: boolean; top?: number; foot?: number; side?: number; left?: number; px?: number } = {}) {
    const { top = 70, foot = 130, side = 0, left = 0, px = 56 } = o, z = clamp(Math.min((this.W - side - left - 24) / (x1 - x0 + 1), (this.H - top - foot) / (y1 - y0 + 1), px) / T, this.least, 2.2), to = { x: (x0 + x1) / 2 * T + (side - left) / 2 / z, y: (y0 + y1) / 2 * T + (foot - top) / 2 / z, z };
    if (o.now) { this.cam = to; this.vel.x = this.vel.y = 0; this.goal = null; this.clamp(); } else this.goal = to;
  }
  /** Всё, что построено. Пусто - левый верхний угол цеха. */
  bounds() { const { units, W, H } = this.works; if (!units.length) return { x0: 0, y0: 0, x1: Math.min(16, W), y1: Math.min(12, H) }; let x0 = W, y0 = H, x1 = 0, y1 = 0; for (const u of units) { x0 = Math.min(x0, u.x); y0 = Math.min(y0, u.y); x1 = Math.max(x1, u.x + u.w); y1 = Math.max(y1, u.y + u.h); } return { x0: x0 - 1.5, y0: y0 - 2, x1: x1 + 1.5, y1: y1 + 1.5 }; }
  glide(u: { cx: number; cy: number }, z = Math.max(.8, this.cam.z)) { this.goal = { x: u.cx * T, y: u.cy * T, z }; }
  /** Плавно сдвигает вид на столько точек экрана. */
  slide(dx: number, dy: number) { const c = this.cam; this.goal = { x: c.x - dx / c.z, y: c.y - dy / c.z, z: c.z }; }

  // ------------------------------------------------------------ стена, двор и дорога
  private scene() {
    const { W, H } = this.works, { art } = this.app, x2 = common!, s = this.app.w.year.season(), r = seeded('двор' + W), w = W * T, hh = H * T, snow = s === 'winter';
    for (const c of [this.wall, this.near, this.back, this.stuff]) for (const o of c.removeChildren()) o.destroy({ children: true }); this.spin = []; this.floor.size(W, H);
    this.sky.clear().rect(0, -WALL, w, WALL - 50).fill(0xffffff);
    const wall = new TilingSprite({ texture: x2.wall, width: w, height: WALL }); wall.position.set(0, -WALL); const side = new Graphics(), brick = 0xc98a6c, cap = snow ? 0xf4f1f8 : 0xf3e4c6;
    side.rect(-22, -WALL - 12, 22, hh + WALL + 26).fill(brick).rect(w, -WALL - 12, 22, hh + WALL + 26).fill(brick).rect(-22, -WALL - 16, w + 44, 16).fill(cap).rect(-22, -WALL - 16, 14, hh + WALL + 30).fill(cap).rect(w + 8, -WALL - 16, 14, hh + WALL + 30).fill(cap).rect(-22, hh, w + 44, 14).fill(cap).rect(-22, hh + 14, w + 44, 12).fill(blend(brick, 0x4b3550, .25));
    for (const x of [3, W - 8]) side.rect(x * T, hh - 1, 5 * T, 30).fill(0x6a5a55).rect(x * T, hh + 8, 5 * T, 6).fill(0xf0c04c);
    this.wall.addChild(wall, side);
    const name = this.works.p.name || 'Любимый завод', label = new Text({ text: name, style: { fontFamily: 'Nunito Variable', fontSize: 30, fontWeight: '900', fill: 0x7a4a2a }, resolution: 3 }), wide = Math.min(w - 40, label.width + 56), plate = new Graphics().roundRect(-wide / 2, -26, wide, 52, 14).fill(0xb98a58).roundRect(-wide / 2 + 4, -22, wide - 8, 44, 11).fill(0xfff3d8); label.anchor.set(.5); label.scale.set(Math.min(1, (wide - 40) / label.width)); const board = new Container(); board.addChild(plate, label); board.position.set(Math.min(w / 2, 11 * T), -WALL - 22); this.wall.addChild(board);
    for (let i = 1; i * SEG < w - 60; i += 2) { const f = new Sprite(x2.gear); f.anchor.set(.5); f.scale.set(.5); f.tint = hexed(COPPER); f.position.set(i * SEG, -WALL + 128); this.wall.addChild(f); this.spin.push(f); }
    // двор: плиты вокруг цеха, дорога с разметкой, деревья
    const g = this.yard.clear(), y0 = hh + 60, y1 = y0 + 168, road = snow ? 0xb9b3bd : 0xa3999a, stone = snow ? 0xe2dce2 : 0xd3c5b2; g.rect(-150, -WALL - 40, w + 300, y0 + WALL + 60).fill(stone); for (let i = 0; i < Math.min(500, W * 3); i++) { const x = -150 + r() * (w + 300), y = r() < .5 ? hh + 26 + r() * 40 : -WALL + r() * (hh + WALL), out = y < hh ? r() < .5 ? -150 + r() * 120 : w + 26 + r() * 120 : x; g.roundRect(out, y, 44, 30, 4).fill({ color: r() < .5 ? 0xffffff : 0x8a7466, alpha: .12 }); }
    g.rect(-3000, y0, w + 6000, y1 - y0).fill(road).rect(-3000, y0 - 9, w + 6000, 9).fill(blend(road, 0xffffff, .4)).rect(-3000, y1, w + 6000, 9).fill(blend(road, 0xffffff, .4)); for (let x = -1600; x < w + 1600; x += 128) g.rect(x, (y0 + y1) / 2 - 3, 64, 6).fill({ color: 0xfff3d0, alpha: .8 });
    for (const [x, c] of [[3, 0x7fa6c6], [W - 8, 0xd97a5e]] as [number, number][]) g.rect(x * T, hh + 30, 5 * T, y0 - hh - 39).fill(c);
    const plant = (n0: string, x: number, y: number, k: number, front: boolean) => { const { w: world } = this.app, n = world.year.pick(art, n0), id = art.has(n) ? n : art.has(n0 + '_y6') ? `${n0}_y${[0, 6, 10, 14][['spring', 'summer', 'autumn', 'winter'].indexOf(s)] || 2}` : n0; if (!art.has(id)) return; const p = still(art, id); p.kx = p.ky = k; p.dir = r() < .5 ? -1 : 1; p.fit(); p.position.set(x, y); p.zIndex = y; (front ? this.near : this.back).addChild(p); };
    const kinds = ['env_pine', 'env_birch', 'env_bush1', 'env_bush2', 'env_pine', 'env_rock'], many = Math.min(160, 30 + Math.round((W + H) / 3)); for (let i = 0; i < many; i++) { const q = r() * (2 * W + 2 * H), k = 1.2 + r() * .6, n = kinds[Math.floor(r() * kinds.length)]; if (q < W) plant(n, q * T, -WALL - 70 - r() * 420, k, false); else if (q < 2 * W) plant(n, (q - W) * T, y1 + 120 + r() * 420, k, true); else { const y = (q - 2 * W) / 2 * T; plant(n, i & 1 ? -230 - r() * 460 : w + 230 + r() * 460, y, k, false); } }
    // вещи во дворе: что художник нарисовал, а контейнеры и остальное, пока их нет, рисуем сами
    const own = YARD.filter(n => art.has(n)), bare = !own.some(n => n.startsWith('hall_'));
    for (const x0 of [-146, w + 26]) for (let y = T * (1 + r() * 2); y < hh - 3 * T;) {
      const gap = (.5 + r() * Math.max(3, H / 14)) * T; if (!own.length || bare && r() < .35) { const q = x2.yard[Math.floor(r() * x2.yard.length)], o = new Sprite(q.tex); o.position.set(x0 + 4 + r() * (118 - q.w * T) - .1 * T, y - q.up); this.stuff.addChild(o); y += q.d * T + gap; continue; }
      const n = own[Math.floor(r() * own.length)], p = still(art, n), k = n.startsWith('works_') ? 1.42 : 1, [pw, ph] = art.rec(n)!.s, a = pw * k, x = x0 + 4 + a / 2 + r() * Math.max(0, 118 - a), low = y + Math.max(60, ph * k * .8); this.stuff.addChild(new Graphics().ellipse(x + 5, low - 5, a * .5, Math.min(26, a * .2)).fill({ color: 0x4b3550, alpha: .2 })); p.kx = p.ky = k; p.fit(); p.position.set(x, low); this.stuff.addChild(p); y = low + gap;
    }
    for (const x of [.3, 1.7]) { const o = new Sprite(x2.chimney); o.anchor.set(.5, 1); o.position.set(w - (3 + x * 2) * T, -WALL + 6); this.back.addChild(o); o.zIndex = 1e6; }
    void this.scenery(s);
  }
  private get stacks(): [number, number][] { const w = this.works.W * T; return [[w - 3.6 * T, -WALL - 305], [w - 6.4 * T, -WALL - 305]]; }
  private async scenery(s: string) {
    const { art } = this.app, im = art.man.images, g = im['grass_' + s] ?? im.grass, key = s + g?.[0]; this.dress = key;
    const t = g ? await Assets.load<Texture>({ src: '/art/' + g[0], data: { scaleMode: 'linear', autoGenerateMipmaps: true, addressMode: 'repeat' } }).catch(() => null) : null; if (this.dress !== key || !t) return;
    this.ground?.destroy(); this.ground = new TilingSprite({ texture: t, width: 100, height: 100 }); this.ground.tileScale.set(.7); this.outside.addChildAt(this.ground, 0); this.turf();
  }
  /** Луг тянется далеко за цех. */
  private turf() { if (!this.ground) return; const { W, H } = this.works, m = 3200; this.ground.position.set(-m, -m); this.ground.width = W * T + m * 2; this.ground.height = H * T + m * 2; }
  rename() { this.size = ''; }

  // ------------------------------------------------------------ что стоит
  private sync() {
    const { works: w } = this, fresh = this.of === w && this.turn >= 0; w.fresh(); this.turn = w.turn; this.chunks.clear(); this.box = '';
    const live = new Set(w.units); for (const [u, s] of this.stands) if (!live.has(u) || s.id !== u.id) { s.destroy(); this.stands.delete(u); } else s.place();
    this.news = fresh ? new Set(w.units.filter(u => !this.known.has(u))) : new Set(); this.known = live;
    for (const u of w.units) { const k = Math.floor(u.y / CHUNK) * 1000 + Math.floor(u.x / CHUNK), l = this.chunks.get(k); if (l) l.push(u); else this.chunks.set(k, [u]); }
    this.tracks.set(belts(w.net)); this.zone();
  }
  private news = new Set<Unit>();
  /** Голубой пол: куда долетают дроны. */
  private lit = 0; zone(show = this.lit) { this.lit = show; const g = this.zones.clear(); if (!show) return; for (const p of this.works.units) if (p.node instanceof Port) { const r = p.node.reach + .5, { W, H } = this.works, x0 = Math.max(0, p.cx - r), y0 = Math.max(0, p.cy - r), x1 = Math.min(W, p.cx + r), y1 = Math.min(H, p.cy + r); g.rect(x0 * T, y0 * T, (x1 - x0) * T, (y1 - y0) * T).fill({ color: 0x7fc3f0, alpha: .16 * show }).stroke({ width: 5, color: 0x5fa8dc, alpha: .8 * show, alignment: 1 }); } }
  /** Что попало на экран. Пересчитывается, только когда вид сдвинулся на клетку или что-то построили. */
  private look2() {
    const { view: v } = this, x0 = Math.floor(v.x0 / T) - 3, y0 = Math.floor(v.y0 / T) - 2, x1 = Math.ceil(v.x1 / T) + 1, y1 = Math.ceil(v.y1 / T) + 3, far = this.cell < 9, key = [x0, y0, x1, y1, far, this.turn].join(); if (key === this.box) return; this.box = key; const out: Unit[] = this.shown = [], now = this.time;
    for (let cy = Math.floor((y0 - 5) / CHUNK); cy <= Math.floor(y1 / CHUNK); cy++) for (let cx = Math.floor((x0 - 5) / CHUNK); cx <= Math.floor(x1 / CHUNK); cx++) for (const u of this.chunks.get(cy * 1000 + cx) ?? []) if (u.id === 'bridge' || u.x <= x1 && u.y <= y1 && u.x + u.w >= x0 && u.y + u.h >= y0) out.push(u);
    if (!far) for (const u of out) if (!u.track) { let s = this.stands.get(u); if (!s) this.stands.set(u, s = new Stand(this, u, this.news.has(u))); s.seen = now; }
    this.news.clear(); for (const [u, s] of this.stands) if (s.seen < now) { if (far || Math.abs(u.x * T - this.cam.x) > (v.x1 - v.x0) + 800 || Math.abs(u.y * T - this.cam.y) > (v.y1 - v.y0) + 800) { s.destroy(); this.stands.delete(u); } else s.box.visible = false; } else s.box.visible = true;
  }
  pick(px: number, py: number): Unit | undefined { const c = this.at(px, py); return this.works.at(c.x, c.y); }

  // ------------------------------------------------------------ грузовики
  /** Заказали сырьё или что-то продали: за этим приедет машина. */
  ordered() { this.orders++; }
  sold(u: Unit, gold: number) { this.stands.get(u)?.paid(gold); this.load++; }
  private traffic(dt: number) {
    const { W, H } = this.works, { art } = this.app, y = H * T, call = (kind: 'supply' | 'ship') => { const id = 'hall_truck_' + kind, own = art.has(id), s = own ? still(art, id) : new Sprite(common![kind]); if (!own) s.anchor.set(.5, .92); this.lane.addChild(s); this.trucks.push({ s, kind, x: -14, stop: kind === 'supply' ? 5.5 : W - 5.5, wait: kind === 'supply' ? 2.6 : 3.2, v: 0 }); };
    this.due.supply -= dt; this.due.ship -= dt;
    if (this.orders && this.due.supply < 0 && !this.trucks.some(q => q.x < 4 && q.kind === 'supply')) { this.orders = 0; this.due.supply = 11; call('supply'); }
    if (this.load > 5 && this.due.ship < 0 && !this.trucks.some(q => q.kind === 'ship')) { this.due.ship = 16; this.load = 0; call('ship'); }
    for (const q of this.trucks) {
      const ahead = this.trucks.reduce((m, o) => o !== q && o.x > q.x ? Math.min(m, o.x - q.x) : m, 99), left = q.stop - q.x, top = 9 + W / 14, want = ahead < 5.5 ? 0 : q.wait > 0 && left > 0 ? Math.min(top, .5 + left * 1.6) : q.wait > 0 ? 0 : top;
      q.v += clamp(want - q.v, -dt * 24, dt * 9); if (q.wait > 0 && left < .06) { q.v = 0; if (q.wait === (q.kind === 'supply' ? 2.6 : 3.2)) this.app.snd.play('place', this.loud(q.x, H) * .7); q.wait -= dt; if (q.wait <= 0) this.app.snd.play('tractor', this.loud(q.x, H) * .4); }
      q.x += q.v * dt; q.s.position.set(q.x * T, y + 60 + (q.kind === 'supply' ? 92 : 128) - Math.abs(Math.sin(q.x * 3)) * Math.min(1, q.v) * 1.6);
      if (q.v > 1 && this.rich && Math.random() < dt * 5) this.puff('smoke', q.x * T - 130, q.s.y - 18);
    }
    this.trucks = this.trucks.filter(q => { if (q.x < W + 16) return true; q.s.destroy(); return false; });
  }

  // ------------------------------------------------------------ пар, искры, надписи
  shine(x: number, y: number, k: number, a: number) { this.glows.add(this.bits.glow, x, y, k, 0, a * (.35 + .5 * this.dark)); }
  puff(k: string, x: number, y: number) {
    const s = this.sparks; if (this.cell < 16 || x < this.view.x0 - 40 || x > this.view.x1 + 40 || y < this.view.y0 - 40 || y > this.view.y1 + 80) return;
    if (k === 'steam') s.fly('puff', { x: x + rnd(-6, 6), y, vx: rnd(-3, 6), vy: rnd(-40, -26), life: rnd(1.2, 2), size: rnd(18, 28), grow: 1.7, alpha: .5, wind: 16 });
    else if (k === 'smoke') s.fly('puff', { x: x + rnd(-3, 3), y, vx: rnd(-2, 5), vy: rnd(-36, -24), life: rnd(2, 3.2), size: rnd(18, 28), grow: 2.2, alpha: .32, wind: 30, tint: 0xd9d3dc });
    else if (k === 'cold') s.fly('puff', { x: x + rnd(-24, 24), y, vx: rnd(-8, 3), vy: rnd(2, 9), life: 1.6, size: rnd(18, 26), grow: .9, alpha: .34, tint: 0xe4f3ff });
    else s.fly('fx_spark', { x: x + rnd(-9, 9), y, vx: rnd(-44, 20), vy: rnd(-60, -14), g: 150, life: rnd(.5, .9), size: rnd(6, 10), add: true, tint: 0xffb45c });
  }
  float(x: number, y: number, text: string) { const a = x * T, b = y * T; if (this.floats.children.length > 24 || a < this.view.x0 || a > this.view.x1 || b < this.view.y0 || b > this.view.y1) return; const o = new BitmapText({ text, style: PAY }); o.anchor.set(.5); o.position.set(a, b); o.alpha = 0; this.floats.addChild(o); this.rise.push({ o, t: 0, y: b }); }
  /** Построили или разобрали. */
  poof(x: number, y: number, k = 1) { for (let i = 0; i < 6; i++) { const q = i / 6 * 6.28; this.sparks.fly('puff', { x: x * T + Math.cos(q) * 20 * k, y: y * T + Math.sin(q) * 18 * k, vx: Math.cos(q) * 70 * k, vy: Math.sin(q) * 60 * k - 8, drag: 3, life: .55, size: 26, grow: .6, alpha: .55 }); } }
  hail(u: Unit) { this.sparks.party(u.cx * T, u.y * T - 10, 24); this.sparks.twinkle(u.cx * T, u.y * T, 6, 50); }
  loud(x: number, y: number) { const c = this.cam, d = Math.hypot((x * T - c.x) * c.z / this.W, (y * T - c.y) * c.z / this.H); return clamp(1.15 - d, 0, 1) * clamp(.4 + c.z * .5, 0, 1); }

  // ------------------------------------------------------------ подсветка и тени
  marks(list: Mark[]) {
    const g = this.marksG.clear(), k = clamp(1 / this.cam.z, .5, 4);
    for (const m of list) { const x = m.x * T, y = m.y * T, w = m.w * T, h = m.h * T, c = m.c ?? 0xfff3b0;
      if (m.kind === 'pick') { const q = Math.min(w, h) * .3, o = 5 * k; for (const [a, b, i, j] of [[x - o, y - o, 1, 1], [x + w + o, y - o, -1, 1], [x - o, y + h + o, 1, -1], [x + w + o, y + h + o, -1, -1]]) g.moveTo(a + i * q, b).lineTo(a, b).lineTo(a, b + j * q); g.stroke({ width: 5 * k, color: 0x5a3a2a, alpha: .5 }); for (const [a, b, i, j] of [[x - o, y - o, 1, 1], [x + w + o, y - o, -1, 1], [x - o, y + h + o, 1, -1], [x + w + o, y + h + o, -1, -1]]) g.moveTo(a + i * q, b).lineTo(a, b).lineTo(a, b + j * q); g.stroke({ width: 3 * k, color: c }); }
      else if (m.kind === 'zone') g.rect(x, y, w, h).fill({ color: c, alpha: m.a ?? .16 }).stroke({ width: 3 * k, color: c, alpha: .85 }); else g.roundRect(x, y, w, h, 7).fill({ color: c, alpha: m.a ?? .26 }).stroke({ width: 2.4 * k, color: c, alpha: .95 }); }
  }
  /** Подсказка, куда ставить, мигает сама, даже если мышь стоит на месте. */
  private faint = false; private blink() { const k = this.faint ? .5 + .22 * Math.sin(this.time * 4) : .85; for (const s of this.gsprites) s.o.alpha = k; this.gtracks.tint[3] = this.faint ? k : .78; }
  private gkey = ''; private glist: Row[] | null = null; private gsprites: { o: Container; i: number }[] = [];
  ghost(q: Ghost | null) {
    const { ghosts: c, gtracks: a, gbad: b } = this; if (!q || !q.rows.length) { if (this.glist) { for (const o of c.removeChildren()) o.destroy({ children: true }); a.set([]); b.set([]); this.glist = null; this.gkey = ''; } return; }
    if (this.glist !== q.rows) { for (const o of c.removeChildren()) o.destroy({ children: true }); this.gsprites = []; this.glist = q.rows; this.gkey = ''; const many = q.rows.length > 400; q.rows.forEach((r, i) => { const o = this.dummy(r, many); if (o) { c.addChild(o); this.gsprites.push({ o, i }); } }); }
    for (const v of [c, a.view, b.view]) v.position.set(q.x * T, q.y * T); this.faint = !!q.soft; this.blink();
    const wrong = q.rows.map((_, i) => q.bad(i)), key = wrong.map(Number).join(''); if (key === this.gkey) return; this.gkey = key; for (const s of this.gsprites) s.o.tint = wrong[s.i] ? 0xff9a8a : 0xffffff;
    const tiles: Tile[] = [], from: number[] = []; q.rows.forEach((r, i) => { const [id, x, y, rot = 0] = r, o = r[4] || {}; if (id === 'belt' || id === 'fast') { tiles.push({ x, y, rot, slow: id === 'belt', kind: 'belt', of: null, part: 0 }); from.push(i); } }); const n = new Net(tiles, () => null, () => ({ mode: 0, only: 0 })), all = belts(n), good: number[] = [], bad: number[] = []; from.forEach((i, t) => (wrong[i] ? bad : good).push(...all.slice(t * 4, t * 4 + 4))); a.set(good); b.set(bad);
  }
  /** Куски листа для тени: по одному на часть. Каждая новая текстура навсегда остаётся в памяти у своего листа. */
  private chips: Record<string, Texture> = {};
  /** Полупрозрачный предмет со стрелкой, куда поедет груз. */
  private dummy(r: Row, plain: boolean): Container | null {
    const [id, x, y, rot = 0] = r, o = r[4] || {}, c = new Container(), u = new Unit([id, x, y, rot, o]); if (u.belt) return null; const chip = (n: string, px: number, py: number, turn = 0, k = 1) => { const b = this.bits[n], src = trinkets().source, s = new Sprite(this.chips[n] ??= new Texture({ source: src, frame: { x: b.u0 * src.width, y: b.v0 * src.height, width: (b.u1 - b.u0) * src.width, height: (b.v1 - b.v0) * src.height } as never })); s.anchor.set(.5); s.scale.set(b.w / s.texture.frame.width * k); s.rotation = turn; s.position.set(px, py); c.addChild(s); return s; };
    if (id === 'router' || id === 'cross') chip(id, T / 2, T / 2);
    else if (id === 'bridge') { const a = rot * Math.PI / 2; for (let i = 0; i <= u.num; i++) { const end = !i || i === u.num, px = (DX[rot] * i + .5) * T, py = (DY[rot] * i + .5) * T; if (!plain || end) chip(end ? 'ramp' : 'span', px, py - (end ? 0 : UP), a); if (!plain) chip('chev', px, py - (end ? 0 : UP), a); } }
    else { const film = drawn(this.app.art, id), s = film[0] ? still(this.app.art, film[0]) : new Sprite(machine(id).tex); if (film[0]) s.position.set(u.w * T / 2, u.h * T); else { const p = machine(id); s.position.set(-p.ax, -p.ay); } c.addChild(s); }
    c.position.set(x * T, y * T); return c;
  }

  // ------------------------------------------------------------ всё, что движется
  private crowd() {
    const { works: w, bits, crate, view: v } = this, { net } = w, now = w.now, px = this.cell, far = px < 9, small = px < 13, goods = this.goods, { plates, tops, shades, arms, held, boards, icons, map } = this; for (const s of [plates, goods, tops, shades, arms, held, boards, icons, map]) s.begin();
    const ahead = clamp(w.ahead / TICK, 0, 1), calm = this.calm, blink = .55 + .45 * Math.sin(this.time * 6);
    for (const u of this.shown) {
      const n = u.node, X = u.x * T, Y = u.y * T;
      if (n instanceof Track) {
        if (far) { if (!u.belt) map.add(bits['dot_' + u.id], X + T / 2, Y + T / 2, T / 6); continue; }
        if (!small && n.first >= 0) for (let s = n.first * 4, e = (n.first + n.count) * 4; s < e; s++) { const k = net.item[s]; if (!k) continue; let x = net.px[s], y = net.py[s]; const f = net.from[s], q = net.ride(s, now), up = net.tiles[s >> 2].kind === 'dark'; if (q < 1) { const a = f >= 0 ? net.px[f] : x - DX[-2 - f] * .55, b = f >= 0 ? net.py[f] : y - DY[-2 - f] * .55; x = a + (x - a) * q; y = b + (y - b) * q; } (up ? held : goods).add(crate.bit(k), x * T, y * T - 2 - (up ? UP : 0), 33); }
        const cx = X + T / 2, cy = Y + T / 2;
        if (u.id === 'bridge') { const [ex, ey] = u.end, a = u.rot * Math.PI / 2; for (const [x, y] of [[cx, cy], [(ex + .5) * T, (ey + .5) * T]]) tops.add(bits.ramp, x, y, 1, a); for (let i = 1; i < u.num; i++) arms.add(bits.span_shade, cx + DX[u.rot] * i * T + 5, cy + DY[u.rot] * i * T + 7, 1, a); for (let i = 1; i < u.num; i++) { const x = cx + DX[u.rot] * i * T, y = cy + DY[u.rot] * i * T - UP; arms.add(bits.span, x, y, 1.01, a); if (!small) arms.add(bits.chev, x, y, .9, a, .7); } }
        else if (u.id === 'router') { plates.add(bits.router, cx, cy); if (u.set && this.signs) { boards.add(bits.badge, cx, cy, .72); icons.add(crate.bit(IDS.get(u.set)!), cx, cy, 20); } }
        else if (u.id === 'cross') { plates.add(bits.cross, cx, cy); if (!small && n.first >= 0) for (const t of [net.tiles[n.first], net.tiles[n.first + 1]]) for (const e of [-1, 1]) plates.add(bits.chev, cx + DX[t.rot] * e * 21, cy + DY[t.rot] * e * 21, .8, t.rot * Math.PI / 2); }
        continue;
      }
      if (far) { map.add(bits['dot_' + u.id], u.cx * T, u.cy * T, u.h * T / 6 * .94, 0, 1, .5, .5, u.w * T / 6 * .94); const q = n instanceof Maker ? sign(w, u) : ''; if (q && px > 5) icons.add(crate.bit(IDS.get(q)!), u.cx * T, u.cy * T, T * 2); continue; }
      const s = this.stands.get(u); if (!s) continue; const wide = u.w * T, cx = u.cx * T; shades.add(bits.shade, cx + 5, (u.y + u.h) * T - wide * .3, wide / 72 * 1.12, 0, .95, .5, .5, wide / 72 * 1.36);
      if (u.w === 1) { const q = s.sign; if (u.id === 'out') { if (q) held.add(crate.bit(IDS.get(q)!), cx, Y + T / 2 - 11, 40); const k = q ? IDS.get(q)! : 0; for (const e of n.exits) if (e.want.of[k] & 11) arms.add(bits.arrow, cx + DX[e.dir] * 33, Y + T / 2 + DY[e.dir] * 33 - 3, .72, e.dir * Math.PI / 2, .95); } else if (q) held.add(crate.bit(IDS.get(q)!), cx, Y + T / 2 - (u.id === 'box' ? 14 : 8), u.id === 'box' ? 34 : 30, 0, u.id === 'in' ? .9 : 1); }
      else if (!small) for (const q of s.ports) arms.add(q.out ? bits.port_out : bits.port_in, (q.x + .5 - DX[q.d] * .5) * T, (q.y + .5 - DY[q.d] * .5) * T - (q.d === 3 ? 6 : 0), .86, (q.out ? q.d : q.d + 2) * Math.PI / 2);
      // значок: что делает станок, полоска работы, а если нужна помощь - оранжевый
      const m = s.mood, help = m.tone === 'help' && (this.time - s.since > (m.fix === 'recipe' || m.fix === 'item' ? .5 : 6)); if (!this.signs && !help || u.w === 1 && !help) continue;
      const by = Y + (u.w === 1 ? -14 : 2), k = calm; if (help) { boards.add(bits.alarm, cx, by - 6 * k, k, 0, .55 + .45 * blink); if (m.item) icons.add(crate.bit(IDS.get(m.item)!), cx, by - 9 * k, 25 * k, 0, .6 + .4 * blink); else boards.add(bits.help, cx, by - 9 * k, k); continue; }
      if (!u.maker) continue; boards.add(bits.badge, cx, by, k, 0, m.tone === 'off' ? .6 : 1); if (s.sign) icons.add(crate.bit(IDS.get(s.sign)!), cx, by, 27 * k, 0, m.tone === 'off' ? .5 : 1); else boards.add(bits.auto, cx, by, k); if (n instanceof Maker && n.auto && s.sign) boards.add(bits.auto, cx + 15 * k, by - 13 * k, .42 * k);
      if (n instanceof Maker && n.busy) { const L = 40 * k, d = n.done(w.ahead); boards.add(bits.dot_dark, cx, by + 25 * k, 7 * k / 6, 0, 1, .5, .5, (L + 4) / 6); boards.add(m.text === 'Работает' ? bits.dot_green : bits.dot_orange, cx - L / 2, by + 25 * k, 4 * k / 6, 0, 1, 0, .5, L * d / 6); } else if (m.tone === 'rest') boards.add(bits.sleep, cx + 20 * k, by + 14 * k, .7 * k, 0, .9);
    }
    for (const s of [plates, goods, tops, shades, arms, held, boards, icons, map]) s.end(); void v;
  }
  private flock() {
    const { works: w, bits, crate, fly, freight: load } = this, now = w.tick + clamp(w.ahead / TICK, 0, 1); fly.begin(); load.begin();
    if (this.cell > 7) for (const f of w.fleet.flights) {
      const k = clamp((now - f.t0) / Math.max(1, f.t1 - f.t0), 0, 1), e = k * k * (3 - 2 * k), x = (f.ax + (f.bx - f.ax) * e) * T, y = (f.ay + (f.by - f.ay) * e) * T, up = Math.min(1, k * 6, (1 - k) * 6), z = 34 * up + Math.sin(this.time * 5 + f.t0) * 2.5; if (x < this.view.x0 - 90 || x > this.view.x1 + 90 || y < this.view.y0 - 90 || y > this.view.y1 + 90) continue;
      fly.add(bits.shade, x + 6, y + 8, .7 + .1 * up, 0, .7 - .25 * up); const show = f.show || f.load[0]?.[0]; if (show && (f.load.length || f.kind === 'kit')) load.add(crate.bit(show), x, y - z + 15, 30); const lean = clamp((f.bx - f.ax) * .02, -.16, .16) * up; fly.add(bits.drone, x, y - z, .92, lean); for (const [a, b] of [[-18, -18], [18, -18], [-18, 18], [18, 18]]) fly.add(bits.blade, x + a * .92, y - z + b * .92, 1, this.time * 40 + a);
    }
    // свободные дроны сидят на краях порта
    for (const u of this.shown) if (u.node instanceof Port && this.cell > 12) { const n = Math.min(4, u.node.idle); for (let i = 0; i < n; i++) { const [a, b] = [[.45, .5], [2.55, .5], [.45, 2.45], [2.55, 2.45]][i]; fly.add(bits.shade, (u.x + a) * T + 3, (u.y + b) * T + 3, .55, 0, .6); fly.add(bits.drone, (u.x + a) * T, (u.y + b) * T - 5, .62); } }
    fly.end(); load.end();
  }

  private farT = 0; private matchT = 0;
  /** Вблизи на обычном экране берём крупные картинки, как и на ферме, но только для того, что в цеху. */
  private focus(dt: number) {
    const { art, w } = this.app; if (art.own === 'hi' || weak && w.quality !== 'high') return;
    if (this.cam.z * w.r.resolution > 1.1) { this.farT = 0; if (art.q !== 'hi') { art.q = 'hi'; this.matchT = 0; } } else if (art.q === 'hi' && (this.farT += dt) > 20) { art.q = 'lo'; this.matchT = 0; }
    if ((this.matchT -= dt) < 0) { this.matchT = .35; art.match(p => { let q: Container = p; for (; ; q = q.parent) { if (!q.visible) return false; if (!q.parent) return q === this.stage; } }); }
  }

  // ------------------------------------------------------------ кадр
  tick(dt: number) {
    const { app, works: w, cam: c } = this; this.time += dt; this.focus(dt); w.fresh();
    const s = app.w.year.season(), size = `${w.p.hall} ${w.p.name}`; if (this.size !== size || this.dress && !this.dress.startsWith(s)) { this.size = size; this.scene(); this.turn = -1; }
    if (this.look !== app.art.man.v) { if (this.look) { for (const v of this.stands.values()) v.destroy(); this.stands.clear(); for (const q of this.trucks) q.s.destroy(); this.trucks = []; this.scene(); this.turn = -1; } this.look = app.art.man.v; }          // художник прислал новое
    if (this.of !== w) { this.of = w; this.turn = -1; }          // пришло сохранение с другого устройства: станки уже другие
    if (this.turn !== w.turn) this.sync();
    if (this.goal) { const k = 1 - Math.exp(-dt * 6); c.x += (this.goal.x - c.x) * k; c.y += (this.goal.y - c.y) * k; c.z += (this.goal.z - c.z) * k; if (Math.hypot(this.goal.x - c.x, this.goal.y - c.y) < .5 && Math.abs(this.goal.z - c.z) < .003) this.goal = null; }
    if (this.vel.x || this.vel.y) { c.x += this.vel.x * dt; c.y += this.vel.y * dt; const k = Math.exp(-dt * 5.5); this.vel.x *= k; this.vel.y *= k; if (Math.hypot(this.vel.x, this.vel.y) < 6) this.vel.x = this.vel.y = 0; this.clamp(); }
    const hw = this.W / 2 / c.z, hh = this.H / 2 / c.z; this.view = { x0: c.x - hw, y0: c.y - hh, x1: c.x + hw, y1: c.y + hh }; this.stage.scale.set(c.z); this.stage.position.set(this.W / 2 - c.x * c.z, this.H / 2 - c.y * c.z);
    // свет: на улице по часам, в цеху вечером горят лампы
    const L = sunlight(app.g.s.opts.evening ? app.w.hour() : 12), d = this.dark = Math.max(L.eve * .6, L.night), out = blend(blend(0xffffff, 0xf3bd92, L.eve * (1 - L.night)), 0x7f86bd, L.night), body = blend(0xffffff, 0xe0c4b4, d * .85), rgb = (v: number, a = 1) => [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255, a];
    this.outside.tint = this.cover.tint = out; if (this.ground) this.ground.tint = out; this.wall.tint = body; this.bodies.tint = body; this.sky.tint = blend(blend(0xd3e7f3, 0xffc58e, L.eve), 0x35406b, L.night); for (const q of [this.plates, this.goods, this.tops, this.shades, this.arms, this.held, this.map]) q.tint.set(rgb(body)); this.tracks.tint.set(rgb(body)); const u = this.floor.u; u.uTint.set(rgb(0xffffff)); u.uLight = new Float32Array([(1 - d) * (s === 'winter' ? .7 : 1), d, this.time, 0]); this.grid += ((this.build ? 1 : 0) - this.grid) * Math.min(1, dt * 8); u.uGrid = this.grid;
    if (this.glist && this.faint) this.blink(); this.tracks.time(w.now); this.gtracks.time(w.now); this.gbad.time(w.now); this.crate.tick(dt);
    this.glows.begin(); this.look2(); let work = 0, all = 0; for (const [q, v] of this.stands) if (v.box.visible) { v.tick(dt); if (q.maker) { all++; if (v.busy) work++; } }
    if (d > .02 && this.cell > 9) for (let x = Math.floor(this.view.x0 / SEG); x <= this.view.x1 / SEG; x++) if (x >= 0 && x * SEG <= w.W * T) this.glows.add(this.bits.glow, x * SEG, -WALL + 92, 1.7, 0, d * .75); this.glows.end();
    this.hum += ((all ? .25 + .75 * Math.min(1, work / 8) * Math.min(1, work / all * 1.5) : 0) * clamp(.3 + c.z, 0, 1) - this.hum) * Math.min(1, dt); for (const q of this.spin) q.rotation += dt * (.6 + this.hum * 2);
    if (work && this.rich) for (const [x, y] of this.stacks) if (Math.random() < dt * 3) this.sparks.fly('puff', { x: x + rnd(-8, 8), y, vx: rnd(3, 10), vy: rnd(-30, -18), life: rnd(3, 5), size: rnd(34, 50), grow: 2.4, alpha: .4, wind: 44, tint: blend(0xf3eef2, 0x9a9cc0, L.night) });
    this.crowd(); this.flock(); this.traffic(dt); this.sparks.update(dt); if (this.lit > 0) this.zones.alpha = 1;
    this.rise = this.rise.filter(r => { r.t += dt; const k = r.t / 1.4; r.o.y = r.y - 46 * (1 - (1 - Math.min(1, k)) ** 2); r.o.alpha = Math.min(1, k * 8, (1 - k) * 3); r.o.scale.set(.62 * this.calm); if (k < 1) return true; r.o.destroy(); return false; });
  }
  draw() { const t = this.outside.tint; this.app.w.r.render({ container: this.stage, clear: true, clearColor: [.8 * (t >> 16 & 255) / 255, .86 * (t >> 8 & 255) / 255, .84 * (t & 255) / 255, 1] }); }
  static named(item: string) { return GOODS[item.slice(1)]?.name ?? item; }
}
/** Все видимые клетки лент для Tracks: середина, поворот, форма. */
export function belts(n: Net): number[] { const out: number[] = []; n.tiles.forEach((t, i) => { if (t.kind === 'dark' || t.kind === 'router' || t.kind === 'cross') return; const a = n.bend[i], shape = a < 0 ? 0 : ((a + 1) & 3) === t.rot ? 1 : 2; out.push((t.x + .5) * T, (t.y + .5) * T, t.rot, shape + (t.slow || t.kind !== 'belt' ? 0 : 4)); }); return out; }
export { cells }; void MACHINES; void Steam;
