// Gera supabase/seed.sql a partir de src/data/cardapio.json (o cardápio de hoje).
// Rodar: node scripts/gerar-seed.mjs
// O arquivo gerado é carregado uma vez no Supabase (T16) para o banco começar
// exatamente com o mesmo cardápio, loja, bairros e cupons do site.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const D = JSON.parse(readFileSync(join(aqui, '..', 'src', 'data', 'cardapio.json'), 'utf8'));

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
      ['id', 'categoria_id', 'posicao', 'titulo', 'descricao', 'preco_base', 'preco_a_partir', 'arte', 'imagem_id', 'esgotado', 'tag'],
      [p.id, c.id, pi, p.title, p.description ?? '', Number(p.basePrice) || 0, Number(p.fromPrice) || 0, p.art ?? 'pizza-classic', p.imageId || null, !!p.soldOut, p.tag ?? '']));
    (p.groups || []).forEach((g, gi) => {
      L.push(linha('grupos_opcoes', ['id', 'produto_id', 'posicao', 'titulo', 'minimo', 'maximo', 'modelo_preco', 'fracionado'],
        [g.id, p.id, gi, g.title, g.min, g.max, g.priceModel, !!g.fractional]));
      (g.options || []).forEach((o, oi) => {
        L.push(linha('opcoes', ['grupo_id', 'id', 'posicao', 'titulo', 'descricao', 'preco', 'esgotado', 'imagem_id'],
          [g.id, o.id, oi, o.title, o.description ?? '', Number(o.price) || 0, !!o.soldOut, o.imageId || null]));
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
D.cupons.forEach((c, i) => L.push(linha('cupons', ['codigo', 'posicao', 'tipo', 'valor', 'rotulo', 'ativo'], [String(c.codigo).toUpperCase(), i, c.tipo, Number(c.valor) || 0, c.rotulo ?? '', c.ativo !== false])));
L.push('commit;', '');

const destino = join(aqui, '..', 'supabase', 'seed.sql');
mkdirSync(dirname(destino), { recursive: true });
writeFileSync(destino, L.join('\n'));
console.log(`[seed] ${L.length - 3} linhas → supabase/seed.sql`);
