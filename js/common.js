/* Constantes e funções puras compartilhadas (sem acesso a DOM ou storage). */
(function (root) {
  'use strict';

  const POSITIONS = [
    'top-left', 'top-center', 'top-right',
    'middle-left', 'center', 'middle-right',
    'bottom-left', 'bottom-center', 'bottom-right'
  ];

  const POSITION_LABELS = {
    'top-left': 'Superior esquerdo',
    'top-center': 'Superior central',
    'top-right': 'Superior direito',
    'middle-left': 'Meio à esquerda',
    'center': 'Centro',
    'middle-right': 'Meio à direita',
    'bottom-left': 'Inferior esquerdo',
    'bottom-center': 'Inferior central',
    'bottom-right': 'Inferior direito'
  };

  const ENGINES = {
    brave: { name: 'Brave Search', url: 'https://search.brave.com/search?q=%s' },
    google: { name: 'Google', url: 'https://www.google.com/search?q=%s' },
    duckduckgo: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s' },
    bing: { name: 'Bing', url: 'https://www.bing.com/search?q=%s' },
    ecosia: { name: 'Ecosia', url: 'https://www.ecosia.org/search?q=%s' }
  };

  const MAX_LINKS = 14;

  // Fontes do sistema (nada é baixado). O CSS define a família de cada uma.
  const CLOCK_FONTS = {
    light: 'Fina',
    regular: 'Normal',
    bold: 'Negrito',
    mono: 'Monoespaçada',
    serif: 'Serifada',
    condensed: 'Condensada'
  };
  const CLOCK_SIZES = ['s', 'm', 'l', 'xl'];
  const CLOCK_COLORS = ['white', 'black', 'blue', 'amber'];
  const ICON_SIZES = ['s', 'm', 'l'];
  const LEVELS = ['off', 'low', 'mid', 'high']; // sem, leve, médio, forte

  /** Retorna uma URL http(s) válida ou null. Aceita "youtube.com" sem esquema. */
  function normalizeUrl(input) {
    let s = String(input == null ? '' : input).trim();
    if (!s) return null;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
    let u;
    try { u = new URL(s); } catch (e) { return null; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (!u.hostname) return null;
    return u.href;
  }

  function hostLabel(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return url; }
  }

  /** Um modelo de busca válido é http(s) e contém %s onde vai o texto. */
  function validTemplate(t) {
    if (typeof t !== 'string' || !t.includes('%s')) return false;
    try {
      const u = new URL(t.split('%s').join('x'));
      return u.protocol === 'http:' || u.protocol === 'https:';
    } catch (e) { return false; }
  }

  function buildSearchUrl(settings, query) {
    let tpl = ENGINES.brave.url;
    if (settings.engine === 'custom' && validTemplate(settings.customEngine)) {
      tpl = settings.customEngine;
    } else if (ENGINES[settings.engine]) {
      tpl = ENGINES[settings.engine].url;
    }
    return tpl.split('%s').join(encodeURIComponent(query));
  }

  /** Texto digitado → endereço (se parecer um site) ou busca. */
  function resolveInput(text, settings) {
    const t = String(text == null ? '' : text).trim();
    if (!t) return null;
    if (/^https?:\/\/\S+$/i.test(t) ||
        /^(localhost|[^\s\/?#:]+\.[a-z]{2,})(:\d+)?([\/?#]\S*)?$/i.test(t)) {
      const url = normalizeUrl(t);
      if (url) return url;
    }
    return buildSearchUrl(settings, t);
  }

  const api = { POSITIONS, POSITION_LABELS, ENGINES, MAX_LINKS, CLOCK_FONTS, CLOCK_SIZES, CLOCK_COLORS, ICON_SIZES, LEVELS, normalizeUrl, hostLabel, validTemplate, buildSearchUrl, resolveInput };
  root.WallpaperCommon = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
