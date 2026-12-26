// Страница /sounds: послушать каждый звук и отметить те, что не понравились.
import { $, h } from './dom.ts';
import { ApiError, get, post } from './net.ts';

interface Snd { id: string; title: string; group: string; files: string[]; loop?: boolean; vol: number }
declare const SOUNDS: Snd[];
const GROUPS: Record<string, string> = { farmer: 'Фермер', animals: 'Животные', nature: 'Вокруг фермы', ui: 'Кнопки и окна', snake: 'Змейка', ambience: 'Фон', music: 'Музыка' };
const player = new Audio();
let now: HTMLElement | null = null;
const stop = () => { player.pause(); now?.classList.remove('on'); now = null; };
player.onended = stop;

function play(b: HTMLElement, s: Snd, f: string) {
  if (now === b) { stop(); return; }
  stop(); now = b; b.classList.add('on');
  player.src = f; player.volume = Math.min(1, s.vol); player.play().catch(stop);
}
async function start() {
  const box = $('#list');
  let marks: Record<string, string>;
  try { marks = Object.fromEntries(((await get('sound-marks')) as { id: string; note: string }[]).map(m => [m.id, m.note])); }
  catch (e) { box.replaceChildren(h('p', { class: 'note' }, (e as ApiError).code === 401 ? ['Сначала ', h('a', { href: '/' }, 'войди в игру'), ', потом открой эту страницу.'] : 'Нет связи с сервером. Обнови страницу.')); return; }
  const send = (id: string, bad: boolean, note = '') => { post('sound-mark', { id, bad, note }).catch(() => {}); };
  const groups = [...new Set(SOUNDS.map(s => s.group))];
  box.replaceChildren(h('p', { class: 'note left' }, 'Нажимай на кнопки и слушай. Если звук не нравится, поставь галочку «Плохой» и, если хочешь, напиши, что не так.'), ...groups.map(g => h('section', {}, h('h2', {}, GROUPS[g] ?? g), h('div', { class: 'rows' }, SOUNDS.filter(s => s.group === g).map(s => {
    const note = h('input', { type: 'text', placeholder: 'Что не так?', maxlength: 300, value: marks[s.id] ?? '', 'aria-label': 'Что не так со звуком', hidden: !(s.id in marks), onchange: () => send(s.id, true, note.value) });
    const bad = h('input', { type: 'checkbox', checked: s.id in marks, onchange: () => { note.hidden = !bad.checked; send(s.id, bad.checked, note.value); if (bad.checked) note.focus(); } });
    return h('div', { class: 'row snd' }, h('b', { class: 'grow' }, s.title), h('div', { class: 'pick' }, s.files.map((f, i) => { const b: HTMLElement = h('button', { class: 'chip', type: 'button', 'aria-label': `${s.title}, вариант ${i + 1}`, onclick: () => play(b, s, f) }, s.files.length > 1 ? `▶ ${i + 1}` : '▶ Слушать'); return b; })), h('label', { class: 'check' }, bad, h('span', {}, 'Плохой')), note);
  })))));
}
start();
