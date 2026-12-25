// Погода: снег, дождь, листопад и лепестки. На ферму влияет только дождь: он поливает грядки, правилам об этом говорит World.tick.
import { Container, Sprite, type Texture } from 'pixi.js';
import type { Art } from './assets.ts';
import type { Season } from '../shared/season.ts';

export type Sky = 'clear' | 'snow' | 'rain' | 'leaves' | 'petals';
interface Drop { s: Sprite; u: number; v: number; z: number; ph: number; k: number; spin: number }
const SLOT = 240;                                              // погода меняется раз в четыре минуты
const chance = (n: number) => { let h = Math.imul(n ^ 0x5bd1e995, 0x27d4eb2d); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
/** Какая погода в эту минуту: у всех игроков одинаковая, потому что зависит только от времени. */
export function skyAt(season: Season, sec: number): Sky {
  const n = Math.floor(sec / SLOT), c = chance(n * 7 + 3);
  if (season === 'winter') return c < .78 ? 'snow' : 'clear';
  if (season === 'autumn') return c < .26 ? 'rain' : c < .9 ? 'leaves' : 'clear';
  if (season === 'spring') return c < .16 ? 'rain' : c < .75 ? 'petals' : 'clear';
  return c < .07 ? 'rain' : 'clear';
}
const COUNT = { clear: 0, snow: 150, rain: 170, leaves: 26, petals: 22 };

export class Weather {
  box = new Container();
  now: Sky = 'clear';
  /** Насколько пасмурно, 0..1: свет становится мягче и серее. */
  gloom = 0;
  rich = 1;
  force: Sky | null = null;                                    // для проверки
  private art: Art; private flake: Texture; private streak: Texture;
  private list: Drop[] = [];
  private power = 0;
  constructor(art: Art, flake: Texture, streak: Texture) { this.art = art; this.flake = flake; this.streak = streak; this.box.eventMode = 'none'; }

  private tex(d: Drop): [Texture, number] {
    const own = (n: string, size: number): [Texture, number] | null => { const r = this.art.has(n) ? this.art.rec(n)! : null, t = r && this.art.real(n, r, false); return t ? [t, size / Math.max(t.frame.width, t.frame.height)] : null; };
    if (this.now === 'rain') return [this.streak, 1];
    if (this.now === 'leaves') return own(['fx_leaf_birch', 'fx_leaf_maple', 'fx_leaf_oak', 'fx_leaf_rowan'][d.k % 4], 15) ?? own('fx_leaf2', 12) ?? [this.flake, .1];
    if (this.now === 'petals') return own(d.k % 2 ? 'fx_petal1' : 'fx_petal2', 9) ?? [this.flake, .1];
    return d.k % 5 === 0 ? own('fx_flake' + (1 + d.k / 5 % 4), 11) ?? [this.flake, .16] : [this.flake, .16];
  }
  /** Сила дождя, 0..1. */
  get wet() { return this.now === 'rain' ? this.power : 0; }
  private fill() {
    const n = Math.round(COUNT[this.now] * this.rich);
    while (this.list.length > n) this.list.pop()!.s.destroy();
    while (this.list.length < n) { const s = new Sprite(this.flake), i = this.list.length; s.anchor.set(.5); this.box.addChild(s); this.list.push({ s, u: Math.random(), v: Math.random(), z: .35 + .65 * Math.random(), ph: Math.random() * 6.3, k: i, spin: Math.random() * 2 - 1 }); }
  }
  /** Экран W на H, камера в точке мира (cx, cy) с увеличением zoom: частички чуть отстают от неё, и кажется, что они в воздухе. */
  tick(dt: number, t: number, now: number, season: Season, W: number, H: number, cx: number, cy: number, zoom: number, wind: number, splash: () => void) {
    const want = this.force ?? skyAt(season, now);
    if (want !== this.now) { this.power = Math.max(0, this.power - dt / 3); if (!this.power) { this.now = want; this.fill(); } } else { this.power = Math.min(1, this.power + dt / 6); if (this.list.length !== Math.round(COUNT[this.now] * this.rich)) this.fill(); }
    this.gloom += ((this.now === 'rain' ? .8 * this.power : this.now === 'snow' ? .3 * this.power : 0) - this.gloom) * Math.min(1, dt * .8);
    this.box.scale.set(1 / zoom); this.box.position.set(cx - W / 2 / zoom, cy - H / 2 / zoom);
    if (!this.list.length) return;
    const P = 70, w = W + P * 2, h = H + P * 2, rain = this.now === 'rain', snow = this.now === 'snow', mod = (a: number, b: number) => ((a % b) + b) % b, big = Math.min(1.25, Math.max(.8, zoom));
    for (const d of this.list) {
      const { s, z } = d, fall = rain ? 1150 : snow ? 46 : 38, side = rain ? 150 : snow ? 20 + wind * 60 : 30 + wind * 90;
      d.v += fall * (.6 + .4 * z) * dt / h; d.u += (side * z + (rain ? 0 : Math.sin(t * (.7 + .5 * z) + d.ph) * (snow ? 14 : 26))) * dt / w;
      if (d.v > 1) { d.v -= 1; d.u = Math.random(); }
      const [tex, k] = this.tex(d);
      if (s.texture !== tex) s.texture = tex;
      s.position.set(mod(d.u * w - cx * zoom * z * .8, w) - P, mod(d.v * h - cy * zoom * z * .8, h) - P);
      s.alpha = this.power * (rain ? .16 + .24 * z : .35 + .6 * z);
      if (rain) { s.rotation = -.13; s.scale.set(.5 + z * .4, .5 + z * .7); } else { s.rotation = snow ? t * d.spin * .5 : Math.sin(t * 1.4 + d.ph) * 1.1 + d.ph; const f = snow ? 1 : .45 + .55 * Math.abs(Math.cos(t * 1.7 + d.ph)); s.scale.set(k * (.45 + z * .75) * big, k * (.45 + z * .75) * big * f); }
    }
    if (rain && Math.random() < dt * 26 * this.power * this.rich) splash();
  }
}
