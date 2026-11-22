/* P2c e P2d: seção "Bebidas" (Lista, Barril 3D e "Ver todos"). Os testes do Barril (giro, teclado, ARIA, movimento
   reduzido, pré-carga) ficam em tests/e2e/barril.spec.ts.
   - HTML do servidor: a seção vem com o cabeçalho e o esqueleto, sem nenhum card nem foto de bebida (ADR-023).
   - Peso: nenhuma foto de bebida no carregamento; depois de rolar até a seção, no máximo 12 fotos e 0,6 MB.
   - Esqueleto: mesma altura da seção pronta (celular e desktop) e deslocamento de layout (CLS) perto de zero.
   - Roda do mouse: a vertical sobre a faixa rola a PÁGINA (a v5 prendia a roda na faixa); de lado, só com deltaX.
   - Um só item "Bebidas" no trilho; o padrão é o Barril 3D no celular e a Lista no desktop; troca de modo; card abre o modal.
   - Movimento reduzido: sem escala no hover e setas sem rolagem suave.
   Rodar: npm run test:e2e -- bebidas */
import { test, expect, type Page } from '@playwright/test';
import dados from '../../src/data/cardapio.json';
import { FOTOS } from '../../src/lib/fotos';
import { abrirSite } from './passos';

const CATEGORIAS_DE_BEBIDA = dados.menu.filter((c) => /refrigerante|bebida|suco/i.test(c.title));
const BEBIDAS = CATEGORIAS_DE_BEBIDA.flatMap((c) => c.products);
const FOTOS_DE_BEBIDA = BEBIDAS.map((p) => FOTOS[(p as { imageId: string }).imageId]);
const TETO_BYTES = 0.6 * 1024 * 1024;
const DESKTOP = { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false } as const;

const SECAO = '#sec-bebidas';
const FAIXA = `${SECAO} [data-faixa-bebidas]`;
/** Cartão do Barril (desktop), garrafa do Barril (celular) ou card da Lista e de "Ver todos": uma bebida na seção, em qualquer modo. */
const BEBIDA = '[aria-roledescription="cartão"], [aria-roledescription="garrafa"], button[data-faixa]';
const modo = (page: Page, nome: string) => page.locator(`${SECAO} [aria-label="Modo de exibição"]`).getByRole('button', { name: nome, exact: true });

test('os dados do teste: 12 bebidas, 12 fotos', () => {
  expect(BEBIDAS).toHaveLength(12);
  expect(FOTOS_DE_BEBIDA.filter(Boolean)).toHaveLength(12);
});

test('HTML do servidor: a seção vem com o esqueleto, sem card e sem foto de bebida', async ({ request }) => {
  const html = await (await request.get('/')).text();
  const ini = html.indexOf('id="sec-bebidas"');
  const fim = html.indexOf('id="sec-doces"');
  expect(ini).toBeGreaterThan(0);
  expect(fim).toBeGreaterThan(ini);
  const secao = html.slice(ini, fim);
  expect(secao).toContain('data-esqueleto-bebidas');
  expect(secao).toContain('Modo de exibição');
  expect(secao).not.toContain('<img');
  expect(secao).not.toContain('data-faixa=');
  expect(secao).not.toContain('<button type="button" data-faixa');
  for (const p of BEBIDAS) expect(secao, `o nome "${p.title}" não vem no HTML da seção`).not.toContain(p.title);
  // nenhuma tag de imagem de bebida em lugar nenhum do HTML (os dados do cardápio seguem no pacote da página, para o carrinho)
  for (const foto of FOTOS_DE_BEBIDA) expect(html).not.toMatch(new RegExp(`<img[^>]+${foto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  // as categorias antigas de bebida não existem mais como seção
  for (const c of CATEGORIAS_DE_BEBIDA) expect(html).not.toContain(`id="sec-${c.id}"`);
});

test('peso, no modo padrão do aparelho (Barril no celular): 0 fotos no carregamento; ao rolar, no máximo 12 fotos e 0,6 MB', async ({ page }) => {
  const baixadas = new Map<string, number>();
  page.on('response', async (r) => {
    const caminho = new URL(r.url()).pathname;
    if (!FOTOS_DE_BEBIDA.includes(caminho)) return;
    const corpo = await r.body().catch(() => Buffer.alloc(0));
    baixadas.set(caminho, (baixadas.get(caminho) ?? 0) + corpo.length);
  });
  await abrirSite(page);
  await page.waitForLoadState('networkidle');
  expect([...baixadas.keys()], 'fotos de bebida baixadas no carregamento').toEqual([]);

  await page.locator(SECAO).scrollIntoViewIfNeeded();
  await expect(page.locator(`${SECAO} [aria-roledescription="garrafa"]`)).toHaveCount(12);
  // a 2ª etapa da pré-carga (navegador ocioso) pede as demais
  await expect.poll(() => page.locator(`${SECAO} img`).evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth > 0)), { timeout: 15_000 }).toBe(true);
  await page.waitForLoadState('networkidle');
  const total = [...baixadas.values()].reduce((a, b) => a + b, 0);
  console.log(`fotos de bebida depois de rolar: ${baixadas.size} · ${total} bytes (${(total / 1024 / 1024).toFixed(2)} MB)`);
  expect(baixadas.size).toBeGreaterThan(0);
  expect(baixadas.size).toBeLessThanOrEqual(12);
  expect(total).toBeLessThanOrEqual(TETO_BYTES);
});

/* Percorre a faixa horizontal por passos de uma largura de tela, até o fim, e a cada passo espera as fotos que estão à
   vista. O `overflow-x: clip` do html/body (v5, linha 143) limita o pré-carregamento do `loading="lazy"` em faixas
   horizontais (igual à v5): as fotos fora da tela só são pedidas quando entram nela. Por isso um salto direto ao fim
   deixa as do meio sem carregar; o gesto real (arrastar, setas) passa por todas. Limites e prazo (15 s) não mudam. */
test('peso, na Lista: 0 fotos no carregamento; ao rolar a faixa, no máximo 12 fotos e 0,6 MB', async ({ page }, testInfo) => {
  const baixadas = new Map<string, number>();
  const comErro: { url: string; status?: number; falha?: string }[] = [];
  page.on('response', async (r) => {
    const caminho = new URL(r.url()).pathname;
    if (!FOTOS_DE_BEBIDA.includes(caminho)) return;
    if (r.status() >= 400) comErro.push({ url: caminho, status: r.status() });
    const corpo = await r.body().catch(() => Buffer.alloc(0));
    baixadas.set(caminho, (baixadas.get(caminho) ?? 0) + corpo.length);
  });
  page.on('requestfailed', (r) => {
    const caminho = new URL(r.url()).pathname;
    if (FOTOS_DE_BEBIDA.includes(caminho)) comErro.push({ url: caminho, falha: r.failure()?.errorText });
  });
  await abrirSite(page);
  await page.waitForLoadState('networkidle');
  expect([...baixadas.keys()], 'fotos de bebida baixadas no carregamento').toEqual([]);

  await page.locator(SECAO).scrollIntoViewIfNeeded();
  await modo(page, 'Lista').click();
  await expect(page.locator(`${SECAO} button[data-faixa]`)).toHaveCount(12);

  const faixa = page.locator(FAIXA);
  /* As imgs da seção que cruzam a área visível da faixa, com o estado de cada uma. */
  const imgsDaSecao = () => page.locator(`${SECAO} img`).evaluateAll((imgs, aVista) => {
    const f = document.querySelector('#sec-bebidas [data-faixa-bebidas]')!.getBoundingClientRect();
    return imgs.map((i) => {
      const el = i as HTMLImageElement; const b = el.getBoundingClientRect();
      return { src: el.getAttribute('src'), complete: el.complete, naturalWidth: el.naturalWidth, aVista: b.right > f.left && b.left < f.right };
    }).filter((i) => !aVista || i.aVista);
  }, true);
  const todasProntas = (l: { complete: boolean; naturalWidth: number }[]) => l.every((i) => i.complete && i.naturalWidth > 0);
  try {
    const { largura, maximo } = await faixa.evaluate((el) => ({ largura: el.clientWidth, maximo: el.scrollWidth - el.clientWidth }));
    expect(largura, 'a faixa tem largura').toBeGreaterThan(0);
    for (let x = 0; ; x = Math.min(x + largura, maximo)) {
      await faixa.evaluate((el, v) => { el.scrollLeft = v; }, x);
      await expect.poll(async () => todasProntas(await imgsDaSecao()), { timeout: 15_000, message: `fotos à vista com a faixa em ${x}px` }).toBe(true);
      if (x >= maximo) break;
    }
    // no fim do percurso, as 12 fotos já passaram pela tela
    await expect.poll(async () => (await page.locator(`${SECAO} img`).evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth > 0))), { timeout: 15_000 }).toBe(true);
  } catch (e) {
    const todas = await page.locator(`${SECAO} img`).evaluateAll((imgs) => imgs.map((i) => ({ src: (i as HTMLImageElement).getAttribute('src'), complete: (i as HTMLImageElement).complete, naturalWidth: (i as HTMLImageElement).naturalWidth })));
    await testInfo.attach('imgs-incompletas.json', { contentType: 'application/json', body: JSON.stringify({ incompletas: todas.filter((i) => !(i.complete && i.naturalWidth > 0)), requisicoesComErro: comErro }, null, 2) });
    throw e;
  }
  await page.waitForLoadState('networkidle');
  expect(comErro, 'requisições de foto com erro').toEqual([]);
  const total = [...baixadas.values()].reduce((a, b) => a + b, 0);
  console.log(`fotos de bebida (Lista) depois de rolar: ${baixadas.size} · ${total} bytes (${(total / 1024 / 1024).toFixed(2)} MB)`);
  expect(baixadas.size).toBeGreaterThan(0);
  expect(baixadas.size).toBeLessThanOrEqual(12);
  expect(total).toBeLessThanOrEqual(TETO_BYTES);
});

/* Altura do esqueleto (página sem JavaScript = o HTML do servidor) contra a da seção pronta, na mesma largura. */
test('peso, no Barril do desktop: 0 fotos no carregamento; ao abrir o Barril, no máximo 12 fotos e 0,6 MB', async ({ browser }) => {
  const ctx = await browser.newContext({ ...DESKTOP, baseURL: 'http://localhost:3000' });
  const page = await ctx.newPage();
  const baixadas = new Map<string, number>();
  page.on('response', async (r) => {
    const caminho = new URL(r.url()).pathname;
    if (!FOTOS_DE_BEBIDA.includes(caminho)) return;
    const corpo = await r.body().catch(() => Buffer.alloc(0));
    baixadas.set(caminho, (baixadas.get(caminho) ?? 0) + corpo.length);
  });
  await abrirSite(page);
  await page.waitForLoadState('networkidle');
  expect([...baixadas.keys()], 'fotos de bebida baixadas no carregamento').toEqual([]);

  await page.locator(SECAO).scrollIntoViewIfNeeded();
  await modo(page, 'Barril 3D').click();
  await expect(page.locator(`${SECAO} [aria-roledescription="cartão"]`)).toHaveCount(12);
  await expect.poll(() => page.locator(`${SECAO} img`).evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth > 0)), { timeout: 15_000 }).toBe(true);
  await page.waitForLoadState('networkidle');
  const total = [...baixadas.values()].reduce((a, b) => a + b, 0);
  console.log(`fotos de bebida (Barril, desktop) depois de abrir: ${baixadas.size} · ${total} bytes (${(total / 1024 / 1024).toFixed(2)} MB)`);
  expect(baixadas.size).toBeGreaterThan(0);
  expect(baixadas.size).toBeLessThanOrEqual(12);
  expect(total).toBeLessThanOrEqual(TETO_BYTES);
  await ctx.close();
});

for (const [nome, largura, altura] of [['celular', 412, 915], ['desktop', 1280, 800]] as const) {
  test(`esqueleto com a mesma altura da seção pronta (${nome}, ${largura} px)`, async ({ browser }) => {
    const medir = async (comJs: boolean) => {
      const ctx = await browser.newContext({ viewport: { width: largura, height: altura }, javaScriptEnabled: comJs, baseURL: 'http://localhost:3000' });
      const page = await ctx.newPage();
      await page.goto('/');
      if (comJs) {
        await page.locator(SECAO).scrollIntoViewIfNeeded();   // o Barril (celular) só nasce perto da tela
        await expect(page.locator(`${SECAO} :is(${BEBIDA})`)).toHaveCount(12);
      } else await expect(page.locator(`${SECAO} [data-esqueleto-bebidas], ${SECAO} [data-esqueleto-barril]`)).toHaveCount(2);   // os dois; o CSS (md:) mostra um
      const h = await page.locator(SECAO).evaluate((e) => e.getBoundingClientRect().height);
      const cards = await page.locator(`${SECAO} :is(${BEBIDA})`).count();
      await ctx.close();
      return { h, cards };
    };
    const esqueleto = await medir(false);
    const pronta = await medir(true);
    console.log(`altura da seção Bebidas (${nome}): esqueleto ${esqueleto.h} px · pronta ${pronta.h} px`);
    expect(esqueleto.cards).toBe(0);
    expect(esqueleto.h).toBeGreaterThan(300);
    expect(Math.abs(esqueleto.h - pronta.h)).toBeLessThanOrEqual(0.5);
  });
}

test('deslocamento de layout (CLS) perto de zero quando a seção monta', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: { valor: number; onde: string[] }[] };
    w.__cls = [];
    new PerformanceObserver((lista) => {
      for (const e of lista.getEntries() as unknown as { value: number; hadRecentInput: boolean; sources?: { node?: Node }[] }[]) {
        if (e.hadRecentInput) continue;
        const onde = (e.sources || []).map((s) => {
          const el = s.node instanceof Element ? s.node : s.node?.parentElement;
          return el?.closest('[id^="sec-"]')?.id || el?.closest('section')?.id || '?';
        });
        w.__cls.push({ valor: e.value, onde });
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await abrirSite(page);
  await page.locator(SECAO).scrollIntoViewIfNeeded();
  await expect(page.locator(`${SECAO} :is(${BEBIDA})`)).toHaveCount(12);
  await page.locator('#sec-adicionais').scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const entradas = await page.evaluate(() => (window as unknown as { __cls: { valor: number; onde: string[] }[] }).__cls);
  const daSecao = entradas.filter((e) => e.onde.some((o) => ['sec-bebidas', 'sec-doces', 'sec-adicionais'].includes(o)));
  const cls = daSecao.reduce((a, e) => a + e.valor, 0);
  console.log(`CLS das seções a partir de Bebidas: ${cls.toFixed(4)} (${daSecao.length} deslocamentos; página inteira: ${entradas.reduce((a, e) => a + e.valor, 0).toFixed(4)})`);
  expect(cls).toBeLessThanOrEqual(0.005);
});

test('trilho com UMA pílula "Bebidas"; trocar de modo; o card abre o modal', async ({ page }) => {
  await abrirSite(page);
  const trilho = page.locator('[data-trilho-categorias]');
  await expect(trilho.locator('[data-cat="bebidas"]')).toHaveCount(1);
  await expect(trilho.getByText(/refrigerante/i)).toHaveCount(0);

  await page.locator(SECAO).scrollIntoViewIfNeeded();
  await expect(modo(page, 'Barril 3D')).toHaveAttribute('aria-pressed', 'true');   // padrão no celular: Barril 3D (P2d)
  await expect(page.locator(`${SECAO} [aria-label="Modo de exibição"] button`)).toHaveText(['Lista', 'Barril 3D', 'Ver todos']);
  await modo(page, 'Lista').click();
  await expect(page.locator(FAIXA).locator('button[data-faixa]')).toHaveCount(12);
  // do menor para o maior volume, como na v5
  expect(await page.locator(`${SECAO} button[data-faixa]`).evaluateAll((bs) => bs.map((b) => (b as HTMLElement).dataset.faixa)))
    .toEqual(['pequena', 'pequena', 'pequena', 'media', 'media', 'media', 'media', 'grande', 'grande', 'grande', 'grande', 'max']);

  await modo(page, 'Ver todos').click();
  await expect(page.locator(FAIXA)).toHaveCount(0);
  await expect(page.locator(`${SECAO} button[data-faixa]`)).toHaveCount(12);
  await expect(page.locator(SECAO).getByText('Todas as bebidas de uma vez.')).toBeVisible();
  await expect(page.locator(SECAO).getByText('Maior tamanho')).toHaveCount(1);

  await modo(page, 'Lista').click();
  await expect(page.locator(FAIXA)).toHaveCount(1);
  await page.locator(`${SECAO} button[data-faixa]`, { hasText: 'Coca-Cola 350 ml' }).click();
  await expect(page.getByRole('dialog')).toContainText('Coca-Cola 350 ml');
});

test.describe('desktop, com mouse', () => {
  test.use(DESKTOP);

  test('roda vertical sobre a faixa rola a página; a faixa só anda de lado com deltaX', async ({ page }) => {
    await abrirSite(page);
    const faixa = page.locator(FAIXA);
    await faixa.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const caixa = (await faixa.boundingBox())!;
    await page.mouse.move(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
    const antes = { y: await page.evaluate(() => window.scrollY), x: await faixa.evaluate((el) => el.scrollLeft) };
    expect(await faixa.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);   // a faixa TEM para onde ir de lado

    await page.mouse.wheel(0, 300);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(antes.y + 200);
    expect(await faixa.evaluate((el) => el.scrollLeft)).toBe(antes.x);

    // de volta sobre a faixa: gesto horizontal (trackpad, ou Shift + roda) anda a faixa e deixa a página parada
    await faixa.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const c2 = (await faixa.boundingBox())!;
    await page.mouse.move(c2.x + c2.width / 2, c2.y + c2.height / 2);
    const y2 = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(300, 0);
    await expect.poll(() => faixa.evaluate((el) => el.scrollLeft)).toBeGreaterThan(antes.x + 200);
    expect(await page.evaluate(() => window.scrollY)).toBe(y2);
  });

  test('movimento normal: o card cresce no hover e a seta rola suave', async ({ page }) => {
    await abrirSite(page);
    await page.locator(SECAO).scrollIntoViewIfNeeded();
    const card = page.locator(`${SECAO} button[data-faixa]`).first();
    await card.hover();
    await expect.poll(() => card.evaluate((e) => getComputedStyle(e).transform), { timeout: 3000 }).toBe('matrix(1.05, 0, 0, 1.05, 0, 0)');
    // rolagem suave: logo depois do clique a faixa ainda não chegou
    const logoDepois = await page.locator(SECAO).evaluate((s) => {
      (s.querySelector('[aria-label="Rolar para a direita"]') as HTMLButtonElement).click();
      return (s.querySelector('[data-faixa-bebidas]') as HTMLElement).scrollLeft;
    });
    expect(logoDepois).toBeLessThan(360);
    await expect.poll(() => page.locator(FAIXA).evaluate((el) => el.scrollLeft), { timeout: 4000 }).toBe(360);
  });

  test.describe('movimento reduzido', () => {
    test.use({ reducedMotion: 'reduce' });

    test('sem escala no hover (card, foto e "+") e a seta rola sem suavizar', async ({ page }) => {
      await abrirSite(page);
      await page.locator(SECAO).scrollIntoViewIfNeeded();
      const card = page.locator(`${SECAO} button[data-faixa]`).first();
      await card.hover();
      await page.waitForTimeout(400);
      const identidade = /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/;
      expect(await card.evaluate((e) => getComputedStyle(e).transform)).toMatch(identidade);
      expect(await card.evaluate((e) => getComputedStyle(e.querySelector('img')!.parentElement!).transform)).toMatch(identidade);
      expect(await card.evaluate((e) => getComputedStyle(e.querySelector(':scope > div:last-child > span:last-child')!).transform)).toMatch(identidade);
      // o anel do hover continua
      expect(await card.evaluate((e) => getComputedStyle(e, '::after').boxShadow)).toMatch(/inset/);

      const logoDepois = await page.locator(SECAO).evaluate((s) => {
        (s.querySelector('[aria-label="Rolar para a direita"]') as HTMLButtonElement).click();
        return (s.querySelector('[data-faixa-bebidas]') as HTMLElement).scrollLeft;
      });
      expect(logoDepois).toBe(360);
    });
  });
});
