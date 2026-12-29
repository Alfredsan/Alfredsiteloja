#!/usr/bin/env bash
# =====================================================================================================================
# Testes do scripts/banco/supabase-alvo.sh (parecer GOV-01 sobre o #74, 04/12). NÃO conecta em nada.
# Monta uma cópia mínima do repositório numa pasta temporária, com a conexão falsa em variáveis da sessão e com "npx" e
# "docker" falsos no PATH, que só gravam os argumentos que receberam (um por linha, entre < >). Confere:
#   - que a conexão vem só da sessão (o .env.local é ignorado) e que a senha nunca é argumento nem chega a quem não usa;
#   - o push de UMA migration por vez, com o pendente conferido, o histórico e o conferir depois, e a parada;
#   - as travas do HOMOLOG_REF e da forma da URL (direta e pooler), da produção e do projeto ligado;
#   - a confirmação antes de escrever (ref errado ou vazio cancela; o pendente é listado antes);
#   - o corrigir (ADR-064): só homologação, só supabase/correcoes/, hash registrado (e o da cópia que roda), ref digitado,
#     psql com ON_ERROR_STOP=1 e sem -1, conferir depois, nenhum segredo na saída; e o git (parecer sobre o #80): só
#     no ramo main, HEAD igual ao origin/main, árvore limpa, arquivo no git; registro com commit, hashes, ref e códigos;
#   - que senha e STAGING_DIR com espaço, aspas, ponto e vírgula e $(...) chegam inteiros, como texto,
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
{ echo "== $f"; for a in "\$@"; do printf '<%s>\n' "\$a"; done; echo "SUPABASE_YES=\${SUPABASE_YES-ausente}"
  echo "PGPASSWORD=\${PGPASSWORD-ausente}"; echo "DB_URL=\${DB_URL-ausente}"; echo "PG=\${PGHOST-}|\${PGPORT-}|\${PGUSER-}|\${PGDATABASE-}"; echo "SESSAO=\${HOMOLOG_DB_URL-}\${PROD_DB_URL-}"; } >> "$LOG"
for a in "\$@"; do case "\$a" in *:/correcao:ro) d="\${a%:/correcao:ro}"; for x in "\$d"/*; do echo "HASH_COPIA=\$(sha256sum "\$x" | cut -c1-64)"; done >> "$LOG"; [ "\${FALHA_CORRECAO:-}" = 1 ] && exit 3 ;; esac; done
for a in "\$@"; do [ "\$a" = /repo/supabase/conferencia/pos-aplicacao.sql ] && { echo "conferencia falsa ok"; echo "3e veredito: \${VEREDITO:-OK}"; exit "\${RC_CONFERIR:-0}"; }; done
if [ $f = npx ]; then
  wd=""; ant=""; for a in "\$@"; do [ "\$ant" = --workdir ] && wd="\$a"; ant="\$a"; done
  case " \$* " in
    *" --dry-run "*) [ -z "\$wd" ] || for x in "\$wd"/supabase/migrations/*; do echo "WD \${x##*/} \$(sha256sum "\$x" | cut -c1-64)"; done >> "$LOG"
      printf '%s\n' "\${DRY_FALSO:-}" ;;
    *" db push "*) exit "\${RC_PUSH:-0}" ;;
    *" migration list --output-format json "*) printf '%s\n' "\${LISTA_FALSA:-}" ;;
  esac
fi
exit 0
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
sessao() { AMB=("$@"); }   # variáveis da sessão (NOME=valor) que o próximo rodar entrega ao roteiro
export REGISTRO_CORRECOES="$TMP/evidencias/registro-correcoes.log"; mkdir -p "$TMP/evidencias"
rodar() {  # rodar "<entrada do stdin>" args… → $SAIDA, $CODIGO
  : > "$LOG"
  SAIDA="$(cd "$TMP" && printf '%s' "$1" | env -u HOMOLOG_REF -u HOMOLOG_DB_URL -u PROD_DB_URL -u PGPASSWORD -u DB_URL "${AMB[@]}" PATH="$BIN:$PATH" bash "$REPO/scripts/banco/supabase-alvo.sh" "${@:2}" 2>&1)"; CODIGO=$?
}
espera_recusa() {  # descrição, trecho esperado na mensagem, args…
  local d="$1" t="$2"; shift 2; rodar "" "$@"
  if [ $CODIGO = 9 ] && grep -qF "RECUSADO: " <<<"$SAIDA" && grep -qF -- "$t" <<<"$SAIDA" && [ ! -s "$LOG" ]; then ok "$d"
  else nok "$d" "código $CODIGO; saída: $SAIDA; log: $(cat "$LOG")"; fi
}
URL_SEM_SENHA="postgresql://postgres.$H@$POOLER:5432/postgres"
log_tem() { grep -qxF -- "<$1>" "$LOG"; }

echo "TAP version 13"
# ---- HOMOLOG_REF ------------------------------------------------------------------------------------------------
sessao "HOMOLOG_DB_URL=$URL_DIRETA"
espera_recusa "HOMOLOG_REF ausente: recusa" "HOMOLOG_REF vazio ou ausente" homolog list
sessao "HOMOLOG_REF=" "HOMOLOG_DB_URL=$URL_DIRETA"
espera_recusa "HOMOLOG_REF vazio: recusa" "HOMOLOG_REF vazio ou ausente" homolog list
sessao "HOMOLOG_REF=$P" "HOMOLOG_DB_URL=$URL_DIRETA"
espera_recusa "HOMOLOG_REF igual ao da produção: recusa" "HOMOLOG_REF é o ref da PRODUÇÃO" homolog list
sessao "HOMOLOG_REF=abcdefghijklmnopqrst" "HOMOLOG_DB_URL=postgresql://postgres:x@db.abcdefghijklmnopqrst.supabase.co:5432/postgres"
espera_recusa "HOMOLOG_REF de outro projeto (URL coerente com ele): recusa" "não é o ref conhecido da homologação" homolog list
sessao "HOMOLOG_REF=lyxlf;rm -rf x" "HOMOLOG_DB_URL=$URL_DIRETA"
espera_recusa "HOMOLOG_REF fora da forma: recusa" "não tem a forma de um ref" homolog list
# ---- forma da URL da homologação --------------------------------------------------------------------------------
u() { sessao "HOMOLOG_REF=$H" "HOMOLOG_DB_URL=$1"; }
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
sessao "PROD_DB_URL=postgresql://postgres.$P:x@aws-0-sa-east-1.pooler.supabase.com:5432/postgres"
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
sessao "PROD_DB_URL=$URL_DIRETA"
espera_recusa "PROD_DB_URL com o ref da homologação: recusa" "não aponta para o ref $P" producao list
# ---- a conexão vem só da sessão ------------------------------------------------------------------------------------
printf 'HOMOLOG_REF=%s\nHOMOLOG_DB_URL=%s\nPROD_DB_URL=%s\n' "$H" "$URL_DIRETA" "$URL_DIRETA" > "$REPO/.env.local"
sessao
espera_recusa "conexão só no .env.local: recusa (o arquivo é ignorado)" "HOMOLOG_REF vazio ou ausente na sessão" homolog list
sessao "HOMOLOG_REF=$H"
espera_recusa "HOMOLOG_DB_URL só no .env.local: recusa e diz para usar a sessão" "HOMOLOG_DB_URL não está na sessão" homolog list
u "postgresql://postgres@db.$H.supabase.co:5432/postgres"
espera_recusa "URL sem senha: recusa" "não tem senha" homolog list
u "$URL_DIRETA?host=outro.exemplo.com"
espera_recusa "URL com parâmetro (trocaria o servidor depois da conferência): recusa" "parâmetro ou fragmento" homolog list
u "postgresql://postgres:a%0Ab@db.$H.supabase.co:5432/postgres"
espera_recusa "senha com quebra de linha: recusa" "caractere de controle" homolog list
u "postgresql://postgres:a%40b%25c@db.$H.supabase.co:5432/postgres"; rodar "" homolog list
if [ $CODIGO = 0 ] && grep -qxF 'PGPASSWORD=a@b%c' "$LOG"; then ok "senha codificada (%XX) na URL: chega decodificada ao CLI"
else nok "senha codificada" "$SAIDA / $(cat "$LOG")"; fi
# ---- projeto ligado ---------------------------------------------------------------------------------------------
sessao "HOMOLOG_REF=$H" "HOMOLOG_DB_URL=$URL_DIRETA"
mkdir -p "$REPO/supabase/.temp"; echo x > "$REPO/supabase/.temp/project-ref"
espera_recusa "projeto ligado: recusa" "há um projeto ligado" homolog list
rm -rf "$REPO/supabase/.temp"

# ---- caminho feliz, URL direta, só leitura ----------------------------------------------------------------------
rodar "" homolog list
if [ $CODIGO = 0 ] && log_tem "--remote=postgresql://postgres@db.$H.supabase.co:5432/postgres" && log_tem "list" \
   && grep -qxF "PGPASSWORD=senha" "$LOG" && grep -qxF "DB_URL=ausente" "$LOG" && grep -qxF "SESSAO=" "$LOG" && grep -qF "ref $H" <<<"$SAIDA" \
   && ! grep -qF "senha@" <<<"$SAIDA"; then ok "list com URL direta: URL sem a senha no argumento; a senha só no PGPASSWORD do CLI, fora da saída"
else nok "list com URL direta" "$SAIDA"; fi

# ---- URL do pooler com senha maldosa ----------------------------------------------------------------------------
sessao "HOMOLOG_REF=$H" "HOMOLOG_DB_URL=$URL_POOLER"
export SUPABASE_YES=1
M1=20260101000001_um.sql; M2=20260101000002_dois.sql; M3=20260101000003_tres.sql; MIG="$REPO/supabase/migrations"
printf 'select 1;\n' > "$MIG/$M1"; printf 'select 2;\r\nselect 22;\r\n' > "$MIG/$M2"; printf 'select 3;\n' > "$MIG/$M3"
SHA_M2="$(printf 'select 2;\nselect 22;\n' | sha256sum | cut -c1-64)"
dry() { local l=""; for m in "$@"; do l+="${l:+,}\"$m\""; done; printf '{"upToDate":false,"dryRun":true,"migrations":[%s],"seeds":[],"roles":[]}' "$l"; }
LISTA_OK='{"migrations":[{"local":"20260101000001","remote":"20260101000001"},{"local":"20260101000002","remote":"20260101000002"}]}'
export DRY_FALSO="$(dry $M2)" LISTA_FALSA="$LISTA_OK"
npx_n() { grep -c '^== npx' "$LOG"; }

espera_recusa "push sem dizer qual migration: recusa" "push exige o nome de UMA migration" homolog push
espera_recusa "push com caminho no lugar do nome: recusa" "push exige o nome de UMA migration" homolog push "supabase/migrations/$M2"
espera_recusa "push com migration que não existe: recusa" "não encontrada" homolog push 20260101000009_nada.sql
espera_recusa "push com argumento a mais: recusa" "argumentos demais" homolog push $M2 --simular extra
cp "$MIG/$M2" "$MIG/20260101000002_outra.sql"
espera_recusa "push com duas migrations da mesma versão: recusa" "mesma versão" homolog push $M2
rm -f "$MIG/20260101000002_outra.sql"
REGISTRO_CORRECOES="$TMP/sem-pasta/registro.log" espera_recusa "push sem pasta gravável para o registro: recusa antes de conectar" \
  "não dá para gravar o registro" homolog push $M2

rodar "$H" homolog push $M2 --simular
if [ $CODIGO = 0 ] && [ ! -s "$LOG" ] && grep -qF "SIMULAÇÃO" <<<"$SAIDA" && grep -qF -- "--remote=\<DB_URL\>" <<<"$SAIDA" \
   && grep -qF "db push --dry-run" <<<"$SAIDA" && grep -qF "SHA-256 $SHA_M2" <<<"$SAIDA" && ! grep -qF "a b'c" <<<"$SAIDA" \
   && [ ! -e "$REGISTRO_CORRECOES" ]; then
  ok "push --simular: não chama nada nem registra; mostra o dry-run, o SHA-256 do arquivo e a URL mascarada"
else nok "push --simular" "$SAIDA"; fi

for caso in "duas pendentes|$(dry $M1 $M2)" "outra pendente|$(dry $M1)" "nenhuma pendente|$(dry)" "resposta vazia|" \
            "seed junto|{\"dryRun\":true,\"migrations\":[\"$M2\"],\"seeds\":[\"x.sql\"],\"roles\":[]}"; do
  DRY_FALSO="${caso#*|}" rodar "$H" homolog push $M2
  if [ $CODIGO = 9 ] && grep -qF "o pendente não é só $M2" <<<"$SAIDA" && [ "$(npx_n)" = 1 ]; then ok "push com ${caso%%|*}: recusa antes do ref; nada escrito"
  else nok "push com ${caso%%|*}" "$CODIGO $SAIDA / $(cat "$LOG")"; fi
done

rodar "errado" homolog push $M2
if [ $CODIGO = 9 ] && grep -qF "confirmação não confere" <<<"$SAIDA" && [ "$(npx_n)" = 1 ] && log_tem "--dry-run"; then
  ok "push com confirmação errada: só o dry-run rodou, nada escrito"
else nok "push com confirmação errada" "$SAIDA / $(cat "$LOG")"; fi

rodar "" homolog push $M2
if [ $CODIGO = 9 ] && [ "$(npx_n)" = 1 ]; then ok "push sem resposta (stdin vazio): cancela"
else nok "push sem resposta" "$SAIDA"; fi

rm -f "$REGISTRO_CORRECOES"
rodar "$H" homolog push $M2
if [ $CODIGO = 0 ] && [ "$(npx_n)" = 3 ] && [ "$(grep -c '^== docker' "$LOG")" = 1 ] && [ "$(grep -cxF -- "<--remote=$URL_SEM_SENHA>" "$LOG")" = 3 ] \
   && grep -qF "usuário postgres.$H" <<<"$SAIDA" && grep -qF "PARE AQUI" <<<"$SAIDA"; then
  ok "push confirmado: dry-run, push, histórico e conferir, e para"
else nok "push confirmado" "$CODIGO $SAIDA / $(cat "$LOG")"; fi
if [ "$(grep -c '^WD ' "$LOG")" = 2 ] && grep -qF "WD $M1 " "$LOG" && grep -qxF "WD $M2 $SHA_M2" "$LOG"; then
  ok "push: o CLI só vê as migrations até a pedida (a seguinte fica fora), com o conteúdo em LF"
else nok "push: pasta de trabalho" "$(cat "$LOG")"; fi
if grep -qF "push alvo=homolog migration=$M2 sha256=$SHA_M2" "$REGISTRO_CORRECOES" && grep -qF "push código=0" "$REGISTRO_CORRECOES" \
   && grep -qF "conferir código=0" "$REGISTRO_CORRECOES" && ! grep -qF "a b'c" "$REGISTRO_CORRECOES"; then
  ok "push: registra a migration, o SHA-256 e os códigos, sem segredo"
else nok "push: registro" "$(cat "$REGISTRO_CORRECOES" 2>&1)"; fi
if [ "$(grep -cxF "PGPASSWORD=$SENHA_MAL" "$LOG")" = 4 ] && [ "$(grep -cxF "DB_URL=ausente" "$LOG")" = 4 ] \
   && ! grep -F "a b'c" "$LOG" | grep -q '^<' && ! grep -qF "a b'c" <<<"$SAIDA" && [ "$(grep -cxF 'SESSAO=' "$LOG")" = 4 ]; then
  ok "senha maldosa: nunca é argumento nem saída; só no PGPASSWORD do CLI e do docker"
else nok "senha no push" "$(cat "$LOG")"; fi
if ! grep -q '^SUPABASE_YES=1' "$LOG" && ! log_tem "--yes=true" && [ "$(grep -cxF -- '<--yes>' "$LOG")" = 3 ]; then
  ok "SUPABASE_YES não chega ao CLI, e o único --yes é o do npx (a confirmação do CLI não é pulada)"
else nok "SUPABASE_YES vazou" "$(cat "$LOG")"; fi

RC_PUSH=4 rodar "$H" homolog push $M2
if [ $CODIGO = 4 ] && [ "$(npx_n)" = 2 ] && ! grep -q '^== docker' "$LOG" && grep -qF "O PUSH FALHOU (código 4)" <<<"$SAIDA" \
   && grep -qF "push código=4" "$REGISTRO_CORRECOES"; then ok "push com erro do CLI: para com o código dele, sem conferir nem repetir"
else nok "push com erro do CLI" "$CODIGO $SAIDA"; fi
LISTA_FALSA='{"migrations":[{"local":"20260101000001","remote":"20260101000001"},{"local":"20260101000002","remote":""}]}' rodar "$H" homolog push $M2
if [ $CODIGO = 10 ] && grep -qF "o histórico não bate" <<<"$SAIDA" && ! grep -qF "PARE AQUI" <<<"$SAIDA"; then ok "push sem a versão no histórico remoto: código 10"
else nok "push sem a versão no histórico" "$CODIGO $SAIDA"; fi
VEREDITO=FALHOU rodar "$H" homolog push $M2
if [ $CODIGO = 10 ] && grep -qF "3e veredito" <<<"$SAIDA" && ! grep -qF "PARE AQUI" <<<"$SAIDA"; then ok "push com o conferir sem \"3e veredito: OK\": código 10"
else nok "push com o conferir reprovado" "$CODIGO $SAIDA"; fi
RC_CONFERIR=3 rodar "$H" homolog push $M2
if [ $CODIGO = 10 ] && ! grep -qF "PARE AQUI" <<<"$SAIDA"; then ok "push com o conferir falhando: código 10"
else nok "push com o conferir falhando" "$CODIGO $SAIDA"; fi
unset SUPABASE_YES

rodar "$H" homolog repair
if [ $CODIGO = 0 ] && log_tem "migration" && log_tem "repair" && log_tem "20261116112829" && grep -qF "local × remoto" <<<"$SAIDA"; then
  ok "repair confirmado: lista o histórico antes e marca as três versões"
else nok "repair confirmado" "$SAIDA / $(cat "$LOG")"; fi

# ---- carga com STAGING_DIR maldoso ------------------------------------------------------------------------------
STG="$TMP/stg a'b\"c;touch $MARCA;\$(touch $MARCA)"
mkdir -p "$STG"
STAGING_DIR="$STG" rodar "$H" homolog carga
if [ $CODIGO = 0 ] && log_tem "$STG:/stg:ro" && log_tem psql && log_tem PGPASSWORD && log_tem "/repo/supabase/carga/carga_staging.sql" \
   && ! log_tem "$URL_POOLER" && grep -qxF "PGPASSWORD=$SENHA_MAL" "$LOG" && grep -qxF "PG=$POOLER|5432|postgres.$H|postgres" "$LOG" \
   && ! grep -q "DB_URL=.*post" "$LOG" && ! grep -qF "a b'c" <<<"$SAIDA"; then
  ok "carga: STAGING_DIR maldoso chega inteiro num -v; a conexão vai só pelo ambiente (PGHOST, PGPASSWORD…), nem o psql a tem em argumento"
else nok "carga" "$SAIDA / $(cat "$LOG")"; fi
STAGING_DIR="$TMP/nao-existe" rodar "$H" homolog carga
if [ $CODIGO = 9 ] && grep -qF "STAGING_DIR não é uma pasta" <<<"$SAIDA" && [ ! -s "$LOG" ]; then ok "carga com STAGING_DIR inexistente: recusa"
else nok "carga com STAGING_DIR inexistente" "$SAIDA"; fi

rodar "" homolog conferir
if [ $CODIGO = 0 ] && log_tem "/repo/supabase/conferencia/pos-aplicacao.sql" && log_tem PGPASSWORD && ! log_tem "$URL_POOLER"; then
  ok "conferir: só leitura, sem confirmação, conexão só pelo ambiente"
else nok "conferir" "$SAIDA / $(cat "$LOG")"; fi

# Senha só com ponto e vírgula (sem aspas sem par): é a que um eval de fato executaria.
sessao "HOMOLOG_REF=$H" "HOMOLOG_DB_URL=postgresql://postgres.$H:p;touch $MARCA;q@$POOLER:5432/postgres"
rodar "" homolog list
if [ $CODIGO = 0 ] && log_tem "--remote=$URL_SEM_SENHA" && grep -qxF "PGPASSWORD=p;touch $MARCA;q" "$LOG"; then
  ok "list com ';touch …;' na senha: chega como texto, só no PGPASSWORD"
else nok "list com ';' na senha" "$SAIDA / $(cat "$LOG")"; fi

# ---- corrigir (ADR-064, SEG-03): só homologação, só supabase/correcoes/, hash registrado, ref digitado ------------
CORR="$REPO/supabase/correcoes"; mkdir -p "$CORR" "$REPO/supabase/conferencia"
NOME_C=20261204_teste_correcao.sql
printf -- '-- correção de teste (falsa)\n-- segunda linha do cabeçalho\nbegin;\nselect 1;\ncommit;\n' > "$CORR/$NOME_C"
registrar() { (cd "$CORR" && sha256sum "$NOME_C" > SHA256SUMS); }
registrar
HASH_C="$(cd "$CORR" && sha256sum "$NOME_C" | cut -c1-64)"
sessao "HOMOLOG_REF=$H" "HOMOLOG_DB_URL=$URL_POOLER"
ARQ_C="supabase/correcoes/$NOME_C"

sessao "PROD_DB_URL=postgresql://postgres.$P:x@aws-0-sa-east-1.pooler.supabase.com:5432/postgres"
espera_recusa "corrigir na produção: recusa" "corrigir na produção" producao corrigir "$ARQ_C"
sessao "HOMOLOG_REF=$P" "HOMOLOG_DB_URL=$URL_DIRETA"
espera_recusa "corrigir com HOMOLOG_REF da produção: recusa" "HOMOLOG_REF é o ref da PRODUÇÃO" homolog corrigir "$ARQ_C"
sessao "HOMOLOG_REF=$H" "HOMOLOG_DB_URL=$URL_POOLER"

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

# ---- corrigir: o git (ramo main, HEAD = origin/main, árvore limpa, arquivo no git) e o registro ------------------
# A cópia do repositório vira um repositório git com um "origin" local (bare); .env.local (isca, ignorado pelo roteiro) fica no .gitignore, como no real.
rm -f "$TMP/evidencias"/*   # o que o push deixou; daqui para baixo, só o corrigir
ORIGEM_GIT="$(cygpath -m "$TMP/origem.git" 2>/dev/null || echo "$TMP/origem.git")"
G() { (cd "$REPO" && git -c user.name=teste -c user.email=teste@exemplo.invalid "$@") >/dev/null 2>&1; }
printf '.env.local\n' > "$REPO/.gitignore"
git init -q --bare -b main "$ORIGEM_GIT"
G init -q -b main; G config core.autocrlf false; G add -A; G commit -q -m base; G remote add origin "$ORIGEM_GIT"; G push -q origin main
COMMIT_T="$(cd "$REPO" && git rev-parse HEAD)"

rodar "$H" homolog corrigir "$ARQ_C" --simular
if [ $CODIGO = 0 ] && [ ! -s "$LOG" ] && grep -qF "SIMULAÇÃO" <<<"$SAIDA" && grep -qF "SHA-256 $HASH_C" <<<"$SAIDA" \
   && grep -qF "segunda linha do cabeçalho" <<<"$SAIDA" && ! grep -qF "a b'c" <<<"$SAIDA" \
   && grep -qF "commit $COMMIT_T (= origin/main)" <<<"$SAIDA" && [ ! -e "$REGISTRO_CORRECOES" ]; then
  ok "corrigir --simular: mostra arquivo, hash, cabeçalho e commit; não chama nada nem grava registro; senha fora da saída"
else nok "corrigir --simular" "$SAIDA / $(cat "$LOG")"; fi

echo "mudou" >> "$REPO/supabase/migrations/$NOME_C"
espera_recusa "corrigir com arquivo rastreado modificado (árvore suja): recusa" "a árvore não está limpa" homolog corrigir "$ARQ_C"
G checkout -- "supabase/migrations/$NOME_C"
echo x > "$REPO/solto.txt"
espera_recusa "corrigir com arquivo fora do git (árvore suja): recusa" "a árvore não está limpa" homolog corrigir "$ARQ_C"
rm -f "$REPO/solto.txt"
G checkout -q -b outro
espera_recusa "corrigir fora do ramo main: recusa" "exige o ramo main (atual: outro)" homolog corrigir "$ARQ_C"
G checkout -q main; G branch -q -D outro
G checkout -q --detach
espera_recusa "corrigir com HEAD destacado: recusa" "HEAD destacado" homolog corrigir "$ARQ_C"
G checkout -q main
G commit -q --allow-empty -m "local sem push"
espera_recusa "corrigir com commit local que não está no origin/main: recusa" "difere do origin/main" homolog corrigir "$ARQ_C"
G reset -q --hard origin/main
OUTRO="$(cygpath -m "$TMP/outro-clone" 2>/dev/null || echo "$TMP/outro-clone")"; git clone -q -b main "$ORIGEM_GIT" "$OUTRO" >/dev/null 2>&1
(cd "$OUTRO" && git -c user.name=t -c user.email=t@exemplo.invalid commit -q --allow-empty -m "de outro lugar" && git push -q origin main) >/dev/null 2>&1
espera_recusa "corrigir com o origin/main à frente (o fetch traz; HEAD ficou para trás): recusa" "difere do origin/main" homolog corrigir "$ARQ_C"
G pull -q --ff-only origin main; COMMIT_T="$(cd "$REPO" && git rev-parse HEAD)"
G remote set-url origin "$TMP/nao-existe.git"
espera_recusa "corrigir sem conseguir atualizar o origin/main (fetch falha): recusa" "não deu para atualizar o origin/main" homolog corrigir "$ARQ_C"
G remote set-url origin "$ORIGEM_GIT"
NOME_I=20261204_ignorado.sql
cp "$CORR/$NOME_C" "$CORR/$NOME_I"; (cd "$CORR" && sha256sum "$NOME_I" >> SHA256SUMS)
printf 'supabase/correcoes/%s\n' "$NOME_I" >> "$REPO/.gitignore"
G add -A; G commit -q -m "ignorado"; G push -q origin main
espera_recusa "corrigir com arquivo registrado mas fora do git (no .gitignore): recusa" "têm de estar no git" homolog corrigir "supabase/correcoes/$NOME_I"
COMMIT_T="$(cd "$REPO" && git rev-parse HEAD)"
REGISTRO_CORRECOES="$TMP/sem-pasta/registro.log" espera_recusa "corrigir sem pasta gravável para o registro: recusa antes do ref" \
  "não dá para gravar o registro" homolog corrigir "$ARQ_C"
# Parecer do ChatGPT sobre o #89 (09/12): o registro tem de ficar fora do checkout (sujaria a árvore e poderia ir a um commit).
REGISTRO_CORRECOES="$REPO/registro-correcoes.log" espera_recusa "corrigir com o registro dentro do checkout: recusa antes do ref" \
  "está dentro do checkout" homolog corrigir "$ARQ_C"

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

FALHA_CORRECAO=1 rodar "$H" homolog corrigir "$ARQ_C"
if [ $CODIGO = 3 ] && [ "$(grep -c '^== docker' "$LOG")" = 1 ] && grep -qF "A CORREÇÃO FALHOU (código 3)" <<<"$SAIDA" \
   && grep -qF "correção código=3" "$REGISTRO_CORRECOES" && ! grep -qF "conferir código" "$REGISTRO_CORRECOES"; then
  ok "corrigir com a correção falhando: para com o código do psql, não roda o conferir, registra o código"
else nok "corrigir com a correção falhando" "$SAIDA / $(cat "$LOG") / $(cat "$REGISTRO_CORRECOES" 2>&1)"; fi
rm -f "$REGISTRO_CORRECOES" "$TMP/evidencias"/conferir-*.txt

rodar "$H" homolog corrigir "$ARQ_C"
PRIMEIRO="$(awk '/^== docker/{n++} n==1' "$LOG")"; SEGUNDO="$(awk '/^== docker/{n++} n==2' "$LOG")"
if [ $CODIGO = 0 ] && [ "$(grep -c '^== docker' "$LOG")" = 2 ] \
   && grep -qxF -- "<-f>" <<<"$PRIMEIRO" && grep -qxF -- "</correcao/$NOME_C>" <<<"$PRIMEIRO" \
   && grep -qxF -- "<ON_ERROR_STOP=1>" <<<"$PRIMEIRO" && ! grep -qxF -- "<-1>" <<<"$PRIMEIRO" \
   && grep -qxF -- "HASH_COPIA=$HASH_C" <<<"$PRIMEIRO" \
   && grep -qxF -- "</repo/supabase/conferencia/pos-aplicacao.sql>" <<<"$SEGUNDO" && ! grep -q "^== npx" "$LOG"; then
  ok "corrigir confirmado: roda a cópia conferida (mesmo hash) com ON_ERROR_STOP=1 e sem -1, depois o conferir"
else nok "corrigir confirmado" "$SAIDA / $(cat "$LOG")"; fi
HASH_W="$(sha256sum "$REPO/scripts/banco/supabase-alvo.sh" | cut -c1-64)"
CONF_ARQ="$(ls "$TMP/evidencias"/conferir-*.txt 2>/dev/null | head -1)"
if grep -qE "^[0-9]{8}T[0-9]{6}Z início alvo=homolog ref_digitado=$H commit=$COMMIT_T arquivo=$ARQ_C sha256=$HASH_C wrapper_sha256=$HASH_W\$" "$REGISTRO_CORRECOES" \
   && grep -qF "correção código=0" "$REGISTRO_CORRECOES" && grep -qF "conferir código=0" "$REGISTRO_CORRECOES" \
   && [ -n "$CONF_ARQ" ] && grep -qxF "conferencia falsa ok" "$CONF_ARQ" \
   && grep -qF "sha256=$(sha256sum "$CONF_ARQ" | cut -c1-64)" "$REGISTRO_CORRECOES" \
   && grep -qF "E2E DA HOMOLOGAÇÃO CONTINUA BLOQUEADO" <<<"$SAIDA" && grep -qF "commit $COMMIT_T" <<<"$SAIDA" \
   && ! grep -qF "a b'c" "$REGISTRO_CORRECOES" && ! grep -qF "$POOLER" "$REGISTRO_CORRECOES"; then
  ok "corrigir confirmado: registra commit, SHA-256 do script e do wrapper, ref digitado, códigos e a saída do conferir; E2E segue bloqueado"
else nok "corrigir: registro" "$SAIDA / $(cat "$REGISTRO_CORRECOES" 2>&1)"; fi
if ! log_tem "$URL_POOLER" && ! grep -qF "a b'c" <<<"$SAIDA" && ! grep -F "a b'c" "$LOG" | grep -q '^<' && log_tem PGPASSWORD; then
  ok "corrigir: conexão só pelo ambiente (-e PGPASSWORD…); senha nem na saída nem nos argumentos"
else nok "corrigir: segredo vazou" "$SAIDA / $(cat "$LOG")"; fi

# ---- nada foi injetado ------------------------------------------------------------------------------------------
if [ ! -e "$TMP/$MARCA" ] && [ ! -e "$REPO/$MARCA" ]; then ok "nenhum trecho de DB_URL ou STAGING_DIR foi executado como shell"
else nok "INJEÇÃO: o arquivo-marca foi criado"; fi
if ! grep -qE '(^|[^[:alnum:]_])eval([^[:alnum:]_]|$)' <(grep -v '^ *#' "$ORIGEM"); then ok "supabase-alvo.sh não usa eval"
else nok "supabase-alvo.sh ainda usa eval"; fi

echo "1..$n"
[ $falhas = 0 ] && echo "# todos os $n passaram" || echo "# $falhas de $n FALHARAM"
exit $(( falhas > 0 ))
