// Шахматная доска: фигуры ходят по нажатию или перетаскиванием, точки показывают, куда можно пойти. Всё, что вокруг доски, рисует desk.ts.
import { BLACK, from, LEVELS, mover, nameOf, PAWN, story, to, turned, word, WORTH, type ChessTable, type Level, type Story } from '../shared/chess.ts';
import { over, took, type Seat } from '../shared/table.ts';
import { portrait } from './assets.ts';
import { clock, Desk } from './desk.ts';
import { h, svg, type Kid } from './dom.ts';
import { PIECES } from './pieces.ts';

const BACK = '<path d="M14.5 9L6 17.5l8.5 8.5M7 17.5h16.5a9 9 0 0 1 0 18H15" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>';
const EVEN = '<path d="M9 15h22M9 25h22" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>';
/** Фигура картинкой. */
export const figure = (p: number, size: number) => { const el = svg(PIECES[p & 7], size, 48); el.classList.add(p & BLACK ? 'black' : 'white'); return el; };
/** Чем кончилась ничья. */
const DRAWN: Record<string, string> = { stale: 'Пат: ходить некуда, а шаха нет. Ничья.', three: 'Одно и то же положение на доске в третий раз. Ничья.', fifty: 'Полсотни ходов без взятий и ходов пешками. Ничья.', few: 'Фигур для мата ни у кого не осталось. Ничья.', agreed: 'Согласились на ничью.' };

interface Man { el: HTMLElement; p: number }
interface Drag { id: number; i: number; m: Man; x: number; y: number; on: boolean; again: boolean; over: number }

export class Chessboard extends Desk<ChessTable> {
  protected phrases = ['Твой ход', 'Красиво!', 'Думаю…', 'Ой!', 'Спасибо!', 'Ещё раз?'];
  private sq: HTMLElement[] = []; private men = new Map<number, Man>();
  private s: Story = story(''); private drawn: string | null = null;      // партия на доске и её ходы
  private sent: string | null = null;                                     // ходы вместе с моим, на который сервер ещё не ответил
  private flip = false;                                                   // играю чёрными: доска повёрнута ко мне
  private sel = -1; private can: number[] = [];                           // выбранная фигура и куда она может пойти
  private drag: Drag | null = null; private down = -1;
  private level: Level = 0;                                               // как играть Ивану в следующей партии
  private promo!: HTMLElement; private list!: HTMLElement; private loot!: [HTMLElement, HTMLElement]; private back!: HTMLButtonElement; private draw!: HTMLButtonElement;

  // ------------------------------------------------------------ разметка
  protected build() {
    const e = this.e!, small = (pic: string, name: string, what: string) => h('button', { class: 'btn small gray', type: 'button', onclick: () => { this.app.snd.play('click'); this.games.act('ask', { what }); } }, svg(pic, 22, 40), h('span', {}, name));
    this.sq = []; this.men.clear(); this.drawn = this.sent = null; this.sel = -1; this.can = []; this.drag = null;
    this.promo = h('div', { class: 'promo', hidden: true }); this.list = h('div', { class: 'moves' });
    this.loot = [h('div', { class: 'loot' }), h('div', { class: 'loot' })]; this.mine.el.append(this.loot[0]); this.pal.el.append(this.loot[1]);
    e.tools.className = 'asks'; e.tools.append(this.back = small(BACK, 'Вернуть ход', 'back'), this.draw = small(EVEN, 'Ничья', 'draw'));
    e.stat.append(e.time); e.mate.after(this.list, e.talk);
    this.wire(e.field);
  }
  protected fit() {
    const { board, field } = this.e!, c = Math.max(20, Math.min(92, Math.floor(Math.min(board.clientWidth, board.clientHeight) / 8 - 1)));
    field.style.setProperty('--c', `${c}px`);
  }
  /** Пустая доска, повёрнутая к игроку его стороной. */
  private lay() {
    const { field } = this.e!, kids: HTMLElement[] = [];
    this.men.clear(); this.sq = []; this.drawn = null; this.choose(-1);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const i = this.flip ? (7 - y) * 16 + 7 - x : y * 16 + x, name = nameOf(i);
      kids.push(this.sq[i] = h('div', { class: 'sq' + ((x + y) % 2 ? ' dark' : ''), 'data-at': name, 'data-row': x ? null : name[1], 'data-col': y === 7 ? name[0] : null }));
    }
    field.replaceChildren(...kids, this.promo); this.promo.hidden = true; this.fit();
  }
  private spot(i: number): [number, number] { const x = i & 7, y = i >> 4; return this.flip ? [7 - x, 7 - y] : [x, y]; }
  /** Место фигуры в долях её размера: когда доска меняет размер, фигуры не разъезжаются. */
  private put(el: HTMLElement, i: number) { const [x, y] = this.spot(i); el.style.translate = `${x * 100}% ${y * 100}%`; }

  // ------------------------------------------------------------ что изменилось
  protected show(t: ChessTable, was: ChessTable | null, fresh: boolean) {
    const e = this.e!, { me, pal } = this.games, flip = t.white !== me?.side, { snd } = this.app;
    if (fresh || flip !== this.flip || !this.sq.length) { this.flip = flip; this.sent = null; this.lay(); if (fresh && was) snd.play('open'); }
    if (this.sent !== null && (t.moves === this.sent || !this.sent.startsWith(t.moves))) this.sent = null;             // сервер ответил
    this.paint(this.sent ?? t.moves);
    e.root.classList.toggle('solo', !!t.ivan); e.root.classList.toggle('alone', !pal && !t.ivan);
    if (t.ivan) { this.pal.el.hidden = false; e.empty.hidden = true; this.ivan(t.ivan); } else if (this.pal.look === 'ivan') this.pal.look = '';
    const mine = this.myTurn, n = t.moves ? t.moves.split(' ').length : 0;
    this.mine.el.classList.toggle('turn', t.phase !== 'over' && mover(t) === me?.side); this.pal.el.classList.toggle('turn', t.phase !== 'over' && mover(t) !== me?.side);
    this.back.disabled = t.phase !== 'play' || n < (mine ? 2 : 1) || !!t.ask; this.draw.disabled = t.phase !== 'play' || !pal || !!t.ask;
    if (t.phase === 'over' && (fresh || was!.phase !== 'over')) {
      this.choose(-1); this.level = t.ivan; const won = t.winner === me?.side;
      if (!fresh) { setTimeout(() => snd.play(won ? 'level' : t.winner ? 'helper_off' : 'quest'), 420); if (won) this.cheer(); }
    }
    if (t.ask && t.ask.side !== me?.side && (!was?.ask || was.ask.what !== t.ask.what)) { snd.play('quest'); this.unchat(); }
    this.offer(t);
  }
  /** Иван сидит напротив, когда играет сам. */
  private ivan(level: Level) {
    const c = this.pal, thinks = !over(this.t!) && mover(this.t!) !== this.games.me?.side;
    c.name.textContent = 'Иван'; c.el.classList.remove('off'); c.el.dataset.side = this.games.me?.side === 'a' ? 'b' : 'a';
    c.note.replaceChildren(...(thinks ? ['думает…'] : [h('span', { class: 'long' }, 'уровень'), `«${LEVELS[level - 1].name}»`]));
    if (c.look !== 'ivan') { c.look = 'ivan'; this.portrait(c.mug); }
  }
  portrait(c: HTMLCanvasElement) { portrait(this.app.art, c, 'ivan_face_smile', null, r => [r.s[0] * .06, 0, r.s[0] * .88, r.s[0] * .88]).catch(() => {}); }
  protected note(s: Seat, me: boolean): Kid[] { const t = this.t!; return [!me && t.phase === 'play' && mover(t) === s.side ? 'думает…' : t.white === s.side ? 'белые' : 'чёрные']; }
  /** Доска после этих ходов. Фигуры переезжают со старых клеток на новые, съеденные исчезают. */
  private paint(moves: string, quiet = false) {
    if (this.drawn === moves) return;
    this.letGo();                                                          // ход вернули, пока фигуру держали в руке
    const first = this.drawn === null, more = !first && moves.length > this.drawn!.length, s = this.s = story(moves), { board } = s.c, field = this.e!.field;
    const spare = [...this.men].filter(([i, m]) => board[i] !== m.p), need: number[] = [];
    for (let i = 0; i < 128; i++) if (!(i & 0x88) && board[i] && this.men.get(i)?.p !== board[i]) need.push(i);
    for (const [i] of spare) this.men.delete(i);
    const take = (i: number, fits: (p: number) => boolean) => {
      let k = -1, near = 1e9; spare.forEach(([j, m], n) => { const d = Math.hypot((i & 7) - (j & 7), (i >> 4) - (j >> 4)); if (fits(m.p) && d < near) { near = d; k = n; } });
      return k < 0 ? null : spare.splice(k, 1)[0][1];
    };
    const got = new Map<number, Man>();
    for (const i of need) { const m = take(i, p => p === board[i]); if (m) got.set(i, m); }
    for (const i of need) {
      const p = board[i]; let m = got.get(i) ?? take(i, q => (q & BLACK) === (p & BLACK) && ((q & 7) === PAWN || (p & 7) === PAWN));      // пешка дошла до края, или это превращение вернули назад
      if (!m) { m = { el: h('div', { class: 'man' }), p: 0 }; field.append(m.el); this.put(m.el, i); }
      if (m.p !== p) { m.p = p; m.el.dataset.p = 'pnbrqk'[(p & 7) - 1]; m.el.replaceChildren(figure(p, 48)); }
      this.men.set(i, m); this.put(m.el, i);
    }
    for (const [, m] of spare) { m.el.classList.add('gone'); setTimeout(() => m.el.remove(), 260); }
    this.drawn = moves;
    if (more && !quiet) this.sound();
    this.choose(-1); this.marks(); this.record();
  }
  private sound() { const { notes, c } = this.s, last = notes.at(-1) ?? '', { snd } = this.app; snd.play(last.includes('x') ? 'pick' : 'place'); if (c.check) setTimeout(() => snd.play('notify', .7), 120); }
  /** Последний ход и король под шахом. */
  private marks() {
    const { c, last } = this.s, king = c.check ? c.kings[c.turn >> 3] : -1;
    this.sq.forEach((el, i) => { el.classList.toggle('last', !!last && (from(last) === i || to(last) === i)); el.classList.toggle('shah', i === king); });
  }
  /** Кто что съел, на сколько он впереди, и запись ходов сбоку. */
  private record() {
    const { loot, notes, c } = this.s, worth = [0, 0], white = this.flip ? 1 : 0;
    for (const p of c.board) if (p) worth[p >> 3] += WORTH[p & 7];         // считаем по доске: пешка могла стать ферзём
    this.loot.forEach((el, k) => { const me = k ? 1 - white : white, more = worth[me] - worth[1 - me]; el.replaceChildren(...loot[me].map((t, i, all) => { const f = figure(t + (me ? 0 : BLACK), 20); if (i && all[i - 1] !== t) f.classList.add('next'); return f; }), ...(more > 0 ? [h('b', {}, `+${more}`)] : [])); });
    this.list.replaceChildren(...notes.map((n, i) => i % 2 ? h('span', {}, n) : h('span', { 'data-n': `${i / 2 + 1}.` }, n))); this.list.scrollTop = 1e6;
  }
  /** Под словами Ивана: ответить на просьбу, выбрать соперника или сыграть ещё. */
  private offer(t: ChessTable) {
    const { again } = this.e!, { me, pal } = this.games, asked = t.phase === 'play' && t.ask && t.ask.side !== me?.side, key = [t.phase, t.round, !!pal, t.ivan, this.level, !!t.calls.length, asked && t.ask!.what + t.moves.length].join(), reply = (yes: boolean) => ({ yes, what: t.ask?.what, n: t.moves ? t.moves.split(' ').length : 0 });
    if (again.dataset.key === key) return;
    again.dataset.key = key;
    const press = (text: string, act: string, more: object = {}, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onclick: () => { this.app.snd.play('click'); this.games.act(act, more); } }, text);
    const kids = asked ? [h('div', { class: 'yes' }, press('Хорошо', 'answer', reply(true)), press('Нет', 'answer', reply(false), 'gray'))]
      : pal ? t.phase === 'over' ? [press('Ещё раз', 'again')] : []
      : t.ivan ? t.phase === 'over' ? [this.games.levels(this.level, k => { this.level = k; this.offer(t); }), press('Ещё раз', 'again', { ivan: this.level })] : []
      : t.calls.length ? [] : [this.games.levels(0, ivan => this.games.act('again', { ivan }))];          // пока друга ждём, с Иваном не садимся: приглашение бы пропало
    again.hidden = !kids.length; again.replaceChildren(...kids);
  }
  protected parting(t: ChessTable): [string, string, () => void] {
    const { pal } = this.games;
    if (t.phase === 'play' && (t.ivan || pal && pal.state !== 'off')) return ['Сдаться', 'Точно сдаться?', () => { this.games.act('resign'); }];
    return ['Выйти', t.phase === 'play' ? 'Точно выйти?' : '', () => { this.games.quit(); }];
  }
  protected words(t: ChessTable, me?: Seat, pal?: Seat): [string, string] {
    const { c } = this.s, mine = mover(t) === me?.side, name = pal?.login ?? (t.ivan ? 'Иван' : 'Друг'), { prize } = this.games, more = pal ? 'Сыграете ещё?' : t.ivan ? 'Сыграем ещё?' : 'Сыграем со мной? Выбери уровень.', tail = pal ? '' : ` ${more}`, time = clock(took(t));
    if (t.phase === 'over') {
      if (t.end === 'left') return t.winner ? ['happy', `${name} уходит из игры, победа твоя! ${prize}${tail}`] : ['smile', `Друг ушёл, и партия осталась недоигранной. ${more}`];
      if (!t.winner) return ['smile', `${DRAWN[t.end] ?? 'Ничья.'} ${more}`];
      if (t.winner === me?.side) return ['happy', t.end === 'mate' ? `Мат! Победа за ${time}. ${prize}${tail}` : `${name} сдаётся. Победа за ${time}! ${prize}${tail}`];
      return t.end === 'mate' ? ['sad', pal ? `Мат. Эту партию выигрывает ${name}. ${more}` : `Мат! Хорошая была партия. ${more}`] : ['smile', `Бывает! ${more}`];
    }
    if (t.ask) return t.ask.side === me?.side ? ['smile', `Жду, что ответит ${name}.`] : ['think', t.ask.what === 'draw' ? `${name} предлагает ничью. Согласимся?` : `${name} просит вернуть ход. Разрешим?`];
    if (!pal && !t.ivan) return t.calls.length ? ['smile', `Зову! ${t.white !== me?.side ? 'Первыми ходят белые, это друг.' : mine ? 'Твои фигуры белые: можно уже сделать первый ход.' : 'Первый ход сделан, ждём друга.'}`] : ['smile', 'Позови друга или сыграй со мной: выбери уровень.'];
    if (!mine) return t.ivan ? ['think', c.check ? 'Ого, шах! Дай подумать…' : 'Дай подумать…'] : ['smile', c.check ? `Шах! Посмотрим, как спасётся ${name}.` : `Сейчас ходит ${name}.`];
    if (!this.promo.hidden) return ['happy', 'Пешка дошла до края! Выбери, кем она станет.'];
    if (c.check) return ['wow', 'Шах! Спасай короля: уведи его, загороди или съешь того, кто нападает.'];
    return ['smile', c.plies < 4 ? 'Твой ход. Нажми на фигуру, и точки покажут, куда она может пойти.' : 'Твой ход.'];
  }

  // ------------------------------------------------------------ ходы
  /** Сейчас могу пойти я. */
  private get myTurn() { const { t } = this; return !!t && t.phase !== 'over' && this.sent === null && mover(t) === this.games.me?.side && (!!this.games.pal || !!t.ivan || t.calls.length > 0 || t.phase === 'play'); }
  /** Выбирает фигуру и показывает её ходы. */
  private choose(i: number) {
    const { promo } = this, open = !promo.hidden, m = open && this.men.get(this.sel);
    if (open) promo.hidden = true;
    if (m) this.put(m.el, this.sel);                                       // пешка уже стояла на краю, а кем ей стать, так и не выбрали
    this.sel = i; this.can = i < 0 ? [] : this.s.c.legal().filter(m => from(m) === i);
    this.sq.forEach((el, j) => { el.classList.toggle('sel', j === i); el.classList.toggle('can', this.can.some(m => to(m) === j)); el.classList.toggle('prey', !!this.s.c.board[j]); el.classList.remove('aim'); });
    if (open) this.advise();
  }
  /** Ходит выбранной фигурой на клетку b, если так можно. */
  private go(b: number, dropped = false): boolean {
    const list = this.can.filter(m => to(m) === b); if (!list.length) return false;
    if (turned(list[0])) { this.become(list, dropped); return true; }
    this.move(list[0], dropped); return true;
  }
  private move(m: number, dropped = false) {
    const t = this.t!, moves = `${t.moves} ${word(m)}`.trim();
    this.sent = moves; this.paint(moves); if (dropped) this.men.get(to(m))?.el.animate([{ scale: 1.12 }, { scale: 1 }], 140);
    this.games.act('move', { m: word(m), n: t.moves ? t.moves.split(' ').length : 0 }).finally(() => { if (this.sent === moves) { this.sent = null; if (this.e && this.t) this.paint(this.t.moves, true); } });
  }
  /** Пешка дошла до края: кем она станет. */
  private become(list: number[], dropped: boolean) {
    const { promo } = this, i = from(list[0]), me = this.s.c.turn, [x, y] = this.spot(to(list[0])), m = this.men.get(i);
    promo.style.setProperty('--x', String(Math.min(4, Math.max(0, x - 1.5)))); promo.classList.toggle('low', y > 3);
    promo.replaceChildren(...list.map(q => h('button', { type: 'button', 'aria-label': ['', '', 'Конь', 'Слон', 'Ладья', 'Ферзь'][turned(q)], onclick: () => { promo.hidden = true; this.move(q); } }, figure(turned(q) + me, 48))));
    promo.hidden = false; if (dropped && m) this.put(m.el, to(list[0])); this.advise();
  }
  /** Фигуру отпустили: она встаёт на свою клетку, а если ей можно пойти, поедет дальше оттуда, где была. */
  private letGo() {
    const d = this.drag; if (!d) return;
    this.drag = null; d.m.el.classList.remove('held', 'big'); if (d.over >= 0) this.sq[d.over]?.classList.remove('aim');
    if (d.on) this.put(d.m.el, d.i);
  }
  private at(q: PointerEvent): number {
    const f = this.e!.field, r = f.getBoundingClientRect(), c = f.clientWidth / 8, x = Math.floor((q.clientX - r.left - f.clientLeft) / c), y = Math.floor((q.clientY - r.top - f.clientTop) / c);
    return x < 0 || y < 0 || x > 7 || y > 7 ? -1 : this.flip ? (7 - y) * 16 + 7 - x : y * 16 + x;
  }
  private wire(f: HTMLElement) {
    f.addEventListener('pointerdown', q => {
      if (q.button || this.drag || promoted(q)) return;
      this.hushed(); const i = this.at(q), p = i < 0 ? 0 : this.s.c.board[i];
      this.down = i;
      if (!this.promo.hidden) { this.choose(-1); this.down = -1; return; }
      if (!this.myTurn) { if (!over(this.t!)) this.e!.words.animate([{ scale: 1 }, { scale: 1.05 }, { scale: 1 }], 260); this.down = -1; return; }
      const m = this.men.get(i); if (!p || !m || (p & BLACK) !== this.s.c.turn) return;
      const again = this.sel === i; if (!again) this.choose(i);
      this.drag = { id: q.pointerId, i, m, x: q.clientX, y: q.clientY, on: false, again, over: -1 };
      try { f.setPointerCapture(q.pointerId); } catch { /* палец уже подняли */ }
    });
    f.addEventListener('pointermove', q => {
      const d = this.drag; if (!d || q.pointerId !== d.id) return;
      const { el } = d.m;
      if (!d.on) { if (Math.hypot(q.clientX - d.x, q.clientY - d.y) < (q.pointerType === 'mouse' ? 4 : 9)) return; d.on = true; el.classList.add('held'); el.classList.toggle('big', q.pointerType !== 'mouse'); }
      const r = f.getBoundingClientRect(), c = f.clientWidth / 8, j = this.at(q);
      el.style.translate = `${q.clientX - r.left - f.clientLeft - c / 2}px ${q.clientY - r.top - f.clientTop - c / 2}px`;
      if (j !== d.over) { if (d.over >= 0) this.sq[d.over].classList.remove('aim'); d.over = j; if (j >= 0 && this.can.some(k => to(k) === j)) this.sq[j].classList.add('aim'); }
    });
    const end = (q: PointerEvent, ok: boolean) => {
      const d = this.drag, i = this.at(q), { down } = this;
      if (q.button > 0 || d && q.pointerId !== d.id) return;
      this.down = -1;
      if (d) { this.letGo(); if (d.on) { if (ok && i >= 0) this.go(i, true); } else if (ok && d.again) this.choose(-1); }
      else if (ok && down >= 0 && i === down && this.sel >= 0 && !this.go(i)) this.choose(-1);
    };
    const promoted = (q: Event) => this.promo.contains(q.target as Node);
    f.addEventListener('pointerup', q => end(q, true)); f.addEventListener('pointercancel', q => end(q, false));
    // после касания браузер сам нажимает на то, что оказалось под пальцем, а там уже открылся выбор фигуры. Доске хватает своих касаний
    f.addEventListener('touchstart', q => { if (q.cancelable && !promoted(q)) q.preventDefault(); }, { passive: false });
    f.addEventListener('touchend', q => { if (!promoted(q) && document.activeElement instanceof HTMLInputElement) document.activeElement.blur(); });
  }
}
