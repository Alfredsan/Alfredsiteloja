/* P1c: seção "A loja" (porte da v5 nova).
   - Estrutura: cartões de contato, horários, bairros e chamadas; WhatsApp em destaque; Instagram; rodapé "© 2026 …" (ano fixo da v5).
   - Links: tel:, https://wa.me/<número> e Instagram, os dois últimos em outra aba e com rel noopener.
   - Pílula de status: no HTML do servidor o cartão reserva a altura dela (sem texto); depois da hidratação a altura é a mesma e o CLS é ~0.
   - Movimento: normal tem o ponto animate-ping (loja aberta) e a seta desliza no hover; reduzido não desenha o ponto nem desliza a seta.
   Rodar: npm run test:e2e -- loja */
import { test, expect, type Page } from '@playwright/test';
import dados from '../../src/data/cardapio.json';
import { abrirSite } from './passos';

const LOJA = '#loja';
const DESKTOP = { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false } as const;
const SABADO_20H = new Date('2026-09-26T20:00:00-03:00');   // loja aberta (18:00–23:30)
const SABADO_15H = new Date('2026-09-26T15:00:00-03:00');   // fechada: "ABRE HOJE ÀS 18H"

async function abrirLoja(page: Page, hora: Date) {
  await page.clock.install({ time: hora });
  await abrirSite(page);
  await page.locator(LOJA).scrollIntoViewIfNeeded();
}

test('estrutura: quatro cartões, títulos, WhatsApp em destaque, Instagram e rodapé', async ({ page }) => {
  await abrirLoja(page, SABADO_15H);
  const loja = page.locator(LOJA);
  await expect(loja.getByText('A loja', { exact: true })).toBeVisible();
  await expect(loja.getByRole('heading', { name: dados.loja.nome })).toBeVisible();
  await expect(loja.getByText('ABRE HOJE ÀS 18H', { exact: false })).toBeVisible();
  await expect(loja.getByRole('heading', { name: 'Horários' })).toBeVisible();
  await expect(loja.getByRole('heading', { name: 'Bairros e taxas' })).toBeVisible();
  for (const rotulo of ['Endereço', 'Telefone e WhatsApp', 'Serviços']) await expect(loja.getByText(rotulo, { exact: true })).toBeVisible();
  await expect(loja.getByText('Sábado · hoje')).toBeVisible();
  // um chip por bairro ativo
  const ativos = (dados.bairros as { ativo?: boolean }[]).filter((b) => b.ativo !== false).length;
  // A interface pública acrescenta os bairros vizinhos atendidos por cada polo.
  await expect(loja.locator('ul ul > li')).toHaveCount(ativos + 36);
  await expect(loja.getByRole('link', { name: /Chamar no WhatsApp/ })).toBeVisible();
  await expect(loja.getByRole('link', { name: /Ver no Instagram/ })).toBeVisible();
  await expect(loja.getByText('© 2026 Pizzaria Chefe Paulista · Desenvolvido por Alfredo Mata dos Santos')).toBeVisible();
  // 7 ícones: pino, WhatsApp, sacola, relógio, moto, WhatsApp grande e Instagram
  await expect(loja.locator('svg')).toHaveCount(7);
});

test('links: telefone, WhatsApp (wa.me) e Instagram, em outra aba e com rel noopener', async ({ page }) => {
  await abrirLoja(page, SABADO_15H);
  const loja = page.locator(LOJA);
  const zap = String(dados.loja.whatsapp).replace(/\D/g, '');
  await expect(loja.getByRole('link', { name: dados.loja.telefone })).toHaveAttribute('href', `tel:+${zap}`);
  const wa = loja.getByRole('link', { name: /Chamar no WhatsApp/ });
  await expect(wa).toHaveAttribute('href', `https://wa.me/${zap}`);
  await expect(wa).toHaveAttribute('target', '_blank');
  await expect(wa).toHaveAttribute('rel', /noopener/);
  const ig = loja.getByRole('link', { name: /Ver no Instagram/ });
  await expect(ig).toHaveAttribute('href', dados.loja.instagram);
  await expect(ig).toHaveAttribute('target', '_blank');
  await expect(ig).toHaveAttribute('rel', /noopener/);
});

test('pílula de status: a altura é reservada no servidor e o CLS da seção é ~0', async ({ browser }) => {
  const altura = async (js: boolean) => {
    const ctx = await browser.newContext({ ...DESKTOP, javaScriptEnabled: js, baseURL: 'http://localhost:3000' });
    const page = await ctx.newPage();
    if (js) await page.clock.install({ time: SABADO_15H });
    await page.goto('/');
    if (js) await expect(page.locator(`${LOJA} p`, { hasText: 'ABRE HOJE' })).toBeVisible();
    else await expect(page.locator(`${LOJA} p[aria-hidden="true"]`)).toHaveCount(1);
    // O cartão de contato estica até a altura do vizinho (a linha da grade), então a altura dele não mostra nada. O que a pílula
    // reserva é o lugar da frase "Pedido mínimo…": a distância dela até o topo da seção.
    const h = await page.locator(`${LOJA} p`, { hasText: 'Pedido mínimo' }).evaluate((e) => e.getBoundingClientRect().top - document.querySelector('#loja')!.getBoundingClientRect().top);
    await ctx.close();
    return h;
  };
  const semJs = await altura(false);
  const comJs = await altura(true);
  console.log(`topo da frase do pedido mínimo na seção: servidor (sem pílula) ${semJs} px · navegador (com pílula) ${comJs} px`);
  expect(Math.abs(semJs - comJs)).toBeLessThanOrEqual(0.5);
});

test('deslocamento de layout (CLS) da seção A loja perto de zero', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: { valor: number; onde: string[] }[] };
    w.__cls = [];
    new PerformanceObserver((lista) => {
      for (const e of lista.getEntries() as unknown as { value: number; hadRecentInput: boolean; sources?: { node?: Node }[] }[]) {
        if (e.hadRecentInput) continue;
        const onde = (e.sources || []).map((s) => {
          const el = s.node instanceof Element ? s.node : s.node?.parentElement;
          return el?.closest('section')?.id || '?';
        });
        w.__cls.push({ valor: e.value, onde });
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await abrirLoja(page, SABADO_15H);
  await expect(page.locator(`${LOJA} p`, { hasText: 'ABRE HOJE' })).toBeVisible();
  await page.waitForTimeout(800);
  const entradas = await page.evaluate(() => (window as unknown as { __cls: { valor: number; onde: string[] }[] }).__cls);
  const daLoja = entradas.filter((e) => e.onde.includes('loja'));
  const cls = daLoja.reduce((a, e) => a + e.valor, 0);
  console.log(`CLS da seção A loja: ${cls.toFixed(4)} (${daLoja.length} deslocamentos; página inteira: ${entradas.reduce((a, e) => a + e.valor, 0).toFixed(4)})`);
  expect(cls).toBeLessThanOrEqual(0.005);
});

for (const reduzido of [false, true]) {
  test(`movimento ${reduzido ? 'reduzido: sem o ponto animate-ping e a seta fica parada no hover' : 'normal: o ponto da pílula "aberta" pulsa e a seta desliza no hover'}`, async ({ browser }) => {
    const ctx = await browser.newContext({ ...DESKTOP, reducedMotion: reduzido ? 'reduce' : 'no-preference', baseURL: 'http://localhost:3000' });
    const page = await ctx.newPage();
    await abrirLoja(page, SABADO_20H);
    const loja = page.locator(LOJA);
    await expect(loja.getByText('ABERTA', { exact: false }).first()).toBeVisible();
    await expect(loja.locator('.animate-ping')).toHaveCount(reduzido ? 0 : 1);
    const wa = loja.getByRole('link', { name: /Chamar no WhatsApp/ });
    await wa.hover();
    await page.waitForTimeout(600);   // transição de 300 ms
    const seta = wa.locator('span[aria-hidden="true"]');
    // deslocamento horizontal da seta no hover (group-hover:translate-x-1 = 4 px; com movimento reduzido, 0)
    const dx = await seta.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m41);
    if (reduzido) expect(dx).toBe(0);
    else expect(dx).toBeGreaterThan(0);
    await ctx.close();
  });
}
