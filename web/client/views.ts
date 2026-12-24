// Как выглядит и шевелится каждый предмет, зверь и человек. Правил игры здесь нет: только картинки поверх Obj и Walker.
import { Container, Sprite, Texture } from 'pixi.js';
import { D } from '../shared/data.ts';
import type { Obj } from '../shared/farm.ts';
import { seeded } from '../shared/farm.ts';
import type { Look } from '../shared/game.ts';
import { cost } from '../shared/path.ts';
import { Pic } from './assets.ts';
import type { Rig, Sim, Walker } from './sim.ts';
import { TOP, Water, type Wind } from './shaders.ts';
import type { World } from './world.ts';
import { Leaves, lookOf } from './year.ts';

export const iso = (x: number, y: number): [number, number] => [(x - y) * 24, (x + y) * 12];
export const cellAt = (wx: number, wy: number) => ({ x: Math.floor(wx / 48 + wy / 24), y: Math.floor(wy / 24 - wx / 48) });
export const rgb = (c: number[]) => (c[0] << 16) | (c[1] << 8) | c[2];
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** Постоянная «случайность» предмета: от места, а не от кадра. */
export const hash = (x: number, y: number, k = 0) => { let h = Math.imul(x * 374761 + y * 668265 + k * 974634 + 1013, 1274126177); h ^= h >>> 15; h = Math.imul(h, 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

/** Пружинка: предмет слегка сжимается и растягивается, когда его трогают. */
export class Spring {
  x = 0; v = 0;
  kick(v: number) { this.v += v; }
  tick(dt: number) { if (!this.x && !this.v) return false; this.v += (-this.x * 240 - this.v * 12) * dt; this.x += this.v * dt; if (Math.abs(this.x) < .001 && Math.abs(this.v) < .02) this.x = this.v = 0; return true; }
}
/** Тень на земле. Днём это пятно под предметом, а вечером она вытягивается от низкого солнца вправо и вниз. */
export class Shade extends Sprite {
  low = 0; private w0 = 1; private h0 = 1;
  constructor(tex: Texture) { super(tex); this.anchor.set(.5); }
  size(w: number, h: number) { this.w0 = w; this.h0 = h; this.cast(); }
  cast() { const k = this.low, far = 1.6 * Math.max(.45, Math.min(1, 70 / this.w0)); this.anchor.x = .5 - .27 * k; this.rotation = .42 * k; this.scale.set(this.w0 / 128 * (1 + far * k), this.h0 / 64 * (1 - .1 * k)); }
}
/** Шаг роста 1..16 или засохшее растение. */
export const cropPic = (o: Obj) => o.withered ? `crop_${o.id}_dry` : `crop_${o.id}_g${o.ready ? 16 : 1 + Math.floor(Math.max(0, Math.min(.999, o.age / o.hours)) * 15)}`;

/** Имя картинки предмета для магазина, склада и подарков. */
export function thingPic(art: { has(n: string): boolean }, kind: string, id: string, back = false): string {
  if (id === 'path') return 'path_00';
  const b = id === 'bee' ? 'hive_b' : kind === 'animal' ? `animal_${id}_walk_b3` : kind === 'build' ? `${id}_b` : `decor_${id}_b`;
  return back && kind !== 'tree' && art.has(b) ? b : `pic_${kind}_${id}`;
}

/** Светящееся место: окно или огонь. Уменьшает непрозрачность кадра, по ней шейдер света узнаёт, что ночь гасить его не должна. */
export class Ember extends Sprite {
  private of: Pic;
  constructor(w: World, of: Pic) { super(Texture.EMPTY); this.of = of; this.blendMode = 'erase'; w.things.addChild(this); }
  /** k - насколько ярко светится, 0..1. */
  burn(w: World, k: number) {
    const p = this.of;
    this.visible = k > .02 && w.light.on && p.visible && p.isReal && !!p.rec;
    if (!this.visible) return;
    if (this.texture !== p.texture) this.texture = p.texture;
    this.anchor.copyFrom(p.anchor); this.scale.copyFrom(p.scale); this.skew.copyFrom(p.skew); this.position.copyFrom(p.position);
    this.zIndex = p.zIndex + .001; this.alpha = k * .5;
  }
}

/** Та же картинка, но на ветру: вместо спрайта рисуется сетка с тем же рисунком, и ветер двигает её узлы. */
export class Breeze {
  private pic: Pic; private leaves: Leaves; private of: Texture | null = null;
  constructor(pic: Pic, rows = 4) { this.pic = pic; this.leaves = new Leaves(rows); }
  hide(off: boolean) { this.leaves.culled = off; }
  /** still - в этом кадре листву не двигать: на слабых устройствах она обновляется через кадр. */
  tick(wind: Wind, x: number, y: number, phase: number, amp: number, still = false) {
    const { pic: p, leaves: l } = this;
    if (!p.isReal || !p.rec || !p.parent) { l.visible = false; p.renderable = true; return; }
    if (this.of !== p.texture) { this.of = p.texture; l.wear(lookOf(p.texture, p.rec), 0); if (l.parent !== p.parent) p.parent.addChild(l); still = false; }
    p.renderable = false; l.visible = p.visible; l.alpha = p.alpha; l.zIndex = p.zIndex; l.position.copyFrom(p.position);
    if (!still) l.bend(wind, x, y, phase, amp, p.dir, p.kx, p.ky);
  }
  destroy() { this.leaves.destroy(); }
}

interface Part { destroy(): void; hide?(off: boolean): void }
const away = (m: Part, off: boolean) => { if (m.hide) m.hide(off); else if (m instanceof Container) m.culled = off; };

export abstract class View {
  o: Obj; w: World;
  spring = new Spring();
  phase: number;
  bx = 0; by = 0;                    // точка опоры в мире
  protected made: Part[] = [];
  private off = false;
  constructor(w: World, o: Obj) { this.w = w; this.o = o; this.phase = hash(o.x, o.y); }
  protected keep<T extends Part>(x: T): T { this.made.push(x); if (this.off) away(x, true); return x; }
  /** Предмет за краем экрана остаётся на месте, но не рисуется. */
  cull(off: boolean) { if (off !== this.off) { this.off = off; for (const m of this.made) away(m, off); } }
  protected drop(x: Part | null | undefined) { if (x) { const i = this.made.indexOf(x); if (i >= 0) this.made.splice(i, 1); x.destroy(); } }
  get depth() { return this.o.cx + this.o.cy; }
  sync(_how: 'add' | 'change'): void {}
  tick(_dt: number, _t: number): void {}
  /** Верх картинки: над ним висят пузыри и полоски. */
  top() { return 60; }
  hit(_x: number, _y: number) { return false; }
  destroy() { for (const m of this.made) m.destroy(); this.made = []; }
}

// ------------------------------------------------------------ грядка
export class PlotView extends View {
  private soil: Pic; private wet: Pic | null = null; private used: Pic | null = null; plant: Pic | null = null; private breeze: Breeze | null = null; private shade: Shade;
  private wetA = 0; private usedA = 0; private pest: PestView | null = null; private look = ''; private twinkle = rnd(1, 9); private land = ''; private look2 = rnd(0, 1);
  constructor(w: World, o: Obj) {
    super(w, o);
    this.soil = this.keep(new Pic(w.art)); w.soil.addChild(this.soil);
    this.shade = this.keep(w.shadow(74, 26, .3));
    [this.bx, this.by] = iso(o.cx, o.cy);
    this.put();
  }
  /** Земля своего времени года: зимой припорошена снегом. */
  private earth(kind: string) { const { o, w } = this, v = `${kind}_${(o.x >> 1) & 1}${(o.y >> 1) & 1}`; return w.year.pick(w.art, v, (this.phase - .5) * .8); }
  private put() {
    const { o } = this, [tx, ty] = iso(o.x, o.y);
    [this.bx, this.by] = iso(o.cx, o.cy);
    this.land = this.earth('soil_dry'); this.soil.show(this.land); this.soil.position.set(tx, ty);
    for (const p of [this.wet, this.used]) if (p) { p.show(this.earth(p === this.wet ? 'soil_wet' : 'soil_used')); p.position.set(tx, ty); }
    this.shade.position.set(this.bx, this.by + 9);
    if (this.plant) { this.plant.position.set(this.bx, this.by + 11); this.plant.zIndex = this.depth; }
  }
  override sync(how: 'add' | 'change') {
    const { o, w } = this, was = this.look;
    this.put();
    this.look = o.state === 'crop' ? cropPic(o) : '';
    if (this.look) {
      if (!this.plant) { this.plant = this.keep(new Pic(w.art)); this.breeze = this.keep(new Breeze(this.plant, 4)); w.things.addChild(this.plant); this.put(); }
      else if (was && was !== this.look) w.ghostOf(this.plant);                 // новый шаг роста проступает сквозь старый
      this.plant.show(this.look);
      this.plant.dir = hash(o.x, o.y, 5) < .5 ? -1 : 1;
      if (!was && how === 'change') this.spring.kick(5); else if (was !== this.look && how === 'change') this.spring.kick(o.ready ? 3 : 1);
    } else if (this.plant) { this.drop(this.breeze); this.breeze = null; this.drop(this.plant); this.plant = null; }
    if (how === 'add') { this.wetA = o.wet > 0 && o.growing ? 1 : 0; this.usedA = o.state === 'used' || o.withered ? 1 : 0; this.tint(); }
    if (!!o.pest !== !!this.pest) { if (o.pest) this.pest = new PestView(w, this, o.pest as 'crow' | 'toad', how === 'change'); else { this.pest!.leave(); this.pest = null; } }
  }
  private tint() {
    const { w } = this, [tx, ty] = iso(this.o.x, this.o.y);
    const one = (p: Pic | null, a: number, name: string) => {
      if (a > .01 && !p) { p = this.keep(new Pic(w.art, this.earth(name))); w.soilTop.addChild(p); p.position.set(tx, ty); } else if (a <= .01 && p) { this.drop(p); return null; }
      if (p) p.base = p.alpha = a;
      return p;
    };
    this.wet = one(this.wet, this.wetA, 'soil_wet'); this.used = one(this.used, this.usedA, 'soil_used');
  }
  override tick(dt: number, t: number) {
    const { o, w } = this, wet = o.wet > 0 && o.growing ? 1 : 0, used = o.state === 'used' || o.withered ? 1 : 0;
    if (wet !== this.wetA || used !== this.usedA) { const s = dt * 2.4; this.wetA += Math.max(-s, Math.min(s, wet - this.wetA)); this.usedA += Math.max(-s, Math.min(s, used - this.usedA)); this.tint(); }
    if (o.state === 'crop' && cropPic(o) !== this.look) this.sync('change');
    if ((this.look2 -= dt) < 0) { this.look2 = 1; if (this.earth('soil_dry') !== this.land) { w.ghostOf(this.soil); this.put(); } }
    this.shade.alpha = this.plant ? .3 * (o.ready || o.withered ? 1 : Math.min(1, .15 + o.age / o.hours)) : 0;
    const p = this.plant;
    if (p && w.seen(this.bx, this.by)) {
      this.spring.tick(dt);
      const big = .96 + hash(o.x, o.y, 3) * .09, h = p.rec ? p.rec.s[1] : 40;
      p.kx = big * (1 - this.spring.x * .6); p.ky = big * (1 + this.spring.x); p.fit();
      this.breeze!.tick(w.wind, this.bx, this.by, this.phase, (o.withered ? .4 : .62) * Math.min(1, .25 + h / 60), w.rest(o.x + o.y >> 1));
      if (o.ready && (this.twinkle -= dt) < 0) { this.twinkle = rnd(5, 14); w.sparks.twinkle(this.bx, this.by - h * .5, 1, 18); }
    }
    this.pest?.tick(dt, t);
  }
  override top() { return this.plant?.rec ? this.plant.rec.s[1] : 18; }
  override destroy() { this.pest?.destroy(); super.destroy(); }
}

/** Ворона или жаба на грядке. */
export class PestView {
  private p: Pic; private w: World; private at: View; private kind: 'crow' | 'toad'; private t = rnd(0, 3); private pose = 'sit'; private next = 1; private fly = 0; private dir = 1; private shade: Shade;
  constructor(w: World, at: View, kind: 'crow' | 'toad', arriving: boolean) {
    this.w = w; this.at = at; this.kind = kind;
    this.p = new Pic(w.art); w.things.addChild(this.p);
    this.shade = w.shadow(26, 10, .3);
    this.fly = arriving ? 1 : 0; this.dir = Math.random() < .5 ? 1 : -1;
    this.tick(0, 0);
  }
  tick(dt: number, _t: number) {
    const { p, at, w } = this, x0 = at.bx + 8 * this.dir, y0 = at.by + 16;
    this.t += dt;
    p.zIndex = at.depth + .6; p.dir = this.dir;
    if (this.fly > 0) {                                                       // прилетает или прискакивает
      this.fly = Math.max(0, this.fly - dt / (this.kind === 'crow' ? 1.3 : .8));
      const k = this.fly, e = k * k;
      if (this.kind === 'crow') { p.show(w.art.frame('crow_fly_f', this.t * 3.6)); p.position.set(x0 + e * 260 * this.dir, y0 - e * 240 - Math.sin(k * 9) * 6 * k); }
      else { p.show(w.art.frame('toad_jump_f', k * 3)); p.position.set(x0 + k * 60 * this.dir, y0 - Math.abs(Math.sin(k * 9.4)) * 20); }
      this.shade.position.set(p.x, y0); this.shade.alpha = .3 * (1 - k);
      return;
    }
    if ((this.next -= dt) < 0) {
      const roll = Math.random();
      this.pose = this.kind === 'crow' ? (roll < .55 ? 'peck' : 'sit') : roll < .4 ? 'croak' : roll < .6 ? 'jump' : 'sit';
      this.next = this.pose === 'jump' ? .45 : this.pose === 'sit' ? rnd(.8, 2.4) : rnd(.5, 1.2);
      if (Math.random() < .3) this.dir *= -1;
      if (Math.random() < .25 && w.seen(at.bx, at.by)) w.noise(this.kind, at.bx, at.by, .5);
    }
    p.show(w.art.frame(`${this.kind}_${this.pose}_f`, this.pose === 'jump' ? 1 - this.next / .45 : this.t * (this.pose === 'sit' ? .5 : 1.7)));
    const hop = this.pose === 'jump' ? Math.sin((1 - this.next / .45) * 3.14) * 12 : 0;
    p.position.set(x0, y0 - hop); p.ky = 1 + Math.sin(this.t * 5) * .015; p.fit();
    this.shade.position.set(x0, y0); this.shade.alpha = .3;
  }
  /** Прогнали: улетает или упрыгивает. */
  leave() {
    const { p, w, kind } = this, dir = -this.dir; let t = 0;
    this.shade.destroy(); p.dir = -dir;
    for (let i = 0; i < 3; i++) w.sparks.fly('fx_feather', { x: p.x, y: p.y - 16, vx: rnd(-40, 40), vy: rnd(-60, -20), g: 60, drag: 1.5, life: 1.4, size: 9, vr: rnd(-4, 4), tint: kind === 'crow' ? 0x9a94a8 : 0xffffff, alpha: kind === 'crow' ? 1 : 0 });
    w.play(dt => {
      t += dt;
      if (kind === 'crow') { p.show(w.art.frame('crow_fly_b', t * 4)); p.x += dir * 190 * dt * (1 + t); p.y -= 170 * dt * (1 + t * .6); p.zIndex = 9e3; p.alpha = p.base = Math.max(0, Math.min(1, 2.2 - t)); }
      else { const k = t % .42 / .42; p.show(w.art.frame('toad_jump_b', k)); p.x += dir * 90 * dt; p.y += (-46 * dt) + (k < .5 ? -70 : 70) * dt * .9; p.alpha = p.base = Math.max(0, Math.min(1, 2 - t)); }
      if (t < 2.2) return true;
      p.destroy(); return false;
    });
  }
  destroy() { this.p.destroy(); this.shade.destroy(); }
}

// ------------------------------------------------------------ украшение или здание: одна картинка на месте
export class ThingView extends View {
  main: Pic; shade: Shade; private dy = 6; private sway = 0; private breeze: Breeze | null = null; private check = rnd(0, 1); private water: Water | null = null; private waterOf: Texture | null = null; private hum = rnd(0, 3);
  private wings: Pic | null = null; private rot = 0; private parts: Pic[] = []; private glow: Sprite | null = null; private ember: Ember | null = null; private last = '';
  constructor(w: World, o: Obj) {
    super(w, o);
    this.main = this.keep(new Pic(w.art)); w.things.addChild(this.main);
    this.shade = this.keep(w.shadow(40, 18, .34));
    const id = o.id;
    this.sway = ({ balloons: 1.5, bush: .5, flowers: .55, cart: .16 } as Record<string, number>)[id] ?? 0;
    if (this.sway) this.breeze = this.keep(new Breeze(this.main, 5));
    if (id === 'mill') { this.wings = this.keep(new Pic(w.art, 'mill_wings')); w.things.addChild(this.wings); }
    if (id === 'pinwheel') { this.wings = this.keep(new Pic(w.art, 'decor_pinwheel_wings')); w.things.addChild(this.wings); }
    if (id === 'campfire' || id === 'lamp') { this.glow = this.keep(w.glow(id === 'lamp' ? 130 : 110, 0xffc46a)); }
  }
  get back() { const r = this.o.rot; return r === 1 || r === 2; }
  get mirrored() { const r = this.o.rot; return r >= 2; }
  /** Где у улья вход: отсюда пчёлы вылетают и сюда возвращаются. */
  get door(): [number, number] { return [this.mirrored ? 7 : -7, this.back ? -8 : 1]; }
  /** Есть ли у предмета отдельный рисунок сзади. */
  private pic(): string {
    const { o, w } = this, id = o.id === 'bee' ? `hive_${this.back ? 'b' : 'f'}` : o.kind === 'build' ? `${o.id}_${this.back ? 'b' : 'f'}` : w.art.has(`decor_${o.id}_f`) ? `decor_${o.id}_${this.back ? 'b' : 'f'}` : 'decor_' + o.id;
    if (o.id === 'fence') return this.season('fence_post');
    const name = this.season(id);
    return o.kind === 'build' && o.state && !o.ready && name === id && w.art.has(id + '!work') ? id + '!work' : name;
  }
  private season(name: string) { const { w } = this; return w.year.pick(w.art, name, (this.phase - .5) * .8); }
  override sync(how: 'add' | 'change') {
    const { o, w, main: m } = this, half = (o.w + o.h) * 6;
    this.dy = o.kind === 'build' ? half * .8 : o.id === 'pond' ? half * .92 : o.id === 'fence' ? 0 : half * .6;
    [this.bx, this.by] = iso(o.cx, o.cy); this.by += this.dy;
    const name = this.pic();
    if (this.last && this.last !== name && how === 'change') w.ghostOf(m, 1.2);
    m.show(name); this.last = name;
    m.dir = (w.art.has(`decor_${o.id}_b`) || o.kind === 'build' || o.id === 'bee' ? this.mirrored : o.rot % 2 === 1) ? -1 : 1;
    m.position.set(this.bx, this.by); m.zIndex = this.depth; m.fit();
    const flat = o.id === 'pond' || o.id === 'fence';
    this.shade.visible = !flat; this.shade.position.set(this.bx + 3, this.by - (o.kind === 'build' ? half * .55 : 2));
    const sw = o.kind === 'build' ? 176 : Math.min(half * 4.2, (m.rec?.s[0] ?? 40) * .95), sh = sw * (o.kind === 'build' ? .52 : .42);
    this.shade.size(sw, sh);
    if (how === 'change') this.spring.kick(1.6);
    if (o.id === 'fence') this.fence();
    if (this.wings) {
      const mill = o.id === 'mill', r = m.rec;
      this.wings.zIndex = m.zIndex + .01;
      if (r) this.wings.position.set(this.bx, this.by - r.s[1] * (mill ? .75 : 1) + (mill ? 0 : (this.wings.rec?.s[1] ?? 34) * .4));
      this.wings.visible = !(mill && this.back);
    }
    if (this.glow) { this.glow.position.set(this.bx, this.by - (o.id === 'lamp' ? (m.rec?.s[1] ?? 88) * .84 : 12)); }
  }
  /** Забор сам соединяется с соседними секциями. */
  fence() {
    const { o, w } = this, near = (dx: number, dy: number) => { const q = w.g.farm.at(o.x + dx, o.y + dy); return !!q && q.kind === 'decor' && q.id === 'fence'; };
    const want: [string, number][] = [];
    if (near(1, 0)) want.push(['fence_r', 1]);
    if (near(-1, 0)) want.push(['fence_l', 1]);
    if (near(0, 1)) want.push(['fence_r', -1]);
    if (near(0, -1)) want.push(['fence_l', -1]);
    if (!want.length) want.push(...(o.rot % 2 ? [['fence_r', -1], ['fence_l', -1]] : [['fence_r', 1], ['fence_l', 1]]) as [string, number][]);
    while (this.parts.length > want.length) this.drop(this.parts.pop());
    want.forEach(([n, d], i) => {
      let p = this.parts[i];
      if (!p) { p = this.keep(new Pic(w.art)); this.parts.push(p); w.things.addChild(p); }
      p.show(this.season(n)); p.dir = d; p.fit(); p.position.set(this.bx, this.by); p.zIndex = this.depth + (n === 'fence_r' ? .004 : -.004);
    });
  }
  private shake = 0;
  /** Пугало заметило ворону: подпрыгивает и машет рукавами. */
  startle() { this.shake = 1; this.spring.kick(5); }
  override tick(dt: number, t: number) {
    const { o, w, main: m } = this;
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 1.1); m.skew.x = Math.sin(t * 30) * .17 * this.shake; }
    if ((this.check -= dt) < 0) { this.check = .8; if (this.pic() !== this.last) this.sync('change'); }
    if (!w.seen(this.bx, this.by - 50, 130)) return;
    if (this.spring.tick(dt) || m.kx !== 1) { m.kx = 1 - this.spring.x * .6; m.ky = 1 + this.spring.x; m.fit(); }
    this.breeze?.tick(w.wind, this.bx, this.by, this.phase, this.sway);
    this.hum -= dt;
    const busy = o.kind === 'build' && !!o.state && !o.ready, h = m.rec?.s[1] ?? 60;
    if (this.wings) {
      const mill = o.id === 'mill';
      this.rot += dt * (mill ? busy ? 2.6 : .55 : .8 + w.wind.gust(this.bx, this.by) * 7);
      this.wings.rotation = this.rot; this.wings.skew.y = 0;
      if (busy && this.hum < 0) { this.hum = 4.2; w.noise('mill', this.bx, this.by, .5); }
    } else if (busy && this.hum < 0) {
      this.hum = o.id === 'kitchen' ? .55 : .4;
      if (o.id === 'kitchen') w.sparks.smoke(this.bx + rnd(18, 34), this.by - h * .97); else { w.sparks.fly('fx_drop', { x: this.bx + rnd(-20, 20), y: this.by - h * .5, vy: -30, g: 90, life: .7, size: 6, tint: 0xffb95e }); this.spring.kick(.25); }
      if (Math.random() < .08) w.noise(o.id === 'kitchen' ? 'cook' : 'juice', this.bx, this.by, .45);
    }
    if (o.id === 'campfire') {
      if (this.hum < 0) { this.hum = .09; if (Math.random() < .2) w.sparks.fly('fx_spark', { x: this.bx + rnd(-6, 6), y: this.by - 14, vx: rnd(-10, 10), vy: rnd(-60, -30), life: 1, size: 5, add: true, wind: 20 }); if (Math.random() < .12) w.sparks.smoke(this.bx, this.by - 30); }
      if (!this.parts[0]) { const f = this.keep(new Pic(w.art)); this.parts.push(f); w.things.addChild(f); this.ember = this.keep(new Ember(w, f)); }
      const f = this.parts[0]; f.show(w.art.frame('flame_', t * .95 + this.phase)); f.position.set(this.bx, this.by - 9); f.zIndex = m.zIndex + .01; f.ky = 1 + Math.sin(t * 13) * .04; f.kx = 1; f.skew.x = -w.wind.lean(this.bx, this.by, 0) * .16; f.fit(); this.ember?.burn(w, .9 * w.light.eve);
    }
    if (this.glow) this.glow.alpha = (o.id === 'campfire' ? .3 + .25 * w.light.eve : .62 * w.light.eve) * (.9 + .1 * Math.sin(t * (o.id === 'campfire' ? 11 : 2) + this.phase * 9));
    if (o.id === 'pond' || o.id === 'fountain') this.pool(dt, t);
  }
  private pool(dt: number, t: number) {
    const { w, main: m, o } = this, r = m.rec;
    if (!r) return;
    if (m.isReal && this.waterOf !== m.texture) {                              // настоящая картинка загрузилась: вместо неё рисуем её же, но с живой водой
      this.drop(this.water);
      this.water = this.keep(new Water(w.wind, m.texture, -r.o[0], -r.o[1], r.s[0], r.s[1])); this.waterOf = m.texture;
      this.water.position.set(this.bx, this.by); this.water.zIndex = m.zIndex; w.things.addChild(this.water); m.renderable = false;
    }
    if (this.water) { this.water.flow(t + this.phase * 50, m.alpha); this.water.position.set(this.bx, this.by); this.water.zIndex = m.zIndex; this.water.scale.set(m.dir * m.kx, m.ky); }
    if (o.id === 'fountain') { if (this.hum < 0) { this.hum = .045; const a = rnd(0, 6.28); w.sparks.fly('fx_drop', { x: this.bx + rnd(-2, 2), y: this.by - r.s[1] * .97, vx: Math.cos(a) * 26, vy: -62 + Math.sin(a) * 9, g: 210, life: .95, size: rnd(4, 6.5), alpha: .85, ground: this.by - r.s[1] * .28 + Math.sin(a) * 6 }); } }
    else if (this.hum < 0) { this.hum = rnd(1.2, 3.4); w.sparks.fly(Math.random() < .5 ? 'fx_ripple1' : 'fx_ripple2', { x: this.bx + rnd(-16, 16), y: this.by - r.s[1] * .45 + rnd(-5, 5), life: 1.5, size: 8, grow: 1.9, alpha: .55 }); }
  }
  override top() { return this.main.rec ? this.main.rec.o[1] : 60; }
  override hit(x: number, y: number) { return this.w.art.solid(this.main, x - this.bx, y - this.by); }
}

/** Дорожка лежит на земле. */
export class PathView extends View {
  private p: Pic;
  constructor(w: World, o: Obj) { super(w, o); this.p = this.keep(new Pic(w.art)); w.soil.addChild(this.p); }
  override sync() { const { o } = this; this.p.show(`path_${o.x & 1}${o.y & 1}`); this.p.position.set(...iso(o.x, o.y)); [this.bx, this.by] = iso(o.cx, o.cy); }
  override top() { return 4; }
}

// ------------------------------------------------------------ животное
export class BeastView extends View {
  p: Pic; private shade: Shade; private mood = 'idle'; private walked = 0; private t = rnd(0, 9); private next = rnd(1, 5); private ox = 0; private oy = 0; private gx = 0; private gy = 0; private back = false; private dir = 1; private hop = 0;
  constructor(w: World, o: Obj) {
    super(w, o);
    this.p = this.keep(new Pic(w.art)); w.things.addChild(this.p);
    this.shade = this.keep(w.shadow(40, 16, .34));
    this.back = Math.random() < .25; this.dir = Math.random() < .5 ? -1 : 1;
  }
  override sync(how: 'add' | 'change') { if (how === 'change') this.spring.kick(1.4); this.place(); }
  private place() {
    const { o } = this;
    [this.bx, this.by] = iso(o.cx + this.ox, o.cy + this.oy); this.by += 6;
    this.p.position.set(this.bx, this.by - this.hop); this.p.zIndex = this.depth + this.ox + this.oy;
    const wd = (this.p.rec?.s[0] ?? 40);
    this.shade.position.set(this.bx + 2, this.by - 2); this.shade.size(wd * .92, wd * .4);
  }
  happy() { this.mood = 'happy'; this.next = 1.7; this.t = 0; this.back = false; }
  override tick(dt: number) {
    const { o, w, p } = this;
    this.t += dt; this.next -= dt;
    if (this.mood === 'step') {
      const dx = this.gx - this.ox, dy = this.gy - this.oy, d = Math.hypot(dx, dy), s = Math.min(d, dt * .75);
      if (d < .02) { this.mood = 'idle'; this.next = rnd(1.5, 5); } else { this.ox += dx / d * s; this.oy += dy / d * s; this.walked += s; }
    } else if (this.next < 0) {
      const r = Math.random(), was = this.mood;
      if (was === 'happy' || was === 'sleep' || r < .34) { this.mood = 'idle'; this.next = rnd(2, 6); if (r < .2) this.dir *= -1; if (Math.random() < .5 && w.seen(this.bx, this.by - 20)) w.voice(o.id, this.bx, this.by); }
      else if (r < .62) { this.mood = 'eat'; this.next = rnd(2, 5); }
      else if (r < .74 && !o.ready) { this.mood = 'sleep'; this.next = rnd(8, 18); }
      else {
        const lim = Math.max(.12, Math.min(o.w, o.h) / 2 - .32);
        this.gx = rnd(-lim, lim) * (o.w > o.h ? 1.6 : 1); this.gy = rnd(-lim, lim) * (o.h > o.w ? 1.6 : 1);
        const sx = (this.gx - this.ox) - (this.gy - this.oy), sy = (this.gx - this.ox) + (this.gy - this.oy);
        this.mood = 'step'; this.back = sy < -Math.abs(sx) * .25; this.dir = sx > 0 ? -1 : 1;
      }
    }
    if (!w.seen(this.bx, this.by - 20, 70)) return;
    // шаг тем длиннее, чем крупнее зверь: ноги не скользят
    const side = this.back ? 'b' : 'f', id = `animal_${o.id}`, tall = p.rec?.s[1] ?? 40;
    p.show(this.mood === 'step' ? w.art.frame(`${id}_walk_${side}`, this.walked * 26.8 / (tall * .3)) : this.back && this.mood === 'idle' ? `${id}_walk_b3` : w.art.frame(`${id}_${this.mood}_f`, this.t * ({ idle: .34, eat: 1.1, happy: 2.2, sleep: .3 }[this.mood] ?? .4) + this.phase));
    this.hop = this.mood === 'happy' ? Math.abs(Math.sin(this.t * 7)) * 7 : 0;
    this.spring.tick(dt);
    const breath = Math.sin(this.t * (this.mood === 'sleep' ? 1.5 : 2.4) + this.phase * 6) * .007;
    p.dir = this.dir; p.kx = 1 - this.spring.x * .6; p.ky = 1 + breath + this.spring.x; p.fit();
    if (this.mood === 'sleep' && Math.random() < dt * .7) w.sparks.fly('fx_zzz', { x: this.bx + 10 * -this.dir, y: this.by - (p.rec?.s[1] ?? 30), vx: 6, vy: -14, life: 1.8, size: 13, grow: .4 });
    this.place();
  }
  override top() { return this.p.rec ? this.p.rec.o[1] : 40; }
  override hit(x: number, y: number) { return this.w.art.solid(this.p, x - this.bx, y - this.by, 5); }
}

// ------------------------------------------------------------ люди
export class Person {
  box = new Container();
  private shade: Shade; private body: Pic; private wear: Pic[] = []; private w: World; k: Walker; private t = 0; private spray = 0;
  look: Look | null; who: string;
  constructor(w: World, k: Walker, who: string, look: Look | null) {
    this.w = w; this.k = k; this.who = who; this.look = look;
    this.shade = w.shadow(32, 14, .36);
    this.body = new Pic(w.art); this.box.addChild(this.body);
    if (look) for (let i = 0; i < 3; i++) { const p = new Pic(w.art); this.wear.push(p); this.box.addChild(p); }
    w.things.addChild(this.box);
  }
  /** Кадр движения. Зимой берём тёплую одежду, если она нарисована. */
  get name() {
    const { k, w } = this, move = `${this.look ? this.look.girl ? 'girl' : 'farmer' : this.who}_${k.pose}_${k.back ? 'b' : 'f'}`, warm = w.year.season() === 'winter' && w.art.count(move, '!winter') ? '!winter' : '';
    return w.art.frame(move, k.phase, warm);
  }
  show(on: boolean) { this.box.visible = this.shade.visible = on; }
  tick(dt: number) {
    const { k, w, body, look } = this, name = this.name, [x, y] = iso(k.x, k.y);
    this.t += dt;
    if (!this.box.visible) return;
    const walk = k.pose === 'walk', bob = walk ? Math.abs(Math.sin(k.gait * 6.283)) * .4 : 0;
    this.box.position.set(x, y + 4 - bob); this.box.zIndex = k.x + k.y + .3;
    this.shade.position.set(x + 2, y + 3);
    const breath = walk ? 0 : Math.sin(this.t * 2.3) * .006, all = [body, ...this.wear];
    body.show(name);
    if (look) (['pants', 'shirt', 'hair'] as const).forEach((q, i) => { const p = this.wear[i], n = `${name}~${q}`, on = w.art.has(n) && body.isReal; p.visible = on; if (on) { p.show(n); p.tint = rgb(look[q]); p.alpha = p.isReal ? 1 : 0; } });
    for (const p of all) { p.dir = k.dir; p.ky = 1 + breath; p.fit(); }
    // струя из лейки
    if (k.pose === 'water' && k.t / k.dur > .28 && k.t / k.dur < .95 && (this.spray -= dt) < 0) {
      this.spray = .035;
      const s = k.dir > 0 ? -1 : 1, up = k.back ? -1 : 1;
      w.sparks.fly('fx_drop', { x: x + s * rnd(18, 24), y: y - 26, vx: s * rnd(24, 60), vy: rnd(-24, 4), g: 330, life: .5, size: rnd(4, 6.5), alpha: .9, ground: y + 8 * up + rnd(-4, 6) });
    }
  }
  /** Попал ли тап по человеку. */
  hit(x: number, y: number) { return this.box.visible && this.w.art.solid(this.body, x - this.box.x, y - this.box.y, 4); }
  destroy() { this.box.destroy({ children: true }); this.shade.destroy(); }
}

export class PetView {
  p: Pic; private shade: Shade; private w: World; private sim: Sim; private t = 0;
  constructor(w: World, sim: Sim) { this.w = w; this.sim = sim; this.p = new Pic(w.art); w.things.addChild(this.p); this.shade = w.shadow(30, 13, .34); }
  get pos() { return iso(this.sim.pet.x, this.sim.pet.y); }
  tick(dt: number) {
    const { sim, p, w } = this, k = sim.pet, [x, y] = this.pos, m = sim.mood, s = k.back ? 'b' : 'f';
    this.t += dt;
    p.show(m === 'walk' ? w.art.frame(`pet_walk_${s}`, k.gait) : w.art.frame(`pet_${m}_${m === 'sit' ? s : 'f'}`, this.t * ({ sit: .42, eat: 1.4, happy: 2.2, sleep: .3, wash: 1, stretch: .5, play: 1.6 }[m] ?? .5)));
    const hop = m === 'happy' ? Math.abs(Math.sin(this.t * 8)) * 9 : 0;
    p.dir = k.dir; p.ky = 1 + Math.sin(this.t * (m === 'sleep' ? 1.6 : 2.6)) * .009; p.fit();
    p.position.set(x, y + 4 - hop); p.zIndex = k.x + k.y + .2;
    this.shade.position.set(x + 1, y + 3);
    if (m === 'sleep' && Math.random() < dt * .6) w.sparks.fly('fx_zzz', { x: x + 8, y: y - 26, vx: 6, vy: -14, life: 1.8, size: 12, grow: .4 });
    if (m === 'happy' && Math.random() < dt * 3) w.sparks.love(x, y - 24, 1);
  }
  hit(x: number, y: number) { return this.w.art.solid(this.p, x - this.p.x, y - this.p.y, 7); }
  destroy() { this.p.destroy(); this.shade.destroy(); }
}

export class RigView {
  private p: Pic; private shade: Shade; private w: World; private t = 0; private puff = 0; private hum = 0;
  constructor(w: World) { this.w = w; this.p = new Pic(w.art); this.p.visible = false; w.things.addChild(this.p); this.shade = w.shadow(88, 36, .4); this.shade.visible = false; }
  tick(dt: number, r: Rig | null) {
    const { p, w } = this;
    p.visible = this.shade.visible = !!r && !w.g.visit;
    if (!r || w.g.visit) { this.hum = 0; return; }
    this.t += dt;
    const [x, y] = iso(r.x, r.y);
    p.show(w.art.frame(`tractor_${r.kind}_${r.work > 0 ? 'work' : 'drive'}_${r.back ? 'b' : 'f'}`, r.work > 0 ? this.t * 3 : r.dist * .9 + this.t * .6));
    p.dir = r.dir; p.base = p.alpha = r.show; p.ky = 1 + Math.sin(this.t * 42) * .008; p.fit();
    p.position.set(x, y + 14 - Math.abs(Math.sin(r.dist * 2.2)) * 1.4); p.zIndex = r.x + r.y + 1; this.shade.position.set(x + 3, y + 8); this.shade.alpha = .4 * r.show;
    if ((this.puff -= dt) < 0) { this.puff = .07; w.sparks.dust(x + r.dir * 26, y + 8, 1); if (Math.random() < .4) w.sparks.smoke(x + r.dir * -8, y - 46, true); }
    if ((this.hum -= dt) < 0) { this.hum = 1.9; w.noise('tractor', x, y, .8); }
    w.lawn.press(r.x, r.y, dt * 5);
  }
  destroy() { this.p.destroy(); this.shade.destroy(); }
}

// ------------------------------------------------------------ домик фермера
export class House {
  private p: Pic; private lit: Pic; private ember: Ember; private halo: Sprite; private shade: Shade; private w: World; private puff = 1; private name = 'house_1'; private check = 0;
  constructor(w: World) {
    this.w = w; this.p = new Pic(w.art); this.p.zIndex = -4; this.p.position.set(0, -26);
    this.lit = new Pic(w.art); this.lit.zIndex = -3.99; this.lit.position.set(0, -26); this.lit.visible = false;
    w.things.addChild(this.p, this.lit); this.ember = new Ember(w, this.lit);
    this.halo = w.glow(230, 0xffc77a); this.halo.position.set(0, -84);
    this.shade = w.shadow(210, 86, .34); this.shade.position.set(4, -62);
  }
  set(level: number) { this.name = `house_${level >= 20 ? 3 : level >= 10 ? 2 : 1}`; this.check = 0; this.look(); }
  private look() {
    const { w, p } = this, n = w.year.pick(w.art, this.name);
    if (p.id && p.id !== n) w.ghostOf(p, 1.2);
    p.show(n);
  }
  tick(dt: number) {
    const { w, p, lit } = this, r = p.rec, eve = w.light.eve;
    if ((this.check -= dt) < 0) { this.check = 1; this.look(); }
    if (r && (this.puff -= dt) < 0) { this.puff = rnd(.5, .8); const [tx, ty] = r.tip ?? [0, -r.o[1]]; w.sparks.smoke(tx, -26 + ty - 3); }
    // вечером в окнах загорается свет
    const on = Math.max(0, Math.min(1, (eve - .25) / .4)), n = w.art.has(p.id + '!glow') ? p.id + '!glow' : this.name + '!glow';
    lit.visible = on > 0 && w.art.has(n);
    if (lit.visible) { lit.show(n); lit.base = on; if (lit.isReal) lit.alpha = on; }
    this.ember.burn(w, on);
    this.halo.alpha = on * .34;
  }
  hit(x: number, y: number) { return this.w.art.solid(this.p, x, y + 26); }
  destroy() { this.p.destroy(); this.lit.destroy(); this.ember.destroy(); this.halo.destroy(); this.shade.destroy(); }
}

// ------------------------------------------------------------ живность, которая ни на что не влияет
interface Bug { kind: 'butterfly' | 'bee' | 'dragonfly'; n: number; p: Pic; x: number; y: number; h: number; tx: number; ty: number; t: number; sit: number }
interface Bird { p: Pic; s: Sprite; kind: string; x: number; y: number; z: number; mode: 'come' | 'peck' | 'go'; t: number; dir: number; vx: number; vy: number }

export class Wild {
  private w: World; private bugs: Bug[] = []; private birds: Bird[] = []; private clouds: { p: Pic; v: number; y: number }[] = []; private leaf = 2; private wait = 5; private motes = 0; private fire = 0;
  constructor(w: World, few: boolean) {
    this.w = w;
    for (let i = 0; i < (few ? 5 : 11); i++) this.bugs.push(this.bug(i < (few ? 3 : 7) ? 'butterfly' : i % 3 ? 'bee' : 'dragonfly', i));
    const r = seeded('облака');
    for (let i = 0; i < 6; i++) { const p = new Pic(w.art, `cloud${1 + i % 4}`); p.base = p.alpha = .92; const y = TOP + 40 + r() * 135; p.position.set((r() - .5) * 2600, y); p.kx = p.ky = 1.1 + r() * .7; p.fit(); w.sky.addChild(p); this.clouds.push({ p, v: 3.5 + r() * 5, y }); }
  }
  private bug(kind: Bug['kind'], n: number): Bug {
    const p = new Pic(this.w.art), s = this.w.g.farm.n * 24;
    this.w.air.addChild(p);
    return { kind, n, p, x: rnd(-s, s), y: rnd(0, s), h: rnd(20, 60), tx: 0, ty: 0, t: rnd(0, 9), sit: 0 };
  }
  /** Куда лететь: к цветам, прудам или просто над лугом. */
  private spot(kind: Bug['kind']): [number, number] {
    const f = this.w.g.farm, like = f.objs.filter(o => kind === 'dragonfly' ? o.id === 'pond' || o.id === 'fountain' : o.kind === 'plot' ? o.state === 'crop' && o.stage > 1 && o.stage < 4 : o.kind === 'tree' || o.id === 'flowers' || o.id === 'cart');
    if (like.length && Math.random() < .75) { const o = like[Math.floor(Math.random() * like.length)]; const [x, y] = iso(o.cx, o.cy); return [x + rnd(-26, 26), y + rnd(-14, 14)]; }
    return iso(rnd(-5, f.n + 5), rnd(-3, f.n + 6));
  }
  tick(dt: number, t: number) {
    const { w } = this, f = w.g.farm, me = w.sim.me;
    const cold = w.year.season() === 'winter', wet = w.weather.now === 'rain';
    for (const b of this.bugs) {
      if (cold || wet || w.sun.night > .5) { b.p.visible = false; continue; }     // зимой, в дождь и ночью бабочки прячутся
      b.t += dt;
      const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy), v = b.kind === 'butterfly' ? 34 : b.kind === 'bee' ? 60 : 95;
      if (b.sit > 0) { b.sit -= dt; b.h += (12 - b.h) * dt * 3; } else if (d < 6 || b.t > 14) { [b.tx, b.ty] = this.spot(b.kind); b.t = 0; if (b.kind !== 'dragonfly' && Math.random() < .5) b.sit = rnd(1.5, 5); }
      else { b.x += dx / d * v * dt + Math.sin(t * 2.7 + b.n) * 16 * dt; b.y += dy / d * v * .6 * dt; b.h += ((b.kind === 'bee' ? 26 : 38) + Math.sin(t * 3 + b.n * 2) * 10 - b.h) * dt * 2; }
      const on = w.seen(b.x, b.y, 30);
      b.p.visible = on;
      if (!on) continue;
      b.p.show(w.art.frame(b.kind === 'butterfly' ? `butterfly${1 + b.n % 4}_` : b.kind + '_', b.sit > 0 && b.kind === 'butterfly' ? t * .45 + b.n * .3 : t * (b.kind === 'butterfly' ? 3.6 : 9) + b.n * .3));
      b.p.dir = dx > 0 ? -1 : 1; b.p.fit();
      b.p.position.set(b.x, b.y - b.h + Math.sin(t * 6 + b.n) * 2);
      if (b.kind === 'bee' && Math.random() < dt * .03) w.noise('bee', b.x, b.y, .35);
    }
    // воробьи прилетают на свободную траву, клюют и улетают, если подойти
    if ((this.wait -= dt) < 0 && this.birds.length < 4) {
      this.wait = rnd(9, 26);
      for (let i = 0; i < 20; i++) {
        const cx = Math.floor(rnd(-4, f.n + 5)), cy = Math.floor(rnd(-4, f.n + 5));
        if (cost(f, cx, cy) !== 1 || Math.hypot(cx - me.x, cy - me.y) < 5) continue;
        const flock = 1 + Math.floor(Math.random() * 2.6), side = Math.random() < .5 ? 1 : -1;
        for (let j = 0; j < flock; j++) { const [x, y] = iso(cx + rnd(.1, .9), cy + rnd(.1, .9)); const p = new Pic(w.art); w.things.addChild(p); this.birds.push({ p, kind: cold && w.art.has('bullfinch_sit_f1') && Math.random() < .75 ? 'bullfinch' : 'sparrow', s: w.shadow(15, 6, .3), x: x + j * 13, y, z: 260 + j * 30, mode: 'come', t: -j * .2, dir: side, vx: 0, vy: 0 }); }
        break;
      }
    }
    const j = (x: number) => (x * .137 % 1 + 1) % 1;
    this.birds = this.birds.filter(b => {
      b.t += dt;
      const { p } = b, c = { x: b.x / 48 + b.y / 24, y: b.y / 24 - b.x / 48 };
      if (b.mode === 'come') { b.z = Math.max(0, b.z - dt * (60 + b.z * 1.5)); if (!b.z) { b.mode = 'peck'; b.t = 0; if (Math.random() < .6) w.noise('sparrow', b.x, b.y, .4); } p.show(w.art.frame(b.kind + '_fly_f', t * 4.5 + j(b.x))); }
      else if (b.mode === 'peck') {
        const k = Math.floor(b.t * 1.1 + j(b.x) * 9) % 3; p.show(w.art.frame(b.kind + (k ? '_peck_f' : '_sit_f'), b.t * (k ? 2.1 : .6) + j(b.x)));
        if (Math.random() < dt * .5) { b.dir *= -1; b.x += b.dir * -4; }
        const scared = [me, w.sim.ivan, w.sim.pet].some((q, i) => (i !== 1 || !w.g.visit) && Math.hypot(q.x - c.x, q.y - c.y) < 2.3);
        if (scared || b.t > 16) { b.mode = 'go'; b.t = 0; b.vx = rnd(70, 150) * (Math.random() < .5 ? 1 : -1); b.vy = rnd(-190, -130); if (scared) w.noise('sparrow', b.x, b.y, .6); }
      } else { b.z += -b.vy * dt; b.x += b.vx * dt; b.dir = b.vx > 0 ? -1 : 1; p.show(w.art.frame(b.kind + (w.art.count(b.kind + '_fly_b') ? '_fly_b' : '_fly_f'), t * 5 + j(b.x))); if (b.t > 3) { p.destroy(); b.s.destroy(); return false; } }
      p.dir = b.dir; p.fit(); p.position.set(b.x + (b.mode === 'come' ? b.z * b.dir * .9 : 0), b.y - b.z); p.zIndex = b.mode === 'peck' ? c.x + c.y : 8e3;
      b.s.position.set(p.x, b.y); b.s.alpha = .3 * Math.max(0, 1 - b.z / 80);
      return true;
    });
    for (const c of this.clouds) { c.p.x += c.v * dt; if (c.p.x > 1700) c.p.x = -1700; const n = c.p.id.split('!')[0], r = wet && w.art.has(n + '!rain') ? n + '!rain' : n; if (r !== c.p.id) { w.ghostOf(c.p, 3); c.p.show(r); } c.p.tint = w.cloudTint; }
    // листья и лепестки, которые несёт ветер
    if ((this.leaf -= dt) < 0 && !cold) {
      const gold = w.year.gold;
      this.leaf = rnd(.7, 2.6) * (1 - gold * .7);
      const v = w.view, x = v.x0 + rnd(-.1, .8) * (v.x1 - v.x0), y = v.y0 + rnd(.1, .9) * (v.y1 - v.y0);
      if (y > -300) w.sparks.fly(gold > .3 ? ['fx_leaf2', 'fx_leaf_birch', 'fx_leaf_maple', 'fx_leaf2'].filter(q => w.art.has(q))[Math.floor(Math.random() * 3)] ?? 'fx_leaf2' : ['fx_petal1', 'fx_petal2', 'fx_leaf1', 'fx_petal1'][Math.floor(Math.random() * 4)], { x, y: y - 60, vx: rnd(20, 50), vy: rnd(8, 22), wind: 90, vr: rnd(-3, 3), rot: rnd(0, 6), life: rnd(3, 5), size: rnd(6, 9), alpha: .85 });
    }
    // пылинки в солнечном свете, вечером светлячки
    const v = w.view, eve = w.light.eve;
    if (w.rich && (this.motes -= dt) < 0) { this.motes = .22; w.sparks.fly('fx_spark', { x: rnd(v.x0, v.x1), y: rnd(Math.max(-300, v.y0), v.y1), vx: rnd(4, 14), vy: rnd(-9, -2), life: rnd(2.5, 4.5), size: rnd(2.5, 4.5), add: true, alpha: .4, pulse: true }); }
    if (eve > .4 && !cold && !wet && w.year.gold < .5 && (this.fire -= dt) < 0) { this.fire = .3; w.sparks.fly('fx_spark', { x: rnd(v.x0, v.x1), y: rnd(Math.max(-200, v.y0), v.y1), vx: rnd(-12, 12), vy: rnd(-12, 4), life: rnd(3, 6), size: rnd(6, 9), add: true, tint: 0xffe27a, alpha: .95, pulse: true }); }
  }
  destroy() { for (const b of this.bugs) b.p.destroy(); for (const b of this.birds) { b.p.destroy(); b.s.destroy(); } for (const c of this.clouds) c.p.destroy(); }
}
