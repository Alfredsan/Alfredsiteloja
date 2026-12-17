#!/usr/bin/env bash
# =====================================================================================================================
# Testes do scripts/banco-local/contar-data-internos.py (decisão [B] do Alfredo, 11/12, PR #99) com uma fixture
# SINTÉTICA gerada aqui, de forma determinística, e protegida pela lista fixa scripts/banco-local/
# data-internos-sinteticos.sha256 (lida do commit). Nenhum dado real; o arquivo do backup NÃO é lido.
# Casos:
#   1. a fixture gerada agora bate com a lista fixa do commit (sem mudança local na lista), e a lista tem 1 hash;
#   2. a saída é EXATAMENTE as 4 linhas schema.tabela|linhas esperadas mais o total (INSERT de várias tuplas, duas
#      instruções da mesma tabela somadas, COPY, aspas com parênteses, ponto e vírgula, "--", '' e quebra de linha
#      dentro de valores, um INSERT falso dentro de uma string, ON CONFLICT (...) que não conta, \restrict, setval);
#   3. NEGATIVO: nenhum valor da fixture (os canários) aparece na saída nem no erro; toda linha da saída é nome|número
#      ou o total;
#   4. só leitura: o hash e a data de modificação da fixture não mudam, e o script não cria arquivo nenhum (rodado numa
#      pasta vazia, que continua vazia); o código não tem escrita em arquivo, cópia nem rede;
#   5. sem --real, um arquivo fora da lista (a fixture com 1 byte trocado) é recusado sem imprimir nome nem contagem;
#   6. falha fechada (com --real, em cópias sintéticas): aspas não fechadas, COPY sem "\." e INSERT sem VALUES param
#      com saída 3, sem contagem e sem o canário no erro;
#   7. o .github/CODEOWNERS pede revisão do script, deste teste e da lista;
#   8. formato real não suportado (parecer de 11/12 ~09h; com --real, em cópias sintéticas): formato custom do pg_dump
#      (PGDMP), gzip, COPY com opções (CSV), DDL e um comando qualquer fora da lista fechada param com saída 3, sem
#      contagem, sem nome de tabela e sem o canário (nem o que estava no nome da tabela ou da instrução).
#   9. entrada padrão e zip (decisão do Alfredo, 15/12): "--real -" lê o pipe e dá a mesma saída do caso 2; "-" sem
#      --real é recusado; o contar-data-internos-zip.sh (com um 7z falso) só imprime a contagem se o 7-Zip E o contador
#      saírem com 0: com o 7z mandando o arquivo inteiro e saindo com 2, o contador sozinho daria a contagem, e o
#      invólucro para (é a prova da checagem do código de saída); corte no meio, entrada ausente ou repetida no zip
#      também param; o 7z não recebe -p; com o 7-Zip de verdade (se houver), um zip AES-256 sintético conta com a
#      senha certa e para com a errada; sem 7z no PATH para com mensagem clara, e CONTAR_7Z aponta o executável;
#      (17/12, parecer do ChatGPT) pasta com curinga, @ ou - no caminho achado para antes de extrair (também com o
#      7-Zip de verdade, pasta @lista), e o caminho repetido só por maiúsculas ou numa pasta mais funda também para;
#      (17/12) entrada que é pasta, arquivo vazio ou sem Folder/Size na lista para (também com o 7-Zip de verdade).
#  10. senha sem eco (17/12), com um stty falso e o caminho do terminal forçado: aviso, eco desligado e conferido antes
#      do 7-Zip, estado restaurado no fim, em falha (stty ou 7z) e com TERM; stty que falha ou eco que continua ligado:
#      para sem pedir a senha; o stty de verdade sem terminal falha fechado; sem terminal, nada muda.
# Uso (Git Bash; não precisa de Docker): scripts/banco-local/testar-contar-data-internos.sh   → TAP; 0 só se tudo passar.
#      --hashes: imprime a linha da lista a partir da fixture gerada agora (para revisar e versionar).
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.."
P=scripts/banco-local/contar-data-internos.py
LISTA=scripts/banco-local/data-internos-sinteticos.sha256
TMP="$(mktemp -d)"; trap 'rm -rf "${TMP:?}"' EXIT
exec </dev/null   # 17/12: o invólucro muda de caminho com a entrada num terminal; os testes nunca usam o terminal de quem roda
CANARIOS="canario-int-1@exemplo.invalid canario-int-2@exemplo.invalid CANARIOIDENT7Q CANARIOTOKEN7Q1 CANARIOTOKEN7Q2 CANARIOBUCKET7Q CANARIORESTRICT7Q 987654321 CANARIOMETA7Q CANARIOJWT7Q"
fixture() {  # $1 = arquivo: dump de dados sintético no formato do pg_dump (fim de linha LF, nada da máquina nem da hora)
  cat > "$1" <<'F'
--
-- PostgreSQL database dump (FIXTURE SINTÉTICA dos testes; nenhum dado real)
--

\restrict CANARIORESTRICT7Q

SET statement_timeout = 0;
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);

--
-- Data for Name: users; Type: TABLE DATA; Schema: auth; Owner: supabase_auth_admin
--

INSERT INTO "auth"."users" ("instance_id", "id", "email", "raw_user_meta_data") VALUES
	('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a1', 'canario-int-1@exemplo.invalid', '{"nome": "Ca(na)rio; -- x", "o''k": ")"}'),
	('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a2', 'canario-int-2@exemplo.invalid', 'linha1
linha2 ); INSERT INTO "auth"."falsa" ("x") VALUES (1); CANARIOMETA7Q'),
	('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a3', NULL, '''(''');

INSERT INTO "auth"."identities" ("id", "provider_id", "identity_data") VALUES
	('00000000-0000-0000-0000-0000000000b1', 'CANARIOIDENT7Q', '{}') ON CONFLICT ("id") DO NOTHING;

COPY auth.refresh_tokens (id, token, user_id) FROM stdin;
1	CANARIOTOKEN7Q1	00000000-0000-0000-0000-0000000000a1
2	CANARIOTOKEN7Q2	00000000-0000-0000-0000-0000000000a2
\.

INSERT INTO "storage"."buckets" ("id", "name", "public") VALUES ('fotos', 'CANARIOBUCKET7Q', true);
INSERT INTO "auth"."users" ("instance_id", "id", "email", "raw_user_meta_data") VALUES ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a4', NULL, 'CANARIOJWT7Q');

SELECT pg_catalog.setval('"auth"."refresh_tokens_id_seq"', 987654321, true);

\unrestrict CANARIORESTRICT7Q
F
}
if [ "${1:-}" = --hashes ]; then
  echo "# SHA-256 da fixture sintética do testar-contar-data-internos.sh; gerado com --hashes"
  fixture "$TMP/f.sql"; echo "$(sha256sum "$TMP/f.sql" | cut -c1-64) data-internos-base"; exit 0
fi
n=0; falhas=0
ok()  { n=$((n+1)); echo "ok $n - $1"; }
nok() { n=$((n+1)); falhas=$((falhas+1)); echo "not ok $n - $1"; [ -n "${2:-}" ] && sed 's/^/# /' <<<"$2" | tail -12; }
tem_canario() { local c; for c in $CANARIOS; do grep -qF "$c" <<<"$1" && return 0; done; return 1; }
py() {  # o Python do Windows não entende /tmp/... nem /c/... (MSYS_NO_PATHCONV=1): os caminhos vão no formato C:/...
  local a=() x; for x in "$@"; do case "$x" in /*) a+=("$(cygpath -m "$x")");; *) a+=("$x");; esac; done
  PYTHONUTF8=1 python -I "${a[@]}"
}
echo "TAP version 13"

# ---- caso 1: fixture protegida pela lista fixa do commit ------------------------------------------------------------
F="$TMP/fixture.sql"; fixture "$F"
ESPERADO="$(git show "HEAD:$LISTA" 2>/dev/null | tr -d '\r' | grep -v '^#')"
GERADO="$(sha256sum "$F" | cut -c1-64) data-internos-base"
[ -n "$ESPERADO" ] && [ "$ESPERADO" = "$GERADO" ] && git diff --quiet HEAD -- "$LISTA" \
  && ok "caso 1: a fixture gerada agora bate com a lista fixa do commit ($LISTA), sem mudança local" \
  || nok "caso 1: fixture diferente da lista do commit (revise com --hashes)" "$(diff <(echo "$ESPERADO") <(echo "$GERADO"))"
[ "$(git show "HEAD:$LISTA" 2>/dev/null | tr -d '\r' | grep -cE '^[0-9a-f]{64} [a-z0-9-]+$')" = 1 ] \
  && ok "caso 1: a lista fixa tem exatamente 1 hash" || nok "caso 1: a lista não tem exatamente 1 hash"

# ---- caso 2: contagem exata ------------------------------------------------------------------------------------------
H0="$(sha256sum "$F" | cut -c1-64)"; M0="$(stat -c %Y "$F")"
VAZIA="$TMP/vazia"; mkdir "$VAZIA"
SAIDA="$(cd "$VAZIA" && py "$OLDPWD/$P" "$F" 2>"$TMP/err.txt")"; COD=$?; ERR="$(cat "$TMP/err.txt")"
ESP="auth.identities|1
auth.refresh_tokens|2
auth.users|4
storage.buckets|1
total: 4 tabelas, 8 linhas; 4 instruções sem dados de tabela ignoradas (só nomes e contagens; nenhum valor)"
[ $COD = 0 ] && [ "$SAIDA" = "$ESP" ] && [ -z "$ERR" ] \
  && ok "caso 2: saída exata (INSERT com várias tuplas e somado, COPY, valores com parênteses, ;, --, '' e quebra de linha, INSERT falso numa string, ON CONFLICT, \\restrict e setval)" \
  || nok "caso 2: saída diferente (código $COD)" "$(diff <(echo "$ESP") <(echo "$SAIDA"); echo "$ERR")"

# ---- caso 3: nenhum valor sai ----------------------------------------------------------------------------------------
! tem_canario "$SAIDA$ERR" && ok "caso 3: nenhum canário da fixture aparece na saída nem no erro" || nok "caso 3: vazou valor" "$SAIDA$ERR"
! grep -vE '^[a-z_][a-z0-9_$]*\.[a-z_][a-z0-9_$]*\|[0-9]+$|^total: [0-9]+ tabelas, [0-9]+ linhas; [0-9]+ instruções sem dados de tabela ignoradas \(só nomes e contagens; nenhum valor\)$' <<<"$SAIDA" | grep -q . \
  && ok "caso 3: toda linha da saída é schema.tabela|número ou o total" || nok "caso 3: linha fora do formato" "$SAIDA"
! grep -qiE 'falsa|0000|fotos|search_path|refresh_tokens_id_seq|instance_id|email' <<<"$SAIDA" \
  && ok "caso 3: nem a tabela falsa de dentro da string, nem a sequência do setval, nem ids aparecem" || nok "caso 3: apareceu algo de dentro de valores" "$SAIDA"

# ---- caso 4: só leitura ----------------------------------------------------------------------------------------------
[ "$(sha256sum "$F" | cut -c1-64)" = "$H0" ] && [ "$(stat -c %Y "$F")" = "$M0" ] \
  && ok "caso 4: a fixture não mudou (hash e data de modificação)" || nok "caso 4: a fixture mudou"
[ -z "$(ls -A "$VAZIA")" ] && [ "$(ls -A "$TMP" | sort | tr '\n' ' ')" = "err.txt fixture.sql vazia " ] \
  && ok "caso 4: o script não criou arquivo nenhum (nem na pasta de trabalho, nem ao lado da fixture)" || nok "caso 4: criou arquivo" "$(ls -A "$VAZIA" "$TMP")"
! grep -nE "open\([^)]*['\"](w|a|x|r\+|wb|ab|xb)|shutil|copyfile|\.write\(|tempfile|socket|urllib|requests|psycopg" "$P" | grep -v 'sys.stderr.write' | grep -q . \
  && ok "caso 4: o código não abre arquivo para escrita nem copia, nem usa rede ou banco (só sys.stderr.write para o erro)" \
  || nok "caso 4: o código tem escrita, cópia ou rede" "$(grep -nE "open\(|shutil|\.write\(|tempfile|socket|urllib" "$P")"
grep -qE "open\(caminho, 'rb'\)" "$P" && [ "$(grep -cE 'open\(' "$P")" = 2 ] \
  && ok "caso 4: o arquivo só é aberto em 'rb' (2 aberturas: o hash e a contagem)" || nok "caso 4: aberturas inesperadas" "$(grep -n 'open(' "$P")"

# ---- caso 5: fora da lista, sem --real: recusa -----------------------------------------------------------------------
U="$TMP/umbyte.sql"; sed '0,/statement_timeout = 0/s//statement_timeout = 1/' "$F" > "$U"
[ "$(cmp -l "$F" "$U" | wc -l)" = 1 ] || nok "caso 5: a cópia alterada não difere em 1 byte"
SAIDA="$(py "$P" "$U" 2>&1)"; COD=$?
[ $COD = 2 ] && grep -q "recusado: o arquivo não é uma fixture sintética da lista fixa" <<<"$SAIDA" && ! grep -qE '\|[0-9]+$|auth\.' <<<"$SAIDA" \
  && ok "caso 5: arquivo fora da lista (1 byte trocado), sem --real: recusado sem nome nem contagem" || nok "caso 5 (código $COD)" "$SAIDA"
rm -f "$U"

# ---- caso 6: falha fechada -------------------------------------------------------------------------------------------
falha() {  # $1 = descrição, $2 = texto esperado, $3 = arquivo
  local s c; s="$(py "$P" --real "$3" 2>&1)"; c=$?
  [ $c = 3 ] && grep -q "PAROU: .*$2" <<<"$s" && ! grep -qE '\|[0-9]+$' <<<"$s" && ! tem_canario "$s" \
    && ok "caso 6: $1" || nok "caso 6: $1 (código $c)" "$s"
}
X="$TMP/x1.sql"; { cat "$F"; echo "INSERT INTO \"auth\".\"users\" (\"id\") VALUES ('CANARIOJWT7Q);"; } > "$X"
falha "aspas não fechadas até o fim: para, sem contagem e sem o valor no erro" "terminou no meio de uma instrução" "$X"
X="$TMP/x2.sql"; { cat "$F"; printf 'COPY auth.sessions (id) FROM stdin;\nCANARIOTOKEN7Q1\n'; } > "$X"
falha "COPY sem a linha \\. final: para" "terminou dentro de um COPY" "$X"
X="$TMP/x3.sql"; { cat "$F"; echo "INSERT INTO \"auth\".\"users\" SELECT 'CANARIOMETA7Q';"; } > "$X"
falha "INSERT sem VALUES: para (não sabe contar)" "INSERT sem VALUES" "$X"
X="$TMP/x4.sql"; { cat "$F"; printf '\xff\xfe CANARIOMETA7Q;\n'; } > "$X"
falha "texto que não é UTF-8: para" "não é UTF-8" "$X"

# ---- caso 8: formato não suportado ---------------------------------------------------------------------------------
falha8() {  # $1 = descrição, $2 = texto esperado, $3 = arquivo: para, sem contagem, sem nome de tabela, sem canário
  local s c; s="$(py "$P" --real "$3" 2>&1)"; c=$?
  [ $c = 3 ] && grep -q "PAROU: formato não suportado.*$2" <<<"$s" && ! grep -qE '\|[0-9]+$|auth\.|storage\.|total:' <<<"$s" \
    && ! tem_canario "$s" && ! grep -qiE 'canario|segredo7q' <<<"$s" \
    && ok "caso 8: $1" || nok "caso 8: $1 (código $c)" "$s"
}
X="$TMP/y1.dump"; { printf 'PGDMP\x01\x0e\x00'; cat "$F"; } > "$X"
falha8 "formato custom do pg_dump (PGDMP): para" "formato custom do pg_dump" "$X"
X="$TMP/y2.sql.gz"; gzip -c "$F" > "$X"
falha8 "arquivo comprimido (gzip): para" "comprimido" "$X"
X="$TMP/y3.sql"; { cat "$F"; printf 'COPY auth.segredo7q (id, token) FROM stdin WITH (FORMAT csv);\n1,CANARIOTOKEN7Q1\n\\.\n'; } > "$X"
falha8 "COPY com opções (CSV): para, sem o nome da tabela nem o valor" "instrução fora da lista fechada" "$X"
X="$TMP/y4.sql"; { cat "$F"; echo 'CREATE TABLE "auth"."segredo7q" ("CANARIOMETA7Q" text);'; } > "$X"
falha8 "DDL (CREATE TABLE): para, sem o nome nem a coluna" "instrução fora da lista fechada" "$X"
X="$TMP/y5.sql"; { cat "$F"; echo "UPDATE auth.users SET email = 'canario-int-1@exemplo.invalid';"; } > "$X"
falha8 "comando fora da lista (UPDATE): para, sem o valor" "instrução fora da lista fechada" "$X"
X="$TMP/y6.sql"; { cat "$F"; echo "SELECT 'CANARIOMETA7Q' AS segredo7q;"; } > "$X"
falha8 "SELECT que não é setval/set_config: para" "instrução fora da lista fechada" "$X"

# ---- caso 9: entrada padrão e zip -----------------------------------------------------------------------------------
W=scripts/banco-local/contar-data-internos-zip.sh
SAIDA="$(PYTHONUTF8=1 python -I "$P" --real - < "$F" 2>"$TMP/err9.txt")"; COD=$?; ERR="$(cat "$TMP/err9.txt")"; rm -f "$TMP/err9.txt"
[ $COD = 0 ] && [ "$SAIDA" = "$ESP" ] && [ -z "$ERR" ] && ! tem_canario "$SAIDA" \
  && ok "caso 9: --real - lê a entrada padrão e dá a mesma saída exata do caso 2" || nok "caso 9: --real - (código $COD)" "$(diff <(echo "$ESP") <(echo "$SAIDA"); echo "$ERR")"
SAIDA="$(PYTHONUTF8=1 python -I "$P" - < "$F" 2>&1)"; COD=$?
[ $COD = 2 ] && grep -q "recusado: a entrada padrão (-) só com --real" <<<"$SAIDA" && ! grep -qE '\|[0-9]+$|auth\.' <<<"$SAIDA" \
  && ok "caso 9: - sem --real é recusado, sem nome nem contagem" || nok "caso 9: - sem --real (código $COD)" "$SAIDA"
X="$TMP/x9.sql"; head -c 600 "$F" > "$X"
SAIDA="$(PYTHONUTF8=1 python -I "$P" --real - < "$X" 2>&1)"; COD=$?
[ $COD = 3 ] && ! grep -qE '\|[0-9]+$' <<<"$SAIDA" && ! tem_canario "$SAIDA" \
  && ok "caso 9: pela entrada padrão, arquivo cortado no meio de uma instrução para (saída 3, sem contagem)" || nok "caso 9: corte pela entrada padrão (código $COD)" "$SAIDA"
# 7z falso: "l" lista as entradas de FAKE_LISTA (uma por linha); "x -so" manda FAKE_ARQ e sai com FAKE_COD; registra os
# argumentos (sem conteúdo) em FAKE_ARGS para conferir que não houve -p.
Z9="$TMP/fake7z"; cat > "$Z9" <<'Z'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$FAKE_ARGS"; printf '%s\n' "$*" >> "$FAKE_ARGS.todos"   # .todos nunca é zerado
case "$1" in
  l) while IFS= read -r e; do
       [ -n "$e" ] || continue
       nome="${e%%|*}"; tipo=""; [ "$nome" != "$e" ] && tipo="${e#*|}"
       printf 'Path = %s\r\n' "$nome"
       case "$tipo" in   # como o 7-Zip de verdade lista (17/12): Folder = +/- e Size; o sufixo |X escolhe o caso
         D) printf 'Folder = +\r\nSize = 0\r\n';;      DS) printf 'Folder = +\r\nSize = 10\r\n';;
         0) printf 'Folder = -\r\nSize = 0\r\n';;      SEM) ;;
         *) printf 'Folder = -\r\nSize = 123\r\n';;
       esac
     done <<<"$FAKE_LISTA"; exit 0;;
  x) [ -n "${FAKE_DORME:-}" ] && sleep "$FAKE_DORME"; cat "$FAKE_ARQ"; exit "$FAKE_COD";;
esac
exit 9
Z
chmod +x "$Z9"
FA="$TMP/args9.txt"; : > "$FA"; ZIP9="$TMP/pacote.zip"; printf 'zip falso\n' > "$ZIP9"
zipf() {  # $1 = lista de entradas, $2 = arquivo mandado pelo x -so, $3 = código de saída do 7z falso, $4 = entrada pedida
  CONTAR_7Z="$Z9" FAKE_ARGS="$FA" FAKE_LISTA="$1" FAKE_ARQ="$2" FAKE_COD="$3" bash "$W" --real "$ZIP9" "$4"
}
SAIDA="$(zipf $'backup/roles.sql\nbackup/data-supabase-internos.sql' "$F" 0 data-supabase-internos.sql 2>"$TMP/err9.txt")"; COD=$?; ERR="$(cat "$TMP/err9.txt")"; rm -f "$TMP/err9.txt"
[ $COD = 0 ] && [ "$SAIDA" = "$ESP" ] && [ -z "$ERR" ] && grep -qx 'x -so -- .*pacote.zip backup/data-supabase-internos.sql' "$FA" \
  && ok "caso 9: invólucro com 7z que sai com 0: saída exata do caso 2, extraindo a entrada pelo nome completo achado na lista" \
  || nok "caso 9: invólucro com 7z ok (código $COD)" "$(diff <(echo "$ESP") <(echo "$SAIDA")); echo "$ERR"; cat "$FA")"
SOZINHO="$(PYTHONUTF8=1 python -I "$P" --real - < "$F" 2>/dev/null)"; CS=$?
SAIDA="$(zipf data-supabase-internos.sql "$F" 2 data-supabase-internos.sql 2>&1)"; COD=$?
[ $CS = 0 ] && [ "$SOZINHO" = "$ESP" ] && [ $COD = 4 ] && grep -q "PAROU: o 7-Zip terminou com código 2" <<<"$SAIDA" \
  && ! grep -qE '\|[0-9]+$|total:|auth\.' <<<"$SAIDA" \
  && ok "caso 9: 7z manda o arquivo inteiro e sai com 2 (o contador sozinho daria a contagem): o invólucro para, sem contagem, saída 4" \
  || nok "caso 9: checagem do código do 7z (contador sozinho $CS, invólucro $COD)" "$SAIDA"
X="$TMP/x9b.sql"; sed -n '1,/^SELECT pg_catalog.set_config/p' "$F" > "$X"
SOZINHO="$(PYTHONUTF8=1 python -I "$P" --real - < "$X" 2>/dev/null)"; CS=$?
SAIDA="$(zipf data-supabase-internos.sql "$X" 1 data-supabase-internos.sql 2>&1)"; COD=$?
[ $CS = 0 ] && [ $COD = 4 ] && ! grep -qE '\|[0-9]+$|total:' <<<"$SAIDA" \
  && ok "caso 9: leitura interrompida numa fronteira de instrução (o contador aceitaria) e 7z com 1: para, sem contagem" \
  || nok "caso 9: corte com 7z 1 (contador sozinho $CS, invólucro $COD)" "$SAIDA"
for caso in "0:" "2:a/data-supabase-internos.sql"$'\n'"b/data-supabase-internos.sql"; do
  k="${caso%%:*}"; lista="${caso#*:}"
  SAIDA="$(zipf "$lista" "$F" 0 data-supabase-internos.sql 2>&1)"; COD=$?
  [ $COD = 4 ] && grep -q "exatamente uma vez no zip (casaram $k)" <<<"$SAIDA" && ! grep -qE '\|[0-9]+$|total:|a/|b/' <<<"$SAIDA" \
    && ok "caso 9: entrada que casa $k vezes no zip: para antes de extrair, sem contagem e sem nomes da lista" || nok "caso 9: entrada $k vezes (código $COD)" "$SAIDA"
done
# Parecer do ChatGPT (17/12): o caminho ACHADO na lista (pela pasta, quando se pede só o nome do arquivo) vai literal ao
# 7-Zip; pasta com curinga ou que começa com @ ou - não pode chegar lá. O 7z falso nem é chamado com "x".
for pasta in 'b*k' 'pasta?' '[a]' '@lista' '-r' 'x/@y'; do
  : > "$FA"
  SAIDA="$(zipf "$pasta/data-supabase-internos.sql" "$F" 0 data-supabase-internos.sql 2>&1)"; COD=$?
  [ $COD = 4 ] && grep -q "PAROU: o caminho achado no zip tem curinga" <<<"$SAIDA" && ! grep -q '^x ' "$FA" \
    && ! grep -qE '\|[0-9]+$|total:' <<<"$SAIDA" && ! grep -qF -- "$pasta" <<<"$SAIDA" \
    && ok "caso 9: pasta '$pasta' no caminho achado: para antes de extrair, sem contagem e sem o nome" \
    || nok "caso 9: pasta '$pasta' no caminho achado (código $COD)" "$SAIDA"$'\n'"$(cat "$FA")"
done
# A unicidade vale para o caminho LITERAL usado na extração: o 7-Zip no Windows não diferencia maiúsculas e um nome com
# pasta pode casar também numa pasta mais funda. A primeira checagem acha 1; a segunda conta 2 e para.
for lista in "backup/data-supabase-internos.sql"$'\n'"BACKUP/Data-Supabase-Internos.sql" \
             "backup/data-supabase-internos.sql"$'\n'"x/backup/data-supabase-internos.sql"; do
  : > "$FA"
  SAIDA="$(zipf "$lista" "$F" 0 backup/data-supabase-internos.sql 2>&1)"; COD=$?
  [ $COD = 4 ] && grep -q "o caminho achado precisa ser único no zip" <<<"$SAIDA" && grep -q "(casaram 2)" <<<"$SAIDA" \
    && ! grep -q '^x ' "$FA" && ! grep -qE '\|[0-9]+$|total:|backup' <<<"$SAIDA" \
    && ok "caso 9: caminho literal repetido para o 7-Zip ($(sed -n 2p <<<"$lista" | cut -d/ -f1)/...): para antes de extrair" \
    || nok "caso 9: unicidade do caminho literal (código $COD)" "$SAIDA"$'\n'"$(cat "$FA")"
done
# 17/12 (decisão do Alfredo): o caminho achado precisa ser ARQUIVO e ter tamanho maior que zero, pelo listing do 7-Zip.
for tipo in 'D:pasta' 'DS:pasta com tamanho' '0:arquivo vazio' 'SEM:sem Folder e Size na lista'; do
  t="${tipo%%:*}"; : > "$FA"
  SAIDA="$(zipf "data-supabase-internos.sql|$t" "$F" 0 data-supabase-internos.sql 2>&1)"; COD=$?
  [ $COD = 4 ] && grep -q "PAROU: o caminho achado no zip não é um arquivo com tamanho maior que zero" <<<"$SAIDA" \
    && ! grep -q '^x ' "$FA" && ! grep -qE '\|[0-9]+$|total:' <<<"$SAIDA" \
    && ok "caso 9: entrada que é ${tipo#*:}: para antes de extrair, sem contagem" \
    || nok "caso 9: entrada que é ${tipo#*:} (código $COD)" "$SAIDA"$'\n'"$(cat "$FA")"
done
: > "$FA"

# ---- caso 10: senha sem eco (decisão do Alfredo, 17/12) --------------------------------------------------------------
# Sem terminal de verdade aqui: CONTAR_TESTE_TERMINAL força o caminho do terminal e CONTAR_STTY põe um stty falso que
# registra as chamadas em FAKE_STTY_LOG. FAKE_STTY_MODO: ok | falha-g | falha-echo | eco-continua.
S10="$TMP/fakestty"; cat > "$S10" <<'Z'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$FAKE_STTY_LOG"
case "$1" in
  -g) [ "$FAKE_STTY_MODO" = falha-g ] && exit 1; echo estado-salvo-7q; exit 0;;
  -echo) [ "$FAKE_STTY_MODO" = falha-echo ] && exit 1; exit 0;;
  -a) [ "$FAKE_STTY_MODO" = eco-continua ] && echo 'speed 38400 baud; line = 0; echo echoe' || echo 'speed 38400 baud; line = 0; -echo echoe'; exit 0;;
  estado-salvo-7q) exit 0;;
esac
exit 9
Z
chmod +x "$S10"; SL="$TMP/stty.log"
term() {  # $1 = modo do stty falso, $2 = código do 7z falso; o resto vai para o ambiente
  : > "$SL"; : > "$FA"
  CONTAR_TESTE_TERMINAL=1 CONTAR_STTY="$S10" FAKE_STTY_LOG="$SL" FAKE_STTY_MODO="$1" \
    CONTAR_7Z="$Z9" FAKE_ARGS="$FA" FAKE_LISTA=data-supabase-internos.sql FAKE_ARQ="$F" FAKE_COD="$2" \
    bash "$W" --real "$ZIP9" data-supabase-internos.sql
}
SAIDA="$(term ok 0 2>"$TMP/err10.txt")"; COD=$?; ERR="$(cat "$TMP/err10.txt")"
[ $COD = 0 ] && [ "$SAIDA" = "$ESP" ] && [ "$(tr '\n' ' ' < "$SL")" = "-g -echo -a estado-salvo-7q " ] \
  && grep -q "digite a senha do zip e Enter; ela não aparece na tela" <<<"$ERR" && grep -q '^x ' "$FA" \
  && ok "caso 10: terminal: aviso próprio no stderr, eco desligado e conferido antes do 7-Zip, estado restaurado no fim; contagem exata" \
  || nok "caso 10: terminal ok (código $COD)" "$(cat "$SL"; echo "$ERR")"
for caso in "falha-g:não deu para ler o estado do terminal:-g " "falha-echo:não deu para desligar o eco:-g -echo estado-salvo-7q " "eco-continua:o eco do terminal continua ligado:-g -echo -a estado-salvo-7q "; do
  modo="${caso%%:*}"; r="${caso#*:}"; msg="${r%%:*}"; seq="${r#*:}"
  SAIDA="$(term "$modo" 0 2>&1)"; COD=$?
  [ $COD = 4 ] && grep -q "PAROU: $msg" <<<"$SAIDA" && ! grep -q '^x ' "$FA" && ! grep -q 'digite a senha' <<<"$SAIDA" \
    && ! grep -qE '\|[0-9]+$|total:' <<<"$SAIDA" && [ "$(tr '\n' ' ' < "$SL")" = "$seq" ] \
    && ok "caso 10: stty $modo: para SEM pedir a senha (7-Zip não extrai), e o estado volta quando foi salvo" \
    || nok "caso 10: stty $modo (código $COD)" "$SAIDA"$'\n'"$(cat "$SL")"
done
SAIDA="$(term ok 2 2>&1)"; COD=$?
[ $COD = 4 ] && grep -q "PAROU: o 7-Zip terminou com código 2" <<<"$SAIDA" && [ "$(tail -n 1 "$SL")" = estado-salvo-7q ] \
  && ok "caso 10: senha errada (7z com 2) num terminal: para e o estado do terminal volta" || nok "caso 10: falha com terminal (código $COD)" "$SAIDA"$'\n'"$(cat "$SL")"
: > "$SL"; : > "$FA"
( CONTAR_TESTE_TERMINAL=1 CONTAR_STTY="$S10" FAKE_STTY_LOG="$SL" FAKE_STTY_MODO=ok CONTAR_7Z="$Z9" FAKE_ARGS="$FA" \
  FAKE_LISTA=data-supabase-internos.sql FAKE_ARQ="$F" FAKE_COD=0 FAKE_DORME=3 \
  exec bash "$W" --real "$ZIP9" data-supabase-internos.sql >"$TMP/out10.txt" 2>&1 ) &
PID=$!; for _ in $(seq 1 50); do grep -q '^x ' "$FA" 2>/dev/null && break; sleep 0.1; done; kill -TERM "$PID" 2>/dev/null; wait "$PID"; COD=$?
[ $COD = 143 ] && [ "$(tail -n 1 "$SL")" = estado-salvo-7q ] && ! grep -qE '\|[0-9]+$|total:' "$TMP/out10.txt" \
  && ok "caso 10: TERM durante a leitura: sai com 143, sem contagem, e o estado do terminal volta" \
  || nok "caso 10: TERM (código $COD)" "$(cat "$SL" "$TMP/out10.txt")"
SAIDA="$(printf 'x\n' | CONTAR_TESTE_TERMINAL=1 CONTAR_7Z="$Z9" FAKE_ARGS="$FA" FAKE_LISTA=data-supabase-internos.sql FAKE_ARQ="$F" FAKE_COD=0 bash "$W" --real "$ZIP9" data-supabase-internos.sql 2>&1)"; COD=$?
[ $COD = 4 ] && grep -q "PAROU: não deu para ler o estado do terminal" <<<"$SAIDA" && ! grep -qE '\|[0-9]+$|total:' <<<"$SAIDA" \
  && ok "caso 10: stty DE VERDADE com a entrada num pipe (caminho do terminal forçado): falha fechada, sem pedir a senha" \
  || nok "caso 10: stty de verdade sem terminal (código $COD)" "$SAIDA"
: > "$SL"
SAIDA="$(CONTAR_STTY="$S10" FAKE_STTY_LOG="$SL" FAKE_STTY_MODO=ok CONTAR_7Z="$Z9" FAKE_ARGS="$FA" FAKE_LISTA=data-supabase-internos.sql FAKE_ARQ="$F" FAKE_COD=0 bash "$W" --real "$ZIP9" data-supabase-internos.sql 2>"$TMP/err10.txt" </dev/null)"; COD=$?
[ $COD = 0 ] && [ "$SAIDA" = "$ESP" ] && [ ! -s "$SL" ] && ! grep -q 'digite a senha' "$TMP/err10.txt" \
  && ok "caso 10: sem terminal (entrada que não é tty): nada muda, o stty nem é chamado" || nok "caso 10: sem terminal (código $COD)" "$(cat "$SL" "$TMP/err10.txt")"
rm -f "$S10" "$SL" "$TMP/err10.txt" "$TMP/out10.txt"; : > "$FA"
[ -s "$FA.todos" ] && grep -q '^x ' "$FA.todos" && ! grep -qE '(^| )-p' "$FA.todos" && ! grep -nE '(^|[^a-z])-p|PASS|senha=' "$W" | grep -v '^[0-9]*:#' | grep -q . \
  && ok "caso 9: o 7z nunca recebe -p em nenhuma chamada do caso 9 (a senha é lida pelo próprio 7-Zip)" || nok "caso 9: apareceu -p ou senha" "$(cat "$FA.todos")"
! sed -E 's/<[a-z-]+>//g' "$W" | grep -nE '>[^&]' | grep -vE '^[0-9]+:#|>/dev/null|>&2' | grep -q . && ! grep -qE 'tee|mktemp|cp |mv ' "$W" \
  && ok "caso 9: o invólucro não grava arquivo (só >&2 e /dev/null)" || nok "caso 9: o invólucro grava algo" "$(grep -nE '>' "$W")"
if command -v 7z >/dev/null 2>&1; then
  R="$TMP/r9"; mkdir "$R"; cp "$F" "$R/data-supabase-internos.sql"
  (cd "$R" && 7z a -tzip -psenha-sintetica-9 -mem=AES256 pacote-real.zip data-supabase-internos.sql >/dev/null 2>&1)
  SAIDA="$(printf 'senha-sintetica-9\n' | bash "$W" --real "$R/pacote-real.zip" data-supabase-internos.sql 2>/dev/null)"; COD=$?
  [ $COD = 0 ] && [ "$SAIDA" = "$ESP" ] && ok "caso 9: 7-Zip de verdade, zip AES-256 sintético, senha certa: saída exata" \
    || nok "caso 9: 7-Zip de verdade, senha certa (código $COD)" "$SAIDA"
  SAIDA="$(printf 'errada\n' | bash "$W" --real "$R/pacote-real.zip" data-supabase-internos.sql 2>&1)"; COD=$?
  [ $COD = 4 ] && grep -q "PAROU: o 7-Zip terminou com código" <<<"$SAIDA" && ! grep -qE '\|[0-9]+$|total:' <<<"$SAIDA" && ! tem_canario "$SAIDA" \
    && ok "caso 9: 7-Zip de verdade, senha errada: para, sem contagem" || nok "caso 9: 7-Zip de verdade, senha errada (código $COD)" "$SAIDA"
  R2="$TMP/r9b"; mkdir -p "$R2/@lista"; cp "$F" "$R2/@lista/data-supabase-internos.sql"
  (cd "$R2" && 7z a -tzip -psenha-sintetica-9 -mem=AES256 pacote-arroba.zip -- @lista/data-supabase-internos.sql >/dev/null 2>&1)
  SAIDA="$(printf 'senha-sintetica-9\n' | bash "$W" --real "$R2/pacote-arroba.zip" data-supabase-internos.sql 2>&1)"; COD=$?
  [ -f "$R2/pacote-arroba.zip" ] && [ $COD = 4 ] && grep -q "PAROU: o caminho achado no zip tem curinga" <<<"$SAIDA" && ! grep -qE '\|[0-9]+$|total:|@lista' <<<"$SAIDA" \
    && ok "caso 9: 7-Zip de verdade, entrada dentro da pasta @lista: para antes de pedir a senha" \
    || nok "caso 9: 7-Zip de verdade, pasta @lista (código $COD)" "$SAIDA"
  R3="$TMP/r9c"; mkdir -p "$R3/pasta/data-supabase-internos.sql"; printf 'x\n' > "$R3/pasta/data-supabase-internos.sql/x.txt"
  (cd "$R3/pasta" && 7z a -tzip -psenha-sintetica-9 -mem=AES256 ../so-pasta.zip data-supabase-internos.sql >/dev/null 2>&1)
  mkdir "$R3/vazio"; : > "$R3/vazio/data-supabase-internos.sql"
  (cd "$R3/vazio" && 7z a -tzip -psenha-sintetica-9 -mem=AES256 ../vazio.zip data-supabase-internos.sql >/dev/null 2>&1)
  for z in so-pasta vazio; do
    SAIDA="$(printf 'senha-sintetica-9\n' | bash "$W" --real "$R3/$z.zip" data-supabase-internos.sql 2>&1)"; COD=$?
    [ -f "$R3/$z.zip" ] && [ $COD = 4 ] && grep -q "PAROU: o caminho achado no zip não é um arquivo com tamanho maior que zero" <<<"$SAIDA" \
      && ! grep -qE '\|[0-9]+$|total:' <<<"$SAIDA" \
      && ok "caso 9: 7-Zip de verdade, entrada que é $z: para antes de pedir a senha, sem contagem" \
      || nok "caso 9: 7-Zip de verdade, $z (código $COD)" "$SAIDA"
  done
  rm -rf "$R" "$R2" "$R3"
else
  ok "caso 9: 7-Zip de verdade # SKIP sem 7z nesta máquina"
fi
PSEM="$(printf '%s' "$PATH" | tr ':' '\n' | while IFS= read -r d; do [ -e "$d/7z" ] || [ -e "$d/7z.exe" ] || printf '%s:' "$d"; done)"; PSEM="${PSEM%:}"
SAIDA="$(PATH="$PSEM" "$(command -v bash)" "$W" --real "$ZIP9" data-supabase-internos.sql 2>&1)"; COD=$?
[ $COD = 2 ] && grep -q "PAROU: 7-Zip (7z) não está no PATH; instale o 7-Zip ou aponte o executável em CONTAR_7Z" <<<"$SAIDA" && ! grep -qE '\|[0-9]+$|total:' <<<"$SAIDA" \
  && ok "caso 9: sem 7z no PATH (e sem CONTAR_7Z): para com mensagem clara, saída 2, sem contagem" || nok "caso 9: sem 7z no PATH (código $COD)" "$SAIDA"
SAIDA="$(CONTAR_7Z="$TMP/nao-existe/7z.exe" bash "$W" --real "$ZIP9" data-supabase-internos.sql 2>&1)"; COD=$?
[ $COD = 2 ] && grep -q "PAROU: CONTAR_7Z não aponta um executável que exista" <<<"$SAIDA" \
  && ok "caso 9: CONTAR_7Z apontando um caminho que não existe: para, saída 2" || nok "caso 9: CONTAR_7Z inexistente (código $COD)" "$SAIDA"
SAIDA="$(PATH="$PSEM" CONTAR_7Z="$Z9" FAKE_ARGS="$FA" FAKE_LISTA=data-supabase-internos.sql FAKE_ARQ="$F" FAKE_COD=0 "$(command -v bash)" "$W" --real "$ZIP9" data-supabase-internos.sql 2>/dev/null)"; COD=$?
[ $COD = 0 ] && [ "$SAIDA" = "$ESP" ] \
  && ok "caso 9: sem 7z no PATH, com CONTAR_7Z apontando o executável: conta normalmente" || nok "caso 9: CONTAR_7Z com o executável (código $COD)" "$SAIDA"
rm -f "$X" "$Z9" "$FA" "$ZIP9" "$TMP/x9.sql"

# ---- caso 7: CODEOWNERS ----------------------------------------------------------------------------------------------
for f in "$P" scripts/banco-local/testar-contar-data-internos.sh "$LISTA" scripts/banco-local/contar-data-internos-zip.sh; do
  g="/${f#./}"; grep -qE "^${g//./\\.} " .github/CODEOWNERS && ok "caso 7: $g no .github/CODEOWNERS" || nok "caso 7: falta $g no .github/CODEOWNERS"
done

echo "1..$n"
[ $falhas = 0 ] && echo "# todos os $n passaram" || echo "# $falhas de $n falharam"
[ $falhas = 0 ]
