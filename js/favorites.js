/*
 * Barra de favoritos opcional.
 * Os ícones vêm do cache de favicons do próprio navegador (API _favicon);
 * se não houver ícone, aparece a inicial do nome.
 */
(function () {
  'use strict';

  const Store = window.WallpaperStore;
  const nav = document.getElementById('favs');

  let enabled = false;
  let links = [];
  let renderedKey = '';

  function faviconUrl(pageUrl) {
    const u = new URL(chrome.runtime.getURL('/_favicon/'));
    u.searchParams.set('pageUrl', pageUrl);
    u.searchParams.set('size', '32');
    return u.toString();
  }

  function build(link) {
    const a = document.createElement('a');
    a.href = link.url;
    a.target = '_self'; // favoritos abrem na mesma aba
    a.rel = 'noreferrer';
    a.title = link.name;
    a.setAttribute('aria-label', link.name);

    const letter = document.createElement('span');
    letter.textContent = (Array.from(link.name)[0] || '?').toUpperCase();

    const img = document.createElement('img');
    img.alt = '';
    img.hidden = true;
    img.decoding = 'async';
    img.draggable = false;
    img.addEventListener('load', () => { img.hidden = false; letter.hidden = true; });
    img.src = faviconUrl(link.url);

    const tile = document.createElement('span');
    tile.className = 'tile';
    tile.append(letter, img);

    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = link.name;

    a.append(tile, label);
    return a;
  }

  function render() {
    nav.hidden = !enabled || links.length === 0;
    if (!enabled) return; // desligado: não monta nada
    const key = JSON.stringify(links);
    if (key === renderedKey) return;
    renderedKey = key;
    nav.replaceChildren(...links.map(build));
  }

  window.Layout.onSettings((s) => {
    if (s.favorites === enabled) return;
    enabled = s.favorites;
    render();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[Store.LINKS_KEY]) {
      links = Store.normalizeLinks(changes[Store.LINKS_KEY].newValue);
      render();
    }
  });

  Store.getLinks().then((list) => { links = list; render(); }).catch(() => {});
})();
