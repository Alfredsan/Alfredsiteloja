#!/usr/bin/env bash
# =====================================================================================================================
# Testes SINTÉTICOS da comparação de esquema (PR 0 da regularização, DRIFT-HOM-01; 18/12). Sem banco, sem rede, sem
# Docker: só fixtures inventadas aqui (ref, host, IPs e textos falsos). Nenhum dado real.
# Casos:
#   1. mascara(): esconde URL, senha, host *.supabase.co/.com (direto e pooler), postgres.<ref>, a ref (literal da URL e
#      qualquer sequência de 20 minúsculas) e IPv4/IPv6; NÃO esconde um horário (12:34:56) nem nomes comuns;
#   2. URL fora do formato postgres[ql]://...@... para ANTES de qualquer coisa (antes do Docker), com saída 3 e sem
#      imprimir o valor;
#   3. comparar-esquema.py: catálogos iguais = saída 0 e "Total de diferenças: 0"; com objeto só de um lado, RLS
#      desligada, código diferente (md5) e privilégio padrão ausente = saída 1, cada um na seção certa, e o md5 nunca
#      aparece na saída;
#   4. comparar-migrations.py: histórico igual aos arquivos = IGUAL e saída 0; versão com grant a mais para anon e nome
#      trocado = DIFERENTE, NOME DIFERENTE e o item listado na equivalência; versão sem arquivo = SEM ARQUIVO; o texto
#      entre aspas dos statements (canário) nunca aparece na saída;
#   5. travas estáticas da parte da homologação: guarda "show default_transaction_read_only" que exige "on", psqlrc com
#      SET por sessão (o pooler não repassa PGOPTIONS), homolog() sem -X (senão o psqlrc não roda), transações
#      "begin transaction read only", URL só por "-e HOMOLOG_DB_URL" (nunca na linha de comando), nada de .env.
# Uso: bash scripts/banco-local/testar-comparar-esquema.sh   (saída 0 = todos passaram)
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.."
AQUI="scripts/banco-local"
ALVO="$AQUI/comparar-esquema-onda.sh"
PY="${PYTHON:-python}"
TMP="$(mktemp -d)"; TMP_W="$(cygpath -m "$TMP" 2>/dev/null || echo "$TMP")"
trap '[ -n "${MANTER:-}" ] && echo "pasta mantida (MANTER): $TMP_W" || rm -rf "${TMP:?}"' EXIT
ok=0; falhou=0
passa() { ok=$((ok+1)); echo "ok   - $*"; }
falha() { falhou=$((falhou+1)); echo "FALHA - $*"; }
checa() { if eval "$2"; then passa "$1"; else falha "$1"; fi; }

REF_FALSA="abcdefghijklmnopqrst"           # 20 minúsculas, inventada
OUTRA_REF="zyxwvutsrqponmlkjihg"
URL_FALSA="postgresql://postgres.${REF_FALSA}:senha-falsa-123@aws-0-xx-falsa-1.pooler.supabase.com:5432/postgres"

# ---- 1. mascara() ----------------------------------------------------------------------------------------------------
eval "$(sed -n '/^mascara() {/,/^}/p' "$ALVO")"
cat > "$TMP/erros.txt" <<EOF
psql: error: connection to server at "db.${REF_FALSA}.supabase.co" (2001:db8:85a3:0:0:8a2e:370:7334), port 6543 failed: Network is unreachable
FATAL: password authentication failed for user "postgres.${REF_FALSA}"
connection to server at "aws-0-xx-falsa-1.pooler.supabase.com" (198.51.100.23), port 5432 failed
FATAL: Tenant or user not found: ${OUTRA_REF}
erro ao usar ${URL_FALSA} com password=senha-falsa-123
aviso: ${REF_FALSA} sozinha
ERROR: relation catalogo.cupons does not exist at 12:34:56
EOF
HOMOLOG_DB_URL="$URL_FALSA" mascara < "$TMP/erros.txt" > "$TMP/mascarado.txt"
for segredo in "$REF_FALSA" "$OUTRA_REF" "senha-falsa-123" "pooler.supabase.com" "supabase.co" "2001:db8:85a3" "198.51.100.23" "postgresql://"; do
  checa "1. mascara esconde '${segredo:0:6}…'" "! grep -qF -- '$segredo' '$TMP/mascarado.txt'"
done
checa "1. mascara mantém o horário 12:34:56" "grep -qF '12:34:56' '$TMP/mascarado.txt'"
checa "1. mascara mantém nomes comuns (catalogo.cupons)" "grep -qF 'catalogo.cupons' '$TMP/mascarado.txt'"
checa "1. mascara mantém o número de linhas" "[ \$(wc -l < '$TMP/mascarado.txt') -eq \$(wc -l < '$TMP/erros.txt') ]"
HOMOLOG_DB_URL="" mascara < "$TMP/erros.txt" > "$TMP/mascarado2.txt"
checa "1. mascara sem a variável ainda esconde a ref (padrão de 20 minúsculas)" "! grep -qF '$REF_FALSA' '$TMP/mascarado2.txt'"

# ---- 2. URL fora do formato para antes de tudo -----------------------------------------------------------------------
VALOR="so-uma-senha-sem-arroba"
saida="$(HOMOLOG_DB_URL="$VALOR" PATH="/usr/bin:/bin" bash "$ALVO" 2>&1)"; cod=$?
checa "2. URL fora do formato: saída 3" "[ $cod -eq 3 ]"
checa "2. URL fora do formato: para antes do Docker" "! grep -q 'Docker' <<<\"\$saida\""
checa "2. URL fora do formato: valor não impresso" "! grep -qF '$VALOR' <<<\"\$saida\""

# ---- 3. comparar-esquema.py ------------------------------------------------------------------------------------------
MD5A="0123456789abcdef0123456789abcdef"; MD5B="fedcba9876543210fedcba9876543210"
{ printf 'guarda\ttransacao\tread_only\ton\n'
  printf 'relacao\tcatalogo.lojas\trls\ttrue\n'
  printf 'relacao\tcatalogo.lojas\tdono\tpostgres\n'
  printf 'funcao\tcatalogo.fn_x(uuid)\tcorpo_md5\t%s\n' "$MD5A"
  printf 'privilegio_padrao\tpostgres / public / r\tanon:SELECT\tt\n'
  printf 'grant_tabela\tcatalogo.lojas\tanon:SELECT\tfalse\n'
  printf 'politica\tcatalogo.lojas.p1\tcomando\tSELECT\n'; } > "$TMP/l.tsv"
cp "$TMP/l.tsv" "$TMP/h-igual.tsv"
"$PY" -I "$AQUI/comparar-esquema.py" "$TMP_W/l.tsv" "$TMP_W/h-igual.tsv" > "$TMP/c1.txt"; cod=$?
checa "3. catálogos iguais: saída 0" "[ $cod -eq 0 ]"
checa "3. catálogos iguais: total 0" "grep -q 'Total de diferenças: 0' '$TMP/c1.txt'"
{ printf 'guarda\ttransacao\tread_only\ton\n'
  printf 'relacao\tcatalogo.lojas\trls\tfalse\n'
  printf 'relacao\tcatalogo.lojas\tdono\tpostgres\n'
  printf 'funcao\tcatalogo.fn_x(uuid)\tcorpo_md5\t%s\n' "$MD5B"
  printf 'privilegio_padrao\tpostgres / public / r\tmanter\tt\n'
  printf 'grant_tabela\tcatalogo.lojas\tanon:SELECT\tfalse\n'
  printf 'politica\tcatalogo.lojas.p2\tcomando\tSELECT\n'; } > "$TMP/h-dif.tsv"
"$PY" -I "$AQUI/comparar-esquema.py" "$TMP_W/l.tsv" "$TMP_W/h-dif.tsv" > "$TMP/c2.txt"; cod=$?
checa "3. com diferenças: saída 1" "[ $cod -eq 1 ]"
checa "3. política só local e só na homologação, por nome" "grep -q 'catalogo.lojas.p1' '$TMP/c2.txt' && grep -q 'catalogo.lojas.p2' '$TMP/c2.txt'"
checa "3. RLS desligada aparece com os dois valores" "grep -q 'catalogo.lojas: rls local=true homolog=false' '$TMP/c2.txt'"
checa "3. código diferente sai só como 'difere'" "grep -q 'catalogo.fn_x(uuid): corpo difere' '$TMP/c2.txt'"
checa "3. md5 nunca aparece na saída" "! grep -qE '$MD5A|$MD5B' '$TMP/c2.txt'"
checa "3. privilégio padrão ausente na homologação aparece" "grep -q 'anon:SELECT: local=t homolog=(ausente)' '$TMP/c2.txt'"

# ---- 4. comparar-migrations.py ---------------------------------------------------------------------------------------
CANARIO="canario-texto-nao-pode-sair"
mkdir -p "$TMP/main" "$TMP/onda"
cat > "$TMP/main/20990101000001_base.sql" <<EOF
-- comentário que não conta
create table catalogo.t (id int, nota text default '$CANARIO');
grant select on table catalogo.t to authenticated;
EOF
cat > "$TMP/onda/20990101000002_ponte.sql" <<EOF
create or replace function public.f(p uuid) returns int language sql as \$\$ select 1 \$\$;
revoke all on function public.f(uuid) from public, anon;
grant execute on function public.f(uuid) to service_role;
EOF
cp "$TMP/main/20990101000001_base.sql" "$TMP/onda/"
cat > "$TMP/onda/20990101000003_detalhe.sql" <<'EOF'
select 1;
EOF
b64() { printf '%s' "$1" | base64 | tr -d '\n'; }
hist() { # versao nome ordem statement
  printf '%s\t%s\t%s\t%s\n' "$1" "$2" "$3" "$(b64 "$4")"; }
{ hist 20990101000001 base 1 "create table catalogo.t (id int, nota text default '$CANARIO')"
  hist 20990101000001 base 2 "grant select on table catalogo.t to authenticated"
  hist 20990101000002 ponte 1 'create or replace function public.f(p uuid) returns int language sql as $$ select 1 $$'
  hist 20990101000002 ponte 2 "revoke all on function public.f(uuid) from public, anon"
  hist 20990101000002 ponte 3 "grant execute on function public.f(uuid) to service_role"
  hist 20990101000003 ponte 1 "$(cat "$TMP/onda/20990101000002_ponte.sql")"; } > "$TMP/hist-igual.tsv"
"$PY" -I "$AQUI/comparar-migrations.py" "$TMP_W/hist-igual.tsv" "$TMP_W/main" "$TMP_W/onda" 20990101000003 20990101000002 > "$TMP/m1.txt"; cod=$?
checa "4. base e ponte iguais aos arquivos" "grep -q '20990101000001 base (2 statements): main: conteúdo IGUAL' '$TMP/m1.txt' && grep -q '20990101000002 ponte (3 statements): onda1-dados: conteúdo IGUAL' '$TMP/m1.txt'"
checa "4. versão detalhada com nome e conteúdo diferentes do arquivo" "grep -q '20990101000003 ponte (1 statements): onda1-dados: conteúdo DIFERENTE, NOME DIFERENTE' '$TMP/m1.txt'"
checa "4. equivalência IGUAL contra o arquivo e o registro" "[ \$(grep -c 'texto normalizado IGUAL; 3 itens' '$TMP/m1.txt') -eq 2 ]"
checa "4. canário (texto entre aspas) não aparece" "! grep -qF '$CANARIO' '$TMP/m1.txt'"
{ grep -v '^20990101000003' "$TMP/hist-igual.tsv"
  hist 20990101000003 ponte 1 "$(cat "$TMP/onda/20990101000002_ponte.sql"; echo 'grant execute on function public.f(uuid) to anon;')"
  hist 20990101000009 orfa 1 "select '$CANARIO'"; } > "$TMP/hist-dif.tsv"
"$PY" -I "$AQUI/comparar-migrations.py" "$TMP_W/hist-dif.tsv" "$TMP_W/main" "$TMP_W/onda" 20990101000003 20990101000002 > "$TMP/m2.txt"; cod=$?
checa "4. com diferença: saída 1" "[ $cod -eq 1 ]"
checa "4. equivalência DIFERENTE lista o grant a mais para anon" "grep -q 'texto normalizado DIFERENTE' '$TMP/m2.txt' && grep -q 'só na 20990101000003: grant execute em public.f to anon' '$TMP/m2.txt'"
checa "4. versão sem arquivo = SEM ARQUIVO" "grep -q '20990101000009 orfa (1 statements): SEM ARQUIVO' '$TMP/m2.txt'"
checa "4. canário não aparece (nem na forma da versão detalhada)" "! grep -qF '$CANARIO' '$TMP/m2.txt'"

# ---- 5. travas estáticas da parte da homologação ---------------------------------------------------------------------
corpo="$(sed -n '/^homolog() {/,/^}/p' "$ALVO")"
checa "5. guarda lê default_transaction_read_only" "grep -q 'show default_transaction_read_only' '$ALVO'"
checa "5. guarda exige 'on' antes de ler" "grep -qF '[ \"\$g\" = \"on\" ] || falha' '$ALVO'"
checa "5. psqlrc com SET default_transaction_read_only = on" "grep -qF \"'set default_transaction_read_only = on;'\" '$ALVO'"
checa "5. homolog() usa o psqlrc" "grep -q 'PSQLRC=/m/psqlrc-somente-leitura' <<<\"\$corpo\""
checa "5. homolog() sem -X (o psqlrc precisa rodar)" "! grep -qE 'psql[^|]*[[:space:]]-X' <<<\"\$corpo\""
checa "5. URL só pelo ambiente (-e HOMOLOG_DB_URL), nunca expandida na linha do docker" "grep -q -- '-e HOMOLOG_DB_URL ' <<<\"\$corpo\" && ! grep -q -- '-e HOMOLOG_DB_URL=' '$ALVO'"
checa "5. toda consulta por stdin abre transação READ ONLY" "[ \$(grep -c '^begin transaction read only;' '$ALVO') -ge 3 ]"
checa "5. o script não lê .env (fora dos comentários)" "! grep -v '^[[:space:]]*#' '$ALVO' | grep -qE '\\.env'"

echo "== $ok passaram, $falhou falharam"
[ "$falhou" -eq 0 ]
