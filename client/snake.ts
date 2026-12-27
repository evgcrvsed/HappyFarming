// Змейка на экране: управление, отсчёт и пауза, звуки, вибрация и игра вдвоём. Правила лежат в shared/snake.ts, время и повороты в shared/race.ts. Поле рисует serpent.ts, а всё вокруг него desk.ts.
import { plural } from '../shared/data.ts';
import { Race, read, readAll } from '../shared/race.ts';
import { back, cleanRules, codeOf, fee, HUES, PLOTS, pulse, Snake, type Crash, type Dir, type Ev, type Play, type Rules, type SnakeTable, type Turn, type Worm } from '../shared/snake.ts';
import { over, type Seat, type Side } from '../shared/table.ts';
import { icon } from './assets.ts';
import { Desk } from './desk.ts';
import { clamp, h, svg, touch, wait, type Kid } from './dom.ts';
import { post, sparing } from './net.ts';
import { PAINT, Painter } from './serpent.ts';
import { ART } from './snake-art.ts';
import { ABOUT, brief, RulesCard } from './snake-rules.ts';

/** Отсчёт перед тем, как змейка поползёт, миллисекунды. Вдвоём он идёт по часам сервера и чуть длиннее. */
const COUNT = 1800, DUO = 3000;
/** Поворот, который опоздал на столько миллисекунд, ещё спасает от удара. */
const MERCY = 85;
/** Всё, что зависит от друга, показываем чуть позже: вдруг он успел повернуть, а мы ещё не знаем. */
const DOUBT = 250;
/** Столько сервер молчит, и вдвоём играть уже нельзя. Сам он к этому времени уже поставил паузу. */
const HUSH = 2800;
const KEYS: Record<string, Dir> = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
/** Плоды, съеденные подряд, звучат всё выше. */
const TUNE = [1, 1.122, 1.26, 1.498, 1.682, 2, 2.245, 2.52];
const WHY: Record<Crash, string> = { edge: 'Там забор.', stone: 'Там камень.', gate: 'Калитка была закрыта.', toad: 'Там сидела жаба.', lock: 'Плод ещё заперт: сначала нужен ключ.', fence: 'С этой стороны плетень.', crate: 'Ящик упёрся, дальше его не сдвинуть.', self: 'Это был собственный хвост!', pal: 'Змейки столкнулись.', mirror: 'Отражение тоже твёрдое.' };
const HAND = '<path d="M15.5 20V8.6a2.6 2.6 0 0 1 5.2 0V17l8.4 1.7c2.3.5 3.7 2.5 3.4 4.8l-1 7.1c-.4 3-2.9 5.2-5.9 5.2h-4.2c-2 0-3.9-.9-5.1-2.5l-7-9.3c-1.6-2.1 1.2-4.9 3.3-3.4z" fill="#fff7e6" stroke="#7a5236" stroke-width="2.2" stroke-linejoin="round"/>';
const STORE = 'snake', ALONE = 'solo';
const quiet = matchMedia('(prefers-reduced-motion: reduce)');

/** ready - ждём первого поворота или друга, count - отсчёт, lost - пропала связь. */
type State = 'ready' | 'count' | 'go' | 'pause' | 'lost' | 'over';
/**
 * Игра на поле. Одиночную целиком ведёт страница: t0 - начало по её часам, stop - на какой миллисекунде пауза. Вдвоём время и журнал поворотов приходят с сервера.
 * hold - до какой миллисекунды идёт отсчёт. done - когда кончилась, text - что за неё дали.
 */
interface Run { key: string; play: Play; rules: Rules; seed: number; race: Race; t0: number; stop: number | null; hold: number; begun: boolean; done: number; text: string; best: boolean }
interface Told { at: number; n: number; e: Ev; all: Ev[] }

export class Serpentine extends Desk<SnakeTable> {
  protected phrases = ['Давай!', 'Осторожно!', 'Разбуди меня', 'Я туда!', 'Молодец!', 'Ой!'];
  private run: Run | null = null; private painter!: Painter; private raf = 0; private last = 0;
  private card!: HTMLElement; private num!: HTMLElement; private score!: HTMLElement; private best!: HTMLElement; private hearts!: HTMLElement; private law!: HTMLButtonElement; private halt!: HTMLButtonElement;
  private queue: Dir[] = []; private course = 1; private reel = false;                          // нажатые наперёд повороты, куда змейка ползла на прошлом шаге и рулит ли она наоборот
  private seen = 0; private evs = new Map<number, Ev[]>(); private told = new Map<string, number>(); private later: Told[] = [];
  private combo = 0; private ate = 0; private digit = 0; private state: State = 'ready'; private key = ''; private saved = 0; private since = 0; private buzz = 0;
  private past = '';                                                      // чем кончилась прошлая игра: друг мог нажать «Ещё раз» раньше, чем я это прочитал
  private fly: { t: Turn; at: number }[] = [];                            // мои последние повороты: сервер мог прислать стол раньше, чем узнал о них
  private mail: Turn[] = []; private e0 = 0; private sent = 0; private numb = false;                              // мои повороты, на которые сервер ещё не ответил, и какой сейчас заход
  private skew = 0; private goal = 0; private times: { rtt: number; t: number }[] = []; private beats = 0; private beatAt = -1e9; private beating = false; private heard = 0; private odd = 0;
  private gone = false;                                                    // окно потеряло клавиши, и с тех пор его не трогали

  // ------------------------------------------------------------ чья игра и сколько времени
  private get solo() { return this.run?.play === 'solo'; }
  /** За кого я играю. Одному сторона всегда первая. */
  private get side(): Side { return this.solo ? 'a' : this.games.me?.side ?? 'a'; }
  private get worm(): Worm | undefined { const { run } = this; return run ? run.play === 'one' ? run.race.now.worms[0] : run.race.now.worms.find(w => w.side === this.side) : undefined; }
  /** Часы сервера, секунды. */
  private get time() { return performance.now() / 1000 + this.skew; }
  /** Сколько миллисекунд идёт сама игра. */
  private get ms(): number { const { run, t } = this; return !run || !t ? 0 : run.play === 'solo' ? run.stop ?? performance.now() - run.t0 : over(t) ? Math.round((t.t1 - t.t0) * 1000) + 1 : t.stop ?? (this.time - t.t0) * 1000; }
  private look(): State {
    const { run, t } = this; if (!run || !t) return 'ready';
    if (run.play === 'solo') return run.done ? 'over' : !run.begun ? 'ready' : run.stop !== null ? 'pause' : this.ms < run.hold ? 'count' : 'go';
    return over(t) ? 'over' : t.phase === 'new' ? 'ready' : t.stop !== undefined ? 'pause' : performance.now() - this.heard > HUSH ? 'lost' : this.ms < run.hold ? 'count' : 'go';
  }
  /** Одиночная игра начата и не доиграна: стол ещё нужен. */
  busy() { return this.run?.play === 'solo' ? this.run.begun && !this.run.done : !this.run && !!this.held(); }
  get wish() { return { rules: this.app.g.s.games.snake.rules }; }

  // ------------------------------------------------------------ разметка
  protected build() {
    const e = this.e!, { art, snd } = this.app, tool = (pic: string, name: string, fn: () => void) => h('button', { class: 'btn small gray', type: 'button', onclick: () => { snd.play('click'); fn(); } }, svg(pic, 22, 40), h('span', {}, name)) as HTMLButtonElement;
    this.painter = new Painter(art); this.state = 'ready'; this.key = ''; this.digit = 0; this.beats = 0; this.beatAt = -1e9; this.times = []; this.goal = this.skew = this.app.keeper.time - performance.now() / 1000; this.heard = performance.now();
    this.score = h('b'); this.best = h('b'); this.hearts = h('div', { class: 'lives', role: 'img', hidden: true }); this.num = h('div', { class: 'num', hidden: true }); this.card = h('div', { class: 'plate', hidden: true });
    e.stat.append(h('div', { class: 'left', 'aria-label': 'Съедено' }, icon(art, 'item_#apple', 30, 30), this.score), h('div', { class: 'left', 'aria-label': 'Рекорд' }, svg(ART.trophy, 28, 40), this.best), e.time, this.hearts);
    e.tools.className = 'asks'; e.tools.append(this.law = tool(ART.rules, 'Правила', () => this.laws()), this.halt = tool(ART.pause, 'Пауза', () => this.toggle()));
    e.field.replaceChildren(this.painter.el); e.board.append(this.card, this.num);
    snd.prepare('snake'); this.wire(); this.last = performance.now(); this.raf = requestAnimationFrame(this.loop);
  }
  protected fit() { const { run } = this; if (!run) return; const { board } = this.e!, { w, h: rows } = PLOTS[run.rules.size]; this.painter.resize(w, rows, clamp(Math.floor(Math.min((board.clientWidth - 8) / w, (board.clientHeight - 8) / rows)), 8, 64)); }
  close() {
    if (this.e) {
      cancelAnimationFrame(this.raf); removeEventListener('keydown', this.press, true); removeEventListener('blur', this.away); removeEventListener('focus', this.near); removeEventListener('pagehide', this.store); removeEventListener('popstate', this.goback); document.removeEventListener('visibilitychange', this.away);
      sparing(false); if (this.solo) this.stop(); else { if (this.t && this.games.table?.id === this.t.id && !over(this.t) && (this.t.phase === 'play' || this.games.pal)) this.games.act('pause', { shut: true }, true); this.run = null; }      // окно закрыли: сама змейка ползти не должна, и друг один продолжить её не может
    }
    super.close();
  }
  /** Уходим из-за стола или сел друг: начатая одиночная игра засчитывается с тем, что съедено. Возвращает, что сказать об этом игроку. */
  depart(): string {
    const run = this.run ?? this.kept(); let said = '';
    if (run?.play === 'solo') { if (run.begun && !run.done && run.race.now.score) { this.settle(run); said = this.outcome(run); } this.run = null; }
    this.forget(); return said;
  }
  private outcome(run: Run) { return `Змейка доползла: ${eaten(run.race.now.score)}. ${run.text}`.trim(); }

  // ------------------------------------------------------------ новая игра и перемены на столе
  private make(key: string, play: Play, rules: Rules, seed: number, helm: Side, log = ''): Run { return { key, play, rules, seed, race: new Race(() => new Snake(rules, seed, play, helm), readAll(log)), t0: 0, stop: null, hold: 0, begun: false, done: 0, text: '', best: false }; }
  private set(run: Run) {
    this.run = run; this.queue = []; this.evs.clear(); this.told.clear(); this.later = []; this.fly = []; this.mail = []; this.e0 = this.t?.e ?? 0; this.combo = 0; this.odd = 0; this.painter.clear(); this.key = ''; this.seen = run.race.now.n; this.course = this.worm?.dir ?? 1; this.reel = false;
    run.race.onStep = this.stepped; this.fit(); this.meter();
  }
  private fresh(rules: Rules) { this.set(this.make(ALONE, 'solo', rules, Math.floor(Math.random() * 2 ** 32) | 0, 'a')); this.tint(); this.seats(); this.paint(); }
  protected show(t: SnakeTable, was: SnakeTable | null, anew: boolean) {
    const { pal } = this.games, duo = !!pal || t.phase !== 'new'; if (duo && !this.run) this.run = this.kept();          // страницу перезагрузили посреди одиночной игры, а друг тем временем сел за стол
    const key = duo ? `${t.id}/${t.round}` : ALONE, { snd } = this.app, old = this.run;
    if (!old || old.key !== key) {
      if (!was || !over(was) || was.id !== t.id || !pal || was.seats.length < 2) this.past = '';
      if (old?.play === 'solo') { this.depart(); if (pal && old.done && old.race.now.score) this.past = `Твоя игра засчитана: ${eaten(old.race.now.score)}. ${old.text}`.trim(); }
      if (duo) {
        const run = this.make(key, t.rules.duo, t.rules, t.seed, t.helm, t.log); run.begun = true; run.hold = t.stop ?? 0; this.run = run; this.heard = performance.now();
        if (t.phase !== 'new') run.race.to(this.ms);
        this.set(run); this.beats = 0; if (anew && was) snd.play('open');
      } else { const kept = this.kept(); if (kept) this.set(kept); else { this.set(this.make(key, 'solo', t.rules, Math.floor(Math.random() * 2 ** 32) | 0, 'a')); } }
    } else if (duo) {
      const { race } = old, now = performance.now(), still = t.phase === 'play' && t.stop === undefined; if (!still || t.e !== this.e0) this.mail = []; if (still && t.e !== this.e0) { this.times = []; this.beats = 0; } this.e0 = t.e; this.fly = this.fly.filter(q => still && (this.mail.includes(q.t) || now - q.at < 1500));
      race.adopt([...readAll(t.log), ...this.fly.map(q => q.t)]);
      if (t.stop !== undefined) old.hold = t.stop;
      if (!still && t.phase !== 'new') race.to(this.ms);
      this.heard = now;
    }
    if (duo && over(t)) this.past = `Прошлая игра: ${eaten(t.score)}. ${this.games.prize}`.trim();
    if (duo && over(t) && was && !over(was) && !anew) this.ending(this.run!);
    const swap: Record<string, string> = t.rules.duo === 'one' ? { 'Разбуди меня': 'Поворачивай!', 'Я туда!': 'Подожди!' } : t.rules.mods.includes('calm') ? { 'Разбуди меня': 'Подожди!' } : {}, words = this.phrases.map(s => swap[s] ?? s); this.e!.talk.querySelectorAll('.chip').forEach((q, i) => { q.textContent = words[i]; });          // в игре «одна на двоих» и в мирной никто не засыпает
    this.tint(); this.paint();
  }
  /** Красит змеек и рамки вокруг лиц. */
  private tint() { const { hues } = this, { me, pal } = this.games; this.painter.hues = hues; for (const [c, s] of [[this.mine, me], [this.pal, pal]] as const) if (s) c.el.style.setProperty('--side', PAINT[hues[this.solo ? 'a' : s.side]][0]); }
  /** Цвета змеек. Если у обоих выбран один и тот же, второй получает другой: и у меня на экране, и у друга. */
  private get hues(): Record<Side, number> { const mine = this.app.g.s.games.snake.skin, of = (s: Side) => this.t?.seats.find(q => q.side === s)?.skin; if (this.solo) return { a: mine, b: mine }; const a = of('a') ?? 0, b = of('b') ?? 2; return { a, b: a === b ? (a + 2) % HUES : b }; }

  // ------------------------------------------------------------ начало, пауза, конец
  private start(d?: Dir) {
    const run = this.run!; if (!run.begun) { run.begun = true; run.t0 = performance.now(); run.stop = null; run.hold = 0; this.hushed(); (document.activeElement as HTMLElement | null)?.blur?.(); this.app.snd.prepare('snake'); this.app.snd.play('snake_go'); this.hum(30); if (d !== undefined) this.steer(d); }
  }
  /** Пауза в одиночной игре. */
  stop() {
    const { run } = this; if (!run || run.play !== 'solo' || !run.begun || run.done) return;
    if (run.race.now.end) { if (document.hidden) this.store(); else this.finish(); return; }          // уже врезалась, только итог ещё не показан. Если страницу закрывают, ферма уже отправлена, и засчитает игру следующая загрузка
    if (run.stop === null) { run.stop = Math.max(run.race.now.time, Math.min(this.ms, run.race.now.next - 1), this.ms < run.hold ? run.hold : 0); this.queue = []; this.hush(); }
    this.store();
  }
  /** Окно потеряло клавиши или страницу свернули: рулить нечем, значит, пауза. */
  private away = () => { this.gone = document.hidden || !document.hasFocus(); if (!this.gone) return; if (this.solo) this.stop(); else if (this.moving) this.games.act('pause', { away: true }, true); };
  private near = () => { this.gone = false; };
  private get moving() { const st = this.look(); return st === 'go' || st === 'count'; }
  /** На телефоне движение от самого края экрана система понимает как «назад», и страница бы закрылась. Поэтому первое «назад» закрывает лист с правилами или ставит паузу, а второе закрывает окно. */
  private goback = () => { if (this.games.back()) history.pushState({ snake: 1 }, ''); else if (this.moving) { history.pushState({ snake: 1 }, ''); this.toggle(); } else this.app.ui.win.close(); };
  private toggle() {
    const { run } = this, st = this.look(); if (!run || st === 'pause' && this.outdated()) return;
    if (st === 'go' || st === 'count') { if (this.solo) this.stop(); else this.games.act('pause'); }
    else if (st === 'pause') { if (!this.solo) this.games.act('resume'); else { run.hold = run.stop!; run.t0 = performance.now() + COUNT - run.stop!; run.stop = null; } (document.activeElement as HTMLElement | null)?.blur?.(); }
    this.paint();
  }
  private settle(run: Run) {
    const s = run.race.now, gold = fee(s.score, 'solo', run.rules), code = run.rules.mods.includes('calm') ? '' : codeOf(run.rules, 'solo'), r = this.app.g.crawled('', s.score, gold, code, this.app.today());
    run.done = performance.now(); run.best = !!r?.best; run.text = r ? this.games.loot(r, gold, s.score) : ''; this.forget();
    return r;
  }
  private finish() { const run = this.run!; if (run.done) return; this.settle(run); this.ending(run); this.seats(); }
  private ending(run: Run) { const full = run.race.now.end === 'full', best = full || run.best || !this.solo && this.games.record, calm = !run.race.now.end; setTimeout(() => { this.app.snd.play(best ? 'snake_record' : calm ? 'quest' : 'snake_over'); if (best) { this.hum(30, 40, 30, 40, 80); if (this.e) this.cheer(); } }, 420); }
  private again() {
    const { rules } = this.wish;
    if (!this.solo) { this.games.act('again', this.games.pal ? { ready: true } : { rules }); return; }
    this.app.snd.play('open'); if (JSON.stringify(rules) !== JSON.stringify(this.t!.rules)) this.games.act('again', { rules }, true);          // правила могли поменять и закрыть лист, не начиная заново
    this.fresh(rules);
  }
  /** Вышло обновление: у сервера правила уже новые, а здесь ещё прежние, и поля бы разошлись. Страница вот-вот откроется заново. */
  private outdated() { if (this.solo || !this.app.renewing) return false; this.app.hurry = true; this.games.tell('Вышло обновление, страница сейчас откроется заново', false, 'ivan_face_happy'); return true; }
  private ready() { const { t } = this, { me } = this.games; if (t && me && !this.outdated()) this.games.act('ready', { on: !t.ready.includes(me.side) }); }
  /** Кнопка слева: правила, а в мирной игре, которая сама не кончится, - закончить. */
  private laws() { const st = this.look(); if (st !== 'ready' && st !== 'over' && this.run?.rules.mods.includes('calm')) { if (this.solo) this.finish(); else this.games.act('finish'); return; } this.pick('rules'); }
  pick(what: Desk<SnakeTable>['picking']) {
    const was = this.picking, { run, t } = this, { me, pal } = this.games, { skin } = this.app.g.s.games.snake; super.pick(what); this.key = ''; if (this.picking) { this.stop(); return; }
    if (was !== 'rules' || !run) return;
    if (t && me && me.skin !== skin) this.games.act('ready', { on: t.ready.includes(me.side) }, true);          // цвет у каждого свой: сервер запомнит, и друг увидит сразу. На старте я или нет, остаётся как было
    if (!this.solo || pal) return;
    this.tint(); if (!run.begun && JSON.stringify(this.wish.rules) !== JSON.stringify(run.rules)) this.again();          // лист закрыли крестиком, а змейка ещё не поползла: выбранное уже действует
  }
  protected rules() {
    const { run, t } = this; if (!run || !t) return;
    const card = new RulesCard(this.app, this.solo ? this.wish.rules : t.rules, () => {}), go = () => {
      this.app.snd.play('click'); super.pick(''); this.key = ''; this.queue = [];
      if (this.solo) { const said = this.depart(); if (said) this.games.tell(said, false, 'ivan_face_happy'); this.fresh(card.rules); this.games.act('again', { rules: card.rules }, true); } else this.games.act('again', { rules: card.rules });
    };
    this.sheet('Правила', card.el, h('div', { class: 'begin' }, h('button', { class: 'btn', type: 'button', onclick: go }, this.solo && run.begun && !run.done ? 'Начать заново' : 'Играть')));
  }

  // одиночная игра переживает перезагрузку страницы
  private store = () => { const { run } = this; if (!run || run.play !== 'solo' || !run.begun || run.done) return; this.saved = performance.now(); try { sessionStorage.setItem(STORE, JSON.stringify({ who: this.app.login, rules: run.rules, seed: run.seed, ms: Math.max(run.race.now.time, run.stop ?? run.race.now.time), log: run.race.text, score: run.race.now.score, mark: run.race.now.mark })); } catch { /* приватный режим */ } };
  private forget() { try { sessionStorage.removeItem(STORE); } catch { /* приватный режим */ } }
  private held() { try { const d = JSON.parse(sessionStorage.getItem(STORE) ?? 'null'); return d?.who === this.app.login ? d : null; } catch { return null; } }
  private kept(): Run | null {
    const d = this.held(); if (!d) return null;
    try {
      const run = this.make(ALONE, 'solo', cleanRules(d.rules), d.seed | 0, 'a', String(d.log)); run.race.to(Number(d.ms) || 0);
      if (run.race.now.end && run.race.now.mark === d.mark) { run.begun = true; if (run.race.now.score) { this.settle(run); this.games.tell(this.outcome(run), false, 'ivan_face_happy'); } else this.forget(); return null; }          // врезалась, а страницу закрыли раньше, чем появился итог
      // вышло обновление, и по новым правилам та же игра пошла бы иначе: засчитываем, что было съедено
      if (run.race.now.mark !== d.mark) { this.forget(); const score = Math.max(0, Math.floor(Number(d.score) || 0)), gold = fee(score, 'solo', run.rules); if (score && this.app.g.crawled('', score, gold, '', this.app.today())) this.games.tell(`Игра обновилась, и змейку пришлось закончить. Засчитано: ${eaten(score)}`); return null; }
      run.begun = true; run.stop = run.hold = run.race.now.time; return run;
    } catch { return null; }
  }

  // ------------------------------------------------------------ каждый кадр
  private loop = () => {
    if (!this.e) return;
    this.raf = requestAnimationFrame(this.loop);
    const { run, t } = this, now = performance.now(), gap = now - this.last, dt = Math.min(200, gap); this.last = now;
    if (!run || !t) return;
    if (this.solo && gap > 600 && this.look() === 'go') { run.t0 += gap; this.stop(); }          // страница надолго замерла: за это время змейка не должна была ползти
    if (!this.solo && gap > 600 && this.look() === 'go') { this.numb = true; Promise.race([this.games.act('pause', {}, true), wait(2500)]).then(() => { this.numb = false; }); }          // вдвоём то же самое решает сервер: он стоит на последнем шаге, который мы подтвердили
    if (this.numb) { this.paint(); return; }
    const off = this.goal - this.skew; this.skew += Math.abs(off) > .4 ? off : clamp(off, -dt * 3e-5, dt * 3e-5);          // часы подводим плавно, чтобы змейка не дёргалась
    const st = this.look(), { race } = run;
    if (st === 'go' && this.ms > race.now.time) race.to(this.ms);
    if (!this.solo && !this.beating && (now - this.beatAt > (this.beats < 4 ? 180 : st === 'ready' || st === 'over' || st === 'pause' ? 2000 : 1000) || (st === 'go' || st === 'count') && now - Math.max(this.beatAt, this.sent) > 300)) this.beat();          // поворот сам говорит серверу то же, что и beat
    for (const q of this.later) if (q.at <= now) this.tell(q); this.later = this.later.filter(q => q.at > now);
    if (this.solo && st === 'go' && race.now.end && this.ms - race.now.time > MERCY + 15) this.finish();
    if (this.solo && st === 'go' && now - this.saved > 2500) this.store();
    const s = race.now, at = st === 'count' ? run.hold : this.ms;
    this.painter.draw(s, { f: s.n ? clamp((at - s.time) / Math.max(1, s.next - s.time), 0, 1) : 1, me: run.play === 'two' ? this.side : 'a', hues: this.painter.hues, seed: run.seed, night: s.has('dark'), doubt: run.play === 'two' ? this.side === 'a' ? 'b' : 'a' : run.play === 'one' ? 'a' : undefined, live: st === 'go', season: this.e.root.dataset.season ?? 'summer' }, now);
    this.meter(); this.paint();
  };
  protected seconds() { return (this.run?.race.now.time ?? 0) / 1000; }
  tick() { super.tick(); if (this.e && (this.state === 'go' || this.state === 'ready')) { this.seats(); this.advise(); } }
  /** Сколько очков в игре. Доигранную вдвоём посчитал сервер: после обновления правил страница могла бы насчитать другое. */
  private get sum() { const { t, run } = this; return t && !this.solo && over(t) ? t.score : run?.race.now.score ?? 0; }
  /** Счёт, рекорд и сердечки. */
  private meter() {
    const { run, sum } = this; if (!run) return;
    const s = run.race.now, best = this.app.g.s.games.snake.best[codeOf(run.rules, run.play)] ?? 0, set = (el: HTMLElement, v: string) => { if (el.textContent !== v) { el.textContent = v; return true; } return false; };
    if (set(this.score, String(sum)) && sum) this.score.animate([{ scale: 1.35 }, { scale: 1 }], 200);
    set(this.best, run.rules.mods.includes('calm') ? '–' : String(best));
    const most = s.has('calm') ? 0 : (run.play === 'one' ? 2 : 0) + (s.has('hearts') ? 2 : 0), left = s.lives + (s.end === 'crash' ? 0 : 1); this.hearts.hidden = !most;
    if (most && this.hearts.children.length !== most + 1) this.hearts.replaceChildren(...Array.from({ length: most + 1 }, () => icon(this.app.art, 'ui_heart', 24)));
    if (most) [...this.hearts.children].forEach((q, i) => q.classList.toggle('off', i >= left));
  }
  /** Сколько плодов осталось съесть, чтобы появилось сердечко для уснувшего. */
  private get need() { const s = this.run?.race.now; return s ? Math.max(0, s.due - s.ate) : 0; }
  private seats() { const { me, pal } = this.games; this.seat(this.mine, me, true); this.seat(this.pal, pal, false); }
  protected note(s: Seat, me: boolean): Kid[] {
    const { run, t } = this; if (!run || !t) return [];
    const st = this.look();
    if (st === 'ready') return this.solo ? [h('span', { class: 'long' }, `уровень ${s.level}`), h('span', { class: 'short' }, `ур. ${s.level}`)] : t.ready.includes(s.side) ? [h('span', { class: 'long' }, 'на старте'), h('span', { class: 'short' }, 'готово')] : [h('span', { class: 'long' }, 'ещё не на старте'), h('span', { class: 'short' }, 'ещё нет')];
    if (run.play === 'one') return [h('span', { class: 'long' }, s.side === t.helm ? 'вверх и вниз' : 'влево и вправо'), h('span', { class: 'short' }, s.side === t.helm ? '▲ ▼' : '◀ ▶')];
    const w = run.race.now.worms.find(q => q.side === (this.solo ? 'a' : s.side)); if (!w) return [];
    if (!w.out || run.play !== 'two' || st === 'over') return [h('span', { class: 'long' }, 'съедено '), String(w.ate)];
    const { need } = this; return [me ? 'спишь' : 'спит', need ? h('span', { class: 'nap' + (me ? ' long' : '') }, h('span', { class: 'long' }, 'ещё'), String(need), icon(this.app.art, 'item_#apple', 15, 15)) : null];
  }

  // ------------------------------------------------------------ карточка поверх поля
  /** Рисует карточку, если что-то изменилось: приглашение начать, отсчёт, пауза, итог. */
  private paint() {
    const { e, run, t } = this; if (!e || !run || !t) return;
    const st = this.look(), { me, pal } = this.games, s = run.race.now, now = performance.now(), n = st === 'count' ? clamp(Math.ceil((run.hold - this.ms) / (this.solo ? COUNT : DUO) * 3), 1, 3) : 0;
    if (n !== this.digit) {
      if (n) { this.num.textContent = String(n); this.num.animate(quiet.matches ? [{ opacity: 0 }, { opacity: 1, offset: .35 }, { opacity: .5 }] : [{ scale: 1.7, opacity: 0 }, { scale: 1, opacity: 1, offset: .35 }, { scale: .85, opacity: .5 }], { duration: (this.solo ? COUNT : DUO) / 3, easing: 'ease-out', fill: 'both' }); this.app.snd.play('snake_count'); }
      else if (st === 'go') { this.app.snd.play('snake_go'); this.hum(30); }
      this.digit = n; this.num.hidden = !n;
    }
    if (st !== this.state) {
      sparing(!this.solo && (st === 'go' || st === 'count')); this.state = st; this.since = now; e.root.dataset.state = st; this.seats(); this.advise();
      const off = st === 'count' || st === 'go';          // связь могла замереть и проспать отсчёт
      if (off && !this.solo && this.app.renewing) { this.app.hurry = true; this.games.act('pause', {}, true); }          // друг уже открыл новую страницу и продолжил, а моя ещё прежняя
      else if (off && this.gone) this.away();          // «Продолжить» или «Поехали» нажал друг, а я в другом окне
      if (st === 'count' && e.root.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();          // иначе стрелки достались бы полю для слов
      if (st === 'go') { this.hushed(); if (this.picking) this.pick(''); }
    }
    const calm = run.rules.mods.includes('calm'), wait = st === 'over' && now - this.since < 700, key = JSON.stringify([st, wait, run.key, run.text, t.ready, t.why, t.cut, t.away, pal?.login, pal?.state, this.picking, this.solo || this.games.prize, st === 'over' && this.sum, t.calls.length]);
    if (this.key === key) return;
    this.key = key; const playing = st === 'go' || st === 'count' || st === 'pause' || st === 'lost';
    this.law.lastElementChild!.textContent = playing && calm ? 'Закончить' : 'Правила'; this.law.disabled = playing && !calm && !this.solo; this.halt.disabled = !(st === 'go' || st === 'count' || st === 'pause'); this.halt.lastElementChild!.textContent = st === 'pause' ? 'Дальше' : 'Пауза';
    const btn = (text: string, fn: () => void, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onclick: () => { this.app.snd.play('click'); fn(); } }, text), role = me?.side === t.helm;
    const mods = run.rules.mods.length ? h('div', { class: 'plate-mods', role: 'img', 'aria-label': brief(run.rules, 30) }, run.rules.mods.slice(0, 14).map(m => svg(ART[m], 28, 40))) : null, kids: Kid[] = [];
    if (this.picking || st === 'go' || st === 'count' || wait) { this.card.hidden = true; return; }
    if (st === 'ready' && this.solo) kids.push(h('div', { class: 'how' + (touch ? ' swipe' : '') }, touch ? svg(HAND, 54, 40) : ['▲', '◀', '▼', '▶'].map((q, i) => h('kbd', { class: 'k' + i }, q))), h('b', {}, touch ? 'Проведи пальцем' : 'Нажми стрелку'), mods);
    else if (st === 'ready') kids.push(run.play === 'one' ? h('div', { class: 'role ' + (role ? 'up' : 'side') }, h('i', {}, role ? '▲' : '◀'), h('i', {}, role ? '▼' : '▶')) : null, h('b', {}, run.play === 'one' ? `Ты рулишь ${role ? 'вверх и вниз' : 'влево и вправо'}` : 'Две змейки, счёт общий'),
      run.rules.mods.length ? h('div', { class: 'plate-mods named' }, run.rules.mods.slice(0, 6).map(m => h('span', {}, svg(ART[m], 24, 40), ABOUT[m][0])), run.rules.mods.length > 6 ? h('span', {}, `и ещё ${run.rules.mods.length - 6}`) : null) : null, this.past ? h('small', {}, this.past) : null,
      h('div', { class: 'lamps' }, [me, pal].map(q => q && h('span', { class: t.ready.includes(q.side) ? 'on' : '' }, q === me ? 'Ты' : q.login))), me && t.ready.includes(me.side) ? h('small', {}, `Ждём, когда ${pal?.login ?? 'друг'} тоже нажмёт «Поехали»`) : btn('Поехали', () => this.ready()));
    else if (st === 'pause') kids.push(svg(ART.pause, 46, 40), h('b', {}, 'Пауза'), !this.solo && t.why ? h('small', {}, pal && pal.state !== 'here' ? `${pal.login} сейчас не в игре, подождём` : t.why === me?.login ? '' : t.cut ? `У игрока ${t.why} пропала связь` : t.away ? `${t.why} сейчас в другом окне` : `${t.why} просит передышку`) : null, btn('Продолжить', () => this.toggle()));
    else if (st === 'lost') kids.push(h('b', {}, 'Связь пропала'), h('small', {}, 'Ждём, игра не потеряется.'));
    else if (st === 'over') kids.push(h('div', { class: 'sum' }, icon(this.app.art, 'item_#apple', 44, 44), h('b', {}, this.sum)), s.end === 'full' ? h('b', {}, 'Поле заполнено целиком!') : t.why === 'left' && !this.solo ? h('b', {}, 'Друг уходит из игры') : null, h('small', {}, this.solo ? run.text : this.games.prize), h('div', { class: 'plate-btns' }, btn('Ещё раз', () => this.again()), btn('Правила', () => this.pick('rules'), 'gray')));
    this.card.replaceChildren(...(kids.flat().filter(Boolean) as Node[])); this.card.hidden = false; this.card.className = 'plate ' + st;
    if (st === 'pause' || st === 'over') this.card.animate(quiet.matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }], 180);
  }
  protected words(t: SnakeTable, me?: Seat, pal?: Seat): [string, string] {
    const { run } = this, st = this.look(); if (!run) return ['smile', ''];
    const s = run.race.now, { mods } = run.rules, tips = mods.map(m => `${ABOUT[m][0]}. ${ABOUT[m][1]}`), turn = (first: string[], ms: number, at: number): string => { const all = [...first, ...tips]; return all[Math.floor(at / ms) % all.length]; };
    if (st === 'over') { const e = [...this.evs.values()].flat().findLast(q => q.t === 'crash'), why = s.end === 'crash' && e?.why ? WHY[e.why] + ' ' : ''; return run.best || this.games.record && !this.solo ? ['happy', 'Это новый рекорд! Вот это змейка!'] : ['smile', `${why}${pal ? 'Сыграете' : 'Сыграем'} ещё?`]; }
    if (st === 'pause') return ['smile', 'Отдыхаем. Змейка никуда не уползёт.'];
    if (st === 'lost') return ['think', 'Связь пропала, жду вместе с вами.'];
    if ((st === 'go' || st === 'count') && run.play === 'two' && pal && s.live.length === 1) {
      const { need } = this, mine = s.live[0].side === me?.side, food = `ещё ${eaten(need)}`;
      return mine ? ['smile', need ? `${pal.login} спит. Съешь ${food}, и появится сердечко.` : `Доберись до сердечка, и ${pal.login} проснётся!`] : ['smile', need ? `Ты спишь. ${pal.login} съест ${food}, и появится сердечко.` : `${pal.login} доползёт до сердечка, и ты проснёшься.`];
    }
    if (st === 'go' || st === 'count') { if (mods.length) return ['smile', turn([], 14000, s.time)]; return ['smile', pal ? run.play === 'one' ? 'Договоритесь, кто когда поворачивает: так ползти проще.' : 'Если кто-то уснёт, второй поест, и появится сердечко, которое его разбудит.' : touch ? 'За одно движение пальца можно повернуть несколько раз.' : 'Пробел ставит паузу.']; }
    const at = performance.now() - this.since;
    if (pal) return ['smile', turn([run.play === 'one' ? `Змейка одна на двоих. ${me?.side === t.helm ? `Ты рулишь вверх и вниз, а ${pal.login} влево и вправо` : `Ты рулишь влево и вправо, а ${pal.login} вверх и вниз`}.${s.has('calm') ? '' : ` Сердечек ${s.lives + 1}.`}` : s.has('calm') ? 'Счёт у вас общий. Никто не уснёт: врезаться здесь не страшно.' : 'Счёт у вас общий. Если змейка друга уснёт, поешь, и появится сердечко. Оно её разбудит.'], 5000, at)];
    return ['smile', t.calls.length ? 'Зову! Пока ждём, можно поиграть.' : turn([touch ? 'Проведи пальцем в любую сторону. Рулить можно по всему экрану.' : 'Рули стрелками или буквами W, A, S, D.'], 5000, at)];
  }
  protected parting(): [string, string, () => void] { const st = this.look(); return ['Выйти', st === 'ready' || st === 'over' ? '' : 'Точно выйти?', () => this.games.quit()]; }

  // ------------------------------------------------------------ управление
  private wire() {
    const { root } = this.e!, fingers = new Map<number, { x: number; y: number; was: number }>();          // рулить можно любым пальцем, даже если другой ещё лежит на экране
    this.gone = !document.hasFocus();
    if (touch) { if (!history.state?.snake) history.pushState({ snake: 1 }, ''); addEventListener('popstate', this.goback); }
    this.e!.quit.addEventListener('click', () => { const st = this.look(); if (st === 'go' || st === 'count') this.toggle(); });          // пока переспрашиваем, змейка ждёт
    root.addEventListener('click', q => { if (q.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur(); });          // после щелчка по кнопке пробел снова ставит паузу, а не нажимает её ещё раз
    addEventListener('keydown', this.press, true); addEventListener('blur', this.away); addEventListener('focus', this.near); addEventListener('pagehide', this.store); document.addEventListener('visibilitychange', this.away);
    root.addEventListener('pointerdown', q => { this.near(); if (!(q.target as Element).closest('input, label, .invite')) fingers.set(q.pointerId, { x: q.clientX, y: q.clientY, was: -1 }); });
    root.addEventListener('pointermove', q => {
      const f = fingers.get(q.pointerId); if (!f) return; if (q.pointerType === 'mouse' && !q.buttons) { fingers.delete(q.pointerId); return; }          // кнопку мыши отпустили за краем окна
      const dx = q.clientX - f.x, dy = q.clientY - f.y, a = Math.abs(dx), b = Math.abs(dy); if (Math.max(a, b) < 18) return;
      f.x = q.clientX; f.y = q.clientY; if (Math.max(a, b) < Math.min(a, b) * 1.15) return;          // ровно наискосок: непонятно, куда
      const d: Dir = a > b ? dx > 0 ? 1 : 3 : dy > 0 ? 2 : 0; if (d === f.was) return; f.was = d;          // палец всё ещё ведут туда же: это один поворот
      try { root.setPointerCapture(q.pointerId); } catch { /* палец уже подняли */ }                      // движение могли начать с кнопки: теперь она не нажмётся
      this.steer(d, q.timeStamp);
    });
    for (const n of ['pointerup', 'pointercancel'] as const) root.addEventListener(n, q => { fingers.delete(q.pointerId); });
  }
  private press = (q: KeyboardEvent) => {
    const el = q.target as HTMLElement | null, d = KEYS[q.code], st = this.look(); this.near();
    if (!this.e || this.app.keeper.status === 'taken' || q.ctrlKey || q.metaKey || q.altKey || el instanceof HTMLInputElement && el.type !== 'checkbox') return;
    if (d !== undefined) { if (this.picking) return; q.preventDefault(); q.stopPropagation(); if (!q.repeat) this.steer(d, q.timeStamp); return; }
    if (this.picking || !['Space', 'KeyP', 'Enter'].includes(q.code) || q.code !== 'KeyP' && el?.closest?.('button')) return;
    q.preventDefault(); q.stopPropagation(); if (q.repeat) return;
    if (st === 'ready') { if (q.code !== 'KeyP') { if (this.solo) this.start(); else if (!this.early && !this.t!.ready.includes(this.side)) this.ready(); } }
    else if (st === 'over') { if (q.code !== 'KeyP' && !this.card.hidden) this.again(); }
    else if (st === 'pause' || q.code !== 'Enter') this.toggle();
  };
  /** Новая игра только что появилась, а рука ещё доигрывает прошлую: эти нажатия не значат «я готов». */
  private get early() { return performance.now() - this.since < 900; }
  /** Нажали стрелку или провели пальцем. at - когда. */
  private steer(d: Dir, at = performance.now()) {
    const st = this.look(), { run } = this; if (!run || this.picking) return;
    if (st === 'ready') { if (this.solo) this.start(d); else if (!this.early && !this.t!.ready.includes(this.side)) this.ready(); return; }
    if (st !== 'go' && st !== 'count') return;
    if (run.play === 'one' && (this.side === this.t!.helm) !== (d % 2 === 0)) { this.shake(this.mine.el); return; }          // этой стороной рулит друг
    if (this.queue.length < 3 && this.queue.at(-1) !== d) this.queue.push(d); this.pump(at);
  }
  /** Ставит следующий поворот из очереди на ближайший шаг. */
  private pump(at = performance.now()) {
    const { run, worm: w } = this; if (!run) return;
    const { race } = run, s = race.now, { side } = this, lag = this.ms - s.time, going = this.look() === 'go', slow = Math.abs(performance.now() - at) < 500 && performance.now() - at > lag;
    while (this.queue.length) {
      const d = this.queue[0], hit = s.ev.some(q => q.t === 'crash' && (q.side === side || run.play === 'one'));
      if (going && (hit || slow) && s.n && lag >= 0 && lag < MERCY && !race.busy(s.n, side) && d % 2 !== this.course % 2) { this.queue.shift(); if (hit) this.painter.calm(); this.send([s.n, side, d]); return; }          // опоздал самую малость или нажал ещё до шага, а страница узнала после: считаем, что успел
      if (!w || w.out || s.end) { this.queue = []; return; }
      if (w.flip || race.busy(s.n + 1, side)) return;                  // подождёт следующего шага
      const real = s.reels(w) ? back(d) : d; this.queue.shift();
      if (run.play !== 'one' && s.led(w) < 0 && !s.heeds(w, real)) continue;          // когда рулят двое, «пустое» нажатие может оказаться нужным: друг уже повернул, а я ещё не знаю
      this.send([s.n + 1, side, d]); return;
    }
  }
  /** До какого шага все мои повороты уже у сервера. Последний шаг ещё можно простить, поэтому его закрываем чуть позже. but - поворот, который едет этим же запросом. */
  private upto(but?: Turn): number { const s = this.run!.race.now; return Math.min(this.ms - s.time > MERCY + 5 ? s.n : s.n - 1, ...this.mail.filter(t => t !== but).map(t => t[0] - 1)); }
  /** Мой поворот: сразу виден у меня и уходит на сервер. */
  private async send(t: Turn) {
    const run = this.run!, from = performance.now(); if (!run.race.add(t)) return;
    this.app.snd.play('snake_turn');
    if (run.play === 'solo') return;
    const mine = { t, at: from }, e = this.t?.e, same = () => run === this.run && this.mail.includes(t); this.fly.push(mine); this.mail.push(t); this.sent = from;
    for (let from = performance.now(); same(); from = performance.now()) {
      const r = await post('game', { lease: this.app.keeper.lease, act: 'turn', round: this.t?.round, e, n: t[0], d: t[2], upto: this.upto(t) }, 2000).catch(() => null);
      if (!same()) return;
      if (r?.taken) { this.mail = this.mail.filter(q => q !== t); return; }          // ферму открыли на другом устройстве: играют уже там
      if (typeof r?.step !== 'number') { await wait(250); continue; }          // не дошло или потерялся ответ: повторяем то же самое, второй раз сервер его не запишет
      this.mail = this.mail.filter(q => q !== t); this.sample(r.now, from); mine.at = performance.now(); if (r.step === t[0]) return;
      if (r.step) mine.t = [r.step, t[1], t[2]]; else this.fly = this.fly.filter(q => q !== mine);
      run.race.shift(t, r.step); return;
    }
  }
  /** Повернул друг. */
  hear(round: number, text: string) { const { run, t } = this, turn = read(text); if (!run || !t || !turn || run.play === 'solo' || t.round !== round) return; this.heard = performance.now(); run.race.add(turn); }
  /** Который час у сервера: верим самому быстрому из последних ответов. */
  private sample(now: number, from: number) { const at = performance.now(), rtt = at - from; this.heard = at; this.times.push({ rtt, t: now + rtt / 2000 - at / 1000 }); if (this.times.length > 8) this.times.shift(); this.goal = this.times.reduce((a, b) => b.rtt < a.rtt ? b : a).t; if (this.beats < 3) this.skew = this.goal; }
  /** Говорим серверу, до какого шага всё прислали, и заодно сверяем часы и поле. Не сошлось дважды подряд: берём его журнал. Или игра там уже на паузе, а мы об этом не слышали. */
  private async beat() {
    const { run } = this, from = performance.now(); this.beating = true; this.beatAt = from; this.beats++;
    try {
      const r = await post('game', { lease: this.app.keeper.lease, act: 'beat', round: this.t?.round, e: this.t?.e, upto: this.upto() }, 2000); if (run !== this.run || typeof r.now !== 'number') return;
      this.sample(r.now, from); const { t } = this, mine = r.step ? run!.race.mark(r.step) : undefined;
      if ((!t || r.at === pulse(t)) && (mine === undefined || mine === r.mark)) this.odd = 0; else if (++this.odd > 1) { this.odd = 0; this.fly = this.fly.filter(q => this.mail.includes(q.t)); this.games.act('sync', {}, true); }          // мои повороты, на которые ещё нет ответа, остаются
    } catch { /* следующий будет вот-вот */ } finally { this.beating = false; }
  }

  // ------------------------------------------------------------ что случилось на поле
  private stepped = (s: Snake, again: boolean) => {
    const run = this.run!, now = performance.now(), { side } = this, solo = run.play === 'solo';
    if (again && s.n < this.seen - 7) return;
    this.seen = Math.max(this.seen, s.n); this.evs.set(s.n, s.ev); this.evs.delete(s.n - 30);
    for (const e of s.ev) {
      const key = `${e.t}${e.side ?? ''}${e.at}`, was = this.told.get(key); if (was !== undefined && Math.abs(was - s.n) < 5) continue;
      if (this.told.size > 300) this.told.clear(); this.told.set(key, s.n);
      const mine = !e.side || e.side === side || run.play === 'one', doubt = !solo && (!mine || run.play === 'one' && (e.t === 'crash' || e.t === 'life' || e.t === 'sleep') || e.t === 'crash' && (e.why === 'pal' || e.why === 'mirror'));
      if (e.t === 'crash' || (e.t === 'sleep' || e.t === 'life') && !doubt) this.painter.event(e.t === 'crash' ? { ...e, t: 'stop' } : e, s.ev, s, now);
      if (mine && (e.t === 'flip' || e.t === 'eat' && s.has('twin'))) this.queue = [];          // нажимали для прежней головы
      this.later.push({ at: now + (doubt ? DOUBT : e.t === 'crash' || e.t === 'sleep' || e.t === 'life' ? MERCY : e.t === 'eat' ? s.pace * .4 : 0), n: s.n, e, all: s.ev });
    }
    const w = this.worm; if (w && !w.out && !s.ev.some(e => e.t === 'crash' && e.side === w.side)) this.course = w.dir;
    if (again && s.n < this.seen) return;          // пересчитали прошлое из-за поворота друга: рулим только с того шага, где змейка сейчас
    const reel = !!w && s.reels(w); if (reel !== this.reel) { this.reel = reel; this.queue = []; }          // руль поменялся: нажатое раньше сработало бы наоборот
    this.pump();
  };
  /** Вибрация. Новая обрывает прежнюю, поэтому мелочь длинному узору не мешает. */
  private hum(...ms: number[]) { const now = performance.now(), long = ms.reduce((a, b) => a + b, 0); if (!touch || navigator.userActivation?.hasBeenActive === false || now < this.buzz && long < 40) return; this.buzz = now + long; navigator.vibrate?.(ms); }
  private hush() { if (performance.now() < this.buzz) { this.buzz = 0; navigator.vibrate?.(0); } }
  /** Звук, брызги и вибрация. Если друг всё-таки успел повернуть, события уже нет, и молчим. */
  private tell({ e, n, all }: Told) {
    const run = this.run!, s = run.race.now, now = performance.now(), key = `${e.t}${e.side ?? ''}${e.at}`; let still = false;
    for (let k = n - 4; k < n + 5 && !still; k++) still = !!this.evs.get(k)?.some(q => `${q.t}${q.side ?? ''}${q.at}` === key);
    if (!still) return;
    const { snd } = this.app, mine = !e.side || e.side === this.side || run.play === 'one', pan = ((e.at % s.w) / (s.w - 1) - .5) * .8, say = (id: string, vol = 1, rate = 0) => snd.play(id, vol * (mine ? 1 : .5), pan, 'sound', rate), hum = (...ms: number[]) => { if (mine) this.hum(...ms); };
    if (e.t !== 'sleep' && e.t !== 'life' || run.play !== 'solo' && (!mine || run.play === 'one')) this.painter.event(e, all, s, now);
    switch (e.t) {
      case 'eat': this.combo = now - this.ate < 3200 ? this.combo + 1 : 0; this.ate = now; say('snake_eat', 1, TUNE[Math.min(this.combo, TUNE.length - 1)]); hum(12); if (s.has('rush') && s.ate % 10 === 0 && s.ate < 41 && s.pace > 70) snd.play('snake_fast', .8); break;
      case 'hole': say('snake_hole'); hum(10, 30, 10); break;
      case 'flip': say('snake_flip'); break;
      case 'shed': say('snake_shed'); hum(20); break;
      case 'stone': setTimeout(() => snd.play('snake_stone', .9, pan), 150); hum(20); break;
      case 'key': say('snake_key'); setTimeout(() => snd.play('snake_lock', .8), 170); hum(15); break;
      case 'push': say('snake_push', .7); break;
      case 'crate': say('snake_crate'); hum(18); break;
      case 'stuck': snd.play('remove', .6, pan); break;
      case 'dizzy': say('snake_dizzy'); hum(20, 40, 20, 40, 20, 40, 20, 40, 20, 40, 20); break;
      case 'world': snd.play('snake_world', .9); break;
      case 'arrow': say('snake_arrow', .6); break;
      case 'open': case 'shut': snd.play('snake_gate', .45, pan); break;
      case 'hop': snd.play('toad', .22, pan); break;
      case 'steal': snd.play('animal_mouse', .5, pan); break;
      case 'mouse': say('animal_mouse'); say('snake_eat', .8, 1.26); hum(12); break;
      case 'gold': snd.play('snake_gold', .8, pan); break;
      case 'bonus': say('snake_bonus'); hum(15, 25, 25); break;
      case 'stop': say('snake_push', .35); break;
      case 'crash': say('snake_crash'); if (mine) { this.shake(this.e!.field); hum(90, 40, 60); } break;
      case 'sleep': if (!s.end) setTimeout(() => { snd.play('snake_sleep', 1, pan); this.hum(40, 60, 40); }, 360); break;
      case 'wake': snd.play('snake_wake', 1, pan); this.hum(15, 30, 15, 30, 30); break;
    }
  }
}
export const eaten = (n: number) => `${n} ${plural(n, 'плод', 'плода', 'плодов')}`;
