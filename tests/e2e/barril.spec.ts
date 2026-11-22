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

/* Fase B (21/11): a página não alarga no celular (v5 linha 143), o gesto horizontal gira sem rolar a página e nenhum cartão
   escondido é focável (só a frente tem tabindex). O toque é feito por CDP (Input.dispatchTouchEvent), como um dedo de verdade. */
async function arrastar(page: Page, de: { x: number; y: number }, dx: number, dy: number) {
  const cdp = await page.context().newCDPSession(page);
  const passos = 12;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: de.x, y: de.y }] });
  for (let k = 1; k <= passos; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: de.x + (dx * k) / passos, y: de.y + (dy * k) / passos }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

test('celular: a página não alarga para os lados (overflow-x: clip da v5)', async ({ page }) => {
  await irAoBarril(page, true);
  const r = await page.evaluate(() => {
    window.scrollTo(300, window.scrollY);
    return { x: window.scrollX, clip: getComputedStyle(document.documentElement).overflowX + '/' + getComputedStyle(document.body).overflowX };
  });
  expect(r.clip).toBe('clip/clip');
  expect(r.x).toBe(0);
});

test('celular: arrasto horizontal gira o barril sem rolar a página', async ({ page }) => {
  await irAoBarril(page, true);
  await page.locator(PALCO).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const c = (await page.locator(PALCO).boundingBox())!;
  const y0 = await page.evaluate(() => window.scrollY);
  await arrastar(page, { x: c.x + c.width / 2, y: c.y + c.height / 2 }, -140, 12);   // quase horizontal
  await expect.poll(() => contador(page), { timeout: 4000 }).not.toBe('1');
  expect(await page.evaluate(() => window.scrollY)).toBe(y0);
  expect(await page.evaluate(() => window.scrollX)).toBe(0);
});

test('celular: só a garrafa da frente tem tabindex; tocar numa do lado não leva o foco para um aria-hidden', async ({ page }) => {
  await irAoBarril(page, true);
  await expect(page.locator(`${itens(true)}[aria-hidden="true"][tabindex]`)).toHaveCount(0);
  await expect(page.locator(`${itens(true)}:not([aria-hidden="true"])`)).toHaveAttribute('tabindex', '0');
  await page.getByRole('button', { name: 'Próxima bebida' }).click();
  await expect.poll(() => contador(page)).toBe('2');
  await expect(page.locator(`${itens(true)}[aria-hidden="true"][tabindex]`)).toHaveCount(0);
  const dentro = await page.evaluate(() => !!document.activeElement?.closest('[aria-hidden="true"]'));
  expect(dentro).toBe(false);
});

/* Teclado e foco na face da frente (Fase B): o Tab chega nela, Enter abre a bebida e, se o foco estiver numa face que acabou de
   ficar oculta (girou pela seta), ele migra para a nova frente. Tocar num vizinho traz para a frente: já coberto em
   "desktop, com mouse › tocar no cartão do lado traz ele para a frente" (cartão) e, no celular, pelos botões de seta. */
test('teclado: o Tab chega na garrafa da frente e Enter abre a bebida', async ({ page }) => {
  await irAoBarril(page, true);
  await page.locator(PALCO).focus();
  await page.keyboard.press('Tab');
  await expect(page.locator(`${itens(true)}:not([aria-hidden="true"])`)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('Coca-Cola 350 ml');
});

test('teclado: o foco numa face que ficou oculta migra para a nova frente', async ({ page }) => {
  await irAoBarril(page, true);
  const frente = page.locator(`${itens(true)}:not([aria-hidden="true"])`);
  await frente.focus();
  await expect(frente).toBeFocused();
  await page.keyboard.press('ArrowRight');   // a seta borbulha até o palco e gira
  await expect.poll(() => contador(page)).toBe('2');
  await expect(page.locator(`${itens(true)}[aria-hidden="true"]:focus`)).toHaveCount(0);
  await expect(page.locator(`${itens(true)}:not([aria-hidden="true"])`)).toBeFocused();
  expect(await page.evaluate(() => !!document.activeElement?.closest('[aria-hidden="true"]'))).toBe(false);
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

  test('movimento normal: o cilindro não tem transição CSS (o giro é só a mola do framer-motion)', async ({ page }) => {
    await irAoBarril(page, false);
    const css = await page.locator(CILINDRO).evaluate((e) => { const c = getComputedStyle(e); return { duracao: c.transitionDuration, propriedade: c.transitionProperty }; });
    expect(css).toEqual({ duracao: '0s', propriedade: 'all' });   // o valor inicial do CSS: duração 0, ou seja, sem transição
  });

  test.describe('movimento reduzido', () => {
    test.use({ reducedMotion: 'reduce' });   // contexto criado já com a preferência: vale antes do goto, não há janela com `false`

    /* Registro por quadro (rAF) instalado ANTES de tudo, desde a montagem do cilindro, e não uma amostra por temporizador.
       Anota também cada leitura de matchMedia (o framer-motion lê `(prefers-reduced-motion)` uma vez, na 1ª chamada do
       useReducedMotion, e `parado` fica fixo por useState; é o que o registro mostra), o clique no "Barril 3D" e a seta.
       Quando o teste falha, o registro inteiro vai anexado ao relatório (raf-barril.json). */
    const SEL = '[aria-label="Girar bebidas: setas esquerda e direita"] .h-0.w-0';
    type Quadro = [number, string];
    type Registro = { mm: [number, string, boolean][]; quadros: Quadro[]; montagem: { t: number; reduzido: boolean } | null;
                      clique: { t: number; reduzido: boolean } | null; seta: { t: number; reduzido: boolean } | null };
    const lerRegistro = (page: Page) => page.evaluate(() => (window as unknown as { __reg: Registro }).__reg);
    const anguloDe = (tr: string) => { const m = /matrix3d\(([-\d.e]+), 0, ([-\d.e]+)/.exec(tr); return m ? Math.atan2(+m[2], +m[1]) * 180 / Math.PI : NaN; };

    test.beforeEach(async ({ page }) => {
      await page.addInitScript((sel) => {
        const w = window as unknown as { __reg: Registro; matchMedia: typeof matchMedia };
        const reg: Registro = { mm: [], quadros: [], montagem: null, clique: null, seta: null };
        w.__reg = reg;
        const original = w.matchMedia.bind(window);
        const reduzido = () => original('(prefers-reduced-motion: reduce)').matches;
        w.matchMedia = (q: string) => { const r = original(q); reg.mm.push([Math.round(performance.now()), q, r.matches]); return r; };
        let el: Element | null = null;
        const laco = () => { if (el) reg.quadros.push([performance.now(), getComputedStyle(el).transform]); requestAnimationFrame(laco); };
        requestAnimationFrame(laco);
        new MutationObserver(() => {
          const e = document.querySelector(sel);
          if (e && e !== el) { el = e; reg.montagem = { t: performance.now(), reduzido: reduzido() }; }
        }).observe(document, { childList: true, subtree: true });
      }, SEL);
    });

    test.afterEach(async ({ page }, info) => {
      if (info.status === info.expectedStatus) return;
      const reg = await lerRegistro(page).catch(() => null);
      await info.attach('raf-barril.json', { body: JSON.stringify(reg, null, 1), contentType: 'application/json' });
    });

    test('o giro é por passos: a rotação chega de uma vez, sem mola e sem quadro intermediário', async ({ page }) => {
      await abrirSite(page);
      await page.locator(SECAO).scrollIntoViewIfNeeded();
      await page.evaluate(() => { const r = (window as unknown as { __reg: Registro }).__reg; r.clique = { t: performance.now(), reduzido: matchMedia('(prefers-reduced-motion: reduce)').matches }; });
      await modo(page, 'Barril 3D').click();
      await expect(page.locator(itens(false))).toHaveCount(12);
      // "pronto": o cilindro montou e já passaram 5 quadros desde a montagem (sinal do próprio registro, sem temporizador)
      await page.waitForFunction(() => { const r = (window as unknown as { __reg: Registro }).__reg; return !!r.montagem && r.quadros.filter((q) => q[0] > r.montagem!.t).length >= 5; });
      await page.locator(PALCO).focus();
      await page.evaluate(() => { const r = (window as unknown as { __reg: Registro }).__reg; r.seta = { t: performance.now(), reduzido: matchMedia('(prefers-reduced-motion: reduce)').matches }; });
      await page.keyboard.press('ArrowRight');
      await expect.poll(() => contador(page)).toBe('2');
      // espera o valor novo aparecer e mais 1,5 s de quadros depois dele (relógio do navegador, quadro a quadro)
      await page.waitForFunction(() => {
        const r = (window as unknown as { __reg: Registro }).__reg; const t0 = r.seta!.t;
        const depois = r.quadros.filter((q) => q[0] > t0); if (!depois.length) return false;
        const antes = r.quadros.filter((q) => q[0] <= t0).at(-1)?.[1];
        const i = depois.findIndex((q) => q[1] !== antes); if (i < 0) return false;
        return depois.at(-1)![0] - depois[i][0] >= 1500;
      }, null, { timeout: 15_000, polling: 'raf' });

      const r = await lerRegistro(page);
      expect(r.montagem?.reduzido, 'matchMedia(reduce) na montagem do barril').toBe(true);
      expect(r.clique?.reduzido, 'matchMedia(reduce) no clique').toBe(true);
      expect(r.seta?.reduzido, 'matchMedia(reduce) na seta').toBe(true);
      const primeira = r.mm.find(([, q]) => q.includes('prefers-reduced-motion'));
      expect(primeira?.[2], 'a 1ª leitura do framer-motion (o `parado` fixado ao montar)').toBe(true);

      const antesDaSeta = r.quadros.filter((q) => q[0] <= r.seta!.t);
      const depoisDaSeta = r.quadros.filter((q) => q[0] > r.seta!.t);
      expect(antesDaSeta.length).toBeGreaterThan(0);
      // nenhum movimento antes do clique na seta (entrada, pré-carga em duas etapas): um único valor desde a montagem
      expect(new Set(antesDaSeta.map((q) => q[1])).size, 'valores do transform antes da seta').toBe(1);
      const inicial = antesDaSeta.at(-1)![1];
      // depois da seta só existem o valor inicial (quadros anteriores ao primeiro quadro novo) e UM valor novo: o final
      const distintos = [...new Set(depoisDaSeta.map((q) => q[1]))];
      const novos = distintos.filter((v) => v !== inicial);
      expect(novos.length, `valores novos depois da seta: ${distintos.map((v) => anguloDe(v).toFixed(2) + '°').join(', ')}`).toBe(1);
      expect(anguloDe(novos[0])).toBeCloseTo(30, 1);
      expect(depoisDaSeta.at(-1)![1]).toBe(novos[0]);
    });

    /* PEN-41: a regra global `* { transition-duration: .01ms !important }` deixava no cilindro uma transição CSS de `transform`
       (transition-property: all, easing ease) que, num quadro lento, aparecia como ângulo intermediário (15,40° e 24,07°).
       Determinístico: nada de relógio nem de carga. */
    test('o cilindro não tem transição CSS (a regra global de .01ms não vale para ele)', async ({ page }) => {
      await irAoBarril(page, false);
      const css = await page.locator(CILINDRO).evaluate((e) => { const c = getComputedStyle(e); return { propriedade: c.transitionProperty, duracao: c.transitionDuration }; });
      expect(css, 'transition do cilindro em movimento reduzido').toEqual({ propriedade: 'none', duracao: '0s' });
      await page.locator(PALCO).focus();
      await page.keyboard.press('ArrowRight');
      await expect.poll(() => contador(page)).toBe('2');
      const animacoes = await page.locator(CILINDRO).evaluate((e) => document.getAnimations().filter((a) => (a.effect as KeyframeEffect | null)?.target === e).length);
      expect(animacoes, 'animações CSS no cilindro depois de um giro').toBe(0);
    });

    test('com as animações desaceleradas (CDP), o giro vai direto a 30°, sem ângulo intermediário', async ({ page }) => {
      await irAoBarril(page, false);
      const c = await page.context().newCDPSession(page);
      await c.send('Animation.enable');
      await c.send('Animation.setPlaybackRate', { playbackRate: 0.00001 });   // a transição de .01 ms passaria a durar ~1 s: qualquer transição CSS no cilindro ficaria visível
      await page.locator(PALCO).focus();
      await page.keyboard.press('ArrowRight');
      await expect.poll(() => contador(page)).toBe('2');
      const lidos: number[] = [];
      for (let i = 0; i < 5; i++) { lidos.push(Math.round(anguloDe(await transformDoCilindro(page)) * 100) / 100); await page.waitForTimeout(150); }
      expect(lidos, 'ângulo do cilindro, 5 leituras').toEqual([30, 30, 30, 30, 30]);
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
