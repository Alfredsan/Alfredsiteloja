/* P1: barra inferior, folha "Em breve" e montagem da pizza com movimento reduzido.
   Rodar: npm run test:e2e -- p1-navegacao */
import { test, expect, type Page } from '@playwright/test';
import { abrirSite } from './passos';

const barra = (page: Page) => page.getByRole('navigation', { name: 'Navegação principal' });
const aba = (page: Page, rotulo: string) => barra(page).getByRole('button', { name: rotulo, exact: true });

test('a aba ativa da barra inferior acompanha a rolagem', async ({ page }) => {
  await abrirSite(page);
  await expect(aba(page, 'Início')).toHaveAttribute('aria-current', 'page');
  await expect(aba(page, 'Cardápio')).not.toHaveAttribute('aria-current', 'page');

  // Rola até o cardápio: o topo dele passa dos 55% da tela e a aba troca sozinha.
  await page.evaluate(() => window.scrollTo(0, document.getElementById('cardapio')!.getBoundingClientRect().top + window.scrollY));
  await expect(aba(page, 'Cardápio')).toHaveAttribute('aria-current', 'page');
  await expect(aba(page, 'Início')).not.toHaveAttribute('aria-current', 'page');

  // Volta ao topo: Início de novo.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(aba(page, 'Início')).toHaveAttribute('aria-current', 'page');
});

test('a folha "Em breve" recebe o foco, fecha com Esc e devolve o foco à aba que a abriu', async ({ page }) => {
  await abrirSite(page);
  const perfil = aba(page, 'Perfil');
  await perfil.focus();
  await perfil.press('Enter');

  const folha = page.getByRole('dialog', { name: 'Meu perfil' });
  await expect(folha).toBeVisible();
  await expect(folha).toHaveAttribute('aria-modal', 'true');
  await expect(folha).toBeFocused();
  await expect(perfil).toHaveAttribute('aria-current', 'page');

  await page.keyboard.press('Escape');
  await expect(folha).toHaveCount(0);
  await expect(perfil).toBeFocused();
  await expect(aba(page, 'Início')).toHaveAttribute('aria-current', 'page');
});

test.describe('movimento reduzido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('a montagem da pizza continua rodando (ADR-017)', async ({ page }) => {
    await abrirSite(page);
    const botao = page.getByRole('button', { name: 'Parar a montagem da pizza' });
    await expect(botao).toBeVisible({ timeout: 15_000 });   // folha carregada e montagem rodando

    const quadro = page.locator('.montagem.montagem--rodando');
    await expect(quadro).toHaveCount(1);
    const estilo = await quadro.evaluate((e) => {
      const cs = getComputedStyle(e);
      return { nome: cs.animationName, duracao: cs.animationDuration };
    });
    expect(estilo.nome).toContain('quadro-linha');
    expect(estilo.duracao).toContain('8s');   // não caiu para .01ms como as outras animações

    // O quadro mostrado muda com o tempo.
    const posicao = () => quadro.evaluate((e) => getComputedStyle(e).backgroundPosition);
    const antes = await posicao();
    await expect.poll(posicao, { timeout: 3_000 }).not.toBe(antes);
  });
});
