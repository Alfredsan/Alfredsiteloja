/* CI-MIN (12/12): caminho leve/completo, resultado final e sanitização do artefato do E2E.
   Os casos de aceite do parecer que dá para provar localmente rodam aqui com git DE VERDADE num repositório temporário:
   (a) só documentação, (b) misto, (c) arquivo desconhecido, (d) renomeação nos dois sentidos, (e) mudança do próprio filtro,
   (f) documento consumido por teste, (g) erro na listagem. (h) dois pushes sucessivos, as duas execuções da main e o check
   exigido na regra de merge só dá para provar no GitHub. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { decidir, lerLista, lerNameStatusZ, principal } from '../scripts/ci/caminho.mjs';
import { avaliar, PASSOS_COMPLETO, PASSOS_LEVE } from '../scripts/ci/resultado.mjs';
import { restosDeGit, sanitizar, tirarGit } from '../scripts/ci/sanitizar.mjs';

const RAIZ = path.resolve('.');
const g = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();

/** Repositório temporário: main com a lista leve, um PR com `mudar` aplicado, e o commit de merge (como o checkout do PR). */
function cenario(mudar: (dir: string) => void) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'ci-min-'));
  g(dir, 'init', '-q', '-b', 'main');
  g(dir, 'config', 'user.email', 'teste@teste.invalid'); g(dir, 'config', 'user.name', 'teste');
  g(dir, 'config', 'core.autocrlf', 'false');
  mkdirSync(path.join(dir, '.github'), { recursive: true }); mkdirSync(path.join(dir, 'docs/banco'), { recursive: true });
  mkdirSync(path.join(dir, 'src'), { recursive: true });
  writeFileSync(path.join(dir, '.github/ci-leve.txt'), '# lista\nKANBAN.md\ndocs/a.md\ndocs/b.md\n');
  writeFileSync(path.join(dir, 'KANBAN.md'), 'quadro\n'); writeFileSync(path.join(dir, 'docs/a.md'), 'a\n');
  writeFileSync(path.join(dir, 'docs/fora.md'), 'fora\n'); writeFileSync(path.join(dir, 'docs/banco/adm-bairros.md'), 'lido por teste\n');
  writeFileSync(path.join(dir, 'src/x.ts'), 'export const x = 1;\n');
  g(dir, 'add', '-A'); g(dir, 'commit', '-q', '-m', 'base');
  const base = g(dir, 'rev-parse', 'HEAD');
  g(dir, 'checkout', '-q', '-b', 'pr');
  mudar(dir);
  g(dir, 'add', '-A'); g(dir, 'commit', '-q', '-m', 'pr');
  g(dir, 'checkout', '-q', '--detach', base);
  g(dir, 'merge', '-q', '--no-ff', '-m', 'merge', 'pr');
  const sha = g(dir, 'rev-parse', 'HEAD');
  return { dir, base, sha, fim: () => rmSync(dir, { recursive: true, force: true }) };
}
const rodar = (c: { dir: string; base: string; sha: string }, extra: Record<string, string> = {}) =>
  principal({ EVENTO: 'pull_request', SHA_EVENTO: c.sha, BASE_EVENTO: c.base, ...extra }, c.dir);

test('CI-MIN (a): PR só de documentação da lista vai pelo leve, vinculado ao SHA testado', () => {
  const c = cenario((d) => { writeFileSync(path.join(d, 'docs/a.md'), 'a2\n'); writeFileSync(path.join(d, 'KANBAN.md'), 'q2\n'); });
  try { const r = rodar(c); assert.equal(r.caminho, 'leve', r.motivo); assert.equal(r.sha, c.sha); } finally { c.fim(); }
});

test('CI-MIN (b): PR misto (documento + src) vai pelo completo', () => {
  const c = cenario((d) => { writeFileSync(path.join(d, 'docs/a.md'), 'a2\n'); writeFileSync(path.join(d, 'src/x.ts'), 'export const x = 2;\n'); });
  try { assert.equal(rodar(c).caminho, 'completo'); } finally { c.fim(); }
});

test('CI-MIN (c): arquivo desconhecido (fora da lista) vai pelo completo', () => {
  const c = cenario((d) => { writeFileSync(path.join(d, 'docs/fora.md'), 'f2\n'); });
  try { const r = rodar(c); assert.equal(r.caminho, 'completo'); assert.match(r.motivo, /fora da lista leve/); } finally { c.fim(); }
});

test('CI-MIN (d): renomeação nos dois sentidos vai pelo completo', () => {
  const de = cenario((d) => { execFileSync('git', ['mv', 'docs/a.md', 'docs/fora-novo.md'], { cwd: d }); });
  const para = cenario((d) => { execFileSync('git', ['mv', 'docs/fora.md', 'docs/b.md'], { cwd: d }); });
  try {
    assert.equal(rodar(de).caminho, 'completo', 'de dentro da lista para fora');
    assert.equal(rodar(para).caminho, 'completo', 'de fora da lista para dentro');
  } finally { de.fim(); para.fim(); }
});

test('CI-MIN (e): mudança do próprio filtro vai pelo completo (mesmo acrescentando à lista)', () => {
  const c = cenario((d) => {
    writeFileSync(path.join(d, '.github/ci-leve.txt'), '# lista\nKANBAN.md\ndocs/a.md\ndocs/b.md\ndocs/fora.md\n');
    writeFileSync(path.join(d, 'docs/fora.md'), 'f2\n');
  });
  try { const r = rodar(c); assert.equal(r.caminho, 'completo'); assert.match(r.motivo, /\.github\//); } finally { c.fim(); }
});

test('CI-MIN (f): documento consumido por teste fica fora da lista leve e vai pelo completo', () => {
  const c = cenario((d) => { writeFileSync(path.join(d, 'docs/banco/adm-bairros.md'), 'mudou\n'); });
  try { assert.equal(rodar(c).caminho, 'completo'); } finally { c.fim(); }
  const lista = lerLista(readFileSync(path.join(RAIZ, '.github/ci-leve.txt'), 'utf8'));
  for (const lido of ['CLAUDE.md', 'README.md', 'tarefas/README.md', 'docs/banco/acao-deriva.md', 'docs/banco/adm-bairros.md',
    'docs/banco/ensaio-restauracao-03-12.md', 'docs/testes/alvo-local-e-login.md', 'supabase/producao/plano-fase-producao.md',
    'supabase/reparo-historico.md']) assert.ok(!lista.has(lido), `${lido} é lido por teste ou roteiro e não pode estar na lista leve`);
  for (const l of lista) {
    assert.ok(existsSync(path.join(RAIZ, l)), `${l} da lista leve não existe`);
    assert.ok(!/^(\.github|supabase|scripts|src|tests)\//.test(l), `${l} não pode estar na lista leve`);
  }
});

test('CI-MIN: a revisão da lista (.github/ci-leve-revisao.md) cobre exatamente os documentos da lista, todos com decisão', () => {
  const lista = lerLista(readFileSync(path.join(RAIZ, '.github/ci-leve.txt'), 'utf8'));
  const rev = readFileSync(path.join(RAIZ, '.github/ci-leve-revisao.md'), 'utf8').replace(/\r\n/g, '\n');
  const linhas = [...rev.matchAll(/^\| `([^`]+)` \|.*\| (fica|sai) \|$/gm)];
  assert.deepEqual(new Set(linhas.map((m) => m[1])), lista, 'a tabela da revisão e a lista leve têm de ter os mesmos documentos');
  for (const m of linhas) assert.equal(m[2], 'fica', `${m[1]} marcado para sair continua na lista`);
});

test('CI-MIN (g): erro na listagem ou na base vai pelo completo', () => {
  const c = cenario((d) => { writeFileSync(path.join(d, 'docs/a.md'), 'a2\n'); });
  try {
    assert.equal(rodar(c, { BASE_EVENTO: 'f'.repeat(40) }).caminho, 'completo', 'base do evento diferente da base do diff');
    assert.equal(rodar(c, { SHA_EVENTO: 'e'.repeat(40) }).caminho, 'completo', 'checkout diferente do SHA do evento');
    g(c.dir, 'checkout', '-q', '--detach', c.base);   // checkout sem commit de merge
    assert.equal(rodar(c, { SHA_EVENTO: c.base }).caminho, 'completo', 'sem commit de merge');
  } finally { c.fim(); }
  assert.equal(principal({ EVENTO: 'pull_request', SHA_EVENTO: 'x', BASE_EVENTO: 'y' }, path.join(os.tmpdir(), 'nao-existe-ci-min')).caminho, 'completo');
  assert.throws(() => lerNameStatusZ('M\0'), /truncado/);
  assert.throws(() => lerNameStatusZ('Z\0a\0'), /status inesperado/);
  assert.throws(() => lerLista('docs/*.md\n'), /curinga/);
});

test('CI-MIN: .github/, supabase/, scripts/, src/ e tests/ vão pelo completo mesmo se alguém os puser na lista', () => {
  for (const c of ['.github/workflows/ci.yml', 'supabase/migrations/x.sql', 'scripts/ci/caminho.mjs', 'src/lib/x.ts', 'tests/x.test.ts']) {
    const r = decidir({ evento: 'pull_request', shaEvento: 's', checkout: 's', baseEvento: 'b', baseDiff: 'b',
      registros: [{ status: 'M', caminhos: [c] }], lista: new Set([c]) });
    assert.equal(r.caminho, 'completo', c); assert.match(r.motivo, /exige o completo/);
  }
});

test('CI-MIN: push (main) é sempre completo; lista vazia é completo', () => {
  const l = new Set(['docs/a.md']);
  const regs = [{ status: 'M', caminhos: ['docs/a.md'] }];
  assert.equal(decidir({ evento: 'push', shaEvento: 's', checkout: 's', baseEvento: 'b', baseDiff: 'b', registros: regs, lista: l }).caminho, 'completo');
  assert.equal(decidir({ evento: 'pull_request', shaEvento: 's', checkout: 's', baseEvento: 'b', baseDiff: 'b', registros: [], lista: l }).caminho, 'completo');
  assert.equal(decidir({ evento: 'pull_request', shaEvento: 's', checkout: 's', baseEvento: 'b', baseDiff: 'b', registros: regs, lista: l }).caminho, 'leve');
});

test('CI-MIN: o resultado exige sucesso de todos os passos do caminho; pulado, falha ou cancelado nunca vira sucesso', () => {
  const tudo = (ids: string[], o = 'success') => Object.fromEntries(ids.map((i) => [i, { outcome: o, conclusion: o }]));
  assert.ok(avaliar({ caminho: 'completo', shaDecidido: 'a', shaFinal: 'a', passos: tudo(PASSOS_COMPLETO) }).ok);
  assert.ok(avaliar({ caminho: 'leve', shaDecidido: 'a', shaFinal: 'a', passos: tudo(PASSOS_LEVE) }).ok);
  for (const ruim of ['skipped', 'failure', 'cancelled']) {
    const p = tudo(PASSOS_COMPLETO); p.e2e = { outcome: ruim, conclusion: ruim };
    assert.ok(!avaliar({ caminho: 'completo', shaDecidido: 'a', shaFinal: 'a', passos: p }).ok, `e2e ${ruim}`);
  }
  const semE2e = tudo(PASSOS_COMPLETO); delete (semE2e as Record<string, unknown>).e2e;
  assert.ok(!avaliar({ caminho: 'completo', shaDecidido: 'a', shaFinal: 'a', passos: semE2e }).ok, 'passo que não rodou');
  assert.ok(!avaliar({ caminho: 'completo', shaDecidido: 'a', shaFinal: 'b', passos: tudo(PASSOS_COMPLETO) }).ok, 'SHA diferente');
  assert.ok(!avaliar({ caminho: '', shaDecidido: 'a', shaFinal: 'a', passos: tudo(PASSOS_COMPLETO) }).ok, 'caminho vazio');
  assert.ok(!avaliar({ caminho: 'leve', shaDecidido: 'a', shaFinal: 'a', passos: { ...tudo(PASSOS_LEVE), alvo: { outcome: 'skipped' } } }).ok);
});

test('CI-MIN: sanitização com canários (cupom, telefone, ref, e-mail); só a lista explícita sobe; desligada, reprova', () => {
  const raiz = mkdtempSync(path.join(os.tmpdir(), 'ci-min-san-'));
  const saida = path.join(raiz, 'saida'); const saida2 = path.join(raiz, 'saida2');
  const can = { cupom: 'CANARIOCUPOM77', fone: '(00) 90000-0000', ref: 'qwertyuiopasdfghjklz', email: 'canario.teste@exemplo.invalid' };
  const texto = `cupom ${can.cupom} tel ${can.fone} url https://${can.ref}.supabase.co/rest/v1 mail ${can.email}`;
  try {
    mkdirSync(path.join(raiz, 'test-results/caso-1'), { recursive: true });
    writeFileSync(path.join(raiz, 'playwright-results.json'), JSON.stringify({ erro: texto }));
    writeFileSync(path.join(raiz, 'test-results/caso-1/error-context.md'), texto);
    writeFileSync(path.join(raiz, 'test-results/caso-1/test-failed-1.png'), 'png');
    writeFileSync(path.join(raiz, 'servidor.log'), texto);
    const canarios = [can.cupom, can.fone, can.ref, can.email];
    const r = sanitizar({ raiz, saida, cupons: [can.cupom], hostSupabase: '', canarios });
    assert.ok(r.ok, r.problemas.join('; '));
    assert.deepEqual(r.arquivos, ['playwright-results.json', 'test-results/caso-1/error-context.md']);
    const subiu = readFileSync(path.join(saida, 'playwright-results.json'), 'utf8') + readFileSync(path.join(saida, 'test-results/caso-1/error-context.md'), 'utf8');
    for (const c of canarios) assert.ok(!subiu.includes(c), 'canário sobrou');
    assert.ok(!existsSync(path.join(saida, 'servidor.log')) && !existsSync(path.join(saida, 'test-results/caso-1/test-failed-1.png')));
    const ruim = sanitizar({ raiz, saida: saida2, cupons: [can.cupom], hostSupabase: '', canarios, desligar: true });
    assert.ok(!ruim.ok);
    for (const tipo of ['canario', 'cupom', 'email', 'ref-supabase', 'telefone']) assert.match(ruim.problemas.join(' '), new RegExp(tipo));
    for (const c of canarios) assert.ok(!ruim.problemas.join(' ').includes(c), 'o relatório não mostra o valor');
    const host = sanitizar({ raiz, saida: path.join(raiz, 's3'), cupons: [], hostSupabase: `${can.ref}.supabase.co`, canarios: [can.ref] });
    assert.ok(host.ok, 'o ref do host do ambiente também sai');
    rmSync(path.join(raiz, 'playwright-results.json')); rmSync(path.join(raiz, 'test-results'), { recursive: true });
    assert.ok(!sanitizar({ raiz, saida: path.join(raiz, 's4'), cupons: [], hostSupabase: '', canarios: [] }).ok, 'nada a subir = reprova');
  } finally { rmSync(raiz, { recursive: true, force: true }); }
});

test('CI-MIN: dados do git saem do relatório (commit, PR, diff); JSON ilegível ou diff no error-context reprova', () => {
  const raiz = mkdtempSync(path.join(os.tmpdir(), 'ci-min-git-'));
  const diff = 'diff --git a/src/x.ts b/src/x.ts\n@@ -1,2 +1,3 @@\n+export const x = 2;';
  const rel = {
    config: { metadata: {
      gitCommit: { hash: 'a'.repeat(40), author: { name: 'Pessoa Teste', email: 'pessoa@teste.invalid' }, subject: 'assunto' },
      gitDiff: diff, ci: { prTitle: 'título do PR', prHref: 'https://exemplo.invalid/pr/1' }, actualWorkers: 1 } },
    suites: [{ title: 'a', specs: [{ title: 'b', tests: [{ results: [{ status: 'failed', localDiff: diff, error: { message: 'falhou' } }] }] }] }],
  };
  try {
    mkdirSync(path.join(raiz, 'test-results/caso'), { recursive: true });
    writeFileSync(path.join(raiz, 'playwright-results.json'), JSON.stringify(rel));
    writeFileSync(path.join(raiz, 'test-results/caso/error-context.md'), '# Error details\nfalhou\n');
    const r = sanitizar({ raiz, saida: path.join(raiz, 's1'), cupons: [], hostSupabase: '', canarios: [] });
    assert.ok(r.ok, r.problemas.join('; '));
    const saiu = readFileSync(path.join(raiz, 's1/playwright-results.json'), 'utf8');
    for (const proibido of ['gitCommit', 'gitDiff', 'prTitle', 'localDiff', 'diff --git', '@@ -1,2', 'Pessoa Teste', 'título do PR'])
      assert.ok(!saiu.includes(proibido), `${proibido} sobrou no artefato`);
    assert.equal(JSON.parse(saiu).config.metadata.actualWorkers, 1, 'o resto do metadata fica');
    assert.deepEqual(r.removidosGit.sort(), ['playwright-results.json.config.metadata.ci', 'playwright-results.json.config.metadata.gitCommit',
      'playwright-results.json.config.metadata.gitDiff', 'playwright-results.json.suites[0].specs[0].tests[0].results[0].localDiff'].sort());
    // desligada: os dados do git ficam e a conferência reprova por eles
    const des = sanitizar({ raiz, saida: path.join(raiz, 's2'), cupons: [], hostSupabase: '', canarios: [], desligar: true });
    assert.ok(!des.ok); assert.match(des.problemas.join(' '), /git \(metadata\.gitCommit\)/); assert.match(des.problemas.join(' '), /git \(texto de diff\)/);
    // diff no error-context.md (não dá para remover com segurança): reprova
    writeFileSync(path.join(raiz, 'test-results/caso/error-context.md'), `# Local changes\n\n${diff.replace(/\\n/g, '\n')}\n`);
    const ec = sanitizar({ raiz, saida: path.join(raiz, 's3'), cupons: [], hostSupabase: '', canarios: [] });
    assert.ok(!ec.ok); assert.match(ec.problemas.join(' '), /error-context\.md: git \(texto de diff\)/);
    // JSON ilegível: reprova e nada é escrito para ele
    writeFileSync(path.join(raiz, 'test-results/caso/error-context.md'), '# Error details\nfalhou\n');
    writeFileSync(path.join(raiz, 'playwright-results.json'), '{"config": {"metadata": {"gitDiff": "x"');
    const il = sanitizar({ raiz, saida: path.join(raiz, 's4'), cupons: [], hostSupabase: '', canarios: [] });
    assert.ok(!il.ok); assert.match(il.problemas.join(' '), /JSON ilegível/);
    assert.ok(!existsSync(path.join(raiz, 's4/playwright-results.json')));
    assert.deepEqual(restosDeGit('a.json', '{"config":{"metadata":{"gitCommit":{}}}}'), ['metadata.gitCommit']);
    assert.deepEqual(tirarGit('a.md', 'texto').removidos, []);
  } finally { rmSync(raiz, { recursive: true, force: true }); }
});

test('CI-MIN: o playwright.config não captura dados do git (commit e diff desligados)', () => {
  const c = readFileSync(path.join(RAIZ, 'playwright.config.ts'), 'utf8');
  assert.match(c, /\n {2}captureGitInfo: \{ commit: false, diff: false \},/);
});

test('CI-MIN: o workflow segue o desenho (sem filtro no gatilho, upload só com E2E em falha E sanitização OK, main sem cancelamento)', () => {
  const y = readFileSync(path.join(RAIZ, '.github/workflows/ci.yml'), 'utf8').replace(/\r\n/g, '\n');   // no Windows o checkout pode vir em CRLF
  assert.ok(!/^\s*(paths|paths-ignore|branches-ignore):/m.test(y.split('jobs:')[0]), 'sem filtro de caminho no gatilho');
  assert.match(y, /^on:\n {2}push:\n {4}branches: \[main, 'claude\/\*\*'\]\n {2}pull_request:\n/m);
  assert.match(y, /cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}/);
  assert.match(y, /github\.event_name == 'pull_request' && format\('pr-\{0\}', github\.event\.pull_request\.number\) \|\| github\.sha/);
  const upload = y.slice(y.indexOf('- name: Upload do relatório sanitizado'));
  assert.match(upload, /if: \$\{\{ !cancelled\(\) && steps\.e2e\.outcome == 'failure' && steps\.sanitizar\.outcome == 'success' \}\}/);
  assert.match(upload, /path: artefato-sanitizado\/\n/); assert.match(upload, /retention-days: 1\n/);
  assert.ok(!/servidor\.log|build\.log|playwright-report|test-results/.test(upload.split('- name: Resultado')[0]), 'nada além da pasta sanitizada');
  assert.equal((y.match(/uses: actions\/upload-artifact/g) || []).length, 1, 'um único upload');
  for (const id of new Set([...PASSOS_COMPLETO, ...PASSOS_LEVE])) assert.match(y, new RegExp(`\\n {8}id: ${id}\\n`), `passo ${id} no workflow`);
  for (const id of PASSOS_COMPLETO.filter((i) => !PASSOS_LEVE.includes(i) && i !== 'test12'))
    assert.match(y, new RegExp(`id: ${id}\\n {8}if: steps\\.caminho\\.outputs\\.caminho == 'completo'\\n`), `${id} só no completo`);
  assert.match(y, /- name: Resultado[^\n]*\n {8}if: always\(\)\n/);
});
