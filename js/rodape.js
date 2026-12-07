/* Selo Dourado — rodapé (site inteiro e área do cliente). Textos e destinos vêm de config.json > rodape.
   - RAZAO_SOCIAL_RODAPE / CONTATO_RODAPE: texto público do rodapé (edite só no config.json).
   - GESTOR_URL_PRODUCAO: destino do link discreto "Área do Gestor" no site oficial (contenção protegida por login Google).
   - Na prévia (*.selo-dourado.pages.dev) o gestor aponta para a demonstração fictícia e a área do cliente para a demo do Renan. */
(function () {
  'use strict';
  // Pacote do site oficial (meta selo-modo=producao) usa sempre os links de produção, mesmo num endereço *.pages.dev.
  var PREVIA = /\.selo-dourado\.pages\.dev$/.test(location.hostname) && !document.querySelector('meta[name="selo-modo"][content="producao"]');
  var PADRAO = { GESTOR_URL_PRODUCAO: 'https://gestor.gruporeisglobal.com/', GESTOR_URL_PREVIA: '/demo-gestor/', CLIENTE_URL: '/cliente/', CLIENTE_URL_PREVIA: '/cliente/?demo=renan' };
  function aplicar(r) {
    r = r || {};
    document.querySelectorAll('[data-rodape]').forEach(function (el) { var v = r[el.getAttribute('data-rodape')]; if (typeof v === 'string' && v.trim()) el.textContent = v.trim(); });
    var g = PREVIA ? (r.GESTOR_URL_PREVIA || PADRAO.GESTOR_URL_PREVIA) : (r.GESTOR_URL_PRODUCAO || PADRAO.GESTOR_URL_PRODUCAO);
    var c = PREVIA ? (r.CLIENTE_URL_PREVIA || PADRAO.CLIENTE_URL_PREVIA) : (r.CLIENTE_URL || PADRAO.CLIENTE_URL);
    if (/^(https:\/\/|\/(?!\/))/.test(g) && !/^\/gestor/i.test(g)) document.querySelectorAll('[data-link-gestor]').forEach(function (a) { a.href = g; });
    if (/^\/(?!\/)/.test(c)) document.querySelectorAll('[data-link-cliente]').forEach(function (a) { a.href = c; if (PREVIA) a.title = 'Na prévia: demonstração com dados fictícios'; });
    document.querySelectorAll('.rodape-selo').forEach(function (img) {
      img.addEventListener('error', function () { if (img.dataset.fallback && img.src.indexOf(img.dataset.fallback) < 0) img.src = img.dataset.fallback; else img.hidden = true; }, { once: false });
    });
  }
  function iniciar() {
    fetch('/config.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { aplicar(j && j.rodape); }, function () { aplicar(null); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  window.SeloRodape = { previa: PREVIA };
})();
