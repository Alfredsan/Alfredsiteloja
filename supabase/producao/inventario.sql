-- =====================================================================================================================
-- PROD-01, etapa 1: INVENTÁRIO SÓ DE LEITURA (plano supabase/producao/plano-fase-producao.md, seções 4.1, 4.2 e 10.1).
-- Roda pelo scripts/banco/producao.sh inventario (psql -X -A -t -F '|', ON_ERROR_STOP), igual nos três lados:
-- produção ao vivo, backup restaurado no Postgres local e homologação. Só select em catálogo do Postgres, contagens e
-- impressões digitais (hash) das 8 tabelas do cardápio, SEM EXPORTAR linhas de dados pessoais ou de clientes (nada de
-- pedidos, auth.users etc.). Varreduras: a seção 12 lê todas as linhas das 8 tabelas do cardápio DENTRO do servidor
-- para gerar os hashes; a seção 90 faz count(*) nelas e em public.admins. Só hashes e contagens saem na evidência.
-- A transação é READ ONLY e termina em ROLLBACK.
-- Formato: cada seção começa por uma linha "== <id> <título>" (\echo); o roteiro calcula um SHA-256 por seção.
-- Seções marcadas "[fora do hash]" mudam com o uso (contagens, conexões) e não entram na comparação entre lados.
-- Ordem: toda consulta tem order by completo, com collate "C" nos textos (seção 4.3). Sem OIDs na saída.
-- Mudança neste arquivo: só por PR, e o SHA-256 dele entra na seção 3.4 do plano.
-- =====================================================================================================================
\set ON_ERROR_STOP on
begin transaction read only;

-- Aborta se a sessão não estiver só de leitura (transação E padrão da sessão: PGOPTIONS do roteiro).
do $$
begin
  if current_setting('transaction_read_only') <> 'on' then
    raise exception 'inventario: a transação não está READ ONLY; nada foi lido';
  end if;
  if current_setting('default_transaction_read_only') <> 'on' then
    raise exception 'inventario: a sessão não abriu com default_transaction_read_only=on (PGOPTIONS); nada foi lido';
  end if;
end $$;
set local statement_timeout = '30s';

\echo == 00 sessao
select 'read_only=' || current_setting('transaction_read_only') || ' default_read_only=' || current_setting('default_transaction_read_only');

-- ---- 9. Collation e versão ----------------------------------------------------------------------------------------
\echo == 09 versao-collation
select 'server_version_num=' || current_setting('server_version_num');
select format('datlocprovider=%s datcollate=%s datctype=%s', d.datlocprovider, d.datcollate, d.datctype)
  from pg_database d where d.datname = current_database();

-- ---- 1. Roles e vínculos -------------------------------------------------------------------------------------------
\echo == 01a roles
select concat_ws('|', r.rolname collate "C", r.rolsuper, r.rolinherit, r.rolcreaterole, r.rolcreatedb, r.rolcanlogin,
                 r.rolreplication, r.rolbypassrls, r.rolconnlimit, (r.rolvaliduntil is not null))
  from pg_roles r
 where r.rolname !~ '^pg_'
 order by r.rolname collate "C";

\echo == 01b vinculos
select concat_ws('|', m.member::regrole::text collate "C", m.roleid::regrole::text collate "C",
                 pg_get_userbyid(m.grantor) collate "C", m.admin_option, m.inherit_option, m.set_option)
  from pg_auth_members m
 where pg_get_userbyid(m.member) !~ '^pg_' and pg_get_userbyid(m.roleid) !~ '^pg_'
 order by 1;

\echo == 01c caminhos-indiretos
with recursive cadeia(origem, grupo, nivel, herda, assume, caminho) as (
  select o.rolname::text, m.roleid::regrole::text, 1, m.inherit_option, m.set_option, o.rolname || '>' || m.roleid::regrole::text
    from pg_roles o join pg_auth_members m on m.member = o.oid
   where o.rolname in ('anon', 'authenticated', 'service_role', 'authenticator', 'postgres', 'vw_bairros_web_dono')
  union all
  select c.origem, m.roleid::regrole::text, c.nivel + 1, c.herda and m.inherit_option, c.assume and m.set_option,
         c.caminho || '>' || m.roleid::regrole::text
    from cadeia c join pg_auth_members m on m.member = c.grupo::regrole
   where c.nivel < 10 and position('>' || m.roleid::regrole::text || '>' in c.caminho || '>') = 0
)
select concat_ws('|', origem, nivel, caminho, herda, assume) from cadeia order by origem collate "C", caminho collate "C";

-- ---- 2. Privilégios padrão (todos os schemas e os globais) ---------------------------------------------------------
\echo == 02 default-acl
select concat_ws('|', pg_get_userbyid(d.defaclrole) collate "C", coalesce(n.nspname, '(global)') collate "C", d.defaclobjtype,
                 pg_get_userbyid(a.grantor), case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,
                 a.privilege_type, a.is_grantable)
  from pg_default_acl d
  left join pg_namespace n on n.oid = d.defaclnamespace
  cross join lateral aclexplode(d.defaclacl) a
 order by 1;

-- ---- 3. ACLs de objetos existentes do public (tabelas, views, sequências, funções) ----------------------------------
\echo == 03a acl-relacoes-public
select concat_ws('|', c.relname collate "C", c.relkind, pg_get_userbyid(c.relowner),
                 case when c.relacl is null then 'acl-padrao' else 'acl' end,
                 pg_get_userbyid(a.grantor), case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,
                 a.privilege_type, a.is_grantable)
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  cross join lateral aclexplode(coalesce(c.relacl, acldefault((case when c.relkind = 'S' then 's' else 'r' end)::"char", c.relowner))) a
 where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f', 'S')
 order by 1;

\echo == 03b acl-colunas-public
select concat_ws('|', c.relname collate "C", at.attname collate "C",
                 case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end, a.privilege_type, a.is_grantable)
  from pg_attribute at
  join pg_class c on c.oid = at.attrelid
  join pg_namespace n on n.oid = c.relnamespace
  cross join lateral aclexplode(at.attacl) a
 where n.nspname = 'public' and at.attacl is not null and at.attnum > 0 and not at.attisdropped
 order by 1;

\echo == 03c acl-funcoes-public
select concat_ws('|', p.oid::regprocedure::text collate "C", pg_get_userbyid(p.proowner), p.prosecdef,
                 coalesce(array_to_string(p.proconfig, ','), '-'),
                 case when p.proacl is null then 'acl-padrao' else 'acl' end,
                 case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end, a.privilege_type, a.is_grantable)
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  cross join lateral aclexplode(coalesce(p.proacl, acldefault('f'::"char", p.proowner))) a
 where n.nspname = 'public'
 order by 1;

-- ---- 4. RLS completa -----------------------------------------------------------------------------------------------
\echo == 04a rls-tabelas
select concat_ws('|', n.nspname collate "C", c.relname collate "C", c.relrowsecurity, c.relforcerowsecurity)
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname in ('public', 'catalogo') and c.relkind in ('r', 'p')
 order by 1;

\echo == 04b politicas
select concat_ws('|', p.schemaname collate "C", p.tablename collate "C", p.policyname collate "C", p.cmd, p.permissive,
                 array_to_string(array(select x from unnest(p.roles) x order by x collate "C"), ','),
                 coalesce(p.qual, '-'), coalesce(p.with_check, '-'))
  from pg_policies p
 where p.schemaname in ('public', 'catalogo')
 order by 1;

-- ---- 5. Triggers nas 8 tabelas da carga (sem os internos de chave estrangeira) ------------------------------------
\echo == 05 triggers-8-tabelas
select concat_ws('|', c.relname collate "C", t.tgname collate "C", t.tgenabled, pg_get_triggerdef(t.oid, true))
  from pg_trigger t
  join pg_class c on c.oid = t.tgrelid
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and not t.tgisinternal
   and c.relname in ('loja', 'horarios', 'categorias', 'produtos', 'grupos_opcoes', 'opcoes', 'bairros', 'cupons')
 order by 1;

-- ---- 6. Publicações (realtime) -------------------------------------------------------------------------------------
\echo == 06a publicacoes
select concat_ws('|', p.pubname collate "C", pg_get_userbyid(p.pubowner), p.puballtables, p.pubinsert, p.pubupdate,
                 p.pubdelete, p.pubtruncate)
  from pg_publication p order by 1;

\echo == 06b publicacao-tabelas
select concat_ws('|', pt.pubname collate "C", pt.schemaname collate "C", pt.tablename collate "C",
                 coalesce(array_to_string(pt.attnames, ','), '(todas)'), coalesce(pt.rowfilter, '-'))
  from pg_publication_tables pt order by 1;

-- ---- 7. Objetos que as migrations vão criar ou mudar ---------------------------------------------------------------
\echo == 07a objetos-da-fase-1
select 'schema catalogo existe=' || exists (select 1 from pg_namespace where nspname = 'catalogo');
select 'view public.vw_bairros_web existe=' || (to_regclass('public.vw_bairros_web') is not null);
select 'role vw_bairros_web_dono existe=' || exists (select 1 from pg_roles where rolname = 'vw_bairros_web_dono');
select concat_ws('|', 'coluna loja_id', t.nome, exists (
         select 1 from pg_attribute a where a.attrelid = to_regclass('public.' || t.nome) and a.attname = 'loja_id'
            and not a.attisdropped))
  from unnest(array['bairros', 'categorias', 'cupons', 'grupos_opcoes', 'horarios', 'loja', 'opcoes', 'produtos']) t(nome)
 order by t.nome collate "C";
select 'constraint loja_loja_id_key existe=' || exists (
         select 1 from pg_constraint k join pg_namespace n on n.oid = k.connamespace
          where n.nspname = 'public' and k.conname = 'loja_loja_id_key');
select concat_ws('|', 'indice', c.relname collate "C")
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind = 'i' and c.relname like '%\_loja\_idx'
 order by 1;

\echo == 07b assinaturas
select concat_ws('|', p.oid::regprocedure::text collate "C", pg_get_function_result(p.oid), pg_get_userbyid(p.proowner),
                 p.prosecdef, coalesce(array_to_string(p.proconfig, ','), '-'))
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where (n.nspname = 'public' and p.proname in ('salvar_loja', 'fn_cotar_pedido', 'is_admin'))
    or (n.nspname = 'catalogo' and p.proname = 'fn_papel_na_loja')
 order by 1;

\echo == 07c btree_gist
select coalesce((select concat_ws('|', 'btree_gist', e.extversion, n.nspname,
                   (select count(*) from pg_depend d where d.refclassid = 'pg_extension'::regclass and d.refobjid = e.oid
                      and d.deptype = 'n'))
                   from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'btree_gist'),
                'btree_gist|ausente');

-- ---- 8. Extensões e histórico de migrations -------------------------------------------------------------------------
\echo == 08a extensoes
select concat_ws('|', e.extname collate "C", e.extversion, n.nspname)
  from pg_extension e join pg_namespace n on n.oid = e.extnamespace order by 1;

\echo == 08b historico-migrations
select (to_regclass('supabase_migrations.schema_migrations') is not null) as tem_historico \gset
\if :tem_historico
select 'versao|' || version from supabase_migrations.schema_migrations order by version collate "C";
\else
select 'supabase_migrations.schema_migrations ausente';
\endif

-- ---- 10. Schemas expostos (o caminho SQL; o painel e a API são lidos à parte, seção 4.2 item 10) -------------------
\echo == 10a schemas-expostos
select 'authenticator ' || coalesce(
         (select string_agg(cfg, ' ' order by cfg collate "C")
            from pg_db_role_setting s join pg_roles r on r.oid = s.setrole, unnest(s.setconfig) cfg
           where r.rolname = 'authenticator' and cfg like 'pgrst.%'),
         '(sem pgrst.* no banco)');

\echo == 10b graphql
select coalesce((select 'pg_graphql|' || e.extversion || '|' || n.nspname
                   from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'pg_graphql'),
                'pg_graphql|desligada');
select (to_regnamespace('graphql_public') is not null) as tem_graphql_public \gset
\if :tem_graphql_public
select concat_ws('|', 'graphql_public usage', r.rol, has_schema_privilege(r.rol, 'graphql_public', 'USAGE'))
  from (values ('anon'), ('authenticated')) r(rol)
 where exists (select 1 from pg_roles where rolname = r.rol)
 order by 1;
select concat_ws('|', 'execute', p.oid::regprocedure::text collate "C", r.rol, has_function_privilege(r.rol, p.oid, 'EXECUTE'))
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  cross join (values ('anon'), ('authenticated')) r(rol)
 where n.nspname = 'graphql_public' and exists (select 1 from pg_roles where rolname = r.rol)
 order by 1;
\else
select 'graphql_public ausente';
\endif

-- ---- 11. Seções 1 e 2a-2d do conferencia/pos-aplicacao.sql (mesmas consultas, aqui sem o catalogo obrigatório) -----
\echo == 11-2a schemas-anon-authenticated
select concat_ws('|', n.nspname collate "C", r.rol, has_schema_privilege(r.rol, n.nspname, 'USAGE'),
                 has_schema_privilege(r.rol, n.nspname, 'CREATE'))
  from pg_namespace n cross join (values ('anon'), ('authenticated')) r(rol)
 where n.nspname in ('public', 'catalogo') and exists (select 1 from pg_roles where rolname = r.rol)
 order by 1;

\echo == 11-2b privilegio-efetivo
select concat_ws('|', n.nspname collate "C", c.relname collate "C", c.relkind,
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
   and exists (select 1 from pg_roles where rolname = r.rol)
 order by 1;

\echo == 11-2c funcoes-executaveis
select concat_ws('|', n.nspname collate "C", p.oid::regprocedure::text collate "C", r.rol)
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  cross join (values ('anon'), ('authenticated')) r(rol)
 where n.nspname in ('public', 'catalogo') and exists (select 1 from pg_roles where rolname = r.rol)
   and has_function_privilege(r.rol, p.oid, 'EXECUTE')
 order by 1;
-- (2d = seção 02, que cobre todos os schemas; seção 1 = 10a.)

-- ---- 10.1 A vw_bairros_web que já existe (definição, dono, ACL, dependências; sem ler as linhas) ------------------
\echo == 101 vw_bairros_web
select (to_regclass('public.vw_bairros_web') is not null) as tem_view \gset
\if :tem_view
select concat_ws('|', 'tipo', c.relkind, coalesce(array_to_string(c.reloptions, ','), '-'))
  from pg_class c where c.oid = 'public.vw_bairros_web'::regclass;
select 'definicao_sha256|' || encode(sha256(convert_to(pg_get_viewdef('public.vw_bairros_web'::regclass, true), 'UTF8')), 'hex');
select 'definicao|' || replace(pg_get_viewdef('public.vw_bairros_web'::regclass, true), E'\n', ' ');
select concat_ws('|', 'coluna', a.attnum, a.attname, format_type(a.atttypid, a.atttypmod))
  from pg_attribute a where a.attrelid = 'public.vw_bairros_web'::regclass and a.attnum > 0 and not a.attisdropped
 order by a.attnum;
select concat_ws('|', 'dono', r.rolname, r.rolcanlogin, r.rolbypassrls, r.rolsuper)
  from pg_class c join pg_roles r on r.oid = c.relowner where c.oid = 'public.vw_bairros_web'::regclass;
select concat_ws('|', 'acl', case when c.relacl is null then 'acl-padrao' else 'acl' end, pg_get_userbyid(a.grantor),
                 case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end, a.privilege_type, a.is_grantable)
  from pg_class c cross join lateral aclexplode(coalesce(c.relacl, acldefault('r'::"char", c.relowner))) a
 where c.oid = 'public.vw_bairros_web'::regclass
 order by 1;
select concat_ws('|', 'acl-coluna', at.attname, case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,
                 a.privilege_type)
  from pg_attribute at cross join lateral aclexplode(at.attacl) a
 where at.attrelid = 'public.vw_bairros_web'::regclass and at.attacl is not null
 order by 1;
-- de quem ela depende (pela regra de reescrita da view)
select distinct concat_ws('|', 'depende-de', d.refclassid::regclass::text,
                          case when d.refclassid = 'pg_class'::regclass then d.refobjid::regclass::text
                               when d.refclassid = 'pg_proc'::regclass then d.refobjid::regprocedure::text
                               else d.refobjid::text end,
                          case when d.refobjsubid > 0 and d.refclassid = 'pg_class'::regclass
                               then (select attname from pg_attribute where attrelid = d.refobjid and attnum = d.refobjsubid)
                               else '-' end)
  from pg_rewrite rw join pg_depend d on d.classid = 'pg_rewrite'::regclass and d.objid = rw.oid
 where rw.ev_class = 'public.vw_bairros_web'::regclass and d.refobjid <> 'public.vw_bairros_web'::regclass
 order by 1;
-- quem depende dela: views (pg_rewrite), funções que citam o nome (prosrc), políticas e publicações
select distinct concat_ws('|', 'dependente-view', rw.ev_class::regclass::text)
  from pg_depend d join pg_rewrite rw on d.classid = 'pg_rewrite'::regclass and d.objid = rw.oid
 where d.refobjid = 'public.vw_bairros_web'::regclass and rw.ev_class <> 'public.vw_bairros_web'::regclass
 order by 1;
select concat_ws('|', 'dependente-funcao', p.oid::regprocedure::text collate "C")
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where p.prosrc ilike '%vw\_bairros\_web%' and n.nspname not in ('pg_catalog', 'information_schema')
 order by 1;
select concat_ws('|', 'dependente-politica', schemaname, tablename, policyname)
  from pg_policies where coalesce(qual, '') ilike '%vw\_bairros\_web%' or coalesce(with_check, '') ilike '%vw\_bairros\_web%'
 order by 1;
select concat_ws('|', 'publicacao', pubname) from pg_publication_tables
 where schemaname = 'public' and tablename = 'vw_bairros_web' order by 1;
select 'comentario|' || coalesce(obj_description('public.vw_bairros_web'::regclass, 'pg_class'), '-');
\else
select 'vw_bairros_web ausente';
\endif

-- ---- 12. Impressão digital das 8 tabelas do cardápio do public (com e sem loja_id) ---------------------------------
-- Lê todas as linhas das 8 tabelas no servidor, mas só o hash sai. A versão "sem_loja_id" não pode mudar em etapa
-- nenhuma (seção 4.2, item 12).
\echo == 12 impressao-digital
select concat_ws('|', t.nome,
                 (xpath('/row/n/text()', query_to_xml(format(
                   'select encode(sha256(convert_to(coalesce(string_agg(x, E''\n'' order by x collate "C"), ''''), ''UTF8'')), ''hex'') as n
                      from (select to_jsonb(t)::text as x from public.%I t) s', t.nome), false, true, '')))[1]::text,
                 (xpath('/row/n/text()', query_to_xml(format(
                   'select encode(sha256(convert_to(coalesce(string_agg(x, E''\n'' order by x collate "C"), ''''), ''UTF8'')), ''hex'') as n
                      from (select (to_jsonb(t) - ''loja_id'')::text as x from public.%I t) s', t.nome), false, true, '')))[1]::text)
  from unnest(array['bairros', 'categorias', 'cupons', 'grupos_opcoes', 'horarios', 'loja', 'opcoes', 'produtos']) t(nome)
 where to_regclass('public.' || t.nome) is not null
 order by t.nome collate "C";

-- ---- [fora do hash] contagens e conexões ativas --------------------------------------------------------------------
-- count(*) nas 8 tabelas e em admins: só o número sai (nenhum user_id).
\echo == 90 contagens [fora do hash]
select concat_ws('|', t.nome,
                 (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', t.nome), false, true, '')))[1]::text)
  from unnest(array['bairros', 'categorias', 'cupons', 'grupos_opcoes', 'horarios', 'loja', 'opcoes', 'produtos', 'admins']) t(nome)
 where to_regclass('public.' || t.nome) is not null
 order by t.nome collate "C";

\echo == 91 conexoes-ativas [fora do hash]
-- só usuário, aplicação e estado; nunca o texto da consulta
select concat_ws('|', coalesce(usename, '-') collate "C", coalesce(nullif(application_name, ''), '-') collate "C",
                 coalesce(state, '-'), count(*))
  from pg_stat_activity
 where datname = current_database() and pid <> pg_backend_pid()
 group by usename, application_name, state
 order by 1;

\echo == fim
rollback;
