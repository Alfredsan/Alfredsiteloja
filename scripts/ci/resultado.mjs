#!/usr/bin/env node
/* CI-MIN (12/12): resultado final do job `ci`. Exige SUCESSO de todos os passos do caminho escolhido; pulado, falha ou
   cancelado nunca vira sucesso. Também confere que o SHA decidido é o SHA testado (o HEAD no fim do job).
   Uso no CI (passo final, if: always()): CAMINHO, SHA_DECIDIDO, PASSOS (toJSON(steps)) no ambiente. Sai com 1 se reprovar. */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const PASSOS_LEVE = ['caminho', 'npm_ci', 'alvo', 'conflito'];
export const PASSOS_COMPLETO = ['caminho', 'npm_ci', 'alvo', 'typecheck', 'unitarios', 'roteiros', 'build', 'chromium', 'site', 'e2e', 'test12'];

/** Decisão pura. passos = objeto do contexto `steps` ({ id: { outcome, conclusion } }). */
export function avaliar({ caminho, shaDecidido, shaFinal, passos }) {
  const erros = [];
  const exigidos = caminho === 'leve' ? PASSOS_LEVE : caminho === 'completo' ? PASSOS_COMPLETO : null;
  if (!exigidos) return { ok: false, erros: [`caminho inválido: ${JSON.stringify(caminho)}`] };
  if (!shaDecidido || shaDecidido !== shaFinal) erros.push('o SHA decidido não é o SHA testado');
  for (const id of exigidos) {
    const o = passos?.[id]?.outcome;
    if (o !== 'success') erros.push(`${id}: ${o ?? 'não rodou'}`);
  }
  return { ok: erros.length === 0, erros };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  let passos = {};
  try { passos = JSON.parse(process.env.PASSOS || '{}'); } catch { passos = null; }
  let shaFinal = '';
  try { shaFinal = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { /* fica vazio */ }
  const r = avaliar({ caminho: process.env.CAMINHO, shaDecidido: process.env.SHA_DECIDIDO, shaFinal, passos });
  if (r.ok) console.log(`resultado: SUCESSO no caminho ${process.env.CAMINHO} (sha ${shaFinal})`);
  else { console.log(`resultado: REPROVADO no caminho ${process.env.CAMINHO || '?'}:\n- ${r.erros.join('\n- ')}`); process.exit(1); }
}
