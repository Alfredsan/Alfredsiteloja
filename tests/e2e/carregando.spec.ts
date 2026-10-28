/* Tela "Acendendo o forno": ela precisa sair do DOM mesmo quando o transitionend não chega
   (transições desligadas, como faz o tools\sprint2_checkout.mjs). Sem isso ela ficava montada,
   com opacidade 0 e z-[60], por cima da gaveta.
   Rodar: npm run test:e2e -- carregando */
import { test, expect } from '@playwright/test';

const SEM_MOVIMENTO =
  'html{scroll-behavior:auto!important} *{transition:none!important;animation:none!important;caret-color:transparent!important}';

test('com as transições desligadas, a tela de carregamento sai do DOM pelo tempo de segurança', async ({ page }) => {
  await page.addInitScript((css) => {
    document.addEventListener('DOMContentLoaded', () => {
      const estilo = document.createElement('style');
      estilo.textContent = css;
      document.head.appendChild(estilo);
    });
  }, SEM_MOVIMENTO);
  await page.goto('/');
  // Saída no máximo aos 2,5 s + ~600 ms de segurança; folga para o dev server.
  await expect(page.locator('.carregando')).toHaveCount(0, { timeout: 6_000 });
});

test('com as transições ligadas, a tela de carregamento também sai do DOM', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.carregando')).toHaveCount(0, { timeout: 6_000 });
});
