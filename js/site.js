/* Selo Dourado — carrinho e pedido (mesmo motor da Veloz: carrinho local, pedido na API, pagamento na Carteira). */
(function () {
  'use strict';
  var CHAVE = 'selo.carrinho';
  var catalogo = { itens: [] };
  var brl = function (n) { return 'R$ ' + Number(n).toFixed(2).replace('.', ','); };
  function ler() { try { return JSON.parse(localStorage.getItem(CHAVE)) || []; } catch (e) { return []; } }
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
  function total() { return ler().reduce(function (s, a) { var i = item(a.slug); return s + (i ? (i.precoCarteira != null ? i.precoCarteira : i.precoCheio) * a.qtd : 0); }, 0); }
  function desenhar() {
    var l = ler();
    document.querySelectorAll('[data-carrinho-contagem]').forEach(function (b) { b.textContent = l.reduce(function (s, a) { return s + a.qtd; }, 0); });
    var box = document.getElementById('carrinho-linhas'); if (!box) return;
    if (!l.length) box.innerHTML = '<p class="note">Seu carrinho está vazio. Escolha o e-CPF A1 ou o e-CNPJ A1.</p>';
    else box.innerHTML = l.map(function (a) {
      var i = item(a.slug) || { nome: a.slug, precoCheio: 0 };
      return '<div class="carrinho-linha"><span>' + i.nome + '</span><span class="qtd"><button type="button" data-menos="' + a.slug + '" aria-label="Diminuir">−</button> ' + a.qtd + ' <button type="button" data-mais="' + a.slug + '" aria-label="Aumentar">+</button></span><strong>' + brl(i.precoCheio * a.qtd) + '</strong></div>';
    }).join('');
    document.getElementById('carrinho-total').textContent = brl(total());
    document.getElementById('btn-pedido').disabled = !l.length;
  }
  function textoCarrinho() {
    return ler().map(function (a) { var i = item(a.slug); return (i ? i.nome : a.slug) + ' x' + a.qtd; }).join(', ');
  }
  async function pedir(ev) {
    ev.preventDefault();
    var f = ev.target, aviso = document.getElementById('aviso-pedido'), btn = document.getElementById('btn-pedido');
    var fone = String(f.whatsapp.value || '').replace(/\D/g, '');
    if (fone.length < 10 || fone.length > 13) { aviso.textContent = 'Confira o WhatsApp: DDD + número.'; f.whatsapp.focus(); return; }
    btn.disabled = true; aviso.textContent = 'Registrando seu pedido…';
    try {
      var r = await fetch('/api/pedido', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nome: f.nome.value, telefone: fone, email: f.email.value, itens: ler(), sessao: sessionStorage.getItem('selo.jarvis.sessao') || '' }) });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok || !j.ok) throw new Error(j.erro || 'falha');
      localStorage.setItem('selo.jarvis.fone', fone);
      aviso.innerHTML = 'Pedido <strong>' + j.numero + '</strong> registrado! Total ' + brl(j.total) + '. Agora pague pela Carteira Digital Sem Fronteira. A equipe da Selo Dourado vai te chamar no WhatsApp para os documentos e a videoconferência.';
      document.getElementById('btn-pagar').hidden = false;
      localStorage.removeItem(CHAVE); desenhar();
    } catch (e) {
      aviso.textContent = 'Não consegui registrar agora. Tente de novo em instantes ou fale com o Jarvis.';
      btn.disabled = false;
    }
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
    if (t.dataset.add) adicionar(t.dataset.add);
    else if (t.dataset.mais) mudar(t.dataset.mais, 1);
    else mudar(t.dataset.menos, -1);
  });
  document.addEventListener('DOMContentLoaded', async function () {
    try { catalogo = await fetch('/catalogo.json', { cache: 'no-store' }).then(function (r) { return r.json(); }); } catch (e) {}
    desenhar();
    var f = document.getElementById('form-pedido'); if (f) f.addEventListener('submit', pedir);
    visita();
  });
  window.Selo = { ler: ler, textoCarrinho: textoCarrinho, adicionar: adicionar };
})();
