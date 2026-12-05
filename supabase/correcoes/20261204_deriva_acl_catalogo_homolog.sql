-- =====================================================================================================================
-- CORREÇÃO DE DERIVA (homologação, 04/12/2026), versão 2 (parecer do ChatGPT sobre o #80). NÃO APLICAR sem revisão do
-- ChatGPT (GOV-01) e OK do Alfredo. Só pela ação do wrapper (scripts/banco/supabase-alvo.sh homolog corrigir), nunca
-- pelo SQL Editor.
--
-- Incidente (ADR-064 do cofre): em 04/12, à noite, durante a investigação do 401 do E2E, foram rodados à mão no SQL
-- Editor do chefe-paulista-homolog: GRANT USAGE ON SCHEMA catalogo TO anon, authenticated; GRANT SELECT ON ALL TABLES IN
-- SCHEMA catalogo TO anon, authenticated; GRANT SELECT ON public.vw_bairros_web TO anon, authenticated (este sem efeito).
--
-- Como o script compara (falha fechado; qualquer diferença = exceção, e a transação inteira volta):
--   _retrato = o estado inteiro do catalogo em linhas canônicas, uma por item, ordenadas (C), SEM EXCEPT na decisão
--   (a comparação é de array ordenado: duplicata conta). Entra:
--     - ACL do schema (nspacl) e de cada relação (relacl), um aclitem INTEIRO por linha (grantee=privilégios/grantor,
--       com o * da grant option); NULL quando não há ACL;
--     - toda relação do catalogo (tabela, view, matview, foreign, partitioned, sequence) com tipo e dono: relação a mais
--       ou a menos muda o retrato;
--     - todo privilégio de coluna (attacl) das relações do catalogo, de qualquer grantee;
--     - privilégios padrão (pg_default_acl) do catalogo e os globais;
--     - as roles de que anon, authenticated e service_role são membros, direta ou indiretamente (pg_has_role MEMBER), e se
--       herdam os privilégios (USAGE): membership inesperada muda o retrato;
--     - o acesso EFETIVO de anon, authenticated, service_role e PUBLIC (has_schema_privilege, has_table_privilege,
--       has_any_column_privilege, has_sequence_privilege), que já conta o herdado por membership;
--     - dono e ACL da public.vw_bairros_web.
--   _antes  = retrato medido na homologação em 04/12 (só leitura), literal: o estado "com deriva".
--   _depois = _antes sem os aclitems da deriva (anon=U no schema; anon=r nas 25 relações; authenticated=r em canais,
--             limites_sabores, lojas, mapeamento_legado, variacoes) e com o efetivo correspondente. Conferido contra a
--             conferência de referência de depois da re-carga 298343d (seções 2a, 2b, 2d, 3a e 3d): sem diferença.
--
-- O que muda, e só isto (cada relação nomeada; sem CASCADE, sem ALL TABLES; não toca em public, funções nem roles):
--   1. REVOKE USAGE ON SCHEMA catalogo FROM anon;
--   2. REVOKE SELECT nas 25 relações do catalogo FROM anon;
--   3. REVOKE SELECT em canais, limites_sabores, lojas, mapeamento_legado, variacoes FROM authenticated.
-- Na produção o catalogo ainda não existe: a pré-condição aborta.
-- =====================================================================================================================
\set ON_ERROR_STOP on
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

create temp view _retrato as
with rels as (
  select c.oid, c.relname::text as nome, c.relkind::text as tipo, c.relacl, c.relowner
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'catalogo' and c.relkind in ('r','v','m','f','p','S')
), papeis(rol) as (values ('anon'), ('authenticated'), ('service_role'), ('public')),
privs(p) as (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER'), ('MAINTAIN'))
select linha from (
  select 'pg|' || (current_setting('server_version_num')::int / 10000)::text as linha
  union all
  select 'schema|catalogo|dono=' || pg_get_userbyid(nspowner) from pg_namespace where nspname = 'catalogo'
  union all
  select 'schema_acl|catalogo|' || coalesce(a::text, 'NULL')
    from pg_namespace s left join lateral unnest(s.nspacl) a on true where s.nspname = 'catalogo'
  union all
  select 'rel|' || nome || '|' || tipo || '|dono=' || pg_get_userbyid(relowner) from rels
  union all
  select 'rel_acl|' || r.nome || '|' || coalesce(a::text, 'NULL') from rels r left join lateral unnest(r.relacl) a on true
  union all
  select 'col_acl|' || r.nome || '.' || at.attname || '|' || a::text
    from rels r join pg_attribute at on at.attrelid = r.oid and at.attnum > 0 and not at.attisdropped
    cross join lateral unnest(at.attacl) a
  union all
  select 'defacl|' || pg_get_userbyid(d.defaclrole) || '|' || coalesce(n.nspname, '(todos)') || '|' || d.defaclobjtype::text || '|' || a::text
    from pg_default_acl d left join pg_namespace n on n.oid = d.defaclnamespace cross join lateral unnest(d.defaclacl) a
   where d.defaclnamespace = 0 or n.nspname = 'catalogo'
  union all
  select 'membro|' || p.rol || '|' || g.rolname || '|usage=' || pg_has_role(p.rol, g.oid, 'USAGE')::text
    from papeis p join pg_roles g on g.rolname <> p.rol and p.rol <> 'public' and pg_has_role(p.rol, g.oid, 'MEMBER')
  union all
  select 'efetivo|' || p.rol || '|schema catalogo|' || coalesce(nullif(concat_ws(',',
           case when has_schema_privilege(p.rol, 'catalogo', 'USAGE') then 'USAGE' end,
           case when has_schema_privilege(p.rol, 'catalogo', 'CREATE') then 'CREATE' end), ''), '-')
    from papeis p
  union all
  select 'efetivo|' || p.rol || '|' || r.nome || '|' || coalesce(nullif(case when r.tipo = 'S' then concat_ws(',',
             case when has_sequence_privilege(p.rol, r.oid, 'USAGE') then 'USAGE' end,
             case when has_sequence_privilege(p.rol, r.oid, 'SELECT') then 'SELECT' end,
             case when has_sequence_privilege(p.rol, r.oid, 'UPDATE') then 'UPDATE' end)
           else (select string_agg(case when has_table_privilege(p.rol, r.oid, pv.p) then pv.p
                                        when pv.p in ('SELECT','INSERT','UPDATE','REFERENCES')
                                             and has_any_column_privilege(p.rol, r.oid, pv.p) then 'col:' || pv.p end, ',' order by pv.p)
                   from privs pv where pv.p <> 'MAINTAIN' or current_setting('server_version_num')::int >= 170000) end, ''), '-')
    from papeis p cross join rels r
  union all
  select 'vw_bairros_web|dono=' || pg_get_userbyid(relowner) || '|acl=' || coalesce(relacl::text, 'NULL')
    from pg_class where oid = to_regclass('public.vw_bairros_web')
) t order by linha collate "C";

create temp table _antes (linha text not null) on commit drop;
insert into _antes (linha) values
  ('col_acl|bairros.ativo|vw_bairros_web_dono=r/postgres'),
  ('col_acl|bairros.cidade|vw_bairros_web_dono=r/postgres'),
  ('col_acl|bairros.id|vw_bairros_web_dono=r/postgres'),
  ('col_acl|bairros.loja_id|vw_bairros_web_dono=r/postgres'),
  ('col_acl|bairros.nome|vw_bairros_web_dono=r/postgres'),
  ('col_acl|bairros.polo_id|vw_bairros_web_dono=r/postgres'),
  ('col_acl|bairros.taxa|vw_bairros_web_dono=r/postgres'),
  ('col_acl|lojas.ativo|vw_bairros_web_dono=r/postgres'),
  ('col_acl|lojas.id|vw_bairros_web_dono=r/postgres'),
  ('efetivo|anon|bairros|SELECT'),
  ('efetivo|anon|canais|SELECT'),
  ('efetivo|anon|categorias|SELECT'),
  ('efetivo|anon|combo_itens|SELECT'),
  ('efetivo|anon|combos|SELECT'),
  ('efetivo|anon|cupons|SELECT'),
  ('efetivo|anon|ficha_base|SELECT'),
  ('efetivo|anon|ficha_produto|SELECT'),
  ('efetivo|anon|fornecedores|SELECT'),
  ('efetivo|anon|grupos_opcoes|SELECT'),
  ('efetivo|anon|horarios|SELECT'),
  ('efetivo|anon|insumos|SELECT'),
  ('efetivo|anon|inventario_inicial|SELECT'),
  ('efetivo|anon|limites_sabores|SELECT'),
  ('efetivo|anon|lojas|SELECT'),
  ('efetivo|anon|mapeamento_legado|SELECT'),
  ('efetivo|anon|membros_loja|SELECT'),
  ('efetivo|anon|movimentos_estoque|SELECT'),
  ('efetivo|anon|opcoes|SELECT'),
  ('efetivo|anon|parametros_custo|SELECT'),
  ('efetivo|anon|precos_produto_canal|SELECT'),
  ('efetivo|anon|produtos|SELECT'),
  ('efetivo|anon|receitas_producao|SELECT'),
  ('efetivo|anon|schema catalogo|USAGE'),
  ('efetivo|anon|variacoes|SELECT'),
  ('efetivo|anon|vw_saldo_estoque|SELECT'),
  ('efetivo|authenticated|bairros|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|canais|SELECT'),
  ('efetivo|authenticated|categorias|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|combo_itens|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|combos|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|cupons|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|ficha_base|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|ficha_produto|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|fornecedores|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|grupos_opcoes|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|horarios|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|insumos|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|inventario_inicial|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|limites_sabores|SELECT'),
  ('efetivo|authenticated|lojas|SELECT'),
  ('efetivo|authenticated|mapeamento_legado|SELECT'),
  ('efetivo|authenticated|membros_loja|SELECT'),
  ('efetivo|authenticated|movimentos_estoque|SELECT'),
  ('efetivo|authenticated|opcoes|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|parametros_custo|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|precos_produto_canal|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|produtos|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|receitas_producao|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|schema catalogo|USAGE'),
  ('efetivo|authenticated|variacoes|SELECT'),
  ('efetivo|authenticated|vw_saldo_estoque|SELECT'),
  ('efetivo|public|bairros|-'),
  ('efetivo|public|canais|-'),
  ('efetivo|public|categorias|-'),
  ('efetivo|public|combo_itens|-'),
  ('efetivo|public|combos|-'),
  ('efetivo|public|cupons|-'),
  ('efetivo|public|ficha_base|-'),
  ('efetivo|public|ficha_produto|-'),
  ('efetivo|public|fornecedores|-'),
  ('efetivo|public|grupos_opcoes|-'),
  ('efetivo|public|horarios|-'),
  ('efetivo|public|insumos|-'),
  ('efetivo|public|inventario_inicial|-'),
  ('efetivo|public|limites_sabores|-'),
  ('efetivo|public|lojas|-'),
  ('efetivo|public|mapeamento_legado|-'),
  ('efetivo|public|membros_loja|-'),
  ('efetivo|public|movimentos_estoque|-'),
  ('efetivo|public|opcoes|-'),
  ('efetivo|public|parametros_custo|-'),
  ('efetivo|public|precos_produto_canal|-'),
  ('efetivo|public|produtos|-'),
  ('efetivo|public|receitas_producao|-'),
  ('efetivo|public|schema catalogo|-'),
  ('efetivo|public|variacoes|-'),
  ('efetivo|public|vw_saldo_estoque|-'),
  ('efetivo|service_role|bairros|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|canais|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|categorias|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|combo_itens|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|combos|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|cupons|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|ficha_base|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|ficha_produto|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|fornecedores|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|grupos_opcoes|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|horarios|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|insumos|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|inventario_inicial|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|limites_sabores|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|lojas|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|mapeamento_legado|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|membros_loja|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|movimentos_estoque|INSERT,SELECT'),
  ('efetivo|service_role|opcoes|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|parametros_custo|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|precos_produto_canal|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|produtos|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|receitas_producao|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|schema catalogo|USAGE'),
  ('efetivo|service_role|variacoes|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|vw_saldo_estoque|SELECT'),
  ('pg|17'),
  ('rel_acl|bairros|anon=r/postgres'),
  ('rel_acl|bairros|authenticated=arwd/postgres'),
  ('rel_acl|bairros|postgres=arwdDxtm/postgres'),
  ('rel_acl|bairros|service_role=arwdDxtm/postgres'),
  ('rel_acl|canais|anon=r/postgres'),
  ('rel_acl|canais|authenticated=r/postgres'),
  ('rel_acl|canais|postgres=arwdDxtm/postgres'),
  ('rel_acl|canais|service_role=arwdDxtm/postgres'),
  ('rel_acl|categorias|anon=r/postgres'),
  ('rel_acl|categorias|authenticated=arwd/postgres'),
  ('rel_acl|categorias|postgres=arwdDxtm/postgres'),
  ('rel_acl|categorias|service_role=arwdDxtm/postgres'),
  ('rel_acl|combo_itens|anon=r/postgres'),
  ('rel_acl|combo_itens|authenticated=arwd/postgres'),
  ('rel_acl|combo_itens|postgres=arwdDxtm/postgres'),
  ('rel_acl|combo_itens|service_role=arwdDxtm/postgres'),
  ('rel_acl|combos|anon=r/postgres'),
  ('rel_acl|combos|authenticated=arwd/postgres'),
  ('rel_acl|combos|postgres=arwdDxtm/postgres'),
  ('rel_acl|combos|service_role=arwdDxtm/postgres'),
  ('rel_acl|cupons|anon=r/postgres'),
  ('rel_acl|cupons|authenticated=arwd/postgres'),
  ('rel_acl|cupons|postgres=arwdDxtm/postgres'),
  ('rel_acl|cupons|service_role=arwdDxtm/postgres'),
  ('rel_acl|ficha_base|anon=r/postgres'),
  ('rel_acl|ficha_base|authenticated=arwd/postgres'),
  ('rel_acl|ficha_base|postgres=arwdDxtm/postgres'),
  ('rel_acl|ficha_base|service_role=arwdDxtm/postgres'),
  ('rel_acl|ficha_produto|anon=r/postgres'),
  ('rel_acl|ficha_produto|authenticated=arwd/postgres'),
  ('rel_acl|ficha_produto|postgres=arwdDxtm/postgres'),
  ('rel_acl|ficha_produto|service_role=arwdDxtm/postgres'),
  ('rel_acl|fornecedores|anon=r/postgres'),
  ('rel_acl|fornecedores|authenticated=arwd/postgres'),
  ('rel_acl|fornecedores|postgres=arwdDxtm/postgres'),
  ('rel_acl|fornecedores|service_role=arwdDxtm/postgres'),
  ('rel_acl|grupos_opcoes|anon=r/postgres'),
  ('rel_acl|grupos_opcoes|authenticated=arwd/postgres'),
  ('rel_acl|grupos_opcoes|postgres=arwdDxtm/postgres'),
  ('rel_acl|grupos_opcoes|service_role=arwdDxtm/postgres'),
  ('rel_acl|horarios|anon=r/postgres'),
  ('rel_acl|horarios|authenticated=arwd/postgres'),
  ('rel_acl|horarios|postgres=arwdDxtm/postgres'),
  ('rel_acl|horarios|service_role=arwdDxtm/postgres'),
  ('rel_acl|insumos|anon=r/postgres'),
  ('rel_acl|insumos|authenticated=arwd/postgres'),
  ('rel_acl|insumos|postgres=arwdDxtm/postgres'),
  ('rel_acl|insumos|service_role=arwdDxtm/postgres'),
  ('rel_acl|inventario_inicial|anon=r/postgres'),
  ('rel_acl|inventario_inicial|authenticated=arwd/postgres'),
  ('rel_acl|inventario_inicial|postgres=arwdDxtm/postgres'),
  ('rel_acl|inventario_inicial|service_role=arwdDxtm/postgres'),
  ('rel_acl|limites_sabores|anon=r/postgres'),
  ('rel_acl|limites_sabores|authenticated=r/postgres'),
  ('rel_acl|limites_sabores|postgres=arwdDxtm/postgres'),
  ('rel_acl|limites_sabores|service_role=arwdDxtm/postgres'),
  ('rel_acl|lojas|anon=r/postgres'),
  ('rel_acl|lojas|authenticated=r/postgres'),
  ('rel_acl|lojas|postgres=arwdDxtm/postgres'),
  ('rel_acl|lojas|service_role=arwdDxtm/postgres'),
  ('rel_acl|mapeamento_legado|anon=r/postgres'),
  ('rel_acl|mapeamento_legado|authenticated=r/postgres'),
  ('rel_acl|mapeamento_legado|postgres=arwdDxtm/postgres'),
  ('rel_acl|mapeamento_legado|service_role=arwdDxtm/postgres'),
  ('rel_acl|membros_loja|anon=r/postgres'),
  ('rel_acl|membros_loja|authenticated=r/postgres'),
  ('rel_acl|membros_loja|postgres=arwdDxtm/postgres'),
  ('rel_acl|membros_loja|service_role=arwdDxtm/postgres'),
  ('rel_acl|movimentos_estoque|anon=r/postgres'),
  ('rel_acl|movimentos_estoque|authenticated=r/postgres'),
  ('rel_acl|movimentos_estoque|postgres=arwdDxtm/postgres'),
  ('rel_acl|movimentos_estoque|service_role=ar/postgres'),
  ('rel_acl|opcoes|anon=r/postgres'),
  ('rel_acl|opcoes|authenticated=arwd/postgres'),
  ('rel_acl|opcoes|postgres=arwdDxtm/postgres'),
  ('rel_acl|opcoes|service_role=arwdDxtm/postgres'),
  ('rel_acl|parametros_custo|anon=r/postgres'),
  ('rel_acl|parametros_custo|authenticated=arwd/postgres'),
  ('rel_acl|parametros_custo|postgres=arwdDxtm/postgres'),
  ('rel_acl|parametros_custo|service_role=arwdDxtm/postgres'),
  ('rel_acl|precos_produto_canal|anon=r/postgres'),
  ('rel_acl|precos_produto_canal|authenticated=arwd/postgres'),
  ('rel_acl|precos_produto_canal|postgres=arwdDxtm/postgres'),
  ('rel_acl|precos_produto_canal|service_role=arwdDxtm/postgres'),
  ('rel_acl|produtos|anon=r/postgres'),
  ('rel_acl|produtos|authenticated=arwd/postgres'),
  ('rel_acl|produtos|postgres=arwdDxtm/postgres'),
  ('rel_acl|produtos|service_role=arwdDxtm/postgres'),
  ('rel_acl|receitas_producao|anon=r/postgres'),
  ('rel_acl|receitas_producao|authenticated=arwd/postgres'),
  ('rel_acl|receitas_producao|postgres=arwdDxtm/postgres'),
  ('rel_acl|receitas_producao|service_role=arwdDxtm/postgres'),
  ('rel_acl|variacoes|anon=r/postgres'),
  ('rel_acl|variacoes|authenticated=r/postgres'),
  ('rel_acl|variacoes|postgres=arwdDxtm/postgres'),
  ('rel_acl|variacoes|service_role=arwdDxtm/postgres'),
  ('rel_acl|vw_saldo_estoque|anon=r/postgres'),
  ('rel_acl|vw_saldo_estoque|authenticated=r/postgres'),
  ('rel_acl|vw_saldo_estoque|postgres=arwdDxtm/postgres'),
  ('rel_acl|vw_saldo_estoque|service_role=r/postgres'),
  ('rel|bairros|r|dono=postgres'),
  ('rel|canais|r|dono=postgres'),
  ('rel|categorias|r|dono=postgres'),
  ('rel|combo_itens|r|dono=postgres'),
  ('rel|combos|r|dono=postgres'),
  ('rel|cupons|r|dono=postgres'),
  ('rel|ficha_base|r|dono=postgres'),
  ('rel|ficha_produto|r|dono=postgres'),
  ('rel|fornecedores|r|dono=postgres'),
  ('rel|grupos_opcoes|r|dono=postgres'),
  ('rel|horarios|r|dono=postgres'),
  ('rel|insumos|r|dono=postgres'),
  ('rel|inventario_inicial|r|dono=postgres'),
  ('rel|limites_sabores|r|dono=postgres'),
  ('rel|lojas|r|dono=postgres'),
  ('rel|mapeamento_legado|r|dono=postgres'),
  ('rel|membros_loja|r|dono=postgres'),
  ('rel|movimentos_estoque|r|dono=postgres'),
  ('rel|opcoes|r|dono=postgres'),
  ('rel|parametros_custo|r|dono=postgres'),
  ('rel|precos_produto_canal|r|dono=postgres'),
  ('rel|produtos|r|dono=postgres'),
  ('rel|receitas_producao|r|dono=postgres'),
  ('rel|variacoes|r|dono=postgres'),
  ('rel|vw_saldo_estoque|v|dono=postgres'),
  ('schema_acl|catalogo|anon=U/postgres'),
  ('schema_acl|catalogo|authenticated=U/postgres'),
  ('schema_acl|catalogo|postgres=UC/postgres'),
  ('schema_acl|catalogo|service_role=U/postgres'),
  ('schema_acl|catalogo|vw_bairros_web_dono=U/postgres'),
  ('schema|catalogo|dono=postgres'),
  ('vw_bairros_web|dono=vw_bairros_web_dono|acl={vw_bairros_web_dono=arwdDxtm/vw_bairros_web_dono,anon=r/vw_bairros_web_dono,authenticated=r/vw_bairros_web_dono,service_role=r/vw_bairros_web_dono}');

create temp table _depois (linha text not null) on commit drop;
insert into _depois (linha) values
  ('col_acl|bairros.ativo|vw_bairros_web_dono=r/postgres'),
  ('col_acl|bairros.cidade|vw_bairros_web_dono=r/postgres'),
  ('col_acl|bairros.id|vw_bairros_web_dono=r/postgres'),
  ('col_acl|bairros.loja_id|vw_bairros_web_dono=r/postgres'),
  ('col_acl|bairros.nome|vw_bairros_web_dono=r/postgres'),
  ('col_acl|bairros.polo_id|vw_bairros_web_dono=r/postgres'),
  ('col_acl|bairros.taxa|vw_bairros_web_dono=r/postgres'),
  ('col_acl|lojas.ativo|vw_bairros_web_dono=r/postgres'),
  ('col_acl|lojas.id|vw_bairros_web_dono=r/postgres'),
  ('efetivo|anon|bairros|-'),
  ('efetivo|anon|canais|-'),
  ('efetivo|anon|categorias|-'),
  ('efetivo|anon|combo_itens|-'),
  ('efetivo|anon|combos|-'),
  ('efetivo|anon|cupons|-'),
  ('efetivo|anon|ficha_base|-'),
  ('efetivo|anon|ficha_produto|-'),
  ('efetivo|anon|fornecedores|-'),
  ('efetivo|anon|grupos_opcoes|-'),
  ('efetivo|anon|horarios|-'),
  ('efetivo|anon|insumos|-'),
  ('efetivo|anon|inventario_inicial|-'),
  ('efetivo|anon|limites_sabores|-'),
  ('efetivo|anon|lojas|-'),
  ('efetivo|anon|mapeamento_legado|-'),
  ('efetivo|anon|membros_loja|-'),
  ('efetivo|anon|movimentos_estoque|-'),
  ('efetivo|anon|opcoes|-'),
  ('efetivo|anon|parametros_custo|-'),
  ('efetivo|anon|precos_produto_canal|-'),
  ('efetivo|anon|produtos|-'),
  ('efetivo|anon|receitas_producao|-'),
  ('efetivo|anon|schema catalogo|-'),
  ('efetivo|anon|variacoes|-'),
  ('efetivo|anon|vw_saldo_estoque|-'),
  ('efetivo|authenticated|bairros|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|canais|-'),
  ('efetivo|authenticated|categorias|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|combo_itens|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|combos|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|cupons|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|ficha_base|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|ficha_produto|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|fornecedores|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|grupos_opcoes|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|horarios|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|insumos|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|inventario_inicial|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|limites_sabores|-'),
  ('efetivo|authenticated|lojas|-'),
  ('efetivo|authenticated|mapeamento_legado|-'),
  ('efetivo|authenticated|membros_loja|SELECT'),
  ('efetivo|authenticated|movimentos_estoque|SELECT'),
  ('efetivo|authenticated|opcoes|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|parametros_custo|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|precos_produto_canal|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|produtos|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|receitas_producao|DELETE,INSERT,SELECT,UPDATE'),
  ('efetivo|authenticated|schema catalogo|USAGE'),
  ('efetivo|authenticated|variacoes|-'),
  ('efetivo|authenticated|vw_saldo_estoque|SELECT'),
  ('efetivo|public|bairros|-'),
  ('efetivo|public|canais|-'),
  ('efetivo|public|categorias|-'),
  ('efetivo|public|combo_itens|-'),
  ('efetivo|public|combos|-'),
  ('efetivo|public|cupons|-'),
  ('efetivo|public|ficha_base|-'),
  ('efetivo|public|ficha_produto|-'),
  ('efetivo|public|fornecedores|-'),
  ('efetivo|public|grupos_opcoes|-'),
  ('efetivo|public|horarios|-'),
  ('efetivo|public|insumos|-'),
  ('efetivo|public|inventario_inicial|-'),
  ('efetivo|public|limites_sabores|-'),
  ('efetivo|public|lojas|-'),
  ('efetivo|public|mapeamento_legado|-'),
  ('efetivo|public|membros_loja|-'),
  ('efetivo|public|movimentos_estoque|-'),
  ('efetivo|public|opcoes|-'),
  ('efetivo|public|parametros_custo|-'),
  ('efetivo|public|precos_produto_canal|-'),
  ('efetivo|public|produtos|-'),
  ('efetivo|public|receitas_producao|-'),
  ('efetivo|public|schema catalogo|-'),
  ('efetivo|public|variacoes|-'),
  ('efetivo|public|vw_saldo_estoque|-'),
  ('efetivo|service_role|bairros|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|canais|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|categorias|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|combo_itens|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|combos|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|cupons|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|ficha_base|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|ficha_produto|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|fornecedores|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|grupos_opcoes|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|horarios|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|insumos|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|inventario_inicial|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|limites_sabores|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|lojas|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|mapeamento_legado|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|membros_loja|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|movimentos_estoque|INSERT,SELECT'),
  ('efetivo|service_role|opcoes|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|parametros_custo|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|precos_produto_canal|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|produtos|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|receitas_producao|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|schema catalogo|USAGE'),
  ('efetivo|service_role|variacoes|DELETE,INSERT,MAINTAIN,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE'),
  ('efetivo|service_role|vw_saldo_estoque|SELECT'),
  ('pg|17'),
  ('rel_acl|bairros|authenticated=arwd/postgres'),
  ('rel_acl|bairros|postgres=arwdDxtm/postgres'),
  ('rel_acl|bairros|service_role=arwdDxtm/postgres'),
  ('rel_acl|canais|postgres=arwdDxtm/postgres'),
  ('rel_acl|canais|service_role=arwdDxtm/postgres'),
  ('rel_acl|categorias|authenticated=arwd/postgres'),
  ('rel_acl|categorias|postgres=arwdDxtm/postgres'),
  ('rel_acl|categorias|service_role=arwdDxtm/postgres'),
  ('rel_acl|combo_itens|authenticated=arwd/postgres'),
  ('rel_acl|combo_itens|postgres=arwdDxtm/postgres'),
  ('rel_acl|combo_itens|service_role=arwdDxtm/postgres'),
  ('rel_acl|combos|authenticated=arwd/postgres'),
  ('rel_acl|combos|postgres=arwdDxtm/postgres'),
  ('rel_acl|combos|service_role=arwdDxtm/postgres'),
  ('rel_acl|cupons|authenticated=arwd/postgres'),
  ('rel_acl|cupons|postgres=arwdDxtm/postgres'),
  ('rel_acl|cupons|service_role=arwdDxtm/postgres'),
  ('rel_acl|ficha_base|authenticated=arwd/postgres'),
  ('rel_acl|ficha_base|postgres=arwdDxtm/postgres'),
  ('rel_acl|ficha_base|service_role=arwdDxtm/postgres'),
  ('rel_acl|ficha_produto|authenticated=arwd/postgres'),
  ('rel_acl|ficha_produto|postgres=arwdDxtm/postgres'),
  ('rel_acl|ficha_produto|service_role=arwdDxtm/postgres'),
  ('rel_acl|fornecedores|authenticated=arwd/postgres'),
  ('rel_acl|fornecedores|postgres=arwdDxtm/postgres'),
  ('rel_acl|fornecedores|service_role=arwdDxtm/postgres'),
  ('rel_acl|grupos_opcoes|authenticated=arwd/postgres'),
  ('rel_acl|grupos_opcoes|postgres=arwdDxtm/postgres'),
  ('rel_acl|grupos_opcoes|service_role=arwdDxtm/postgres'),
  ('rel_acl|horarios|authenticated=arwd/postgres'),
  ('rel_acl|horarios|postgres=arwdDxtm/postgres'),
  ('rel_acl|horarios|service_role=arwdDxtm/postgres'),
  ('rel_acl|insumos|authenticated=arwd/postgres'),
  ('rel_acl|insumos|postgres=arwdDxtm/postgres'),
  ('rel_acl|insumos|service_role=arwdDxtm/postgres'),
  ('rel_acl|inventario_inicial|authenticated=arwd/postgres'),
  ('rel_acl|inventario_inicial|postgres=arwdDxtm/postgres'),
  ('rel_acl|inventario_inicial|service_role=arwdDxtm/postgres'),
  ('rel_acl|limites_sabores|postgres=arwdDxtm/postgres'),
  ('rel_acl|limites_sabores|service_role=arwdDxtm/postgres'),
  ('rel_acl|lojas|postgres=arwdDxtm/postgres'),
  ('rel_acl|lojas|service_role=arwdDxtm/postgres'),
  ('rel_acl|mapeamento_legado|postgres=arwdDxtm/postgres'),
  ('rel_acl|mapeamento_legado|service_role=arwdDxtm/postgres'),
  ('rel_acl|membros_loja|authenticated=r/postgres'),
  ('rel_acl|membros_loja|postgres=arwdDxtm/postgres'),
  ('rel_acl|membros_loja|service_role=arwdDxtm/postgres'),
  ('rel_acl|movimentos_estoque|authenticated=r/postgres'),
  ('rel_acl|movimentos_estoque|postgres=arwdDxtm/postgres'),
  ('rel_acl|movimentos_estoque|service_role=ar/postgres'),
  ('rel_acl|opcoes|authenticated=arwd/postgres'),
  ('rel_acl|opcoes|postgres=arwdDxtm/postgres'),
  ('rel_acl|opcoes|service_role=arwdDxtm/postgres'),
  ('rel_acl|parametros_custo|authenticated=arwd/postgres'),
  ('rel_acl|parametros_custo|postgres=arwdDxtm/postgres'),
  ('rel_acl|parametros_custo|service_role=arwdDxtm/postgres'),
  ('rel_acl|precos_produto_canal|authenticated=arwd/postgres'),
  ('rel_acl|precos_produto_canal|postgres=arwdDxtm/postgres'),
  ('rel_acl|precos_produto_canal|service_role=arwdDxtm/postgres'),
  ('rel_acl|produtos|authenticated=arwd/postgres'),
  ('rel_acl|produtos|postgres=arwdDxtm/postgres'),
  ('rel_acl|produtos|service_role=arwdDxtm/postgres'),
  ('rel_acl|receitas_producao|authenticated=arwd/postgres'),
  ('rel_acl|receitas_producao|postgres=arwdDxtm/postgres'),
  ('rel_acl|receitas_producao|service_role=arwdDxtm/postgres'),
  ('rel_acl|variacoes|postgres=arwdDxtm/postgres'),
  ('rel_acl|variacoes|service_role=arwdDxtm/postgres'),
  ('rel_acl|vw_saldo_estoque|authenticated=r/postgres'),
  ('rel_acl|vw_saldo_estoque|postgres=arwdDxtm/postgres'),
  ('rel_acl|vw_saldo_estoque|service_role=r/postgres'),
  ('rel|bairros|r|dono=postgres'),
  ('rel|canais|r|dono=postgres'),
  ('rel|categorias|r|dono=postgres'),
  ('rel|combo_itens|r|dono=postgres'),
  ('rel|combos|r|dono=postgres'),
  ('rel|cupons|r|dono=postgres'),
  ('rel|ficha_base|r|dono=postgres'),
  ('rel|ficha_produto|r|dono=postgres'),
  ('rel|fornecedores|r|dono=postgres'),
  ('rel|grupos_opcoes|r|dono=postgres'),
  ('rel|horarios|r|dono=postgres'),
  ('rel|insumos|r|dono=postgres'),
  ('rel|inventario_inicial|r|dono=postgres'),
  ('rel|limites_sabores|r|dono=postgres'),
  ('rel|lojas|r|dono=postgres'),
  ('rel|mapeamento_legado|r|dono=postgres'),
  ('rel|membros_loja|r|dono=postgres'),
  ('rel|movimentos_estoque|r|dono=postgres'),
  ('rel|opcoes|r|dono=postgres'),
  ('rel|parametros_custo|r|dono=postgres'),
  ('rel|precos_produto_canal|r|dono=postgres'),
  ('rel|produtos|r|dono=postgres'),
  ('rel|receitas_producao|r|dono=postgres'),
  ('rel|variacoes|r|dono=postgres'),
  ('rel|vw_saldo_estoque|v|dono=postgres'),
  ('schema_acl|catalogo|authenticated=U/postgres'),
  ('schema_acl|catalogo|postgres=UC/postgres'),
  ('schema_acl|catalogo|service_role=U/postgres'),
  ('schema_acl|catalogo|vw_bairros_web_dono=U/postgres'),
  ('schema|catalogo|dono=postgres'),
  ('vw_bairros_web|dono=vw_bairros_web_dono|acl={vw_bairros_web_dono=arwdDxtm/vw_bairros_web_dono,anon=r/vw_bairros_web_dono,authenticated=r/vw_bairros_web_dono,service_role=r/vw_bairros_web_dono}');

-- Compara o retrato atual com o esperado: arrays ordenados (duplicatas contam). As linhas de "falta"/"sobra" são só o
-- relatório da diferença.
create function pg_temp._comparar(etapa text, esperado text) returns void language plpgsql as $f$
declare atual text[]; quer text[]; dif text;
begin
  select coalesce(array_agg(linha order by linha collate "C"), '{}') into atual from _retrato;
  execute format('select coalesce(array_agg(linha order by linha collate "C"), ''{}'') from %I', esperado) into quer;
  if atual is distinct from quer then
    execute format($q$select string_agg(l, E'\n' order by l collate "C") from (
        (select '  falta: ' || linha as l from (select linha from %1$I except all select linha from _retrato) a)
        union all
        (select '  sobra: ' || linha from (select linha from _retrato except all select linha from %1$I) b)) d$q$,
      esperado) into dif;
    raise exception E'%: o estado do catalogo difere do esperado (% linhas atuais, % esperadas); a transação inteira volta, nada é mudado.\n%',
      etapa, cardinality(atual), cardinality(quer), dif;
  end if;
end $f$;

-- 0) Pré-condição: catalogo existe e o estado é EXATAMENTE o medido com a deriva.
do $$
begin
  if to_regnamespace('catalogo') is null then
    raise exception 'pré-condição: catalogo não existe (este script é só da homologação depois da Fase 1)';
  end if;
end $$;
select pg_temp._comparar('pré-condição', '_antes');

-- 1) a 3) Correção.
revoke usage on schema catalogo from anon;
revoke select on catalogo.bairros, catalogo.canais, catalogo.categorias, catalogo.combo_itens, catalogo.combos, catalogo.cupons, catalogo.ficha_base, catalogo.ficha_produto, catalogo.fornecedores, catalogo.grupos_opcoes, catalogo.horarios, catalogo.insumos, catalogo.inventario_inicial, catalogo.limites_sabores, catalogo.lojas, catalogo.mapeamento_legado, catalogo.membros_loja, catalogo.movimentos_estoque, catalogo.opcoes, catalogo.parametros_custo, catalogo.precos_produto_canal, catalogo.produtos, catalogo.receitas_producao, catalogo.variacoes, catalogo.vw_saldo_estoque
  from anon;
revoke select on catalogo.canais, catalogo.limites_sabores, catalogo.lojas, catalogo.mapeamento_legado, catalogo.variacoes
  from authenticated;

-- 4) Pós-condição: o estado é EXATAMENTE o de referência.
select pg_temp._comparar('pós-condição', '_depois');
select 'correção ok: retrato do catalogo igual ao de referência (' || count(*) || ' linhas)' from _retrato;

commit;
