/* Selo Dourado — carrinho e pedido (mesmo motor da Veloz: carrinho local, pedido na API, pagamento na Carteira). */
(function () {
  'use strict';
  var CHAVE = 'selo.carrinho';
  var catalogo = { itens: [] };
  var brl = function (n) { return 'R$\u00a0' + Number(n).toFixed(2).replace('.', ','); };
  function lerBruto() { try { var l = JSON.parse(localStorage.getItem(CHAVE)); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  // v5-cliente: só entram no carrinho itens do catálogo com estado "ativo" (oculto/arquivado nunca são vendidos).
  function ler() { var l = lerBruto(); if (!catalogoOk) return l; return l.filter(function (a) { var i = item(a.slug); return i && (i.estado || 'ativo') === 'ativo'; }); }
  var catalogoOk = false;
  // Produto de teste: só por link especial (?produto=teste) ou na prévia (?previa=1).
  // SITE OFICIAL (meta selo-modo=producao, posta pelo empacotador de produção): ?produto=teste e ?previa=1 NÃO valem.
  // Lá o produto teste só aparece se o SERVIDOR liberar (login Google do Renato conferido no Worker: /api/cliente/catalogo-extra).
  var PRODUCAO = !!document.querySelector('meta[name="selo-modo"][content="producao"]');
  var AREA_EM_BREVE = !!document.querySelector('meta[name="selo-area-cliente"][content="em-breve"]');
  function modoTeste() { if (PRODUCAO) return false; try { var q = new URLSearchParams(location.search); return q.get('produto') === 'teste' || q.get('previa') === '1'; } catch (e) { return false; } }
  function visivel(i) { return i && (i.estado || 'ativo') === 'ativo' && (!i.teste || (PRODUCAO ? i.liberadoPeloServidor === true : modoTeste())); }
  async function extrasDoServidor() {
    // Só no site oficial com a área do cliente ligada. Sem login (ou sem ser o Renato) o servidor devolve lista vazia.
    if (!PRODUCAO || AREA_EM_BREVE) return;
    try {
      var r = await fetch('/api/cliente/catalogo-extra', { cache: 'no-store', credentials: 'same-origin' });
      var j = r.ok ? await r.json() : null;
      (j && j.ok && Array.isArray(j.itens) ? j.itens : []).forEach(function (i) { if (i && i.slug && i.teste && !item(i.slug)) { i.estado = 'ativo'; i.liberadoPeloServidor = true; catalogo.itens.push(i); } });
    } catch (e) {}
  }
  function gravar(l) { localStorage.setItem(CHAVE, JSON.stringify(l)); desenhar(); }
  function item(slug) { return (catalogo.itens || []).filter(function (i) { return i.slug === slug; })[0]; }
  function adicionar(slug) {
    var l = ler(), x = l.filter(function (a) { return a.slug === slug; })[0];
    if (x) x.qtd += 1; else l.push({ slug: slug, qtd: 1 });
    gravar(l);
    var s = document.getElementById('pedido'); if (s) s.scrollIntoView({ behavior: 'smooth' });
  }
  function mudar(slug, d) {
    var l = ler().map(function (a) { if (a.slug === slug) a.qtd += d; return a; }).filter(function (a) { return a.qtd > 0; });
    gravar(l);
  }
  function total() { return ler().reduce(function (s, a) { var i = item(a.slug); return s + (i ? i.precoCheio * a.qtd : 0); }, 0); }
  function desenhar() {
    var l = ler();
    document.querySelectorAll('[data-carrinho-contagem]').forEach(function (b) { b.textContent = l.reduce(function (s, a) { return s + a.qtd; }, 0); });
    var box = document.getElementById('carrinho-linhas'); if (!box) return;
    var vazio = document.getElementById('carrinho-vazio'); if (vazio) vazio.hidden = !!l.length;
    if (!l.length) box.innerHTML = '';
    else box.innerHTML = l.map(function (a) {
      var i = item(a.slug) || { nome: a.slug, precoCheio: 0 };
      return '<div class="carrinho-linha' + (i.teste ? ' item-teste' : '') + '"><span>' + (i.teste ? '<b class="selo-teste">TESTE</b> ' : '') + i.nome + '</span><span class="qtd"><button type="button" data-menos="' + a.slug + '" aria-label="Diminuir">−</button> ' + a.qtd + ' <button type="button" data-mais="' + a.slug + '" aria-label="Aumentar">+</button></span><strong>' + brl(i.precoCheio * a.qtd) + '</strong></div>';
    }).join('');
    document.getElementById('carrinho-total').textContent = brl(total());
    // BUG v5 corrigido: antes o botão ficava "disabled" com o carrinho vazio, sem nenhuma explicação.
    // Agora ele continua clicável, avisa por que não dá para seguir e leva até a escolha do certificado.
    var btn = document.getElementById('btn-pedido'), motivo = document.getElementById('motivo-pedido');
    btn.disabled = false;
    btn.removeAttribute('aria-disabled'); // continua ativo: ao clicar, explica o que falta (aria-describedby=motivo-pedido)
    btn.classList.toggle('bloqueado', !l.length);
    if (motivo) motivo.textContent = l.length ? '' : 'Para fazer o pedido, escolha primeiro o e-CPF A1 ou o e-CNPJ A1 no carrinho.';
    carteira(l);
  }
  // Total pagando pela Carteira: R$ do catálogo (precoCarteira, 33% sobre o cheio) e o equivalente em US$ pelo câmbio do dia. Some se o bloco em dólar estiver desligado.
  function carteira(l) {
    var el = document.getElementById('carrinho-total-carteira'); if (!el) return;
    var P = window.SeloPrecos, cart = l.reduce(function (s, a) { var i = item(a.slug); return s + (i && i.precoCarteira ? i.precoCarteira * a.qtd : 0); }, 0);
    cart = Math.round(cart * 100) / 100;
    if (!P || !P.config.MOSTRAR_DOLAR || !cart) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = 'Pela Carteira, 33% mais barato: ' + P.brl(cart) + ' (aprox. ' + P.usd(P.brlParaUsd(cart)) + ', câmbio do dia).';
  }
  // v5: selo do cabeçalho (Tarsila). SVG primeiro; se falhar, PNG de 64 px; se os dois faltarem, o selo some sem quebrar o topo.
  function selo() {
    var img = document.getElementById('selo-cabecalho'); if (!img) return;
    var tentouPng = false;
    function ok() { img.hidden = false; document.documentElement.classList.add('tem-selo'); }
    function falhou() {
      if (!tentouPng && img.dataset.fallback) { tentouPng = true; img.src = img.dataset.fallback; return; }
      img.hidden = true; document.documentElement.classList.remove('tem-selo');
    }
    img.addEventListener('error', falhou);
    img.addEventListener('load', ok);
    if (img.complete) { if (img.naturalWidth > 0) ok(); else falhou(); }
  }
  function textoCarrinho() {
    return ler().map(function (a) { var i = item(a.slug); return (i ? i.nome : a.slug) + ' x' + a.qtd; }).join(', ');
  }
  // CPF: máscara 000.000.000-00 e dígito verificador.
  function cpfValido(v) {
    var d = String(v || '').replace(/\D/g, '');
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
    for (var t = 9; t < 11; t++) { var s = 0; for (var i = 0; i < t; i++) s += Number(d[i]) * (t + 1 - i); if (((s * 10) % 11) % 10 !== Number(d[t])) return false; }
    return true;
  }
  function mascaraCpf(v) {
    var d = String(v || '').replace(/\D/g, '').slice(0, 11), o = d.slice(0, 3);
    if (d.length > 3) o += '.' + d.slice(3, 6); if (d.length > 6) o += '.' + d.slice(6, 9); if (d.length > 9) o += '-' + d.slice(9);
    return o;
  }
  function mascaraFone(v) {
    var d = String(v || '').replace(/\D/g, ''); if (d.length > 11 && d.indexOf('55') === 0) d = d.slice(2); if (d.length > 11) return String(v); // não corta dígitos em silêncio
    if (d.length <= 2) return d; if (d.length <= 6) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    var n = d.length === 11 ? 7 : 6; return '(' + d.slice(0, 2) + ') ' + d.slice(2, n) + '-' + d.slice(n);
  }
  function erroCampo(campo, msg) {
    var aviso = document.getElementById('aviso-pedido');
    document.querySelectorAll('#form-pedido [aria-invalid]').forEach(function (x) { x.removeAttribute('aria-invalid'); });
    var cpfErro = document.getElementById('cpf-erro'); if (cpfErro) { cpfErro.hidden = true; cpfErro.textContent = ''; }
    if (!campo) return;
    campo.setAttribute('aria-invalid', 'true');
    if (campo.id === 'cpf' && cpfErro) { cpfErro.hidden = false; cpfErro.textContent = msg; }
    aviso.textContent = msg; campo.focus();
  }
  function dadosDoForm(f) {
    var fone = String(f.whatsapp.value || '').replace(/\D/g, ''); if (fone.length > 11 && fone.indexOf('55') === 0) fone = fone.slice(2);
    return { nome: String(f.nome.value || '').trim(), whatsapp: fone, email: String(f.email.value || '').trim(), cpf: String(f.cpf.value || '').replace(/\D/g, ''), itens: ler() };
  }
  async function pedir(ev) {
    ev.preventDefault();
    var f = ev.target, aviso = document.getElementById('aviso-pedido'), btn = document.getElementById('btn-pedido');
    erroCampo(null);
    if (!ler().length) {
      aviso.textContent = 'Seu carrinho está vazio. Escolha o e-CPF A1 ou o e-CNPJ A1 para continuar.';
      var v = document.getElementById('carrinho-vazio'); if (v) { v.hidden = false; v.classList.add('chamar'); setTimeout(function () { v.classList.remove('chamar'); }, 1600); var b0 = v.querySelector('button'); if (b0) b0.focus(); }
      return;
    }
    var d = dadosDoForm(f);
    if (d.nome.length < 3) return erroCampo(f.nome, 'Informe seu nome completo.');
    if (d.whatsapp.length < 10 || d.whatsapp.length > 11) return erroCampo(f.whatsapp, 'Confira o WhatsApp: DDD + número.');
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(d.email)) return erroCampo(f.email, 'Confira o e-mail.');
    if (!cpfValido(d.cpf)) return erroCampo(f.cpf, d.cpf.length !== 11 ? 'O CPF precisa ter 11 números.' : 'CPF inválido. Confira os números digitados.');
    // Passo novo: confirmar a identidade com o Google e seguir para a área do cliente.
    if (window.SeloCliente && await window.SeloCliente.iniciar(d)) { aviso.textContent = 'Confirme que é você com a sua conta Google para continuar.'; return; }
    // Reserva: se a área do cliente ainda não estiver no ar, registra o pedido como antes (/api/pedido).
    return pedidoSemLogin(d);
  }
  // Pedido pelo contrato do /api/pedido que já está no ar (Worker atual): {nome, telefone, email, itens:[{slug,qtd}], sessao}.
  // Também usado pelo botão "Continuar sem login" (ex.: Google em modo Teste ou fora do ar).
  async function pedidoSemLogin(d) {
    var aviso = document.getElementById('aviso-pedido'), btn = document.getElementById('btn-pedido');
    var dlg = document.getElementById('login-google'); if (dlg && dlg.open) { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }
    btn.disabled = true; aviso.textContent = 'Registrando seu pedido…';
    try {
      var r = await fetch('/api/pedido', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nome: d.nome, telefone: d.whatsapp, email: d.email, itens: d.itens, sessao: sessionStorage.getItem('selo.jarvis.sessao') || '' }) });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok || !j.ok) throw new Error(j.erro || 'falha');
      localStorage.setItem('selo.jarvis.fone', d.whatsapp);
      aviso.innerHTML = 'Pedido <strong>' + j.numero + '</strong> registrado! Total ' + brl(j.total) + '. Agora escolha como pagar: Pix (preço cheio) ou Carteira Digital Sem Fronteira. A equipe da Selo Dourado vai te chamar no WhatsApp para os documentos e a videoconferência.';
      document.getElementById('btn-pagar').hidden = false;
      localStorage.removeItem(CHAVE); desenhar();
    } catch (e) {
      aviso.textContent = 'Não consegui registrar agora. Tente de novo em instantes ou fale com o Jarvis.';
    } finally { btn.disabled = false; }
  }
  // Produto de teste (R$ 1,00): bloco só com ?produto=teste ou ?previa=1, com selo TESTE e sem preço em dólar.
  function blocoTeste() {
    var alvo = document.querySelector('#certificados .offers'); if (!alvo || document.getElementById('produto-teste')) return;
    (catalogo.itens || []).filter(function (i) { return i.teste && visivel(i); }).forEach(function (i) {
      var a = document.createElement('article'); a.id = 'produto-teste'; a.className = 'oferta-teste';
      a.innerHTML = '<h3><b class="selo-teste">TESTE</b> ' + i.nome + '</h3><p class="offer-type">' + (i.categoria || 'Teste interno') + '</p><p>' + (i.medida || '') + '</p>' +
        '<p class="promo-offer">Preço em Pix pelo site<br><strong>' + brl(i.precoCheio) + '</strong></p>' +
        '<p class="full-price"><button class="button" type="button" data-add="' + i.slug + '">Adicionar ao carrinho</button></p>';
      alvo.appendChild(a);
    });
  }
  document.addEventListener('click', function (e) {
    if (!e.target.closest('#btn-sem-login')) return;
    var f = document.getElementById('form-pedido'); if (f && ler().length) pedidoSemLogin(dadosDoForm(f));
  });
  function campos() {
    var f = document.getElementById('form-pedido'); if (!f) return;
    f.cpf.addEventListener('input', function () { var p = f.cpf.selectionStart === f.cpf.value.length; f.cpf.value = mascaraCpf(f.cpf.value); if (p) f.cpf.setSelectionRange(f.cpf.value.length, f.cpf.value.length);
      var e = document.getElementById('cpf-erro'); if (e && !e.hidden && cpfValido(f.cpf.value)) { e.hidden = true; f.cpf.removeAttribute('aria-invalid'); } });
    f.cpf.addEventListener('blur', function () { var d = f.cpf.value.replace(/\D/g, ''); if (d.length === 11 && !cpfValido(d)) erroCampo(f.cpf, 'CPF inválido. Confira os números digitados.'); });
    f.whatsapp.addEventListener('blur', function () { f.whatsapp.value = mascaraFone(f.whatsapp.value); });
  }
  function visita() {
    try {
      if (sessionStorage.getItem('selo.visita')) return;
      sessionStorage.setItem('selo.visita', '1');
      fetch('/api/visita', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pagina: location.pathname, ref: document.referrer.slice(0, 200), utm: location.search.slice(0, 200) }), keepalive: true });
    } catch (e) {}
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-add],[data-mais],[data-menos]'); if (!t) return;
    if (t.dataset.add) { var it = item(t.dataset.add); if (catalogoOk && !visivel(it)) return; adicionar(t.dataset.add); }
    else if (t.dataset.mais) mudar(t.dataset.mais, 1);
    else mudar(t.dataset.menos, -1);
  });
  document.addEventListener('DOMContentLoaded', async function () {
    try { catalogo = await fetch('/catalogo.json', { cache: 'no-store' }).then(function (r) { return r.json(); }); catalogoOk = !!(catalogo && catalogo.itens && catalogo.itens.length); } catch (e) {}
    await extrasDoServidor();
    blocoTeste();
    desenhar();
    campos();
    try { var ref = new URLSearchParams(location.search).get('ref'); if (ref && /^SD-[A-Z0-9]{6}$/.test(ref)) localStorage.setItem('selo.ref', ref); } catch (e) {}
    document.addEventListener('selo:cambio', function () { desenhar(); });
    selo();
    var f = document.getElementById('form-pedido'); if (f) f.addEventListener('submit', pedir);
    visita();
  });
  window.Selo = { ler: ler, textoCarrinho: textoCarrinho, adicionar: adicionar, cpfValido: cpfValido, item: item, limpar: function () { localStorage.removeItem(CHAVE); desenhar(); } };
})();
