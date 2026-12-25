// Поле сапёра: трава и грядки, флажки, жабы и нажатия на клетки. Всё, что вокруг поля, рисует desk.ts.
import { plural } from '../shared/data.ts';
import { around, BOARDS, HEARTS, type MinesTable, type Size } from '../shared/mines.ts';
import { over, took, type Seat, type Side } from '../shared/table.ts';
import { icon, setIcon } from './assets.ts';
import { clock, Desk } from './desk.ts';
import { clamp, h, svg, touch, type Kid } from './dom.ts';

/** Флажок красится в цвет того, кто его поставил. */
export const FLAG = '<path d="M11.5 5v31" stroke="#7a5236" stroke-width="3.6" stroke-linecap="round"/><path d="M13 6.5c7.5-4.2 12.5 3.4 20.5-.7v14.4c-8 4.1-13-3.5-20.5.7z" fill="var(--side, #d6613f)" stroke="#fffaf0" stroke-width="1.6" stroke-linejoin="round"/>';
const SPADE = '<path d="M20 4v17M14.5 4h11" stroke="#a9683a" stroke-width="3.6" stroke-linecap="round" fill="none"/><path d="M11.5 20h17c.9 8.5-3 13.5-8.5 16.5C14.5 33.5 10.6 28.5 11.5 20z" fill="#b9bccb" stroke="#7d7f93" stroke-width="2" stroke-linejoin="round"/>';
/** Мельче этого клетки не бывают, иначе в них не попасть: пусть лучше поле двигается. */
const LEAST = touch ? 28 : 22;
const closed = (c: string) => '.ab'.includes(c), flagged = (c: string) => c === 'a' || c === 'b';

export class Mines extends Desk<MinesTable> {
  protected phrases = ['Сюда!', 'Осторожно!', 'Тут жаба', 'Давай ты', 'Молодец!', 'Ой!'];
  private hearts!: HTMLElement; private left!: HTMLElement; private peer!: HTMLElement; private dig!: HTMLElement; private flag!: HTMLElement;
  private cells: HTMLElement[] = []; private seen: string[] = [];
  private pen = false;                                         // касание ставит флажок, а не копает
  private sent = new Map<number, string>();                    // мои флажки, на которые сервер ещё не ответил
  private toads: { el: HTMLElement; from: number }[] = [];
  private press = 0; private long = false; private here = -1; private told = 0; private saying = false; private shown = 0;
  private size: Size = 's';

  close() { super.close(); clearTimeout(this.press); }
  get wish() { return { size: this.size }; }

  // ------------------------------------------------------------ разметка
  protected build() {
    const e = this.e!, { art, snd } = this.app, mode = (pen: boolean, name: string, pic: string) => h('button', { type: 'button', onclick: () => { this.pen = pen; snd.play('click'); this.modes(); } }, svg(pic, 26, 40), name);
    this.seen = []; this.cells = []; this.pen = false;
    this.hearts = h('div', { class: 'lives', role: 'img' }, Array.from({ length: HEARTS }, () => icon(art, 'ui_heart', 27))); this.left = h('b'); this.peer = h('i', { class: 'peer', hidden: true });
    e.stat.append(this.hearts, h('div', { class: 'left', 'aria-label': 'Сколько жаб ещё не отмечено' }, icon(art, 'toad_sit_f1', 30, 26), this.left), e.time);
    e.tools.className = 'modes'; e.tools.append(this.dig = mode(false, 'Копать', SPADE), this.flag = mode(true, 'Флажок', FLAG));
    this.modes(); this.wire(e.field);
  }
  private modes() { this.dig.setAttribute('aria-pressed', String(!this.pen)); this.flag.setAttribute('aria-pressed', String(this.pen)); }
  /** Клетки такого размера, чтобы поле помещалось целиком. На маленьком экране они не мельче пальца, и поле можно двигать. */
  protected fit() {
    const { board, field } = this.e!, { w, h } = BOARDS[this.t!.size], W = board.clientWidth - 8, H = board.clientHeight - 8, all = Math.floor(Math.min(W / w, H / h)), c = all >= LEAST ? Math.min(58, all) : clamp(Math.floor(W / w), LEAST, LEAST + 6);
    field.style.setProperty('--c', `${c}px`); field.style.setProperty('--k', String(c / 44)); board.classList.toggle('pan', c * w > W || c * h > H);
  }
  /** Чистое поле: новая игра или другой размер. */
  private lay(t: MinesTable) {
    const e = this.e!, { w, h: rows } = BOARDS[t.size];
    this.seen = Array(w * rows).fill('.'); this.toads = []; this.sent.clear(); this.size = t.size;
    this.cells = this.seen.map((_, i) => h('div', { class: 'cell' + ((i % w + Math.floor(i / w)) % 2 ? ' alt' : '') + ((Math.imul(i + 7, 2654435761) >>> 20) % 9 < 2 ? ' tuft' : ''), 'data-i': i }));
    e.field.style.setProperty('--w', String(w)); e.field.replaceChildren(...this.cells, this.peer); this.peer.hidden = true; this.fit(); e.board.scrollTo(0, 0);
  }

  // ------------------------------------------------------------ что изменилось
  protected show(t: MinesTable, was: MinesTable | null, fresh: boolean) {
    const e = this.e!, { me } = this.games, { last } = t, mine = !!last && last.side === me?.side, { snd } = this.app;
    if (fresh) this.lay(t);
    const from = last?.i ?? 0, { w } = BOARDS[t.size], far = (i: number) => Math.hypot(i % w - from % w, Math.floor(i / w) - Math.floor(from / w));
    if (fresh && was) snd.play('open');
    t.cells.split('').forEach((c, i) => this.paint(i, c, fresh ? 0 : far(i), mine ? '' : last?.side ?? ''));
    [...this.hearts.children].forEach((q, i) => q.classList.toggle('off', i >= t.hearts)); this.hearts.setAttribute('aria-label', `Сердечек: ${t.hearts}`);
    this.left.textContent = String(t.left); if (me) e.tools.dataset.side = me.side;
    if (!fresh && last && t.v !== was!.v && t.cells !== was!.cells) {
      snd.play(last.act === 'hit' ? 'toad' : last.act === 'dig' ? 'dig' : closed(t.cells[last.i]) && !flagged(t.cells[last.i]) ? 'remove' : 'place', last.act === 'hit' || mine ? 1 : .45);
      if (last.act === 'hit') { e.field.animate([{ translate: '0' }, { translate: '-5px 2px' }, { translate: '5px -2px' }, { translate: '-3px' }, { translate: '0' }], 320); if (touch) navigator.vibrate?.(60); }
      if (!mine) this.point(last.i);
    }
    if (over(t) && (fresh || !over(was!))) {
      this.pen = false; this.modes();
      if (!fresh) { setTimeout(() => snd.play(t.phase === 'won' ? 'level' : 'toad'), 350); if (t.phase === 'won') this.cheer(); }
    }
    this.again(t);
  }
  protected note(s: Seat): Kid[] { return this.t!.phase === 'new' ? [`уровень ${s.level}`] : [svg(SPADE, 15, 40), String(s.dug), h('span', { class: 'long' }, ' ' + plural(s.dug, 'клетка', 'клетки', 'клеток'))]; }
  /** Рисует клетку, если она изменилась. far - как далеко она от последнего хода: поляна открывается волной. by - чей это был ход, если не мой. */
  private paint(i: number, c: string, far = 0, by: Side | '' = '') {
    const el = this.cells[i], old = this.seen[i], mine = this.sent.get(i);
    if (mine !== undefined && closed(c)) c = mine;
    if (!el || c === old) return;
    this.seen[i] = c;
    const kind = ['alt', 'tuft'].map(k => el.classList.contains(k) ? ' ' + k : '').join(''), wave = `${Math.min(420, Math.round(far * 26))}ms`, num = c >= '0' && c <= '8';
    el.className = 'cell' + kind + (num || c === '*' ? ' open' : '') + (num && c > '0' ? ' v' + c : '') + (c === '*' ? ' hit' : '') + ('xy'.includes(c) ? ' wrong' : '') + (closed(old) && !closed(c) ? ' new' : '');
    el.style.setProperty('--d', wave); if (by) el.dataset.by = by; else delete el.dataset.by;
    if (num) el.replaceChildren(c > '0' ? c : '');
    else if (c === '*' || c === '+') { const pic = icon(this.app.art, 'toad_sit_f1', 44, 38); el.replaceChildren(pic); this.toads.push({ el: pic, from: performance.now() + parseInt(wave) }); }
    else if (c === '.') el.replaceChildren();
    else { const f = svg(FLAG, 30, 40); f.dataset.side = { x: 'a', y: 'b' }[c] ?? c; el.replaceChildren(f); }
  }
  /** Пока никто не копал и когда игра окончена, можно выбрать поле. */
  private again(t: MinesTable) {
    const { again } = this.e!, done = over(t), key = `${t.phase}${t.round}${this.size}`;
    if (again.dataset.key === key) return;
    again.dataset.key = key; again.hidden = !done && t.phase !== 'new';
    again.replaceChildren(this.games.sizes(this.size, k => { this.size = k; if (done) this.again(t); else this.games.act('again', { size: k }); }, true), ...(done ? [h('button', { class: 'btn', type: 'button', onclick: () => { this.app.snd.play('click'); this.games.act('again', this.wish); } }, 'Ещё раз')] : []));
  }
  protected words(t: MinesTable, _me?: Seat, pal?: Seat): [string, string] {
    if (t.phase === 'won') return ['happy', `Победа за ${clock(took(t))}! ${this.games.prize}`];
    if (t.phase === 'lost') return ['sad', `Жабы разбежались. ${pal ? 'Сыграете' : 'Сыграешь'} ещё?`];
    if (t.phase === 'new') return ['smile', t.calls.length ? 'Зову! Можно уже копать: друг придёт и увидит то же поле.' : `${pal ? 'Копайте' : 'Копай'} где угодно: под первой клеткой и вокруг неё жаб не бывает.`];
    if (t.last?.act === 'hit') return ['wow', `Ой, жаба проснулась! ${t.hearts > 1 ? `Осталось сердечек: ${t.hearts}.` : 'Сердечко последнее, осторожно!'}`];
    return ['smile', `${touch ? 'Подержи палец на клетке, и на ней появится флажок.' : 'Правая кнопка мыши ставит флажок.'} Все жабы вокруг цифры отмечены? Нажми на неё, и остальное откроется само.`];
  }
  /** Сосед показывает на клетку: на его месте виден кружок его цвета. */
  point(i: number) {
    const { t, peer } = this, { pal } = this.games;
    if (!this.e || !t || !pal) return;
    const { w } = BOARDS[t.size], ok = i >= 0 && i < this.cells.length;
    if (ok) { peer.dataset.side = pal.side; peer.style.transform = `translate(calc(var(--c) * ${i % w}), calc(var(--c) * ${Math.floor(i / w)}))`; this.shown = performance.now(); }
    peer.hidden = !ok;
  }
  tick() {
    super.tick(); if (!this.e) return;
    const now = performance.now();
    if (!this.peer.hidden && now - this.shown > 4000) this.peer.hidden = true;
    for (const q of this.toads) { const s = (now - q.from) / 1000; setIcon(this.app.art, q.el, s < 0 ? 'toad_sit_f1' : s < .6 ? `toad_jump_f${Math.floor(s / .15) + 1}` : s < 1.5 ? `toad_croak_f${Math.floor(s / .15) % 4 + 1}` : `toad_sit_f${s % 4 < .2 ? 2 : 1}`); }
  }

  // ------------------------------------------------------------ ходы
  private wire(f: HTMLElement) {
    const cell = (q: Event) => { const el = (q.target as Element).closest?.<HTMLElement>('.cell'); return el ? Number(el.dataset.i) : -1; };
    let x = 0, y = 0;
    f.addEventListener('pointerdown', q => {
      clearTimeout(this.press); this.long = false; x = q.clientX; y = q.clientY;
      const i = cell(q);
      if (i < 0 || q.pointerType === 'mouse') return;
      this.press = window.setTimeout(() => { this.long = true; navigator.vibrate?.(18); this.tap(i, !this.pen); }, 330);        // подержали палец: делаем наоборот
    });
    f.addEventListener('pointermove', q => { if (Math.hypot(q.clientX - x, q.clientY - y) > 10) clearTimeout(this.press); if (q.pointerType === 'mouse') this.hover(cell(q)); });
    for (const n of ['pointerup', 'pointercancel']) f.addEventListener(n, () => clearTimeout(this.press));
    f.addEventListener('pointerleave', () => { clearTimeout(this.press); this.hover(-1); });
    f.addEventListener('click', q => { const i = cell(q); if (!this.long && i >= 0) this.tap(i, this.pen); });
    f.addEventListener('contextmenu', q => { q.preventDefault(); const i = cell(q); if ((q as PointerEvent).pointerType !== 'touch' && !this.long && i >= 0) this.tap(i, true); });
  }
  /** Нажали на клетку. pen - поставить флажок. */
  private tap(i: number, pen: boolean) {
    const { t, games } = this, c = this.seen[i], el = this.cells[i], me = games.me;
    if (!t || over(t) || !me || c === undefined) return;
    this.hushed();
    if (!closed(c)) { this.chord(t, i, c); return; }
    if (!pen) {
      if (flagged(c)) { el.animate([{ rotate: '0deg' }, { rotate: '-7deg' }, { rotate: '7deg' }, { rotate: '0deg' }], 220); return; }      // флажок бережёт клетку от случайного нажатия
      el.classList.add('down'); games.act('dig', { i, first: t.phase === 'new' }).finally(() => el.classList.remove('down')); return;
    }
    // флажок ставим сразу, не дожидаясь сервера
    const next = flagged(c) ? '.' : me.side;
    this.sent.set(i, next); this.paint(i, next); this.app.snd.play(next === '.' ? 'remove' : 'place');
    games.act('flag', { i, on: next !== '.' }).finally(() => { if (this.sent.get(i) === next) this.sent.delete(i); if (this.t?.id === t.id && this.t.round === t.round) this.paint(i, this.t.cells[i]); });
  }
  /** Нажали на цифру. Все жабы вокруг отмечены - открываем остальное, иначе показываем, о каких клетках она говорит. */
  private chord(t: MinesTable, i: number, c: string) {
    if (!(c >= '1' && c <= '8')) return;
    const near = around(t.size, i), shut = near.filter(j => this.seen[j] === '.');
    if (shut.length && near.filter(j => flagged(this.seen[j]) || this.seen[j] === '*').length === +c) { this.games.act('dig', { i, near: true }); return; }
    for (const j of shut) this.cells[j].animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.28)' }, { filter: 'brightness(1)' }], 420);
  }
  /** Мышка над клеткой: друг видит, куда я смотрю. Шлём нечасто и по одному. */
  private hover(i: number) {
    if (i === this.here) return;
    this.here = i;
    if (!this.games.pal || this.saying) return;
    this.saying = true;
    const wait = Math.max(0, this.told + 130 - performance.now());
    setTimeout(() => { const at = this.here; this.told = performance.now(); this.games.act('at', { i: at }, true).finally(() => { this.saying = false; if (this.here !== at) { const k = this.here; this.here = at; this.hover(k); } }); }, wait);
  }
}
