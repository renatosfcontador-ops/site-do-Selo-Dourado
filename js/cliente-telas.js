/* Área do cliente em 3 telas (regra do Renato, 29/11/2026): Início e pagamento · Meu pedido · Pós-venda.
   Também: ancoragem de preço (Carteira x Pix) e textos de Carteira/Indique/Comunidade. */
(function () {
  function abrir(aba, rolar) {
    document.querySelectorAll('[data-aba-painel]').forEach(function (p) { p.hidden = p.getAttribute('data-aba-painel') !== aba; });
    document.querySelectorAll('.cli-abas [data-aba]').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-aba') === aba)); });
    try { sessionStorage.setItem('selo.aba', aba); } catch (e) {}
    if (rolar !== false) { var n = document.querySelector('.cli-abas'); if (n) n.scrollIntoView({ block: 'start' }); }
  }
  function abaDe(id) { var el = id && document.getElementById(id); var p = el && el.closest('[data-aba-painel]'); return p ? p.getAttribute('data-aba-painel') : null; }
  function porHash() { var id = location.hash.slice(1); var a = id === 'principal' ? 'principal' : abaDe(id); if (a) { abrir(a, false); var el = document.getElementById(id); if (el) setTimeout(function () { el.scrollIntoView(); }, 50); return true; } return false; }
  function ancora() {
    var box = document.getElementById('cli-ancora'); if (!box || !window.SeloPrecos) return;
    var P = window.SeloPrecos, brl = function (v) { return Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); };
    var cfg = P.config || {}, cot = (P.estado && P.estado().cambio) || null;
    var linha = function (nome, pix, cart) { return '<tr><th>' + nome + '</th><td>' + brl(pix) + '</td><td><b>' + brl(cart) + '</b>' + (cot ? ' <small>(aprox. US$ ' + (cart / cot).toFixed(2).replace('.', ',') + ')</small>' : '') + '</td></tr>'; };
    box.innerHTML = '<table class="cli-ancora-tab"><thead><tr><th></th><th>Pix</th><th>Pela Carteira</th></tr></thead><tbody>' +
      linha('e-CPF A1', cfg.PIX_CPF || 355, cfg.CART_CPF || 237.85) + linha('e-CNPJ A1', cfg.PIX_CNPJ || 395, cfg.CART_CNPJ || 264.65) + '</tbody></table>' +
      '<p class="note">Pela Carteira você paga 33% menos. O Pix fica por último, para quem preferir.</p>';
  }
  function eco() {
    var t = { carteira: 'Já tem Carteira? Toque no botão e entre com o mesmo Google. Ainda não tem? O cadastro leva poucos minutos.',
              comunidade: 'Já é da Comunidade? Entre com o mesmo Google. Ainda não? Faça o seu cadastro.',
              afiliados: 'Já é afiliado? Entre com o mesmo Google. Ainda não? Cadastre-se no Portal dos Afiliados.' };
    document.querySelectorAll('[data-eco-status]').forEach(function (p) { var k = p.getAttribute('data-eco-status'); if (t[k]) p.textContent = t[k]; });
  }
  function iniciar() {
    document.querySelectorAll('.cli-abas [data-aba]').forEach(function (b) { b.addEventListener('click', function () { abrir(b.getAttribute('data-aba')); }); });
    document.querySelectorAll('[data-ir-aba]').forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); abrir(a.getAttribute('data-ir-aba')); var id = a.getAttribute('href').slice(1); var el = document.getElementById(id); if (el && id !== 'principal') el.scrollIntoView(); }); });
    if (!porHash()) { var s = null; try { s = sessionStorage.getItem('selo.aba'); } catch (e) {} abrir(s || 'principal', false); }
    window.addEventListener('hashchange', porHash);
    eco(); ancora(); if (window.SeloPrecos && window.SeloPrecos.onAtualizar) window.SeloPrecos.onAtualizar(ancora);
  }

  // Pagar pela Carteira: o Selo cria o pedido na Carteira (valor promocional em US$) e leva o cliente direto para a tela de pagamento.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-pagar-carteira]'); if (!a) return;
    e.preventDefault(); var st = document.getElementById('cli-carteira-status'); if (st) st.textContent = 'Preparando o pagamento na Carteira…';
    fetch('/api/cliente/carteira/pagar', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: '{}' })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (j.ok && j.url) location.href = j.url; else if (st) st.textContent = j.erro || 'Não foi possível agora. Tente de novo.'; })
      .catch(function () { if (st) st.textContent = 'Sem conexão agora. Tente de novo.'; });
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  window.SeloAbas = { abrir: abrir };
})();
