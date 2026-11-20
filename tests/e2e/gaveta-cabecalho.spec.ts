/* Cabeçalho da gaveta do carrinho (P3a): porte do cabeçalho da v5 (referencia.html:3698-3726 e PassosCheckout 3086-3134).
   Inteiro no topo; ao rolar o conteúdo, o título, o padding e a trilha de etapas encolhem ("rolou"); voltando ao topo, ele volta.
   Movimento reduzido: o estado final vale direto, sem transição. O ouvinte de rolagem é passivo.
   Rodar: npm run test:e2e -- gaveta-cabecalho */
import { test, expect, type Locator, type Page } from '@playwright/test';
import dados from '../../src/data/cardapio.json';
import { abrirSite, abrirCard, montarNoModal } from './passos';

const gavetaDoPedido = (page: Page) => page.getByRole('complementary', { name: 'Seu pedido' });

/* Tela baixa: com 3 latas o conteúdo passa da altura e há rolagem de sobra para o cabeçalho encolher (ENCOLHE + 32 px). */
test.use({ viewport: { width: 412, height: 520 } });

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

const rolagem = (gaveta: Locator) => gaveta.locator('div.sem-barra');
const rolarPara = (gaveta: Locator, y: number) => rolagem(gaveta).evaluate((el, v) => { el.scrollTop = v; }, y);

async function medir(gaveta: Locator) {
  return gaveta.evaluate((aside, nomeDaLoja) => {
    const h = aside.querySelector('header')!;
    const titulo = h.querySelector('h2')!;
    const circulo = h.querySelector('ol li button span')!;
    const rotulo = h.querySelector('ol li button > span:last-child')!;
    const x = h.querySelector('button[aria-label="Fechar carrinho"]')!;
    return {
      altura: h.getBoundingClientRect().height,
      tituloFonte: getComputedStyle(titulo).fontSize,
      tituloLinha: getComputedStyle(titulo).lineHeight,
      circulo: (circulo as HTMLElement).offsetWidth,   // sem a escala 1,12 do passo atual
      rotuloAltura: rotulo.getBoundingClientRect().height,
      xPosicao: getComputedStyle(x).position,
      sombra: getComputedStyle(h).boxShadow,
      transicao: getComputedStyle(h).transitionDuration,
      temNomeDaLoja: h.textContent!.includes(nomeDaLoja),
    };
  }, dados.loja.nome);
}

test('inteiro no topo: título de 40 px de linha, ✕ fora do fluxo e sem o nome da loja', async ({ page }) => {
  const gaveta = await abrirGavetaComItens(page);
  const m = await medir(gaveta);
  expect(m.tituloFonte).toBe('20px');
  expect(m.tituloLinha).toBe('40px');
  expect(m.xPosicao).toBe('absolute');
  expect(m.temNomeDaLoja).toBe(false);   // a v5 não tem o <p> da loja (era ele que somava 4,5 px)
  expect(m.circulo).toBe(36);
  expect(m.rotuloAltura).toBeGreaterThan(0);
  expect(m.sombra).toBe('none');
});

test('ao rolar o cabeçalho encolhe; ao voltar ao topo ele volta', async ({ page }) => {
  const gaveta = await abrirGavetaComItens(page);
  const inteiro = await medir(gaveta);

  await rolarPara(gaveta, 60);                       // passa de 24 px, com rolagem de sobra
  await expect.poll(async () => (await medir(gaveta)).tituloFonte).toBe('16px');
  const compacto = await medir(gaveta);
  expect(compacto.altura).toBeLessThan(inteiro.altura - 40);
  expect(compacto.circulo).toBe(24);
  expect(compacto.rotuloAltura).toBe(0);
  expect(compacto.sombra).not.toBe('none');

  await rolarPara(gaveta, 4);                        // abaixo de 8 px desliga (histerese: 8 a 24 px não oscila)
  await expect.poll(async () => (await medir(gaveta)).tituloFonte).toBe('20px');
  expect((await medir(gaveta)).altura).toBeCloseTo(inteiro.altura, 0);
});

test('com movimento normal o encolher é animado (0,3 s)', async ({ page }) => {
  const gaveta = await abrirGavetaComItens(page);
  expect((await medir(gaveta)).transicao).toContain('0.3s');
});

test.describe('movimento reduzido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('o estado compacto vale direto, sem transição', async ({ page }) => {
    const gaveta = await abrirGavetaComItens(page);
    expect(parseFloat((await medir(gaveta)).transicao)).toBeLessThan(0.001);   // o globals.css já reduz para 0,00001 s
    await rolarPara(gaveta, 60);
    await expect.poll(async () => (await medir(gaveta)).tituloFonte).toBe('16px');
    const m = await medir(gaveta);
    expect(m.circulo).toBe(24);
    expect(m.rotuloAltura).toBe(0);
    expect(parseFloat(m.transicao)).toBeLessThan(0.001);
  });
});

test('o ouvinte de rolagem da gaveta é passivo', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __scroll: { passive: boolean; classe: string }[] };
    w.__scroll = [];
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (tipo: string, fn: EventListenerOrEventListenerObject, opcoes?: boolean | AddEventListenerOptions) {
      if (tipo === 'scroll' && this instanceof HTMLElement) {
        w.__scroll.push({ passive: typeof opcoes === 'object' && !!opcoes.passive, classe: this.className });
      }
      return original.call(this, tipo, fn, opcoes);
    };
  });
  await abrirGavetaComItens(page);
  const registros = await page.evaluate(() => (window as unknown as { __scroll: { passive: boolean; classe: string }[] }).__scroll);
  const daGaveta = registros.filter((r) => r.classe.includes('sem-barra'));
  expect(daGaveta.length).toBeGreaterThan(0);
  expect(daGaveta.every((r) => r.passive)).toBe(true);
});
