-- =====================================================================================================================
-- ONDA-ACL-01 (parecer GOV-01 de 19/12 sobre a 20261215090001): dono dedicado das funções da Etapa B e das pontes, e
-- leitura restrita no catalogo.
--
-- Antes: as 5 funções do catalogo (criar_pedido, registrar_tentativa_pagamento, registrar_evento_pagamento,
-- atualizar_status_pagamento, ler_pedido_por_external_reference) e as 5 pontes do public com o mesmo nome são
-- SECURITY DEFINER e pertencem a quem rodou a migration (postgres); o papel fn_pedido_repositorio_dono (sem login) tem
-- SELECT em TODAS as tabelas do catalogo e não é dono de nada.
--
-- Depois:
--   1. fn_pedido_repositorio_dono deixa de ler o catalogo inteiro e passa a ter só as colunas que as 10 funções usam,
--      nas 4 tabelas da Etapa B (pedidos, itens_pedido, tentativas_pagamento, eventos_pagamento), mais id e codigo de
--      catalogo.lojas, que as políticas usam para limitar os pedidos à loja CP-MATRIZ. Nenhum DELETE.
--   2. Políticas de RLS só para esse papel, só nos comandos usados e nunca using(true) (a RLS continua FORÇADA nas 4
--      tabelas): pedidos só da loja CP-MATRIZ (mesmo critério das políticas *_cotacao_web da 20261215090001); itens e
--      tentativas só de pedido visível; eventos só de tentativa visível ou sem tentativa.
--   3. As 10 funções passam a pertencer a fn_pedido_repositorio_dono. A ACL de EXECUTE não muda: só o service_role
--      (nem PUBLIC, nem anon, nem authenticated). Definição e search_path das funções não mudam.
--
-- Não reescreve migration já aplicada. Não muda tabela, coluna, regra de negócio nem o que o service_role pode chamar.
-- O CREATE nos schemas é dado ao papel só durante a troca de dono e tirado logo depois (padrão da 200007 e da 200008).
-- Só depois de fechada a DRIFT-HOM-01 e com OK do Alfredo. Teste: supabase/tests/onda_acl_01_test.sql (local).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 0. Pré-condições: o papel existe sem atributo de poder e as 10 funções existem (sem sobrecarga)
-- ---------------------------------------------------------------------------------------------------------------------
do $$
declare r pg_roles%rowtype; v_falta text;
begin
  select * into r from pg_roles where rolname = 'fn_pedido_repositorio_dono';
  if not found then
    raise exception 'ONDA-ACL-01: o papel fn_pedido_repositorio_dono não existe (falta a 20261215090001)';
  end if;
  if r.rolcanlogin or r.rolsuper or r.rolbypassrls or r.rolcreatedb or r.rolcreaterole or r.rolreplication or r.rolinherit then
    raise exception 'ONDA-ACL-01: fn_pedido_repositorio_dono tem atributo proibido';
  end if;
  select string_agg(f, ', ') into v_falta
    from unnest(array[
      'catalogo.criar_pedido(uuid,text,uuid,text,timestamptz,text,text,bigint,bigint,bigint,bigint,bigint,bigint,bigint,text,text,jsonb)',
      'catalogo.registrar_tentativa_pagamento(uuid,text,text,bigint,text)',
      'catalogo.registrar_evento_pagamento(text,uuid,text,jsonb)',
      'catalogo.atualizar_status_pagamento(uuid,text,text)',
      'catalogo.ler_pedido_por_external_reference(text)',
      'public.criar_pedido(uuid,text,uuid,text,timestamptz,text,text,bigint,bigint,bigint,bigint,bigint,bigint,bigint,text,text,jsonb)',
      'public.registrar_tentativa_pagamento(uuid,text,text,bigint,text)',
      'public.registrar_evento_pagamento(text,uuid,text,jsonb)',
      'public.atualizar_status_pagamento(uuid,text,text)',
      'public.ler_pedido_por_external_reference(text)']) f
   where to_regprocedure(f) is null;
  if v_falta is not null then
    raise exception 'ONDA-ACL-01: faltam funções: %', v_falta;
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Fim da leitura ampla: tira o SELECT de todas as tabelas do catalogo (inclusive o de coluna, se houver)
-- ---------------------------------------------------------------------------------------------------------------------
revoke all on all tables in schema catalogo from fn_pedido_repositorio_dono;

do $$
declare v_tab text; v_col text;
begin
  for v_tab, v_col in
    select c.relname, a.attname
      from pg_class c
      join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
     where c.relnamespace = 'catalogo'::regnamespace and a.attacl is not null
       and exists (select 1 from aclexplode(a.attacl) x where x.grantee = 'fn_pedido_repositorio_dono'::regrole)
  loop
    execute format('revoke all (%I) on catalogo.%I from fn_pedido_repositorio_dono', v_col, v_tab);
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Só as colunas que as funções usam (USAGE no catalogo já vem da 20261215090001)
-- ---------------------------------------------------------------------------------------------------------------------
-- criar_pedido (insere e devolve o id) e ler_pedido_por_external_reference (lê); atualizar_status_pagamento (status)
grant insert (loja_id, status, modalidade, bairro_id, cupom, agendamento, cliente_nome, cliente_endereco,
              subtotal_centavos, desconto_centavos, frete_centavos, desconto_frete_centavos, taxa_servico_centavos,
              total_centavos, marketplace_fee_centavos, versao_dados, external_reference)
  on catalogo.pedidos to fn_pedido_repositorio_dono;
grant select (id, loja_id, status, modalidade, subtotal_centavos, desconto_centavos, frete_centavos, desconto_frete_centavos,
              taxa_servico_centavos, total_centavos, marketplace_fee_centavos, cliente_nome, cliente_endereco,
              external_reference, created_at)
  on catalogo.pedidos to fn_pedido_repositorio_dono;
grant update (status, updated_at) on catalogo.pedidos to fn_pedido_repositorio_dono;

-- criar_pedido (insere) e ler_pedido_por_external_reference (lê)
grant insert (pedido_id, indice, produto_id, quantidade, selecoes, unitario_centavos, total_centavos)
  on catalogo.itens_pedido to fn_pedido_repositorio_dono;
grant select (pedido_id, indice, produto_id, quantidade, selecoes, unitario_centavos, total_centavos)
  on catalogo.itens_pedido to fn_pedido_repositorio_dono;

-- registrar_tentativa_pagamento (insere e devolve o id) e atualizar_status_pagamento (atualiza e devolve o pedido)
grant insert (pedido_id, provider, preference_id, preference_url, status, provider_payment_id, external_reference,
              total_centavos)
  on catalogo.tentativas_pagamento to fn_pedido_repositorio_dono;
grant select (id, pedido_id, provider_payment_id) on catalogo.tentativas_pagamento to fn_pedido_repositorio_dono;
grant update (status, provider_payment_id, updated_at) on catalogo.tentativas_pagamento to fn_pedido_repositorio_dono;

-- registrar_evento_pagamento (confere se o evento já existe e insere); tentativa_id é lido pela política
grant insert (evento_id, tentativa_id, tipo, payload) on catalogo.eventos_pagamento to fn_pedido_repositorio_dono;
grant select (evento_id, tentativa_id) on catalogo.eventos_pagamento to fn_pedido_repositorio_dono;

-- só para as políticas: achar a loja CP-MATRIZ (uma linha, duas colunas)
grant select (id, codigo) on catalogo.lojas to fn_pedido_repositorio_dono;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. RLS (forçada desde a 20261215090001): políticas só para o papel dono, só nos comandos usados, nenhuma de DELETE e
--    nenhuma using(true) (invariante do catalogo, conferida pelo arq07_fatia_a_test.sql). A função continua sendo o
--    portão (só o service_role a executa); a política limita as linhas à loja do MVP.
-- ---------------------------------------------------------------------------------------------------------------------
do $$
declare v_tab text; v_cmd text; v_filtro text; v_nome text;
begin
  if not exists (select 1 from pg_policies where schemaname = 'catalogo' and tablename = 'lojas' and policyname = 'lojas_repositorio_select') then
    create policy lojas_repositorio_select on catalogo.lojas as permissive for select to fn_pedido_repositorio_dono
      using (codigo = 'CP-MATRIZ');
  end if;
  for v_tab, v_cmd, v_filtro in values
    ('pedidos', 'select', $f$loja_id in (select l.id from catalogo.lojas l where l.codigo = 'CP-MATRIZ')$f$),
    ('pedidos', 'insert', $f$loja_id in (select l.id from catalogo.lojas l where l.codigo = 'CP-MATRIZ')$f$),
    ('pedidos', 'update', $f$loja_id in (select l.id from catalogo.lojas l where l.codigo = 'CP-MATRIZ')$f$),
    ('itens_pedido', 'select', $f$pedido_id in (select p.id from catalogo.pedidos p)$f$),
    ('itens_pedido', 'insert', $f$pedido_id in (select p.id from catalogo.pedidos p)$f$),
    ('tentativas_pagamento', 'select', $f$pedido_id in (select p.id from catalogo.pedidos p)$f$),
    ('tentativas_pagamento', 'insert', $f$pedido_id in (select p.id from catalogo.pedidos p)$f$),
    ('tentativas_pagamento', 'update', $f$pedido_id in (select p.id from catalogo.pedidos p)$f$),
    ('eventos_pagamento', 'select', $f$tentativa_id is null or tentativa_id in (select t.id from catalogo.tentativas_pagamento t)$f$),
    ('eventos_pagamento', 'insert', $f$tentativa_id is null or tentativa_id in (select t.id from catalogo.tentativas_pagamento t)$f$)
  loop
    v_nome := v_tab || '_repositorio_' || v_cmd;
    if not exists (select 1 from pg_policies where schemaname = 'catalogo' and tablename = v_tab and policyname = v_nome) then
      execute format('create policy %I on catalogo.%I as permissive for %s to fn_pedido_repositorio_dono %s',
                     v_nome, v_tab, v_cmd,
                     case v_cmd when 'select' then format('using (%s)', v_filtro)
                                when 'insert' then format('with check (%s)', v_filtro)
                                else format('using (%s) with check (%s)', v_filtro, v_filtro) end);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Troca de dono das 10 funções. A ACL (EXECUTE só para o service_role) vai junto com o dono.
-- ---------------------------------------------------------------------------------------------------------------------
grant fn_pedido_repositorio_dono to current_user;
grant create on schema catalogo, public to fn_pedido_repositorio_dono;
alter function catalogo.criar_pedido(uuid, text, uuid, text, timestamptz, text, text, bigint, bigint, bigint, bigint, bigint, bigint, bigint, text, text, jsonb) owner to fn_pedido_repositorio_dono;
alter function catalogo.registrar_tentativa_pagamento(uuid, text, text, bigint, text) owner to fn_pedido_repositorio_dono;
alter function catalogo.registrar_evento_pagamento(text, uuid, text, jsonb) owner to fn_pedido_repositorio_dono;
alter function catalogo.atualizar_status_pagamento(uuid, text, text) owner to fn_pedido_repositorio_dono;
alter function catalogo.ler_pedido_por_external_reference(text) owner to fn_pedido_repositorio_dono;
alter function public.criar_pedido(uuid, text, uuid, text, timestamptz, text, text, bigint, bigint, bigint, bigint, bigint, bigint, bigint, text, text, jsonb) owner to fn_pedido_repositorio_dono;
alter function public.registrar_tentativa_pagamento(uuid, text, text, bigint, text) owner to fn_pedido_repositorio_dono;
alter function public.registrar_evento_pagamento(text, uuid, text, jsonb) owner to fn_pedido_repositorio_dono;
alter function public.atualizar_status_pagamento(uuid, text, text) owner to fn_pedido_repositorio_dono;
alter function public.ler_pedido_por_external_reference(text) owner to fn_pedido_repositorio_dono;
revoke create on schema catalogo, public from fn_pedido_repositorio_dono;
revoke fn_pedido_repositorio_dono from current_user;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. Validação: dono, ACL, CREATE tirado, nada de leitura fora das 4 tabelas
-- ---------------------------------------------------------------------------------------------------------------------
do $$
declare v_ruim text;
begin
  select string_agg(p.oid::regprocedure::text, ', ') into v_ruim
    from pg_proc p
   where p.pronamespace in ('catalogo'::regnamespace, 'public'::regnamespace)
     and p.proname in ('criar_pedido', 'registrar_tentativa_pagamento', 'registrar_evento_pagamento',
                       'atualizar_status_pagamento', 'ler_pedido_por_external_reference')
     and pg_get_userbyid(p.proowner) <> 'fn_pedido_repositorio_dono';
  if v_ruim is not null then
    raise exception 'ONDA-ACL-01: funções sem o dono dedicado: %', v_ruim;
  end if;

  select string_agg(p.oid::regprocedure::text, ', ') into v_ruim
    from pg_proc p
   where p.pronamespace in ('catalogo'::regnamespace, 'public'::regnamespace)
     and p.proname in ('criar_pedido', 'registrar_tentativa_pagamento', 'registrar_evento_pagamento',
                       'atualizar_status_pagamento', 'ler_pedido_por_external_reference')
     and (has_function_privilege('anon', p.oid, 'EXECUTE') or has_function_privilege('authenticated', p.oid, 'EXECUTE')
          or not has_function_privilege('service_role', p.oid, 'EXECUTE')
          or exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0));
  if v_ruim is not null then
    raise exception 'ONDA-ACL-01: ACL de EXECUTE fora do esperado em: %', v_ruim;
  end if;

  if has_schema_privilege('fn_pedido_repositorio_dono', 'catalogo', 'CREATE')
     or has_schema_privilege('fn_pedido_repositorio_dono', 'public', 'CREATE') then
    raise exception 'ONDA-ACL-01: o CREATE temporário não foi tirado de fn_pedido_repositorio_dono';
  end if;

  select string_agg(c.relname, ', ') into v_ruim
    from pg_class c
   where c.relnamespace = 'catalogo'::regnamespace and c.relkind in ('r', 'v', 'm', 'p', 'f')
     and c.relname not in ('pedidos', 'itens_pedido', 'tentativas_pagamento', 'eventos_pagamento', 'lojas')
     and has_any_column_privilege('fn_pedido_repositorio_dono', c.oid, 'SELECT, INSERT, UPDATE, REFERENCES');
  if v_ruim is not null then
    raise exception 'ONDA-ACL-01: fn_pedido_repositorio_dono ainda alcança: %', v_ruim;
  end if;
  if exists (select 1 from pg_policies where schemaname = 'catalogo' and (qual = 'true' or with_check = 'true')) then
    raise exception 'ONDA-ACL-01: política using(true) no catalogo';
  end if;
  raise notice 'VALIDACAO ONDA-ACL-01: dono dedicado nas 10 funções, ACL só service_role, leitura restrita às 4 tabelas (e id, codigo de lojas) OK';
end $$;
