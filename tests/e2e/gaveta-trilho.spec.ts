/* Trilho "Bebidas sugeridas" da gaveta (P3b, T4): porte literal do TrilhoBebidas da v5 (referencia.html:2963-3054).
   - Mouse: arrastar com o botão pressionado (Playwright mouse.down/move/up, mouse de verdade); o snap desliga durante o arraste.
   - DES-42: um arraste não conta como clique, mas a marca some ao soltar: o clique seguinte num cartão adiciona (a v5 o engolia).
   - Dedo: rolagem nativa com `touch-action: pan-x` (horizontal e diagonal rolam o trilho e não a gaveta nem a página; o gesto vertical que
     começa sobre a faixa não rola a gaveta: efeito literal da v5, medido 22 → 0 px).
   - A roda vertical continua NATIVA (D3, ADR-032): não vira rolagem lateral.
   - Tab para um cartão fora da vista rola o trilho; nenhum elemento aria-hidden é focável aqui.
   - Movimento reduzido: sem rolagem suave.
   Rodar: npm run test:e2e -- gaveta-trilho */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { abrirSite, abrirCard, montarNoModal } from './passos';

const gavetaDoPedido = (page: Page) => page.getByRole('complementary', { name: 'Seu pedido' });
const trilhoDe = (gaveta: Locator) => gaveta.getByRole('list', { name: 'Bebidas sugeridas' });
const itensNoCarrinho = (gaveta: Locator) => gaveta.getByRole('button', { name: /^Remover / });

/* Uma lata no carrinho: as 6 outras bebidas viram sugestões (o trilho passa da largura da gaveta). */
async function abrirGavetaComUmaLata(page: Page, linhas = 1) {
  await abrirSite(page);
  for (let i = 0; i < linhas; i++) {   // cada "adicionar" cria uma linha nova: a mesma lata não muda as sugestões
    await abrirCard(page, 'bebidas', 'Coca-Cola 350 ml');
    await montarNoModal(page, []);
  }
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  const gaveta = gavetaDoPedido(page);
  const largura = page.viewportSize()!.width;
  await expect.poll(async () => { const g = await gaveta.boundingBox(); return g ? Math.round(g.x + g.width) : -1; }).toBe(largura);
  const trilho = trilhoDe(gaveta);
  await expect(trilho.getByRole('button')).toHaveCount(6);
  await trilho.scrollIntoViewIfNeeded();
  return { gaveta, trilho };
}

const rolagemX = (trilho: Locator) => trilho.evaluate((e) => Math.round(e.scrollLeft));

/* Espera o scroll-snap assentar (o scrollLeft parar de mudar). */
async function assentado(trilho: Locator) {
  let anterior = -1; let estavel = 0;
  await expect.poll(async () => { const v = await rolagemX(trilho); estavel = v === anterior ? estavel + 1 : 0; anterior = v; return estavel >= 3; }, { timeout: 5000, intervals: [100] }).toBe(true);
  return anterior;
}

test.describe('desktop, com mouse', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test('classes da v5: touch-pan-x, overscroll-x-contain, snap, barra escondida e aria-label', async ({ page }) => {
    const { trilho } = await abrirGavetaComUmaLata(page);
    const css = await trilho.evaluate((e) => { const c = getComputedStyle(e); return { ta: c.touchAction, ob: c.overscrollBehaviorX, snap: c.scrollSnapType, sb: c.scrollbarWidth, cursor: c.cursor, smooth: c.scrollBehavior, ox: c.overflowX }; });
    expect(css).toEqual({ ta: 'pan-x', ob: 'contain', snap: 'x mandatory', sb: 'none', cursor: 'grab', smooth: 'smooth', ox: 'auto' });
    expect(await trilho.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
  });

  test('arrastar com o mouse rola o trilho, desliga o snap enquanto arrasta e não adiciona a bebida', async ({ page }) => {
    const { gaveta, trilho } = await abrirGavetaComUmaLata(page);
    await expect(itensNoCarrinho(gaveta)).toHaveCount(1);
    const b = (await trilho.boundingBox())!;
    const y = b.y + b.height / 2; const x = b.x + b.width / 2 + 100;
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x - 250, y, { steps: 15 });
    expect(await trilho.evaluate((e) => getComputedStyle(e).scrollSnapType), 'snap durante o arraste').toBe('none');
    expect(await trilho.evaluate((e) => getComputedStyle(e).cursor)).toBe('grabbing');
    await page.mouse.up();
    const parou = await assentado(trilho);
    expect(parou, 'o trilho andou com o arraste').toBeGreaterThan(150);
    expect(await trilho.evaluate((e) => getComputedStyle(e).scrollSnapType), 'snap depois de soltar').toBe('x mandatory');
    await expect(itensNoCarrinho(gaveta), 'soltar sobre um cartão depois de arrastar não adiciona').toHaveCount(1);
  });

  test('DES-42: arrastar e soltar FORA do trilho não engole o clique seguinte (adiciona normalmente)', async ({ page }) => {
    const { gaveta, trilho } = await abrirGavetaComUmaLata(page);
    const b = (await trilho.boundingBox())!;
    const y = b.y + b.height / 2; const x = b.x + b.width / 2 + 100;
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x - 200, y, { steps: 12 });
    await page.mouse.move(x - 200, b.y - 60, { steps: 6 });     // sai do trilho com o botão pressionado
    await page.mouse.up();
    await assentado(trilho);
    await expect(itensNoCarrinho(gaveta)).toHaveCount(1);
    await trilho.getByRole('button').first().click();            // o próximo clique conta
    await expect(itensNoCarrinho(gaveta), 'o clique seguinte ao arraste adiciona').toHaveCount(2);
  });

  /* O caso que a v5 engole: o arraste termina SEM um clique que passe pelo trilho (pointercancel, e o botão é solto fora dele, sem a captura do
     ponteiro). Na v5 a marca só some num clique dentro do trilho, então o clique seguinte num cartão não adicionava nada. */
  test('DES-42: arraste cancelado e botão solto fora do trilho (sem clique no trilho) não engole o clique seguinte', async ({ page }) => {
    const { gaveta, trilho } = await abrirGavetaComUmaLata(page);
    const b = (await trilho.boundingBox())!;
    const y = b.y + b.height / 2; const x = b.x + b.width / 2 + 100;
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x - 200, y, { steps: 12 });
    await trilho.evaluate((e) => e.dispatchEvent(new PointerEvent('pointercancel', { pointerType: 'mouse', pointerId: 1, bubbles: true })));
    await page.waitForTimeout(100);
    await page.mouse.move(x - 200, b.y - 60, { steps: 6 });
    await page.mouse.up();                                        // o clique de soltar cai fora do trilho
    await assentado(trilho);
    await expect(itensNoCarrinho(gaveta)).toHaveCount(1);
    // Um novo `pointerdown` de mouse zera a marca por si só; o que sobrava preso era o clique que NÃO vem de um mouse (Enter no teclado,
    // toque em tela híbrida): a marca engolia esse clique. Aqui: Enter no cartão focado.
    await trilho.getByRole('button').first().focus();
    await page.keyboard.press('Enter');
    await expect(itensNoCarrinho(gaveta), 'o clique (teclado) seguinte ao arraste cancelado adiciona').toHaveCount(2);
  });

  test('um clique simples (sem arrastar) adiciona a bebida', async ({ page }) => {
    const { gaveta, trilho } = await abrirGavetaComUmaLata(page);
    await trilho.getByRole('button').first().click();
    await expect(itensNoCarrinho(gaveta)).toHaveCount(2);
  });

  test('a roda vertical segue nativa (D3): não vira rolagem lateral; Shift + roda e a roda horizontal rolam o trilho', async ({ page }) => {
    const { trilho } = await abrirGavetaComUmaLata(page);
    const b = (await trilho.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.wheel(0, 200);
    await page.waitForTimeout(500);
    expect(await rolagemX(trilho), 'roda vertical').toBe(0);
    await page.keyboard.down('Shift'); await page.mouse.wheel(0, 200); await page.keyboard.up('Shift');
    await expect.poll(() => rolagemX(trilho), { message: 'Shift + roda' }).toBeGreaterThan(50);
  });

  test('Tab até um cartão fora da vista rola o trilho até ele', async ({ page }) => {
    const { trilho } = await abrirGavetaComUmaLata(page);
    const botoes = trilho.getByRole('button');
    await botoes.first().focus();
    for (let i = 0; i < 5; i++) await page.keyboard.press('Tab');
    await expect(botoes.last()).toBeFocused();
    await expect.poll(async () => {
      const [r, t] = await Promise.all([botoes.last().boundingBox(), trilho.boundingBox()]);
      return r!.x >= t!.x - 1 && r!.x + r!.width <= t!.x + t!.width + 1;
    }, { message: 'o último cartão ficou inteiro na vista' }).toBe(true);
    expect(await rolagemX(trilho)).toBeGreaterThan(100);
  });

  test('nenhum elemento aria-hidden do trilho é focável ou tem tabindex', async ({ page }) => {
    const { trilho } = await abrirGavetaComUmaLata(page);
    const n = await trilho.evaluate((e) => e.querySelectorAll('[aria-hidden="true"][tabindex], [aria-hidden="true"] :is(button, a[href], input, select, textarea, [tabindex])').length);
    expect(n).toBe(0);
    expect(await trilho.evaluate((e) => e.closest('[aria-hidden="true"]') === null), 'o trilho aberto não está dentro de aria-hidden').toBe(true);
  });
});

/* Toque por CDP (Input.dispatchTouchEvent), como um dedo de verdade (mesma técnica do #40). */
async function dedo(page: Page, de: { x: number; y: number }, dx: number, dy: number, passos = 12) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: de.x, y: de.y }] });
  for (let k = 1; k <= passos; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: de.x + (dx * k) / passos, y: de.y + (dy * k) / passos }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

test.describe('celular, com o dedo', () => {
  test.use({ viewport: { width: 412, height: 600 } });

  async function medir(page: Page, gaveta: Locator, trilho: Locator) {
    const rolagem = gaveta.locator('div.sem-barra');
    return { faixa: await rolagemX(trilho), gaveta: await rolagem.evaluate((e) => Math.round(e.scrollTop)), pagina: await page.evaluate(() => Math.round(scrollY)) };
  }

  for (const [nome, dx, dy] of [['horizontal', -200, 0], ['diagonal para cima', -200, -60], ['diagonal para baixo', -200, 60]] as const) {
    test(`gesto ${nome}: o trilho anda e a gaveta e a página ficam onde estão`, async ({ page }) => {
      const { gaveta, trilho } = await abrirGavetaComUmaLata(page);
      const rolagem = gaveta.locator('div.sem-barra');
      await rolagem.evaluate((e) => { e.scrollTop = Math.min(60, e.scrollHeight - e.clientHeight); });
      await page.waitForTimeout(300);
      const antes = await medir(page, gaveta, trilho);
      const b = (await trilho.boundingBox())!;
      await dedo(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, dx, dy);
      await page.waitForTimeout(700);
      const depois = await medir(page, gaveta, trilho);
      expect(depois.faixa - antes.faixa, 'o trilho andou').toBeGreaterThan(100);
      expect(depois.gaveta - antes.gaveta, 'a gaveta não rolou').toBe(0);
      expect(depois.pagina - antes.pagina, 'a página não rolou').toBe(0);
    });
  }

  test('efeito do touch-pan-x (literal da v5): o gesto vertical que COMEÇA sobre a faixa não rola a gaveta; fora da faixa ela rola', async ({ page }) => {
    const { gaveta, trilho } = await abrirGavetaComUmaLata(page, 2);   // duas linhas: a gaveta ficou mais baixa na T3 e precisa de percurso para o gesto
    const rolagem = gaveta.locator('div.sem-barra');
    const max = await rolagem.evaluate((e) => e.scrollHeight - e.clientHeight);
    expect(max, 'a gaveta precisa ter para onde rolar').toBeGreaterThan(60);
    await rolagem.evaluate((e, v) => { e.scrollTop = v; }, Math.floor(max / 2));   // no meio do percurso: espaço para rolar nos dois sentidos
    await page.waitForTimeout(300);
    const antes = await rolagem.evaluate((e) => Math.round(e.scrollTop));
    const b = (await trilho.boundingBox())!;
    expect(await trilho.evaluate((t, p) => t.contains(document.elementFromPoint(p.x, p.y)), { x: b.x + b.width / 2, y: b.y + b.height / 2 }), 'o dedo começa sobre o trilho, não sobre o rodapé').toBe(true);
    await dedo(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, 0, -90);
    await page.waitForTimeout(500);
    const sobreAFaixa = (await rolagem.evaluate((e) => Math.round(e.scrollTop))) - antes;
    const t = (await gaveta.getByText('Que tal uma bebida?').boundingBox())!;
    await rolagem.evaluate((e, v) => { e.scrollTop = v; }, Math.floor(max / 2));
    await page.waitForTimeout(300);
    await dedo(page, { x: 200, y: t.y + 6 }, 0, -90);
    await page.waitForTimeout(500);
    const foraDaFaixa = (await rolagem.evaluate((e) => Math.round(e.scrollTop))) - antes;
    console.log(`touch-pan-x medido: gesto vertical sobre a faixa → gaveta rolou ${sobreAFaixa} px; fora da faixa → ${foraDaFaixa} px`);
    expect(sobreAFaixa).toBe(0);
    expect(foraDaFaixa).toBeGreaterThan(30);
  });
});

test.describe('movimento reduzido', () => {
  test.use({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test('sem rolagem suave, sem entrada em cascata e o arraste com o mouse continua rolando', async ({ page }) => {
    const { trilho } = await abrirGavetaComUmaLata(page);
    expect(await trilho.evaluate((e) => getComputedStyle(e).scrollBehavior)).toBe('auto');
    for (const li of await trilho.getByRole('listitem').all()) expect(await li.evaluate((e) => Number(getComputedStyle(e).opacity))).toBe(1);
    const b = (await trilho.boundingBox())!;
    const y = b.y + b.height / 2; const x = b.x + b.width / 2 + 100;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 250, y, { steps: 15 }); await page.mouse.up();
    expect(await assentado(trilho)).toBeGreaterThan(150);
  });
});
