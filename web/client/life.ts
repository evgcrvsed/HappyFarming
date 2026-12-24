// Живность, которая ни на что не влияет: бабочки, стрекозы, облака. И распорядок домашних зверей. Птицы живут в birds.ts.
// Всё, что они делают, зависит только от места и общих часов, поэтому хозяин и гости видят одно и то же.
import { seeded } from '../shared/farm.ts';
import type { Obj } from '../shared/farm.ts';
import { Pic } from './assets.ts';
import { TOP } from './shaders.ts';
import { hash, iso, rnd } from './views.ts';
import type { World } from './world.ts';

const mod = (a: number, b: number) => ((a % b) + b) % b;
export const ease = (u: number) => u * u * (3 - 2 * u), num = (word: string) => Math.floor(seeded(word)() * 1e6);
/** Выбор, который не зависит от порядка в списке: добавилась грядка - остальные бабочки своих планов не меняют. */
export function choose<T>(list: T[], score: (q: T) => number): T | null { let best: T | null = null, top = -Infinity; for (const q of list) { const v = score(q); if (v > top) { top = v; best = q; } } return best; }

// ------------------------------------------------------------ звери на ферме
export interface Deed { at: number; mood: 'idle' | 'eat' | 'sleep' | 'step'; x: number; y: number; px: number; py: number; back: boolean; dir: number }
/** Распорядок зверя на DAY секунд: когда стоит, ест, спит и куда переходит. */
const DAY = 50;
function plan(o: Obj, day: number, x: number, y: number): Deed[] {
  const r = seeded(`зверь|${o.x}|${o.y}|${day}`), list: Deed[] = [], lim = Math.max(.12, Math.min(o.w, o.h) / 2 - .32);
  let back = r() < .25, dir = r() < .5 ? -1 : 1, last = '';
  for (let at = 0; at < DAY;) {
    const v = r(), dur = r(), mood = last === 'sleep' || v < .34 ? 'idle' : v < .62 ? 'eat' : v < .74 ? 'sleep' : 'step', px = x, py = y;
    let time = mood === 'sleep' ? 8 + dur * 10 : 2 + dur * 4;
    if (mood === 'step') {
      x = (r() * 2 - 1) * lim * (o.w > o.h ? 1.6 : 1); y = (r() * 2 - 1) * lim * (o.h > o.w ? 1.6 : 1);
      const sx = (x - px) - (y - py), sy = (x - px) + (y - py);
      back = sy < -Math.abs(sx) * .25; dir = sx > 0 ? -1 : 1; time = Math.hypot(x - px, y - py) / .75 + 1.5 + dur * 3.5;
    } else if (v < .16) dir *= -1;
    list.push({ at, mood, x, y, px, py, back, dir });
    at += time; last = mood;
  }
  return list;
}
export class Routine {
  private o: Obj; private day = NaN; private list: Deed[] = []; private off: number;
  /** Который по счёту поступок: растёт, когда зверь берётся за новое. */
  turn = 0; private i = -1;
  constructor(o: Obj) { this.o = o; this.off = hash(o.x, o.y, 71) * DAY; }
  /** Что зверь делает сейчас и сколько уже секунд. */
  at(now: number): { d: Deed; age: number } {
    const day = Math.floor((now + this.off) / DAY), t = now + this.off - day * DAY;
    if (day !== this.day) {
      const from = day === this.day + 1 ? this.list.at(-1)! : plan(this.o, day - 1, 0, 0).at(-1)!;
      this.day = day; this.list = plan(this.o, day, from.x, from.y); this.i = -1;
    }
    let i = 0; while (i + 1 < this.list.length && this.list[i + 1].at <= t) i++;
    if (i !== this.i) { this.i = i; this.turn++; }
    return { d: this.list[i], age: t - this.list[i].at };
  }
}

// ------------------------------------------------------------ луг
type Kind = 'butterfly' | 'bee' | 'dragonfly';
/** За сколько секунд перелетает с места на место. */
const LEG: Record<Kind, number> = { butterfly: 10, bee: 8, dragonfly: 5 };
interface Stop { x: number; y: number; sit: number }
interface Bug { kind: Kind; n: number; p: Pic; k: number; a: Stop; b: Stop }

export class Wild {
  private w: World; private key: number; private bugs: Bug[] = []; private clouds: { p: Pic; v: number; y: number; x0: number }[] = []; private leaf = 2; private motes = 0; private fire = 0;
  constructor(w: World, few: boolean) {
    this.w = w; this.key = num(w.place());
    const kinds: Kind[] = ['butterfly', 'butterfly', 'butterfly', 'butterfly', 'butterfly', 'butterfly', 'butterfly', 'bee', 'bee', 'dragonfly', 'bee'];
    kinds.forEach((kind, n) => { if (few && ![0, 1, 2, 7, 9].includes(n)) return; const p = new Pic(w.art), z = { x: 0, y: 0, sit: 0 }; w.air.addChild(p); this.bugs.push({ kind, n, p, k: NaN, a: z, b: z }); });
    const r = seeded('облака');
    for (let i = 0; i < 6; i++) { const p = new Pic(w.art, `cloud${1 + i % 4}`); p.base = p.alpha = .92; const y = TOP + 40 + r() * 135, x0 = (r() - .5) * 2600; p.position.set(x0, y); p.kx = p.ky = 1.1 + r() * .7; p.fit(); w.sky.addChild(p); this.clouds.push({ p, v: 3.5 + r() * 5, y, x0 }); }
  }
  /** Остановка номер k: у цветка, у пруда или просто над лугом. */
  private stop(b: Bug, k: number): Stop {
    const f = this.w.g.farm, { key } = this, h = (q: number) => hash(key + b.n * 7919, k, q), sit = b.kind !== 'dragonfly' && h(1) < .5 ? 1.5 + h(2) * 3.5 : 0;
    const like = h(3) < .75 ? f.objs.filter(o => b.kind === 'dragonfly' ? o.id === 'pond' || o.id === 'fountain' : o.kind === 'plot' ? o.state === 'crop' && o.stage > 1 && o.stage < 4 : o.kind === 'tree' || o.id === 'flowers' || o.id === 'cart') : [];
    const o = choose(like, q => hash(q.x * 41 + k, q.y * 37 + b.n, key)), [x, y] = o ? iso(o.cx, o.cy) : iso(-5 + h(4) * (f.n + 10), -3 + h(5) * (f.n + 9));
    return { x: x + (o ? h(4) * 52 - 26 : 0), y: y + (o ? h(5) * 28 - 14 : 0), sit };
  }
  tick(dt: number, t: number, now: number) {
    const { w } = this;
    const cold = w.year.season() === 'winter', wet = w.weather.now === 'rain';
    for (const b of this.bugs) {
      const leg = LEG[b.kind], at = now / leg + b.n * .37, k = Math.floor(at);
      if (k !== b.k) { b.a = k === b.k + 1 ? b.b : this.stop(b, k); b.b = this.stop(b, k + 1); b.k = k; }
      if (cold || wet || w.sun.night > .5) { b.p.visible = false; continue; }     // зимой, в дождь и ночью бабочки прячутся
      const { a, b: z } = b, u = Math.min(1, (at - k) * leg / (leg - z.sit)), e = ease(u), high = (b.kind === 'bee' ? 26 : 38) + Math.sin(now * 3 + b.n * 2) * 10, up = Math.min(1, a.sit ? u * 5 : 1, z.sit ? (1 - u) * 5 : 1), still = u >= 1 && z.sit > 0;
      const x = a.x + (z.x - a.x) * e + (still ? 0 : Math.sin(now * 2.7 + b.n) * 6 * up), y = a.y + (z.y - a.y) * e, on = w.seen(x, y, 30);
      b.p.visible = on;
      if (!on) continue;
      b.p.show(w.art.frame(b.kind === 'butterfly' ? `butterfly${1 + b.n % 4}_` : b.kind + '_', still && b.kind === 'butterfly' ? now * .45 + b.n * .3 : now * (b.kind === 'butterfly' ? 3.6 : 9) + b.n * .3));
      b.p.dir = z.x > a.x ? -1 : 1; b.p.fit();
      b.p.position.set(x, y - (12 + (high - 12) * up) + Math.sin(now * 6 + b.n) * 2);
      if (b.kind === 'bee' && Math.random() < dt * .03) w.noise('bee', x, y, .35);
    }
    for (const c of this.clouds) { c.p.x = mod(c.x0 + 1700 + c.v * now, 3400) - 1700; const n = c.p.id.split('!')[0], r = wet && w.art.has(n + '!rain') ? n + '!rain' : n; if (r !== c.p.id) { w.ghostOf(c.p, 3); c.p.show(r); } c.p.tint = w.cloudTint; }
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
  destroy() { for (const b of this.bugs) b.p.destroy(); for (const c of this.clouds) c.p.destroy(); }
}
