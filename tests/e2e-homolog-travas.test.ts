/* TEST-4: travas do scripts/e2e-homolog.mjs (E2E contra a homologação). NÃO conecta em nada e não sobe servidor:
   roda uma cópia do script numa pasta temporária, com --so-travas, um keepassxc-cli FALSO (um .mjs que imprime Notes
   falsas) e um .env.local falso com valores "da produção". Confere cada recusa, o caminho que passa e que nenhum valor
   secreto falso aparece na saída (stdout e stderr), em caso nenhum.
   A consulta /auth/v1/settings (a homologação aceita a chave?) também é falsa: o processo do script sobe com
   --import de um fetch falso que faz o papel do gateway (200 só para a chave "da homologação"; 401 para as outras) e
   recusa qualquer outro endereço. Nada sai para a rede. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const H = 'lyxlfhoajxqsdxodlqph';
const P = 'rlwmeirtxlocznbpfvff';
const URL_OK = `https://${H}.supabase.co`;
const CHAVE = 'sb_publishable_FALSAchavePublica123';
const EMAIL = 'admin-falso-e2e@exemplo.test';
const SENHA = 'SenhaFalsa#987-nao-vazar';
const SEGREDOS_LOCAIS = ['eyJservice.role.FALSA', 'postgresql://postgres:SENHAPRODFALSA@db.x.supabase.co/postgres', 'GEMINI-FALSA-777'];
const NAO_PODE_VAZAR = [CHAVE, EMAIL, SENHA, ...SEGREDOS_LOCAIS, 'sb_secret_FALSA999', 'postgres://u:SENHADBFALSA@h/db'];

const jwt = (payload: object) => ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify(payload)).toString('base64url'), 'assinaturaFALSA'].join('.');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-homolog-'));
fs.mkdirSync(path.join(TMP, 'scripts'));
fs.copyFileSync(path.resolve('scripts/e2e-homolog.mjs'), path.join(TMP, 'scripts/e2e-homolog.mjs'));
fs.copyFileSync(path.resolve('scripts/alvo-supabase.mjs'), path.join(TMP, 'scripts/alvo-supabase.mjs'));   // refs (#90)
fs.copyFileSync(path.resolve('scripts/saida-servidor.mjs'), path.join(TMP, 'scripts/saida-servidor.mjs'));   // TEST-12
fs.copyFileSync(path.resolve('scripts/ficha-e2e.mjs'), path.join(TMP, 'scripts/ficha-e2e.mjs'));   // ficha da deriva (SEG-03, fatia 2)
fs.writeFileSync(path.join(TMP, '.env.local'), [
  `NEXT_PUBLIC_SUPABASE_URL=https://${P}.supabase.co`, `NEXT_PUBLIC_SUPABASE_ANON_KEY=${jwt({ role: 'anon', ref: P })}`,
  `SUPABASE_SERVICE_ROLE_KEY=${SEGREDOS_LOCAIS[0]}`, `PROD_DB_URL=${SEGREDOS_LOCAIS[1]}`, `GEMINI_API_KEY=${SEGREDOS_LOCAIS[2]}`,
  'SITE_ORIGEM=C:\\algum\\lugar', '',
].join('\n'));
const CLI = path.join(TMP, 'keepassxc-cli-falso.mjs');
fs.writeFileSync(CLI, [
  "import fs from 'node:fs';",
  "if (process.env.FALSO_SAIDA) { process.stderr.write('falha simulada do KeePassXC\\n'); process.exit(Number(process.env.FALSO_SAIDA)); }",
  "process.stdout.write(fs.readFileSync(process.env.FALSO_NOTAS, 'utf8'));",
].join('\n'));

// fetch falso (gateway da homologação): 200 com o formato do Auth só para FETCH_CHAVE_ACEITA; 401 "Invalid API key" para
// as outras; FETCH_FALSO força um caso (rede, 500, 200 sem o formato do Auth). Grava URL e cabeçalhos (sem valor) no log.
const FETCH_FALSO = path.join(TMP, 'fetch-falso.mjs');
fs.writeFileSync(FETCH_FALSO, [
  "import fs from 'node:fs';",
  'globalThis.fetch = async (url, opcoes = {}) => {',
  '  const h = opcoes.headers ?? {};',
  "  if (process.env.FETCH_LOG) fs.appendFileSync(process.env.FETCH_LOG, JSON.stringify({ url: String(url), cabecalhos: Object.keys(h).sort(), chaveCerta: h.apikey === process.env.FETCH_CHAVE_ACEITA, redirect: opcoes.redirect ?? null }) + '\\n');",
  "  if (!String(url).endsWith('/auth/v1/settings')) throw new Error('fetch falso: endereço inesperado');",
  '  const modo = process.env.FETCH_FALSO ?? "";',
  "  if (modo === 'rede') throw new TypeError('fetch failed');",
  "  if (modo === '500') return new Response('erro', { status: 500 });",
  "  if (modo === '200-sem-auth') return new Response('<html>ok</html>', { status: 200 });",
  "  if (h.apikey !== process.env.FETCH_CHAVE_ACEITA) return new Response(JSON.stringify({ message: 'Invalid API key' }), { status: 401, headers: { 'content-type': 'application/json' } });",
  "  return new Response(JSON.stringify({ external: { email: true }, disable_signup: true }), { status: 200, headers: { 'content-type': 'application/json' } });",
  '};',
].join('\n'));

const NOTAS_OK: Record<string, string> = {
  HOMOLOG_REF: H, NEXT_PUBLIC_SUPABASE_URL: URL_OK, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: CHAVE,
  E2E_ADMIN_EMAIL: EMAIL, E2E_ADMIN_SENHA: SENHA,
};
let n = 0;
function rodar(notas: Record<string, string> | string, extra: Record<string, string> = {}) {
  const arq = path.join(TMP, `notas-${++n}.txt`);
  fs.writeFileSync(arq, typeof notas === 'string' ? notas : Object.entries(notas).map(([k, v]) => `${k}=${v}`).join('\n'));
  const env = { PATH: process.env.PATH ?? '', SystemRoot: process.env.SystemRoot ?? '',
    E2E_HOMOLOG_CLI: CLI, FALSO_NOTAS: arq, FETCH_CHAVE_ACEITA: CHAVE, ...extra } as unknown as NodeJS.ProcessEnv;
  const r = spawnSync(process.execPath, ['--import', pathToFileURL(FETCH_FALSO).href, path.join(TMP, 'scripts/e2e-homolog.mjs'), '--so-travas'],
    { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const saida = `${r.stdout}${r.stderr}`;
  for (const s of NAO_PODE_VAZAR) assert.ok(!saida.includes(s), `vazou um valor secreto falso na saída: ${saida}`);
  return { codigo: r.status, saida };
}
const passa = (r: ReturnType<typeof rodar>) => {
  assert.equal(r.codigo, 0, r.saida);
  assert.match(r.saida, /travas ok \(--so-travas: nada foi iniciado\)/);
};
const recusa = (r: ReturnType<typeof rodar>, motivo: RegExp) => {
  assert.equal(r.codigo, 2, r.saida);
  assert.match(r.saida, /RECUSADO: /);
  assert.match(r.saida, motivo);
  assert.doesNotMatch(r.saida, /travas ok/);
};

test('passa com as Notes certas; anula as chaves do .env.local (só nomes na saída)', () => {
  const r = rodar(NOTAS_OK);
  passa(r);
  assert.match(r.saida, /anuladas \(vazias\) para o servidor: .*SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(r.saida, /anuladas .*PROD_DB_URL/);
  assert.match(r.saida, /anuladas .*GEMINI_API_KEY/);
  assert.doesNotMatch(r.saida, /anuladas .*SITE_ORIGEM/);
});
test('passa com JWT anon da homologação e sem login do admin', () => {
  const { E2E_ADMIN_EMAIL: _e, E2E_ADMIN_SENHA: _s, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: _k, ...resto } = NOTAS_OK;
  const chave = jwt({ role: 'anon', ref: H });   // o gateway falso aceita esta (a da homologação, neste teste)
  const r = rodar({ ...resto, NEXT_PUBLIC_SUPABASE_ANON_KEY: chave }, { FETCH_CHAVE_ACEITA: chave });
  passa(r);
  assert.match(r.saida, /teste do admin fica pulado/);
});
test('passa e ignora a URL da produção herdada do ambiente (as Notes valem)', () => {
  passa(rodar(NOTAS_OK, { NEXT_PUBLIC_SUPABASE_URL: `https://${P}.supabase.co`, SUPABASE_SERVICE_ROLE_KEY: SEGREDOS_LOCAIS[0] }));
});

test('recusa a URL da produção', () => recusa(rodar({ ...NOTAS_OK, NEXT_PUBLIC_SUPABASE_URL: `https://${P}.supabase.co` }), /PRODUÇÃO.*NEXT_PUBLIC_SUPABASE_URL/));
test('recusa o ref da produção em QUALQUER valor (até no e-mail)', () => recusa(rodar({ ...NOTAS_OK, E2E_ADMIN_EMAIL: `${P}@exemplo.test` }), /PRODUÇÃO.*E2E_ADMIN_EMAIL/));
test('recusa o ref da produção em maiúsculas', () => recusa(rodar({ ...NOTAS_OK, E2E_ADMIN_SENHA: P.toUpperCase() }), /PRODUÇÃO/));
test('recusa HOMOLOG_REF = ref da produção', () => recusa(rodar({ ...NOTAS_OK, HOMOLOG_REF: P }), /PRODUÇÃO.*HOMOLOG_REF/));
test('recusa HOMOLOG_REF de outro projeto', () => recusa(rodar({ ...NOTAS_OK, HOMOLOG_REF: 'abcdefghijklmnopqrst' }), /HOMOLOG_REF/));
test('recusa HOMOLOG_REF ausente', () => { const { HOMOLOG_REF: _h, ...r } = NOTAS_OK; recusa(rodar(r), /HOMOLOG_REF/); });
for (const [nome, url] of [
  ['outro projeto', 'https://abcdefghijklmnopqrst.supabase.co'],
  ['http', `http://${H}.supabase.co`],
  ['sufixo enganoso', `https://${H}.supabase.co.exemplo.test`],
  ['prefixo enganoso', `https://x${H}.supabase.co`],
  ['com porta', `https://${H}.supabase.co:8443`],
  ['com caminho', `https://${H}.supabase.co/rest/v1`],
  ['com usuário', `https://u@${H}.supabase.co`],
  ['com consulta', `https://${H}.supabase.co/?x=1`],
  ['maiúsculas', `https://${H.toUpperCase()}.supabase.co`],
  ['inválida', 'não é url'],
]) test(`recusa a URL: ${nome}`, () => recusa(rodar({ ...NOTAS_OK, NEXT_PUBLIC_SUPABASE_URL: url }), /NEXT_PUBLIC_SUPABASE_URL/));

test('recusa service role nas Notes', () => recusa(rodar({ ...NOTAS_OK, SUPABASE_SERVICE_ROLE_KEY: SEGREDOS_LOCAIS[0] }), /SUPABASE_SERVICE_ROLE_KEY/));
test('recusa URL de banco nas Notes', () => recusa(rodar({ ...NOTAS_OK, HOMOLOG_DB_URL: 'postgres://u:SENHADBFALSA@h/db' }), /HOMOLOG_DB_URL/));
test('recusa qualquer chave fora da lista', () => recusa(rodar({ ...NOTAS_OK, OUTRA: 'x' }), /fora da lista.*OUTRA/));
test('recusa chave secreta (sb_secret_)', () => recusa(rodar({ ...NOTAS_OK, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_FALSA999' }), /não é uma chave pública/));
test('recusa JWT service_role', () => recusa(rodar({ ...NOTAS_OK, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: jwt({ role: 'service_role', ref: H }) }), /não é uma chave pública/));
test('recusa JWT anon de outro projeto', () => recusa(rodar({ ...NOTAS_OK, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: jwt({ role: 'anon', ref: 'abcdefghijklmnopqrst' }) }), /não é uma chave pública/));
test('recusa sem chave pública', () => { const { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: _k, ...r } = NOTAS_OK; recusa(rodar(r), /falta a chave pública/); });
test('recusa só um dos dois do login do admin', () => { const { E2E_ADMIN_SENHA: _s, ...r } = NOTAS_OK; recusa(rodar(r), /vão juntos/); });
test('recusa chave repetida e linha sem CHAVE=valor (sem mostrar o conteúdo)', () => {
  recusa(rodar(`HOMOLOG_REF=${H}\nHOMOLOG_REF=${H}`), /repetida/);
  recusa(rodar(`HOMOLOG_REF=${H}\n${SENHA}`), /sem CHAVE=valor/);
});
test('recusa o ref da produção herdado do ambiente numa variável qualquer', () =>
  recusa(rodar(NOTAS_OK, { QUALQUER_COISA: `https://${P}.supabase.co` }), /PRODUÇÃO.*QUALQUER_COISA/));
test('recusa quando o keepassxc-cli falha, sem mostrar a saída dele', () => recusa(rodar(NOTAS_OK, { FALSO_SAIDA: '1' }), /keepassxc-cli falhou \(saída 1\)/));
test('recusa quando o keepassxc-cli não existe', () => recusa(rodar(NOTAS_OK, { E2E_HOMOLOG_CLI: path.join(TMP, 'nao-existe.exe') }), /não encontrado/));

// ---- a homologação aceita a chave? (/auth/v1/settings, respostas falsas) ------------------------------------------
const CHAVE_OUTRO_PROJETO = 'sb_publishable_OUTROprojetoFALSA456';
const CHAVE_INVALIDA = 'sb_publishable_INVALIDAfalsa000';
const NAO_VAZAR_CHAVES = [CHAVE_OUTRO_PROJETO, CHAVE_INVALIDA];
const semVazar = (r: ReturnType<typeof rodar>) => { for (const c of NAO_VAZAR_CHAVES) assert.ok(!r.saida.includes(c), `vazou a chave: ${r.saida}`); return r; };

test('chave viva: consulta só GET <URL>/auth/v1/settings, com a chave no apikey, sem seguir redirecionamento', () => {
  const log = path.join(TMP, 'fetch-1.log');
  passa(rodar(NOTAS_OK, { FETCH_LOG: log }));
  const chamadas = fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0].url, `${URL_OK}/auth/v1/settings`);
  assert.deepEqual(chamadas[0].cabecalhos, ['Accept', 'apikey']);
  assert.equal(chamadas[0].chaveCerta, true);
  assert.equal(chamadas[0].redirect, 'error');
});
test('chave viva: recusa chave pública de OUTRO projeto (401 do gateway), sem mostrar a chave', () =>
  recusa(semVazar(rodar({ ...NOTAS_OK, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: CHAVE_OUTRO_PROJETO })), /não aceita a chave pública.*401/));
test('chave viva: recusa chave inválida (401), sem mostrar a chave', () =>
  recusa(semVazar(rodar({ ...NOTAS_OK, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: CHAVE_INVALIDA })), /não aceita a chave pública.*401/));
test('chave viva: recusa quando a rede falha', () => recusa(rodar(NOTAS_OK, { FETCH_FALSO: 'rede' }), /não deu para consultar/));
test('chave viva: recusa resposta diferente de 200', () => recusa(rodar(NOTAS_OK, { FETCH_FALSO: '500' }), /respondeu 500/));
test('chave viva: recusa 200 sem o formato do Auth', () => recusa(rodar(NOTAS_OK, { FETCH_FALSO: '200-sem-auth' }), /sem o formato do Auth/));
test('chave viva: com a porta ocupada, recusa antes de consultar a rede', async () => {
  const srv = net.createServer();
  await new Promise<void>((ok) => srv.listen(3100, '127.0.0.1', () => ok()));
  try {
    const log = path.join(TMP, 'fetch-porta.log');
    recusa(rodar(NOTAS_OK, { FETCH_LOG: log }), /porta 3100 está ocupada/);
    assert.ok(!fs.existsSync(log), 'consultou a rede com a porta ocupada');
  } finally { await new Promise<void>((ok) => srv.close(() => ok())); }
});
test('conferirChaveViva (direto): 200 com "external" passa; 401, 403, JSON sem "external" e exceção recusam', async () => {
  const { conferirChaveViva } = await import(pathToFileURL(path.join(TMP, 'scripts/e2e-homolog.mjs')).href);
  const resp = (status: number, corpo: string) => async () => new Response(corpo, { status });
  await conferirChaveViva(URL_OK + '/', CHAVE, resp(200, '{"external":{}}'));
  for (const [buscar, motivo] of [
    [resp(401, '{"message":"Invalid API key"}'), /401/], [resp(403, '{}'), /respondeu 403/],
    [resp(200, '{"outra":1}'), /formato do Auth/], [async () => { throw new Error('x'); }, /não deu para consultar/],
  ] as const) await assert.rejects(conferirChaveViva(URL_OK, CHAVE, buscar), motivo);
});

test('recusa com a porta 3100 ocupada', async () => {
  const srv = net.createServer();
  await new Promise<void>((ok) => srv.listen(3100, ok));
  try { recusa(rodar(NOTAS_OK), /porta 3100 está ocupada/); } finally { await new Promise((ok) => srv.close(ok)); }
});

test('montarAmbiente: só a homologação chega ao servidor; nada sensível herdado; .env.local anulado', async () => {
  const m = await import(pathToFileURL(path.join(TMP, 'scripts/e2e-homolog.mjs')).href);
  const vars = m.conferirNotas({ ...NOTAS_OK });
  const { env, anuladas } = m.montarAmbiente({ PATH: 'x', NEXT_PUBLIC_SUPABASE_URL: `https://outro.supabase.co`, GITHUB_TOKEN: 't',
    SUPABASE_SERVICE_ROLE_KEY: 's', DATABASE_URL: 'd', PGPASSWORD: 'p' }, vars);
  assert.equal(env.NEXT_PUBLIC_SUPABASE_URL, URL_OK);
  assert.equal(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, CHAVE);
  assert.equal(env.NEXT_PUBLIC_SUPABASE_ANON_KEY, CHAVE);
  assert.equal(env.E2E_HOMOLOG_TRAVADO, '1');
  assert.equal(env.PATH, 'x');
  for (const k of ['GITHUB_TOKEN', 'DATABASE_URL', 'PGPASSWORD']) assert.ok(!(k in env), k);
  assert.equal(env.SUPABASE_SERVICE_ROLE_KEY, '');   // anulada: o Next não carrega a do .env.local
  assert.equal(env.PROD_DB_URL, '');
  assert.ok(anuladas.includes('GEMINI_API_KEY'));
  assert.ok(!Object.values(env).some((v) => String(v).includes(P)));
});

test('nenhum teste E2E fixa endereço com porta (senão, na homologação, ele iria para o servidor da porta 3000)', () => {
  const dir = path.resolve('tests/e2e');
  const fixos = fs.readdirSync(dir).filter((a) => a.endsWith('.ts'))
    .filter((a) => /(localhost|127\.0\.0\.1|\[::1\]):\d+/.test(fs.readFileSync(path.join(dir, a), 'utf8')));
  assert.deepEqual(fixos, [], 'use o baseURL do Playwright (fixture baseURL ou caminho relativo)');
});

/* TEST-8: trace com a senha do admin. */
test('TEST-8: todo spec E2E que lê E2E_ADMIN_SENHA desliga o trace (test.use({ trace: \'off\' }))', () => {
  const dir = path.resolve('tests/e2e');
  const semTraceOff = fs.readdirSync(dir).filter((a) => a.endsWith('.ts'))
    .filter((a) => { const t = fs.readFileSync(path.join(dir, a), 'utf8'); return /process\.env(\.E2E_ADMIN_SENHA|\[['"]E2E_ADMIN_SENHA['"]\])/.test(t) && !/test\.use\(\{\s*trace:\s*'off'\s*\}\)/.test(t); });
  assert.deepEqual(semTraceOff, [], 'o trace.zip guarda o valor de cada fill, inclusive a senha');
});
test('TEST-8: tracesComSenha lista só trace.zip de pasta de teste com senha, sem abrir nem apagar', async () => {
  const { tracesComSenha } = await import(pathToFileURL(path.join(TMP, 'scripts/e2e-homolog.mjs')).href);
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'traces-'));
  const criar = (rel: string, zip = true) => {
    fs.mkdirSync(path.join(raiz, rel), { recursive: true });
    if (zip) fs.writeFileSync(path.join(raiz, rel, 'trace.zip'), 'zip falso');
  };
  assert.deepEqual(tracesComSenha(raiz), []);   // sem test-results
  criar('test-results/admin-dono-entra-vê-o-painel-e-sai-celular');
  criar('test-results/homolog/admin-dono-dono-entra-vê-o-painel-e-sai-celular');
  criar('test-results/homolog/admin-dono-sem-trace', false);
  criar('test-results/homolog/gaveta-arrastar-pouco-celular');
  const achados = tracesComSenha(raiz);
  assert.deepEqual(achados, [
    path.join('test-results', 'admin-dono-entra-vê-o-painel-e-sai-celular', 'trace.zip'),
    path.join('test-results', 'homolog', 'admin-dono-dono-entra-vê-o-painel-e-sai-celular', 'trace.zip'),
  ].sort());
  for (const a of achados) assert.ok(fs.existsSync(path.join(raiz, a)), 'não pode apagar');
  fs.rmSync(raiz, { recursive: true, force: true });
});

test('SEG-03, fatia 2: rodada de verdade sem ficha da deriva → recusa com 2, mostra o comando e não sobe nada', () => {
  const vazio = fs.mkdtempSync(path.join(os.tmpdir(), 'registro-sem-ficha-'));
  const arq = path.join(TMP, `notas-${++n}.txt`);
  fs.writeFileSync(arq, Object.entries(NOTAS_OK).map(([k, v]) => `${k}=${v}`).join('\n'));
  const env = { PATH: process.env.PATH ?? '', SystemRoot: process.env.SystemRoot ?? '', E2E_HOMOLOG_CLI: CLI, FALSO_NOTAS: arq,
    FETCH_CHAVE_ACEITA: CHAVE, REGISTRO_CORRECOES: path.join(vazio, 'registro-correcoes.log') } as unknown as NodeJS.ProcessEnv;
  const r = spawnSync(process.execPath, ['--import', pathToFileURL(FETCH_FALSO).href, path.join(TMP, 'scripts/e2e-homolog.mjs')],
    { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const saida = `${r.stdout}${r.stderr}`;
  for (const v of NAO_PODE_VAZAR) assert.ok(!saida.includes(v), `vazou um valor secreto falso na saída: ${saida}`);
  assert.equal(r.status, 2, saida);
  assert.match(saida, /RECUSADO: não há ficha do E2E .*supabase-alvo\.sh homolog deriva --para-e2e/);
  assert.match(saida, /Nada foi iniciado/);
  assert.doesNotMatch(saida, /Ficha da deriva ok|Running \d+ test/);
  assert.ok(!fs.existsSync(path.join(TMP, '.next-homolog')), 'não pode ter começado a rodada');
});

test('SEG-03, fatia 2: --so-travas não consome a ficha', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'registro-com-ficha-'));
  const ficha = path.join(pasta, 'deriva-e2e-0123456789abcdef01234567.ficha');
  fs.writeFileSync(ficha, 'id=0123456789abcdef01234567\n');
  passa(rodar(NOTAS_OK, { REGISTRO_CORRECOES: path.join(pasta, 'registro-correcoes.log') }));
  assert.ok(fs.existsSync(ficha) && !fs.existsSync(`${ficha}.usada`));
});
