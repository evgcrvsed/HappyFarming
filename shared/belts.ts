// Ленты завода. На каждой клетке два ряда груза, в ряду два места. Раз в шаг груз переходит на следующее место, если оно свободно, а на экране плавно туда едет.
// Клетки обходим от конца лент к началу, поэтому полная лента двигается вся разом. Числа вместо предметов и плоские массивы: десятки тысяч клеток считаются и на телефоне.
// Каждая клетка знает, что примут на том конце (Want). Поэтому развилки и станки кладут на ленту только то, что дальше кому-то нужно, и лишнего на лентах не бывает.

/** Стороны: 0 вправо, 1 вниз, 2 влево, 3 вверх. */
export const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
/** Шаг расчёта, секунд. Быстрая лента двигается каждый шаг, обычная через один. */
export const TICK = 1 / 8;
/** Насколько ряд груза отстоит от середины ленты, в клетках. */
export const LANE = .24;
const rev = (d: number) => (d + 2) & 3;
/** Поворот перекрёстка хранит сразу два направления: 0 вправо и вниз, 1 влево и вниз, 2 влево и вверх, 3 вправо и вверх. Поэтому вместе с чертежом он поворачивается как все. */
export const crossed = (rot: number, axis: number) => axis ? rot < 2 ? 1 : 3 : rot === 0 || rot === 3 ? 0 : 2, crossing = (h: number, v: number) => v === 1 ? h ? 1 : 0 : h ? 2 : 3;

/** Зачем груз берут: 1 - станку в дело, 2 - в ящик или на продажу, 4 - обратно на склад, 8 - лента пока никуда не ведёт, груз на ней просто ждёт. */
export const NEED = 1, OPEN = 2, BACK = 4, LOOSE = 8;
/** Кто что берёт: по байту на каждый товар. Одинаковые списки хранятся один раз, поэтому и складываются быстро. */
export class Want {
  private static all = new Map<string, Want>(); private static sums = new Map<number, Want>();
  readonly id: number; readonly of: Uint8Array;
  private constructor(of: Uint8Array) { this.id = Want.all.size; this.of = of; }
  /** why - зачем этот товар берут, 0 - не берут. */
  static make(why: (k: number) => number): Want { const of = Uint8Array.from({ length: 512 }, (_, k) => k ? why(k) : 0), key = String.fromCharCode(...of); let w = Want.all.get(key); if (!w) Want.all.set(key, w = new Want(of)); return w; }
  static sum(a: Want, b: Want): Want { if (a === b || !b.id) return a; if (!a.id) return b; const key = Math.min(a.id, b.id) * 1e6 + Math.max(a.id, b.id); let w = Want.sums.get(key); if (!w) Want.sums.set(key, w = Want.make(k => a.of[k] | b.of[k])); return w; }
  static readonly NONE = Want.make(() => 0); static readonly LOOSE = Want.make(() => LOOSE);
}

/** Кусок сети: клетка ленты, развилка, клетка моста (dive - въезд, dark - над полом, rise - съезд) или один из двух ходов перекрёстка. */
export interface Tile { x: number; y: number; rot: number; slow: boolean; kind: 'belt' | 'dive' | 'dark' | 'rise' | 'router' | 'cross'; /** Чья это клетка и которая по счёту. */ of: unknown; part: number }
/** Кто стоит рядом с лентой: станок, ящик, люк, продажа. want - что он берёт, gives - кладёт ли на ленту сам, picky - выбирает с последней клетки то, что ему нужно, а не только крайнее. */
export interface Gate { /** late - груз ехал по общей ленте: какие товары по ней ещё возят. Место для него было обещано на старте. */ pass(item: number, late?: ReadonlySet<number>): boolean; want: Want; gives?: boolean; picky?: boolean; /** Сколько ещё возьмёт. far - вместе с тем, что пока в дороге. */ room?(k: number, far?: boolean): number }
/** Настройка развилки: 0 - сама решает, 1 - сначала прямо, 2 - товар only прямо, а остальное в стороны, 3 - наоборот. */
export interface Fork { mode: number; only: number }
interface Way { dir: number; to: [number, number]; gate: number; next: number; want: Want }

/** Слот: клетка * 4 + ряд * 2 + место. Ряд 0 левый по ходу, 1 правый. Место 0 у въезда, 1 у выезда. */
export const slot = (tile: number, lane: number, k: number) => tile * 4 + lane * 2 + k;
const FREE = 0, GATE = 1, FORK = 2, DEAD = 3;

export class Net {
  tiles: Tile[]; readonly n: number;
  /** Что лежит в слоте, 0 - пусто. from - откуда груз туда приехал (меньше -1 - из станка, который стоит с этой стороны), at - на каком шаге. */
  item: Uint16Array; from: Int32Array; at: Int32Array;
  /** Где слот на полу, в клетках. */
  px: Float32Array; py: Float32Array;
  /** Как груз заезжает на клетку: -1 прямо, иначе сторона, куда он ехал до поворота. */
  bend: Int8Array;
  /** Слот, которым на этой клетке не пользуются: внутренний ряд поворота короче, а на развилке мест всего два. */
  skip: Uint8Array;
  /** Обычная лента: двигается через шаг. */
  heavy: Uint8Array;
  /** Что примут на том конце. */
  want: Want[];
  /** Связный кусок сети: клетки, которые отдают друг другу. На куске, где едут разные товары (mixed), источник кладёт не больше, чем поместится у тех, кто берёт: иначе лишнее загородило бы дорогу нужному. */
  lot: Int32Array; mixed = new Map<number, Gate[]>(); private kinds = new Map<number, Set<number>>(); private lying = new Map<number, number>(); private doorsOf = new Map<number, Set<Gate>>(); private seats = new Map<number, [tick: number, n: number]>();
  private to: Int32Array; private what: Uint8Array; private seen: Int32Array; private first: Int32Array; private ring: Uint8Array;
  private all: Int32Array; private quick: Int32Array;
  private gates: Gate[] = []; private forks: { tile: number; set: Fork; ways: Way[]; /** Чья очередь: своя у каждого ряда и у каждого товара, иначе два товара через один сбивали бы её друг другу. */ turn: Uint8Array }[] = [];
  private where = new Map<number, number>();
  /** Стопка для колец: место, груз в руке, какой выход пробуем, а для развилки ещё с какого выхода начали и откуда груз приехал: пока он в руке, на его место может въехать другой. */
  private S: Int32Array | null = null; private I!: Uint16Array; private B!: Uint8Array; private F!: Uint8Array; private C!: Int8Array;

  /** gate - кто берёт груз в этой клетке. fork - настройка развилки. */
  constructor(tiles: Tile[], gate: (x: number, y: number) => Gate | null, fork: (t: Tile) => Fork) {
    this.tiles = tiles; const n = this.n = tiles.length, m = n * 4;
    this.item = new Uint16Array(m); this.from = new Int32Array(m).fill(-1); this.at = new Int32Array(m).fill(-9); this.px = new Float32Array(m); this.py = new Float32Array(m); this.bend = new Int8Array(n).fill(-1); this.skip = new Uint8Array(m); this.heavy = new Uint8Array(m); this.want = new Array(n).fill(Want.NONE);
    this.to = new Int32Array(m).fill(-1); this.what = new Uint8Array(m).fill(DEAD); this.seen = new Int32Array(m).fill(-9); this.first = new Int32Array(m).fill(-1); this.ring = new Uint8Array(m);
    const { where, to, what, first } = this, cell = (x: number, y: number) => y * 4096 + x;
    tiles.forEach((t, i) => { if (t.kind !== 'dark' && !(t.kind === 'cross' && t.part)) where.set(cell(t.x, t.y), i); });
    // перекрёсток сам видит, откуда к нему едут: туда груз и идёт, насквозь. А если не видно, едет, как поставили
    const doors = new Map<number, Gate | null>(), door = (x: number, y: number) => { const k = cell(x, y); let g = doors.get(k); if (g === undefined) doors.set(k, g = gate(x, y)); return g; };
    const past = (t: Tile, d: number): [number, number, Tile | undefined] => { let { x, y } = t, q: Tile | undefined; do { x += DX[d]; y += DY[d]; q = tiles[where.get(cell(x, y)) ?? -1]; } while (q?.kind === 'cross'); return [x, y, q]; };
    const flow = (t: Tile, d: number) => { const [u, v, a] = past(t, rev(d)), [x, y, b] = past(t, d); const ga = a ? null : door(u, v), gb = b ? null : door(x, y); return (!a ? ga?.gives && !ga.want.id ? 1.5 : 0 : a.kind === 'router' ? 0 : a.kind !== 'dive' && a.rot === d ? 4 : 0) + (b ? b.kind === 'router' ? 0 : b.rot === rev(d) ? -4 : b.kind === 'rise' ? 0 : b.rot === d ? 2 : b.kind === 'belt' ? 1 : 0 : gb?.want.id && !gb.gives ? 1 : 0); };
    for (const t of tiles) if (t.kind === 'cross' && flow(t, rev(t.rot)) > flow(t, t.rot)) t.rot = rev(t.rot);
    const ahead = (t: Tile, i: number) => t.kind === 'router' ? -1 : t.kind === 'dive' || t.kind === 'dark' ? i + 1 : this.tile(t.x + DX[t.rot], t.y + DY[t.rot], t.rot);
    // кто въезжает на клетку: по этому видно, поворот она или прямая
    const back = new Int32Array(n).fill(-1), side = new Int8Array(n).fill(-1), two = new Uint8Array(n), into = (j: number, i: number, d: number) => { const q = tiles[j]; if (q.kind !== 'belt') return; if (q.rot === d) back[j] = i; else if ((q.rot ^ d) & 1) { if (side[j] >= 0) two[j] = 1; side[j] = d; } };
    tiles.forEach((t, i) => { const j = ahead(t, i); if (j >= 0) into(j, i, t.rot); });
    const ways: [number, number][][] = tiles.map((t, i) => t.kind !== 'router' ? [] : [0, 1, 2, 3].map((d): [number, number] => { const j = this.tile(t.x + DX[d], t.y + DY[d], d), q = tiles[j]; return [d, q && (q.kind === 'router' || q.kind !== 'rise' && q.rot === d || q.kind === 'belt' && ((q.rot ^ d) & 1) === 1 && back[j] < 0 && side[j] < 0) ? j : q ? -2 : -1]; }));
    tiles.forEach((t, i) => { for (const [d, j] of ways[i]) if (j >= 0) into(j, i, d); });
    tiles.forEach((t, i) => { if (t.kind === 'belt' && back[i] < 0 && side[i] >= 0 && !two[i]) this.bend[i] = side[i]; });
    // места на полу
    tiles.forEach((t, i) => {
      const d = t.rot, r = (d + 1) & 3, cx = t.x + .5, cy = t.y + .5, a = this.bend[i];
      for (let lane = 0; lane < 2; lane++) for (let k = 0; k < 2; k++) {
        const s = slot(i, lane, k), off = lane ? LANE : -LANE; this.heavy[s] = t.slow ? 1 : 0;
        if (t.kind === 'router') { this.px[s] = cx + off * .6; this.py[s] = cy + off * .6; if (!k) this.skip[s] = 1; continue; }
        if (a < 0) { const u = k ? .25 : -.25; this.px[s] = cx + DX[d] * u + DX[r] * off; this.py[s] = cy + DY[d] * u + DY[r] * off; continue; }
        const inner = (((a + 1) & 3) === d) === !!lane, R = inner ? .5 - LANE : .5 + LANE, f = inner ? Math.PI / 4 : (k ? 3 : 1) * Math.PI / 8, ox = cx - DX[a] / 2 + DX[d] / 2, oy = cy - DY[a] / 2 + DY[d] / 2;
        this.px[s] = ox - DX[d] * R * Math.cos(f) + DX[a] * R * Math.sin(f); this.py[s] = oy - DY[d] * R * Math.cos(f) + DY[a] * R * Math.sin(f);
        if (inner && !k) this.skip[s] = 1;
      }
    });
    // куда груз уходит с каждого места. Кто подъезжает сбоку, тот пропускает едущего прямо: first - чьё место раньше
    const next: number[][] = [], end: Want[] = new Array(n).fill(Want.NONE), seats = new Map<Gate, number>(), seat = (g: Gate) => { let i = seats.get(g); if (i === undefined) seats.set(g, i = this.gates.push(g) - 1); return i; };
    tiles.forEach((t, i) => {
      if (t.kind === 'router') {
        const list: Way[] = []; for (const [d, j] of ways[i]) {
          if (j >= 0) { const q: [number, number] = [this.enter(j, i, 0, d), this.enter(j, i, 1, d)]; list.push({ dir: d, to: q, gate: -1, next: j, want: Want.NONE }); continue; }
          const g = j === -1 ? door(t.x + DX[d], t.y + DY[d]) : null; if (g) list.push({ dir: d, to: [-1, -1], gate: seat(g), next: -1, want: g.want });
        }
        this.forks.push({ tile: i, set: fork(t), ways: list, turn: new Uint8Array(32) }); next[i] = list.filter(q => q.next >= 0).map(q => q.next);
        for (let lane = 0; lane < 2; lane++) { const s = slot(i, lane, 1); to[s] = this.forks.length - 1; what[s] = FORK; }
        return;
      }
      for (let lane = 0; lane < 2; lane++) { const s = slot(i, lane, 0); to[s] = s + 1; what[s] = FREE; }
      const j = ahead(t, i); next[i] = [];
      if (j >= 0) {
        let some = false; for (let lane = 0; lane < 2; lane++) {
          const q = this.enter(j, i, lane, t.rot), s = slot(i, lane, 1); if (q < 0) continue; some = true; to[s] = q; what[s] = FREE;
          if (tiles[j].kind === 'belt' && tiles[j].rot !== t.rot && this.bend[j] < 0) first[s] = q & 1 ? q - 1 : back[j] >= 0 ? slot(back[j], q >> 1 & 1, 1) : -1;
        }
        if (some) next[i] = [j]; else end[i] = Want.LOOSE; return;
      }
      const g = door(t.x + DX[t.rot], t.y + DY[t.rot]); if (!g) { end[i] = Want.LOOSE; return; }
      end[i] = g.want; for (let lane = 0; lane < 2; lane++) { const s = slot(i, lane, 1); to[s] = seat(g); what[s] = GATE; }
    });
    this.lot = new Int32Array(n).map((_, i) => i); const root = (i: number) => { while (this.lot[i] !== i) i = this.lot[i] = this.lot[this.lot[i]]; return i; }; next.forEach((l, i) => { for (const j of l) this.lot[root(i)] = root(j); }); for (let i = 0; i < n; i++) this.lot[i] = root(i);
    const face = (i: number, g: Gate) => { const c = this.lot[i]; let l = this.doorsOf.get(c); if (!l) this.doorsOf.set(c, l = new Set()); l.add(g); }; for (const f of this.forks) for (const o of f.ways) if (o.gate >= 0) face(f.tile, this.gates[o.gate]); for (let i = 0; i < n; i++) for (const s of [i * 4 + 1, i * 4 + 3]) if (what[s] === GATE) face(i, this.gates[to[s]]);
    this.sort(next, end);
    const list: number[] = [], fast: number[] = [];
    for (const i of this.order) { const t = tiles[i]; for (const k of t.kind === 'router' ? [1] : [1, 0]) for (let lane = 0; lane < 2; lane++) { const s = slot(i, lane, k); list.push(s); if (!t.slow) fast.push(s); } }
    this.all = Int32Array.from(list); this.quick = Int32Array.from(fast);
  }
  private order: number[] = [];
  /** Порядок обхода: клетка идёт после всех, кому она отдаёт. Кольца помечает: у них начала и конца нет, их двигает go(). Поиск связных частей по Тарьяну, без рекурсии. Заодно от концов к началу расходится, что где нужно. */
  private sort(next: number[][], end: Want[]) {
    const { n, want } = this, num = new Int32Array(n).fill(-1), low = new Int32Array(n), on = new Uint8Array(n), wait: number[] = [], path: number[] = [], step = new Int32Array(n), fork = new Map(this.forks.map(f => [f.tile, f])); let c = 0;
    const need = (q: number) => { const f = fork.get(q); let v = end[q]; if (!f) { for (const j of next[q]) v = Want.sum(v, want[j]); return v; } for (const o of f.ways) v = Want.sum(v, o.next >= 0 ? want[o.next] : o.want); return f.ways.length ? v : Want.LOOSE; };
    for (let r = 0; r < n; r++) {
      if (num[r] >= 0) continue; path.push(r); num[r] = low[r] = c++; wait.push(r); on[r] = 1;
      while (path.length) {
        const v = path[path.length - 1], l = next[v];
        if (step[v] < l.length) { const q = l[step[v]++]; if (num[q] < 0) { num[q] = low[q] = c++; wait.push(q); on[q] = 1; path.push(q); } else if (on[q]) low[v] = Math.min(low[v], num[q]); continue; }
        path.pop(); if (path.length) { const p = path[path.length - 1]; low[p] = Math.min(low[p], low[v]); }
        if (low[v] !== num[v]) continue;
        const part: number[] = []; for (;;) { const q = wait.pop()!; on[q] = 0; part.push(q); if (q === v) break; }
        for (const q of part.reverse()) { this.order.push(q); if (part.length > 1) for (let s = q * 4; s < q * 4 + 4; s++) this.ring[s] = 1; }
        let sum = Want.NONE; for (const q of part) sum = Want.sum(sum, need(q)); if (part.length > 1 && !sum.id) sum = Want.LOOSE; for (const q of part) want[q] = sum;          // в кольце всё, что нужно хоть где-то, может приехать отовсюду
      }
    }
    for (const f of this.forks) for (const o of f.ways) if (o.next >= 0) o.want = want[o.next];
    // развилки вплотную: назад груз не едет, поэтому соседу отдают только то, чему от него есть куда ехать дальше
    const pairs = this.forks.filter(f => f.ways.some(o => fork.has(o.next))); if (pairs.length) { const past = new Map<number, Want>(), at = (o: Way) => fork.has(o.next) ? past.get(o.next * 4 + o.dir) ?? Want.NONE : o.want; for (let more = true; more;) { more = false; for (const f of pairs) for (let d = 0; d < 4; d++) { let v = Want.NONE; for (const o of f.ways) if (o.dir !== rev(d)) v = Want.sum(v, at(o)); const k = f.tile * 4 + d; if (v !== (past.get(k) ?? Want.NONE)) { past.set(k, v); more = true; } } } for (const f of this.forks) for (const o of f.ways) if (fork.has(o.next)) o.want = pairs.some(p => p.tile === o.next) ? at(o) : o.want; }
  }
  /** Куда попадёт груз ряда lane с клетки i, когда въедет в сторону dir на клетку j. -1 - не въехать. */
  private enter(j: number, i: number, lane: number, dir: number): number {
    const q = this.tiles[j], d = q.rot; if (q.kind === 'router') return slot(j, lane, 1);
    if (q.kind === 'dark' || q.kind === 'rise') return i === j - 1 ? slot(j, lane, 0) : -1;           // на середину моста и на его съезд с пола не попасть
    if (dir === d) return slot(j, lane, 0);
    if (dir === rev(d) || q.kind !== 'belt') return -1;                                 // навстречу нельзя, на мост и на перекрёсток только прямо
    if (this.bend[j] === dir) { const s = slot(j, lane, 0); return this.skip[s] ? s + 1 : s; }
    const right = dir === ((d + 3) & 3);                                                // подъехал справа по ходу: груз ложится на ближний, правый ряд
    return slot(j, right ? 1 : 0, right ? lane : 1 - lane);
  }
  /** Клетка сети. У перекрёстка их две: d - в какую сторону в него едут. */
  tile(x: number, y: number, d = 0) { const i = this.where.get(y * 4096 + x) ?? -1; return i >= 0 && this.tiles[i].kind === 'cross' ? i + (d & 1) : i; }
  /** Что примут дальше, если груз въедет на клетку в сторону d: развилка назад не возвращает. */
  hope(tile: number, d: number): Want { const f = this.tiles[tile].kind === 'router' ? this.forks[this.to[slot(tile, 0, 1)]] : null; return f ? f.ways.reduce((v, o) => o.dir === rev(d) ? v : Want.sum(v, o.want), Want.NONE) : this.want[tile]; }
  /** На какие ряды может положить груз тот, кто стоит рядом с клеткой x, y. d - в какую сторону он кладёт. Навстречу ленте не кладут, а сбоку груз ложится на ближний ряд. */
  door(x: number, y: number, d: number): { tile: number; lanes: number[] } | null {
    const i = this.tile(x, y, d), t = this.tiles[i]; if (!t || t.kind === 'rise') return null;
    return t.kind === 'router' || t.rot === d ? { tile: i, lanes: [0, 1] } : t.kind === 'belt' && (t.rot ^ d) & 1 ? { tile: i, lanes: [d === ((t.rot + 3) & 3) ? 1 : 0] } : null;
  }

  /** На какие куски сети кладут разные товары. deals - кто что кладёт: клетка и товар. */
  blend(deals: [number, number][]) { const by = new Map<number, Set<number>>(); const see = (t: number, k: number) => { const c = this.lot[t]; let l = by.get(c); if (!l) by.set(c, l = new Set()); l.add(k); }; for (const [t, k] of deals) see(t, k); for (let s = 0; s < this.item.length; s++) if (this.item[s]) see(s >> 2, this.item[s]); this.mixed.clear(); this.kinds.clear(); this.lying.clear(); this.seats.clear(); for (const [c, l] of by) if (l.size > 1) { this.mixed.set(c, [...this.doorsOf.get(c) ?? []]); this.kinds.set(c, l); } if (this.mixed.size) for (let s = 0; s < this.item.length; s++) { const k = this.item[s]; if (k && this.want[s >> 2].of[k] !== LOOSE) this.lay(s, k, 1); } }          // что ушло на ленту в никуда, то уже не в дороге
  private lay(s: number, k: number, d: number) { const c = this.lot[s >> 2]; if (this.mixed.has(c)) { const q = c * 512 + k; this.lying.set(q, (this.lying.get(q) ?? 0) + d); } }
  /** Едет ли уже столько, сколько примут на том конце. */
  enough(tile: number, k: number, tick: number): boolean { const c = this.lot[tile], l = this.mixed.get(c); if (!l) return false; const q = c * 512 + k, now = this.lying.get(q) ?? 0; let v = this.seats.get(q); if (!v || v[0] !== tick) { let n = 0; for (const g of l) if (g.want.of[k]) n += g.room!(k, true); else if (g.want.of[k] === LOOSE) n = Infinity; this.seats.set(q, v = [tick, n]); } return now >= v[1]; }

  /** Уступает ли груз из слота s тому, кто едет прямо. */
  private yields(s: number, tick: number, slow: boolean) { const y = this.first[s]; if (y < 0 || !this.item[y] || this.at[y] === tick || !slow && this.heavy[y]) return false; if (this.what[y] !== FORK) return true; const to = this.to[s] >> 2, k = this.item[y]; return this.forks[this.to[y]].ways.some(o => o.next === to && o.want.of[k] > 0); }          // в развилке может стоять груз, который сюда и не собирался
  /** Один шаг. slow - двигаются и обычные ленты, а не только быстрые. */
  step(tick: number, slow: boolean) {
    const { item, from, at, to, what, heavy, gates, ring } = this, list = slow ? this.all : this.quick;
    for (let i = 0; i < list.length; i++) {
      const s = list[i], w = what[s], k = item[s];
      if (!k || at[s] === tick) continue;
      if (w === FORK || ring[s]) { this.go(s, tick, slow); continue; }
      if (w === FREE) { const j = to[s]; if (!item[j] && (slow || !heavy[j]) && (this.first[s] < 0 || !this.yields(s, tick, slow))) { item[j] = k; from[j] = s; at[j] = tick; item[s] = 0; } }
      else if (w === GATE) { const g = gates[to[s]]; if (g.pass(k, this.kinds.get(this.lot[s >> 2]))) { item[s] = 0; this.lay(s, k, -1); } else if (g.picky) this.reach(s, k, g, tick); }
    }
  }
  /** Крайний груз станку не нужен, а тот, что за ним, нужен: берёт его. Иначе лента с двумя товарами вставала бы. */
  private reach(s: number, k: number, g: Gate, tick: number) { const q = this.item[s - 1]; if (q && q !== k && this.at[s - 1] !== tick && g.pass(q, this.kinds.get(this.lot[s >> 2]))) { this.item[s - 1] = 0; this.lay(s, q, -1); } }
  /** В какую сторону ехал груз, когда попал на развилку. -1 - неизвестно. */
  private came(s: number, t: Tile) { const a = this.from[s], p = a >= 0 ? this.tiles[a >> 2] : null; return p ? p.x < t.x ? 0 : p.y < t.y ? 1 : p.x > t.x ? 2 : 3 : a < -1 ? -2 - a : -1; }
  /** i-й по счёту выход, который стоит попробовать: сначала туда, где груз нужен станкам, потом туда, где его просто возьмут, и только потом на ленту, которая никуда не ведёт. Назад, откуда приехал, не едет. */
  private way(f: Net['forks'][number], came: number, turn: number, k: number, i: number): number {
    const { ways, set } = f, n = ways.length;
    for (let rank = 0; rank < 5; rank++) for (let q = 0; q < n; q++) {
      const o = (turn + q) % n, v = ways[o], why = v.want.of[k], on = v.dir === came; if (!why || came >= 0 && v.dir === rev(came) || why === LOOSE && v.next >= 0 && this.tiles[v.next].kind === 'router') continue; const mine = why & NEED ? why & (OPEN | BACK) ? 1 : 0 : why & (OPEN | BACK) ? 2 : 3;
      if ((set.mode === 1 ? on ? 0 : mine + 1 : set.mode > 1 && came >= 0 ? ((k === set.only) === (set.mode === 2)) === on ? mine : -1 : mine) === rank && !i--) return o;
    }
    return -1;
  }
  /** Груз из слота пробует уехать, а если впереди занято, сначала просит уехать того, кто там. Пока он в руке, его место пустует, поэтому и полное кольцо проворачивается целиком. */
  private go(root: number, tick: number, slow: boolean) {
    const { item, from, at, to, what, heavy, gates, forks, seen } = this, S = this.S ??= new Int32Array(item.length + 1), I = this.I ??= new Uint16Array(item.length + 1), B = this.B ??= new Uint8Array(item.length + 1), F = this.F ??= new Uint8Array(item.length + 1), C = this.C ??= new Int8Array(item.length + 1); let top = -1;
    const enter = (s: number) => { if (!item[s] || seen[s] === tick || at[s] === tick || !slow && heavy[s] || this.first[s] >= 0 && this.yields(s, tick, slow)) return; seen[s] = tick; top++; S[top] = s; I[top] = item[s]; B[top] = 0; if (what[s] === FORK) { const f = forks[to[s]]; F[top] = f.turn[(s >> 1 & 1) * 16 + (I[top] & 15)]; C[top] = this.came(s, this.tiles[f.tile]); } item[s] = 0; };
    enter(root);
    while (top >= 0) {
      const s = S[top], k = I[top], b = B[top], i = b >> 1, f = what[s] === FORK ? forks[to[s]] : null, lane = s >> 1 & 1, o = f ? this.way(f, C[top], F[top], k, i) : i ? -1 : 0;
      if (o < 0) { item[s] = k; top--; continue; }                                        // уехать некуда: остаётся
      const n = f ? f.ways[o].gate >= 0 ? -2 - f.ways[o].gate : f.ways[o].to[lane] : what[s] === FREE ? to[s] : what[s] === GATE ? -2 - to[s] : -1, done = () => { if (f) f.turn[lane * 16 + (k & 15)] = (o + 1) % f.ways.length; top--; };
      if (n <= -2) { if (gates[-2 - n].pass(k, this.kinds.get(this.lot[s >> 2]))) { this.lay(s, k, -1); done(); } else { B[top] = i + 1 << 1; if (!f && gates[-2 - n].picky) this.reach(s, k, gates[-2 - n], tick); } continue; }
      if (n < 0 || !slow && heavy[n]) { if (f && n >= 0 && !item[n]) { item[s] = k; top--; } else B[top] = i + 1 << 1; continue; }          // место есть, но обычная лента берёт груз через шаг: ждём, а не отдаём всё соседу
      if (!(b & 1)) { B[top] = b | 1; if (item[n] && this.ring[n]) { enter(n); continue; } }
      if (!item[n]) { item[n] = k; from[n] = s; at[n] = seen[n] = tick; if (f && f.ways[o].want.of[k] === LOOSE) this.lay(s, k, -1); done(); continue; }
      B[top] = i + 1 << 1;
    }
  }
  /** Кладёт штуку в слот. d - с какой стороны она выехала из станка: по этому видно, как она выезжает, и развилка не вернёт её назад. */
  drop(s: number, k: number, d = -1, tick = -9) { this.lay(s, k, 1); this.item[s] = k; this.from[s] = d < 0 ? -1 : -2 - d; this.at[s] = tick; }
  /** Насколько груз доехал до своего места: 0 только тронулся, 1 приехал. */
  ride(s: number, now: number) { return this.from[s] === -1 ? 1 : Math.max(0, Math.min(1, (now - this.at[s] * TICK) / (this.heavy[s] ? TICK * 2 : TICK))); }
  /** Свободное место в ряду клетки, -1 - нет. */
  gap(tile: number, lane: number) { const s = slot(tile, lane, 1); return !this.item[s] ? s : !this.item[s - 1] && !this.skip[s - 1] ? s - 1 : -1; }
}
