// Что стоит на полу завода и как оно работает: станки, ящики, люки, продажа, паровая машина. Ленты лежат в belts.ts, дроны и план в plan.ts, склад и стройка в works.ts.
// Правила простые. Лента кормит то, во что упирается. Станок, люк и ящик сами отдают груз соседу или на ленту рядом, но только если на том конце он нужен.
import { D, FUEL, GOODS, MACHINES, MAKES, type Make } from './data.ts';
import { BACK, DX, DY, LOOSE, NEED, OPEN, TICK, Want, type Gate } from './belts.ts';
import type { Works } from './works.ts';
import type { Goal, Port, Task } from './plan.ts';

/** Все виды груза по номерам: на лентах лежат числа. Ноль - пусто. */
export const KEYS: string[] = ['', ...Object.keys(D.CROPS), ...Object.keys(D.TREES).map(k => '#' + k), ...Object.keys(D.ANIMALS).map(k => '@' + k), ...Object.keys(GOODS).map(k => '%' + k)];
export const IDS = new Map(KEYS.map((k, i) => [k, i]));
/** Есть ли в игре такой груз. */
export const known = (k: unknown): k is string => typeof k === 'string' && k !== '' && IDS.has(k);
const idOf = (k: string) => IDS.get(k) ?? 0;

/** Рецепт в номерах груза. */
export interface Job { make: Make; need: [number, number][]; gives: [number, number][] }
const list = (o: Record<string, number>) => Object.entries(o).map(([k, n]) => [idOf(k), n] as [number, number]);
export const JOBS: Record<string, Job> = Object.fromEntries(Object.values(MAKES).map(m => [m.id, { make: m, need: list(m.need), gives: list(m.gives) }]));
/** Товары, которые получаются парой: если второй никому не нужен, продажа берёт и его, иначе половина сырья пропала бы даром. */
const TWINS = Object.values(JOBS).filter(j => j.gives.length > 1).flatMap(j => j.gives.map(g => g[0]));
const HEAT = new Map(Object.entries(FUEL).map(([k, s]) => [idOf(k), s]));

/** Работать, только когда на складе этого товара меньше (или больше) n. */
export interface When { item: string; op: '<' | '>'; n: number }
/** Настройки в сохранении: только те, что отличаются от обычных. s - товар или рецепт, l - улучшения, n - число (длина моста, предел, как работает развилка), o - выключен, b - обслуживают дроны, w - условие, p - брать и отложенное. */
export interface Opts { s?: string; l?: number; n?: number; o?: number; b?: number; w?: [string, string, number]; p?: number; /** Подарок: за него не платили, и монет за него не вернут. */ g?: number }
/** Предмет в сохранении. Ряд одинаковых лент подряд записан одной строкой, их число в opts.n. */
export type Row = [id: string, x: number, y: number, rot?: number, opts?: Opts | 0, bag?: string];

/** Во сколько раз быстрее станок после улучшений и во сколько раз дороже каждое. */
export const BOOST = [1, 1.5, 2, 3], UPGRADE = [1.5, 3, 6];
/** Сколько штук помещается. */
export const ROOM: Record<string, number> = { box: 200, bunker: 2000 };
/** Самый длинный мост: столько клеток от въезда до съезда. */
export const DIVE = 5;
/** Рецепт «Авто»: станок сам берёт работу из плана. */
export const AUTO = 'auto';

let uid = 0;
export class Unit {
  uid = ++uid; id: string; x: number; y: number; rot: number; set = ''; lvl = 0; num = 0; off = false; bot = 0; pri = 0; gift = false; when: When | null = null;
  /** Выполнено ли условие. Проверяется несколько раз в секунду. */
  met = true;
  /** Предмет уже убрали с пола, а дрон к нему, может быть, ещё летит. */
  gone = false;
  node!: Node;
  constructor(r: Row) { [this.id, this.x, this.y] = r; this.rot = r[3] ?? 0; if (r[4]) this.tune(r[4]); }
  tune(o: Opts) { this.set = o.s ?? ''; this.lvl = o.l ?? 0; this.num = o.n ?? 0; this.off = !!o.o; this.bot = o.b ?? 0; this.pri = o.p ?? 0; this.gift = !!o.g; this.when = o.w ? { item: o.w[0], op: o.w[1] as When['op'], n: o.w[2] } : null; }
  opts(): Opts { const o: Opts = {}; if (this.set) o.s = this.set; if (this.lvl) o.l = this.lvl; if (this.num) o.n = this.num; if (this.off) o.o = 1; if (this.bot) o.b = this.bot; if (this.pri) o.p = this.pri; if (this.gift) o.g = 1; if (this.when) o.w = [this.when.item, this.when.op, this.when.n]; return o; }
  row(bag = ''): Row { const o = this.opts(), r: Row = [this.id, this.x, this.y]; if (this.rot || Object.keys(o).length || bag) r.push(this.rot); if (Object.keys(o).length || bag) r.push(Object.keys(o).length ? o : 0); if (bag) r.push(bag); return r; }
  get kind() { return MACHINES[this.id]; }
  get w() { const [a, b] = this.kind.size; return this.rot & 1 ? a : b; }
  get h() { const [a, b] = this.kind.size; return this.rot & 1 ? b : a; }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }
  get belt() { return this.id === 'belt' || this.id === 'fast'; }
  /** Лента, развилка, перекрёсток или мост: груз по ним едет сам. */
  get track() { return this.belt || this.id === 'router' || this.id === 'cross' || this.id === 'bridge'; }
  get maker() { return this.kind.group === 'make'; }
  /** Что станок делает сейчас. В «Авто» рецепт выбирает план. */
  get make(): Make | null { return this.node instanceof Maker ? this.node.job?.make ?? null : null; }
  /** Второй конец моста. */
  get end(): [number, number] { return [this.x + DX[this.rot] * this.num, this.y + DY[this.rot] * this.num]; }
}
/** Какие клетки занимает предмет. У моста это только въезд и съезд. */
export function cells(id: string, x: number, y: number, rot: number, num = 0): [number, number][] {
  if (id === 'bridge') return [[x, y], [x + DX[rot] * num, y + DY[rot] * num]];
  const [a, b] = MACHINES[id].size, w = rot & 1 ? a : b, h = rot & 1 ? b : a, out: [number, number][] = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out.push([x + i, y + j]);
  return out;
}

const pack = (m: Iterable<[number, number]>) => [...m].filter(q => q[0] && q[1] > 0).map(([k, n]) => `${KEYS[k]}:${n}`).join(' ');
const unpack = (s = '') => { const m = new Map<number, number>(); for (const q of s.split(' ')) { const i = q.lastIndexOf(':'), k = idOf(q.slice(0, i)), n = Math.floor(+q.slice(i + 1)); if (k && n > 0) m.set(k, Math.min(9999, n)); } return m; };

/** Клетки вокруг предмета и сторона от него наружу. */
export function around(u: { x: number; y: number; w: number; h: number }): { x: number; y: number; d: number }[] {
  const out: { x: number; y: number; d: number }[] = [];
  for (let j = 0; j < u.h; j++) out.push({ x: u.x + u.w, y: u.y + j, d: 0 }); for (let i = 0; i < u.w; i++) out.push({ x: u.x + i, y: u.y + u.h, d: 1 });
  for (let j = 0; j < u.h; j++) out.push({ x: u.x - 1, y: u.y + j, d: 2 }); for (let i = 0; i < u.w; i++) out.push({ x: u.x + i, y: u.y - 1, d: 3 });
  return out;
}
/** Куда предмет может отдать груз: сосед или лента рядом. */
export interface Exit { x: number; y: number; dir: number; /** Сосед. */ node: Node | null; /** Клетка сети и на какие её ряды класть. */ tile: number; lanes: number[]; want: Want; flip: number }
/** Сначала станкам, потом в ящики, на продажу и на склад, и только потом на ленту, которая пока никуда не ведёт. */
const RANKS = 4, rank = (y: number) => y & NEED ? y & (OPEN | BACK) ? 1 : 0 : y & (OPEN | BACK) ? 2 : y ? 3 : -1;

/** То, что умеет предмет на полу. */
export abstract class Node implements Gate {
  readonly w: Works; readonly u: Unit;
  constructor(w: Works, u: Unit) { this.w = w; this.u = u; }
  /** Что он берёт с ленты и у соседей, пусть сейчас и нет места. */
  want: Want = Want.NONE;
  /** Отдаёт ли груз сам. */
  get gives(): boolean { return false; }
  /** Куда отдаёт сам. */
  exits: Exit[] = []; private turn = 0; private seat = -1;
  /** Сколько ещё штук k сейчас возьмёт. */
  room(_k: number, _far = false): number { return 0; }
  /** Кладёт до n штук, возвращает, сколько поместилось. */
  put(_k: number, _n: number): number { return 0; }
  /** Берёт штуку с ленты или у соседа. */
  pass(k: number, late?: ReadonlySet<number>): boolean { return this.room(k) > 0 ? this.put(k, 1) > 0 : !!late && this.spare(k, late) && this.w.stow(k, 1) === undefined; }
  /** Общая лента забита товаром k, который уже некуда класть, а по ней же едет то, чего здесь ждут. Тогда лишнее уходит на склад: иначе нужному было бы не проехать. */
  protected spare(_k: number, _late: ReadonlySet<number>): boolean { return false; }
  tick() {}
  /** Настройки могли смениться: что теперь берёт. */
  wish() {}
  /** Соседи могли смениться: куда теперь отдавать. */
  link() {}
  /** Соседние ленты и соседи, которым можно отдать. side - можно ли класть на ленту сбоку и в развилку, а не только на ленту, что отсюда уходит. */
  protected look(side: boolean, node: (n: Node) => boolean) {
    const { w } = this, seen = new Set<Node>(); this.exits = [];
    for (const { x, y, d } of around(this.u)) {
      const q = w.at(x, y); if (!q) continue;
      if (q.track) { const t = w.net.door(x, y, d); if (t && (side || t.lanes.length > 1 && w.net.tiles[t.tile].kind !== 'router')) this.exits.push({ x, y, dir: d, node: null, ...t, want: w.net.hope(t.tile, d), flip: 0 }); }
      else if (!seen.has(q.node) && q.node.want.id && node(q.node)) { seen.add(q.node); this.exits.push({ x, y, dir: d, node: q.node, tile: -1, lanes: [], want: q.node.want, flip: 0 }); }
    }
  }
  /** Кому отдать штуку k прямо сейчас: номер выхода, -1 - некому. why - зачем её можно брать. */
  protected find(k: number, why = 15): number {
    const { exits, w } = this, n = exits.length;
    for (let r = 0; r < RANKS; r++) for (let q = 0; q < n; q++) {
      const i = (this.turn + q) % n, e = exits[i]; if (rank(e.want.of[k] & why) !== r) continue;
      if (e.node) { if (e.node.room(k) > 0) return i; continue; } if (w.net.enough(e.tile, k, w.tick)) continue;
      for (let l = 0; l < e.lanes.length; l++) { const s = w.net.gap(e.tile, e.lanes[(e.flip + l) % e.lanes.length]); if (s < 0) continue; if (w.tick & w.net.heavy[s]) return -1; this.seat = s; return i; }          // обычная лента берёт груз через шаг: ждём его, а не отдаём всё другим
    }
    return -1;
  }
  /** Отдаёт штуку туда, что нашлось в find(). */
  protected hand(i: number, k: number) { const e = this.exits[i]; if (e.node) e.node.put(k, 1); else { this.w.net.drop(this.seat, k, e.dir, this.w.tick - 1); e.flip++; } this.turn = i + 1; }
  protected give(k: number, why = 15): boolean { const i = this.find(k, why); if (i < 0) return false; this.hand(i, k); return true; }
  /** Какие товары он кладёт на ленты сам: по этому сеть видит, где едут разные. */
  deals(): number[] { return []; }
  /** Нужно ли это хоть кому-нибудь рядом или на том конце ленты. */
  sent(k: number, why = 15) { return this.exits.some(e => (e.want.of[k] & why) > 0); }
  /** Всё, что внутри: уходит на склад, когда предмет разбирают или настраивают на другое. */
  spill(): [number, number][] { return []; }
  bag(): string { return ''; }
  load(_s: string) {}
}
/** Лента, развилка, перекрёсток, мост: сам груз лежит в сети (belts.ts), здесь только где искать. */
export class Track extends Node {
  /** Первая клетка в сети и сколько их. */
  first = -1; count = 0;
  /** Груз из сохранения: ждёт, пока соберётся сеть. */
  cargo: number[] | null = null;
  override spill() { const { net } = this.w, out: [number, number][] = []; if (this.first >= 0) for (let s = this.first * 4; s < (this.first + this.count) * 4; s++) if (net.item[s]) { out.push([net.item[s], 1]); net.item[s] = 0; } return out; }
}

const WISH = new Map<string, Want>(), wishOf = (key: string, why: (k: number) => number) => { let w = WISH.get(key); if (!w) WISH.set(key, w = Want.make(k => k < KEYS.length ? why(k) : 0)); return w; };
export class Maker extends Node {
  job: Job | null = null; have: number[] = []; out: number[] = []; busy = false; left = 0;
  /** Сколько штук каждого сырья сюда уже везут дроны. */
  way: number[] = [];
  /** По плану: сколько партий осталось начать, для какой строки плана, что будет следом и чьи дроны сюда летают. */
  todo = 0; goal: Goal | null = null; next: Task | null = null; port: Port | null = null;
  /** Готовое, за которым прилетит дрон. since - с какого шага ждёт, called - дрон уже в пути. */
  shelf = new Map<number, number>(); since = 0; called = false;
  /** Когда сюда последний раз что-то положили и когда станок поставили. */
  fed = -999; born = 0;
  /** С ленты берёт то, что ему нужно, даже если впереди лежит другое. */
  picky = true;
  constructor(w: Works, u: Unit) { super(w, u); this.born = w.tick; this.adopt(JOBS[u.set] ?? null); }
  /** Новый рецепт. Прежний груз к этому времени уже убран. */
  adopt(j: Job | null, todo = 0) { this.job = j; this.todo = todo; this.have = j ? j.need.map(() => 0) : []; this.out = j ? j.gives.map(() => 0) : []; this.way = this.have.map(() => 0); this.busy = false; this.left = 0; }
  override get gives() { return !this.planned; }
  get auto() { return this.u.set === AUTO; }
  /** Работает по плану: и сырьё, и готовое носят дроны. */
  get planned() { return this.auto || this.u.bot === 3; }
  /** Сколько штук ждёт на полке. */
  get stored() { let n = 0; for (const v of this.shelf.values()) n += v; return n; }
  /** Сколько секунд ещё работать до конца того, что начато. */
  get rest() { const j = this.job; return j ? (this.todo * j.make.sec + (this.busy ? this.left : 0)) / this.speed : 0; }
  /** Далеко ли порт. */
  get away() { return this.port ? Math.hypot(this.port.u.cx - this.u.cx, this.port.u.cy - this.u.cy) : 99; }
  /** Дрон забирает готовое, сколько унесёт. */
  unload(most: number): [number, number][] {
    const out: [number, number][] = []; for (const [k, n] of [...this.shelf]) { const q = Math.min(n, most); if (!q) break; most -= q; out.push([k, q]); if (n > q) this.shelf.set(k, n - q); else this.shelf.delete(k); }
    if (this.u.bot & 2 && !this.planned && this.job) this.job.gives.forEach(([k], i) => { const q = Math.min(this.out[i], most); if (q) { most -= q; this.out[i] -= q; out.push([k, q]); } }); this.since = this.w.tick; return out;
  }
  /** Во сколько раз быстрее обычного работает сейчас. */
  get speed() { return BOOST[this.u.lvl] * this.w.ratio; }
  /** Доля готовности, 0..1. ahead - сколько секунд прошло с последнего шага. */
  done(ahead = 0) { return !this.job || !this.busy ? 0 : Math.max(0, Math.min(1, 1 - (this.left - ahead * this.speed) / this.job.make.sec)); }
  get full() { const j = this.job; return !!j && (this.planned ? this.stored > 80 : j.gives.some(([, n], i) => this.out[i] > n * 2)); }
  /** Какого сырья не хватает, чтобы начать: номера груза. */
  get lacks() { const j = this.job; return j ? j.need.filter(([, n], i) => this.have[i] < n).map(q => q[0]) : []; }
  /** Сколько держать внутри: на две партии. */
  cap(i: number) { return this.job!.need[i][1] * 2 + 1; }
  private at(k: number) { const l = this.job?.need; if (l) for (let i = 0; i < l.length; i++) if (l[i][0] === k) return i; return -1; }
  /** Станку, которому всё носят дроны, с ленты ничего не нужно. А пока рецепта нет, груз просто ждёт у входа. */
  override wish() { const j = this.job; this.want = this.planned ? Want.NONE : j ? wishOf('job ' + j.make.id, k => j.need.some(q => q[0] === k) ? NEED : 0) : Want.LOOSE; }
  override link() { this.look(true, () => true); }
  override deals() { return this.job && !this.planned ? this.job.gives.map(q => q[0]) : []; }
  override room(k: number, far = false) { const i = this.at(k); return i < 0 || this.u.off || this.planned ? 0 : Math.max(0, this.cap(i) * (far ? 2 : 1) - this.have[i]); }
  /** С общей ленты берёт и сверх обычного: место обещали, когда груз тронулся, а его тем временем мог занять люк рядом. */
  override pass(k: number, late?: ReadonlySet<number>) { const i = this.at(k); return late && i >= 0 && !this.u.off && !this.planned && this.have[i] < this.cap(i) * 4 ? this.put(k, 1) > 0 : super.pass(k, late); }
  protected override spare(k: number, late: ReadonlySet<number>) { if (this.busy || this.full || this.u.off || this.planned || this.at(k) < 0) return false; const l = this.lacks; return !l.includes(k) && l.some(q => late.has(q)); }
  override put(k: number, n: number) { const i = this.at(k); if (i < 0) return 0; this.have[i] += n; this.fed = this.w.tick; return n; }
  override tick() {
    const { w } = this, plan = this.planned; let j = this.job, over = 0; if (j && !plan) for (let i = 0; i < this.out.length; i++) if (this.out[i] && this.give(j.gives[i][0])) this.out[i]--;
                   // остаток шага не теряется: иначе быстрые станки отставали бы от своей скорости
    if (this.busy && j) {
      if ((this.left -= TICK * this.speed) > 1e-9) return;
      over = this.left; this.busy = false; this.left = 0; if (plan && !this.stored) this.since = w.tick;
      j.gives.forEach(([k, n], i) => { if (plan) this.shelf.set(k, (this.shelf.get(k) ?? 0) + n); else this.out[i] += n; w.produced(this.u, k, n); }); w.learn(j.make); w.fleet.made(this);
    }
    if (plan && this.todo < 1) {                                                          // работа кончилась: берётся за следующую, если набор уже привезли
      const t = this.next; if (t?.at !== 'here') return;
      this.next = null; this.adopt(t.job, t.runs); this.goal = t.goal; j = t.job; j.need.forEach(([, n], i) => { this.have[i] = n * t.runs; });
    }
    if (!j || !plan && !w.runs(this.u) || this.full) return;
    for (let i = 0; i < j.need.length; i++) if (this.have[i] < j.need[i][1]) return;
    j.need.forEach(([k, n], i) => { this.have[i] -= n; w.spentOn(k, n); }); if (plan) this.todo--;
    this.busy = true; this.left = j.make.sec + over;
  }
  override spill() {
    const j = this.job, t = this.next, out: [number, number][] = [...this.shelf]; if (j && this.busy) for (const [k, n] of j.need) this.w.spentOn(k, -n);          // начатая партия возвращается сырьём
    if (j) { j.need.forEach(([k, n], i) => out.push([k, this.have[i] + (this.busy ? n : 0)])); j.gives.forEach(([k], i) => out.push([k, this.out[i]])); }
    if (t) { if (t.at !== 'fly') for (const [k, n] of t.job.need) out.push([k, n * t.runs]); this.next = null; }          // набор, который ещё летит, дрон привезёт назад сам
    this.shelf.clear(); this.called = false; this.goal = null; this.adopt(this.auto ? null : j); return out.filter(q => q[1] > 0);
  }
  override bag() { const j = this.job, s = [j ? pack(j.need.map(([k], i) => [k, this.have[i]])) : '', j ? pack(j.gives.map(([k], i) => [k, this.out[i]])) : '', this.busy ? Math.max(1, Math.round(this.done() * 100)) : '', this.planned && j && (this.busy || this.todo) ? `${j.make.id} ${this.todo}` : '', pack(this.shelf)]; while (s.length && !s[s.length - 1]) s.pop(); return s.join('|'); }
  override load(s: string) {
    const [a, b, k, job, shelf] = s.split('|'); this.shelf = unpack(shelf);
    if (job) { const [id, n] = job.split(' '); if (JOBS[id]?.make.by === this.u.id && (this.auto || id === this.u.set)) this.adopt(JOBS[id], Math.max(0, Math.min(99, Math.floor(+n) || 0))); }
    const j = this.job; if (!j) return; const x = unpack(a), y = unpack(b);
    this.have = j.need.map(q => x.get(q[0]) ?? 0); this.out = j.gives.map(q => y.get(q[0]) ?? 0); if (+k > 0) { this.busy = true; this.left = j.make.sec * (1 - Math.min(100, +k) / 100); }
  }
}

/** Ящик и бункер. set - только этот товар, num - предел. */
export class Box extends Node {
  have = new Map<number, number>(); total = 0; private flip = 0; private only = 0;
  /** Сколько сюда везут дроны, летит ли дрон забирать и чей он. */
  way = 0; called = false; port: Port | null = null;
  get cap() { return Math.min(this.u.num || Infinity, ROOM[this.u.id]); }
  override get gives() { return true; }
  likes(k: number) { return !this.only || k === this.only; }
  override wish() { const o = this.only = idOf(this.u.set); this.want = wishOf('box ' + o, k => !o || k === o ? OPEN : 0); }
  /** Отдаёт станкам рядом и на ленты, которые от него уходят. */
  override link() { this.look(false, n => n instanceof Maker || n instanceof Steam); this.kinds.clear(); for (const e of this.exits) for (let k = 1; k < KEYS.length; k++) if (e.want.of[k] === NEED) this.kinds.add(k); }
  /** Что ждут от ящика станки. Каждому такому товару отведена своя доля места, а всему прочему одна общая: иначе лишнее заняло бы весь ящик, и нужному было бы не войти. */
  private kinds = new Set<number>();
  private share(k: number) { const n = this.kinds.size; if (!n) return Infinity; const part = Math.floor(this.cap / (n + 1)); if (this.kinds.has(k)) return part - (this.have.get(k) ?? 0); let other = 0; for (const [q, v] of this.have) if (!this.kinds.has(q)) other += v; return part - other; }
  override deals() { return this.only ? [this.only] : [1, 2]; }
  override room(k: number) { return this.u.off || !this.likes(k) ? 0 : Math.max(0, Math.min(this.cap - this.total, this.share(k))); }
  override put(k: number, n: number) { const q = this.likes(k) ? Math.max(0, Math.min(n, ROOM[this.u.id] - this.total)) : 0; if (q) { this.have.set(k, (this.have.get(k) ?? 0) + q); this.total += q; } return q; }
  protected override spare(k: number, late: ReadonlySet<number>) { return !this.u.off && this.likes(k) && [...this.kinds].some(q => q !== k && !this.have.get(q) && late.has(q)); }
  /** По штуке в каждый ряд: иначе ящик посреди ленты пропускал бы только половину. */
  override tick() { if (this.exits.length && this.w.runs(this.u)) for (let n = 0; n < 2 && this.total && this.pour(); n++); }
  private pour() { const l = [...this.have.keys()]; for (let q = 0; q < l.length; q++) { const j = (this.flip + q) % l.length, i = this.find(l[j]); if (i < 0) continue; this.hand(i, l[j]); this.take(l[j], 1); this.flip = j + 1; return true; } return false; }
  take(k: number, n: number) { const h = this.have.get(k) ?? 0, q = Math.min(h, n); if (!q) return 0; if (h > q) this.have.set(k, h - q); else this.have.delete(k); this.total -= q; return q; }
  /** Ночью в ящике прибыло или убыло. */
  shift(k: number, n: number) { const q = Math.max(0, Math.round((this.have.get(k) ?? 0) + n)); this.total += q - (this.have.get(k) ?? 0); if (q) this.have.set(k, q); else this.have.delete(k); }
  override spill() { const out = [...this.have]; this.have.clear(); this.total = 0; this.called = false; return out; }
  override bag() { return pack(this.have); }
  override load(s: string) { this.have = unpack(s); this.total = 0; for (const n of this.have.values()) this.total += n; }
}

/** Люк со склада: один товар. Сам отдаёт его всем, кто рядом и кому он нужен, и на соседние ленты. */
export class Out extends Node {
  private only = 0; private acc = 0;
  /** Штук в секунду. */
  static readonly RATE = 2.5;
  busy = -99; empty = false;
  override get gives() { return true; }
  /** Никому рядом и ни на одной ленте его товар не нужен. */
  get lost() { return !this.sent(this.only, WHY); }
  override wish() { this.only = idOf(this.u.set); }
  override link() { this.look(true, () => true); }
  override deals() { return this.only ? [this.only] : []; }
  override tick() {
    const { w, u } = this; if (!this.only || !this.exits.length || !w.runs(u)) return;
    this.acc = Math.min(3, this.acc + TICK * Out.RATE * BOOST[u.lvl]);
    while (this.acc >= 1) { const i = this.find(this.only, WHY); if (i < 0) return; if (!w.draw(this.only, 1, !!u.pri)) { this.empty = true; return; } this.hand(i, this.only); this.empty = false; this.acc--; this.busy = w.tick; }
  }
}
/** Со склада на склад груз не возят. */
const WHY = NEED | OPEN | LOOSE;
/** Ворота на склад. set - только этот товар, num - пока на складе его меньше. */
export class In extends Node {
  private only = 0; busy = -99;
  override wish() { const o = this.only = idOf(this.u.set); this.want = wishOf('in ' + o, k => !o || k === o ? BACK : 0); }
  likes(k: number) { return !this.only || k === this.only; }
  override room(k: number) { const { u, w } = this; return !w.runs(u) || !this.likes(k) ? 0 : u.num ? Math.max(0, u.num - w.count(k)) : 99; }
  override put(k: number, n: number) { const q = Math.min(n, this.room(k)); if (q) { this.w.stow(k, q, this.u); this.busy = this.w.tick; } return q; }
  protected override spare(k: number, late: ReadonlySet<number>) { return this.w.runs(this.u) && this.likes(k) && [...late].some(q => q !== k && this.room(q) > 0); }
}
/** Продажа. set - только этот товар, num - пока платят не меньше стольких процентов прибыли. Сама забирает со склада то, что в запасах велено продавать. */
export class Ship extends Node {
  private only = 0; private flip = 0; busy = -99;
  override wish() { const o = this.only = idOf(this.u.set), { w } = this; this.want = wishOf('ship ' + o, k => !w.raw(k) && (!o || k === o) ? OPEN : 0); }
  /** Сырьё здесь не берут: его купили дороже, чем оно стоит. */
  likes(k: number) { return !this.w.raw(k) && (!this.only || k === this.only); }
  override room(k: number) { const { u, w } = this; return !w.runs(u) || !this.likes(k) || u.num && w.mood(k) * 100 < u.num ? 0 : 99; }
  override put(k: number, n: number) { const q = this.room(k) ? n : 0; for (let i = 0; i < q; i++) this.w.sell(this.u, k); if (q) this.busy = this.w.tick; return q; }
  protected override spare(k: number, late: ReadonlySet<number>) { return this.w.runs(this.u) && this.likes(k) && [...late].some(q => q !== k && this.room(q) > 0); }
  override tick() {
    const { w, u } = this, { goals } = w.p; if (w.tick & 3 || !goals.length || !w.runs(u)) return;
    const list: [number, number][] = []; for (const g of goals) { const k = idOf(g.item), over = g.off || !g.sell || g.once !== undefined ? 0 : w.shelf(k) - g.n - w.promised(k) - (w.fleet.owed.get(k) ?? 0); if (over > 0) list.push([k, over]); }
    if (goals.some(g => g.sell && !g.off)) for (const k of TWINS) { const over = w.free(k) - 60; if (over > 0 && !goals.some(g => idOf(g.item) === k)) list.push([k, over]); }
    // по очереди, до четырёх товаров за раз, и чем больше скопилось, тем больше: иначе большой завод упирался бы в одни ворота
    for (let i = 0, n = Math.min(list.length, 4); i < n; i++) { const [k, over] = list[(this.flip + i) % list.length]; if (!this.room(k)) continue; const q = w.fetch(k, Math.min(over, 1 + Math.floor(over / 40)), true); if (q) this.put(k, q); } this.flip += 4;
  }
}
export class Steam extends Node {
  fuel = new Map<number, number>(); /** Сколько секунд ещё гореть. */ left = 0; way = 0; port: Port | null = null;
  /** Нужна ли сейчас её энергия: без нужды топливо не жжёт. */
  wanted = false;
  get total() { let n = 0; for (const v of this.fuel.values()) n += v; return n; }
  get burning() { return this.left > 0; }
  override wish() { this.want = wishOf('fire', k => HEAT.has(k) ? NEED : 0); }
  likes(k: number) { return HEAT.has(k); }
  override room(k: number) { return this.likes(k) && !this.u.off ? Math.max(0, 6 - this.total) : 0; }
  override put(k: number, n: number) { if (!this.likes(k)) return 0; this.fuel.set(k, (this.fuel.get(k) ?? 0) + n); return n; }
  override tick() {
    if (this.left > 0 && (this.left -= TICK) > 0) return;
    this.left = 0; if (!this.wanted || !this.w.runs(this.u)) return;
    for (const [k, n] of this.fuel) { if (n > 1) this.fuel.set(k, n - 1); else this.fuel.delete(k); this.left = HEAT.get(k)!; this.w.spentOn(k, 1); return; }
  }
  override spill() { const out = [...this.fuel]; this.fuel.clear(); return out; }
  override bag() { return this.left > 0 || this.fuel.size ? `${pack(this.fuel)}|${Math.ceil(this.left)}` : ''; }
  override load(s: string) { const [a, b] = s.split('|'); this.fuel = unpack(a); this.left = Math.max(0, Math.min(99, +b || 0)); }
}
