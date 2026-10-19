/* Gaveta do carrinho (005a-1): pedido mínimo, arrastar para remover e lixeira.
   Rodar: npm run test:e2e -- gaveta */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { abrirSite, abrirCard, montarNoModal, montarDoZero } from './passos';

const gavetaDoPedido = (page: Page) => page.getByRole('complementary', { name: 'Seu pedido' });

/* Arrasta a linha pela direita (longe do botão de remover) no eixo horizontal. */
async function arrastar(page: Page, linha: Locator, dx: number) {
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

test('se o carrinho cair abaixo do mínimo, Fechar pedido também bloqueia', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'c-15', 'Coca-Cola 1,5 L');
  await montarNoModal(page, [], 2);                     // R$ 26,00
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = gavetaDoPedido(page);
  await gaveta.getByRole('button', { name: 'Continuar' }).click();
  await gaveta.locator('#nome').fill('Ana');
  await gaveta.getByText('Retirada', { exact: true }).click();
  await gaveta.getByRole('button', { name: 'Ir para o pagamento' }).click();
  await gaveta.getByRole('button', { name: 'Diminuir quantidade' }).click();   // R$ 13,00
  await expect(gaveta.getByRole('button', { name: /^Fechar pedido/ })).toBeDisabled();
});

test('arrastar a linha além do limiar remove o item', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'c-lata', 'Coca-Cola 350 ml');
  await montarNoModal(page, []);
  await abrirCard(page, 'c-15', 'Coca-Cola 1,5 L');
  await montarNoModal(page, []);
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = gavetaDoPedido(page);
  const linhas = gaveta.locator('ul > li');
  await expect(linhas).toHaveCount(2);
  await arrastar(page, linhas.first(), -220);
  await expect(linhas).toHaveCount(1);
});

test('arrastar pouco mantém o item no carrinho', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'c-lata', 'Coca-Cola 350 ml');
  await montarNoModal(page, []);
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const linhas = gavetaDoPedido(page).locator('ul > li');
  await arrastar(page, linhas.first(), -40);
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
