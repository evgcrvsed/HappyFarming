// Окна: магазин, склад, банк, гардероб, заказы, подарки, награды, соседи, здания, Иван, настройки.
import { BIRDS, FLOCKS, RARE, whenSeen } from '../shared/birds.ts';
import { coins, D, dia, info, itemName, itemPrice, neighbourCount, num, plural, realTime, table, type Crop, type Thing } from '../shared/data.ts';
import { neighbourLevel, type Obj } from '../shared/farm.ts';
import { fodder, PEST_LEVEL, PLANT_LEVEL, REAL_LEVEL, prizeOf, type Look } from '../shared/game.ts';
import { IDS } from '../shared/works.ts';
import { SAY, SEASONS, type Season } from '../shared/season.ts';
import { LEVEL } from '../shared/wear.ts';
import { cleanNick, NICK } from '../shared/nick.ts';
import type { App } from './app.ts';
import { icon, portrait, setIcon } from './assets.ts';
import { face } from './doll.ts';
import { css, h, nickField, type Kid } from './dom.ts';
import { get, post, type ApiError } from './net.ts';
import { thingPic } from './views.ts';
import { Wardrobe } from './wardrobe.ts';
import type { Quality } from './world.ts';

const TITLES: Record<string, string> = { shop: 'Магазин', store: 'Склад', bank: 'Банк', stylist: 'Гардероб', quests: 'Заказы соседей', gift: 'Подарки', awards: 'Награды', birds: 'Альбом птиц', games: 'Мини-игры', people: 'Соседи и друзья', settings: 'Настройки', account: 'Имя и пароль', help: 'Как играть', level: 'Новый уровень!', real: 'Обучение закончено!', helper: 'Иван помогает' };
const PALETTE: Record<'hair' | 'shirt' | 'pants', [string, number[][]]> = {
  hair: ['Волосы', [[240, 200, 80], [120, 70, 36], [44, 36, 40], [206, 90, 40], [220, 220, 226]]],
  shirt: ['Рубашка', [[60, 150, 160], [206, 60, 60], [240, 190, 60], [130, 90, 190], [90, 170, 60], [240, 240, 240]]],
  pants: ['Комбинезон', [[50, 80, 150], [90, 62, 40], [70, 74, 84], [190, 70, 110], [60, 120, 70]]],
};
const EXCHANGE = [[1, 500], [5, 2800], [20, 12000]];
/** Группы семян: их выбирают и в магазине, и в «Что посадим?». */
const SORTS = [['', 'Все'], ['bed', 'Огород'], ['flower', 'Цветы'], ['herb', 'Травы']], sortOf = (c: Crop) => c.kind === 'flower' || c.kind === 'sun' ? 'flower' : c.kind === 'herb' ? 'herb' : 'bed';
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
/** Игровые часы, округлённые до целых минут ожидания. Если ждать недолго, важны и секунды. */
const minutes = (hours: number, speed: number) => { const m = hours * 60 / speed; return m < 5 ? hours : Math.round(m) * speed / 60; };

export class Windows {
  el = h('div', { class: 'modal', hidden: true });
  tab: Record<string, string> = { shop: 'crop', store: 'goods', people: '', games: 'mines' };
  private app: App;
  private name = ''; private arg: unknown = null;
  private sig = '';
  /** Палец или кнопка мыши сейчас на окне: под рукой ничего не меняем. */
  held = false;
  private timers: (() => void)[] = [];
  private robe: Wardrobe;

  constructor(app: App) {
    this.app = app; this.robe = new Wardrobe(app, this);
    // После нажатия окно открылось или в нём всё сдвинулось, и второе касание подряд в ту же точку попадёт уже в другое. Мимо окна оно закрыло бы его, а в гардеробе перекрасило бы вещь или сняло её.
    let t = -1e3, x = 0, y = 0, shut = [-1e3, 0, 0];          // shut: окно закрыли касанием мимо него. Само нажатие придёт чуть позже и попало бы в то, что под окном
    const twice = (e: MouseEvent) => e.timeStamp - t < 400 && Math.hypot(e.clientX - x, e.clientY - y) < 24;
    this.el.addEventListener('pointerdown', e => { this.held = true; if (e.target === this.el && this.name !== 'real' && !this.app.games.alive && !twice(e)) { this.close(); shut = [e.timeStamp, e.clientX, e.clientY]; } });
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => setTimeout(() => { this.held = false; }, 30));
    addEventListener('keydown', e => { if (e.code === 'Escape' && this.isOpen) { e.stopPropagation(); if (!this.app.games.back()) this.close(); } else if (e.repeat && e.key === 'Enter' && this.robe.alive) e.preventDefault(); }, true);
    addEventListener('click', e => {
      if (!e.detail) return;                                                 // нажали с клавиатуры
      const q = e.target as Element;
      if (e.timeStamp - shut[0] < 700 && Math.hypot(e.clientX - shut[1], e.clientY - shut[2]) < 30) { shut[0] = -1e3; e.stopPropagation(); e.preventDefault(); return; }
      if (twice(e) && this.name === 'stylist' && this.el.contains(q) && !q.closest('.knob')) { e.stopPropagation(); e.preventDefault(); return; }
      t = e.timeStamp; x = e.clientX; y = e.clientY;
    }, true);
  }
  get isOpen() { return !this.el.hidden; }
  /** Окно закрывает весь экран: так на телефоне, кроме двух окон поменьше. */
  get full() { return this.isOpen && this.name !== 'real' && this.name !== 'bird' && document.body.classList.contains('phone'); }
  private get g() { return this.app.g; }
  private get art() { return this.app.art; }
  open(name: string, arg: unknown = null) { const was = this.isOpen ? this.name : ''; this.app.snd.play(was ? 'tab' : 'open'); if (name === 'people') this.look(); this.name = name; this.arg = arg; this.kept.clear(); this.robe.close(); if (was === 'games' && name !== was) this.app.games.shut(); this.el.hidden = false; this.draw(true); this.el.querySelector<HTMLElement>('.win')?.focus({ preventScroll: true }); }
  /** Открыть окно сразу на нужной вкладке. */
  show(name: string, tab: string) { this.tab[name] = tab; this.open(name); }
  close() { if (!this.isOpen) return; if (this.name === 'real') this.g.graduate(); this.el.hidden = true; if (this.name === 'games') this.app.games.shut(); this.robe.close(); this.el.replaceChildren(); this.timers = []; this.app.snd.play('close'); this.app.ui.refresh(); }

  /** Рисует открытое окно заново. */
  redraw() { if (this.isOpen) this.draw(); }
  private get plant() { return this.name.startsWith('works'); }
  /** В окне name что-то изменилось: рисуем его заново, если оно открыто. */
  again(name: string) { if (this.isOpen && this.name === name) this.draw(); }
  /** Ферму подменили свежей (вкладка проснулась): открытое окно работает уже с ней, здание ищем на том же месте. */
  renew() {
    if (!this.isOpen) return;
    if (this.plant) { this.close(); return; }          // станки в свежем сохранении уже другие
    if (this.name === 'build') { const old = this.arg as Obj, o = this.g.home.at(old.x, old.y); if (!o || o.kind !== 'build' || o.id !== old.id) { this.close(); return; } this.arg = o; }
    this.draw();
  }
  /** Что изменилось в игре с прошлой отрисовки. Монеты сюда не входят: из-за них меняется только цвет цен. Магазину склад не нужен: иначе он перерисовывался бы под пальцем, пока Иван носит урожай. */
  private state() { if (this.plant) return this.app.factory.sig(this.name, this.arg); if (this.name === 'account') return this.name; if (this.name === 'games') return JSON.stringify([this.name, this.app.games.sig]); const s = this.g.s, o = this.arg as Obj | null; return JSON.stringify([this.name, this.tab[this.name], this.g.season, this.name === 'helper' ? this.app.ui.ivanWoe : 0, s.level, s.gems, this.name === 'helper' || this.name === 'shop' ? 0 : s.items, s.things, s.recipes, s.tractors, s.orders, s.inbox, s.wish, s.awards, s.birds, s.bonus_day, s.fuel >= D.FUEL_MAX, { ...s.helper, love: 0 }, s.opts, s.look, s.wardrobe, s.outfits.length, this.g.home.size, this.name === 'build' && o ? [o.state, o.ready] : 0, this.name === 'people' ? [D.NEIGHBOURS.map(n => this.g.nbDone(n) > 0), this.players, this.app.guests.home] : 0]); }
  tick() {
    if (!this.isOpen) return;
    for (const f of this.timers) f();
    if (this.robe.alive) this.robe.offer();
    if (this.name === 'games') this.app.games.tick(); if (this.plant) this.app.factory.beatAll();
    if (this.name === 'people' && performance.now() - this.asked > 8000) this.look();
    this.afford();
    const a = document.activeElement;                                        // пока игрок печатает или выбирает из списка, окно под рукой не перерисовываем
    if (!this.held && (this.robe.alive || !(a instanceof HTMLInputElement || a instanceof HTMLSelectElement)) && this.state() !== this.sig) this.draw();
  }
  private afford() { const { gold, gems } = this.g.s; for (const p of this.el.querySelectorAll<HTMLElement>('.price.buy')) p.classList.toggle('poor', +p.dataset.cost! > (p.dataset.gem ? gems + 1e-9 : gold)); }
  private draw(fresh = false) {
    if (!fresh && this.name === 'games' && this.app.games.alive) { this.sig = this.state(); return; }                            // и стол мини-игры тоже
    if (!fresh && this.robe.alive) { this.sig = this.state(); this.robe.sync(); this.afford(); return; }      // гардероб меняет себя сам, по частям
    const body = this.el.querySelector('.body'), top = fresh ? 0 : body?.scrollTop ?? 0, side = this.el.querySelector('.tabs')?.scrollLeft ?? 0;
    this.timers = []; this.sig = this.state();
    const [kids, head, foot, cls] = this.content();
    const title = this.plant ? this.app.factory.title(this.name, this.arg) : this.name === 'build' ? info('build', (this.arg as Obj).id).name : this.name === 'bird' ? BIRDS[this.arg as string].name : this.name === 'games' ? this.app.games.title : TITLES[this.name];
    const win = h('section', { class: `win ${this.name} ${cls ?? ''}`, tabindex: -1, role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('header', {}, h('h2', {}, title), h('button', { class: 'x', type: 'button', 'aria-label': 'Закрыть', onclick: () => this.close() })), head, h('div', { class: 'body' }, kids), foot && h('footer', {}, foot));
    this.el.replaceChildren(win);
    win.querySelector('.body')!.scrollTop = top;
    const tabs = win.querySelector<HTMLElement>('.tabs');
    if (tabs) { tabs.scrollLeft = side; const on = tabs.querySelector<HTMLElement>('[aria-selected=true]'); if (on && fresh) tabs.scrollLeft = on.offsetLeft - tabs.clientWidth / 2 + on.clientWidth / 2; }
    if (fresh) win.animate([{ transform: 'translateY(14px) scale(.97)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 190, easing: 'ease-out' });
    this.afford();
  }
  private content(): [Kid, Kid?, Kid?, string?] {
    switch (this.name) {
      case 'shop': return this.shop();
      case 'store': return this.store();
      case 'bank': return this.bank();
      case 'stylist': return this.stylist();
      case 'quests': return [this.g.s.orders.map((_, n) => this.order(n))];
      case 'gift': return this.gift();
      case 'awards': return [h('div', { class: 'grid wide' }, Object.keys(D.AWARDS).map(id => this.award(id)))];
      case 'birds': return this.birds();
      case 'bird': return this.bird(this.arg as string);
      case 'people': return this.people();
      case 'games': return this.app.games.content();
      case 'build': return this.build(this.arg as Obj);
      case 'settings': return this.settings();
      case 'account': return this.account();
      case 'help': return this.help();
      case 'level': return this.level(this.arg as number);
      case 'real': return this.real();
      default: return this.plant ? this.app.factory.page(this.name, this.arg) : this.helper();
    }
  }

  // ------------------------------------------------------------ детали
  price(n: number, gem = false, buy = false): HTMLElement { return h('span', { class: 'price' + (buy ? ' buy' : ''), 'data-cost': n, 'data-gem': gem || undefined }, icon(this.art, gem ? 'ui_gem' : 'ui_coin', 20), h('b', {}, gem ? dia(n) : num(n))); }
  private btn(text: Kid, fn: () => void, cls = '', off = false) { return h('button', { class: 'btn ' + cls, type: 'button', disabled: off, onclick: () => { fn(); if (this.isOpen) this.draw(); } }, text); }
  /** Окна открываются и в гостях. Домой идём, только если дело нужно сделать руками на своей ферме. */
  private athome(fn: () => void) { this.close(); this.app.goHome(); fn(); }
  /** Важное действие срабатывает со второго нажатия. */
  private sure(text: string, again: string, fn: () => void, cls = '') {
    let armed = 0;
    const b = h('button', { class: 'btn ' + cls, type: 'button', onclick: () => { if (Date.now() - armed < 3500) { fn(); if (this.isOpen) this.draw(); } else { armed = Date.now(); b.textContent = again; this.app.snd.play('click'); setTimeout(() => { if (b.isConnected && Date.now() - armed > 3400) b.textContent = text; }, 3500); } } }, text);
    return b;
  }
  private timer(f: () => string) { const el = h('span', {}, f()); this.timers.push(() => { const t = f(); if (el.textContent !== t) el.textContent = t; }); return el; }
  private bar(k: number, text: Kid, cls = '') { return h('div', { class: 'bar ' + cls }, h('i', { style: `width:${Math.min(100, Math.max(0, k * 100))}%` }), h('span', {}, text)); }
  tabs(list: [string, Kid, string | HTMLElement][]) {
    const now = this.tab[this.name];
    return h('div', { class: 'tabs', role: 'tablist' }, list.map(([k, label, pic]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === now), onclick: () => { this.tab[this.name] = k; this.kept.clear(); this.app.snd.play('tab'); this.draw(true); } }, typeof pic === 'string' ? icon(this.art, pic, 26) : pic, h('span', {}, label))));
  }
  /** lock - с какого уровня или с какого дня это можно купить. */
  private card(pic: string, name: string, lines: Kid[], foot: Kid, lock: number | string = 0, size = 72) {
    return h('article', { class: 'item' + (lock ? ' locked' : '') }, h('h3', {}, name), icon(this.art, pic, size, size), h('div', { class: 'lines' }, lines.map(l => l && h('div', {}, l))), h('div', { class: 'foot' }, lock ? h('div', { class: 'lockline' }, icon(this.art, 'ui_lock', 20), typeof lock === 'number' ? `с ${lock} уровня` : lock) : foot));
  }
  /** Сначала доступное, новое сверху; потом то, что откроется следующим. */
  byLevel<T extends { lvl: number }>(o: Record<string, T>): [string, T][] {
    const all = Object.entries(o).sort((a, b) => a[1].lvl - b[1].lvl), lvl = this.g.s.level;
    return [...all.filter(x => x[1].lvl <= lvl).reverse(), ...all.filter(x => x[1].lvl > lvl)];
  }
  /** Растения по полкам магазина: сначала те, что сажают сейчас, потом обычные, потом то, что будет в следующие сезоны. */
  private shelves(): [Season | undefined, [string, Crop][]][] {
    const all = this.byLevel(D.CROPS), i = SEASONS.indexOf(this.g.season), now = SEASONS[i], open = all.some(([, c]) => c.season === now && c.lvl <= this.g.s.level);      // новичку сезонное ещё закрыто: сначала то, что ему уже можно
    return [...open ? [now, undefined] : [undefined, now], ...[1, 2, 3].map(n => SEASONS[(i + n) % 4])].map(s => [s, all.filter(([, c]) => c.season === s)]);
  }
  crops() { return this.shelves().flatMap(([, list]) => list); }
  private sort = '';
  /** Растения выбранной группы. */
  sorted(list: [string, Crop][]) { return this.sort ? list.filter(([, c]) => sortOf(c) === this.sort) : list; }
  sorts(draw: () => void) {
    return h('div', { class: 'pick sorts', role: 'group', 'aria-label': 'Какие семена показать' }, SORTS.map(([v, t]) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(v === this.sort), onclick: () => { this.sort = v; this.app.snd.play('click'); draw(); } }, t)));
  }
  private time(hours: number) { return realTime(hours, this.g.s.opts.speed); }

  // ------------------------------------------------------------ магазин
  private shop(): [Kid, Kid?, Kid?, string?] {
    const { g, art } = this.app, s = g.s, tabs = this.tabs([['crop', 'Семена', 'item_carrot'], ['tree', 'Деревья', 'item_#apple'], ['animal', 'Животные', 'item_@hen'], ['decor', 'Украшения', 'decor_flowers'], ['build', 'Здания', 'mill_f'], ['tech', 'Техника', 'pic_tractor_dig'], ['land', 'Участок', 'ui_frame']]), tab = this.tab.shop;
    if (tab === 'land') return [this.land(), tabs];
    if (tab === 'crop') return [[this.sorts(() => this.draw()), this.shelves().map(([when, all]) => {
      const list = this.sorted(all);
      if (!list.length) return null;
      const now = when === g.season, say = when && SAY[when];
      return [say ? h('h3', { class: 'rack' }, icon(art, 'ui_' + when, 30), `${say.name} растения`, h('small', {}, now ? `сажают ${say.till}, дозреют и потом` : `сажают ${say.from}`)) : h('h3', { class: 'rack' }, 'Растут круглый год'),
        h('div', { class: 'grid' }, list.map(([k, c]) => this.card('item_' + k, c.name, [['Растёт ', this.time(c.hours)], ['Доход ', num(c.income), ', опыт ', c.xp], c.about && h('small', {}, c.about)],
          [this.price(c.cost, false, true), this.btn('Посадить', () => this.athome(() => { this.app.play.set('sow', { crop: k }); this.app.snd.play('buy'); }))], s.level < c.lvl ? c.lvl : g.timely(k) ? 0 : say!.from)))];
    })], tabs];
    if (tab === 'tech') return [h('div', { class: 'grid' }, Object.entries(D.TRACTORS).map(([k, t]) => this.card(`pic_tractor_${k}`, t.name, [t.hint, '1 топливо за грядку'], s.tractors.includes(k) ? h('span', { class: 'own' }, 'Куплено') : [this.price(t.cost, false, true), this.btn('Купить', () => g.buyTractor(k) && this.app.ui.toolChanged())], s.level < t.lvl ? t.lvl : 0, 96)),
      this.card('ui_fuel', D.FUEL_CAN.name, [`+${D.FUEL_CAN.amount} топлива`, `Сейчас ${s.fuel} из ${D.FUEL_MAX}`], [this.price(D.FUEL_CAN.cost, false, true), this.btn('Купить', () => g.buyFuel(), '', s.fuel >= D.FUEL_MAX)])), tabs];
    const kind = tab as Thing;
    return [h('div', { class: 'grid' }, this.byLevel(table(kind)).filter(([, i]) => i.cost).map(([k, i]) => this.card(thingPic(art, kind, k), i.name,
      k === 'bee' ? [['Мёд: ', num(i.income!), ' монет'], ['раз в ', this.time(minutes(i.hours! / g.home.honey, s.opts.speed))], 'Пчёлы удобряют грядки'] : i.product ? [[i.product, ': ', num(i.income!), ' ', plural(i.income!, 'монета', 'монеты', 'монет')], ['раз в ', this.time(i.hours!)]] : kind === 'build' ? ['Готовит дорогие продукты', `опыт +${i.xp}`] : k === 'scarecrow' ? ['Прогоняет ворон и жаб', s.level < PEST_LEVEL ? `они прилетят с ${PEST_LEVEL} уровня` : `опыт +${i.xp}`] : [`опыт +${i.xp}`],
      [this.price(i.cost, !!i.dia, true), this.btn('Купить', () => {
        if ((i.dia ? s.gems + 1e-9 : s.gold) < i.cost) { g.short(!!i.dia); return; }
        this.athome(() => this.app.play.set('place', { thing: { kind, id: k, from: 'shop' } }));
      })], s.level < i.lvl ? i.lvl : 0, 92))), tabs];
  }
  private land() {
    const g = this.g, size = g.home.size, nb = neighbourCount(g.s.level);
    return [h('p', { class: 'note' }, `Сейчас участок ${size}×${size}. Соседей: ${nb}, с уровнем их становится больше.`), h('div', { class: 'rows' }, Object.entries(D.EXPAND).map(([k, [gold, gems, need]]) => {
      const n = +k, go = (how: 'gold' | 'gems' | 'neighbours') => { if (g.expand(n, how)) this.close(); };
      return h('div', { class: 'row' }, icon(this.art, 'ui_frame', 34), h('b', { class: 'grow' }, `Участок ${n}×${n}`), n <= size ? h('span', { class: 'own' }, 'Уже твой') : n > size + 2 ? icon(this.art, 'ui_lock', 26) : gold ? [this.price(gold, false, true), this.btn('Расширить', () => go('gold'))]
        : [this.btn(`За ${need} ${plural(need!, 'соседа', 'соседей', 'соседей')}`, () => go('neighbours'), '', nb < need!), this.btn([icon(this.art, 'ui_gem', 20), `За ${gems}`], () => go('gems'), 'blue')]);
    }))];
  }

  // ------------------------------------------------------------ склад
  private kept = new Set<string>();
  /** Что лежит на складе, по названию. Распроданное остаётся на своём месте, пока окно открыто: кнопки не прыгают под пальцем. */
  private shelf(kind: 'items' | 'things', name: (k: string) => string): string[] {
    const box = this.g.s[kind];
    for (const k of Object.keys(box)) if (box[k] > 0) this.kept.add(k);
    return [...this.kept].sort((a, b) => name(a).localeCompare(name(b), 'ru'));
  }
  private store(): [Kid, Kid?, Kid?] {
    const { g, art } = this.app, s = g.s, tabs = this.tabs([['goods', 'Урожай и продукты', 'item_basket'], ['things', 'Вещи и подарки', 'ui_gift']]);
    if (this.tab.store === 'things') {
      const keys = this.shelf('things', k => info(...k.split('/') as [Thing, string]).name);
      return [keys.length ? h('div', { class: 'grid' }, keys.map(key => {
        const [kind, id] = key.split('/') as [Thing, string], p = g.thingPrice(key);
        return this.card(thingPic(art, kind, id), info(kind, id).name, [`${s.things[key] || 0} шт`], [this.btn('Поставить', () => this.athome(() => this.app.play.set('place', { thing: { kind, id, from: 'store' } })), '', !(s.things[key] > 0)), p ? this.btn(`Продать +${num(p)}`, () => { g.sellThing(key); this.app.snd.play('sell'); }, 'orange', !(s.things[key] > 0)) : null], 0, 84);
      })) : this.empty('Сюда попадают подарки и всё, что ты убрал с фермы'), tabs];
    }
    const items = this.shelf('items', itemName).filter(k => k[0] !== '%' || g.works), crops = items.filter(k => k[0] !== '%'), total = crops.reduce((n, k) => n + g.worth(k, s.items[k] || 0), 0);
    const want = (k: string) => s.orders.filter(o => o.item === k).reduce((n, o) => n + o.n, 0), sell = (k: string, n: number) => { g.sell(k, n); this.app.snd.play('sell'); };
    return [items.length ? h('div', { class: 'grid goods' }, items.map(k => {
      const n = s.items[k] || 0, made = k[0] === '%', p = made ? g.works?.resale(IDS.get(k)!, 100) ?? 0 : itemPrice(k), w = want(k);
      return h('article', { class: 'item side' + (n ? '' : ' none') }, icon(art, 'item_' + k, 54), h('div', {}, h('h3', {}, itemName(k)), h('div', { class: 'lines' }, h('div', {}, n ? `${n} шт, цена ${coins(made ? p / 100 : p)}` : 'всё продано'), w ? h('div', { class: 'ask' }, `соседи просят ${w}`) : n && made ? h('div', { class: 'ask' }, 'у ворот завода дадут вдвое больше') : null)), h('div', { class: 'foot' }, this.btn('Продать 1', () => sell(k, 1), 'small', !n || !g.worth(k, 1)), n > 1 && g.worth(k, n) > 0 && this.btn(`Все: +${num(g.worth(k, n))}`, () => sell(k, n), 'small orange')));
    })) : this.empty('Пусто. Собери урожай, он появится здесь, и его можно будет продать'), tabs, total ? this.sure(`Продать ${crops.length < items.length ? 'весь урожай' : 'всё'}: +${num(total)}`, 'Точно продать всё?', () => { for (const k of crops) if (s.items[k] > 0) g.sell(k, s.items[k]); this.app.snd.play('sell'); }, 'orange') : null];
  }
  private empty(text: string) { return h('div', { class: 'empty' }, icon(this.art, 'item_basket', 84), h('p', {}, text)); }

  // ------------------------------------------------------------ банк, гардероб
  private bank(): [Kid] {
    const g = this.g, day = this.app.today(), took = g.s.bonus_day === day;
    return [[h('div', { class: 'row' }, icon(this.art, 'ui_gift', 48), h('div', { class: 'grow' }, h('b', {}, 'Ежедневный бонус'), this.price(g.bonusSum())), this.btn(took ? 'Приходи завтра' : 'Забрать', () => g.takeBonus(day), '', took)),
      h('h3', { class: 'mid' }, 'Обменять бриллианты на монеты'), h('div', { class: 'grid three' }, EXCHANGE.map(([a, b]) => h('article', { class: 'item' }, icon(this.art, 'ui_coin', 56), this.price(b), h('div', { class: 'foot' }, this.price(a, true, true), this.btn('Обменять', () => g.exchange(a, b), '', g.s.gems + 1e-9 < a))))),
      h('p', { class: 'note' }, 'Бриллианты дают за уровни, награды и заказы. Никаких SMS!')]];
  }
  /** Облик сменился: показываем его на ферме и в карточке. */
  restyled() { this.app.w.me.look = this.g.s.look; this.app.ui.look(); }
  /** Свой человек живёт в wardrobe.ts, а здесь прежний нарисованный фермер: у него меняются только три цвета. */
  private stylist(): [Kid, Kid?, Kid?, string?] {
    const { g } = this.app, look = g.s.look, c = h('canvas', { width: 300, height: 380, class: 'model' }), change = () => { g.dirty++; this.restyled(); this.app.snd.play('click'); };
    if (g.self) return [this.robe.open(this.arg === 'new'), null, null, 'dressing'];
    this.robe.close();
    portrait(this.art, c, look.girl ? 'girl_stand_f1' : 'farmer_stand_f1', look).catch(() => {});
    return [h('div', { class: 'stylebox' }, h('div', { class: 'stage' }, c), h('div', {}, h('h3', {}, 'Кто ты?'), h('div', { class: 'pick' }, ([[false, 'Фермер'], [true, 'Фермерша']] as const).map(([v, t]) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(look.girl === v), onclick: () => { look.girl = v; change(); this.draw(); } }, t))),
      (Object.keys(PALETTE) as (keyof typeof PALETTE)[]).map(k => [h('h3', {}, PALETTE[k][0]), h('div', { class: 'pick' }, PALETTE[k][1].map(col => h('button', { class: 'dye', type: 'button', style: `--c:${css(col)}`, 'aria-label': PALETTE[k][0], 'aria-pressed': String(look[k].join() === col.join()), onclick: () => { look[k] = col; change(); this.draw(); } })))]))), null,
      [h('p', { class: 'grow' }, look.doll ? 'Твой человек ждёт, каким ты его собрал.' : 'Лицо, причёска, одежда: всё по отдельности и любого цвета.'), h('button', { class: 'btn make', type: 'button', onclick: () => { const first = !look.doll; g.setOwn(true); this.restyled(); this.open('stylist', first ? 'new' : null); } }, look.doll ? 'Вернуть своего человека' : 'Собрать своего человека')]];
  }

  // ------------------------------------------------------------ заказы, подарки, награды, соседи
  private order(n: number) {
    const g = this.g, o = g.s.orders[n], have = g.s.items[o.item] || 0, ok = have >= o.n;
    return h('article', { class: 'order' }, icon(this.art, 'face_' + D.NEIGHBOURS.indexOf(o.who), 60), h('div', { class: 'grow' }, h('b', { class: 'who' }, o.who), h('div', { class: 'askline' }, 'Привези, пожалуйста: ', icon(this.art, 'item_' + o.item, 28), h('b', {}, `${itemName(o.item).toLowerCase()}, ${o.n} шт`)), this.bar(have / o.n, `${Math.min(have, o.n)} / ${o.n}`, 'green'),
      h('div', { class: 'pay' }, this.price(o.gold), h('span', { class: 'xp' }, `+${o.xp} опыта`), o.gems ? this.price(o.gems, true) : null)), h('div', { class: 'acts' }, this.btn('Отдать', () => g.deliver(n), '', !ok), this.btn('Другой заказ', () => { g.reroll(n); this.app.snd.play('tab'); }, 'small orange')));
  }
  private gift(): [Kid] {
    const { g, art } = this.app, s = g.s;
    return [[h('h3', {}, 'Тебе прислали'), s.inbox.length ? h('div', { class: 'grid small' }, s.inbox.map(([key, who], n) => { const [k, i] = key.split('/'); return this.card(thingPic(art, k, i), info(k, i).name, ['от: ' + who], this.btn('Принять', () => g.acceptGift(n), 'small'), 0, 68); })) : h('p', { class: 'note left' }, 'Пока ничего. Следующий подарок через ', this.timer(() => this.time(Math.max(0, s.next_gift - s.hours)))),
      h('h3', {}, 'Я хочу', h('small', {}, ' соседи дарят это чаще')), h('div', { class: 'grid small' }, D.GIFTS.map(([k, i]) => {
        const x = info(k, i), ok = x.lvl <= s.level, on = s.wish === `${k}/${i}`;
        return h('button', { class: 'item wish' + (ok ? '' : ' locked'), type: 'button', disabled: !ok, 'aria-pressed': String(on), onclick: () => { s.wish = `${k}/${i}`; g.dirty++; this.app.snd.play('click'); this.draw(); } }, icon(art, thingPic(art, k, i), 62), h('span', {}, ok ? x.name : `с ${x.lvl} уровня`));
      }))]];
  }
  private award(id: string) {
    const s = this.g.s, [name, text, tiers] = D.AWARDS[id], got = s.awards[id] || 0, goal = tiers[Math.min(got, tiers.length - 1)], have = s.stats[id] || 0, gift = prizeOf(id, got + 1);
    return h('article', { class: 'award' }, h('div', { class: 'cups' }, tiers.map((_, i) => { const c = icon(this.art, 'ui_award', 32); if (i >= got) c.classList.add('dim'); return c; })), h('h3', {}, name), h('p', {}, text), this.bar(have / goal, `${num(have)} / ${num(goal)}`), got < tiers.length ? h('div', { class: 'pay' }, 'награда', this.price(.5 * (got + 1), true), gift && h('span', { class: 'gift' }, `и вещь: ${gift.name}`)) : h('div', { class: 'own' }, 'Получено всё!'));
  }
  /** Настоящие игроки этого сервера: null, пока список не пришёл. */
  private players: { login: string; level: number; look: Look; on: boolean; at: string; ago: number }[] | null = null; private asked = 0;
  private look() { this.asked = performance.now(); get('players').then(p => { this.players = p; }).catch(() => {}); }
  private friends(): Kid {
    const { g, app } = this, list = this.players, { chat } = app.ui;
    if (!list) return h('p', { class: 'note' }, 'Смотрю, кто ещё играет…');
    if (!list.length) return h('p', { class: 'note' }, 'Пока здесь только ты. Позови друзей: пусть откроют этот же адрес и заведут свою ферму, и вы сможете ходить друг к другу в гости.');
    const when = (s: number) => s < 90 ? 'только что' : s < 5400 ? `${Math.round(s / 60)} мин назад` : s < 129600 ? `${Math.round(s / 3600)} ч назад` : `${Math.round(s / 86400)} дн. назад`;
    return h('div', { class: 'grid folk' }, list.map(p => {
      const c = h('canvas', { width: 128, height: 128, class: 'mug' }), here = !!g.visit?.real && g.visit.name === p.login;
      face(this.art.closet, this.art, c, p.look).catch(() => {});
      return h('article', { class: 'item side' }, c, h('div', {}, h('h3', {}, p.login), h('div', { class: 'lines' }, `уровень ${p.level}`, h('div', { class: 'seen' + (p.on ? ' on' : '') }, !p.on ? `в игре ${when(p.ago)}` : p.at === app.login ? 'у тебя в гостях' : p.at ? `в гостях: ${p.at}` : 'сейчас в игре')),
        h('div', { class: 'duet' }, here ? h('div', { class: 'own' }, 'Ты здесь') : this.btn('В гости', () => { this.close(); app.guests.visit(p.login); }, 'small'), this.btn(chat.muted(p.login) ? 'Снова слышать' : 'Заглушить', () => chat.mute(p.login, !chat.muted(p.login)), 'small gray'))));
    }));
  }
  private people(): [Kid, Kid?] {
    const g = this.g;
    if (!this.tab.people) this.tab.people = g.s.tut < D.TUTORIAL.length ? 'near' : 'players';
    const tabs = this.tabs([['players', 'Игроки', 'ui_people'], ['near', 'Соседи', 'face_0']]);
    if (this.tab.people === 'players') return [[h('p', { class: 'note' }, 'Настоящие люди на этом сервере. Приходи в гости, помогай на грядках, пиши им в чат.'), this.friends()], tabs];
    return [[h('p', { class: 'note' }, 'Прогони вредителей, полей и удобри грядки, покорми питомца. За каждое дело дают монеты, опыт и топливо.'), h('div', { class: 'grid folk' }, D.NEIGHBOURS.slice(0, neighbourCount(g.s.level)).map((name, i) => {
      const left = g.nbDone(name), here = !g.visit?.real && g.visit?.name === name;
      return h('article', { class: 'item side' + (left ? ' done' : '') }, icon(this.art, 'face_' + i, 64), h('div', {}, h('h3', {}, name), h('div', { class: 'lines' }, `уровень ${neighbourLevel(name, g.s.level)}`), here ? h('div', { class: 'own' }, 'Ты здесь') : left ? h('div', { class: 'own' }, 'Спасибо! Через ', this.timer(() => this.time(g.nbDone(name)))) : this.btn('В гости', () => { this.close(); this.app.visit(name); }, 'small')));
    }))], tabs];
  }

  // ------------------------------------------------------------ птицы
  /** Каких птиц уже нарисовали: остальные прилетят, когда появятся их картинки. */
  private get flock() { return FLOCKS.filter(k => this.art.has(k + '_sit_f1')); }
  private birds(): [Kid] {
    const { birds } = this.g.s, all = this.flock, got = all.filter(k => birds[k]).length;
    return [[h('p', { class: 'note' }, h('b', {}, `Записано ${got} из ${all.length}. `), got < all.length ? 'Увидишь птицу на ферме или в гостях, нажми на неё. В каждое время года прилетают разные.' : 'Ты знаешь их всех!'),
      RARE.map((name, n) => { const list = all.filter(k => BIRDS[k].rare === n); return list.length ? [h('h3', { class: 'rank r' + n }, cap(['обычные', 'нечастые', 'редкие', 'очень редкие'][n]), h('small', {}, `${list.filter(k => birds[k]).length} из ${list.length}`)), h('div', { class: 'grid small flock' }, list.map(k => this.feathered(k)))] : null; })]];
  }
  private feathered(k: string) {
    const b = BIRDS[k], n = this.g.s.birds[k];
    return h('button', { class: 'item' + (n ? '' : ' shy'), type: 'button', disabled: !n, onclick: () => this.open('bird', k) }, icon(this.art, this.art.has('album_' + k) ? 'album_' + k : k + '_sit_f1', 74, 68), h('b', {}, n ? b.name : 'Кто это?'), h('small', {}, n ? `Встреч: ${n}` : cap(whenSeen(b))));
  }
  private bird(k: string): [Kid, Kid?, Kid?] {
    const b = BIRDS[k], all = this.flock, got = all.filter(q => this.g.s.birds[q]).length, big = this.art.has('album_' + k), pic = big ? icon(this.art, 'album_' + k, 230, 150) : icon(this.art, k + '_sit_f1', 150, 96), t0 = performance.now(), blink = !big && this.art.count(k + '_sit_f') > 3;
    if (blink) this.timers.push(() => { const t = (performance.now() - t0) / 1000 % 4.3; setIcon(this.art, pic, `${k}_sit_f${t > 2 && t < 2.2 ? 2 : 1}`); });
    return [[h('div', { class: 'portrait' }, pic), h('div', { class: 'tags' }, h('span', { class: 'tag r' + b.rare }, cap(RARE[b.rare])), h('span', { class: 'tag' }, cap(whenSeen(b))), h('span', { class: 'tag' }, `Встреч: ${this.g.s.birds[k] || 0}`)), h('ul', { class: 'facts' }, b.facts.map(f => h('li', {}, f)))], null,
      [h('span', { class: 'grow' }, `В альбоме ${got} из ${all.length}`), h('button', { class: 'btn gray', type: 'button', onclick: () => this.open('birds') }, 'Альбом'), h('button', { class: 'btn', type: 'button', onclick: () => this.close() }, 'Хорошо')]];
  }

  // ------------------------------------------------------------ здание
  private build(o: Obj): [Kid] {
    const g = this.g, s = g.s;
    if (o.state) {
      const r = D.RECIPES[o.state];
      const line = h('div', { class: 'bar big' }, h('i'), h('span')), show = () => { (line.firstChild as HTMLElement).style.width = Math.min(100, o.age / o.hours * 100) + '%'; line.lastChild!.textContent = o.ready ? 'Готово!' : `Осталось ${this.time(o.left())}`; };
      show(); this.timers.push(show);
      return [h('div', { class: 'cooking' }, icon(this.art, 'item_$' + o.state, 110), h('h3', {}, r.name), line, o.ready ? this.btn('Забрать', () => { this.close(); this.app.sim.add('collect', o.x, o.y); }) : null)];
    }
    return [h('div', { class: 'rows' }, Object.entries(D.RECIPES).filter(([, r]) => r.build === o.id).map(([k, r]) => {
      const know = s.recipes.includes(k);
      return h('div', { class: 'row recipe' + (s.level < r.lvl ? ' locked' : '') }, icon(this.art, 'item_$' + k, 54), h('div', { class: 'grow' }, h('b', {}, r.name), h('div', { class: 'need' }, Object.entries(r.need).map(([i, n]) => { const have = s.items[i] || 0; return h('span', { class: have >= n ? 'ok' : 'no', title: itemName(i) }, icon(this.art, 'item_' + i, 28), `${have}/${n}`); })), h('small', {}, `${cap(this.time(r.hours))}, опыт ${r.xp}, продаётся за ${num(r.income)}`)),
        s.level < r.lvl ? h('div', { class: 'lockline' }, icon(this.art, 'ui_lock', 20), `с ${r.lvl} уровня`) : know ? this.btn('Готовить', () => { if (g.cook(o, k)) this.close(); }, '', !g.canCook(k)) : this.btn(['Рецепт: ', num(r.cost)], () => g.learn(k), 'orange'));
    }))];
  }

  // ------------------------------------------------------------ Иван
  private helper(): [Kid, Kid?, Kid?] {
    const { g, play } = this.app, a = g.s.helper, set = (fn: () => void) => { fn(); g.dirty++; this.app.snd.play('click'); this.draw(); };
    const check = (k: 'harvest' | 'water' | 'dig' | 'sow' | 'shoo' | 'fert' | 'trees' | 'animals' | 'dishes' | 'care', text: string, hint = '') => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: a[k], onchange: (e: Event) => set(() => { a[k] = (e.target as HTMLInputElement).checked; }) }), h('span', {}, text, hint && h('small', {}, hint)));
    const sel = h('select', { 'aria-label': 'Что сажать', onchange: () => set(() => { a.crop = sel.value; }) }, h('option', { value: 'same', selected: a.crop === 'same' || a.crop === 'plant' && g.shut }, 'То же, что росло'), g.works || a.crop === 'plant' && !g.shut ? h('option', { value: 'plant', selected: a.crop === 'plant' }, 'Что нужно заводу') : null, this.crops().filter(([k, c]) => c.lvl <= g.s.level && (g.timely(k) || k === a.crop)).map(([k, c]) => h('option', { value: k, selected: a.crop === k }, `${c.name}, ${g.timely(k) ? `${c.cost} ${plural(c.cost, 'монета', 'монеты', 'монет')}` : `сажают ${SAY[c.season!].when}`}`)));
    const keep = h('input', { type: 'number', min: 0, max: 9999999, step: 50, value: a.keep, inputmode: 'numeric', 'aria-label': 'Сколько монет оставлять', onchange: () => { set(() => { a.keep = Math.max(0, Math.min(9999999, Math.trunc(+keep.value) || 0)); }); } });
    const heart = h('div', { class: 'love', 'data-tip': 'Нажми на Ивана на ферме, чтобы погладить' }, icon(this.art, 'ui_heart', 30), h('div', { class: 'bar' }, h('i'), h('span'))), note = h('small', {});
    const beat = () => { const p = Math.round(a.love * 100), [i, t] = [heart.querySelector<HTMLElement>('.bar i')!, heart.querySelector('span')!], say = `Любовь ${p}%`; if (t.textContent === say) return; t.textContent = say; i.style.width = `${p}%`; note.textContent = p > 99 ? 'Гладь меня иногда, и я буду работать в полную силу.' : `${a.on ? 'Работаю' : 'Буду работать'} на ${Math.round(g.ivanPace * 100)}% скорости. Нажми на меня на ферме и погладь.`; };
    beat(); this.timers.push(beat);
    const woe = this.app.ui.ivanWoe;
    return [[h('div', { class: 'ivanbox' }, icon(this.art, a.on ? 'ivan_face_happy' : 'ivan_face_smile', 104, 118), h('div', {}, h('p', { class: woe ? 'woe' : '' }, woe ? woe + '.' : a.on ? 'Работаю! Скажи, что делать, а что оставить тебе.' : 'Отдыхаю. Позови, и я возьмусь за грядки, деревья и животных, пока ты занят другим.'), h('button', { class: 'btn ' + (a.on ? 'gray' : ''), type: 'button', onclick: () => { this.app.ui.toggleIvan(); this.draw(); } }, a.on ? 'Пусть отдохнёт' : 'Позвать на помощь'), heart, note)),
      h('div', { class: 'cols' }, h('div', {}, h('h3', {}, 'На грядках'), check('harvest', 'Собирать урожай'), check('water', 'Поливать'), check('shoo', 'Гонять ворон и жаб'), check('dig', 'Вскапывать после урожая'), check('sow', 'Сажать'), check('fert', 'Удобрять', `${D.FERT_COST} ${plural(D.FERT_COST, 'монета', 'монеты', 'монет')} за грядку`),
          h('h3', {}, 'По всей ферме'), check('trees', 'Собирать с деревьев'), check('animals', 'Забирать у животных', 'и мёд из ульев'), check('dishes', 'Забирать блюда с кухни'), check('care', 'Ухаживать, когда свободен', 'поливать деревья, гладить животных')),
        h('div', {}, h('h3', {}, 'Что сажать'), sel, a.crop === 'plant' && !g.shut ? h('p', { class: 'note left' }, fodder(g) ? `Завод ест твой урожай. Сейчас ему нужнее всего ${D.CROPS[fodder(g)].name.toLowerCase()}.` : 'Сейчас завод с грядок ничего не просит, поэтому посажу то же, что росло.') : null, h('h3', {}, 'Какие грядки'), h('div', { class: 'pick' }, h('button', { class: 'chip', type: 'button', 'aria-pressed': String(!a.area), onclick: () => set(() => { a.area = null; }) }, 'Все'), h('button', { class: 'chip', type: 'button', 'aria-pressed': String(!!a.area), onclick: () => this.athome(() => play.set('area')) }, a.area ? `Мои грядки: ${a.area.length}` : 'Обвести грядки')),
          h('h3', {}, 'Оставлять мне не меньше'), h('div', { class: 'keep' }, keep, icon(this.art, 'ui_coin', 24)), h('p', { class: 'note left' }, 'На семена, вскопку и удобрения он тратит твои монеты, но этот запас не тронет.')))]];
  }

  // ------------------------------------------------------------ настройки, помощь, уровень
  private settings(): [Kid, Kid?, Kid?] {
    const { g, app } = this, o = g.s.opts, local = app.local;
    const chips = <T,>(list: [T, string][], now: T, set: (v: T) => void) => h('div', { class: 'pick' }, list.map(([v, t]) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(v === now), onclick: () => { set(v); g.dirty++; app.snd.play('click'); this.draw(); } }, t)));
    // громкость помнит устройство, а включён ли звук, помнит ферма: ползунок в нуле это то же, что выключено
    const volume = (k: 'sound' | 'music' | 'nature', text: string, pic: string) => {
      const chip = h('button', { class: 'chip', type: 'button', onclick: () => { o[k] = !o[k]; if (o[k] && !local.vol[k]) local.vol[k] = .5; done(); } }, icon(this.art, pic, 22), text);
      const bar = h('input', { type: 'range', min: 0, max: 100, step: 5, 'aria-label': `Громкость: ${text.toLowerCase()}`, oninput: () => { local.vol[k] = +bar.value / 100; o[k] = +bar.value > 0; app.snd.opts = o; app.snd.loud(local.vol); show(); }, onchange: () => done() }), pct = h('b');
      const show = () => { const v = o[k] ? Math.round(local.vol[k] * 100) : 0; chip.setAttribute('aria-pressed', String(o[k])); if (+bar.value !== v) bar.value = String(v); bar.style.setProperty('--v', `${v}%`); pct.textContent = v ? `${v}%` : 'выкл'; };
      const done = () => { app.snd.opts = o; app.snd.loud(local.vol); app.store(); g.dirty++; this.sig = this.state(); show(); app.snd.play('click'); };
      show(); return h('div', { class: 'vol' }, chip, bar, pct);
    };
    return [[h('h3', {}, 'Громкость'), h('div', { class: 'vols' }, volume('sound', 'Звуки', 'ui_sound'), volume('music', 'Музыка', 'ui_music'), volume('nature', 'Природа', 'ui_wind')),
      h('h3', {}, 'Время суток'), chips([[true, 'По моим часам'], [false, 'Всегда день']], o.evening, v => { o.evening = v; app.scene(); }),
      h('h3', {}, 'Гости'), chips([[true, 'Пускать'], [false, 'Не пускать']], o.guests, v => { o.guests = v; }), h('p', { class: 'note left' }, 'Другие игроки видят твоё имя и уровень и могут прийти посмотреть ферму, полить грядки и помахать тебе. Взять или сломать ничего не могут.'),
      h('h3', {}, 'Графика на этом устройстве'), chips<Quality>([['auto', 'Сама решит'], ['high', 'Красивее'], ['low', 'Быстрее']], local.quality, v => app.finery(v)),
      h('h3', {}, 'Помощь'), h('div', { class: 'pick' }, h('button', { class: 'chip', type: 'button', onclick: () => app.ui.open('help') }, icon(this.art, 'ui_quest', 22), 'Как играть')),
      h('p', { class: 'links' }, h('a', { href: '/art', target: '_blank' }, 'Какие картинки приняты'), h('a', { href: '/sounds', target: '_blank' }, 'Послушать звуки'))], null,
      [h('span', { class: 'grow' }, 'Ты вошёл как ', h('b', {}, app.login)), this.btn('Имя и пароль', () => app.ui.open('account'), 'small'), this.btn('Выйти', () => { this.leave(); }, 'gray small')]];
  }
  /** С именем входят в игру, оно же табличка над головой и название фермы для гостей. */
  private account(): [Kid, Kid?, Kid?] {
    const { app } = this, field = (type: string, label: string, auto: string, value = '') => h('input', { type, value, 'aria-label': label, placeholder: label, autocomplete: auto, maxlength: 200, autocapitalize: 'none', spellcheck: 'false' });
    const form = (kids: Kid, text: string, send: () => Promise<void>) => {
      const err = h('p', { class: 'err', role: 'alert' }), go = h('button', { class: 'btn', type: 'submit' }, text);
      return h('form', { class: 'change', onsubmit: (e: Event) => { e.preventDefault(); err.textContent = ''; go.disabled = true; send().catch(x => { err.textContent = (x as Error).message; app.snd.play('error'); }).finally(() => { go.disabled = false; }); } }, kids, err, go);
    };
    const name = nickField(field('text', 'Новое имя', 'username', app.login)), old = field('password', 'Нынешний пароль', 'current-password'), next = field('password', 'Новый пароль', 'new-password'), both = [old, next];
    const show = h('button', { class: 'chip', type: 'button', 'aria-pressed': 'false', onclick: () => { const on = old.type === 'password'; for (const f of both) f.type = on ? 'text' : 'password'; show.setAttribute('aria-pressed', String(on)); } }, 'Показать пароли');
    return [[h('h3', {}, 'Имя'), h('p', { class: 'note left' }, `До ${NICK} любых символов. Имя видят другие игроки, и с ним ты входишь в игру. Ферма, монеты и друзья останутся.`),
      form(name, 'Сменить имя', async () => { const to = cleanNick(name.value); if (to === app.login) throw new Error('Это имя у тебя уже есть'); const r = await post('rename', { login: to }); await app.rename(r.login); }),
      h('h3', {}, 'Пароль'), h('p', { class: 'note left' }, 'На других устройствах после этого нужно будет войти заново.'),
      form([...both, show], 'Сменить пароль', async () => { await post('password', { old: old.value, password: next.value }); this.close(); app.ui.toast('Пароль изменён'); })], null, null];
  }
  /** Выходим, только когда сервер принял последнее сохранение и закрыл вход: иначе несохранённое пропало бы молча. */
  private async leave() {
    const { keeper, ui } = this.app;
    try { await keeper.save(true); await post('logout'); } catch (e) {
      const code = (e as ApiError).code;
      if (!code || code >= 500) { ui.toast('Нет связи с сервером, последние дела ещё не сохранены. Выйти можно, когда она появится.', true); return; }
    }
    keeper.stop(); try { localStorage.removeItem('login'); } catch { /* приватный режим */ } location.reload();
  }
  private help(): [Kid, Kid?, Kid?] {
    const touch = matchMedia('(pointer: coarse)').matches, tips: [string, string][] = [
      ['ui_hand', 'Нажми на грядку, дерево или зверя: фермер подойдёт и сделает, что нужно. Нажимай подряд, дела встанут в очередь.'], ['ui_cancel', 'Нажми на дело с номером ещё раз, и фермер его пропустит.'], ['ui_frame', 'Рамкой можно обвести сразу много грядок. Лопатой, лейкой и семенами можно просто провести по ним.'],
      ['ui_calendar', (this.g.s.level < REAL_LEVEL ? `До ${REAL_LEVEL} уровня время бежит быстро: час роста проходит за минуту. Потом оно станет настоящим. ` : 'Время идёт как на настоящих часах: редис растёт 4 часа, тыква сутки. ') + 'Ферма растёт, даже когда игра закрыта. Созревшее ждёт примерно столько же, сколько росло, а потом сохнет.'], ['ui_' + this.g.season, 'Времена года идут по календарю, как за окном. Некоторые семена сажают только в своё время года. Те, что сажают сейчас, стоят в магазине первыми.'], ['ui_shovel', 'После урожая землю копают заново. С семенами в руках фермер сам вскопает и посадит.'], ['ui_sickle', 'Передумал с посадкой? Серпом можно срезать растения: по одной грядке или сразу весь один вид.'], ['ui_water', `Пока земля мокрая, всё растёт быстрее почти на треть. Одного полива хватает на треть срока. С ${PEST_LEVEL} уровня прилетают вороны и жабы, они мешают расти: прогоняй их, позови Ивана или поставь пугало.`], ['item_@bee', 'Поставь улей: пчёлы облетят цветы по всей карте, удобрят цветущие грядки и принесут мёд. Больше клумб, деревьев и ягод, больше мёда.'], ['ui_coin', 'Монеты кончились? Продай урожай на складе. Соседи в «Квестах» платят за него больше.'], ['ui_people', 'Помогай соседям: это монеты, опыт и топливо для тракторов.'], ['ui_people', 'Чат внизу слева слышат все, кто в игре' + (touch ? '' : ', на компьютере его открывает Enter') + '. Нажми на чужое сообщение, чтобы прийти к этому игроку в гости или заглушить его.'], ['toad_sit_f1', 'В «Мини-играх» с другом можно сыграть в сапёра и змейку на одном поле, в шахматы, шашки и крестики-нолики. А если друга в игре нет, в сапёра и змейку играют и одному, в остальное с тобой сыграет Иван.'], ['ivan_face_smile', 'Иван поможет с грядками, если его позвать. Что ему делать, решаешь ты. Гладь его почаще: чем больше любви, тем быстрее он работает.'],
      ['ui_move', touch ? 'Проведи пальцем по земле, чтобы двигать карту. Двумя пальцами меняется масштаб.' : 'Тяни землю мышкой, чтобы двигать карту. Колесо меняет масштаб, правая кнопка отменяет, R поворачивает предмет, цифры 1–8 выбирают инструмент.']];
    return [h('div', { class: 'tips' }, tips.map(([p, t]) => h('div', { class: 'row' }, icon(this.art, p, 40), h('p', {}, t)))), null, h('button', { class: 'btn', type: 'button', onclick: () => this.close() }, 'За работу!')];
  }
  /** Десятый уровень: Иван говорит, что обучение позади и время теперь настоящее. */
  private real(): [Kid, Kid?, Kid?] {
    const text = `Ты теперь настоящий фермер! До ${REAL_LEVEL} уровня время бежало быстро: час роста проходил за минуту. Дальше оно только настоящее: 1 час = 1 час.`;
    const row = (pic: string, t: string) => h('div', { class: 'row' }, icon(this.art, pic, 40), h('p', {}, t));
    return [[h('div', { class: 'told' }, this.app.ui.speak(icon(this.art, 'ivan_face_happy', 116, 131), 'happy', text), h('p', {}, text)),
      h('div', { class: 'tips' }, row('item_radish', `Редис теперь растёт 4 часа, тыква сутки. ${matchMedia('(pointer: coarse)').matches ? 'Подержи палец на грядке' : 'Наведи мышку на грядку'}, и увидишь, сколько осталось.`), row('ui_moon', 'Ферма растёт и без тебя: посади побольше, закрой игру и возвращайся за урожаем.'), row('ui_calendar', 'Созревшее ждёт примерно столько же, сколько росло, а потом сохнет.'))],
      null, h('button', { class: 'btn', type: 'button', onclick: () => this.close() }, 'Понятно!')];
  }
  /** Что открывается на этом уровне. */
  unlocked(lvl: number): [string, string][] {
    const out: [string, string][] = this.crops().filter(([k, c]) => c.lvl === lvl && this.g.timely(k)).map(([k, c]) => ['item_' + k, c.name]);
    const things = (kind: 'tree' | 'animal' | 'build' | 'decor') => { for (const [k, i] of Object.entries(table(kind))) if (i.lvl === lvl && i.cost) out.push([thingPic(this.art, kind, k), i.name]); };
    things('tree'); things('animal'); things('build');
    for (const [k, t] of Object.entries(D.TRACTORS)) if (t.lvl === lvl) out.push([`pic_tractor_${k}`, t.name]);
    if (lvl === PLANT_LEVEL && !this.g.shut) out.push(['item_%popcorn', 'Завод']);
    if (lvl > 1 && LEVEL.includes(lvl)) out.push(['ui_stylist', 'Новая одежда']);
    things('decor');                                                          // украшения последними: на плашке уровня помещается не всё
    return out;
  }
  private level(lvl: number): [Kid, Kid?, Kid?] {
    const news = this.unlocked(lvl);
    return [h('div', { class: 'cooking' }, h('div', { class: 'bigheart' }, icon(this.art, 'ui_heart', 120), h('b', {}, lvl)), h('div', { class: 'pay' }, this.price(50 * lvl), this.price(1, true)), news.length ? [h('h3', {}, 'Теперь доступно'), h('div', { class: 'grid small' }, news.map(([p, t]) => h('div', { class: 'item' }, icon(this.art, p, 64), h('span', {}, t))))] : null), null, h('button', { class: 'btn', type: 'button', onclick: () => this.close() }, 'Ура!')];
  }
}
