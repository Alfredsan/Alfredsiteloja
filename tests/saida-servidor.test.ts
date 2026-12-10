/* TEST-12: o E2E reprova se o cardápio vier do cardapio.json (scripts/saida-servidor.mjs). NÃO conecta em nada:
   o "servidor" é um processo node falso que imprime linhas; o CLI do CI roda sobre arquivos temporários. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Writable } from 'node:stream';
import { criarFiltro, criarJuntadorDeLinhas, linhasComFallback, vigiarProcesso, LINHA_FALLBACK } from '../scripts/saida-servidor.mjs';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'test-12-'));
const FALLBACK = '[cardápio] Supabase indisponível, usando o cardápio salvo: Supabase respondeu 401 em loja (sem código: provável chave inválida)';
const CHAVE = 'sb_publishable_FALSAchave123';
const URL_H = 'https://homologfalso.supabase.co';
const SENHA = 'SenhaFalsa#987-nao-vazar';

const nula = () => new Writable({ write(_c, _e, cb) { cb(); } });
/** Roda um "servidor" falso (node -e) pelo vigia; devolve o resultado e o arquivo gravado. */
async function rodada(linhas: string[], codigoSaida = 0) {
  const arquivoLog = path.join(TMP, `rodada-${Math.random().toString(36).slice(2)}.log`);
  const script = `for (const l of ${JSON.stringify(linhas)}) { (l.startsWith('ERR:') ? process.stderr : process.stdout).write(l.replace(/^ERR:/, '') + '\\n'); } process.exitCode = ${codigoSaida};`;   // sem process.exit(): no Linux ele corta a saída ainda no pipe
  const r = await vigiarProcesso(process.execPath, ['-e', script],
    { env: process.env, segredos: [CHAVE, URL_H, SENHA], arquivoLog, saida: nula(), erro: nula() });
  return { ...r, log: fs.readFileSync(arquivoLog, 'utf8') };
}

test('linhasComFallback: acha a linha no meio de outra saída e ignora as parecidas', () => {
  assert.deepEqual(linhasComFallback(`a\n${FALLBACK}\nb`), [2]);
  assert.deepEqual(linhasComFallback(`[WebServer] ${FALLBACK}\r\nfim`), [1]);
  assert.deepEqual(linhasComFallback('[cardápio] Supabase disponível\n[cardapio] Supabase indisponivel\nok'), []);
  assert.ok(FALLBACK.startsWith(LINHA_FALLBACK));
});

test('criarFiltro: valores passados e textos com cara de chave viram <redigido>', () => {
  const f = criarFiltro([CHAVE, URL_H, SENHA, 'curto']);
  const t = f(`url ${URL_H}/rest/v1 chave ${CHAVE} senha ${SENHA} outro sb_secret_XYZ123 jwt eyJa.eyJb.c db postgres://u:p@h/db curto`);
  for (const v of [CHAVE, URL_H, SENHA, 'sb_secret_XYZ123', 'eyJa.eyJb.c', 'postgres://']) assert.ok(!t.includes(v), v);
  assert.match(t, /curto$/);   // valores com menos de 6 caracteres não são trocados (evita apagar palavras comuns)
});

test('lançador: servidor que imprime a linha do fallback → reprova, mesmo saindo com 0', async () => {
  // a linha vem pelo stderr (como o console.error do app); a ordem entre stdout e stderr não é garantida, então só
  // se confere que ela foi achada uma vez
  const r = await rodada(['  ✓ 1 teste ok', `ERR:[WebServer] ${FALLBACK}`, '  1 passed']);
  assert.equal(r.codigo, 0);
  assert.equal(r.fallback, true);
  assert.equal(r.linhas.length, 1);
});

test('lançador: sem a linha → passa, e o arquivo da rodada fica gravado', async () => {
  const r = await rodada(['  ✓ 1 teste ok', '  1 passed']);
  assert.equal(r.fallback, false);
  assert.match(r.log, /1 passed/);
});

test('lançador: a linha no meio de muita outra saída → reprova', async () => {
  const antes = Array.from({ length: 200 }, (_, i) => `linha ${i}`);
  const r = await rodada([...antes, FALLBACK, ...antes]);   // tudo no stdout: a posição é determinística
  assert.equal(r.fallback, true);
  assert.deepEqual(r.linhas, [201]);
});

test('lançador: o arquivo da rodada sai filtrado (sem chave, URL nem senha)', async () => {
  const r = await rodada([`subiu em ${URL_H} com ${CHAVE}`, `ERR:login ${SENHA}`]);
  for (const v of [CHAVE, URL_H, SENHA]) assert.ok(!r.log.includes(v), v);
  assert.match(r.log, /<redigido>/);
});

test('lançador: o código de saída do Playwright é repassado', async () => {
  const r = await rodada(['  1 failed'], 3);
  assert.equal(r.codigo, 3);
  assert.equal(r.fallback, false);
});

test('CLI do CI: conferir build.log e servidor.log', () => {
  const ok = path.join(TMP, 'build-ok.log');
  const ruim = path.join(TMP, 'servidor-ruim.log');
  fs.writeFileSync(ok, 'Compiled\nGenerating static pages\n');
  fs.writeFileSync(ruim, `ready\n${FALLBACK}\n`);
  const cli = (...a: string[]) => spawnSync(process.execPath, ['scripts/saida-servidor.mjs', ...a], { encoding: 'utf8' });
  assert.equal(cli('conferir', ok).status, 0);
  const r = cli('conferir', ok, ruim);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /servidor-ruim\.log:2: a linha do fallback/);
  assert.equal(cli('conferir', path.join(TMP, 'nao-existe.log')).status, 2);   // sem arquivo, não dá para provar: falha
  assert.equal(cli().status, 2);
});

/* Parecer do ChatGPT (10/12): o "á" de "[cardápio]" tem 2 bytes em UTF-8 (0xC3 0xA1). Se um bloco do pipe terminar no
   meio dele, converter cada bloco sozinho vira "�" e a busca falha. Os dois testes cortam exatamente ali. */
const BYTES_FALLBACK = Buffer.from(`${FALLBACK}\n`, 'utf8');
const CORTE_NO_A = BYTES_FALLBACK.indexOf(Buffer.from('á', 'utf8')) + 1;   // depois do 0xC3, antes do 0xA1

test('criarJuntadorDeLinhas: "á" cortado entre dois blocos continua inteiro (sem "�")', () => {
  assert.equal(BYTES_FALLBACK[CORTE_NO_A - 1], 0xc3);
  const j = criarJuntadorDeLinhas(criarFiltro([CHAVE]));
  const a = j.empurrar(BYTES_FALLBACK.subarray(0, CORTE_NO_A));
  const b = j.empurrar(BYTES_FALLBACK.subarray(CORTE_NO_A));
  const texto = a + b + j.terminar();
  assert.ok(!texto.includes('�'), texto);
  assert.deepEqual(linhasComFallback(texto), [1]);
});

test('lançador: o servidor escreve a linha em dois blocos cortados no meio do "á" → reprova', async () => {
  const arquivoLog = path.join(TMP, 'rodada-corte.log');
  const bytes = JSON.stringify([...BYTES_FALLBACK]);
  // escreve o primeiro pedaço, espera o pipe entregar, escreve o resto: os blocos chegam separados ao vigia
  const script = `const b = Buffer.from(${bytes}); process.stdout.write(b.subarray(0, ${CORTE_NO_A}), () => setTimeout(() => process.stdout.write(b.subarray(${CORTE_NO_A})), 150));`;
  const r = await vigiarProcesso(process.execPath, ['-e', script], { env: process.env, arquivoLog, saida: nula(), erro: nula() });
  const log = fs.readFileSync(arquivoLog, 'utf8');
  assert.ok(!log.includes('�'), log);
  assert.equal(r.fallback, true);
  assert.deepEqual(r.linhas, [1]);
});
