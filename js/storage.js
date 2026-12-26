/*
 * Persistência.
 *  - Wallpaper (Blob): IndexedDB da extensão (arquivo real, sem base64).
 *  - Metadados, configurações e favoritos: chrome.storage.local.
 * Nenhuma URL blob: é guardada; ela só é criada em memória ao exibir.
 */
(function (root) {
  'use strict';

  const C = root.WallpaperCommon;

  const DB_NAME = 'brave-animated-wallpaper';
  const DB_VERSION = 2;
  const STORE = 'files';
  const BLOB_KEY = 'current';
  const META_KEY = 'wallpaper';
  const SETTINGS_KEY = 'settings';
  const LINKS_KEY = 'links';
  const DEFAULT_SRC = 'assets/default/default.mp4';
  const DEFAULT_META = Object.freeze({ mode: 'default', type: 'mp4', name: '', size: 0, rev: 0 });
  const MIME = { mp4: 'video/mp4', gif: 'image/gif' };

  // ---------- IndexedDB ----------

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        for (const s of [STORE, 'library', 'handles']) {
          if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Falha ao abrir o banco.'));
      req.onblocked = () => reject(new Error('Banco bloqueado.'));
    });
  }

  async function run(mode, op, name = STORE) {
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(name, mode);
        const request = op(tx.objectStore(name));
        tx.oncomplete = () => resolve(request.result);
        tx.onerror = () => reject(tx.error || new Error('Falha na transação.'));
        tx.onabort = () => reject(tx.error || new Error('Transação cancelada.'));
      });
    } finally {
      db.close();
    }
  }

  // ---------- Wallpaper ----------

  async function getState() {
    const data = await chrome.storage.local.get(META_KEY);
    return Object.assign({}, DEFAULT_META, data[META_KEY]);
  }

  async function setState(partial) {
    const current = await getState();
    const next = Object.assign({}, current, partial, { rev: (current.rev || 0) + 1 });
    await chrome.storage.local.set({ [META_KEY]: next });
    return next;
  }

  async function loadBlob() {
    const blob = await run('readonly', (store) => store.get(BLOB_KEY));
    return blob || null;
  }

  /** Identifica o tipo real pelo conteúdo ("mp4", "gif" ou null). */
  async function detectType(file) {
    const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    let ascii = '';
    for (let i = 0; i < head.length; i++) ascii += String.fromCharCode(head[i]);
    if (ascii.startsWith('GIF87a') || ascii.startsWith('GIF89a')) return 'gif';
    if (ascii.slice(4, 8) === 'ftyp') return 'mp4';
    return null;
  }

  /** Grava o arquivo e só então atualiza os metadados. */
  async function saveCustom(file, type) {
    if (!MIME[type]) throw new Error('Tipo inválido.');
    const blob = file.slice(0, file.size, MIME[type]);
    await run('readwrite', (store) => store.put(blob, BLOB_KEY));
    return setState({ mode: 'custom', type, name: file.name || '', size: file.size });
  }

  /** Nenhum wallpaper: tela preta. Atualiza os metadados antes de apagar o arquivo. */
  async function removeWallpaper() {
    const state = await setState({ mode: 'none', name: '', size: 0 });
    await run('readwrite', (store) => store.delete(BLOB_KEY));
    return state;
  }

  async function restoreDefault() {
    const state = await setState({ mode: 'default', type: 'mp4', name: '', size: 0 });
    await run('readwrite', (store) => store.delete(BLOB_KEY));
    return state;
  }

  // ---------- Biblioteca e pasta ----------

  async function libraryList() {
    return run('readonly', (s) => s.getAll(), 'library');
  }

  async function libraryAdd(file, type) {
    const id = file.name + ':' + file.size; // evita duplicados
    const blob = file.slice(0, file.size, MIME[type]);
    await run('readwrite', (s) => s.put({ id, name: file.name, type, blob }, id), 'library');
  }

  const libraryRemove = (id) => run('readwrite', (s) => s.delete(id), 'library');
  const getFolder = () => run('readonly', (s) => s.get('folder'), 'handles');
  const setFolder = (h) => run('readwrite', (s) => (h ? s.put(h, 'folder') : s.delete('folder')), 'handles');

  // ---------- Configurações da interface ----------

  function pos(value, fallback) {
    return C.POSITIONS.includes(value) ? value : fallback;
  }

  function pick(value, list, fallback) {
    return list.includes(value) ? value : fallback;
  }

  function num(v, min, max, fallback) {
    const n = v === undefined || v === '' || isNaN(v) ? fallback : Number(v);
    return String(Math.min(max, Math.max(min, n)));
  }

  function normalizeSettings(raw) {
    const r = raw || {};
    const engine = r.engine === 'custom' || C.ENGINES[r.engine] ? r.engine : 'brave';
    return {
      fps: pick(r.fps, ['native', '60', '120'], 'native'),
      autoNewest: r.autoNewest !== false,
      uiFont: pick(r.uiFont, ['system', 'clean', 'round', 'serif', 'mono'], 'system'),
      autoPause: r.autoPause !== false,
      suggest: r.suggest !== false,
      autoFocus: r.focusRedirect === true,
      focusRedirect: r.focusRedirect === true,
      gfont: typeof r.gfont === 'string' ? r.gfont : '',
      fontUrl: /^https:/.test(r.fontUrl) ? r.fontUrl : ((/href="(https:[^"]+)"/.exec(r.fontUrl) || [])[1] || ''),
      fontName: String(r.fontName || '').slice(0, 60),
      fontWeight: pick(r.fontWeight, ['300', '400', '600'], '400'),
      fontSize: pick(r.fontSize, ['13', '14', '16'], '14'),
      accent: /^#[0-9a-f]{6}$/i.test(r.accent) ? r.accent : '#8fb3c4',
      radius: num(r.radius, 0, 24, 16),
      panelBlur: num(r.panelBlur, 0, 30, 20),
      pauseAfter: num(r.pauseAfter, 10, 120, 30),
      eco: r.eco === true,
      theme: pick(r.theme, ['oled', 'slate', 'light'], 'slate'),
      density: pick(r.density, ['comfort', 'compact'], 'comfort'),
      cardStyle: pick(r.cardStyle, ['glass', 'solid', 'outline', 'clear'], 'glass'),
      blur: String(Math.min(20, Math.max(0, Number(r.blur) || 0))),
      bright: String(Math.min(130, Math.max(40, Number(r.bright) || 100))),
      vignette: r.vignette === true,
      tabIcon: pick(r.tabIcon, ['meu', 'branco', 'contorno', 'gradiente'], 'meu'),
      clock: r.clock === true,
      hour12: r.hour12 === true,
      seconds: r.seconds === true,
      clockPos: pos(r.clockPos, 'center'),
      clockFont: pick(r.clockFont, Object.keys(C.CLOCK_FONTS), 'light'),
      clockSize: pick(r.clockSize, C.CLOCK_SIZES, 'm'),
      clockColor: pick(r.clockColor, C.CLOCK_COLORS, 'white'),
      clockDate: r.clockDate === true,
      shade: pick(r.shade, C.LEVELS, 'off'),
      favorites: r.favorites === true,
      favoritesPos: pos(r.favoritesPos, 'bottom-center'),
      favSize: pick(r.favSize, C.ICON_SIZES, 'm'),
      favNames: r.favNames === true,
      favTile: pick(r.favTile, C.LEVELS, 'mid'),
      search: r.search === true,
      searchPos: pos(r.searchPos, 'center'),
      searchTile: pick(r.searchTile, C.LEVELS, 'mid'),
      engine,
      customEngine: typeof r.customEngine === 'string' ? r.customEngine.trim().slice(0, 300) : '',
      placeholder: typeof r.placeholder === 'string' ? r.placeholder.trim().slice(0, 40) : 'Pesquisar'
    };
  }

  async function getSettings() {
    const data = await chrome.storage.local.get(SETTINGS_KEY);
    return normalizeSettings(data[SETTINGS_KEY]);
  }

  let pending = Promise.resolve();
  function setSettings(partial) {
    const job = pending.then(() => writeSettings(partial));
    pending = job.catch(() => {});
    return job;
  }

  async function writeSettings(partial) {
    const next = normalizeSettings(Object.assign({}, await getSettings(), partial));
    await chrome.storage.local.set({ [SETTINGS_KEY]: next });
    return next;
  }

  // ---------- Favoritos ----------

  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function normalizeLinks(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (const item of raw) {
      if (!item) continue;
      const url = C.normalizeUrl(item.url);
      if (!url) continue;
      const name = String(item.name == null ? '' : item.name).trim().slice(0, 30) || C.hostLabel(url);
      out.push({ id: String(item.id || newId()), name, url });
      if (out.length >= C.MAX_LINKS) break;
    }
    return out;
  }

  async function getLinks() {
    const data = await chrome.storage.local.get(LINKS_KEY);
    return normalizeLinks(data[LINKS_KEY]);
  }

  async function setLinks(list) {
    const next = normalizeLinks(list);
    await chrome.storage.local.set({ [LINKS_KEY]: next });
    return next;
  }

  const api = {
    META_KEY,
    SETTINGS_KEY,
    LINKS_KEY,
    DEFAULT_SRC,
    libraryList,
    libraryAdd,
    libraryRemove,
    getFolder,
    setFolder,
    getState,
    loadBlob,
    detectType,
    saveCustom,
    removeWallpaper,
    restoreDefault,
    normalizeSettings,
    getSettings,
    setSettings,
    normalizeLinks,
    getLinks,
    setLinks
  };

  root.WallpaperStore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
