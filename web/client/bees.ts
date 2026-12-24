// Пчёлы из ульев: летают по всей карте от цветка к цветку, собирают пыльцу и носят её домой.
import { Pic } from './assets.ts';
import { iso, type Shade } from './views.ts';
import type { World } from './world.ts';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** Сколько пчёл видно: на улей и всего. */
const PER = 5, ALL = 15;

interface Bee {
  hive: number; n: number; p: Pic; s: Shade;
  x: number; y: number; h: number; vx: number; vy: number;
  tx: number; ty: number; th: number;                          // цветок и его высота над землёй
  mode: 'in' | 'fly' | 'sip' | 'home'; t: number; left: number; called: boolean; k: number;
}
/** Место, куда можно сесть: точка на земле и высота цветка. */
type Flower = [x: number, y: number, h: number];

export class Bees {
  private w: World; private list: Bee[] = []; private flowers: Flower[] = []; private look = 0; private per: number;
  constructor(w: World, few: boolean) { this.w = w; this.per = few ? 3 : PER; }

  private born(hive: number, n: number): Bee {
    const { w } = this, p = new Pic(w.art), s = w.shadow(9, 4, .26);
    w.air.addChild(p); p.visible = s.visible = false;
    return { hive, n, p, s, x: 0, y: 0, h: 0, vx: 0, vy: 0, tx: 0, ty: 0, th: 0, mode: 'in', t: rnd(.3, 5), left: 0, called: false, k: 0 };
  }
  private drop(b: Bee) { b.p.destroy(); b.s.destroy(); }

  /** Все цветы, какие сейчас есть: клумбы, деревья, грядки в цвету и полевые. */
  private gather() {
    const { w } = this;
    this.flowers = w.wildflowers();
    if (w.year.snow > .5) return;
    for (const o of w.g.farm.objs) if (o.blooms) { const [x, y] = iso(o.cx, o.cy), tree = o.kind === 'tree'; for (let i = 0; i < 2; i++) this.flowers.push([x + rnd(-14, 14), y + rnd(-5, 7), tree ? rnd(30, 52) : o.kind === 'plot' ? 20 : 14]); }
  }
  /** К следующему цветку. Зимой далеко от улья не улетают. */
  private next(b: Bee, hx: number, hy: number) {
    b.mode = 'fly'; b.t = 0;
    const cold = this.w.year.snow > .5 || !this.flowers.length;
    const [x, y, h] = cold ? [hx + rnd(-70, 70), hy + rnd(-30, 40), rnd(18, 40)] : this.flowers[Math.floor(Math.random() * this.flowers.length)];
    b.tx = x; b.ty = y; b.th = h;
  }
  /** Позвать ближайшую пчелу к растению. */
  call(x: number, y: number) {
    let best: Bee | null = null, d = Infinity;
    for (const b of this.list) if (b.mode === 'fly' || b.mode === 'sip') { const q = Math.hypot(b.x - x, (b.y - y) * 2); if (q < d) { d = q; best = b; } }
    if (best) { best.mode = 'fly'; best.tx = x; best.ty = y; best.th = 18; best.t = 0; best.called = true; }
  }

  tick(dt: number, t: number) {
    const { w } = this, hives = w.hives();
    const want = Math.min(ALL, hives.length * this.per), per = hives.length ? Math.ceil(want / hives.length) : 0;
    this.list = this.list.filter(b => { const live = b.n < per && hives.some(v => v.o.uid === b.hive); if (!live) this.drop(b); return live; });
    if (!hives.length) return;
    for (const v of hives) for (let n = 0; n < per && this.list.length < want; n++) if (!this.list.some(b => b.hive === v.o.uid && b.n === n)) this.list.push(this.born(v.o.uid, n));
    if ((this.look -= dt) < 0) { this.look = 3; this.gather(); }
    const hide = w.weather.now === 'rain', lazy = w.sun.night > .5 || w.year.snow > .5;               // в дождь пчёлы дома, ночью и зимой летает половина
    for (const b of this.list) {
      const v = hives.find(q => q.o.uid === b.hive)!, hx = v.bx + v.door[0], hy = v.by + v.door[1];
      b.t += b.mode === 'in' ? -dt : dt;
      if (b.mode === 'in') {
        if (b.t > 0 || hide || lazy && b.n % 2) { b.p.visible = b.s.visible = false; continue; }
        b.x = hx; b.y = hy; b.h = 14; b.k = 0; b.vx = v.door[0] * 6; b.vy = v.door[1] * 5; b.left = Math.floor(rnd(3, 7)); this.next(b, v.bx, v.by);
      }
      if (hide && b.mode !== 'home') b.mode = 'home';
      if (b.mode === 'home') { b.tx = hx; b.ty = hy; b.th = 14; }
      const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy * 1.6);
      if (b.mode === 'sip') {                                  // висит над цветком и перебирает лапками
        b.x = b.tx + Math.sin(t * 2.6 + b.n) * 3.4; b.y = b.ty + Math.cos(t * 1.9 + b.n) * 1.6; b.h += (b.th + Math.sin(t * 5 + b.n) * 1.6 - b.h) * dt * 6;
        if (b.t > 0) { w.sparks.pollen(b.x, b.y - b.h, 3); if (--b.left > 0) this.next(b, v.bx, v.by); else b.mode = 'home'; }
      } else {
        const v0 = b.called ? Math.max(95, Math.hypot(dx, dy) * .9) : b.mode === 'home' ? 88 : 68, sp = Math.min(v0, 26 + d * 1.5), a = Math.min(1, dt * (b.called ? 5 : 2.6));
        b.vx += (dx / (d + .01) * sp - b.vx) * a; b.vy += (dy / (d + .01) * sp * .75 - b.vy) * a;
        b.x += (b.vx + Math.cos(t * 3.1 + b.n * 2) * 13) * dt; b.y += (b.vy + Math.sin(t * 2.3 + b.n * 3) * 9) * dt;
        const far = Math.min(1, d / 120), high = b.th + far * 24 + Math.sin(t * 2.7 + b.n * 1.7) * 6 * far;
        b.h += (high - b.h) * Math.min(1, dt * 3.4);
        if (d < 7) {
          if (b.mode === 'home') { b.mode = 'in'; b.t = rnd(1.2, 4); v.spring.kick(.5); w.sparks.pollen(b.x, b.y - b.h, 2); b.p.visible = b.s.visible = false; continue; }
          b.mode = 'sip'; b.t = -rnd(1.3, 3); b.called = false;
        }
      }
      b.k = Math.min(1, b.k + dt * 3);
      const near = b.mode === 'home' ? Math.min(1, .35 + d / 26) : 1, on = w.seen(b.x, b.y, 30);
      b.p.visible = b.s.visible = on;
      if (!on) continue;
      b.p.show(w.art.frame('bee_', t * 9 + b.n * .3));
      b.p.dir = (b.mode === 'sip' ? Math.sin(b.n * 7) : b.vx) > 0 ? -1 : 1; b.p.kx = b.p.ky = b.k * near * 1.06; b.p.fit();
      b.p.position.set(b.x, b.y - b.h); b.s.position.set(b.x + 2, b.y + 1);
      if (b.mode !== 'sip' && b.left < 3 && Math.random() < dt * 1.3) w.sparks.pollen(b.x, b.y - b.h, 1);                    // набрала пыльцы, сыплет по дороге
      if (Math.random() < dt * .02) w.noise('bee', b.x, b.y, .3);
    }
  }
  destroy() { for (const b of this.list) this.drop(b); this.list = []; }
}
