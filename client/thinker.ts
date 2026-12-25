// Иван думает над ходом в отдельном потоке: ферма и доска в это время не замирают.
import type { Level } from '../shared/duel.ts';
import type { DuelGame } from '../shared/duels.ts';
import { think } from '../shared/think.ts';
import { thinkCheckers } from '../shared/think-checkers.ts';
import { thinkXo } from '../shared/think-xo.ts';
import type { Grid } from '../shared/xo.ts';

/** Что решить: во что играем, ходы партии и как стараться. grid - поле для крестиков-ноликов. */
export interface Task { game: DuelGame; moves: string; level: Level; grid: Grid }
export const answer = ({ game, moves, level, grid }: Task, ms?: number) => game === 'xo' ? thinkXo(moves, grid, level, ms) : game === 'checkers' ? thinkCheckers(moves, level, ms) : think(moves, level, ms);

const own = self as unknown as { onmessage: (e: MessageEvent<Task & { n: number }>) => void; postMessage(d: { n: number; move: string }): void };
if (!('document' in self)) own.onmessage = ({ data }) => own.postMessage({ n: data.n, move: answer(data) });
