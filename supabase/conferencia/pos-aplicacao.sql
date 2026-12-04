-- =====================================================================================================================
-- Conferência DEPOIS de aplicar as migrations da Fase 1 (20261203200001 a …005) — SÓ LEITURA.
-- Parecer GOV-01 de 03/12, item 2; seção 3e pelo parecer sobre o #74 (04/12). Checklist e resultado esperado: supabase/reparo-historico.md, seção "Conferência
-- depois do push na homologação".
--
-- Onde roda:
--   - local: scripts/banco-local/rodar-etapa4.sh (passo 9) gera o GABARITO (conferencia-local.txt);
--   - homologação: scripts/banco/supabase-alvo.sh homolog conferir — só com o OK do Alfredo, depois do push.
-- Não escreve nada: a transação é READ ONLY e termina em ROLLBACK. Não lê dado de cliente (só catálogo do Postgres).
-- =====================================================================================================================
begin transaction read only;

\echo == 1. Esquemas que o PostgREST expõe (no Supabase, o valor de verdade fica no painel: Settings > API > Exposed schemas)
select '1 authenticator pgrst.db_schemas = ' || coalesce(
         (select string_agg(c, ' ') from pg_roles r, unnest(r.rolconfig) c where r.rolname = 'authenticator' and c like 'pgrst.db_schemas=%'),
         '(não definido no banco; conferir no painel e pela chamada HTTP do checklist)');

\echo == 2a. Esquemas: USAGE e CREATE de anon e authenticated
select format('2a %-9s %-13s usage=%s create=%s', n.nspname, r.rol,
              has_schema_privilege(r.rol, n.nspname, 'USAGE'), has_schema_privilege(r.rol, n.nspname, 'CREATE'))
  from pg_namespace n cross join (values ('anon'), ('authenticated')) r(rol)
 where n.nspname in ('public', 'catalogo')
 order by n.nspname, r.rol;

\echo == 2b. Tabelas e views: privilégio efetivo (tabela inteira; "col:" = só em algumas colunas) e RLS
select format('2b %-9s %-28s %s rls=%s %-13s %s', n.nspname, c.relname, c.relkind,
              case when c.relkind in ('r', 'p') then c.relrowsecurity::text else '-' end, r.rol,
              coalesce(nullif(concat_ws(',',
                case when has_table_privilege(r.rol, c.oid, 'SELECT') then 'SELECT'
                     when has_any_column_privilege(r.rol, c.oid, 'SELECT') then 'col:SELECT' end,
                case when has_table_privilege(r.rol, c.oid, 'INSERT') then 'INSERT'
                     when has_any_column_privilege(r.rol, c.oid, 'INSERT') then 'col:INSERT' end,
                case when has_table_privilege(r.rol, c.oid, 'UPDATE') then 'UPDATE'
                     when has_any_column_privilege(r.rol, c.oid, 'UPDATE') then 'col:UPDATE' end,
                case when has_table_privilege(r.rol, c.oid, 'DELETE') then 'DELETE' end,
                case when has_table_privilege(r.rol, c.oid, 'TRUNCATE') then 'TRUNCATE' end,
                case when has_table_privilege(r.rol, c.oid, 'REFERENCES') then 'REFERENCES' end,
                case when has_table_privilege(r.rol, c.oid, 'TRIGGER') then 'TRIGGER' end), ''), '-'))
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  cross join (values ('anon'), ('authenticated')) r(rol)
 where n.nspname in ('public', 'catalogo') and c.relkind in ('r', 'p', 'v', 'm', 'f')
 order by n.nspname, c.relname, r.rol;

\echo == 2c. Funções que anon e authenticated executam (public e catalogo)
select format('2c %-9s %-45s %-13s', n.nspname, p.oid::regprocedure::text, r.rol)
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  cross join (values ('anon'), ('authenticated')) r(rol)
 where n.nspname in ('public', 'catalogo') and has_function_privilege(r.rol, p.oid, 'EXECUTE')
 order by 1;

\echo == 2d. Privilégios padrão (objetos FUTUROS) em public e catalogo
select format('2d %-9s dono=%s tipo=%s acl=%s', coalesce(n.nspname, '(todos)'), pg_get_userbyid(d.defaclrole), d.defaclobjtype, d.defaclacl::text)
  from pg_default_acl d left join pg_namespace n on n.oid = d.defaclnamespace
 where n.nspname is null or n.nspname in ('public', 'catalogo')
 order by 1;

\echo == 3a. vw_bairros_web: dono, opções e ACL
select format('3a dono=%s opcoes=%s acl=%s', pg_get_userbyid(c.relowner), array_to_string(c.reloptions, ','), c.relacl::text)
  from pg_class c where c.oid = 'public.vw_bairros_web'::regclass;

\echo == 3b. vw_bairros_web_dono: atributos e CREATE em public (a senha não aparece em pg_roles, que sempre mostra ********;
\echo     no Supabase o postgres não lê pg_authid. login=f já impede o uso de qualquer senha. Local: o pgTAP confere a senha nula)
select format('3b login=%s super=%s bypassrls=%s createdb=%s createrole=%s replication=%s inherit=%s connlimit=%s validade=%s create_em_public=%s',
              rolcanlogin, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole, rolreplication, rolinherit, rolconnlimit,
              coalesce(rolvaliduntil::text, 'nenhuma'), has_schema_privilege(oid, 'public', 'CREATE'))
  from pg_roles where rolname = 'vw_bairros_web_dono';

\echo == 3c. vw_bairros_web_dono: de quem é membro e quem é membro dela
select format('3c %s membro de %s (admin=%s, inherit=%s, set=%s)', u.rolname, g.rolname, m.admin_option, m.inherit_option, m.set_option)
  from pg_auth_members m join pg_roles g on g.oid = m.roleid join pg_roles u on u.oid = m.member
 where 'vw_bairros_web_dono' in (g.rolname, u.rolname)
 order by 1;
select '3c total de vínculos = ' || count(*)
  from pg_auth_members m join pg_roles g on g.oid = m.roleid join pg_roles u on u.oid = m.member
 where 'vw_bairros_web_dono' in (g.rolname, u.rolname);

\echo == 3d. vw_bairros_web_dono: o que ela lê no catalogo (colunas) e as políticas dela (a própria view, de que é dona, fica fora)
select format('3d %s.%s: %s', table_schema, table_name, string_agg(column_name || ':' || privilege_type, ' ' order by column_name))
  from information_schema.column_privileges
 where grantee = 'vw_bairros_web_dono' and table_schema = 'catalogo'
 group by table_schema, table_name
 order by 1;
select format('3d tabela inteira: %s.%s %s', table_schema, table_name, privilege_type)
  from information_schema.table_privileges where grantee = 'vw_bairros_web_dono' and table_schema = 'catalogo' order by 1;
select '3d tabelas inteiras no catalogo = ' || count(*) from information_schema.table_privileges where grantee = 'vw_bairros_web_dono' and table_schema = 'catalogo';
select format('3d política %s.%s %s para %s: %s', schemaname, tablename, policyname, array_to_string(roles, ','), qual)
  from pg_policies where 'vw_bairros_web_dono' = any (roles) order by 1;

\echo == 3e. Depois da migration (GOV-01 sobre o #74): MEMBROS da vw_bairros_web_dono e dono da view.
\echo     Esperado: nenhum membro (a migration termina com REVOKE vw_bairros_web_dono FROM current_user) e dono = vw_bairros_web_dono.
\echo     Qualquer linha "3e membro" é desvio: parar e levar ao Alfredo (ver reparo-historico.md, risco do criador sem superusuário).
select format('3e membro: %s (concedido por %s, admin=%s, inherit=%s, set=%s)', u.rolname, pg_get_userbyid(m.grantor),
              m.admin_option, m.inherit_option, m.set_option)
  from pg_auth_members m join pg_roles u on u.oid = m.member
 where m.roleid = 'vw_bairros_web_dono'::regrole
 order by 1;
select '3e total de membros = ' || count(*) from pg_auth_members m where m.roleid = 'vw_bairros_web_dono'::regrole;
select '3e dono da public.vw_bairros_web = ' || pg_get_userbyid(c.relowner) from pg_class c where c.oid = 'public.vw_bairros_web'::regclass;

rollback;
