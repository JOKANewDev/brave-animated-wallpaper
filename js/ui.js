/* Sliders com %, cabeçalho dinâmico, acordeão, temas e manutenção. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const save = (p) => window.WallpaperStore.setSettings(p);
  const root = document.documentElement.style;
  const PREVIEW = {
    blur: (v) => { root.setProperty('--blur', v + 'px'); root.setProperty('--blurn', v); },
    bright: (v) => root.setProperty('--bright', v + '%'),
    radius: (v) => root.setProperty('--radius', v + 'px'),
    panelBlur: (v) => root.setProperty('--pblur', v + 'px')
  };
  const ranges = Array.from(document.querySelectorAll('#panel input[type="range"]'));
  const percent = (r) => { r.nextElementSibling.textContent = Math.round((r.value - r.min) / (r.max - r.min) * 100) + '%'; };

  ranges.forEach((r) => {
    r.after(document.createElement('output'));
    let frame = 0;
    r.addEventListener('input', () => {
      percent(r);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => PREVIEW[r.id] && PREVIEW[r.id](r.value));
    });
    if (r.id === 'panelBlur' || r.id === 'pauseAfter') r.addEventListener('change', () => save({ [r.id]: r.value }));
  });
  $('accent').addEventListener('input', () => root.setProperty('--accent', $('accent').value));
  for (const [id, key] of [['theme', 'theme'], ['density', 'density']]) $(id).addEventListener('change', () => save({ [key]: $(id).value }));
  $('optEco').addEventListener('change', () => save({ eco: $('optEco').checked }));
  $('optPauseClock').addEventListener('change', () => save({ autoPause: $('optPauseClock').checked }));

  // acordeão: cada <h3> da Personalização vira uma gaveta
  const look = $('viewLook');
  look.querySelectorAll('h3').forEach((h, i) => {
    const d = document.createElement('details');
    d.name = 'categoria';
    d.open = i === 0;
    const sum = document.createElement('summary');
    sum.textContent = h.textContent;
    const body = document.createElement('div');
    body.className = 'view';
    while (h.nextElementSibling && h.nextElementSibling.tagName !== 'H3') body.append(h.nextElementSibling);
    d.append(sum, body);
    h.replaceWith(d);
    d.addEventListener('toggle', title);
  });

  function title() {
    const tab = document.querySelector('[data-tab][aria-pressed="true"]');
    const open = tab.dataset.tab === 'look' && look.querySelector('details[open] summary');
    $('title').textContent = tab.title + (open ? ' · ' + open.textContent : '');
  }
  const watch = new MutationObserver(title);
  document.querySelectorAll('[data-tab]').forEach((b) => watch.observe(b, { attributeFilter: ['aria-pressed'] }));
  title();

  async function usage() {
    try {
      const { usage: used } = await navigator.storage.estimate();
      $('usage').textContent = 'Armazenamento usado: ' + (used / 1048576).toFixed(1).replace('.', ',') + ' MB';
    } catch (e) { $('usage').textContent = 'Uso de armazenamento indisponível.'; }
  }
  $('gear').addEventListener('click', usage);
  $('clearTemp').addEventListener('click', () => {
    try { sessionStorage.clear(); } catch (e) { /* indisponível */ }
    location.reload(); // descarta miniaturas e sugestões em memória
  });

  window.Layout.onSettings((s) => {
    ranges.forEach((r) => { r.value = s[r.id]; percent(r); });
    Object.keys(PREVIEW).forEach((k) => PREVIEW[k](s[k]));
    $('theme').value = s.theme;
    $('density').value = s.density;
    $('optEco').checked = s.eco;
    $('optPauseClock').checked = s.autoPause;
    $('pauseAfter').disabled = !s.autoPause;
    document.body.dataset.theme = s.theme;
    document.body.dataset.density = s.density;
    document.body.classList.toggle('eco', s.eco);
  });
})();
