-- =====================================================================================================================
-- pgTAP da fatia A do ARQ-07 (11/12): migrations 20261203200006 (cupons), 200007 (fn_cotar_pedido_web) e 200008
-- (limitador). Só em Postgres local descartável (scripts/banco-local/testar-arq07-fatia-a.sh). Nunca no Supabase.
-- Catálogo SINTÉTICO (loja CP-MATRIZ de teste), nenhum dado real. Termina em ROLLBACK.
-- Relógios injetados (D10, D12): o corpo de public.fn_cotacao_agora() e o de limites.janela_atual() são trocados por
-- leituras de tabelas do próprio teste, DEPOIS de conferir o md5 do corpo original (L17 local).
-- Referência: docs/arquitetura/arq-07-integracao-app.md, seções 2 a 2.5, 3.1, 3.1.3 e 8.
-- =====================================================================================================================
begin;
create extension if not exists pgtap;
select * from no_plan();

-- ---------------------------------------------------------------------------------------------------------------------
-- L17 (local) e D12: o corpo das funções é exatamente o da migration (antes de qualquer troca de relógio). O \r sai da
-- conta porque o checkout do Windows traz CRLF; na homologação, a mesma conta (supabase/conferencia/arq07-fatia-a.sql).
-- ---------------------------------------------------------------------------------------------------------------------
select is((select md5(replace(prosrc, E'\r', '')) from pg_proc where oid = 'limites.janela_atual()'::regprocedure),
          'a937908b52e0b87cf13cbc6483d5659a', 'L17: corpo de limites.janela_atual() igual ao da migration');
select is((select md5(replace(prosrc, E'\r', '')) from pg_proc where oid = 'public.fn_limite_cotacao(bytea, text)'::regprocedure),
          'acc1e20fba7b950d8a9cc42e29232c52', 'L17: corpo de public.fn_limite_cotacao igual ao da migration');
select is((select md5(replace(prosrc, E'\r', '')) from pg_proc where oid = 'public.fn_cotacao_agora()'::regprocedure),
          'c6cc5aedf06b326b93be09bbe76052cd', 'D12: corpo de public.fn_cotacao_agora() igual ao da migration');
select is((select md5(replace(prosrc, E'\r', '')) from pg_proc
            where oid = 'public.fn_cotar_pedido_web(jsonb, text, text, text, timestamptz)'::regprocedure),
          '3c923d1e6eae56660c3c6b8085d689c7', 'corpo de public.fn_cotar_pedido_web igual ao da migration');
select is((select replace(prosrc, E'\r', '') from pg_proc where oid = 'limites.janela_atual()'::regprocedure),
          ' select date_trunc(''minute'', now()) ', 'L17: janela_atual é date_trunc(minute, now()), sem relógio de teste');
select is((select replace(prosrc, E'\r', '') from pg_proc where oid = 'public.fn_cotacao_agora()'::regprocedure),
          ' select now() ', 'D12: fn_cotacao_agora é select now(), sem relógio de teste');

-- ---------------------------------------------------------------------------------------------------------------------
-- Relógios do teste (só neste banco local)
-- ---------------------------------------------------------------------------------------------------------------------
create schema teste;
grant usage on schema teste to public;
create table teste.relogio (agora timestamptz not null);
create table teste.janela  (agora timestamptz not null);
grant select on teste.relogio, teste.janela to public;
insert into teste.relogio values ('2026-12-11 20:00:00-03');   -- sexta-feira, loja aberta (18:00 às 23:00)
insert into teste.janela  values ('2026-12-11 12:00:00+00');
create or replace function public.fn_cotacao_agora() returns timestamptz language sql stable
  set search_path = pg_catalog, pg_temp as $$ select agora from teste.relogio $$;
create or replace function limites.janela_atual() returns timestamptz language sql stable
  set search_path = pg_catalog, pg_temp as $$ select date_trunc('minute', agora) from teste.janela $$;
select is((select pg_get_userbyid(proowner)::text from pg_proc where oid = 'limites.janela_atual()'::regprocedure), 'limites_dono',
          'a troca do corpo (só no teste) manteve a dona da janela');

-- ---------------------------------------------------------------------------------------------------------------------
-- Catálogo sintético
-- ---------------------------------------------------------------------------------------------------------------------
insert into catalogo.lojas (id, codigo, nome, timezone, pedido_minimo, taxa_servico) values
  ('00000000-0000-0000-0000-00000000c001', 'CP-MATRIZ', 'Loja de teste', 'America/Sao_Paulo', 20.00, 0.99),
  ('00000000-0000-0000-0000-00000000c002', 'OUTRA', 'Outra loja', 'America/Sao_Paulo', 0, 0);
insert into catalogo.canais (loja_id, id, nome) values
  ('00000000-0000-0000-0000-00000000c001', 'WEB', 'Web'), ('00000000-0000-0000-0000-00000000c001', 'DELIVERY', 'Delivery'),
  ('00000000-0000-0000-0000-00000000c002', 'WEB', 'Web');
insert into catalogo.limites_sabores (loja_id, canal_id, contexto, max_sabores, adr) values
  ('00000000-0000-0000-0000-00000000c001', 'WEB', 'AVULSA', 2, 'ADR-043'),
  ('00000000-0000-0000-0000-00000000c001', 'WEB', 'COMBO', 2, 'ADR-043');
insert into catalogo.variacoes (id, nome) values ('GR', 'Grande'), ('UN', 'Unidade') on conflict (id) do nothing;
insert into catalogo.produtos (id, loja_id, codigo, nome, categoria_produto, categoria_sabor, vitrine) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000c001', 'VIT-T',     'Pizza',       'pizza',  'trad', true),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000c001', 'PRD-01',    'Sabor 1',     'pizza',  'trad', false),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000c001', 'PRD-02',    'Sabor 2',     'pizza',  'trad', false),
  ('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-00000000c001', 'PRD-BEB01', 'Refri 1,5 L', 'bebida', null,   true),
  ('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-00000000c001', 'PRD-BEB02', 'Refri lata',  'bebida', null,   true),
  ('00000000-0000-0000-0000-0000000000a6', '00000000-0000-0000-0000-00000000c001', 'CMP-01',    'Combo 1',     'combo',  null,   true);
insert into catalogo.precos_produto_canal (loja_id, produto_id, variacao_id, canal_id, preco, status, vigente_de) values
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000a2', 'GR', 'WEB', 40.00, 'CONFIRMADO', '2026-01-01'),
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000a3', 'GR', 'WEB', 50.00, 'CONFIRMADO', '2026-01-01'),
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000a4', 'UN', 'WEB', 10.00, 'CONFIRMADO', '2026-01-01'),
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000a5', 'UN', 'WEB',  8.00, 'CONFIRMADO', '2026-01-01'),
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000a6', 'UN', 'WEB', 60.00, 'CONFIRMADO', '2026-01-01'),
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000a4', 'UN', 'DELIVERY', 99.99, 'CONFIRMADO', '2026-01-01');
insert into catalogo.grupos_opcoes (id, loja_id, produto_id, codigo, titulo, papel, minimo, maximo, modelo_preco, posicao) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000a1', 'gp-t', 'Tamanho', 'tamanho', 1, 1, 'sum', 0),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000a1', 'gp-s', 'Sabor', 'sabor', 1, 2, 'max', 1),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000a1', 'gp-e', 'Extra', 'adicional', 0, 2, 'sum', 2),
  ('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000a6', 'cb-s', 'Sabor', 'sabor', 1, 1, 'max', 0),
  ('00000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000a6', 'cb-b', 'Refri', 'componente', 1, 1, 'sum', 1);
insert into catalogo.opcoes (loja_id, grupo_id, codigo, titulo, produto_ref_id, variacao_id, preco) values
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000b1', 'grande', 'Grande', null, 'GR', 0),
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000b2', 's1', 'Sabor 1', '00000000-0000-0000-0000-0000000000a2', null, 0),
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000b2', 's2', 'Sabor 2', '00000000-0000-0000-0000-0000000000a3', null, 0),
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000b3', 'ovo', 'Ovo', null, null, 3.30),
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000b4', 's1', 'Sabor 1', '00000000-0000-0000-0000-0000000000a2', null, 0),
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000b5', 'refri', 'Refri', '00000000-0000-0000-0000-0000000000a4', null, 0);
insert into catalogo.bairros (id, loja_id, codigo, cidade, nome, polo_id, taxa, ativo, repasse_entregador, custo_logistico) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000c001', 'B1', 'Cariacica', 'Polo',          null, 5.00, true, 1.00, 0.50),
  ('00000000-0000-0000-0000-0000000000d5', '00000000-0000-0000-0000-00000000c001', 'B5', 'Cariacica', 'Polo inativo',  null, 4.00, false, null, null);
insert into catalogo.bairros (id, loja_id, codigo, cidade, nome, polo_id, taxa, ativo) values
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-00000000c001', 'B2', 'Cariacica', 'Vizinho',          '00000000-0000-0000-0000-0000000000d1', null, true),
  ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-00000000c001', 'B3', 'Cariacica', 'Inativo',          null, 7.00, false),
  ('00000000-0000-0000-0000-0000000000d4', '00000000-0000-0000-0000-00000000c001', 'B4', 'Cariacica', 'Vizinho de inativo','00000000-0000-0000-0000-0000000000d5', null, true);
insert into catalogo.horarios (loja_id, dia, posicao, inicio, fim)
  select '00000000-0000-0000-0000-00000000c001', d, 0, '18:00', '23:00' from generate_series(0, 6) d;

-- Cupons (válidos até 31/12/2026; pedido mínimo 0 salvo indicação)
insert into catalogo.cupons (loja_id, codigo, categoria, tipo, valor, ativo, vigente_de, valido_ate, pedido_minimo)
select '00000000-0000-0000-0000-00000000c001', c, cat, tipo, valor, ativo, de, ate, minimo
  from (values ('PIZZA20', 'pizza', 'percentual', 20.00, true, null::date, date '2026-12-31', 0.00),
               ('P15',     'pizza', 'percentual', 15.00, true, null, date '2026-12-31', 0.00),
               ('MIN100',  'pizza', 'percentual', 10.00, true, null, date '2026-12-31', 100.00),
               ('BEB10',   'bebida', 'valor',      3.00, true, null, date '2026-12-31', 0.00),
               ('BEB50',   'bebida', 'percentual', 50.00, true, null, date '2026-12-31', 0.00),
               ('BEBV',    'bebida', 'valor',     30.00, true, null, date '2026-12-31', 0.00),
               ('FRETE',   'delivery', 'frete',    0.00, true, null, date '2026-12-31', 0.00),
               ('DELIV3',  'delivery', 'valor',    3.00, true, null, date '2026-12-31', 0.00),
               ('DELIV10', 'delivery', 'valor',   10.00, true, null, date '2026-12-31', 0.00),
               ('INATIVO', 'pizza', 'percentual', 20.00, false, null, date '2026-12-31', 0.00),
               ('VENCIDO', 'pizza', 'percentual', 20.00, true, null, date '2026-12-10', 0.00),
               ('FUTURO',  'pizza', 'percentual', 20.00, true, date '2026-12-20', date '2026-12-31', 0.00),
               ('SEMMAPA', 'pizza', 'percentual', 20.00, true, null, date '2026-12-31', 0.00)) v(c, cat, tipo, valor, ativo, de, ate, minimo);
insert into catalogo.cupons (loja_id, codigo, categoria, tipo, valor, valido_ate, pedido_minimo) values
  ('00000000-0000-0000-0000-00000000c002', 'OUTRA10', 'pizza', 'percentual', 10, '2026-12-31', 0);
-- Linha "antiga", como a 200006 a deixa (sem categoria, mínimo nem validade, DESATIVADA até a classificação; a
-- desativação em si é conferida pelo roteiro, que aplica a 200006 sobre um cupom ativo sintético).
insert into catalogo.cupons (loja_id, codigo, tipo, valor, ativo)
values ('00000000-0000-0000-0000-00000000c001', 'LEGADO', 'percentual', 20, false);

-- Mapa de ids do app (os ids do app diferem dos canônicos de propósito, para provar a tradução)
insert into catalogo.mapeamento_legado (loja_id, entidade, sistema_origem, codigo_legado, id_canonico)
select '00000000-0000-0000-0000-00000000c001', e, 'app', l, c
  from (values ('produto', 'app-pizza', 'VIT-T'), ('produto', 'app-beb1', 'PRD-BEB01'), ('produto', 'app-beb2', 'PRD-BEB02'),
               ('produto', 'combo-1', 'CMP-01'),
               ('grupo', 'app-gt', 'gp-t'), ('grupo', 'app-gs', 'gp-s'), ('grupo', 'app-ge', 'gp-e'),
               ('grupo', 'app-cs', 'cb-s'), ('grupo', 'app-cb', 'cb-b'),
               ('opcao', 'app-gt|app-grande', 'gp-t|grande'), ('opcao', 'app-gs|app-s1', 'gp-s|s1'),
               ('opcao', 'app-gs|app-s2', 'gp-s|s2'), ('opcao', 'app-ge|app-ovo', 'gp-e|ovo'),
               ('opcao', 'app-cs|app-s1', 'cb-s|s1'), ('opcao', 'app-cb|app-refri', 'cb-b|refri'),
               ('opcao', 'app-gs|app-torta', 'gp-t|grande'),            -- mapa quebrado: opção apontando para outro grupo
               ('bairro', 'r1', 'B1'), ('bairro', 'r2', 'B2'), ('bairro', 'r3', 'B3'), ('bairro', 'r4', 'B4'),
               ('cupom', 'PIZZA20', 'PIZZA20'), ('cupom', 'P15', 'P15'), ('cupom', 'MIN100', 'MIN100'),
               ('cupom', 'BEB10', 'BEB10'), ('cupom', 'BEB50', 'BEB50'), ('cupom', 'BEBV', 'BEBV'),
               ('cupom', 'FRETE', 'FRETE'), ('cupom', 'DELIV3', 'DELIV3'), ('cupom', 'DELIV10', 'DELIV10'),
               ('cupom', 'INATIVO', 'INATIVO'), ('cupom', 'VENCIDO', 'VENCIDO'), ('cupom', 'FUTURO', 'FUTURO'),
               ('cupom', 'LEGADO', 'LEGADO')) v(e, l, c);
insert into catalogo.mapeamento_legado (loja_id, entidade, sistema_origem, codigo_legado, id_canonico) values
  ('00000000-0000-0000-0000-00000000c002', 'cupom', 'app', 'OUTRA10', 'OUTRA10');

-- Atalhos do teste
create function teste.pz(s text, qtd int default 1, ovo boolean default false) returns jsonb language sql as $$
  select jsonb_build_object('produto_id', 'app-pizza', 'quantidade', qtd, 'selecoes',
           jsonb_build_array(jsonb_build_object('grupo_id', 'app-gt', 'opcao_id', 'app-grande'))
           || (select jsonb_agg(jsonb_build_object('grupo_id', 'app-gs', 'opcao_id', 'app-' || x)) from unnest(string_to_array(s, '+')) x)
           || case when ovo then jsonb_build_array(jsonb_build_object('grupo_id', 'app-ge', 'opcao_id', 'app-ovo')) else '[]'::jsonb end) $$;
create function teste.beb(n int, qtd int default 1) returns jsonb language sql as $$
  select jsonb_build_object('produto_id', 'app-beb' || n, 'quantidade', qtd) $$;
create function teste.combo() returns jsonb language sql as $$
  select jsonb_build_object('produto_id', 'combo-1', 'quantidade', 1, 'selecoes', jsonb_build_array(
           jsonb_build_object('grupo_id', 'app-cs', 'opcao_id', 'app-s1'), jsonb_build_object('grupo_id', 'app-cb', 'opcao_id', 'app-refri'))) $$;
create function teste.cot(itens jsonb, modalidade text default 'RETIRADA', bairro text default null, cupom text default null,
                          agendamento timestamptz default null) returns jsonb language sql volatile as $$
  select public.fn_cotar_pedido_web(itens, modalidade, bairro, cupom, agendamento) $$;
create function teste.recusa(codigo text) returns jsonb language sql as $$ select jsonb_build_object('ok', false, 'codigo', codigo) $$;
create function teste.hora(ts timestamptz) returns void language sql as $$ update teste.relogio set agora = ts $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- A. Cotação básica e tradução de ids
-- ---------------------------------------------------------------------------------------------------------------------
select is(teste.cot(jsonb_build_array(teste.pz('s2'))) - 'versao_dados',
          jsonb_build_object('ok', true, 'linhas', jsonb_build_array(jsonb_build_object(
            'indice', 0, 'produto_id', 'app-pizza', 'variacao_id', 'GR', 'quantidade', 1, 'unitario_centavos', 5000, 'total_centavos', 5000)),
            'subtotal_centavos', 5000, 'desconto_centavos', 0, 'desconto_indice', null, 'frete_centavos', 0,
            'desconto_frete_centavos', 0, 'taxa_servico_centavos', 99, 'total_centavos', 5099),
          'retirada: subtotal, taxa de serviço em linha própria (R$ 0,99 por pedido), total, linhas com os ids do APP');
select is((select array_agg(k order by k) from jsonb_object_keys(teste.cot(jsonb_build_array(teste.pz('s2')))) k),
          array['desconto_centavos', 'desconto_frete_centavos', 'desconto_indice', 'frete_centavos', 'linhas', 'ok',
                'subtotal_centavos', 'taxa_servico_centavos', 'total_centavos', 'versao_dados'],
          'a resposta tem só as chaves previstas');
select is((teste.cot(jsonb_build_array(teste.pz('s1+s2'))) -> 'linhas' -> 0 ->> 'unitario_centavos')::int, 5000,
          'meio a meio: vale o maior sabor (ADR-044), traduzido do app');
select is((teste.cot(jsonb_build_array(teste.pz('s1', 2, true))) ->> 'subtotal_centavos')::int, 8660,
          'adicional soma por cima e a quantidade multiplica (2 × 43,30)');
select is(teste.cot(jsonb_build_array(teste.beb(1, 2), teste.combo())) -> 'linhas' -> 1 ->> 'produto_id', 'combo-1',
          'combo: id do app na linha devolvida');
select is((teste.cot(jsonb_build_array(teste.beb(1, 2))) ->> 'subtotal_centavos')::int, 2000,
          'bebida pelo preço do canal WEB (o do canal DELIVERY, 99,99, não entra)');
select is(teste.cot(jsonb_build_array(jsonb_build_object('produto_id', 'nao-existe', 'quantidade', 1))),
          jsonb_build_object('ok', false, 'codigo', 'PRODUTO_INEXISTENTE', 'indice', 0), 'id de produto sem mapa: PRODUTO_INEXISTENTE com o indice');
select is(teste.cot(jsonb_build_array(teste.beb(1), jsonb_build_object('produto_id', 'PRD-BEB01', 'quantidade', 1))),
          jsonb_build_object('ok', false, 'codigo', 'PRODUTO_INEXISTENTE', 'indice', 1), 'o código canônico direto não passa (só o id do app)');
select is(teste.cot(jsonb_build_array(jsonb_build_object('produto_id', 'app-pizza', 'quantidade', 1, 'selecoes',
            jsonb_build_array(jsonb_build_object('grupo_id', 'app-gx', 'opcao_id', 'app-grande'))))),
          jsonb_build_object('ok', false, 'codigo', 'GRUPO_INVALIDO', 'indice', 0), 'grupo sem mapa: GRUPO_INVALIDO');
select is(teste.cot(jsonb_build_array(teste.pz('s9'))),
          jsonb_build_object('ok', false, 'codigo', 'OPCAO_INEXISTENTE', 'indice', 0), 'opção sem mapa: OPCAO_INEXISTENTE');
select is(teste.cot(jsonb_build_array(teste.pz('torta'))),
          jsonb_build_object('ok', false, 'codigo', 'OPCAO_INEXISTENTE', 'indice', 0), 'mapa de opção que aponta para outro grupo: OPCAO_INEXISTENTE');
select is(teste.cot(jsonb_build_array(teste.beb(1, 0), jsonb_build_object('produto_id', 'nao-existe', 'quantidade', 1))),
          jsonb_build_object('ok', false, 'codigo', 'QUANTIDADE_INVALIDA', 'indice', 0),
          'a tradução não muda a ordem dos erros: o item 0 (quantidade) vem antes do item 1 (sem mapa)');
select is(teste.cot(null), teste.recusa('ENTRADA_INVALIDA'), 'itens nulos: ENTRADA_INVALIDA');
select is(teste.cot((select jsonb_agg(teste.beb(1)) from generate_series(1, 31))), teste.recusa('ITENS_DEMAIS'), '31 itens: ITENS_DEMAIS');
select is(teste.cot(jsonb_build_array(teste.beb(1)), 'BALCAO'), teste.recusa('ENTRADA_INVALIDA'), 'modalidade fora da lista: ENTRADA_INVALIDA');
select is(teste.cot(jsonb_build_array(jsonb_build_object('produto_id', 'app-beb1', 'quantidade', 1, 'selecoes', 'x'))),
          jsonb_build_object('ok', false, 'codigo', 'ENTRADA_INVALIDA', 'indice', 0), 'seleções que não são lista: ENTRADA_INVALIDA com o indice');
select is(teste.cot(jsonb_build_array(teste.beb(2, 2))), jsonb_build_object('ok', false, 'codigo', 'PEDIDO_MINIMO', 'minimo_centavos', 2000),
          'abaixo do pedido mínimo da loja (sobre o subtotal antes do desconto): PEDIDO_MINIMO');
update catalogo.lojas set atende_delivery = false where codigo = 'CP-MATRIZ';
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'ENTREGA', 'r1'), teste.recusa('MODALIDADE_INDISPONIVEL'), 'loja sem entrega: MODALIDADE_INDISPONIVEL');
update catalogo.lojas set atende_delivery = true where codigo = 'CP-MATRIZ';

-- ---------------------------------------------------------------------------------------------------------------------
-- B. Frete
-- ---------------------------------------------------------------------------------------------------------------------
select is((teste.cot(jsonb_build_array(teste.pz('s2')), 'ENTREGA', 'r1') ->> 'frete_centavos')::int, 500, 'entrega: frete do bairro');
select is((teste.cot(jsonb_build_array(teste.pz('s2')), 'ENTREGA', 'r1') ->> 'total_centavos')::int, 5599, 'entrega: total = subtotal + frete + taxa');
select is((teste.cot(jsonb_build_array(teste.pz('s2')), 'ENTREGA', 'r2') ->> 'frete_centavos')::int, 500, 'vizinho paga a taxa do polo (ADR-045, ADR-054)');
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'ENTREGA', 'r3'), teste.recusa('BAIRRO_INVALIDO'), 'bairro inativo: BAIRRO_INVALIDO');
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'ENTREGA', 'r4'), teste.recusa('BAIRRO_INVALIDO'), 'vizinho de polo inativo: BAIRRO_INVALIDO');
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'ENTREGA', null), teste.recusa('BAIRRO_INVALIDO'), 'entrega sem bairro: BAIRRO_INVALIDO');
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'ENTREGA', 'B1'), teste.recusa('BAIRRO_INVALIDO'), 'bairro pelo código canônico (sem mapa do app): BAIRRO_INVALIDO');
select is((teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', 'r3') ->> 'frete_centavos')::int, 0, 'retirada: frete 0 (o bairro é ignorado)');

-- ---------------------------------------------------------------------------------------------------------------------
-- C. Horário e agendamento (relógio do servidor; D12)
-- ---------------------------------------------------------------------------------------------------------------------
select is(pg_get_function_identity_arguments('public.fn_cotar_pedido_web(jsonb, text, text, text, timestamptz)'::regprocedure),
          'p_itens jsonb, p_modalidade text, p_bairro_id text, p_cupom text, p_agendamento timestamp with time zone',
          'D12: a assinatura não tem parâmetro de tempo além do p_agendamento (nem p_agora)');
select teste.hora('2026-12-11 23:59:00-03');
select is(teste.cot(jsonb_build_array(teste.pz('s2'))), teste.recusa('LOJA_FECHADA'), 'D12: com o relógio às 23:59, LOJA_FECHADA');
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, null, '2026-12-11 20:00:00-03'), teste.recusa('AGENDAMENTO_INVALIDO'),
          'D12: um agendamento no passado não abre a loja ("agora" não vem da requisição)');
select teste.hora('2026-12-11 23:00:00-03');
select is((teste.cot(jsonb_build_array(teste.pz('s2'))) ->> 'ok')::boolean, true, 'às 23:00 ainda aberta (fim inclusive, como o statusLoja do site)');
select teste.hora('2026-12-11 15:00:00-03');
select is(teste.cot(jsonb_build_array(teste.pz('s2'))), teste.recusa('LOJA_FECHADA'), 'fechada, sem agendamento: LOJA_FECHADA');
select is((teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, null, '2026-12-11 18:30:00-03') ->> 'ok')::boolean, true,
          'fechada, agendamento na grade da próxima abertura (18:30): ok');
select is((teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, null, '2026-12-11 22:30:00-03') ->> 'ok')::boolean, true,
          'último horário da grade: 30 minutos antes de fechar (22:30)');
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, null, '2026-12-11 23:00:00-03'), teste.recusa('AGENDAMENTO_INVALIDO'),
          'agendamento no fechamento (23:00): AGENDAMENTO_INVALIDO');
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, null, '2026-12-11 18:15:00-03'), teste.recusa('AGENDAMENTO_INVALIDO'),
          'agendamento fora da grade de 30 minutos (18:15): AGENDAMENTO_INVALIDO');
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, null, '2026-12-12 18:00:00-03'), teste.recusa('AGENDAMENTO_INVALIDO'),
          'antecedência máxima: só a próxima abertura (amanhã, com a de hoje ainda por vir, não vale)');
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, null, '2026-12-11 14:00:00-03'), teste.recusa('AGENDAMENTO_INVALIDO'),
          'agendamento no passado: AGENDAMENTO_INVALIDO');
select teste.hora('2026-12-11 20:00:00-03');
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, null, '2026-12-11 21:00:00-03'), teste.recusa('AGENDAMENTO_INVALIDO'),
          'loja aberta com agendamento: AGENDAMENTO_INVALIDO (o site só agenda com a loja fechada)');
select teste.hora('2026-12-11 23:30:00-03');
select is((teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, null, '2026-12-12 18:00:00-03') ->> 'ok')::boolean, true,
          'depois do fechamento: a próxima abertura é amanhã (sábado 18:00)');
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, null, '2026-12-13 18:00:00-03'), teste.recusa('AGENDAMENTO_INVALIDO'),
          'domingo, depois da próxima abertura: AGENDAMENTO_INVALIDO');
-- Virada do dia: sexta passa a ir até 01:00
update catalogo.horarios set fim = '01:00' where dia = 5;
select teste.hora('2026-12-12 00:30:00-03');
select is((teste.cot(jsonb_build_array(teste.pz('s2'))) ->> 'ok')::boolean, true, 'virada do dia: sábado 00:30 aberta pela faixa de sexta (18:00 às 01:00)');
select teste.hora('2026-12-12 01:30:00-03');
select is(teste.cot(jsonb_build_array(teste.pz('s2'))), teste.recusa('LOJA_FECHADA'), 'sábado 01:30: fechada');
select teste.hora('2026-12-11 15:00:00-03');
select is((teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, null, '2026-12-12 00:30:00-03') ->> 'ok')::boolean, true,
          'agendamento depois da meia-noite numa faixa que vira o dia (00:30 de sábado)');
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, null, '2026-12-12 01:00:00-03'), teste.recusa('AGENDAMENTO_INVALIDO'),
          'faixa que vira o dia: o fechamento (01:00) não é horário de agendamento');
update catalogo.horarios set fim = '23:00' where dia = 5;
select teste.hora('2026-12-11 20:00:00-03');

-- ---------------------------------------------------------------------------------------------------------------------
-- D. Cupons (D11, D13, seção 2.4)
-- ---------------------------------------------------------------------------------------------------------------------
-- Pizza: UMA pizza, a de maior valor unitário; combo fora
select is(teste.cot(jsonb_build_array(teste.pz('s1', 2, true), teste.pz('s2'), teste.combo()), 'RETIRADA', null, 'PIZZA20')
            - 'versao_dados' - 'linhas',
          jsonb_build_object('ok', true, 'subtotal_centavos', 19660, 'desconto_centavos', 1000, 'desconto_indice', 1, 'frete_centavos', 0,
                             'desconto_frete_centavos', 0, 'taxa_servico_centavos', 99, 'total_centavos', 18759),
          'Pizza 20%: só a pizza avulsa de maior valor (50,00), nunca o combo (60,00) nem a linha toda');
select is((teste.cot(jsonb_build_array(teste.pz('s2'), teste.pz('s1+s2')), 'RETIRADA', null, 'PIZZA20') ->> 'desconto_indice')::int, 0,
          'Pizza: empate de valor, o desconto fica na primeira linha');
select is((teste.cot(jsonb_build_array(teste.pz('s2', 3)), 'RETIRADA', null, 'PIZZA20') ->> 'desconto_centavos')::int, 1000,
          'Pizza: quantidade 3, desconto de UMA unidade');
select is((teste.cot(jsonb_build_array(teste.pz('s1', 1, true)), 'RETIRADA', null, 'P15') ->> 'desconto_centavos')::int, 650,
          'meio centavo: 15% de 43,30 = 6,495, arredonda para 6,50 (como o site)');
select is((teste.cot(jsonb_build_array(teste.pz('s1', 1, true)), 'RETIRADA', null, 'P15') ->> 'desconto_indice')::int, 0,
          'Pizza: a unidade inclui os adicionais da linha');
select is(teste.cot(jsonb_build_array(teste.combo()), 'RETIRADA', null, 'PIZZA20'), teste.recusa('CUPOM_INVALIDO'),
          'só combo + cupom Pizza: CUPOM_INVALIDO (nunca desconto zero silencioso)');
select is((teste.cot(jsonb_build_array(teste.combo(), teste.pz('s1')), 'RETIRADA', null, 'PIZZA20') ->> 'desconto_centavos')::int, 800,
          'combo + pizza avulsa: o desconto vai na pizza avulsa (40,00), mesmo com o combo mais caro');
-- Bebida
select is((teste.cot(jsonb_build_array(teste.combo(), teste.beb(1)), 'RETIRADA', null, 'BEB10') ->> 'desconto_centavos')::int, 300,
          'Bebida valor 3,00: combo + refri avulso, o desconto só no avulso');
select is((teste.cot(jsonb_build_array(teste.beb(1), teste.beb(2), teste.pz('s2')), 'RETIRADA', null, 'BEB50') ->> 'desconto_centavos')::int, 900,
          'Bebida 50%: sobre a soma das bebidas (18,00), nunca sobre a pizza');
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, 'BEB10'), teste.recusa('CUPOM_INVALIDO'),
          'cupom Bebida sem bebida avulsa: CUPOM_INVALIDO');
select is(teste.cot(jsonb_build_array(teste.combo()), 'RETIRADA', null, 'BEB10'), teste.recusa('CUPOM_INVALIDO'),
          'cupom Bebida só com o refri dentro do combo: CUPOM_INVALIDO');
select is(teste.cot(jsonb_build_array(teste.beb(1, 2)), 'ENTREGA', 'r1', 'BEBV') - 'versao_dados' - 'linhas',
          jsonb_build_object('ok', true, 'subtotal_centavos', 2000, 'desconto_centavos', 2000, 'desconto_indice', null, 'frete_centavos', 500,
                             'desconto_frete_centavos', 0, 'taxa_servico_centavos', 99, 'total_centavos', 599),
          'teto (D11): valor 30,00 sobre 20,00 de bebidas desconta 20,00; piso do total = frete + taxa (nunca descontados)');
-- Delivery
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'ENTREGA', 'r1', 'FRETE') - 'versao_dados' - 'linhas',
          jsonb_build_object('ok', true, 'subtotal_centavos', 5000, 'desconto_centavos', 0, 'desconto_indice', null, 'frete_centavos', 0,
                             'desconto_frete_centavos', 500, 'taxa_servico_centavos', 99, 'total_centavos', 5099),
          'Delivery frete grátis: zera só o frete; itens e taxa intactos');
select is((teste.cot(jsonb_build_array(teste.pz('s2')), 'ENTREGA', 'r1', 'DELIV3') ->> 'frete_centavos')::int, 200, 'Delivery valor 3,00: frete 5,00 vira 2,00');
select is((teste.cot(jsonb_build_array(teste.pz('s2')), 'ENTREGA', 'r1', 'DELIV10') ->> 'desconto_frete_centavos')::int, 500,
          'Delivery valor 10,00: teto no frete (desconta 5,00)');
select is((teste.cot(jsonb_build_array(teste.pz('s2')), 'ENTREGA', 'r1', 'DELIV10') ->> 'total_centavos')::int, 5099,
          'Delivery nunca abate a taxa de 0,99');
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, 'FRETE'), teste.recusa('CUPOM_INVALIDO'), 'Delivery na retirada: CUPOM_INVALIDO');
-- Mesmo CUPOM_INVALIDO para tudo o que não vale
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, c), teste.recusa('CUPOM_INVALIDO'), 'CUPOM_INVALIDO igual: ' || c)
  from unnest(array['NAOEXISTE', 'INATIVO', 'VENCIDO', 'FUTURO', 'SEMMAPA', 'LEGADO', 'OUTRA10']) c;  -- INATIVO e LEGADO: inativos (com e sem os campos)
select is((teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, '  pizza20 ') ->> 'desconto_centavos')::int, 1000,
          'o código digitado vale sem diferença de maiúsculas e de espaços nas pontas');
select is((teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, '   ') ->> 'desconto_centavos')::int, 0, 'cupom em branco: sem cupom');
-- Pedido mínimo do cupom
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, 'MIN100'),
          jsonb_build_object('ok', false, 'codigo', 'CUPOM_PEDIDO_MINIMO', 'minimo_centavos', 10000),
          'abaixo do mínimo do cupom: CUPOM_PEDIDO_MINIMO com o mínimo (mensagem própria)');
select is((teste.cot(jsonb_build_array(teste.pz('s1'), teste.combo()), 'RETIRADA', null, 'MIN100') ->> 'desconto_centavos')::int, 400,
          'mínimo do cupom sobre o subtotal de produtos com o combo incluído (100,00), antes do desconto');
-- Validade pelo relógio do servidor, no fuso da loja
select teste.hora('2026-12-31 20:00:00-03');
select is((teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, 'PIZZA20') ->> 'desconto_centavos')::int, 1000, 'validade inclusive: vale no dia 31/12');
select teste.hora('2027-01-01 20:00:00-03');
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, 'PIZZA20'), teste.recusa('CUPOM_INVALIDO'), 'validade: em 01/01/2027, CUPOM_INVALIDO');
select teste.hora('2026-12-20 20:00:00-03');
select is((teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, 'FUTURO') ->> 'desconto_centavos')::int, 1000, 'vigência: vale a partir do vigente_de');
select teste.hora('2026-12-11 20:00:00-03');

-- ---------------------------------------------------------------------------------------------------------------------
-- E. CHECKs da 200006
-- ---------------------------------------------------------------------------------------------------------------------
create function teste.cupom(cat text, tipo text, valor numeric, ate date default '2026-12-31', de date default null,
                            minimo numeric default 0) returns void language sql as $$
  insert into catalogo.cupons (loja_id, codigo, categoria, tipo, valor, vigente_de, valido_ate, pedido_minimo)
  values ('00000000-0000-0000-0000-00000000c001', 'CHK-' || md5(random()::text), cat, tipo, valor, de, ate, minimo) $$;
select throws_ok($$select teste.cupom('pizza', 'percentual', 0)$$, '23514', null, 'CHECK: percentual 0 recusado');
select throws_ok($$select teste.cupom('pizza', 'percentual', 100)$$, '23514', null, 'CHECK: percentual 100 recusado (1 a 99)');
select throws_ok($$select teste.cupom('bebida', 'percentual', 150)$$, '23514', null, 'CHECK: percentual 150 recusado');
select lives_ok($$select teste.cupom('pizza', 'percentual', 1)$$, 'CHECK: percentual 1 aceito');
select lives_ok($$select teste.cupom('bebida', 'percentual', 99)$$, 'CHECK: percentual 99 aceito');
select throws_ok($$select teste.cupom('bebida', 'valor', -1)$$, '23514', null, 'CHECK: valor fixo negativo recusado');
select lives_ok($$select teste.cupom('delivery', 'valor', 0)$$, 'CHECK: valor fixo 0 aceito (>= 0)');
select throws_ok($$select teste.cupom('pizza', 'valor', 5)$$, '23514', null, 'CHECK: Pizza só percentual');
select throws_ok($$select teste.cupom('bebida', 'frete', 0)$$, '23514', null, 'CHECK: Bebida não tem frete grátis');
select throws_ok($$select teste.cupom('delivery', 'percentual', 10)$$, '23514', null, 'CHECK: Delivery só frete ou valor');
select throws_ok($$select teste.cupom('refrigerante', 'percentual', 10)$$, '23514', null, 'CHECK: categoria fora da lista');
select throws_ok($$select teste.cupom('pizza', 'percentual', 10, null)$$, '23514', null, 'validade obrigatória em cupom ativo novo');
select throws_ok($$select teste.cupom(null, 'percentual', 10)$$, '23514', null, 'categoria obrigatória em cupom ativo novo');
select throws_ok($$select teste.cupom('pizza', 'percentual', 10, '2026-12-31', null, null)$$, '23514', null, 'pedido mínimo obrigatório em cupom ativo novo');
select throws_ok($$select teste.cupom('pizza', 'percentual', 10, '2026-12-31', null, -1)$$, '23514', null, 'pedido mínimo negativo recusado');
select throws_ok($$select teste.cupom('pizza', 'percentual', 10, '2026-12-01', '2026-12-10')$$, '23514', null, 'validade antes do início recusada');
-- Obrigatórios só para cupom ATIVO (opção 1 da seção 2.4 g, decisão do Alfredo em 11/12)
select lives_ok($$insert into catalogo.cupons (loja_id, codigo, tipo, valor, ativo)
                  values ('00000000-0000-0000-0000-00000000c001', 'INATIVO-SEM', 'valor', 5, false)$$,
                'cupom INATIVO sem categoria, mínimo e validade: aceito ao inserir');
select throws_ok($$insert into catalogo.cupons (loja_id, codigo, tipo, valor, ativo)
                   values ('00000000-0000-0000-0000-00000000c001', 'ATIVO-SEM', 'valor', 5, true)$$, '23514', null,
                 'cupom ATIVO sem categoria, mínimo e validade: recusado ao inserir');
select lives_ok($$update catalogo.cupons set valor = 21 where codigo = 'LEGADO'$$,
                'cupom inativo sem os campos (o antigo): pode ser alterado sem ser ativado');
select throws_ok($$update catalogo.cupons set ativo = true where codigo = 'LEGADO'$$, '23514', null,
                 'ATIVAR sem os três campos: recusado');
select throws_ok($$update catalogo.cupons set ativo = true, categoria = 'pizza', pedido_minimo = 0 where codigo = 'LEGADO'$$,
                 '23514', null, 'ativar com só dois dos três campos (sem validade): recusado');
select throws_ok($$update catalogo.cupons set valido_ate = null where codigo = 'PIZZA20'$$, '23514', null,
                 'cupom ativo: apagar a validade ao atualizar é recusado');
select throws_ok($$update catalogo.cupons set categoria = null where codigo = 'BEB10'$$, '23514', null,
                 'cupom ativo: apagar a categoria ao atualizar é recusado');
select throws_ok($$update catalogo.cupons set pedido_minimo = null where codigo = 'FRETE'$$, '23514', null,
                 'cupom ativo: apagar o pedido mínimo ao atualizar é recusado');
select lives_ok($$update catalogo.cupons set ativo = false, valido_ate = null where codigo = 'INATIVO'$$,
                'cupom inativo: pode ficar sem validade');
select lives_ok($$update catalogo.cupons set categoria = 'bebida', pedido_minimo = 0, valido_ate = '2026-12-31', ativo = true
                   where codigo = 'INATIVO-SEM'$$,
                'classificar e ativar no MESMO update, com os três campos: aceito');
select is((select count(*)::int from catalogo.cupons
            where ativo and (categoria is null or pedido_minimo is null or valido_ate is null)), 0,
          'nenhum cupom fica ativo e inutilizável (ativo sem algum dos três campos)');
select is((select array_agg(conname::text || '=' || convalidated order by conname) from pg_constraint
            where conrelid = 'catalogo.cupons'::regclass and contype = 'c' and conname like 'cupons\_%'),
          array['cupons_campos_obrigatorios_check=true', 'cupons_categoria_check=true', 'cupons_categoria_tipo_check=true',
                'cupons_pedido_minimo_check=true', 'cupons_tipo_check=true', 'cupons_validade_depois_do_inicio_check=true',
                'cupons_valor_check=true'],
          'todos os CHECKs nascem validados (nenhum NOT VALID; sem migration de VALIDATE depois)');
select is((select pg_get_constraintdef(oid) from pg_constraint
            where conrelid = 'catalogo.cupons'::regclass and conname = 'cupons_campos_obrigatorios_check'),
          'CHECK (((NOT ativo) OR ((categoria IS NOT NULL) AND (pedido_minimo IS NOT NULL) AND (valido_ate IS NOT NULL))))',
          'o CHECK dos obrigatórios vale só para cupom ativo');
select hasnt_column('catalogo', 'cupons', 'limite_usos', 'limite de uso fica fora do ARQ-07 (seção 2.4 f)');
select is((select count(*)::int from information_schema.columns where table_schema = 'catalogo' and table_name = 'cupons'
            and column_name in ('categoria', 'pedido_minimo', 'valido_ate') and column_default is not null), 0,
          'nenhum default nas colunas novas (30 dias, R$ 30,00: só sugestões do painel)');

-- ---------------------------------------------------------------------------------------------------------------------
-- F. versao_dados: muda com o que muda o total; não muda com custo
-- ---------------------------------------------------------------------------------------------------------------------
create table teste.v (nome text primary key, versao text);
create function teste.versao() returns text language sql volatile as $$
  select teste.cot(jsonb_build_array(teste.pz('s2'))) ->> 'versao_dados' $$;
insert into teste.v values ('base', teste.versao());
select matches((select versao from teste.v where nome = 'base'), '^[0-9a-f]{64}$', 'versao_dados é SHA-256 em hex');
select is(teste.versao(), (select versao from teste.v where nome = 'base'), 'mesma entrada, mesmos dados: mesma versao_dados');
create function teste.muda(nome text, mudar text, voltar text) returns void language plpgsql as $$
begin
  execute mudar; insert into teste.v values (nome, teste.versao()); execute voltar;
end $$;
select teste.muda('taxa',     $$update catalogo.lojas set taxa_servico = 1.00 where codigo = 'CP-MATRIZ'$$, $$update catalogo.lojas set taxa_servico = 0.99 where codigo = 'CP-MATRIZ'$$);
select teste.muda('minimo',   $$update catalogo.lojas set pedido_minimo = 21 where codigo = 'CP-MATRIZ'$$, $$update catalogo.lojas set pedido_minimo = 20 where codigo = 'CP-MATRIZ'$$);
select teste.muda('preco',    $$update catalogo.precos_produto_canal set preco = 51 where produto_id = '00000000-0000-0000-0000-0000000000a3'$$, $$update catalogo.precos_produto_canal set preco = 50 where produto_id = '00000000-0000-0000-0000-0000000000a3'$$);
select teste.muda('esgotado', $$update catalogo.produtos set esgotado = true where codigo = 'PRD-BEB02'$$, $$update catalogo.produtos set esgotado = false where codigo = 'PRD-BEB02'$$);
select teste.muda('opcao',    $$update catalogo.opcoes set preco = 3.40 where codigo = 'ovo'$$, $$update catalogo.opcoes set preco = 3.30 where codigo = 'ovo'$$);
select teste.muda('grupo',    $$update catalogo.grupos_opcoes set maximo = 1 where codigo = 'gp-e'$$, $$update catalogo.grupos_opcoes set maximo = 2 where codigo = 'gp-e'$$);
select teste.muda('cupom',    $$update catalogo.cupons set valor = 4 where codigo = 'BEB10'$$, $$update catalogo.cupons set valor = 3 where codigo = 'BEB10'$$);
select teste.muda('bairro',   $$update catalogo.bairros set taxa = 6 where codigo = 'B1'$$, $$update catalogo.bairros set taxa = 5 where codigo = 'B1'$$);
select teste.muda('horario',  $$update catalogo.horarios set fim = '23:30' where dia = 0$$, $$update catalogo.horarios set fim = '23:00' where dia = 0$$);
select teste.muda('mapa',     $$insert into catalogo.mapeamento_legado values ('00000000-0000-0000-0000-00000000c001', 'bairro', 'app', 'r5', 'B5', null)$$, $$delete from catalogo.mapeamento_legado where codigo_legado = 'r5'$$);
select teste.muda('sabores',  $$update catalogo.limites_sabores set max_sabores = 3 where contexto = 'AVULSA'$$, $$update catalogo.limites_sabores set max_sabores = 2 where contexto = 'AVULSA'$$);
select teste.muda('canal',    $$update catalogo.canais set ativo = false where id = 'DELIVERY'$$, $$update catalogo.canais set ativo = true where id = 'DELIVERY'$$);
select teste.muda('repasse',  $$update catalogo.bairros set repasse_entregador = 9 where codigo = 'B1'$$, $$update catalogo.bairros set repasse_entregador = 1 where codigo = 'B1'$$);
select teste.muda('custo',    $$update catalogo.bairros set custo_logistico = 9 where codigo = 'B1'$$, $$update catalogo.bairros set custo_logistico = 0.5 where codigo = 'B1'$$);
select teste.muda('rotulo',   $$update catalogo.cupons set rotulo = 'outro texto' where codigo = 'BEB10'$$, $$update catalogo.cupons set rotulo = '' where codigo = 'BEB10'$$);
select teste.muda('outra',    $$update catalogo.cupons set valor = 11 where codigo = 'OUTRA10'$$, $$update catalogo.cupons set valor = 10 where codigo = 'OUTRA10'$$);
select isnt((select versao from teste.v where nome = n), (select versao from teste.v where nome = 'base'), 'versao_dados muda com: ' || n)
  from unnest(array['taxa', 'minimo', 'preco', 'esgotado', 'opcao', 'grupo', 'cupom', 'bairro', 'horario', 'mapa', 'sabores', 'canal']) n;
select is((select versao from teste.v where nome = n), (select versao from teste.v where nome = 'base'), 'versao_dados NÃO muda com: ' || n)
  from unnest(array['repasse', 'custo', 'rotulo', 'outra']) n;
select is(teste.versao(), (select versao from teste.v where nome = 'base'), 'depois de desfazer as mudanças, a versao_dados volta a ser a mesma');

-- ---------------------------------------------------------------------------------------------------------------------
-- G. Segurança da cotação
-- ---------------------------------------------------------------------------------------------------------------------
select ok(not has_function_privilege(r, 'public.fn_cotar_pedido_web(jsonb, text, text, text, timestamptz)', 'EXECUTE'),
          'fn_cotar_pedido_web: ' || r || ' não executa')
  from unnest(array['anon', 'authenticated']) r;
select ok(has_function_privilege('service_role', 'public.fn_cotar_pedido_web(jsonb, text, text, text, timestamptz)', 'EXECUTE'),
          'fn_cotar_pedido_web: service_role executa');
select is((select array_agg(x.quem order by x.quem) from (select case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee)::text end as quem
             from pg_proc p, aclexplode(p.proacl) a
            where p.oid = 'public.fn_cotar_pedido_web(jsonb, text, text, text, timestamptz)'::regprocedure and a.privilege_type = 'EXECUTE') x),
          array['fn_cotacao_web_dono', 'service_role'], 'fn_cotar_pedido_web: EXECUTE só da dona e da service_role (nada de PUBLIC)');
set local role anon;
select throws_ok($$select public.fn_cotar_pedido_web('[]', 'RETIRADA', null, null, null)$$, '42501', null, 'anon chamando a cotação: permission denied');
reset role;
set local role authenticated;
select throws_ok($$select public.fn_cotar_pedido_web('[]', 'RETIRADA', null, null, null)$$, '42501', null, 'authenticated chamando a cotação: permission denied');
reset role;
set local role service_role;
select is((public.fn_cotar_pedido_web(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, null, null) ->> 'total_centavos')::int, 5099,
          'service_role cota');
reset role;
select is((select array[prosecdef::text, provolatile::text, pg_get_userbyid(proowner)::text] from pg_proc
            where oid = 'public.fn_cotar_pedido_web(jsonb, text, text, text, timestamptz)'::regprocedure),
          array['true', 's', 'fn_cotacao_web_dono'], 'fn_cotar_pedido_web: SECURITY DEFINER, STABLE, dona fn_cotacao_web_dono');
select is((select proconfig from pg_proc where oid = 'public.fn_cotar_pedido_web(jsonb, text, text, text, timestamptz)'::regprocedure),
          array['search_path=pg_catalog, catalogo, public, pg_temp'], 'search_path especificado, com pg_temp por último');
select is((select array[prosecdef::text, provolatile::text, pg_get_userbyid(proowner)::text, array_to_string(proconfig, ',')] from pg_proc
            where oid = 'public.fn_cotacao_agora()'::regprocedure),
          array['false', 's', 'fn_cotacao_agora_dono', 'search_path=pg_catalog, pg_temp'], 'fn_cotacao_agora: sem DEFINER, STABLE, dona própria');
select ok(not has_function_privilege(r, 'public.fn_cotacao_agora()', 'EXECUTE'), 'fn_cotacao_agora: ' || r || ' não executa')
  from unnest(array['anon', 'authenticated', 'service_role']) r;
select ok(has_function_privilege('fn_cotacao_web_dono', 'public.fn_cotacao_agora()', 'EXECUTE'), 'fn_cotacao_agora: só a dona da cotação executa');
select is((select array[rolcanlogin, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole, rolreplication, rolinherit] from pg_roles where rolname = r),
          array[false, false, false, false, false, false, false], r || ': NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT')
  from unnest(array['fn_cotacao_web_dono', 'fn_cotacao_agora_dono']) r;
select is((select count(*)::int from pg_namespace n where has_schema_privilege(r, n.oid, 'CREATE')
             and n.nspname !~ '^pg_(toast_)?temp_'), 0, r || ': sem CREATE em schema nenhum')
  from unnest(array['fn_cotacao_web_dono', 'fn_cotacao_agora_dono']) r;
select is((select count(*)::int from pg_auth_members m join pg_roles x on x.oid in (m.roleid, m.member) where x.rolname = r), 0,
          r || ': sem membros e não é membro de ninguém')
  from unnest(array['fn_cotacao_web_dono', 'fn_cotacao_agora_dono']) r;
select ok(not has_column_privilege('fn_cotacao_web_dono', 'catalogo.bairros', c, 'SELECT'), 'dona da cotação não lê bairros.' || c)
  from unnest(array['repasse_entregador', 'custo_logistico']) c;
select ok(not has_table_privilege('fn_cotacao_web_dono', 'catalogo.' || t, 'SELECT'), 'dona da cotação não lê catalogo.' || t)
  from unnest(array['insumos', 'ficha_produto', 'parametros_custo', 'membros_loja', 'fornecedores', 'movimentos_estoque']) t;
select ok(not has_table_privilege('fn_cotacao_web_dono', 'catalogo.' || t, p), 'dona da cotação não escreve em catalogo.' || t || ' (' || p || ')')
  from unnest(array['cupons', 'precos_produto_canal', 'bairros']) t, unnest(array['INSERT', 'UPDATE', 'DELETE']) p;
set local role fn_cotacao_web_dono;
select is((select array_agg(codigo order by codigo) from catalogo.lojas), array['CP-MATRIZ'], 'políticas próprias: a dona da cotação só vê a loja CP-MATRIZ');
select is((select count(*)::int from catalogo.cupons where codigo = 'OUTRA10'), 0, 'políticas próprias: não vê cupom de outra loja');
reset role;
select is((select count(*)::int from pg_policies where schemaname = 'catalogo' and (qual = 'true' or with_check = 'true')), 0,
          'continua sem política using(true) no catalogo');
-- search_path sequestrado: tabelas temporárias com os mesmos nomes não mudam o resultado
create temp table precos_produto_canal (preco numeric);
create temp table cupons (codigo text, valor numeric);
create temp table mapeamento_legado (codigo_legado text, id_canonico text);
insert into pg_temp.precos_produto_canal values (0.01);
insert into pg_temp.cupons values ('PIZZA20', 99);
insert into pg_temp.mapeamento_legado values ('app-pizza', 'X');
set local search_path = pg_temp, public, catalogo;
select is((teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, 'PIZZA20') ->> 'total_centavos')::int, 4099,
          'pg_temp com tabelas de mesmo nome: a cotação não muda (todo objeto qualificado, pg_temp por último)');
reset search_path;
-- Nenhuma escrita: as tabelas do catalogo ficam iguais depois de várias cotações
create function teste.impressao() returns text language sql as $$
  select md5(string_agg(t || ':' || h, ',' order by t)) from (
    select 'cupons' t, md5(coalesce(string_agg(c::text, ',' order by c.id), '')) h from catalogo.cupons c union all
    select 'precos', md5(coalesce(string_agg(p::text, ',' order by p.id), '')) from catalogo.precos_produto_canal p union all
    select 'bairros', md5(coalesce(string_agg(b::text, ',' order by b.id), '')) from catalogo.bairros b union all
    select 'mapa', md5(coalesce(string_agg(m::text, ',' order by m.entidade, m.codigo_legado), '')) from catalogo.mapeamento_legado m union all
    select 'lojas', md5(coalesce(string_agg(l::text, ',' order by l.id), '')) from catalogo.lojas l union all
    select 'limites', (select count(*)::text from limites.cotacao_janela)) x $$;
insert into teste.v values ('antes', teste.impressao());
select teste.cot(jsonb_build_array(teste.pz('s1+s2', 2, true), teste.beb(1), teste.combo()), 'ENTREGA', 'r2', c)
  from unnest(array['PIZZA20', 'BEB50', 'FRETE', 'MIN100', 'NAOEXISTE']) c;
select is(teste.impressao(), (select versao from teste.v where nome = 'antes'), 'nenhuma escrita: catalogo e limitador iguais antes e depois das cotações');
select ok(teste.cot(jsonb_build_array(teste.pz('s2'), teste.beb(1)), 'ENTREGA', 'r1', 'PIZZA20')::text !~* '(repasse|custo|9999)',
          'a saída não tem repasse, custo nem preço de outro canal');

-- ---------------------------------------------------------------------------------------------------------------------
-- H. Teto com percentual acima do CHECK (P-CUP-3: só no banco local, tirando o CHECK)
-- ---------------------------------------------------------------------------------------------------------------------
-- Defesa em profundidade: mesmo sem o CHECK dos obrigatórios (só neste banco), a cotação recusa cupom ativo sem os campos.
alter table catalogo.cupons drop constraint cupons_campos_obrigatorios_check;
insert into catalogo.cupons (loja_id, codigo, tipo, valor, ativo)
values ('00000000-0000-0000-0000-00000000c001', 'SEMCAMPOS', 'percentual', 20, true);
insert into catalogo.mapeamento_legado values ('00000000-0000-0000-0000-00000000c001', 'cupom', 'app', 'SEMCAMPOS', 'SEMCAMPOS', null);
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'RETIRADA', null, 'SEMCAMPOS'), teste.recusa('CUPOM_INVALIDO'),
          'cotação: cupom ativo sem os campos (só possível sem o CHECK) dá CUPOM_INVALIDO');
alter table catalogo.cupons drop constraint cupons_valor_check;
insert into catalogo.cupons (loja_id, codigo, categoria, tipo, valor, valido_ate, pedido_minimo)
values ('00000000-0000-0000-0000-00000000c001', 'P150', 'pizza', 'percentual', 150, '2026-12-31', 0);
insert into catalogo.mapeamento_legado values ('00000000-0000-0000-0000-00000000c001', 'cupom', 'app', 'P150', 'P150', null);
select is(teste.cot(jsonb_build_array(teste.pz('s2')), 'ENTREGA', 'r1', 'P150') - 'versao_dados' - 'linhas',
          jsonb_build_object('ok', true, 'subtotal_centavos', 5000, 'desconto_centavos', 5000, 'desconto_indice', 0, 'frete_centavos', 500,
                             'desconto_frete_centavos', 0, 'taxa_servico_centavos', 99, 'total_centavos', 599),
          'teto (D11): 150% de uma pizza desconta só o valor dela; total = frete + taxa');

-- ---------------------------------------------------------------------------------------------------------------------
-- I. Limitador: contrato de acesso (L1 a L7)
-- ---------------------------------------------------------------------------------------------------------------------
select ok(not has_schema_privilege(r, 'limites', 'USAGE'), 'L1: ' || r || ' sem USAGE no schema limites')
  from unnest(array['anon', 'authenticated', 'service_role']) r;
select ok(not has_table_privilege(r, 'limites.cotacao_janela', p), 'L1: ' || r || ' sem ' || p || ' na tabela')
  from unnest(array['anon', 'authenticated', 'service_role']) r,
       unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) p;
create function teste.como(papel text, comando text) returns text language plpgsql as $$
begin
  execute format('set local role %I', papel);
  begin execute comando; exception when insufficient_privilege then reset role; return '42501'; end;
  reset role; return 'passou';
end $$;
select is(teste.como(r, c), '42501', 'L2: ' || r || ' direto na tabela: ' || split_part(c, ' ', 1) || ' recusado')
  from unnest(array['anon', 'authenticated', 'service_role']) r,
       unnest(array['select * from limites.cotacao_janela',
                    'insert into limites.cotacao_janela values (decode(repeat(''00'', 32), ''hex''), now(), 1)',
                    'update limites.cotacao_janela set n = n + 1',
                    'delete from limites.cotacao_janela',
                    'truncate limites.cotacao_janela']) c;
select is(teste.como(r, $$select public.fn_limite_cotacao(decode(repeat('11', 32), 'hex'), 'ip')$$), '42501', 'L3: ' || r || ' não executa a função')
  from unnest(array['anon', 'authenticated']) r;
select is(teste.como('service_role', $$select public.fn_limite_cotacao(decode(repeat('11', 32), 'hex'), 'ip')$$), 'passou', 'L3: service_role executa');
select is((select array_agg(x.quem order by x.quem) from (select case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee)::text end as quem
             from pg_proc p, aclexplode(p.proacl) a
            where p.oid = 'public.fn_limite_cotacao(bytea, text)'::regprocedure and a.privilege_type = 'EXECUTE') x),
          array['fn_limite_cotacao_dono', 'service_role'], 'L4: EXECUTE só da dona e da service_role; nenhum PUBLIC');
select is((select array[prosecdef::text, provolatile::text, pg_get_userbyid(proowner)::text,
                        pg_get_function_identity_arguments(oid)] from pg_proc where oid = 'public.fn_limite_cotacao(bytea, text)'::regprocedure),
          array['true', 'v', 'fn_limite_cotacao_dono', 'p_chave bytea, p_tipo text'],
          'L5: SECURITY DEFINER, VOLATILE, dona fn_limite_cotacao_dono, assinatura (bytea, text) sem limite numérico');
select is((select proconfig from pg_proc where oid = 'public.fn_limite_cotacao(bytea, text)'::regprocedure),
          array['search_path=pg_catalog, limites, pg_temp', 'statement_timeout=300ms', 'lock_timeout=50ms'],
          'L5: search_path termina em pg_temp; statement_timeout 300ms e lock_timeout 50ms');
select is((select array[prosecdef::text, provolatile::text, pg_get_userbyid(proowner)::text, array_to_string(proconfig, ',')] from pg_proc
            where oid = 'limites.janela_atual()'::regprocedure),
          array['false', 's', 'limites_dono', 'search_path=pg_catalog, pg_temp'], 'D10: janela_atual sem DEFINER, STABLE, dona limites_dono');
select is((select array_agg(x.quem order by x.quem) from (select case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee)::text end as quem
             from pg_proc p, aclexplode(p.proacl) a where p.oid = 'limites.janela_atual()'::regprocedure and a.privilege_type = 'EXECUTE') x),
          array['fn_limite_cotacao_dono', 'limites_dono'], 'D10: janela_atual executada só pela fn_limite_cotacao_dono (e a dona)');
select is((select array[rolcanlogin, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole, rolreplication, rolinherit] from pg_roles where rolname = r),
          array[false, false, false, false, false, false, false], 'L6: ' || r || ' com os atributos do contrato')
  from unnest(array['limites_dono', 'fn_limite_cotacao_dono']) r;
select is((select count(*)::int from pg_namespace n where has_schema_privilege(r, n.oid, 'CREATE')
             and n.nspname !~ '^pg_(toast_)?temp_'), 0, 'L6: ' || r || ' sem CREATE em schema nenhum')
  from unnest(array['limites_dono', 'fn_limite_cotacao_dono']) r;
select is((select count(*)::int from pg_auth_members m join pg_roles x on x.oid in (m.roleid, m.member) where x.rolname = r), 0,
          'L6: ' || r || ' sem vínculos (fora o do ADR-060, que no Supabase fica com o criador)')
  from unnest(array['limites_dono', 'fn_limite_cotacao_dono']) r;
select is((select array[pg_get_userbyid(relowner)::text, relrowsecurity::text, relforcerowsecurity::text] from pg_class
            where oid = 'limites.cotacao_janela'::regclass),
          array['limites_dono', 'true', 'true'], 'L7: dona limites_dono, RLS ligada e forçada');
select is((select array_agg(pg_get_userbyid(a.grantee)::text || ':' || a.privilege_type order by pg_get_userbyid(a.grantee)::text || ':' || a.privilege_type)
             from pg_class c, aclexplode(c.relacl) a
            where c.oid = 'limites.cotacao_janela'::regclass and a.grantee <> c.relowner),
          array['fn_limite_cotacao_dono:DELETE', 'fn_limite_cotacao_dono:INSERT', 'fn_limite_cotacao_dono:SELECT'],
          'L7: na tabela, só a fn_limite_cotacao_dono, com SELECT, INSERT e DELETE (sem TRUNCATE, REFERENCES, TRIGGER, UPDATE amplo)');
select is((select array_agg(a.attname::text || ':' || pg_get_userbyid(x.grantee)::text || ':' || x.privilege_type order by a.attname, x.privilege_type)
             from pg_attribute a, aclexplode(a.attacl) x
            where a.attrelid = 'limites.cotacao_janela'::regclass and a.attacl is not null),
          array['n:fn_limite_cotacao_dono:UPDATE'], 'L7: UPDATE só na coluna n');
select is((select array_agg(policyname::text || ':' || cmd || ':' || array_to_string(roles, ',') order by policyname) from pg_policies
            where schemaname = 'limites' and tablename = 'cotacao_janela'),
          array['lim_contar:UPDATE:fn_limite_cotacao_dono', 'lim_inserir:INSERT:fn_limite_cotacao_dono',
                'lim_ler:SELECT:fn_limite_cotacao_dono', 'lim_limpar:DELETE:fn_limite_cotacao_dono'],
          'L7: quatro políticas, todas só para a fn_limite_cotacao_dono');

-- ---------------------------------------------------------------------------------------------------------------------
-- J. Limitador: execução (L8 a L12, L15, L16), com a janela injetada
-- ---------------------------------------------------------------------------------------------------------------------
create function teste.chave(t text) returns bytea language sql as $$ select sha256(convert_to('teste:' || t, 'UTF8')) $$;
create function teste.lim(t text, tipo text default 'ip') returns jsonb language sql volatile as $$
  select public.fn_limite_cotacao(teste.chave(t), tipo) $$;
create function teste.janela(ts timestamptz) returns void language sql as $$ update teste.janela set agora = ts $$;
create table teste.res (k text, i int, r jsonb);
select teste.janela('2026-12-11 12:00:00+00');
insert into teste.res select 'L8', i, teste.lim('L8') from generate_series(1, 31) i;
select is((select array_agg(array[(r ->> 'n')::text, r ->> 'permitido'] order by i) from teste.res where k = 'L8' and i in (1, 2, 31)),
          array[array['1', 'true'], array['2', 'true'], array['31', 'false']], 'L8: n = 1, 2, 31; permitido = sim, sim, não (limite 30 do ip)');
select is((select r ->> 'reinicia_em' from teste.res where k = 'L8' and i = 1)::timestamptz, '2026-12-11 12:01:00+00'::timestamptz,
          'L8: reinicia_em = fim da janela');
-- L9: limpeza de no máximo 50 por chamada; janelas com menos de 10 minutos ficam
insert into limites.cotacao_janela (chave, janela, n)
  select teste.chave('velha' || g), timestamptz '2026-12-11 12:00:00+00' - make_interval(mins => 11 + (g % 50)), 1 from generate_series(1, 120) g;
insert into limites.cotacao_janela (chave, janela, n)
  select teste.chave('recente' || g), timestamptz '2026-12-11 12:00:00+00' - make_interval(mins => g), 1 from generate_series(1, 9) g;
create function teste.velhas() returns int language sql as $$
  select count(*)::int from limites.cotacao_janela where janela < timestamptz '2026-12-11 11:50:00+00' $$;
select is(teste.velhas(), 120, 'L9: 120 janelas velhas plantadas (11 a 60 minutos)');
select teste.lim('L9');
select is(teste.velhas(), 70, 'L9: uma chamada apaga exatamente 50');
select teste.lim('L9');
select is(teste.velhas(), 20, 'L9: a segunda apaga mais 50');
select teste.lim('L9');
select is(teste.velhas(), 0, 'L9: a terceira apaga as 20 restantes');
select is((select count(*)::int from limites.cotacao_janela where chave in (select teste.chave('recente' || g) from generate_series(1, 9) g)), 9,
          'L9: as janelas com menos de 10 minutos ficam');
-- L10: a role da função, direto (simula o corpo), não escapa das políticas nem do privilégio de coluna
insert into limites.cotacao_janela values (teste.chave('L10-velha'), '2026-12-11 11:30:00+00', 3);
select is(teste.como('fn_limite_cotacao_dono', $$insert into limites.cotacao_janela values (decode(repeat('22', 32), 'hex'), '2026-12-11 12:00:00+00', 5)$$),
          '42501', 'L10: inserir com n = 5 recusado (WITH CHECK)');
select is(teste.como('fn_limite_cotacao_dono', $$insert into limites.cotacao_janela values (decode(repeat('22', 32), 'hex'), '2026-12-11 12:07:00+00', 1)$$),
          '42501', 'L10: inserir janela de outro minuto recusado (WITH CHECK)');
select is(teste.como('fn_limite_cotacao_dono', $$update limites.cotacao_janela set janela = janela + interval '1 minute'$$),
          '42501', 'L10: mudar a janela recusado (privilégio de coluna)');
select is(teste.como('fn_limite_cotacao_dono', $$update limites.cotacao_janela set chave = decode(repeat('33', 32), 'hex')$$),
          '42501', 'L10: mudar a chave recusado (privilégio de coluna)');
select is(teste.como('fn_limite_cotacao_dono', $$update limites.cotacao_janela set n = n + 1 where janela = '2026-12-11 11:30:00+00'$$),
          '42501', 'L10: recontar janela velha recusado (WITH CHECK exige o minuto atual)');
select is(teste.como('fn_limite_cotacao_dono', $$truncate limites.cotacao_janela$$), '42501', 'L10: TRUNCATE recusado');
select is(teste.como('fn_limite_cotacao_dono', $$delete from limites.cotacao_janela where chave = teste.chave('L8')$$), 'passou',
          'L10: apagar linha recente não dá erro...');
select is((select n from limites.cotacao_janela where chave = teste.chave('L8')), 31, '...mas a política não deixa apagar (a linha continua)');
select is((select n from limites.cotacao_janela where chave = teste.chave('L10-velha')), 3, 'L10: a janela velha não foi recontada');
-- L11: search_path sequestrado
create temp table cotacao_janela (chave bytea, janela timestamptz, n int);
set local search_path = pg_temp, public;
select teste.lim('L11');
reset search_path;
select is((select count(*)::int from pg_temp.cotacao_janela), 0, 'L11: a temporária com o mesmo nome fica vazia');
select is((select n from limites.cotacao_janela where chave = teste.chave('L11')), 1, 'L11: a função gravou na tabela de verdade');
-- L12: entrada inválida é erro de configuração (P0001)
select throws_ok(format('select public.fn_limite_cotacao(%L::bytea, %L)', teste.chave('x'), t), 'P0001', null, 'L12: p_tipo ' || t || ' recusado')
  from unnest(array['x', 'IP', 'Global', '']) t;
select throws_ok($$select public.fn_limite_cotacao(decode(repeat('11', 32), 'hex'), null)$$, 'P0001', null, 'L12: p_tipo nulo recusado');
select throws_ok($$select public.fn_limite_cotacao(null, 'ip')$$, 'P0001', null, 'L12: p_chave nula recusada');
select throws_ok($$select public.fn_limite_cotacao(decode(repeat('11', 31), 'hex'), 'ip')$$, 'P0001', null, 'L12: p_chave curta recusada');
select throws_ok($$select public.fn_limite_cotacao(decode(repeat('11', 33), 'hex'), 'ip')$$, 'P0001', null, 'L12: p_chave longa recusada');
-- L15: relógio injetado; virada do minuto e limpeza
select teste.janela('2026-12-11 13:00:00+00');
insert into teste.res select 'L15a', i, teste.lim('L15') from generate_series(1, 31) i;
select is((select count(*)::int from teste.res where k = 'L15a' and (r ->> 'permitido')::boolean), 30, 'L15: às 13:00, 30 permitidas...');
select is((select r ->> 'permitido' from teste.res where k = 'L15a' and i = 31), 'false', '...e a 31ª não');
select teste.janela('2026-12-11 13:01:30+00');
select is(teste.lim('L15') - 'reinicia_em', jsonb_build_object('permitido', true, 'n', 1), 'L15: às 13:01, balde novo com n = 1');
select teste.janela('2026-12-11 13:11:00+00');
select teste.lim('L15-outra');
select is((select array_agg(to_char(janela at time zone 'UTC', 'HH24:MI') order by janela) from limites.cotacao_janela where chave = teste.chave('L15')),
          array['13:01'], 'L15: às 13:11, a limpeza apaga a janela de 13:00 e não a de 13:01');
-- L16: constantes da função
select teste.janela('2026-12-11 14:00:00+00');
insert into teste.res select 'L16:' || t, i, teste.lim('L16-' || t, t)
  from (values ('sessao', 30), ('ip', 30), ('sem_sessao', 10), ('global', 300)) v(t, lim), generate_series(1, lim + 1) i;
select is((select count(*)::int from teste.res where k = 'L16:' || t and (r ->> 'permitido')::boolean), lim,
          'L16: ' || t || ' permite exatamente ' || lim || ' por minuto')
  from (values ('sessao', 30), ('ip', 30), ('sem_sessao', 10), ('global', 300)) v(t, lim);
select is((select (r ->> 'n')::int from teste.res where k = 'L8' and i = 31), 31, 'baldes não se misturam: o L8 seguiu na própria contagem');
select ok((select prosrc from pg_proc where oid = 'public.fn_limite_cotacao(bytea, text)'::regprocedure) !~* '(current_setting|getenv|from (catalogo|public)\.)',
          'L16: os limites não vêm do ambiente nem de tabela');

select * from finish();
rollback;
