/* Teste ponta a ponta (T10): `npm run test:e2e`.
   Localmente, sobe o próprio `npm run dev` na porta 3000 e NUNCA reaproveita um servidor que já esteja nela (TEST-6:
   um servidor antigo pode estar com outro alvo). Se a porta estiver ocupada, o Playwright recusa: feche o servidor.
   No CI, o workflow sobe o `npm run start` antes e este config só o usa.
   Alvo (TEST-6, #90): lê as variáveis do Supabase como o `next dev` as veria e NUNCA roda contra a PRODUÇÃO (decisão do
   Alfredo, 08/12: sem o modo "produção, só leitura"). O CI aponta para a homologação e declara E2E_ALVO=homolog.
   Localmente, `npm run test:e2e:homolog`. */
import { defineConfig, devices } from '@playwright/test';
import { prepararAlvoE2E } from './scripts/alvo-supabase.mjs';

// Pelo `test:e2e:homolog` (E2E_HOMOLOG_TRAVADO=1) as travas do lançador já valeram; a conferência abaixo roda igual,
// e as variáveis da homologação no ambiente têm prioridade sobre o .env.local.
prepararAlvoE2E(process.cwd(), process.env);

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  // TEST-1: localmente 1 worker (com os padrões, ~8 workers atacavam um único `npm run dev` e o login do admin passava dos 5 s).
  // No CI (variável CI, definida pelo GitHub Actions) fica como estava: o padrão do Playwright, contra o build.
  workers: process.env.CI ? undefined : 1,
  reporter: [['list']],
  // CI-MIN (12/12, achado do piloto): sem dados do git no relatório. Por padrão, no CI o Playwright grava no JSON o commit
  // (autor, e-mail, mensagem, PR) e o DIFF inteiro; o artefato não pode levar isso. A sanitização remove de novo (2ª camada).
  captureGitInfo: { commit: false, diff: false },
  use: {
    baseURL: 'http://localhost:3000',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    // 17/11/2026: o Chromium headless do Linux (o do CI) arredonda cada glifo para cima (hinting) e mede o texto ~10% mais largo
    // que o Windows, o macOS e o Android dos clientes. Sem isto, o título "Guaraná Antarctica 1,5 L" quebra em 2 linhas só no CI.
    // Com a flag, as larguras ficam iguais às do Windows. Ignorada no Windows. Nenhuma tolerância ou asserção muda.
    launchOptions: { args: ['--font-render-hinting=none'] },
  },
  projects: [{ name: 'celular', use: { ...devices['Pixel 7'] } }],
  webServer: process.env.CI ? undefined : {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: false,   // TEST-6: nunca testar um servidor de origem desconhecida
    timeout: 120_000,
  },
});
