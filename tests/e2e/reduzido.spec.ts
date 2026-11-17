/* Movimento reduzido (005a-2a): a gaveta abre com os itens e as bebidas na tela, visíveis.
   Rodar: npm run test:e2e -- reduzido */
import { test, expect, type Locator } from '@playwright/test';
import { abrirSite, abrirCard, montarNoModal, montarDoZero } from './passos';

test.use({ reducedMotion: 'reduce' });

const opacidade = (el: Locator) => el.evaluate((e) => Number(getComputedStyle(e).opacity));

test('no movimento reduzido a gaveta mostra os itens e as bebidas na tela', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'bebidas', 'Coca-Cola 350 ml');
  await montarNoModal(page, []);
  await abrirCard(page, 'bebidas', 'Coca-Cola 1,5 L');
  await montarNoModal(page, []);
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = page.getByRole('complementary', { name: 'Seu pedido' });
  await expect(gaveta).toBeInViewport({ ratio: 1 });

  const linhas = gaveta.getByRole('listitem').filter({ has: page.getByRole('button', { name: /^Remover/ }) });
  await expect(linhas).toHaveCount(2);
  for (const linha of await linhas.all()) {
    await expect(linha).toBeInViewport();
    expect(await opacidade(linha)).toBe(1);
  }

  const bebidas = gaveta.getByRole('button', { name: /^Adicionar .+ por R\$/ });
  await expect(bebidas.first()).toBeInViewport();
  expect(await opacidade(bebidas.first().locator('xpath=..'))).toBe(1);   // o <li> que entra com "subir"
});

/* O cenário em que a referência v5 deixa as linhas fora da tela no movimento reduzido
   (PEN-19: translate3d(-470.4px) em pizza-combo-desktop). No app elas ficam no lugar. */
test('desktop, pizza e combo: as linhas ficam no lugar, sem deslocamento', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await abrirSite(page);
  await montarDoZero(page, 'tradicionais');
  await montarNoModal(page, ['gt-t-grande', 'gt-s-atum', 'gt-s-americana', 'gt-e-cobertura'], 2, 'sem cebola');
  await abrirCard(page, 'promocoes', 'Combo 1');
  await montarNoModal(page, ['c1-p1-frango-catupiry', 'c1-p1-bauru', 'c1-b-coca']);
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = page.getByRole('complementary', { name: 'Seu pedido' });
  await expect(gaveta).toBeInViewport({ ratio: 1 });
  const linhas = gaveta.getByRole('listitem').filter({ has: page.getByRole('button', { name: /^Remover/ }) });
  await expect(linhas).toHaveCount(2);
  const g = (await gaveta.boundingBox())!;
  for (const linha of await linhas.all()) {
    const b = (await linha.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(g.x);                    // dentro da gaveta, não à esquerda dela
    expect(b.x + b.width).toBeLessThanOrEqual(g.x + g.width + 1);
    expect(await opacidade(linha)).toBe(1);
  }
});
