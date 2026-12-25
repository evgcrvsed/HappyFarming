// Стол мини-игры: кто за ним сидит, кого позвали, чем кончилось. Это общее у сапёра и шахмат, а сами игры описаны в mines.ts и chess.ts.
import type { ChessResult, ChessTable } from './chess.ts';
import type { Look } from './game.ts';
import type { MinesResult, MinesTable, Size } from './mines.ts';

export type Game = 'mines' | 'chess';
/** Место за столом. От него зависит цвет флажков в сапёре, а кто играет белыми, написано на самом столе. */
export type Side = 'a' | 'b';
export const across = (s: Side): Side => s === 'a' ? 'b' : 'a';

/** Кто сидит за столом. dug - сколько клеток он открыл в сапёре. prize - сидел за столом, когда игра закончилась, и она ему засчитана. В сапёре 2 значит, что победили вдвоём, и награда вдвое больше. */
export interface Seat { login: string; look: Look; level: number; side: Side; state: 'here' | 'away' | 'off'; dug: number; prize?: number }
/** Стол, каким его видит игрок. v - номер перемены: запоздавшее известие не перебьёт новое. round - которая это игра за столом. t0 и t1 - начало и конец по часам сервера, calls - кого позвали и ждут. */
export interface Base { id: string; v: number; round: number; t0: number; t1: number; seats: Seat[]; calls: string[] }
export type Table = MinesTable | ChessTable;
/** Игра окончена. */
export const over = (t: Table) => t.phase !== 'new' && t.phase !== 'play';
/** Сколько секунд шла игра. */
export const took = (t: { t0: number; t1: number }) => Math.max(1, Math.round(t.t1 - t.t0));

/** Итог игры для одного игрока. key - которая это игра: стол и номер игры за ним, sec - сколько она шла. */
export type Result = { key: string; sec: number } & (MinesResult | ChessResult);
/** Приглашение: кто зовёт и во что. white - позванному играть белыми. */
export type Call = { room: string; from: string; look: Look } & ({ game: 'mines'; size: Size } | { game: 'chess'; white: boolean });
/** Кого можно позвать. busy - с кем он уже играет. */
export interface Mate { login: string; look: Look; level: number; away: boolean; busy: string }
