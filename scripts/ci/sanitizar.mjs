#!/usr/bin/env node
/* CI-MIN (12/12): prepara o artefato do Playwright só quando o E2E falhou. Copia SÓ os arquivos de uma lista explícita
   (playwright-results.json e os error-context.md de test-results/), troca dado sensível por marcador e CONFERE o resultado.
   Se sobrar qualquer dado sensível ou qualquer canário, sai com 1 e o upload (que exige este passo com sucesso) é pulado.
   Nunca entram: servidor.log, build.log, prints (imagem não dá para sanitizar), traces e o relatório HTML.
   Também tira do JSON os dados do git (commit, PR e diff) e reprova se sobrar resto ou se não der para tirar com segurança.
   Detecta: códigos de cupom (src/data/cardapio.json + CUPONS_EXTRA), e-mail, telefone BR, ref do Supabase (20 letras antes
   de .supabase.co e o host de NEXT_PUBLIC_SUPABASE_URL), JWT, chaves sb_secret_/sb_publishable_ e os CANARIOS do ambiente.
   Uso: node scripts/ci/sanitizar.mjs <pasta de saída>   (roda na raiz do repositório) */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Arquivos permitidos, relativos à raiz: o JSON do reporter e os error-context.md. Nada além disso sobe. */
export function listarPermitidos(raiz) {
  const out = [];
  if (existsSync(path.join(raiz, 'playwright-results.json'))) out.push('playwright-results.json');
  const base = path.join(raiz, 'test-results');
  const andar = (d) => {
    if (!existsSync(d)) return;
    for (const n of readdirSync(d)) {
      const p = path.join(d, n);
      const s = statSync(p);
      if (s.isDirectory()) andar(p);
      else if (n === 'error-context.md') out.push(path.relative(raiz, p).split(path.sep).join('/'));
    }
  };
  andar(base);
  return out.sort();
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function detectores({ cupons = [], hostSupabase = '', canarios = [] } = {}) {
  const d = [
    ['email', /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g],
    ['telefone', /(?:\+?55[\s-]?)?\(?\b\d{2}\)?[\s-]?9\d{4}[\s-]?\d{4}\b/g],
    ['ref-supabase', /\b[a-z]{20}(?=\.supabase\.(?:co|com|in)\b)/g],
    ['jwt', /eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g],
    ['chave-supabase', /sb_(?:secret|publishable)_[A-Za-z0-9_-]{10,}/g],
  ];
  const ref = (hostSupabase.match(/^([a-z]{20})\./) || [])[1];
  if (ref) d.push(['ref-supabase', new RegExp(esc(ref), 'g')]);
  for (const c of cupons.filter((x) => x && x.length >= 3)) d.push(['cupom', new RegExp(`\\b${esc(c)}\\b`, 'gi')]);
  for (const c of canarios.filter(Boolean)) d.push(['canario', new RegExp(esc(c), 'gi')]);
  return d;
}

export function sanitizarTexto(texto, dets) {
  let t = texto;
  for (const [tipo, re] of dets) if (tipo !== 'canario') t = t.replace(re, `[${tipo}]`);
  return t;
}

/** Tipos que ainda aparecem no texto (vazio = limpo). Nunca devolve o valor. */
export function achados(texto, dets) {
  const tipos = new Set();
  for (const [tipo, re] of dets) { re.lastIndex = 0; if (re.test(texto)) tipos.add(tipo); re.lastIndex = 0; }
  return [...tipos].sort();
}

/* Dados do git no relatório (piloto do CI-MIN, 12/12): o JSON do Playwright pode trazer, em config.metadata, o commit
   (gitCommit: autor, e-mail, mensagem), o PR (ci) e o DIFF inteiro (gitDiff). A origem é desligada no playwright.config
   (captureGitInfo); aqui é a segunda camada: remove esses campos e qualquer chave com "diff" no nome, em qualquer nível.
   Se o JSON não puder ser lido, não dá para remover com segurança: reprova. Depois confere que não sobrou resto de git. */
const CHAVES_GIT_METADATA = ['gitCommit', 'gitDiff', 'ci'];
const CHAVE_DIFF = /diff/i;
const TEXTO_DIFF = /diff --git a\/|@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@|^#+ *(?:local changes|git diff)/im;

function andarChaves(o, visita, caminho = '') {
  if (Array.isArray(o)) o.forEach((v, i) => andarChaves(v, visita, `${caminho}[${i}]`));
  else if (o && typeof o === 'object') for (const k of Object.keys(o)) { const c = `${caminho}.${k}`; if (visita(o, k, c) !== 'removido') andarChaves(o[k], visita, c); }
}

/** Remove os dados do git de um arquivo permitido. Devolve { texto, removidos } ou { erro }. */
export function tirarGit(rel, bruto) {
  if (!rel.endsWith('.json')) return { texto: bruto, removidos: [] };
  let j;
  try { j = JSON.parse(bruto); } catch { return { erro: 'JSON ilegível: não dá para remover os dados do git com segurança' }; }
  const removidos = [];
  const md = j && j.config && j.config.metadata;
  if (md && typeof md === 'object') for (const k of CHAVES_GIT_METADATA) if (k in md) { delete md[k]; removidos.push(`.config.metadata.${k}`); }
  andarChaves(j, (o, k, c) => { if (CHAVE_DIFF.test(k)) { delete o[k]; removidos.push(c); return 'removido'; } return undefined; });
  return { texto: JSON.stringify(j, null, 2), removidos };
}

/** Restos de git que ainda aparecem (vazio = limpo). */
export function restosDeGit(rel, texto) {
  const restos = [];
  if (rel.endsWith('.json')) {
    try {
      const j = JSON.parse(texto);
      const md = j && j.config && j.config.metadata;
      if (md && typeof md === 'object') for (const k of CHAVES_GIT_METADATA) if (k in md) restos.push(`metadata.${k}`);
      andarChaves(j, (_o, k) => { if (CHAVE_DIFF.test(k)) restos.push(`chave ${k}`); return undefined; });
    } catch { restos.push('JSON ilegível'); }
  }
  if (TEXTO_DIFF.test(texto)) restos.push('texto de diff');
  return [...new Set(restos)];
}

/** Sanitiza os permitidos de `raiz` para `saida` e confere. desligar = só para o teste provar que a conferência reprova. */
export function sanitizar({ raiz, saida, cupons, hostSupabase, canarios, desligar = false }) {
  const dets = detectores({ cupons, hostSupabase, canarios });
  const arquivos = listarPermitidos(raiz);
  const problemas = [];
  const removidosGit = [];
  for (const rel of arquivos) {
    const bruto = readFileSync(path.join(raiz, rel), 'utf8');
    let semGit = bruto;
    if (!desligar) {
      const g = tirarGit(rel, bruto);
      if (g.erro) { problemas.push(`${rel}: ${g.erro}`); continue; }   // nada é escrito para este arquivo
      semGit = g.texto;
      removidosGit.push(...g.removidos.map((c) => `${rel}${c}`));
    }
    const limpo = desligar ? bruto : sanitizarTexto(semGit, dets);
    const destino = path.join(saida, rel);
    mkdirSync(path.dirname(destino), { recursive: true });
    writeFileSync(destino, limpo);
    const a = [...achados(limpo, dets), ...restosDeGit(rel, limpo).map((r) => `git (${r})`)];
    if (a.length) problemas.push(`${rel}: ${a.join(', ')}`);
  }
  return { ok: problemas.length === 0 && arquivos.length > 0, arquivos, problemas, removidosGit };
}

export function cuponsDoCardapio(raiz) {
  try {
    const d = JSON.parse(readFileSync(path.join(raiz, 'src/data/cardapio.json'), 'utf8'));
    return (d.cupons || []).map((c) => String(c.codigo || '')).filter(Boolean);
  } catch { return []; }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const raiz = process.cwd();
  const saida = process.argv[2];
  if (!saida) { console.log('uso: node scripts/ci/sanitizar.mjs <pasta de saída>'); process.exit(2); }
  const extra = (process.env.CUPONS_EXTRA || '').split(',').map((s) => s.trim());
  const canarios = (process.env.CANARIOS || '').split(',').map((s) => s.trim());
  let host = '';
  try { host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || '').host; } catch { /* sem host */ }
  const r = sanitizar({ raiz, saida, cupons: [...cuponsDoCardapio(raiz), ...extra], hostSupabase: host, canarios });
  if (r.removidosGit.length) console.log(`dados do git removidos: ${r.removidosGit.length} campo(s) (${[...new Set(r.removidosGit.map((c) => c.split('.').pop()))].join(', ')})`);
  if (r.ok) console.log(`sanitização OK: ${r.arquivos.length} arquivo(s) da lista explícita, nenhum dado sensível restante`);
  else {
    console.log(r.arquivos.length ? `sanitização REPROVADA (o upload será pulado):\n- ${r.problemas.join('\n- ')}` : 'nenhum arquivo da lista explícita: nada a subir');
    process.exit(1);
  }
}
