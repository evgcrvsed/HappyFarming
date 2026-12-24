// Общий чат: переписка в окошке, новые слова рядом с кнопкой и облачка над теми, кто стоит на той же ферме.
import { cleanSay, SAY, type Say } from '../shared/live.ts';
import type { App } from './app.ts';
import { clamp, h, svg } from './dom.ts';
import { post } from './net.ts';
import type { Walker } from './sim.ts';

const KEEP = 200, TITLE = document.title, TINTS = ['#a4472f', '#3b6f9a', '#4c7a33', '#8a5a1f', '#7a4a8c', '#2f7a72', '#9c3f63', '#5b5f2a'];
const tint = (who: string) => TINTS[[...who].reduce((a, c) => a * 31 + c.codePointAt(0)! >>> 0, 7) % TINTS.length];
const clock = (t: number) => new Date(t * 1000).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });
function day(t: number): string {
  const d = new Date(t * 1000), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  return days < 1 ? 'Сегодня' : days < 2 ? 'Вчера' : d.toLocaleDateString('ru', { day: 'numeric', month: 'long' });
}
const SEND = '<path d="M3.5 11.2 20 3.6c.6-.3 1.2.3.9.9l-7.6 16.5c-.3.6-1.1.6-1.3 0l-2.2-6.8-6.8-2.2c-.6-.2-.6-1 0-1.3z" fill="currentColor"/>';
export const CHAT = '<path d="M20 5C10.6 5 3.6 10.9 3.6 18.3c0 4.3 2.3 8 6 10.4-.1 2.5-1.2 4.8-3.2 6.7 4 0 7.4-1.3 9.9-3.7 1.2.2 2.4.3 3.7.3 9.4 0 16.4-6 16.4-13.5S29.4 5 20 5z" fill="#ffe9c9" stroke="#a9683a" stroke-width="2.4" stroke-linejoin="round"/><path d="M8.2 13.5C10.3 10 14.7 8 20 8" fill="none" stroke="#fffaf0" stroke-width="2.2" stroke-linecap="round"/><circle cx="12.6" cy="18.7" r="2.5" fill="#d9774f"/><circle cx="20" cy="18.7" r="2.5" fill="#d9774f"/><circle cx="27.4" cy="18.7" r="2.5" fill="#d9774f"/>';

interface Cloud { el: HTMLElement; k: () => Walker | undefined; up: number; till: number; w: number; h: number }
interface Mine { key: string; text: string; bad: string }

export class Chat {
  /** Сколько непрочитанного. */
  unread = 0;
  /** Новые сообщения, пока чат закрыт: их кладёт на место интерфейс. */
  heard = h('div', { class: 'heard' });
  el: HTMLElement;
  private sky = h('div', { class: 'sky', 'aria-hidden': 'true' });
  private app: App;
  private list: Say[] = [];
  private seen = -1;                                           // последнее прочитанное, -1 - на этом устройстве чат ещё не открывали
  private from = 0;                                            // сообщения до этого номера остались на прошлой ферме
  private place = ''; private t0 = performance.now();
  private mine: Mine[] = [];                                   // мои слова, которые ещё не дошли до сервера
  private clouds = new Map<string, Cloud>();
  private log = h('div', { class: 'log', role: 'log', 'aria-label': 'Сообщения' });
  private lines = h('div', { class: 'lines' }); private tail = h('div', { class: 'lines' });
  private field = h('input', { type: 'text', maxlength: SAY, placeholder: 'Сообщение всем', 'aria-label': 'Сообщение', autocomplete: 'off', enterkeyhint: 'send' });
  private hush = h('button', { class: 'hush', type: 'button', hidden: true, onclick: () => { this.quiet.hidden = !this.quiet.hidden; } });
  private quiet = h('div', { class: 'quiet', hidden: true });
  private low = true;                                          // переписка прокручена до конца

  constructor(app: App) {
    this.app = app;
    try { this.seen = Number(localStorage.getItem('chat') ?? -1); this.from = Number(localStorage.getItem('chat-from')) || 0; } catch { /* приватный режим */ }
    this.log.append(this.lines, this.tail);
    this.el = h('section', { class: 'chat panel', 'aria-label': 'Чат', hidden: true },
      h('header', {}, h('b', {}, 'Чат'), this.hush, h('button', { class: 'x', type: 'button', 'aria-label': 'Закрыть чат', onclick: () => this.close() })), this.quiet, this.log,
      h('form', { onsubmit: (e: Event) => { e.preventDefault(); this.submit(); } }, this.field, h('button', { class: 'btn', type: 'submit', 'aria-label': 'Отправить' }, svg(SEND, 22, 24))));
    document.body.append(this.sky, this.el);
    this.field.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); this.close(); } });
    this.log.addEventListener('scroll', () => { this.low = this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight < 40; }, { passive: true });
    new ResizeObserver(() => { if (this.low) this.down(); }).observe(this.log);
    document.addEventListener('visibilitychange', () => this.mark());
    // клавиатура телефона закрывает низ страницы: держим чат над ней
    const v = window.visualViewport, fit = () => { const s = this.el.style, all = document.documentElement.clientHeight; s.setProperty('--kb', `${Math.max(0, Math.round(all - v!.height - v!.offsetTop))}px`); s.setProperty('--see', `${Math.round(v!.height)}px`); };
    if (v) { v.addEventListener('resize', fit); v.addEventListener('scroll', fit); fit(); }
  }
  get isOpen() { return !this.el.hidden; }

  // ------------------------------------------------------------ окошко
  open() {
    if (this.isOpen) { this.field.focus({ preventScroll: true }); return; }
    this.app.ui.shut(); this.el.hidden = false; this.heard.replaceChildren(); this.quiet.hidden = true;
    this.draw(); this.low = true; this.down(); this.mark(); this.app.snd.play('open');
    if (matchMedia('(pointer: fine)').matches) this.field.focus({ preventScroll: true });              // на телефоне клавиатура закрыла бы половину экрана
  }
  close() { if (!this.isOpen) return; this.field.blur(); this.el.hidden = true; this.app.snd.play('close'); this.mark(); }
  /** Палец на карте: клавиатура больше не нужна. */
  rest() { if (document.activeElement === this.field) this.field.blur(); }
  private down() { this.log.scrollTop = this.log.scrollHeight; }

  /** Все сообщения заново: открыли чат или кого-то заглушили. */
  draw() {
    const { mute } = this.app.g.s.opts, shown = this.list.filter(m => !this.muted(m.who));
    this.hush.hidden = !mute.length; this.hush.textContent = `Заглушены: ${mute.length}`; if (!mute.length) this.quiet.hidden = true;
    this.quiet.replaceChildren(h('small', {}, 'Нажми на имя, чтобы снова слышать'), ...mute.map(who => h('button', { class: 'chip', type: 'button', onclick: () => this.mute(who, false) }, who)));
    this.lines.replaceChildren(...shown.flatMap((m, i) => this.row(m, shown[i - 1])), ...(shown.length ? [] : [h('p', { class: 'note' }, 'Пока тихо. Напиши первым, и тебя увидят все, кто в игре.')]));
    this.pending();
  }
  private row(m: Say, prev?: Say): HTMLElement[] {
    const me = m.who === this.app.login, fresh = !prev || day(prev.at) !== day(m.at), next = !fresh && prev!.who === m.who && m.at - prev!.at < 300;
    const el = h('div', { class: `line${me ? ' me' : ''}${next ? ' next' : ''}` }, !me && !next && h('button', { class: 'who', type: 'button', style: `color:${tint(m.who)}` }, m.who), h('p', {}, m.text, h('time', {}, clock(m.at))));
    if (!me) el.addEventListener('click', () => this.menu(el, m.who));
    return fresh ? [h('div', { class: 'day' }, day(m.at)), el] : [el];
  }
  /** Нажали на чужое сообщение: можно прийти к этому игроку в гости или больше его не слышать. */
  private menu(el: HTMLElement, who: string) {
    if (getSelection()?.toString()) return;                    // выделяют текст, чтобы скопировать
    const old = el.querySelector('.doing'), { app } = this;
    for (const a of this.log.querySelectorAll('.doing')) a.remove();
    if (old) return;
    const act = (text: string, cls: string, fn: () => void) => h('button', { class: 'btn small ' + cls, type: 'button', onclick: (e: Event) => { e.stopPropagation(); fn(); } }, text), there = app.g.visit?.real && app.g.visit.name === who;
    const acts = h('div', { class: 'doing' }, !there && act('В гости', '', () => { acts.remove(); if (document.body.classList.contains('phone')) this.close(); app.guests.visit(who); }), act('Заглушить', 'gray', () => this.mute(who, true)));
    el.append(acts); acts.scrollIntoView({ block: 'nearest' });
  }

  // ------------------------------------------------------------ кого не слышно
  muted(who: string) { return this.app.g.s.opts.mute.includes(who); }
  mute(who: string, on: boolean) {
    const { g, ui, snd } = this.app, o = g.s.opts;
    o.mute = o.mute.filter(n => n !== who); if (on) o.mute.push(who);
    if (o.mute.length > 300) o.mute.shift();
    g.dirty++; snd.play('click');
    if (on) { this.clouds.get(who)?.el.remove(); this.clouds.delete(who); for (const e of [...this.heard.children]) if ((e as HTMLElement).dataset.who === who) e.remove(); }
    ui.toast(on ? `${who}: сообщения больше не видны` : `${who}: сообщения снова видны`);
    if (this.isOpen) this.draw();
    this.mark();
  }

  // ------------------------------------------------------------ что пришло
  private add(m: Say): boolean {
    if (m?.id <= this.from) return false;
    if (!Number.isInteger(m?.id) || typeof m.who !== 'string' || typeof m.text !== 'string' || this.list.some(q => q.id === m.id)) return false;
    const last = this.list.at(-1);
    this.list.push(m);
    if (last && last.id > m.id) this.list.sort((a, b) => a.id - b.id);
    if (this.list.length > KEEP) this.list.splice(0, this.list.length - KEEP);
    this.app.keeper.said = this.list.at(-1)!.id;
    return true;
  }
  /** Связь установлена: приходит то, чего здесь ещё не было. */
  hello(list: Say[]) {
    if (list.length && list.at(-1)!.id < this.from) this.from = 0;                                  // на сервере другая переписка: номера начались заново
    const had = this.list.length, fresh = list.filter(m => this.add(m)), last = this.list.at(-1)?.id ?? 0;
    if (!had && (this.seen < 0 || this.seen > last)) { this.seen = last; this.store(); }                // на новом устройстве старая переписка непрочитанной не считается
    if (fresh.length && this.isOpen) { this.draw(); if (this.low) this.down(); }
    this.mark();
  }
  hear(m: Say) {
    if (!this.add(m)) return;
    const { app } = this, me = m.who === app.login, i = this.mine.findIndex(q => me && cleanSay(q.text) === m.text);
    if (i >= 0) { this.mine.splice(i, 1); this.pending(); }
    if (this.muted(m.who)) return;
    if (this.isOpen) {
      const shown = this.list.filter(q => !this.muted(q.who));
      if (shown.length < 2) this.draw(); else this.lines.append(...this.row(m, shown.at(-2)));
      if (this.low || me) this.down();
    }
    const near = this.speak(m.who, m.text);
    if (!me) { if (!this.isOpen && !near) this.peek(m); app.snd.play('notify', this.isOpen ? .35 : .6); }
    this.mark();
  }
  private store() { try { localStorage.setItem('chat', String(this.seen)); localStorage.setItem('chat-from', String(this.from)); } catch { /* приватный режим */ } }
  /** Перешли на другую ферму: разговор там начинается с чистого листа. */
  private clear() {
    this.from = Math.max(this.from, this.list.at(-1)?.id ?? 0); this.seen = Math.max(this.seen, this.from); this.store();
    this.list = []; this.heard.replaceChildren();
    for (const c of this.clouds.values()) c.el.remove();
    this.clouds.clear(); this.mark();
    if (this.isOpen) this.draw();
  }
  /** Пересчитывает непрочитанное. Пока игра свёрнута, число видно и на вкладке браузера. */
  mark() {
    const last = this.list.at(-1)?.id ?? 0;
    if (this.isOpen && !document.hidden && last > this.seen) { this.seen = last; this.store(); }
    this.unread = this.list.filter(m => m.id > this.seen && m.who !== this.app.login && !this.muted(m.who)).length;
    document.title = document.hidden && this.unread ? `(${this.unread}) ${TITLE}` : TITLE;
  }
  /** Новое сообщение ненадолго показывается рядом с кнопкой чата. */
  private peek(m: Say) {
    const el = h('button', { class: 'said panel', type: 'button', 'data-who': m.who, onclick: () => this.open() }, h('b', { style: `color:${tint(m.who)}` }, m.who), ' ', m.text);
    this.heard.append(el);
    while (this.heard.children.length > 3) this.heard.firstElementChild!.remove();
    setTimeout(() => { el.classList.add('gone'); setTimeout(() => el.remove(), 300); }, 6000 + m.text.length * 40);
  }

  // ------------------------------------------------------------ отправка
  private submit() {
    const text = this.field.value.trim();
    if (!text) { if (matchMedia('(pointer: fine)').matches) this.close(); return; }
    this.field.value = '';
    this.send({ key: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), text, bad: '' });
  }
  private async send(p: Mine) {
    if (!this.mine.includes(p)) this.mine.push(p);
    p.bad = ''; this.pending(); this.down();
    try {
      const r = await post('say', { lease: this.app.keeper.lease, text: p.text, key: p.key }, 9000);
      if (r.no) p.bad = r.no; else { this.mine = this.mine.filter(q => q !== p); if (r.id) this.hear(r); }
    } catch { p.bad = 'Не отправлено'; }
    this.pending();
  }
  /** Мои слова в пути. Не дошли - можно повторить или убрать. */
  private pending() {
    this.tail.replaceChildren(...this.mine.map(p => h('div', { class: 'line me wait' + (p.bad ? ' bad' : '') }, h('p', {}, p.text), p.bad && h('div', { class: 'doing' }, h('small', {}, p.bad), h('button', { class: 'btn small', type: 'button', onclick: () => this.send(p) }, 'Повторить'), h('button', { class: 'btn small gray', type: 'button', onclick: () => { this.mine = this.mine.filter(q => q !== p); this.pending(); } }, 'Убрать')))));
    if (this.low) this.down();
  }

  // ------------------------------------------------------------ облачка над головами
  /** Слова игрока who над его головой. Возвращает, видно ли его сейчас на экране. */
  private speak(who: string, text: string): boolean {
    const { w, sim, login } = this.app, me = who === login;
    this.say(who, text, () => me ? sim.me : w.folk.get(who)?.k, me ? 80 : 101);
    const q = w.folk.get(who)?.k, k = me ? sim.me : q?.seen ? q : null, p = k && w.screenOf(k.x, k.y);
    return !!p && p.x > 0 && p.y > 40 && p.x < innerWidth && p.y < innerHeight;
  }
  /** Облачко со словами над тем, кого вернёт k. up - где у него макушка. */
  say(id: string, text: string, k: () => Walker | undefined, up: number) {
    this.clouds.get(id)?.el.remove(); this.clouds.delete(id);
    if (document.hidden || !k()) return;
    const el = h('div', { class: 'cloud' }, h('p', {}, text)); this.sky.append(el);
    this.clouds.set(id, { el, k, up, till: performance.now() + Math.min(11000, 3500 + text.length * 70), w: el.offsetWidth, h: el.offsetHeight });
  }
  tick() {
    const v = this.app.g.visit, here = v ? `${v.real ? '@' : ''}${v.name}` : '';
    if (here !== this.place) { this.place = here; if (performance.now() - this.t0 > 6000) this.clear(); }                // сразу после загрузки страница сама возвращается туда, где игрок был
    if (!this.clouds.size) return;
    const { w } = this.app, t = performance.now(), z = w.cam.z, put: { x: number; y: number; w: number; h: number }[] = [], all: [Cloud, number, number, number][] = [];
    const phone = document.body.classList.contains('phone'), roof = phone ? this.app.g.visit ? 136 : 80 : 90;      // выше стоят карточка и кнопки
    for (const [id, c] of this.clouds) {
      const k = c.k();
      if (!k || t > c.till) { c.el.remove(); this.clouds.delete(id); continue; }
      const p = w.screenOf(k.x, k.y); all.push([c, p.x, p.y - c.up * z - 8, p.y + 10 * z + 12]);
    }
    // кто ниже на экране, тот ближе: его слова остаются на месте, а соседские поднимаются выше
    for (const [c, px, py, feet] of all.sort((a, b) => b[2] - a[2])) {
      const x = clamp(px, c.w / 2 + 6, innerWidth - c.w / 2 - 6), under = py - c.h < roof; let y = under ? Math.max(feet, roof) + c.h : py;      // над головой нет места - слова под ногами
      c.el.classList.toggle('under', under);
      for (const q of under ? [] : put) if (Math.abs(q.x - x) < (q.w + c.w) / 2 + 4 && y > q.y - q.h - 6 && y - c.h < q.y + 6) y = q.y - q.h - 8;
      put.push({ x, y, w: c.w, h: c.h });
      c.el.style.visibility = px < -60 || px > innerWidth + 60 || py < -40 || py > innerHeight + 60 ? 'hidden' : '';
      c.el.style.setProperty('--tail', `${clamp(px - x, 18 - c.w / 2, c.w / 2 - 18)}px`);
      c.el.style.transform = `translate(${Math.round(x - c.w / 2)}px,${Math.round(y - c.h)}px)`;
    }
  }
}
