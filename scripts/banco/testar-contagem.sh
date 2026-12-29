#!/usr/bin/env bash
# =====================================================================================================================
# Testes da ação "contar-bairros" do scripts/banco/supabase-alvo.sh (ADM-BAIRROS, PR #89; OK do Alfredo em 09/12).
# NÃO conecta em nada: psql falso (grava os argumentos e devolve uma saída escolhida pelo teste e um código), git de
# verdade num repositório temporário com um "origin" local (bare); na cópia do wrapper, ORIGEM_OFICIAL aponta para ele.
# Cobre: produção recusada; travas de git (só o ramo main, publicado, origin oficial, árvore limpa); registro fora do checkout; SQL no git com o SHA-256
# registrado e rodado a partir do commit; psql com -X -q -A -t e ON_ERROR_STOP; o SQL abre a transação READ ONLY com
# statement_timeout e termina em rollback; só as três contagens e o hash saem; saída fora do formato n|n|n = 11 e
# não aparece; falha do psql = código dele; uma linha no registro; a senha nunca aparece.
# A prova de que a escrita falha de verdade está em scripts/banco/testar-contagem-pg.sh (Postgres local).
# Uso (Git Bash): scripts/banco/testar-contagem.sh      → imprime TAP e sai com 0 só se tudo passar.
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
DIR="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(cd "$DIR/../.." && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "${TMP:?}"' EXIT
REPO="$TMP/repo"; BIN="$TMP/bin"; LOG="$TMP/args.log"; EVID="$TMP/evidencias"
export REGISTRO_CORRECOES="$EVID/registro.log"
mkdir -p "$REPO/scripts/banco" "$REPO/supabase/conferencia" "$BIN" "$EVID"
GIT_REAL="$(command -v git)"; ORIGEM="$DIR/supabase-alvo.sh"; SENHA="senha-que-nao-pode-aparecer"
ORIGEM_GIT="$(cygpath -m "$TMP/origem.git" 2>/dev/null || echo "$TMP/origem.git")"

printf '#!/usr/bin/env bash\necho "== docker" >> "%s"\n' "$LOG" > "$BIN/docker"
printf '#!/usr/bin/env bash\necho "== cli" >> "%s"\n' "$LOG" > "$BIN/cli-falso"
cat > "$BIN/psql-falso" <<EOF
#!/usr/bin/env bash
{ echo "== psql"; for a in "\$@"; do printf '<%s>\n' "\$a"; done; echo "SENHA_NO_AMBIENTE=\$([ "\${PGPASSWORD-}" = "$SENHA" ] && echo sim || echo nao)"; } >> "$LOG"
for a in "\$@"; do case "\$a" in */contar-bairros.sql) for x in "\${a%/*}"/*; do echo "COPIA \${x##*/} \$(sha256sum "\$x" | cut -c1-64)"; done >> "$LOG" ;; esac; done
[ -n "\${ERRO_FALSO:-}" ] && printf '%s\n' "\$ERRO_FALSO" >&2
[ -n "\${SAIDA_FALSA:-}" ] && printf '%b' "\$SAIDA_FALSA"
exit "\${RC_FALSO:-0}"
EOF
chmod +x "$BIN"/*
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

H=lyxlfhoajxqsdxodlqph; P=rlwmeirtxlocznbpfvff
URL_H="postgresql://postgres.$H:$SENHA@aws-0-us-west-2.pooler.supabase.com:5432/postgres"
export HOMOLOG_REF="$H" HOMOLOG_DB_URL="$URL_H"   # só da sessão; o .env.local é uma isca que o roteiro ignora
printf 'HOMOLOG_REF=%s\nHOMOLOG_DB_URL=isca\n' "$P" > "$REPO/.env.local"
cp "$RAIZ/supabase/conferencia/contar-bairros.sql" "$RAIZ/supabase/conferencia/SHA256SUMS" "$REPO/supabase/conferencia/"
HASH_SQL="$(grep ' \*contar-bairros\.sql$' "$REPO/supabase/conferencia/SHA256SUMS" | cut -c1-64)"
printf '.env.local\n' > "$REPO/.gitignore"
G() { (cd "$REPO" && "$GIT_REAL" -c user.name=teste -c user.email=teste@exemplo.invalid "$@") >/dev/null 2>&1; }
"$GIT_REAL" init -q --bare -b main "$ORIGEM_GIT"
G init -q -b main; G config core.autocrlf false; G add -A; G commit -q -m base
G remote add origin "$ORIGEM_GIT"; G push -q origin main
COMMIT_T="$(cd "$REPO" && "$GIT_REAL" rev-parse HEAD)"

n=0; falhas=0
ok()  { n=$((n+1)); echo "ok $n - $1"; }
nok() { n=$((n+1)); falhas=$((falhas+1)); echo "not ok $n - $1"; [ -n "${2:-}" ] && sed 's/^/# /' <<<"$2"; }
registro() { cat "$REGISTRO_CORRECOES" 2>/dev/null; }
limpar_evid() { find "${EVID:?}" -mindepth 1 -delete; }
rodar() {  # rodar args… (SAIDA_FALSA, RC_FALSO e ERRO_FALSO pelo ambiente) → $SAIDA, $CODIGO
  : > "$LOG"; limpar_evid
  SAIDA="$(cd "$TMP" && PATH="$BIN:$PATH" bash "$REPO/scripts/banco/supabase-alvo.sh" "$@" 2>&1)"; CODIGO=$?
}
espera_recusa() {  # descrição, trecho, args…: código 9, psql não chamado, nada registrado
  local d="$1" t="$2"; shift 2; SAIDA_FALSA="$NORMAL" rodar "$@"
  if [ $CODIGO = 9 ] && grep -qF "RECUSADO: " <<<"$SAIDA" && grep -qF -- "$t" <<<"$SAIDA" && ! grep -qE '^== (psql|docker)' "$LOG" \
     && [ ! -e "$REGISTRO_CORRECOES" ]; then ok "$d"
  else nok "$d" "código $CODIGO; saída: $SAIDA; log: $(cat "$LOG")"; fi
}
sem_senha() { ! grep -qF "$SENHA" <<<"$SAIDA" && ! registro | grep -qF "$SENHA"; }

NORMAL='C|0|0|10\nB|Bela Aurora|3.00|t\nB|Itacibá|9.00|t\nB|Praia do Canto|18.00|f\n'
echo "TAP version 13"
# ---- o SQL versionado ----------------------------------------------------------------------------------------------
SQL="$RAIZ/supabase/conferencia/contar-bairros.sql"
CORPO="$(grep -v '^--' "$SQL" | grep .)"
if [ "$(sha256sum "$SQL" | cut -c1-64)" = "$HASH_SQL" ] && ! grep -q $'\r' "$SQL"; then ok "SQL: SHA-256 do arquivo (LF) igual ao do SHA256SUMS"
else nok "SQL: SHA-256 ou CR" "$(sha256sum "$SQL") × $HASH_SQL"; fi
if [ "$(head -1 <<<"$CORPO")" = "set default_transaction_read_only = on;" ] \
   && [ "$(sed -n 2p <<<"$CORPO")" = "begin transaction read only;" ] \
   && [ "$(sed -n 3p <<<"$CORPO")" = "set local statement_timeout = '10s';" ] \
   && [ "$(tail -1 <<<"$CORPO")" = "rollback;" ] \
   && ! grep -qiE '\b(commit|insert|update|delete|truncate|alter|create|drop|grant|revoke|copy|call|do|reset)\b' <<<"$CORPO" \
   && ! grep -qiE '^\s*end\s*;' <<<"$CORPO" \
   && ! grep -qiE 'read write|transaction_read_only *= *off|set +role|set +session' <<<"$CORPO" \
   && [ "$(grep -ciE '^\s*select\b' <<<"$CORPO")" = 2 ] && [ "$(grep -ciE '^\s*begin\b' <<<"$CORPO")" = 1 ] \
   && ! grep -qiE 'codigo|cidade|repasse|custo|loja_id|polo_id *,|\bid *,' <<<"$(sed -n '/^select .B./,/;/p' <<<"$CORPO")"; then
  ok "SQL: READ ONLY com statement_timeout, dois selects (contagens e nome|taxa|ativo, sem id/código/cidade/custo), rollback, sem escrita"
else nok "SQL: transação" "$CORPO"; fi

# ---- produção e argumentos -----------------------------------------------------------------------------------------
espera_recusa "produção: recusa antes de qualquer coisa" "contar-bairros na produção não passa" producao contar-bairros
espera_recusa "produção com --simular: recusa" "contar-bairros na produção não passa" producao contar-bairros --simular
espera_recusa "argumento desconhecido: recusa" "só pode vir --simular" homolog contar-bairros --tudo
espera_recusa "argumentos demais: recusa" "argumentos demais" homolog contar-bairros --simular x

# ---- caso normal ---------------------------------------------------------------------------------------------------
SAIDA_FALSA="$NORMAL" rodar homolog contar-bairros
DET="$(ls "$EVID"/contar-bairros-homolog-*.txt 2>/dev/null | head -1)"
if [ $CODIGO = 0 ] && [ "$(tail -3 <<<"$SAIDA" | head -1)" = "contagens (com_polo|vizinhos_a_materializar|com_taxa): 0|0|10" ] \
   && tail -2 <<<"$SAIDA" | head -1 | grep -qE "^bairros lidos \(nome\|taxa\|ativo\): 3, gravados em .*contar-bairros-homolog-[0-9]{8}T[0-9]{6}Z\.txt" \
   && [ "$(tail -1 <<<"$SAIDA")" = "contar-bairros.sql SHA-256: $HASH_SQL" ]; then ok "C|0|0|10 + 3 bairros: código 0; imprime as contagens, o número de bairros e o hash"
else nok "C|0|0|10" "código $CODIGO; saída: $SAIDA"; fi
if [ -n "$DET" ] && [ "$(cat "$DET")" = "Bela Aurora|3.00|t
Itacibá|9.00|t
Praia do Canto|18.00|f" ] && ! grep -qF "Bela Aurora" <<<"$SAIDA"; then ok "o detalhe vai para o arquivo ao lado do registro (sem o prefixo B), e não aparece na tela"
else nok "detalhe" "arquivo: $DET; $(cat "$DET" 2>/dev/null); saída: $SAIDA"; fi
if [ "$(registro | wc -l)" = 1 ] && registro | grep -qE "^[0-9]{8}T[0-9]{6}Z contar-bairros alvo=homolog ramo=main commit=$COMMIT_T sql_sha256=$HASH_SQL wrapper_sha256=[0-9a-f]{64} contagens=0\|0\|10 linhas=3 detalhe=.*contar-bairros-homolog-[0-9TZ]+\.txt detalhe_sha256=[0-9a-f]{64} codigo=0\$" \
   && ! registro | grep -qF "Bela Aurora"; then
  ok "registro: uma linha com ramo, commit, hashes, contagens, número de linhas e hash do detalhe (sem nome de bairro)"
else nok "registro" "$(registro)"; fi
if grep -qxF "<-X>" "$LOG" && grep -qxF "<-q>" "$LOG" && grep -qxF "<-A>" "$LOG" && grep -qxF "<-t>" "$LOG" \
   && grep -qxF "<ON_ERROR_STOP=1>" "$LOG" && grep -qE '^<.*/contar-bairros\.sql>$' "$LOG" \
   && ! grep -qxF -- "<-1>" "$LOG" && [ "$(grep -c '^== psql' "$LOG")" = 1 ] && ! grep -q '^== docker' "$LOG"; then
  ok "psql: -X -q -A -t, ON_ERROR_STOP=1, o arquivo da cópia; um só psql, sem container"
else nok "psql" "$(cat "$LOG")"; fi
if [ "$(grep '^COPIA ' "$LOG")" = "COPIA contar-bairros.sql $HASH_SQL" ]; then ok "a pasta da cópia só tem o SQL, com o hash registrado"
else nok "cópia" "$(grep '^COPIA ' "$LOG")"; fi
if grep -qxF "SENHA_NO_AMBIENTE=sim" "$LOG" && ! grep -qF "$SENHA" "$LOG" && sem_senha; then ok "a conexão vai pelo ambiente (PGPASSWORD…); a senha não aparece na saída nem no registro"
else nok "senha" "$SAIDA"; fi

# ---- simulação -----------------------------------------------------------------------------------------------------
SAIDA_FALSA="$NORMAL" rodar homolog contar-bairros --simular
if [ $CODIGO = 0 ] && grep -qF "SIMULAÇÃO: travas ok" <<<"$SAIDA" && ! grep -qE '^== (psql|docker)' "$LOG" && [ ! -e "$REGISTRO_CORRECOES" ] \
   && grep -qF "SHA-256 $HASH_SQL (= SHA256SUMS)" <<<"$SAIDA"; then ok "--simular: travas ok, psql não chamado, nada registrado"
else nok "--simular" "código $CODIGO; $SAIDA"; fi

# ---- saídas inesperadas do psql -------------------------------------------------------------------------------------
for caso in '0|0|10' 'C|0|0|10\nCampo Grande|8|t' 'C|0|0|10\nB|Campo Grande|8.00|sim' 'C|0|0|10\nB|Campo|Grande|8.00|t' 'BEGIN\nC|0|0|10' '' 'C|0|0' 'C|a|b|c' 'C|0|0|10|1' 'C|0|0|10\nB|Centro|8.00|t\nlixo secreto'; do
  SAIDA_FALSA="$caso" rodar homolog contar-bairros
  vis="$(printf '%b' "$caso" | tail -1)"; [ "$vis" = "C|0|0|10" ] && vis=""   # a linha C sozinha não é segredo
  if [ $CODIGO = 11 ] && grep -qF "fora do formato (C|n|n|n" <<<"$SAIDA" && ! grep -qF "contagens (" <<<"$SAIDA" \
     && { [ -z "$vis" ] || ! grep -qF -- "$vis" <<<"$SAIDA"; } \
     && registro | grep -qE " contagens=fora_do_formato codigo=11\$" && [ -z "$(ls "$EVID"/contar-bairros-*.txt 2>/dev/null)" ]; then ok "saída \"$caso\": código 11, nada dela aparece, registro fora_do_formato"
  else nok "saída \"$caso\"" "código $CODIGO; $SAIDA; registro: $(registro)"; fi
done

# ---- psql falha ----------------------------------------------------------------------------------------------------
RC_FALSO=3 ERRO_FALSO="psql: ERROR:  relation \"catalogo.bairros\" does not exist (conexão $URL_H)" rodar homolog contar-bairros
if [ $CODIGO = 3 ] && grep -qF "a contagem falhou (código 3" <<<"$SAIDA" && grep -qF "(conexão <DB_URL>)" <<<"$SAIDA" && sem_senha \
   && ! grep -qF "contagens (" <<<"$SAIDA" && registro | grep -qE " contagens=- codigo=3\$"; then
  ok "psql falha: código dele, mensagem com a URL mascarada, registro com codigo=3"
else nok "psql falha" "código $CODIGO; $SAIDA; $(registro)"; fi

# ---- travas de git e do SQL ----------------------------------------------------------------------------------------
echo "x" > "$REPO/solto.txt"
espera_recusa "arquivo fora do git: recusa" "a árvore não está limpa" homolog contar-bairros
rm -f "$REPO/solto.txt"
printf -- '-- mudança local\n' >> "$REPO/supabase/conferencia/contar-bairros.sql"
espera_recusa "SQL com mudança local: recusa" "a árvore não está limpa" homolog contar-bairros
G checkout -- supabase/conferencia/contar-bairros.sql
G commit -q --allow-empty -m "não publicado"
espera_recusa "commit não publicado (HEAD ≠ origin/ramo): recusa" "difere do origin/main" homolog contar-bairros
G reset -q --hard "$COMMIT_T"
G checkout -q --detach
espera_recusa "HEAD destacado: recusa" "HEAD destacado" homolog contar-bairros
G checkout -q main
G remote set-url origin "https://github.com/outro/fork.git"
espera_recusa "origin que não é o oficial: recusa" "o origin não é o repositório oficial" homolog contar-bairros
G remote set-url origin "$ORIGEM_GIT"
printf -- '-- alterado\n' >> "$REPO/supabase/conferencia/contar-bairros.sql"
G commit -q -am "sql alterado"; G push -q origin main
espera_recusa "SQL commitado com hash diferente do registrado: recusa" "não confere com o registrado" homolog contar-bairros
G reset -q --hard "$COMMIT_T"; G push -q -f origin main
grep ' \*contar-bairros\.sql$' "$REPO/supabase/conferencia/SHA256SUMS" > "$TMP/linha"; cat "$TMP/linha" >> "$REPO/supabase/conferencia/SHA256SUMS"
G commit -q -am "duplicado"; G push -q origin main
espera_recusa "SQL registrado duas vezes: recusa" "aparece mais de uma vez" homolog contar-bairros
G reset -q --hard "$COMMIT_T"; G push -q -f origin main
REG_OK="$REGISTRO_CORRECOES"; REGISTRO_CORRECOES="$TMP/nao-existe/registro.log"
espera_recusa "registro sem pasta: recusa antes de conectar" "não dá para gravar o registro" homolog contar-bairros
REGISTRO_CORRECOES="$REG_OK"
# Parecer do ChatGPT sobre o #89 (09/12): só a main, e o registro fora do checkout.
G checkout -q -b outro-ramo; G push -q origin outro-ramo
espera_recusa "ramo publicado que não é a main (HEAD = origin/outro-ramo): recusa" "só roda no ramo main (ramo atual: outro-ramo)" homolog contar-bairros
G checkout -q main
mkdir -p "$REPO/.registro-dentro/sub"
for dentro in "$REPO/registro.log" "$REPO/.registro-dentro/sub/registro.log" "$REPO/supabase/../registro.log"; do
  REGISTRO_CORRECOES="$dentro"
  espera_recusa "registro dentro do checkout ($(sed "s|$REPO|<repo>|" <<<"$dentro")): recusa antes de conectar" "está dentro do checkout" homolog contar-bairros
done
REGISTRO_CORRECOES="$(tr '[:lower:]' '[:upper:]' <<<"${REPO:0:2}")${REPO:2}/registro.log"
espera_recusa "registro dentro do checkout com maiúsculas trocadas: recusa" "está dentro do checkout" homolog contar-bairros
REGISTRO_CORRECOES="$REG_OK"
rm -rf "$REPO/.registro-dentro"
SAIDA_FALSA="$NORMAL" rodar homolog contar-bairros
[ $CODIGO = 0 ] && ok "depois das recusas, o caso normal volta a passar" || nok "volta ao normal" "$SAIDA"

# ---- comparador local (scripts/banco/comparar-bairros.py) ---------------------------------------------------------
CMP="$(cygpath -m "$DIR/comparar-bairros.py" 2>/dev/null || echo "$DIR/comparar-bairros.py")"
T="$(cygpath -m "$TMP" 2>/dev/null || echo "$TMP")"
EXP="INSERT INTO public.bairros (id, posicao, cidade, nome, taxa, ativo, loja_id) VALUES ('r1', 0, 'Cariacica', 'Bela Aurora', '3.00', true, 'L'), ('r10', 9, 'Vitória', 'Praia do Canto', '18.00', true, 'L'), ('r5', 4, 'Cariacica', 'Itacibá', '9.00', true, 'L');"
printf '%s\n' "$EXP" > "$TMP/exp.sql"
comparar() { CMPS="$(python -I "$CMP" "$T/$1" "$T/exp.sql" 2>&1)"; CMPC=$?; }
printf 'Bela Aurora|3.00|t\nItacibá|9.00|t\nPraia do Canto|18.00|t\n' > "$TMP/d-igual.txt"; comparar d-igual.txt
[ $CMPC = 0 ] && grep -qxF "diferenças: 0" <<<"$CMPS" && grep -qxF "bairros: catalogo 3 · exportação 3" <<<"$CMPS" \
  && ok "comparador: iguais (ordem diferente, acento NFC) = 0 e \"diferenças: 0\"" || nok "comparador iguais" "$CMPC $CMPS"
printf 'Bela Aurora|3.50|t\nItacibá|9.00|f\nCentro|8.00|t\n' > "$TMP/d-dif.txt"; comparar d-dif.txt
[ $CMPC = 1 ] && grep -qxF "diferenças: 4" <<<"$CMPS" && grep -qF "Bela Aurora: TAXA catalogo taxa 3,50" <<<"$CMPS" \
  && grep -qF "Itacibá: ATIVO" <<<"$CMPS" && grep -qF "Centro: só no catalogo" <<<"$CMPS" && grep -qF "Praia do Canto: só na exportação" <<<"$CMPS" \
  && ok "comparador: taxa, ativo, só de um lado = 1, com uma linha por bairro" || nok "comparador diferenças" "$CMPC $CMPS"
printf 'Bela Aurora|3.00|t\nBela Aurora|3.00|t\n' > "$TMP/d-dup.txt"; comparar d-dup.txt
[ $CMPC = 2 ] && grep -qF "nome repetido" <<<"$CMPS" && ! grep -q "^diferenças" <<<"$CMPS" && ok "comparador: nome repetido = 2, nada declarado" || nok "comparador dup" "$CMPC $CMPS"
printf 'Bela Aurora|3|t\n' > "$TMP/d-ruim.txt"; printf 'Bela Aurora;3.00;t\n' > "$TMP/d-ruim2.txt"; comparar d-ruim2.txt
[ $CMPC = 2 ] && ok "comparador: detalhe fora do formato = 2" || nok "comparador formato" "$CMPC $CMPS"
printf 'INSERT INTO public.bairros (id, nome) VALUES (1, 2);\n' > "$TMP/exp.sql"; comparar d-igual.txt
[ $CMPC = 2 ] && ok "comparador: exportação com outras colunas = 2" || nok "comparador exportação" "$CMPC $CMPS"

echo "1..$n"
[ $falhas = 0 ] && echo "# todos os $n testes passaram" || echo "# $falhas de $n falharam"
exit $(( falhas > 0 ))
