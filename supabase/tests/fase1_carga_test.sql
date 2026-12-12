-- =====================================================================================================================
-- pgTAP da carga da staging (supabase/carga/carga_staging.sql, staging do DeepSeek no commit db5986f da Produção).
-- Roda DEPOIS da carga executada DUAS vezes: as contagens iguais às dos CSVs provam que a segunda carga não duplicou.
-- Só em Postgres local descartável (scripts/banco-local/rodar-etapa4.sh). Termina em ROLLBACK.
-- =====================================================================================================================
begin;
create extension if not exists pgtap;
select plan(36);

-- Linhas de cada CSV de db5986f (cabeçalho fora)
select is((select count(*)::int from catalogo.lojas), 1, 'lojas: 1');
select is((select count(*)::int from catalogo.canais), 5, 'canais: 5');
select is((select count(*)::int from catalogo.limites_sabores), 6, 'limites_sabores: 6');
select is((select count(*)::int from catalogo.variacoes), 4, 'variacoes: 4');
select is((select count(*)::int from catalogo.fornecedores), 5, 'fornecedores: 5');
select is((select count(*)::int from catalogo.insumos), 43, 'insumos: 43');
select is((select count(*)::int from catalogo.produtos), 72, 'produtos: 72');
select is((select count(*)::int from catalogo.precos_produto_canal), 512, 'precos_produto_canal: 512');
select is((select count(*)::int from catalogo.grupos_opcoes), 34, 'grupos_opcoes: 34');
select is((select count(*)::int from catalogo.opcoes), 313, 'opcoes: 313');
select is((select count(*)::int from catalogo.bairros), 10, 'bairros: 10');
select is((select count(*)::int from catalogo.cupons), 3, 'cupons: 3');
select is((select count(*)::int from catalogo.cupons where ativo), 0, 'cupons: todos inativos até a classificação no painel (ARQ-07, opção 1, 11/12)');
select is((select count(*)::int from catalogo.ficha_produto), 424, 'ficha_produto: 424');
select is((select count(*)::int from catalogo.ficha_base), 18, 'ficha_base: 18');
select is((select count(*)::int from catalogo.parametros_custo), 6, 'parametros_custo: 6');
select is((select count(*)::int from catalogo.receitas_producao), 6, 'receitas_producao: 6');
select is((select count(*)::int from catalogo.combos), 4, 'combos: 4');
select is((select count(*)::int from catalogo.combo_itens), 15, 'combo_itens: 15');
select is((select count(*)::int from catalogo.categorias), 10, 'categorias: 10');
select is((select count(*)::int from catalogo.horarios), 7, 'horarios: 7');
select is((select count(*)::int from catalogo.mapeamento_legado), 719, 'mapeamento_legado: 719');
select is((select count(*)::int from catalogo.inventario_inicial), 0, 'inventario_inicial: 0 (a staging não tem contagem)');
select is((select count(*)::int from catalogo.movimentos_estoque), 0, 'movimentos_estoque: 0 (sem contagem, sem movimento)');
select is((select count(*)::int from catalogo.membros_loja), 0, 'membros_loja: vazio (a carga não cria acesso a ninguém)');

-- Preço: 24 linhas sem preço (PENDENTE_PRECO); nenhuma chave com dois preços vigentes (a exclusão garante)
select is((select count(*)::int from catalogo.precos_produto_canal where status = 'PENDENTE_PRECO' and preco is null), 24,
          '24 preços pendentes, sem valor');
select is((select count(*)::int from catalogo.produtos where preco_base <> 0), 0, 'preco_base = 0 em todos os produtos');

-- public: o cardápio do site com o loja_id da CP-MATRIZ e as mesmas contagens de antes
select is((select count(*)::int from (
            select loja_id from public.loja union all select loja_id from public.horarios
            union all select loja_id from public.categorias union all select loja_id from public.produtos
            union all select loja_id from public.grupos_opcoes union all select loja_id from public.opcoes
            union all select loja_id from public.bairros union all select loja_id from public.cupons) x
          where x.loja_id is distinct from (select id from catalogo.lojas where codigo = 'CP-MATRIZ')), 0,
          'todas as linhas do cardápio do public com o loja_id da CP-MATRIZ');
select is((select count(*)::int from public.categorias), 10, 'public.categorias continua com 10');
select is((select count(*)::int from public.produtos), 23, 'public.produtos continua com 23');
select is((select count(*)::int from public.opcoes), 278, 'public.opcoes continua com 278');

-- View pública: os 10 bairros ativos da CP-MATRIZ, sem colunas internas
set local role anon;
select is((select count(*)::int from public.vw_bairros_web where loja_id = (select '00000000-0000-0000-0000-000000000001'::uuid)), 10,
          'visitante vê os 10 bairros da CP-MATRIZ pela view');
reset role;
select is((select array_agg(column_name::text order by ordinal_position) from information_schema.columns
            where table_schema = 'public' and table_name = 'vw_bairros_web'),
          array['loja_id', 'nome', 'cidade', 'taxa', 'ativo'], 'view só com loja_id, nome, cidade, taxa, ativo');

-- Cotação com os dados carregados: toda bebida de vitrine com preço WEB vigente sai pelo preço da tabela
set local role service_role;
select is((select count(*)::int
             from catalogo.produtos p
             join catalogo.precos_produto_canal pc on pc.produto_id = p.id and pc.canal_id = 'WEB' and pc.variacao_id = 'UN'
                  and pc.status <> 'PENDENTE_PRECO'
            where p.categoria_produto = 'bebida' and p.vitrine and p.ativo and not p.esgotado
              and (public.fn_cotar_pedido('CP-MATRIZ', 'WEB', jsonb_build_array(jsonb_build_object('produto_id', p.codigo, 'quantidade', 2)),
                                          timestamptz '2026-12-03 20:00-03') -> 'linhas' -> 0 ->> 'total_centavos')::bigint
                  = round(pc.preco * 100)::bigint * 2),
          (select count(*)::int
             from catalogo.produtos p
             join catalogo.precos_produto_canal pc on pc.produto_id = p.id and pc.canal_id = 'WEB' and pc.variacao_id = 'UN'
                  and pc.status <> 'PENDENTE_PRECO'
            where p.categoria_produto = 'bebida' and p.vitrine and p.ativo and not p.esgotado),
          'cotação das bebidas da vitrine = preço WEB × quantidade');
select cmp_ok((select count(*)::int from catalogo.produtos p
                 join catalogo.precos_produto_canal pc on pc.produto_id = p.id and pc.canal_id = 'WEB' and pc.variacao_id = 'UN'
                where p.categoria_produto = 'bebida' and p.vitrine), '>', 0, 'há bebidas com preço WEB para cotar');
select is(public.fn_cotar_pedido('CP-MATRIZ', 'IFOOD_PROPRIO', '[{"produto_id":"x","quantidade":1}]'::jsonb, null) ->> 'codigo',
          'CANAL_INVALIDO', 'canal iFood recusado na cotação');
reset role;

-- Estoque só por movimento: saldo vem da view, que está vazia (nenhum movimento)
select is((select count(*)::int from catalogo.vw_saldo_estoque), 0, 'sem movimento, sem saldo');

select * from finish();
rollback;
