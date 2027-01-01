// Баланс игры: числа лежат в balance.json и перенесены из старого data.py один в один.
import B from './balance.json' with { type: 'json' };
import MORE from './plants.json' with { type: 'json' };
import W from './works.json' with { type: 'json' };
import type { Season } from './season.ts';

/** season - в какое время года это сажают, у обычных растений его нет. about - строчка для магазина, glow - каким цветом светится вечером. */
export interface Crop { name: string; xp: number; lvl: number; hours: number; cost: number; income: number; kind: string; color: number[]; season?: Season; about?: string; glow?: string }
export interface Tree extends Crop { product: string; shape: string; size: [number, number] }
export interface Animal { name: string; xp: number; lvl: number; hours: number; cost: number; income: number; product: string; size: [number, number] }
export interface Decor { name: string; lvl: number; cost: number; dia: boolean; size: [number, number]; xp: number }
export interface Build { name: string; lvl: number; cost: number; xp: number; size: [number, number] }
export interface Recipe { name: string; build: string; lvl: number; cost: number; hours: number; xp: number; income: number; need: Record<string, number> }
export interface Tractor { name: string; lvl: number; cost: number; color: number[]; hint: string }
export interface Info { name: string; lvl: number; cost: number; xp: number; size: [number, number]; dia?: boolean; hours?: number; income?: number; product?: string }

interface Balance {
  DIG_COST: number; FERT_COST: number; START_GOLD: number; START_DIAMONDS: number; FUEL_MAX: number; FUEL_REGEN_SEC: number; WET_BONUS: number; FERT_BONUS: number;
  SPEEDS: [number, string][]; CROPS: Record<string, Crop>; TREES: Record<string, Tree>; ANIMALS: Record<string, Animal>; DECOR: Record<string, Decor>; BUILDS: Record<string, Build>;
  RECIPES: Record<string, Recipe>; TRACTORS: Record<string, Tractor>; FUEL_CAN: { name: string; amount: number; cost: number };
  EXPAND: Record<string, [number | null, number | null, number | null]>; START_SIZE: number; NEIGHBOURS: string[]; GIFTS: [string, string][];
  AWARDS: Record<string, [string, string, number[]]>; TUTORIAL: [string, string, number, number][];
}
export const D = B as unknown as Balance;
/** Этих растений в старой игре не было. Их листы описаны в art/plants.py. */
Object.assign(D.CROPS, MORE);
/** Улья в старой игре не было, поэтому он здесь, а не в balance.json. Мёд созревает за hours, если цветов вокруг средне. */
D.ANIMALS.bee = { name: 'Улей', xp: 40, lvl: 2, hours: 24, cost: 400, income: 45, product: 'Мёд', size: [1, 1] };

export type Thing = 'tree' | 'animal' | 'decor' | 'build';
const TABLES: Record<Thing, Record<string, Info>> = { tree: D.TREES as never, animal: D.ANIMALS as never, decor: D.DECOR as never, build: D.BUILDS as never };
export const info = (kind: string, id: string): Info => TABLES[kind as Thing][id];
export const table = (kind: Thing): Record<string, Info> => TABLES[kind];

/** Сколько опыта нужно, чтобы перейти с level на level+1. */
export const xpNeed = (level: number) => Math.trunc(30 * level ** 1.6);
export const neighbourCount = (level: number) => Math.min(D.NEIGHBOURS.length, 3 + Math.floor(level / 2) + Math.floor(level / 5));

/** Название того, что лежит на складе: культура, @животное, #дерево, $рецепт, %товар завода. */
export function itemName(item: string): string {
  const id = item.slice(1);
  return item[0] === '@' ? D.ANIMALS[id].product : item[0] === '#' ? D.TREES[id].product : item[0] === '$' ? D.RECIPES[id].name : item[0] === '%' ? GOODS[id].name : D.CROPS[item].name;
}
/** Сколько дадут на ферме за n урожаев. Товар завода берут вполцены, и рынок у него общий с воротами: это считает Works.resale. */
export const lotPrice = (item: string, n: number): number => itemPrice(item) * n;
export function itemPrice(item: string): number {
  const id = item.slice(1);
  return item[0] === '%' ? GOODS[id].cost * .8 : (item[0] === '@' ? D.ANIMALS[id] : item[0] === '#' ? D.TREES[id] : item[0] === '$' ? D.RECIPES[id] : D.CROPS[item]).income;
}

export const num = (v: number) => String(Math.trunc(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
export const dia = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',');

/** Игровые часы -> сколько ждать на самом деле. */
export function realTime(hours: number, speed: number): string {
  const s = Math.max(0, Math.ceil(hours * 3600 / speed - 1e-6));
  for (const [big, a, small, b] of [[86400, 'д', 3600, 'ч'], [3600, 'ч', 60, 'мин'], [60, 'мин', 1, 'с']] as const) if (s >= big) { const n = Math.floor(s % big / small); return `${Math.floor(s / big)} ${a}` + (n ? ` ${n} ${b}` : ''); }
  return `${s} с`;
}
/** Русское окончание: plural(5, 'монета', 'монеты', 'монет'). */
export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(Math.trunc(n)) % 100, b = a % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many;
}

// ------------------------------------------------------------ завод: станки, товары и рецепты лежат в works.json
export type Group = 'move' | 'store' | 'make' | 'power';
/** power - сколько энергии берёт, gives - сколько даёт. */
export interface Machine { name: string; group: Group; lvl: number; cost: number; size: [number, number]; color: string; about: string; power?: number; gives?: number }
/** base и on - как нарисовать значок, пока нет настоящего. cost - во что обходится штука, если всё сырьё купить, gain - сколько к этому добавила работа, depth - сколько штук надо привезти, чтобы рынок платил только половину прибыли. */
export interface Good { id: string; name: string; cat: string; base: string; color: string; on: string[]; lvl: number; cost: number; gain: number; depth: number }
/** need и gives - что и сколько: товар или то, что лежит на складе. */
export interface Make { id: string; by: string; lvl: number; sec: number; need: Record<string, number>; gives: Record<string, number> }

type RawMake = [string, number, number, Record<string, number>, Record<string, number>];
const RAW = W as unknown as { MACHINES: Record<string, Machine>; GOODS: Record<string, [string, string, string, string, string[]]>; SUPPLY: Record<string, number>; FUEL: Record<string, number>; MAKES: Record<string, RawMake> };
export const MACHINES = RAW.MACHINES;
/** Чего нет на ферме, то привозят: вода, песок, какао. Цена за штуку. */
export const SUPPLY = Object.fromEntries(Object.entries(RAW.SUPPLY).map(([k, v]) => ['%' + k, v]));
/** Топливо: сколько секунд горит штука. */
export const FUEL = RAW.FUEL;
export const GOODS: Record<string, Good> = Object.fromEntries(Object.entries(RAW.GOODS).map(([id, [name, cat, base, color, on]]) => [id, { id, name, cat, base, color, on, lvl: 1, cost: 0, gain: 0, depth: 1 }]));
const full = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, n]) => [k in GOODS ? '%' + k : k, n]));
export const MAKES: Record<string, Make> = Object.fromEntries(Object.entries(RAW.MAKES).map(([id, [by, lvl, sec, need, gives]]) => [id, { id, by, lvl, sec, need: full(need), gives: full(gives) }]));
/** Растёт ли это на ферме: на грядке, на дереве, у животных или в улье. */
export const grown = (item: string) => item[0] !== '%' && item[0] !== '$';
/** Круглое число поближе к v: 216 -> 200, 708 -> 700. */
const round = (v: number) => { const e = 10 ** Math.floor(Math.log10(v)); return [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9, 10].reduce((a, b) => Math.abs(b * e - v) < Math.abs(a * e - v) ? b : a) * e; };
const crate = new Map<string, number>();
/** На склад урожай ложится ящиком, а на ленту высыпается штуками. Что дольше растёт и дороже стоит, того в ящике больше. Грядок на ферме два-три десятка, а завод большой: одной грядки кукурузы линии хватает минут на двадцать. */
export const pieces = (item: string): number => { if (!grown(item)) return 1; let n = crate.get(item); if (!n) crate.set(item, n = round(itemPrice(item) * 20)); return n; };
/** Урожай, который докупают, намного дороже своего: он на крайний случай, а завод должен жить с фермы. */
const DEAR = 8;
/** Можно ли это купить с доставкой: то, чего на ферме нет, завод заказывает сам, а то, что на ней растёт, докупает, только если игрок разрешил. Готовое не продают. */
export const buyable = (item: string) => item[0] !== '$' && (item[0] !== '%' || item in SUPPLY);
/** Во что обходится одна штука. */
export const pieceCost = (item: string): number => item[0] === '%' ? GOODS[item.slice(1)].cost : itemPrice(item) / pieces(item) * DEAR;
/** Сколько монет стоит секунда работы станка: чем сложнее рецепт, тем дороже. */
const wage = (lvl: number) => .8 + .19 * lvl;
/** За столько секунд рынок почти забывает, сколько ему привезли, и столько станков должны всё это время делать один товар, чтобы за него платили только половину прибыли. */
export const FORGET = 1200, HALF = 3;
{ // себестоимость и прибыль складываются по всей цепочке: чем она длиннее, тем больше добавлено работы
  const done = new Set<string>(), by = new Map<string, Make>();
  for (const m of Object.values(MAKES)) for (const k of Object.keys(m.gives)) { if (!by.has(k)) by.set(k, m); if (k[0] === '%') { const g = GOODS[k.slice(1)]; g.lvl = done.has(k) ? Math.min(g.lvl, m.lvl) : m.lvl; done.add(k); } }
  done.clear();
  const price = (item: string) => {
    if (item[0] !== '%' || done.has(item)) return;
    done.add(item);
    const g = GOODS[item.slice(1)], m = by.get(item);
    if (item in SUPPLY) g.cost = SUPPLY[item];
    else if (m) {
      let cost = 0, gain = m.sec * wage(m.lvl), n = 0, top = 0;
      for (const q of Object.values(MAKES)) if (q !== m && item in q.gives) { let c = 0, all = 0; for (const [k, v] of Object.entries(q.need)) { price(k); c += pieceCost(k) * v; } for (const v of Object.values(q.gives)) all += v; top = Math.max(top, c / all); }       // рецептов бывает два: цена покрывает и тот, что дороже
      for (const [k, q] of Object.entries(m.need)) { price(k); cost += pieceCost(k) * q; if (k[0] === '%') gain += GOODS[k.slice(1)].gain * q; }
      for (const q of Object.values(m.gives)) n += q;
      g.cost = Math.max(top, cost / n); g.gain = (gain + cost * .1) / n; g.depth = Math.max(20, FORGET / m.sec * m.gives[item] * HALF);
    }
  };
  for (const id of Object.keys(GOODS)) price('%' + id);
}
/** Рецепты, по которым это делают, и рецепты, куда это идёт. */
export const madeBy = (item: string) => Object.values(MAKES).filter(m => item in m.gives);
export const usedIn = (item: string) => Object.values(MAKES).filter(m => item in m.need);
const reach = new Map<string, number>();
/** С какого уровня фермы это можно сделать целиком из своего. То, что привозит грузовик, доступно сразу. */
export function farmLevel(item: string): number {
  const id = item.slice(1); if (item[0] === '#') return D.TREES[id].lvl; if (item[0] === '@') return D.ANIMALS[id].lvl; if (item[0] === '$') return 1; if (item[0] !== '%') return D.CROPS[item].lvl; if (item in SUPPLY) return 1;
  let n = reach.get(item); if (n !== undefined) return n; reach.set(item, 99); n = 99; for (const m of madeBy(item)) n = Math.min(n, Math.max(1, ...Object.keys(m.need).map(farmLevel))); reach.set(item, n); return n;
}
/** Цена штуки словами: дешёвое с десятыми, дорогое без них. */
export const coins = (v: number) => v < 10 ? String(Math.round(v * 10) / 10).replace('.', ',') : num(Math.round(v));
