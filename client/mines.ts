// Поле сапёра: трава и грядки, флажки, жабы, сосед по столу и слова Ивана.
import { plural } from '../shared/data.ts';
import { around, BOARDS, HEARTS, took, type Seat, type Side, type Size, type Table } from '../shared/mines.ts';
import type { App } from './app.ts';
import { icon, setIcon } from './assets.ts';
import { SEND } from './chat.ts';
import { face } from './doll.ts';
import { clamp, h, svg, touch } from './dom.ts';
import type { Games } from './games.ts';

/** Флажок красится в цвет того, кто его поставил. */
export const FLAG = '<path d="M11.5 5v31" stroke="#7a5236" stroke-width="3.6" stroke-linecap="round"/><path d="M13 6.5c7.5-4.2 12.5 3.4 20.5-.7v14.4c-8 4.1-13-3.5-20.5.7z" fill="var(--side, #d6613f)" stroke="#fffaf0" stroke-width="1.6" stroke-linejoin="round"/>';
const SPADE = '<path d="M20 4v17M14.5 4h11" stroke="#a9683a" stroke-width="3.6" stroke-linecap="round" fill="none"/><path d="M11.5 20h17c.9 8.5-3 13.5-8.5 16.5C14.5 33.5 10.6 28.5 11.5 20z" fill="#b9bccb" stroke="#7d7f93" stroke-width="2" stroke-linejoin="round"/>';
const SPEAK = '<path d="M20 6C11 6 4 11.6 4 18.7c0 4 2.2 7.6 5.7 9.9 0 2.4-1.1 4.6-3 6.4 3.8 0 7-1.2 9.4-3.5 1.3.3 2.6.4 3.9.4 9 0 16-5.7 16-13.2S29 6 20 6z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>';
const PHRASES = ['Сюда!', 'Осторожно!', 'Тут жаба', 'Давай ты', 'Молодец!', 'Ой!'];
export const over = (t: Table) => t.phase === 'won' || t.phase === 'lost';
export const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec) % 60).padStart(2, '0')}`;
/** Мельче этого клетки не бывают, иначе в них не попасть: пусть лучше поле двигается. */
const LEAST = touch ? 28 : 22;
const closed = (c: string) => '.ab'.includes(c), flagged = (c: string) => c === 'a' || c === 'b';

interface Chair { el: HTMLElement; mug: HTMLCanvasElement; name: HTMLElement; note: HTMLElement; cloud: HTMLElement; look: string; since: number; till: number }

export class Mines {
  /** Открыт список, кого позвать. */
  picking = false;
  private app: App; private games: Games;
  private t: Table | null = null;
  private e: Record<'root' | 'hearts' | 'left' | 'time' | 'board' | 'field' | 'peer' | 'face' | 'words' | 'tools' | 'dig' | 'flag' | 'again' | 'pick' | 'talk' | 'empty', HTMLElement> | null = null;
  private mine!: Chair; private pal!: Chair;
  private cells: HTMLElement[] = []; private seen: string[] = [];
  private pen = false;                                         // касание ставит флажок, а не копает
  private sent = new Map<number, string>();                    // мои флажки, на которые сервер ещё не ответил
  private toads: { el: HTMLElement; from: number }[] = [];
  private shape: ResizeObserver | null = null;
  private press = 0; private long = false; private here = -1; private told = 0; private saying = false; private shown = 0; private said = '';
  private size: Size = 's';

  constructor(app: App, games: Games) { this.app = app; this.games = games; }
  get alive() { return !!this.e?.root.isConnected; }
  close() { this.shape?.disconnect(); this.shape = null; this.e = null; this.t = null; this.picking = false; clearTimeout(this.press); }

  // ------------------------------------------------------------ разметка
  open(t: Table): HTMLElement {
    this.close(); this.seen = []; this.cells = []; this.said = ''; this.pen = false;
    const { app } = this, { art } = app, mode = (pen: boolean, name: string, pic: string) => h('button', { type: 'button', onclick: () => { this.pen = pen; app.snd.play('click'); this.modes(); } }, svg(pic, 26, 40), name);
    const say = h('input', { type: 'text', maxlength: 90, placeholder: 'Сказать…', 'aria-label': 'Сказать другу', autocomplete: 'off', enterkeyhint: 'send' });
    const speak = (text: string) => { if (!text.trim()) return; this.say(app.login, text.trim()); this.games.act('say', { text }); e.root.classList.remove('chatting'); };
    this.mine = this.chair('me'); this.pal = this.chair('pal');
    const e = this.e = {
      root: h('div', { class: 'sap' }), hearts: h('div', { class: 'lives', role: 'img' }, Array.from({ length: HEARTS }, () => icon(art, 'ui_heart', 27))), left: h('b'), time: h('b', { class: 'time' }),
      board: h('div', { class: 'board' }), field: h('div', { class: 'field' }), peer: h('i', { class: 'peer', hidden: true }), face: icon(art, 'ivan_face_smile', 74, 84), words: h('p'),
      tools: h('div', { class: 'modes' }), dig: mode(false, 'Копать', SPADE), flag: mode(true, 'Флажок', FLAG), again: h('div', { class: 'again' }), pick: h('div', { class: 'invite', hidden: true }),
      empty: h('button', { class: 'vacant', type: 'button', onclick: () => this.pick() }, h('i', {}, '+'), h('span', {})),
      talk: h('div', { class: 'speech' }, h('div', { class: 'pick' }, PHRASES.map(p => h('button', { class: 'chip', type: 'button', onclick: () => speak(p) }, p))), h('form', { onsubmit: (q: Event) => { q.preventDefault(); speak(say.value); say.value = ''; if (touch) say.blur(); } }, say, h('button', { class: 'btn', type: 'submit', 'aria-label': 'Сказать' }, svg(SEND, 20, 24)))),
    };
    e.tools.append(e.dig, e.flag); e.board.append(e.field);
    let sure = 0;
    const quit = h('button', { class: 'btn small gray quit', type: 'button', onclick: () => { if (this.t && (over(this.t) || Date.now() - sure < 3500)) { this.games.quit(); return; } sure = Date.now(); quit.textContent = 'Точно выйти?'; app.snd.play('click'); setTimeout(() => { if (Date.now() - sure > 3400) quit.textContent = 'Выйти'; }, 3500); } }, 'Выйти');
    const chat = h('button', { class: 'btn small gray speak', type: 'button', 'aria-label': 'Сказать другу', onclick: () => { app.snd.play('click'); e.root.classList.toggle('chatting'); } }, svg(SPEAK, 24, 40));
    e.root.append(h('div', { class: 'col-me' }, this.mine.el, h('div', { class: 'stat' }, e.hearts, h('div', { class: 'left', 'aria-label': 'Сколько жаб ещё не отмечено' }, icon(art, 'toad_sit_f1', 30, 26), e.left), e.time)),
      e.board, h('div', { class: 'col-pal' }, h('div', { class: 'mate' }, this.pal.el, e.empty)), h('div', { class: 'ivan-says' }, e.face, e.words, e.again), h('div', { class: 'low' }, e.tools, chat, quit), e.talk, e.pick);
    this.modes(); this.wire(e.field);
    e.board.addEventListener('contextmenu', q => q.preventDefault());
    this.shape = new ResizeObserver(() => this.fit()); this.shape.observe(e.board);
    this.sync(t);
    return e.root;
  }
  private chair(cls: string): Chair {
    const mug = h('canvas', { width: 128, height: 128, class: 'mug' }), name = h('b'), note = h('small'), cloud = h('p', { class: 'words', hidden: true });
    return { el: h('div', { class: 'chair ' + cls }, mug, h('div', { class: 'name' }, name, note), cloud), mug, name, note, cloud, look: '', since: 0, till: 0 };
  }
  private modes() { const { e, pen } = this; if (!e) return; e.dig.setAttribute('aria-pressed', String(!pen)); e.flag.setAttribute('aria-pressed', String(pen)); }
  /** Клетки такого размера, чтобы поле помещалось целиком. На маленьком экране они не мельче пальца, и поле можно двигать. */
  private fit() {
    const { e, t } = this;
    if (!e || !t) return;
    const { w, h } = BOARDS[t.size], W = e.board.clientWidth - 8, H = e.board.clientHeight - 8, all = Math.floor(Math.min(W / w, H / h)), c = all >= LEAST ? Math.min(58, all) : clamp(Math.floor(W / w), LEAST, LEAST + 6);
    e.field.style.setProperty('--c', `${c}px`); e.field.style.setProperty('--k', String(c / 44)); e.board.classList.toggle('pan', c * w > W || c * h > H);
  }
  /** Чистое поле: новая игра или другой размер. */
  private lay(t: Table) {
    const e = this.e!, { w, h: rows } = BOARDS[t.size];
    this.seen = Array(w * rows).fill('.'); this.toads = []; this.sent.clear(); this.size = t.size;
    this.cells = this.seen.map((_, i) => h('div', { class: 'cell' + ((i % w + Math.floor(i / w)) % 2 ? ' alt' : '') + ((Math.imul(i + 7, 2654435761) >>> 20) % 9 < 2 ? ' tuft' : ''), 'data-i': i }));
    e.field.style.setProperty('--w', String(w)); e.field.replaceChildren(...this.cells, e.peer); e.peer.hidden = true; this.fit(); e.board.scrollTo(0, 0);
  }

  // ------------------------------------------------------------ что изменилось
  sync(t: Table) {
    const e = this.e, was = this.t;
    if (!e) return;
    const fresh = !was || was.id !== t.id || was.round !== t.round, me = this.games.me, pal = this.games.pal, last = t.last, mine = !!last && last.side === me?.side;
    this.t = t;
    if (fresh) this.lay(t);
    const from = last?.i ?? 0, { w } = BOARDS[t.size], far = (i: number) => Math.hypot(i % w - from % w, Math.floor(i / w) - Math.floor(from / w));
    if (fresh && was) this.app.snd.play('open');
    t.cells.split('').forEach((c, i) => this.paint(i, c, fresh ? 0 : far(i), mine ? '' : last?.side ?? ''));
    [...e.hearts.children].forEach((q, i) => q.classList.toggle('off', i >= t.hearts)); e.hearts.setAttribute('aria-label', `Сердечек: ${t.hearts}`);
    e.left.textContent = String(t.left); e.root.classList.toggle('over', over(t)); e.root.classList.toggle('both', !!pal); e.root.dataset.phase = t.phase;
    this.seat(this.mine, me, true); this.seat(this.pal, pal, false); if (me) e.tools.dataset.side = me.side;
    this.pal.el.hidden = !pal; e.empty.hidden = !!pal; e.empty.classList.toggle('wait', !!t.calls.length);
    e.empty.lastElementChild!.replaceChildren(...(t.calls.length ? [h('b', {}, t.calls.join(', ')), h('small', {}, 'жду ответа')] : ['Позвать друга']));
    if (pal && this.picking) this.pick(false);
    if (!fresh && last && t.v !== was.v && t.cells !== was.cells) {
      const vol = mine ? 1 : .45;
      this.app.snd.play(last.act === 'hit' ? 'toad' : last.act === 'dig' ? 'dig' : closed(t.cells[last.i]) && !flagged(t.cells[last.i]) ? 'remove' : 'place', last.act === 'hit' ? 1 : vol);
      if (last.act === 'hit') { e.field.animate([{ translate: '0' }, { translate: '-5px 2px' }, { translate: '5px -2px' }, { translate: '-3px' }, { translate: '0' }], 320); if (touch) navigator.vibrate?.(60); }
      if (!mine) this.point(last.i);
    }
    if (over(t) && (fresh || !over(was!))) this.finish(t, !fresh);
    this.again(t); this.speak(t, me, pal); this.tick();
  }
  private seat(c: Chair, s: Seat | undefined, me: boolean) {
    if (!s) return;
    const look = JSON.stringify(s.look);
    if (c.look !== look) { c.look = look; face(this.app.art.closet, this.app.art, c.mug, s.look).catch(() => {}); }
    c.el.dataset.side = s.side; c.name.textContent = me ? 'Ты' : s.login; c.el.classList.toggle('off', s.state !== 'here' || me && !this.app.keeper.linked);
    c.note.replaceChildren(...(s.state === 'off' || me && !this.app.keeper.linked ? ['нет связи'] : s.state === 'away' ? [h('span', { class: 'long' }, 'игра свёрнута'), h('span', { class: 'short' }, 'пауза')] : this.t!.phase === 'new' ? [`уровень ${s.level}`] : [svg(SPADE, 15, 40), String(s.dug), h('span', { class: 'long' }, ' ' + plural(s.dug, 'клетка', 'клетки', 'клеток'))]));
  }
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
  /** Игра окончена. now - только что, а не до перезагрузки страницы. */
  private finish(t: Table, now: boolean) {
    const { art, snd } = this.app, e = this.e!, won = t.phase === 'won';
    this.pen = false; this.modes();
    if (!now) return;
    setTimeout(() => snd.play(won ? 'level' : 'toad'), 350);
    if (!won || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (let i = 0; i < 26; i++) {
      const bit = icon(art, `fx_confetti${i % 3 + 1}`, 20), x = Math.random() * 100, turn = Math.random() * 720 - 360, out = h('i', { class: 'bit', style: `left:${x}%` }, bit);
      e.board.append(out);
      out.animate([{ transform: 'translateY(-40px) rotate(0deg)', opacity: 1 }, { transform: `translate(${Math.random() * 90 - 45}px, ${e.board.clientHeight + 30}px) rotate(${turn}deg)`, opacity: .9 }], { duration: 1700 + Math.random() * 1400, delay: Math.random() * 500, easing: 'cubic-bezier(.3,.1,.7,1)', fill: 'both' }).onfinish = () => out.remove();
    }
  }
  /** Пока никто не копал и когда игра окончена, можно выбрать поле. */
  private again(t: Table) {
    const { again } = this.e!, done = over(t), key = `${t.phase}${t.round}${this.size}`;
    if (again.dataset.key === key) return;
    again.dataset.key = key; again.hidden = !done && t.phase !== 'new';
    again.replaceChildren(this.games.sizes(this.size, k => { this.size = k; if (done) this.again(t); else this.games.act('again', { size: k }); }, true), ...(done ? [h('button', { class: 'btn', type: 'button', onclick: () => { this.app.snd.play('click'); this.games.act('again', { size: this.size }); } }, 'Ещё раз')] : []));
  }
  /** Иван подсказывает и болеет за игроков. */
  private speak(t: Table, me?: Seat, pal?: Seat) {
    const e = this.e!, hit = t.last?.act === 'hit', how = touch ? 'Подержи палец на клетке, и на ней появится флажок.' : 'Правая кнопка мыши ставит флажок.';
    const [mood, text] = t.phase === 'won' ? ['happy', `Победа за ${clock(took(t))}! ${this.games.prize}`] : t.phase === 'lost' ? ['sad', `Жабы разбежались. ${pal ? 'Сыграете' : 'Сыграешь'} ещё?`]
      : t.phase === 'new' ? t.calls.length ? ['smile', 'Зову! Можно уже копать: друг придёт и увидит то же поле.'] : ['smile', `${pal ? 'Копайте' : 'Копай'} где угодно: под первой клеткой и вокруг неё жаб не бывает.`]
      : hit ? ['wow', `Ой, жаба проснулась! ${t.hearts > 1 ? `Осталось сердечек: ${t.hearts}.` : 'Сердечко последнее, осторожно!'}`]
      : ['smile', `${how} Все жабы вокруг цифры отмечены? Нажми на неё, и остальное откроется само.`];
    if (this.said === text) return;
    this.said = text; e.words.textContent = text; this.app.ui.speak(e.face, mood, text); void me;
  }
  /** Сосед показывает на клетку: на его месте виден кружок его цвета. */
  point(i: number) {
    const { e, t } = this, pal = this.games.pal;
    if (!e || !t || !pal) return;
    const { w } = BOARDS[t.size], ok = i >= 0 && i < this.cells.length;
    if (ok) { e.peer.dataset.side = pal.side; e.peer.style.transform = `translate(calc(var(--c) * ${i % w}), calc(var(--c) * ${Math.floor(i / w)}))`; this.shown = performance.now(); }
    e.peer.hidden = !ok;
  }
  /** Слова у лица того, кто их сказал. */
  say(who: string, text: string) {
    const c = who === this.app.login ? this.mine : this.pal;
    if (!this.e) return;
    c.cloud.textContent = text; c.cloud.hidden = false; c.since = performance.now(); c.till = c.since + 3500 + text.length * 70;
    c.cloud.animate([{ opacity: 0, scale: .8 }, { opacity: 1, scale: 1 }], 160);
  }
  tick() {
    const { e, t } = this, now = performance.now();
    if (!e || !t) return;
    const text = clock(t.phase === 'new' ? 0 : over(t) ? took(t) : Math.max(0, this.app.keeper.time - t.t0));
    const season = this.app.w.year.season();
    if (e.time.textContent !== text) e.time.textContent = text;
    if (e.root.dataset.season !== season) e.root.dataset.season = season;
    for (const c of [this.mine, this.pal]) if (!c.cloud.hidden && now > c.till) c.cloud.hidden = true;
    if (!e.peer.hidden && now - this.shown > 4000) e.peer.hidden = true;
    this.friends();
    const lost = !this.app.keeper.linked;                                          // без связи ходы не доходят: скажем об этом и сами
    if (e.root.classList.contains('lost') !== lost) { e.root.classList.toggle('lost', lost); this.seat(this.mine, this.games.me, true); }
    for (const q of this.toads) { const s = (now - q.from) / 1000; setIcon(this.app.art, q.el, s < 0 ? 'toad_sit_f1' : s < .6 ? `toad_jump_f${Math.floor(s / .15) + 1}` : s < 1.5 ? `toad_croak_f${Math.floor(s / .15) % 4 + 1}` : `toad_sit_f${s % 4 < .2 ? 2 : 1}`); }
  }

  // ------------------------------------------------------------ кого позвать
  pick(on = !this.picking) {
    const e = this.e!, { t } = this;
    this.picking = on; e.pick.hidden = !on; e.pick.dataset.key = '';
    if (on) { this.app.snd.play('open'); this.games.look(); this.friends(); }
    void t;
  }
  /** Список друзей пришёл или кого-то уже зовём. Пока он тот же или палец лежит на окне, его не трогаем: иначе прокрутка прыгает, а нажатие пропадает. */
  friends() {
    if (!this.e || !this.picking) return;
    const { pick } = this.e, key = this.games.folk, top = pick.querySelector('.list')?.scrollTop ?? 0;
    if (pick.dataset.key === key || pick.dataset.key && this.app.ui.win.held) return;
    pick.dataset.key = key;
    pick.replaceChildren(h('header', {}, h('b', {}, 'Кого позвать?'), h('button', { class: 'x', type: 'button', 'aria-label': 'Закрыть', onclick: () => this.pick(false) })), h('div', { class: 'list' }, this.games.friends())); pick.querySelector('.list')!.scrollTop = top;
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
    for (const q of [this.mine, this.pal]) if (performance.now() - q.since > 1500) q.cloud.hidden = true;           // слова прочитаны, а на телефоне они лежат прямо на поле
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
  private chord(t: Table, i: number, c: string) {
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
