/* DES-41a: ao fechar a gaveta "Seu pedido", o foco volta ao gatilho que a abriu (botão do cabeçalho ou barra flutuante do celular).
   - Cobre o ✕, o fundo, "Ver o cardápio" (carrinho vazio) e o passo final.
   - Não rouba o foco se ele já foi para outro lugar fora da gaveta.
   - Mouse e toque não mostram anel de foco (:focus-visible só com teclado).
   - DES-41b: aberta pelo teclado (Enter ou Espaço no gatilho), o foco entra na gaveta; pelo mouse ou toque, não.
   Rodar: npm run test:e2e -- gaveta-foco */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { abrirSite, abrirCard, montarNoModal, fecharPedido } from './passos';

const gavetaDe = (page: Page) => page.getByRole('complementary', { name: 'Seu pedido' });
const cabecalho = (page: Page) => page.locator('[data-gatilho-carrinho="cabecalho"]');
const flutuante = (page: Page) => page.locator('[data-gatilho-carrinho="flutuante"]');
const fechar = (page: Page) => gavetaDe(page).getByRole('button', { name: 'Fechar carrinho' });
const anelVisivel = (l: Locator) => l.evaluate((e) => e.matches(':focus-visible'));

async function esperarFechada(page: Page) {
  await expect.poll(() => page.locator('aside[aria-label="Seu pedido"]').evaluate((e) => (e as HTMLElement).inert)).toBe(true);
}

async function comLata(page: Page, qtd = 1) {
  await abrirSite(page);
  await abrirCard(page, 'bebidas', 'Coca-Cola 350 ml');
  await montarNoModal(page, [], qtd);
}

function coletarAvisos(page: Page) {
  const avisos: string[] = [];
  page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') avisos.push(m.text()); });
  page.on('pageerror', (e) => avisos.push(String(e)));
  return avisos;
}

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  /* DES-41b: aberta pelo teclado, o foco entra na gaveta (no painel "Seu pedido", que não vira parada do Tab). */
  for (const tecla of ['Enter', 'Space']) {
    test(`DES-41b: aberta pelo teclado (${tecla}), o foco vai para a gaveta e o Tab seguinte cai no ✕; 0 avisos`, async ({ page }) => {
      await comLata(page);
      const avisos = coletarAvisos(page);
      await cabecalho(page).focus();
      await page.keyboard.press(tecla);
      await expect(fechar(page)).toBeVisible();
      await expect(gavetaDe(page)).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(fechar(page)).toBeFocused();
      expect(avisos).toEqual([]);
    });
  }

  test('DES-41b: aberta pelo mouse, o foco não entra na gaveta', async ({ page }) => {
    await comLata(page);
    await cabecalho(page).click();
    await expect(fechar(page)).toBeVisible();
    await expect(cabecalho(page)).toBeFocused();
    expect(await gavetaDe(page).evaluate((a) => a.contains(document.activeElement))).toBe(false);
  });

  test('DES-41b: o painel só recebe foco por código (tabindex -1), e a gaveta fechada segue sem foco', async ({ page }) => {
    await comLata(page);
    expect(await page.locator('aside[aria-label="Seu pedido"]').getAttribute('tabindex')).toBe('-1');
    await cabecalho(page).focus();
    await page.keyboard.press('Enter');
    await expect(gavetaDe(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await esperarFechada(page);
    await expect(cabecalho(page)).toBeFocused();
  });

  test('teclado: abre pelo cabeçalho, fecha no ✕ com Enter e o foco volta com anel; nada focável na gaveta fechada; 0 avisos', async ({ page }) => {
    await comLata(page);
    const avisos = coletarAvisos(page);   // do abrir ao fechar: o aviso do useScroll na carga da página é anterior e não vem da gaveta
    await cabecalho(page).focus();
    await page.keyboard.press('Enter');
    await expect(fechar(page)).toBeVisible();
    await fechar(page).focus();
    await page.keyboard.press('Enter');
    await esperarFechada(page);
    await expect(cabecalho(page)).toBeFocused();
    expect(await anelVisivel(cabecalho(page)), 'com teclado o anel aparece').toBe(true);
    const fora = await page.locator('aside[aria-label="Seu pedido"]').evaluate((a) => {
      const focaveis = a.querySelectorAll('a[href], button, input, select, textarea, [tabindex]');
      return { total: focaveis.length, foraDoInert: [...focaveis].filter((e) => !e.closest('[inert]')).length, focoDentro: a.contains(document.activeElement) };
    });
    expect(fora.total).toBeGreaterThan(0);
    expect(fora.foraDoInert).toBe(0);
    expect(fora.focoDentro).toBe(false);
    expect(avisos).toEqual([]);
  });

  test('mouse no fundo: o foco volta ao cabeçalho, sem anel', async ({ page }) => {
    await comLata(page);
    await cabecalho(page).click();
    await expect(fechar(page)).toBeVisible();
    await page.mouse.click(100, 400);
    await esperarFechada(page);
    await expect(cabecalho(page)).toBeFocused();
    expect(await anelVisivel(cabecalho(page))).toBe(false);
  });

  test('carrinho vazio: "Ver o cardápio" devolve o foco ao cabeçalho', async ({ page }) => {
    await abrirSite(page);
    await cabecalho(page).click();
    await gavetaDe(page).getByRole('button', { name: 'Ver o cardápio' }).click();
    await esperarFechada(page);
    await expect(cabecalho(page)).toBeFocused();
    expect(await anelVisivel(cabecalho(page))).toBe(false);
  });

  test('passo final (Pedido pronto): o ✕ devolve o foco ao cabeçalho, sem anel', async ({ page }) => {
    await comLata(page, 3);
    await fecharPedido(page, { modo: 'retirada', nome: 'Teste', pagamento: 'pix' });
    await fechar(page).click();
    await esperarFechada(page);
    await expect(cabecalho(page)).toBeFocused();
    expect(await anelVisivel(cabecalho(page))).toBe(false);
  });

  test('não rouba: se o foco já foi para outro lugar fora da gaveta, ele fica lá', async ({ page }) => {
    await comLata(page);
    await cabecalho(page).click();
    await expect(fechar(page)).toBeVisible();
    const outro = page.getByRole('button', { name: 'Abrir meu perfil' });
    await outro.focus();
    await fechar(page).evaluate((b) => (b as HTMLElement).click());   // fecha sem mover o foco
    await esperarFechada(page);
    await expect(outro).toBeFocused();
  });
});

test.describe('celular', () => {
  test('toque na barra flutuante: ao fechar, o foco volta a ela, sem anel e sem rolar a página', async ({ page }) => {
    await comLata(page);
    await expect(flutuante(page)).toBeVisible();
    const antes = await page.evaluate(() => Math.round(scrollY));
    await flutuante(page).tap();
    await expect(fechar(page)).toBeVisible();
    await fechar(page).tap();
    await esperarFechada(page);
    await expect(flutuante(page)).toBeFocused();
    expect(await anelVisivel(flutuante(page))).toBe(false);
    expect(await page.evaluate(() => Math.round(scrollY))).toBe(antes);
  });
});

test.describe('movimento reduzido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('DES-41b: celular, aberta pela barra flutuante com o teclado, o foco vai para a gaveta', async ({ page }) => {
    await comLata(page);
    await flutuante(page).focus();
    await page.keyboard.press('Enter');
    await expect(fechar(page)).toBeVisible();
    await expect(gavetaDe(page)).toBeFocused();
  });

  test('a barra flutuante sai da tela ao abrir e, ao fechar, o foco vai para a nova barra', async ({ page }) => {
    await comLata(page);
    await flutuante(page).focus();
    await page.keyboard.press('Enter');
    await expect(fechar(page)).toBeVisible();
    await expect(flutuante(page)).toHaveCount(0);
    await fechar(page).focus();
    await page.keyboard.press('Enter');
    await esperarFechada(page);
    await expect(flutuante(page)).toBeFocused();
  });
});
