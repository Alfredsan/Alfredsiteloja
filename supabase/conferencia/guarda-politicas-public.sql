-- Guarda das políticas de RLS do schema public (#93, 09/12) — SÓ LEITURA, não corrige nada.
-- Decisão do Alfredo (09/12, tarde): a leitura dele do pg_policies deu ZERO diferenças contra as migrations; o script de
-- correção da opção A fica só como esta guarda (no-op verificado) e NÃO é executado em lugar nenhum fora do teste local
-- (scripts/banco/testar-politicas.sh). Não está em supabase/correcoes/, de propósito: a ação "corrigir" do wrapper não o
-- aceita.
-- O que faz: compara as políticas do public, nas 7 colunas (tablename, policyname, cmd, roles, permissive, qual,
-- with_check), com a lista abaixo, que é a da referencia-politicas.csv (montada das migrations).
-- 12/12: com a SEG-02 (20261212090002), cupons tem as duas políticas de SELECT novas no lugar da "leitura pública". Se algo diferir,
-- RAISE EXCEPTION com as diferenças; se não, NOTICE "guarda OK". Transação READ ONLY, termina em ROLLBACK.
begin transaction read only;
set local search_path = public;
do $guarda$
declare difs text;
begin
  with esperado(tablename, policyname, cmd, roles, permissive, qual, with_check) as (values
    ('admins', 'admin vê a própria linha', 'SELECT', '{authenticated}', 'PERMISSIVE', '(user_id = ( SELECT auth.uid() AS uid))', 'null'),
    ('bairros', 'admin altera', 'UPDATE', '{authenticated}', 'PERMISSIVE', '( SELECT is_admin() AS is_admin)', '( SELECT is_admin() AS is_admin)'),
    ('bairros', 'admin apaga', 'DELETE', '{authenticated}', 'PERMISSIVE', '( SELECT is_admin() AS is_admin)', 'null'),
    ('bairros', 'admin insere', 'INSERT', '{authenticated}', 'PERMISSIVE', 'null', '( SELECT is_admin() AS is_admin)'),
    ('bairros', 'leitura pública', 'SELECT', '{anon,authenticated}', 'PERMISSIVE', 'true', 'null'),
    ('categorias', 'admin altera', 'UPDATE', '{authenticated}', 'PERMISSIVE', '( SELECT is_admin() AS is_admin)', '( SELECT is_admin() AS is_admin)'),
    ('categorias', 'admin apaga', 'DELETE', '{authenticated}', 'PERMISSIVE', '( SELECT is_admin() AS is_admin)', 'null'),
    ('categorias', 'admin insere', 'INSERT', '{authenticated}', 'PERMISSIVE', 'null', '( SELECT is_admin() AS is_admin)'),
    ('categorias', 'leitura pública', 'SELECT', '{anon,authenticated}', 'PERMISSIVE', 'true', 'null'),
    ('cupons', 'admin altera', 'UPDATE', '{authenticated}', 'PERMISSIVE', '( SELECT is_admin() AS is_admin)', '( SELECT is_admin() AS is_admin)'),
    ('cupons', 'admin apaga', 'DELETE', '{authenticated}', 'PERMISSIVE', '( SELECT is_admin() AS is_admin)', 'null'),
    ('cupons', 'admin insere', 'INSERT', '{authenticated}', 'PERMISSIVE', 'null', '( SELECT is_admin() AS is_admin)'),
    ('cupons', 'admin lê todos os cupons', 'SELECT', '{authenticated}', 'PERMISSIVE', '( SELECT is_admin() AS is_admin)', 'null'),
    ('cupons', 'leitura pública só de cupom ativo', 'SELECT', '{anon,authenticated}', 'PERMISSIVE', 'ativo', 'null'),
    ('grupos_opcoes', 'admin altera', 'UPDATE', '{authenticated}', 'PERMISSIVE', '( SELECT is_admin() AS is_admin)', '( SELECT is_admin() AS is_admin)'),
    ('grupos_opcoes', 'admin apaga', 'DELETE', '{authenticated}', 'PERMISSIVE', '( SELECT is_admin() AS is_admin)', 'null'),
    ('grupos_opcoes', 'admin insere', 'INSERT', '{authenticated}', 'PERMISSIVE', 'null', '( SELECT is_admin() AS is_admin)'),
    ('grupos_opcoes', 'leitura pública', 'SELECT', '{anon,authenticated}', 'PERMISSIVE', 'true', 'null'),
    ('horarios', 'admin altera', 'UPDATE', '{authenticated}', 'PERMISSIVE', '( SELECT is_admin() AS is_admin)', '( SELECT is_admin() AS is_admin)'),
    ('horarios', 'admin apaga', 'DELETE', '{authenticated}', 'PERMISSIVE', '( SELECT is_admin() AS is_admin)', 'null'),
    ('horarios', 'admin insere', 'INSERT', '{authenticated}', 'PERMISSIVE', 'null', '( SELECT is_admin() AS is_admin)'),
    ('horarios', 'leitura pública', 'SELECT', '{anon,authenticated}', 'PERMISSIVE', 'true', 'null'),
    ('loja', 'admin altera', 'UPDATE', '{authenticated}', 'PERMISSIVE', '( SELECT is_admin() AS is_admin)', '( SELECT is_admin() AS is_admin)'),
    ('loja', 'admin apaga', 'DELETE', '{authenticated}', 'PERMISSIVE', '( SELECT is_admin() AS is_admin)', 'null'),
    ('loja', 'admin insere', 'INSERT', '{authenticated}', 'PERMISSIVE', 'null', '( SELECT is_admin() AS is_admin)'),
    ('loja', 'leitura pública', 'SELECT', '{anon,authenticated}', 'PERMISSIVE', 'true', 'null'),
    ('opcoes', 'admin altera', 'UPDATE', '{authenticated}', 'PERMISSIVE', '( SELECT is_admin() AS is_admin)', '( SELECT is_admin() AS is_admin)'),
    ('opcoes', 'admin apaga', 'DELETE', '{authenticated}', 'PERMISSIVE', '( SELECT is_admin() AS is_admin)', 'null'),
    ('opcoes', 'admin insere', 'INSERT', '{authenticated}', 'PERMISSIVE', 'null', '( SELECT is_admin() AS is_admin)'),
    ('opcoes', 'leitura pública', 'SELECT', '{anon,authenticated}', 'PERMISSIVE', 'true', 'null'),
    ('produtos', 'admin altera', 'UPDATE', '{authenticated}', 'PERMISSIVE', '( SELECT is_admin() AS is_admin)', '( SELECT is_admin() AS is_admin)'),
    ('produtos', 'admin apaga', 'DELETE', '{authenticated}', 'PERMISSIVE', '( SELECT is_admin() AS is_admin)', 'null'),
    ('produtos', 'admin insere', 'INSERT', '{authenticated}', 'PERMISSIVE', 'null', '( SELECT is_admin() AS is_admin)'),
    ('produtos', 'leitura pública', 'SELECT', '{anon,authenticated}', 'PERMISSIVE', 'true', 'null')
  ), lido as (
    select tablename::text, policyname::text, cmd::text, roles::text, permissive::text,
           coalesce(qual, 'null') as qual, coalesce(with_check, 'null') as with_check
      from pg_policies where schemaname = 'public'
  ), falta as (select * from esperado except select * from lido),
     sobra as (select * from lido except select * from esperado)
  select string_agg(d, E'\n' order by d) into difs from (
    select format('esperada, não lida: %s "%s" %s %s %s qual=%s with_check=%s', tablename, policyname, cmd, roles, permissive, qual, with_check) from falta
    union all
    select format('lida, não esperada: %s "%s" %s %s %s qual=%s with_check=%s', tablename, policyname, cmd, roles, permissive, qual, with_check) from sobra
  ) x(d);
  if difs is not null then
    raise exception E'guarda das políticas do public FALHOU (nada foi alterado):\n%', difs;
  end if;
  raise notice 'guarda das políticas do public OK: % políticas iguais às migrations', (select count(*) from pg_policies where schemaname = 'public');
end
$guarda$;
rollback;
