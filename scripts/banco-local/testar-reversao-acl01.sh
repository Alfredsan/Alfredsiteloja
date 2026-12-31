#!/usr/bin/env bash
# =====================================================================================================================
# ONDA-ACL-01: ensaio da reversão e da prova de comportamento, num Postgres LOCAL e DESCARTÁVEL (imagem supabase/postgres,
# sem rede e sem porta), como "postgres" SEM superusuário. Prova que:
#   1. supabase/reversao/20261221120001_onda_acl_01_reversao.sql devolve EXATAMENTE o estado de antes da migration: dono,
#      definição e ACL das funções, ACL de tabelas, colunas e esquemas, políticas, RLS, papéis e vínculos;
#   2. a prova de comportamento (supabase/conferencia/onda-acl-01-comportamento.sql) passa depois da migration, acusa o
#      estado de antes e não deixa linha nenhuma;
#   3. depois da reversão as funções continuam atendendo o service_role, e a migration pode ser aplicada de novo;
#   4. a reversão recusa rodar fora de hora (sem a migration, com função a mais do mesmo dono, ou com o conjunto de tabelas e
#      views do catalogo diferente do esperado, em nome ou em tipo).
# Nunca conecta na homologação nem na produção. Sem dado real. Uso: bash scripts/banco-local/testar-reversao-acl01.sh
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.." || exit 1
RAIZ_W="$(pwd -W 2>/dev/null || pwd)"
IMG="public.ecr.aws/supabase/postgres:17.11.0.002"; NOME="testar-reversao-$$"; TMP="$(mktemp -d)"
trap 'docker rm -f "$NOME" >/dev/null 2>&1; rm -rf "${TMP:?}"' EXIT
para() { echo "Bail out! $1"; exit 1; }
ACL=supabase/migrations/20261221120001_onda_acl_01_dono_dedicado.sql
REV=supabase/reversao/20261221120001_onda_acl_01_reversao.sql
COMP=supabase/conferencia/onda-acl-01-comportamento.sql
for f in "$ACL" "$REV" "$COMP"; do [ -f "$f" ] || para "falta $f"; done
docker image inspect "$IMG" >/dev/null 2>&1 || para "Docker parado ou imagem $IMG ausente (o roteiro não baixa nada)"
docker run -d --rm --name "$NOME" --network none -e POSTGRES_PASSWORD=teste-local -v "$RAIZ_W:/repo:ro" "$IMG" >/dev/null || para "não subiu o Postgres"
pronto=0
for _ in $(seq 1 120); do
  docker exec "$NOME" psql -U supabase_admin -h localhost -d postgres -XtAc "select 1" >/dev/null 2>&1 && { pronto=1; break; }
  sleep 1
done
[ $pronto = 1 ] || para "o Postgres local não ficou pronto"
sql() { docker exec -i -e PGPASSWORD=teste-local "$NOME" psql -U postgres -h localhost -d postgres -X -q -v ON_ERROR_STOP=1 "$@"; }
n=0; falhas=0
ok()  { n=$((n+1)); echo "ok $n - $1"; }
nok() { n=$((n+1)); falhas=$((falhas+1)); echo "not ok $n - $1"; [ -n "${2:-}" ] && sed 's/^/# /' <<<"$2" | tail -20; }
aplica() { sql -1 -f "/repo/$1" >/dev/null 2>"$TMP/err"; }

# O estado inteiro que a migration toca, em linhas ordenadas (a ordem interna das ACLs não conta).
estado() { sql -At > "$TMP/$1" <<'SQL' || para "o retrato falhou"
select 'funcao ' || p.oid::regprocedure || ' dono=' || pg_get_userbyid(p.proowner) || ' def=' || md5(pg_get_functiondef(p.oid))
  from pg_proc p where p.pronamespace in ('public'::regnamespace, 'catalogo'::regnamespace) and p.prokind = 'f' order by 1;
select 'acl-funcao ' || p.oid::regprocedure || ' ' || a.grantee::regrole || ' por ' || a.grantor::regrole || ' ' || a.privilege_type || ' ' || a.is_grantable
  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
 where p.pronamespace in ('public'::regnamespace, 'catalogo'::regnamespace) order by 1;
select 'tabela ' || c.oid::regclass || ' dono=' || pg_get_userbyid(c.relowner) || ' rls=' || c.relrowsecurity || c.relforcerowsecurity
  from pg_class c where c.relnamespace in ('public'::regnamespace, 'catalogo'::regnamespace) and c.relkind in ('r','v','m','p','f') order by 1;
select 'acl-tabela ' || c.oid::regclass || ' ' || a.grantee::regrole || ' por ' || a.grantor::regrole || ' ' || a.privilege_type || ' ' || a.is_grantable
  from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
 where c.relnamespace in ('public'::regnamespace, 'catalogo'::regnamespace) and c.relkind in ('r','v','m','p','f') order by 1;
select 'acl-coluna ' || t.attrelid::regclass || '.' || t.attname || ' ' || a.grantee::regrole || ' por ' || a.grantor::regrole || ' ' || a.privilege_type
  from pg_attribute t join pg_class c on c.oid = t.attrelid, aclexplode(t.attacl) a
 where c.relnamespace in ('public'::regnamespace, 'catalogo'::regnamespace) order by 1;
select 'acl-esquema ' || s.nspname || ' ' || a.grantee::regrole || ' por ' || a.grantor::regrole || ' ' || a.privilege_type
  from pg_namespace s, aclexplode(s.nspacl) a where s.nspname in ('public', 'catalogo') order by 1;
select 'politica ' || schemaname || '.' || tablename || ' ' || policyname || ' ' || permissive || ' ' || roles::text || ' ' || cmd || ' ' || coalesce(qual, '-') || ' ' || coalesce(with_check, '-')
  from pg_policies where schemaname in ('public', 'catalogo') order by 1;
select 'papel ' || rolname || ' ' || rolcanlogin || rolsuper || rolinherit || rolcreaterole || rolcreatedb || rolbypassrls || rolreplication from pg_roles order by 1;
select 'vinculo ' || roleid::regrole || ' <- ' || member::regrole || ' por ' || grantor::regrole || ' ' || admin_option || inherit_option || set_option from pg_auth_members order by 1;
select 'padrao ' || defaclrole::regrole || ' ' || defaclnamespace::text || ' ' || defaclobjtype::text || ' ' || array_to_string(defaclacl, ' ') from pg_default_acl order by 1;
SQL
}
linhas() { sql -At -c "select (select count(*) from catalogo.pedidos) || '/' || (select count(*) from catalogo.itens_pedido) || '/' || (select count(*) from catalogo.tentativas_pagamento) || '/' || (select count(*) from catalogo.eventos_pagamento)"; }
comportamento() { sql -f "/repo/$COMP" >"$TMP/comp" 2>&1; grep -oE 'ONDA-ACL-01, comportamento: .*' "$TMP/comp" | head -1; }

echo "TAP version 13"
for m in $(ls supabase/migrations | grep -E '^[0-9]{14}_.+\.sql$' | sort); do
  [ "$m" = "$(basename "$ACL")" ] && break
  [ "${m%%_*}" = 20261215090001 ] && { sql -c "insert into catalogo.lojas (codigo, nome, taxa_servico) values ('CP-MATRIZ', 'Loja sintética', 0.99)" || para "loja sintética"; }
  aplica "supabase/migrations/$m" || para "migration $m: $(cat "$TMP/err")"
done
estado antes; [ "$(wc -l < "$TMP/antes")" -gt 200 ] && ok "retrato de antes: $(wc -l < "$TMP/antes") linhas" || nok "retrato de antes vazio"
if aplica "$REV"; then nok "a reversão rodou sem a migration aplicada"
elif grep -q 'não está aplicada' "$TMP/err"; then ok "sem a migration aplicada, a reversão recusa"; else nok "recusa da reversão" "$(cat "$TMP/err")"; fi
R="$(comportamento)"; grep -q 'FALHOU' <<<"$R" && ok "a prova de comportamento acusa o estado de antes: $(cut -c1-150 <<<"$R")" || nok "a prova não distingue o estado de antes" "$(cat "$TMP/comp")"

aplica "$ACL" && ok "migration aplicada" || para "migration: $(cat "$TMP/err")"
estado depois; cmp -s "$TMP/antes" "$TMP/depois" && nok "a migration não mudou o retrato (retrato cego)" || ok "o retrato enxerga a migration: $(diff "$TMP/antes" "$TMP/depois" | grep -c '^[<>]') linhas diferentes"
L0="$(linhas)"; R="$(comportamento)"
grep -qE 'comportamento: ([0-9]+) de \1 OK' <<<"$R" && ok "$R" || nok "prova de comportamento depois da migration" "$(cat "$TMP/comp")"
[ "$(linhas)" = "$L0" ] && ok "a prova não deixou linha nenhuma ($L0)" || nok "a prova gravou linhas: $L0 → $(linhas)"

sql -c "begin; grant fn_pedido_repositorio_dono to postgres; grant create on schema public to fn_pedido_repositorio_dono; create function public.extra_ensaio() returns int language sql as 'select 1'; alter function public.extra_ensaio() owner to fn_pedido_repositorio_dono; revoke create on schema public from fn_pedido_repositorio_dono; revoke fn_pedido_repositorio_dono from postgres; commit" || para "função extra"
if aplica "$REV"; then nok "a reversão rodou com função a mais do mesmo dono"
elif grep -q 'fora das 10' "$TMP/err"; then ok "com função a mais do mesmo dono (PR B aplicado), a reversão recusa"; else nok "recusa com função a mais" "$(cat "$TMP/err")"; fi
sql -c "begin; grant fn_pedido_repositorio_dono to postgres; drop function public.extra_ensaio(); revoke fn_pedido_repositorio_dono from postgres; commit" || para "limpeza"
# O conjunto do catalogo tem de ser exatamente o esperado, por nome E tipo: a reversão devolve SELECT em TODAS as tabelas do esquema
conjunto() {  # caso, preparo, volta, trecho esperado no erro
  sql -1 -c "$2" || para "preparo: $1"
  if aplica "$REV"; then nok "$1: a reversão rodou"
  elif grep -qF "$4" "$TMP/err"; then ok "$1: a reversão recusa"; else nok "$1" "$(cat "$TMP/err")"; fi
  sql -1 -c "$3" || para "volta: $1"
}
sql -c "create schema ensaio" || para "esquema de apoio"
conjunto "tabela a mais no catalogo" "create table catalogo.extra_ensaio (id int)" "drop table catalogo.extra_ensaio" 'a mais: extra_ensaio (r)'
conjunto "view a mais no catalogo" "create view catalogo.extra_ensaio as select 1 as id" "drop view catalogo.extra_ensaio" 'a mais: extra_ensaio (v)'
conjunto "tabela a menos no catalogo" "alter table catalogo.insumos set schema ensaio" "alter table ensaio.insumos set schema catalogo" 'a menos: insumos (r)'
conjunto "mesmo nome, outro tipo (a view virou tabela)" "alter view catalogo.vw_saldo_estoque set schema ensaio; create table catalogo.vw_saldo_estoque (id int)" \
  "drop table catalogo.vw_saldo_estoque; alter view ensaio.vw_saldo_estoque set schema catalogo" 'a mais: vw_saldo_estoque (r); a menos: vw_saldo_estoque (v)'
sql -c "drop schema ensaio" || para "limpeza do esquema de apoio"
estado limpo; cmp -s "$TMP/depois" "$TMP/limpo" && ok "as recusas não mudaram nada" || nok "as recusas deixaram resto" "$(diff "$TMP/depois" "$TMP/limpo")"

# Mutação: uma reversão que esquece uma política tem de ser acusada pelo retrato
sed "s/drop policy lojas_repositorio_select on catalogo.lojas;//" "$REV" > "$TMP/mut.sql"
cmp -s "$REV" "$TMP/mut.sql" && nok "a mutação não alterou nada"
sql -1 < "$TMP/mut.sql" >/dev/null 2>"$TMP/err" && nok "a reversão incompleta passou" || { grep -q 'política' "$TMP/err" && ok "reversão incompleta (política esquecida): a própria validação para e desfaz tudo" || nok "mutação" "$(cat "$TMP/err")"; }

aplica "$REV" && ok "reversão aplicada" || nok "reversão" "$(cat "$TMP/err")"
estado revertido
cmp -s "$TMP/antes" "$TMP/revertido" && ok "depois da reversão, o retrato é IGUAL ao de antes da migration ($(wc -l < "$TMP/revertido") linhas)" || nok "a reversão não devolveu o estado" "$(diff "$TMP/antes" "$TMP/revertido")"
sql -At > "$TMP/uso" 2>&1 <<'SQL'
begin; set local role service_role;
select public.registrar_tentativa_pagamento(public.criar_pedido((select '00000000-0000-0000-0000-000000000000'::uuid), 'RETIRADA', null, null, null, 'Sintético', null, 1000, 0, 0, 0, 99, 1099, 99, 'v', 'ref-x', '[]'), 'p', 'u', 1099, 'ref-x');
SQL
grep -q 'pedidos_loja_id_fkey' "$TMP/uso" && ok "revertida, a função volta ao dono anterior (loja inexistente cai na chave estrangeira, não na política)" || nok "função depois da reversão" "$(cat "$TMP/uso")"
aplica "$ACL"; estado de_novo; cmp -s "$TMP/depois" "$TMP/de_novo" && ok "a migration pode ser aplicada de novo, com o mesmo resultado" || nok "reaplicação" "$(cat "$TMP/err"; diff "$TMP/depois" "$TMP/de_novo")"
echo "1..$n"
[ $falhas = 0 ] && echo "# todos os $n passaram" || echo "# $falhas de $n falharam"
[ $falhas = 0 ]
