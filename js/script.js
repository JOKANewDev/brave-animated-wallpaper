/*
 * Exibe o wallpaper em tela cheia (vídeo MP4 ou GIF).
 * Em caso de erro, a tela permanece preta.
 */
(function () {
  'use strict';

  const Store = window.WallpaperStore;
  const stage = document.getElementById('stage');

  let token = 0;       // descarta renderizações antigas
  let node = null;     // <video> ou <img> atual
  let objectUrl = null; // URL temporária, só em memória
  let stale = false;    // wallpaper mudou com a aba oculta

  const api = { status: { ok: true, reason: null } };
  window.Wallpaper = api;

  function setStatus(ok, reason) {
    api.status = { ok, reason: reason || null };
    window.dispatchEvent(new CustomEvent('wallpaper:status', { detail: api.status }));
  }

  function teardown() {
    if (node) {
      if (node.tagName === 'VIDEO') {
        node.pause();
        node.removeAttribute('src');
        node.load(); // libera o decodificador
      } else {
        node.removeAttribute('src');
      }
      node.remove();
      node = null;
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      objectUrl = null;
    }
  }

  function fail(reason) {
    teardown();
    setStatus(false, reason);
  }

  function mount(el, src, readyEvent, myToken) {
    el.className = 'media';
    el.addEventListener(readyEvent, () => {
      if (myToken !== token) return;
      el.classList.add('ready');
      setStatus(true);
    }, { once: true });
    el.addEventListener('error', () => {
      if (myToken !== token) return;
      fail('unsupported');
    });
    node = el;
    stage.appendChild(el);
    el.src = src;
  }

  function buildVideo() {
    const v = document.createElement('video');
    v.muted = true;
    v.defaultMuted = true;
    v.setAttribute('muted', '');
    v.autoplay = true;
    v.loop = true;
    v.playsInline = true;
    v.controls = false;
    v.preload = document.body.classList.contains('eco') ? 'metadata' : 'auto';
    v.disablePictureInPicture = true;
    v.disableRemotePlayback = true;
    v.setAttribute('aria-hidden', 'true');
    return v;
  }

  function buildImage() {
    const img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    return img;
  }

  async function render() {
    const myToken = ++token;
    try {
      const state = await Store.getState();
      if (myToken !== token) return;

      teardown();

      if (state.mode === 'none') {
        setStatus(true);
        return;
      }

      let src;
      let type;
      if (state.mode === 'custom') {
        const blob = await Store.loadBlob();
        if (myToken !== token) return;
        if (!blob) {
          fail('missing');
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        src = objectUrl;
        type = state.type;
      } else {
        src = Store.DEFAULT_SRC;
        type = 'mp4';
      }

      if (type === 'gif') {
        mount(buildImage(), src, 'load', myToken);
      } else {
        const video = buildVideo();
        mount(video, src, 'loadeddata', myToken);
        const p = video.play();
        if (p && p.catch) p.catch(() => { /* o evento error trata falhas reais */ });
      }
    } catch (err) {
      if (myToken === token) fail('error');
    }
  }

  // Economiza recursos: pausa o vídeo quando a aba não está visível.
  document.addEventListener('visibilitychange', () => {
    if (stale && !document.hidden) {
      stale = false;
      render();
      return;
    }
    if (!node || node.tagName !== 'VIDEO') return;
    if (document.hidden) {
      node.pause();
    } else {
      const p = node.play();
      if (p && p.catch) p.catch(() => {});
    }
  });

  // Mantém várias abas sincronizadas quando o wallpaper muda.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[Store.META_KEY]) return;
    if (document.hidden) stale = true; // abas ocultas não carregam o vídeo
    else render();
  });

  api.render = render;
  render();
})();
