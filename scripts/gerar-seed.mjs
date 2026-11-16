// Gera supabase/seed.sql a partir de src/data/cardapio.json (o cardápio de hoje).
// Rodar: node scripts/gerar-seed.mjs
// O arquivo gerado é carregado uma vez no Supabase (T16) para o banco começar
// exatamente com o mesmo cardápio, loja, bairros e cupons do site.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));

// Carrega e valida JSON do cardápio
let D;
try {
  const caminho = join(aqui, '..', 'src', 'data', 'cardapio.json');
  D = JSON.parse(readFileSync(caminho, 'utf8'));
} catch (e) {
  console.error('[seed] Erro ao ler cardapio.json:', e.message);
  process.exit(1);
}

// Valida estrutura necessária
if (!D || typeof D !== 'object') {
  console.error('[seed] cardapio.json deve ser um objeto');
  process.exit(1);
}
if (!Array.isArray(D.menu)) {
  console.error('[seed] cardapio.json.menu deve ser um array');
  process.exit(1);
}
if (!Array.isArray(D.bairros)) {
  console.error('[seed] cardapio.json.bairros deve ser um array');
  process.exit(1);
}
if (!Array.isArray(D.cupons)) {
  console.error('[seed] cardapio.json.cupons deve ser um array');
  process.exit(1);
}
if (!D.loja || typeof D.loja !== 'object') {
  console.error('[seed] cardapio.json.loja deve ser um objeto');
  process.exit(1);
}

const q = (v) => (v === null || v === undefined ? 'null'
  : typeof v === 'boolean' ? String(v)
  : typeof v === 'number' ? String(v)
  : `'${String(v).replace(/'/g, "''")}'`);
const linha = (tabela, cols, vals) => `insert into public.${tabela} (${cols.join(', ')}) values (${vals.map(q).join(', ')});`;

const L = ['-- Gerado por scripts/gerar-seed.mjs a partir de src/data/cardapio.json. Não editar à mão.', 'begin;'];

D.menu.forEach((c, ci) => {
  L.push(linha('categorias', ['id', 'ordem', 'posicao', 'titulo', 'blurb'], [c.id, c.order ?? 0, ci, c.title, c.blurb ?? '']));
  (c.products || []).forEach((p, pi) => {
    L.push(linha('produtos',
      ['id', 'categoria_id', 'posicao', 'titulo', 'descricao', 'preco_base', 'preco_a_partir', 'arte', 'imagem_id', 'imagem_id_nova', 'sem_fundo', 'esgotado', 'tag'],
      [p.id, c.id, pi, p.title, p.description ?? '', Number(p.basePrice) || 0, Number(p.fromPrice) || 0, p.art ?? 'pizza-classic', p.imageId || null, p.imageId || null, p.semFundo === true ? true : null, !!p.soldOut, p.tag ?? '']));
    (p.groups || []).forEach((g, gi) => {
      L.push(linha('grupos_opcoes', ['id', 'produto_id', 'posicao', 'titulo', 'minimo', 'maximo', 'modelo_preco', 'fracionado'],
        [g.id, p.id, gi, g.title, g.min, g.max, g.priceModel, !!g.fractional]));
      (g.options || []).forEach((o, oi) => {
        L.push(linha('opcoes', ['grupo_id', 'id', 'posicao', 'titulo', 'descricao', 'preco', 'esgotado', 'imagem_id', 'imagem_id_nova', 'sem_fundo'],
          [g.id, o.id, oi, o.title, o.description ?? '', Number(o.price) || 0, !!o.soldOut, o.imageId || null, o.imageId || null, o.semFundo === true ? true : null]));
      });
    });
  });
});

const l = D.loja;
L.push(linha('loja',
  ['nome', 'tagline', 'endereco', 'telefone', 'whatsapp', 'instagram', 'logo_id', 'atende_salao', 'atende_retirada', 'atende_delivery',
   'cidades', 'pedido_minimo', 'taxa_servico', 'entrega_min', 'entrega_max', 'retirada_min', 'retirada_max', 'fuso'],
  [l.nome, l.tagline ?? '', l.endereco ?? '', l.telefone ?? '', l.whatsapp ?? '', l.instagram ?? '', l.logoId || null,
   !!l.atendeSalao, !!l.atendeRetirada, !!l.atendeDelivery, l.cidades ?? '', l.pedidoMinimo, l.taxaServico,
   l.entregaMin, l.entregaMax, l.retiradaMin, l.retiradaMax, l.fuso ?? 'America/Sao_Paulo']));
for (const [dia, faixas] of Object.entries(l.semana || {})) {
  faixas.forEach((f, i) => L.push(linha('horarios', ['dia', 'posicao', 'inicio', 'fim'], [Number(dia), i, f[0], f[1]])));
}
D.bairros.forEach((b, i) => L.push(linha('bairros', ['id', 'posicao', 'cidade', 'nome', 'taxa', 'ativo'], [b.id, i, b.cidade ?? '', b.nome, Number(b.taxa) || 0, b.ativo !== false])));
D.cupons.forEach((c, i) => {
  if (!c.codigo || String(c.codigo).trim() === '') {
    console.error('[seed] cupom sem código (posição ' + i + ')');
    process.exit(1);
  }
  L.push(linha('cupons', ['codigo', 'posicao', 'tipo', 'valor', 'rotulo', 'ativo'], [String(c.codigo).trim().toUpperCase(), i, c.tipo, Number(c.valor) || 0, c.rotulo ?? '', c.ativo !== false]));
});
L.push('commit;', '');

// Escreve arquivo com tratamento de erro
const destino = join(aqui, '..', 'supabase', 'seed.sql');
try {
  mkdirSync(dirname(destino), { recursive: true });
  writeFileSync(destino, L.join('\n'));
  console.log(`[seed] ${L.length - 3} linhas → supabase/seed.sql`);
} catch (e) {
  console.error('[seed] Erro ao escrever seed.sql:', e.message);
  process.exit(1);
}
