-- Inventário das políticas de RLS dos schemas public e catalogo (#93, 09/12) — SÓ LEITURA.
-- Colunas: schemaname, tablename, policyname, cmd, roles, permissive, qual, with_check ("null" quando não há expressão).
-- Não lê nenhuma linha de tabela: só o catálogo do Postgres (pg_policies).
-- Onde roda:
--   - local: scripts/banco/testar-politicas.sh gera a referência (referencia-politicas.csv) a partir das migrations;
--   - homologação: só pelo Alfredo (SQL Editor) ou por ação futura do wrapper, com OK dele. Exportar em CSV e comparar com
--     scripts/banco/comparar-politicas.py.
-- search_path fixo em public: é ele que decide se o Postgres escreve "is_admin()" ou "public.is_admin()" no qual.
begin transaction read only;
set local search_path = public;
select schemaname, tablename, policyname, cmd, roles::text as roles, permissive,
       coalesce(qual, 'null') as qual, coalesce(with_check, 'null') as with_check
  from pg_policies
 where schemaname in ('public', 'catalogo')
 order by schemaname, tablename, policyname;
rollback;
