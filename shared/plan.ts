// План завода и дроны. Игрок пишет «держать 10 супов», а здесь раз в секунду решается, что для этого сделать: рецепт разбирается до сырья, вычитается то, что есть и что уже делается, и свободным станкам раздаётся работа.
// Станок получает работу, только когда на складе лежит полный набор для неё: так две работы никогда не ждут друг друга. Набор привозит один дрон, готовое он же забирает обратно.
import { buyable, farmLevel, pieceCost, pieces } from './data.ts';
import { BOOST, Box, JOBS, KEYS, Maker, Node, Steam, IDS, type Job, type Unit } from './nodes.ts';
import { TICK } from './belts.ts';
import type { Works } from './works.ts';

/** Строка плана: держать на складе n штук. sell - лишнее продавать и делать, пока берут по полной цене. once - сделать один раз, столько осталось. when - только при условии. */
export interface Goal { item: string; n: number; sell?: 1; once?: number; off?: 1; when?: [item: string, op: '<' | '>', n: number] }
/** Почему строка плана стоит или что с ней сейчас. */
export type Note =
  | { t: 'off' } | { t: 'when' } | { t: 'done' } | { t: 'port' } | { t: 'level'; by: string; lvl: number } | { t: 'machines'; list: string[] } | { t: 'zone'; list: Unit[] } | { t: 'shut'; list: Unit[] } | { t: 'raw'; list: string[] } | { t: 'money'; need: number; can: number }
  | { t: 'queue'; by: string } | { t: 'later' } | { t: 'fly' } | { t: 'part'; item: string } | { t: 'truck'; list: string[]; sec: number } | { t: 'make'; n: number; sec: number } | { t: 'market' };
/** Работа для станка: сколько раз повторить рецепт и где сейчас набор: ждёт дрона, летит или уже в станке. */
export interface Task { job: Job; runs: number; goal: Goal | null; at: 'wait' | 'fly' | 'here'; since: number }

/** На столько секунд вперёд план закупает и делает части, и столько примерно длится одна работа. */
const AHEAD = 90, SHIFT = 20;
/** Штук за один полёт, клеток в секунду и сколько секунд дрон грузится. */
export const CARGO = 40, SPEED = 6, PAUSE = .5;
/** Дронов в порту и на сколько клеток вокруг середины они летают. Улучшения прибавляют и то и другое. */
export const DRONES = [5, 8, 12, 16], REACH = [15, 18, 22, 26];
type Load = [number, number][];
export interface Flight { port: Port; to: Unit; kind: 'kit' | 'take' | 'bring' | 'home'; load: Load; ax: number; ay: number; bx: number; by: number; t0: number; t1: number; /** Что показать под дроном, когда он везёт набор. */ show: number; /** Работа, для которой этот набор: станок могли разобрать или сменить ему рецепт, пока дрон летел. */ task?: Task }

export class Port extends Node {
  /** Сколько дронов сейчас в воздухе. */
  out = 0;
  get drones() { return DRONES[this.u.lvl]; }
  get reach() { return REACH[this.u.lvl]; }
  get idle() { return this.u.off ? 0 : Math.max(0, this.drones - this.out); }
  covers(u: Unit) { return Math.max(Math.abs(u.cx - this.u.cx), Math.abs(u.cy - this.u.cy)) <= this.reach; }
}
/** Столько шагов в секунду план тратит на все строки вместе, каждой поровну: иначе верхние забирали бы всё. */
const STEPS = 60000;
const add = (m: Map<number, number>, k: number, n: number) => { const v = (m.get(k) ?? 0) + n; if (v > 1e-9) m.set(k, v); else m.delete(k); };
interface Run { job: Job; goal: Goal; line: number; lot: number; deep: number; ready: boolean }

export class Fleet {
  private w: Works; ports: Port[] = []; flights: Flight[] = [];
  /** Кого обслуживают дроны. */
  private crew: Maker[] = []; private boxes: Box[] = []; private fires: Steam[] = [];
  /** Что план придержал на складе: подача этого не берёт. */
  held = new Map<number, number>();
  /** Сколько чего велено держать на складе: люки берут только то, что сверх этого. */
  keeps = new Map<number, number>();
  /** Сколько этого ждут другие строки плана: продажа столько не трогает. */
  owed = new Map<number, number>();
  /** Каким рецептом делаем то, что можно сделать по-разному. */
  private pick = new Map<number, string>();
  /** Что сейчас с каждой строкой плана. */
  notes = new Map<Goal, Note>(); private selling = new Set<Goal>();
  constructor(w: Works) { this.w = w; }

  /** Станки переставили: кто теперь в чьей зоне. */
  link(ports: Port[]) {
    const { w } = this, near = (u: Unit) => { let best: Port | null = null, d = Infinity; for (const p of ports) if (!p.u.off && p.covers(u)) { const q = Math.hypot(p.u.cx - u.cx, p.u.cy - u.cy); if (q < d) { d = q; best = p; } } return best; };
    this.ports = ports; this.crew = []; this.boxes = []; this.fires = [];
    for (const u of w.units) { const n = u.node; if (n instanceof Maker && (n.auto || u.bot)) { n.port = near(u); this.crew.push(n); } else if (n instanceof Box && u.bot) { n.port = near(u); this.boxes.push(n); } else if (n instanceof Steam && u.bot) { n.port = near(u); this.fires.push(n); } }
    for (const f of this.flights) if (f.port.u.gone) { f.port.out--;                                     // порт разобрали: его дроны садятся, груз на складе, а те, кто их ждал, зовут других
      const n = f.to.node; for (const [k, q] of f.load) w.stow(k, q); if (f.kind === 'home') continue;
      if (n instanceof Maker) { if (f.kind === 'kit' && n.next === f.task) n.next = null; if (f.kind === 'take') n.called = false; if (f.kind === 'bring') n.way.fill(0); } else if (n instanceof Box) { n.called = false; n.way = 0; } else if (n instanceof Steam) n.way = 0;
    }
    this.flights = this.flights.filter(f => !f.port.u.gone);
  }

  // ------------------------------------------------------------ раз в секунду
  second() {
    const { w } = this; this.held.clear(); this.keeps.clear(); this.owed = new Map(); for (const g of w.p.goals) if (g.once === undefined && !g.off) this.keeps.set(IDS.get(g.item)!, g.n); for (const d of w.p.deals) if (d.own && !w.wait(d)) add(this.keeps, IDS.get(d.item)!, d.n);
    const buy = new Map<number, number>();
    if (w.p.goals.length) this.think(buy); else this.notes.clear();
    // дроны приносят сырьё станкам с постоянным рецептом, в ящики и паровым машинам: это тоже надо докупать
    for (const m of this.crew) if (m.port && m.u.bot === 1 && !m.auto && m.job && w.runs(m.u)) m.job.need.forEach(([k], i) => { const lack = m.cap(i) - m.have[i] - m.way[i] - w.free(k); if (lack > 0) w.lack(buy, k, lack); });
    for (const b of this.boxes) if (b.port && b.u.bot === 2 && b.u.set && !b.u.off && w.runs(b.u)) { const k = IDS.get(b.u.set)!, lack = (b.u.num || 50) - (b.have.get(k) ?? 0) - b.way - w.free(k); if (lack > 0) w.lack(buy, k, lack); }
    for (const n of this.fires) if (n.port && n.wanted && n.total + n.way < 3) w.lack(buy, IDS.get('%coal')!, 6);
    w.shop(buy);
  }
  /** Нужно ли по условию строки сейчас что-то делать. */
  private due(g: Goal) { if (!g.when) return true; const [item, op, n] = g.when, q = item === 'gold' ? this.w.s.gold : this.w.stock(item); return op === '<' ? q < n : q > n; }

  private think(buy: Map<number, number>) {
    const { w } = this, { goals } = w.p, used = new Map<number, number>(), due = new Map<number, number>(), open = new Map<number, number>(), purse = Math.max(0, w.s.gold - w.p.keep), can = Math.max(0, purse - Math.min(purse / 2, Math.ceil(w.spent.at(w.t) / 2))); let cash = can;       // люкам тоже нужны монеты: оставляем им на полминуты вперёд, но не больше половины
    this.notes = new Map();
    if (!this.ports.some(p => !p.u.off)) { for (const g of goals) this.notes.set(g, this.idle(g) ?? { t: 'port' }); return; }
    const free = (k: number) => w.shelf(k) - (used.get(k) ?? 0) - w.float(k);
    // что уже едет, делается и летит домой. То, что осталось в станке вне зоны, не считаем: за ним никто не прилетит
    for (const [key, n] of w.p.way) add(due, IDS.get(key)!, n);
    for (const f of this.flights) if (f.kind === 'home') for (const [k, n] of f.load) add(due, k, n);
    const auto = new Map<string, Maker[]>(), fixed = new Map<string, Maker[]>(), put = (m: Map<string, Maker[]>, k: string, v: Maker) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); }, mine = new Map<Goal, number>();
    for (const m of this.crew) {
      if (!m.port) continue; for (const [k, n] of m.shelf) add(due, k, n); if (!m.planned) { if (m.u.bot & 2 && m.job) m.job.gives.forEach(([k], i) => add(due, k, m.out[i])); continue; }
      const count = (j: Job | null, runs: number, g: Goal | null) => { if (j && runs) for (const [k, n] of j.gives) { add(due, k, n * runs); if (g && IDS.get(g.item) === k) mine.set(g, (mine.get(g) ?? 0) + n * runs); } };
      count(m.job, m.todo + +m.busy, this.whose(m)); if (m.next) count(m.next.job, m.next.runs, m.next.goal);
      if (m.port && !m.u.off && w.runs(m.u)) { if (m.auto) put(auto, m.u.id, m); else if (m.job) put(fixed, m.job.make.id, m); }
    }
    const crew = (j: Job) => (auto.get(j.make.by)?.length ?? 0) + (fixed.get(j.make.id)?.length ?? 0), all = new Map(due), runs: Run[] = [];
    for (const d of w.p.deals) if (d.own && !w.wait(d)) { const k = IDS.get(d.item)!, q = Math.min(d.n, Math.max(0, free(k))); if (q > 0) add(used, k, q); }          // отложенное для соседа на части не идёт
    const share = Math.max(800, Math.floor(STEPS / (goals.length * 2)));
    let log: [Map<number, number>, number, number][] = [], steps = 0; const set = (m: Map<number, number>, k: number, d: number) => { log.push([m, k, m.get(k) ?? 0]); m.set(k, (m.get(k) ?? 0) + d); };
    const bill = (j: Job) => j.need.reduce((n, [k, q]) => n + Math.max(0, q - Math.max(0, free(k)) - (w.raw(k) ? Math.max(0, w.spare(KEYS[k]) - (open.get(k) ?? 0)) * pieces(KEYS[k]) : 0)) * pieceCost(KEYS[k]), 0) / j.gives[0][1];
    const choose = (k: number): Job | null => {
      const list = w.ways(k); if (list.length < 2) return list[0] ?? null;
      const old = this.pick.get(k); if (old && JOBS[old].need.every(([q]) => !w.raw(q) || w.rule(KEYS[q])[1]) && crew(JOBS[old]) && list.includes(JOBS[old]) && (bill(JOBS[old]) <= 0 || !list.some(j => crew(j) && bill(j) <= 0))) return JOBS[old];          // пока не нашлось способа сделать это совсем из своего
      const shut = (j: Job) => j.need.some(([k, q]) => w.raw(k) && !w.rule(KEYS[k])[1] && free(k) + (due.get(k) ?? 0) + w.spare(KEYS[k]) * pieces(KEYS[k]) < q), late = (j: Job) => j.need.some(([q]) => farmLevel(KEYS[q]) > (w.s.level ?? 1)), best = list.map(j => [bill(j) + (crew(j) ? 0 : 1e6) + (shut(j) ? late(j) ? 2e5 : 1e5 : 0), j] as const).sort((a, b) => a[0] - b[0])[0][1]; this.pick.set(k, best.make.id); return best;
    };
    let lost = { by: new Set<string>(), raw: new Set<number>(), cost: 0 };
    /** Одна партия со всем, что для неё нужно. Не останавливается на первой беде: игроку надо показать все сразу. */
    const expand = (j: Job, goal: Goal, line: number, lot: number, deep: number) => {
      if (++steps > share) { lost.cost = Infinity; return; }
      if (!crew(j)) lost.by.add(j.make.by);
      let ready = true;
      for (const [k, need] of j.need) {
        let q = need; const a = Math.min(Math.max(0, free(k)), q); if (a > 0) { set(used, k, a); q -= a; } if (q <= 0) continue; ready = false; if (!w.raw(k)) set(this.owed, k, q);
        const take = () => { const b = Math.min(due.get(k) ?? 0, q); if (b > 0) { set(due, k, -b); q -= b; } }; take(); if (q <= 0) continue;
        if (w.raw(k)) {
          const p = pieces(KEYS[k]), boxes = Math.min(w.spare(KEYS[k]) - (open.get(k) ?? 0), Math.ceil(q / p)); if (boxes > 0) { set(open, k, boxes); set(due, k, boxes * p); take(); }
          if (q > 0) { if (!buyable(KEYS[k]) || !w.rule(KEYS[k])[1]) lost.raw.add(k); else { set(buy, k, q); lost.cost += q * pieceCost(KEYS[k]); } }
        } else { const r = choose(k); if (!r) { lost.raw.add(k); continue; } const out = r.gives.find(g => g[0] === k)![1], times = Math.ceil(q / out); for (let i = 0; i < times; i++) expand(r, goal, line, lot, deep + 1); take(); }
      }
      for (const [k, n] of j.gives) set(due, k, n);
      runs.push({ job: j, goal, line, lot, deep, ready });
    };
    const lots = (j: Job, goal: Goal, line: number, n: number) => {
      steps = 0;
      const top = Math.min(n, Math.max(4, Math.ceil(AHEAD * .5 / j.make.sec) * Math.max(1, crew(j))));
      for (let i = 0; i < top; i++) {
        const len = runs.length; log = []; lost = { by: new Set(), raw: new Set(), cost: 0 }; expand(j, goal, line, i, 0);
        if (!lost.by.size && !lost.raw.size && lost.cost <= cash) { cash -= lost.cost; continue; }
        for (let q = log.length - 1; q >= 0; q--) log[q][0].set(log[q][1], log[q][2]); runs.length = len;
        if (!i && lost.cost === Infinity) this.notes.set(goal, { t: 'later' }); else if (!i) { const by = [...lost.by], idle = this.crew.filter(m => by.includes(m.u.id) && m.planned); this.notes.set(goal, by.length ? idle.some(m => m.u.off) ? { t: 'shut', list: idle.filter(m => m.u.off).map(m => m.u) } : idle.some(m => !m.port) ? { t: 'zone', list: idle.filter(m => !m.port).map(m => m.u) } : { t: 'machines', list: by } : lost.raw.size ? { t: 'raw', list: [...lost.raw].map(k => KEYS[k]) } : { t: 'money', need: Math.ceil(lost.cost), can: Math.floor(cash) }); }
        return i;
      }
      return top;
    };
    // сначала всё, что надо держать, сверху вниз, потом то, что на продажу
    goals.forEach((g, line) => {
      const k = IDS.get(g.item)!, stop = this.idle(g); if (stop) { this.notes.set(g, stop); return; }
      const j = choose(k); if (!j) { this.notes.set(g, { t: 'level', by: '', lvl: 0 }); return; }
      const out = j.gives.find(q => q[0] === k)![1], miss = g.once !== undefined ? g.once - (mine.get(g) ?? 0) : g.n - Math.max(0, free(k)) - (due.get(k) ?? 0);
      if (g.once === undefined) { const have = Math.min(g.n, Math.max(0, free(k))); if (have) add(used, k, have); }
      if (miss > 0) lots(j, g, line, Math.ceil(miss / out));
    });
    // на продажу: сначала то, за что сейчас больше дают за минуту работы станка. Когда рынок полон, эта строка отдыхает, пока цена не вернётся
    const trade = goals.map((g, line) => ({ g, line, k: IDS.get(g.item)! })).filter(q => q.g.sell && q.g.once === undefined && !this.idle(q.g) && !this.notes.has(q.g)).map(q => { const j = choose(q.k), out = j?.gives.find(o => o[0] === q.k)?.[1] ?? 1, mood = w.mood(q.k); if (mood > .45) this.selling.add(q.g); if (mood < .3) this.selling.delete(q.g); return { ...q, j, out, pay: j ? out / j.make.sec * (w.price(q.k) - w.cost(q.k)) : 0 }; }).sort((a, b) => b.pay - a.pay);
    for (const { g, line, k, j, out } of trade) {
      if (!j) continue; if (!this.selling.has(g)) { if (w.shelf(k) >= g.n) this.notes.set(g, { t: 'market' }); continue; }
      const ready = w.shelf(k) + (all.get(k) ?? 0) - g.n - w.promised(k), want = Math.max(1, Math.ceil(SHIFT / j.make.sec)) * Math.max(1, crew(j)) * 2 * out; if (ready < want) lots(j, g, line + goals.length, Math.ceil((want - Math.max(0, ready)) / out));
    }
    this.assign(runs, auto, fixed, used);
    for (const [k, n] of open) if (n > 0) w.open(KEYS[k], n);
    this.held = used;
    for (const g of goals) if (!this.notes.has(g)) this.notes.set(g, this.news(g, runs));
  }
  /** Строка стоит не из-за завода: выключена или ждёт условия. */
  private idle(g: Goal): Note | null { return g.off ? { t: 'off' } : !this.due(g) ? { t: 'when' } : null; }

  /** Раздаёт готовые к работе партии станкам. Набор уходит со склада сразу, поэтому украсть его некому. */
  private assign(runs: Run[], auto: Map<string, Maker[]>, fixed: Map<string, Maker[]>, used: Map<number, number>) {
    const { w } = this, groups = new Map<string, { job: Job; goal: Goal; n: number }>();
    runs.sort((a, b) => a.line - b.line || a.lot - b.lot || b.deep - a.deep);
    for (const r of runs) if (r.ready) { const k = r.line + r.job.make.id, g = groups.get(k); if (g) g.n++; else groups.set(k, { job: r.job, goal: r.goal, n: 1 }); }
    for (const g of groups.values()) {
      const { make, need, gives } = g.job, load = Math.max(need.reduce((n, q) => n + q[1], 0), gives.reduce((n, q) => n + q[1], 0));
      const list = [...fixed.get(make.id) ?? [], ...auto.get(make.by) ?? []].filter(m => !m.next && m.rest <= 8 && m.stored < CARGO * 2).sort((a, b) => +(a.rest > 0) - +(b.rest > 0) || +(b.job === g.job) - +(a.job === g.job) || a.away - b.away || a.u.uid - b.u.uid);
      for (let i = 0; i < list.length && g.n > 0; i++) {
        const m = list[i], n = Math.max(1, Math.min(Math.ceil(SHIFT * BOOST[m.u.lvl] / make.sec), Math.floor(CARGO / load), Math.ceil(g.n / (list.length - i)))); g.n -= n;
        for (const [k, q] of need) { w.pull(k, q * n); add(used, k, -q * n); }
        m.next = { job: g.job, runs: n, goal: g.goal, at: 'wait', since: w.tick };
      }
    }
  }
  /** Что происходит со строкой, у которой всё в порядке. */
  private news(g: Goal, runs: Run[]): Note {
    const { w } = this, k = IDS.get(g.item)!; let n = 0, sec = Infinity, fly = false;
    for (const m of this.crew) { if (m.job && (m.busy || m.todo) && m.job.gives.some(q => q[0] === k)) { n += m.job.gives.find(q => q[0] === k)![1] * (m.todo + +m.busy); sec = Math.min(sec, m.rest); } if (m.next?.goal === g && m.next.job.gives.some(q => q[0] === k)) fly = true; }
    if (n) return { t: 'make', n, sec: Math.max(1, Math.ceil(sec)) };
    const lots = runs.filter(r => r.goal === g); if (!lots.length && !fly) return { t: 'done' };
    if (fly) return { t: 'fly' };
    const wait = lots.find(r => r.ready); if (wait) return { t: 'queue', by: wait.job.make.by };
    const part = this.crew.find(m => m.job && (m.busy || m.todo) && (m.goal === g || lots.some(r => r.job.need.some(q => m.job!.gives.some(o => o[0] === q[0]))))); if (part) return { t: 'part', item: KEYS[part.job!.gives[0][0]] };
    const list = w.p.way.map(q => q[0]).filter(key => lots.some(r => r.job.need.some(q => q[0] === IDS.get(key)))); if (list.length) return { t: 'truck', list: [...new Set(list)], sec: Math.max(1, Math.ceil(Math.min(...w.p.way.filter(q => list.includes(q[0])).map(q => q[2])))) };
    return { t: 'fly' };
  }
  /** Для какой строки работает станок. После загрузки он этого не помнит: засчитываем разовой строке с тем же товаром. */
  private whose(m: Maker): Goal | null { return m.goal ?? this.w.p.goals.find(g => g.once !== undefined && !!m.job?.gives.some(([k]) => KEYS[k] === g.item)) ?? null; }
  /** Партия готова: разовые заказы закрываются по мере того, как их делают. */
  made(m: Maker) { if (!m.planned && !(m.u.bot & 2)) return; const g = this.whose(m); if (!g || g.once === undefined || !m.job) return; const q = m.job.gives.find(o => KEYS[o[0]] === g.item); if (!q) return; g.once -= q[1]; if (g.once <= 0) { const { goals } = this.w.p, i = goals.indexOf(g); if (i >= 0) { goals.splice(i, 1); this.w.on({ t: 'goal', item: g.item, n: g.n }); } } }

  // ------------------------------------------------------------ дроны
  tick() {
    const { w } = this;
    if (this.flights.length) { let gone = false; for (const f of this.flights) if (w.tick >= f.t1) { this.arrive(f); if (f.t1 <= w.tick) gone = true; } if (gone) this.flights = this.flights.filter(f => f.t1 > w.tick); }
    if (!(w.tick & 3) && this.ports.length) this.send();
  }
  private fly(port: Port, to: Unit, kind: Flight['kind'], load: Load, show = 0, from: [number, number] = [port.u.cx, port.u.cy], goal: [number, number] = [to.cx, to.cy]): Flight { const { w } = this, far = Math.hypot(goal[0] - from[0], goal[1] - from[1]); return { port, to, kind, load, ax: from[0], ay: from[1], bx: goal[0], by: goal[1], t0: w.tick, t1: w.tick + Math.max(2, Math.round((far / SPEED + PAUSE) / TICK)), show }; }
  /** Отправляет свободных дронов: сначала топливо, потом наборы стоящим станкам, потом за готовым. */
  private send() {
    const { w } = this; if (!this.ports.some(p => p.idle)) return;
    const jobs: { rank: number; u: Unit; go: (p: Port) => Flight | null }[] = [], old = (t: number) => Math.floor((w.tick - t) * TICK / 10);
    for (const n of this.fires) if (n.port && n.wanted && n.total + n.way < 3) jobs.push({ rank: 0, u: n.u, go: p => { const k = IDS.get('%coal')!, q = w.fetch(k, 6, true); if (!q) return null; n.way += q; return this.fly(p, n.u, 'bring', [[k, q]], k); } });
    for (const m of this.crew) {
      if (!m.port) continue;
      if (m.next?.at === 'wait') jobs.push({ rank: (m.busy || m.todo ? 3 : 1) - old(m.next.since), u: m.u, go: p => { const t = m.next!; t.at = 'fly'; const f = this.fly(p, m.u, 'kit', t.job.need.map(([k, n]) => [k, n * t.runs]), t.job.gives[0][0]); f.task = t; return f; } });
      else if ((m.stored > 0 || m.u.bot & 2 && !m.planned && m.out.some((n, i) => n >= m.job!.gives[i][1])) && !m.called && m.next?.at !== 'fly') jobs.push({ rank: 2 - old(m.since), u: m.u, go: p => { m.called = true; return this.fly(p, m.u, 'take', []); } });
      if (m.u.bot === 1 && !m.auto && m.job && w.runs(m.u)) { const kit: Load = []; m.job.need.forEach(([k], i) => { const lack = Math.min(m.cap(i) - m.have[i] - m.way[i], w.free(k)); if (lack > 0) kit.push([k, lack]); }); if (kit.length && !m.way.some(Boolean)) jobs.push({ rank: 2, u: m.u, go: p => { const load: Load = []; for (const [k, n] of kit) { const q = w.fetch(k, n, true); if (q) { load.push([k, q]); m.way[m.job!.need.findIndex(o => o[0] === k)] += q; } } return load.length ? this.fly(p, m.u, 'bring', load, load[0][0]) : null; } }); }
    }
    for (const b of this.boxes) {
      if (!b.port || b.u.off) continue;
      if (b.u.bot === 1 && b.total > 0 && !b.called) jobs.push({ rank: 4, u: b.u, go: p => { b.called = true; return this.fly(p, b.u, 'take', []); } });
      if (b.u.bot === 2 && b.u.set && w.runs(b.u)) { const k = IDS.get(b.u.set)!, lack = Math.min(CARGO, (b.u.num || 50) - (b.have.get(k) ?? 0) - b.way, w.free(k)); if (lack > 0) jobs.push({ rank: 4, u: b.u, go: p => { const q = w.fetch(k, lack, true); if (!q) return null; b.way += q; return this.fly(p, b.u, 'bring', [[k, q]], k); } }); }
    }
    jobs.sort((a, b) => a.rank - b.rank || a.u.uid - b.u.uid);
    for (const j of jobs) {
      let port: Port | null = null, d = Infinity; for (const p of this.ports) if (p.idle && p.covers(j.u)) { const q = Math.hypot(p.u.cx - j.u.cx, p.u.cy - j.u.cy); if (q < d) { d = q; port = p; } }
      if (!port) continue; const f = j.go(port); if (!f) continue; this.flights.push(f); port.out++;
    }
  }
  private arrive(f: Flight) {
    const { w } = this, u = f.to, n = u.node;
    if (f.kind === 'home') { for (const [k, q] of f.load) w.stow(k, q); f.load = []; f.port.out--; return; }
    if (!u.gone && Math.hypot(u.cx - f.bx, u.cy - f.by) > .6) { Object.assign(f, this.fly(f.port, u, f.kind, f.load, f.show, [f.bx, f.by])); return; }          // станок тем временем перенесли
    let back: Load = u.gone ? f.load : [];
    if (n instanceof Maker) {
      if (f.kind === 'kit') { if (!u.gone && n.next && n.next === f.task) n.next.at = 'here'; else back = f.load; }
      else if (f.kind === 'bring') for (const [k, q] of f.load) { const i = n.job?.need.findIndex(o => o[0] === k) ?? -1; if (i >= 0) n.way[i] = Math.max(0, n.way[i] - q); if (!u.gone && i >= 0 && !n.planned) n.have[i] += q; else if (!back.some(o => o[0] === k)) back.push([k, q]); }
      if (!u.gone) { n.called = false; back = [...back, ...n.unload(CARGO)]; }
    } else if (n instanceof Box) { if (f.kind === 'bring') for (const [k, q] of f.load) { n.way = Math.max(0, n.way - q); if (!u.gone) { const got = n.put(k, q); if (got < q) back.push([k, q - got]); } } else if (!u.gone) { n.called = false; let left = CARGO; for (const [k, q] of [...n.have]) { const t = n.take(k, Math.min(q, left)); if (t) back.push([k, t]); left -= t; if (left <= 0) break; } } }
    else if (n instanceof Steam && f.kind === 'bring') for (const [k, q] of f.load) { n.way = Math.max(0, n.way - q); if (!u.gone) n.put(k, q); }
    Object.assign(f, this.fly(f.port, u, 'home', back, back[0]?.[0] ?? 0, [f.bx, f.by], [f.port.u.cx, f.port.u.cy]));
  }
  /** Груз в воздухе и наборы, которые ждут дрона: в сохранении он вернётся на склад, а план раздаст его заново. */
  cargo(): Load { return [...this.flights.flatMap(f => f.load), ...this.crew.flatMap(m => m.next && m.next.at !== 'fly' ? m.next.job.need.map(([k, n]) => [k, n * m.next!.runs] as [number, number]) : [])]; }
}
