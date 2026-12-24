// Картинки: атласы грузятся по группам и по необходимости, до этого видны крошечные превью.
import { Assets, Rectangle, Sprite, Texture, type TextureSource } from 'pixi.js';
import { h } from './dom.ts';

type Rect = [number, number, number, number];
/** s - размер в игре, o - точка опоры от левого верхнего угла, f - место в атласе, p - место в превью; остальное есть не у всех. */
export interface Rec { page: number; s: [number, number]; o: [number, number]; f: Rect; p: Rect; tip?: [number, number]; crown?: number; spots?: [number, number][] }
type Raw = [number, number, number, number, number, number, number, number, number, number, Partial<Rec>?];
export interface Manifest {
  v: string; hi: number; pages: [hi: string, lo: string, w: number, h: number][]; sprites: Record<string, Raw>;
  preview: [string, number, number, Rect[]]; images: Record<string, [string, number, number]>; cover?: string; lawns: Record<string, string>; skies: Record<string, string[]>; lands: Record<string, string>;
}
interface Page { file: string; state: 'wait' | 'load' | 'ready'; src?: TextureSource; tex: Map<string, Texture>; live: Set<Pic>; used: number; px: number }

const nav = navigator as Navigator & { deviceMemory?: number };
/** Слабое ли устройство: меньше точек, частиц и мелочей. */
export const weak = (nav.deviceMemory || 8) < 4 || (nav.hardwareConcurrency || 8) < 4;

export class Art {
  man!: Manifest;
  q: 'hi' | 'lo' = devicePixelRatio >= 1.75 && !weak ? 'hi' : 'lo';
  private pages = new Map<string, Page>();        // по имени файла
  private line: Page[] = [];
  private running = 0;
  private pvSrc: TextureSource | null = null;
  private pv = new Map<string, Texture>();
  readonly pending = new Set<Pic>();              // показывают превью и мерцают
  onFade: (p: Pic, old: Texture) => void = () => {};
  needed = 0; done = 0;                           // для ростка-индикатора
  private missing = new Set<string>();
  private recs = new Map<string, Rec>();
  private counts = new Map<string, number>();
  /** Каких атласов сейчас точно не понадобится: не докачиваем их заранее. */
  skip: (file: string) => boolean = () => false;

  async start(v: string) {
    this.man = await this.fetchMan(v);
    const src = (await Assets.load<Texture>({ src: '/art/' + this.man.preview[0], data: { scaleMode: 'linear' } })).source;
    this.pvSrc = src;
    this.shape(src);
  }
  private mask: ImageData | null = null;
  private shape(src: TextureSource) {
    const c = document.createElement('canvas');
    c.width = src.pixelWidth; c.height = src.pixelHeight;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    try { g.drawImage(src.resource as CanvasImageSource, 0, 0); this.mask = g.getImageData(0, 0, c.width, c.height); } catch { this.mask = null; }
  }
  /** Непрозрачна ли картинка в точке (dx, dy) от опоры. Смотрим по крошечному превью: для пальца и мыши точности хватает. */
  solid(p: { rec?: Rec; dir: number; kx: number; ky: number }, dx: number, dy: number, pad = 0): boolean {
    const r = p.rec;
    if (!r) return false;
    const u = dx * p.dir / p.kx + r.o[0], v = dy / p.ky + r.o[1];
    if (u < -pad || v < -pad || u > r.s[0] + pad || v > r.s[1] + pad) return false;
    if (!this.mask) return true;
    const [x, y, w, h] = r.p, i = Math.max(0, Math.min(w - 1, Math.floor(u / r.s[0] * w))), j = Math.max(0, Math.min(h - 1, Math.floor(v / r.s[1] * h)));
    return this.mask.data[((y + j) * this.mask.width + x + i) * 4 + 3] > 80;
  }
  private async fetchMan(v: string): Promise<Manifest> {
    const r = await fetch(`/art/manifest-${v}.json`);
    if (!r.ok) throw new Error('нет описания картинок');
    return r.json();
  }
  /** Служба нарезки собрала новые картинки: показываем их без перезагрузки страницы. */
  async reload(v: string) {
    if (!this.man || v === this.man.v) return false;
    const man = await this.fetchMan(v), pv = (await Assets.load<Texture>({ src: '/art/' + man.preview[0], data: { scaleMode: 'linear' } })).source;
    this.man = man; this.pvSrc = pv; this.pv.clear(); this.shape(pv); this.recs.clear(); this.counts.clear(); this.missing.clear();
    const all = [...this.pages.values()].flatMap(p => [...p.live]).concat([...this.pending]);
    for (const p of new Set(all)) p.renew();
    for (const el of document.querySelectorAll<HTMLElement>('[data-ic]')) paint(this, el);
    return true;
  }

  rec(name: string): Rec | undefined {
    let r = this.recs.get(name);
    if (r) return r;
    const m = this.man.sprites[name];
    if (!m) { if (!this.missing.has(name)) { this.missing.add(name); console.warn('нет картинки', name); } return undefined; }
    r = { page: m[0], s: [m[1], m[2]], o: [m[3], m[4]], f: [m[5], m[6], m[7], m[8]], p: this.man.preview[3][m[9]], ...m[10] };
    this.recs.set(name, r);
    return r;
  }
  has(name: string) { return name in this.man.sprites; }
  /** Сколько кадров в движении: farmer_walk_f1, farmer_walk_f2 и так далее. */
  count(prefix: string, end = ''): number {
    const key = prefix + '*' + end;
    let n = this.counts.get(key);
    if (n === undefined) { n = 0; while (this.has(prefix + (n + 1) + end)) n++; this.counts.set(key, n); }
    return n;
  }
  /** Кадр движения по доле 0..1. Работает с любым числом кадров, поэтому старые и новые листы можно мешать. */
  frame(prefix: string, u: number, end = ''): string { const n = this.count(prefix, end) || 1; return prefix + (1 + Math.min(n - 1, Math.floor((u - Math.floor(u)) * n))) + end; }
  file(r: Rec) { return this.man.pages[r.page][this.q === 'hi' ? 0 : 1]; }
  /** Во сколько раз атлас меньше, чем записано в описании. */
  private get half() { return this.q === 'hi' ? 1 : .5; }
  private page(r: Rec): Page {
    const file = this.file(r);
    let p = this.pages.get(file);
    if (!p) { const [, , w, hh] = this.man.pages[r.page]; p = { file, state: 'wait', tex: new Map(), live: new Set(), used: 0, px: w * hh * this.half ** 2 }; this.pages.set(file, p); }
    return p;
  }
  /** Настоящая картинка, если её атлас уже загружен; иначе ставит атлас в очередь. */
  real(name: string, r: Rec, urgent = true): Texture | null {
    const p = this.page(r);
    p.used = performance.now();
    if (p.state !== 'ready') { this.ask(p, urgent); return null; }
    let t = p.tex.get(name);
    if (!t) { const f = r.f, k = this.half; t = new Texture({ source: p.src!, frame: new Rectangle(f[0] * k, f[1] * k, f[2] * k, f[3] * k) }); p.tex.set(name, t); }
    return t;
  }
  preview(name: string, r: Rec): Texture {
    let t = this.pv.get(name);
    if (!t) { t = new Texture({ source: this.pvSrc!, frame: new Rectangle(r.p[0], r.p[1], r.p[2], r.p[3]) }); this.pv.set(name, t); }
    return t;
  }
  bind(pic: Pic, r: Rec) { this.page(r).live.add(pic); }
  unbind(pic: Pic, r: Rec, file: string) { this.pages.get(file)?.live.delete(pic); void r; }

  private ask(p: Page, urgent: boolean) {
    if (p.state === 'load') return;
    const i = this.line.indexOf(p);
    if (i < 0) { this.needed++; if (urgent) this.line.unshift(p); else this.line.push(p); } else if (urgent && i > 0) { this.line.splice(i, 1); this.line.unshift(p); }
    this.pump();
  }
  private pump() {
    while (this.running < 6 && this.line.length) {
      const p = this.line.shift()!;
      p.state = 'load';
      this.running++;
      this.load(p).catch(e => { console.warn('не загрузилось', p.file, e); p.state = 'wait'; this.needed--; setTimeout(() => { if (p.live.size) this.ask(p, false); }, 3000); })
        .finally(() => { this.running--; this.pump(); });
    }
  }
  private async load(p: Page) {
    const t = await Assets.load<Texture>({ src: '/art/' + p.file, data: { autoGenerateMipmaps: true, scaleMode: 'linear' } });
    p.src = t.source; p.state = 'ready'; p.used = performance.now();
    this.done++;
    for (const pic of [...p.live]) pic.arrive();
  }
  /** Освобождает память видеокарты от атласов, которые давно не нужны. */
  gc() {
    const now = performance.now(), limit = (this.q === 'hi' ? 60 : 24) * 1e6;
    let sum = 0;
    const idle: Page[] = [];
    for (const p of this.pages.values()) if (p.state === 'ready') { sum += p.px; if (!p.live.size && now - p.used > 40000) idle.push(p); }
    idle.sort((a, b) => a.used - b.used);
    for (const p of idle) {
      if (sum < limit) break;
      sum -= p.px;
      p.tex.forEach(t => t.destroy());
      p.tex.clear();
      Assets.unload('/art/' + p.file);
      this.pages.delete(p.file);
    }
  }
  /** Докачивает остальное в кэш браузера, когда всё нужное уже на экране. */
  async prefetch() {
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    for (const f of this.man.pages.map(p => p[this.q === 'hi' ? 0 : 1])) {
      if (this.skip(f) || this.pages.get(f)?.state === 'ready') continue;
      while (this.running || document.hidden) await new Promise(r => setTimeout(r, 700));
      try { await (await fetch('/art/' + f, { priority: 'low' } as RequestInit)).arrayBuffer(); } catch { return; }
    }
  }
  image(k: string) { const i = this.man.images[k]; return i ? '/art/' + i[0] : ''; }
}

/** Спрайт из атласа. Опора в «ногах», размер в единицах игры, до загрузки показывает размытое превью. */
export class Pic extends Sprite {
  art: Art;
  id = '';
  rec: Rec | undefined;
  isReal = false;
  dir = 1;            // -1: зеркально
  kx = 1; ky = 1;     // добавочный масштаб: пружинка, дыхание
  fade = 1;           // проявление после загрузки
  base = 1;           // своя прозрачность
  private file = '';
  constructor(art: Art, id = '') { super(Texture.EMPTY); this.art = art; if (id) this.show(id); }

  show(id: string) {
    if (id === this.id) return;
    if (this.rec) this.art.unbind(this, this.rec, this.file);
    this.id = id;
    this.rec = id ? this.art.rec(id) : undefined;
    if (!this.rec) { this.texture = Texture.EMPTY; this.isReal = true; this.art.pending.delete(this); return; }
    this.file = this.art.file(this.rec);
    this.art.bind(this, this.rec);
    const t = this.art.real(id, this.rec);
    if (t) { this.isReal = true; this.art.pending.delete(this); this.put(t); } else { this.isReal = false; this.art.pending.add(this); this.put(this.art.preview(id, this.rec)); }
  }
  private put(t: Texture) {
    this.texture = t;
    const r = this.rec!;
    this.anchor.set(r.o[0] / r.s[0], r.o[1] / r.s[1]);
    this.fit();
  }
  /** Пересчитывает масштаб после смены dir, kx или ky. */
  fit() {
    const r = this.rec;
    if (r) this.scale.set(r.s[0] / this.texture.frame.width * this.kx * this.dir, r.s[1] / this.texture.frame.height * this.ky);
  }
  arrive() {
    if (this.isReal || !this.rec || this.destroyed) return;
    const t = this.art.real(this.id, this.rec);
    if (!t) return;
    const old = this.texture;
    this.isReal = true;
    this.art.pending.delete(this);
    this.put(t);
    this.alpha = this.base;
    this.art.onFade(this, old);
  }
  renew() { const id = this.id; this.id = ''; this.show(id); }
  override destroy() {
    if (this.destroyed) return;
    if (this.rec) this.art.unbind(this, this.rec, this.file);
    this.art.pending.delete(this);
    super.destroy();
  }
}

// ------------------------------------------------------------ те же картинки в обычной разметке
const loaded = new Map<string, Promise<void>>();
function ready(url: string): Promise<void> {
  let p = loaded.get(url);
  if (!p) { p = new Promise(ok => { const i = new Image(); i.onload = () => ok(); i.onerror = () => { loaded.delete(url); }; i.src = url; }); loaded.set(url, p); }
  return p;
}
const done = new Set<string>();
function back(el: HTMLElement, url: string, W: number, H: number, f: Rect, k: number, cls: string) {
  el.style.backgroundImage = `url(${url})`;
  el.style.backgroundSize = `${W * k}px ${H * k}px`;
  el.style.backgroundPosition = `${-f[0] * k}px ${-f[1] * k}px`;
  el.className = cls;
}
function paint(art: Art, el: HTMLElement) {
  const r = art.rec(el.dataset.ic!), size = +el.dataset.size!, inner = el.firstElementChild as HTMLElement;
  if (!r) return;
  const tall = el.dataset.tall ? +el.dataset.tall : size;
  const s = Math.min(size / r.s[0], tall / r.s[1]), w = r.s[0] * s, hh = r.s[1] * s;
  inner.style.width = w + 'px'; inner.style.height = hh + 'px';
  if (el.dataset.tint) inner.style.setProperty('--tint', el.dataset.tint);
  const [, , W, H] = art.man.pages[r.page], url = '/art/' + art.file(r), real = () => back(inner, url, W, H, r.f, w / r.f[2], done.has(url) ? 'real' : 'real new');
  if (done.has(url)) { real(); return; }
  back(inner, '/art/' + art.man.preview[0], art.man.preview[1], art.man.preview[2], r.p, w / r.p[2], 'pv');
  const id = el.dataset.ic;
  ready(url).then(() => { if (el.dataset.ic === id) real(); setTimeout(() => done.add(url), 400); });
}
/** Значок для окон и кнопок. size - сторона квадрата, в который он вписан. */
export function icon(art: Art, name: string, size: number, tall?: number): HTMLElement {
  const el = h('i', { class: 'ic', 'data-ic': name, 'data-size': size, 'data-tall': tall, style: `width:${size}px;height:${tall ?? size}px` }, h('b', {}));
  paint(art, el);
  return el;
}
export function setIcon(art: Art, el: HTMLElement, name: string) { if (el.dataset.ic !== name) { el.dataset.ic = name; paint(art, el); } }

/** Человек из слоёв (рубашка, комбинезон, волосы своего цвета) картинкой на canvas: для карточки игрока и «Стилиста». */
export async function portrait(art: Art, canvas: HTMLCanvasElement, name: string, look: { shirt: number[]; pants: number[]; hair: number[] } | null, crop?: (r: Rec) => Rect) {
  const r = art.rec(name);
  if (!r) return;
  const job = canvas.dataset.job = name + JSON.stringify(look);
  const file = (x: Rec) => '/art/' + art.man.pages[x.page][0];
  const img = async (x: Rec) => { const i = new Image(); i.src = file(x); await i.decode(); return i; };
  const layers: [Rec, number[] | null][] = [[r, null]];
  if (look) for (const k of ['pants', 'shirt', 'hair'] as const) { const n = `${name}~${k}`; if (art.has(n)) layers.push([art.rec(n)!, look[k]]); }
  const pics = await Promise.all(layers.map(l => img(l[0])));
  if (canvas.dataset.job !== job) return;
  const [cx, cy, cw, ch] = crop ? crop(r) : [0, 0, r.s[0], r.s[1]], W = canvas.width, H = canvas.height, k = Math.min(W / cw, H / ch), g = canvas.getContext('2d')!;
  g.clearRect(0, 0, W, H);
  const ox = (W - cw * k) / 2 - cx * k, oy = crop ? -cy * k : H - ch * k;
  g.imageSmoothingQuality = 'high';
  layers.forEach(([x, col], i) => {
    const f = x.f, dx = ox + (r.o[0] - x.o[0]) * k, dy = oy + (r.o[1] - x.o[1]) * k, dw = x.s[0] * k, dh = x.s[1] * k;
    if (!col) { g.drawImage(pics[i], ...f, dx, dy, dw, dh); return; }
    const t = document.createElement('canvas');
    t.width = Math.max(1, Math.ceil(dw)); t.height = Math.max(1, Math.ceil(dh));
    const c = t.getContext('2d')!;
    c.imageSmoothingQuality = 'high';
    c.drawImage(pics[i], ...f, 0, 0, t.width, t.height);
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = `rgb(${col.join(',')})`;
    c.fillRect(0, 0, t.width, t.height);
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(pics[i], ...f, 0, 0, t.width, t.height);
    g.drawImage(t, dx, dy, dw, dh);
  });
}
