-- =====================================================================================================================
-- REVERSÃO da ONDA-ACL-01 (20261221120001): NÃO é migration. Fica fora de supabase/migrations de propósito, para nenhum
-- push a enxergar. Só se usa se a janela precisar voltar atrás, com OK próprio do Alfredo, e executada pelo Alfredo.
--
-- Devolve o estado que a 20261215090001 e a 20261216000001 deixaram:
--   1. as 10 funções voltam ao dono anterior (postgres, quem roda este arquivo); a ACL de EXECUTE continua só com o
--      service_role; definição e search_path não mudam;
--   2. saem as 11 políticas *_repositorio_* (a RLS continua ligada e forçada);
--   3. fn_pedido_repositorio_dono perde os privilégios de coluna e volta a ter SELECT nas tabelas do catalogo.
-- Não mexe em dado, tabela, coluna nem no histórico de migrations.
--
-- É a BASE ensaiada, não o comando: na homologação, a volta é migration compensatória, com versão nova e PR próprio, pelo
-- wrapper (hash, TLS e OK separado). A versão original continua registrada como aplicada, e a nova a desfaz: sem "repair" e
-- sem psql com COMMIT.
--
-- Volta também o problema que a migration corrige (leitura ampla do papel): é recuperação, não estado de destino.
-- Recusa rodar se a migration não estiver aplicada ou se o papel for dono de função fora das 10 (PR B aplicado: reverter
-- o PR B primeiro). Recusa também se as tabelas e views do catalogo não forem exatamente as 29 esperadas, em nome e em tipo:
-- o passo 3 devolve SELECT em TODAS elas, e uma que entrou depois não pode ir junto. A migration compensatória leva esta
-- guarda, com a lista revista no PR dela. Rodar em UMA transação (no ensaio, psql -1). Ensaio local:
-- scripts/banco-local/testar-reversao-acl01.sh (o retrato depois é igual ao de antes da migration).
-- =====================================================================================================================
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- 0. Pré-condições
do $$
declare v_dono int; v_fora text;
begin
  if current_user <> 'postgres' then
    raise exception 'REVERSÃO ONDA-ACL-01: rodar como postgres (o dono anterior), não como %', current_user;
  end if;
  select count(*) filter (where p.pronamespace in ('catalogo'::regnamespace, 'public'::regnamespace) and p.proname in
           ('criar_pedido', 'registrar_tentativa_pagamento', 'registrar_evento_pagamento', 'atualizar_status_pagamento',
            'ler_pedido_por_external_reference')),
         string_agg(p.oid::regprocedure::text, ', ') filter (where not (p.pronamespace in ('catalogo'::regnamespace, 'public'::regnamespace)
           and p.proname in ('criar_pedido', 'registrar_tentativa_pagamento', 'registrar_evento_pagamento',
                             'atualizar_status_pagamento', 'ler_pedido_por_external_reference')))
    into v_dono, v_fora
    from pg_proc p where p.proowner = 'fn_pedido_repositorio_dono'::regrole;
  if v_fora is not null then
    raise exception 'REVERSÃO ONDA-ACL-01: fn_pedido_repositorio_dono é dono de função fora das 10: %. Reverter antes o que veio depois', v_fora;
  end if;
  if v_dono <> 10 then
    raise exception 'REVERSÃO ONDA-ACL-01: a migration não está aplicada (o papel é dono de % das 10 funções)', v_dono;
  end if;
end $$;

-- 0b. O conjunto exato que o "on all tables" do passo 3 alcança: 28 tabelas (r) e 1 view (v), por nome E tipo
do $$
declare v_dif text;
begin
  with esperado(nome, tipo) as (
    select unnest(array['bairros', 'canais', 'categorias', 'combo_itens', 'combos', 'cupons', 'eventos_pagamento', 'ficha_base',
                        'ficha_produto', 'fornecedores', 'grupos_opcoes', 'horarios', 'insumos', 'inventario_inicial', 'itens_pedido',
                        'limites_sabores', 'lojas', 'mapeamento_legado', 'membros_loja', 'movimentos_estoque', 'opcoes',
                        'parametros_custo', 'pedidos', 'precos_produto_canal', 'produtos', 'receitas_producao',
                        'tentativas_pagamento', 'variacoes']), 'r'
    union all select 'vw_saldo_estoque', 'v'
  ), atual(nome, tipo) as (
    select c.relname::text, c.relkind::text from pg_class c
     where c.relnamespace = 'catalogo'::regnamespace and c.relkind in ('r', 'v', 'm', 'p', 'f')
  ), dif(ordem, lado, item) as (
    select 1, 'a mais', format('%s (%s)', nome, tipo) from (table atual except table esperado) x
    union all
    select 2, 'a menos', format('%s (%s)', nome, tipo) from (table esperado except table atual) y
  )
  select string_agg(l.txt, '; ' order by l.ordem) into v_dif
    from (select ordem, lado || ': ' || string_agg(item, ', ' order by item) as txt from dif group by ordem, lado) l;
  if v_dif is not null then
    raise exception 'REVERSÃO ONDA-ACL-01: o catalogo não tem exatamente as 29 tabelas e views esperadas. %', v_dif;
  end if;
end $$;

-- 1. Dono das 10 funções
grant fn_pedido_repositorio_dono to current_user;
alter function catalogo.criar_pedido(uuid, text, uuid, text, timestamptz, text, text, bigint, bigint, bigint, bigint, bigint, bigint, bigint, text, text, jsonb) owner to postgres;
alter function catalogo.registrar_tentativa_pagamento(uuid, text, text, bigint, text) owner to postgres;
alter function catalogo.registrar_evento_pagamento(text, uuid, text, jsonb) owner to postgres;
alter function catalogo.atualizar_status_pagamento(uuid, text, text) owner to postgres;
alter function catalogo.ler_pedido_por_external_reference(text) owner to postgres;
alter function public.criar_pedido(uuid, text, uuid, text, timestamptz, text, text, bigint, bigint, bigint, bigint, bigint, bigint, bigint, text, text, jsonb) owner to postgres;
alter function public.registrar_tentativa_pagamento(uuid, text, text, bigint, text) owner to postgres;
alter function public.registrar_evento_pagamento(text, uuid, text, jsonb) owner to postgres;
alter function public.atualizar_status_pagamento(uuid, text, text) owner to postgres;
alter function public.ler_pedido_por_external_reference(text) owner to postgres;
revoke fn_pedido_repositorio_dono from current_user;

-- 2. Políticas da migration
drop policy lojas_repositorio_select on catalogo.lojas;
drop policy pedidos_repositorio_select on catalogo.pedidos;
drop policy pedidos_repositorio_insert on catalogo.pedidos;
drop policy pedidos_repositorio_update on catalogo.pedidos;
drop policy itens_pedido_repositorio_select on catalogo.itens_pedido;
drop policy itens_pedido_repositorio_insert on catalogo.itens_pedido;
drop policy tentativas_pagamento_repositorio_select on catalogo.tentativas_pagamento;
drop policy tentativas_pagamento_repositorio_insert on catalogo.tentativas_pagamento;
drop policy tentativas_pagamento_repositorio_update on catalogo.tentativas_pagamento;
drop policy eventos_pagamento_repositorio_select on catalogo.eventos_pagamento;
drop policy eventos_pagamento_repositorio_insert on catalogo.eventos_pagamento;

-- 3. Privilégios do papel: tira os de coluna (o REVOKE da tabela leva junto) e devolve o SELECT da 20261215090001
revoke all on all tables in schema catalogo from fn_pedido_repositorio_dono;
grant select on all tables in schema catalogo to fn_pedido_repositorio_dono;

-- 4. Validação: qualquer diferença desfaz tudo
do $$
declare v_ruim text;
begin
  select string_agg(p.oid::regprocedure::text, ', ') into v_ruim
    from pg_proc p
   where p.pronamespace in ('catalogo'::regnamespace, 'public'::regnamespace)
     and p.proname in ('criar_pedido', 'registrar_tentativa_pagamento', 'registrar_evento_pagamento',
                       'atualizar_status_pagamento', 'ler_pedido_por_external_reference')
     and (pg_get_userbyid(p.proowner) <> 'postgres' or not has_function_privilege('service_role', p.oid, 'EXECUTE')
          or has_function_privilege('anon', p.oid, 'EXECUTE') or has_function_privilege('authenticated', p.oid, 'EXECUTE'));
  if v_ruim is not null then raise exception 'REVERSÃO ONDA-ACL-01: dono ou EXECUTE fora do esperado em: %', v_ruim; end if;

  select string_agg(tablename || '.' || policyname, ', ') into v_ruim
    from pg_policies where schemaname = 'catalogo' and 'fn_pedido_repositorio_dono' = any (roles);
  if v_ruim is not null then raise exception 'REVERSÃO ONDA-ACL-01: sobrou política do papel: %', v_ruim; end if;

  select string_agg(c.relname, ', ') into v_ruim
    from pg_class c
   where c.relnamespace = 'catalogo'::regnamespace and c.relkind in ('r', 'v', 'm', 'p', 'f')
     and (not has_table_privilege('fn_pedido_repositorio_dono', c.oid, 'SELECT')
          or has_any_column_privilege('fn_pedido_repositorio_dono', c.oid, 'INSERT, UPDATE, REFERENCES'));
  if v_ruim is not null then raise exception 'REVERSÃO ONDA-ACL-01: privilégio do papel fora do esperado em: %', v_ruim; end if;
  raise notice 'REVERSÃO ONDA-ACL-01: dono, políticas e privilégios de volta ao estado anterior OK';
end $$;
