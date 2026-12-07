/* Selo Dourado — Área do cliente: chat com o atendimento humano, senha do certificado (campo próprio, mascarada),
   link da videoconferência e instalação do app (PWA).
   DEMO (?demo=renan, só prévia/local): tudo local no navegador; respostas fictícias; nada é enviado nem guardado.
   REAL: /api/cliente/chat, /api/cliente/chat/anexo e /api/cliente/senha-certificado (site-v5-extras/cliente/cliente-api.mjs). */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var A = function () { return window.SeloArea; };
  var pendentes = [];      // anexos escolhidos/colados ainda não enviados: {file, url}
  var msgs = [];           // mensagens desenhadas
  var iniciado = false, linkVideo = null;
  var ETIQ = { 'dado-pessoal': 'Dado pessoal', documento: 'Documento', 'print-senha': 'Print da senha', 'video-link': 'Link da videoconferência' };
  var demo = function () { var e = A() && A().estado(); return !!(e && e.demoPrevia); };
  var esc = function (s) { return A().esc(s); };
  var hora = function (iso) { return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)); };
  function linkSeguro(u) { return /^https:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? u : null; }

  // ---------- chat ----------
  function desenharMsg(m) {
    var box = $('chat-msgs');
    var div = document.createElement('div');
    div.className = 'chat-msg ' + (m.autor === 'equipe' ? 'equipe' : 'cliente');
    var anex = (m.anexos || []).map(function (a) {
      if (a.url && /^image\//.test(a.tipo)) return '<a class="chat-img" href="' + esc(a.url) + '" target="_blank" rel="noopener"><img src="' + esc(a.url) + '" alt="' + esc(a.nome) + '"></a>';
      return '<span class="chat-arq">📄 ' + esc(a.nome) + (a.tamanho ? ' · ' + Math.ceil(a.tamanho / 1024) + ' KB' : '') + '</span>';
    }).join('');
    var lv = linkSeguro(m.linkVideo);
    div.innerHTML = (m.autor === 'equipe' ? '<b class="chat-quem">' + esc(m.autorNome || 'Atendimento Selo Dourado') + '</b>' : '') +
      (m.etiqueta && ETIQ[m.etiqueta] ? '<span class="chat-etq etq-' + esc(m.etiqueta) + '">' + ETIQ[m.etiqueta] + '</span>' : '') +
      (m.texto ? '<p>' + esc(m.texto).replace(/\n/g, '<br>') + '</p>' : '') + anex +
      (lv ? '<a class="button btn-video-chat" href="' + esc(lv) + '" target="_blank" rel="noopener noreferrer" data-video-link>Entrar na videoconferência</a>' + (m.demo ? '<small class="chat-demo">endereço fictício (DEMO)</small>' : '') : '') +
      '<time>' + hora(m.criadoEm) + '</time>';
    box.appendChild(div); box.scrollTop = box.scrollHeight; msgs.push(m);
    if (lv) mostrarVideo(lv, m.demo);
  }
  function mostrarVideo(url, ehDemo) {
    linkVideo = url;
    var b = $('btn-video'); b.href = url; b.target = '_blank'; b.rel = 'noopener noreferrer'; b.hidden = false; b.removeAttribute('aria-disabled');
    b.textContent = 'Entrar na videoconferência' + (ehDemo ? ' (DEMO)' : '');
    $('video-fila').innerHTML = '<b>O link chegou!</b> ' + (ehDemo ? 'Na demonstração o endereço é fictício (DEMO) e não abre uma chamada de verdade.' : 'Clique para entrar na fila; a atendente chama você.');
    document.querySelectorAll('#cli-linha .etapa').forEach(function (li) { if (/Videoconferência/.test(li.textContent) && !li.querySelector('[data-video-link]')) li.insertAdjacentHTML('beforeend', '<a class="button btn-video-etapa" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" data-video-link>Entrar na videoconferência</a>'); });
  }
  function previas() {
    var p = $('chat-previas'); p.hidden = !pendentes.length;
    p.innerHTML = pendentes.map(function (x, i) {
      return '<figure class="chat-previa">' + (/^image\//.test(x.file.type) ? '<img src="' + x.url + '" alt="Prévia de ' + esc(x.file.name) + '">' : '<span>📄</span>') +
        '<figcaption>' + esc(x.file.name) + '</figcaption><button type="button" data-tirar="' + i + '" aria-label="Remover anexo">×</button></figure>';
    }).join('');
  }
  var TIPOS = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
  function adicionarArquivos(lista) {
    var aviso = $('chat-aviso'); aviso.textContent = '';
    Array.prototype.forEach.call(lista || [], function (f) {
      if (TIPOS.indexOf(f.type) < 0) { aviso.textContent = 'Tipo não aceito: envie imagem (PNG, JPG, WEBP) ou PDF.'; return; }
      if (f.size > 8 * 1024 * 1024) { aviso.textContent = 'Arquivo maior que 8 MB.'; return; }
      if (pendentes.length >= 5) { aviso.textContent = 'Até 5 anexos por mensagem.'; return; }
      pendentes.push({ file: f, url: URL.createObjectURL(f) });
    });
    previas();
  }
  var RESP = {
    'dado-pessoal': 'Recebi seus dados, obrigado! Já estão na sua ficha. (resposta fictícia da demonstração)',
    documento: 'Documento recebido e anexado à sua ficha. Está bem legível. (resposta fictícia da demonstração)',
    'print-senha': 'Recebemos o print da tela da senha. Guarde a senha com cuidado! (resposta fictícia da demonstração)',
    '': 'Oi, Renan! Recebi sua mensagem. Já te respondo por aqui. (resposta fictícia da demonstração)'
  };
  async function enviar(ev) {
    ev.preventDefault();
    var t = $('chat-texto'), etq = $('chat-etiqueta').value, texto = t.value.trim();
    if (!texto && !pendentes.length) { $('chat-aviso').textContent = 'Escreva uma mensagem ou anexe um arquivo.'; return; }
    var anexos = pendentes.map(function (x) { return { nome: x.file.name, tipo: x.file.type, tamanho: x.file.size, url: x.url }; });
    if (demo()) {
      desenharMsg({ autor: 'cliente', texto: texto, etiqueta: etq || null, anexos: anexos, criadoEm: new Date().toISOString() });
      if (j2.resposta) desenharMsg(j2.resposta);
      ultimoTotal += j2.resposta ? 2 : 1;
      pendentes = []; previas(); t.value = ''; $('chat-etiqueta').value = '';
      $('chat-aviso').textContent = 'Demonstração: a mensagem ficou só no seu navegador (nada foi enviado).';
      setTimeout(function () { desenharMsg({ autor: 'equipe', autorNome: 'Atendente (fictícia)', texto: RESP[etq] || RESP[''], criadoEm: new Date().toISOString(), demo: true }); }, 900);
      return;
    }
    // real
    $('chat-enviar').disabled = true;
    try {
      var ids = [];
      for (var i = 0; i < pendentes.length; i++) {
        var f = pendentes[i].file;
        var r = await fetch('/api/cliente/chat/anexo', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': f.type, 'x-nome-arquivo': encodeURIComponent(f.name) }, body: f });
        var j = await r.json(); if (!j.ok) throw new Error(j.erro || 'Falha ao enviar o arquivo.'); ids.push(j.anexo.id);
      }
      var e = A().estado();
      var j2 = await A().api('/api/cliente/chat', { texto: texto, etiqueta: etq || null, anexos: ids, pedido: e.pedido && e.pedido.numero });
      if (!j2.ok) throw new Error(j2.erro || 'Falha ao enviar.');
      desenharMsg({ autor: 'cliente', texto: texto, etiqueta: etq || null, anexos: anexos, criadoEm: new Date().toISOString() });
      pendentes = []; previas(); t.value = ''; $('chat-etiqueta').value = ''; $('chat-aviso').textContent = '';
    } catch (er) { $('chat-aviso').textContent = er.message; } finally { $('chat-enviar').disabled = false; }
  }
  async function carregarChat(e) {
    $('chat-msgs').innerHTML = ''; msgs = [];
    if (e.demoPrevia) {
      (e.dados.chat || []).forEach(desenharMsg);
      // Simula o link da videoconferência chegando pela equipe (endereço fictício, marcado como DEMO).
      var v = e.dados.videoDemo;
      if (v) setTimeout(function () { desenharMsg({ autor: 'equipe', autorNome: 'Atendente (fictícia)', etiqueta: 'video-link', texto: v.texto, linkVideo: v.link, demo: true, criadoEm: new Date().toISOString() }); }, 1200);
      $('chat-status').textContent = 'demonstração · respostas fictícias · nada é enviado';
      return;
    }
    try { var j = await A().api('/api/cliente/chat'); if (j.ok) { j.mensagens.forEach(desenharMsg); ultimoTotal = j.mensagens.length; } } catch (er) {}
    // 29/11/2026: o chat se atualiza sozinho (resposta do Jarvis e da equipe humana aparecem sem recarregar)
    if (!vigiaChat) vigiaChat = setInterval(async function () {
      if (document.hidden) return;
      try { var k = await A().api('/api/cliente/chat'); if (k.ok && k.mensagens.length !== ultimoTotal) { $('chat-msgs').innerHTML = ''; msgs = []; k.mensagens.forEach(desenharMsg); ultimoTotal = k.mensagens.length; } } catch (er) {}
    }, 8000);
  }
  var vigiaChat = null, ultimoTotal = 0;

  // ---------- senha do certificado (campo próprio; nunca vira mensagem) ----------
  function forca(v) {
    var f = [];
    if (v.length < 10) f.push('pelo menos 10 caracteres');
    if (!/[a-z]/.test(v)) f.push('uma letra minúscula');
    if (!/[A-Z]/.test(v)) f.push('uma letra maiúscula');
    if (!/\d/.test(v)) f.push('um número');
    if (!/[^A-Za-z0-9]/.test(v)) f.push('um símbolo (ex.: ! @ # $)');
    if (/(.)\1\1/.test(v)) f.push('sem 3 caracteres iguais seguidos');
    var pontos = 5 - Math.min(5, f.length) + (v.length >= 14 ? 1 : 0);
    return { ok: !f.length, faltas: f, nivel: Math.max(0, Math.min(6, pontos)) };
  }
  function medir() {
    var v = $('senha-campo').value, r = forca(v);
    $('senha-barra').style.width = Math.round(r.nivel / 6 * 100) + '%';
    $('senha-barra').className = r.ok ? 'forte' : r.nivel >= 3 ? 'media' : 'fraca';
    $('senha-forca').textContent = !v ? 'Use pelo menos 10 caracteres, com maiúscula, minúscula, número e símbolo.' : r.ok ? 'Senha forte.' : 'Senha fraca: falta ' + r.faltas.join(', ') + '.';
    $('senha-dicas').innerHTML = '';
    $('senha-enviar').disabled = !r.ok;
  }
  async function enviarSenha(ev) {
    ev.preventDefault();
    var campo = $('senha-campo'), v = campo.value;
    if (!forca(v).ok) { medir(); return; }
    // Esconde o valor imediatamente (antes de qualquer outra coisa).
    campo.value = ''; campo.type = 'password'; $('senha-ver').setAttribute('aria-pressed', 'false'); $('senha-ver').textContent = 'Mostrar';
    var txt;
    if (demo()) {
      v = null; // na demonstração a senha não sai do navegador e não é guardada em lugar nenhum
      txt = 'Simulação: na demonstração a senha <b>não saiu do seu navegador</b> e não foi guardada. No site oficial ela segue criptografada só para a equipe e é apagada automaticamente quando o certificado for liberado.';
    } else {
      var e = A().estado();
      var j = await A().api('/api/cliente/senha-certificado', { numero: e.pedido && e.pedido.numero, senha: v }); v = null;
      if (!j.ok) { $('senha-forca').textContent = j.erro || 'Não foi possível enviar agora.'; return; }
      txt = 'Senha recebida em ' + A().data(j.recebidaEm, true) + ', criptografada e visível só para a equipe. Ela será apagada automaticamente na liberação do certificado.';
    }
    $('senha-form').hidden = true; $('senha-enviada').hidden = false; $('senha-enviada-txt').innerHTML = txt;
    // No chat aparece só um aviso, nunca a senha.
    desenharMsg({ autor: 'cliente', texto: 'Senha do certificado enviada pelo campo seguro (••••••••).', criadoEm: new Date().toISOString() });
  }

  // ---------- instalar o app (PWA) ----------
  var promptInstalar = null;
  var IOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var APP = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true || /[?&]origem=app/.test(location.search);
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); promptInstalar = e; $('instalar-ajuda') && ($('instalar-ajuda').textContent = 'Pronto para instalar neste aparelho.'); });
  function instalar() {
    if (promptInstalar) { promptInstalar.prompt(); promptInstalar.userChoice.then(function () { promptInstalar = null; }); return; }
    if (IOS) { $('instalar-ios').hidden = false; $('instalar-ajuda').textContent = 'No iPhone, a instalação é pelo Safari:'; return; }
    $('instalar-ajuda').textContent = 'No computador: no Chrome ou Edge, clique no ícone de instalar na barra de endereço (ou no menu ⋮ > "Instalar Selo Dourado"). No Android: menu ⋮ > "Instalar app".';
  }
  function prepararInstalar() {
    if (APP) { $('instalar').hidden = true; var mc = $('meu-certificado'); if (mc) setTimeout(function () { mc.scrollIntoView(); }, 300); return; }
    if (IOS) $('instalar-ios').hidden = false;
    if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {});
  }

  document.addEventListener('selo:cliente-pronto', function (ev) {
    var e = ev.detail;
    if (!iniciado) {
      iniciado = true;
      $('chat-form').addEventListener('submit', enviar);
      $('chat-arquivo').addEventListener('change', function () { adicionarArquivos(this.files); this.value = ''; });
      $('chat-texto').addEventListener('paste', function (pe) {
        var fs = []; var it = (pe.clipboardData && pe.clipboardData.files) || [];
        Array.prototype.forEach.call(it, function (f) { fs.push(f.name ? f : new File([f], 'print-colado.png', { type: f.type })); });
        if (fs.length) { pe.preventDefault(); adicionarArquivos(fs); $('chat-aviso').textContent = 'Print colado. Confira a prévia e clique em Enviar.'; }
      });
      $('chat-texto').addEventListener('keydown', function (k) { if (k.key === 'Enter' && !k.shiftKey) { k.preventDefault(); $('chat-form').requestSubmit(); } });
      $('chat-previas').addEventListener('click', function (c) { var b = c.target.closest('[data-tirar]'); if (!b) return; var i = +b.getAttribute('data-tirar'); URL.revokeObjectURL(pendentes[i].url); pendentes.splice(i, 1); previas(); });
      $('senha-campo').addEventListener('input', medir);
      $('senha-ver').addEventListener('click', function () { var c = $('senha-campo'), on = c.type === 'password'; c.type = on ? 'text' : 'password'; this.setAttribute('aria-pressed', String(on)); this.textContent = on ? 'Ocultar' : 'Mostrar'; });
      $('senha-form').addEventListener('submit', enviarSenha);
      $('btn-instalar').addEventListener('click', instalar);
      prepararInstalar();
      carregarChat(e);
    } else if (linkVideo) mostrarVideo(linkVideo, demo());
    var s = (e.dados.senhas || []).filter(function (x) { return e.pedido && x.pedido === e.pedido.numero && x.guardada; })[0];
    if (s) { $('senha-form').hidden = true; $('senha-enviada').hidden = false; $('senha-enviada-txt').textContent = 'Senha já recebida, criptografada. Será apagada na liberação do certificado.'; }
  });
  document.addEventListener('selo:cambio', function () { if (linkVideo) setTimeout(function () { mostrarVideo(linkVideo, demo()); }, 0); });
  window.SeloChat = { forca: forca, mensagens: function () { return msgs.slice(); } };
})();
