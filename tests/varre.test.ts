/* Varredura mascarada (scripts/seguranca/varre.py), 22/12, autorizada pelo Alfredo.
   Cada teste cria um repositório git descartável, sem rede. Os valores são sintéticos e MONTADOS em tempo de execução:
   nenhum trecho deste arquivo tem a forma de um segredo, para o gitleaks e a própria varredura não acusarem o teste.
   Saída do script: 0 = varreu e não achou; 1 = achou; 2 = não conseguiu varrer (nunca vale como "0 achados"). */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const SCRIPT = resolve('scripts/seguranca/varre.py');
const PYTHON = process.platform === 'win32' ? 'python' : 'python3';

// Sintéticos, montados aqui: refs de projeto (20 letras), IP comum, IP de documentação (RFC 5737) e chave falsa.
const REF_A = 'ab'.repeat(10);
const REF_B = 'cd'.repeat(10);
const IP_COMUM = [10, 20, 30, 40].join('.');
const IP_DOC = [203, 0, 113, 7].join('.');
// Tag da imagem do Postgres do Supabase usada nos testes locais (tem a forma de um IPv4) e um IP quase igual.
const TAG_IMAGEM = ['17', '11', '0', '002'].join('.');
const IP_PARECIDO = [17, 11, 0, 2].join('.');
const CHAVE_FALSA = ['sb', 'secret', 'x'.repeat(12)].join('_');

let repo = '';
const git = (...args: string[]) =>
  execFileSync('git', ['-C', repo, '-c', 'user.name=teste', '-c', 'user.email=teste@localhost', '-c', 'commit.gpgsign=false',
    '-c', 'core.hooksPath=', ...args], { stdio: ['ignore', 'pipe', 'pipe'] }).toString('utf8').trim();

function varre(raiz: string, ...branches: string[]) {
  const r = spawnSync(PYTHON, ['-I', SCRIPT, raiz, ...branches], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  assert.equal(r.error, undefined, `não rodou o ${PYTHON}: ${r.error}`);
  return { codigo: r.status, saida: r.stdout + r.stderr };
}

/** Cria uma branch a partir da main com um arquivo de uma linha. */
function branch(nome: string, linha: string) {
  git('checkout', '-q', '-b', nome, 'main');
  writeFileSync(join(repo, `${nome}.txt`), `${linha}\n`);
  git('add', `${nome}.txt`);
  git('commit', '-q', '-m', nome);
}

before(() => {
  repo = mkdtempSync(join(tmpdir(), 'varre-'));
  git('init', '-q', '-b', 'main');
  mkdirSync(join(repo, 'scripts/banco'), { recursive: true });
  writeFileSync(join(repo, 'scripts/banco/supabase-alvo.sh'), `REF_UM=${REF_A}\nREF_DOIS=${REF_B}\n`);
  git('add', '.');
  git('commit', '-q', '-m', 'base');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  branch('limpa', 'texto comum');
  branch('com-chave', `valor ${CHAVE_FALSA}`);
  branch('com-ref', `alvo ${REF_A}`);
  branch('com-ip', `servidor ${IP_COMUM}`);
  branch('com-ip-doc', `servidor ${IP_DOC}`);
  branch('com-tag-imagem', `IMG="supabase/postgres:${TAG_IMAGEM}"`);
  branch('com-ip-parecido', `servidor ${IP_PARECIDO}`);
  git('checkout', '-q', '--orphan', 'sem-base');
  git('commit', '-q', '-m', 'sem ancestral comum');
});
after(() => { if (repo) rmSync(repo, { recursive: true, force: true }); });

test('branch limpa: sai 0 e diz quantas linhas leu', () => {
  const r = varre(repo, 'limpa');
  assert.equal(r.codigo, 0, r.saida);
  assert.match(r.saida, /limpa: 1 linhas adicionadas, 0 achado/);
});

test('branch inexistente: sai 2 e não diz "0 achado"', () => {
  const r = varre(repo, 'nao-existe');
  assert.equal(r.codigo, 2, r.saida);
  assert.match(r.saida, /nao-existe/);
  assert.doesNotMatch(r.saida, /0 achado/);
});

test('uma branch inexistente entre outras: sai 2, mesmo com achado nas demais', () => {
  assert.equal(varre(repo, 'limpa', 'nao-existe').codigo, 2);
  assert.equal(varre(repo, 'com-chave', 'nao-existe').codigo, 2);
});

test('erro do git no diff (branch sem ancestral comum): sai 2', () => {
  const r = varre(repo, 'sem-base');
  assert.equal(r.codigo, 2, r.saida);
  assert.doesNotMatch(r.saida, /0 achado/);
});

test('nenhuma branch informada, ou pasta que não é repositório: sai 2', () => {
  assert.equal(varre(repo).codigo, 2);
  const vazia = mkdtempSync(join(tmpdir(), 'varre-vazia-'));
  try { assert.equal(varre(vazia, 'limpa').codigo, 2); } finally { rmSync(vazia, { recursive: true, force: true }); }
});

test('git configurado para colorir sempre: o achado continua aparecendo', () => {
  git('config', 'color.ui', 'always');
  try { assert.equal(varre(repo, 'com-chave').codigo, 1); } finally { git('config', '--unset', 'color.ui'); }
});

test('chave, ref conhecida e IP comum: sai 1, sem imprimir o valor inteiro', () => {
  for (const [nome, valor] of [['com-chave', CHAVE_FALSA], ['com-ref', REF_A], ['com-ip', IP_COMUM]]) {
    const r = varre(repo, nome);
    assert.equal(r.codigo, 1, `${nome}: ${r.saida}`);
    assert.ok(!r.saida.includes(valor), `${nome}: a saída mostrou o valor`);
  }
});

test('IP da faixa de documentação (RFC 5737): sai 0, mas a exceção aparece', () => {
  const r = varre(repo, 'com-ip-doc');
  assert.equal(r.codigo, 0, r.saida);
  assert.match(r.saida, /EXCEÇÃO IPv4/);
  assert.match(r.saida, /0 achado\(s\), 1 exceção/);
});

test('tag da imagem do Postgres do Supabase: sai 0 com a exceção à vista; um IP parecido continua achado', () => {
  const r = varre(repo, 'com-tag-imagem');
  assert.equal(r.codigo, 0, r.saida);
  assert.match(r.saida, /EXCEÇÃO IPv4/);
  assert.match(r.saida, /0 achado\(s\), 1 exceção/);
  assert.equal(varre(repo, 'com-ip-parecido').codigo, 1);
});
