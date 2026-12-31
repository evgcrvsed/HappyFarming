// Картинки: атласы грузятся по группам и по необходимости, до этого видны крошечные превью.
import { Assets, Rectangle, Sprite, Texture, type TextureSource } from 'pixi.js';
import { Closet } from './closet.ts';
import { h, wait, weak } from './dom.ts';
import { Goods } from './forge.ts';
import { heavy, LOADS } from './net.ts';

type Rect = [number, number, number, number];
/** s - размер в игре, o - точка опоры от левого верхнего угла, f - место в атласе, p - место в превью; остальное есть не у всех. */
export interface Rec { page: number; s: [number, number]; o: [number, number]; f: Rect; p: Rect; tip?: [number, number]; crown?: number; spots?: [number, number][] }
type Raw = [number, number, number, number, number, number, number, number, number, number, Partial<Rec>?];
export interface Manifest {
  v: string; hi: number; pages: [hi: string, lo: string, w: number, h: number][]; sprites: Record<string, Raw>;
  preview: [string, number, number, Rect[]]; images: Record<string, [string, number, number]>; cover?: string; lawns: Record<string, string>; skies: Record<string, string[]>; lands: Record<string, string>;
}
interface Page { file: string; k: number; state: 'wait' | 'load' | 'ready'; src?: TextureSource; tex: Map<string, Texture>; live: Set<Pic>; used: number; px: number }

export class Art {
  man!: Manifest;
  /** Какие картинки просит само устройство: крупные или лёгкие. */
  readonly own: 'hi' | 'lo' = devicePixelRatio >= 1.75 && !weak ? 'hi' : 'lo';
  /** Какие нужны сейчас: вблизи крупные и на обычном экране. */
  q = this.own;
  /** Одежда, причёски и лица: у них своё описание и свои файлы. */
  readonly closet = new Closet();
  private wares: Goods | null = null;
  /** Товары завода: пока художник их не нарисовал, картинки делает кузница. */
  get goods() { return this.wares ??= new Goods(this); }
  private pages = new Map<string, Page>();        // по имени файла
  private line: Page[] = [];
  private running = 0;
  private pvSrc: TextureSource | null = null;
  private pv = new Map<string, Texture>();
  readonly pending = new Set<Pic>();              // показывают превью и мерцают
  onFade: (p: Pic, old: Texture) => void = () => {};
  needed = 0; done = 0;                           // для ростка-индикатора
  private missing = new Set<string>();
  private turn = 0;
  private recs = new Map<string, Rec>();
  private counts = new Map<string, number>();
  /** Каких атласов сейчас точно не понадобится: не докачиваем их заранее. */
  skip: (file: string) => boolean = () => false;

  /** Описание картинок и крошечные превью. Связь моргнула или картинки как раз пересобирают: пробуем ещё. */
  async start(v: string) {
    for (let n = 0; ; n++) try {
      const man = await this.fetchMan(v), src = await this.small(man);
      this.man = man; this.pvSrc = src; this.shape(src);
      return;
    } catch (e) { if (n >= 4) throw e; await wait(500 + n * 900); }
  }
  private async small(man: Manifest) { return (await Assets.load<Texture>({ src: '/art/' + man.preview[0], data: { scaleMode: 'linear' } })).source; }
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
  /** Высота картинки над опорой в столбце dx: сюда садятся птицы. Превью крошечное, поэтому край ищем между его точками. */
  crest(p: { rec?: Rec; dir: number; kx: number; ky: number }, dx = 0): number {
    const r = p.rec, m = this.mask;
    if (!r || !m) return 0;
    const [x, y, w, h] = r.p, u = Math.max(0, Math.min(w - 1.001, (dx * p.dir / p.kx + r.o[0]) / r.s[0] * w - .5)), i = Math.floor(u), f = u - i;
    for (let j = 0, was = 0; j < h; j++) {
      const q = ((y + j) * m.width + x + i) * 4 + 3, a = m.data[q] * (1 - f) + (w > 1 ? m.data[q + 4] : 0) * f;
      if (a > 120) return (r.o[1] - (j - .5 + (120 - was) / (a - was)) / h * r.s[1]) * p.ky;
      was = a;
    }
    return 0;
  }
  private async fetchMan(v: string): Promise<Manifest> {
    const r = await fetch(`/art/manifest-${v}.json`);
    if (!r.ok) throw new Error('нет описания картинок');
    return r.json();
  }
  /** Служба нарезки собрала новые картинки: показываем их без перезагрузки страницы. */
  async reload(v: string) {
    if (!this.man || v === this.man.v) return false;
    const turn = ++this.turn, man = await this.fetchMan(v), pv = await this.small(man);
    if (turn !== this.turn || man.v === this.man.v) return false;            // пока грузилось, пришло ещё новее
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
    if (!m) { if (!this.missing.has(name)) { this.missing.add(name); if (!(name in DRAWN) && !name.startsWith('item_%')) console.warn('нет картинки', name); } return undefined; }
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
  file(r: Rec, q = this.q) { return this.man.pages[r.page][q === 'hi' ? 0 : 1]; }
  /** k - во сколько раз атлас меньше, чем записано в описании. */
  page(r: Rec): Page {
    const file = this.file(r);
    let p = this.pages.get(file);
    if (!p) { const [, , w, hh] = this.man.pages[r.page], k = this.q === 'hi' ? 1 : .5; p = { file, k, state: 'wait', tex: new Map(), live: new Set(), used: 0, px: w * hh * k * k }; this.pages.set(file, p); }
    return p;
  }
  /** Та же картинка другого размера, если она уже загружена: лучше, чем размытое превью. */
  spare(r: Rec): Page | undefined { const p = this.pages.get(this.file(r, this.q === 'hi' ? 'lo' : 'hi')); return p?.state === 'ready' ? p : undefined; }
  /** Есть ли картинка в памяти, хотя бы другого размера. */
  near(r: Rec) { return this.page(r).state === 'ready' || !!this.spare(r); }
  /** Эти картинки могут понадобиться в любой миг: грузим их заранее и не выгружаем. */
  hold(names: string[]) { for (const n of names) if (this.has(n)) { const p = this.page(this.rec(n)!); p.used = performance.now(); if (p.state === 'wait') this.ask(p, false); } }
  /** Настоящая картинка, если её атлас уже загружен; иначе ставит атлас в очередь. */
  real(name: string, r: Rec, urgent = true, p = this.page(r)): Texture | null {
    p.used = performance.now();
    if (p.state !== 'ready') { this.ask(p, urgent); return null; }
    let t = p.tex.get(name);
    if (!t) { const f = r.f, k = p.k; t = new Texture({ source: p.src!, frame: new Rectangle(f[0] * k, f[1] * k, f[2] * k, f[3] * k) }); p.tex.set(name, t); }
    return t;
  }
  /** Сменился нужный размер: меняем картинки, которые видны на экране. Остальные сменятся, когда покажутся. */
  match(see: (p: Pic) => boolean) {
    const k = this.q === 'hi' ? 1 : .5;
    for (const p of [...this.pages.values()]) if (p.k !== k) for (const pic of [...p.live]) if (see(pic)) pic.resize();
  }
  preview(name: string, r: Rec): Texture {
    let t = this.pv.get(name);
    if (!t) { t = new Texture({ source: this.pvSrc!, frame: new Rectangle(r.p[0], r.p[1], r.p[2], r.p[3]) }); this.pv.set(name, t); }
    return t;
  }

  private ask(p: Page, urgent: boolean) {
    if (p.state === 'load') return;
    const i = this.line.indexOf(p);
    if (i < 0) { this.needed++; if (urgent) this.line.unshift(p); else this.line.push(p); } else if (urgent && i > 0) { this.line.splice(i, 1); this.line.unshift(p); }
    this.pump();
  }
  private pump() {
    while (this.running < LOADS && this.line.length) {
      const p = this.line.shift()!;
      p.state = 'load';
      this.running++;
      this.load(p).catch(e => { console.warn('не загрузилось', p.file, e); p.state = 'wait'; this.needed--; setTimeout(() => { if (p.live.size) this.ask(p, false); }, 3000); })
        .finally(() => { this.running--; this.pump(); });
    }
  }
  private async load(p: Page) {
    const t = await heavy(() => Assets.load<Texture>({ src: '/art/' + p.file, data: { autoGenerateMipmaps: true, scaleMode: 'linear' } }));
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
  /** Докачивает остальное в кэш браузера, когда всё нужное уже на экране. Между картинками отдыхает столько же, сколько качал: на медленной связи сообщения не должны стоять в очереди за картинками. */
  async prefetch() {
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    for (const f of this.man.pages.map(p => p[this.own === 'hi' ? 0 : 1])) {
      if (this.skip(f) || this.pages.get(f)?.state === 'ready') continue;
      while (this.running || document.hidden) await new Promise(r => setTimeout(r, 700));
      const t = performance.now();
      try { await heavy(async () => (await fetch('/art/' + f, { priority: 'low' } as RequestInit)).arrayBuffer()); } catch { return; }
      await wait(Math.min(5000, performance.now() - t));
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
  steady = false;     // герой: пока новое движение грузится, держит прежний кадр и не мерцает
  mid = false;        // опора посередине, а не в «ногах»: так вертятся лопасти. Ставить до show()
  private page: Page | null = null;          // откуда картинка
  private due: Page | null = null;           // откуда придёт она же в нужном размере
  constructor(art: Art, id = '') { super(Texture.EMPTY); this.art = art; if (id) this.show(id); }

  show(id: string) {
    if (id === this.id) return;
    const { art } = this, next = this.steady && this.isReal && this.id && id ? art.rec(id) : undefined;
    if (next && !art.near(next)) { art.real(id, next); return; }
    this.free();
    this.id = id;
    const r = this.rec = id ? art.rec(id) : undefined;
    if (!r) { this.texture = Texture.EMPTY; this.isReal = true; art.pending.delete(this); return; }
    const p = art.page(r), q = p.state === 'ready' ? p : art.spare(r) || p;
    this.page = q; q.live.add(this);
    if (q !== p) { this.due = p; p.live.add(this); art.real(id, r); }
    const t = art.real(id, r, true, q);
    if (t) { this.isReal = true; art.pending.delete(this); this.put(t); } else { this.isReal = false; art.pending.add(this); this.put(art.preview(id, r)); }
  }
  private free() { this.page?.live.delete(this); this.due?.live.delete(this); this.page = this.due = null; }
  private put(t: Texture) {
    this.texture = t;
    const r = this.rec!;
    if (this.mid) this.anchor.set(.5); else this.anchor.set(r.o[0] / r.s[0], r.o[1] / r.s[1]);
    this.fit();
  }
  /** Пересчитывает масштаб после смены dir, kx или ky. */
  fit() {
    const r = this.rec;
    if (r) this.scale.set(r.s[0] / this.texture.frame.width * this.kx * this.dir, r.s[1] / this.texture.frame.height * this.ky);
  }
  arrive() {
    const p = this.due?.state === 'ready' ? this.due : this.page;
    if (!p || p.state !== 'ready' || !this.rec || this.destroyed || this.isReal && p === this.page) return;
    if (p === this.due) { this.page!.live.delete(this); this.page = p; this.due = null; }
    const old = this.texture, was = this.isReal;
    this.isReal = true;
    this.art.pending.delete(this);
    this.put(this.art.real(this.id, this.rec, true, p)!);
    if (was) return;                                         // та же картинка, только другого размера: подменяем незаметно
    this.alpha = this.base;
    if (!this.steady) this.art.onFade(this, old);
  }
  /** Просит ту же картинку в нужном сейчас размере. Прежняя видна, пока новая не загрузится. */
  resize() {
    if (!this.rec || !this.page || this.destroyed) return;
    const p = this.art.page(this.rec);
    if (p === this.due) return;
    this.due?.live.delete(this);
    this.due = p === this.page ? null : p;
    if (!this.due) return;
    p.live.add(this);
    if (this.art.real(this.id, this.rec)) this.arrive();
  }
  renew() { const id = this.id; this.id = ''; this.show(id); }
  override destroy() {
    if (this.destroyed) return;
    this.free();
    this.art.pending.delete(this);
    super.destroy();
  }
}

// ------------------------------------------------------------ те же картинки в обычной разметке
const loaded = new Map<string, Promise<void>>();
function ready(url: string): Promise<void> {
  let p = loaded.get(url);
  if (!p) { p = new Promise(ok => { heavy(() => new Promise<void>(end => { const i = new Image(); i.onload = () => { ok(); end(); }; i.onerror = () => { loaded.delete(url); end(); }; i.src = url; })); }); loaded.set(url, p); }
  return p;
}
const done = new Set<string>();
function back(el: HTMLElement, url: string, W: number, H: number, f: Rect, k: number, cls: string) {
  el.style.backgroundImage = `url(${url})`;
  el.style.backgroundSize = `${W * k}px ${H * k}px`;
  el.style.backgroundPosition = `${-f[0] * k}px ${-f[1] * k}px`;
  el.className = cls;
}
/** Значки, которых нет ни на одном листе: нарисованы здесь. Появится такой же в атласе, возьмём его. */
export const DRAWN: Record<string, string> = {
  ui_sickle: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 1 52 52"><defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f8f8"/><stop offset=".5" stop-color="#c3d2d6"/><stop offset="1" stop-color="#8fa6ad"/></linearGradient><linearGradient id="w" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d79a5c"/><stop offset="1" stop-color="#a5642f"/></linearGradient></defs>
    <path d="M27.5 35.5C40.6 33.7 49 24.9 47.2 14.9 45.6 6.2 35.4 1.9 25.2 5.3 16.6 8.2 10.4 15.6 8.6 24.6 13 15.9 20.8 11 28.4 11.5 35.9 12 40.6 17.3 38.9 23.4 37.5 28.3 32.4 31.3 25.6 31.4Z" fill="url(#b)" stroke="#5f7177" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="M17.6 14.4C22.4 9.6 28.2 7.7 33.6 8.6 39.4 9.6 43.4 13.4 43.6 18.4" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" opacity=".85"/>
    <path d="M26.9 30.4 30.6 36.4 13.4 50.2C11.4 51.8 8.7 51.6 7.2 49.8 5.7 48 6 45.3 8 43.8Z" fill="url(#w)" stroke="#7a4520" stroke-width="1.9" stroke-linejoin="round"/><path d="M10.6 45.4 26.2 33.6" stroke="#f1c188" stroke-width="1.8" stroke-linecap="round" opacity=".8"/>
    <path d="M24.6 30.6 29.6 38" stroke="#7a4520" stroke-width="3.6" stroke-linecap="round"/><path d="M24.9 31 29.3 37.6" stroke="#e8c46a" stroke-width="1.8" stroke-linecap="round"/></svg>`,
};
function paint(art: Art, el: HTMLElement) {
  const r = art.rec(el.dataset.ic!), size = +el.dataset.size!, inner = el.firstElementChild as HTMLElement;
  if (!r) {
    if (el.dataset.ic!.startsWith('item_%')) { art.goods.paint(el); return; }
    const own = DRAWN[el.dataset.ic!];
    if (own) { inner.className = 'real'; Object.assign(inner.style, { width: size + 'px', height: size + 'px', backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(own)}")`, backgroundSize: 'contain', backgroundPosition: '0 0' }); }
    return;
  }
  const tall = el.dataset.tall ? +el.dataset.tall : size;
  const s = Math.min(size / r.s[0], tall / r.s[1]), w = r.s[0] * s, hh = r.s[1] * s;
  inner.style.width = w + 'px'; inner.style.height = hh + 'px';
  if (el.dataset.tint) inner.style.setProperty('--tint', el.dataset.tint);
  const [, , W, H] = art.man.pages[r.page], url = '/art/' + art.file(r, art.own), real = () => back(inner, url, W, H, r.f, w / r.f[2], done.has(url) ? 'real' : 'real new');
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

/** Картинка, вырезанная на свой холст. x и y - точка опоры. */
export interface Cut { cv: HTMLCanvasElement; x: number; y: number }
const sheets = new Map<string, Promise<HTMLImageElement>>();
/** Вырезает картинку из атласа для поля, которое рисует себя само. unit - сколько точек холста в одной точке игры. */
export async function snip(art: Art, name: string, unit: number): Promise<Cut | null> {
  const r = art.rec(name); if (!r) return null;
  const url = '/art/' + art.file(r, art.own);
  let p = sheets.get(url); if (!p) { p = heavy(async () => { const i = new Image(); i.src = url; await i.decode(); return i; }); sheets.set(url, p); p.catch(() => sheets.delete(url)); }          // не загрузилась: в следующий раз попросим снова
  const img = await p, k = img.naturalWidth / art.man.pages[r.page][2], cv = h('canvas', { width: Math.max(1, Math.round(r.s[0] * unit)), height: Math.max(1, Math.round(r.s[1] * unit)) }), g = cv.getContext('2d')!;
  g.imageSmoothingQuality = 'high'; g.drawImage(img, r.f[0] * k, r.f[1] * k, r.f[2] * k, r.f[3] * k, 0, 0, cv.width, cv.height);
  return { cv, x: r.o[0] * unit, y: r.o[1] * unit };
}

/** Человек из слоёв (рубашка, комбинезон, волосы своего цвета) картинкой на canvas: для карточки игрока и гардероба. */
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
