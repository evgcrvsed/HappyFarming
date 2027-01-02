// Правила игры без графики: деньги, опыт, действия, соседи. Перенос main.py один в один.
// Игра сообщает интерфейсу о событиях через on(): всплывающие надписи, звуки, изменения на ферме.
import { D, dia, info, itemName, itemPrice, lotPrice, neighbourCount, pieces, plural, xpNeed, type Thing } from './data.ts';
import { cleanDoll, DYES, EYES, fromLook, HAIRS, isHex, LEVEL, MUST, PRICE, PRIZE, SKINS, SLOTS, tint, WEAR, wear, type Doll, type Slot, type Wear } from './wear.ts';
import { Farm, neighbourFarm, neighbourLevel, starter, turned, type FarmDump, type Obj } from './farm.ts';
import { cleanLook } from './live.ts';
import { BOARDS, type Size } from './mines.ts';
import { CLASSIC, cleanRules, HUES, type Rules } from './snake.ts';
import { daysLeft, SAY, seasonOf } from './season.ts';
import { cleanPlant, IDS, newPlant, rebuilt, SHIFT, Works, type Deal, type Plant } from './works.ts';

export type Act = 'dig' | 'sow' | 'water' | 'fert' | 'harvest' | 'collect' | 'care' | 'shoo' | 'cut';
export interface Order { who: string; item: string; n: number; gold: number; xp: number; gems: number }
/** Что сделано у соседа за игровые сутки. shoo - сколько вредителей осталось, water и fert - какие грядки уже политы и удобрены: ферма соседа каждый раз рисуется заново. left - сколько всего дел ещё есть. */
export interface NbState { t: number; shoo: number; water: number[]; fert: number[]; pet: number; left: number }
/** own - игрок собрал своего человека (doll); иначе показываем прежнего нарисованного фермера. */
/** Прежний нарисованный фермер и свой человек doll, own - кем игрок ходит. born - каким был фермер, когда с него собрали человека: по нему «Как было» знает первые цвета. */
export interface Look { girl: boolean; hair: number[]; shirt: number[]; pants: number[]; hat: boolean; own?: boolean; doll?: Doll; born?: Look }
/** evening - вечер по часам игрока, guests - пускать ли других игроков посмотреть ферму, mute - кого не слышно в чате. */
export interface Opts { speed: number; sound: boolean; music: boolean; nature: boolean; evening: boolean; guests: boolean; mute: string[] }
export interface Helper {
  on: boolean; harvest: boolean; water: boolean; dig: boolean; sow: boolean; shoo: boolean; love: number;
  /** Не грядки: собирать с деревьев, у животных и из ульев, забирать блюда с кухни, а в свободное время поливать деревья и гладить животных. Это по всей ферме, даже когда грядки обведены. */
  trees: boolean; animals: boolean; dishes: boolean; care: boolean;
  fert: boolean;               // удобрять грядки: стоит монет, поэтому сначала выключено
  crop: string;                // 'same' - то же, что росло, 'plant' - что просит завод, иначе культура
  area: [number, number][] | null;   // обведённые грядки, null - вся ферма
  keep: number;                // сколько монет не трогать
}
export interface Save {
  schema: number; gold: number; gems: number; level: number; xp: number; fuel: number; fuel_t: number; hours: number; awards: Record<string, number>; orders: Order[];
  inbox: [string, string][]; wish: string; next_gift: number; nb: Record<string, NbState>; pet_fed: number; tut: number; tut_base: number; bonus_day: string; look: Look; opts: Opts;
  stats: Record<string, number>; items: Record<string, number>; things: Record<string, number>; recipes: string[]; tractors: string[]; time: number; farm: FarmDump;
  helper: Helper; seed: string; seen: string[];
  /** Альбом птиц: сколько раз игрок с кем встречался. */
  birds: Record<string, number>;
  /** Гардероб: купленные вещи (место/вещь), цвета, в которые игрок перекрасил свои вещи, и сохранённые наряды. */
  wardrobe: string[]; dyes: Record<string, string>; outfits: Doll[];
  /** Мини-игры: сколько побед, лучшее время на каждом поле в секундах, сколько побед было в день day и за какую игру уже заплачено. */
  games: { won: number; best: Partial<Record<Size, number>>; snake: Crawls; chess: Score; checkers: Score; xo: Score; day: string; paid: number[]; keys: string[] };
  /** Завод. Его нет, пока игрок туда не зашёл. */
  plant?: Plant;
}
export const SCHEMA = 2;

export type Ev =
  | { t: 'toast'; msg: string; bad?: boolean }
  | { t: 'sound'; id: string; x?: number; y?: number }
  | { t: 'float'; x: number; y: number; text: string; kind: 'gold' | 'xp' | 'item' | 'gem' | 'love' | 'fuel' }
  | { t: 'fx'; kind: string; x: number; y: number; id?: string }
  | { t: 'gain'; item: string; x: number; y: number }        // урожай летит на склад
  | { t: 'coins'; n: number; x: number; y: number }          // монеты летят в кошелёк
  | { t: 'obj'; o: Obj; how: 'add' | 'change' | 'remove' }
  | { t: 'level'; level: number }
  | { t: 'tut'; done: number }
  | { t: 'advice'; id: 'pest' | 'sell' | 'bird' | 'season' | 'works' }           // случилось впервые: Иван подскажет, что делать
  | { t: 'award'; id: string; tier: number }
  | { t: 'size' }
  | { t: 'help'; act: Act; x: number; y: number }            // помог на ферме настоящего игрока: хозяину надо об этом сказать
  | { t: 'money' };

/** За столько лучших побед дня в мини-играх дают монеты. */
export const WINS = 3;
/** Для скольких наборов правил помним рекорд в змейке. */
const BESTS = 60;
/** Сколько последних игр помним, чтобы не засчитать одну и ту же дважды. */
const RECALL = 12;
/** Сколько партий выиграно, сыграно вничью и проиграно. */
export interface Score { won: number; drawn: number; lost: number }
/** Змейка: сколько игр и съеденных плодов, рекорды по наборам правил, а ещё правила и расцветка, которые выбирали в прошлый раз. */
export interface Crawls { games: number; ate: number; best: Record<string, number>; rules: Rules; skin: number }
const noScore = (): Score => ({ won: 0, drawn: 0, lost: 0 });
/** Сколько нарядов можно сохранить. */
export const OUTFITS = 6;
const KEYS = new Set(SLOTS.flatMap(s => WEAR[s].map(w => w.key)));
/** Что остаётся на человеке, когда снимают одежду: тело, лицо, волосы и домашнее. */
const BARE: Slot[] = ['skin', 'eyes', 'brow', 'nose', 'mouth', 'ears', 'paint', 'mus', 'beard', 'hair', 'under'];
/** Что сейчас надето на это место. */
export const worn = (d: Doll, s: Slot): Wear | undefined => { const w = d.wear[s]; return w && wear(s, w[0]); };
/** Кожа, причёска и глаза сами задают цвет человека: под него красятся уши, брови, усы и всё остальное этого цвета. */
export const toneOf = (w: Wear): 'skin' | 'hair' | 'eyes' | null => w.slot === 'skin' && w.paint === 's' || w.slot === 'hair' && w.paint === 'h' || w.slot === 'eyes' && w.paint === 'i' ? w.slot : null;
/** Тот же человек, но в вещи w. Без цвета вещь такая, как с завода. Сохранение не меняет, поэтому годится и для примерки. Штанов и юбки под комбинезоном или платьем не видно, поэтому он снимается. */
export function dressed(d: Doll, w: Wear, color = ''): Doll {
  const tone = toneOf(w), c = tint(w, color), on: Doll['wear'] = { ...d.wear, [w.slot]: c && !tone ? [w.id, c] : [w.id] };
  if (w.slot === 'bottom' && d.wear.bottom?.[0] !== w.id) delete on.full;
  return { ...d, ...(tone && c ? { [tone]: c } : {}), wear: on };
}

export const newHelper = (): Helper => ({ on: false, harvest: true, water: true, dig: true, sow: true, shoo: true, trees: true, animals: true, dishes: true, care: true, fert: false, crop: 'same', area: null, keep: 100, love: 1 });
/** За столько секунд работы без ласки любовь Ивана падает со 100% до нуля. */
const LOVE_SEC = 3600;

/** С этого уровня на грядки прилетают вороны и жабы: новичку хватает других забот. */
export const PEST_LEVEL = 5;
/** До этого уровня идёт обучение, и время бежит быстро: час роста проходит за минуту. С него время настоящее, 1 час = 1 час. */
export const REAL_LEVEL = 10;
const QUICK = 60;
export const speedAt = (level: number) => level < REAL_LEVEL ? QUICK : 1;
/** С этого уровня открыт завод, и столько монет Иван даёт на раскрутку. */
export const PLANT_LEVEL = 4, PLANT_GIFT = 400;
/** На сколько полуклеток вокруг себя пугало прогоняет ворон и жаб: три грядки. */
export const SCARE = 6;
type Spot = { cx: number; cy: number };
export const scares = (by: Spot, o: Spot) => Math.hypot(by.cx - o.cx, by.cy - o.cy) <= SCARE;
/** Ближайшее пугало, которое прикрывает это место. */
function scarer(f: Farm, o: Obj): Obj | undefined {
  let best: Obj | undefined, d = Infinity;
  for (const q of f.objs) if (q.id === 'scarecrow' && scares(q, o)) { const r = Math.hypot(q.cx - o.cx, q.cy - o.cy); if (r < d) { d = r; best = q; } }
  return best;
}

/** Раз в столько игровых часов пчёлы одного улья удобряют одну цветущую грядку. */
const POLLEN_HOURS = 1;
/** Чем пчела может помочь: грядка в цвету растёт и ещё не удобрена. */
const thirsty = (o: Obj) => o.growing && !o.fert && o.blooms;
/** Голос животного. Своего крика у улья нет, пчёлы жужжат. */
const voice = (id: string) => id === 'bee' ? 'bee' : 'animal_' + id;

export function newSave(now: number): Save {
  return {
    schema: SCHEMA, gold: D.START_GOLD, gems: D.START_DIAMONDS, level: 1, xp: 0, fuel: D.FUEL_MAX, fuel_t: 0, hours: 0, awards: {}, orders: [], inbox: [], wish: 'tree/orange', next_gift: 6, nb: {},
    pet_fed: -99, tut: 0, tut_base: 0, bonus_day: '', look: { girl: false, hair: [44, 36, 40], shirt: [60, 150, 160], pants: [50, 80, 150], hat: true },
    opts: { speed: speedAt(1), sound: true, music: true, nature: true, evening: true, guests: true, mute: [] }, stats: {}, items: {}, things: {}, recipes: [], tractors: [], time: now, farm: starter().dump(), helper: newHelper(), seed: '', seen: [], birds: {}, wardrobe: [], dyes: {}, outfits: [], games: { won: 0, best: {}, snake: { games: 0, ate: 0, best: {}, rules: CLASSIC, skin: 0 }, chess: noScore(), checkers: noScore(), xo: noScore(), day: '', paid: [], keys: [] },
  };
}

/** Приводит сохранение любой версии (в том числе старый save.json) к нынешнему виду. */
export function upgrade(d: Partial<Save>, now: number): Save {
  if (!d || typeof d !== 'object' || !d.farm || !Array.isArray(d.farm.objs) || typeof d.gold !== 'number') throw new Error('это не сохранение фермы');
  const n = newSave(now), out = { ...n, ...d, schema: SCHEMA } as Save;
  out.opts = { ...n.opts, ...d.opts }; delete (out.opts as { season?: string }).season;      // раньше время года выбирали в настройках
  if (!Array.isArray(out.opts.mute)) out.opts.mute = [];
  const { own, doll, ...look } = cleanLook(d.look), self = cleanDoll(d.look?.doll), list = (v: unknown): unknown[] => Array.isArray(v) ? v : [];
  out.look = self ? { ...look, own: own === true, doll: self, born: cleanLook({ ...(d.look!.born ?? d.look), own: false }) } : look;
  out.wardrobe = [...new Set(list(d.wardrobe))].filter((k): k is string => KEYS.has(k as string));       // вещи, которых в игре больше нет, из гардероба пропадают
  if (!out.awards || typeof out.awards !== 'object') out.awards = {};
  out.dyes = Object.fromEntries(Object.entries(d.dyes ?? {}).filter(([k, c]) => KEYS.has(k) && isHex(c)));
  if (self && !d.look!.born) for (const [s, v] of Object.entries(self.wear)) if (v?.[1]) out.dyes[`${s}/${v[0]}`] = v[1];       // раньше цвет запоминался, только когда вещь снимали: один раз переносим цвета того, что надето
  out.outfits = list(d.outfits).map(cleanDoll).filter(v => v !== undefined).slice(0, OUTFITS);
  out.helper = { ...n.helper, ...d.helper }; delete (out.helper as { sell?: boolean }).sell;
  if (!(out.helper.love >= 0 && out.helper.love <= 1)) out.helper.love = 1;
  if (!out.birds || typeof out.birds !== 'object' || Array.isArray(out.birds)) out.birds = {};
  const m = (d.games && typeof d.games === 'object' ? d.games : {}) as Partial<Save['games']> & { key?: string }, whole = (v: unknown) => typeof v === 'number' && v >= 0 && v < 1e9 ? Math.floor(v) : 0, text = (v: unknown) => typeof v === 'string' ? v.slice(0, 60) : '', score = (q?: Partial<Score>): Score => ({ won: whole(q?.won), drawn: whole(q?.drawn), lost: whole(q?.lost) });
  const z = (m.snake && typeof m.snake === 'object' ? m.snake : {}) as Partial<Crawls>;
  out.games = { won: whole(m.won), best: Object.fromEntries(Object.keys(BOARDS).filter(k => whole(m.best?.[k as Size])).map(k => [k, whole(m.best![k as Size])])), snake: { games: whole(z.games), ate: whole(z.ate), best: Object.fromEntries(Object.entries(z.best ?? {}).filter(([k, v]) => /^[sml][123][135][sto][0-9a-z]{1,6}$/.test(k) && whole(v)).map(([k, v]) => [k, whole(v)]).slice(-BESTS)), rules: cleanRules(z.rules), skin: whole(z.skin) % HUES }, chess: score(m.chess), checkers: score(m.checkers), xo: score(m.xo), day: text(m.day), paid: list(m.paid).map(whole).filter(Boolean).slice(0, WINS), keys: list(m.keys ?? [m.key]).map(text).filter(Boolean).slice(-RECALL) };
  const past = rebuilt(d.plant); if (past) { out.plant = past.plant; out.gold += past.gold; out.items = { ...out.items }; for (const [k, n] of Object.entries(past.items)) out.items[k] = (out.items[k] ?? 0) + n; } else if (d.plant) out.plant = cleanPlant(d.plant); else delete out.plant;
  out.time = typeof d.time === 'number' ? d.time : now;
  if (out.level < PEST_LEVEL) out.farm = { ...out.farm, objs: out.farm.objs.map(r => r[10] ? [...r.slice(0, 10), '', ...r.slice(11)] as typeof r : r) };
  const f = Farm.load(out.farm), { area } = out.helper;                         // заодно проверка, что ферма читается
  if (area) out.helper.area = area.filter(p => f.at(p[0], p[1])?.kind === 'plot'); if (!out.helper.area?.length) out.helper.area = null;      // раньше обводили и деревья, теперь это только грядки
  return out;
}

/** real - это настоящий игрок: ферма растёт с его скоростью, а пока его нет в игре (live), созревшее ждёт. */
export interface Visit { name: string; farm: Farm; level: number; st: NbState; real?: { speed: number; live: boolean } }
/** Ферма другого игрока, какой её прислал сервер. */
export interface Player { login: string; level: number; speed: number; farm: FarmDump; live: boolean }
/** Чем гость помогает на грядке. */
export type Aid = 'shoo' | 'water' | 'fert';
const AIDS = ['shoo', 'water', 'fert'] as const;
export const isAid = (a: unknown): a is Aid => AIDS.includes(a as Aid);
const bed = (o: Obj) => o.x * 1000 + o.y;
const needs = (o: Obj | undefined, act: Aid): o is Obj => !!o && (act === 'shoo' ? !!o.pest : o.growing && (act === 'water' ? o.wet <= 0 : !o.fert));
function aid(f: Farm, o: Obj, act: Aid) { if (act === 'shoo') o.pest = ''; else if (act === 'water') f.water(o); else f.fertilize(o); }

export class Game {
  s: Save;
  home: Farm;
  /** Завод работает всё время, даже когда игрок на ферме или в гостях. */
  works: Works | null = null;
  /** Завод этому игроку пока закрыт: его ещё доделывают. Так решает сервер. */
  shut = false;
  visit: Visit | null = null;
  dirty = 0;                                   // растёт при каждом изменении, по нему сохраняем
  on: (e: Ev) => void = () => {};
  /** Что изменилось дома, даже если сам игрок сейчас в гостях: это пересылают тем, кто пришёл к нему на ферму. */
  echo: ((e: Ev | { t: 'gone'; x: number; y: number }) => void) | null = null;
  rnd: () => number = Math.random;
  private pestT = 30;
  private scared = new Map<Obj, number>();     // кого заметило пугало и через сколько секунд прогонит
  private scareT = 0;
  private pollen = POLLEN_HOURS;
  private flight: { o: Obj; t: number } | null = null;                       // к какой грядке летит пчела и через сколько секунд сядет

  /** Какое сейчас число: по нему время года. */
  day: () => Date;
  private turn: string;                        // какой сезон был в прошлый раз

  constructor(s: Save, day = () => new Date()) {
    this.s = s; this.day = day; this.turn = this.season;
    this.home = Farm.load(s.farm);
    if (s.plant) this.works = new Works(s.plant, s);
    this.freshen();
    while (s.orders.length < 3) s.orders.push(this.makeOrder());
  }
  get season() { return seasonOf(this.day()); }
  /** Сажают ли это сейчас: у сезонных растений своё время года, остальные растут круглый год. */
  timely(crop: string) { const c = D.CROPS[crop]; return !!c && (!c.season || c.season === this.season); }
  /** Сезонные растения, которые игрок может посадить прямо сейчас. */
  get seasonal() { return Object.keys(D.CROPS).filter(k => D.CROPS[k].season && D.CROPS[k].lvl <= this.s.level && this.timely(k)); }
  dump(): Save { return { ...this.s, farm: this.home.dump(), ...(this.works ? { plant: this.works.dump() } : {}) }; }
  get farm() { return this.visit ? this.visit.farm : this.home; }

  // ------------------------------------------------------------ сообщения
  private touch() { this.dirty++; }
  private far = false;                         // дело идёт дома, а игрок в гостях
  /** Чего не видно и не слышно, пока игрок в гостях: дома Иван работает дальше, но на поле соседа этого быть не должно. */
  private emit(e: Ev) {
    const place = e.t === 'obj' || e.t === 'fx' || e.t === 'float' || e.t === 'gain' || e.t === 'coins' || e.t === 'sound' && e.x !== undefined;
    if (place && this.far === !!this.visit) this.echo?.(e);
    if (!place || !this.far) this.on(e);
  }
  /** Делает что-то дома, даже если игрок в гостях. */
  private athome<T>(fn: () => T): T { const was = this.far; this.far = !!this.visit; try { return fn(); } finally { this.far = was; } }
  toast(msg: string, bad = false) { this.emit({ t: 'toast', msg, bad }); }
  fail(msg: string): false { this.toast(msg, true); this.sound('error'); return false; }
  sound(id: string, x?: number, y?: number) { this.emit({ t: 'sound', id, x, y }); }
  private float(x: number, y: number, text: string, kind: 'gold' | 'xp' | 'item' | 'gem' | 'love' | 'fuel') { this.emit({ t: 'float', x, y, text, kind }); }
  private changed(o: Obj, how: 'add' | 'change' | 'remove' = 'change') { this.emit({ t: 'obj', o, how }); }
  private int(a: number, b: number) { return a + Math.floor(this.rnd() * (b - a + 1)); }
  private pick<T>(a: readonly T[]): T { return a[Math.floor(this.rnd() * a.length)]; }

  // ------------------------------------------------------------ деньги, опыт, счётчики
  count(key: string, n = 1) {
    const s = this.s;
    s.stats[key] = (s.stats[key] || 0) + n;
    this.touch();
    if (s.tut < D.TUTORIAL.length) {
      const [, k, need, gold] = D.TUTORIAL[s.tut];
      if ((s.stats[k] || 0) - s.tut_base >= need) {
        s.tut++;
        s.gold += gold;
        this.sound('quest');
        this.toast(`Задание выполнено! +${gold} монет`);
        if (s.tut < D.TUTORIAL.length) s.tut_base = s.stats[D.TUTORIAL[s.tut][1]] || 0;
        this.emit({ t: 'tut', done: s.tut });
        this.emit({ t: 'money' });
      }
    }
    for (const [id, [name, , tiers]] of Object.entries(D.AWARDS)) {
      const got = s.awards[id] || 0;
      if (got < tiers.length && (s.stats[id] || 0) >= tiers[got]) {
        s.awards[id] = got + 1;
        s.gems += .5 * (got + 1);
        this.toast(`Награда «${name}»! +${dia(.5 * (got + 1))} ${got === 1 ? 'бриллиант' : 'бриллианта'}`);
        this.sound('award');
        this.emit({ t: 'award', id, tier: got + 1 });
        const gift = prizeOf(id, got + 1);
        if (gift) this.toast(`В гардеробе новая вещь: «${gift.name}»`);
      }
    }
  }
  addXp(n: number) {
    const s = this.s;
    s.xp += n;
    this.touch();
    while (s.xp >= xpNeed(s.level)) {
      s.xp -= xpNeed(s.level);
      s.level++;
      s.opts.speed = speedAt(s.level);
      s.gems += 1;
      s.gold += 50 * s.level;
      this.emit({ t: 'level', level: s.level });
      this.sound('level');
    }
    this.emit({ t: 'money' });
  }
  /** Денег не хватило. */
  short(gems = false): false { if (!gems) this.broke(); return this.fail(gems ? 'Не хватает бриллиантов' : 'Не хватает монет'); }
  /** Монет нет, а на складе лежит урожай: в первый раз Иван подскажет, что его можно продать. */
  private broke() {
    const s = this.s;
    if (s.seen.includes('sell') || !Object.values(s.items).some(n => n > 0)) return;
    s.seen.push('sell'); this.touch(); this.emit({ t: 'advice', id: 'sell' });
  }
  /** Нажали на птицу. true - такой в альбоме ещё не было. */
  meet(id: string): boolean {
    const { birds } = this.s, first = !birds[id];
    birds[id] = (birds[id] || 0) + 1; this.touch();
    return first;
  }
  /** Рядом села птица, а альбом пуст: Иван один раз расскажет, что её можно записать. */
  bird() {
    const s = this.s;
    if (this.visit || s.tut < D.TUTORIAL.length || s.seen.includes('bird') || Object.keys(s.birds).length) return;
    s.seen.push('bird'); this.touch(); this.emit({ t: 'advice', id: 'bird' });
  }
  earn(n: number) { this.s.gold += n; this.count('earned', n); this.emit({ t: 'money' }); }
  pay(cost: number, gems = false): boolean {
    const s = this.s;
    if (gems) {
      if (s.gems + 1e-9 < cost) return this.short(true);
      s.gems -= cost;
    } else {
      if (s.gold < cost) return this.short();
      s.gold -= cost;
    }
    this.touch();
    this.emit({ t: 'money' });
    return true;
  }
  /** Начался сезон, и есть что посадить: Иван один раз об этом расскажет. */
  seasonNews() {
    const s = this.s, d = this.day(), key = `season/${this.season}/${d.getFullYear() - (d.getMonth() < 2 ? 1 : 0)}`;      // январь и февраль - та же зима, что и декабрь
    if (this.visit || s.tut < D.TUTORIAL.length || s.seen.includes(key) || !this.seasonal.length) return;
    s.seen = [...s.seen.filter(k => !k.startsWith('season/')), key]; this.touch(); this.emit({ t: 'advice', id: 'season' });
  }
  /** Завод уже можно открыть, а игрок о нём не знает: Иван один раз расскажет. */
  plantNews() {
    const s = this.s;
    if (this.visit || this.works || !this.canWork || s.tut < D.TUTORIAL.length || s.seen.includes('works') || s.seen.includes('plant')) return;
    s.seen.push('plant'); this.touch(); this.emit({ t: 'advice', id: 'works' });
  }
  /** Совет не успели показать: расскажем в другой раз. */
  unsaid(id: string) { this.s.seen = this.s.seen.filter(k => id === 'season' ? !k.startsWith('season/') : k !== (id === 'works' ? 'plant' : id)); this.touch(); }
  makeOrder(): Order {
    const s = this.s, lvl = s.level, pool = Object.keys(D.CROPS).filter(k => D.CROPS[k].lvl <= lvl && !D.CROPS[k].season).sort((a, b) => D.CROPS[a].lvl - D.CROPS[b].lvl);      // чаще просят то, что открылось недавно
    const now = s.tut < D.TUTORIAL.length || daysLeft(this.day()) < 4 ? [] : this.seasonal;                            // сезонное просят, пока его ещё успеют посадить
    const crop = now.length && this.rnd() < .25 ? this.pick(now) : this.pick(this.rnd() < .7 ? pool.slice(-8) : pool), n = this.int(3, 6 + Math.min(12, Math.floor(lvl / 2))), c = D.CROPS[crop];
    return { who: this.pick(D.NEIGHBOURS), item: crop, n, gold: Math.trunc(c.income * n * 1.5) + 10, xp: n * 2 + lvl * 2, gems: this.rnd() < .15 ? .5 : 0 };
  }

  /** Сезон кончился: чего уже не посадить и не собрать, того соседи больше не просят. */
  private freshen() {
    const { s, home } = this, have = (k: string) => (s.items[k] || 0) + home.objs.filter(o => o.kind === 'plot' && o.id === k && !o.withered).length;
    s.orders.forEach((o, i) => { if (!this.timely(o.item) && have(o.item) < o.n) { s.orders[i] = this.makeOrder(); this.touch(); } });
  }

  // ------------------------------------------------------------ действия на ферме
  /** Можно ли сделать act с объектом o (или пустой клеткой x, y). */
  can(act: Act, o: Obj | undefined, x: number, y: number, farm = this.farm): boolean {
    if (act === 'dig') return !o ? farm.free(x, y, 2, 2) : o.kind === 'plot' && (o.state === 'used' || o.withered);
    if (!o) return false;
    switch (act) {
      case 'sow': return o.kind === 'plot' && o.state === 'dug';
      case 'water': return o.growing && o.wet <= 0;
      case 'fert': return o.growing && !o.fert;
      case 'harvest': return o.kind === 'plot' && o.ready;
      case 'cut': return o.kind === 'plot' && o.state === 'crop' && !o.ready;
      case 'collect': return (o.kind === 'tree' || o.kind === 'animal' || o.kind === 'build') && o.ready;
      case 'care': return (o.kind === 'tree' || o.kind === 'animal') && !o.ready && !o.cared;
      case 'shoo': return !!o.pest;
    }
  }
  /** Что сделает рука. */
  smart(o: Obj | undefined): Act | null {
    if (!o) return null;
    for (const a of ['shoo', 'harvest', 'collect', 'water', 'care'] as const) if (this.can(a, o, o.x, o.y)) return a;
    return this.can('dig', o, o.x, o.y) ? 'dig' : null;
  }

  /** Делает дело. home - работа на своей ферме, даже если игрок сейчас в гостях (Помощник и трактор). */
  perform(act: Act, x: number, y: number, arg?: string | null, home = false): boolean {
    return home ? this.athome(() => this.work(act, x, y, arg, home)) : this.work(act, x, y, arg, home);
  }
  private work(act: Act, x: number, y: number, arg: string | null | undefined, home: boolean): boolean {
    const farm = home ? this.home : this.farm, o = farm.at(x, y);
    if (!this.can(act, o, x, y, farm)) return false;
    if (act === 'sow' && !(arg && D.CROPS[arg])) return false;
    if (act === 'sow' && !this.timely(arg!)) return this.fail(`${D.CROPS[arg!].name}: сажают только ${SAY[D.CROPS[arg!].season!].when}`);
    const cx = o ? o.cx : x + 1, cy = o ? o.cy : y + 1;
    if (this.visit && !home) return this.helpNeighbour(act, o!, cx, cy);
    const s = this.s;
    this.touch();
    if (act === 'dig') {
      if (!this.pay(D.DIG_COST)) return false;
      if (o) { o.state = 'dug'; o.id = ''; o.age = 0; o.wet = 0; o.fert = false; o.pest = ''; this.changed(o); } else this.changed(farm.plot(x, y), 'add');
      this.emit({ t: 'fx', kind: 'dig', x: cx, y: cy });
      this.sound('dig', cx, cy);
      this.float(cx, cy, `−${D.DIG_COST}`, 'gold');
      this.addXp(1);
    } else if (act === 'sow') {
      const c = D.CROPS[arg!];
      if (!this.pay(c.cost)) return false;
      Object.assign(o!, { state: 'crop', id: arg!, prev: arg!, age: 0, wet: 0, fert: false });
      this.changed(o!);
      this.emit({ t: 'fx', kind: 'sow', x: cx, y: cy });
      this.sound('sow', cx, cy);
      this.float(cx, cy, `−${c.cost}`, 'gold');
      this.addXp(1);
    } else if (act === 'water') {
      farm.water(o!);
      this.changed(o!);
      this.emit({ t: 'fx', kind: 'water', x: cx, y: cy });
      this.sound('water', cx, cy);
      this.float(cx, cy, '+1 опыт', 'xp');
      this.addXp(1);
    } else if (act === 'fert') {
      if (!this.pay(D.FERT_COST)) return false;
      farm.fertilize(o!);
      this.changed(o!);
      this.emit({ t: 'fx', kind: 'fert', x: cx, y: cy });
      this.sound('sow', cx, cy);
      this.addXp(1);
    } else if (act === 'harvest') {
      const id = o!.id, c = D.CROPS[id];
      s.items[id] = (s.items[id] || 0) + 1;
      this.emit({ t: 'gain', item: id, x: cx, y: cy });
      this.float(cx, cy, `+${c.xp} опыт`, 'xp');
      this.emit({ t: 'fx', kind: 'harvest', x: cx, y: cy, id });
      Object.assign(o!, { state: 'used', id: '', prev: id, age: 0, wet: 0, fert: false });
      this.changed(o!);
      this.sound('pick', cx, cy);
      this.addXp(c.xp);
    } else if (act === 'cut') {                                                // срезали: земля снова готова под семена, только засохшее оставляет старую
      Object.assign(o!, { state: o!.withered ? 'used' : 'dug', id: '', prev: '', age: 0, wet: 0, fert: false, pest: '' });      // prev пуст, чтобы Иван не посадил тут же то, что срезали
      this.emit({ t: 'fx', kind: 'harvest', x: cx, y: cy });
      this.changed(o!);
      this.sound('pick', cx, cy);
    } else if (act === 'collect') {
      let item: string, xp: number;
      if (o!.kind === 'build') {
        xp = D.RECIPES[o!.state].xp;
        item = '$' + o!.state;
        o!.state = '';
        this.count('cook');
      } else {
        item = (o!.kind === 'tree' ? '#' : '@') + o!.id;
        xp = Math.max(2, Math.floor(info(o!.kind, o!.id).income! / 15));
        o!.cared = false;
        this.count('collect');
      }
      o!.age = 0;
      s.items[item] = (s.items[item] || 0) + 1;
      this.emit({ t: 'gain', item, x: cx, y: cy });
      this.float(cx, cy, `+${xp} опыт`, 'xp');
      this.emit({ t: 'fx', kind: 'collect', x: cx, y: cy, id: o!.id });
      this.changed(o!);
      this.sound(o!.kind === 'tree' ? 'fruit' : 'pick', cx, cy);
      if (o!.kind === 'animal') this.sound(voice(o!.id), cx, cy);
      this.addXp(xp);
      return true;
    } else if (act === 'care') {
      o!.cared = true;
      o!.age = Math.min(o!.hours, o!.age + o!.hours * .1);
      this.changed(o!);
      this.emit({ t: 'fx', kind: o!.kind === 'tree' ? 'water' : 'love', x: cx, y: cy, id: o!.id });
      this.float(cx, cy, o!.id === 'bee' ? 'Ж-ж-ж! +1 опыт' : 'Спасибо! +1 опыт', 'love');
      this.sound(o!.kind === 'tree' ? 'water' : 'stroke', cx, cy);
      if (o!.kind === 'animal') this.sound(voice(o!.id), cx, cy);
      this.addXp(1);
    } else if (act === 'shoo') {
      const pest = o!.pest;
      o!.pest = '';
      this.emit({ t: 'fx', kind: 'shoo', x: cx, y: cy, id: pest });
      this.changed(o!);
      this.float(cx, cy, 'Кыш! +2', 'gold');
      this.sound('shoo', cx, cy);
      this.sound(pest, cx, cy);
      this.earn(2);
      this.addXp(1);
      return true;
    }
    this.count(act);
    return true;
  }

  // ------------------------------------------------------------ соседи
  nbState(name: string): NbState {
    const { nb } = this.s, q = nb[name];
    if (!q || this.s.hours - q.t >= 24 || !Array.isArray(q.water) || !Array.isArray(q.fert)) nb[name] = { t: this.s.hours, shoo: 3, water: [], fert: [], pet: 1, left: 1 };
    return nb[name];
  }
  /** Все ли дела у соседа сделаны, и через сколько игровых часов можно прийти снова. */
  nbDone(name: string): number {
    const s = this.s.nb[name];
    return s && this.s.hours - s.t < 24 && s.left === 0 ? 24 - this.s.hours + s.t : 0;
  }
  goVisit(name: string) {
    const farm = neighbourFarm(name, this.s.level), st = this.nbState(name);
    for (const o of farm.objs) if (o.growing) { if (st.water.includes(bed(o))) farm.water(o); if (st.fert.includes(bed(o))) farm.fertilize(o); }
    const all = farm.objs.filter(o => o.kind === 'plot'), open = all.filter(o => !scarer(farm, o)), plots = open.length < st.shoo ? all : open;
    for (let i = 0; i < Math.min(st.shoo, plots.length); i++) {
      const j = i + Math.floor(this.rnd() * (plots.length - i));
      [plots[i], plots[j]] = [plots[j], plots[i]];
      plots[i].pest = this.pick(['crow', 'toad']);
    }
    this.visit = { name, farm, level: neighbourLevel(name, this.s.level), st };
    this.touch();
  }
  /** В гости к настоящему игроку. Отметки о помощи ему свои, чтобы не спутать с соседом, которого зовут так же. */
  goPlayer(p: Player) {
    this.visit = { name: p.login, farm: Farm.load(p.farm), level: p.level, st: this.nbState('@' + p.login), real: { speed: p.speed, live: p.live } };
    this.touch();
  }
  /** Гость помог на моей ферме. */
  helped(act: Aid, x: number, y: number): boolean {
    const o = this.home.at(x, y);
    if (!needs(o, act)) return false;
    this.athome(() => {
      const pest = o.pest;
      aid(this.home, o, act); this.changed(o);
      this.emit({ t: 'fx', kind: act, x: o.cx, y: o.cy, id: pest });
      this.sound({ shoo: 'shoo', water: 'water', fert: 'sow' }[act], o.cx, o.cy);
    });
    this.touch();
    return true;
  }
  goHome() { this.visit = null; }
  visitAct(o: Obj | undefined): Act | null {
    for (const a of AIDS) if (o && this.can(a, o, o.x, o.y)) return a;
    return null;
  }
  /** Сколько дел в гостях ещё есть. Помогать можно сколько угодно, лишь бы грядкам это было нужно. */
  todo(): Record<Aid | 'pet', number> {
    const n = { shoo: 0, water: 0, fert: 0, pet: this.visit?.st.pet ?? 0 };
    for (const o of this.visit?.farm.objs ?? []) for (const a of AIDS) if (needs(o, a)) n[a]++;
    return n;
  }
  private tally() { const v = this.visit; if (v && !v.real) v.st.left = Object.values(this.todo()).reduce((a, b) => a + b); }
  private helpNeighbour(act: Act, o: Obj, cx: number, cy: number): boolean {
    const v = this.visit!;
    if (!isAid(act)) return false;
    if (!v.real) { if (act === 'shoo') v.st.shoo = Math.max(0, v.st.shoo - 1); else v.st[act].push(bed(o)); }
    this.emit({ t: 'fx', kind: act, x: cx, y: cy, id: o.pest });
    if (act === 'shoo') this.sound(o.pest, cx, cy);
    aid(v.farm, o, act);
    if (v.real) this.emit({ t: 'help', act, x: o.x, y: o.y });
    this.changed(o);
    this.sound({ shoo: 'shoo', water: 'water', fert: 'sow' }[act], cx, cy);
    this.helpReward(cx, cy, 5); this.tally();
    return true;
  }
  private helpReward(cx: number, cy: number, gold: number) {
    this.s.fuel = Math.min(D.FUEL_MAX, this.s.fuel + 3);
    this.emit({ t: 'coins', n: gold, x: cx, y: cy });
    this.float(cx, cy, `+${gold} монет`, 'gold');
    this.float(cx, cy, '+3 топлива', 'fuel');
    this.earn(gold);
    this.count('help');
    this.addXp(2);
  }
  /** Можно ли покормить питомца (своего или соседского). */
  get petHungry() { return this.visit ? !!this.visit.st.pet : this.s.hours - this.s.pet_fed >= 24; }
  clickPet(x: number, y: number) {
    const s = this.s;
    if (this.visit) {
      if (this.visit.st.pet) { this.visit.st.pet = 0; this.helpReward(x, y, 10); this.tally(); this.sound('pet_happy', x, y); }
      this.float(x, y, 'Мур-р!', 'love');
    } else if (s.hours - s.pet_fed >= 24) {
      if (!this.pay(10)) return;
      s.pet_fed = s.hours;
      const n = this.int(20, 60) + s.level * 2;
      this.earn(n);
      this.emit({ t: 'coins', n, x, y });
      this.float(x, y, `Кукусик сыт и нашёл ${n} ${plural(n, 'монету', 'монеты', 'монет')}!`, 'gold');
      this.addXp(3);
      this.sound('pet_happy', x, y);
    } else this.float(x, y, 'Мур-р!', 'love');
    this.sound('purr', x, y);
  }

  /** Погладить Ивана: любовь растёт, а вместе с ней и скорость работы. */
  petIvan(x: number, y: number) {
    const h = this.s.helper, full = h.love >= .995;
    h.love = Math.min(1, h.love + .1);
    this.float(x, y, full ? this.pick(['Мур!', 'Приятно!', 'Спасибо, друг!']) : `Любовь ${Math.round(h.love * 100)}%`, 'love');
    this.sound('stroke', x, y);
    this.touch();
  }
  /** Занят ли Иван делом прямо сейчас: любовь убывает только за работой. */
  ivanBusy = false;
  /** С какой скоростью Иван работает: при полной любви в полную силу, на нуле в десять раз медленнее. */
  get ivanPace() { return .1 + .9 * this.s.helper.love; }

  /** Иван сказал, что обучение позади: больше ему об этом говорить не нужно, и задания новичка закрыты. */
  graduate() { this.s.seen.push('real'); this.s.tut = Math.max(this.s.tut, D.TUTORIAL.length); this.touch(); }

  // ------------------------------------------------------------ завод
  get canWork() { return !this.shut && (!!this.works || this.s.level >= PLANT_LEVEL); }
  /** Первый раз на заводе: там уже стоит работающая линия, а Иван даёт монет на сырьё. */
  openPlant(): Works | null {
    if (this.works || !this.canWork) return this.works;
    this.s.plant = newPlant(); this.works = new Works(this.s.plant, this.s);
    this.s.gold += PLANT_GIFT; this.touch(); this.emit({ t: 'money' });
    return this.works;
  }
  /** Отдать заказ со склада. */
  deliverDeal(n: number): Deal | null {
    const d = this.works?.deliver(n);
    if (!d) return null;
    this.sound('sell'); this.earn(d.gold); this.addXp(d.xp);
    return d;
  }

  // ------------------------------------------------------------ время
  /** Прошло dt настоящих секунд при открытой игре. */
  update(dt: number) {
    this.works?.run(dt);
    const v = this.visit;
    if (v?.real) v.farm.advance(dt / 3600 * v.real.speed, !v.real.live);
    this.pour.here = v && this.rain.here ? this.pour.here + dt : 0;
    if (v && this.rain.here) this.soak(v.farm, this.pour.here);
    this.athome(() => { this.live(dt); this.wet(dt); });
    if (this.season !== this.turn) { this.turn = this.season; this.touch(); }
    this.freshen();
  }
  /** Идёт ли дождь там, где игрок сейчас, и на его ферме. Погоду знает картинка, она и говорит об этом правилам. */
  rain = { here: false, home: false };
  private pour = { here: 0, home: 0 };           // сколько секунд уже льёт
  private rained = false;
  /** Дождь сам поливает всё, что растёт: не разом, а каждую грядку в свою секунду. */
  private soak(f: Farm, t: number): number {
    let n = 0;
    for (const o of f.objs) if (o.growing && o.wet <= 0 && t > (o.x * 7 + o.y * 11) % 17 / 3) { f.water(o); this.changed(o); n++; }
    return n;
  }
  private wet(dt: number) {
    if (!this.rain.home) { this.pour.home = 0; this.rained = false; return; }
    if (!this.soak(this.home, this.pour.home += dt)) return;
    this.touch();
    if (!this.rained && !this.visit) this.toast('Пошёл дождь, он сам польёт грядки');
    this.rained = true;
  }
  private live(dt: number) {
    const s = this.s, dh = dt / 3600 * s.opts.speed;
    s.hours += dh;
    this.home.advance(dh);
    s.fuel_t += dt;
    if (s.fuel_t >= D.FUEL_REGEN_SEC) { s.fuel_t = 0; if (s.fuel < D.FUEL_MAX) { s.fuel++; this.emit({ t: 'money' }); } }
    if (s.hours >= s.next_gift) {
      s.next_gift = s.hours + 12;
      if (s.inbox.length < 6) {
        const pool = D.GIFTS.filter(([k, i]) => info(k, i).lvl <= s.level).map(g => g.join('/'));
        const g = pool.includes(s.wish) && this.rnd() < .6 ? s.wish : this.pick(pool);
        s.inbox.push([g, this.pick(D.NEIGHBOURS.slice(0, neighbourCount(s.level)))]);
        this.sound('notify');
        this.touch();
        this.emit({ t: 'money' });
      }
    }
    this.pestT -= dt;
    if (this.pestT < 0) {
      this.pestT = 25 + this.rnd() * 35;
      const plots = s.level < PEST_LEVEL ? [] : this.home.objs.filter(o => o.growing);
      if (plots.length >= 4 && plots.filter(o => o.pest).length < 3) {
        const o = this.pick(plots);
        o.pest = this.pick(['crow', 'toad']);
        if (scarer(this.home, o)) this.scared.set(o, 2 + this.rnd());          // даём долететь: так видно, что пугало работает
        else if (!this.visit && !s.seen.includes('pest')) { s.seen.push('pest'); this.emit({ t: 'advice', id: 'pest' }); }
        this.changed(o);
        this.touch();
      }
    }
    this.scare(dt);
    this.bees(dt, dh);
    if (s.gold < D.DIG_COST * 2) this.broke();
    if (s.level > 1 && !s.seen.includes('bee')) {                              // первый улей дарит Иван
      s.seen.push('bee'); s.inbox.push(['animal/bee', 'Иван']);
      this.toast('Иван подарил тебе улей! Он в подарках'); this.sound('notify'); this.touch(); this.emit({ t: 'money' });
    }
    const h = s.helper;
    if (h.on && this.ivanBusy) h.love = Math.max(0, h.love - dt / LOVE_SEC);
  }
  /** Пчёлы сами удобряют грядки в цвету, по одной. */
  private bees(dt: number, dh: number) {
    const f = this.home;
    if (this.flight) {
      const { o } = this.flight;
      if ((this.flight.t -= dt) > 0) return;
      this.flight = null;
      if (f.at(o.x, o.y) !== o || !thirsty(o)) return;
      f.fertilize(o); if (o.ready) o.pest = ''; this.touch(); this.changed(o);          // созрело - ворона улетает, как всегда
      this.emit({ t: 'fx', kind: 'pollen', x: o.cx, y: o.cy });
      this.float(o.cx, o.cy, 'Удобрено', 'item');
      return;
    }
    if (!f.hives || (this.pollen -= dh * f.hives) > 0) return;
    this.pollen = POLLEN_HOURS;
    const list = f.objs.filter(thirsty);
    if (!list.length) return;
    const o = this.pick(list);
    this.flight = { o, t: 4 };
    this.emit({ t: 'fx', kind: 'bee', x: o.cx, y: o.cy });
  }
  /** Пугало замечает ворон и жаб рядом с собой и прогоняет их. */
  private scare(dt: number) {
    const f = this.home;
    for (const [o, t] of this.scared) {
      if (t > dt && o.pest) { this.scared.set(o, t - dt); continue; }
      this.scared.delete(o);
      const by = o.pest && f.at(o.x, o.y) === o && scarer(f, o), pest = o.pest;
      if (!by) continue;
      o.pest = ''; this.touch(); this.changed(o);
      this.emit({ t: 'fx', kind: 'scare', x: by.cx, y: by.cy, id: pest });
      this.float(by.cx, by.cy, 'Кыш!', 'item');
      this.sound('shoo', by.cx, by.cy); this.sound(pest, o.cx, o.cy);
    }
    if ((this.scareT -= dt) > 0) return;
    this.scareT = .5;
    for (const o of f.objs) if (o.pest && !this.scared.has(o) && scarer(f, o)) this.scared.set(o, .5 + this.rnd() * .7);
  }

  /** Время, которое прошло мимо игры: вкладка спала или компьютер засыпал. Ферма растёт так же, как при закрытой игре. */
  skip(sec: number) {
    const s = this.s, t = s.fuel_t + sec;
    this.athome(() => { for (const o of passed(s, this.home, sec)) this.changed(o); });
    this.works?.away(sec);
    s.fuel = Math.min(D.FUEL_MAX, s.fuel + Math.floor(t / D.FUEL_REGEN_SEC)); s.fuel_t = t % D.FUEL_REGEN_SEC;
    this.touch(); this.emit({ t: 'money' });
  }

  // ------------------------------------------------------------ покупки и расстановка
  /** Ставит предмет. source: shop - купить, store - взять со склада. */
  place(kind: Thing, id: string, x: number, y: number, rot: number, source: 'shop' | 'store'): Obj | null {
    const i = info(kind, id), key = `${kind}/${id}`, [w, h] = turned(i.size, rot);
    if (!this.home.free(x, y, w, h)) { this.fail('Сюда не поставить'); return null; }
    if (source === 'store') {
      if (!((this.s.things[key] || 0) > 0)) return null;
      this.s.things[key]--;
      this.touch();
    } else {
      if (!this.pay(i.cost, !!i.dia)) return null;
      this.float(x + w / 2, y + h / 2, `−${i.cost}`, i.dia ? 'gem' : 'gold');
      this.addXp(i.xp);
    }
    const o = this.home.place(kind, id, x, y, rot);
    this.changed(o, 'add');
    this.emit({ t: 'fx', kind: 'place', x: o.cx, y: o.cy });
    this.sound('place', o.cx, o.cy);
    if (kind === 'animal') this.sound(voice(id), o.cx, o.cy);
    this.count(kind);
    return o;
  }
  move(o: Obj, x: number, y: number, rot: number): boolean {
    const turn = (rot - o.rot) % 2 !== 0, w = turn ? o.h : o.w, h = turn ? o.w : o.h;
    if (!this.home.free(x, y, w, h, o)) return this.fail('Сюда не поставить');
    this.home.remove(o); this.echo?.({ t: 'gone', x: o.x, y: o.y });
    this.assigned(o, x, y);
    Object.assign(o, { x, y, w, h, rot });
    this.home.add(o);
    this.changed(o);
    this.emit({ t: 'fx', kind: 'place', x: o.cx, y: o.cy });
    this.sound('place', o.cx, o.cy);
    this.touch();
    return true;
  }
  /** Предмет, отданный Ивану, переехал в x, y или убран: список его грядок меняется вместе с ним. */
  private assigned(o: Obj, x?: number, y?: number) {
    const h = this.s.helper, i = h.area ? h.area.findIndex(p => p[0] === o.x && p[1] === o.y) : -1;
    if (i < 0) return;
    if (x !== undefined && y !== undefined) h.area![i] = [x, y];
    else { h.area!.splice(i, 1); if (!h.area!.length) { h.area = null; if (h.on) this.toast('Выбранных грядок больше нет, Иван помогает по всей ферме'); } }
  }
  /** Убирает предмет на склад, а пустую грядку закапывает. */
  removeObj(o: Obj): boolean {
    if (o.kind === 'plot') {
      if (o.state === 'crop' && !o.withered) return this.fail('Тут что-то растёт, сначала собери урожай');
      this.home.remove(o);
    } else if (o.kind === 'build' && o.state) return this.fail('Сначала дождись окончания работы');
    else {
      if (o.ready) this.perform('collect', o.x, o.y, null, true);
      this.home.remove(o);
      const key = `${o.kind}/${o.id}`;
      this.s.things[key] = (this.s.things[key] || 0) + 1;
      this.toast('Убрано на склад');
    }
    this.assigned(o);
    this.changed(o, 'remove');
    this.emit({ t: 'fx', kind: 'dig', x: o.cx, y: o.cy });
    this.sound('remove', o.cx, o.cy);
    this.touch();
    return true;
  }
  /** Сколько дадут на складе фермы. */
  worth(item: string, n: number): number { return item[0] !== '%' ? lotPrice(item, n) : this.works?.resale(IDS.get(item)!, n) ?? 0; }
  sell(item: string, n: number) {
    n = Math.min(n, this.s.items[item] || 0); const gold = n > 0 ? this.worth(item, n) : 0;
    if (!gold) return;
    if (item[0] === '%') this.works!.resell(IDS.get(item)!, n); this.s.items[item] -= n; this.freshen();
    this.earn(gold);
    this.count('sold', n);
  }
  thingPrice(key: string): number { const [k, id] = key.split('/'), i = info(k, id); return i.dia ? 0 : Math.trunc(i.cost * .3); }
  sellThing(key: string) {
    const p = this.thingPrice(key);
    if (!p || !((this.s.things[key] || 0) > 0)) return;
    this.s.things[key]--;
    this.earn(p);
  }
  buyTractor(k: string): boolean {
    if (this.s.tractors.includes(k) || this.s.level < D.TRACTORS[k].lvl || !this.pay(D.TRACTORS[k].cost)) return false;
    this.s.tractors.push(k);
    this.sound('buy');
    return true;
  }
  buyFuel(): boolean {
    if (this.s.fuel >= D.FUEL_MAX || !this.pay(D.FUEL_CAN.cost)) return false;
    this.s.fuel = Math.min(D.FUEL_MAX, this.s.fuel + D.FUEL_CAN.amount);
    this.sound('buy');
    this.emit({ t: 'money' });
    return true;
  }
  /** Расширение участка: how - gold, gems или neighbours. */
  expand(size: number, how: 'gold' | 'gems' | 'neighbours'): boolean {
    const e = D.EXPAND[size];
    if (!e || size !== this.home.size + 2) return false;
    const [gold, gems, nb] = e;
    if (how === 'neighbours') { if (!nb || neighbourCount(this.s.level) < nb) return this.fail('Пока мало соседей'); }
    else if (how === 'gold') { if (!gold || !this.pay(gold)) return false; }
    else if (!gems || !this.pay(gems, true)) return false;
    this.home.size = size;
    this.sound('level');
    this.toast(`Участок расширен до ${size}×${size}!`);
    this.emit({ t: 'size' });
    this.touch();
    return true;
  }
  bonusSum() { return 50 + 20 * this.s.level; }
  /** Награда за мини-игру: монеты дают за лучшие победы дня. Если за них уже заплатили, за победу дороже дают разницу: быстрая лёгкая партия не отнимает монет у трудной. Возвращает, сколько дали. */
  private purse(gold: number, day: string): number {
    const m = this.s.games;
    if (m.day !== day) { m.day = day; m.paid = []; }
    const least = m.paid.length < WINS ? 0 : Math.min(...m.paid), more = gold - least;
    if (more <= 0) return 0;
    if (least) m.paid.splice(m.paid.indexOf(least), 1);
    m.paid.push(gold); this.earn(more); this.sound('coin');
    return more;
  }
  /** Игру key уже засчитали. Если нет, запоминает её. */
  private counted(key: string): boolean { const { keys } = this.s.games; if (keys.includes(key)) return true; keys.push(key); if (keys.length > RECALL) keys.shift(); return false; }
  /** Победа в сапёре. key - которая это игра: за одну дважды не платят, даже если страницу перезагрузили. duo - играли вдвоём. null - эту победу уже засчитали. */
  wonGame(key: string, size: Size, sec: number, duo: boolean, day: string): { gold: number; best: boolean } | null {
    const m = this.s.games, was = m.best[size];
    if (this.counted(key)) return null;
    m.won++; if (was === undefined || sec < was) m.best[size] = sec;
    this.touch();
    return { gold: this.purse(BOARDS[size].gold * (duo ? 2 : 1), day), best: was !== undefined && sec < was };
  }
  /** Какие правила и цвет змейки выбрали: в следующий раз они уже стоят. */
  crawling(rules: Rules, skin: number) { Object.assign(this.s.games.snake, { rules, skin }); this.touch(); }
  /** Змейка доползла. code - имя набора правил: рекорд у каждого свой, без него не считается. key пустой у одиночной игры: её засчитывает сама страница, и ровно один раз. null - эту игру уже засчитали. */
  crawled(key: string, score: number, gold: number, code: string, day: string): { gold: number; best: boolean; was: number } | null {
    if (key && this.counted(key)) return null;
    const m = this.s.games.snake, was = m.best[code] ?? 0;
    m.games++; m.ate += score;
    if (code && score > was) { delete m.best[code]; m.best[code] = score; const old = Object.keys(m.best); if (old.length > BESTS) delete m.best[old[0]]; }
    this.touch();
    return { gold: gold > 0 ? this.purse(gold, day) : 0, best: !!code && was > 0 && score > was, was };
  }
  /** Партия окончена: шахматы, шашки или крестики-нолики. score: 1 - победа, 0 - ничья, -1 - поражение, gold - сколько монет за неё полагается. null - эту партию уже засчитали. */
  played(game: 'chess' | 'checkers' | 'xo', key: string, score: number, gold: number, day: string): { gold: number } | null {
    const m = this.s.games;
    if (this.counted(key)) return null;
    m[game][score > 0 ? 'won' : score < 0 ? 'lost' : 'drawn']++;
    this.touch();
    return { gold: this.purse(gold, day) };
  }
  takeBonus(day: string): boolean {
    if (this.s.bonus_day === day) return false;
    this.s.bonus_day = day;
    this.earn(this.bonusSum());
    this.sound('coin');
    return true;
  }
  exchange(gems: number, gold: number): boolean {
    if (!this.pay(gems, true)) return false;
    this.s.gold += gold;
    this.sound('coin');
    this.emit({ t: 'money' });
    return true;
  }
  deliver(n: number): boolean {
    const o = this.s.orders[n];
    if ((this.s.items[o.item] || 0) < o.n) return false;
    this.s.items[o.item] -= o.n;
    this.s.orders[n] = this.makeOrder(); this.freshen();                          // другой сосед мог просить то же самое, а нового уже не вырастить
    this.s.gems += o.gems;
    this.sound('sell');
    this.earn(o.gold);
    this.count('orders');
    this.addXp(o.xp);
    return true;
  }
  reroll(n: number) { this.s.orders[n] = this.makeOrder(); this.touch(); }
  acceptGift(n: number) {
    const [g] = this.s.inbox.splice(n, 1)[0];
    this.s.things[g] = (this.s.things[g] || 0) + 1;
    this.toast('Подарок на складе, во вкладке «Вещи»');
    this.sound('gift');
    this.touch();
    this.emit({ t: 'money' });
  }
  // ------------------------------------------------------------ гардероб: вещи только для красоты, на игру они не влияют
  /** Есть ли вещь у игрока: бесплатная есть у всех, пятую ступень дают за награду, остальное покупают. */
  owns(w: Wear): boolean { const p = PRIZE[w.key]; return !w.tier || (w.tier > 4 ? !!p && (this.s.awards[p[0]] || 0) >= p[1] : this.s.wardrobe.includes(w.key)); }
  /** Продаётся ли вещь этому игроку: своей она ещё не стала, и уровня хватает. */
  sells(w: Wear): boolean { return !this.owns(w) && w.tier < 5 && this.s.level >= LEVEL[w.tier]; }
  /** Можно ли купить её прямо сейчас. */
  canBuy(w: Wear): boolean { return this.sells(w) && this.s.gold >= PRICE[w.tier]; }
  /** Покупает вещь и сразу надевает. color - цвет, который выбрали на примерке. */
  buyWear(w: Wear, color = ''): boolean {
    if (!this.sells(w) || !this.pay(PRICE[w.tier])) return false;
    this.s.wardrobe.push(w.key);
    this.sound('buy');
    this.putOn(w, color);
    return true;
  }
  /** Человек игрока. Пусто - игрок ходит прежним нарисованным фермером. */
  get self(): Doll | undefined { return this.s.look.own ? this.s.look.doll : undefined; }
  /** Ходить своим человеком или прежним фермером. Собранный человек не пропадает, к нему можно вернуться. */
  setOwn(on: boolean) { const { look } = this.s, { girl, hair, shirt, pants, hat } = look; this.s.look = { ...look, own: on, ...(look.doll ? {} : { doll: fromLook(look), born: { girl, hair, shirt, pants, hat } }) }; this.touch(); }
  /** Цвета вещей, снятых руками: надел обратно, и вещь та же, даже если покрасил её случайный облик. */
  private off: Record<string, string> = {};
  /** Меняет облик. Каждый раз это новый объект: по нему видно, что облик сменился. whole - меняется весь облик сразу, и снятое руками забывается. */
  private restyle(d: Doll, whole = false): true {
    const { look } = this.s;
    if (whole) this.off = {};
    else for (const [s, was] of Object.entries(look.doll?.wear ?? {})) if (was && was[0] !== d.wear[s as Slot]?.[0]) this.off[`${s}/${was[0]}`] = was[1] ?? '';
    this.s.look = { ...look, doll: d };
    this.touch();
    return true;
  }
  /** Запоминает цвет, который игрок выбрал сам. Цвета от случайного облика и нарядов сюда не попадают. */
  private keep(w: Wear, color: string) { delete this.off[w.key]; if (toneOf(w)) return; if (color) this.s.dyes[w.key] = color; else delete this.s.dyes[w.key]; }
  /** В каком цвете наденется вещь: в каком её только что сняли, иначе какой игрок выбрал для неё сам, иначе первый. Причёска, кожа и глаза берут цвет самого человека. */
  hue(w: Wear): string { return toneOf(w) ? '' : this.off[w.key] ?? this.s.dyes[w.key] ?? this.factory(w); }
  /** Надевает свою вещь. Цвет, если его не назвали, такой, какой игрок выбрал для неё в прошлый раз. */
  putOn(w: Wear, color = ''): boolean {
    const d = this.self;
    if (!d || !this.owns(w)) return false;
    if (color) this.keep(w, color);
    return this.restyle(dressed(d, w, color || this.hue(w)));
  }
  takeOff(s: Slot): boolean {
    const d = this.self;
    if (!d?.wear[s] || MUST.includes(s)) return false;
    const left = { ...d.wear }; delete left[s];
    return this.restyle({ ...d, wear: left });
  }
  /** Снимает всю одежду, остаются лицо, волосы и домашнее. */
  undress(): boolean { const d = this.self; return !!d && this.restyle({ ...d, wear: Object.fromEntries(BARE.filter(s => d.wear[s]).map(s => [s, d.wear[s]])) }, true); }
  /** Каким цвет был сначала. У кожи, волос, глаз и первой одежды он как у прежнего фермера, с которого собрали человека, у остальных вещей заводской, это пустая строка. */
  factory(w: Wear): string { const { look } = this.s, d = fromLook(look.born ?? look), t = toneOf(w), on = d.wear[w.slot]; return t ? d[t] : on?.[0] === w.id ? tint(w, on[1]) : ''; }
  /** Красит то, что надето на это место. Без цвета - как было сначала. */
  dye(s: Slot, color = ''): boolean {
    const d = this.self, w = d && worn(d, s);
    if (!w || color && !isHex(color)) return false;
    this.keep(w, color);
    return this.restyle(dressed(d, w, color || this.factory(w)));
  }
  /** Цвет ресниц. Без цвета - как нарисованы. */
  lash(color = ''): boolean { const d = this.self; if (!d || color && !isHex(color)) return false; const { lash: _, ...rest } = d; return this.restyle(color ? { ...rest, lash: color } : rest); }
  /** Полнота, от -1 до 1. */
  shape(v: number): boolean { const d = this.self; return !!d && this.restyle({ ...d, wide: Math.round(Math.max(-1, Math.min(1, v || 0)) * 100) / 100 }); }
  /** Меняет облик целиком, например на сохранённый наряд. Чего у игрока нет, то не наденется. */
  dress(v: Doll): boolean {
    const d = this.self && cleanDoll(v);
    if (!d) return false;
    for (const s of SLOTS) { const w = worn(d, s); if (w && !this.owns(w)) delete d.wear[s]; }
    return this.restyle(cleanDoll(d)!, true);
  }
  /** Надевает случайный облик. */
  roll(): boolean { return this.dress(this.randomLook()); }
  keepOutfit(): boolean { const d = this.self, { outfits } = this.s; if (!d || outfits.length >= OUTFITS) return false; outfits.push(d); this.touch(); return true; }
  dropOutfit(n: number) { this.s.outfits.splice(n, 1); this.touch(); }
  /** Случайный облик из того, что у игрока есть. Одежда берёт цвета из трёх случайных красок, чтобы вещи подходили друг к другу. */
  randomLook(): Doll {
    const yes = (k: number) => this.rnd() < k, all = Object.values(DYES).map(c => c[1]), dyes = [this.pick(all), this.pick(all), this.pick(all)];
    const d: Doll = { skin: this.pick(yes(.9) ? SKINS.slice(0, 7) : SKINS), hair: this.pick(HAIRS), eyes: this.pick(EYES), wide: Math.round((this.rnd() - .5) * 20) / 20, wear: {} };
    const some = (s: Slot, k = 1) => { const mine = yes(k) ? WEAR[s].filter(w => this.owns(w)) : []; if (!mine.length) return false; const w = this.pick(mine); d.wear[s] = w.paint === '*' && yes(.8) ? [w.id, this.pick(dyes)] : [w.id]; return true; };
    for (const [s, k] of [['eyes', 1], ['brow', .95], ['nose', .95], ['mouth', 1], ['ears', .9], ['paint', .4], ['mus', .12], ['beard', .12], ['hair', .97], ['under', 1], ['top', .9], ['outer', .3], ['shoes', .95], ['socks', .6], ['hat', .5], ['glasses', .25], ['earring', .3], ['gloves', .2], ['neck', .3], ['belt', .25], ['wrist', .3], ['back', .25], ['tail', .12]] as [Slot, number][]) some(s, k);
    if (yes(.7)) d.wear.skin = [WEAR.skin[0].id]; else some('skin');
    if (!some('bottom', .55) || !d.wear.top) some('full');                          // без низа или без верха нужен комбинезон или платье
    return d;
  }

  learn(k: string): boolean {
    const r = D.RECIPES[k];
    if (this.s.recipes.includes(k) || this.s.level < r.lvl || !this.pay(r.cost)) return false;
    this.s.recipes.push(k);
    this.sound('buy');
    return true;
  }
  canCook(k: string) { return Object.entries(D.RECIPES[k].need).every(([i, n]) => (this.s.items[i] || 0) >= n); }
  cook(o: Obj, k: string): boolean {
    if (o.kind !== 'build' || o.state || !this.s.recipes.includes(k) || !this.canCook(k)) return false;
    for (const [i, n] of Object.entries(D.RECIPES[k].need)) this.s.items[i] -= n;
    o.state = k;
    o.age = 0;
    this.changed(o);
    this.sound(o.id === 'mill' ? 'mill' : o.id === 'juicer' ? 'juice' : 'cook', o.cx, o.cy);
    this.touch();
    return true;
  }

  // ------------------------------------------------------------ трактор
  /** Грядки 3x3 вокруг клетки, которые трактор может обработать, змейкой. */
  tractorCells(act: Act, x: number, y: number): [number, number][] {
    const f = this.home, o = f.at(x, y);
    [x, y] = o && o.kind === 'plot' ? [o.x, o.y] : [Math.floor(x / 2) * 2, Math.floor(y / 2) * 2];
    const out: [number, number][] = [];
    for (const [dy, xs] of [[-2, [-2, 0, 2]], [0, [2, 0, -2]], [2, [-2, 0, 2]]] as [number, number[]][])
      for (const dx of xs) {
        const a = x + dx, b = y + dy, p = f.at(a, b);
        if (this.can(act, p, a, b, f) && (!p || p.x === a && p.y === b)) out.push([a, b]);
      }
    return out;
  }
}

/** Вещь, которую дают за эту ступень награды. */
export const prizeOf = (award: string, step: number): Wear | undefined => { const k = Object.keys(PRIZE).find(q => PRIZE[q][0] === award && PRIZE[q][1] === step); return k ? wear(...k.split('/') as [string, string]) : undefined; };

/** Прошло sec секунд без игры: ферма растёт, на ускоренном времени созревшее ждёт. Возвращает грядки, где побывали пчёлы или пугало прогнало вредителей. */
function passed(s: Save, f: Farm, sec: number): Obj[] {
  const dh = sec / 3600 * s.opts.speed, free = f.objs.filter(o => o.pest && scarer(f, o));
  for (const o of free) o.pest = '';
  // с ульями идём по часу: пока игрока нет, цветы распускаются, пчёлы удобряют их по одному, а мёд от цветов прибывает быстрее
  let left = dh, due = 0;
  for (let n = 0; f.hives && left > 0 && n < 200; n++) {
    const q = Math.min(left, 1);
    left -= q; due += q * f.hives / POLLEN_HOURS;
    f.advance(q, s.opts.speed > 1);
    const list = f.objs.filter(thirsty).slice(0, Math.floor(due));
    due = list.length ? due - list.length : Math.min(due, 1);
    for (const o of list) { f.fertilize(o); if (o.ready) o.pest = ''; free.push(o); }
  }
  f.advance(left, s.opts.speed > 1);
  s.hours += dh;
  return free;
}
/** Доращивает сохранение до нынешнего времени. Возвращает секунды отсутствия. */
export function catchUp(s: Save, now: number): number {
  const away = Math.max(0, now - s.time), f = Farm.load(s.farm);
  passed(s, f, away);
  s.fuel = Math.min(D.FUEL_MAX, s.fuel + Math.floor(away / D.FUEL_REGEN_SEC));
  s.farm = f.dump();
  if (s.plant) s.plant.owe = Math.min(SHIFT, (s.plant.owe ?? 0) + away);          // завод доживёт это время сам, в браузере: считать его на сервере долго
  s.time = now;
  return away;
}

/** Гость помог, пока хозяина не было в игре: правим сохранение. s уже дорощено до нынешнего времени. */
export function helpSaved(s: Save, act: Aid, x: number, y: number): boolean {
  const f = Farm.load(s.farm), o = f.at(x, y);
  if (!needs(o, act)) return false;
  aid(f, o, act);
  s.farm = f.dump();
  return true;
}

// ------------------------------------------------------------ Помощник
/** Как дела с этим урожаем на ферме: сколько уже созрело, сколько ещё растёт и через сколько игровых часов созреет первый. */
export function harvest(g: Game, key: string): { ready: number; grows: number; left: number } {
  const kind = key[0] === '#' ? 'tree' : key[0] === '@' ? 'animal' : 'plot', id = kind === 'plot' ? key : key.slice(1), out = { ready: 0, grows: 0, left: Infinity };
  for (const o of g.home.objs) if (o.kind === kind && o.id === id) { if (o.ready) out.ready++; else if (kind !== 'plot' || o.growing) { out.grows++; out.left = Math.min(out.left, o.left()); } } return out;
}
/** Урожай, который заводу нужен прямо сейчас, а его нет ни на складе, ни на грядках. Пустая строка - всего хватает. */
export const starved = (g: Game): string => { const w = g.works; if (w) for (const k of w.wants().keys()) if (w.stock(k) < 1) { const q = harvest(g, k); if (!q.ready && !q.grows) return k; } return ''; };
/** Что посадить для завода: то, чего на складе и на грядках осталось меньше всего на каждый люк, который этого ждёт. Пустая строка - завод с грядок ничего не просит. */
export function fodder(g: Game): string {
  const w = g.works; if (!w) return ''; const want = [...w.wants()].filter(([k]) => D.CROPS[k] && D.CROPS[k].lvl <= g.s.level && g.timely(k)); if (!want.length) return '';
  const beds = new Map<string, number>(); for (const o of g.home.objs) if (o.growing || o.kind === 'plot' && o.ready) beds.set(o.id, (beds.get(o.id) ?? 0) + 1);
  return want.map(([k, n]) => [(((g.s.items[k] ?? 0) + (beds.get(k) ?? 0)) * pieces(k) + (w.p.raw[k] ?? 0)) / n, k] as const).sort((a, b) => a[0] - b[0])[0][1];
}
/** Что Помощник посадит на эту грядку. fed - что просит завод, если его спросили. */
const sown = (g: Game, o: Obj, fed: string) => { const { crop } = g.s.helper; return crop === 'same' || crop === 'plant' && !fed ? o.prev : crop === 'plant' ? fed : crop; };
const asked = (g: Game) => g.s.helper.sow && g.s.helper.crop === 'plant' ? fodder(g) : '';
/** Во сколько обойдётся Помощнику вскопать и засеять эту грядку и какие нужны семена. null - денег она не просит. */
function price(g: Game, o: Obj, fed: string): { cost: number; crop: string } | null {
  const h = g.s.helper, crop = sown(g, o, fed), c = D.CROPS[crop], seed = h.sow && c && c.lvl <= g.s.level && g.timely(crop) ? c.cost : 0;
  if (h.dig && g.can('dig', o, o.x, o.y, g.home)) return { cost: D.DIG_COST + seed, crop: seed ? crop : '' };
  return seed && o.state === 'dug' ? { cost: seed, crop } : null;
}
/** Грядки, которые отдали Помощнику. */
function plots(g: Game): Obj[] {
  const { area } = g.s.helper, mine = area && new Set(area.map(p => p.join()));
  return g.home.objs.filter(o => o.kind === 'plot' && (!mine || mine.has(`${o.x},${o.y}`)));
}
export interface Chore { act: Act; x: number; y: number; arg: string | null }

/** Что Помощнику сделать следующим. busy - клетки, которые занял игрок или трактор. */
export function nextChore(g: Game, at: { x: number; y: number }, busy: (o: Obj) => boolean): Chore | null {
  const h = g.s.helper, area = h.area && new Set(h.area.map(p => p.join())), spare = g.s.gold - h.keep, fed = asked(g);
  let best: Chore | null = null, bestScore = Infinity;
  for (const o of g.home.objs) {
    if (o.kind === 'decor' || o.kind === 'plot' && area && !area.has(`${o.x},${o.y}`) || busy(o)) continue;
    let act: Act | null = null, arg: string | null = null, urgent = Infinity, late = 0;
    if (o.kind !== 'plot') {                                                       // дерево, животное, улей или кухня
      if (o.ready) act = (o.kind === 'tree' ? h.trees : o.kind === 'animal' ? h.animals : h.dishes) ? 'collect' : null;
      else if (h.care && g.can('care', o, o.x, o.y, g.home)) { act = 'care'; late = 60; }
    } else if (h.harvest && o.ready) {
      act = 'harvest'; urgent = (o.hours * 2 - o.age) / o.hours;                   // доля срока до засыхания
    } else if (h.shoo && o.pest && !scarer(g.home, o)) act = 'shoo';               // возле пугала справится оно само
    else if (h.water && g.can('water', o, o.x, o.y, g.home)) act = 'water';
    else {
      const p = price(g, o, fed);
      if (p && spare >= p.cost) { if (o.state === 'dug') { act = 'sow'; arg = p.crop; } else act = 'dig'; }
      else if (h.fert && spare >= D.FERT_COST && g.can('fert', o, o.x, o.y, g.home)) { act = 'fert'; late = 30; }
    }
    if (!act) continue;
    const d = Math.hypot(o.cx - at.x, o.cy - at.y);
    const score = urgent < .35 ? urgent - 10 : d + late;                           // что вот-вот засохнет, важнее ближайшего, а уход подождёт
    if (score < bestScore) { bestScore = score; best = { act, x: o.x, y: o.y, arg }; }
  }
  return best;
}
/** Не залезет ли Помощник этим делом в запас игрока: пока он шёл, игрок мог потратить монеты сам. */
export function withinLimit(g: Game, c: Chore): boolean {
  const price = c.act === 'dig' ? D.DIG_COST : c.act === 'fert' ? D.FERT_COST : c.act === 'sow' && c.arg ? D.CROPS[c.arg].cost : 0;
  return !price || g.s.gold - price >= g.s.helper.keep;
}
/** Почему Помощник стоит без дела, хотя грядки просят работы: money - не хватает монет, seeds - не знает, что сажать, season/растение - его сейчас не сажают. */
export function helperStuck(g: Game): string {
  const h = g.s.helper, fed = asked(g); let why = '', poor = false;
  for (const o of plots(g)) {
    const p = price(g, o, fed);
    if (p && g.s.gold - h.keep >= p.cost) return '';                               // на эту грядку денег хватает: сейчас возьмётся
    if (p) { poor = true; continue; }
    if (!h.sow || o.state !== 'dug') continue;
    const crop = sown(g, o, fed);
    why = D.CROPS[crop] && !g.timely(crop) ? 'season/' + crop : why || 'seeds';
  }
  return poor ? 'money' : why;
}
export { itemName, itemPrice };
