#!/usr/bin/env bash
# =====================================================================================================================
# Testes do scripts/banco-local/ensaio-restauracao.sh com um backup SINTÉTICO (só o que está no repositório: roles do
# Supabase sem senha, as migrations antigas e o supabase/seed.sql), mais um valor-canário. Nenhum dado real.
# Casos (seção 5 de docs/banco/ensaio-restauracao-03-12.md):
#   1. backup certo: restaura, conta, compara com um export sintético, roda o inventário e apaga tudo (saída 0);
#   2. lista de hashes com um hash trocado: para na etapa 1, antes de subir o container;
#   3. schema.sql sem a linha de versão: para na etapa 2;
#   4. data.sql que viola uma constraint: para na etapa 4, e a saída não traz o valor da linha (só o SQLSTATE);
#   5. depois de cada caso, nenhum container nem volume do ensaio sobra, e a cópia temporária sumiu;
#   6. o valor-canário nunca aparece na saída nem na pasta de evidência.
# Uso (Git Bash, Docker ligado): scripts/banco-local/testar-ensaio-restauracao.sh   → TAP; 0 só se tudo passar.
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.."
S=scripts/banco-local/ensaio-restauracao.sh
TMP="$(mktemp -d)"; trap 'rm -rf "${TMP:?}"' EXIT
export ENSAIO_TMP="$TMP"
CANARIO="canario-ensaio-7f3a9c@exemplo.invalid"
docker version >/dev/null 2>&1 || { echo "Bail out! Docker não está rodando"; exit 1; }
n=0; falhas=0
ok()  { n=$((n+1)); echo "ok $n - $1"; }
nok() { n=$((n+1)); falhas=$((falhas+1)); echo "not ok $n - $1"; [ -n "${2:-}" ] && sed 's/^/# /' <<<"$2" | tail -8; }
echo "TAP version 13"

montar() {  # $1 = pasta
  mkdir -p "$1"
  cat > "$1/roles.sql" <<'R'
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create role authenticator login noinherit; grant anon, authenticated, service_role to authenticator;
R
  { echo "-- Dumped from database version 17.6"; echo "-- Dumped by pg_dump version 17.6"
    echo "create schema auth; create table auth.users (id uuid primary key, email text unique);"
    echo 'create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;'
    for m in 20261005120000_cardapio.sql 20261005130000_visitante_so_le.sql 20261116112829_arq03_passo1_colunas_imagem_id_nova_sem_fundo.sql; do
      cat "supabase/migrations/$m"; echo; done
    echo "create view public.vw_bairros_web as select nome, taxa from public.bairros;"
  } > "$1/schema.sql"
  { cat supabase/seed.sql; echo
    echo "insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000aa', '$CANARIO');"
    echo "insert into public.admins (user_id) values ('00000000-0000-0000-0000-0000000000aa');"
  } > "$1/data.sql"
}
sobrou() { docker ps -aq --filter "name=^ensaio-0312-" | grep -q . || docker volume ls -q --filter "name=^ensaio-0312-" | grep -q . \
           || ls -d "$TMP"/ensaio-0312-* >/dev/null 2>&1; }
canario_em() { grep -rqF "$CANARIO" "$@" 2>/dev/null; }

# ---- caso 1: backup certo ---------------------------------------------------------------------------------------
B="$TMP/b1"; E="$TMP/e1"; X="$TMP/x1"; montar "$B"; mkdir -p "$X"
(cd "$B" && sha256sum roles.sql schema.sql data.sql > SHA256SUMS)
printf "INSERT INTO public.produtos (id, titulo) VALUES ('p1', 'A (1)'), ('p2', 'B'');(x'), ('p3', 'C');\n" > "$X/produtos_rows.sql"
printf "INSERT INTO public.admins (user_id) VALUES ('u1');\n" > "$X/admins_rows.sql"
SAIDA="$(bash "$S" "$B" "$E" "$X" 2>&1)"; COD=$?
if [ $COD = 0 ] && grep -q "ENSAIO APROVADO" <<<"$SAIDA" && grep -q "hashes conferidos com a lista da época (SHA256SUMS)" <<<"$SAIDA" \
   && grep -q "major 17" <<<"$SAIDA" && grep -qE '^public\.produtos\|[0-9]+$' "$E/contagens-backup.txt" \
   && grep -qx 'public.produtos|3' "$E/contagens-export.txt" && grep -qx 'public.admins|1' "$E/contagens-export.txt" \
   && grep -qE '^public\.admins +1 +1 0$' "$E/comparacao.txt" \
   && grep -q '^12 impressao-digital · [0-9a-f]\{64\}$' "$E/inventario-hashes.txt" && [ -s "$E/inventario-secao-90.txt" ]; then
  ok "caso 1: backup sintético certo restaura, conta, compara com o export (aspas e parênteses dentro de valores) e roda o inventário"
else nok "caso 1 (saída $COD)" "$SAIDA"; fi
sobrou && nok "caso 1: sobrou container, volume ou cópia" || ok "caso 1: nada sobrou (container, volume, cópia)"
if ! canario_em "$E" && ! grep -qF "$CANARIO" <<<"$SAIDA"; then ok "caso 1: o canário (que está no data.sql) não aparece na saída nem na evidência"; else nok "caso 1: canário vazou"; fi
if grep -rqE 'INSERT|insert into|@' "$E"; then nok "caso 1: a evidência tem comando SQL ou e-mail"; else ok "caso 1: a evidência não tem comando SQL nem e-mail"; fi

# ---- caso 2: hash trocado ----------------------------------------------------------------------------------------
B="$TMP/b2"; E="$TMP/e2"; montar "$B"; (cd "$B" && sha256sum roles.sql schema.sql data.sql > SHA256SUMS); echo "-- mudou" >> "$B/data.sql"
SAIDA="$(bash "$S" "$B" "$E" 2>&1)"; COD=$?
[ $COD = 2 ] && grep -q "PAROU na etapa 1: o hash de data.sql não confere" <<<"$SAIDA" && ! grep -q "== 3" <<<"$SAIDA" \
  && ok "caso 2: hash trocado para na etapa 1, antes do container" || nok "caso 2 (saída $COD)" "$SAIDA"
sobrou && nok "caso 2: sobrou algo" || ok "caso 2: nada sobrou"

# ---- caso 3: sem linha de versão ---------------------------------------------------------------------------------
B="$TMP/b3"; E="$TMP/e3"; montar "$B"; sed -i '1,2d' "$B/schema.sql"
SAIDA="$(bash "$S" "$B" "$E" 2>&1)"; COD=$?
[ $COD = 2 ] && grep -q "PAROU na etapa 2" <<<"$SAIDA" && grep -q "SEM lista de hashes" <<<"$SAIDA" \
  && ok "caso 3: sem a linha de versão para na etapa 2 (e sem lista, avisa que o hash vale daqui em diante)" || nok "caso 3 (saída $COD)" "$SAIDA"
sobrou && nok "caso 3: sobrou algo" || ok "caso 3: nada sobrou"

# ---- caso 4: constraint violada, sem vazar o valor ---------------------------------------------------------------
B="$TMP/b4"; E="$TMP/e4"; montar "$B"
echo "insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000bb', '$CANARIO');" >> "$B/data.sql"
SAIDA="$(bash "$S" "$B" "$E" 2>&1)"; COD=$?
[ $COD = 2 ] && grep -qE "PAROU na etapa 4: data.sql falhou \(psql:/b/data.sql:[0-9]+: ERROR: +23505\)" <<<"$SAIDA" \
  && ok "caso 4: constraint violada para na etapa 4 com arquivo:linha:SQLSTATE" || nok "caso 4 (saída $COD)" "$SAIDA"
! grep -qF "$CANARIO" <<<"$SAIDA" && ! canario_em "$E" && ok "caso 4: o valor da linha não aparece (nem na evidência)" || nok "caso 4: vazou" "$SAIDA"
sobrou && nok "caso 4: sobrou algo" || ok "caso 4: nada sobrou"

# ---- caso 5: evidência dentro do repositório é recusada ----------------------------------------------------------
B="$TMP/b5"; montar "$B"
SAIDA="$(bash "$S" "$B" "$(pwd)/tmp-evidencia-teste" 2>&1)"; COD=$?; rm -rf tmp-evidencia-teste
[ $COD = 2 ] && grep -q "dentro do repositório" <<<"$SAIDA" && ok "caso 5: evidência dentro do repositório é recusada" || nok "caso 5" "$SAIDA"

echo "1..$n"
[ $falhas = 0 ] && echo "# todos os $n passaram" || echo "# $falhas de $n falharam"
[ $falhas = 0 ]
