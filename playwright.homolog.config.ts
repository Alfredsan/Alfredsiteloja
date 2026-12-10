/* TEST-4: E2E contra a HOMOLOGAÇÃO, porta 3100. Só pelo `npm run test:e2e:homolog` (scripts/e2e-homolog.mjs), que
   lê as variáveis do KeePassXC, confere as travas e passa tudo no ambiente. Rodado direto, este arquivo recusa. */
import { defineConfig } from '@playwright/test';
import base from './playwright.config';

if (process.env.E2E_HOMOLOG_TRAVADO !== '1') {
  throw new Error('playwright.homolog.config.ts só roda pelo npm run test:e2e:homolog (scripts/e2e-homolog.mjs)');
}

export default defineConfig({
  ...base,
  outputDir: './test-results/homolog',
  // Depois que o servidor sobe e antes dos testes: confere o ref no código servido e no compilado (tests/e2e-homolog).
  globalSetup: './tests/e2e-homolog/conferir-ref.ts',
  use: { ...base.use, baseURL: 'http://localhost:3100' },
  webServer: {
    command: 'node node_modules/next/dist/bin/next dev -p 3100',
    url: 'http://localhost:3100',
    reuseExistingServer: false,   // nunca: um servidor antigo na 3100 pode estar com o .env.local (produção)
    timeout: 180_000,
    stdout: 'pipe',               // TEST-12: a saída do servidor entra na rodada (o lançador procura a linha do fallback)
    stderr: 'pipe',
  },
});
