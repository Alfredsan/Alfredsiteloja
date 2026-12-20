-- =====================================================================================================================
-- Catálogo normalizado do esquema (18/12), igual nos dois lados (banco local e homologação). SÓ LEITURA: roda numa
-- transação READ ONLY e não cria nada (nem tabela temporária). Saída: uma linha por fato, separada por TAB:
--   categoria <TAB> objeto <TAB> atributo <TAB> valor
-- Código (corpo de função, expressão de política, definição de view/índice/constraint/default) sai só como md5 do
-- texto normalizado: o comparador diz "difere", nunca o conteúdo. Nenhuma linha de tabela é lida (sem dados).
-- INVENTÁRIO DE NAMESPACES (GOV-01, 19/12): cada lado lista TODOS os próprios esquemas, sem receber lista de fora. Assim
-- um esquema que só existe num dos bancos aparece. Os da plataforma (lista fechada em "espacos") entram no inventário,
-- mas o conteúdo deles não é comparado; qualquer outro é da aplicação e entra inteiro. Só pg_* e information_schema
-- ficam fora (são do próprio Postgres).
-- PRIVILÉGIOS: os efetivos (com herança) dos papéis da aplicação, com REFERENCES e MAINTAIN (Postgres 17), inclusive por
-- coluna; e as ACLs explícitas de TODO papel que receba algo (PUBLIC e papéis fora da lista), com a opção de repassar.
-- =====================================================================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\pset fieldsep '\t'
begin transaction isolation level repeatable read read only;
select 'guarda', 'transacao', 'read_only', current_setting('transaction_read_only');

with espacos as (
  select n.oid, n.nspname, n.nspowner, n.nspacl,
         case when n.nspname in ('auth','storage','extensions','graphql','graphql_public','realtime','_realtime',
           'supabase_functions','vault','pgbouncer','supabase_migrations','net','cron','pgsodium','pgsodium_masks',
           '_analytics','pgtle','topology','tiger','tiger_data') then 'plataforma' else 'aplicacao' end as classe
  from pg_namespace n
  where n.nspname not like 'pg\_%' and n.nspname <> 'information_schema'
),
alvo as (select nspname as nsp from espacos where classe = 'aplicacao'),
papeis as (
  select r.oid, r.rolname from pg_roles r
  where r.rolname in ('anon', 'authenticated', 'service_role', 'authenticator', 'postgres')
     or r.rolname like '%\_dono'
),
-- funções e relações dos esquemas-alvo
rel as (
  select c.oid, n.nspname, c.relname, c.relkind, c.relrowsecurity, c.relforcerowsecurity, c.reloptions, c.relowner,
         c.relacl, quote_ident(n.nspname) || '.' || quote_ident(c.relname) as nome
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in (select nsp from alvo) and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f')
),
fn as (
  select p.oid, n.nspname, p.proname, p.prosecdef, p.provolatile, p.proconfig, p.prosrc, p.proowner, p.prolang,
         quote_ident(n.nspname) || '.' || quote_ident(p.proname) || '(' || pg_get_function_identity_arguments(p.oid) || ')' as nome,
         pg_get_function_result(p.oid) as retorno, p.prokind
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in (select nsp from alvo)
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')   -- fora de extensões
)
select * from (
  -- inventário de namespaces (aplicação e plataforma) e esquemas comparados
  select 'namespace'::text as cat, nspname::text as obj, 'classe'::text as atr, classe::text as val from espacos
  union all select 'esquema', n.nspname, 'existe', 't' from pg_namespace n where n.nspname in (select nsp from alvo)
  union all select 'esquema', n.nspname, 'dono', pg_get_userbyid(n.nspowner) from pg_namespace n where n.nspname in (select nsp from alvo)
  union all
  -- relações
  select 'relacao', nome, 'tipo', relkind::text from rel
  union all select 'relacao', nome, 'rls', relrowsecurity::text from rel where relkind in ('r','p')
  union all select 'relacao', nome, 'rls_forcada', relforcerowsecurity::text from rel where relkind in ('r','p')
  union all select 'relacao', nome, 'opcoes', coalesce(array_to_string(array(select unnest(reloptions) order by 1), ','), '') from rel
  union all select 'relacao', nome, 'dono', pg_get_userbyid(relowner) from rel
  union all select 'relacao', nome, 'definicao_md5', md5(regexp_replace(pg_get_viewdef(oid, true), '\s+', ' ', 'g')) from rel where relkind in ('v','m')
  union all
  -- colunas
  select 'coluna', r.nome || '.' || quote_ident(a.attname), 'tipo', format_type(a.atttypid, a.atttypmod)
  from rel r join pg_attribute a on a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped
  union all
  select 'coluna', r.nome || '.' || quote_ident(a.attname), 'not_null', a.attnotnull::text
  from rel r join pg_attribute a on a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped where r.relkind in ('r','p','f')
  union all
  select 'coluna', r.nome || '.' || quote_ident(a.attname), 'default_md5', md5(regexp_replace(pg_get_expr(d.adbin, d.adrelid), '\s+', ' ', 'g'))
  from rel r join pg_attribute a on a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped
  join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
  union all
  select 'coluna', r.nome || '.' || quote_ident(a.attname), 'identidade_gerada', a.attidentity::text || '/' || a.attgenerated::text
  from rel r join pg_attribute a on a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped where r.relkind in ('r','p')
  union all
  -- constraints
  select 'constraint', r.nome || ' ' || quote_ident(co.conname), 'tipo', co.contype::text
  from rel r join pg_constraint co on co.conrelid = r.oid
  union all
  select 'constraint', r.nome || ' ' || quote_ident(co.conname), 'definicao_md5', md5(regexp_replace(pg_get_constraintdef(co.oid, true), '\s+', ' ', 'g'))
  from rel r join pg_constraint co on co.conrelid = r.oid
  union all
  -- índices
  select 'indice', quote_ident(n.nspname) || '.' || quote_ident(ic.relname), 'definicao_md5', md5(regexp_replace(pg_get_indexdef(i.indexrelid), '\s+', ' ', 'g'))
  from pg_index i join pg_class ic on ic.oid = i.indexrelid join pg_namespace n on n.oid = ic.relnamespace
  where i.indrelid in (select oid from rel)
  union all
  -- gatilhos
  select 'gatilho', r.nome || ' ' || quote_ident(t.tgname), 'definicao_md5', md5(regexp_replace(pg_get_triggerdef(t.oid, true), '\s+', ' ', 'g'))
  from rel r join pg_trigger t on t.tgrelid = r.oid and not t.tgisinternal
  union all select 'gatilho', r.nome || ' ' || quote_ident(t.tgname), 'habilitado', t.tgenabled::text
  from rel r join pg_trigger t on t.tgrelid = r.oid and not t.tgisinternal
  union all
  -- funções
  select 'funcao', nome, 'tipo', prokind::text from fn
  union all select 'funcao', nome, 'retorno', retorno from fn
  union all select 'funcao', nome, 'linguagem', (select lanname from pg_language l where l.oid = fn.prolang) from fn
  union all select 'funcao', nome, 'security_definer', prosecdef::text from fn
  union all select 'funcao', nome, 'volatilidade', provolatile::text from fn
  union all select 'funcao', nome, 'config', coalesce(array_to_string(array(select unnest(proconfig) order by 1), ','), '') from fn
  union all select 'funcao', nome, 'corpo_md5', md5(btrim(regexp_replace(prosrc, '\s+', ' ', 'g'))) from fn
  union all select 'funcao', nome, 'dono', pg_get_userbyid(proowner) from fn
  union all
  -- políticas
  select 'politica', quote_ident(schemaname) || '.' || quote_ident(tablename) || ' ' || quote_ident(policyname), 'permissiva', permissive
  from pg_policies where schemaname in (select nsp from alvo)
  union all select 'politica', quote_ident(schemaname) || '.' || quote_ident(tablename) || ' ' || quote_ident(policyname), 'comando', cmd
  from pg_policies where schemaname in (select nsp from alvo)
  union all select 'politica', quote_ident(schemaname) || '.' || quote_ident(tablename) || ' ' || quote_ident(policyname), 'papeis',
         array_to_string(array(select unnest(roles) order by 1), ',')
  from pg_policies where schemaname in (select nsp from alvo)
  union all select 'politica', quote_ident(schemaname) || '.' || quote_ident(tablename) || ' ' || quote_ident(policyname), 'using_md5',
         coalesce(md5(regexp_replace(qual, '\s+', ' ', 'g')), '(nenhum)')
  from pg_policies where schemaname in (select nsp from alvo)
  union all select 'politica', quote_ident(schemaname) || '.' || quote_ident(tablename) || ' ' || quote_ident(policyname), 'with_check_md5',
         coalesce(md5(regexp_replace(with_check, '\s+', ' ', 'g')), '(nenhum)')
  from pg_policies where schemaname in (select nsp from alvo)
  union all
  -- grants EFETIVOS (com herança de papéis) para os papéis da aplicação
  select 'grant_esquema', p.rolname || ' em ' || n.nspname, pr, has_schema_privilege(p.oid, n.oid, pr)::text
  from papeis p cross join pg_namespace n cross join unnest(array['USAGE', 'CREATE']) pr
  where n.nspname in (select nsp from alvo)
  union all
  select 'grant_tabela', p.rolname || ' em ' || r.nome, pr, has_table_privilege(p.oid, r.oid, pr)::text
  from papeis p cross join rel r cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) pr
  where r.relkind in ('r','p','v','m','f')
  union all
  select 'grant_sequencia', p.rolname || ' em ' || r.nome, pr, has_sequence_privilege(p.oid, r.oid, pr)::text
  from papeis p cross join rel r cross join unnest(array['USAGE','SELECT','UPDATE']) pr where r.relkind = 'S'
  union all
  select 'grant_coluna', p.rolname || ' em ' || r.nome || '.' || quote_ident(a.attname), pr,
         has_column_privilege(p.oid, r.oid, a.attnum, pr)::text
  from papeis p cross join rel r join pg_attribute a on a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped
  cross join unnest(array['SELECT','INSERT','UPDATE','REFERENCES']) pr
  where r.relkind in ('r','p','v','m','f')
  union all
  -- ACLs explícitas, de qualquer papel (ACL nula = a padrão do dono, acldefault); '*' = pode repassar
  select 'acl_esquema', case when e.grantee = 0 then 'PUBLIC' else pg_get_userbyid(e.grantee) end || ' em ' || n.nspname,
         e.privilege_type, string_agg(distinct case when e.is_grantable then 't*' else 't' end, ',')
  from espacos n cross join lateral aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) e
  where n.classe = 'aplicacao' group by 1, 2, 3
  union all
  select 'acl_relacao', case when e.grantee = 0 then 'PUBLIC' else pg_get_userbyid(e.grantee) end || ' em ' || r.nome,
         e.privilege_type, string_agg(distinct case when e.is_grantable then 't*' else 't' end, ',')
  from rel r cross join lateral aclexplode(coalesce(r.relacl,
         acldefault((case when r.relkind = 'S' then 's' else 'r' end)::"char", r.relowner))) e
  group by 1, 2, 3
  union all
  select 'acl_funcao', case when e.grantee = 0 then 'PUBLIC' else pg_get_userbyid(e.grantee) end || ' em ' || f.nome,
         e.privilege_type, string_agg(distinct case when e.is_grantable then 't*' else 't' end, ',')
  from fn f join pg_proc pp on pp.oid = f.oid
  cross join lateral aclexplode(coalesce(pp.proacl, acldefault('f', f.proowner))) e
  group by 1, 2, 3
  union all
  select 'grant_coluna_explicito', x.grantee_nome || ' em ' || r.nome || '.' || quote_ident(a.attname), x.privilege_type, 't'
  from rel r join pg_attribute a on a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped and a.attacl is not null
  cross join lateral (select case when e.grantee = 0 then 'PUBLIC' else pg_get_userbyid(e.grantee) end as grantee_nome, e.privilege_type
                      from aclexplode(a.attacl) e) x
  union all
  select 'grant_funcao', p.rolname || ' em ' || f.nome, 'EXECUTE', has_function_privilege(p.oid, f.oid, 'EXECUTE')::text
  from papeis p cross join fn f
  union all
  select 'grant_funcao', 'PUBLIC em ' || f.nome, 'EXECUTE_explicito',
         (f.oid in (select pp.oid from pg_proc pp where pp.proacl is null
                    or exists (select 1 from aclexplode(pp.proacl) e where e.grantee = 0 and e.privilege_type = 'EXECUTE')))::text
  from fn f
  union all
  -- privilégios padrão nos esquemas-alvo (e globais) dos papéis da aplicação
  select 'privilegio_padrao', pg_get_userbyid(d.defaclrole) || ' / ' || coalesce(n.nspname, '(global)') || ' / ' || d.defaclobjtype::text,
         case when e.grantee = 0 then 'PUBLIC' else pg_get_userbyid(e.grantee) end || ':' || e.privilege_type, 't'
  from pg_default_acl d left join pg_namespace n on n.oid = d.defaclnamespace cross join lateral aclexplode(d.defaclacl) e
  where n.nspname is null or n.nspname in (select nsp from alvo)
  union all
  -- papéis da aplicação: atributos e pertinência
  select 'papel', rolname, 'login', rolcanlogin::text from pg_roles where rolname in (select rolname from papeis)
  union all select 'papel', rolname, 'herda', rolinherit::text from pg_roles where rolname in (select rolname from papeis)
  union all select 'papel', rolname, 'bypassrls', rolbypassrls::text from pg_roles where rolname in (select rolname from papeis)
  union all select 'papel', rolname, 'superuser', rolsuper::text from pg_roles where rolname in (select rolname from papeis)
  union all select 'papel', rolname, 'createrole_createdb', rolcreaterole::text || '/' || rolcreatedb::text from pg_roles where rolname in (select rolname from papeis)
  union all
  select 'papel', m.rolname, 'membro_de', string_agg(g.rolname, ',' order by g.rolname)
  from pg_auth_members am join pg_roles m on m.oid = am.member join pg_roles g on g.oid = am.roleid
  where m.rolname in (select rolname from papeis) and g.rolname in (select rolname from papeis)
  group by m.rolname
  union all
  -- extensões (só o nome e o esquema)
  select 'extensao', e.extname, 'esquema', n.nspname from pg_extension e join pg_namespace n on n.oid = e.extnamespace
) t
order by 1, 2, 3;
commit;
