/*
 * Painel de configurações (engrenagem no canto inferior direito).
 * Seções: Wallpaper, Relógio, Favoritos e Busca.
 */
(function () {
  'use strict';

  const Store = window.WallpaperStore;
  const Common = window.WallpaperCommon;
  const $ = (id) => document.getElementById(id);

  const gear = $('gear');
  const panel = $('panel');
  const note = $('note');

  // Wallpaper
  const preview = $('preview');
  const info = $('info');
  const msg = $('msg');
  const btnMp4 = $('pickMp4');
  const btnGif = $('pickGif');
  const btnRemove = $('remove');
  const btnRestore = $('restore');
  const fileMp4 = $('fileMp4');
  const fileGif = $('fileGif');

  // Relógio
  const optClock = $('optClock');
  const optH24 = $('optH24');
  const optSec = $('optSec');
  const optDate = $('optDate');
  const clockFont = $('clockFont');

  // Favoritos e pesquisa
  const optFavs = $('optFavs');
  const optNames = $('optNames');
  const optSearch = $('optSearch');
  const engineSel = $('engine');
  const customRow = $('customRow');
  const customEngine = $('customEngine');
  const placeholderIn = $('placeholder');
  const linkList = $('linkList');
  const linkForm = $('linkForm');
  const linkName = $('linkName');
  const linkUrl = $('linkUrl');

  const tabButtons = Array.from(document.querySelectorAll('[data-tab]'));
  // Nova seção: um botão data-tab="x" e um bloco id="viewX" no HTML.
  const views = Object.fromEntries(tabButtons.map((b) => {
    const k = b.dataset.tab;
    return [k, $('view' + k[0].toUpperCase() + k.slice(1))];
  }));
  const pickers = Array.from(document.querySelectorAll('.picker'));
  const segs = Array.from(document.querySelectorAll('.seg'));

  const STATUS_TEXT = {
    unsupported: 'Não foi possível reproduzir este arquivo. Para vídeos, use MP4 em H.264.',
    missing: 'Arquivo não encontrado. Escolha o wallpaper novamente.',
    error: 'Erro ao carregar o wallpaper.'
  };

  let tab = 'wallpaper';
  let busy = false;
  let transient = '';
  let transientTimer = null;
  let previewUrl = null;
  let previewToken = 0;
  const flashTimers = new WeakMap();

  // ---------- utilidades ----------

  function formatSize(bytes) {
    if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(2).replace('.', ',') + ' GB';
    return (bytes / 1048576).toFixed(1).replace('.', ',') + ' MB';
  }

  /** Mensagem curta em um elemento, apagada depois de ms. */
  function flash(el, text, ms) {
    clearTimeout(flashTimers.get(el));
    el.textContent = text;
    if (text && ms) flashTimers.set(el, setTimeout(() => { el.textContent = ''; }, ms));
  }

  // ---------- seções ----------

  function showTab(name) {
    tab = name;
    tabButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === name)));
    Object.keys(views).forEach((k) => { views[k].hidden = k !== name; });
    flash(note, '');
    if (name === 'wallpaper') refresh(); else releasePreview();
  }

  tabButtons.forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

  // ---------- wallpaper ----------

  function showMessage(text, ms) {
    clearTimeout(transientTimer);
    transient = text;
    updateMessage();
    if (ms) {
      transientTimer = setTimeout(() => { transient = ''; updateMessage(); }, ms);
    }
  }

  function updateMessage() {
    if (transient) {
      msg.textContent = transient;
      return;
    }
    const st = window.Wallpaper && window.Wallpaper.status;
    msg.textContent = st && !st.ok ? (STATUS_TEXT[st.reason] || STATUS_TEXT.error) : '';
  }

  function releasePreview() {
    previewToken++;
    preview.replaceChildren();
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    }
  }

  async function buildPreview(state) {
    const myToken = ++previewToken;
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    }
    preview.replaceChildren();

    if (state.mode === 'none') {
      preview.textContent = 'Sem wallpaper';
      return;
    }

    let src;
    let type = state.type;
    if (state.mode === 'custom') {
      const blob = await Store.loadBlob();
      if (myToken !== previewToken) return;
      if (!blob) {
        preview.textContent = 'Arquivo ausente';
        return;
      }
      previewUrl = URL.createObjectURL(blob);
      src = previewUrl;
    } else {
      src = Store.DEFAULT_SRC;
      type = 'mp4';
    }

    if (type === 'gif') {
      const img = document.createElement('img');
      img.alt = '';
      img.src = src;
      preview.appendChild(img);
    } else {
      // Apenas um quadro estático, sem consumir recursos de reprodução.
      const v = document.createElement('video');
      v.muted = true;
      v.preload = 'metadata';
      v.setAttribute('aria-hidden', 'true');
      v.src = src + '#t=0.1';
      preview.appendChild(v);
    }
  }

  async function refresh() {
    const state = await Store.getState();

    if (state.mode === 'custom') {
      const label = state.type === 'gif' ? 'GIF' : 'MP4';
      info.textContent = state.name + ' (' + label + ', ' + formatSize(state.size) + ')';
    } else if (state.mode === 'none') {
      info.textContent = 'Nenhum wallpaper';
    } else {
      info.textContent = 'Wallpaper padrão';
    }

    btnRemove.disabled = busy || state.mode === 'none';
    btnRestore.disabled = busy || state.mode === 'default';
    btnMp4.disabled = busy;
    btnGif.disabled = busy;
    updateMessage();

    if (!panel.hidden && tab === 'wallpaper') await buildPreview(state);
  }

  function setBusy(value) {
    busy = value;
    btnMp4.disabled = value;
    btnGif.disabled = value;
    if (value) {
      btnRemove.disabled = true;
      btnRestore.disabled = true;
    }
  }

  async function handleFile(file, expected) {
    if (!file) return;
    setBusy(true);
    showMessage('Salvando…');
    try {
      const detected = await Store.detectType(file);
      if (!detected || (expected && detected !== expected)) {
        showMessage(expected === 'gif' ? 'Arquivo inválido: escolha um GIF.'
          : expected === 'mp4' ? 'Arquivo inválido: escolha um MP4.'
          : 'Arquivo inválido: use MP4 ou GIF.', 5000);
        return;
      }
      await Store.saveCustom(file, detected);
      await window.Library.add(file, detected);
      showMessage('Salvo.', 2000);
    } catch (err) {
      showMessage('Não foi possível salvar o arquivo. Verifique o espaço em disco.', 6000);
    } finally {
      setBusy(false);
      await refresh();
    }
  }

  async function runAction(action) {
    setBusy(true);
    try {
      await action();
      showMessage('');
    } catch (err) {
      showMessage('Não foi possível concluir a ação.', 5000);
    } finally {
      setBusy(false);
      await refresh();
    }
  }

  /** O primeiro vira o wallpaper; os demais entram só na biblioteca. */
  async function addFiles(list, expected) {
    await handleFile(list[0], expected);
    for (const file of list.slice(1)) {
      if (await Store.detectType(file) === expected) await window.Library.add(file, expected);
    }
  }

  $('close').addEventListener('click', () => closePanel());

  btnMp4.addEventListener('click', () => fileMp4.click());
  btnGif.addEventListener('click', () => fileGif.click());

  fileMp4.addEventListener('change', () => {
    const list = Array.from(fileMp4.files);
    fileMp4.value = '';
    addFiles(list, 'mp4');
  });
  fileGif.addEventListener('change', () => {
    const list = Array.from(fileGif.files);
    fileGif.value = '';
    addFiles(list, 'gif');
  });

  btnRemove.addEventListener('click', () => runAction(Store.removeWallpaper));
  btnRestore.addEventListener('click', () => runAction(Store.restoreDefault));

  // ---------- seletores de posição (grade 3×3) ----------

  pickers.forEach((picker) => {
    Common.POSITIONS.forEach((pos) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.pos = pos;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', 'false');
      b.setAttribute('aria-label', Common.POSITION_LABELS[pos]);
      picker.appendChild(b);
    });
    picker.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b && !b.disabled) saveOption({ [picker.dataset.key]: b.dataset.pos });
    });
  });

  // ---------- controles segmentados (tamanho, cor, fundo…) ----------

  segs.forEach((seg) => {
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', 'false'));
    seg.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b && !b.disabled) saveOption({ [seg.dataset.key]: b.dataset.val });
    });
  });

  Object.keys(Common.CLOCK_FONTS).forEach((key) => {
    const o = document.createElement('option');
    o.value = key;
    o.textContent = Common.CLOCK_FONTS[key];
    clockFont.appendChild(o);
  });

  // ---------- opções do relógio, favoritos e pesquisa ----------

  Object.keys(Common.ENGINES).concat('custom').forEach((key) => {
    const o = document.createElement('option');
    o.value = key;
    o.textContent = key === 'custom' ? 'Personalizado' : Common.ENGINES[key].name;
    engineSel.appendChild(o);
  });

  function saveOption(partial) {
    Store.setSettings(partial).catch(() => flash(note, 'Não foi possível salvar a opção.', 4000));
  }

  function applySettingsToUi(s) {
    optClock.checked = s.clock;
    optH24.checked = !s.hour12;
    optSec.checked = s.seconds;
    optDate.checked = s.clockDate;
    optH24.disabled = !s.clock;
    optSec.disabled = !s.clock;
    optDate.disabled = !s.clock;
    $('optPause').checked = s.autoPause;
    $('optFocus').checked = s.autoFocus;
    $('optFocus').disabled = !s.search;
    $('optSuggest').checked = s.suggest;
    $('optSuggest').disabled = !s.search;
    $('uiFont').value = s.uiFont;
    clockFont.value = s.clockFont;
    clockFont.disabled = !s.clock;

    optFavs.checked = s.favorites;
    optNames.checked = s.favNames;
    optNames.disabled = !s.favorites;
    optSearch.checked = s.search;
    engineSel.value = s.engine;
    customRow.hidden = s.engine !== 'custom';
    if (document.activeElement !== customEngine) customEngine.value = s.customEngine;
    if (document.activeElement !== placeholderIn) placeholderIn.value = s.placeholder;
    engineSel.disabled = !s.search;
    customEngine.disabled = !s.search;
    placeholderIn.disabled = !s.search;

    const enabledFor = {
      clockPos: s.clock, favoritesPos: s.favorites, searchPos: s.search,
      clockSize: s.clock, clockColor: s.clock,
      favSize: s.favorites, favTile: s.favorites,
      searchTile: s.search,
      shade: true, fps: true
    };
    segs.forEach((seg) => {
      const key = seg.dataset.key;
      seg.querySelectorAll('button').forEach((b) => {
        const on = b.dataset.val === s[key];
        b.classList.toggle('on', on);
        b.setAttribute('aria-checked', String(on));
        b.disabled = !enabledFor[key];
      });
    });
    pickers.forEach((picker) => {
      const key = picker.dataset.key;
      picker.querySelectorAll('button').forEach((b) => {
        const on = b.dataset.pos === s[key];
        b.classList.toggle('on', on);
        b.setAttribute('aria-checked', String(on));
        b.disabled = !enabledFor[key];
      });
    });
  }

  async function refreshOptions() {
    applySettingsToUi(await Store.getSettings());
  }

  for (const [id, key, prop] of [['optPause', 'autoPause', 'checked'], ['optSuggest', 'suggest', 'checked'], ['optFocus', 'focusRedirect', 'checked'], ['uiFont', 'uiFont', 'value']]) {
    $(id).addEventListener('change', () => saveOption({ [key]: $(id)[prop] }));
  }
  optClock.addEventListener('change', () => saveOption({ clock: optClock.checked }));
  optH24.addEventListener('change', () => saveOption({ hour12: !optH24.checked }));
  optSec.addEventListener('change', () => saveOption({ seconds: optSec.checked }));
  optDate.addEventListener('change', () => saveOption({ clockDate: optDate.checked }));
  clockFont.addEventListener('change', () => saveOption({ clockFont: clockFont.value }));
  optFavs.addEventListener('change', () => saveOption({ favorites: optFavs.checked }));
  optNames.addEventListener('change', () => saveOption({ favNames: optNames.checked }));
  optSearch.addEventListener('change', () => saveOption({ search: optSearch.checked }));
  engineSel.addEventListener('change', () => saveOption({ engine: engineSel.value }));
  placeholderIn.addEventListener('change', () => saveOption({ placeholder: placeholderIn.value }));

  customEngine.addEventListener('change', () => {
    const v = customEngine.value.trim();
    if (!v || Common.validTemplate(v)) {
      flash(note, '');
      saveOption({ customEngine: v });
    } else {
      flash(note, 'Use um endereço http(s) com %s no lugar do texto buscado.', 6000);
    }
  });

  // ---------- favoritos ----------

  function renderLinks(list) {
    linkList.replaceChildren();
    if (!list.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = 'Nenhum favorito ainda.';
      linkList.appendChild(li);
      return;
    }
    list.forEach((link, i) => {
      const li = document.createElement('li');

      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = link.name;
      name.title = link.url;

      const up = document.createElement('button');
      up.type = 'button';
      up.className = 'icon';
      up.textContent = '↑';
      up.disabled = i === 0;
      up.setAttribute('aria-label', 'Mover ' + link.name + ' para cima');
      up.addEventListener('click', () => mutateLinks((cur) => {
        const idx = cur.findIndex((l) => l.id === link.id);
        if (idx > 0) { const t = cur[idx - 1]; cur[idx - 1] = cur[idx]; cur[idx] = t; }
        return cur;
      }));

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'icon';
      del.textContent = '×';
      del.setAttribute('aria-label', 'Remover ' + link.name);
      del.addEventListener('click', () => mutateLinks((cur) => cur.filter((l) => l.id !== link.id)));

      li.append(name, up, del);
      linkList.appendChild(li);
    });
  }

  async function mutateLinks(fn) {
    try {
      await Store.setLinks(fn(await Store.getLinks()));
    } catch (err) {
      flash(note, 'Não foi possível salvar os favoritos.', 4000);
    }
  }

  linkForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = Common.normalizeUrl(linkUrl.value);
    if (!url) {
      flash(note, 'Endereço inválido. Exemplo: youtube.com', 4000);
      return;
    }
    const current = await Store.getLinks();
    if (current.length >= Common.MAX_LINKS) {
      flash(note, 'Limite de ' + Common.MAX_LINKS + ' favoritos.', 4000);
      return;
    }
    const name = linkName.value.trim().slice(0, 30) || Common.hostLabel(url);
    try {
      await Store.setLinks(current.concat({ name, url }));
      linkName.value = '';
      linkUrl.value = '';
      flash(note, '');
    } catch (err) {
      flash(note, 'Não foi possível salvar os favoritos.', 4000);
    }
  });

  // ---------- abrir / fechar ----------

  function openPanel() {
    panel.hidden = false;
    gear.setAttribute('aria-expanded', 'true');
    showTab(tab);
    window.Library.show();
  }

  function closePanel() {
    panel.hidden = true;
    gear.setAttribute('aria-expanded', 'false');
    releasePreview();
  }

  gear.addEventListener('click', (e) => {
    e.stopPropagation();
    if (panel.hidden) openPanel(); else closePanel();
  });

  document.addEventListener('click', (e) => {
    if (!panel.hidden && !panel.contains(e.target) && e.target !== gear && !gear.contains(e.target)) {
      closePanel();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) {
      closePanel();
      gear.focus();
    }
  });

  // Arrastar e soltar um MP4 ou GIF em qualquer parte da página.
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => {
    e.preventDefault();
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!file || busy) return;
    tab = 'wallpaper';
    if (panel.hidden) openPanel(); else showTab('wallpaper');
    handleFile(file, null);
  });

  // ---------- sincronização (outras abas ou este painel) ----------

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes[Store.META_KEY]) refresh();
    if (changes[Store.SETTINGS_KEY]) applySettingsToUi(Store.normalizeSettings(changes[Store.SETTINGS_KEY].newValue));
    if (changes[Store.LINKS_KEY]) renderLinks(Store.normalizeLinks(changes[Store.LINKS_KEY].newValue));
  });

  window.addEventListener('wallpaper:status', () => {
    // Um erro de reprodução tem prioridade sobre avisos temporários como "Salvo."
    if (window.Wallpaper && !window.Wallpaper.status.ok) {
      clearTimeout(transientTimer);
      transient = '';
    }
    updateMessage();
  });

  refresh();
  refreshOptions();
  Store.getLinks().then(renderLinks).catch(() => {});
})();
