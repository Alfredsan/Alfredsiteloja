#!/usr/bin/env bash
# =====================================================================================================================
# DRIFT-HOM-01, PRs 1 a 3: aplica TODAS as migrations do repositório, na ordem de versão, num Postgres LOCAL e
# DESCARTÁVEL (imagem supabase/postgres, sem rede e sem porta), como "postgres" SEM superusuário, e confere:
#   1. o SHA-256 das migrations já aplicadas na homologação (não podem ser reescritas);
#   2. a 20261215090001 falha sem a loja matriz (depende da carga) e passa com a linha sintética, que sai em seguida;
#   3. quando a 20261215234239 e a 20261216000001 existem: a segunda não muda nenhuma função (definição, dono e ACL);
#   4. o pgTAP de cada migration da onda presente (supabase/tests/onda_*_test.sql). Os da regularização rodam logo depois
#      da própria migration, no estado que ela deixa (Etapa B: onda_etapa_b_test.sql; 20261215234239:
#      onda_ponte_234239_test.sql; 20261216000002: onda_pontes_acl_test.sql). A ONDA-ACL-01 (20261221120001) muda depois o
#      dono das 10 funções, a ACL e as políticas das 4 tabelas; o estado final é conferido pelo onda_acl_01_test.sql.
#      Os demais rodam no fim.
# Nunca conecta na homologação nem na produção. Sem dado real.
# Uso: bash scripts/banco-local/testar-onda.sh   (Docker ligado)
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.."
RAIZ_W="$(pwd -W 2>/dev/null || pwd)"
IMG="public.ecr.aws/supabase/postgres:17.11.0.002"
NOME="testar-onda-$$"; TMP="$(mktemp -d)"
trap 'docker rm -f "$NOME" >/dev/null 2>&1; rm -rf "${TMP:?}"' EXIT
para() { echo "Bail out! $1"; exit 1; }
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
echo "TAP version 13"
[ "$(sql -At -c "select rolsuper from pg_roles where rolname = current_user")" = f ] && ok "as migrations rodam como postgres sem superusuário" || nok "postgres é superusuário"

ETAPA_B=20261215090001_arq07_etapa_b_pedidos_pagamentos.sql
P234=20261215234239_arq07_rpc_ponte_public.sql
P001=20261216000001_arq07_rpc_ponte_public.sql
P002=20261216000002_validacao_ponte.sql
hash_de() { case "$1" in
  "$ETAPA_B") echo 9b432158d96b377584b2d0fb28f0cb89c20e1d98d4f9f07c517414dd106572f8;;
  "$P234"|"$P001") echo d36de8ff536ff736ce148db98688deeb78e1f258fde0d92ec78c6502f3e494dd;;
  "$P002") echo f355b1fe653f47fd6fb656ff3b8b74491c83b8dcb1bb1b13f774d0b141bac830;;
esac; }
for m in "$ETAPA_B" "$P234" "$P001" "$P002"; do
  [ -f "supabase/migrations/$m" ] || { echo "# ausente nesta branch: $m"; continue; }
  [ "$(sha256sum < "supabase/migrations/$m" | cut -d' ' -f1)" = "$(hash_de "$m")" ] && ok "SHA-256 de $m" || nok "SHA-256 de $m mudou (migration já aplicada não se reescreve)"
done

funcoes() { sql -At -c "select md5(string_agg(pg_get_functiondef(p.oid) || p.proowner::text || coalesce(p.proacl::text, '-'), '|' order by p.oid::regprocedure::text))
  from pg_proc p where p.pronamespace in ('public'::regnamespace, 'catalogo'::regnamespace) and p.prokind = 'f'"; }
aplica() { sql -1 -f "/repo/supabase/migrations/$1" >/dev/null 2>"$TMP/mig.err"; }
roda_pgtap() {
  local t="$1"
  sql -At -f "/repo/$t" > "$TMP/tap.txt" 2>&1; local rc=$?
  local total ruins
  total="$(grep -cE '^(not )?ok ' "$TMP/tap.txt")"; ruins="$(grep -cE '^not ok ' "$TMP/tap.txt")"
  if [ $rc = 0 ] && [ "$ruins" = 0 ] && [ "$total" -gt 0 ] && grep -qx "1\.\.$total" "$TMP/tap.txt"; then ok "pgTAP $(basename "$t")${2:-}: $total de $total"
  else nok "pgTAP $(basename "$t")${2:-}: $ruins falha(s) em $total (saída $rc)" "$(grep -vE '^ok ' "$TMP/tap.txt")"; fi
}
teste_de() { case "$1" in
  "$ETAPA_B") echo supabase/tests/onda_etapa_b_test.sql;;
  "$P234") echo supabase/tests/onda_ponte_234239_test.sql;;
  "$P002") echo supabase/tests/onda_pontes_acl_test.sql;;
esac; }
NO_PONTO=" $(for x in "$ETAPA_B" "$P234" "$P002"; do teste_de "$x"; done | tr '\n' ' ')"
for m in $(ls supabase/migrations | grep -E '^[0-9]{14}_.+\.sql$' | sort); do
  if [ "$m" = "$ETAPA_B" ]; then
    if aplica "$m"; then nok "a Etapa B passou sem a loja matriz (esperado: parar)"
    else grep -q 'taxa_servico da loja CP-MATRIZ está nula' "$TMP/mig.err" && ok "a Etapa B para, e desfaz tudo, sem a loja matriz da carga" || nok "Etapa B sem a loja" "$(cat "$TMP/mig.err")"; fi
    sql -c "insert into catalogo.lojas (codigo, nome, taxa_servico) values ('CP-MATRIZ', 'Loja sintética da 20261215090001', 0.99)" >/dev/null || para "loja sintética"
  fi
  antes=""; [ "$m" = "$P001" ] && [ -f "supabase/migrations/$P234" ] && antes="$(funcoes)"
  aplica "$m" && ok "migration $m" || { nok "migration $m" "$(cat "$TMP/mig.err")"; para "migration $m"; }
  if [ "$m" = "$ETAPA_B" ]; then
    sql -c "delete from catalogo.lojas where codigo = 'CP-MATRIZ'" >/dev/null || para "limpeza da loja sintética"
  fi
  if [ -n "$antes" ]; then [ "$antes" = "$(funcoes)" ] && ok "a 20261216000001 não muda nada depois da 20261215234239 (definição, dono e ACL das funções)" || nok "a 20261216000001 mudou alguma função"; fi
  t="$(teste_de "$m")"; [ -n "$t" ] && [ -f "$t" ] && roda_pgtap "$t" " (logo depois da $m)"
done

for t in supabase/tests/onda_*_test.sql; do
  case "$NO_PONTO" in *" $t "*) continue;; esac
  roda_pgtap "$t"
done
echo "1..$n"
[ $falhas = 0 ] && echo "# todos os $n passaram" || echo "# $falhas de $n falharam"
[ $falhas = 0 ]
