// Мелкие летящие частички: капли, комья земли, листья, искры, дым, сердечки.
import { Container, Sprite, type Texture } from 'pixi.js';
import type { Art } from './assets.ts';

export interface Fly {
  x: number; y: number; vx?: number; vy?: number; g?: number; life?: number; size?: number; grow?: number; rot?: number; vr?: number; alpha?: number; add?: boolean; tint?: number;
  drag?: number; ground?: number; wind?: number; delay?: number; pulse?: boolean; end?: (x: number, y: number) => void;
}
interface One extends Required<Omit<Fly, 'end' | 'pulse'>> { s: Sprite; t: number; base: number; end?: (x: number, y: number) => void; pulse: boolean }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Sparks {
  box = new Container();
  limit: number;
  private live: One[] = [];
  private spare: Sprite[] = [];
  private art: Art;
  gust: (x: number, y: number) => number = () => 0;
  own = new Map<string, Texture>();                                // мягкие пятна, нарисованные кодом
  constructor(art: Art, limit: number) { this.art = art; this.limit = limit; }

  fly(name: string, o: Fly): void {
    if (this.live.length >= this.limit) return;
    const mine = this.own.get(name), rec = !mine && this.art.has(name) ? this.art.rec(name)! : null, tex: Texture | null = mine ?? (rec ? this.art.real(name, rec) : null);
    if (!tex) return;                                              // пока картинка не загрузилась, частичек просто нет
    const s = this.spare.pop() || new Sprite();
    s.texture = tex; s.anchor.set(.5); s.visible = true; s.blendMode = o.add ? 'add' : 'normal'; s.tint = o.tint ?? 0xffffff;
    if (!s.parent) this.box.addChild(s);
    const base = (o.size ?? (rec ? Math.max(rec.s[0], rec.s[1]) : 20)) / Math.max(tex.frame.width, tex.frame.height);
    this.live.push({ s, t: -(o.delay ?? 0), base, x: o.x, y: o.y, vx: o.vx ?? 0, vy: o.vy ?? 0, g: o.g ?? 0, life: o.life ?? 1, size: o.size ?? 1, grow: o.grow ?? 0, rot: o.rot ?? 0, vr: o.vr ?? 0, alpha: o.alpha ?? 1, add: !!o.add, tint: o.tint ?? 0xffffff, drag: o.drag ?? 0, ground: o.ground ?? 1e9, wind: o.wind ?? 0, delay: 0, pulse: !!o.pulse, end: o.end });
    s.alpha = 0;
  }
  update(dt: number) {
    let n = 0;
    for (const p of this.live) {
      p.t += dt;
      if (p.t < 0) { this.live[n++] = p; continue; }
      const k = p.t / p.life;
      if (k >= 1 || p.y > p.ground) { p.s.visible = false; this.spare.push(p.s); p.end?.(p.x, Math.min(p.y, p.ground)); continue; }
      p.vy += p.g * dt;
      if (p.drag) { const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; }
      if (p.wind) p.x += this.gust(p.x, p.y) * p.wind * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      const s = p.s, z = p.base * (1 + p.grow * k);
      s.position.set(p.x, p.y); s.rotation = p.rot; s.scale.set(z);
      s.alpha = p.alpha * Math.min(1, k * 8) * Math.min(1, (1 - k) * 3) * (p.pulse ? .55 + .45 * Math.sin(p.t * 5 + p.x) : 1);
      this.live[n++] = p;
    }
    this.live.length = n;
  }
  clear() { for (const p of this.live) { p.s.visible = false; this.spare.push(p.s); } this.live = []; }

  // ------------------------------------------------------------ готовые эффекты
  burst(names: string[], x: number, y: number, n: number, o: Fly & { up?: number; side?: number }) {
    for (let i = 0; i < n; i++) this.fly(names[Math.floor(Math.random() * names.length)], { ...o, x: x + rnd(-8, 8), y: y + rnd(-4, 4), vx: rnd(-1, 1) * (o.side ?? 50), vy: -rnd(.45, 1) * (o.up ?? 90), rot: rnd(0, 6.3), vr: rnd(-6, 6), life: (o.life ?? .7) * rnd(.8, 1.2), size: o.size ? o.size * rnd(.75, 1.2) : undefined });
  }
  dig(x: number, y: number) { this.burst(['fx_clod1', 'fx_clod2'], x, y, 7, { x, y, up: 130, side: 70, g: 420, life: .6, size: 7, ground: y + 14 }); this.dust(x, y, 3); }
  dust(x: number, y: number, n = 2) { for (let i = 0; i < n; i++) this.fly(Math.random() < .5 ? 'fx_dust1' : 'fx_dust2', { x: x + rnd(-14, 14), y: y + rnd(-3, 5), vx: rnd(-12, 12), vy: rnd(-16, -4), life: rnd(.5, .9), size: rnd(12, 20), grow: .9, alpha: .5, rot: rnd(0, 6) }); }
  water(x: number, y: number) {
    for (let i = 0; i < 9; i++) this.fly('fx_drop', { x: x + rnd(-22, 22), y: y - rnd(26, 44), vy: rnd(60, 120), g: 260, life: .5, size: rnd(5, 8), alpha: .9, delay: rnd(0, .25), ground: y + rnd(-6, 10), end: (a, b) => { if (Math.random() < .6) this.fly(Math.random() < .5 ? 'fx_splash1' : 'fx_splash2', { x: a, y: b, life: .28, size: 9, grow: .7, alpha: .8 }); } });
  }
  sow(x: number, y: number, gold = false) { for (let i = 0; i < 8; i++) this.fly(gold ? 'fx_spark' : 'fx_seed', { x: x + rnd(-6, 6), y: y - rnd(18, 30), vx: rnd(-55, 55), vy: rnd(-40, 10), g: 330, life: gold ? .8 : .55, size: gold ? rnd(6, 10) : 4, ground: y + rnd(-6, 10), delay: rnd(0, .1), add: gold }); }
  harvest(x: number, y: number) { this.burst(['fx_leaf1', 'fx_leaf2'], x, y - 14, 6, { x, y, up: 100, side: 75, g: 200, drag: 1.2, life: .9, size: 9 }); this.twinkle(x, y - 20, 3); }
  twinkle(x: number, y: number, n = 1, r = 20) { for (let i = 0; i < n; i++) this.fly('fx_star', { x: x + rnd(-r, r), y: y + rnd(-r, r) * .7, life: rnd(.5, .9), size: rnd(7, 12), vr: rnd(-2, 2), add: true, delay: rnd(0, .3), alpha: .9 }); }
  /** Крупинки пыльцы с цветка. */
  pollen(x: number, y: number, n = 3) { for (let i = 0; i < n; i++) this.fly('fx_spark', { x: x + rnd(-4, 4), y: y + rnd(-2, 4), vx: rnd(-9, 9), vy: rnd(-3, 9), g: 16, life: rnd(.7, 1.4), size: rnd(4, 7), tint: 0xffcf45, add: true, delay: rnd(0, .2), wind: 8 }); }
  love(x: number, y: number, n = 4) { for (let i = 0; i < n; i++) this.fly('fx_heart', { x: x + rnd(-14, 14), y: y - rnd(0, 14), vx: rnd(-8, 8), vy: rnd(-46, -28), life: rnd(.9, 1.4), size: rnd(9, 14), delay: rnd(0, .4), wind: 10 }); }
  poof(x: number, y: number) { for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; this.fly(i % 2 ? 'fx_dust1' : 'fx_smoke1', { x: x + Math.cos(a) * 16, y: y + Math.sin(a) * 8, vx: Math.cos(a) * 46, vy: Math.sin(a) * 22 - 8, drag: 3, life: rnd(.5, .75), size: rnd(16, 24), grow: .6, alpha: .65, rot: rnd(0, 6) }); } }
  smoke(x: number, y: number, dark = false) { for (let i = 0; i < (dark ? 1 : 2); i++) this.fly('puff', { x: x + rnd(-3, 3), y: y + rnd(-3, 3), vx: rnd(-3, 3), vy: rnd(-22, -15), life: rnd(2.8, 4.4), size: rnd(13, 21), grow: 2.4, alpha: dark ? .3 : .34, wind: 30, tint: dark ? 0xd6d2dc : 0xf6f3f7 }); }
  party(x: number, y: number, n = 40) { for (let i = 0; i < n; i++) this.fly(`fx_confetti${1 + i % 3}`, { x: x + rnd(-40, 40), y, vx: rnd(-190, 190), vy: rnd(-430, -190), g: 420, drag: .9, life: rnd(1.4, 2.4), size: rnd(8, 13), rot: rnd(0, 6), vr: rnd(-9, 9) }); }
}
