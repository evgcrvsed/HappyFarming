// Панели поверх фермы: карточка игрока, меню, инструменты, очередь, подсказки и Иван с обучением.
import { D, dia, info, itemName, num, plural, realTime, xpNeed } from '../shared/data.ts';
import { helperStuck, REAL_LEVEL, starved, type Ev } from '../shared/game.ts';
import { SAY } from '../shared/season.ts';
import { IVAN } from '../shared/nick.ts';
import type { App } from './app.ts';
import { icon, setIcon } from './assets.ts';
import { plantIcon } from './factory.ts';
import { Chat, CHAT } from './chat.ts';
import { face } from './doll.ts';
import { PAD } from './games.ts';
import { add, clamp, h, svg, type Kid } from './dom.ts';
import { TOOLS, type Face, type Tool } from './play.ts';
import { thingPic } from './views.ts';
import { Windows } from './windows.ts';

const MENU: [string, string, string][] = [['shop', 'Магазин', 'ui_shop'], ['store', 'Склад', 'ui_store'], ['bank', 'Банк', 'ui_bank'], ['stylist', 'Гардероб', 'ui_stylist'], ['quests', 'Квесты', 'ui_quest'], ['gift', 'Подарки', 'ui_gift'], ['awards', 'Награды', 'ui_award'], ['birds', 'Птицы', 'bullfinch_sit_f1'], ['games', 'Мини-игры', '']];
const TOOL_PIC: Partial<Record<Tool, string>> = { hand: 'ui_hand', shovel: 'ui_shovel', water: 'ui_water', sow: 'item_basket', fert: 'ui_fert', cut: 'ui_sickle', move: 'ui_move', remove: 'ui_remove' };
/** Подписи инструментов на телефоне. */
const VERBS: Partial<Record<Tool, string>> = { hand: 'Рука', shovel: 'Копать', water: 'Полить', sow: 'Посадить', fert: 'Удобрить', cut: 'Срезать', move: 'Двигать', remove: 'Убрать' };
/** Что делать с инструментом, который сейчас в руках: на телефоне это написано над нижней панелью. */
const HINTS: Partial<Record<Tool, string>> = {
  shovel: 'Копаем: нажимай на траву и пустые грядки', water: 'Поливаем: нажимай на грядки или веди по ним', sow: 'Сажаем: нажимай на грядки или веди по ним', fert: 'Удобряем: нажимай на ростки',
  move: 'Двигаем: нажми на предмет', remove: 'Убираем на склад: нажми на предмет',
};
/** Кнопка рядом с инструментом: что он делает сейчас и что сделает сразу на всех грядках. */
const ALL: Partial<Record<Tool, [string, string]>> = { shovel: ['Копаем', 'Вскопать все'], water: ['Поливаем', 'Полить все'], sow: ['Сажаем', 'Засеять все'], fert: ['Удобряем', 'Удобрить все'], cut: ['Срезаем', 'Срезать все'] };
const BARS = '<path d="M7 12h26M7 20h26M7 28h26" fill="none" stroke="#a9683a" stroke-width="4.6" stroke-linecap="round"/>';
/** Слова Ивана к шагам обучения. Само задание и награда берутся из баланса. */
const LINES: Record<string, string> = {
  harvest: 'Привет! Я Иван, твой друг. Редис уже созрел: нажми на две готовые грядки, фермер сам подойдёт и всё соберёт.',
  dig: 'После урожая землю копают заново. Нажми на пустую грядку или возьми лопату и нажми на траву.',
  sow: 'Земля готова! Нажми на вскопанную грядку и выбери, что посадить.',
  water: 'Политое растёт быстрее. Нажимай на ростки подряд, все встанут в очередь.',
  sold: 'Урожай лежит на складе. Продай пару редисок, монеты пригодятся.',
  tree: 'Дерево плодоносит снова и снова. Купи его в магазине и поставь, где нравится.',
  help: 'Загляни к соседям: прогони ворон, полей грядки. За помощь дают монеты и топливо.',
  orders: 'Соседи платят за урожай больше, чем склад. Выполни один заказ в «Квестах».',
};

const and = (a: string[]) => a.length > 1 ? `${a.slice(0, -1).join(', ')} и ${a.at(-1)}` : a[0];

export class Ui implements Face {
  app: App;
  win: Windows;
  chat: Chat;
  root = h('div', { id: 'hud' });
  private e: Record<string, HTMLElement> = {};
  private gold = 0;
  private t = 0; private slow = 0; private idle = 0;
  private toolBtn = new Map<string, HTMLElement>();
  private rigBtn = new Map<string, HTMLElement>();
  private badges = new Map<string, HTMLElement[]>();
  private tipEl = h('div', { class: 'tip', hidden: true }); private tipKey = ''; private tipT = 0;
  private lab = h('div', { class: 'lab', hidden: true });
  private finger = h('div', { class: 'finger', hidden: true }, h('i'));
  private flying = 0;
  private hidden = false;
  private seedBox = h('div', { class: 'seeds panel', hidden: true });
  private more = h('div', { class: 'more panel', hidden: true });
  private stuckAt = -99;
  private season = ''; private spot?: { x: number; y: number };      // какой сезон на панели и для какой грядки открыт выбор семян
  private left = '';                            // сколько грядок ждёт инструмента в руках
  private calm = 1.2;                           // раньше этого времени окно Ивана не показываем
  private advice = '';                          // разовая подсказка Ивана, которая сейчас на экране
  private greeted = '';

  constructor(app: App) {
    this.app = app;
    this.win = new Windows(app); this.chat = new Chat(app);
    this.build();
    addEventListener('pointerdown', this.aside, true);
    document.body.append(this.root, this.chat.el, this.win.el, this.tipEl, this.lab, this.finger);
    this.gold = app.g.s.gold;
    this.layout(); addEventListener('resize', () => this.layout());
    this.toolChanged(); this.look(); this.refresh();
  }
  private get g() { return this.app.g; }
  private get art() { return this.app.art; }

  // ------------------------------------------------------------ разметка
  private round(pic: string | HTMLElement, label: string, fn: (b: HTMLElement) => void, cls = '', size = 30): HTMLButtonElement {
    const b = h('button', { class: 'round ' + cls, type: 'button', 'aria-label': label, 'data-tip': label, onclick: () => { this.app.snd.play('click'); fn(b); b.blur(); } }, typeof pic === 'string' ? icon(this.art, pic, size) : pic);
    return b;
  }
  private badge(key: string, b: HTMLElement) { const n = h('em', { class: 'badge', hidden: true }); b.append(n); this.badges.set(key, [...(this.badges.get(key) ?? []), n]); return b; }
  private build() {
    const a = this.art, e = this.e, go = (w: string) => () => this.open(w);
    const face = h('canvas', { width: 120, height: 120 });
    e.face = face;
    e.card = h('div', { class: 'card panel' },
      h('button', { class: 'face', type: 'button', 'aria-label': 'Гардероб', onclick: go('stylist') }, face),
      h('div', { class: 'heart', 'aria-label': 'Уровень' }, icon(a, 'ui_heart', 44), e.lvl = h('b')),
      h('div', { class: 'bar xp' }, e.xp = h('i'), e.xpT = h('span')),
      h('button', { class: 'cash', type: 'button', 'aria-label': 'Монеты и бриллианты: открыть банк', onclick: go('bank') }, e.goldBox = h('span', { class: 'gold' }, icon(a, 'ui_coin', 20), e.gold = h('b')), e.gemBox = h('span', { class: 'gems' }, icon(a, 'ui_gem', 20), e.gems = h('b'))),
      e.fuelBox = h('div', { class: 'fuel', 'data-tip': 'Топливо для трактора' }, icon(a, 'ui_fuel', 20), h('div', { class: 'bar' }, e.fuel = h('i'), e.fuelT = h('span'))));
    e.menu = h('nav', { class: 'menu' }, MENU.map(([w, label, pic]) => { const b = this.round(pic || svg(PAD, 40, 40), label, go(w), 'big', 38); this.badge(w, b); return h('div', { class: 'mi' }, h('span', {}, label), b); }));
    e.people = this.badge('people', this.round('ui_people', 'Соседи и друзья', go('people'), 'big people', 38));
    e.chat = this.badge('chat', this.round(svg(CHAT, 38, 40), 'Чат', () => this.chat.isOpen ? this.chat.close() : this.chat.open(), 'big talk'));
    e.plant = this.badge('plant', this.round(plantIcon(this.app.art, 42), 'Завод', () => this.app.factory.enter(), 'big plant'));
    e.play = this.round(svg(PAD, 40, 40), 'Вернуться в игру', go('games'), 'big playing'); e.play.append(h('b', { class: 'badge' }, '!'));
    e.menuV = this.badge('all', this.round(svg(BARS, 34, 40), 'Меню', () => this.flip(this.more), 'big menu-v'));             // в гостях нижней панели нет, а окна нужны и там
    e.nav = h('div', { class: 'nav' }, e.zoom = h('div', { class: 'zoom' }, this.round('ui_gear', 'Настройки', go('settings'), 'small', 24), this.round('ui_plus', 'Ближе', () => this.app.w.zoom(1.25), 'small', 24), this.round('ui_minus', 'Дальше', () => this.app.w.zoom(.8), 'small', 24), e.eye = this.round('ui_eye', 'Спрятать кнопки', () => this.hide(), 'small hider', 24)));

    // снизу: Иван, рамка, инструменты, тракторы
    e.ivan = h('button', { class: 'ivan', type: 'button', 'aria-label': 'Иван помогает', 'data-tip': 'Иван: помогать или отдыхать', onclick: () => this.toggleIvan() }, icon(a, 'ivan_face_smile', 58, 58), h('i', { class: 'heart' }), h('i', { class: 'dot' }));
    this.badge('ivan', e.ivan);
    e.ivanSet = this.round('ui_gear', 'Что делать Ивану', go('helper'), 'tool', 26);
    e.frame = this.round('ui_frame', 'Рамка: выделить много грядок', () => this.app.play.toggleFrame(), 'tool', 30);
    const quick = h('div', { class: 'quick panel' }, h('div', { class: 'duo' }, e.ivan, e.ivanSet), e.frame), cap = (t: string) => h('span', { class: 'cap' }, t);
    e.tools = h('div', { class: 'tools panel' }, TOOLS.map(([t, name, hint], i) => {
      const b = this.round(TOOL_PIC[t]!, `${name}. ${hint} [${i + 1}]`, () => { if (t === 'sow') this.seeds(); else if (t === 'cut') this.cuts(); else { this.shut(); this.app.play.set(t); } }, 'tool', 32);
      b.append(cap(VERBS[t]!)); this.toolBtn.set(t, b); return b;
    }));
    e.frameP = this.round('ui_frame', 'Рамка: выделить много грядок', () => { this.shut(); this.app.play.toggleFrame(); }, 'tool phone-only frame', 32); e.frameP.append(cap('Обвести'));
    this.toolBtn.get('fert')!.after(e.frameP);
    e.tractors = h('div', { class: 'tractors panel' }, Object.entries(D.TRACTORS).map(([k, t]) => {
      const b = this.round(`pic_tractor_${k}`, t.name, () => this.tractor(k), 'rig', 46);
      b.append(h('i', { class: 'lock' }, icon(a, 'ui_lock', 18)), cap('')); this.rigBtn.set(k, b); return b;
    }));
    e.box = h('div', { class: 'box' }, h('header', { class: 'phone-only' }, h('b', {}, 'Что будем делать?'), h('button', { class: 'x', type: 'button', 'aria-label': 'Закрыть', onclick: () => this.shut() })), e.tools, h('small', { class: 'phone-only' }, 'Рука сама собирает, копает и поливает: просто нажми на грядку'), e.tractors);
    // на телефоне внизу один ряд кнопок с подписями
    const tab = (cls: string, label: string, pic: HTMLElement, fn: () => void) => h('button', { class: 'tab ' + cls, type: 'button', onclick: () => { this.app.snd.play('click'); fn(); } }, pic, cap(label));
    e.face2 = h('i', { class: 'ivan' }, icon(a, 'ivan_face_smile', 58, 58), h('i', { class: 'heart' }), h('i', { class: 'dot' }));
    e.dockP = h('nav', { class: 'tabbar panel phone-only' }, this.badge('ivan', tab('', 'Иван', e.face2, go('helper'))), e.storeP = this.badge('store', tab('', 'Склад', icon(a, 'ui_store', 36), go('store'))),
      e.toolP = tab('main', 'Инструменты', icon(a, 'ui_hand', 38), () => this.flip(e.box)), this.badge('shop', tab('', 'Магазин', icon(a, 'ui_shop', 36), go('shop'))), e.moreB = this.badge('all', tab('menu-btn', 'Меню', svg(BARS, 36, 40), () => this.flip(this.more))));
    // в гостях
    e.visit = h('div', { class: 'visit panel', hidden: true }); this.tuck('visit', e.visit, 'помощь', 'down');
    e.guest = h('div', { class: 'guest panel', hidden: true }); this.tuck('guest', e.guest, 'карточку хозяина', 'up');
    e.hold = h('div', { class: 'hold panel', hidden: true });
    e.queue = h('div', { class: 'queue panel', hidden: true }, e.queueT = h('span'), h('button', { class: 'btn small red', type: 'button', onclick: () => { this.app.sim.stopAll(); this.app.snd.play('cancel'); } }, icon(a, 'ui_cancel', 20), 'Отменить всё'));
    e.toasts = h('div', { class: 'toasts', 'aria-live': 'polite' });
    e.tut = h('div', { class: 'tut', hidden: true });
    e.level = h('div', { class: 'levelup', hidden: true });
    e.sprout = h('div', { class: 'sprout', hidden: true, 'aria-hidden': true });
    e.sprout.innerHTML = '<svg viewBox="0 0 40 40"><path class="soil" d="M6 34q14-7 28 0z"/><path class="stem" d="M20 33V14"/><path class="l1" d="M20 22q-11 0-12-9 11-1 12 9z"/><path class="l2" d="M20 17q1-10 12-10 0 10-12 10z"/></svg>';
    e.net = h('div', { class: 'net panel', hidden: true });
    this.more.append(...([['shop', 'Магазин', 'ui_shop'], ['store', 'Склад', 'ui_store'], ['bank', 'Банк', 'ui_bank'], ['quests', 'Квесты', 'ui_quest'], ['gift', 'Подарки', 'ui_gift'], ['people', 'Соседи', 'ui_people'], ['awards', 'Награды', 'ui_award'], ['birds', 'Птицы', 'bullfinch_sit_f1'], ['games', 'Мини-игры', ''], ['stylist', 'Гардероб', 'ui_stylist'], ['settings', 'Настройки', 'ui_gear'], ['help', 'Помощь', 'ui_heart']] as const)
      .map(([w, label, pic]) => this.badge(w, h('button', { class: 'mi ' + w, type: 'button', onclick: () => { this.app.snd.play('click'); this.open(w); } }, pic ? icon(a, pic, 42) : svg(PAD, 42, 40), h('span', {}, label)))));
    e.dock = h('div', { class: 'dock' }, quick, e.box, e.dockP); e.top = h('div', { class: 'top' }, e.card);
    this.tuck('top', e.top, 'карточку', 'up'); this.badge('all', this.tuck('menu', e.menu, 'меню', 'up')); this.badge('all', this.tuck('dock', e.dock, 'инструменты', 'down'));
    this.seedBox.addEventListener('wheel', w => {                    // колесо мыши листает семена вбок
      const r = this.seedBox.querySelector('.row'); if (!r || r.scrollWidth <= r.clientWidth || Math.abs(w.deltaX) > Math.abs(w.deltaY)) return;
      r.scrollLeft += w.deltaY * (w.deltaMode ? 30 : 1); w.preventDefault();
    }, { passive: false });
    add(this.root, [
      e.top, e.menu, e.guest, e.tut, e.level,
      h('div', { class: 'corner' }, e.people, e.chat, e.plant, e.play, e.menuV, e.sprout), e.nav,
      e.bottom = h('div', { class: 'bottom' }, e.toasts, e.net, this.more, this.seedBox, e.hold, e.queue, e.visit, e.dock)]);
  }
  /** Ручка на краю панели: прячет её за край экрана и достаёт обратно. Что спрятано, помнит само устройство. */
  private tuck(key: string, el: HTMLElement, name: string, side: 'up' | 'down') {
    const b = h('button', { class: 'tuck ' + side, type: 'button', onclick: () => { this.app.snd.play('click'); this.stow(key, !el.classList.contains('away')); } }, svg('<path d="M9 14.5l11 11 11-11" fill="none" stroke="#a9683a" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round"/>', 17, 40));
    this.tucks.set(key, { el, b, name }); el.append(b);
    this.stow(key, this.app.local.away.includes(key));
    return b;
  }
  private tucks = new Map<string, { el: HTMLElement; b: HTMLElement; name: string }>();
  private stow(key: string, away: boolean) {
    const { el, b, name } = this.tucks.get(key)!, { local } = this.app, say = (away ? 'Показать ' : 'Спрятать ') + name;
    el.classList.toggle('away', away); b.setAttribute('aria-label', say); b.title = say;
    if (away) this.shut();
    if (local.away.includes(key) !== away) { local.away = away ? [...local.away, key] : local.away.filter(k => k !== key); this.app.store(); }
  }
  /** Меню закрывается, если нажать мимо него. */
  private aside = (e: Event) => { const t = e.target as Element; if (!this.more.hidden && !this.more.contains(t) && !t.closest?.('.menu-btn')) this.more.hidden = true; };
  private flip(el: HTMLElement) {
    const open = el.classList.contains('open') || el === this.more && !el.hidden;
    this.shut();
    if (el === this.more) el.hidden = open; else el.classList.toggle('open', !open);
  }
  /** Закрывает всё, что раскрыто над панелью инструментов. */
  get popped() { return !this.more.hidden || !this.seedBox.hidden; }
  shut() { this.more.hidden = true; this.seedBox.hidden = true; this.e.box.classList.remove('open'); }
  private layout() {
    const w = innerWidth, hh = innerHeight, phone = Math.min(w, hh) < 540 || w < 860, c = document.body.classList;
    const was = c.contains('phone');
    c.toggle('phone', phone); c.toggle('tall', phone && w < (w > hh * 1.3 ? 540 : 640)); c.toggle('tight', !phone && w < 1240);
    (phone ? this.e.bottom : this.root).prepend(this.chat.heard);
    if (was !== phone) this.toolChanged();
  }
  private hide() { this.hidden = !this.hidden; document.body.classList.toggle('bare', this.hidden); this.shut(); this.e.eye.setAttribute('aria-label', this.hidden ? 'Показать кнопки' : 'Спрятать кнопки'); this.e.eye.dataset.tip = this.hidden ? 'Показать кнопки' : 'Спрятать кнопки'; }

  // ------------------------------------------------------------ Face: то, что зовёт управление
  busy() { return this.win.isOpen || this.app.factory.on; }
  open(name: string, arg?: unknown) {
    this.shut(); this.tip(null);
    if (name === { sell: 'store', bird: 'bird', season: 'shop', works: 'works-hello' }[this.advice]) this.heeded();
    this.win.open(name, arg);
  }
  toolChanged() {
    const { play, sim } = this.app, e = this.e, g = this.g;
    for (const [t, b] of this.toolBtn) b.setAttribute('aria-pressed', String(play.tool === t));
    const seed = this.toolBtn.get('sow')!.querySelector<HTMLElement>('.ic')!;
    setIcon(this.art, seed, play.crop ? 'item_' + play.crop : 'item_basket');
    for (const [k, b] of this.rigBtn) { const own = g.s.tractors.includes(k); b.querySelector('.cap')!.textContent = own || D.TRACTORS[k].lvl <= g.s.level ? D.TRACTORS[k].name.replace('Трактор-п', 'П') : `с ${D.TRACTORS[k].lvl} уровня`; b.classList.toggle('locked', !own); b.setAttribute('aria-pressed', String(play.tool === 'tractor' && play.rig === k)); b.dataset.tip = own ? `${D.TRACTORS[k].name}: ${D.TRACTORS[k].hint.toLowerCase()}` : `${D.TRACTORS[k].name}: в магазине с ${D.TRACTORS[k].lvl} уровня`; }
    for (const b of [e.frame, e.frameP]) b.setAttribute('aria-pressed', String(play.frameOn));
    const phone = document.body.classList.contains('phone'), { tool } = play, todo = play.todo, frame = phone && play.frameOn, every = todo.all && !frame ? ALL[tool] : undefined;
    const held = play.holding ?? (g.visit ? null : frame ? { pic: 'ui_frame', text: 'Обведи пальцем сразу много грядок' } : every ? { pic: TOOL_PIC[tool]!, text: every[0] } : phone && HINTS[tool] ? { pic: TOOL_PIC[tool]!, text: HINTS[tool]! } : null);
    setIcon(this.art, e.toolP.querySelector<HTMLElement>('.ic')!, held && !['place', 'area'].includes(tool) ? held.pic : 'ui_hand'); e.toolP.classList.toggle('on', !!held);
    e.hold.hidden = !held;
    if (held) {
      const key = [held.pic, held.text, play.turnable, play.touchy, tool, todo.list.length, todo.all, todo.cost].join();
      if (e.hold.dataset.key !== key) {
        e.hold.dataset.key = key;
        const small = (text: string, fn: () => void, cls = '') => h('button', { class: 'btn small ' + cls, type: 'button', onclick: fn }, text);
        e.hold.replaceChildren(icon(this.art, held.pic, 34), h('span', { class: 'what' + (every && tool !== 'cut' ? ' plain' : '') }, held.text));
        if (play.turnable) e.hold.append(h('button', { class: 'btn small blue', type: 'button', 'aria-label': 'Повернуть', onclick: () => play.rotate() }, icon(this.art, 'ui_rotate', 20), h('span', { class: 'wide' }, 'Повернуть')));
        if (play.touchy && (play.moving || play.tool === 'place')) e.hold.append(small('Поставить', () => play.confirm()));
        if (every) {
          const n = todo.list.length, text = n && n < todo.all ? `${every[1].slice(0, -4)} ${n} из ${todo.all}` : `${every[1]}: ${todo.all}`;      // не на все хватает монет
          e.hold.append(h('button', { class: 'btn small' + (tool === 'cut' ? ' red' : ''), type: 'button', onclick: () => play.all() }, text, todo.cost ? h('span', { class: 'cost' }, icon(this.art, 'ui_coin', 18), num(todo.cost)) : null));
        }
        if (play.tool === 'area' && g.s.helper.area) e.hold.append(small('Все грядки', () => { g.s.helper.area = null; g.dirty++; this.toolChanged(); play.refresh(); }, 'gray'));
        e.hold.append(small(play.moving ? 'Отмена' : play.tool === 'place' ? 'Хватит' : 'Готово', () => { const area = play.tool === 'area'; play.cancel(); if (area) this.open('helper'); }, 'orange'));
      }
    }
    void sim;
  }
  /** Выбор семян. then - грядка, на которую их сразу посадить. */
  seeds(then?: { x: number; y: number }) {
    if (this.g.visit) return;
    if (!this.seedBox.hidden && !then && this.seedBox.dataset.of === 'seeds') { this.seedBox.hidden = true; return; }
    this.shut(); this.seedBox.dataset.of = 'seeds'; this.spot = then; this.seedBox.hidden = false; this.sowing(then);
  }
  private sowing(then?: { x: number; y: number }) {
    const { play } = this.app, s = this.g.s, fed = this.g.works?.wants(), own = (q: [string, { lvl: number }][]) => q.filter(([, c]) => c.lvl <= s.level).map(([k]) => k);
    const all = this.win.crops().filter(([k]) => this.g.timely(k)), many = own(all).length > 10, now = many ? this.win.sorted(all) : all, ids = own(now);      // всегда в том же порядке, что в магазине
    if (s.tut < D.TUTORIAL.length) ids.reverse();              // новичку сначала то, что растёт быстрее
    const next = now.map(([, c]) => c).filter(c => c.lvl > s.level).sort((a, b) => a.lvl - b.lvl)[0];
    this.seedBox.replaceChildren(h('header', {}, h('b', {}, 'Что посадим?'), many && this.win.sorts(() => this.sowing(then)), h('button', { class: 'x', type: 'button', 'aria-label': 'Закрыть', onclick: () => { this.seedBox.hidden = true; } })),
      h('div', { class: ids.length > 10 ? 'row two' : 'row' }, ids.map(k => h('button', { class: 'seed', type: 'button', 'aria-pressed': String(k === play.crop), onclick: () => {
        this.app.snd.play('click'); this.seedBox.hidden = true; play.set('sow', { crop: k });
        if (then) { this.app.sim.add('sow', then.x, then.y, k); this.app.snd.play('queue'); }
      } }, fed?.has(k) ? h('i', { class: 'when fed', 'data-tip': 'Нужно заводу' }, plantIcon(this.art, 24)) : D.CROPS[k].season && h('i', { class: 'when' }, icon(this.art, 'ui_' + D.CROPS[k].season, 22)), icon(this.art, 'item_' + k, 46), h('b', {}, D.CROPS[k].name), h('small', {}, realTime(D.CROPS[k].hours, s.opts.speed)), this.win.price(D.CROPS[k].cost))),
        next && h('div', { class: 'seed soon' }, icon(this.art, 'ui_lock', 30), h('small', {}, `${next.name} с ${next.lvl} уровня`))));
    this.seedBox.querySelector('[aria-pressed=true].seed')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });      // выбранное видно, даже если оно в конце
  }
  /** Выбор для серпа: срезать грядки по одной или весь вид, который растёт. */
  cuts() {
    if (this.g.visit) return;
    if (!this.seedBox.hidden && this.seedBox.dataset.of === 'cuts') { this.seedBox.hidden = true; return; }
    this.shut();
    const { play } = this.app, n = new Map<string, number>();
    for (const o of play.grown(null)) n.set(o.id, (n.get(o.id) ?? 0) + 1);
    if (!n.size) { this.toast('На грядках пока ничего не растёт'); return; }
    const pick = (only: string | null, pic: string, name: string, about: string) => h('button', { class: 'seed', type: 'button', 'aria-pressed': String(play.tool === 'cut' && play.only === only), onclick: () => { this.app.snd.play('click'); this.seedBox.hidden = true; play.set('cut', { only }); } }, icon(this.art, pic, 46), h('b', {}, name), h('small', {}, about));
    this.seedBox.dataset.of = 'cuts';
    this.seedBox.replaceChildren(h('header', {}, h('b', {}, 'Что срежем?'), h('button', { class: 'x', type: 'button', 'aria-label': 'Закрыть', onclick: () => { this.seedBox.hidden = true; } })),
      h('div', { class: 'row' }, pick(null, 'ui_sickle', 'По клеткам', 'любые грядки'), this.win.crops().filter(([k]) => n.has(k)).map(([k, c]) => pick(k, 'item_' + k, c.name, `${n.get(k)} ${plural(n.get(k)!, 'грядка', 'грядки', 'грядок')}`))),
      h('p', { class: 'note' }, 'Грядка освободится под новые семена. Монеты за срезанное не вернутся, а созревшее попадёт на склад.'));
    this.seedBox.hidden = false;
  }
  tip(lines: string[] | null, x = 0, y = 0, stay = false) {
    const t = this.tipEl;
    clearTimeout(this.tipT);
    if (!lines || this.win.isOpen) { t.hidden = true; return; }
    const key = lines.join('\n');
    if (key !== this.tipKey) { this.tipKey = key; t.replaceChildren(...lines.map((l, i) => h(i ? 'div' : 'b', {}, l))); }
    t.hidden = false;
    const w = t.offsetWidth, hh = t.offsetHeight, touch = this.app.play.touchy;
    t.style.transform = `translate(${clamp(x + (touch ? -w / 2 : 16), 6, innerWidth - w - 6)}px,${clamp(touch ? y - hh - 34 : y + 20, 6, innerHeight - hh - 6)}px)`;
    if (stay) this.tipT = window.setTimeout(() => { t.hidden = true; }, 2800);
  }
  label(text: string | null, x = 0, y = 0) {
    this.lab.hidden = !text;
    if (!text) return;
    if (this.lab.textContent !== text) this.lab.textContent = text;
    this.lab.style.transform = `translate(${clamp(x + 18, 6, innerWidth - 190)}px,${clamp(y - 44, 6, innerHeight - 40)}px)`;
  }

  // ------------------------------------------------------------ Иван и тракторы
  toggleIvan(on = !this.g.s.helper.on) {
    const s = this.g.s.helper;
    s.on = on; this.g.dirty++;
    this.app.snd.play(on ? 'helper_on' : 'helper_off');
    this.toast(on ? s.area ? 'Иван взялся за выбранные грядки' : 'Иван взялся за дело' : 'Иван отдыхает', false, on ? 'ivan_face_happy' : 'ivan_face_smile');
    if (!this.g.visit) { this.app.sim.ivan.face(this.app.sim.me); this.app.sim.ivan.start('stand', 1.1); }
    this.refresh();
  }
  private tractor(k: string) {
    const { play } = this.app, g = this.g;
    if (!g.s.tractors.includes(k)) { this.win.tab.shop = 'tech'; this.open('shop'); return; }
    this.shut();
    if (play.tool === 'tractor' && play.rig === k) { play.set('hand'); return; }
    play.set('tractor', { rig: k as never });
    if (k === 'sow' && !play.crop) { this.toast('Выбери семена, и сеялка поедет', true); this.seeds(); }
  }

  // ------------------------------------------------------------ сообщения
  /** box - где всплыть, если не там, где обычно. На заводе свой уголок: привычный там спрятан. */
  toast(msg: string, bad = false, face = '', box = this.app.factory?.on ? this.app.factory.toasts : this.e.toasts) {
    const same = [...box.children].find(c => (c as HTMLElement).dataset.msg === msg) as HTMLElement | undefined;
    if (same) { same.animate([{ transform: 'scale(1.06)' }, { transform: 'scale(1)' }], 200); return; }
    const el = h('div', { class: 'toast panel' + (bad ? ' bad' : ''), 'data-msg': msg }, face && icon(this.art, face, 34, 34), h('span', {}, msg));
    box.append(el);
    for (const c of [...box.querySelectorAll('.toast')].slice(0, -3)) c.remove();
    setTimeout(() => { el.classList.add('gone'); setTimeout(() => el.remove(), 300); }, 2300 + msg.length * 32);
  }
  /** Значок летит из мира в панель: урожай на склад, монеты в кошелёк. */
  private fly(pic: string, wx: number, wy: number, to: HTMLElement, size = 34, delay = 0) {
    if (this.flying > 14 || document.hidden) return;
    const r = to.getBoundingClientRect(), p = this.app.w.screenOf(wx, wy);
    if (!r.width || p.x < -40 || p.y < -40 || p.x > innerWidth + 40 || p.y > innerHeight + 40) return;
    const el = icon(this.art, pic, size), out = h('div', { class: 'fly' }, el), tx = r.x + r.width / 2 - size / 2, ty = r.y + r.height / 2 - size / 2;
    this.flying++; document.body.append(out);
    const dur = 620 + Math.hypot(tx - p.x, ty - p.y) * .45;
    out.animate([{ transform: `translateX(${p.x - size / 2}px)` }, { transform: `translateX(${tx}px)` }], { duration: dur, delay, fill: 'both', easing: 'cubic-bezier(.5,0,.8,.6)' });
    el.animate([{ transform: `translateY(${p.y - 20}px) scale(.4)`, opacity: 0 }, { transform: `translateY(${p.y - 66}px) scale(1.15)`, opacity: 1, offset: .24, easing: 'cubic-bezier(.5,0,.9,.7)' }, { transform: `translateY(${ty}px) scale(.55)`, opacity: 1 }], { duration: dur, delay, fill: 'both', easing: 'ease-out' })
      .onfinish = () => { out.remove(); this.flying--; to.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }], 240); };
  }
  private get storeButton() { return this.e.storeP.offsetWidth ? this.e.storeP : this.badges.get('store')![0].parentElement!; }

  /** Событие от правил игры. */
  event(e: Ev) {
    if (e.t === 'toast') this.toast(e.msg, e.bad);
    else if (e.t === 'advice') this.advise(e.id);
    else if (e.t === 'gain') this.fly('item_' + e.item, e.x, e.y, this.storeButton);
    else if (e.t === 'coins') for (let i = 0; i < Math.min(5, e.n); i++) this.fly('ui_coin', e.x + (i - 2) * .16, e.y - (i % 2) * .2, this.e.goldBox, 24, i * 70);
    else if (e.t === 'level') { this.levelUp(e.level); this.toolChanged(); }                                   // с уровнем открывается и техника
    else if (e.t === 'tut') { this.greeted = ''; this.advice = ''; this.idle = 0; this.tutorial(e.done >= D.TUTORIAL.length); }
    if (e.t === 'money' || e.t === 'level') this.refresh();
  }
  private levelUp(lvl: number) {
    this.calm = this.t + 1.8;                                                  // сначала праздник, потом окно Ивана
    const el = this.e.level, all = this.win.unlocked(lvl), room = document.body.classList.contains('phone') ? 4 : 5, news = all.slice(0, all.length > room ? room - 1 : room), more = all.length - news.length;
    el.replaceChildren(h('div', { class: 'big' }, icon(this.art, 'ui_heart', 92), h('b', {}, lvl)),
      h('div', { class: 'txt' }, h('strong', {}, 'Новый уровень!'), h('span', { class: 'gifts' }, this.win.price(50 * lvl), this.win.price(1, true)), news.length ? h('div', { class: 'news' }, news.map(([pic, name]) => h('figure', {}, icon(this.art, pic, 40), h('figcaption', {}, name))), more ? h('figure', { class: 'rest' }, h('b', {}, `+${more}`), h('figcaption', {}, 'и ещё')) : null) : null));
    el.hidden = false; el.onclick = () => { el.hidden = true; this.open('level', lvl); };
    el.animate([{ transform: 'translate(-50%,-30px) scale(.7)', opacity: 0 }, { transform: 'translate(-50%,4px) scale(1.04)', opacity: 1, offset: .6 }, { transform: 'translate(-50%,0) scale(1)', opacity: 1 }], { duration: 520, easing: 'ease-out' });
    clearTimeout(this.levelT); this.levelT = window.setTimeout(() => { el.hidden = true; }, 6500);
  }
  private levelT = 0;
  /** Случилось впервые: Иван один раз объясняет, что с этим делать. Пока он говорит, обучение ждёт. */
  private advise(id: 'pest' | 'sell' | 'bird' | 'season' | 'works') {
    const { helper } = this.g.s, now = SAY[this.g.season], fresh = this.g.seasonal.map(k => D.CROPS[k].name.toLowerCase());
    if (id === 'pest' && helper.on && helper.shoo) { this.toast('Прилетела ворона! Не волнуйся, я её прогоню', false, 'ivan_face_happy'); return; }
    if (id === 'bird' && (this.advice || this.win.isOpen)) { this.g.unsaid(id); return; }      // расскажет следующая птица
    if (this.advice && this.advice !== id) this.g.unsaid(this.advice);                        // один совет вытеснил другой: про тот расскажем потом
    const { text, yes, go, no } = {
      pest: { text: 'На грядки прилетают вороны и прыгают жабы, с ними всё растёт вдвое медленнее. Нажми на такую грядку и прогони. Или позови меня: я буду гонять их сам, а ещё поливать, собирать и сажать.', yes: 'Позвать Ивана', go: () => this.toggleIvan(true), no: 'Прогоню сам' },
      sell: { text: 'Монеты кончились? Не беда: урожай лежит на складе, продай его, и монеты появятся.', yes: 'Открыть склад', go: () => this.open('store'), no: 'Понятно' },
      bird: { text: 'Смотри, птичка прилетела! Нажми на неё, и она появится в альбоме. В каждое время года птицы разные, а редкие прилетают совсем нечасто.', yes: 'Открыть альбом', go: () => this.open('birds'), no: 'Понятно' },
      works: { text: 'За полем стоит старый завод, и я его починил! Там из урожая делают муку, суп, майонез и ещё сто с лишним вещей. Построим первую линию?', yes: 'Пойти на завод', go: () => this.app.factory.enter(), no: 'Потом' },
      season: { text: `Сейчас ${now.now.toLowerCase()}, и в магазине появились новые семена: ${and(fresh.length > 4 ? [...fresh.slice(0, 3), `ещё ${fresh.length - 3}`] : fresh)}. Сажать их можно только ${now.till}, а дозреют они и потом.`, yes: 'Посмотреть семена', go: () => { this.win.tab.shop = 'crop'; this.open('shop'); }, no: 'Понятно' },
    }[id];
    const btn = (t: string, cls: string, fn: () => void) => h('button', { class: 'btn small ' + cls, type: 'button', onclick: () => { this.app.snd.play('click'); this.heeded(); fn(); } }, t);
    this.advice = id;
    this.e.tut.replaceChildren(h('div', { class: 'who' }, this.speak(icon(this.art, 'ivan_face_smile', 92, 104), 'point', text)), h('div', { class: 'say panel' }, h('p', {}, text), h('div', { class: 'btns' }, btn(yes, '', go), btn(no, 'gray', () => {}))));
    this.e.tut.hidden = false; this.e.tut.classList.remove('short');
    this.e.tut.animate([{ transform: 'translateX(-24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 360, easing: 'ease-out' });
  }
  private heeded() { this.advice = ''; this.greeted = ''; this.e.tut.hidden = true; }
  /** Почему Иван стоит, хотя грядки просят работы. Пусто - всё в порядке. */
  get ivanWoe(): string {
    const { g } = this.app, h = g.s.helper, why = h.on && !this.app.sim.chore ? helperStuck(g) : '', off = why.startsWith('season/') && D.CROPS[why.slice(7)];
    return off ? `${off.name}: сажают только ${SAY[off.season!].when}. Выбери в моих настройках, что посадить` : why === 'seeds' ? 'Не знаю, что сажать. Выбери в моих настройках' : why !== 'money' ? '' : `Монет на семена не хватает${h.keep ? `, запас ${num(h.keep)} я не трогаю` : ''}. ` + (Object.keys(g.s.items).some(k => g.s.items[k] > 0) ? 'Продай что-нибудь на складе' : 'Помоги соседям, они заплатят');
  }
  /** Что случилось, пока игрока не было. */
  welcome(away: number, news: { guest: string; helped: number }[] = []) {
    if (news.length) {
      const n = news.reduce((a, q) => a + q.helped, 0), who = news.slice(0, 4).map(q => q.guest).join(', ') + (news.length > 4 ? ` и ещё ${news.length - 4}` : '');
      this.toast(`Пока тебя не было, в гостях ${news.length > 1 ? 'были' : 'был игрок'}: ${who}.` + (n ? ` Помощь на грядках: ${n} ${plural(n, 'раз', 'раза', 'раз')}.` : ''), false, 'ui_people');
    }
    const f = this.g.home, ripe = f.objs.filter(o => o.kind === 'plot' && o.ready).length, got = f.objs.filter(o => o.kind !== 'plot' && o.ready).length, dry = f.objs.filter(o => o.withered).length;
    if (this.g.s.tut >= D.TUTORIAL.length && away > 90) {
      const what = [ripe && `${ripe} ${plural(ripe, 'грядка созрела', 'грядки созрели', 'грядок созрело')}`, got && `${got} ${plural(got, 'подарок', 'подарка', 'подарков')} от животных и деревьев`, dry && `${dry} ${plural(dry, 'засохла', 'засохли', 'засохло')}`].filter(Boolean).join(', ');
      this.toast(`С возвращением! ${what ? what[0].toUpperCase() + what.slice(1) + '.' : 'На ферме всё спокойно.'}`, false, 'ivan_face_happy');
    }
  }

  // ------------------------------------------------------------ обучение
  private talk: { el: HTMLElement; rest: string; from: number; till: number } | null = null;
  /** Лицо Ивана живое: пока фраза новая, он говорит, потом слушает и моргает. */
  speak(face: HTMLElement, rest: string, text: string) { this.talk = { el: face, rest, from: this.t, till: this.t + Math.min(5, .7 + text.length * .045) }; return face; }
  private mimic() {
    const k = this.talk, t = this.t;
    if (!k || !k.el.isConnected) return;
    const i = Math.floor((t - k.from) * 7), n = t < k.till ? k.rest === 'point' ? ['point', 'point2'][i % 2] : ['talk', 'talk2', 'smile', 'talk2', 'talk', 'smile', 'talk2'][i * 3 % 7] : k.rest === 'smile' && t % 3.9 < .15 ? 'blink' : k.rest;
    setIcon(this.art, k.el, 'ivan_face_' + (this.art.has('ivan_face_' + n) ? n : k.rest));
  }
  private tutorial(finished = false) {
    if (this.advice) return;
    const s = this.g.s, el = this.e.tut, now = D.TUTORIAL[s.tut];
    if (finished) {
      const bye = () => { el.hidden = true; };
      const text = 'Ты теперь настоящий фермер! Хочешь, я буду помогать: поливать, собирать и сажать, что скажешь?';
      el.replaceChildren(h('div', { class: 'who' }, this.speak(icon(this.art, 'ivan_face_happy', 92, 104), 'happy', text)), h('div', { class: 'say panel' }, h('p', {}, text),
        h('div', { class: 'btns' }, h('button', { class: 'btn small', type: 'button', onclick: () => { bye(); this.open('helper'); } }, 'Да, помогай'), h('button', { class: 'btn small gray', type: 'button', onclick: bye }, 'Пока сам'))));
      el.hidden = false; this.greeted = 'конец';
      return;
    }
    if (!now || this.g.visit && now[1] !== 'help') { if (this.greeted !== 'конец') el.hidden = true; return; }
    const [text, key, need, gold] = now, have = Math.max(0, Math.min(need, (s.stats[key] || 0) - s.tut_base)), sig = key + have + !!this.g.visit;
    if (this.greeted === sig) return;
    const fresh = !this.greeted.startsWith(key);
    this.greeted = sig;
    el.replaceChildren(h('button', { class: 'who', type: 'button', 'aria-label': 'Иван', onclick: () => el.classList.toggle('short') }, fresh ? this.speak(icon(this.art, 'ivan_face_smile', 92, 104), s.tut ? 'point' : 'smile', LINES[key] ?? text) : this.speak(icon(this.art, have ? 'ivan_face_happy' : 'ivan_face_smile', 92, 104), have ? 'happy' : 'smile', '')),
      h('div', { class: 'say panel' }, h('p', {}, LINES[key] ?? text), h('div', { class: 'goal' }, h('span', { class: 'dots' }, Array.from({ length: need }, (_, i) => h('i', { class: i < have ? 'on' : '' }))), h('span', {}, 'награда'), this.win.price(gold))));
    el.hidden = false;
    if (fresh) el.animate([{ transform: 'translateX(-24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 360, easing: 'ease-out' });
  }
  /** Свободное место под новую грядку, ближайшее к фермеру из тех, что видны. */
  private lawn<T>(cell: (o: { cx: number; cy: number }) => T | null): T | null {
    const g = this.g, { me } = this.app.sim;
    let best: T | null = null, d = Infinity;
    for (let y = 0; y < g.farm.n; y += 2) for (let x = 0; x < g.farm.n; x += 2) {
      const far = Math.hypot(x + 1 - me.x, y + 1 - me.y);
      if (far >= d || !g.can('dig', undefined, x, y)) continue;
      const c = cell({ cx: x + 1, cy: y + 1 });
      if (c) { best = c; d = far; }
    }
    return best;
  }
  /** Куда показать пальцем: клетка мира или кнопка. */
  private target(): { x: number; y: number } | HTMLElement | null {
    const g = this.g, key = D.TUTORIAL[g.s.tut]?.[1], w = this.app.w, plots = g.farm.objs.filter(o => o.kind === 'plot'), q = this.app.sim;
    if (!key || this.advice || this.win.isOpen || !this.seedBox.hidden || q.jobs.length) return null;
    const over = !this.more.hidden || this.e.box.classList.contains('open') && !!this.e.toolP.offsetWidth;      // грядки сейчас под панелью
    const cell = (o?: { cx: number; cy: number }) => { if (!o || over) return null; const p = w.screenOf(o.cx, o.cy); return p.x > 10 && p.y > 60 && p.x < innerWidth - 10 && p.y < innerHeight - 90 ? { x: p.x, y: p.y - 26 * w.cam.z } : null; };
    if (g.visit) return key === 'help' ? cell(g.farm.objs.find(o => g.visitAct(o))) : this.e.visit.querySelector<HTMLElement>('.btn');      // помог, пора домой
    const menu = (n: string) => this.badges.get(n)!.map(b => b.parentElement!).find(b => b.offsetWidth) ?? (n === 'store' ? this.e.storeP : this.e.moreB);      // на телефоне почти всё лежит в «Меню»
    if (key === 'harvest') return cell(plots.find(o => o.ready));
    const spade = this.toolBtn.get('shovel')!;
    if (key === 'dig') return cell(plots.find(o => g.can('dig', o, o.x, o.y))) ?? (this.app.play.tool === 'shovel' ? this.lawn(cell) : spade.offsetWidth ? spade : over ? null : this.e.toolP);
    if (key === 'sow') return cell(plots.find(o => o.state === 'dug')) ?? cell(plots.find(o => g.can('dig', o, o.x, o.y)));
    if (key === 'water') return cell(plots.find(o => g.can('water', o, o.x, o.y)));
    if (key === 'sold') return menu('store');
    if (key === 'tree') return this.app.play.tool === 'place' ? null : menu('shop');
    if (key === 'help') return menu('people');
    return key === 'orders' ? menu('quests') : null;
  }

  // ------------------------------------------------------------ обновление
  look() { face(this.art.closet, this.art, this.e.face as HTMLCanvasElement, this.g.s.look).catch(() => {}); }
  private put(el: HTMLElement, v: string | number) { const t = String(v); if (el.textContent !== t) el.textContent = t; }
  refresh() {
    const { g, sim, keeper, guests } = this.app, s = g.s, e = this.e, need = xpNeed(s.level), v = g.visit;
    this.put(e.lvl, s.level); this.put(e.xpT, `Опыт ${num(s.xp)} / ${num(need)}`); e.xp.style.width = `${Math.min(100, s.xp / need * 100)}%`;
    this.put(e.gems, dia(s.gems)); this.put(e.fuelT, `${s.fuel} / ${D.FUEL_MAX}`); e.fuel.style.width = `${s.fuel / D.FUEL_MAX * 100}%`;
    const ready = s.orders.filter(o => (s.items[o.item] || 0) >= o.n).length, set = (key: string, n: number | '!') => { for (const b of this.badges.get(key) ?? []) { b.hidden = !n; this.put(b, n !== '!' && n > 9 ? '9+' : n); } };
    const bonus = s.bonus_day !== this.app.today() ? 1 : 0;
    set('gift', s.inbox.length); set('quests', ready); set('bank', bonus); set('people', v ? 0 : guests.home); set('all', s.inbox.length + ready + bonus);
    e.plant.hidden = !g.canWork || !!v; const hungry = starved(g), ripe = g.works ? g.works.p.deals.filter(d => !g.works!.wait(d) && g.works!.stock(d.item) >= d.n).length : 0; set('plant', g.works ? ripe || (hungry ? '!' : 0) : g.canWork ? '!' : 0); const tip = hungry ? `Завод. Нужен урожай: ${itemName(hungry).toLowerCase()}` : 'Завод'; if (e.plant.dataset.tip !== tip) e.plant.dataset.tip = tip;
    set('chat', this.chat.unread); set('store', s.gold < 30 && Object.entries(s.items).some(([k, q]) => q > 0 && (k[0] !== '%' || g.works)) ? '!' : 0);
    e.fuelBox.classList.toggle('idle', !s.tractors.length);
    // Иван
    const woe = sim.resting > 0 ? this.ivanWoe : '';
    for (const el of [e.ivan, e.face2]) { el.style.setProperty('--love', s.helper.love.toFixed(2)); el.classList.toggle('on', s.helper.on); el.classList.toggle('work', s.helper.on && !!sim.chore); }
    e.ivan.setAttribute('aria-pressed', String(s.helper.on)); set('ivan', woe ? '!' : 0); this.app.w.woe = !!woe;
    // сколько грядок ждёт инструмента. Весь вид срезан, и серп больше не нужен. Кончился сезон, и семена тоже
    const { play } = this.app, q = play.todo, left = [q.list.length, q.all, q.cost, play.crop].join();
    if (this.season !== g.season) { this.season = g.season; if (!this.seedBox.hidden && this.seedBox.dataset.of === 'seeds') this.sowing(this.spot); }
    if (play.tool === 'cut' && !play.grown(play.only).length || play.tool === 'sow' && !play.crop) play.cancel(); else if (left !== this.left) { this.left = left; this.toolChanged(); }
    e.play.hidden = !this.app.games.table || this.win.isOpen; e.play.classList.toggle('turn', this.app.games.waits);      // игра идёт, а окно закрыто: сюда можно вернуться. Восклицательный знак - там ждут твоего хода или ответа
    // очередь
    const n = sim.jobs.length, rig = sim.rigLeft;
    e.queue.hidden = n < 2 && !rig;
    this.put(e.queueT, [n > 0 && `В очереди: ${n}`, rig > 0 && `трактор: ${rig}`].filter(Boolean).join(' · '));
    // гости
    e.dock.hidden = !!v; e.visit.hidden = e.guest.hidden = !v; document.body.classList.toggle('visiting', !!v);
    if (v) {
      const host = guests.host, todo = g.todo(), sig = JSON.stringify([v.name, todo, v.level, host?.state]);
      if (e.visit.dataset.sig !== sig) {
        e.visit.dataset.sig = sig;
        const rows: [string, string, keyof typeof todo][] = [['crow_sit_f1', 'Прогнать', 'shoo'], ['ui_water', 'Полить', 'water'], ['ui_fert', 'Удобрить', 'fert'], ['pet_sit_f1', 'Покормить', 'pet']];
        e.visit.replaceChildren(this.tucks.get('visit')!.b, ...rows.map(([pic, name, act]) => h('button', { class: 'deed' + (todo[act] ? '' : ' done'), type: 'button', disabled: !todo[act], onclick: () => this.app.play.deed(act) }, icon(this.art, pic, 34), h('span', {}, name, h('b', {}, todo[act] || '✓')))), h('button', { class: 'btn', type: 'button', onclick: () => this.app.goHome() }, icon(this.art, 'ui_home', 24), 'Домой'));
        e.guest.replaceChildren(this.tucks.get('guest')!.b, h('div', { class: 'heart' }, icon(this.art, 'ui_heart', 40), h('b', {}, v.level)), h('div', {}, h('small', {}, 'Ты в гостях:'), h('b', {}, v.name), host && h('small', { class: 'state ' + host.state }, { here: 'сейчас на ферме', away: 'ненадолго отходит', off: 'сейчас не в игре', out: 'сейчас в гостях' }[host.state])));
      }
    }
    const st = keeper.status;
    e.net.hidden = st !== 'offline'; if (st === 'offline') this.put(e.net, 'Нет связи с сервером. Играть можно, сохраню, как появится.');
    if (!(this.greeted === 'конец')) this.tutorial();
    // Иван стоит без дела
    if (woe && this.t - this.stuckAt > 75) { this.stuckAt = this.t; this.moan(woe); }
  }
  /** Иван говорит, почему остановился: облачком над собой, а если игрок в гостях, то сообщением. */
  private moan(text: string) {
    if (this.g.visit) this.toast('Иван остановился. ' + text, false, 'ivan_face_think');
    else this.chat.say(IVAN, text, () => this.g.visit ? undefined : this.app.sim.ivan, 104);
  }
  /** Нажали на здание завода. */
  plant() { this.app.factory.enter(); }
  /** Ивана погладили. Если он стоит без дела, заодно напомнит почему. */
  petted() { const woe = this.ivanWoe; if (woe) this.moan(woe); }
  tick(dt: number) {
    this.t += dt; this.mimic(); this.chat.tick();
    const s = this.g.s, d = s.gold - this.gold;
    if (d) { this.gold = Math.abs(d) < 1 ? s.gold : this.gold + d * Math.min(1, dt * 9); this.put(this.e.gold, num(Math.round(this.gold))); } else if (!this.e.gold.textContent) this.put(this.e.gold, num(this.gold));
    if ((this.slow -= dt) < 0) {
      this.slow = .15; this.refresh(); this.win.tick();
      const { needed, done } = this.art, left = needed - done, el = this.e.sprout;
      el.hidden = left <= 0; el.style.setProperty('--p', String(needed ? done / needed : 1));
    }
    // десятый уровень: обучение позади, время становится настоящим. Пока игрок не закрыл это окно, оно вернётся и после перезагрузки
    if (s.level >= REAL_LEVEL && !s.seen.includes('real') && this.t > this.calm && !this.win.isOpen && !this.app.play.held) this.open('real');
    // новый сезон: Иван рассказывает о новых семенах, когда на экране ничего другого нет
    if (this.t > Math.max(4, this.calm) && !this.advice && this.e.tut.hidden && !this.win.isOpen && this.seedBox.hidden && !this.app.play.held && !this.app.factory.on) { this.g.plantNews(); if (!this.advice) this.g.seasonNews(); }
    // стрелка обучения появляется, если игрок задумался
    this.idle = this.app.sim.jobs.length || this.win.isOpen ? 0 : this.idle + dt;
    const to = this.idle > 1.6 && s.tut < D.TUTORIAL.length ? this.target() : null, shy = to instanceof HTMLElement && to.closest('.away');
    if (shy) for (const [k, q] of this.tucks) if (q.el === shy) this.stow(k, false);                                                    // кнопка нужна для обучения, а её панель спрятана
    this.finger.hidden = !to;
    if (to) { const r = to instanceof HTMLElement ? to.getBoundingClientRect() : null, x = r ? r.x + r.width / 2 : (to as { x: number }).x, up = !!r && r.y < innerHeight / 2, y = r ? up ? r.bottom + 6 : r.y - 4 : (to as { y: number }).y; this.finger.style.transform = `translate(${x}px,${y}px)`; this.finger.classList.toggle('up', up); }
  }
  /** Ферму открыли на другом устройстве. */
  taken(back: () => void) {
    if (document.querySelector('.taken')) return;
    const el = h('div', { class: 'taken' }, h('div', { class: 'panel' }, icon(this.art, 'ivan_face_wow', 110, 124), h('h2', {}, 'Ферма открыта на другом устройстве'), h('p', {}, 'Там всё сохранено. Можно продолжить здесь, тогда другое устройство остановится.'),
      h('button', { class: 'btn', type: 'button', onclick: () => { el.remove(); back(); } }, 'Играть здесь')));
    document.body.append(el);
  }
  static list(...k: Kid[]) { return k; }
  static name(kind: string, id: string) { return info(kind, id).name; }
}
