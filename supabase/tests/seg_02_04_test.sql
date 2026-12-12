-- =====================================================================================================================
-- pgTAP da SEG-04 (is_admin sem anon) e da SEG-02 (leitura pública de public.cupons só de cupom ativo).
-- Só em Postgres local descartável (scripts/banco-local/testar-seg-02-04.sh). Nunca no Supabase. Termina em ROLLBACK.
-- Dados SINTÉTICOS: cupons TESTE-*, usuários ...5e01 (admin) e ...5e02 (logado, não admin).
-- =====================================================================================================================
begin;
create extension if not exists pgtap;
select plan(24);

insert into auth.users (id) values ('00000000-0000-0000-0000-000000005e01'), ('00000000-0000-0000-0000-000000005e02');
insert into public.admins (user_id) values ('00000000-0000-0000-0000-000000005e01');
insert into public.cupons (codigo, posicao, tipo, valor, rotulo, ativo) values
  ('TESTE-ATIVO', 90, 'percentual', 10, 'sintético ativo', true),
  ('TESTE-INATIVO', 91, 'valor', 5, 'sintético inativo', false);
create temp table esperado as select count(*)::int as total, count(*) filter (where ativo)::int as ativos from public.cupons;
grant select on esperado to anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- SEG-04: privilégios de public.is_admin()
-- ---------------------------------------------------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.is_admin()', 'EXECUTE'), 'SEG-04: anon não tem EXECUTE em is_admin()');
select ok(not exists (select 1 from pg_proc p, aclexplode(p.proacl) a
                       where p.oid = 'public.is_admin()'::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE'),
          'SEG-04: PUBLIC não tem EXECUTE em is_admin()');
select ok(has_function_privilege('authenticated', 'public.is_admin()', 'EXECUTE'), 'SEG-04: authenticated tem EXECUTE em is_admin()');
select ok(has_function_privilege('service_role', 'public.is_admin()', 'EXECUTE') is not null, 'SEG-04: service_role consultável (não muda)');

set local role anon;
select throws_ok('select public.is_admin()', '42501', null, 'SEG-04: anon chamando is_admin() recebe permission denied');
select lives_ok('select count(*) from public.categorias', 'SEG-04: anon continua lendo categorias');
select lives_ok('select count(*) from public.loja', 'SEG-04: anon continua lendo loja');
select lives_ok('select count(*) from public.bairros', 'SEG-04: anon continua lendo bairros');
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000005e01';
select is(public.is_admin(), true, 'SEG-04: admin autenticado continua com is_admin() verdadeiro');
select lives_ok($$update public.cupons set rotulo = rotulo where codigo = 'TESTE-ATIVO'$$, 'SEG-04: admin continua alterando (políticas com is_admin)');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000005e02';
select is(public.is_admin(), false, 'SEG-04: logado que não é admin recebe falso');
reset role;

-- ---------------------------------------------------------------------------------------------------------------------
-- SEG-02: leitura de public.cupons
-- ---------------------------------------------------------------------------------------------------------------------
set local role anon;
select is((select count(*)::int from public.cupons), (select ativos from esperado), 'SEG-02: anon vê só os cupons ativos');
select is((select count(*)::int from public.cupons where not ativo), 0, 'SEG-02: anon não vê nenhum cupom inativo');
select is((select count(*)::int from public.cupons where codigo = 'TESTE-ATIVO'), 1, 'SEG-02: anon vê o cupom ativo sintético');
select lives_ok('select codigo, posicao, tipo, valor, rotulo, ativo from public.cupons order by posicao asc',
                'SEG-02: a consulta do site (CONSULTAS.cupons) continua funcionando como anon');
select lives_ok($$select 1 from public.cupons where codigo = 'TESTE-INATIVO'$$, 'SEG-02: filtrar por inativo não dá erro (só vem vazio)');
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000005e02';
select is((select count(*)::int from public.cupons where not ativo), 0, 'SEG-02: logado que não é admin não vê inativo');
select is((select count(*)::int from public.cupons), (select ativos from esperado), 'SEG-02: logado que não é admin vê os ativos');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000005e01';
select is((select count(*)::int from public.cupons), (select total from esperado), 'SEG-02: admin vê todos os cupons (painel)');
select is((select count(*)::int from public.cupons where codigo = 'TESTE-INATIVO'), 1, 'SEG-02: admin vê o cupom inativo sintético');
reset role;

select is((select string_agg(policyname || '|' || roles::text || '|' || qual, '; ' order by policyname)
             from pg_policies where schemaname = 'public' and tablename = 'cupons' and cmd = 'SELECT'),
          'admin lê todos os cupons|{authenticated}|( SELECT is_admin() AS is_admin); leitura pública só de cupom ativo|{anon,authenticated}|ativo',
          'SEG-02: as políticas de SELECT de cupons são exatamente as duas novas');
select is((select count(*)::int from pg_policies where schemaname = 'public' and policyname = 'leitura pública' and qual = 'true'), 7,
          'SEG-02: as outras 7 tabelas do cardápio seguem com a leitura pública de antes');
select is((select count(*)::int from pg_policies where schemaname = 'public'), 34, 'SEG-02: 34 políticas no public (33 + 1)');
select ok(not exists (select 1 from pg_policies where schemaname = 'public' and 'anon' = any(roles) and qual like '%is_admin%'),
          'SEG-04: nenhuma política para anon chama is_admin()');

select * from finish();
rollback;
