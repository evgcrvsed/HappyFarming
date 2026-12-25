// Ферма без графики: клетки, рост, засыхание, ферма соседа. Перенос model.py один в один.
// Координаты в полуклетках: грядка занимает 2x2, курица 1x1.
import { D, info } from './data.ts';

export type Kind = 'plot' | 'tree' | 'animal' | 'decor' | 'build';
/** Поля объекта в сохранении. Первые 12 как в старой игре, rot и prev новые. */
export type Row = (string | number | boolean)[];
export interface FarmDump { size: number; objs: Row[]; bloom?: number }
let uid = 0;

export class Obj {
  uid = ++uid;                 // для картинки, в сохранение не попадает
  kind: Kind; id: string; x: number; y: number; w: number; h: number;
  age: number; state: string; wet: number; fert: boolean; pest: string; cared: boolean;
  rot: number;                 // поворот 0..3
  prev: string;                // что росло на грядке в прошлый раз
  constructor(kind: Kind, id: string, x: number, y: number, w: number, h: number, age = 0, state = '', wet = 0, fert = false, pest = '', cared = false, rot = 0, prev = '') {
    this.kind = kind; this.id = id; this.x = x; this.y = y; this.w = w; this.h = h;
    this.age = age; this.state = state; this.wet = wet; this.fert = fert; this.pest = pest; this.cared = cared;
    this.rot = rot; this.prev = prev || (kind === 'plot' ? id : '');
  }
  /** Сколько часов до созревания. */
  get hours(): number {
    if (this.kind === 'plot') return this.id ? D.CROPS[this.id].hours : 0;
    if (this.kind === 'tree' || this.kind === 'animal') return info(this.kind, this.id).hours!;
    if (this.kind === 'build' && this.state) return D.RECIPES[this.state].hours;
    return 0;
  }
  get growing() { return this.kind === 'plot' && this.state === 'crop' && this.age < this.hours; }
  get withered() { return this.kind === 'plot' && this.state === 'crop' && this.age >= this.hours * 2; }
  get ready() {
    if (this.kind === 'plot') return this.state === 'crop' && this.hours <= this.age && this.age < this.hours * 2;
    return this.hours > 0 && this.age >= this.hours;
  }
  /** 0 росток, 1 молодое, 2 взрослое, 3 созрело, 4 засохло. */
  get stage() { return this.withered ? 4 : this.ready ? 3 : Math.min(2, Math.trunc(this.age / this.hours * 3)); }
  /** Игровых часов до готовности с учётом полива. */
  left(): number {
    const rest = Math.max(0, this.hours - this.age);
    if (this.kind !== 'plot') return rest;
    const k = this.pest ? .5 : 1, wet = Math.min(this.wet, rest / (D.WET_BONUS * k));
    return wet + (rest - wet * D.WET_BONUS * k) / k;
  }
  /** Цветёт ли это сейчас: сюда летят пчёлы. Корнеплоды, капуста и злаки им неинтересны. */
  get blooms(): boolean {
    if (this.kind === 'plot') return this.state === 'crop' && !this.withered && this.age > this.hours * .2 && BLOOM.has(D.CROPS[this.id].kind);
    return this.id === 'flowers' || this.id === 'cart' || this.kind === 'tree' && !NOFLOWER.has(this.id);
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }
  dump(): Row {
    const r: Row = [this.kind, this.id, this.x, this.y, this.w, this.h, Math.round(this.age * 1e6) / 1e6, this.state, Math.round(this.wet * 1e6) / 1e6, this.fert, this.pest, this.cared, this.rot, this.prev === this.id ? '' : this.prev];
    while (r.length > 6 && !r[r.length - 1]) r.pop();       // пустой хвост не храним: большая ферма должна влезать в прощальный запрос браузера
    return r;
  }
}

const BLOOM = new Set(['flower', 'herb', 'sun', 'berry', 'vine', 'bush']), NOFLOWER = new Set(['spruce', 'oak', 'hazel', 'honey_fungus']);
/** За столько игровых часов пчёлы одного улья превращают луг в цветущий. */
const MEADOW_HOURS = 48;

export class Farm {
  size: number;
  objs: Obj[] = [];
  hives = 0;                   // сколько на ферме ульев
  bloom = 0;                   // насколько пчёлы опылили луг, 0..1
  private grid = new Map<number, Obj>();
  constructor(size: number) { this.size = size; }
  get n() { return this.size * 2; }
  private key(x: number, y: number) { return y * 1024 + x; }
  at(x: number, y: number): Obj | undefined { return x < 0 || y < 0 || x >= this.n || y >= this.n ? undefined : this.grid.get(this.key(x, y)); }
  /** Свободно ли место. skip - объект, который сейчас переставляют. */
  free(x: number, y: number, w: number, h: number, skip?: Obj): boolean {
    if (x < 0 || y < 0 || x + w > this.n || y + h > this.n) return false;
    for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) { const o = this.grid.get(this.key(i, j)); if (o && o !== skip) return false; }
    return true;
  }
  add(o: Obj): Obj {
    this.objs.push(o);
    if (o.id === 'bee') this.hives++;
    for (let i = o.x; i < o.x + o.w; i++) for (let j = o.y; j < o.y + o.h; j++) this.grid.set(this.key(i, j), o);
    return o;
  }
  remove(o: Obj) {
    const i = this.objs.indexOf(o);
    if (i >= 0) { this.objs.splice(i, 1); if (o.id === 'bee') this.hives--; }
    for (let a = o.x; a < o.x + o.w; a++) for (let b = o.y; b < o.y + o.h; b++) if (this.grid.get(this.key(a, b)) === o) this.grid.delete(this.key(a, b));
  }
  place(kind: Kind, id: string, x: number, y: number, rot = 0): Obj {
    const [w, h] = turned(info(kind, id).size, rot);
    return this.add(new Obj(kind, id, x, y, w, h, 0, '', 0, false, '', false, rot));
  }
  plot(x: number, y: number, state = 'dug', crop = '', age = 0): Obj { return this.add(new Obj('plot', crop, x, y, 2, 2, age, state)); }

  /** Сколько цветов у пчёл: клумбы, деревья и грядки в цвету, а ещё полевые цветы. */
  get flowers() { return this.objs.reduce((n, o) => n + (o.blooms ? 1 : 0), Math.round(this.bloom * 10)); }
  /** Во сколько раз быстрее обычного прибывает мёд: от половины без цветов до двух. */
  get honey() { return Math.min(2, .5 + this.flowers * .05); }

  /** Прошло dh игровых часов. safe - урожай созревает, но не сохнет. */
  advance(dh: number, safe = false) {
    const honey = this.hives ? this.honey : 1;
    if (this.hives) this.bloom = Math.min(1, this.bloom + dh * this.hives / MEADOW_HOURS);
    for (const o of this.objs) {
      if (o.kind === 'plot') {
        if (o.state !== 'crop') continue;
        if (o.growing) {
          const wet = Math.min(dh, o.wet), grow = (wet * D.WET_BONUS + dh - wet) * (o.pest ? .5 : 1);
          o.wet = Math.max(0, o.wet - dh);
          o.age += grow;
          if (o.age >= o.hours) {
            o.pest = '';
            if (safe) o.age = o.hours;
          }
        } else if (!safe) o.age += dh;
      } else {
        const h = o.hours;
        if (h) o.age = Math.min(h, o.age + (o.id === 'bee' ? dh * honey : dh));
      }
    }
  }
  water(o: Obj) { o.wet = o.hours / 3; }
  fertilize(o: Obj) { o.fert = true; o.age = Math.min(o.hours, o.age + o.hours * D.FERT_BONUS); }
  dump(): FarmDump { return { size: this.size, objs: this.objs.map(o => o.dump()), ...(this.bloom ? { bloom: Math.round(this.bloom * 1e6) / 1e6 } : {}) }; }
  static load(d: FarmDump): Farm {
    const f = new Farm(d.size);
    f.bloom = Math.max(0, Math.min(1, Number(d.bloom) || 0));
    for (const r of d.objs) f.add(new Obj(...(r as [Kind, string, number, number, number, number])));
    return f;
  }
}

/** Размер предмета после поворота: на четверть оборота ширина и длина меняются местами. */
export const turned = ([w, h]: [number, number], rot: number): [number, number] => rot % 2 ? [h, w] : [w, h];

export function starter(): Farm {
  const f = new Farm(D.START_SIZE);
  for (let i = 0; i < 4; i++) {
    f.plot(4 + i * 2, 6, 'crop', 'radish', i < 2 ? 4 : 1.5);
    f.plot(4 + i * 2, 8);
  }
  f.place('tree', 'cherry', 0, 5);
  f.place('tree', 'cherry', 0, 7);
  f.place('decor', 'flowers', 0, 9);
  return f;
}

/** Случайность, которая для одного слова всегда одинакова. */
export function seeded(word: string): () => number {
  let s = 2166136261;
  for (let i = 0; i < word.length; i++) s = Math.imul(s ^ word.charCodeAt(i), 16777619);
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Ферма соседа: всегда одинаковая планировка, посадки зависят от уровня. */
export function neighbourFarm(name: string, level: number): Farm {
  const r = seeded(name), choice = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)], int = (a: number, b: number) => a + Math.floor(r() * (b - a));
  const f = new Farm(choice([8, 10, 10, 12])), n = f.n;
  const upTo = (t: Record<string, { lvl: number }>, l: number) => Object.keys(t).filter(k => t[k].lvl <= l && k !== 'bee');
  const trees = upTo(D.TREES, level + 6), beasts = upTo(D.ANIMALS, level + 10), crops = upTo(D.CROPS, level + 6).filter(k => !D.CROPS[k].season);
  const t = choice(trees);
  for (let i = 0; i < n; i++) { const o = f.place('tree', t, i, 0); o.age = o.hours * r(); }
  for (let i = 2; i < n - 2; i += 2) f.place('decor', choice(['fence', 'flowers', 'bush']), 0, i);
  const split = 6 + int(0, (n - 12) / 2) * 2;
  for (let y = 2; y < n - 2; y += 2) {
    const crop = choice(crops);
    for (let x = 2; x < split; x += 2) { const o = f.plot(x, y, 'crop', crop); o.age = o.hours * (.1 + r() * .5); }
  }
  for (let i = 0; i < 12 + Math.floor(n / 2); i++) {
    const beast = choice(beasts), decor = choice(['hay', 'scarecrow', 'gnome', 'pond', 'lamp', 'bench', 'barrel', 'birdhouse']);
    const [kind, id] = r() < .5 ? ['animal' as const, beast] : ['decor' as const, decor];
    const [w, h] = info(kind, id).size, x = int(split + 1, n - 1), y = int(2, n - 1);
    if (f.free(x, y, w, h)) { const o = f.place(kind, id, x, y); o.age = o.hours * r(); }
  }
  return f;
}
export const neighbourLevel = (name: string, level: number) => Math.max(2, level - 3 + Math.floor(seeded(name + 'lvl')() * 16));
