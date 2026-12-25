// Маленький помощник для разметки: h('div', { class: 'x' }, 'текст', другой элемент)
import { letters, NICK } from '../shared/nick.ts';

export type Kid = Node | string | number | null | undefined | false | Kid[];

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = String(v);
    else if (k === 'style' && typeof v === 'object') Object.entries(v as Record<string, string>).forEach(([a, b]) => el.style.setProperty(a, b));
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  add(el, kids);
  return el;
}
export function add(el: Element, kids: Kid[]) {
  for (const k of kids) {
    if (Array.isArray(k)) add(el, k);
    else if (k !== null && k !== undefined && k !== false) el.append(k instanceof Node ? k : String(k));
  }
}
/** Значок, нарисованный прямо здесь: inner - фигуры, box - сторона холста, на котором они нарисованы. */
export function svg(inner: string, size: number, box: number): HTMLElement { const el = h('span', { class: 'svg', 'aria-hidden': 'true' }); el.innerHTML = `<svg viewBox="0 0 ${box} ${box}" width="${size}" height="${size}">${inner}</svg>`; return el; }
/** Поле для имени не принимает лишнего: считаем символы, а не их части, иначе смайлик занял бы несколько мест. */
export function nickField(el: HTMLInputElement) {
  const trim = () => { const l = letters(el.value); if (l.length > NICK) el.value = l.slice(0, NICK).join(''); };
  el.addEventListener('input', e => { if (!(e as InputEvent).isComposing) trim(); }); el.addEventListener('compositionend', trim);
  return el;
}
export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;
export const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const css = (c: number[]) => `rgb(${c.join(',')})`;
const nav = navigator as Navigator & { deviceMemory?: number };
/** Телефон или планшет: управляют пальцем. */
export const touch = matchMedia('(pointer: coarse)').matches;
/** Слабое ли устройство: меньше точек, частиц и мелочей. Число ядер у телефонов не смотрим: браузеры его нарочно занижают. */
export const weak = (nav.deviceMemory || 8) < 4 || !touch && (nav.hardwareConcurrency || 8) < 4;
export const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
