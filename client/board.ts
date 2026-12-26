// Доска восемь на восемь, по которой ходят фигуры: общее у шахмат и шашек. Фигуру можно нажать, а потом нажать клетку, или перетащить, и точки показывают, куда она может пойти. На чужую фигуру можно нажать или навести мышь и увидеть то же самое. Правила и рисунки у каждой игры свои: chess.ts и checkers.ts.
import type { CheckersTable } from '../shared/checkers.ts';
import { BLACK, nameOf, type ChessTable } from '../shared/chess.ts';
import { over } from '../shared/table.ts';
import { h } from './dom.ts';
import { Duel } from './duel.ts';

export interface Man { el: HTMLElement; p: number }
interface Drag { id: number; i: number; m: Man; x: number; y: number; on: boolean; again: boolean; over: number }

export abstract class Board<T extends ChessTable | CheckersTable> extends Duel<T> {
  protected sq: HTMLElement[] = []; protected men = new Map<number, Man>();
  protected flip = false;                                                 // играю чёрными: доска повёрнута ко мне
  protected sel = -1;                                                     // выбранная фигура
  private foe = -1; private near = -1; private rest = 0;                  // чужая фигура, на которую нажали, и клетка под мышью
  protected list!: HTMLElement; protected loot!: [HTMLElement, HTMLElement];
  private turn = 0; private drag: Drag | null = null; private down = -1;

  // ------------------------------------------------------------ что у каждой игры своё
  /** Партия после этих ходов. Отвечает, что стоит на доске и чей ход. */
  protected abstract play(moves: string): { board: Uint8Array; turn: number };
  /** Фигура картинкой и буква, по которой её можно узнать. */
  protected abstract dress(p: number): [HTMLElement, string];
  /** Была одна фигура, стала другая: пешка дошла до края. */
  protected abstract grown(was: number, now: number): boolean;
  /** Выбирает фигуру на этой клетке и показывает её ходы. -1 - никакую. */
  protected abstract choose(i: number): void;
  /** Отметки на клетках: куда пойдёт выбранная фигура, а если смотрят на чужую, то куда она. */
  protected abstract dots(): void;
  /** Можно ли пойти выбранной фигурой на эту клетку. */
  protected abstract fits(i: number): boolean;
  /** Ходит выбранной фигурой на эту клетку, если так можно. dropped - её туда перетащили. */
  protected abstract go(i: number, dropped?: boolean): boolean;
  /** Где сейчас стоит выбранная фигура: шашка посреди боя уже не там, где начала. */
  protected stand(i: number) { return i; }
  /** Отметки на клетках, съеденные фигуры и запись ходов. */
  protected abstract record(): void;
  protected abstract sound(): void;
  /** Как едет фигура, которой только что походили, если ехать надо не напрямик. */
  protected ride() {}
  /** Съеденная фигура исчезает. */
  protected bury(m: Man, _i: number) { m.el.classList.add('gone'); setTimeout(() => m.el.remove(), 260); }
  /** Нажали на то, что лежит поверх доски. */
  protected cover(_q: Event) { return false; }
  /** Закрывает выбор, открытый поверх доски. Отвечает, был ли он открыт. */
  protected shut() { return false; }
  /** «Вернуть ход», когда ход ещё не сделан до конца: отменяем только начатое. */
  protected undo() { return this.shut(); }
  /** Этой фигурой сейчас ходить нельзя: показывает почему. */
  protected refuse(_i: number) { return false; }

  // ------------------------------------------------------------ разметка
  protected build() {
    super.build(); const e = this.e!;
    this.sq = []; this.men.clear(); this.sel = -1; this.drag = null;
    this.list = h('div', { class: 'moves' }); e.mate.after(this.list);
    this.loot = [h('div', { class: 'loot' }), h('div', { class: 'loot' })]; this.mine.el.append(this.loot[0]); this.pal.el.append(this.loot[1]);
    this.wire(e.field);
  }
  protected fit() {
    const { board, field } = this.e!, c = Math.max(20, Math.min(92, Math.floor(Math.min(board.clientWidth, board.clientHeight) / 8 - 1)));
    field.style.setProperty('--c', `${c}px`); this.list.scrollTop = 1e6;              // к партии вернулись: в записи видны последние ходы
  }
  protected stale(t: T) { return !this.sq.length || this.flip !== (t.white !== this.games.me?.side); }
  protected drop() { this.choose(-1); }
  /** Пустая доска, повёрнутая к игроку его стороной. */
  protected lay(t: T) {
    const { field } = this.e!, kids: HTMLElement[] = []; this.flip = t.white !== this.games.me?.side;
    this.men.clear(); this.sq = []; this.drawn = null; this.foe = this.near = -1; this.choose(-1);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const i = this.flip ? (7 - y) * 16 + 7 - x : y * 16 + x, name = nameOf(i);
      kids.push(this.sq[i] = h('div', { class: 'sq' + ((x + y) % 2 ? ' dark' : ''), 'data-at': name, 'data-row': x ? null : name[1], 'data-col': y === 7 ? name[0] : null }));
    }
    field.replaceChildren(...kids); this.fit();
  }
  protected spot(i: number): [number, number] { const x = i & 7, y = i >> 4; return this.flip ? [7 - x, 7 - y] : [x, y]; }
  /** Место клетки в долях размера фигуры: когда доска меняет размер, фигуры не разъезжаются. */
  protected place(i: number) { const [x, y] = this.spot(i); return `${x * 100}% ${y * 100}%`; }
  protected put(el: HTMLElement, i: number) { el.style.translate = this.place(i); }
  /** Рисует на этом месте другую фигуру: пешка или шашка дошла до края. */
  protected wear(m: Man, p: number) { if (m.p === p) return; const [pic, name] = this.dress(p); m.p = p; m.el.dataset.p = name; m.el.replaceChildren(pic); }

  // ------------------------------------------------------------ что изменилось
  /** Доска после этих ходов. Фигуры переезжают со старых клеток на новые, съеденные исчезают. */
  protected paint(moves: string, quiet = false) {
    if (this.drawn === moves) return;
    this.letGo();                                                          // ход вернули, пока фигуру держали в руке
    const first = this.drawn === null, more = !first && moves.length > this.drawn!.length, { board, turn } = this.play(moves), field = this.e!.field; this.turn = turn;
    const stays = (i: number) => !!board[i] && this.men.get(i)?.p === board[i];
    if (!stays(this.near)) this.near = -1;                                 // под мышь приехала другая фигура: её ходы покажем, когда мышь сдвинется
    if (!stays(this.foe)) this.foe = -1;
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
      const p = board[i]; let m = got.get(i) ?? take(i, q => (q & BLACK) === (p & BLACK) && (this.grown(q, p) || this.grown(p, q)));      // пешка дошла до края, или это превращение вернули назад
      if (!m) { m = { el: h('div', { class: 'man' }), p: 0 }; field.append(m.el); this.put(m.el, i); }
      this.wear(m, p); this.men.set(i, m); this.put(m.el, i);
    }
    if (more) this.ride();
    for (const [i, m] of spare) if (more) this.bury(m, i); else { m.el.classList.add('gone'); setTimeout(() => m.el.remove(), 260); }
    this.drawn = moves;
    if (more && !quiet) this.sound();
    this.choose(-1); this.record();
  }

  // ------------------------------------------------------------ чужие фигуры
  /** На этой клетке фигура соперника, и партия ещё идёт. */
  private alien(i: number) { const m = this.men.get(i); return !!m && (m.p & BLACK) !== (this.flip ? BLACK : 0) && !over(this.t!); }
  /** Чужая фигура, на которую сейчас смотрят: та, над которой мышь, или та, на которую нажали. Пока выбрана своя, никакая. */
  protected get eyed() { return this.sel >= 0 ? -1 : [this.near, this.foe].find(i => this.alien(i)) ?? -1; }
  /** Мышь едет по доске: показываем ходы, только когда она задержалась, иначе точки мелькают. */
  private hover(i: number) { if (i === this.near) return; this.near = i; clearTimeout(this.rest); this.rest = window.setTimeout(() => { if (this.e && this.sel < 0) this.dots(); }, 50); }
  /** Нажали на клетку, куда сейчас не пойти. Если там чужая фигура, показываем, куда она может пойти, до второго нажатия. Отвечает, чужая ли. */
  private peek(i: number) {
    const foe = this.alien(i), again = this.foe === i;
    if (this.near !== i) this.near = -1;                                   // нажали пальцем, а мышь осталась лежать на другой фигуре
    if (foe) this.choose(-1);
    this.foe = foe && !again ? i : -1; this.dots(); return foe;
  }

  // ------------------------------------------------------------ руками
  /** Фигуру отпустили: она встаёт на свою клетку, а если ей можно пойти, поедет дальше оттуда, где была. */
  private letGo() {
    const d = this.drag; if (!d) return;
    this.drag = null; d.m.el.classList.remove('held', 'big'); if (d.over >= 0) this.sq[d.over]?.classList.remove('aim');
    if (d.on) this.put(d.m.el, this.stand(d.i));
  }
  private at(q: PointerEvent): number {
    const f = this.e!.field, r = f.getBoundingClientRect(), c = f.clientWidth / 8, x = Math.floor((q.clientX - r.left - f.clientLeft) / c), y = Math.floor((q.clientY - r.top - f.clientTop) / c);
    return x < 0 || y < 0 || x > 7 || y > 7 ? -1 : this.flip ? (7 - y) * 16 + 7 - x : y * 16 + x;
  }
  private wire(f: HTMLElement) {
    f.addEventListener('pointerdown', q => {
      if (q.button || this.drag || this.cover(q)) return;
      this.hushed(); const at = this.at(q), i = this.sel >= 0 && at === this.stand(this.sel) ? this.sel : at, m = this.men.get(i);
      this.down = at;
      if (this.shut()) { this.down = -1; return; }
      if (!this.fits(at) && this.peek(at)) { this.down = -1; return; }
      if (!this.myTurn) { this.nudge(); this.down = -1; return; }
      if (!m || (m.p & BLACK) !== this.turn || this.fits(at)) return;            // бой по кругу кончается там, где шашка стояла: это ход, а не выбор
      const again = this.sel === i; if (!again) { if (this.refuse(i)) { this.down = -1; return; } this.choose(i); }
      this.drag = { id: q.pointerId, i, m, x: q.clientX, y: q.clientY, on: false, again, over: -1 };
      try { f.setPointerCapture(q.pointerId); } catch { /* палец уже подняли */ }
    });
    f.addEventListener('pointermove', q => {
      const d = this.drag; if (!d && q.pointerType !== 'touch') this.hover(this.at(q)); if (!d || q.pointerId !== d.id) return;
      const { el } = d.m;
      if (!d.on) { if (Math.hypot(q.clientX - d.x, q.clientY - d.y) < (q.pointerType === 'mouse' ? 4 : 9)) return; d.on = true; el.classList.add('held'); el.classList.toggle('big', q.pointerType !== 'mouse'); }
      const r = f.getBoundingClientRect(), c = f.clientWidth / 8, j = this.at(q);
      el.style.translate = `${q.clientX - r.left - f.clientLeft - c / 2}px ${q.clientY - r.top - f.clientTop - c / 2}px`;
      if (j !== d.over) { if (d.over >= 0) this.sq[d.over].classList.remove('aim'); d.over = j; if (j >= 0 && this.fits(j)) this.sq[j].classList.add('aim'); }
    });
    f.addEventListener('pointerleave', () => this.hover(-1));
    const end = (q: PointerEvent, ok: boolean) => {
      const d = this.drag, i = this.at(q), { down } = this;
      if (d ? q.pointerId !== d.id : q.button > 0) return;                      // фигуру отпускаем, даже если последней отпустили правую кнопку
      this.down = -1;
      if (d) { this.letGo(); if (d.on) { if (ok && i >= 0) this.go(i, true); } else if (ok && d.again) this.choose(-1); }
      else if (ok && down >= 0 && i === down && this.sel >= 0 && !this.go(i)) this.choose(-1);
    };
    f.addEventListener('pointerup', q => end(q, true)); f.addEventListener('pointercancel', q => end(q, false));
    // после касания браузер сам нажимает на то, что оказалось под пальцем, а там уже открылся выбор фигуры. Доске хватает своих касаний
    f.addEventListener('touchstart', q => { if (q.cancelable && !this.cover(q)) q.preventDefault(); }, { passive: false });
    f.addEventListener('touchend', q => { if (!this.cover(q) && document.activeElement instanceof HTMLInputElement) document.activeElement.blur(); });
  }
  /** Фигуру только что поставили на клетку: она слегка пружинит. */
  protected land(i: number) { this.men.get(i)?.el.animate([{ scale: 1.12 }, { scale: 1 }], 140); }
}
