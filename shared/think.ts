// Как Иван думает над ходом: перебирает свои ходы и ответы соперника и выбирает то, после чего его положение лучше.
import { BISHOP, BLACK, Chess, from, KING, KNIGHT, PAWN, QUEEN, replay, ROOK, to, turned, word } from './chess.ts';
import type { Level } from './duel.ts';

/** Цена фигур в сотых долях пешки: в начале партии и под её конец. */
const EARLY = [0, 90, 330, 345, 480, 980, 0], LATE = [0, 115, 300, 320, 540, 960, 0];
/** Сколько сил на доске: 24 - все на месте, 0 - остались короли и пешки. */
const FORCE = [0, 0, 1, 1, 2, 4, 0], MATE = 30000;
/** Насколько клетка хороша для фигуры белых. x - вертикаль от a, r - горизонталь от первой. */
function place(t: number, x: number, r: number, late: boolean): number {
  const side = Math.abs(x - 3.5), far = side + Math.abs(r - 3.5), mid = side < 1;           // far: 1 - самый центр, 7 - угол
  switch (t) {
    case PAWN: return late ? [0, 0, 6, 16, 36, 66, 112, 0][r] : [0, 0, 4, 10, 18, 30, 60, 0][r] + (mid ? [0, -18, 6, 24, 26, 20, 10, 0][r] : side < 2 ? [0, -4, 4, 10, 10, 8, 6, 0][r] : x > 4 || x < 2 ? [0, 8, 2, -8, -10, -6, 0, 0][r] : 0);
    case KNIGHT: return (late ? 14 : 24) - 11 * (far - 1) - (r === 0 ? 8 : 0) + (r > 2 && r < 6 ? 6 : 0);
    case BISHOP: return 12 - 4 * (far - 1) - (r === 0 && !late ? 12 : 0) + (r === 1 && (x === 1 || x === 6) ? 10 : 0);
    case ROOK: return r === 6 ? 18 : r === 0 && !late ? 8 - 3 * Math.floor(side) : 0;
    case QUEEN: return late ? 16 - 5 * (far - 1) : r === 0 ? 0 : r > 3 ? -6 : 4 - 2 * Math.floor(side);
    default: return late ? 30 - 11 * (far - 1) : r === 0 ? x === 6 || x === 2 ? 34 : x === 7 || x === 1 ? 26 : x === 4 ? 0 : -10 : -22 - 18 * r;
  }
}
const EARLY_AT: Int16Array[] = [], LATE_AT: Int16Array[] = [];
for (let p = 0; p < 16; p++) for (const [list, worth, late] of [[EARLY_AT, EARLY, false], [LATE_AT, LATE, true]] as const) {
  const t = p & 7, a = list[p] = new Int16Array(128);
  if (t && t < 7) for (let i = 0; i < 120; i++) if (!(i & 0x88)) { const y = i >> 4, v = worth[t] + place(t, i & 7, p & BLACK ? y : 7 - y, late); a[i] = p & BLACK ? -v : v; }
}
/** Пешка, которой никто уже не помешает дойти до края: чем ближе она к нему, тем дороже. */
const FREE = [0, 4, 10, 24, 48, 84, 130, 0];

/** Насколько положение хорошо для того, чей ход. */
const most = new Int8Array(10), least = new Int8Array(10), pawnsW = new Int8Array(10), pawnsB = new Int8Array(10);
export function judge(c: Chess): number {
  const { board, kings } = c; let a = 0, b = 0, force = 0, bw = 0, bb = 0, white = 0, black = 0;
  pawnsW.fill(0); pawnsB.fill(0); most.fill(-1); least.fill(8);                              // most - самая задняя пешка чёрных на вертикали, least - самая задняя пешка белых
  for (let i = 0; i < 120; i++) {
    if (i & 0x88) { i += 7; continue; }
    const p = board[i]; if (!p) continue;
    a += EARLY_AT[p][i]; b += LATE_AT[p][i];
    const t = p & 7, x = (i & 7) + 1; force += FORCE[t];
    if (t === PAWN) { if (p & BLACK) { pawnsB[x]++; if (7 - (i >> 4) > most[x]) most[x] = 7 - (i >> 4); } else { pawnsW[x]++; if (7 - (i >> 4) < least[x]) least[x] = 7 - (i >> 4); } }
    else if (t === BISHOP) { if (p & BLACK) bb++; else bw++; }
    if (t !== KING) { if (p & BLACK) black += LATE[t]; else white += LATE[t]; }
  }
  let s = (bw > 1 ? 32 : 0) - (bb > 1 ? 32 : 0);
  for (let i = 0; i < 120; i++) {
    if (i & 0x88) { i += 7; continue; }
    const p = board[i], t = p & 7; if (t !== PAWN && t !== ROOK) continue;
    const x = (i & 7) + 1, r = 7 - (i >> 4);
    if (t === ROOK) { if (p & BLACK) { if (!pawnsB[x]) s -= pawnsW[x] ? 10 : 20; } else if (!pawnsW[x]) s += pawnsB[x] ? 10 : 20; continue; }
    if (p & BLACK) { if (!pawnsB[x - 1] && !pawnsB[x + 1]) s += 11; if (least[x] > r && least[x - 1] >= r && least[x + 1] >= r) b -= FREE[7 - r]; }
    else { if (!pawnsW[x - 1] && !pawnsW[x + 1]) s -= 11; if (most[x] < r && most[x - 1] <= r && most[x + 1] <= r) b += FREE[r]; }
  }
  for (let x = 1; x < 9; x++) s += (pawnsB[x] > 1 ? 14 * (pawnsB[x] - 1) : 0) - (pawnsW[x] > 1 ? 14 * (pawnsW[x] - 1) : 0);
  if (force > 8) for (const me of [0, 1]) {                                                    // пешки перед королём прикрывают его, пока у соперника есть чем нападать
    const k = kings[me], d = me ? 16 : -16, own = PAWN + me * 8; let cover = 0;
    for (const q of [d - 1, d, d + 1]) if (!(k + q & 0x88)) { if (board[k + q] === own) cover += 12; else if (!(k + q + d & 0x88) && board[k + q + d] === own) cover += 5; }
    a += me ? -cover : cover;
  }
  if (!white !== !black) {                                                                     // у соперника один король: теснить его к краю и подводить своего
    const [mine, his] = black ? [kings[1], kings[0]] : [kings[0], kings[1]], edge = Math.abs((his & 7) - 3.5) + Math.abs((his >> 4) - 3.5), gap = Math.abs((mine & 7) - (his & 7)) + Math.abs((mine >> 4) - (his >> 4));
    s += (black ? -1 : 1) * (edge * 14 + (14 - gap) * 6);
  }
  const f = Math.min(24, force); s += (a * f + b * (24 - f)) / 24;
  return Math.round(c.turn ? -s : s) + 8;                                                       // небольшой плюс за право хода
}

const BITS = 17, ROOM = 1 << BITS;
class Search {
  nodes = 0; out = false; best = 0;
  private c: Chess; private till: number;
  // память о позициях: одна и та же часто получается разными путями
  private keys = new Float64Array(ROOM); private moves = new Int32Array(ROOM); private notes = new Int32Array(ROOM); private depths = new Int8Array(ROOM); private kinds = new Uint8Array(ROOM);
  private killers = new Int32Array(256); private luck = new Int32Array(2048); private scores: Int32Array[] = [];
  constructor(c: Chess, till: number) { this.c = c; this.till = till; }

  private late() { if ((++this.nodes & 1023) === 0 && performance.now() > this.till) this.out = true; return this.out; }
  /** Сначала смотрим ходы, которые скорее всего хороши: тогда плохие отбрасываются быстрее. */
  private rate(list: number[], first: number, ply: number): Int32Array {
    const { board } = this.c, s = this.scores[ply] ??= new Int32Array(256);
    for (let n = 0; n < list.length; n++) {
      const m = list[n], a = board[from(m)], b = board[to(m)], q = turned(m);
      s[n] = m === first ? 1e9 : b ? 1e6 + (b & 7) * 100 - (a & 7) : q === QUEEN ? 9e5 : m === this.killers[ply * 2] ? 8e5 : m === this.killers[ply * 2 + 1] ? 7e5 : this.luck[a << 7 | to(m)];
    }
    return s;
  }
  private next(list: number[], s: Int32Array, n: number): number { let k = n; for (let j = n + 1; j < list.length; j++) if (s[j] > s[k]) k = j; const m = list[k]; list[k] = list[n]; list[n] = m; const v = s[k]; s[k] = s[n]; s[n] = v; return m; }

  /** Доигрывает взятия до спокойной позиции: иначе Иван остановился бы на середине размена. */
  calm(alpha: number, beta: number, ply: number): number {
    if (this.late()) return 0;
    const { c } = this, hot = ply < 60 && c.check, now = hot ? -MATE + ply : judge(c);
    if (!hot) { if (now >= beta) return now; if (now > alpha) alpha = now; }
    const list = c.pseudo(!hot), s = this.rate(list, 0, ply); let best = now;
    for (let n = 0; n < list.length; n++) {
      const m = this.next(list, s, n), b = c.board[to(m)] & 7;
      if (!hot && now + EARLY[b] + (turned(m) ? 800 : 0) + 160 < alpha) continue;             // даже с этой добычей положение не спасти
      if (!c.make(m)) continue;
      const v = -this.calm(-beta, -alpha, ply + 1); c.undo();
      if (this.out) return 0;
      if (v > best) { best = v; if (v > alpha) { alpha = v; if (v >= beta) break; } }
    }
    return best;
  }
  /** Лучшее, чего можно добиться за depth ходов вперёд при лучших ответах соперника. */
  deep(depth: number, alpha: number, beta: number, ply: number, skip = true): number {
    const { c } = this, check = c.check;
    if (check) depth++;
    if (depth <= 0 || ply > 60) return this.calm(alpha, beta, ply);
    if (this.late()) return 0;
    if (ply && (c.half >= 100 || c.seen() >= 2)) return 0;
    const { key } = c, at = (c.a ^ c.b >>> 7 ^ (c.turn ? 0x5bd1 : 0)) & ROOM - 1, known = this.keys[at] === key;
    if (known && ply && this.depths[at] >= depth) {
      let v = this.notes[at]; if (v > MATE - 200) v -= ply; else if (v < -MATE + 200) v += ply;
      const k = this.kinds[at]; if (k === 0 || k === 1 && v >= beta || k === 2 && v <= alpha) return v;
    }
    if (skip && !check && depth > 2 && beta < MATE - 200 && beta > -MATE + 200 && judge(c) >= beta) {      // если хорошо даже без хода, то с ходом тем более
      let rich = false; for (let i = 0; i < 120 && !rich; i++) { if (i & 0x88) { i += 7; continue; } const p = c.board[i], t = p & 7; rich = t > PAWN && t < KING && (p & 8) === c.turn; }
      if (rich) { c.pass(); const v = -this.deep(depth - 3, -beta, -beta + 1, ply + 1, false); c.unpass(); if (this.out) return 0; if (v >= beta) return v > MATE - 200 ? beta : v; }
    }
    const list = c.pseudo(), s = this.rate(list, known ? this.moves[at] : 0, ply), start = alpha; let best = -MATE + ply, move = 0, tried = 0;
    for (let n = 0; n < list.length; n++) {
      const m = this.next(list, s, n), quiet = !c.board[to(m)] && !turned(m), who = c.board[from(m)];
      if (!c.make(m)) continue;
      let v: number; tried++;
      if (tried === 1) v = -this.deep(depth - 1, -beta, -alpha, ply + 1);
      else {
        const less = quiet && !check && depth > 2 && tried > 4 ? tried > 12 ? 2 : 1 : 0;
        v = -this.deep(depth - 1 - less, -alpha - 1, -alpha, ply + 1);
        if (v > alpha && (less || v < beta)) v = -this.deep(depth - 1, -beta, -alpha, ply + 1);
      }
      c.undo();
      if (this.out) return 0;
      if (v > best) {
        best = v; move = m; if (!ply) this.best = m;
        if (v > alpha) { alpha = v; if (v >= beta) { if (quiet) { if (this.killers[ply * 2] !== m) { this.killers[ply * 2 + 1] = this.killers[ply * 2]; this.killers[ply * 2] = m; } this.luck[who << 7 | to(m)] = Math.min(6e5, this.luck[who << 7 | to(m)] + depth * depth); } break; } }
      }
    }
    if (!tried) return check ? -MATE + ply : 0;
    this.keys[at] = key; this.moves[at] = move; this.depths[at] = depth; this.notes[at] = best > MATE - 200 ? best + ply : best < -MATE + 200 ? best - ply : best; this.kinds[at] = best >= beta ? 1 : best > start ? 0 : 2;
    return best;
  }
}

/** Начала партий, которые Иван помнит наизусть: с ними он каждый раз играет по-разному. */
export const OPENINGS = ['e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7', 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6', 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8e7 e1g1 e8g8', 'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6 b1c3 f8b4', 'e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4 d2d4 d6d5', 'e2e4 e7e5 b1c3 g8f6 f1c4 b8c6 d2d3 f8b4',
  'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6', 'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g7g6 b1c3 f8g7', 'e2e4 c7c5 b1c3 b8c6 g2g3 g7g6 f1g2 f8g7', 'e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5 f8e7', 'e2e4 e7e6 d2d4 d7d5 e4d5 e6d5 g1f3 g8f6', 'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5', 'e2e4 d7d5 e4d5 d8d5 b1c3 d5a5 d2d4 g8f6',
  'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8', 'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 e7e6 e2e3 b8d7', 'd2d4 d7d5 g1f3 g8f6 c1f4 e7e6 e2e3 f8d6', 'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8', 'd2d4 g8f6 c2c4 e7e6 g1f3 b7b6 g2g3 c8b7', 'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8', 'c2c4 e7e5 b1c3 g8f6 g1f3 b8c6 g2g3 d7d5', 'g1f3 d7d5 g2g3 g8f6 f1g2 e7e6 e1g1 f8e7'];

/** Думает ms миллисекунд, с каждым разом на ход глубже. Возвращает лучший ход, его оценку и как далеко удалось заглянуть. */
export function solve(c: Chess, ms: number): { move: number; score: number; depth: number; nodes: number } {
  const t = performance.now(), s = new Search(c, t + ms), all = c.legal(); let move = all[0] ?? 0, score = 0, depth = 0;
  for (let d = 1; d < 40 && all.length; d++) {
    s.best = 0; const v = s.deep(d, -MATE, MATE, 0);
    if (s.best) move = s.best;                                                                 // не успел досмотреть: лучший из проверенных ходов не хуже прежнего, ведь прежний смотрим первым
    if (s.out) break;
    score = v; depth = d;
    if (Math.abs(v) > MATE - 200 || performance.now() - t > ms * .6) break;
  }
  return { move, score, depth, nodes: s.nodes };
}

/** Ход Ивана словом. level: 1 - зевает через раз, 2 - смотрит недалеко, 3 - думает ms миллисекунд. Пусто - ходить уже некуда. */
export function think(moves: string, level: Level, ms = 1100, rnd = Math.random): string {
  const known = OPENINGS.filter(o => o.startsWith(moves ? moves + ' ' : '')).map(o => o.slice(moves ? moves.length + 1 : 0).split(' ')[0]);
  if (known.length && level !== 1) return known[Math.floor(rnd() * known.length)];
  const c = replay(moves), list = c.legal();
  if (list.length < 2) return list.length ? word(list[0]) : '';
  if (level === 3) return word(solve(c, ms).move);
  const depth = level === 1 ? 1 : 3, shake = level === 1 ? 150 : 24, s = new Search(c, performance.now() + 4000);
  const rated = list.map(m => { c.make(m); const v = c.end && c.end !== 'mate' ? 0 : -s.deep(depth - 1, -MATE, MATE, 1); c.undo(); return { m, v, w: v + (Math.abs(v) > MATE - 200 ? 0 : (rnd() - .5) * 2 * shake) }; }), top = Math.max(...rated.map(q => q.v));
  if (level === 1 && rnd() < .5) { const some = rated.filter(q => q.v > Math.min(top, 1500) - 750); return word(some[Math.floor(rnd() * some.length)].m); }      // зазевался: может отдать ладью или не заметить своего мата
  return word(rated.reduce((a, b) => b.w > a.w ? b : a).m);
}
