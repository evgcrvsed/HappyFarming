// Змейка на двоих: кто готов, когда старт и пауза, журнал поворотов и чем кончилось. Поле сервер считает тем же кодом, что и страницы, но только до шага, про который обе сказали: до него все повороты уже присланы.
import { Race, readAll } from '../shared/race.ts';
import { Snake, type Dir, type Rules } from '../shared/snake.ts';
import type { Side } from '../shared/table.ts';

/** Страницы молчат: подтверждённый шаг отстал от часов на столько миллисекунд. Дальше змейки ползли бы вслепую, и сервер ставит паузу. */
const LAG = 2500;
/** Отсчёт «три, два, один» перед началом и после паузы, секунды. */
const COUNT = 3;
/** Дальше стольких шагов вперёд повороты не принимаем: столько в очереди не бывает. */
const AHEAD = 30;

export interface CrawlDump { rules: Rules; seed: number; helm: Side; phase: Crawl['phase']; ready: Side[]; t0: number; t1: number; stop?: number; why: string; cut: boolean; away?: boolean; score: number; e: number; n: number; log: string; mark?: string; got?: number }

export class Crawl {
  rules: Rules; seed: number; helm: Side; phase: 'new' | 'play' | 'over' = 'new'; ready: Side[] = [];
  /** t0 - начало по часам сервера. Пауза сдвигает его, поэтому «сейчас минус t0» это всегда время самой игры. stop - на какой её миллисекунде стоим. why - кто поставил паузу или почему всё кончилось. cut - пауза не нарочно: у него пропала связь, away - он ушёл в другое окно. */
  t0 = 0; t1 = 0; stop?: number; why = ''; cut = false; away = false; score = 0;
  race: Race;
  /** Заход: растёт при каждом старте и продолжении. Что послано до паузы, после неё уже не годится. */
  e = 0;
  /** До какого шага каждый игрок уже всё прислал. Дальше меньшего из них сервер не считает: поворот может быть ещё в пути. */
  private sure: Record<Side, number> = { a: 0, b: 0 };
  /** На какой шаг записан каждый присланный поворот этого захода. Не дождавшись ответа, страница присылает его ещё раз. */
  private told = new Map<string, number>();
  constructor(rules: Rules, helm: Side, seed = Math.floor(Math.random() * 2 ** 32) | 0, log = '') { this.rules = rules; this.helm = helm; this.seed = seed; this.race = new Race(() => new Snake(rules, seed, rules.duo, helm), readAll(log)); }
  get going() { return this.phase === 'play' && this.stop === undefined; }
  private at(now: number) { return Math.round((now - this.t0) * 1000); }
  /** Доводит игру до шага, который подтвердили обе страницы. Быстрее своих часов не идёт. */
  private run(now: number) { const { race } = this, n = Math.min(this.sure.a, this.sure.b), ms = this.at(now) + 150; while (!race.now.end && race.now.n < n && race.now.next <= ms) race.to(race.now.next); }
  private anew() { this.e++; this.told.clear(); this.sure = { a: this.race.now.n, b: this.race.now.n }; }
  /** Страница говорит: до этого шага все мои повороты уже у тебя. */
  hear(side: Side, upto: unknown, now: number) { if (this.going && Number.isInteger(upto)) { this.sure[side] = Math.max(this.sure[side], upto as number); this.run(now); } }
  /** Змейки давно ползут без вестей от кого-то из игроков. */
  mute(now: number): Side | '' { return this.going && this.at(now) - this.race.now.time > LAG + this.race.now.pace ? this.sure.a <= this.sure.b ? 'a' : 'b' : ''; }

  start(now: number) { this.phase = 'play'; this.t0 = now + COUNT; this.stop = undefined; this.why = ''; this.anew(); }
  pause(now: number, why: string, cut = false, away = false): boolean {
    if (!this.going) return false;
    this.run(now); this.stop = this.race.now.time; this.why = why; this.cut = cut; this.away = away; this.race.trim(this.race.now.n);
    if (this.race.now.end) this.finish('');
    return true;
  }
  resume(now: number): boolean { if (this.phase !== 'play' || this.stop === undefined) return false; this.t0 = now + COUNT - this.stop / 1000; this.stop = undefined; this.why = ''; this.anew(); return true; }
  /** Поворот. Возвращает шаг, на который он записан, 0 - не принят. */
  turn(side: Side, n: number, d: Dir, now: number): number {
    if (!this.going) return 0;
    const { race } = this, last = race.now.n, key = `${n}${side}${d}`, was = this.told.get(key); if (was) return was;
    let k = Math.max(n, last + 1); while (race.busy(k, side)) k++;
    if (race.now.end || k > last + LAG / race.now.pace + AHEAD) return 0;
    race.add([k, side, d]); this.told.set(key, k);
    return k;
  }
  /** Прошло время. true - игра только что кончилась. */
  tick(now: number): boolean { if (!this.going) return false; this.run(now); if (!this.race.now.end) return false; this.finish(''); return true; }
  /** Игру прервали: друг ушёл или оба наигрались. Съеденное засчитывается. */
  halt(now: number, why: string) { if (this.going) this.run(now); this.finish(why); }
  /** Расчёт сломался. Съеденное засчитывается, а дальше не играем. */
  scrap() { this.finish(''); }
  private finish(why: string) { const { now } = this.race; this.phase = 'over'; this.stop = undefined; this.why = why; this.score = now.score; this.t0 ||= now.time; this.t1 = this.t0 + now.time / 1000; }

  toJSON(): CrawlDump { const { rules, seed, helm, phase, ready, t0, t1, stop, why, cut, away, score } = this; return { rules, seed, helm, phase, ready, t0, t1, stop, why, cut, away, score, e: this.e, n: this.race.now.n, log: this.race.text, mark: this.race.now.mark, got: this.race.now.score }; }
  /** Игра из базы. Сервер перезапускали, поэтому она стоит на паузе там, где он её оставил. Если вышло обновление и по новым правилам та же игра пошла бы иначе, она окончена, а съеденное засчитано. */
  static load(d: CrawlDump, saved: number): Crawl {
    const c = new Crawl(d.rules, d.helm, d.seed, d.log); Object.assign(c, { phase: d.phase, ready: d.ready, t0: d.t0, t1: d.t1, stop: d.stop, why: d.why, cut: d.cut, away: !!d.away, score: d.score, e: d.e });
    while (!c.race.now.end && c.race.now.n < d.n) c.race.to(c.race.now.next);
    if (c.phase === 'play' && d.mark !== undefined && c.race.now.mark !== d.mark) { c.finish(''); c.score = d.got ?? c.score; return c; }
    if (c.going) { c.anew(); c.pause(saved, d.why, d.cut, d.away); }
    return c;
  }
}
