#!/usr/bin/env bash
# =====================================================================================================================
# Prova, num Postgres 17 LOCAL e descartável (docker, sem porta publicada, sem rede com nada), de que o
# supabase/conferencia/contar-bairros.sql só lê (ADM-BAIRROS, PR #89; OK do Alfredo em 09/12):
#   1. o arquivo de verdade, com os flags do wrapper (-X -q -A -t -F '|' ON_ERROR_STOP=1), imprime só "n|n|n":
#      0|0|10 com 10 bairros de taxa própria; 1|1|10 com um vizinho de polo e taxa nula a mais;
#   2. escrever falha: o mesmo arquivo com o select trocado por INSERT, UPDATE ou DELETE (o preâmbulo
#      "begin transaction read only" + statement_timeout é o do arquivo, sem mudar nada) dá
#      "cannot execute ... in a read-only transaction", código 3, e a tabela continua igual;
#   3. statement_timeout vale: o select trocado por pg_sleep(12) é cancelado ("statement timeout").
# Não toca na homologação nem na produção. Uso (Git Bash, Docker ligado): scripts/banco/testar-contagem-pg.sh
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
DIR="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(cd "$DIR/../.." && pwd)"
SQL="$RAIZ/supabase/conferencia/contar-bairros.sql"
TMP="$(mktemp -d)"; NOME="contagem-pg-teste-$$"
trap 'docker rm -f "$NOME" >/dev/null 2>&1; rm -rf "${TMP:?}"' EXIT
docker version >/dev/null 2>&1 || { echo "Bail out! Docker não está rodando"; exit 1; }

n=0; falhas=0
ok()  { n=$((n+1)); echo "ok $n - $1"; }
nok() { n=$((n+1)); falhas=$((falhas+1)); echo "not ok $n - $1"; [ -n "${2:-}" ] && sed 's/^/# /' <<<"$2"; }

# Variantes: o arquivo de verdade com o bloco do select (do "select" ao "from catalogo.bairros;") trocado.
variante() {  # nome, comando
  python -I - "$(cygpath -m "$SQL" 2>/dev/null || echo "$SQL")" "$(cygpath -m "$TMP" 2>/dev/null || echo "$TMP")/$1.sql" "$2" <<'PY'
import re, sys
s = open(sys.argv[1], encoding="utf-8").read()
novo, k = re.subn(r"(?ms)^select count\(\*\).*?from catalogo\.bairros;\n", sys.argv[3] + "\n", s)
assert k == 1, "select não encontrado"
open(sys.argv[2], "w", encoding="utf-8", newline="\n").write(novo)
PY
}
cp "$SQL" "$TMP/real.sql"
variante insert "insert into catalogo.bairros (nome, taxa) values ('escrita', 1.00);"
variante update "update catalogo.bairros set taxa = taxa + 1;"
variante delete "delete from catalogo.bairros;"
variante sono   "select pg_sleep(12);"

docker run -d --rm --name "$NOME" -e POSTGRES_PASSWORD=teste-local -v "$(cygpath -m "$TMP" 2>/dev/null || echo "$TMP"):/t:ro" \
  postgres:17 >/dev/null || { echo "Bail out! não deu para subir o postgres:17"; exit 1; }
pronto=0
for _ in $(seq 1 60); do
  if docker logs "$NOME" 2>&1 | grep -q "PostgreSQL init process complete" \
     && docker exec "$NOME" psql -U postgres -XtAc "select 1" >/dev/null 2>&1; then pronto=1; break; fi
  sleep 1
done
[ $pronto = 1 ] || { echo "Bail out! o Postgres local não ficou pronto"; exit 1; }
psql_c() { docker exec "$NOME" psql -U postgres -X -v ON_ERROR_STOP=1 -qtAc "$1"; }
rodar() {  # arquivo → $SAIDA (stdout), $ERRO (stderr), $CODIGO; os mesmos flags do wrapper
  SAIDA="$(docker exec "$NOME" psql -U postgres -X -q -A -t -F '|' -v ON_ERROR_STOP=1 -f "/t/$1" 2>"$TMP/erro")"; CODIGO=$?
  ERRO="$(cat "$TMP/erro")"
}
psql_c "create schema catalogo;
        create table catalogo.bairros (id serial primary key, nome text not null, polo_id int references catalogo.bairros(id), taxa numeric(10,2));
        insert into catalogo.bairros (nome, taxa) select 'bairro ' || g, 5 + g from generate_series(1, 10) g;" \
  || { echo "Bail out! não deu para criar a tabela de teste"; exit 1; }
retrato() { psql_c "select count(*) || ':' || coalesce(sum(taxa), 0) from catalogo.bairros"; }
ANTES="$(retrato)"

echo "TAP version 13"
rodar real.sql
if [ $CODIGO = 0 ] && [ "$SAIDA" = "0|0|10" ] && [ -z "$ERRO" ]; then ok "arquivo de verdade, 10 bairros de taxa própria: só a linha 0|0|10"
else nok "0|0|10" "código $CODIGO; saída: $SAIDA; erro: $ERRO"; fi

for v in insert update delete; do
  rodar "$v.sql"
  if [ $CODIGO = 3 ] && grep -qF "cannot execute ${v^^} in a read-only transaction" <<<"$ERRO" && [ -z "$SAIDA" ] \
     && [ "$(retrato)" = "$ANTES" ]; then ok "escrever falha: ${v^^} dentro da transação do arquivo dá \"read-only transaction\", código 3, tabela igual"
  else nok "escrever falha (${v^^})" "código $CODIGO; saída: $SAIDA; erro: $ERRO; retrato: $(retrato) × $ANTES"; fi
done

rodar sono.sql
if [ $CODIGO = 3 ] && grep -qF "canceling statement due to statement timeout" <<<"$ERRO"; then ok "statement_timeout do arquivo cancela uma consulta longa"
else nok "statement_timeout" "código $CODIGO; erro: $ERRO"; fi

psql_c "insert into catalogo.bairros (nome, polo_id, taxa) values ('vizinho', 1, null);" || nok "preparar o vizinho"
rodar real.sql
if [ $CODIGO = 0 ] && [ "$SAIDA" = "1|1|10" ]; then ok "com um vizinho de polo e taxa nula: 1|1|10 (a consulta conta o que deve)"
else nok "1|1|10" "código $CODIGO; saída: $SAIDA; erro: $ERRO"; fi

echo "1..$n"
[ $falhas = 0 ] && echo "# todos os $n testes passaram" || echo "# $falhas de $n falharam"
exit $(( falhas > 0 ))
