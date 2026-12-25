// Вход и запуск. Этот файл маленький: экран входа живой сразу, а игра докачивается рядом.
import { boot } from './boot-data.ts';
import { $, h, wait, nickField } from './dom.ts';
import { ApiError, Keeper, post, type Opened } from './net.ts';

const root = document.documentElement, eve = root.classList.contains('eve'), game = () => import('./app.ts');
const splash = $('#splash'), say = (t: string) => { $('#splash p').textContent = t; };

/** Заставка: сначала крошечная размытая прямо в странице, потом настоящая. */
function cover() {
  const [big, small] = eve && boot.eve?.[0] ? boot.eve : boot.cover ?? ['', ''], url = innerWidth * devicePixelRatio > 1000 ? big : small || big;
  if (!url) return;
  const i = new Image();
  i.onload = () => { const p = h('div', { class: 'art', style: `background-image:url(${url})` }); $('#cover')?.append(p); };
  i.src = url;
}

async function farm(first: Promise<Opened>, keeper: Keeper) {
  root.classList.remove('guest'); root.classList.add('known');
  const slow = setTimeout(() => say('Ферма просыпается…'), 1800);
  try {
    const { App } = await game(), app = await App.start(first, keeper);
    try { localStorage.setItem('login', app.login); } catch { /* приватный режим */ }
    (window as unknown as { ferma: unknown }).ferma = app;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    splash.classList.add('gone'); $('#login').hidden = true;
    setTimeout(() => { splash.remove(); $('#login').remove(); }, 700);
  } catch (e) {
    const x = e as ApiError;
    if (x.code === 401) { try { localStorage.removeItem('login'); } catch { /* приватный режим */ } guest(); return; }
    console.error(e);
    if (x.code === 0) { say('Нет связи с сервером, пробую ещё…'); await wait(2500); location.reload(); return; }
    if (/webgl|context|gpu/i.test(String(e))) { say('Браузер не может показать игру: включи аппаратное ускорение в его настройках.'); return; }
    // страницу открыли давно, а игру с тех пор обновили: перезагружаемся сами, но не по кругу
    let was = 0;
    try { was = +(sessionStorage.getItem('again') || 0); sessionStorage.setItem('again', String(Date.now())); } catch { was = Date.now(); }
    if (Date.now() - was > 30000) { say('Обновляю игру…'); await wait(400); location.reload(); } else say('Что-то пошло не так. Обнови страницу.');
  } finally { clearTimeout(slow); }
}

// ------------------------------------------------------------ вход
function guest() {
  root.classList.add('guest'); root.classList.remove('known');
  cover();
  const form = $<HTMLFormElement>('#login form'), err = $('#login .err'), go = $<HTMLButtonElement>('#login .go'), pass = $<HTMLInputElement>('#pass'), login = nickField($<HTMLInputElement>('#name'));
  let isNew = false;
  const mode = (n: boolean) => {
    isNew = n; err.textContent = '';
    go.textContent = n ? 'Начать игру' : 'Войти'; pass.autocomplete = n ? 'new-password' : 'current-password';
    for (const b of document.querySelectorAll<HTMLElement>('#login [role=tab]')) b.setAttribute('aria-selected', String((b.dataset.new === '1') === n));
    $('#login .hint').textContent = n ? 'Придумай имя и пароль. По ним ферма откроется на любом устройстве. Имя увидят другие игроки.' : 'С возвращением! Ферма ждёт.';
  };
  document.querySelectorAll<HTMLElement>('#login [role=tab]').forEach(b => { b.onclick = () => mode(b.dataset.new === '1'); });
  $('#login .eye').onclick = () => { pass.type = pass.type === 'password' ? 'text' : 'password'; $('#login .eye').setAttribute('aria-pressed', String(pass.type === 'text')); };
  form.onsubmit = async e => {
    e.preventDefault();
    if (go.disabled) return;
    const name = login.value.trim();
    if (!name || !pass.value) { err.textContent = 'Впиши имя и пароль'; (name ? pass : login).focus(); return; }
    go.disabled = true; err.textContent = '';
    try {
      await post(isNew ? 'register' : 'login', { login: name, password: pass.value });
      try { localStorage.setItem('login', name); } catch { /* приватный режим */ }      // если страница перезагрузится, входить второй раз не придётся
      (document.activeElement as HTMLElement | null)?.blur();
      const k = new Keeper(), o = k.open();
      o.catch(() => {});
      await farm(o, k);
    } catch (x) { err.textContent = (x as Error).message; form.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], 260); }
    go.disabled = false;
  };
  mode(false);
  if (matchMedia('(pointer: fine)').matches) login.focus();
  setTimeout(() => { game().catch(() => {}); }, 300);                     // пока человек вводит пароль, игра уже качается
}

if (root.classList.contains('known')) { const k = new Keeper(), o = k.open(window.early); o.catch(() => {}); farm(o, k); setTimeout(() => { if (splash.isConnected && !splash.classList.contains('gone')) cover(); }, 700); } else guest();
