/* Corpo do passo Itens da gaveta (P3b, T3): ItemCarrinho com --r-card, barra do mínimo sem caixa e a `key` do bloco animado da v5
   (referencia.html:3135-3146, 3758-3770 e 3735-3745).
   - O <li> do item e o fundo vermelho do arraste têm raio 22 px (--r-card); o cartão de dentro segue com --r-md (14 px).
   - A barra do pedido mínimo é só um bloco `px-1 py-1` (4 px), sem borda, sem fundo e sem caixa.
   - O bloco animado de cada passo só é remontado quando muda o passo, o estado "pedido pronto" ou o vazio (a v5 não o remonta ao
     abrir e fechar a gaveta).
   Rodar: npm run test:e2e -- gaveta-itens */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { abrirSite, abrirCard, montarNoModal } from './passos';

const gavetaDoPedido = (page: Page) => page.getByRole('complementary', { name: 'Seu pedido' });
const bloco = (gaveta: Locator) => gaveta.locator('div.sem-barra > div').first();

async function abrirComItens(page: Page, qtd = 1) {
  await abrirSite(page);
  for (let i = 0; i < qtd; i++) {
    await abrirCard(page, 'bebidas', 'Coca-Cola 350 ml');
    await montarNoModal(page, []);
  }
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = gavetaDoPedido(page);
  await expect(gaveta.locator('header')).toBeVisible();
  return gaveta;
}

test('o item do carrinho e o fundo do arraste têm raio de 22 px (--r-card); o cartão de dentro, 14 px (--r-md)', async ({ page }) => {
  const gaveta = await abrirComItens(page);
  const raios = await gaveta.evaluate((a) => {
    const li = [...a.querySelectorAll('ul > li')].find((e) => e.querySelector('button[aria-label^="Remover"]'))!;
    const r = (e: Element | null) => (e ? getComputedStyle(e).borderTopLeftRadius : null);
    return { li: r(li), fundo: r(li.querySelector(':scope > div[aria-hidden="true"]')), cartao: r(li.querySelector(':scope > div:not([aria-hidden])')) };
  });
  expect(raios).toEqual({ li: '22px', fundo: '22px', cartao: '14px' });
});

test('a barra do pedido mínimo não tem caixa: sem borda, sem fundo, padding de 4 px e margem de 16 px embaixo', async ({ page }) => {
  const gaveta = await abrirComItens(page);
  const barra = gaveta.getByText(/para o pedido mínimo|Pedido mínimo atingido/).locator('xpath=ancestor::div[contains(@class,"mb-4")][1]');
  const css = await barra.evaluate((e) => { const c = getComputedStyle(e); return { borda: c.borderTopWidth, fundo: c.backgroundColor, padding: `${c.paddingTop} ${c.paddingRight}`, margem: c.marginBottom, raio: c.borderTopLeftRadius }; });
  expect(css).toEqual({ borda: '0px', fundo: 'rgba(0, 0, 0, 0)', padding: '4px 4px', margem: '16px', raio: '0px' });
  await expect(barra.locator('div.h-1\\.5')).toHaveCount(1);   // a trilha de 6 px da barra continua lá
});

test('a key do bloco animado: fechar e abrir a gaveta NÃO remonta o bloco; mudar de passo remonta', async ({ page }) => {
  const gaveta = await abrirComItens(page, 3);
  await bloco(gaveta).evaluate((e) => { (e as unknown as { __marca: string }).__marca = 'itens'; });
  await gaveta.getByRole('button', { name: 'Fechar carrinho' }).click();
  await expect.poll(async () => (await page.locator('aside[aria-label="Seu pedido"]').boundingBox())!.x).toBeGreaterThan(300);   // saiu da tela (fechada ela sai do papel de "complementary")
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  await expect(gaveta.locator('header')).toBeVisible();
  expect(await bloco(gaveta).evaluate((e) => (e as unknown as { __marca?: string }).__marca), 'o mesmo bloco depois de fechar e abrir').toBe('itens');

  await gaveta.getByRole('button', { name: 'Continuar' }).click();
  await expect(gaveta.getByRole('button', { name: /^2\. Entrega/ })).toHaveAttribute('aria-current', 'step');
  expect(await bloco(gaveta).evaluate((e) => (e as unknown as { __marca?: string }).__marca), 'outro bloco ao mudar de passo').toBeUndefined();
});

test('o carrinho vazio continua com a ilustração e o botão "Ver o cardápio"', async ({ page }) => {
  await abrirSite(page);
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = gavetaDoPedido(page);
  await expect(gaveta.getByText('Carrinho vazio')).toBeVisible();
  await expect(gaveta.getByRole('button', { name: 'Ver o cardápio' })).toBeVisible();
});
