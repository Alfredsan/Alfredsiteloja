/* TEST-6 / DEV-HOMOLOG (#90): para qual projeto do Supabase o app local e o E2E estão apontados.
   Fonte única dos refs (o scripts/e2e-homolog.mjs reexporta daqui). Usado por:
   - next.config.mjs (camada 2): o `next dev` não sobe contra a produção, salvo pelo `npm run dev:producao`;
   - playwright.config.ts (camada 4): o `test:e2e` NUNCA roda contra a produção (decisão do Alfredo, 08/12: o alvo
     E2E_ALVO=producao saiu; o CI aponta para a homologação);
   - scripts/dev-alvo.mjs (camada 3): `dev:homolog` e `dev:producao`;
   - scripts/conferir-alvo.mjs: `npm run start` (prestart) com a mesma regra do `next dev`, e a etapa do CI que exige
     a homologação.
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

/* Arquivos .env que o Next carrega, do menor ao maior em prioridade, por modo (`next dev` = development;
   `next build` e `next start` = production). */
const ARQUIVOS_ENV = {
  development: ['.env', '.env.development', '.env.local', '.env.development.local'],
  production: ['.env', '.env.production', '.env.local', '.env.production.local'],
};

/** As três variáveis do Supabase como o Next as vê no modo dado: arquivos .env da pasta (na ordem de prioridade do
    Next) e, por cima, o ambiente do processo. Lê só esses três nomes; os outros valores dos arquivos são descartados. */
export function envSupabaseDe(raiz, ambiente, modo = 'development') {
  const arquivos = ARQUIVOS_ENV[modo];
  if (!arquivos) throw new RecusaAlvo('modo desconhecido (só development ou production)');
  const efetivo = {};
  for (const arq of arquivos) {
    const caminho = path.join(raiz, arq);
    if (!fs.existsSync(caminho)) continue;
    let lido;
    try { lido = parseEnv(fs.readFileSync(caminho, 'utf8')); } catch { throw new RecusaAlvo(`não deu para ler ${arq}`); }
    for (const n of NOMES) if (Object.hasOwn(lido, n)) efetivo[n] = lido[n];
  }
  for (const n of NOMES) if (ambiente[n] !== undefined) efetivo[n] = ambiente[n];
  return efetivo;
}

/** Como o `next dev` vê as variáveis (usado pela camada 4). */
export function envSupabaseDoDev(raiz, ambiente) { return envSupabaseDe(raiz, ambiente, 'development'); }

/** `npm run start` (prestart, #90): a mesma regra do `next dev` (camada 2), com as variáveis como o `next start` as vê.
    A produção só com ALVO_LOCAL=producao e ALVO_LOCAL_REF igual ao ref. Não vale para a Vercel (ela não roda
    `npm run start`) nem para o `npx next start` direto (documentado em docs/testes/alvo-local-e-login.md). */
export function conferirAlvoStart(raiz, ambiente) {
  const alvo = classificarAlvo(envSupabaseDe(raiz, ambiente, 'production'));
  if (alvo !== 'producao') return alvo;
  if (ambiente.ALVO_LOCAL === 'producao' && ambiente.ALVO_LOCAL_REF === PROD_REF) return alvo;
  throw new RecusaAlvo('`npm run start` apontado para a PRODUÇÃO. Para testar, use a homologação; se for de propósito, ' +
    'defina ALVO_LOCAL=producao e ALVO_LOCAL_REF com o ref da produção');
}

/** Aviso do `next dev` sem as variáveis do Supabase (#90, 08/12): o app sobe com o cardapio.json, sem banco. Não
    bloqueia, porque o `npm run test:e2e` local e o trabalho visual sobem o `npm run dev` assim. */
export const AVISO_SEM_SUPABASE = '[alvo] Sem NEXT_PUBLIC_SUPABASE_URL: o app local usa o cardápio salvo ' +
  '(cardapio.json), sem banco. Para falar com a homologação, use `npm run dev:homolog`.';

/** Etapa do CI (#90, decisão do Alfredo de 08/12): o CI só roda contra a homologação. Exige o alvo exato.
    Limite da garantia: confere a URL (o ref do host). A chave não é vinculada aqui; o Supabase só aceita a chave do
    projeto da URL, então uma chave de outro projeto falha nas chamadas, não nesta etapa. */
export function conferirAlvoCI(raiz, ambiente) {
  const env = envSupabaseDe(raiz, ambiente, 'production');
  const alvo = classificarAlvo(env);
  if (alvo !== 'homologacao') {
    throw new RecusaAlvo(`o CI tem de apontar para a HOMOLOGAÇÃO (alvo lido: ${alvo}). Confira as variáveis do ` +
      'repositório HOMOLOG_SUPABASE_URL e HOMOLOG_SUPABASE_PUBLISHABLE_KEY. Esta etapa garante URL de homologação; a chave só é aceita pelo projeto da URL');
  }
  /* TEST-12 (parecer do ChatGPT, 10/12): sem chave pública o app usa o cardapio.json SEM emitir a linha do fallback
     (src/lib/supabase/env.ts devolve null e dados.ts nem tenta o banco), e o passo TEST-12 não teria o que achar. Então o
     CI exige também uma chave pública não vazia. Só a presença: o valor não é lido nem impresso aqui. */
  const temChave = [env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, env.NEXT_PUBLIC_SUPABASE_ANON_KEY]
    .some((v) => String(v ?? '').trim() !== '');
  if (!temChave) {
    throw new RecusaAlvo('o CI tem a URL da homologação, mas nenhuma chave pública (NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY). ' +
      'Sem ela o app usaria o cardapio.json sem avisar. Confira a variável do repositório HOMOLOG_SUPABASE_PUBLISHABLE_KEY');
  }
  return alvo;
}

/** Camada 4: confere o alvo do `test:e2e`. A produção é sempre recusada (decisão do Alfredo, 08/12: sem o modo
    "produção, só leitura"; o CI aponta para a homologação). E2E_ALVO é opcional e só aceita "homolog"; se vier, o alvo
    tem de ser a homologação (o CI declara E2E_ALVO=homolog). */
export function prepararAlvoE2E(raiz, ambiente) {
  const alvo = classificarAlvo(envSupabaseDoDev(raiz, ambiente));
  const pedido = ambiente.E2E_ALVO || '';
  if (pedido && pedido !== 'homolog') throw new RecusaAlvo('E2E_ALVO só aceita "homolog" (o E2E nunca roda contra a produção)');
  if (alvo === 'producao') {
    throw new RecusaAlvo('o E2E está apontado para a PRODUÇÃO, e o E2E nunca roda contra ela. ' +
      'Use `npm run test:e2e:homolog`');
  }
  if (pedido === 'homolog' && alvo !== 'homologacao') throw new RecusaAlvo('E2E_ALVO=homolog, mas o alvo não é a homologação');
  return { alvo };
}
