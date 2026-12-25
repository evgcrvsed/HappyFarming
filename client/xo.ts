// Крестики-нолики: крестики из морковок, нолики из венков. Знак ставится нажатием на клетку. Всё, что вокруг поля, рисуют desk.ts и duel.ts.
import { plies } from '../shared/duel.ts';
import { across, over, type Side } from '../shared/table.ts';
import { cells, CROSS, EMPTY, GRIDS, streak, ZERO, type Grid, type XoTable } from '../shared/xo.ts';
import { h, svg, type Kid } from './dom.ts';
import { Duel } from './duel.ts';

const LEAF = 'M20 6.4c-1-3.9-3.9-6.7-7.3-6.9.5 3.6 3.3 6.5 7.3 6.9z';
/** Морковка лежит по диагонали клетки, поэтому она длиннее её стороны. */
const CARROT = `<path d="${LEAF}" fill="#8cbf62"/><path d="${LEAF}" fill="#8cbf62" transform="matrix(-1 0 0 1 40 0)"/><path d="M20 6.6c-2.4-3.2-2.4-8 0-11.2 2.4 3.2 2.4 8 0 11.2z" fill="#5f9a44"/><path d="M20 43.6c-2.3-5-5-20.6-5-31.4 0-4.6 2-7 5-7s5 2.4 5 7c0 10.8-2.7 26.4-5 31.4z" fill="#f2903f" stroke="#b9591c" stroke-width="1.7" stroke-linejoin="round"/><path d="M16 13.4h3.4M24.2 29.4h-2.8M17 33.6h2.4" stroke="#cd6c26" stroke-width="1.5" stroke-linecap="round" fill="none"/><path d="M17.5 9.2c-.5.8-.7 1.7-.6 2.6" stroke="#ffcf9e" stroke-width="1.8" stroke-linecap="round" fill="none"/>`;
const ring = (n: number, f: (a: number, k: number) => string) => Array.from({ length: n }, (_, k) => f(k * 360 / n, k)).join('');
/** Морковка крест-накрест и венок с ромашками. */
const MARKS = ['', `<g class="one"><g transform="rotate(45 20 20)">${CARROT}</g></g><g class="two"><g transform="rotate(-45 20 20)">${CARROT}</g></g>`,
  `<g class="one"><circle cx="20" cy="20" r="12.2" fill="none" stroke="#4f7d38" stroke-width="9.4"/><circle cx="20" cy="20" r="12.2" fill="none" stroke="#7fb357" stroke-width="6.4"/>${ring(12, (a, k) => `<ellipse cx="20" cy="7.8" rx="1.9" ry="4.1" fill="${k % 2 ? '#a9d282' : '#659a42'}" transform="rotate(${a} 20 20) rotate(62 20 7.8)"/>`)}${ring(4, a => `<g transform="rotate(${a + 45} 20 20)">${ring(5, b => `<circle cx="20" cy="5.3" r="1.9" fill="#fffdf6" transform="rotate(${b} 20 7.8)"/>`)}<circle cx="20" cy="7.8" r="1.7" fill="#f6c445"/></g>`)}</g>`];
/** Крестик или нолик картинкой. */
export const mark = (m: number, size: number) => { const el = svg(MARKS[m], size, 40); el.classList.add(m === CROSS ? 'cross' : 'zero'); return el; };

export class Crosses extends Duel<XoTable> {
  protected phrases = ['Твой ход', 'Хитро!', 'Думаю…', 'Ой!', 'Молодец!', 'Ещё раз?'];
  private spots: HTMLElement[] = []; private on: number[] = [];          // клетки и что в них нарисовано
  private size: Grid = 's';                                              // поле для новой партии
  private ghost!: HTMLElement; private rope: HTMLElement | null = null;
  private wins!: [HTMLElement, HTMLElement];

  // ------------------------------------------------------------ разметка
  protected build() {
    super.build(); const { field } = this.e!;
    this.spots = []; this.rope = null; this.ghost = h('div', { class: 'ghost', hidden: true });
    this.wins = [h('div', { class: 'loot' }), h('div', { class: 'loot' })]; this.mine.el.append(this.wins[0]); this.pal.el.append(this.wins[1]);
    const spot = (q: Event) => this.spots.indexOf((q.target as Element).closest('.spot') as HTMLElement);
    field.addEventListener('click', q => { const i = spot(q); if (i >= 0) this.tap(i); });
    field.addEventListener('pointermove', q => this.aim(q.pointerType === 'mouse' ? spot(q) : -1)); field.addEventListener('pointerleave', () => this.aim(-1));
  }
  /** Линии поля это просветы между клетками. */
  protected fit() {
    const { board, field } = this.e!, { w } = GRIDS[this.t!.size], line = w > 5 ? 2 : 6, c = Math.floor((Math.min(board.clientWidth, board.clientHeight) - 9 - line * (w - 1)) / w);
    field.style.setProperty('--c', `${Math.max(20, Math.min(w > 5 ? 70 : 186, c))}px`); field.style.setProperty('--line', `${line}px`);
  }
  protected lay(t: XoTable) {
    const { field } = this.e!, { w } = GRIDS[t.size];
    this.size = t.size; this.drawn = null; this.rope = null; this.on = Array(w * w).fill(EMPTY); this.aim(-1);
    this.spots = this.on.map((_, i) => h('div', { class: 'spot', 'data-i': i }));
    field.style.setProperty('--w', String(w)); field.replaceChildren(...this.spots, this.ghost); this.fit();
  }

  // ------------------------------------------------------------ что изменилось
  protected show(t: XoTable, was: XoTable | null, fresh: boolean) {
    super.show(t, was, fresh);
    const me = this.games.me?.side ?? 'a';
    this.wins.forEach((el, k) => {
      const side: Side = k ? across(me) : me, m = t.white === side ? CROSS : ZERO, text = `побед: ${t.tally?.[side] ?? 0}`;
      if (el.dataset.key !== m + text) { el.dataset.key = m + text; el.replaceChildren(mark(m, 22), h('b', {}, text)); }
    });
  }
  protected paint(moves: string, quiet = false) {
    if (this.drawn === moves) return;
    const { size } = this.t!, a = cells(moves, size), last = moves ? Number(moves.split(' ').at(-1)) : -1, more = this.drawn !== null && moves.length > this.drawn.length;
    this.spots.forEach((el, i) => {
      el.classList.toggle('last', i === last);
      if (this.on[i] !== a[i]) { this.on[i] = a[i]; el.replaceChildren(...(a[i] ? [mark(a[i], 40)] : [])); el.classList.toggle('new', more); }
    });
    this.drawn = moves; this.aim(-1); this.strike(last < 0 ? [] : streak(a, size, last));
    if (more && !quiet) this.app.snd.play('place');
  }
  /** Перечёркивает собранный ряд. */
  private strike(run: number[]) {
    const { field } = this.e!, { w } = GRIDS[this.t!.size], at = (i: number) => [i % w + .5, Math.floor(i / w) + .5];
    this.rope?.remove(); this.rope = null; this.spots.forEach((el, i) => el.classList.toggle('hit', run.includes(i)));
    if (!run.length) return;
    const [x, y] = at(run[0]), [u, v] = at(run.at(-1)!), dx = Math.sign(u - x) * .3, dy = Math.sign(v - y) * .3, thin = w > 5 ? 1 : .55, path = (cls: string, width: number) => `<path class="${cls}" stroke-width="${width * thin}" pathLength="1" d="M${x - dx} ${y - dy}L${u + dx} ${v + dy}"/>`;
    this.rope = svg(path('under', .17) + path('over', .1), 100, w); this.rope.classList.add('rope'); field.append(this.rope);
  }
  protected ending(t: XoTable) { const five = t.size === 'l'; return t.end === 'line' ? five ? 'Пять в ряд!' : 'Три в ряд!' : t.end === 'dead' ? 'Ничья: пять в ряд уже никому не собрать.' : 'Ничья: свободных клеток не осталось.'; }
  protected talk(t: XoTable, mine: boolean, name: string): [string, string] {
    if (!mine) return t.ivan ? ['think', 'Дай подумать…'] : ['smile', `Сейчас ходит ${name}.`];
    return ['smile', plies(t.moves) < 2 ? `Твой ход. Собери ${t.size === 'l' ? 'пять' : 'три'} в ряд: вдоль, поперёк или наискосок.` : 'Твой ход.'];
  }
  /** На обычном поле партия короткая: сдаваться незачем, можно просто выйти. */
  protected parting(t: XoTable): [string, string, () => void] { return t.size === 'l' ? super.parting(t) : ['Выйти', t.phase === 'play' ? 'Точно выйти?' : '', () => { this.games.quit(); }]; }
  protected choice(t: XoTable): Kid { const now = !over(t); return this.games.grids(now ? t.size : this.size, k => { this.size = k; if (now) this.games.act('again', { size: k }); else this.offer(t); }, true); }
  /** Размер говорим, только если его сменили: когда оба разом нажмут «Ещё раз», второе нажатие должно остаться лишним. */
  protected get wish() { return this.t && this.size !== this.t.size ? { size: this.size } : {}; }

  // ------------------------------------------------------------ ходы
  private tap(i: number) {
    this.hushed();
    if (!this.myTurn) { this.nudge(); return; }
    if (this.on[i] !== EMPTY) { this.spots[i].firstElementChild?.animate([{ rotate: '0deg' }, { rotate: '-8deg' }, { rotate: '8deg' }, { rotate: '0deg' }], 220); return; }
    this.send(String(i));
  }
  /** Мышка над пустой клеткой: видно, какой знак туда встанет. */
  private aim(i: number) {
    const { ghost } = this, ok = i >= 0 && this.on[i] === EMPTY && this.myTurn;
    ghost.hidden = !ok; if (!ok) return;
    const { w } = GRIDS[this.t!.size], m = this.t!.white === this.games.me?.side ? CROSS : ZERO, step = '(var(--c) + var(--line))';
    if (ghost.dataset.m !== String(m)) { ghost.dataset.m = String(m); ghost.replaceChildren(mark(m, 40)); }
    ghost.style.transform = `translate(calc(${step} * ${i % w}), calc(${step} * ${Math.floor(i / w)}))`;
  }
}
