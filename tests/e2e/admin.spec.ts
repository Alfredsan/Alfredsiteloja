/* T18 — painel do dono protegido por login.
   O teste com a senha do admin ("dono entra, vê o painel e sai") está em admin-dono.spec.ts, sem trace (TEST-8). */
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

// "dono entra, vê o painel e sai" está em admin-dono.spec.ts: digita a senha e roda sem trace (TEST-8).
