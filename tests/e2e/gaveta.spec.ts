/* Gaveta do carrinho (005a-1): pedido mínimo, arrastar para remover e lixeira.
   Rodar: npm run test:e2e -- gaveta */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { abrirSite, abrirCard, montarNoModal, montarDoZero } from './passos';

const gavetaDoPedido = (page: Page) => page.getByRole('complementary', { name: 'Seu pedido' });

/* Linhas do carrinho: os itens de lista que têm o botão "Remover". */
const linhasDoCarrinho = (gaveta: Locator) =>
  gaveta.getByRole('listitem').filter({ has: gaveta.page().getByRole('button', { name: 'Remover' }) });

/* Arrasta a linha pela direita (longe do botão de remover) no eixo horizontal.
   Espera a gaveta terminar de entrar (animação do x): medida no meio da animação,
   a linha ainda está fora da tela, o mouse não pega nela e o arraste não começa. */
async function arrastar(page: Page, gaveta: Locator, linha: Locator, dx: number) {
  const largura = page.viewportSize()!.width;
  await expect.poll(async () => {
    const g = await gaveta.boundingBox();
    return g ? Math.round(g.x + g.width) : -1;
  }).toBe(largura);
  const box = (await linha.boundingBox())!;
  const x = box.x + box.width - 16;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 12 });
  await page.mouse.up();
}

test('abaixo de R$ 15,00 o botão Continuar fica bloqueado', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'c-lata', 'Coca-Cola 350 ml');   // R$ 7,00
  await montarNoModal(page, []);
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = gavetaDoPedido(page);
  await expect(gaveta.getByRole('button', { name: 'Continuar' })).toBeDisabled();
  await expect(gaveta.getByText(/Faltam/)).toBeVisible();
});

test('a partir de R$ 15,00 o botão Continuar libera', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'c-15', 'Coca-Cola 1,5 L');     // R$ 13,00 cada, 2 = R$ 26,00
  await montarNoModal(page, [], 2);
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  await expect(gavetaDoPedido(page).getByRole('button', { name: 'Continuar' })).toBeEnabled();
});

/* O "−" só existe na etapa de itens, e a tela não deixa chegar ao pagamento abaixo do mínimo;
   por isso o bloqueio é conferido onde o carrinho muda de valor. */
test('diminuir abaixo do mínimo bloqueia o Continuar e aumentar de novo libera', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'c-15', 'Coca-Cola 1,5 L');
  await montarNoModal(page, [], 2);                     // R$ 26,00
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = gavetaDoPedido(page);
  const continuar = gaveta.getByRole('button', { name: 'Continuar' });
  await expect(continuar).toBeEnabled();
  await gaveta.getByRole('button', { name: 'Diminuir quantidade' }).click();   // R$ 13,00
  await expect(continuar).toBeDisabled();
  await gaveta.getByRole('button', { name: 'Aumentar quantidade' }).click();   // R$ 26,00
  await expect(continuar).toBeEnabled();
});

test('arrastar a linha além do limiar remove o item', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'c-lata', 'Coca-Cola 350 ml');
  await montarNoModal(page, []);
  await abrirCard(page, 'c-15', 'Coca-Cola 1,5 L');
  await montarNoModal(page, []);
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = gavetaDoPedido(page);
  const linhas = linhasDoCarrinho(gaveta);
  await expect(linhas).toHaveCount(2);
  await arrastar(page, gaveta, linhas.first(), -220);
  await expect(linhas).toHaveCount(1);
});

test('arrastar pouco mantém o item no carrinho', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'c-lata', 'Coca-Cola 350 ml');
  await montarNoModal(page, []);
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = gavetaDoPedido(page);
  const linhas = linhasDoCarrinho(gaveta);
  await expect(linhas).toHaveCount(1);
  await arrastar(page, gaveta, linhas.first(), -40);
  await expect(linhas).toHaveCount(1);
});

test('a lixeira (Remover) continua removendo o item', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'c-lata', 'Coca-Cola 350 ml');
  await montarNoModal(page, []);
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = gavetaDoPedido(page);
  await gaveta.getByRole('button', { name: 'Remover' }).click();
  await expect(gaveta.getByText('Carrinho vazio')).toBeVisible();
});
