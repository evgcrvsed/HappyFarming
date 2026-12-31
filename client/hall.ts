// Цех на экране: стены, двор, станки, ленты и груз. Сам ничего не решает: показывает то, что посчитал shared/works.ts.
import { Assets, BitmapText, Container, Graphics, Matrix, Sprite, Text, TextStyle, Texture, TilingSprite } from 'pixi.js';
import { GOODS, MACHINES } from '../shared/data.ts';
import { seeded } from '../shared/farm.ts';
import { BUNKER, DX, DY, holds, Line, Maker, type State, type Unit, type Works } from '../shared/works.ts';
import type { App } from './app.ts';
import { Pic, type Art } from './assets.ts';
import { clamp, weak } from './dom.ts';
import { BEAT, BELT, beltTex, BRASS, bulk, cellAt, COPPER, CREAM, CX, CY, DARK, drawn, FOOT, FRAMES, FX, type Goods, iso, Kit, lit, machine, STEEL, texture, WOOD, type Bend, type Fx } from './forge.ts';
import { sunlight } from './shaders.ts';
import { Sparks } from './sparks.ts';

/** Полоса у стен, где стоят баки и щиты: строить на ней нельзя. */
const M = 1.5, V = 172;
const hexed = (c: string) => parseInt(c.replace('#', ''), 16), rnd = (a: number, b: number) => a + Math.random() * (b - a);
const blend = (a: number, b: number, k: number) => { let v = 0; for (const s of [16, 8, 0]) v |= Math.round((a >> s & 255) + ((b >> s & 255) - (a >> s & 255)) * k) << s; return v; };
/** Стиль один на все надписи: на каждый новый PixiJS заводит свой шрифт. */
const PAY = new TextStyle({ fontFamily: 'Nunito Variable', fontSize: 30, fontWeight: '800', fill: 0xffdc6b, stroke: { color: 0x6b4310, width: 6, join: 'round' } });
export interface Mark { x: number; y: number; w: number; h: number; c?: number; a?: number }
export interface Ghost { id: string; x: number; y: number; rot: number; ok: boolean; set?: string }

const paint = (w: number, h: number, fn: (g: CanvasRenderingContext2D) => void, k = 2) => { const c = document.createElement('canvas'); c.width = w * k; c.height = h * k; const g = c.getContext('2d')!; g.scale(k, k); fn(g); return texture(c, k); };
/** Картинка из атласа для цеха. Мягкая подмена размытой заготовки живёт на ферме, а пока открыт завод, ферма стоит: здесь меняем сразу. */
const still = (art: Art, id: string) => { const p = new Pic(art, id); p.steady = true; return p; };
let art2: ReturnType<typeof extras> | null = null;
/** Мелочи, общие для всех станков. */
function extras() {
  const kit = (w: number, h: number, ax: number, ay: number, fn: (k: Kit) => void) => ({ tex: paint(w, h, g => fn(new Kit(g, ax, ay)), 2.5), ax: ax / w, ay: ay / h });
  const truck = (c: string, load: string) => kit(230, 190, 98, 78, k => {
    const wheel = (x: number) => { const [px, py] = k.p(x, 1.16, 7), { g } = k; g.save(); g.translate(px, py); g.transform(1, .5, 0, 1, 0, 0); for (const [r, q] of [[11, '#51454b'], [6.4, '#cfd5d8'], [2.6, '#8a7f80']] as [number, string][]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = q; g.fill(); } g.restore(); };
    k.box(0, .05, 8, 3.5, 1.05, 6, DARK); k.box(0, 0, 14, 2.45, 1.15, 48, load); k.panel('l', .16, 1.15, 24, 2.1, 27, lit(load, .4)); k.box(2.6, .06, 14, .92, 1.03, 36, c); k.panel('r', 3.52, 1, 28, .9, 17, '#cfe6ee'); k.panel('l', 2.74, 1.09, 29, .62, 15, '#dceef2'); k.panel('r', 3.54, 1.04, 14, .96, 6, lit(STEEL, .1)); k.cyl(3.5, .95, 20, .07, 5, 'ffe9a8'); k.cyl(3.5, .2, 20, .07, 5, 'ffe9a8'); for (const x of [.6, 1.9, 3.02]) wheel(x);
  });
  return {
    gear: paint(64, 64, g => { g.translate(32, 32); g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10, r = i & 1 ? 23 : 30; g.lineTo(Math.cos(a - .1) * r, Math.sin(a - .1) * r); g.lineTo(Math.cos(a + .1) * r, Math.sin(a + .1) * r); } g.closePath(); g.fill(); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 5; i++) { const a = i * Math.PI * .4; g.beginPath(); g.arc(Math.cos(a) * 14, Math.sin(a) * 14, 4.6, 0, 7); g.fill(); } g.globalCompositeOperation = 'source-over'; g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fillStyle = '#d9d0c4'; g.fill(); g.beginPath(); g.arc(0, 0, 3, 0, 7); g.fillStyle = '#6d5d5a'; g.fill(); }),
    glow: paint(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,255,255,.42)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }, 1),
    puff: paint(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(.4, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }, 1),
    shadow: paint(128, 64, g => { g.scale(1, .5); const r = g.createRadialGradient(64, 64, 8, 64, 64, 64); r.addColorStop(0, 'rgba(74,52,84,.5)'); r.addColorStop(.6, 'rgba(74,52,84,.3)'); r.addColorStop(1, 'rgba(74,52,84,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }, 1),
    badge: paint(34, 40, g => { g.beginPath(); g.moveTo(12, 28); g.lineTo(17, 38); g.lineTo(22, 28); g.closePath(); g.fillStyle = '#b98a58'; g.fill(); g.beginPath(); g.arc(17, 16, 15.5, 0, 7); g.fill(); g.beginPath(); g.arc(17, 16, 13.8, 0, 7); g.fillStyle = '#fffaf0'; g.fill(); }, 3),
    tank: kit(90, 160, 45, 104, k => { k.cyl(.5, .5, 0, .43, 6, DARK); k.cyl(.5, .5, 6, .38, 66, STEEL); k.hoop(.5, .5, 18, .38, BRASS); k.hoop(.5, .5, 56, .38, BRASS); k.dome(.5, .5, 72, .38, 14, STEEL); k.pipe([[.5, .5, 84], [.5, .5, 100]], 6, COPPER); k.dial('l', .42, .9, 40, 6); }),
    copper: kit(90, 160, 45, 104, k => { k.cyl(.5, .5, 0, .44, 12, 'a4604a'); k.cyl(.5, .5, 12, .4, 34, COPPER, .44); k.dome(.5, .5, 46, .44, 26, COPPER); k.pipe([[.5, .5, 72], [.5, .5, 90], [.2, .2, 98]], 7, COPPER); k.hoop(.5, .5, 28, .42, BRASS); }),
    barrels: kit(110, 120, 55, 60, k => { for (const [x, y, h] of [[.25, .35, 34], [.78, .25, 34], [.55, .8, 34]]) { k.cyl(x, y, 0, .22, h, WOOD, .25); k.hoop(x, y, 8, .23, STEEL, 2); k.hoop(x, y, 26, .25, STEEL, 2); } }),
    crates: kit(110, 130, 55, 70, k => { k.box(.05, .05, 0, .55, .55, 24, 'c99a62'); k.box(.5, .42, 0, .5, .5, 22, 'd6aa72'); k.box(.12, .14, 24, .46, .44, 20, 'dcb47e'); }),
    cabinet: kit(90, 150, 45, 92, k => { k.box(.08, .08, 0, .84, .84, 58, '8fa7a0'); k.dial('l', .32, .92, 44, 6); k.dial('l', .66, .92, 44, 6); for (let i = 0; i < 6; i++) { const [x, y] = k.p(.24 + (i % 3) * .22, .92, 30 - (i / 3 | 0) * 9); k.g.beginPath(); k.g.arc(x, y, 2.6, 0, 7); k.g.fillStyle = ['#e2726a', '#f0c04c', '#8fc46a'][i % 3]; k.g.fill(); } k.panel('r', .92, .84, 8, .68, 42, lit('8fa7a0', -.4)); }),
    chimney: kit(120, 330, 60, 250, k => { k.cyl(.5, .5, 0, .62, 190, 'c07a5c', .42); for (const z of [60, 120]) k.hoop(.5, .5, z, .62 - z * .00105, 'e9d6b8', 7); k.cyl(.5, .5, 186, .5, 12, CREAM); }),
    supply: truck('5f8fb4', 'ead9b8'), ship: truck('c8604c', 'f3e6cc'),
  };
}

/** Станок на полу. */
class Stand {
  box = new Container(); body: Sprite; shade: Sprite; private gears: Sprite[] = []; private parts: { f: Fx; o: Container | Sprite | Graphics }[] = []; private sign: Container | null = null; private icon: Sprite | null = null; private dot: Graphics | null = null; private ring: Graphics | null = null; private lamp: Sprite[] = [];
  state: State = 'idle'; private check = Math.random() * .3; private t = Math.random() * 9; private next: number[] = []; private seen = ''; private gold = 0; private pay = 0; private level = 0;
  u: Unit; h: Hall;
  /** Кадры художника: первый, когда станок стоит. Пусто - станок нарисован кодом. */
  private film: string[]; private up: number; private top: number;
  constructor(h: Hall, u: Unit) {
    this.h = h; this.u = u;
    const { art } = h.app, film = this.film = drawn(art, u.id), low = MACHINES[u.id].group === 'move', x2 = art2!; ({ up: this.up, top: this.top } = bulk(art, u.id));
    this.shade = new Sprite(x2.shadow); this.shade.anchor.set(.5); this.shade.visible = !low; h.shades.addChild(this.shade);
    if (film[0]) { const b = this.body = still(art, film[0]); b.position.set((u.w - u.h) * CX, (u.w + u.h) * CY - FOOT); } else { const p = machine(u.id); this.body = new Sprite(p.tex); this.body.anchor.set(p.ax / p.w, p.ay / p.h); }
    this.box.addChild(this.body); h.tall.addChild(this.box);
    for (const f of FX[u.id] ?? []) if (!film[0] || !['gear', 'bob', 'arm'].includes(f.k)) this.add(film[0] && (f.k === 'steam' || f.k === 'smoke') ? { ...f, at: [u.w / 2, u.h / 2, this.top - 8] } : f);          // у художника шестерни и поршни уже в кадрах
    if (!low || u.id === 'sorter') { this.sign = new Container(); const bg = new Sprite(x2.badge); bg.anchor.set(.5, 1); this.ring = new Graphics(); this.icon = new Sprite(); this.icon.anchor.set(.5); this.icon.position.set(0, -24); this.dot = new Graphics(); this.sign.addChild(bg, this.ring, this.icon, this.dot); h.signs.addChild(this.sign); }
    this.place();
  }
  private add(f: Fx) {
    const x2 = art2!, [x, y] = iso(f.at[0], f.at[1]), at: [number, number] = [x, y - f.at[2]];
    if (f.k === 'gear') { const c = new Container(), s = new Sprite(x2.gear); s.anchor.set(.5); s.scale.set((f.r ?? 10) / 30); s.tint = f.color ?? hexed(BRASS); c.addChild(s); c.setFromMatrix(f.side === 't' ? new Matrix(1, 0, 0, .5, ...at) : new Matrix(1, f.side === 'l' ? .5 : -.5, 0, 1, ...at)); this.box.addChild(c); this.gears.push(s); }
    else if (f.k === 'bob') { const g = new Graphics(), r = f.r ?? 16; g.ellipse(0, 0, r, r / 2).fill(f.color ? blend(f.color, 0x4b3550, .2) : 0x9aa5ac).ellipse(0, -5, r, r / 2).fill(f.color ?? 0xdfe6ea).rect(-3, -34, 6, 30).fill(f.color ? blend(f.color, 0xffffff, .2) : 0xb9c4ca); g.position.set(...at); this.box.addChildAt(g, 1); this.parts.push({ f, o: g }); }
    else if (f.k === 'arm') { const g = new Graphics(); g.position.set(...at); this.box.addChild(g); this.parts.push({ f, o: g }); }
    else if (f.k === 'glow') { const s = new Sprite(x2.glow); s.anchor.set(.5); s.tint = f.color ?? 0xffa040; s.scale.set((f.r ?? 60) / 64); s.blendMode = 'add'; s.alpha = 0; this.h.glows.addChild(s); this.lamp.push(s); this.parts.push({ f, o: s }); }
    else { this.parts.push({ f, o: this.box }); }
  }
  /** Станок передвинули или настроили. */
  place() {
    const { u, box } = this, [x, y] = iso(u.x, u.y), [cx, cy] = iso(u.cx, u.cy), id = u.kind.group === 'make' ? Object.keys(u.make?.gives ?? {})[0] ?? '' : u.set;
    box.position.set(x, y); box.zIndex = u.cx + u.cy; this.shade.position.set(cx + 6, cy + 3); this.shade.scale.set(u.w * CX * 2.5 / 128, u.h * CY * 2.7 / 64);
    if (u.id === 'sorter') this.sign!.visible = false;
    for (const { f, o } of this.parts) if (f.k === 'glow') { const [a, b] = iso(u.x + f.at[0], u.y + f.at[1]); o.position.set(a, b - f.at[2]); }
    this.seen = id; this.draw();
  }
  private draw() {
    const { u, icon, sign, dot } = this;
    if (!sign || !icon || !dot) return;
    const tex = this.seen ? this.h.pic(this.seen) : null;
    if (u.id === 'sorter' || u.id === 'out' || u.id === 'in') {            // выбранный товар виден прямо на станке
      sign.visible = false; icon.visible = !!tex; if (icon.parent !== this.box) this.box.addChild(icon);
      if (tex) { icon.texture = tex; const z = (u.id === 'sorter' ? 24 : 22) / Math.max(tex.frame.width, tex.frame.height); icon.scale.set(z); icon.position.set(0, CY - (u.id === 'sorter' ? 17 : u.id === 'out' ? 34 : 34)); }
      return;
    }
    sign.visible = !!tex || u.kind.group === 'make'; sign.position.set(...iso(u.cx, u.cy)); sign.y -= this.up;
    icon.visible = !!tex; if (tex) { icon.texture = tex; icon.scale.set(20 / Math.max(tex.frame.width, tex.frame.height)); }
  }
  private mood() {
    const { dot, state: s } = this; if (!dot) return;
    dot.clear(); const c = { work: 0x7cc152, slow: 0xf0b03c, need: 0xf0b03c, full: 0x7fb4dc, set: 0xe0604a, off: 0xa9a0a0, money: 0xe0604a, idle: 0xc9beb0, end: 0xe0604a }[s];
    dot.circle(10.5, -34, 5).fill(0xfffaf0).circle(10.5, -34, 3.6).fill(c); if (s === 'set') dot.rect(9.6, -36.6, 1.8, 3).rect(9.6, -32.8, 1.8, 1.5).fill(0xffffff);
  }
  /** Продали: у ворот ещё пару секунд идёт погрузка. */
  private load = 0;
  paid(gold: number) { this.gold += gold; this.load = 3; }
  tick(dt: number, seen: boolean) {
    const { u, h } = this, w = h.works, busy = u.id === 'ship' ? (this.load -= dt) > 0 : this.state === 'work' || this.state === 'slow';
    this.t += dt;
    if ((this.check -= dt) < 0) { this.check = .3; const s = w.state(u); if (s !== this.state) { this.state = s; this.mood(); if (!this.seen && u.kind.group === 'make') this.draw(); } }
    if (this.icon && this.seen) { const q = h.pic(this.seen); if (q ? q !== this.icon.texture || !this.icon.visible : this.icon.visible) this.draw(); }          // пока игрок был на ферме, видеопамять от этого атласа могли освободить
    for (const s of this.lamp) s.alpha += ((busy ? .34 + .3 * h.dark + .06 * Math.sin(this.t * 13) : 0) - s.alpha) * Math.min(1, dt * 4);
    if (this.gold && (this.pay -= dt) < 0) { const n = Math.floor(this.gold); if (n) { h.float(u.cx, u.cy, 74, `+${n}`); this.gold -= n; this.pay = 1.6; } }
    if (!seen) return;
    const k = w.ratio * (1 + u.lvl * .35), run = busy ? 1 : 0; this.level += (run - this.level) * Math.min(1, dt * 3);
    this.gears.forEach((g, i) => { g.rotation += dt * this.level * k * (i & 1 ? -2.2 : 3); });
    if (this.film.length > 1) (this.body as Pic).show(this.film[busy ? Math.floor(this.t * (BEAT[u.id] ?? 6) * Math.max(.4, k)) % this.film.length : 0]); else if (!this.film[0] && !u.kind.gives && u.kind.group === 'make') this.body.scale.y = 1 + Math.sin(this.t * 19) * .005 * this.level;
    if (this.sign?.visible) { this.sign.scale.set(h.calm); const n = u.node; if (this.ring && n instanceof Maker) { this.ring.clear(); const d = n.done(w.t); if (d > 0) this.ring.arc(0, -24, 14.6, -Math.PI / 2, -Math.PI / 2 + d * Math.PI * 2).stroke({ width: 2.6, color: 0x86bf58 }); } }
    this.parts.forEach(({ f, o }, i) => {
      if (f.k === 'bob') o.y = iso(f.at[0], f.at[1])[1] - f.at[2] - Math.abs(Math.sin(this.t * 3.4 * k)) * (f.h ?? 10) * this.level;
      else if (f.k === 'arm') this.arm(o as Graphics);
      else if (f.k !== 'glow' && busy && h.rich && (this.next[i] = (this.next[i] ?? 0) - dt) < 0) { this.next[i] = rnd(.5, 1.5) / (f.rate ?? 1); const [x, y] = iso(u.x + f.at[0], u.y + f.at[1]); h.puff(f.k, x, y - f.at[2]); }
    });
  }
  /** Рука робота: берёт сбоку и кладёт на стол. */
  private arm(g: Graphics) {
    const a = this.level * Math.sin(this.t * 2.1), b = .5 + .5 * Math.cos(this.t * 4.2), x = a * 30, y = 26 - b * 16 * this.level, ex = x * .45 - 4, ey = -24 - 6 * b;
    g.clear().moveTo(0, 0).lineTo(ex, ey).lineTo(x, y - 8).stroke({ width: 9, color: 0xb98a3c, cap: 'round', join: 'round' }).moveTo(-1, -1).lineTo(ex - 1, ey - 1).lineTo(x - 1, y - 9).stroke({ width: 6, color: 0xf0cf6e, cap: 'round', join: 'round' }).circle(0, 0, 6).circle(ex, ey, 5).fill(0x7d6a60).moveTo(x - 5, y - 6).lineTo(x - 6, y + 2).moveTo(x + 5, y - 6).lineTo(x + 6, y + 2).stroke({ width: 3, color: 0x7d6a60, cap: 'round' });
  }
  destroy() { this.box.destroy({ children: true }); this.shade.destroy(); this.sign?.destroy({ children: true }); for (const s of this.lamp) s.destroy(); }
}

interface Truck { s: Sprite; kind: 'supply' | 'ship'; x: number; stop: number; wait: number; v: number; gold: number }

export class Hall {
  app: App; goods: Goods; stage = new Container();
  private outside = new Container(); private inside = new Container(); private cover = new Container();
  private ground: TilingSprite | null = null; private far = new Container(); private yard = new Graphics(); private back = new Container(); private floor = new Graphics(); private walls = new Container(); private grid = new Graphics(); private belts = new Container(); shades = new Container(); private cargo = new Container(); tall = new Container(); private lane = new Container(); private near = new Container(); glows = new Container(); private marksG = new Graphics(); private ghosts = new Container(); signs = new Container(); private floats = new Container();
  sparks: Sparks; cam = { x: 0, y: 0, z: 1 }; private vel = { x: 0, y: 0 }; private view = { x0: 0, y0: 0, x1: 0, y1: 0 }; private goal: { x: number; y: number; z: number } | null = null;
  private stands = new Map<Unit, Stand>(); private tapes: { u: Unit; s: Sprite; bend: Bend }[] = []; private pool: Sprite[] = []; private turn = -1; private size = -1; private dress = '';
  private crane: { o: Container; rope: Graphics; box: Sprite; low: number; x: number; to: number; wait: number; down: number } | null = null;
  private spin: { o: Container; v: number }[] = []; private glass: Graphics[] = []; private hands: [Graphics, Graphics] | null = null; private bulbs: Sprite[] = []; private stacks: [number, number][] = []; private board: Text | null = null;
  private trucks: Truck[] = []; private due = { supply: 0, ship: 4 }; private orders = 0; private load = 0; private loadGold = 0;
  private t = 0; private frame = 0; private look = ''; private of: Works | null = null; dark = 0; rich = !weak; W = 1; H = 1; build = false;
  /** Какой гул стоит в цеху, 0..1. */
  hum = 0;

  constructor(app: App) {
    this.app = app; art2 ??= extras(); this.goods = app.art.goods; this.sparks = new Sparks(app.art, weak ? 60 : 200); this.sparks.own.set('puff', art2.puff); this.sparks.gust = () => .35;
    this.tall.sortableChildren = this.near.sortableChildren = true;
    this.outside.addChild(this.far, this.back, this.yard); this.inside.addChild(this.floor, this.walls, this.grid, this.belts, this.shades, this.cargo, this.tall); this.cover.addChild(this.near, this.lane);
    this.stage.addChild(this.outside, this.inside, this.cover, this.sparks.box, this.glows, this.marksG, this.ghosts, this.signs, this.floats);
  }
  get works(): Works { return this.app.g.works!; }
  /** Значки над станками вблизи не растут вместе с цехом. */
  get calm() { return 1 / clamp(this.cam.z, .75, 1.5); }
  pic(item: string): Texture | null {
    const { art } = this.app, name = 'item_' + item;
    if (item[0] === '%' && !art.has(name)) return this.goods.texture(item.slice(1));
    const r = art.rec(name); if (!r) return null; const t = art.real(name, r), s = t ? undefined : art.spare(r); return t ?? (s ? art.real(name, r, true, s) : null);          // крупная ещё едет: показываем лёгкую
  }

  // ------------------------------------------------------------ камера
  resize() { this.W = Math.max(1, innerWidth); this.H = Math.max(1, innerHeight); this.clamp(); }
  toWorld(px: number, py: number) { const c = this.cam; return { x: (px - this.W / 2) / c.z + c.x, y: (py - this.H / 2) / c.z + c.y }; }
  cell(px: number, py: number) { const p = this.toWorld(px, py); return cellAt(p.x, p.y + 4); }
  screenOf(x: number, y: number, up = 0) { const [a, b] = iso(x, y), c = this.cam; return { x: (a - c.x) * c.z + this.W / 2, y: (b - up - c.y) * c.z + this.H / 2 }; }
  private clamp() { const c = this.cam, { W, H } = this.works; c.z = clamp(c.z, .3, 3); c.x = clamp(c.x, -H * CX - 120, W * CX + 120); c.y = clamp(c.y, -V, (W + H) * CY + 120); }
  pan(dx: number, dy: number) { this.goal = null; this.cam.x -= dx / this.cam.z; this.cam.y -= dy / this.cam.z; this.clamp(); }
  fling(vx: number, vy: number) { this.vel.x = -vx / this.cam.z; this.vel.y = -vy / this.cam.z; }
  stop() { this.vel.x = this.vel.y = 0; this.goal = null; }
  zoom(k: number, px = this.W / 2, py = this.H / 2) { const a = this.toWorld(px, py); this.goal = null; this.cam.z = clamp(this.cam.z * k, .3, 3); const b = this.toWorld(px, py); this.cam.x += a.x - b.x; this.cam.y += a.y - b.y; this.clamp(); }
  /** Цех целиком. top и foot: сколько экрана сверху и снизу занято кнопками. */
  fit(now = true, top = 80, foot = 150) {
    const { W, H } = this.works, wide = (W + H + 2) * CX, tall = (W + H + 2 * M) * CY + V + 20, z = clamp(Math.min(this.W * (this.W < this.H ? 1.25 : 1) / wide, (this.H - top - foot) / tall), .42, 1.6), to = { x: (W - H) * CX / 2, y: ((W + H - 2 * M) * CY - V + 6) / 2 + (foot - top) / 2 / z, z };
    if (now) { this.cam = to; this.stop(); this.clamp(); } else this.goal = to;
  }
  glide(u: Unit) { const [x, y] = iso(u.cx, u.cy); this.goal = { x, y, z: Math.max(1.1, this.cam.z) }; }

  // ------------------------------------------------------------ стены, пол и двор
  private scene() {
    const { W, H } = this.works, { art } = this.app, x2 = art2!, s = this.app.w.year.season(), r = seeded('цех' + W), f = this.floor, poly = (g: Graphics, a: number, b: number, c: number, d: number) => g.poly([iso(a, b), iso(c, b), iso(c, d), iso(a, d)].flat());
    for (const c of [this.walls, this.near, this.back]) for (const o of c.removeChildren()) o.destroy({ children: true });
    for (const o of this.tall.children.slice()) if ((o as Container & { prop?: boolean }).prop) o.destroy();
    for (const b of this.bulbs) b.destroy(); this.bulbs = []; this.spin = []; this.glass = []; this.stacks = [];
    // пол: плиты чуть разного тона, по краю жёлтая черта
    f.clear(); const ex = W + .5, ey = H + .5, A = iso(-M, ey), B = iso(ex, ey), C = iso(ex, -M);
    f.poly([...A, ...B, B[0], B[1] + 14, A[0], A[1] + 14]).fill(0xa28d7c).poly([...B, ...C, C[0], C[1] + 14, B[0], B[1] + 14]).fill(0x8a7469); poly(f, -M, -M, ex, ey).fill(0xb9a895);
    for (let x = 0; x < W; x += 2) for (let y = 0; y < H; y += 2) poly(f, x + .03, y + .03, Math.min(W, x + 2) - .03, Math.min(H, y + 2) - .03).fill(blend(0xd9cab4, r() < .5 ? 0xe8dcc8 : 0xcbb9a2, r() * .75));
    for (let i = 0; i < W * H / 26; i++) { const x = r() * W, y = r() * H, [a, b] = iso(x, y), k = 5 + r() * 16; f.ellipse(a, b, k, k / 2).fill({ color: 0x7a6658, alpha: .05 + r() * .05 }); }
    f.poly([iso(0, 0), iso(W, 0), iso(W, H), iso(0, H)].flat()).stroke({ width: 4, color: 0xf2c552, alpha: .85 });
    this.grid.clear(); for (let x = 1; x < W; x++) this.grid.moveTo(...iso(x, 0)).lineTo(...iso(x, H)); for (let y = 1; y < H; y++) this.grid.moveTo(...iso(0, y)).lineTo(...iso(W, y)); this.grid.stroke({ width: 1, color: 0x7a5a44, alpha: .28 });
    this.wall(1, W + M + .5, r); this.wall(-1, H + M + .5, r);
    // баки, щиты и бочки вдоль стен
    const prop = (k: string, x: number, y: number, box = this.tall) => { const q = x2[k as 'tank'], id = 'works_' + k, own = art.has(id), o: Sprite & { prop?: boolean } = own ? still(art, id) : new Sprite(q.tex); if (own) { o.position.set(...iso(x + .5, y + .5)); o.y += 12; } else { o.anchor.set(q.ax, q.ay); o.position.set(...iso(x, y)); } o.zIndex = x + y + 1 + (box === this.tall ? 0 : .5); o.prop = true; box.addChild(o); };
    const kinds = ['tank', 'cabinet', 'copper', 'barrels', 'tank', 'crates', ...['sacks', 'cans', 'spools', 'tools', 'pallet'].filter(k => art.has('works_' + k))], any = () => kinds[Math.floor(r() * kinds.length)];          // мешки, бидоны и прочее бывают только нарисованные
    for (let x = 1; x < W - 1; x += 1.6 + r() * 1.7) prop(any(), x, -1.18); for (let y = 1; y < H - 1; y += 1.6 + r() * 1.7) prop(any(), -1.18, y);
    // двор: дорога с разметкой, склады ящиков, фонари и деревья
    const y0 = H + 1.5, y1 = H + 4.4, g = this.yard.clear(), snow = s === 'winter', road = snow ? 0xb9b3bd : 0xa3999a, stone = snow ? 0xe2dce2 : 0xd3c5b2;
    poly(g, -M - 3, -M - 3, W + 3.4, y1 + 1.6).fill(stone); for (let i = 0; i < 90; i++) { const x = -M - 3 + r() * (W + 8), y = -M - 3 + r() * (H + 9); poly(g, x, y, x + .7, y + .5).fill({ color: r() < .5 ? 0xffffff : 0x8a7466, alpha: .1 }); }
    poly(g, -34, y0, W + 38, y1).fill(road); poly(g, -34, y0 - .14, W + 38, y0).fill(blend(road, 0xffffff, .4)); poly(g, -34, y1, W + 38, y1 + .14).fill(blend(road, 0xffffff, .4)); for (let x = -32; x < W + 36; x += 2) poly(g, x, (y0 + y1) / 2 - .05, x + 1, (y0 + y1) / 2 + .05).fill({ color: 0xfff3d0, alpha: .8 });
    for (const [x, c] of [[3, 0x7fa6c6], [W - 5, 0xd97a5e]] as [number, number][]) { poly(g, x - 1.7, H + .5, x + 1.9, y0).fill(c); for (let i = 0; i < 6; i++) poly(g, x - 1.7 + i * .6, H + 1.22, x - 1.4 + i * .6, y0).fill(0xf2c552); }
    prop('crates', 5.4, H + .55, this.near); prop('crates', W - 2.6, H + .5, this.near); prop('barrels', 1 - 1.4, H + .6, this.near); prop('crates', W + .8, H - 2, this.near); prop('barrels', W + .9, 2, this.near);
    const plant = (name: string, x: number, y: number, k = 1) => { const { w } = this.app, n = w.year.pick(art, name), id = art.has(n) ? n : art.has(name + '_y6') ? `${name}_y${[0, 6, 10, 14][['spring', 'summer', 'autumn', 'winter'].indexOf(s)] || 2}` : name; if (!art.has(id)) return; const p = still(art, id); p.kx = p.ky = k; p.dir = r() < .5 ? -1 : 1; p.fit(); p.position.set(...iso(x, y)); p.zIndex = x + y; (x + y > 0 && (x > W || y > H) ? this.near : this.back).addChild(p); };
    for (let i = 0; i < 26; i++) { const k = r(), side = i % 4; const [x, y] = side === 0 ? [-6 - r() * 9, -4 + k * (H + 6)] : side === 1 ? [k * (W + 6) - 2, -6 - r() * 9] : side === 2 ? [W + 5 + r() * 8, -4 + k * (H + 4)] : [-8 + k * (W + 22), y1 + 2.4 + r() * 6]; plant(['env_pine', 'env_birch', 'env_bush1', 'env_bush2', 'env_pine', 'env_rock'][Math.floor(r() * 6)], x, y, .95 + r() * .35); }
    for (const x of [-2.6, W * .5, W + 3]) { plant('decor_lamp', x, y0 - .5, 1.25); const b = new Sprite(x2.glow), [a, c] = iso(x, y0 - .5); b.anchor.set(.5); b.position.set(a, c - 92); b.scale.set(1.5); b.tint = 0xffc878; b.blendMode = 'add'; this.glows.addChild(b); this.bulbs.push(b); }
    // заводские трубы над крышей
    for (const [x, y] of [[W * .32, -4.4], [W * .32 + 2.4, -4.6], [-4.4, H * .45]]) { const own = art.has('works_chimney'), o = own ? still(art, 'works_chimney') : new Sprite(x2.chimney.tex); if (!own) o.anchor.set(x2.chimney.ax, x2.chimney.ay); o.position.set(...iso(x, y)); o.y += own ? -46 : -34; if (o instanceof Pic) { o.kx = o.ky = 1.15; o.fit(); } this.back.addChild(o); this.stacks.push([o.x, o.y - (own ? art.rec('works_chimney')!.s[1] * 1.15 - 4 : 196 - CY)]); }
    // кран-балка: катается под потолком и носит ящик
    this.crane?.o.destroy({ children: true }); { const o = new Container(), rope = new Graphics(), own = art.has('works_crates'), box = own ? still(art, 'works_crates') : new Sprite(x2.crates.tex), rail = new Graphics(), a = iso(-.4, -.35), b = iso(W + .3, -.35); rail.moveTo(a[0], a[1] - V + 8).lineTo(b[0], b[1] - V + 8).stroke({ width: 7, color: 0x8a5a48 }).moveTo(a[0], a[1] - V + 6).lineTo(b[0], b[1] - V + 6).stroke({ width: 2, color: 0xe9b48c }); (rail as Graphics & { prop?: boolean }).prop = true; rail.zIndex = -.5; this.tall.addChild(rail); if (box instanceof Pic) { box.kx = box.ky = .8; box.fit(); } else { box.anchor.set(x2.crates.ax, x2.crates.ay); box.scale.set(.8); } o.addChild(rope, box); o.zIndex = 0; this.tall.addChild(o); this.crane = { o, rope, box, low: own ? 24 : 0, x: W * .3, to: W * .75, wait: 2, down: 0 }; }
    this.scenery(s);
  }
  private lift(dt: number) {
    const c = this.crane, { W } = this.works; if (!c) return;
    const go = Math.min(1, this.hum * 2.2), far = c.to - c.x; if (Math.abs(far) > .05) { c.x += Math.sign(far) * Math.min(Math.abs(far), dt * 1.7 * go); c.down += (0 - c.down) * Math.min(1, dt * 2); } else { c.wait -= dt * go; c.down += ((c.wait > 1 ? 1 : 0) - c.down) * Math.min(1, dt * 1.6); if (c.wait < 0) { c.wait = rnd(3, 6); c.to = rnd(1.5, W - 1.5); } }
    const [x, y] = iso(c.x, -.35), len = 34 + c.down * 62, sway = Math.sin(this.t * 1.7) * Math.min(2.4, Math.abs(far)) * go; c.o.position.set(x, y - V + 8); c.o.zIndex = c.x - .3; c.box.position.set(sway, len + 2 + c.low); c.rope.clear().roundRect(-15, -5, 30, 13, 4).fill(0xe6b43c).roundRect(-15, 3, 30, 5, 2).fill(0xb0801f).circle(-8, 9, 3.4).circle(8, 9, 3.4).fill(0x6d5d5a).moveTo(0, 8).lineTo(sway, len - 34).stroke({ width: 2, color: 0x6d5d5a }).moveTo(sway, len - 34).lineTo(sway - 14, len - 12).moveTo(sway, len - 34).lineTo(sway + 14, len - 12).stroke({ width: 1.5, color: 0x6d5d5a });
  }
  /** Стена: кирпич, внизу зелёная панель, окна, трубы, вентиляторы. side 1 - вдоль правого края, -1 - вдоль левого. */
  private wall(side: 1 | -1, cells: number, r: () => number) {
    const x2 = art2!, L = cells * CX, c = new Container(), g = new Graphics(), dim = side < 0; c.setFromMatrix(new Matrix(side, .5, 0, 1, ...iso(-M, -M))); if (dim) c.tint = 0xe2d3dc;
    g.rect(0, -V, L, V).fill(0xcf9170);
    for (let j = 0; j < 12; j++) for (let x = (j & 1) * -11; x < L; x += 22) { const a = Math.max(0, x + 1); g.rect(a, -V + 2 + j * 9.4, Math.min(L, x + 21) - a, 7.6).fill({ color: r() < .5 ? 0xe2ab88 : 0xb87558, alpha: .25 + r() * .45 }); }
    g.rect(0, -60, L, 60).fill(0x93ad92).rect(0, -66, L, 7).fill(0xf3e4c6).rect(0, -8, L, 8).fill(0x6f8570); for (let x = 32; x < L; x += 32) g.rect(x, -58, 1.6, 50).fill({ color: 0x5f7560, alpha: .35 });
    g.rect(0, -V - 9, L, 13).fill(0xf3e4c6).rect(0, -V + 4, L, 3).fill({ color: 0x5a3a34, alpha: .25 });
    const bay = 5 * CX, n = Math.max(2, Math.floor((L - 40) / bay)), gap = (L - n * bay) / 2;
    for (let i = 0; i < n; i++) {
      const x = gap + i * bay + 34, w = bay - 68, h = 74, y = -148;
      if (i % 4 === 2 && n > 2) {                                          // вентилятор
        const X = x + w / 2, Y = -112, fan = new Graphics(); g.circle(X, Y, 37).fill(0x7d6a60).circle(X, Y, 32).fill(0x4e4448); for (let k = 0; k < 5; k++) { const a = k * Math.PI * .4, b = a + .75; fan.poly([0, 0, Math.cos(a) * 29, Math.sin(a) * 29, Math.cos((a + b) / 2) * 31, Math.sin((a + b) / 2) * 31, Math.cos(b) * 26, Math.sin(b) * 26]).fill(0xc9d0d3); } fan.circle(0, 0, 7).fill(hexed(BRASS)); fan.position.set(X, Y); this.spin.push({ o: fan, v: 3.2 + i * .4 }); c.addChild(fan); continue;
      }
      const pane = new Graphics(); pane.roundRect(x, y, w, h, 16).fill(0xffffff); this.glass.push(pane); c.addChild(pane);
      const fr = new Graphics(); fr.roundRect(x, y, w, h, 16).stroke({ width: 7, color: 0xf6ead2 }); for (let k = 1; k < 4; k++) fr.rect(x + w * k / 4 - 1.6, y, 3.2, h).fill(0xf6ead2); for (let k = 1; k < 3; k++) fr.rect(x, y + h * k / 3 - 1.6, w, 3.2).fill(0xf6ead2); fr.poly([x + 6, y + h - 8, x + w * .4, y + 6, x + w * .55, y + 6, x + w * .18, y + h - 6]).fill({ color: 0xffffff, alpha: .22 }); fr.rect(x - 7, y + h + 1, w + 14, 6).fill(0xe3cfa8); c.addChild(fr);
    }
    c.addChildAt(g, 0); const pipes = new Graphics(), tube = (y: number, w: number, col: string) => { pipes.rect(0, y, L, w).fill(hexed(lit(col, -.25))).rect(0, y, L, w * .62).fill(hexed(col)).rect(0, y + w * .16, L, w * .18).fill(hexed(lit(col, .55))); };
    tube(-V + 9, 9, COPPER); tube(-V + 22, 6, STEEL);
    for (let i = 0; i <= n; i++) {                                          // столбы, спуски труб, вентили и лампы
      const x = clamp(gap + i * bay, 12, L - 12); pipes.rect(x - 8, -V + 4, 16, V - 12).fill(0xb87a5e).rect(x - 8, -V + 4, 5, V - 12).fill({ color: 0xffe2c2, alpha: .3 }).rect(x - 11, -14, 22, 8).fill(0x8c6a58);
      const dy = i % 2 ? COPPER : STEEL; pipes.rect(x + 10, -V + 13, 7, V - 66).fill(hexed(dy)).rect(x + 11.4, -V + 13, 1.8, V - 66).fill(hexed(lit(dy, .55))); if (i % 2) pipes.circle(x + 13.5, -104, 8).stroke({ width: 2.6, color: 0xc04a40 }).moveTo(x + 5.5, -104).lineTo(x + 21.5, -104).moveTo(x + 13.5, -112).lineTo(x + 13.5, -96).stroke({ width: 1.8, color: 0xc04a40 }); else pipes.circle(x + 13.5, -104, 8).fill(hexed(BRASS)).circle(x + 13.5, -104, 6).fill(0xfffaf0).moveTo(x + 13.5, -104).lineTo(x + 17, -108).stroke({ width: 1.4, color: 0xb04a40 });
      pipes.poly([x - 9, -84, x + 9, -84, x + 4, -94, x - 4, -94]).fill(0x5f7560).ellipse(x, -84, 9, 3).fill(0xffe9b0);
      const b = new Sprite(x2.glow), [ax, ay] = iso(-M, -M); b.anchor.set(.5); b.position.set(ax + side * x, ay + x * .5 - 80); b.scale.set(1.35); b.tint = 0xffc676; b.blendMode = 'add'; this.glows.addChild(b); this.bulbs.push(b);
    }
    c.addChild(pipes);
    if (side > 0) {                                                         // вывеска и часы
      const plate = new Graphics(), name = this.app.g.works!.p.name || 'Любимый завод'; this.board = new Text({ text: name, style: { fontFamily: 'Nunito Variable', fontSize: 25, fontWeight: '900', fill: 0x7a4a2a }, resolution: 3 }); const wide = Math.min(L - 120, this.board.width + 44); this.board.scale.set(Math.min(1, (wide - 30) / this.board.width));
      plate.roundRect(-wide / 2, -20, wide, 40, 12).fill(0xb98a58).roundRect(-wide / 2 + 3, -17, wide - 6, 34, 10).fill(0xfff3d8); for (const x of [-wide / 2 + 9, wide / 2 - 9]) plate.circle(x, 0, 2.6).fill(hexed(BRASS)); this.board.anchor.set(.5); const sign = new Container(); sign.addChild(plate, this.board); sign.position.set(L / 2, -V - 20); c.addChild(sign);
      const X = 30, Y = -122, face = new Graphics().circle(X, Y, 19).fill(hexed(BRASS)).circle(X, Y, 15.5).fill(0xfffaf0); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; face.circle(X + Math.cos(a) * 12.5, Y + Math.sin(a) * 12.5, i % 3 ? .9 : 1.7).fill(0x7a4a2a); } c.addChild(face);
      const hand = (len: number, w: number) => { const h = new Graphics().roundRect(-w / 2, -len, w, len + 2, w / 2).fill(0x6b4522); h.position.set(X, Y); c.addChild(h); return h; }; this.hands = [hand(8, 2.4), hand(12, 1.7)];
    }
    this.walls.addChild(c);
  }
  /** Луг и холмы те же, что на ферме. */
  private async scenery(s: string) {
    const { art } = this.app, im = art.man.images, g = im['grass_' + s] ?? im.grass, h = im['horizon_' + s] ?? im.horizon, key = s + g?.[0];
    this.dress = key;
    const [gt, ht] = await Promise.all([g, h].map(q => q ? Assets.load<Texture>({ src: '/art/' + q[0], data: { scaleMode: 'linear', autoGenerateMipmaps: true, ...(q === g ? { addressMode: 'repeat' } : {}) } }).catch(() => null) : null));
    if (this.dress !== key) return;
    this.ground?.destroy(); this.ground = null; for (const o of this.far.removeChildren()) o.destroy();
    if (gt) { this.ground = new TilingSprite({ texture: gt, width: 6400, height: 4200 }); this.ground.tileScale.set(.62, .4); this.ground.position.set(-3200, -520); this.outside.addChildAt(this.ground, 0); }
    if (ht) for (let i = -2; i <= 2; i++) { const o = new Sprite(ht), k = 1500 / ht.width; o.scale.set(k); o.position.set(i * 1500 - 750, -1290); this.far.addChild(o); }
  }
  rename() { this.size = -1; }

  // ------------------------------------------------------------ станки и ленты
  private sync() {
    const { works: w } = this, live = new Set(w.units); this.turn = w.turn;
    for (const [u, s] of this.stands) if (!live.has(u)) { s.destroy(); this.stands.delete(u); }
    for (const u of w.units) if (!u.belt) { const s = this.stands.get(u); if (s) s.place(); else this.stands.set(u, new Stand(this, u)); }
    for (const t of this.tapes) t.s.destroy();
    this.tapes = w.units.filter(u => u.belt).sort((a, b) => a.x + a.y - b.x - b.y).map(u => {
      const from = (d: number) => { const q = w.at(u.x + DX[d], u.y + DY[d]); return !!q && (q.belt || q.id === 'bridge' ? q.rot === ((d + 2) & 3) : ['router', 'gate', 'sorter', 'cross', 'out'].includes(q.id)); };
      const back = from((u.rot + 2) & 3), l = from((u.rot + 3) & 3), r = from((u.rot + 1) & 3), bend: Bend = back || l === r ? 'i' : l ? 'l' : 'r', s = new Sprite(beltTex(u.id === 'fast', u.rot, bend, 0));
      s.anchor.set(BELT.ax / 68, BELT.ay / 46); s.position.set(...iso(u.x, u.y)); this.belts.addChild(s); return { u, s, bend };
    });
  }
  /** Точка на ленте: клетка, откуда въехал, куда едет и доля пути. */
  private spot(l: Line, i: number, t: number): [number, number, number] {
    const p = l.at(i, t), u0 = l.cells[0];
    if (u0.id === 'bridge') { const k = p + REST_IN, up = l.len > 1 ? 30 : 28; return [u0.cx + DX[u0.rot] * k, u0.cy + DY[u0.rot] * k, up]; }
    const k = Math.max(0, Math.min(l.cells.length - 1, Math.floor(p))), c = l.cells[k], u = p - k, a = k ? l.cells[k - 1].rot : l.dirs[i], b = c.rot, up = BELT.up + 5;
    if (u < 0 || a === b || a === ((b + 2) & 3)) { const q = u < 0 ? a : b; return [c.cx + DX[q] * (u - .5), c.cy + DY[q] * (u - .5), up]; }
    const w = u * Math.PI / 2, s = Math.sin(w) * .5, q = Math.cos(w) * .5; return [c.cx - DX[a] * .5 + DX[b] * .5 - DX[b] * q + DX[a] * s, c.cy - DY[a] * .5 + DY[b] * .5 - DY[b] * q + DY[a] * s, up];
  }
  private freight() {
    const { works: w, view: v } = this, list: [Texture, number, number, number][] = [], put = (item: string, x: number, y: number, up: number, s = 21) => { const [a, b] = iso(x, y); if (a < v.x0 || a > v.x1 || b < v.y0 || b > v.y1 + 30) return; const tex = this.pic(item); if (tex) list.push([tex, a, b - up, s]); };
    for (const l of w.lines) for (let i = 0; i < l.items.length; i++) put(l.items[i], ...this.spot(l, i, w.t));
    for (const u of w.units) if (u.kind.group === 'move' && !u.belt && u.id !== 'bridge') { const q = holds(u); if (q) put(q, u.cx, u.cy, 16, 19); }
    list.sort((a, b) => a[2] - b[2]);
    list.forEach(([tex, x, y, s], i) => { let o = this.pool[i]; if (!o) { o = new Sprite(); o.anchor.set(.5, .62); this.pool.push(o); this.cargo.addChild(o); } if (o.texture !== tex) o.texture = tex; o.scale.set(s / Math.max(tex.frame.width, tex.frame.height)); o.position.set(x, y); o.visible = true; });
    for (let i = list.length; i < this.pool.length; i++) this.pool[i].visible = false;
  }

  // ------------------------------------------------------------ грузовики
  /** Заказали сырьё или что-то продали: за этим приедет машина. */
  ordered() { this.orders++; }
  sold(u: Unit, gold: number) { this.stands.get(u)?.paid(gold); this.load++; this.loadGold += gold; }
  private traffic(dt: number) {
    const { W, H } = this.works, { art } = this.app, x2 = art2!, call = (kind: 'supply' | 'ship') => { const id = 'works_truck_' + kind, own = art.has(id), s = own ? still(art, id) : new Sprite(x2[kind].tex); if (!own) s.anchor.set(x2[kind].ax, x2[kind].ay); this.lane.addChild(s); this.trucks.push({ s, kind, x: -22, stop: kind === 'supply' ? 1.4 : W - 6.6, wait: kind === 'supply' ? 2.6 : 3.2, v: 0, gold: 0 }); };
    this.due.supply -= dt; this.due.ship -= dt;
    if (this.orders && this.due.supply < 0 && !this.trucks.some(q => q.x < 4 && q.kind === 'supply')) { this.orders = 0; this.due.supply = 11; call('supply'); }
    if (this.load > 5 && this.due.ship < 0 && !this.trucks.some(q => q.kind === 'ship')) { this.due.ship = 16; call('ship'); }
    for (const q of this.trucks) {
      const ahead = this.trucks.reduce((m, o) => o !== q && o.x > q.x ? Math.min(m, o.x - q.x) : m, 99), left = q.stop - q.x, want = ahead < 5 ? 0 : q.wait > 0 && left > 0 ? Math.min(7, .5 + left * 1.6) : q.wait > 0 ? 0 : 8;
      q.v += clamp(want - q.v, -dt * 14, dt * 6); if (q.wait > 0 && left < .05) { q.v = 0; if (q.wait === (q.kind === 'supply' ? 2.6 : 3.2)) this.app.snd.play('place', this.loud(q.x, H) * .7); q.wait -= dt; if (q.wait <= 0) { if (q.kind === 'ship') { this.load = 0; this.loadGold = 0; } this.app.snd.play('tractor', this.loud(q.x, H) * .4); } }
      q.x += q.v * dt; const [a, b] = iso(q.x, H + 2.35), own = q.s instanceof Pic; q.s.position.set(a + (own ? 38 : 0), b + (own ? 72 : 0) - Math.abs(Math.sin(q.x * 3)) * Math.min(1, q.v) * 1.1); q.s.visible = a > this.view.x0 - 160 && a < this.view.x1 + 160;
      if (q.v > 1 && this.rich && Math.random() < dt * 5) this.puff('smoke', a - 30, b - 6);
    }
    this.trucks = this.trucks.filter(q => { if (q.x < W + 26) return true; q.s.destroy(); return false; });
  }

  // ------------------------------------------------------------ пар, искры, надписи
  puff(k: string, x: number, y: number) {
    const s = this.sparks;
    if (x < this.view.x0 - 40 || x > this.view.x1 + 40 || y < this.view.y0 - 40 || y > this.view.y1 + 80) return;
    if (k === 'steam') s.fly('puff', { x: x + rnd(-4, 4), y, vx: rnd(-3, 5), vy: rnd(-34, -22), life: rnd(1.3, 2.2), size: rnd(12, 20), grow: 1.7, alpha: .5, wind: 14 });
    else if (k === 'smoke') s.fly('puff', { x: x + rnd(-2, 2), y, vx: rnd(-2, 4), vy: rnd(-30, -20), life: rnd(2.2, 3.4), size: rnd(12, 19), grow: 2.2, alpha: .34, wind: 26, tint: 0xd9d3dc });
    else if (k === 'cold') s.fly('puff', { x: x + rnd(-14, 14), y, vx: rnd(-6, 2), vy: rnd(2, 8), life: 1.6, size: rnd(12, 18), grow: .9, alpha: .34, tint: 0xe4f3ff });
    else s.fly('fx_spark', { x: x + rnd(-6, 6), y, vx: rnd(-34, 14), vy: rnd(-46, -10), g: 120, life: rnd(.5, .9), size: rnd(4, 7), add: true, tint: 0xffb45c });
  }
  float(x: number, y: number, up: number, text: string) {
    const [a, b] = iso(x, y); if (this.floats.children.length > 24 || a < this.view.x0 || a > this.view.x1 || b < this.view.y0) return;
    const o = new BitmapText({ text, style: PAY }); o.anchor.set(.5); o.position.set(a, b - up); o.alpha = 0; this.floats.addChild(o); this.rise.push({ o, t: 0, y: b - up });
  }
  private rise: { o: BitmapText; t: number; y: number }[] = [];
  /** Построили или снесли. */
  poof(x: number, y: number) { const [a, b] = iso(x, y); for (let i = 0; i < 6; i++) { const q = i / 6 * 6.28; this.sparks.fly('puff', { x: a + Math.cos(q) * 14, y: b + Math.sin(q) * 7, vx: Math.cos(q) * 46, vy: Math.sin(q) * 22 - 8, drag: 3, life: .6, size: 20, grow: .6, alpha: .6 }); } }
  private loud(x: number, y: number) { const [a, b] = iso(x, y), c = this.cam, d = Math.hypot((a - c.x) * c.z / this.W, (b - c.y) * c.z / this.H); return clamp(1.15 - d, 0, 1) * clamp(.5 + c.z * .4, 0, 1); }

  // ------------------------------------------------------------ подсветка
  marks(list: Mark[]) { const g = this.marksG.clear(); for (const m of list) g.poly([iso(m.x, m.y), iso(m.x + m.w, m.y), iso(m.x + m.w, m.y + m.h), iso(m.x, m.y + m.h)].flat()).fill({ color: m.c ?? 0xfff3b0, alpha: m.a ?? .26 }).stroke({ width: 2.4, color: m.c ?? 0xfff3b0, alpha: .95, join: 'round' }); }
  private ghostKey = '';
  ghost(list: Ghost[]) {
    const key = JSON.stringify(list); if (key === this.ghostKey) return; this.ghostKey = key;
    for (const o of this.ghosts.removeChildren()) o.destroy({ children: true });
    for (const q of list.slice().sort((a, b) => a.x + a.y - b.x - b.y)) {
      const c = new Container(), belt = q.id === 'belt' || q.id === 'fast', m = MACHINES[q.id], own = drawn(this.app.art, q.id)[0], p = belt || own ? null : machine(q.id), s = own ? still(this.app.art, own) : new Sprite(belt ? beltTex(q.id === 'fast', q.rot, 'i', 0) : p!.tex); if (own) s.position.set((m.size[0] - m.size[1]) * CX, (m.size[0] + m.size[1]) * CY - FOOT); else s.anchor.set(p ? p.ax / p.w : BELT.ax / 68, p ? p.ay / p.h : BELT.ay / 46); s.alpha = .82; s.tint = q.ok ? 0xffffff : 0xffa89a; c.addChild(s); c.position.set(...iso(q.x, q.y));
      if (belt || q.id === 'out' || q.id === 'bridge') { const g = new Graphics(), d = q.rot, [a, b] = iso(.5 + DX[d] * .95, .5 + DY[d] * .95), [e, f] = iso(.5 + DX[d] * .5, .5 + DY[d] * .5), nx = (b - f) * .5, ny = -(a - e) * .5; g.poly([a, b - 9, e + nx, f + ny - 9, e - nx, f - ny - 9]).fill({ color: q.ok ? 0xfff7d6 : 0xffb9a8, alpha: .95 }).stroke({ width: 1.6, color: 0x8a5a33 }); c.addChild(g); }
      const tex = q.set ? this.pic(q.set) : null; if (tex) { const o = new Sprite(tex); o.anchor.set(.5); o.scale.set(24 / Math.max(tex.frame.width, tex.frame.height)); o.position.set(...iso(m.size[0] / 2, m.size[1] / 2)); o.y -= 30; c.addChild(o); }
      this.ghosts.addChild(c);
    }
  }
  /** Станок под точкой экрана: сначала смотрим, не задели ли высокий рисунок. */
  pick(px: number, py: number): Unit | undefined {
    const { x, y } = this.toWorld(px, py), w = this.works; let best: Unit | undefined, deep = -1; const c = this.cell(px, py), on = w.at(c.x, c.y);
    for (const [u, s] of this.stands) if ((u.w > 1 || u.kind.group === 'store') && u.cx + u.cy > deep) { const p = bulk(this.app.art, u.id), dx = x - s.box.x, dy = y - s.box.y; if (Math.abs(dx) < p.wide / 2 && dy > (u.w + u.h) * CY / 2 - p.top && dy < (u.w + u.h) * CY * .75 - Math.abs(dx) * .3) { best = u; deep = u.cx + u.cy; } }
    return on && on.cx + on.cy > deep ? on : best ?? on;
  }

  private farT = 0; private matchT = 0;
  /** Вблизи на обычном экране берём крупные картинки, как и на ферме, но только для того, что в цеху. */
  private focus(dt: number) {
    const { art, w } = this.app; if (art.own === 'hi' || weak && w.quality !== 'high') return;
    if (this.cam.z * w.r.resolution > 1.25) { this.farT = 0; if (art.q !== 'hi') { art.q = 'hi'; this.matchT = 0; } } else if (art.q === 'hi' && (this.farT += dt) > 20) { art.q = 'lo'; this.matchT = 0; }
    if ((this.matchT -= dt) < 0) { this.matchT = .35; art.match(p => { let q: Container = p; for (; ; q = q.parent) { if (!q.visible) return false; if (!q.parent) return q === this.stage; } }); }
  }

  // ------------------------------------------------------------ кадр
  tick(dt: number) {
    const { app, works: w, cam: c } = this; this.t += dt; this.focus(dt);
    const s = app.w.year.season(); if (this.size !== w.p.hall || this.dress && !this.dress.startsWith(s)) { this.size = w.p.hall; this.scene(); this.turn = -1; }
    if (this.look !== app.art.man.v) { if (this.look) { for (const v of this.stands.values()) v.destroy(); this.stands.clear(); for (const q of this.trucks) q.s.destroy(); this.trucks = []; this.scene(); this.turn = -1; } this.look = app.art.man.v; }          // художник прислал новое
    if (this.of !== w) { this.of = w; this.turn = -1; }          // пришло сохранение с другого устройства: станки уже другие
    if (this.turn !== w.turn) this.sync();
    if (this.goal) { const k = 1 - Math.exp(-dt * 6); c.x += (this.goal.x - c.x) * k; c.y += (this.goal.y - c.y) * k; c.z += (this.goal.z - c.z) * k; if (Math.hypot(this.goal.x - c.x, this.goal.y - c.y) < .5) this.goal = null; }
    if (this.vel.x || this.vel.y) { c.x += this.vel.x * dt; c.y += this.vel.y * dt; const k = Math.exp(-dt * 5.5); this.vel.x *= k; this.vel.y *= k; if (Math.hypot(this.vel.x, this.vel.y) < 6) this.vel.x = this.vel.y = 0; this.clamp(); }
    const hw = this.W / 2 / c.z, hh = this.H / 2 / c.z; this.view = { x0: c.x - hw, y0: c.y - hh, x1: c.x + hw, y1: c.y + hh };
    this.stage.scale.set(c.z); this.stage.position.set(this.W / 2 - c.x * c.z, this.H / 2 - c.y * c.z); this.far.x = c.x * .82; this.far.y = c.y * .12;
    // свет: на улице по часам, в цеху вечером горят лампы
    const L = sunlight(app.g.s.opts.evening ? app.w.hour() : 12), d = this.dark = Math.max(L.eve * .7, L.night); this.outside.tint = this.cover.tint = blend(blend(0xffffff, 0xf3bd92, L.eve * (1 - L.night)), 0x7f86bd, L.night); this.inside.tint = blend(0xffffff, 0xe6c7a6, d * .8); if (this.ground) this.ground.tint = this.outside.tint;
    const sky = blend(blend(0xd3e7f3, 0xffc58e, L.eve), 0x35406b, L.night); for (const g of this.glass) g.tint = sky; for (const b of this.bulbs) b.alpha = d * (.5 + .03 * Math.sin(this.t * 7 + b.x));
    const busy = this.hum; for (const q of this.spin) q.o.rotation += dt * q.v * (.35 + busy);
    if (this.hands) { const h = app.day(), m = h.getMinutes() + h.getSeconds() / 60; this.hands[1].rotation = m / 30 * Math.PI; this.hands[0].rotation = (h.getHours() % 12 + m / 60) / 6 * Math.PI; }
    const f = Math.floor(this.t * 4 * FRAMES) % FRAMES, q = Math.floor(this.t * 8 * FRAMES) % FRAMES; if (f !== this.frame) { this.frame = f; for (const t of this.tapes) { const n = t.u.node as Line, still = n.held && w.t - n.held > .2; if (!still) t.s.texture = beltTex(t.u.id === 'fast', t.u.rot, t.bend, t.u.id === 'fast' ? q : f); } }
    let work = 0, all = 0;
    for (const [u, v] of this.stands) { const [x, y] = iso(u.cx, u.cy), on = x > this.view.x0 - 90 && x < this.view.x1 + 90 && y > this.view.y0 - 60 && y < this.view.y1 + 150; v.box.visible = on; v.tick(dt, on); if (u.kind.group === 'make') { all++; if (v.state === 'work' || v.state === 'slow') work++; } }
    this.hum += ((all ? .25 + .75 * Math.min(1, work / 8) * Math.min(1, work / all * 1.5) : 0) - this.hum) * Math.min(1, dt);
    if (work && this.rich) for (const [x, y] of this.stacks) if (Math.random() < dt * 3.2) this.sparks.fly('puff', { x: x + rnd(-5, 5), y, vx: rnd(2, 8), vy: rnd(-24, -15), life: rnd(3, 5), size: rnd(24, 36), grow: 2.4, alpha: .42, wind: 40, tint: blend(0xf3eef2, 0x9a9cc0, L.night) });
    this.lift(dt); this.freight(); this.traffic(dt); this.sparks.update(dt); this.grid.visible = this.build;
    this.rise = this.rise.filter(r => { r.t += dt; const k = r.t / 1.4; r.o.y = r.y - 34 * (1 - (1 - Math.min(1, k)) ** 2); r.o.alpha = Math.min(1, k * 8, (1 - k) * 3); r.o.scale.set(.5 * this.calm); if (k < 1) return true; r.o.destroy(); return false; });
  }
  draw() { const k = this.app.w.year.season(), sky = { winter: [.88, .9, .97], summer: [.8, .92, .97], autumn: [.95, .88, .78], spring: [.84, .93, .96] }[k], t = this.outside.tint; this.app.w.r.render({ container: this.stage, clear: true, clearColor: [sky[0] * (t >> 16 & 255) / 255, sky[1] * (t >> 8 & 255) / 255, sky[2] * (t & 255) / 255, 1] }); }
  /** Крупный план изделия: конфетти там, где его сделали. */
  hail(u: Unit) { const [x, y] = iso(u.cx, u.cy); this.sparks.party(x, y - 70, 24); this.sparks.twinkle(x, y - 60, 6, 40); }
  static readonly full = BUNKER;
  static named(item: string) { return GOODS[item.slice(1)]?.name ?? item; }
}
/** Груз въезжает на мостик с его середины. */
const REST_IN = .25;
void WOOD;
