#!/usr/bin/env bash
# =====================================================================================================================
# SEG-04 e SEG-02 (12/12): monta um Postgres 17 LOCAL e DESCARTÁVEL (Docker, sem porta publicada) com todas as migrations
# do repositório e confere:
#   1. o pgTAP supabase/tests/seg_02_04_test.sql (is_admin sem anon; cupons públicos só ativos; admin vê todos);
#   2. a guarda da 20261212090002: com política de SELECT a mais ou trocada em public.cupons (deriva), a migration para
#      e não muda nada;
#   3. as duas migrations rodam de novo sem erro só na parte idempotente (revoke/grant), e a SEG-02 recusa rodar duas vezes.
# Dados SINTÉTICOS, sem backup, sem rede para o Supabase. Nunca roda contra homologação ou produção.
# Uso: bash scripts/banco-local/testar-seg-02-04.sh   (Docker Desktop ligado)
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.."
RAIZ_W="$(pwd -W 2>/dev/null || pwd)"
NOME="seg-02-04-$$"; TMP="$(mktemp -d)"
trap 'docker rm -f "$NOME" >/dev/null 2>&1; rm -rf "${TMP:?}"' EXIT
S04=20261212090001_seg04_is_admin_sem_anon.sql
S02=20261212090002_seg02_cupons_publicos_so_ativos.sql

docker version >/dev/null 2>&1 || { echo "Bail out! Docker não está rodando"; exit 1; }
docker run -d --rm --name "$NOME" -e POSTGRES_PASSWORD=teste-local -v "$RAIZ_W:/repo:ro" postgres:17 >/dev/null \
  || { echo "Bail out! não subiu o postgres:17"; exit 1; }
pronto=0
for _ in $(seq 1 60); do
  if docker logs "$NOME" 2>&1 | grep -q "PostgreSQL init process complete" \
     && docker exec "$NOME" psql -U postgres -XtAc "select 1" >/dev/null 2>&1; then pronto=1; break; fi
  sleep 1
done
[ $pronto = 1 ] || { echo "Bail out! o Postgres local não ficou pronto"; exit 1; }
docker exec "$NOME" bash -c 'apt-get update -qq >/dev/null 2>&1 && apt-get install -y -qq postgresql-17-pgtap >/dev/null 2>&1' \
  || { echo "Bail out! não instalou o pgTAP"; exit 1; }

sql() { local db=$1; shift; docker exec -i "$NOME" psql -U postgres -d "$db" -X -q -v ON_ERROR_STOP=1 "$@"; }
val() { docker exec -i "$NOME" psql -U postgres -d "$1" -X -q -At -v ON_ERROR_STOP=1 -c "$2"; }
n=0; falhas=0
ok()  { n=$((n+1)); echo "ok $n - $1"; }
nok() { n=$((n+1)); falhas=$((falhas+1)); echo "not ok $n - $1"; [ -n "${2:-}" ] && sed 's/^/# /' <<<"$2" | tail -12; }
echo "TAP version 13"

# Banco com as roles e schemas do Supabase (sintéticos) e as migrations; $2 = última migration a aplicar (inclusive).
montar() {
  docker exec "$NOME" createdb -U postgres "$1" || return 1
  sql "$1" <<'SQL' >/dev/null || return 1
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create role authenticator login noinherit; grant anon, authenticated, service_role to authenticator;
  end if; end $$;
create schema auth; create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $f$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $f$;
create schema extensions;
grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
SQL
  for m in $(ls supabase/migrations | grep -E '^[0-9]{14}_.+\.sql$' | sort); do
    [[ "$m" > "$2" ]] && break
    sql "$1" -1 -f "/repo/supabase/migrations/$m" >/dev/null 2>"$TMP/mig.err" \
      || { echo "# migration $m: $(tail -3 "$TMP/mig.err")"; return 1; }
  done
}

# ---- 1. pgTAP com todas as migrations ---------------------------------------------------------------------------------
if montar t_tudo "$S02"; then ok "todas as migrations, até a $S02, aplicadas num banco limpo"
else nok "montagem com todas as migrations"; echo "Bail out! montagem"; exit 1; fi
docker exec "$NOME" psql -U postgres -d t_tudo -X -q -At -v ON_ERROR_STOP=1 -f /repo/supabase/tests/seg_02_04_test.sql > "$TMP/tap.txt" 2>&1
total="$(grep -cE '^(not )?ok ' "$TMP/tap.txt")"; ruins="$(grep -cE '^not ok ' "$TMP/tap.txt")"
if [ "$total" = 24 ] && [ "$ruins" = 0 ]; then ok "pgTAP seg_02_04_test.sql: 24/24"
else nok "pgTAP seg_02_04_test.sql: $((total-ruins))/$total (esperado 24/24)" "$(grep -vE '^ok ' "$TMP/tap.txt")"; fi

# ---- 2. guarda da SEG-02 contra deriva --------------------------------------------------------------------------------
guarda() { # $1 banco, $2 descrição, $3 SQL que planta a deriva
  montar "$1" "$S04" || { nok "montagem ($2)"; return; }
  sql "$1" -c "$3" >/dev/null || { nok "plantar a deriva ($2)"; return; }
  antes="$(val "$1" "select string_agg(policyname||'|'||cmd||'|'||roles::text||'|'||coalesce(qual,''), ';' order by policyname) from pg_policies where tablename='cupons'")"
  if sql "$1" -1 -f "/repo/supabase/migrations/$S02" >/dev/null 2>"$TMP/g.err"; then nok "guarda NÃO parou: $2"; return; fi
  depois="$(val "$1" "select string_agg(policyname||'|'||cmd||'|'||roles::text||'|'||coalesce(qual,''), ';' order by policyname) from pg_policies where tablename='cupons'")"
  grep -q 'SEG-02: políticas de SELECT de public.cupons fora do esperado (deriva); nada foi mudado' "$TMP/g.err" && [ "$antes" = "$depois" ] \
    && ok "guarda para e não muda nada: $2" || nok "guarda: $2" "$(cat "$TMP/g.err"; echo "antes=$antes"; echo "depois=$depois")"
}
guarda t_g1 "política manual a mais em cupons" 'create policy "anon lê cupons" on public.cupons for select to anon using (true)'
guarda t_g2 "leitura pública trocada (só anon)" 'drop policy "leitura pública" on public.cupons; create policy "leitura pública" on public.cupons for select to anon using (true)'
guarda t_g3 "leitura pública com outra condição" 'drop policy "leitura pública" on public.cupons; create policy "leitura pública" on public.cupons for select to anon, authenticated using (posicao >= 0)'
guarda t_g4 "sem nenhuma política de SELECT" 'drop policy "leitura pública" on public.cupons'

# ---- 3. reexecução ----------------------------------------------------------------------------------------------------
if sql t_tudo -1 -f "/repo/supabase/migrations/$S04" >/dev/null 2>"$TMP/r.err"; then ok "SEG-04 roda de novo sem erro (revoke/grant idempotentes)"
else nok "SEG-04 reexecutada" "$(cat "$TMP/r.err")"; fi
if sql t_tudo -1 -f "/repo/supabase/migrations/$S02" >/dev/null 2>"$TMP/r.err"; then nok "SEG-02 reexecutada passou (devia parar na guarda)"
else grep -q 'fora do esperado (deriva)' "$TMP/r.err" && ok "SEG-02 recusa rodar duas vezes (a guarda vê as políticas novas)" || nok "SEG-02 reexecutada" "$(cat "$TMP/r.err")"; fi

# ---- 4. as migrations não têm código de cupom nem passo de exploração --------------------------------------------------
if sed 's/--.*$//' "supabase/migrations/$S04" "supabase/migrations/$S02" | grep -qiE '\b(insert|update|delete|truncate|copy)\b'; then
  nok "as migrations da SEG têm escrita de dados"; else ok "as migrations da SEG não escrevem dados (só privilégio e política)"; fi
if grep -qE "'[A-Z0-9]{4,}'" <(sed 's/--.*$//' "supabase/migrations/$S04" "supabase/migrations/$S02" | grep -v "SEG-02:" | sed "s/'SELECT'//g"); then
  nok "as migrations da SEG citam um literal com cara de código de cupom"; else ok "as migrations da SEG não citam código de cupom"; fi

echo "1..$n"
[ $falhas = 0 ] && echo "# todos os $n passaram" || echo "# $falhas de $n falharam"
[ $falhas = 0 ]
