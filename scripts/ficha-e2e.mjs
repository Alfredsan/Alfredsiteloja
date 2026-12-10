/* SEG-03, fatia 2 (docs/banco/acao-deriva.md, seção 9, "E2E da homologação"; testes T14 e T27).
   O lançador do E2E da homologação (scripts/e2e-homolog.mjs) EXIGE e CONSOME a ficha que
   `scripts/banco/supabase-alvo.sh homolog deriva --para-e2e` grava, ao lado do registro, quando não há deriva.

   Ordem (v3 do desenho):
     1. reivindica a ficha mais recente da pasta do registro criando deriva-e2e-<id>.ficha.usada como LINK EXCLUSIVO
        (fs.linkSync, na mesma pasta: falha com EEXIST se a .usada já existir, e com ENOENT se a original já tiver saído)
        e só então apaga a original. Só segue quem criou a .usada. Ficha reivindicada e depois reprovada continua .usada.
        Por que não rename (o desenho v3 dizia rename): no T27, no Windows, dois renames da mesma ficha ao mesmo tempo
        deram sucesso aos dois lançadores (repetição 25 de 50, em 10/12). A criação do link é exclusiva no NTFS e no POSIX;
     2. valida: id igual ao do nome; trava_efetiva=sim; dentro do prazo (e prazo não maior que 30 min); commit igual ao
        HEAD, HEAD igual ao origin/main e árvore limpa; referencia_sha256 igual à do SHA256SUMS do HEAD; uma linha no
        registro com o mesmo id, resultado=nenhuma, o mesmo commit, a mesma referência e a mesma saída.
   Recusa = RecusaFicha (o lançador sai com 2 e não sobe nada). As mensagens não trazem o conteúdo do registro.
   LIMITE DECLARADO: é trava de PROCEDIMENTO, não de segurança. A ficha é um arquivo local que quem tem acesso à máquina
   pode forjar; o que ela impede é rodar o E2E esquecendo a deriva, ou com uma deriva velha. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const VALIDADE_FICHA_MS = 30 * 60 * 1000;   // igual ao VALIDADE_FICHA_S=1800 do wrapper (muda só por PR, nos dois)
export const REGISTRO_PADRAO = 'C:/projetos/backups-supabase/registro-correcoes.log';   // REGISTRO_PADRAO do wrapper
const COMANDO = 'scripts/banco/supabase-alvo.sh homolog deriva --para-e2e';
const NOME_FICHA = /^deriva-e2e-([0-9a-f]{24})\.ficha$/;

export class RecusaFicha extends Error {}
const recusa = (motivo) => { throw new RecusaFicha(motivo); };

/** Caminho do registro: REGISTRO_CORRECOES (o mesmo do wrapper; aceita /c/... do Git Bash) ou o padrão. */
export function caminhoRegistro(ambiente = process.env) {
  const bruto = ambiente.REGISTRO_CORRECOES || REGISTRO_PADRAO;
  return process.platform === 'win32' ? bruto.replace(/^\/([a-z])\//i, (_, d) => `${d.toUpperCase()}:/`) : bruto;
}

/** Estado do git do checkout (sem rede): HEAD, origin/main local e árvore limpa (inclui arquivos não rastreados). */
export function estadoGit(raiz) {
  const git = (...a) => execFileSync('git', a, { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  let origemMain = '';
  try { origemMain = git('rev-parse', '--verify', '--quiet', 'origin/main'); } catch { /* sem origin/main: recusa adiante */ }
  return { head: git('rev-parse', 'HEAD'), origemMain, limpo: git('status', '--porcelain', '--untracked-files=all') === '' };
}

/** SHA-256 da referência da homologação registrado no SHA256SUMS do HEAD (o versionado, não a cópia de trabalho). */
export function referenciaRegistrada(raiz) {
  const sums = execFileSync('git', ['show', 'HEAD:supabase/conferencia/SHA256SUMS'],
    { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const achados = sums.split(/\r?\n/).map((l) => l.match(/^([0-9a-f]{64}) [ *](\S+)\s*$/))
    .filter((m) => m && m[2] === 'referencia-homolog.txt').map((m) => m[1]);
  if (achados.length !== 1) recusa('referencia-homolog.txt não está registrada uma única vez no SHA256SUMS do HEAD');
  return achados[0];
}

function lerCampos(texto) {
  const campos = {};
  for (const linha of texto.split(/\r?\n/)) {
    const i = linha.indexOf('=');
    if (i > 0) campos[linha.slice(0, i)] = linha.slice(i + 1);
  }
  return campos;
}

/** Passo 1: escolhe a ficha mais recente e a reivindica por link exclusivo. Devolve { id, usada }. */
function reivindicar(dir) {
  let nomes = [];
  try { nomes = fs.readdirSync(dir); } catch { recusa(`a pasta do registro (${dir}) não existe ou não pode ser lida`); }
  const fichas = nomes.filter((n) => NOME_FICHA.test(n))
    .map((n) => { try { return { n, t: fs.statSync(path.join(dir, n)).mtimeMs }; } catch { return null; } })
    .filter(Boolean).sort((a, b) => b.t - a.t);
  if (!fichas.length) recusa(`não há ficha do E2E em ${dir}. Rode antes: ${COMANDO} (vale 30 minutos, uso único)`);
  const nome = fichas[0].n;
  const origem = path.join(dir, nome);
  const usada = `${origem}.usada`;
  try { fs.linkSync(origem, usada); }   // exclusivo: só um lançador cria a .usada
  catch { recusa(`a ficha ${nome} já foi usada ou reivindicada por outro lançador. Rode uma deriva nova: ${COMANDO}`); }
  try { fs.unlinkSync(origem); } catch (e) { if (e?.code !== 'ENOENT') recusa(`não deu para retirar a ficha ${nome} da pasta`); }
  return { id: nome.match(NOME_FICHA)[1], usada };
}

/**
 * Exige e consome a ficha. `registro`: caminho do registro (a ficha fica na mesma pasta). `raiz`: o checkout; dele saem,
 * DEPOIS da reivindicação, o estado do git e a referência do SHA256SUMS do HEAD, se `git` e `referenciaSha256` não vierem
 * (o teste os injeta). `agora`: ms. Devolve { id } ou recusa.
 */
export function exigirFicha({ registro, raiz, referenciaSha256, git, agora = Date.now() }) {
  const dir = path.dirname(registro);
  const { id, usada } = reivindicar(dir);   // antes de validar o resto: com dois lançadores, no máximo um passa daqui
  const f = lerCampos(fs.readFileSync(usada, 'utf8'));
  if (!git) {
    try { git = estadoGit(raiz); } catch { recusa('não deu para ler o estado do git do checkout'); }
  }
  if (!referenciaSha256) {
    try { referenciaSha256 = referenciaRegistrada(raiz); }
    catch (e) { if (e instanceof RecusaFicha) throw e; recusa('não deu para ler o SHA256SUMS do HEAD'); }
  }

  if (f.id !== id) recusa(`o id dentro da ficha não bate com o id do nome (${id})`);
  if (f.trava_efetiva !== 'sim') {
    recusa('a ficha não tem trava_efetiva=sim (gravada antes da fatia 2?). Rode uma deriva nova: ' + COMANDO);
  }
  const criada = Date.parse(f.criada_utc ?? '');
  const expira = Date.parse(f.expira_utc ?? '');
  if (!Number.isFinite(criada) || !Number.isFinite(expira)) recusa('a ficha não tem criada_utc e expira_utc válidos');
  if (expira - criada > VALIDADE_FICHA_MS || expira <= criada) recusa('o prazo da ficha passa de 30 minutos (ficha fora do padrão)');
  if (criada > agora + 60_000) recusa('a ficha foi criada no futuro (relógio da máquina?)');
  if (agora >= expira) recusa(`a ficha venceu em ${f.expira_utc}. Rode uma deriva nova: ${COMANDO}`);

  if (!git.origemMain) recusa('origin/main não existe neste checkout');
  if (git.head !== git.origemMain) recusa('o HEAD difere do origin/main; o E2E só roda o que já está no origin/main');
  if (!git.limpo) recusa('a árvore não está limpa (há mudança ou arquivo não rastreado); o E2E roda só o que está no commit');
  if (f.commit !== git.head) recusa('a ficha é de outro commit (a deriva tem de ser do mesmo commit do E2E)');
  if (f.referencia_sha256 !== referenciaSha256) recusa('a ficha é de outra referência (SHA-256 diferente do SHA256SUMS)');

  let texto = '';
  try { texto = fs.readFileSync(registro, 'utf8'); } catch { recusa(`não deu para ler o registro (${registro})`); }
  const linhas = texto.split(/\r?\n/).filter((l) => / deriva /.test(l) && l.split(' ').includes(`ficha=${id}`));
  const campos = linhas.length === 1 ? lerCampos(linhas[0].split(' ').join('\n')) : null;
  if (!campos || campos.resultado !== 'nenhuma' || campos.alvo !== 'homolog' || campos.commit !== f.commit ||
      campos.referencia_sha256 !== f.referencia_sha256 || campos.saida_sha256 !== f.saida_sha256) {
    recusa(`o registro não tem uma (e só uma) linha da ficha ${id} com alvo=homolog, resultado=nenhuma, o mesmo commit, ` +
      'a mesma referência e a mesma saída');
  }
  return { id };
}
