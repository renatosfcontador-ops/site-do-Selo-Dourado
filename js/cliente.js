/* Selo Dourado — Área do cliente (/cliente/). Dados vêm de /api/cliente/eu (sessão por cookie HttpOnly).
   Pix: tenta o backend /api/pix/pagamento + /api/pix/status/:id; se não existir, usa /api/cliente/pix (demonstração);
   se nada responder, mostra uma demonstração local. Nenhuma cobrança real é feita por este arquivo. */
(function () {
  'use strict';
  var estado = { dados: null, pedido: null, pixTimer: null };
  var $ = function (id) { return document.getElementById(id); };
  var nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var brl = function (n) { return 'R$\u00a0' + nf.format(Number(n) || 0); };
  var usd = function (n) { return 'US$\u00a0' + (Math.round(Number(n) * 100) / 100).toFixed(2).replace('.', ','); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function data(iso, hora) {
    if (!iso) return '';
    var o = { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' };
    if (hora) { o.hour = '2-digit'; o.minute = '2-digit'; }
    return new Intl.DateTimeFormat('pt-BR', o).format(new Date(iso));
  }
  async function api(caminho, corpo) {
    var r = await fetch(caminho, corpo === undefined ? { credentials: 'same-origin', cache: 'no-store' } :
      { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
    var j = await r.json().catch(function () { return {}; });
    j._status = r.status; return j;
  }
  var primeiroNome = function (n) { return String(n || '').split(' ')[0]; };
  var soTeste = function (p) { return p && p.itens.length && p.itens.every(function (i) { return i.teste; }); };

  function mostrarLogin() {
    $('cli-login').hidden = false; $('cli-area').hidden = true; $('cli-sem-pedido').hidden = true;
    if (window.SeloCliente) window.SeloCliente.prepararBotoes('cli-google-botao', 'cli-login-dev');
  }

  function desenharPedido() {
    var p = estado.pedido, box = $('cli-pedido');
    if (!p) { box.innerHTML = '<p>Você ainda não tem pedidos. <a href="/#certificados">Escolha o seu certificado</a> e volte aqui.</p>'; $('pagar').hidden = true; $('acompanhamento').hidden = true; return; }
    $('pagar').hidden = false; $('acompanhamento').hidden = false;
    var para = { proprio: 'Para você', empresa: 'Para a sua empresa', 'outra-pessoa': 'Para outra pessoa' }[p.para] || '';
    box.innerHTML = '<p class="note">Pedido <b>' + esc(p.numero) + '</b> · feito em ' + data(p.criadoEm, true) + ' (Brasília) · ' + esc(para) + (p.titularNome ? ': ' + esc(p.titularNome) : '') + '</p>' +
      '<ul class="cli-itens">' + p.itens.map(function (i) { return '<li>' + (i.teste ? '<b class="selo-teste">TESTE</b> ' : '') + esc(i.nome) + ' × ' + i.qtd + ' <strong>' + brl(i.precoCheio * i.qtd) + '</strong></li>'; }).join('') + '</ul>' +
      '<p class="cli-total">Total no Pix: <strong>' + brl(p.totalPix) + '</strong></p>' +
      (p.confirmado ? '<p class="cli-ok" role="status">Pedido confirmado em ' + data(p.confirmadoEm, true) + '. Obrigado, ' + esc(primeiroNome(estado.dados.cliente.nome)) + '! Agora é só pagar.</p>'
        : '<p>Confira os itens acima. Está tudo certo?</p><button class="button" type="button" id="btn-confirmar">Confirmar pedido</button>') +
      (estado.dados.pedidos.length > 1 ? '<p class="note">Outros pedidos: ' + estado.dados.pedidos.filter(function (x) { return x.numero !== p.numero; }).map(function (x) { return '<a href="?pedido=' + encodeURIComponent(x.numero) + '">' + esc(x.numero) + '</a>'; }).join(', ') + '</p>' : '');
    var b = $('btn-confirmar'); if (b) b.onclick = confirmar;
    // Carteira: só com valor em dólar se o pedido tiver certificado (produto teste não tem preço em dólar).
    var P = window.SeloPrecos, usdTot = p.itens.reduce(function (s, i) { return s + (i.teste ? 0 : (i.precoCarteiraUsd || 0) * i.qtd); }, 0);
    // Pedidos novos: valor da Carteira em R$ (precoCarteira, 33% sobre o cheio) e US$ cobrado = totalUsd do pedido (câmbio do momento). Pedidos antigos: só em US$.
    var cartTot = Math.round(p.itens.reduce(function (s, i) { return s + (i.teste ? 0 : (i.precoCarteira || 0) * i.qtd); }, 0) * 100) / 100;
    var usdCobra = Number(p.totalUsd) || usdTot;
    $('cli-carteira-valores').innerHTML = cartTot ? 'Pela Carteira, este pedido sai por <strong>' + brl(cartTot) + '</strong> (33% mais barato). A Carteira cobra em dólar: <strong>' + usd(usdCobra) + '</strong>, pelo câmbio de quando o pedido foi feito.'
      : usdTot ? 'Pela Carteira, este pedido sai pelo valor promocional de <strong>' + usd(usdTot) + '</strong>' + (P ? ' (aprox. ' + P.brl(P.usdParaBrl(usdTot)) + ', câmbio do dia)' : '') + '.'
      : (soTeste(p) ? 'O produto teste é pago só por Pix, sem valor em dólar.' : '');
    $('cli-carteira').hidden = soTeste(p);
    // 29/11/2026: cada botão mostra o valor que ele vai cobrar
    var bc = document.querySelector('[data-pagar-carteira]');
    if (bc && cartTot) bc.innerHTML = 'Pagar pela Carteira · ' + brl(cartTot) + ' (' + usd(usdCobra) + ')';
    else if (bc && usdTot) bc.innerHTML = 'Pagar pela Carteira · ' + usd(usdTot) + (P ? ' (aprox. ' + P.brl(P.usdParaBrl(usdTot)) + ')' : '');
    var bp = $('btn-gerar-pix'); if (bp && !bp.disabled) bp.textContent = 'Gerar QR Code Pix · ' + brl(p.totalPix);
    // linha do tempo
    $('cli-linha').innerHTML = p.linhaDoTempo.map(function (e) {
      return '<li class="etapa ' + e.estado + '"><b>' + esc(e.titulo) + '</b><span>' + (e.quando ? data(e.quando, true) : e.estado === 'agora' ? 'Próxima etapa' : 'Em breve') + '</span></li>';
    }).join('');
    $('cli-renovacao').textContent = p.renovarEm ? 'Vamos lembrar você da renovação a partir de ' + data(p.renovarEm) + ', um mês antes de completar 1 ano. Você também pode pedir a renovação aqui mesmo, quando quiser.' : $('cli-renovacao').textContent;
  }

  function desenharCerts() {
    var lista = estado.dados.certificados || [], box = $('cli-certs');
    var meus = lista.filter(function (c) { return !estado.pedido || c.pedido === estado.pedido.numero; });
    var html = '';
    if (estado.pedido && !meus.length && !soTeste(estado.pedido)) {
      html += '<article class="cert aguardando"><p class="cert-estado">Aguardando emissão</p><h3>' + esc(estado.pedido.itens.map(function (i) { return i.nome; }).join(', ')) + '</h3><p>Assim que a videoconferência for aprovada e o certificado for emitido, ele aparece aqui para você baixar.</p></article>';
    } else if (estado.pedido && soTeste(estado.pedido)) {
      html += '<article class="cert aguardando"><p class="cert-estado">Produto teste</p><p>O produto teste não emite certificado.</p></article>';
    }
    lista.forEach(function (c) {
      var exemplo = estado.dados.demonstracao ? ' <span class="selo-teste">EXEMPLO FICTÍCIO</span>' : '';
      var aviso = c.aviso ? '<p class="cert-aviso ' + c.aviso.nivel + '" role="status">' + esc(c.aviso.texto) + '</p>' : '';
      html += '<article class="cert liberado" data-cert="' + esc(c.id) + '"><p class="cert-estado">Liberado' + exemplo + '</p>' +
        '<h3>' + esc(c.produto === 'e-cnpj-a1' ? 'e-CNPJ A1' : 'e-CPF A1') + (c.titular ? ' · ' + esc(c.titular) : '') + '</h3>' +
        '<p>Válido de <b>' + data(c.validadeInicio) + '</b> até <b>' + data(c.validadeFim) + '</b> · faltam <b>' + c.diasRestantes + ' dias</b>.</p>' + aviso +
        contador(c) +
        (c.podeBaixar ? '<button class="button" type="button" data-baixar="' + esc(c.id) + '">Baixar certificado A1 (' + esc(c.arquivo) + ')</button>' : '<p>Download encerrado.</p>') +
        '<p class="note" data-baixar-aviso="' + esc(c.id) + '" role="status"></p>' +
        '<details class="cert-hist"' + (c.downloads.length ? ' open' : '') + '><summary>Downloads registrados (' + c.downloads.length + ')</summary>' +
        (c.downloads.length ? '<ul>' + c.downloads.map(function (d) { return '<li>' + data(d.quando, true) + ' (Brasília) · IP ' + esc(d.ip || 'não informado') + ' · ' + esc(d.navegador || '') + (d.resultado !== 'ok' ? ' · ' + esc(d.resultado) : '') + '</li>'; }).join('') + '</ul>' : '<p class="note">Nenhum download ainda.</p>') +
        '</details></article>';
    });
    box.innerHTML = html || '<p class="note">Nenhum certificado ainda.</p>';
  }

  // "usados X de 5": downloads/instalações incluídos; do 6º em diante, R$ 50,00 cada (só extrato; nada é cobrado aqui).
  function contador(c) {
    var inc = c.incluidos || 5, preco = c.precoExtra || 50;
    var usados = c.usados != null ? c.usados : (c.downloads || []).filter(function (d) { return d.resultado === 'ok'; }).length;
    var extrato = c.extrato || [];
    var pct = Math.min(100, Math.round(usados / inc * 100));
    var nota = estado.demoPrevia ? ' (simulação, nada cobrado)' : ' (a equipe confirma antes de cobrar)';
    return '<div class="cert-contador" data-usados="' + usados + '"><p><b>Downloads/instalações: usados ' + usados + ' de ' + inc + ' incluídos</b></p>' +
      '<div class="cert-barra' + (usados > inc ? ' passou' : '') + '"><span style="width:' + pct + '%"></span></div>' +
      '<p class="note">A partir do ' + (inc + 1) + 'º, cada download/instalação custa ' + brl(preco) + '.</p>' +
      (extrato.length ? '<table class="cert-extrato"><caption>Extrato</caption><thead><tr><th>Data</th><th>Descrição</th><th>Valor</th></tr></thead><tbody>' +
        extrato.map(function (x) { return '<tr><td>' + data(x.quando, true) + '</td><td>' + esc(x.descricao || 'Download extra') + ' — ' + brl(x.valor) + esc(nota) + '</td><td>' + brl(x.valor) + '</td></tr>'; }).join('') +
        '</tbody><tfoot><tr><td colspan="2">Total de extras' + esc(nota) + '</td><td>' + brl(extrato.reduce(function (s, x) { return s + Number(x.valor || 0); }, 0)) + '</td></tr></tfoot></table>' : '') + '</div>';
  }

  function desenharIndicacao() {
    var i = estado.dados.indicacao;
    document.querySelector('[data-ind-codigo]').textContent = i.codigo;
    $('ind-link').value = i.link;
    document.querySelector('[data-ind-saldo]').textContent = brl(i.saldo);
    document.querySelector('[data-ind-pendente]').textContent = brl(i.pendente);
    var st = { pendente: 'aguardando a venda', vendido: 'vendido · bônus de ' + brl(i.bonusPorCertificado), cancelado: 'cancelado' };
    $('ind-lista').innerHTML = i.indicacoes.length ? i.indicacoes.map(function (x) { return '<li><b>' + esc(x.nome) + '</b> · ' + data(x.criadoEm) + ' · ' + (st[x.status] || esc(x.status)) + '</li>'; }).join('')
      : '<li class="note">Ainda não há indicações. Compartilhe o seu link!</li>';
  }

  function desenhar() {
    var d = estado.dados;
    $('cli-login').hidden = true; $('cli-area').hidden = false; $('cli-sem-pedido').hidden = true;
    $('cli-demo').hidden = !d.demonstracao;
    document.querySelectorAll('[data-cli-nome]').forEach(function (e) { e.textContent = d.cliente.nome; });
    document.querySelectorAll('[data-cli-email]').forEach(function (e) { e.textContent = d.cliente.email; });
    var q = new URLSearchParams(location.search).get('pedido');
    estado.pedido = d.pedidos.filter(function (p) { return p.numero === q; })[0] || d.pedidos[0] || null;
    desenharPedido(); desenharCerts(); desenharIndicacao();
    document.dispatchEvent(new CustomEvent('selo:cliente-pronto', { detail: estado }));
  }
  function desenharSemPedido(j) {
    $('cli-login').hidden = true; $('cli-area').hidden = true; $('cli-sem-pedido').hidden = false;
    document.querySelectorAll('[data-cli-nome]').forEach(function (e) { e.textContent = j.cliente.nome; });
    document.querySelectorAll('[data-cli-email]').forEach(function (e) { e.textContent = j.cliente.email; });
  }

  // Demonstração da PRÉVIA (?demo=renan): só em *.selo-dourado.pages.dev (prévia) ou local, e só se o arquivo
  // de dados fictícios existir (ele vai apenas no pacote da prévia). Sem login, sem API, tudo desligado.
  var PREVIA_HOST = !document.querySelector('meta[name="selo-modo"][content="producao"]') && (/\.selo-dourado\.pages\.dev$/.test(location.hostname) || /^(localhost|127\.0\.0\.1)$/.test(location.hostname));
  function recalcularCert(c) {
    var dias = Math.ceil((Date.parse(c.validadeFim) - Date.now()) / 864e5); c.diasRestantes = dias;
    c.aviso = dias < 0 ? { nivel: 'vencido', texto: 'Este certificado venceu. Peça a renovação para continuar assinando.' } : null;
    [7, 15, 30].some(function (m) { if (dias >= 0 && dias <= m) { c.aviso = { nivel: 'd' + m, texto: 'Faltam ' + dias + ' dia' + (dias === 1 ? '' : 's') + ' para vencer. Que tal já pedir a renovação?' }; return true; } return false; });
  }
  async function carregarDemo(nome) {
    try {
      var r = await fetch('/cliente/demo-' + encodeURIComponent(nome) + '.json', { cache: 'no-store' });
      if (!r.ok) return false; var j = await r.json(); if (!j || j.sim_ficticio !== true) return false;
      (j.certificados || []).forEach(recalcularCert);
      estado.dados = j; estado.demoPrevia = true; desenhar(); desligarDemo(); return true;
    } catch (e) { return false; }
  }
  function desligarDemo() {
    document.documentElement.classList.add('demo-previa');
    var f = $('cli-demo'); f.hidden = false; f.className = 'cli-demo cli-demo-previa';
    f.innerHTML = '<strong>Dados fictícios</strong> — demonstração da prévia para aprovação. Nada aqui é real: sem login, sem pedido, sem pagamento e sem certificado.';
    var b = $('btn-gerar-pix'); b.disabled = true; b.textContent = 'Gerar QR Code Pix (desligado na demonstração)';
    document.querySelectorAll('[data-baixar]').forEach(function (x) { x.disabled = true; x.textContent = 'Baixar certificado A1 (desligado na demonstração)'; });
    var c = $('btn-confirmar'); if (c) c.disabled = true;
    document.querySelectorAll('#form-novo input, #form-novo select, #form-novo button').forEach(function (x) { x.disabled = true; });
    $('cli-sair').hidden = true;
  }

  function emBreve() { $('cli-login').hidden = true; $('cli-area').hidden = true; $('cli-sem-pedido').hidden = true; $('cli-em-breve').hidden = false; }
  async function carregar() {
    if (document.querySelector('meta[name="selo-area-cliente"][content="em-breve"]')) { emBreve(); return; }
    var demo = new URLSearchParams(location.search).get('demo');
    if (demo && PREVIA_HOST && /^[a-z]{2,20}$/.test(demo) && await carregarDemo(demo)) return;
    // Sem o Worker novo (/api/cliente/config indisponível) a área mostra "em breve", sem erro e sem tentar login.
    if (window.SeloCliente && !(await window.SeloCliente.config())) { emBreve(); return; }
    var j = await api('/api/cliente/eu');
    if (!j.ok) { mostrarLogin(); return; }
    if (j.semPedido) { desenharSemPedido(j); return; }
    estado.dados = j; desenhar(); pixDesligado();
  }
  async function confirmar() {
    var j = await api('/api/cliente/pedido/confirmar', { numero: estado.pedido.numero });
    if (j.ok) carregar();
  }

  // ---------- Pix ----------
  function qrSvg(texto) {
    if (typeof qrcode !== 'function') return '';
    var q = qrcode(0, 'M'); q.addData(texto); q.make();
    return q.createSvgTag({ cellSize: 5, margin: 2, scalable: true, alt: 'QR Code Pix' });
  }
  function mostrarPix(r) {
    var box = $('pix-resultado'); box.hidden = false;
    var demo = r.modo !== 'teste' && r.modo !== 'real';
    box.innerHTML = (demo ? '<p class="pix-demo"><strong>Modo demonstração:</strong> este QR Code é só um exemplo e não cobra nada. O Pix de verdade será ativado depois da aprovação.</p>'
        : r.modo === 'teste' ? '<p class="pix-demo"><strong>Modo teste (sandbox):</strong> nenhum dinheiro real é movimentado.</p>' : '') +
      '<div class="pix-qr">' + (r.qrBase64 ? '<img alt="QR Code Pix" width="220" height="220" src="data:image/png;base64,' + esc(r.qrBase64) + '">' : qrSvg(r.copiaECola)) + '</div>' +
      '<p class="preco-rotulo">Valor</p><p class="cli-valor">' + brl(r.valor) + '</p>' +
      '<label for="pix-copia">Pix copia e cola</label><div class="cli-copiar"><input id="pix-copia" readonly value="' + esc(r.copiaECola) + '"><button class="button" type="button" id="btn-copiar-pix">Copiar</button></div>' +
      '<p class="note" id="pix-status" role="status">' + (r.id ? 'Aguardando o pagamento…' : 'Na demonstração o status não muda.') + '</p>';
    $('btn-copiar-pix').onclick = function () { copiar($('pix-copia').value, $('pix-status'), 'Código copiado.'); };
    if (r.id) acompanharPix(r.id);
  }
  function acompanharPix(id) {
    clearInterval(estado.pixTimer); var n = 0;
    estado.pixTimer = setInterval(async function () {
      if (++n > 120) return clearInterval(estado.pixTimer);
      try {
        var r = await fetch('/api/pix/status/' + encodeURIComponent(id), { credentials: 'same-origin', cache: 'no-store' }); var j = await r.json();
        var st = String(j.status || '').toLowerCase();
        if (st === 'approved' || st === 'pago' || st === 'aprovado') { clearInterval(estado.pixTimer); $('pix-status').textContent = 'Pagamento confirmado! Obrigado.'; carregar(); }
        else if (st) $('pix-status').textContent = 'Situação do pagamento: ' + (j.statusTexto || st) + '.';
      } catch (e) {}
    }, 5000);
  }
  // PIX_MODO=desligado no Worker (site oficial sem Mercado Pago): sem botão de QR, só a orientação; nenhuma chamada a /api/pix.
  async function pixDesligado() {
    var c = window.SeloCliente && await window.SeloCliente.config();
    if (!(c && c.pixModo === 'desligado')) return false;
    var b = $('btn-gerar-pix'); if (b) b.hidden = true;
    var box = $('pix-resultado'); if (box) { box.hidden = false; box.innerHTML = '<p class="note">O Pix pelo site ainda não está ligado. A equipe da Selo Dourado envia os dados de pagamento pelo WhatsApp do pedido.</p>'; }
    return true;
  }
  async function gerarPix() {
    var p = estado.pedido; if (!p || estado.demoPrevia) return;
    if (await pixDesligado()) return;
    var btn = $('btn-gerar-pix'); btn.disabled = true; btn.textContent = 'Gerando…';
    try {
      // 1) Backend de Pix (site-v5-extras/pix-previa/, outra frente). Contrato esperado: POST {pedido, valor, descricao}
      //    -> {id, qr_code|copiaECola, qr_code_base64|qrBase64, modo}. GET /api/pix/status/:id -> {status}.
      try {
        var r = await fetch('/api/pix/pagamento', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ pedido: p.numero, valor: p.totalPix, descricao: 'Selo Dourado ' + p.numero, produtos: p.itens.map(function (i) { return i.slug; }) }) });
        if (r.ok) {
          var j = await r.json();
          var copia = j.copiaECola || j.qr_code || j.qrCode || (j.point_of_interaction && j.point_of_interaction.transaction_data && j.point_of_interaction.transaction_data.qr_code);
          if (copia) return mostrarPix({ modo: j.modo || 'teste', id: j.id || j.pagamentoId || null, copiaECola: copia, qrBase64: j.qrBase64 || j.qr_code_base64 || null, valor: j.valor || p.totalPix });
        }
      } catch (e) {}
      // 2) Demonstração do servidor da área do cliente.
      var d = await api('/api/cliente/pix', { numero: p.numero });
      if (d.ok) return mostrarPix(d);
      // 3) Demonstração local.
      mostrarPix({ modo: 'demonstracao', copiaECola: 'DEMONSTRACAO SELO DOURADO | PEDIDO ' + p.numero + ' | SEM VALOR, NAO PAGUE', valor: p.totalPix });
    } finally { btn.disabled = false; btn.textContent = 'Gerar QR Code Pix de novo'; }
  }

  // ---------- certificado ----------
  async function baixar(id) {
    var aviso = document.querySelector('[data-baixar-aviso="' + id + '"]');
    aviso.textContent = 'Preparando um link seguro…';
    var j = await api('/api/cliente/certificado/link', { id: id });
    if (!j.ok) { aviso.textContent = j.erro || 'Não foi possível baixar agora.'; if (j.relogin) mostrarLogin(); return; }
    // Link de uso único, válido por poucos minutos; o navegador baixa o arquivo com o cookie da sessão.
    var a = document.createElement('a'); a.href = j.url; a.rel = 'noopener'; a.download = ''; document.body.appendChild(a); a.click(); a.remove();
    aviso.textContent = 'Download iniciado. Para instalar, use a senha que você criou na emissão.';
    setTimeout(carregar, 1500);
  }

  // ---------- pós-venda ----------
  var RESP = {
    instalado: function (n) { return 'Que ótimo, ' + n + '! Seu certificado está pronto para assinar documentos e acessar o e-CAC. Daqui a 11 meses a gente te lembra da renovação.'; },
    ajuda: function (n) { return 'Claro, ' + n + '! Abra “Ajuda de instalação” logo ao lado e siga o passo a passo. Se travar, chame o Jarvis no site ou a equipe no WhatsApp do pedido.'; },
    uso: function (n) { return n + ', com o A1 você assina contratos, acessa o e-CAC e emite notas fiscais, conforme as regras de cada serviço.'; },
  };
  async function novoPedido(ev) {
    ev.preventDefault();
    var f = ev.target, av = $('novo-aviso');
    var corpo = { itens: [{ slug: f.produto.value, qtd: 1 }], para: f.para.value, titular_nome: f.titular.value, titular_documento: f.doc.value };
    if (corpo.para !== 'proprio' && String(f.titular.value).trim().length < 3) { av.textContent = 'Informe o nome do titular.'; f.titular.focus(); return; }
    av.textContent = 'Enviando…';
    var j = await api('/api/cliente/pedido', corpo);
    if (!j.ok) { av.textContent = j.erro || 'Não foi possível agora.'; return; }
    av.textContent = 'Pedido ' + j.pedido.numero + ' criado! Ele já aparece aqui em cima.';
    history.replaceState(null, '', '?pedido=' + encodeURIComponent(j.pedido.numero)); carregar();
  }
  function copiar(t, el, msg) {
    var ok = function () { el.textContent = msg; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, ok); else ok();
  }

  window.SeloArea = { estado: function () { return estado; }, api: api, brl: brl, data: data, esc: esc };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-baixar]'); if (b && estado.demoPrevia) return; if (b) return baixar(b.getAttribute('data-baixar'));
    var p = e.target.closest('[data-pos]'); if (p && estado.dados) $('cli-pos-resposta').textContent = RESP[p.getAttribute('data-pos')](primeiroNome(estado.dados.cliente.nome));
  });
  document.addEventListener('DOMContentLoaded', function () {
    $('btn-gerar-pix').addEventListener('click', gerarPix);
    $('btn-copiar-ind').addEventListener('click', function () { copiar($('ind-link').value, $('ind-copiado'), 'Link copiado! Agora é só compartilhar.'); });
    document.querySelectorAll('[data-sair]').forEach(function (b) { b.addEventListener('click', async function () { if (estado.demoPrevia) return; await api('/api/cliente/sair', {}); location.href = '/'; }); });
    $('form-novo').addEventListener('submit', novoPedido);
    document.addEventListener('selo:cambio', function () { if (estado.dados) desenharPedido(); });
    carregar();
  });
})();
