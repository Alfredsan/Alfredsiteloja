/* TEST-6 / DEV-HOMOLOG (#90): travas do alvo do app local (next.config.mjs, camada 2), dos comandos com alvo no nome
   (scripts/dev-alvo.mjs, camada 3) e do E2E (playwright.config.ts, camada 4).
   Só valores FALSOS; nada conecta na rede e nenhum servidor sobe. O .env.local de verdade nunca é lido: o
   playwright.config roda num processo à parte, com a pasta atual numa pasta temporária com um .env.local falso. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from 'next/constants.js';
import {
  classificarAlvo, conferirAlvoDev, envSupabaseDoDev, HOMOLOG_REF, prepararAlvoE2E, PROD_REF, RecusaAlvo, refDaUrl,
} from '../scripts/alvo-supabase.mjs';
import { montarConfig } from '../next.config.mjs';

const P = 'rlwmeirtxlocznbpfvff';
const H = 'lyxlfhoajxqsdxodlqph';
const URL_P = `https://${P}.supabase.co`;
const URL_H = `https://${H}.supabase.co`;
const CHAVE = 'sb_publishable_FALSAchave123';
const jwt = (payload: object) => ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify(payload)).toString('base64url'), 'assinaturaFALSA'].join('.');
const ANON_P = jwt({ role: 'anon', ref: P });
const EMAIL = 'admin-falso@exemplo.test';
const SENHA = 'SenhaFalsa#123-nao-vazar';
const NAO_PODE_VAZAR = [URL_P, URL_H, CHAVE, ANON_P, EMAIL, SENHA];

const prod = { NEXT_PUBLIC_SUPABASE_URL: URL_P, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: CHAVE };
const homolog = { NEXT_PUBLIC_SUPABASE_URL: URL_H, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: CHAVE };

const semValores = (texto: string) => { for (const v of NAO_PODE_VAZAR) assert.ok(!texto.includes(v), 'um valor apareceu na saída'); };
const recusa = (fn: () => unknown) => {
  let erro: unknown;
  try { fn(); } catch (e) { erro = e; }
  assert.ok(erro instanceof RecusaAlvo, 'esperava uma recusa');
  semValores((erro as Error).message);
  return (erro as Error).message;
};

test('refs: fonte única, iguais aos fixados', () => {
  assert.equal(PROD_REF, P);
  assert.equal(HOMOLOG_REF, H);
  assert.equal(refDaUrl(URL_H), H);
  assert.equal(refDaUrl('http://127.0.0.1:54321'), null);
  assert.equal(refDaUrl('não é url'), null);
});

test('classificarAlvo: produção, homologação, mistura de projetos, outro e sem URL', () => {
  assert.equal(classificarAlvo(prod), 'producao');
  assert.equal(classificarAlvo(homolog), 'homologacao');
  // a ANON_KEY (reserva) da produção com a URL da homologação: vale como produção
  assert.equal(classificarAlvo({ NEXT_PUBLIC_SUPABASE_URL: URL_H, NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON_P }), 'producao');
  assert.equal(classificarAlvo({ NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321' }), 'outro');
  assert.equal(classificarAlvo({}), 'sem_url');
});

test('camada 2: next dev contra a produção recusa, sem mostrar valor', () => {
  const msg = recusa(() => conferirAlvoDev(prod));
  assert.match(msg, /PRODUÇÃO/);
  assert.match(msg, /dev:producao/);
});

test('camada 2: ALVO_LOCAL=producao sem o ref digitado recusa; com o ref passa', () => {
  recusa(() => conferirAlvoDev({ ...prod, ALVO_LOCAL: 'producao' }));
  recusa(() => conferirAlvoDev({ ...prod, ALVO_LOCAL: 'producao', ALVO_LOCAL_REF: H }));
  assert.equal(conferirAlvoDev({ ...prod, ALVO_LOCAL: 'producao', ALVO_LOCAL_REF: P }), 'producao');
});

test('camada 2: alvo pedido e alvo real têm de bater', () => {
  recusa(() => conferirAlvoDev({ ...homolog, ALVO_LOCAL: 'producao', ALVO_LOCAL_REF: P }));
  recusa(() => conferirAlvoDev({ ...prod, ALVO_LOCAL: 'homolog' }));
  recusa(() => conferirAlvoDev({ NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321', ALVO_LOCAL: 'homolog' }));
  recusa(() => conferirAlvoDev({ ...homolog, ALVO_LOCAL: 'qualquer' }));
  assert.equal(conferirAlvoDev({ ...homolog, ALVO_LOCAL: 'homolog' }), 'homologacao');
  assert.equal(conferirAlvoDev(homolog), 'homologacao');
  assert.equal(conferirAlvoDev({}), 'sem_url');   // sem Supabase o app usa o cardapio.json
});

test('next.config: recusa a produção só no next dev; build e start passam', () => {
  recusa(() => montarConfig(PHASE_DEVELOPMENT_SERVER, prod));
  assert.equal(montarConfig(PHASE_PRODUCTION_BUILD, prod).reactStrictMode, true);
  assert.equal(montarConfig(PHASE_PRODUCTION_SERVER, prod).reactStrictMode, true);
  assert.equal(montarConfig(PHASE_DEVELOPMENT_SERVER, { ...prod, ALVO_LOCAL: 'producao', ALVO_LOCAL_REF: P }).distDir, undefined);
});

test('next.config: pastas de compilação separadas (E2E da homologação e dev:homolog)', () => {
  assert.equal(montarConfig(PHASE_DEVELOPMENT_SERVER, homolog).distDir, undefined);
  assert.equal(montarConfig(PHASE_DEVELOPMENT_SERVER, { ...homolog, E2E_HOMOLOG_TRAVADO: '1' }).distDir, '.next-homolog');
  assert.equal(montarConfig(PHASE_DEVELOPMENT_SERVER, { ...homolog, ALVO_LOCAL: 'homolog' }).distDir, '.next-dev-homolog');
});

const pastaFalsa = (linhas: string[]) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alvo-'));
  fs.writeFileSync(path.join(dir, '.env.local'), [...linhas, 'OUTRA_COISA=segredo-que-nao-e-lido', ''].join('\n'));
  return dir;
};

test('E2E: lê as variáveis como o next dev (arquivo + ambiente por cima) e só os três nomes do Supabase', () => {
  const dir = pastaFalsa([`NEXT_PUBLIC_SUPABASE_URL=${URL_P}`, `NEXT_PUBLIC_SUPABASE_ANON_KEY=${ANON_P}`]);
  const lido = envSupabaseDoDev(dir, {});
  assert.deepEqual(Object.keys(lido).sort(), ['NEXT_PUBLIC_SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_URL']);
  // o ambiente tem prioridade (como no Next), mas a ANON_KEY da produção continua no arquivo: segue produção
  assert.equal(classificarAlvo(envSupabaseDoDev(dir, { NEXT_PUBLIC_SUPABASE_URL: URL_H })), 'producao');
  const tudoH = { NEXT_PUBLIC_SUPABASE_URL: URL_H, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: CHAVE, NEXT_PUBLIC_SUPABASE_ANON_KEY: CHAVE };
  assert.equal(classificarAlvo(envSupabaseDoDev(dir, tudoH)), 'homologacao');
});

test('E2E: produção sem E2E_ALVO recusa; com E2E_ALVO=producao fica só de leitura e sem o login do admin', () => {
  const dir = pastaFalsa([`NEXT_PUBLIC_SUPABASE_URL=${URL_P}`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${CHAVE}`]);
  const amb: Record<string, string | undefined> = { E2E_ADMIN_EMAIL: EMAIL, E2E_ADMIN_SENHA: SENHA };
  recusa(() => prepararAlvoE2E(dir, amb));
  assert.equal(amb.E2E_ADMIN_SENHA, SENHA);   // recusou antes de mexer em qualquer coisa
  amb.E2E_ALVO = 'producao';
  assert.deepEqual(prepararAlvoE2E(dir, amb), { alvo: 'producao', soLeitura: true });
  assert.ok(!('E2E_ADMIN_EMAIL' in amb) && !('E2E_ADMIN_SENHA' in amb));
  assert.equal(amb.E2E_SO_LEITURA, '1');
});

test('E2E: E2E_ALVO tem de bater com o alvo real', () => {
  const dir = pastaFalsa([`NEXT_PUBLIC_SUPABASE_URL=${URL_H}`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${CHAVE}`]);
  recusa(() => prepararAlvoE2E(dir, { E2E_ALVO: 'producao' }));
  recusa(() => prepararAlvoE2E(dir, { E2E_ALVO: 'outro' }));
  assert.deepEqual(prepararAlvoE2E(dir, { E2E_ALVO: 'homolog' }), { alvo: 'homologacao', soLeitura: false });
  const amb: Record<string, string | undefined> = { E2E_ADMIN_EMAIL: EMAIL, E2E_ADMIN_SENHA: SENHA };
  assert.deepEqual(prepararAlvoE2E(dir, amb), { alvo: 'homologacao', soLeitura: false });
  assert.equal(amb.E2E_ADMIN_SENHA, SENHA);   // na homologação o login continua
  const prodSoNoAmbiente = pastaFalsa([]);
  recusa(() => prepararAlvoE2E(prodSoNoAmbiente, { ...prod }));
});

/* playwright.config.ts de verdade, num processo à parte com a pasta atual na pasta falsa. */
const TSX = pathToFileURL(path.resolve('node_modules/tsx/dist/loader.mjs')).href;   // o --import roda fora da raiz
const CONFIG = pathToFileURL(path.resolve('playwright.config.ts')).href;
function carregarConfig(dir: string, extra: Record<string, string>) {
  const codigo = `import(${JSON.stringify(CONFIG)}).then((m) => { const c = m.default.default ?? m.default; ` +
    'console.log("RESULTADO=" + JSON.stringify({ ws: c.webServer ?? null, so: process.env.E2E_SO_LEITURA ?? null, ' +
    'senha: "E2E_ADMIN_SENHA" in process.env })); });';
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined && !/SUPABASE|E2E_|^CI$|ALVO/.test(k)) env[k] = v;
  const r = spawnSync(process.execPath, ['--import', TSX, '-e', codigo], { cwd: dir, env: { ...env, ...extra } as NodeJS.ProcessEnv, encoding: 'utf8' });
  const saida = `${r.stdout}\n${r.stderr}`;
  semValores(saida);
  const linha = r.stdout.split('\n').find((l) => l.startsWith('RESULTADO='));
  return { status: r.status, saida, res: linha ? JSON.parse(linha.slice('RESULTADO='.length)) : null };
}

test('playwright.config: recusa a produção sem E2E_ALVO, sem mostrar valor', () => {
  const dir = pastaFalsa([`NEXT_PUBLIC_SUPABASE_URL=${URL_P}`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${CHAVE}`]);
  const { status, saida, res } = carregarConfig(dir, { E2E_ADMIN_EMAIL: EMAIL, E2E_ADMIN_SENHA: SENHA });
  assert.notEqual(status, 0);
  assert.equal(res, null);
  assert.match(saida, /PRODUÇÃO/);
});

test('playwright.config: E2E_ALVO=producao apaga o login e nunca reaproveita servidor', () => {
  const dir = pastaFalsa([`NEXT_PUBLIC_SUPABASE_URL=${URL_P}`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${CHAVE}`]);
  const { status, res } = carregarConfig(dir, { E2E_ALVO: 'producao', E2E_ADMIN_EMAIL: EMAIL, E2E_ADMIN_SENHA: SENHA });
  assert.equal(status, 0);
  assert.equal(res.so, '1');
  assert.equal(res.senha, false);
  assert.equal(res.ws.reuseExistingServer, false);
  assert.equal(res.ws.command, 'npm run dev');
});

test('playwright.config: homologação mantém o login; no CI quem sobe o servidor é o workflow', () => {
  const dir = pastaFalsa([`NEXT_PUBLIC_SUPABASE_URL=${URL_H}`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${CHAVE}`]);
  const local = carregarConfig(dir, { E2E_ADMIN_EMAIL: EMAIL, E2E_ADMIN_SENHA: SENHA });
  assert.equal(local.status, 0);
  assert.equal(local.res.so, null);
  assert.equal(local.res.senha, true);
  assert.equal(local.res.ws.reuseExistingServer, false);
  const ci = carregarConfig(dir, { CI: 'true' });
  assert.equal(ci.status, 0);
  assert.equal(ci.res.ws, null);
});

test('dev:producao sem terminal recusa sem subir nada; modo desconhecido recusa', () => {
  const r = spawnSync(process.execPath, ['scripts/dev-alvo.mjs', 'producao'], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /RECUSADO: dev:producao precisa de um terminal/);
  const u = spawnSync(process.execPath, ['scripts/dev-alvo.mjs', 'qualquer'], { encoding: 'utf8' });
  assert.equal(u.status, 2);
});
