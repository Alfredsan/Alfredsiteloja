-- =====================================================================================================================
-- pgTAP da ONDA-ACL-01 (20261221120001): dono dedicado das 10 funções e leitura restrita no catalogo.
-- Estado FINAL (todas as migrations). Confere dono, ACL do objeto e privilégio EFETIVO, sem supor privilégio padrão,
-- e o fluxo completo pelas pontes com o service_role. Dados SINTÉTICOS (loja TESTE-ACL). Termina em ROLLBACK.
-- Só em Postgres local descartável (scripts/banco-local/testar-onda.sh). Nunca no Supabase.
-- =====================================================================================================================
begin;
create extension if not exists pgtap with schema public;
select no_plan();

create temp view funcoes as
  select p.oid, p.pronamespace::regnamespace::text as esquema, p.proname, p.oid::regprocedure::text as nome,
         p.proowner, p.proacl, p.prosecdef, p.proconfig
    from pg_proc p
   where p.pronamespace in ('catalogo'::regnamespace, 'public'::regnamespace)
     and p.proname in ('criar_pedido', 'registrar_tentativa_pagamento', 'registrar_evento_pagamento',
                       'atualizar_status_pagamento', 'ler_pedido_por_external_reference');
create temp view tabelas as select unnest(array['pedidos', 'itens_pedido', 'tentativas_pagamento', 'eventos_pagamento']) as t;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. As 10 funções: dono dedicado, ACL só service_role, security definer com search_path fixo
-- ---------------------------------------------------------------------------------------------------------------------
select is((select count(*)::int from funcoes), 10, 'as 10 funções existem (5 no catalogo, 5 pontes no public), sem sobrecarga');
select is(pg_get_userbyid(proowner), 'fn_pedido_repositorio_dono', nome || ': dono é fn_pedido_repositorio_dono') from funcoes;
select is((select string_agg(distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end, ',')
             from aclexplode(f.proacl) a where a.grantee <> f.proowner), 'service_role',
          f.nome || ': na ACL, além do dono, só o service_role (nem PUBLIC)') from funcoes f;
select ok(not has_function_privilege(r, f.oid, 'EXECUTE'), f.nome || ': ' || r || ' não executa')
  from funcoes f, unnest(array['anon', 'authenticated']) r;
select ok(has_function_privilege('service_role', f.oid, 'EXECUTE'), f.nome || ': service_role executa') from funcoes f;
select ok(prosecdef and proconfig = array['search_path=pg_catalog, catalogo, public, pg_temp'],
          nome || ': security definer com search_path fixo') from funcoes;
select is((select count(*)::int from pg_proc p where p.proowner = 'fn_pedido_repositorio_dono'::regrole), 10,
          'fn_pedido_repositorio_dono é dono só dessas 10 funções');
select is((select count(*)::int from pg_class c where c.relowner = 'fn_pedido_repositorio_dono'::regrole), 0,
          'fn_pedido_repositorio_dono não é dono de tabela nenhuma');

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Papel: sem atributo de poder, sem CREATE, ninguém herda nem assume
-- ---------------------------------------------------------------------------------------------------------------------
select ok((select not (rolcanlogin or rolsuper or rolbypassrls or rolcreatedb or rolcreaterole or rolreplication or rolinherit)
             from pg_roles where rolname = 'fn_pedido_repositorio_dono'),
          'fn_pedido_repositorio_dono: sem login e sem superuser, bypassrls, createdb, createrole, replication e inherit');
select ok(not has_schema_privilege('fn_pedido_repositorio_dono', s, 'CREATE'), 'fn_pedido_repositorio_dono: sem CREATE em ' || s)
  from unnest(array['catalogo', 'public']) s;
select is((select count(*)::int from pg_auth_members m where m.roleid = 'fn_pedido_repositorio_dono'::regrole
            and (m.member <> 'postgres'::regrole or m.inherit_option or m.set_option)), 0,
          'fn_pedido_repositorio_dono: ninguém herda nem assume o papel (a troca de dono não deixou membro)');

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Leitura restrita: nenhuma outra tabela do catalogo; nas 4, só as colunas usadas; nenhum privilégio de tabela inteira
-- ---------------------------------------------------------------------------------------------------------------------
create function pg_temp.alcanca_fora() returns text language sql as $$
  select string_agg(c.relname, ', ' order by c.relname) from pg_class c
   where c.relnamespace = 'catalogo'::regnamespace and c.relkind in ('r', 'v', 'm', 'p', 'f')
     and c.relname not in ('pedidos', 'itens_pedido', 'tentativas_pagamento', 'eventos_pagamento', 'lojas')
     and (has_any_column_privilege('fn_pedido_repositorio_dono', c.oid, 'SELECT, INSERT, UPDATE, REFERENCES')
          or has_table_privilege('fn_pedido_repositorio_dono', c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')) $$;
select is(pg_temp.alcanca_fora(), null, 'fn_pedido_repositorio_dono não alcança nenhuma outra tabela do catalogo (nem cupons, nem preços)');
select ok(not has_table_privilege('fn_pedido_repositorio_dono', 'catalogo.' || t, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN'),
          t || ': fn_pedido_repositorio_dono sem privilégio de tabela inteira (só de coluna)')
  from (select t from tabelas union all select 'lojas') x;
select is((select count(*)::int from pg_class c, aclexplode(c.relacl) a
            where c.oid = ('catalogo.' || t)::regclass and a.grantee = 'fn_pedido_repositorio_dono'::regrole), 0,
          t || ': fn_pedido_repositorio_dono fora da ACL da tabela') from (select t from tabelas union all select 'lojas') x;

create temp view colunas as
  select c.relname as tabela, x.privilege_type as priv, string_agg(a.attname, ',' order by a.attname) as cols
    from pg_class c
    join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    cross join lateral aclexplode(a.attacl) x
   where c.relnamespace = 'catalogo'::regnamespace and x.grantee = to_regrole('fn_pedido_repositorio_dono')
   group by c.relname, x.privilege_type;
select is((select cols from colunas where tabela = e.tabela and priv = e.priv), e.cols,
          e.tabela || ': ' || e.priv || ' só nas colunas usadas pelas funções')
  from (values
    ('pedidos', 'INSERT', 'agendamento,bairro_id,cliente_endereco,cliente_nome,cupom,desconto_centavos,desconto_frete_centavos,external_reference,frete_centavos,loja_id,marketplace_fee_centavos,modalidade,status,subtotal_centavos,taxa_servico_centavos,total_centavos,versao_dados'),
    ('pedidos', 'SELECT', 'cliente_endereco,cliente_nome,created_at,desconto_centavos,desconto_frete_centavos,external_reference,frete_centavos,id,loja_id,marketplace_fee_centavos,modalidade,status,subtotal_centavos,taxa_servico_centavos,total_centavos'),
    ('pedidos', 'UPDATE', 'status,updated_at'),
    ('itens_pedido', 'INSERT', 'indice,pedido_id,produto_id,quantidade,selecoes,total_centavos,unitario_centavos'),
    ('itens_pedido', 'SELECT', 'indice,pedido_id,produto_id,quantidade,selecoes,total_centavos,unitario_centavos'),
    ('tentativas_pagamento', 'INSERT', 'external_reference,pedido_id,preference_id,preference_url,provider,provider_payment_id,status,total_centavos'),
    ('tentativas_pagamento', 'SELECT', 'id,pedido_id,provider_payment_id'),
    ('tentativas_pagamento', 'UPDATE', 'provider_payment_id,status,updated_at'),
    ('eventos_pagamento', 'INSERT', 'evento_id,payload,tentativa_id,tipo'),
    ('eventos_pagamento', 'SELECT', 'evento_id,tentativa_id'),
    ('lojas', 'SELECT', 'codigo,id')) e(tabela, priv, cols);
select is((select count(*)::int from colunas), 11, 'nenhum outro privilégio de coluna além dos 11 conjuntos acima');
select ok(not exists (select 1 from colunas where priv in ('DELETE', 'REFERENCES', 'TRUNCATE')), 'nenhum DELETE, REFERENCES ou TRUNCATE');

-- Prova da conferência acima: um SELECT a mais em catalogo.cupons é apontado (desfeito em seguida)
savepoint prova;
grant select (codigo) on catalogo.cupons to fn_pedido_repositorio_dono;
select is(pg_temp.alcanca_fora(), 'cupons', 'prova: um SELECT de coluna a mais em cupons seria apontado');
rollback to savepoint prova;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. RLS: continua ligada e forçada; políticas só para o papel dono, só nos comandos usados, nenhuma de DELETE,
--    nenhuma using(true); pedidos só da loja CP-MATRIZ
-- ---------------------------------------------------------------------------------------------------------------------
select ok((select c.relrowsecurity and c.relforcerowsecurity from pg_class c where c.oid = ('catalogo.' || t)::regclass),
          t || ': RLS ligada e forçada') from tabelas;
select is((select string_agg(p.cmd || ':' || array_to_string(p.roles, ',') || ':' || p.permissive, ' ' order by p.cmd)
             from pg_policies p where p.schemaname = 'catalogo' and p.tablename = e.t), e.esperado,
          e.t || ': políticas só do fn_pedido_repositorio_dono, só nos comandos usados')
  from (values
    ('pedidos', 'INSERT:fn_pedido_repositorio_dono:PERMISSIVE SELECT:fn_pedido_repositorio_dono:PERMISSIVE UPDATE:fn_pedido_repositorio_dono:PERMISSIVE'),
    ('itens_pedido', 'INSERT:fn_pedido_repositorio_dono:PERMISSIVE SELECT:fn_pedido_repositorio_dono:PERMISSIVE'),
    ('tentativas_pagamento', 'INSERT:fn_pedido_repositorio_dono:PERMISSIVE SELECT:fn_pedido_repositorio_dono:PERMISSIVE UPDATE:fn_pedido_repositorio_dono:PERMISSIVE'),
    ('eventos_pagamento', 'INSERT:fn_pedido_repositorio_dono:PERMISSIVE SELECT:fn_pedido_repositorio_dono:PERMISSIVE')) e(t, esperado);
select is((select string_agg(p.policyname || ':' || p.cmd || ':' || p.qual, ' ') from pg_policies p
            where p.schemaname = 'catalogo' and p.tablename = 'lojas' and 'fn_pedido_repositorio_dono' = any (p.roles)),
          'lojas_repositorio_select:SELECT:(codigo = ''CP-MATRIZ''::text)', 'lojas: o dono dedicado só vê a linha da CP-MATRIZ');
select is((select count(*)::int from pg_policies where schemaname = 'catalogo' and (qual = 'true' or with_check = 'true')), 0,
          'nenhuma política using(true) no catalogo');
select ok((select bool_and(p.qual like '%CP-MATRIZ%' or p.with_check like '%CP-MATRIZ%') from pg_policies p
            where p.schemaname = 'catalogo' and p.tablename = 'pedidos'), 'pedidos: as 3 políticas limitam à loja CP-MATRIZ');
select ok(not has_table_privilege(r, 'catalogo.' || t, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
          and not has_any_column_privilege(r, 'catalogo.' || t, 'SELECT, INSERT, UPDATE, REFERENCES'),
          t || ': ' || r || ' sem nenhum privilégio, nem de coluna')
  from tabelas, unnest(array['anon', 'authenticated', 'service_role']) r;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. Comportamento: o fluxo inteiro pelas pontes com o service_role continua funcionando
-- ---------------------------------------------------------------------------------------------------------------------
-- Linhas sintéticas: a CP-MATRIZ (a loja do MVP; a carga não roda aqui) e outra loja, que as políticas não alcançam
insert into catalogo.lojas (id, codigo, nome) values ('00000000-0000-0000-0000-00000000ac01', 'CP-MATRIZ', 'Loja sintética da ONDA-ACL-01'),
                                                      ('00000000-0000-0000-0000-00000000ac02', 'TESTE-ACL-OUTRA', 'Outra loja sintética');
create temp table r (k text primary key, v text);
grant select, insert on r to service_role;
grant select on tabelas to service_role;

set local role anon;
select throws_ok($$select public.ler_pedido_por_external_reference('ref-teste-acl')$$, '42501', null, 'anon não chama a ponte de leitura');
reset role;
set local role authenticated;
select throws_ok($$select public.ler_pedido_por_external_reference('ref-teste-acl')$$, '42501', null, 'authenticated não chama a ponte de leitura');
reset role;

set local role service_role;
select throws_ok('select 1 from catalogo.' || t, '42501', null, 'service_role não lê ' || t || ' direto, só pelas funções') from tabelas;
insert into r select 'pedido', public.criar_pedido('00000000-0000-0000-0000-00000000ac01', 'RETIRADA', null, null, null, 'Cliente Sintético', null,
  1000, 0, 0, 0, 99, 1099, 99, 'v-teste', 'ref-teste-acl',
  '[{"indice":0,"produto_id":"x","quantidade":1,"unitario_centavos":1000,"total_centavos":1000}]');
select isnt((select v from r where k = 'pedido'), null, 'ponte criar_pedido: pedido criado pelo dono dedicado');
insert into r select 'tentativa', public.registrar_tentativa_pagamento((select v::uuid from r where k = 'pedido'), 'pref-teste-acl', 'https://exemplo.invalid', 1099, 'ref-teste-acl');
select isnt((select v from r where k = 'tentativa'), null, 'ponte registrar_tentativa_pagamento: tentativa criada');
select is(public.registrar_evento_pagamento('evt-teste-acl', (select v::uuid from r where k = 'tentativa'), 'payment', '{}'), true, 'ponte registrar_evento_pagamento: evento novo registrado');
select is(public.registrar_evento_pagamento('evt-teste-acl', (select v::uuid from r where k = 'tentativa'), 'payment', '{}'), false, 'ponte registrar_evento_pagamento: evento repetido recusado');
select lives_ok($$select public.atualizar_status_pagamento((select v::uuid from r where k = 'tentativa'), 'pago', 'pay-teste-acl')$$, 'ponte atualizar_status_pagamento: roda com o dono dedicado');
select is(public.ler_pedido_por_external_reference('ref-teste-acl') -> 'pedido' ->> 'status', 'pago', 'ponte ler_pedido_por_external_reference: pedido pago');
select is(jsonb_array_length(public.ler_pedido_por_external_reference('ref-teste-acl') -> 'itens'), 1, 'ponte ler_pedido_por_external_reference: 1 item');
select is(public.ler_pedido_por_external_reference('ref-inexistente'), '[]'::jsonb, 'ponte ler_pedido_por_external_reference: referência inexistente devolve []');
select throws_ok($$select public.criar_pedido('00000000-0000-0000-0000-00000000ac02', 'RETIRADA', null, null, null, 'Cliente Sintético', null,
  1000, 0, 0, 0, 99, 1099, 99, 'v-teste', 'ref-teste-acl-outra', '[]')$$, '42501', null, 'ponte criar_pedido: pedido de outra loja recusado pela política');
reset role;
select is((select status || '|' || provider_payment_id from catalogo.tentativas_pagamento where id = (select v::uuid from r where k = 'tentativa')),
          'pago|pay-teste-acl', 'a tentativa ficou paga');

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. O papel dono, assumido direto (só nesta transação), não sai do que as funções usam
-- ---------------------------------------------------------------------------------------------------------------------
grant fn_pedido_repositorio_dono to postgres with inherit false, set true;
set local role fn_pedido_repositorio_dono;
select throws_ok('select nome from catalogo.lojas', '42501', null, 'o dono dedicado não lê outras colunas de catalogo.lojas');
select is((select string_agg(codigo, ',') from catalogo.lojas), 'CP-MATRIZ', 'o dono dedicado vê só a linha da CP-MATRIZ em lojas');
select throws_ok('select codigo from catalogo.cupons', '42501', null, 'o dono dedicado não lê catalogo.cupons');
select throws_ok('select cupom from catalogo.pedidos', '42501', null, 'o dono dedicado não lê coluna de pedidos que nenhuma função usa');
select throws_ok('delete from catalogo.eventos_pagamento', '42501', null, 'o dono dedicado não apaga evento');
select throws_ok('delete from catalogo.pedidos', '42501', null, 'o dono dedicado não apaga pedido');
select throws_ok('select payload from catalogo.eventos_pagamento', '42501', null, 'o dono dedicado não lê o payload dos eventos');
select is((select count(*)::int from catalogo.pedidos where external_reference = 'ref-teste-acl'), 1, 'com a política, o dono dedicado vê o pedido');
reset role;

select * from finish();
rollback;
