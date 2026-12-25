// Как Иван играет в шашки: перебирает ходы вперёд и оценивает, что получится. Доска здесь сжата в четыре числа по 32 бита, по биту на тёмную клетку: так он успевает посмотреть миллионы положений.
import { BLACK, spot } from './chess.ts';
import { setup, stepWord, type Checkers, type Step } from './checkers.ts';
import type { Level } from './duel.ts';

// Клетки считаем сверху слева: b8 - 0, h2 и g1 - последние. Соседи по четырём сторонам: вверх влево, вверх вправо, вниз влево, вниз вправо. -1 - край доски.
const NEAR = new Int8Array(128), CELL = new Int8Array(128).fill(-1);
for (let y = 0, n = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) CELL[y * 16 + x] = n++;
for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([dx, dy], d) => { const u = x + dx, v = y + dy; NEAR[CELL[y * 16 + x] * 4 + d] = u < 0 || v < 0 || u > 7 || v > 7 ? -1 : CELL[v * 16 + u]; });
/** Последний ряд для белых и для чёрных. */
const TOP = 0xf, LOW = 0xf0000000 | 0;
/** Большая дорога: от a1 до h8. Одинокую дамку на ней не поймать. */
const ROAD = ['a1', 'b2', 'c3', 'd4', 'e5', 'f6', 'g7', 'h8'].reduce((m, s) => m | 1 << CELL[spot(s)], 0);

const WIN = 30000, INF = 32000, DEEP = 60;
/** Сколько стоит простая шашка на каждой клетке для белых: в начале партии и в конце, потом дамка. Чёрным доска повёрнута. Числа подобраны по партиям, которые Иван сыграл сам с собой. */
const EARLY = [0, 0, 0, 0, 107, 133, 112, 167, 70, 56, 74, 99, 97, 87, 60, 84, 86, 95, 93, 100, 92, 91, 100, 95, 92, 101, 100, 97, 93, 101, 108, 109];
const LATE = [0, 0, 0, 0, 80, 82, 86, 84, 85, 88, 89, 67, 49, 69, 75, 66, 56, 62, 62, 51, 52, 58, 57, 50, 51, 56, 56, 52, 53, 64, 65, 64];
const CROWN = [151, 150, 148, 154, 155, 153, 151, 154, 153, 153, 154, 152, 153, 153, 153, 153, 153, 155, 153, 153, 153, 154, 154, 151, 155, 153, 154, 154, 155, 156, 156, 158];

const count = (v: number) => { v -= v >>> 1 & 0x55555555; v = (v & 0x33333333) + (v >>> 2 & 0x33333333); return Math.imul(v + (v >>> 4) & 0x0f0f0f0f, 0x01010101) >>> 24; };

/** Ходы каждого уровня поиска лежат в одном длинном массиве: по четыре числа на ход, доска после него. */
const ST = new Int32Array(DEEP * 4 * 4 * 160);
let top = 0, sideNow = 0, occ = 0, foe = 0, mm = 0, mk = 0, om = 0, ok = 0, start = 0;
function put(to: number, king: boolean, prey: number) { ST[top] = king ? mm : mm | 1 << to; ST[top + 1] = king ? mk | 1 << to : mk; ST[top + 2] = om & ~prey; ST[top + 3] = ok & ~prey; top += 4; }
/** Все бои с клетки at. Так же, как в checkers.ts, только на битах. */
function hunt(at: number, king: boolean, prey: number, dir: number, near: boolean): boolean {
  let more = false;
  for (let d = 0; d < 4; d++) {
    let j = NEAR[at * 4 + d]; if (king) while (j >= 0 && !(occ >>> j & 1)) j = NEAR[j * 4 + d];
    if (j < 0 || !(foe >>> j & 1) || prey >>> j & 1) continue;
    const first = NEAR[j * 4 + d]; if (first < 0 || occ >>> first & 1) continue;
    more = true; if (d === dir && !near) continue;
    const eaten = prey | 1 << j; let on = false, ends = 0, crowned = 0;
    for (let k = first; k >= 0 && !(occ >>> k & 1); k = NEAR[k * 4 + d]) {
      const now = king || (1 << k & (sideNow ? LOW : TOP)) !== 0;
      if (hunt(k, now, eaten, d, k === first)) on = true; else { ends |= 1 << k; if (now) crowned |= 1 << k; }
      if (!king) break;
    }
    if (!on) while (ends) { const k = 31 - Math.clz32(ends), b = 1 << k; ends &= ~b; put(k, (crowned & b) !== 0, eaten); }
  }
  return more;
}
/** Записывает ходы в ST с места top. Отвечает, бой ли это. */
function gen(a: number, b: number, c: number, d: number, side: number): boolean {
  start = top; sideNow = side; om = c; ok = d; foe = c | d; const all = a | b | foe;
  for (let m = a | b; m;) { const i = 31 - Math.clz32(m), bit = 1 << i; m &= ~bit; mm = a & ~bit; mk = b & ~bit; occ = all & ~bit; hunt(i, (b & bit) !== 0, 0, -1, true); }
  if (top > start) return true;
  for (let m = b; m;) { const i = 31 - Math.clz32(m), bit = 1 << i; m &= ~bit; mm = a; mk = b & ~bit; for (let q = 0; q < 4; q++) for (let j = NEAR[i * 4 + q]; j >= 0 && !(all >>> j & 1); j = NEAR[j * 4 + q]) put(j, true, 0); }
  const edge = side ? LOW : TOP, from = side ? 2 : 0;
  for (let m = a; m;) { const i = side ? 31 - Math.clz32(m) : 31 - Math.clz32(m & -m), bit = 1 << i; m &= ~bit; mm = a & ~bit; mk = b; for (let q = from; q < from + 2; q++) { const j = NEAR[i * 4 + q]; if (j >= 0 && !(all >>> j & 1)) put(j, (1 << j & edge) !== 0, 0); } }
  return false;
}

/** Оценка для того, чей ход, в сотых долях шашки. */
function rate(a: number, b: number, c: number, d: number, side: number): number {
  const w = side ? c : a, wk = side ? d : b, l = side ? a : c, lk = side ? b : d, wn = count(w), ln = count(l), wq = count(wk), lq = count(lk), all = wn + ln + wq + lq, late = 24 - all;
  let e = 0, x = 0;
  for (let m = w; m;) { const i = 31 - Math.clz32(m); m &= ~(1 << i); e += EARLY[i]; x += LATE[i]; }
  for (let m = l; m;) { const i = 31 - Math.clz32(m); m &= ~(1 << i); e -= EARLY[31 - i]; x -= LATE[31 - i]; }
  let v = (e * (24 - late) + x * late) / 24;
  for (let m = wk; m;) { const i = 31 - Math.clz32(m); m &= ~(1 << i); v += CROWN[i]; }
  for (let m = lk; m;) { const i = 31 - Math.clz32(m); m &= ~(1 << i); v -= CROWN[31 - i]; }
  const more = wn + 3 * wq - ln - 3 * lq; v += more * late * -2.167;                       // поправка к цене шашек, когда их мало
  v += ((wq ? 1 : 0) - (lq ? 1 : 0)) * 47;                                     // первая дамка дороже второй
  if (!l && !w || !w && lq && !wn || !l && wq && !ln) {                                // остались почти одни дамки: одинокая на большой дороге не проигрывает
    if (wq + wn > lq && lq === 1 && !ln && (lk & ROAD || wq + wn < 3)) v *= .12; else if (lq + ln > wq && wq === 1 && !wn && (wk & ROAD || lq + ln < 3)) v *= .12;
  }
  return (side ? -v : v) + 4 | 0;
}

// Память о положениях, которые уже считали: проверочное число, оценка, глубина и вид, лучший ход
const SIZE = 1 << 19, LOCK = new Int32Array(SIZE), DATA = new Int32Array(SIZE), BEST = new Int32Array(SIZE);
const HIST = new Int32Array(1024);
let nodes = 0, limit = 0, stopped = false, seen: number[] = [], line = new Float64Array(DEEP + 8);
const hash = (a: number, b: number, c: number, d: number, side: number) => { let h = Math.imul(a ^ b * 7, 0x9e3779b1) ^ Math.imul(c ^ d * 13, 0x85ebca77) ^ (side ? 0x5bd1e995 : 0); h = Math.imul(h ^ h >>> 15, 0xc2b2ae3d); h ^= Math.imul(b ^ c >>> 7, 0x27d4eb2f) ^ Math.imul(d ^ a >>> 9, 0x165667b1); return h ^ h >>> 13; };
const lock = (a: number, b: number, c: number, d: number, side: number) => Math.imul(a ^ a >>> 15, 0x2545f491) ^ Math.imul(b ^ b >>> 15, 0x6c8e9cf5) ^ Math.imul(c ^ c >>> 15, 0x1b873593) ^ Math.imul(d ^ d >>> 15, 0x5f356495) ^ side;
/** Ход одним числом: откуда и куда. */
const route = (was: number, now: number) => { const gone = was & ~now, came = now & ~was; return (gone ? 31 - Math.clz32(gone) : 31) << 5 | (came ? 31 - Math.clz32(came) : 31); };

function search(a: number, b: number, c: number, d: number, side: number, depth: number, alpha: number, beta: number, ply: number, still: number): number {
  if ((++nodes & 1023) === 0 && performance.now() > limit) { stopped = true; return 0; }
  const h = hash(a, b, c, d, side), k = lock(a, b, c, d, side);
  if (still > 3) { const id = h * 4096 + (k & 4095); for (let i = ply - 2, n = still - 1; i >= 0 && n > 0; i -= 2, n -= 2) if (line[i] === id) return 0; if (still >= 2 && seen.includes(id)) return 0; }
  if (still >= 30) return 0;
  line[ply] = h * 4096 + (k & 4095);
  const old = top, hit = gen(a, b, c, d, side), first = start, n = (top - first) / 4;
  if (!n) { top = old; return ply - WIN; }
  if (depth <= 0 && !hit || ply >= DEEP - 2) { top = old; return rate(a, b, c, d, side); }
  const slot = h & SIZE - 1; let best = -1;
  if (LOCK[slot] === k) { const q = DATA[slot], was = q >> 16, deep = q >> 8 & 127, kind = q & 3; best = BEST[slot]; if (deep >= depth && ply > 0) { const v = was > WIN - 200 ? was - ply : was < 200 - WIN ? was + ply : was; if (kind === 1 || kind === 2 && v >= beta || kind === 3 && v <= alpha) { top = old; return v; } } }
  if (n === 1) depth++;                                                    // ход единственный: выбора нет, смотрим дальше
  const me = a | b, order = first / 4;
  let top1 = -INF, move = -1, low = alpha;
  for (let i = 0; i < n; i++) {
    // берём лучший из оставшихся: сначала ход из памяти, потом те, что уже помогали
    let pick = i, score = -1;
    if (n > 1) { for (let j = i; j < n; j++) { const q = (order + j) * 4, r = route(me, ST[q] | ST[q + 1]), v = r === best ? 1e9 : HIST[r] + (ST[q + 1] !== b && ST[q + 1] & ~me ? 5000 : 0); if (v > score) { score = v; pick = j; } } }
    const p = (order + i) * 4, o = (order + pick) * 4; if (pick !== i) for (let j = 0; j < 4; j++) { const x = ST[p + j]; ST[p + j] = ST[o + j]; ST[o + j] = x; }
    const na = ST[p], nb = ST[p + 1], nc = ST[p + 2], nd = ST[p + 3], calm = !hit && nb !== b && na === a ? still + 1 : 0;
    let v: number;
    if (i > 2 && depth > 2 && !hit) { v = -search(nc, nd, na, nb, side ^ 1, depth - 2 - (i > 5 ? 1 : 0), -low - 1, -low, ply + 1, calm); if (!stopped && v > low) v = -search(nc, nd, na, nb, side ^ 1, depth - 1, -beta, -low, ply + 1, calm); }
    else if (i) { v = -search(nc, nd, na, nb, side ^ 1, depth - 1, -low - 1, -low, ply + 1, calm); if (!stopped && v > low && v < beta) v = -search(nc, nd, na, nb, side ^ 1, depth - 1, -beta, -low, ply + 1, calm); }
    else v = -search(nc, nd, na, nb, side ^ 1, depth - 1, -beta, -low, ply + 1, calm);
    if (stopped) { top = old; return 0; }
    if (v > top1) { top1 = v; move = route(me, na | nb); if (v > low) { low = v; if (v >= beta) { if (!hit) { HIST[move] += depth * depth; if (HIST[move] > 4000) for (let j = 0; j < 1024; j++) HIST[j] >>= 1; } break; } } }
  }
  top = old;
  const keep = top1 > WIN - 200 ? top1 + ply : top1 < 200 - WIN ? top1 - ply : top1;
  LOCK[slot] = k; DATA[slot] = keep << 16 | (depth < 0 ? 0 : Math.min(127, depth)) << 8 | (top1 >= beta ? 2 : top1 > alpha ? 1 : 3); BEST[slot] = move;
  return top1;
}

const bits = (c: Checkers): [number, number, number, number] => { const o: [number, number, number, number] = [0, 0, 0, 0]; for (let i = 0; i < 128; i++) { const p = i & 0x88 ? 0 : c.board[i]; if (p) o[(p & BLACK ? 2 : 0) + (p & 7) - 1] |= 1 << CELL[i]; } return o; };
/** Положение глазами того, чей ход. */
const view = (c: Checkers): [number, number, number, number] => { const [w, x, b, y] = bits(c); return c.turn ? [b, y, w, x] : [w, x, b, y]; };

/** Все ходы с оценками, от лучшего к худшему. Точна оценка только у лучшего, остальные не лучше его. exact - посчитать точно каждый. */
export function weigh(c: Checkers, past: Checkers[], depth: number, ms: number, exact = false): { m: Step; v: number }[] {
  const side = c.turn ? 1 : 0, list = c.legal().map(m => { const q = c.after(m); return { m, v: 0, p: view(q), still: q.quiet }; });
  seen = past.map(q => { const p = view(q), s = q.turn ? 1 : 0; return hash(...p, s) * 4096 + (lock(...p, s) & 4095); });
  HIST.fill(0); top = 0; stopped = false; nodes = 0; limit = performance.now() + ms; line.fill(-1);
  if (list.length < 2) return list;
  for (let d = 1; d <= Math.min(depth, DEEP - 6); d++) {
    let alpha = -INF; const now: number[] = [];
    for (const q of list) {
      let v = alpha > -INF && !exact ? -search(...q.p, side ^ 1, d - 1, -alpha - 1, -alpha, 1, q.still) : -search(...q.p, side ^ 1, d - 1, -INF, INF, 1, q.still);
      if (!stopped && alpha > -INF && !exact && v > alpha) v = -search(...q.p, side ^ 1, d - 1, -INF, -alpha, 1, q.still);
      if (stopped) break;
      now.push(v); if (v > alpha) alpha = v;
    }
    if (stopped) { if (now.length > 1) { const best = now.indexOf(Math.max(...now)); if (best > 0) { const [q] = list.splice(best, 1); q.v = now[best]; list.unshift(q); } } break; }
    list.forEach((q, i) => { q.v = now[i]; }); const was = new Map(list.map((q, i) => [q, i])); list.sort((x, y) => y.v - x.v || was.get(x)! - was.get(y)!);
    if (Math.abs(list[0].v) > WIN - 200 && d > WIN - Math.abs(list[0].v)) break;       // победа или поражение уже видны до конца
  }
  return list;
}
/** Насколько каждый уровень невнимателен. blind - как часто ходит, глядя только на один ход, и loss - сколько при этом может отдать, depth - на сколько ходов смотрит обычно, shake - насколько путает хорошие ходы с чуть худшими. */
const CARE = { 1: { blind: .45, loss: 230, depth: 2, shake: 60 }, 2: { blind: .15, loss: 120, depth: 4, shake: 20 } };
/** Ход Ивана словом. level: 1 - зевает через раз, 2 - смотрит недалеко, 3 - думает ms миллисекунд. Пусто - ходить уже некуда. */
export function thinkCheckers(moves: string, level: Level, ms = 900, rnd = Math.random): string {
  const past: Checkers[] = []; let c = setup(''), n = 0;
  for (const w of moves ? moves.split(' ') : []) { const m = c.legal().find(q => stepWord(q) === w); if (!m) break; past.push(c); c = c.after(m); n++; if (!c.quiet) past.length = 0; }
  const any = (list: { m: Step; v: number }[]) => stepWord(list[Math.floor(rnd() * list.length)].m), all = c.legal(); if (all.length < 2) return all.length ? stepWord(all[0]) : '';
  if (level === 3) {
    if (n > 3) return stepWord(weigh(c, past, DEEP, ms)[0].m);
    const list = weigh(c, past, 9, ms, true); return any(list.filter(q => q.v >= list[0].v - 6));      // первые ходы каждый раз немного другие
  }
  const { blind, loss, depth, shake } = CARE[level === 1 ? 1 : 2], near = rnd() < blind, list = weigh(c, past, near ? 1 : depth, 3000, true), best = list[0].v;
  if (near) return any(list.filter(q => q.v >= best - loss));
  return stepWord(list.map(q => ({ m: q.m, v: q.v + (rnd() - .5) * 2 * shake })).sort((x, y) => y.v - x.v)[0].m);
}
