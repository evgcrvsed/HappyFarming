// Змейка во времени: журнал поворотов и игра, досчитанная до нужной миллисекунды. Поворот друга приходит чуть позже, чем он повернул:
// тогда игра откатывается к тому шагу и считается заново. Один и тот же код работает на странице и на сервере.
import type { Snake, Turn } from './snake.ts';
import type { Side } from './table.ts';

/** Поворот словом: 12a0 - на двенадцатом шаге сторона a повернула вверх. */
export const write = ([n, side, d]: Turn) => `${n}${side}${d}`;
export function read(text: unknown): Turn | null { const m = typeof text === 'string' ? /^(\d{1,6})([ab])([0-3])$/.exec(text) : null; return m && +m[1] ? [+m[1], m[2] as Side, +m[3] as Turn[2]] : null; }
export const readAll = (log: string) => log.split(' ').map(read).filter(t => t !== null);

/** Сколько последних шагов помним отпечатки, через сколько шагов снимаем запасную копию игры и сколько таких копий держим. */
const MARKS = 80, EVERY = 8, KEEP = 6;
const NONE: Turn[] = [];

export class Race {
  /** Игра сейчас. */
  now: Snake;
  private snaps: Snake[] = []; private log = new Map<number, Turn[]>(); private marks = new Map<number, string>(); private ms = -1;
  private readonly make: () => Snake;
  /** Что случилось на каждом новом шаге. again - этот шаг пересчитан после отката. */
  onStep: (s: Snake, again: boolean) => void = () => {};

  constructor(make: () => Snake, turns: Turn[] = []) { this.make = make; this.now = make(); for (const t of turns) this.put(t); }
  private put(t: Turn): boolean {
    const list = this.log.get(t[0]) ?? [];
    if (list.some(q => q[1] === t[1])) return false;
    list.push(t); list.sort((a, b) => a[1] < b[1] ? -1 : 1); this.log.set(t[0], list); return true;
  }
  /** Журнал целиком. */
  get text() { return [...this.log.values()].flat().sort((a, b) => a[0] - b[0]).map(write).join(' '); }
  get turns() { return [...this.log.values()].flat(); }
  mark(n: number) { return this.marks.get(n); }
  /** Повернула ли уже эта сторона на шаге n. */
  busy(n: number, side: Side) { return !!this.log.get(n)?.some(t => t[1] === side); }

  private step(s: Snake) { s.step(this.log.get(s.n + 1) ?? NONE); }
  private run(again: boolean, until = Infinity) {
    const { now } = this;
    while (!now.end && now.next <= this.ms) {
      if (now.n % EVERY === 0 && this.snaps.at(-1)?.n !== now.n) { this.snaps.push(now.copy()); if (this.snaps.length > KEEP) this.snaps.shift(); }
      this.step(now); this.marks.set(now.n, now.mark); this.marks.delete(now.n - MARKS);
      this.onStep(now, again && now.n <= until);
      if (this.now !== now) return;          // прямо на этом шаге добавили поворот: всё уже пересчитано до конца
    }
  }
  /** Доводит игру до этой миллисекунды от начала. Назад время не ходит, кроме паузы. */
  to(ms: number): Snake { if (ms < this.now.time && this.now.n) { this.ms = ms; this.redo((this.snaps.findLast(s => s.time <= ms)?.n ?? -1) + 1); } else { this.ms = Math.max(ms, this.ms); this.run(false); } return this.now; }
  /** Считает заново, начиная с шага n: туда добавился поворот или оттуда исчез. */
  private redo(n: number) {
    const until = this.now.n; while (this.snaps.length && this.snaps.at(-1)!.n >= n) this.snaps.pop();
    this.now = this.snaps.at(-1)?.copy() ?? this.make(); for (const k of this.marks.keys()) if (k > this.now.n) this.marks.delete(k);
    this.run(true, until);
  }
  /** Добавляет поворот. Если этот шаг уже сделан, всё после него считается заново. */
  add(t: Turn): boolean { if (!this.put(t)) return false; if (t[0] <= this.now.n) this.redo(t[0]); return true; }
  /** Сервер записал мой поворот другим шагом, или не принял вовсе (to = 0). */
  shift(t: Turn, to: number) {
    const list = this.log.get(t[0])?.filter(q => q[1] !== t[1]) ?? [];
    if (list.length) this.log.set(t[0], list); else this.log.delete(t[0]);
    if (to) this.put([to, t[1], t[2]]);
    const first = to ? Math.min(t[0], to) : t[0];
    if (first <= this.now.n) this.redo(first);
  }
  /** Журнал с сервера: он главнее моего. Считаем заново только с того шага, где они разошлись. */
  adopt(turns: Turn[]) {
    const was = this.log; this.log = new Map(); for (const t of turns) this.put(t);
    const line = (l: Map<number, Turn[]>, n: number) => l.get(n)?.map(write).join() ?? '', first = [...new Set([...was.keys(), ...this.log.keys()])].filter(n => line(was, n) !== line(this.log, n)).sort((a, b) => a - b)[0];
    if (first !== undefined && first <= this.now.n) this.redo(first);
  }
  /** Забывает повороты после шага n: на паузе их сделать не могли. */
  trim(n: number) { for (const k of [...this.log.keys()]) if (k > n) this.log.delete(k); }
}
