-- =====================================================================================================================
-- Catálogo normalizado do esquema (18/12), igual nos dois lados (banco local e homologação). SÓ LEITURA: roda numa
-- transação READ ONLY e não cria nada (nem tabela temporária). Saída: uma linha por fato, separada por TAB:
--   categoria <TAB> objeto <TAB> atributo <TAB> valor
-- Código (corpo de função, expressão de política, definição de view/índice/constraint/default) sai só como md5 do
-- texto normalizado: o comparador diz "difere", nunca o conteúdo. Nenhuma linha de tabela é lida (sem dados).
-- Variável: :'esquemas' = lista separada por vírgula (ex.: public,catalogo,limites).
-- =====================================================================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\pset fieldsep '\t'
begin transaction isolation level repeatable read read only;
select 'guarda', 'transacao', 'read_only', current_setting('transaction_read_only');

with alvo as (select unnest(string_to_array(:'esquemas', ',')) as nsp),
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
  -- esquemas
  select 'esquema'::text as cat, n.nspname::text as obj, 'existe'::text as atr, 't'::text as val from pg_namespace n where n.nspname in (select nsp from alvo)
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
  from papeis p cross join rel r cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) pr
  where r.relkind in ('r','p','v','m','f')
  union all
  select 'grant_sequencia', p.rolname || ' em ' || r.nome, pr, has_sequence_privilege(p.oid, r.oid, pr)::text
  from papeis p cross join rel r cross join unnest(array['USAGE','SELECT','UPDATE']) pr where r.relkind = 'S'
  union all
  select 'grant_coluna_explicito', x.grantee_nome || ' em ' || r.nome || '.' || quote_ident(a.attname), x.privilege_type, 't'
  from rel r join pg_attribute a on a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped and a.attacl is not null
  cross join lateral (select coalesce(nullif(pg_get_userbyid(e.grantee), '-'), 'PUBLIC') as grantee_nome, e.privilege_type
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
         coalesce(nullif(pg_get_userbyid(e.grantee), '-'), 'PUBLIC') || ':' || e.privilege_type, 't'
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
