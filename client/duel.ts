// Партия, где ходят по очереди, на экране: общее у шахмат, шашек и крестиков-ноликов. Место Ивана, чей ход, просьбы о ничьей и о возврате хода, «Ещё раз» и слова Ивана. Доску рисует board.ts, а поле для крестиков-ноликов xo.ts.
import { LEVELS, mover, plies, type Level } from '../shared/duel.ts';
import type { DuelTable } from '../shared/duels.ts';
import { over, took, type Seat } from '../shared/table.ts';
import { portrait } from './assets.ts';
import { clock, Desk } from './desk.ts';
import { h, svg, type Kid } from './dom.ts';

const BACK = '<path d="M14.5 9L6 17.5l8.5 8.5M7 17.5h16.5a9 9 0 0 1 0 18H15" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>';
const EVEN = '<path d="M9 15h22M9 25h22" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>';
/** Кто чем играет: сначала тот, кто ходит первым. are - «твои фигуры белые», by - «играешь белыми». */
export const ROLES = { chess: { are: ['белые', 'чёрные'], by: ['белыми', 'чёрными'] }, checkers: { are: ['белые', 'чёрные'], by: ['белыми', 'чёрными'] }, xo: { are: ['крестики', 'нолики'], by: ['крестиками', 'ноликами'] } };

export abstract class Duel<T extends DuelTable> extends Desk<T> {
  protected drawn: string | null = null;                                  // какие ходы уже на поле
  protected sent: string | null = null;                                   // ходы вместе с моим, на который сервер ещё не ответил
  private back!: HTMLButtonElement; private draw!: HTMLButtonElement;
  private level: Level = 0;                                               // как играть Ивану в следующей партии

  // ------------------------------------------------------------ что у каждой игры своё
  /** Пустое поле для новой партии. */
  protected abstract lay(t: T): void;
  /** Поле после этих ходов. quiet - без звука. */
  protected abstract paint(moves: string, quiet?: boolean): void;
  /** Чем кончилась партия, если её доиграли: «Мат!» или почему ничья. */
  protected abstract ending(t: T): string;
  /** Что говорит Иван посреди партии. mine - ход мой, name - кто играет против меня. */
  protected abstract talk(t: T, mine: boolean, name: string): [string, string];
  /** Что ещё выбрать рядом с кнопкой «Ещё раз». */
  protected choice(_t: T): Kid { return null; }
  /** Пора разложить поле заново, хотя партия та же. */
  protected stale(_t: T) { return false; }
  /** Партия окончена или началась: выбранную фигуру отпускаем. */
  protected drop() {}
  /** Ход начат, но ещё не сделан: отменяет его. Отвечает, было ли что отменять. */
  protected undo() { return false; }

  get flight() { return 240; }

  // ------------------------------------------------------------ разметка
  protected build() {
    const e = this.e!, small = (pic: string, name: string, what: string) => h('button', { class: 'btn small gray', type: 'button', onclick: () => { this.app.snd.play('click'); if (what !== 'back' || !this.undo()) this.games.act('ask', { what }); } }, svg(pic, 22, 40), h('span', {}, name));
    this.drawn = this.sent = null; e.root.classList.add('duel');
    e.tools.className = 'asks'; e.tools.append(this.back = small(BACK, 'Вернуть ход', 'back'), this.draw = small(EVEN, 'Ничья', 'draw'));
    e.stat.append(e.time); e.mate.after(e.talk);
  }

  // ------------------------------------------------------------ что изменилось
  protected show(t: T, was: T | null, fresh: boolean) {
    const e = this.e!, { me, pal } = this.games, { snd } = this.app;
    if (fresh || this.stale(t)) { this.sent = null; this.lay(t); if (fresh && was) snd.play('open'); }
    if (this.sent !== null && (t.moves === this.sent || !this.sent.startsWith(t.moves))) this.sent = null;             // сервер ответил
    this.paint(this.sent ?? t.moves);
    e.root.classList.toggle('solo', !!t.ivan); e.root.classList.toggle('alone', !pal && !t.ivan);
    if (t.ivan) { this.pal.el.hidden = false; e.empty.hidden = true; this.ivan(t); } else if (this.pal.look === 'ivan') this.pal.look = '';
    const mine = this.myTurn;
    this.lamp(t);
    this.back.disabled = t.phase !== 'play' || plies(t.moves) < (mine ? 2 : 1) || !!t.ask; this.draw.disabled = t.phase !== 'play' || !pal || !!t.ask;
    if (over(t) && (fresh || !over(was!))) {
      this.drop(); this.level = t.ivan; const won = t.winner === me?.side;
      if (!fresh) { setTimeout(() => snd.play(won ? 'level' : t.winner ? 'helper_off' : 'quest'), 420); if (won) this.cheer(); }
    }
    if (t.ask && t.ask.side !== me?.side && (!was?.ask || was.ask.what !== t.ask.what)) { snd.play('quest'); this.unchat(); }
    this.offer(t);
  }
  /** Чей ход, видно по зелёной рамке: у того, кто ходит, и вокруг поля, если это я. Мой ход сделан, а сервер ещё не ответил - рамка уже у соперника. */
  private lamp(t: T) {
    const on = !over(t), mine = on && mover({ white: t.white, moves: this.sent ?? t.moves }) === this.games.me?.side;
    this.mine.el.classList.toggle('turn', mine); this.pal.el.classList.toggle('turn', on && !mine); this.e!.root.classList.toggle('turn', this.myTurn);
  }
  /** Иван сидит напротив, когда играет сам. */
  private ivan(t: T) {
    const c = this.pal, me = this.games.me?.side, thinks = !over(t) && mover(t) !== me;
    c.name.textContent = 'Иван'; c.el.classList.remove('off'); c.el.dataset.side = me === 'a' ? 'b' : 'a';
    c.note.replaceChildren(...(thinks ? ['думает…'] : [h('span', { class: 'long' }, 'уровень'), `«${LEVELS[t.ivan - 1]}»`]));
    if (c.look !== 'ivan') { c.look = 'ivan'; this.portrait(c.mug); }
  }
  portrait(c: HTMLCanvasElement) { portrait(this.app.art, c, 'ivan_face_smile', null, r => [r.s[0] * .06, 0, r.s[0] * .88, r.s[0] * .88]).catch(() => {}); }
  protected note(s: Seat, me: boolean): Kid[] { const t = this.t!; return [me && this.games.turn ? 'твой ход' : !me && t.phase === 'play' && mover(t) === s.side ? 'думает…' : ROLES[t.game].are[t.white === s.side ? 0 : 1]]; }
  /** Под словами Ивана: ответить на просьбу, выбрать соперника или сыграть ещё. */
  protected offer(t: T) {
    const { again } = this.e!, { me, pal } = this.games, { wish, level } = this, asked = t.phase === 'play' && t.ask && t.ask.side !== me?.side, key = JSON.stringify([t.phase, t.round, !!pal, t.ivan, !!t.calls.length, asked && t.ask!.what + plies(t.moves), level, wish]);
    if (again.dataset.key === key) return;
    again.dataset.key = key;
    const press = (text: string, act: string, more: object = {}, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onclick: () => { this.app.snd.play('click'); this.games.act(act, more); } }, text), reply = (yes: boolean) => ({ yes, what: t.ask?.what, n: plies(t.moves) });
    const kids = asked ? [h('div', { class: 'yes' }, press('Хорошо', 'answer', reply(true)), press('Нет', 'answer', reply(false), 'gray'))]
      : [(t.phase !== 'play' || !pal && !t.ivan) && this.choice(t), ...(pal ? [over(t) && press('Ещё раз', 'again', wish)]
        : t.ivan ? over(t) ? [this.games.levels(level, k => { this.level = k; this.offer(t); }), press('Ещё раз', 'again', { ...wish, ivan: level })] : []
        : t.calls.length ? [] : [this.games.levels(0, ivan => this.games.act('again', { ...wish, ivan }))])].filter(Boolean) as HTMLElement[];      // пока друга ждём, с Иваном не садимся: приглашение бы пропало
    again.hidden = !kids.length; again.replaceChildren(...kids);
  }
  protected parting(t: T): [string, string, () => void] {
    const { pal } = this.games;
    if (t.phase === 'play' && (t.ivan || pal && pal.state !== 'off')) return ['Сдаться', 'Точно сдаться?', () => { this.games.act('resign'); }];
    return ['Выйти', t.phase === 'play' ? 'Точно выйти?' : '', () => { this.games.quit(); }];
  }
  protected words(t: T, me?: Seat, pal?: Seat): [string, string] {
    const mine = mover(t) === me?.side, name = pal?.login ?? (t.ivan ? 'Иван' : 'Друг'), { prize } = this.games, more = pal ? 'Сыграете ещё?' : t.ivan ? 'Сыграем ещё?' : 'Сыграешь со мной? Выбери уровень.', tail = pal ? '' : ` ${more}`, time = clock(took(t)), { are, by } = ROLES[t.game];
    if (t.phase === 'over') {
      if (t.end === 'left') return t.winner ? ['happy', `${name} уходит из игры, победа твоя! ${prize}${tail}`] : ['smile', `Друг ушёл, и партия осталась недоигранной. ${more}`];
      if (!t.winner) return ['smile', `${t.end === 'agreed' ? 'Согласились на ничью.' : this.ending(t)} ${more}`];
      if (t.end === 'resign') return t.winner === me?.side ? ['happy', `${name} сдаётся. Победа за ${time}! ${prize}${tail}`] : ['smile', `Бывает! ${more}`];
      return t.winner === me?.side ? ['happy', `${this.ending(t)} Победа за ${time}. ${prize}${tail}`] : ['sad', `${this.ending(t)} ${t.ivan ? 'На этот раз победа за мной.' : `Эту партию выигрывает ${pal?.login ?? 'друг'}.`} ${more}`];
    }
    if (t.ask) return t.ask.side === me?.side ? ['smile', `Жду, что ответит ${name}.`] : ['think', t.ask.what === 'draw' ? `${name} предлагает ничью. Согласимся?` : `${name} просит вернуть ход. Разрешим?`];
    if (!pal && !t.ivan) return t.calls.length ? ['smile', `Зову! ${t.white !== me?.side ? `Первыми ходят ${are[0]}, это друг.` : mine ? `Ты играешь ${by[0]}: можно уже сделать первый ход.` : 'Первый ход сделан, ждём друга.'}`] : ['smile', 'Позови друга или сыграй со мной: выбери уровень.'];
    return this.talk(t, mine, name);
  }

  // ------------------------------------------------------------ ходы
  /** Сейчас могу пойти я. */
  protected get myTurn() { const { t } = this; return !!t && t.phase !== 'over' && this.sent === null && mover(t) === this.games.me?.side && (!!this.games.pal || !!t.ivan || t.calls.length > 0 || t.phase === 'play'); }
  /** Нажали на поле не в свой ход: вздрагивает тот, кого ждём, и подскакивают слова Ивана, где об этом написано. */
  protected nudge() { if (over(this.t!)) return; this.e!.words.animate([{ scale: 1 }, { scale: 1.05 }, { scale: 1 }], 260); if (!this.myTurn) this.shake(this.pal.el); }
  /** Мой ход виден сразу, не дожидаясь сервера. */
  protected send(text: string) {
    const t = this.t!, moves = `${t.moves} ${text}`.trim();
    this.sent = moves; this.paint(moves); this.lamp(t);
    this.games.act('move', { m: text, n: plies(t.moves) }).finally(() => { if (this.sent === moves) { this.sent = null; if (this.e && this.t) { this.paint(this.t.moves, true); this.lamp(this.t); this.advise(); } } });
  }
}
