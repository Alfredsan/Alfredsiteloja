/* Modal do combo da referência nova (005a-2c): a barra "Falta escolher" no topo conta os
   grupos obrigatórios resolvidos, e o botão mostra o grupo que falta em vez de "Adicionar"
   enquanto a seleção não é válida. Tocar no botão nessa hora não adiciona: marca o erro
   no grupo que falta e o modal continua aberto. */
import { test, expect, type Locator } from '@playwright/test';
import { abrirSite, abrirCard, marcarOpcao } from './passos';

/** A barra do topo: a linha com "Falta escolher" / "Tudo certo" e a contagem n/total. */
const barra = (modal: Locator) =>
  modal.locator('div', { has: modal.page().getByText(/Falta escolher:|Tudo certo, é só adicionar/) }).last();

test('combo: barra do que falta, botão com o grupo pendente e "Tudo certo" no fim', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'promocoes', 'Combo 1');
  const modal = page.getByRole('dialog');

  await expect(barra(modal)).toContainText('Falta escolher: sabores da pizza');
  await expect(barra(modal)).toContainText('0/2');

  const botao = modal.getByRole('button', { name: /^Sabores da pizza/ });
  await expect(botao).toHaveAttribute('aria-disabled', 'true');
  await expect(botao).toContainText('R$ 54,99');

  // aria-disabled avisa o leitor de tela, mas o botão continua tocável (como na v5);
  // o Playwright trata aria-disabled como desabilitado, por isso o force.
  await botao.click({ force: true });
  await expect(modal).toBeVisible();
  await expect(modal.locator('#grp-c1-p1').getByRole('alert')).toBeVisible();

  await marcarOpcao(page, 'c1-p1-bauru');
  await expect(barra(modal)).toContainText('Falta escolher: refrigerante 1,5 l');
  await expect(barra(modal)).toContainText('1/2');
  await expect(modal.getByRole('button', { name: /^Refrigerante 1,5 L/ })).toHaveAttribute('aria-disabled', 'true');

  await marcarOpcao(page, 'c1-b-coca');
  await expect(barra(modal)).toContainText('Tudo certo, é só adicionar');
  await expect(barra(modal)).toContainText('2/2');
  await expect(modal.getByRole('button', { name: /^Adicionar/ })).toHaveAttribute('aria-disabled', 'false');
});

test('bebida sem grupos: sem barra do que falta e botão "Adicionar" desde o início', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'c-lata', 'Coca-Cola 350');
  const modal = page.getByRole('dialog');

  await expect(modal.getByRole('button', { name: /^Adicionar/ })).toBeVisible();
  await expect(modal.getByText('Falta escolher:')).toHaveCount(0);
  await expect(modal.getByText('Tudo certo, é só adicionar')).toHaveCount(0);
});
