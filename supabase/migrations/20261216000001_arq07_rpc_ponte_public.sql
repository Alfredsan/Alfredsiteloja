-- =====================================================================================================================
-- ARQ-07 Etapa B — funções ponte em public para PostgREST + ajustes de lacunas
--
-- O schema catalogo NAO e exposto pelo PostgREST na homologacao (apenas public e graphql_public).
-- Estas funcoes-ponte em public delegam para as funcoes SECURITY DEFINER de catalogo, mantendo
-- as tabelas fora da camada publica. EXECUTE concedido apenas a service_role.
--
-- Ajustes de lacunas apontadas pelo Preview:
-- 1. atualizar_status_pagamento agora tambem atualiza o status do pedido vinculado.
-- 2. Nova funcao ler_pedido_por_external_reference (leitura por external_reference).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Ajuste: atualizar_status_pagamento atualiza tambem o status do pedido
-- ---------------------------------------------------------------------------------------------------------------------

create or replace function catalogo.atualizar_status_pagamento(
  p_tentativa_id uuid,
  p_status text,
  p_provider_payment_id text
) returns void
language plpgsql
volatile
security definer
set search_path = pg_catalog, catalogo, public, pg_temp
as $$
declare
  v_pedido_id uuid;
begin
  update catalogo.tentativas_pagamento
     set status = p_status,
         provider_payment_id = coalesce(p_provider_payment_id, provider_payment_id),
         updated_at = now()
   where id = p_tentativa_id
   returning pedido_id into v_pedido_id;

  if v_pedido_id is not null then
    update catalogo.pedidos
       set status = case p_status
                      when 'pago'      then 'pago'
                      when 'recusado'  then 'recusado'
                      when 'cancelado' then 'cancelado'
                      when 'expirado'  then 'expirado'
                      when 'estornado' then 'estornado'
                      else status
                    end,
       updated_at = now()
     where id = v_pedido_id;
  end if;
end $$;

revoke all on function catalogo.atualizar_status_pagamento(uuid, text, text) from public, anon, authenticated;
grant execute on function catalogo.atualizar_status_pagamento(uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Leitura de pedido por external_reference (catalogo)
-- ---------------------------------------------------------------------------------------------------------------------

create or replace function catalogo.ler_pedido_por_external_reference(
  p_external_reference text
) returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, catalogo, public, pg_temp
as $$
declare
  v_pedido jsonb;
  v_itens jsonb;
begin
  select jsonb_build_object(
    'id', id, 'status', status, 'modalidade', modalidade,
    'subtotal_centavos', subtotal_centavos, 'desconto_centavos', desconto_centavos,
    'frete_centavos', frete_centavos, 'desconto_frete_centavos', desconto_frete_centavos,
    'taxa_servico_centavos', taxa_servico_centavos, 'total_centavos', total_centavos,
    'marketplace_fee_centavos', marketplace_fee_centavos,
    'cliente_nome', cliente_nome, 'cliente_endereco', cliente_endereco,
    'external_reference', external_reference, 'created_at', created_at
  ) into v_pedido
  from catalogo.pedidos
  where external_reference = p_external_reference;

  if v_pedido is null then
    return '[]'::jsonb;
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'indice', indice, 'produto_id', produto_id, 'quantidade', quantidade,
      'selecoes', selecoes, 'unitario_centavos', unitario_centavos, 'total_centavos', total_centavos
    )
  ), '[]'::jsonb) into v_itens
  from catalogo.itens_pedido
  where pedido_id = (v_pedido ->> 'id')::uuid;

  return jsonb_build_object('pedido', v_pedido, 'itens', v_itens);
end $$;

revoke all on function catalogo.ler_pedido_por_external_reference(text) from public, anon, authenticated;
grant execute on function catalogo.ler_pedido_por_external_reference(text) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Funcoes ponte em public (expostas pelo PostgREST) -> delegam para catalogo
-- ---------------------------------------------------------------------------------------------------------------------

create or replace function public.criar_pedido(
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
begin
  return catalogo.criar_pedido(
    p_loja_id, p_modalidade, p_bairro_id, p_cupom, p_agendamento,
    p_cliente_nome, p_cliente_endereco, p_subtotal_centavos, p_desconto_centavos,
    p_frete_centavos, p_desconto_frete_centavos, p_taxa_servico_centavos,
    p_total_centavos, p_marketplace_fee_centavos, p_versao_dados,
    p_external_reference, p_itens
  );
end $$;

revoke all on function public.criar_pedido(uuid, text, uuid, text, timestamptz, text, text, bigint, bigint, bigint, bigint, bigint, bigint, bigint, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.criar_pedido(uuid, text, uuid, text, timestamptz, text, text, bigint, bigint, bigint, bigint, bigint, bigint, bigint, text, text, jsonb) to service_role;

create or replace function public.registrar_tentativa_pagamento(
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
begin
  return catalogo.registrar_tentativa_pagamento(
    p_pedido_id, p_preference_id, p_preference_url, p_total_centavos, p_external_reference
  );
end $$;

revoke all on function public.registrar_tentativa_pagamento(uuid, text, text, bigint, text) from public, anon, authenticated;
grant execute on function public.registrar_tentativa_pagamento(uuid, text, text, bigint, text) to service_role;

create or replace function public.registrar_evento_pagamento(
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
  return catalogo.registrar_evento_pagamento(
    p_evento_id, p_tentativa_id, p_tipo, p_payload
  );
end $$;

revoke all on function public.registrar_evento_pagamento(text, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.registrar_evento_pagamento(text, uuid, text, jsonb) to service_role;

create or replace function public.atualizar_status_pagamento(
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
  perform catalogo.atualizar_status_pagamento(
    p_tentativa_id, p_status, p_provider_payment_id
  );
end $$;

revoke all on function public.atualizar_status_pagamento(uuid, text, text) from public, anon, authenticated;
grant execute on function public.atualizar_status_pagamento(uuid, text, text) to service_role;

create or replace function public.ler_pedido_por_external_reference(
  p_external_reference text
) returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, catalogo, public, pg_temp
as $$
begin
  return catalogo.ler_pedido_por_external_reference(p_external_reference);
end $$;

revoke all on function public.ler_pedido_por_external_reference(text) from public, anon, authenticated;
grant execute on function public.ler_pedido_por_external_reference(text) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Validacao: funcoes ponte existem e respondem (via SQL direto, como postgres)
-- ---------------------------------------------------------------------------------------------------------------------

do $$
declare
  v_ok boolean;
  v_pedido jsonb;
begin
  select public.ler_pedido_por_external_reference('ref-inexistente-teste') into v_pedido;
  if v_pedido = '[]'::jsonb then
    raise notice 'VALIDACAO: public.ler_pedido_por_external_reference(ref inexistente) -> [] OK';
  else
    raise exception 'VALIDACAO FALHOU: esperado [], obteve %', v_pedido;
  end if;

  select exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where p.proname = 'criar_pedido' and n.nspname = 'public'
  ) into v_ok;
  if not v_ok then raise exception 'VALIDACAO FALHOU: public.criar_pedido nao existe'; end if;
  raise notice 'VALIDACAO: public.criar_pedido existe OK';

  select exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where p.proname = 'atualizar_status_pagamento' and n.nspname = 'public'
  ) into v_ok;
  if not v_ok then raise exception 'VALIDACAO FALHOU: public.atualizar_status_pagamento nao existe'; end if;
  raise notice 'VALIDACAO: public.atualizar_status_pagamento existe OK';

  select exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where p.proname = 'ler_pedido_por_external_reference' and n.nspname = 'public'
  ) into v_ok;
  if not v_ok then raise exception 'VALIDACAO FALHOU: public.ler_pedido_por_external_reference nao existe'; end if;
  raise notice 'VALIDACAO: public.ler_pedido_por_external_reference existe OK';
end $$;
