/* Passos do cliente no navegador, usados pelo teste ponta a ponta (pedido.spec.ts).
   Cada função faz o que uma pessoa faria na tela: tocar no card, marcar opções,
   preencher o checkout. Nada aqui chama as funções de src/lib diretamente. */
import type { Page } from '@playwright/test';

/** Espera a tela "Acendendo o forno" sair da frente. */
export async function abrirSite(page: Page) {
  await page.goto('/');
  await page.locator('.carregando').waitFor({ state: 'detached', timeout: 10_000 });
}

/** Marca as opções do modal aberto (ids do cardapio.json), ajusta a quantidade e adiciona. */
export async function montarNoModal(page: Page, opcoes: string[], qtd = 1, obs = '') {
  const modal = page.getByRole('dialog');
  for (const id of opcoes) await modal.locator(`#opt-${id}`).check();
  for (let i = 1; i < qtd; i++) await modal.getByRole('button', { name: 'Aumentar quantidade' }).click();
  if (obs) await modal.locator('#obs').fill(obs);
  await modal.getByRole('button', { name: /^Adicionar/ }).click();
  await modal.waitFor({ state: 'detached' });
}

/** Abre um card pelo título dentro de uma seção do cardápio (ex.: 'promocoes', 'Combo 1'). */
export async function abrirCard(page: Page, secao: string, titulo: string) {
  await page.locator(`#sec-${secao} button.group`, { hasText: titulo }).first().click();
}

/** "Montar do zero" de uma categoria de sabores (ex.: 'tradicionais'). */
export async function montarDoZero(page: Page, secao: string) {
  await page.locator(`#sec-${secao}`).getByRole('button', { name: 'Montar do zero' }).click();
}

export interface DadosCheckout {
  modo: 'delivery' | 'retirada';
  nome: string;
  bairro?: string;     // id do bairro (delivery)
  endereco?: string;   // delivery
  pagamento: 'pix' | 'dinheiro' | 'credito' | 'debito' | 'picpay';
  troco?: string;
  cupom?: string;
  horario?: string;    // 'HH:MM' — só existe com a loja fechada
}

/** Do carrinho até o "Pedido montado". Devolve a mensagem que vai no link do WhatsApp. */
export async function fecharPedido(page: Page, d: DadosCheckout): Promise<string> {
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = page.getByRole('complementary', { name: 'Seu pedido' });
  await gaveta.getByRole('button', { name: 'Continuar' }).click();

  if (d.modo === 'retirada') await gaveta.getByText('Retirada', { exact: true }).click();
  await gaveta.locator('#nome').fill(d.nome);
  if (d.modo === 'delivery') {
    await gaveta.locator('#bairro').selectOption(d.bairro!);
    await gaveta.locator('#end').fill(d.endereco!);
  }
  await gaveta.getByRole('button', { name: 'Ir para o pagamento' }).click();

  if (d.horario) await gaveta.locator('#horario').selectOption(d.horario);
  await gaveta.locator(`#pg-${d.pagamento}`).check();
  if (d.troco) await gaveta.locator('#troco').fill(d.troco);
  if (d.cupom) {
    await gaveta.locator('#cupom').fill(d.cupom);
    await gaveta.getByRole('button', { name: 'Aplicar' }).click();
  }
  await gaveta.getByRole('button', { name: /^Fechar pedido/ }).click();

  const href = await gaveta.getByRole('link', { name: 'Enviar no WhatsApp' }).getAttribute('href');
  const url = new URL(href!);
  return url.searchParams.get('text') ?? '';
}

/* O real formatado usa espaço não separável depois de "R$"; as mensagens da Fase 3
   foram gravadas com espaço comum. */
export const semNbsp = (s: string) => s.replace(/ /g, ' ');
