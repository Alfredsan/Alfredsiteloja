#!/usr/bin/env bash
# =====================================================================================================================
# Testes do script de correção da deriva do catalogo (supabase/correcoes/20261204_deriva_acl_catalogo_homolog.sql),
# pedidos no parecer do ChatGPT sobre o #80. NÃO conecta em projeto nenhum: sobe um postgres:17 descartável no Docker
# (sem porta publicada), monta nele o estado medido na homologação em 04/12 a partir do próprio literal _antes do script
# (ACLs aplicadas aclitem por aclitem, com o mesmo grantor) e roda o script em cópias desse banco:
#   - o banco montado tem exatamente o retrato _antes (o literal reproduz a homologação);
#   - caminho feliz: o script termina com o retrato igual ao _depois;
#   - cada recusa (pré-condição) não muda NADA no banco: a impressão digital das ACLs, colunas, privilégios padrão e
#     memberships é a mesma antes e depois. Casos: grantor diferente, grant option, concessão duplicada (aclitem repetido,
#     que um EXCEPT esconderia), grantee a mais na ACL do schema, relação a mais, relação a menos, privilégio de coluna,
#     acesso herdado por membership de anon e de authenticated, privilégio padrão, PUBLIC, catalogo ausente, segunda
#     execução;
#   - pós-condição diferente da esperada: a transação inteira volta (nada muda).
# Uso (Git Bash, com o Docker rodando): scripts/banco/testar-correcao-catalogo.sh [arquivo .sql]
#   → imprime TAP (com o commit e o SHA-256 do script) e sai com 0 só se tudo passar.
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.."
SCRIPT="${1:-supabase/correcoes/20261204_deriva_acl_catalogo_homolog.sql}"
[ -f "$SCRIPT" ] || { echo "Bail out! script não encontrado: $SCRIPT"; exit 2; }
docker info >/dev/null 2>&1 || { echo "Bail out! o Docker não está rodando"; exit 2; }

TMP="$(mktemp -d)"; CT="cp-teste-correcao-$$"
trap 'docker rm -f "$CT" >/dev/null 2>&1; rm -rf "$TMP"' EXIT
TMP_W="$(cygpath -m "$TMP" 2>/dev/null || echo "$TMP")"
SCRIPT_W="$(cygpath -m "$(pwd)/$SCRIPT" 2>/dev/null || echo "$(pwd)/$SCRIPT")"

# Do próprio script: a consulta do retrato, os literais _antes/_depois, o banco montado e uma cópia com a pós-condição
# quebrada (uma linha a menos no _depois).
python -I - "$SCRIPT_W" "$TMP_W" <<'PY' || { echo "Bail out! não deu para ler o script"; exit 2; }
import io, sys, re
src, out = sys.argv[1], sys.argv[2]
linhas = io.open(src, encoding='utf-8').read().split('\n')
def bloco(inicio):
    i = linhas.index(inicio) + 1; b = []
    while True:
        b.append(linhas[i])
        if linhas[i].rstrip().endswith(';'): return b, i
        i += 1
ret, _ = bloco('create temp view _retrato as')
lit = lambda b: [re.match(r"^  \('(.*)'\)[,;]$", l)[1].replace("''", "'") for l in b]
antes_b, _ = bloco('insert into _antes (linha) values')
depois_b, fim_depois = bloco('insert into _depois (linha) values')
antes, depois = lit(antes_b), lit(depois_b)
w = lambda n, t: io.open(out + '/' + n, 'w', encoding='utf-8', newline='\n').write(t)
w('retrato.sql', '\n'.join(ret) + '\n')
w('antes.txt', '\n'.join(antes) + '\n'); w('depois.txt', '\n'.join(depois) + '\n')
# cópia com a pós-condição quebrada: tira a última linha do _depois
q = list(linhas); q[fim_depois - 1] = q[fim_depois - 1].rstrip(',') + ';'; del q[fim_depois]
w('script-pos-quebrada.sql', '\n'.join(q))
# banco montado a partir do _antes
acl = {}; colacl = {}; rels = {}; nsp = []; vw = None
for l in antes:
    p = l.split('|')
    if p[0] == 'pg': assert p[1] == '17', 'o literal é do Postgres ' + p[1]
    elif p[0] == 'schema': assert p[2] == 'dono=postgres'
    elif p[0] == 'schema_acl': nsp.append(p[2])
    elif p[0] == 'rel': rels[p[1]] = (p[2], p[3].split('=')[1])
    elif p[0] == 'rel_acl': acl.setdefault(p[1], []).append(p[2])
    elif p[0] == 'col_acl': colacl.setdefault(p[1], []).append(p[2])
    elif p[0] == 'vw_bairros_web': vw = (p[1].split('=', 1)[1], p[2].split('=', 1)[1])
    elif p[0] == 'efetivo': pass                       # consequência das ACLs; conferido pelo retrato
    else: raise SystemExit('linha sem montagem no teste: ' + l)   # membro/defacl: o literal de 04/12 não tem
arr = lambda itens: "'{" + ','.join('"' + i + '"' for i in itens) + "}'::aclitem[]"
cols = {}
for k in colacl: r, c = k.split('.'); cols.setdefault(r, []).append(c)
f = ['create schema catalogo;', 'create view public.vw_bairros_web as select 1 as x;']
for r, (tipo, dono) in sorted(rels.items()):
    assert dono == 'postgres' and tipo in ('r', 'v'), (r, tipo, dono)
    if tipo == 'r':
        cs = ['id int'] + [c + ' text' for c in sorted(cols.get(r, [])) if c != 'id']
        f.append(f'create table catalogo.{r} ({", ".join(cs)});')
    else:
        f.append(f'create view catalogo.{r} as select 1 as id;')
f.append(f"update pg_namespace set nspacl = {arr(nsp)} where nspname = 'catalogo';")
for r in sorted(rels):
    v = acl.get(r, [])
    f.append(f"update pg_class set relacl = {arr(v) if v != ['NULL'] else 'null'} where oid = 'catalogo.{r}'::regclass;")
for k, v in sorted(colacl.items()):
    r, c = k.split('.')
    f.append(f"update pg_attribute set attacl = {arr(v)} where attrelid = 'catalogo.{r}'::regclass and attname = '{c}';")
f.append(f'alter view public.vw_bairros_web owner to {vw[0]};')
f.append(f"update pg_class set relacl = '{vw[1]}'::aclitem[] where oid = 'public.vw_bairros_web'::regclass;")
w('montagem.sql', '\n'.join(f) + '\n')
PY

# Impressão digital do banco inteiro (fora do pg_catalog): ACL de cada relação, schema e coluna, privilégios padrão e
# memberships. Se for igual antes e depois, o script não mudou nada.
cat > "$TMP/digital.sql" <<'SQL'
select md5(string_agg(x, '|' order by x collate "C")) from (
  select 'c ' || c.oid::regclass::text || ' ' || coalesce(c.relacl::text, '-') as x
    from pg_class c where c.relnamespace not in ('pg_catalog'::regnamespace, 'information_schema'::regnamespace, 'pg_toast'::regnamespace)
  union all select 'n ' || nspname || ' ' || coalesce(nspacl::text, '-') from pg_namespace
  union all select 'a ' || attrelid::regclass::text || '.' || attname || ' ' || attacl::text from pg_attribute where attacl is not null
  union all select 'd ' || defaclrole::regrole::text || ' ' || defaclnamespace::text || ' ' || defaclobjtype::text || ' ' || defaclacl::text from pg_default_acl
  union all select 'm ' || roleid::regrole::text || ' ' || member::regrole::text || ' ' || inherit_option::text from pg_auth_members) t;
SQL

docker run -d --rm --name "$CT" -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17 >/dev/null || { echo "Bail out! docker run falhou"; exit 2; }
# a imagem sobe um servidor temporário durante o initdb; espera o fim dele antes de usar
for _ in $(seq 90); do
  docker logs "$CT" 2>&1 | grep -q "PostgreSQL init process complete" && docker exec "$CT" pg_isready -U postgres -q 2>/dev/null && break
  sleep 1
done
sql() { local db="$1"; shift; docker exec -i "$CT" psql -U postgres -d "$db" -X -At -v ON_ERROR_STOP=1 "$@"; }
sql postgres -q -c "create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create role vw_bairros_web_dono nologin noinherit; create role intruso nologin; create role papel_herdado nologin;"   -c "create database modelo" >/dev/null || { echo "Bail out! roles"; exit 2; }
sql modelo -q -f - < "$TMP/montagem.sql" >/dev/null || { echo "Bail out! montagem do banco de teste falhou"; exit 2; }

n=0; falhas=0; k=0
ok()  { n=$((n+1)); echo "ok $n - $1"; }
nok() { n=$((n+1)); falhas=$((falhas+1)); echo "not ok $n - $1"; [ -n "${2:-}" ] && sed 's/^/# /' <<<"$2"; }
novo_banco() { k=$((k+1)); DB="t$k"; sql postgres -q -c "create database $DB template ${1:-modelo}" >/dev/null; }
retrato() { sql "$1" -f - < "$TMP/retrato.sql"; }
digital() { sql "$1" -f - < "$TMP/digital.sql"; }
rodar_script() { SAIDA="$(sql "$1" -f - < "${2:-$SCRIPT}" 2>&1)"; RC=$?; }

echo "TAP version 13"
echo "# commit $(git rev-parse HEAD 2>/dev/null || echo '?')$( [ -n "$(git status --porcelain -- "$SCRIPT" "$0" 2>/dev/null)" ] && echo ' (com mudanças fora do commit)')"
echo "# script $SCRIPT sha256 $(sha256sum "$SCRIPT" | cut -c1-64)"
echo "# teste  scripts/banco/testar-correcao-catalogo.sh sha256 $(sha256sum "$0" | cut -c1-64)"
echo "# $(sql postgres -c 'select version()')"

# ---- o banco montado reproduz o literal _antes (medido na homologação) ------------------------------------------
novo_banco
if diff <(retrato "$DB") "$TMP/antes.txt" >/dev/null; then ok "banco de teste montado = retrato _antes do script ($(wc -l < "$TMP/antes.txt") linhas)"
else nok "banco de teste difere do _antes" "$(diff <(retrato "$DB") "$TMP/antes.txt")"; fi

# ---- caminho feliz ----------------------------------------------------------------------------------------------
novo_banco; FELIZ="$DB"
rodar_script "$DB"
if [ $RC = 0 ] && grep -qF "correção ok" <<<"$SAIDA" && diff <(retrato "$DB") "$TMP/depois.txt" >/dev/null; then
  ok "caminho feliz: termina com o retrato igual ao _depois ($(wc -l < "$TMP/depois.txt") linhas)"
else nok "caminho feliz" "rc=$RC $SAIDA $(diff <(retrato "$DB") "$TMP/depois.txt")"; fi

# ---- recusas: cada uma sem mudar nada -----------------------------------------------------------------------------
# recusa <descrição> <banco> <trecho esperado>… (o primeiro trecho é a etapa)
recusa() {
  local d="$1" db="$2" t falta=""; shift 2
  local antes; antes="$(digital "$db")"
  rodar_script "$db" "${SCRIPT_ALT:-$SCRIPT}"
  local depois; depois="$(digital "$db")"
  for t in "$@"; do grep -qF -- "$t" <<<"$SAIDA" || falta="$falta [$t]"; done
  if [ $RC = 3 ] && [ -z "$falta" ] && [ -n "$antes" ] && [ "$antes" = "$depois" ]; then ok "$d (recusa; nada mudou)"
  else nok "$d" "rc=$RC faltou:$falta digital antes=$antes depois=$depois"$'\n'"$SAIDA"; fi
}
prepara() { novo_banco; sql "$DB" -q -c "$1" >/dev/null || echo "# preparo falhou: $1"; }

recusa "segunda execução (já corrigido)" "$FELIZ" "pré-condição" "falta: rel_acl|bairros|anon=r/postgres" "falta: schema_acl|catalogo|anon=U/postgres"

prepara "update pg_class set relacl = array_replace(relacl, 'anon=r/postgres'::aclitem, 'anon=r/service_role'::aclitem) where oid = 'catalogo.bairros'::regclass"
recusa "grantor diferente (anon=r/service_role no lugar de anon=r/postgres)" "$DB" "pré-condição" \
  "sobra: rel_acl|bairros|anon=r/service_role" "falta: rel_acl|bairros|anon=r/postgres"

prepara "grant select on catalogo.bairros to anon with grant option"
recusa "grant option (anon=r*/postgres)" "$DB" "pré-condição" "sobra: rel_acl|bairros|anon=r*/postgres" "falta: rel_acl|bairros|anon=r/postgres"

prepara "update pg_class set relacl = relacl || 'anon=r/postgres'::aclitem where oid = 'catalogo.bairros'::regclass"
if [ "$(sql "$DB" -c "select count(*) from (select linha from ($(sed '$ s/;$//' "$TMP/retrato.sql")) r except select unnest(string_to_array(\$t\$$(cat "$TMP/antes.txt")\$t\$, E'\n'))) d")" = 0 ]; then
  ok "concessão duplicada: um EXCEPT simples não veria a diferença (por isso o script compara arrays)"
else nok "concessão duplicada: EXCEPT simples viu a diferença (o caso não testa o que diz)"; fi
recusa "concessão duplicada (o mesmo aclitem duas vezes)" "$DB" "pré-condição" "sobra: rel_acl|bairros|anon=r/postgres" "(247 linhas atuais, 246 esperadas)"

prepara "grant usage on schema catalogo to intruso"
recusa "ACL do schema com grantee a mais" "$DB" "pré-condição" "sobra: schema_acl|catalogo|intruso=U/postgres"

prepara "create table catalogo.intrusa (id int)"
recusa "relação a mais no catalogo" "$DB" "pré-condição" "sobra: rel|intrusa|r|dono=postgres" "sobra: rel_acl|intrusa|NULL"

prepara "drop table catalogo.mapeamento_legado"
recusa "relação a menos no catalogo" "$DB" "pré-condição" "falta: rel|mapeamento_legado|r|dono=postgres"

prepara "grant select (nome) on catalogo.bairros to anon"
recusa "privilégio de coluna a mais (anon em bairros.nome)" "$DB" "pré-condição" "sobra: col_acl|bairros.nome|anon=r/postgres"

prepara "grant insert on catalogo.cupons to papel_herdado; grant papel_herdado to anon"
recusa "acesso herdado por membership de anon" "$DB" "pré-condição" "sobra: membro|anon|papel_herdado|usage=true" \
  "sobra: efetivo|anon|cupons|INSERT,SELECT"
sql postgres -q -c "revoke papel_herdado from anon" >/dev/null

prepara "grant update on catalogo.canais to papel_herdado; grant papel_herdado to authenticated"
recusa "acesso herdado por membership de authenticated" "$DB" "pré-condição" "sobra: membro|authenticated|papel_herdado|usage=true" \
  "sobra: efetivo|authenticated|canais|SELECT,UPDATE"
sql postgres -q -c "revoke papel_herdado from authenticated" >/dev/null

prepara "alter default privileges in schema catalogo grant select on tables to anon"
recusa "privilégio padrão diferente da referência" "$DB" "pré-condição" "sobra: defacl|postgres|catalogo|r|anon=r/postgres"

prepara "grant select on catalogo.lojas to public"
recusa "PUBLIC com acesso a uma relação" "$DB" "pré-condição" "sobra: rel_acl|lojas|=r/postgres" "sobra: efetivo|public|lojas|SELECT"

novo_banco template0
recusa "catalogo ausente (como na produção)" "$DB" "pré-condição: catalogo não existe"

novo_banco
SCRIPT_ALT="$TMP/script-pos-quebrada.sql" recusa "pós-condição diferente da esperada: a transação inteira volta" "$DB" "pós-condição" \
  "sobra: vw_bairros_web|"
if diff <(retrato "$DB") "$TMP/antes.txt" >/dev/null; then ok "depois da pós-condição falhar, o retrato segue igual ao _antes (os REVOKE voltaram)"
else nok "pós-condição falhou mas algo mudou" "$(diff <(retrato "$DB") "$TMP/antes.txt")"; fi

echo "1..$n"
[ $falhas = 0 ] && echo "# todos os $n passaram" || echo "# $falhas de $n FALHARAM"
exit $(( falhas > 0 ))
