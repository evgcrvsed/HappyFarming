// Как Иван думает над ходом в крестиках-ноликах. На лёгких уровнях он смотрит только на то, что уже стоит на поле, и не всё замечает. На трудном обычное поле досматривает до конца, а на большом ищет угрозы, свои и чужие, и перебирает лучшие клетки, пока есть время.
import { cells, CROSS, EMPTY, rows, ZERO, type Grid } from './xo.ts';
import type { Level } from './duel.ts';

/** Как часто на каждом уровне Иван замечает: свой ряд без одного знака, такой же чужой, место для своей вилки и для чужой. Вилка - это сразу две победные клетки: обе не закрыть. На среднем он пропускает чужую пару раз из семи: иначе ноликами его не обыграть. SHAKE - насколько он рассеян, когда выбирает клетку: 0 - берёт лучшую, 1 - любую. */
const SEES: Record<Grid, number[][]> = { s: [[.6, .45], [1, .86], [1, 1]], l: [[.9, .75, .35, .33], [1, 1, 1, .85], [1, 1, 1]] }, SHAKE = { s: [.7, .25, 0], l: [.75, .25, 0] };
/** Чем полезна клетка ряду, где уже есть 0, 1, 2, 3 или 4 знака: свой ряд она продолжит, чужой испортит. */
const EXTEND = [1, 6, 36, 60, 900], SPOIL = [0, 5, 32, 50, 800];

/** Тот из списка, у кого оценка больше. */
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
  const v = won ? last === me ? 1 : -1 : !all.length ? 0 : turn === me ? Math.max(...all) : Math.min(...all) * .9 + all.reduce((s, q) => s + q, 0) / all.length * .1; known.set(key, v); return v;
}
/** Обычное поле, трудный уровень: ход без ошибок, а примерно в одной партии из десяти - тихий промах: вот тогда у него и можно выиграть. Промахнуться Иван может, только пока никто ещё не ошибся, поэтому второго промаха в партии не бывает. */
function neat(a: Uint8Array, me: number, moves: string[], list: number[], rnd: () => number): number {
  const known = new Map<string, number>(), b = new Uint8Array(9), v = Object.fromEntries(list.map(i => [i, after(a, i, me, () => price(a, me, 3 - me, known))])), best = Math.floor(Math.max(...Object.values(v)));
  const even = moves.every((m, n) => { b[Number(m)] = n % 2 ? ZERO : CROSS; return Math.floor(price(b, me, n % 2 ? CROSS : ZERO, known)) === 0; }), bad = list.filter(i => v[i] < 0);
  if (even && bad.length && rnd() < (me === CROSS ? .18 : .05)) return bad[Math.floor(rnd() * bad.length)];                 // крестикам проиграть труднее: случай для промаха бывает не в каждой партии
  return top(list.filter(i => Math.floor(v[i]) === best), i => rnd() ** (1 / (v[i] - best + .05) ** 2));                     // наугад, но чаще туда, где сопернику легче ошибиться
}

/** Большое поле лежит в массиве с запасом по краям: на четыре клетки в любую сторону можно смотреть, не боясь выйти. STEPS - шаг вправо, вниз и по двум косым. */
const STEPS = [1, 14, 15, 13], SPOTS = Array.from({ length: 100 }, (_, i) => 60 + 14 * Math.floor(i / 10) + i % 10);
/** Узор - что выйдет по одному направлению, если поставить сюда свой знак: 11 - пять в ряд, 10 - четвёрка, которую уже не закрыть, 9 - просто четвёрка, 8 и 7 - открытая тройка, 6 - закрытая, 5 и 4 - открытая двойка, 3 - закрытая, 2 и 1 - начало ряда, 0 - ряда тут не будет. PRICE - цена узора, FORK - надбавка, когда в клетке сходятся два: из таких растут вилки. */
const PRICE = [0, -3, 8, 3, 5, 9, 18, 57, 93, 100, 615, 0], FORK = [0, 0, 0, 0, 3.3, 7.6, 2.3, 14, 18, 24, 0, 0];
/** SHAPE - узоры обоих игроков по восьми соседям на одной прямой, на соседа два бита. GIFT - что даёт клетка с четырьмя такими узорами: цена * 8 + сила. Сила: 5 - пять в ряд, 4 - верная победа следующим ходом, 3 - четвёрка с открытой тройкой, 2 - четвёрка, 1 - открытая тройка. */
const SHAPE = new Uint8Array(1 << 16), GIFT = new Int32Array(1 << 16);
function learn() {
  const own = new Uint8Array(1 << 16), n = new Uint8Array(12);
  for (let q = 65535; q >= 0; q--) {                                                           // с конца: тогда узоры, где своих знаков на один больше, уже известны
    let l = 3, r = 4; while (l >= 0 && (q >> 2 * l & 3) === 1) l--; while (r < 8 && (q >> 2 * r & 3) === 1) r++; n.fill(0);
    for (let k = 0; k < 16; k += 2) if (!(q >> k & 3)) n[own[q | 1 << k]]++;
    own[q] = r - l > 4 ? 11 : n[11] > 1 ? 10 : n[11] ? 9 : n[10] > 1 ? 8 : n[10] ? 7 : n[9] ? 6 : n[8] ? 5 : n[7] ? 4 : n[6] ? 3 : n[5] + n[4] ? 2 : n[3] ? 1 : 0;
  }
  for (let q = 0; q < 1 << 16; q++) {
    let v = 0, sum = 0, own2 = 0, five = 0, four = 0, three = 0; SHAPE[q] = own[q] | own[(q & 0x5555) << 1 | q >> 1 & 0x5555] << 4;
    for (let k = 0; k < 16; k += 4) { const s = q >> k & 15; v += PRICE[s]; sum += FORK[s]; own2 += FORK[s] ** 2; if (s > 10) five++; else if (s > 8) four += s - 8; else if (s > 6) three++; }
    GIFT[q] = Math.round(v + (sum * sum - own2) / 2) * 8 + (five ? 5 : four > 1 ? 4 : four ? three ? 3 : 2 : three ? 1 : 0);
  }
}

/** Игроки тут 0 - крестики и 1 - нолики. near - соседи каждой клетки, shape - её узоры, gift - что она даёт каждому, many - сколько у кого клеток какой силы, sum - сколько стоят все клетки вместе. Ход меняет это только у соседей, поэтому перебор быстрый. */
class Field {
  cell = new Uint8Array(256).fill(3); near = new Uint16Array(1024); shape = new Uint16Array(512); gift = new Int32Array(512); many = new Int32Array(16); sum = new Int32Array(2); free = 0; a = 0; b = 0;
  constructor(from: Uint8Array) {
    const { cell, near, shape, gift, many, sum } = this; if (!SHAPE[0]) learn(); SPOTS.forEach((c, i) => { cell[c] = from[i]; });      // вокруг остались тройки: край мешает обоим
    for (const c of SPOTS) if (!cell[c]) {
      for (let d = 0; d < 4; d++) { let q = 0; for (let k = 0; k < 8; k++) q |= cell[c + (k < 4 ? k - 4 : k - 3) * STEPS[d]] << 2 * k; near[c << 2 | d] = q; for (const p of [0, 1]) shape[p << 8 | c] |= (SHAPE[q] >> 4 * p & 15) << 4 * d; }
      this.free++; for (const p of [0, 1]) { const g = gift[p << 8 | c] = GIFT[shape[p << 8 | c]]; sum[p] += g >> 3; many[p << 3 | g & 7]++; }
    }
  }
  /** Ставит знак игрока, а если он тут уже стоит, то снимает. */
  put(c: number, who: number) {
    const { cell, near, shape, gift, many, sum } = this, one = cell[c] ? 1 : -1;
    for (let p = 0; p < 2; p++) { const g = gift[p << 8 | c]; sum[p] += one * (g >> 3); many[p << 3 | g & 7] += one; }
    cell[c] = one > 0 ? EMPTY : who + 1; this.free += one; this.a ^= KEYS[who << 8 | c]; this.b ^= KEYS[512 | who << 8 | c];
    for (let d = 0; d < 8; d++) {
      const step = d & 1 ? STEPS[d >> 1] : -STEPS[d >> 1]; let seen = 0;
      for (let k = 0, n = c + step, bit = who + 1 << (d & 1 ? 6 : 8); k < 4; k++, n += step, bit = d & 1 ? bit >> 2 : bit << 2) {
        if (cell[n]) { seen |= cell[n]; if (seen === 3) break; continue; }                     // за двумя разными знаками и за краем поля ход уже ничего не меняет
        const q = n << 2 | d >> 1, e = SHAPE[near[q]] ^ SHAPE[near[q] ^= bit];
        if (e) for (let p = 0; p < 2; p++) { const f = e >> 4 * p & 15, at = p << 8 | n; if (f) { const old = gift[at], g = gift[at] = GIFT[shape[at] ^= f << 4 * (d >> 1)]; sum[p] += (g >> 3) - (old >> 3); many[p << 3 | old & 7]--; many[p << 3 | g & 7]++; } }
      }
    }
  }
  five(who: number): number { for (const c of SPOTS) if (!this.cell[c] && (this.gift[who << 8 | c] & 7) === 5) return c; return 0; }      // клетка, где у игрока выйдет пять в ряд
}

/** Выигрыш дороже любой оценки. К нему прибавляется число пустых клеток: чем раньше победа, тем она лучше. */
const WIN = 1e6, ROOM = 1 << 18, KEYS = Int32Array.from({ length: 1024 }, (_, i) => Math.imul(Math.sin(i + 1) * 1e9, 0x9e3779b1));
class Search extends Field {
  nodes = 0; out = false; best = 0; till = 0; root = 0; bold = [1, 1]; private luck = new Int32Array(512); private lists = Array.from({ length: 101 }, () => new Int32Array(100));
  private keys = new Int32Array(ROOM); private notes = new Int32Array(ROOM); private moves = new Uint8Array(ROOM); private depths = new Int8Array(ROOM); private kinds = new Uint8Array(ROOM);      // память о позициях: одна и та же часто получается разными путями
  /** Лучшее, чего можно добиться за depth ходов вперёд при лучших ответах соперника. need - погоня: больше нуля - я хожу только с угрозой не слабее этой, меньше - соперник гонит меня, и я лишь отбиваюсь, 0 - обычная игра. */
  deep(me: number, depth: number, alpha: number, beta: number, need = 0): number {
    if ((++this.nodes & 255) === 0 && performance.now() > this.till) this.out = true; if (this.out || !this.free) return 0;
    const { cell, gift, many, sum, luck, bold, free } = this, his = 1 - me, danger = many[his << 3 | 4] > 0, first = free === this.root;
    if (many[me << 3 | 5]) return WIN + free; if (many[his << 3 | 5] > 1) return 1 - free - WIN;
    if (many[his << 3 | 5]) { const c = this.five(his); this.put(c, me); const v = -this.deep(his, depth, -beta, -alpha, -need); this.put(c, me); return v; }
    if (many[me << 3 | 4]) return WIN + free - 2;
    const now = need ? 0 : Math.round(sum[me] * bold[me] * 1.5 - sum[his] * bold[his]) - (many[his << 3 | 3] ? 400 : 0);
    if (depth <= 0 || need < 0 && !danger) { const v = now < beta && many[me << 3 | 2] + many[me << 3 | 3] ? this.deep(me, 1, WIN - 1, WIN, 2) : 0; return v < WIN ? now : v; }      // дальше не смотрим, только проверяем, нельзя ли выиграть одними четвёрками
    if (!need && !danger && depth < 4 && !many[his << 3 | 3] && now - 300 * depth >= beta) return now;      // и так хорошо, искать дальше незачем
    const salt = (need * 2 + me + 3) * 0x5bd1e995, at = (this.a ^ salt) & ROOM - 1, key = this.b ^ salt, known = this.keys[at] === key, hint = known ? this.moves[at] : 0, list = this.lists[free];
    if (known && this.depths[at] >= depth) { const v = this.notes[at], k = this.kinds[at]; if (k === 0 || k === 1 && v >= beta || k === 2 && v <= alpha) return v; }
    let n = 0, peak = -2 * WIN, move = 0; for (let i = 0; i < 100; i++) {
      const c = SPOTS[i], a = gift[me << 8 | c], b = gift[his << 8 | c]; if (cell[c] || (a & 7) < need || danger && (a & 7) < 2 && (b & 7) < 2) continue;      // верной победе помешает только ход, от которого у кого-то выходит четвёрка
      list[n++] = (c === hint ? 1 << 22 : (a >> 3) + (b >> 3) * .9 + ((a & 7) > 1 ? 200 : 0) + luck[me << 8 | c] * .4 | 0) << 8 | c;
    }
    const wide = danger || need ? n : Math.min(n, first ? 24 : 2 + 3 * Math.min(depth, 4)), start = alpha, next = need > 1 ? depth : depth - 1; if (!n) return 0;
    for (let i = 0; i < wide; i++) {                                                           // сначала то, что скорее всего хорошо: тогда плохое отбрасывается быстрее
      let k = i; for (let j = i + 1; j < n; j++) if (list[j] > list[k]) k = j; const t = list[k], c = t & 255; list[k] = list[i]; list[i] = t;
      this.put(c, me); let v = 0; const less = need || danger || depth < 3 || i < 4 || many[me << 3 | 5] ? 0 : i < 10 ? 1 : 2;
      if (i) v = -this.deep(his, next - less, -alpha - 1, -alpha, -need);
      if (!i || v > alpha && (less || v < beta)) v = -this.deep(his, next, -beta, -alpha, -need);
      this.put(c, me); if (this.out) return 0;
      if (v > peak) { peak = v; move = c; if (first) this.best = c; if (v > alpha) alpha = v; if (v >= beta) { if (!need) luck[me << 8 | c] = Math.min(600, luck[me << 8 | c] + depth * depth); break; } }      // luck - что уже помогало. Больше 600 нельзя: иначе старый опыт заслонит то, что видно на поле
    }
    this.keys[at] = key; this.notes[at] = peak; this.moves[at] = move; this.depths[at] = depth; this.kinds[at] = peak >= beta ? 1 : peak > start ? 0 : 2; return peak;
  }
  /** Думает ms миллисекунд, с каждым разом на ход глубже. Сначала недолго гонит соперника одними угрозами: такой выигрыш видно намного дальше. */
  solve(me: number, ms: number, rnd: () => number): number {
    const t = performance.now(); this.root = this.free; this.till = t + ms / 8; this.bold[me] = 1.25 + rnd() / 2;      // свои ряды ценит выше чужих и каждый раз по-разному: то смелее, то осторожнее. Так партии не повторяются
    for (let d = 1; d < 40 && !this.out; d += 2) if (this.deep(me, d, WIN - 1, WIN, 1) >= WIN) return this.best;
    this.till = t + ms; this.out = false; this.best = 0;
    for (let d = 1; d <= this.free && !this.out && performance.now() - t < ms * .6; d++) if (Math.abs(this.deep(me, d, -2 * WIN, 2 * WIN)) >= WIN) break;
    return this.best;
  }
}

/** Ход Ивана: номер клетки словом. level: 1 - поддаётся и многого не видит, 2 - смотрит на один ход, 3 - старается и на большом поле думает ms миллисекунд. Пусто - ходить уже некуда. */
export function thinkXo(moves: string, grid: Grid, level: Level, ms = 900, rnd = Math.random): string {
  const t = performance.now(), a = cells(moves, grid), me = a.filter(Boolean).length % 2 ? ZERO : CROSS, foe = 3 - me, shake = SHAKE[grid][level - 1]; let list = [...a.keys()].filter(i => !a[i]), sure = false;
  if (!list.length) return ''; if (grid === 'l' && !moves) return String(44 + Math.floor(rnd() * 2) + Math.floor(rnd() * 2) * 10);
  const forks = (side: number) => gaps(a, grid, side, 2).filter(i => after(a, i, side, () => new Set(gaps(a, grid, side, 1)).size > 1));
  const spots = [() => gaps(a, grid, me, 1), () => gaps(a, grid, foe, 1), () => forks(me), () => forks(foe).length ? gaps(a, grid, foe, 2).filter(i => after(a, i, me, () => !forks(foe).length)) : []];
  for (const [n, chance] of SEES[grid][level - 1].entries()) {
    const found = spots[n](), rest = list.filter(i => !found.includes(i)); if (!found.length) continue; if (rnd() <= chance) { list = found; sure = true; break; }
    if (rest.length) list = rest;                                                               // не заметил: сходит мимо
  }
  if (level < 3 || sure) return String(top(list, i => rate(a, grid, me, i) ** (1 - shake) * (1 - shake * rnd())));
  if (grid === 's') return String(neat(a, me, moves ? moves.split(' ') : [], list, rnd));
  return String(SPOTS.indexOf(new Search(a).solve(me - 1, ms - (performance.now() - t), rnd) || SPOTS[top(list, i => rate(a, grid, me, i))]));
}
