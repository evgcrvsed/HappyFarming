// Баланс игры: числа лежат в balance.json и перенесены из старого data.py один в один.
import B from './balance.json' with { type: 'json' };
import MORE from './plants.json' with { type: 'json' };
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

/** Название того, что лежит на складе: культура, @животное, #дерево, $рецепт. */
export function itemName(item: string): string {
  const id = item.slice(1);
  return item[0] === '@' ? D.ANIMALS[id].product : item[0] === '#' ? D.TREES[id].product : item[0] === '$' ? D.RECIPES[id].name : D.CROPS[item].name;
}
export function itemPrice(item: string): number {
  const id = item.slice(1);
  return (item[0] === '@' ? D.ANIMALS[id] : item[0] === '#' ? D.TREES[id] : item[0] === '$' ? D.RECIPES[id] : D.CROPS[item]).income;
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
