// Самое первое, ещё до картинок и стилей: игрока узнаём сразу и заранее просим его ферму.
(() => {
  const d = document.documentElement, b = JSON.parse(document.getElementById('boot')!.textContent!), h = new Date().getHours();
  let login = '';
  try { login = localStorage.getItem('login') || ''; } catch { /* без памяти браузера просто спросим вход */ }
  d.classList.add(login ? 'known' : 'guest');
  if (h >= 17 || h < 7) d.classList.add('eve');
  if (!login) return;
  const ask = (rel: string, href: string, as = '') => { const l = document.createElement('link'); l.rel = rel; l.href = href; if (as) { l.as = as; l.crossOrigin = 'anonymous'; } document.head.append(l); };
  ask('modulepreload', d.dataset.app!);
  if (b.art) ask('preload', `/art/manifest-${b.art}.json`, 'fetch');
  try { if (localStorage.getItem('draft')) return; } catch { /* без памяти браузера черновика и нет */ }      // прошлая вкладка не успела с последним сохранением: игра сначала дошлёт его
  window.early = fetch('/api/open', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  window.early.catch(() => {});
})();
