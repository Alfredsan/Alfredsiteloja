-- =====================================================================================================================
-- Carga da staging do DeepSeek → esquema `catalogo` (Fase 1 do banco-alvo). NÃO é migration.
--
-- Fonte: data/staging/2026-12-02/*.csv do repositório da Produção, commit db5986f (rodada 3; RELATORIO_VALIDACAO.md:
-- APROVADO COM ALERTAS, 0 bloqueios). Os CSVs NÃO entram neste repositório: são lidos de uma pasta local.
--
-- Uso (uma transação só; qualquer erro desfaz tudo):
--   psql "<conexão>" -v ON_ERROR_STOP=1 -1 -v dir=/caminho/da/staging -f supabase/carga/carga_staging.sql
--
-- Idempotente: rodar de novo não duplica nada.
--   - Tabelas com código: upsert por (loja_id, codigo)  → lojas (codigo), produtos, grupos_opcoes, bairros, cupons,
--     insumos, categorias.
--   - opcoes: upsert por (grupo_id, codigo). O código da opção é único no GRUPO, não na loja (a staging tem 49 códigos
--     repetidos entre grupos, ex.: o mesmo sabor no grupo de cada combo).
--   - Sem código: upsert pela chave natural (canais, variacoes, limites_sabores, horarios, combos, mapeamento_legado,
--     inventario_inicial) ou pelo id estável da staging (uuid v5 derivado dos códigos, igual nas rodadas 737d5d8,
--     a72a79a e db5986f: precos, fichas, combo_itens, receitas_producao, fornecedores, parametros_custo).
--   - Trava (seção 2): id NOVO para uma chave natural ou código que já existe no banco, ou chave repetida na própria
--     staging, PARA a carga (nada é gravado), em vez de criar uma segunda linha.
-- Estoque: só por movimentação. insumos não tem saldo; a carga RECUSA estoque_atual diferente de zero e transforma cada
--   linha de inventario_inicial num movimento 'INVENTARIO_INICIAL' com chave de idempotência (a staging de db5986f tem 0
--   linhas de inventário: nenhum movimento é criado).
-- public: só preenche loja_id onde está nulo (ARQ-02, migration 20261203200005), com a loja CP-MATRIZ. Nenhuma outra
--   coluna do public muda; o site continua lendo o mesmo cardápio.
-- NÃO rodar no Supabase sem o OK do Alfredo e sem a auditoria do ChatGPT (GOV-01).
-- =====================================================================================================================

\set ON_ERROR_STOP 1
-- O \copy não expande variáveis do psql: entra na pasta da staging e lê os arquivos pelo nome.
\cd :dir
set local search_path = pg_catalog, pg_temp;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1) Lê os CSVs em tabelas temporárias, tudo como texto (as conversões ficam explícitas nos upserts)
-- ---------------------------------------------------------------------------------------------------------------------
create temp table s_lojas (id text, codigo text, nome text, cnpj text, timezone text, ativo text, criado_em text, pedido_minimo text, taxa_servico text, atende_salao text, atende_retirada text, atende_delivery text, telefone text, whatsapp text, endereco text, cidades text, entrega_min text, entrega_max text, retirada_min text, retirada_max text) on commit drop;
create temp table s_canais (loja_id text, id text, nome text, taxa_plataforma_pct text, taxa_pagamento_pct text, imposto_pct text, margem_minima_pct text, ativo text, vigente_de text) on commit drop;
create temp table s_parametros (id text, loja_id text, chave text, valor text, unidade text, vigente_de text, vigente_ate text, observacao text) on commit drop;
create temp table s_fornecedores (id text, loja_id text, nome text, contato text, dia_pedido text, prazo_entrega_dias text, ativo text) on commit drop;
create temp table s_insumos (id text, loja_id text, codigo text, nome text, categoria text, tipo text, unidade_medida text, unidade_compra text, qtd_compra_base text, preco_compra_ref text, perda_pct text, custo_bruto_unitario text, custo_unitario_util text, custo_medio text, estoque_atual text, estoque_minimo text, bloqueia_venda text, fornecedor_id text, status_custo text, fonte_documento text, fonte_data text, ativo text, atualizado_em text) on commit drop;
create temp table s_variacoes (loja_id text, id text, nome text, fatias text, fator_insumo text, gramatura_disco text, caixa_insumo_id text, ativo text) on commit drop;
create temp table s_produtos (id text, loja_id text, codigo text, nome text, categoria_produto text, categoria_sabor text, vitrine text, preco_base text, ativo text, esgotado text, tipo text, permite_fracionamento text, max_sabores text, disponivel_estoque text, ativo_ifood text, status_comercial text, fonte_documento text, criado_em text, faixa_volume text, status_ficha text, elegivel_combo text, nome_alternativo text) on commit drop;
create temp table s_ficha_base (id text, loja_id text, variacao_id text, insumo_id text, quantidade text, tipo_aplicacao text, status_validacao text, vigente_de text) on commit drop;
create temp table s_ficha_produto (id text, loja_id text, produto_id text, variacao_id text, insumo_id text, quantidade text, tipo_aplicacao text, status_validacao text, vigente_de text) on commit drop;
create temp table s_precos (id text, loja_id text, produto_id text, variacao_id text, canal_id text, preco text, status text, excecao_aprovada text, motivo_excecao text, vigente_de text, fonte_documento text, vigente_ate text) on commit drop;
create temp table s_combos (produto_id text, loja_id text, max_sabores text, permite_bebida text, permite_borda text, regra_preco text, observacao text) on commit drop;
create temp table s_combo_itens (id text, loja_id text, combo_produto_id text, grupo text, tipo_componente text, produto_id text, variacao_id text, quantidade text, obrigatorio text, min_escolhas text, max_escolhas text) on commit drop;
create temp table s_receitas (id text, loja_id text, insumo_produzido_id text, insumo_id text, quantidade_por_lote text, unidade text, vigente_de text) on commit drop;
create temp table s_inventario (loja_id text, insumo_id text, saldo_contado text, custo_unitario text, data_contagem text, observacao text) on commit drop;
create temp table s_mapeamento (loja_id text, entidade text, sistema_origem text, codigo_legado text, id_canonico text, observacao text) on commit drop;
create temp table s_categorias (id text, loja_id text, codigo text, titulo text, blurb text, ordem text, tipo text, ativo text) on commit drop;
create temp table s_grupos (id text, loja_id text, produto_id text, codigo text, titulo text, papel text, minimo text, maximo text, modelo_preco text, fracionado text, posicao text) on commit drop;
create temp table s_opcoes (id text, loja_id text, grupo_id text, codigo text, titulo text, produto_ref_id text, variacao_id text, preco text, esgotado text) on commit drop;
create temp table s_bairros (id text, loja_id text, codigo text, cidade text, nome text, polo_id text, taxa text, repasse_entregador text, custo_logistico text, ativo text) on commit drop;
create temp table s_cupons (id text, loja_id text, codigo text, tipo text, valor text, ativo text, rotulo text, vigente_de text) on commit drop;
create temp table s_horarios (loja_id text, dia text, posicao text, inicio text, fim text) on commit drop;
create temp table s_limites (loja_id text, canal_id text, contexto text, max_sabores text, adr text) on commit drop;

\copy s_lojas from '01_lojas.csv' with (format csv, header true, encoding 'UTF8')
\copy s_canais from '02_canais.csv' with (format csv, header true, encoding 'UTF8')
\copy s_parametros from '03_parametros_custo.csv' with (format csv, header true, encoding 'UTF8')
\copy s_fornecedores from '04_fornecedores.csv' with (format csv, header true, encoding 'UTF8')
\copy s_insumos from '05_insumos.csv' with (format csv, header true, encoding 'UTF8')
\copy s_variacoes from '06_variacoes.csv' with (format csv, header true, encoding 'UTF8')
\copy s_produtos from '07_produtos.csv' with (format csv, header true, encoding 'UTF8')
\copy s_ficha_base from '08_ficha_base.csv' with (format csv, header true, encoding 'UTF8')
\copy s_ficha_produto from '09_ficha_produto.csv' with (format csv, header true, encoding 'UTF8')
\copy s_precos from '10_precos_produto_canal.csv' with (format csv, header true, encoding 'UTF8')
\copy s_combos from '11_combos.csv' with (format csv, header true, encoding 'UTF8')
\copy s_combo_itens from '12_combo_itens.csv' with (format csv, header true, encoding 'UTF8')
\copy s_receitas from '13_receitas_producao.csv' with (format csv, header true, encoding 'UTF8')
\copy s_inventario from '14_inventario_inicial.csv' with (format csv, header true, encoding 'UTF8')
\copy s_mapeamento from '15_mapeamento_legado.csv' with (format csv, header true, encoding 'UTF8')
\copy s_categorias from '16_categorias.csv' with (format csv, header true, encoding 'UTF8')
\copy s_grupos from '17_grupos_opcoes.csv' with (format csv, header true, encoding 'UTF8')
\copy s_opcoes from '18_opcoes.csv' with (format csv, header true, encoding 'UTF8')
\copy s_bairros from '19_bairros.csv' with (format csv, header true, encoding 'UTF8')
\copy s_cupons from '20_cupons.csv' with (format csv, header true, encoding 'UTF8')
\copy s_horarios from '21_horarios.csv' with (format csv, header true, encoding 'UTF8')
\copy s_limites from '22_limites_sabores.csv' with (format csv, header true, encoding 'UTF8')

-- ---------------------------------------------------------------------------------------------------------------------
-- 2) Travas antes de gravar
-- ---------------------------------------------------------------------------------------------------------------------
do $$
begin
  if (select count(*) from s_lojas) <> 1 or (select codigo from s_lojas) <> 'CP-MATRIZ' then
    raise exception 'a staging deve ter exatamente a loja CP-MATRIZ';
  end if;
  -- Todas as linhas da staging são da mesma loja.
  if exists (select 1 from (
      select loja_id from s_canais union select loja_id from s_parametros union select loja_id from s_fornecedores
      union select loja_id from s_insumos union select loja_id from s_variacoes union select loja_id from s_produtos
      union select loja_id from s_ficha_base union select loja_id from s_ficha_produto union select loja_id from s_precos
      union select loja_id from s_combos union select loja_id from s_combo_itens union select loja_id from s_receitas
      union select loja_id from s_inventario union select loja_id from s_mapeamento union select loja_id from s_categorias
      union select loja_id from s_grupos union select loja_id from s_opcoes union select loja_id from s_bairros
      union select loja_id from s_cupons union select loja_id from s_horarios union select loja_id from s_limites) x
     where x.loja_id is distinct from (select id from s_lojas)) then
    raise exception 'a staging tem linha de outra loja';
  end if;
  -- Estoque só por movimentação: saldo direto no cadastro do insumo é recusado.
  if exists (select 1 from s_insumos where coalesce(nullif(estoque_atual, ''), '0')::numeric <> 0) then
    raise exception 'insumos com estoque_atual diferente de zero: o saldo entra por inventario_inicial (movimento), nunca pelo cadastro';
  end if;
  -- A loja já cadastrada com outro id quebraria as FKs da staging: para, em vez de remendar.
  if exists (select 1 from catalogo.lojas l join s_lojas s on s.codigo = l.codigo where l.id <> s.id::uuid) then
    raise exception 'a loja CP-MATRIZ já existe no catálogo com outro id';
  end if;
end $$;

-- Ids x chaves naturais. Os ids da staging são uuid v5 derivados dos códigos (scripts/ingest/common.py, uid()) e foram
-- iguais nas rodadas 737d5d8, a72a79a e db5986f; por isso as tabelas sem código fazem upsert pelo id. Mesmo assim, se
-- uma rodada futura trouxer um id NOVO para uma linha que já existe (mesma chave natural), o upsert pelo id criaria uma
-- segunda linha. Esta trava PARA a carga nesse caso (e também se a própria staging repetir uma chave natural).
create temp table s_conflitos (tabela text, chave text) on commit drop;
insert into s_conflitos
-- (a) staging repete a chave natural
select 'precos_produto_canal (staging repetida)', format('%s/%s/%s/%s', produto_id, variacao_id, canal_id, vigente_de)
  from s_precos group by loja_id, produto_id, variacao_id, canal_id, vigente_de having count(*) > 1
union all select 'fornecedores (staging repetida)', nome from s_fornecedores group by loja_id, nome having count(*) > 1
union all select 'ficha_produto (staging repetida)', format('%s/%s/%s/%s', produto_id, variacao_id, insumo_id, tipo_aplicacao)
  from s_ficha_produto group by loja_id, produto_id, variacao_id, insumo_id, tipo_aplicacao having count(*) > 1
union all select 'ficha_base (staging repetida)', format('%s/%s/%s', variacao_id, insumo_id, tipo_aplicacao)
  from s_ficha_base group by loja_id, variacao_id, insumo_id, tipo_aplicacao having count(*) > 1
union all select 'combo_itens (staging repetida)', format('%s/%s/%s', combo_produto_id, grupo, tipo_componente)
  from s_combo_itens group by loja_id, combo_produto_id, grupo, tipo_componente having count(*) > 1
union all select 'receitas_producao (staging repetida)', format('%s/%s/%s', insumo_produzido_id, insumo_id, vigente_de)
  from s_receitas group by loja_id, insumo_produzido_id, insumo_id, vigente_de having count(*) > 1
union all select 'parametros_custo (staging repetida)', format('%s/%s', chave, vigente_de)
  from s_parametros group by loja_id, chave, vigente_de having count(*) > 1
-- (b) a linha já existe no banco com OUTRO id (pela chave natural, ou pelo código)
union all select 'precos_produto_canal', format('%s/%s/%s/%s', s.produto_id, s.variacao_id, s.canal_id, s.vigente_de)
  from s_precos s join catalogo.precos_produto_canal t
    on t.loja_id = s.loja_id::uuid and t.produto_id = s.produto_id::uuid and t.variacao_id = s.variacao_id
   and t.canal_id = s.canal_id and t.vigente_de = s.vigente_de::date
 where t.id <> s.id::uuid
union all select 'fornecedores', s.nome from s_fornecedores s join catalogo.fornecedores t
    on t.loja_id = s.loja_id::uuid and t.nome = s.nome where t.id <> s.id::uuid
union all select 'ficha_produto', format('%s/%s/%s', s.produto_id, s.variacao_id, s.insumo_id) from s_ficha_produto s
  join catalogo.ficha_produto t on t.loja_id = s.loja_id::uuid and t.produto_id = s.produto_id::uuid and t.variacao_id = s.variacao_id
   and t.insumo_id = s.insumo_id::uuid and t.tipo_aplicacao is not distinct from nullif(s.tipo_aplicacao, '')
 where t.id <> s.id::uuid
union all select 'ficha_base', format('%s/%s', s.variacao_id, s.insumo_id) from s_ficha_base s
  join catalogo.ficha_base t on t.loja_id = s.loja_id::uuid and t.variacao_id = s.variacao_id and t.insumo_id = s.insumo_id::uuid
   and t.tipo_aplicacao is not distinct from nullif(s.tipo_aplicacao, '')
 where t.id <> s.id::uuid
union all select 'combo_itens', format('%s/%s', s.combo_produto_id, s.grupo) from s_combo_itens s
  join catalogo.combo_itens t on t.loja_id = s.loja_id::uuid and t.combo_produto_id = s.combo_produto_id::uuid
   and t.grupo = s.grupo and t.tipo_componente = s.tipo_componente
 where t.id <> s.id::uuid
union all select 'receitas_producao', format('%s/%s', s.insumo_produzido_id, s.insumo_id) from s_receitas s
  join catalogo.receitas_producao t on t.loja_id = s.loja_id::uuid and t.insumo_produzido_id = s.insumo_produzido_id::uuid
   and t.insumo_id = s.insumo_id::uuid and t.vigente_de is not distinct from nullif(s.vigente_de, '')::date
 where t.id <> s.id::uuid
union all select 'parametros_custo', s.chave from s_parametros s
  join catalogo.parametros_custo t on t.loja_id = s.loja_id::uuid and t.chave = s.chave
   and t.vigente_de is not distinct from nullif(s.vigente_de, '')::date
 where t.id <> s.id::uuid
union all select 'produtos', s.codigo from s_produtos s join catalogo.produtos t on t.loja_id = s.loja_id::uuid and t.codigo = s.codigo where t.id <> s.id::uuid
union all select 'insumos', s.codigo from s_insumos s join catalogo.insumos t on t.loja_id = s.loja_id::uuid and t.codigo = s.codigo where t.id <> s.id::uuid
union all select 'grupos_opcoes', s.codigo from s_grupos s join catalogo.grupos_opcoes t on t.loja_id = s.loja_id::uuid and t.codigo = s.codigo where t.id <> s.id::uuid
union all select 'opcoes', s.codigo from s_opcoes s join catalogo.opcoes t on t.grupo_id = s.grupo_id::uuid and t.codigo = s.codigo where t.id <> s.id::uuid
union all select 'bairros', s.codigo from s_bairros s join catalogo.bairros t on t.loja_id = s.loja_id::uuid and t.codigo = s.codigo where t.id <> s.id::uuid
union all select 'cupons', s.codigo from s_cupons s join catalogo.cupons t on t.loja_id = s.loja_id::uuid and t.codigo = s.codigo where t.id <> s.id::uuid
union all select 'categorias', s.codigo from s_categorias s join catalogo.categorias t on t.loja_id = s.loja_id::uuid and t.codigo = s.codigo where t.id <> s.id::uuid;

do $$
begin
  if exists (select 1 from s_conflitos) then
    raise exception 'carga parada: % linha(s) com id novo para uma chave que já existe (ou chave repetida na staging), ex.: %',
      (select count(*) from s_conflitos),
      (select string_agg(tabela || ' ' || chave, '; ') from (select * from s_conflitos limit 3) x)
      using hint = 'nada foi gravado; confira a geração dos ids da staging antes de carregar';
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3) Upserts, na ordem das FKs
-- ---------------------------------------------------------------------------------------------------------------------
insert into catalogo.lojas as t (id, codigo, nome, cnpj, timezone, ativo, criado_em, pedido_minimo, taxa_servico, atende_salao,
  atende_retirada, atende_delivery, telefone, whatsapp, endereco, cidades, entrega_min, entrega_max, retirada_min, retirada_max)
select id::uuid, codigo, nome, nullif(cnpj, ''), timezone, ativo::boolean, criado_em::timestamptz, pedido_minimo::numeric,
       taxa_servico::numeric, atende_salao::boolean, atende_retirada::boolean, atende_delivery::boolean, telefone, whatsapp,
       endereco, cidades, nullif(entrega_min, '')::int, nullif(entrega_max, '')::int, nullif(retirada_min, '')::int,
       nullif(retirada_max, '')::int
  from s_lojas
on conflict (codigo) do update set
  nome = excluded.nome, cnpj = excluded.cnpj, timezone = excluded.timezone, ativo = excluded.ativo,
  pedido_minimo = excluded.pedido_minimo, taxa_servico = excluded.taxa_servico, atende_salao = excluded.atende_salao,
  atende_retirada = excluded.atende_retirada, atende_delivery = excluded.atende_delivery, telefone = excluded.telefone,
  whatsapp = excluded.whatsapp, endereco = excluded.endereco, cidades = excluded.cidades, entrega_min = excluded.entrega_min,
  entrega_max = excluded.entrega_max, retirada_min = excluded.retirada_min, retirada_max = excluded.retirada_max;

insert into catalogo.canais as t (loja_id, id, nome, ativo, taxa_plataforma_pct, taxa_pagamento_pct, imposto_pct, margem_minima_pct, vigente_de)
select loja_id::uuid, id, nome, ativo::boolean, nullif(taxa_plataforma_pct, '')::numeric, nullif(taxa_pagamento_pct, '')::numeric,
       nullif(imposto_pct, '')::numeric, nullif(margem_minima_pct, '')::numeric, nullif(vigente_de, '')::date
  from s_canais
on conflict (loja_id, id) do update set
  nome = excluded.nome, ativo = excluded.ativo, taxa_plataforma_pct = excluded.taxa_plataforma_pct,
  taxa_pagamento_pct = excluded.taxa_pagamento_pct, imposto_pct = excluded.imposto_pct,
  margem_minima_pct = excluded.margem_minima_pct, vigente_de = excluded.vigente_de;

insert into catalogo.limites_sabores as t (loja_id, canal_id, contexto, max_sabores, adr)
select loja_id::uuid, canal_id, contexto, max_sabores::int, adr from s_limites
on conflict (loja_id, canal_id, contexto) do update set max_sabores = excluded.max_sabores, adr = excluded.adr;

insert into catalogo.fornecedores as t (id, loja_id, nome, contato, dia_pedido, prazo_entrega_dias, ativo)
select id::uuid, loja_id::uuid, nome, nullif(contato, ''), nullif(dia_pedido, ''), nullif(prazo_entrega_dias, '')::int, ativo::boolean
  from s_fornecedores
on conflict (id) do update set
  nome = excluded.nome, contato = excluded.contato, dia_pedido = excluded.dia_pedido,
  prazo_entrega_dias = excluded.prazo_entrega_dias, ativo = excluded.ativo;

insert into catalogo.insumos as t (id, loja_id, codigo, nome, unidade_medida, preco_compra_ref, custo_medio, status_custo, categoria, tipo,
  unidade_compra, qtd_compra_base, perda_pct, custo_bruto_unitario, custo_unitario_util, estoque_minimo, bloqueia_venda,
  fornecedor_id, fonte_documento, fonte_data, ativo, atualizado_em)
select id::uuid, loja_id::uuid, codigo, nome, unidade_medida, nullif(preco_compra_ref, '')::numeric, nullif(custo_medio, '')::numeric,
       status_custo, nullif(categoria, ''), nullif(tipo, ''), nullif(unidade_compra, ''), nullif(qtd_compra_base, '')::numeric,
       nullif(perda_pct, '')::numeric, nullif(custo_bruto_unitario, '')::numeric, nullif(custo_unitario_util, '')::numeric,
       nullif(estoque_minimo, '')::numeric, bloqueia_venda::boolean, nullif(fornecedor_id, '')::uuid, nullif(fonte_documento, ''),
       nullif(fonte_data, '')::date, ativo::boolean, nullif(atualizado_em, '')::timestamptz
  from s_insumos
on conflict (loja_id, codigo) do update set
  nome = excluded.nome, unidade_medida = excluded.unidade_medida, preco_compra_ref = excluded.preco_compra_ref,
  custo_medio = excluded.custo_medio, status_custo = excluded.status_custo, categoria = excluded.categoria, tipo = excluded.tipo,
  unidade_compra = excluded.unidade_compra, qtd_compra_base = excluded.qtd_compra_base, perda_pct = excluded.perda_pct,
  custo_bruto_unitario = excluded.custo_bruto_unitario, custo_unitario_util = excluded.custo_unitario_util,
  estoque_minimo = excluded.estoque_minimo, bloqueia_venda = excluded.bloqueia_venda, fornecedor_id = excluded.fornecedor_id,
  fonte_documento = excluded.fonte_documento, fonte_data = excluded.fonte_data, ativo = excluded.ativo,
  atualizado_em = excluded.atualizado_em;

insert into catalogo.variacoes as t (id, nome, loja_id, fatias, fator_insumo, gramatura_disco, caixa_insumo_id, ativo)
select id, nome, loja_id::uuid, nullif(fatias, '')::int, nullif(fator_insumo, '')::numeric, nullif(gramatura_disco, '')::numeric,
       nullif(caixa_insumo_id, '')::uuid, ativo::boolean
  from s_variacoes
on conflict (id) do update set
  nome = excluded.nome, loja_id = excluded.loja_id, fatias = excluded.fatias, fator_insumo = excluded.fator_insumo,
  gramatura_disco = excluded.gramatura_disco, caixa_insumo_id = excluded.caixa_insumo_id, ativo = excluded.ativo;

insert into catalogo.produtos as t (id, loja_id, codigo, nome, categoria_produto, categoria_sabor, vitrine, preco_base, ativo, esgotado,
  tipo, permite_fracionamento, max_sabores, disponivel_estoque, ativo_ifood, status_comercial, fonte_documento, criado_em,
  faixa_volume, status_ficha, elegivel_combo, nome_alternativo)
select id::uuid, loja_id::uuid, codigo, nome, categoria_produto, nullif(categoria_sabor, ''), vitrine::boolean, preco_base::numeric,
       ativo::boolean, esgotado::boolean, nullif(tipo, ''), nullif(permite_fracionamento, '')::boolean, nullif(max_sabores, '')::int,
       nullif(disponivel_estoque, '')::boolean, nullif(ativo_ifood, '')::boolean, nullif(status_comercial, ''),
       nullif(fonte_documento, ''), nullif(criado_em, '')::timestamptz, nullif(faixa_volume, ''), nullif(status_ficha, ''),
       nullif(elegivel_combo, '')::boolean, nullif(nome_alternativo, '')
  from s_produtos
on conflict (loja_id, codigo) do update set
  nome = excluded.nome, categoria_produto = excluded.categoria_produto, categoria_sabor = excluded.categoria_sabor,
  vitrine = excluded.vitrine, preco_base = excluded.preco_base, ativo = excluded.ativo, esgotado = excluded.esgotado,
  tipo = excluded.tipo, permite_fracionamento = excluded.permite_fracionamento, max_sabores = excluded.max_sabores,
  disponivel_estoque = excluded.disponivel_estoque, ativo_ifood = excluded.ativo_ifood,
  status_comercial = excluded.status_comercial, fonte_documento = excluded.fonte_documento, faixa_volume = excluded.faixa_volume,
  status_ficha = excluded.status_ficha, elegivel_combo = excluded.elegivel_combo, nome_alternativo = excluded.nome_alternativo;

insert into catalogo.precos_produto_canal as t (id, loja_id, produto_id, variacao_id, canal_id, preco, status, vigente_de, vigente_ate,
  excecao_aprovada, motivo_excecao, fonte_documento)
select id::uuid, loja_id::uuid, produto_id::uuid, variacao_id, canal_id, nullif(preco, '')::numeric, status, vigente_de::date,
       nullif(vigente_ate, '')::date, coalesce(nullif(excecao_aprovada, '')::boolean, false), nullif(motivo_excecao, ''),
       nullif(fonte_documento, '')
  from s_precos
on conflict (id) do update set
  preco = excluded.preco, status = excluded.status, vigente_de = excluded.vigente_de, vigente_ate = excluded.vigente_ate,
  excecao_aprovada = excluded.excecao_aprovada, motivo_excecao = excluded.motivo_excecao,
  fonte_documento = excluded.fonte_documento;

insert into catalogo.grupos_opcoes as t (id, loja_id, produto_id, codigo, titulo, papel, minimo, maximo, modelo_preco, posicao, fracionado)
select id::uuid, loja_id::uuid, produto_id::uuid, codigo, titulo, papel, minimo::int, maximo::int, modelo_preco, posicao::int,
       coalesce(nullif(fracionado, '')::boolean, false)
  from s_grupos
on conflict (loja_id, codigo) do update set
  produto_id = excluded.produto_id, titulo = excluded.titulo, papel = excluded.papel, minimo = excluded.minimo,
  maximo = excluded.maximo, modelo_preco = excluded.modelo_preco, posicao = excluded.posicao, fracionado = excluded.fracionado;

insert into catalogo.opcoes as t (id, loja_id, grupo_id, codigo, titulo, produto_ref_id, variacao_id, preco, esgotado)
select id::uuid, loja_id::uuid, grupo_id::uuid, codigo, titulo, nullif(produto_ref_id, '')::uuid, nullif(variacao_id, ''),
       preco::numeric, esgotado::boolean
  from s_opcoes
on conflict (grupo_id, codigo) do update set
  titulo = excluded.titulo, produto_ref_id = excluded.produto_ref_id, variacao_id = excluded.variacao_id,
  preco = excluded.preco, esgotado = excluded.esgotado;

-- Bairros: polos primeiro, vizinhos depois (o vizinho aponta para o polo).
insert into catalogo.bairros as t (id, loja_id, codigo, cidade, nome, polo_id, taxa, repasse_entregador, custo_logistico, ativo)
select id::uuid, loja_id::uuid, codigo, cidade, nome, nullif(polo_id, '')::uuid, nullif(taxa, '')::numeric,
       nullif(repasse_entregador, '')::numeric, nullif(custo_logistico, '')::numeric, ativo::boolean
  from s_bairros
 order by (nullif(polo_id, '') is not null), codigo
on conflict (loja_id, codigo) do update set
  cidade = excluded.cidade, nome = excluded.nome, polo_id = excluded.polo_id, taxa = excluded.taxa,
  repasse_entregador = excluded.repasse_entregador, custo_logistico = excluded.custo_logistico, ativo = excluded.ativo;

-- [cupons:inicio] (o roteiro scripts/banco-local/testar-arq07-fatia-a.sh executa este trecho com cupons sintéticos)
-- Cupons entram SEMPRE inativos (ARQ-07, opção 1 da seção 2.4 g; decisão do Alfredo em 11/12): a staging não traz
-- categoria, pedido mínimo nem validade, e a migration 20261203200006 só aceita cupom ativo com os três. O Alfredo
-- classifica e ativa cada um no painel (ADM-CUPONS). A carga nunca ativa nem desativa: o `ativo` da staging é ignorado
-- e o `on conflict` não mexe em `ativo`, `categoria`, `pedido_minimo` nem `valido_ate` (uma segunda carga não desfaz a
-- classificação). Se a staging mudar tipo ou valor de um cupom já classificado para algo que os CHECKs recusam, a carga
-- PARA inteira (transação única), sem gravar nada.
insert into catalogo.cupons as t (id, loja_id, codigo, tipo, valor, ativo, rotulo, vigente_de)
select id::uuid, loja_id::uuid, codigo, tipo, valor::numeric, false, coalesce(rotulo, ''), nullif(vigente_de, '')::date
  from s_cupons
on conflict (loja_id, codigo) do update set
  tipo = excluded.tipo, valor = excluded.valor, rotulo = excluded.rotulo, vigente_de = excluded.vigente_de;
-- [cupons:fim]

insert into catalogo.ficha_produto as t (id, loja_id, produto_id, variacao_id, insumo_id, quantidade, tipo_aplicacao, status_validacao, vigente_de)
select id::uuid, loja_id::uuid, produto_id::uuid, variacao_id, insumo_id::uuid, quantidade::numeric, nullif(tipo_aplicacao, ''),
       nullif(status_validacao, ''), nullif(vigente_de, '')::date
  from s_ficha_produto
on conflict (id) do update set
  produto_id = excluded.produto_id, variacao_id = excluded.variacao_id, insumo_id = excluded.insumo_id,
  quantidade = excluded.quantidade, tipo_aplicacao = excluded.tipo_aplicacao, status_validacao = excluded.status_validacao,
  vigente_de = excluded.vigente_de;

insert into catalogo.ficha_base as t (id, loja_id, variacao_id, insumo_id, quantidade, tipo_aplicacao, status_validacao, vigente_de)
select id::uuid, loja_id::uuid, variacao_id, insumo_id::uuid, quantidade::numeric, nullif(tipo_aplicacao, ''),
       nullif(status_validacao, ''), nullif(vigente_de, '')::date
  from s_ficha_base
on conflict (id) do update set
  variacao_id = excluded.variacao_id, insumo_id = excluded.insumo_id, quantidade = excluded.quantidade,
  tipo_aplicacao = excluded.tipo_aplicacao, status_validacao = excluded.status_validacao, vigente_de = excluded.vigente_de;

insert into catalogo.parametros_custo as t (id, loja_id, chave, valor, unidade, vigente_de, vigente_ate, observacao)
select id::uuid, loja_id::uuid, chave, valor::numeric, unidade, nullif(vigente_de, '')::date, nullif(vigente_ate, '')::date,
       nullif(observacao, '')
  from s_parametros
on conflict (id) do update set
  chave = excluded.chave, valor = excluded.valor, unidade = excluded.unidade, vigente_de = excluded.vigente_de,
  vigente_ate = excluded.vigente_ate, observacao = excluded.observacao;

insert into catalogo.receitas_producao as t (id, loja_id, insumo_produzido_id, insumo_id, quantidade_por_lote, unidade, vigente_de)
select id::uuid, loja_id::uuid, insumo_produzido_id::uuid, insumo_id::uuid, quantidade_por_lote::numeric, unidade,
       nullif(vigente_de, '')::date
  from s_receitas
on conflict (id) do update set
  insumo_produzido_id = excluded.insumo_produzido_id, insumo_id = excluded.insumo_id,
  quantidade_por_lote = excluded.quantidade_por_lote, unidade = excluded.unidade, vigente_de = excluded.vigente_de;

insert into catalogo.combos as t (loja_id, produto_id, max_sabores, permite_bebida, permite_borda, regra_preco, observacao)
select loja_id::uuid, produto_id::uuid, max_sabores::int, permite_bebida::boolean, permite_borda::boolean, regra_preco,
       nullif(observacao, '')
  from s_combos
on conflict (loja_id, produto_id) do update set
  max_sabores = excluded.max_sabores, permite_bebida = excluded.permite_bebida, permite_borda = excluded.permite_borda,
  regra_preco = excluded.regra_preco, observacao = excluded.observacao;

insert into catalogo.combo_itens as t (id, loja_id, combo_produto_id, grupo, tipo_componente, produto_id, variacao_id, quantidade,
  obrigatorio, min_escolhas, max_escolhas)
select id::uuid, loja_id::uuid, combo_produto_id::uuid, grupo, tipo_componente, nullif(produto_id, '')::uuid, nullif(variacao_id, ''),
       quantidade::numeric, obrigatorio::boolean, min_escolhas::int, max_escolhas::int
  from s_combo_itens
on conflict (id) do update set
  combo_produto_id = excluded.combo_produto_id, grupo = excluded.grupo, tipo_componente = excluded.tipo_componente,
  produto_id = excluded.produto_id, variacao_id = excluded.variacao_id, quantidade = excluded.quantidade,
  obrigatorio = excluded.obrigatorio, min_escolhas = excluded.min_escolhas, max_escolhas = excluded.max_escolhas;

insert into catalogo.categorias as t (id, loja_id, codigo, titulo, blurb, ordem, tipo, ativo)
select id::uuid, loja_id::uuid, codigo, titulo, coalesce(blurb, ''), ordem::int, tipo, ativo::boolean
  from s_categorias
on conflict (loja_id, codigo) do update set
  titulo = excluded.titulo, blurb = excluded.blurb, ordem = excluded.ordem, tipo = excluded.tipo, ativo = excluded.ativo;

insert into catalogo.horarios as t (loja_id, dia, posicao, inicio, fim)
select loja_id::uuid, dia::smallint, posicao::int, inicio, fim from s_horarios
on conflict (loja_id, dia, posicao) do update set inicio = excluded.inicio, fim = excluded.fim;

insert into catalogo.mapeamento_legado as t (loja_id, entidade, sistema_origem, codigo_legado, id_canonico, observacao)
select loja_id::uuid, entidade, sistema_origem, codigo_legado, id_canonico, nullif(observacao, '') from s_mapeamento
on conflict (loja_id, entidade, sistema_origem, codigo_legado) do update set
  id_canonico = excluded.id_canonico, observacao = excluded.observacao;

-- Estoque: o registro da contagem e, a partir dele, o movimento (a chave impede o segundo movimento na segunda carga).
insert into catalogo.inventario_inicial as t (loja_id, insumo_id, saldo_contado, custo_unitario, data_contagem, observacao)
select loja_id::uuid, insumo_id::uuid, saldo_contado::numeric, nullif(custo_unitario, '')::numeric, data_contagem::date,
       nullif(observacao, '')
  from s_inventario
on conflict (loja_id, insumo_id, data_contagem) do nothing;   -- contagem registrada não muda: correção é AJUSTE

insert into catalogo.movimentos_estoque (loja_id, insumo_id, tipo, quantidade, custo_unitario, ocorrido_em, origem, chave_idempotencia)
select i.loja_id, i.insumo_id, 'INVENTARIO_INICIAL', i.saldo_contado, i.custo_unitario,
       (i.data_contagem::timestamp at time zone l.timezone), 'carga:inventario_inicial',
       format('INVENTARIO_INICIAL:%s:%s:%s', i.loja_id, i.insumo_id, i.data_contagem)
  from catalogo.inventario_inicial i
  join catalogo.lojas l on l.id = i.loja_id
 where i.saldo_contado <> 0
on conflict (chave_idempotencia) do nothing;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4) public: só o loja_id (ARQ-02), onde ainda está nulo. Nenhuma outra coluna muda.
-- ---------------------------------------------------------------------------------------------------------------------
do $$
declare
  v_loja uuid := (select id from catalogo.lojas where codigo = 'CP-MATRIZ');
  t text;
begin
  foreach t in array array['loja', 'horarios', 'categorias', 'produtos', 'grupos_opcoes', 'opcoes', 'bairros', 'cupons'] loop
    execute format('update public.%I set loja_id = $1 where loja_id is null', t) using v_loja;
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5) Resumo (contagens depois da carga)
-- ---------------------------------------------------------------------------------------------------------------------
select 'catalogo.' || t as tabela, n as linhas from (values
  ('lojas', (select count(*) from catalogo.lojas)), ('canais', (select count(*) from catalogo.canais)),
  ('limites_sabores', (select count(*) from catalogo.limites_sabores)), ('variacoes', (select count(*) from catalogo.variacoes)),
  ('fornecedores', (select count(*) from catalogo.fornecedores)), ('insumos', (select count(*) from catalogo.insumos)),
  ('produtos', (select count(*) from catalogo.produtos)), ('precos_produto_canal', (select count(*) from catalogo.precos_produto_canal)),
  ('grupos_opcoes', (select count(*) from catalogo.grupos_opcoes)), ('opcoes', (select count(*) from catalogo.opcoes)),
  ('bairros', (select count(*) from catalogo.bairros)), ('cupons', (select count(*) from catalogo.cupons)),
  ('ficha_produto', (select count(*) from catalogo.ficha_produto)), ('ficha_base', (select count(*) from catalogo.ficha_base)),
  ('parametros_custo', (select count(*) from catalogo.parametros_custo)), ('receitas_producao', (select count(*) from catalogo.receitas_producao)),
  ('combos', (select count(*) from catalogo.combos)), ('combo_itens', (select count(*) from catalogo.combo_itens)),
  ('categorias', (select count(*) from catalogo.categorias)), ('horarios', (select count(*) from catalogo.horarios)),
  ('mapeamento_legado', (select count(*) from catalogo.mapeamento_legado)),
  ('inventario_inicial', (select count(*) from catalogo.inventario_inicial)),
  ('movimentos_estoque', (select count(*) from catalogo.movimentos_estoque))) v(t, n);
