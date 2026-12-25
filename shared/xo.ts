// Крестики-нолики: какие бывают поля, как найти победный ряд, чем кончилась партия. Клетки считаем слева направо и сверху вниз, ход - это номер клетки.
import { Duel, plies, scored, type Break, type Level, type Turns } from './duel.ts';
import type { Side } from './table.ts';

/** s - обычное поле, l - большое. */
export type Grid = 's' | 'l';
/** w - сколько клеток в ряду поля, line - сколько знаков подряд собрать, friend и ivan - сколько монет за победу над другом и над Иваном на каждом уровне. */
export const GRIDS: Record<Grid, { name: string; w: number; line: number; friend: number; ivan: [number, number, number] }> = {
  s: { name: 'Обычное', w: 3, line: 3, friend: 10, ivan: [5, 10, 25] },
  l: { name: 'Большое', w: 10, line: 5, friend: 40, ivan: [10, 30, 70] },
};
export const isGrid = (v: unknown): v is Grid => v === 's' || v === 'l';
/** На поле: пусто, крестик, нолик. */
export const EMPTY = 0, CROSS = 1, ZERO = 2;

/** line - ряд собран, full - клетки кончились, dead - места ещё есть, но ряд уже никому не собрать. */
export type XoEnd = 'line' | 'full' | 'dead';
export interface XoTable extends Turns<XoEnd> { game: 'xo'; size: Grid }
export interface XoResult { game: 'xo'; score: number; gold: number }

/** Поле после этих ходов. */
export function cells(moves: string | string[], grid: Grid): Uint8Array {
  const a = new Uint8Array(GRIDS[grid].w ** 2);
  (typeof moves === 'string' ? moves ? moves.split(' ') : [] : moves).forEach((m, n) => { a[Number(m)] = n % 2 ? ZERO : CROSS; });
  return a;
}
/** Все ряды поля, в которых можно победить. */
const ROWS = {} as Record<Grid, number[][]>;
export function rows(grid: Grid): number[][] {
  const { w, line } = GRIDS[grid];
  return ROWS[grid] ??= [[1, 0], [0, 1], [1, 1], [-1, 1]].flatMap(([dx, dy]) => Array.from({ length: w * w }, (_, i) => Array.from({ length: line }, (_, k) => [i % w + dx * k, Math.floor(i / w) + dy * k])).filter(r => r.every(([x, y]) => x >= 0 && x < w && y < w)).map(r => r.map(([x, y]) => y * w + x)));
}
/** Победный ряд через клетку i: все его знаки подряд, даже если их больше, чем нужно. Пусто - ряда нет. */
export function streak(a: ArrayLike<number>, grid: Grid, i: number): number[] {
  const { w, line } = GRIDS[grid], me = a[i], x = i % w, y = Math.floor(i / w);
  if (me) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
    const run = [i];
    for (const d of [1, -1]) for (let u = x + dx * d, v = y + dy * d; u >= 0 && u < w && v >= 0 && v < w && a[v * w + u] === me; u += dx * d, v += dy * d) run.push(v * w + u);
    if (run.length >= line) return run.sort((p, q) => p - q);
  }
  return [];
}
/** Чем кончилась партия после хода в клетку i. */
export function ended(a: ArrayLike<number>, grid: Grid, i: number): XoEnd | '' {
  if (streak(a, grid, i).length) return 'line';
  if (Array.prototype.every.call(a, v => v !== EMPTY)) return 'full';
  return grid === 'l' && rows(grid).every(r => r.some(q => a[q] === CROSS) && r.some(q => a[q] === ZERO)) ? 'dead' : '';
}

/** Короче этого партия на большом поле монет не приносит, если соперник сдался или ушёл: иначе можно просто сдаваться друг другу. На обычном поле платят только за собранный ряд. */
const SHORT = 16;
/** Чем партия кончилась для side. */
export function outcomeXo(t: { moves: string | string[]; size: Grid; end: XoEnd | Break; winner: Side | ''; ivan: Level }, side: Side): XoResult {
  const score = scored(t, side), { friend, ivan } = GRIDS[t.size], fair = t.end === 'line' || t.size === 'l' && plies(t.moves) >= SHORT;
  return { game: 'xo', score, gold: score > 0 && fair ? t.ivan ? ivan[t.ivan - 1] : friend : 0 };
}

/** Партия на сервере. */
export class XoMatch extends Duel<XoEnd> {
  game = 'xo' as const; size: Grid;
  private a?: Uint8Array;
  constructor(size: Grid, white: Side, ivan: Level = 0) { super(white, ivan); this.size = size; }
  toJSON() { const { a, ...rest } = this; void a; return rest; }
  private get pos() { return this.a ??= cells(this.moves, this.size); }
  protected wins(end: XoEnd) { return end === 'line'; }
  protected step(text: string) { const i = Number(text), a = this.pos; if (String(i) !== text || a[i] !== EMPTY) return false; a[i] = this.moves.length % 2 ? ZERO : CROSS; return true; }
  protected result() { return ended(this.pos, this.size, Number(this.moves.at(-1))); }
  protected clear() { this.a = undefined; }
}
