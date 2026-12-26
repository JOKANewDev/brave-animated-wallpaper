/* Personalização: fonte, cores, cards, fundo e ícone da aba. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement.style;
  const PATH = 'M3 6a3 3 0 0 1 3-3h1v4H3zm6-3h9a3 3 0 0 1 3 3v1H9zm12 6v9a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V9z';
  const svg = (body) => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' + body + '</svg>');
  const ICONS = {
    meu: svg('<path fill="#8ab4f8" d="' + PATH + '"/>'),
    branco: svg('<path fill="#fff" d="' + PATH + '"/>'),
    contorno: svg('<path fill="none" stroke="#9aa0a6" stroke-width="1.6" d="' + PATH + '"/>'),
    gradiente: svg('<linearGradient id="g"><stop stop-color="#a78bfa"/><stop offset="1" stop-color="#38bdf8"/></linearGradient><path fill="url(#g)" d="' + PATH + '"/>')
  };
  let fontKey = '';

  async function loadFont(s) {
    const key = [s.gfont, s.fontUrl, s.fontName].join('|');
    if (key === fontKey) return;
    fontKey = key;
    document.querySelectorAll('link[data-font]').forEach((l) => l.remove());
    root.removeProperty('--user-font');
    const custom = s.fontUrl && s.fontName;
    const name = custom ? s.fontName : s.gfont;
    if (!name) return;
    $('fontState').textContent = 'Carregando fonte…';
    try {
      if (custom && /\.(woff2?|ttf|otf)(\?|$)/i.test(s.fontUrl)) {
        document.fonts.add(await new FontFace(name, 'url("' + encodeURI(s.fontUrl) + '")').load());
      } else {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.dataset.font = '1';
        link.href = custom ? s.fontUrl : 'https://fonts.googleapis.com/css2?family=' + name.replace(/ /g, '+') + ':wght@300;400;600&display=swap';
        await new Promise((ok, fail) => { link.onload = ok; link.onerror = fail; document.head.append(link); });
      }
      if (key !== fontKey) return;
      root.setProperty('--user-font', '"' + name.replace(/["\\]/g, '') + '"');
      $('fontState').textContent = '';
    } catch (e) {
      $('fontState').textContent = 'Não foi possível carregar a fonte.';
    }
  }

  const fields = ['gfont', 'fontUrl', 'fontName', 'fontWeight', 'fontSize', 'accent', 'radius', 'cardStyle', 'blur', 'bright'];
  fields.forEach((k) => $(k).addEventListener('change', () => window.WallpaperStore.setSettings({ [k]: $(k).value })));
  $('vignette').addEventListener('change', () => window.WallpaperStore.setSettings({ vignette: $('vignette').checked }));
  Object.keys(ICONS).forEach((k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.icon = k;
    b.title = k === 'meu' ? 'Meu ícone' : k;
    b.append(Object.assign(new Image(24, 24), { src: ICONS[k], alt: b.title }));
    b.addEventListener('click', () => window.WallpaperStore.setSettings({ tabIcon: k }));
    $('icons').append(b);
  });

  window.Layout.onSettings((s) => {
    fields.forEach((k) => { if (document.activeElement !== $(k)) $(k).value = s[k]; });
    $('vignette').checked = s.vignette;
    root.setProperty('--blur', s.blur + 'px');
    root.setProperty('--bright', s.bright + '%');
    root.setProperty('--fs', s.fontSize + 'px');
    root.setProperty('--fw', s.fontWeight);
    root.setProperty('--accent', s.accent);
    root.setProperty('--radius', s.radius + 'px');
    document.body.dataset.card = s.cardStyle;
    document.body.classList.toggle('vignette', s.vignette);
    document.querySelector('link[rel="icon"]').href = ICONS[s.tabIcon];
    Array.from($('icons').children).forEach((b) => b.classList.toggle('on', b.dataset.icon === s.tabIcon));
    loadFont(s);
  });
})();
