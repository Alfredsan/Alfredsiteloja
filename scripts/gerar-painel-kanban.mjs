#!/usr/bin/env node
// Gera painel-kanban.html a partir do KANBAN.md (o quadro oficial).
// Uso: node scripts/gerar-painel-kanban.mjs   (ou npm run kanban)
// Não edite o painel-kanban.html à mão: ele é refeito toda vez que este script roda.

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ORIGEM = resolve(raiz, 'KANBAN.md');
const DESTINO = resolve(raiz, 'painel-kanban.html');

const PESSOAS = [
  { emoji: '🧠', nome: 'Claude Code' },
  { emoji: '🤖', nome: 'DeepSeek' },
  { emoji: '🛠', nome: 'Plandex' },
  { emoji: '👤', nome: 'Alfredo' },
  { emoji: '💎', nome: 'Gemini (revisões)' },
];

// ---------- leitura do KANBAN.md ----------

function lerKanban(texto) {
  const linhas = texto.split(/\r?\n/);
  const cartoes = [];
  let status = null;      // 'fazer' | 'andamento' | 'concluido'
  let grupo = '';
  let cabecalho = null;
  let atualizacao = '';
  let objetivo = '';

  for (const linha of linhas) {
    const l = linha.trim();

    const mAtual = l.match(/\*\*Última atualização:\*\*\s*(.+)$/);
    if (mAtual) atualizacao = mAtual[1].trim();
    const mObj = l.match(/^>\s*\*\*Objetivo final:\*\*\s*(.+)$/);
    if (mObj) objetivo = mObj[1].trim();
    else if (objetivo && !atualizacao && /^>\s*\S/.test(l) && !l.includes('**')) {
      objetivo += ' ' + l.replace(/^>\s*/, '');
    }

    if (l.startsWith('## ')) {
      cabecalho = null;
      grupo = '';
      if (/Andamento/i.test(l)) status = 'andamento';
      else if (/A Fazer/i.test(l)) status = 'fazer';
      else if (/Conclu/i.test(l)) status = 'concluido';
      else status = null;
      continue;
    }
    if (l.startsWith('### ')) {
      grupo = l.replace(/^###\s*/, '');
      cabecalho = null;
      continue;
    }
    if (!status || !l.startsWith('|')) { if (!l.startsWith('|')) cabecalho = null; continue; }

    const celulas = l.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
    if (celulas.every((c) => /^:?-{2,}:?$/.test(c))) continue; // linha |---|
    if (!cabecalho) { cabecalho = celulas; continue; }

    const campo = {};
    cabecalho.forEach((nome, i) => { campo[nome] = celulas[i] ?? ''; });
    const titulo = campo['Tarefa'] ?? campo['Pendência'] ?? celulas[1] ?? '';
    const extras = cabecalho
      .filter((n) => !['ID', 'Tarefa', 'Pendência', 'Quem'].includes(n))
      .map((n) => [n, campo[n]])
      .filter(([, v]) => v && v !== '—');

    cartoes.push({
      status,
      grupo: status === 'concluido' ? '' : grupo,
      id: campo['ID'] || '—',
      titulo,
      quem: campo['Quem'] || '',
      gemini: campo['Gemini'] || '',
      extras,
    });
  }
  return { cartoes, atualizacao, objetivo };
}

// ---------- números do dashboard ----------

function calcular(cartoes) {
  const feitas = cartoes.filter((c) => c.status === 'concluido').length;
  const andamento = cartoes.filter((c) => c.status === 'andamento').length;
  const fazer = cartoes.filter((c) => c.status === 'fazer').length;
  const total = feitas + andamento + fazer;

  const fase7 = cartoes.filter((c) => c.status !== 'concluido' && /lançamento|Fase 7/i.test(c.grupo)).length;
  const totalSemFase7 = total - fase7;

  const porPessoa = PESSOAS.map((p) => {
    const tem = (c) => c.quem.includes(p.emoji) || (p.emoji === '💎' && c.gemini.includes('💎'));
    return {
      ...p,
      feitas: cartoes.filter((c) => c.status === 'concluido' && tem(c)).length,
      pendentes: cartoes.filter((c) => c.status !== 'concluido' && tem(c)).length,
    };
  });

  return {
    total, feitas, andamento, fazer, fase7,
    pct: total ? Math.round((feitas / total) * 100) : 0,
    pctSemFase7: totalSemFase7 ? Math.round((feitas / totalSemFase7) * 100) : 0,
    porPessoa,
  };
}

// ---------- HTML ----------

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const md = (s) => esc(s)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/\*([^*]+)\*/g, '<em>$1</em>');

function cartaoHtml(c) {
  const meta = c.extras.map(([n, v]) => `<div><span class="rot">${esc(n)}:</span> ${md(v)}</div>`).join('');
  return `<article class="card">
  <div class="card-top"><span class="tid">${md(c.id)}</span><span class="quem">${md(c.quem)}</span></div>
  <div class="ttl">${md(c.titulo)}</div>
  ${meta ? `<div class="meta">${meta}</div>` : ''}
</article>`;
}

function colunaHtml(classe, titulo, lista) {
  let corpo = '';
  let grupoAtual = null;
  for (const c of lista) {
    if (c.grupo !== grupoAtual) {
      grupoAtual = c.grupo;
      if (grupoAtual) corpo += `<div class="grupo">${md(grupoAtual)}</div>`;
    }
    corpo += cartaoHtml(c);
  }
  if (!lista.length) corpo = '<p class="vazio">Nenhuma tarefa no momento.</p>';
  return `<section class="col ${classe}">
  <h2>${titulo} <span class="qtd">${lista.length}</span></h2>
  ${corpo}
</section>`;
}

function pessoaHtml(p, maximo) {
  const total = p.feitas + p.pendentes;
  const w = (n) => (maximo ? (n / maximo) * 100 : 0).toFixed(2);
  return `<div class="pessoa" title="${esc(p.nome)}: ${p.feitas} concluídas, ${p.pendentes} pendentes">
  <div class="p-nome">${p.emoji} ${esc(p.nome)}</div>
  <div class="p-trilho">
    ${p.feitas ? `<span class="seg seg-feita" style="width:${w(p.feitas)}%"></span>` : ''}
    ${p.pendentes ? `<span class="seg seg-pend" style="width:${w(p.pendentes)}%"></span>` : ''}
  </div>
  <div class="p-num"><strong>${total}</strong> <span>(${p.feitas} ✓ · ${p.pendentes} pend.)</span></div>
</div>`;
}

function gerarHtml({ cartoes, atualizacao, objetivo }) {
  const n = calcular(cartoes);
  const maximo = Math.max(1, ...n.porPessoa.map((p) => p.feitas + p.pendentes));
  const por = (s) => cartoes.filter((c) => c.status === s);
  const pendentes = n.andamento + n.fazer;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Painel KANBAN</title>
<!-- Gerado por scripts/gerar-painel-kanban.mjs a partir do KANBAN.md. Não edite à mão. -->
<style>
:root {
  color-scheme: dark;
  --bg: #0f111a; --painel: #1a1c29; --cartao: #252837; --linha: #334155;
  --texto: #e2e8f0; --texto-2: #94a3b8;
  --fazer: #3987e5; --andamento: #c98500; --feito: #199e70;
  --trilho: #2b2f42;
}
@media (prefers-color-scheme: light) {
  :root:not([data-theme="dark"]) {
    color-scheme: light;
    --bg: #f4f4f1; --painel: #fcfcfb; --cartao: #ffffff; --linha: #dcdcd6;
    --texto: #0b0b0b; --texto-2: #52514e;
    --fazer: #2a78d6; --andamento: #eda100; --feito: #1baf7a;
    --trilho: #ecebe6;
  }
}
:root[data-theme="light"] {
  color-scheme: light;
  --bg: #f4f4f1; --painel: #fcfcfb; --cartao: #ffffff; --linha: #dcdcd6;
  --texto: #0b0b0b; --texto-2: #52514e;
  --fazer: #2a78d6; --andamento: #eda100; --feito: #1baf7a;
  --trilho: #ecebe6;
}
* { box-sizing: border-box; }
body { margin: 0; padding: 20px 16px 40px; background: var(--bg); color: var(--texto);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; line-height: 1.45; }
.wrap { max-width: 1400px; margin: 0 auto; }
header, .dash > div, .col { background: var(--painel); border: 1px solid var(--linha); border-radius: 12px; }
header { padding: 18px 22px; margin-bottom: 16px; }
h1 { margin: 0 0 6px; font-size: 1.4rem; }
header p { margin: 4px 0; color: var(--texto-2); font-size: .9rem; }
header strong { color: var(--texto); }
.legenda { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 10px; font-size: .85rem; color: var(--texto-2); }
code { font-family: ui-monospace, Consolas, monospace; font-size: .85em; background: var(--cartao); padding: 1px 4px; border-radius: 4px; }

.dash { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; margin-bottom: 16px; }
.dash > div { padding: 18px 22px; }
.dash h2 { margin: 0 0 4px; font-size: 1rem; }
.sub { margin: 0 0 14px; color: var(--texto-2); font-size: .85rem; }
.heroi { font-size: 2.4rem; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1; }
.heroi span { font-size: 1rem; font-weight: 500; color: var(--texto-2); }
.barra { display: flex; gap: 2px; height: 14px; margin: 14px 0 10px; border-radius: 4px; overflow: hidden; background: var(--trilho); }
.barra span { display: block; height: 100%; }
.seg-feita { background: var(--feito); }
.seg-and { background: var(--andamento); }
.seg-pend { background: var(--fazer); }
.chaves { display: flex; flex-wrap: wrap; gap: 14px; font-size: .85rem; color: var(--texto-2); }
.chaves i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; vertical-align: -1px; }
.chaves strong { color: var(--texto); font-variant-numeric: tabular-nums; }

.pessoa { display: grid; grid-template-columns: 150px 1fr auto; align-items: center; gap: 12px; padding: 7px 0; }
.p-nome { font-size: .9rem; }
.p-trilho { display: flex; gap: 2px; height: 12px; }
.p-trilho .seg { display: block; height: 100%; }
.p-trilho .seg:last-child { border-radius: 0 4px 4px 0; }
.p-num { font-size: .85rem; color: var(--texto-2); white-space: nowrap; font-variant-numeric: tabular-nums; }
.p-num strong { color: var(--texto); font-size: .95rem; }

.board { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; align-items: start; }
.col { padding: 16px; }
.col h2 { margin: 0 0 12px; padding-bottom: 8px; font-size: 1.05rem; border-bottom: 2px solid; display: flex; justify-content: space-between; }
.qtd { color: var(--texto-2); font-weight: 500; }
.c-fazer h2 { border-color: var(--fazer); }   .c-fazer .card { border-left-color: var(--fazer); }
.c-and h2 { border-color: var(--andamento); }  .c-and .card { border-left-color: var(--andamento); }
.c-feito h2 { border-color: var(--feito); }    .c-feito .card { border-left-color: var(--feito); }
.grupo { margin: 16px 0 8px; font-size: .75rem; text-transform: uppercase; letter-spacing: .06em; color: var(--texto-2); border-bottom: 1px dashed var(--linha); padding-bottom: 4px; }
.card { background: var(--cartao); border: 1px solid var(--linha); border-left: 4px solid; border-radius: 8px; padding: 12px 14px; margin-bottom: 10px; }
.card-top { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 6px; font-size: .8rem; }
.tid { font-family: ui-monospace, Consolas, monospace; font-weight: 600; }
.quem { color: var(--texto-2); text-align: right; }
.ttl { font-size: .92rem; font-weight: 500; }
.meta { margin-top: 8px; font-size: .8rem; color: var(--texto-2); display: grid; gap: 3px; overflow-wrap: anywhere; }
.rot { color: var(--texto); font-weight: 600; }
.vazio { color: var(--texto-2); font-style: italic; text-align: center; padding: 16px 0; margin: 0; }
@media (max-width: 520px) { .pessoa { grid-template-columns: 1fr auto; } .p-trilho { grid-column: 1 / -1; order: 3; } }
</style>
</head>
<body>
<div class="wrap">
<header>
  <h1>🍕 KANBAN — Pizzaria Chefe Paulista</h1>
  ${objetivo ? `<p><strong>Objetivo final:</strong> ${md(objetivo)}</p>` : ''}
  ${atualizacao ? `<p><strong>Última atualização:</strong> ${md(atualizacao)}</p>` : ''}
  <div class="legenda"><span>🧠 Claude Code</span><span>🤖 DeepSeek</span><span>🛠 Plandex</span><span>👤 Alfredo</span><span>💎 Gemini (revisor)</span><span>🔴 prioridade alta</span><span>⏸ aguardando OK</span></div>
</header>

<div class="dash">
  <div>
    <h2>Progresso</h2>
    <p class="sub">Tarefas concluídas sobre o total do quadro</p>
    <div class="heroi">${n.pct}% <span>concluído (${n.feitas} de ${n.total})</span></div>
    <div class="barra" role="img" aria-label="${n.feitas} concluídas, ${n.andamento} em andamento, ${n.fazer} a fazer">
      ${n.feitas ? `<span class="seg-feita" style="width:${(n.feitas / n.total * 100).toFixed(2)}%" title="Concluídas: ${n.feitas}"></span>` : ''}
      ${n.andamento ? `<span class="seg-and" style="width:${(n.andamento / n.total * 100).toFixed(2)}%" title="Em andamento: ${n.andamento}"></span>` : ''}
      ${n.fazer ? `<span class="seg-pend" style="width:${(n.fazer / n.total * 100).toFixed(2)}%" title="A fazer: ${n.fazer}"></span>` : ''}
    </div>
    <div class="chaves">
      <span><i class="seg-feita"></i>Concluídas <strong>${n.feitas}</strong></span>
      <span><i class="seg-and"></i>Em andamento <strong>${n.andamento}</strong></span>
      <span><i class="seg-pend"></i>A fazer <strong>${n.fazer}</strong></span>
    </div>
    ${n.fase7 ? `<p class="sub" style="margin:10px 0 0">Até o lançamento (sem as ${n.fase7} da Fase 7): <strong>${n.pctSemFase7}%</strong></p>` : ''}
  </div>
  <div>
    <h2>Tarefas por responsável</h2>
    <p class="sub">Uma tarefa dividida conta para cada um · ${pendentes} pendentes no total</p>
    ${n.porPessoa.map((p) => pessoaHtml(p, maximo)).join('\n')}
    <div class="chaves" style="margin-top:10px">
      <span><i class="seg-feita"></i>Concluídas</span>
      <span><i class="seg-pend"></i>Pendentes</span>
    </div>
  </div>
</div>

<div class="board">
  ${colunaHtml('c-fazer', '📋 A Fazer', por('fazer'))}
  ${colunaHtml('c-and', '🟡 Em Andamento', por('andamento'))}
  ${colunaHtml('c-feito', '✅ Concluído', por('concluido'))}
</div>
</div>
</body>
</html>
`;
}

const dados = lerKanban(readFileSync(ORIGEM, 'utf8'));
writeFileSync(DESTINO, gerarHtml(dados), 'utf8');
const n = calcular(dados.cartoes);
console.log(`painel-kanban.html gerado: ${n.total} cartões · ${n.feitas} concluídos (${n.pct}%) · ` +
  n.porPessoa.map((p) => `${p.nome} ${p.feitas + p.pendentes}`).join(' · '));
