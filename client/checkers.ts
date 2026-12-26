// Шашки на экране. Бить обязательно, поэтому шашки, которым есть кого бить, обведены. Бьют прыжок за прыжком, и точки показывают, куда прыгнуть дальше. Саму доску рисует board.ts.
import { crown, DAME, MAN, stepWord, tale, type CheckersStory, type CheckersTable, type Step } from '../shared/checkers.ts';
import { BLACK } from '../shared/chess.ts';
import { Board, type Man } from './board.ts';
import { h, svg } from './dom.ts';

/** Шашка сверху и чуть сбоку, чтобы было видно её толщину. Краски те же, что у шахматных фигур. */
const DISC = `<ellipse cx="24" cy="41.6" rx="18.4" ry="3.4" fill="#3a2a20" opacity=".17"/><path d="M6.6 22v6.2c0 8.2 7.8 14.4 17.4 14.4s17.4-6.2 17.4-14.4V22z" fill="var(--pd)" stroke="var(--ps)" stroke-width="2" stroke-linejoin="round"/><path d="M12 35.4v4M18 38.2v4M24 39.2v4M30 38.2v4M36 35.4v4" stroke="var(--ps)" stroke-width="1.5" opacity=".34"/><ellipse cx="24" cy="21.6" rx="17.4" ry="15.2" fill="var(--pf)" stroke="var(--ps)" stroke-width="2"/><ellipse cx="24" cy="21.6" rx="12.2" ry="10.4" fill="none" stroke="var(--pd)" stroke-width="2.6"/><path d="M10 17.6c1.6-4 5.4-7 10-8" fill="none" stroke="var(--pl)" stroke-width="2.2" stroke-linecap="round"/>`;
const FACE = ['', '<ellipse cx="24" cy="21.6" rx="6" ry="5" fill="none" stroke="var(--pd)" stroke-width="2.4"/>',
  '<path d="M14.6 27.6l-2-11.4 6.2 4.4L24 12.2l5.2 8.4 6.2-4.4-2 11.4c-5.6 2-13.2 2-18.8 0z" fill="#f8cb52" stroke="#96621c" stroke-width="1.9" stroke-linejoin="round"/><path d="M16.6 25.4c4.6 1.3 10.2 1.3 14.8 0" fill="none" stroke="#d99a2b" stroke-width="1.8" stroke-linecap="round"/><g fill="#fff3c4" stroke="#96621c" stroke-width="1.5"><circle cx="12.4" cy="15.4" r="2"/><circle cx="24" cy="11.2" r="2.2"/><circle cx="35.6" cy="15.4" r="2"/></g>'];
/** Шашка или дамка картинкой. */
export const disc = (p: number, size: number) => { const el = svg(DISC + FACE[p & 7], size, 48); el.classList.add(p & BLACK ? 'black' : 'white'); return el; };
const DRAWN: Record<string, string> = { three: 'Одно и то же положение на доске в третий раз. Ничья.', quiet: 'Давно ходят одни дамки, и никто никого не побил. Ничья.' };
/** Сколько миллисекунд длится один прыжок. */
const HOP = 190;

export class Draughts extends Board<CheckersTable> {
  protected phrases = ['Твой ход', 'Красиво!', 'Думаю…', 'Ой!', 'Спасибо!', 'Ещё раз?'];
  private s: CheckersStory = tale('');                                    // партия на доске
  private all: Step[] = [];                                               // все ходы того, чья очередь
  private can: Step[] = [];                                               // что ещё может выбранная шашка
  private way: number[] = [];                                             // где она стояла и куда уже прыгнула в этом бою

  /** Бьёт несколько раз подряд: едет дольше. */
  get flight() { return Math.max(super.flight, HOP * ((this.s.last?.path.length ?? 1) - 1) + 60); }

  // ------------------------------------------------------------ что изменилось
  protected play(moves: string) { this.s = tale(moves); this.all = this.s.c.legal(); return this.s.c; }
  protected dress(p: number): [HTMLElement, string] { return [disc(p, 48), (p & 7) === DAME ? 'd' : 'm']; }
  protected grown(was: number, now: number) { return (was & 7) === MAN && (now & 7) === DAME; }
  protected sound() { const { last } = this.s, { snd } = this.app; if (!last?.prey.length) { snd.play('place'); return; } for (let i = this.done; i < last.prey.length; i++) setTimeout(() => snd.play('pick'), (i - this.done) * HOP); }
  /** Сколько прыжков нынешнего боя уже показано: свои прыжки игрок делает сам. */
  private get done() { const { last } = this.s, { way } = this; return last && way.length > 1 && way.every((k, i) => last.path[i] === k) ? way.length - 1 : 0; }
  /** Бьёт несколько раз подряд: видно каждый прыжок. Бой по кругу кончается там же, где начался, поэтому смотрим на путь. */
  protected ride() {
    const { last, king } = this.s, { done } = this, stops = last?.path.slice(done) ?? [], m = this.men.get(stops.at(-1) ?? -1);
    if (!m || stops.length < 3) return;
    m.el.animate(stops.map(k => ({ translate: this.place(k), easing: 'cubic-bezier(.35, 0, .3, 1)' })), HOP * (stops.length - 1));
    if (king <= done) return;                                               // корона появляется, когда шашка доехала до края
    m.el.replaceChildren(disc(m.p - DAME + MAN, 48)); setTimeout(() => { if ((m.p & 7) === DAME) m.el.replaceChildren(disc(m.p, 48)); }, HOP * (king - done));
  }
  /** Побитые исчезают по очереди, когда через них прыгнули. */
  protected bury(m: Man, i: number) {
    const k = (this.s.last?.prey.indexOf(i) ?? 0) - this.done, wait = Math.max(0, k) * HOP + (k < 0 ? 0 : 70);
    setTimeout(() => m.el.classList.add('gone'), wait); setTimeout(() => m.el.remove(), wait + 260);
  }
  /** Последний ход, кому надо бить, сколько съедено и запись ходов сбоку. */
  protected record() {
    const { last, loot, notes } = this.s, white = this.flip ? 1 : 0, must = this.myTurn && this.all[0]?.prey.length ? new Set(this.all.map(m => m.path[0])) : null;
    this.sq.forEach((el, i) => { el.classList.toggle('last', !!last?.path.includes(i)); el.classList.toggle('must', !!must?.has(i)); });
    this.loot.forEach((el, k) => { const me = k ? 1 - white : white, n = loot[me]; el.replaceChildren(...(n ? [disc(MAN + (me ? 0 : BLACK), 22), h('b', {}, `съедено: ${n}`)] : [])); });
    this.list.replaceChildren(...notes.map((n, i) => i % 2 ? h('span', {}, n) : h('span', { 'data-n': `${i / 2 + 1}.` }, n))); this.list.scrollTop = 1e6;
  }
  protected show(t: CheckersTable, was: CheckersTable | null, fresh: boolean) { super.show(t, was, fresh); if (this.way.length < 2) this.record(); }      // друг сел за стол, и теперь ход мой: обводим
  protected ending(t: CheckersTable) { return t.end === 'beat' ? 'Все шашки съедены!' : t.end === 'stuck' ? t.winner === this.games.me?.side ? 'Сопернику некуда ходить!' : 'Твоим шашкам больше некуда ходить.' : DRAWN[t.end] ?? 'Ничья.'; }
  protected talk(t: CheckersTable, mine: boolean, name: string): [string, string] {
    if (!mine) return t.ivan ? ['think', 'Дай подумать…'] : ['smile', `Сейчас ходит ${name}.`];
    if (this.way.length > 1) return ['happy', 'Бей дальше! Точки показывают, куда прыгнуть.'];
    if (this.all[0]?.prey.length) return ['wow', 'Надо бить! Шашки, которые могут, обведены.'];
    return ['smile', this.s.notes.length < 4 ? 'Твой ход. Нажми на шашку, свою или чужую, и увидишь её ходы.' : 'Твой ход.'];
  }

  // ------------------------------------------------------------ ходы
  protected choose(i: number) {
    const { way } = this, begun = way.length > 1, m = begun && this.men.get(way[0]);
    if (begun) for (const q of this.men.values()) q.el.classList.remove('eaten');
    if (m) { this.put(m.el, way[0]); this.wear(m, this.s.c.board[way[0]]); }                    // бой не закончили: шашка возвращается туда, где стояла, и такой, какой была
    this.sel = i; this.way = i < 0 ? [] : [i]; this.can = i < 0 ? [] : this.all.filter(q => q.path[0] === i); this.dots();
    if (begun && this.sent === null) this.advise();
  }
  protected undo() { if (this.way.length < 2) return false; this.choose(-1); return true; }
  /** Куда можно прыгнуть сейчас и где бой может кончиться. А у чужой шашки все её остановки и те, кого она побьёт. Если ей стоять, потому что бить обязана другая, обведена та, другая. */
  protected dots() {
    const { way, eyed } = this, all = eyed < 0 ? [] : this.flip === (this.s.c.turn === BLACK) ? this.s.c.threats() : this.all, foe = all.filter(m => m.path[0] === eyed);
    const at = eyed < 0 ? way.at(-1) ?? -1 : eyed, goes = new Set(foe.flatMap(m => m.path.slice(1))), prey = new Set(foe.flatMap(m => m.prey)), due = new Set(foe.length ? [] : all.filter(m => m.prey.length).map(m => m.path[0]));
    this.e!.field.classList.toggle('hopping', way.length > 1); this.e!.field.classList.toggle('foe', eyed >= 0);
    this.sq.forEach((el, j) => { el.classList.toggle('sel', j === at); el.classList.toggle('can', eyed < 0 ? this.fits(j) : goes.has(j)); el.classList.toggle('prey', prey.has(j)); el.classList.toggle('due', due.has(j)); el.classList.remove('aim'); });
  }
  protected stand(i: number) { return this.way[0] === i ? this.way.at(-1)! : i; }
  protected fits(i: number) { const { way } = this, n = way.length; return this.can.some(m => m.path[n] === i || m.path.at(-1) === i && (n > 1 || i !== way[0])); }
  protected go(b: number, dropped = false): boolean {
    if (!this.fits(b)) return false;
    // нажали на клетку, где бой кончается, а путей туда несколько: берём тот, на котором побьёт больше
    const n = this.way.length, step = this.can.filter(m => m.path[n] === b), list = step.length ? step : this.can.filter(m => m.path.at(-1) === b).sort((x, y) => y.prey.length - x.prey.length);
    // дальше выбирать не из чего: шашка допрыгает сама
    if (!step.length || list.length === 1) {
      if (dropped && list[0].path.length > 2) { this.way = step.length ? [...this.way, b] : list[0].path; this.app.snd.play('pick'); }      // досюда её донесли рукой: второй раз этот путь не показываем
      this.send(stepWord(list[0])); if (dropped) this.land(list[0].path.at(-1)!); return true;
    }
    const m = this.men.get(this.sel)!; this.way.push(b); this.can = list; this.put(m.el, b); if ((m.p & 7) === MAN && crown(b, m.p & BLACK)) this.wear(m, m.p - MAN + DAME);
    this.men.get(list[0].prey[n - 1])?.el.classList.add('eaten');
    this.app.snd.play('pick'); this.dots(); this.advise(); return true;
  }
  protected refuse(i: number) {
    if (!this.all[0]?.prey.length || this.all.some(m => m.path[0] === i)) return false;
    this.choose(-1); this.nudge(); for (const el of this.sq) if (el?.classList.contains('must')) el.animate([{ scale: 1 }, { scale: 1.1 }, { scale: 1 }], 320); return true;
  }
}
