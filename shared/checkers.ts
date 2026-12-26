// Шашки: доска, ходы, конец игры и сама партия за столом. Правила русские: бить обязательно, простая шашка бьёт и назад, дамка ходит через всю доску.
// Доска та же, что в шахматах: массив 16x8, и ход за край узнаётся одним битом (0x88). Шашки стоят на тёмных клетках, белые внизу.
import { BLACK, nameOf, spot } from './chess.ts';
import { Duel, plies, scored, type Break, type Level, type Turns } from './duel.ts';
import type { Side } from './table.ts';

/** Простая шашка и дамка. Чёрные на 8 больше. */
export const MAN = 1, DAME = 2;
/** Чем кончилась партия: шашки соперника съедены, ему некуда ходить, трижды одно и то же положение, ходят одни дамки и никто никого не бьёт. */
export type CheckersEnd = 'beat' | 'stuck' | 'three' | 'quiet';
/** Ход: клетки, на которых шашка останавливалась, начиная с той, где стояла, и клетки побитых. */
export interface Step { path: number[]; prey: number[] }
/** Ход словом: c3d4, а если шашка бьёт несколько раз подряд, то все остановки: c3e5g7. */
export const stepWord = (m: Step) => m.path.map(nameOf).join('');

const DIRS = [-17, -15, 15, 17];
/** Тёмные клетки. */
const DARK = Array.from({ length: 128 }, (_, i) => i).filter(i => !(i & 0x88) && ((i >> 4) + (i & 7)) % 2);
/** Последний ряд, на котором шашка становится дамкой: у белых верхний, у чёрных нижний. */
export const crown = (i: number, side: number) => i >> 4 === (side ? 7 : 0);
/** Столько ходов подряд (считая за двоих) можно ходить одними дамками и никого не бить. Когда осталось по одной дамке, хватит и десяти. */
const QUIET = 30, LONE = 10;

export class Checkers {
  board = new Uint8Array(128);
  /** Чей ход: 0 - белых, 8 - чёрных. */
  turn = 0;
  /** Сколько ходов подряд ходят одни дамки и никто никого не бьёт. */
  quiet = 0;
  /** Сколько раз каждое положение уже было на доске и сколько раз было нынешнее. */
  private seen = new Map<string, number>(); private same = 1;

  /** Обычная расстановка или своя: «w c3 e5D b h8»: сначала белые, потом чёрные, D - дамка. */
  constructor(men = '', turn = 0) {
    this.turn = turn;
    if (men) { let side = 0; for (const w of men.split(' ')) if (w === 'w' || w === 'b') side = w === 'b' ? BLACK : 0; else this.board[spot(w)] = side + (w[2] === 'D' ? DAME : MAN); }
    else for (const i of DARK) if (i >> 4 < 3) this.board[i] = BLACK + MAN; else if (i >> 4 > 4) this.board[i] = MAN;
    this.note();
  }
  private note() { const k = this.turn + DARK.map(i => this.board[i]).join(); this.seen.set(k, (this.seen.get(k) ?? 0) + 1); return this.seen.get(k)!; }

  /** Все ходы. Если можно бить, то только такие. */
  legal(): Step[] {
    const { board, turn } = this, out: Step[] = [];
    for (const i of DARK) if (board[i] && (board[i] & BLACK) === turn) this.hunt(i, out);
    if (out.length) return out;
    for (const i of DARK) {
      const p = board[i]; if (!p || (p & BLACK) !== turn) continue;
      const far = (p & 7) === DAME;
      for (const d of far ? DIRS : turn ? [15, 17] : [-17, -15]) for (let j = i + d; !(j & 0x88) && !board[j]; j += d) { out.push({ path: [i, j], prey: [] }); if (!far) break; }
    }
    return out;
  }
  /** Все ходы соперника того, чья очередь, будто ходит он: так видно, чем он грозит. */
  threats(): Step[] { this.turn ^= BLACK; const list = this.legal(); this.turn ^= BLACK; return list; }
  /** Все бои шашки с клетки i. Побитых снимают после хода, поэтому второй раз через них не прыгнуть, а с начальной клетки шашка уже ушла. */
  private hunt(i: number, out: Step[]) {
    const { board, turn } = this, p = board[i], foe = (j: number) => !(j & 0x88) && !!board[j] && (board[j] & BLACK) !== turn;
    board[i] = 0;
    /** dir - откуда прилетела дамка, near - остановилась сразу за побитой. Дальше по прямой ей всё равно, где остановиться, поэтому считаем только ближнюю клетку. Отвечает, можно ли бить дальше. */
    const next = (at: number, far: boolean, path: number[], prey: number[], dir: number, near: boolean): boolean => {
      let more = false;
      for (const d of DIRS) {
        let j = at + d; if (far) while (!(j & 0x88) && !board[j]) j += d;
        if (!foe(j) || prey.includes(j) || j + d & 0x88 || board[j + d]) continue;
        more = true; if (d === dir && !near) continue;
        const eaten = [...prey, j], ends: number[] = []; let on = false;
        for (let k = j + d; !(k & 0x88) && !board[k]; k += d) { if (next(k, far || crown(k, turn), [...path, k], eaten, d, k === j + d)) on = true; else ends.push(k); if (!far) break; }
        if (!on) for (const k of ends) out.push({ path: [...path, k], prey: eaten });      // встать можно на любую клетку за побитой, но если с какой-то из них бьют дальше, то только на неё
      }
      return more;
    };
    next(i, (p & 7) === DAME, [i], [], 0, true); board[i] = p;
  }
  make(m: Step) {
    const { board, turn } = this, a = m.path[0], b = m.path.at(-1)!, p = board[a], man = (p & 7) === MAN;
    board[a] = 0; for (const i of m.prey) board[i] = 0;
    board[b] = man && m.path.some((i, n) => n > 0 && crown(i, turn)) ? turn + DAME : p;
    this.quiet = man || m.prey.length ? 0 : this.quiet + 1; this.turn = turn ^ BLACK;
    if (!this.quiet) this.seen.clear();                                    // прежние положения уже не повторятся
    this.same = this.note();
  }
  /** Доска после этого хода, а эта остаётся как есть. О том, что было раньше, новая не помнит. */
  after(m: Step): Checkers { const c = new Checkers('w', this.turn); c.board.set(this.board); c.quiet = this.quiet; c.seen.clear(); c.make(m); return c; }
  /** Делает ход словом. false - так ходить нельзя. */
  play(text: string): boolean { const m = this.legal().find(q => stepWord(q) === text); if (m) this.make(m); return !!m; }
  /** Чем партия кончилась. Если тому, чей ход, ходить нечем, победил соперник. */
  get end(): CheckersEnd | '' {
    const men = DARK.filter(i => this.board[i]);
    if (!men.some(i => (this.board[i] & BLACK) === this.turn)) return 'beat';
    if (!this.legal().length) return 'stuck';
    return this.same > 2 ? 'three' : this.quiet >= (men.length < 3 ? LONE : QUIET) ? 'quiet' : '';
  }
}
/** Доска после этих ходов. */
export function setup(moves: string): Checkers { const c = new Checkers(); for (const w of moves ? moves.split(' ') : []) if (!c.play(w)) break; return c; }

/** Сколько монет за победу над другом и над Иваном на каждом уровне. */
export const PURSE = { friend: 50, ivan: [10, 35, 80] };
/** За победу в партии короче этого числа ходов монет не дают, если соперник сдался или ушёл: иначе можно просто сдаваться друг другу. */
const SHORT = 20;
export interface CheckersTable extends Turns<CheckersEnd> { game: 'checkers' }
export interface CheckersResult { game: 'checkers'; score: number; gold: number }
const won = (end: string) => end === 'beat' || end === 'stuck';
/** Чем партия кончилась для side. */
export function outcomeCheckers(t: { moves: string | string[]; end: CheckersEnd | Break; winner: Side | ''; ivan: Level }, side: Side): CheckersResult {
  const score = scored(t, side), fair = won(t.end) || plies(t.moves) >= SHORT;
  return { game: 'checkers', score, gold: score > 0 && fair ? t.ivan ? PURSE.ivan[t.ivan - 1] : PURSE.friend : 0 };
}

/** Партия целиком: доска, запись ходов, сколько шашек съели белые и чёрные, последний ход и на какой его остановке шашка стала дамкой (0 - не стала). */
export interface CheckersStory { c: Checkers; notes: string[]; loot: [number, number]; last: Step | null; king: number }
export function tale(moves: string): CheckersStory {
  const c = new Checkers(), s: CheckersStory = { c, notes: [], loot: [0, 0], last: null, king: 0 };
  for (const w of moves ? moves.split(' ') : []) {
    const m = c.legal().find(q => stepWord(q) === w); if (!m) break;
    s.loot[c.turn >> 3] += m.prey.length; s.notes.push(nameOf(m.path[0]) + (m.prey.length ? ':' : '-') + nameOf(m.path.at(-1)!)); s.last = m; s.king = (c.board[m.path[0]] & 7) === MAN ? Math.max(0, m.path.findIndex((i, n) => n > 0 && crown(i, c.turn))) : 0; c.make(m);
  }
  return s;
}

/** Партия на сервере. */
export class CheckersMatch extends Duel<CheckersEnd> {
  game = 'checkers' as const;
  private c?: Checkers;
  toJSON() { const { c, ...rest } = this; void c; return rest; }
  private get pos() { return this.c ??= setup(this.moves.join(' ')); }
  protected wins(end: CheckersEnd) { return won(end); }
  protected step(text: string) { return this.pos.play(text); }
  protected result() { return this.pos.end; }
  protected clear() { this.c = undefined; }
}
