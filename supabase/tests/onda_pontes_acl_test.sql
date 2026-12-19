-- =====================================================================================================================
-- pgTAP das pontes (20261216000001 e 20261216000002). DRIFT-HOM-01, PR 3.
-- As 5 funções do public e as 5 do catalogo: anon, authenticated e PUBLIC não executam; search_path fixo.
-- Confere a ACL do objeto e o privilégio efetivo, sem supor privilégio padrão. A existência das funções é conferida aqui
-- porque a 20261216000002 não a garante: o "join pg_namespace" dela descarta justamente as que faltam.
-- Precisa da 20261215090001 (PR 1). Só em Postgres local descartável (scripts/banco-local/testar-onda.sh, do PR 1).
-- Não grava linha nenhuma. Termina em ROLLBACK.
-- =====================================================================================================================
begin;
create extension if not exists pgtap with schema public;
select no_plan();

create temp view esperadas as
  select e as esquema, f.nome || '(' || f.args || ')' as assinatura, e || '.' || f.nome || '(' || f.args || ')' as completa
    from unnest(array['public', 'catalogo']) e,
         (values ('criar_pedido', 'uuid,text,uuid,text,timestamptz,text,text,bigint,bigint,bigint,bigint,bigint,bigint,bigint,text,text,jsonb'),
                 ('registrar_tentativa_pagamento', 'uuid,text,text,bigint,text'),
                 ('registrar_evento_pagamento', 'text,uuid,text,jsonb'),
                 ('atualizar_status_pagamento', 'uuid,text,text'),
                 ('ler_pedido_por_external_reference', 'text')) f(nome, args);
grant select on esperadas to anon, authenticated;

select ok(to_regprocedure(completa) is not null, completa || ' existe') from esperadas;
select is((select count(*)::int from pg_proc p where p.pronamespace = e::regnamespace
            and p.proname in ('criar_pedido', 'registrar_tentativa_pagamento', 'registrar_evento_pagamento', 'atualizar_status_pagamento', 'ler_pedido_por_external_reference')),
          5, e || ': exatamente 5 funções, sem sobrecarga') from unnest(array['public', 'catalogo']) e;

select ok(not has_function_privilege(r, to_regprocedure(completa), 'EXECUTE'), r || ' não executa ' || completa)
  from esperadas, unnest(array['anon', 'authenticated']) r;
select ok(has_function_privilege('service_role', to_regprocedure(completa), 'EXECUTE'), 'service_role executa ' || completa) from esperadas;
select is((select string_agg(distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end, ',')
             from pg_proc p, aclexplode(p.proacl) a where p.oid = to_regprocedure(completa) and a.grantee <> p.proowner),
          'service_role', 'na ACL de ' || completa || ', além do dono, só o service_role (nem PUBLIC)') from esperadas;
select is((select p.proconfig from pg_proc p where p.oid = to_regprocedure(completa)),
          array['search_path=pg_catalog, catalogo, public, pg_temp'], completa || ': search_path fixo, com pg_temp por último') from esperadas;
select ok((select p.prosecdef from pg_proc p where p.oid = to_regprocedure(completa)), completa || ': security definer') from esperadas;

-- Chamada de verdade com os papéis da API. A mensagem prova que a recusa é na função do public, não mais adiante.
create function pg_temp.chamada(a text) returns text language sql as $$
  select 'select public.' || split_part(a, '(', 1) || '(' ||
         (select string_agg('null::' || t, ', ' order by o) from unnest(string_to_array(rtrim(split_part(a, '(', 2), ')'), ',')) with ordinality x(t, o)) || ')' $$;
set local role anon;
select throws_ok(pg_temp.chamada(assinatura), '42501', 'permission denied for function ' || split_part(assinatura, '(', 1), 'anon recusado ao chamar ' || completa)
  from esperadas where esquema = 'public';
set local role authenticated;
select throws_ok(pg_temp.chamada(assinatura), '42501', 'permission denied for function ' || split_part(assinatura, '(', 1), 'authenticated recusado ao chamar ' || completa)
  from esperadas where esquema = 'public';
reset role;

select * from finish();
rollback;
