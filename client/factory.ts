// Завод: вход и выход, стройка пальцем и мышью, настройка станков, книга рецептов, заказы и чертежи. Правила лежат в shared/works.ts, картинка в hall.ts.
import { buyable, coins, D, FUEL, GOODS, itemName, MACHINES, MAKES, madeBy, num, pieceCost, pieces, plural, SUPPLY, usedIn, type Group, type Make } from '../shared/data.ts';
import { PLANT_LEVEL } from '../shared/game.ts';
import { BOOST, BUNKER, DX, DY, HALLS, Line, Maker, NEED, Out, PLANS, READY, STATES, Steam, TOP, UPGRADE, Unit, Works, type Plan, type WorkEv } from '../shared/works.ts';
import type { App } from './app.ts';
import { DRAWN, icon, type Art } from './assets.ts';
import { add, clamp, h, type Kid } from './dom.ts';
import { rig } from './forge.ts';
import { Hall, type Ghost, type Mark } from './hall.ts';

type Tool = 'hand' | 'build' | 'move' | 'cut' | 'copy' | 'stamp';
const GROUPS: [Group, string][] = [['move', 'Ленты'], ['store', 'Склад и продажа'], ['make', 'Станки'], ['power', 'Энергия']];
const CATS: [string, string][] = [['base', 'Основа'], ['dairy', 'Молочное'], ['sauce', 'Соусы'], ['bake', 'Выпечка'], ['hot', 'Горячее'], ['snack', 'Закуски'], ['sweet', 'Сладкое'], ['drink', 'Напитки'], ['pack', 'Тара'], ['packed', 'В упаковке'], ['home', 'Для дома'], ['set', 'Наборы']];
const G = (d: string, w = 3.4) => `<path d="${d}" fill="none" stroke="#a9683a" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** Значок завода для кнопок. */
const PLANT = '<path d="M5 35V19l9 5v-5l9 5v-5l9 5V8h5v27z" fill="#e8a36a" stroke="#a9683a" stroke-width="2.6" stroke-linejoin="round"/><path d="M11 29h4M19 29h4M27 29h4" stroke="#fff3d8" stroke-width="3" stroke-linecap="round"/><path d="M34 5q2-3 5-2" fill="none" stroke="#b9a7a0" stroke-width="2.4" stroke-linecap="round"/>';
export const plantIcon = (art: Art, n: number) => icon(art, 'ui_works', n);
const PICS = {
  book: G('M20 10q-6-5-14-3v24q8-2 14 3 6-5 14-3V7q-8-2-14 3zM20 10v24M11 14h4M11 20h4M25 14h4M25 20h4', 2.8), deals: G('M9 6h22v28H9zM14 13h12M14 20h12M14 27h7', 2.8), plans: G('M6 9h28v22H6zM6 17h12v14M18 9v8h9v7h7', 2.8), hall: G('M5 34V16l15-9 15 9v18zM15 34V23h10v11', 3), help: G('M13 14q0-7 7-7t7 6q0 5-7 8v4M20 32v.6', 4.4),
  move: G('M20 5v30M5 20h30M20 5l-5 5M20 5l5 5M20 35l-5-5M20 35l5-5M5 20l5-5M5 20l5 5M35 20l-5-5M35 20l-5 5', 3), copy: G('M7 7h18v18H7zM15 29v4h18V15h-4', 3), cut: G('M9 11h22M16 11V7h8v4M12 11l2 22h12l2-22M17 17v10M23 17v10', 3), undo: G('M13 9l-7 7 7 7M7 16h16q10 0 10 9t-9 8h-6', 3.6), rot: G('M31 13A13 13 0 1 0 33 23M33 7v8h-8', 3.6), bolt: '<path d="M23 4L8 23h10l-3 13 17-21H21z" fill="#f2b73a" stroke="#b9791f" stroke-width="2.4" stroke-linejoin="round"/>',
};
// пока художник их не нарисовал, берутся эти; пришлёт свои, и они сменятся сами
for (const [k, d] of [['ui_works', PLANT], ...Object.entries(PICS).map(([k, d]) => ['ui_works_' + k, d])]) DRAWN[k] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">${d}</svg>`;
const SIDES = ['Вправо вниз', 'Влево вниз', 'Влево вверх', 'Вправо вверх'], ARROW = [45, 135, 225, 315];
const MODES: [number, string, string][] = [[0, 'Склад, потом докупать', 'Сначала берёт своё, а когда кончится, заказывает'], [1, 'Только со склада', 'Ничего не покупает'], [2, 'Только покупать', 'Твой урожай не трогает']];

export class Factory {
  private app: App; hall!: Hall; on = false;
  el = h('div', { id: 'works', hidden: true });
  private pad = h('div', { class: 'wpad' }); private e: Record<string, HTMLElement> = {};
  private tool: Tool = 'hand'; private what = 'belt'; private rot = 0; private group: Group = 'move'; private plan: Plan | null = null; private lifted: Unit | null = null;
  /** Последняя настройка каждого станка: следующий такой же ставится сразу с ней. */
  private last = new Map<string, { set: string; num: number }>();
  private pts = new Map<number, { x: number; y: number; sx: number; sy: number; b: number }>(); private mode: '' | 'maybe' | 'pan' | 'pinch' | 'lay' | 'cut' | 'frame' = ''; private touchy = false; private mouse: { x: number; y: number } | null = null; private from: { x: number; y: number } | null = null; private at: { x: number; y: number } | null = null; private fresh = new Set<string>(); private track: { x: number; y: number; t: number }[] = []; private span = { d: 1, x: 0, y: 0 };
  private key = ''; private slow = 0; private find = ''; private shelf = ''; private news: string[] = []; private newsT = 0; private keys = new Set<string>();
  /** Что обновлять в открытом окне каждую долю секунды. */
  private beats: (() => void)[] = [];
  /** Завод вырос, но открыто другое окно: поздравление подождёт. */
  private grew = 0;

  constructor(app: App) { this.app = app; this.build(); document.body.append(this.pad, this.el); this.pad.hidden = true; this.bind(); }
  private get w(): Works { return this.app.g.works!; }
  private get art() { return this.app.art; }
  /** Станок картинкой. */
  private rig(id: string, size: number) { return rig(this.art, id, size); }
  /** Значок: нарисованный (ui_works_book) или свой. */
  private pic(k: keyof typeof PICS, n = 26) { return icon(this.art, 'ui_works_' + k, n); }
  private snd(id: string) { this.app.snd.play(id); }
  /** Куда всплывают сообщения, пока открыт завод. */
  get toasts() { return this.e.toasts; }
  private say(text: string, bad = false) { this.app.ui.toast(text, bad, '', this.e.toasts); if (bad) this.snd('error'); }

  // ------------------------------------------------------------ вход и выход
  enter() {
    const { app } = this, { g } = app;
    if (this.on) return;
    if (!g.canWork) { app.ui.toast(`Завод откроется на ${PLANT_LEVEL} уровне`, true); return; }
    const first = !g.works; g.openPlant(); this.hook();
    this.hall ??= new Hall(app); this.on = true; app.play.cancel(); app.ui.shut(); app.ui.tip(null); app.ui.win.close();
    this.el.hidden = this.pad.hidden = false; document.body.classList.add('works'); this.hall.resize(); app.fog(); this.snd('tab');
    this.set('hand'); this.palette(); this.refresh(); this.fit();
    if (first || !g.s.seen.includes('works')) app.ui.open('works-help');
  }
  leave() { if (!this.on) return; const { app } = this; this.on = false; this.set('hand'); this.grew = 0; app.w.idle(); this.el.hidden = this.pad.hidden = true; document.body.classList.remove('works'); app.ui.win.close(); app.fog(); this.snd('tab'); app.ui.refresh(); }
  /** Весь цех между верхней плашкой и палитрой. */
  private fit(now = true) { const { top, dock } = this.e; this.hall.fit(now, top.getBoundingClientRect().bottom, innerHeight - dock.getBoundingClientRect().top); }
  /** Правила сменились (пришло свежее сохранение): слушаем новый завод. */
  hook() { const { g } = this.app; if (g.works) g.works.on = e => this.hear(e); if (this.on) { if (g.works) this.set('hand'); else this.leave(); } }
  private hear(e: WorkEv) {
    if (e.t === 'level') { this.app.snd.play('level'); this.news = []; if (this.on) { this.e.toasts.replaceChildren(); this.say(`Завод вырос до ${e.lvl} уровня! Открылось новое`); this.palette(); this.grew = e.lvl; } else this.app.ui.toast(`Завод вырос до ${e.lvl} уровня`, false); }
    if (!this.on) return;
    if (e.t === 'order') this.hall.ordered(); else if (e.t === 'sold') this.hall.sold(e.u, e.gold);
    else if (e.t === 'new') { this.news.push(e.item); }
  }

  // ------------------------------------------------------------ панели
  private btn(p: Kid, label: string, fn: () => void, cls = '') { return h('button', { class: 'wbtn ' + cls, type: 'button', 'aria-label': label, 'data-tip': label, onclick: (q: Event) => { this.snd('click'); fn(); (q.currentTarget as HTMLElement).blur(); } }, p); }
  private build() {
    const e = this.e, open = (n: string) => () => this.app.ui.open(n);
    e.top = h('header', { class: 'wtop panel' }, h('button', { class: 'wlvl', type: 'button', onclick: open('works-hall') }, plantIcon(this.art, 34), e.lvl = h('b')), h('div', { class: 'wname' }, e.name = h('b'), h('div', { class: 'bar xp' }, e.xp = h('i'), e.xpT = h('span'))),
      e.pow = h('div', { class: 'wstat', 'data-tip': 'Энергия: сколько нужно и сколько есть' }, this.pic('bolt', 22), e.powT = h('b')), e.gain = h('div', { class: 'wstat', 'data-tip': 'Прибыль за минуту' }, e.gainT = h('b'), h('small', {}, 'в минуту')));
    e.side = h('nav', { class: 'wside' }, ([['book', 'Рецепты'], ['deals', 'Заказы'], ['plans', 'Чертежи'], ['hall', 'Цех'], ['help', 'Помощь']] as const).map(([k, t]) => { const b = this.btn([this.pic(k, 28), h('span', {}, t)], t, open('works-' + k), 'big'); if (k === 'deals') b.append(e.badge = h('em', { class: 'badge', hidden: true })); return b; }));
    e.home = h('button', { class: 'btn whome', type: 'button', onclick: () => this.leave() }, h('span', {}, 'На ферму'));
    e.toasts = h('div', { class: 'toasts' }); e.hold = h('div', { class: 'hold panel', hidden: true }); e.tools = h('div', { class: 'wtools' }); e.tabs = h('div', { class: 'wtabs' }); e.row = h('div', { class: 'wrow' });
    e.dock = h('div', { class: 'wdock' }, e.toasts, e.hold, h('div', { class: 'wpal panel' }, h('div', { class: 'whead' }, e.tools, e.tabs), e.row));
    e.row.addEventListener('wheel', w => { if (e.row.scrollWidth > e.row.clientWidth && Math.abs(w.deltaY) > Math.abs(w.deltaX)) { e.row.scrollLeft += w.deltaY * (w.deltaMode ? 30 : 1); w.preventDefault(); } }, { passive: false });
    this.el.append(e.top, e.side, e.home, e.dock);
  }
  private palette() {
    const { w, e } = this, tool = (k: Tool, p: Kid, t: string) => { const b = this.btn(p, t, () => this.set(this.tool === k ? 'hand' : k)); b.dataset.tool = k; return b; };
    if (!e.home.querySelector('.ic')) e.home.prepend(icon(this.art, 'ui_home', 24));
    e.tools.replaceChildren(tool('hand', icon(this.art, 'ui_hand', 24), 'Рука: нажми на станок, чтобы настроить'), tool('move', this.pic('move', 22), 'Передвинуть станок'), tool('copy', this.pic('copy', 22), 'Обвести и скопировать кусок цеха'), tool('cut', this.pic('cut', 22), 'Разобрать: монеты вернутся полностью'), e.undo = this.btn(this.pic('undo', 22), 'Отменить последнее (Ctrl+Z)', () => this.undo()));
    e.tabs.replaceChildren(...GROUPS.map(([k, t]) => { const b = h('button', { class: 'chip', type: 'button', 'aria-pressed': String(k === this.group), onclick: () => { this.group = k; this.snd('tab'); this.palette(); } }, t); return b; }));
    const all = Object.entries(MACHINES).filter(([, m]) => m.group === this.group).sort((a, b) => a[1].lvl - b[1].lvl);
    e.row.replaceChildren(...all.map(([id, m]) => { const shut = m.lvl > w.p.lvl; return h('button', { class: 'wdev' + (shut ? ' shut' : ''), type: 'button', 'data-id': id, 'data-tip': m.about, onclick: () => { if (shut) { this.say(`${m.name}: откроется на ${m.lvl} уровне завода`, true); return; } this.snd('click'); this.take(id); } }, this.rig(id, 46), h('b', {}, m.name), shut ? h('small', {}, `уровень ${m.lvl}`) : this.app.ui.win.price(m.cost)); }));
    this.pressed();
  }
  private pressed() { for (const b of this.e.tools.querySelectorAll<HTMLElement>('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === this.tool)); for (const b of this.e.row.querySelectorAll<HTMLElement>('.wdev')) b.setAttribute('aria-pressed', String(this.tool === 'build' && b.dataset.id === this.what)); }
  private set(t: Tool) { if (this.mode === 'lay' || this.mode === 'cut' || this.mode === 'frame') this.finish(true); this.tool = t; this.lifted = null; if (t !== 'stamp') this.plan = null; this.from = this.at = null; if (this.hall) this.hall.build = t !== 'hand'; this.pressed(); this.held(); this.paint(); }
  /** Взять станок в руки. */
  private take(id: string, set?: string, num = 0, rot = this.rot) { this.what = id; this.rot = rot; if (set !== undefined) this.last.set(id, { set, num }); this.group = MACHINES[id].group; this.set('build'); }
  private undo() { const no = this.w.undo(); if (no) this.say(no, true); else { this.snd('cancel'); if (this.lifted) { this.lifted = null; this.held(); } this.touch(); } this.paint(); }
  private touch() { this.app.g.dirty++; this.refresh(); }
  /** Подсказка над палитрой: что сейчас в руках. */
  private held() {
    const { e, tool, what } = this, small = (p: Kid, t: string, fn: () => void, cls = '') => h('button', { class: 'btn small ' + cls, type: 'button', 'aria-label': t, onclick: () => { this.snd('click'); fn(); } }, p, h('span', { class: 'wide' }, t)), out: Kid[] = [], spin = () => small(this.pic('rot', 18), 'Повернуть', () => this.spin(), 'blue');
    e.hold.hidden = tool === 'hand';
    if (tool === 'build') { const m = MACHINES[what], set = this.last.get(what)?.set, belt = what === 'belt' || what === 'fast'; out.push(this.rig(what, 34), h('span', { class: 'what' }, belt ? 'Веди по полу, лента ляжет следом' : m.name + (set ? `: ${(MAKES[set] ? itemName(Object.keys(MAKES[set].gives)[0]) : itemName(set)).toLowerCase()}` : ''))); if (belt || what === 'out' || what === 'bridge') out.push(spin()); }
    else if (tool === 'stamp' && this.plan) out.push(this.pic('plans', 26), h('span', { class: 'what' }, this.plan.name || 'Скопировано', ' ', this.app.ui.win.price(Works.planCost(this.plan))), spin(), READY.includes(this.plan) || this.w.p.plans.includes(this.plan) ? null : small(this.pic('plans', 18), 'Сохранить', () => this.keep()));
    else out.push(this.pic(tool === 'move' ? 'move' : tool === 'copy' ? 'copy' : 'cut', 26), h('span', { class: 'what' }, tool === 'move' ? this.lifted ? 'Нажми, куда поставить' : 'Нажми на станок, который двигаем' : tool === 'copy' ? 'Обведи станки и ленты' : 'Нажимай или веди: всё разберётся'), ...(this.lifted ? [spin()] : []));
    out.push(small('✕', 'Готово', () => this.set('hand'), 'orange')); e.hold.replaceChildren(); add(e.hold, out);
  }
  private spin() { if (this.tool === 'stamp' && this.plan) this.plan = Works.spin(this.plan); else this.rot = (this.rot + 1) & 3; this.snd('click'); this.paint(); }
  private keep() { const { plans } = this.w.p; if (!this.plan) return; if (plans.length >= PLANS) { this.say('Больше чертежей не помещается, удали ненужный', true); return; } this.plan = { ...this.plan, name: `Чертёж ${plans.length + 1}` }; plans.push(this.plan); this.say('Чертёж сохранён'); this.touch(); this.held(); }

  // ------------------------------------------------------------ касания и мышь
  private bind() {
    const el = this.pad;
    el.addEventListener('pointerdown', e => {
      this.touchy = e.pointerType !== 'mouse'; el.setPointerCapture(e.pointerId); this.hall.stop(); this.app.ui.tip(null); this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, b: e.button });
      if (this.pts.size === 2) { this.finish(true); this.mode = 'pinch'; this.span = this.pinch(); return; }
      if (this.pts.size === 1) { this.mode = 'maybe'; this.track = [{ x: e.clientX, y: e.clientY, t: performance.now() }]; }
    });
    el.addEventListener('pointermove', e => {
      const p = this.pts.get(e.pointerId);
      if (!p) { if (e.pointerType === 'mouse') { this.touchy = false; this.mouse = { x: e.clientX, y: e.clientY }; this.paint(); this.hint(e.clientX, e.clientY); } return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (!this.touchy) this.mouse = { x: p.x, y: p.y };
      if (this.mode === 'pinch' && this.pts.size > 1) { const s = this.pinch(); this.hall.pan(s.x - this.span.x, s.y - this.span.y); this.hall.zoom(s.d / this.span.d, s.x, s.y); this.span = s; return; }
      if (this.mode === 'maybe') { if (Math.hypot(p.x - p.sx, p.y - p.sy) < (this.touchy ? 9 : 4)) return; this.mode = this.choose(p); if (this.mode === 'pan') this.hall.pan(p.x - p.sx, p.y - p.sy); }
      else if (this.mode === 'pan') { this.hall.pan(dx, dy); this.track.push({ x: p.x, y: p.y, t: performance.now() }); if (this.track.length > 6) this.track.shift(); return; }
      const c = this.hall.cell(p.x, p.y); if (this.mode === 'lay') this.lay(c); else if (this.mode === 'cut') this.cut(this.hall.cell(p.x - this.grab.x, p.y - this.grab.y)); else if (this.mode === 'frame') { this.at = c; this.paint(); }
    });
    const up = (e: PointerEvent, lost = false) => {
      const p = this.pts.get(e.pointerId), was = this.mode; this.pts.delete(e.pointerId); if (!p) return;
      if (was === 'pinch') { this.mode = this.pts.size ? 'pan' : ''; const q = [...this.pts.values()][0]; if (q) { q.sx = q.x; q.sy = q.y; this.track = []; } return; }
      if (this.pts.size) return;
      if (was === 'pan' && this.track.length > 1) { const a = this.track[0], b = this.track[this.track.length - 1], dt = (b.t - a.t) / 1000; if (dt > .01 && performance.now() - b.t < 60) this.hall.fling((b.x - a.x) / dt, (b.y - a.y) / dt); }
      if (was === 'maybe' && !lost) { if (p.b === 2) { if (this.tool === 'hand') { const u = this.hall.pick(p.x, p.y); if (u) this.copyOf(u); } else this.set('hand'); } else if (p.b === 0) this.tap(p.x, p.y); }
      this.finish(lost);
    };
    el.addEventListener('pointerup', e => up(e)); el.addEventListener('pointercancel', e => up(e, true));
    el.addEventListener('pointerleave', () => { if (!this.pts.size) { this.mouse = null; this.app.ui.tip(null); this.paint(); } });
    el.addEventListener('wheel', e => { e.preventDefault(); this.hall.zoom(Math.exp(-e.deltaY * (e.deltaMode ? .04 : .0011) * (e.ctrlKey ? 5 : 1)), e.clientX, e.clientY); this.paint(); }, { passive: false });
    el.addEventListener('contextmenu', e => e.preventDefault()); el.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    addEventListener('keydown', e => this.press(e)); addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear()); addEventListener('resize', () => { if (!this.on) return; const was = this.hall.W > this.hall.H; this.hall.resize(); if (was !== this.hall.W > this.hall.H) setTimeout(() => this.on && this.fit(), 80); });
  }
  private pinch() { const [a, b] = [...this.pts.values()]; return { d: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  private inside(c: { x: number; y: number }) { return c.x >= 0 && c.y >= 0 && c.x < this.w.W && c.y < this.w.H; }
  private choose(p: { sx: number; sy: number; b: number }) {
    const c = this.hall.cell(p.sx, p.sy); if (p.b) return 'pan';
    if (this.tool === 'build' && (this.what === 'belt' || this.what === 'fast') && this.inside(c)) { this.w.batch(true); this.fresh.clear(); this.from = null; this.lay(c); return 'lay'; }
    if (this.tool === 'cut') {          // начинаем с того станка, который подсвечен, и дальше ведём по его основанию
      const u = this.hall.pick(p.sx, p.sy), s = u && u !== this.w.at(c.x, c.y) ? this.hall.screenOf(u.cx, u.cy) : null; this.grab = s ? { x: p.sx - s.x, y: p.sy - s.y } : { x: 0, y: 0 };
      if (u || this.inside(c)) { this.w.batch(true); this.cut(u ?? c); return 'cut'; }
    }
    if (this.tool === 'copy') { this.from = this.at = c; return 'frame'; }
    return 'pan';
  }
  private finish(lost = false) {
    const was = this.mode; this.mode = '';
    if (was === 'lay' || was === 'cut') { this.w.batch(false); this.from = null; this.touch(); }
    if (was === 'frame' && this.from && this.at && !lost) { const p = this.w.plan(this.from.x, this.from.y, this.at.x, this.at.y); if (p) { this.set('stamp'); this.plan = p; this.snd('queue'); this.held(); } else this.say('Внутри рамки целиком ничего не поместилось', true); }
    if (was === 'frame') this.from = this.at = null;
    this.paint();
  }
  /** Протяжка ленты: каждый шаг поворачивает прошлую клетку к новой. Чужую ленту поперёк переезжает перекрёстком. */
  private lay(c: { x: number; y: number }) {
    const { w } = this, id = this.what, put = (x: number, y: number, d: number) => { const u = w.at(x, y); if (u && !u.belt) return; if (u && u.rot === d && u.id === id) return; const no = w.place(id, x, y, d); if (no && no !== 'Сюда не поставить') this.warn(no); else if (!no) { this.fresh.add(x + ',' + y); this.beat(); } };
    if (!this.from) { this.from = c; this.came = false; if (!w.at(c.x, c.y)) put(c.x, c.y, this.rot); return; }
    let at: { x: number; y: number } = this.from;
    for (let n = 0; n < 80 && (at.x !== c.x || at.y !== c.y); n++) {
      const dx: number = c.x - at.x, dy: number = c.y - at.y, d = Math.abs(dx) >= Math.abs(dy) ? dx > 0 ? 0 : 2 : dy > 0 ? 1 : 3, b: { x: number; y: number } = { x: at.x + DX[d], y: at.y + DY[d] };
      if (!this.inside(b)) return;
      const u = w.at(at.x, at.y), old = u?.belt && !this.fresh.has(at.x + ',' + at.y);
      if (old && (u.rot & 1) !== (d & 1) && this.rot === d && this.came) { const no = w.place('cross', at.x, at.y, 0); if (no) this.warn(no); } else put(at.x, at.y, d);
      this.rot = d; this.came = true; this.from = at = b;
      if (!w.at(b.x, b.y)) put(b.x, b.y, d);
    }
  }
  private grab = { x: 0, y: 0 }; private came = false; private warned = 0; private beatT = 0;
  private warn(t: string) { if (performance.now() - this.warned > 1500) { this.warned = performance.now(); this.say(t, true); } }
  private beat() { if (performance.now() - this.beatT > 60) { this.beatT = performance.now(); this.app.snd.play('place', .35); } }
  private cut(c: { x: number; y: number }) { const u = this.w.at(c.x, c.y); if (!u) return; const gold = this.w.remove([u]); this.hall.poof(u.cx, u.cy); this.hall.float(u.cx, u.cy, 20, `+${num(gold)}`); this.app.snd.play('remove', .6); }
  /** Где встанет станок, если середина под этой точкой. */
  private corner(px: number, py: number, w: number, hh: number) { const p = this.hall.toWorld(px, py), fx = p.x / 64 + (p.y + 4) / 32, fy = (p.y + 4) / 32 - p.x / 64; return { x: Math.round(fx - w / 2), y: Math.round(fy - hh / 2) }; }
  private tap(px: number, py: number) {
    const { w, hall } = this, c = hall.cell(px, py), u = hall.pick(px, py);
    if (this.tool === 'hand') { if (u) { this.snd('click'); this.app.ui.open('works-unit', u); } return; }
    if (this.tool === 'cut') { if (u) { this.cut({ x: u.x, y: u.y }); this.touch(); } return; }
    if (this.tool === 'copy') { if (u) this.copyOf(u); return; }
    if (this.tool === 'move') {
      if (!this.lifted) { if (u) { this.lifted = u; this.rot = u.rot; this.snd('open'); this.held(); this.paint(); } return; }
      const q = this.corner(px, py, this.lifted.w, this.lifted.h), no = w.move(this.lifted, q.x, q.y, this.rot); if (no) { this.say(no, true); return; } hall.poof(q.x + this.lifted.w / 2, q.y + this.lifted.h / 2); this.snd('place'); this.lifted = null; this.touch(); this.held(); this.paint(); return;
    }
    if (this.tool === 'stamp' && this.plan) { const q = this.corner(px, py, this.plan.w, this.plan.h), no = w.stamp(this.plan, q.x, q.y); if (no) { this.say(no, true); return; } hall.poof(q.x + this.plan.w / 2, q.y + this.plan.h / 2); this.snd('quest'); this.touch(); return; }
    const m = MACHINES[this.what], q = this.corner(px, py, ...m.size), old = w.at(c.x, c.y);
    if (m.size[0] === 1 && old?.id === this.what && old.rot !== this.rot) { w.turnTo(old, this.rot); this.snd('click'); this.touch(); return; }
    if (old && !w.covers(this.what, q.x, q.y) && !w.free(q.x, q.y, ...m.size)) { this.snd('click'); this.app.ui.open('works-unit', old); return; }       // нажали на чужой станок: покажем его
    const l = this.last.get(this.what), no = w.place(this.what, q.x, q.y, this.rot, l?.set ?? '', l?.num ?? 0);
    if (no) { this.say(no, true); return; }
    const made = w.at(q.x, q.y)!; hall.poof(made.cx, made.cy); this.snd('place'); this.touch(); this.paint();
    if (!made.set && (m.group === 'make' || this.what === 'out' || this.what === 'sorter')) this.app.ui.open('works-unit', made);
  }
  /** Такой же станок в руки. */
  private copyOf(u: Unit) { this.take(u.id, u.set, u.num, u.rot); this.palette(); this.snd('queue'); }
  private press(e: KeyboardEvent) {
    if (!this.on || this.app.ui.win.isOpen || e.target instanceof HTMLInputElement) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); this.undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(Arrow|Key[WASD]$)/.test(e.code)) { this.keys.add(e.code); e.preventDefault(); } else if (e.code === 'Escape') { e.stopImmediatePropagation(); if (this.tool !== 'hand') this.set('hand'); else this.leave(); } else if (e.code === 'KeyR') this.spin(); else if (e.code === 'KeyQ') { const u = this.mouse && this.hall.pick(this.mouse.x, this.mouse.y); if (u) this.copyOf(u); else this.set('hand'); }
    else if (e.code === 'KeyX' || e.code === 'Delete') this.set(this.tool === 'cut' ? 'hand' : 'cut'); else if (e.code === 'KeyC') this.set('copy'); else if (e.code === 'KeyM') this.set('move'); else if (e.code === 'KeyB') this.app.ui.open('works-book'); else if (e.key === '+' || e.key === '=') this.hall.zoom(1.2); else if (e.key === '-') this.hall.zoom(1 / 1.2);
  }
  /** Что подсветить на полу: тень станка, рамку, снос. */
  private paint() {
    if (!this.on) return;
    const { hall, w, mouse: m, tool } = this, marks: Mark[] = []; let ghost: Ghost[] = [];
    if (this.from && this.at) marks.push({ x: Math.min(this.from.x, this.at.x), y: Math.min(this.from.y, this.at.y), w: Math.abs(this.from.x - this.at.x) + 1, h: Math.abs(this.from.y - this.at.y) + 1, c: 0xfff8dc, a: .2 });
    else if (m && !this.touchy && this.mode !== 'pan' && this.mode !== 'lay' && !this.app.ui.win.isOpen) {
      if (tool === 'build') { const d = MACHINES[this.what], q = this.corner(m.x, m.y, ...d.size), old = w.covers(this.what, q.x, q.y) ? w.at(q.x, q.y) : undefined, ok = w.free(q.x, q.y, d.size[0], d.size[1], old), set = this.last.get(this.what)?.set; if (this.inside(q)) { ghost = [{ id: this.what, ...q, rot: this.rot, ok, set: set && MAKES[set] ? Object.keys(MAKES[set].gives)[0] : set }]; marks.push({ ...q, w: d.size[0], h: d.size[1], c: ok ? 0x9be36a : 0xf08a7c }); } }
      else if (tool === 'stamp' && this.plan) { const q = this.corner(m.x, m.y, this.plan.w, this.plan.h), bad = w.planFails(this.plan, q.x, q.y); ghost = this.plan.rows.map(r => ({ id: r[0], x: q.x + r[1], y: q.y + r[2], rot: r[3] ?? 0, ok: w.free(q.x + r[1], q.y + r[2], ...MACHINES[r[0]].size) })); marks.push({ ...q, w: this.plan.w, h: this.plan.h, c: bad ? 0xf08a7c : 0x9be36a, a: .14 }); }
      else if (this.lifted) { const u = this.lifted, q = this.corner(m.x, m.y, u.w, u.h), ok = w.free(q.x, q.y, u.w, u.h, u); ghost = [{ id: u.id, ...q, rot: this.rot, ok }]; marks.push({ x: u.x, y: u.y, w: u.w, h: u.h, c: 0xfff3b0 }, { ...q, w: u.w, h: u.h, c: ok ? 0x9be36a : 0xf08a7c }); }
      else { const u = hall.pick(m.x, m.y); if (u) marks.push({ x: u.x, y: u.y, w: u.w, h: u.h, c: tool === 'cut' ? 0xf08a7c : 0xfff3b0 }); }
    }
    if (tool === 'stamp' && this.plan && this.touchy && !m) { /* на телефоне место выбирают нажатием */ }
    hall.ghost(ghost); hall.marks(marks);
  }
  private hint(x: number, y: number) { if (this.tool !== 'hand' && this.tool !== 'move' || this.lifted) { this.app.ui.tip(null); return; } const u = this.hall.pick(x, y); this.app.ui.tip(u ? this.about(u) : null, x, y); }
  /** Коротко о станке. */
  private about(u: Unit): string[] {
    const { w } = this, n = u.node, s = w.state(u), out = [u.make ? `${u.kind.name}: ${itemName(Object.keys(u.make.gives)[0]).toLowerCase()}` : u.kind.name];
    if (n instanceof Line) { out.push(s === 'full' ? 'Дальше занято, груз ждёт' : s === 'end' ? 'Лента никуда не ведёт' : s === 'idle' ? 'Пустая' : 'Едет', ...[...new Set(n.items)].slice(0, 3).map(itemName)); const f = n.next?.to; if (s === 'full' && f instanceof Maker && f.u.make && n.items[0] && !(n.items[0] in f.u.make.need)) out.push(`${f.u.kind.name}: ${itemName(n.items[0]).toLowerCase()} не нужно`); return out; }
    out.push(this.state(u)); if (n instanceof Out && u.set) out.push(itemName(u.set)); return out;
  }
  private state(u: Unit): string { const s = this.w.state(u), n = u.node; return s === 'need' && n instanceof Maker ? `Ждёт: ${n.lacks.map(k => itemName(k).toLowerCase()).join(', ')}` : s === 'need' && n instanceof Steam ? 'Нет топлива' : s === 'need' ? 'На складе пусто' : s === 'idle' && u.id === 'sorter' && !u.set ? 'Выбери товар' : STATES[s]; }

  // ------------------------------------------------------------ каждый кадр
  tick(dt: number) {
    if (!this.on) return;
    if (this.keys.size && !this.app.ui.win.isOpen) { const k = (a: string, b: string) => this.keys.has(a) || this.keys.has(b) ? 1 : 0, v = 760 * dt; this.hall.pan((k('ArrowLeft', 'KeyA') - k('ArrowRight', 'KeyD')) * v, (k('ArrowUp', 'KeyW') - k('ArrowDown', 'KeyS')) * v); this.paint(); }
    if (this.grew && !this.app.ui.win.isOpen && !this.pts.size) { const n = this.grew; this.grew = 0; this.app.ui.open('works-level', n); }
    this.hall.tick(dt); this.app.snd.hum(this.hall.hum * (this.app.ui.win.isOpen ? .5 : 1));
    if ((this.slow -= dt) < 0) { this.slow = .25; this.app.w.idle(); this.refresh(); this.newsT -= .25; if (this.news.length && this.newsT < 0 && !this.app.ui.win.isOpen) { this.newsT = 3; const k = this.news.shift()!, u = this.w.units.find(q => q.make && k in q.make.gives); this.say(`Впервые сделано: ${itemName(k).toLowerCase()}!`); this.snd('gift'); if (u) this.hall.hail(u); } }
  }
  private put(el: HTMLElement, v: string) { if (el.textContent !== v) el.textContent = v; }
  private refresh() {
    if (!this.on) return;
    const { w, e } = this, { p } = w, need = NEED[p.lvl - 1], gain = w.income.at(w.t) - w.spent.at(w.t);
    this.put(e.lvl, String(p.lvl)); this.put(e.name, p.name || 'Любимый завод'); this.put(e.xpT, p.lvl >= TOP ? 'Всё открыто' : `${num(p.xp)} / ${num(need)}`); e.xp.style.width = p.lvl >= TOP ? '100%' : `${Math.min(100, p.xp / need * 100)}%`;
    this.put(e.powT, `${Math.round(w.demandE)} / ${Math.round(w.supply)}`); e.pow.classList.toggle('bad', w.ratio < 1); const early = w.t < 150; this.put(e.gainT, early ? 'разгон' : `${gain < -.5 ? '−' : '+'}${num(Math.abs(Math.round(gain)))}`); e.gain.classList.toggle('bad', !early && gain < -.5); (e.gain.lastChild as HTMLElement).hidden = early;
    const ready = p.deals.filter(d => w.stock(d.item) >= d.n).length; e.badge.hidden = !ready; this.put(e.badge, String(ready)); (e.undo as HTMLButtonElement).disabled = !w.canUndo;
    const key = p.lvl + this.group; if (key !== this.key) { this.key = key; this.palette(); }
  }

  // ------------------------------------------------------------ окна: их рисует windows.ts, а содержимое здесь
  title(name: string, arg: unknown) { return name === 'works-unit' ? (arg as Unit).kind.name : { 'works-book': typeof arg === 'string' ? itemName(arg) : 'Книга рецептов', 'works-deals': 'Заказы завода', 'works-plans': 'Чертежи', 'works-hall': 'Цех', 'works-help': 'Как работает завод', 'works-level': 'Завод вырос!' }[name] ?? 'Завод'; }
  /** По этой строке видно, что окно пора нарисовать заново. */
  sig(name: string, arg: unknown) { const { w } = this, u = arg as Unit; return JSON.stringify([name, w.p.lvl, w.p.hall, name === 'works-unit' ? [w.units.includes(u), w.turn, u.set, u.num, u.off, u.lvl, u.rot, this.shelf] : name === 'works-deals' ? [w.p.deals, w.p.deals.map(d => w.stock(d.item))] : name === 'works-plans' ? w.p.plans.map(q => q.name) : name === 'works-book' ? [arg, this.shelf] : 0]); }
  page(name: string, arg: unknown): [Kid, Kid?, Kid?, string?] {
    this.beats = []; const at = name === 'works-unit' ? arg : name; if (at !== this.sought) { this.sought = at; this.find = ''; }
    switch (name) { case 'works-unit': return this.unit(arg as Unit); case 'works-book': return typeof arg === 'string' ? this.recipe(arg) : this.book(); case 'works-deals': return this.deals(); case 'works-plans': return this.plans(); case 'works-hall': return this.floor(); case 'works-level': return this.grown(arg as number); default: return this.help(); }
  }
  beatAll() { for (const f of this.beats) f(); }
  /** Живая строчка в окне. */
  private live(f: () => string, cls = '') { const el = h('span', { class: cls }, f()); this.beats.push(() => { const t = f(); if (el.textContent !== t) el.textContent = t; }); return el; }
  private item(k: string, size = 30) { return icon(this.art, 'item_' + k, size); }
  private again() { const { win } = this.app.ui; if (win.isOpen) win.redraw(); }
  private act(text: Kid, fn: () => string | void, cls = '', off = false) { return h('button', { class: 'btn ' + cls, type: 'button', disabled: off, onclick: () => { const no = fn(); if (no) this.say2(no); else { this.snd('click'); this.touch(); } this.again(); } }, text); }
  private say2(t: string) { this.app.games.tell(t, true); this.snd('error'); }
  private chips<T>(list: [T, Kid][], now: T, fn: (v: T) => void) { return h('div', { class: 'pick' }, list.map(([v, t]) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(v === now), onclick: () => { fn(v); this.snd('click'); this.touch(); this.again(); } }, t))); }
  private link(k: string, kids: Kid, cls = '') { return h('button', { class: 'wlink ' + cls, type: 'button', title: itemName(k), onclick: () => { this.snd('click'); this.app.ui.open('works-book', k); } }, kids); }

  private unit(u: Unit): [Kid, Kid?, Kid?, string?] {
    const { w } = this, n = u.node, m = u.make, set = (v: { set?: string; num?: number; off?: boolean }) => { w.tune(u, v); this.last.set(u.id, { set: u.set, num: u.num }); };
    if (!w.units.includes(u)) return [h('p', { class: 'note' }, 'Этого станка уже нет')];
    const up = w.upCost(u), bar = h('div', { class: 'bar big' }, h('i'), h('span')), live = () => { const k = n instanceof Maker ? n.done(w.t) : n instanceof Steam ? n.burning(w.t) ? 1 : 0 : 0; (bar.firstChild as HTMLElement).style.width = `${k * 100}%`; bar.lastChild!.textContent = this.state(u); bar.dataset.s = w.state(u); };
    live(); this.beats.push(live);
    const head = h('div', { class: 'wunit' }, this.rig(u.id, 118), h('div', {}, h('p', {}, u.kind.about), bar, h('div', { class: 'wfacts' }, u.kind.power ? h('span', {}, this.pic('bolt', 18), `${Math.round(u.kind.power * (1 + u.lvl * .5) * 10) / 10}`.replace('.', ',')) : null, u.kind.gives ? h('span', {}, this.pic('bolt', 18), `даёт ${u.kind.gives * BOOST[u.lvl]}`) : null, u.lvl ? h('span', {}, `скорость ×${String(BOOST[u.lvl]).replace('.', ',')}`) : null)));
    const body: Kid[] = [head];
    if (u.kind.group === 'make') {
      if (m) {
        const cell = (k: string, q: number, have: () => number, cap: string) => h('div', { class: 'wcell' }, this.link(k, this.item(k, 42)), h('b', {}, `×${q}`), h('small', {}, itemName(k)), this.live(() => `${cap} ${have()}`, 'wlive'));
        const mk = n as Maker; body.push(h('div', { class: 'wflow' }, Object.entries(m.need).map(([k, q]) => cell(k, q, () => mk.have.get(k) ?? 0, 'внутри')), h('i', { class: 'warrow' }), Object.entries(m.gives).map(([k, q]) => cell(k, q, () => mk.out.get(k) ?? 0, 'готово'))));
        body.push(h('p', { class: 'note left' }, `Один раз за ${coins(m.sec / BOOST[u.lvl])} с, в минуту ${coins(60 / m.sec * BOOST[u.lvl] * Object.values(m.gives)[0])} шт.`, this.tip(u)));
      }
      body.push(h('h3', {}, m ? 'Другой рецепт' : 'Что делать?'), h('div', { class: 'grid wrec' }, Object.values(MAKES).filter(q => q.by === u.id).sort((a, b) => a.lvl - b.lvl).map(q => this.recipeCard(q, q.id === u.set, () => { set({ set: q.id }); this.snd('quest'); this.touch(); this.again(); }))));
      if (m) body.push(h('h3', {}, 'Куда отдавать готовое'), this.sides(u));
    } else if (u.id === 'out' || u.id === 'in' || u.id === 'sorter' || u.id === 'ship' || u.id === 'bunker') {
      if (u.id === 'out') body.push(h('h3', {}, 'Откуда брать'), this.chips(MODES.map(([v, t]) => [v, t]), u.num, v => set({ num: v })), h('p', { class: 'note left' }, MODES[u.num]?.[2] ?? '', u.set && u.num !== 1 && buyable(u.set) ? `. Покупная штука стоит ${coins(pieceCost(u.set))}` : ''));
      if (u.id === 'sorter') body.push(this.chips([[0, 'Выбранное прямо'], [1, 'Выбранное вбок']], u.num, v => set({ num: v })));
      if (u.id === 'ship') body.push(this.chips([[0, 'Продавать всё'], [1, 'Только пока берут по полной цене']], u.num, v => set({ num: v })), h('p', { class: 'note left' }, 'Каждый товар сначала берут по полной цене, потом оптом: немного дороже себестоимости. Спрос возвращается сам, поэтому выгодно делать разное.'), this.sales());
      if (u.id === 'in') body.push(h('h3', {}, 'Сколько держать на складе'), this.chips([[0, 'Без предела'], [50, '50'], [200, '200'], [1000, '1000']], u.num, v => set({ num: v })), h('p', { class: 'note left' }, 'Товары завода и твой урожай ложатся на склад. За купленный урожай вместо этого возвращаются монеты.'));
      if (u.id === 'bunker') { const b = n as unknown as { have: Map<string, number>; total: number }; body.push(h('p', { class: 'note left' }, this.live(() => `Внутри ${b.total} из ${BUNKER}: ${[...b.have].map(([k, q]) => `${itemName(k).toLowerCase()} ${q}`).join(', ') || 'пусто'}`)), h('h3', {}, 'Куда отдавать'), this.sides(u)); }
      body.push(h('h3', {}, u.id === 'out' ? 'Что подавать' : u.id === 'sorter' ? 'Какой товар выбрать' : 'Принимать только'), this.picker(u.set, u.id !== 'out', k => { set({ set: k }); this.snd('quest'); this.touch(); this.again(); }, u.id === 'out'));
    } else if (u.id === 'steam') body.push(h('h3', {}, 'Топливо'), h('div', { class: 'wflow' }, Object.entries(FUEL).map(([k, s]) => h('div', { class: 'wcell' }, this.item(k, 40), h('small', {}, itemName(k)), h('b', {}, `${s} с`)))), h('p', { class: 'note left' }, 'Поставь рядом «Подачу» с углём или подведи ленту. Одной штуки угля хватает на 40 секунд.'));
    else body.push(h('p', { class: 'note left' }, this.live(() => this.about(u).slice(1).join('. '))), u.belt || u.id === 'bridge' ? h('div', { class: 'pick' }, this.act('Повернуть', () => { w.turnTo(u, (u.rot + 1) & 3); }, 'blue small'), this.act('Убрать груз на склад', () => { w.empty(u); }, 'gray small')) : null);
    const fast = up ? this.act([`Быстрее: ×${String(BOOST[u.lvl + 1]).replace('.', ',')} `, this.app.ui.win.price(up)], () => w.upgrade(u) || void this.snd('award'), 'small', this.app.g.s.gold < up) : null; if (fast) this.beats.push(() => { fast.disabled = this.app.g.s.gold < up; });
    const foot = [h('span', { class: 'grow' }), u.kind.group === 'make' || u.id === 'steam' || u.id === 'out' ? this.act(u.off ? 'Включить' : 'Выключить', () => { w.tune(u, { off: !u.off }); }, 'gray small') : null, fast, h('button', { class: 'btn small', type: 'button', onclick: () => { this.app.ui.win.close(); this.copyOf(u); } }, 'Ещё такой'), h('button', { class: 'btn small red', type: 'button', onclick: () => { this.app.ui.win.close(); this.cut({ x: u.x, y: u.y }); this.touch(); } }, `Разобрать +${num(Works.worth(u))}`)];
    return [body, null, foot, 'wide'];
  }
  /** Чего ждёт станок и где это взять. */
  private tip(u: Unit): Kid { return this.live(() => { const n = u.node, k = n instanceof Maker && this.w.state(u) === 'need' ? n.lacks[0] : ''; if (!k) return ''; const by = madeBy(k)[0]; return ` Не хватает: ${itemName(k).toLowerCase()}. ${buyable(k) ? 'Поставь «Подачу».' : by ? `Это делает «${MACHINES[by.by].name}».` : ''}`; }, 'woe'); }
  private sides(u: Unit) { const bits = u.num || 15; return h('div', { class: 'pick wsides' }, [2, 3, 1, 0].map(d => h('button', { class: 'chip', type: 'button', 'aria-label': SIDES[d], 'aria-pressed': String(!!(bits >> d & 1)), onclick: () => { let v = bits ^ 1 << d; if (!v) v = 15; this.w.tune(u, { num: v === 15 ? 0 : v }); this.snd('click'); this.touch(); this.again(); } }, h('i', { class: 'warrow', style: `rotate:${ARROW[d] - (d & 1 ? 0 : 0)}deg` })))); }
  private recipeCard(q: Make, on: boolean, fn: () => void) {
    const shut = q.lvl > this.w.p.lvl, [k, n] = Object.entries(q.gives)[0];
    return h('button', { class: 'item wcard' + (shut ? ' locked' : ''), type: 'button', disabled: shut, 'aria-pressed': String(on), onclick: fn }, this.item(k, 44), h('b', {}, Object.keys(q.gives).map(itemName).join(' и '), n > 1 ? ` ×${n}` : ''), shut ? h('small', {}, `с ${q.lvl} уровня завода`) : h('span', { class: 'wneed' }, Object.entries(q.need).map(([a, b]) => h('span', { title: itemName(a) }, this.item(a, 20), b))));
  }
  /** Выбор груза: закупка, урожай, товары завода. */
  private picker(now: string, none: boolean, fn: (k: string) => void, feed: boolean) {
    const made = Object.keys(GOODS).filter(k => GOODS[k].lvl <= this.w.p.lvl), s = this.app.g.s, supply = Object.keys(SUPPLY), raw = [...Object.keys(D.CROPS), ...Object.keys(D.TREES).map(k => '#' + k), ...Object.keys(D.ANIMALS).map(k => '@' + k)].filter(k => usedIn(k).length || k in FUEL || !feed), goods = made.map(k => '%' + k).filter(k => !(k in SUPPLY));
    const here = [...new Set(this.w.units.flatMap(u => u.make ? Object.keys(u.make.gives) : u.id === 'out' && u.set ? [u.set] : []))];
    const list = this.shelf === 'raw' ? raw : this.shelf === 'goods' ? goods : this.shelf === 'supply' ? supply : feed || !here.length ? [...supply, ...raw.filter(k => usedIn(k).some(m => m.lvl <= this.w.p.lvl))] : here, show = list.filter(k => itemName(k).toLowerCase().includes(this.want)).sort((a, b) => Number(b === now) - Number(a === now) || (this.shelf ? itemName(a).localeCompare(itemName(b), 'ru') : 0));
    const grid = h('div', { class: 'grid wgoods' }, none ? h('button', { class: 'item wgood', type: 'button', 'aria-pressed': String(!now), onclick: () => fn('') }, h('b', {}, 'Всё подряд')) : null, show.map(k => h('button', { class: 'item wgood', type: 'button', 'aria-pressed': String(k === now), title: itemName(k), onclick: () => fn(k) }, this.item(k, 36), h('small', {}, itemName(k)), feed ? h('em', {}, s.items[k] > 0 ? `${num(s.items[k])} на складе` : buyable(k) ? `${coins(pieceCost(k))} за шт` : 'нет') : null)));
    return [h('div', { class: 'wfind' }, h('div', { class: 'pick' }, ([['', feed ? 'Нужное сейчас' : 'Есть в цеху'], ['supply', 'Закупка'], ['raw', 'Урожай'], ['goods', 'Товары завода']] as const).map(([v, t]) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(v === this.shelf), onclick: () => { this.shelf = v; this.snd('tab'); this.again(); } }, t))), this.search()), grid];
  }
  private search() { const q = h('input', { type: 'search', placeholder: 'Найти…', 'aria-label': 'Найти', value: this.find, oninput: () => { this.find = q.value; clearTimeout(this.typing); this.typing = window.setTimeout(() => { this.again(); const n = this.app.ui.win.el.querySelector<HTMLInputElement>('input[type=search]'); n?.focus(); n?.setSelectionRange(99, 99); }, 250); } }); return q; }
  private typing = 0;
  /** Что ищут. Печатают как удобно, а в чужом окне прежние слова не мешают. */
  private get want() { return this.find.trim().toLowerCase(); } private sought: unknown = null;
  private sales() { const { w } = this, list = Object.values(GOODS).filter(g => g.gain && w.p.made[g.id]).sort((a, b) => b.gain - a.gain).slice(0, 12); return list.length ? h('div', { class: 'wsales' }, list.map(g => h('div', {}, this.link('%' + g.id, this.item('%' + g.id, 26)), h('span', {}, g.name), this.live(() => `${coins(w.price('%' + g.id))} мон.`), this.live(() => `спрос ${Math.floor(w.demand('%' + g.id))}`)))) : null; }

  // ------------------------------------------------------------ книга
  private book(): [Kid, Kid?, Kid?, string?] {
    const { p } = this.w, q = this.want, all = Object.values(GOODS).filter(g => g.cat !== 'supply' && (!q || g.name.toLowerCase().includes(q))), known = all.filter(g => g.lvl <= p.lvl).length;
    return [[h('div', { class: 'wfind' }, h('p', { class: 'note left' }, h('b', {}, `Открыто ${known} из ${all.length}. `), 'Нажми на товар: увидишь, из чего он, сколько каких станков нужно и куда идёт дальше.'), this.search()), CATS.map(([c, t]) => { const list = all.filter(g => g.cat === c).sort((a, b) => a.lvl - b.lvl); return list.length ? [h('h3', {}, t), h('div', { class: 'grid wgoods' }, list.map(g => h('button', { class: 'item wgood' + (g.lvl > p.lvl ? ' locked' : ''), type: 'button', onclick: () => { this.snd('click'); this.app.ui.open('works-book', '%' + g.id); } }, this.item('%' + g.id, 42), h('small', {}, g.name), h('em', {}, g.lvl > p.lvl ? `уровень ${g.lvl}` : p.made[g.id] ? `сделано ${num(p.made[g.id])}` : coins(g.cost + g.gain)))))] : null; })], null, null, 'wide'];
  }
  /** Вся цепочка: на один станок в конце сколько нужно остальных. */
  private chain(k: string, per: number, deep = 0, seen = new Set<string>()): Kid {
    const m = seen.has(k) ? undefined : madeBy(k)[0], n = m ? per * m.sec / m.gives[k] : 0, amount = `${coins(per * 60)} в мин`;
    return h('li', {}, h('div', { class: 'wstep' }, this.link(k, this.item(k, deep ? 28 : 36)), h('span', {}, h('b', {}, itemName(k)), h('small', {}, amount)), m && !(k in SUPPLY) ? h('span', { class: 'wby' }, this.rig(m.by, 30), h('span', {}, MACHINES[m.by].name, h('b', {}, ` ×${coins(Math.max(.1, n))}`))) : h('span', { class: 'wby buy' }, buyable(k) ? `${coins(pieceCost(k))} за шт` : '')),
      m && !(k in SUPPLY) && deep < 7 ? h('ul', {}, Object.entries(m.need).map(([a, q]) => this.chain(a, per * q / m.gives[k], deep + 1, new Set([...seen, k])))) : null);
  }
  private recipe(k: string): [Kid, Kid?, Kid?, string?] {
    const { w } = this, g = k[0] === '%' ? GOODS[k.slice(1)] : null, by = madeBy(k), to = usedIn(k), first = by[0];
    return [[h('div', { class: 'wunit' }, this.item(k, 92), h('div', {}, g?.gain ? h('p', {}, 'Полная цена ', h('b', {}, coins(g.cost + g.gain)), ', себестоимость ', h('b', {}, coins(g.cost)), '. ', this.live(() => `Сейчас по полной цене возьмут ${Math.floor(w.demand(k))} шт, спрос прибавляется по ${Math.round(g.hour)} в час`)) : k in SUPPLY ? h('p', {}, `Этого на ферме нет, привозят грузовиком: ${coins(SUPPLY[k])} за штуку. Выбери это в «Подаче».`) : h('p', {}, `Растёт на ферме. Один урожай это ${pieces(k)} ${plural(pieces(k), 'штука', 'штуки', 'штук')} на ленте. Докупить можно по ${coins(pieceCost(k))} за штуку.`), g ? h('p', { class: 'note left' }, `Сделано: ${num(w.p.made[g.id] ?? 0)}, на складе: ${num(w.stock(k))}`) : null)),
      by.length ? [h('h3', {}, 'Как сделать'), h('div', { class: 'rows' }, by.map(m => h('div', { class: 'row' + (m.lvl > w.p.lvl ? ' locked' : '') }, this.rig(m.by, 54), h('div', { class: 'grow' }, h('b', {}, `${MACHINES[m.by].name}, ${m.sec} с`), h('div', { class: 'need' }, Object.entries(m.need).map(([a, q]) => this.link(a, [this.item(a, 28), `×${q}`])), h('i', { class: 'warrow' }), Object.entries(m.gives).map(([a, q]) => h('span', {}, this.item(a, 28), `×${q}`)))), m.lvl > w.p.lvl ? h('div', { class: 'lockline' }, icon(this.art, 'ui_lock', 20), `с ${m.lvl} уровня`) : MACHINES[m.by].lvl > w.p.lvl ? null : h('button', { class: 'btn small', type: 'button', onclick: () => { this.app.ui.win.close(); this.take(m.by, m.id); this.palette(); } }, 'Поставить станок'))))] : null,
      first ? [h('h3', {}, 'Вся цепочка', h('small', {}, ` на один станок «${MACHINES[first.by].name}» в конце`)), h('ul', { class: 'wtree' }, this.chain(k, first.gives[k] / first.sec))] : null,
      to.length ? [h('h3', {}, 'Куда идёт дальше'), h('div', { class: 'grid wgoods' }, to.map(m => { const o = Object.keys(m.gives)[0]; return h('button', { class: 'item wgood' + (m.lvl > w.p.lvl ? ' locked' : ''), type: 'button', onclick: () => { this.snd('click'); this.app.ui.open('works-book', o); } }, this.item(o, 38), h('small', {}, itemName(o))); }))] : null], null, [h('button', { class: 'btn gray', type: 'button', onclick: () => this.app.ui.open('works-book') }, 'Вся книга')], 'wide'];
  }

  // ------------------------------------------------------------ заказы, чертежи, цех
  private deals(): [Kid, Kid?] {
    const { w } = this;
    return [[h('p', { class: 'note' }, 'Берут со склада, зато платят больше обычного. Чтобы копить товар, поставь в цеху «На склад».'), w.p.deals.map((d, i) => { const have = w.stock(d.item), ok = have >= d.n, who = D.NEIGHBOURS.indexOf(d.who); return h('article', { class: 'order' }, icon(this.art, 'face_' + Math.max(0, who), 60), h('div', { class: 'grow' }, h('b', { class: 'who' }, d.who), h('div', { class: 'askline' }, 'Нужно: ', this.link(d.item, [this.item(d.item, 28), h('b', {}, `${itemName(d.item).toLowerCase()}, ${d.n} шт`)])), h('div', { class: 'bar green' }, h('i', { style: `width:${Math.min(100, have / d.n * 100)}%` }), h('span', {}, `${Math.min(have, d.n)} / ${d.n}`)), h('div', { class: 'pay' }, this.app.ui.win.price(d.gold), h('span', { class: 'xp' }, `+${d.xp} опыта`))), h('div', { class: 'acts' }, this.act('Отдать', () => { this.app.g.deliverDeal(i); }, '', !ok), this.act('Другой заказ', () => { w.p.deals[i] = w.newDeal(); }, 'small orange'))); })]];
  }
  /** Чертёж сверху: цветные квадратики. */
  private sketch(p: Plan) { const k = Math.min(9, 150 / p.w, 96 / p.h), c = h('canvas', { width: Math.ceil(p.w * k * 2), height: Math.ceil(p.h * k * 2), style: `width:${p.w * k}px;height:${p.h * k}px` }), g = c.getContext('2d')!; g.scale(2 * k, 2 * k); for (const r of p.rows) { const m = MACHINES[r[0]], belt = r[0] === 'belt' || r[0] === 'fast'; g.fillStyle = '#' + m.color; g.beginPath(); g.roundRect(r[1] + .06, r[2] + .06, m.size[0] - .12, m.size[1] - .12, belt ? .1 : .3); g.fill(); if (belt) { g.save(); g.translate(r[1] + .5, r[2] + .5); g.rotate((r[3] ?? 0) * Math.PI / 2); g.fillStyle = '#fff6e0'; g.beginPath(); g.moveTo(.3, 0); g.lineTo(-.15, .28); g.lineTo(-.15, -.28); g.fill(); g.restore(); } } return c; }
  private plans(): [Kid, Kid?] {
    const { w } = this, card = (p: Plan, own: number) => { const lvl = Math.max(...p.rows.map(r => Math.max(MACHINES[r[0]].lvl, MAKES[r[4] ?? '']?.lvl ?? 1))), shut = lvl > w.p.lvl, name = own < 0 ? h('h3', {}, p.name) : h('input', { class: 'wtitle', value: p.name, maxlength: 24, 'aria-label': 'Название чертежа', onchange: (e: Event) => { p.name = (e.target as HTMLInputElement).value.trim().slice(0, 24) || p.name; this.touch(); } });
      return h('article', { class: 'item' + (shut ? ' locked' : '') }, name, h('div', { class: 'wsketch' }, this.sketch(p)), h('div', { class: 'lines' }, `${p.w}×${p.h} клеток, станков ${p.rows.filter(r => MACHINES[r[0]].group === 'make').length}`), h('div', { class: 'foot' }, shut ? h('div', { class: 'lockline' }, icon(this.art, 'ui_lock', 20), `с ${lvl} уровня`) : [this.app.ui.win.price(Works.planCost(p), false, true), h('button', { class: 'btn small', type: 'button', onclick: () => { this.app.ui.win.close(); this.set('stamp'); this.plan = p; this.held(); } }, 'Поставить')], own < 0 ? null : this.act('Удалить', () => { w.p.plans.splice(own, 1); }, 'small gray'))); };
    return [[h('h3', {}, 'Готовые линии'), h('div', { class: 'grid wplans' }, READY.map(p => card(p, -1))), h('h3', {}, 'Мои чертежи'), w.p.plans.length ? h('div', { class: 'grid wplans' }, w.p.plans.map((p, i) => card(p, i))) : h('p', { class: 'note left' }, 'Возьми «Копировать», обведи кусок цеха и нажми «Сохранить». Потом его можно ставить сколько угодно раз и поворачивать.')]];
  }
  private floor(): [Kid, Kid?] {
    const { w } = this, { p } = w, name = h('input', { type: 'text', value: p.name, maxlength: 30, placeholder: 'Любимый завод', 'aria-label': 'Название завода', onchange: () => { p.name = name.value.trim().slice(0, 30); this.hall.rename(); this.touch(); } }), keep = h('input', { type: 'number', min: 0, max: 9999999, step: 100, value: p.keep, inputmode: 'numeric', 'aria-label': 'Сколько монет не трогать', onchange: () => { p.keep = clamp(Math.trunc(+keep.value) || 0, 0, 9999999); this.touch(); } });
    const bad = w.units.filter(u => u.kind.group !== 'move' && ['need', 'full', 'set', 'money', 'slow'].includes(w.state(u))), belts = [...new Set(w.lines.filter(l => ['full', 'end'].includes(w.state(l.u))))].length;
    return [[h('h3', {}, 'Как называется завод'), name, h('h3', {}, 'Размер цеха'), h('div', { class: 'rows' }, HALLS.map(([a, b, cost, lvl, power], i) => h('div', { class: 'row' }, this.pic('hall', 30), h('div', { class: 'grow' }, h('b', {}, `Цех ${a}×${b}`), h('small', {}, `энергии ${power}`)), i <= p.hall ? h('span', { class: 'own' }, i === p.hall ? 'Сейчас' : 'Был') : i > p.hall + 1 ? icon(this.art, 'ui_lock', 24) : p.lvl < lvl ? h('div', { class: 'lockline' }, icon(this.art, 'ui_lock', 20), `с ${lvl} уровня завода`) : [this.app.ui.win.price(cost, false, true), this.act('Расширить', () => { const no = w.expand(); if (!no) { this.snd('level'); this.fit(false); } return no; })]))),
      h('h3', {}, 'Не тратить на закупку последние'), h('div', { class: 'keep' }, keep, icon(this.art, 'ui_coin', 24)),
      h('h3', {}, bad.length || belts ? 'Кто простаивает' : 'Всё работает'), h('div', { class: 'rows' }, bad.slice(0, 14).map(u => h('button', { class: 'row wbad', type: 'button', onclick: () => { this.app.ui.win.close(); this.hall.glide(u); } }, this.rig(u.id, 38), h('span', { class: 'grow' }, h('b', {}, u.kind.name), h('small', {}, this.state(u)))))), belts ? h('p', { class: 'note left' }, `Лент, на которых груз стоит и ждёт: ${belts}. Это нормально, если станок просто не успевает.`) : null]];
  }
  private grown(lvl: number): [Kid, Kid?, Kid?] {
    const dev = Object.entries(MACHINES).filter(([, m]) => m.lvl === lvl), rec = [...new Set(Object.values(MAKES).filter(m => m.lvl === lvl).map(m => Object.keys(m.gives)[0]))];
    return [h('div', { class: 'cooking' }, h('div', { class: 'wbig' }, plantIcon(this.art, 110), h('b', {}, lvl)), dev.length ? [h('h3', {}, 'Новые станки'), h('div', { class: 'grid small' }, dev.map(([id, m]) => h('div', { class: 'item' }, this.rig(id, 64), h('span', {}, m.name))))] : null, h('h3', {}, 'Новые рецепты'), h('div', { class: 'grid wgoods' }, rec.map(k => this.link(k, [this.item(k, 40), h('small', {}, itemName(k))], 'item wgood')))), null, h('button', { class: 'btn', type: 'button', onclick: () => this.app.ui.win.close() }, 'За работу!')];
  }
  private help(): [Kid, Kid?, Kid?] {
    const row = (p: Kid, t: string) => h('div', { class: 'row' }, p, h('p', {}, t)), { g } = this.app, touch = matchMedia('(pointer: coarse)').matches;
    if (!g.s.seen.includes('works')) { g.s.seen.push('works'); g.dirty++; }
    return [h('div', { class: 'tips' }, row(this.rig('out', 44), 'Линия уже работает. «Подача» кладёт на ленту сырьё: своё со склада или покупное, его привозит грузовик. Один урожай это шесть штук.'), row(this.rig('belt', 44), 'Лента везёт всё к станкам. Возьми её внизу и ' + (touch ? 'веди пальцем' : 'веди мышкой') + ' по полу: она сама поворачивает.'), row(this.rig('mill', 44), 'Нажми на станок и выбери рецепт. Огонёк над ним: зелёный работает, жёлтый ждёт сырьё, голубой ждёт, пока заберут готовое, красный не настроен.'), row(this.rig('ship', 44), 'Готовое вези в «Отгрузку»: оно сразу продаётся. Сначала по полной цене, потом оптом, поэтому выгодно делать много разного.'),
      row(this.pic('book', 40), 'В книге рецептов видно всю цепочку. Соль: закажи морскую воду и выпари. Майонез: масло, желток, уксус и соль, потом миксер.'), row(this.pic('bolt', 40), 'Станкам нужна энергия. Не хватает: поставь паровую машину и корми её углём, или расширь цех.'), row(this.pic('undo', 38), 'Не бойся переделывать: за разобранное возвращаются все монеты, а последнее можно отменить.' + (touch ? '' : ' Клавиши: R повернуть, Q взять такой же, X разобрать, C копировать, Ctrl+Z отменить.')), row(this.pic('hall', 40), 'Завод работает и без тебя, до восьми часов подряд.')), null, h('button', { class: 'btn', type: 'button', onclick: () => this.app.ui.win.close() }, 'Понятно!')];
  }
}
void UPGRADE;
