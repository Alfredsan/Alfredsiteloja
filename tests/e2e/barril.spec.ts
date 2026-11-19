/* P2d: Barril 3D da seção Bebidas.
   - Padrão do modo: Barril 3D no celular (Pixel 7, 412 px), Lista no desktop; título, subtítulo e aria-label do Barril.
   - Teclado e ARIA: setas e botões giram; só o cartão da frente fica fora do aria-hidden e nenhum item focável mora dentro
     de um cartão aria-hidden (o Tab nunca cai num cartão escondido).
   - Toque: o cartão da frente abre o modal; um cartão do lado vem para a frente; a roda horizontal gira e a vertical rola a página.
   - Movimento reduzido: o giro é por passos (sem mola); em movimento normal a mola leva ~1 s.
   - Pré-carga em duas etapas: 1ª só a frente e as vizinhas (a 2ª, no navegador ocioso, não roda no teste); sem
     requestIdleCallback (Safari) a 2ª etapa cai num setTimeout e as 12 fotos chegam.
   Rodar: npm run test:e2e -- barril */
import { test, expect, type Page } from '@playwright/test';
import { abrirSite } from './passos';

const SECAO = '#sec-bebidas';
const PALCO = `${SECAO} [aria-label="Girar bebidas: setas esquerda e direita"]`;
const CILINDRO = `${PALCO} .h-0.w-0`;
const FRENTE = `${SECAO} button[aria-live="polite"]`;
const DESKTOP = { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false } as const;
const modo = (page: Page, nome: string) => page.locator(`${SECAO} [aria-label="Modo de exibição"]`).getByRole('button', { name: nome, exact: true });
const itens = (celular: boolean) => `${SECAO} [aria-roledescription="${celular ? 'garrafa' : 'cartão'}"]`;

async function irAoBarril(page: Page, celular: boolean) {
  await abrirSite(page);
  await page.locator(SECAO).scrollIntoViewIfNeeded();
  if (!celular) await modo(page, 'Barril 3D').click();
  await expect(page.locator(itens(celular))).toHaveCount(12);
}
const contador = (page: Page) => page.locator(FRENTE).evaluate((b) => /(\d+) \/ 12/.exec(b.textContent || '')?.[1]);
const transformDoCilindro = (page: Page) => page.locator(CILINDRO).evaluate((e) => getComputedStyle(e).transform);

test('celular: abre no Barril 3D, com título, subtítulo, aria-label e 12 garrafas', async ({ page }) => {
  await irAoBarril(page, true);
  await expect(modo(page, 'Barril 3D')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(`${SECAO} [aria-label="Modo de exibição"] button`)).toHaveText(['Lista', 'Barril 3D', 'Ver todos']);
  await expect(page.locator(`${SECAO} [aria-roledescription="carrossel"]`)).toHaveAttribute('aria-label', 'Bebidas em galeria 3D');
  await expect(page.locator(`${SECAO} h2`)).toHaveText('Bebidas em 3D');
  await expect(page.locator(SECAO).getByText('Arraste para girar o barril e toque na bebida da frente para pedir.')).toBeVisible();
  expect(await contador(page)).toBe('1');
});

test('desktop: abre na Lista, o Barril 3D está a um clique e dá para voltar', async ({ browser }) => {
  const ctx = await browser.newContext({ ...DESKTOP, baseURL: 'http://localhost:3000' });
  const page = await ctx.newPage();
  await abrirSite(page);
  await page.locator(SECAO).scrollIntoViewIfNeeded();
  await expect(modo(page, 'Lista')).toHaveAttribute('aria-pressed', 'true');
  await modo(page, 'Barril 3D').click();
  await expect(page.locator(itens(false))).toHaveCount(12);
  await expect(page.locator(`${SECAO} h2`)).toHaveText('Bebidas em 3D');
  await modo(page, 'Lista').click();
  await expect(page.locator(`${SECAO} [data-faixa-bebidas]`)).toHaveCount(1);
  await expect(page.locator(`${SECAO} h2`)).toHaveText('Bebidas');
  await ctx.close();
});

test('teclado: setas giram, só a frente fica fora do aria-hidden e o Tab nunca cai num cartão escondido', async ({ page }) => {
  await irAoBarril(page, true);
  await page.locator(PALCO).focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => contador(page)).toBe('2');
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => contador(page)).toBe('1');
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => contador(page)).toBe('12');   // dá a volta pelo lado mais curto
  await expect(page.locator(`${itens(true)}:not([aria-hidden="true"])`)).toHaveCount(1);
  await expect(page.locator(`${itens(true)}[aria-hidden="true"]`)).toHaveCount(11);
  // nada focável dentro de um cartão escondido
  const focaveisEscondidos = await page.locator(`${itens(true)}[aria-hidden="true"]`).evaluateAll((els) => els
    .flatMap((el) => [...el.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"]), [contenteditable]')])
    .length);
  expect(focaveisEscondidos).toBe(0);
  // percorre o Tab a partir do palco: o foco nunca entra num aria-hidden
  await page.locator(PALCO).focus();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    const dentro = await page.evaluate(() => !!document.activeElement?.closest('[aria-hidden="true"]'));
    expect(dentro, `Tab ${i + 1} caiu dentro de um aria-hidden`).toBe(false);
  }
});

test('os botões "Bebida anterior" e "Próxima bebida" giram o barril', async ({ page }) => {
  await irAoBarril(page, true);
  await page.getByRole('button', { name: 'Próxima bebida' }).click();
  await expect.poll(() => contador(page)).toBe('2');
  await page.getByRole('button', { name: 'Bebida anterior' }).click();
  await page.getByRole('button', { name: 'Bebida anterior' }).click();
  await expect.poll(() => contador(page)).toBe('12');
});

test('o botão do nome abre o modal da bebida da frente', async ({ page }) => {
  await irAoBarril(page, true);
  await page.locator(FRENTE).click();
  await expect(page.getByRole('dialog')).toContainText('Coca-Cola 350 ml');
});

test.describe('desktop, com mouse', () => {
  test.use(DESKTOP);

  test('tocar no cartão do lado traz ele para a frente; tocar no da frente abre o modal', async ({ page }) => {
    await irAoBarril(page, false);
    const clicar = async (i: number) => {
      // procura, na altura do meio do cartão, um ponto onde ele mesmo (e não o vizinho, mais à frente) recebe o toque
      const alvo = page.locator(itens(false)).nth(i);
      const ponto = await alvo.evaluate((el) => {
        const r = el.getBoundingClientRect(), y = r.y + r.height / 2;
        for (let x = r.x + 4; x < r.x + r.width; x += 3) if (document.elementFromPoint(x, y)?.closest('[aria-roledescription="cartão"]') === el) return { x, y };
        return null;
      });
      expect(ponto, `não achei um ponto do cartão ${i} que receba o toque`).not.toBeNull();
      await page.mouse.click(ponto!.x, ponto!.y);
    };
    await clicar(1);
    await expect.poll(() => contador(page)).toBe('2');
    await expect.poll(() => page.locator(`${itens(false)}:not([aria-hidden="true"])`).count()).toBe(1);
    await page.waitForTimeout(1500);   // a mola assenta
    await clicar(1);
    await expect(page.getByRole('dialog')).toContainText('Coca-Cola 600 ml');
  });

  test('roda horizontal (trackpad ou Shift + roda) gira o barril; a vertical rola a página', async ({ page }) => {
    await irAoBarril(page, false);
    await page.locator(PALCO).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const c = (await page.locator(PALCO).boundingBox())!;
    await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
    const y0 = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y0 + 200);
    expect(await contador(page)).toBe('1');
    await page.locator(PALCO).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const c2 = (await page.locator(PALCO).boundingBox())!;
    await page.mouse.move(c2.x + c2.width / 2, c2.y + c2.height / 2);
    const y1 = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(-200, 0);   // deltaX negativo: gira para o outro lado até encaixar
    await expect.poll(() => contador(page), { timeout: 4000 }).not.toBe('1');
    expect(await page.evaluate(() => window.scrollY)).toBe(y1);
  });

  test('movimento normal: o giro tem mola (a rotação ainda não chegou logo depois da seta)', async ({ page }) => {
    await irAoBarril(page, false);
    await page.locator(PALCO).focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(60);
    const cedo = await transformDoCilindro(page);
    await page.waitForTimeout(2500);
    const final = await transformDoCilindro(page);
    expect(cedo).not.toBe(final);
  });

  test.describe('movimento reduzido', () => {
    test.use({ reducedMotion: 'reduce' });

    test('o giro é por passos: a rotação chega de uma vez, sem mola', async ({ page }) => {
      await irAoBarril(page, false);
      await page.locator(PALCO).focus();
      const antes = await transformDoCilindro(page);
      await page.keyboard.press('ArrowRight');
      await expect.poll(() => contador(page)).toBe('2');
      // O contador muda na hora (evento do valor), mas o `transform` só chega ao DOM no próximo quadro de animação. No Chromium
      // do CI, com vários workers e 3D por software, os quadros chegam a ~100 ms um do outro (medido: 5 em 120 leituras
      // imediatas pegaram o valor antigo; o valor novo chegou ~0,6 s depois). Por isso: espera o PRIMEIRO valor diferente de
      // "antes" (até 5 s), guarda-o, espera 1,5 s e exige que continue igual. Com mola, o primeiro valor seria intermediário
      // e o segundo seria outro; com giro por passos, os dois são iguais.
      let cedo = antes;
      await expect.poll(async () => (cedo = await transformDoCilindro(page)), { timeout: 5000, intervals: [20, 50, 100] }).not.toBe(antes);   // girou
      await page.waitForTimeout(1500);
      expect(await transformDoCilindro(page)).toBe(cedo);   // e já estava no lugar
    });
  });
});

test.describe('pré-carga em duas etapas', () => {
  const imagens = (page: Page) => page.locator(`${SECAO} img`).count();

  test('1ª etapa: só a frente e as 2 vizinhas de cada lado pedem foto; girar libera as próximas', async ({ page }) => {
    await page.addInitScript(() => { (window as unknown as { requestIdleCallback: () => number }).requestIdleCallback = () => 0; });   // a 2ª etapa nunca roda
    await irAoBarril(page, true);
    await expect.poll(() => imagens(page)).toBe(5);
    await page.getByRole('button', { name: 'Próxima bebida' }).click();
    await expect.poll(() => imagens(page)).toBe(6);
  });

  test('sem requestIdleCallback (Safari): a 2ª etapa cai num setTimeout e as 12 fotos chegam', async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(window, 'requestIdleCallback', { value: undefined, configurable: true }); });
    await irAoBarril(page, true);
    await expect.poll(() => imagens(page), { timeout: 5000 }).toBe(12);
  });

  test('com requestIdleCallback: a 2ª etapa roda e as 12 fotos chegam', async ({ page }) => {
    await irAoBarril(page, true);
    await expect.poll(() => imagens(page), { timeout: 5000 }).toBe(12);
  });
});
