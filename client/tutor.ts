// Обучение на заводе: Иван ведёт за руку от первой муки до завода, который сам держит на складе десять супов. На полу светится тень того, что поставить, в палитре светится кнопка.
// Учебная линия всегда стоит на одной и той же площадке 13 на 14 клеток: предмет сам встаёт на светлое место, поэтому застрять нельзя. Убрали что-то нужное или лента не довела груз - Иван возвращается к тому шагу.
import { D, itemName, MACHINES, MAKES, num, pieces, plural } from '../shared/data.ts';
import { harvest } from '../shared/game.ts';
import { AUTO, cells, IDS, Maker, route, type Row, type Unit } from '../shared/works.ts';
import { down } from '../shared/tow.ts';
import { icon } from './assets.ts';
import { add, h, type Kid } from './dom.ts';
import type { Factory } from './factory.ts';
import type { Ghost } from './hall.ts';

interface Step {
  /** Что говорит Иван. */ say: string | (() => string); /** И что он говорит, когда всё уже построено и осталось подождать. */ wait?: string;
  /** Что должно стоять после этого шага: клетки от угла учебной площадки. */ must?: Row[];
  /** Что поставить сейчас, если это не то же самое. */ rows?: () => Row[];
  /** Держится ли ещё то, чего одними предметами не описать. */ holds?: () => boolean;
  /** Какая кнопка светится: вид предмета или место в окне. */ glow?: () => string;
  /** Чего ещё дождаться, когда всё стоит. */ done?: () => boolean; /** Что случается, когда шаг сделан. */ after?: () => void;
  /** Эти предметы и кнопки появляются в палитре с этого шага. */ add?: string[]; open?: string[];
  /** Кто строил прежний завод, это уже умеет: такой шаг делается сам. */ known?: boolean;
  /** До какой строки площадки показывать цех. */ deep: number;
}
interface Quest { say: string | (() => string); done: () => boolean; lvl: number }
const SOUP = '%veg_soup', PLOT = [13, 14] as const, finger = () => matchMedia('(pointer: coarse)').matches;

const word = (t: string | (() => string)) => typeof t === 'string' ? t : t();

export class Tutor {
  private f: Factory; el = h('section', { class: 'wtutor', hidden: true }); private wait = 0; private idle = 0; private shownStep = -9; private marked = ''; private rowsKey = ''; private list: Row[] = []; private given = false; private build = 0; private quest = -1;
  constructor(f: Factory) { this.f = f; }
  private get w() { return this.f.w; }
  private get p() { return this.f.app.g.works?.p; }
  /** Идёт ли обучение. */
  get on() { const { p } = this; return !!p && p.lesson > 0; }
  get sig() { const { p } = this; return p ? `${p.lesson}` : ''; }
  private get step(): Step | null { const { p } = this; return p && p.lesson > 0 ? this.steps[p.lesson - 1] ?? null : null; }

  // ------------------------------------------------------------ что уже стоит
  /** Левый верхний угол учебной площадки. */
  private spotOf(): { x: number; y: number } { const [x, y] = this.p?.spot ?? [2, 1]; return { x, y }; }
  private far(r: Row): Row { const o = this.spotOf(); return [r[0], r[1] + o.x, r[2] + o.y, r[3] ?? 0, r[4] ?? 0]; }
  /** Стоит ли на этом месте такой предмет. */
  private stands(r: Row): Unit | undefined { const u = this.w.at(r[1], r[2]); return u && (u.id === r[0] || r[0] === 'belt' && u.belt) && u.x === r[1] && u.y === r[2] ? u : undefined; }
  /** И делает ли он то, что нужно. */
  private fits(r: Row) { const u = this.stands(r), s = r[4] ? r[4].s : undefined; return !!u && (!s || u.set === s); }
  private here(id: string, x: number, y: number) { return this.stands(this.far([id, x, y])); }
  private full(u?: Unit) { const n = u?.node; return n instanceof Maker && n.out.some(q => q > 1); }
  private have(u: Unit | undefined, k: string) { const n = u?.node; return n instanceof Maker && n.job ? n.have[n.job.need.findIndex(q => q[0] === IDS.get(k))] ?? 0 : 0; }
  private get stove() { return this.here('stove', 5, 1); }
  private get mill() { return this.here('mill', 1, 1); }
  private get shop() { return this.here('ship', 10, 1); }
  private get pan() { return this.here('evap', 1, 5); }
  /** Доходит ли груз от a до b. */
  private linked(a?: Unit, b?: Unit) { return !!a && !!b && down(this.w, a).has(b); }
  /** Чего не хватает, чтобы груз от a дошёл до b: клетки от угла площадки. */
  private rope(a?: Unit, b?: Unit): Row[] { if (!a || !b || this.linked(a, b)) return []; const o = this.spotOf(), m = (u: Unit) => ({ x: Math.floor(u.cx), y: Math.floor(u.cy) }); return route(this.w, m(a), m(b)).rows.map(q => [q[0], q[1] - o.x, q[2] - o.y, q[3] ?? 0, q[4] ?? 0] as Row); }
  /** Стоит ли плита в линии: к ней приходит мука, а от неё уходят лепёшки. */
  private get inline() { return this.linked(this.mill, this.stove) && this.linked(this.stove, this.shop); }
  /** Сколько сделано и продано с начала шага: завод мог работать и до него. */
  private base: { of: unknown; made: Float64Array; sold: Float64Array } | null = null;
  private since(what: 'made' | 'sold', k: string) { const { w } = this, i = IDS.get(k)!; if (this.base?.of !== w) this.base = { of: w, made: w.sums.made.slice(), sold: w.sums.sold.slice() }; return w.sums[what][i] - this.base[what][i]; }
  private sold(k: string) { return this.since('sold', k); } private made(k: string) { return this.since('made', k); }
  private get goal() { return this.w.p.goals.find(g => g.item === SOUP && g.once === undefined); }
  /** Просьба Бабы Нюры ещё не выполнена. */
  private get asked() { const d = this.w.p.deals[0]; return d.who === 'Баба Нюра' && d.item === SOUP && d.n === 6 && !d.at; }

  // ------------------------------------------------------------ шаги
  private steps: Step[] = [
    { say: 'Сделаем муку! Возьми внизу жернова и поставь туда, где светится пол.', must: [['mill', 1, 1, 0, { s: 'flour' }]], glow: () => '[data-id=mill]', add: ['mill'], known: true, deep: 4 },
    { say: 'Жерновам нужна кукуруза. Поставь вплотную к ним люк со склада: он отдаёт твой урожай тому, кто рядом. Первый ящик дарю!', must: [['out', 0, 2, 0, { s: 'corn' }]], glow: () => '[data-id=out]', wait: 'Кукуруза уже сыплется. Сейчас будет мука!', done: () => this.made('%flour') >= 2 || this.full(this.mill), add: ['out'], known: true, deep: 4 },
    { say: 'Смотри, мука! Продадим её. Поставь ворота «Продажа» туда, где светится пол.', must: [['ship', 10, 1]], glow: () => '[data-id=ship]', add: ['ship'], known: true, deep: 4 },
    { say: () => `Возьми ленту и проведи ${finger() ? 'пальцем' : 'мышкой'} от жерновов до ворот. Станок сам положит на неё муку, а лента довезёт.`, rows: () => this.stove ? [] : this.rope(this.mill, this.shop), holds: () => !!this.stove || this.linked(this.mill, this.shop), glow: () => '[data-id=belt]', wait: 'Мука поехала! Сейчас придут первые монеты.', done: () => this.sold('%flour') >= 2 || !!this.stove, add: ['belt'], after: () => this.f.app.ui.toast('Первые монеты! Запомни: лента кормит то, во что упирается', false, 'ivan_face_happy'), open: ['gain', 'tools'], known: true, deep: 4 },
    { say: () => { const u = this.stove, open = this.f.app.ui.win.isOpen; return !u ? 'Испечём лепёшки, это выгоднее! Поставь плиту прямо на ленту: она сама встанет в линию.' : u.set !== 'corncake' ? open ? 'Плита умеет разное. Выбери кукурузные лепёшки.' : 'Плита умеет разное. Нажми на неё и выбери кукурузные лепёшки.' : !this.linked(this.mill, u) ? 'Мука не доходит до плиты. Проведи ленту от жерновов до плиты.' : 'Лепёшки не доходят до ворот. Проведи ленту от плиты до «Продажи».'; },
      rows: () => { const u = this.stove; return !u || u.set !== 'corncake' ? [['stove', 5, 1, 0, { s: 'corncake' }]] : [...this.rope(this.mill, u), ...this.rope(u, this.shop)]; }, holds: () => this.stove?.set === 'corncake' && this.inline, glow: () => !this.stove ? '[data-id=stove]' : this.stove.set === 'corncake' ? '[data-id=belt]' : this.f.app.ui.win.isOpen ? '[data-make=corncake]' : '[data-act=recipe]', add: ['stove'], known: true, deep: 4 },
    { say: 'Лепёшкам нужны вода и соль. Начнём с воды: поставь люк сверху, вплотную к плите.', must: [['out', 6, 0, 0, { s: '%water' }]], glow: () => '[data-id=out]', wait: 'Вода уже льётся.', done: () => this.have(this.stove, '%water') >= 1, known: true, deep: 4 },
    { say: 'Соль сделаем сами. Поставь выпарку, а к ней люк: морская вода выкипит, соль останется.', must: [['evap', 1, 5, 0, { s: 'salt' }], ['out', 0, 6, 0, { s: '%sea' }]], glow: () => this.pan ? '[data-id=out]' : '[data-id=evap]', wait: 'Морская вода кипит. Сейчас появится соль!', done: () => this.made('%salt') >= 2 || this.full(this.pan), add: ['evap'], known: true, deep: 8 },
    { say: () => `Осталось довезти соль. Возьми ленту и проведи ${finger() ? 'пальцем' : 'мышкой'} от выпарки до плиты.`, rows: () => this.rope(this.pan, this.stove), holds: () => this.linked(this.pan, this.stove), glow: () => '[data-id=belt]', wait: 'Соль поехала! Подождём, пока продадутся первые лепёшки.', done: () => this.sold('%corncake') >= 3, after: () => { const { w } = this; if (w.p.lvl < 2) w.study(1e-6 + 60 - w.p.xp); }, open: ['power', 'book'], known: true, deep: 8 },
    { say: () => `Целая линия, и она работает без тебя! ${this.w.p.gifts.port || this.here('port', 5, 9) ? 'А теперь подарок: дронопорт.' : 'А теперь поставь дронопорт.'} Дроны сами носят станкам всё, что нужно. Ставь вот сюда.`, must: [['port', 5, 9]], glow: () => '[data-id=port]', add: ['port'], after: () => this.f.hall.zone(1), deep: 13 },
    { say: () => this.here('pot', 1, 9) ? `${this.f.app.ui.win.isOpen ? 'Выбери' : 'Нажми на котёл и выбери'} «Сам решает». Он сам поймёт, что варить.` : 'Сварим суп. Поставь варочный котёл на светлое место. Голубой пол показывает, куда долетают дроны.', must: [['pot', 1, 9, 0, { s: AUTO }]], glow: () => !this.here('pot', 1, 9) ? '[data-id=pot]' : this.f.app.ui.win.isOpen ? '[data-make=auto]' : '[data-act=recipe]', add: ['pot'], deep: 13 },
    { say: 'В суп нужна соль. Поставь ещё одну выпарку, она тоже будет решать сама.', must: [['evap', 9, 9, 0, { s: AUTO }]], glow: () => '[data-id=evap]', deep: 13 },
    { say: () => this.f.app.ui.win.isOpen ? 'Добавь овощной суп: пусть на складе всегда будет десять.' : `Теперь скажи заводу, чего ты хочешь: пусть держит десять овощных супов. Открой ${this.f.phone ? 'меню, а в нём ' : ''}«Запасы».`, holds: () => { const g = this.goal; return !!g && g.n >= 10 && !g.off && !g.when; }, glow: () => { const { win } = this.f.app.ui; return !win.isOpen ? '[data-k=goals]' : win.el.querySelector('.win.works-add') ? `[data-item="${SOUP}"]` : '[data-add]'; }, open: ['goals'], after: () => this.f.app.ui.win.close(), deep: 13 },
    { say: () => { const n = this.w.stock(SOUP), g = this.goal, all = g?.n ?? 10, s = g && this.f.office.note(g, this.w.fleet.notes.get(g)); return s?.tone === 'help' ? `Завод споткнулся. ${s.text}. Открой «Запасы»: там есть кнопка, которая поможет.` : `Всё, дальше завод сам! Дроны несут овощи, выпарка делает соль, котёл варит. Супов: ${Math.min(n, all)} из ${all}.`; }, done: () => this.w.stock(SOUP) >= (this.goal?.n ?? 10), after: () => { this.w.p.deals[0] = { who: 'Баба Нюра', item: SOUP, n: 6, gold: this.first ? 200 : 45, xp: 10 }; }, deep: 13 },
    { say: () => `Супы готовы! А вот и Баба Нюра: просит шесть. Открой ${this.f.phone ? 'меню, а в нём ' : ''}«Заказы» и отдай.`, glow: () => this.f.app.ui.win.isOpen ? '[data-give="0"]' : '[data-k=deals]', done: () => !this.asked, open: ['deals'], after: () => { this.f.app.ui.win.close(); this.finish(); }, deep: 13 },
  ];
  /** Задания после обучения: по одному, без спешки. */
  private quests: Quest[] = [
    { say: () => `Завод ест то, что растёт у тебя на ферме. ${this.f.app.g.s.level < D.CROPS.corn.lvl ? `Кукуруза откроется на ${D.CROPS.corn.lvl} уровне, посади её тогда` : 'Посади кукурузу'}: с одной грядки он получит ${pieces('corn')} штук.`, done: () => { const { g } = this.f.app, q = harvest(g, 'corn'); return q.ready + q.grows > 0 || (g.s.items.corn ?? 0) > 0; }, lvl: 1 },
    { say: () => this.w.units.some(u => u.id === 'pot' && u.set === AUTO) ? 'Держи на складе 10 компотов. Котёл уже есть, строить ничего не надо: добавь их в «Запасы».' : 'Держи на складе 10 компотов: добавь их в «Запасы». Там видно, чего не хватает, и кнопка поставит это сама.', done: () => this.w.stock('%compote') >= 10, lvl: 2 },
    { say: 'Держи 10 хлебов. В «Запасах» видно, каких станков не хватает, и кнопка поставит их сама.', done: () => this.w.stock('%bread') >= 10, lvl: 2 },
    { say: () => `Проложи линию картошки фри и сделай 20 порций. Масло сделает пресс, а соль выпарка. Готово: ${Math.min(20, this.w.p.made.fries ?? 0)} из 20.`, done: () => (this.w.p.made.fries ?? 0) >= 20, lvl: 1 },
    { say: 'Иван может сам сажать то, что нужно заводу: открой его окно на ферме и выбери в «Что сажать» строку «Что нужно заводу».', done: () => this.f.app.g.s.helper.crop === 'plant', lvl: 2 },
    { say: 'Обведи рамкой кусок завода, скопируй и сохрани чертёж. Потом его можно ставить сколько хочешь.', done: () => this.w.p.plans.length > 0, lvl: 1 },
    { say: 'Расширь цех: нажми на значок завода наверху.', done: () => this.w.p.hall > 0, lvl: 2 },
    { say: 'Выполни большой заказ: там платят сразу за много штук. Он в окне «Заказы».', done: () => (this.w.p.bigs ?? 0) > 0, lvl: 2 },
  ];

  // ------------------------------------------------------------ начало и конец
  enter() {
    const { p } = this; if (!p) return; this.shownStep = -9; if (p.lesson === 0) { this.f.app.ui.open('works-hello'); return; } if (p.lesson > 0 && !p.spot) p.spot = this.empty() ?? [2, 1]; this.draw();
  }
  hello(): [Kid, Kid?, Kid?] {
    const { f, w } = this, back = w.p.refund, go = (all: boolean) => { f.app.ui.win.close(); if (all) this.skip(); else this.restart(); };
    return [h('div', { class: 'cooking' }, icon(f.art, 'ivan_face_happy', 120, 136), h('p', {}, back !== undefined ? `Я открыл новый цех, большой! Теперь всё видно сверху. Старые станки разобрал и вернул ${num(back)} ${plural(back, 'монету', 'монеты', 'монет')}, товар лежит на складе. Показать, как тут теперь?` : 'Здесь пока пусто, но это ненадолго. Построим вместе первую линию? Всё для начала дарю.')), null, [h('button', { class: 'btn gray', type: 'button', onclick: () => go(true) }, 'Я сам, открой всё'), h('button', { class: 'btn', type: 'button', onclick: () => go(false) }, back !== undefined ? 'Покажи' : 'Давай!')]];
  }
  /** Подарки, из которых строится учебная линия. */
  private gifts() { const { p } = this.w, g = { mill: 1, out: 4, ship: 1, stove: 1, evap: 2, belt: 14, port: 1, pot: 1 }; for (const [k, n] of Object.entries(g)) p.gifts[k] = Math.max(p.gifts[k] ?? 0, n); }
  /** Свободное место под учебную площадку. */
  private empty(): [number, number] | null { const { w } = this, [a, b] = PLOT; for (let y = 1; y + b <= w.H; y += 2) for (let x = 2; x + a <= w.W; x += 2) { let ok = true; for (let j = 0; j < b && ok; j++) for (let i = 0; i < a; i++) if (w.at(x + i, y + j)) { ok = false; break; } if (ok) return [x, y]; } return null; }
  /** Начать урок. Монеты и сырьё дают только в первый раз, а второй набор станков - ещё раз, чтобы урок можно было повторить. */
  restart() {
    const { w, f } = this, { p } = w, was = p.school, at = p.lesson > 0 && p.spot || this.empty(); if (!at) { f.say('Для урока нужно пустое место 13 на 14 клеток. Освободи его или расширь цех', true); if (!p.lesson) this.skip(); return; }
    if (was !== 3 || !w.units.some(u => u.gift)) this.gifts(); p.spot = [at[0], at[1]]; p.lesson = 1; this.quest = -1; this.rowsKey = ''; this.shownStep = -9;
    if (!was) p.school = 1; else if (was === 2) p.school = 3; this.treat();
    f.take({ t: 'none' }); f.select([]); this.draw(); f.touch(); f.home();
  }
  /** Сырьё для урока дарю: пока он идёт, линия не встанет ни без урожая, ни без монет. */
  private treat() { const { raw, lesson } = this.p!; for (const k of lesson < 9 ? ['corn', '%water', '%sea'] : ['potato', 'carrot', '%water', '%sea']) if ((raw[k] ?? 0) < 30) raw[k] = (raw[k] ?? 0) + 60; }
  /** На то, что сейчас надо поставить, не хватает монет: дарю, иначе урок бы встал. */
  private lend() { const { w } = this, { gifts } = w.p, l = this.rows().filter(r => !this.stands(r)), id = l[0]?.[0]; if (!id || (gifts[id] ?? 0) > 0) return; const n = l.filter(r => r[0] === id).length; if (MACHINES[id].cost * n > w.s.gold) gifts[id] = n; }
  skip() { const { w } = this, { p } = w; if (p.lvl < 2) w.study(1e-6 + 60 - p.xp); if (!p.school) this.gifts(); this.leave(); this.draw(); this.f.touch(); }
  /** Первое ли это обучение. */
  private get first() { return this.p?.school === 1; }
  /** Обучение кончилось, доведённое или брошенное. */
  private leave() { const { p } = this.w; if ((p.school ?? 1) === 1) p.school = 2; p.lesson = -1; delete p.refund; delete p.spot; }
  private finish() { const { w } = this; if (this.first) this.gold(600); const n = w.stock(SOUP); this.leave(); this.f.snd('level'); this.f.app.ui.toast(`Готово! Супов осталось ${n}, и завод сам варит новые. Урожай он берёт с твоей фермы: сажай побольше, и он всё сделает`, false, 'ivan_face_happy'); this.f.touch(); }
  private gold(n: number) { this.w.s.gold += n; this.f.app.g.dirty++; this.f.snd('sell'); }

  // ------------------------------------------------------------ учебная площадка
  /** Чего на этом шаге ещё не хватает: клетки цеха. */
  private rows(): Row[] { const s = this.step; if (!s) return []; const k = `${this.p!.lesson} ${this.w.turn}`; if (k !== this.rowsKey) { this.rowsKey = k; this.list = (s.rows ? s.rows() : s.must ?? []).map(r => this.far(r)).filter(r => !this.fits(r)); } return this.list; }
  /** Осталось только подождать. */
  private get rest() { const s = this.step; return !!s?.wait && !this.rows().length && (!s.holds || s.holds()); }
  /** Всё для этого шага уже стоит: ленту из рук можно убрать, чтобы было видно палитру. */
  get fed() { return this.on && !this.rows().length; }
  /** Цело ли то, что построено на шаге i. */
  private kept(i: number) { const s = this.steps[i]; return (s.must ?? []).every(r => this.fits(this.far(r))) && (!s.holds || s.holds()); }
  ghost(): Ghost | null { const r = this.on ? this.rows().filter(q => !this.stands(q)) : []; return r.length ? { rows: r, x: 0, y: 0, bad: () => false, soft: true } : null; }
  /** Станок стоит где надо, но делает не то: его и надо нажать. */
  point(): Unit | undefined { if (!this.on) return undefined; for (const r of this.rows()) { const u = this.stands(r); if (u && !u.belt) return u; } return undefined; }
  view() { if (!this.on) return null; const o = this.spotOf(), s = this.step!; return { x0: o.x - 1, y0: o.y - 1.6, x1: o.x + 12.6, y1: o.y + s.deep }; }
  /** Куда на этом шаге встанет такой предмет. */
  target(id: string): Row | undefined { return this.on ? this.rows().find(r => r[0] === id && !this.stands(r)) : undefined; }
  /** Предмет учебной линии: пока идёт урок, его не трогают. */
  owns(u: Unit): boolean { const { p } = this; if (!p || p.lesson < 1) return false; const o = this.spotOf(); return this.steps.slice(0, p.lesson).some(s => s.must?.some(r => r[0] === u.id && r[1] + o.x === u.x && r[2] + o.y === u.y)) || u === this.stove; }
  /** Можно ли сейчас переносить эти предметы. */
  frees(l: Unit[]) { return !this.on || !l.some(u => this.owns(u)); }
  /** Понадобится ли эта клетка дальше по уроку. */
  keeps(x: number, y: number) { const o = this.spotOf(); return this.on && x >= o.x && y >= o.y && x < o.x + PLOT[0] && y < o.y + PLOT[1]; }
  /** Что показывать в палитре. null - всё, что открыто. */
  shown(): string[] | null { if (!this.on) return null; const n = this.p!.lesson; return this.steps.slice(0, n).flatMap(s => s.add ?? []).reverse(); }
  /** Показана ли уже кнопка: во время обучения их становится больше с каждым шагом. */
  can(k: string) { if (!this.p) return true; if (this.p.lesson < 0) return true; if (k === 'help') return true; return this.steps.slice(0, Math.max(0, this.p.lesson)).some((s, i) => s.open?.includes(k) && (i < this.p!.lesson - 1 || k === 'goals' || k === 'deals')); }
  /** С какой настройкой предмет попадает в руки на этом шаге. */
  preset(id: string): string | undefined { if (!this.on) return undefined; const r = this.target(id); return r && r[4] ? id === 'stove' || id === 'pot' ? undefined : r[4].s : id === 'out' ? 'corn' : undefined; }
  spot(id: string) { const r = id ? this.target(id) : undefined; if (!r) return null; const big = ['mill', 'ship', 'stove', 'evap', 'port', 'pot'].includes(id) ? 1.5 : .5; return { x: r[1] + big, y: r[2] + big }; }
  least(k: string) { return this.on && k === SOUP ? this.w.stock(SOUP) + 10 : 10; }
  nudge() { this.wait = 0; }

  // ------------------------------------------------------------ облачко Ивана
  private draw() {
    const { el, f, p } = this; if (!p) return; const s = this.step, q = p.lesson < 0 ? this.quests[p.mark] : undefined; this.glow(''); el.hidden = !s && !(q && q.lvl <= p.lvl && this.f.on); if (el.hidden) return; const text = h('p'), kids: Kid[] = [icon(f.art, 'ivan_face_smile', f.phone ? 46 : 64, f.phone ? 52 : 72)];
    if (s) { const auto = h('button', { class: 'btn small gray', type: 'button', onclick: () => { f.snd('click'); this.help(); } }, 'Построить за меня'); kids.push(h('div', { class: 'wsay' }, h('small', {}, `Шаг ${p.lesson} из ${this.steps.length}`), text, s.must || s.rows ? h('div', { class: 'btns' }, auto) : null), h('button', { class: 'x', type: 'button', 'aria-label': 'Закончить обучение', onclick: () => this.stop() })); }
    else kids.push(h('div', { class: 'wsay' }, h('small', {}, 'Задание, награда 150 монет'), text), h('button', { class: 'x', type: 'button', 'aria-label': 'Пропустить задание', onclick: () => { f.snd('close'); p.mark++; f.touch(); this.draw(); } }));
    el.replaceChildren(); add(el, [h('div', { class: 'panel' }, kids)]); this.line = text; this.talk(); el.animate([{ transform: 'translateX(-18px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: 'ease-out' });
  }
  private line: HTMLElement | null = null;
  /** Что Иван говорит прямо сейчас. На телефоне окно закрывает его облачко, поэтому эти же слова стоят и в окне. */
  get words(): string {
    const s = this.step, odd = this.odd; if (!s) return word(this.quests[this.p!.mark]?.say ?? ''); if (odd) { const need = this.rows().find(r => this.stands(r) === odd)![4], k = need ? need.s ?? '' : ''; return odd.id === 'out' ? `Здесь нужна ${itemName(k).toLowerCase()}. Нажми на обведённый люк и выбери её.` : k === AUTO ? 'Нажми на обведённый станок и выбери «Сам решает».' : `Здесь нужен другой рецепт. Нажми на обведённый станок и выбери «${itemName(Object.keys(MAKES[k].gives)[0])}», где нужна ${itemName(Object.keys(MAKES[k].need)[0]).toLowerCase()}.`; }
    if (!this.rest) return word(s.say); const shut = this.w.units.find(u => u.id === 'out' && this.owns(u) && u.off); return shut ? 'Люк со склада выключен. Нажми на него и включи.' : s.wait!;
  }
  /** Предмет стоит на месте, но делает не то. Про плиту и котёл урок говорит сам. */
  private get odd(): Unit | undefined { const u = this.point(); return u && u.id !== 'stove' && u.id !== 'pot' ? u : undefined; }
  private talk() { const s = this.step, { rest } = this, t = this.words, b = this.el.querySelector<HTMLElement>('.btns:not(.wquit)'); if (this.line && this.line.textContent !== t) this.line.textContent = t; if (b && this.line) b.hidden = rest; }
  private stop() { if (this.line && !this.el.querySelector('.wquit')) { this.f.snd('click'); this.line.after(h('div', { class: 'btns wquit' }, h('button', { class: 'btn small', type: 'button', onclick: () => { this.f.snd('click'); this.draw(); } }, 'Учиться дальше'), h('button', { class: 'btn small gray', type: 'button', onclick: () => { this.f.snd('close'); this.skip(); } }, 'Закончить'))); this.line.textContent = 'Закончить обучение? Подарки останутся у тебя, а вернуться можно в «Помощи».'; this.line = null; } }
  /** Что лишнее стоит на месте этих предметов. Ленту под лентой не трогаем: она просто повернётся. */
  stray(r: Row[]): Unit[] { const out = new Set<Unit>(), lane = (id: string) => ['belt', 'fast', 'router', 'cross', 'bridge'].includes(id); for (const q of r) for (const [x, y] of cells(q[0], q[1], q[2], q[3] ?? 0, q[4] ? q[4].n : 0)) { const u = this.w.at(x, y); if (u && !this.owns(u) && !(u.track && lane(q[0])) && (!u.track || r.length > 1 || cells(q[0], 0, 0, 0).length < 2 || u.id === 'bridge') && !(u.id === q[0] && u.x === q[1] && u.y === q[2])) out.add(u); } return [...out]; }
  /** Построить этот шаг за игрока. Чужое, что стоит на дороге, убираем: монеты за него вернутся. */
  private help() {
    const { f, w } = this, s = this.step; if (!s) return; f.take({ t: 'none' }); const r = this.rows(); if (!r.length) return; const way = this.stray(r); if (way.length) w.remove(way);
    const odd = r.length === 1 ? this.stands(r[0]) : undefined, no = odd && r[0][4] ? void w.tune(odd, { s: r[0][4].s }) : w.build(r); if (no) { f.say(no, true); return; }          // станок стоит, но делает не то: только меняем ему дело
    for (const q of r) { const u = w.at(q[1], q[2]); if (u) f.hall.poof(u.cx, u.cy, u.w > 1 ? 1.4 : .7); } f.app.ui.win.close(); f.snd('place'); f.touch();
  }
  /** Подсвечивает нужную кнопку. */
  private glow(sel: string) { if (this.f.phone && sel.startsWith('[data-k=') && !this.f.e.side.classList.contains('open')) sel = '.wmore'; if (sel === this.marked && (!sel || document.querySelector('.wglow'))) return; for (const e of document.querySelectorAll('.wglow')) e.classList.remove('wglow'); this.marked = sel; if (sel) for (const e of document.querySelectorAll(`#works ${sel}, .modal ${sel}`)) { e.classList.add('wglow'); if (e.closest('.wrow')) e.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } }

  tick(dt: number) {
    if ((this.wait -= dt) > 0) return; this.wait = .25; const { p, f } = this; if (!p) return;
    if (p.lesson < 0) { const q = this.quests[p.mark]; if (!q) { this.el.hidden = true; return; } if (this.quest !== p.mark || this.el.hidden === (q.lvl <= p.lvl)) { this.quest = p.mark; this.draw(); } if (q.lvl <= p.lvl && q.done()) { this.gold(150); this.w.study(30); f.app.ui.toast('Задание выполнено! +150 монет', false, 'ivan_face_happy'); f.snd('quest'); p.mark++; f.touch(); this.draw(); } return; }
    if (!p.lesson) { if (!f.app.ui.win.isOpen) this.restart(); return; }          // приветствие закрыли крестиком: просто начинаем
    if (!this.step) { p.lesson = this.steps.length; return; }
    if (f.held.t !== 'carry') for (let i = 0; i < p.lesson - 1; i++) if (!this.kept(i)) { p.lesson = i + 1; f.say('Чего-то не хватает. Вернёмся к этому шагу'); f.touch(); break; }
    this.treat(); this.lend(); const s = this.step!; if (this.shownStep !== p.lesson) { this.shownStep = p.lesson; this.base = null; this.idle = 0; this.build = 0; this.rowsKey = ''; const q = f.held; if ((q.t === 'belt' || q.t === 'item') && !f.busy && !this.rows().some(r => r[0] === q.id)) f.take({ t: 'none' }); this.draw(); if (s.must || s.rows || p.lesson > 12) this.look(); f.paint(); }
    this.talk(); this.idle += .25; this.glow((f.held.t === 'none' || f.app.ui.win.isOpen) && !this.rest ? this.odd ? this.odd.id === 'out' ? '[data-act=item]' : '[data-act=recipe]' : s.glow?.() ?? '' : ''); this.el.querySelector('.btns .gray')?.classList.toggle('wglow2', this.idle > 25);
    const ready = !this.rows().length && (!s.holds || s.holds()) && (!s.done || s.done());
    if (s.known && p.refund !== undefined && !ready) { if ((this.build += .25) > 1 && this.build < 1.5) { this.build = 9; this.help(); } }          // прежний завод он уже строил: знакомое ставится само
    if (!ready || f.held.t === 'carry') return;
    f.snd('quest'); s.after?.(); if (p.lesson > 0) { p.lesson++; if (p.lesson > this.steps.length) p.lesson = this.steps.length; } f.touch(); this.wait = .5; this.draw();
  }
  /** Показывает площадку, если нужное место не видно или слишком мелко. */
  private look() { const v = this.view(); if (!v) return; const { hall } = this.f, r = this.f.room, a = hall.screenOf(v.x0, v.y0), b = hall.screenOf(v.x1, v.y1); if (a.x < r.left - 30 || a.y < r.top - 30 || b.x > innerWidth - r.side + 20 || b.y > innerHeight - r.foot + 30 || hall.cell < 26) this.f.home(); }
}
