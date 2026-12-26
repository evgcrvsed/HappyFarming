// Стол мини-игры: кто за ним сидит, кого позвали, чем кончилось. Это общее у всех мини-игр, а сами они описаны в mines.ts, snake.ts, chess.ts, checkers.ts и xo.ts.
import type { CheckersResult, CheckersTable } from './checkers.ts';
import type { ChessResult, ChessTable } from './chess.ts';
import type { Look } from './game.ts';
import type { MinesResult, MinesTable, Size } from './mines.ts';
import type { Rules, SnakeResult, SnakeTable } from './snake.ts';
import type { Grid, XoResult, XoTable } from './xo.ts';

export type Game = 'mines' | 'snake' | 'chess' | 'checkers' | 'xo';
/** Место за столом. От него зависит цвет флажков в сапёре, а кто ходит первым, написано на самом столе. */
export type Side = 'a' | 'b';
export const across = (s: Side): Side => s === 'a' ? 'b' : 'a';

/** Кто сидит за столом. dug - сколько клеток он открыл в сапёре. prize - сидел за столом, когда игра закончилась, и она ему засчитана. В сапёре 2 значит, что победили вдвоём, и награда вдвое больше. skin - какого цвета его змейка. */
export interface Seat { login: string; look: Look; level: number; side: Side; state: 'here' | 'away' | 'off'; dug: number; prize?: number; skin?: number }
/** Стол, каким его видит игрок. v - номер перемены: запоздавшее известие не перебьёт новое. round - которая это игра за столом. t0 и t1 - начало и конец по часам сервера, calls - кого позвали и ждут. */
export interface Base { id: string; v: number; round: number; t0: number; t1: number; seats: Seat[]; calls: string[] }
export type Table = MinesTable | SnakeTable | ChessTable | CheckersTable | XoTable;
/** Игра окончена. */
export const over = (t: Table) => t.phase !== 'new' && t.phase !== 'play';
/** Сколько секунд шла игра. */
export const took = (t: { t0: number; t1: number }) => Math.max(1, Math.round(t.t1 - t.t0));

/** Итог игры для одного игрока. key - которая это игра: стол и номер игры за ним, sec - сколько она шла. */
export type Result = { key: string; sec: number } & (MinesResult | SnakeResult | ChessResult | CheckersResult | XoResult);
/** Приглашение: кто зовёт и во что. white - позванный ходит первым: белыми или крестиками. */
export type Call = { room: string; from: string; look: Look } & ({ game: 'mines'; size: Size } | { game: 'snake'; rules: Rules } | { game: 'chess' | 'checkers'; white: boolean } | { game: 'xo'; size: Grid; white: boolean });
/** Кого можно позвать. busy - с кем он уже играет. */
export interface Mate { login: string; look: Look; level: number; away: boolean; busy: string }
