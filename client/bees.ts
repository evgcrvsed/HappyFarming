// Пчёлы из ульев: летают по всей карте от цветка к цветку, собирают пыльцу и носят её домой.
import { Pic } from './assets.ts';
import { choose } from './life.ts';
import { hash, iso, type Shade, type ThingView } from './views.ts';
import type { World } from './world.ts';

/** Сколько пчёл видно: на улей и всего. */
const PER = 5, ALL = 15;
/** Один вылет: пять цветков по LEG секунд, дорога домой и отдых. Часы у всех общие, поэтому хозяин и гости видят одних и тех же пчёл. */
const LEG = 7, OUT = LEG * 5, TRIP = OUT + 10;

interface Bee {
  hive: number; n: number; p: Pic; s: Shade; id: number; trip: number; leg: number; fresh: boolean;
  x: number; y: number; h: number; vx: number; vy: number;
  tx: number; ty: number; th: number;                          // цветок и его высота над землёй
  mode: 'in' | 'fly' | 'sip' | 'home'; t: number; called: boolean; k: number;
}
/** Место, куда можно сесть: точка на земле и высота цветка. */
type Flower = [x: number, y: number, h: number];

export class Bees {
  private w: World; private list: Bee[] = []; private flowers: Flower[] = []; private look = 0; private per: number;
  constructor(w: World, few: boolean) { this.w = w; this.per = few ? 3 : PER; }

  private born(v: ThingView, n: number): Bee {
    const { w } = this, p = new Pic(w.art), s = w.shadow(9, 4, .26);
    w.air.addChild(p); p.visible = s.visible = false;
    return { hive: v.o.uid, n, p, s, id: v.o.x * 97 + v.o.y * 13 + n, trip: NaN, leg: NaN, fresh: true, x: 0, y: 0, h: 0, vx: 0, vy: 0, tx: 0, ty: 0, th: 0, mode: 'in', t: 0, called: false, k: 0 };
  }
  private drop(b: Bee) { b.p.destroy(); b.s.destroy(); }

  /** Все цветы, какие сейчас есть: клумбы, деревья, грядки в цвету и полевые. */
  private gather() {
    const { w } = this;
    this.flowers = w.wildflowers();
    if (w.year.snow > .5) return;
    for (const o of w.g.farm.objs) if (o.blooms) { const [x, y] = iso(o.cx, o.cy), tree = o.kind === 'tree'; for (let i = 0; i < 2; i++) { const q = (k: number) => hash(o.x, o.y, i * 3 + k); this.flowers.push([x + q(1) * 28 - 14, y + q(2) * 12 - 5, tree ? 30 + q(3) * 22 : o.kind === 'plot' ? 20 : 14]); } }
  }
  /** К следующему цветку: ближние к улью выбирает чаще. Зимой далеко не улетает. */
  private next(b: Bee, hx: number, hy: number) {
    const h = (k: number) => hash(b.id, b.trip * 5 + b.leg, k), cold = this.w.year.snow > .5 || !this.flowers.length;
    b.mode = 'fly'; b.t = 0; b.called = false;
    [b.tx, b.ty, b.th] = cold ? [hx + h(1) * 140 - 70, hy + h(2) * 70 - 30, 18 + h(3) * 22]
      : choose(this.flowers, ([x, y]) => Math.log(hash(Math.round(x) + b.id, Math.round(y) + b.leg, b.trip % 1e6) + 1e-9) * (1 + Math.hypot(x - hx, (y - hy) * 2) / 260))!;
  }
  /** Позвать ближайшую пчелу к растению. Если все дома (дождь, ночь), одна всё-таки вылетает. */
  call(x: number, y: number) {
    let best: Bee | null = null, d = Infinity;
    for (const b of this.list) if (b.mode === 'fly' || b.mode === 'sip') { const q = Math.hypot(b.x - x, (b.y - y) * 2); if (q < d) { d = q; best = b; } }
    if (!best) for (const v of this.w.hives()) { const q = Math.hypot(v.bx - x, (v.by - y) * 2), b = q < d && this.list.find(o => o.hive === v.o.uid && o.mode === 'in'); if (b) { d = q; best = b; } }
    if (best?.mode === 'in') { const v = this.w.hives().find(q => q.o.uid === best!.hive)!; best.x = v.bx + v.door[0]; best.y = v.by + v.door[1]; best.h = 14; best.k = 0; best.fresh = false; }
    if (best) { best.mode = 'fly'; best.tx = x; best.ty = y; best.th = 18; best.t = 0; best.called = true; }
  }

  /** t - общие часы. */
  tick(dt: number, t: number) {
    const { w } = this, hives = [...w.hives()].sort((a, b) => a.o.x - b.o.x || a.o.y - b.o.y);
    const want = Math.min(ALL, hives.length * this.per), per = hives.length ? Math.ceil(want / hives.length) : 0;
    this.list = this.list.filter(b => { const live = b.n < per && hives.some(v => v.o.uid === b.hive); if (!live) this.drop(b); return live; });
    if (!hives.length) return;
    for (const v of hives) for (let n = 0; n < per && this.list.length < want; n++) if (!this.list.some(b => b.hive === v.o.uid && b.n === n)) this.list.push(this.born(v, n));
    if ((this.look -= dt) < 0) { this.look = 3; this.gather(); }
    const hide = w.weather.now === 'rain', lazy = w.sun.night > .5 || w.year.snow > .5;               // в дождь пчёлы дома, ночью и зимой летает половина
    for (const b of this.list) {
      const v = hives.find(q => q.o.uid === b.hive)!, hx = v.bx + v.door[0], hy = v.by + v.door[1];
      b.t += dt;
      // чем пчела занята сейчас по расписанию
      const at = t + hash(b.id, 3) * TRIP, trip = Math.floor(at / TRIP), s = at - trip * TRIP, leg = Math.min(5, Math.floor(s / LEG)), rest = hide || leg === 5 || lazy && b.n % 2 > 0;
      if (b.mode === 'in') {
        if (rest || s > OUT - 3) { b.p.visible = b.s.visible = false; b.fresh = false; continue; }
        b.x = hx; b.y = hy; b.h = 14; b.k = 0; b.vx = v.door[0] * 6; b.vy = v.door[1] * 5; b.trip = trip; b.leg = leg; this.next(b, v.bx, v.by);
        if (b.fresh) { b.x = b.tx + 9; b.y = b.ty + 5; b.h = b.th; b.k = 1; b.fresh = false; }                                     // игра только открылась, а пчела давно в пути
      }
      if (!b.called) {
        if (rest) { if (b.mode !== 'home') { b.mode = 'home'; b.t = 0; } }
        else if (leg !== b.leg || trip !== b.trip) { b.trip = trip; b.leg = leg; this.next(b, v.bx, v.by); }
      }
      if (b.mode === 'home') { b.tx = hx; b.ty = hy; b.th = 14; }
      const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy * 1.6);
      if (b.mode === 'sip') {                                  // висит над цветком и перебирает лапками
        b.x = b.tx + Math.sin(t * 2.6 + b.n) * 3.4; b.y = b.ty + Math.cos(t * 1.9 + b.n) * 1.6; b.h += (b.th + Math.sin(t * 5 + b.n) * 1.6 - b.h) * dt * 6;
        if (b.called && b.t > 2) { b.called = false; b.leg = NaN; w.sparks.pollen(b.x, b.y - b.h, 3); }                       // сделала дело, возвращается к своим цветкам
      } else {
        const v0 = b.called ? Math.max(95, Math.hypot(dx, dy) * .9) : b.mode === 'home' ? Math.max(88, d * .5) : Math.max(68, d / Math.max(.8, LEG - 2 - b.t)), sp = Math.min(v0, 26 + d * 1.5), a = Math.min(1, dt * (b.called ? 5 : 2.6));
        b.vx += (dx / (d + .01) * sp - b.vx) * a; b.vy += (dy / (d + .01) * sp * .75 - b.vy) * a;
        b.x += (b.vx + Math.cos(t * 3.1 + b.n * 2) * 13) * dt; b.y += (b.vy + Math.sin(t * 2.3 + b.n * 3) * 9) * dt;
        const far = Math.min(1, d / 120), high = b.th + far * 24 + Math.sin(t * 2.7 + b.n * 1.7) * 6 * far;
        b.h += (high - b.h) * Math.min(1, dt * 3.4);
        if (d < 7) {
          if (b.mode === 'home') { b.mode = 'in'; v.spring.kick(.5); w.sparks.pollen(b.x, b.y - b.h, 2); b.p.visible = b.s.visible = false; continue; }
          b.mode = 'sip'; b.t = 0;
        }
      }
      b.k = Math.min(1, b.k + dt * 3);
      const near = b.mode === 'home' ? Math.min(1, .35 + d / 26) : 1, on = w.seen(b.x, b.y, 30);
      b.p.visible = b.s.visible = on;
      if (!on) continue;
      b.p.show(w.art.frame('bee_', t * 9 + b.n * .3));
      b.p.dir = (b.mode === 'sip' ? Math.sin(b.n * 7) : b.vx) > 0 ? -1 : 1; b.p.kx = b.p.ky = b.k * near * 1.06; b.p.fit();
      b.p.position.set(b.x, b.y - b.h); b.s.position.set(b.x + 2, b.y + 1);
      if (b.mode !== 'sip' && b.leg > 2 && Math.random() < dt * 1.3) w.sparks.pollen(b.x, b.y - b.h, 1);                    // набрала пыльцы, сыплет по дороге
      if (Math.random() < dt * .02) w.noise('bee', b.x, b.y, .3);
    }
  }
  destroy() { for (const b of this.list) this.drop(b); this.list = []; }
}
