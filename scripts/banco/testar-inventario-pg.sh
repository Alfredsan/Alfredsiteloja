#!/usr/bin/env bash
# =====================================================================================================================
# Testes do supabase/producao/inventario.sql (PROD-01, etapa 1) num Postgres 17 LOCAL e descartável (docker, sem porta
# publicada). Não toca na homologação nem na produção. Monta um estado "como a produção antes da Fase 1": roles do
# Supabase (sem senha), auth.uid() falso, as migrations antigas (20261005120000, 20261005130000, 20261116112829), o
# cardápio do supabase/seed.sql e uma public.vw_bairros_web criada FORA das migrations (achado de 06/12).
# Casos: roda com saída 0 e todas as seções; duas rodadas dão a mesma saída (determinismo); sem
# default_transaction_read_only=on na sessão, aborta antes de ler; a transação é READ ONLY (uma cópia com um CREATE no
# meio falha); o arquivo não tem comando de escrita; a vw_bairros_web legada aparece (dono, ACL, dependências) e a
# 200003 colide com ela; depois das outras migrations da Fase 1, a impressão "sem loja_id" das 8 tabelas não muda e a
# "com loja_id" muda (seção 4.2, item 12); as colunas loja_id passam a existir.
# LIMITE: o backup de 03/12 (roles.sql, schema.sql, data.sql) não está nesta máquina; o "lado backup" da seção 4.1 fica
# para quando a pasta for montada. Este teste usa só o que está no repositório.
# Uso (Git Bash, Docker ligado): scripts/banco/testar-inventario-pg.sh   → TAP; 0 só se tudo passar.
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.."
RAIZ_W="$(pwd -W 2>/dev/null || pwd)"
NOME="inventario-teste-$$"; TMP="$(mktemp -d)"
trap 'docker rm -f "$NOME" >/dev/null 2>&1; rm -rf "${TMP:?}"' EXIT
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
sql()  { docker exec -i "$NOME" psql -U postgres -X -q -v ON_ERROR_STOP=1 "$@"; }
inv()  { docker exec -e PGOPTIONS="${1--c default_transaction_read_only=on -c statement_timeout=30s}" "$NOME" \
           psql -U postgres -X -A -t -F '|' -v ON_ERROR_STOP=1 -f "${2:-/repo/supabase/producao/inventario.sql}"; }
mig()  { sql -1 -f "/repo/supabase/migrations/$1" >/dev/null 2>"$TMP/mig.err"; }

n=0; falhas=0
ok()  { n=$((n+1)); echo "ok $n - $1"; }
nok() { n=$((n+1)); falhas=$((falhas+1)); echo "not ok $n - $1"; [ -n "${2:-}" ] && sed 's/^/# /' <<<"$2" | tail -6; }
echo "TAP version 13"

sql <<'EOF' >/dev/null || { echo "Bail out! montagem"; exit 1; }
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create role authenticator login noinherit; grant anon, authenticated, service_role to authenticator;
create schema auth; create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create schema extensions;
EOF
for m in 20261005120000_cardapio.sql 20261005130000_visitante_so_le.sql 20261116112829_arq03_passo1_colunas_imagem_id_nova_sem_fundo.sql; do
  mig "$m" || { echo "Bail out! migration $m: $(tail -2 "$TMP/mig.err")"; exit 1; }
done
sql -1 -f /repo/supabase/seed.sql >/dev/null 2>"$TMP/seed.err" || { echo "Bail out! seed: $(tail -2 "$TMP/seed.err")"; exit 1; }
sql -c "create view public.vw_bairros_web as select nome, taxa from public.bairros; grant select on public.vw_bairros_web to anon;" >/dev/null

# ---- estático: nenhum comando de escrita no arquivo (fora de comentários) ------------------------------------------
sem_coment="$(sed 's/--.*$//' supabase/producao/inventario.sql)"
if grep -qiE '^[[:space:]]*(insert|update|delete|merge|create|alter|drop|grant|revoke|truncate|copy|vacuum|analyze|reindex|cluster|comment|security|refresh|lock|call|commit)\b|^[[:space:]]*end[[:space:]]*;' <<<"$sem_coment"; then
  nok "o inventario.sql tem comando de escrita" "$(grep -niE '^[[:space:]]*(insert|update|delete|merge|create|alter|drop|grant|revoke|truncate|copy|commit)\b|^[[:space:]]*end[[:space:]]*;' <<<"$sem_coment")"
else ok "o inventario.sql não tem comando de escrita (fora de comentários)"; fi
grep -qx 'begin transaction read only;' supabase/producao/inventario.sql && [ "$(grep -v '^ *$' supabase/producao/inventario.sql | tail -1)" = 'rollback;' ] \
  && ok "abre com 'begin transaction read only' e termina em rollback" || nok "abertura/fechamento da transação"

# ---- antes da Fase 1 -------------------------------------------------------------------------------------------------
inv > "$TMP/antes1.txt" 2>"$TMP/antes1.err"; rc=$?
[ $rc = 0 ] && ok "antes da Fase 1: saída 0" || nok "antes da Fase 1: saída $rc" "$(cat "$TMP/antes1.err")"
inv > "$TMP/antes2.txt" 2>/dev/null
cmp -s "$TMP/antes1.txt" "$TMP/antes2.txt" && ok "duas rodadas: saída idêntica (determinismo)" || nok "duas rodadas diferem" "$(diff "$TMP/antes1.txt" "$TMP/antes2.txt" | head)"
for s in 00 09 01a 01b 01c 02 03a 03b 03c 04a 04b 05 06a 06b 07a 07b 07c 08a 08b 10a 10b 11-2a 11-2b 11-2c 101 12 90 91 fim; do
  grep -q "^== $s\b" "$TMP/antes1.txt" || { nok "seção $s ausente"; continue; }
done
ok "todas as 29 seções presentes"
grep -q '^schema catalogo existe=false$' "$TMP/antes1.txt" && grep -q '^view public.vw_bairros_web existe=true$' "$TMP/antes1.txt" \
  && ok "07a: catalogo ausente e vw_bairros_web legada presente" || nok "07a errado" "$(sed -n '/== 07a/,/== 07b/p' "$TMP/antes1.txt")"
grep -q '^dono|postgres|' "$TMP/antes1.txt" && grep -q '^acl|acl|postgres|anon|SELECT|f$' "$TMP/antes1.txt" && grep -q '^depende-de|pg_class|bairros|nome$' "$TMP/antes1.txt" \
  && ok "10.1: dono, ACL do anon e dependência da vw_bairros_web legada" || nok "10.1 incompleta" "$(sed -n '/== 101/,/== 12/p' "$TMP/antes1.txt")"
grep -q '^leitura pública\|^public|cupons|leitura pública|SELECT|PERMISSIVE|anon,authenticated|true|-$' "$TMP/antes1.txt" \
  && ok "04b: política 'leitura pública' de cupons lida (nome, comando, roles, USING)" || nok "04b sem a política de cupons" "$(grep cupons "$TMP/antes1.txt" | head)"
grep -q '^cupons|' <(sed -n '/^== 90/,/^== 91/p' "$TMP/antes1.txt") && ok "90: contagens das tabelas do cardápio" || nok "90 sem contagens"
grep -q '^bairros|[0-9a-f]\{64\}|[0-9a-f]\{64\}$' "$TMP/antes1.txt" && ok "12: impressão digital em SHA-256, com e sem loja_id" || nok "12 fora do formato"
! grep -qiE 'select .* from public\.(bairros|cupons)' <(sed -n '/^== 12/,/^== 90/p' "$TMP/antes1.txt") && ok "12: nenhuma linha de dado sai (só hash)" || nok "12 vazou linha"

# ---- sessão sem PGOPTIONS e transação só de leitura ------------------------------------------------------------------
inv "" > "$TMP/sem.txt" 2>"$TMP/sem.err"; rc=$?
[ $rc != 0 ] && grep -q 'default_transaction_read_only=on' "$TMP/sem.err" && ! grep -q '^== 01a' "$TMP/sem.txt" \
  && ok "sem default_transaction_read_only na sessão: aborta antes de ler" || nok "sem PGOPTIONS não abortou ($rc)" "$(cat "$TMP/sem.err")"
docker exec "$NOME" sh -c "sed 's/^set local statement_timeout = .30s.;/create table public.nao_pode(x int);/' /repo/supabase/producao/inventario.sql > /tmp/escrita.sql"
inv "-c default_transaction_read_only=on" /tmp/escrita.sql > /dev/null 2>"$TMP/escrita.err"; rc=$?
[ $rc != 0 ] && grep -qi 'read-only transaction' "$TMP/escrita.err" && [ "$(sql -tAc "select to_regclass('public.nao_pode') is null")" = t ] \
  && ok "um CREATE dentro do inventário falha (transação READ ONLY) e nada é criado" || nok "escrita não foi barrada ($rc)" "$(cat "$TMP/escrita.err")"

# ---- Fase 1 aplicada por cima (a 200003 colide com a view legada) ----------------------------------------------------
mig 20261203200001_catalogo_base.sql && mig 20261203200002_catalogo_complementares.sql \
  || { echo "Bail out! 200001/200002: $(tail -2 "$TMP/mig.err")"; exit 1; }
if mig 20261203200003_vw_bairros_web.sql; then nok "a 200003 deveria colidir com a vw_bairros_web legada"
else grep -q 'already exists' "$TMP/mig.err" && ok "a 200003 colide com a vw_bairros_web legada (o que o inventário mostra antes do push)" \
     || nok "a 200003 falhou por outro motivo" "$(cat "$TMP/mig.err")"; fi
mig 20261203200004_fn_cotar_pedido.sql && mig 20261203200005_arq02_loja_id_e_salvar_loja.sql \
  || { echo "Bail out! 200004/200005: $(tail -2 "$TMP/mig.err")"; exit 1; }
inv > "$TMP/depois.txt" 2>"$TMP/depois.err"; rc=$?
[ $rc = 0 ] && ok "depois da Fase 1: saída 0" || nok "depois da Fase 1: saída $rc" "$(cat "$TMP/depois.err")"
imp() { sed -n '/^== 12 /,/^== 90/p' "$1" | grep -v '^=='; }
[ "$(imp "$TMP/antes1.txt" | cut -d'|' -f1,3)" = "$(imp "$TMP/depois.txt" | cut -d'|' -f1,3)" ] \
  && ok "impressão SEM loja_id das 8 tabelas igual antes e depois" || nok "impressão sem loja_id mudou" "$(diff <(imp "$TMP/antes1.txt") <(imp "$TMP/depois.txt"))"
[ "$(imp "$TMP/antes1.txt" | cut -d'|' -f2)" != "$(imp "$TMP/depois.txt" | cut -d'|' -f2)" ] \
  && ok "impressão COM loja_id muda (a coluna nasceu nula)" || nok "impressão com loja_id não mudou"
[ "$(grep -c '^coluna loja_id|.*|t$' "$TMP/depois.txt")" = 8 ] && grep -q '^schema catalogo existe=true$' "$TMP/depois.txt" \
  && ok "07a depois: catalogo e loja_id nas 8 tabelas" || nok "07a depois errado" "$(sed -n '/== 07a/,/== 07b/p' "$TMP/depois.txt")"

echo "1..$n"
[ $falhas = 0 ] && echo "# todos os $n passaram" || echo "# $falhas de $n FALHARAM"
exit $(( falhas > 0 ))
