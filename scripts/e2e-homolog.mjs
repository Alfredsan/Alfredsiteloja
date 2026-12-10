#!/usr/bin/env node
/* =====================================================================================================================
   TEST-4: E2E contra a HOMOLOGAÇÃO (`npm run test:e2e:homolog`), porta 3100. Único caminho para esse E2E.
   As variáveis vêm do KeePassXC (campo Notes de uma entrada, lido em memória pelo keepassxc-cli; a senha mestra é pedida
   no terminal), como no run-homolog.mjs do Alfredo (04/12), mas SEM arquivo .env em disco.

   Travas (todas antes de subir servidor ou navegador; recusa = sai com 2 e nada roda):
     - Notes só pode ter estas chaves: HOMOLOG_REF, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
       NEXT_PUBLIC_SUPABASE_ANON_KEY, E2E_ADMIN_EMAIL, E2E_ADMIN_SENHA. Qualquer outra (service role, URL de banco, ...)
       recusa: use uma entrada só para o E2E;
     - HOMOLOG_REF tem de ser exatamente o ref da homologação (e nunca o da produção);
     - o ref da produção não pode aparecer em NENHUM valor (nem das Notes, nem do ambiente que vai para o servidor);
     - a URL tem de ser exatamente https://<HOMOLOG_REF>.supabase.co (sem usuário, porta, caminho ou consulta);
     - a chave tem de ser pública: sb_publishable_… ou JWT com role=anon e ref da homologação;
     - a homologação tem de aceitar a chave: GET /auth/v1/settings com ela responde 200 no formato do Auth (antes de
       subir o servidor; 401 = chave de outro projeto ou inválida);
     - a porta 3100 tem de estar livre (não reaproveita servidor: um `next dev` antigo poderia estar na produção).
   O servidor recebe as variáveis no ambiente do processo. O Next não troca variável já definida pelo .env.local, e as
   outras chaves do .env.local (as da produção) vão vazias, para o Next não carregá-las.
   Nenhum valor é impresso: só nomes de chaves. Depois, o playwright.homolog.config.ts confere o ref no código servido.

   Uso:  npm run test:e2e:homolog [-- <argumentos do playwright>]
         node scripts/e2e-homolog.mjs --so-travas      → confere tudo e para (não sobe nada); usado pelo teste.
   Ambiente (opcional): E2E_HOMOLOG_KDBX (padrão D:\Senhas.kdbx), E2E_HOMOLOG_ENTRADA (padrão "Supabase Homologação"),
   E2E_HOMOLOG_CLI (padrão o keepassxc-cli do KeePassXC; um .mjs roda com o node: só para o teste, com Notes falsas).
   Teste das travas: tests/e2e-homolog-travas.test.ts (npm test).
   TEST-8: antes e depois da rodada, avisa (sem abrir nem apagar) se há trace.zip de teste que digita a senha do admin.
   TEST-12: a saída da rodada (Playwright + servidor) é gravada, filtrada (valores das Notes e qualquer coisa com cara de
   chave viram <redigido>), em test-results/homolog/servidor-rodada.log; se aparecer a linha do fallback do cardápio
   ("[cardápio] Supabase indisponível"), a rodada sai com 1, mesmo com os testes verdes (scripts/saida-servidor.mjs).
   SEG-03, fatia 2 (10/12): depois das travas acima e antes de subir o servidor, a rodada EXIGE e CONSOME a ficha da
   `supabase-alvo.sh homolog deriva --para-e2e` (scripts/ficha-e2e.mjs: uso único, 30 minutos, mesmo commit = origin/main,
   árvore limpa, mesma referência, linha do registro com resultado=nenhuma). Sem ficha válida, recusa com 2. O
   --so-travas NÃO consome ficha (não sobe nada). Trava de procedimento, não de segurança (a ficha é um arquivo local).
   ===================================================================================================================== */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { HOMOLOG_REF, PROD_REF } from './alvo-supabase.mjs';   // fonte única dos refs (TEST-6, #90)
import { ARQUIVO_RODADA, LINHA_FALLBACK, vigiarProcesso } from './saida-servidor.mjs';   // TEST-12
import { caminhoRegistro, exigirFicha, RecusaFicha } from './ficha-e2e.mjs';
export { HOMOLOG_REF, PROD_REF };
export const PORTA = 3100;
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PERMITIDAS = ['HOMOLOG_REF', 'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'E2E_ADMIN_EMAIL', 'E2E_ADMIN_SENHA'];
// Do ambiente herdado, não passam para o servidor nem para o Playwright (o que for das Notes entra depois, conferido).
const HERDADA_PROIBIDA = /SUPABASE|DB_URL|DATABASE|^PG|SERVICE_ROLE|SECRET|TOKEN|PASSWORD|SENHA|_KEY$|^PROD_|^HOMOLOG_|^E2E_ADMIN/i;

export class Recusa extends Error {}
const recusa = (motivo) => { throw new Recusa(motivo); };

export function lerNotas(texto) {
  const vars = {};
  for (const bruta of texto.split(/\r?\n/)) {
    const linha = bruta.trim();
    if (!linha || linha.startsWith('#')) continue;
    const i = linha.indexOf('=');
    if (i <= 0) recusa('linha das Notes sem CHAVE=valor (o conteúdo não é mostrado)');
    const chave = linha.slice(0, i).trim();
    if (Object.hasOwn(vars, chave)) recusa(`chave repetida nas Notes: ${chave}`);
    vars[chave] = linha.slice(i + 1).trim();
  }
  return vars;
}

function payloadJwt(chave) {
  const partes = chave.split('.');
  if (partes.length !== 3) return null;
  try { return JSON.parse(Buffer.from(partes[1], 'base64url').toString('utf8')); } catch { return null; }
}

/** Confere as variáveis das Notes. Devolve só as permitidas; recusa com o NOME da chave, nunca com o valor. */
export function conferirNotas(vars) {
  const estranhas = Object.keys(vars).filter((k) => !PERMITIDAS.includes(k));
  if (estranhas.length) {
    recusa(`chave fora da lista do E2E nas Notes: ${estranhas.join(', ')} (sem service role, URL de banco ou outra chave; ` +
      'use uma entrada do KeePassXC só para o E2E)');
  }
  for (const [k, v] of Object.entries(vars)) {
    if (v.toLowerCase().includes(PROD_REF)) recusa(`o ref da PRODUÇÃO aparece no valor de ${k}`);
  }
  if (vars.HOMOLOG_REF !== HOMOLOG_REF) recusa('HOMOLOG_REF ausente ou diferente do ref da homologação');

  let url;
  try { url = new URL(vars.NEXT_PUBLIC_SUPABASE_URL ?? ''); } catch { recusa('NEXT_PUBLIC_SUPABASE_URL ausente ou inválida'); }
  if (url.protocol !== 'https:' || url.hostname !== `${HOMOLOG_REF}.supabase.co` || url.port || url.username ||
      url.password || !['', '/'].includes(url.pathname) || url.search || url.hash ||
      !/^https:\/\/[a-z]+\.supabase\.co\/?$/.test(vars.NEXT_PUBLIC_SUPABASE_URL)) {
    recusa(`NEXT_PUBLIC_SUPABASE_URL tem de ser exatamente https://${HOMOLOG_REF}.supabase.co`);
  }

  const chaves = ['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'].filter((k) => vars[k]);
  if (!chaves.length) recusa('falta a chave pública (NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ou NEXT_PUBLIC_SUPABASE_ANON_KEY)');
  for (const k of chaves) {
    const v = vars[k];
    if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(v)) continue;
    const p = payloadJwt(v);
    if (p && p.role === 'anon' && p.ref === HOMOLOG_REF) continue;
    recusa(`${k} não é uma chave pública da homologação (só sb_publishable_… ou JWT anon do ref da homologação)`);
  }
  if (Boolean(vars.E2E_ADMIN_EMAIL) !== Boolean(vars.E2E_ADMIN_SENHA)) {
    recusa('E2E_ADMIN_EMAIL e E2E_ADMIN_SENHA vão juntos (os dois ou nenhum)');
  }
  return vars;
}

/** Nomes das chaves do .env.local (sem ler valor para fora desta função). */
function chavesDoEnvLocal() {
  const arq = path.join(RAIZ, '.env.local');
  if (!fs.existsSync(arq)) return [];
  return fs.readFileSync(arq, 'utf8').split(/\r?\n/)
    .map((l) => l.trim().match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/)?.[1]).filter(Boolean);
}

/** Ambiente do servidor e do Playwright: o herdado sem nada sensível, as chaves do .env.local vazias, e as Notes. */
export function montarAmbiente(herdado, vars) {
  const env = {};
  for (const [k, v] of Object.entries(herdado)) if (!HERDADA_PROIBIDA.test(k)) env[k] = v;
  const anuladas = chavesDoEnvLocal().filter((k) => !Object.hasOwn(vars, k) && !['SITE_ORIGEM', 'NODE_ENV'].includes(k) && !k.startsWith('NEXT_PUBLIC_SUPABASE_'));
  for (const k of anuladas) env[k] = '';
  Object.assign(env, vars);
  const chave = vars.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || vars.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = chave;   // as duas com a da homologação: o app lê uma ou a outra
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY = chave;
  env.E2E_HOMOLOG_TRAVADO = '1';
  for (const [k, v] of Object.entries(env)) {
    if (String(v).toLowerCase().includes(PROD_REF)) recusa(`o ref da PRODUÇÃO aparece na variável de ambiente ${k}`);
  }
  return { env, anuladas };
}

/** A chave é aceita pela homologação? Uma leitura só, sem dado: GET /auth/v1/settings com a chave no apikey.
    O formato da chave não basta (sb_publishable_… não traz o ref; uma de outro projeto ou revogada passaria e o servidor
    só levaria 401 "Invalid API key" do gateway em toda consulta, como em 04/12). Tem de responder 200 com o formato do
    Auth (campo "external"); qualquer outra coisa recusa. Nunca imprime a chave nem o corpo da resposta. */
export async function conferirChaveViva(url, chave, buscar = globalThis.fetch) {
  const alvo = `${String(url).replace(/\/+$/, '')}/auth/v1/settings`;
  let resp;
  try {
    resp = await buscar(alvo, { headers: { apikey: chave, Accept: 'application/json' }, redirect: 'error',
      signal: AbortSignal.timeout(10000) });
  } catch {
    recusa(`não deu para consultar ${HOMOLOG_REF}.supabase.co/auth/v1/settings (rede, redirecionamento ou tempo esgotado)`);
  }
  if (resp.status === 401) {
    recusa('a homologação não aceita a chave pública das Notes (401 em /auth/v1/settings: chave de outro projeto, revogada ou inválida)');
  }
  if (resp.status !== 200) recusa(`/auth/v1/settings da homologação respondeu ${resp.status} (esperado 200)`);
  let corpo = null;
  try { corpo = await resp.json(); } catch { /* corpo que não é JSON: recusa abaixo */ }
  if (!corpo || typeof corpo !== 'object' || !Object.hasOwn(corpo, 'external')) {
    recusa('/auth/v1/settings respondeu 200 sem o formato do Auth do Supabase');
  }
}

export function portaLivre(porta) {
  const conecta = (host) => new Promise((ok) => {
    const s = net.connect({ port: porta, host });
    s.once('connect', () => { s.destroy(); ok(true); });
    s.once('error', () => ok(false));
    s.setTimeout(1500, () => { s.destroy(); ok(false); });
  });
  const escuta = () => new Promise((ok) => {
    const srv = net.createServer();
    srv.once('error', () => ok(false));
    srv.listen(porta, () => srv.close(() => ok(true)));
  });
  // Em sequência: alguém atende na porta? Depois, dá para escutar nela? (Juntos, o connect acharia o próprio listen.)
  return conecta('127.0.0.1').then((a) => (a ? false : conecta('::1').then((b) => (b ? false : escuta()))));
}

export function lerKeePass() {
  const cli = process.env.E2E_HOMOLOG_CLI || 'C:\\Program Files\\KeePassXC\\keepassxc-cli.exe';
  const kdbx = process.env.E2E_HOMOLOG_KDBX || 'D:\\Senhas.kdbx';
  const entrada = process.env.E2E_HOMOLOG_ENTRADA || 'Supabase Homologação';
  const [exe, pre] = /\.m?js$/i.test(cli) ? [process.execPath, [cli]] : [cli, []];
  if (!fs.existsSync(cli)) recusa(`keepassxc-cli não encontrado: ${cli}`);
  console.log(`Lendo as Notes da entrada "${entrada}" do KeePassXC (em memória; a senha mestra é pedida abaixo).`);
  try {
    // stdin e stderr do terminal (pergunta da senha mestra e motivo de erro do KeePassXC); stdout só para a memória.
    return execFileSync(exe, [...pre, 'show', '-s', '-a', 'Notes', kdbx, entrada],
      { stdio: ['inherit', 'pipe', 'inherit'], encoding: 'utf8', windowsHide: true });
  } catch (e) {
    // Não imprime e.message nem e.stdout (o stdout pode ter as Notes).
    recusa(`o keepassxc-cli falhou (saída ${e.status ?? '?'}); confira a senha mestra e a entrada (o motivo, se houver, está acima)`);
  }
}

/* TEST-8: o trace.zip guarda cada `fill` com o valor digitado. O "dono entra" (admin.spec.ts) digita a senha do admin e
   roda com o trace desligado, mas pode sobrar trace de rodada antiga, ou de um teste novo que digite a senha. Esta
   função só LISTA (não abre o zip, não apaga): pastas de resultado de teste com senha que tenham trace.zip. */
const PASTA_COM_SENHA = /^admin-dono-|dono-entra/i;   // admin-dono.spec.ts (e o nome antigo, de antes do TEST-8)
export function tracesComSenha(raiz = RAIZ) {
  const achados = [];
  const andar = (dir, nivel) => {
    if (nivel > 3 || !fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      const sub = path.join(dir, e.name);
      if (PASTA_COM_SENHA.test(e.name) && fs.existsSync(path.join(sub, 'trace.zip'))) {
        achados.push(path.relative(raiz, path.join(sub, 'trace.zip')));
      }
      andar(sub, nivel + 1);
    }
  };
  andar(path.join(raiz, 'test-results'), 0);
  return achados.sort();
}

function avisarTracesComSenha(quando) {
  const achados = tracesComSenha();
  if (!achados.length) return;
  console.warn(`AVISO (${quando}): ${achados.length} trace.zip de teste que digita a senha do admin (a senha fica em claro ` +
    'dentro dele). Não anexe nem envie; apague quando não precisar mais (nada foi apagado):');
  for (const a of achados) console.warn(`  - ${a}`);
}

async function main() {
  const args = process.argv.slice(2);
  const soTravas = args[0] === '--so-travas';
  const vars = conferirNotas(lerNotas(lerKeePass()));
  const { env, anuladas } = montarAmbiente(process.env, vars);
  if (!(await portaLivre(PORTA))) recusa(`a porta ${PORTA} está ocupada (o E2E da homologação não reaproveita servidor)`);
  await conferirChaveViva(vars.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

  console.log(`Travas ok: host ${HOMOLOG_REF}.supabase.co, chave pública aceita pela homologação (/auth/v1/settings 200), porta ${PORTA} livre.`);
  console.log(`Variáveis das Notes passadas ao servidor: ${Object.keys(vars).sort().join(', ')}`);
  console.log(`Chaves do .env.local anuladas (vazias) para o servidor: ${anuladas.join(', ') || '(nenhuma)'}`);
  console.log(`Login do admin: ${vars.E2E_ADMIN_EMAIL ? 'definido' : 'ausente (o teste do admin fica pulado)'}`);
  if (soTravas) { console.log('travas ok (--so-travas: nada foi iniciado)'); console.log('(a ficha da deriva não é consumida no --so-travas)'); return; }
  const ficha = exigirFicha({ registro: caminhoRegistro(), raiz: RAIZ });
  console.log(`Ficha da deriva ok e consumida (${ficha.id}): sem deriva na homologação, mesmo commit e referência.`);
  avisarTracesComSenha('antes da rodada');

  fs.rmSync(path.join(RAIZ, '.next-homolog'), { recursive: true, force: true });   // cópia limpa: a conferência lê dela
  const cliPw = createRequire(import.meta.url).resolve('@playwright/test/cli');
  const { codigo, fallback, linhas } = await vigiarProcesso(process.execPath,
    [cliPw, 'test', '-c', 'playwright.homolog.config.ts', ...args],
    { cwd: RAIZ, env, segredos: Object.values(vars), arquivoLog: path.join(RAIZ, ARQUIVO_RODADA) });
  process.exitCode = codigo;
  if (fallback) {
    console.error(`TEST-12 REPROVADO: o cardápio veio do cardapio.json ("${LINHA_FALLBACK}" nas linhas ` +
      `${linhas.join(', ')} de ${ARQUIVO_RODADA}). A rodada não vale, mesmo com os testes verdes.`);
    process.exitCode = 1;
  } else {
    console.log(`TEST-12 ok: nenhuma linha "${LINHA_FALLBACK}" na rodada (${ARQUIVO_RODADA}).`);
  }
  avisarTracesComSenha('depois da rodada');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    if (e instanceof Recusa || e instanceof RecusaFicha) { console.error(`RECUSADO: ${e.message}. Nada foi iniciado.`); process.exitCode = 2; }
    else { console.error(`Erro inesperado (${e?.name ?? 'erro'}); nada foi iniciado.`); process.exitCode = 1; }
  });
}
