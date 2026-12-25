// Иван думает над ходом в отдельном потоке: ферма и доска в это время не замирают.
import type { Level } from '../shared/chess.ts';
import { think } from '../shared/think.ts';

const own = self as unknown as { onmessage: (e: MessageEvent<{ n: number; moves: string; level: Level }>) => void; postMessage(d: { n: number; move: string }): void };
own.onmessage = ({ data: { n, moves, level } }) => own.postMessage({ n, move: think(moves, level) });
