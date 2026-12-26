// Правила змейки: поле, скорость, сколько плодов, чем разнообразить игру и какого цвета змейка. Один и тот же блок стоит и там, где выбирают игру, и на листе поверх поля.
import { cleanRules, fits, HUES, MODS, PACES, PLOTS, type Food, type Mod, type Pace, type Plot, type Rules } from '../shared/snake.ts';
import type { App } from './app.ts';
import { add, h, svg, type Kid } from './dom.ts';
import { swatch } from './serpent.ts';
import { ART } from './snake-art.ts';

/** Как называется и что меняет. */
export const ABOUT: Record<Mod, [string, string]> = {
  walls: ['Камни', 'Каждый второй плод оставляет на поле камень.'],
  open: ['Без забора', 'Уползёшь за край и появишься с другой стороны.'],
  portal: ['Норки', 'Плоды парами: съешь один, вынырнешь у другого.'],
  cheese: ['Сыр', 'Хвост в дырках, сквозь них можно ползти. Растёшь вдвойне.'],
  twin: ['Перевёртыш', 'Съешь плод, и голова с хвостом поменяются местами.'],
  wings: ['Крылышки', 'Плоды летают наискосок и отскакивают от забора.'],
  mirror: ['Отражение', 'По полю ползёт твоё отражение. Не врежься в него!'],
  key: ['Ключик', 'Плод под замком. Сначала возьми ключ.'],
  boxes: ['Ящики', 'Плод в ящике. Дотолкай ящик головой до коврика.'],
  poison: ['Мухоморы', 'Съешь мухомор, и пять секунд рулишь наоборот.'],
  worlds: ['Два мира', 'Плод меняет мир. Сквозь прозрачный хвост можно ползти.'],
  toads: ['Жабы', 'Жабы прыгают. Красный круг покажет, куда. Не врежься!'],
  statue: ['Старая шкурка', 'После пяти плодов сбросишь шкурку, и она окаменеет.'],
  dark: ['Ночь', 'Темно: видно только рядом с тобой. Плоды мерцают.'],
  shield: ['Плетень', 'Плод за плетнём. Подползай с открытой стороны.'],
  arrows: ['Стрелки', 'Наползёшь на стрелку, и она сама тебя повернёт.'],
  magnet: ['Магнит', 'Подползи ближе, и плоды сами потянутся к тебе.'],
  shy: ['Пугливые плоды', 'Плоды удирают от тебя. Загоняй их в угол!'],
  gates: ['Калитки', 'То открыты, то закрыты. Мигает, значит, сейчас закроется.'],
  calm: ['Мирная игра', 'Врезаться не страшно. Упёрся, нажми назад и развернёшься. Монет и рекордов нет.'],
  rush: ['Разгон', 'С каждым плодом ползёшь быстрее.'],
  mouse: ['Мышка', 'Мышка крадёт плоды. Поймай её и получи очко.'],
  gold: ['Золотое яблоко', 'Появляется ненадолго и даёт сразу три очка.'],
  hearts: ['Сердечки', 'Две запасные жизни: врежешься, но игра продолжится.'],
  pals: ['Сквозь друга', 'Только вдвоём: ползите прямо сквозь друг друга.'],
};
/** В каком порядке их показываем: от понятного с первого взгляда к хитрому. В самом MODS порядок менять нельзя, по нему считается имя набора правил. */
const SHOW: Mod[] = ['open', 'walls', 'portal', 'gold', 'magnet', 'wings', 'key', 'hearts', 'mouse', 'toads', 'cheese', 'twin', 'boxes', 'shy', 'poison', 'rush', 'worlds', 'mirror', 'statue', 'arrows', 'gates', 'shield', 'dark', 'calm'];
const FOODS: Food[] = [1, 3, 5], RATES: [Pace, string][] = [[1, 'slow'], [2, 'norm'], [3, 'fast']];
/** Эти не выбираем наугад: первый отменяет игру на рекорд, второй нужен только вдвоём. */
const PLAIN = MODS.filter(m => m !== 'calm' && m !== 'pals');
/** В мирной игре от этих толку нет: сквозь хвосты, жаб и отражение там и так можно ползти. */
const IDLE: Mod[] = ['hearts', 'mirror', 'toads', 'worlds', 'pals'];
/** Одной строкой: «Среднее поле, норки и камни». */
export function brief(r: Rules, most = 3): string { const names = r.mods.map(m => ABOUT[m][0].toLowerCase()), more = names.length - most; return `${PLOTS[r.size].name} поле${names.length ? ', ' + names.slice(0, more > 1 ? most : 9).join(', ') + (more > 1 ? ` и ещё ${more}` : '') : ''}`; }

export class RulesCard {
  readonly el = h('div', { class: 'laws' });
  private app: App; private list: Rules; private set: (r: Rules) => void; private tip: Mod | null = null; private line!: HTMLElement; private skin: number;
  /** changed - правила или цвет поменяли. Выбранное сразу записывается в ферму. */
  constructor(app: App, rules: Rules, changed: (r: Rules) => void) { this.app = app; this.skin = app.g.s.games.snake.skin; this.list = cleanRules(rules); this.set = changed; this.draw(); }
  get rules() { return this.list; }
  private put(r: Partial<Rules>, sound = 'click') {
    const at = this.el.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : '', find = (k: string) => this.el.querySelector<HTMLButtonElement>(`[data-k="${k}"]`);
    this.list = cleanRules({ ...this.list, ...r }); this.app.snd.play(sound); this.app.g.crawling(this.list, this.skin); this.draw(); this.set(this.list);
    if (at) (find(at)?.disabled ? find('dice') : find(at))?.focus({ preventScroll: true });          // кнопки нарисованы заново, а с клавиатуры нужно остаться на той же
  }
  private toggle(m: Mod) {
    const has = this.list.mods.includes(m), out: Mod | '' = m === 'magnet' ? 'shy' : m === 'shy' ? 'magnet' : ''; this.tip = m;
    this.put({ mods: has ? this.list.mods.filter(q => q !== m) : [...this.list.mods.filter(q => q !== out), m] }, has ? 'remove' : 'place');
  }
  /** Два или три случайных. Каждый раз другие. */
  private dice() {
    const was = this.list.mods.join(), pick = () => { const all = [...PLAIN], out: Mod[] = []; for (let n = 2 + Math.floor(Math.random() * 2); n; n--) out.push(...all.splice(Math.floor(Math.random() * all.length), 1)); return cleanRules({ mods: out }).mods; };
    let mods = pick(); while (mods.join() === was || mods.length < 2) mods = pick();
    this.tip = null; this.put({ mods }, 'open');
  }
  private idle(m: Mod) { return this.list.mods.includes('calm') && IDLE.includes(m); }
  private hint(m: Mod | null) { const [name, text] = m ? ABOUT[m] : ['', '']; this.line.replaceChildren(...(m ? [h('b', {}, name + '. '), text + (this.idle(m) ? ' Но в мирной игре это ничего не меняет.' : '')] : [this.list.mods.length ? this.list.mods.map(q => ABOUT[q][0]).join(', ') + '.' : 'Обычная змейка. Нажми на картинку, чтобы игра изменилась. Можно выбрать сразу несколько.'])); }
  private draw() {
    const { list } = this, chip = (k: string, on: boolean, fn: () => void, ...kids: Kid[]) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(on), 'data-k': k, onclick: fn }, h('span', {}, ...kids));
    const mod = (m: Mod) => { const on = list.mods.includes(m), [name, text] = ABOUT[m]; return h('button', { class: this.idle(m) ? 'mod idle' : 'mod', type: 'button', 'aria-pressed': String(on), 'aria-label': `${name}. ${text}`, 'data-k': m, onclick: () => this.toggle(m), onpointerenter: (e: Event) => { if ((e as PointerEvent).pointerType === 'mouse') this.hint(m); }, onpointerleave: () => this.hint(this.tip) }, svg(ART[m], 38, 40), h('span', {}, name)); };
    this.line = h('p', { class: 'gist', 'aria-live': 'polite' });
    const kids: Kid[] = [
      h('h3', {}, 'Какое поле'), h('div', { class: 'pick fields' }, (Object.keys(PLOTS) as Plot[]).map(k => chip('size' + k, k === list.size, () => this.put({ size: k }), PLOTS[k].name, h('small', {}, `${PLOTS[k].w}×${PLOTS[k].h}`)))),
      h('div', { class: 'pair' },
        h('div', {}, h('h3', {}, 'Скорость'), h('div', { class: 'pick' }, RATES.map(([k, pic]) => chip('pace' + k, k === list.pace, () => this.put({ pace: k }), svg(ART[pic], 26, 40), h('i', {}, PACES[k].name))))),
        h('div', {}, h('h3', {}, 'Плодов сразу'), h('div', { class: 'pick' }, FOODS.map(k => { const room = fits({ ...list, food: k }); return chip('food' + k, k === list.food, () => this.put({ food: k }), String(k), room < k && h('small', {}, `здесь ${room}`)); })))),
      h('div', { class: 'head' }, h('h3', {}, 'Что добавить', list.mods.length ? h('i', {}, String(list.mods.length)) : null), h('button', { class: 'btn small gray', type: 'button', 'data-k': 'dice', onclick: () => this.dice() }, svg(ART.dice, 22, 40), 'Наугад'), h('button', { class: 'btn small gray', type: 'button', 'data-k': 'none', disabled: !list.mods.length, onclick: () => { this.tip = null; this.put({ mods: [] }, 'remove'); } }, 'Убрать все')),
      this.line, h('div', { class: 'mods' }, SHOW.map(mod)),
      h('h3', {}, 'Вдвоём с другом'), h('div', { class: 'pick fields two' }, chip('two', list.duo === 'two', () => this.put({ duo: 'two' }), h('em', {}, svg(ART.two, 26, 40), 'Две змейки'), h('small', {}, 'счёт общий, уснувшего друга можно разбудить')), chip('one', list.duo === 'one', () => this.put({ duo: 'one' }), h('em', {}, svg(ART.one, 26, 40), 'Одна на двоих'), h('small', {}, 'один рулит вверх и вниз, другой вбок'))),
      list.duo === 'two' && h('label', { class: 'check' }, h('input', { type: 'checkbox', 'data-k': 'pals', checked: list.mods.includes('pals'), onchange: () => this.toggle('pals') }), h('span', {}, 'Сквозь друга можно проползти')),
      h('h3', {}, 'Цвет твоей змейки'), h('div', { class: 'hues' }, Array.from({ length: HUES }, (_, i) => h('button', { type: 'button', 'aria-pressed': String(i === this.skin), 'aria-label': `Цвет ${i + 1}`, 'data-k': 'c' + i, style: `background:${swatch(i)}`, onclick: () => { this.skin = i; this.put({}); } }))),
    ];
    this.el.replaceChildren(); add(this.el, kids);
    this.hint(this.tip);
  }
}
