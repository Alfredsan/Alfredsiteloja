-- =====================================================================================================================
-- pgTAP da 20261215090001 (ARQ-07 Etapa B: pedidos, itens, tentativas e eventos de pagamento). DRIFT-HOM-01, PR 1.
-- Só em Postgres local descartável (scripts/banco-local/testar-onda.sh). Nunca no Supabase. Termina em ROLLBACK.
-- Dados SINTÉTICOS (loja TESTE-ONDA). Confere privilégio EFETIVO e a ACL do objeto, sem supor privilégio padrão.
-- =====================================================================================================================
begin;
create extension if not exists pgtap with schema public;
select no_plan();

create temp view tabelas as select unnest(array['pedidos', 'itens_pedido', 'tentativas_pagamento', 'eventos_pagamento']) as t;
create temp view funcoes as
  select p.oid, p.proname, p.proowner, p.proacl, p.prosecdef, p.proconfig from pg_proc p
   where p.pronamespace = 'catalogo'::regnamespace
     and p.proname in ('criar_pedido', 'registrar_tentativa_pagamento', 'registrar_evento_pagamento', 'atualizar_status_pagamento');

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. As 4 tabelas: RLS ligada e FORÇADA, nenhuma política, ninguém da API com privilégio
-- ---------------------------------------------------------------------------------------------------------------------
select has_table('catalogo'::name, t::name) from tabelas;
select ok((select c.relrowsecurity from pg_class c where c.oid = ('catalogo.' || t)::regclass), t || ': RLS ligada') from tabelas;
select ok((select c.relforcerowsecurity from pg_class c where c.oid = ('catalogo.' || t)::regclass), t || ': RLS forçada') from tabelas;
select is((select count(*)::int from pg_policies where schemaname = 'catalogo' and tablename = t), 0, t || ': nenhuma política') from tabelas;
select ok(not has_table_privilege(r, 'catalogo.' || t, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
          and not has_any_column_privilege(r, 'catalogo.' || t, 'SELECT, INSERT, UPDATE, REFERENCES'),
          t || ': ' || r || ' sem nenhum privilégio, nem de coluna')
  from tabelas, unnest(array['anon', 'authenticated', 'service_role']) r;
-- ACL exata: quem a migration concedeu e mais ninguém (PUBLIC apareceria como "-")
select is((select string_agg(distinct a.grantee::regrole::text, ',' order by a.grantee::regrole::text)
             from pg_class c, aclexplode(c.relacl) a where c.oid = ('catalogo.' || t)::regclass and a.grantee <> c.relowner),
          'fn_pedido_repositorio_dono,pedido_repositorio_dono', t || ': na ACL só o dono da tabela e os 2 papéis do repositório') from tabelas;
select is((select string_agg(a.privilege_type, ',' order by a.privilege_type) from pg_class c, aclexplode(c.relacl) a
            where c.oid = ('catalogo.' || t)::regclass and a.grantee = 'pedido_repositorio_dono'::regrole),
          'DELETE,INSERT,SELECT,UPDATE', t || ': pedido_repositorio_dono com leitura e escrita') from tabelas;
select is((select string_agg(a.privilege_type, ',' order by a.privilege_type) from pg_class c, aclexplode(c.relacl) a
            where c.oid = ('catalogo.' || t)::regclass and a.grantee = 'fn_pedido_repositorio_dono'::regrole),
          'SELECT', t || ': fn_pedido_repositorio_dono só lê') from tabelas;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. As 4 funções do catalogo: só o service_role executa
-- ---------------------------------------------------------------------------------------------------------------------
select is((select count(*)::int from funcoes), 4, 'as 4 funções existem, sem sobrecarga');
select is((select string_agg(distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end, ',') from aclexplode(f.proacl) a
            where a.grantee <> f.proowner), 'service_role', f.proname || ': na ACL, além do dono, só o service_role') from funcoes f;
select ok(not has_function_privilege(r, f.oid, 'EXECUTE'), f.proname || ': ' || r || ' não executa')
  from funcoes f, unnest(array['anon', 'authenticated']) r;
select ok(has_function_privilege('service_role', f.oid, 'EXECUTE'), f.proname || ': service_role executa') from funcoes f;
select ok(f.prosecdef and f.proconfig = array['search_path=pg_catalog, catalogo, public, pg_temp'],
          f.proname || ': security definer com search_path fixo') from funcoes f;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Papéis: sem login, sem atributo de poder, sem membro além de quem os criou
-- ---------------------------------------------------------------------------------------------------------------------
create temp view papeis as select * from pg_roles where rolname in ('pedido_repositorio_dono', 'fn_pedido_repositorio_dono',
  'fn_cotacao_web_dono', 'fn_cotacao_agora_dono', 'limites_dono', 'fn_limite_cotacao_dono');
select is((select count(*)::int from papeis), 6, 'os 6 papéis da migration existem');
select ok(not (rolcanlogin or rolsuper or rolbypassrls or rolcreatedb or rolcreaterole or rolreplication or rolinherit),
          rolname || ': sem login e sem superuser, bypassrls, createdb, createrole, replication e inherit') from papeis;
select is((select count(*)::int from pg_auth_members m where m.member = p.oid), 0, rolname || ': não é membro de nenhum papel') from papeis p;
select is((select count(*)::int from pg_auth_members m where m.roleid = p.oid
            and (m.member <> 'postgres'::regrole or m.inherit_option or m.set_option)), 0,
          rolname || ': ninguém herda nem assume o papel') from papeis p;
select ok(not has_schema_privilege(r, 'catalogo', 'CREATE'), r || ': sem CREATE no catalogo')
  from unnest(array['pedido_repositorio_dono', 'fn_pedido_repositorio_dono']) r;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Comportamento com os papéis da API
-- ---------------------------------------------------------------------------------------------------------------------
insert into catalogo.lojas (id, codigo, nome) values ('00000000-0000-0000-0000-00000000da01', 'TESTE-ONDA', 'Loja sintética da onda');
create temp table r (k text primary key, v text);
grant select, insert on r to service_role;

set local role anon;
select throws_ok('select 1 from catalogo.pedidos', '42501', null, 'anon não lê pedidos');
select throws_ok($$select catalogo.atualizar_status_pagamento(null, 'pago', null)$$, '42501', null, 'anon não chama função do catalogo');
reset role;
set local role authenticated;
select throws_ok('select 1 from catalogo.pedidos', '42501', null, 'authenticated não lê pedidos');
select throws_ok($$select catalogo.atualizar_status_pagamento(null, 'pago', null)$$, '42501', null, 'authenticated não chama função do catalogo');
reset role;

set local role service_role;
select throws_ok('select 1 from catalogo.' || t, '42501', null, 'service_role não lê ' || t || ' direto, só pelas funções')
  from unnest(array['pedidos', 'itens_pedido', 'tentativas_pagamento', 'eventos_pagamento']) t;
insert into r select 'pedido', catalogo.criar_pedido('00000000-0000-0000-0000-00000000da01', 'RETIRADA', null, null, null, 'Cliente Sintético', null,
  1000, 0, 0, 0, 99, 1099, 99, 'v-teste', 'ref-teste-onda',
  '[{"indice":0,"produto_id":"x","quantidade":1,"unitario_centavos":1000,"total_centavos":1000}]');
insert into r select 'tentativa', catalogo.registrar_tentativa_pagamento((select v::uuid from r where k = 'pedido'), 'pref-teste', 'https://exemplo.invalid', 1099, 'ref-teste-onda');
select is(catalogo.registrar_evento_pagamento('evt-teste', (select v::uuid from r where k = 'tentativa'), 'payment', '{}'), true, 'evento novo: registrado');
select is(catalogo.registrar_evento_pagamento('evt-teste', (select v::uuid from r where k = 'tentativa'), 'payment', '{}'), false, 'evento repetido: recusado, sem duplicar');
select lives_ok($$select catalogo.atualizar_status_pagamento((select v::uuid from r where k = 'tentativa'), 'pago', 'pay-teste')$$, 'service_role atualiza o status pela função');
reset role;
select is((select count(*)::int from catalogo.itens_pedido where pedido_id = (select v::uuid from r where k = 'pedido')), 1, 'o item do pedido foi gravado');
select is((select status || '|' || provider_payment_id from catalogo.tentativas_pagamento where id = (select v::uuid from r where k = 'tentativa')), 'pago|pay-teste', 'a tentativa ficou paga');

-- RLS forçada sem política nega até quem tem GRANT na tabela (o grant de SET vale só nesta transação, desfeita no fim)
grant pedido_repositorio_dono to postgres with inherit false, set true;
set local role pedido_repositorio_dono;
-- sem USAGE no schema, o papel nem chega à tabela: é recusado antes da RLS
select throws_ok('select 1 from catalogo.pedidos', '42501', null, 'pedido_repositorio_dono não alcança a tabela (sem USAGE no catalogo)');
reset role;
grant fn_pedido_repositorio_dono to postgres with inherit false, set true;
set local role fn_pedido_repositorio_dono;
select is((select count(*)::int from catalogo.pedidos), 0, 'fn_pedido_repositorio_dono tem SELECT, mas a RLS sem política devolve zero linhas');
reset role;

select * from finish();
rollback;
