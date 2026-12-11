#!/usr/bin/env bash
# =====================================================================================================================
# Testes do scripts/banco/producao.sh (PROD-01, modo inventario; plano, seção 9). NÃO conecta em nada: psql falso que
# registra os argumentos e o ambiente, git de verdade num repositório temporário com um "origin" local (bare); na cópia
# do roteiro, só a constante ORIGEM_OFICIAL aponta para esse origin. A credencial é falsa e tem uma senha-canário,
# procurada em tudo o que o roteiro escreveu (stdout, stderr, evidência, argumentos e ambiente do psql).
# Uso (Git Bash): scripts/banco/testar-producao.sh   → TAP; 0 só se tudo passar.
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
ORIGEM="$(cd "$(dirname "$0")" && pwd)/producao.sh"
INV_REAL="$(cd "$(dirname "$0")/../.." && pwd)/supabase/producao/inventario.sql"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
REPO="$TMP/repo"; BIN="$TMP/bin"; LOG="$TMP/psql.log"; CIF="$TMP/cifrado"
mkdir -p "$REPO" "$BIN" "$CIF"
GIT_REAL="$(command -v git)"
ORIGEM_GIT="$(cygpath -m "$TMP/origem.git" 2>/dev/null || echo "$TMP/origem.git")"

SENHA='Canario:Senh@-nao-pode/vazar'
SENHA_URL='Canario%3ASenh%40-nao-pode%2Fvazar'
P=rlwmeirtxlocznbpfvff; H=lyxlfhoajxqsdxodlqph
POOLER=aws-0-sa-east-1.pooler.supabase.com
URL_BOA="postgresql://postgres.$P:$SENHA_URL@$POOLER:6543/postgres"

# ---- psql falso ------------------------------------------------------------------------------------------------------
cat > "$BIN/psql" <<EOF
#!/usr/bin/env bash
if [ "\${1:-}" = --version ]; then echo "psql (PostgreSQL) \${PSQL_VERSAO:-17.2}"; exit 0; fi
{ echo "== psql"; for a in "\$@"; do printf 'arg<%s>\n' "\$a"; done
  env | grep -E '^(PG[A-Z]*|PROD_DB_URL)=' | sort
  if [ -n "\${PGPASSFILE:-}" ] && [ -f "\$PGPASSFILE" ]; then echo "passfile=existe"; cp "\$PGPASSFILE" "$TMP/passfile-visto"; fi
} >> "$LOG"
if [ -n "\${ERRO_FALSO:-}" ]; then echo "FATAL: password authentication failed for $SENHA (\$PGHOST)" >&2; exit 2; fi
printf '%s\n' BEGIN DO SET '== 00 sessao' 'read_only=on default_read_only=on' '== 01a roles' 'anon|f|t' '== 90 contagens [fora do hash]' 'loja|1' '== fim' ROLLBACK
[ -n "\${VAZA_NA_SAIDA:-}" ] && echo "eco $SENHA"
exit 0
EOF
chmod +x "$BIN/psql"
export PATH="$BIN:$PATH"

# ---- repositório falso ---------------------------------------------------------------------------------------------
"$GIT_REAL" init -q --bare "$ORIGEM_GIT"
cd "$REPO"
"$GIT_REAL" init -q -b main; "$GIT_REAL" config user.email t@t; "$GIT_REAL" config user.name t
"$GIT_REAL" config core.autocrlf false
"$GIT_REAL" remote add origin "$ORIGEM_GIT"
mkdir -p scripts/banco supabase/producao supabase/conferencia supabase/migrations
sed "s|^ORIGEM_OFICIAL=.*|ORIGEM_OFICIAL=$ORIGEM_GIT|" "$ORIGEM" > scripts/banco/producao.sh
grep -q "^ORIGEM_OFICIAL=$ORIGEM_GIT$" scripts/banco/producao.sh || { echo "Bail out! ORIGEM_OFICIAL não trocado"; exit 1; }
tr -d '\r' < "$INV_REAL" > supabase/producao/inventario.sql
echo "select 1;" > supabase/conferencia/pos-aplicacao.sql
echo "-- antiga" > supabase/migrations/20261116112829_antiga.sql
echo "-- nova 1" > supabase/migrations/20261203200001_um.sql
echo "-- nova 2" > supabase/migrations/20261203200002_dois.sql
printf 'node_modules\n' > .gitignore
sha() { sha256sum "$1" | cut -c1-64; }
plano() {  # plano <commit_aprovado> [linha extra no bloco]
  cat > supabase/producao/plano-fase-producao.md <<EOP
# plano (teste)
### 3.4 Código aprovado e hashes
\`\`\`
COMMIT_APROVADO=$1   # merge
migration 1  supabase/migrations/20261203200001_um.sql   $(sha supabase/migrations/20261203200001_um.sql)
migration 2  supabase/migrations/20261203200002_dois.sql $(sha supabase/migrations/20261203200002_dois.sql)
total        2
sha256  supabase/producao/inventario.sql        $(sha supabase/producao/inventario.sql)
sha256  supabase/conferencia/pos-aplicacao.sql  $(sha supabase/conferencia/pos-aplicacao.sql)
sha256  supabase/producao/desfazer-carga.sql    <preencher>
staging 298343d  MANIFEST e7c860ae…
${2:-}
\`\`\`
## 4. Inventário
EOP
}
plano '<preencher>'
"$GIT_REAL" add -A; "$GIT_REAL" commit -qm codigo; A="$("$GIT_REAL" rev-parse HEAD)"
plano "$A"; "$GIT_REAL" commit -qam "aprova"; "$GIT_REAL" push -q origin main 2>/dev/null

# ---- casos -----------------------------------------------------------------------------------------------------------
n=0; falhas=0
ok()  { n=$((n+1)); echo "ok $n - $1"; }
nok() { n=$((n+1)); falhas=$((falhas+1)); echo "not ok $n - $1"; [ -n "${2:-}" ] && sed 's/^/# /' <<<"$2" | tail -6; }
rodar() {  # rodar <args...>  (ambiente vem do chamador)
  : > "$LOG"; rm -f "$TMP/passfile-visto"
  SAIDA="$(PROD_DB_URL="${URL:-$URL_BOA}" PRODUCAO_DIR_CIFRADO="$CIF" bash scripts/banco/producao.sh "$@" 2>&1)"; RC=$?
}
espera() {  # espera <descrição> <código> [texto esperado na saída] -- args
  local d="$1" c="$2" t="$3"; shift 4
  rodar "$@"
  if [ "$RC" = "$c" ] && { [ -z "$t" ] || grep -qF -- "$t" <<<"$SAIDA"; }; then ok "$d"; else nok "$d (código $RC, esperado $c)" "$SAIDA"; fi
}
sem_segredo() {  # nada com a senha em lugar nenhum
  if grep -rqF -e "$SENHA" -e "$SENHA_URL" "$CIF" "$LOG" 2>/dev/null || grep -qF -e "$SENHA" -e "$SENHA_URL" <<<"$SAIDA"; then
    nok "$1: segredo apareceu"; else ok "$1: nenhum segredo na saída, na evidência nem nos argumentos/ambiente do psql"; fi
}

echo "TAP version 13"
espera "sem modo: recusa" 9 "uso:" --
for m in backup ensaio-restauracao reexportar previa-push repair push carga desfazer-carga; do
  espera "modo $m: recusa (ainda não implementado), sem chamar o psql" 9 "ainda não implementado" -- "$m"
done
[ ! -s "$LOG" ] && ok "nenhum modo de escrita chamou o psql" || nok "algum modo de escrita chamou o psql" "$(cat "$LOG")"
espera "modo desconhecido: recusa" 9 "modo desconhecido" -- xyz
espera "dois argumentos: recusa" 9 "uso:" -- inventario extra

# caminho feliz
espera "inventario com tudo certo: 0" 0 "inventário: ok" -- inventario
EV="$(find "$CIF" -type d -name 'inventario-*' | head -1)"
[ -f "$EV/saida.txt" ] && [ -f "$EV/secoes-sha256.txt" ] && [ -f "$EV/SHA256SUMS.txt" ] && [ -f "$EV/metadados.txt" ] \
  && ok "evidência completa (saida, secoes-sha256, metadados, SHA256SUMS)" || nok "evidência incompleta" "$(ls -R "$CIF")"
grep -q 'fora da comparação' "$EV/secoes-sha256.txt" && ok "seção [fora do hash] marcada" || nok "seção [fora do hash] sem marca" "$(cat "$EV/secoes-sha256.txt")"
(cd "$EV" && sha256sum -c --quiet SHA256SUMS.txt) && ok "SHA256SUMS.txt confere" || nok "SHA256SUMS.txt não confere"
grep -q '^arg<' "$LOG" && ! grep -q 'arg<.*postgresql://' "$LOG" && ! grep -q "arg<.*$POOLER" "$LOG" \
  && ok "psql sem URL nem host em argumento" || nok "URL/host em argumento do psql" "$(cat "$LOG")"
grep -q '^PGPASSFILE=' "$LOG" && ! grep -q '^PGPASSWORD=' "$LOG" && ! grep -q '^PROD_DB_URL=' "$LOG" \
  && ok "psql recebe PGPASSFILE, sem PGPASSWORD e sem PROD_DB_URL no ambiente" || nok "ambiente do psql errado" "$(grep -v '^arg' "$LOG")"
grep -q "^PGOPTIONS=-c default_transaction_read_only=on -c statement_timeout=30s$" "$LOG" \
  && ok "PGOPTIONS só de leitura com statement_timeout" || nok "PGOPTIONS errado" "$(grep PGOPTIONS "$LOG")"
grep -q "^PGPORT=6543$" "$LOG" && grep -q "^PGUSER=postgres.$P$" "$LOG" && grep -q '^PGSSLMODE=require$' "$LOG" \
  && ok "PGPORT, PGUSER e PGSSLMODE certos" || nok "PG* errados" "$(grep '^PG' "$LOG")"
grep -qF "$POOLER:6543:postgres:postgres.$P:Canario\\:Senh@-nao-pode/vazar" "$TMP/passfile-visto" \
  && ok "o arquivo de senha tem a linha presa ao alvo (':' escapado)" || nok "linha do pgpass errada"
[ -z "$(find "$CIF" "${TEMP:-/tmp}" -maxdepth 1 -name 'pgpass-prod-inventario-*' 2>/dev/null)" ] \
  && ok "arquivo de senha apagado no fim" || nok "arquivo de senha sobrou"
sem_segredo "caminho feliz"

# erro do psql com a senha na mensagem: filtrado, código do psql, arquivo apagado
rm -rf "$CIF"/*
ERRO_FALSO=1 espera "psql falha: sai com o código dele" 2 "o psql falhou" -- inventario
grep -q '<redigido>' "$CIF"/*/*/stderr.txt && ok "stderr da evidência filtrado" || nok "stderr não filtrado"
[ -z "$(find "$CIF" -maxdepth 1 -name 'pgpass-prod-inventario-*')" ] && ok "arquivo de senha apagado também no erro" || nok "sobrou arquivo de senha no erro"
sem_segredo "erro do psql"
rm -rf "$CIF"/*
VAZA_NA_SAIDA=1 espera "senha na saída do psql: filtrada (varredura limpa)" 0 "varredura de segredo limpa" -- inventario
sem_segredo "senha na saída"
rm -rf "$CIF"/*

# alvo
URL="postgresql://postgres.$P:$SENHA_URL@$POOLER:5432/postgres" espera "porta 5432: recusa" 9 "6543" -- inventario
URL="postgresql://postgres.$H:$SENHA_URL@$POOLER:6543/postgres" espera "usuário de outro projeto: recusa" 9 "" -- inventario
URL="postgresql://postgres.$P:$SENHA_URL@db.$P.supabase.co:6543/postgres" espera "host fora do pooler: recusa" 9 "pooler" -- inventario
URL="postgresql://postgres.$P:$SENHA_URL@$POOLER:6543/outro" espera "banco diferente de postgres: recusa" 9 "banco" -- inventario
URL="postgresql://postgres.$P@$POOLER:6543/postgres" espera "URL sem senha: recusa" 9 "formato" -- inventario
OUTRA="x-$H-y" espera "ref da homologação em qualquer variável do ambiente: recusa" 9 "homologação" -- inventario
PGPASSWORD=x espera "PGPASSWORD já no ambiente: recusa" 9 "PGPASSWORD" -- inventario
PGHOST=x espera "PGHOST já no ambiente: recusa" 9 "PGHOST" -- inventario
URL=" " espera "PROD_DB_URL vazia (só espaço): recusa" 9 "" -- inventario
PSQL_VERSAO=16.4 espera "psql 16: recusa" 9 "versão 17" -- inventario
touch "$CIF/pgpass-prod-inventario-velho"
espera "arquivo de senha de execução anterior: recusa (mostra só o caminho)" 9 "sobrou arquivo de senha" -- inventario
rm -f "$CIF/pgpass-prod-inventario-velho"
[ ! -s "$LOG" ] && ok "nenhuma recusa de alvo chamou o psql" || nok "uma recusa chamou o psql" "$(cat "$LOG")"

# código exato
echo x > solto.txt; espera "árvore suja: recusa" 9 "árvore não está limpa" -- inventario; rm -f solto.txt
"$GIT_REAL" checkout -q -b outro; espera "ramo diferente de main: recusa" 9 "ramo main" -- inventario; "$GIT_REAL" checkout -q main
"$GIT_REAL" commit -q --allow-empty -m local; espera "HEAD à frente do origin/main: recusa" 9 "difere do origin/main" -- inventario
"$GIT_REAL" reset -q --hard origin/main
mexe() {  # mexe <descrição> <texto esperado> : altera o repo, publica, testa e volta
  "$GIT_REAL" commit -qam "$1" && "$GIT_REAL" push -q origin main 2>/dev/null
  espera "$1: recusa" 9 "$2" -- inventario
  "$GIT_REAL" reset -q --hard "$BOM" && "$GIT_REAL" push -q -f origin main 2>/dev/null
}
BOM="$("$GIT_REAL" rev-parse HEAD)"
echo "-- mudou" >> supabase/producao/inventario.sql; mexe "inventario.sql diferente do hash da 3.4" "inventario.sql"
echo "-- mudou" >> supabase/migrations/20261203200002_dois.sql; mexe "migration diferente do hash da 3.4" "dois.sql"
python -I - supabase/producao/plano-fase-producao.md <<'PY2'
import io, sys
p = sys.argv[1]; t = io.open(p, encoding="utf-8", newline="").read()
t = "\n".join(l for l in t.split("\n") if "20261203200002_dois" not in l).replace("total        2", "total        1")
io.open(p, "w", encoding="utf-8", newline="").write(t)
PY2
mexe "migration na pasta fora da lista fechada da 3.4" "lista fechada"
plano '<preencher>'; mexe "COMMIT_APROVADO não preenchido" "COMMIT_APROVADO"
plano "$A" "migration 3  supabase/migrations/<versão da seção 10, se houver>  <preencher>"; mexe "linha opcional não resolvida" "não preenchida"
plano "$(printf 'f%.0s' {1..40})"; mexe "COMMIT_APROVADO fora da história" "ancestral"
echo "# código novo" >> scripts/banco/producao.sh; plano "$A"; mexe "código mudou depois do COMMIT_APROVADO" "mudou mais que o plano"
plano "$BOM"; "$GIT_REAL" commit -qam "aprova o HEAD anterior" && "$GIT_REAL" push -q origin main 2>/dev/null
espera "COMMIT_APROVADO ancestral com só o plano mudando: aceita" 0 "inventário: ok" -- inventario
"$GIT_REAL" reset -q --hard "$BOM" && "$GIT_REAL" push -q -f origin main 2>/dev/null
"$GIT_REAL" remote set-url origin "$ORIGEM_GIT.espelho"; espera "origin diferente do oficial: recusa" 9 "origin" -- inventario
"$GIT_REAL" remote set-url origin "$ORIGEM_GIT"

if grep -q 'eval' <(grep -v '^ *#' "$ORIGEM"); then nok "producao.sh usa eval"; else ok "producao.sh não usa eval"; fi
if grep -qx "ORIGEM_OFICIAL=https://github.com/Alfredsan/Alfredsiteloja.git" "$ORIGEM"; then ok "o roteiro de verdade fixa o origin oficial"
else nok "ORIGEM_OFICIAL do roteiro de verdade mudou"; fi

echo "1..$n"
[ $falhas = 0 ] && echo "# todos os $n passaram" || echo "# $falhas de $n FALHARAM"
exit $(( falhas > 0 ))
