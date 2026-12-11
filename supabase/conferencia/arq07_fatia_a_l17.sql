-- =====================================================================================================================
-- ARQ-07, fatia A: conferência L17/D12 para a HOMOLOGAÇÃO, depois de aplicar as migrations 200006 a 200008 (com o OK do
-- Alfredo e a auditoria do ChatGPT). NÃO foi rodada: a fatia A não toca homologação nem produção.
-- Só leitura: abre transação read only e termina em rollback. Não lê dado de cliente nem de pedido: só o catálogo do
-- Postgres (pg_proc, pg_class, pg_roles).
-- Saída esperada: todas as linhas com "ok". Os md5 são os do pgTAP local (supabase/tests/arq07_fatia_a_test.sql, testes
-- 1 a 4), calculados sobre o corpo SEM \r (o checkout do Windows traz CRLF).
-- Uso (pelo SQL Editor ou psql com a conexão da homologação, nunca a da produção):
--   psql "<conexão da homologação>" -X -A -t -v ON_ERROR_STOP=1 -f supabase/conferencia/arq07_fatia_a_l17.sql
-- =====================================================================================================================
begin transaction read only;
set local statement_timeout = '10s';

select case when md5(replace(prosrc, E'\r', '')) = x.esperado then 'ok' else 'DIFERENTE' end || ' | ' || x.funcao
  from (values ('limites.janela_atual()',                                       'a937908b52e0b87cf13cbc6483d5659a'),
               ('public.fn_limite_cotacao(bytea, text)',                        'acc1e20fba7b950d8a9cc42e29232c52'),
               ('public.fn_cotacao_agora()',                                    'c6cc5aedf06b326b93be09bbe76052cd'),
               ('public.fn_cotar_pedido_web(jsonb, text, text, text, timestamptz)', '3c923d1e6eae56660c3c6b8085d689c7')) x(funcao, esperado)
  left join pg_proc p on p.oid = to_regprocedure(x.funcao)
 order by x.funcao;

select case when pg_get_userbyid(p.proowner) = x.dona then 'ok' else 'DONA ERRADA: ' || pg_get_userbyid(p.proowner) end || ' | dona de ' || x.funcao
  from (values ('limites.janela_atual()', 'limites_dono'),
               ('public.fn_limite_cotacao(bytea, text)', 'fn_limite_cotacao_dono'),
               ('public.fn_cotacao_agora()', 'fn_cotacao_agora_dono'),
               ('public.fn_cotar_pedido_web(jsonb, text, text, text, timestamptz)', 'fn_cotacao_web_dono')) x(funcao, dona)
  join pg_proc p on p.oid = to_regprocedure(x.funcao)
 order by x.funcao;

select case when relrowsecurity and relforcerowsecurity and pg_get_userbyid(relowner) = 'limites_dono' then 'ok' else 'RLS/DONA ERRADA' end
       || ' | limites.cotacao_janela: RLS ligada e forçada, dona limites_dono'
  from pg_class where oid = to_regclass('limites.cotacao_janela');

select case when not has_function_privilege(r, 'public.fn_limite_cotacao(bytea, text)', 'EXECUTE')
             and not has_function_privilege(r, 'public.fn_cotar_pedido_web(jsonb, text, text, text, timestamptz)', 'EXECUTE')
            then 'ok' else 'EXECUTA' end || ' | ' || r || ' não executa o limitador nem a cotação'
  from unnest(array['anon', 'authenticated']) r;

rollback;
