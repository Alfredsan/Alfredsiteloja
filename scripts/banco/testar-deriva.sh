#!/usr/bin/env bash
# =====================================================================================================================
# Testes da ação "deriva" do scripts/banco/supabase-alvo.sh (SEG-03, desenho v5 em docs/banco/acao-deriva.md, seção 10).
# NÃO conecta em nada: psql falso (devolve uma saída escolhida pelo teste e um código), git de verdade num repositório
# temporário com um "origin" local (bare), e ferramentas falsas (git ls-remote, sha256sum, grep, diff) que só mudam de
# comportamento quando o teste pede. Na cópia do wrapper, a constante ORIGEM_OFICIAL aponta para esse origin local
# (o resto do script é o de verdade).
# Cobre: T1 a T11, T15, T16, T18, T19, T24, T25 e a ficha do --para-e2e (gravação, trava_efetiva=sim desde a fatia 2).
# O consumo da ficha pelo lançador (T14 e T27) é testado em tests/ficha-e2e.test.ts e tests/e2e-homolog-travas.test.ts
# (npm test). Ficam para as próximas fatias: T12 (determinismo em dois Postgres), T13/T17/T26 (referência anterior no
# push), T20 a T23 (deriva dentro do push e da carga), T28 a T32 (gates V1 a V8, trava).
# Uso (Git Bash): scripts/banco/testar-deriva.sh      → imprime TAP e sai com 0 só se tudo passar.
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
ORIGEM="$(cd "$(dirname "$0")" && pwd)/supabase-alvo.sh"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
REPO="$TMP/repo"; BIN="$TMP/bin"; LOG="$TMP/args.log"; EVID="$TMP/evidencias"
export REGISTRO_CORRECOES="$EVID/registro-correcoes.log"
mkdir -p "$REPO/scripts/banco" "$REPO/supabase/conferencia" "$BIN" "$EVID"
REPO_W="$(cygpath -m "$REPO" 2>/dev/null || echo "$REPO")"; SENHA_T="senha-que-nao-pode-aparecer"
GIT_REAL="$(command -v git)"; GREP_REAL="$(command -v grep)"; DIFF_REAL="$(command -v diff)"; SHA_REAL="$(command -v sha256sum)"
ORIGEM_GIT="$(cygpath -m "$TMP/origem.git" 2>/dev/null || echo "$TMP/origem.git")"

# ---- ferramentas falsas ------------------------------------------------------------------------------------------
printf '#!/usr/bin/env bash\necho "== docker" >> "%s"\n' "$LOG" > "$BIN/docker"
printf '#!/usr/bin/env bash\necho "== cli" >> "%s"\n' "$LOG" > "$BIN/cli-falso"
cat > "$BIN/psql-falso" <<EOF
#!/usr/bin/env bash
{ echo "== psql"; for a in "\$@"; do printf '<%s>\n' "\$a"; done; echo "SENHA_NO_AMBIENTE=\$([ "\${PGPASSWORD-}" = "$SENHA_T" ] && echo sim || echo nao)"; } >> "$LOG"
if [ -n "\${SAIDA_FALSA_SEQ:-}" ]; then   # uma saída por chamada (não usado hoje; reservado para T20)
  :
fi
[ -n "\${SAIDA_FALSA:-}" ] && cat "\$SAIDA_FALSA"
exit "\${RC_FALSO:-0}"
EOF
cat > "$BIN/git" <<EOF
#!/usr/bin/env bash
if [ "\${1:-}" = ls-remote ] && [ -n "\${LS_REMOTE_FALSO:-}" ]; then printf '%s\trefs/heads/main\n' "\$LS_REMOTE_FALSO"; exit 0; fi
exec "$GIT_REAL" "\$@"
EOF
cat > "$BIN/sha256sum" <<EOF
#!/usr/bin/env bash
if [ "\${FALHA_SHA:-}" = 1 ]; then for a in "\$@"; do case "\$a" in *deriva-*) echo "sha256sum: falha simulada" >&2; exit 1 ;; esac; done; fi
exec "$SHA_REAL" "\$@"
EOF
cat > "$BIN/grep" <<EOF
#!/usr/bin/env bash
if [ "\${FALHA_GREP:-}" = 1 ]; then for a in "\$@"; do [ "\$a" = 'BEGIN|ROLLBACK|DO' ] && exit 2; done; fi
exec "$GREP_REAL" "\$@"
EOF
cat > "$BIN/diff" <<EOF
#!/usr/bin/env bash
[ "\${FALHA_DIFF:-}" = 1 ] && exit 2
exec "$DIFF_REAL" "\$@"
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

# ---- repositório falso -------------------------------------------------------------------------------------------
H=lyxlfhoajxqsdxodlqph; P=rlwmeirtxlocznbpfvff
POOLER="aws-0-us-west-2.pooler.supabase.com"
SENHA="$SENHA_T"
URL_H="postgresql://postgres.$H:$SENHA@$POOLER:5432/postgres"
export HOMOLOG_REF="$H" HOMOLOG_DB_URL="$URL_H"   # só da sessão; o .env.local é uma isca que o roteiro ignora
printf 'HOMOLOG_REF=%s\nHOMOLOG_DB_URL=isca\n' "$P" > "$REPO/.env.local"
CONF="$REPO/supabase/conferencia"
printf -- '-- conferência falsa (o psql falso não a lê)\nselect 1;\n' > "$CONF/pos-aplicacao.sql"
REFERENCIA='== 2a. Esquemas: USAGE e CREATE de anon e authenticated
2a catalogo  anon          usage=f create=f
2a catalogo  authenticated usage=t create=f
== 2b. privilégio efetivo
2b catalogo produtos anon SELECT=f rls=t
3e veredito: OK (teste)'
printf '%s\n' "$REFERENCIA" > "$CONF/referencia-homolog.txt"
(cd "$CONF" && "$SHA_REAL" referencia-homolog.txt | sed 's/  / */' > SHA256SUMS)
HASH_REF="$("$SHA_REAL" "$CONF/referencia-homolog.txt" | cut -c1-64)"
printf '.env.local\n' > "$REPO/.gitignore"
G() { (cd "$REPO" && "$GIT_REAL" -c user.name=teste -c user.email=teste@exemplo.invalid "$@") >/dev/null 2>&1; }
"$GIT_REAL" init -q --bare -b main "$ORIGEM_GIT"
G init -q -b main; G config core.autocrlf false; G add -A; G commit -q -m base; G remote add origin "$ORIGEM_GIT"; G push -q origin main
COMMIT_T="$(cd "$REPO" && "$GIT_REAL" rev-parse HEAD)"

# Saídas falsas do psql
S="$TMP/saidas"; mkdir -p "$S"
{ echo BEGIN; echo DO; printf '%s\n' "$REFERENCIA"; echo ROLLBACK; } > "$S/igual.txt"
{ echo BEGIN; printf '%s\n' "$REFERENCIA" | sed 's/^2b catalogo produtos anon SELECT=f rls=t$/&\n2b catalogo produtos anon SELECT=t rls=t/'; echo ROLLBACK; } > "$S/mais.txt"
{ echo BEGIN; printf '%s\n' "$REFERENCIA" | "$GREP_REAL" -v '^2a catalogo  anon '; echo ROLLBACK; } > "$S/menos.txt"
{ echo BEGIN; printf '%s\n' "$REFERENCIA"; echo '2d public anon default_acl=SELECT'; echo ROLLBACK; } > "$S/2d.txt"
: > "$S/vazia.txt"
printf 'BEGIN\nROLLBACK\n' > "$S/so-transacao.txt"
{ echo BEGIN; printf '%s\n' "$REFERENCIA" | "$GREP_REAL" -v '^3e veredito'; echo ROLLBACK; } > "$S/sem-veredito.txt"

n=0; falhas=0
ok()  { n=$((n+1)); echo "ok $n - $1"; }
nok() { n=$((n+1)); falhas=$((falhas+1)); echo "not ok $n - $1"; [ -n "${2:-}" ] && sed 's/^/# /' <<<"$2"; }
limpar_evid() { rm -f "$EVID"/*; }
rodar() {  # rodar <saída falsa> args… → $SAIDA, $CODIGO
  : > "$LOG"
  SAIDA="$(cd "$TMP" && SAIDA_FALSA="$1" PATH="$BIN:$PATH" bash "$REPO/scripts/banco/supabase-alvo.sh" "${@:2}" 2>&1)"; CODIGO=$?
}
registro() { cat "$REGISTRO_CORRECOES" 2>/dev/null; }
fichas() { ls "$EVID"/deriva-e2e-*.ficha 2>/dev/null; }
espera_recusa() {  # descrição, trecho esperado, args… (o psql não pode ser chamado, nada registrado)
  local d="$1" t="$2"; shift 2; limpar_evid; rodar "$S/igual.txt" "$@"
  if [ $CODIGO = 9 ] && "$GREP_REAL" -qF "RECUSADO: " <<<"$SAIDA" && "$GREP_REAL" -qF -- "$t" <<<"$SAIDA" && [ ! -s "$LOG" ] \
     && [ ! -e "$REGISTRO_CORRECOES" ]; then ok "$d"
  else nok "$d" "código $CODIGO; saída: $SAIDA; log: $(cat "$LOG")"; fi
}
espera_codigo() {  # descrição, código, resultado esperado no registro (ou "-"), saída falsa, args…
  local d="$1" c="$2" r="$3" f="$4"; shift 4; limpar_evid; rodar "$f" "$@"
  if [ "$CODIGO" = "$c" ] && { [ "$r" = - ] || registro | "$GREP_REAL" -qE " resultado=$r( |\$)"; }; then ok "$d"
  else nok "$d" "código $CODIGO (esperado $c); saída: $SAIDA; registro: $(registro)"; fi
}

echo "TAP version 13"
# ---- T1: igual à referência ----------------------------------------------------------------------------------------
limpar_evid; rodar "$S/igual.txt" homolog deriva
if [ $CODIGO = 0 ] && "$GREP_REAL" -qF "deriva: nenhuma (referência ${HASH_REF:0:12}, commit ${COMMIT_T:0:12})" <<<"$SAIDA" \
   && [ "$(registro | wc -l)" = 1 ] && registro | "$GREP_REAL" -qE "^[0-9]{8}T[0-9]{6}Z deriva alvo=homolog commit=$COMMIT_T referencia_sha256=$HASH_REF conferencia_sha256=[0-9a-f]{64} saida=.*deriva-homolog-[0-9]{8}T[0-9]{6}Z\.txt saida_sha256=[0-9a-f]{64} resultado=nenhuma\$" \
   && "$GREP_REAL" -qxF "<$REPO_W/supabase/conferencia/pos-aplicacao.sql>" "$LOG" && [ -z "$(fichas)" ]; then
  ok "T1: igual à referência (com BEGIN/DO/ROLLBACK): 0, \"deriva: nenhuma\", uma linha resultado=nenhuma, sem ficha"
else nok "T1" "código $CODIGO; $SAIDA; registro: $(registro)"; fi
SAIDA_ARQ="$(ls "$EVID"/deriva-homolog-*.txt 2>/dev/null | head -1)"
if [ -n "$SAIDA_ARQ" ] && registro | "$GREP_REAL" -qF "saida_sha256=$("$SHA_REAL" "$SAIDA_ARQ" | cut -c1-64)" \
   && registro | "$GREP_REAL" -qF "conferencia_sha256=$(cd "$REPO" && "$GIT_REAL" show HEAD:supabase/conferencia/pos-aplicacao.sql | "$SHA_REAL" | cut -c1-64)"; then
  ok "T1: o registro traz o SHA-256 da saída gravada e o do pos-aplicacao.sql versionado"
else nok "T1: hashes do registro" "$(registro)"; fi

# ---- T2 a T5: deriva e conferir incompleto -------------------------------------------------------------------------
limpar_evid; rodar "$S/mais.txt" homolog deriva
if [ $CODIGO = 10 ] && "$GREP_REAL" -qF "DERIVA DETECTADA: a fase para." <<<"$SAIDA" && "$GREP_REAL" -qxF "+2b catalogo produtos anon SELECT=t rls=t" <<<"$SAIDA" \
   && registro | "$GREP_REAL" -q " resultado=DERIVA\$" && ! registro | "$GREP_REAL" -q "resultado=nenhuma"; then
  ok "T2: uma linha a mais: 10, diff com +, resultado=DERIVA"
else nok "T2" "código $CODIGO; $SAIDA"; fi
limpar_evid; rodar "$S/menos.txt" homolog deriva
if [ $CODIGO = 10 ] && "$GREP_REAL" -qxF -- "-2a catalogo  anon          usage=f create=f" <<<"$SAIDA"; then
  ok "T3: uma linha a menos: 10, diff com -"
else nok "T3" "código $CODIGO; $SAIDA"; fi
espera_codigo "T4: privilégio padrão (2d) diferente: 10" 10 DERIVA "$S/2d.txt" homolog deriva
for caso in vazia so-transacao sem-veredito; do
  limpar_evid; rodar "$S/$caso.txt" homolog deriva
  if [ $CODIGO = 10 ] && "$GREP_REAL" -qF "conferir incompleto" <<<"$SAIDA" && registro | "$GREP_REAL" -qF "resultado=DERIVA motivo=conferir_incompleto"; then
    ok "T5: saída $caso: 10, conferir incompleto"
  else nok "T5: saída $caso" "código $CODIGO; $SAIDA; $(registro)"; fi
done

# ---- T6: psql falha --------------------------------------------------------------------------------------------------
limpar_evid; RC_FALSO=2 rodar "$S/igual.txt" homolog deriva
if [ $CODIGO = 2 ] && ! registro | "$GREP_REAL" -qE "resultado=(nenhuma|DERIVA)" && registro | "$GREP_REAL" -qF "resultado=ERRO psql_codigo=2" \
   && ! "$GREP_REAL" -qE "deriva: nenhuma|DERIVA DETECTADA" <<<"$SAIDA"; then
  ok "T6: psql sai com 2: código 2, registro ERRO, nada declarado"
else nok "T6" "código $CODIGO; $SAIDA; $(registro)"; fi

# ---- T7 e T8: referência -------------------------------------------------------------------------------------------
mv "$CONF/referencia-homolog.txt" "$TMP/ref.bak"
espera_recusa "T7: referência ausente: 9 (árvore suja ou arquivo ausente), psql não chamado" "RECUSADO" homolog deriva
mv "$TMP/ref.bak" "$CONF/referencia-homolog.txt"
echo "linha a mais" >> "$CONF/referencia-homolog.txt"
espera_recusa "T7: referência modificada localmente: 9" "a árvore não está limpa" homolog deriva
G checkout -- supabase/conferencia/referencia-homolog.txt
# referência fora do git: um commit que a tira do índice e a põe no .gitignore (árvore limpa, origin igual)
G rm -q --cached supabase/conferencia/referencia-homolog.txt; printf 'supabase/conferencia/referencia-homolog.txt\n' >> "$REPO/.gitignore"
G add .gitignore; G commit -q -m "tira a referência do git"; G push -q origin main
espera_recusa "T7: referência fora do git (no .gitignore): 9" "têm de estar no git" homolog deriva
G revert --no-edit HEAD; G push -q origin main
if ln -s "$TMP/ref.bak" "$TMP/teste-link" 2>/dev/null && [ -L "$TMP/teste-link" ]; then
  rm -f "$TMP/teste-link"; cp "$CONF/referencia-homolog.txt" "$TMP/ref.bak"
  G rm -q supabase/conferencia/referencia-homolog.txt; ln -s "$TMP/ref.bak" "$CONF/referencia-homolog.txt"
  G add -A; G commit -q -m link; G push -q origin main
  espera_recusa "T7: referência como link: 9" "é um link" homolog deriva
  G revert --no-edit HEAD; G push -q origin main
else ok "T7: referência como link # SKIP este sistema não cria link simbólico"; fi
commitar() { G add -A; G commit -q -m "$1"; G push -q origin main; }
desfazer() { G revert --no-edit HEAD; G push -q origin main; }
sed -i 's/^[0-9a-f]\{64\}/0000000000000000000000000000000000000000000000000000000000000000/' "$CONF/SHA256SUMS"; commitar "hash errado"
espera_recusa "T8: hash da referência diferente do SHA256SUMS: 9" "não confere com o registrado" homolog deriva
desfazer
cat "$CONF/SHA256SUMS" "$CONF/SHA256SUMS" > "$TMP/s2"; cp "$TMP/s2" "$CONF/SHA256SUMS"; commitar "duas linhas"
espera_recusa "T8: SHA256SUMS com duas linhas da referência: 9" "mais de uma vez" homolog deriva
desfazer
sed -i 's/$/\r/' "$CONF/referencia-homolog.txt"; (cd "$CONF" && "$SHA_REAL" referencia-homolog.txt | sed 's/  / */' > SHA256SUMS); commitar "crlf"
espera_recusa "T8: referência em CRLF (mesmo com o hash dela registrado): 9" "tem CR" homolog deriva
desfazer
COMMIT_T="$(cd "$REPO" && "$GIT_REAL" rev-parse HEAD)"

# ---- T9 a T11 ---------------------------------------------------------------------------------------------------------
espera_recusa "T9: producao deriva: 9" "deriva na produção" producao deriva
REGISTRO_CORRECOES="$TMP/sem-pasta/registro.log" espera_recusa "T10: registro sem pasta gravável: 9 antes de conectar" "não dá para gravar o registro" homolog deriva
limpar_evid; rodar "$S/igual.txt" homolog deriva --simular
if [ $CODIGO = 0 ] && [ ! -s "$LOG" ] && [ ! -e "$REGISTRO_CORRECOES" ] && "$GREP_REAL" -qF "SIMULAÇÃO" <<<"$SAIDA" \
   && "$GREP_REAL" -qF "SHA-256 $HASH_REF (= SHA256SUMS)" <<<"$SAIDA" && "$GREP_REAL" -qF "wrapper SHA-256" <<<"$SAIDA"; then
  ok "T11: --simular mostra referência e hashes, não chama psql, não grava registro"
else nok "T11" "código $CODIGO; $SAIDA"; fi
espera_recusa "argumento desconhecido: recusa" "argumentos demais" homolog deriva --qualquer
espera_recusa "--simular repetido: recusa" "argumentos demais" homolog deriva --simular --simular

# ---- T15: nenhum segredo --------------------------------------------------------------------------------------------
limpar_evid; rodar "$S/igual.txt" homolog deriva --para-e2e
SAIDA_E2E="$SAIDA"
TUDO="$SAIDA$(registro)$(cat "$LOG")$(cat $(fichas) 2>/dev/null)"
if [ $CODIGO = 0 ] && ! "$GREP_REAL" -qF "$SENHA" <<<"$TUDO" && ! "$GREP_REAL" -qF "$POOLER" <<<"$(registro)$(cat "$LOG")" \
   && "$GREP_REAL" -qxF "SENHA_NO_AMBIENTE=sim" "$LOG" && ! "$GREP_REAL" -q "== docker" "$LOG"; then
  ok "T15: senha fora da saída, do registro, da ficha e dos argumentos (conexão só pelo ambiente do psql local; nenhum container)"
else nok "T15" "$TUDO"; fi

# ---- ficha do E2E (gravação) ----------------------------------------------------------------------------------------
F="$(fichas)"
ID="$(sed -n 's/^id=//p' "$F" 2>/dev/null)"
CRIADA="$(sed -n 's/^criada_utc=//p' "$F" 2>/dev/null)"; EXPIRA="$(sed -n 's/^expira_utc=//p' "$F" 2>/dev/null)"
if [ "$(echo "$F" | wc -l)" = 1 ] && [[ "$ID" =~ ^[0-9a-f]{24}$ ]] && [ "$F" = "$EVID/deriva-e2e-$ID.ficha" ] \
   && [ $(( $(date -u -d "$EXPIRA" +%s) - $(date -u -d "$CRIADA" +%s) )) = 1800 ] \
   && "$GREP_REAL" -qxF "commit=$COMMIT_T" "$F" && "$GREP_REAL" -qxF "referencia_sha256=$HASH_REF" "$F" \
   && "$GREP_REAL" -qE "^saida_sha256=[0-9a-f]{64}\$" "$F" && registro | "$GREP_REAL" -qE "resultado=nenhuma ficha=$ID\$" \
   && ! ls "$EVID"/*.tmp >/dev/null 2>&1 && "$GREP_REAL" -qxF "trava_efetiva=sim" "$F" \
   && "$GREP_REAL" -qF -- "--para-e2e: sem deriva, grava a ficha que o lançador do E2E exige" <<<"$SAIDA_E2E" \
   && "$GREP_REAL" -qF "o lançador do E2E (npm run test:e2e:homolog) exige e consome esta ficha" <<<"$SAIDA_E2E" \
   && [ "$("$GREP_REAL" -c "NÃO é trava efetiva" <<<"$SAIDA_E2E")" = 0 ]; then
  ok "--para-e2e com nenhuma: uma ficha (id, criada + 30 min, commit, referência, saída, trava_efetiva=sim), o mesmo id no registro e o aviso de que o lançador a exige (fatia 2)"
else nok "--para-e2e: ficha" "$F: $(cat "$F" 2>&1); registro: $(registro)"; fi
# Fatia 2: a ficha que o wrapper de verdade grava é aceita pelo módulo do lançador (scripts/ficha-e2e.mjs), com o mesmo
# commit e a mesma referência, e vira .usada. Prova que os formatos (datas, campos, linha do registro) batem.
MOD_FICHA="$(cygpath -m "$(dirname "$ORIGEM")/../ficha-e2e.mjs" 2>/dev/null || echo "$(dirname "$ORIGEM")/../ficha-e2e.mjs")"
REG_W="$(cygpath -m "$REGISTRO_CORRECOES" 2>/dev/null || echo "$REGISTRO_CORRECOES")"
SAIDA_NODE="$(node --input-type=module -e "
  import { pathToFileURL } from 'node:url';
  const { exigirFicha } = await import(pathToFileURL(process.argv[1]).href);
  const r = exigirFicha({ registro: process.argv[2], referenciaSha256: process.argv[3],
    git: { head: process.argv[4], origemMain: process.argv[4], limpo: true } });
  console.log('aceita ' + r.id);" "$MOD_FICHA" "$REG_W" "$HASH_REF" "$COMMIT_T" 2>&1)"
if [ "$SAIDA_NODE" = "aceita $ID" ] && [ -f "$EVID/deriva-e2e-$ID.ficha.usada" ] && [ -z "$(fichas)" ]; then
  ok "fatia 2: a ficha do wrapper é aceita pelo lançador (scripts/ficha-e2e.mjs) e vira .usada"
else nok "fatia 2: ficha do wrapper no lançador" "$SAIDA_NODE"; fi
limpar_evid; rodar "$S/mais.txt" homolog deriva --para-e2e
if [ $CODIGO = 10 ] && [ -z "$(fichas)" ]; then ok "--para-e2e com deriva: 10 e nenhuma ficha"
else nok "--para-e2e com deriva" "código $CODIGO; $(fichas)"; fi
limpar_evid; RC_FALSO=3 rodar "$S/igual.txt" homolog deriva --para-e2e
if [ $CODIGO = 3 ] && [ -z "$(fichas)" ]; then ok "--para-e2e com o psql falhando: código do psql e nenhuma ficha"
else nok "--para-e2e com psql falhando" "código $CODIGO; $(fichas)"; fi

# ---- T16: referência alterada não mascara deriva --------------------------------------------------------------------
printf '%s\n' "2b catalogo produtos anon SELECT=t rls=t" >> "$CONF/referencia-homolog.txt"
(cd "$CONF" && "$SHA_REAL" referencia-homolog.txt | sed 's/  / */' > SHA256SUMS)
espera_recusa "T16: referência + SHA256SUMS trocados só na árvore: 9 (árvore suja)" "a árvore não está limpa" homolog deriva
G add -A; G commit -q -m "referência aceitando a deriva, só local"
espera_recusa "T16: o mesmo num commit local fora do origin/main: 9 (HEAD ≠ origin/main)" "difere do origin/main" homolog deriva
G reset -q --hard origin/main

# ---- T18: erro na comparação nunca vira sucesso ---------------------------------------------------------------------
for falha in DIFF SHA GREP; do
  limpar_evid; : > "$LOG"
  SAIDA="$(cd "$TMP" && env "FALHA_$falha=1" SAIDA_FALSA="$S/igual.txt" PATH="$BIN:$PATH" bash "$REPO/scripts/banco/supabase-alvo.sh" homolog deriva --para-e2e 2>&1)"; CODIGO=$?
  if [ $CODIGO = 11 ] && "$GREP_REAL" -qF "erro na comparação: nada foi declarado" <<<"$SAIDA" && registro | "$GREP_REAL" -q " resultado=ERRO motivo=" \
     && ! registro | "$GREP_REAL" -qE "resultado=(nenhuma|DERIVA)" && [ -z "$(fichas)" ] && ! "$GREP_REAL" -qF "deriva: nenhuma" <<<"$SAIDA"; then
    ok "T18: $falha falhando: exatamente 11, registro ERRO, nada declarado, nenhuma ficha"
  else nok "T18: $falha" "código $CODIGO; $SAIDA; $(registro)"; fi
done

# ---- T19: travas de repositório -------------------------------------------------------------------------------------
G checkout -q -b outro
espera_recusa "T19: fora do ramo main: 9" "exige o ramo main (atual: outro)" homolog deriva
G checkout -q main; G branch -q -D outro
G checkout -q --detach
espera_recusa "T19: HEAD destacado: 9" "HEAD destacado" homolog deriva
G checkout -q main
G commit -q --allow-empty -m "local sem push"
espera_recusa "T19: HEAD ≠ origin/main: 9" "difere do origin/main" homolog deriva
G reset -q --hard origin/main
echo x > "$REPO/solto.txt"
espera_recusa "T19: arquivo não rastreado: 9" "a árvore não está limpa" homolog deriva
rm -f "$REPO/solto.txt"
echo "-- mudou" >> "$CONF/pos-aplicacao.sql"
espera_recusa "T19: arquivo modificado: 9" "a árvore não está limpa" homolog deriva
G checkout -- supabase/conferencia/pos-aplicacao.sql

# ---- T24 e T25: origin oficial e em dia -----------------------------------------------------------------------------
G remote set-url origin "https://github.com/outra-pessoa/Alfredsiteloja.git"
espera_recusa "T24: origin de outro repositório (fork): 9" "não é o repositório oficial" homolog deriva
G remote set-url origin "file://$ORIGEM_GIT"
espera_recusa "T24: origin como espelho file://: 9" "não é o repositório oficial" homolog deriva
G remote set-url origin "$ORIGEM_GIT"
G config "url.$TMP/outro.git.insteadOf" "$ORIGEM_GIT"
espera_recusa "T24: insteadOf redirecionando o origin: 9" "não é o repositório oficial" homolog deriva
G config --unset "url.$TMP/outro.git.insteadOf"
mv "$TMP/origem.git" "$TMP/origem-fora.git"
espera_recusa "T25: git fetch falha (origin inacessível): 9" "git fetch origin main falhou" homolog deriva
mv "$TMP/origem-fora.git" "$TMP/origem.git"
limpar_evid; : > "$LOG"
SAIDA="$(cd "$TMP" && LS_REMOTE_FALSO=1111111111111111111111111111111111111111 SAIDA_FALSA="$S/igual.txt" PATH="$BIN:$PATH" bash "$REPO/scripts/banco/supabase-alvo.sh" homolog deriva 2>&1)"; CODIGO=$?
if [ $CODIGO = 9 ] && "$GREP_REAL" -qF "não bate com o remoto" <<<"$SAIDA" && [ ! -s "$LOG" ]; then
  ok "T25: origin/main local diferente do remoto (ls-remote): 9, psql não chamado"
else nok "T25: ls-remote" "código $CODIGO; $SAIDA"; fi

# ---- controle final: tudo de volta, passa ---------------------------------------------------------------------------
espera_codigo "controle: depois de todos os casos, o estado limpo volta a dar 0" 0 nenhuma "$S/igual.txt" homolog deriva
if ! "$GREP_REAL" -qE '(^|[^[:alnum:]_])eval([^[:alnum:]_]|$)' <("$GREP_REAL" -v '^ *#' "$ORIGEM"); then ok "supabase-alvo.sh não usa eval"
else nok "supabase-alvo.sh usa eval"; fi
if "$GREP_REAL" -qx 'ORIGEM_OFICIAL=https://github.com/Alfredsan/Alfredsiteloja.git        # deriva: o origin tem de ser exatamente este' "$ORIGEM"; then
  ok "o wrapper de verdade fixa o origin oficial"
else nok "ORIGEM_OFICIAL do wrapper de verdade mudou"; fi

echo "1..$n"
[ $falhas = 0 ] && echo "# todos os $n passaram" || echo "# $falhas de $n FALHARAM"
exit $(( falhas > 0 ))
