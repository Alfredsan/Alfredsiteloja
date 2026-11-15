/* Teste ponta a ponta (T10): `npm run test:e2e`.
   Usa o site rodando em localhost:3000; se não houver, sobe o `npm run dev`. */
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  // TEST-1: localmente 1 worker (com os padrões, ~8 workers atacavam um único `npm run dev` e o login do admin passava dos 5 s).
  // No CI (variável CI, definida pelo GitHub Actions) fica como estava: o padrão do Playwright, contra o build.
  workers: process.env.CI ? undefined : 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:3000',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'celular', use: { ...devices['Pixel 7'] } }],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
