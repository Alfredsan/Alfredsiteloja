/* Modal do produto com movimento normal e relógio real: a caixa tem de chegar
   à opacidade 1 (a animação de entrada termina) e o "Adicionar" tem de funcionar.
   Sem page.clock: as molas do framer-motion precisam de tempo real para terminar. */
import { test, expect } from '@playwright/test';
import { abrirSite, abrirCard, montarNoModal } from './passos';

test('modal abre com animação até a opacidade 1 e o Adicionar funciona', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'promocoes', 'Combo 1');

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect.poll(() => dialog.evaluate((el) => getComputedStyle(el).opacity), { timeout: 5_000 }).toBe('1');

  await montarNoModal(page, ['c1-p1-frango-catupiry', 'c1-p1-bauru', 'c1-b-coca'], 2);
  await expect(page.getByRole('button', { name: /Abrir carrinho, [1-9]/ })).toBeVisible();
});
