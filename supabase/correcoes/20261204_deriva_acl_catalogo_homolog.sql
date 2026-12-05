-- =====================================================================================================================
-- CORREÇÃO DE DERIVA (homologação, 04/12/2026) — NÃO APLICAR sem revisão do ChatGPT (GOV-01) e OK do Alfredo.
-- Só pela ação do wrapper (scripts/banco/supabase-alvo.sh), nunca pelo SQL Editor.
--
-- Deriva medida em 04/12 (conferência pos-aplicacao.sql, só leitura, comparada com a de depois da re-carga 298343d):
-- GRANTs feitos à mão no SQL Editor (GRANT USAGE ON SCHEMA catalogo TO anon, authenticated; GRANT SELECT ON ALL TABLES
-- IN SCHEMA catalogo TO anon, authenticated). O GRANT SELECT na public.vw_bairros_web não mudou nada (ACL igual à de
-- referência, concedente vw_bairros_web_dono).
--
-- O que este script faz, e só isto:
--   1. REVOKE USAGE ON SCHEMA catalogo FROM anon;
--   2. REVOKE SELECT nas 25 relações do catalogo FROM anon (o contrato não dá nada ao anon no catalogo);
--   3. REVOKE SELECT em 5 tabelas FROM authenticated: canais, limites_sabores, lojas, mapeamento_legado, variacoes.
--      Fica tudo o que o contrato dá ao authenticated (migrations 20261203200001/200002): USAGE no schema,
--      SELECT/INSERT/UPDATE/DELETE nas tabelas da loja, SELECT em membros_loja, movimentos_estoque e vw_saldo_estoque.
-- Falha fechado: antes de mudar algo, confere que o estado é EXATAMENTE o medido (deriva); depois, que é EXATAMENTE o de
-- referência. Qualquer diferença = exceção, e a transação inteira volta. Na produção o catalogo ainda não existe: a
-- primeira checagem aborta.
-- Não usa CASCADE nem ALL TABLES; cada relação é nomeada. Não toca em public, em funções, em vw_bairros_web nem em roles.
-- =====================================================================================================================
\set ON_ERROR_STOP on
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create temp table _esperado (rel text, grantee text, priv text) on commit drop;
insert into _esperado values
      ('bairros', 'authenticated', 'DELETE'),
      ('bairros', 'authenticated', 'INSERT'),
      ('bairros', 'authenticated', 'SELECT'),
      ('bairros', 'authenticated', 'UPDATE'),
      ('categorias', 'authenticated', 'DELETE'),
      ('categorias', 'authenticated', 'INSERT'),
      ('categorias', 'authenticated', 'SELECT'),
      ('categorias', 'authenticated', 'UPDATE'),
      ('combo_itens', 'authenticated', 'DELETE'),
      ('combo_itens', 'authenticated', 'INSERT'),
      ('combo_itens', 'authenticated', 'SELECT'),
      ('combo_itens', 'authenticated', 'UPDATE'),
      ('combos', 'authenticated', 'DELETE'),
      ('combos', 'authenticated', 'INSERT'),
      ('combos', 'authenticated', 'SELECT'),
      ('combos', 'authenticated', 'UPDATE'),
      ('cupons', 'authenticated', 'DELETE'),
      ('cupons', 'authenticated', 'INSERT'),
      ('cupons', 'authenticated', 'SELECT'),
      ('cupons', 'authenticated', 'UPDATE'),
      ('ficha_base', 'authenticated', 'DELETE'),
      ('ficha_base', 'authenticated', 'INSERT'),
      ('ficha_base', 'authenticated', 'SELECT'),
      ('ficha_base', 'authenticated', 'UPDATE'),
      ('ficha_produto', 'authenticated', 'DELETE'),
      ('ficha_produto', 'authenticated', 'INSERT'),
      ('ficha_produto', 'authenticated', 'SELECT'),
      ('ficha_produto', 'authenticated', 'UPDATE'),
      ('fornecedores', 'authenticated', 'DELETE'),
      ('fornecedores', 'authenticated', 'INSERT'),
      ('fornecedores', 'authenticated', 'SELECT'),
      ('fornecedores', 'authenticated', 'UPDATE'),
      ('grupos_opcoes', 'authenticated', 'DELETE'),
      ('grupos_opcoes', 'authenticated', 'INSERT'),
      ('grupos_opcoes', 'authenticated', 'SELECT'),
      ('grupos_opcoes', 'authenticated', 'UPDATE'),
      ('horarios', 'authenticated', 'DELETE'),
      ('horarios', 'authenticated', 'INSERT'),
      ('horarios', 'authenticated', 'SELECT'),
      ('horarios', 'authenticated', 'UPDATE'),
      ('insumos', 'authenticated', 'DELETE'),
      ('insumos', 'authenticated', 'INSERT'),
      ('insumos', 'authenticated', 'SELECT'),
      ('insumos', 'authenticated', 'UPDATE'),
      ('inventario_inicial', 'authenticated', 'DELETE'),
      ('inventario_inicial', 'authenticated', 'INSERT'),
      ('inventario_inicial', 'authenticated', 'SELECT'),
      ('inventario_inicial', 'authenticated', 'UPDATE'),
      ('membros_loja', 'authenticated', 'SELECT'),
      ('movimentos_estoque', 'authenticated', 'SELECT'),
      ('opcoes', 'authenticated', 'DELETE'),
      ('opcoes', 'authenticated', 'INSERT'),
      ('opcoes', 'authenticated', 'SELECT'),
      ('opcoes', 'authenticated', 'UPDATE'),
      ('parametros_custo', 'authenticated', 'DELETE'),
      ('parametros_custo', 'authenticated', 'INSERT'),
      ('parametros_custo', 'authenticated', 'SELECT'),
      ('parametros_custo', 'authenticated', 'UPDATE'),
      ('precos_produto_canal', 'authenticated', 'DELETE'),
      ('precos_produto_canal', 'authenticated', 'INSERT'),
      ('precos_produto_canal', 'authenticated', 'SELECT'),
      ('precos_produto_canal', 'authenticated', 'UPDATE'),
      ('produtos', 'authenticated', 'DELETE'),
      ('produtos', 'authenticated', 'INSERT'),
      ('produtos', 'authenticated', 'SELECT'),
      ('produtos', 'authenticated', 'UPDATE'),
      ('receitas_producao', 'authenticated', 'DELETE'),
      ('receitas_producao', 'authenticated', 'INSERT'),
      ('receitas_producao', 'authenticated', 'SELECT'),
      ('receitas_producao', 'authenticated', 'UPDATE'),
      ('vw_saldo_estoque', 'authenticated', 'SELECT');

-- ACL atual (anon, authenticated e PUBLIC) das relações do catalogo, decomposta.
create temp view _atual as
  select c.relname::text as rel,
         case g.grantee when 0 then 'PUBLIC' else pg_get_userbyid(g.grantee)::text end as grantee,
         g.privilege_type::text as priv
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    cross join lateral aclexplode(c.relacl) g
   where n.nspname = 'catalogo' and c.relkind in ('r','v','m','f','p')
     and (g.grantee = 0 or pg_get_userbyid(g.grantee) in ('anon', 'authenticated'));

-- 0) Pré-condições: catalogo existe, e o estado é exatamente o da deriva medida.
do $$
declare n int;
begin
  if to_regnamespace('catalogo') is null then
    raise exception 'catalogo não existe: este script é só da homologação depois da Fase 1';
  end if;
  if not has_schema_privilege('anon', 'catalogo', 'USAGE') then
    raise exception 'pré-condição: anon já não tem USAGE no catalogo (estado diferente do medido em 04/12)';
  end if;
  select count(*) into n from (
      (select rel, grantee, priv from _atual
       except
       (select rel, grantee, priv from _esperado
        union all select r, 'anon', 'SELECT' from unnest(array['bairros', 'canais', 'categorias', 'combo_itens', 'combos', 'cupons', 'ficha_base', 'ficha_produto', 'fornecedores', 'grupos_opcoes', 'horarios', 'insumos', 'inventario_inicial', 'limites_sabores', 'lojas', 'mapeamento_legado', 'membros_loja', 'movimentos_estoque', 'opcoes', 'parametros_custo', 'precos_produto_canal', 'produtos', 'receitas_producao', 'variacoes', 'vw_saldo_estoque']) r
        union all select r, 'authenticated', 'SELECT' from unnest(array['canais', 'limites_sabores', 'lojas', 'mapeamento_legado', 'variacoes']) r))
      union all
      ((select rel, grantee, priv from _esperado
        union all select r, 'anon', 'SELECT' from unnest(array['bairros', 'canais', 'categorias', 'combo_itens', 'combos', 'cupons', 'ficha_base', 'ficha_produto', 'fornecedores', 'grupos_opcoes', 'horarios', 'insumos', 'inventario_inicial', 'limites_sabores', 'lojas', 'mapeamento_legado', 'membros_loja', 'movimentos_estoque', 'opcoes', 'parametros_custo', 'precos_produto_canal', 'produtos', 'receitas_producao', 'variacoes', 'vw_saldo_estoque']) r
        union all select r, 'authenticated', 'SELECT' from unnest(array['canais', 'limites_sabores', 'lojas', 'mapeamento_legado', 'variacoes']) r)
       except
       select rel, grantee, priv from _atual)) d;
  if n <> 0 then
    raise exception 'pré-condição: ACL do catalogo difere da deriva medida em 04/12 (% linhas); nada foi mudado', n;
  end if;
end $$;

-- 1) a 3) Correção.
revoke usage on schema catalogo from anon;
revoke select on catalogo.bairros, catalogo.canais, catalogo.categorias, catalogo.combo_itens, catalogo.combos, catalogo.cupons, catalogo.ficha_base, catalogo.ficha_produto, catalogo.fornecedores, catalogo.grupos_opcoes, catalogo.horarios, catalogo.insumos, catalogo.inventario_inicial, catalogo.limites_sabores, catalogo.lojas, catalogo.mapeamento_legado, catalogo.membros_loja, catalogo.movimentos_estoque, catalogo.opcoes, catalogo.parametros_custo, catalogo.precos_produto_canal, catalogo.produtos, catalogo.receitas_producao, catalogo.variacoes, catalogo.vw_saldo_estoque
  from anon;
revoke select on catalogo.canais, catalogo.limites_sabores, catalogo.lojas, catalogo.mapeamento_legado, catalogo.variacoes
  from authenticated;

-- 4) Asserções: estado igual ao de referência.
do $$
declare n int;
begin
  select count(*) into n from (
      (select rel, grantee, priv from _atual except select rel, grantee, priv from _esperado)
      union all
      (select rel, grantee, priv from _esperado except select rel, grantee, priv from _atual)) d;
  if n <> 0 then raise exception 'asserção: ACL das relações do catalogo difere da referência (% linhas)', n; end if;

  if has_schema_privilege('anon', 'catalogo', 'USAGE') or has_schema_privilege('anon', 'catalogo', 'CREATE') then
    raise exception 'asserção: anon ainda alcança o schema catalogo';
  end if;
  if not has_schema_privilege('authenticated', 'catalogo', 'USAGE')
     or has_schema_privilege('authenticated', 'catalogo', 'CREATE') then
    raise exception 'asserção: authenticated deveria ter só USAGE no catalogo (contrato)';
  end if;
  select count(*) into n
    from pg_namespace s cross join lateral aclexplode(s.nspacl) g
   where s.nspname = 'catalogo' and (g.grantee = 0 or pg_get_userbyid(g.grantee) = 'anon');
  if n <> 0 then raise exception 'asserção: ACL do schema catalogo ainda tem anon ou PUBLIC'; end if;

  select count(*) into n
    from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace s on s.oid = c.relnamespace
    cross join lateral aclexplode(a.attacl) g
   where s.nspname = 'catalogo' and a.attacl is not null
     and (g.grantee = 0 or pg_get_userbyid(g.grantee) in ('anon', 'authenticated'));
  if n <> 0 then raise exception 'asserção: há privilégio de coluna para anon/authenticated/PUBLIC no catalogo'; end if;

  -- vw_bairros_web e a role dona: intocadas (mesmos valores da conferência de referência, seção 3a/3e).
  if (select relowner::regrole::text from pg_class where oid = 'public.vw_bairros_web'::regclass) <> 'vw_bairros_web_dono' then
    raise exception 'asserção: dono da vw_bairros_web mudou';
  end if;
  if (select relacl::text from pg_class where oid = 'public.vw_bairros_web'::regclass)
     <> '{vw_bairros_web_dono=arwdDxtm/vw_bairros_web_dono,anon=r/vw_bairros_web_dono,authenticated=r/vw_bairros_web_dono,service_role=r/vw_bairros_web_dono}' then
    raise exception 'asserção: ACL da vw_bairros_web difere da referência';
  end if;
  if not has_schema_privilege('vw_bairros_web_dono', 'catalogo', 'USAGE') then
    raise exception 'asserção: vw_bairros_web_dono perdeu USAGE no catalogo';
  end if;
  raise notice 'correção ok: ACL do catalogo igual à referência; vw_bairros_web intocada';
end $$;

commit;
