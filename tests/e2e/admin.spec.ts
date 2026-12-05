/* T18 — painel do dono protegido por login.
   Os testes com senha só rodam se as variáveis abaixo estiverem definidas no terminal
   (nunca grave senha em arquivo do projeto):
     $env:E2E_ADMIN_EMAIL="seu@email"; $env:E2E_ADMIN_SENHA="sua-senha"; npm run test:e2e */
import { test, expect } from '@playwright/test';

test('sem login, /admin manda para a tela de entrar', async ({ page }) => {
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
});

test('senha errada: avisa e não entra', async ({ page }) => {
  await page.goto('/admin/login');
  await page.locator('#email').fill('ninguem@exemplo.com');
  await page.locator('#senha').fill('senha-errada-123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  // o Next também tem um role="alert" (o anunciador de rotas); fica de fora
  const aviso = page.getByRole('alert').and(page.locator(':not(#__next-route-announcer__)'));
  await expect(aviso).toHaveText(/E-mail ou senha incorretos|Muitas tentativas/);
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test('dono entra, vê o painel e sai', async ({ page }) => {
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
