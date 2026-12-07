/* TEST-6 / DEV-HOMOLOG (#90): para qual projeto do Supabase o app local e o E2E estão apontados.
   Fonte única dos refs (o scripts/e2e-homolog.mjs reexporta daqui). Usado por:
   - next.config.mjs (camada 2): o `next dev` não sobe contra a produção, salvo pelo `npm run dev:producao`;
   - playwright.config.ts (camada 4): o `test:e2e` só roda contra a produção com E2E_ALVO=producao, e aí só leitura;
   - scripts/dev-alvo.mjs (camada 3): `dev:homolog` e `dev:producao`.
   Nenhuma mensagem leva valor de variável (URL inteira, chave): só nomes e o tipo do alvo. */
import fs from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';

export const PROD_REF = 'rlwmeirtxlocznbpfvff';
export const HOMOLOG_REF = 'lyxlfhoajxqsdxodlqph';

const NOMES = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'];

export class RecusaAlvo extends Error {
  constructor(motivo) { super(motivo); this.name = 'RecusaAlvo'; }
}

/** Ref do projeto pela URL (https://<ref>.supabase.co), ou null se não for um host do Supabase. */
export function refDaUrl(url) {
  try {
    const m = new URL(String(url ?? '')).hostname.match(/^([a-z0-9]+)\.supabase\.co$/);
    return m ? m[1] : null;
  } catch { return null; }
}

/** Ref dentro de uma chave JWT antiga (anon), ou null (sb_publishable_… não traz o ref). */
function refDoJwt(chave) {
  const partes = String(chave ?? '').split('.');
  if (partes.length !== 3) return null;
  try { return JSON.parse(Buffer.from(partes[1], 'base64url').toString('utf8')).ref ?? null; } catch { return null; }
}

/** 'producao' | 'homologacao' | 'outro' | 'sem_url'. Qualquer sinal da produção (URL, ref do JWT, ou o ref escrito
    em qualquer uma das três variáveis) vale como produção: pega a mistura URL da homologação + ANON_KEY da produção. */
export function classificarAlvo(env) {
  const valores = NOMES.map((n) => String(env[n] ?? '').toLowerCase());
  const refs = [refDaUrl(env.NEXT_PUBLIC_SUPABASE_URL), refDoJwt(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
    refDoJwt(env.NEXT_PUBLIC_SUPABASE_ANON_KEY)];
  if (refs.includes(PROD_REF) || valores.some((v) => v.includes(PROD_REF))) return 'producao';
  if (!env.NEXT_PUBLIC_SUPABASE_URL) return 'sem_url';
  return refDaUrl(env.NEXT_PUBLIC_SUPABASE_URL) === HOMOLOG_REF ? 'homologacao' : 'outro';
}

/** Camada 2: confere o alvo do `next dev`. Devolve o alvo ou lança RecusaAlvo. */
export function conferirAlvoDev(env) {
  const alvo = classificarAlvo(env);
  const pedido = env.ALVO_LOCAL || '';
  if (pedido && !['producao', 'homolog'].includes(pedido)) {
    throw new RecusaAlvo('ALVO_LOCAL só aceita "producao" ou "homolog"');
  }
  if (alvo === 'producao') {
    if (pedido !== 'producao' || env.ALVO_LOCAL_REF !== PROD_REF) {
      throw new RecusaAlvo('app local apontado para a PRODUÇÃO. Use `npm run dev:homolog`; ' +
        'se for de propósito, `npm run dev:producao` (pede a confirmação do ref)');
    }
    return alvo;
  }
  if (pedido === 'producao') throw new RecusaAlvo('ALVO_LOCAL=producao, mas as variáveis do Supabase não apontam para a produção');
  if (pedido === 'homolog' && alvo !== 'homologacao') {
    throw new RecusaAlvo('ALVO_LOCAL=homolog, mas as variáveis do Supabase não apontam para a homologação');
  }
  return alvo;
}

/** As três variáveis do Supabase como o `next dev` as vê: arquivos .env da pasta (na ordem de prioridade do Next) e,
    por cima, o ambiente do processo. Lê só esses três nomes; os outros valores dos arquivos são descartados. */
export function envSupabaseDoDev(raiz, ambiente) {
  const efetivo = {};
  for (const arq of ['.env', '.env.development', '.env.local', '.env.development.local']) {   // do menor ao maior
    const caminho = path.join(raiz, arq);
    if (!fs.existsSync(caminho)) continue;
    let lido;
    try { lido = parseEnv(fs.readFileSync(caminho, 'utf8')); } catch { throw new RecusaAlvo(`não deu para ler ${arq}`); }
    for (const n of NOMES) if (Object.hasOwn(lido, n)) efetivo[n] = lido[n];
  }
  for (const n of NOMES) if (ambiente[n] !== undefined) efetivo[n] = ambiente[n];
  return efetivo;
}

/** Camada 4: confere o alvo do `test:e2e`. Com a produção, exige E2E_ALVO=producao e deixa o ambiente só de leitura:
    apaga E2E_ADMIN_EMAIL/E2E_ADMIN_SENHA e marca E2E_SO_LEITURA=1 (os testes que fazem login são pulados).
    Altera `ambiente` (o process.env do Playwright, herdado pelos workers). */
export function prepararAlvoE2E(raiz, ambiente) {
  const alvo = classificarAlvo(envSupabaseDoDev(raiz, ambiente));
  const pedido = ambiente.E2E_ALVO || '';
  if (pedido && !['producao', 'homolog'].includes(pedido)) throw new RecusaAlvo('E2E_ALVO só aceita "producao" ou "homolog"');
  if (alvo === 'producao' && pedido !== 'producao') {
    throw new RecusaAlvo('o E2E está apontado para a PRODUÇÃO. Use `npm run test:e2e:homolog`; ' +
      'se for de propósito (só leitura, sem login), defina E2E_ALVO=producao');
  }
  if (pedido === 'producao' && alvo !== 'producao') throw new RecusaAlvo('E2E_ALVO=producao, mas o alvo não é a produção');
  if (pedido === 'homolog' && alvo !== 'homologacao') throw new RecusaAlvo('E2E_ALVO=homolog, mas o alvo não é a homologação');
  const soLeitura = alvo === 'producao';
  if (soLeitura) {
    delete ambiente.E2E_ADMIN_EMAIL;
    delete ambiente.E2E_ADMIN_SENHA;
    ambiente.E2E_SO_LEITURA = '1';
  }
  return { alvo, soLeitura };
}
