// Змейка: поле, правила и все модификаторы. Часов и посторонних случайностей здесь нет: одни и те же правила, семечко и повороты всегда дают одну и ту же игру.
// Поэтому вдвоём по сети ходят только повороты, а поле каждый считает сам. Время и журнал поворотов живут в race.ts.
import type { Base, Side } from './table.ts';

export type Plot = 's' | 'm' | 'l';
/** len - длина змейки в начале, rows - на каких рядах начинают двое: их отражения не должны попасть на них самих. Дальше сколько на поле жаб, стрелок (сначала и самое большее), калиток и какой они длины. Поля чуть выше, чем шире: так на телефоне клетка крупнее. */
export const PLOTS: Record<Plot, { name: string; w: number; h: number; len: number; rows: [number, number]; toads: number; arrows: [number, number]; gates: [number, number] }> = {
  s: { name: 'Маленькое', w: 9, h: 10, len: 3, rows: [1, 6], toads: 2, arrows: [2, 5], gates: [1, 3] },
  m: { name: 'Среднее', w: 15, h: 17, len: 4, rows: [3, 9], toads: 3, arrows: [3, 9], gates: [3, 4] },
  l: { name: 'Большое', w: 21, h: 24, len: 4, rows: [4, 10], toads: 5, arrows: [5, 15], gates: [5, 5] },
};
export type Pace = 1 | 2 | 3;
/** ms - за сколько змейка проползает клетку. */
export const PACES: Record<Pace, { name: string; ms: number }> = { 1: { name: 'Черепаха', ms: 190 }, 2: { name: 'Обычная', ms: 140 }, 3: { name: 'Заяц', ms: 95 } };
export type Food = 1 | 3 | 5;
export const MODS = ['walls', 'open', 'portal', 'cheese', 'twin', 'wings', 'mirror', 'key', 'boxes', 'poison', 'worlds', 'toads', 'statue', 'dark', 'shield', 'arrows', 'magnet', 'shy', 'gates', 'calm', 'rush', 'mouse', 'gold', 'hearts', 'pals'] as const;
export type Mod = typeof MODS[number];
/** duo - как играют вдвоём: две змейки на одном поле или одна на двоих. */
export interface Rules { size: Plot; pace: Pace; food: Food; duo: 'two' | 'one'; mods: Mod[] }
/** Как играют на самом деле: друга за столом может и не быть. */
export type Play = 'solo' | 'two' | 'one';
export const CLASSIC: Rules = { size: 'm', pace: 2, food: 1, duo: 'two', mods: [] };
/** Правила, пришедшие со страницы или из сохранения. Непонятное заменяем обычным. */
export function cleanRules(v: unknown): Rules {
  const r = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof Rules, unknown>>, list = Array.isArray(r.mods) ? r.mods : [];
  return {
    size: typeof r.size === 'string' && Object.hasOwn(PLOTS, r.size) ? r.size as Plot : CLASSIC.size, pace: r.pace === 1 || r.pace === 3 ? r.pace : 2, food: r.food === 3 || r.food === 5 ? r.food : 1, duo: r.duo === 'one' ? 'one' : 'two',
    mods: MODS.filter(m => list.includes(m) && !(m === 'shy' && list.includes('magnet'))),
  };
}
/** Сколько плодов поместится на самом деле: на маленьком поле замки, ящики и пары норок занимают много места. */
export const fits = (r: Rules) => Math.min(r.food, r.size === 's' && r.mods.some(m => m === 'boxes' || m === 'portal' || m === 'key') ? 3 : 5);
/** Короткое имя набора правил: рекорды у каждого свои. */
export const codeOf = (r: Rules, play: Play) => `${r.size}${r.pace}${r.food}${play[0]}${r.mods.filter(m => m !== 'pals' || play === 'two').reduce((s, m) => s + 2 ** MODS.indexOf(m), 0).toString(36)}`;

/** Направления: вверх, вправо, вниз, влево. */
export type Dir = 0 | 1 | 2 | 3;
export const back = (d: number) => (d + 2) % 4;
/** Поворот: на каком шаге, кто и куда. */
export type Turn = [n: number, side: Side, d: Dir];

/**
 * cells - от головы к хвосту, dirs - в какую сторону змейка шла, когда вошла в клетку, realm - в каком из двух миров это было.
 * dir - куда поползёт. grow - на сколько ещё вырастет. out - уснула. hold - сколько шагов стоит, safe - сколько шагов её нельзя обидеть, dizzy - сколько ещё кружится голова.
 * warp - нора, из которой она сейчас вынырнет. flip и shed - на следующем шаге перевернётся и сбросит шкурку. wish - поворот, который ждёт своего шага.
 * leap - на каком шаге голова перескочила: вынырнула из норки или поменялась местами с хвостом. strain - сколько шагов упирается в ящик, который не сдвинуть. tail - клетка, откуда только что ушёл хвост, moved - ползла ли на последнем шаге: это нужно, чтобы рисовать плавно.
 */
export interface Worm { side: Side; cells: number[]; dirs: number[]; realm: number[]; dir: number; grow: number; out: boolean; hold: number; safe: number; dizzy: number; ate: number; warp: number; flip: boolean; shed: boolean; wish: number; hope: number; tail: number; moved: boolean; leap: number; strain: number }
/** mate - второй плод у норок. lock - заперт. guard - с каких сторон плетень (биты вверх, вправо, вниз, влево). mat - плод ещё в ящике, и вот куда ящик толкать. fly - куда летит наискосок. from и since - откуда и на каком шаге сдвинулся. */
export interface Fruit { id: number; at: number; mate: number; lock: boolean; guard: number; mat: number; fly: number; from: number; since: number }
/** to - куда прыгнет, -1 - ещё не решила. left - через сколько шагов. */
export interface Toad { at: number; from: number; since: number; to: number; left: number }
/** rest - сколько ещё сидит в норке. */
export interface Mouse { at: number; from: number; since: number; rest: number }
export interface Gate { cells: number[]; shift: number }
/** Что случилось на шаге: по этому страница играет звуки и рисует брызги. */
export type Happen = 'eat' | 'hole' | 'flip' | 'shed' | 'stone' | 'key' | 'push' | 'crate' | 'stuck' | 'dizzy' | 'world' | 'arrow' | 'open' | 'shut' | 'hop' | 'steal' | 'mouse' | 'gold' | 'bonus' | 'crash' | 'stop' | 'sleep' | 'life' | 'wake' | 'heart';
export interface Ev { t: Happen; side?: Side; at: number; to?: number; id?: number; why?: Crash }
/** Во что врезалась. */
export type Crash = 'edge' | 'stone' | 'gate' | 'toad' | 'lock' | 'fence' | 'crate' | 'self' | 'pal' | 'mirror';
/** Сквозь это можно пройти, когда змейку нельзя обидеть. Остальное твёрдое, и она просто останавливается. */
const soft = (w: Crash) => w === 'self' || w === 'pal' || w === 'mirror' || w === 'toad';

const GATE = 22, STAND = 10, GUARD = 8, NAP = 30;
const HARD = 1, GATES = 2, GOODS = 4, BODY = 8, THING = 16, KEEP = 32;

/** Соседи клеток: они одни и те же у всех игр на таком поле. near - по четыре подряд на клетку: вверх, вправо, вниз, влево. ring - все вокруг. */
interface Atlas { near: Int16Array; ring: number[][] }
const maps = new Map<string, Atlas>();
function atlas(size: Plot, open: boolean): Atlas {
  const key = size + open, have = maps.get(key); if (have) return have;
  const { w, h } = PLOTS[size], at = (x: number, y: number) => open ? (y + h) % h * w + (x + w) % w : x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x, near = new Int16Array(w * h * 4), ring: number[][] = [];
  for (let c = 0; c < w * h; c++) { const x = c % w, y = (c - x) / w; near.set([at(x, y - 1), at(x + 1, y), at(x, y + 1), at(x - 1, y)], c * 4); ring.push([-1, 0, 1].flatMap(b => [-1, 0, 1].map(a => a || b ? at(x + a, y + b) : -1)).filter(q => q >= 0)); }
  const made = { near, ring }; maps.set(key, made); return made;
}
const dup = (v: unknown): unknown => Array.isArray(v) ? v.map(dup) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, dup(q)])) : v;

export class Snake {
  readonly rules: Rules; readonly play: Play;
  /** Кто рулит вверх и вниз, когда змейка одна на двоих. Второй рулит влево и вправо. */
  readonly helm: Side;
  /** Сколько сделано шагов, когда был последний и когда будет следующий: миллисекунды от начала игры. */
  n = 0; time = 0; next = 0;
  /** score - очки, ate - сколько съедено плодов: от этого зависят камни, стрелки и разгон. lives - запасные сердечки. */
  score = 0; ate = 0; lives = 0; world = 0;
  /** naps - сколько раз змейки засыпали, due - сколько плодов должно быть съедено, чтобы появилось сердечко для уснувшей. С каждым разом нужно на плод больше: иначе выгодно было бы врезаться нарочно, чтобы снова стать короткой. */
  naps = 0; due = 0;
  /** Когда последний раз что-то съели, миллисекунды от начала игры. */
  private fed = 0;
  /** crash - доигрались, full - на поле больше нет места: это победа. */
  end: '' | 'crash' | 'full' = '';
  worms: Worm[] = []; fruits: Fruit[] = []; stones: number[] = []; skins: number[][] = []; arrows: [number, number][] = []; gates: Gate[] = []; shut: number[] = []; toads: Toad[] = [];
  keys: number[] = []; shrooms: number[] = [];
  /** На каком шаге миры поменялись местами и кто съел плод: другому нужно больше времени, он этого не ждал. */
  shift = -99; private by: Side = 'a';
  /** Сердечко, которое разбудит друга, золотой плод и мышка. till - на каком шаге золотой плод пропадёт, span - сколько шагов он лежит. */
  heart = -1; gold = -1; till = 0; span = 1; mouse: Mouse | null = null;
  /** Камни, которые ещё падают, и на каком шаге станут твёрдыми: от камня, который упал перед самым носом, не увернуться. */
  fresh: [number, number][] = [];
  ev: Ev[] = [];
  private dice: number; private ids = 0;
  private readonly on: Record<string, boolean>; private readonly map: Atlas;

  constructor(rules: Rules, seed: number, play: Play = 'solo', helm: Side = 'a') {
    this.rules = rules; this.play = play; this.helm = helm; this.dice = seed | 0; this.on = Object.fromEntries(rules.mods.map(m => [m, true])); this.map = atlas(rules.size, !!this.on.open);
    const { on, w, h } = this, { len, rows, toads, arrows, gates } = PLOTS[rules.size], line = (y: number, right: boolean) => Array.from({ length: len }, (_, i) => y * w + (right ? len - 1 - i : w - len + i));
    this.lives = (play === 'one' ? 2 : 0) + (on.hearts ? 2 : 0);
    this.worms.push(this.born('a', line(play === 'two' ? rows[0] : on.mirror ? rows[1] : h - 1 >> 1, true), 1));
    if (play === 'two') this.worms.push(this.born('b', line(rows[1], false), 3));
    if (on.gates) for (let i = 0; i < gates[0]; i++) this.fence(gates[1], i);
    if (on.toads) for (let i = 0; i < toads; i++) { const at = this.pick(c => this.far(c, 5)); if (at >= 0) this.toads.push({ at, from: at, since: -99, to: -1, left: 14 + i * 9 + this.roll(8) }); }
    if (on.arrows) for (let i = 0; i < arrows[0]; i++) this.point();
    if (on.mouse) this.mouse = { at: -1, from: -1, since: -99, rest: 12 };
    this.refill(); this.ev = [];
  }
  private born(side: Side, cells: number[], dir: number): Worm { return { side, cells, dirs: cells.map(() => dir), realm: cells.map(() => this.world), dir, grow: 0, out: false, hold: 0, safe: 0, dizzy: 0, ate: 0, warp: -1, flip: false, shed: false, wish: -1, hope: 0, tail: -1, moved: false, leap: -99, strain: 0 }; }
  /** Такая же игра в тот же миг, но дальше живёт сама по себе. */
  copy(): Snake { const { rules, on, map, ...rest } = this; return Object.assign(Object.create(Snake.prototype) as Snake, dup(rest), { rules, on, map }); }
  /** Отпечаток: по нему страница и сервер узнают, что считают одну и ту же игру. */
  get mark(): string { let k = this.dice ^ this.n * 31 ^ this.score * 1009; for (const w of this.worms) for (const c of [w.cells.length, w.cells[0] ?? -1, w.dir, w.dizzy]) k = Math.imul(k ^ c, 16777619); return (k >>> 0).toString(36); }

  get w() { return PLOTS[this.rules.size].w; }
  get h() { return PLOTS[this.rules.size].h; }
  get size() { return this.w * this.h; }
  /** За сколько миллисекунд змейка проползёт следующую клетку. */
  get pace() { const { ms } = PACES[this.rules.pace]; return this.on.rush ? Math.max(70, Math.round(ms * 50 / (50 + Math.min(40, this.ate)))) : ms; }
  /** Сколько шагов в стольких миллисекундах. */
  private steps(ms: number) { return Math.round(ms / this.pace); }
  /** Живые змейки. */
  get live() { return this.worms.filter(w => !w.out); }
  has(m: Mod) { return !!this.on[m]; }
  /** Рулит ли она уже наоборот. Сразу после мухомора ещё нет: сначала это нужно заметить. */
  reels(w: Worm) { return w.dizzy > 0 && w.dizzy <= this.steps(5000); }
  /** Миры только что поменялись, и для этой змейки все хвосты ещё мягкие: через них как раз могли ползти. at - на каком шаге. */
  melting(side: Side, at = this.n) { return !!this.on.worlds && at - this.shift < Math.ceil((side === this.by ? 450 : 600) / this.pace); }
  /** Клетка в сторону d, -1 - там забор. */
  go(c: number, d: number) { return this.map.near[c * 4 + d]; }
  private ring(c: number) { return this.map.ring[c]; }
  /** Отражение клетки. */
  flip(c: number) { return this.size - 1 - c; }
  dist(a: number, b: number) { const { w, h } = this, x = Math.abs(a % w - b % w), y = Math.abs(Math.floor(a / w) - Math.floor(b / w)); return this.on.open ? Math.min(x, w - x) + Math.min(y, h - y) : x + y; }
  /** Камень ещё падает, а шкурка ещё мягкая. */
  falling(c: number) { return this.fresh.some(q => q[0] === c && this.n < q[1]); }
  /** За сколько шагов предупреждаем о калитке и о прыжке жабы: на глаз это всегда одно и то же время, даже когда змейка разогналась. */
  get warn() { return Math.ceil(700 / this.pace); }
  /** Дырка в сыре. Они лежат через клетку, как на шахматной доске, и вместе со змейкой не ползут: ползи они с ней, голова всегда натыкалась бы на целый кусок. */
  hole(c: number) { return !!this.on.cheese && (c % this.w + Math.floor(c / this.w)) % 2 === 1; }
  /** Твёрдая ли i-я клетка змейки: там может быть дырка, а часть хвоста могла остаться в другом мире. */
  firm(w: Worm, i: number) { return !this.hole(w.cells[i]) && !(this.on.worlds && w.realm[i] !== this.world); }
  /** Стрелка, с которой голова уйдёт только туда, куда та показывает. Навстречу стрелке ползти можно, а если там ящик и его не сдвинуть, то и свернуть. */
  led(w: Worm): number { const a = !w.hold && !w.strain && w.warp < 0 && this.on.arrows ? this.arrows.find(([c]) => c === w.cells[0]) : undefined; return a && a[1] !== back(w.dirs[0]) && !this.walled(this.go(a[0], a[1]), w) ? a[1] : -1; }
  /** Занята ли клетка так, что голова о неё разобьётся. */
  private walled(q: number, w: Worm): boolean {
    const { on } = this;
    return q < 0 || this.shut.includes(q) || this.toads.some(t => t.at === q) || (this.stones.includes(q) || this.skins.some(s => s.includes(q))) && !this.falling(q)
      || !this.hole(q) && this.live.some(v => (v === w || !on.pals && !v.safe) && v.cells.some((c, i) => (c === q || on.mirror && v === w && this.flip(c) === q) && (i < v.cells.length - 1 || v.grow > 0 || v.hold > 0) && !(on.worlds && v.realm[i] !== this.world)));
  }

  // ------------------------------------------------------------ случай и место на поле
  private roll(n: number): number { let t = this.dice = this.dice + 0x6d2b79f5 | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) % n; }
  /** Что лежит на каждой клетке. */
  private plan(): Uint8Array {
    const g = new Uint8Array(this.size), put = (c: number, v: number) => { if (c >= 0) g[c] |= v; };
    for (const c of this.stones) put(c, HARD); for (const s of this.skins) for (const c of s) put(c, HARD);
    for (const q of this.gates) for (const c of q.cells) put(c, GATES);
    for (const f of this.fruits) { put(f.at, GOODS); put(f.mat, KEEP); }
    for (const w of this.live) { for (const c of w.cells) put(c, BODY); put(w.warp, KEEP); }
    for (const c of [...this.keys, ...this.shrooms, this.heart, this.gold, this.mouse?.at ?? -1]) put(c, THING);
    for (const t of this.toads) { put(t.at, THING); put(t.to, KEEP); }
    for (const [c, d] of this.arrows) { put(c, THING); put(this.go(c, d), KEEP); }
    return g;
  }
  /** Клетки, откуда всегда можно выползти: тупики сюда не входят. */
  private core(): boolean[] {
    const hard = this.plan().map(v => v & HARD), ok = Array.from(hard, v => !v), ways = ok.map((v, c) => v ? [0, 1, 2, 3].filter(d => { const q = this.go(c, d); return q >= 0 && ok[q]; }).length : 9), line = ways.flatMap((n, c) => n < 2 ? [c] : []);
    for (let c = line.pop(); c !== undefined; c = line.pop()) { if (!ok[c]) continue; ok[c] = false; for (let d = 0; d < 4; d++) { const q = this.go(c, d); if (q >= 0 && ok[q] && --ways[q] < 2) line.push(q); } }
    return ok;
  }
  /** Не ближе k клеток от каждой головы. И от того места, где она окажется через шаг: у выхода из норки, а у перевёртыша там, где сейчас хвост. */
  private far(c: number, k: number) { return this.live.every(w => this.dist(c, w.cells[0]) >= k && (w.warp < 0 || this.dist(c, w.warp) >= k) && (!w.flip || this.dist(c, w.cells[w.cells.length - 1]) >= k)); }
  /** Случайная свободная клетка, которая подходит. -1 - такой нет. В самой середине поля голова встречает своё отражение, поэтому там ничего не кладём. */
  private pick(ok: (c: number, g: Uint8Array) => boolean, g = this.plan()): number {          // у каждой клетки свой жребий: если поле чуть другое, потому что поворот друга опоздал, выпадет почти всегда та же клетка
    const k = this.roll(2 ** 30); let best = -1, low = Infinity;
    for (let c = 0; c < g.length; c++) if (!g[c] && !(this.on.mirror && this.flip(c) === c)) { let v = Math.imul(k ^ Math.imul(c + 1, 0x9e3779b1), 0x85ebca6b); v ^= v >>> 13; v = Math.imul(v, 0xc2b2ae35); v = (v ^ v >>> 16) >>> 0; if (v < low && ok(c, g)) { low = v; best = c; } }
    return best;
  }
  /** Вокруг свободно, и сюда можно поставить твёрдое: оно ни с чем не сомкнётся и не сделает тупика. */
  private roomy(c: number, g: Uint8Array) {
    if (this.ring(c).some(q => g[q] & (HARD | GATES | GOODS))) return false;
    return [0, 1, 2, 3].every(d => { const q = this.go(c, d); return q < 0 || [0, 1, 2, 3].filter(e => { const z = this.go(q, e); return z >= 0 && z !== c && !(g[z] & HARD); }).length > 1; });
  }

  /** То же для тесного поля: касаться углом уже можно, лишь бы трава осталась одним куском и без тупиков. Другие замки и ящики здесь тоже стены. */
  private snug(c: number, g: Uint8Array) {
    const goods = new Set(this.fruits.filter(f => f.lock || f.mat >= 0).map(f => f.at)), wall = (q: number) => q < 0 || q === c || !!(g[q] & (HARD | GATES)) || goods.has(q), near = [0, 1, 2, 3].map(d => this.go(c, d)).filter(q => !wall(q));
    if (near.some(q => [0, 1, 2, 3].filter(d => !wall(this.go(q, d))).length < 2)) return false;
    const seen = new Set(near.slice(0, 1)); for (const q of seen) for (let d = 0; d < 4; d++) { const z = this.go(q, d); if (!wall(z)) seen.add(z); }
    return seen.size === g.reduce((n, _, q) => n + (wall(q) ? 0 : 1), 0);
  }

  // ------------------------------------------------------------ что появляется
  private stone() { const c = this.stones.length < this.size * .12 ? this.pick((c, g) => this.roomy(c, g) && this.far(c, 4)) : -1; if (c >= 0) { this.stones.push(c); this.soften([c]); this.ev.push({ t: 'stone', at: c }); } }
  /** Только что появившееся твёрдое ещё 700 миллисекунд мягкое: от того, что возникло перед самым носом, не увернуться. */
  private soften(cells: number[]) { const till = this.n + this.warn; this.fresh = [...this.fresh.filter(q => q[1] > this.n), ...cells.map((c): [number, number] => [c, till])]; }
  private point() {
    if (this.arrows.length >= PLOTS[this.rules.size].arrows[1]) return;
    const ways = (c: number, g: Uint8Array) => [0, 1, 2, 3].filter(d => { const q = this.go(c, d); return q >= 0 && !(g[q] & ~BODY) && !(this.on.mirror && this.flip(q) === q); }), g = this.plan(), c = this.pick(c => this.far(c, 3) && !this.ring(c).some(q => this.arrows.some(a => a[0] === q)) && ways(c, g).length > 0, g);
    if (c >= 0) { const w = ways(c, g); this.arrows.push([c, w[this.roll(w.length)]]); }
  }
  /** Калитка: прямой кусок ограды внутри поля. */
  private fence(len: number, i: number) {
    const { w, h } = this;
    for (let k = 0; k < 60; k++) {
      const flat = this.roll(2) === 0, x = 2 + this.roll(w - 4 - (flat ? len - 1 : 0)), y = 2 + this.roll(h - 4 - (flat ? 0 : len - 1)), cells = Array.from({ length: len }, (_, j) => flat ? y * w + x + j : (y + j) * w + x), g = this.plan();
      if (cells.every(c => !g[c] && this.roomy(c, g) && this.far(c, 3) && !this.worms.some(m => Math.floor(m.cells[0] / w) === Math.floor(c / w)))) { this.gates.push({ cells, shift: i * 15 }); return; }
    }
  }
  /** С каких сторон поставить плетень: хотя бы с одной подойти можно. */
  private hedge(at: number, g: Uint8Array): number {
    const free = [0, 1, 2, 3].filter(s => { const q = this.go(at, s); return q >= 0 && !(g[q] & HARD); }), list = [1, 2, 4, 8, 3, 6, 12, 9, 5, 10, 7, 14, 13, 11].filter(m => free.some(s => !(m >> s & 1)));
    return list.length ? list[this.roll(list.length)] : 0;
  }
  /** Кладёт плод на клетку. */
  private lay(at: number, more: Partial<Fruit> = {}): Fruit { const f: Fruit = { id: ++this.ids, at, mate: 0, lock: false, guard: 0, mat: -1, fly: this.roll(4), from: at, since: -99, ...more }; this.fruits.push(f); return f; }
  /** Ищет место новому плоду. Если строгих условий не выполнить, соглашается на любое свободное. plain - без затей, hard - но его потом запрут, поэтому подальше от голов. */
  private seed(plain = false, hard = false): Fruit | null {
    const { on } = this, core = this.core(), g = this.plan(), round = (c: number, bad: number) => [0, 1, 2, 3].every(d => { const q = this.go(c, d); return q >= 0 && !(g[q] & bad); }), fair = (c: number) => core[c] && !(on.mirror && this.flip(c) === c) && (!on.portal || round(c, HARD));
    const kinds = plain ? [] : ['key', 'boxes', 'shield'].filter(k => on[k]), kind = kinds[kinds.length > 1 ? this.roll(kinds.length) : 0];          // каждому плоду что-то одно: замок, ящик или плетень
    if (kind === 'key' || kind === 'boxes') {
      const box = kind === 'boxes'; let c = this.apart(c => fair(c) && this.roomy(c, g) && (!box || round(c, HARD | GATES)), g);
      if (c < 0 && !box) c = this.apart(c => fair(c) && this.snug(c, g), g);
      if (c >= 0 && box) { const mat = this.rug(c, g); if (mat >= 0) return this.lay(c, { mat }); }
      if (c >= 0 && !box) return this.lay(c, { lock: true });
    }
    let c = on.shield && !plain ? this.apart(fair, g) : -1;
    if (c >= 0) return this.lay(c, { guard: this.hedge(c, g) });
    if (hard) c = this.apart(fair, g);
    if (c < 0) c = this.pick(c => fair(c) && this.far(c, 2), g);
    if (c < 0) c = this.pick(fair, g); if (c < 0) c = this.pick(c => !(on.mirror && this.flip(c) === c), g);
    return c < 0 ? null : this.lay(c);
  }
  /** Место для твёрдого плода: до него от каждой головы больше полусекунды пути, даже когда змейка разогналась, иначе не увернуться. На тесном поле хотя бы четыре клетки. */
  private apart(ok: (c: number) => boolean, g: Uint8Array): number { let c = -1; for (let k = Math.max(4, Math.ceil(560 / this.pace)); k > 3 && c < 0; k--) c = this.pick(c => this.far(c, k) && ok(c), g); return c; }
  /** Второй плод у норок: оба исчезнут разом. */
  private pair(f: Fruit) { const q = this.seed(true, f.lock); if (q) { q.lock = f.lock && this.far(q.at, 4); q.mate = f.id; f.mate = q.id; } }          // запертый плод твёрдый: перед самым носом ему не место
  /** Сколько толчков нужно ящику, чтобы попасть на каждую клетку. Стенки и камни мешают и ящику, и тому, кто толкает. goal - дальше этой клетки не ищем. */
  private pushes(from: number, g: Uint8Array, goal = -1): number[] {
    const far = Array(this.size).fill(-1) as number[], line = [from], shut = (c: number) => c < 0 || !!(g[c] & (HARD | GATES)); far[from] = 0;
    for (const c of line) if (c === goal) break; else if (!(this.on.mirror && this.flip(c) === c)) for (let d = 0; d < 4; d++) { const q = this.go(c, d); if (!shut(q) && !shut(this.go(c, back(d))) && far[q] < 0) { far[q] = far[c] + 1; line.push(q); } }
    return far;
  }
  /** Место для коврика: ящик до него дотолкать можно, но не одним толчком. */
  private rug(from: number, g: Uint8Array): number { const far = this.pushes(from, g); return this.pick(c => far[c] > 1 && far[c] < 6 && !(this.on.mirror && this.flip(c) === c), g); }
  /** На поле снова столько плодов, ключей и мухоморов, сколько положено. */
  private refill() {
    const { on } = this, want = fits(this.rules), sets = () => this.fruits.filter(f => !f.mate || f.mate > f.id).length;
    while (sets() < want) { const f = this.seed(); if (!f) break; if (on.portal && f.mat < 0) this.pair(f); }
    if (!this.fruits.length) { this.end = 'full'; return; }
    for (const f of this.fruits) if (f.guard && ![0, 1, 2, 3].some(s => { const q = this.go(f.at, s); return q >= 0 && !(f.guard >> s & 1) && !this.stones.includes(q) && !this.skins.some(k => k.includes(q)); })) f.guard = 0;          // к плоду стало не подойти: плетень падает
    if (this.fruits.some(f => f.lock) && !this.keys.length) { const core = this.core(); let c = this.pick(c => core[c] && this.far(c, 3)); if (c < 0) c = this.pick(() => true); if (c >= 0) this.keys.push(c); else for (const f of this.fruits) f.lock = false; }
    if (on.key && this.ev.length) this.unbar();
    if (on.poison) while (this.shrooms.length < want) { const f = this.fruits[this.roll(this.fruits.length)]; let c = this.pick(c => this.far(c, 3) && this.dist(c, f.at) < 4 && this.dist(c, f.at) > 1); if (c < 0) c = this.pick(c => this.far(c, 3)); if (c < 0) break; this.shrooms.push(c); }
  }

  /** Замки открываются сами. */
  private unlock() { if (this.keys.length) this.ev.push({ t: 'key', at: this.keys[0] }); this.keys = []; for (const f of this.fruits) f.lock = false; }
  /** Запертые плоды вместе со шкуркой могли отрезать ключ: тогда замки не нужны. */
  private unbar() {
    const locks = new Set(this.fruits.filter(f => f.lock).map(f => f.at)); if (!locks.size || !this.keys.length) return;
    const g = this.plan(), seen = new Set(this.live.map(w => w.warp >= 0 ? w.warp : w.cells[0])); for (const c of seen) for (let d = 0; d < 4; d++) { const q = this.go(c, d); if (q >= 0 && !(g[q] & HARD) && !locks.has(q)) seen.add(q); }
    if (!this.keys.some(c => seen.has(c))) this.unlock();
  }
  /** Почти минуту никто ничего не съел: может быть, до плода и не добраться. Замки открываются, плетни падают, а ящики меняются на новые. */
  private relent() {
    this.fed = this.time; for (const f of this.fruits) { if (f.mat >= 0) this.ev.push({ t: 'stuck', at: f.at }); f.guard = 0; }
    this.unlock(); this.fruits = this.fruits.filter(f => f.mat < 0);
  }

  // ------------------------------------------------------------ шаг
  /** Один шаг: повороты и перевёртыши, движение предметов, удары обеих змеек по одному и тому же полю, сдвиг, еда, а потом то, что появляется. */
  step(turns: readonly Turn[] = []) {
    if (this.end) return;
    const { on } = this;
    this.n++; this.ev = []; this.time = this.next;
    for (const w of this.live) { this.steer(w, turns); if (w.flip && w.warp < 0) this.turnover(w); if (w.shed && w.warp < 0) this.shedding(w); }
    const aims = new Map(this.live.map(w => [w, w.hold ? w.cells[0] : w.warp >= 0 ? w.warp : this.go(w.cells[0], w.dir)])), aimed = new Set(aims.values());
    if (on.gates) this.swing(); if (on.toads) this.hop(); if (on.wings || on.magnet || on.shy) this.drift(aimed); if (on.mouse) this.scurry(aimed);
    if (this.gold >= 0 && this.n > this.till && !aimed.has(this.gold)) this.gold = -1;
    // куда встанут змейки, если никто не врежется: хвост, который уходит, дорогу не загораживает
    const after = new Map(this.live.map(w => [w, w.hold ? w.cells : [aims.get(w)!, ...w.grow ? w.cells : w.cells.slice(0, -1)]]));
    const crashed: Worm[] = [], went: Worm[] = [];
    for (const w of this.live) {
      w.moved = false; w.tail = -1; if (w.safe) w.safe--; if (w.dizzy) w.dizzy--;
      if (w.hold) { w.hold--; continue; }
      if (w.warp >= 0) w.leap = this.n;
      const to = aims.get(w)!, why = this.hit(w, to, after), kind = w.safe || on.calm || why === 'crate' && ++w.strain * this.pace < 1000;          // в ящик можно упираться почти секунду: за ним мог проползать друг или закрыться калитка
      if (why && !(kind && soft(why))) { if (kind) { this.ev.push({ t: 'stop', side: w.side, at: w.cells[0], why }); if (on.calm && why === 'crate') { this.fruits = this.fruits.filter(f => f.at !== to); this.ev.push({ t: 'stuck', at: to }); } } else { crashed.push(w); this.ev.push({ t: 'crash', side: w.side, at: w.cells[0], to, why }); } continue; }
      const box = this.fruits.find(f => f.at === to && f.mat >= 0);
      if (box) this.shove(box, this.go(to, w.dir), w);
      went.push(w);
    }
    const met = crashed.length > 1 ? crashed.filter(w => this.ev.some(e => e.t === 'crash' && e.side === w.side && e.why === 'pal')) : [];
    if (met.length) {          // врезались на одном шаге, и хотя бы одна в друга: он уснул, его хвост исчез, и она ползёт дальше. Если друг в друга, засыпает та, что короче
      const [p, q] = met, luck = !q ? p : p.cells.length === q.cells.length ? this.n % 2 ? p : q : p.cells.length > q.cells.length ? p : q;
      crashed.splice(crashed.indexOf(luck), 1); went.push(luck); this.ev = this.ev.filter(e => e.t !== 'crash' || e.side !== luck.side);
    }
    for (const w of went) {
      const to = aims.get(w)!;
      w.strain = 0; w.cells.unshift(to); w.dirs.unshift(w.dir); w.realm.unshift(this.world); w.warp = -1; w.moved = true;
      if (w.grow) w.grow--; else { w.tail = w.cells.pop()!; w.dirs.pop(); w.realm.pop(); }
    }
    for (const w of went) this.feed(w);
    for (const w of crashed) this.fall(w);
    if (!this.live.length && !this.worms.some(w => w.hold < 0)) this.end = 'crash';
    if (!this.end) { this.rouse(); if (this.time - this.fed > 45000) this.relent(); this.refill(); }
    this.next += this.pace;
  }
  /** В мирной игре змейка, которая упёрлась, от нажатия «назад» разворачивается: иначе в тупике она осталась бы навсегда. */
  private balks(w: Worm, d: number) { return !!this.on.calm && !w.moved && !w.hold && w.warp < 0 && w.cells.length > 1 && d === back(w.dirs[0]); }
  /** Будет ли от такого нажатия толк. */
  heeds(w: Worm, d: number) { return d !== w.dir && d !== back(w.dirs[0]) || this.balks(w, d); }
  /** Поворот: только вбок от того, как змейка вошла в клетку. За шаг один, лишний подождёт следующего. */
  private steer(w: Worm, turns: readonly Turn[]) {
    const mine = turns.filter(([, s, d]) => this.play === 'one' ? s === this.helm === (d % 2 === 0) : s === w.side).map(([, , d]) => this.reels(w) ? back(d) : d), list = w.wish >= 0 ? [w.wish, ...mine] : mine, led = this.led(w), wait = Math.ceil(400 / this.pace);
    w.wish = -1;
    if (led >= 0) { w.dir = led; this.ev.push({ t: 'arrow', side: w.side, at: w.cells[0], to: led }); if (list.length) { w.wish = list[list.length - 1]; w.hope = wait; } return; }
    if (list.some(d => this.balks(w, d)) && !list.some(d => d % 2 !== w.dirs[0] % 2)) { w.flip = true; return; }
    if (this.play === 'one' && !w.hold) {          // рулят двое, и нажатия приходят в любом порядке: берём то, что поперёк хода, а второе немного ждёт
      const i = list.findIndex(d => d % 2 !== w.dirs[0] % 2 || d === w.dirs[0] && d !== w.dir), rest = i < 0 ? list : list.filter(d => d % 2 !== list[i] % 2);
      if (i >= 0) w.dir = list[i];          // второе условие: свернула, упёрлась и стоит, а прямо свободно
      if (rest.length) { w.hope = mine.length ? wait : w.hope - 1; if (w.hope > 0) w.wish = rest[rest.length - 1]; }
      return;
    }
    for (let i = 0; i < list.length; i++) if (list[i] !== back(w.dirs[0]) && list[i] !== w.dir) { w.dir = list[i]; if (w.hold) continue; if (i + 1 < list.length) w.wish = list[list.length - 1]; return; }
  }
  /** Голова и хвост меняются местами. Новая голова смотрит туда, откуда только что ушёл хвост: там почти всегда свободно. А если занято, туда, где свободнее. */
  private turnover(w: Worm) {
    const n = w.cells.length; w.flip = false;
    if (n < 2) return;
    const from = back(w.dirs[n - 1]), dirs = w.cells.map((_, i) => i < n - 1 ? back(w.dirs[n - 2 - i]) : back(w.dirs[0]));
    w.cells.reverse(); w.realm.reverse(); w.dirs = dirs; w.dir = from; w.wish = -1; w.hold = Math.max(2, Math.ceil(400 / this.pace)); w.leap = this.n + w.hold;
    const g = this.plan(), run = (d: number) => { let c = w.cells[0], k = 0; while (k < 6) { c = this.go(c, d); if (c < 0 || g[c] & (HARD | BODY) || this.shut.includes(c) || this.toads.some(t => t.at === c)) break; k++; } return k; };
    if (!run(w.dir)) { const [best] = [0, 1, 2, 3].map(d => [d, run(d)]).sort((a, b) => b[1] - a[1] || a[0] - b[0]); if (best[1]) w.dir = best[0]; }
    if (this.on.calm && [0, 1, 2, 3].every(d => !run(d))) {          // мирная змейка заперта с обоих концов: камни вокруг головы рассыпаются
      const near = new Set([0, 1, 2, 3].map(d => this.go(w.cells[0], d))); this.stones = this.stones.filter(c => !near.has(c)); this.skins = this.skins.map(s => s.filter(c => !near.has(c))).filter(s => s.length);
    }
    this.ev.push({ t: 'flip', side: w.side, at: w.cells[0], to: w.cells[n - 1] });
  }
  /** Старая шкурка каменеет, а змейка снова короткая. Твёрдой шкурка становится не сразу: сквозь неё как раз мог ползти друг. */
  private shedding(w: Worm) {
    w.shed = false; if (w.cells.length < 4) return;
    const busy = new Set([...this.stones, ...this.skins.flat(), ...this.live.flatMap(q => q === w ? w.cells.slice(0, 2) : q.cells)]), skin = [...new Set(w.cells.filter((c, i) => i > 1 && !this.hole(c) && !busy.has(c)))];
    w.cells.length = w.dirs.length = w.realm.length = 2; w.grow = PLOTS[this.rules.size].len - 2;
    this.skins.push(skin); this.soften(skin); while (this.skins.length > 1 && this.stones.length + this.skins.flat().length > this.size / 4) this.skins.shift();          // когда твёрдого уже четверть поля, рассыпается самая старая
    const hard = new Set(skin); this.arrows = this.arrows.filter(([c, d]) => !hard.has(c) && !hard.has(this.go(c, d)));
    this.crumble(w); this.rebox();
    const core = this.core(); for (const f of [...this.fruits]) if (f.mat < 0 && !core[f.at] && this.fruits.includes(f)) this.take(f);          // что осталось в тупике, появится в другом месте
    this.keys = this.keys.filter(c => core[c]); if (this.heart >= 0 && !core[this.heart]) this.heart = -1;
    this.ev.push({ t: 'shed', side: w.side, at: w.cells[0] });
  }
  /** Шкурка не должна запирать ни кусок поля, ни саму змейку: рассыпается там, где иначе не пройти. */
  private crumble(w: Worm) {
    const skin = () => new Set(this.skins.flat()), drop = (cells: number[]) => { const s = new Set(cells); this.skins = this.skins.map(q => q.filter(c => !s.has(c))).filter(q => q.length); }, rock = new Set(this.stones);
    // дешёвый путь: по траве бесплатно, сквозь шкурку за плату
    const route = (neck: number, goal: (c: number) => boolean): number[] | null => {
      const was = new Map<number, number>([[w.cells[0], -1]]), hard = skin();
      for (let now = [w.cells[0]], later: number[] = []; now.length; [now, later] = [later, []]) for (const c of now) {
        if (goal(c)) { const path: number[] = []; for (let q = c; q >= 0; q = was.get(q)!) if (hard.has(q)) path.push(q); return path; }
        for (let d = 0; d < 4; d++) { const q = this.go(c, d); if (q < 0 || q === neck || rock.has(q) || was.has(q)) continue; was.set(q, c); if (hard.has(q)) later.push(q); else now.push(q); }
      }
      return null;
    };
    for (let k = 0; k < 40; k++) {
      const hard = skin(), seen = new Set([w.cells[0]]); for (const c of seen) for (let d = 0; d < 4; d++) { const q = this.go(c, d); if (q >= 0 && !rock.has(q) && !hard.has(q)) seen.add(q); }
      const path = seen.size + rock.size + hard.size < this.size ? route(-1, c => !hard.has(c) && !seen.has(c)) : null;
      if (!path?.length) break;
      drop(path);
    }
    for (let k = 0; k < 40; k++) { const core = this.core(), path = route(w.cells[1], c => core[c] && c !== w.cells[0]); if (!path?.length) break; drop(path); }
  }
  /** Ящики, которые уже не дотолкать, меняются на новые в другом месте. */
  private rebox() {
    if (!this.on.boxes) return;
    const g = this.plan();
    for (const f of [...this.fruits]) if (f.mat >= 0 && this.pushes(f.at, g, f.mat)[f.mat] < 0) { this.fruits.splice(this.fruits.indexOf(f), 1); this.ev.push({ t: 'stuck', at: f.at }); }
  }
  /** Калитки закрываются и открываются по очереди. На занятой клетке дощечка ждёт, пока её освободят. */
  private swing() {
    const g = this.plan();
    for (const q of this.gates) {
      const k = (this.n + q.shift) % (2 * GATE), at = q.cells[q.cells.length >> 1];
      if (k < GATE) { if (k === 0) { this.ev.push({ t: 'open', at }); this.shut = this.shut.filter(c => !q.cells.includes(c)); } continue; }
      if (k === GATE) this.ev.push({ t: 'shut', at });
      for (const c of q.cells) if (!(g[c] & ~GATES) && !this.shut.includes(c)) this.shut.push(c);
    }
  }
  /** Сколько шагов осталось до закрытия калитки, 0 - ещё нескоро или уже закрыта. */
  soon(q: Gate) { const k = (this.n + q.shift) % (2 * GATE); return k < GATE && k >= GATE - this.warn ? GATE - k : 0; }
  private hop() {
    for (const t of this.toads) {
      t.left--;
      if (t.to < 0 && t.left > 0 && t.left <= this.warn + 1) t.to = this.pick(c => this.far(c, 3) && this.dist(c, t.at) > 1 && this.dist(c, t.at) < 6);
      if (t.left > 0) continue;
      const { to } = t; t.to = -1; t.left = 18 + this.roll(12);
      if (to < 0 || this.plan()[to] || !this.far(to, 3)) continue;                 // место заняли: посидит ещё
      t.from = t.at; t.at = to; t.since = this.n; this.ev.push({ t: 'hop', at: t.from, to });
    }
  }
  /** Плоды летят, тянутся к голове или удирают от неё. Тот, к которому голова уже тянется, никуда не денется. */
  private drift(aimed: Set<number>) {
    const { on, w, h } = this, move = (f: Fruit, c: number) => { f.from = f.at; f.at = c; f.since = this.n; };
    for (const f of this.fruits) {
      if (f.lock || f.mat >= 0 || aimed.has(f.at)) continue;
      const free = (c: number) => c >= 0 && !g[c] && !(on.mirror && this.flip(c) === c) && !(f.guard && !this.far(c, 3)), g = this.plan();
      if (on.wings && (this.n + f.id) % 3 === 0) {
        const to = (v: number) => { let x = f.at % w + (v < 2 ? 1 : -1), y = Math.floor(f.at / w) + (v === 1 || v === 2 ? 1 : -1); if (on.open) { x = (x + w) % w; y = (y + h) % h; } return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x; };
        const v = [f.fly, 3 - f.fly, f.fly ^ 1, (f.fly + 2) % 4].find(v => free(to(v)));
        if (v !== undefined) { const c = to(v); f.fly = v; move(f, c); continue; }
      }
      if (!(on.magnet || on.shy) || (this.n + f.id) % 2) continue;
      const head = this.live.map(q => q.cells[0]).sort((a, b) => this.dist(a, f.at) - this.dist(b, f.at) || a - b)[0], k = head === undefined ? 99 : this.dist(head, f.at);
      if (k > (on.magnet ? 4 : 3)) continue;
      const best = [0, 1, 2, 3].map(d => this.go(f.at, d)).filter(c => free(c) && (on.magnet ? this.dist(c, head) < k : this.dist(c, head) > k)).sort((a, b) => (this.dist(a, head) - this.dist(b, head)) * (on.magnet ? 1 : -1) || a - b)[0];
      if (best !== undefined) move(f, best);
    }
  }
  /** Мышка бежит к ближайшему плоду и уносит его. */
  private scurry(aimed: Set<number>) {
    const m = this.mouse!;
    if (m.rest) {
      if (--m.rest) return;
      const { w, h } = this; let c = this.pick(c => this.far(c, 6) && (c % w === 0 || c % w === w - 1 || c < w || c >= w * (h - 1))); if (c < 0) c = this.pick(c => this.far(c, 5));
      if (c < 0) m.rest = 6; else { m.at = m.from = c; m.since = this.n; }
      return;
    }
    if (this.n % 3 || aimed.has(m.at)) return;
    const g = this.plan(), goal = (c: number) => this.fruits.some(f => f.at === c && !f.lock && f.mat < 0 && !aimed.has(c)), was = new Map<number, number>([[m.at, -1]]);
    for (const c of was.keys()) {
      if (goal(c)) { let q = c; while (was.get(q) !== m.at) q = was.get(q)!; m.from = m.at; m.at = q; m.since = this.n; break; }
      for (let d = 0; d < 4; d++) { const q = this.go(c, d); if (q >= 0 && !was.has(q) && (!(g[q] & ~(THING | KEEP)) && !this.toads.some(t => t.at === q) || goal(q))) was.set(q, c); }
    }
    const f = this.fruits.find(f => f.at === m.at);
    if (f) { this.take(f); this.ev.push({ t: 'steal', at: m.at, id: f.id }); m.at = m.from = -1; m.rest = NAP + this.roll(10); }
  }
  /** Плод исчез, а с ним и второй у норок. */
  private take(f: Fruit) { this.fruits = this.fruits.filter(q => q !== f && q.id !== f.mate); }
  /** Двигает ящик. Мелочь из-под него отлетает в сторону, на коврике он открывается. */
  private shove(box: Fruit, to: number, w: Worm) {
    const flee = (c: number) => c === to ? this.pick(q => this.far(q, 2)) : c;
    if (this.mouse?.at === to) Object.assign(this.mouse, { at: -1, from: -1, rest: 12 });
    const lost = this.fruits.find(f => f !== box && f.at === to); if (lost) { const c = flee(to); if (c < 0) this.take(lost); else Object.assign(lost, { from: to, at: c, since: this.n }); }
    this.keys = this.keys.map(flee).filter(c => c >= 0); this.shrooms = this.shrooms.filter(c => c !== to); this.heart = flee(this.heart); this.gold = flee(this.gold);
    box.from = box.at; box.at = to; box.since = this.n; this.ev.push({ t: 'push', side: w.side, at: box.from, to });
    const own = this.fruits.find(f => f !== box && f.mat === to);          // коврик другого ящика тоже годится, на вид они одинаковые: тогда тому достаётся мой
    if (to !== box.mat && !own) { this.rebox(); return; }
    if (own) own.mat = box.mat;
    box.mat = -1; this.ev.push({ t: 'crate', side: w.side, at: to });
    if (this.on.portal) this.pair(box);
    if (own) this.rebox();
  }

  /** Во что врежется голова в клетке to. Пусто - путь свободен. */
  private hit(w: Worm, to: number, after: Map<Worm, number[]>): Crash | '' {
    const { on } = this;
    if (to < 0) return 'edge';
    if ((this.stones.includes(to) || this.skins.some(s => s.includes(to))) && !this.falling(to)) return 'stone';
    if (this.shut.includes(to)) return 'gate';
    if (this.toads.some(t => t.at === to)) return 'toad';
    const f = w.warp >= 0 ? undefined : this.fruits.find(f => f.at === to);
    if (f?.lock) return 'lock';
    if (f && f.guard >> back(w.dir) & 1) return 'fence';
    if (f && f.mat >= 0) { const q = this.go(to, w.dir); if (q < 0 || this.shut.includes(q) || this.plan()[q] & HARD || this.fruits.some(p => p.at === q && (p.lock || p.mat >= 0)) || this.toads.some(t => t.at === q) || [...after.values()].some(b => b.includes(q))) return 'crate'; }
    if (this.hole(to) || this.melting(w.side)) return '';          // сквозь дырку пролезет и хвост друга, и отражение
    for (const [v, cells] of after) {
      const own = v === w, rest = cells === v.cells, soft = own ? 0 : Math.ceil(280 / this.pace); if (!own && (on.pals || v.safe)) continue;
      for (let i = soft; i < cells.length - (rest ? soft : 0); i++) {          // голова и шея друга не в счёт: он повернул только что, и на моём экране их здесь ещё не было. Перевернулся - значит, и хвост: только что там была голова
        const c = cells[i], ghost = on.mirror && own && this.flip(c) === to && this.n - w.leap > Math.ceil(450 / this.pace); if (c !== to && !ghost) continue;          // твёрдое только своё отражение: на поле их два, и чужое сбивало бы с толку
        const k = rest ? i : i - 1; if (on.worlds && k >= 0 && v.realm[k] !== this.world) continue;
        if (c === to && !(own && !i)) return own ? 'self' : 'pal';
        if (ghost) return 'mirror';
      }
    }
    return '';
  }
  /** Что оказалось под головой. */
  private feed(w: Worm) {
    const { on } = this, at = w.cells[0], { side } = w, grow = on.cheese ? 2 : 1;
    if (this.keys.includes(at)) { this.keys = this.keys.filter(c => c !== at); for (const f of this.fruits) f.lock = false; this.ev.push({ t: 'key', side, at }); }
    if (this.shrooms.includes(at)) { this.shrooms = this.shrooms.filter(c => c !== at); w.dizzy = this.steps(5000) + (this.reels(w) ? 0 : this.steps(300)); this.ev.push({ t: 'dizzy', side, at }); }
    if (this.gold === at) { this.gold = -1; this.score += 3; w.grow += grow; this.ev.push({ t: 'bonus', side, at }); }
    if (this.mouse?.at === at) { Object.assign(this.mouse, { at: -1, from: -1, rest: NAP + 10 }); this.score++; w.grow += grow; this.ev.push({ t: 'mouse', side, at }); }          // без роста можно было бы ловить одних мышей и остаться короткой
    if (this.heart === at) { this.heart = -1; this.ev.push({ t: 'wake', side, at }); for (const q of this.worms) if (q.out) q.hold = -1; }
    const toad = this.toads.find(t => t.at === at), f = this.fruits.find(f => f.at === at && !f.lock && f.mat < 0);
    if (toad) { const to = this.pick(c => this.far(c, 3)); if (to >= 0) { Object.assign(toad, { at: to, from: at, since: this.n, to: -1, left: 24 }); this.ev.push({ t: 'hop', at, to }); } }
    if (!f) return;
    const mate = this.fruits.find(q => q.id === f.mate);
    this.take(f); this.score++; this.ate++; this.fed = this.time; w.ate++; w.grow += grow; this.ev.push({ t: 'eat', side, at, id: f.id });
    if (mate) { w.warp = mate.at; this.ev.push({ t: 'hole', side, at, to: mate.at, id: mate.id }); }
    if (on.worlds) { this.world ^= 1; this.shift = this.n; this.by = side; this.ev.push({ t: 'world', at }); }
    if (on.twin) w.flip = true;
    if (on.statue && w.ate % 5 === 0) w.shed = true;
    if (on.walls && this.ate % 2 === 0) { this.stone(); this.rebox(); }
    if (on.arrows && this.ate % 2) this.point();
    if (on.gold && this.ate % 6 === 0 && this.gold < 0) { const core = this.core(), c = this.pick(c => core[c] && this.far(c, 3)); if (c >= 0) { this.gold = c; this.span = Math.max(this.steps(6000), 2 * Math.min(...this.live.map(w => this.dist(c, w.cells[0]))) + 10); this.till = this.n + this.span; this.ev.push({ t: 'gold', at: c }); } }          // шесть секунд, а если лежит далеко, то дольше: доползти до него должно быть можно
    if (on.poison && this.shrooms.length) this.shrooms.shift();
  }
  /** Врезалась. Пока есть сердечки, начинает заново короткой, иначе засыпает. */
  private fall(w: Worm) {
    const at = w.cells[0]; Object.assign(w, { grow: 0, dizzy: 0, warp: -1, flip: false, shed: false, wish: -1, tail: -1 });
    if (this.lives) { this.lives--; w.out = true; w.hold = -1; this.ev.push({ t: 'life', side: w.side, at }); this.wake(w); return; }
    w.out = true; w.hold = 0; if (this.play === 'two') { this.due = this.ate + ++this.naps; w.cells = []; w.dirs = []; w.realm = []; this.ev.push({ t: 'sleep', side: w.side, at }); }
  }
  /** Кто-то спит: когда съедено достаточно, на поле должно лежать сердечко. Кого уже разбудили, но места не было, тот пробует снова. */
  private rouse() {
    for (const w of this.worms) if (w.out && w.hold < 0) this.wake(w);
    if (this.play === 'two' && this.heart < 0 && this.ate >= this.due && this.worms.some(w => w.out && w.hold >= 0)) { const core = this.core(); let c = this.pick(c => core[c] && this.far(c, 4)); if (c < 0) c = this.pick(() => true); if (c >= 0) { this.heart = c; this.ev.push({ t: 'heart', at: c }); } else for (const w of this.worms) if (w.out) w.hold = -1; }
  }
  /** Змейка снова на поле: короткая, на свободном месте, и сначала стоит, чтобы её успели найти глазами. */
  private wake(w: Worm) {
    w.cells = []; const g = this.plan(), list: [number, number][] = [], free = (c: number) => c >= 0 && !g[c] && !(this.on.mirror && this.live.some(q => q.cells.includes(this.flip(c))));
    for (const ahead of [5, 3, 1]) {
      for (let c = 0; c < g.length; c++) for (let d = 0; d < 4; d++) { let ok = this.far(c, 4), q = c; for (let k = 0; ok && k < ahead + 1; k++, q = q < 0 ? q : this.go(q, d)) ok = free(q); for (let k = 0, q = this.go(c, back(d)); ok && k < 2; k++, q = q < 0 ? q : this.go(q, back(d))) ok = free(q); if (ok) list.push([c, d]); }
      if (list.length) break;
    }
    if (!list.length) return;                                                          // тесно: попробует на следующем шаге
    const [c, d] = list[this.roll(list.length)], neck = this.go(c, back(d)), cells = [c, neck, this.go(neck, back(d))];
    Object.assign(w, this.born(w.side, cells, d), { ate: w.ate, hold: STAND, safe: STAND + GUARD, grow: PLOTS[this.rules.size].len - 3 });
  }
}

/** Стол со змейкой. log - повороты через пробел, helm - кто рулит вверх и вниз, ready - кто уже готов, stop - на какой миллисекунде игры стоит пауза. why - из-за кого пауза, или почему игра кончилась: left - друг ушёл, done - наигрались. cut - пауза из-за пропавшей связи, away - из-за того, что игрок ушёл в другое окно. */
export interface SnakeTable extends Base { game: 'snake'; e: number; rules: Rules; seed: number; helm: Side; phase: 'new' | 'play' | 'over'; ready: string; log: string; score: number; stop?: number; why?: string; cut?: boolean; away?: boolean }
/** Идёт ли игра и который это заход: по этому слову страница узнаёт, что известие о паузе или о новой игре до неё не дошло. */
export const pulse = (t: { round: number; e: number; phase: string; stop?: number }) => `${t.round}/${t.e}/${t.phase}/${t.stop ?? ''}`;
/** Итог: code - имя набора правил, для рекорда. */
export interface SnakeResult { game: 'snake'; score: number; gold: number; code: string }
/** Сколько у змейки расцветок. */
export const HUES = 8;
/** Больше этого за одну игру не платят. */
export const CAP = 100;
/** Монета за плод, вдвоём две. В мирной игре врезаться нельзя, и монет за неё не дают. */
export const fee = (score: number, play: Play, rules: Rules) => rules.mods.includes('calm') ? 0 : Math.min(CAP, score) * (play === 'solo' ? 1 : 2);
