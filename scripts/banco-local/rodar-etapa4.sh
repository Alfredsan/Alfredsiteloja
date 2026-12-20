#!/usr/bin/env bash
# =====================================================================================================================
# Etapa 4 (03/12): migrations da Fase 1 + carga da staging + testes, num Postgres 17 LOCAL e descartável (Docker).
# Ponto de partida = o da homologação: backup da produção de 03/12 (schema do public + dados do cardápio, sem auth).
# NUNCA conecta no Supabase: não lê .env, não usa conexão remota. Apaga os containers no fim.
#
# Uso (Git Bash):
#   scripts/banco-local/rodar-etapa4.sh <pasta do backup> <pasta da staging db5986f> <pasta de saída>
#   - backup: roles.sql, schema-supabase-internos.sql, schema.sql, data.sql (fora do repositório)
#   - staging: os 22 CSVs de data/staging/2026-12-02 no commit db5986f da Produção (fora do repositório)
#
# Passos:
#   0) restaura o backup (sem dados do auth; public.admins fica vazio, como na homologação)
#   1) cria a vw_bairros_web_dono JÁ EXISTENTE e errada (LOGIN, BYPASSRLS, CREATEDB, CREATE em public)
#   2) PostgREST local + app: cardápio ANTES
#   3) migrations de supabase/migrations com versão > 20261116112829 (as 5 da Fase 1), cada uma numa transação
#   4) pgTAP: os 103 do contrato (docs/arquitetura/ddl-alvo-testes.sql) e os da Fase 1 (supabase/tests/fase1_migrations_test.sql)
#   5) carga duas vezes + impressão digital do catalogo e do public depois de cada uma (têm de ser iguais)
#   6) pgTAP da carga (supabase/tests/fase1_carga_test.sql)
#   7) app: cardápio DEPOIS e comparação com o de ANTES
#   8) cenário de falha: role já existente que quem roda a migration NÃO consegue corrigir → a migration da view falha
#   8b) cenário de falha (parecer GOV-01): role já existente COM UM MEMBRO → a migration da view recusa antes de mexer
#   8c) risco a conferir (GOV-01 sobre o #74): a migration da view rodada por quem NÃO é superusuário → vínculos que sobram
#   9) gabarito local da conferência pós-aplicação (supabase/conferencia/pos-aplicacao.sql, só leitura)
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
BACKUP="$1"; STAGING="$2"; SAIDA="$3"
RAIZ="$(cd "$(dirname "$0")/../.." && pwd -W)"   # caminho C:/... (o Docker Desktop precisa dele no -v)
REDE=etapa4-rede; PG=etapa4-pg; REST=etapa4-rest; PG2=etapa4-falha; PORTA=3911
mkdir -p "$SAIDA"; SAIDA_W="$(cygpath -m "$SAIDA")"   # o Node no Windows precisa do caminho C:/...
limpar() { docker rm -f $PG $REST $PG2 >/dev/null 2>&1; docker network rm $REDE >/dev/null 2>&1; }
limpar; trap limpar EXIT
psqlq() { docker exec -i $PG psql -U postgres -X -q -v ON_ERROR_STOP=1 "$@"; }

subir_pg() {  # $1 = nome do container
  docker run -d --name "$1" --network $REDE -e POSTGRES_PASSWORD=local-descartavel \
    -v "$BACKUP:/b:ro" -v "$STAGING:/stg:ro" -v "$RAIZ:/repo:ro" postgres:17 >/dev/null
  docker exec "$1" bash -c 'apt-get update -qq >/dev/null 2>&1 && apt-get install -y -qq postgresql-17-pgtap >/dev/null 2>&1'
  until docker exec "$1" pg_isready -U postgres -q 2>/dev/null; do sleep 1; done; sleep 2
}
restaurar() {  # $1 = container. Mesma base da homologação: public + cardápio, auth só a estrutura.
  docker exec "$1" bash -c '
    psql -U postgres -Xq -f /b/roles.sql >/dev/null 2>&1
    psql -U postgres -Xq -c "create schema if not exists extensions; create extension if not exists pgcrypto schema extensions; create extension if not exists \"uuid-ossp\" schema extensions;"
    psql -U postgres -Xq -f /b/schema-supabase-internos.sql >/dev/null 2>&1
    psql -U postgres -Xq -f /b/schema.sql >/dev/null 2>&1
    psql -U postgres -Xq -c "set session_replication_role = replica" -f /b/data.sql >/dev/null 2>&1
    psql -U postgres -Xq -c "delete from public.admins"'
}

echo "== commit testado: $(git -C "$RAIZ" rev-parse HEAD) · árvore $( [ -z "$(git -C "$RAIZ" status --porcelain --untracked-files=no)" ] && echo limpa || echo 'COM MUDANÇAS NÃO COMMITADAS' )"
docker network create $REDE >/dev/null
echo "== 0) restauração do backup de 03/12"
subir_pg $PG; restaurar $PG
psqlq -At -c "select 'categorias '||(select count(*) from public.categorias)||' · produtos '||(select count(*) from public.produtos)||' · grupos_opcoes '||(select count(*) from public.grupos_opcoes)||' · opcoes '||(select count(*) from public.opcoes)||' · loja '||(select count(*) from public.loja)||' · horarios '||(select count(*) from public.horarios)||' · bairros '||(select count(*) from public.bairros)||' · cupons '||(select count(*) from public.cupons)||' · admins '||(select count(*) from public.admins)||' · políticas '||(select count(*) from pg_policies where schemaname='public')"

echo "== 1) vw_bairros_web_dono criada ANTES, com atributos errados"
psqlq -c "create role vw_bairros_web_dono login bypassrls createdb password 'x'; grant create on schema public to vw_bairros_web_dono;"
psqlq -At -c "select 'antes: login='||rolcanlogin||' bypassrls='||rolbypassrls||' createdb='||rolcreatedb||' create_em_public='||has_schema_privilege(oid,'public','CREATE') from pg_roles where rolname='vw_bairros_web_dono'"

echo "== 2) PostgREST local e o cardápio que o app monta ANTES"
# Só neste banco local: o authenticator restaurado traz session_preload_libraries=supautils (biblioteca do Supabase).
psqlq -c "alter role authenticator reset all; alter role authenticator with login password 'local-descartavel'; grant anon to authenticator;" >/dev/null
subir_rest() {
  docker rm -f $REST >/dev/null 2>&1
  docker run -d --name $REST --network $REDE -p $PORTA:3000 \
    -e PGRST_DB_URI="postgres://authenticator:local-descartavel@$PG:5432/postgres" -e PGRST_DB_SCHEMAS=public \
    -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET=segredo-local-descartavel-com-32-caracteres postgrest/postgrest:v12.2.3 >/dev/null
  for i in $(seq 1 30); do curl -sf "http://localhost:$PORTA/categorias?select=id&limit=1" >/dev/null && return 0; sleep 1; done
  echo "PostgREST não subiu"; docker logs $REST | tail -5; return 1
}
subir_rest && (cd "$RAIZ" && npx tsx scripts/banco-local/cardapio-postgrest.ts salvar "http://localhost:$PORTA" "$SAIDA_W/app-antes.json")

echo "== 3) migrations da Fase 1 (cada arquivo numa transação)"
for f in $(ls "$RAIZ/supabase/migrations" | sort); do
  v=${f%%_*}; [ "$v" -le 20261116112829 ] && continue
  # A 20261215090001 termina conferindo a loja matriz, que só existe na carga: linha sintética antes, apagada depois.
  [[ "$f" == 20261215090001_* ]] && { psqlq -c "insert into catalogo.lojas (codigo, nome, taxa_servico) values ('CP-MATRIZ', 'Loja sintética da 20261215090001', 0.99)" >/dev/null || exit 3; }
  if psqlq -1 -f "/repo/supabase/migrations/$f" >/dev/null; then echo "  ok    $f"; else echo "  FALHOU $f"; exit 3; fi
  [[ "$f" == 20261215090001_* ]] && { psqlq -c "delete from catalogo.lojas where codigo = 'CP-MATRIZ' and nome = 'Loja sintética da 20261215090001'" >/dev/null || exit 3; }
done
psqlq -At -c "select 'depois: login='||rolcanlogin||' bypassrls='||rolbypassrls||' createdb='||rolcreatedb||' create_em_public='||has_schema_privilege(oid,'public','CREATE') from pg_roles where rolname='vw_bairros_web_dono'"

echo "== 4a) pgTAP do contrato (docs/arquitetura/ddl-alvo-testes.sql)"
psqlq -At -f /repo/docs/arquitetura/ddl-alvo-testes.sql > "$SAIDA/tap-contrato.txt" 2>&1
grep -E '^(not ok|# )' "$SAIDA/tap-contrato.txt" | head -20; tail -1 "$SAIDA/tap-contrato.txt"
echo "   $(grep -c '^ok ' "$SAIDA/tap-contrato.txt") ok · $(grep -c '^not ok' "$SAIDA/tap-contrato.txt") not ok"
echo "== 4b) pgTAP da Fase 1 (supabase/tests/fase1_migrations_test.sql)"
psqlq -At -f /repo/supabase/tests/fase1_migrations_test.sql > "$SAIDA/tap-fase1.txt" 2>&1
grep -E '^(not ok|# )' "$SAIDA/tap-fase1.txt" | head -20
echo "   $(grep -c '^ok ' "$SAIDA/tap-fase1.txt") ok · $(grep -c '^not ok' "$SAIDA/tap-fase1.txt") not ok"

digital() {  # impressão digital de todas as tabelas do catalogo e do public (contagem + md5 do conteúdo ordenado)
  psqlq -At <<'SQL'
do $$ declare r record; n bigint; h text; begin
  create temp table if not exists digital (tabela text, linhas bigint, md5 text); truncate digital;
  for r in select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname in ('catalogo', 'public') and c.relkind = 'r' order by 1, 2 loop
    execute format('select count(*), md5(coalesce(string_agg(t::text, %L order by t::text), %L)) from %I.%I t', '|', '', r.nspname, r.relname) into n, h;
    insert into digital values (r.nspname || '.' || r.relname, n, h);
  end loop; end $$;
select tabela || ' ' || linhas || ' ' || md5 from digital order by tabela;
SQL
}
echo "== 5) carga da staging, duas vezes"
psqlq -1 -v dir=/stg -f /repo/supabase/carga/carga_staging.sql > "$SAIDA/carga-1.txt" 2>&1 && echo "  carga 1: ok" || { echo "  carga 1: FALHOU"; cat "$SAIDA/carga-1.txt"; exit 4; }
digital > "$SAIDA/digital-1.txt"
psqlq -1 -v dir=/stg -f /repo/supabase/carga/carga_staging.sql > "$SAIDA/carga-2.txt" 2>&1 && echo "  carga 2: ok" || { echo "  carga 2: FALHOU"; cat "$SAIDA/carga-2.txt"; exit 4; }
digital > "$SAIDA/digital-2.txt"
cat "$SAIDA/carga-2.txt"
if diff -q "$SAIDA/digital-1.txt" "$SAIDA/digital-2.txt" >/dev/null; then
  echo "  IDEMPOTENTE: as $(wc -l < "$SAIDA/digital-1.txt") tabelas de catalogo e public têm contagem e conteúdo iguais depois da 1ª e da 2ª carga"
else echo "  NÃO IDEMPOTENTE:"; diff "$SAIDA/digital-1.txt" "$SAIDA/digital-2.txt"; fi

echo "== 5b) staging com ids diferentes para as mesmas linhas (1 preço e 1 fornecedor): a carga tem de PARAR sem duplicar"
docker exec $PG bash -c 'rm -rf /tmp/stg-ids && cp -r /stg /tmp/stg-ids \
  && sed -i "2s/^[^,]*/11111111-1111-5111-8111-111111111111/" /tmp/stg-ids/10_precos_produto_canal.csv \
  && sed -i "2s/^[^,]*/22222222-2222-5222-8222-222222222222/" /tmp/stg-ids/04_fornecedores.csv'
if psqlq -1 -v dir=/tmp/stg-ids -f /repo/supabase/carga/carga_staging.sql > "$SAIDA/carga-ids.txt" 2>&1; then
  echo "  ERRO: a carga com ids trocados passou"
else
  echo "  recusada: $(grep -o 'carga parada:.*' "$SAIDA/carga-ids.txt" | head -1)"
fi
digital > "$SAIDA/digital-3.txt"
diff -q "$SAIDA/digital-2.txt" "$SAIDA/digital-3.txt" >/dev/null && echo "  nada gravado: as 33 tabelas seguem iguais às da 2ª carga" || echo "  ERRO: algo mudou"

echo "== 6) pgTAP da carga (supabase/tests/fase1_carga_test.sql)"
psqlq -At -f /repo/supabase/tests/fase1_carga_test.sql > "$SAIDA/tap-carga.txt" 2>&1
grep -E '^(not ok|# )' "$SAIDA/tap-carga.txt" | head -20
echo "   $(grep -c '^ok ' "$SAIDA/tap-carga.txt") ok · $(grep -c '^not ok' "$SAIDA/tap-carga.txt") not ok"

echo "== 7) o cardápio que o app monta DEPOIS (migrations + carga)"
subir_rest && (cd "$RAIZ" && npx tsx scripts/banco-local/cardapio-postgrest.ts salvar "http://localhost:$PORTA" "$SAIDA_W/app-depois.json" \
  && npx tsx scripts/banco-local/cardapio-postgrest.ts comparar "$SAIDA_W/app-antes.json" "$SAIDA_W/app-depois.json")

echo "== 8) cenário de falha: a role já existe e quem roda a migration não consegue corrigi-la"
docker rm -f $REST >/dev/null 2>&1
subir_pg $PG2; restaurar $PG2
docker exec -i $PG2 psql -U postgres -X -q -v ON_ERROR_STOP=1 <<'SQL'
create role vw_bairros_web_dono superuser nologin;   -- superusuário: só outro superusuário altera
create role migrador createrole nologin;             -- como o postgres do Supabase: CREATEROLE, sem superusuário
SQL
for f in 20261203200001_catalogo_base.sql 20261203200002_catalogo_complementares.sql; do
  docker exec $PG2 psql -U postgres -X -q -v ON_ERROR_STOP=1 -1 -f "/repo/supabase/migrations/$f" >/dev/null
done
docker exec $PG2 psql -U postgres -X -q -c "grant all on schema catalogo, public to migrador; grant all on all tables in schema catalogo to migrador;" >/dev/null
docker exec $PG2 bash -c '{ echo "set role migrador;"; cat /repo/supabase/migrations/20261203200003_vw_bairros_web.sql; } | psql -U postgres -X -q -v ON_ERROR_STOP=1 -1 2>&1' | sed 's/^/  /'
echo "  saída do psql: a migration $( docker exec $PG2 psql -U postgres -XAt -c "select case when to_regclass('public.vw_bairros_web') is null then 'NÃO criou a view (voltou atrás)' else 'criou a view' end" )"
docker exec $PG2 psql -U postgres -XAt -c "select '  role continua: superuser='||rolsuper from pg_roles where rolname='vw_bairros_web_dono'"

echo "== 8b) cenário de falha (parecer GOV-01): a role já existe, com um membro; quem roda a migration CONSEGUIRIA corrigi-la"
docker exec -i $PG2 psql -U postgres -X -q -v ON_ERROR_STOP=1 <<'SQL'
alter role vw_bairros_web_dono nosuperuser login;      -- atributo errado: se a migration chegasse ao ALTER, viraria NOLOGIN
create role membro_preexistente nologin;
grant vw_bairros_web_dono to membro_preexistente;
SQL
docker exec $PG2 bash -c 'psql -U postgres -X -q -v ON_ERROR_STOP=1 -1 -f /repo/supabase/migrations/20261203200003_vw_bairros_web.sql 2>&1' | sed 's/^/  /'
docker exec $PG2 psql -U postgres -XAt -c "select '  view: '||coalesce((select pg_get_userbyid(relowner)::text from pg_class where oid = to_regclass('public.vw_bairros_web')), 'NÃO criada (voltou atrás)')
  ||' · role: login='||rolcanlogin||' (o ALTER não ficou)'
  ||' · membro_preexistente continua membro: '||exists(select 1 from pg_auth_members m join pg_roles u on u.oid = m.member where m.roleid = r.oid and u.rolname = 'membro_preexistente')
  ||' · políticas da view no catalogo: '||(select count(*) from pg_policies where schemaname = 'catalogo' and policyname like '%view_publica')
  from pg_roles r where rolname = 'vw_bairros_web_dono'"

echo "== 8c) risco a conferir na homologação (GOV-01 sobre o #74): a migration rodada por quem NÃO é superusuário"
echo "   (como o postgres do Supabase: CREATEROLE, sem superusuário). Quantos vínculos da vw_bairros_web_dono sobram?"
docker exec -i $PG2 psql -U postgres -X -q -v ON_ERROR_STOP=1 <<'SQL'
drop role membro_preexistente;
drop role vw_bairros_web_dono;                               -- os cenários 8 e 8b voltaram atrás; ela não é dona de nada
-- Como no Supabase, quem roda a migration é dono dos esquemas e das tabelas que ela toca (cria a view em public,
-- repassa CREATE em public, dá grant e cria política em catalogo.bairros e catalogo.lojas).
alter schema catalogo owner to migrador;
alter schema public   owner to migrador;
alter table catalogo.bairros owner to migrador;
alter table catalogo.lojas   owner to migrador;
SQL
docker exec $PG2 bash -c '{ echo "set role migrador;"; cat /repo/supabase/migrations/20261203200003_vw_bairros_web.sql; } | psql -U postgres -X -q -v ON_ERROR_STOP=1 -1 2>&1' | sed 's/^/  /'
docker exec $PG2 psql -U postgres -XAt -c "select '  view: dono='||coalesce((select pg_get_userbyid(relowner)::text from pg_class where oid = to_regclass('public.vw_bairros_web')), 'NÃO criada')
  ||' · vínculos da vw_bairros_web_dono depois da migration: '||(select count(*) from pg_auth_members m where m.roleid = r.oid or m.member = r.oid)
  ||coalesce(' · '||(select string_agg(format('%s membro (concedido por %s, admin=%s, inherit=%s, set=%s)', pg_get_userbyid(m.member), pg_get_userbyid(m.grantor),
                       m.admin_option, m.inherit_option, m.set_option), '; ') from pg_auth_members m where m.roleid = r.oid), '')
  from pg_roles r where rolname = 'vw_bairros_web_dono'"
echo "   (rodada como superusuário, passo 3, a mesma migration deixa 0 vínculos: ver 3c/3e no passo 9)"

echo "== 9) gabarito LOCAL da conferência pós-aplicação (supabase/conferencia/pos-aplicacao.sql; só leitura)"
psqlq -At -f /repo/supabase/conferencia/pos-aplicacao.sql > "$SAIDA/conferencia-local.txt" 2>&1 && echo "  ok: $(wc -l < "$SAIDA/conferencia-local.txt") linhas em conferencia-local.txt" || { echo "  FALHOU"; tail -5 "$SAIDA/conferencia-local.txt"; }
echo "== fim (containers apagados)"
