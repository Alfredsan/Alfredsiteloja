-- =====================================================================================================================
-- Fase 1 do banco-alvo (ddl-alvo.md): esquema `catalogo`, só ACRESCENTANDO. Nenhuma tabela, coluna ou política do
-- `public` de hoje muda aqui; o site continua lendo o cardápio do `public` como antes.
--
-- Origem: docs/arquitetura/ddl-alvo-contrato.sql (revisão 2, auditada pelo GOV-01 em 03/12, parecer r3), seções 1 a 6,
-- sem a seção 0 (papéis e auth do Supabase já existem no projeto). Acrescenta as colunas extras que a carga do DeepSeek
-- usa (staging 2026-12-02, commit db5986f da Produção, DIFERENCAS_SCHEMA.md), todas anuláveis ou com default.
-- Diferenças em relação ao contrato estão marcadas com "≠ contrato".
-- NÃO aplicar no Supabase sem o OK do Alfredo e sem a auditoria do ChatGPT (GOV-01) sobre estas migrations.
-- =====================================================================================================================

-- btree_gist: restrição de exclusão dos preços (um preço vigente só). No Supabase as extensões ficam em `extensions`.
create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Esquema não exposto pela API. O visitante (anon) não tem USAGE: qualquer leitura direta falha.
-- ---------------------------------------------------------------------------------------------------------------------
create schema catalogo;
revoke all on schema catalogo from public, anon, authenticated;
grant usage on schema catalogo to authenticated, service_role;  -- authenticated passa, mas a RLS decide linha a linha

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Loja e papéis (ADR 001 multi-loja: só dono e atendente; ADR-056 do cofre: papel lido de membros_loja)
-- ---------------------------------------------------------------------------------------------------------------------
create table catalogo.lojas (
  id              uuid primary key default gen_random_uuid(),
  codigo          text not null unique,                    -- 'CP-MATRIZ' (P7 do ADR-048)
  nome            text not null,
  timezone        text not null default 'America/Sao_Paulo',
  ativo           boolean not null default true,
  -- ≠ contrato: colunas da staging (01_lojas.csv), as mesmas que public.loja tem hoje
  cnpj            text,
  criado_em       timestamptz not null default now(),
  pedido_minimo   numeric(10,2) not null default 0 check (pedido_minimo >= 0),
  taxa_servico    numeric(10,2) not null default 0 check (taxa_servico >= 0),
  atende_salao    boolean not null default true,
  atende_retirada boolean not null default true,
  atende_delivery boolean not null default true,
  telefone        text not null default '',
  whatsapp        text not null default '',
  endereco        text not null default '',
  cidades         text not null default '',
  entrega_min     integer,
  entrega_max     integer,
  retirada_min    integer,
  retirada_max    integer
);

create table catalogo.membros_loja (
  loja_id   uuid not null references catalogo.lojas (id),
  user_id   uuid not null,                                 -- auth.users(id)
  papel     text not null constraint membros_loja_papel_check check (papel in ('dono', 'atendente')),
  ativo     boolean not null default true,                 -- desligar sem apagar a linha (vale na hora)
  criado_em timestamptz not null default now(),
  constraint membros_loja_loja_user_key unique (loja_id, user_id)
);

-- Papel do usuário logado na loja. Lê a tabela (não o JWT): desligar um membro vale na consulta seguinte.
create function catalogo.fn_papel_na_loja(p_loja_id uuid)
returns text
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select m.papel
    from catalogo.membros_loja m
   where m.loja_id = p_loja_id
     and m.user_id = auth.uid()
     and m.ativo
$$;
revoke all on function catalogo.fn_papel_na_loja(uuid) from public, anon;
grant execute on function catalogo.fn_papel_na_loja(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Canais e limite de sabores (ddl-alvo, seções 2 e 4.3)
-- ---------------------------------------------------------------------------------------------------------------------
create table catalogo.canais (
  loja_id             uuid not null references catalogo.lojas (id),
  id                  text not null check (id in ('WEB', 'BALCAO', 'DELIVERY', 'IFOOD_PROPRIO', 'IFOOD_PARCEIRO')),
  nome                text not null,
  ativo               boolean not null default true,
  -- ≠ contrato: colunas da staging (02_canais.csv), frações (0.0250 = 2,5%)
  taxa_plataforma_pct numeric(6,4),
  taxa_pagamento_pct  numeric(6,4),
  imposto_pct         numeric(6,4),
  margem_minima_pct   numeric(6,4),
  vigente_de          date,
  primary key (loja_id, id)
);

create table catalogo.limites_sabores (
  loja_id     uuid not null,
  canal_id    text not null,
  contexto    text not null check (contexto in ('AVULSA', 'COMBO')),
  max_sabores int  not null check (max_sabores between 1 and 4),
  adr         text not null,
  primary key (loja_id, canal_id, contexto),
  foreign key (loja_id, canal_id) references catalogo.canais (loja_id, id)
);

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Catálogo e preço (ddl-alvo, seções 4, 4.1 e 4.2)
-- ---------------------------------------------------------------------------------------------------------------------
create table catalogo.variacoes (
  id   text primary key check (id in ('BR', 'MD', 'GR', 'UN')),
  nome text not null,
  -- ≠ contrato: colunas da staging (06_variacoes.csv). A variação é global; loja_id só diz de qual loja veio a ficha.
  loja_id         uuid references catalogo.lojas (id),
  fatias          integer check (fatias >= 0),            -- 0 na variação UN (unidade)
  fator_insumo    numeric(8,4),
  gramatura_disco numeric(10,2),
  caixa_insumo_id uuid,                                    -- FK composta para insumos (seção 5, depois de insumos)
  ativo           boolean not null default true
);

create table catalogo.produtos (
  id                uuid primary key default gen_random_uuid(),
  loja_id           uuid not null references catalogo.lojas (id),
  codigo            text not null,
  nome              text not null,
  categoria_produto text not null check (categoria_produto in ('pizza', 'borda', 'bebida', 'adicional', 'combo')),
  categoria_sabor   text,
  vitrine           boolean not null default false,
  -- Herdada do app. Fica 0 e a cotação NÃO lê esta coluna (seção 4.2): o preço vem só de precos_produto_canal.
  preco_base        numeric(10,2) not null default 0 constraint produtos_preco_base_zero check (preco_base = 0),
  ativo             boolean not null default true,
  esgotado          boolean not null default false,
  -- ≠ contrato: colunas da staging (07_produtos.csv); status com CHECK pelos valores que a staging usa
  tipo                  text check (tipo in ('fixo', 'customizavel', 'vitrine')),
  permite_fracionamento boolean,
  max_sabores           integer check (max_sabores between 1 and 4),
  disponivel_estoque    boolean,
  ativo_ifood           boolean,
  status_comercial      text check (status_comercial in ('ATIVO', 'PROVISORIO', 'FUTURO')),
  fonte_documento       text,
  criado_em             timestamptz not null default now(),
  faixa_volume          text,
  status_ficha          text check (status_ficha in ('OK', 'PENDENTE_FICHA', 'N/A')),
  elegivel_combo        boolean,
  nome_alternativo      text,                              -- ADR-057 (cofre): nome do sabor no outro sistema
  unique (loja_id, codigo),
  unique (loja_id, id)
);

create table catalogo.precos_produto_canal (
  id          uuid primary key default gen_random_uuid(),
  loja_id     uuid not null,
  produto_id  uuid not null,
  variacao_id text not null references catalogo.variacoes (id),
  canal_id    text not null,
  preco       numeric(10,2),
  status      text not null default 'ESTIMATIVA' check (status in ('ESTIMATIVA', 'PROVISORIO', 'CONFIRMADO', 'PENDENTE_PRECO')),
  vigente_de  date not null default current_date,
  vigente_ate date check (vigente_ate > vigente_de),
  -- ≠ contrato: colunas da staging (10_precos_produto_canal.csv)
  excecao_aprovada boolean not null default false,
  motivo_excecao   text,
  fonte_documento  text,
  foreign key (loja_id, canal_id) references catalogo.canais (loja_id, id),
  constraint precos_produto_mesma_loja foreign key (loja_id, produto_id) references catalogo.produtos (loja_id, id),
  constraint precos_preco_status_check check ((status = 'PENDENTE_PRECO' and preco is null)
                                           or (status <> 'PENDENTE_PRECO' and preco is not null and preco > 0)),
  constraint precos_um_vigente_por_chave exclude using gist (
    loja_id with =, produto_id with =, variacao_id with =, canal_id with =,
    daterange(vigente_de, vigente_ate, '[)') with &&
  )
);

create table catalogo.grupos_opcoes (
  id           uuid primary key default gen_random_uuid(),
  loja_id      uuid not null references catalogo.lojas (id),
  produto_id   uuid not null,
  codigo       text not null,
  titulo       text not null,
  papel        text not null check (papel in ('tamanho', 'sabor', 'adicional', 'componente')),
  minimo       int  not null check (minimo >= 0),
  maximo       int  not null check (maximo >= minimo and maximo >= 1),
  modelo_preco text not null check (modelo_preco in ('max', 'sum')),
  posicao      int  not null default 0,
  fracionado   boolean not null default false,             -- ≠ contrato: coluna da staging (17_grupos_opcoes.csv)
  unique (loja_id, codigo),
  unique (loja_id, id),
  constraint grupos_produto_mesma_loja foreign key (loja_id, produto_id) references catalogo.produtos (loja_id, id)
);

create table catalogo.opcoes (
  id             uuid primary key default gen_random_uuid(),
  loja_id        uuid not null references catalogo.lojas (id),
  grupo_id       uuid not null,
  codigo         text not null,
  titulo         text not null,
  produto_ref_id uuid,
  variacao_id    text references catalogo.variacoes (id),
  preco          numeric(10,2) not null default 0
                 constraint opcoes_preco_so_adicional_sem_produto
                 check (preco = 0 or (produto_ref_id is null and variacao_id is null)),
  esgotado       boolean not null default false,
  unique (grupo_id, codigo),                               -- o código da opção é único no grupo (não na loja)
  constraint opcoes_grupo_mesma_loja foreign key (loja_id, grupo_id) references catalogo.grupos_opcoes (loja_id, id),
  constraint opcoes_produto_ref_mesma_loja foreign key (loja_id, produto_ref_id) references catalogo.produtos (loja_id, id)
);

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. Bairros, cupons e custos (ddl-alvo, seção 7: nunca públicos)
-- ---------------------------------------------------------------------------------------------------------------------
create table catalogo.bairros (
  id                 uuid primary key default gen_random_uuid(),
  loja_id            uuid not null references catalogo.lojas (id),
  codigo             text not null,
  cidade             text not null,
  nome               text not null,
  polo_id            uuid,                                   -- vizinho paga a taxa do polo (ADR-045, ADR-054)
  taxa               numeric(10,2),
  repasse_entregador numeric(10,2),                          -- interno
  custo_logistico    numeric(10,2),                          -- interno
  ativo              boolean not null default true,
  unique (loja_id, codigo),
  unique (loja_id, id),
  constraint bairros_polo_mesma_loja foreign key (loja_id, polo_id) references catalogo.bairros (loja_id, id),
  constraint bairros_taxa_so_no_polo check ((polo_id is null and taxa is not null) or (polo_id is not null and taxa is null))
);

create table catalogo.cupons (
  id         uuid primary key default gen_random_uuid(),
  loja_id    uuid not null references catalogo.lojas (id),
  codigo     text not null,
  tipo       text not null check (tipo in ('percentual', 'valor', 'frete')),
  valor      numeric(10,2) not null default 0,
  ativo      boolean not null default true,
  rotulo     text not null default '',                     -- ≠ contrato: coluna da staging (20_cupons.csv)
  vigente_de date,                                         -- ≠ contrato: idem
  unique (loja_id, codigo)
);

create table catalogo.fornecedores (
  id                 uuid primary key default gen_random_uuid(),
  loja_id            uuid not null references catalogo.lojas (id),
  nome               text not null,
  contato            text,
  -- ≠ contrato: colunas da staging (04_fornecedores.csv)
  dia_pedido         text,
  prazo_entrega_dias integer check (prazo_entrega_dias >= 0),
  ativo              boolean not null default true,
  unique (loja_id, id)
);

-- Estoque: NÃO há coluna de saldo. O saldo é a soma das movimentações (catalogo.movimentos_estoque, migration
-- seguinte). A staging traz estoque_atual = 0 em todos os 43 insumos; a carga recusa valor diferente de zero.
create table catalogo.insumos (
  id               uuid primary key default gen_random_uuid(),
  loja_id          uuid not null references catalogo.lojas (id),
  codigo           text not null,
  nome             text not null,
  unidade_medida   text not null,
  preco_compra_ref numeric(12,6),
  custo_medio      numeric(12,6),
  status_custo     text not null default 'ESTIMATIVA_SEM_NF',
  -- ≠ contrato: colunas da staging (05_insumos.csv), sem estoque_atual
  categoria            text,
  tipo                 text check (tipo in ('materia_prima', 'produzido', 'embalagem', 'acessorio')),
  unidade_compra       text,
  qtd_compra_base      numeric(14,4) check (qtd_compra_base > 0),
  perda_pct            numeric(6,4) check (perda_pct >= 0 and perda_pct < 1),
  custo_bruto_unitario numeric(12,6),
  custo_unitario_util  numeric(12,6),
  estoque_minimo       numeric(14,4) check (estoque_minimo >= 0),
  bloqueia_venda       boolean not null default false,
  fornecedor_id        uuid,
  fonte_documento      text,
  fonte_data           date,
  ativo                boolean not null default true,
  atualizado_em        timestamptz,
  unique (loja_id, codigo),
  unique (loja_id, id),
  constraint insumos_fornecedor_mesma_loja foreign key (loja_id, fornecedor_id) references catalogo.fornecedores (loja_id, id)
);

alter table catalogo.variacoes
  add constraint variacoes_caixa_mesma_loja foreign key (loja_id, caixa_insumo_id) references catalogo.insumos (loja_id, id);

create table catalogo.ficha_produto (
  id          uuid primary key default gen_random_uuid(),
  loja_id     uuid not null references catalogo.lojas (id),
  produto_id  uuid not null,
  variacao_id text not null references catalogo.variacoes (id),
  insumo_id   uuid not null,
  quantidade  numeric(12,6) not null check (quantidade > 0),
  -- ≠ contrato: colunas da staging (09_ficha_produto.csv)
  tipo_aplicacao   text,
  status_validacao text,
  vigente_de       date,
  constraint ficha_produto_mesma_loja foreign key (loja_id, produto_id) references catalogo.produtos (loja_id, id),
  constraint ficha_insumo_mesma_loja  foreign key (loja_id, insumo_id)  references catalogo.insumos (loja_id, id)
);

create table catalogo.parametros_custo (
  id          uuid primary key default gen_random_uuid(),
  loja_id     uuid not null references catalogo.lojas (id),
  chave       text not null,
  valor       numeric(12,6) not null,
  unidade     text not null,
  -- ≠ contrato: colunas da staging (03_parametros_custo.csv)
  vigente_de  date,
  vigente_ate date check (vigente_ate > vigente_de),
  observacao  text
);

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. GRANT/REVOKE e RLS (ddl-alvo, seção 7)
--    anon: nada. authenticated: só onde o dono edita, e a RLS deixa passar só o DONO ATIVO da loja da linha.
--    service_role: tudo (servidor). Nenhuma política "using (true)". Toda tabela com RLS ligada.
-- ---------------------------------------------------------------------------------------------------------------------
revoke all on all tables in schema catalogo from public, anon, authenticated;
grant all on all tables in schema catalogo to service_role;

do $$
declare t text;
begin
  foreach t in array array['lojas', 'membros_loja', 'canais', 'limites_sabores', 'variacoes', 'produtos',
                           'precos_produto_canal', 'grupos_opcoes', 'opcoes', 'bairros', 'cupons', 'fornecedores',
                           'insumos', 'ficha_produto', 'parametros_custo']
  loop
    execute format('alter table catalogo.%I enable row level security', t);
  end loop;

  foreach t in array array['cupons', 'bairros', 'fornecedores', 'insumos', 'ficha_produto', 'parametros_custo',
                           'produtos', 'precos_produto_canal', 'grupos_opcoes', 'opcoes']
  loop
    execute format('grant select, insert, update, delete on catalogo.%I to authenticated', t);
    execute format($p$create policy %I on catalogo.%I for all to authenticated
                      using (catalogo.fn_papel_na_loja(loja_id) = 'dono')
                      with check (catalogo.fn_papel_na_loja(loja_id) = 'dono')$p$, t || '_so_dono', t);
  end loop;
end $$;

-- membros_loja: cada um lê a própria linha; ninguém se promove (sem insert/update para authenticated).
grant select on catalogo.membros_loja to authenticated;
create policy membros_loja_propria on catalogo.membros_loja for select to authenticated using (user_id = auth.uid());
