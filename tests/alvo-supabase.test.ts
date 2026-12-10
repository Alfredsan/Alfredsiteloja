/* TEST-6 / DEV-HOMOLOG (#90): travas do alvo do app local (next.config.mjs, camada 2), dos comandos com alvo no nome
   (scripts/dev-alvo.mjs, camada 3) e do E2E (playwright.config.ts, camada 4).
   Só valores FALSOS; nada conecta na rede e nenhum servidor sobe. O .env.local de verdade nunca é lido: o
   playwright.config roda num processo à parte, com a pasta atual numa pasta temporária com um .env.local falso. */
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from 'next/constants.js';
import {
  classificarAlvo, conferirAlvoCI, conferirAlvoDev, conferirAlvoStart, envSupabaseDe, envSupabaseDoDev, HOMOLOG_REF,
  prepararAlvoE2E, PROD_REF, RecusaAlvo, refDaUrl,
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

test('next.config: dev sem as variáveis do Supabase sobe e avisa, apontando para o dev:homolog (#90, 08/12)', () => {
  const aviso = mock.method(console, 'warn', () => {});
  try {
    assert.equal(montarConfig(PHASE_DEVELOPMENT_SERVER, {}).reactStrictMode, true);
    assert.equal(aviso.mock.callCount(), 1);
    assert.match(String(aviso.mock.calls[0].arguments[0]), /npm run dev:homolog/);
    montarConfig(PHASE_DEVELOPMENT_SERVER, homolog);
    montarConfig(PHASE_PRODUCTION_BUILD, {});
    assert.equal(aviso.mock.callCount(), 1);   // com a homologação, ou fora do dev, não avisa
  } finally { aviso.mock.restore(); }
});

test('CI: a mensagem de recusa delimita a garantia (URL de homologação; a chave só vale no projeto da URL)', () => {
  assert.throws(() => conferirAlvoCI(fs.mkdtempSync(path.join(os.tmpdir(), 'ci-')), {}),
    /garante URL de homologação; a chave só é aceita pelo projeto da URL/);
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

test('E2E: a produção sempre recusa, com ou sem E2E_ALVO, e não mexe no ambiente (08/12: sem modo só leitura)', () => {
  const dir = pastaFalsa([`NEXT_PUBLIC_SUPABASE_URL=${URL_P}`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${CHAVE}`]);
  const amb: Record<string, string | undefined> = { E2E_ADMIN_EMAIL: EMAIL, E2E_ADMIN_SENHA: SENHA };
  assert.match(recusa(() => prepararAlvoE2E(dir, amb)), /PRODUÇÃO/);
  assert.equal(amb.E2E_ADMIN_SENHA, SENHA);   // recusou antes de mexer em qualquer coisa
  recusa(() => prepararAlvoE2E(dir, { ...amb, E2E_ALVO: 'producao' }));   // o alvo antigo não existe mais
  recusa(() => prepararAlvoE2E(dir, { ...amb, E2E_ALVO: 'homolog' }));
  assert.ok(!('E2E_SO_LEITURA' in amb));
});

test('E2E: E2E_ALVO só aceita homolog e tem de bater com o alvo real', () => {
  const dir = pastaFalsa([`NEXT_PUBLIC_SUPABASE_URL=${URL_H}`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${CHAVE}`]);
  recusa(() => prepararAlvoE2E(dir, { E2E_ALVO: 'producao' }));
  recusa(() => prepararAlvoE2E(dir, { E2E_ALVO: 'outro' }));
  assert.deepEqual(prepararAlvoE2E(dir, { E2E_ALVO: 'homolog' }), { alvo: 'homologacao' });
  const amb: Record<string, string | undefined> = { E2E_ADMIN_EMAIL: EMAIL, E2E_ADMIN_SENHA: SENHA };
  assert.deepEqual(prepararAlvoE2E(dir, amb), { alvo: 'homologacao' });
  assert.equal(amb.E2E_ADMIN_SENHA, SENHA);   // na homologação o login continua
  const prodSoNoAmbiente = pastaFalsa([]);
  recusa(() => prepararAlvoE2E(prodSoNoAmbiente, { ...prod }));
  recusa(() => prepararAlvoE2E(pastaFalsa([]), { E2E_ALVO: 'homolog' }));   // CI sem as variáveis: recusa
});

test('start (prestart): lê os arquivos do modo production; a produção só com ALVO_LOCAL=producao e o ref', () => {
  const dir = pastaFalsa([`NEXT_PUBLIC_SUPABASE_URL=${URL_P}`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${CHAVE}`]);
  assert.match(recusa(() => conferirAlvoStart(dir, {})), /npm run start/);
  recusa(() => conferirAlvoStart(dir, { ALVO_LOCAL: 'producao' }));
  recusa(() => conferirAlvoStart(dir, { ALVO_LOCAL: 'producao', ALVO_LOCAL_REF: H }));
  assert.equal(conferirAlvoStart(dir, { ALVO_LOCAL: 'producao', ALVO_LOCAL_REF: P }), 'producao');
  assert.equal(conferirAlvoStart(pastaFalsa([]), { ...homolog }), 'homologacao');
  // .env.production.local vale no start (e não no dev); .env.development.local vale no dev (e não no start)
  const soProd = pastaFalsa([]);
  fs.writeFileSync(path.join(soProd, '.env.production.local'), `NEXT_PUBLIC_SUPABASE_URL=${URL_P}
`);
  fs.writeFileSync(path.join(soProd, '.env.development.local'), `NEXT_PUBLIC_SUPABASE_URL=${URL_H}
`);
  assert.equal(classificarAlvo(envSupabaseDe(soProd, {}, 'production')), 'producao');
  assert.equal(classificarAlvo(envSupabaseDoDev(soProd, {})), 'homologacao');
  recusa(() => conferirAlvoStart(soProd, {}));
  recusa(() => envSupabaseDe(soProd, {}, 'qualquer' as 'production'));
});

test('CI: só a homologação passa; produção, outro projeto ou variável ausente recusam', () => {
  const vazio = pastaFalsa([]);
  assert.equal(conferirAlvoCI(vazio, { ...homolog }), 'homologacao');
  assert.match(recusa(() => conferirAlvoCI(vazio, { ...prod })), /HOMOLOGAÇÃO/);
  recusa(() => conferirAlvoCI(vazio, {}));
  recusa(() => conferirAlvoCI(vazio, { NEXT_PUBLIC_SUPABASE_URL: 'https://outroprojeto.supabase.co' }));
  recusa(() => conferirAlvoCI(vazio, { ...homolog, NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON_P }));   // mistura = produção
});

test('CI: URL da homologação sem chave pública recusa (o app usaria o cardapio.json sem emitir a linha do TEST-12)', () => {
  const vazio = pastaFalsa([]);
  const msg = recusa(() => conferirAlvoCI(vazio, { NEXT_PUBLIC_SUPABASE_URL: URL_H }));
  assert.match(msg, /chave pública/);
  assert.ok(!msg.includes(URL_H));   // nenhum valor na mensagem
  recusa(() => conferirAlvoCI(vazio, { NEXT_PUBLIC_SUPABASE_URL: URL_H, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '   ' }));
});

test('conferir-alvo.mjs: recusa com saída 2 e sem valores; modo desconhecido recusa', () => {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined && !/SUPABASE|E2E_|ALVO/.test(k)) env[k] = v;
  const roda = (modo: string, extra: Record<string, string>) => spawnSync(process.execPath,
    [path.resolve('scripts/conferir-alvo.mjs'), modo], { cwd: pastaFalsa([]), env: { ...env, ...extra } as NodeJS.ProcessEnv, encoding: 'utf8' });
  const s = roda('start', prod);
  assert.equal(s.status, 2);
  semValores(`${s.stdout}${s.stderr}`);
  assert.equal(roda('start', homolog).status, 0);
  assert.equal(roda('ci', prod).status, 2);
  const ok = roda('ci', homolog);
  assert.equal(ok.status, 0);
  semValores(`${ok.stdout}${ok.stderr}`);
  assert.equal(roda('outro', homolog).status, 2);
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

test('playwright.config: recusa a produção, com ou sem E2E_ALVO, sem mostrar valor', () => {
  const dir = pastaFalsa([`NEXT_PUBLIC_SUPABASE_URL=${URL_P}`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${CHAVE}`]);
  for (const extra of [{}, { E2E_ALVO: 'producao' }, { E2E_ALVO: 'homolog' }] as Record<string, string>[]) {
    const { status, saida, res } = carregarConfig(dir, { ...extra, E2E_ADMIN_EMAIL: EMAIL, E2E_ADMIN_SENHA: SENHA });
    assert.notEqual(status, 0);
    assert.equal(res, null);
    assert.match(saida, /PRODUÇÃO|E2E_ALVO/);
  }
});

test('playwright.config: homologação mantém o login; no CI quem sobe o servidor é o workflow', () => {
  const dir = pastaFalsa([`NEXT_PUBLIC_SUPABASE_URL=${URL_H}`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${CHAVE}`]);
  const local = carregarConfig(dir, { E2E_ADMIN_EMAIL: EMAIL, E2E_ADMIN_SENHA: SENHA });
  assert.equal(local.status, 0);
  assert.equal(local.res.so, null);
  assert.equal(local.res.senha, true);
  assert.equal(local.res.ws.reuseExistingServer, false);
  const ci = carregarConfig(dir, { CI: 'true', E2E_ALVO: 'homolog' });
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
