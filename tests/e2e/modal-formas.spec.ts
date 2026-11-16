/* Modal do produto da v5 nova (P2e): as três formas dos grupos (caixas, carrossel de sabores, linhas), a capa que
   acompanha o sabor escolhido (foto sem fundo), o título com o nome do sabor e o movimento reduzido do carrossel.
   A pizza "tradicionais" tem os três grupos: Tamanho (3 caixas), Escolha o sabor (14, com foto) e Quer turbinar? (linhas).
   Rodar: npm run test:e2e -- modal-formas */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { abrirSite, montarDoZero, marcarOpcao } from './passos';

async function abrirTradicional(page: Page) {
  await abrirSite(page);
  await montarDoZero(page, 'tradicionais');
  const modal = page.getByRole('dialog');
  await expect(modal).toBeVisible();
  return modal;
}

test('formas: Tamanho em caixas, sabores em carrossel e adicionais em linhas', async ({ page }) => {
  const modal = await abrirTradicional(page);

  await expect(modal.locator('#grp-gt-t').getByRole('radiogroup')).toBeVisible();
  await expect(modal.locator('#grp-gt-t input[type=radio]')).toHaveCount(3);

  const carrossel = modal.locator('#grp-gt-s [data-sabor]');
  await expect(carrossel).toHaveCount(14);
  await expect(modal.locator('#grp-gt-s').getByRole('group')).toBeVisible();
  await expect(modal.locator('#grp-gt-s').getByText('14 sabores')).toBeVisible();

  await expect(modal.locator('#grp-gt-e ul li')).toHaveCount(2);
  await expect(modal.locator('#grp-gt-e input[type=checkbox]')).toHaveCount(2);
});

test('capa e título acompanham o sabor; meio a meio mostra 1/2 e "A / B"', async ({ page }) => {
  const modal = await abrirTradicional(page);
  const titulo = modal.getByRole('heading', { level: 2 });
  const capa = modal.locator('.foto-modal');

  await expect(titulo).toHaveText('Pizza Tradicional');
  await expect(modal.locator('#grp-gt-s h3')).toHaveText('Escolha até 2 sabores');

  await marcarOpcao(page, 'gt-s-atum');
  await expect(titulo).toHaveText('Atum');
  // a capa mostra a foto do sabor (o src acompanha o imageId do sabor, não o do produto)
  const fotoDoSabor = modal.locator('#opt-gt-s-atum').locator('xpath=..').locator('img');
  const srcSabor = await fotoDoSabor.getAttribute('src');
  await expect(capa.locator('img')).toHaveAttribute('src', srcSabor!);
  // e ela segue a marca semFundo do próprio sabor: recortado = capa mais alta, com a sombra .foto-sem-fundo.
  // (O dado vem do Supabase, que ainda não tem semFundo — ARQ-03 —, por isso a checagem acompanha a marca do sabor.)
  const recortado = ((await fotoDoSabor.getAttribute('class')) || '').includes('foto-sem-fundo');
  if (recortado) {
    await expect(capa).toHaveClass(/h-56/);
    await expect(capa.locator('img.foto-sem-fundo')).toBeVisible();
  } else {
    await expect(capa).toHaveClass(/h-48/);
  }

  await marcarOpcao(page, 'gt-s-americana');
  await expect(titulo).toHaveText('Atum / Americana');
  await expect(modal.locator('#grp-gt-s [data-sabor]').filter({ hasText: '1/2' })).toHaveCount(2);

  // máximo de 2: o terceiro sabor fica desabilitado
  const terceiro = modal.locator('#grp-gt-s input').nth(2);
  await expect(terceiro).toBeDisabled();
});

test('o Marcador mostra bolinha no Tamanho (escolha única) e caixinha nos adicionais', async ({ page }) => {
  const modal = await abrirTradicional(page);
  await marcarOpcao(page, 'gt-t-media');
  const bolinha = modal.locator('#grp-gt-t label', { has: page.locator('#opt-gt-t-media') }).locator('span.rounded-pill').first();
  await expect(bolinha).toHaveClass(/bg-accent/);
  const caixinha = modal.locator('#grp-gt-e label').first().locator('span.rounded-\\[7px\\]');
  await expect(caixinha).toBeVisible();
});

const setaProximo = (modal: Locator) => modal.getByRole('button', { name: 'Próximos sabores' });
const rolagemDeSetas = (modal: Locator) =>
  // clica na seta pelo DOM e lê o scrollLeft na mesma tarefa: com 'smooth' ainda é 0; com 'auto' já andou
  setaProximo(modal).evaluate((b) => {
    const trilho = b.parentElement!.querySelector('[data-sabor]')!.parentElement as HTMLElement;
    (b as HTMLButtonElement).click();
    return trilho.scrollLeft;
  });

test.describe('setas do carrossel (tela larga)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

test('movimento normal: a seta do carrossel rola suave (não pula de uma vez)', async ({ page }) => {
  const modal = await abrirTradicional(page);
  await expect(setaProximo(modal)).toBeVisible();
  expect(await rolagemDeSetas(modal)).toBe(0);
  await expect.poll(() => modal.locator('#grp-gt-s [data-sabor]').first().evaluate((l) => (l.parentElement as HTMLElement).scrollLeft)).toBeGreaterThan(0);
});

test.describe('movimento reduzido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('a seta do carrossel pula direto, sem rolagem suave, e o modal funciona', async ({ page }) => {
    const modal = await abrirTradicional(page);
    await expect(setaProximo(modal)).toBeVisible();
    expect(await rolagemDeSetas(modal)).toBeGreaterThan(0);

    await expect.poll(() => modal.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1);
    await marcarOpcao(page, 'gt-s-atum');
    await expect(modal.getByRole('heading', { level: 2 })).toHaveText('Atum');
  });
});
});
