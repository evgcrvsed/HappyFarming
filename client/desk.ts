// Стол мини-игры на экране: кто за ним сидит, что говорят друг другу, кого позвать и что подсказывает Иван. Поле и кнопки для него каждая игра добавляет сама: mines.ts, а для игр, где ходят по очереди, duel.ts.
import { over, took, type Game, type Seat, type Table } from '../shared/table.ts';
import type { App } from './app.ts';
import { icon } from './assets.ts';
import { SEND } from './chat.ts';
import { face } from './doll.ts';
import { h, svg, touch, type Kid } from './dom.ts';
import type { Games } from './games.ts';

const SPEAK = '<path d="M20 6C11 6 4 11.6 4 18.7c0 4 2.2 7.6 5.7 9.9 0 2.4-1.1 4.6-3 6.4 3.8 0 7-1.2 9.4-3.5 1.3.3 2.6.4 3.9.4 9 0 16-5.7 16-13.2S29 6 20 6z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>';
const two = (n: number) => String(n).padStart(2, '0');
/** 75 секунд это 1:15, а час с минутой 1:01:00. */
export const clock = (sec: number) => { const s = Math.floor(sec), m = Math.floor(s / 60); return m < 60 ? `${m}:${two(s % 60)}` : `${Math.floor(m / 60)}:${two(m % 60)}:${two(s % 60)}`; };

/** Место за столом: лицо, имя, что под ним написано, и облачко со словами. */
export interface Chair { el: HTMLElement; mug: HTMLCanvasElement; name: HTMLElement; note: HTMLElement; cloud: HTMLElement; look: string; since: number; till: number }

export abstract class Desk<T extends Table> {
  /** Что открыто поверх поля: кого позвать, во что ещё сыграть или по каким правилам. */
  picking: '' | 'mate' | 'game' | 'rules' = '';
  protected app: App; protected games: Games;
  protected t: T | null = null;
  protected e: Record<'root' | 'stat' | 'time' | 'board' | 'field' | 'mate' | 'face' | 'words' | 'again' | 'tools' | 'quit' | 'swap' | 'pick' | 'talk' | 'empty', HTMLElement> | null = null;
  protected mine!: Chair; protected pal!: Chair;
  private shape: ResizeObserver | null = null;
  private said = ''; private sure = 0; private armed = '';

  constructor(app: App, games: Games) { this.app = app; this.games = games; }

  // ------------------------------------------------------------ что у каждой игры своё
  /** Слова, которые можно сказать одним нажатием. */
  protected abstract phrases: string[];
  /** Счёт, кнопки и слои поля. */
  protected abstract build(): void;
  /** Размер клетки под место на экране. */
  protected abstract fit(): void;
  /** Что изменилось на поле. fresh - началась новая игра, или стол только что открыли. */
  protected abstract show(t: T, was: T | null, fresh: boolean): void;
  /** Что написано под именем, когда игрок на связи. */
  protected abstract note(s: Seat, me: boolean): Kid[];
  /** Настроение Ивана и его слова. */
  protected abstract words(t: T, me?: Seat, pal?: Seat): [string, string];
  /** Сколько секунд идёт игра. */
  protected seconds(t: T) { return t.phase === 'new' ? 0 : over(t) ? took(t) : Math.max(0, this.app.keeper.time - t.t0); }
  /** Лист с правилами, если их у игры можно выбирать. */
  protected rules() {}
  /** Уйти: надпись на кнопке, о чём переспросить и что сделать. */
  protected parting(t: T): [string, string, () => void] { return ['Выйти', over(t) ? '' : 'Точно выйти?', () => this.games.quit()]; }

  /** Что выбрано для новой партии: уходит вместе с «Ещё раз» и с приглашением. */
  get wish(): object { return {}; }
  /** Сколько миллисекунд ещё едет фигура, которой походил соперник. */
  get flight() { return 0; }
  /** Мелко дрожит, как телефон. */
  protected shake(...list: HTMLElement[]) { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) for (const el of list) el.animate([0, -3, 3, -3, 3, -2, 2, 0].map(x => ({ translate: `${x}px` })), 340); }
  /** Теперь мой ход: вздрагивают поле и моё место. */
  shiver() { if (this.e) this.shake(this.e.field, this.mine.el); }

  get alive() { return !!this.e?.root.isConnected; }
  close() { this.shape?.disconnect(); this.shape = null; this.e = null; this.t = null; this.picking = ''; }

  open(t: T): HTMLElement {
    this.close(); this.said = ''; this.sure = 0;
    const { app } = this, say = h('input', { type: 'text', maxlength: 90, placeholder: 'Сказать…', 'aria-label': 'Сказать другу', autocomplete: 'off', enterkeyhint: 'send' });
    const speak = (text: string) => { if (!text.trim()) return; this.say(app.login, text.trim()); this.games.act('say', { text }); e.root.classList.remove('chatting'); };
    this.mine = this.chair('me'); this.pal = this.chair('pal');
    const e = this.e = {
      root: h('div', { class: `desk ${t.game}` }), stat: h('div', { class: 'stat' }), time: h('b', { class: 'time' }), board: h('div', { class: 'board' }), field: h('div', { class: 'field' }), mate: h('div', { class: 'mate' }),
      face: icon(app.art, 'ivan_face_smile', 74, 84), words: h('p'), again: h('div', { class: 'again' }), tools: h('div'), pick: h('div', { class: 'invite', hidden: true }),
      quit: h('button', { class: 'btn small gray quit', type: 'button', onclick: () => this.leave() }),
      swap: h('button', { class: 'btn small gray swap', type: 'button', onclick: () => this.pick('game') }, 'Другая игра'),
      empty: h('button', { class: 'vacant', type: 'button', onclick: () => this.pick('mate') }, h('i', {}, '+'), h('span', {})),
      talk: h('div', { class: 'speech' }, h('div', { class: 'pick' }, this.phrases.map(p => h('button', { class: 'chip', type: 'button', onclick: (q: Event) => speak((q.currentTarget as HTMLElement).textContent!) }, p))), h('form', { onsubmit: (q: Event) => { q.preventDefault(); speak(say.value); say.value = ''; if (touch || t.game === 'snake') say.blur(); } }, say, h('button', { class: 'btn', type: 'submit', 'aria-label': 'Сказать' }, svg(SEND, 20, 24)))),
    };
    const chat = h('button', { class: 'btn small gray speak', type: 'button', 'aria-label': 'Сказать другу', onclick: () => { app.snd.play('click'); e.root.classList.toggle('chatting'); } }, svg(SPEAK, 24, 40));
    e.board.append(e.field); e.mate.append(this.pal.el, e.empty);
    e.root.append(h('div', { class: 'col-me' }, this.mine.el, e.stat), e.board, h('div', { class: 'col-pal' }, e.mate), h('div', { class: 'ivan-says' }, e.face, e.words, e.again), h('div', { class: 'low' }, e.tools, e.swap, chat, e.quit), e.talk, e.pick);
    this.build();
    e.board.addEventListener('contextmenu', q => q.preventDefault());
    this.shape = new ResizeObserver(() => { if (this.e && this.t) this.fit(); }); this.shape.observe(e.board);
    this.sync(t);
    return e.root;
  }
  private chair(cls: string): Chair {
    const mug = h('canvas', { width: 128, height: 128, class: 'mug' }), name = h('b'), note = h('small'), cloud = h('p', { class: 'words', hidden: true });
    return { el: h('div', { class: 'chair ' + cls }, mug, h('div', { class: 'name' }, name, note), cloud), mug, name, note, cloud, look: '', since: 0, till: 0 };
  }
  /** Начатую игру бросаем только со второго нажатия. */
  private leave() {
    const { t } = this; if (!t) return;
    const [, ask, go] = this.parting(t);
    if (!ask || Date.now() - this.sure < 3500) { this.sure = 0; go(); return; }
    this.sure = Date.now(); this.armed = ask; this.e!.quit.textContent = ask; this.app.snd.play('click');
    setTimeout(() => { if (this.e && this.t && Date.now() - this.sure > 3400) this.e.quit.textContent = this.parting(this.t)[0]; }, 3500);
  }

  // ------------------------------------------------------------ что изменилось
  sync(t: T) {
    const e = this.e, was = this.t;
    if (!e) return;
    const { me, pal } = this.games;
    this.t = t;
    e.root.classList.toggle('over', over(t)); e.root.classList.toggle('both', !!pal); e.root.dataset.phase = t.phase;
    this.pal.el.hidden = !pal; e.empty.hidden = !!pal; e.empty.classList.toggle('wait', !!t.calls.length);
    e.empty.lastElementChild!.replaceChildren(...(t.calls.length ? [h('b', {}, t.calls.join(', ')), h('small', {}, 'жду ответа')] : ['Позвать друга']));
    if (this.picking === 'game' ? !pal || !over(t) : this.picking === 'mate' ? pal : this.picking === 'rules' && t.phase === 'play') this.pick('');
    this.show(t, was, !was || was.id !== t.id || was.round !== t.round);
    this.seat(this.mine, me, true); this.seat(this.pal, pal, false);
    const [name, ask] = this.parting(t); if (over(t) || Date.now() - this.sure > 3400 || ask !== this.armed) { this.sure = 0; e.quit.textContent = name; }      // друг вернулся, и теперь это уже не «Выйти», а «Сдаться»: переспросим заново
    if (over(t) && was && !over(was)) this.unchat();
    this.advise(); this.tick();
  }
  /** Иван подсказывает и болеет за игроков. */
  protected advise() {
    const { e, t } = this; if (!e || !t) return;
    const [mood, text] = this.words(t, this.games.me, this.games.pal);
    if (this.said === text) return;
    this.said = text; e.words.textContent = text; this.app.ui.speak(e.face, mood, text);
  }
  protected seat(c: Chair, s: Seat | undefined, me: boolean) {
    if (!s) return;
    const look = JSON.stringify(s.look), lost = s.state === 'off' || me && !this.app.keeper.linked;
    if (c.look !== look) { c.look = look; face(this.app.art.closet, this.app.art, c.mug, s.look).catch(() => {}); }
    c.el.dataset.side = s.side; c.name.textContent = me ? 'Ты' : s.login; c.el.classList.toggle('off', s.state !== 'here' || lost);
    c.note.replaceChildren(); for (const k of lost ? ['нет связи'] : s.state === 'away' ? [h('span', { class: 'long' }, 'игра свёрнута'), h('span', { class: 'short' }, 'пауза')] : this.note(s, me)) if (k) c.note.append(k as Node | string);
  }
  /** Победа: сыплется конфетти. */
  protected cheer() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const { board } = this.e!, rain = h('div', { class: 'rain' });
    board.append(rain); setTimeout(() => rain.remove(), 4000);
    for (let i = 0; i < 26; i++) {
      const bit = icon(this.app.art, `fx_confetti${i % 3 + 1}`, 20), x = Math.random() * 100, turn = Math.random() * 720 - 360, out = h('i', { class: 'bit', style: `left:${x}%` }, bit);
      rain.append(out);
      out.animate([{ transform: 'translateY(-40px) rotate(0deg)', opacity: 1 }, { transform: `translate(${Math.random() * 90 - 45}px, ${board.clientHeight + 30}px) rotate(${turn}deg)`, opacity: .9 }], { duration: 1700 + Math.random() * 1400, delay: Math.random() * 500, easing: 'cubic-bezier(.3,.1,.7,1)', fill: 'both' });
    }
  }
  /** Слова у лица того, кто их сказал. */
  say(who: string, text: string) {
    const c = who === this.app.login ? this.mine : this.pal;
    if (!this.e) return;
    c.cloud.textContent = text; c.cloud.hidden = false; c.since = performance.now(); c.till = c.since + 3500 + text.length * 70;
    c.cloud.animate([{ opacity: 0, scale: .8 }, { opacity: 1, scale: 1 }], 160);
  }
  /** Слова прочитаны, а на телефоне они лежат прямо на поле. */
  protected hushed() { this.unchat(); for (const q of [this.mine, this.pal]) if (performance.now() - q.since > 1500) q.cloud.hidden = true; }
  /** На телефоне готовые слова лежат поверх поля. Убираем их, если игрок сейчас ничего не пишет. */
  protected unchat() { const { root, talk } = this.e!; if (!talk.contains(document.activeElement)) root.classList.remove('chatting'); }
  tick() {
    const { e, t } = this, now = performance.now();
    if (!e || !t) return;
    const text = clock(this.seconds(t)), season = this.app.w.year.season();
    if (e.time.textContent !== text) e.time.textContent = text;
    if (e.root.dataset.season !== season) e.root.dataset.season = season;
    for (const c of [this.mine, this.pal]) if (!c.cloud.hidden && now > c.till) c.cloud.hidden = true;
    this.friends();
    const lost = !this.app.keeper.linked;                                          // без связи ходы не доходят: скажем об этом и сами
    if (e.root.classList.contains('lost') !== lost) { e.root.classList.toggle('lost', lost); this.seat(this.mine, this.games.me, true); }
  }

  // ------------------------------------------------------------ кого позвать и во что ещё сыграть
  /** Открывает список поверх поля, а если он уже открыт, закрывает. */
  pick(what: Desk<T>['picking']) {
    const { pick } = this.e!, { games } = this, { snd } = this.app;
    this.picking = this.picking === what ? '' : what; pick.hidden = !this.picking; pick.dataset.key = '';
    if (this.picking) snd.play('open');
    if (this.picking === 'mate') { games.look(); this.friends(); }
    if (this.picking === 'rules') this.rules();
    if (this.picking === 'game') this.sheet('Во что сыграем?', h('div', { class: 'rooms' }, games.others(this.t!.game).map(([game, name]) => h('button', { class: 'item', type: 'button', onclick: () => { snd.play('click'); games.act('again', { game }); } }, games.pic(game, 46), h('b', {}, name)))));
  }
  protected sheet(title: string, ...kids: Kid[]) { this.e!.pick.replaceChildren(h('header', {}, h('b', {}, title), h('button', { class: 'x', type: 'button', 'aria-label': 'Закрыть', onclick: () => this.pick('') })), h('div', { class: 'list' }, ...kids)); }
  /** Список друзей пришёл или кого-то уже зовём. Пока он тот же или палец лежит на окне, его не трогаем: иначе прокрутка прыгает, а нажатие пропадает. */
  friends() {
    if (!this.e || this.picking !== 'mate') return;
    const { pick } = this.e, key = this.games.folk, top = pick.querySelector('.list')?.scrollTop ?? 0;
    if (pick.dataset.key === key || pick.dataset.key && this.app.ui.win.held) return;
    pick.dataset.key = key;
    this.sheet('Кого позвать?', this.games.friends()); pick.querySelector('.list')!.scrollTop = top;
  }
}
