/* 60/120 fps: desenha o vídeo num canvas misturando o quadro anterior e o atual. */
(function () {
  'use strict';
  const stage = document.getElementById('stage');
  let fps = 'native', video = null, canvas = null, raf = 0, run = 0;

  function stop() {
    run++;
    cancelAnimationFrame(raf);
    if (video) video.onplay = video.onpause = null;
    if (canvas) canvas.remove();
    canvas = video = null;
  }

  function start() {
    stop();
    const v = stage.querySelector('video');
    if (fps === 'native' || !v || !v.videoWidth || !v.requestVideoFrameCallback) return;
    video = v;
    const id = run;
    const scale = Math.min(1, Math.max(innerWidth * devicePixelRatio / v.videoWidth, innerHeight * devicePixelRatio / v.videoHeight));
    const make = () => Object.assign(document.createElement('canvas'), { width: Math.round(v.videoWidth * scale), height: Math.round(v.videoHeight * scale) });
    canvas = make();
    canvas.className = 'media ready smooth';
    let prev = make(), cur = make(), at = 0, dur = 1000 / 30, lastDraw = 0, lastMedia = 0, frames = 0;
    const ctx = canvas.getContext('2d', { alpha: false });

    const onFrame = (now, meta) => {
      if (id !== run) return;
      [prev, cur] = [cur, prev];
      cur.getContext('2d').drawImage(v, 0, 0, cur.width, cur.height);
      const d = (meta.mediaTime - lastMedia) * 1000;
      if (d > 0 && d < 200) dur = d;
      lastMedia = meta.mediaTime;
      at = now;
      if (++frames === 2) stage.appendChild(canvas);
      v.requestVideoFrameCallback(onFrame);
    };
    const draw = (now) => {
      if (id !== run) return;
      if (!v.isConnected) return stop();
      raf = requestAnimationFrame(draw);
      const step = 1000 / Number(fps);
      if (now - lastDraw < step - 1 || frames < 2) return;
      lastDraw = now;
      ctx.globalAlpha = 1;
      ctx.drawImage(prev, 0, 0);
      ctx.globalAlpha = Math.min(1, Math.max(0, (now - at) / dur));
      ctx.drawImage(cur, 0, 0);
    };
    v.requestVideoFrameCallback(onFrame);
    raf = requestAnimationFrame(draw);
    // vídeo pausado: nada a redesenhar
    v.onpause = () => cancelAnimationFrame(raf);
    v.onplay = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };
  }

  window.addEventListener('wallpaper:status', start);
  window.Layout.onSettings((s) => {
    if (s.fps === fps) return;
    fps = s.fps;
    start();
  });
})();
