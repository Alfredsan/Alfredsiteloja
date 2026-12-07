/* T18 — "dono entra, vê o painel e sai", separado do admin.spec.ts pelo TEST-8 (05/12), sem mudar nenhuma asserção.
   Este teste digita a senha do admin. Com trace, o trace.zip da falha guarda cada `fill` com o valor digitado, em claro.
   `trace` é opção de worker no Playwright: não dá para mudar num describe, só no topo do arquivo. Por isso o arquivo
   próprio; o resto da suíte continua com 'retain-on-failure'. Todo spec que lê E2E_ADMIN_SENHA precisa do
   test.use abaixo (conferido em tests/e2e-homolog-travas.test.ts).
   Só roda com as variáveis no terminal (nunca grave senha em arquivo do projeto):
     $env:E2E_ADMIN_EMAIL="seu@email"; $env:E2E_ADMIN_SENHA="sua-senha"; npm run test:e2e */
import { test, expect } from '@playwright/test';

test.use({ trace: 'off' });

test('dono entra, vê o painel e sai', async ({ page }) => {
  // TEST-6 (#90): contra a produção o E2E é só de leitura (o playwright.config apaga o login do admin do ambiente).
  test.skip(process.env.E2E_SO_LEITURA === '1', 'alvo produção, só leitura: este teste faz login');
  const email = process.env.E2E_ADMIN_EMAIL, senha = process.env.E2E_ADMIN_SENHA;
  test.skip(!email || !senha, 'defina E2E_ADMIN_EMAIL e E2E_ADMIN_SENHA para este teste');
  await page.goto('/admin/login');
  await page.locator('#email').fill(email!);
  await page.locator('#senha').fill(senha!);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/admin$/);
  // Desde a T19 o painel usa o CabecalhoAdmin: "Administração", o e-mail da sessão
  // no subtítulo e as abas. Antes, o teste procurava "Pizzaria Chefe Paulista", que só
  // sobrou no título da aba (e passava pelo anunciador de rotas do Next), e
  // "Entrou como …", que saiu do painel.
  // o <header> está dentro do <main>, então não tem o papel "banner"
  const cabecalho = page.locator('header', { hasText: 'Administração' });
  await expect(cabecalho).toBeVisible();
  await expect(cabecalho).toContainText(email!);
  await expect(page.getByRole('navigation', { name: 'Seções do painel' }).getByRole('link', { name: 'Resumo' }))
    .toHaveAttribute('aria-current', 'page');
  // só o admin vê o resumo; fora de `admins` a página mostra "Sem acesso"
  await expect(page.getByText('Categorias', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login$/);
});
