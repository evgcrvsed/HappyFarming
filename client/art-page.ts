// Страница /art: какие листы картинок приняты, что с ними не так и каких ещё нет.
import { $, h } from './dom.ts';
import { ApiError, get } from './net.ts';

interface Sheet { n: number; title: string; file: string; cells: number; state: 'none' | 'ok' | 'warn' | 'bad'; msgs: string[]; look: string | null }
interface Status { sheets: Sheet[]; odd: string[]; blocks: { name: string; first: number; last: number }[]; total: number }
const WORD = { ok: 'Принят', warn: 'Принят, но лучше перерисовать', bad: 'Не подошёл, видна временная картинка', none: 'Ещё не нарисован' };
/** У одежды, птиц и новых растений временных картинок нет. Число - с какого листа они начинаются. */
const BAD: [number, string][] = [[415, 'Не подошёл, пока нарисовано кодом'], [367, 'Не подошёл, растение пока размытое'], [342, 'Не подошёл, птица пока не прилетает'], [260, 'Не подошёл, вещи пока размытые'], [0, WORD.bad]];
const word = (x: Sheet) => x.state === 'bad' ? BAD.find(([n]) => x.n >= n)![1] : WORD[x.state];
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
let shown = '';

async function load() {
  const box = $('#list');
  let s: Status;
  try { s = await get('art'); } catch (e) { if (!shown) box.replaceChildren(h('p', { class: 'note' }, (e as ApiError).code === 401 ? ['Сначала ', h('a', { href: '/' }, 'войди в игру'), ', потом открой эту страницу.'] : 'Нет связи с сервером. Обнови страницу.')); return; }
  const sig = JSON.stringify(s.sheets.map(x => [x.state, x.look])) + s.odd;
  if (sig === shown) return;
  const first = !shown;
  shown = sig;
  const done = s.sheets.filter(x => x.state === 'ok' || x.state === 'warn').length, bad = s.sheets.filter(x => x.state === 'bad' || x.state === 'warn');
  const card = (x: Sheet) => h('article', { class: `sheet ${x.state}` }, x.look ? h('a', { href: '/art/' + x.look, target: '_blank' }, h('img', { src: '/art/' + x.look, alt: '', loading: 'lazy' })) : h('div', { class: 'blank' }, String(x.n).padStart(2, '0')), h('div', {}, h('b', {}, `${String(x.n).padStart(2, '0')}. ${cap(x.title)}`), h('span', { class: 'state' }, word(x)), x.msgs.map(m => h('p', {}, cap(m)))));
  const open = new Set([...document.querySelectorAll<HTMLDetailsElement>('details[open]')].map(d => d.dataset.k));
  box.replaceChildren(h('div', { class: 'total' }, h('div', { class: 'bar big' }, h('i', { style: `width:${done / Math.max(1, s.sheets.length) * 100}%` }), h('span', {}, `Нарисовано ${done} из ${s.sheets.length}`))),
    h('p', { class: 'note left' }, 'Клади картинки в папку art/sheets под номером листа: 09.png, 10.png. Игра заметит их сама за несколько секунд. Чего ещё нет, пока заменяют временные рисунки.'),
    s.odd.length ? h('p', { class: 'warnline' }, `Не понял, что это за файлы: ${s.odd.join(', ')}. Имя должно быть номером листа.`) : '',
    bad.length ? h('section', {}, h('h2', {}, 'Лучше перерисовать'), h('div', { class: 'sheets' }, bad.map(card))) : '',
    ...s.blocks.map(b => { const part = s.sheets.filter(x => x.n >= b.first && x.n <= b.last), k = part.filter(x => x.state === 'ok' || x.state === 'warn').length; return h('details', { 'data-k': b.name, open: open.has(b.name) || first && k > 0 }, h('summary', {}, cap(b.name.replaceAll('-и-', ' и ').replaceAll('-', ', ')), h('span', {}, ` ${k} из ${part.length}`)), h('div', { class: 'sheets' }, part.map(card))); }));
}
load(); setInterval(() => { if (!document.hidden) load(); }, 5000);
