/* P2b: cartão novo (ItemCard), grade com caixa por categoria e trilho de categorias.
   - Sem aviso de hidratação no console, com e sem movimento reduzido (useCelular e FADE_CARD só mudam depois de montar).
   - Movimento reduzido: os cards aparecem no estado final (opacidade 1), no lugar, sem esperar a entrada animada.
   - O trilho rola só a barra: a página não sai do topo ao carregar.
   Rodar: npm run test:e2e -- cartao */
import { test, expect, type Page } from '@playwright/test';
import { abrirSite } from './passos';

/** Mensagens do console que indicam problema de hidratação do React. */
function vigiarHidratacao(page: Page): string[] {
  const achadas: string[] = [];
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type()) && /hydrat|did not match|server rendered/i.test(m.text())) achadas.push(m.text());
  });
  page.on('pageerror', (e) => { if (/hydrat/i.test(e.message)) achadas.push(e.message); });
  return achadas;
}

async function rolarAteOCardapio(page: Page) {
  await page.locator('#cardapio').scrollIntoViewIfNeeded();
  await page.locator('#sec-tradicionais').scrollIntoViewIfNeeded();
}

test.describe('movimento normal', () => {
  test('sem aviso de hidratação no console, e a página fica no topo ao carregar', async ({ page }) => {
    const avisos = vigiarHidratacao(page);
    await abrirSite(page);
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);   // o trilho não rola a página (regra do CLAUDE.md)
    expect(avisos).toEqual([]);
  });

  test('a grade usa o cartão novo e cada categoria fica numa caixa com o trilho de pílulas', async ({ page }) => {
    await abrirSite(page);
    await rolarAteOCardapio(page);
    await expect(page.locator('#cardapio .secao-cat').first()).toBeVisible();
    expect(await page.locator('#cardapio .secao-cat').count()).toBeGreaterThanOrEqual(5);
    await expect(page.locator('#sec-tradicionais button.card-produto').first()).toBeVisible();
    expect(await page.locator('[data-trilho-categorias] .pilula-cat').count()).toBeGreaterThanOrEqual(5);
    // a paleta da categoria entra pela classe cat-<id>
    await expect(page.locator('#sec-tradicionais button.cat-tradicionais').first()).toBeVisible();
  });

  test('clicar numa pílula rola a página até a seção e marca a pílula ativa', async ({ page }) => {
    await abrirSite(page);
    await rolarAteOCardapio(page);
    const pilula = page.locator('[data-trilho-categorias] [data-cat="especiais"]');
    await pilula.click();
    await expect(pilula).toHaveAttribute('aria-current', 'true');
    await expect.poll(() => page.locator('#sec-especiais').evaluate((e) => Math.round(e.getBoundingClientRect().top)), { timeout: 5000 })
      .toBeLessThan(220);
  });
});

test('movimento normal: os cards dos Destaques terminam no lugar e no tamanho certo (sem escala presa)', async ({ page }) => {
  await abrirSite(page);
  await page.locator('#destaques').scrollIntoViewIfNeeded();
  for (const c of await page.locator('#destaques button.group').all()) {
    await expect.poll(() => c.evaluate((e) => getComputedStyle(e).transform), { timeout: 4000 }).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
    await expect.poll(() => c.evaluate((e) => Number(getComputedStyle(e).opacity)), { timeout: 4000 }).toBe(1);
  }
});

test.describe('movimento reduzido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('sem aviso de hidratação e os cards aparecem no estado final', async ({ page }) => {
    const avisos = vigiarHidratacao(page);
    await abrirSite(page);
    await rolarAteOCardapio(page);
    await page.waitForTimeout(300);
    const cards = page.locator('#sec-tradicionais button.card-produto');
    expect(await cards.count()).toBeGreaterThan(0);
    const identidade = /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/;
    for (const c of (await cards.all()).slice(0, 6)) {
      await c.scrollIntoViewIfNeeded();   // o card só surge ao entrar na tela (whileInView); com movimento reduzido sobra só o fade
      await expect.poll(() => c.evaluate((e) => Number(getComputedStyle(e).opacity)), { timeout: 3000 }).toBe(1);
      await expect.poll(() => c.evaluate((e) => getComputedStyle(e).transform), { timeout: 3000 }).toMatch(identidade);
    }
    // o card grande dos Destaques também chega pronto
    const grande = page.locator('#destaques button.destaque-fundo');
    await grande.scrollIntoViewIfNeeded();
    // no celular a v5 usa um fade de opacidade (0,45 s); o movimento (y) é desligado pelo MotionConfig, a opacidade chega a 1
    await expect.poll(() => grande.evaluate((e) => Number(getComputedStyle(e).opacity)), { timeout: 3000 }).toBe(1);
    // sem escala presa: no celular o card mudava de variants depois de montar e ficava em 97% (visto nas capturas do verificar)
    for (const c of await page.locator('#destaques button.group').all()) {
      await expect.poll(() => c.evaluate((e) => getComputedStyle(e).transform), { timeout: 3000 }).toMatch(identidade);
    }
    expect(avisos).toEqual([]);
  });
});
