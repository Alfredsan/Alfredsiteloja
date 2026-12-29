#!/usr/bin/env bash
# =====================================================================================================================
# Testes do scripts/banco/supabase-alvo.sh (parecer GOV-01 sobre o #74, 04/12). NÃO conecta em nada.
# Monta uma cópia mínima do repositório numa pasta temporária, com a conexão falsa em variáveis da sessão e com CLI e
# psql falsos, que só gravam os argumentos que receberam (um por linha, entre < >). "npx" e "docker" falsos no PATH
# provam que nenhum dos dois é chamado. Confere:
#   - que a conexão vem só da sessão (o .env.local é ignorado) e que a senha nunca é argumento nem chega a quem não usa;
#   - as ferramentas: só o CLI e o psql instalados, com o SHA-256 fixado; PG* da sessão não chega a elas;
#   - o push de UMA migration por vez: commit e árvore, bytes do SQL do commit (CR isolado incluído) e SHA-256 antes de
#     escrever, dry-run mostrado antes da confirmação, histórico e conferir depois (linha exata do veredito), e a parada;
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
REPO_W="$(cygpath -m "$REPO" 2>/dev/null || echo "$REPO")"
ORIGEM_GIT="$(cygpath -m "$TMP/origem.git" 2>/dev/null || echo "$TMP/origem.git")"
VEREDITO_REAL='3e veredito: OK (Supabase: só o vínculo aceito no ADR-060, postgres por supabase_admin, admin=t, inherit=f, set=f; anon e authenticated não são membros; dono da view = vw_bairros_web_dono)'
export VEREDITO_REAL
for f in npx docker cli-falso psql-falso; do
  cat > "$BIN/$f" <<EOF
#!/usr/bin/env bash
{ echo "== \$(basename "\$0" | sed 's/-falso//')"; for a in "\$@"; do printf '<%s>\n' "\$a"; done; echo "SUPABASE_YES=\${SUPABASE_YES-ausente}"
  echo "PGPASSWORD=\${PGPASSWORD-ausente}"; echo "DB_URL=\${DB_URL-ausente}"; echo "TLS=\${PGSSLMODE-ausente}"; echo "PG=\${PGHOST-}|\${PGPORT-}|\${PGUSER-}|\${PGDATABASE-}"; echo "SESSAO=\${HOMOLOG_DB_URL-}\${PROD_DB_URL-}"
  echo "PG_ALHEIO=\${PGHOSTADDR-}\${PGOPTIONS-}\${PGSERVICE-}"; } >> "$LOG"
for a in "\$@"; do case "\$a" in
  */20261204_teste_correcao.sql) echo "HASH_COPIA=\$(sha256sum "\$a" | cut -c1-64)" >> "$LOG"; [ "\${FALHA_CORRECAO:-}" = 1 ] && exit 3 ;;
  */supabase/conferencia/pos-aplicacao.sql) echo "conferencia falsa ok"; printf '%b\n' "\${VEREDITO:-\$VEREDITO_REAL}"; exit "\${RC_CONFERIR:-0}" ;;
esac; done
if [ $f = cli-falso ]; then
  wd=""; ant=""; for a in "\$@"; do [ "\$ant" = --workdir ] && wd="\$a"; ant="\$a"; done
  case " \$* " in
    *" db push "*) for x in "\$wd"/supabase/migrations/*; do echo "WD \${x##*/} \$(sha256sum "\$x" | cut -c1-64)"; done >> "$LOG" ;;
  esac
  case " \$* " in
    *" --dry-run "*) [ -z "\${ADULTERA:-}" ] || echo "-- trocado" >> "\$wd/supabase/migrations/\$ADULTERA"; printf '%s\n' "\${DRY_FALSO:-}" ;;
    *" db push "*) exit "\${RC_PUSH:-0}" ;;
    *" migration list --output-format json "*) printf '%s\n' "\${LISTA_FALSA:-}" ;;
  esac
fi
exit 0
EOF
  chmod +x "$BIN/$f"
done
# Na cópia, as constantes do wrapper apontam para o origin local e para ferramentas falsas (com o SHA-256 delas).
# O wrapper de verdade não tem variável que troque isso: só a edição do arquivo troca.
copiar_wrapper() {  # destino
  sed -e "s|^ORIGEM_OFICIAL=https://github.com/Alfredsan/Alfredsiteloja.git |ORIGEM_OFICIAL=$ORIGEM_GIT |" \
      -e "s|^CLI_EXE=.*|CLI_EXE='$BIN/cli-falso'|" -e "s|^CLI_SHA256=.*|CLI_SHA256=$(sha256sum "$BIN/cli-falso" | cut -c1-64)|" \
      -e "s|^PSQL_EXE=.*|PSQL_EXE='$BIN/psql-falso'|" -e "s|^PSQL_SHA256=.*|PSQL_SHA256=$(sha256sum "$BIN/psql-falso" | cut -c1-64)|" \
      "$ORIGEM" > "$1"
  [ "$(grep -cE "^(ORIGEM_OFICIAL=$ORIGEM_GIT |CLI_EXE='$BIN/cli-falso'|PSQL_EXE='$BIN/psql-falso')" "$1")" = 3 ] \
    || { echo "Bail out! não deu para trocar as constantes na cópia"; exit 1; }
}
copiar_wrapper "$REPO/scripts/banco/supabase-alvo.sh"
# A cópia é um repositório git com um "origin" local (bare). O .env.local (isca) fica no .gitignore, como no real.
G() { (cd "$REPO" && git -c user.name=teste -c user.email=teste@exemplo.invalid "$@") >/dev/null 2>&1; }
publicar() { G add -A; G commit -q --allow-empty -m "$1"; G push -q -f origin main; CM="$(cd "$REPO" && git rev-parse HEAD)"; }
printf '.env.local\n' > "$REPO/.gitignore"
git init -q --bare -b main "$ORIGEM_GIT"
G init -q -b main; G config core.autocrlf false; G remote add origin "$ORIGEM_GIT"; publicar base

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
  SAIDA="$(cd "$TMP" && printf '%s' "$1" | env -u HOMOLOG_REF -u HOMOLOG_DB_URL -u PROD_DB_URL -u PGPASSWORD -u DB_URL PGHOSTADDR=203.0.113.9 PGOPTIONS=-cx=y PGSERVICE=alheio "${AMB[@]}" PATH="$BIN:$PATH" bash "$REPO/scripts/banco/supabase-alvo.sh" "${@:2}" 2>&1)"; CODIGO=$?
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
if [ $CODIGO = 9 ] && grep -qF "confirmação não confere" <<<"$SAIDA" && [ "$(grep -c '^== cli' "$LOG")" = 1 ]; then
  ok "produção repair digitando o ref da homologação: cancela depois do list, nada escrito"
else nok "produção repair com ref errado" "$SAIDA / $(cat "$LOG")"; fi
CONFIRMO_REPAIR_PRODUCAO=$P rodar "$P" producao repair
if [ $CODIGO = 0 ] && [ "$(grep -c '^== cli' "$LOG")" = 3 ] && log_tem "applied" && log_tem "reverted" && log_tem "20261115062110" \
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

# ---- ferramentas: só as instaladas e conferidas ---------------------------------------------------------------------
if [ "$(grep -c '^PG_ALHEIO=$' "$LOG")" = 1 ] && grep -qxF "PG=|||" "$LOG" && ! grep -qE '^== (npx|docker)' "$LOG"; then
  ok "PGHOSTADDR, PGOPTIONS e PGSERVICE da sessão não chegam ao CLI; npx e docker não são chamados"
else nok "variáveis PG* da sessão" "$(cat "$LOG")"; fi
for caso in "cli-falso|list|CLI do Supabase" "psql-falso|conferir|psql"; do
  IFS='|' read -r arq acao nome <<<"$caso"
  cp -p "$BIN/$arq" "$TMP/guardado"; echo "# trocado" >> "$BIN/$arq"
  espera_recusa "$nome com outro SHA-256: recusa antes de conectar" "não é o conferido" homolog $acao
  rm -f "$BIN/$arq"
  espera_recusa "$nome ausente: recusa e não instala nada" "não encontrado" homolog $acao
  mv "$TMP/guardado" "$BIN/$arq"
done

# ---- URL do pooler com senha maldosa ----------------------------------------------------------------------------
sessao "HOMOLOG_REF=$H" "HOMOLOG_DB_URL=$URL_POOLER"
export SUPABASE_YES=1
M1=20260101000001_um.sql; M2=20260101000002_dois.sql; M3=20260101000003_tres.sql; MIG="$REPO/supabase/migrations"
# M2 com CRLF e um CR isolado dentro de um texto: o que vai ao CLI tem de ser byte a byte o do commit.
printf 'select 1;\n' > "$MIG/$M1"; printf "select 2;\r\nselect 'a\rb';\n" > "$MIG/$M2"; printf 'select 3;\n' > "$MIG/$M3"
SHA_M2="$(printf "select 2;\r\nselect 'a\rb';\n" | sha256sum | cut -c1-64)"
publicar migrations; CM_OK="$CM"
aprovado() { AP=("--commit=$CM" "--sha256=$SHA_M2"); }; aprovado
dry() { local l=""; for m in "$@"; do l+="${l:+,}\"$m\""; done; printf '{"upToDate":false,"dryRun":true,"migrations":[%s],"seeds":[],"roles":[]}' "$l"; }
LISTA_OK='{"migrations":[{"local":"20260101000001","remote":"20260101000001"},{"local":"20260101000002","remote":"20260101000002"}]}'
export DRY_FALSO="$(dry $M2)" LISTA_FALSA="$LISTA_OK"
tem_cr() { [ "$(tr -cd '\r' < "$1" | wc -c)" -gt 0 ]; }   # (o grep do Git Bash ignora o CR do fim da linha)
cli_n() { grep -c '^== cli' "$LOG"; }

espera_recusa "push sem dizer qual migration: recusa" "push exige o nome de UMA migration" homolog push
espera_recusa "push com caminho no lugar do nome: recusa" "push exige o nome de UMA migration" homolog push "supabase/migrations/$M2"
espera_recusa "push com migration que não existe: recusa" "não encontrada" homolog push 20260101000009_nada.sql "${AP[@]}"
espera_recusa "push com argumento a mais: recusa" "argumentos demais" homolog push $M2 "${AP[@]}" --simular extra
cp "$MIG/$M2" "$MIG/20260101000002_outra.sql"; publicar repetida; aprovado
espera_recusa "push com duas migrations da mesma versão: recusa" "mesma versão" homolog push $M2 "${AP[@]}"
G reset -q --hard "$CM_OK"; publicar volta; aprovado

# commit aprovado, SHA-256 aprovado e árvore limpa, conferidos por código
espera_recusa "push sem --commit: recusa" "push exige --commit=" homolog push $M2 "--sha256=$SHA_M2"
espera_recusa "push sem --sha256: recusa" "push exige --sha256=" homolog push $M2 "--commit=$CM"
espera_recusa "push com --commit abreviado: recusa" "push exige --commit=" homolog push $M2 "--commit=${CM:0:12}" "--sha256=$SHA_M2"
espera_recusa "push com --commit repetido: recusa" "argumentos demais" homolog push $M2 "${AP[@]}" "--commit=$CM"
espera_recusa "push com outro commit aprovado: recusa" "não é o commit aprovado" homolog push $M2 "--commit=$CM_OK" "--sha256=$SHA_M2"
SHA_LF="$(printf "select 2;\nselect 'ab';\n" | sha256sum | cut -c1-64)"
espera_recusa "push com o SHA-256 do arquivo sem os CR: recusa (os bytes são os do commit)" "não é o SHA-256 aprovado" homolog push $M2 "--commit=$CM" "--sha256=$SHA_LF"
echo x > "$REPO/solto.txt"
espera_recusa "push com arquivo fora do git: recusa" "a árvore não está limpa" homolog push $M2 "${AP[@]}"
rm -f "$REPO/solto.txt"; echo "-- mudou" >> "$MIG/$M2"
espera_recusa "push com a migration modificada na árvore: recusa" "a árvore não está limpa" homolog push $M2 "${AP[@]}"
G checkout -- "supabase/migrations/$M2"
G commit -q --allow-empty -m "sem push"
espera_recusa "push com commit local que não está no origin/main: recusa" "difere do origin/main" homolog push $M2 "--commit=$(cd "$REPO" && git rev-parse HEAD)" "--sha256=$SHA_M2"
G reset -q --hard origin/main
G remote set-url origin "https://github.com/outro/fork.git"
espera_recusa "push com origin que não é o oficial: recusa" "não é o repositório oficial" homolog push $M2 "${AP[@]}"
G remote set-url origin "$ORIGEM_GIT"
mv "$TMP/origem.git" "$TMP/origem-fora.git"
espera_recusa "push sem conseguir atualizar o origin/main: recusa" "git fetch origin main falhou" homolog push $M2 "${AP[@]}"
mv "$TMP/origem-fora.git" "$TMP/origem.git"
REGISTRO_CORRECOES="$TMP/sem-pasta/registro.log" espera_recusa "push sem pasta gravável para o registro: recusa antes de conectar" \
  "não dá para gravar o registro" homolog push $M2 "${AP[@]}"

rodar "$H" homolog push $M2 "${AP[@]}" --simular
if [ $CODIGO = 0 ] && [ ! -s "$LOG" ] && grep -qF "SIMULAÇÃO" <<<"$SAIDA" && grep -qF -- "--remote=\<DB_URL\>" <<<"$SAIDA" \
   && grep -qF "db push --dry-run" <<<"$SAIDA" && grep -qF "só mostra o comando; o dry-run real roda na aplicação" <<<"$SAIDA" && grep -qF "SHA-256 $SHA_M2" <<<"$SAIDA" && ! grep -qF "a b'c" <<<"$SAIDA" \
   && [ ! -e "$REGISTRO_CORRECOES" ]; then
  ok "push --simular: não chama nada nem registra; diz que o dry-run real é na aplicação; mostra o comando, o SHA-256 do arquivo e a URL mascarada"
else nok "push --simular" "$SAIDA"; fi

for caso in "duas pendentes|$(dry $M1 $M2)" "outra pendente|$(dry $M1)" "nenhuma pendente|$(dry)" "resposta vazia|" \
            "seed junto|{\"dryRun\":true,\"migrations\":[\"$M2\"],\"seeds\":[\"x.sql\"],\"roles\":[]}"; do
  DRY_FALSO="${caso#*|}" rodar "$H" homolog push $M2 "${AP[@]}"
  if [ $CODIGO = 9 ] && grep -qF "o pendente não é só $M2" <<<"$SAIDA" && [ "$(cli_n)" = 1 ]; then ok "push com ${caso%%|*}: recusa antes do ref; nada escrito"
  else nok "push com ${caso%%|*}" "$CODIGO $SAIDA / $(cat "$LOG")"; fi
done

rodar "errado" homolog push $M2 "${AP[@]}"
if [ $CODIGO = 9 ] && grep -qF "confirmação não confere" <<<"$SAIDA" && [ "$(cli_n)" = 1 ] && log_tem "--dry-run"; then
  ok "push com confirmação errada: só o dry-run rodou, nada escrito"
else nok "push com confirmação errada" "$SAIDA / $(cat "$LOG")"; fi
ANTES="${SAIDA%%digite o ref do alvo*}"
if [ "$ANTES" != "$SAIDA" ] && grep -qF "dry-run validado: $DRY_FALSO" <<<"$ANTES" \
   && grep -qF "será aplicada só esta: $M2 · SHA-256 $SHA_M2 · $(printf "select 2;\r\nselect 'a\rb';\n" | wc -c | tr -d ' ') bytes · commit $CM" <<<"$ANTES"; then
  ok "push: antes da confirmação, mostra o resultado validado do dry-run e a migration exata (nome, SHA-256, bytes, commit)"
else nok "push: o que aparece antes da confirmação" "$SAIDA"; fi

ADULTERA=$M2 rodar "$H" homolog push $M2 "${AP[@]}"
if [ $CODIGO = 9 ] && grep -qF "a cópia mudou depois de conferida" <<<"$SAIDA" && [ "$(cli_n)" = 1 ]; then
  ok "push com a cópia trocada depois da conferência: recusa antes de escrever"
else nok "push com a cópia trocada" "$CODIGO $SAIDA / $(cat "$LOG")"; fi

rodar "" homolog push $M2 "${AP[@]}"
if [ $CODIGO = 9 ] && [ "$(cli_n)" = 1 ]; then ok "push sem resposta (stdin vazio): cancela"
else nok "push sem resposta" "$SAIDA"; fi

rm -f "$REGISTRO_CORRECOES"
rodar "$H" homolog push $M2 "${AP[@]}"
if [ $CODIGO = 0 ] && [ "$(cli_n)" = 3 ] && [ "$(grep -c '^== psql' "$LOG")" = 1 ] && ! grep -qE '^== (npx|docker)' "$LOG" && [ "$(grep -cxF -- "<--remote=$URL_SEM_SENHA>" "$LOG")" = 3 ] \
   && grep -qF "usuário postgres.$H" <<<"$SAIDA" && grep -qF "PARE AQUI" <<<"$SAIDA"; then
  ok "push confirmado: dry-run, push, histórico e conferir, e para"
else nok "push confirmado" "$CODIGO $SAIDA / $(cat "$LOG")"; fi
if [ "$(grep -c '^WD ' "$LOG")" = 4 ] && [ "$(grep -cF "WD $M1 " "$LOG")" = 2 ] && [ "$(grep -cxF "WD $M2 $SHA_M2" "$LOG")" = 2 ]; then
  ok "push: o CLI só vê as migrations até a pedida (a seguinte fica fora), byte a byte as do commit (CRLF e CR isolado), no dry-run e na escrita"
else nok "push: pasta de trabalho" "$(cat "$LOG")"; fi
if grep -qF "push alvo=homolog migration=$M2 sha256=$SHA_M2 commit=$CM" "$REGISTRO_CORRECOES" && grep -qF "push código=0" "$REGISTRO_CORRECOES" \
   && grep -qF "conferir código=0" "$REGISTRO_CORRECOES" && ! grep -qF "a b'c" "$REGISTRO_CORRECOES"; then
  ok "push: registra a migration, o SHA-256 e os códigos, sem segredo"
else nok "push: registro" "$(cat "$REGISTRO_CORRECOES" 2>&1)"; fi
if [ "$(grep -cxF "PGPASSWORD=$SENHA_MAL" "$LOG")" = 4 ] && [ "$(grep -cxF "DB_URL=ausente" "$LOG")" = 4 ] \
   && ! grep -F "a b'c" "$LOG" | grep -q '^<' && ! grep -qF "a b'c" <<<"$SAIDA" && [ "$(grep -cxF 'SESSAO=' "$LOG")" = 4 ]; then
  ok "senha maldosa: nunca é argumento nem saída; só no PGPASSWORD do CLI e do psql"
else nok "senha no push" "$(cat "$LOG")"; fi
if ! grep -q '^SUPABASE_YES=1' "$LOG" && ! log_tem "--yes=true" && ! grep -qE -- '^<(--yes|-y)(=.*)?>$' "$LOG"; then
  ok "SUPABASE_YES não chega ao CLI, e nenhum --yes é passado (a confirmação do CLI não é pulada)"
else nok "SUPABASE_YES vazou" "$(cat "$LOG")"; fi

# HEAD destacado no commit aprovado (worktree da janela) e checkout em CRLF: valem, porque os bytes vêm do commit.
G config core.autocrlf true; rm -f "$MIG"/*; G checkout -q --detach "$CM"; G checkout -- .
rodar "$H" homolog push $M3 "--commit=$CM" "--sha256=$(printf 'select 3;\n' | sha256sum | cut -c1-64)" --simular
if [ $CODIGO = 0 ] && tem_cr "$MIG/$M3" && grep -qF "SHA-256 $(printf 'select 3;\n' | sha256sum | cut -c1-64)" <<<"$SAIDA"; then
  ok "push com HEAD destacado no commit aprovado e checkout em CRLF: passa, com o SHA-256 do conteúdo do commit"
else nok "push com checkout em CRLF" "$CODIGO $SAIDA"; fi
G config core.autocrlf false; G checkout -q main; rm -f "$MIG"/*; G checkout -- .

RC_PUSH=4 rodar "$H" homolog push $M2 "${AP[@]}"
if [ $CODIGO = 4 ] && [ "$(cli_n)" = 2 ] && ! grep -q '^== psql' "$LOG" && grep -qF "O PUSH FALHOU (código 4)" <<<"$SAIDA" \
   && grep -qF "push código=4" "$REGISTRO_CORRECOES"; then ok "push com erro do CLI: para com o código dele, sem conferir nem repetir"
else nok "push com erro do CLI" "$CODIGO $SAIDA"; fi
LISTA_FALSA='{"migrations":[{"local":"20260101000001","remote":"20260101000001"},{"local":"20260101000002","remote":""}]}' rodar "$H" homolog push $M2 "${AP[@]}"
if [ $CODIGO = 10 ] && grep -qF "o histórico não bate" <<<"$SAIDA" && ! grep -qF "PARE AQUI" <<<"$SAIDA"; then ok "push sem a versão no histórico remoto: código 10"
else nok "push sem a versão no histórico" "$CODIGO $SAIDA"; fi
CERTO="$VEREDITO_REAL"
for caso in "sem veredito|nada" "veredito FALHOU|3e veredito: FALHOU" "prefixo OK com ressalva|3e veredito: OK com ressalva" \
            "linha certa com ressalva no fim|$CERTO com ressalva" "veredito contraditório|$CERTO\\n3e veredito: FALHOU" \
            "contraditório recuado|$CERTO\\n  3e veredito: FALHOU" "linha certa duas vezes|$CERTO\\n$CERTO"; do
  VEREDITO="${caso#*|}" rodar "$H" homolog push $M2 "${AP[@]}"
  if [ $CODIGO = 10 ] && grep -qF "3e veredito" <<<"$SAIDA" && ! grep -qF "PARE AQUI" <<<"$SAIDA"; then ok "push com ${caso%%|*}: código 10"
  else nok "push com ${caso%%|*}" "$CODIGO $SAIDA"; fi
done
VEREDITO="$CERTO\\r" rodar "$H" homolog push $M2 "${AP[@]}"
if [ $CODIGO = 0 ] && ! tem_cr "$(ls "$TMP/evidencias"/conferir-*.txt | tail -1)"; then ok "push com o fim de linha do Windows na saída do psql: aceita, e a evidência fica em LF"
else nok "push com CRLF na saída" "$CODIGO $SAIDA"; fi
RC_CONFERIR=3 rodar "$H" homolog push $M2 "${AP[@]}"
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
if [ $CODIGO = 0 ] && log_tem "dir=$(cygpath -m "$STG" 2>/dev/null || echo "$STG")" && log_tem "$REPO_W/supabase/carga/carga_staging.sql" \
   && ! log_tem "$URL_POOLER" && grep -qxF "PGPASSWORD=$SENHA_MAL" "$LOG" && grep -qxF "PG=$POOLER|5432|postgres.$H|postgres" "$LOG" \
   && ! grep -q "DB_URL=.*post" "$LOG" && ! grep -qF "a b'c" <<<"$SAIDA"; then
  ok "carga: STAGING_DIR maldoso chega inteiro num argumento só; a conexão vai só pelo ambiente (PGHOST, PGPASSWORD…), nem o psql a tem em argumento"
else nok "carga" "$SAIDA / $(cat "$LOG")"; fi
STAGING_DIR="$TMP/nao-existe" rodar "$H" homolog carga
if [ $CODIGO = 9 ] && grep -qF "STAGING_DIR não é uma pasta" <<<"$SAIDA" && [ ! -s "$LOG" ]; then ok "carga com STAGING_DIR inexistente: recusa"
else nok "carga com STAGING_DIR inexistente" "$SAIDA"; fi

rodar "" homolog conferir
if [ $CODIGO = 0 ] && log_tem "$REPO_W/supabase/conferencia/pos-aplicacao.sql" && grep -qxF "PGPASSWORD=$SENHA_MAL" "$LOG" && grep -qxF "PG_ALHEIO=" "$LOG" && ! log_tem "$URL_POOLER"; then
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
publicar correcao
rm -f "$TMP/evidencias"/*   # o que o push deixou; daqui para baixo, só o corrigir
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
if [ $CODIGO = 3 ] && [ "$(grep -c '^== psql' "$LOG")" = 1 ] && grep -qF "A CORREÇÃO FALHOU (código 3)" <<<"$SAIDA" \
   && grep -qF "correção código=3" "$REGISTRO_CORRECOES" && ! grep -qF "conferir código" "$REGISTRO_CORRECOES"; then
  ok "corrigir com a correção falhando: para com o código do psql, não roda o conferir, registra o código"
else nok "corrigir com a correção falhando" "$SAIDA / $(cat "$LOG") / $(cat "$REGISTRO_CORRECOES" 2>&1)"; fi
rm -f "$REGISTRO_CORRECOES" "$TMP/evidencias"/conferir-*.txt

rodar "$H" homolog corrigir "$ARQ_C"
PRIMEIRO="$(awk '/^== psql/{n++} n==1' "$LOG")"; SEGUNDO="$(awk '/^== psql/{n++} n==2' "$LOG")"
if [ $CODIGO = 0 ] && [ "$(grep -c '^== psql' "$LOG")" = 2 ] \
   && grep -qxF -- "<-f>" <<<"$PRIMEIRO" && grep -qE -- "^<.*/$NOME_C>\$" <<<"$PRIMEIRO" \
   && grep -qxF -- "<ON_ERROR_STOP=1>" <<<"$PRIMEIRO" && ! grep -qxF -- "<-1>" <<<"$PRIMEIRO" \
   && grep -qxF -- "HASH_COPIA=$HASH_C" <<<"$PRIMEIRO" \
   && grep -qxF -- "<$REPO_W/supabase/conferencia/pos-aplicacao.sql>" <<<"$SEGUNDO" && ! grep -qE "^== (cli|npx|docker)" "$LOG"; then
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
if ! log_tem "$URL_POOLER" && ! grep -qF "a b'c" <<<"$SAIDA" && ! grep -F "a b'c" "$LOG" | grep -q '^<' && [ "$(grep -cxF "PGPASSWORD=$SENHA_MAL" "$LOG")" = 2 ]; then
  ok "corrigir: conexão só pelo ambiente do psql; senha nem na saída nem nos argumentos"
else nok "corrigir: segredo vazou" "$SAIDA / $(cat "$LOG")"; fi

# ---- nada foi injetado ------------------------------------------------------------------------------------------
if [ ! -e "$TMP/$MARCA" ] && [ ! -e "$REPO/$MARCA" ]; then ok "nenhum trecho de DB_URL ou STAGING_DIR foi executado como shell"
else nok "INJEÇÃO: o arquivo-marca foi criado"; fi
if ! grep -qE '(^|[^[:alnum:]_])eval([^[:alnum:]_]|$)' <(grep -v '^ *#' "$ORIGEM"); then ok "supabase-alvo.sh não usa eval"
else nok "supabase-alvo.sh ainda usa eval"; fi

TLS=""
for acao in list conferir; do rodar "" homolog $acao; TLS+="$CODIGO:$(grep '^TLS=' "$LOG" | sort -u | tr '\n' ' ')"; done
if [ "$TLS" = "0:TLS=require 0:TLS=require " ]; then
  ok "CLI e psql só conectam com TLS (PGSSLMODE=require), mesmo com a URL sem sslmode"
else nok "conexão sem exigir TLS" "$TLS"; fi

CODIGO_W="$(grep -v '^ *#' "$ORIGEM")"
if ! grep -qE '(^|[^[:alnum:]_])(npx|docker)([^[:alnum:]_]|$)' <<<"$(sed 's/ # .*//' <<<"$CODIGO_W" | grep -v '_npx/')"; then ok "supabase-alvo.sh não chama npx nem docker"
else nok "supabase-alvo.sh ainda chama npx ou docker"; fi
if grep -qE '^CLI_SHA256=[0-9a-f]{64}( |$)' <<<"$CODIGO_W" && grep -qE '^PSQL_SHA256=[0-9a-f]{64}( |$)' <<<"$CODIGO_W"; then ok "o wrapper de verdade fixa o SHA-256 do CLI e do psql"
else nok "SHA-256 das ferramentas não fixado"; fi
REF_HOM="$(dirname "$ORIGEM")/../../supabase/conferencia/referencia-homolog.txt"
if [ "$(grep -c '^3e veredito' "$REF_HOM")" = 1 ] && grep -qxF -- "$VEREDITO_REAL" "$REF_HOM" && grep -qxF -- "VEREDITO_OK='$VEREDITO_REAL'" "$ORIGEM"; then
  ok "a linha exata do veredito é a da referência versionada da homologação"
else nok "VEREDITO_OK difere da referência versionada"; fi

echo "1..$n"
[ $falhas = 0 ] && echo "# todos os $n passaram" || echo "# $falhas de $n FALHARAM"
exit $(( falhas > 0 ))
