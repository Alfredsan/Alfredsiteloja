#!/usr/bin/env bash
# =====================================================================================================================
# Testes do esquema-catalogo.sql com o comparar-esquema.py num Postgres 17 LOCAL e descartável (sem rede, sem porta).
# Não conecta na homologação nem na produção; só dados inventados. Um banco-base é clonado; em cada caso o clone recebe
# UMA mudança e a comparação tem de apontá-la (nos dois sentidos, para os esquemas).
# Uso: bash scripts/banco-local/testar-esquema-catalogo-pg.sh   (Docker ligado) → TAP; 0 só se tudo passar.
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.."
RAIZ_W="$(pwd -W 2>/dev/null || pwd)"; PY="${PYTHON:-python}"; IMG=postgres:17
NOME="catalogo-teste-$$"; TMP="$(mktemp -d)"; TMP_W="$(cygpath -m "$TMP" 2>/dev/null || echo "$TMP")"
trap 'docker rm -f "$NOME" >/dev/null 2>&1; rm -rf "${TMP:?}"' EXIT
para() { echo "Bail out! $1"; exit 1; }
docker image inspect "$IMG" >/dev/null 2>&1 || para "Docker parado ou imagem $IMG ausente (o roteiro não baixa nada)"
docker run -d --rm --name "$NOME" --network none -e POSTGRES_PASSWORD=teste-local -v "$RAIZ_W:/repo:ro" "$IMG" >/dev/null || para "não subiu o Postgres"
pronto=0
for _ in $(seq 1 60); do
  docker logs "$NOME" 2>&1 | grep -q "PostgreSQL init process complete" \
    && docker exec "$NOME" psql -U postgres -XtAc "select 1" >/dev/null 2>&1 && { pronto=1; break; }
  sleep 1
done
[ $pronto = 1 ] || para "o Postgres local não ficou pronto"
sql() { docker exec -i "$NOME" psql -U postgres -X -q -v ON_ERROR_STOP=1 "$@"; }
n=0; falhas=0
ok()  { n=$((n+1)); echo "ok $n - $1"; }
nok() { n=$((n+1)); falhas=$((falhas+1)); echo "not ok $n - $1"; [ -n "${2:-}" ] && sed 's/^/# /' <<<"$2" | tail -20; }
echo "TAP version 13"
sql >/dev/null <<'SQL' || para "montagem"
create role anon nologin; create role authenticated nologin; create role service_role nologin;
create role papel_fora_da_lista nologin; create role grupo_manutencao nologin;
create database base;
\c base
create schema catalogo; create schema auth;
create table catalogo.lojas (id int primary key, nome text);
create sequence catalogo.seq;
create function catalogo.f() returns int language sql as 'select 1';
SQL
tira() { sql -d "$1" -f /repo/scripts/banco-local/esquema-catalogo.sql > "$TMP/$1.tsv" 2>"$TMP/err" || para "catálogo de $1: $(tail -2 "$TMP/err")"; }
compara() { "$PY" -I scripts/banco-local/comparar-esquema.py "$TMP_W/$1.tsv" "$TMP_W/$2.tsv" > "$TMP/dif.txt" 2>&1; }
clona() { sql -c "drop database if exists caso" -c "create database caso template base" >/dev/null || para "clone"; }
caso() { # nome, sql, trecho esperado no relatório
  local rc
  clona; sql -d caso -c "$2" >/dev/null || para "caso $1"
  tira caso; compara base caso; rc=$?
  [ $rc = 1 ] && grep -qF -- "$3" "$TMP/dif.txt" && ok "$1" || nok "$1 (saída $rc)" "$(cat "$TMP/dif.txt")"
}

tira base; clona; tira caso; compara base caso; rc=$?
[ $rc = 0 ] && ok "clone sem mudança: igual (saída 0)" || nok "clone sem mudança (saída $rc)" "$(cat "$TMP/dif.txt")"

# ---- inventário de namespaces dos dois lados ---------------------------------------------------------------------------
caso "esquema só na homologação" "create schema extra; create table extra.t (id int)" "extra (aplicacao): SÓ NA HOMOLOGAÇÃO"
grep -qE 'relacao +extra\.t' "$TMP/dif.txt" && ok "o conteúdo do esquema extra também aparece" || nok "o conteúdo do esquema extra não aparece" "$(cat "$TMP/dif.txt")"
compara caso base; rc=$?
[ $rc = 1 ] && grep -qF "extra (aplicacao): SÓ NO LOCAL" "$TMP/dif.txt" && ok "esquema só no banco local" || nok "esquema só no banco local (saída $rc)"
caso "esquema com vírgula e espaço no nome" 'create schema "a, b"' "a, b (aplicacao): SÓ NA HOMOLOGAÇÃO"
caso "esquema da plataforma só na homologação" "create schema cron" "cron (plataforma): SÓ NA HOMOLOGAÇÃO"

# ---- privilégios completos: MAINTAIN, REFERENCES, colunas, PUBLIC e papéis fora da lista -------------------------------
caso "MAINTAIN na tabela para anon" "grant maintain on catalogo.lojas to anon" "anon em catalogo.lojas MAINTAIN: local=false homolog=true"
caso "REFERENCES na tabela para authenticated" "grant references on catalogo.lojas to authenticated" "authenticated em catalogo.lojas REFERENCES: local=false homolog=true"
caso "REFERENCES só numa coluna" "grant references (id) on catalogo.lojas to anon" "anon em catalogo.lojas.id REFERENCES: local=false homolog=true"
caso "MAINTAIN por herança de outro papel" "grant maintain on catalogo.lojas to grupo_manutencao; grant grupo_manutencao to anon" "anon em catalogo.lojas MAINTAIN: local=false homolog=true"
sql -c "revoke grupo_manutencao from anon" >/dev/null || para "limpeza do papel"
caso "MAINTAIN para PUBLIC" "grant maintain on catalogo.lojas to public" "PUBLIC em catalogo.lojas MAINTAIN: local=(ausente) homolog=t"
caso "REFERENCES para papel fora da lista" "grant references on catalogo.lojas to papel_fora_da_lista" "papel_fora_da_lista em catalogo.lojas REFERENCES: local=(ausente) homolog=t"
caso "opção de repassar (grant option)" "grant select on catalogo.lojas to papel_fora_da_lista with grant option" "papel_fora_da_lista em catalogo.lojas SELECT: local=(ausente) homolog=t*"
caso "sequência para papel fora da lista" "grant usage on sequence catalogo.seq to papel_fora_da_lista" "papel_fora_da_lista em catalogo.seq USAGE"
caso "função revogada de PUBLIC" "revoke execute on function catalogo.f() from public" "PUBLIC em catalogo.f() EXECUTE: local=t homolog=(ausente)"
caso "esquema para papel fora da lista" "grant create on schema catalogo to papel_fora_da_lista" "papel_fora_da_lista em catalogo CREATE"
caso "MAINTAIN nos privilégios padrão" "alter default privileges in schema catalogo grant maintain on tables to anon" "anon:MAINTAIN: local=(ausente) homolog=t"

echo "1..$n"; [ $falhas = 0 ] && echo "# todos os $n passaram" || echo "# $falhas de $n falharam"
[ $falhas = 0 ]
