/* Biblioteca de wallpapers salvos e pasta local monitorada. */
(function () {
  'use strict';
  const Store = window.WallpaperStore;
  const $ = (id) => document.getElementById(id);
  const gallery = $('gallery'), folderList = $('folderList'), folderInfo = $('folderInfo');
  const pickBtn = $('pickFolder'), dropBtn = $('dropFolder'), autoOpt = $('optAuto');
  const TYPE = /\.(mp4|gif)$/i;
  const thumbs = new Map();
  const panel = $('panel');
  let queue = Promise.resolve(); // uma miniatura por vez
  let dir = null, files = [], shownKey = null, scanning = false;
  const pending = new WeakMap();
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      seen.unobserve(e.target);
      const load = pending.get(e.target);
      if (load) load();
    }
  });
  const forget = (list) => list.querySelectorAll('.card').forEach((c) => seen.unobserve(c));
  const say = (text) => { folderInfo.textContent = text; };

  async function makeThumb(blob, isGif) {
    const url = URL.createObjectURL(blob);
    const el = document.createElement(isGif ? 'img' : 'video');
    let timeout = 0;
    try {
      await new Promise((ok, fail) => {
        timeout = setTimeout(fail, 8000); // arquivo com defeito não trava a fila
        el.addEventListener(isGif ? 'load' : 'seeked', ok, { once: true });
        el.addEventListener('error', fail, { once: true });
        if (!isGif) { el.muted = true; el.preload = 'auto'; el.addEventListener('loadeddata', () => { el.currentTime = 0.1; }, { once: true }); }
        el.src = url;
      });
      const c = Object.assign(document.createElement('canvas'), { width: 160, height: 90 });
      c.getContext('2d').drawImage(el, 0, 0, 160, 90);
      return c;
    } catch (e) {
      return null;
    } finally {
      clearTimeout(timeout);
      el.removeAttribute('src');
      if (!isGif) el.load(); // libera o decodificador
      URL.revokeObjectURL(url);
    }
  }

  function card(name, key, getFile, onDelete) {
    const box = document.createElement('div');
    box.className = 'card';
    const use = document.createElement('button');
    use.type = 'button';
    use.title = name;
    use.textContent = name;
    use.addEventListener('click', () => apply(getFile));
    box.append(use);
    if (onDelete) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'del';
      del.textContent = '×';
      del.setAttribute('aria-label', 'Excluir ' + name);
      del.addEventListener('click', (e) => { e.stopPropagation(); onDelete(); });
      box.append(del);
    }
    const show = (c) => { if (c) use.replaceChildren(c); };
    if (thumbs.has(key)) show(thumbs.get(key));
    else {
      pending.set(box, () => {
        queue = queue.then(async () => {
          if (panel.hidden || !box.isConnected) return;
          const c = await makeThumb(await getFile(), /gif$/i.test(name));
          thumbs.set(key, c);
          show(c);
        }).catch(() => {});
      });
      seen.observe(box);
    }
    return box;
  }

  async function apply(getFile) {
    try {
      const file = await getFile();
      const type = await Store.detectType(file);
      if (!type) throw new Error('tipo');
      await Store.saveCustom(file, type);
    } catch (e) {
      say('Não foi possível usar este arquivo.');
    }
  }

  function renderFolder() {
    if (panel.hidden) return;
    forget(folderList);
    folderList.replaceChildren(...files.map((h) => card(h.name, dir.name + '/' + h.name, () => h.getFile())));
  }

  async function renderLibrary() {
    if (panel.hidden) return; // com o painel fechado, nada é montado
    const items = await Store.libraryList();
    forget(gallery); gallery.replaceChildren(...items.map((it) => card(it.name, it.id, async () => new File([it.blob], it.name), async () => {
      await Store.libraryRemove(it.id);
      renderLibrary();
    })));
    if (!items.length) gallery.textContent = 'Os arquivos que você adicionar aparecem aqui.';
  }

  async function scan(force) {
    if (!dir || scanning) return;
    scanning = true;
    try {
      if (await dir.queryPermission({ mode: 'read' }) !== 'granted') {
        say('Acesso à pasta "' + dir.name + '" expirou.');
        pickBtn.textContent = 'Reconectar pasta';
        return;
      }
      pickBtn.textContent = 'Trocar pasta';
      const found = [];
      for await (const h of dir.values()) if (h.kind === 'file' && TYPE.test(h.name)) found.push(h);
      found.sort((a, b) => a.name.localeCompare(b.name));
      const key = JSON.stringify(found.map((h) => h.name));
      if (!force && key === shownKey) return;
      shownKey = key;
      files = found;

      const { folderSeen } = await chrome.storage.local.get('folderSeen');
      if (folderSeen && (await Store.getSettings()).autoNewest) {
        const fresh = [];
        for (const h of files) if (!folderSeen.includes(h.name)) fresh.push({ h, f: await h.getFile() });
        fresh.sort((a, b) => b.f.lastModified - a.f.lastModified);
        // arquivo ainda sendo copiado fica para a próxima leitura
        if (fresh.length) {
          const f = fresh[0].f;
          if (Date.now() - f.lastModified < 3000 || !f.size) { shownKey = null; return; }
          await apply(async () => f);
        }
      }
      await chrome.storage.local.set({ folderSeen: files.map((h) => h.name) });
      say(dir.name + ': ' + files.length + ' arquivo(s)');
      renderFolder();
    } catch (e) {
      say('Não foi possível ler a pasta.');
    } finally {
      scanning = false;
      dropBtn.hidden = !dir;
    }
  }

  pickBtn.addEventListener('click', async () => {
    if (!window.showDirectoryPicker) {
      say('O Brave bloqueia pastas por padrão. Ative brave://flags/#file-system-access-api, reinicie o navegador e tente de novo.');
      return;
    }
    try {
      const expired = dir && await dir.queryPermission({ mode: 'read' }) !== 'granted';
      if (!expired || await dir.requestPermission({ mode: 'read' }) !== 'granted') {
        dir = await window.showDirectoryPicker({ id: 'wallpapers', mode: 'read' });
        await chrome.storage.local.remove('folderSeen');
        await Store.setFolder(dir);
      }
      shownKey = null;
      await scan(true);
    } catch (e) {
      if (e.name !== 'AbortError') say('Não foi possível abrir a pasta.');
    }
  });

  dropBtn.addEventListener('click', async () => {
    dir = null;
    files = [];
    shownKey = null;
    await Store.setFolder(null);
    await chrome.storage.local.remove('folderSeen');
    forget(folderList);
    folderList.replaceChildren();
    say('');
    pickBtn.textContent = 'Escolher pasta';
    dropBtn.hidden = true;
  });

  autoOpt.addEventListener('change', () => Store.setSettings({ autoNewest: autoOpt.checked }));
  window.Layout.onSettings((s) => { autoOpt.checked = s.autoNewest; });

  window.Library = {
    show() { renderLibrary().catch(() => {}); if (dir) renderFolder(); },
    async add(file, type) { await Store.libraryAdd(file, type); await renderLibrary(); }
  };

  let beat = 0;
  setInterval(() => {
    const slow = document.body.classList.contains('eco') && ++beat % 6; // eco: a cada 30 s
    if (!document.hidden && !slow) scan(false);
  }, 5000);
  Store.getFolder().then((h) => { dir = h || null; return scan(true); }).catch(() => {});
})();
