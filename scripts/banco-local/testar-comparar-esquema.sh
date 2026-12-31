#!/usr/bin/env bash
# =====================================================================================================================
# Testes SINTÉTICOS da comparação de esquema (PR 0 da regularização, DRIFT-HOM-01; 18/12). Sem banco, sem rede, sem
# Docker: só fixtures inventadas aqui (ref, host, IPs e textos falsos). Nenhum dado real.
# Casos:
#   1. mascara(): esconde URL, senha, host *.supabase.co/.com (direto e pooler), postgres.<ref>, a ref (literal da URL e
#      qualquer sequência de 20 minúsculas) e IPv4/IPv6; NÃO esconde um horário (12:34:56) nem nomes comuns;
#   2. URL fora do formato, produção, alvo desconhecido, parâmetro na URL etc. param ANTES do Docker, com saída 2 e sem
#      imprimir o valor (alvo-homolog.py e wrapper);
#   3. comparar-esquema.py: catálogos iguais = saída 0 e "Total de diferenças: 0"; com objeto só de um lado, RLS
#      desligada, código diferente (md5) e privilégio padrão ausente = saída 1, cada um na seção certa, e o md5 nunca
#      aparece na saída;
#   4. comparar-migrations.py: histórico igual aos arquivos = IGUAL e saída 0; versão com grant a mais para anon e nome
#      trocado = DIFERENTE, NOME DIFERENTE e o item listado na equivalência; versão sem arquivo = SEM ARQUIVO; o texto
#      entre aspas dos statements (canário) nunca aparece na saída;
#   5. travas estáticas da parte da homologação: guarda "show default_transaction_read_only" que exige "on", psqlrc com
#      SET por sessão (o pooler não repassa PGOPTIONS), homolog() sem -X (senão o psqlrc não roda), transações
#      "begin transaction read only", leitura pelo psql desta máquina (caminho e SHA-256 fixos, TLS) e nunca por
#      contêiner, nada de .env;
#   6. o wrapper inteiro, num repositório git temporário, com um "docker" e um "psql" falsos que registram argumentos e
#      ambiente: senha e URL nunca na linha de comando, e nada da conexão chega ao docker (nem quando a leitura falha);
#      psql ausente ou diferente do conferido recusa antes de conectar; evidência fora de repositório, restrita e sem intermediários no fim; códigos de saída
#      0 (igual), 1 (diferente), 2 (entrada) e 3 (parcial);
#   7. o modo --sequencia-main (depois dos merges da onda): só as migrations da main, cada uma uma vez e em ordem, com a
#      semente sintética logo antes da 20261215090001; não usa a branch da onda; registra o SHA da main. Negativos: main
#      sem qualquer uma das 4 versões, versão repetida, marcador no lugar da ponte, migration que falha, argumento errado.
# O catálogo SQL (namespaces, MAINTAIN, REFERENCES) é testado num Postgres real por testar-esquema-catalogo-pg.sh.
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

# ---- 2. alvo identificado antes de conectar --------------------------------------------------------------------------
# As refs saem do supabase-alvo.sh (fonte única); as senhas e os hosts são inventados.
REF_H="$(sed -nE 's/^REF_HOMOLOG_CONHECIDO=([a-z]{20}).*/\1/p' scripts/banco/supabase-alvo.sh)"
REF_P="$(sed -nE 's/^REF_PRODUCAO=([a-z]{20}).*/\1/p' scripts/banco/supabase-alvo.sh)"
checa "2. as duas refs conhecidas existem e são diferentes" "[ ${#REF_H} -eq 20 ] && [ ${#REF_P} -eq 20 ] && [ '$REF_H' != '$REF_P' ]"
SENHA_F="senha-falsa-123"; POOL="aws-0-xx-falsa-1.pooler.supabase.com"
identifica() { HOMOLOG_DB_URL="$1" "$PY" -I "$AQUI/alvo-homolog.py" scripts/banco/supabase-alvo.sh 2>&1; }
aceita() { # nome, url, senha esperada
  local s c; s="$(identifica "$2")"; c=$?
  if [ $c -eq 0 ] && [ "$(tail -1 <<<"$s")" = "$3" ]; then passa "2. aceita: $1"; else falha "2. aceita: $1 (saída $c)"; fi; }
recusa() { # nome, url, trecho do motivo
  local s c; s="$(identifica "$2")"; c=$?
  if [ $c -eq 2 ] && grep -qF "$3" <<<"$s" && ! grep -qE "$SENHA_F|supabase\.|$REF_H|$REF_P|Traceback" <<<"$s"; then passa "2. recusa: $1"
  else falha "2. recusa: $1 (saída $c)"; fi; }
aceita "homologação pelo pooler" "postgresql://postgres.$REF_H:$SENHA_F@$POOL:5432/postgres" "$SENHA_F"
aceita "homologação direta, sem porta" "postgres://postgres:$SENHA_F@db.$REF_H.supabase.co/postgres" "$SENHA_F"
aceita "senha codificada (%40, %25, espaço)" "postgres://postgres:a%40b%25c%20d@db.$REF_H.supabase.co:5432/postgres" "a@b%c d"
recusa "produção pelo pooler" "postgresql://postgres.$REF_P:$SENHA_F@$POOL:5432/postgres" "PRODUÇÃO"
recusa "produção direta" "postgres://postgres:$SENHA_F@db.$REF_P.supabase.co:5432/postgres" "PRODUÇÃO"
recusa "produção em maiúsculas" "postgres://postgres:$SENHA_F@db.${REF_P^^}.supabase.co:5432/postgres" "PRODUÇÃO"
recusa "produção escondida por codificação %XX" "postgres://postgres.%$(printf '%02x' "'${REF_P:0:1}")${REF_P:1}:$SENHA_F@$POOL:5432/postgres" "PRODUÇÃO"
recusa "host da homologação com usuário da produção" "postgres://postgres.$REF_P:$SENHA_F@db.$REF_H.supabase.co:5432/postgres" "PRODUÇÃO"
recusa "projeto desconhecido pelo pooler" "$URL_FALSA" "DESCONHECIDO"
recusa "projeto desconhecido direto" "postgres://postgres:$SENHA_F@db.$REF_FALSA.supabase.co:5432/postgres" "DESCONHECIDO"
recusa "servidor local" "postgres://postgres:$SENHA_F@localhost:5432/postgres" "DESCONHECIDO"
recusa "host parecido" "postgres://postgres.$REF_H:$SENHA_F@$POOL.exemplo.invalid:5432/postgres" "DESCONHECIDO"
recusa "?host= trocando o servidor" "postgres://postgres.$REF_H:$SENHA_F@$POOL:5432/postgres?host=exemplo.invalid" "parâmetro"
recusa "dois hosts" "postgres://postgres.$REF_H:$SENHA_F@$POOL:5432,exemplo.invalid:5432/postgres" "interpretada"
recusa "porta do modo transação (6543)" "postgres://postgres.$REF_H:$SENHA_F@$POOL:6543/postgres" "porta"
recusa "outro banco" "postgres://postgres.$REF_H:$SENHA_F@$POOL:5432/outro" "banco"
recusa "sem senha" "postgres://postgres.$REF_H@$POOL:5432/postgres" "senha"
recusa "quebra de linha codificada na senha" "postgres://postgres.$REF_H:a%0Ab@$POOL:5432/postgres" "controle"
recusa "fora do formato" "so-uma-senha-sem-arroba" "formato"
sed '/^REF_PRODUCAO=/d' scripts/banco/supabase-alvo.sh > "$TMP/alvo-sem-ref.sh"
HOMOLOG_DB_URL="postgres://postgres:$SENHA_F@db.$REF_H.supabase.co/postgres" "$PY" -I "$AQUI/alvo-homolog.py" "$TMP_W/alvo-sem-ref.sh" >/dev/null 2>&1; cod=$?
checa "2. sem a ref da produção no supabase-alvo.sh: recusa (saída 2)" "[ $cod -eq 2 ]"

# ---- 3. comparar-esquema.py ------------------------------------------------------------------------------------------
MD5A="0123456789abcdef0123456789abcdef"; MD5B="fedcba9876543210fedcba9876543210"
{ printf 'guarda\ttransacao\tread_only\ton\n'
  printf 'namespace\tcatalogo\tclasse\taplicacao\n'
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
  printf 'namespace\tcatalogo\tclasse\taplicacao\n'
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

# grants de um lado só, em objeto que existe nos dois: são diferença
for caso in "acl_relacao|PUBLIC em catalogo.lojas|MAINTAIN" "acl_relacao|papel_fora_da_lista em catalogo.lojas|REFERENCES" \
            "privilegio_padrao|postgres / catalogo / r|anon:MAINTAIN"; do
  IFS='|' read -r c o a <<<"$caso"
  { cat "$TMP/l.tsv"; printf '%s\t%s\t%s\tt\n' "$c" "$o" "$a"; } > "$TMP/h-acl.tsv"
  "$PY" -I "$AQUI/comparar-esquema.py" "$TMP_W/l.tsv" "$TMP_W/h-acl.tsv" > "$TMP/c3.txt"; cod=$?
  checa "3. $c $a só na homologação: saída 1 e listado" "[ $cod -eq 1 ] && grep -qF '$o $a: local=(ausente) homolog=t' '$TMP/c3.txt'"
done
# namespace só de um lado, nos dois sentidos, da aplicação e da plataforma
for classe in aplicacao plataforma; do
  { cat "$TMP/l.tsv"; printf 'namespace\tesquema_extra\tclasse\t%s\n' "$classe"; } > "$TMP/ns.tsv"
  "$PY" -I "$AQUI/comparar-esquema.py" "$TMP_W/l.tsv" "$TMP_W/ns.tsv" > "$TMP/n1.txt"; a=$?
  "$PY" -I "$AQUI/comparar-esquema.py" "$TMP_W/ns.tsv" "$TMP_W/l.tsv" > "$TMP/n2.txt"; b=$?
  checa "3. namespace ($classe) só na homologação: saída 1 e listado" "[ $a -eq 1 ] && grep -q 'esquema_extra ($classe): SÓ NA HOMOLOGAÇÃO' '$TMP/n1.txt'"
  checa "3. namespace ($classe) só no local: saída 1 e listado" "[ $b -eq 1 ] && grep -q 'esquema_extra ($classe): SÓ NO LOCAL' '$TMP/n2.txt'"
done
# erro de entrada nunca sai como 0 nem 1
: > "$TMP/vazio.tsv"; grep -v '^guarda' "$TMP/l.tsv" > "$TMP/sem-guarda.tsv"; grep -v '^namespace' "$TMP/l.tsv" > "$TMP/sem-ns.tsv"
{ cat "$TMP/l.tsv"; echo "linha sem tabulação"; } > "$TMP/torta.tsv"; printf '\xff\xfe' > "$TMP/binario.tsv"
for x in vazio sem-guarda sem-ns torta binario inexistente; do
  "$PY" -I "$AQUI/comparar-esquema.py" "$TMP_W/l.tsv" "$TMP_W/$x.tsv" >/dev/null 2>"$TMP/e.txt"; cod=$?
  checa "3. catálogo $x: saída 2, sem traceback" "[ $cod -eq 2 ] && ! grep -q Traceback '$TMP/e.txt'"
done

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

"$PY" -I "$AQUI/comparar-migrations.py" "$TMP_W/vazio.tsv" "$TMP_W/main" "$TMP_W/onda" 20990101000003 >/dev/null 2>&1; cod=$?
checa "4. histórico vazio: saída 2" "[ $cod -eq 2 ]"
"$PY" -I "$AQUI/comparar-migrations.py" "$TMP_W/hist-igual.tsv" "$TMP_W/main" "$TMP_W/nao-existe" 20990101000003 >/dev/null 2>&1; cod=$?
checa "4. pasta inexistente: saída 2 (não 1)" "[ $cod -eq 2 ]"

# ---- 5. travas estáticas da parte da homologação ---------------------------------------------------------------------
corpo="$(sed -n '/^homolog() {/,/^}/p' "$ALVO")"
checa "5. guarda lê default_transaction_read_only" "grep -q 'show default_transaction_read_only' '$ALVO'"
checa "5. guarda exige 'on' antes de ler" "grep -qF '[ \"\$g\" = \"on\" ] || falha' '$ALVO'"
checa "5. psqlrc com SET default_transaction_read_only = on" "grep -qF \"'set default_transaction_read_only = on;'\" '$ALVO'"
checa "5. homolog() usa o psqlrc" "grep -qF 'PSQLRC=\"\$TMP_W/psqlrc-somente-leitura\"' <<<\"\$corpo\""
checa "5. homolog() sem -X (o psqlrc precisa rodar)" "! grep -qE 'psql[^|]*[[:space:]]-X' <<<\"\$corpo\""
checa "5. homolog() usa o psql desta máquina, com TLS, e nunca o docker" "grep -qF '\"\$PSQL_EXE\" -q' <<<\"\$corpo\" && grep -q 'PGSSLMODE=require' <<<\"\$corpo\" && ! grep -q docker <<<\"\$corpo\""
checa "5. nenhum outro ponto do script põe a conexão num contêiner" "! grep -vE '^[[:space:]]*#' '$ALVO' | grep -E 'docker' | grep -qE 'H_SENHA|H_HOST|H_USUARIO|PGHOST|HOMOLOG'"
checa "5. o caminho e o SHA-256 do psql são os do wrapper do banco" "[ -n \"\$(grep -E '^PSQL_SHA256=[0-9a-f]{64}' '$ALVO')\" ] && grep -qxF 'PSQL_EXE=\"/c/Program Files/PostgreSQL/18/bin/psql.exe\"' '$ALVO'"
checa "5. toda consulta por stdin abre transação READ ONLY" "[ \$(grep -c '^begin transaction read only;' '$ALVO') -ge 3 ]"
checa "5. o script não lê .env (fora dos comentários)" "! grep -v '^[[:space:]]*#' '$ALVO' | grep -qE '\\.env'"

# ---- 6. o wrapper inteiro, com docker falso ----------------------------------------------------------------------------
R="$TMP/repo"; FAKE="$TMP/fake"; EV="$TMP/evidencias"; mkdir -p "$R/scripts/banco" "$R/$AQUI" "$R/supabase/migrations" "$FAKE/bin" "$EV"
cp "$AQUI"/{comparar-esquema-onda.sh,comparar-esquema.py,comparar-migrations.py,esquema-catalogo.sql,alvo-homolog.py} "$R/$AQUI/"
cp scripts/banco/supabase-alvo.sh "$R/scripts/banco/"
g() { git -C "$TMP_W/repo" -c core.hooksPath=/dev/null -c core.autocrlf=false -c user.name=teste -c user.email=teste@exemplo.invalid "$@" >/dev/null 2>&1; }
g init -q; echo "select 1;" > "$R/supabase/migrations/20990101000001_base.sql"; g add -A; g commit -qm main; g update-ref refs/remotes/origin/main HEAD
ONDA3=(20261215090001_arq07_etapa_b_pedidos_pagamentos 20261216000001_arq07_rpc_ponte_public 20261216000002_validacao_ponte)
for m in "${ONDA3[@]}"; do echo "select 2;" > "$R/supabase/migrations/$m.sql"; done; g add -A; g commit -qm onda; g update-ref refs/remotes/origin/feat/onda1-dados HEAD
{ hist 20990101000001 base 1 "select 1"; for m in "${ONDA3[@]}"; do hist "${m%%_*}" "${m#*_}" 1 "select 2"; done; } > "$FAKE/hist.tsv"
cp "$TMP/l.tsv" "$FAKE/local.tsv"
cat > "$FAKE/bin/docker" <<'DOCKER'
#!/usr/bin/env bash
printf '%s\n' "$@" >> "$FAKE/args.log"
[ -n "${HOMOLOG_DB_URL+x}" ] && echo "URL herdada" >> "$FAKE/ambiente.log"
env | grep -E '^(PG|H_)' | cut -d= -f1 | sed 's/^/docker viu /' >> "$FAKE/ambiente.log"
case "$1" in version) [ -z "${SEM_DOCKER:-}" ]; exit ;; image|rm) exit 0 ;; esac
[ "$1 $2" = "run -d" ] && exit 0
if [ "$1" = exec ]; then
  [ -n "${QUEBRA_MIG:-}" ] && case "$*" in *"/m/main/$QUEBRA_MIG"*) echo "erro sintético" >&2; exit 3 ;; esac
  case "$*" in *catalogo.sql*) cat "$FAKE/local.tsv" ;; esac; exit 0; fi
echo "docker inesperado: $*" >> "$FAKE/ambiente.log"; exit 99
DOCKER
cat > "$FAKE/bin/psql-falso" <<'PSQL'
#!/usr/bin/env bash
printf '%s\n' "$@" >> "$FAKE/psql-args.log"
[ -n "${HOMOLOG_DB_URL+x}" ] && echo "URL herdada" >> "$FAKE/ambiente.log"
[ "$PGPASSWORD" = "$SENHA_ESPERADA" ] && echo "senha recebida" >> "$FAKE/ambiente.log"
echo "psql: tls=$PGSSLMODE opcoes=$PGOPTIONS host=${PGHOSTADDR-ausente} servico=${PGSERVICE-ausente} rc=$(tr '\n' ';' < "$PSQLRC")" >> "$FAKE/ambiente.log"
[ -n "${CRLF:-}" ] && exec > >(sed 's/$/\r/')   # o psql do Windows termina as linhas em CRLF
quebra() { [ "${QUEBRA:-}" = "$1" ] && { echo "erro em db.abcdefghijklmnopqrst.supabase.co" >&2; exit 2; }; }
case "$*" in
  *"show default_transaction_read_only"*) quebra conexao; echo "${GUARDA:-on}"; exit 0 ;;
  *catalogo.sql*) quebra catalogo; cat "${HOMOLOG_TSV:-$FAKE/local.tsv}"; exit 0 ;;
esac
entrada="$(cat)"
case "$entrada" in
  *base64*) quebra historico; cat "${HIST_TSV:-$FAKE/hist.tsv}" ;;
  *created_by*) quebra autoria; printf '20990101000001\tvazio\t\n' ;;
  *catalogo.cupons*) quebra cupons; printf '3\t0\t3\t3\n' ;;
esac
PSQL
chmod +x "$FAKE/bin/docker" "$FAKE/bin/psql-falso"
# Só na cópia de teste: o psql conferido passa a ser o falso
COPIA="$R/$AQUI/comparar-esquema-onda.sh"
sed -i -e "s|^PSQL_EXE=.*|PSQL_EXE='$FAKE/bin/psql-falso'|" -e "s|^PSQL_SHA256=.*|PSQL_SHA256=$(sha256sum "$FAKE/bin/psql-falso" | cut -c1-64)|" "$COPIA"
SENHA_ESP='s3nh@ falsa%'; URL_OK="postgresql://postgres.$REF_H:s3nh%40%20falsa%25@$POOL:5432/postgres"
k=0
roda() { # variáveis extras... ; deixa $cod, $E (pasta de evidência) e saida.txt
  k=$((k+1)); E="$EV/r$k"; rm -f "${FAKE:?}/args.log" "${FAKE:?}/psql-args.log" "${FAKE:?}/ambiente.log"
  env PATH="$FAKE/bin:$PATH" FAKE="$FAKE" SENHA_ESPERADA="$SENHA_ESP" PYTHON="$PY" HOMOLOG_DB_URL="$URL_OK" SAIDA="$E" "$@" \
    bash "$R/$AQUI/comparar-esquema-onda.sh" ${ARGS:-} > "$TMP/saida.txt" 2>&1; cod=$?; }
fim() { tail -1 "$TMP/saida.txt" | grep -q "^RESULTADO: $1"; }
intocado() { [ ! -e "$FAKE/args.log" ] && [ ! -e "$FAKE/psql-args.log" ]; }

roda
checa "6. tudo igual: saída 0 e RESULTADO: IGUAL" "[ $cod -eq 0 ] && fim IGUAL"
checa "6. o psql da homologação recebeu a senha decodificada pelo ambiente" "grep -q 'senha recebida' '$FAKE/ambiente.log'"
sem_segredo() { [ -s "$FAKE/args.log" ] && [ -s "$FAKE/psql-args.log" ] && ! grep -qF -e "$SENHA_ESP" -e 's3nh%40' -e 'postgresql://' -e "$REF_H" -e "$POOL" "$FAKE/args.log" "$FAKE/psql-args.log"; }
sem_container() { ! grep -qE 'docker viu|docker inesperado' "$FAKE/ambiente.log" && [ "$(grep -cx run "$FAKE/args.log")" = 1 ]; }
checa "6. senha (crua ou codificada), ref, host e URL fora de toda linha de comando, do docker e do psql" "sem_segredo"
checa "6. nada da conexão chega ao docker: o único contêiner é o banco local" "sem_container"
checa "6. toda conexão com TLS, somente leitura e o psqlrc" "[ \$(grep -c '^psql: ' '$FAKE/ambiente.log') -ge 5 ] && ! grep '^psql: ' '$FAKE/ambiente.log' | grep -qvF 'psql: tls=require opcoes=-c default_transaction_read_only=on host=ausente servico=ausente rc=\set ON_ERROR_STOP 1;set default_transaction_read_only = on;'"
checa "6. nem o docker nem o psql herdam a HOMOLOG_DB_URL" "! grep -q 'URL herdada' '$FAKE/ambiente.log'"
checa "6. senha, ref e host fora da saída" "! grep -qF -e 's3nh' -e '$REF_H' -e 'pooler.supabase' '$TMP/saida.txt'"
checa "6. evidência completa na pasta" "[ -s '$E/local.tsv' ] && [ -s '$E/homolog.tsv' ] && [ -s '$E/diferencas-esquema.txt' ] && [ -s '$E/diferencas-migrations.txt' ]"
checa "6. intermediários apagados no fim" "[ ! -e '$E/.intermediarios' ]"
checa "6. intermediários montados de dentro da pasta de evidência" "grep -qE 'evidencias/r1/\\.intermediarios:/m:ro$' '$FAKE/args.log'"
if command -v icacls >/dev/null 2>&1; then
  acl="$(icacls "$(cygpath -w "$E")" | grep -c ':(')"
  checa "6. pasta de evidência restrita a um único usuário" "[ '$acl' -eq 1 ]"
else checa "6. pasta de evidência restrita (700)" "[ \"\$(stat -c %a '$E')\" = 700 ]"; fi

roda PGHOSTADDR=203.0.113.9 PGSERVICE=alheio PGPASSWORD=alheia PGOPTIONS=-cx=y
checa "6. variáveis PG* da sessão não chegam ao docker nem mudam o alvo do psql" "[ $cod -eq 0 ] && sem_container && ! grep -qE 'host=203|servico=alheio|opcoes=-cx' '$FAKE/ambiente.log'"
roda CRLF=1; checa "6. saída do psql em CRLF (Windows): continua IGUAL" "[ $cod -eq 0 ] && fim IGUAL"

sed 's/\trls\ttrue/\trls\tfalse/' "$TMP/l.tsv" > "$FAKE/dif.tsv"
roda HOMOLOG_TSV="$FAKE/dif.tsv"; checa "6. esquema diferente: saída 1 e RESULTADO: DIFERENTE" "[ $cod -eq 1 ] && fim DIFERENTE"
sed '$d' "$FAKE/hist.tsv" > "$FAKE/hist-falta.tsv"
roda HIST_TSV="$FAKE/hist-falta.tsv"; checa "6. só o histórico diferente (falta uma versão da onda): saída 1" "[ $cod -eq 1 ] && fim DIFERENTE"

S=6; psql_errado() { checa "6. $1: saída 2, sem conectar e sem ligar o banco local" "[ $cod -eq 2 ] && fim ENTRADA && intocado && grep -q 'psql' '$TMP/saida.txt'"; }
cp "$COPIA" "$TMP/copia-boa.sh"
sed -i "s|^PSQL_SHA256=.*|PSQL_SHA256=$(printf '0%.0s' {1..64})|" "$COPIA"; roda; psql_errado "psql com SHA-256 diferente"; cp "$TMP/copia-boa.sh" "$COPIA"
sed -i "s|^PSQL_EXE=.*|PSQL_EXE='$FAKE/bin/nao-existe'|" "$COPIA"; roda; psql_errado "psql ausente"; cp "$TMP/copia-boa.sh" "$COPIA"
recusado() { checa "$S. $1: saída 2, sem chamar o docker" "[ $cod -eq 2 ] && fim ENTRADA && intocado"; }
roda HOMOLOG_DB_URL="postgresql://postgres.$REF_P:$SENHA_F@$POOL:5432/postgres"; recusado "produção"
checa "6. produção: motivo dito, sem valor" "grep -q 'PRODUÇÃO' '$TMP/saida.txt' && ! grep -qE '$SENHA_F|$REF_P' '$TMP/saida.txt'"
roda HOMOLOG_DB_URL="$URL_FALSA"; recusado "alvo desconhecido"
roda HOMOLOG_DB_URL="so-uma-senha-sem-arroba"; recusado "URL fora do formato"
checa "6. URL fora do formato: valor não impresso" "! grep -qF 'so-uma-senha' '$TMP/saida.txt'"
roda SAIDA="$R/evidencia"; recusado "evidência dentro do repositório"
checa "6. evidência dentro do repositório: nada foi criado" "[ ! -e '$R/evidencia' ]"
mkdir -p "$TMP/outro/.git"; roda SAIDA="$TMP/outro/a/b"; recusado "evidência dentro de outro repositório"
roda SAIDA="evidencia-relativa"; recusado "evidência em caminho relativo"
mkdir -p "$TMP/OneDrive - teste"; roda SAIDA="$TMP/OneDrive - teste/x"; recusado "evidência no OneDrive"
mkdir -p "$TMP/cheia"; echo x > "$TMP/cheia/antiga.tsv"; roda SAIDA="$TMP/cheia"; recusado "evidência em pasta não vazia"
checa "6. pasta não vazia: o arquivo antigo continua lá" "grep -qx x '$TMP/cheia/antiga.tsv'"

parcial() { checa "$S. $1: saída 3 e RESULTADO: PARCIAL" "[ $cod -eq 3 ] && fim PARCIAL"; }
roda HOMOLOG_DB_URL=; parcial "sem HOMOLOG_DB_URL (só a parte local)"
roda SEM_DOCKER=1; parcial "Docker parado"
roda GUARDA=off; parcial "sessão sem somente leitura"
checa "6. sessão sem somente leitura: o catálogo não foi lido" "[ ! -e '$E/homolog.tsv' ]"
for q in conexao catalogo historico autoria cupons; do
  roda QUEBRA=$q; parcial "leitura que falha ($q)"
  checa "6. leitura que falha ($q): erro mascarado e sem intermediários" "! grep -q 'abcdefghijklmnopqrst' '$TMP/saida.txt' && [ ! -e '$E/.intermediarios' ]"
  checa "6. leitura que falha ($q): senha fora do docker e das linhas de comando" "sem_segredo && sem_container"
done
printf 'guarda\ttransacao\tread_only\ton\n' > "$FAKE/cortado.tsv"
roda HOMOLOG_TSV="$FAKE/cortado.tsv"; parcial "catálogo da homologação incompleto"
roda HIST_TSV=/dev/null; parcial "histórico vazio"
cp "$R/$AQUI/comparar-esquema.py" "$TMP/bom.py"; printf 'import sys\nsys.exit(1)\n' > "$R/$AQUI/comparar-esquema.py"
roda; parcial "comparador que morre com código 1, sem relatório"; cp "$TMP/bom.py" "$R/$AQUI/comparar-esquema.py"

# ---- 7. modo --sequencia-main ------------------------------------------------------------------------------------------
# O que o modo padrão faz hoje, para provar que não mudou: main e, por cima, as 3 da onda, com a semente entre as duas.
aplicado() { grep -oE '/m/(main|onda)/[0-9]{14}|insert into catalogo\.lojas' "$FAKE/args.log" | tr '\n' ' '; }
SEM='insert into catalogo.lojas'
S=7; roda; checa "7. modo padrão: main, semente e as 3 da onda" \
  "[ \"\$(aplicado)\" = '/m/main/20990101000001 $SEM /m/onda/20261215090001 /m/onda/20261216000001 /m/onda/20261216000002 ' ]"
checa "7. modo padrão: a referência diz o modo e o SHA da main" "grep -qx 'modo=onda' '$E/referencia.txt' && grep -qx \"main=\$(git -C '$TMP_W/repo' rev-parse refs/remotes/origin/main)\" '$E/referencia.txt'"

# main regularizada: as 4 versões da onda, uma migration antes e uma depois. A branch da onda deixa de existir.
MIG="$R/supabase/migrations"; PONTE=20261215234239_arq07_rpc_ponte_public
REG4=("${ONDA3[0]}" "$PONTE" "${ONDA3[1]}" "${ONDA3[2]}")
g update-ref -d refs/remotes/origin/feat/onda1-dados
echo "select 0;" > "$MIG/20000101000001_antes.sql"; echo "select 2;" > "$MIG/$PONTE.sql"
main_nova() { g add -A; g commit -qm "main $1"; g update-ref refs/remotes/origin/main HEAD; SHA="$(git -C "$TMP_W/repo" rev-parse refs/remotes/origin/main)"; }
main_nova regularizada; SHA_REG="$SHA"
{ hist 20000101000001 antes 1 "select 0"; hist 20990101000001 base 1 "select 1"
  for m in "${REG4[@]}"; do hist "${m%%_*}" "${m#*_}" 1 "select 2"; done; } > "$FAKE/hist-main.tsv"
ARGS=--sequencia-main
roda HIST_TSV="$FAKE/hist-main.tsv"
checa "7. sequência da main igual, sem a branch da onda: saída 0 e RESULTADO: IGUAL" "[ $cod -eq 0 ] && fim IGUAL"
checa "7. só a main, cada migration uma vez e em ordem; semente logo antes da 20261215090001" \
  "[ \"\$(aplicado)\" = '/m/main/20000101000001 $SEM /m/main/20261215090001 /m/main/20261215234239 /m/main/20261216000001 /m/main/20261216000002 /m/main/20990101000001 ' ]"
checa "7. SHA completo da main na saída e na referencia.txt, com o modo" "grep -qF '$SHA' '$TMP/saida.txt' && grep -qx 'main=$SHA' '$E/referencia.txt' && grep -qx 'modo=sequencia-main' '$E/referencia.txt'"
checa "7. equivalência da ponte contra o arquivo da main" "grep -q 'contra o arquivo da 20261216000001: texto normalizado IGUAL' '$TMP/saida.txt'"
roda HIST_TSV="$FAKE/hist-main.tsv" HOMOLOG_TSV="$FAKE/dif.tsv"; checa "7. esquema diferente: saída 1" "[ $cod -eq 1 ] && fim DIFERENTE"
for m in "${REG4[@]}"; do
  grep -v "^${m%%_*}" "$FAKE/hist-main.tsv" > "$FAKE/hist-x.tsv"
  roda HIST_TSV="$FAKE/hist-x.tsv"; checa "7. homologação sem o registro da ${m%%_*}: saída 1" "[ $cod -eq 1 ] && fim DIFERENTE"
done
roda HOMOLOG_DB_URL=; parcial "sequência da main sem HOMOLOG_DB_URL"
checa "7. sem HOMOLOG_DB_URL: o SHA da main fica registrado mesmo assim" "grep -qx 'main=$SHA' '$E/referencia.txt'"
roda QUEBRA_MIG=20261215234239; parcial "migration da main que falha no meio"
checa "7. migration que falha: diz qual e não aplica as seguintes" "grep -q '20261215234239' '$TMP/saida.txt' && ! grep -q '/m/main/20261216000001' '$FAKE/args.log'"

sem_banco() { checa "7. $1: nenhum banco foi ligado" "! grep -qx run '$FAKE/args.log'"; }
for m in "${REG4[@]}"; do
  mv "$MIG/$m.sql" "$TMP/guardada.sql"; main_nova "sem $m"
  roda HIST_TSV="$FAKE/hist-main.tsv"; parcial "main sem a ${m%%_*}"; sem_banco "main sem a ${m%%_*}"
  checa "7. main sem a ${m%%_*}: diz qual falta" "grep -q 'PAROU.*${m%%_*}' '$TMP/saida.txt'"
  mv "$TMP/guardada.sql" "$MIG/$m.sql"
done
echo "select 9;" > "$MIG/20261216000001_outra.sql"; main_nova "versão repetida"
roda HIST_TSV="$FAKE/hist-main.tsv"; parcial "versão repetida na main"; sem_banco "versão repetida na main"
rm "$MIG/20261216000001_outra.sql"
mv "$MIG/$PONTE.sql" "$TMP/guardada.sql"; echo "select 1;" > "$MIG/20261215234239_sync_outra_frente.sql"; main_nova "marcador no lugar da ponte"
roda HIST_TSV="$FAKE/hist-main.tsv"
checa "7. marcador no lugar da 20261215234239: saída 1, conteúdo e nome diferentes" "[ $cod -eq 1 ] && fim DIFERENTE && grep -q '20261215234239.*conteúdo DIFERENTE, NOME DIFERENTE' '$TMP/saida.txt'"
checa "7. a main andou: o SHA registrado é o novo, não o anterior" "grep -qx 'main=$SHA' '$E/referencia.txt' && [ '$SHA' != '$SHA_REG' ]"
ARGS=--outro-modo; roda; recusado "argumento desconhecido"
ARGS="--sequencia-main --sequencia-main"; roda; recusado "argumento a mais"

echo "== $ok passaram, $falhou falharam"
[ "$falhou" -eq 0 ]
