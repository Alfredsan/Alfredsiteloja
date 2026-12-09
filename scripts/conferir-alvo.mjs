#!/usr/bin/env node
/* #90 (decisões do Alfredo de 08/12): conferência do alvo do Supabase antes de comandos que não passam pela trava do
   `next dev` (camada 2).
     node scripts/conferir-alvo.mjs start → `prestart` do `npm run start`: a produção só com ALVO_LOCAL=producao e
                                            ALVO_LOCAL_REF igual ao ref (a Vercel não roda `npm run start`);
     node scripts/conferir-alvo.mjs ci    → etapa do CI: exige a HOMOLOGAÇÃO (o CI não roda contra a produção).
   Lê só os três nomes do Supabase (arquivos .env do modo production + ambiente). Nenhum valor é impresso. */
import { conferirAlvoCI, conferirAlvoStart, RecusaAlvo } from './alvo-supabase.mjs';

const modo = process.argv[2];
try {
  if (modo === 'start') conferirAlvoStart(process.cwd(), process.env);
  else if (modo === 'ci') { conferirAlvoCI(process.cwd(), process.env); console.log('Alvo do CI: homologação.'); }
  else throw new RecusaAlvo('uso: node scripts/conferir-alvo.mjs start|ci');
} catch (e) {
  if (!(e instanceof RecusaAlvo)) throw e;
  console.error(`\nRECUSADO: ${e.message}. Nada foi iniciado.\n`);
  process.exit(2);
}
