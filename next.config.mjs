import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';
import { AVISO_SEM_SUPABASE, conferirAlvoDev, RecusaAlvo } from './scripts/alvo-supabase.mjs';

/** Config por fase. Exportada para os testes (tests/alvo-supabase.test.ts); o Next usa o default abaixo. */
export function montarConfig(phase, env = process.env) {
  // TEST-6 (#90), camada 2: o `next dev` não sobe contra a produção, venha de onde vier (npm, npx, Playwright,
  // extensão do editor). O Next já carregou o .env.local no process.env antes de ler este arquivo.
  // Exceção: `npm run dev:producao` (ALVO_LOCAL=producao com o ref digitado). O build e o start não passam por aqui.
  // Sem as variáveis do Supabase, o dev sobe com o cardapio.json e avisa (não bloqueia; ver AVISO_SEM_SUPABASE).
  if (phase === PHASE_DEVELOPMENT_SERVER && conferirAlvoDev(env) === 'sem_url') console.warn(AVISO_SEM_SUPABASE);

  /** @type {import('next').NextConfig} */
  return {
    reactStrictMode: true,
    // TEST-4: o E2E da homologação (scripts/e2e-homolog.mjs) compila numa pasta própria, limpa a cada rodada, para a
    // conferência do ref ler só o que foi compilado com as variáveis da homologação.
    // DEV-HOMOLOG: o `npm run dev:homolog` também compila à parte, para nunca misturar com o .next da produção.
    // Fora deles, nada muda (.next).
    ...(env.E2E_HOMOLOG_TRAVADO === '1' ? { distDir: '.next-homolog' }
      : env.ALVO_LOCAL === 'homolog' ? { distDir: '.next-dev-homolog' } : {}),
  };
}

export default function config(phase) {
  try {
    return montarConfig(phase);
  } catch (e) {
    if (e instanceof RecusaAlvo) {
      console.error(`\nRECUSADO: ${e.message}. O servidor não subiu.\n`);
      process.exit(2);
    }
    throw e;
  }
}
