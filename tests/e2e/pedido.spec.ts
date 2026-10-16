/* T10 — teste ponta a ponta do pedido, no navegador de verdade.
   Os dois primeiros pedidos são os gravados no site ORIGINAL na Fase 3: a mensagem
   do WhatsApp gerada aqui tem de ser idêntica, caractere por caractere.
   O terceiro confere o pedido agendado com a loja fechada (decisão de 03/10).
   Rodar: npm run test:e2e   (sobe o `npm run dev` sozinho se ele não estiver rodando) */
import { test, expect } from '@playwright/test';
import { abrirSite, abrirCard, montarDoZero, montarNoModal, fecharPedido, semNbsp } from './passos';

// Os testes de pedido checam o fluxo e a mensagem, não a animação: movimento reduzido
// deixa o modal e a gaveta no estado final, sem depender do relógio do Playwright.
test.use({ reducedMotion: 'reduce' });

const ABERTA = new Date('2026-09-26T20:00:00-03:00');   // sábado, 20h
const FECHADA = new Date('2026-09-30T15:00:00-03:00');  // quarta, 15h

test('pedido de ENTREGA com cupom: mensagem idêntica à do site original', async ({ page }) => {
  await page.clock.setFixedTime(ABERTA);
  await abrirSite(page);

  await abrirCard(page, 'promocoes', 'Combo 1');
  await montarNoModal(page, ['c1-p1-frango-catupiry', 'c1-p1-bauru', 'c1-b-coca'], 2);
  await montarDoZero(page, 'tradicionais');
  await montarNoModal(page, ['gt-t-grande', 'gt-s-atum', 'gt-s-americana', 'gt-e-cobertura'], 2, 'sem cebola');

  const msg = await fecharPedido(page, {
    modo: 'delivery', nome: 'Cliente Teste', bairro: 'r2', endereco: 'Rua das Flores, 123',
    pagamento: 'dinheiro', troco: 'R$ 300,00', cupom: 'PIZZA20',
  });
  expect(semNbsp(msg)).toBe('*Pedido — Pizzaria Chefe Paulista*\n\n2x Combo 1 — R$ 109,98\n   • 1/2 01 · Frango c/ Catupiry\n   • 1/2 02 · Bauru\n   • Coca-Cola 1,5 L\n2x Pizza Tradicional — R$ 126,00\n   • Grande — 8 pedaços\n   • 1/2 17 · Atum\n   • 1/2 18 · Americana\n   • Cobertura extra\n   obs: sem cebola\n\nSubtotal: R$ 235,98\nDesconto (PIZZA20): -R$ 47,20\nEntrega (Alto Boa Vista): R$ 8,00\nTaxa de serviço: R$ 0,99\n*Total: R$ 197,77*\n\nCliente: Cliente Teste\nEndereço: Rua das Flores, 123, Alto Boa Vista\nPagamento: Dinheiro (troco para R$ 300,00)');
});

test('pedido de RETIRADA: mensagem idêntica à do site original', async ({ page }) => {
  await page.clock.setFixedTime(ABERTA);
  await abrirSite(page);

  await montarDoZero(page, 'tradicionais');
  await montarNoModal(page, ['gt-t-broto', 'gt-s-caipira']);

  const msg = await fecharPedido(page, { modo: 'retirada', nome: 'Retira Teste', pagamento: 'pix', cupom: 'WELCOME5' });
  expect(semNbsp(msg)).toBe('*Pedido — Pizzaria Chefe Paulista*\n\n1x Pizza Tradicional — R$ 38,00\n   • Broto — 4 pedaços\n   • 20 · Caipira\n\nSubtotal: R$ 38,00\nDesconto (WELCOME5): -R$ 5,00\nRetirada no balcão\nTaxa de serviço: R$ 0,99\n*Total: R$ 33,99*\n\nCliente: Retira Teste\nPagamento: PIX');
});

test('loja FECHADA: aviso antes do pagamento e pedido sai como agendado', async ({ page }) => {
  await page.clock.setFixedTime(FECHADA);
  await abrirSite(page);

  await montarDoZero(page, 'tradicionais');
  await montarNoModal(page, ['gt-t-broto', 'gt-s-caipira']);

  const msg = await fecharPedido(page, { modo: 'retirada', nome: 'Agenda Teste', pagamento: 'pix', horario: '19:30' });
  const linhas = semNbsp(msg).split('\n');
  expect(linhas[0]).toBe('*PEDIDO AGENDADO para hoje às 19h30* (enviado com a loja fechada)');
  expect(linhas[1]).toBe('');
  expect(linhas[2]).toBe('*Pedido — Pizzaria Chefe Paulista*');
  await expect(page.getByText('Agendado · retirada hoje às 19h30')).toBeVisible();
});

test('loja FECHADA: o aviso aparece antes das formas de pagamento', async ({ page }) => {
  await page.clock.setFixedTime(FECHADA);
  await abrirSite(page);
  await montarDoZero(page, 'tradicionais');
  await montarNoModal(page, ['gt-t-broto', 'gt-s-caipira']);
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = page.getByRole('complementary', { name: 'Seu pedido' });

  // Navega até o pagamento
  await gaveta.getByRole('button', { name: /^Continuar/ }).click();
  await gaveta.locator('#nome').fill('Ana');
  await gaveta.getByText('Retirada', { exact: true }).click();
  await gaveta.getByRole('button', { name: 'Ir para o pagamento' }).click();

  const aviso = gaveta.getByText('Loja fechada agora');
  await expect(aviso).toBeVisible();
  const yAviso = (await aviso.boundingBox())!.y;
  const yPagamento = (await gaveta.getByText('Forma de pagamento').boundingBox())!.y;
  expect(yAviso).toBeLessThan(yPagamento);
  await expect(gaveta.locator('#horario')).toHaveValue('18:00');   // padrão: horário de abertura
});
