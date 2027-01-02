// Завод: вход и выход, что у игрока в руках, мышь и палец, перенос, рамка и умная лента. Правила лежат в shared/works.ts, картинка в hall.ts, карточки и окна в office.ts, обучение в tutor.ts.
import { D, itemName, MACHINES, MAKES, num, pieces, plural, realTime } from '../shared/data.ts';
import { harvest, PLANT_LEVEL } from '../shared/game.ts';
import { AUTO, cells, DIVE, DX, DY, KEYS, NEED, Out, PLANS, route, SHEETS, spread, TOP, Track, turnRows, Unit, Works, type Opts, type Plan, type Route, type Row, type WorkEv } from '../shared/works.ts';
import { READY } from '../shared/ready.ts';
import { crew, dream, falls, haul, landing, slack } from '../shared/tow.ts';
import type { App } from './app.ts';
import { DRAWN, icon, type Art } from './assets.ts';
import { add, clamp, h, type Kid } from './dom.ts';
import { rig } from './forge.ts';
import { Hall, type Mark } from './hall.ts';
import { ask, links, mood } from './moods.ts';
import { Office } from './office.ts';
import { Tutor } from './tutor.ts';

/** Пять лент, один мост, а если ничего нет, то пусто. */
const many = (n: number, one: string, few: string, lots: string) => n ? `${n} ${plural(n, one, few, lots)}` : '';
export interface Pt { x: number; y: number }
/** Что в руках. item - предмет из палитры, belt - лента, stamp - чертёж или копия, carry - то, что переносят, frame - рамка, cut - разборка. */
export type Held = { t: 'none' } | { t: 'item'; id: string; rot: number; opts: Opts; own?: boolean } | { t: 'belt'; id: string; rot: number } | { t: 'stamp'; plan: Plan; rows: Row[]; w: number; h: number; saved?: boolean } | { t: 'carry'; units: Unit[]; spin: number; core: Unit[] } | { t: 'frame'; next?: 'copy' | 'cut'; /** Взяли рамку на один раз: долгим нажатием или с Shift. */ once?: boolean } | { t: 'cut' };
/** tap - на уроке мелочь не тянут рядом, а ставят по одной. */
type Mode = '' | 'press' | 'pan' | 'pinch' | 'lift' | 'drag' | 'route' | 'row' | 'tap' | 'frame' | 'pin';
export const GROUPS: [string, string][] = [['move', 'Конвейер'], ['store', 'Склад'], ['make', 'Станки'], ['power', 'Энергия']];
const G = (d: string, w = 3.4) => `<path d="${d}" fill="none" stroke="#a9683a" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** Значок завода для кнопок. */
const PLANT = '<path d="M5 35V19l9 5v-5l9 5v-5l9 5V8h5v27z" fill="#e8a36a" stroke="#a9683a" stroke-width="2.6" stroke-linejoin="round"/><path d="M11 29h4M19 29h4M27 29h4" stroke="#fff3d8" stroke-width="3" stroke-linecap="round"/><path d="M34 5q2-3 5-2" fill="none" stroke="#b9a7a0" stroke-width="2.4" stroke-linecap="round"/>';
export const plantIcon = (art: Art, n: number) => icon(art, 'ui_works', n);
const PICS = {
  book: G('M20 10q-6-5-14-3v24q8-2 14 3 6-5 14-3V7q-8-2-14 3zM20 10v24M11 14h4M11 20h4M25 14h4M25 20h4', 2.8), deals: G('M9 6h22v28H9zM14 13h12M14 20h12M14 27h7', 2.8), plans: G('M6 9h28v22H6zM6 17h12v14M18 9v8h9v7h7', 2.8), hall: G('M5 34V16l15-9 15 9v18zM15 34V23h10v11', 3), help: G('M13 14q0-7 7-7t7 6q0 5-7 8v4M20 32v.6', 4.4),
  goals: G('M7 13h26v20H7zM12 13V8h16v5M14 24l4 4 9-9', 3), stats: G('M7 33V7M7 33h26M13 27v-7M20 27V13M27 27v-9', 3.4), stock: G('M6 14l14-7 14 7v19H6zM12 33V20h16v13M12 26h16', 2.8), menu: G('M8 12h24M8 20h24M8 28h24', 3.8), view: G('M6 14V6h8M26 6h8v8M34 26v8h-8M14 34H6v-8M15 20h10M20 15v10', 3),
  move: G('M20 5v30M5 20h30M20 5l-5 5M20 5l5 5M20 35l-5-5M20 35l5-5M5 20l5-5M5 20l5 5M35 20l-5-5M35 20l-5 5', 3), copy: G('M7 7h18v18H7zM15 29v4h18V15h-4', 3), cut: G('M9 11h22M16 11V7h8v4M12 11l2 22h12l2-22M17 17v10M23 17v10', 3), undo: G('M13 9l-7 7 7 7M7 16h16q10 0 10 9t-9 8h-6', 3.6), redo: G('M27 9l7 7-7 7M33 16H17Q7 16 7 25t9 8h6', 3.6), rot: G('M31 13A13 13 0 1 0 33 23M33 7v8h-8', 3.6), frame: `<rect x="6" y="6" width="28" height="28" rx="4" fill="none" stroke="#a9683a" stroke-width="3.2" stroke-dasharray="6 5"/>`, signs: G('M4 20q16-20 32 0-16 20-32 0zM20 15a5 5 0 1 0 .1 0', 3), wire: G('M8 30h6q6 0 6-10t6-10h6M27 5l6 5-6 5', 3.4),
  bolt: '<path d="M23 4L8 23h10l-3 13 17-21H21z" fill="#f2b73a" stroke="#b9791f" stroke-width="2.4" stroke-linejoin="round"/>', auto: '<path d="M20 5l3 5 6-1 1 6 5 3-3 5 1 6-6 1-3 5-5-3-6 1-1-6-5-3 3-5-1-6 6-1z" fill="#7aa2d0" stroke="#4d76a6" stroke-width="2.4" stroke-linejoin="round"/><path d="M14 20l5 5 8-9" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>',
};
export type Mark2 = keyof typeof PICS;
// пока художник их не нарисовал, берутся эти; пришлёт свои, и они сменятся сами
for (const [k, d] of [['ui_works', PLANT], ...Object.entries(PICS).map(([k, d]) => ['ui_works_' + k, d])]) DRAWN[k] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">${d}</svg>`;
const key = (p: Pt) => p.x + ',' + p.y, LEAD = 'Проведи от станка к станку, дорога найдётся сама';

export class Factory {
  app: App; hall!: Hall; on = false; office: Office; tutor: Tutor;
  el = h('div', { id: 'works', hidden: true }); private pad = h('div', { class: 'wpad' }); e: Record<string, HTMLElement> = {};
  held: Held = { t: 'none' }; /** Что выделено. line - это лента, которую подсветили целиком. */ sel: Unit[] = []; line = false; private group = 'move'; private lastBelt = 'belt';
  /** Тянутся ли ленты и люки вслед за станком, когда его переносят. */
  tow = true; /** Ленты, которые при переносе уберутся и протянутся заново, сколько связей туда не дотянется и во что обойдутся новые ленты. */ private loose = new Set<Unit>(); private torn = 0; private fee = 0;
  // мышь и палец
  private pts = new Map<number, { x: number; y: number; sx: number; sy: number; b: number }>(); private mode: Mode = ''; private touchy = false; private mouse: Pt | null = null; private press = { x: 0, y: 0, cx: 0, cy: 0, quiet: false, unit: undefined as Unit | undefined }; private timer = 0; private camEnd = -1e9; private track: { x: number; y: number; t: number }[] = []; private span = { d: 1, x: 0, y: 0 }; private keys = new Set<string>(); private out = false;
  /** Где стоит тень на телефоне: середина, в клетках. */
  pin: Pt | null = null; private grab = { x: 0, y: 0 }; private from: Pt | null = null; private to: Pt | null = null; private way: Route | null = null; private wayKey = ''; private bias = 0; private flip = false; /** Тень того, что в руках: пока оно не меняется, рисунки не создаются заново. */ private rows: Row[] = []; private rowsKey = ''; private lifted: Held | null = null; private own = new Set<Unit>();
  private key = ''; private slow = 0; private news: string[] = []; private newsT = 0; private grew = 0; private stuck: Unit[] = []; private stuckAt = 0; private warned = 0; private whole: { x: number; y: number; z: number } | null = null;
  /** Прибыль в минуту за последние десять минут: для сводки. */
  chart: number[] = []; private chartT = 0;

  constructor(app: App) { this.app = app; this.office = new Office(this); this.tutor = new Tutor(this); this.build(); document.body.append(this.pad, this.el); this.pad.hidden = true; this.bind(); }
  get w(): Works { return this.app.g.works!; }
  get art() { return this.app.art; }
  rig(id: string, size: number) { return rig(this.art, id, size); }
  /** Значок: нарисованный (ui_works_book) или свой. */
  pic(k: Mark2, n = 26) { return icon(this.art, 'ui_works_' + k, n); }
  snd(id: string, v?: number) { this.app.snd.play(id, v); }
  get toasts() { return this.e.toasts; }
  get phone() { return document.body.classList.contains('phone'); }
  say(text: string, bad = false) { if (bad) { if (performance.now() - this.warned < 700) return; this.warned = performance.now(); this.snd('error'); } this.app.games.tell(text, bad); }

  // ------------------------------------------------------------ вход и выход
  enter() {
    const { app } = this, { g } = app; if (this.on) return;
    if (!g.canWork) { app.ui.toast(g.shut ? 'Завод закрыт: его ещё доделывают. Если ты там что-то построил, всё сохранится' : `Завод откроется на ${PLANT_LEVEL} уровне`, true); return; }
    g.openPlant(); this.hook(); this.hall ??= new Hall(app); this.on = true; app.play.cancel(); app.ui.shut(); app.ui.tip(null); app.ui.win.close();
    this.el.hidden = this.pad.hidden = false; document.body.classList.add('works'); this.hall.resize(); app.fog(); this.snd('tab'); this.take({ t: 'none' }); this.select([]); this.key = ''; this.refresh(); this.home(true); this.tutor.enter();
  }
  leave() { if (!this.on) return; const { app } = this; this.on = false; this.cancel(); this.take({ t: 'none' }); this.select([]); this.grew = 0; app.art.q = app.art.own; app.w.idle(); this.el.hidden = this.pad.hidden = true; document.body.classList.remove('works'); app.ui.win.close(); app.fog(); this.snd('tab'); app.ui.refresh(); }
  /** На ферму за этим урожаем: созрел - собрать, нет - посадить, а дерево или животное сначала купить. */
  toFarm(k: string) {
    const { app } = this, { g, play } = app, q = harvest(g, k), crop = D.CROPS[k], tree = k[0] === '#'; this.leave(); if (g.visit) app.goHome(); if (q.ready) { play.set('hand'); app.ui.toast(`Созрело: ${itemName(k).toLowerCase()}. Собери, и завод сам заберёт`); return; }
    if (crop) { if (crop.lvl > g.s.level) app.ui.toast(`${crop.name}: можно сажать с ${crop.lvl} уровня`, true); else if (!g.timely(k)) app.ui.toast(`${crop.name}: сейчас не сажают`, true); else { play.set('sow', { crop: k }); app.ui.toast(`Посади на грядки: ${crop.name.toLowerCase()}. С каждой завод получит ${num(pieces(k))} шт`); } return; }
    if (q.grows) { app.ui.toast(`${itemName(k)}: ещё зреет`); return; } app.ui.win.show('shop', tree ? 'tree' : 'animal');
  }
  /** Свободное место экрана: без плашек, палитры, карточки и слов Ивана. */
  get room() { const tut = this.tutor.el.hidden ? null : this.tutor.el.getBoundingClientRect(), wide = innerWidth > innerHeight, top = Math.max(this.e.top.getBoundingClientRect().bottom, !wide && tut ? tut.bottom : 0) + 8, left = wide && tut ? tut.right + 6 : 0, foot = innerHeight - this.e.dock.getBoundingClientRect().top + 8, card = this.e.card.hidden ? null : this.e.card.getBoundingClientRect(), side = !card ? 0 : this.phone && innerWidth < innerHeight ? 0 : innerWidth - card.left; return { top, foot: card && !side ? Math.max(foot, innerHeight - card.top) : foot, side, left }; }
  /** Показывает то, что построено. */
  home(now = false) { const b = this.tutor.view() ?? this.hall.bounds(), r = this.room; this.hall.frame(b.x0, b.y0, b.x1, b.y1, { now, ...r, px: this.phone ? 40 : 56 }); }
  /** Весь цех и обратно. */
  overview() { const { hall } = this, r = this.room; if (this.whole && hall.cam.z < this.whole.z * .9) { hall.frame(0, 0, 1, 1, { now: false }); hall.glide({ cx: this.whole.x / 64, cy: this.whole.y / 64 }, this.whole.z); this.whole = null; } else { this.whole = { ...hall.cam }; hall.frame(0, -2, this.w.W, this.w.H + 3, { ...r }); } this.snd('click'); }
  /** Правила сменились (пришло свежее сохранение): слушаем новый завод. */
  hook() { const { g } = this.app; ask(k => this.field(k)); if (g.works) g.works.on = e => this.hear(e); if (this.on) { this.cancel(); this.select([]); if (g.works) this.take({ t: 'none' }); else this.leave(); } }
  /** Как дела с урожаем на ферме. Люков в большом цехе сотни, а грядки за полсекунды не вырастут: помним ответ. */
  private seenField = new Map<string, { at: number; q: { ready: number; grows: number; soon: string; level: number } }>();
  private field(k: string) { const now = performance.now(), old = this.seenField.get(k); if (old && now - old.at < 500) return old.q; const { g } = this.app, v = harvest(g, k), q = { ready: v.ready, grows: v.grows, soon: v.grows ? `созреет через ${realTime(v.left, g.s.opts.speed)}` : '', level: g.s.level }; this.seenField.set(k, { at: now, q }); return q; }
  private swept = -1e9;
  private hear(e: WorkEv) {
    if (e.t === 'level') { this.snd('level'); this.news = []; if (this.on) { this.e.toasts.replaceChildren(); this.key = ''; this.grew = e.lvl; } else this.app.ui.toast(`Завод вырос до ${e.lvl} уровня`, false); return; }
    if (e.t === 'goal') { this.app.ui.toast(`Готово: ${itemName(e.item).toLowerCase()}, ${e.n} шт`, false); this.snd('quest'); return; }
    if (!this.on) return;
    if (e.t === 'swept') { const n = e.list.reduce((s, q) => s + q[1], 0), now = performance.now(); if (n > 5 && !this.tutor.on && now - this.swept > 15000) { this.swept = now; this.app.ui.toast(`Лишний груз с лент ушёл на склад: ${e.list.slice(0, 3).map(q => itemName(q[0]).toLowerCase()).join(', ')}`); } return; }
    if (e.t === 'truck') this.hall.ordered(); else if (e.t === 'sold') this.hall.sold(e.u, e.gold); else if (e.t === 'new') this.news.push(e.item);
  }

  // ------------------------------------------------------------ панели
  btn(p: Kid, label: string, fn: () => void, cls = '') { return h('button', { class: 'wbtn ' + cls, type: 'button', 'aria-label': label, 'data-tip': label, onclick: (q: Event) => { this.snd('click'); fn(); (q.currentTarget as HTMLElement).blur(); } }, p); }
  private build() {
    const e = this.e, open = (n: string) => () => { this.app.ui.open(n); };
    e.top = h('header', { class: 'wtop panel' }, e.home = h('button', { class: 'wbtn', type: 'button', 'aria-label': 'На ферму', 'data-tip': 'На ферму', onclick: () => this.leave() }), h('button', { class: 'wlvl', type: 'button', 'aria-label': 'Цех', onclick: open('works-hall') }, plantIcon(this.art, 34), e.lvl = h('b')), h('div', { class: 'wname' }, e.name = h('b'), h('div', { class: 'bar xp' }, e.xp = h('i'), e.xpT = h('span'))),
      e.gold = h('div', { class: 'wstat wgold' }, icon(this.art, 'ui_coin', 22), e.goldT = h('b')), e.pow = h('div', { class: 'wstat wpow', 'data-tip': 'Энергия: сколько нужно и сколько есть' }, this.pic('bolt', 20), e.powT = h('b')), e.gain = h('div', { class: 'wstat wgain', 'data-tip': 'Прибыль в минуту: за сколько продали без цены сырья' }, e.gainT = h('b'), h('small', {}, 'в мин')), e.more = this.btn(this.pic('menu', 26), 'Меню', () => { this.e.side.classList.toggle('open'); }, 'wmore'));
    e.side = h('nav', { class: 'wside' }, ([['goals', 'Запасы'], ['book', 'Рецепты'], ['deals', 'Заказы'], ['stock', 'Склад'], ['plans', 'Чертежи'], ['stats', 'Сводка'], ['hall', 'Цех'], ['help', 'Помощь']] as const).map(([k, t]) => { const b = this.btn([this.pic(k, 27), h('span', {}, t)], t, () => { this.e.side.classList.remove('open'); this.app.ui.open('works-' + k); }, 'big'); b.dataset.k = k; if (k === 'deals' || k === 'goals') b.append(e['badge_' + k] = h('em', { class: 'badge', hidden: true })); return b; }));
    e.alert = h('button', { class: 'walert', type: 'button', hidden: true, onclick: () => this.next() }); e.lack = h('button', { class: 'walert', type: 'button', hidden: true, onclick: () => { this.snd('click'); this.energize(); } }); e.lag = h('div', { class: 'wlag panel', hidden: true });
    e.toasts = h('div', { class: 'toasts' }); e.hold = h('div', { class: 'whold panel', hidden: true }); e.tools = h('div', { class: 'wtools' }); e.tabs = h('div', { class: 'wtabs' }); e.row = h('div', { class: 'wrow' }); e.card = h('aside', { class: 'wcard panel', hidden: true });
    e.pal = h('div', { class: 'wpal panel' }, h('div', { class: 'whead' }, e.tabs, e.tools), e.row);
    e.quick = h('div', { class: 'wquick' }, e.undo2 = this.btn(this.pic('undo', 24), 'Отменить', () => this.undo(), 'round2'), this.btn(this.pic('view', 24), 'Весь цех и обратно', () => this.overview(), 'round2')); e.dock = h('div', { class: 'wdock' }, e.toasts, h('div', { class: 'wbase' }, e.quick, e.hold, e.pal));
    e.row.addEventListener('wheel', w => { if (e.row.scrollWidth > e.row.clientWidth && Math.abs(w.deltaY) > Math.abs(w.deltaX)) { e.row.scrollLeft += w.deltaY * (w.deltaMode ? 30 : 1); w.preventDefault(); } }, { passive: false });
    this.el.append(e.top, h('div', { class: 'wleft' }, e.alert, e.lack, e.lag, this.tutor.el), e.side, e.card, e.dock);
  }
  /** Что сейчас можно строить. Во время обучения палитра растёт по одному предмету. */
  palette() {
    const { w, e } = this, only = this.tutor.shown(), tool = (k: 'frame' | 'cut' | 'signs', p: Kid, t: string, fn: () => void) => { const b = this.btn(p, t, fn, k === 'signs' ? 'wide-only' : ''); b.dataset.tool = k; if (k !== 'signs') b.append(h('small', {}, k === 'frame' ? 'Рамка' : 'Убрать')); return b; };
    if (!e.home.firstChild) e.home.append(icon(this.art, 'ui_home', 28));
    e.tools.replaceChildren(tool('frame', this.pic('frame', 22), 'Обвести кусок, чтобы перенести, скопировать или сохранить', () => this.take(this.held.t === 'frame' ? { t: 'none' } : { t: 'frame' })), tool('cut', this.pic('cut', 22), 'Разобрать: монеты вернутся полностью (X)', () => this.take(this.held.t === 'cut' ? { t: 'none' } : { t: 'cut' })), e.undo = this.btn(this.pic('undo', 22), 'Отменить (Ctrl+Z)', () => this.undo(), 'wide-only'), e.redo = this.btn(this.pic('redo', 22), 'Вернуть отменённое (Ctrl+Y)', () => this.redo(), 'wide-only'), tool('signs', this.pic('signs', 24), 'Значки над станками (Alt)', () => this.signs()));
    e.tabs.hidden = !!only; e.tools.hidden = !!only && !this.tutor.can('tools'); e.tabs.replaceChildren(...GROUPS.filter(([k]) => Object.values(MACHINES).some(m => m.group === k && m.lvl <= w.p.lvl)).map(([k, t]) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(k === this.group), onclick: () => { this.group = k; this.snd('tab'); this.palette(); } }, t)));
    const all = Object.entries(MACHINES).filter(([id, m]) => only ? only.includes(id) : m.group === this.group && m.lvl <= w.p.lvl + 1).sort((a, b) => only ? only.indexOf(a[0]) - only.indexOf(b[0]) : a[1].lvl - b[1].lvl);
    e.row.replaceChildren(...all.map(([id, m], i) => { const shut = m.lvl > w.p.lvl, gift = w.p.gifts[id] ?? 0; return h('button', { class: 'wdev' + (shut ? ' shut' : ''), type: 'button', 'data-id': id, 'data-tip': m.about + (i < 9 && !only ? `. Клавиша ${i + 1}` : ''), onclick: () => this.want(id), onpointerdown: (e: PointerEvent) => this.pull(id, e) }, this.rig(id, 44), h('b', {}, m.name), shut ? h('small', {}, `уровень ${m.lvl}`) : gift ? h('small', { class: 'gift' }, gift > 1 ? `подарок ×${gift}` : 'подарок') : this.app.ui.win.price(m.cost)); }));
    this.pressed();
  }
  /** Предмет можно не только нажать, но и вытащить из палитры прямо на пол. */
  private pull(id: string, e: PointerEvent) {
    if (e.button || MACHINES[id].lvl > this.w.p.lvl) return; const touch = e.pointerType !== 'mouse', y0 = e.clientY; let on = false; const stop = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', stop); };
    const over = (m: PointerEvent) => m.clientY < this.e.dock.getBoundingClientRect().top - 4, move = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return; if (!on) { if (y0 - m.clientY < 26 || !over(m)) return; const q = this.held; if (!((q.t === 'item' || q.t === 'belt') && q.id === id)) this.want(id); if (this.held.t !== 'item') { stop(); return; } on = true; this.touchy = touch; }
      this.mouse = { x: m.clientX, y: m.clientY }; if (touch) { const a = this.hall.toWorld(m.clientX, m.clientY); this.pin = { x: a.x, y: a.y }; } this.paint();
    }, up = (m: PointerEvent) => { if (m.pointerId !== e.pointerId) return; stop(); if (!on || !over(m)) return; const p = this.plan(); if (p && !p.why) this.commit(); else if (p?.why) this.say(p.why, true); this.bar(); this.paint(); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', stop);
  }
  /** Нажали на предмет в палитре. */
  want(id: string) {
    const m = MACHINES[id], { held: q } = this; if (m.lvl > this.w.p.lvl) { this.say(`${m.name}: откроется на ${m.lvl} уровне завода`, true); return; }
    this.snd('click'); if ((q.t === 'item' || q.t === 'belt') && q.id === id) { this.take({ t: 'none' }); return; }
    if (id === 'belt' || id === 'fast') { this.take({ t: 'belt', id, rot: 0 }); return; }
    const set = this.tutor.preset(id); if (id === 'out' && !set) { this.office.pick('Что доставать со склада?', '', 'out', k => { this.app.ui.win.close(); this.take({ t: 'item', id, rot: 0, opts: { s: k } }); }); return; }
    this.take({ t: 'item', id, rot: 0, opts: { ...(set ? { s: set } : {}), ...(id === 'in' ? { n: 100 } : {}), ...(id === 'bridge' ? { n: 3 } : {}) } });
  }
  /** Рука занята делом: ведут ленту, рамку или предмет. */
  get busy() { return !!this.mode || !!this.from; }
  /** Лента, у которой начало уже выбрано: дальше нажимают или ведут туда, куда везти. */
  private begun = false; /** К какому делу вернуться, когда закончат двигать вид. */ private stay: Mode = '';
  begin(c: Pt) { this.from = c; this.begun = true; if (this.touchy || this.phone) this.pin = { x: c.x + .5, y: c.y + .5 }; else { this.mode = 'route'; this.to = c; this.bias = 0; } this.bar(); this.paint(); }
  private pressed() { const q = this.held, id = q.t === 'item' || q.t === 'belt' ? q.id : ''; for (const b of this.e.tools.querySelectorAll<HTMLElement>('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === q.t || b.dataset.tool === 'signs' && !!this.hall?.signs)); for (const b of this.e.row.querySelectorAll<HTMLElement>('.wdev')) b.setAttribute('aria-pressed', String(b.dataset.id === id)); }
  /** Не хватает энергии: в руках сразу паровая машина с люком для угля. */
  energize() { const p = READY.find(q => q.rows.some(r => r[0] === 'steam')); this.app.ui.win.close(); if (!p || MACHINES.steam.lvl > this.w.p.lvl) { this.say(`Паровая машина откроется на ${MACHINES.steam.lvl} уровне завода. Пока можно расширить цех: своей энергии станет больше`, true); return; } this.stamp(p, true); this.say('Поставь на любое свободное место: уголь она возьмёт со склада сама'); }
  signs() { this.hall.signs = !this.hall.signs; this.pressed(); }

  // ------------------------------------------------------------ что в руках
  take(q: Held) {
    this.cancel(true); this.held = q; this.out = false; this.pin = null; this.flip = false; if (q.t !== 'none' && q.t !== 'carry') this.select([]);
    if (this.hall) { this.hall.build = q.t !== 'none' ? 1 : 0; this.hall.zone(q.t === 'item' && (q.id === 'port' || q.opts.s === AUTO || MACHINES[q.id].group === 'make' && this.w.p.lvl > 1) || q.t === 'carry' ? 1 : this.sel.some(u => u.id === 'port') ? 1 : 0); }
    if (this.touchy || this.phone) { if (q.t === 'item' || q.t === 'stamp' || q.t === 'carry') this.pin = q.t === 'carry' ? this.middle(q.units) : this.tutor.spot(q.t === 'item' ? q.id : '') ?? this.eye(); }
    if (q.t === 'item' || q.t === 'belt') this.group = this.tutor.shown() ? this.group : MACHINES[q.id].group; if (q.t === 'belt') this.lastBelt = q.id;
    this.pressed(); this.bar(); this.paint();
  }
  /** Клетка посередине свободного места экрана. */
  private eye(): Pt { const r = this.room, p = this.hall.toWorld((innerWidth - r.side + r.left) / 2, r.top + (innerHeight - r.top - r.foot) / 2); return { x: clamp(p.x, 1, this.w.W - 1), y: clamp(p.y, 1, this.w.H - 1) }; }
  private middle(l: Unit[]): Pt { const b = this.box(l); return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }; }
  private box(l: Unit[]) { const all = l.flatMap(u => cells(u.id, u.x, u.y, u.rot, u.num)); return { x0: Math.min(...all.map(q => q[0])), y0: Math.min(...all.map(q => q[1])), x1: Math.max(...all.map(q => q[0])) + 1, y1: Math.max(...all.map(q => q[1])) + 1 }; }
  /** Полоска над палитрой: что в руках и что с этим делать. */
  bar() {
    const { e } = this, q = this.held, many = this.sel.length > 1 && !this.line, small = (p: Kid, t: string, fn: () => void, cls = '', tip = t) => h('button', { class: 'btn small ' + cls, type: 'button', 'aria-label': tip, 'data-tip': tip, onclick: () => { this.snd('click'); fn(); } }, p, t && h('span', {}, t)), out: Kid[] = [], done = () => small('✕', '', () => this.take({ t: 'none' }), 'gray', 'Убрать из рук (Esc)'), what = (...k: Kid[]) => h('span', { class: 'what' }, k), touch = !!this.pin;
    const spin = () => small(this.pic('rot', 18), '', () => this.spin(1), 'blue', 'Повернуть (R)'), put = () => touch ? small('✓', 'Поставить', () => this.commit(), '', 'Поставить') : null;
    if (q.t === 'item') { const m = MACHINES[q.id], s = q.opts.s; out.push(this.rig(q.id, 32), what(s && s !== AUTO ? `${m.name}: ${(MAKES[s] ? itemName(Object.keys(MAKES[s].gives)[0]) : itemName(s)).toLowerCase()}` : q.id === 'bridge' && !touch ? 'Мост: веди от въезда до съезда' : m.name), q.id === 'bridge' && touch ? h('span', { class: 'wlen' }, small('−', '', () => this.longer(-1), 'gray', 'Короче'), h('b', {}, String((q.opts.n ?? 3) + 1)), small('+', '', () => this.longer(1), 'gray', 'Длиннее')) : null, q.id === 'bridge' ? spin() : null, put(), done()); }
    else if (q.t === 'belt') out.push(this.rig(q.id, 30), what(this.from && touch ? 'Теперь нажми, куда везти' : LEAD), done());
    else if (q.t === 'stamp') out.push(this.pic('plans', 26), what(q.plan.name || 'Копия', ' ', this.app.ui.win.price(this.w.bill(q.rows.map(r => [r[0], -999, -999, 0, 0] as Row)))), spin(), put(), q.saved ? null : small(this.pic('plans', 18), 'Сохранить', () => this.keep(q)), done());
    else if (q.t === 'carry') out.push(this.pic('move', 24), what(q.units.length > 1 ? `Переносим ${q.units.length} ${plural(q.units.length, 'предмет', 'предмета', 'предметов')}` : `${q.units[0].kind.name}: куда поставить?`), q.units.length > 1 || q.units[0].track ? spin() : null, put(), q.core.length < q.units.length || this.loose.size || !this.tow ? h('label', { class: 'check wtow' }, h('input', { type: 'checkbox', checked: this.tow, onchange: () => { this.tow = !this.tow; const { pin } = this, { core, spin } = q, a = this.middle(q.units); this.take({ t: 'none' }); this.carry(core); const now = this.held; if (now.t !== 'carry') return; now.spin = spin; if (pin) { const m = this.middle(now.units); this.pin = { x: m.x + pin.x - a.x, y: m.y + pin.y - a.y }; } this.bar(); this.paint(); } }), h('span', {}, 'ленты следом')) : null, done());
    else if (q.t === 'frame') out.push(this.pic('frame', 24), what(q.next === 'cut' ? 'Обведи, что перенести' : q.next === 'copy' ? 'Обведи, что скопировать' : 'Обведи станки и ленты'), done());
    else if (q.t === 'cut') out.push(this.pic('cut', 24), what('Нажми на лишнее или обведи: монеты вернутся'), done());
    else if (many) { const up = this.sel.filter(u => this.w.upCost(u)), cost = up.reduce((n, u) => n + this.w.upCost(u), 0); out.push(what(`Выделено: ${this.sel.length}`), small(this.pic('move', 18), 'Перенести', () => this.carry(this.sel)), small(this.pic('copy', 18), 'Копировать', () => this.copy(this.sel), 'blue'), up.length ? small(this.pic('bolt', 18), `Ускорить: ${num(cost)}`, () => { const no = this.w.upgrade(up); if (no) this.say(no, true); else { this.snd('award'); this.touch(); this.bar(); } }, 'orange', `Сделать быстрее ${up.length} ${plural(up.length, 'станок', 'станка', 'станков')}`) : null, small(this.pic('cut', 18), 'Разобрать', () => this.scrap(this.sel), 'red'), small('✕', '', () => this.select([]), 'gray', 'Снять выделение')); }
    e.hold.hidden = !out.length; e.hold.classList.toggle('many', many || touch && (q.t === 'carry' && q.units.length > 1 || q.t === 'stamp' || q.t === 'item' && q.id === 'bridge')); e.hold.replaceChildren(); add(e.hold, out); e.dock.classList.toggle('busy', !!out.length);
  }
  /** Мост длиннее или короче: клеток от въезда до съезда. */
  private longer(k: number) { const q = this.held; if (q.t !== 'item' || q.id !== 'bridge') return; q.opts = { ...q.opts, n: clamp((q.opts.n ?? 3) + k, 2, DIVE) }; this.bar(); this.paint(); }
  spin(k = 1) {
    const q = this.held; if (this.mode === 'route') { this.flip = !this.flip; this.wayKey = ''; this.paint(); return; }
    if (q.t === 'item') { if (q.id !== 'bridge') return; q.rot = (q.rot + k) & 3; q.own = true; } else if (q.t === 'belt') q.rot = (q.rot + k) & 3; else if (q.t === 'stamp') { for (let i = 0; i < (k & 3); i++) { q.rows = turnRows(q.rows, q.w, q.h); [q.w, q.h] = [q.h, q.w]; } q.plan = { ...q.plan, rows: q.rows, w: q.w, h: q.h }; } else if (q.t === 'carry') q.spin = (q.spin + k) & 3;
    else if (this.sel.length === 1) { const u = this.sel[0]; if (!u.track || u.id === 'router' || u.id === 'cross') return; const no = this.w.turnTo(u, (u.rot + k) & 3); if (no) this.say(no, true); else this.touch(); } this.snd('click'); this.paint();
  }
  private keep(q: Held & { t: 'stamp' }) { const { plans } = this.w.p; if (plans.length >= PLANS || plans.reduce((n, p) => n + p.rows.length, q.plan.rows.length) > SHEETS) { this.say('Больше чертежей не помещается, удали ненужный', true); return; } const p = { ...q.plan, name: q.plan.name || `Чертёж ${plans.length + 1}` }; plans.push(p); q.plan = p; q.saved = true; this.say('Чертёж сохранён'); this.touch(); this.bar(); }

  // ------------------------------------------------------------ выделение, перенос, копия, разборка
  select(l: Unit[], line = false) {
    this.sel = l; this.line = line; if (this.hall && this.held.t !== 'item') this.hall.zone(l.some(u => u.id === 'port') ? 1 : 0); this.office.show(); this.bar(); this.paint(); if (l.length === 1 && !line) this.reveal(l[0]);
  }
  /** Тень на телефоне шагнула дальше: вид идёт за ней. */
  private follow() { const p = this.plan(); if (!p || !p.rows.length) return; const all = p.rows.flatMap(r => cells(r[0], r[1] + p.x, r[2] + p.y, r[3] ?? 0, r[4] ? r[4].n : 0)), x = Math.min(...all.map(q => q[0])), y = Math.min(...all.map(q => q[1])); this.reveal({ x, y, w: Math.max(...all.map(q => q[0])) + 1 - x, h: Math.max(...all.map(q => q[1])) + 1 - y }); }
  /** Показывает предмет посередине свободного места и открывает его карточку. */
  seek(u: Unit) { this.take({ t: 'none' }); this.select([u]); const r = this.room, z = Math.max(.8, this.hall.cam.z); this.hall.glide({ cx: u.cx + (r.side - r.left) / 128 / z, cy: u.cy + (r.foot - r.top) / 128 / z }, z); }
  /** Выбранное не прячется под карточкой: вид чуть отъезжает. */
  private reveal(u: { x: number; y: number; w: number; h: number }) { const r = this.room, { hall } = this, a = hall.screenOf(u.x, u.y), b = hall.screenOf(u.x + u.w, u.y + u.h), over = (lo: number, hi: number, from: number, to: number) => hi > to ? Math.max(from - lo, to - hi) : lo < from ? from - lo : 0, dx = a.x < 0 || b.x > innerWidth - r.side - 14 ? over(a.x, b.x, 14, innerWidth - r.side - 14) : 0, dy = b.y > innerHeight - r.foot - 14 ? over(a.y, b.y, r.top + 6, innerHeight - r.foot - 14) : 0; if (dx || dy) hall.slide(dx, dy); }
  /** Вся лента, на которой лежит эта клетка. */
  private whole2(u: Unit): Unit[] { const { w } = this, out = new Set([u]), next = (q: Unit) => { const v = w.at(q.x + DX[q.rot], q.y + DY[q.rot]); return v?.belt && v.rot !== ((q.rot + 2) & 3) ? v : undefined; }; for (let q = next(u); q && !out.has(q) && out.size < 600; q = next(q)) out.add(q); for (let q: Unit | undefined = u, n = 0; q && n < 600; n++) { let p: Unit | undefined, m = 0; for (let d = 0; d < 4; d++) { const v = w.at(q.x - DX[d], q.y - DY[d]); if (v?.belt && v.rot === d && next(v) === q) { m++; if (d === q.rot || !p) p = v; } } if (!p || out.has(p) || m > 1 && p.rot !== q.rot) break; out.add(p); q = p; } return [...out]; }
  private crew(l: Unit[]): Unit[] { return this.tow ? crew(this.w, l) : l; }
  private slip(units: Unit[]) { this.loose = this.tow ? slack(this.w, units) : new Set(); }
  /** Взять в руки то, что уже стоит. */
  carry(l: Unit[]) { if (!l.length || this.lesson(l)) return; const units = this.crew(l); this.app.ui.win.close(); this.slip(units); this.take({ t: 'carry', units, spin: 0, core: l }); if (!this.pin) { const m = this.middle(units); this.grab = { x: m.x, y: m.y }; } this.sel = []; this.office.show(); this.bar(); }
  copy(l: Unit[]) { const p = this.w.plan(l); if (!p) return; this.stamp(p); this.snd('queue'); }
  stamp(p: Plan, saved = false) { const rows = spread(p.rows); this.app.ui.win.close(); this.take({ t: 'stamp', plan: p, rows, w: p.w, h: p.h, saved }); }
  /** Такой же предмет в руки, вместе с настройками. */
  same(u: Unit) { const o = u.opts(); delete o.l; delete o.g; this.snd('queue'); if (u.belt) this.take({ t: 'belt', id: u.id, rot: u.rot }); else this.take({ t: 'item', id: u.id, rot: u.rot, opts: o, own: true }); }
  /** Идёт урок, а это его станки: пока не трогаем. */
  private lesson(l: Unit[]) { if (this.tutor.frees(l)) return false; this.say('Это нужно для урока. Закончим, и переставишь как захочешь', true); return true; }
  scrap(l: Unit[]) { if (this.tutor.on && l.some(u => this.tutor.owns(u))) { this.say('Это нужно для урока. Закончим, и разберёшь что захочешь', true); return; } const n = l.length, m = this.middle(l), gold = this.w.remove(l); if (!n) return; this.select([]); for (const u of l.slice(0, 12)) this.hall.poof(u.cx, u.cy, u.w > 1 ? 1.5 : .8); this.hall.float(m.x, m.y, `+${num(gold)}`); this.snd('remove', .7); this.touch(); }
  undo() { const no = this.w.undo(); if (no) this.say(no, true); else { this.snd('cancel'); this.after(); } }
  redo() { const no = this.w.redo(); if (no) this.say(no, true); else { this.snd('place'); this.after(); } }
  private after() { const live = this.sel.filter(u => !u.gone); if (this.held.t === 'carry') this.take({ t: 'none' }); this.select(live, this.line && live.length > 0); this.touch(); }
  touch() { this.app.g.dirty++; this.wayKey = ''; this.refresh(); this.paint(); }

  // ------------------------------------------------------------ где встанет то, что в руках
  /** Точка, под которой сейчас середина предмета: мышь или тень на телефоне. */
  private aim(): Pt | null { return this.pin ?? (this.mouse ? this.hall.toWorld(this.mouse.x, this.mouse.y) : null); }
  private corner(p: Pt, w: number, hh: number) { return { x: Math.round(p.x - w / 2), y: Math.round(p.y - hh / 2) }; }
  private lying(u: Unit): string[] { const t = u.node as Track, out: string[] = []; for (let s = t.first * 4; s < (t.first + t.count) * 4; s++) if (this.w.net.item[s]) out.push(KEYS[this.w.net.item[s]]); return out; }
  /** Что встанет на пол, если отпустить сейчас. junk - лишние ленты на месте, которое показал Иван: они уберутся сами. */
  private junk: Unit[] = [];
  private plan(): { rows: Row[]; x: number; y: number; bad: (i: number) => boolean; why: string } | null {
    const { w } = this, q = this.held, p = this.aim(); this.junk = []; if (!p) return null;
    if (q.t === 'item') {
      const u = new Unit([q.id, 0, 0, q.rot, q.opts]), c = q.id === 'bridge' && this.from ? { ...this.from } : q.id === 'bridge' ? { x: Math.floor(p.x), y: Math.floor(p.y) } : this.corner(p, u.w, u.h); let no = '';
      if (this.tutor.on) { const t = this.tutor.target(q.id); if (t) { if (Math.hypot(c.x - t[1], c.y - t[2]) < 6) { c.x = t[1]; c.y = t[2]; q.rot = t[3] ?? 0; const junk = this.tutor.stray([t]); if (junk.length && w.vacant(q.id, c.x, c.y, q.rot, q.opts.n, u => junk.includes(u))) { this.junk = junk; const k = `lit ${q.id} ${q.rot} ${JSON.stringify(q.opts)}`; if (this.rowsKey !== k) { this.rowsKey = k; this.rows = [[q.id, 0, 0, q.rot, { ...q.opts }]]; } return { rows: this.rows, ...c, bad: () => false, why: '' }; } } else no = 'Поставь на жёлтый квадрат'; } else if (cells(q.id, c.x, c.y, q.rot, q.opts.n).some(([x, y]) => this.tutor.keeps(x, y))) no = 'Это место ещё понадобится для урока'; }
      no ||= w.cannot(q.id, c.x, c.y, q.rot, q.opts.n); const k = `${q.id} ${q.rot} ${JSON.stringify(q.opts)}`; if (k !== this.rowsKey) { this.rowsKey = k; this.rows = [[q.id, 0, 0, q.rot, { ...q.opts }]]; } return { rows: this.rows, ...c, bad: () => !!no && no !== 'Не хватает монет', why: no };
    }
    if (q.t === 'stamp') { const c = this.corner(p, q.w, q.h), free = (r: Row) => { const old = w.under(r[0], r[1] + c.x, r[2] + c.y); if (old?.belt && (r[0] === 'belt' || r[0] === 'fast') && old.rot !== (r[3] ?? 0)) return false; return w.vacant(r[0], r[1] + c.x, r[2] + c.y, r[3] ?? 0, r[4] ? r[4].n : 0, u => u === old); }; const bad = q.rows.map(r => !free(r)); return { rows: q.rows, ...c, bad: i => bad[i], why: bad.includes(true) ? 'Здесь не хватает места' : w.s.gold < w.bill(q.rows.map(r => [r[0], r[1] + c.x, r[2] + c.y] as Row)) ? 'Не хватает монет' : '' }; }
    if (q.t === 'carry') { const [dx, dy] = this.offset(p); const ropes = this.tow && q.units.length < 80, k = `carry ${q.spin}${ropes ? ` ${dx} ${dy} ${w.turn}` : ''}`; if (q !== this.lifted || this.rowsKey !== k && this.rowsKey !== k + '~') { const hold = ropes && this.rests('tow', k); this.lifted = q; this.rowsKey = hold ? k + '~' : k; const d = ropes && !hold ? this.timed('tow', () => dream(w, q.units, dx, dy, q.spin, { tow: true, belt: this.lastBelt })) : { rows: [], bad: 0, cost: 0 }; this.torn = d.bad; this.fee = d.cost; this.rows = [...w.shifted(q.units, 0, 0, q.spin).map(l => [l.id, l.x, l.y, l.rot, l.opts] as Row), ...d.rows.map(r => [r[0], r[1] - dx, r[2] - dy, r[3] ?? 0, r[4] || 0] as Row)]; this.own = new Set(q.units); } const { own, rows, loose } = this, over = this.tow ? landing(w, q.units, dx, dy, q.spin, loose) : [], bad = rows.map((r, i) => i < q.units.length && !w.vacant(r[0], r[1] + dx, r[2] + dy, r[3] ?? 0, r[4] ? r[4].n : 0, u => own.has(u) || loose.has(u) || over.includes(u))), poor = this.fee > 0 && w.s.gold < this.fee; return { rows, x: dx, y: dy, bad: i => bad[i] || poor && i >= q.units.length, why: bad.includes(true) ? 'Сюда не поставить' : poor ? 'Не хватает монет на новые ленты' : '' }; }
    return null;
  }
  /** Сколько в прошлый раз считался показ: в тесном цехе это бывает долго, особенно на телефоне. */
  private spent = { tow: 0, way: 0 }; private calm = ''; private late: ReturnType<typeof setTimeout> | undefined;
  private timed<T>(k: 'tow' | 'way', fn: () => T): T { const t = performance.now(), r = fn(); this.spent[k] = performance.now() - t; return r; }
  /** Показ долгий, а рука ещё движется: подождём, пока она остановится, чтобы картинка не дёргалась. */
  private rests(k: 'tow' | 'way', key: string): boolean { if (this.spent[k] < 14 || this.calm === key) return false; clearTimeout(this.late); this.late = setTimeout(() => this.settle(key), 80); return true; }
  private settle(key: string) { this.calm = key; if (this.wayKey === key + '~') this.wayKey = ''; if (this.rowsKey === key + '~') this.rowsKey = ''; this.paint(); }
  private offset(p: Pt): [number, number] {
    const q = this.held; if (q.t !== 'carry') return [0, 0]; const m = this.pin ? this.middle(q.units) : this.grab, dx = Math.round(p.x - m.x), dy = Math.round(p.y - m.y); return [dx, dy];
  }
  /** Сдвигает предметы и заново соединяет их с соседями. */
  private shove(units: Unit[], dx: number, dy: number, spin = 0, done?: () => void): boolean {
    const { no, ok, bad } = haul(this.w, units, dx, dy, spin, { tow: this.tow, belt: this.lastBelt }); if (no) { this.say(no, true); return false; }
    done?.(); this.snd('place'); this.touch(); if (ok || bad) this.say(bad ? `Не соединилось заново: ${bad}. Протяни ленту сам` : 'Перенесено, ленты протянулись заново', !!bad); return true;
  }
  /** Поставить то, что в руках. */
  commit(): boolean {
    const { w } = this, q = this.held, p = this.plan(); if (!p) return false; const say = (no: string) => { this.say(no, true); this.pad.animate([{ transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'none' }], 120); return false; };
    if (q.t === 'item') { const { junk } = this; if (junk.length) { w.batch(true); w.remove(junk); } const no = this.tutor.on && p.why || w.place(q.id, p.x, p.y, q.rot, { ...q.opts }); if (junk.length) { if (no) w.abandon(); else w.batch(false); } if (no) return say(no); const u = w.at(p.x, p.y)!; this.landed(u, q); return true; }
    if (q.t === 'stamp') { const no = p.why || w.build(q.rows.map(r => [r[0], r[1] + p.x, r[2] + p.y, r[3] ?? 0, r[4] || 0] as Row)); if (no) return say(no); this.hall.poof(p.x + q.w / 2, p.y + q.h / 2, 2); this.snd('quest'); this.touch(); if (this.pin) { this.pin = { x: this.pin.x + q.w + 1, y: this.pin.y }; this.follow(); } this.paint(); return true; }
    if (q.t === 'carry') {
      const [dx, dy] = this.offset(this.aim()!); if (p.why) return say(p.why); if (!dx && !dy && !q.spin) { this.take({ t: 'none' }); this.select(q.core); return true; }
      if (!this.shove(q.units, dx, dy, q.spin, () => this.take({ t: 'none' }))) return false;
      this.select(q.core.length > 1 ? q.core.filter(u => !u.gone && q.units.includes(u)) : []); const c = this.middle(q.units); this.hall.poof(c.x, c.y, 1.5); return true;
    }
    return false;
  }
  /** Предмет встал на пол: что дальше. */
  private landed(u: Unit, q: Held & { t: 'item' }) {
    const { w } = this; this.hall.poof(u.cx, u.cy, u.w > 1 ? 1.4 : .7); this.snd('place'); q.own = false;
    if (u.maker && !u.set) { const ways = Object.values(MAKES).filter(m => m.by === u.id && m.lvl <= w.p.lvl); if (ways.length === 1) w.tune(u, { s: ways[0].id }); else { this.take({ t: 'none' }); this.select([u]); this.app.ui.open('works-recipe', u); this.touch(); return; } }
    const one = u.w > 1 || this.tutor.on; if (one && !q.opts.s || this.tutor.on) { this.take({ t: 'none' }); if (!this.tutor.on) this.select([u]); } else if (this.pin) { this.pin = { x: this.pin.x + (u.w > 1 ? u.w + 1 : 1), y: this.pin.y }; this.follow(); } this.touch();
  }

  // ------------------------------------------------------------ касания и мышь
  private bind() {
    const el = this.pad;
    el.addEventListener('pointerdown', e => {
      this.touchy = e.pointerType !== 'mouse'; if (!this.touchy) this.mouse = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); const quiet = this.touchy && (this.hall.gliding || performance.now() - this.camEnd < 260); this.hall.stop(); this.app.ui.tip(null); this.e.side.classList.remove('open'); this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, b: e.button });
      if (this.pts.size === 2) { clearTimeout(this.timer); if (this.held.t === 'carry' && !this.pin) { this.pin = this.at2(); this.bar(); } if (this.mode !== 'pin' && this.mode !== 'route' && this.mode !== 'frame' && this.mode !== 'drag') this.cancel(true); this.mode = 'pinch'; this.span = this.pinch(); return; }
      if (this.pts.size !== 1) return; if (this.mode === 'route' && this.from && !this.touchy) { if (e.button === 1 || this.keys.has('Space')) { this.mode = 'pan'; this.stay = 'route'; this.track = []; } else if (e.button) { this.pts.delete(e.pointerId); this.take({ t: 'none' }); } return; }          // начало ленты уже выбрано, это нажатие - её конец
      const c = this.hall.toWorld(e.clientX, e.clientY); this.mode = 'press'; this.press = { x: e.clientX, y: e.clientY, cx: c.x, cy: c.y, quiet, unit: this.near(e.clientX, e.clientY) }; this.track = [{ x: e.clientX, y: e.clientY, t: performance.now() }]; clearTimeout(this.timer);
      if (e.button === 0 && !quiet && !this.keys.has('Space')) this.timer = window.setTimeout(() => this.long(), this.touchy ? 380 : 260);
    });
    el.addEventListener('pointermove', e => {
      const p = this.pts.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') { this.touchy = false; this.mouse = { x: e.clientX, y: e.clientY }; if (this.pin) { this.pin = null; this.bar(); } if (this.mode === 'route' && this.from) this.to = this.hall.at(e.clientX, e.clientY); this.paint(); this.hint(e.clientX, e.clientY); } return; }
      if (e.button === 2 && !this.touchy && this.mode && this.mode !== 'pan') { this.quit(); return; }          // вторую кнопку мыши браузер показывает движением, а не нажатием
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (!this.touchy) this.mouse = { x: p.x, y: p.y };
      if (this.mode === 'pinch') { if (this.pts.size > 1) { const s = this.pinch(); this.hall.pan(s.x - this.span.x, s.y - this.span.y); this.hall.zoom(s.d / this.span.d, s.x, s.y); this.span = s; } return; }
      if (this.mode === 'press' || this.mode === 'lift') { if (Math.hypot(p.x - p.sx, p.y - p.sy) < (this.touchy ? 10 : ['item', 'stamp', 'carry'].includes(this.held.t) ? 12 : 5)) return; clearTimeout(this.timer); this.start(p); if ((this.mode as Mode) === 'pan') this.hall.pan(p.x - p.sx, p.y - p.sy); }
      else if (this.mode === 'pan') { this.hall.pan(dx, dy); this.track.push({ x: p.x, y: p.y, t: performance.now() }); if (this.track.length > 6) this.track.shift(); return; }
      this.drive(p);
    });
    const up = (e: PointerEvent, lost = false) => {
      const p = this.pts.get(e.pointerId), was = this.mode; this.pts.delete(e.pointerId); if (!p) return; clearTimeout(this.timer);
      if (was === 'pinch') { this.camEnd = performance.now(); this.mode = this.pts.size ? 'pan' : ''; const q = [...this.pts.values()][0]; if (q) { q.sx = q.x; q.sy = q.y; this.track = []; } else this.drop(true); return; }
      if (this.pts.size) return;
      if (was === 'pan') { this.camEnd = performance.now(); if (this.track.length > 1) { const a = this.track[0], b = this.track[this.track.length - 1], dt = (b.t - a.t) / 1000; if (dt > .01 && performance.now() - b.t < 60) this.hall.fling((b.x - a.x) / dt, (b.y - a.y) / dt); } }
      this.mode = ''; if ((was === 'press' || was === 'lift') && !lost && !this.press.quiet) this.click(p, was); else if (was === 'lift') this.take({ t: 'none' }); else if (was !== 'pan') this.drop(lost, was); else if (this.stay) this.mode = this.stay; this.stay = '';
      this.paint();
    };
    el.addEventListener('pointerup', e => up(e)); el.addEventListener('pointercancel', e => up(e, true));
    el.addEventListener('pointerleave', () => { if (!this.pts.size) { this.mouse = null; this.app.ui.tip(null); this.paint(); } });
    el.addEventListener('wheel', e => { e.preventDefault(); if (!e.ctrlKey && !e.deltaMode && e.deltaX && Math.abs(e.deltaX) > 1) { this.hall.pan(-e.deltaX, -e.deltaY); } else this.hall.zoom(Math.exp(-e.deltaY * (e.deltaMode ? .04 : .0013) * (e.ctrlKey ? 5 : 1)), e.clientX, e.clientY); const p = [...this.pts.values()][0]; if (p && this.mode && this.mode !== 'pan') this.drive(p); this.paint(); }, { passive: false });
    el.addEventListener('contextmenu', e => e.preventDefault()); el.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    addEventListener('keydown', e => this.type(e)); addEventListener('keyup', e => { this.keys.delete(e.code); if (this.on && (e.code === 'AltLeft' || e.code === 'AltRight')) { e.preventDefault(); if (this.alt) this.signs(); this.alt = false; } }); addEventListener('blur', () => { this.keys.clear(); this.alt = false; if (this.on) { this.pts.clear(); this.drop(true, this.mode); this.mode = ''; } }); addEventListener('resize', () => { if (this.on) { this.hall.resize(); this.key = ''; } });
  }
  private pinch() { const [a, b] = [...this.pts.values()]; return { d: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  /** Предмет под точкой. Палец толще мыши: мелочь рядом с ним тоже считается. */
  private near(x: number, y: number): Unit | undefined {
    const u = this.hall.pick(x, y); if (!this.touchy || u) return u; const r = Math.min(14, this.hall.cell * .45); let best: Unit | undefined, d = r; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = this.hall.pick(x + Math.cos(a) * r, y + Math.sin(a) * r); if (q && !q.belt) { const s = this.hall.screenOf(q.cx, q.cy), e = Math.max(0, Math.max(Math.abs(s.x - x) - q.w * this.hall.cell / 2, Math.abs(s.y - y) - q.h * this.hall.cell / 2)); if (e < d) { d = e; best = q; } } } return best;
  }
  /** Держат, не двигая: поднимаем предмет или начинаем рамку. */
  private long() {
    if (this.mode !== 'press') return; const q = this.held, u = this.press.unit; if (u?.gone) return; if (q.t === 'none' && u && !u.belt) { this.mode = 'lift'; navigator.vibrate?.(12); this.snd('open'); this.lift(this.sel.includes(u) ? this.sel : [u]); }
    else if (q.t === 'none' && this.touchy) { navigator.vibrate?.(12); this.held = { t: 'frame', once: true }; this.mode = 'frame'; this.from = this.to = this.at(this.press); this.bar(); this.paint(); }
  }
  private at(p: Pt): Pt { return this.hall.at(p.x, p.y); }
  private lift(l: Unit[]) { if (this.lesson(l)) { this.mode = 'pan'; return; } const units = this.crew(l); this.slip(units); this.held = { t: 'carry', units, spin: 0, core: l }; this.pin = null; this.out = false; this.grab = { x: this.press.cx, y: this.press.cy }; this.mouse = { x: this.press.x, y: this.press.y }; this.sel = []; this.office.show(); this.hall.build = 1; this.hall.zone(1); this.bar(); this.paint(); }
  /** Повели мышью или пальцем: чем это считать. */
  private start(p: { sx: number; sy: number; b: number }) {
    const q = this.held, c = this.hall.at(p.sx, p.sy), u = this.press.unit, w = this.w, inside = c.x >= 0 && c.y >= 0 && c.x < w.W && c.y < w.H, pan = () => { this.mode = 'pan'; };
    if (this.mode === 'lift') { this.mode = 'drag'; return; } if (p.b || this.press.quiet || this.keys.has('Space')) { pan(); return; }
    if (q.t === 'none') { if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) { this.held = { t: 'frame', once: true }; this.mode = 'frame'; this.from = this.to = c; this.bar(); } else if (u && this.sel.includes(u) && !this.line && (!this.touchy || this.sel.length > 1)) { this.lift(this.sel); if ((this.held as Held).t === 'carry') this.mode = 'drag'; } else pan(); return; }
    if (q.t === 'belt') { if (!inside || this.from && this.pin) { pan(); return; } this.mode = 'route'; this.from = this.to = this.touchy && u && !u.belt ? { x: Math.floor(u.cx), y: Math.floor(u.cy) } : c; this.bias = -1; this.flip = false; return; }
    if (q.t === 'frame' || q.t === 'cut') { this.mode = 'frame'; this.from = this.to = c; return; }
    if (this.pin) { if (this.onGhost(p.sx, p.sy)) { this.mode = 'pin'; const a = this.hall.toWorld(p.sx, p.sy); this.grab = { x: this.pin.x - a.x, y: this.pin.y - a.y }; } else pan(); return; }
    if (q.t === 'item' && !this.touchy && MACHINES[q.id].size[0] < 3) { this.mode = this.tutor.on ? 'tap' : 'row'; const n = new Unit([q.id, 0, 0, q.rot, q.opts]); this.from = n.w + n.h > 2 ? this.corner(this.hall.toWorld(p.sx, p.sy), n.w, n.h) : c; this.laid = []; return; } pan();
  }
  /** Нажали ли на тень. */
  private onGhost(x: number, y: number) { const p = this.plan(); if (!p) return false; const all = p.rows.flatMap(r => cells(r[0], r[1] + p.x, r[2] + p.y, r[3] ?? 0, r[4] ? r[4].n : 0)), a = this.hall.screenOf(Math.min(...all.map(q => q[0])), Math.min(...all.map(q => q[1]))), b = this.hall.screenOf(Math.max(...all.map(q => q[0])) + 1, Math.max(...all.map(q => q[1])) + 1), m = Math.max(0, (50 - (b.x - a.x)) / 2) + 4; return x > a.x - m && x < b.x + m && y > a.y - m && y < b.y + m; }
  private drive(p: Pt) {
    const c = this.at(p), v = this.touchy && this.mode === 'route' ? this.near(p.x, p.y) : undefined; this.out = true; if (v && !v.belt) { c.x = Math.floor(v.cx); c.y = Math.floor(v.cy); }          // палец толще клетки: рядом со станком - значит, к нему
    if (this.mode === 'route' && this.from) { if (this.bias < 0 && (c.x !== this.from.x || c.y !== this.from.y)) this.bias = Math.abs(c.x - this.from.x) >= Math.abs(c.y - this.from.y) ? 0 : 1; this.to = c; }
    else if (this.mode === 'frame') this.to = c; else if (this.mode === 'pin') { const a = this.hall.toWorld(p.x, p.y); this.pin = { x: a.x + this.grab.x, y: a.y + this.grab.y }; } else if (this.mode === 'drag') this.mouse = { x: p.x, y: p.y }; else if (this.mode === 'row') this.lay(c); this.paint();
  }
  /** Ряд одинаковых мелочей от начала до мыши. Повели в другую сторону или назад - лишнее тут же убирается. */
  private laid: Unit[] = [];
  private lay(c: Pt) {
    const q = this.held; if (q.t !== 'item' || !this.from) return; const { w, from: a } = this, dx = c.x - a.x, dy = c.y - a.y; if (q.id === 'bridge') { if (dx || dy) { q.rot = Math.abs(dx) >= Math.abs(dy) ? dx > 0 ? 0 : 2 : dy > 0 ? 1 : 3; q.opts = { ...q.opts, n: Math.min(DIVE, Math.max(2, Math.abs(dx), Math.abs(dy))) }; } return; }          // мост тянется от въезда до съезда
    const d = Math.abs(dx) >= Math.abs(dy) ? dx >= 0 ? 0 : 2 : dy > 0 ? 1 : 3, n = Math.max(Math.abs(dx), Math.abs(dy)), line = Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + DX[d] * i, y: a.y + DY[d] * i })), want = new Set(line.map(key));
    w.batch(true); const extra = this.laid.filter(u => !want.has(key(u))); if (extra.length) { w.remove(extra); this.laid = this.laid.filter(u => !extra.includes(u)); }
    for (const p of line) { if (w.at(p.x, p.y) && !(line.length === 1 && w.under(q.id, p.x, p.y) && w.at(p.x, p.y)!.id !== q.id)) continue; const no = w.place(q.id, p.x, p.y, q.rot, { ...q.opts }); if (no) { if (no === 'Не хватает монет') { this.say(no, true); break; } continue; } const u = w.at(p.x, p.y); if (u) this.laid.push(u); this.snd('place', .4); }
  }
  /** Передумали посреди дела: Esc или правая кнопка. Взятое возвращается на место, а начатый ряд убирается. */
  private quit() { const was = this.mode; clearTimeout(this.timer); this.pts.clear(); this.mode = ''; if (was === 'lift') this.take({ t: 'none' }); else this.drop(true, was); this.paint(); }
  /** Отпустили после движения. */
  private drop(lost = false, was: Mode = this.mode) {
    const { w } = this, q = this.held;
    if (was === 'tap') { this.from = null; if (!lost) this.commit(); this.paint(); return; }
    if (was === 'row') { if (q.t === 'item' && q.id === 'bridge') { if (!lost) this.commit(); this.from = null; this.paint(); return; } if (lost && this.laid.length) { w.abandon(); this.laid = []; } else w.batch(false); this.from = null; this.touch(); return; }
    if (was === 'drag') { if (lost) { this.take({ t: 'none' }); return; } const p = this.plan(); if (p && !p.why) this.commit(); else if (this.touchy) { this.pin = this.pin ?? this.at2(); this.bar(); } else this.say('Сюда не поставить. Веди дальше и нажми на свободное место', true); this.paint(); return; }
    if (was === 'route') { const { from: a, to: b } = this; if (!lost && this.begun && a && b && a.x === b.x && a.y === b.y) { this.mode = 'route'; this.paint(); return; } if (!lost && a && b && a.x === b.x && a.y === b.y) { this.from = this.to = null; this.way = null; this.wayKey = ''; this.click({ x: this.press.x, y: this.press.y, b: 0 }); this.paint(); return; } if (!lost) this.laying(); this.from = this.to = null; this.begun = false; this.way = null; this.wayKey = ''; this.paint(); return; }
    if (was === 'frame') { const a = this.from, b = this.to, l = lost || !a || !b ? [] : this.gather(a, b); this.from = this.to = null; if (!l.length) { if (!lost) this.say('Тут ничего нет', true); if (q.t === 'frame' && q.once) this.take({ t: 'none' }); return; } if (q.t === 'cut') this.scrap(l); else if (q.t === 'frame' && q.next === 'cut') { this.take({ t: 'none' }); this.carry(l); } else if (q.t === 'frame' && q.next === 'copy') this.copy(l); else { this.take({ t: 'none' }); this.select(l); this.snd('queue'); } }
  }
  private at2(): Pt { const q = this.held, p = this.mouse ? this.hall.toWorld(this.mouse.x, this.mouse.y) : this.eye(); if (q.t !== 'carry') return p; const m = this.middle(q.units); return { x: m.x + p.x - this.grab.x, y: m.y + p.y - this.grab.y }; }
  /** Строим то, что показала тень ленты. */
  private laying() { if (this.wayKey.endsWith('~')) this.settle(this.wayKey.slice(0, -1)); const { w } = this, r = this.way; if (!r || !this.from || !this.to) return; if (this.from.x === this.to.x && this.from.y === this.to.y) return; if (r.bad) { this.say(r.bad, true); return; } const u = w.at(this.from.x, this.from.y); if (u && !u.belt && u === w.at(this.to.x, this.to.y)) { this.say('Это один и тот же предмет: веди к другому', true); return; } if (!r.rows.length) { this.say(r.near ? 'Строить ничего не надо: они рядом, груз перейдёт сам' : 'Тут уже есть лента'); return; } const no = w.build(r.rows); if (no) { this.say(no === 'Не хватает монет' ? `Не хватает ${num(w.bill(r.rows) - w.s.gold)} ${plural(w.bill(r.rows) - w.s.gold, 'монеты', 'монет', 'монет')}` : no, true); return; } this.snd('place'); if (r.mix.length) this.say('На эту ленту попадёт и чужой груз: она идёт вплотную к другому станку, люку или ящику'); this.touch(); if (this.tutor.fed) this.take({ t: 'none' }); }
  /** Всё, что попало в рамку: станок по его середине, мост по любому концу. */
  private gather(a: Pt, b: Pt): Unit[] { const [x0, x1] = a.x < b.x ? [a.x, b.x] : [b.x, a.x], [y0, y1] = a.y < b.y ? [a.y, b.y] : [b.y, a.y], hit = (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1; return this.w.units.filter(u => u.w > 2 ? hit(Math.floor(u.cx), Math.floor(u.cy)) : cells(u.id, u.x, u.y, u.rot, u.num).some(([x, y]) => hit(x, y))); }
  /** Нажали и отпустили на месте. */
  private click(p: { x: number; y: number; b: number }, was = '') {
    const q = this.held, { w } = this, u = this.press.unit?.gone ? undefined : this.press.unit, c = this.at(p);
    if (p.b === 2) { if (q.t !== 'none') this.take({ t: 'none' }); else this.select([]); return; } if (p.b) return;
    if (this.touchy && this.hall.cell < 20 && q.t === 'none' && u && u.w === 1) { this.hall.zoom(34 / this.hall.cell, p.x, p.y); return; }
    if (q.t === 'none' || q.t === 'carry' && was === 'lift' && !this.out && !this.pin && this.press.unit && q.units.includes(this.press.unit)) {          // подержал и отпустил на месте: это обычное нажатие
      if (q.t === 'carry') this.take({ t: 'none' }); if (!u) { this.select([]); return; } this.snd('click'); if ((this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && !this.line) { this.select(this.sel.includes(u) ? this.sel.filter(v => v !== u) : [...this.sel, u]); return; } if (u.belt) this.select(this.whole2(u), true); else this.select([u]); return;
    }
    if (q.t === 'cut') { if (u) this.scrap([u]); return; } if (q.t === 'frame') { if (u) { this.take({ t: 'none' }); this.select([u]); } return; }
    if (q.t === 'belt') { if (this.touchy && u && !u.belt) { c.x = Math.floor(u.cx); c.y = Math.floor(u.cy); } if (this.touchy) { if (!this.from || !this.pin) { this.from = c; this.pin = { x: c.x + .5, y: c.y + .5 }; this.bar(); } else { this.to = c; this.bias = 0; this.wayKey = ''; this.paint(); this.laying(); this.from = this.to = null; this.pin = null; this.way = null; this.bar(); } return; } if (u && !u.belt) { this.begin(c); return; } const old = w.at(c.x, c.y), no = old?.belt && old.id === q.id && old.rot === q.rot ? w.turnTo(old, (q.rot = (q.rot + 1) & 3)) : w.place(q.id, c.x, c.y, q.rot); if (no) this.say(no, true); else { this.snd('place'); this.touch(); } return; }
    if (this.pin) { if (this.onGhost(p.x, p.y)) this.commit(); else { const a = this.hall.toWorld(p.x, p.y); this.pin = { x: a.x, y: a.y }; } this.paint(); return; }
    if (this.touchy) { const a = this.hall.toWorld(p.x, p.y); this.pin = { x: a.x, y: a.y }; this.bar(); this.paint(); return; }
    if (q.t === 'item' && u && !w.under(q.id, c.x, c.y) && !this.plan()?.rows.length) return; this.commit();
  }
  /** Бросает начатое, ничего не строя. */
  private cancel(soft = false) { clearTimeout(this.timer); if (this.mode === 'row') this.w?.batch(false); if (!soft) this.pts.clear(); if (this.mode !== 'press' || !soft) this.mode = ''; this.from = this.to = null; this.begun = false; this.stay = ''; this.way = null; this.wayKey = ''; }

  // ------------------------------------------------------------ клавиши
  /** Нажат один Alt. Alt+Tab и смена раскладки значков не трогают: считаем, когда его отпустят. */
  private alt = false;
  private type(e: KeyboardEvent) {
    if (!this.on) return; const alt = e.code === 'AltLeft' || e.code === 'AltRight'; if (!alt || !e.repeat) this.alt = false;
    if (this.app.ui.win.isOpen || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return; if (alt) { e.preventDefault(); if (!e.repeat) this.alt = true; return; } const { held: q } = this, stop = () => e.preventDefault(), u = this.mouse && this.hall.pick(this.mouse.x, this.mouse.y);
    if (e.ctrlKey || e.metaKey) { if (e.code === 'KeyZ') { stop(); if (e.shiftKey) this.redo(); else this.undo(); } else if (e.code === 'KeyY') { stop(); this.redo(); } else if (e.code === 'KeyC' || e.code === 'KeyX') { stop(); const l = this.sel; if (l.length) { if (e.code === 'KeyC') this.copy(l); else this.carry(l); } else this.take({ t: 'frame', next: e.code === 'KeyC' ? 'copy' : 'cut' }); } else if (e.code === 'KeyA') { stop(); this.select([...this.w.units]); } return; }
    this.keys.add(e.code); if (/^Arrow/.test(e.code) && e.shiftKey && this.sel.length && !this.line) { stop(); const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code]!; if (!this.lesson(this.sel)) this.shove(this.crew(this.sel), dx, dy); return; }
    if (/^(Arrow|Key[WASD]$)/.test(e.code) || e.code === 'Space') { stop(); return; } if (e.repeat) return;
    if (e.code === 'Escape') { e.stopImmediatePropagation(); if (this.mode && this.mode !== 'press') this.quit(); else if (q.t !== 'none') this.take({ t: 'none' }); else if (this.sel.length) this.select([]); return; }
    if (e.code === 'KeyR') this.spin(e.shiftKey ? 3 : 1); else if (e.code === 'KeyQ') { if (u) this.same(u); else this.take({ t: 'none' }); } else if (e.code === 'KeyX' || e.code === 'Delete') { if (this.sel.length) this.scrap(this.sel); else if (u && q.t === 'none') this.scrap([u]); else this.take(q.t === 'cut' ? { t: 'none' } : { t: 'cut' }); } else if (e.code === 'KeyF') this.take({ t: 'frame' }); else if (e.code === 'KeyM' || e.code === 'Tab') { stop(); this.overview(); }
    else if (e.code === 'KeyB') this.app.ui.open('works-plans'); else if (e.code === 'KeyP') this.app.ui.open('works-stats'); else if (e.code === 'KeyG') this.app.ui.open('works-goals'); else if (e.code === 'KeyE') this.app.ui.open('works-book'); else if (e.key === '+' || e.key === '=') this.hall.zoom(1.2); else if (e.key === '-') this.hall.zoom(1 / 1.2);
    else if (/^[1-9]$/.test(e.key)) { const b = this.e.row.querySelectorAll<HTMLElement>('.wdev')[+e.key - 1]; if (b) this.want(b.dataset.id!); }
  }

  // ------------------------------------------------------------ подсветка на полу
  paint() {
    if (!this.on || !this.hall) return; const { hall, w, held: q } = this, marks: Mark[] = []; hall.marks([]);
    if (this.from && this.to && (this.mode === 'frame')) { const cut = q.t === 'cut' || q.t === 'frame' && q.next === 'cut'; marks.push({ x: Math.min(this.from.x, this.to.x), y: Math.min(this.from.y, this.to.y), w: Math.abs(this.from.x - this.to.x) + 1, h: Math.abs(this.from.y - this.to.y) + 1, c: cut ? 0xf08a7c : 0xfff3b0, a: .16 }); for (const u of this.gather(this.from, this.to).slice(0, 500)) marks.push({ x: u.x, y: u.y, w: u.w, h: u.h, c: cut ? 0xf08a7c : 0xfff3b0, a: .2 }); hall.ghost(null); }
    else if (q.t === 'belt') {
      const a = this.from, m = this.mouse ? this.hall.at(this.mouse.x, this.mouse.y) : null, b = this.to;
      if (a && b && (this.mode === 'route' || this.pin)) { const k = `${key(a)} ${key(b)} ${this.bias} ${this.flip} ${w.turn}`; if (k !== this.wayKey && k + '~' !== this.wayKey) { const hold = !!this.way && this.rests('way', k); this.wayKey = hold ? k + '~' : k; if (!hold) this.way = this.timed('way', () => route(w, a, b, { belt: q.id, bias: Math.max(0, this.bias), flip: this.flip })); } const r = this.way!, poor = !r.bad && w.bill(r.rows) > w.s.gold; hall.ghost(r.rows.length ? { rows: r.rows, x: 0, y: 0, bad: () => poor } : null); for (const p of [a, b]) { const u = w.at(p.x, p.y); marks.push(u ? { x: u.x, y: u.y, w: u.w, h: u.h, kind: 'pick', c: r.bad ? 0xf08a7c : 0x9be36a } : { ...p, w: 1, h: 1, c: r.bad ? 0xf08a7c : 0x9be36a }); } for (const p of r.mix) marks.push({ ...p, w: 1, h: 1, c: 0xf2b040 }); this.price(r, poor); }
      else { this.price(null, false); if (a && this.pin) { hall.ghost(null); marks.push({ ...a, w: 1, h: 1, c: 0x9be36a }); } else if (m && !this.touchy) { const u = w.at(m.x, m.y), k = `${q.id} ${q.rot}`; if (k !== this.rowsKey) { this.rowsKey = k; this.rows = [[q.id, 0, 0, q.rot]]; } if (u && !u.belt) { hall.ghost(null); marks.push({ x: u.x, y: u.y, w: u.w, h: u.h, kind: 'pick' }); } else { hall.ghost({ rows: this.rows, ...m, bad: () => false }); } } else hall.ghost(null); }
    } else {
      this.price(null, false); const p = q.t === 'none' || q.t === 'frame' || q.t === 'cut' ? null : this.plan();
      if (p) { hall.ghost({ rows: p.rows, x: p.x, y: p.y, bad: p.bad }); const lit = q.t === 'item' ? this.tutor.target(q.id) : undefined; if (lit) { const s = new Unit(lit); marks.push({ x: s.x, y: s.y, w: s.w, h: s.h, c: 0xffd75e, a: .3 }); } if (q.t === 'carry') for (const u of [...q.units, ...p.x || p.y || q.spin ? this.loose : []].slice(0, 400)) marks.push({ x: u.x, y: u.y, w: u.w, h: u.h, c: 0xffffff, a: .3 }); if (q.t === 'item') { const u = new Unit([q.id, p.x, p.y, q.rot, q.opts]), c = p.why ? 0xf08a7c : 0x9be36a; marks.push({ x: p.x, y: p.y, w: u.w, h: u.h, c, a: .2 }); if (q.id === 'port') marks.push({ x: p.x - 14, y: p.y - 14, w: 31, h: 31, kind: 'zone', c: 0x7fc3f0 }); } this.note(q, p.x, p.y); }
      else {
        const hintAt = this.tutor.ghost(), odd = this.tutor.point(); hall.ghost(hintAt); if (odd) marks.push({ x: odd.x, y: odd.y, w: odd.w, h: odd.h, kind: 'pick', c: 0xffd75e }); for (const r of hintAt?.rows ?? []) { const s = new Unit(r); marks.push({ x: s.x, y: s.y, w: s.w, h: s.h, c: 0xffd75e, a: .2 }); } const u = this.mouse && !this.touchy && this.mode !== 'pan' && !this.app.ui.win.isOpen ? hall.pick(this.mouse.x, this.mouse.y) : undefined;
        for (const s of this.sel.slice(0, 600)) marks.push(this.line ? { x: s.x, y: s.y, w: 1, h: 1, c: 0xfff3b0, a: .34 } : { x: s.x, y: s.y, w: s.w, h: s.h, kind: 'pick', c: 0xffe27a }); const one = this.sel.length === 1 ? this.sel[0] : u;
        if (u && !this.sel.includes(u)) marks.push({ x: u.x, y: u.y, w: u.w, h: u.h, kind: 'pick', c: q.t === 'cut' ? 0xf08a7c : 0xfff8dc });
        if (one && !one.track && !one.gone && w.settled && this.held.t === 'none') { const v = links(w, one); for (const s of v.from.slice(0, 40)) marks.push({ x: s.x, y: s.y, w: s.w, h: s.h, c: 0x7fc3f0, a: .24 }); for (const s of v.to.slice(0, 40)) marks.push({ x: s.x, y: s.y, w: s.w, h: s.h, c: 0xf2a65a, a: .24 }); }          // кто приносит - голубой, кто забирает - рыжий
      }
    }
    hall.marks(marks);
  }
  /** Слова о том, что выйдет, если отпустить здесь: станок над лентой встанет в линию или порвёт её, а за новые ленты при переносе придётся заплатить. */
  private note(q: Held, x: number, y: number) {
    const el = this.e.hold.querySelector<HTMLElement>('.what'); if (!el || q.t !== 'item' && q.t !== 'carry') return; el.dataset.plain ??= el.textContent ?? ''; const plain = el.dataset.plain, lack = Math.ceil(this.fee - this.w.s.gold); let t = plain;
    if (q.t === 'carry') t = this.torn ? `Не дотянется лент: ${this.torn}` : this.fee > 0 && lack > 0 ? `На новые ленты не хватает: ${num(lack)} ${plural(lack, 'монета', 'монеты', 'монет')}` : this.fee > 0 ? `${plain.split(':')[0]}, новые ленты: ${num(this.fee)} ${plural(this.fee, 'монета', 'монеты', 'монет')}` : plain;
    else { const k = `${q.id} ${q.opts.s ?? ''} ${x} ${y} ${q.rot} ${this.w.turn}`; if (this.fate[0] !== k) this.fate = [k, falls(this.w, q.id, x, y, q.rot, q.opts.s)]; t = { '': plain, join: 'Встанет в линию: лента под ним уберётся', loose: 'Лента под ним уберётся', cut: 'Порвёт эту ленту: груз с неё сюда не годится', end: 'Лента закончится здесь' }[this.fate[1]]; }
    if (el.textContent !== t) el.textContent = t;
  }
  private fate: [string, ReturnType<typeof falls>] = ['', ''];
  /** Цена пути рядом с палитрой, пока ведут ленту. */
  private price(r: Route | null, poor: boolean) {
    const q = this.held; if (q.t !== 'belt') return; const el = this.e.hold.querySelector('.what'); if (!el) return; if (!r) { const t = this.from && this.pin ? 'Теперь нажми, куда везти' : LEAD; if (el.textContent !== t) el.textContent = t; return; }
    const n = (id: string) => r.rows.filter(x => x[0] === id).length, cost = this.w.bill(r.rows), t = r.near ? 'Они рядом: груз перейдёт сам' : r.bad || !r.rows.length ? r.bad || 'Веди дальше' : [many(n('belt') + n('fast'), 'лента', 'ленты', 'лент'), many(n('cross'), 'перекрёсток', 'перекрёстка', 'перекрёстков'), many(n('bridge'), 'мост', 'моста', 'мостов'), n('router') ? 'развилка' : ''].filter(Boolean).join(', ') + (cost ? `: ${num(cost)} ${plural(cost, 'монета', 'монеты', 'монет')}` : ': подарок') + (poor ? `, не хватает ${num(cost - this.w.s.gold)}` : '') + (r.back ? ', груз поедет навстречу' : ''); if (el.textContent !== t) el.textContent = t;
  }
  private hint(x: number, y: number) { if (this.held.t !== 'none' || this.mode) { this.app.ui.tip(null); return; } const u = this.hall.pick(x, y); this.app.ui.tip(u ? this.about(u) : null, x, y); }
  /** Коротко о предмете под мышью. */
  private about(u: Unit): string[] { const { w } = this, m = mood(w, u), n = u.node, out = [u.make ? `${u.kind.name}: ${itemName(Object.keys(u.make.gives)[0]).toLowerCase()}` : u.set && u.set !== AUTO ? `${u.kind.name}: ${itemName(u.set).toLowerCase()}` : u.set === AUTO ? `${u.kind.name}, сам решает` : u.kind.name, m.text]; if (n instanceof Track) out.push(...[...new Set(this.lying(u))].slice(0, 3).map(itemName)); if (n instanceof Out && u.set) out.push(`На складе ${num(w.stock(u.set))}`); return out; }

  // ------------------------------------------------------------ каждый кадр
  tick(dt: number) {
    if (!this.on) return; const { hall } = this, open = this.app.ui.win.isOpen;
    if (this.keys.size && !open) { const k = (a: string, b: string) => this.keys.has(a) || this.keys.has(b) ? 1 : 0, v = 900 * dt, x = k('ArrowLeft', 'KeyA') - k('ArrowRight', 'KeyD'), y = k('ArrowUp', 'KeyW') - k('ArrowDown', 'KeyS'); if ((x || y) && !((this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && this.sel.length)) { hall.pan(x * v, y * v); const p = [...this.pts.values()][0]; if (p && this.mode && !['pan', 'press', 'pinch'].includes(this.mode)) this.drive(p); else if (this.mode === 'route' && this.mouse && this.from) this.to = hall.at(this.mouse.x, this.mouse.y); this.paint(); } }
    // у края экрана вид сам едет дальше, пока что-то тянут
    if (['drag', 'route', 'frame', 'pin'].includes(this.mode)) { const p = [...this.pts.values()][0]; if (p) { const r = this.room, m = this.touchy ? 44 : 28, e = (v: number, a: number, b: number) => v < a + m ? Math.min(1, (a + m - v) / m) : v > b - m ? -Math.min(1, (v - b + m) / m) : 0, x = e(p.x, 0, innerWidth - r.side), y = e(p.y, r.top - 8, innerHeight - r.foot + 8); if (x || y) { const v = (240 + 900 * Math.max(Math.abs(x), Math.abs(y))) * dt; hall.pan(x * v, y * v); this.drive(p); } } }
    if (this.grew && !open && !this.pts.size) { const n = this.grew; this.grew = 0; this.app.ui.open('works-level', n); }
    hall.tick(dt); this.app.snd.hum(hall.hum * (open ? .5 : 1)); this.tutor.tick(dt);
    if ((this.slow -= dt) < 0) {
      this.slow = .25; this.app.w.idle(); this.refresh(); this.office.beat(); this.newsT -= .25; if (this.news.length && this.newsT < 0 && !open && !this.tutor.on) { this.newsT = 3; const k = this.news.shift()!, u = this.w.units.find(q => q.make && k in q.make.gives); this.app.ui.toast(`Впервые сделано: ${itemName(k).toLowerCase()}!`); this.snd('gift'); if (u) hall.hail(u); }
      if ((this.stuckAt -= .25) < 0) { this.stuckAt = 1.5; this.watch(); }
    }
  }
  /** Кому нужна помощь: счётчик и список для кнопки. */
  private trouble = new Map<Unit, number>(); /** Чего не хватает с фермы, если других бед на заводе нет. */ private crops: string[] = []; private watch() { const { w } = this, now = performance.now(), live = new Set<Unit>(), crops = new Map<string, number>(); let other = 0; for (const u of w.units) { if (u.track || u.id === 'box' || u.id === 'in') continue; const m = mood(w, u); if (m.tone === 'help') { live.add(u); if (m.fix === 'farm' && m.item) crops.set(m.item, (crops.get(m.item) ?? 0) + 1); else other++; if (!this.trouble.has(u)) this.trouble.set(u, now); } } this.crops = other ? [] : [...crops].sort((a, b) => b[1] - a[1]).map(q => q[0]); for (const u of this.trouble.keys()) if (!live.has(u)) this.trouble.delete(u); this.stuck = [...this.trouble].filter(q => now - q[1] > 9000).map(q => q[0]); const b = this.e.alert; b.hidden = !this.stuck.length || this.tutor.on; this.put(b, this.crops.length ? `Нужен урожай: ${this.crops.slice(0, 3).map(k => itemName(k).toLowerCase()).join(', ')}` : `Ждут помощи: ${this.stuck.length}`); }
  /** Сколько секунд подряд не хватает энергии. */
  private dim = 0; private turn = 0; private next() { this.stuck = this.stuck.filter(q => !q.gone); if (this.crops.length) { this.snd('click'); this.toFarm(this.crops[0]); return; } const u = this.stuck[this.turn++ % Math.max(1, this.stuck.length)]; if (!u) return; this.snd('click'); this.seek(u); }
  put(el: HTMLElement, v: string) { if (el.textContent !== v) el.textContent = v; }
  refresh() {
    if (!this.on) return; const { w, e } = this, { p } = w, need = NEED[p.lvl - 1], gain = w.income.at(w.t) - w.spent.at(w.t);
    this.put(e.lvl, String(p.lvl)); this.put(e.name, p.name || 'Любимый завод'); this.put(e.xpT, p.lvl >= TOP ? 'Всё открыто' : `${num(p.xp)} / ${num(need)}`); e.xp.style.width = p.lvl >= TOP ? '100%' : `${Math.min(100, p.xp / need * 100)}%`; this.put(e.goldT, num(w.s.gold));
    this.dim = w.ratio < .95 ? this.dim + .25 : 0; e.lack.hidden = this.dim < 5 || this.tutor.on; if (!e.lack.hidden) this.put(e.lack, `Мало энергии: есть ${Math.round(w.supply)}, нужно ${Math.round(w.need)}`);
    this.put(e.powT, `${Math.round(w.need)}/${Math.round(w.supply)}`); e.pow.classList.toggle('bad', w.ratio < .98); e.pow.hidden = !this.tutor.can('power'); e.gain.hidden = !this.tutor.can('gain'); this.put(e.gainT, `+${num(Math.max(0, Math.round(gain)))}`);
    const ready = p.deals.filter(d => !w.wait(d) && w.stock(d.item) >= d.n).length; e.badge_deals.hidden = !ready; this.put(e.badge_deals, String(ready)); const halt = [...w.fleet.notes.values()].filter(n => ['port', 'machines', 'zone', 'shut', 'raw', 'money'].includes(n.t)).length; e.badge_goals.hidden = !halt; this.put(e.badge_goals, '!'); e.more.classList.toggle('news', !!(ready || halt) && !this.tutor.on);
    for (const [b, on] of [[e.undo, w.canUndo], [e.undo2, w.canUndo], [e.redo, w.canRedo]] as [HTMLButtonElement, boolean][]) if (b) b.disabled = !on; e.quick.hidden = !this.tutor.can('tools');
    for (const b of e.side.querySelectorAll<HTMLElement>('[data-k]')) b.hidden = !this.tutor.can(b.dataset.k!); const lag = p.owe; e.lag.hidden = lag < 60; if (lag >= 60) this.put(e.lag, `Завод навёрстывает время без тебя: ${Math.round((1 - lag / Math.max(lag, w.night.total)) * 100)}%`);
    const k = [p.lvl, this.group, JSON.stringify(p.gifts), this.tutor.sig].join(); if (k !== this.key) { this.key = k; this.palette(); }
    if ((this.chartT -= .25) < 0) { this.chartT = 5; this.chart.push(Math.round(gain)); if (this.chart.length > 120) this.chart.shift(); }
  }
  /** Ставит недостающие станки там, куда долетают дроны. Возвращает, почему не вышло. */
  spots(ids: string[]): Row[] | string {
    const { w } = this, ports = w.units.filter(u => u.id === 'port'); if (!ports.length) return 'Сначала поставь дронопорт'; const taken = new Set<string>(), out: Row[] = [], free = (x: number, y: number, wide: boolean) => { for (let i = -1; i < 4; i++) for (let j = -1; j < 4; j++) { const edge = i < 0 || j < 0 || i > 2 || j > 2, a = x + i, b = y + j; if (edge ? wide && (!!w.at(a, b)?.maker || taken.has(a + ',' + b + 'm')) : a < 0 || b < 0 || a >= w.W || b >= w.H || !!w.at(a, b) || taken.has(a + ',' + b)) return false; } return true; };
    for (const id of ids) { let best: Pt | null = null, far = Infinity; for (const wide of [true, false]) if (!best) for (const p of ports) { const r = 13; for (let y = p.y - r; y <= p.y + r; y++) for (let x = p.x - r; x <= p.x + r; x++) { const d = Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) * 2 + Math.abs(x - p.x) + Math.abs(y - p.y); if (d < far && free(x, y, wide)) { far = d; best = { x, y }; } } } if (!best) return 'Возле дронопорта нет места 3 на 3 клетки'; out.push([id, best.x, best.y, 0, { s: AUTO }]); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { taken.add(`${best.x + i},${best.y + j}`); taken.add(`${best.x + i},${best.y + j}m`); } }
    return out;
  }

  // ------------------------------------------------------------ окна: их рисует windows.ts, а содержимое в office.ts
  title(name: string, arg: unknown) { return this.office.title(name, arg); }
  sig(name: string, arg: unknown) { return this.office.sig(name, arg); }
  page(name: string, arg: unknown) { return this.office.page(name, arg); }
  beatAll() { this.office.pulse(); }
}
