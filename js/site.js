const chat = document.querySelector('#jarvis');
const messages = document.querySelector('#mensagens');
const replies = document.querySelector('#respostas');
let opener;

function addMessage(author, content) {
  const message = document.createElement('p');
  message.className = author === 'Jarvis' ? 'message' : 'message visitor';

  const speaker = document.createElement('strong');
  speaker.textContent = author;
  message.append(speaker, content);
  messages.append(message);
  messages.scrollTop = messages.scrollHeight;
}

function offerReplies(choices, showWallet = false) {
  replies.replaceChildren();

  if (showWallet) {
    const walletLink = document.querySelector('[data-wallet-promo]').cloneNode();
    walletLink.textContent = 'Credenciar-se na Carteira (nova aba)';
    replies.append(walletLink);
  }

  for (const [label, next] of choices) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = showWallet ? 'button outline' : 'button';
    button.textContent = label;
    button.addEventListener('click', () => {
      addMessage('Você', label);
      next();
      replies.firstElementChild.focus();
    });
    replies.append(button);
  }
}

function promoPrice(type) {
  return 'R$ 395,00';
}

function chooseCertificate() {
  messages.replaceChildren();
  addMessage('Jarvis', 'Olá! Na promoção exclusiva da Carteira Digital Sem Fronteira, o certificado digital A1 (e-CPF ou e-CNPJ) sai por R$ 395,00. Qual você precisa?');
  offerReplies([
    ['e-CPF A1', () => requestDemoData('e-CPF A1', 'CPF')],
    ['e-CNPJ A1', () => requestDemoData('e-CNPJ A1', 'CNPJ')],
  ]);
}

function requestDemoData(type, documentType) {
  addMessage('Jarvis', `Você escolheu ${type}. Para simular o pedido, preciso de nome, ${documentType}, e-mail e WhatsApp. Use o perfil fictício do teste.`);
  offerReplies([['Usar dados fictícios', () => {
    addMessage('Jarvis', `Perfil de teste selecionado. Nome Cliente Exemplo, ${documentType} de demonstração, e-mail cliente@example.invalid e WhatsApp fictício. O ${type} sai por ${promoPrice(type)} pela Carteira Digital Sem Fronteira. Cadastre-se na Carteira, faça a recarga por Pix e use a promoção; a conversão é feita na Carteira. Aqui, tudo é simulado.`);
    offerReplies([
      ['Simular pagamento pela Carteira', () => simulatePayment(type)],
    ], true);
  }]]);
}

function simulatePayment(type) {
  addMessage('Jarvis', `Simulação do pagamento de ${promoPrice(type)} para o ${type} pela Carteira Digital Sem Fronteira. Cadastre-se na Carteira, faça a recarga por Pix e use a promoção; a conversão é feita na Carteira.`);
  offerReplies([['Simular recebimento do link', simulateValidation]], true);
}

function simulateValidation() {
  addMessage('Jarvis', 'Link de videoconferência simulado. Na operação prevista, ele pode chegar pelo contador. Tenha um documento oficial com foto em mãos e, no fim da gravação, envie uma captura de tela do encerramento.');
  offerReplies([['Simular envio da captura', queueForReview]]);
}

function queueForReview() {
  addMessage('Jarvis', 'Captura simulada. O pedido está na fila do Renato. Ele aprova cada caso individualmente antes da liberação.');
  offerReplies([['Simular aprovação do Renato', () => {
    addMessage('Jarvis', 'Aprovação simulada. Na operação prevista, é neste momento que o certificado A1 seria liberado em arquivo.');
    offerReplies([['Recomeçar demonstração', chooseCertificate]]);
  }]]);
}

for (const button of document.querySelectorAll('[data-chat]')) {
  button.addEventListener('click', () => {
    opener = button;
    if (!messages.hasChildNodes()) chooseCertificate();
    chat.showModal();
    messages.scrollTop = messages.scrollHeight;
  });
}

chat.addEventListener('close', () => opener?.focus());
