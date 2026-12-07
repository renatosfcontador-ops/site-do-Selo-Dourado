/* Selo Dourado v5 — preços, câmbio do dia e valores em dólar da Carteira.
   TUDO que se troca com frequência está em SELO_PRECOS (logo abaixo).
   - Desligar o bloco em dólar: MOSTRAR_DOLAR = false (esconde tudo que tem a classe .dolar-only e o Jarvis para de falar em dólar).
   - Link do Pix pelo WhatsApp: preencher WHATSAPP_PIX_URL (vazio = botão escondido).
   - Câmbio: AwesomeAPI (sem chave) -> fallback open.er-api.com (sem chave) -> cache local -> CAMBIO_RESERVA. */
(function () {
  'use strict';

  var CFG = window.SELO_PRECOS = {
    MOSTRAR_DOLAR: true,            // false = esconde o bloco em dólar (ancoragem)
    PIX_CNPJ: 395,                  // preço cheio, Pix pelo site, em R$
    PIX_CPF: 355,
    DESCONTO_CARTEIRA_PCT: 33,      // regra do Renato (07/12/2026): 33% sobre o preço cheio, em R$, pela Carteira
    CART_CNPJ: 264.65,              // valor pago na Carteira, em R$ (395 x 0,67, arredondado em centavos)
    CART_CPF: 237.85,               // (355 x 0,67)
    CAMBIO_RESERVA: 5.56,           // usado só se as duas APIs e o cache falharem
    CACHE_MIN: 10,                  // minutos que a cotação salva no navegador vale
    TIMEOUT_MS: 5000,
    WHATSAPP_PIX_URL: '',           // ex.: 'https://wa.me/55...?text=...' (vazio = escondido)
    CARTEIRA_URL: 'https://carteira-digital-sem-fronteira.gruporeisglobal.com/app/'
  };
  if (window.SELO_PRECOS_CONFIG) for (var k in window.SELO_PRECOS_CONFIG) CFG[k] = window.SELO_PRECOS_CONFIG[k];

  var CHAVE_CACHE = 'selo.cambio.v2';
  var FONTES = [
    { nome: 'Banco Central (PTAX)', url: '/api/cambio',
      ler: function (j) { return j && j.ok && j.valor > 0 ? { valor: Number(j.valor), quando: Date.parse(j.quando), fonteNome: j.fonte, boletim: j.boletim } : null; } },
    { nome: 'AwesomeAPI', url: 'https://economia.awesomeapi.com.br/json/last/USD-BRL',
      ler: function (j) { var u = j && j.USDBRL; return u ? { valor: parseFloat(u.bid), quando: Number(u.timestamp) * 1000 } : null; } },
    { nome: 'ExchangeRate-API (open.er-api.com)', url: 'https://open.er-api.com/v6/latest/USD',
      ler: function (j) { return j && j.rates && j.rates.BRL ? { valor: parseFloat(j.rates.BRL), quando: Number(j.time_last_update_unix) * 1000 } : null; } }
  ];

  var estado = { cambio: CFG.CAMBIO_RESERVA, quando: null, fonte: 'reserva', tipo: 'reserva' }; // tipo: ao-vivo | cache | cache-antigo | reserva
  var ouvintes = [];

  var nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function brl(n) { return 'R$\u00a0' + nf.format(Math.round(Number(n) * 100) / 100); }
  function cambioTxt(c) { return 'R$\u00a0' + c.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 }); }
  function usd(n) { return 'US$\u00a0' + nf.format(Math.round(Number(n) * 100) / 100); }
  function brlParaUsd(b) { return b / estado.cambio; }
  function usdParaBrl(u) { return u * estado.cambio; }
  function dataHora(ms) {
    try {
      var p = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(ms)), o = {};
      p.forEach(function (x) { o[x.type] = x.value; });
      return o.day + '/' + o.month + '/' + o.year + ' ' + o.hour + ':' + o.minute;
    } catch (e) { return new Date(ms).toLocaleString('pt-BR'); }
  }
  function valido(v) { return typeof v === 'number' && isFinite(v) && v > 1 && v < 50; }

  function lerCache() {
    try { var c = JSON.parse(localStorage.getItem(CHAVE_CACHE)); return c && valido(c.valor) && c.gravadoEm ? c : null; } catch (e) { return null; }
  }
  function gravarCache(c) { try { localStorage.setItem(CHAVE_CACHE, JSON.stringify(c)); } catch (e) {} }

  function buscar(fonte) {
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var t = ctl ? setTimeout(function () { ctl.abort(); }, CFG.TIMEOUT_MS) : null;
    return fetch(fonte.url, { cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (j) {
        var d = fonte.ler(j);
        if (!d || !valido(d.valor)) throw new Error('resposta inválida');
        if (!d.quando || !isFinite(d.quando)) d.quando = Date.now();
        return { valor: d.valor, quando: d.quando, fonte: d.fonteNome || fonte.nome };
      })
      .then(function (d) { clearTimeout(t); return d; }, function (e) { clearTimeout(t); throw e; });
  }

  function textoCotacao() {
    var c = 'US$ 1 = ' + cambioTxt(estado.cambio);
    if (estado.tipo === 'reserva') return 'Equivalente em dólar aproximado, com câmbio de referência (' + c + '). Não foi possível atualizar a cotação agora.';
    var s = 'Equivalente em dólar aproximado, com o dólar ' + (estado.fonte && /Banco Central/.test(estado.fonte) ? 'do Banco Central (PTAX) ' : '') + 'de ' + dataHora(estado.quando) + ' (Brasília): ' + c;
    if (estado.tipo === 'cache-antigo') s += ' — última cotação salva; não foi possível atualizar agora';
    return s + '.';
  }

  function pintar() {
    var r = document.documentElement;
    r.classList.toggle('sem-dolar', !CFG.MOSTRAR_DOLAR);
    r.setAttribute('data-cambio-tipo', estado.tipo);
    var mapa = { cpf: CFG.CART_CPF, cnpj: CFG.CART_CNPJ };
    document.querySelectorAll('[data-cart-usd]').forEach(function (el) { var v = mapa[el.getAttribute('data-cart-usd')]; if (v != null) el.textContent = usd(brlParaUsd(v)); });
    document.querySelectorAll('[data-cart]').forEach(function (el) { var v = mapa[el.getAttribute('data-cart')]; if (v != null) el.textContent = brl(v); });
    document.querySelectorAll('[data-pix]').forEach(function (el) { var v = el.getAttribute('data-pix') === 'cnpj' ? CFG.PIX_CNPJ : CFG.PIX_CPF; el.textContent = brl(v); });
    document.querySelectorAll('[data-cotacao]').forEach(function (el) { el.textContent = textoCotacao(); if (estado.quando) el.setAttribute('data-quando', new Date(estado.quando).toISOString()); });
    document.querySelectorAll('[data-cambio]').forEach(function (el) { el.textContent = cambioTxt(estado.cambio); });
    // Pix pelo WhatsApp: botão só aparece com link https válido
    var url = String(CFG.WHATSAPP_PIX_URL || '').trim();
    var ok = /^https:\/\//i.test(url);
    document.querySelectorAll('[data-whats-pix]').forEach(function (a) {
      if (ok) { a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.hidden = false; } else { a.removeAttribute('href'); a.hidden = true; }
    });
    document.querySelectorAll('[data-whats-pix-aviso]').forEach(function (p) { p.hidden = ok; });
    ouvintes.forEach(function (f) { try { f(estado); } catch (e) {} });
    document.dispatchEvent(new CustomEvent('selo:cambio', { detail: estado }));
  }

  function aplicar(d, tipo) { estado = { cambio: d.valor, quando: d.quando, fonte: d.fonte, tipo: tipo }; pintar(); }
  function reserva() { estado = { cambio: CFG.CAMBIO_RESERVA, quando: null, fonte: 'reserva', tipo: 'reserva' }; pintar(); }

  function carregar() {
    if (!CFG.MOSTRAR_DOLAR) { pintar(); return Promise.resolve(estado); }
    var c = lerCache();
    if (c && Date.now() - c.gravadoEm < CFG.CACHE_MIN * 60000) { aplicar(c, 'cache'); return Promise.resolve(estado); }
    return buscar(FONTES[0]).catch(function () { return buscar(FONTES[1]); }).catch(function () { return buscar(FONTES[2]); })
      .then(function (d) { gravarCache({ valor: d.valor, quando: d.quando, fonte: d.fonte, gravadoEm: Date.now() }); aplicar(d, 'ao-vivo'); },
        function () { if (c) aplicar(c, 'cache-antigo'); else reserva(); })
      .then(function () { return estado; });
  }

  // Textos que o Jarvis usa (mesmos números que aparecem na página)
  function linhaPix() { return 'e-CPF A1 ' + brl(CFG.PIX_CPF) + ' e e-CNPJ A1 ' + brl(CFG.PIX_CNPJ); }
  function linhaDolar() {
    return 'e-CPF A1 ' + brl(CFG.CART_CPF) + ' (aprox. ' + usd(brlParaUsd(CFG.CART_CPF)) + ') e e-CNPJ A1 ' + brl(CFG.CART_CNPJ) + ' (aprox. ' + usd(brlParaUsd(CFG.CART_CNPJ)) + '), que é ' + CFG.DESCONTO_CARTEIRA_PCT + '% mais barato que o preço cheio';
  }
  function origemCambio() {
    return estado.tipo === 'reserva' ? 'com o dólar de referência a ' + cambioTxt(estado.cambio) : 'com o dólar a ' + cambioTxt(estado.cambio) + ' na cotação de ' + dataHora(estado.quando);
  }
  function resumo() {
    var s = 'PREÇO CHEIO, Pix pelo site: ' + linhaPix() + '.';
    if (CFG.MOSTRAR_DOLAR) s += ' VALOR PROMOCIONAL, pago na Carteira Digital Sem Fronteira: ' + linhaDolar() + ', ' + origemCambio() + '. O valor em reais é fixo; o equivalente em dólar acompanha o câmbio do dia, e a Carteira cobra em dólar.';
    return s;
  }
  function resposta() {
    var s = 'O preço cheio, em Pix pelo site, é ' + linhaPix() + '.';
    if (CFG.MOSTRAR_DOLAR) s += ' Pagando pela Carteira Digital Sem Fronteira, o valor promocional é ' + linhaDolar() + ', ' + origemCambio() + '. O valor em reais é fixo; o equivalente em dólar acompanha o câmbio do dia.';
    return s;
  }

  var pronto = new Promise(function (res) {
    function iniciar() { carregar().then(res, function () { reserva(); res(estado); }); setInterval(function () { try { localStorage.removeItem(CHAVE_CACHE); } catch (e) {} carregar(); }, 10 * 60000); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  });

  window.SeloPrecos = {
    config: CFG, pronto: pronto, brl: brl, usd: usd, usdParaBrl: usdParaBrl, brlParaUsd: brlParaUsd, resumo: resumo, resposta: resposta,
    estado: function () { return estado; },
    onAtualizar: function (f) { ouvintes.push(f); }
  };
})();
