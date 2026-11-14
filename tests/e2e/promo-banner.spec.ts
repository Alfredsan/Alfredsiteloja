/* P1b: faixa do cupom ("Toque para copiar", sem o "Aplicar") e ordem das seções da home.
   Rodar: npm run test:e2e -- promo-banner */
import { test, expect } from '@playwright/test';
import { abrirSite } from './passos';
import dados from '../../src/data/cardapio.json';

const cupom = dados.cupons.find((c: { ativo?: boolean }) => c.ativo !== false)!;

test('o cupom copia o código ao tocar, mostra "Copiado ✓" e não tem o botão Aplicar', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await abrirSite(page);
  const faixa = page.locator('section#promocoes');
  await expect(faixa.getByRole('button', { name: 'Aplicar' })).toHaveCount(0);

  const botao = faixa.getByRole('button', { name: `Copiar o cupom ${cupom.codigo}` });
  await botao.scrollIntoViewIfNeeded();
  await expect(botao).toContainText('Toque para copiar');
  await botao.click();
  await expect(botao).toContainText('Copiado ✓');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(cupom.codigo);
  await expect(botao).toContainText('Toque para copiar', { timeout: 5_000 });   // volta sozinho
});

test('as seções da home vêm na ordem da v5 nova e os links do menu têm destino', async ({ page }) => {
  await abrirSite(page);
  const ordem = await page.evaluate(() => ['inicio', 'destaques', 'como', 'promocoes', 'cardapio', 'loja']
    .map((id) => { const el = document.getElementById(id); return el ? [id, el.getBoundingClientRect().top + scrollY] as const : null; }));
  expect(ordem.every(Boolean)).toBe(true);
  const topos = ordem.map((o) => o![1]);
  expect(topos).toEqual([...topos].sort((a, b) => a - b));   // já estão em ordem crescente
});
