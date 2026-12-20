-- =====================================================================================================================
-- ARQ-07 Etapa B + completamento idempotente da fatia A (apenas homologação).
--
-- Completamento da 200006 (cupons): colunas categoria/pedido_minimo/valido_ate, CHECKs e desativação de cupons ativos
-- sem campos obrigatórios.
--
-- A fn_cotacao_agora() e a fn_cotar_pedido_web() já existem na homologação (criadas por aplicação parcial anterior da
-- 200007); esta migration não tenta recriá-las.
--
-- Etapa B (contrato API): tabelas de pedidos, itens, tentativas de pagamento e eventos de webhook; RLS deny-by-default;
-- funções SECURITY DEFINER para o repositório do servidor.
-- =====================================================================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------------------------------------------------
-- 0. Completamento da 200006 (cupons)
-- ---------------------------------------------------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema='catalogo' and table_name='cupons' and column_name='categoria') then
    alter table catalogo.cupons add column categoria text;
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema='catalogo' and table_name='cupons' and column_name='pedido_minimo') then
    alter table catalogo.cupons add column pedido_minimo numeric(10,2);
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema='catalogo' and table_name='cupons' and column_name='valido_ate') then
    alter table catalogo.cupons add column valido_ate date;
  end if;
end $$;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid='catalogo.cupons'::regclass and conname='cupons_valor_check') then
    alter table catalogo.cupons add constraint cupons_valor_check
      check (valor >= 0 and (tipo <> 'percentual' or valor between 1 and 99));
  end if;
  if not exists (select 1 from pg_constraint where conrelid='catalogo.cupons'::regclass and conname='cupons_categoria_check') then
    alter table catalogo.cupons add constraint cupons_categoria_check
      check (categoria in ('pizza', 'bebida', 'delivery'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid='catalogo.cupons'::regclass and conname='cupons_categoria_tipo_check') then
    alter table catalogo.cupons add constraint cupons_categoria_tipo_check
      check (   (categoria = 'pizza'    and tipo = 'percentual')
             or (categoria = 'bebida'   and tipo in ('percentual', 'valor'))
             or (categoria = 'delivery' and tipo in ('frete', 'valor')));
  end if;
  if not exists (select 1 from pg_constraint where conrelid='catalogo.cupons'::regclass and conname='cupons_pedido_minimo_check') then
    alter table catalogo.cupons add constraint cupons_pedido_minimo_check
      check (pedido_minimo >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conrelid='catalogo.cupons'::regclass and conname='cupons_validade_depois_do_inicio_check') then
    alter table catalogo.cupons add constraint cupons_validade_depois_do_inicio_check
      check (vigente_de is null or valido_ate is null or valido_ate >= vigente_de);
  end if;
end $$;

do $$
declare
  v_n integer; v_ids text;
begin
  with d as (
    update catalogo.cupons c
       set ativo = false
     where c.ativo and (c.categoria is null or c.pedido_minimo is null or c.valido_ate is null)
    returning c.id)
  select count(*), string_agg(d.id::text, ', ' order by d.id) into v_n, v_ids from d;
  if v_n > 0 then
    raise notice 'ARQ-07 200006: % cupom(ns) desativado(s) até classificação no painel: ids %', v_n, v_ids;
  end if;
end $$;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid='catalogo.cupons'::regclass and conname='cupons_campos_obrigatorios_check') then
    alter table catalogo.cupons
      add constraint cupons_campos_obrigatorios_check
        check (not ativo or (categoria is not null and pedido_minimo is not null and valido_ate is not null));
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Completamento da 200007: papéis donos, fn_cotacao_agora (se não existir), grants, políticas
-- fn_cotar_pedido_web já existe (aplicação parcial anterior) — não recriar.
-- ---------------------------------------------------------------------------------------------------------------------

do $$
declare v_nome text; r pg_roles%rowtype;
begin
  foreach v_nome in array array['fn_cotacao_web_dono', 'fn_cotacao_agora_dono'] loop
    if not exists (select 1 from pg_roles where rolname = v_nome) then
      execute format('create role %I nologin noinherit nosuperuser nobypassrls nocreatedb nocreaterole noreplication password null connection limit -1', v_nome);
    end if;
    select * into r from pg_roles where rolname = v_nome;
    if r.rolcanlogin or r.rolsuper or r.rolbypassrls or r.rolcreatedb or r.rolcreaterole or r.rolreplication or r.rolinherit then
      raise exception '% ficou com atributo proibido', v_nome;
    end if;
  end loop;
end $$;

do $bloco$
begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where p.proname = 'fn_cotacao_agora' and n.nspname = 'public') then
    execute 'create function public.fn_cotacao_agora() returns timestamptz language sql stable set search_path = pg_catalog, pg_temp as $func$ select now() $func$';
  end if;
end $bloco$;

do $bloco$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where p.proname = 'fn_cotacao_agora' and n.nspname = 'public'
             and pg_get_userbyid(p.proowner) = current_user) then
    revoke all on function public.fn_cotacao_agora() from public, anon, authenticated, service_role;
    grant execute on function public.fn_cotacao_agora() to fn_cotacao_web_dono;
  end if;
end $bloco$;

grant usage on schema catalogo to fn_cotacao_web_dono;
grant select (id, codigo, ativo, timezone, pedido_minimo, taxa_servico, atende_retirada, atende_delivery)
  on catalogo.lojas to fn_cotacao_web_dono;
grant select (loja_id, id, ativo) on catalogo.canais to fn_cotacao_web_dono;
grant select (loja_id, canal_id, contexto, max_sabores) on catalogo.limites_sabores to fn_cotacao_web_dono;
grant select (id, loja_id, codigo, categoria_produto, categoria_sabor, vitrine, ativo, esgotado)
  on catalogo.produtos to fn_cotacao_web_dono;
grant select (id, loja_id, produto_id, codigo, papel, minimo, maximo, modelo_preco)
  on catalogo.grupos_opcoes to fn_cotacao_web_dono;
grant select (id, loja_id, grupo_id, codigo, produto_ref_id, variacao_id, preco, esgotado)
  on catalogo.opcoes to fn_cotacao_web_dono;
grant select (id, loja_id, produto_id, variacao_id, canal_id, preco, status, vigente_de, vigente_ate)
  on catalogo.precos_produto_canal to fn_cotacao_web_dono;
grant select (id, loja_id, codigo, polo_id, taxa, ativo) on catalogo.bairros to fn_cotacao_web_dono;
grant select (id, loja_id, codigo, categoria, tipo, valor, ativo, vigente_de, valido_ate, pedido_minimo)
  on catalogo.cupons to fn_cotacao_web_dono;
grant select (loja_id, dia, posicao, inicio, fim) on catalogo.horarios to fn_cotacao_web_dono;
grant select (loja_id, entidade, sistema_origem, codigo_legado, id_canonico) on catalogo.mapeamento_legado to fn_cotacao_web_dono;

do $$
declare t text;
begin
  foreach t in array array['canais', 'limites_sabores', 'produtos', 'grupos_opcoes', 'opcoes', 'precos_produto_canal',
                           'bairros', 'cupons', 'horarios', 'mapeamento_legado']
  loop
    if not exists (select 1 from pg_policies where schemaname='catalogo' and tablename=t and policyname=t || '_cotacao_web') then
      execute format('create policy %I on catalogo.%I for select to fn_cotacao_web_dono using (loja_id in (select l.id from catalogo.lojas l where l.codigo = ''CP-MATRIZ''))', t || '_cotacao_web', t);
    end if;
  end loop;
end $$;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='catalogo' and tablename='lojas' and policyname='lojas_cotacao_web') then
    create policy lojas_cotacao_web on catalogo.lojas for select to fn_cotacao_web_dono using (codigo = 'CP-MATRIZ');
  end if;
end $$;

grant execute on function public.fn_cotar_pedido(text, text, jsonb, timestamptz) to fn_cotacao_web_dono;

do $bloco$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where p.proname = 'fn_cotar_pedido_web' and n.nspname = 'public'
             and pg_get_userbyid(p.proowner) = current_user) then
    revoke all on function public.fn_cotar_pedido_web(jsonb, text, text, text, timestamptz) from public, anon, authenticated;
    grant execute on function public.fn_cotar_pedido_web(jsonb, text, text, text, timestamptz) to service_role;
  end if;
end $bloco$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Completamento da 200008: limitador
-- ---------------------------------------------------------------------------------------------------------------------

do $bloco$
declare v_nome text; r pg_roles%rowtype;
begin
  foreach v_nome in array array['limites_dono', 'fn_limite_cotacao_dono'] loop
    if not exists (select 1 from pg_roles where rolname = v_nome) then
      execute format('create role %I nologin noinherit nosuperuser nobypassrls nocreatedb nocreaterole noreplication password null connection limit -1', v_nome);
    end if;
    select * into r from pg_roles where rolname = v_nome;
    if r.rolcanlogin or r.rolsuper or r.rolbypassrls or r.rolcreatedb or r.rolcreaterole or r.rolreplication or r.rolinherit then
      raise exception '% ficou com atributo proibido', v_nome;
    end if;
  end loop;
end $bloco$;

do $bloco$
begin
  if not exists (select 1 from pg_namespace where nspname = 'limites') then
    create schema limites;
  end if;
  revoke all on schema limites from public, anon, authenticated, service_role;
  grant usage on schema limites to fn_limite_cotacao_dono;
end $bloco$;

do $bloco$
begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where p.proname = 'janela_atual' and n.nspname = 'limites') then
    execute 'create function limites.janela_atual() returns timestamptz language sql stable set search_path = pg_catalog, pg_temp as $func$ select date_trunc(''minute'', now()) $func$';
  end if;
end $bloco$;

do $bloco$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where p.proname = 'janela_atual' and n.nspname = 'limites'
             and pg_get_userbyid(p.proowner) = current_user) then
    revoke all on function limites.janela_atual() from public, anon, authenticated, service_role;
    grant execute on function limites.janela_atual() to fn_limite_cotacao_dono;
  end if;
end $bloco$;

create table if not exists limites.cotacao_janela (
  chave  bytea not null constraint cotacao_janela_chave_hmac check (octet_length(chave) = 32),
  janela timestamptz not null,
  n      integer not null constraint cotacao_janela_n_positivo check (n >= 1),
  primary key (chave, janela)
);

do $bloco$
declare v_owner text;
begin
  select c.relowner::regrole::text into v_owner
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'limites' and c.relname = 'cotacao_janela';
  if v_owner = current_user then
    create index if not exists cotacao_janela_janela_idx on limites.cotacao_janela (janela);
    alter table limites.cotacao_janela enable row level security;
    alter table limites.cotacao_janela force row level security;
    revoke all on table limites.cotacao_janela from public, anon, authenticated, service_role;
    grant select, insert, delete on table limites.cotacao_janela to fn_limite_cotacao_dono;
    grant update (n) on table limites.cotacao_janela to fn_limite_cotacao_dono;
  end if;
end $bloco$;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='limites' and tablename='cotacao_janela' and policyname='lim_ler') then
    create policy lim_ler on limites.cotacao_janela for select to fn_limite_cotacao_dono using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname='limites' and tablename='cotacao_janela' and policyname='lim_inserir') then
    create policy lim_inserir on limites.cotacao_janela for insert to fn_limite_cotacao_dono
      with check (n = 1 and janela = limites.janela_atual());
  end if;
  if not exists (select 1 from pg_policies where schemaname='limites' and tablename='cotacao_janela' and policyname='lim_contar') then
    create policy lim_contar on limites.cotacao_janela for update to fn_limite_cotacao_dono
      using (janela = limites.janela_atual() or janela < limites.janela_atual() - interval '10 minutes')
      with check (janela = limites.janela_atual() and n >= 1);
  end if;
  if not exists (select 1 from pg_policies where schemaname='limites' and tablename='cotacao_janela' and policyname='lim_limpar') then
    create policy lim_limpar on limites.cotacao_janela for delete to fn_limite_cotacao_dono
      using (janela < limites.janela_atual() - interval '10 minutes');
  end if;
end $$;

do $bloco$
begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where p.proname = 'fn_limite_cotacao' and n.nspname = 'public') then
    execute 'create function public.fn_limite_cotacao(p_chave bytea, p_tipo text)
    returns jsonb
    language plpgsql
    volatile
    security definer
    set search_path = pg_catalog, pg_temp
    set statement_timeout = ''300ms''
    set lock_timeout = ''50ms''
    as $func$
declare
      v_limite int;
      v_janela timestamptz;
      v_n      int;
    begin
      v_limite := case p_tipo
                    when ''sessao''     then 30
                    when ''ip''         then 30
                    when ''sem_sessao'' then 10
                    when ''global''     then 300
                  end;
      if v_limite is null then
        raise exception using errcode = ''P0001'', message = ''fn_limite_cotacao: p_tipo fora da lista'';
      end if;
      if p_chave is null or octet_length(p_chave) <> 32 then
        raise exception using errcode = ''P0001'', message = ''fn_limite_cotacao: p_chave fora do formato'';
      end if;

      v_janela := limites.janela_atual();

      insert into limites.cotacao_janela as t (chave, janela, n)
      values (p_chave, v_janela, 1)
      on conflict (chave, janela) do update set n = t.n + 1
      returning t.n into v_n;

      delete from limites.cotacao_janela
       where ctid in (select j.ctid
                        from limites.cotacao_janela j
                       where j.janela < limites.janela_atual() - interval ''10 minutes''
                        limit 50
                          for update skip locked);

      return jsonb_build_object(''permitido'', v_n <= v_limite, ''n'', v_n, ''reinicia_em'', v_janela + interval ''1 minute'');
    end
    $func$';
  end if;
end $bloco$;

do $bloco$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where p.proname = 'fn_limite_cotacao' and n.nspname = 'public'
             and pg_get_userbyid(p.proowner) = current_user) then
    revoke all on function public.fn_limite_cotacao(bytea, text) from public, anon, authenticated;
    grant execute on function public.fn_limite_cotacao(bytea, text) to service_role;
  end if;
end $bloco$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Etapa B: tabelas de pedidos, itens, tentativas de pagamento e eventos de webhook
-- ---------------------------------------------------------------------------------------------------------------------

create table if not exists catalogo.pedidos (
  id                    uuid primary key default gen_random_uuid(),
  loja_id               uuid not null references catalogo.lojas(id),
  status                text not null default 'aguardando_pagamento'
                        check (status in ('aguardando_pagamento','pago','recusado','cancelado','expirado','estornado')),
  modalidade            text not null check (modalidade in ('ENTREGA','RETIRADA')),
  bairro_id             uuid references catalogo.bairros(id),
  cupom                 text,
  agendamento           timestamptz,
  cliente_nome          text not null check (length(trim(cliente_nome)) between 2 and 120),
  cliente_endereco      text,
  subtotal_centavos     bigint not null check (subtotal_centavos >= 0),
  desconto_centavos     bigint not null default 0 check (desconto_centavos >= 0),
  frete_centavos        bigint not null default 0 check (frete_centavos >= 0),
  desconto_frete_centavos bigint not null default 0 check (desconto_frete_centavos >= 0),
  taxa_servico_centavos bigint not null check (taxa_servico_centavos >= 0),
  total_centavos        bigint not null check (total_centavos >= 0),
  marketplace_fee_centavos bigint not null check (marketplace_fee_centavos = taxa_servico_centavos),
  versao_dados          text not null,
  external_reference    text not null unique,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create table if not exists catalogo.itens_pedido (
  id               uuid primary key default gen_random_uuid(),
  pedido_id        uuid not null references catalogo.pedidos(id) on delete cascade,
  indice           int not null check (indice >= 0),
  produto_id       text not null,
  quantidade       int not null check (quantidade between 1 and 20),
  selecoes         jsonb not null default '[]'::jsonb,
  unitario_centavos bigint not null check (unitario_centavos >= 0),
  total_centavos   bigint not null check (total_centavos >= 0),
  unique (pedido_id, indice)
);

create table if not exists catalogo.tentativas_pagamento (
  id                   uuid primary key default gen_random_uuid(),
  pedido_id            uuid not null references catalogo.pedidos(id) on delete cascade,
  provider             text not null default 'mercadopago' check (provider = 'mercadopago'),
  preference_id        text not null unique,
  preference_url       text not null,
  status               text not null default 'pendente'
                       check (status in ('pendente','pago','recusado','cancelado','expirado','estornado','em_analise')),
  provider_payment_id  text unique,
  external_reference   text not null,
  total_centavos       bigint not null check (total_centavos >= 0),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create table if not exists catalogo.eventos_pagamento (
  id          uuid primary key default gen_random_uuid(),
  evento_id   text not null unique,
  tentativa_id uuid references catalogo.tentativas_pagamento(id) on delete set null,
  tipo        text not null,
  payload     jsonb,
  recebido_em timestamptz not null default now(),
  processado_em timestamptz
);

alter table catalogo.pedidos enable row level security;
alter table catalogo.pedidos force row level security;
alter table catalogo.itens_pedido enable row level security;
alter table catalogo.itens_pedido force row level security;
alter table catalogo.tentativas_pagamento enable row level security;
alter table catalogo.tentativas_pagamento force row level security;
alter table catalogo.eventos_pagamento enable row level security;
alter table catalogo.eventos_pagamento force row level security;

revoke all on table catalogo.pedidos from public, anon, authenticated, service_role;
revoke all on table catalogo.itens_pedido from public, anon, authenticated, service_role;
revoke all on table catalogo.tentativas_pagamento from public, anon, authenticated, service_role;
revoke all on table catalogo.eventos_pagamento from public, anon, authenticated, service_role;

do $$
declare v_nome text; r pg_roles%rowtype;
begin
  foreach v_nome in array array['pedido_repositorio_dono', 'fn_pedido_repositorio_dono'] loop
    if not exists (select 1 from pg_roles where rolname = v_nome) then
      execute format('create role %I nologin noinherit nosuperuser nobypassrls nocreatedb nocreaterole noreplication password null connection limit -1', v_nome);
    end if;
    select * into r from pg_roles where rolname = v_nome;
    if r.rolcanlogin or r.rolsuper or r.rolbypassrls or r.rolcreatedb or r.rolcreaterole or r.rolreplication or r.rolinherit then
      raise exception '% ficou com atributo proibido', v_nome;
    end if;
  end loop;
end $$;

revoke create on schema catalogo from pedido_repositorio_dono, fn_pedido_repositorio_dono;

grant select, insert, update, delete on table catalogo.pedidos to pedido_repositorio_dono;
grant select, insert, update, delete on table catalogo.itens_pedido to pedido_repositorio_dono;
grant select, insert, update, delete on table catalogo.tentativas_pagamento to pedido_repositorio_dono;
grant select, insert, update, delete on table catalogo.eventos_pagamento to pedido_repositorio_dono;

grant usage on schema catalogo to fn_pedido_repositorio_dono;
grant select on all tables in schema catalogo to fn_pedido_repositorio_dono;

create function catalogo.criar_pedido(
  p_loja_id uuid,
  p_modalidade text,
  p_bairro_id uuid,
  p_cupom text,
  p_agendamento timestamptz,
  p_cliente_nome text,
  p_cliente_endereco text,
  p_subtotal_centavos bigint,
  p_desconto_centavos bigint,
  p_frete_centavos bigint,
  p_desconto_frete_centavos bigint,
  p_taxa_servico_centavos bigint,
  p_total_centavos bigint,
  p_marketplace_fee_centavos bigint,
  p_versao_dados text,
  p_external_reference text,
  p_itens jsonb
) returns uuid
language plpgsql
volatile
security definer
set search_path = pg_catalog, catalogo, public, pg_temp
as $$
declare
  v_pedido_id uuid;
begin
  insert into catalogo.pedidos (
    loja_id, status, modalidade, bairro_id, cupom, agendamento,
    cliente_nome, cliente_endereco,
    subtotal_centavos, desconto_centavos, frete_centavos, desconto_frete_centavos,
    taxa_servico_centavos, total_centavos, marketplace_fee_centavos,
    versao_dados, external_reference
  ) values (
    p_loja_id, 'aguardando_pagamento', p_modalidade, p_bairro_id, p_cupom, p_agendamento,
    p_cliente_nome, p_cliente_endereco,
    p_subtotal_centavos, p_desconto_centavos, p_frete_centavos, p_desconto_frete_centavos,
    p_taxa_servico_centavos, p_total_centavos, p_marketplace_fee_centavos,
    p_versao_dados, p_external_reference
  ) returning id into v_pedido_id;

  insert into catalogo.itens_pedido (pedido_id, indice, produto_id, quantidade, selecoes, unitario_centavos, total_centavos)
    select v_pedido_id,
           (item ->> 'indice')::int,
           item ->> 'produto_id',
           (item ->> 'quantidade')::int,
           coalesce(item -> 'selecoes', '[]'::jsonb),
           (item ->> 'unitario_centavos')::bigint,
           (item ->> 'total_centavos')::bigint
    from jsonb_array_elements(p_itens) item;

  return v_pedido_id;
end $$;

create function catalogo.registrar_tentativa_pagamento(
  p_pedido_id uuid,
  p_preference_id text,
  p_preference_url text,
  p_total_centavos bigint,
  p_external_reference text
) returns uuid
language plpgsql
volatile
security definer
set search_path = pg_catalog, catalogo, public, pg_temp
as $$
declare
  v_tentativa_id uuid;
begin
  insert into catalogo.tentativas_pagamento (
    pedido_id, provider, preference_id, preference_url, status,
    provider_payment_id, external_reference, total_centavos
  ) values (
    p_pedido_id, 'mercadopago', p_preference_id, p_preference_url, 'pendente',
    null, p_external_reference, p_total_centavos
  ) returning id into v_tentativa_id;

  return v_tentativa_id;
end $$;

create function catalogo.registrar_evento_pagamento(
  p_evento_id text,
  p_tentativa_id uuid,
  p_tipo text,
  p_payload jsonb
) returns boolean
language plpgsql
volatile
security definer
set search_path = pg_catalog, catalogo, public, pg_temp
as $$
begin
  if exists (select 1 from catalogo.eventos_pagamento where evento_id = p_evento_id) then
    return false;
  end if;
  insert into catalogo.eventos_pagamento (evento_id, tentativa_id, tipo, payload)
  values (p_evento_id, p_tentativa_id, p_tipo, p_payload);
  return true;
end $$;

create function catalogo.atualizar_status_pagamento(
  p_tentativa_id uuid,
  p_status text,
  p_provider_payment_id text
) returns void
language plpgsql
volatile
security definer
set search_path = pg_catalog, catalogo, public, pg_temp
as $$
begin
  update catalogo.tentativas_pagamento
     set status = p_status,
         provider_payment_id = coalesce(p_provider_payment_id, provider_payment_id),
         updated_at = now()
   where id = p_tentativa_id;
end $$;

do $bloco$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where p.proname = 'criar_pedido' and n.nspname = 'catalogo'
             and pg_get_userbyid(p.proowner) = current_user) then
    revoke all on function catalogo.criar_pedido(uuid, text, uuid, text, timestamptz, text, text, bigint, bigint, bigint, bigint, bigint, bigint, bigint, text, text, jsonb) from public, anon, authenticated;
    grant execute on function catalogo.criar_pedido(uuid, text, uuid, text, timestamptz, text, text, bigint, bigint, bigint, bigint, bigint, bigint, bigint, text, text, jsonb) to service_role;
  end if;
end $bloco$;

do $bloco$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where p.proname = 'registrar_tentativa_pagamento' and n.nspname = 'catalogo'
             and pg_get_userbyid(p.proowner) = current_user) then
    revoke all on function catalogo.registrar_tentativa_pagamento(uuid, text, text, bigint, text) from public, anon, authenticated;
    grant execute on function catalogo.registrar_tentativa_pagamento(uuid, text, text, bigint, text) to service_role;
  end if;
end $bloco$;

do $bloco$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where p.proname = 'registrar_evento_pagamento' and n.nspname = 'catalogo'
             and pg_get_userbyid(p.proowner) = current_user) then
    revoke all on function catalogo.registrar_evento_pagamento(text, uuid, text, jsonb) from public, anon, authenticated;
    grant execute on function catalogo.registrar_evento_pagamento(text, uuid, text, jsonb) to service_role;
  end if;
end $bloco$;

do $bloco$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where p.proname = 'atualizar_status_pagamento' and n.nspname = 'catalogo'
             and pg_get_userbyid(p.proowner) = current_user) then
    revoke all on function catalogo.atualizar_status_pagamento(uuid, text, text) from public, anon, authenticated;
    grant execute on function catalogo.atualizar_status_pagamento(uuid, text, text) to service_role;
  end if;
end $bloco$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Validação da taxa de serviço (R$ 0,99) e da cotação na homologação
-- ---------------------------------------------------------------------------------------------------------------------

do $$
declare
  v_taxa numeric(10,2);
  v_cot jsonb;
begin
  select taxa_servico into v_taxa from catalogo.lojas where codigo = 'CP-MATRIZ';
  if v_taxa is null then
    raise exception 'VALIDACAO FALHOU: taxa_servico da loja CP-MATRIZ está nula';
  end if;
  if round(v_taxa * 100)::bigint <> 99 then
    raise exception 'VALIDACAO FALHOU: taxa_servico da loja CP-MATRIZ é %, esperado 0,99 (99 centavos)', v_taxa;
  end if;
  raise notice 'VALIDACAO: taxa_servico da loja CP-MATRIZ = 0,99 (99 centavos) OK';

  select public.fn_cotar_pedido_web('[]'::jsonb, 'ENTREGA', null, null, null) into v_cot;
  if not (v_cot ->> 'ok')::boolean then
    raise notice 'VALIDACAO: fn_cotar_pedido_web (itens vazios) recusou com % (esperado: ENTRADA_INVALIDA)', v_cot ->> 'codigo';
  else
    raise notice 'VALIDACAO: fn_cotar_pedido_web respondeu ok (inesperado para itens vazios)';
  end if;
end $$;
