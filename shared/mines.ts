// Сапёр на двоих. Под травой прячутся жабы, цифра на грядке говорит, сколько их вокруг. Правила одни у сервера и у страницы,
// но где жабы, знает только сервер: странице уходит вид поля, по букве на клетку.
import type { Look } from './game.ts';

export type Size = 's' | 'm' | 'l';
/** Поля узкие и высокие: так клетки крупнее на телефоне, который держат стоя. gold - монеты за победу одному, с другом их вдвое больше. */
export const BOARDS: Record<Size, { name: string; w: number; h: number; toads: number; gold: number }> = {
  s: { name: 'Маленькое', w: 8, h: 10, toads: 10, gold: 15 },
  m: { name: 'Среднее', w: 10, h: 16, toads: 26, gold: 45 },
  l: { name: 'Большое', w: 12, h: 20, toads: 46, gold: 100 },
};
export const isSize = (v: unknown): v is Size => typeof v === 'string' && Object.hasOwn(BOARDS, v);
/** Сколько жаб можно разбудить: сердечки общие, а не у каждого свои. */
export const HEARTS = 3;
/** Место за столом. От него зависит цвет флажков. */
export type Side = 'a' | 'b';
/** new - ещё никто не копал. */
export type Phase = 'new' | 'play' | 'won' | 'lost';

/** Кто сидит за столом. dug - сколько клеток он открыл. prize - сидел за столом в минуту победы, и награда ему такая: 1 - одному, 2 - вдвоём, вдвое больше. */
export interface Seat { login: string; look: Look; level: number; side: Side; state: 'here' | 'away' | 'off'; dug: number; prize?: number }
/**
 * Стол, каким его видит игрок. v - номер перемены: запоздавшее известие не перебьёт новое. round - которая это игра за столом.
 * cells: точка - трава, a и b - флажки, цифра - открытая грядка, звёздочка - разбуженная жаба. Когда игра окончена, ещё плюс - ненайденная жаба, x и y - флажки, которые стояли зря.
 * left - сколько жаб ещё не отмечено, t0 и t1 - начало и конец по часам сервера, calls - кого позвали и ждут, last - чей был последний ход.
 */
export interface Table {
  id: string; v: number; round: number; size: Size; cells: string; left: number; hearts: number; phase: Phase; t0: number; t1: number;
  seats: Seat[]; calls: string[]; last?: { side: Side; i: number; act: 'dig' | 'flag' | 'hit' };
}
/** Победа: за какую игру (стол и номер игры за ним), на каком поле, за сколько секунд, награда та же, что у Seat.prize. */
export interface Win { key: string; size: Size; sec: number; prize: number }
/** Сколько секунд шла игра. */
export const took = (t: { t0: number; t1: number }) => Math.max(1, Math.round(t.t1 - t.t0));
/** Приглашение: кто зовёт и на какое поле. */
export interface Call { room: string; from: string; look: Look; size: Size }
/** Кого можно позвать. busy - с кем он уже играет. */
export interface Mate { login: string; look: Look; level: number; away: boolean; busy: string }

/** Соседние клетки, от трёх до восьми. */
export function around(size: Size, i: number): number[] {
  const { w, h } = BOARDS[size], x = i % w, y = (i - x) / w, out: number[] = [];
  for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) if (a !== x || b !== y) out.push(b * w + a);
  return out;
}

export class Field {
  size: Size; phase: Phase = 'new'; hearts = HEARTS; t0 = 0; t1 = 0;
  toad: boolean[]; open: boolean[]; flag: (Side | '')[];
  constructor(size: Size) {
    const n = BOARDS[size].w * BOARDS[size].h;
    this.size = size; this.toad = Array(n).fill(false); this.open = Array(n).fill(false); this.flag = Array(n).fill('');
  }
  get over() { return this.phase === 'won' || this.phase === 'lost'; }
  get left() { return this.phase === 'won' ? 0 : BOARDS[this.size].toads - this.flag.filter(Boolean).length - this.toad.filter((v, i) => v && this.open[i]).length; }
  private count(i: number) { return around(this.size, i).filter(j => this.toad[j]).length; }

  /** Жабы прячутся после первого нажатия: под ним и вокруг него их не бывает, поэтому сразу открывается полянка. */
  private hide(i: number, rnd: () => number) {
    const calm = new Set([i, ...around(this.size, i)]), list = [...this.toad.keys()].filter(j => !calm.has(j));
    for (let k = 0; k < BOARDS[this.size].toads; k++) { const q = k + Math.floor(rnd() * (list.length - k)); [list[k], list[q]] = [list[q], list[k]]; this.toad[list[k]] = true; }
  }
  /**
   * Копает клетку. Если нажали на открытую цифру, вокруг которой уже отмечено столько же жаб, копает разом всё остальное вокруг неё.
   * Возвращает, сколько клеток открылось и сколько жаб проснулось. null - ничего не изменилось.
   */
  dig(i: number, now: number, rnd = Math.random): { dug: number; hit: number } | null {
    if (this.over || !(i in this.open) || this.flag[i]) return null;
    let list = [i], dug = 0, hit = 0;
    if (this.open[i]) {
      const near = around(this.size, i);
      if (this.toad[i] || near.filter(j => this.flag[j] || this.open[j] && this.toad[j]).length !== this.count(i)) return null;
      list = near;
    }
    if (this.phase === 'new') { this.hide(i, rnd); this.phase = 'play'; this.t0 = now; }
    while (list.length && this.phase === 'play') {
      const j = list.pop()!;
      if (this.open[j] || this.flag[j]) continue;
      this.open[j] = true;
      if (this.toad[j]) { hit++; if (!--this.hearts) { this.phase = 'lost'; this.t1 = now; } continue; }
      dug++;
      if (!this.count(j)) list.push(...around(this.size, j));                  // рядом ни одной жабы: открываем всю полянку
    }
    if (this.phase === 'play' && this.open.every((v, j) => v || this.toad[j])) { this.phase = 'won'; this.t1 = now; }
    return dug || hit ? { dug, hit } : null;
  }
  /** Ставит флажок или убирает тот, что стоит, чей бы он ни был. on - чего хотел игрок: двое отметили одну клетку разом, и флажок остаётся, а не исчезает. */
  mark(i: number, side: Side, on = !this.flag[i]): boolean {
    if (this.over || !(i in this.open) || this.open[i] || on === !!this.flag[i]) return false;
    this.flag[i] = on ? side : '';
    return true;
  }
  /** Что видно на поле. */
  view(): string {
    return this.open.map((v, i) => v ? this.toad[i] ? '*' : this.count(i) : this.flag[i] ? this.phase === 'lost' && !this.toad[i] ? { a: 'x', b: 'y' }[this.flag[i] as Side] : this.flag[i] : this.over && this.toad[i] ? '+' : '.').join('');
  }
}
