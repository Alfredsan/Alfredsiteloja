#!/usr/bin/env node
/* CI-MIN (12/12): decide o caminho do job `ci` (leve ou completo). O CI COMPLETO é o padrão: qualquer dúvida roda o completo.
   Regras (card CI-MIN e parecer do ChatGPT):
   - só PR (pull_request) pode ir pelo leve; push (main) é sempre completo;
   - a decisão fica VINCULADA ao SHA testado: o checkout (HEAD) tem de ser o SHA do evento, e o diff é calculado no próprio
     checkout (HEAD^1..HEAD do commit de merge do PR), com HEAD^1 igual à base do evento; revisões diferentes = completo;
   - erro ao listar ou identificar a base = completo; lista vazia = completo;
   - lista POSITIVA de arquivos exatos (.github/ci-leve.txt); qualquer caminho fora dela = completo; renomeação e cópia exigem
     os DOIS caminhos na lista;
   - mudança em .github/, supabase/, scripts/, src/ ou tests/ = completo, inclusive a própria lista e este arquivo.
   Uso no CI: node scripts/ci/caminho.mjs  (lê EVENTO, SHA_EVENTO, BASE_EVENTO; escreve caminho, motivo e sha no GITHUB_OUTPUT). */
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const PREFIXOS_COMPLETOS = ['.github/', 'supabase/', 'scripts/', 'src/', 'tests/'];

/** Lê a lista positiva: um caminho exato por linha; ignora vazias e comentários; recusa curinga. */
export function lerLista(texto) {
  const lista = new Set();
  for (const bruta of texto.split(/\r?\n/)) {
    const l = bruta.trim();
    if (!l || l.startsWith('#')) continue;
    if (/[*?[\]{}]/.test(l)) throw new Error(`curinga na lista leve: ${l}`);
    lista.add(l);
  }
  return lista;
}

/** Converte a saída de `git diff --name-status -z -M` em registros { status, caminhos[] }. */
export function lerNameStatusZ(saida) {
  const p = saida.split('\0');
  if (p.length && p[p.length - 1] === '') p.pop();
  const regs = [];
  for (let i = 0; i < p.length;) {
    const status = p[i++];
    if (!/^[ACDMRTUXB][0-9]*$/.test(status)) throw new Error(`status inesperado no diff: ${JSON.stringify(status)}`);
    const n = /^[RC]/.test(status) ? 2 : 1;
    const caminhos = p.slice(i, i + n);
    if (caminhos.length !== n || caminhos.some((c) => !c)) throw new Error('diff truncado');
    regs.push({ status, caminhos });
    i += n;
  }
  return regs;
}

/** Decisão pura. Devolve { caminho: 'leve' | 'completo', motivo }. */
export function decidir({ evento, shaEvento, checkout, baseEvento, baseDiff, registros, lista, erro }) {
  const completo = (motivo) => ({ caminho: 'completo', motivo });
  if (erro) return completo(`erro ao calcular o diff (${erro})`);
  if (evento !== 'pull_request') return completo(`evento ${evento || '?'}: só PR pode ir pelo leve`);
  if (!shaEvento || !checkout || checkout !== shaEvento) return completo('o checkout não é o SHA do evento');
  if (!baseEvento || !baseDiff || baseDiff !== baseEvento) return completo('a base do diff não é a base do evento');
  if (!registros || registros.length === 0) return completo('lista de arquivos vazia');
  for (const { caminhos } of registros) {
    for (const c of caminhos) {
      if (PREFIXOS_COMPLETOS.some((pre) => c.startsWith(pre))) return completo(`${c} exige o completo`);
      if (!lista.has(c)) return completo(`${c} fora da lista leve`);
    }
  }
  return { caminho: 'leve', motivo: `${registros.length} arquivo(s), todos na lista leve` };
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

export function principal(env = process.env, raiz = process.cwd()) {
  const evento = env.EVENTO, shaEvento = env.SHA_EVENTO, baseEvento = env.BASE_EVENTO;
  let checkout = '', baseDiff = '', registros = [], lista = new Set(), erro = '';
  try {
    checkout = git(['-C', raiz, 'rev-parse', 'HEAD']).trim();
    if (evento === 'pull_request') {
      const pais = git(['-C', raiz, 'rev-list', '--parents', '-n', '1', 'HEAD']).trim().split(' ');
      if (pais.length !== 3) throw new Error('o checkout não é um commit de merge com dois pais');
      baseDiff = pais[1];
      registros = lerNameStatusZ(git(['-C', raiz, 'diff', '--name-status', '-z', '-M', '--no-color', `${baseDiff}`, 'HEAD']));
      lista = lerLista(readFileSync(`${raiz}/.github/ci-leve.txt`, 'utf8'));
    }
  } catch (e) {
    erro = String(e.message || e).split('\n')[0];
  }
  const r = decidir({ evento, shaEvento, checkout, baseEvento, baseDiff, registros, lista, erro });
  return { ...r, sha: checkout };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const r = principal();
  console.log(`caminho=${r.caminho} | ${r.motivo} | sha=${r.sha || '?'}`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `caminho=${r.caminho}\nsha=${r.sha}\n`);
  }
}
