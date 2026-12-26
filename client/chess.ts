// Шахматы на экране: рисунки фигур, шах, превращение пешки и кто что съел. Саму доску рисует board.ts, а всё, что вокруг неё, desk.ts и duel.ts.
import { BLACK, from, PAWN, story, to, turned, word, WORTH, type ChessTable, type Story } from '../shared/chess.ts';
import { Board } from './board.ts';
import { h, svg } from './dom.ts';
import { PIECES } from './pieces.ts';

/** Фигура картинкой. */
export const figure = (p: number, size: number) => { const el = svg(PIECES[p & 7], size, 48); el.classList.add(p & BLACK ? 'black' : 'white'); return el; };
/** Чем кончилась ничья. */
const DRAWN: Record<string, string> = { stale: 'Пат: ходить некуда, а шаха нет. Ничья.', three: 'Одно и то же положение на доске в третий раз. Ничья.', fifty: 'Полсотни ходов без взятий и ходов пешками. Ничья.', few: 'Фигур для мата ни у кого не осталось. Ничья.' };

export class Chessboard extends Board<ChessTable> {
  protected phrases = ['Твой ход', 'Красиво!', 'Думаю…', 'Ой!', 'Спасибо!', 'Ещё раз?'];
  private s: Story = story('');                                           // партия на доске
  private can: number[] = [];                                             // ходы выбранной фигурой
  private promo!: HTMLElement;

  // ------------------------------------------------------------ разметка
  protected build() { super.build(); this.can = []; this.promo = h('div', { class: 'promo', hidden: true }); }
  protected lay(t: ChessTable) { super.lay(t); this.e!.field.append(this.promo); this.promo.hidden = true; }

  // ------------------------------------------------------------ что изменилось
  protected play(moves: string) { this.s = story(moves); return this.s.c; }
  protected dress(p: number): [HTMLElement, string] { return [figure(p, 48), 'pnbrqk'[(p & 7) - 1]]; }
  protected grown(was: number, now: number) { return (was & 7) === PAWN && (now & 7) !== PAWN; }
  protected sound() { const { notes, c } = this.s, last = notes.at(-1) ?? '', { snd } = this.app; snd.play(last.includes('x') ? 'pick' : 'place'); if (c.check) setTimeout(() => snd.play('notify', .7), 120); }
  /** Последний ход, король под шахом, кто что съел и на сколько он впереди, запись ходов сбоку. */
  protected record() {
    const { loot, notes, c, last } = this.s, worth = [0, 0], white = this.flip ? 1 : 0, king = c.check ? c.kings[c.turn >> 3] : -1;
    this.sq.forEach((el, i) => { el.classList.toggle('last', !!last && (from(last) === i || to(last) === i)); el.classList.toggle('shah', i === king); });
    for (const p of c.board) if (p) worth[p >> 3] += WORTH[p & 7];         // считаем по доске: пешка могла стать ферзём
    this.loot.forEach((el, k) => { const me = k ? 1 - white : white, more = worth[me] - worth[1 - me]; el.replaceChildren(...loot[me].map((t, i, all) => { const f = figure(t + (me ? 0 : BLACK), 20); if (i && all[i - 1] !== t) f.classList.add('next'); return f; }), ...(more > 0 ? [h('b', {}, `+${more}`)] : [])); });
    this.list.replaceChildren(...notes.map((n, i) => i % 2 ? h('span', {}, n) : h('span', { 'data-n': `${i / 2 + 1}.` }, n))); this.list.scrollTop = 1e6;
  }
  protected ending(t: ChessTable) { return t.end === 'mate' ? 'Мат!' : DRAWN[t.end] ?? 'Ничья.'; }
  protected talk(t: ChessTable, mine: boolean, name: string): [string, string] {
    const { c } = this.s;
    if (!mine) return t.ivan ? ['think', c.check ? 'Ого, шах! Дай подумать…' : 'Дай подумать…'] : ['smile', c.check ? `Шах! Посмотрим, как спасётся ${name}.` : `Сейчас ходит ${name}.`];
    if (!this.promo.hidden) return ['happy', 'Пешка дошла до края! Выбери, кем она станет.'];
    if (c.check) return ['wow', 'Шах! Спасай короля: уведи его, загороди или съешь того, кто нападает.'];
    return ['smile', c.plies < 4 ? 'Твой ход. Нажми на фигуру, свою или чужую, и увидишь её ходы.' : 'Твой ход.'];
  }

  // ------------------------------------------------------------ ходы
  protected choose(i: number) {
    const { promo } = this, open = !promo.hidden, m = open && this.men.get(this.sel);
    if (open) promo.hidden = true;
    if (m) this.put(m.el, this.sel);                                       // пешка уже стояла на краю, а кем ей стать, так и не выбрали
    this.sel = i; this.can = i < 0 ? [] : this.s.c.reach(i); this.dots();
    if (open) this.advise();
  }
  protected dots() {
    const { c } = this.s, { eyed } = this, at = eyed < 0 ? this.sel : eyed, goes = new Set((eyed < 0 ? this.can : c.reach(eyed)).map(to));
    this.e!.field.classList.toggle('foe', eyed >= 0);
    this.sq.forEach((el, j) => { el.classList.toggle('sel', j === at); el.classList.toggle('can', goes.has(j)); el.classList.toggle('prey', goes.has(j) && !!c.board[j]); el.classList.remove('aim'); });
  }
  protected fits(i: number) { return this.can.some(m => to(m) === i); }
  protected go(b: number, dropped = false): boolean {
    const list = this.can.filter(m => to(m) === b); if (!list.length) return false;
    if (turned(list[0])) { this.become(list, dropped); return true; }
    this.send(word(list[0])); if (dropped) this.land(b); return true;
  }
  /** Пешка дошла до края: кем она станет. */
  private become(list: number[], dropped: boolean) {
    const { promo } = this, i = from(list[0]), me = this.s.c.turn, [x, y] = this.spot(to(list[0])), m = this.men.get(i);
    promo.style.setProperty('--x', String(Math.min(4, Math.max(0, x - 1.5)))); promo.classList.toggle('low', y > 3);
    promo.replaceChildren(...list.map(q => h('button', { type: 'button', 'aria-label': ['', '', 'Конь', 'Слон', 'Ладья', 'Ферзь'][turned(q)], onclick: () => { promo.hidden = true; this.send(word(q)); } }, figure(turned(q) + me, 48))));
    promo.hidden = false; if (dropped && m) this.put(m.el, to(list[0])); this.advise();
  }
  protected cover(q: Event) { return this.promo.contains(q.target as Node); }
  protected shut() { if (this.promo.hidden) return false; this.choose(-1); return true; }
}
