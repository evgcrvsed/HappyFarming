// Свой человек: кожа, лицо, причёска и вещи. Список вещей лежит в wear.json, его собирает tools/build_docs.py из art/wear.txt.
import raw from './wear.json' with { type: 'json' };

export type Slot = 'skin' | 'eyes' | 'brow' | 'nose' | 'mouth' | 'ears' | 'mus' | 'beard' | 'paint' | 'hair' | 'hat' | 'glasses' | 'earring'
  | 'under' | 'socks' | 'top' | 'bottom' | 'full' | 'outer' | 'shoes' | 'gloves' | 'neck' | 'belt' | 'wrist' | 'back' | 'tail';
/** Чем красится вещь: = своим цветом с картинки, * серое красится целиком, s цветом кожи, h цветом волос, i радужка цветом глаз. */
export type Paint = '=' | '*' | 's' | 'h' | 'i';
/** color - заводской цвет вещи с краской *, у остальных пусто. tier - цена от 0 до 5. sheet - на каком листе она нарисована. */
export interface Wear { slot: Slot; id: string; key: string; name: string; paint: Paint; color: string; tier: number; sheet: number }

/** Цвета на выбор: название и код. Те же имена стоят в wear.txt как заводские цвета вещей. */
export const DYES: Record<string, [string, string]> = {
  white: ['белый', 'fbf6ec'], cream: ['кремовый', 'f3e6cf'], sand: ['песочный', 'dcc39a'], straw: ['соломенный', 'e6c27a'], yellow: ['жёлтый', 'f0cf6a'], mustard: ['горчичный', 'd9a441'], orange: ['оранжевый', 'e8994f'], peach: ['персиковый', 'f4b595'],
  coral: ['коралловый', 'ee8f7c'], red: ['красный', 'c85a50'], brick: ['кирпичный', 'a9553f'], pink: ['розовый', 'eaa5b4'], rose: ['малиновый', 'd77f95'], plum: ['сливовый', '8d5f83'], lilac: ['сиреневый', 'b7a2d6'], violet: ['фиолетовый', '8a77b8'],
  indigo: ['синий', '5a6398'], denim: ['джинсовый', '6b82ad'], sky: ['голубой', '93bde0'], sea: ['морской', '5f9e9f'], mint: ['мятный', 'a9d6b6'], sage: ['шалфейный', 'a3bd8a'], green: ['зелёный', '7fa95e'], forest: ['лесной', '4f7a54'], olive: ['оливковый', '8f9157'],
  brown: ['коричневый', '8a6248'], cocoa: ['шоколадный', '6b4a3a'], gray: ['серый', 'a9a7ad'], dark: ['графитовый', '4a4a58'], black: ['чёрный', '34303a'],
};
export const SKINS = ['ffe6d4', 'fdd2b2', 'f2bb93', 'dfa279', 'bd7f55', '91593a', '623c28', 'bcd6a0', 'b4c8ec', 'e8b4d0', 'c9c4cc'];
export const HAIRS = ['2c2428', '4a3128', '7a4c30', 'b07c44', 'e8bf68', 'f5e5b8', 'c4552f', 'a6a4aa', 'f3f0ea', 'e58fae', '8f78c0', '6c98d4', '78b26a'];
export const EYES = ['7a4a2c', '452c22', '5c8a48', '4d84b8', '868c96', 'c28b38', '8a5cb0', 'bf473e'];

type Row = [id: string, name: string, paint: string, color: string, tier: number, sheet: number];
const R = raw as unknown as Record<Slot, { name: string; kind: string; items: Row[] }>;
export const SLOTS = Object.keys(R) as Slot[];
export const slotName = (s: Slot) => R[s].name;
/** pair - нарисована спереди и сзади на кукле, face - только лицо, loose - отдельный предмет. */
export const slotKind = (s: Slot) => R[s].kind as 'pair' | 'face' | 'loose';
export const WEAR: Record<Slot, Wear[]> = Object.fromEntries(SLOTS.map(slot => [slot, R[slot].items.map(([id, name, paint, color, tier, sheet]) => ({ slot, id, key: `${slot}/${id}`, name, paint: paint as Paint, color: color ? DYES[color][1] : '', tier, sheet }))])) as never;
const BY = new Map<string, Wear>(SLOTS.flatMap(s => WEAR[s].map(w => [w.key, w] as const)));
export const wear = (slot: string, id: string): Wear | undefined => BY.get(`${slot}/${id}`);

/** Человек игрока. У вещи второй элемент - цвет, если игрок его менял; без него вещь заводского цвета. lash - цвет ресниц, если игрок его выбрал. tall и wide от -1 до 1. */
export interface Doll { skin: string; hair: string; eyes: string; lash?: string; tall: number; wide: number; wear: Partial<Record<Slot, [string, string?]>> }
/** Без этого человека не бывает: если место пустое, берётся первая вещь. */
export const MUST: Slot[] = ['skin', 'eyes', 'mouth', 'under'];

/** Заводской цвет, взятый из палитры, это то же самое, что вещь без цвета. */
export const tint = (w: Wear, color = '') => w.paint === '*' && color === w.color ? '' : color;

export const isHex = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{6}$/.test(v);
export function cleanDoll(v: any): Doll | undefined {
  if (!v || typeof v !== 'object' || !v.wear || typeof v.wear !== 'object') return undefined;
  const k = (n: unknown) => typeof n === 'number' && n >= -1 && n <= 1 ? Math.round(n * 100) / 100 : 0;
  const d: Doll = { skin: isHex(v.skin) ? v.skin : SKINS[1], hair: isHex(v.hair) ? v.hair : HAIRS[1], eyes: isHex(v.eyes) ? v.eyes : EYES[0], ...(isHex(v.lash) ? { lash: v.lash } : {}), tall: k(v.tall), wide: k(v.wide), wear: {} };
  for (const s of SLOTS) {
    const w = Object.hasOwn(v.wear, s) && Array.isArray(v.wear[s]) ? v.wear[s] : [], item = typeof w[0] === 'string' ? wear(s, w[0]) : undefined, color = item && isHex(w[1]) ? tint(item, w[1]) : '';
    if (item) d.wear[s] = color ? [item.id, color] : [item.id];
    else if (MUST.includes(s)) d.wear[s] = [WEAR[s][0].id];
  }
  return d;
}

const hex = (c: number[]) => c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
/** Первый свой человек похож на прежнего фермера: те же волосы, рубашка, комбинезон или платье и шляпа. */
export function fromLook(l: { girl: boolean; hair: number[]; shirt: number[]; pants: number[]; hat: boolean }): Doll {
  return {
    skin: SKINS[1], hair: hex(l.hair), eyes: EYES[0], tall: 0, wide: 0,
    wear: { skin: ['plain'], eyes: ['round'], brow: ['straight'], nose: ['button'], mouth: ['open'], ears: ['human'], paint: ['blush'], hair: [l.girl ? 'braids' : 'crop'], under: ['tank'], top: ['shirt', hex(l.shirt)], full: [l.girl ? 'dress' : 'overall', hex(l.pants)], shoes: ['boots'], ...(l.hat ? { hat: ['straw'] as [string] } : {}) },
  };
}

/** Какого цвета вещь на этом человеке. Пусто - красить не надо, картинка уже в цвете. */
export const paintOf = (d: Doll, w: Wear, own = d.wear[w.slot]?.[0] === w.id ? d.wear[w.slot]?.[1] : undefined): string =>
  own || (w.paint === 's' ? d.skin : w.paint === 'h' ? d.hair : w.paint === 'i' ? d.eyes : w.color);

/** Цена в монетах и с какого уровня продаётся. Пятая ступень не продаётся: её дают за награды. */
export const PRICE = [0, 80, 250, 700, 2000, 0], LEVEL = [1, 1, 3, 5, 8, 1];
/** Вещь: за какую награду и за какую её ступень. */
export const PRIZE: Record<string, [award: string, step: number]> = {
  'belt/gold': ['harvest', 3], 'back/dragon': ['harvest', 4], 'neck/gem': ['dig', 3], 'full/knight': ['dig', 4], 'shoes/wing': ['water', 3], 'back/phoenix': ['water', 4], 'tail/peacock': ['collect', 3], 'outer/royal': ['collect', 4],
  'tail/star': ['care', 3], 'outer/hussar': ['help', 3], 'full/space': ['orders', 3], 'hat/crown': ['earned', 3], 'full/royal': ['earned', 4], 'back/jet': ['cook', 3],
};
