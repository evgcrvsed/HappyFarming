// Что игроки на одной ферме рассказывают друг другу. Проверка общая: сервер не пересылает мусор, а игра не верит на слово.
import { D, info, type Thing } from './data.ts';
import type { Row } from './farm.ts';
import type { Look } from './game.ts';
import { cleanDoll } from './wear.ts';

export type Pose = 'stand' | 'walk' | 'dig' | 'water' | 'sow' | 'pick' | 'reach' | 'pet';
const POSES = ['stand', 'walk', 'dig', 'water', 'sow', 'pick', 'reach', 'pet'];
/** Что делает человек: где стоит, какой дорогой и как быстро идёт, какое дело начал. Этого хватает, чтобы показать его на другом экране так же плавно. */
export interface Move { x: number; y: number; path: [number, number][]; v: number; pose: Pose; dur: number; back: boolean; dir: number; hi: boolean }
/** Питомец хозяина: где он и чем занят. */
export const MOODS = ['walk', 'sit', 'sleep', 'happy', 'eat', 'wash', 'stretch', 'play'] as const;
export type PetMood = typeof MOODS[number];
export interface PetMove extends Move { mood: PetMood }
/** here - играет, away - свернул игру, off - не в игре, out - сам ушёл в гости. */
export type Presence = 'here' | 'away' | 'off' | 'out';
/** Кто есть на ферме. ago - сколько секунд назад он начал то, что описано в m. */
export interface Soul { login: string; look: Look; level: number; host: boolean; state: Presence; m?: Move; ago?: number; ivan?: Move; iago?: number; pet?: PetMove; pago?: number }
export type Fx = { t: 'fx'; kind: string; x: number; y: number; id?: string } | { t: 'sound'; id: string; x: number; y: number };
/** Что случилось: движение, помахал (hi - кому), а у хозяина ещё его Иван и перемены на ферме. n - номер перемен, по нему видно, что новее. */
export interface Word { m?: Move; hi?: string; ivan?: Move; pet?: PetMove; rows?: Row[]; gone?: [number, number][]; fx?: Fx[]; n?: number }

/** Сообщение в чате. at - когда сказано, в секундах по часам сервера. here - на чьей ферме: его слышали только там, а без here оно для всех. */
export interface Say { id: number; who: string; text: string; at: number; here?: string }
export const SAY = 200;
/** Слова для чата: одна строка без управляющих знаков, невидимых букв и длинных стопок значков над буквой. */
export function cleanSay(v: unknown): string {
  if (typeof v !== 'string') return '';
  const s = v.slice(0, 4 * SAY).normalize('NFC').replace(/[\u00ad\u061c\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]/g, '').replace(/[\p{Cc}\p{Cs}\p{Co}\s]+/gu, ' ').replace(/(\p{M}{3})\p{M}+/gu, '$1');
  return [...s.trim()].slice(0, SAY).join('').trim();
}

const num = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && v >= lo && v <= hi;               // NaN сюда не пройдёт
const int = (v: unknown, lo: number, hi: number): v is number => num(v, lo, hi) && Number.isInteger(v);
const own = (o: object, k: unknown): k is string => typeof k === 'string' && Object.hasOwn(o, k);
const TABLE = { tree: D.TREES, animal: D.ANIMALS, decor: D.DECOR, build: D.BUILDS } as Record<string, object>;
/** Есть ли в игре такой предмет. */
export const exists = (kind: unknown, id: unknown): kind is Thing => typeof kind === 'string' && Object.hasOwn(TABLE, kind) && own(TABLE[kind], id) && !!info(kind, id);

/** Облик, который увидят другие. Своего человека показываем, только если игрок им ходит и в описании нет мусора. */
export function cleanLook(l: any): Look {
  const rgb = (v: unknown, d: number[]) => Array.isArray(v) && v.length === 3 && v.every(c => int(c, 0, 255)) ? v as number[] : d, doll = l?.own === true ? cleanDoll(l.doll) : undefined;
  return { girl: !!l?.girl, hat: l?.hat !== false, hair: rgb(l?.hair, [44, 36, 40]), shirt: rgb(l?.shirt, [60, 150, 160]), pants: rgb(l?.pants, [50, 80, 150]), ...(doll ? { own: true, doll } : {}) };
}
export function cleanMove(m: any): Move | undefined {
  const at = (p: any): p is [number, number] => Array.isArray(p) && num(p[0], -90, 130) && num(p[1], -90, 130);
  if (!m || !at([m.x, m.y]) || !Array.isArray(m.path) || m.path.length > 200 || !m.path.every(at) || !num(m.v, 0, 60) || !num(m.dur, 0, 20)) return undefined;
  return { x: m.x, y: m.y, path: m.path.map((p: number[]) => [p[0], p[1]]), v: Math.max(.3, m.v), pose: POSES.includes(m.pose) ? m.pose : 'stand', dur: Math.max(.1, m.dur), back: !!m.back, dir: m.dir < 0 ? -1 : 1, hi: !!m.hi };
}
/** Предмет фермы, на которой n полуклеток в ряду. Непонятный не проходит, странные мелочи становятся обычными. */
export function cleanRow(r: unknown, n: number): Row | null {
  if (!Array.isArray(r)) return null;
  const [kind, id, x, y, w, h, age, state, wet, fert, pest, cared, rot, prev] = r as any[], plot = kind === 'plot';
  if (plot ? id && !own(D.CROPS, id) || !id && state === 'crop' : !exists(kind, id)) return null;
  if (![x, y].every(v => int(v, 0, n - 1)) || ![w, h].every(v => int(v, 1, 4)) || x + w > n || y + h > n) return null;
  return [kind, id || '', x, y, w, h, num(age, 0, 1e9) ? age : 0, plot ? ['dug', 'crop', 'used'].includes(state) ? state : 'dug' : kind === 'build' && own(D.RECIPES, state) ? state : '', num(wet, 0, 1e6) ? wet : 0,
    !!fert, pest === 'crow' || pest === 'toad' ? pest : '', !!cared, int(rot, 0, 3) ? rot : 0, own(D.CROPS, prev) ? prev : ''];
}
export function cleanWord(b: any): Word {
  const out: Word = {}, m = cleanMove(b?.m), ivan = cleanMove(b?.ivan), pet = cleanMove(b?.pet), list = (v: unknown, max: number): any[] => Array.isArray(v) ? v.slice(0, max) : [], place = (f: any) => num(f?.x, -90, 130) && num(f?.y, -90, 130), name = (v: unknown) => typeof v === 'string' && /^\w{1,40}$/.test(v);
  if (m) out.m = m;
  if (ivan) out.ivan = ivan;
  if (pet && MOODS.includes(b.pet.mood)) out.pet = { ...pet, mood: b.pet.mood };
  if (typeof b?.hi === 'string' && b.hi.length <= 400) out.hi = b.hi;
  const rows = list(b?.rows, 1400).map(r => cleanRow(r, 36)).filter(r => r !== null), gone = list(b?.gone, 1400).filter(p => Array.isArray(p) && int(p[0], 0, 35) && int(p[1], 0, 35)).map(p => [p[0], p[1]] as [number, number]);
  const fx = list(b?.fx, 60).filter(f => place(f) && (f.t === 'fx' && name(f.kind) || f.t === 'sound' && name(f.id))).map(f => f.t === 'fx' ? { t: 'fx', kind: f.kind, x: f.x, y: f.y, ...(name(f.id) ? { id: f.id } : {}) } : { t: 'sound', id: f.id, x: f.x, y: f.y }) as Fx[];
  if (rows.length) out.rows = rows;
  if (gone.length) out.gone = gone;
  if (fx.length) out.fx = fx;
  if (int(b?.n, 0, 1e12)) out.n = b.n;
  return out;
}
