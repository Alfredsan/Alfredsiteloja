/* Passos do cliente no navegador, usados pelo teste ponta a ponta (pedido.spec.ts).
   Cada função faz o que uma pessoa faria na tela: tocar no card, marcar opções,
   preencher o checkout. Nada aqui chama as funções de src/lib diretamente. */
import { expect, type Page } from '@playwright/test';
import dados from '../../src/data/cardapio.json';

/** Espera a tela "Acendendo o forno" sair da frente. */
export async function abrirSite(page: Page) {
  await page.goto('/');
  await page.locator('.carregando').waitFor({ state: 'detached', timeout: 10_000 });
}

/** Marca as opções do modal aberto (ids do cardapio.json), ajusta a quantidade e adiciona. */
export async function montarNoModal(page: Page, opcoes: string[], qtd = 1, obs = '') {
  const modal = page.getByRole('dialog');
  for (const id of opcoes) await marcarOpcao(page, id);
  for (let i = 1; i < qtd; i++) await modal.getByRole('button', { name: 'Aumentar quantidade' }).click();
  if (obs) await modal.locator('#obs').fill(obs);
  await modal.getByRole('button', { name: /^Adicionar/ }).click();
  await modal.waitFor({ state: 'detached' });
}

/** Marca uma opção do modal tocando no card dela, como a pessoa faz. Na v5 o input é sr-only
    e fica sob o indicador próprio (bolinha/quadrado), então o .check() direto no input é
    interceptado; o card (label) é o alvo real do toque. Confere que ficou marcado. */
export async function marcarOpcao(page: Page, id: string) {
  const modal = page.getByRole('dialog');
  await modal.locator('label', { has: page.locator(`#opt-${id}`) }).click();
  await expect(modal.locator(`#opt-${id}`)).toBeChecked();
}

/** Abre um card pelo título dentro de uma seção do cardápio (ex.: 'promocoes', 'Combo 1'). */
export async function abrirCard(page: Page, secao: string, titulo: string) {
  if (secao === 'bebidas') await modoLista(page);
  await page.locator(`#sec-${secao} button.group`, { hasText: titulo }).first().click();
}

/** A seção Bebidas abre no Barril 3D no celular (P2d) e os cards em botão só existem na Lista: espera a seção montar
    (um botão do seletor fica marcado) e, se a Lista não for o modo, troca para ela. Só mecânica; nada é afrouxado. */
async function modoLista(page: Page) {
  const seletor = page.locator('#sec-bebidas [aria-label="Modo de exibição"]');
  await expect(seletor.locator('[aria-pressed="true"]')).toHaveCount(1);
  const lista = seletor.getByRole('button', { name: 'Lista', exact: true });
  if ((await lista.getAttribute('aria-pressed')) !== 'true') await lista.click();
}

/** "Montar do zero" de uma categoria de sabores (ex.: 'tradicionais'). */
export async function montarDoZero(page: Page, secao: string) {
  await page.locator(`#sec-${secao}`).getByRole('button', { name: 'Montar do zero' }).click();
}

export interface DadosCheckout {
  modo: 'delivery' | 'retirada';
  nome: string;
  bairro?: string;     // id do bairro (delivery)
  endereco?: string;   // delivery: 'Rua X, 123'
  pagamento: 'pix' | 'dinheiro' | 'credito' | 'debito' | 'picpay';
  troco?: string;
  cupom?: string;
  horario?: string;    // 'HH:MM' — só existe com a loja fechada
}

/** Onda 2: o passo de entrega separa rua e número; o teste antigo passa os dois
 *  juntos ('Rua das Flores, 123'). Divide no último "número" do endereço. */
function dividirEndereco(endereco: string): [string, string] {
  const m = endereco.match(/^(.*),\s*(\d+.*)$/);
  return m ? [m[1], m[2]] : [endereco, ''];
}

/** Do carrinho até o "Pedido pronto!". Devolve a mensagem que vai no link do WhatsApp. */
export async function fecharPedido(page: Page, d: DadosCheckout): Promise<string> {
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = page.getByRole('complementary', { name: 'Seu pedido' });
  await gaveta.getByRole('button', { name: 'Continuar' }).click();

  if (d.modo === 'retirada') await gaveta.getByText('Retirada', { exact: true }).click();
  await gaveta.locator('#nome').fill(d.nome);
  if (d.modo === 'delivery') {
    // Onda 2: o CEP é o primeiro campo; a lista de bairros fica no modo manual.
    await gaveta.getByRole('button', { name: 'Não sei o CEP' }).click();
    const nomeBairro = dados.bairros.find((b) => b.id === d.bairro)!.nome;
    await gaveta.locator('#bairro').click();
    await gaveta.getByRole('option', { name: new RegExp(`^${nomeBairro}`) }).click();
    const [rua, numero] = dividirEndereco(d.endereco!);
    await gaveta.locator('#end').fill(rua);
    await gaveta.locator('#num').fill(numero);
  }
  await gaveta.getByRole('button', { name: 'Ir para o pagamento' }).click();

  if (d.horario) await gaveta.locator('#horario').selectOption(d.horario);
  // Formas de pagamento em cards (005a-2b): o rádio fica escondido e a pessoa toca no card.
  await gaveta.locator(`label:has(#pg-${d.pagamento})`).click();
  await expect(gaveta.locator(`#pg-${d.pagamento}`)).toBeChecked();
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
