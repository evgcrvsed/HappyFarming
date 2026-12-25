// Гардероб: зеркало с живым человеком, вещи по местам, цвета и наряды.
// Содержимое окна собирается один раз, дальше меняется только то, что изменилось: список не прыгает, а человек в зеркале не мигает.
import { D, plural } from '../shared/data.ts';
import { dressed, OUTFITS, toneOf, worn } from '../shared/game.ts';
import { cleanDoll, DYES, EYES, HAIRS, LEVEL, MUST, paintOf, PRICE, PRIZE, SKINS, slotName, WEAR, type Doll, type Paint, type Slot, type Wear } from '../shared/wear.ts';
import type { App } from './app.ts';
import { icon } from './assets.ts';
import { Mirror } from './doll.ts';
import { h, svg } from './dom.ts';
import type { Windows } from './windows.ts';

interface Part { id: string; name: string; slots: Slot[]; near?: boolean }
/** Разделы и места в них. near - смотрим на голову крупно. */
const PARTS: Part[] = [
  { id: 'body', name: 'Тело', slots: ['skin'] }, { id: 'face', name: 'Лицо', slots: ['eyes', 'brow', 'nose', 'mouth', 'ears', 'paint', 'mus', 'beard'], near: true },
  { id: 'hair', name: 'Волосы', slots: ['hair'], near: true }, { id: 'head', name: 'Голова', slots: ['hat', 'glasses', 'earring'], near: true },
  { id: 'wear', name: 'Одежда', slots: ['top', 'bottom', 'full', 'outer', 'under'] }, { id: 'limbs', name: 'Руки и ноги', slots: ['shoes', 'socks', 'gloves', 'wrist'] },
  { id: 'small', name: 'Мелочи', slots: ['neck', 'belt', 'back', 'tail'] }, { id: 'sets', name: 'Наряды', slots: [] },
];
/** Короткие подписи для телефона: так все места раздела видны сразу. */
const SHORT: Partial<Record<Slot, string>> = { hat: 'Шапки', glasses: 'Очки', full: 'Костюмы', outer: 'Куртки', paint: 'Щёки', belt: 'Пояс', wrist: 'Браслеты' };
/** Чей цвет меняем. У одежды вместо этого стоит название вещи. */
const OF: Partial<Record<Slot, string>> = { skin: 'кожи', hair: 'волос', eyes: 'глаз', brow: 'бровей', nose: 'носа', mouth: 'рта', ears: 'ушей', paint: 'грима', mus: 'усов', beard: 'бороды' };
/** Цвета, которые идут первыми у вещей под цвет кожи, волос и глаз. */
const FIRST: Partial<Record<Paint, [string, string[]]>> = { s: ['Цвет кожи', SKINS], h: ['Цвет волос', HAIRS], i: ['Цвет глаз', EYES] };
const LASHES: [string, string[]] = ['Цвет ресниц', HAIRS];
const line = (d: string, more = '') => `<g fill="none" stroke="#a9683a" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/>${more}</g>`;
const TURN = line('M8 18a12.5 12.5 0 0 1 22-5M32 22a12.5 12.5 0 0 1-22 5M31 5v8.5h-8.5M9 35v-8.5h8.5'), DICE = line('M13 6h14q7 0 7 7v14q0 7-7 7h-14q-7 0-7-7v-14q0-7 7-7z') + '<g fill="#a9683a"><circle cx="14" cy="14" r="2.7"/><circle cx="26" cy="14" r="2.7"/><circle cx="20" cy="20" r="2.7"/><circle cx="14" cy="26" r="2.7"/><circle cx="26" cy="26" r="2.7"/></g>';
const HANGER = line('M20 16v-2.5a4.3 4.3 0 1 0-4.3-4.3M20 16l-15 11.5q-2 4 2.5 4.5h25q4.5-.5 2.5-4.5z'), NONE = line('M20 6a14 14 0 1 0 0 28a14 14 0 1 0 0-28M10.5 10.5l19 19'), PLUS = line('M20 9v22M9 20h22');
/** Что надето поверх. Пока выбираешь домашнее или носки, в зеркале этого не видно: иначе примерка ничего бы не показала. */
const OVER: Partial<Record<Slot, Slot[]>> = { under: ['top', 'bottom', 'full', 'outer', 'belt'], socks: ['bottom', 'full', 'shoes'] };
/** Что человек показывает, если нажать на него в зеркале. */
const MOVES = ['stand', 'dig', 'water', 'pet', 'pick'] as const;

const same = (a: Doll, b: Doll) => JSON.stringify(cleanDoll(a)) === JSON.stringify(cleanDoll(b));
/** Меняет кнопки внутри box. Если на одной из них стоял фокус, он остаётся на том же месте: иначе с клавиатуры всё начинается сначала. */
function swap(box: HTMLElement, kids: (Node | string)[], or?: () => HTMLElement | null) {
  const list = () => [...box.querySelectorAll('button')], at = list().indexOf(document.activeElement as HTMLButtonElement);
  box.replaceChildren(...kids);
  if (at >= 0) (list().slice(at).find(b => !b.disabled) ?? or?.())?.focus({ preventScroll: true });
}

interface Tile { w: Wear; el: HTMLButtonElement; pic: HTMLCanvasElement; state: HTMLElement; near: boolean; mode: string; ink: string | null }

export class Wardrobe {
  private app: App; private win: Windows;
  private part = PARTS[4]; private slot: Slot = 'top';
  /** Примерка: вещь, которой у игрока ещё нет, и её цвет. Она живёт только в зеркале. */
  private fit: { w: Wear; color: string } | null = null;
  /** Облик до случайного, до «Снять всё» или до наряда: к нему можно вернуться, пока не тронул ничего другого. */
  private was: Doll | null = null;
  private e: Record<'root' | 'glass' | 'parts' | 'slots' | 'shelf' | 'tint' | 'name' | 'dyes' | 'deal', HTMLElement> | null = null;
  private mirror: Mirror | null = null; private seen = '';
  private tiles: Tile[] = []; private none: HTMLElement | null = null; private note: HTMLElement | null = null; private veil: HTMLElement | null = null; private sizes: [('tall' | 'wide'), HTMLInputElement, HTMLButtonElement][] = [];
  /** Что красим у глаз: сами глаза или ресницы. */
  private lashes = false;
  /** У глаз со своим рисунком ресниц нет, поэтому красим сами глаза, даже если выбраны «Ресницы». */
  private get lashing() { return this.lashes && this.slot === 'eyes' && worn(this.shown, 'eyes')?.paint === 'i'; }
  private own!: HTMLInputElement; private reset!: HTMLButtonElement; private inks: [string, HTMLElement][] = []; private inkOf = '';
  private eye: IntersectionObserver | null = null; private shape: ResizeObserver | null = null; private stop: (() => void) | null = null;
  private told: unknown = null; private later = 0; private frame = 0; private moves = 0; private bar = ''; private sets = '';

  constructor(app: App, win: Windows) { this.app = app; this.win = win; }
  private get g() { return this.app.g; }
  private get closet() { return this.app.art.closet; }
  /** Окно открыто, и в нём свой человек. */
  get alive() { return !!this.e?.root.isConnected && !!this.g.self; }

  /** Собирает содержимое окна. first - человека только что собрали: начинаем с тела. */
  open(first = false): HTMLElement {
    this.close();
    if (first) this.pick(PARTS[0]);
    const me = h('canvas', { width: 640, height: 880, role: 'img', 'aria-label': 'Твой человек. Нажми, и он что-нибудь покажет' }), knob = (name: string, pic: string, fn: () => void) => h('button', { class: 'knob', type: 'button', onclick: fn }, svg(pic, 24, 40), h('span', {}, name));
    const back = (cls: string) => h('button', { class: 'plain ' + cls, type: 'button', onclick: () => { this.close(); this.g.setOwn(false); this.win.restyled(); this.win.open('stylist'); } }, 'Вернуть прежнего фермера');
    const e = this.e = {
      root: h('div', { class: 'robe' }), glass: h('div', { class: 'pane' }, me, this.late), slots: h('div', { class: 'slots' }), shelf: h('div', { class: 'shelf' }), tint: h('div', { class: 'tint' }), name: h('div', { class: 'name' }), dyes: h('div', { class: 'dyes' }), deal: h('div', { class: 'deal', hidden: true }),
      parts: h('div', { class: 'parts', role: 'tablist' }, PARTS.map(p => h('button', { type: 'button', role: 'tab', 'data-part': p.id, onclick: () => { this.pick(p); this.app.snd.play('tab'); this.fill(); } }, p.name))),
    };
    this.own = h('input', { type: 'color', 'aria-label': 'Свой цвет', oninput: () => { cancelAnimationFrame(this.frame); this.frame = requestAnimationFrame(() => this.paint(this.own.value.slice(1), true)); } });
    this.reset = h('button', { class: 'btn small gray', type: 'button', onclick: () => this.paint('') }, 'Как было');
    e.tint.append(e.name, h('label', { class: 'btn small gray wheel' }, this.own, h('i'), 'Свой цвет'), this.reset, e.dyes);
    e.root.append(h('div', { class: 'glass' }, e.glass, h('div', { class: 'knobs' }, knob('Повернуть', TURN, () => this.turn()), knob('Случайный облик', DICE, () => this.whole(() => this.g.roll())), knob('Снять всё', HANGER, () => this.whole(() => this.g.undress()))), back('wide-only')), e.parts, e.slots, e.shelf, e.tint, e.deal);
    // человека можно повернуть и пальцем: провёл вбок - повернулся, нажал - что-нибудь показал
    let x0 = 0;
    e.glass.addEventListener('pointerdown', q => { x0 = q.clientX; e.glass.setPointerCapture(q.pointerId); });
    e.glass.addEventListener('pointerup', q => { if (Math.abs(q.clientX - x0) > 26) this.turn(); else this.mirror?.act(MOVES[this.moves++ % MOVES.length]); });
    this.old = back('phone-only');
    this.eye = new IntersectionObserver(list => { for (const q of list) { const t = this.tiles.find(v => v.el === q.target); if (t) { t.near = q.isIntersecting; if (t.near) this.draw(t); } } }, { root: e.shelf, rootMargin: '120px 0px' });
    this.shape = new ResizeObserver(() => { const k = e.glass.clientHeight / e.glass.clientWidth; if (k > 0 && k < 9) { const H = Math.round(me.width * k); if (me.height !== H) me.height = H; } }); this.shape.observe(e.glass);      // холст той же формы, что и зеркало, иначе у шляпы вблизи срезаны края
    this.stop = this.closet.onChange(() => { for (const t of this.tiles) { t.ink = null; if (t.near) this.draw(t); } this.blurred(); });
    this.told = this.g.s.look; this.seen = ''; this.bar = ''; this.behind = false;
    this.mirror = new Mirror(this.closet, me, this.shown); this.late.hidden = false; this.mirror.shown = () => { this.late.hidden = true; };
    this.fill();
    queueMicrotask(() => this.place());                                                                                // окно сейчас появится на странице, и станет видно, что где лежит
    return e.root;
  }
  private old: HTMLElement | null = null;
  /** Картинки человека ещё не пришли: в зеркале пока пусто. */
  private late = h('p', { class: 'late' }, 'Твой человек скоро появится');
  close() {
    this.stop?.(); this.stop = null; this.eye?.disconnect(); this.shape?.disconnect(); this.eye = this.shape = null; cancelAnimationFrame(this.frame);
    this.fit = this.was = this.e = this.mirror = null; this.tiles = [];
    if (this.later) this.tell();
  }
  /** Облик сменился: на ферме и в карточке меняем его чуть позже, потому что палитра и ползунок шлют десятки цветов подряд. */
  private tell() { clearTimeout(this.later); this.later = 0; this.told = this.g.s.look; this.win.restyled(); }

  // Ферму могут подменить свежей, пока окно открыто, поэтому кнопки берут игру через this.g в момент нажатия.
  // ------------------------------------------------------------ что где лежит
  private pick(p: Part, s = p.slots.includes(this.slot) ? this.slot : p.slots[0]) {
    this.part = p;
    if (s) this.slot = s;
  }
  /** Раскладывает вещи выбранного места. */
  private fill() {
    const { e } = this;
    if (!e) return;
    const { part, slot } = this, sets = !part.slots.length, d = this.shown, behind = !sets && (slot === 'back' || slot === 'tail');
    for (const b of e.parts.querySelectorAll<HTMLElement>('button')) b.setAttribute('aria-selected', String(b.dataset.part === part.id));
    e.slots.hidden = part.slots.length < 2; e.tint.hidden = sets;
    e.slots.className = 'slots n' + part.slots.length;
    swap(e.slots, part.slots.map(s => h('button', { class: 'chip', type: 'button', 'data-slot': s, 'aria-pressed': String(s === slot), 'aria-label': slotName(s), onclick: () => { this.pick(part, s); this.app.snd.play('tab'); this.fill(); } }, h('span', { class: 'long' }, slotName(s)), h('span', { class: 'short' }, SHORT[s] ?? slotName(s)))));
    this.mirror!.near = !!part.near;
    if (behind || part.near || this.behind) this.mirror!.back = behind;                                                // крылья и хвост видно со спины, лицо спереди, а в остальном как повернули
    this.behind = behind;
    this.eye!.disconnect(); this.tiles = []; this.sizes = []; this.none = this.note = this.veil = null;
    if (sets) this.sets = '';                                                                                          // наряды разложит sync
    else {
      const px = Math.round(64 * Math.min(3, devicePixelRatio || 1));
      this.note = h('p', { class: 'hush-note', hidden: true }, 'Размытые вещи ещё рисуются и появятся сами.');
      this.veil = h('p', { class: 'hush-note', hidden: true }, 'Одежду поверх в зеркале пока не видно.');
      // дешёвое впереди, награды в конце: этот порядок не меняется от покупок
      this.tiles = [...WEAR[slot]].sort((a, b) => a.tier - b.tier).map(w => {
        const pic = h('canvas', { width: px, height: px, 'aria-hidden': 'true' }), state = h('span', { class: 'state' });
        return { w, pic, state, near: false, mode: '', ink: null, el: h('button', { class: 'cloth', type: 'button', onclick: () => this.tap(w) }, pic, h('b', {}, w.name), state) };
      });
      this.none = MUST.includes(slot) ? null : h('button', { class: 'cloth', type: 'button', onclick: () => { this.fit = this.fit?.w.slot === slot ? null : this.fit; this.g.takeOff(slot); this.was = null; this.app.snd.play('click'); this.changed(); } }, svg(NONE, 44, 40), h('b', {}, 'Ничего'));
      e.shelf.replaceChildren(this.note, this.veil, ...(part.id === 'body' ? [this.sliders(d)] : []), h('div', { class: 'cloths' }, this.none, this.tiles.map(t => t.el)), this.old!);
      for (const t of this.tiles) this.eye!.observe(t.el);
    }
    this.blurred();
    e.shelf.scrollTop = 0;
    this.sync(); this.place();
  }
  /** Показывает выбранное: в узких рядах ставит его на середину, а список вещей начинает с надетой, если она далеко. */
  private place() {
    const { e } = this;
    if (!e?.root.isConnected) return;
    for (const box of [e.parts, e.slots, e.dyes]) { const on = box.querySelector<HTMLElement>('[aria-selected=true], [aria-pressed=true]'); if (on) box.scrollLeft += on.getBoundingClientRect().left - box.getBoundingClientRect().left - (box.clientWidth - on.offsetWidth) / 2; }
    const on = e.shelf.querySelector<HTMLElement>('.cloth.fit, .cloth.on');
    if (on && on.offsetTop + on.offsetHeight > e.shelf.clientHeight) e.shelf.scrollTop = on.offsetTop - (e.shelf.clientHeight - on.offsetHeight) / 2;
  }
  private behind = false;
  private blurred() { if (this.note) this.note.hidden = this.tiles.every(t => this.closet.has(t.w)); }
  private sliders(d: Doll) {
    const one = (k: 'tall' | 'wide', name: string, plain: string) => {
      let from = 0, was: Doll | null = null;
      const set = (v: number, back: Doll | null = null) => { this.g.shape(k, v); this.was = back; this.changed(); };
      const input = h('input', { type: 'range', min: -1, max: 1, step: .05, value: d[k], 'aria-label': name, oninput: () => set(+input.value), onpointerdown: () => { from = this.g.self![k]; was = this.was; }, onpointercancel: () => set(from, was) }), b = h('button', { class: 'btn small gray', type: 'button', onclick: () => { this.app.snd.play('click'); set(0); } }, plain);
      this.sizes.push([k, input, b]);
      return h('div', { class: 'size' }, h('b', {}, name), input, b);
    };
    return h('div', { class: 'sizes' }, one('tall', 'Рост', 'Обычный'), one('wide', 'Полнота', 'Обычная'));
  }

  // ------------------------------------------------------------ надеть, примерить, купить
  /** Кто сейчас в зеркале: сам человек или он же на примерке. */
  private get shown(): Doll { const d = this.g.self!; return this.fit ? dressed(d, this.fit.w, this.fit.color) : d; }
  private tap(w: Wear) {
    const { g } = this, tried = this.fit?.w.slot, trying = tried === w.slot || tried === 'bottom' && w.slot === 'full', on = g.self!.wear[w.slot]?.[0] === w.id;      // пока примеряешь брюки, комбинезон в зеркале тоже снят
    if (this.fit?.w === w) this.fit = null;
    else if (!g.owns(w)) this.fit = { w, color: '' };
    else { if (trying) this.fit = null; if (!on) g.putOn(w); else if (!trying) g.takeOff(w.slot); }
    this.was = null;
    this.app.snd.play('click'); this.changed();
    this.tiles.find(t => t.w === w)?.el.scrollIntoView({ block: 'nearest' });                                          // снизу могла появиться строка с покупкой
  }
  private buy() {
    const { fit, g } = this;
    if (!fit) return;
    if (!g.buyWear(fit.w, fit.color)) { this.e?.deal.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], 240); return; }
    this.fit = null; this.changed(); this.mirror?.act('stand');
  }
  private paint(color: string, quiet = false) {
    if (!this.alive) return;
    if (this.lashing) this.g.lash(color); else if (this.fit?.w.slot === this.slot) this.fit.color = color; else this.g.dye(this.slot, color);
    this.was = null;
    if (!quiet) this.app.snd.play('click');
    this.changed();
  }
  /** Меняет облик целиком и запоминает, каким он был. */
  private whole(go: () => void) {
    const { g } = this, was = this.was ?? g.self!;
    this.fit = null; go();
    this.was = same(was, g.self!) ? null : was; this.app.snd.play('tab'); this.changed();
  }
  private turn() { if (this.mirror) this.mirror.back = !this.mirror.back; this.app.snd.play('click'); }
  private changed() { this.sync(); if (this.g.s.look !== this.told) { clearTimeout(this.later); this.later = window.setTimeout(() => this.tell(), 250); } }

  // ------------------------------------------------------------ отметки
  /** Приводит окно к тому, что сейчас надето: зеркало, отметки, цена, цвет. */
  sync() {
    const { e, g } = this, d = g.self;
    if (!e || !d) return;
    if (this.fit && g.owns(this.fit.w)) this.fit = null;                                                               // вещь только что дали за награду
    const show = this.shown, now = JSON.stringify(show), over = this.part.slots.length ? (OVER[this.slot] ?? []).filter(s => show.wear[s]) : [], seen = { ...show, wear: { ...show.wear } };
    for (const s of over) delete seen.wear[s];
    if (this.veil) this.veil.hidden = !over.length;
    if (now + over !== this.seen) { this.seen = now + over; this.mirror!.set(seen); }
    for (const t of this.tiles) {
      const { w } = t, mode = this.fit?.w === w ? 'fit' : d.wear[w.slot]?.[0] === w.id ? 'on' : g.owns(w) ? 'mine' : w.tier > 4 ? 'prize' : g.sells(w) ? 'sale' : 'lock';
      if (mode !== t.mode) {
        t.mode = mode; t.el.className = 'cloth ' + mode; t.el.setAttribute('aria-pressed', String(mode === 'on' || mode === 'fit'));
        t.state.replaceChildren(...(mode === 'fit' ? ['примерка'] : mode === 'on' ? ['надето'] : mode === 'sale' ? [this.win.price(PRICE[w.tier], false, true)] : mode === 'lock' ? [icon(this.app.art, 'ui_lock', 15), `с ${LEVEL[w.tier]} уровня`] : mode === 'prize' ? [`за награду «${D.AWARDS[PRIZE[w.key][0]][0]}», ступень ${PRIZE[w.key][1]}`] : []));
      }
      if (t.near) this.draw(t);
    }
    if (this.none) { const on = !d.wear[this.slot] && this.fit?.w.slot !== this.slot; this.none.className = 'cloth none' + (on ? ' on' : ''); this.none.setAttribute('aria-pressed', String(on)); }
    for (const [k, input, b] of this.sizes) { if (+input.value !== d[k]) input.value = String(d[k]); b.disabled = !d[k]; }
    if (!this.part.slots.length) { const sets = now + JSON.stringify(g.s.outfits); if (sets !== this.sets) { this.sets = sets; this.outfits(); } }
    this.colors(show); this.offer();
  }
  private draw(t: Tile) {
    const d = this.shown, now = [d, this.g.self!].map(q => q.wear[t.w.slot]).find(q => q?.[0] === t.w.id), color = (now ? now[1] : this.g.hue(t.w)) || paintOf(d, t.w), ink = t.w.slot === 'eyes' ? color + JSON.stringify({ ...d, wear: 0 }) : color;
    if (ink === t.ink) return;
    t.ink = ink; this.closet.draw(t.pic, t.w, d, color || undefined);                                                  // у глаз, кроме радужки, бывают ресницы: их цвет closet берёт у самого человека
  }
  /** Полоса цвета: всегда для той вещи, которая сейчас на человеке. */
  private colors(d: Doll) {
    const e = this.e!, w = worn(d, this.slot), duo = this.slot === 'eyes' && w?.paint === 'i', lash = this.lashing, now = lash ? d.lash ?? '' : w ? paintOf(d, w) : '', kind = lash ? 'lash' : w && w.paint in FIRST ? w.paint : '*', first = lash ? LASHES : w && FIRST[w.paint];
    if (!this.part.slots.length) return;
    if (duo) { if (!e.name.querySelector('.either')) e.name.replaceChildren(h('span', { class: 'either', role: 'group', 'aria-label': 'Что красить' }, ['Глаза', 'Ресницы'].map((t, i) => h('button', { type: 'button', onclick: () => { this.lashes = !!i; this.app.snd.play('tab'); this.colors(this.shown); } }, t)))); e.name.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(!!i === lash))); }
    else e.name.replaceChildren(...(w ? OF[this.slot] ? [`Цвет ${OF[this.slot]}`] : ['Цвет: ', h('b', {}, w.name)] : ['Цвет: пока ничего не надето']));
    e.tint.classList.toggle('off', !w);
    if (w && kind !== this.inkOf || !this.inks.length || !e.dyes.firstChild) {
      this.inkOf = kind;
      this.inks = [...(first ? first[1].map((c, i) => [c, `${first[0]} ${i + 1}`]) : []), ...Object.values(DYES).map(([name, c]) => [c, name])].map(([c, name]) => [c, h('button', { class: 'dye', type: 'button', style: `--c:#${c}`, 'aria-label': name, title: name, onclick: () => this.paint(c) })]);
      e.dyes.replaceChildren(...this.inks.map(i => i[1])); e.dyes.scrollLeft = 0;
    }
    let mark: HTMLElement | null = null;
    for (const [c, el] of this.inks) { const on = c === now && !mark; if (on) mark = el; el.setAttribute('aria-pressed', String(on)); (el as HTMLButtonElement).disabled = !w; }
    const wheel = this.own.parentElement!, mine = !!now && !mark;
    wheel.classList.toggle('on', mine); wheel.style.setProperty('--c', mine ? '#' + now : 'transparent');
    this.own.disabled = !w; if (document.activeElement !== this.own && (now || lash)) this.own.value = '#' + (now || LASHES[1][0]);
    const tone = w && toneOf(w), plain = !w ? '' : this.fit?.w !== w ? this.g.factory(w) : tone ? this.g.self![tone] : '';      // у примерки «как было» это вещь без цвета
    this.reset.disabled = !w || (lash ? !d.lash : (tone ? d[tone] : d.wear[this.slot]?.[1] ?? '') === plain);
    const key = this.slot + (w?.id ?? '') + kind;
    if (mark && key !== this.markOf) { const r = mark.offsetLeft - (e.dyes.clientWidth - mark.offsetWidth) / 2; e.dyes.scrollLeft = Math.max(0, r); }      // выбрали другую вещь: показываем её цвет
    this.markOf = key;
  }
  private markOf = '';
  /** Строка внизу: примерка с ценой или возврат к прежнему облику. Зовётся и по часам: монеты могли прибавиться. */
  offer() {
    const { e, g, fit } = this;
    if (!e) return;
    const need = fit && fit.w.tier < 5 ? PRICE[fit.w.tier] - g.s.gold : 0, sells = !!fit && g.sells(fit.w), here = fit?.w.slot === this.slot && !!this.part.slots.length, sig = fit ? [fit.w.key, here, sells, sells && Math.max(0, need), g.s.awards[PRIZE[fit.w.key]?.[0]]].join() : this.was ? 'back' : '';
    if (sig === this.bar) return;
    this.bar = sig; e.deal.hidden = !sig; e.deal.className = 'deal';
    const home = () => e.shelf.querySelector<HTMLElement>('.cloth.on') ?? e.shelf.querySelector<HTMLElement>('.cloth');
    if (!fit) { swap(e.deal, this.was ? [h('button', { class: 'btn gray', type: 'button', onclick: () => { this.g.dress(this.was!); this.was = null; this.app.snd.play('click'); this.changed(); } }, 'Вернуть прежний облик')] : [], home); return; }
    const { w } = fit, prize = PRIZE[w.key], off = h('button', { class: 'btn gray', type: 'button', onclick: () => { this.fit = null; this.app.snd.play('click'); this.changed(); } }, 'Снять примерку');
    const why = prize ? `Дают за награду «${D.AWARDS[prize[0]][0]}», ступень ${prize[1]}. У тебя пока ${g.s.awards[prize[0]] || 'ни одной'}` : !sells ? `Продаётся с ${LEVEL[w.tier]} уровня` : need > 0 ? `Не хватает ${need} ${plural(need, 'монеты', 'монет', 'монет')}` : '';
    if (here) e.deal.classList.add('here', why ? 'why' : 'clear');                                                     // вещь перед глазами: на телефоне её название не повторяем
    e.deal.classList.toggle('lone', !sells);
    swap(e.deal, [h('p', { 'aria-live': 'polite' }, h('span', { class: 'what' }, 'Примеряешь: ', h('b', {}, w.name), why && '. '), why && h('span', { class: need > 0 && sells ? 'woe' : '' }, why)),
      ...(sells ? [h('button', { class: 'btn ' + (need > 0 ? 'gray poor' : ''), type: 'button', onclick: () => this.buy() }, 'Купить за ', this.win.price(PRICE[w.tier]))] : []), off], home);
  }

  // ------------------------------------------------------------ наряды
  /** Раскладывает наряды заново, когда сменился облик или сам список. */
  private outfits() {
    const { g } = this, { outfits } = g.s, now = g.self!, full = outfits.length >= OUTFITS, dup = outfits.some(o => same(o, now)), redo = () => { this.app.snd.play('click'); this.sync(); };
    swap(this.e!.shelf, [h('p', { class: 'hush-note' }, full ? `Сохранено ${OUTFITS} нарядов, больше не поместится. Лишний можно убрать.` : outfits.length ? 'Нажми на наряд, чтобы надеть его целиком.' : 'Сохрани облик, который тебе нравится, и потом надевай его одним нажатием.'),
      h('div', { class: 'cloths sets' }, h('button', { class: 'cloth keep', type: 'button', disabled: full || dup, onclick: () => { this.g.keepOutfit(); redo(); } }, svg(PLUS, 44, 40), h('b', {}, dup ? 'Этот облик уже сохранён' : 'Сохранить этот облик')),
        outfits.map((o, n) => {
          const c = h('canvas', { width: 240, height: 330, 'aria-hidden': 'true' }), on = same(o, now);
          let armed = 0;
          const x = h('button', { class: 'drop', type: 'button', 'aria-label': `Убрать наряд ${n + 1}`, onclick: () => { if (Date.now() - armed < 3500) { this.g.dropOutfit(n); redo(); return; } armed = Date.now(); this.app.snd.play('click'); x.classList.add('sure'); x.textContent = 'Точно убрать?'; setTimeout(() => { x.classList.remove('sure'); x.textContent = 'Убрать'; }, 3500); } }, 'Убрать');
          new Mirror(this.closet, c, o);
          return h('div', { class: 'set' }, h('button', { class: 'cloth' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(on), onclick: () => this.whole(() => this.g.dress(o)) }, c, h('b', {}, `Наряд ${n + 1}`), h('span', { class: 'state' }, on ? 'надето' : '')), x);
        })), this.old!]);
  }
}
