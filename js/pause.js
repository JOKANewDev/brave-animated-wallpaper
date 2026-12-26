/* Pausa o wallpaper 30 s depois de a aba ficar visível. Clique ou tecla retoma. */
(function () {
  'use strict';
  const stage = document.getElementById('stage');
  let seconds = 30, enabled = true, timer = 0, frozen = null;

  function resume() {
    if (frozen) { frozen.remove(); frozen = null; }
    const v = stage.querySelector('video');
    if (v && v.paused && !document.hidden) v.play().catch(() => {});
  }

  function pause() {
    const v = stage.querySelector('video');
    if (v) return v.pause();
    const img = stage.querySelector('img'); // GIF: cobre com um quadro parado
    if (!img || !img.naturalWidth || frozen) return;
    frozen = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight, className: 'media ready smooth' });
    frozen.getContext('2d').drawImage(img, 0, 0);
    stage.appendChild(frozen);
  }

  function restart() {
    clearTimeout(timer);
    resume();
    if (enabled && !document.hidden) timer = setTimeout(pause, seconds * 1000);
  }

  document.addEventListener('visibilitychange', restart);
  document.addEventListener('pointerdown', restart);
  document.addEventListener('keydown', restart);
  window.addEventListener('wallpaper:status', restart);
  window.Layout.onSettings((s) => {
    if (s.autoPause === enabled && Number(s.pauseAfter) === seconds && timer) return;
    seconds = Number(s.pauseAfter);
    enabled = s.autoPause;
    restart();
  });
})();
