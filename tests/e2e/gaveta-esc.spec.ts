/* DES-41c: Esc fecha a gaveta "Seu pedido" (a v5 não fecha) e o foco volta ao gatilho (DES-41a).
   - Com o modal do produto (ou outro diálogo `aria-modal`) por cima, o Esc fecha só o de cima. A folha "em breve" não fica
     por cima: abrir o perfil fecha a gaveta (v5).
   - Com a lista de bairros aberta, o Esc fecha só a lista.
   - Dentro de um campo de texto (nome, endereço), o Esc segue fechando a gaveta.
   Rodar: npm run test:e2e -- gaveta-esc */
import { test, expect, type Page } from '@playwright/test';
import { abrirSite, abrirCard, montarNoModal } from './passos';

const gavetaDe = (page: Page) => page.getByRole('complementary', { name: 'Seu pedido' });
const cabecalho = (page: Page) => page.locator('[data-gatilho-carrinho="cabecalho"]');
const flutuante = (page: Page) => page.locator('[data-gatilho-carrinho="flutuante"]');
const fechar = (page: Page) => gavetaDe(page).getByRole('button', { name: 'Fechar carrinho' });
const inerte = (page: Page) => page.locator('aside[aria-label="Seu pedido"]').evaluate((e) => (e as HTMLElement).inert);

async function esperarFechada(page: Page) { await expect.poll(() => inerte(page)).toBe(true); }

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

  test('teclado: Esc fecha a gaveta e o foco volta ao cabeçalho com anel; 0 avisos', async ({ page }) => {
    await comLata(page);
    const avisos = coletarAvisos(page);   // do abrir ao fechar: o aviso do useScroll na carga da página é anterior e não vem da gaveta
    await cabecalho(page).focus();
    await page.keyboard.press('Enter');
    await expect(fechar(page)).toBeVisible();
    await fechar(page).focus();            // foco no ✕, dentro da gaveta (a DES-41b já pôs o foco no painel ao abrir)
    await page.keyboard.press('Escape');
    await esperarFechada(page);
    await expect(cabecalho(page)).toBeFocused();
    expect(await cabecalho(page).evaluate((e) => e.matches(':focus-visible')), 'com teclado o anel aparece').toBe(true);
    expect(avisos).toEqual([]);
  });

  test('Esc logo depois de abrir pelo teclado (foco no painel, DES-41b) também fecha', async ({ page }) => {
    await comLata(page);
    await cabecalho(page).focus();
    await page.keyboard.press('Enter');
    await expect(fechar(page)).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Seu pedido' })).toBeFocused();
    await page.keyboard.press('Escape');
    await esperarFechada(page);
    await expect(cabecalho(page)).toBeFocused();
  });

  test('gaveta fechada: Esc não faz nada', async ({ page }) => {
    await comLata(page);
    await cabecalho(page).focus();
    await page.keyboard.press('Escape');
    expect(await inerte(page)).toBe(true);
    await expect(cabecalho(page)).toBeFocused();
  });

  test('modal do produto por cima: o Esc fecha só o modal; o segundo Esc fecha a gaveta', async ({ page }) => {
    await comLata(page);
    await cabecalho(page).click();
    await expect(fechar(page)).toBeVisible();
    // O fundo da gaveta cobre a página; o card é acionado pelo elemento (como um leitor de tela faria), sem mover o mouse.
    await page.locator('#sec-tradicionais button.group').first().evaluate((b) => (b as HTMLElement).click());
    const modal = page.locator('[role="dialog"][aria-modal="true"]');
    await expect(modal).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
    expect(await inerte(page), 'a gaveta continua aberta').toBe(false);
    await expect(fechar(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await esperarFechada(page);
  });

  test('lista de bairros: o 1º Esc fecha só a lista e o foco volta ao seletor; o 2º fecha a gaveta', async ({ page }) => {
    await comLata(page, 3);
    await cabecalho(page).click();
    const gaveta = gavetaDe(page);
    await gaveta.getByRole('button', { name: 'Continuar' }).click();
    // Onda 2: o seletor de bairro mora no modo manual, atrás do atalho sem CEP.
    await gaveta.getByRole('button', { name: 'Não sei o CEP' }).click();
    await gaveta.locator('#bairro').click();
    const lista = gaveta.getByRole('listbox');
    await expect(lista).toBeVisible();
    await lista.focus();
    await page.keyboard.press('Escape');
    await expect(lista).toHaveCount(0);
    await expect(gaveta.locator('#bairro')).toBeFocused();
    expect(await inerte(page), 'a gaveta continua aberta').toBe(false);
    await page.keyboard.press('Escape');   // 2º Esc, com o foco no botão do seletor: fecha a gaveta
    await esperarFechada(page);
    await expect(cabecalho(page)).toBeFocused();
  });

  test('campo de texto: Esc no endereço fecha a gaveta', async ({ page }) => {
    await comLata(page, 3);
    await cabecalho(page).click();
    const gaveta = gavetaDe(page);
    await gaveta.getByRole('button', { name: 'Continuar' }).click();
    await gaveta.locator('#end').fill('Rua Teste, 10');
    await gaveta.locator('#end').focus();
    await page.keyboard.press('Escape');
    await esperarFechada(page);
    await expect(cabecalho(page)).toBeFocused();
  });
});

test.describe('movimento reduzido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('celular: Esc fecha a gaveta aberta pela barra flutuante e o foco vai para a barra', async ({ page }) => {
    await comLata(page);
    await flutuante(page).focus();
    await page.keyboard.press('Enter');
    await expect(fechar(page)).toBeVisible();
    await fechar(page).focus();
    await page.keyboard.press('Escape');
    await esperarFechada(page);
    await expect(flutuante(page)).toBeFocused();
  });
});
