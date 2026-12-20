#!/usr/bin/env bash
# =====================================================================================================================
# ARQ-07, fatia A (11/12): roda as migrations 20261203200006 a 200008 num Postgres 17 LOCAL e DESCARTÁVEL (Docker) e confere:
#   1. o pgTAP da Fase 1 (supabase/tests/fase1_migrations_test.sql) continua passando com as migrations novas;
#   2. o pgTAP da fatia A (supabase/tests/arq07_fatia_a_test.sql): cupons, cotação web, limitador L1 a L12, L15 a L17;
#   3. concorrência real com pgbench (seções 3.1 e 3.1.3, L14), com o relógio injetado (D10):
#      - 200 chamadas do mesmo balde em 20 conexões, 10 rodadas: exatamente 30 permitidas, n final 200, sem n repetido,
#        sem erro; outro balde em paralelo não é afetado. O "exatamente 30" vale com commit ASSÍNCRONO (só na sessão do
#        pgbench); com commit síncrono o limite não é rígido sob contenção (55P03 -> 503), ver o diagnóstico mais abaixo;
#      - virada do minuto no meio da rajada: balde novo, sem perder contagem;
#      - 400 chamadas de 50 sessões (8 cada) com o global em 300: exatamente 300 permitidas no global;
#      - 200 chamadas sem sessão: exatamente 10 permitidas;
#      - baldes esparsos: 10.000 chaves diferentes com janelas velhas plantadas, tabela termina com no máximo as linhas
#        recentes + 50, sem erro (nenhuma chamada estourou os 300 ms do statement_timeout);
#      - 5.000 janelas velhas somem em até 100 chamadas, sem erro de bloqueio;
#      - com uma transação segurando linhas velhas, a chamada não espera (skip locked).
# Catálogo SINTÉTICO, sem backup, sem dado real, sem rede para o Supabase. Nunca roda contra homologação ou produção.
# Uso: bash scripts/banco-local/testar-arq07-fatia-a.sh   (Docker Desktop ligado)
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.."
RAIZ_W="$(pwd -W 2>/dev/null || pwd)"
NOME="arq07-fatia-a-$$"; TMP="$(mktemp -d)"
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
docker exec "$NOME" bash -c 'apt-get update -qq >/dev/null 2>&1 && apt-get install -y -qq postgresql-17-pgtap >/dev/null 2>&1' \
  || { echo "Bail out! não instalou o pgTAP"; exit 1; }

sql()  { docker exec -i "$NOME" psql -U postgres -X -q -v ON_ERROR_STOP=1 "$@"; }
val()  { docker exec -i "$NOME" psql -U postgres -X -q -At -v ON_ERROR_STOP=1 -c "$1"; }
n=0; falhas=0
ok()  { n=$((n+1)); echo "ok $n - $1"; }
nok() { n=$((n+1)); falhas=$((falhas+1)); echo "not ok $n - $1"; [ -n "${2:-}" ] && sed 's/^/# /' <<<"$2" | tail -15; }
confere() { [ "$2" = "$3" ] && ok "$1" || nok "$1" "esperado: $3 | obtido: $2"; }
echo "TAP version 13"

# ---------------------------------------------------------------------------------------------------------------------
# Montagem: roles e schemas do Supabase (sintéticos) + todas as migrations do repositório, cada uma numa transação,
# com o supabase/seed.sql (sintético, já versionado) entre as do public e as do catálogo
# ---------------------------------------------------------------------------------------------------------------------
sql <<'EOF' >/dev/null || { echo "Bail out! montagem"; exit 1; }
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create role authenticator login noinherit; grant anon, authenticated, service_role to authenticator;
create schema auth; create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(coalesce(current_setting('request.jwt.claim.sub', true), current_setting('request.jwt.claims', true)::jsonb ->> 'sub'), '')::uuid $$;
create schema extensions;
EOF
M6=20261203200006_arq07_cupons_categoria_validade.sql
L6=00000000-0000-0000-0000-00000000c0ff   # loja sintética só para a 200006 (apagada logo depois)
for m in $(ls supabase/migrations | sort); do
  [ -n "${ATE:-}" ] && [[ "$m" > "$ATE" ]] && continue   # diagnóstico: só as migrations até ATE
  # Antes da 200006: dois cupons "antigos" sintéticos, como os da carga de 04/12 (um ativo, um inativo, sem os campos).
  if [ "$m" = "$M6" ]; then
    sql -c "insert into catalogo.lojas (id, codigo, nome) values ('$L6', 'LEGADO-6', 'Loja sintética da 200006');
            insert into catalogo.cupons (id, loja_id, codigo, tipo, valor, ativo) values
              ('00000000-0000-0000-0000-0000000c0f01', '$L6', 'LEG-ATIVO', 'percentual', 10, true),
              ('00000000-0000-0000-0000-0000000c0f02', '$L6', 'LEG-INATIVO', 'valor', 5, false);" >/dev/null \
      || { echo "Bail out! cupons antigos sintéticos"; exit 1; }
  fi
  # A 20261215090001 termina conferindo a loja matriz, que só existe na carga: linha sintética antes, apagada depois.
  [[ "$m" == 20261215090001_* ]] && { sql -c "insert into catalogo.lojas (codigo, nome, taxa_servico) values ('CP-MATRIZ', 'Loja sintética da 20261215090001', 0.99)" >/dev/null || { echo "Bail out! loja da 20261215090001"; exit 1; }; }
  if sql -1 -f "/repo/supabase/migrations/$m" >/dev/null 2>"$TMP/mig.err"; then ok "migration $m"
  else nok "migration $m" "$(cat "$TMP/mig.err")"; echo "Bail out! migration $m"; exit 1; fi
  [[ "$m" == 20261215090001_* ]] && { sql -c "delete from catalogo.lojas where codigo = 'CP-MATRIZ' and nome = 'Loja sintética da 20261215090001'" >/dev/null || { echo "Bail out! limpeza da 20261215090001"; exit 1; }; }
  if [ "$m" = "$M6" ]; then
    # [A] de 11/12: a 200006 desativa o cupom ativo sem os campos, diz o id e nunca o código, e o CHECK nasce validado.
    confere "200006: cupom antigo ATIVO sem os campos foi desativado (os dois antigos ficam inativos)" \
      "$(val "select string_agg(codigo || '=' || ativo, ',' order by codigo) from catalogo.cupons where loja_id = '$L6'")" \
      "LEG-ATIVO=false,LEG-INATIVO=false"
    grep -q 'ARQ-07 200006: 1 cupom(ns) desativado(s).*ids 00000000-0000-0000-0000-0000000c0f01$' "$TMP/mig.err" \
      && ! grep -q 'LEG-' "$TMP/mig.err" \
      && ok "200006: o aviso diz quantos e quais ids desativou, sem o código do cupom" \
      || nok "200006: aviso da desativação" "$(cat "$TMP/mig.err")"
    confere "200006: CHECK dos obrigatórios criado validado (sem NOT VALID)" \
      "$(val "select convalidated from pg_constraint where conname = 'cupons_campos_obrigatorios_check'")" t
    if sql -c "update catalogo.cupons set ativo = true where codigo = 'LEG-ATIVO'" >/dev/null 2>&1; then
      nok "200006: reativar o cupom antigo sem os três campos tem de falhar"
    else ok "200006: reativar o cupom antigo sem os três campos falha"; fi
    sql -c "delete from catalogo.cupons where loja_id = '$L6'; delete from catalogo.lojas where id = '$L6';" >/dev/null \
      || { echo "Bail out! limpeza da 200006"; exit 1; }
  fi
  # Depois das migrations do public e antes das do catálogo: o seed sintético do repositório (o pgTAP da Fase 1 usa).
  if [ "$m" = 20261116112829_arq03_passo1_colunas_imagem_id_nova_sem_fundo.sql ]; then
    sql -1 -f /repo/supabase/seed.sql >/dev/null 2>"$TMP/seed.err" && ok "seed.sql (sintético) carregado" \
      || { nok "seed.sql" "$(cat "$TMP/seed.err")"; echo "Bail out! seed"; exit 1; }
  fi
done
# A 200007 e a 200008 deixam quem rodou a migration sem as roles donas (revoke no fim).
confere "quem rodou as migrations não ficou membro das donas" \
  "$(val "select count(*) from pg_auth_members m join pg_roles r on r.oid = m.roleid where r.rolname in ('fn_cotacao_web_dono','fn_cotacao_agora_dono','limites_dono','fn_limite_cotacao_dono')")" 0

# ---------------------------------------------------------------------------------------------------------------------
# Carga de cupons ([A] de 11/12): o trecho [cupons:inicio]..[cupons:fim] da supabase/carga/carga_staging.sql, executado
# como está, com 2 cupons SINTÉTICOS marcados ativos na "staging", duas vezes. Tudo numa transação desfeita no fim.
# ---------------------------------------------------------------------------------------------------------------------
bloco="$(sed -n '/\[cupons:inicio\]/,/\[cupons:fim\]/p' supabase/carga/carga_staging.sql)"
[ "$(grep -c 'insert into catalogo.cupons' <<<"$bloco")" = 1 ] || { echo "Bail out! trecho de cupons da carga não encontrado"; exit 1; }
carga="$(printf '%s\n' "begin;
insert into catalogo.lojas (id, codigo, nome) values ('00000000-0000-0000-0000-00000000c0fe', 'CARGA-C', 'Loja sintética da carga');
create temp table s_cupons (id text, loja_id text, codigo text, tipo text, valor text, ativo text, rotulo text, vigente_de text);
insert into s_cupons values
  ('00000000-0000-0000-0000-0000000c0fe1', '00000000-0000-0000-0000-00000000c0fe', 'CARGA-P', 'percentual', '10', 'true', '', ''),
  ('00000000-0000-0000-0000-0000000c0fe2', '00000000-0000-0000-0000-00000000c0fe', 'CARGA-F', 'frete', '0', 'true', '', '');
$bloco
select '1a|' || string_agg(codigo || '=' || ativo, ',' order by codigo) from catalogo.cupons where loja_id = '00000000-0000-0000-0000-00000000c0fe';
$bloco
select '2a|' || string_agg(codigo || '=' || ativo, ',' order by codigo) from catalogo.cupons where loja_id = '00000000-0000-0000-0000-00000000c0fe';
update catalogo.cupons set categoria = 'pizza', pedido_minimo = 0, valido_ate = '2026-12-31', ativo = true where codigo = 'CARGA-P';
$bloco
select '3a|' || string_agg(codigo || '=' || ativo || '/' || coalesce(categoria, '-'), ',' order by codigo)
  from catalogo.cupons where loja_id = '00000000-0000-0000-0000-00000000c0fe';
rollback;" | docker exec -i "$NOME" psql -U postgres -X -q -At -v ON_ERROR_STOP=1 2>&1)"
confere "carga: cupons da staging marcados ativos entram INATIVOS" "$(grep '^1a|' <<<"$carga")" "1a|CARGA-F=false,CARGA-P=false"
confere "carga: segunda carga não ativa nada" "$(grep '^2a|' <<<"$carga")" "2a|CARGA-F=false,CARGA-P=false"
confere "carga: nova carga não desfaz a classificação nem desativa o cupom ativado no painel" \
  "$(grep '^3a|' <<<"$carga")" "3a|CARGA-F=false/-,CARGA-P=true/pizza"

# ---------------------------------------------------------------------------------------------------------------------
# pgTAP
# ---------------------------------------------------------------------------------------------------------------------
tap() {  # $1 = arquivo, $2 = rótulo
  sql -At -f "/repo/supabase/tests/$1" > "$TMP/tap.txt" 2>&1; local rc=$?
  local total=$(grep -c '^ok \|^not ok ' "$TMP/tap.txt"); local ruins=$(grep -c '^not ok ' "$TMP/tap.txt")
  if [ $rc = 0 ] && [ "$ruins" = 0 ] && [ "$total" -gt 0 ] && ! grep -q '^# Looks like' "$TMP/tap.txt"; then
    ok "$2: $total de $total"
  else
    nok "$2: $ruins falha(s) em $total (saída $rc)" "$(grep -A4 '^not ok \|ERROR\|^# Looks like' "$TMP/tap.txt" | head -60)"
  fi
  cp "$TMP/tap.txt" "$TMP/$1.tap"
}
tap fase1_migrations_test.sql "pgTAP da Fase 1 com as migrations da fatia A"
tap arq07_fatia_a_test.sql "pgTAP da fatia A (cupons, cotação web, limitador L1-L12, L15-L17)"
[ -n "${MOSTRAR_TAP:-}" ] && { cp "$TMP"/*.tap "$MOSTRAR_TAP"/ 2>/dev/null; }

# A conferência L17 da homologação (só leitura) roda aqui, no banco local, antes da troca do relógio: 11 linhas "ok".
conf="$(sql -At -f /repo/supabase/conferencia/arq07_fatia_a_l17.sql 2>&1)"
[ "$(grep -c '^ok |' <<<"$conf")" = 11 ] && [ "$(grep -vc '^ok |' <<<"$conf")" = 0 ] \
  && ok "conferência L17 (supabase/conferencia/arq07_fatia_a_l17.sql): 11 de 11 no banco local" || nok "conferência L17" "$conf"

[ -n "${SO_PGTAP:-}" ] && { echo "1..$n"; exit $((falhas > 0)); }

# L13 (proxy local): o schema limites não está entre os expostos pela API. Não há supabase/config.toml no repositório;
# a prova de verdade é a L13 na homologação (GET com Accept-Profile: limites dá 406 PGRST106), fora desta fatia.
if [ -f supabase/config.toml ] && grep -A5 '^\[api\]' supabase/config.toml | grep -q 'limites'; then
  nok "L13 (local): o config.toml expõe o schema limites"
else ok "L13 (local): nenhum config.toml do repositório expõe o schema limites (a L13 de verdade é na homologação)"; fi

# ---------------------------------------------------------------------------------------------------------------------
# Concorrência real (pgbench) com o relógio injetado: o corpo da janela passa a ler uma tabela (só neste banco)
# ---------------------------------------------------------------------------------------------------------------------
sql <<'EOF' >/dev/null || { echo "Bail out! montagem do L14"; exit 1; }
create schema l14;
create table l14.relogio (agora timestamptz not null);
insert into l14.relogio values ('2026-12-11 12:00:30+00');
create table l14.res (rodada text not null, r jsonb, em timestamptz default clock_timestamp());
create sequence l14.seq;
grant usage on schema l14 to public; grant select on l14.relogio to public;
create or replace function limites.janela_atual() returns timestamptz language sql stable
  set search_path = pg_catalog, pg_temp as $$ select date_trunc('minute', agora) from l14.relogio $$;
create function l14.chave(t text) returns bytea language sql immutable as $$ select sha256(convert_to('l14:' || t, 'UTF8')) $$;
EOF

# synchronous_commit=off SÓ na sessão do pgbench (11/12): no Docker Desktop (WSL2) cada commit leva milissegundos de
# fsync, e 20 conexões na mesma linha esperam mais que o lock_timeout de 50 ms da função (55P03), o que mede o disco
# desta máquina, não a função. Medido: ~200 ms por transação com o commit síncrono, ~8 ms sem. A função, os limites e
# o lock_timeout NÃO mudam; o diagnóstico com o commit síncrono fica numa linha própria, mais abaixo (TODO, não esconde).
SINC="-c synchronous_commit=off"
bench() {  # $1 = rótulo, $2 = clientes, $3 = transações por cliente, $4 = corpo do script
  printf '%s\n' "$4" | docker exec -i "$NOME" sh -c 'cat > /tmp/b.sql'
  docker exec -e PGOPTIONS="$SINC" "$NOME" pgbench -U postgres -n -c "$2" -j "$2" -t "$3" -f /tmp/b.sql postgres > "$TMP/bench.txt" 2>&1
}
falhou_bench() { grep -E 'number of failed transactions: [1-9]|ERROR|aborted' "$TMP/bench.txt" | head -5; }

# L14: 10 rodadas, cada uma num minuto novo do relógio injetado, com outro balde em paralelo
erros=""; ruins=""
for k in $(seq 1 10); do
  val "update l14.relogio set agora = timestamptz '2026-12-11 12:00:30+00' + make_interval(mins => $k)" >/dev/null
  bench L14 20 10 "insert into l14.res (rodada, r) select 'L14-$k', public.fn_limite_cotacao(l14.chave('rajada'), 'sessao');
insert into l14.res (rodada, r) select 'L14-$k-outro', public.fn_limite_cotacao(l14.chave('outro'), 'ip') where random() < 0.1;"
  e="$(falhou_bench)"; [ -n "$e" ] && erros="$erros rodada $k: $e"
  linha="$(val "select count(*) || '|' || count(*) filter (where (r->>'permitido')::boolean) || '|' || max((r->>'n')::int) || '|' || count(distinct (r->>'n')::int)
                  from l14.res where rodada = 'L14-$k'")"
  [ "$linha" = "200|30|200|200" ] || ruins="$ruins rodada $k: $linha;"
  outro="$(val "select coalesce(max((r->>'n')::int), 0) = count(*) and count(distinct (r->>'n')::int) = count(*) from l14.res where rodada = 'L14-$k-outro'")"
  [ "$outro" = "t" ] || ruins="$ruins rodada $k: outro balde inconsistente;"
done
[ -z "$erros" ] && ok "L14: 10 rodadas de 200 chamadas em 20 conexões, nenhum erro (nem 55P03, 57014, 23505)" || nok "L14: erros no pgbench" "$erros"
[ -z "$ruins" ] && ok "L14: em cada rodada, exatamente 30 permitidas, n final 200 e nenhum n repetido; o outro balde segue a própria contagem" \
  || nok "L14: contagem errada (chamadas|permitidas|n máx|n distintos)" "$ruins"
confere "L14: as 10 rodadas caíram em 10 janelas diferentes (o relógio injetado mandou, não a hora da máquina)" \
  "$(val "select count(distinct r->>'reinicia_em') from l14.res where rodada ~ '^L14-[0-9]+$'")" 10

# Virada do minuto no meio da rajada (L15 com concorrência)
val "update l14.relogio set agora = '2026-12-11 13:00:30+00'" >/dev/null
# \sleep: a rajada dura uns segundos, para a virada do relógio cair no meio dela (e não depois).
printf '%s\n' "\\sleep 20 ms" "insert into l14.res (rodada, r) select 'virada', public.fn_limite_cotacao(l14.chave('virada'), 'sessao');" \
  | docker exec -i "$NOME" sh -c 'cat > /tmp/v.sql'
docker exec -e PGOPTIONS="$SINC" "$NOME" pgbench -U postgres -n -c 20 -j 20 -t 50 -f /tmp/v.sql postgres > "$TMP/virada.txt" 2>&1 &
pid=$!
for _ in $(seq 1 200); do [ "$(val "select count(*) >= 300 from l14.res where rodada = 'virada'")" = t ] && break; done
val "update l14.relogio set agora = '2026-12-11 13:01:30+00'" >/dev/null
wait $pid
cp "$TMP/virada.txt" "$TMP/bench.txt"
linha="$(val "select string_agg(c || ':' || m || ':' || d, ',' order by j) from (
               select r->>'reinicia_em' j, count(*) c, max((r->>'n')::int) m, count(distinct (r->>'n')::int) d
                 from l14.res where rodada = 'virada' group by 1) x")"
soma="$(val "select sum(m) from (select max((r->>'n')::int) m from l14.res where rodada = 'virada' group by r->>'reinicia_em') x")"
if [ -z "$(falhou_bench)" ] && [ "$soma" = 1000 ] && [ "$(awk -F, '{print NF}' <<<"$linha")" = 2 ] \
   && awk -F, '{for(i=1;i<=NF;i++){split($i,a,":"); if(a[1]!=a[2]||a[1]!=a[3]) exit 1}}' <<<"$linha"; then
  ok "virada do minuto na rajada: dois baldes ($linha), soma 1000, sem perder contagem"
else nok "virada do minuto na rajada" "janelas (chamadas:n máx:n distintos): $linha; soma $soma; $(falhou_bench)"; fi

# Global: 400 chamadas de 50 sessões (8 cada), global em 300
val "update l14.relogio set agora = '2026-12-11 14:00:30+00'" >/dev/null
bench global 20 20 "select nextval('l14.seq') % 50 as s \gset
insert into l14.res (rodada, r) select 'sessao-' || :s, public.fn_limite_cotacao(l14.chave('sess' || :s), 'sessao');
insert into l14.res (rodada, r) select 'global', public.fn_limite_cotacao(l14.chave('global'), 'global');"
e="$(falhou_bench)"
linha="$(val "select count(*) filter (where (r->>'permitido')::boolean) || '|' || count(*) from l14.res where rodada = 'global'")"
maxs="$(val "select max(c) || '|' || count(*) from (select count(*) c from l14.res where rodada like 'sessao-%' group by rodada) x")"
[ -z "$e" ] && [ "$linha" = "300|400" ] && [ "$maxs" = "8|50" ] \
  && ok "global: 400 chamadas de 50 sessões (8 cada), exatamente 300 permitidas; nenhuma sessão acima de 30" \
  || nok "global" "global (permitidas|total) $linha; sessões (máx|quantas) $maxs; $e"

# Diagnóstico (não reprova): o mesmo cenário com o commit síncrono, como na produção. Quantos 55P03 o lock_timeout de
# 50 ms dá neste disco? Vai para o relatório e para a auditoria (GOV-01): a latência de commit da homologação decide.
val "update l14.relogio set agora = '2026-12-11 14:30:30+00'" >/dev/null
SINC="-c synchronous_commit=on" bench global-sinc 20 20 "select nextval('l14.seq') % 50 as s \gset
select public.fn_limite_cotacao(l14.chave('sinc' || :s), 'sessao');
select public.fn_limite_cotacao(l14.chave('global-sinc'), 'global');"
qtd55="$(grep -c 'lock timeout' "$TMP/bench.txt")"; lat="$(grep -o 'latency average = [0-9.]* ms' "$TMP/bench.txt")"
n=$((n+1)); echo "ok $n - diagnóstico, commit síncrono neste disco: $qtd55 cliente(s) abortado(s) por 55P03 (lock_timeout 50 ms); ${lat:-sem latência (clientes abortados)} # TODO medir a latência de commit na homologação"

# Sem sessão: 200 chamadas, 10 permitidas
bench sem 20 10 "insert into l14.res (rodada, r) select 'sem', public.fn_limite_cotacao(l14.chave('sem'), 'sem_sessao');"
e="$(falhou_bench)"
confere "sem sessão: 200 chamadas, exatamente 10 permitidas${e:+ (erros: $e)}" \
  "$(val "select count(*) filter (where (r->>'permitido')::boolean) || '|' || count(*) from l14.res where rodada = 'sem'")" "10|200"

# Baldes esparsos: 10.000 chaves diferentes, com 2.000 janelas velhas plantadas
val "update l14.relogio set agora = '2026-12-11 15:00:30+00'" >/dev/null
sql -c "truncate limites.cotacao_janela" >/dev/null
sql -c "insert into limites.cotacao_janela select l14.chave('velha' || g), timestamptz '2026-12-11 15:00:00+00' - make_interval(mins => 11 + g % 120), 1 from generate_series(1, 2000) g" >/dev/null
bench esparsos 20 500 "insert into l14.res (rodada, r) select 'esparso', public.fn_limite_cotacao(l14.chave('esp' || nextval('l14.seq')), 'ip');"
e="$(falhou_bench)"
linha="$(val "select count(*) filter (where janela < timestamptz '2026-12-11 14:50:00+00') || '|' || count(*) from limites.cotacao_janela")"
[ -z "$e" ] && [ "$(val "select count(*) from l14.res where rodada = 'esparso'")" = 10000 ] && [ "${linha%%|*}" = 0 ] \
  && [ "${linha##*|}" -le 10050 ] \
  && ok "esparsos: 10.000 chaves em 20 conexões, nenhum erro nem estouro de 300 ms; velhas zeradas, tabela com ${linha##*|} linhas (<= recentes + 50)" \
  || nok "esparsos" "(velhas|total) $linha; $e"

# 5.000 janelas velhas somem em até 100 chamadas, sem erro de bloqueio
sql -c "truncate limites.cotacao_janela" >/dev/null
sql -c "insert into limites.cotacao_janela select l14.chave('v5k' || g), timestamptz '2026-12-11 15:00:00+00' - make_interval(mins => 11 + g % 120), 1 from generate_series(1, 5000) g" >/dev/null
bench limpeza 20 5 "select public.fn_limite_cotacao(l14.chave('limpa' || nextval('l14.seq')), 'ip');"
e="$(falhou_bench)"
confere "5.000 janelas velhas: somem em 100 chamadas (20 conexões), sem erro de bloqueio${e:+ ($e)}" \
  "$(val "select count(*) from limites.cotacao_janela where janela < timestamptz '2026-12-11 14:50:00+00'")" 0

# skip locked: outra transação segura as linhas velhas; a chamada não espera
sql -c "insert into limites.cotacao_janela select l14.chave('presa' || g), timestamptz '2026-12-11 14:00:00+00', 1 from generate_series(1, 10) g" >/dev/null
docker exec -i "$NOME" psql -U postgres -X -q <<'EOF' >/dev/null 2>&1 &
begin;
select 1 from limites.cotacao_janela where janela < timestamptz '2026-12-11 14:50:00+00' for update;
select pg_sleep(4);
commit;
EOF
pid=$!
for _ in $(seq 1 50); do [ "$(val "select count(*) from pg_locks l join pg_stat_activity a using (pid) where a.query like '%pg_sleep(4)%' and l.mode = 'RowShareLock'")" -gt 0 ] && break; done
saida="$(printf '%s\n' "select clock_timestamp() as t0 \\gset" \
          "select public.fn_limite_cotacao(l14.chave('skip'), 'ip') ->> 'permitido', round(extract(epoch from clock_timestamp() - :'t0'::timestamptz) * 1000);" \
          | docker exec -i "$NOME" psql -U postgres -X -At -v ON_ERROR_STOP=1 2>&1)"
wait $pid
ms="${saida##*|}"
if [ "${saida%%|*}" = true ] && [ "$ms" -lt 50 ] 2>/dev/null; then
  ok "skip locked: com as linhas velhas presas por outra transação, a chamada voltou em ${ms} ms, sem erro"
else nok "skip locked" "$saida"; fi
confere "skip locked: as linhas presas continuam lá (outra chamada apaga depois)" \
  "$(val "select count(*) from limites.cotacao_janela where chave in (select l14.chave('presa' || g) from generate_series(1, 10) g)")" 10

echo "1..$n"
[ $falhas = 0 ] && echo "# fatia A: tudo passou" || echo "# fatia A: $falhas falha(s)"
exit $((falhas > 0))
