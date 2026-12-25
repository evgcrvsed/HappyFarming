// Как Иван думает над ходом в крестиках-ноликах. На лёгких уровнях он смотрит только на то, что уже стоит на поле, и не всё замечает. На трудном обычное поле досматривает до конца, а на большом перебирает ходы, пока есть время.
import { cells, CROSS, EMPTY, rows, ZERO, type Grid } from './xo.ts';
import type { Level } from './duel.ts';

/** Как часто на каждом уровне Иван замечает: свой ряд без одного знака, такой же чужой, место для своей вилки, чужую вилку. Вилка - это когда победных клеток сразу две и обе не закрыть. SHAKE - насколько хуже, чем на самом деле, может показаться ему клетка. */
const SEES: Record<Grid, number[][]> = { s: [[.6, .45], [1, 1], [1, 1]], l: [[.9, .75, .5, .33], [1, 1, 1, .85], [1, 1, 1]] }, SHAKE = [.9, .25, 0];
/** Чем полезна клетка ряду, где уже есть 0, 1, 2, 3 или 4 знака: свой ряд она продолжит, чужой испортит. */
const EXTEND = [1, 6, 36, 60, 900], SPOIL = [0, 5, 32, 50, 800];

const top = (list: number[], score: (i: number) => number) => list.map(i => ({ i, v: score(i) })).reduce((a, b) => b.v > a.v ? b : a).i;
/** Ставит знак, смотрит, что вышло, и убирает. */
function after<T>(a: Uint8Array, i: number, side: number, look: () => T): T { a[i] = side; const v = look(); a[i] = EMPTY; return v; }
/** Пустые клетки рядов, где стоят только знаки side и не хватает ровно left. */
const gaps = (a: Uint8Array, grid: Grid, side: number, left: number) => rows(grid).filter(r => r.every(i => !a[i] || a[i] === side) && r.filter(i => !a[i]).length === left).flat().filter(i => !a[i]);
/** Насколько клетка хороша на первый взгляд. */
const rate = (a: Uint8Array, grid: Grid, me: number, i: number) => rows(grid).filter(r => r.includes(i)).reduce((s, r) => { const own = r.filter(q => a[q] === me).length, his = r.filter(q => a[q] === 3 - me).length; return own && his ? s : s + (his ? SPOIL[his] : EXTEND[own]); }, 0);

/** Чем кончится партия на обычном поле, если me дальше не ошибается: 1 - победой, от 0 до 1 - ничьей, меньше нуля - поражением. Чем больше, тем чаще ошибётся соперник, который ходит наугад. */
function price(a: Uint8Array, me: number, turn: number, known: Map<string, number>): number {
  const key = a.join(''), last = 3 - turn, old = known.get(key); if (old !== undefined) return old;
  const won = rows('s').some(r => r.every(i => a[i] === last)), all = won ? [] : [...a.keys()].filter(i => !a[i]).map(i => after(a, i, turn, () => price(a, me, last, known)));
  const v = won ? last === me ? 1 : -1 : !all.length ? 0 : turn === me ? Math.max(...all) : Math.min(...all) * .9 + all.reduce((s, q) => s + q, 0) / all.length * .1;
  known.set(key, v); return v;
}
/** Обычное поле, трудный уровень: ход без ошибок, а примерно в одной партии из шести - тихий промах. Промахнуться Иван может, только пока никто ещё не ошибся, поэтому второго промаха в партии не бывает. */
function neat(a: Uint8Array, me: number, moves: string[], list: number[], rnd: () => number): number {
  const known = new Map<string, number>(), b = new Uint8Array(9), v = Object.fromEntries(list.map(i => [i, after(a, i, me, () => price(a, me, 3 - me, known))])), best = Math.floor(Math.max(...Object.values(v)));
  const even = moves.every((m, n) => { b[Number(m)] = n % 2 ? ZERO : CROSS; return Math.floor(price(b, me, n % 2 ? CROSS : ZERO, known)) === 0; }), bad = list.filter(i => v[i] < 0);
  if (even && bad.length && rnd() < (me === CROSS ? .43 : .11)) return bad[Math.floor(rnd() * bad.length)];                 // крестикам проиграть труднее: случай для промаха бывает не в каждой партии
  return top(list.filter(i => Math.floor(v[i]) === best), i => rnd() ** (1 / (v[i] - best + .05) ** 2));                     // наугад, но чаще туда, где сопернику легче ошибиться
}

/** Большое поле: клетки всех рядов по пять подряд и номера рядов, которые идут через каждую клетку. */
const LINES = rows('l').length, CELLS = Uint8Array.from(rows('l').flat()), THROUGH = Array.from({ length: 100 }, (_, i) => Uint8Array.from(rows('l').flatMap((r, n) => r.includes(i) ? [n] : [])));
/** Счёт ряда - одно число: крестики плюс восемь раз нолики. Таблица отвечает, чего стоит каждый счёт. Ряд, где есть и те и другие, не стоит ничего. */
const table = (f: (x: number, o: number) => number) => Int32Array.from({ length: 64 }, (_, n) => n & 7 && n >> 3 ? 0 : f(n & 7, n >> 3));
/** Цена ряда с 1, 2 и 3 знаками у того, чей ход, и у того, кто ждёт. Подобрана по партиям Ивана с самим собой. */
const TURN = [0, 4, 13, 30], WAIT = [0, 2, 7, 16], CROSS_TURN = table((x, o) => TURN[x] - WAIT[o]), ZERO_TURN = table((x, o) => WAIT[x] - TURN[o]);
/** В каком порядке смотреть ходы. Клетки троек всегда впереди: оттуда выходят четвёрки и вилки. */
const HOT = 1000, order = (own: number, his: number) => (his ? SPOIL[his] : EXTEND[own]) + (own + his === 3 ? HOT : 0), ORDER = [table(order), table((x, o) => order(o, x))];
/** Случайные числа, из которых складывается отпечаток положения: по нему Иван узнаёт то, что уже видел. */
const SALT = Int32Array.from({ length: 500 }, () => Math.random() * 2 ** 32), ROOM = 1 << 18, MATE = 30000;

class Search {
  best = -1; out = false; nodes = 0; till: number; key = 0; lock = 0; lists: Uint8Array[] = []; worth = new Int32Array(100); pair = new Uint8Array(100); taste: Int32Array;
  a = new Uint8Array(100); n = new Uint8Array(LINES); count = new Int32Array(64); ifCross = 0; ifZero = 0;                    // счёт каждого ряда, сколько рядов с каждым счётом и оценка для крестиков: если ходят они и если ходят нолики
  // память о положениях: одно и то же часто получается разными путями. calm - где четвёрками не победить
  locks = new Int32Array(ROOM); moves = new Uint8Array(ROOM); notes = new Int32Array(ROOM); depths = new Int8Array(ROOM); kinds = new Uint8Array(ROOM); calm = new Int32Array(ROOM);
  constructor(a: Uint8Array, till: number, rnd: () => number) { this.till = till; this.taste = Int32Array.from({ length: 100 }, () => rnd() * 8); this.count[0] = LINES; a.forEach((v, i) => { if (v) this.put(i, v); }); }
  late() { if (!(++this.nodes & 255) && performance.now() > this.till) this.out = true; return this.out; }
  /** Ставит знак, а с d = -1 убирает. Пересчитывает только ряды через эту клетку. */
  put(i: number, me: number, d = 1) {
    const { n, count } = this, through = THROUGH[i], step = me === CROSS ? d : 8 * d; let x = 0, o = 0;
    for (let t = 0; t < through.length; t++) { const r = through[t], was = n[r], now = n[r] = was + step; count[was]--; count[now]++; x += CROSS_TURN[now] - CROSS_TURN[was]; o += ZERO_TURN[now] - ZERO_TURN[was]; }
    this.a[i] = d > 0 ? me : EMPTY; this.ifCross += x; this.ifZero += o; this.key ^= SALT[me * 100 + i]; this.lock ^= SALT[me * 100 + i + 200];
  }
  /** Пустая клетка ряда, кроме skip. */
  gap(r: number, skip = -1): number { for (let q = r * 5; ; q++) if (!this.a[CELLS[q]] && CELLS[q] !== skip) return CELLS[q]; }
  /** Есть ли место для вилки: пустая клетка, общая для двух троек. */
  fork(three: number): boolean {
    const { n, pair } = this; if (this.count[three] < 2) return false; pair.fill(0);
    for (let r = 0; r < LINES; r++) if (n[r] === three) { const x = this.gap(r), y = this.gap(r, x); if (pair[x] && pair[x] !== y + 1 || pair[y] && pair[y] !== x + 1) return true; pair[x] = y + 1; pair[y] = x + 1; }
    return false;
  }
  /** Начнёт ли что-нибудь четвёрка в клетке i: для этого через клетку должен идти ещё один свой ряд. */
  fresh(i: number, mine: number): boolean { const { n } = this, through = THROUGH[i]; let k = 0; for (let t = 0; t < through.length; t++) k += n[through[t]] === 2 * mine ? 2 : n[through[t]] === 3 * mine ? 1 : 0; return k > 1; }
  /** Через сколько ходов me победит одними четвёрками, 0 - никак. Ответ на каждую только один, поэтому видно далеко. */
  rush(me: number): number {
    const { n, count } = this, mine = me === CROSS ? 1 : 8, at = this.key & ROOM - 1;
    if (this.late() || !count[3 * mine] || this.calm[at] === this.lock) return 0;
    if (this.fork(3 * mine)) return 2;
    for (let r = 0; r < LINES; r++) if (n[r] === 3 * mine) for (let k = 0, x = this.gap(r), y = this.gap(r, x); k < 2; k++) {
      const m = k ? y : x, e = k ? x : y; if (!this.fresh(m, mine)) continue;
      this.put(m, me); this.put(e, 3 - me); const rest = count[4 * mine] ? 0 : count[36 - 4 * mine] ? -1 : this.rush(me) || -1; this.put(e, 3 - me, -1); this.put(m, me, -1);
      if (this.out) return 0;
      if (rest >= 0) return rest + 2;
    }
    this.calm[at] = this.lock; return 0;
  }
  /** Лучшее, чего me добьётся за depth ходов вперёд при лучших ответах соперника. */
  deep(me: number, depth: number, alpha: number, beta: number, ply: number): number {
    if (this.late()) return 0;
    const { a, n, count, worth } = this, mine = me === CROSS ? 1 : 8, his = 9 - mine, foe = 3 - me;
    if (count[4 * mine]) return MATE - ply;
    if (count[4 * his]) { const m = this.gap(n.indexOf(4 * his)); this.put(m, me); const v = count[4 * his] ? ply + 1 - MATE : -this.deep(foe, depth, -beta, -alpha, ply + 1); this.put(m, me, -1); return v; }      // ответ один, поэтому глубину на него не тратим
    const fast = ply ? this.rush(me) : 0; if (fast) return MATE - ply - fast;
    const risk = this.fork(3 * his), now = me === CROSS ? this.ifCross : -this.ifZero, at = this.key & ROOM - 1, known = this.locks[at] === this.lock;
    if (ply && known && this.depths[at] >= depth) { const v = this.notes[at], k = this.kinds[at]; if (k === 0 || k === 1 && v >= beta || k === 2 && v <= alpha) return v; }
    if (ply && !risk && depth < 5 && (depth < 1 || now - 20 * depth >= beta || now + 20 * depth <= alpha && !count[3 * mine])) return now;     // такой перевес за пару ходов не изменится
    const list = this.lists[ply] ??= new Uint8Array(100), first = ORDER[me - 1], wide = risk ? 100 : ply ? 12 : 20; let len = 0;
    worth.set(this.taste);
    for (let r = 0, q = 0; r < LINES; r++, q += 5) { const w = first[n[r]]; if (w) for (let k = 0; k < 5; k++) worth[CELLS[q + k]] += w; }
    for (let i = 0; i < 100; i++) if (!a[i] && (!risk || worth[i] >= HOT)) {                     // от вилки спасают только клетки троек, чужих и своих
      const w = known && i === this.moves[at] ? worth[i] = 1e9 : worth[i];
      if (len < wide) len++; else if (worth[list[len - 1]] >= w) continue;
      let j = len - 1; for (; j > 0 && worth[list[j - 1]] < w; j--) list[j] = list[j - 1];
      list[j] = i;
    }
    let best = len ? -MATE : 0, move = list[0]; const start = alpha;
    for (let k = 0; k < len; k++) {
      const m = list[k]; this.put(m, me); const less = k > 2 && depth > 2 && !risk && !count[4 * mine] ? 1 : 0;                // ходы из конца списка сначала смотрим мельче
      let v = -this.deep(foe, depth - 1 - less, k ? -alpha - 1 : -beta, -alpha, ply + 1);
      if (k && v > alpha && (less || v < beta)) v = -this.deep(foe, depth - 1, -beta, -alpha, ply + 1);
      this.put(m, me, -1); if (this.out) return 0;
      if (v > best) { best = v; move = m; if (!ply) this.best = m; if (v > alpha) alpha = v; if (v >= beta) break; }
    }
    this.locks[at] = this.lock; this.moves[at] = move; this.depths[at] = depth; this.notes[at] = best; this.kinds[at] = best >= beta ? 1 : best > start ? 0 : 2;
    return best;
  }
}

/** Ход Ивана: номер клетки словом. level: 1 - поддаётся и многого не видит, 2 - смотрит на один ход, 3 - старается и на большом поле думает ms миллисекунд. Пусто - ходить уже некуда. */
export function thinkXo(moves: string, grid: Grid, level: Level, ms = 900, rnd = Math.random): string {
  const t = performance.now(), a = cells(moves, grid), me = a.filter(Boolean).length % 2 ? ZERO : CROSS, foe = 3 - me; let list = [...a.keys()].filter(i => !a[i]), sure = false;
  if (!list.length) return '';
  if (grid === 'l' && !moves) return String(44 + Math.floor(rnd() * 2) + Math.floor(rnd() * 2) * 10);
  const forks = (side: number) => gaps(a, grid, side, 2).filter(i => after(a, i, side, () => new Set(gaps(a, grid, side, 1)).size > 1));
  const spots = [() => gaps(a, grid, me, 1), () => gaps(a, grid, foe, 1), () => forks(me), () => forks(foe).length ? gaps(a, grid, foe, 2).filter(i => after(a, i, me, () => !forks(foe).length)) : []];
  for (const [n, chance] of SEES[grid][level - 1].entries()) {
    const found = spots[n](), rest = list.filter(i => !found.includes(i)); if (!found.length) continue;
    if (rnd() < chance) { list = found; sure = true; break; }
    if (rest.length) list = rest;                                                               // не заметил: сходит мимо
  }
  if (level < 3 || sure) return String(top(list, i => rate(a, grid, me, i) * (1 - SHAKE[level - 1] * rnd())));
  if (grid === 's') return String(neat(a, me, moves ? moves.split(' ') : [], list, rnd));
  const s = new Search(a, t + ms, rnd);
  for (let depth = 1; depth <= list.length; depth++) if (Math.abs(s.deep(me, depth, -MATE, MATE, 0)) > MATE - 200 || s.out || performance.now() - t > ms * .6) break;     // исход ясен или на ход глубже уже не успеть
  return String(s.best < 0 ? list[0] : s.best);
}
