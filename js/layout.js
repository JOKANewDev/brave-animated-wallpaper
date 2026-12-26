/*
 * Grade 3×3: posiciona relógio, pesquisa e favoritos no canto, lado ou centro.
 * Também lê as configurações uma única vez e avisa os módulos quando mudam.
 */
(function () {
  'use strict';

  const Store = window.WallpaperStore;
  const cells = {};
  document.querySelectorAll('#layout .cell').forEach((c) => { cells[c.dataset.pos] = c; });

  // Ordem dentro de uma mesma célula: relógio, pesquisa, favoritos.
  const WIDGETS = [['clock', 'clockPos'], ['search', 'searchPos'], ['favs', 'favoritesPos']];

  const $ = (id) => document.getElementById(id);
  const shade = $('shade');
  const clockEl = $('clock');
  const favsEl = $('favs');
  const searchEl = $('search');

  const listeners = [];
  let current = null;
  let placedKey = '';

  function place(s) {
    const key = WIDGETS.map((w) => s[w[1]]).join('|');
    if (key === placedKey) return; // nada mudou de lugar
    placedKey = key;
    for (const [id, field] of WIDGETS) {
      const el = document.getElementById(id);
      (cells[s[field]] || cells.center).appendChild(el);
    }
  }

  function setData(el, key, value) {
    if (el.dataset[key] !== value) el.dataset[key] = value;
  }

  /** A aparência é só atributos data-*; o CSS faz o resto (sem estilos inline). */
  function applyAppearance(s) {
    setData(document.body, 'font', s.uiFont);
    shade.hidden = s.shade === 'off';
    setData(shade, 'level', s.shade);
    setData(clockEl, 'font', s.clockFont);
    setData(clockEl, 'size', s.clockSize);
    setData(clockEl, 'color', s.clockColor);
    setData(favsEl, 'size', s.favSize);
    setData(favsEl, 'names', s.favNames ? 'on' : 'off');
    setData(favsEl, 'tile', s.favTile);
    setData(searchEl, 'tile', s.searchTile);
  }

  function update(s) {
    current = s;
    place(s);
    applyAppearance(s);
    listeners.forEach((cb) => cb(s));
  }

  window.Layout = {
    /** Chama cb agora (se já carregado) e a cada mudança de configurações. */
    onSettings(cb) {
      listeners.push(cb);
      if (current) cb(current);
    }
  };

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[Store.SETTINGS_KEY]) {
      update(Store.normalizeSettings(changes[Store.SETTINGS_KEY].newValue));
    }
  });

  Store.getSettings().then(update).catch(() => {});
})();
