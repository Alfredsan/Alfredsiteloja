#!/usr/bin/env bash
# =====================================================================================================================
# Testes do scripts/banco/supabase-alvo.sh (parecer GOV-01 sobre o #74, 04/12). NÃO conecta em nada.
# Monta uma cópia mínima do repositório numa pasta temporária, com um .env.local falso e com "npx" e "docker" falsos no
# PATH, que só gravam os argumentos que receberam (um por linha, entre < >). Confere:
#   - as travas do HOMOLOG_REF e da forma da URL (direta e pooler), da produção e do projeto ligado;
#   - a confirmação antes de escrever (ref errado ou vazio cancela; o pendente é listado antes);
#   - o corrigir (ADR-064): só homologação, só supabase/correcoes/, hash registrado (e o da cópia que roda), ref digitado,
#     psql com ON_ERROR_STOP=1 e sem -1, conferir depois, nenhum segredo na saída;
#   - que DB_URL e STAGING_DIR com espaço, aspas, ponto e vírgula e $(...) chegam como UM argumento, como texto,
#     e que nada deles é executado.
# Uso (Git Bash): scripts/banco/testar-supabase-alvo.sh      → imprime TAP e sai com 0 só se tudo passar.
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
ORIGEM="$(cd "$(dirname "$0")" && pwd)/supabase-alvo.sh"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
REPO="$TMP/repo"; BIN="$TMP/bin"; LOG="$TMP/args.log"
MARCA=INJETADO   # sem barra (numa URL, "/" na senha teria de ir codificada); procurado na pasta do teste e na do repo
mkdir -p "$REPO/scripts/banco" "$REPO/supabase/migrations" "$BIN"
cp "$ORIGEM" "$REPO/scripts/banco/"
for f in npx docker; do
  cat > "$BIN/$f" <<EOF
#!/usr/bin/env bash
{ echo "== $f"; for a in "\$@"; do printf '<%s>\n' "\$a"; done; echo "SUPABASE_YES=\${SUPABASE_YES-ausente}"; } >> "$LOG"
for a in "\$@"; do case "\$a" in *:/correcao:ro) d="\${a%:/correcao:ro}"; for x in "\$d"/*; do echo "HASH_COPIA=\$(sha256sum "\$x" | cut -c1-64)"; done >> "$LOG" ;; esac; done
EOF
  chmod +x "$BIN/$f"
done

H=lyxlfhoajxqsdxodlqph; P=rlwmeirtxlocznbpfvff
POOLER="aws-0-us-west-2.pooler.supabase.com"
# Senha "maldosa": espaço, aspas simples e duplas, ponto e vírgula, $(...) e crase. Se algo for reinterpretado pelo
# shell, o arquivo $MARCA aparece (na pasta do teste ou na do repo).
SENHA_MAL="a b'c\"d;touch $MARCA;\$(touch $MARCA)\`touch $MARCA\`"
URL_POOLER="postgresql://postgres.$H:$SENHA_MAL@$POOLER:5432/postgres"
URL_DIRETA="postgresql://postgres:senha@db.$H.supabase.co:5432/postgres"

n=0; falhas=0
ok()  { n=$((n+1)); echo "ok $n - $1"; }
nok() { n=$((n+1)); falhas=$((falhas+1)); echo "not ok $n - $1"; [ -n "${2:-}" ] && sed 's/^/# /' <<<"$2"; }
env_local() { printf '%s\n' "$@" > "$REPO/.env.local"; }
rodar() {  # rodar "<entrada do stdin>" args… → $SAIDA, $CODIGO
  : > "$LOG"
  SAIDA="$(cd "$TMP" && printf '%s' "$1" | PATH="$BIN:$PATH" bash "$REPO/scripts/banco/supabase-alvo.sh" "${@:2}" 2>&1)"; CODIGO=$?
}
espera_recusa() {  # descrição, trecho esperado na mensagem, args…
  local d="$1" t="$2"; shift 2; rodar "" "$@"
  if [ $CODIGO = 9 ] && grep -qF "RECUSADO: " <<<"$SAIDA" && grep -qF -- "$t" <<<"$SAIDA" && [ ! -s "$LOG" ]; then ok "$d"
  else nok "$d" "código $CODIGO; saída: $SAIDA; log: $(cat "$LOG")"; fi
}
log_tem() { grep -qxF -- "<$1>" "$LOG"; }

echo "TAP version 13"
# ---- HOMOLOG_REF ------------------------------------------------------------------------------------------------
env_local "HOMOLOG_DB_URL=$URL_DIRETA"
espera_recusa "HOMOLOG_REF ausente: recusa" "HOMOLOG_REF vazio ou ausente" homolog list
env_local "HOMOLOG_REF=" "HOMOLOG_DB_URL=$URL_DIRETA"
espera_recusa "HOMOLOG_REF vazio: recusa" "HOMOLOG_REF vazio ou ausente" homolog list
env_local "HOMOLOG_REF=$P" "HOMOLOG_DB_URL=$URL_DIRETA"
espera_recusa "HOMOLOG_REF igual ao da produção: recusa" "HOMOLOG_REF é o ref da PRODUÇÃO" homolog list
env_local "HOMOLOG_REF=abcdefghijklmnopqrst" "HOMOLOG_DB_URL=postgresql://postgres:x@db.abcdefghijklmnopqrst.supabase.co:5432/postgres"
espera_recusa "HOMOLOG_REF de outro projeto (URL coerente com ele): recusa" "não é o ref conhecido da homologação" homolog list
env_local "HOMOLOG_REF=lyxlf;rm -rf x" "HOMOLOG_DB_URL=$URL_DIRETA"
espera_recusa "HOMOLOG_REF fora da forma: recusa" "não tem a forma de um ref" homolog list
# ---- forma da URL da homologação --------------------------------------------------------------------------------
u() { env_local "HOMOLOG_REF=$H" "HOMOLOG_DB_URL=$1"; }
u "postgresql://postgres:x@db.abcdefghijklmnopqrst.supabase.co:5432/postgres"
espera_recusa "URL direta de outro ref: recusa" "não aponta para o ref $H" homolog list
u "postgresql://postgres.abcdefghijklmnopqrst:x@$POOLER:5432/postgres"
espera_recusa "URL do pooler com usuário de outro ref: recusa" "não aponta para o ref $H" homolog list
u "postgresql://postgres:$H@$POOLER:5432/$H"
espera_recusa "URL do pooler com o ref só na senha e no banco (usuário sem ref): recusa" "não aponta para o ref $H" homolog list
u "postgresql://postgres.$H:x@db.$H.supabase.co.exemplo.com:5432/postgres"
espera_recusa "host que só começa com db.<ref>.supabase.co: recusa" "não aponta para o ref $H" homolog list
u "postgresql://postgres.$H:x@$POOLER.exemplo.com:5432/postgres"
espera_recusa "host que só contém pooler.supabase.com: recusa" "não aponta para o ref $H" homolog list
u "postgresql://postgres.$H:x@db.$P.supabase.co:5432/postgres"
espera_recusa "URL da homologação com host da produção: recusa" "contém o ref da PRODUÇÃO" homolog list
u "postgresql://postgres.$H:$P@$POOLER:5432/postgres"
espera_recusa "URL da homologação com o ref da produção na senha: recusa" "contém o ref da PRODUÇÃO" homolog list
u "https://db.$H.supabase.co"
espera_recusa "URL sem postgresql://: recusa" "não é uma URL postgresql://" homolog list
# ---- produção ---------------------------------------------------------------------------------------------------
env_local "PROD_DB_URL=postgresql://postgres.$P:x@aws-0-sa-east-1.pooler.supabase.com:5432/postgres"
espera_recusa "produção push: recusa sempre" "push e carga na produção" producao push
espera_recusa "produção carga: recusa sempre" "push e carga na produção" producao carga
espera_recusa "produção conferir: recusa" "conferir na produção" producao conferir
espera_recusa "produção repair sem CONFIRMO_REPAIR_PRODUCAO: recusa" "CONFIRMO_REPAIR_PRODUCAO" producao repair
CONFIRMO_REPAIR_PRODUCAO=$P rodar "$H" producao repair
if [ $CODIGO = 9 ] && grep -qF "confirmação não confere" <<<"$SAIDA" && [ "$(grep -c '^== npx' "$LOG")" = 1 ]; then
  ok "produção repair digitando o ref da homologação: cancela depois do list, nada escrito"
else nok "produção repair com ref errado" "$SAIDA / $(cat "$LOG")"; fi
CONFIRMO_REPAIR_PRODUCAO=$P rodar "$P" producao repair
if [ $CODIGO = 0 ] && [ "$(grep -c '^== npx' "$LOG")" = 3 ] && log_tem "applied" && log_tem "reverted" && log_tem "20261115062110" \
   && grep -qF -- "--status applied 20261005120000 20261005130000" <<<"$SAIDA" && grep -qF -- "--status reverted 20261115062110" <<<"$SAIDA"; then
  ok "produção repair confirmado: list, depois applied e reverted, nessa ordem de comandos mostrados"
else nok "produção repair confirmado" "$SAIDA / $(cat "$LOG")"; fi
env_local "PROD_DB_URL=$URL_DIRETA"
espera_recusa "PROD_DB_URL com o ref da homologação: recusa" "não aponta para o ref $P" producao list
# ---- projeto ligado ---------------------------------------------------------------------------------------------
env_local "HOMOLOG_REF=$H" "HOMOLOG_DB_URL=$URL_DIRETA"
mkdir -p "$REPO/supabase/.temp"; echo x > "$REPO/supabase/.temp/project-ref"
espera_recusa "projeto ligado: recusa" "há um projeto ligado" homolog list
rm -rf "$REPO/supabase/.temp"

# ---- caminho feliz, URL direta, só leitura ----------------------------------------------------------------------
rodar "" homolog list
if [ $CODIGO = 0 ] && log_tem "--remote=$URL_DIRETA" && log_tem "list" && grep -qF "ref $H" <<<"$SAIDA" \
   && ! grep -qF "senha@" <<<"$SAIDA"; then ok "list com URL direta: roda, URL inteira num argumento, senha fora da saída"
else nok "list com URL direta" "$SAIDA"; fi

# ---- URL do pooler com senha maldosa ----------------------------------------------------------------------------
env_local "HOMOLOG_REF=$H" "HOMOLOG_DB_URL=$URL_POOLER"
export SUPABASE_YES=1
rodar "$H" homolog push --simular
if [ $CODIGO = 0 ] && [ ! -s "$LOG" ] && grep -qF "SIMULAÇÃO" <<<"$SAIDA" && grep -qF -- "--remote=\<DB_URL\>" <<<"$SAIDA" \
   && grep -qF "db push --dry-run" <<<"$SAIDA" && ! grep -qF "a b'c" <<<"$SAIDA"; then
  ok "push --simular: não chama nada, mostra o dry-run e a URL mascarada"
else nok "push --simular" "$SAIDA"; fi

rodar "errado" homolog push
if [ $CODIGO = 9 ] && grep -qF "confirmação não confere" <<<"$SAIDA" && [ "$(grep -c '^== npx' "$LOG")" = 1 ] && log_tem "--dry-run"; then
  ok "push com confirmação errada: só o dry-run rodou, nada escrito"
else nok "push com confirmação errada" "$SAIDA / $(cat "$LOG")"; fi

rodar "" homolog push
if [ $CODIGO = 9 ] && [ "$(grep -c '^== npx' "$LOG")" = 1 ]; then ok "push sem resposta (stdin vazio): cancela"
else nok "push sem resposta" "$SAIDA"; fi

rodar "$H" homolog push
if [ $CODIGO = 0 ] && [ "$(grep -c '^== npx' "$LOG")" = 2 ] && [ "$(grep -cxF -- "<--remote=$URL_POOLER>" "$LOG")" = 2 ] \
   && grep -qF "migrations pendentes" <<<"$SAIDA" && grep -qF "usuário postgres.$H" <<<"$SAIDA"; then
  ok "push confirmado: dry-run e push recebem a URL maldosa inteira como UM argumento"
else nok "push confirmado" "$SAIDA / $(cat "$LOG")"; fi
if ! grep -q '^SUPABASE_YES=1' "$LOG"; then ok "SUPABASE_YES não chega ao CLI (a confirmação dele não é pulada)"
else nok "SUPABASE_YES vazou" "$(cat "$LOG")"; fi
unset SUPABASE_YES

rodar "$H" homolog repair
if [ $CODIGO = 0 ] && log_tem "migration" && log_tem "repair" && log_tem "20261116112829" && grep -qF "local × remoto" <<<"$SAIDA"; then
  ok "repair confirmado: lista o histórico antes e marca as três versões"
else nok "repair confirmado" "$SAIDA / $(cat "$LOG")"; fi

# ---- carga com STAGING_DIR maldoso ------------------------------------------------------------------------------
STG="$TMP/stg a'b\"c;touch $MARCA;\$(touch $MARCA)"
mkdir -p "$STG"
STAGING_DIR="$STG" rodar "$H" homolog carga
if [ $CODIGO = 0 ] && log_tem "$STG:/stg:ro" && log_tem 'exec psql "$DB_URL" "$@"' && log_tem "/repo/supabase/carga/carga_staging.sql" \
   && ! log_tem "$URL_POOLER" && ! grep -qF "a b'c" <<<"$SAIDA"; then
  ok "carga: STAGING_DIR maldoso chega inteiro num -v; a URL vai só pelo ambiente (-e DB_URL), fora dos argumentos"
else nok "carga" "$SAIDA / $(cat "$LOG")"; fi
STAGING_DIR="$TMP/nao-existe" rodar "$H" homolog carga
if [ $CODIGO = 9 ] && grep -qF "STAGING_DIR não é uma pasta" <<<"$SAIDA" && [ ! -s "$LOG" ]; then ok "carga com STAGING_DIR inexistente: recusa"
else nok "carga com STAGING_DIR inexistente" "$SAIDA"; fi

rodar "" homolog conferir
if [ $CODIGO = 0 ] && log_tem "/repo/supabase/conferencia/pos-aplicacao.sql" && log_tem "DB_URL" && ! log_tem "$URL_POOLER"; then
  ok "conferir: só leitura, sem confirmação, URL só pelo ambiente"
else nok "conferir" "$SAIDA / $(cat "$LOG")"; fi

# Senha só com ponto e vírgula (sem aspas sem par): é a que um eval de fato executaria.
env_local "HOMOLOG_REF=$H" "HOMOLOG_DB_URL=postgresql://postgres.$H:p;touch $MARCA;q@$POOLER:5432/postgres"
rodar "" homolog list
if [ $CODIGO = 0 ] && log_tem "--remote=postgresql://postgres.$H:p;touch $MARCA;q@$POOLER:5432/postgres"; then
  ok "list com ';touch …;' na senha: chega como texto num argumento só"
else nok "list com ';' na senha" "$SAIDA / $(cat "$LOG")"; fi

# ---- corrigir (ADR-064, SEG-03): só homologação, só supabase/correcoes/, hash registrado, ref digitado ------------
CORR="$REPO/supabase/correcoes"; mkdir -p "$CORR" "$REPO/supabase/conferencia"
NOME_C=20261204_teste_correcao.sql
printf -- '-- correção de teste (falsa)\n-- segunda linha do cabeçalho\nbegin;\nselect 1;\ncommit;\n' > "$CORR/$NOME_C"
registrar() { (cd "$CORR" && sha256sum "$NOME_C" > SHA256SUMS); }
registrar
HASH_C="$(cd "$CORR" && sha256sum "$NOME_C" | cut -c1-64)"
env_local "HOMOLOG_REF=$H" "HOMOLOG_DB_URL=$URL_POOLER"
ARQ_C="supabase/correcoes/$NOME_C"

env_local "PROD_DB_URL=postgresql://postgres.$P:x@aws-0-sa-east-1.pooler.supabase.com:5432/postgres"
espera_recusa "corrigir na produção: recusa" "corrigir na produção" producao corrigir "$ARQ_C"
env_local "HOMOLOG_REF=$P" "HOMOLOG_DB_URL=$URL_DIRETA"
espera_recusa "corrigir com HOMOLOG_REF da produção: recusa" "HOMOLOG_REF é o ref da PRODUÇÃO" homolog corrigir "$ARQ_C"
env_local "HOMOLOG_REF=$H" "HOMOLOG_DB_URL=$URL_POOLER"

cp "$CORR/$NOME_C" "$REPO/supabase/migrations/$NOME_C"
cp "$CORR/$NOME_C" "$TMP/$NOME_C"
espera_recusa "corrigir com arquivo fora de supabase/correcoes/: recusa" "corrigir aceita só" homolog corrigir "supabase/migrations/$NOME_C"
espera_recusa "corrigir com ../ no caminho: recusa" "corrigir aceita só" homolog corrigir "supabase/correcoes/../migrations/$NOME_C"
espera_recusa "corrigir com caminho absoluto: recusa" "corrigir aceita só" homolog corrigir "$TMP/$NOME_C"
espera_recusa "corrigir sem arquivo: recusa" "corrigir aceita só" homolog corrigir
espera_recusa "corrigir com nome fora da forma: recusa" "corrigir aceita só" homolog corrigir "supabase/correcoes/teste.sql"
espera_recusa "corrigir com arquivo que não existe: recusa" "não encontrado" homolog corrigir "supabase/correcoes/20261204_nao_existe.sql"
espera_recusa "corrigir com argumento a mais: recusa" "argumentos demais" homolog corrigir "$ARQ_C" --simular extra

cp "$CORR/$NOME_C" "$CORR/20261204_sem_registro.sql"
espera_recusa "corrigir com arquivo não registrado no SHA256SUMS: recusa" "não está registrado" homolog corrigir "supabase/correcoes/20261204_sem_registro.sql"
rm -f "$CORR/20261204_sem_registro.sql"

printf '%s *%s\n%s *%s\n' "$HASH_C" "$NOME_C" "$HASH_C" "$NOME_C" > "$CORR/SHA256SUMS"
espera_recusa "corrigir com o arquivo registrado duas vezes: recusa" "mais de uma vez" homolog corrigir "$ARQ_C"
rm -f "$CORR/SHA256SUMS"
espera_recusa "corrigir sem SHA256SUMS: recusa" "SHA256SUMS não existe" homolog corrigir "$ARQ_C"
registrar

printf -- '-- correção de teste (falsa)\nrevoke all on schema public from public;\n' > "$CORR/$NOME_C.novo"
cp "$CORR/$NOME_C" "$CORR/$NOME_C.orig"; cp "$CORR/$NOME_C.novo" "$CORR/$NOME_C"
espera_recusa "corrigir com arquivo alterado depois do registro (hash diferente): recusa" "não confere com o registrado" homolog corrigir "$ARQ_C"
sed 's/$/\r/' "$CORR/$NOME_C.orig" > "$CORR/$NOME_C"
espera_recusa "corrigir com o mesmo arquivo em CRLF: recusa e diz que é CRLF" "o arquivo tem CRLF" homolog corrigir "$ARQ_C"
cp "$CORR/$NOME_C.orig" "$CORR/$NOME_C"; rm -f "$CORR/$NOME_C.orig" "$CORR/$NOME_C.novo"

if ln -s "$CORR/$NOME_C" "$CORR/20261204_link.sql" 2>/dev/null && [ -L "$CORR/20261204_link.sql" ]; then
  printf '%s *%s\n' "$HASH_C" 20261204_link.sql >> "$CORR/SHA256SUMS"
  espera_recusa "corrigir com link simbólico: recusa" "é um link" homolog corrigir "supabase/correcoes/20261204_link.sql"
  rm -f "$CORR/20261204_link.sql"; registrar
else
  rm -f "$CORR/20261204_link.sql"; ok "corrigir com link simbólico: # SKIP este sistema não cria link simbólico"
fi

rodar "$H" homolog corrigir "$ARQ_C" --simular
if [ $CODIGO = 0 ] && [ ! -s "$LOG" ] && grep -qF "SIMULAÇÃO" <<<"$SAIDA" && grep -qF "SHA-256 $HASH_C" <<<"$SAIDA" \
   && grep -qF "segunda linha do cabeçalho" <<<"$SAIDA" && ! grep -qF "a b'c" <<<"$SAIDA"; then
  ok "corrigir --simular: mostra arquivo, hash e cabeçalho; não chama nada; senha fora da saída"
else nok "corrigir --simular" "$SAIDA / $(cat "$LOG")"; fi

rodar "errado" homolog corrigir "$ARQ_C"
if [ $CODIGO = 9 ] && grep -qF "confirmação não confere" <<<"$SAIDA" && [ ! -s "$LOG" ]; then
  ok "corrigir com ref errado: cancela antes de qualquer comando"
else nok "corrigir com ref errado" "$SAIDA / $(cat "$LOG")"; fi
rodar "" homolog corrigir "$ARQ_C"
if [ $CODIGO = 9 ] && grep -qF "confirmação não confere" <<<"$SAIDA" && [ ! -s "$LOG" ]; then
  ok "corrigir sem ref digitado (stdin vazio): cancela"
else nok "corrigir sem ref digitado" "$SAIDA / $(cat "$LOG")"; fi
rodar "$P" homolog corrigir "$ARQ_C"
if [ $CODIGO = 9 ] && grep -qF "confirmação não confere" <<<"$SAIDA" && [ ! -s "$LOG" ]; then
  ok "corrigir digitando o ref da produção: cancela"
else nok "corrigir digitando o ref da produção" "$SAIDA / $(cat "$LOG")"; fi

rodar "$H" homolog corrigir "$ARQ_C"
PRIMEIRO="$(awk '/^== docker/{n++} n==1' "$LOG")"; SEGUNDO="$(awk '/^== docker/{n++} n==2' "$LOG")"
if [ $CODIGO = 0 ] && [ "$(grep -c '^== docker' "$LOG")" = 2 ] \
   && grep -qxF -- "<-f>" <<<"$PRIMEIRO" && grep -qxF -- "</correcao/$NOME_C>" <<<"$PRIMEIRO" \
   && grep -qxF -- "<ON_ERROR_STOP=1>" <<<"$PRIMEIRO" && ! grep -qxF -- "<-1>" <<<"$PRIMEIRO" \
   && grep -qxF -- "HASH_COPIA=$HASH_C" <<<"$PRIMEIRO" \
   && grep -qxF -- "</repo/supabase/conferencia/pos-aplicacao.sql>" <<<"$SEGUNDO" && ! grep -q "^== npx" "$LOG"; then
  ok "corrigir confirmado: roda a cópia conferida (mesmo hash) com ON_ERROR_STOP=1 e sem -1, depois o conferir"
else nok "corrigir confirmado" "$SAIDA / $(cat "$LOG")"; fi
if ! log_tem "$URL_POOLER" && ! grep -qF "a b'c" <<<"$SAIDA" && ! grep -qF "a b'c" "$LOG" && log_tem "DB_URL"; then
  ok "corrigir: URL só pelo ambiente (-e DB_URL); senha nem na saída nem nos argumentos"
else nok "corrigir: segredo vazou" "$SAIDA / $(cat "$LOG")"; fi

# ---- nada foi injetado ------------------------------------------------------------------------------------------
if [ ! -e "$TMP/$MARCA" ] && [ ! -e "$REPO/$MARCA" ]; then ok "nenhum trecho de DB_URL ou STAGING_DIR foi executado como shell"
else nok "INJEÇÃO: o arquivo-marca foi criado"; fi
if ! grep -qE '(^|[^[:alnum:]_])eval([^[:alnum:]_]|$)' <(grep -v '^ *#' "$ORIGEM"); then ok "supabase-alvo.sh não usa eval"
else nok "supabase-alvo.sh ainda usa eval"; fi

echo "1..$n"
[ $falhas = 0 ] && echo "# todos os $n passaram" || echo "# $falhas de $n FALHARAM"
exit $(( falhas > 0 ))
