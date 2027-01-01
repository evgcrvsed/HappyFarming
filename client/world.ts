// Мир на экране: камера, слои, трава, свет, предметы и всё, что над ними всплывает.
import { Assets, BitmapText, CanvasSource, Container, GlProgram, Graphics, Sprite, TextStyle, Texture, WebGLRenderer } from 'pixi.js';
import type { Obj } from '../shared/farm.ts';
import { SCARE, type Ev, type Game } from '../shared/game.ts';
import { D } from '../shared/data.ts';
import { seeded } from '../shared/farm.ts';
import { atPlant, MARGIN } from '../shared/path.ts';
import { Pic, type Art } from './assets.ts';
import { Bees } from './bees.ts';
import type { Folk } from './guests.ts';
import { clamp, touch, weak } from './dom.ts';
import { FAR_W, HORIZON, Lawn, Light, Sky, TOP, Water, Wind, sunlight } from './shaders.ts';
import type { Sim } from './sim.ts';
import { Sparks } from './sparks.ts';
import { Tree, TreeView } from './trees.ts';
import { Flocks, type Birdie } from './birds.ts';
import { Wild } from './life.ts';
import { BeastView, House, PathView, Person, PetView, Plant, PlotView, RigView, Shade, ThingView, cellAt, hash, iso, rnd, type View } from './views.ts';
import { Weather } from './weather.ts';
import { Seasons, Year } from './year.ts';
import type { Season } from '../shared/season.ts';

export type Quality = 'auto' | 'high' | 'low';
/** Что было до упрощения: листва через кадр, свет, густота травы, мелочи, частицы, точки. */
type Ease = [boolean, boolean, number, boolean, number, number];
export interface Mark { x: number; y: number; w: number; h: number; ok: boolean | 'soft' | 'area' | 'mine' }
export interface GhostSpec { pic: string; x: number; y: number; w: number; h: number; ok: boolean; dir: number; dy: number }

function paint(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, k = 3): Texture {
  const c = document.createElement('canvas');
  c.width = w * k; c.height = h * k;
  const g = c.getContext('2d')!;
  g.scale(k, k); draw(g);
  return new Texture({ source: new CanvasSource({ resource: c, resolution: k, autoGenerateMipmaps: true, scaleMode: 'linear' }) });
}
const soft = (stops: [number, string][], w = 128, h = 64) => paint(w, h, g => { g.scale(w / 64, h / 64); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [a, c] of stops) r.addColorStop(a, c); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }, 1);
const FLOAT = { gold: [0xffdc6b, 0x6b4310], xp: [0xffffff, 0x9a3a5e], item: [0xffffff, 0x4a6a1c], gem: [0xbdf0ff, 0x1d5a86], love: [0xffb3c4, 0x8a2f4c], fuel: [0xd8f59a, 0x3f6a16] } as const;
/** Стили общие: на каждый новый объект стиля с обводкой PixiJS заводит свой шрифт на мегабайт и не отдаёт его. */
const FLOAT_STYLE = Object.fromEntries(Object.entries(FLOAT).map(([k, [fill, line]]) => [k, new TextStyle({ fontFamily: 'Nunito Variable', fontSize: 30, fontWeight: '800', fill, stroke: { color: line, width: 6, join: 'round' } })])) as Record<keyof typeof FLOAT, TextStyle>;

const makeView = (w: World, o: Obj): View => o.kind === 'plot' ? new PlotView(w, o) : o.kind === 'tree' ? new TreeView(w, o) : o.kind === 'animal' && o.id !== 'bee' ? new BeastView(w, o) : o.kind === 'decor' && o.id === 'path' ? new PathView(w, o) : new ThingView(w, o);
/** Цвет луга по временам года, под ним лежит нарисованная трава. */
const LAWN: Record<Season, number[]> = { spring: [.655, .745, .470], summer: [.682, .725, .478], autumn: [.765, .660, .410], winter: [.640, .640, .500] };
const PETALS: Record<Season, number[]> = {
  spring: [1, .985, .95, 1, .88, .52, .87, .78, .97, 1, .80, .84], summer: [1, .985, .95, 1, .86, .50, .86, .77, .96, 1, .80, .82],
  autumn: [.87, .56, .24, .94, .75, .32, .78, .38, .24, .90, .66, .33], winter: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
};
/** Мелочь на лугу: какая картинка у неё летом, на какой она клетке и каким по счёту цветком вырастет от пчёл. */
type Bloom = Pic & { base0?: string; cell?: string; wait?: number };
/** Сколько цветов добавится на лугу, когда пчёлы опылят его целиком. */
const FLORA = 64;
const near = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);
const hex = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
/** Телефоны считают с половинной точностью, если не попросить иначе: на большом атласе место рисунка округляется до целой точки, и всё мылится. На компьютере этого не видно. */
GlProgram.defaultOptions.preferredFragmentPrecision = 'highp';
/** Сколько точек рисуем на точку страницы. Телефону столько, сколько есть у экрана: иначе он растянет картинку и всё станет мутным. Большому монитору больше двух не потянуть. */
const dots = (q: Quality) => {
  const low = q === 'low', poor = weak && q !== 'high', full = Math.max(2, Math.sqrt(4.7e6 / (innerWidth * innerHeight)));
  return Math.min(devicePixelRatio || 1, touch ? low && poor ? 1.5 : low || poor ? 2 : full : low ? 1.25 : poor ? 1.5 : 2);
};
/** Насколько можно отъехать и приблизиться. */
const FAR = .5, NEAR = 4;

export class World {
  r = new WebGLRenderer();
  art: Art; g: Game; sim: Sim;
  wind = new Wind();
  lawn = new Lawn(this.wind);
  light!: Light;
  sparks: Sparks;
  year = new Year(); seasons!: Seasons; weather!: Weather;
  trees = new Set<Tree>();
  root = new Container(); over = new Container();
  dome = new Sky(); far = new Container(); sky = new Container(); soil = new Container(); soilTop = new Container(); flat = new Container(); things = new Container(); air = new Container(); glows = new Container(); signs = new Container(); floats = new Container();
  private line = new Graphics(); private marks = new Graphics(); private areaMarks = new Graphics(); private frameG = new Graphics(); private ring = new Graphics();
  views = new Map<number, View>();
  me!: Person; ivan!: Person; pet!: PetView; private rig!: RigView; house!: House; plant!: Plant; birds!: Flocks; private wild!: Wild; private bees!: Bees;
  /** Другие игроки на этой ферме. После смены фермы их заново расставляет crew. */
  folk = new Map<string, Folk>(); crew: () => void = () => {};
  private meadow: Pic[] = []; private grove: Tree[] = [];
  cam = { x: 0, y: 200, z: 1 }; private vel = { x: 0, y: 0 }; private goal: { x: number; y: number; z?: number } | null = null; private shakeT = 0;
  view = { x0: 0, y0: 0, x1: 0, y1: 0 };
  W = 1; H = 1;
  rich = !weak;
  quality: Quality = 'auto';
  evening = true;
  /** Час дня по часам этого устройства. */
  hour = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
  sun = sunlight(12);
  onNoise: (id: string, x: number, y: number, vol: number) => void = () => {};
  private anims: ((dt: number) => boolean)[] = [];
  private fades: { p: Pic; g: Sprite; t: number }[] = [];
  private t = 0;
  private tex = {
    shadow: soft([[0, 'rgba(58,44,92,1)'], [.45, 'rgba(58,44,92,.82)'], [1, 'rgba(58,44,92,0)']]),
    glow: soft([[0, 'rgba(255,255,255,1)'], [.35, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']], 128, 128),
    flake: soft([[0, 'rgba(255,255,255,1)'], [.45, 'rgba(255,255,255,.95)'], [.8, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']], 64, 64),
    puff: soft([[0, 'rgba(255,255,255,.9)'], [.4, 'rgba(255,255,255,.62)'], [.75, 'rgba(255,255,255,.2)'], [1, 'rgba(255,255,255,0)']], 64, 64),
    streak: paint(4, 46, g => { const l = g.createLinearGradient(0, 0, 0, 46); l.addColorStop(0, 'rgba(214,228,246,0)'); l.addColorStop(1, 'rgba(226,238,252,1)'); g.fillStyle = l; g.fillRect(1.2, 0, 1.6, 46); }, 2),
    zone: paint(256, 256, g => { const r = g.createRadialGradient(128, 128, 60, 128, 128, 121); r.addColorStop(0, 'rgba(236,250,180,.10)'); r.addColorStop(1, 'rgba(236,250,180,.42)'); g.beginPath(); g.arc(128, 128, 121, 0, 7); g.fillStyle = r; g.fill();
      for (const [w, c] of [[9, 'rgba(92,120,40,.5)'], [5.4, '#fffde8']] as [number, string][]) { g.lineWidth = w; g.strokeStyle = c; g.lineCap = 'round'; for (let i = 0; i < 24; i++) { g.beginPath(); g.arc(128, 128, 121, i * Math.PI / 12, (i + .58) * Math.PI / 12); g.stroke(); } } }, 2),
    ring: paint(64, 32, g => { g.lineWidth = 3; g.strokeStyle = '#fffbe0'; g.beginPath(); g.ellipse(32, 16, 28, 13, 0, 0, 7); g.stroke(); }),
    bubble: paint(44, 52, g => { g.beginPath(); g.moveTo(15, 36); g.lineTo(22, 49); g.lineTo(29, 36); g.closePath(); g.fillStyle = '#b98a58'; g.fill(); g.beginPath(); g.arc(22, 21, 19, 0, 7); g.fillStyle = '#b98a58'; g.fill(); g.beginPath(); g.moveTo(17, 36); g.lineTo(22, 45); g.lineTo(27, 36); g.closePath(); g.fillStyle = '#fffaf0'; g.fill(); g.beginPath(); g.arc(22, 21, 17, 0, 7); g.fill(); }),
    badge: paint(30, 30, g => { g.beginPath(); g.arc(15, 15, 13.5, 0, 7); g.fillStyle = '#a8763f'; g.fill(); g.beginPath(); g.arc(15, 15, 11.8, 0, 7); g.fillStyle = '#fff8e6'; g.fill(); }),
    badgeNow: paint(30, 30, g => { g.beginPath(); g.arc(15, 15, 13.5, 0, 7); g.fillStyle = '#6f9a34'; g.fill(); g.beginPath(); g.arc(15, 15, 11.8, 0, 7); g.fillStyle = '#e9f7c6'; g.fill(); }),
  };

  constructor(art: Art, g: Game, sim: Sim) {
    this.art = art; this.g = g; this.sim = sim;
    this.sparks = new Sparks(art, weak ? 90 : 260);
    this.sparks.gust = (x, y) => this.wind.gust(x, y);
    this.sparks.own.set('puff', this.tex.puff);
    this.weather = new Weather(art, this.tex.flake, this.tex.streak); this.weather.rich = weak ? .4 : 1;
    this.things.sortableChildren = true;
    this.root.addChild(this.dome, this.sky, this.far, this.lawn.ground, this.line, this.soil, this.soilTop, this.lawn.grass, this.flat, this.zoneBox, this.areaMarks, this.marks, this.frameG, this.things, this.air, this.sparks.box, this.weather.box);
    this.over.addChild(this.glows, this.ring, this.signs, this.floats);
    art.onFade = (p, old) => this.crossfade(p, old);
  }
  async start(box: HTMLElement) {
    await this.r.init({ width: innerWidth, height: innerHeight, resolution: dots('auto'), autoDensity: true, antialias: false, backgroundAlpha: 1, background: '#cfe8f3', powerPreference: 'high-performance' });
    if (!(this.r.gl instanceof WebGL2RenderingContext)) throw new Error('нужен WebGL 2');
    this.light = new Light(this.r as never, this.wind);
    this.seasons = new Seasons(this.r as never, this.art, this.wind);
    this.light.on = !weak;
    this.lawn.density = weak ? touch ? .6 : .45 : 1;
    box.replaceChildren(this.r.canvas);
    // телефон отобрал у вкладки видеокарту и вернул: собранные на ней рисунки деревьев пусты, собираем заново
    this.r.canvas.addEventListener('webglcontextrestored', () => { this.seasons.lost(); for (const t of this.trees) t.again(); });
    this.resize();
  }
  resize() { this.W = Math.max(1, innerWidth); this.H = Math.max(1, innerHeight); this.r.resize(this.W, this.H); this.clampCam(); }

  // ------------------------------------------------------------ заготовки для предметов
  shadow(w: number, h: number, a: number): Shade { const s = new Shade(this.tex.shadow); s.low = this.low; s.size(w, h); s.alpha = a; this.flat.addChild(s); return s; }
  private low = 0;
  /** Вечером солнце низко: все тени вытягиваются. */
  private stretch(k: number) { if (Math.abs(k - this.low) < .015 && (k > 0 || !this.low)) return; this.low = k; this.lawn.gold(k); for (const c of this.flat.children) if (c instanceof Shade) { c.low = k; c.cast(); } }
  glow(size: number, tint: number): Sprite { const s = new Sprite(this.tex.glow); s.anchor.set(.5); s.scale.set(size / 128); s.tint = tint; s.blendMode = 'add'; this.glows.addChild(s); return s; }
  noise(id: string, x: number, y: number, vol = 1) { this.onNoise(id, x, y, vol); }
  private voiceAt = 6;
  /** Животное подаёт голос само. Очередь на всех одна, поэтому и полный двор не шумит, а ночью почти тихо. */
  voice(id: string, x: number, y: number) {
    if (this.t < this.voiceAt) return;
    this.voiceAt = this.t + rnd(7, 17) * (1 + 2.5 * this.light.night); this.noise('animal_' + id, x, y, rnd(.28, .42));
  }
  play(fn: (dt: number) => boolean) { this.anims.push(fn); }
  seen(x: number, y: number, pad = 60) { const v = this.view; return x > v.x0 - pad && x < v.x1 + pad && y > v.y0 - pad && y < v.y1 + pad * 1.6; }

  // ------------------------------------------------------------ сцена
  /** Собирает ферму заново: своя, соседская или присланная с сервера. */
  load() {
    for (const v of this.views.values()) v.destroy();
    this.views.clear(); this.spots.clear();
    for (const s of this.signs.children.slice()) s.destroy({ children: true });
    this.bubbles.clear(); this.badges = [];
    this.me?.destroy(); this.ivan?.destroy(); this.pet?.destroy(); this.rig?.destroy(); this.house?.destroy(); this.plant?.destroy(); this.wild?.destroy(); this.birds?.destroy(); this.bees?.destroy();
    for (const q of this.folk.values()) q.destroy();
    this.folk.clear(); this.sparks.clear();
    const f = this.g.farm, home = !this.g.visit;
    this.now = this.clock(); this.year.update(this.g.day()); this.dress(true);
    this.size();
    this.house = new House(this); this.house.set(home ? this.g.s.level : this.g.visit!.level); this.plant = new Plant(this);
    for (const o of f.objs) this.show(o, 'add');
    for (const v of this.views.values()) v.sync('add');                            // заборам нужны соседи, поэтому второй проход
    this.lawn.touch();
    this.me = new Person(this, this.sim.me, 'me', this.g.s.look);
    this.ivan = new Person(this, this.sim.ivan, 'ivan', null); this.ivan.show(home);
    this.pet = new PetView(this, this.sim);
    this.rig = new RigView(this);
    this.wild = new Wild(this, weak); this.birds = new Flocks(this); this.bees = new Bees(this, weak);
    this.crew();
  }
  private apiary: ThingView[] = [];
  /** Все ульи на ферме. */
  hives(): ThingView[] {
    if (this.apiary.length !== this.g.farm.hives || this.apiary.some(v => this.views.get(v.o.uid) !== v)) this.apiary = [...this.views.values()].filter((v): v is ThingView => v instanceof ThingView && v.o.id === 'bee');
    return this.apiary;
  }
  /** Полевые цветы, которые сейчас видно на лугу: точка на земле и высота. Зимой их нет. */
  wildflowers(): [number, number, number][] { return this.year.snow > .5 ? [] : (this.meadow as Bloom[]).filter(p => p.visible && /daisy|yellow|clover/.test(p.base0 ?? '')).map(p => [p.x, p.y, 9]); }
  /** Луг зацветает там, где поработали пчёлы: цветы появляются по одному. */
  private bloomed = 0;
  private bloom(now = false) {
    const k = Math.floor(this.g.farm.bloom * FLORA), was = this.bloomed;
    if (k === was) return;
    this.bloomed = k; this.hideMeadow();
    if (now || k - was > 3) return;
    for (const p of this.meadow as Bloom[]) if (p.wait !== undefined && p.wait >= was && p.wait < k && p.visible) {
      const z = p.kx; let t = 0;
      this.sparks.pollen(p.x, p.y - 8, 6);
      this.play(dt => { if (p.destroyed) return false; t = Math.min(1, t + dt * 1.6); const e = 1 - (1 - t) ** 3; p.kx = z * e; p.ky = z * e * (1 + Math.sin(t * 9) * .12 * (1 - t)); p.fit(); return t < 1; });
    }
  }
  /** Всё, что зависит от размера участка: карта травы, граница, луг вокруг. */
  private size() {
    const n = this.g.farm.n, l = this.lawn;
    l.resize(n);
    for (let x = -6; x < 0; x++) for (let y = -6; y < 0; y++) if (x + y > -9 && x + y < -1) l.set(x, y, .45);      // у домика вытоптано
    for (let x = 0; x < n; x++) for (let y = -6; y < -2; y++) if (atPlant(n, x, y)) l.set(x, y, .4);                 // и у завода тоже
    this.line.clear();
    this.line.poly([0, -3, n * 24 + 6, n * 12, 0, n * 24 + 3, -n * 24 - 6, n * 12]).stroke({ width: 3, color: 0x5d7f35, alpha: .3 });
    this.scatter(n);
  }
  /** Цветы, камешки, кусты и деревья вокруг участка. Всегда на одних и тех же местах. */
  private scatter(n: number) {
    for (const p of [...this.meadow, ...this.grove]) p.destroy();
    this.meadow = []; this.grove = [];
    const r = seeded('луг' + n), put = (name: string, x: number, y: number, flat = false) => {
      const p = new Pic(this.art, this.year.pick(this.art, name, (hash(x * 9 | 0, y * 9 | 0) - .5) * .8)), [wx, wy] = iso(x, y);
      (p as Pic & { base0?: string }).base0 = name;
      p.position.set(wx, wy); p.dir = r() < .5 ? -1 : 1; p.kx = p.ky = .88 + r() * .3; p.fit(); p.zIndex = x + y;
      (flat ? this.flat : this.things).addChild(p);
      this.meadow.push(p); (p as Pic & { cell?: string }).cell = `${Math.floor(x)},${Math.floor(y)}`;
      return p;
    };
    const small = ['deco_tuft1', 'deco_tuft2', 'deco_tuft3', 'deco_daisy', 'deco_yellow', 'deco_clover', 'deco_pebbles', 'deco_mushroom', 'deco_tuft1', 'deco_daisy', 'deco_tuft2'];
    for (let i = 0; i < 46 + n * 3; i++) {
      const x = -MARGIN - 5 + r() * (n + MARGIN * 2 + 10), y = -MARGIN - 5 + r() * (n + MARGIN * 2 + 10);
      if (x < 0 && y < 0 && x > -8 && y > -8 || atPlant(n, x, y)) continue;
      put(small[Math.floor(r() * small.length)], x, y);
    }
    // крупное ставим только за пределами прогулок: по лугу у фермы никто ни на что не наткнётся
    const e = MARGIN + 1, far = n + MARGIN + 1;
    for (let i = 0; i < 40; i++) {
      const side = i % 4, k = -4 + r() * (n + 8), d = r() * 7;
      const [x, y] = side === 0 ? [k, -e - d] : side === 1 ? [-e - d, k] : side === 2 ? [k, far + d * .8] : [far + d * .8, k];
      const back = side < 2, name = back ? (['env_birch', 'env_pine', 'env_bush1', 'env_birch', 'env_bush2', 'env_pine'] as const)[Math.floor(r() * 6)] : (['env_bush1', 'env_bush2', 'env_rock', 'env_stump', 'env_reeds', 'env_bush1'] as const)[Math.floor(r() * 6)];
      const [wx, wy] = iso(x, y);
      if (/birch|pine|bush/.test(name)) { this.grove.push(new Tree(this, name, wx, wy, x + y, r() < .5 ? -1 : 1, .9 + r() * .26, name.includes('bush') ? 54 : 74, hash(x * 9 | 0, y * 9 | 0, 2))); continue; }
      put(name, x, y);
      const s = this.shadow(54, 22, .3); s.position.set(wx + 4, wy - 2); this.meadow.push(s as never);
    }
    put('env_sign', n + 1.6, -1.4);
    const q = seeded('пчёлы' + n);
    for (let i = 0; i < FLORA;) {
      const x = -MARGIN - 2 + q() * (n + MARGIN * 2 + 4), y = -MARGIN - 2 + q() * (n + MARGIN * 2 + 4);
      if (x < 1 && y < 1 && x > -8 && y > -8 || atPlant(n, x, y)) continue;      // у домика вытоптано
      (put(['deco_daisy', 'deco_yellow', 'deco_clover'][Math.floor(q() * 3)], x, y) as Bloom).wait = i++;
    }
    this.bloomed = 0; this.bloom(true); this.hideMeadow();
  }
  /** Цветок на занятой клетке прячется. */
  private hideMeadow() { const f = this.g.farm; for (const p of this.meadow as Bloom[]) if (p.cell) { const [x, y] = p.cell.split(',').map(Number); p.visible = !f.at(x, y) && (p.wait === undefined || p.wait < this.bloomed); } }

  private show(o: Obj, how: 'add' | 'change') {
    let v = this.views.get(o.uid);
    if (!v) { v = makeView(this, o); this.views.set(o.uid, v); }
    v.sync(how);
    this.trim(o, true);
    this.spots.set(o.uid, { kind: o.kind, id: o.id, x: o.x, y: o.y, w: o.w, h: o.h });
  }
  /** Трава под предметом: на грядке её нет, под деревом ниже. */
  private trim(o: { kind: string; id: string; x: number; y: number; w: number; h: number }, there: boolean) {
    const v = !there ? 1 : o.kind === 'plot' || o.id === 'path' ? 0 : o.kind === 'build' || o.id === 'pond' || o.id === 'fountain' || o.id === 'well' ? .18 : o.kind === 'animal' ? .66 : .56;
    for (let x = o.x; x < o.x + o.w; x++) for (let y = o.y; y < o.y + o.h; y++) this.lawn.set(x, y, v);
  }
  /** Где предметы стояли: после переноса трава на старом месте отрастает. */
  private spots = new Map<number, { kind: string; id: string; x: number; y: number; w: number; h: number }>();

  /** Событие от правил игры. */
  event(e: Ev) {
    const s = this.sparks;
    if (e.t === 'obj') {
      const o = e.o, old = this.spots.get(o.uid);
      if (old) this.trim(old, false);
      if (e.how === 'remove') { this.views.get(o.uid)?.destroy(); this.views.delete(o.uid); this.spots.delete(o.uid); this.trim(o, false); }
      else { this.show(o, e.how); if (e.how === 'add') { const v = this.views.get(o.uid); if (v instanceof TreeView) v.born(); } }
      // соседние предметы могли потерять свою отметку, поэтому расставляем её заново вокруг
      for (let x = o.x - 4; x < o.x + 8; x++) for (let y = o.y - 4; y < o.y + 8; y++) { const q = this.g.farm.at(x, y); if (q && q !== o && q.x === x && q.y === y) this.trim(q, true); }
      if (o.id === 'fence') for (const v of this.views.values()) if (v.o.id === 'fence' && 'fence' in v) (v as unknown as { fence(): void }).fence();
      this.lawn.touch(); this.hideMeadow();
    } else if (e.t === 'fx') {
      const [x, y] = iso(e.x, e.y), near = this.g.farm.at(Math.floor(e.x - .01), Math.floor(e.y - .01)), v = near && this.views.get(near.uid);
      if (e.kind === 'bee') { this.bees.call(x, y); return; }
      if (!this.seen(x, y, 160)) return;
      if (e.kind === 'dig') s.dig(x, y); else if (e.kind === 'sow') s.sow(x, y); else if (e.kind === 'fert') s.sow(x, y, true);
      else if (e.kind === 'water') { s.water(x, y); v?.spring.kick(1.2); } else if (e.kind === 'harvest') s.harvest(x, y);
      else if (e.kind === 'collect') { s.harvest(x, y - (v?.top() ?? 40) * .5); v?.spring.kick(2.4); if (v instanceof BeastView) { v.happy(); s.love(x, y - 34, 3); } }
      else if (e.kind === 'love') { s.love(x, y - (v?.top() ?? 40) * .8); if (v instanceof BeastView) v.happy(); }
      else if (e.kind === 'place') { s.poof(x, y + 6); v?.spring.kick(5); } else if (e.kind === 'shoo') s.dust(x, y, 4);
      else if (e.kind === 'pollen') { s.pollen(x, y - (v?.top() ?? 20) * .7, 9); s.fly('fx_pollen', { x, y: y - (v?.top() ?? 20) * .7, vy: -7, life: 1, size: 20, grow: .7, alpha: .85 }); v?.spring.kick(1); }
      else if (e.kind === 'scare') { if (v instanceof ThingView) v.startle(); s.dust(x, y, 3); }
    } else if (e.t === 'float') this.float(e.x, e.y, e.text, e.kind);
    else if (e.t === 'size') { this.size(); this.plant.destroy(); this.plant = new Plant(this); for (const o of this.g.farm.objs) this.trim(o, true); this.lawn.touch(); this.hideMeadow(); }
    else if (e.t === 'level') { if (!this.g.visit) this.house.set(e.level); const [x, y] = iso(this.sim.me.x, this.sim.me.y); s.party(x, y - 50); s.twinkle(x, y - 30, 10, 60); }
  }

  // ------------------------------------------------------------ надписи, пузыри, номера
  private freeFloats: BitmapText[] = [];
  private stack = 0;
  float(x: number, y: number, text: string, kind: keyof typeof FLOAT) {
    const [wx, wy] = iso(x, y);
    if (!this.seen(wx, wy) || this.floats.children.length > 60) return;
    const b = new BitmapText({ text, style: FLOAT_STYLE[kind] });
    b.anchor.set(.5);
    this.stack = (this.stack + 1) % 3;
    const y0 = wy - 44 - this.stack * 16 / Math.min(1.1, this.cam.z ** .6), x0 = wx + (this.stack - 1) * 5;
    this.floats.addChild(b);
    let t = -this.stack * .07;
    this.play(dt => {
      t += dt;
      const k = Math.max(0, t) / 1.5, pop = Math.min(1, k * 9), z = .5 * (1.18 - Math.abs(pop - .9) * .4) / Math.min(1.1, this.cam.z ** .6) * this.calm;
      b.position.set(x0, y0 - 34 * (1 - (1 - k) ** 2)); b.scale.set(z * pop); b.alpha = Math.min(1, (1 - k) * 3);
      if (k < 1) return true;
      b.destroy(); return false;
    });
  }
  /** Отметка на земле, куда пойдёт фермер. */
  ping(x: number, y: number) {
    const [wx, wy] = iso(x, y);
    for (let i = 0; i < 2; i++) {
      const s = new Sprite(this.tex.ring); s.anchor.set(.5); s.position.set(wx, wy); this.flat.addChild(s);
      let t = -i * .16;
      this.play(dt => { t += dt; const k = Math.max(0, t) / .7; s.scale.set(.25 + k * .75); s.alpha = t < 0 ? 0 : (1 - k) * .95; if (k < 1) return true; s.destroy(); return false; });
    }
  }
  /** Иван стоит без дела: не хватает монет или не знает, что сажать. */
  woe = false;
  private bubbles = new Map<number, { box: Container; name: string }>();
  private bubble(id: number, name: string, x: number, y: number, bob: number) {
    let b = this.bubbles.get(id);
    if (b && b.name !== name) { b.box.destroy({ children: true }); this.bubbles.delete(id); b = undefined; }
    if (!b) {
      const box = new Container(), s = new Sprite(this.tex.bubble), p = new Pic(this.art, name), r = p.rec;
      s.anchor.set(.5, .96); box.addChild(s, p);
      if (r) { const k = 25 / Math.max(r.s[0], r.s[1]); p.kx = p.ky = k; p.fit(); p.position.set((r.o[0] - r.s[0] / 2) * k, -29 + (r.o[1] - r.s[1] / 2) * k); }
      this.signs.addChild(box); b = { box, name }; this.bubbles.set(id, b); box.scale.set(.1);
    }
    b.box.position.set(x, y + Math.sin(this.t * 3 + bob * 6) * 2.4);
    b.box.scale.set(b.box.scale.x + (this.calm - b.box.scale.x) * .2);
    return b;
  }
  private bars = new Graphics();
  /** Вблизи значки и полоски не растут вместе с фермой. */
  private get calm() { return 1 / Math.max(1, this.cam.z / 1.4); }
  private signals() {
    const live = new Set<number>(), g = this.g, z = this.bars, c = this.calm;
    if (!z.parent) this.over.addChildAt(z, 0);
    z.clear();
    for (const [id, v] of this.views) {
      const o = v.o;
      if (o.kind !== 'animal' && o.kind !== 'build' || !this.seen(v.bx, v.by - v.top(), 80)) continue;
      if (o.id === 'bee' && !o.ready && !g.visit) {                             // сколько мёда уже накопилось
        const x = v.bx - 17 * c, y = v.by + 6;
        z.roundRect(x - 1.5 * c, y - 1.5 * c, 37 * c, 8 * c, 4 * c).fill({ color: 0x7a5228, alpha: .8 }).roundRect(x, y, 34 * c, 5 * c, 2.5 * c).fill({ color: 0xfff4d8 }).roundRect(x, y, Math.max(5, 34 * Math.min(1, o.age / o.hours)) * c, 5 * c, 2.5 * c).fill({ color: 0xf6ae3f });
      }
      if (o.ready && !g.visit) { live.add(id); this.bubble(id, 'item_' + (o.kind === 'build' ? '$' + o.state : '@' + o.id), v.bx, v.by - v.top() + (o.kind === 'build' ? 34 : 2), v.phase); }
      else if (o.kind === 'build' && o.state) {
        const k = Math.min(1, o.age / o.hours), x = v.bx - 36 * c, y = v.by - v.top() + 16;
        z.roundRect(x - 2 * c, y - 2 * c, 76 * c, 13 * c, 6.5 * c).fill({ color: 0x7a5228, alpha: .9 }).roundRect(x, y, 72 * c, 9 * c, 4.5 * c).fill({ color: 0xfff4d8 }).roundRect(x, y, Math.max(9, 72 * k) * c, 9 * c, 4.5 * c).fill({ color: 0xf6ae3f });
      }
    }
    if (g.petHungry) { const [x, y] = this.pet.pos; live.add(-1); this.bubble(-1, 'ui_heart', x, y - 40, 0); }
    if (!g.visit && g.s.helper.on && (this.woe || g.s.helper.love < .5)) { const [x, y] = iso(this.sim.ivan.x, this.sim.ivan.y); live.add(-2); this.bubble(-2, this.woe ? 'ui_coin' : 'ui_heart', x, y - 74, .5); }      // соскучился по ласке
    for (const [id, b] of this.bubbles) if (!live.has(id)) { b.box.destroy({ children: true }); this.bubbles.delete(id); }
  }
  private badges: { box: Container; bg: Sprite; tx: BitmapText; n: number }[] = [];
  /** Номера дел на грядках. */
  private numbers() {
    const q = this.sim.jobs, z = 1 / Math.max(.72, Math.min(1.15, this.cam.z));
    for (let i = 0; i < Math.max(q.length, this.badges.length); i++) {
      const j = q[i]; let b = this.badges[i];
      if (!j) { if (b) b.box.visible = false; continue; }
      if (!b) {
        const box = new Container(), bg = new Sprite(this.tex.badge), tx = new BitmapText({ text: '', style: { fontFamily: 'Nunito Variable', fontSize: 28, fontWeight: '800', fill: 0x6b4522 } });
        bg.anchor.set(.5); tx.anchor.set(.5); tx.scale.set(.5); box.addChild(bg, tx); this.signs.addChild(box); b = { box, bg, tx, n: -1 }; this.badges[i] = b;
      }
      const o = this.g.farm.at(j.x, j.y), [x, y] = o ? iso(o.cx, o.cy) : iso(j.x + 1, j.y + 1), v = o && this.views.get(o.uid);
      b.box.visible = this.seen(x, y); b.box.position.set(x, y - (o && o.kind !== 'plot' && v ? v.top() * .55 : 6)); b.box.scale.set(z);
      const tex = i ? this.tex.badge : this.tex.badgeNow;
      if (b.bg.texture !== tex) b.bg.texture = tex;
      if (b.n !== i) { b.n = i; b.tx.text = String(i + 1); b.tx.scale.set(i > 98 ? .36 : .5); }
    }
    // ход текущего дела
    const r = this.ring, w = this.sim.me; r.clear();
    if (q[0] && this.sim.phase === 'work') { const b = this.badges[0].box, k = Math.min(1, w.t / w.dur); r.arc(b.x, b.y, 16.5 * z, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2).stroke({ width: 3.4 * z, color: 0xf6ae3f, cap: 'round' }); }
  }

  // ------------------------------------------------------------ подсветка
  private hoverKey = '';
  hover(list: Mark[]) {
    const key = JSON.stringify(list);
    if (key === this.hoverKey) return;
    this.hoverKey = key;
    this.cells(this.marks, list);
  }
  private zoneBox = new Container(); private zones: { box: Container; pic: Sprite; want: number }[] = [];
  /** Круги, которые прикрывают пугала: первый яркий, остальные бледнее. */
  zone(list: { cx: number; cy: number }[]) {
    while (this.zones.length < list.length) {
      const box = new Container(), pic = new Sprite(this.tex.zone);
      pic.anchor.set(.5); pic.scale.set(SCARE * 24 * Math.SQRT2 / 121); box.addChild(pic); box.scale.y = .5; box.alpha = 0;
      this.zoneBox.addChild(box); this.zones.push({ box, pic, want: 0 });
    }
    this.zones.forEach((z, i) => { const p = list[i]; z.want = !p ? 0 : i ? .42 : 1; if (p) { const [x, y] = iso(p.cx, p.cy); z.box.position.set(x, y); } });
  }
  private areaKey = '';
  /** Грядки, которые отданы Ивану. */
  area(list: Mark[]) { const key = JSON.stringify(list); if (key !== this.areaKey) { this.areaKey = key; this.cells(this.areaMarks, list); } }
  private cells(g: Graphics, list: Mark[]) {
    g.clear();
    for (const m of list) {
      const mine = m.ok === 'mine', c = m.ok === 'soft' ? 0xfff3b0 : m.ok === 'area' || mine ? 0xb79be8 : m.ok ? 0x9be36a : 0xf08a7c, p = [iso(m.x, m.y), iso(m.x + m.w, m.y), iso(m.x + m.w, m.y + m.h), iso(m.x, m.y + m.h)].flat();
      g.poly(p).fill({ color: c, alpha: mine ? .07 : m.ok === 'area' ? .3 : .26 }).stroke({ width: mine ? 1.5 : 2.2, color: c, alpha: mine ? .6 : .95, join: 'round' });
    }
  }
  /** Рамка выбора между двумя клетками. */
  frame(a: { x: number; y: number } | null, b?: { x: number; y: number }) {
    const g = this.frameG; g.clear();
    if (!a || !b) return;
    const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x, b.x) + 1, y1 = Math.max(a.y, b.y) + 1;
    g.poly([iso(x0, y0), iso(x1, y0), iso(x1, y1), iso(x0, y1)].flat()).fill({ color: 0xffffff, alpha: .16 }).stroke({ width: 3, color: 0xfff8dc, alpha: .95, join: 'round' });
  }
  private ghostPic: Pic | null = null;
  ghost(s: GhostSpec | null) {
    if (!s) { this.ghostPic?.destroy(); this.ghostPic = null; return; }
    const p = this.ghostPic ??= (() => { const q = new Pic(this.art); this.things.addChild(q); return q; })(), [x, y] = iso(s.x + s.w / 2, s.y + s.h / 2);
    p.show(s.pic); p.dir = s.dir; p.fit(); p.position.set(x, y + s.dy); p.zIndex = s.x + s.y + (s.w + s.h) / 2 + .4; p.base = .8; p.tint = s.ok ? 0xffffff : 0xffb0a4;
  }

  /** Кто или что под точкой экрана. */
  pick(px: number, py: number): { o?: Obj; pet?: boolean; ivan?: boolean; house?: boolean; plant?: boolean; folk?: string } {
    const { x, y } = this.toWorld(px, py), v = [...this.views.values()].filter(q => q.o.kind !== 'plot' && q.o.id !== 'path').sort((a, b) => b.depth - a.depth);
    // пузырь над головой: сердечко просит ласки, готовый подарок просит его забрать
    for (const [id, { box: b }] of this.bubbles) if (Math.hypot(x - b.x, y - b.y + 29 * b.scale.x) < 21 * b.scale.x) return id === -1 ? { pet: true } : id === -2 ? { ivan: true } : { o: this.views.get(id)?.o };
    if (this.pet.hit(x, y)) return { pet: true };
    for (const [k, q] of this.folk) if (q.person.hit(x, y)) return { folk: k };
    // Иван ходит среди грядок и деревьев: закрывает его только то, что стоит ближе к нам
    const near = this.ivan.box.zIndex, his = !this.g.visit && this.ivan.hit(x, y);
    for (const q of v) { if (his && q.depth < near) return { ivan: true }; if (q.hit(x, y)) return { o: q.o }; }
    const c = cellAt(x, y), o = this.g.farm.at(c.x, c.y);
    if (his && !(o && o.cx + o.cy > near)) return { ivan: true };
    if (o) return { o };
    return this.house.hit(x, y) ? { house: true } : this.plant.hit(x, y) ? { plant: true } : {};
  }

  /** Птица под пальцем. miss - на сколько точек экрана можно промахнуться. */
  birdAt(px: number, py: number, miss = 2): Birdie | null { const { x, y } = this.toWorld(px, py); return this.birds.at(x, y, miss / this.cam.z); }

  // ------------------------------------------------------------ камера
  toWorld(px: number, py: number) { const c = this.cam; return { x: (px - this.W / 2) / c.z + c.x, y: (py - this.H / 2) / c.z + c.y }; }
  toScreen(wx: number, wy: number) { const c = this.cam; return { x: (wx - c.x) * c.z + this.W / 2, y: (wy - c.y) * c.z + this.H / 2 }; }
  cell(px: number, py: number) { const p = this.toWorld(px, py); return cellAt(p.x, p.y); }
  screenOf(x: number, y: number) { return this.toScreen(...iso(x, y)); }
  private clampCam() {
    const c = this.cam, n = this.g?.farm.n ?? 16, hw = this.W / 2 / c.z, hh = this.H / 2 / c.z, lx = n * 24 + 330;
    c.z = clamp(c.z, FAR, NEAR);
    c.x = hw > lx ? clamp(c.x, -(hw - lx) * .2, (hw - lx) * .2) : clamp(c.x, -lx + hw * .55, lx - hw * .55);
    const lo = TOP + 20 + hh, hi = n * 24 + 330 - hh;
    c.y = lo > hi ? (lo + hi) / 2 : clamp(c.y, lo, hi);
  }
  pan(dx: number, dy: number) { this.goal = null; this.cam.x -= dx / this.cam.z; this.cam.y -= dy / this.cam.z; this.clampCam(); }
  fling(vx: number, vy: number) { this.vel.x = -vx / this.cam.z; this.vel.y = -vy / this.cam.z; }
  stop() { this.vel.x = this.vel.y = 0; this.goal = null; }
  zoom(k: number, px = this.W / 2, py = this.H / 2) {
    const a = this.toWorld(px, py); this.goal = null;
    this.cam.z = clamp(this.cam.z * k, FAR, NEAR);
    const b = this.toWorld(px, py); this.cam.x += a.x - b.x; this.cam.y += a.y - b.y; this.clampCam();
  }
  private farT = 0; private matchT = 0;
  /** Вблизи на обычном экране лёгкие картинки мутнеют: берём крупные, но только для того, что видно. Отъехали надолго: возвращаем лёгкие. */
  private focus(dt: number) {
    const a = this.art, poor = weak && this.quality !== 'high';      // слабому устройству крупные картинки только по просьбе
    if (a.own === 'hi' || poor && a.q === 'lo') return;
    if (!poor && this.cam.z * this.r.resolution > 1.75) { this.farT = 0; if (a.q !== 'hi') { a.q = 'hi'; this.matchT = 0; for (const t of this.trees) t.again(); } }
    else if (a.q === 'hi' && (this.farT += dt) > 20) { a.q = 'lo'; this.matchT = 0; }
    if ((this.matchT -= dt) < 0) { this.matchT = .35; a.match(p => { for (let c: Container | null = p; c; c = c.parent) if (!c.visible || c.culled) return false; return true; }); }
  }
  glide(x: number, y: number, z?: number) { const [wx, wy] = iso(x, y); this.goal = { x: wx, y: wy, z }; }
  /** Камера так, чтобы ферма была видна целиком, но не мельче удобного. */
  fit(now = true) {
    const n = this.g.farm.n, z = clamp(Math.min(this.W / (n * 48 + 120), this.H / (n * 24 + 330)), innerWidth < 700 ? .62 : .75, 1.15);
    const y = n * 12 - 26;
    if (now) { this.cam = { x: 0, y, z }; this.clampCam(); } else this.goal = { x: 0, y, z };
  }

  // ------------------------------------------------------------ картинки, которые догружаются
  private crossfade(p: Pic, old: Texture) {
    if (this.fades.length > 420 || !p.parent) return;
    const g = new Sprite(old); g.anchor.copyFrom(p.anchor); g.position.copyFrom(p.position); g.skew.copyFrom(p.skew);
    g.scale.set(p.scale.x * p.texture.frame.width / old.frame.width, p.scale.y * p.texture.frame.height / old.frame.height);
    g.zIndex = p.zIndex + .001; g.tint = p.tint; g.alpha = p.alpha;
    p.parent.addChild(g); p.fade = 1;
    this.fades.push({ p, g, t: 0 });
  }
  /** Копия нынешней картинки, которая медленно тает: под ней уже можно показать другую. */
  ghostOf(p: Pic, sec = .5) {
    if (!p.isReal || !p.parent || !p.visible || p.destroyed || !this.seen(p.x, p.y, 200)) return;
    const g = new Sprite(p.texture); g.anchor.copyFrom(p.anchor); g.position.copyFrom(p.position); g.skew.copyFrom(p.skew); g.scale.copyFrom(p.scale); g.tint = p.tint; g.zIndex = p.zIndex + .002;
    const a = p.alpha; p.parent.addChild(g);
    let t = 0;
    this.play(dt => { if (g.destroyed) return false; t += dt / sec; g.alpha = a * (1 - t); if (t < 1) return true; g.destroy(); return false; });
  }
  private horizonOf = ''; private grassOf = ''; private sceneT = 0;
  private waves: Water[] = [];
  /** Пришли новые рисунки: луг, горизонт и деревья берут их сразу. Остальное обновляет сама Art. */
  renew() { this.scenery(); for (const t of this.trees) t.again(true); }
  /** Горизонт и трава нынешнего времени года: большие картинки, грузятся после фермы. Моргнула связь - пробуем снова, пока не выйдет. */
  async scenery() {
    clearTimeout(this.sceneT);
    try { await this.paintScene(); } catch { clearTimeout(this.sceneT); this.sceneT = window.setTimeout(() => this.scenery(), 4000); }
  }
  private async paintScene() {
    const im = this.art.man.images, s = this.year.season(), of = (n: string, end: string) => im[`${n}_${s}${end}`] ? `${n}_${s}` : n;
    const g = of('grass', ''), gr = im[g], hn = of('horizon', ''), hz = this.art.own === 'hi' ? im[hn] : im[hn + '_s'] || im[hn];
    this.dressed = s; this.plain = hn === 'horizon';
    const sky = this.art.man.skies, sk = (k: string) => sky[k] || sky[k.replace(/^(spring|summer|autumn|winter)_?/, '')] || undefined;
    this.dome.dress(sky[s] || sky.summer, im[hn + '_eve'] ? sk(`${s}_eve`) : undefined); this.lateOf = '';
    const done = await Promise.allSettled([gr && this.mow(gr[0], hex(this.art.man.lawns[g.slice(6) || 'summer'])), hz && this.horizonOf !== hz[0] && this.hills(hz as [string, number, number])]);
    for (const d of done) if (d.status === 'rejected') throw d.reason;
  }
  private async mow(src: string, colour: number[]) {
    this.grassOf = src;
    const t = await Assets.load<Texture>({ src: '/art/' + src, data: { autoGenerateMipmaps: true, scaleMode: 'linear', addressMode: 'repeat', maxAnisotropy: 8 } });      // луг лежит под углом: без последнего он мылится
    if (this.grassOf === src) this.lawn.texture(t.source, colour);            // пока грузилось, время года могло смениться
  }
  private async hills(hz: [string, number, number]) {
    this.horizonOf = hz[0];
    let t: Texture;
    try { t = await Assets.load<Texture>({ src: '/art/' + hz[0], data: { scaleMode: 'linear' } }); } catch (e) { if (this.horizonOf === hz[0]) this.horizonOf = ''; throw e; }
    if (this.horizonOf !== hz[0]) return;
    const k = FAR_W / hz[1], w = hz[1] * k, h = hz[2] * k, old = this.waves, box = new Container();
    this.waves = [];
    for (let i = -2; i <= 2; i++) { const v = new Water(this.wind, t, i * w - w / 2, TOP, w + .6, h, [.36, .66]); box.addChild(v); this.waves.push(v); }
    this.far.addChild(box);
    let a = 0;
    this.play(dt => { a = Math.min(1, a + dt * 1.2); for (const v of this.waves) v.flow(this.t, a, this.frost, this.gilt, this.late); if (a < 1) return true; old[0]?.parent?.destroy({ children: true }); return false; });
  }
  private lateOf = ''; private late = 0;
  /** Вечерний рисунок горизонта грузим, только когда вечер близко. */
  private async lateScene() {
    const im = this.art.man.images, s = this.year.season(), n = im[`horizon_${s}`] && im[`horizon_${s}_eve`] ? `horizon_${s}_eve` : im.horizon_eve && (s === 'summer' || !im[`horizon_${s}`]) ? 'horizon_eve' : '', f = n && (this.art.own === 'hi' ? im[n] : im[n + '_s'] || im[n]);
    this.lateOf = n || '-';
    if (!f || !this.waves.length) { if (n) this.lateOf = ''; return; }
    const t = await Assets.load<Texture>({ src: '/art/' + f[0], data: { scaleMode: 'linear' } });
    if (this.lateOf === n) for (const v of this.waves) { v.evening(t); (v as Water & { lit?: string }).lit = n; }
  }
  private dressed: Season | '' = ''; private plain = true; private dressT = 0;
  /** Пока нет своего горизонта для зимы и осени, летний припорашиваем снегом или золотим. */
  private get frost() { return this.plain ? this.year.snow : 0; }
  private get gilt() { return this.plain ? this.year.gold : 0; }
  /** Одевает луг по времени года: цвет травы, снег, цветы или опавшие листья. */
  private dress(now = false) {
    if (!now && (this.dressT += 1) % 12) return;
    const y = this.year, real = this.art.man.lawns, own = (s: Season) => { const c = real[s] && hex(real[s]); return c && Math.hypot(...c.map((v, i) => v - LAWN[s][i])) < .2 ? near(LAWN[s], c, .6) : LAWN[s]; };
    let c = near(near(near(own('summer'), own('spring'), y.fresh), own('autumn'), y.gold), LAWN.winter, y.snow), p = near(near(PETALS.summer, PETALS.spring, y.fresh), PETALS.autumn, y.gold > .5 ? 1 : 0);
    const field = this.art.man.lands?.[y.season()] ?? this.art.man.lands?.summer;
    this.lawn.colour(c, y.snow, field ? near(hex(field), c, .25) : null);
    this.lawn.dress(y.snow, .48 + .14 * y.fresh + .3 * y.gold - .1 * y.snow + .2 * this.g.farm.bloom, y.gold > .5 ? 1 : 0, p);
    if (!now && this.dressed && y.season() !== this.dressed) this.scenery();
    if (!now) for (const q of this.meadow as (Pic & { base0?: string })[]) if (q.base0) { const n = y.pick(this.art, q.base0, (hash(q.x | 0, q.y | 0) - .5) * .8); if (n !== q.id) { this.ghostOf(q, 1.5); q.show(n); }
      // зимней картинки ещё нет: летние цветы и травку просто заносит снегом
      if (q.base0.startsWith('deco_')) { q.base = n.endsWith('!winter') || !y.snow ? 1 : Math.max(0, 1 - y.snow * 1.15); if (q.isReal) q.alpha = q.base; }
    }
  }

  // ------------------------------------------------------------ кадр
  private slow = 0; private frames = 0; private steady = 0; private hope = 0; private eased: Ease[] | null = []; private beat = 0;
  /** Листва обновляется через кадр, если кадров и так много или устройство не успевает: глазу незаметно, а батарея целее. */
  half = weak; private quick = false;
  /** Ферму целиком закрыло окно: рисуем её лишь изредка, чтобы не греть телефон. */
  veiled = false; private skip = 0;
  rest(k: number) { return (this.half || this.quick) && ((this.beat + k) & 1) === 0; }
  /** Если устройство не успевает, постепенно упрощаем картинку, а когда оно снова успевает, возвращаем. Тридцать кадров в секунду ещё не повод: столько ставят сами телефоны и ноутбуки, когда берегут заряд.
   *  Чёткость на телефоне трогаем последней, и точек там остаётся не меньше двух на точку страницы. */
  private measure(dt: number) {
    if (this.quality !== 'auto' || document.hidden || this.veiled || this.t < 4) return;
    this.slow = this.slow * .97 + (dt > .04 ? 1 : 0) * .03;
    this.frames = this.slow < .1 ? 0 : this.frames + 1; this.steady = this.slow < .02 ? this.steady + dt : 0;      // отдельные заминки не копим
    const { r, lawn, light, sparks } = this;
    if (this.steady > 20 && this.eased?.length) { [this.half, light.on, lawn.density, this.rich, sparks.limit, r.resolution] = this.eased.pop()!; this.steady = 0; this.hope = this.t + 40; return; }
    if (this.slow < .55 || this.frames < 120) return;
    this.frames = this.slow = 0;
    if (this.t < this.hope) this.eased = null;                       // только вернули, и опять тормозит: значит, это его предел
    const now = (): Ease => [this.half, light.on, lawn.density, this.rich, sparks.limit, r.resolution], was = now(), least = touch ? 2 : 1, plain = () => { this.rich = false; sparks.limit = 70; };
    if (!this.half) this.half = true; else if (touch && light.on) light.on = false; else if (lawn.density > .65) lawn.density = touch ? .6 : .4; else if (light.on) light.on = false;
    else if (touch && this.rich) plain(); else if (r.resolution > least) r.resolution = Math.max(least, r.resolution - .5); else if (this.rich) plain(); else if (!touch) lawn.density = 0;
    if (now().some((v, i) => v !== was[i])) this.eased?.push(was);
  }
  private sweep = 9; cloudTint = 0xffffff;
  private splash = () => { const v = this.view, x = v.x0 + Math.random() * (v.x1 - v.x0), y = Math.max(HORIZON + 60, v.y0) + Math.random() * (v.y1 - Math.max(HORIZON + 60, v.y0)); this.sparks.fly(this.art.has('fx_rainsplash1') ? Math.random() < .5 ? 'fx_rainsplash1' : 'fx_rainsplash2' : 'fx_splash1', { x, y, life: .3, size: 7, grow: .8, alpha: .5 }); };
  setQuality(q: Quality) {
    this.quality = q; this.slow = this.frames = this.steady = this.hope = 0; this.eased = [];
    const low = q === 'low' || q === 'auto' && weak;
    this.half = low; this.light.on = !low; this.rich = !low; this.lawn.density = low ? touch ? .6 : .4 : 1; this.sparks.limit = low ? 90 : 260;
    this.r.resolution = dots(q); this.resize();
  }
  /** Общие часы всех, кто на ферме: время сервера в секундах. Идут плавно, даже когда уточняются. */
  now = Date.now() / 1000; clock = () => Date.now() / 1000;
  /** Чья это ферма: по имени у неё свои птицы и бабочки. */
  place = () => this.g.visit?.name ?? '';
  /** Открыт завод, фермы не видно, а дела на ней идут. Погоду правилам говорим по-прежнему, а надписи, брызги и толчки не копим: иначе всё это разом выскочит, когда игрок вернётся. */
  idle() {
    const { rain } = this.g, { x, y, z } = this.cam; this.weather.tick(9, this.t, this.clock(), this.year.season(), this.W, this.H, x, y, z, 0, () => {}); rain.here = rain.home = this.weather.wet > .35;          // погода идёт и без зрителя: дождь, который кончился, не вернётся вместе с игроком
    for (const v of this.views.values()) v.spring.x = v.spring.v = 0;
    for (const f of this.anims.splice(0)) for (let i = 0; i < 40 && f(.25); i++); this.sparks.clear();
  }
  tick(dt: number) {
    this.t += dt; this.now += dt;
    const lag = this.clock() - this.now; this.now += Math.abs(lag) > 1.5 ? lag : lag * Math.min(1, dt * .7);
    const c = this.cam, t = this.t;
    this.measure(dt); this.focus(dt);
    this.seasons.frame(); this.year.update(this.g.day()); this.dress();
    if (this.goal) { const k = 1 - Math.exp(-dt * 5); c.x += (this.goal.x - c.x) * k; c.y += (this.goal.y - c.y) * k; if (this.goal.z) c.z += (this.goal.z - c.z) * k; if (Math.hypot(this.goal.x - c.x, this.goal.y - c.y) < .6) this.goal = null; this.clampCam(); }
    if (this.vel.x || this.vel.y) { c.x += this.vel.x * dt; c.y += this.vel.y * dt; const k = Math.exp(-dt * 5.5); this.vel.x *= k; this.vel.y *= k; if (Math.hypot(this.vel.x, this.vel.y) < 6) this.vel.x = this.vel.y = 0; this.clampCam(); }
    const hw = this.W / 2 / c.z, hh = this.H / 2 / c.z;
    this.view = { x0: c.x - hw, y0: c.y - hh, x1: c.x + hw, y1: c.y + hh };
    for (const box of [this.root, this.over]) { box.scale.set(c.z); box.position.set(this.W / 2 - c.x * c.z, this.H / 2 - c.y * c.z); }
    this.wind.update(this.now % 86400);
    this.sun = sunlight(this.evening ? this.hour() : 12); this.stretch(Math.min(1, this.sun.eve / .88) * (1 - this.sun.night) * (1 - this.weather.wet));
    const L = this.light, s = this.sun, lit = this.waves.length > 0 && !!(this.waves[0] as Water & { lit?: string }).lit;
    L.eve = s.eve; L.night = s.night;
    if (s.eve > 0 && !this.lateOf) this.lateScene().catch(() => { this.lateOf = '-'; setTimeout(() => { if (this.lateOf === '-') this.lateOf = ''; }, 5000); });
    // свой вечерний рисунок проступает плавно, даже если игру открыли уже вечером
    this.late += ((lit ? Math.min(1, s.eve / .88) * (1 - s.night) : 0) - this.late) * Math.min(1, dt * 2.5); L.own = lit ? Math.min(1, s.eve ? this.late / Math.min(1, s.eve / .88) : 1) : 0;
    this.dome.position.x = c.x; this.dome.own = L.own; this.dome.tick(dt, t, this.view.x1 - this.view.x0, s, this.weather.gloom, this.year.snow);
    const e = this.late, f = s.night; this.cloudTint = (Math.round(255 - 14 * e - 70 * f) << 16) | (Math.round(255 - 72 * e - 80 * f) << 8) | Math.round(255 - 86 * e - 60 * f);
    this.light.gloom = this.weather.gloom; this.light.cold = this.year.snow;
    this.lawn.shade(this.light.on ? 0 : 1);
    this.beat++; this.quick = dt < .021;
    for (const z of this.zones) { z.box.alpha += (z.want - z.box.alpha) * Math.min(1, dt * 11); z.box.visible = z.box.alpha > .01; z.pic.rotation += dt * .09; }
    for (const v of this.views.values()) { v.cull(!this.seen(v.bx, v.by - 50, 170)); v.tick(dt, t); }
    for (const q of this.folk.values()) q.tick(dt);
    this.me.tick(dt); this.ivan.tick(dt); this.pet.tick(dt); this.rig.tick(dt, this.sim.rig); this.house.tick(dt); this.plant.tick(dt); this.wild.tick(dt, t, this.now); this.birds.tick(dt, this.now); this.bees.tick(dt, this.now);
    if (!(this.beat % 40)) this.bloom();
    for (const q of this.grove) { q.hide(!this.seen(q.box.x, q.box.y - 50, 170)); q.tick(dt, t, 0, false); }
    if ((this.sweep -= dt) < 0) { this.sweep = 9; const live = new Set<Texture>(); for (const q of this.trees) { live.add(q.texture); if (q.past) live.add(q.past); } this.seasons.gc(live); }
    this.weather.tick(dt, t, this.now, this.year.season(), this.W, this.H, c.x, c.y, c.z, this.wind.gust(c.x, c.y), this.splash);
    // дождь поливает грядки и там, где игрок, и у него дома: погода у всех одна
    const { rain } = this.g; rain.here = rain.home = this.weather.wet > .35;
    this.anims = this.anims.filter(f => f(dt));
    this.sparks.update(dt);
    // трава расступается под ногами и потом поднимается
    const feet: [number, number, number, number][] = [];
    for (const [w, r, on] of [[this.sim.me, 24, true], [this.sim.ivan, 24, !this.g.visit], [this.sim.pet, 18, true], ...[...this.folk.values()].map(q => [q.k, 24, q.k.seen] as const)] as const) if (on) { const [x, y] = iso(w.x, w.y); if (this.seen(x, y)) feet.push([x, y + 3, r, 1]); if (w.moving) this.lawn.press(w.x, w.y, dt * 3.4); }
    this.lawn.feet = feet;
    this.lawn.soft = !this.light.on || this.r.resolution > 2 ? 1 / (c.z * this.r.resolution) : 0; this.lawn.update(dt, this.view, c.z);
    for (const p of this.meadow) if (!(p.culled = !this.seen(p.x, p.y, 90)) && p.id && p.visible && !/pebbles|rock|stump|sign|mushroom/.test(p.id)) p.skew.x = -this.wind.lean(p.x, p.y, hash(p.x | 0, p.y | 0)) * .1;
    this.waves.forEach(v => v.flow(t, undefined, this.frost, this.gilt, this.late)); this.far.x = c.x * .1;
    const glint = .74 + .2 * Math.sin(t * 5);
    for (const p of this.art.pending) p.alpha = p.steady ? p.base : p.base * glint;
    for (const f of this.fades) { f.t += dt * 3.2; if (f.t >= 1 || f.p.destroyed) { f.g.destroy(); f.t = 2; } else { f.g.alpha = 1 - f.t; f.g.skew.copyFrom(f.p.skew); f.g.position.copyFrom(f.p.position); if (f.p.alpha < f.p.base) f.p.alpha = f.p.base; } }
    if (this.fades.length) this.fades = this.fades.filter(f => f.t < 1);
    this.signals(); this.numbers();
  }
  draw() {
    if (this.veiled && ++this.skip % 30) return;
    const v = this.view, day = [.80, .92, .97, 1], sun = [.98, .84, .68, 1], k = this.light.on ? 0 : this.light.eve;
    this.light.render(this.root, this.over, [v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0], day.map((a, i) => a + (sun[i] - a) * k));
  }
  /** Что за окном: для звука. */
  get mood() { const s = this.sun, y = this.year; return { zoom: Math.min(1.5, this.cam.z), eve: s.eve, night: s.night, rain: this.weather.wet, snow: y.snow, warm: Math.max(0, 1 - y.snow * 2) * (1 - y.gold * .6) }; }
  /** Снимок экрана для проверки. */
  get stats() { return { things: this.things.children.length, atlasWait: this.art.pending.size, density: this.lawn.density, light: this.light.on, res: this.r.resolution, horizon: HORIZON, crops: Object.keys(D.CROPS).length }; }
}
