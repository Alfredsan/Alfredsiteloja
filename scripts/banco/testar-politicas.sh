#!/usr/bin/env bash
# Testes do inventário, do comparador e da guarda das políticas de RLS (#93, 09/12), num Postgres 17 LOCAL e descartável
# (docker, sem porta publicada). Não toca na homologação nem na produção.
# Monta o banco só com as migrations do repositório (roles do Supabase sem senha, auth.uid() falso), roda o
# supabase/conferencia/politicas.sql e:
#   - confere que a referencia-politicas.csv está em dia com as migrations (ou a escreve, com --gerar);
#   - confere o comparador: a leitura do Alfredo de 09/12 dá zero diferenças; uma política a mais, uma faltando, roles,
#     permissive e with_check trocados são apontados;
#   - confere a guarda: OK e no-op (pg_policies igual antes e depois; transação READ ONLY) no banco das migrations, e
#     FALHA com política manual a mais, com with_check trocado e com política RESTRICTIVE.
# Uso (Git Bash, Docker ligado): scripts/banco/testar-politicas.sh [--gerar]   → TAP; 0 só se tudo passar.
set -uo pipefail
export MSYS_NO_PATHCONV=1 PYTHONIOENCODING=utf-8
cd "$(dirname "$0")/../.."
RAIZ_W="$(pwd -W 2>/dev/null || pwd)"
GERAR="${1:-}"; [ -z "$GERAR" ] || [ "$GERAR" = --gerar ] || { echo "uso: $0 [--gerar]"; exit 2; }
REF=supabase/conferencia/referencia-politicas.csv            # estado PÓS-aplicação (todas as migrations; 34 no public)
REF_PRE=supabase/conferencia/referencia-politicas-pre-seg02.csv  # estado PRÉ-aplicação (sem a SEG-02; 33 no public)
SEG02=20261212090002_seg02_cupons_publicos_so_ativos.sql
LEITURA=supabase/conferencia/leituras/politicas-public-homolog-20261209.csv
NOME="politicas-teste-$$"; TMP="$(mktemp -d)"
trap 'docker rm -f "$NOME" >/dev/null 2>&1; rm -rf "${TMP:?}"' EXIT
docker version >/dev/null 2>&1 || { echo "Bail out! Docker não está rodando"; exit 1; }
docker run -d --rm --name "$NOME" -e POSTGRES_PASSWORD=teste-local -v "$RAIZ_W:/repo:ro" postgres:17 >/dev/null \
  || { echo "Bail out! não subiu o postgres:17"; exit 1; }
pronto=0
for _ in $(seq 1 60); do
  if docker logs "$NOME" 2>&1 | grep -q "PostgreSQL init process complete" \
     && docker exec "$NOME" psql -U postgres -XtAc "select 1" >/dev/null 2>&1; then pronto=1; break; fi
  sleep 1
done
[ $pronto = 1 ] || { echo "Bail out! o Postgres local não ficou pronto"; exit 1; }
sql() { docker exec -i "$NOME" psql -U postgres -X -q -v ON_ERROR_STOP=1 "$@"; }
inventario() { docker exec "$NOME" psql -U postgres -d "${1:-postgres}" -X -q --csv -v ON_ERROR_STOP=1 -f /repo/supabase/conferencia/politicas.sql | tr -d '\r'; }
guarda() { docker exec "$NOME" psql -U postgres -d "${1:-postgres}" -X -q -v ON_ERROR_STOP=1 -f /repo/supabase/conferencia/guarda-politicas-public.sql 2>&1; }
compara() { local a=(); for x in "$@"; do [ -e "$x" ] && x="$(cygpath -m "$x" 2>/dev/null || echo "$x")"; a+=("$x"); done; python -I scripts/banco/comparar-politicas.py "${a[@]}"; }
n=0; falhas=0
ok()  { n=$((n+1)); echo "ok $n - $1"; }
nok() { n=$((n+1)); falhas=$((falhas+1)); echo "not ok $n - $1"; [ -n "${2:-}" ] && sed 's/^/# /' <<<"$2" | tail -8; }
echo "TAP version 13"

sql <<'SQL' >/dev/null || { echo "Bail out! montagem"; exit 1; }
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create role authenticator login noinherit; grant anon, authenticated, service_role to authenticator;
create schema auth; create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create schema extensions;
SQL
# A 20261215090001 termina conferindo a loja matriz, que só existe na carga: linha sintética antes, apagada depois.
loja_onda() { # $1 = antes|depois, $2 = migration, resto = opções do psql
  local q="insert into catalogo.lojas (codigo, nome, taxa_servico) values ('CP-MATRIZ', 'Loja sintética da 20261215090001', 0.99)"; [ "$1" = depois ] && q="delete from catalogo.lojas where codigo = 'CP-MATRIZ' and nome = 'Loja sintética da 20261215090001'"
  [[ "$2" == 20261215090001_* ]] || return 0
  shift 2; sql "$@" -c "$q" >/dev/null || { echo "Bail out! loja sintética da 20261215090001"; exit 1; }
}
for m in $(ls supabase/migrations/ | grep -E '^[0-9]{14}_.+\.sql$' | sort); do
  loja_onda antes "$m"
  sql -1 -f "/repo/supabase/migrations/$m" >/dev/null 2>"$TMP/mig.err" || { echo "Bail out! migration $m: $(tail -2 "$TMP/mig.err")"; exit 1; }
  loja_onda depois "$m"
done
# Banco "pre": as mesmas migrations SEM a SEG-02 (o estado da homologação e da produção antes de aplicá-la).
docker exec "$NOME" createdb -U postgres pre || { echo "Bail out! createdb pre"; exit 1; }
sql -d pre <<'SQL' >/dev/null || { echo "Bail out! montagem pre"; exit 1; }
create schema auth; create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create schema extensions;
SQL
for m in $(ls supabase/migrations/ | grep -E '^[0-9]{14}_.+\.sql$' | sort); do
  [ "$m" = "$SEG02" ] && continue
  loja_onda antes "$m" -d pre
  sql -d pre -1 -f "/repo/supabase/migrations/$m" >/dev/null 2>"$TMP/mig.err" || { echo "Bail out! migration $m (pre): $(tail -2 "$TMP/mig.err")"; exit 1; }
  loja_onda depois "$m" -d pre
done

# ---- inventário e referência ------------------------------------------------------------------------------------------
inventario > "$TMP/inv.csv" || { echo "Bail out! o politicas.sql falhou"; exit 1; }
inventario pre > "$TMP/inv-pre.csv" || { echo "Bail out! o politicas.sql falhou (pre)"; exit 1; }
if [ "$GERAR" = --gerar ]; then cp "$TMP/inv.csv" "$REF"; cp "$TMP/inv-pre.csv" "$REF_PRE"; echo "# referências escritas em $REF e $REF_PRE a partir das migrations"; fi
if diff -q "$TMP/inv-pre.csv" <(tr -d '\r' < "$REF_PRE") >/dev/null; then ok "a referencia-politicas-pre-seg02.csv é igual ao inventário do banco sem a SEG-02"
else nok "a referencia-politicas-pre-seg02.csv está desatualizada" "$(diff "$TMP/inv-pre.csv" <(tr -d '\r' < "$REF_PRE"))"; fi
[ "$(grep -c '^public,' "$TMP/inv-pre.csv")" = 33 ] && ok "pré-aplicação: 33 políticas no public (8 tabelas x 4 + admins)" \
  || nok "pré-aplicação: o public não tem 33 políticas" "$(grep -c '^public,' "$TMP/inv-pre.csv")"
if diff -q "$TMP/inv.csv" <(tr -d '\r' < "$REF") >/dev/null; then ok "a referencia-politicas.csv é igual ao inventário do banco montado só das migrations"
else nok "a referencia-politicas.csv está desatualizada (rode com --gerar e revise o diff)" "$(diff "$TMP/inv.csv" <(tr -d '\r' < "$REF"))"; fi
head -1 "$TMP/inv.csv" | grep -qx 'schemaname,tablename,policyname,cmd,roles,permissive,qual,with_check' \
  && ok "o inventário tem as 8 colunas, com permissive e with_check" || nok "cabeçalho do inventário" "$(head -1 "$TMP/inv.csv")"
[ "$(grep -c '^public,' "$TMP/inv.csv")" = 34 ] && ok "34 políticas no public (8 tabelas x 4 + admins + a 2ª de SELECT de cupons da SEG-02)" \
  || nok "o public não tem 34 políticas" "$(grep -c '^public,' "$TMP/inv.csv")"
sem_coment="$(sed 's/--.*$//' supabase/conferencia/politicas.sql)"
if grep -qiE '^[[:space:]]*(insert|update|delete|merge|create|alter|drop|grant|revoke|truncate|copy|commit)\b' <<<"$sem_coment"; then
  nok "o politicas.sql tem comando de escrita"; else ok "o politicas.sql não tem comando de escrita e roda em transação READ ONLY"; fi

# ---- comparador -------------------------------------------------------------------------------------------------------
# Cada estado contra a própria referência exige ZERO diferenças. A leitura de 09/12 é da homologação sem a SEG-02 (pré).
saida="$(compara "$LEITURA" --referencia "$REF_PRE")"; rc=$?
[ $rc = 0 ] && grep -q '^zero diferenças (public; 33 políticas' <<<"$saida" \
  && ok "leitura do Alfredo de 09/12 (pg_policies do public) contra a referência PRÉ-aplicação: zero diferenças" || nok "leitura de 09/12 contra a referência pré" "$saida"
saida="$(compara "$TMP/inv-pre.csv" --referencia "$REF_PRE")"; rc=$?
[ $rc = 0 ] && grep -q '^zero diferenças (public e catalogo' <<<"$saida" && ok "inventário PRÉ-aplicação (public e catalogo) contra a referência pré: zero diferenças" \
  || nok "inventário pré contra a referência pré" "$saida"
# Teste de TRANSIÇÃO (o único lugar das 3 diferenças esperadas): pré contra pós = só as políticas de SELECT de cupons.
saida="$(compara "$REF_PRE" --referencia "$REF")"; rc=$?; saida="${saida//$'\r'/}"
esperado_seg02='FALTA   public.cupons "admin lê todos os cupons"
FALTA   public.cupons "leitura pública só de cupom ativo"
A MAIS  public.cupons "leitura pública" {'"'"'cmd'"'"': '"'"'SELECT'"'"', '"'"'roles'"'"': '"'"'{anon,authenticated}'"'"', '"'"'permissive'"'"': '"'"'PERMISSIVE'"'"', '"'"'qual'"'"': '"'"'true'"'"', '"'"'with_check'"'"': '"'"'null'"'"'}'
[ $rc = 1 ] && grep -q '^3 diferença(s) ' <<<"$(head -1 <<<"$saida")" && [ "$(tail -n +2 <<<"$saida")" = "$esperado_seg02" ] \
  && ok "transição pré → pós (SEG-02): exatamente as 3 diferenças das políticas de SELECT de cupons" \
  || nok "transição pré → pós (esperado só o delta da SEG-02)" "$saida"
saida="$(compara "$TMP/inv.csv")"; rc=$?
[ $rc = 0 ] && grep -q '^zero diferenças (public e catalogo' <<<"$saida" && ok "inventário PÓS-aplicação (public e catalogo) contra a referência pós: zero diferenças" \
  || nok "inventário completo contra a referência" "$saida"
caso() { # $1 descrição, $2 programa sed sobre a leitura, $3 padrão esperado na saída
  sed "$2" "$LEITURA" > "$TMP/mut.csv"; saida="$(compara "$TMP/mut.csv" --referencia "$REF_PRE")"; rc=$?
  [ $rc = 1 ] && grep -q "$3" <<<"$saida" && ok "comparador aponta: $1" || nok "comparador não apontou: $1" "$saida"
}
caso "política a mais (manual em cupons)" '$a cupons,anon lê cupons,SELECT,{anon},PERMISSIVE,true,null' 'A MAIS  public.cupons "anon lê cupons"'
caso "política faltando" '/^loja,leitura pública,/d' 'FALTA   public.loja "leitura pública"'
caso "permissive trocado" '/^cupons,leitura pública,/s/PERMISSIVE/RESTRICTIVE/' 'DIFERE  public.cupons "leitura pública" permissive'
caso "with_check trocado" '/^bairros,admin insere,/s/,( SELECT is_admin() AS is_admin)$/,true/' 'DIFERE  public.bairros "admin insere" with_check'
caso "roles trocados" '/^categorias,leitura pública,/s/"{anon,authenticated}"/{anon}/' 'DIFERE  public.categorias "leitura pública" roles'
caso "qual trocado" '/^produtos,admin apaga,/s/( SELECT is_admin() AS is_admin)/true/' 'DIFERE  public.produtos "admin apaga" qual'

# ---- guarda -----------------------------------------------------------------------------------------------------------
sem_coment="$(sed 's/--.*$//' supabase/conferencia/guarda-politicas-public.sql)"
grep -qx 'begin transaction read only;' supabase/conferencia/guarda-politicas-public.sql \
  && [ "$(grep -v '^ *$' supabase/conferencia/guarda-politicas-public.sql | tail -1)" = 'rollback;' ] \
  && ! grep -qiE '^[[:space:]]*(insert|update|delete|merge|create|alter|drop|grant|revoke|truncate|copy|commit)\b' <<<"$sem_coment" \
  && ok "a guarda abre READ ONLY, termina em ROLLBACK e não tem comando de escrita" || nok "a guarda não é só leitura"
[ ! -e supabase/correcoes/guarda-politicas-public.sql ] && ! grep -q guarda supabase/correcoes/SHA256SUMS \
  && ok "a guarda não está em supabase/correcoes/ (a ação corrigir não a aceita)" || nok "a guarda foi parar em supabase/correcoes/"
docker exec "$NOME" psql -U postgres -XAtc "select * from pg_policies order by 1,2,3" > "$TMP/antes.txt"
saida="$(guarda)"; rc=$?
docker exec "$NOME" psql -U postgres -XAtc "select * from pg_policies order by 1,2,3" > "$TMP/depois.txt"
[ $rc = 0 ] && grep -q 'guarda das políticas do public OK: 34' <<<"$saida" && ok "guarda OK no banco das migrations" || nok "guarda no banco das migrations" "$saida"
diff -q "$TMP/antes.txt" "$TMP/depois.txt" >/dev/null && ok "guarda é no-op: pg_policies igual antes e depois" || nok "a guarda mudou o pg_policies"
saida="$(guarda pre)"; rc=$?
[ $rc != 0 ] && grep -q 'lida, não esperada: cupons "leitura pública"' <<<"$saida" \
  && ok "a guarda (estado pós) FALHA no banco pré-aplicação, sem a SEG-02" || nok "guarda no banco pré-aplicação" "$saida"
sql -c 'create policy "anon lê cupons" on public.cupons for select to anon using (true)' >/dev/null
saida="$(guarda)"; rc=$?
[ $rc != 0 ] && grep -q 'lida, não esperada: cupons "anon lê cupons"' <<<"$saida" && ok "guarda FALHA com política manual a mais em cupons" || nok "guarda não pegou a política a mais" "$saida"
sql -c 'drop policy "anon lê cupons" on public.cupons' >/dev/null
sql -c 'alter policy "admin insere" on public.bairros with check (true)' >/dev/null
saida="$(guarda)"; rc=$?
[ $rc != 0 ] && grep -q 'lida, não esperada: bairros "admin insere" INSERT {authenticated} PERMISSIVE qual=null with_check=true' <<<"$saida" \
  && ok "guarda FALHA com with_check trocado" || nok "guarda não pegou o with_check" "$saida"
sql -c 'alter policy "admin insere" on public.bairros with check ((select public.is_admin()))' >/dev/null
sql -c 'drop policy "leitura pública" on public.loja; create policy "leitura pública" on public.loja as restrictive for select to anon, authenticated using (true)' >/dev/null
saida="$(guarda)"; rc=$?
[ $rc != 0 ] && grep -q 'lida, não esperada: loja "leitura pública" SELECT {anon,authenticated} RESTRICTIVE' <<<"$saida" \
  && ok "guarda FALHA com política RESTRICTIVE no lugar da PERMISSIVE" || nok "guarda não pegou o permissive" "$saida"

echo "1..$n"
[ $falhas = 0 ] || { echo "# $falhas falha(s)"; exit 1; }
