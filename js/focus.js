/* O Chromium deixa o foco na barra de endereço; recarregar a página uma vez o traz para cá. */
(function () {
  'use strict';
  try {
    if (localStorage.getItem('focusRedirect') === '1' && location.search !== '?focus') location.replace('newtab.html?focus');
  } catch (e) { /* sem localStorage: segue sem foco automático */ }
})();
