// Мини-игры: во что и с кем сесть играть, приглашения и стол, за которым сидим. Сами поля рисуют mines.ts, chess.ts, checkers.ts и xo.ts.
import { DAME, MAN } from '../shared/checkers.ts';
import { BLACK, KNIGHT, PAWN } from '../shared/chess.ts';
import { plural } from '../shared/data.ts';
import { LEVELS, mover, plies, type Level } from '../shared/duel.ts';
import { isDuel, prize, settle, type DuelGame, type DuelTable } from '../shared/duels.ts';
import { WINS, type Look } from '../shared/game.ts';
import { BOARDS, type Size } from '../shared/mines.ts';
import { over, took, type Call, type Game, type Mate, type Result, type Table } from '../shared/table.ts';
import { CROSS, GRIDS, ZERO, type Grid } from '../shared/xo.ts';
import type { App } from './app.ts';
import { icon } from './assets.ts';
import { disc, Draughts } from './checkers.ts';
import { Chessboard, figure } from './chess.ts';
import { clock, type Desk } from './desk.ts';
import { face } from './doll.ts';
import { h, svg, touch, wait, type Kid } from './dom.ts';
import { ROLES } from './duel.ts';
import { FLAG, Mines } from './mines.ts';
import { get, post } from './net.ts';
import { Rival } from './rival.ts';
import { Crosses, mark } from './xo.ts';

/** Значок вкладки: игровой пульт. */
export const PAD = '<path d="M12 11h16c5.6 0 8.6 4.2 9.6 10.4.9 5.8-.2 10-3.6 10-3 0-4.3-2.4-6-5H12c-1.7 2.6-3 5-6 5-3.4 0-4.5-4.2-3.6-10C3.4 15.2 6.4 11 12 11z" fill="#ffe9c9" stroke="#a9683a" stroke-width="2.4" stroke-linejoin="round"/><path d="M8 16.5c1-1.5 2.4-2.3 4.4-2.3h5" fill="none" stroke="#fffaf0" stroke-width="2" stroke-linecap="round"/><path d="M12.6 16.2v7M9.1 19.7h7" stroke="#a9683a" stroke-width="3" stroke-linecap="round"/><circle cx="25" cy="21.6" r="2.3" fill="#7dab52"/><circle cx="30" cy="17.8" r="2.3" fill="#d9774f"/>';
const SIZES = Object.keys(BOARDS) as Size[], PLOTS = Object.keys(GRIDS) as Grid[];
/** Как говорят об игре: зовут «в шахматы», побеждают «в шахматах». */
export const GAMES: Record<Game, { name: string; to: string; at: string }> = {
  mines: { name: 'Сапёр', to: 'в сапёра', at: 'в сапёре' },
  chess: { name: 'Шахматы', to: 'в шахматы', at: 'в шахматах' },
  checkers: { name: 'Шашки', to: 'в шашки', at: 'в шашках' },
  xo: { name: 'Крестики-нолики', to: 'в крестики-нолики', at: 'в крестиках-ноликах' },
};
const gameOf = (t: Table) => `${t.id}/${t.round}`;
const coins = (n: number) => `${n} ${plural(n, 'монета', 'монеты', 'монет')}`;
/** Никто не играет и никого не ждёт: такой стол не нужен. */
const idle = (t: Table) => t.seats.length < 2 && !t.calls.length && (t.game === 'mines' ? t.phase === 'new' : !t.ivan);

export class Games {
  /** Стол, за которым я сижу. */
  table: Table | null = null;
  /** Что Иван скажет о награде за последнюю победу. */
  prize = '';
  private app: App; private mines: Mines; private chess: Chessboard; private checkers: Draughts; private xo: Crosses; private rival = new Rival();
  private mates: Mate[] | null = null; private asked = -1e9;
  private size: Size = 's'; private grid: Grid = 's'; private color: 'r' | 'w' | 'b' = 'r';
  private bell = h('div', { class: 'calls' }); private calls = new Map<string, { from: string; el: HTMLElement; call: Call }>(); private rung = false;
  private left = '';                              // стол, из-за которого я сам ушёл: запоздавшие известия о нём не нужны
  private owed = '';                              // он же, пока сервер не подтвердил, что я ушёл
  private begun = false; private pondering = '';
  private due = false;                            // очередь дошла до меня, пока страница была свёрнута

  constructor(app: App) { this.app = app; this.mines = new Mines(app, this); this.chess = new Chessboard(app, this); this.checkers = new Draughts(app, this); this.xo = new Crosses(app, this); document.body.append(this.bell); document.addEventListener('visibilitychange', () => { if (this.due) this.buzz(); }); }
  private get desks() { return [this.mines, this.chess, this.checkers, this.xo]; }
  private get desk() { return this[this.table?.game ?? 'mines'] as unknown as Desk<Table>; }
  /** Поле сейчас на экране: оно меняет себя само, по частям. */
  get alive() { return !!this.table && this.desk.alive; }
  /** Какую игру смотрим, пока ни за один стол не сели. */
  private get tab() { return this.app.ui.win.tab.games as Game; }
  /** По этому окно узнаёт, что его пора перерисовать. */
  get sig(): unknown { return this.alive ? 'поле' : [this.table?.id, this.table?.game, this.tab, this.size, this.grid, this.color, this.mates?.map(m => [m.login, m.level, m.away, m.busy])]; }
  get title() { return this.table ? GAMES[this.table.game].name : 'Мини-игры'; }
  /** Кто сейчас зовёт играть. */
  get calling() { return [...this.calls.values()].at(-1)?.from ?? ''; }
  get me() { return this.table?.seats.find(s => s.login === this.app.login); }
  get pal() { return this.table?.seats.find(s => s.login !== this.app.login); }
  /** Сейчас мой ход, и соперник его ждёт. */
  get turn() { const t = this.table; return !!t && t.game !== 'mines' && t.phase !== 'over' && (!!this.pal || !!t.ivan) && mover(t) === this.me?.side; }
  /** Соперник о чём-то просит и ждёт ответа: согласиться на ничью или вернуть ход. */
  get plea() { const t = this.table; return t && t.game !== 'mines' && t.phase === 'play' && t.ask && t.ask.side !== this.me?.side ? t.ask.what : ''; }

  /** Обычные сообщения всплывают под окнами, а эти видны и поверх открытого окна. */
  private tell(msg: string, bad = false, face = '') { const { ui } = this.app; ui.toast(msg, bad, face, ui.win.isOpen ? this.bell : undefined); }

  // ------------------------------------------------------------ связь с сервером
  /** Отправляет дело и принимает ответ: стол, каким он стал. quiet - если не дошло, говорить об этом незачем. */
  async act(act: string, more: object = {}, quiet = false): Promise<boolean> {
    try {
      const r = await post('game', { lease: this.app.keeper.lease, act, ...(act === 'again' ? { round: this.table?.round, of: this.table?.game } : {}), ...more }, 9000);      // оба разом нажали «Ещё раз»: второе нажатие лишнее
      if (r.no && !quiet && !(act === 'join' && r.table?.seats.length > 1)) this.tell(r.no, true);         // позвали друг друга и разом согласились: друг уже сел ко мне
      if ('table' in r) this.put(r.table);
      return !r.no && !r.taken;
    } catch { if (!quiet) this.tell('Нет связи с сервером', true); return false; }
  }
  hear(d: { table?: Table; results?: Result[]; call?: Call; off?: string; no?: string; nope?: string; late?: string; at?: number; say?: string; who?: string }) {
    const { ui } = this.app;
    if (d.table) this.put(d.table);
    else if (d.results) d.results.forEach(w => this.pay(w));
    else if (d.call) this.ring(d.call);
    else if (d.off) this.drop(d.off);
    else if (d.no) this.tell(`${d.no} сейчас не может играть`);
    else if (d.nope) this.tell(`${d.who} хочет играть дальше${d.nope === 'back' ? ', без возврата хода' : ''}`);
    else if (d.late !== undefined) this.tell(`${d.late || 'Друг'} не отвечает. Можно позвать ещё раз`);
    else if (d.at !== undefined) this.mines.point(d.at);
    else if (d.say && d.who && !ui.chat.muted(d.who)) { if (this.alive) this.desk.say(d.who, d.say); else this.tell(`${d.who}: ${d.say}`); this.app.snd.play('notify', .4); }
  }
  /** Связь появилась: сервер говорит, за каким я столом и кто меня зовёт. */
  hello(d?: { table: Table | null; calls: Call[]; results?: Result[] }) {
    if (!d) return;
    if (d.table && d.table.id === this.owed) this.part(true);                       // уходил, когда связи не было: сервер ещё держит за мной место
    else { this.left = this.owed = ''; if (this.table && !d.table) this.tell('Игра закончилась'); this.put(d.table); }
    d.results?.forEach(w => this.pay(w));
    for (const id of this.calls.keys()) if (!d.calls.some(c => c.room === id)) this.drop(id);
    for (const c of d.calls) this.ring(c);
    // страницу перезагрузили посреди игры: возвращаемся за стол
    try { if (!this.begun && this.table && sessionStorage.getItem('games')) this.app.ui.open('games'); } catch { /* приватный режим */ }
    if (!this.begun && this.turn && !this.alive) this.tell(`Партия ${GAMES[this.table!.game].to} ждёт: сейчас твой ход`, false, 'ivan_face_smile');
    if (!this.begun && !this.alive && this.table && this.table.game !== 'mines' && over(this.table)) this.missed(this.table, { ...this.table, phase: 'play' });      // партия закончилась, пока меня не было
    this.begun = true; this.spare(); this.ponder();
  }
  private put(t: Table | null) {
    const old = this.table, { ui, snd } = this.app, same = !!t && t.id === old?.id, mine = this.turn;
    if (t && (t.id === this.left || same && t.v <= old!.v)) return;
    if (t && old && !same) this.left = old.id;                                   // пересел за другой стол
    this.table = t; if (t) ui.win.tab.games = t.game;                              // выйдет из-за стола и увидит вкладку той же игры
    const { me, desk } = this;
    if (!same || t!.round !== old!.round) this.prize = '';
    if (t && me?.prize && over(t)) this.pay({ key: gameOf(t), sec: took(t), ...(t.game === 'mines' ? { game: 'mines', size: t.size, prize: me.prize } : settle(t, me.side)) });
    if (same) {
      const was = old!.seats, my = me?.side;
      for (const s of t!.seats) if (s.side !== my && !was.some(q => q.side === s.side)) { this.tell(`${s.login} уже здесь, играем вместе!`, false, 'ivan_face_happy'); snd.play('quest'); }
      for (const s of was) if (s.side !== my && !t!.seats.some(q => q.side === s.side)) this.tell(`${s.login} больше не играет`);
    }
    for (const d of this.desks) if (!t || d as unknown !== desk) d.close();               // за столом теперь другая игра
    if (t && desk.alive) desk.sync(t); else ui.win.again('games');
    if (same && t!.game !== 'mines' && !this.alive) this.missed(t!, old!);
    if (this.busy !== this.rung) for (const q of [...this.calls.values()]) this.ring(q.call);          // плашки предупреждают, что начатая партия закончится
    ui.chat.mark();
    if (!this.begun) return;
    // очередь дошла до меня: соперник походил, пришёл за стол или начал новую партию. Свой возвращённый ход не в счёт: с Иваном его возвращают сразу, даже пока он думает
    if (this.turn && !((mine || (t as DuelTable).ivan) && same && t!.round === old!.round && t!.game === old!.game && plies((t as DuelTable).moves) <= plies((old as DuelTable).moves))) this.buzz();
    this.spare(); this.ponder();
  }
  /** Мой ход: телефон коротко вибрирует, а доска вздрагивает, как только фигура соперника доедет. Если страница свёрнута, сделаем это, когда к ней вернутся. */
  private buzz() {
    this.due = document.hidden; if (this.due) return;
    setTimeout(() => {
      if (!this.turn) return;
      if (touch && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.([40, 70, 40]);      // пока страницу не трогали, браузер вибрацию не пускает
      if (this.alive) this.desk.shiver();
    }, this.alive ? this.desk.flight : 0);
  }
  /** Окно закрыто, а соперник походил, о чём-то просит, начал новую партию или закончил эту. О победе скажет награда. */
  private missed(t: DuelTable, was: Table) {
    const { to } = GAMES[t.game], name = this.pal?.login ?? (t.ivan ? 'Иван' : 'Друг'), { plea } = this, old = was as DuelTable, anew = t.game !== old.game || t.round !== old.round, end = t.phase === 'over' && old.phase !== 'over' && t.winner !== this.me?.side;
    const text = anew ? this.turn ? `Новая партия ${to}: сейчас твой ход` : '' : end ? t.winner ? `${t.end === 'mate' ? 'Мат! ' : ''}Партию ${to} выигрывает ${name}` : t.end === 'left' ? `Друг ушёл, и партия ${to} осталась недоигранной` : `Партия ${to} закончилась вничью` : plea && !old.ask ? plea === 'draw' ? `${name} предлагает ничью` : `${name} просит вернуть ход` : t.moves.length > old.moves.length && this.turn ? `${name} ждёт: теперь твой ход` : '';
    if (text) { this.tell(text, false, this.pal ? '' : 'ivan_face_smile'); this.app.snd.play('notify', .6); }
  }
  /** Окно закрыто, никто не играет и никого не ждёт: стол больше не нужен. */
  private spare() { if (this.table && !this.alive && idle(this.table)) this.quit(); }
  /** Игра закончилась: записываем её в ферму, даже если окно закрыто. Кто сел за стол уже после конца, тому она не засчитывается. */
  private pay(w: Result) {
    const { g } = this.app, here = !!this.table && gameOf(this.table) === w.key, today = this.app.today(), duel = 'score' in w;
    const r = duel ? g.played(w.game, w.key, w.score, w.gold, today) : g.wonGame(w.key, w.size, w.sec, w.prize > 1, today);
    if (!r || duel && w.score < 1) return;
    const text = `${'best' in r && r.best ? 'Это новый рекорд! ' : ''}${r.gold ? `Награда: ${coins(r.gold)}.` : duel && !w.gold ? 'За такую короткую партию монет не дают.' : 'Монеты за сегодня уже получены.'}`;
    if (here) this.prize = text;
    if (!here || !this.desk.alive) this.tell(`Победа ${GAMES[w.game ?? 'mines'].at}! ${text}`, false, 'ivan_face_happy');
  }
  /** Очередь Ивана: он думает, а ход за него отправляет страница игрока, даже если окно закрыто. */
  private async ponder() {
    const t = this.table, me = this.me;
    if (!t || t.game === 'mines' || !t.ivan || !me || t.phase === 'over' || mover(t) === me.side || this.app.keeper.status === 'taken') return;      // ферму открыли в другом месте: думать будет та страница
    const key = `${gameOf(t)}/${t.moves}`, still = () => !!this.table && this.table.game !== 'mines' && `${gameOf(this.table)}/${this.table.moves}` === key, from = performance.now();
    if (this.pondering === key) return;
    this.pondering = key;
    const m = await this.rival.move({ game: t.game, moves: t.moves, level: t.ivan, grid: t.game === 'xo' ? t.size : 's' });
    await wait(Math.max(0, 550 + Math.random() * 500 - (performance.now() - from)));               // слишком быстрый ответ сбивает с толку: не видно, что изменилось
    if (still()) await this.act('move', { m, n: plies(t.moves), ivan: true }, true);
    if (this.pondering === key) this.pondering = '';
    if (still()) setTimeout(() => this.ponder(), 3000);                                                // ход не дошёл
  }

  // ------------------------------------------------------------ приглашения
  /** Партия в разгаре: если уйти к другому, она закончится. */
  private get busy() { const t = this.table; return !!t && t.game !== 'mines' && t.phase === 'play' && (!!this.pal || !!t.ivan); }
  private ring(c: Call) {
    const { app, busy } = this, old = this.calls.get(c.room)?.el;                          // друг передумал и сменил игру или поле: плашка та же, слова новые
    if (app.ui.chat.muted(c.from)) { this.act('no', { room: c.room }); return; }
    const say = (fn: () => void) => () => { app.snd.play('click'); this.drop(c.room); fn(); };
    const side = c.game === 'mines' ? '' : `Ты играешь ${ROLES[c.game].by[c.white ? 0 : 1]}`, more = c.game === 'xo' ? `${side}. ${GRIDS[c.size].name} поле, ${c.size === 'l' ? 'пять' : 'три'} в ряд` : c.game === 'mines' ? `${BOARDS[c.size].name} поле, одно на двоих` : side;
    this.rung = busy;
    const el = h('div', { class: 'call panel', role: 'alertdialog', 'aria-label': `${c.from} зовёт играть` }, this.mug(c.look), h('p', {}, h('b', {}, c.from), ` зовёт ${GAMES[c.game].to}. `, h('small', {}, more, busy && '. Начатая партия закончится')),
      h('div', { class: 'btns' }, h('button', { class: 'btn', type: 'button', onclick: say(() => this.join(c.room)) }, 'Играть'), h('button', { class: 'btn gray', type: 'button', onclick: say(() => this.act('no', { room: c.room })) }, 'Не сейчас')));
    this.calls.set(c.room, { from: c.from, el, call: c });
    if (old) { if (old.textContent !== el.textContent) { el.style.animation = 'none'; old.replaceWith(el); } else this.calls.set(c.room, { from: c.from, el: old, call: c }); } else { this.bell.append(el); app.snd.play('quest'); }
    app.ui.chat.mark();
  }
  private drop(id: string) { const q = this.calls.get(id); if (!q) return; q.el.remove(); this.calls.delete(id); this.app.ui.chat.mark(); }
  private async join(room: string) { if (this.left === room) this.left = this.owed = ''; if (await this.act('join', { room }) || this.pal) this.app.ui.open('games'); }
  /** Назад: закрывает список, если он открыт поверх поля. */
  back() { if (!this.alive || !this.desk.picking) return false; this.desk.pick(''); return true; }
  async quit() { this.left = this.owed = this.table?.id ?? ''; this.table = null; this.asked = -1e9; this.app.ui.win.again('games'); await this.part(); }
  private async part(quiet = false) { const id = this.owed; if (await this.act('quit', {}, quiet) && this.owed === id) this.owed = ''; }
  /** За каким столом звать: за моим, а если его ещё нет, то за таким, какой выбран в окне. */
  private get wish(): object { const { tab: game, color } = this; return this.table ? this.desk.wish : game === 'xo' ? { game, color, size: this.grid } : game === 'mines' ? { game, size: this.size } : { game, color }; }

  // ------------------------------------------------------------ окно
  /** Окно открыто на вкладке мини-игр: поле, если игра уже идёт, иначе выбор, с кем и во что играть. */
  content(): [Kid, Kid?, Kid?, string?] {
    try { sessionStorage.setItem('games', '1'); } catch { /* приватный режим */ }
    if (this.table) return [this.desk.open(this.table), null, null, `play ${this.table.game}`];
    const { win } = this.app.ui, label = (g: Game): Kid => g === 'xo' ? [h('span', { class: 'long' }, GAMES[g].name), h('span', { class: 'short' }, 'Крестики')] : GAMES[g].name, tabs = win.tabs((Object.keys(GAMES) as Game[]).map(g => [g, label(g), this.pic(g, 28)])), [body, foot] = isDuel(this.tab) ? this.duelRoom(this.tab) : this.minesRoom();
    return [body, tabs, foot];
  }
  private chip(on: boolean, fn: () => void, ...kids: Kid[]) { return h('button', { class: 'chip', type: 'button', 'aria-pressed': String(on), onclick: () => { this.app.snd.play('click'); fn(); } }, h('span', {}, ...kids)); }
  /** Во что ещё можно пересесть, не вставая из-за стола. */
  others(now: Game) { return (Object.keys(GAMES) as Game[]).filter(g => g !== now).map(g => [g, GAMES[g].name] as const); }
  /** Картинка игры для вкладки и кнопки. */
  pic(g: Game, size: number) { return g === 'mines' ? icon(this.app.art, 'toad_sit_f1', size - 2) : g === 'chess' ? figure(KNIGHT, size) : g === 'checkers' ? disc(MAN, size) : mark(CROSS, size - 2); }
  /** Сколько монет дают за победу и сколько их ещё дадут сегодня. */
  private fee(text: string) { const { day, paid } = this.app.g.s.games; return h('p', { class: 'note' }, `${text} ${day === this.app.today() && paid.length >= WINS ? 'Три победы за сегодня уже оплачены, теперь доплатят только за победу дороже.' : 'Монеты дают за три лучшие победы дня.'}`); }
  private minesRoom(): [Kid, Kid] {
    const { app } = this, { won, best } = app.g.s.games, done = SIZES.filter(k => best[k] !== undefined), { gold } = BOARDS[this.size];
    return [[
      h('div', { class: 'about' }, h('div', { class: 'cover' }, icon(app.art, 'toad_sit_f1', 74, 62), svg(FLAG, 44, 40)), h('div', {}, h('h3', {}, 'Сапёр'), h('p', {}, 'Одно поле на двоих. Под травой прячутся жабы, а цифра на грядке говорит, сколько их вокруг неё. Откройте всё поле, кроме клеток с жабами. Сердечек на двоих три: разбудите жабу, и одно пропадёт.'))),
      h('h3', {}, 'Какое поле'), this.sizes(this.size, k => { this.size = k; app.ui.win.again('games'); }),
      this.fee(`За победу ${coins(gold * 2)}, а если играть одному, ${gold}.`),
      h('h3', {}, 'С кем играть'), this.friends(),
    ], [h('span', { class: 'grow' }, won ? ['Побед: ', h('b', {}, won), done.length ? '. Лучшее время: ' : '', done.map((k, i) => [i ? ', ' : '', BOARDS[k].name.toLowerCase(), ' ', h('b', {}, clock(best[k]!))])] : 'Друга можно позвать и посреди игры.'),
      h('button', { class: 'btn', type: 'button', onclick: () => { app.snd.play('click'); this.act('open', this.wish); } }, 'Играть одному')]];
  }
  /** Комната игры, где ходят по очереди: о чём она, чем играть, сколько монет за победу и с кем сесть. */
  private duelRoom(game: DuelGame): [Kid, Kid] {
    const { app } = this, { won, drawn, lost } = app.g.s.games[game], { friend, ivan } = prize(game, this.grid), pic = h('canvas', { width: 128, height: 128, class: 'mug ivan-mug' }), up = (s: string) => s[0].toUpperCase() + s.slice(1), again = () => app.ui.win.again('games');
    const [cover, about, which]: [Kid[], string, string] = game === 'chess' ? [[figure(KNIGHT, 66), figure(PAWN + BLACK, 52)], 'Партия с другом или с Иваном. Нажми на фигуру, и точки покажут, куда она может пойти. Думать можно сколько угодно: закрой окно, займись фермой и вернись, партия подождёт.', 'Какими фигурами играть']
      : game === 'checkers' ? [[disc(DAME, 60), disc(MAN + BLACK, 60)], 'Русские шашки. Бить обязательно, простая шашка бьёт и назад, а дамка ходит через всю доску. Шашки, которым надо бить, обведены рамкой. Партию можно отложить и вернуться к ней потом.', 'Какими шашками играть']
      : [[mark(CROSS, 62), mark(ZERO, 54)], 'Ставьте знаки по очереди. На обычном поле побеждает тот, кто первым соберёт три в ряд, а на большом надо собрать пять.', 'Чем играть'];
    this.chess.portrait(pic);
    return [[
      h('div', { class: 'about' }, h('div', { class: `cover ${game}y` }, ...cover), h('div', {}, h('h3', {}, GAMES[game].name), h('p', {}, about))), game === 'xo' && [h('h3', {}, 'Какое поле'), this.grids(this.grid, k => { this.grid = k; again(); })],
      h('h3', {}, which), h('div', { class: 'pick fields' }, (['r', 'w', 'b'] as const).map((k, i) => this.chip(k === this.color, () => { this.color = k; again(); }, i ? up(ROLES[game].by[i - 1]) : 'Как выпадет'))),
      this.fee(`За победу над другом ${coins(friend)}, над Иваном ${ivan.join(', ').replace(/, (\d+)$/, ' или $1')}.`),
      h('h3', {}, 'С кем играть'),
      h('div', { class: 'grid folk' }, h('article', { class: 'item side ivan-card' }, pic, h('div', {}, h('h3', {}, 'Иван'), h('div', { class: 'lines' }, 'Выбери уровень, и партия начнётся.'), this.levels(0, ivan => this.act('open', { ...this.wish, ivan })))), this.cards()),
      this.mates?.length === 0 && h('p', { class: 'note' }, 'Больше никого в игре сейчас нет. Попроси друга зайти.'),
    ], h('span', { class: 'grow' }, won + drawn + lost ? ['Побед: ', h('b', {}, won), ', ничьих: ', h('b', {}, drawn), ', поражений: ', h('b', {}, lost)] : 'Партия с другом может идти хоть несколько дней.')];
  }
  /** Выбор поля. brief - в узкой строке рядом с полем. */
  sizes(now: Size, set: (k: Size) => void, brief = false) {
    return h('div', { class: 'pick fields' }, SIZES.map(k => this.chip(k === now, () => set(k), brief ? `${BOARDS[k].w}×${BOARDS[k].h}` : BOARDS[k].name, h('small', {}, brief ? `жаб ${BOARDS[k].toads}` : `${BOARDS[k].w}×${BOARDS[k].h}, жаб ${BOARDS[k].toads}`))));
  }
  /** Выбор поля для крестиков-ноликов. */
  grids(now: Grid, set: (k: Grid) => void, brief = false) {
    return h('div', { class: 'pick fields two' }, PLOTS.map(k => { const { name, w } = GRIDS[k], line = k === 'l' ? 'пять в ряд' : 'три в ряд'; return this.chip(k === now, () => set(k), brief ? `${w}×${w}` : name, h('small', {}, brief ? line : `${w}×${w}, ${line}`)); }));
  }
  /** Как играть Ивану: нажатие сразу начинает партию. */
  levels(now: Level, set: (k: Level) => void) { return h('div', { class: 'pick levels' }, LEVELS.map((name, i) => this.chip(now === i + 1, () => set(i + 1 as Level), name))); }
  private mug(look: Look) { const c = h('canvas', { width: 128, height: 128, class: 'mug' }); face(this.app.art.closet, this.app.art, c, look).catch(() => {}); return c; }
  /** По этому список друзей узнаёт, что он изменился. */
  get folk() { return JSON.stringify([this.mates?.map(m => [m.login, m.level, m.away, m.busy, m.look]), this.table?.calls]); }
  /** Кого можно позвать прямо сейчас. */
  friends(): Kid {
    const list = this.mates;
    if (!list) return h('p', { class: 'note' }, 'Смотрю, кто сейчас в игре…');
    if (!list.length) return h('p', { class: 'note' }, `Сейчас в игре больше никого нет. Попроси друга зайти${this.table && this.table.game !== 'mines' ? ' или сыграй пока с Иваном.' : ' или начни без него: позвать можно и посреди игры.'}`);
    return h('div', { class: 'grid folk' }, this.cards());
  }
  private cards(): Kid {
    return this.mates?.map(m => {
      const wait = !!this.table?.calls.includes(m.login), press = (text: string, cls: string, act: string) => h('button', { class: 'btn small ' + cls, type: 'button', onclick: () => { this.app.snd.play('click'); this.act(act, { to: m.login, ...(act === 'call' ? this.wish : {}) }); } }, text);
      return h('article', { class: 'item side' }, this.mug(m.look), h('div', {}, h('h3', {}, m.login), h('div', { class: 'lines' }, `уровень ${m.level}`, h('div', { class: 'seen' + (m.away || m.busy ? '' : ' on') }, m.busy ? 'уже играет с другом' : m.away ? 'игра свёрнута' : 'сейчас в игре')),
        m.busy ? null : wait ? press('Не звать', 'gray', 'uncall') : press('Позвать', '', 'call')));
    });
  }
  /** Раз в несколько секунд узнаём, кто сейчас в игре. */
  look() { if (performance.now() - this.asked < 4000) return; this.asked = performance.now(); get('mates').then(p => { this.mates = p; if (this.alive) this.desk.friends(); }).catch(() => {}); }
  tick() { if (this.alive) this.desk.tick(); if (!this.alive || this.desk.picking) this.look(); }
  /** Окно закрыли. Доигранную игру и ту, что ещё не начата и никого не ждёт, убираем совсем, а начатая ждёт за кнопкой на ферме. */
  shut() {
    const t = this.table;
    for (const d of this.desks) d.close(); try { sessionStorage.removeItem('games'); } catch { /* приватный режим */ }
    if (t && (over(t) || idle(t))) this.quit();
  }
}
