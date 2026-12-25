// Картинки одежды, причёсок и лиц: что уже нарисовано, загрузка по одной и покраска.
import { MUST, paintOf, slotKind, type Doll, type Paint, type Wear } from '../shared/wear.ts';
import { heavy } from './net.ts';
import type { View } from './rig.ts';

/** Место вещи: x, y, w, h в файле, потом x, y, w, h на клетке 320 на 320. У вещей без манекена вместо клетки точка привязки. */
type Spot = [number, number, number, number, number, number, number, number];
type Entry = [file: string, front: Spot | null, back: Spot | null];
/** Крашеная вещь и её место на клетке. */
export interface Cut { pic: HTMLCanvasElement; x: number; y: number; w: number; h: number }

type RGB = [number, number, number];
const clip = (v: number) => v < 0 ? 0 : v > 1 ? 1 : v;
export const rgbOf = (c: string): RGB => [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16) / 255) as RGB;
/** Холст, из которого часто читают: он живёт в памяти, а не на видеокарте. */
export function sheet(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  const g = c.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high';
  return [c, g];
}

/** Обычная яркость серого, которым рисуют вещи под покраску: #C8C8C8. */
const GREY = 200 / 255, SHADE: RGB = [.6, .5, .58];
/** Яркость l (1 - обычный свет) становится цветом c: тень теплее и гуще, а свет мягче. */
const ramp = (l: number, c: number, i: number) => l < 1 ? c * (SHADE[i] + (1 - SHADE[i]) * clip((l - .42) / .58)) : c + (1 - c) * clip((l - 1) / .25) * .55;
const smooth = (t: number) => { t = clip(t); return t * t * (3 - 2 * t); };

/** Главный цвет вещи, нарисованной сразу в цвете: самый частый, но не белый и не контур. */
function chief(d: Uint8ClampedArray): RGB {
  const n = new Float32Array(4096), sum = new Float32Array(4096 * 3);
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 200) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b), k = (r >> 4) << 8 | (g >> 4) << 4 | b >> 4, w = (hi < 60 ? .3 : 1) * (.35 + (hi - lo) / Math.max(1, hi));
    n[k] += w; sum[k * 3] += r * w; sum[k * 3 + 1] += g * w; sum[k * 3 + 2] += b * w;
  }
  let best = 0;
  for (let k = 0; k < 4096; k++) if (n[k] > n[best]) best = k;
  const s = [0, 0, 0]; let m = 0;
  for (const dr of [-1, 0, 1]) for (const dg of [-1, 0, 1]) for (const db of [-1, 0, 1]) {
    const r = (best >> 8) + dr, g = (best >> 4 & 15) + dg, b = (best & 15) + db;
    if (r < 0 || g < 0 || b < 0 || r > 15 || g > 15 || b > 15) continue;
    const k = r << 8 | g << 4 | b; m += n[k]; for (let i = 0; i < 3; i++) s[i] += sum[k * 3 + i];
  }
  return m ? s.map(v => v / m / 255) as RGB : [.7, .7, .7];
}
const hue = (r: number, g: number, b: number) => Math.atan2(1.7320508 * (g - b), 2 * r - g - b);

/** Красит картинку на месте. lash - цвет ресниц у глаз, lids - у глаз есть веки: они прозрачной тенью ложатся на кожу и цвет ресниц не берут. */
export function dye(px: ImageData, paint: Paint, color: string, lash = '', lids = false) {
  const d = px.data, c = rgbOf(color || 'ffffff'), out = (i: number, r: number, g: number, b: number) => { d[i] = r * 255 + .5; d[i + 1] = g * 255 + .5; d[i + 2] = b * 255 + .5; };
  if (paint === 'i') {
    const e = lash ? rgbOf(lash) : null;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, k = clip((g - Math.max(r, b)) / Math.max(g, .05) * 2.2), l = g / .62, q = [r, g, b];
      if (k > 0) for (let j = 0; j < 3; j++) q[j] = q[j] * (1 - k) + (l < 1 ? c[j] * l : c[j] + (1 - c[j]) * clip((l - 1) / .6) * .55) * k;
      const lum = (r + g + b) / 3, milk = clip((lum - .62) / .14) * clip((Math.min(r, g) - b) * 9) * .72;
      if (milk > 0) { const y = Math.min(1, lum * 1.05); q[0] += (y - q[0]) * milk; q[1] += (y * .975 - q[1]) * milk; q[2] += (y * .92 - q[2]) * milk; }      // белки чуть зелёные от радужки: возвращаем им белый
      if (e) {                                                       // тёмное и тёплое - это ресницы и обводка глаз
        const m = clip((.62 - lum) / .16) * clip((r - g) * 6 + .15) * (1 - k) * (lids ? clip((d[i + 3] - 130) / 60) : 1);
        if (m > 0) for (let j = 0; j < 3; j++) q[j] = q[j] * (1 - m) + clip(e[j] * (.62 + lum * 1.15)) * m;
      }
      out(i, q[0], q[1], q[2]);
    }
  } else if (paint === '=') {                                        // картинка своего цвета: меняем главный цвет, а узор и пуговицы не трогаем
    if (!color) return;
    const [mr, mg, mb] = chief(d), hi = Math.max(mr, mg, mb), sat = (hi - Math.min(mr, mg, mb)) / Math.max(hi, .05), h = hue(mr, mg, mb), base = Math.max(.08, mr * .3 + mg * .55 + mb * .15), vivid = sat > .2;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, top = Math.max(r, g, b), s = (top - Math.min(r, g, b)) / Math.max(top, .05), l = r * .3 + g * .55 + b * .15;
      let m: number;
      if (vivid) { const a = Math.abs(hue(r, g, b) - h), away = Math.min(a, 6.2831853 - a); m = (1 - smooth((away - .32) / .3)) * smooth((s - .06) / Math.max(.08, sat * .45)); } else m = (1 - smooth((s - .2) / .16)) * (1 - smooth((Math.abs(l - base) - .2) / .16));
      if (m <= 0) continue;
      const q = l / base;
      out(i, r + (ramp(q, c[0], 0) - r) * m, g + (ramp(q, c[1], 1) - g) * m, b + (ramp(q, c[2], 2) - b) * m);
    }
  } else for (let i = 0; i < d.length; i += 4) {                     // серое красится целиком, а цветная отделка остаётся
    if (!d[i + 3]) continue;
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, top = Math.max(r, g, b), m = 1 - smooth(((top - Math.min(r, g, b)) / Math.max(top, .1) - .12) / .12), l = (r + g + b) / 3 / GREY;
    if (m > 0) out(i, r + (ramp(l, c[0], 0) - r) * m, g + (ramp(l, c[1], 1) - g) * m, b + (ramp(l, c[2], 2) - b) * m);
  }
}

/** Глаза с веками. */
const LIDS = new Set(['eyes/sleepy', 'eyes/tired']);

/** Через сколько миллисекунд пробовать ещё раз, если картинка не загрузилась. Последнее число повторяется, пока она не придёт. */
const AGAIN = [300, 1000, 2000, 3000, 5000, 10000, 30000];

/** Без этого человека не показываем: он вышел бы без тела или без лица. */
const CORE = new RegExp(`^(${MUST.join('|')})/`);

/** Картинки вещей: список приходит с сервера, сами картинки грузятся по одной, когда понадобились. */
export class Closet {
  /** Растёт, когда сменился список вещей или догрузилась картинка, без которой уже обошлись: по нему куклы понимают, что пора собраться заново. */
  turn = 0;
  private v = ''; private items: Record<string, Entry> = {};
  private subs = new Set<() => void>();
  private pics = new Map<string, HTMLImageElement>(); private wait = new Map<string, Promise<void>>(); private live = new Set<string>();
  private lost = new Set<string>(); private soon = 0;                      // картинки, которых уже не ждём, и часы, по которым всех переоденем, когда они всё-таки придут
  private cuts = new Map<string, Cut | null>();
  private asked = new WeakMap<HTMLCanvasElement, string>();

  /** Сервер сказал, какая подпись у нынешнего списка. Пусто - одежды ещё нет. */
  async load(v: string) {
    if (!v || v === this.v) return;
    const old = this.v; this.v = v;
    try {
      const r = await fetch(`/art/wear.json?v=${v}`);
      if (!r.ok) throw new Error(`wear.json: ${r.status}`);
      const d = await r.json() as { v: string; items: Record<string, Entry> };
      if (this.v !== v) return;
      this.items = d.items; this.full = Object.keys(d.items).length > 0; this.cuts.clear(); this.turn++;
      this.live = new Set(Object.values(d.items).map(q => q[0]));
      for (const m of [this.pics, this.lost]) for (const f of [...m.keys()]) if (!this.live.has(f)) m.delete(f);
      this.again();
    } catch (e) { if (this.v === v) { this.v = old; console.warn('список одежды', e); setTimeout(() => { if (this.v === old) this.load(v); }, 8000); } }
  }
  /** Список вещей уже пришёл. */
  get open() { return this.full; }
  private full = false;
  /** Нарисована ли вещь. */
  has(w: { key: string }): boolean { return w.key in this.items; }
  /** Позвать, когда появились новые картинки. Возвращает отписку. */
  onChange(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  /** Нарисовать всё заново: видеокарту сбросило, и холсты опустели. */
  again() { for (const f of this.subs) f(); }

  /** Загружены ли картинки этих вещей. Ненарисованные не ждём. Вещь, которая никак не грузится, пропускаем: придёт позже. Но без кожи, глаз, рта и домашнего человека не показываем. */
  ready(keys: string[]) { return keys.every(k => { const e = this.items[k]; return !e || this.pics.has(e[0]) || !this.soon && this.lost.has(e[0]) && !CORE.test(k); }); }
  /** Застряла картинка, без которой человека не показать: пока выйдет прежний фермер. */
  stuck(keys: string[]) { return keys.some(k => CORE.test(k) && this.lost.has(this.items[k]?.[0])); }
  /** Загружает картинки вещей. Не дождались одной - остальные всё равно покажем. */
  async need(keys: string[]) { await Promise.all(keys.map(k => this.items[k] ? this.fetch(this.items[k][0]) : undefined)); }
  private fetch(file: string): Promise<void> {
    if (this.pics.has(file) || this.lost.has(file)) return Promise.resolve();
    let p = this.wait.get(file);
    if (!p) this.wait.set(file, p = new Promise(done => this.bring(file, 0, () => { this.wait.delete(file); done(); })));
    return p;
  }
  /** Одна попытка загрузить картинку. После третьей неудачи её перестают ждать, а сами попытки идут дальше, всё реже. */
  private bring(file: string, n: number, done: () => void) {
    const im = new Image();
    heavy(() => { im.src = '/art/wear/' + file; return im.decode(); }).then(() => {
      this.pics.set(file, im); done();
      if (this.lost.delete(file)) { clearTimeout(this.soon); this.soon = window.setTimeout(() => { this.soon = 0; this.turn++; this.again(); }, 250); }      // кого-то уже одели без неё
    }, () => {
      if (n === 2 && this.live.has(file)) this.lost.add(file);
      if (n >= 2 || !this.live.has(file)) done();
      if (this.live.has(file)) setTimeout(() => this.bring(file, n + 1, done), AGAIN[Math.min(n, AGAIN.length - 1)]);
    });
  }
  /** Какие стороны у вещи нарисованы. */
  sides(key: string): [front: boolean, back: boolean] { const e = this.items[key]; return e ? [!!e[1], !!e[2]] : [false, false]; }
  /** Вещь с нужной стороны нужным цветом. null - с этой стороны её не видно или картинка ещё не пришла. */
  cut(key: string, view: View, paint: Paint, color = '', lash = ''): Cut | null {
    const e = this.items[key], s = e?.[view === 'f' ? 1 : 2], im = e && this.pics.get(e[0]);
    if (!s || !im) return null;
    const id = `${key}${view}${color}${paint === 'i' ? lash : ''}`, old = this.cuts.get(id);
    if (old) { this.cuts.delete(id); this.cuts.set(id, old); return old; }
    const [pic, g] = sheet(s[2], s[3]); g.drawImage(im, s[0], s[1], s[2], s[3], 0, 0, s[2], s[3]);
    if (paint !== '=' || color) { const px = g.getImageData(0, 0, pic.width, pic.height); dye(px, paint, color, lash, LIDS.has(key)); g.putImageData(px, 0, 0); }
    const c = { pic, x: s[4], y: s[5], w: s[6], h: s[7] };
    this.cuts.set(id, c);
    if (this.cuts.size > 220) this.cuts.delete(this.cuts.keys().next().value!);
    return c;
  }

  /** Вещь по центру холста нужным цветом. Ненарисованная - размытым пятном её цвета. */
  draw(canvas: HTMLCanvasElement, w: Wear, d: Doll, color?: string) {
    const ink = color || paintOf(d, w, ''), lash = w.slot === 'eyes' ? d.lash ?? '' : '', job = w.key + ink + lash + this.turn;
    this.asked.set(canvas, job);
    const [front, back] = this.sides(w.key), view: View = back && (!front || w.slot === 'back' || w.slot === 'tail') ? 'b' : 'f';
    const paint = () => {
      const c = this.cut(w.key, view, w.paint, ink, lash);
      if (!c) return false;
      const g = canvas.getContext('2d')!, W = canvas.width, H = canvas.height, k = Math.min(W * .9 / c.w, H * .9 / c.h, W / (slotKind(w.slot) === 'face' ? 34 : 60));       // мелочь не раздуваем на всю плитку
      g.clearRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(c.pic, (W - c.w * k) / 2, (H - c.h * k) / 2, c.w * k, c.h * k);
      return true;
    };
    if (this.ready([w.key]) && paint()) return;
    blur(canvas, ink || 'c9b79c');
    if (this.has(w)) this.need([w.key]).then(() => { if (this.asked.get(canvas) === job) paint(); });
  }
}
/** Размытое пятно вместо картинки, которой ещё нет. */
function blur(canvas: HTMLCanvasElement, color: string) {
  const g = canvas.getContext('2d')!, W = canvas.width, H = canvas.height, r = Math.min(W, H) * .36, c = '#' + color, q = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, r);
  q.addColorStop(0, c); q.addColorStop(.45, c + 'b0'); q.addColorStop(1, c + '00'); g.clearRect(0, 0, W, H); g.fillStyle = q; g.fillRect(0, 0, W, H);
}
