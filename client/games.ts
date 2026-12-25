// Мини-игры: с кем сесть играть, приглашения и стол, за которым сидим. Само поле рисует mines.ts.
import { plural } from '../shared/data.ts';
import { BOARDS, took, type Call, type Mate, type Size, type Table, type Win } from '../shared/mines.ts';
import { WINS, type Look } from '../shared/game.ts';
import type { App } from './app.ts';
import { icon } from './assets.ts';
import { face } from './doll.ts';
import { h, svg, type Kid } from './dom.ts';
import { clock, FLAG, Mines, over } from './mines.ts';
import { get, post } from './net.ts';

/** Значок вкладки: игровой пульт. */
export const PAD = '<path d="M12 11h16c5.6 0 8.6 4.2 9.6 10.4.9 5.8-.2 10-3.6 10-3 0-4.3-2.4-6-5H12c-1.7 2.6-3 5-6 5-3.4 0-4.5-4.2-3.6-10C3.4 15.2 6.4 11 12 11z" fill="#ffe9c9" stroke="#a9683a" stroke-width="2.4" stroke-linejoin="round"/><path d="M8 16.5c1-1.5 2.4-2.3 4.4-2.3h5" fill="none" stroke="#fffaf0" stroke-width="2" stroke-linecap="round"/><path d="M12.6 16.2v7M9.1 19.7h7" stroke="#a9683a" stroke-width="3" stroke-linecap="round"/><circle cx="25" cy="21.6" r="2.3" fill="#7dab52"/><circle cx="30" cy="17.8" r="2.3" fill="#d9774f"/>';
const SIZES = Object.keys(BOARDS) as Size[];
const gameOf = (t: Table) => `${t.id}/${t.round}`;
const coins = (n: number) => `${n} ${plural(n, 'монета', 'монеты', 'монет')}`;
/** Никто не играет и никого не ждёт: такой стол не нужен. */
const idle = (t: Table) => t.phase === 'new' && t.seats.length < 2 && !t.calls.length;

export class Games {
  /** Стол, за которым я сижу. */
  table: Table | null = null;
  /** Что Иван скажет о награде за последнюю победу. */
  prize = '';
  private app: App; private mines: Mines;
  private mates: Mate[] | null = null; private asked = -1e9;
  private size: Size = 's';
  private bell = h('div', { class: 'calls' }); private calls = new Map<string, { from: string; el: HTMLElement }>();
  private left = '';                              // стол, из-за которого я сам ушёл: запоздавшие известия о нём не нужны
  private begun = false;

  constructor(app: App) { this.app = app; this.mines = new Mines(app, this); document.body.append(this.bell); }
  /** Поле сейчас на экране: оно меняет себя само, по частям. */
  get alive() { return !!this.table && this.mines.alive; }
  /** По этому окно узнаёт, что его пора перерисовать. */
  get sig(): unknown { return this.alive ? 'поле' : [this.table?.id, this.size, this.mates?.map(m => [m.login, m.level, m.away, m.busy])]; }
  /** Кто сейчас зовёт играть. */
  get calling() { return [...this.calls.values()].at(-1)?.from ?? ''; }
  get me() { return this.table?.seats.find(s => s.login === this.app.login); }
  get pal() { return this.table?.seats.find(s => s.login !== this.app.login); }

  /** Обычные сообщения всплывают под окнами, а эти видны и поверх открытого окна. */
  private tell(msg: string, bad = false, face = '') { const { ui } = this.app; ui.toast(msg, bad, face, ui.win.isOpen ? this.bell : undefined); }

  // ------------------------------------------------------------ связь с сервером
  /** Отправляет дело и принимает ответ: стол, каким он стал. quiet - если не дошло, говорить об этом незачем. */
  async act(act: string, more: object = {}, quiet = false): Promise<boolean> {
    try {
      const r = await post('game', { lease: this.app.keeper.lease, act, ...more }, 9000);
      if (r.no && !quiet && !(act === 'join' && r.table?.seats.length > 1)) this.tell(r.no, true);         // позвали друг друга и разом согласились: друг уже сел ко мне
      if ('table' in r) this.put(r.table);
      return !r.no && !r.taken;
    } catch { if (!quiet) this.tell('Нет связи с сервером', true); return false; }
  }
  hear(d: { table?: Table; call?: Call; off?: string; no?: string; late?: string; at?: number; say?: string; who?: string }) {
    const { ui } = this.app;
    if (d.table) this.put(d.table);
    else if (d.call) this.ring(d.call);
    else if (d.off) this.drop(d.off);
    else if (d.no) this.tell(`${d.no} сейчас не может играть`);
    else if (d.late !== undefined) this.tell(`${d.late || 'Друг'} не отвечает. Можно позвать ещё раз`);
    else if (d.at !== undefined) this.mines.point(d.at);
    else if (d.say && d.who && !ui.chat.muted(d.who)) { if (this.alive) this.mines.say(d.who, d.say); else this.tell(`${d.who}: ${d.say}`); this.app.snd.play('notify', .4); }
  }
  /** Связь появилась: сервер говорит, за каким я столом и кто меня зовёт. */
  hello(d?: { table: Table | null; calls: Call[]; won?: Win }) {
    if (!d) return;
    if (d.table && d.table.id === this.left) this.act('quit', {}, true);          // уходил, когда связи не было: сервер ещё держит за мной место
    else { this.left = ''; if (this.table && !d.table) this.tell('Игра закончилась'); this.put(d.table); }
    if (d.won) this.pay(d.won);
    for (const id of this.calls.keys()) if (!d.calls.some(c => c.room === id)) this.drop(id);
    for (const c of d.calls) this.ring(c);
    // страницу перезагрузили посреди игры: возвращаемся за стол
    try { if (!this.begun && this.table && sessionStorage.getItem('games')) this.app.ui.open('games'); } catch { /* приватный режим */ }
    this.begun = true; this.spare();
  }
  private put(t: Table | null) {
    const old = this.table, { ui, snd } = this.app, same = !!t && t.id === old?.id;
    if (t && (t.id === this.left || same && t.v <= old!.v)) return;
    if (t && old && !same) this.left = old.id;                                   // пересел за другой стол
    this.table = t;
    if (!same || t!.round !== old!.round) this.prize = '';
    if (t?.phase === 'won' && this.me?.prize) this.pay({ key: gameOf(t), size: t.size, sec: took(t), prize: this.me.prize });
    if (same) {
      const was = old!.seats, mine = this.me?.side;
      for (const s of t!.seats) if (s.side !== mine && !was.some(q => q.side === s.side)) { this.tell(`${s.login} уже здесь, играем вместе!`, false, 'ivan_face_happy'); snd.play('quest'); }
      for (const s of was) if (s.side !== mine && !t!.seats.some(q => q.side === s.side)) this.tell(`${s.login} больше не играет`);
    }
    if (t && this.mines.alive) this.mines.sync(t); else { this.mines.close(); ui.win.again('games'); }
    if (this.begun) this.spare();
  }
  /** Окно закрыто, никто не играет и никого не ждёт: стол больше не нужен. */
  private spare() { if (this.table && !this.alive && idle(this.table)) this.quit(); }
  /** Победа: записываем её в ферму, даже если окно с игрой закрыто. Кто сел за стол уже после неё, тому награды нет. */
  private pay(w: Win) {
    const r = this.app.g.wonGame(w.key, w.size, w.sec, w.prize > 1, this.app.today()), here = !!this.table && gameOf(this.table) === w.key;
    if (!r) return;
    const text = `${r.best ? 'Это новый рекорд! ' : ''}${r.gold ? `Награда: ${coins(r.gold)}.` : 'Монеты за сегодня уже получены.'}`;
    if (here) this.prize = text;
    if (!here || !this.mines.alive) this.tell(`Победа в сапёре! ${text}`, false, 'ivan_face_happy');
  }

  // ------------------------------------------------------------ приглашения
  private ring(c: Call) {
    const { app } = this;
    if (this.calls.has(c.room)) return;
    if (app.ui.chat.muted(c.from)) { this.act('no', { room: c.room }); return; }
    const say = (fn: () => void) => () => { app.snd.play('click'); this.drop(c.room); fn(); };
    const el = h('div', { class: 'call panel', role: 'alertdialog', 'aria-label': `${c.from} зовёт играть` }, this.mug(c.look), h('p', {}, h('b', {}, c.from), ' зовёт в сапёра. ', h('small', {}, `${BOARDS[c.size].name} поле, одно на двоих`)),
      h('div', { class: 'btns' }, h('button', { class: 'btn', type: 'button', onclick: say(() => this.join(c.room)) }, 'Играть'), h('button', { class: 'btn gray', type: 'button', onclick: say(() => this.act('no', { room: c.room })) }, 'Не сейчас')));
    this.calls.set(c.room, { from: c.from, el }); this.bell.append(el); app.snd.play('quest'); app.ui.chat.mark();
  }
  private drop(id: string) { const q = this.calls.get(id); if (!q) return; q.el.remove(); this.calls.delete(id); this.app.ui.chat.mark(); }
  private async join(room: string) { if (this.left === room) this.left = ''; if (await this.act('join', { room }) || this.pal) this.app.ui.open('games'); }
  /** Назад: закрывает список друзей, если он открыт поверх поля. */
  back() { if (!this.alive || !this.mines.picking) return false; this.mines.pick(false); return true; }
  async quit() { this.left = this.table?.id ?? ''; this.table = null; this.asked = -1e9; this.app.ui.win.again('games'); await this.act('quit'); }
  call(m: Mate) { this.act('call', { to: m.login, size: this.table?.size ?? this.size }); }

  // ------------------------------------------------------------ окно
  /** Окно открыто на вкладке мини-игр: поле, если игра уже идёт, иначе выбор, с кем и во что играть. */
  content(): [Kid, Kid?, Kid?, string?] {
    try { sessionStorage.setItem('games', '1'); } catch { /* приватный режим */ }
    if (this.table) return [this.mines.open(this.table), null, null, 'play'];
    const { app } = this, { art } = app, { won, best, day, n } = app.g.s.games, done = SIZES.filter(k => best[k] !== undefined), { gold } = BOARDS[this.size];
    return [[
      h('div', { class: 'about' }, h('div', { class: 'cover' }, icon(art, 'toad_sit_f1', 74, 62), svg(FLAG, 44, 40)), h('div', {}, h('h3', {}, 'Сапёр'), h('p', {}, 'Одно поле на двоих. Под травой прячутся жабы, а цифра на грядке говорит, сколько их вокруг неё. Откройте всё поле, кроме клеток с жабами. Сердечек на двоих три: разбудите жабу, и одно пропадёт.'))),
      h('h3', {}, 'Какое поле'), this.sizes(this.size, k => { this.size = k; app.ui.win.again('games'); }),
      h('p', { class: 'note' }, day === app.today() && n >= WINS ? 'Монеты за сегодня уже получены. Дальше играем ради рекорда.' : `За победу ${coins(gold * 2)}, а если играть одному, ${gold}. Монеты дают за первые три победы в день.`),
      h('h3', {}, 'С кем играть'), this.friends(),
    ], null, [h('span', { class: 'grow' }, won ? ['Побед: ', h('b', {}, won), done.length ? '. Лучшее время: ' : '', done.map((k, i) => [i ? ', ' : '', BOARDS[k].name.toLowerCase(), ' ', h('b', {}, clock(best[k]!))])] : 'Друга можно позвать и посреди игры.'),
      h('button', { class: 'btn', type: 'button', onclick: () => { app.snd.play('click'); this.act('open', { size: this.size }); } }, 'Играть одному')]];
  }
  /** Выбор поля. brief - в узкой строке рядом с полем. */
  sizes(now: Size, set: (k: Size) => void, brief = false) {
    return h('div', { class: 'pick fields' }, SIZES.map(k => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(k === now), onclick: () => { this.app.snd.play('click'); set(k); } }, h('span', {}, brief ? `${BOARDS[k].w}×${BOARDS[k].h}` : BOARDS[k].name, h('small', {}, brief ? `жаб ${BOARDS[k].toads}` : `${BOARDS[k].w}×${BOARDS[k].h}, жаб ${BOARDS[k].toads}`)))));
  }
  private mug(look: Look) { const c = h('canvas', { width: 128, height: 128, class: 'mug' }); face(this.app.art.closet, this.app.art, c, look).catch(() => {}); return c; }
  /** По этому список друзей узнаёт, что он изменился. */
  get folk() { return JSON.stringify([this.mates?.map(m => [m.login, m.level, m.away, m.busy, m.look]), this.table?.calls]); }
  /** Кого можно позвать прямо сейчас. */
  friends(): Kid {
    const list = this.mates;
    if (!list) return h('p', { class: 'note' }, 'Смотрю, кто сейчас в игре…');
    if (!list.length) return h('p', { class: 'note' }, 'Сейчас в игре больше никого нет. Попроси друга зайти или начни без него: позвать можно и посреди игры.');
    return h('div', { class: 'grid folk' }, list.map(m => {
      const wait = !!this.table?.calls.includes(m.login), press = (text: string, cls: string, fn: () => void) => h('button', { class: 'btn small ' + cls, type: 'button', onclick: () => { this.app.snd.play('click'); fn(); } }, text);
      return h('article', { class: 'item side' }, this.mug(m.look), h('div', {}, h('h3', {}, m.login), h('div', { class: 'lines' }, `уровень ${m.level}`, h('div', { class: 'seen' + (m.away || m.busy ? '' : ' on') }, m.busy ? 'уже играет с другом' : m.away ? 'игра свёрнута' : 'сейчас в игре')),
        m.busy ? null : wait ? press('Не звать', 'gray', () => this.act('uncall', { to: m.login })) : press('Позвать', '', () => this.call(m))));
    }));
  }
  /** Раз в несколько секунд узнаём, кто сейчас в игре. */
  look() { if (performance.now() - this.asked < 4000) return; this.asked = performance.now(); get('mates').then(p => { this.mates = p; this.mines.friends(); }).catch(() => {}); }
  tick() { if (this.alive) this.mines.tick(); if (!this.alive || this.mines.picking) this.look(); }
  /** Окно закрыли. Доигранную игру и ту, что ещё не начата и никого не ждёт, убираем совсем, а начатая ждёт за кнопкой на ферме. */
  shut() {
    const t = this.table;
    this.mines.close(); try { sessionStorage.removeItem('games'); } catch { /* приватный режим */ }
    if (t && (over(t) || idle(t))) this.quit();
  }
}
