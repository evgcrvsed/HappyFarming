// Ночь завода: игрока не было, а станки работали. Это время завод доживает понемногу на каждом кадре, пока игрок уже играет.
// Небольшой завод проживает его честно, шаг за шагом. Большой честно считает кусок, смотрит, что прибавилось и убавилось, и повторяет этот кусок столько раз, пока ничего не кончится: сырьё, монеты, место, запас.
import { TICK } from './belts.ts';
import { buyable, pieceCost, pieces } from './data.ts';
import { Box, IDS, KEYS, Maker, Steam, type Unit } from './nodes.ts';
import type { Goal } from './plan.ts';
import type { Works } from './works.ts';

/** Сколько секунд завод разгоняется, сколько длится кусок и сколько раз подряд его можно повторить. */
const WARM = 60, PART = 120, TIMES = 30;
/** Если всю ночь честно посчитать быстрее, чем за столько миллисекунд, то так и делаем. */
const CHEAP = 5000;
/** Ход ровный, если за два куска подряд сделано почти поровну. Дольше стольких кусков ровного хода не ждём. */
const EVEN = .15, PATIENT = 8;

/** Где что лежит в этот миг. */
interface Snap { shelf: Float64Array; wip: Float64Array; own: Float64Array; sold: Float64Array; bought: Float64Array; made: Float64Array; took: number; gold: number; xp: number; chests: Map<Box, Map<number, number>>; once: Map<Goal, number> }

export class Night {
  private w: Works; private left = 0; private a: Snap | null = null; private cost = 0; private done = 0;
  /** Сколько сделано за прошлый кусок и сколько кусков уже ждём, пока завод разгонится. */
  private pace = -1; private waits = 0;
  /** Что было, когда ночь отпустила управление: между кадрами игрок уже торгует и копает сам, и его дела повторять нельзя. */
  private seen: { gold: number; turn: number; want: string; items: Record<string, number> } | null = null;
  /** Сколько секунд ночи завод уже прожил: для полоски «догоняет». */
  total = 0;
  constructor(w: Works) { this.w = w; }

  /** Считает не дольше ms миллисекунд. */
  go(ms: number) {
    const { w } = this, { p } = w, end = performance.now() + ms; if (this.total < p.owe) this.total = p.owe; this.sift();
    while (p.owe >= TICK && performance.now() < end) {
      if (this.left <= 0) this.turn();
      const n = Math.min(8, Math.ceil(this.left / TICK), Math.floor(p.owe / TICK)), t = performance.now(); w.lazy = true; for (let i = 0; i < n; i++) w.step(); w.lazy = false;
      this.cost += performance.now() - t; this.done += n; p.owe -= n * TICK; this.left -= n * TICK;
    }
    if (p.owe < TICK) { p.owe = 0; this.total = 0; this.left = 0; this.a = null; this.cost = this.done = 0; this.pace = -1; this.waits = 0; }
    this.seen = { gold: w.s.gold, turn: w.turn, want: this.want(), items: { ...w.s.items } };
  }
  private want() { const { p } = this.w; return JSON.stringify([p.goals.map(g => [g.item, g.n, g.off, g.sell, g.when]), p.rules, p.keep]); }
  /** Монеты и товары, которые прибавил или потратил сам игрок, в повтор не попадают. А если он что-то построил или попросил другое, кусок меряем заново. */
  private sift() {
    const { a, seen: q, w } = this; if (!a || !q) return; if (q.turn !== w.turn || q.want !== this.want()) { this.a = null; this.pace = -1; this.waits = 0; return; } a.gold += w.s.gold - q.gold;
    for (const key of new Set([...Object.keys(q.items), ...Object.keys(w.s.items)])) { const d = (w.s.items[key] ?? 0) - (q.items[key] ?? 0), k = IDS.get(key); if (d && k) (w.raw(k) ? a.own : a.shelf)[k] += d; }
  }
  /** Кусок кончился: решаем, что дальше. */
  private turn() {
    const { w } = this, { p } = w;
    if (!this.done) { this.left = WARM; return; }                                          // сначала то, что ехало, доедет, а новое разгонится
    if (p.owe / TICK * this.cost / this.done < CHEAP || p.owe < PART * 3) { this.a = null; this.left = PART; return; }
    const b = this.snap(); if (this.a && this.even(this.a, b)) this.leap(this.a, b);
    this.a = this.snap(); this.left = PART;
  }
  /** Разогнался ли завод: сделано почти столько же, сколько за прошлый кусок. Пока ленты заполняются, повторять нечего. */
  private even(a: Snap, b: Snap): boolean { let v = 0; for (let k = 1; k < KEYS.length; k++) v += (b.made[k] - a.made[k]) * pieceCost(KEYS[k]); const was = this.pace; this.pace = v; if (was >= 0 && Math.abs(v - was) <= EVEN * Math.max(v, was) || ++this.waits >= PATIENT) { this.waits = 0; return true; } return false; }
  private snap(): Snap {
    const { w } = this, n = KEYS.length, wip = new Float64Array(n), shelf = new Float64Array(n), own = new Float64Array(n), chests = new Map<Box, Map<number, number>>();
    for (let k = 1; k < n; k++) { shelf[k] = w.shelf(k); if (w.raw(k)) own[k] = w.s.items[KEYS[k]] ?? 0; }
    for (const k of w.net.item) if (k) wip[k]++; for (const [k, q] of w.fleet.cargo()) wip[k] += q; for (const [key, q] of w.p.way) wip[IDS.get(key)!] += q;
    for (const u of w.units) { const m = u.node; if (m instanceof Maker) { m.job?.need.forEach(([k, q], i) => { wip[k] += m.have[i] + (m.busy ? q : 0); }); m.job?.gives.forEach(([k], i) => { wip[k] += m.out[i]; }); for (const [k, q] of m.shelf) wip[k] += q; } else if (m instanceof Steam) for (const [k, q] of m.fuel) wip[k] += q; else if (m instanceof Box) chests.set(m, new Map(m.have)); }
    return { shelf, wip, own, sold: w.sums.sold.slice(), bought: w.sums.bought.slice(), made: w.sums.made.slice(), took: w.takings, gold: w.s.gold + w.p.purse, xp: w.learnt, chests, once: new Map(w.p.goals.filter(g => g.once !== undefined).map(g => [g, g.once!])) };
  }
  /** От состояния a к состоянию b прошёл один кусок. Повторяет его столько раз, пока ничего не кончится. Из ничего ничего не берётся: сырья уходит ровно столько, сколько пошло в дело, а закупку впрок и груз на лентах не повторяем, их разницу считаем монетами. */
  private leap(a: Snap, b: Snap) {
    const { w } = this, { p, s } = w, all = KEYS.length; let n = Math.min(TIMES, Math.floor(p.owe / PART) - 1), cost = 0; const till = (room: number, pace: number) => { if (pace > 1e-9) n = Math.min(n, Math.floor(room / pace) - 1); };
    // пороги: запас набран, условие сменится. Держится около порога - так и должно быть, а если перешагнул его издалека, прежний ход уже не годится
    const calm = new Set<number>(), move = new Float64Array(all), edge = (k: number, x: number) => { const now = w.count(k), was = now - (b.shelf[k] - a.shelf[k]) + (w.raw(k) ? a.own[k] - b.own[k] : 0) * pieces(KEYS[k]), near = 30 + x * .05; if (Math.abs(now - x) < near && Math.abs(was - x) < near) calm.add(k); else if (Math.min(now, was) <= x && x <= Math.max(now, was)) n = 0; else rest.push([k, x]); }, rest: [number, number][] = [], golds: number[] = [];
    for (const g of p.goals) { if (g.off) continue; edge(IDS.get(g.item)!, g.n); if (g.when) { if (g.when[0] === 'gold') golds.push(g.when[2]); else edge(IDS.get(g.when[0])!, g.when[2]); } }
    for (const u of w.units) { if (u.when) edge(IDS.get(u.when.item)!, u.when.n); if (u.id === 'in' && u.num) for (let k = 1; k < all; k++) if (b.shelf[k] !== a.shelf[k] && (!u.set || KEYS[k] === u.set)) edge(k, u.num); }
    const own = new Float64Array(all), pays = b.gold - a.gold - (b.took - a.took); let rounds = pays;
    for (let k = 1; k < all; k++) {
      const key = KEYS[k], ds = b.shelf[k] - a.shelf[k], dw = b.wip[k] - a.wip[k], got = b.bought[k] - a.bought[k]; rounds += got * pieceCost(key);
      if (!w.raw(k)) { cost -= (dw + (calm.has(k) ? ds : 0)) * pieceCost(key); if (!calm.has(k)) { move[k] = ds; till(b.shelf[k], -ds); } continue; }
      const eat = got + (a.own[k] - b.own[k]) * pieces(key) - ds - dw; if (eat <= 0) { move[k] = -eat; continue; }
      if (w.spare(key) > 0) { own[k] = eat / pieces(key); till(w.spare(key), own[k]); } else if (buyable(key) && w.rule(key)[1]) cost += eat * pieceCost(key); else { move[k] = -eat; till(b.shelf[k], eat); }
    }
    for (const [k, x] of rest) { const q = w.count(k), v = own[k] ? -own[k] * pieces(KEYS[k]) : move[k]; if ((x - q) * v > 0) till(Math.abs(x - q), Math.abs(v)); }
    for (const [m, now] of b.chests) { const was = a.chests.get(m) ?? new Map(), sum = (q: Map<number, number>) => { let v = 0; for (const x of q.values()) v += x; return v; }; till(m.cap - m.total, sum(now) - sum(was)); for (const [k, q] of was) till(now.get(k) ?? 0, q - (now.get(k) ?? 0)); }
    for (const [g, q] of b.once) { const pace = (a.once.get(g) ?? q) - q; till(q, pace); }
    // монеты: ниже запаса завод сам не опустится. Пока их мало и они прибывают, он ещё растёт, и повторять рано
    const sales: [number, number][] = []; for (let k = 1; k < all; k++) if (b.sold[k] > a.sold[k]) sales.push([k, (b.sold[k] - a.sold[k]) / PART]);
    const cash = (n: number) => b.gold + n * (rounds - cost) + sales.reduce((q, [k, v]) => q + w.earn(k, v, n * PART), 0), low = Math.min(b.gold, p.keep); if (b.gold - p.keep < cost && b.gold > a.gold || golds.some(x => (a.gold < x) !== (b.gold < x))) return;
    while (n > 0 && (cash(n) < low || golds.some(x => (b.gold < x) !== (cash(n) < x)))) n >>= 1;
    if (n < 1) return;
    const sec = n * PART, gold = cash(n) - b.gold; for (const [k, v] of sales) w.sate(k, v, sec);
    for (let k = 1; k < all; k++) { const key = KEYS[k]; if (own[k]) { const boxes = Math.min(w.spare(key), Math.ceil(own[k] * n)); s.items[key] -= boxes; w.put(k, (boxes - own[k] * n) * pieces(key)); } else if (move[k]) w.put(k, move[k] * n); }
    for (const [m, now] of b.chests) { const was = a.chests.get(m) ?? new Map<number, number>(); for (const k of new Set([...now.keys(), ...was.keys()])) { const q = ((now.get(k) ?? 0) - (was.get(k) ?? 0)) * n; if (q) m.shift(k, q); } }
    for (const [g, q] of b.once) g.once = Math.max(1, q - ((a.once.get(g) ?? q) - q) * n);
    for (let k = 1; k < all; k++) { const q = b.made[k] - a.made[k], id = KEYS[k].slice(1); if (q && KEYS[k][0] === '%') p.made[id] = (p.made[id] ?? 0) + q * n; }
    w.gain(gold); w.lazy = true; w.study((b.xp - a.xp) * n); w.lazy = false; w.leap(sec); p.owe -= sec;
  }
}
export type { Unit };
