/* Jarvis — widget de atendimento da vitrine Selo Dourado.
   Fala com /api/chat. Se o servidor estiver em modo "off", não finge IA:
   entrega o atendimento humano pelo WhatsApp com o resumo do carrinho. */
(function () {
  'use strict';

  var CHAVE_SESSAO = 'selo.jarvis.sessao';
  var CHAVE_FONE = 'selo.jarvis.fone';
  var MAX_HISTORICO = 30;
  // v5: perguntas de preço são respondidas aqui, com os MESMOS números da página (preço cheio + dólar com câmbio do dia).
  // Evita que o atendimento automático repita preço antigo. Desligar: false (o chat então só envia o resumo de preços no contexto).
  var RESPONDER_PRECO_LOCAL = true;
  var RE_PRECO = /pre[çc]o|quanto|custa|custo|valor|valores|d[óo]lar|us\$|r\$|promo|barato|cobr|pagar|pagamento|pix/i;

  var cfg = null;
  var el = null;
  var aberto = false;
  var etapa = 'telefone';
  var sessao = '';
  var historico = [];
  var catalogo = null;
  var ocupado = false;

  function $(s, r) { return (r || document).querySelector(s); }

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 's-' + Date.now() + '-' + Math.random().toString(16).slice(2);
  }

  function foneValido(v) {
    var d = String(v || '').replace(/\D/g, '');
    return d.length === 10 || d.length === 11;
  }

  function mascarar(v) {
    var d = String(v || '').replace(/\D/g, '').slice(0, 11);
    if (d.length <= 2) return d;
    if (d.length <= 6) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    if (d.length <= 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
    return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
  }

  function textoCarrinho() {
    var linhas = (window.Selo && Selo.ler()) || [];
    if (!linhas.length) return '';
    if (!catalogo) return linhas.length + ' item(ns) no carrinho';
    var partes = linhas.map(function (l) {
      var item = (catalogo.itens || []).filter(function (i) { return i.slug === l.slug; })[0];
      return (item ? item.nome : l.slug) + ' x' + l.qtd;
    });
    return partes.join(', ');
  }

  function linkWhats(fone) {
    var numero = String((cfg.loja && cfg.loja.whatsapp) || '').replace(/\D/g, '');
    var carrinho = textoCarrinho();
    var msg = 'Oi! Sou ' + (fone ? fone : 'cliente') + ' e falei com o Jarvis na loja.';
    if (carrinho) msg += ' Meu carrinho: ' + carrinho + '.';
    msg += ' Quero continuar o atendimento.';
    var texto = encodeURIComponent(msg);
    if (numero.length >= 12) return 'https://wa.me/' + numero + '?text=' + texto;
    return '/#pedido';
  }

  function montar() {
    var nome = (cfg.chat && cfg.chat.nome) || 'Jarvis';
    var papel = (cfg.chat && cfg.chat.papel) || 'vendedor do Grupo Reis';

    el = document.createElement('section');
    el.className = 'jr';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'false');
    el.setAttribute('aria-label', 'Atendimento com ' + nome);
    el.innerHTML =
      '<header class="jr-topo">' +
        '<span class="jr-avatar" aria-hidden="true">' + nome.charAt(0) + '</span>' +
        '<span class="jr-quem"><b>' + nome + '</b><span class="jr-status"><i></i>' + papel + '</span></span>' +
        '<button class="jr-fechar" type="button" aria-label="Fechar atendimento">×</button>' +
      '</header>' +
      '<div class="jr-msgs" id="jr-msgs" role="log" aria-live="polite"></div>' +
      '<div class="jr-campo">' +
        '<form class="jr-linha" id="jr-form">' +
          '<input id="jr-entrada" type="tel" inputmode="numeric" autocomplete="off" placeholder="Seu WhatsApp com DDD" aria-label="Seu WhatsApp com DDD">' +
          '<button class="jr-enviar" id="jr-enviar" type="submit" aria-label="Enviar">→</button>' +
        '</form>' +
        '<p class="jr-nota" id="jr-nota">Seu número fica só com a Selo Dourado e serve para registrar este atendimento.</p>' +
        '<a class="jr-whats" id="jr-whats" href="#" target="_blank" rel="noopener" hidden>Continuar no WhatsApp</a>' +
      '</div>';

    document.body.appendChild(el);

    $('.jr-fechar', el).addEventListener('click', fechar);
    $('#jr-form', el).addEventListener('submit', enviar);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && aberto) fechar();
    });
  }

  function bolha(texto, tipo) {
    var d = document.createElement('div');
    d.className = 'jr-msg ' + tipo;
    d.textContent = texto;
    $('#jr-msgs').appendChild(d);
    $('#jr-msgs').scrollTop = $('#jr-msgs').scrollHeight;
    return d;
  }

  function digitando() {
    var d = document.createElement('div');
    d.className = 'jr-msg bot';
    d.innerHTML = '<span class="jr-digitando"><span></span><span></span><span></span></span>';
    $('#jr-msgs').appendChild(d);
    $('#jr-msgs').scrollTop = $('#jr-msgs').scrollHeight;
    return d;
  }

  function perguntarFone() {
    etapa = 'telefone';
    var entrada = $('#jr-entrada');
    entrada.type = 'tel';
    entrada.placeholder = 'Seu WhatsApp com DDD';
    entrada.setAttribute('aria-label', 'Seu WhatsApp com DDD');
    entrada.focus();
    bolha('Antes de começar: me passa seu WhatsApp com DDD? Assim o atendimento fica registrado no seu nome.', 'bot');
  }

  function irParaHumano() {
    etapa = 'humano';
    var entrada = $('#jr-entrada');
    entrada.disabled = true;
    entrada.placeholder = 'Atendimento segue no WhatsApp';
    $('.jr-enviar').disabled = true;
    var w = $('#jr-whats');
    w.hidden = false;
    w.href = linkWhats(localStorage.getItem(CHAVE_FONE) || '');
    bolha('O atendimento automático está desligado agora. Clique abaixo para falar com a Selo Dourado no WhatsApp — já vou com seu carrinho.', 'sistema');
  }

  function conversa() {
    etapa = 'conversa';
    var entrada = $('#jr-entrada');
    entrada.type = 'text';
    entrada.disabled = false;
    entrada.placeholder = 'Escreva sua dúvida';
    entrada.setAttribute('aria-label', 'Sua mensagem');
    $('.jr-enviar').disabled = false;
    entrada.focus();
  }

  function desligado(resposta) {
    if (resposta && resposta.mensagem) bolha(resposta.mensagem, 'bot');
    irParaHumano();
  }

  async function falar(texto, tipo) {
    if (ocupado) return;
    ocupado = true;
    var espera = digitando();
    try {
      var r = await fetch((cfg.chat && cfg.chat.rota) || '/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          sessao: sessao,
          mensagem: texto,
          telefone: localStorage.getItem(CHAVE_FONE) || '',
          contexto: {
            carrinho: textoCarrinho(),
            pagina: location.pathname,
            precos: (window.SeloPrecos && SeloPrecos.resumo()) || '',
            entregaDias: (cfg.chat && cfg.chat.entregaDias) || 7
          },
          historico: historico.slice(-MAX_HISTORICO)
        })
      });
      var dados = await r.json().catch(function () { return {}; });
      espera.remove();

      if (!r.ok || !dados || dados.modo === 'off') {
        desligado(dados);
      } else {
        var resposta = dados.resposta || dados.mensagem || '';
        if (resposta) {
          bolha(resposta, 'bot');
          historico.push({ papel: 'jarvis', texto: resposta });
        }
        conversa();
      }
    } catch (e) {
      espera.remove();
      bolha('Não consegui falar com o atendimento agora.', 'sistema');
      irParaHumano();
    } finally {
      ocupado = false;
    }
  }

  async function responderPreco() {
    if (ocupado) return;
    ocupado = true;
    var espera = digitando();
    try { await Promise.race([SeloPrecos.pronto, new Promise(function (r) { setTimeout(r, 6000); })]); } catch (e) {}
    await new Promise(function (r) { setTimeout(r, 450); });
    espera.remove();
    var texto = SeloPrecos.resposta();
    bolha(texto, 'bot');
    historico.push({ papel: 'jarvis', texto: texto });
    ocupado = false;
  }

  function enviar(ev) {
    ev.preventDefault();
    var entrada = $('#jr-entrada');
    var valor = String(entrada.value || '').trim();
    if (!valor) return;

    if (etapa === 'telefone') {
      if (!foneValido(valor)) {
        entrada.setAttribute('aria-invalid', 'true');
        entrada.style.borderColor = 'var(--danger)';
        return;
      }
      entrada.style.borderColor = '';
      entrada.removeAttribute('aria-invalid');
      var limpo = valor.replace(/\D/g, '');
      localStorage.setItem(CHAVE_FONE, limpo);
      bolha(mascarar(limpo), 'eu');
      entrada.value = '';
      historico.push({ papel: 'cliente', texto: 'meu whatsapp: ' + limpo });
      falar('[abertura] cliente informou o WhatsApp e quer atendimento', 'abertura');
      return;
    }

    if (etapa !== 'conversa') return;
    bolha(valor, 'eu');
    historico.push({ papel: 'cliente', texto: valor });
    entrada.value = '';
    if (RESPONDER_PRECO_LOCAL && window.SeloPrecos && RE_PRECO.test(valor)) { responderPreco(); return; }
    falar(valor, 'mensagem');
  }

  function abrir() {
    if (!el) montar();
    aberto = true;
    el.classList.add('aberto');
    document.body.classList.add('jr-aberto');

    if (!$('#jr-msgs').children.length) {
      var oi = (cfg.chat && cfg.chat.boasVindas) || 'Oi! Como posso ajudar?';
      bolha(oi, 'bot');
      var fone = localStorage.getItem(CHAVE_FONE);
      if (fone) {
        bolha('Bem-vindo de volta. Pode mandar sua dúvida.', 'bot');
        conversa();
      } else if (cfg.chat && cfg.chat.pedirWhatsapp) {
        perguntarFone();
      } else {
        conversa();
      }
    }

    var entrada = $('#jr-entrada');
    if (entrada && !entrada.disabled) entrada.focus();
  }

  function fechar() {
    if (!el) return;
    aberto = false;
    el.classList.remove('aberto');
    document.body.classList.remove('jr-aberto');
    var gatilho = document.querySelector('[data-jarvis]');
    if (gatilho) gatilho.focus();
  }

  function ligarGatilhos() {
    document.querySelectorAll('[data-jarvis]').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.preventDefault();
        if (aberto) fechar(); else abrir();
      });
    });
  }

  async function iniciar() {
    sessao = sessionStorage.getItem(CHAVE_SESSAO) || uuid();
    sessionStorage.setItem(CHAVE_SESSAO, sessao);

    try {
      cfg = await fetch('/config.json', { cache: 'no-store' }).then(function (r) { return r.json(); });
    } catch (e) { cfg = { loja: {}, chat: {} }; }

    try {
      catalogo = await fetch('/catalogo.json', { cache: 'no-store' }).then(function (r) { return r.json(); });
    } catch (e) { catalogo = null; }

    ligarGatilhos();
  }

  document.addEventListener('DOMContentLoaded', iniciar);

  window.Jarvis = { abrir: abrir, fechar: fechar };
})();
