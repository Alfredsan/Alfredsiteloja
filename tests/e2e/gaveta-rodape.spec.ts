/* Rodapé da gaveta do carrinho (P3b, T2): porte do rodapé da v5 (referencia.html:4222-4262).
   - A linha da entrega ("Entrega · a calcular", ou o bairro, ou "Retirada") só aparece a partir do passo Entrega (v5, 4243):
     no passo Itens ainda não há endereço.
   - O resumo "Total ▾" abre conforme a largura (v5, 3438): aberto a partir de 768 px, recolhido abaixo disso. É lido DEPOIS de montar,
     para o HTML do servidor bater com o primeiro render (sem erro de hidratação).
   Rodar: npm run test:e2e -- gaveta-rodape */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { abrirSite, abrirCard, montarNoModal } from './passos';

const gavetaDoPedido = (page: Page) => page.getByRole('complementary', { name: 'Seu pedido' });
const resumo = (gaveta: Locator) => gaveta.getByRole('button', { name: /^Total/ });

/* 3 latas de R$ 7,00 passam o mínimo de R$ 15,00 e liberam o botão "Continuar". */
async function abrirGavetaComItens(page: Page) {
  await abrirSite(page);
  for (let i = 0; i < 3; i++) {
    await abrirCard(page, 'bebidas', 'Coca-Cola 350 ml');
    await montarNoModal(page, []);
  }
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = gavetaDoPedido(page);
  await expect(gaveta.locator('header')).toBeVisible();
  return gaveta;
}

test.describe('desktop (resumo aberto)', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test('o resumo abre sozinho; no passo Itens não há linha de entrega, e no passo Entrega ela aparece como "a calcular"', async ({ page }) => {
    const gaveta = await abrirGavetaComItens(page);
    await expect(resumo(gaveta)).toHaveAttribute('aria-expanded', 'true');
    await expect(gaveta.getByText('Subtotal', { exact: true })).toBeVisible();
    await expect(gaveta.getByText('Taxa de serviço', { exact: true })).toBeVisible();
    await expect(gaveta.getByText('a calcular', { exact: true }), 'linha de entrega no passo Itens').toHaveCount(0);
    await expect(gaveta.locator('footer').getByText(/^Entrega/), 'rótulo da entrega no rodapé do passo Itens').toHaveCount(0);

    await gaveta.getByRole('button', { name: 'Continuar' }).click();
    await expect(gaveta.locator('footer').getByText(/^Entrega/)).toBeVisible();
    await expect(gaveta.getByText('a calcular', { exact: true })).toBeVisible();
  });

  test('voltar ao passo Itens tira a linha de entrega de novo', async ({ page }) => {
    const gaveta = await abrirGavetaComItens(page);
    await gaveta.getByRole('button', { name: 'Continuar' }).click();
    await expect(gaveta.locator('footer').getByText(/^Entrega/)).toBeVisible();
    await gaveta.getByRole('button', { name: /^1\. Itens/ }).click();
    await expect(gaveta.locator('footer').getByText(/^Entrega/)).toHaveCount(0);
  });
});

test.describe('celular (resumo recolhido)', () => {
  test.use({ viewport: { width: 412, height: 800 } });

  test('o resumo começa recolhido, abre com o toque e, no passo Itens, ainda não tem linha de entrega', async ({ page }) => {
    const gaveta = await abrirGavetaComItens(page);
    await expect(resumo(gaveta)).toHaveAttribute('aria-expanded', 'false');
    await expect(gaveta.getByText('Subtotal', { exact: true })).toHaveCount(0);
    await resumo(gaveta).click();
    await expect(resumo(gaveta)).toHaveAttribute('aria-expanded', 'true');
    await expect(gaveta.getByText('Subtotal', { exact: true })).toBeVisible();
    await expect(gaveta.locator('footer').getByText(/^Entrega/)).toHaveCount(0);
  });
});

test('sem erro de hidratação no console, com carrinho salvo, no celular e no desktop', async ({ browser }) => {
  for (const viewport of [{ width: 412, height: 800 }, { width: 1280, height: 800 }]) {
    const ctx = await browser.newContext({ viewport, locale: 'pt-BR' });
    const page = await ctx.newPage();
    const avisos: string[] = [];
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && /hydrat|did not match|mismatch/i.test(m.text())) avisos.push(m.text().slice(0, 200)); });
    page.on('pageerror', (e) => { if (/hydrat|did not match|mismatch/i.test(e.message)) avisos.push(e.message.slice(0, 200)); });
    await abrirGavetaComItens(page);
    await page.reload();
    await page.locator('.carregando').waitFor({ state: 'detached', timeout: 10_000 });
    await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
    await expect(gavetaDoPedido(page).locator('footer')).toBeVisible();
    expect(avisos, `avisos de hidratação em ${viewport.width} px`).toEqual([]);
    await ctx.close();
  }
});
