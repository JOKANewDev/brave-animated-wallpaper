/* Barra de pesquisa opcional, com sugestões do Google. Navega na própria aba. */
(function () {
  'use strict';

  const Common = window.WallpaperCommon;
  const form = document.getElementById('search');
  const input = document.getElementById('q');
  const list = document.getElementById('sug');
  const cache = new Map();

  let settings = null, timer = 0, ctrl = null, active = -1, typed = '';
  let first = true;

  const api = { navigate(url) { window.location.assign(url); } };
  window.Search = api;

  function go(text) {
    const url = settings && Common.resolveInput(text, settings);
    if (url) api.navigate(url);
  }

  function close() {
    clearTimeout(timer);
    if (ctrl) ctrl.abort();
    list.hidden = true;
    list.replaceChildren();
    active = -1;
    input.setAttribute('aria-expanded', 'false');
  }

  function show(items) {
    active = -1;
    list.replaceChildren(...items.slice(0, 7).map((text) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.textContent = text;
      li.addEventListener('pointerdown', (e) => e.preventDefault()); // mantém o foco
      li.addEventListener('click', () => go(text));
      return li;
    }));
    list.hidden = !items.length;
    input.setAttribute('aria-expanded', String(!list.hidden));
  }

  async function suggest(q) {
    if (cache.has(q)) return show(cache.get(q));
    if (ctrl) ctrl.abort();
    ctrl = new AbortController();
    try {
      const res = await fetch('https://suggestqueries.google.com/complete/search?client=firefox&ie=utf-8&oe=utf-8&q=' + encodeURIComponent(q),
        { signal: ctrl.signal, credentials: 'omit' });
      const items = (await res.json())[1].filter((s) => typeof s === 'string');
      cache.set(q, items);
      if (input.value.trim() === q) show(items);
    } catch (e) { /* sem rede: a pesquisa continua funcionando */ }
  }

  input.addEventListener('input', () => {
    typed = input.value;
    const q = typed.trim();
    clearTimeout(timer);
    if (!settings || !settings.suggest || q.length < 2) return close();
    timer = setTimeout(() => suggest(q), 150);
  });

  input.addEventListener('keydown', (e) => {
    if (list.hidden) return;
    if (e.key === 'Escape') return close();
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = Array.from(list.children);
    const n = items.length + 1; // inclui o texto digitado
    active = (active + 1 + (e.key === 'ArrowDown' ? 1 : -1) + n) % n - 1;
    items.forEach((li, i) => li.setAttribute('aria-selected', String(i === active)));
    input.value = active < 0 ? typed : items[active].textContent;
  });

  input.addEventListener('blur', close);

  window.Layout.onSettings((s) => {
    settings = s;
    form.hidden = !s.search;
    const focus = s.search && s.autoFocus;
    try { localStorage.setItem('focusRedirect', focus ? '1' : '0'); } catch (e) { /* ignora */ }
    // só na abertura, para não roubar o foco enquanto se mexe no painel
    if (first && focus) {
      if (location.search !== '?focus') location.replace('newtab.html?focus');
      else input.focus();
    }
    first = false;
    if (!s.suggest) close();
    if (input.placeholder !== s.placeholder) input.placeholder = s.placeholder;
    input.setAttribute('aria-label', s.placeholder || 'Pesquisar');
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    go(input.value);
  });
})();
