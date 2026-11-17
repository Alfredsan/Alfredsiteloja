/* Modal do combo da referência nova (005a-2c, atualizado na P2e para o modal da v5 nova): uma barra de progresso
   acima do Total conta os grupos obrigatórios resolvidos, e o botão mostra "Escolha: <grupo que falta>" em vez de
   "Adicionar ao pedido" enquanto a seleção não é válida. Tocar no botão nessa hora não adiciona: marca o erro
   no grupo que falta e o modal continua aberto.
   P2e: a v5 nova tirou do topo o texto "Falta escolher: …" / "Tudo certo, é só adicionar" e tirou o valor de dentro
   do botão (o Total ganhou linha própria). As verificações são as mesmas, nos elementos novos. */
import { test, expect, type Locator } from '@playwright/test';
import { abrirSite, abrirCard, marcarOpcao, montarNoModal } from './passos';

/** A barra de progresso dos obrigatórios (role progressbar), com o n do aria-valuenow e o total do aria-valuemax. */
const barra = (modal: Locator) => modal.getByRole('progressbar', { name: 'Escolhas obrigatórias' });

test('combo: barra do que falta, botão com o grupo pendente e pronto no fim', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'promocoes', 'Combo 1');
  const modal = page.getByRole('dialog');

  await expect(barra(modal)).toHaveAttribute('aria-valuenow', '0');
  await expect(barra(modal)).toHaveAttribute('aria-valuemax', '2');

  const botao = modal.getByRole('button', { name: /^Escolha: sabores da pizza/ });
  await expect(botao).toHaveAttribute('aria-disabled', 'true');
  // o Total, numa linha própria acima do botão: o <p> logo depois do rótulo "Total" (não o texto do modal inteiro)
  await expect(modal.getByText('Total', { exact: true }).locator('xpath=following-sibling::p')).toHaveText(/R\$\s*54,99/);

  // aria-disabled avisa o leitor de tela, mas o botão continua tocável (como na v5);
  // o Playwright trata aria-disabled como desabilitado, por isso o force.
  await botao.click({ force: true });
  await expect(modal).toBeVisible();
  await expect(modal.locator('#grp-c1-p1').getByRole('alert')).toBeVisible();

  await marcarOpcao(page, 'c1-p1-bauru');
  await expect(barra(modal)).toHaveAttribute('aria-valuenow', '1');
  await expect(modal.getByRole('button', { name: /^Escolha: refrigerante 1,5 l/ })).toHaveAttribute('aria-disabled', 'true');

  await marcarOpcao(page, 'c1-b-coca');
  await expect(barra(modal)).toHaveAttribute('aria-valuenow', '2');
  await expect(modal.getByRole('button', { name: /^Adicionar ao pedido/ })).toHaveAttribute('aria-disabled', 'false');
});

test('bebida sem grupos: sem barra do que falta e botão "Adicionar" desde o início', async ({ page }) => {
  await abrirSite(page);
  await abrirCard(page, 'bebidas', 'Coca-Cola 350');
  const modal = page.getByRole('dialog');

  await expect(modal.getByRole('button', { name: /^Adicionar/ })).toBeVisible();
  await expect(barra(modal)).toHaveCount(0);
  await expect(modal.getByText(/^Escolha:/)).toHaveCount(0);
});

/* P2e: o botão só adiciona com a seleção válida, e cada "Adicionar" cria uma linha nova no carrinho (sem juntar),
   mesmo com a mesma escolha. A quantidade mínima do modal é 1. */
test('cada Adicionar cria uma linha nova no carrinho e a quantidade mínima é 1', async ({ page }) => {
  await abrirSite(page);
  const linhas = page.getByRole('complementary', { name: 'Seu pedido' }).getByRole('listitem')
    .filter({ has: page.getByRole('button', { name: /^Remover/ }) });

  for (let i = 0; i < 2; i++) {
    await abrirCard(page, 'promocoes', 'Combo 1');
    const modal = page.getByRole('dialog');
    await modal.getByRole('button', { name: 'Diminuir quantidade' }).click();   // o "−" para no 1
    await expect(modal.getByRole('button', { name: 'Diminuir quantidade' }).locator('xpath=following-sibling::span')).toHaveText('1');
    await montarNoModal(page, ['c1-p1-bauru', 'c1-b-coca']);
  }
  await page.getByRole('button', { name: /^Abrir carrinho/ }).click();
  await expect(linhas).toHaveCount(2);
});

