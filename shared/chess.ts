// Шахматы: доска, ходы, конец игры и сама партия за столом. Правила одни у сервера, у страницы и у Ивана, который по ним думает (think.ts).
// Доска лежит в массиве 16x8: левая половина каждого ряда настоящая, правая пустая, и ход за край узнаётся одним битом (0x88).

import { across, type Base, type Side } from './table.ts';

/** Фигуры: 1 пешка, 2 конь, 3 слон, 4 ладья, 5 ферзь, 6 король. Чёрные на 8 больше. */
export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6, BLACK = 8;
const LETTERS = '.pnbrqk', START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const STEPS: number[][] = [[], [], [-33, -31, -18, -14, 14, 18, 31, 33], [-17, -15, 15, 17], [-16, -1, 1, 16], [-17, -16, -15, -1, 1, 15, 16, 17], [-17, -16, -15, -1, 1, 15, 16, 17]];
/** Чем кончилась игра на доске: мат, пат, трижды одна позиция, полсотни ходов без взятий и пешек, нечем ставить мат. */
export type End = '' | 'mate' | 'stale' | 'three' | 'fifty' | 'few';

/** Клетка доски по имени: a8 вверху слева, h1 внизу справа. */
export const spot = (name: string) => (8 - Number(name[1])) * 16 + name.charCodeAt(0) - 97;
export const nameOf = (i: number) => String.fromCharCode(97 + (i & 7)) + (8 - (i >> 4));
/** Ход в одном числе: откуда, куда, в кого превратилась пешка, и особый вид: 1 - взятие на проходе, 2 - рокировка, 3 - пешка через клетку. */
export const from = (m: number) => m & 127, to = (m: number) => m >> 7 & 127, turned = (m: number) => m >> 14 & 7, kind = (m: number) => m >> 17;
const pack = (a: number, b: number, promo = 0, special = 0) => a | b << 7 | promo << 14 | special << 17;
/** Ход словом: e2e4, а если пешка дошла до края, e7e8q. */
export const word = (m: number) => nameOf(from(m)) + nameOf(to(m)) + (turned(m) ? LETTERS[turned(m)] : '');

// Случайные числа, из которых складывается отпечаток позиции. Они всегда одни и те же.
let seed = 0x2f6b1d;
const dice = () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return t ^ t >>> 14; };
const ZA = Int32Array.from({ length: 16 * 128 }, dice), ZB = Int32Array.from({ length: 16 * 128 }, dice), SA = Int32Array.from({ length: 160 }, dice), SB = Int32Array.from({ length: 160 }, dice);
/** Какие рокировки пропадают, когда с этой клетки ушли или на неё пришли. */
const KEEP = new Uint8Array(128).fill(15); KEEP[0] = 7; KEEP[7] = 11; KEEP[4] = 3; KEEP[112] = 13; KEEP[119] = 14; KEEP[116] = 12;

export class Chess {
  board = new Uint8Array(128);
  /** Чей ход: 0 - белых, 8 - чёрных. */
  turn = 0;
  /** Кто ещё может рокироваться: 1 и 2 - белые в короткую и длинную сторону, 4 и 8 - чёрные. */
  castle = 0;
  /** Клетка, которую только что перепрыгнула пешка, или -1. */
  ep = -1;
  /** Сколько полуходов прошло без взятий и ходов пешками. */
  half = 0;
  kings = [0, 0]; a = 0; b = 0;
  private past: number[] = []; private keys: number[] = [];

  constructor(fen = START) {
    const [rows, turn, castle, ep, half] = fen.split(' ');
    rows.split('/').forEach((row, y) => { let x = 0; for (const c of row) if (c >= '1' && c <= '8') x += Number(c); else { this.put(y * 16 + x, LETTERS.indexOf(c.toLowerCase()) + (c > 'Z' ? BLACK : 0)); x++; } });
    this.turn = turn === 'b' ? BLACK : 0; this.half = Number(half) || 0;
    for (const [n, c] of [...'KQkq'].entries()) if (castle?.includes(c)) this.castle |= 1 << n;
    if (ep && ep !== '-') this.ep = spot(ep);
    this.keys.push(this.key);
  }
  private put(i: number, p: number) { this.board[i] = p; this.a ^= ZA[p << 7 | i]; this.b ^= ZB[p << 7 | i]; if ((p & 7) === KING) this.kings[p >> 3] = i; }
  private lift(i: number) { const p = this.board[i]; this.board[i] = 0; this.a ^= ZA[p << 7 | i]; this.b ^= ZB[p << 7 | i]; return p; }
  /** Отпечаток позиции: одинаковый у одинаковых. Взятие на проходе входит в него, только если его есть кому сделать. */
  get key() {
    let k = this.castle + (this.turn ? 16 : 0);
    if (this.ep >= 0) { const d = this.turn ? -16 : 16, p = PAWN + this.turn; if (this.board[this.ep + d - 1] === p && !(this.ep + d - 1 & 0x88) || this.board[this.ep + d + 1] === p && !(this.ep + d + 1 & 0x88)) k += 32 + (this.ep & 7) * 16; }
    return ((this.a ^ SA[k]) >>> 0) * 2097152 + ((this.b ^ SB[k]) >>> 11);
  }

  /** Бьют ли клетку фигуры цвета by. */
  attacked(i: number, by: number): boolean {
    const { board } = this, d = by ? -16 : 16;
    for (const s of [d - 1, d + 1]) if (!(i + s & 0x88) && board[i + s] === PAWN + by) return true;
    for (const s of STEPS[KNIGHT]) if (!(i + s & 0x88) && board[i + s] === KNIGHT + by) return true;
    for (const s of STEPS[KING]) {
      let j = i + s; if (j & 0x88) continue;
      if (board[j] === KING + by) return true;
      const slant = (s & 1) === 1 && s !== 1 && s !== -1;
      for (; !(j & 0x88); j += s) { const p = board[j]; if (!p) continue; if ((p & 8) === by) { const t = p & 7; if (t === QUEEN || t === (slant ? BISHOP : ROOK)) return true; } break; }
    }
    return false;
  }
  /** Сколько ходов сделано на этой доске. */
  get plies() { return this.keys.length - 1; }
  /** Королю того, чей ход, шах. */
  get check() { return this.attacked(this.kings[this.turn >> 3], this.turn ^ 8); }

  /** Ходы по правилам фигур. Не открывают ли они своего короля, проверяет make. loud - только взятия и превращения. */
  pseudo(loud = false): number[] {
    const { board, turn } = this, out: number[] = [];
    for (let i = 0; i < 120; i++) {
      if (i & 0x88) { i += 7; continue; }
      const p = board[i]; if (!p || (p & 8) !== turn) continue;
      const t = p & 7;
      if (t === PAWN) {
        const d = turn ? 16 : -16, edge = turn ? 7 : 0, one = i + d;
        const step = (j: number, special = 0) => { if (j >> 4 === edge) for (const q of [QUEEN, KNIGHT, ROOK, BISHOP]) out.push(pack(i, j, q)); else out.push(pack(i, j, 0, special)); };
        if (!board[one]) { if (!loud || one >> 4 === edge) step(one); if (!loud && i >> 4 === (turn ? 1 : 6) && !board[one + d]) step(one + d, 3); }
        for (const j of [one - 1, one + 1]) if (!(j & 0x88)) { if (board[j]) { if ((board[j] & 8) !== turn) step(j); } else if (j === this.ep) step(j, 1); }
        continue;
      }
      for (const s of STEPS[t]) for (let j = i + s; !(j & 0x88); j += s) { const q = board[j]; if (q ? (q & 8) !== turn : !loud) out.push(pack(i, j)); if (q || t === KNIGHT || t === KING) break; }
      if (t === KING && !loud && this.castle & (turn ? 12 : 3)) {
        const foe = turn ^ 8, short = this.castle & (turn ? 4 : 1), long = this.castle & (turn ? 8 : 2);
        if ((short || long) && !this.attacked(i, foe)) {
          if (short && !board[i + 1] && !board[i + 2] && !this.attacked(i + 1, foe)) out.push(pack(i, i + 2, 0, 2));
          if (long && !board[i - 1] && !board[i - 2] && !board[i - 3] && !this.attacked(i - 1, foe)) out.push(pack(i, i - 2, 0, 2));
        }
      }
    }
    return out;
  }
  /** Делает ход. Если под шахом остался свой король, возвращает всё назад и отвечает false. */
  make(m: number): boolean {
    const a = from(m), b = to(m), k = kind(m), me = this.turn, p = this.lift(a), at = k === 1 ? b + (me ? -16 : 16) : b, taken = this.board[at] ? this.lift(at) : 0;
    this.past.push(m, taken, this.castle, this.ep, this.half);
    this.put(b, turned(m) ? turned(m) + me : p);
    if (k === 2) this.put(b > a ? b - 1 : b + 1, this.lift(b > a ? b + 1 : b - 2));
    this.castle &= KEEP[a] & KEEP[b]; this.ep = k === 3 ? (a + b) / 2 : -1; this.half = taken || (p & 7) === PAWN ? 0 : this.half + 1;
    this.turn ^= 8; this.keys.push(this.key);
    if (this.attacked(this.kings[me >> 3], me ^ 8)) { this.undo(); return false; }
    return true;
  }
  undo() {
    const { past } = this; if (!past.length) return;
    this.keys.pop(); this.turn ^= 8; this.half = past.pop()!; this.ep = past.pop()!; this.castle = past.pop()!;
    const taken = past.pop()!, m = past.pop()!, a = from(m), b = to(m), k = kind(m), me = this.turn, p = this.lift(b);
    if (k === 2) this.put(b > a ? b + 1 : b - 2, this.lift(b > a ? b - 1 : b + 1));
    this.put(a, turned(m) ? PAWN + me : p);
    if (taken) this.put(k === 1 ? b + (me ? -16 : 16) : b, taken);
  }
  /** Пропускает ход. По правилам так нельзя, но Ивану это помогает думать: если ему хорошо и без хода, дальше можно не смотреть. */
  pass() { this.past.push(this.ep, this.half); this.ep = -1; this.half = 0; this.turn ^= 8; this.keys.push(this.key); }
  unpass() { this.keys.pop(); this.turn ^= 8; this.half = this.past.pop()!; this.ep = this.past.pop()!; }
  /** Все разрешённые ходы. */
  legal(): number[] { return this.pseudo().filter(m => { if (!this.make(m)) return false; this.undo(); return true; }); }
  /** Ход словом. Возвращает его число или 0, если так ходить нельзя. */
  play(text: string): number {
    const m = this.legal().find(q => word(q) === text); if (!m) return 0;
    this.make(m);
    if (this.ep >= 0 && !this.legal().some(q => kind(q) === 1)) { this.ep = -1; this.keys[this.keys.length - 1] = this.key; }      // взять на проходе некому или мешает связка: тогда это обычная позиция, и повторение считается с неё
    return m;
  }
  /** Сколько раз эта позиция уже была на доске, считая нынешнюю. */
  seen(): number { const k = this.keys.at(-1)!; let n = 0; for (let i = this.keys.length - 1, end = Math.max(0, i - this.half); i >= end; i -= 2) if (this.keys[i] === k) n++; return n; }
  /** Ни у кого не хватает сил на мат: остались короли и не больше одного коня или слона. Или слоны, которые ходят по клеткам одного цвета. */
  private get few(): boolean {
    let light = 0; const tone = new Set<number>(); let knights = 0;
    for (let i = 0; i < 120; i++) { if (i & 0x88) { i += 7; continue; } const t = this.board[i] & 7; if (!t || t === KING) continue; if (t !== KNIGHT && t !== BISHOP) return false; light++; if (t === KNIGHT) knights++; else tone.add((i >> 4) + i & 1); }
    return light < 2 || !knights && tone.size === 1;
  }
  get end(): End { return !this.legal().length ? this.check ? 'mate' : 'stale' : this.few ? 'few' : this.half >= 100 ? 'fifty' : this.seen() >= 3 ? 'three' : ''; }
}

/** Доска после этих ходов. Ходы пишутся словами через пробел. */
export function replay(moves: string): Chess { const c = new Chess(); for (const w of moves.split(' ')) if (w) c.play(w); return c; }
/** Ход слонов, коней и прочих в цене пешек: по этому видно, у кого сил больше. */
export const WORTH = [0, 1, 3, 3, 5, 9, 0];

const NAMES = ['', '', 'К', 'С', 'Л', 'Ф', 'Кр'];
/** Запись хода, как в шахматных книгах: Кf3, exd5, 0-0, Фh5+. Делает ход на доске c. */
export function write(c: Chess, text: string): string {
  const list = c.legal(), m = list.find(q => word(q) === text);
  if (!m) return text;
  const a = from(m), b = to(m), t = c.board[a] & 7, taken = c.board[b] || kind(m) === 1, twins = list.filter(q => q !== m && to(q) === b && from(q) !== a && (c.board[from(q)] & 7) === t && t !== PAWN).map(from);
  const which = !twins.length ? '' : twins.every(q => (q & 7) !== (a & 7)) ? nameOf(a)[0] : twins.every(q => q >> 4 !== a >> 4) ? nameOf(a)[1] : nameOf(a);
  const say = kind(m) === 2 ? b > a ? '0-0' : '0-0-0' : `${NAMES[t]}${t === PAWN && taken ? nameOf(a)[0] : which}${taken ? 'x' : ''}${nameOf(b)}${turned(m) ? NAMES[turned(m)] : ''}`;
  c.make(m);
  return say + (c.check ? c.legal().length ? '+' : '#' : '');
}

/** Как играет Иван и сколько монет дают за победу над ним. */
export const LEVELS = [{ name: 'Легко', gold: 15 }, { name: 'Средне', gold: 45 }, { name: 'Трудно', gold: 100 }];
/** Монеты за победу над другом. */
export const FRIEND = 60;
/** За победу в партии короче этого числа ходов монет не дают, если дело не кончилось матом: иначе можно просто сдаваться друг другу. */
const SHORT = 20;
/** 0 - Ивана за столом нет, 1 - играет легко, 3 - старается. */
export type Level = 0 | 1 | 2 | 3;
export const isLevel = (v: unknown): v is Level => v === 1 || v === 2 || v === 3;
/** Чем кончилась партия: ещё можно сдаться, согласиться на ничью или уйти из-за стола. */
export type Finish = End | 'resign' | 'agreed' | 'left';
/** О чём просят соперника: согласиться на ничью или вернуть ход. */
export type Plea = { side: Side; what: 'draw' | 'back' };
/** moves - ходы словами через пробел, white - кто играет белыми, winner - кто победил, пусто - ничья, ivan - как играет Иван, если второе место занял он. */
export interface ChessTable extends Base { game: 'chess'; moves: string; white: Side; phase: 'new' | 'play' | 'over'; end: Finish; winner: Side | ''; ivan: Level; ask?: Plea }
/** Итог партии: 1 - победа, 0 - ничья, -1 - поражение. gold - сколько монет за неё полагается. */
export interface ChessResult { game: 'chess'; score: number; gold: number }
/** Чей ход. */
export const mover = (t: { moves: string | string[]; white: Side }): Side => (typeof t.moves === 'string' ? t.moves ? t.moves.split(' ').length : 0 : t.moves.length) % 2 ? across(t.white) : t.white;

/** Чем партия кончилась для side. */
export function outcome(t: { moves: string | string[]; end: Finish; winner: Side | ''; ivan: Level }, side: Side): ChessResult {
  const n = (typeof t.moves === 'string' ? t.moves.split(' ') : t.moves).length, score = !t.winner ? 0 : t.winner === side ? 1 : -1, fair = t.end === 'mate' || n >= SHORT;
  return { game: 'chess', score, gold: score > 0 && fair ? t.ivan ? LEVELS[t.ivan - 1].gold : FRIEND : 0 };
}

/** Партия целиком: доска, запись ходов, кто что съел (0 - белые, 1 - чёрные) и последний ход. */
export interface Story { c: Chess; notes: string[]; loot: [number[], number[]]; last: number }
export function story(moves: string): Story {
  const c = new Chess(), s: Story = { c, notes: [], loot: [[], []], last: 0 };
  for (const w of moves.split(' ')) {
    const m = w && c.legal().find(q => word(q) === w); if (!m) continue;
    const me = c.turn >> 3, prey = kind(m) === 1 ? PAWN : c.board[to(m)] & 7;
    if (prey) s.loot[me].push(prey);
    s.notes.push(write(c, w)); s.last = m;
  }
  for (const l of s.loot) l.sort((a, b) => WORTH[b] - WORTH[a] || b - a);
  return s;
}

/** Партия на сервере. */
export class Match {
  moves: string[] = []; white: Side; phase: ChessTable['phase'] = 'new'; t0 = 0; t1 = 0; end: Finish = ''; winner: Side | '' = ''; ivan: Level = 0; ask?: Plea;
  /** Кому и в чём соперник уже отказал: до следующего хода об этом больше не спрашивают. */
  refused: string[] = [];
  private c?: Chess;
  constructor(white: Side, ivan: Level = 0) { this.white = white; this.ivan = ivan; }
  toJSON() { const { c, ...rest } = this; void c; return rest; }
  private get pos() { return this.c ??= replay(this.moves.join(' ')); }
  play(side: Side, text: string, now: number): boolean {
    if (this.phase === 'over' || mover(this) !== side || !this.pos.play(text)) return false;
    if (this.phase === 'new') { this.phase = 'play'; this.t0 = now; }
    this.moves.push(text); this.refused = [];
    if (this.ask && (this.ask.what === 'back' || this.ask.side !== side)) this.ask = undefined;      // вместо ответа сделан ход. Своё предложение ничьей ход не снимает
    const { end } = this.pos;
    if (end) this.stop(end, end === 'mate' ? side : '', now);
    return true;
  }
  stop(end: Finish, winner: Side | '', now: number) { this.phase = 'over'; this.end = end; this.winner = winner; this.t1 = now; this.t0 ||= now; this.ask = undefined; }
  /** Можно ли этому игроку вернуть свой последний ход. Ответ соперника, если он уже есть, возвращается вместе с ним. */
  spare(side: Side): number { const n = mover(this) === side ? 2 : 1; return this.phase === 'play' && this.moves.length >= n ? n : 0; }
  back(side: Side): boolean {
    const n = this.spare(side); if (!n) return false;
    this.moves.splice(-n); this.c = undefined; this.ask = undefined; this.refused = [];
    if (!this.moves.length) { this.phase = 'new'; this.t0 = 0; }
    return true;
  }
}
