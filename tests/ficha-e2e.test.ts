/* SEG-03, fatia 2 (docs/banco/acao-deriva.md, seção 9 e testes T14 e T27): o lançador do E2E da homologação exige e
   consome a ficha gravada por `supabase-alvo.sh homolog deriva --para-e2e`. NÃO conecta em nada: a pasta do registro é
   temporária, o estado do git é injetado e o "registro" é um arquivo escrito pelo próprio teste. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { exigirFicha, RecusaFicha, VALIDADE_FICHA_MS } from '../scripts/ficha-e2e.mjs';

const COMMIT = 'a'.repeat(40);
const REF = 'b'.repeat(64);
const SAIDA = 'c'.repeat(64);
const AGORA = Date.parse('2026-12-10T12:00:00Z');
const GIT_OK = { head: COMMIT, origemMain: COMMIT, limpo: true };

function iso(ms: number) { return new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z'); }

/** Pasta do registro com uma ficha e a linha correspondente, como o wrapper grava. */
function cenario(op: {
  id?: string; criada?: number; expira?: number; commit?: string; ref?: string; saida?: string; trava?: string;
  linha?: string | null; resultado?: string; semFicha?: boolean;
} = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ficha-e2e-'));
  const id = op.id ?? '0123456789abcdef01234567';
  const criada = op.criada ?? AGORA - 5 * 60_000;
  const expira = op.expira ?? criada + VALIDADE_FICHA_MS;
  if (!op.semFicha) {
    fs.writeFileSync(path.join(dir, `deriva-e2e-${id}.ficha`),
      `id=${id}\ncriada_utc=${iso(criada)}\nexpira_utc=${iso(expira)}\ncommit=${op.commit ?? COMMIT}\n` +
      `referencia_sha256=${op.ref ?? REF}\nsaida_sha256=${op.saida ?? SAIDA}\ntrava_efetiva=${op.trava ?? 'sim'}\n`);
  }
  const linha = op.linha !== undefined ? op.linha
    : `20261210T115500Z deriva alvo=homolog commit=${COMMIT} referencia_sha256=${REF} conferencia_sha256=${'d'.repeat(64)} ` +
      `saida=/x/deriva-homolog.txt saida_sha256=${SAIDA} resultado=${op.resultado ?? 'nenhuma'} ficha=${id}`;
  const registro = path.join(dir, 'registro-correcoes.log');
  fs.writeFileSync(registro, `20261210T100000Z deriva alvo=homolog commit=x resultado=nenhuma\n${linha ?? ''}\n`);
  return { dir, id, registro };
}

function exigir(c: { registro: string }, extra: Partial<Parameters<typeof exigirFicha>[0]> = {}) {
  return exigirFicha({ registro: c.registro, referenciaSha256: REF, agora: AGORA, git: GIT_OK, ...extra });
}
const recusa = (fn: () => unknown, re?: RegExp) => {
  let erro: unknown;
  try { fn(); } catch (e) { erro = e; }
  assert.ok(erro instanceof RecusaFicha, `esperava RecusaFicha, veio ${String(erro)}`);
  if (re) assert.match((erro as Error).message, re);
  return (erro as Error).message;
};
const sobra = (dir: string) => fs.readdirSync(dir).filter((n) => n.startsWith('deriva-e2e-')).sort();

test('T14: ficha certa → segue e marca .usada', () => {
  const c = cenario();
  const r = exigir(c);
  assert.equal(r.id, c.id);
  assert.deepEqual(sobra(c.dir), [`deriva-e2e-${c.id}.ficha.usada`]);
});

test('T14: sem ficha → recusa e mostra o comando', () => {
  const c = cenario({ semFicha: true });
  recusa(() => exigir(c), /supabase-alvo\.sh homolog deriva --para-e2e/);
});

test('T14: ficha vencida (31 min) → recusa, e continua .usada', () => {
  const c = cenario({ criada: AGORA - 31 * 60_000 });
  recusa(() => exigir(c), /venc/);
  assert.deepEqual(sobra(c.dir), [`deriva-e2e-${c.id}.ficha.usada`]);
});

test('T14: ficha de outro commit, ou HEAD fora do origin/main, ou árvore suja → recusa', () => {
  recusa(() => exigir(cenario({ commit: 'e'.repeat(40) })), /commit/);
  recusa(() => exigir(cenario(), { git: { ...GIT_OK, origemMain: 'f'.repeat(40) } }), /origin\/main/);
  recusa(() => exigir(cenario(), { git: { ...GIT_OK, limpo: false } }), /limpa/);
});

test('T14: ficha de outra referência → recusa', () => {
  recusa(() => exigir(cenario({ ref: 'e'.repeat(64) })), /referência/);
});

test('T14: sem a linha do registro, ou linha com resultado=DERIVA, ou saída diferente → recusa', () => {
  recusa(() => exigir(cenario({ linha: null })), /registro/);
  recusa(() => exigir(cenario({ resultado: 'DERIVA' })), /registro/);
  recusa(() => exigir(cenario({ saida: 'e'.repeat(64) })), /registro/);
});

test('T14: ficha já .usada → recusa (uma segunda rodada pede uma deriva nova)', () => {
  const c = cenario();
  exigir(c);
  recusa(() => exigir(c), /ficha/);
});

test('T14: ficha forjada com prazo longo, da gravação antiga (trava_efetiva=nao) ou com id trocado → recusa', () => {
  const criada = AGORA - 60_000;
  recusa(() => exigir(cenario({ criada, expira: criada + 24 * 3600_000 })), /prazo/);
  recusa(() => exigir(cenario({ trava: 'nao' })), /trava_efetiva/);
  const c = cenario();
  fs.renameSync(path.join(c.dir, `deriva-e2e-${c.id}.ficha`), path.join(c.dir, 'deriva-e2e-ffffffffffffffffffffffff.ficha'));
  recusa(() => exigir(c), /id/);
});

test('T14: mensagens de recusa não trazem o conteúdo do registro', () => {
  const c = cenario({ resultado: 'DERIVA' });
  const msg = recusa(() => exigir(c));
  assert.ok(!msg.includes(SAIDA) && !msg.includes('conferencia_sha256'), msg);
});

test('T27: dois lançadores disputam a mesma ficha (50 repetições) → no máximo um segue; sobra só a .usada', async () => {
  const modulo = pathToFileURL(path.resolve('scripts/ficha-e2e.mjs')).href;
  const disputa = (registro: string) => new Promise<number>((ok) => {
    const codigo = `import { exigirFicha } from ${JSON.stringify(modulo)};
      try { exigirFicha({ registro: ${JSON.stringify(registro)}, referenciaSha256: ${JSON.stringify(REF)}, agora: ${AGORA},
        git: ${JSON.stringify(GIT_OK)} }); process.exitCode = 0; } catch { process.exitCode = 3; }`;
    const p = spawn(process.execPath, ['--input-type=module', '-e', codigo], { stdio: 'ignore' });
    p.on('close', (c) => ok(c ?? 9));
  });
  for (let i = 0; i < 50; i++) {
    const c = cenario();
    const codigos = await Promise.all([disputa(c.registro), disputa(c.registro)]);
    assert.ok(codigos.every((x) => x === 0 || x === 3), `saída inesperada ${codigos}`);
    assert.ok(codigos.filter((x) => x === 0).length <= 1, `repetição ${i}: os dois seguiram`);
    assert.deepEqual(sobra(c.dir), [`deriva-e2e-${c.id}.ficha.usada`], `repetição ${i}`);
  }
});
