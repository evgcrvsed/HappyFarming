// Умная лента: игрок тянет от одного места к другому, а здесь решается, что построить. Путь ищется с меньшим числом поворотов, чужую ленту пересекает перекрёстком, над станками идёт мостом.
// Станок сам кладёт готовое на ленту рядом, а лента кормит то, во что упирается, поэтому на концах ничего ставить не надо. Куда поедет груз, решает не палец, а то, кто отдаёт и кто берёт.
import { crossed, crossing, DX, DY, LOOSE, NEED, OPEN, Want } from './belts.ts';
import { itemName, MACHINES } from './data.ts';
import { around, cells, DIVE, IDS, KEYS, Maker, type Row, type Unit } from './nodes.ts';
import { up } from './tow.ts';
import type { Works } from './works.ts';

export interface Pt { x: number; y: number }
/** rows - что поставить, по порядку. bad - почему не выйдет, пусто - всё хорошо. back - груз поедет навстречу протяжке. mix - клетки, куда попадёт и чужой груз. near - строить ничего не надо: они рядом, груз перейдёт сам. */
export interface Route { rows: Row[]; bad: string; back: boolean; mix: Pt[]; near?: boolean }
/** belt - какой лентой вести, bias - сначала вдоль или поперёк, flip - развернуть, pure - ни за что не смешивать с чужим грузом. */
export interface Wish { belt?: string; bias?: number; flip?: boolean; pure?: boolean }
const PAD = 16, LIMIT = 90000, TURN = 1.4, LEAP = 4.5, CROSS = 1.8, WALL = .6, POUR = 12, rev = (d: number) => (d + 2) & 3;
const far = (p: Pt, q: Pt) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y), box = (u?: Unit) => u?.id === 'box' || u?.id === 'bunker';

/** Что отдаёт предмет: станок своё изделие, люк свой товар. null - что угодно (ящик или люк, которому ещё не сказали). */
export const goods = (u: Unit): number[] | null => { const n = u.node; return box(u) ? u.set ? [IDS.get(u.set)!] : null : n instanceof Maker ? n.planned || !n.job ? [] : n.job.gives.map(q => q[0]) : u.id === 'out' ? u.set ? [IDS.get(u.set)!] : null : []; };
/** Отдаёт ли сам хоть что-нибудь. */
const giver = (u?: Unit) => !!u && (u.maker || u.id === 'out' || box(u)), taker = (u?: Unit) => !!u && !u.track && (u.maker || box(u) || u.id === 'steam' || u.id === 'in' || u.id === 'ship');
/** Пригодится ли b то, что отдаёт a. Пока у одного из них нет рецепта, считаем, что да. */
const suits = (a: Unit, b: Unit) => { const l = goods(a), n = b.node; if (a.maker && !a.set || b.maker && !b.set || !l) return true; if (a.id === 'out' && b.id === 'in') return false; return l.some(k => n.want.of[k]); };
/** Перейдёт ли груз от a к b сам: они стоят вплотную. */
export function touch(w: Works, a: Unit, b: Unit): boolean { return a !== b && giver(a) && taker(b) && (!box(a) || b.maker || b.id === 'steam') && suits(a, b) && around(a).some(c => w.at(c.x, c.y) === b); }
/** Угловые клетки у стены хуже средних: там тесно, и рисунок не такой понятный. */
const corner = (u: Unit, s: { x: number; y: number; d: number }) => u.w < 3 ? 0 : s.d & 1 ? s.x === u.x || s.x === u.x + u.w - 1 ? .4 : 0 : s.y === u.y || s.y === u.y + u.h - 1 ? .4 : 0;
/** Куда лента, мост или перекрёсток отдаёт груз: клетка впереди. */
const mouths = (u: Unit): { x: number; y: number; d: number }[] => u.id === 'router' ? [0, 1, 2, 3].map(d => ({ x: u.x + DX[d], y: u.y + DY[d], d })) : u.id === 'cross' ? [0, 1, 2, 3].map(d => ({ x: u.x + DX[d], y: u.y + DY[d], d })) : (u.id === 'bridge' ? [u.end] : cells(u.id, u.x, u.y, u.rot)).map(([x, y]) => ({ x: x + DX[u.rot], y: y + DY[u.rot], d: u.rot }));
const next = (w: Works, u: Unit) => { const q = w.at(u.x + DX[u.rot], u.y + DY[u.rot]); return q?.belt && q.rot !== rev(u.rot) ? q : undefined; };
/** Упирается ли лента в того, кто берёт, или в чужую ленту: тогда она уже при деле, и продолжать её с конца нельзя. */
const engaged = (w: Works, u: Unit) => { const q = w.at(u.x + DX[u.rot], u.y + DY[u.rot]); return !!q && (q.track ? !(q.belt && q.rot === rev(u.rot)) : q.node.want.id > 0); };
/** Лента, которая отдаёт в эту: прямо или из-за поворота. */
const before = (w: Works, u: Unit) => { for (const d of [u.rot, (u.rot + 1) & 3, (u.rot + 3) & 3]) { const q = w.at(u.x - DX[d], u.y - DY[d]); if (q?.belt && q.rot === d) return q; } return undefined; };
/** Едет ли груз по лентам от a до b: тогда протяжка значит «замени на этом куске». */
function along(w: Works, a: Unit, b: Unit): Unit[] | null { const out = [a], seen = new Set([a]); for (let u = a; u !== b;) { const q = next(w, u); if (!q || seen.has(q) || out.length > 900) return null; out.push(q); seen.add(q); u = q; } return out; }
/** Вся лента, на которой лежит эта клетка: вниз и вверх по ходу. */
export function line(w: Works, u: Unit): Set<Unit> { const out = new Set([u]); for (let q = next(w, u); q && !out.has(q) && out.size < 400; q = next(w, q)) out.add(q); for (let q: Unit | undefined = u, n = 0; q && n < 400; n++) { let p: Unit | undefined; for (let d = 0; d < 4; d++) { const v = w.at(q.x - DX[d], q.y - DY[d]); if (v?.belt && v.rot === d && next(w, v) === q && !out.has(v)) p = v; } if (p) out.add(p); q = p; } return out; }
/** Стоит ли рядом с клеткой ленты кто-то, кто на неё кладёт. */
const fed = (w: Works, u: Unit) => { for (let d = 0; d < 4; d++) { const q = w.at(u.x - DX[d], u.y - DY[d]); if (q && d !== rev(u.rot) && (q.track ? mouths(q).some(m => m.x === u.x && m.y === u.y) : giver(q) && (!box(q) || d === u.rot))) return true; } return false; };

/** Кладёт ли предмет u своё на ленту q сбоку. Такую клетку перекрёстком не заменить: он пропускает только насквозь, и прежняя линия осталась бы без груза. */
const feeds = (w: Works, u: Unit | undefined, q: Unit) => { if (!u || u.track || !giver(u) || box(u)) return false; const l = goods(u), t = w.settled ? w.net.want[w.net.tile(q.x, q.y)] : null; return !l || (t ? l.some(k => t.of[k]) : l.length > 0); };
/** Какой груз едет по этой ленте. null - какой угодно. */
const comes = (w: Works, u: Unit): number[] | null => { const l = [...up(w, u)].map(goods); return l.some(q => !q) ? null : l.flatMap(q => q!); };
/** Нужно ли предмету u хоть что-то из этого. */
const fits = (u: Unit, l: number[] | null) => !l || l.some(k => u.node.want.of[k]);
/** Кто отдаёт, а кто берёт. true - груз поедет от b к a. */
function reverse(w: Works, A?: Unit, B?: Unit): boolean {
  // пустая лента, которая ни от кого и никуда, груз не ведёт: тут прав палец
  const gives = (u?: Unit) => !!u && (u.id === 'out' || u.belt && !next(w, u) && !engaged(w, u) && fed(w, u)), wants = (u?: Unit) => !!u && (u.id === 'in' || u.id === 'ship' || u.id === 'steam' || u.belt && !fed(w, u) && !!next(w, u));
  if (wants(A) && !wants(B)) return true;
  // к станку ведут конец ленты, по которой едет не его сырьё: значит, станок сам хочет положить на неё своё
  if (gives(B) && !gives(A)) return !(B!.belt && A?.maker && A.set) || fits(A, comes(w, B!));
  return !!A?.maker && !!B?.maker && !suits(A, B) && suits(B, A);
}

/** Сколько сторон кладут груз на эту клетку ленты. */
const givers = (w: Works, u: Unit) => { let n = 0; for (let d = 0; d < 4; d++) { const q = w.at(u.x - DX[d], u.y - DY[d]); if (q && d !== rev(u.rot) && (q.track ? mouths(q).some(m => m.x === u.x && m.y === u.y && m.d === d) : giver(q) && (!box(q) || d === u.rot))) n++; } return n; };
/** Насыплет ли развилка на месте ленты q ещё кому-то, кроме самой ленты и ветки в сторону d. */
const leaks = (w: Works, q: Unit, d: number) => { let n = 0; for (let e = 0; e < 4; e++) { if (e === d || e === q.rot || e === rev(q.rot)) continue; const v = w.at(q.x + DX[e], q.y + DY[e]); if (v && (v.track ? v.id === 'router' || v.id === 'cross' || v.rot === e || v.belt && v.rot !== rev(e) : v.node.want.id)) n += POUR; } return n; };

/** Клетки, по которым едет тот же груз, что и по u: до места, где в ленту въезжает кто-то ещё. Сначала вниз по ходу, потом вверх. */
function same(w: Works, u: Unit, far = 400): { down: Unit[]; up: Unit[] } {
  const out = new Set([u]), down = [u], back: Unit[] = []; for (let q = next(w, u); q && !out.has(q) && down.length < far && givers(w, q) < 2; q = next(w, q)) { out.add(q); down.push(q); }
  for (let q = givers(w, u) < 2 ? before(w, u) : undefined; q && !out.has(q) && back.length < far; q = givers(w, q) < 2 ? before(w, q) : undefined) { out.add(q); back.push(q); } return { down, up: back };
}

export function route(w: Works, from: Pt, to: Pt, o: Wish = {}): Route {
  const near = (p: Pt) => ({ x: Math.max(0, Math.min(w.W - 1, p.x)), y: Math.max(0, Math.min(w.H - 1, p.y)) }), a = near(from), b = near(to);          // отпустили за стеной: значит, у самой стены
  const no = (bad: string): Route => ({ rows: [], bad, back: false, mix: [] }), A = w.at(a.x, a.y), B = w.at(b.x, b.y);
  if (A && A === B && !A.belt) return no('');
  const back = reverse(w, A, B) !== !!o.flip, r = back ? find(w, b, a, B, A, { ...o, bias: 1 - (o.bias ?? 0) }) : find(w, a, b, A, B, o); r.back = back; return r;
}

function find(w: Works, a: Pt, b: Pt, A: Unit | undefined, B: Unit | undefined, o: Wish): Route {
  const belt = o.belt ?? 'belt', bias = o.bias ?? 0, no = (bad: string): Route => ({ rows: [], bad, back: false, mix: [] }), yes = (rows: Row[], mix: Pt[] = []): Route => ({ rows, bad: '', back: false, mix }), near = (): Route => ({ ...yes([]), near: true });
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w.W && y < w.H, free = (x: number, y: number) => inside(x, y) && !w.at(x, y), can = (id: string) => MACHINES[id].lvl <= w.p.lvl;
  if (A?.id === 'port' || B?.id === 'port') return no('Дронопорту лента не нужна: дроны сами берут и приносят');
  if (A && !A.track && !giver(A)) return no('Отсюда груз не взять');
  if (B?.id === 'out') return no('Люк со склада только отдаёт');
  for (const u of [A, B]) if (u?.maker && u.node instanceof Maker && u.node.planned) return no(`«${u.kind.name}»: всё носят дроны, лента не нужна`);
  const unfit = (B: Unit, l: number[]) => B.id === 'ship' ? l.every(k => w.raw(k)) ? 'Сырьё не продаётся: сделай из него что-нибудь' : `Эти ворота продают только одно: ${B.set ? itemName(B.set).toLowerCase() : ''}. Поменять можно в их карточке` : `«${B.kind.name}»: здесь это не нужно, ${itemName(KEYS[l[0] ?? 0]).toLowerCase()}`;
  if (A && B && giver(A) && taker(B) && !suits(A, B)) return no(A.id === 'out' && B.id === 'in' ? 'Со склада на склад возить незачем' : unfit(B, goods(A) ?? []));
  if (!o.pure && (A?.belt || A?.id === 'router') && B && taker(B) && B.node.want.id) { const l = comes(w, A); if (l?.length && !fits(B, l)) return no(unfit(B, l)); }
  // кому нужен наш груз на том конце: станок рядом с лентой положит на неё своё, только если там это возьмут
  const hope: Want = !B ? Want.NONE : !B.track ? B.node.want : w.settled ? B.id === 'router' ? w.net.want[w.net.tile(B.x, B.y)] : w.net.hope(w.net.tile(B.x, B.y, B.rot), B.rot) : Want.LOOSE, mine = A && giver(A) ? goods(A) : null;
  if (B?.track && mine?.length && !mine.some(k => hope.of[k] & (A?.id === 'out' ? NEED | OPEN | LOOSE : 15))) return no(mine.some(k => hope.of[k]) ? 'Со склада на склад возить незачем' : `На том конце ленты это не нужно: ${itemName(KEYS[mine[0]]).toLowerCase()}`);
  // та же лента: заменить кусок на быструю или обычную
  if (A?.belt && B?.belt) { const l = A === B ? [A] : along(w, A, B) ?? along(w, B, A); if (l) return yes(l.filter(u => u.id !== belt).map(u => [belt, u.x, u.y, u.rot] as Row)); }
  if (A && B && touch(w, A, B)) return near();
  // лента уже идёт мимо: станок и так кладёт на неё сам, а чтобы она кого-то кормила по пути, хватит развилки
  if (A && B && A.belt !== B.belt && (A.belt ? taker(B) : giver(A) && !box(A) && B.belt)) {
    const K = A.belt ? B : A, flow = A.belt ? same(w, A) : null, L = flow ? new Set([...flow.down, ...flow.up]) : line(w, B), list = around(K).map(c => ({ c, q: w.at(c.x, c.y)! })).filter(e => e.q && L.has(e.q)).sort((p, q) => far(p.c, a) + far(p.c, b) - far(q.c, a) - far(q.c, b));
    if (K === A) { if (list.some(e => e.q.rot !== rev(e.c.d))) return near(); } else if (list.length) return list.some(e => e.q.rot === rev(e.c.d)) ? near() : can('router') ? yes([['router', list[0].q.x, list[0].q.y]]) : no(`Нужна развилка: она откроется на ${MACHINES.router.lvl} уровне`);
  }

  // откуда начинается лента: клетка, что поставить перед ней и чего это стоит. out - первая клетка должна уходить прямо от начала
  const from: { x: number; y: number; pre: Row | null; cost: number; dir: number; out: number; ban?: Pt }[] = [];
  if (!A) from.push({ ...a, pre: null, cost: 0, dir: -1, out: 0 });
  else if (A.belt && !next(w, A) && !engaged(w, A)) from.push({ x: A.x, y: A.y, pre: null, cost: 0, dir: -1, out: 0 });
  else if (A.belt) {                                                                       // с середины ленты: на этой клетке встанет развилка, а лента поедет дальше как ехала
    if (!can('router')) return no(`Чтобы отвести ленту вбок, нужна развилка: она откроется на ${MACHINES.router.lvl} уровне`);
    const { down, up } = same(w, A, 4), l = [...down, ...up.slice(0, 3)];
    l.forEach((q, n) => { if (box(w.at(q.x - DX[q.rot], q.y - DY[q.rot]))) return; for (let d = 0; d < 4; d++) { const c = { x: q.x + DX[d], y: q.y + DY[d] }; if (d !== q.rot && free(c.x, c.y)) from.push({ ...c, pre: ['router', q.x, q.y], cost: 2 + (n < down.length ? n : n - down.length + 1) * .7 + leaks(w, q, d), dir: d, out: 0, ban: q }); } });
    if (!from.length) return no('Сбоку от ленты нет места');
  } else if (A.id === 'router') { for (const m of mouths(A)) if (free(m.x, m.y)) from.push({ x: m.x, y: m.y, pre: null, cost: far(m, b) * .01, dir: m.d, out: 0 }); }
  else if (A.track) { for (const m of mouths(A)) if (A.id !== 'cross' && free(m.x, m.y)) from.push({ x: m.x, y: m.y, pre: null, cost: 0, dir: m.d, out: 1 }); }
  else for (const c of around(A)) { const q = { x: c.x, y: c.y, pre: null, cost: corner(A, c) + Math.min(.8, far(c, a) * .2), dir: box(A) ? c.d : -1, out: box(A) ? 1 : 0 }, v = w.at(c.x, c.y), e = { x: c.x + DX[c.d], y: c.y + DY[c.d] }; if (free(c.x, c.y)) from.push(q); else if (v?.belt && v !== B && ((v.rot ^ c.d) & 1) && can('cross') && free(e.x, e.y) && !feeds(w, A, v)) from.push({ ...q, ...e, pre: ['cross', c.x, c.y, c.d & 1 ? crossing(v.rot, c.d) : crossing(c.d, v.rot)], cost: q.cost + 1 + CROSS, dir: c.d, out: 1 }); }

  if (A?.track && !from.length) return no(A.id === 'router' ? 'Вокруг развилки нет свободной клетки' : `«${A.kind.name}»: отсюда ленту не отвести, веди от ленты рядом`);

  // где она кончается: клетка и в какую сторону должна смотреть, -1 - всё равно
  type End = { dir: number; cost: number };
  const goal = new Map<number, End[]>(), key = (x: number, y: number) => y * 4096 + x, end = (x: number, y: number, dir: number, cost: number) => { const k = key(x, y), l = goal.get(k); if (l) l.push({ dir, cost }); else goal.set(k, [{ dir, cost }]); };
  if (!B) end(b.x, b.y, -1, 0);
  else if (B.belt) { let q: Unit | undefined = B; for (let n = 0; q && n < 3; n++, q = next(w, q)) for (let d = 0; d < 4; d++) if (q.rot !== rev(d)) end(q.x - DX[d], q.y - DY[d], d, (d === q.rot ? 0 : .5) + n * .6); }
  else if (B.id === 'router') { for (let d = 0; d < 4; d++) end(B.x - DX[d], B.y - DY[d], d, 0); }
  else if (B.id === 'bridge') end(B.x - DX[B.rot], B.y - DY[B.rot], B.rot, 0);
  else if (B.track) return no('Перекрёсток пропускает груз только насквозь');
  else for (const c of around(B)) end(c.x, c.y, rev(c.d), corner(B, c) + Math.min(.8, far(c, b) * .2));

  /** Клетка, куда попал бы чужой груз. И немного дороже вплотную к станкам: там тесно. */
  const dear = (x: number, y: number) => { let n = 0; for (let d = 0; d < 4; d++) { const q = w.at(x - DX[d], y - DY[d]); if (!q || q === A || q === B) continue; if (q.track) { if (q.id === 'router' || q.id !== 'cross' && mouths(q).some(m => m.x === x && m.y === y)) n += POUR; continue; } const l = box(q) || !giver(q) ? [] : goods(q); if (l?.some(k => hope.of[k])) n += POUR; else if (q.maker) n += WALL; } return n; };
  /** Клетка уходит прочь от чужого ящика: он высыпал бы на неё всё, что в нём лежит. */
  const chest = (x: number, y: number, d: number) => { const q = w.at(x - DX[d], y - DY[d]); return !!q && q !== A && box(q) && (!B || !q.set || hope.of[IDS.get(q.set)!] > 0); };
  /** Можно ли проехать насквозь через ленту на этой клетке: она идёт поперёк. */
  const through = (x: number, y: number, d: number) => { const q = inside(x, y) ? w.at(x, y) : undefined; return !!q && w.at(x + DX[d], y + DY[d])?.id !== 'router' && q !== A && q !== B && can('cross') && (q.belt && ((q.rot ^ d) & 1) === 1 && !feeds(w, w.at(x + DX[d], y + DY[d]), q) || q.id === 'cross' && free(x + DX[d], y + DY[d])); };

  // поиск: состояние - клетка, сторона, куда въехали, и можно ли здесь повернуть (со съезда моста, через перекрёсток и от развилки только прямо)
  const x0 = Math.max(0, Math.min(a.x, b.x) - PAD), x1 = Math.min(w.W - 1, Math.max(a.x, b.x) + PAD), y0 = Math.max(0, Math.min(a.y, b.y) - PAD), y1 = Math.min(w.H - 1, Math.max(a.y, b.y) + PAD), W = x1 - x0 + 1, size = W * (y1 - y0 + 1) * 10;
  /** Цена клетки при поиске нужна много раз, а считать её долго. */
  const paid = new Float32Array(size / 10).fill(-1), price = (x: number, y: number) => { const k = (y - y0) * W + x - x0, v = paid[k]; return v >= 0 ? v : (paid[k] = dear(x, y)); };
  const best = new Float32Array(size).fill(Infinity), prev = new Int32Array(size).fill(-1), dug = new Int8Array(size), id = (x: number, y: number, d: number, up: number) => ((y - y0) * W + x - x0) * 10 + (d + 1) * 2 + up, here = (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  const heap: [number, number][] = [], push = (c: number, s: number) => { let i = heap.push([c, s]) - 1; const v = heap[i]; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= c) break; heap[i] = heap[p]; i = p; } heap[i] = v; }, pop = () => { const top = heap[0], v = heap.pop()!; if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= v[0]) break; heap[i] = heap[c]; i = c; } heap[i] = v; } return top; };
  const ends = [...goal.keys()].map(k => ({ x: k & 4095, y: k >> 12 })), own = A?.belt && from[0]?.x === A.x && from[0]?.y === A.y ? key(A.x, A.y) : -1;
  /** Сколько ещё осталось самое меньшее: клетки и повороты, без которых не обойтись. Без поворотов поиск длинной ленты обошёл бы весь цех. */
  const guess = (x: number, y: number, d: number) => { let m = Infinity; for (const e of ends) { const dx = e.x - x, dy = e.y - y, v = Math.abs(dx) + Math.abs(dy); if (v < m) m = Math.min(m, v + TURN * (d < 0 ? +(!!dx && !!dy) : dx * DX[d] + dy * DY[d] < 0 ? 2 : (d & 1 ? dx : dy) ? 1 : 0)); } return m; };
  const start = new Map<number, (typeof from)[number]>();
  for (const f of from) { if (!here(f.x, f.y) || key(f.x, f.y) !== own && (!free(f.x, f.y) || o.pure && price(f.x, f.y) >= POUR)) continue; const s = id(f.x, f.y, f.dir, f.out), c = f.cost + (key(f.x, f.y) === own ? 0 : price(f.x, f.y)); if (c < best[s]) { best[s] = c; start.set(s, f); push(c + guess(f.x, f.y, f.dir), s); } }
  /** Не идёт ли путь сам через себя и через свою же развилку. */
  const clear = (s: number) => {
    const used = new Set<number>(); let head = s; while (prev[head] >= 0) head = prev[head]; const f = start.get(head); if (f?.ban) used.add(key(f.ban.x, f.ban.y));
    for (let i = s; i >= 0; i = prev[i]) { const q = Math.floor(i / 10), x = q % W + x0, y = Math.floor(q / W) + y0, e = (i % 10 >> 1) - 1; for (const k of dug[i] > 0 ? [key(x, y), key(x - DX[e] * dug[i], y - DY[e] * dug[i])] : [key(x, y)]) { if (used.has(k)) return false; used.add(k); } }
    return true;
  };
  let last = -1, tail: End | null = null, sum = Infinity, n = 0;
  for (; heap.length && n < LIMIT; n++) {
    const [f, s] = pop(); if (f >= sum) break;
    const up = s % 2, d = (s % 10 >> 1) - 1, q = Math.floor(s / 10), x = q % W + x0, y = Math.floor(q / W) + y0, c = best[s]; if (f > c + guess(x, y, d) + 1e-4) continue;
    for (const g of goal.get(key(x, y)) ?? []) { if (g.dir < 0 ? dug[s] < 0 : up ? d !== g.dir : d === rev(g.dir)) continue; const leak = g.dir >= 0 && g.dir !== d && !up && chest(x, y, g.dir); if (leak && o.pure) continue; const t = c + g.cost + (g.dir >= 0 && d >= 0 && g.dir !== d ? TURN : 0) + (leak ? POUR : 0); if (t < sum && clear(s)) { sum = t; last = s; tail = g; } }
    for (let e = 0; e < 4; e++) {
      if (d >= 0 && (e === rev(d) || up && e !== d)) continue;
      const nx = x + DX[e], ny = y + DY[e]; if (!here(nx, ny)) continue; const side = (e & 1) !== bias && (bias ? y !== b.y : x !== b.x) ? .02 : 0, leak = e !== d && !up && chest(x, y, e), turn = (d >= 0 && e !== d ? TURN : 0) + (leak ? POUR : 0); if (leak && o.pure) continue;
      const step = (tx: number, ty: number, rise: number, cost: number, len: number) => { const t = id(tx, ty, e, rise), v = c + cost; if (v < best[t] - 1e-5) { best[t] = v; prev[t] = s; dug[t] = len; push(v + guess(tx, ty, e), t); } };
      if (!free(nx, ny)) { if (through(nx, ny, e)) step(nx, ny, 1, 1 + CROSS + turn + side, w.at(nx, ny)!.id === 'cross' ? -2 : -1); continue; }
      const p = price(nx, ny); if (o.pure && p >= POUR) continue;
      step(nx, ny, 0, 1 + turn + side + p, 0);
      if (can('bridge')) for (let k = 2; k <= DIVE; k++) { const tx = nx + DX[e] * k, ty = ny + DY[e] * k; if (!here(tx, ty)) break; let wall = false; for (let i = 1; i < k; i++) if (!free(nx + DX[e] * i, ny + DY[e] * i) || price(nx + DX[e] * i, ny + DY[e] * i) >= POUR) wall = true; if (wall && free(tx, ty) && !(o.pure && price(tx, ty) >= POUR)) step(tx, ty, 1, LEAP + k + 1 + turn + side + p + price(tx, ty), k); }
    }
  }
  if (last < 0 || !tail) return no(n >= LIMIT ? 'Слишком далеко за один раз. Протяни в два приёма' : B && taker(B) && !around(B).some(c => free(c.x, c.y)) ? `Вокруг «${B.kind.name}» нет места. Освободи клетку у стенки` : A && !A.track && !from.length ? `Вокруг «${A.kind.name}» нет места. Освободи клетку у стенки` : 'Не пройти: всё занято. Мост перекрывает только 4 клетки');
  /** Перекрёсток на этой клетке: прежняя лента едет, как ехала, а наша в сторону d. */
  const turn = (x: number, y: number, d: number) => { const q = w.at(x, y)!, had = (axis: number) => q.belt ? q.rot : crossed(q.rot, axis); return d & 1 ? crossing(had(0), d) : crossing(d, had(1)); };
  // разворачиваем путь
  const path: { x: number; y: number; d: number; len: number }[] = []; let first = last; for (let s = last; s >= 0; s = prev[s]) { const q = Math.floor(s / 10); path.push({ x: q % W + x0, y: Math.floor(q / W) + y0, d: (s % 10 >> 1) - 1, len: dug[s] }); first = s; }
  path.reverse(); const rows: Row[] = [], mix: Pt[] = [], pre = start.get(first)!.pre; if (pre) rows.push(pre);
  path.forEach((p, i) => {
    if (p.len > 0) { rows.push(['bridge', p.x - DX[p.d] * p.len, p.y - DY[p.d] * p.len, p.d, { n: p.len }]); for (const [x, y] of [[p.x - DX[p.d] * p.len, p.y - DY[p.d] * p.len], [p.x, p.y]]) if (price(x, y) >= POUR) mix.push({ x, y }); return; }
    if (p.len < 0) { rows.push(['cross', p.x, p.y, turn(p.x, p.y, p.d)]); return; }
    const q = path[i + 1], d = q ? q.d : tail!.dir >= 0 ? tail!.dir : p.d >= 0 ? p.d : 0; rows.push([belt, p.x, p.y, d]); if (key(p.x, p.y) !== own && price(p.x, p.y) >= POUR || chest(p.x, p.y, d)) mix.push({ x: p.x, y: p.y });          // на свою же ленту едет свой груз, пугать нечем
  });
  return yes(rows, mix);
}
