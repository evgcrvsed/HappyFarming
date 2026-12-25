// Все игры, где ходят по очереди, одним списком: начать партию, поднять её из базы и подвести итог.
import { CheckersMatch, outcomeCheckers, PURSE, type CheckersTable } from './checkers.ts';
import { Match, outcome, PRIZE, type ChessTable } from './chess.ts';
import type { Level } from './duel.ts';
import type { Side } from './table.ts';
import { GRIDS, isGrid, outcomeXo, XoMatch, type Grid, type XoTable } from './xo.ts';

export type DuelTable = ChessTable | CheckersTable | XoTable;
export type DuelGame = DuelTable['game'];
export const isDuel = (g: unknown): g is DuelGame => g === 'chess' || g === 'checkers' || g === 'xo';
/** Партия на сервере. */
export type Party = Match | CheckersMatch | XoMatch;
/** Новая партия. size - на каком поле, это есть только у крестиков-ноликов. */
export const begin = (game: DuelGame, white: Side, ivan: Level, size: unknown): Party => game === 'chess' ? new Match(white, ivan) : game === 'checkers' ? new CheckersMatch(white, ivan) : new XoMatch(isGrid(size) ? size : 's', white, ivan);
/** Партия, прочитанная из базы. У сохранённых прежней версией имени игры ещё нет: это шахматы. */
export const revive = (m: Party): Party => { const game = m.game ?? 'chess'; return Object.assign(begin(game, m.white, m.ivan, 'size' in m ? m.size : ''), m, { game }) as Party; };
/** Чем партия кончилась для side и сколько за это монет. */
export const settle = (t: Party | DuelTable, side: Side) => t.game === 'xo' ? outcomeXo(t, side) : t.game === 'checkers' ? outcomeCheckers(t, side) : outcome(t, side);
/** Сколько монет за победу над другом и над Иваном на каждом уровне. */
export const prize = (game: DuelGame, grid: Grid): { friend: number; ivan: number[] } => game === 'xo' ? GRIDS[grid] : game === 'checkers' ? PURSE : PRIZE;
