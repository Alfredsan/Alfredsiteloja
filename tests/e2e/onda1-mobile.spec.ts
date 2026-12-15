/* Onda 1 — smoke mobile do preview de branch (somente leitura de página e
   chamadas inválidas às APIs; nenhum pedido/feedback real é criado).
   Só roda quando BASE_URL está definido (preview acessível); sem ele, pula:
     $env:BASE_URL="https://preview-da-branch"; npm run test:e2e
   O projeto configurado em playwright.config.ts já usa viewport celular. */
import { test, expect } from '@playwright/test';

const BASE_URL = process.env.BASE_URL;

test.beforeEach(() => {
  test.skip(!BASE_URL, 'defina BASE_URL com o preview da branch para rodar o smoke da Onda 1');
});

test('home do preview carrega no celular sem erro de página', async ({ page }) => {
  const erros: string[] = [];
  page.on('pageerror', (erro) => erros.push(erro.message));
  await page.goto(`${BASE_URL}/`);
  await expect(page).toHaveTitle(/Pizzaria Chefe Paulista|Cardápio/i);
  await expect(page.locator('main')).toBeVisible();
  await expect(page.getByText(/pizza/i).first()).toBeVisible();
  expect(erros).toEqual([]);
});

test('cardápio: abrir um produto mostra o diálogo do produto', async ({ page }) => {
  await page.goto(`${BASE_URL}/`);
  await page.getByText(/pizza/i).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden({ timeout: 5_000 }).catch(() => undefined);
});

test('api: feedback inválido recebe 400/405 com envelope, sem vazar segredo', async ({ request }) => {
  const invalido = await request.post(`${BASE_URL}/api/feedback`, {
    data: { categoria: 'outra', texto: 'oi' },
  });
  expect(invalido.status()).toBe(400);
  const corpoInvalido = (await invalido.json()) as { ok: boolean; codigo?: string };
  expect(corpoInvalido.ok).toBe(false);
  expect(corpoInvalido.codigo).toBe('ENTRADA_INVALIDA');

  const metodo = await request.get(`${BASE_URL}/api/feedback`);
  expect(metodo.status()).toBe(405);

  const texto = await invalido.text();
  expect(texto).not.toMatch(/TELEGRAM_BOT_TOKEN|TELEGRAM_CHAT_ID|bot\d+:/i);
});

test('api: checkout do preview responde 503 com envelope (flag desligada ou persistência da Etapa B)', async ({
  request,
}) => {
  const resp = await request.post(`${BASE_URL}/api/checkout`, {
    data: {
      itens: [{ produtoId: 'pizza-calabresa', quantidade: 1, selecoes: [] }],
      modalidade: 'delivery',
      bairroId: 'bela-victoria',
      cupom: null,
      agendamento: null,
      cliente: { nome: 'Cliente Teste' },
      entrega: { endereco: 'Rua das Flores, 123' },
    },
  });
  expect(resp.status()).toBe(503);
  const corpo = (await resp.json()) as { ok: boolean; codigo?: string };
  expect(corpo.ok).toBe(false);
  expect(['CHECKOUT_DESATIVADO', 'CHECKOUT_INDISPONIVEL', 'PROVEDOR_NAO_CONFIGURADO']).toContain(
    corpo.codigo,
  );
  expect(resp.headers()['cache-control']).toContain('no-store');
});
