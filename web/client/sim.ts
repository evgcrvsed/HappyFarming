// Кто куда идёт и что делает: фермер с очередью дел, Иван, трактор и питомец. Без графики, поэтому проверяется отдельно (tests/sim.ts).
import { D } from '../shared/data.ts';
import type { Farm, Obj } from '../shared/farm.ts';
import { nextChore, withinLimit, type Act, type Chore, type Game } from '../shared/game.ts';
import type { Move, PetMood, PetMove, Pose } from '../shared/live.ts';
import { cost, findPath, standPoints, type Pt } from '../shared/path.ts';

export type { Pose };
/** then - что сделать на той же грядке сразу после: «вскопать и посадить» идёт одним делом. */
export interface Job { id: number; act: Act; x: number; y: number; arg: string | null; then?: { act: Act; arg: string | null } | null }
export type SimEv = { t: 'step'; who: Walker; x: number; y: number } | { t: 'queue' } | { t: 'arrive' } | { t: 'empty' };

const poseOf = (act: Act, o?: Obj): Pose => act === 'collect' ? (o?.kind === 'tree' ? 'reach' : o?.kind === 'animal' ? 'pet' : 'pick') : act === 'care' ? (o?.kind === 'tree' ? 'water' : 'pet')
  : ({ dig: 'dig', sow: 'sow', water: 'water', fert: 'sow', harvest: 'pick', shoo: 'stand' } as const)[act];
const between = (a: number, b: number) => a + Math.random() * (b - a);
/** Как быстро бегает питомец. */
const PET = 2.1;

export class Walker {
  x: number; y: number;
  path: Pt[] = [];
  back = false;                 // видна спина
  dir = 1;                      // 1 смотрит влево, как нарисован; -1 вправо, зеркально
  dist = 0;                     // пройденный путь
  gait = 0;                     // пройденные циклы ходьбы: по ним меняются кадры, чтобы ноги не скользили
  cycle = 0;                    // своя длина цикла в полуклетках, 0 - по скорости: быстрее идёт, шире шагает
  pose: Pose = 'stand';
  t = 0; dur = 1;               // время в позе и длительность действия
  wave = 0;                     // сколько ещё махать рукой
  idle = 0;                     // сколько стоит без дела
  speed: number;
  rate = 1;                     // во сколько раз сейчас торопится
  turn = 0;                     // растёт, когда идёт в другое место или берётся за другое дело: об этом рассказывают другим игрокам
  private goal: Pt[] = [];
  constructor(x: number, y: number, speed: number) { this.x = x; this.y = y; this.speed = speed; }
  get moving() { return this.path.length > 0; }
  /** Поворачивает по направлению движения на экране: вверх спиной, вниз лицом. */
  look(dx: number, dy: number) {
    const sx = (dx - dy) * 24, sy = (dx + dy) * 12;
    if (Math.abs(sx) + Math.abs(sy) < .01) return;
    this.back = sy < -Math.abs(sx) * (this.back ? .12 : .3);
    if (Math.abs(sx) > Math.abs(sy) * .12) this.dir = sx > 0 ? -1 : 1;
  }
  face(p: Pt) { this.look(p.x - this.x, p.y - this.y); }
  go(f: Farm, goals: Pt[]) { this.goal = goals; this.path = findPath(f, this, goals); this.idle = 0; this.turn++; }
  stop() { this.path = []; this.goal = []; this.turn++; }
  /** Делает шаг. Возвращает true, когда дошёл. f - ферма, на которой надо обходить предметы; без неё идёт точно по дороге. */
  step(dt: number, f: Farm | null, k = 1, onStep?: () => void): boolean {
    let left = this.speed * k * dt;
    this.rate = k;
    while (left > 0 && this.path.length) {
      const p = this.path[0], dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy);
      if (f && d > .05 && !cost(f, Math.floor(this.x + dx / d * Math.min(d, .45)), Math.floor(this.y + dy / d * Math.min(d, .45))) && cost(f, Math.floor(this.x), Math.floor(this.y))) {
        const old = this.path;                                   // дорогу загородили: ищем новую
        this.path = findPath(f, this, this.goal); this.turn++;
        if (!this.path.length || this.path[0].x === old[0].x && this.path[0].y === old[0].y) { this.path = []; break; }
        continue;
      }
      const s = Math.min(left, d);
      if (d > .001) { this.look(dx, dy); this.x += dx / d * s; this.y += dy / d * s; }
      const was = Math.floor(this.gait * 2);
      this.dist += s; left -= s;
      this.gait += s / (this.cycle || Math.max(.85, Math.min(1.75, .55 + this.speed * k * .19)));
      if (Math.floor(this.gait * 2) !== was) onStep?.();
      if (d - s < .02) this.path.shift();
    }
    this.pose = this.path.length ? 'walk' : 'stand';
    return !this.path.length;
  }
  start(pose: Pose, dur: number) { this.turn++; this.pose = pose; this.t = 0; this.dur = dur; this.idle = 0; if (pose === 'stand') this.wave = dur; }
  /** Доля движения 0..1 для нынешней позы: по ней выбирается один из шестнадцати кадров. */
  get phase(): number {
    if (this.pose === 'walk') return this.gait % 1;
    if (this.pose !== 'stand') return Math.min(.999, this.t / this.dur);
    const at = (n: number) => (n - .5) / 16, i = this.idle;
    if (this.wave > 0) { const s = this.dur - this.wave; return at(s < .12 || this.wave < .14 ? 16 : [13, 14, 13, 15][Math.floor(s * 6.5) % 4]); }
    if (i > 1 && i % 3.7 < .2) return at(i % 3.7 < .06 || i % 3.7 > .14 ? 3 : 4);                        // моргает
    const q = i % 23;                                                                                    // долго стоит: оглядывается, потом вытирает лоб
    if (q > 7 && q < 10.4) return at([5, 5, 6, 6, 7, 7, 8, 8][Math.floor((q - 7) / .3) % 8]);
    if (q > 17 && q < 18.9) return at([9, 10, 11, 10, 11, 12][Math.floor((q - 17) / .32) % 6]);
    return at(i % 2.6 < 1.3 ? 1 : 2);
  }
}

const r2 = (v: number) => Math.round(v * 100) / 100;
/** Описание для других игроков: где человек, куда и как быстро идёт, что делает. */
export const moveOf = (w: Walker): Move => ({ x: r2(w.x), y: r2(w.y), path: w.path.slice(0, 200).map(p => [r2(p.x), r2(p.y)]), v: r2(w.speed * w.rate), pose: w.moving ? 'walk' : w.pose, dur: r2(w.dur / w.rate), back: w.back, dir: w.dir, hi: !w.moving && w.pose === 'stand' && w.wave > 0 });

/** Человек с другого экрана: идёт той же дорогой и делает то же самое, на долю секунды позже. */
export class Far extends Walker {
  seen = false;                       // уже известно, где он
  private then: Move | null = null;   // за что взяться, когда дойдёт
  constructor() { super(0, 0, 5); }
  /** Ставит сразу на место. */
  put(x: number, y: number, back = false, dir = 1) { this.x = x; this.y = y; this.back = back; this.dir = dir; this.path = []; this.then = null; this.pose = 'stand'; this.wave = 0; this.seen = true; }
  /** Новое известие. ago - сколько секунд назад это началось. */
  take(m: Move, ago = 0) {
    const d = Math.hypot(m.x - this.x, m.y - this.y), near = this.seen && d < 8, way = m.path.map(([x, y]) => ({ x, y }));
    if (!near) this.put(m.x, m.y, m.back, m.dir);
    this.path = near && d > .12 ? [{ x: m.x, y: m.y }, ...way] : way;
    this.speed = m.v * (near ? 1 + Math.min(1.2, d * .35) : 1);                       // отстал, значит догоняет
    this.then = m; this.wave = 0;
    if (this.path.length) this.pose = 'walk'; else this.arrive();
    for (let t = Math.min(ago, 90); t > .05; t -= .1) this.follow(Math.min(.1, t));
  }
  private arrive() {
    const m = this.then; this.then = null;
    if (!m) return;
    if (!m.path.length) { this.back = m.back; this.dir = m.dir; }
    if (m.pose !== 'walk' && (m.pose !== 'stand' || m.hi)) this.start(m.pose, m.dur); else this.pose = 'stand';
  }
  follow(dt: number, onStep?: () => void) {
    if (this.moving) { if (this.step(dt, null, 1, onStep)) this.arrive(); return; }
    if (this.pose === 'walk') this.arrive();
    if (this.pose === 'stand') { this.idle += dt; this.wave = Math.max(0, this.wave - dt); } else if ((this.t += dt) >= this.dur) { this.pose = 'stand'; this.idle = 0; }
  }
}

/** Тракторы: одна машина, которая объезжает грядки змейкой. */
export interface Rig { kind: 'dig' | 'sow' | 'water' | 'harvest'; x: number; y: number; back: boolean; dir: number; dist: number; cells: { x: number; y: number; arg: string | null; kind: Rig['kind'] }[]; work: number; out: number; show: number }


export class Sim {
  g: Game;
  me = new Walker(8.5, 12.5, 5.5);
  ivan = new Walker(-1.5, 2.5, 5);
  pet = new Far();
  /** Чужой питомец: чем он занят, рассказывает его хозяин. null - питомец живёт сам. */
  private led: PetMood | null = null;
  mood: PetMood = 'sit';
  jobs: Job[] = [];
  phase: 'idle' | 'walk' | 'work' = 'idle';
  stroll: Pt | null = null;
  rig: Rig | null = null;
  on: (e: SimEv) => void = () => {};
  chore: Chore | null = null;
  chores = 0;                                  // сколько дел подряд сделал Иван: чем больше, тем он быстрее
  resting = 0;
  private nextId = 1;
  private hit = false;
  private ivanWork = false;
  private hugT = 0;
  private ivanHit = false;
  private moodT = 3;
  private homeAt: Pt | null = null;            // где фермер стоял дома, пока он в гостях
  private petAt: Pt | null = null;

  constructor(g: Game) {
    this.g = g;
    const n = g.home.n;
    this.me.x = n / 2 + .5; this.me.y = n + 1.5;
    this.pet.x = this.me.x + 2; this.pet.y = this.me.y + .5; this.pet.speed = PET; this.pet.cycle = .8;
  }
  get farm() { return this.g.farm; }

  // ------------------------------------------------------------ очередь игрока
  find(x: number, y: number) { return this.jobs.findIndex(j => j.x === x && j.y === y); }
  add(act: Act, x: number, y: number, arg: string | null = null, then: Job['then'] = null): boolean {
    if (this.find(x, y) >= 0) return false;
    this.jobs.push({ id: this.nextId++, act, x, y, arg, then });
    this.on({ t: 'queue' });
    return true;
  }
  drop(x: number, y: number): boolean {
    const i = this.find(x, y);
    if (i < 0) return false;
    this.jobs.splice(i, 1);
    if (!i) this.reset();
    this.on({ t: 'queue' });
    return true;
  }
  cancel() { this.jobs = []; this.reset(); this.on({ t: 'queue' }); }
  /** «Отменить всё»: очередь фермера и грядки, до которых трактор ещё не доехал. */
  stopAll() { if (this.rig) this.rig.cells = []; this.cancel(); }
  /** Можно ли ещё делать это дело. Если первую половину уже сделали, остаётся вторая. */
  private alive(j: Job): boolean {
    const f = this.farm, o = f.at(j.x, j.y), g = this.g;
    if (g.can(j.act, o, j.x, j.y, f)) return true;
    if (!j.then || !g.can(j.then.act, o, j.x, j.y, f)) return false;
    j.act = j.then.act; j.arg = j.then.arg; j.then = null;
    return true;
  }
  private reset() { if (this.phase !== 'idle') { this.phase = 'idle'; this.me.stop(); this.me.pose = 'stand'; } }
  /** Прогулка в точку. Очередь не теряется: фермер вернётся к ней, когда дойдёт. */
  walkTo(p: Pt) {
    this.stroll = p;
    if (this.phase !== 'work') { this.phase = 'idle'; this.me.stop(); }
  }
  /** Во сколько раз фермер торопится: длинная очередь не должна утомлять. */
  get rush() { return 1 + Math.min(2.2, Math.max(0, this.jobs.length - 3) * .07); }

  // ------------------------------------------------------------ гости
  enterVisit() {
    const n = this.farm.n, off = this.g.visit?.real ? between(-2.5, 2.5) : 0;            // у настоящего игрока гостей может быть несколько
    this.cancel(); this.stroll = null;
    this.homeAt ??= { x: this.me.x, y: this.me.y };
    this.petAt ??= { x: this.pet.x, y: this.pet.y };
    this.me.stop(); this.me.pose = 'stand';
    this.me.x = n / 2 + .5 + off; this.me.y = n + 1.5; this.me.back = true;
    this.lead(null); this.pet.stop(); this.pet.x = n / 2 + 3; this.pet.y = n + .5; this.mood = 'sit'; this.moodT = 4;
  }
  leaveVisit() {
    this.cancel(); this.stroll = null; this.me.stop(); this.me.pose = 'stand';
    if (this.homeAt) { this.me.x = this.homeAt.x; this.me.y = this.homeAt.y; }
    this.lead(null);
    if (this.petAt) { this.pet.stop(); this.pet.x = this.petAt.x; this.pet.y = this.petAt.y; }
    this.homeAt = this.petAt = null;
  }

  /** На место, где кто-то стоял, поставили постройку: он отходит на ближайшую свободную клетку, а не остаётся внутри. */
  private aside(w: Walker, f: Farm) {
    const x = Math.floor(w.x), y = Math.floor(w.y);
    if (cost(f, x, y)) return;
    let best: Pt | null = null, far = Infinity;
    for (let r = 1; r < 14 && !best; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      const d = Math.hypot(x + i + .5 - w.x, y + j + .5 - w.y);
      if (Math.max(Math.abs(i), Math.abs(j)) === r && d < far && cost(f, x + i, y + j)) { far = d; best = { x: x + i + .5, y: y + j + .5 }; }
    }
    if (!best) return;
    w.x = best.x; w.y = best.y; w.stop();
    if (w === this.me && this.phase === 'walk') this.phase = 'idle';
    if (w === this.ivan && !this.ivanWork) this.chore = null;
  }

  update(dt: number) {
    this.aside(this.me, this.farm); this.aside(this.ivan, this.g.home); this.aside(this.pet, this.farm);
    this.farmer(dt);
    this.helper(dt);
    this.drive(dt);
    this.pets(dt);
    for (const w of [this.me, this.ivan]) { if (w.pose === 'stand') w.idle += dt; if (w.wave > 0) w.wave = Math.max(0, w.wave - dt); }
  }

  private farmer(dt: number) {
    const w = this.me, g = this.g, f = this.farm, k = this.rush, foot = () => this.on({ t: 'step', who: w, x: w.x, y: w.y });
    if (this.phase === 'work') {
      const j = this.jobs[0];
      if (!j) { this.reset(); return; }
      w.t += dt * k; w.rate = k;
      if (!this.hit && w.t >= w.dur * .58) {
        this.hit = true;
        const o = f.at(j.x, j.y);
        if (g.can(j.act, o, j.x, j.y, f) && !g.perform(j.act, j.x, j.y, j.arg)) {        // не хватило денег: такие же дела дальше бессмысленны
          this.jobs = this.jobs.filter((q, i) => !i || q.act !== j.act && q.then?.act !== j.act);
          this.on({ t: 'queue' });
        }
      }
      if (w.t >= w.dur) {
        const n = j.then, o = f.at(j.x, j.y);
        if (n && g.can(n.act, o, j.x, j.y, f)) { j.act = n.act; j.arg = n.arg; j.then = null; w.start(poseOf(j.act, o), .62); this.hit = false; return; }
        this.jobs.shift(); this.phase = 'idle'; w.pose = 'stand'; w.wave = 0;
        this.on({ t: 'queue' });
        if (!this.jobs.length) this.on({ t: 'empty' });
      }
      return;
    }
    if (this.stroll) {
      if (this.phase === 'idle') { w.go(f, [this.stroll]); this.phase = 'walk'; }
      if (w.step(dt, f, 1.05, foot)) { this.stroll = null; this.phase = 'idle'; this.on({ t: 'arrive' }); }
      return;
    }
    // дела, которые уже кто-то сделал или которые больше не нужны, пропускаем
    while (this.jobs.length && !this.alive(this.jobs[0])) { this.jobs.shift(); this.phase = 'idle'; w.stop(); this.on({ t: 'queue' }); }
    const j = this.jobs[0];
    if (!j) { if (this.phase === 'walk') { this.phase = 'idle'; w.stop(); } if (w.pose === 'walk') w.pose = 'stand'; return; }
    const o = f.at(j.x, j.y), box = o || { x: j.x, y: j.y, w: 2, h: 2 };
    if (this.phase === 'idle') { w.go(f, standPoints(f, box, !o || o.kind === 'plot')); this.phase = 'walk'; }
    if (w.step(dt, f, 1 + (k - 1) * .75, foot)) {
      w.face({ x: box.x + box.w / 2, y: box.y + box.h / 2 });
      w.start(poseOf(j.act, o), .62);
      this.phase = 'work'; this.hit = false;
    }
  }

  // ------------------------------------------------------------ Иван
  private busy = (o: Obj) => (!this.g.visit && this.find(o.x, o.y) >= 0) || !!this.rig?.cells.some(c => c.x === o.x && c.y === o.y);
  /** Ивана погладили: он поворачивается, машет и через секунду возвращается к делу. Начатое дело не прерывает. */
  hug() {
    const w = this.ivan;
    if (this.ivanWork) return;
    w.back = false; w.start('stand', 1.1); this.hugT = 1.1;
  }
  private helper(dt: number) {
    this.g.ivanBusy = !!this.chore;
    const w = this.ivan, g = this.g, f = g.home, foot = () => this.on({ t: 'step', who: w, x: w.x, y: w.y }), pace = g.s.helper.on ? g.ivanPace : 1, k = (1 + Math.min(2, this.chores * .06)) * pace;
    const c = this.chore, o = c && f.at(c.x, c.y);
    if (c && (!g.s.helper.on || !o || this.busy(o) || !this.ivanHit && (!g.can(c.act, o, c.x, c.y, f) || !withinLimit(g, c)))) { this.chore = null; this.ivanWork = false; w.stop(); w.pose = 'stand'; return; }
    if ((this.hugT -= dt) > 0) return;
    if (this.ivanWork) {
      w.t += dt * k; w.rate = k;
      if (!this.ivanHit && w.t >= w.dur * .58) { this.ivanHit = true; if (c) g.perform(c.act, c.x, c.y, c.arg, true); }
      if (w.t >= w.dur) { this.ivanWork = false; this.chore = null; w.pose = 'stand'; w.wave = 0; this.chores++; }
      return;
    }
    if (c && o) {
      if (w.step(dt, f, k, foot)) {
        w.face({ x: o.cx, y: o.cy });
        w.start(poseOf(c.act, o), .7);
        this.ivanWork = true; this.ivanHit = false;
      }
      return;
    }
    if (g.s.helper.on && (this.resting -= dt * pace) <= 0) {
      const next = nextChore(g, w, this.busy) ?? (g.ivanSell() ? nextChore(g, w, this.busy) : null);
      if (next) { const t = f.at(next.x, next.y)!; this.chore = next; this.ivanHit = false; w.go(f, standPoints(f, t, t.kind === 'plot')); return; }
      this.resting = .6; this.chores = 0;
    }
    // дел нет: гуляет у дома и по краю участка, иногда машет
    if (w.moving) { w.step(dt, f, .62 * Math.max(.3, pace), foot); return; }
    if (w.pose !== 'stand') { w.t += dt; if (w.t > w.dur) w.pose = 'stand'; return; }
    if (w.idle > between(5, 400)) {
      const near = !g.visit && Math.hypot(this.me.x - w.x, this.me.y - w.y) < 7;
      if (near && Math.random() < .4) { w.face(this.me); w.start('stand', 1.3); return; }
      const beast = Math.random() < .3 && f.objs.filter(q => q.kind === 'animal');
      if (beast && beast.length) { const q = beast[Math.floor(Math.random() * beast.length)]; w.go(f, standPoints(f, q, false)); return; }
      for (let i = 0; i < 12; i++) {
        const p = Math.random() < .5 ? { x: between(-3, 5), y: between(0, 7) } : { x: between(-2, f.n + 2), y: between(-2, f.n + 2) };
        if (cost(f, Math.floor(p.x), Math.floor(p.y)) === 1) { w.go(f, [p]); break; }
      }
      w.idle = 0;
    }
  }

  // ------------------------------------------------------------ трактор
  startRig(kind: Rig['kind'], cells: [number, number][], arg: string | null): number {
    const old = this.rig, have = new Set(old?.cells.map(c => c.x + ',' + c.y)), add = cells.filter(c => !have.has(c.join())).map(([x, y]) => ({ x, y, arg, kind }));
    if (!add.length) return 0;
    for (const c of add) this.drop(c.x, c.y);
    if (old) { old.cells.push(...add); old.out = 0; } else this.rig = { kind, x: add[0].x - 3.5, y: add[0].y + 1, back: false, dir: -1, dist: 0, cells: add, work: 0, out: 0, show: 0 };
    return add.length;
  }
  private drive(dt: number) {
    const r = this.rig, g = this.g, f = g.home;
    if (!r) return;
    const c = r.cells[0], turn = (dx: number, dy: number) => { const sx = dx - dy, sy = (dx + dy) / 2; if (Math.abs(sx) + Math.abs(sy) > .01) { r.back = sy < -Math.abs(sx) * .2; if (Math.abs(sx) > .1) r.dir = sx > 0 ? -1 : 1; } };
    if (!c) {                                                                              // уезжает с поля
      r.out += dt; r.x += dt * 5; r.dist += dt * 5; r.show = Math.max(0, 1 - r.out * 1.6); turn(1, 0);
      if (r.out > .65) this.rig = null;
      return;
    }
    r.show = Math.min(1, r.show + dt * 5);
    if (r.work > 0) { r.work -= dt; if (r.work <= 0) r.cells.shift(); return; }
    r.kind = c.kind;
    if (!g.can(c.kind, f.at(c.x, c.y), c.x, c.y, f)) { r.cells.shift(); return; }
    const dx = c.x + 1 - r.x, dy = c.y + 1 - r.y, d = Math.hypot(dx, dy), s = Math.min(d, 10 * dt * (r.cells.length > 12 ? 1.6 : 1));
    if (d > .02) { turn(dx, dy); r.x += dx / d * s; r.y += dy / d * s; r.dist += s; }
    if (d - s > .05) return;
    if (g.s.fuel < 1) { r.cells = []; g.fail('Кончилось топливо: помоги соседям или купи канистру'); return; }
    if (g.perform(c.kind, c.x, c.y, c.arg, true)) { g.s.fuel--; g.on({ t: 'money' }); r.work = .16; } else r.cells = [];
  }

  // ------------------------------------------------------------ питомец
  /** Что делает питомец хозяина. ago - сколько секунд назад это началось. */
  lead(m: PetMove | null, ago = 0) {
    if (!m) { if (this.led) { this.led = null; this.pet.put(this.pet.x, this.pet.y, this.pet.back, this.pet.dir); this.pet.speed = PET; this.mood = 'sit'; this.moodT = 3; } return; }
    this.led = m.mood; this.pet.take(m, ago); this.mood = this.pet.moving ? 'walk' : m.mood === 'walk' ? 'sit' : m.mood; this.moodT = 0;
  }
  private pets(dt: number) {
    const w = this.pet, f = this.farm, m = this.me;
    this.moodT -= dt;
    w.t += dt;
    if (this.led) { if (w.moving) { w.follow(dt); this.mood = 'walk'; } else if (this.moodT <= 0) this.mood = this.led === 'walk' ? 'sit' : this.led; return; }
    if (w.moving) { this.mood = 'walk'; const far = Math.hypot(m.x - w.x, m.y - w.y); if (w.step(dt, f, far > 9 ? 2 : 1)) { this.mood = 'sit'; this.moodT = between(3, 9); w.t = 0; } return; }
    if (this.moodT > 0) return;
    const far = Math.hypot(m.x - w.x, m.y - w.y);
    if (this.mood === 'sleep') { this.mood = 'stretch'; this.moodT = 2; return; }                 // проснулся и потянулся
    if (this.mood !== 'sit' && this.mood !== 'walk') { this.mood = 'sit'; this.moodT = between(2, 5); return; }
    if (Math.random() < .28) { this.mood = Math.random() < .6 ? 'wash' : 'play'; this.moodT = between(2, 4); w.back = false; return; }
    if (this.mood === 'sit' && far < 7 && Math.random() < .3) { this.mood = 'sleep'; this.moodT = between(8, 22); return; }
    for (let i = 0; i < 14; i++) {
      const c = far > 7 ? m : w, p = { x: c.x + between(-4, 4), y: c.y + between(-4, 4) };
      if (cost(f, Math.floor(p.x), Math.floor(p.y)) === 1) { w.go(f, [p]); this.mood = 'walk'; return; }
    }
    this.mood = 'sit'; this.moodT = 4;
  }
  pleased(fed: boolean) { this.pet.stop(); this.pet.face(this.me); this.pet.back = false; this.pet.t = 0; this.mood = fed ? 'eat' : 'happy'; this.moodT = fed ? 2.6 : 1.6; if (fed) setTimeout(() => { if (this.mood === 'sit' || this.mood === 'eat') { this.mood = 'happy'; this.moodT = 1.5; } }, 2500); }

  /** Сколько грядок трактор ещё обойдёт. */
  get rigLeft() { return this.rig ? this.rig.cells.length : 0; }
  get fuelEnough() { return this.g.s.fuel >= 1; }
}
export const CROP_IDS = Object.keys(D.CROPS);
