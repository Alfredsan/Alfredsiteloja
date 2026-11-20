/* P1d: barra de progresso do topo (BarraProgresso da v5, porte).
   - Aparência: fio de 3 px, fixo, gradiente hot2 > accent > hot2 (tokens do tema), aria-hidden, pointer-events-none, camada entre o cabeçalho e a
     barra inferior; no topo da página a largura é 0.
   - Largura: ~0,5 na metade da rolagem e ~1 no fim; no fim a faixa não vaza do viewport nem cria rolagem horizontal.
   - Movimento normal: a mola assenta (o primeiro valor visto depois da rolagem ainda não é o final); reduzido: sem mola (o primeiro valor já é o final).
   - Sem aviso de hidratação.
   A leitura não usa tempos fixos: espera o PRIMEIRO valor novo depois da rolagem (o valor chega ao DOM no próximo quadro, e no CI os
   quadros são lentos), como o teste do Barril de bebidas (PR #33).
   Rodar: npm run test:e2e -- barra-progresso */
import { test, expect, type Page } from '@playwright/test';
import { abrirSite } from './passos';

const BARRA = 'div[aria-hidden="true"].fixed.inset-x-0.origin-left';
const escala = (page: Page) => page.locator(BARRA).evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a);
const rolarPara = (page: Page, fracao: number) =>
  page.evaluate((f) => window.scrollTo(0, Math.round(f * (document.documentElement.scrollHeight - innerHeight))), fracao);

/** Guarda erros de console e da página, para conferir que não houve aviso de hidratação. */
function vigiar(page: Page) {
  const problemas: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problemas.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => problemas.push(`pageerror: ${e.message}`));
  return () => problemas.filter((p) => /hydrat|did not match|server rendered/i.test(p) || p.startsWith('pageerror'));
}

/** Rola até a fração e devolve o primeiro valor diferente do de antes e o valor depois de assentar (1,5 s). */
async function primeiroEFinal(page: Page, fracao: number) {
  const antes = await escala(page);
  await rolarPara(page, fracao);
  let primeiro = antes;
  await expect.poll(async () => (primeiro = await escala(page)), { timeout: 5000, intervals: [20, 50, 100] }).not.toBe(antes);
  await page.waitForTimeout(1500);
  return { primeiro, final: await escala(page) };
}

test('aparência: fio de 3 px, fixo, gradiente do tema, sem interceptar toque, na camada certa e largura 0 no topo', async ({ page }) => {
  const erros = vigiar(page);
  await abrirSite(page);
  const barra = page.locator(BARRA);
  await expect(barra).toHaveCount(1);
  await expect(barra).toHaveAttribute('aria-hidden', 'true');
  const css = await barra.evaluate((e) => {
    const s = getComputedStyle(e);
    return { pos: s.position, h: s.height, z: s.zIndex, pe: s.pointerEvents, bg: s.backgroundImage, origem: s.transformOrigin, topo: s.top };
  });
  expect(css.pos).toBe('fixed');
  expect(css.h).toBe('3px');
  expect(css.z).toBe('35');                // acima do cabeçalho (z-30), abaixo da barra inferior (z-38), da gaveta e do modal (z-40/50)
  expect(css.pe).toBe('none');             // divergência aceita da v5 (P1d)
  expect(css.topo).toBe('0px');            // env(safe-area-inset-top) = 0 fora de aparelho com entalhe
  expect(css.origem.startsWith('0px')).toBe(true);   // cresce a partir da esquerda
  // gradiente da esquerda para a direita com 3 paradas (hot2, accent, hot2): a primeira e a última iguais
  const cores = css.bg.match(/rgb\([^)]*\)/g) ?? [];
  expect(css.bg).toContain('linear-gradient');
  expect(cores).toHaveLength(3);
  expect(cores[0]).toBe(cores[2]);
  expect(cores[1]).not.toBe(cores[0]);
  expect(await escala(page)).toBeLessThan(0.01);     // no topo da página a largura é 0
  expect(erros()).toEqual([]);
});

test('movimento normal: ~0,5 na metade e ~1 no fim; a mola ainda não chegou no primeiro valor visto', async ({ page }) => {
  await abrirSite(page);
  const meio = await primeiroEFinal(page, 0.5);
  expect(meio.final).toBeGreaterThan(0.49);
  expect(meio.final).toBeLessThan(0.51);
  expect(meio.primeiro).not.toBe(meio.final);          // com mola, o primeiro valor é intermediário
  const fim = await primeiroEFinal(page, 1);
  expect(fim.final).toBeGreaterThan(0.99);
  expect(fim.primeiro).not.toBe(fim.final);
});

test('no fim da página a faixa não vaza do viewport nem cria rolagem horizontal', async ({ page }) => {
  await abrirSite(page);
  await rolarPara(page, 1);
  await expect.poll(() => escala(page), { timeout: 5000 }).toBeGreaterThan(0.99);
  await page.waitForTimeout(500);
  const m = await page.locator(BARRA).evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { esq: r.left, dir: r.right, larguraTela: document.documentElement.clientWidth, rolagemX: document.documentElement.scrollWidth - document.documentElement.clientWidth, topo: r.top, base: r.bottom, alturaTela: innerHeight };
  });
  expect(m.esq).toBeGreaterThanOrEqual(-0.5);
  expect(m.dir).toBeLessThanOrEqual(m.larguraTela + 0.5);
  expect(m.rolagemX).toBeLessThanOrEqual(0);
  expect(m.topo).toBeGreaterThanOrEqual(0);
  expect(m.base).toBeLessThanOrEqual(m.alturaTela);
});

test.describe('movimento reduzido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('sem mola: o primeiro valor visto depois da rolagem já é o final (metade e fim)', async ({ page }) => {
    await abrirSite(page);
    const meio = await primeiroEFinal(page, 0.5);
    expect(meio.primeiro).toBe(meio.final);             // com mola, o primeiro valor seria intermediário e o segundo outro
    expect(meio.final).toBeGreaterThan(0.49);
    expect(meio.final).toBeLessThan(0.51);
    const fim = await primeiroEFinal(page, 1);
    expect(fim.primeiro).toBe(fim.final);
    expect(fim.final).toBeGreaterThan(0.99);
  });
});
