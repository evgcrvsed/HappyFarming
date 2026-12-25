// Партия, где двое ходят по очереди: общее у шахмат, шашек и крестиков-ноликов. Чей ход, чем кончилось, просьбы о ничьей и о возврате хода. Сами правила в chess.ts, checkers.ts и xo.ts.
import { across, type Base, type Side } from './table.ts';

/** 0 - Ивана за столом нет, 1 - играет легко, 3 - старается. */
export type Level = 0 | 1 | 2 | 3;
export const isLevel = (v: unknown): v is Level => v === 1 || v === 2 || v === 3;
export const LEVELS = ['Легко', 'Средне', 'Трудно'];
/** О чём просят соперника: согласиться на ничью или вернуть ход. */
export type Plea = { side: Side; what: 'draw' | 'back' };
/** Партию можно закончить и не доиграв: сдаться, согласиться на ничью или уйти из-за стола. */
export type Break = '' | 'resign' | 'agreed' | 'left';
/** moves - ходы словами через пробел, white - кто ходит первым: белые или крестики. winner - кто победил, пусто - ничья. ivan - как играет Иван, если второе место занял он. tally - сколько партий выиграла каждая сторона, пока за столом те же двое. */
export interface Turns<E extends string> extends Base { moves: string; white: Side; phase: 'new' | 'play' | 'over'; end: E | Break; winner: Side | ''; ivan: Level; ask?: Plea; tally?: Record<Side, number> }
/** Сколько сделано ходов. */
export const plies = (moves: string | string[]) => typeof moves === 'string' ? moves ? moves.split(' ').length : 0 : moves.length;
/** Чей ход. */
export const mover = (t: { moves: string | string[]; white: Side }): Side => plies(t.moves) % 2 ? across(t.white) : t.white;
/** 1 - победа, 0 - ничья, -1 - поражение. */
export const scored = (t: { winner: Side | '' }, side: Side) => !t.winner ? 0 : t.winner === side ? 1 : -1;

/** Партия на сервере. E - чем она может кончиться по правилам. */
export abstract class Duel<E extends string> {
  moves: string[] = []; white: Side; phase: Turns<E>['phase'] = 'new'; t0 = 0; t1 = 0; end: E | Break = ''; winner: Side | '' = ''; ivan: Level = 0; ask?: Plea;
  /** Кому и в чём соперник уже отказал: до следующего хода об этом больше не спрашивают. */
  refused: string[] = [];
  constructor(white: Side, ivan: Level = 0) { this.white = white; this.ivan = ivan; }
  /** Делает ход на доске. false - так ходить нельзя. */
  protected abstract step(text: string): boolean;
  /** Чем партия кончилась после этого хода. Пусто - идёт дальше. */
  protected abstract result(): E | '';
  /** Ходы вернули: доску надо расставить заново. */
  protected abstract clear(): void;
  /** Так партия кончается победой того, кто ходил. Остальное по правилам ничья. */
  protected abstract wins(end: E): boolean;
  play(side: Side, text: string, now: number): boolean {
    if (this.phase === 'over' || mover(this) !== side || !this.step(text)) return false;
    if (this.phase === 'new') { this.phase = 'play'; this.t0 = now; }
    this.moves.push(text); this.refused = [];
    if (this.ask && (this.ask.what === 'back' || this.ask.side !== side)) this.ask = undefined;      // вместо ответа сделан ход. Своё предложение ничьей ход не снимает
    const end = this.result();
    if (end) this.stop(end, this.wins(end) ? side : '', now);
    return true;
  }
  stop(end: E | Break, winner: Side | '', now: number) { this.phase = 'over'; this.end = end; this.winner = winner; this.t1 = now; this.t0 ||= now; this.ask = undefined; }
  /** Можно ли этому игроку вернуть свой последний ход. Ответ соперника, если он уже есть, возвращается вместе с ним. */
  spare(side: Side): number { const n = mover(this) === side ? 2 : 1; return this.phase === 'play' && this.moves.length >= n ? n : 0; }
  back(side: Side): boolean {
    const n = this.spare(side); if (!n) return false;
    this.moves.splice(-n); this.clear(); this.ask = undefined; this.refused = [];
    if (!this.moves.length) { this.phase = 'new'; this.t0 = 0; }
    return true;
  }
}
