// Деревья: год в шестнадцати рисунках, ветер в листве, плоды, которые зреют по одному, и рост саженца.
import { Container } from 'pixi.js';
import type { Obj } from '../shared/farm.ts';
import { Pic, type Rec } from './assets.ts';
import type { Wind } from './shaders.ts';
import { type Shade, View, hash, iso } from './views.ts';
import type { World } from './world.ts';
import { Leaves, lookOf } from './year.ts';

/** Насколько гибкая крона: ель и дуб качаются меньше вишни. */
const STIFF: Record<string, number> = { tree_spruce: .5, tree_oak: .7, tree_honey_fungus: .18, tree_passion: .75, env_pine: .7, tree_banana: 1.15, env_bush1: .55, env_bush2: .55, tree_gooseberry: .6 };
interface Fruit { p: Pic; x: number; y: number; from: number; late: number; n: number; size: number }

export class Tree {
  box = new Container();
  shade: Shade;
  rec: Rec | undefined;                                       // летний рисунок: по нему размеры и попадание пальцем
  kx = 1; ky = 1; dir = 1;
  readonly name: string; readonly phase: number;
  private w: World; private x = 0; private y = 0; private shift: number; private seed: number; private amp: number; private low = 0;
  private leaves = new Leaves(); private old: Leaves | null = null; private fade = 0;
  private real = false; private q = -1; private bent: Leaves | null = null;
  private young: Pic | null = null; private age = 99;
  private fruit: Fruit[] = [];
  private move = new Float32Array(2);

  constructor(w: World, name: string, x: number, y: number, z: number, dir: number, size: number, shadow: number, id: number) {
    this.w = w; this.name = name; this.dir = dir; this.kx = this.ky = size; this.phase = id; this.seed = id < .5 ? 0 : 1;
    this.shift = (id * 7 % 1 - .5) * .9;
    this.amp = STIFF[name] ?? 1;
    this.shade = w.shadow(shadow, shadow * .42, .34);
    this.box.addChild(this.leaves); w.things.addChild(this.box); w.trees.add(this);
    this.place(x, y, z); this.measure();
  }
  /** Высота ствола и места для плодов берутся из летнего рисунка. */
  private measure() {
    const { w: { art }, name } = this, id = Math.round(this.phase * 1e4);
    this.rec = art.has(name + '_y6') ? art.rec(name + '_y6') : undefined;
    this.low = this.rec?.crown ?? 0;
    for (const f of this.fruit) f.p?.destroy();
    this.fruit = (this.rec?.spots ?? []).map(([x, y], i) => { const r = hash(i, id, 3); return { p: null as never, x, y, from: .06 + .4 * r, late: .02 + .1 * hash(i, id, 4), n: 0, size: .9 + .2 * r }; });
  }
  /** Собрать рисунок заново: видеокарта его потеряла или художник прислал новый (fresh). Прежний виден, пока новый не готов. */
  again(fresh = false) { this.q = -1; if (fresh) this.measure(); }
  place(x: number, y: number, z: number) { this.x = x; this.y = y; this.box.position.set(x, y); this.box.zIndex = z; this.shade.position.set(x + 5, y - 2); }
  /** Только что посадили: саженец на глазах вырастает в дерево. */
  born() { if (this.w.art.has(this.name + '_a1')) this.age = 0; }
  get texture() { return this.leaves.texture; }
  get past() { return this.old?.texture; }

  /** Высота кроны правее ствола на dx, какой она нарисована сейчас: сюда садятся птицы. */
  crest(dx: number): number {
    const { w: { art, year }, name, kx, ky, dir } = this, n = `${name}_y${Math.floor(year.at(this.shift)) + 1}`, rec = art.has(n) ? art.rec(n) : this.rec;
    return art.crest({ rec, dir, kx, ky }, dx);
  }
  /** Куда ветер сейчас сдвинул точку кроны. */
  sway(x: number, y: number, out: Float32Array) { if (this.leaves.worn) this.leaves.drift(this.w.wind, this.x, this.y, x, y, this.phase, this.amp, out); else out.fill(0); }
  /** За краем экрана дерево не рисуется. */
  hide(off: boolean) { this.box.culled = this.shade.culled = off; }
  /** Меняет рисунок, когда год ушёл вперёд. Новый проступает сквозь старый. */
  private season() {
    const { w } = this, q = w.year.at(this.shift);
    if (this.real && q === this.q) return;
    const l = w.seasons.look(this.name + '_y', q, this.seed);
    if (l) {
      if (this.real) { this.old?.destroy(); const o = this.old = this.leaves; this.leaves = new Leaves(); this.box.addChildAt(this.leaves, 0); this.fade = 1; o.alpha = 1; }
      else if (this.leaves.texture.width > 1) { this.old?.destroy(); this.old = this.leaves; this.leaves = new Leaves(); this.box.addChildAt(this.leaves, 0); this.fade = .5; }
      this.leaves.wear(l, this.low); this.real = true; this.q = q;
    } else if (!this.real && !this.leaves.texture.width || this.leaves.texture.width <= 1) {
      const n = `${this.name}_y${Math.floor(q) + 1}`, name = w.art.has(n) ? n : this.name + '_y6';
      if (w.art.has(name)) { const r = w.art.rec(name)!; this.leaves.wear(lookOf(w.art.preview(name, r), r), this.low); }
    }
  }
  /** k - насколько созрел урожай, 0..1; ripe - можно собирать. */
  tick(dt: number, t: number, k: number, ripe: boolean) {
    const { w, move } = this, wind: Wind = w.wind;
    if (!w.seen(this.x, this.y - 50, 130)) return;
    this.season();
    const leaves = this.leaves, wave = [leaves, this.old];
    let grown = 1;
    if (this.age < 3) grown = this.sprout(dt); else if (this.young) { this.young.destroy(); this.young = null; }
    const still = this.age > 4 && w.rest(this.phase * 99 | 0);
    for (const l of wave) if (l) { l.visible = this.age >= 2.6; if (!still || l === leaves && l !== this.bent) l.bend(wind, this.x, this.y, this.phase, this.amp, this.dir, this.kx * grown, this.ky * grown); }
    this.bent = leaves;
    if (!this.real) leaves.alpha = .74 + .2 * Math.sin(t * 5); else leaves.alpha = 1;
    if (this.old && (this.fade -= dt * .9) <= 0) { this.old.destroy(); this.old = null; } else if (this.old) this.old.alpha = Math.min(1, this.fade);
    const cold = w.year.season(this.shift) === 'winter';
    for (const f of this.fruit) {
      const p = this.age < 3 ? 0 : ripe ? 1 : Math.max(0, Math.min(.99, (k - f.from) / (1 - f.from - f.late))), n = p <= 0 ? 0 : p < .2 ? (cold ? 0 : 1) : p < .5 ? 2 : p < 1 ? 3 : 4;
      if (n !== f.n) {
        f.n = n;
        if (!n) { if (f.p) f.p.visible = false; continue; }
        if (!f.p) { f.p = new Pic(w.art); this.box.addChild(f.p); }
        f.p.visible = true; f.p.show(`fruit_${this.name.slice(5)}_${n}`);
      }
      if (!n) continue;
      const r = f.p.rec, x = f.x * this.dir * this.kx, y = f.y * this.ky, in_ = n === 1 ? p / .2 : n === 2 ? (p - .2) / .3 : n === 3 ? (p - .5) / .5 : 1, z = f.size * (n === 4 ? 1 : .72 + .28 * in_);
      leaves.drift(wind, this.x, this.y, x, y, this.phase, this.amp, move);
      f.p.kx = f.p.ky = z; f.p.dir = this.dir; f.p.fit();
      f.p.position.set(x + move[0], y + move[1] + (r ? r.o[1] - r.s[1] / 2 : 6) * z);
    }
  }
  private sprout(dt: number): number {
    const { w } = this, was = this.age;
    this.age += dt;
    const n = Math.min(4, 1 + Math.floor(this.age / .65)), k = this.age % .65 / .65;
    if (this.age < 2.6) {
      const p = this.young ??= (() => { const q = new Pic(w.art); this.box.addChild(q); return q; })();
      if (p.id !== `${this.name}_a${n}`) { p.show(`${this.name}_a${n}`); w.sparks.twinkle(this.x, this.y - 18 * n, 2, 14 + n * 6); }
      const z = 1 + .1 * Math.sin(k * 3.14) * (1 - k); p.kx = this.kx * (2 - z); p.ky = this.ky * z; p.dir = this.dir; p.fit();
      this.shade.alpha = .34 * n / 5;
      return 1;
    }
    if (was < 2.6) w.sparks.harvest(this.x, this.y - 40);
    if (this.young) this.young.visible = false;
    this.shade.alpha = .34;
    return 1 + .12 * Math.sin((this.age - 2.6) / .4 * 3.14) * Math.max(0, 1 - (this.age - 2.6) / .4);
  }
  destroy() { this.w.trees.delete(this); this.box.destroy({ children: true }); this.shade.destroy(); }
}

/** Дерево на ферме. */
export class TreeView extends View {
  tree: Tree; private twinkle = 3 + Math.random() * 9;
  constructor(w: World, o: Obj) {
    super(w, o);
    [this.bx, this.by] = iso(o.cx, o.cy); this.by += 6;
    this.tree = this.keep(new Tree(w, 'tree_' + o.id, this.bx, this.by, this.depth, hash(o.x, o.y, 5) < .5 ? -1 : 1, .97 + hash(o.x, o.y, 6) * .08, 58, hash(o.x, o.y)));
  }
  born() { this.tree.born(); }
  override sync(how: 'add' | 'change') {
    const { o } = this;
    [this.bx, this.by] = iso(o.cx, o.cy); this.by += 6;
    this.tree.place(this.bx, this.by, this.depth);
    if (how === 'change') this.spring.kick(1.6);
  }
  private size = 0;
  override tick(dt: number, t: number) {
    const { o, w, tree } = this, s = this.size ||= tree.kx;
    if (this.spring.tick(dt) || tree.kx !== s) { tree.kx = s * (1 - this.spring.x * .6); tree.ky = s * (1 + this.spring.x); }
    tree.tick(dt, t, o.age / o.hours, o.ready);
    if (o.ready && (this.twinkle -= dt) < 0) { this.twinkle = 6 + Math.random() * 9; if (w.seen(this.bx, this.by)) w.sparks.twinkle(this.bx, this.by - 56, 1, 26); }
  }
  override top() { return this.tree.rec ? this.tree.rec.o[1] : 90; }
  override hit(x: number, y: number) { return this.w.art.solid(this.tree, x - this.bx, y - this.by); }
}
