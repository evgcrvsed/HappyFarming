// Завод: ленты, станки, груз, закупка и продажа. Считается не по кадрам, а по событиям: каждый станок сам знает, когда ему снова есть что делать.
// Поэтому ночь без игрока считается за миг, а на экране груз едет плавно. Одни и те же правила работают в браузере и на сервере.
import { buyable, D, FUEL, GOODS, MACHINES, MAKES, pieceCost, pieces, SUPPLY, itemPrice, type Make } from './data.ts';

/** Стороны: 0 вправо-вниз, 1 влево-вниз, 2 влево-вверх, 3 вправо-вверх. */
export const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const back = (d: number) => (d + 2) & 3, EPS = 1e-9;
/** Расстояние между грузом на ленте и место, где он ждёт у края: в клетках. */
export const GAP = .5, REST = .25;
/** Скорость лент, клеток в секунду. */
export const PACE: Record<string, number> = { belt: 2, fast: 4, bridge: 4 };
/** Во сколько раз быстрее станок после улучшений и во сколько раз дороже каждое. */
export const BOOST = [1, 1.5, 2, 3], UPGRADE = [1.5, 3, 6];
/** Цеха: ширина, глубина, цена, с какого уровня завода и сколько в них своей энергии. */
export const HALLS: [w: number, h: number, cost: number, lvl: number, power: number][] = [[16, 12, 0, 1, 16], [22, 14, 1500, 2, 24], [28, 18, 6000, 3, 34], [36, 22, 20000, 5, 48], [44, 26, 60000, 7, 64]];
/** Сколько опыта завода нужно для следующего уровня. */
export const NEED = [60, 260, 700, 1600, 3200, 6000, 10000, 16000, 25000], TOP = NEED.length + 1;
/** Без присмотра завод работает не дольше восьми часов. */
export const SHIFT = 8 * 3600;
/** Партия, которую привозит грузовик, и сколько секунд он едет. */
const BATCH = 24, TRIP = 9;
/** Доля прибыли, когда спрос кончился и берут только оптом. */
const BULK = .1;
/** Сколько штук копит бункер. */
export const BUNKER = 80;

/** Станок в сохранении: что это, где стоит, поворот, настройка, улучшения, что внутри, выключен ли, число из настроек. */
export type Row = [id: string, x: number, y: number, rot?: number, set?: string, lvl?: number, bag?: string, off?: number, num?: number];
export interface Deal { who: string; item: string; n: number; gold: number; xp: number }
export interface Plan { name: string; w: number; h: number; rows: Row[] }
export interface Plant {
  name: string; hall: number; lvl: number; xp: number; t: number; rows: Row[]; purse: number; keep: number;
  /** Неполные ящики: сколько штук урожая не хватило до целого. */
  loose: Record<string, number>;
  /** Сколько на заводе купленного урожая, в штуках. На склад фермы он не попадает, вместо него возвращаются монеты: иначе заказы соседей можно было бы закрывать, ничего не выращивая. */
  bought: Record<string, number>;
  /** Спрос: сколько ещё возьмут по полной цене и когда это посчитали. */
  want: Record<string, [number, number]>;
  made: Record<string, number>; deals: Deal[]; plans: Plan[];
}
/** Чьи деньги и чей склад. */
export interface Owner { gold: number; items: Record<string, number> }

export type WorkEv = { t: 'made'; u: Unit; item: string } | { t: 'sold'; u: Unit; item: string; gold: number } | { t: 'store'; u: Unit; item: string } | { t: 'order'; u: Unit; item: string; gold: number } | { t: 'level'; lvl: number } | { t: 'new'; item: string };

let uid = 0;
export class Unit {
  uid = ++uid; id: string; x: number; y: number; rot: number; set: string; lvl: number; bag: string; off: boolean; num: number;
  node: Node | null = null;
  constructor([id, x, y, rot = 0, set = '', lvl = 0, bag = '', off = 0, num = 0]: Row) { this.id = id; this.x = x; this.y = y; this.rot = rot; this.set = set; this.lvl = lvl; this.bag = bag; this.off = !!off; this.num = num; }
  get kind() { return MACHINES[this.id]; }
  get w() { return this.kind.size[0]; }
  get h() { return this.kind.size[1]; }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }
  get belt() { return this.id === 'belt' || this.id === 'fast'; }
  get make(): Make | null { const m = this.kind.group === 'make' ? MAKES[this.set] : undefined; return m && m.by === this.id ? m : null; }
  row(): Row { const r: Row = [this.id, this.x, this.y, this.rot, this.set, this.lvl, this.bag, +this.off, this.num]; while (r.length > 3 && !r[r.length - 1]) r.pop(); return r; }
}

/** Среднее за последнюю минуту: сколько штук или монет в минуту. */
export class Meter { private v = 0; private t = 0; add(t: number, n = 1) { this.v = this.at(t) + n; this.t = t; } at(t: number) { return this.v * Math.exp((this.t - t) / 60); } }

type Link = { to: Node; dir: number };
/** Всё, что держит груз. take - принять штуку, которая едет в сторону dir. */
abstract class Node {
  due = Infinity; private queue: Node[] = [];
  readonly w: Works; readonly u: Unit;
  constructor(w: Works, u: Unit) { this.w = w; this.u = u; }
  abstract act(t: number): void;
  take(_item: string, _dir: number, _t: number): boolean { return false; }
  /** Сейчас не взял: позовёт того, кто ждёт, когда появится место. */
  wait(n: Node, _t: number) { if (!this.queue.includes(n)) this.queue.push(n); }
  /** first - при равном времени раньше остальных: кто уже ждал, тот и проходит, иначе на полной ленте боковой вход не дождался бы никогда. */
  wake(t: number, first = false) { if (t < this.due - EPS) { this.due = t; this.w.push(t, this, first); } }
  freed(t: number) { if (this.queue.length) { const q = this.queue; this.queue = []; for (const n of q) n.wake(t, true); } }
  /** Что внутри, строкой для сохранения. */
  abstract bag(t: number): string;
}
const count = (m: Map<string, number>) => [...m].filter(q => q[1] > 0).map(([k, n]) => `${k}:${n}`).join(' ');
const parse = (s = '') => { const m = new Map<string, number>(); for (const q of s.split(' ')) { const [k, n] = q.split(':'); if (known(k) && +n > 0) m.set(k, Math.min(999, Math.floor(+n))); } return m; };
/** Есть ли в игре такой груз. */
export const known = (k: unknown): k is string => typeof k === 'string' && k.length > 1 && (k[0] === '%' ? Object.hasOwn(GOODS, k.slice(1)) : k[0] === '#' ? Object.hasOwn(D.TREES, k.slice(1)) : k[0] === '@' ? Object.hasOwn(D.ANIMALS, k.slice(1)) : k[0] === '$' ? Object.hasOwn(D.RECIPES, k.slice(1)) : Object.hasOwn(D.CROPS, k));

/** Лента от начала до ближайшей развилки: очередь, в которой каждый едет не ближе GAP к соседу. */
export class Line extends Node {
  items: string[] = []; t0: number[] = []; dirs: number[] = [];
  cells: Unit[]; next: Link | null = null; readonly v: number; readonly len: number; private last = -1e9; private came = -1e9;
  /** С какого времени груз стоит у края, потому что дальше занято. */
  held = 0;
  constructor(w: Works, cells: Unit[], v: number, len = cells.length) { super(w, cells[0]); this.cells = cells; this.v = v; this.len = len; }
  private get room() { return Math.max(1, Math.round(this.len / GAP)); }
  override take(item: string, dir: number, t: number): boolean {
    if (this.u.id === 'bridge' && dir === back(this.u.rot) || this.items.length >= this.room || t < this.came + GAP / this.v - EPS) return false;
    this.items.push(item); this.t0.push(t); this.dirs.push(dir); this.came = t;
    if (this.items.length === 1) this.wake(this.ripe());
    return true;
  }
  /** Когда первый в очереди доедет до края. */
  private ripe() { return Math.max(this.t0[0] + this.len / this.v, this.last + GAP / this.v); }
  override wait(n: Node, t: number) { if (this.items.length < this.room) n.wake(Math.max(t, this.came + GAP / this.v), true); else super.wait(n, t); }
  act(t: number) {
    if (!this.items.length) return;
    const r = this.ripe();
    if (t < r - EPS) { this.wake(r); return; }
    if (!this.next || !this.next.to.take(this.items[0], this.next.dir, t)) { this.held ||= t; this.next?.to.wait(this, t); return; }
    this.items.shift(); this.t0.shift(); this.dirs.shift(); this.last = t; this.held = 0;
    if (this.items.length) this.wake(this.ripe());
    this.freed(t);
  }
  /** Где сейчас груз номер i: от начала ленты, в клетках. Меньше нуля - ещё въезжает. */
  at(i: number, t: number) { const end = this.len - REST; return Math.min(this.v * (t - this.t0[i]) - REST, Math.min(end, end - GAP + this.v * (t - this.last)) - i * GAP); }
  /** Кладёт сохранённый груз обратно: места идут от края к началу. Возвращает, что не поместилось. */
  fill(list: { item: string; p: number; dir: number }[], t: number): string[] {
    let top = this.len - REST; const lost: string[] = [];
    for (const q of list) {
      const p = Math.min(q.p, top);
      if (p < -REST - EPS || this.items.length >= this.room) { lost.push(q.item); continue; }
      this.items.push(q.item); this.dirs.push(q.dir); this.came = t - (p + REST) / this.v; this.t0.push(this.came); top = p - GAP;
    }
    if (this.items.length) this.wake(Math.max(t, this.ripe()));
    return lost;
  }
  bag() { return ''; }
}

/** Развилка, сортировщик и перелив: держат одну штуку и решают, куда её отдать. */
class Hub extends Node {
  item = ''; from = 0; private ready = 0; private turn = 0; outs: (Link | null)[] = [];
  override take(item: string, dir: number, t: number) { if (this.item) return false; this.item = item; this.from = dir; this.wake(this.ready = t + .12); return true; }
  private ways(): number[] {
    const f = this.from, a = this.turn & 1 ? 1 : 3, sides = [(f + a) & 3, (f + a + 2) & 3];
    if (this.u.id === 'router') return [1, 2, 3, 4].map(i => (this.turn + i) & 3).filter(d => d !== back(f));
    if (this.u.id === 'gate') return [f, ...sides];
    return !this.u.set || (this.item === this.u.set) !== !!this.u.num ? [f] : sides;
  }
  act(t: number) {
    if (!this.item) return;
    if (t < this.ready - EPS) { this.wake(this.ready); return; }
    const ways = this.ways();
    for (const d of ways) { const l = this.outs[d]; if (l?.to.take(this.item, l.dir, t)) { this.turn = this.u.id === 'router' ? d : this.turn + 1; this.item = ''; this.freed(t); return; } }
    for (const d of ways) this.outs[d]?.to.wait(this, t);
  }
  bag() { return this.item ? `${this.item}:${this.from}` : ''; }
  fill(s: string, t: number) { const [k, d] = s.split(':'); if (known(k)) { this.item = k; this.from = +d & 3; this.wake(this.ready = t); } }
}
/** Перекрёсток: четыре независимые дорожки. */
class Cross extends Node {
  slot = ['', '', '', '']; private ready = [0, 0, 0, 0]; outs: (Link | null)[] = [];
  override take(item: string, dir: number, t: number) { if (this.slot[dir]) return false; this.slot[dir] = item; this.wake(this.ready[dir] = t + .25); return true; }
  act(t: number) {
    let next = Infinity, free = false;
    for (let d = 0; d < 4; d++) {
      if (!this.slot[d]) continue;
      if (t < this.ready[d] - EPS) { next = Math.min(next, this.ready[d]); continue; }
      const l = this.outs[d];
      if (l?.to.take(this.slot[d], l.dir, t)) { this.slot[d] = ''; free = true; } else l?.to.wait(this, t);
    }
    if (next < Infinity) this.wake(next);
    if (free) this.freed(t);
  }
  bag() { return this.slot.map((k, d) => k && `${k}:${d}`).filter(Boolean).join(' '); }
  fill(s: string, t: number) { for (const q of s.split(' ')) { const [k, d] = q.split(':'); if (known(k)) { this.slot[+d & 3] = k; this.wake(t); } } }
}

/** Кто раздаёт груз соседям: по очереди, чтобы всем досталось. */
abstract class Giver extends Node {
  links: Link[] = []; private turn = 0; protected next = 0;
  protected give(item: string, t: number): boolean {
    const { links } = this;
    for (let i = 1; i <= links.length; i++) { const k = (this.turn + i) % links.length, l = links[k]; if (l.to.take(item, l.dir, t)) { this.turn = k; return true; } }
    return false;
  }
  protected hold(t: number) { for (const l of this.links) l.to.wait(this, t); }
}

export class Maker extends Giver {
  have = new Map<string, number>(); out = new Map<string, number>(); end = Infinity; private left = 0; private since = 0; private flip = 0;
  /** Во сколько раз быстрее обычного работает сейчас. */
  get speed() { return BOOST[this.u.lvl] * this.w.ratio; }
  /** Доля готовности, 0..1. */
  done(t: number) { const m = this.u.make; return !m || this.end === Infinity ? 0 : Math.max(0, Math.min(1, 1 - (this.left - (t - this.since) * this.speed) / m.sec)); }
  get full() { const m = this.u.make; return !!m && Object.entries(m.gives).some(([k, n]) => (this.out.get(k) ?? 0) > n * 2); }
  /** Чего не хватает, чтобы начать. */
  get lacks() { const m = this.u.make; return m ? Object.keys(m.need).filter(k => (this.have.get(k) ?? 0) < m.need[k]) : []; }
  override take(item: string, _dir: number, t: number) {
    const need = this.u.off ? 0 : this.u.make?.need[item] ?? 0, h = this.have.get(item) ?? 0;
    if (!need || h >= need * 2 + 1) return false;
    this.have.set(item, h + 1); this.begin(t);
    return true;
  }
  private begin(t: number) {
    const m = this.u.make;
    if (this.end < Infinity || !m || this.u.off || this.full || this.lacks.length) return;
    for (const [k, n] of Object.entries(m.need)) { this.have.set(k, this.have.get(k)! - n); this.w.meter('used', k).add(t, n); }
    this.start(m.sec, t); this.freed(t);
  }
  private start(left: number, t: number) { this.left = left; this.since = t; this.wake(this.end = t + left / this.speed); }
  /** Энергии стало больше или меньше: работа продолжается с другой скоростью. */
  retime(t: number, was: number) { if (this.end < Infinity) { const left = Math.max(0, this.left - (t - this.since) * BOOST[this.u.lvl] * was); this.due = Infinity; this.start(left, t); this.wake(t); } }
  act(t: number) {
    const m = this.u.make;
    if (m && t >= this.end - EPS) {
      this.end = Infinity; for (const [k, n] of Object.entries(m.need)) this.w.gone(k, n);
      for (const [k, n] of Object.entries(m.gives)) { this.out.set(k, (this.out.get(k) ?? 0) + n); this.w.produced(this.u, k, n, t); }
      this.w.learn(m); this.begin(t);
    }
    this.pour(t);
    if (this.end < Infinity) this.wake(this.end);
  }
  private pour(t: number) {
    const list = [...this.out].filter(q => q[1] > 0);
    if (!list.length) return;
    if (t < this.next - EPS) { this.wake(this.next); return; }
    for (let i = 1; i <= list.length; i++) {
      const [k, n] = list[(this.flip + i) % list.length];
      if (!this.give(k, t)) continue;
      this.flip = (this.flip + i) % list.length; this.out.set(k, n - 1); this.next = t + .22; this.begin(t);
      if (n > 1 || list.length > 1) this.wake(this.next);
      return;
    }
    this.hold(t);
  }
  bag(t: number) { const work = this.end < Infinity ? Math.round(this.done(t) * 100) || 1 : 0, s = [count(this.have), count(this.out), work || '']; while (s.length && !s[s.length - 1]) s.pop(); return s.join('|'); }
  fill(s: string, t: number) { const [a, b, k] = s.split('|'), m = this.u.make; this.have = parse(a); this.out = parse(b); if (m && +k > 0) this.start(m.sec * (1 - Math.min(100, +k) / 100), t); else this.begin(t); this.wake(t); }
}

/** Подача: сначала то, что лежит на складе, потом заказ грузовиком. num: 0 - склад и докупать, 1 - только склад, 2 - только покупать. */
export class Out extends Giver {
  have = 0; private due2 = 0; private mine = 0; poor = false;      // mine - сколько штук со своего склада
  /** Едет ли заказ и когда приедет. */
  get coming() { return this.due2; }
  act(t: number) {
    const { u, w } = this, item = u.set;
    if (!item || u.off) return;
    if (this.due2 && t >= this.due2 - EPS) { this.have += BATCH; this.due2 = 0; }
    if (this.have < BATCH / 2 && !this.due2) {
      if (u.num !== 2 && w.grab(item)) { this.have += pieces(item); this.mine += pieces(item); }
      else if (u.num !== 1 && buyable(item)) { this.poor = !w.order(u, item, t); if (!this.poor) this.wake(this.due2 = t + TRIP / BOOST[u.lvl]); else if (!this.have) this.wake(t + 5); }
      else if (!this.have) { w.hungry.add(this); return; }
    }
    if (!this.have) { if (this.due2) this.wake(this.due2); return; }
    if (t < this.next - EPS) { this.wake(this.next); return; }
    if (this.give(item, t)) { this.have--; if (this.mine > 0) this.mine--; else if (u.num !== 1) { w.paid += pieceCost(item); w.spent.add(t, pieceCost(item)); } this.next = t + .4 / BOOST[u.lvl]; this.wake(this.next); } else { this.hold(t); if (this.due2) this.wake(this.due2); }
  }
  bag(t: number) { return this.have || this.due2 ? `${this.have}|${this.due2 ? Math.max(1, Math.ceil(this.due2 - t)) : ''}` : ''; }
  fill(s: string, t: number) { const [a, b] = s.split('|'); this.have = Math.max(0, Math.min(99, +a || 0)); if (+b > 0) this.due2 = t + Math.min(TRIP, +b); this.wake(t); }
}
/** Приёмка на склад. set - брать только это, num - не больше стольких на складе. */
class In extends Node {
  override take(item: string, _dir: number, t: number) {
    const { u, w } = this;
    if (u.off || u.set && u.set !== item || u.num && w.stock(item) >= u.num) return false;
    w.put(item, 1); w.meter('stored', item).add(t); w.on({ t: 'store', u, item });
    return true;
  }
  act() {} bag() { return ''; }
}
/** Отгрузка: продаёт сразу. set - только это, num 1 - только пока берут по полной цене. */
class Ship extends Node {
  override take(item: string, _dir: number, t: number) {
    const { u, w } = this;
    if (u.off || u.set && u.set !== item || u.num && w.demand(item, t) < 1) return false;
    w.sell(u, item, t); return true;
  }
  override wait(n: Node, t: number) { if (this.u.num && !this.u.off) n.wake(t + 20); else super.wait(n, t); }
  act() {} bag() { return ''; }
}
class Bunker extends Giver {
  have = new Map<string, number>(); private flip = 0;
  get total() { let n = 0; for (const v of this.have.values()) n += v; return n; }
  override take(item: string, _dir: number, t: number) { const { u } = this; if (u.off || u.set && u.set !== item || this.total >= BUNKER) return false; this.have.set(item, (this.have.get(item) ?? 0) + 1); this.wake(Math.max(t, this.next)); return true; }
  act(t: number) {
    const list = [...this.have].filter(q => q[1] > 0);
    if (!list.length) return;
    if (t < this.next - EPS) { this.wake(this.next); return; }
    for (let i = 1; i <= list.length; i++) { const at = (this.flip + i) % list.length, [k, n] = list[at]; if (!this.give(k, t)) continue; this.flip = at; if (n > 1) this.have.set(k, n - 1); else this.have.delete(k); this.wake(this.next = t + .22); this.freed(t); return; }
    this.hold(t);
  }
  bag() { return count(this.have); }
  fill(s: string, t: number) { this.have = parse(s); this.wake(t); }
}
export class Steam extends Node {
  fuel = new Map<string, number>(); till = 0;
  burning(t: number) { return this.till > t + EPS; }
  override take(item: string, _dir: number, t: number) { let n = 0; for (const v of this.fuel.values()) n += v; if (!FUEL[item] || this.u.off || n >= 6) return false; this.fuel.set(item, (this.fuel.get(item) ?? 0) + 1); this.light(t); return true; }
  private light(t: number) {
    if (this.burning(t) || this.u.off) return;
    for (const [k, n] of this.fuel) { if (n > 1) this.fuel.set(k, n - 1); else this.fuel.delete(k); this.wake(this.till = t + FUEL[k]); this.w.meter('used', k).add(t); this.w.gone(k, 1); this.w.repower(t); this.freed(t); return; }
  }
  act(t: number) { if (!this.burning(t)) { this.light(t); this.w.repower(t); } else this.wake(this.till); }
  bag(t: number) { const left = Math.ceil(this.till - t); return left > 0 || this.fuel.size ? `${count(this.fuel)}|${Math.max(0, left)}` : ''; }
  fill(s: string, t: number) { const [a, b] = s.split('|'); this.fuel = parse(a); if (+b > 0) this.wake(this.till = t + Math.min(99, +b)); this.wake(t); }
}

export const STATES = { work: 'Работает', slow: 'Мало энергии', need: 'Ждёт сырьё', full: 'Ждёт, пока заберут готовое', set: 'Не настроен', off: 'Выключен', money: 'Мало монет', idle: 'Пусто', end: 'Никуда не ведёт' } as const;
export type State = keyof typeof STATES;

export function newPlant(): Plant { return { name: '', hall: 0, lvl: 1, xp: 0, t: 0, rows: starter(), purse: 0, keep: 200, loose: {}, bought: {}, want: {}, made: {}, deals: [], plans: [] }; }
/** Линия, которая работает с первой минуты: из кукурузы и морской воды получаются лепёшки. */
export function starter(): Row[] {
  const belt = (x: number, y: number, rot: number, n: number): Row[] => Array.from({ length: n }, (_, i) => ['belt', x + DX[rot] * i, y + DY[rot] * i, rot] as Row);
  return [
    ['out', 1, 2, 0, 'corn', 0, '', 0, 2], ...belt(2, 2, 0, 2), ['mill', 4, 2, 0, 'flour'], ...belt(6, 2, 0, 3), ['stove', 9, 2, 0, 'corncake'], ['out', 9, 1, 1, '%water', 0, '', 0, 2], ...belt(11, 2, 0, 2), ['ship', 13, 2],
    ['out', 1, 7, 0, '%sea', 0, '', 0, 2], ...belt(2, 7, 0, 2), ['evap', 4, 6, 0, 'salt'], ...belt(6, 6, 0, 3), ...belt(9, 6, 3, 3),
  ];
}

const whole = (v: unknown, hi = 1e9) => typeof v === 'number' && v > 0 && v <= hi ? Math.floor(v) : 0;
/** Приводит сохранённый завод к порядку: мусор и то, чего в игре больше нет, пропадает. */
export function cleanPlant(p: any): Plant {
  const n = newPlant(), obj = (v: any): Record<string, any> => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, list = (v: any): any[] => Array.isArray(v) ? v : [];
  if (!p || typeof p !== 'object' || !Array.isArray(p.rows)) return n;
  const nums = (v: any, ok: (k: string) => boolean) => Object.fromEntries(Object.entries(obj(v)).filter(([k, q]) => ok(k) && whole(q)).map(([k, q]) => [k, whole(q)])), hall = Math.min(HALLS.length - 1, whole(p.hall));
  return {
    name: typeof p.name === 'string' ? p.name.slice(0, 30) : '', hall, lvl: Math.max(1, Math.min(TOP, whole(p.lvl))), xp: whole(p.xp), t: typeof p.t === 'number' && p.t > 0 ? p.t : 0, rows: cleanRows(p.rows, HALLS[hall][0], HALLS[hall][1]), purse: typeof p.purse === 'number' && p.purse > 0 && p.purse < 10 ? p.purse : 0, keep: typeof p.keep === 'number' ? whole(p.keep) : n.keep,
    loose: nums(p.loose, known), bought: nums(p.bought, known), made: nums(p.made, k => Object.hasOwn(GOODS, k)), want: Object.fromEntries(Object.entries(obj(p.want)).filter(([k, v]) => Object.hasOwn(GOODS, k) && Array.isArray(v) && v.every((q: unknown) => typeof q === 'number' && Number.isFinite(q)))) as Plant['want'],
    deals: list(p.deals).filter(d => d && known(d.item) && whole(d.n) && whole(d.gold)).slice(0, 3).map(d => ({ who: String(d.who).slice(0, 40), item: d.item, n: whole(d.n), gold: whole(d.gold), xp: whole(d.xp) })),
    plans: list(p.plans).filter(q => q && Array.isArray(q.rows)).slice(0, PLANS).map(q => ({ name: String(q.name ?? '').slice(0, 24), w: Math.min(44, whole(q.w)) || 1, h: Math.min(44, whole(q.h)) || 1, rows: cleanRows(q.rows, 44, 44) })),          // чертёж могли сохранить повёрнутым
  };
}
export const PLANS = 12;
export function cleanRows(rows: unknown[], w: number, h: number): Row[] {
  const used = new Set<number>(), out: Row[] = [];
  for (const r of rows) {
    if (!Array.isArray(r) || typeof r[0] !== 'string' || !Object.hasOwn(MACHINES, r[0]) || !Number.isInteger(r[1]) || !Number.isInteger(r[2])) continue;
    const [id, x, y] = r as Row, [a, b] = MACHINES[id].size, cells: number[] = [];
    if (x < 0 || y < 0 || x + a > w || y + b > h) continue;
    for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) cells.push((y + j) * 64 + x + i);
    if (cells.some(c => used.has(c))) continue;
    for (const c of cells) used.add(c);
    const set = typeof r[4] === 'string' && (MACHINES[id].group === 'make' ? Object.hasOwn(MAKES, r[4]) && MAKES[r[4]].by === id : known(r[4])) ? r[4] : '';
    out.push(new Unit([id, x, y, whole(r[3], 3), set, whole(r[5], 3), typeof r[6] === 'string' && r[6].length < 600 && /^[\w@#$%:| -]*$/.test(r[6]) ? r[6] : '', r[7] ? 1 : 0, whole(r[8], 9999)]).row());
  }
  return out;
}

export class Works {
  p: Plant; s: Owner; units: Unit[] = [];
  /** Растёт, когда что-то построили или настроили: картинка сверяется по нему. */
  turn = 0;
  t = 0; ratio = 1; supply = 0; demandE = 0;
  on: (e: WorkEv) => void = () => {};
  hungry = new Set<Node>();
  rnd: () => number = Math.random;
  /** Что считаем за минуту: made и used по товарам, а ещё приход и расход монет. */
  private meters = new Map<string, Meter>(); income = new Meter(); spent = new Meter();
  private grid = new Map<number, Unit>(); private heap: [number, number, Node][] = []; private seq = 0;
  lines: Line[] = [];
  private past: { rows: Row[]; worth: number }[] = [];

  constructor(p: Plant, s: Owner) { this.p = p; this.s = s; this.t = p.t; this.load(p.rows); while (p.deals.length < 3) p.deals.push(this.newDeal()); }
  get hall() { return HALLS[this.p.hall]; }
  get W() { return this.hall[0]; }
  get H() { return this.hall[1]; }
  meter(kind: string, item: string) { const k = kind + item; let m = this.meters.get(k); if (!m) this.meters.set(k, m = new Meter()); return m; }
  rate(kind: 'made' | 'used' | 'sold' | 'stored', item: string) { return this.meters.get(kind + item)?.at(this.t) ?? 0; }

  // ------------------------------------------------------------ ход времени
  push(t: number, n: Node, first = false) { const { heap } = this; let i = heap.push([t, first ? this.seq++ - 1e15 : this.seq++, n]) - 1; const v = heap[i]; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] < v[0] || heap[p][0] === v[0] && heap[p][1] < v[1]) break; heap[i] = heap[p]; i = p; } heap[i] = v; }
  private pop() {
    const { heap } = this, top = heap[0], v = heap.pop()!, less = (a: [number, number, Node], b: [number, number, Node]) => a[0] < b[0] || a[0] === b[0] && a[1] < b[1];
    if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && less(heap[c + 1], heap[c])) c++; if (!less(heap[c], v)) break; heap[i] = heap[c]; i = c; } heap[i] = v; }
    return top;
  }
  /** Прошло sec секунд. most - сколько событий не жалко посчитать: груз, который без конца катается по кругу, не должен подвесить игру. Возвращает, сколько секунд посчитано. */
  run(sec: number, most = Infinity): number {
    const from = this.t, end = from + sec, { heap } = this; let n = 0;
    while (heap.length && heap[0][0] <= end) {
      const [t, , node] = this.pop();
      if (node.due !== t) continue;                                                       // уже разбудили раньше
      if (++n > most) { node.due = Infinity; node.wake(t); return this.t - from; }
      this.t = Math.max(this.t, t); node.due = Infinity; node.act(this.t);
    }
    this.t = end;
    return sec;
  }
  private learnt = 0;
  /** На сколько монет покупного сырья ушло на ленты. */
  paid = 0;
  /** Игрока не было sec секунд. Считаем первые минуты честно, а дальше завод идёт тем же ходом, пока что-нибудь не кончится: сырьё на складе или деньги. */
  away(sec: number) {
    let left = Math.min(sec, SHIFT); const { p, s } = this, stock = () => { const m = new Map<string, number>(); for (const [k, n] of Object.entries(s.items)) if (known(k)) m.set(k, n * pieces(k)); for (const [k, n] of Object.entries(p.loose)) m.set(k, (m.get(k) ?? 0) + n); return m; };
    this.lazy = true;
    for (let budget = 5e5; left > 0 && budget > 0;) {
      const n0 = this.seq, warm = Math.min(left, 600); this.run(warm, Math.min(budget, 1e5)); left -= warm;      // сначала то, что ехало, доедет, а новое разгонится
      if (left <= 0) break;
      const was = stock(), made = { ...p.made }, sold = new Map(this.tally), paid = this.paid, xp = this.learnt, probe = Math.min(left, 900);
      const ran = this.run(probe, Math.min(budget, 1e5)); budget -= Math.max(2000, this.seq - n0);
      left -= probe;
      if (left <= 0) break;
      if (ran < 1) { this.t += left; break; }
      // чего и сколько прибавляется за секунду
      const now = stock(), flow = [...new Set([...was.keys(), ...now.keys()])].map(k => [k, ((now.get(k) ?? 0) - (was.get(k) ?? 0)) / ran] as const).filter(q => q[1]), cost = (this.paid - paid) / ran;
      const sales = [...this.tally].map(([k, n]) => [k, (n - (sold.get(k) ?? 0)) / ran] as const).filter(q => q[1] > 0), bulk = sales.reduce((n, [k, v]) => n + v * (k[0] === '%' && GOODS[k.slice(1)].gain ? GOODS[k.slice(1)].cost + GOODS[k.slice(1)].gain * BULK : this.price(k)), 0);
      let T = left;
      for (const [k, v] of flow) if (v < 0) T = Math.min(T, (now.get(k) ?? 0) / -v);
      for (const u of this.units) if (u.id === 'in' && u.num) for (const [k, v] of flow) { const room = (u.num * pieces(k) - (now.get(k) ?? 0)) / v; if ((!u.set || u.set === k) && room >= 0) T = Math.min(T, room); }          // «держать не больше» действует и ночью
      if (cost > bulk) T = Math.min(T, Math.max(0, s.gold - p.keep) / (cost - bulk));
      T = Math.floor(T);
      if (T < 60) continue;                                                                       // вот-вот что-то кончится: считаем дальше честно
      this.pack();
      for (const [k, v] of flow) { const all = Math.max(0, Math.round((now.get(k) ?? 0) + v * T)), n = pieces(k); s.items[k] = Math.floor(all / n); if (all % n) p.loose[k] = all % n; else delete p.loose[k]; }
      for (const k of Object.keys(p.made)) p.made[k] += Math.round((p.made[k] - (made[k] ?? 0)) / ran * T);
      let gold = -cost * T;
      for (const [k, v] of sales) {
        const n = v * T, g = k[0] === '%' ? GOODS[k.slice(1)] : null;
        if (!g?.gain) { gold += n * this.price(k); continue; }
        const pool = this.demand(k) + g.hour * T / 3600, best = Math.min(n, pool);
        gold += n * (g.cost + g.gain * BULK) + best * g.gain * (1 - BULK); p.want[g.id] = [Math.min(most(g.hour), pool - best), this.t + T];
      }
      s.gold = Math.max(0, s.gold + Math.floor(gold)); this.study((this.learnt - xp) / ran * T);
      this.t += T; left -= T; this.build();          // станки те же самые: на них смотрят открытые окна
    }
    this.lazy = false;
  }
  /** Раз в секунду: на складе могло прибавиться или убавиться без нас. */
  nudge() { for (const n of [...this.hungry]) { this.hungry.delete(n); n.wake(this.t); } for (const u of this.units) if (u.id === 'in' && u.num) u.node!.freed(this.t); }

  // ------------------------------------------------------------ склад, деньги, спрос
  stock(item: string) { return this.s.items[item] || 0; }
  grab(item: string) { if (this.stock(item) < 1) return false; this.s.items[item]--; for (const u of this.units) if (u.id === 'in' && u.num) u.node!.freed(this.t); return true; }
  private cash(gold: number) { this.p.purse += gold; const all = Math.floor(this.p.purse); this.p.purse -= all; this.s.gold += all; }
  /** Столько купленного ушло в дело. */
  gone(item: string, n: number) { const { bought } = this.p; if (bought[item] > n) bought[item] -= n; else delete bought[item]; }
  put(item: string, n: number) {
    const back = Math.min(n, this.p.bought[item] ?? 0);
    if (back) { const gold = pieceCost(item) * back; this.gone(item, back); this.paid -= gold; this.cash(gold); n -= back; if (!n) return; }
    const { loose } = this.p, k = pieces(item), all = (loose[item] || 0) + n, box = Math.floor(all / k);
    if (all % k) loose[item] = all % k; else delete loose[item];
    if (!box) return;
    this.s.items[item] = this.stock(item) + box;
    for (const q of [...this.hungry]) if (q.u.set === item) { this.hungry.delete(q); q.wake(this.t); }
  }
  order(u: Unit, item: string, t: number): boolean {
    const gold = Math.ceil(pieceCost(item) * BATCH);
    if (this.s.gold - gold < this.p.keep) return false;
    this.s.gold -= gold; if (item[0] !== '%') this.p.bought[item] = (this.p.bought[item] ?? 0) + BATCH;
    this.on({ t: 'order', u, item, gold });
    return true;
  }
  /** Сколько штук ещё возьмут по полной цене. Спрос возвращается сам. */
  demand(item: string, t = this.t): number { const g = item[0] === '%' ? GOODS[item.slice(1)] : null; if (!g || !g.gain) return 0; const w = this.p.want[g.id], top = most(g.hour); return w ? Math.min(top, w[0] + (t - w[1]) * g.hour / 3600) : top; }
  /** Почём возьмут следующую штуку. */
  price(item: string, t = this.t): number { if (item[0] !== '%') return itemPrice(item) / pieces(item); const g = GOODS[item.slice(1)]; return item in SUPPLY ? g.cost * .8 : g.cost + g.gain * (this.demand(item, t) >= 1 ? 1 : BULK); }
  private tally = new Map<string, number>();
  sell(u: Unit, item: string, t: number) {
    const gold = this.price(item, t), d = this.demand(item, t);
    this.tally.set(item, (this.tally.get(item) ?? 0) + 1);
    if (d >= 1) this.p.want[item.slice(1)] = [d - 1, t];
    this.cash(gold); this.gone(item, 1);
    this.income.add(t, gold); this.meter('sold', item).add(t); this.on({ t: 'sold', u, item, gold });
  }
  produced(u: Unit, item: string, n: number, t: number) {
    this.meter('made', item).add(t, n);
    if (item[0] === '%') { const { made } = this.p, id = item.slice(1), first = !made[id]; made[id] = (made[id] || 0) + n; if (first) this.on({ t: 'new', item }); }
    this.on({ t: 'made', u, item });
  }
  /** Опыт завода: за изделия своего уровня много, за простые мало. */
  learn(m: Make) { this.study(m.lvl >= this.p.lvl - 1 ? m.lvl : m.lvl / 4); }
  /** Без игрока завод учится впятеро медленнее: новое интереснее открывать самому. */
  private lazy = false;
  private study(xp: number) {
    const { p } = this;
    if (p.lvl >= TOP) return;
    this.learnt += xp; p.xp += this.lazy ? xp / 5 : xp;
    while (p.lvl < TOP && p.xp >= NEED[p.lvl - 1]) { p.xp -= NEED[p.lvl - 1]; p.lvl++; this.on({ t: 'level', lvl: p.lvl }); }
  }

  // ------------------------------------------------------------ энергия: сеть одна на весь цех
  /** Сколько энергии берёт станок. Быстрый берёт больше. */
  static uses(u: Unit) { return u.kind.power && u.make && !u.off ? u.kind.power * (1 + u.lvl * .5) : 0; }
  repower(t: number) {
    let give = this.hall[4], need = 0;
    for (const u of this.units) { need += Works.uses(u); if (u.node instanceof Steam && u.node.burning(t)) give += u.kind.gives! * BOOST[u.lvl]; }
    const was = this.ratio; this.supply = give; this.demandE = need; this.ratio = need > give ? give / need : 1;
    if (Math.abs(was - this.ratio) > 1e-6) for (const u of this.units) if (u.node instanceof Maker) u.node.retime(t, was);
  }

  // ------------------------------------------------------------ сборка сети из того, что стоит на полу
  at(x: number, y: number): Unit | undefined { return x < 0 || y < 0 || x >= this.W || y >= this.H ? undefined : this.grid.get(y * 64 + x); }
  free(x: number, y: number, w: number, h: number, skip?: Unit) { if (x < 0 || y < 0 || x + w > this.W || y + h > this.H) return false; for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) { const u = this.at(i, j); if (u && u !== skip) return false; } return true; }
  private load(rows: Row[]) { this.units = rows.map(r => new Unit(r)); this.build(); }
  private front(u: Unit) { return this.at(u.x + DX[u.rot], u.y + DY[u.rot]); }
  /** Кто может положить груз на ленту b, кроме того, на кого она смотрит. */
  private feeders(b: Unit) {
    const belts: Unit[] = []; let other = 0;
    for (let d = 0; d < 4; d++) {
      const q = d === b.rot ? undefined : this.at(b.x + DX[d], b.y + DY[d]);
      if (!q) continue;
      if (q.belt) { if (q.rot === back(d)) belts.push(q); } else if (q.id === 'bridge' ? q.rot === back(d) : !['in', 'ship', 'steam'].includes(q.id)) other++;
    }
    return { belts, other };
  }
  private link(x: number, y: number, dir: number, lines: Map<Unit, Line>): Link | null {
    const u = this.at(x, y);
    if (!u) return null;
    if (u.belt) return u.rot === back(dir) ? null : { to: lines.get(u)!, dir };
    return u.id === 'out' || u.id === 'bridge' && dir === back(u.rot) || !u.node ? null : { to: u.node, dir };
  }
  private build() {
    const { units, t } = this, lines = new Map<Unit, Line>();
    this.grid.clear(); this.heap = []; this.hungry.clear(); this.lines = []; this.turn++;
    for (const u of units) for (let i = u.x; i < u.x + u.w; i++) for (let j = u.y; j < u.y + u.h; j++) this.grid.set(j * 64 + i, u);
    // станки и всё, что не лента
    for (const u of units) if (!u.belt) u.node = u.id === 'bridge' ? null : u.id === 'cross' ? new Cross(this, u) : u.kind.group === 'move' ? new Hub(this, u) : u.id === 'out' ? new Out(this, u) : u.id === 'in' ? new In(this, u) : u.id === 'ship' ? new Ship(this, u) : u.id === 'bunker' ? new Bunker(this, u) : u.id === 'steam' ? new Steam(this, u) : new Maker(this, u);
    const over = new Map<Unit, Unit>();
    for (const u of units) if (u.id === 'bridge') { for (let k = 1; k <= 4; k++) { const q = this.at(u.x + DX[u.rot] * k, u.y + DY[u.rot] * k); if (q?.id === 'bridge' && q.rot === u.rot) { over.set(u, q); break; } } const q = over.get(u); u.node = new Line(this, [u], PACE.bridge, q ? Math.abs(q.x - u.x) + Math.abs(q.y - u.y) : 1); this.lines.push(u.node as Line); }
    // ленты: цепочка идёт до первого места, где в неё может въехать кто-то ещё
    const belts = units.filter(u => u.belt), starts = new Set(belts.filter(b => { const f = this.feeders(b); return f.other > 0 || f.belts.length !== 1 || f.belts[0].id !== b.id; }));
    const chain = (b: Unit) => { const cells = [b]; for (let q = this.front(b); q?.belt && !starts.has(q) && !cells.includes(q) && q.rot !== back(cells[cells.length - 1].rot); q = this.front(q)) cells.push(q); const l = new Line(this, cells, PACE[b.id]); for (const c of cells) { lines.set(c, l); c.node = l; } this.lines.push(l); };
    for (const b of starts) chain(b);
    for (const b of belts) if (!lines.has(b)) { starts.add(b); chain(b); }                  // лента замкнута в кольцо
    // кто кому отдаёт
    for (const u of units) {
      const n = u.node;
      if (n instanceof Hub || n instanceof Cross) n.outs = [0, 1, 2, 3].map(d => this.link(u.x + DX[d], u.y + DY[d], d, lines));
      else if (n instanceof Giver) for (let d = 0; d < 4; d++) {
        if (u.id === 'out' ? d !== u.rot : u.num && !(u.num >> d & 1)) continue;
        for (let k = 0; k < (d & 1 ? u.w : u.h); k++) { const l = this.link(d & 1 ? u.x + k : d ? u.x - 1 : u.x + u.w, d & 1 ? d === 1 ? u.y + u.h : u.y - 1 : u.y + k, d, lines); if (l && !n.links.some(q => q.to === l.to)) n.links.push(l); }
      }
      else if (u.id === 'bridge') { const q = over.get(u); (n as Line).next = q ? { to: q.node!, dir: u.rot } : this.link(u.x + DX[u.rot], u.y + DY[u.rot], u.rot, lines); }
    }
    for (const l of new Set(lines.values())) { const e = l.cells[l.cells.length - 1]; l.next = this.link(e.x + DX[e.rot], e.y + DY[e.rot], e.rot, lines); }
    // груз на прежних местах
    for (const l of this.lines) {
      const list: { item: string; p: number; dir: number }[] = [];
      for (let i = l.cells.length - 1; i >= 0; i--) list.push(...l.cells[i].bag.split(' ').map(q => q.split(':')).filter(q => known(q[0])).map(([item, p, dir]) => ({ item, p: i + (+p || 0) / 100, dir: i || dir === undefined ? l.cells[i].rot : +dir & 3 })).sort((a, b) => b.p - a.p));
      for (const item of l.fill(list, t)) this.put(item, 1);
    }
    for (const u of units) { const n = u.node; if (n instanceof Hub || n instanceof Cross || n instanceof Maker || n instanceof Out || n instanceof Bunker || n instanceof Steam) n.fill(u.bag, t); }
    this.repower(t);
  }
  /** Записывает груз обратно в станки: перед сохранением и перед перестройкой. */
  private pack() {
    const { t } = this;
    for (const u of this.units) u.bag = u.node && !(u.node instanceof Line) ? u.node.bag(t) : '';
    for (const l of this.lines) l.items.forEach((item, i) => {
      const p = l.at(i, t), long = l.cells.length > 1, k = long ? Math.max(0, Math.min(l.cells.length - 1, Math.floor(p))) : 0, c = l.cells[k];
      c.bag += `${c.bag && ' '}${item}:${Math.round((p - k) * 100)}${k || l.dirs[i] === c.rot ? '' : ':' + l.dirs[i]}`;
    });
  }
  dump(): Plant { this.pack(); return { ...this.p, t: Math.round(this.t * 100) / 100, purse: Math.round(this.p.purse * 1000) / 1000, xp: Math.round(this.p.xp * 100) / 100, rows: this.units.map(u => u.row()), want: Object.fromEntries(Object.entries(this.p.want).filter(([k]) => this.demand('%' + k) < most(GOODS[k].hour) - .01).map(([k, [v, at]]) => [k, [Math.round(v * 100) / 100, Math.round(at)]])) as Plant['want'] }; }

  // ------------------------------------------------------------ стройка. Пустая строка - получилось, иначе причина отказа
  static worth(u: { id: string; lvl: number }) { let n = 1; for (let i = 0; i < u.lvl; i++) n += UPGRADE[i]; return Math.round(MACHINES[u.id].cost * n); }
  private get worth() { return this.units.reduce((n, u) => n + Works.worth(u), 0); }
  private edit(fn: () => void, keep = true) { this.pack(); if (keep) { this.past.push({ rows: this.units.map(u => u.row()), worth: this.worth }); if (this.past.length > 40) this.past.shift(); } fn(); this.build(); }
  /** Несколько правок подряд, например протянутая лента, отменяются разом. */
  private group = 0;
  batch(on: boolean) { if (on && !this.group) { this.pack(); this.past.push({ rows: this.units.map(u => u.row()), worth: this.worth }); if (this.past.length > 40) this.past.shift(); } this.group = on ? 1 : 0; if (!on) { const a = this.past.at(-1); if (a && a.rows.length === this.units.length && JSON.stringify(a.rows.map(bare)) === JSON.stringify(this.units.map(u => bare(u.row())))) this.past.pop(); } }
  /** Можно ли поставить поверх: транспорт меняется на другой транспорт без сноса. */
  covers(id: string, x: number, y: number) { const u = this.at(x, y); return !!u && MACHINES[id].group === 'move' && u.kind.group === 'move'; }
  /** Почему это нельзя поставить сюда. */
  cannot(id: string, x: number, y: number): string {
    const m = MACHINES[id], old = this.covers(id, x, y) ? this.at(x, y) : undefined;
    if (m.lvl > this.p.lvl) return `Откроется на ${m.lvl} уровне завода`;
    if (!this.free(x, y, m.size[0], m.size[1], old)) return 'Сюда не поставить';
    return this.s.gold + (old ? Works.worth(old) : 0) < m.cost ? 'Не хватает монет' : '';
  }
  place(id: string, x: number, y: number, rot: number, set = '', num = 0): string {
    const no = this.cannot(id, x, y), old = this.at(x, y);
    if (no) return no;
    if (old && old.id === id && old.rot === rot && old.set === set) return '';
    this.edit(() => {
      if (old) { this.s.gold += Works.worth(old); this.units.splice(this.units.indexOf(old), 1); }
      this.s.gold -= MACHINES[id].cost;
      const u = new Unit([id, x, y, rot, set, 0, old && old.belt && (id === 'belt' || id === 'fast') ? old.bag : '', 0, num]);
      if (old && !u.bag) this.spill(old);
      this.units.push(u);
    }, !this.group);
    return '';
  }
  /** Груз из снесённого станка уходит на склад. */
  private spill(u: Unit) {
    if (u.belt || u.id === 'bridge' || u.id === 'cross' || u.kind.group === 'move') { for (const q of u.bag.split(' ')) { const [k] = q.split(':'); if (known(k)) this.put(k, 1); } } else if (u.id === 'out') { const [a, b] = u.bag.split('|'), n = (+a || 0) + (+b > 0 ? BATCH : 0); if (n > 0 && known(u.set)) this.put(u.set, n); }          // то, что ещё в пути, уже оплачено: грузовик довезёт до склада
    else { const part = u.bag.split('|'); for (const q of part) for (const [k, n] of parse(q)) this.put(k, n); if (u.make && +part[2] > 0) for (const [k, n] of Object.entries(u.make.need)) this.put(k, n); }          // и то, что станок уже начал
    u.bag = '';
  }
  remove(list: Unit[]): number { const all = list.filter(u => this.units.includes(u)), gold = all.reduce((n, u) => n + Works.worth(u), 0); if (all.length) this.edit(() => { for (const u of all) { this.spill(u); this.units.splice(this.units.indexOf(u), 1); } this.s.gold += gold; }, !this.group); return gold; }
  move(u: Unit, x: number, y: number, rot = u.rot): string { if (!this.free(x, y, u.w, u.h, u)) return 'Сюда не поставить'; this.edit(() => { u.x = x; u.y = y; u.rot = rot; }); return ''; }
  turnTo(u: Unit, rot: number) { if (u.rot !== rot) this.edit(() => { u.rot = rot; }, !this.group); }
  /** Настройка станка. Сменили рецепт - прежнее сырьё возвращается на склад. */
  tune(u: Unit, v: { set?: string; num?: number; off?: boolean }) { this.edit(() => { if (v.set !== undefined && v.set !== u.set) { this.spill(u); u.set = v.set; } if (v.num !== undefined) u.num = v.num; if (v.off !== undefined) u.off = v.off; }); }
  /** Убирает груз с ленты или из станка на склад. */
  empty(u: Unit) { const l = u.node; this.edit(() => { for (const c of l instanceof Line ? l.cells : [u]) this.spill(c); }, false); }
  upCost(u: Unit) { return u.lvl < 3 && (u.kind.group === 'make' || u.kind.group === 'power' || u.id === 'out') ? Math.round(u.kind.cost * UPGRADE[u.lvl]) : 0; }
  upgrade(u: Unit): string { const c = this.upCost(u); if (!c) return 'Быстрее уже некуда'; if (this.s.gold < c) return 'Не хватает монет'; this.edit(() => { this.s.gold -= c; u.lvl++; }); return ''; }
  get canUndo() { return this.past.length > 0; }
  undo(): string {
    const a = this.past.at(-1);
    if (!a) return 'Отменять нечего';
    const pay = a.worth - this.worth;
    if (pay > this.s.gold) return 'Не хватает монет, чтобы вернуть как было';
    this.past.pop(); this.pack();
    const now = new Map(this.units.map(u => [`${u.id},${u.x},${u.y},${u.set}`, u]));
    const rows = a.rows.map(r => { const k = `${r[0]},${r[1]},${r[2]},${r[4] ?? ''}`, u = now.get(k); now.delete(k); const q = new Unit(r); q.bag = u ? u.bag : ''; return q.row(); });      // груз берём нынешний: проданное второй раз не вернётся
    for (const u of now.values()) this.spill(u);
    this.s.gold -= pay; this.load(rows);
    return '';
  }
  expand(): string { const h = HALLS[this.p.hall + 1]; if (!h) return 'Больше некуда'; if (this.p.lvl < h[3]) return `Нужен ${h[3]} уровень завода`; if (this.s.gold < h[2]) return 'Не хватает монет'; this.s.gold -= h[2]; this.edit(() => { this.p.hall++; }, false); return ''; }

  // ------------------------------------------------------------ чертежи
  /** Кусок цеха между двумя углами. */
  plan(x0: number, y0: number, x1: number, y1: number): Plan | null {
    const list = this.units.filter(u => u.x >= Math.min(x0, x1) && u.y >= Math.min(y0, y1) && u.x + u.w - 1 <= Math.max(x0, x1) && u.y + u.h - 1 <= Math.max(y0, y1));
    if (!list.length) return null;
    const x = Math.min(...list.map(u => u.x)), y = Math.min(...list.map(u => u.y));
    return { name: '', w: Math.max(...list.map(u => u.x + u.w)) - x, h: Math.max(...list.map(u => u.y + u.h)) - y, rows: list.map(u => bare([u.id, u.x - x, u.y - y, u.rot, u.set, 0, '', +u.off, u.num])) };
  }
  static planCost(p: Plan) { return p.rows.reduce((n, r) => n + MACHINES[r[0]].cost, 0); }
  /** Поворачивает чертёж на четверть. */
  static spin(p: Plan): Plan { return { ...p, w: p.h, h: p.w, rows: p.rows.map(r => { const u = new Unit(r), x = p.h - u.y - u.h, sides = u.kind.group === 'make' || u.id === 'bunker'; return bare([u.id, x, u.x, (u.rot + 1) & 3, u.set, 0, '', +u.off, sides ? (u.num << 1 | u.num >> 3) & 15 : u.num]); }) }; }
  planFails(p: Plan, x: number, y: number): string {
    const late = Math.max(...p.rows.map(r => MACHINES[r[0]].lvl), ...p.rows.map(r => MAKES[r[4] ?? '']?.lvl ?? 1));
    if (late > this.p.lvl) return `Откроется на ${late} уровне завода`;
    if (p.rows.some(r => !this.free(x + r[1], y + r[2], ...MACHINES[r[0]].size))) return 'Здесь не хватает места';
    return this.s.gold < Works.planCost(p) ? 'Не хватает монет' : '';
  }
  stamp(p: Plan, x: number, y: number): string { const no = this.planFails(p, x, y); if (no) return no; this.edit(() => { this.s.gold -= Works.planCost(p); for (const r of p.rows) { const u = new Unit(r); u.x += x; u.y += y; this.units.push(u); } }); return ''; }

  // ------------------------------------------------------------ как дела
  state(u: Unit): State {
    const n = u.node, { t } = this;
    if (n instanceof Line) return !n.items.length ? 'idle' : !n.next && n.held ? 'end' : n.held && t - n.held > 3 ? 'full' : 'work';
    if (u.off) return 'off';
    if (n instanceof Maker) return !u.make ? 'set' : n.end < Infinity ? this.ratio < .999 ? 'slow' : 'work' : n.full ? 'full' : 'need';
    if (n instanceof Out) return !u.set ? 'set' : n.poor && !n.have ? 'money' : n.have ? 'work' : n.coming ? 'work' : 'need';
    if (n instanceof Steam) return n.burning(t) ? 'work' : 'need';
    if (n instanceof Bunker) return n.total >= BUNKER ? 'full' : n.total ? 'work' : 'idle';
    return 'work';
  }

  // ------------------------------------------------------------ заказы: берут больше обычного, но со склада и разом
  newDeal(): Deal {
    const all = Object.values(GOODS).filter(g => g.gain && g.lvl <= this.p.lvl && !['base', 'supply', 'pack'].includes(g.cat)), top = all.filter(g => g.lvl >= this.p.lvl - 1), from = this.rnd() < .7 && top.length ? top : all;
    const g = from[Math.floor(this.rnd() * from.length)], n = Math.max(4, Math.min(60, Math.round((160 + 140 * this.p.lvl) * (.7 + this.rnd() * .6) / (g.cost + g.gain))));
    return { who: D.NEIGHBOURS[Math.floor(this.rnd() * D.NEIGHBOURS.length)], item: '%' + g.id, n, gold: Math.ceil(n * (g.cost + g.gain * 2) * 1.1), xp: 4 + g.lvl * 6 };
  }
  deliver(i: number): Deal | null { const d = this.p.deals[i]; if (!d || this.stock(d.item) < d.n) return null; this.s.items[d.item] -= d.n; this.p.deals[i] = this.newDeal(); this.income.add(this.t, d.gold); return d; }
}
/** Что держит развилка или перекрёсток. */
export const holds = (u: Unit): string => u.node instanceof Hub ? u.node.item : u.node instanceof Cross ? u.node.slot.find(Boolean) ?? '' : '';
/** Сколько штук накапливается спроса, если товар давно не продавали. */
export const most = (hour: number) => Math.max(10, Math.min(90, hour * 2));
/** Та же строка без груза. */
const bare = (r: Row): Row => { const u = new Unit(r); u.bag = ''; return u.row(); };

// ------------------------------------------------------------ готовые линии: их можно поставить целиком и переделать под себя
const run = (x: number, y: number, rot: number, n: number): Row[] => Array.from({ length: n }, (_, i) => ['belt', x + DX[rot] * i, y + DY[rot] * i, rot] as Row);
const buy = (x: number, y: number, rot: number, item: string): Row => ['out', x, y, rot, item, 0, '', 0, 0];
export const READY: Plan[] = ([
  { name: 'Лепёшки', w: 14, h: 7, rows: starter().map(r => bare([r[0], r[1] - 1, r[2] - 1, r[3], r[4], 0, '', 0, 0])) },
  { name: 'Чипсы в пачках', w: 13, h: 9, rows: [
    buy(0, 4, 0, 'potato'), ['cutter', 1, 4, 0, 'slices'], ...run(3, 4, 0, 1), ['stove', 4, 4, 0, 'chips'], ...run(6, 4, 0, 2), ['fill', 8, 4, 0, 'chips_bag'], ...run(10, 4, 0, 1), ['ship', 11, 4],
    buy(2, 1, 0, 'corn'), ['press', 3, 1, 0, 'oil'], ...run(4, 3, 1, 1), buy(2, 7, 0, '%sea'), ['evap', 3, 7, 0, 'salt'], ...run(4, 6, 3, 1),
    buy(6, 0, 0, '%wood'), buy(6, 1, 0, '%water'), ['paper', 7, 0, 0, 'paper'], ['paper', 9, 0, 0, 'bag'], ...run(9, 2, 1, 2)] },
  { name: 'Майонез в банках', w: 16, h: 11, rows: [
    buy(0, 4, 0, 'corn'), ...run(1, 4, 0, 1), ['press', 2, 4, 0, 'oil'], ...run(4, 4, 0, 3), ['mixer', 7, 4, 0, 'mayo'], ...run(9, 4, 0, 2), ['fill', 11, 4, 0, 'mayo_jar'], ...run(13, 4, 0, 1), ['ship', 14, 4],
    buy(3, 0, 0, '%sea'), ...run(4, 0, 0, 1), ['evap', 5, 0, 0, 'salt'], ...run(7, 0, 1, 4),
    buy(11, 0, 2, '@hen'), ['sep', 9, 0, 0, 'yolk', 0, '', 0, 2], ['sorter', 9, 2, 0, '%yolk'], ['ship', 10, 2, 0, '%white'], ['belt', 9, 3, 2], ['belt', 8, 3, 1],
    buy(0, 8, 0, '#apple'), ['press', 1, 8, 0, 'apple_juice'], ...run(3, 8, 0, 1), ['ferm', 4, 8, 0, 'vinegar'], buy(4, 10, 3, '%water'), ...run(6, 8, 0, 1), ...run(7, 8, 3, 3),
    buy(14, 0, 1, '%sand'), buy(15, 0, 1, '%coal'), ['glass', 14, 1, 0, 'glass'], ['glass', 12, 1, 0, 'jar'], ...run(12, 3, 1, 1)] },
] as Plan[]).map(p => ({ ...p, rows: p.rows.map(bare) }));
