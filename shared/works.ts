// Завод: склад, закупка, продажа, энергия, стройка и сохранение. Ленты считает belts.ts, предметы на полу - nodes.ts, дронов и план - plan.ts, путь ленты ищет route.ts.
// Всё идёт шагами по одной восьмой секунды и одинаково считается в браузере и на сервере.
import { buyable, D, farmLevel, FORGET, GOODS, grown, itemPrice, MACHINES, MAKES, pieceCost, pieces, SUPPLY, type Good, type Make } from './data.ts';
import { crossed, crossing, DX, DY, Net, slot, TICK, type Tile } from './belts.ts';
import { AUTO, BOOST, Box, cells, DIVE, IDS, In, JOBS, KEYS, known, Maker, Node, Out, Ship, Steam, Track, Unit, UPGRADE, type Job, type Opts, type Row } from './nodes.ts';
import { Fleet, Port, type Goal } from './plan.ts';
import { Night } from './night.ts';
export { route, type Pt, type Route } from './route.ts';
export { DX, DY, TICK } from './belts.ts';
export { around, AUTO, BOOST, Box, cells, DIVE, IDS, In, JOBS, KEYS, known, Maker, Node, Out, ROOM, Ship, Steam, Track, Unit, UPGRADE, type Job, type Opts, type Row, type When } from './nodes.ts';
export { DRONES, Port, REACH, type Flight, type Goal, type Note } from './plan.ts';

/** Цеха: ширина, глубина, цена, с какого уровня завода и сколько в них своей энергии. */
export const HALLS: [w: number, h: number, cost: number, lvl: number, power: number][] = [[48, 30, 0, 1, 16], [72, 46, 1500, 2, 28], [104, 66, 6000, 3, 44], [148, 92, 20000, 5, 70], [208, 130, 60000, 7, 110], [300, 180, 150000, 9, 180]];
/** Сколько опыта завода нужно для следующего уровня. */
export const NEED = [60, 260, 700, 1600, 3200, 6000, 10000, 16000, 25000], TOP = NEED.length + 1;
/** Без присмотра завод работает не дольше восьми часов. */
export const SHIFT = 8 * 3600;
/** Больше предметов на заводе не бывает. */
export const CROWD = 30000;
/** Грузовик едет столько секунд, выезжает не чаще, чем раз в столько, а дешёвого сырья везёт не меньше стольких штук. */
export const TRIP = 9, LOAD = 24;
/** Сколько штук везут каждому люку, которому ничего не досталось: этого хватит станку, чтобы начать. */
const SIP = 10;
const GAP = 3;
export const PLANS = 24, GOALS = 60;
/** Сколько строк помещается во всех чертежах вместе: сохранение не должно расти без конца. */
export const SHEETS = 12000;
/** Через сколько секунд соседи приходят с новым заказом: после выполненного, после отказа и после большого. */
const REST = [900, 180, 4 * 3600];

/** at - по часам завода, с какого времени заказ виден. big - большой заказ: много штук по полной цене мимо спроса. */
export interface Deal { who: string; item: string; n: number; gold: number; xp: number; at?: number; big?: 1; /** Игрок нажал «Сделать»: товар откладывается для этого заказа. */ own?: 1 }
export interface Plan { name: string; w: number; h: number; rows: Row[] }
export interface Plant {
  v: 2; name: string; hall: number; lvl: number; xp: number; t: number; rows: Row[]; purse: number; keep: number;
  /** Полка завода: сырьё в штуках. Урожай, который завод открыл, назад в урожай не превращается, иначе заказы соседей можно было бы закрывать покупным. */
  raw: Record<string, number>;
  /** Что едет на грузовиках: товар, сколько штук и через сколько секунд приедет. */
  way: [string, number, number][];
  /** Сырьё: брать ли свой урожай, докупать ли, сколько урожаев оставлять ферме (-1 - столько, сколько нужно соседям и кухне). Чего здесь нет, для того всё как обычно. */
  rules: Record<string, [own: number, buy: number, leave: number]>;
  goals: Goal[];
  /** Рынок: сколько штук каждого товара недавно привезли и когда это посчитали. */
  glut: Record<string, [number, number]>;
  made: Record<string, number>; deals: Deal[]; plans: Plan[]; /** Сколько больших заказов выполнено. */ bigs?: number;
  /** Подарки: столько таких предметов можно поставить даром. */
  gifts: Record<string, number>;
  /** Обучение: 1 - идёт первое, 2 - пройдено или пропущено, 3 - второй набор станков для повторения уже выдан. Монеты и сырьё дают только в первый раз. */
  school?: 1 | 2 | 3;
  /** Угол учебной площадки, пока идёт урок. */
  spot?: [number, number];
  /** Обучение: какой шаг идёт, -1 - закончено. sold и made - с чего считать на этом шаге. */
  lesson: number; mark: number;
  /** Сколько секунд завод ещё не прожил: ночь он догоняет понемногу, пока игрок уже играет. */
  owe: number;
  /** Сколько монет вернули за завод прежнего вида: об этом надо один раз сказать. */
  refund?: number;
  /** Готовое, которое в миг сохранения несли дроны. */
  air?: Record<string, number>;
}
/** Чьи деньги и чей склад. orders - что просят соседи: это завод не трогает. */
export interface Owner { gold: number; items: Record<string, number>; level?: number; orders?: { item: string; n: number }[]; recipes?: string[] }

export type WorkEv = { t: 'sold'; u: Unit; item: string; gold: number } | { t: 'truck'; list: [string, number][]; gold: number } | { t: 'level'; lvl: number } | { t: 'new'; item: string; u: Unit | null } | { t: 'goal'; item: string; n: number } | { t: 'swept'; list: [string, number][] };

/** Среднее за последнюю минуту: сколько штук или монет в минуту. */
export class Meter { private v = 0; private t = 0; add(t: number, n = 1) { this.v = this.at(t) + n; this.t = t; } at(t: number) { return this.v * Math.exp((this.t - t) / 60); } }

export function newPlant(): Plant { return { v: 2, name: '', hall: 0, lvl: 1, xp: 0, t: 0, rows: [], purse: 0, keep: 0, raw: {}, way: [], rules: {}, goals: [], glut: {}, made: {}, deals: [], plans: [], gifts: {}, lesson: 0, mark: 0, owe: 0 }; }
const whole = (v: unknown, hi = 1e9) => typeof v === 'number' && v > 0 && v <= hi ? Math.floor(v) : 0;
const obj = (v: any): Record<string, any> => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, list = (v: any): any[] => Array.isArray(v) ? v : [];
/** Приводит сохранённый завод к порядку: мусор и то, чего в игре больше нет, пропадает. */
export function cleanPlant(p: any): Plant {
  const n = newPlant(); if (!p || typeof p !== 'object' || !Array.isArray(p.rows)) return n;
  const nums = (v: any, ok: (k: string) => boolean) => Object.fromEntries(Object.entries(obj(v)).map(([k, q]) => [k, whole(Math.min(+q, 1e9))] as const).filter(([k, q]) => ok(k) && q)), hall = Math.min(HALLS.length - 1, whole(p.hall));
  return {
    v: 2, name: typeof p.name === 'string' ? p.name.slice(0, 30) : '', hall, lvl: Math.max(1, Math.min(TOP, whole(p.lvl))), xp: typeof p.xp === 'number' && p.xp > 0 && p.xp < 1e9 ? p.xp : 0, t: typeof p.t === 'number' && p.t > 0 && p.t < 1e12 ? p.t : 0, rows: cleanRows(p.rows, HALLS[hall][0], HALLS[hall][1]),
    purse: typeof p.purse === 'number' && p.purse > 0 && p.purse < 10 ? p.purse : 0, keep: typeof p.keep === 'number' ? whole(p.keep) : n.keep, raw: nums(p.raw, k => known(k) && isRaw(k)), made: nums(p.made, k => Object.hasOwn(GOODS, k)), gifts: nums(p.gifts, k => Object.hasOwn(MACHINES, k)), lesson: p.lesson === -1 ? -1 : whole(p.lesson, 99), ...(whole(p.bigs) ? { bigs: whole(p.bigs) } : {}), ...([1, 2, 3].includes(p.school) ? { school: p.school } : {}), ...(Array.isArray(p.spot) ? { spot: [whole(p.spot[0], HALLS[hall][0] - 13), whole(p.spot[1], HALLS[hall][1] - 14)] as [number, number] } : {}), mark: whole(p.mark), owe: typeof p.owe === 'number' && p.owe > 0 ? Math.min(SHIFT, p.owe) : 0, ...(whole(p.refund) ? { refund: whole(p.refund) } : {}), ...(p.air ? { air: nums(p.air, isMade) } : {}),
    way: list(p.way).filter(q => Array.isArray(q) && known(q[0]) && isRaw(q[0]) && whole(q[1]) && typeof q[2] === 'number').slice(0, 200).map(q => [q[0], whole(q[1]), Math.max(0, Math.min(TRIP, +q[2] || 0))]),
    rules: Object.fromEntries(Object.entries(obj(p.rules)).filter(([k, v]) => isRaw(k) && known(k) && Array.isArray(v)).map(([k, v]) => [k, [v[0] ? 1 : 0, v[1] ? 1 : 0, v[2] === -1 ? -1 : whole(v[2], 1e6)]])),
    goals: list(p.goals).filter(g => g && isMade(g.item)).slice(0, GOALS).map(g => ({ item: g.item, n: whole(g.n, 99999), ...(g.sell ? { sell: 1 as const } : {}), ...(g.off ? { off: 1 as const } : {}), ...(whole(g.once, 99999) ? { once: whole(g.once, 99999) } : {}), ...(Array.isArray(g.when) && (known(g.when[0]) || g.when[0] === 'gold') && (g.when[1] === '<' || g.when[1] === '>') ? { when: [g.when[0], g.when[1], whole(g.when[2])] as Goal['when'] } : {}) })),
    glut: Object.fromEntries(Object.entries(obj(p.glut)).filter(([k, v]) => Object.hasOwn(GOODS, k) && Array.isArray(v) && v.length === 2 && v.every((q: unknown) => typeof q === 'number' && Number.isFinite(q) && q >= 0))) as Plant['glut'],
    deals: list(p.deals).filter(d => d && known(d.item) && whole(d.n) && whole(d.gold)).slice(0, 4).map(d => ({ who: String(d.who).slice(0, 40), item: d.item, n: whole(d.n), gold: whole(d.gold), xp: whole(d.xp), ...(typeof d.at === 'number' && d.at > 0 ? { at: d.at } : {}), ...(d.big ? { big: 1 as const } : {}), ...(d.own ? { own: 1 as const } : {}) })),
    plans: list(p.plans).filter(q => q && Array.isArray(q.rows)).slice(0, PLANS).map(q => ({ name: String(q.name ?? '').slice(0, 24), w: whole(q.w, 300) || 1, h: whole(q.h, 300) || 1, rows: cleanRows(q.rows, 300, 300) })).filter((q, i, all) => all.slice(0, i + 1).reduce((n, v) => n + v.rows.length, 0) <= SHEETS),
  };
}
/** Сырьё: растёт на ферме или привозят. Лежит на полке завода штуками. Остальное завод делает сам. */
export const isRaw = (k: string) => k[0] !== '%' || k in SUPPLY;
export const isMade = (k: unknown): k is string => known(k) && k[0] === '%' && !(k in SUPPLY);
const mayRow = (r: any): r is Row => Array.isArray(r) && typeof r[0] === 'string' && Object.hasOwn(MACHINES, r[0]) && Number.isInteger(r[1]) && Number.isInteger(r[2]);
export function cleanRows(rows: unknown[], w: number, h: number): Row[] {
  const used = new Set<number>(), out: Row[] = []; let all = 0;
  for (const r of rows) {
    if (!mayRow(r)) continue;
    const id = r[0], m = MACHINES[id], rot = whole(r[3], 3), o = obj(r[4]), belt = id === 'belt' || id === 'fast', n = id === 'bridge' ? Math.max(1, Math.min(DIVE, whole(o.n))) : whole(o.n, 99999), run = belt ? Math.max(1, Math.min(400, n)) : 1, spots: number[] = [];
    let bad = false; for (let i = 0; i < run; i++) for (const [x, y] of cells(id, r[1] + DX[rot] * i, r[2] + DY[rot] * i, rot, n)) { const q = y * 4096 + x; if (x < 0 || y < 0 || x >= w || y >= h || used.has(q)) bad = true; spots.push(q); }
    if (bad || (all += run) > CROWD) continue;
    for (const q of spots) used.add(q);
    const opts: Opts = {}, set = typeof o.s === 'string' ? o.s : '';
    if (m.group === 'make' ? set === AUTO || Object.hasOwn(MAKES, set) && MAKES[set].by === id : !belt && known(set)) opts.s = set;
    if (whole(o.l, 3)) opts.l = whole(o.l, 3); if (n > 1 || !belt && n) opts.n = n; if (o.o) opts.o = 1; if (whole(o.b, 3)) opts.b = whole(o.b, 3); if (whole(o.p, 2)) opts.p = whole(o.p, 2); if (o.g) opts.g = 1;
    if (Array.isArray(o.w) && known(o.w[0]) && (o.w[1] === '<' || o.w[1] === '>')) opts.w = [o.w[0], o.w[1], whole(o.w[2], 1e6)];
    const bag = typeof r[5] === 'string' && r[5].length < 50000 && /^[\w@#$%:| .-]*$/.test(r[5]) ? r[5] : '';
    out.push(bag ? [id, r[1], r[2], rot, Object.keys(opts).length ? opts : 0, bag] : Object.keys(opts).length ? [id, r[1], r[2], rot, opts] : rot ? [id, r[1], r[2], rot] : [id, r[1], r[2]]);
  }
  return out;
}
/** Ряд лент, записанный одной строкой, снова становится отдельными лентами. */
export const spread = (rows: Row[]): Row[] => rows.flatMap(r => { const o = r[4], n = (r[0] === 'belt' || r[0] === 'fast') && o ? o.n ?? 1 : 1; return n < 2 ? [r] : Array.from({ length: n }, (_, i): Row => { const at: [string, number, number, number] = [r[0], r[1] + DX[r[3] ?? 0] * i, r[2] + DY[r[3] ?? 0] * i, r[3] ?? 0]; return o && o.g ? [...at, { g: 1 }] : at; }); });

// ------------------------------------------------------------ груз на лентах строкой: «corn:12 -:3 %salt:4», ряды через черту
const squeeze = (a: number[]) => { const out: string[] = []; for (let i = 0; i < a.length;) { let n = 1; while (i + n < a.length && a[i + n] === a[i]) n++; if (a[i] || i + n < a.length) out.push(`${a[i] ? KEYS[a[i]] : '-'}:${n}`); i += n; } return out.join(' '); };
const unroll = (s = '', len: number) => { const out: number[] = []; for (const q of s.split(' ')) { const i = q.lastIndexOf(':'), k = IDS.get(q.slice(0, i)) ?? 0, n = Math.min(len - out.length, Math.floor(+q.slice(i + 1)) || 0); for (let j = 0; j < n; j++) out.push(k); } while (out.length < len) out.push(0); return out; };

// ------------------------------------------------------------ прежний завод: другая механика, поэтому его станки превращаются в монеты
const OLD: Record<string, number> = { belt: 2, router: 10, cross: 10, sorter: 15, gate: 15, bridge: 20, fast: 8, out: 40, in: 40, ship: 100, bunker: 200 };
/** Что вернулось за завод прежнего вида. null - завод уже новый. */
export function rebuilt(p: any): { plant: Plant; gold: number; items: Record<string, number> } | null {
  if (!p || typeof p !== 'object' || p.v === 2 || !Array.isArray(p.rows)) return null;
  const n = newPlant(), items: Record<string, number> = {}, raw: Record<string, number> = {}; let gold = 0;
  const put = (k: string, q: number) => { if (!known(k) || !(q > 0)) return; const to = isRaw(k) ? raw : items, size = grown(k) ? pieces(k) / (k[0] === '@' ? 12 : 6) : 1; to[k] = Math.round((to[k] ?? 0) + Math.min(999, Math.floor(q)) * size); };          // раньше в урожае было шесть штук, а у животных двенадцать
  for (const r of p.rows.slice(0, 2000)) {
    if (!Array.isArray(r) || typeof r[0] !== 'string') continue;
    const [id, , , , set, lvl, bag] = r, cost = OLD[id] ?? (Object.hasOwn(MACHINES, id) ? MACHINES[id].cost : 0); let k = 1; for (let i = 0; i < whole(lvl, 3); i++) k += UPGRADE[i]; gold += Math.round(cost * k);
    if (typeof bag !== 'string' || !bag) continue;
    if (id === 'out') { const [a, b] = bag.split('|'); put(String(set), (+a || 0) + (+b > 0 ? 24 : 0)); } else if (['belt', 'fast', 'bridge', 'router', 'cross', 'sorter', 'gate'].includes(id)) for (const q of bag.split(' ')) put(q.split(':')[0], 1); else { const parts = bag.split('|'); for (const part of parts) for (const q of part.split(' ')) { const [a, b] = q.split(':'); put(a, +b); } if (+parts[2] > 0 && Object.hasOwn(MAKES, String(set))) for (const [a, b] of Object.entries(MAKES[String(set)].need)) put(a, b); }          // и партия, которую станок уже начал
  }
  for (const [k, q] of Object.entries(obj(p.loose))) put(k, +(q as number));
  const c = cleanPlant({ ...p, v: 2, rows: [], plans: [], goals: [], way: [], rules: {}, keep: 0, raw, lesson: 0 });
  return { plant: { ...c, rows: n.rows, refund: gold }, gold, items };
}

// ------------------------------------------------------------ сам завод
/** Настройки и место предмета: по ним работают отмена и возврат. */
interface Look { id: string; x: number; y: number; rot: number; opts: Opts }
type Op = { k: 'put' | 'cut'; u: Unit } | { k: 'set'; u: Unit; a: Look; b: Look };
interface Step { gold: number; ops: Op[] }
/** Всё ли, что просят в настройках b, уже стоит в a. */
const alike = (a: Opts, b: Opts) => (Object.keys(b) as (keyof Opts)[]).every(k => k === 'l' || k === 'g' || !a[k] && !b[k] || String(a[k]) === String(b[k]));
const look = (u: Unit): Look => ({ id: u.id, x: u.x, y: u.y, rot: u.rot, opts: u.opts() });
/** Какой предмет ставится поверх какого без сноса. */
const kin = (id: string) => id === 'belt' || id === 'fast' || id === 'router' || id === 'cross' ? 'belt' : MACHINES[id].group === 'make' ? 'make' : id;

export class Works {
  p: Plant; s: Owner; units: Unit[] = [];
  /** Растёт, когда что-то построили или настроили: картинка сверяется по нему. */
  turn = 0;
  /** Сколько шагов прошло и сколько секунд накопилось к следующему. */
  tick = 0; ahead = 0; private t0 = 0;
  /** Энергия: во сколько раз медленнее всё идёт, сколько её есть и сколько нужно. */
  ratio = 1; supply = 0; need = 0;
  on: (e: WorkEv) => void = () => {};
  rnd: () => number = Math.random;
  net: Net; fleet: Fleet; night: Night;
  private grid: (Unit | undefined)[] = []; private makers: Maker[] = []; private others: Node[] = []; private ports: Port[] = []; private strict: Unit[] = []; private stale = true;
  private meters = new Map<string, Meter>(); /** За сколько продали и на сколько сырья было в проданном. Разница и есть прибыль: сырьё, которое ещё лежит в станках, никуда не делось. */ income = new Meter(); spent = new Meter();

  constructor(p: Plant, s: Owner) {
    this.p = p; this.s = s; this.t0 = p.t; this.net = new Net([], () => null, () => ({ mode: 0, only: 0 })); this.fleet = new Fleet(this); this.night = new Night(this);
    this.grid = new Array(this.W * this.H); for (const r of p.rows) this.settle(r); p.rows = []; for (const [k, n] of Object.entries(p.air ?? {})) this.stow(IDS.get(k) ?? 0, n); delete p.air;
    this.fresh(); while (p.deals.length < 3) p.deals.push(this.newDeal()); if (p.deals.length < 4) p.deals.push(this.bigDeal(p.t + 600));
  }
  get hall() { return HALLS[this.p.hall]; }
  get W() { return this.hall[0]; }
  get H() { return this.hall[1]; }
  /** Часы завода, секунды. */
  get t() { return this.t0 + this.tick * TICK; }
  /** Сейчас с точностью до кадра: по этому времени груз плавно едет на экране. */
  get now() { return this.tick * TICK + this.ahead; }
  meter(kind: string, item: string) { const k = kind + item; let m = this.meters.get(k); if (!m) this.meters.set(k, m = new Meter()); return m; }
  rate(kind: 'made' | 'used' | 'sold' | 'bought', item: string) { return this.meters.get(kind + item)?.at(this.t) ?? 0; }

  // ------------------------------------------------------------ ход времени
  /** Прошло sec секунд. */
  run(sec: number) {
    this.fresh(); if (this.p.owe > 0) { this.p.owe = Math.min(SHIFT, this.p.owe + sec); this.night.go(6); return; }
    this.ahead += sec; for (let n = 0; this.ahead >= TICK && n < 40; n++) { this.ahead -= TICK; this.step(); } if (this.ahead > 5) { this.p.owe += this.ahead; this.ahead = 0; }
  }
  /** Один шаг: станки работают и отдают готовое, люки и ящики сыплют, дроны летят, ленты едут. */
  step() {
    const t = ++this.tick;
    for (const n of this.makers) n.tick();
    for (const n of this.others) n.tick();
    this.fleet.tick();
    this.net.step(t, !(t & 1));
    if (!(t & 3)) for (const u of this.strict) u.met = this.holds(u);
    if (!(t & 7)) this.second();
  }
  /** Раз в секунду: грузовики, энергия, запасы. */
  private second() {
    const { p } = this;
    if (p.way.length) { for (const q of p.way) if (--q[2] <= 0) p.raw[q[0]] = (p.raw[q[0]] ?? 0) + q[1]; p.way = p.way.filter(q => q[2] > 0); }
    this.power(); this.fleet.second();
  }
  /** Работает ли предмет: включён и условие выполнено. */
  runs(u: Unit) { return !u.off && (!u.when || u.met); }
  private holds(u: Unit) { const w = u.when!, n = this.count(IDS.get(w.item) ?? 0); return w.op === '<' ? n < w.n : n > w.n; }
  /** Энергия общая на весь завод. Не хватает - все станки работают медленнее. */
  private power() {
    let give = this.hall[4], need = 0;
    for (const m of this.makers) if (m.busy) need += Works.uses(m.u); for (const n of this.ports) need += Works.uses(n.u); for (const n of this.others) if (n instanceof Steam) { n.wanted = need > give + 1e-9; if (n.burning) give += n.u.kind.gives! * BOOST[n.u.lvl]; }          // топливо жжём, только когда своей энергии цеха не хватает
    this.supply = give; this.need += (need - this.need) * (need > this.need ? .6 : .2); this.ratio = need > give ? give / need : 1;
  }
  /** Сколько энергии берёт станок. Быстрый берёт больше. */
  static uses(u: Unit) { return u.kind.power && !u.off ? u.kind.power * (1 + u.lvl * .5) : 0; }

  // ------------------------------------------------------------ склад и закупка
  private asks: { at: number; turn: number; of: Map<string, number> } | null = null;
  /** Что завод просит у фермы и сколько мест этого ждёт: люки, станки, которых кормят дроны, и всё, из чего делаются «Запасы». */
  wants(): Map<string, number> {
    const old = this.asks; if (old && old.turn === this.turn && this.t >= old.at && this.t < old.at + 2) return old.of; const of = new Map<string, number>(), lvl = this.s.level ?? 1, seen = new Set<number>(), add = (key: string, n: number) => { if (grown(key)) of.set(key, (of.get(key) ?? 0) + n); };
    for (const u of this.units) if (!u.off) { if (u.id === 'out' && u.set || u.node instanceof Box && u.bot === 2 && u.set) add(u.set, 1); else if (u.make && u.bot & 1) for (const k of Object.keys(u.make.need)) add(k, 1); }
    const dig = (k: number) => { if (seen.has(k)) return; seen.add(k); if (RAW[k]) { add(KEYS[k], .5); return; } const l = this.ways(k), j = l.find(q => q.need.every(([a]) => farmLevel(KEYS[a]) <= lvl)) ?? l[0]; for (const [a] of j?.need ?? []) dig(a); };
    for (const g of this.p.goals) if (!g.off) dig(IDS.get(g.item)!); this.asks = { at: this.t, turn: this.turn, of }; return of;
  }
  /** Что растёт на ферме, то завод берёт только своё, а чего на ней нет, то заказывает. Игрок может решить иначе. */
  rule(key: string): [own: number, buy: number, leave: number] { return this.p.rules[key] ?? (grown(key) ? [1, 0, -1] : [1, 1, -1]); }
  setRule(key: string, own: boolean, buy: boolean, leave: number) { this.p.rules[key] = [+own, +buy, leave < 0 ? -1 : Math.floor(leave) || 0]; if (own && buy !== grown(key) && leave < 0) delete this.p.rules[key]; this.left.clear(); }
  private left = new Map<string, number>();
  /** Сколько урожаев остаётся ферме. Игрок не сказал сам - столько, сколько сейчас просят соседи. */
  leave(key: string): number {
    const r = this.rule(key)[2]; if (r >= 0) return r;
    let q = this.left.get(key); if (q !== undefined) return q; q = 0;
    for (const o of this.s.orders ?? []) if (o.item === key) q += o.n;
    this.left.set(key, q); return q;
  }
  /** Сырьё ли это по номеру груза. */
  raw(k: number) { return RAW[k]; }
  /** Сколько урожаев завод может открыть. */
  spare(key: string) { return key[0] === '%' || !this.rule(key)[0] ? 0 : Math.max(0, (this.s.items[key] ?? 0) - this.leave(key)); }
  /** Сколько штук лежит: сырьё на полке завода, готовое на общем складе. */
  shelf(k: number): number { return (RAW[k] ? this.p.raw : this.s.items)[KEYS[k]] ?? 0; }
  /** Сколько из этого не придержано для запасов. */
  free(k: number) { return Math.max(0, this.shelf(k) - Math.max(this.fleet.held.get(k) ?? 0, this.fleet.keeps.get(k) ?? 0)); }
  /** Сколько штук груза у завода под рукой вместе с урожаем, который ферма разрешила брать. */
  count(k: number): number { return !k ? 0 : this.shelf(k) + (RAW[k] ? this.spare(KEYS[k]) * pieces(KEYS[k]) : 0); }
  stock(item: string) { return this.count(IDS.get(item) ?? 0); }
  /** Сколько уже едет. */
  coming(key: string) { let n = 0; for (const q of this.p.way) if (q[0] === key) n += q[1]; return n; }
  /** Открывает урожаи: они высыпаются на полку завода штуками. */
  open(key: string, boxes: number) { const n = Math.min(boxes, this.spare(key)); if (n < 1) return; this.s.items[key] -= n; this.p.raw[key] = (this.p.raw[key] ?? 0) + n * pieces(key); }
  /** Снимает со склада ровно столько: набор для станка. */
  pull(k: number, n: number) { const key = KEYS[k], box = RAW[k] ? this.p.raw : this.s.items, q = (box[key] ?? 0) - n; if (q > 0) box[key] = q; else delete box[key]; }
  /** Берёт со склада до n штук. all - и то, что придержано для запасов. */
  fetch(k: number, n: number, all = false): number {
    const key = KEYS[k], have = () => all ? this.shelf(k) : this.free(k);
    if (RAW[k] && have() < n) this.open(key, Math.ceil((n - have()) / pieces(key)));
    const q = Math.min(n, have()); if (q > 0) this.pull(k, q); return Math.max(0, q);
  }
  /** То же, но если запас кончается, грузовик привезёт ещё. */
  draw(k: number, n: number, all = false): number { const q = this.fetch(k, n, all); if (q) this.meter('drawn', KEYS[k]).add(this.t, q); this.thirst.set(k, (this.thirst.get(k) ?? 0) + n - q); return q; }
  /** Сколько сырья на полке оставлено люкам: пока они его берут, план этого не трогает. */
  float(k: number) { const r = this.meters.get('drawn' + KEYS[k])?.at(this.t) ?? 0; return RAW[k] && (r > .5 || this.thirst.has(k)) ? Math.max(LOAD, Math.ceil(r / 60 * TRIP * 2.2)) : 0; }
  /** Что берут люки и сколько штук им не досталось с прошлого списка покупок. */
  private thirst = new Map<number, number>(); private askedAt = 0; private truckAt = 0;
  /** Не хватило монет на закупку: сколько нужно. */
  short = 0;
  /** Записывает в список покупок то, чего нет в своём урожае. */
  lack(buy: Map<number, number>, k: number, n: number) { const key = KEYS[k]; if (!RAW[k]) return; const own = Math.min(this.spare(key), Math.ceil(n / pieces(key))); if (own > 0) { this.open(key, own); n -= own * pieces(key); } n -= this.coming(key); if (n > 0 && buyable(key) && this.rule(key)[1]) buy.set(k, Math.max(buy.get(k) ?? 0, n)); }
  /** Один список покупок на весь завод: что нужно запасам, люкам, дронам. Всё едет одним грузовиком. Сырьё для люков идёт первым: их линии зарабатывают, и на эти монеты живёт всё остальное. */
  shop(buy: Map<number, number>) {
    const first = new Map<number, number>(), more = new Map<number, number>(), span = Math.max(1, this.tick - this.askedAt); this.askedAt = this.tick;          // more - сверх обычного: чтобы досталось сразу всем люкам большого цеха
    for (const [k, dry] of this.thirst) {                                                // люки держат запас: чем быстрее уходит, тем больше
      const key = KEYS[k]; if (!RAW[k] || !buyable(key)) continue;
      const pace = this.meter('drawn', key).at(this.t) / 60, lean = Math.max(LOAD, Math.ceil(pace * TRIP * (dry ? 4.4 : 2.2))), want = Math.max(lean, Math.ceil(dry / span * SIP)), have = () => this.free(k) + this.coming(key); if (have() >= want / 2) continue;
      this.open(key, Math.ceil((want - have()) / pieces(key))); if (!this.rule(key)[1] || have() >= want / 2) continue; const n = Math.max(0, lean - have()); if (n) first.set(k, n); if (want - have() > n) more.set(k, want - have() - n);          // сначала свой урожай, и только потом грузовик
    }
    this.thirst.clear(); this.left.clear(); if (this.tick < this.truckAt) return;
    this.short = 0; if (!buy.size && !first.size && !more.size) return;
    const cash = this.s.gold - this.p.keep, cost = (l: [number, number][]) => l.reduce((n, [k, q]) => n + q * pieceCost(KEYS[k]), 0);
    const rows = (m: Map<number, number>) => [...m].map(([k, n]) => [k, Math.ceil(n)] as [number, number]), even = (l: [number, number][]) => l.map(([k, n]) => [k, Math.max(Math.ceil(n / 6) * 6, pieceCost(KEYS[k]) <= 3 ? LOAD : 0)] as [number, number]);
    /** На всё монет не хватает: каждому товару поровну от того, сколько его нужно, иначе линия осталась бы без одного из них. */
    const share = (l: [number, number][], gold: number) => { const c = cost(l); if (c <= gold) return l; let left = Math.max(0, gold); const part = left / c, r = l.map(([k, n]) => { const q = Math.floor(n * part); left -= q * pieceCost(KEYS[k]); return [k, q] as [number, number]; }); r.forEach((q, i) => { if (q[1] < l[i][1] && left >= pieceCost(KEYS[q[0]])) { q[1]++; left -= pieceCost(KEYS[q[0]]); } }); return r; };
    let a = even(rows(first)), b = even(rows(buy)); if (cost(a) + cost(b) > Math.max(0, cash) / 4) { a = rows(first); b = rows(buy); }          // монет мало: ровно столько, сколько нужно
    // люку не хватило даже на штуку: сначала копим на неё, а запасы подождут
    if (cost(a) + cost(b) > cash) { this.short = Math.ceil(cost(a) + cost(b)); a = share(a, cash); b = a.some(q => !q[1]) ? [] : share(b, cash - cost(a)); } else a.push(...share(rows(more), cash / 4 - cost(a) - cost(b)));
    const all = new Map<number, number>(); for (const [k, n] of [...a, ...b]) if (n > 0) all.set(k, (all.get(k) ?? 0) + n); const load = [...all]; if (!load.length) return;
    const gold = Math.ceil(cost(load) - 1e-9); this.truckAt = this.tick + GAP / TICK; this.s.gold -= gold;
    for (const [k, n] of load) { const key = KEYS[k]; this.p.way.push([key, n, TRIP]); this.sums.bought[k] += n; this.meter('bought', key).add(this.t, n); }
    this.on({ t: 'truck', list: load.map(([k, n]) => [KEYS[k], n]), gold });
  }
  /** Кладёт на склад: сырьё на полку завода, а то, что завод сделал, на общий склад фермы. Другого пути обратно нет, поэтому покупное никогда не станет урожаем. */
  stow(k: number, n: number, _u?: Unit) { if (!k || n < 1) return; const key = KEYS[k], box = RAW[k] ? this.p.raw : this.s.items; box[key] = (box[key] ?? 0) + n; }
  /** Рецепты, по которым завод уже умеет это делать. */
  ways(k: number): Job[] { return (WAYS.get(k) ?? []).filter(j => j.make.lvl <= this.p.lvl); }

  // ------------------------------------------------------------ чего хотят от завода
  /** Держать на складе n штук. Такая строка уже есть - поднимает её до n. null - строк слишком много. */
  want(item: string, n: number, o: Partial<Goal> = {}): Goal | null { const { goals } = this.p, old = goals.find(g => g.item === item && g.once === undefined); if (old) { old.n = Math.max(old.n, n); delete old.off; return Object.assign(old, o); } if (goals.length >= GOALS) return null; const g: Goal = { item, n, ...o }; goals.push(g); return g; }
  /** Сделать ещё n штук под заказ: такие строки идут раньше запасов. Сюда обращаются «Заказы», и сюда же обратится ресторан: гость сказал, чего хочет, завод приготовил и положил на склад. */
  ask(item: string, n: number): Goal | null { const { goals } = this.p, old = goals.find(g => g.item === item && g.once !== undefined); if (old) { old.once! += n; old.n += n; delete old.off; return old; } if (goals.length >= GOALS) return null; const g: Goal = { item, n, once: n }; goals.unshift(g); return g; }

  // ------------------------------------------------------------ рынок: чем больше одного товара везут, тем ниже его цена, но дешевле сырья не бывает никогда
  private good(k: number): Good | null { const key = KEYS[k]; return key[0] === '%' ? GOODS[key.slice(1)] : null; }
  /** Сколько штук этого товара недавно привезли: понемногу забывается. */
  glut(k: number, t = this.t): number { const q = this.p.glut[KEYS[k].slice(1)]; return q ? q[0] * Math.exp(Math.min(0, q[1] - t) / FORGET) : 0; }
  /** Какую часть прибыли сейчас платят, 0..1. */
  mood(k: number): number { const g = this.good(k); return g?.gain ? 1 / (1 + this.glut(k) / g.depth) : 0; }
  /** Почём возьмут следующую штуку. */
  price(k: number): number { const key = KEYS[k], g = this.good(k); if (!g || key in SUPPLY) return itemPrice(key) / pieces(key); return g.cost + g.gain * this.mood(k); }
  /** Во что обходится штука, если всё сырьё купить. */
  cost(k: number) { return pieceCost(KEYS[k]); }
  /** Сколько штук с начала игры сделано, потрачено, продано и куплено, и на сколько монет продано. */
  sums = { made: new Float64Array(KEYS.length), used: new Float64Array(KEYS.length), sold: new Float64Array(KEYS.length), bought: new Float64Array(KEYS.length) }; takings = 0;
  sell(u: Unit, k: number) {
    const gold = this.price(k), key = KEYS[k]; this.p.glut[key.slice(1)] = [this.glut(k) + 1, this.t];
    this.sums.sold[k]++; this.takings += gold; this.gain(gold); this.income.add(this.t, gold); this.spent.add(this.t, this.good(k)?.cost ?? 0); this.meter('sold', key).add(this.t); this.on({ t: 'sold', u, item: key, gold });
  }
  /** Сколько монет дадут, если продавать по pace штук в секунду sec секунд подряд. Цена за это время сама придёт к своему уровню. */
  earn(k: number, pace: number, sec: number): number {
    const g = this.good(k)!, even = pace * FORGET, was = this.glut(k); let gold = 0; const parts = 24;
    for (let i = 0; i < parts; i++) { const at = (i + .5) / parts * sec, s = even + (was - even) * Math.exp(-at / FORGET); gold += pace * sec / parts * (g.cost + g.gain / (1 + s / g.depth)); }
    return gold;
  }
  /** И насколько рынок за это время насытится. */
  sate(k: number, pace: number, sec: number) { const even = pace * FORGET; this.p.glut[KEYS[k].slice(1)] = [even + (this.glut(k) - even) * Math.exp(-sec / FORGET), this.t + sec]; }
  /** Сколько дадут на складе фермы за n штук: половину того, что у ворот. Рынок один, поэтому цена падает так же. */
  resale(k: number, n: number): number { const g = this.good(k); if (!g?.gain) return 0; const was = this.glut(k); return Math.floor((g.cost * n + g.gain * g.depth * Math.log((g.depth + was + n) / (g.depth + was))) / 2 + 1e-9); }
  /** Продаёт их и насыщает рынок. */
  resell(k: number, n: number): number { const gold = this.resale(k, n); if (this.good(k)?.gain) this.p.glut[KEYS[k].slice(1)] = [this.glut(k) + n, this.t]; return gold; }
  gain(gold: number) { this.p.purse += gold; const all = Math.floor(this.p.purse); this.p.purse -= all; this.s.gold += all; }
  /** Прибавляет или убавляет на складе: так завод доживает ночь. */
  put(k: number, n: number) { const key = KEYS[k], box = RAW[k] ? this.p.raw : this.s.items, q = Math.max(0, Math.round((box[key] ?? 0) + n)); if (q) box[key] = q; else delete box[key]; }

  // ------------------------------------------------------------ что сделано
  produced(u: Unit, k: number, n: number) {
    const key = KEYS[k]; this.sums.made[k] += n; this.meter('made', key).add(this.t, n); if (key[0] !== '%') return;
    const { made } = this.p, id = key.slice(1), first = !made[id]; made[id] = (made[id] ?? 0) + n; if (first) this.on({ t: 'new', item: key, u });
  }
  spentOn(k: number, n: number) { this.sums.used[k] += n; this.meter('used', KEYS[k]).add(this.t, n); }
  /** Опыт завода: за изделия своего уровня много, за простые мало. */
  learn(m: Make) { this.study(m.lvl >= this.p.lvl - 1 ? m.lvl : m.lvl / 4); }
  /** Без игрока завод учится впятеро медленнее: новое интереснее открывать самому. */
  lazy = false; learnt = 0;
  study(xp: number) {
    const { p } = this; if (p.lvl >= TOP) return;
    this.learnt += xp; p.xp += this.lazy ? xp / 5 : xp;
    while (p.lvl < TOP && p.xp >= NEED[p.lvl - 1]) { p.xp -= NEED[p.lvl - 1]; p.lvl++; this.on({ t: 'level', lvl: p.lvl }); }
  }

  // ------------------------------------------------------------ что где стоит
  at(x: number, y: number): Unit | undefined { return x < 0 || y < 0 || x >= this.W || y >= this.H ? undefined : this.grid[y * this.W + x]; }
  private mark(u: Unit, on: boolean) { for (const [x, y] of cells(u.id, u.x, u.y, u.rot, u.num)) { const i = y * this.W + x; if (on) this.grid[i] = u; else if (this.grid[i] === u) this.grid[i] = undefined; } }
  /** Поведение предмета. */
  private mind(u: Unit): Node { const n = this.brain(u); n.wish(); return n; }
  private brain(u: Unit): Node { return u.track ? new Track(this, u) : u.maker ? new Maker(this, u) : u.id === 'out' ? new Out(this, u) : u.id === 'in' ? new In(this, u) : u.id === 'ship' ? new Ship(this, u) : u.id === 'steam' ? new Steam(this, u) : u.id === 'port' ? new Port(this, u) : new Box(this, u); }
  /** Ставит предмет из сохранения вместе с тем, что в нём лежит. */
  private settle(r: Row) {
    const bag = r[5] ?? '';
    if (r[0] === 'belt' || r[0] === 'fast') { const run = spread([r]).map(q => new Unit(q)), rows = bag.split('|').map(q => unroll(q, run.length * 2)); run.forEach((u, i) => { u.num = 0; const t = new Track(this, u); u.node = t; if (bag) t.cargo = [0, 1].flatMap(l => [rows[l]?.[i * 2] ?? 0, rows[l]?.[i * 2 + 1] ?? 0]); this.units.push(u); this.mark(u, true); }); return; }
    const u = new Unit(r); u.node = this.mind(u);
    if (u.node instanceof Track) { if (bag) { const n = u.id === 'bridge' ? u.num + 1 : 1, rows = bag.split('|').map(q => unroll(q, n * 2)), out: number[] = []; for (let h = 0; h < (u.id === 'cross' ? 2 : 1); h++) for (let i = 0; i < n; i++) for (let l = 0; l < 2; l++) out.push(rows[h * 2 + l]?.[i * 2] ?? 0, rows[h * 2 + l]?.[i * 2 + 1] ?? 0); u.node.cargo = out; } } else if (bag) u.node.load(bag);
    this.units.push(u); this.mark(u, true);
  }
  /** Клетки сети под предметом. У перекрёстка их две: поперёк и вдоль. */
  private tiles(u: Unit): Tile[] {
    const { x, y, rot } = u, base = { rot, of: u };
    if (u.belt) return [{ ...base, x, y, slow: u.id === 'belt', kind: 'belt', part: 0 }];
    if (u.id === 'router') return [{ ...base, x, y, slow: false, kind: 'router', part: 0 }];
    if (u.id === 'cross') return [0, 1].map(p => ({ ...base, rot: crossed(rot, p), x, y, slow: false, kind: 'cross', part: p }));
    return Array.from({ length: u.num + 1 }, (_, i) => ({ ...base, x: x + DX[rot] * i, y: y + DY[rot] * i, slow: false, kind: i ? i === u.num ? 'rise' : 'dark' : 'dive', part: i }));
  }
  /** Собрана ли сеть после последней правки. */
  get settled() { return !this.stale; }
  /** Собирает сеть лент заново, если что-то переставили. Груз остаётся на своих местах. */
  fresh() {
    if (!this.stale) return;
    this.stale = false; this.turn++;
    const old = this.net, tiles: Tile[] = [], was: [Track, number, number][] = [];
    this.makers = []; this.others = []; this.ports = []; this.strict = [];
    for (const u of this.units) {
      const n = u.node; n.wish(); if (u.when) this.strict.push(u);
      if (n instanceof Track) { const add = this.tiles(u); was.push([n, n.first, n.count]); n.first = tiles.length; n.count = add.length; for (const t of add) tiles.push(t); }
      else if (n instanceof Maker) this.makers.push(n); else if (n instanceof Port) this.ports.push(n); else if (!(n instanceof In)) this.others.push(n);
    }
    const net = this.net = new Net(tiles, (x, y) => { const n = this.at(x, y)?.node; return n && !(n instanceof Track) ? n : null; }, t => { const u = t.of as Unit; return { mode: u.num, only: IDS.get(u.set) ?? 0 }; });
    const to = new Int32Array(old.n).fill(-1); for (const [n, first, count] of was) if (first >= 0) for (let i = 0; i < Math.min(count, n.count); i++) to[first + i] = n.first + i;
    for (let q = 0; q < old.n; q++) for (let s = 0; s < 4; s++) {
      const a = q * 4 + s, k = old.item[a]; if (!k) continue; let b = to[q] < 0 ? -1 : to[q] * 4 + s;
      if (b >= 0 && net.skip[b]) b = old.item[a + 1] ? -1 : b + 1;                     // прямая стала поворотом: внутренний ряд короче
      if (b < 0) { this.stow(k, 1); continue; }
      const f = old.from[a]; net.item[b] = k; net.at[b] = old.at[a]; net.from[b] = f >= 0 && to[f >> 2] >= 0 ? to[f >> 2] * 4 + (f & 3) : -1;
    }
    for (const [n] of was) if (n.cargo) { n.cargo.forEach((k, i) => { const s = n.first * 4 + i; if (!k || i >= n.count * 4) return; if (net.skip[s] || net.item[s]) this.stow(k, 1); else { net.item[s] = k; net.at[s] = this.tick; } }); n.cargo = null; }
    const swept = new Map<string, number>(); for (let q = 0; q < net.n; q++) { const { of } = net.want[q]; for (let s = q * 4; s < q * 4 + 4; s++) if (net.item[s] && !of[net.item[s]]) { const key = KEYS[net.item[s]]; swept.set(key, (swept.get(key) ?? 0) + 1); this.stow(net.item[s], 1); net.item[s] = 0; } } if (swept.size) this.on({ t: 'swept', list: [...swept] });          // дальше этот груз никому не нужен: пусть лежит на складе, а не стоит поперёк ленты
    for (const u of this.units) u.node.link(); for (const u of this.strict) u.met = this.holds(u);
    const deals: [number, number][] = []; for (const u of this.units) for (const e of u.node.exits) if (e.tile >= 0) for (const k of u.node.deals()) if (e.want.of[k] || u.node instanceof Box) deals.push([e.tile, k]); net.blend(deals);
    this.fleet.link(this.ports); this.power();
  }

  // ------------------------------------------------------------ стройка. Пустая строка - получилось, иначе причина отказа
  private past: Step[] = []; private next: Step[] = []; private step_: Step | null = null; private group = 0;
  /** Одно действие игрока: отменяется разом. */
  private act(fn: () => void) {
    const own = !this.step_; if (own) this.step_ = { gold: 0, ops: [] };
    fn(); this.stale = true; this.turn++;
    if (own && !this.group) this.close();
  }
  private close() { const s = this.step_; this.step_ = null; if (s?.ops.length) { this.past.push(s); if (this.past.length > 100) this.past.shift(); this.next = []; } }
  /** Несколько правок подряд, например протянутый снос, отменяются разом. */
  batch(on: boolean) { if (on === !!this.group) return; this.group = +on; if (on) this.step_ = { gold: 0, ops: [] }; else this.close(); }
  private pay(gold: number) { this.s.gold -= gold; this.step_!.gold += gold; }
  /** Подарок вернулся в палитру или его достали оттуда. */
  private gift(id: string, n: number) { const q = (this.p.gifts[id] ?? 0) + n; if (q > 0) this.p.gifts[id] = q; else delete this.p.gifts[id]; }
  private add(u: Unit) { u.gone = false; if (u.gift) this.gift(u.id, -1); this.units.push(u); this.mark(u, true); this.step_!.ops.push({ k: 'put', u }); }
  private drop(u: Unit) { for (const [k, n] of u.node.spill()) this.stow(k, n); const i = this.units.indexOf(u); if (i >= 0) this.units.splice(i, 1); this.mark(u, false); if (u.node instanceof Track) u.node.first = -1; u.gone = true; if (u.gift) this.gift(u.id, 1); this.step_!.ops.push({ k: 'cut', u }); }
  private dress(u: Unit, l: Look) {
    const a = look(u), set = u.set !== (l.opts.s ?? '') || (u.bot === 3) !== (l.opts.b === 3); if (set || a.id !== l.id && !(u.track && kin(a.id) === kin(l.id))) for (const [k, n] of u.node.spill()) this.stow(k, n);          // ленту ускорили: груз едет дальше
    u.id = l.id; u.x = l.x; u.y = l.y; u.rot = l.rot; u.tune(l.opts);
    if (a.opts.g && (!l.opts.g || a.id !== l.id)) this.gift(a.id, 1); if (l.opts.g && (!a.opts.g || a.id !== l.id)) this.gift(l.id, -1);
    if (a.id !== l.id && (u.maker || kin(a.id) !== kin(l.id))) u.node = this.mind(u); else if (set && u.node instanceof Maker) u.node.adopt(JOBS[u.set] ?? null);
    u.node.wish();
  }
  private set(u: Unit, l: Look) { const a = look(u); this.mark(u, false); this.dress(u, l); this.mark(u, true); this.step_!.ops.push({ k: 'set', u, a, b: look(u) }); }

  /** Сколько вернётся за предмет: цена и все улучшения, а у подарка только улучшения. */
  static worth(u: { id: string; lvl: number; gift?: boolean }) { let n = u.gift ? 0 : 1; for (let i = 0; i < u.lvl; i++) n += UPGRADE[i]; return Math.round(MACHINES[u.id].cost * n); }
  /** Предмет, на место которого встанет новый: лента или развилка вместо ленты, станок вместо станка. */
  under(id: string, x: number, y: number): Unit | undefined { const u = this.at(x, y); return u && kin(u.id) === kin(id) && u.x === x && u.y === y && id !== 'bridge' ? u : undefined; }
  /** Большой предмет можно поставить прямо на ленту: клетки под ним уберутся, и он сам встанет в линию. Дронопорту ленты ни к чему, он бы их только порвал. */
  below(id: string, x: number, y: number, rot: number): Unit[] { return MACHINES[id].size[0] < 2 || id === 'port' ? [] : cells(id, x, y, rot).map(([a, b]) => this.at(a, b)).filter((u): u is Unit => !!u && u.track && u.id !== 'bridge'); }
  /** Свободны ли клетки под предмет. */
  vacant(id: string, x: number, y: number, rot: number, num = 0, skip?: (u: Unit) => boolean): boolean { for (const [a, b] of cells(id, x, y, rot, num)) { if (a < 0 || b < 0 || a >= this.W || b >= this.H) return false; const u = this.at(a, b); if (u && !skip?.(u)) return false; } return true; }
  /** Почему это нельзя поставить сюда. */
  cannot(id: string, x: number, y: number, rot = 0, num = 0): string {
    const m = MACHINES[id], old = this.under(id, x, y);
    if (m.lvl > this.p.lvl) return `${m.name}: откроется на ${m.lvl} уровне завода`;
    if (this.units.length >= CROWD) return 'Завод заполнен, больше не поместится';
    const low = this.below(id, x, y, rot); if (!this.vacant(id, x, y, rot, num, u => u === old || low.includes(u))) return 'Сюда не поставить';
    return old?.id === id || this.p.gifts[id] > 0 || this.s.gold + (old ? Works.worth(old) : 0) + low.reduce((n, u) => n + Works.worth(u), 0) >= m.cost ? '' : 'Не хватает монет';
  }
  /** Ставит предмет. Поверх такого же только поворачивает или заменяет, а груз остаётся. */
  place(id: string, x: number, y: number, rot: number, opts: Opts = {}): string {
    const no = this.cannot(id, x, y, rot, opts.n), old = this.under(id, x, y); if (no) return no; if (id === 'cross' && old?.belt) rot = old.rot & 1 ? crossing(crossed(rot, 0), old.rot) : crossing(old.rot, crossed(rot, 1));          // прежняя лента едет, как ехала
    if (old && old.id === id && old.rot === rot && alike(old.opts(), opts)) return '';
    this.act(() => {
      if (old) { const same = old.id === id, gift = !same && this.p.gifts[id] > 0; if (!same) this.pay((gift ? 0 : MACHINES[id].cost) - Works.worth(old)); this.set(old, { id, x, y, rot, opts: same ? { ...old.opts(), ...opts, l: old.lvl, g: +old.gift } : { ...(kin(id) === 'make' || old.track ? {} : old.opts()), ...opts, l: 0, g: +gift } }); return; }
      for (const u of this.below(id, x, y, rot)) { this.pay(-Works.worth(u)); this.drop(u); }
      const gift = this.p.gifts[id] > 0; if (!gift) this.pay(MACHINES[id].cost); const u = new Unit([id, x, y, rot, { ...opts, l: 0, g: +gift }]); u.node = this.mind(u); this.add(u);
    });
    return '';
  }
  /** Сколько стоит построить всё из списка: замена на месте стоит только разницу. cut - что перед этим разберут, монеты за него вернутся. skip - эти предметы уедут, их место пустое. */
  bill(rows: Row[], cut: Unit[] = [], skip?: Set<Unit>) {
    let n = 0; const left = { ...this.p.gifts }, off = new Set(cut), laid = new Map<number, { id: string; cost: number; gift: boolean }>(); for (const u of cut) { n -= Works.worth(u); if (u.gift) left[u.id] = (left[u.id] ?? 0) + 1; }
    for (const r of rows) {
      const k = r[2] * 4096 + r[1], had = laid.get(k), u = had ? undefined : this.under(r[0], r[1], r[2]), old = had ?? (u && !off.has(u) && !skip?.has(u) ? { id: u.id, cost: Works.worth(u), gift: u.gift } : undefined); if (old?.id === r[0]) continue;
      if (old) { n -= old.cost; if (old.gift) left[old.id] = (left[old.id] ?? 0) + 1; } const gift = left[r[0]] > 0, cost = gift ? 0 : MACHINES[r[0]].cost; if (gift) left[r[0]]--; n += cost; laid.set(k, { id: r[0], cost, gift });
    }
    return n;
  }
  /** Почему нельзя построить список целиком. */
  fails(rows: Row[]): string {
    const late = rows.reduce((q, r) => Math.max(q, MACHINES[r[0]].lvl, r[4] && MAKES[r[4].s ?? '']?.lvl || 1), 1); if (late > this.p.lvl) return `Откроется на ${late} уровне завода`;
    if (this.units.length + rows.length > CROWD) return 'Завод заполнен, больше не поместится';
    const taken = new Set<number>(); for (const r of rows) for (const [x, y] of cells(r[0], r[1], r[2], r[3] ?? 0, r[4] ? r[4].n : 0)) { const i = y * 4096 + x; if (taken.has(i)) return 'Здесь не хватает места'; taken.add(i); }
    for (const r of rows) { const old = this.under(r[0], r[1], r[2]), low = rows.length > 1 ? [] : this.below(r[0], r[1], r[2], r[3] ?? 0); if (!this.vacant(r[0], r[1], r[2], r[3] ?? 0, r[4] ? r[4].n : 0, u => u === old || low.includes(u))) return 'Здесь не хватает места'; }
    return this.s.gold < this.bill(rows) ? 'Не хватает монет' : '';
  }
  build(rows: Row[]): string { const no = this.fails(rows); if (no) return no; this.act(() => { const loan = 1e9; this.s.gold += loan; for (const r of rows) this.place(r[0], r[1], r[2], r[3] ?? 0, r[4] ? { ...r[4] } : {}); this.s.gold -= loan; }); return ''; }          // цену всего списка уже проверили: по одному монет могло бы не хватить, пока не вернулись за то, что убирается
  /** Разбирает: монеты возвращаются полностью, груз уходит на склад. */
  remove(units: Unit[]): number { const all = units.filter(u => this.units.includes(u)), gold = all.reduce((n, u) => n + Works.worth(u), 0); if (all.length) this.act(() => { for (const u of all) this.drop(u); this.pay(-gold); }); return gold; }
  /** Можно ли сдвинуть всё вместе. spin - на сколько четвертей повернуть вокруг середины. */
  shifted(units: Unit[], dx: number, dy: number, spin = 0): Look[] {
    const x0 = Math.min(...units.map(u => u.x)), y0 = Math.min(...units.map(u => u.y)), w = Math.max(...units.map(u => u.x + u.w)) - x0, h = Math.max(...units.map(u => u.y + u.h)) - y0;
    let rows: Row[] = units.map(u => [u.id, u.x - x0, u.y - y0, u.rot, u.opts()]), a = w, b = h; for (let i = 0; i < (spin & 3); i++) { rows = turnRows(rows, a, b); [a, b] = [b, a]; }
    const sx = x0 + dx + Math.floor((w - a) / 2), sy = y0 + dy + Math.floor((h - b) / 2);
    return rows.map(r => ({ id: r[0], x: r[1] + sx, y: r[2] + sy, rot: r[3] ?? 0, opts: r[4] || {} }));
  }
  /** skip - эти предметы к тому времени уберутся. */
  canShift(units: Unit[], to: Look[], skip?: (u: Unit) => boolean): boolean { const own = new Set(units); return to.every(l => this.vacant(l.id, l.x, l.y, l.rot, l.opts.n, u => own.has(u) || !!skip?.(u))); }
  /** Переносит предметы вместе с настройками и грузом. */
  shift(units: Unit[], dx: number, dy: number, spin = 0, some = false): string {
    let to = this.shifted(units, dx, dy, spin); if (some || units.some(u => u.gone)) { to = to.filter((_, i) => !units[i].gone); units = units.filter(u => !u.gone); if (!units.length) return ''; } if (!this.canShift(units, to)) return 'Сюда не поставить';
    if (!dx && !dy && !(spin & 3)) return '';
    this.act(() => { for (const u of units) this.mark(u, false); units.forEach((u, i) => { const a = look(u); this.dress(u, to[i]); this.step_!.ops.push({ k: 'set', u, a, b: look(u) }); }); for (const u of units) this.mark(u, true); });
    return '';
  }
  turnTo(u: Unit, rot: number): string { if (u.rot === rot) return ''; if (!this.vacant(u.id, u.x, u.y, rot, u.num, q => q === u)) return 'Не повернуть: рядом занято'; this.act(() => this.set(u, { ...look(u), rot })); return ''; }
  /** Разворачивает ленту целиком: каждая клетка смотрит туда, откуда к ней раньше приезжало, поэтому и повороты остаются связаны. */
  flip(line: Unit[]) {
    const own = new Set(line), to = line.map(u => { let from = -1; for (let d = 0; d < 4; d++) { const v = this.at(u.x - DX[d], u.y - DY[d]); if (v?.belt && own.has(v) && v.rot === d && d !== ((u.rot + 2) & 3) && (from < 0 || d === u.rot)) from = d; } return ((from < 0 ? u.rot : from) + 2) & 3; });
    this.act(() => line.forEach((u, i) => this.set(u, { ...look(u), rot: to[i] })));
  }
  /** Настройки. Сменили рецепт или товар - прежний груз уходит на склад. */
  tune(units: Unit | Unit[], o: Partial<Opts>) { const all = (Array.isArray(units) ? units : [units]).filter(u => !alike(u.opts(), o as Opts)); if (all.length) this.act(() => { for (const u of all) { const l = look(u); this.set(u, { ...l, opts: { ...l.opts, ...o } }); } }); }
  upCost(u: Unit) { return u.lvl < 3 && (u.maker || u.kind.group === 'power' || u.id === 'out' || u.id === 'port') ? Math.round(u.kind.cost * UPGRADE[u.lvl]) : 0; }
  upgrade(units: Unit[]): string { const all = units.filter(u => this.upCost(u)), gold = all.reduce((n, u) => n + this.upCost(u), 0); if (!all.length) return 'Быстрее уже некуда'; if (this.s.gold < gold) return 'Не хватает монет'; this.act(() => { for (const u of all) { const l = look(u); this.set(u, { ...l, opts: { ...l.opts, l: u.lvl + 1 } }); } this.pay(gold); }); return ''; }
  /** Забирает всё, что внутри, на склад. */
  empty(units: Unit[]) { this.fresh(); for (const u of units) for (const [k, n] of u.node.spill()) this.stow(k, n); if (units.some(u => u.track)) this.stale = true; }          // лента пересчитает, сколько чего ещё в дороге
  /** Кладёт в станок сырьё со склада, на одну-две партии. Возвращает, чего не хватило. */
  feed(u: Unit): string[] {
    const n = u.node; if (!(n instanceof Maker) || !n.job || n.planned) return [];
    return n.job.need.filter(([k, q], i) => { const lack = n.cap(i) - n.have[i]; if (lack > 0) n.have[i] += this.draw(k, lack); return n.have[i] < q; }).map(q => KEYS[q[0]]);
  }

  // ------------------------------------------------------------ отмена и возврат
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.next.length > 0; }
  private play(s: Step, back: boolean) {
    this.fresh(); const ops = back ? s.ops.slice().reverse() : s.ops, moved = ops.filter(o => o.k === 'set');
    for (const o of moved) this.mark(o.u, false);
    for (const o of ops) {
      if (o.k === 'set') { this.mark(o.u, false); this.dress(o.u, back ? o.a : o.b); continue; }
      if ((o.k === 'put') === back) { for (const [k, n] of o.u.node.spill()) this.stow(k, n); const i = this.units.indexOf(o.u); if (i >= 0) this.units.splice(i, 1); this.mark(o.u, false); if (o.u.node instanceof Track) o.u.node.first = -1; o.u.gone = true; if (o.u.gift) this.gift(o.u.id, 1); } else { o.u.gone = false; if (o.u.gift) this.gift(o.u.id, -1); this.units.push(o.u); this.mark(o.u, true); }
    }
    for (const o of moved) if (this.units.includes(o.u)) this.mark(o.u, true);
    this.s.gold += back ? s.gold : -s.gold; this.stale = true; this.turn++;
  }
  /** Бросает начатое: всё возвращается, как было, и среди отменяемых действий следа не остаётся. */
  abandon() { const s = this.step_; this.step_ = null; this.group = 0; if (s?.ops.length) this.play(s, true); }
  /** Отменяют, пока кнопка мыши ещё нажата: сначала закрываем начатое, а то половина его осталась бы без записи. */
  private settleGroup() { if (this.group) this.batch(false); }
  undo(): string { this.settleGroup(); const s = this.past.at(-1); if (!s) return 'Отменять нечего'; if (this.s.gold + s.gold < 0) return `Не хватает монет, чтобы вернуть как было: нужно ещё ${-this.s.gold - s.gold}`; this.past.pop(); this.play(s, true); this.next.push(s); return ''; }
  redo(): string { this.settleGroup(); const s = this.next.at(-1); if (!s) return 'Возвращать нечего'; if (this.s.gold - s.gold < 0) return 'Не хватает монет'; this.next.pop(); this.play(s, false); this.past.push(s); return ''; }
  expand(): string {
    const h = HALLS[this.p.hall + 1]; if (!h) return 'Больше некуда'; if (this.p.lvl < h[3]) return `Нужен ${h[3]} уровень завода`; if (this.s.gold < h[2]) return 'Не хватает монет';
    this.s.gold -= h[2]; this.p.hall++; this.grid = new Array(this.W * this.H); for (const u of this.units) this.mark(u, true); this.stale = true; this.turn++; return '';
  }

  // ------------------------------------------------------------ чертежи
  /** Всё, что целиком внутри рамки. */
  inside(x0: number, y0: number, x1: number, y1: number): Unit[] { const [a, b] = x0 < x1 ? [x0, x1] : [x1, x0], [c, d] = y0 < y1 ? [y0, y1] : [y1, y0]; return this.units.filter(u => cells(u.id, u.x, u.y, u.rot, u.num).every(([x, y]) => x >= a && x <= b && y >= c && y <= d)); }
  /** Чертёж из предметов: без улучшений и груза, иначе копия стоила бы дешевле, чем за неё вернут. */
  plan(units: Unit[], name = ''): Plan | null {
    if (!units.length) return null; const all = units.flatMap(u => cells(u.id, u.x, u.y, u.rot, u.num)), x = Math.min(...all.map(q => q[0])), y = Math.min(...all.map(q => q[1]));
    return { name, w: Math.max(...all.map(q => q[0])) - x + 1, h: Math.max(...all.map(q => q[1])) - y + 1, rows: units.map(u => { const o = u.opts(); delete o.l; delete o.g; return new Unit([u.id, u.x - x, u.y - y, u.rot, o]).row(); }) };
  }
  static planCost(p: Plan) { return spread(p.rows).reduce((n, r) => n + MACHINES[r[0]].cost, 0); }
  static spin(p: Plan): Plan { return { ...p, w: p.h, h: p.w, rows: turnRows(spread(p.rows), p.w, p.h) }; }
  static laid(p: Plan, x: number, y: number): Row[] { return spread(p.rows).map(r => [r[0], r[1] + x, r[2] + y, r[3] ?? 0, r[4] || 0]); }

  // ------------------------------------------------------------ сохранение
  private rows(): Row[] {
    this.fresh(); const out: Row[] = [], seen = new Set<Unit>(), { net } = this, lane = (first: number, count: number, l: number) => { const a: number[] = []; for (let i = 0; i < count; i++) a.push(net.item[slot(first + i, l, 0)], net.item[slot(first + i, l, 1)]); return a; }, join = (a: number[][]) => { const s = a.map(squeeze); while (s.length && !s[s.length - 1]) s.pop(); return s.join('|'); };
    for (const u of this.units) {
      if (!(u.node instanceof Track)) { out.push(u.row(u.node.bag())); continue; }
      if (seen.has(u)) continue; const { first, count } = u.node;
      if (!u.belt) { out.push(u.row(u.id === 'cross' ? join([lane(first, 1, 0), lane(first, 1, 1), lane(first + 1, 1, 0), lane(first + 1, 1, 1)]) : join([lane(first, count, 0), lane(first, count, 1)]))); continue; }
      const mate = (q: Unit, s: number) => { const v = this.at(q.x + DX[q.rot] * s, q.y + DY[q.rot] * s); return v && v.id === u.id && v.rot === u.rot && v.gift === u.gift && !seen.has(v) ? v : null; };
      let a = u; for (let q = mate(a, -1), n = 0; q && q !== u && n < 399; q = mate(a, -1), n++) a = q;
      const run = [a]; seen.add(a); for (let q = mate(a, 1); q && run.length < 400; q = mate(q, 1)) { run.push(q); seen.add(q); }
      const bag = join([0, 1].map(l => run.flatMap(q => lane((q.node as Track).first, 1, l)))), o: Opts = { ...(run.length > 1 ? { n: run.length } : {}), ...(u.gift ? { g: 1 } : {}) }, some = Object.keys(o).length > 0, r: Row = [u.id, a.x, a.y]; if (u.rot || some || bag) r.push(u.rot); if (some || bag) r.push(some ? o : 0); if (bag) r.push(bag); out.push(r);
    }
    return out;
  }
  /** Груз на дронах в сохранении лежит на полке: сырьё в raw, а готовое в air, откуда вернётся на склад при загрузке. */
  dump(): Plant { this.fresh(); const r2 = (v: number) => Math.round(v * 100) / 100, p = this.p, raw = { ...p.raw }, air: Record<string, number> = {}; for (const [k, n] of this.fleet.cargo()) { const key = KEYS[k], to = RAW[k] ? raw : air; to[key] = (to[key] ?? 0) + n; } return { ...p, raw, ...(Object.keys(air).length ? { air } : {}), t: r2(this.t), owe: r2(p.owe), purse: Math.round(p.purse * 1000) / 1000, xp: r2(p.xp), rows: this.rows(), glut: Object.fromEntries(Object.entries(p.glut).filter(([k]) => this.glut(IDS.get('%' + k)!) > .5).map(([k, [v, at]]) => [k, [r2(v), Math.round(at)]])) as Plant['glut'] }; }

  // ------------------------------------------------------------ заказы соседей: берут больше обычного, но со склада и разом. Просят только то, что ферма уже может вырастить
  private some(top: boolean): Good { const farm = Math.max(5, this.s.level ?? 1), all = Object.values(GOODS).filter(g => g.gain && g.lvl <= this.p.lvl && farmLevel('%' + g.id) <= farm && !['base', 'supply', 'pack'].includes(g.cat)), best = all.filter(g => g.lvl >= this.p.lvl - 1), from = top && best.length ? best : all; return from[Math.floor(this.rnd() * from.length)]; }
  private who() { return D.NEIGHBOURS[Math.floor(this.rnd() * D.NEIGHBOURS.length)]; }
  newDeal(at = 0): Deal {
    const g = this.some(this.rnd() < .7), n = Math.max(4, Math.min(60, Math.round((55 + 48 * this.p.lvl) * (.7 + this.rnd() * .6) / (g.cost + g.gain))));
    return { who: this.who(), item: '%' + g.id, n, gold: Math.ceil(n * (g.cost + g.gain * 2) * 1.1), xp: 4 + g.lvl * 6, ...(at ? { at } : {}) };
  }
  /** Большой заказ: столько, сколько два станка делают минут за восемь. Ради него и стоит строить большой завод. */
  bigDeal(at = 0): Deal {
    const g = this.some(true), m = WAYS.get(IDS.get('%' + g.id)!)![0].make, price = g.cost + g.gain, n = Math.max(30, Math.round(Math.min(m.gives['%' + g.id] / m.sec * 960, 2500 * this.p.lvl / price) / 10) * 10);
    return { who: this.who(), item: '%' + g.id, n, gold: Math.ceil(n * price), xp: 30 + g.lvl * 12, big: 1, ...(at ? { at } : {}) };
  }
  /** Сколько штук этого товара отложено для соседей, которым игрок пообещал сделать: продажа их не трогает. */
  promised(k: number) { let n = 0; for (const d of this.p.deals) if (d.own && d.item === KEYS[k] && !this.wait(d)) n += d.n; return n; }
  /** Сделать для заказа то, чего не хватает, и отложить для него. */
  serve(i: number): boolean { const d = this.p.deals[i], lack = d ? d.n - this.stock(d.item) : 0; if (!d || lack > 0 && !this.ask(d.item, lack)) return false; d.own = 1; return true; }
  /** Через сколько секунд заказ появится. */
  wait(d: Deal) { return Math.max(0, (d.at ?? 0) - this.t); }
  deliver(i: number): Deal | null {
    const d = this.p.deals[i]; if (!d || this.wait(d) > 0 || this.stock(d.item) < d.n) return null;
    if (d.big) this.p.bigs = (this.p.bigs ?? 0) + 1; this.pull(IDS.get(d.item)!, d.n); this.p.deals[i] = d.big ? this.bigDeal(this.t + REST[2]) : this.newDeal(this.t + REST[0]); this.income.add(this.t, d.gold); this.spent.add(this.t, this.cost(IDS.get(d.item)!) * d.n); return d;
  }
  refuse(i: number) { const d = this.p.deals[i], { goals } = this.p, g = d?.own ? goals.find(q => q.item === d.item && q.once !== undefined) : undefined; if (d && !this.wait(d) && g) { const q = Math.min(g.once!, Math.max(0, d.n - this.stock(d.item))); g.once! -= q; g.n -= q; if (g.once! <= 0) goals.splice(goals.indexOf(g), 1); } if (d && !this.wait(d)) this.p.deals[i] = d.big ? this.bigDeal(this.t + REST[2] / 4) : this.newDeal(this.t + REST[1]); }

  /** Игрока не было sec секунд: завод проживёт их сам, понемногу. */
  away(sec: number) { this.p.owe = Math.min(SHIFT, this.p.owe + sec); }
  /** Часы завода ушли вперёд, а на полу всё по-прежнему. */
  leap(sec: number) { this.t0 += sec; }
}
const RAW = KEYS.map(k => k !== '' && isRaw(k)), WAYS = new Map<number, Job[]>(); for (const j of Object.values(JOBS)) for (const [k] of j.gives) WAYS.set(k, [...WAYS.get(k) ?? [], j]);
/** Поворачивает список предметов на четверть по часовой внутри поля w×h. */
export function turnRows(rows: Row[], w: number, h: number): Row[] {
  void w; return rows.map(r => { const u = new Unit(r), x = h - u.y - u.h, y = u.x; return [u.id, x, y, (u.rot + 1) & 3, u.opts()]; });
}
