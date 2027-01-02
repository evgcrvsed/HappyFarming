// Управление: что в руках, тапы, протяжка, рамка, масштаб, клавиши. Соединяет правила, движение и картинку.
import { BIRDS, RARE } from '../shared/birds.ts';
import { D, info, num, plural, realTime, type Thing } from '../shared/data.ts';
import { turned, type Obj } from '../shared/farm.ts';
import { PLANT_LEVEL, scares, type Act, type Game } from '../shared/game.ts';
import { cost } from '../shared/path.ts';
import type { Birdie } from './birds.ts';
import type { Guests } from './guests.ts';
import type { Rig, Sim } from './sim.ts';
import { cropPic, iso, thingPic } from './views.ts';
import type { GhostSpec, Mark, World } from './world.ts';

export type Tool = 'hand' | 'shovel' | 'water' | 'sow' | 'fert' | 'cut' | 'move' | 'remove' | 'tractor' | 'place' | 'area';
export const TOOLS: [Tool, string, string][] = [['hand', 'Рука', 'Собирает, поливает, гладит'], ['shovel', 'Лопата', 'Вскопать грядку'], ['water', 'Лейка', 'Полить'], ['sow', 'Семена', 'Выбрать и посадить'], ['fert', 'Удобрение', `Ускорить рост, ${D.FERT_COST} монеты`], ['cut', 'Серп', 'Срезать растения'], ['move', 'Переставить', 'Перенести предмет'], ['remove', 'Убрать', 'Убрать на склад']];
const ACT: Partial<Record<Tool, Act>> = { shovel: 'dig', water: 'water', sow: 'sow', fert: 'fert', cut: 'cut' };
const VERB: Record<string, string> = { dig: 'Вскопать', water: 'Полить', sow: 'Посадить', fert: 'Удобрить', cut: 'Срезать', hand: 'Дел', area: 'Отдать Ивану' };

/** Сколько монет стоит дело. */
const fee = (act: Act, arg: string | null) => act === 'dig' ? D.DIG_COST : act === 'fert' ? D.FERT_COST : act === 'sow' ? D.CROPS[arg!]?.cost ?? 0 : 0;

/** То, что нужно от интерфейса. */
export interface Face {
  toolChanged(): void;
  tip(lines: string[] | null, x?: number, y?: number, stay?: boolean): void;
  open(win: string, arg?: unknown): void;
  seeds(then?: { x: number; y: number }): void;
  cuts(): void;
  label(text: string | null, x?: number, y?: number): void;
  busy(): boolean;
  readonly popped: boolean;
  shut(): void;
  petted(): void;
  plant(): void;
  chat: { isOpen: boolean; open(): void; close(): void; rest(): void };
}
interface Touch { x: number; y: number; sx: number; sy: number; t: number; button: number; type: string }
type Mode = 'maybe' | 'pan' | 'brush' | 'frame' | 'ghost' | 'pinch' | 'tip' | 'none';

export class Play {
  w: World; g: Game; sim: Sim; ui: Face;
  tool: Tool = 'hand';
  private seed: string | null = null;
  /** Семена в руках. Если это сезонное растение, а сезон кончился, рука уже пуста. */
  get crop() { return this.seed && this.g.timely(this.seed) ? this.seed : null; }
  only: string | null = null;                                // серпом срезаем только этот вид, null - всё подряд
  rig: Rig['kind'] = 'dig';
  thing: { kind: Thing; id: string; from: 'shop' | 'store' } | null = null;
  moving: Obj | null = null;
  rot = 0;
  frameOn = false;
  touchy = matchMedia('(pointer: coarse)').matches;
  private pts = new Map<number, Touch>();
  private mode: Mode = 'none';
  private last: { x: number; y: number } | null = null;       // последняя клетка кисти
  private from: { x: number; y: number } | null = null;       // угол рамки
  private pinch = { d: 1, x: 0, y: 0 };
  private hold = 0;
  private track: { x: number; y: number; t: number }[] = [];
  private mouse: { x: number; y: number } | null = null;
  private ghostAt: { x: number; y: number } | null = null;
  private keys = new Set<string>();
  sound: (id: string) => void = () => {};
  guests!: Guests;

  constructor(w: World, g: Game, sim: Sim, ui: Face) { this.w = w; this.g = g; this.sim = sim; this.ui = ui; }

  // ------------------------------------------------------------ инструменты
  set(tool: Tool, o: { crop?: string; only?: string | null; rig?: Rig['kind']; thing?: Play['thing'] } = {}) {
    if (this.moving) this.putBack();
    this.tool = tool; this.thing = o.thing ?? null; this.rot = 0; this.ghostAt = null; this.eye = null;
    if (o.crop) this.seed = o.crop;
    this.only = tool === 'cut' ? o.only ?? null : null;
    if (o.rig) this.rig = o.rig;
    if (tool === 'place' || tool === 'move' || tool === 'remove' || tool === 'tractor') this.frameOn = false;
    if (tool === 'area') this.frameOn = true;
    if (tool === 'place') { const c = this.w.cell(this.w.W / 2, this.w.H / 2); this.ghostAt = c; }
    this.refresh(); this.ui.toolChanged();
  }
  cancel() { if (this.tool === 'hand' && !this.frameOn) return false; const area = this.tool === 'area'; this.frameOn = false; this.set('hand'); if (area) this.frameOn = false; this.ui.toolChanged(); return true; }
  toggleFrame() { if (this.g.visit) return; if (!['hand', 'shovel', 'water', 'sow', 'fert', 'cut', 'area'].includes(this.tool)) this.set('hand'); this.frameOn = !this.frameOn; this.sound('click'); this.ui.toolChanged(); this.refresh(); }
  private putBack() { const o = this.moving; this.moving = null; if (o) this.w.event({ t: 'obj', o, how: 'change' }); }
  rotate() {
    if (!this.turnable) return;
    this.rot = (this.rot + 1) % 4;
    const o = this.moving, id = o ? o.id : this.thing!.id, kind = o ? o.kind : this.thing!.kind;
    if (this.sides(kind, id) === 2) this.rot = this.rot % 2;
    this.sound('click'); this.refresh();
  }
  /** У предмета с видом сзади четыре положения, у остальных два. */
  sides(kind: string, id: string) { return kind === 'build' || id === 'bee' || this.w.art.has(`decor_${id}_b`) ? 4 : 2; }
  get turnable() { const q = this.moving ?? this.thing; return !!q && (q.kind === 'decor' || q.kind === 'build' || q.id === 'bee'); }

  // ------------------------------------------------------------ что можно сделать на клетке
  /** Дело для клетки с нынешним инструментом: [дело, x, y] или null. */
  private job(x: number, y: number, o = this.g.farm.at(x, y)): [Act, number, number] | null {
    const g = this.g;
    if (g.visit) { const a = g.visitAct(o); return a && o ? [a, o.x, o.y] : null; }
    if (this.tool === 'hand') { const a = g.smart(o); return a && o ? [a, o.x, o.y] : null; }
    if (this.tool === 'cut') return o?.kind === 'plot' && o.state === 'crop' && (!this.only || o.id === this.only) ? [o.ready ? 'harvest' : 'cut', o.x, o.y] : null;      // созревшее идёт на склад, а не пропадает
    const act = ACT[this.tool];
    if (!act || act === 'sow' && !this.crop) return null;
    const cx = o ? o.x : Math.floor(x / 2) * 2, cy = o ? o.y : Math.floor(y / 2) * 2;
    if (g.can(act, o, cx, cy)) return [act, cx, cy];
    return act === 'sow' && o && g.can('dig', o, cx, cy) ? ['dig', cx, cy] : null;           // семенами по убранной грядке: вскопать и сразу посадить
  }
  private put(j: [Act, number, number]) { const seed = this.tool === 'sow' && !this.g.visit; return this.sim.add(j[0], j[1], j[2], j[0] === 'sow' ? this.crop : null, seed && j[0] === 'dig' ? { act: 'sow', arg: this.crop } : null); }
  /** В гостях нажали на само дело: фермер обойдёт все грядки, которым оно нужно, от ближней к ближней. */
  deed(act: Act | 'pet') {
    const { g, sim, w } = this, v = g.visit;
    if (!v) return;
    if (act === 'pet') { if (!v.st.pet) return; const { x, y } = sim.pet; g.clickPet(x, y); sim.pleased(true); w.sparks.love(...iso(x, y), 5); return; }
    let n = 0;
    const left = new Set(g.farm.objs.filter(q => g.can(act, q, q.x, q.y)));
    for (const o of left) {                                                                              // на грядку уже идут с другим делом: сделает оба сразу
      const j = sim.jobs[sim.find(o.x, o.y)];
      if (j) { left.delete(o); if (j.act !== act && !j.then) { j.then = { act, arg: null }; n++; } else n += Number(j.act === act || j.then?.act === act); }
    }
    n += this.rounds(left, () => act);
    if (n) this.sound('queue'); else g.toast(sim.jobs.length ? 'Сначала закончу то, что уже начал' : 'Здесь это сейчас никому не нужно');
  }
  /** Ставит в очередь дело на каждой из этих грядок, от ближней к ближней. */
  private rounds(left: Set<Obj>, act: (o: Obj) => Act): number {
    let n = 0;
    for (const o of this.order(left)) if (this.put([act(o), o.x, o.y])) n++;
    return n;
  }
  /** Порядок обхода: от ближней к ближней, начиная там, где фермер закончит прежние дела. */
  private order(list: Iterable<Obj>): Obj[] {
    const { me, jobs } = this.sim, last = jobs.at(-1), left = new Set(list), out: Obj[] = []; let at = last ? { x: last.x + 1, y: last.y + 1 } : { x: me.x, y: me.y };
    const far = (o: Obj) => Math.hypot(o.cx - at.x, o.cy - at.y);
    while (left.size) { const o = [...left].reduce((a, b) => far(b) < far(a) ? b : a); left.delete(o); out.push(o); at = { x: o.cx, y: o.cy }; }
    return out;
  }
  /** Что инструмент в руках может сделать сразу везде: list - грядки по порядку обхода, на которые хватит монет, all - сколько их ждёт всего, cost - цена. */
  get todo(): { list: Obj[]; all: number; cost: number } {
    const { g, sim, crop } = this, act = ACT[this.tool];
    if (!act || g.visit || act === 'sow' && !crop) return { list: [], all: 0, cost: 0 };
    if (act === 'cut') { const list = this.only ? this.grown(this.only) : []; return { list, all: list.length, cost: 0 }; }
    // если на грядку уже идут с другим делом, фермер сделает оба сразу
    const wait = g.home.objs.filter(o => { if (o.kind !== 'plot' || !this.job(o.x, o.y, o)) return false; const j = sim.jobs[sim.find(o.x, o.y)]; return !j || j.act !== act && !j.then; });
    let purse = g.s.gold, cost = 0;
    for (const j of sim.jobs) purse -= fee(j.act, j.arg) + (j.then ? fee(j.then.act, j.then.arg) : 0);
    const list = this.order(wait).filter(o => { const c = fee(act, crop) + (act === 'sow' && o.state !== 'dug' && sim.find(o.x, o.y) < 0 ? D.DIG_COST : 0); if (c > purse) return false; purse -= c; cost += c; return true; });
    return { list, all: wait.length, cost };
  }
  /** Сделать это на всех таких грядках разом. */
  all() {
    if (this.tool === 'cut') return this.cutAll();
    const { sim } = this, { list } = this.todo, act = ACT[this.tool]!;
    if (!list.length) { this.g.short(); return; }
    for (const o of list) { const j = sim.jobs[sim.find(o.x, o.y)]; if (j) j.then = { act, arg: act === 'sow' ? this.crop : null }; else this.put(this.job(o.x, o.y, o)!); }
    this.sound('queue');
  }
  /** Свои грядки, на которых растёт этот вид. null - любые, где что-то растёт. */
  grown(id: string | null) { return this.g.home.objs.filter(o => o.kind === 'plot' && o.state === 'crop' && (!id || o.id === id)); }
  /** Срезать разом весь выбранный вид. Другие дела на этих грядках уже не нужны. */
  private cutAll() {
    const left = new Set(this.grown(this.only));
    for (const o of left) this.sim.drop(o.x, o.y);
    if (this.rounds(left, o => o.ready ? 'harvest' : 'cut')) this.sound('queue');
  }
  /** Инструменту на этом предмете делать нечего: тогда тап делает то же, что рукой, а на вскопанной грядке предлагает семена. */
  private instead(o?: Obj): Act | 'seeds' | null {
    const { g } = this;
    if (!o || g.visit || !ACT[this.tool]) return null;
    const a = g.smart(o);
    return a && a !== 'dig' ? a : o.kind === 'plot' && o.state === 'dug' ? 'seeds' : null;
  }
  private queue(j: [Act, number, number]) { const ok = this.put(j); if (ok) this.sound('queue'); return ok; }

  // ------------------------------------------------------------ тап
  tap(px: number, py: number) {
    const { g, sim, w } = this, c = w.cell(px, py);
    if (this.tool === 'place' || this.moving) return this.tapGhost(px, py);
    if (this.tool === 'area') { const o = g.home.at(c.x, c.y); if (o?.kind === 'plot') this.toggleArea(o); return; }
    if (this.tool === 'tractor') return this.runTractor(c.x, c.y, true);
    const bird = this.tool !== 'move' && this.tool !== 'remove' && w.birdAt(px, py);
    if (bird) return this.meet(bird, px, py);
    const hit = this.tool === 'hand' || this.tool === 'move' || this.tool === 'remove' ? w.pick(px, py) : { o: g.farm.at(c.x, c.y) }, o = hit.o;
    if (this.tool === 'move') { if (o) this.lift(o, c); return; }
    if (this.tool === 'remove') { if (o) { sim.drop(o.x, o.y); g.removeObj(o); } return; }
    if (this.tool === 'hand') {
      if (hit.pet) { const [x, y] = [sim.pet.x, sim.pet.y], fed = g.petHungry && (!!g.visit || g.s.gold >= 10); g.clickPet(x, y); sim.pleased(fed); w.sparks.love(...iso(x, y), 5); return; }
      if (hit.folk) return this.guests.greet(hit.folk);
      if (hit.ivan) { this.ui.petted(); const v = sim.ivan; g.petIvan(v.x, v.y); sim.hug(); w.sparks.love(...iso(v.x, v.y), 5); return; }
      if (hit.house && !g.visit) return this.ui.open('stylist');
      if (hit.plant && !g.visit) return this.ui.plant();
    }
    if (o && sim.drop(o.x, o.y)) return this.sound('cancel');
    const x = o ? o.x : Math.floor(c.x / 2) * 2, y = o ? o.y : Math.floor(c.y / 2) * 2;
    if (!o && this.tool === 'shovel' && sim.drop(x, y)) return this.sound('cancel');
    const j = this.job(c.x, c.y, o);
    if (j) {
      this.queue(j);
      if (j[0] === 'shoo' && o?.pest === 'crow' && !g.s.birds.crow) { g.meet('crow'); g.toast('Ворона записана в альбом птиц'); }
      return;
    }
    if (this.tool === 'cut' && this.only && o?.kind === 'plot' && o.state === 'crop') { g.toast(`Сейчас срезаем только один вид: ${D.CROPS[this.only].name}`, true); return this.sound('error'); }
    const other = this.instead(o);
    if (other === 'seeds') return this.ui.seeds({ x: o!.x, y: o!.y });
    if (other) { if (sim.add(other, o!.x, o!.y)) this.sound('queue'); return; }
    if (o && !g.visit) {
      if (this.tool === 'hand' && o.kind === 'build') return this.ui.open('build', o);
      if (this.tool === 'hand' && o.kind === 'plot' && o.state === 'dug') return this.ui.seeds({ x: o.x, y: o.y });
    }
    if (o && !(o.kind === 'decor' && o.id === 'path')) { if (this.touchy || this.tool !== 'hand') { this.ui.tip(this.describe(o), px, py, true); this.peek(o, 2800); } return; }
    const near = w.birdAt(px, py, this.touchy ? 17 : 7);
    if (near) return this.meet(near, px, py);
    this.walk(px, py);
  }
  /** Нажали на птицу. Первая встреча открывает её страницу в альбоме. */
  private meet(q: Birdie, px: number, py: number) {
    const { g, w } = this, first = w.birds.greet(q) && g.meet(q.id);
    if (first) { this.sound('gift'); this.ui.open('bird', q.id); return; }
    this.sound('click'); this.ui.tip([BIRDS[q.id].name, `Встреч: ${g.s.birds[q.id]}`], px, py, true);
  }
  private walk(px: number, py: number) {
    const p = this.w.toWorld(px, py), x = p.x / 48 + p.y / 24, y = p.y / 24 - p.x / 48;
    if (p.y < -340) return;
    this.sim.walkTo({ x, y });
    const inside = cost(this.g.farm, Math.floor(x), Math.floor(y)) > 0;
    this.w.ping(x, y); this.sound('click');
    if (!inside) return;
  }

  // ------------------------------------------------------------ трактор
  private runTractor(x: number, y: number, first: boolean) {
    const { g, sim } = this, n = g.home.n;
    if (x < -1 || y < -1 || x > n || y > n) { if (first) this.sound('error'); return false; }
    if (this.rig === 'sow' && !this.crop) { g.toast('Сначала выбери семена, потом сеялку', true); this.ui.seeds(); return false; }
    const cells = g.tractorCells(this.rig, x, y);
    if (!cells.length) { if (first) g.toast('Здесь трактору нечего делать', true); return false; }
    if (g.s.fuel < 1) { if (first) g.fail('Кончилось топливо: помоги соседям или купи канистру'); return false; }
    return sim.startRig(this.rig, cells, this.rig === 'sow' ? this.crop : null) > 0;
  }

  // ------------------------------------------------------------ расстановка
  private lift(o: Obj, c: { x: number; y: number }) {
    if (o.kind === 'build' && o.state) { this.g.fail('Сначала дождись окончания работы'); return; }
    this.sim.cancel(); this.moving = o; this.rot = o.rot; this.ghostAt = c;
    this.sound('open'); this.refresh(); this.ui.toolChanged();
  }
  private spot(): { x: number; y: number; w: number; h: number } | null {
    const c = this.ghostAt, o = this.moving;
    if (!c) return null;
    let w: number, h: number;
    if (o) { const t = (this.rot - o.rot) % 2 !== 0; w = t ? o.h : o.w; h = t ? o.w : o.h; if (o.kind === 'plot') return { x: Math.floor(c.x / 2) * 2, y: Math.floor(c.y / 2) * 2, w, h }; }
    else if (this.thing) [w, h] = turned(info(this.thing.kind, this.thing.id).size, this.rot); else return null;
    return { x: c.x - Math.floor((w - 1) / 2), y: c.y - Math.floor((h - 1) / 2), w, h };
  }
  private tapGhost(px: number, py: number) {
    const was = this.spot(), c = this.w.cell(px, py), inside = was && c.x >= was.x - 1 && c.y >= was.y - 1 && c.x <= was.x + was.w && c.y <= was.y + was.h;
    if (this.touchy && !inside) { this.ghostAt = c; this.refresh(); this.sound('tab'); return; }      // пальцем: сначала показываем место, вторым тапом ставим
    if (!this.touchy) this.ghostAt = c;
    this.confirm();
  }
  /** Поставить предмет там, где сейчас его тень. */
  confirm() {
    const s = this.spot(), g = this.g;
    if (!s) return;
    if (this.moving) {
      const o = this.moving;
      if (!g.home.free(s.x, s.y, s.w, s.h, o)) { g.fail('Сюда не поставить'); return; }
      this.moving = null; this.ghostAt = null; g.move(o, s.x, s.y, this.rot);
    } else if (this.thing) {
      const { kind, id, from } = this.thing, o = g.place(kind, id, s.x, s.y, this.rot, from);
      if (!o) return;
      if (kind === 'build' || from === 'store' && !((g.s.things[`${kind}/${id}`] || 0) > 0)) { this.set('hand'); return; }
      if (this.touchy) this.ghostAt = this.next(s) ?? this.ghostAt;
    }
    this.refresh(); this.ui.toolChanged();
  }
  /** Куда удобно поставить следующий такой же предмет: рядом с прошлым. */
  private next(s: { x: number; y: number; w: number; h: number }) {
    for (const [dx, dy] of [[s.w, 0], [0, s.h], [-s.w, 0], [0, -s.h]]) if (this.g.home.free(s.x + dx, s.y + dy, s.w, s.h)) return { x: s.x + dx + Math.floor((s.w - 1) / 2), y: s.y + dy + Math.floor((s.h - 1) / 2) };
    return null;
  }
  private drawGhost() {
    const s = this.spot();
    if (!s || !(this.moving || this.tool === 'place')) { this.w.ghost(null); return []; }
    const o = this.moving, kind = o ? o.kind : this.thing!.kind, id = o ? o.id : this.thing!.id, ok = this.g.home.free(s.x, s.y, s.w, s.h, o ?? undefined), half = (s.w + s.h) * 6;
    const back = this.rot === 1 || this.rot === 2, four = this.sides(kind, id) === 4;
    const pic = kind === 'plot' ? (o!.state === 'crop' ? cropPic(o!) : 'soil_dry_00') : thingPic(this.w.art, kind, id, back && four);
    const spec: GhostSpec = { pic, ...s, ok, dir: (four ? this.rot >= 2 : this.rot % 2 === 1) ? -1 : 1, dy: kind === 'plot' ? (o!.state === 'crop' ? 11 : -24) : kind === 'build' ? half * .8 : id === 'pond' ? half * .92 : id === 'fence' ? 0 : id === 'path' ? -12 : kind === 'decor' ? half * .6 : 6 };
    this.w.ghost(spec);
    return [{ ...s, ok }];
  }

  // ------------------------------------------------------------ область Ивана
  /** Подсвечивает грядки, отданные Ивану: ярко, пока их выбирают, и тонкой обводкой, пока он работает. */
  private mine() {
    const { g } = this, s = g.s.helper, pick = this.tool === 'area';
    this.w.area(s.area && !g.visit && (pick || s.on) ? s.area.map(([x, y]) => { const o = g.home.at(x, y); return { x, y, w: o?.w ?? 2, h: o?.h ?? 2, ok: pick ? 'area' as const : 'mine' as const }; }) : []);
  }
  private mineT = 0;
  private toggleArea(o: Obj) {
    const h = this.g.s.helper, a = h.area ??= [], i = a.findIndex(p => p[0] === o.x && p[1] === o.y);
    if (i >= 0) a.splice(i, 1); else a.push([o.x, o.y]);
    if (!a.length) h.area = null;
    this.g.dirty++; this.sound(i >= 0 ? 'cancel' : 'queue'); this.ui.toolChanged();
  }

  // ------------------------------------------------------------ рамка
  private inFrame(a: { x: number; y: number }, b: { x: number; y: number }): [Act | 'area', number, number][] {
    const g = this.g, out: [Act | 'area', number, number][] = [], x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y), seen = new Set<Obj>();
    if (this.tool === 'area') { for (const o of g.home.objs) if (o.kind === 'plot' && o.x + o.w > x0 && o.x <= x1 && o.y + o.h > y0 && o.y <= y1) out.push(['area', o.x, o.y]); return out; }
    const free = this.tool === 'shovel';
    for (let y = Math.floor(y0 / 2) * 2, r = 0; y <= y1; y += free ? 2 : 1, r++) {
      const row: [Act, number, number][] = [];
      for (let x = Math.floor(x0 / 2) * 2; x <= x1; x += free ? 2 : 1) {
        const o = g.farm.at(x, y);
        if (o) { if (seen.has(o) || o.x + o.w <= x0 || o.y + o.h <= y0) continue; seen.add(o); }
        else if (!free) continue;
        const j = this.job(x, y, o);
        if (j) row.push(j);
      }
      out.push(...(r % 2 && free ? row.reverse() : row));
    }
    if (!free) { // змейкой по рядам, чтобы фермер меньше бегал
      out.sort((p, q) => p[2] - q[2] || p[1] - q[1]);
      const rows = new Map<number, [Act | 'area', number, number][]>();
      for (const p of out) rows.set(p[2], [...(rows.get(p[2]) || []), p]);
      return [...rows.values()].flatMap((r, i) => i % 2 ? r.reverse() : r);
    }
    return out;
  }
  private frameText(list: [Act | 'area', number, number][]) {
    const n = list.length, one = this.g.visit || this.tool === 'hand' ? 'hand' : ACT[this.tool] ?? this.tool, digs = list.filter(q => q[0] === 'dig').length;
    const price = this.g.visit || this.tool === 'area' ? 0 : digs * D.DIG_COST + (one === 'sow' && this.crop ? D.CROPS[this.crop].cost * n : one === 'fert' ? D.FERT_COST * n : 0);
    return n ? `${VERB[one] ?? 'Дел'}: ${n}${price ? ` · ${num(price)} ${plural(price, 'монета', 'монеты', 'монет')}` : ''}` : 'Здесь нечего делать';
  }

  // ------------------------------------------------------------ подсказка о предмете
  describe(o: Obj): string[] {
    const sp = this.g.visit?.real?.speed ?? this.g.s.opts.speed, t = (h: number) => realTime(h, sp);
    if (o.kind === 'plot') {
      if (o.state !== 'crop') return o.state === 'dug' ? ['Вскопанная грядка', 'Можно сажать'] : ['Урожай собран', `Вскопать: ${D.DIG_COST} монет`];
      const name = D.CROPS[o.id].name;
      if (o.withered) return [name, 'Засохло. Вскопай заново'];
      if (o.ready) return [name, 'Созрело! Пора собирать', `Засохнет через ${t(o.hours * 2 - o.age)}`];
      return [name, `Созреет через ${t(o.left())}`, o.wet > 0 ? 'Полито' : 'Просит полить', ...(o.fert ? ['Удобрено'] : []), ...(o.pest ? ['Вредитель мешает расти!'] : [])];
    }
    const i = info(o.kind, o.id);
    if (o.id === 'scarecrow') { const n = this.beds(o).length; return [i.name, 'Прогоняет ворон и жаб', n ? `Прикрывает ${n} ${plural(n, 'грядку', 'грядки', 'грядок')}` : 'Рядом пока нет грядок']; }
    if (o.kind === 'decor') return [i.name];
    if (o.kind === 'build') return o.state ? [i.name, D.RECIPES[o.state].name, o.ready ? 'Готово! Нажми, чтобы забрать' : `Осталось ${t(o.left())}`] : [i.name, 'Нажми, чтобы выбрать рецепт'];
    if (o.id === 'bee') { const f = this.g.farm; return [i.name, o.ready ? 'Мёд готов!' : `Мёд через ${t(o.left() / f.honey)}`, `Цветов для пчёл: ${f.flowers}`, f.honey < 2 ? 'Больше цветов, быстрее мёд' : 'Цветов вдоволь', ...(o.ready || o.cared ? [] : ['Можно проведать пчёл'])]; }
    return [i.name, o.ready ? `${i.product}: готово!` : `${i.product} через ${t(o.left())}`, ...(o.ready || o.cared ? [] : [o.kind === 'animal' ? 'Можно погладить' : 'Можно поухаживать'])];
  }

  /** Что сказать об Иване, когда на него навели. */
  private ivan(): string[] { const { on, love } = this.g.s.helper; return ['Иван', `Любовь ${Math.round(love * 100)}%`, ...(on ? [`Работает на ${Math.round(this.g.ivanPace * 100)}% скорости`] : []), 'Нажми, чтобы погладить']; }
  private about(px: number, py: number): string[] | null {
    const f = this.tool === 'move' || this.tool === 'remove' ? null : this.w.birdAt(px, py), n = f ? this.g.s.birds[f.id] : 0;
    if (f) return n ? [BIRDS[f.id].name, `Встреч: ${n}`] : ['Новая птица!', RARE[BIRDS[f.id].rare], 'Нажми, и она появится в альбоме'];
    const q = this.w.pick(px, py);
    return q.o ? this.describe(q.o) : q.folk && this.tool === 'hand' ? this.guests.about(q.folk) : q.ivan && this.tool === 'hand' ? this.ivan() : q.plant && this.tool === 'hand' && !this.g.visit ? ['Завод', this.g.canWork ? 'Нажми, чтобы войти' : this.g.shut ? 'Закрыт: его ещё доделывают' : `Откроется на ${PLANT_LEVEL} уровне`] : null;
  }

  // ------------------------------------------------------------ круг пугала
  private eye: Obj | null = null; private eyeT = 0;
  private note: { x: number; y: number; text: string } | null = null;       // подпись едет вместе с картой
  private beds(by: { cx: number; cy: number }) { return this.g.farm.objs.filter(o => o.kind === 'plot' && scares(by, o)); }
  /** Показать круг стоящего пугала: на него навели, нажали или держат палец. */
  private peek(o: Obj | null, ms = 0) {
    clearTimeout(this.eyeT); this.eye = o?.id === 'scarecrow' ? o : null;
    if (this.eye && ms) this.eyeT = window.setTimeout(() => this.peek(null), ms);
    this.refresh();
  }
  /** Круг защиты и грядки под ним. Пока пугало ставят, видны и круги тех, что уже стоят. */
  private guard(marks: Mark[], over?: Obj) {
    const { g, w } = this, s = (this.moving ?? (this.tool === 'place' ? this.thing : null))?.id === 'scarecrow' ? this.spot() : null;
    if (this.eye && g.farm.at(this.eye.x, this.eye.y) !== this.eye) this.eye = null;
    const by = s ? { cx: s.x + s.w / 2, cy: s.y + s.h / 2 } : this.moving || this.tool === 'place' ? null : this.eye ?? (over?.id === 'scarecrow' ? over : null);
    this.note = null;
    if (!by) { w.zone([]); return; }
    const beds = this.beds(by), n = beds.length;
    for (const o of beds) marks.push({ x: o.x, y: o.y, w: o.w, h: o.h, ok: 'soft' });
    w.zone([by, ...(s ? g.farm.objs.filter(o => o.id === 'scarecrow' && o !== this.moving) : [])]);
    if (s) this.note = { x: by.cx, y: by.cy, text: n ? `Прикроет ${n} ${plural(n, 'грядку', 'грядки', 'грядок')}` : 'Рядом нет грядок' };
  }

  // ------------------------------------------------------------ подсветка под курсором
  refresh() {
    const { w, g } = this, m = this.mouse, marks: Mark[] = [];
    let over: Obj | undefined;
    this.mine();
    if (this.mode === 'frame' && this.from && this.last) {
      const list = this.inFrame(this.from, this.last);
      w.frame(this.from, this.last);
      for (const [a, x, y] of list) { const o = g.farm.at(x, y); marks.push({ x, y, w: o?.w ?? 2, h: o?.h ?? 2, ok: a === 'area' ? 'area' : true }); }
      const p = w.screenOf(this.last.x + .5, this.last.y + .5); this.ui.label(this.frameText(list), p.x, p.y);
    } else {
      w.frame(null); this.ui.label(null);
      const ghost = this.drawGhost();
      if (ghost.length) marks.push(...ghost);
      else if (m && this.mode !== 'pan' && this.mode !== 'pinch' && !this.touchy) {
        const c = w.cell(m.x, m.y), n = g.farm.n, inside = c.x >= 0 && c.y >= 0 && c.x < n && c.y < n;
        if (this.tool === 'tractor') { if (inside) for (const [x, y] of g.tractorCells(this.rig, c.x, c.y)) marks.push({ x, y, w: 2, h: 2, ok: true }); }
        else if (ACT[this.tool] && !g.visit) { if (inside) { const o = g.farm.at(c.x, c.y), x = o ? o.x : Math.floor(c.x / 2) * 2, y = o ? o.y : Math.floor(c.y / 2) * 2; marks.push({ x, y, w: o?.w ?? 2, h: o?.h ?? 2, ok: !!(this.job(c.x, c.y) || this.instead(o)) }); } }
        else { const o = over = w.pick(m.x, m.y).o; if (o) marks.push({ x: o.x, y: o.y, w: o.w, h: o.h, ok: this.tool === 'remove' ? false : 'soft' }); }
      }
    }
    if (this.tool === 'cut' && this.only) for (const o of this.grown(this.only)) if (this.sim.find(o.x, o.y) < 0 && !marks.some(q => q.x === o.x && q.y === o.y)) marks.push({ x: o.x, y: o.y, w: o.w, h: o.h, ok: 'soft' });      // весь выбранный вид на виду
    this.guard(marks, over);
    w.hover(marks);
  }

  // ------------------------------------------------------------ касания и мышь
  bind(el: HTMLElement) {
    el.addEventListener('pointerdown', e => this.down(e, el));
    el.addEventListener('pointermove', e => this.move(e));
    el.addEventListener('pointerup', e => this.up(e));
    el.addEventListener('pointercancel', e => this.up(e, true));
    el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !this.pts.size) { this.mouse = null; this.ui.tip(null); this.refresh(); } });      // палец уходит после каждого тапа, подсказку это прятать не должно
    // окно открывается прямо в конце касания, и браузер прислал бы ему же нажатие: оно попало бы в кнопку под пальцем
    el.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    el.addEventListener('wheel', e => { e.preventDefault(); const k = Math.exp(-e.deltaY * (e.deltaMode ? .04 : .0011) * (e.ctrlKey ? 5 : 1)); this.w.zoom(k, e.clientX, e.clientY); this.refresh(); }, { passive: false });
    el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('keydown', e => this.key(e));
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }
  private down(e: PointerEvent, el: HTMLElement) {
    this.touchy = e.pointerType !== 'mouse';
    el.setPointerCapture(e.pointerId);
    this.w.stop(); this.ui.tip(null); this.ui.chat.rest();
    this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), button: e.button, type: e.pointerType });
    clearTimeout(this.hold);
    if (this.pts.size === 2) {
      if (this.mode === 'frame') this.from = this.last = null;
      this.mode = 'pinch'; this.pinch = this.span(); this.refresh();
      return;
    }
    if (this.pts.size > 2) return;
    this.mode = 'maybe'; this.track = [{ x: e.clientX, y: e.clientY, t: performance.now() }];
    if (this.touchy) { const x = e.clientX, y = e.clientY; this.hold = window.setTimeout(() => { if (this.mode !== 'maybe') return; const text = this.about(x, y); if (text) { this.mode = 'tip'; this.ui.tip(text, x, y); this.peek(this.w.pick(x, y).o ?? null); navigator.vibrate?.(12); } }, 420); }
  }
  private span() { const [a, b] = [...this.pts.values()]; return { d: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  private move(e: PointerEvent) {
    const p = this.pts.get(e.pointerId);
    if (!p) {
      if (e.pointerType !== 'mouse') return;
      this.touchy = false; this.mouse = { x: e.clientX, y: e.clientY };
      if (this.tool === 'place' || this.moving) this.ghostAt = this.w.cell(e.clientX, e.clientY);
      this.refresh();
      if (this.tool === 'place' || this.moving) this.ui.tip(null); else this.ui.tip(this.about(e.clientX, e.clientY), e.clientX, e.clientY);
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (!this.touchy) this.mouse = { x: p.x, y: p.y };
    if (this.mode === 'pinch' && this.pts.size >= 2) { const s = this.span(); this.w.pan(s.x - this.pinch.x, s.y - this.pinch.y); this.w.zoom(s.d / this.pinch.d, s.x, s.y); this.pinch = s; return; }
    if (this.mode === 'maybe') {
      if (Math.hypot(p.x - p.sx, p.y - p.sy) < (this.touchy ? 9 : 5)) return;
      clearTimeout(this.hold);
      this.mode = this.choose(p);
      if (this.mode === 'pan') { this.w.pan(p.x - p.sx, p.y - p.sy); this.refresh(); return; }
    }
    if (this.mode === 'pan') { this.w.pan(dx, dy); this.track.push({ x: p.x, y: p.y, t: performance.now() }); if (this.track.length > 6) this.track.shift(); }
    else if (this.mode === 'brush') this.sweep(p.x, p.y);
    else if (this.mode === 'frame') { this.last = this.w.cell(p.x, p.y); this.edge(p); this.refresh(); }
    else if (this.mode === 'ghost') { this.ghostAt = this.w.cell(p.x, p.y - (this.touchy ? 34 : 0)); this.refresh(); }
  }
  /** Что значит эта протяжка: двигать карту, вести кистью или обводить рамкой. */
  private choose(p: Touch): Mode {
    const { g } = this, c = this.w.cell(p.sx, p.sy), n = g.farm.n, inside = c.x >= -1 && c.y >= -1 && c.x <= n && c.y <= n;
    if (p.button > 0) return 'pan';
    if (this.moving || this.tool === 'place') { const s = this.spot(); return this.touchy && s && c.x >= s.x - 2 && c.y >= s.y - 2 && c.x <= s.x + s.w + 1 && c.y <= s.y + s.h + 1 ? 'ghost' : 'pan'; }
    if (this.frameOn && inside) { this.from = c; this.last = c; return 'frame'; }
    const o = g.farm.at(c.x, c.y);
    let brush = false;
    if (g.visit) brush = !!g.visitAct(o);
    else if (this.tool === 'hand') brush = !!o && (g.can('harvest', o, o.x, o.y) || g.can('collect', o, o.x, o.y));           // рукой протяжка собирает, остальное двигает карту
    else if (this.tool === 'tractor') brush = inside && g.tractorCells(this.rig, c.x, c.y).length > 0;
    else if (ACT[this.tool]) brush = !!this.job(c.x, c.y) || !!o && o.kind === 'plot';
    if (!brush) return 'pan';
    this.last = c; this.paintCell(c.x, c.y);
    return 'brush';
  }
  private sweep(px: number, py: number) {
    const c = this.w.cell(px, py), a = this.last ?? c, k = Math.max(Math.abs(c.x - a.x), Math.abs(c.y - a.y));
    for (let i = 1; i <= k; i++) this.paintCell(Math.round(a.x + (c.x - a.x) * i / k), Math.round(a.y + (c.y - a.y) * i / k));
    this.last = c; this.refresh();
  }
  private paintCell(x: number, y: number) {
    if (this.tool === 'tractor') { this.runTractor(x, y, false); return; }
    const o = this.g.farm.at(x, y), j = this.job(x, y, o);
    if (!j || this.sim.find(j[1], j[2]) >= 0) return;
    if (this.tool === 'hand' && !this.g.visit && j[0] !== 'harvest' && j[0] !== 'collect') return;
    this.queue(j);
  }
  /** У края экрана рамка сама двигает карту. */
  private edge(p: { x: number; y: number }) { const m = 36, dx = p.x < m ? 7 : p.x > this.w.W - m ? -7 : 0, dy = p.y < m ? 7 : p.y > this.w.H - m ? -7 : 0; if (dx || dy) this.w.pan(dx, dy); }
  private up(e: PointerEvent, lost = false) {
    const p = this.pts.get(e.pointerId), was = this.mode;
    this.pts.delete(e.pointerId); clearTimeout(this.hold);
    if (!p) return;
    if (was === 'pinch') { if (this.pts.size < 2) { const q = [...this.pts.values()][0]; if (q) { q.sx = q.x; q.sy = q.y; this.mode = 'pan'; this.track = []; } else this.mode = 'none'; } return; }
    if (this.pts.size) return;
    this.mode = 'none';
    if (was === 'pan' && this.track.length > 1) { const a = this.track[0], b = this.track[this.track.length - 1], dt = (b.t - a.t) / 1000; if (dt > .01 && performance.now() - b.t < 60) this.w.fling((b.x - a.x) / dt, (b.y - a.y) / dt); }
    if (was === 'frame' && this.from && this.last && !lost) this.applyFrame();
    if (was === 'maybe' && !lost) { if (p.button === 2) { this.cancel(); } else if (p.button === 0) this.tap(p.x, p.y); }
    if (was === 'tip') { this.ui.tip(null); this.peek(null); }
    this.from = this.last = null;
    this.refresh();
  }
  private applyFrame() {
    const list = this.inFrame(this.from!, this.last!), h = this.g.s.helper;
    if (this.tool === 'area') {
      const have = new Set((h.area ?? []).map(p => p.join())), add = list.filter(([, x, y]) => !have.has(`${x},${y}`));
      if (add.length) { h.area = [...(h.area ?? []), ...add.map(([, x, y]) => [x, y] as [number, number])]; this.g.dirty++; this.sound('queue'); }
      this.ui.toolChanged(); return;
    }
    // начинаем с ближнего к фермеру конца
    const me = this.sim.me, a = list[0], b = list[list.length - 1];
    if (a && b && Math.hypot(a[1] - me.x, a[2] - me.y) > Math.hypot(b[1] - me.x, b[2] - me.y)) list.reverse();
    let n = 0;
    for (const j of list) if (this.put(j as [Act, number, number])) n++;
    if (n) this.sound('queue'); else { this.g.toast('В рамке нечего делать', true); this.sound('error'); }
  }

  // ------------------------------------------------------------ клавиши
  private key(e: KeyboardEvent) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape' && this.ui.chat.isOpen && !this.ui.busy()) { this.ui.chat.close(); return; }
    if (e.code === 'Escape' && this.ui.popped) { this.ui.shut(); return; }
    if (e.code === 'Escape') { if (!this.ui.busy() && !this.cancel()) { if (this.sim.jobs.length || this.sim.rigLeft) { this.sim.stopAll(); this.sound('cancel'); } } return; }
    if (this.ui.busy()) return;
    if (/^(Arrow|Key[WASD]$)/.test(e.code)) { this.keys.add(e.code); e.preventDefault(); return; }
    const n = Number(e.key);
    if (n >= 1 && n <= TOOLS.length && !this.g.visit) { const t = TOOLS[n - 1][0]; if (t === 'sow') this.ui.seeds(); else if (t === 'cut') this.ui.cuts(); else this.set(t); this.sound('click'); }
    else if (e.code === 'KeyR') this.rotate(); else if (e.code === 'KeyF') this.toggleFrame(); else if (e.code === 'KeyB') this.ui.open('shop');
    else if (e.code === 'KeyH') this.ui.open('helper'); else if (e.key === 'Enter' && (this.moving || this.tool === 'place')) this.confirm();
    else if ((e.key === 'Enter' || e.code === 'KeyT') && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); this.ui.chat.open(); }
    else if (e.key === '+' || e.key === '=') this.w.zoom(1.2); else if (e.key === '-') this.w.zoom(1 / 1.2);
  }
  tick(dt: number) {
    if ((this.mineT -= dt) < 0) { this.mineT = .4; this.mine(); }
    if (this.note) { const p = this.w.screenOf(this.note.x, this.note.y); this.ui.label(this.note.text, p.x, p.y - 34 * this.w.cam.z); }
    if (this.keys.size && !this.ui.busy()) {
      const k = (a: string, b: string) => this.keys.has(a) || this.keys.has(b) ? 1 : 0, v = 760 * dt;
      this.w.pan((k('ArrowLeft', 'KeyA') - k('ArrowRight', 'KeyD')) * v, (k('ArrowUp', 'KeyW') - k('ArrowDown', 'KeyS')) * v);
    }
  }
  /** Палец или кнопка мыши сейчас на ферме. */
  get held() { return this.pts.size > 0; }
  /** Подпись над панелью: что сейчас в руках. */
  get holding(): { pic: string; text: string } | null {
    if (this.tool === 'sow' && this.crop) return { pic: 'item_' + this.crop, text: `Сажаем: ${D.CROPS[this.crop].name}` };
    if (this.tool === 'cut') return this.only ? { pic: 'item_' + this.only, text: `Срезаем: ${D.CROPS[this.only].name}` } : { pic: 'ui_sickle', text: 'Срезаем: нажимай на грядки или веди по ним' };
    if (this.tool === 'tractor') return { pic: `pic_tractor_${this.rig}`, text: `${D.TRACTORS[this.rig].name}${this.rig === 'sow' && this.crop ? ': ' + D.CROPS[this.crop].name.toLowerCase() : ''}` };
    if (this.tool === 'place' && this.thing) return { pic: thingPic(this.w.art, this.thing.kind, this.thing.id), text: `Ставим: ${info(this.thing.kind, this.thing.id).name}` };
    if (this.moving) return { pic: this.moving.kind === 'plot' ? 'ui_move' : thingPic(this.w.art, this.moving.kind, this.moving.id), text: `Переносим: ${this.moving.kind === 'plot' ? 'грядка' : info(this.moving.kind, this.moving.id).name.toLowerCase()}` };
    if (this.tool === 'area') return { pic: 'ui_helper', text: `Обведи грядки для Ивана${this.g.s.helper.area ? ': ' + this.g.s.helper.area.length : ''}` };
    return null;
  }
}
