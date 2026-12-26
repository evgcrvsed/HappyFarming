// Чат: общий на весь сервер и свой на каждой ферме. Переписка в окошке, новые слова рядом с кнопкой и облачка над теми, кто стоит рядом.
import { cleanSay, SAY, type Say } from '../shared/live.ts';
import type { App } from './app.ts';
import { clamp, h, svg } from './dom.ts';
import { GAMES } from './games.ts';
import { post } from './net.ts';
import { AWAY } from '../shared/nick.ts';
import type { Walker } from './sim.ts';

const KEEP = 200, TITLE = document.title, TINTS = ['#a4472f', '#3b6f9a', '#4c7a33', '#8a5a1f', '#7a4a8c', '#2f7a72', '#9c3f63', '#5b5f2a'];
const tint = (who: string) => TINTS[[...who].reduce((a, c) => a * 31 + c.codePointAt(0)! >>> 0, 7) % TINTS.length];
const clock = (t: number) => new Date(t * 1000).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });
function day(t: number): string {
  const d = new Date(t * 1000), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  return days < 1 ? 'Сегодня' : days < 2 ? 'Вчера' : d.toLocaleDateString('ru', { day: 'numeric', month: 'long' });
}
const MUTED = '<path d="M5 15h6l8-7v24l-8-7H5z" fill="currentColor"/><path d="M25 15l10 10M35 15L25 25" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" fill="none"/>';
export const SEND = '<path d="M3.5 11.2 20 3.6c.6-.3 1.2.3.9.9l-7.6 16.5c-.3.6-1.1.6-1.3 0l-2.2-6.8-6.8-2.2c-.6-.2-.6-1 0-1.3z" fill="currentColor"/>';
export const CHAT = '<path d="M20 5C10.6 5 3.6 10.9 3.6 18.3c0 4.3 2.3 8 6 10.4-.1 2.5-1.2 4.8-3.2 6.7 4 0 7.4-1.3 9.9-3.7 1.2.2 2.4.3 3.7.3 9.4 0 16.4-6 16.4-13.5S29.4 5 20 5z" fill="#ffe9c9" stroke="#a9683a" stroke-width="2.4" stroke-linejoin="round"/><path d="M8.2 13.5C10.3 10 14.7 8 20 8" fill="none" stroke="#fffaf0" stroke-width="2.2" stroke-linecap="round"/><circle cx="12.6" cy="18.7" r="2.5" fill="#d9774f"/><circle cx="20" cy="18.7" r="2.5" fill="#d9774f"/><circle cx="27.4" cy="18.7" r="2.5" fill="#d9774f"/>';

interface Cloud { el: HTMLElement; k: () => Walker | undefined; up: number; till: number; w: number; h: number }
interface Mine { key: string; text: string; at: number; bad: string; here?: string }
/** all - слышат все на сервере, near - только те, кто сейчас на той же ферме. */
type Kind = 'all' | 'near';
/** Один разговор. seen - последнее прочитанное, mine - мои слова, которые ещё не дошли до сервера, draft - недописанное. */
interface Talk { list: Say[]; seen: number; unread: number; mine: Mine[]; draft: string; tab: HTMLElement; count: HTMLElement }
const HINT = { all: 'Сообщение всем', near: 'Сообщение тем, кто рядом' };

export class Chat {
  /** Сколько непрочитанного. */
  unread = 0;
  /** Новые сообщения, пока чат закрыт: их кладёт на место интерфейс. */
  heard = h('div', { class: 'heard' });
  el: HTMLElement;
  private sky = h('div', { class: 'sky', 'aria-hidden': 'true' });
  private app: App;
  private talks: Record<Kind, Talk> = { all: this.talk('all', 'Общий'), near: this.talk('near', 'На ферме') };
  private kind: Kind = 'all';                                  // какой разговор открыт
  private place = ''; private tag = '';                        // где игрок сейчас и как эту ферму называет сервер
  private early: Say[] = [];                                   // слова с фермы, на которую ещё только переходим
  private kept: { place: string; list: Say[]; seen: number } | null = null; private t0 = performance.now();      // разговор на ферме до перезагрузки страницы
  private clouds = new Map<string, Cloud>();
  private log = h('div', { class: 'log', role: 'log', 'aria-label': 'Сообщения' });
  private lines = h('div', { class: 'lines' }); private tail = h('div', { class: 'lines' });
  private field = h('input', { type: 'text', maxlength: SAY, placeholder: HINT.all, 'aria-label': 'Сообщение', autocomplete: 'off', enterkeyhint: 'send' });
  private hush = h('button', { class: 'hush', type: 'button', hidden: true, onclick: () => { this.quiet.hidden = !this.quiet.hidden; } });
  private quiet = h('div', { class: 'quiet', hidden: true });
  private low = true;                                          // переписка прокручена до конца

  constructor(app: App) {
    this.app = app;
    // -1: на этом устройстве чат ещё не открывали
    try { this.talks.all.seen = Number(localStorage.getItem('chat') ?? -1); localStorage.removeItem('chat-from'); this.kept = JSON.parse(sessionStorage.getItem('near') || 'null'); } catch { /* приватный режим */ }
    this.log.append(this.lines, this.tail);
    this.el = h('section', { class: 'chat panel', 'aria-label': 'Чат', hidden: true },
      h('header', {}, h('div', { class: 'kinds', role: 'tablist' }, this.talks.all.tab, this.talks.near.tab), this.hush, h('button', { class: 'x', type: 'button', 'aria-label': 'Закрыть чат', onclick: () => this.close() })), this.quiet, this.log,
      h('form', { onsubmit: (e: Event) => { e.preventDefault(); this.submit(); } }, this.field, h('button', { class: 'btn', type: 'submit', 'aria-label': 'Отправить' }, svg(SEND, 22, 24))));
    document.body.append(this.sky, this.el);
    this.field.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); this.close(); } });
    this.log.addEventListener('scroll', () => { this.low = this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight < 40; }, { passive: true });
    new ResizeObserver(() => { if (this.low) this.down(); }).observe(this.log);
    document.addEventListener('visibilitychange', () => this.mark());
    // клавиатура телефона закрывает низ страницы: держим чат над ней
    const v = window.visualViewport, fit = () => { const { style: s, clientHeight: all } = document.documentElement; s.setProperty('--kb', `${Math.max(0, Math.round(all - v!.height - v!.offsetTop))}px`); s.setProperty('--see', `${Math.round(v!.height)}px`); };
    if (v) { v.addEventListener('resize', fit); v.addEventListener('scroll', fit); fit(); }
  }
  get isOpen() { return !this.el.hidden; }
  private talk(kind: Kind, name: string): Talk {
    const count = h('em', { hidden: true }), tab = h('button', { type: 'button', role: 'tab', 'aria-selected': String(kind === 'all'), onclick: () => { if (this.kind !== kind) this.app.snd.play('tab'); this.pick(kind); } }, name, count);
    return { list: [], seen: kind === 'all' ? -1 : 0, unread: 0, mine: [], draft: '', tab, count };
  }
  private get cur() { return this.talks[this.kind]; }
  /** Переключает разговор. Недописанное в каждом своё: чужие глаза не увидят того, что писалось соседу. */
  private pick(kind: Kind) {
    if (this.kind !== kind) { this.cur.draft = this.field.value; this.kind = kind; this.field.value = this.cur.draft; }
    for (const k of ['all', 'near'] as const) this.talks[k].tab.setAttribute('aria-selected', String(k === kind));
    this.field.placeholder = HINT[kind];
    this.draw(); this.low = true; this.down(); this.mark();
  }

  // ------------------------------------------------------------ окошко
  open(kind?: Kind) {
    if (this.isOpen && !kind) { this.field.focus({ preventScroll: true }); return; }
    const { all, near } = this.talks;
    this.app.ui.shut(); this.el.hidden = false; this.heard.replaceChildren(); this.quiet.hidden = true;
    this.pick(kind ?? (this.cur.unread ? this.kind : all.unread ? 'all' : near.unread ? 'near' : this.kind));              // сначала там, где есть новое
    this.app.snd.play('open');
    if (matchMedia('(pointer: fine)').matches) this.field.focus({ preventScroll: true });              // на телефоне клавиатура закрыла бы половину экрана
  }
  close() { if (!this.isOpen) return; this.field.blur(); this.el.hidden = true; this.app.snd.play('close'); this.mark(); }
  /** Палец на карте: клавиатура больше не нужна. */
  rest() { if (document.activeElement === this.field) this.field.blur(); }
  private down() { this.log.scrollTop = this.log.scrollHeight; }

  /** Все сообщения заново: открыли чат или кого-то заглушили. */
  draw() {
    const { mute } = this.app.g.s.opts, shown = this.cur.list.filter(m => !this.muted(m.who)), alone = ![...this.app.w.folk.values()].some(q => q.k.seen);
    this.hush.hidden = !mute.length; this.hush.replaceChildren(svg(MUTED, 22, 40), String(mute.length)); this.hush.setAttribute('aria-label', `Заглушены: ${mute.length}`); this.hush.title = 'Кого ты заглушил'; if (!mute.length) this.quiet.hidden = true;
    this.quiet.replaceChildren(h('small', {}, 'Нажми на имя, чтобы снова слышать'), ...mute.map(who => h('button', { class: 'chip', type: 'button', onclick: () => this.mute(who, false) }, who)));
    this.lines.replaceChildren(...shown.flatMap((m, i) => this.row(m, shown[i - 1])), ...(shown.length ? [] : [h('p', { class: 'note' }, this.kind === 'all' ? 'Пока тихо. Напиши первым, и тебя увидят все, кто в игре.'
      : alone ? 'Сейчас рядом никого. Здесь разговаривают те, кто стоит на одной ферме.' : 'Эти слова слышат только те, кто сейчас на этой ферме. Уйдёшь отсюда, и разговор сотрётся.')]));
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
    const { list } = this.talks[m?.here === undefined ? 'all' : 'near'];
    if (!Number.isInteger(m?.id) || typeof m.who !== 'string' || typeof m.text !== 'string' || list.some(q => q.id === m.id)) return false;
    const last = list.at(-1);
    list.push(m);
    if (last && last.id > m.id) list.sort((a, b) => a.id - b.id);
    if (list.length > KEEP) list.splice(0, list.length - KEEP);
    if (m.here === undefined) this.app.keeper.said = list.at(-1)!.id; else { this.app.keeper.near = list.at(-1)!.id; this.store(); }
    return true;
  }
  /** Связь установлена: приходит то, чего здесь ещё не было. */
  hello(list: Say[], near: Say[] = []) {
    const { all } = this.talks, had = all.list.length, fresh = [...list, ...near.filter(m => m.here === this.tag)].filter(m => this.add(m)), last = all.list.at(-1)?.id ?? 0;
    if (!had && (all.seen < 0 || all.seen > last)) { all.seen = last; this.store(); }                // на новом устройстве старая переписка непрочитанной не считается
    if (fresh.length && this.isOpen) { this.draw(); if (this.low) this.down(); }
    this.mark();
  }
  hear(m: Say) {
    if (m.here !== undefined && m.here !== this.tag) { this.early.push(m); if (this.early.length > 30) this.early.shift(); return; }
    if (!this.add(m)) return;
    const { app } = this, me = m.who === app.login, kind: Kind = m.here === undefined ? 'all' : 'near', t = this.talks[kind], i = t.mine.findIndex(q => me && cleanSay(q.text) === m.text);
    if (i >= 0) { t.mine.splice(i, 1); this.pending(); }
    if (this.muted(m.who)) return;
    if (this.isOpen && kind === this.kind) {
      const shown = t.list.filter(q => !this.muted(q.who));
      if (shown.length < 2) this.draw(); else this.lines.append(...this.row(m, shown.at(-2)));
      if (this.low || me) this.down();
    }
    const near = i >= 0 || this.speak(m.who, m.text);                    // свои слова над головой уже есть: они появились, как только их отправили
    if (!me) { if (!this.isOpen && !near) this.peek(m); app.snd.play('notify', this.isOpen ? .35 : .6); }
    this.mark();
  }
  private store() {
    const { all, near } = this.talks;
    try { localStorage.setItem('chat', String(all.seen)); sessionStorage.setItem('near', JSON.stringify({ place: this.place, list: near.list.slice(-60), seen: near.seen })); } catch { /* приватный режим */ }
  }
  /** Кто-то сменил имя: прежние слова подписаны новым. */
  renamed(from: string, to: string) {
    for (const m of [...this.talks.all.list, ...this.talks.near.list, ...this.early]) { if (m.who === from) m.who = to; if (m.here === from) m.here = to; }
    for (const p of this.talks.near.mine) if (p.here === from) p.here = to;
    if (this.tag === from) this.tag = to;
    if (this.place === from) this.place = to;
    this.clouds.get(from)?.el.remove(); this.clouds.delete(from);
    if (this.isOpen) this.draw();
    this.store();
  }
  /** Перешли на другую ферму: разговор на прошлой остаётся там, здесь он начинается с чистого листа. Общий чат никуда не девается. */
  private move(place: string, tag: string) {
    const t = this.talks.near, { keeper } = this.app, old = this.kept?.place === place && performance.now() - this.t0 < 15000 ? this.kept : null, soon = this.early.filter(m => m.here === tag);
    this.place = place; this.tag = tag; this.early = []; if (old) this.kept = null;                      // страница только что перезагрузилась, а игрок никуда не уходил
    t.list = old?.list ?? []; t.seen = old?.seen ?? 0; t.mine = []; t.draft = '';
    keeper.near = t.list.at(-1)?.id ?? Math.floor(keeper.time * 1000);
    for (const c of this.clouds.values()) c.el.remove();
    this.clouds.clear();
    for (const e of [...this.heard.children]) if (e.classList.contains('near')) e.remove();
    if (this.kind === 'near') { this.field.value = ''; if (this.isOpen) this.draw(); }
    this.store(); this.mark();
    for (const m of soon) this.hear(m);
  }
  /** Пересчитывает непрочитанное. Пока игра свёрнута, число видно и на вкладке браузера. */
  mark() {
    this.unread = 0;
    for (const t of Object.values(this.talks)) {
      const last = t.list.at(-1)?.id ?? 0;
      if (this.isOpen && t === this.cur && !document.hidden && last > t.seen) { t.seen = last; this.store(); }
      t.unread = t.list.filter(m => m.id > t.seen && m.who !== this.app.login && !this.muted(m.who)).length;
      t.count.textContent = t.unread > 99 ? '99+' : String(t.unread); t.count.hidden = !t.unread; this.unread += t.unread;
    }
    const { calling, turn, plea, waits, table } = this.app.games;
    document.title = !document.hidden ? TITLE : calling ? `${calling} зовёт играть!` : plea ? 'Друг ждёт ответа' : turn ? `Твой ход ${GAMES[table!.game].at}!` : waits ? 'Друг ждёт тебя в змейке!' : this.unread ? `(${this.unread}) ${TITLE}` : TITLE;
  }
  /** Новое сообщение ненадолго показывается рядом с кнопкой чата. */
  private peek(m: Say) {
    const near = m.here !== undefined, el = h('button', { class: 'said panel' + (near ? ' near' : ''), type: 'button', 'data-who': m.who, onclick: () => this.open(near ? 'near' : 'all') }, near && h('small', {}, 'на ферме '), h('b', { style: `color:${tint(m.who)}` }, m.who), ' ', m.text);
    this.heard.append(el);
    while (this.heard.children.length > 3) this.heard.firstElementChild!.remove();
    setTimeout(() => { el.classList.add('gone'); setTimeout(() => el.remove(), 300); }, 6000 + m.text.length * 40);
  }

  // ------------------------------------------------------------ отправка
  private submit() {
    const text = this.field.value.trim();
    if (!text) { if (matchMedia('(pointer: fine)').matches) this.close(); return; }
    this.field.value = '';
    this.send({ key: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), text, at: this.app.keeper.time, bad: '', ...(this.kind === 'near' ? { here: this.tag } : {}) });
  }
  private async send(p: Mine) {
    const t = this.talks[p.here === undefined ? 'all' : 'near'];
    if (!t.mine.includes(p)) t.mine.push(p);
    p.bad = ''; this.pending(); this.down(); this.speak(this.app.login, cleanSay(p.text));
    try {
      const r = await post('say', { lease: this.app.keeper.lease, text: p.text, key: p.key, here: p.here }, 9000);
      if (r.no) p.bad = r.no; else { t.mine = t.mine.filter(q => q !== p); if (r.id) this.hear(r); }
    } catch { p.bad = 'Не отправлено'; }
    if (p.bad) { this.clouds.get(this.app.login)?.el.remove(); this.clouds.delete(this.app.login); }
    this.pending();
  }
  /** Мои слова в пути: выглядят как отправленные и бледнеют, только если задержались. Не дошли - можно повторить или убрать. */
  private pending() {
    let prev = this.cur.list.filter(m => !this.muted(m.who)).at(-1);
    this.tail.replaceChildren(...this.cur.mine.flatMap(p => {
      const m: Say = { id: 0, who: this.app.login, text: cleanSay(p.text), at: p.at }, row = this.row(m, prev), el = row.at(-1)!;
      prev = m; el.classList.add('wait'); el.classList.toggle('bad', !!p.bad);
      if (p.bad) el.append(h('div', { class: 'doing' }, h('small', {}, p.bad), h('button', { class: 'btn small', type: 'button', onclick: () => this.send(p) }, 'Повторить'), h('button', { class: 'btn small gray', type: 'button', onclick: () => { const t = this.cur; t.mine = t.mine.filter(q => q !== p); this.pending(); } }, 'Убрать')));
      return row;
    }));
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
    const v = this.app.g.visit, tag = !v ? this.app.login : v.real ? v.name : AWAY, here = v && !v.real ? AWAY + v.name : tag;
    if (here !== this.place) this.move(here, tag);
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
