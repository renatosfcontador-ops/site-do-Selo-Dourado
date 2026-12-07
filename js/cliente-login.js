/* Selo Dourado — login do cliente com o Google (Google Identity Services) e ida para a Área do cliente.
   O token do Google é conferido no SERVIDOR (/api/cliente/entrar). Este arquivo só abre a janela e repassa o token.
   Login simulado: só aparece se o servidor disser devLogin=true E o site estiver em localhost/127.0.0.1. */
(function () {
  'use strict';
  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  var cfg = null, pendente = null, gisPronto = null;
  // Site oficial sem GOOGLE_CLIENT_ID/Worker novo: o empacotador de produção põe <meta name="selo-area-cliente" content="em-breve">.
  // Nesse modo não chamamos /api/cliente/* (o Worker atual não tem essas rotas) e o carrinho segue pelo /api/pedido de sempre.
  var EM_BREVE = !!document.querySelector('meta[name="selo-area-cliente"][content="em-breve"]');
  // Busca a configuração só quando precisa (clique em Fazer pedido ou página /cliente/), para não pesar a vitrine.
  var _cfgP = null;
  function carregarConfig() { if (EM_BREVE) return Promise.resolve(cfg = null); if (!_cfgP) _cfgP = fetch('/api/cliente/config', { cache: 'no-store', credentials: 'same-origin' })
    .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
    .then(function (j) { cfg = j && j.ok ? j : null; return cfg; }, function () { cfg = null; _cfgP = null; return null; }); return _cfgP; }

  function $(id) { return document.getElementById(id); }
  function b64u(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function aviso(t) { var a = $('login-aviso'); if (a) a.textContent = t || ''; }
  function devLigado() { return !!(cfg && cfg.devLogin && LOCAL); }
  function googleLigado() { return !!(cfg && cfg.googleClientId); }

  function carregarGis() {
    if (gisPronto) return gisPronto;
    gisPronto = new Promise(function (ok, falha) {
      if (window.google && google.accounts && google.accounts.id) return ok();
      var s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.defer = true;
      s.onload = function () { ok(); }; s.onerror = function () { gisPronto = null; falha(new Error('gis')); };
      document.head.appendChild(s);
    });
    return gisPronto;
  }
  async function entrar(credential) {
    aviso('Confirmando sua conta Google…');
    var corpo = { credential: credential, consentimento: true };
    if (pendente) corpo.pedido = { itens: pendente.itens, nome: pendente.nome, whatsapp: pendente.whatsapp, email: pendente.email, cpf: pendente.cpf, ref: localStorage.getItem('selo.ref') || '' };
    try {
      var r = await fetch('/api/cliente/entrar', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok || !j.ok) throw new Error(j.erro || 'Não foi possível entrar agora.');
      if (pendente) { try { localStorage.removeItem('selo.carrinho'); sessionStorage.removeItem('selo.pedido.pendente'); } catch (e) {} }
      location.href = '/cliente/' + (j.pedido ? '?pedido=' + encodeURIComponent(j.pedido.numero) : '');
    } catch (e) { aviso(e.message || 'Não foi possível entrar agora. Tente de novo.'); }
  }
  function entrarDev() {
    // Usuário fictício, só para teste local. O servidor recusa este token fora de localhost ou sem CLIENTE_DEV_LOGIN=1.
    entrar('dev.' + b64u(JSON.stringify({ sub: 'ficticio-0001', email: 'cliente.ficticio@exemplo.com.br', name: 'Cliente Fictício da Silva' })));
  }
  function botaoPrevia(alvo) {
    // Prévia (sem Google configurado de propósito): leva à área do cliente de demonstração, com dados fictícios.
    if (!alvo) return;
    alvo.innerHTML = '<a class="button" id="btn-demo-previa" href="/cliente/?demo=renan">Ver a área do cliente de demonstração (dados fictícios)</a>';
    aviso('Na prévia não há login de verdade: o Google só será ligado no site oficial.');
  }
  async function prepararBotoes(alvoId, devId) {
    await carregarConfig();
    if (cfg && cfg.previa && !googleLigado()) { var dv = $(devId); if (dv) dv.hidden = true; return botaoPrevia($(alvoId)); }
    var dev = $(devId); if (dev) { dev.hidden = !devLigado() || !!(cfg && cfg.previa); dev.onclick = entrarDev; }
    var alvo = $(alvoId);
    if (cfg && cfg.previa && alvo && !$('btn-demo-previa')) {
      // Prévia com o Client ID real: o botão do Google funciona, mas não há backend real (o servidor da prévia não guarda nada).
      alvo.insertAdjacentHTML('afterend', '<p class="login-demo-previa"><a class="button outline" id="btn-demo-previa" href="/cliente/?demo=renan">Ver a área do cliente de demonstração (dados fictícios)</a></p>');
    }
    if (googleLigado() && alvo) {
      try {
        await carregarGis();
        google.accounts.id.initialize({ client_id: cfg.googleClientId, callback: function (resp) { entrar(resp.credential); }, ux_mode: 'popup', auto_select: false, context: 'signin', locale: 'pt-BR' });
        alvo.innerHTML = ''; google.accounts.id.renderButton(alvo, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', shape: 'rectangular', locale: 'pt-BR', width: 300 });
      } catch (e) { aviso('Não consegui abrir o login do Google agora. Confira sua conexão e tente de novo.'); }
    } else if (alvo && !devLigado()) {
      aviso('O login com o Google ainda está sendo configurado. Fale com o Jarvis para concluir seu pedido.');
    }
  }
  // Chamado pelo carrinho depois que os dados foram validados. Devolve false se a área do cliente não estiver no ar.
  async function iniciar(dados) {
    await carregarConfig();
    if (!googleLigado() && !devLigado() && !(cfg && cfg.previa)) return false;
    pendente = dados;
    try { sessionStorage.setItem('selo.pedido.pendente', JSON.stringify(dados)); } catch (e) {}
    var d = $('login-google'); if (!d) return false;
    aviso('');
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    prepararBotoes('login-google-botao', 'btn-login-dev');
    return true;
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-fechar-login]')) { var d = $('login-google'); if (d && d.close) d.close(); else if (d) d.removeAttribute('open'); }
  });
  window.SeloCliente = { emBreve: EM_BREVE, iniciar: iniciar, prepararBotoes: prepararBotoes, config: carregarConfig, entrar: entrar };
})();
