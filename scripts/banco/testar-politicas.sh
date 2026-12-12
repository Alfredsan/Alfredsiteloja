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
REF=supabase/conferencia/referencia-politicas.csv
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
inventario() { docker exec "$NOME" psql -U postgres -X -q --csv -v ON_ERROR_STOP=1 -f /repo/supabase/conferencia/politicas.sql | tr -d '\r'; }
guarda() { docker exec "$NOME" psql -U postgres -X -q -v ON_ERROR_STOP=1 -f /repo/supabase/conferencia/guarda-politicas-public.sql 2>&1; }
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
for m in $(ls supabase/migrations/ | grep -E '^[0-9]{14}_.+\.sql$' | sort); do
  sql -1 -f "/repo/supabase/migrations/$m" >/dev/null 2>"$TMP/mig.err" || { echo "Bail out! migration $m: $(tail -2 "$TMP/mig.err")"; exit 1; }
done

# ---- inventário e referência ------------------------------------------------------------------------------------------
inventario > "$TMP/inv.csv" || { echo "Bail out! o politicas.sql falhou"; exit 1; }
if [ "$GERAR" = --gerar ]; then cp "$TMP/inv.csv" "$REF"; echo "# referência escrita em $REF a partir das migrations"; fi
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
# A leitura de 09/12 é da homologação SEM a SEG-02 (12/12, não aplicada): ela tem de diferir da referência EXATAMENTE pelas
# políticas de SELECT de cupons (antes deste ajuste: zero diferenças). Qualquer outra diferença reprova.
saida="$(compara "$LEITURA")"; rc=$?; saida="${saida//$'\r'/}"
esperado_seg02='3 diferença(s) (public; referência 34, leitura 33):
FALTA   public.cupons "admin lê todos os cupons"
FALTA   public.cupons "leitura pública só de cupom ativo"
A MAIS  public.cupons "leitura pública" {'"'"'cmd'"'"': '"'"'SELECT'"'"', '"'"'roles'"'"': '"'"'{anon,authenticated}'"'"', '"'"'permissive'"'"': '"'"'PERMISSIVE'"'"', '"'"'qual'"'"': '"'"'true'"'"', '"'"'with_check'"'"': '"'"'null'"'"'}'
[ $rc = 1 ] && [ "$saida" = "$esperado_seg02" ] \
  && ok "leitura do Alfredo de 09/12 (homologação sem a SEG-02): só as 3 diferenças das políticas de SELECT de cupons" \
  || nok "leitura de 09/12 contra a referência (esperado só o delta da SEG-02)" "$saida"
saida="$(compara "$TMP/inv.csv")"; rc=$?
[ $rc = 0 ] && grep -q '^zero diferenças (public e catalogo' <<<"$saida" && ok "inventário completo (public e catalogo) contra a referência: zero diferenças" \
  || nok "inventário completo contra a referência" "$saida"
caso() { # $1 descrição, $2 programa sed sobre a leitura, $3 padrão esperado na saída
  sed "$2" "$LEITURA" > "$TMP/mut.csv"; saida="$(compara "$TMP/mut.csv")"; rc=$?
  [ $rc = 1 ] && grep -q "$3" <<<"$saida" && ok "comparador aponta: $1" || nok "comparador não apontou: $1" "$saida"
}
caso "política a mais (manual em cupons)" '$a cupons,anon lê cupons,SELECT,{anon},PERMISSIVE,true,null' 'A MAIS  public.cupons "anon lê cupons"'
caso "política faltando" '/^loja,leitura pública,/d' 'FALTA   public.loja "leitura pública"'
caso "permissive trocado" '/^bairros,leitura pública,/s/PERMISSIVE/RESTRICTIVE/' 'DIFERE  public.bairros "leitura pública" permissive'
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
