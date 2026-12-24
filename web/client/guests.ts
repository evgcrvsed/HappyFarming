// Другие игроки на одной ферме со мной: показывает, где они и что делают, и рассказывает им о моих делах.
import { BitmapText, Container, Graphics, Text } from 'pixi.js';
import { Farm, Obj, type FarmDump, type Row } from '../shared/farm.ts';
import { isAid, type Ev, type Player } from '../shared/game.ts';
import { cleanRow, cleanWord, type Fx, type Move, type Soul, type Word } from '../shared/live.ts';
import { AWAY, IVAN } from '../shared/nick.ts';
import type { App } from './app.ts';
import { clamp } from './dom.ts';
import { post } from './net.ts';
import { Far, moveOf, type Walker } from './sim.ts';
import { Person, iso } from './views.ts';
import type { World } from './world.ts';

/** Иван хозяина: ключ, которого не может быть у игрока. */
/** Хозяина нет или игра у него свёрнута: созревшее ждёт и не сохнет. */
const resting = (s: Soul) => s.host && (s.state === 'off' || s.state === 'away');
interface People { room: string; list: Soul[]; home: number }
interface Said extends Word { who: string }
interface Full { who: string; farm: FarmDump; n: number; level: number; speed: number; season?: string; hours?: number }

/** Человек с другого экрана и табличка с его именем. */
export class Folk {
  k = new Far(); person: Person; name = ''; asleep = false;
  private w: World; private tag = new Container(); private z = 0;
  constructor(w: World, name: string, who: 'me' | 'ivan', look: Soul['look'] | null) {
    this.w = w; this.person = new Person(w, this.k, who, look); w.signs.addChild(this.tag);
    if (name) this.call(name);
  }
  /** Пишет имя на табличке. */
  call(name: string) {
    this.name = name; for (const c of this.tag.removeChildren()) c.destroy();
    const style = { fontFamily: 'Nunito Variable', fontSize: 28, fontWeight: '800' as const, fill: 0x6b4522 }, plain = /^[\p{Script=Latin}\p{Script=Cyrillic}\d .,!?()_-]*$/u.test(name), g = new Graphics();
    const tx = plain ? new BitmapText({ text: name, style }) : new Text({ text: name, style, resolution: 2 });          // смайлики и чужое письмо рисует браузер
    tx.anchor.set(.5); tx.scale.set(.5); tx.scale.set(.5 * Math.min(1, 190 / tx.width));
    const wide = tx.width / 2 + 9;
    g.roundRect(-wide, -11, wide * 2, 22, 11).fill({ color: 0xfffaf0, alpha: .94 }).stroke({ width: 1.6, color: 0xb98a58 });
    this.tag.addChild(g, tx);
  }
  tick(dt: number) {
    const { k, w, person: p } = this, [x, y] = iso(k.x, k.y);
    k.follow(dt, () => w.sim.on({ t: 'step', who: k, x: k.x, y: k.y }));
    p.show(k.seen); p.tick(dt);
    this.tag.visible = k.seen && w.seen(x, y, 120);
    this.tag.position.set(x, y - 88); this.tag.scale.set(1 / clamp(w.cam.z, .72, 1.15)); this.tag.alpha = this.asleep ? .7 : 1;
    if (this.asleep && k.seen && (this.z -= dt) < 0) { this.z = 1.5; w.sparks.fly('fx_zzz', { x: x + 12, y: y - 60, vx: 6, vy: -13, life: 2, size: 14, grow: .4 }); }
  }
  destroy() { this.person.destroy(); this.tag.destroy({ children: true }); }
}

export class Guests {
  /** Кто сейчас рядом, кроме меня самого. */
  souls: Soul[] = [];
  /** Сколько человек на моей ферме, даже если я сам не дома. */
  home = 0;
  private app: App;
  private room: string;                                        // чья это ферма; у соседа, которого придумала игра, пусто
  private last: People | null = null;                          // что сервер сказал о людях последним
  private at = new Map<string, { m: Move; t: number }>();      // последнее известие о каждом, чтобы вернуть его на место после перерисовки
  private entering = ''; private trip = 0; private early: [string, unknown][] = [];        // куда идём, который это переход и что пришло по дороге
  private lost: { act: string; x: number; y: number }[] = [];                             // помощь, которая не дошла
  private line: Promise<unknown> = Promise.resolve(); private asking = 0;          // просьбы о переходах идут строго по порядку
  // что рассказать остальным
  private rows = new Map<string, Obj | null>(); private fx: Fx[] = []; private hi = '';
  private toldPet = '';
  private n = 0; private told = [-1, -1]; private wait = 0; private busy = false;
  // что уже известно о грядках на чужой ферме
  private fresh = new Map<string, number>();

  constructor(app: App) {
    this.app = app; this.room = app.login;
    const { keeper, w } = app;
    keeper.more = () => ({ n: this.n });
    keeper.onAids = list => { for (const a of list) this.aided(a); };
    w.crew = () => this.show();
  }
  /** Кто-то сменил имя: он остаётся где был, меняется только табличка. */
  renamed(from: string, to: string) {
    const { folk } = this.app.w, q = folk.get(from), m = this.at.get(from);
    if (this.room === from) this.room = to;
    if (this.entering === from) this.entering = to;
    for (const s of [...this.souls, ...this.last?.list ?? []]) if (s.login === from) s.login = to;
    if (m) { this.at.delete(from); this.at.set(to, m); }
    if (q) { folk.delete(from); folk.set(to, q); q.call(to); }
  }
  private get near() { return this.souls.some(s => s.state === 'here' || s.state === 'away'); }
  /** Хозяин фермы, на которой я в гостях. */
  get host(): Soul | undefined { return this.app.g.visit?.real ? this.souls.find(s => s.host) : undefined; }

  // ------------------------------------------------------------ в гости и домой
  async visit(login: string) {
    if (this.entering === login) return;
    const { app } = this, trip = ++this.trip;
    this.entering = login; this.early = [];
    const r = await this.ask(login).catch(() => ({ no: 'Нет связи с сервером' }));
    if (trip !== this.trip) return;                              // за это время игрок передумал: пошёл домой или к другому
    const { early } = this, went = r.farm && app.keeper.status !== 'taken';
    if (went) {
      this.room = r.login; this.fresh.clear(); this.lost = []; this.souls = []; this.at.clear();
      app.enter({ ...r, live: !(r.list as Soul[]).some(resting) } as Player);
    } else if (r.no) app.ui.toast(r.no, true);
    this.entering = ''; this.early = [];
    if (went || this.last?.room === this.room) this.people(this.last?.room === this.room ? this.last! : r); else if (this.last) this.again();
    for (const [ev, d] of early) if (!went) this.hear(ev, d); else if (ev === 'word' || (d as Full).who === r.login && (d as Full).n > r.n) this.hear(ev, d, r.n);      // что случилось по дороге
  }
  private ask(to: string): Promise<any> {
    this.asking++;
    const next = this.line.then(() => post('visit', { lease: this.app.keeper.lease, to }, 9000)).finally(() => { this.asking--; });
    this.line = next.catch(() => {});
    return next;
  }
  /** Ушёл с чужой фермы: рядом снова те, кто у меня дома. out - ушёл к соседу, которого придумала игра: там других игроков нет. */
  leave(out = false) { this.trip++; this.entering = ''; this.early = []; this.lost = []; this.room = out ? '' : this.app.login; this.souls = []; this.at.clear(); this.told = [-1, -1]; this.last = null; this.ask(out ? '*' : '').catch(() => {}); }
  /** Связь моргнула: сервер мог забыть, где я, а на ферме могло что-то измениться. */
  private async again() {
    const v = this.app.g.visit;
    if (this.entering || this.asking) return;
    if (!v?.real) { if (v || this.last?.room !== this.room) this.ask(v ? AWAY : '').catch(() => {}); return; }
    const r = await this.ask(v.name).catch(() => null);
    if (r?.farm && this.app.g.visit === v) {
      this.fresh.clear(); this.full({ ...r, who: r.login }); this.told = [-1, -1];
      for (const a of this.lost.splice(0)) this.help(a.act, a.x, a.y);
    }
    else if (r?.no && this.app.g.visit === v) { this.app.ui.toast(r.no, true); this.app.goHome(); }
  }

  // ------------------------------------------------------------ что пришло с сервера
  hear(ev: string, d: any, from = 0) {
    if (ev === 'people') {
      this.last = d;
      if (d.room === this.room && !this.entering) this.people(d); else { this.home = d.home; this.again(); }      // сервер думает, что я в другом месте: поправляем
    }
    else if (ev === 'hello') { this.told = [-1, -1]; this.again(); }
    else if (ev === 'help') this.aided(d);
    else if (this.entering) this.early.push([ev, d]);
    else if (ev === 'word') this.word(d, from);
    else if (ev === 'farm') this.full(d);
  }
  private people(d: People) {
    const { app } = this, home = !app.g.visit, was = new Set(this.souls.map(s => s.login)), now = new Set(d.list.map(s => s.login)), known = this.last === d;
    if (home && known) {
      for (const s of d.list) if (!was.has(s.login)) { app.ui.toast(`К тебе в гости: ${s.login}`, false, 'ui_people'); app.snd.play('notify'); }
      for (const s of this.souls) if (!now.has(s.login)) app.ui.toast(`${s.login} возвращается домой`);
    }
    for (const s of d.list) { if (s.m && !this.at.has(s.login)) this.at.set(s.login, { m: s.m, t: performance.now() - (s.ago ?? 0) * 1000 }); if (s.ivan && !this.at.has(IVAN)) this.at.set(IVAN, { m: s.ivan, t: performance.now() - (s.iago ?? 0) * 1000 }); if (s.host && s.pet && !was.has(s.login)) app.sim.lead(s.pet, s.pago); }
    for (const k of [...this.at.keys()]) if (k !== IVAN && !now.has(k)) this.at.delete(k);
    if ([...now].some(l => !was.has(l)) || d.home > this.home) { this.told = [-1, -1]; this.toldPet = ''; }       // пришёл новый человек: расскажем ему, где мы стоим
    this.souls = d.list; this.home = d.home;
    const h = this.host, v = app.g.visit;
    if (v?.real && h?.state === 'off') app.sim.lead(null);
    if (v?.real && h) { v.real.live = !resting(h); if (v.level !== h.level) v.level = h.level; }
    this.show(); app.ui.refresh();
  }
  /** Расставляет людей по местам. Кто уже есть, того не трогает. */
  private show() {
    const { w } = this.app, want = new Set<string>();
    for (const s of this.souls) {
      if (s.state === 'out') continue;
      want.add(s.login);
      const look = JSON.stringify(s.look);
      let q = w.folk.get(s.login);
      if (q && JSON.stringify(q.person.look) !== look) { q.destroy(); w.folk.delete(s.login); q = undefined; }
      if (!q) { q = new Folk(w, s.login, 'me', s.look); w.folk.set(s.login, q); this.place(s.login, q); }
      if (s.state === 'off') { q.k.put(-1.3, 2.6); this.at.delete(s.login); }              // хозяина нет в игре: дремлет у крыльца
      q.asleep = s.state !== 'here';
    }
    const h = this.host;
    if (h && h.state !== 'off') { want.add(IVAN); if (!w.folk.has(IVAN)) { const q = new Folk(w, '', 'ivan', null); w.folk.set(IVAN, q); this.place(IVAN, q); } } else this.at.delete(IVAN);
    for (const [k, q] of w.folk) if (!want.has(k)) { q.destroy(); w.folk.delete(k); }
  }
  private place(k: string, q: Folk) { const a = this.at.get(k); if (a) q.k.take(a.m, (performance.now() - a.t) / 1000); }
  private moved(k: string, m: Move) { this.at.set(k, { m, t: performance.now() }); this.app.w.folk.get(k)?.k.take(m); }

  private word(d: Said, from: number) {
    const { app } = this, { w, g } = app, c = cleanWord(d);
    if (c.m && this.souls.some(s => s.login === d.who)) this.moved(d.who, c.m);
    if (c.hi && !app.ui.chat.muted(d.who)) {
      const a = w.folk.get(d.who)?.k, me = c.hi === app.login, b = me ? app.sim.me : w.folk.get(c.hi)?.k;
      for (const q of [a, b]) if (q) w.sparks.love(...iso(q.x, q.y), 4);
      if (me && a) { app.ui.toast(`${d.who} машет тебе!`, false, 'ui_heart'); app.snd.play('stroke'); if (!app.sim.jobs.length) app.sim.me.face(a); }
    }
    if (!g.visit?.real || d.who !== this.room) return;
    if (c.ivan) this.moved(IVAN, c.ivan);
    if (c.pet) app.sim.lead(c.pet);
    const n = c.n ?? 0;
    if (n > from) {
      for (const [x, y] of c.gone ?? []) this.gone(x, y, n);
      for (const r of c.rows ?? []) this.row(r, n);
    }
    for (const e of c.fx ?? []) app.event(e as Ev);
  }

  // ------------------------------------------------------------ ферма, на которой я в гостях
  private gone(x: number, y: number, n: number) {
    const f = this.app.g.visit!.farm, o = f.at(x, y);
    this.fresh.set(x + ',' + y, n);
    if (o && o.x === x && o.y === y) { f.remove(o); this.app.w.event({ t: 'obj', o, how: 'remove' }); }
  }
  /** Предмет на чужой ферме изменился или появился. */
  private row(r: Row, n: number) {
    const { w, g } = this.app, f = g.visit!.farm, c = cleanRow(r, f.n);
    if (!c) return;
    const q = new Obj(...(c as [never, string, number, number, number, number])), old = f.at(q.x, q.y);
    if (n) this.fresh.set(q.x + ',' + q.y, n);
    if (old && old.x === q.x && old.y === q.y && old.kind === q.kind && old.w === q.w && old.h === q.h && (q.kind === 'plot' || old.id === q.id)) {
      const look = (o: Obj) => [o.id, o.state, o.fert, o.pest, o.cared, o.rot, o.wet > 0, o.hours ? o.stage : 0].join(), was = look(old);
      Object.assign(old, { id: q.id, age: q.age, state: q.state, wet: q.wet, fert: q.fert, pest: q.pest, cared: q.cared, rot: q.rot, prev: q.prev });
      if (n || look(old) !== was) w.event({ t: 'obj', o: old, how: 'change' });
      return;
    }
    const over = new Set<Obj>();
    for (let x = q.x; x < q.x + q.w; x++) for (let y = q.y; y < q.y + q.h; y++) { const o = f.at(x, y); if (o) over.add(o); }
    for (const o of over) { f.remove(o); w.event({ t: 'obj', o, how: 'remove' }); }
    f.add(q); w.event({ t: 'obj', o: q, how: 'add' });
  }
  /** Вся ферма целиком: приходит после каждого сохранения хозяина и ставит на место всё, что потерялось по дороге. */
  private full(d: Full) {
    const { app } = this, v = app.g.visit;
    if (!v?.real || !d.farm || d.who !== v.name) return;
    v.real.speed = d.speed; v.real.season = d.season; v.real.hours = d.hours; v.level = d.level;
    if (d.farm.size !== v.farm.size) { v.farm = Farm.load(d.farm); this.fresh.clear(); app.w.load(); return; }
    const later = (x: number, y: number) => (this.fresh.get(x + ',' + y) ?? 0) > d.n, keep = new Set(d.farm.objs.map(r => r[2] + ',' + r[3]));
    for (const o of [...v.farm.objs]) if (!keep.has(o.x + ',' + o.y) && !later(o.x, o.y)) { v.farm.remove(o); app.w.event({ t: 'obj', o, how: 'remove' }); }
    for (const r of d.farm.objs) if (!later(r[2] as number, r[3] as number)) this.row(r, 0);
    v.farm.bloom = clamp(Number(d.farm.bloom) || 0, 0, 1);
    for (const [k, n] of this.fresh) if (n <= d.n) this.fresh.delete(k);
  }

  // ------------------------------------------------------------ помощь и приветствия
  /** Я помог хозяину. Связь моргнула - повторим, когда вернёмся на его ферму. */
  help(act: string, x: number, y: number) {
    const { room } = this, later = () => { if (this.room !== room || this.lost.length > 8) return; this.lost.push({ act, x, y }); setTimeout(() => { if (this.lost.length) this.again(); }, 3000); };
    post('help', { lease: this.app.keeper.lease, act, x, y }).then(r => { if (r.lost) later(); }, later);
  }
  /** Мне помогли на моей ферме. */
  private aided(d: { who: string; act: unknown; x: number; y: number }) {
    const { g, ui, keeper } = this.app;
    if (!isAid(d.act)) return;
    const pest = g.home.at(d.x, d.y)?.pest;
    if (!g.helped(d.act, d.x, d.y)) return;
    ui.toast(`${d.who} ${d.act === 'water' ? 'поливает твою грядку' : d.act === 'fert' ? 'удобряет твою грядку' : pest === 'toad' ? 'прогоняет жабу' : 'прогоняет ворону'}`, false, 'ui_people');
    if (document.hidden) keeper.save().catch(() => {});
  }
  /** Нажали на другого игрока: мой фермер машет ему, и у обоих видны сердечки. */
  greet(k: string) {
    const { w, sim, snd, ui } = this.app, q = w.folk.get(k);
    if (!q) return;
    if (k === IVAN) { q.k.back = false; if (!q.k.moving) q.k.start('stand', 1.1); w.sparks.love(...iso(q.k.x, q.k.y), 4); snd.play('stroke'); return; }
    if (q.asleep) { ui.toast(this.souls.find(s => s.login === k)?.state === 'off' ? `${k} сейчас не в игре` : `${k} ненадолго отходит`); return; }
    if (sim.phase === 'idle' && !sim.stroll) { sim.me.face(q.k); sim.me.start('stand', 1.3); }
    for (const p of [sim.me, q.k] as Walker[]) w.sparks.love(...iso(p.x, p.y), 4);
    this.hi = k; snd.play('stroke');
  }
  /** Что сказать о человеке, когда на него навели. */
  about(k: string): string[] {
    const s = this.souls.find(q => q.login === k);
    return !s ? ['Иван', `Помогает: ${this.room}`] : [s.login, `Уровень ${s.level}`, s.state === 'off' ? 'Сейчас не в игре' : s.state === 'away' ? 'Ненадолго отходит' : 'Нажми, чтобы помахать'];
  }

  // ------------------------------------------------------------ рассказ о себе
  /** Перемены у меня дома. Пока смотреть на них некому, ничего не копим: пришедший получит ферму целиком. */
  echo(e: Ev | { t: 'gone'; x: number; y: number }) {
    if (!this.home) return;
    if (e.t === 'gone') this.rows.set(e.x + ',' + e.y, null);
    else if (e.t === 'obj') this.rows.set(e.o.x + ',' + e.o.y, e.how === 'remove' ? null : e.o);
    else if (e.t === 'fx' && this.fx.length < 40) this.fx.push({ t: 'fx', kind: e.kind, x: e.x, y: e.y, ...(e.id ? { id: e.id } : {}) });
    else if (e.t === 'sound' && e.x !== undefined && this.fx.length < 40) this.fx.push({ t: 'sound', id: e.id, x: e.x, y: e.y! });
  }
  tick(dt: number) {
    const { sim, keeper } = this.app, { near } = this;
    if ((this.wait -= dt) > 0 || this.busy || !near && !this.home) return;
    const say: Word = {};
    if (near && sim.me.turn !== this.told[0]) { this.told[0] = sim.me.turn; say.m = moveOf(sim.me); }
    if (near && this.hi) { say.hi = this.hi; this.hi = ''; }
    if (this.home) {
      if (sim.ivan.turn !== this.told[1]) { this.told[1] = sim.ivan.turn; say.ivan = moveOf(sim.ivan); }
      const pet = sim.pet.turn + sim.mood;
      if (pet !== this.toldPet) { this.toldPet = pet; say.pet = { ...moveOf(sim.pet), pose: 'stand', hi: false, mood: sim.mood }; }
      if (this.rows.size) {
        const rows: Row[] = [], gone: [number, number][] = [];
        for (const [k, o] of this.rows) if (o) rows.push(o.dump()); else gone.push(k.split(',').map(Number) as [number, number]);
        this.rows.clear(); this.n++; Object.assign(say, { rows, gone, n: this.n });
      }
      if (this.fx.length) { say.fx = this.fx; this.fx = []; }
    }
    if (!Object.keys(say).length) return;
    this.wait = .1; this.busy = true;
    post('word', { lease: keeper.lease, ...say }, 5000).catch(() => { this.told = [-1, -1]; this.toldPet = ''; this.wait = 2; }).finally(() => { this.busy = false; });
  }
}
