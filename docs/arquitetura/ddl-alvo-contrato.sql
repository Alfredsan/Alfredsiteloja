-- =====================================================================================================================
-- Contrato executável do ddl-alvo.md (pedido do Alfredo em 02/12/2026, depois do parecer GOV-01 sobre o ddl-alvo)
--
-- NÃO É MIGRATION. Fica fora de supabase/migrations de propósito, para nada aplicar isto por engano.
-- Nunca rodar no projeto do Supabase (nem produção, nem homologação). Só num Postgres LOCAL descartável:
--   docker run (postgres:16 + pgtap) → psql -f ddl-alvo-contrato.sql → psql -f ddl-alvo-testes.sql
--
-- Cobre só o que o GOV-01 pediu para provar no banco:
--   a) membros_loja: papel com CHECK (dono, atendente), coluna ativo, UNIQUE (loja_id, user_id)       — seção 3, ADR 001 multi-loja (app)
--   b) precos_produto_canal: no máximo UM preço vigente por (loja, produto, variação, canal)            — seção 4.2
--   c) GRANT/REVOKE e RLS de cupons, custos (insumos, ficha_produto, fornecedores, parametros_custo) e bairros — seção 7
--   d) public.vw_bairros_web: só bairros ativos de lojas ativas (loja_id, nome, cidade, taxa do polo, ativo), com dono
--      dedicado de privilégio mínimo                                                                     — seções 4 e 7
--   e) public.fn_cotar_pedido: a parte do PREÇO DOS ITENS (pizza, combo, bebida, adicional), com limites de tamanho
--                                                                                                       — seção 4.2, ADR-042 (cofre)
--   f) FKs compostas por loja: preço, grupo, opção, ficha e polo só apontam para linhas da MESMA loja
-- Revisão 2 (02/12/2026): achados do segundo parecer GOV-01 (docs/arquitetura/ddl-alvo-parecer-gov01-r2.md).
-- O resto do destino (pedidos, pagamentos, estoque, produção) não está aqui.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 0. Só para Postgres puro: o que o Supabase já tem (papéis anon/authenticated/service_role, auth.uid(), auth.jwt()).
--    No Supabase cada bloco é ignorado, porque o objeto já existe. As definições copiam as do Supabase.
-- ---------------------------------------------------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin noinherit bypassrls; end if;
end $$;

create schema if not exists auth;

do $$
begin
  if to_regprocedure('auth.jwt()') is null then
    execute $f$
      create function auth.jwt() returns jsonb language sql stable as
      'select coalesce(nullif(current_setting(''request.jwt.claim'', true), ''''),
                       nullif(current_setting(''request.jwt.claims'', true), ''''))::jsonb'
    $f$;
  end if;
  if to_regprocedure('auth.uid()') is null then
    execute $f$
      create function auth.uid() returns uuid language sql stable as
      'select nullif(coalesce(current_setting(''request.jwt.claim.sub'', true),
                              (current_setting(''request.jwt.claims'', true)::jsonb ->> ''sub'')), '''')::uuid'
    $f$;
  end if;
end $$;

grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.jwt(), auth.uid() to anon, authenticated, service_role;

-- btree_gist: para a restrição de exclusão dos preços (item b). Existe no Supabase.
create extension if not exists btree_gist;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Esquema não exposto pela API (ddl-alvo, seção 1). O visitante (anon) não tem USAGE: qualquer leitura direta falha.
-- ---------------------------------------------------------------------------------------------------------------------
create schema catalogo;
revoke all on schema catalogo from public, anon, authenticated;
grant usage on schema catalogo to authenticated, service_role;  -- authenticated passa, mas a RLS decide linha a linha

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Loja e papéis (ADR 001 multi-loja, do app: só dono e atendente)
-- ---------------------------------------------------------------------------------------------------------------------
create table catalogo.lojas (
  id        uuid primary key default gen_random_uuid(),
  codigo    text not null unique,                          -- 'CP-MATRIZ' (P7 do ADR-048, ex-ADR-001 da Produção)
  nome      text not null,
  timezone  text not null default 'America/Sao_Paulo',
  ativo     boolean not null default true
);

-- (a) papel só 'dono' ou 'atendente'; caixa, cozinha e motoboy são etapa futura, com ADR próprio.
create table catalogo.membros_loja (
  loja_id   uuid not null references catalogo.lojas (id),
  user_id   uuid not null,                                 -- auth.users(id) no Supabase
  papel     text not null constraint membros_loja_papel_check check (papel in ('dono', 'atendente')),
  ativo     boolean not null default true,                 -- desligar o acesso sem apagar a linha (vale na hora, ver fn_papel_na_loja)
  criado_em timestamptz not null default now(),
  constraint membros_loja_loja_user_key unique (loja_id, user_id)
);

-- Papel do usuário logado na loja da linha. Lê a tabela (não o JWT): desligar um membro vale na próxima consulta,
-- sem esperar o token expirar. SECURITY DEFINER para a RLS não precisar abrir membros_loja a todos.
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
-- 3. Canais e limite de sabores (seção 2 e tabela de limites, seção 4.3 do ddl-alvo)
-- ---------------------------------------------------------------------------------------------------------------------
create table catalogo.canais (
  loja_id uuid not null references catalogo.lojas (id),
  id      text not null check (id in ('WEB', 'BALCAO', 'DELIVERY', 'IFOOD_PROPRIO', 'IFOOD_PARCEIRO')),
  nome    text not null,
  ativo   boolean not null default true,
  primary key (loja_id, id)
);

-- Teto de sabores por canal e contexto. O limite efetivo é o MENOR entre este teto e o máximo do grupo (ADR-043, cofre).
create table catalogo.limites_sabores (
  loja_id     uuid not null,
  canal_id    text not null,
  contexto    text not null check (contexto in ('AVULSA', 'COMBO')),
  max_sabores int  not null check (max_sabores between 1 and 4),
  adr         text not null,                               -- de onde vem o número
  primary key (loja_id, canal_id, contexto),
  foreign key (loja_id, canal_id) references catalogo.canais (loja_id, id)
);

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Catálogo e preço (seções 4, 4.1 e 4.2)
-- ---------------------------------------------------------------------------------------------------------------------
create table catalogo.variacoes (
  id   text primary key check (id in ('BR', 'MD', 'GR', 'UN')),
  nome text not null
);

create table catalogo.produtos (
  id                uuid primary key default gen_random_uuid(),
  loja_id           uuid not null references catalogo.lojas (id),
  codigo            text not null,
  nome              text not null,
  categoria_produto text not null check (categoria_produto in ('pizza', 'borda', 'bebida', 'adicional', 'combo')),
  categoria_sabor   text,                                  -- sabor de pizza: 'comuns', 'tradicionais'… (ADR-044, cofre)
  vitrine           boolean not null default false,        -- true = entra como linha do pedido (seção 4.1); sabor não entra sozinho
  -- Herdada do app. Fica 0 e a cotação NÃO lê esta coluna (seção 4.2): o preço vem só de precos_produto_canal.
  preco_base        numeric(10,2) not null default 0 constraint produtos_preco_base_zero check (preco_base = 0),
  ativo             boolean not null default true,
  esgotado          boolean not null default false,
  unique (loja_id, codigo),
  unique (loja_id, id)                                     -- alvo das FKs compostas (f): referência só dentro da loja
);

-- (b) Um preço vigente só. O dicionário tem UNIQUE (loja, produto, variação, canal, vigente_de), que deixa duas linhas
--     abertas com datas de início diferentes. A exclusão abaixo é o UNIQUE pedido, na forma que cobre vigência:
--     dois períodos que se cruzam, para a mesma chave, são recusados (23P01). Duas linhas abertas sempre se cruzam.
create table catalogo.precos_produto_canal (
  id          uuid primary key default gen_random_uuid(),
  loja_id     uuid not null,
  produto_id  uuid not null,
  variacao_id text not null references catalogo.variacoes (id),   -- 'UN' para combo, bebida e adicional de tamanho único
  canal_id    text not null,
  preco       numeric(10,2),
  status      text not null default 'ESTIMATIVA' check (status in ('ESTIMATIVA', 'PROVISORIO', 'CONFIRMADO', 'PENDENTE_PRECO')),
  vigente_de  date not null default current_date,
  vigente_ate date check (vigente_ate > vigente_de),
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
  -- O que a opção do grupo faz no preço (seção 4.2):
  --   tamanho    = só escolhe a variação; sem preço
  --   sabor      = aponta para o sabor; o preço é o MAIOR entre os sabores, lido de precos_produto_canal
  --   adicional  = soma por cima (preço do produto apontado, ou opcoes.preco se não aponta para produto)
  --   componente = escolha dentro do combo (bebida do combo); sem preço
  papel        text not null check (papel in ('tamanho', 'sabor', 'adicional', 'componente')),
  minimo       int  not null check (minimo >= 0),
  maximo       int  not null check (maximo >= minimo and maximo >= 1),
  modelo_preco text not null check (modelo_preco in ('max', 'sum')),   -- 'avg' sai (ADR-044, cofre)
  posicao      int  not null default 0,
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
  produto_ref_id uuid,                                     -- sabor, borda ou bebida do catálogo (da mesma loja)
  variacao_id    text references catalogo.variacoes (id),  -- opção de tamanho
  -- Só um adicional SEM produto próprio tem preço aqui. Tamanho (variacao_id) e sabor (produto_ref_id) ficam 0.
  preco          numeric(10,2) not null default 0
                 constraint opcoes_preco_so_adicional_sem_produto
                 check (preco = 0 or (produto_ref_id is null and variacao_id is null)),
  esgotado       boolean not null default false,
  unique (grupo_id, codigo),
  constraint opcoes_grupo_mesma_loja foreign key (loja_id, grupo_id) references catalogo.grupos_opcoes (loja_id, id),
  -- MATCH SIMPLE: com produto_ref_id nulo (tamanho, adicional sem produto) a FK não se aplica
  constraint opcoes_produto_ref_mesma_loja foreign key (loja_id, produto_ref_id) references catalogo.produtos (loja_id, id)
);
-- Combos: no contrato, combo = produto (categoria 'combo') com grupos e opções; as tabelas combos e combo_itens do
-- dicionário viram estes grupos (ddl-alvo, seção 4). As FKs acima já prendem o combo e os itens dele à mesma loja.

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. Bairros, cupons e custos (seção 7: nunca públicos)
-- ---------------------------------------------------------------------------------------------------------------------
create table catalogo.bairros (
  id                 uuid primary key default gen_random_uuid(),
  loja_id            uuid not null references catalogo.lojas (id),
  codigo             text not null,
  cidade             text not null,
  nome               text not null,
  polo_id            uuid,                                   -- vizinho paga a taxa do polo (ADR-045, ADR-054, cofre)
  taxa               numeric(10,2),                          -- só no polo
  repasse_entregador numeric(10,2),                          -- interno
  custo_logistico    numeric(10,2),                          -- interno
  ativo              boolean not null default true,
  unique (loja_id, codigo),
  unique (loja_id, id),
  -- (f) o polo é sempre um bairro da MESMA loja (com polo_id nulo a FK não se aplica)
  constraint bairros_polo_mesma_loja foreign key (loja_id, polo_id) references catalogo.bairros (loja_id, id),
  constraint bairros_taxa_so_no_polo check ((polo_id is null and taxa is not null) or (polo_id is not null and taxa is null))
);

create table catalogo.cupons (
  id      uuid primary key default gen_random_uuid(),
  loja_id uuid not null references catalogo.lojas (id),
  codigo  text not null,
  tipo    text not null check (tipo in ('percentual', 'valor', 'frete')),
  valor   numeric(10,2) not null default 0,
  ativo   boolean not null default true,
  unique (loja_id, codigo)
);

create table catalogo.fornecedores (
  id      uuid primary key default gen_random_uuid(),
  loja_id uuid not null references catalogo.lojas (id),
  nome    text not null,
  contato text
);

create table catalogo.insumos (
  id               uuid primary key default gen_random_uuid(),
  loja_id          uuid not null references catalogo.lojas (id),
  codigo           text not null,
  nome             text not null,
  unidade_medida   text not null,
  preco_compra_ref numeric(12,6),
  custo_medio      numeric(12,6),
  status_custo     text not null default 'ESTIMATIVA_SEM_NF',
  unique (loja_id, codigo),
  unique (loja_id, id)
);

create table catalogo.ficha_produto (
  id          uuid primary key default gen_random_uuid(),
  loja_id     uuid not null references catalogo.lojas (id),
  produto_id  uuid not null,
  variacao_id text not null references catalogo.variacoes (id),
  insumo_id   uuid not null,
  quantidade  numeric(12,6) not null check (quantidade > 0),
  constraint ficha_produto_mesma_loja foreign key (loja_id, produto_id) references catalogo.produtos (loja_id, id),
  constraint ficha_insumo_mesma_loja  foreign key (loja_id, insumo_id)  references catalogo.insumos (loja_id, id)
);

create table catalogo.parametros_custo (
  id      uuid primary key default gen_random_uuid(),
  loja_id uuid not null references catalogo.lojas (id),
  chave   text not null,
  valor   numeric(12,6) not null,
  unidade text not null
);

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. (c) GRANT/REVOKE e RLS
--    - anon: nenhum privilégio em tabela nenhuma (e nem USAGE no esquema).
--    - authenticated: privilégio de tabela só onde o dono edita; a RLS deixa passar só o DONO ATIVO da loja da linha.
--      Atendente e dono de outra loja veem 0 linhas e não gravam (ADR 001 multi-loja: atendente não lê cupons nem custos).
--    - service_role: tudo (servidor).
--    - Nenhuma política "using (true)". Toda tabela com RLS ligada. A única política fora do dono é a da role dona da
--      vw_bairros_web (seção 7), só SELECT e só linhas ativas.
-- ---------------------------------------------------------------------------------------------------------------------
revoke all on all tables in schema catalogo from public, anon, authenticated;
grant all on all tables in schema catalogo to service_role;

do $$
declare t text;
begin
  foreach t in array array['lojas', 'membros_loja', 'canais', 'limites_sabores', 'produtos', 'precos_produto_canal',
                           'grupos_opcoes', 'opcoes', 'bairros', 'cupons', 'fornecedores', 'insumos', 'ficha_produto',
                           'parametros_custo']
  loop
    execute format('alter table catalogo.%I enable row level security', t);
  end loop;

  -- Tabelas que o dono edita pelo painel. Uma política só, para todos os comandos, com USING e WITH CHECK iguais.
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

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. (d) View pública dos bairros
--    Escolha: security_invoker = false (a view roda com o privilégio do DONO DA VIEW), explícita.
--    Motivo: o visitante não tem USAGE em catalogo nem SELECT em catalogo.bairros, e é isso que impede ler repasse e custo.
--    Com security_invoker = true a view só funcionaria abrindo a tabela-base ao anon (USAGE no esquema + SELECT por coluna +
--    política RLS), o que põe a tabela de custos ao alcance direto do visitante; um GRANT errado depois vazaria as colunas
--    internas. Assim, a única porta é a lista fixa de colunas abaixo, que o teste confere coluna a coluna.
--    Dono da view (revisão 2): role dedicada vw_bairros_web_dono, sem login, sem BYPASSRLS e sem superusuário, com SELECT
--    só nas colunas que a view usa; nunca o postgres. Como ela não tem BYPASSRLS, a RLS das tabelas-base vale para ela:
--    política própria, só SELECT, só linhas ativas. Mesmo que a view mude, essa role não consegue ler repasse nem custo.
--    Escopo: só bairros ativos de lojas ativas; loja_id vai na view para o cliente filtrar a loja dele. Vizinho cujo polo
--    está inativo sai da lista (não há taxa para mostrar). O polo é sempre da mesma loja (FK composta, seção 5).
--    security_barrier = true: evita que o otimizador reordene predicados e rode uma função (do filtro de quem consulta)
--    sobre linhas que a view descartaria. Não é controle de acesso: o acesso é decidido pelo dono e pelo filtro acima.
--    Cuidado conhecido: o linter do Supabase avisa "security definer view"; o aviso é esperado aqui e fica registrado.
-- ---------------------------------------------------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'vw_bairros_web_dono') then
    create role vw_bairros_web_dono nologin noinherit nosuperuser nobypassrls nocreatedb nocreaterole;
  end if;
end $$;
grant usage on schema catalogo to vw_bairros_web_dono;
grant select (id, loja_id, nome, cidade, polo_id, taxa, ativo) on catalogo.bairros to vw_bairros_web_dono;
grant select (id, ativo) on catalogo.lojas to vw_bairros_web_dono;
create policy bairros_view_publica on catalogo.bairros for select to vw_bairros_web_dono using (ativo);
create policy lojas_view_publica   on catalogo.lojas   for select to vw_bairros_web_dono using (ativo);

create view public.vw_bairros_web
with (security_invoker = false, security_barrier = true)
as
select b.loja_id,
       b.nome,
       b.cidade,
       coalesce(p.taxa, b.taxa) as taxa,                     -- taxa do polo (o vizinho herda)
       b.ativo
  from catalogo.bairros b
  join catalogo.lojas l on l.id = b.loja_id and l.ativo
  left join catalogo.bairros p on p.loja_id = b.loja_id and p.id = b.polo_id and p.ativo
 where b.ativo
   and (b.polo_id is null or p.id is not null);

-- Troca de dono: o Postgres exige que o novo dono possa criar no esquema da view. O CREATE em public é dado só para a
-- troca e tirado logo depois (o teste confere que ficou sem). No Supabase, quem roda precisa ser membro da role.
grant vw_bairros_web_dono to current_user;
grant create on schema public to vw_bairros_web_dono;
alter view public.vw_bairros_web owner to vw_bairros_web_dono;
revoke create on schema public from vw_bairros_web_dono;
revoke vw_bairros_web_dono from current_user;

revoke all on public.vw_bairros_web from public;
grant select on public.vw_bairros_web to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. (e) Cotação: preço dos itens (parte do preço da fn_cotar_pedido da ARQ-07; ADR-042, cofre)
--
--    Regra (seção 4.2), sem somar duas fontes:
--      - pizza avulsa: UM preço por sabor, de precos_produto_canal (canal, sabor, variação do tamanho escolhido), vigente
--        na data da loja; vale o MAIOR entre os sabores. Não lê opcoes.preco do tamanho nem do sabor, nem produtos.preco_base.
--      - adicional: soma por cima (produto apontado: precos_produto_canal; sem produto: opcoes.preco).
--      - combo: preço FECHADO do combo (variação 'UN'); sabores e componentes escolhidos não somam.
--      - bebida e outro produto sem sabor: precos_produto_canal (variação 'UN').
--      - preço que falta: PRECO_AUSENTE; mais de uma linha vigente: PRECO_DUPLICADO. Nunca escolhe uma das duas.
--    Contrato parcial: esta assinatura cobre os itens. A da ARQ-07 acrescenta modalidade, bairro, cupom e agendamento
--    (frete, desconto, taxa de serviço e horário), que somam por cima do subtotal daqui.
--    Recusa de negócio sai como jsonb {ok:false, codigo, indice}, nunca como exceção. Códigos novos deste contrato:
--    PRECO_AUSENTE e PRECO_DUPLICADO (ratificados em 02/12, emenda ao ADR-042 do cofre).
--    Limites (revisão 2; códigos ITENS_DEMAIS e SELECOES_DEMAIS ratificados em 02/12, ADR-042 do cofre):
--      - até 30 itens por cotação: ITENS_DEMAIS (sem indice; conferido antes de ler qualquer tabela). Aprovado; pedido maior
--        vai pelo WhatsApp.
--      - quantidade de 1 a 20 por item: QUANTIDADE_INVALIDA. Aprovado.
--      - até 16 seleções por item: SELECOES_DEMAIS (antes de olhar seleção por seleção); o máximo de cada grupo continua
--        valendo (SELECAO_INVALIDA). Conta (cardapio.json = seed.sql, 02/12): o item com mais escolhas é o Combo 3, com
--        8 (3 pizzas × 2 sabores + 2 refrigerantes); com uma borda por pizza como componente (ADR-051), 11. Pizza avulsa:
--        5 hoje, 7 com o teto de 3 sabores do WEB e a borda. Folga +5 (16), confirmada pelo Alfredo em 02/12, que cabe um combo de 4 pizzas com
--        borda (4 × 3 + 2 = 14). Nunca abaixo do que um combo exige: o teste de catálogo confere.
--
--    Entrada p_itens: [{ "produto_id": "<codigo>", "quantidade": 1,
--                        "selecoes": [{ "grupo_id": "<codigo do grupo>", "opcao_id": "<codigo da opção>" }] }]
-- ---------------------------------------------------------------------------------------------------------------------
create function public.fn_cotar_pedido(
  p_loja_id text,                    -- codigo da loja ('CP-MATRIZ')
  p_canal   text,                    -- 'WEB'; os outros canais são recusados por enquanto (ADR-041, cofre)
  p_itens   jsonb,
  p_agora   timestamptz default null -- só para testes; a rota nunca preenche (null = now(), no fuso da loja)
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_loja_id  uuid;
  v_hoje     date;
  v_item     jsonb;
  v_idx      int := -1;
  v_prod     catalogo.produtos%rowtype;
  v_qtd      int;
  v_codigo   text;
  v_var      text;
  v_unit     numeric(10,2);
  v_soma_ad  numeric(10,2);
  v_n        int;
  v_preco    numeric(10,2);
  v_r        record;
  v_linhas   jsonb := '[]'::jsonb;
  v_subtotal bigint := 0;
  v_unit_c   bigint;
begin
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    return jsonb_build_object('ok', false, 'codigo', 'ENTRADA_INVALIDA');
  end if;
  if jsonb_array_length(p_itens) > 30 then
    return jsonb_build_object('ok', false, 'codigo', 'ITENS_DEMAIS');
  end if;

  select l.id, (coalesce(p_agora, now()) at time zone l.timezone)::date
    into v_loja_id, v_hoje
    from catalogo.lojas l
   where l.codigo = p_loja_id and l.ativo;
  if v_loja_id is null then
    return jsonb_build_object('ok', false, 'codigo', 'LOJA_INVALIDA');
  end if;

  if p_canal is distinct from 'WEB'
     or not exists (select 1 from catalogo.canais c where c.loja_id = v_loja_id and c.id = p_canal and c.ativo) then
    return jsonb_build_object('ok', false, 'codigo', 'CANAL_INVALIDO');
  end if;

  for v_item in select value from jsonb_array_elements(p_itens) loop
    v_idx := v_idx + 1;

    if jsonb_typeof(v_item) <> 'object'
       or jsonb_typeof(v_item -> 'produto_id') is distinct from 'string'
       or (v_item ? 'selecoes' and jsonb_typeof(v_item -> 'selecoes') <> 'array') then
      return jsonb_build_object('ok', false, 'codigo', 'ENTRADA_INVALIDA', 'indice', v_idx);
    end if;
    if jsonb_array_length(coalesce(v_item -> 'selecoes', '[]')) > 16 then
      return jsonb_build_object('ok', false, 'codigo', 'SELECOES_DEMAIS', 'indice', v_idx);
    end if;
    if exists (select 1 from jsonb_array_elements(coalesce(v_item -> 'selecoes', '[]')) s
                   where jsonb_typeof(s) <> 'object'
                      or jsonb_typeof(s -> 'grupo_id') is distinct from 'string'
                      or jsonb_typeof(s -> 'opcao_id') is distinct from 'string') then
      return jsonb_build_object('ok', false, 'codigo', 'ENTRADA_INVALIDA', 'indice', v_idx);
    end if;

    if jsonb_typeof(v_item -> 'quantidade') is distinct from 'number'
       or (v_item ->> 'quantidade') !~ '^[0-9]+$'
       or (v_item ->> 'quantidade')::numeric not between 1 and 20 then
      return jsonb_build_object('ok', false, 'codigo', 'QUANTIDADE_INVALIDA', 'indice', v_idx);
    end if;
    v_qtd := (v_item ->> 'quantidade')::int;

    v_codigo := v_item ->> 'produto_id';
    select * into v_prod from catalogo.produtos p
     where p.loja_id = v_loja_id and p.codigo = v_codigo and p.ativo and p.vitrine;
    if not found then
      return jsonb_build_object('ok', false, 'codigo', 'PRODUTO_INEXISTENTE', 'indice', v_idx);
    end if;
    if v_prod.esgotado then
      return jsonb_build_object('ok', false, 'codigo', 'PRODUTO_ESGOTADO', 'indice', v_idx);
    end if;

    -- Validação das seleções, na ordem dos códigos de recusa.
    -- 1) grupo que não é do produto
    if exists (select 1 from jsonb_array_elements(coalesce(v_item -> 'selecoes', '[]')) s
                where not exists (select 1 from catalogo.grupos_opcoes g
                                   where g.produto_id = v_prod.id and g.codigo = s ->> 'grupo_id')) then
      return jsonb_build_object('ok', false, 'codigo', 'GRUPO_INVALIDO', 'indice', v_idx);
    end if;
    -- 2) opção que não existe no grupo
    if exists (select 1 from jsonb_array_elements(coalesce(v_item -> 'selecoes', '[]')) s
                join catalogo.grupos_opcoes g on g.produto_id = v_prod.id and g.codigo = s ->> 'grupo_id'
                where not exists (select 1 from catalogo.opcoes o where o.grupo_id = g.id and o.codigo = s ->> 'opcao_id')) then
      return jsonb_build_object('ok', false, 'codigo', 'OPCAO_INEXISTENTE', 'indice', v_idx);
    end if;
    -- 3) opção repetida
    if exists (select 1 from jsonb_array_elements(coalesce(v_item -> 'selecoes', '[]')) s
                group by s ->> 'grupo_id', s ->> 'opcao_id' having count(*) > 1) then
      return jsonb_build_object('ok', false, 'codigo', 'OPCAO_REPETIDA', 'indice', v_idx);
    end if;
    -- 4) opção esgotada
    if exists (select 1 from jsonb_array_elements(coalesce(v_item -> 'selecoes', '[]')) s
                join catalogo.grupos_opcoes g on g.produto_id = v_prod.id and g.codigo = s ->> 'grupo_id'
                join catalogo.opcoes o on o.grupo_id = g.id and o.codigo = s ->> 'opcao_id'
                where o.esgotado) then
      return jsonb_build_object('ok', false, 'codigo', 'OPCAO_ESGOTADA', 'indice', v_idx);
    end if;
    -- 5) teto de sabores do canal e contexto (ADR-043, cofre), antes do máximo do grupo
    if exists (select 1 from catalogo.grupos_opcoes g
                where g.produto_id = v_prod.id and g.papel = 'sabor'
                  and (select count(*) from jsonb_array_elements(coalesce(v_item -> 'selecoes', '[]')) s
                        where s ->> 'grupo_id' = g.codigo)
                      > coalesce((select l.max_sabores from catalogo.limites_sabores l
                                   where l.loja_id = v_loja_id and l.canal_id = p_canal
                                     and l.contexto = case when v_prod.categoria_produto = 'combo' then 'COMBO' else 'AVULSA' end),
                                 0)) then
      return jsonb_build_object('ok', false, 'codigo', 'SABORES_ACIMA_DO_LIMITE', 'indice', v_idx);
    end if;
    -- 6) mínimo e máximo de cada grupo do produto
    if exists (select 1 from catalogo.grupos_opcoes g
                where g.produto_id = v_prod.id
                  and (select count(*) from jsonb_array_elements(coalesce(v_item -> 'selecoes', '[]')) s
                        where s ->> 'grupo_id' = g.codigo) not between g.minimo and g.maximo) then
      return jsonb_build_object('ok', false, 'codigo', 'SELECAO_INVALIDA', 'indice', v_idx);
    end if;

    if v_prod.categoria_produto = 'combo' then
      -- Combo: preço fechado. Sabores podem misturar categorias (ADR-055, cofre). Nada das escolhas soma.
      select count(*), max(pc.preco) into v_n, v_preco
        from catalogo.precos_produto_canal pc
       where pc.loja_id = v_loja_id and pc.produto_id = v_prod.id and pc.variacao_id = 'UN' and pc.canal_id = p_canal
         and pc.status <> 'PENDENTE_PRECO'
         and pc.vigente_de <= v_hoje and (pc.vigente_ate is null or pc.vigente_ate > v_hoje);
      if v_n = 0 then return jsonb_build_object('ok', false, 'codigo', 'PRECO_AUSENTE', 'indice', v_idx); end if;
      if v_n > 1 then return jsonb_build_object('ok', false, 'codigo', 'PRECO_DUPLICADO', 'indice', v_idx); end if;
      v_unit := v_preco;
      v_var := 'UN';

    elsif exists (select 1 from catalogo.grupos_opcoes g where g.produto_id = v_prod.id and g.papel = 'sabor') then
      -- Pizza avulsa. Variação: a da opção de tamanho escolhida (o mínimo/máximo do grupo já garantiu uma só).
      select o.variacao_id into v_var
        from jsonb_array_elements(v_item -> 'selecoes') s
        join catalogo.grupos_opcoes g on g.produto_id = v_prod.id and g.codigo = s ->> 'grupo_id' and g.papel = 'tamanho'
        join catalogo.opcoes o on o.grupo_id = g.id and o.codigo = s ->> 'opcao_id';
      if v_var is null then
        return jsonb_build_object('ok', false, 'codigo', 'GRUPO_INVALIDO', 'indice', v_idx);
      end if;

      -- Mesma categoria na pizza avulsa (ADR-044; nos combos pode misturar, ADR-055).
      if (select count(distinct sp.categoria_sabor)
            from jsonb_array_elements(v_item -> 'selecoes') s
            join catalogo.grupos_opcoes g on g.produto_id = v_prod.id and g.codigo = s ->> 'grupo_id' and g.papel = 'sabor'
            join catalogo.opcoes o on o.grupo_id = g.id and o.codigo = s ->> 'opcao_id'
            join catalogo.produtos sp on sp.id = o.produto_ref_id) > 1 then
        return jsonb_build_object('ok', false, 'codigo', 'CATEGORIAS_MISTURADAS', 'indice', v_idx);
      end if;

      -- Um preço por sabor escolhido; vale o maior. Conta as linhas vigentes de cada sabor para pegar falta e duplicata.
      v_unit := null;
      for v_r in
        select o.produto_ref_id as sabor_id,
               count(pc.id) as n,
               max(pc.preco) as preco
          from jsonb_array_elements(v_item -> 'selecoes') s
          join catalogo.grupos_opcoes g on g.produto_id = v_prod.id and g.codigo = s ->> 'grupo_id' and g.papel = 'sabor'
          join catalogo.opcoes o on o.grupo_id = g.id and o.codigo = s ->> 'opcao_id'
          left join catalogo.precos_produto_canal pc
                 on pc.loja_id = v_loja_id and pc.produto_id = o.produto_ref_id and pc.variacao_id = v_var
                and pc.canal_id = p_canal and pc.status <> 'PENDENTE_PRECO'
                and pc.vigente_de <= v_hoje and (pc.vigente_ate is null or pc.vigente_ate > v_hoje)
         group by o.produto_ref_id
      loop
        if v_r.sabor_id is null or v_r.n = 0 then
          return jsonb_build_object('ok', false, 'codigo', 'PRECO_AUSENTE', 'indice', v_idx);
        end if;
        if v_r.n > 1 then
          return jsonb_build_object('ok', false, 'codigo', 'PRECO_DUPLICADO', 'indice', v_idx);
        end if;
        v_unit := greatest(coalesce(v_unit, v_r.preco), v_r.preco);
      end loop;
      if v_unit is null then   -- grupo de sabor com mínimo 0 e nada escolhido: não há preço de onde tirar
        return jsonb_build_object('ok', false, 'codigo', 'SELECAO_INVALIDA', 'indice', v_idx);
      end if;

    else
      -- Produto sem sabor (bebida, borda ou adicional avulsos): preço da variação 'UN'.
      select count(*), max(pc.preco) into v_n, v_preco
        from catalogo.precos_produto_canal pc
       where pc.loja_id = v_loja_id and pc.produto_id = v_prod.id and pc.variacao_id = 'UN' and pc.canal_id = p_canal
         and pc.status <> 'PENDENTE_PRECO'
         and pc.vigente_de <= v_hoje and (pc.vigente_ate is null or pc.vigente_ate > v_hoje);
      if v_n = 0 then return jsonb_build_object('ok', false, 'codigo', 'PRECO_AUSENTE', 'indice', v_idx); end if;
      if v_n > 1 then return jsonb_build_object('ok', false, 'codigo', 'PRECO_DUPLICADO', 'indice', v_idx); end if;
      v_unit := v_preco;
      v_var := 'UN';
    end if;

    -- Adicionais (não em combo): somam por cima. Com produto: preço dele na variação da opção ou na da pizza.
    if v_prod.categoria_produto <> 'combo' then
      v_soma_ad := 0;
      for v_r in
        select o.codigo, o.preco as preco_opcao, o.produto_ref_id,
               count(pc.id) as n, max(pc.preco) as preco
          from jsonb_array_elements(coalesce(v_item -> 'selecoes', '[]')) s
          join catalogo.grupos_opcoes g on g.produto_id = v_prod.id and g.codigo = s ->> 'grupo_id' and g.papel = 'adicional'
          join catalogo.opcoes o on o.grupo_id = g.id and o.codigo = s ->> 'opcao_id'
          left join catalogo.precos_produto_canal pc
                 on o.produto_ref_id is not null
                and pc.loja_id = v_loja_id and pc.produto_id = o.produto_ref_id
                and pc.variacao_id = coalesce(o.variacao_id, v_var) and pc.canal_id = p_canal
                and pc.status <> 'PENDENTE_PRECO'
                and pc.vigente_de <= v_hoje and (pc.vigente_ate is null or pc.vigente_ate > v_hoje)
         group by o.id, o.codigo, o.preco, o.produto_ref_id
      loop
        if v_r.produto_ref_id is null then
          v_soma_ad := v_soma_ad + v_r.preco_opcao;
        elsif v_r.n = 0 then
          return jsonb_build_object('ok', false, 'codigo', 'PRECO_AUSENTE', 'indice', v_idx);
        elsif v_r.n > 1 then
          return jsonb_build_object('ok', false, 'codigo', 'PRECO_DUPLICADO', 'indice', v_idx);
        else
          v_soma_ad := v_soma_ad + v_r.preco;
        end if;
      end loop;
      v_unit := v_unit + v_soma_ad;
    end if;

    v_unit_c := round(v_unit * 100)::bigint;
    v_subtotal := v_subtotal + v_unit_c * v_qtd;
    v_linhas := v_linhas || jsonb_build_array(jsonb_build_object(
      'indice', v_idx, 'produto_id', v_prod.codigo, 'variacao_id', v_var, 'quantidade', v_qtd,
      'unitario_centavos', v_unit_c, 'total_centavos', v_unit_c * v_qtd));
  end loop;

  return jsonb_build_object('ok', true, 'linhas', v_linhas, 'subtotal_centavos', v_subtotal);
end
$$;

-- Só o servidor executa (ADR-042, cofre): nem visitante, nem cliente logado, nem membro da loja.
revoke all on function public.fn_cotar_pedido(text, text, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.fn_cotar_pedido(text, text, jsonb, timestamptz) to service_role;
