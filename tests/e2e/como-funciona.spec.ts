/* P1b: seção "Como funciona" (rolagem presa) e movimento reduzido por CSS, sem erro de hidratação.
   Rodar: npm run test:e2e -- como-funciona */
import { test, expect, type Page } from '@playwright/test';
import { abrirSite } from './passos';

const palco = (page: Page) => page.locator('section#como');
const aviso = (page: Page, texto: string) => palco(page).getByText(texto, { exact: true });

/** Guarda erros de console e da página, para conferir que não houve aviso de hidratação. */
function vigiar(page: Page) {
  const problemas: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problemas.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => problemas.push(`pageerror: ${e.message}`));
  return () => problemas.filter((p) => /hydrat|did not match|server rendered/i.test(p) || p.startsWith('pageerror'));
}

test('com movimento normal a seção tem ~220vh, o quadro gruda e os passos acendem com a rolagem', async ({ page }) => {
  const erros = vigiar(page);
  await abrirSite(page);
  const vh = page.viewportSize()!.height;
  const altura = (await palco(page).boundingBox())!.height;
  expect(altura).toBeGreaterThan(vh * 2.1);   // 220vh + o respiro de baixo (pb)
  expect(altura).toBeLessThan(vh * 2.9);

  const quadro = palco(page).locator('> div').first();
  expect(await quadro.evaluate((e) => getComputedStyle(e).position)).toBe('sticky');

  // No começo do trecho nenhum passo acendeu.
  await page.evaluate(() => window.scrollTo(0, document.getElementById('como')!.getBoundingClientRect().top + scrollY));
  await expect(aviso(page, 'Pedido enviado ✓')).toHaveCount(0);

  // Mais ou menos na metade: o 1º e o 2º já acenderam, o 3º ainda não.
  await page.evaluate(() => {
    const el = document.getElementById('como')!;
    window.scrollTo(0, el.getBoundingClientRect().top + scrollY + (el.offsetHeight - innerHeight) * 0.5);
  });
  await expect(aviso(page, 'Meio a meio ✓')).toBeVisible({ timeout: 5_000 });
  await expect(aviso(page, 'Taxa calculada ✓')).toBeVisible({ timeout: 5_000 });
  await expect(aviso(page, 'Pedido enviado ✓')).toHaveCount(0);

  // No fim do trecho, os três.
  await page.evaluate(() => {
    const el = document.getElementById('como')!;
    window.scrollTo(0, el.getBoundingClientRect().top + scrollY + (el.offsetHeight - innerHeight) * 0.95);
  });
  await expect(aviso(page, 'Pedido enviado ✓')).toBeVisible({ timeout: 5_000 });
  expect(erros()).toEqual([]);
});

test.describe('movimento reduzido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('altura automática, sem sticky, linha completa e sem aviso de hidratação', async ({ page }) => {
    const erros = vigiar(page);
    await abrirSite(page);
    const vh = page.viewportSize()!.height;
    const altura = (await palco(page).boundingBox())!.height;
    expect(altura).toBeLessThan(vh * 1.9);   // h-auto: bem menos que os 220vh

    const quadro = palco(page).locator('> div').first();
    expect(await quadro.evaluate((e) => getComputedStyle(e).position)).not.toBe('sticky');

    // Os três passos já aparecem acesos, sem rolar até o fim: é o aplicar(1) do efeito.
    await expect(aviso(page, 'Meio a meio ✓')).toBeVisible({ timeout: 5_000 });
    await expect(aviso(page, 'Taxa calculada ✓')).toBeVisible();
    await expect(aviso(page, 'Pedido enviado ✓')).toBeVisible();

    // O ponto animate-ping do passo atual fica escondido (divergência aceita).
    const ponto = palco(page).locator('span.animate-ping');
    await expect(ponto).toHaveCount(1);
    expect(await ponto.evaluate((e) => getComputedStyle(e).visibility)).toBe('hidden');

    expect(erros()).toEqual([]);
  });
});
