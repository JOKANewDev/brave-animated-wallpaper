/*
 * Relógio opcional. Um único timer alinhado ao segundo/minuto;
 * parado enquanto a aba está oculta ou o relógio desligado.
 */
(function () {
  'use strict';

  const Store = window.WallpaperStore;
  const el = document.getElementById('clock');
  const timeEl = document.getElementById('clockTime');
  const dateEl = document.getElementById('clockDate');

  let settings = Store.normalizeSettings(null);
  let formatter = null;
  let dateFormatter = null;
  let timer = 0;
  let last = '';
  let lastDate = '';
  let appliedKey = '';

  function makeFormatter(s) {
    const opts = {
      hour: s.hour12 ? 'numeric' : '2-digit',
      minute: '2-digit',
      hourCycle: s.hour12 ? 'h12' : 'h23'
    };
    if (s.seconds) opts.second = '2-digit';
    return new Intl.DateTimeFormat(undefined, opts);
  }

  function stop() {
    clearTimeout(timer);
    timer = 0;
  }

  function tick() {
    stop();
    if (!settings.clock || document.hidden) return;

    const now = new Date();
    const text = formatter.format(now);
    if (text !== last) { // só toca no DOM quando o texto muda
      timeEl.textContent = text;
      last = text;
    }
    if (settings.date) {
      const d = dateFormatter.format(now);
      if (d !== lastDate) {
        dateEl.textContent = d;
        lastDate = d;
      }
    }
    const step = settings.seconds ? 1000 : 60000;
    timer = setTimeout(tick, step - (now.getTime() % step) + 15);
  }

  function apply(next) {
    if (next.eco) next = Object.assign({}, next, { seconds: false }); // 1 atualização por minuto
    // Ignora mudanças que não afetam o relógio (posição, pesquisa, favoritos…).
    const key = [next.clock, next.hour12, next.seconds, next.clockDate].join('|');
    if (key === appliedKey) return;
    appliedKey = key;

    settings = Object.assign({}, next, { date: next.clockDate });
    last = '';
    lastDate = '';
    el.hidden = !settings.clock;
    dateEl.hidden = !settings.date;
    dateEl.textContent = '';
    if (settings.clock) {
      formatter = makeFormatter(settings);
      dateFormatter = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    } else {
      timeEl.textContent = '';
    }
    tick();
  }

  document.addEventListener('visibilitychange', tick);

  window.Clock = { format: (date, s) => makeFormatter(Store.normalizeSettings(s)).format(date) };
  window.Layout.onSettings(apply);
})();
