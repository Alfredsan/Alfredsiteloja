#!/usr/bin/env bash
# =====================================================================================================================
# Comparação de esquema (18/12, pedido do Alfredo; card DRIFT-HOM-01). NADA É ESCRITO NA HOMOLOGAÇÃO NEM NA PRODUÇÃO.
#
# Parte LOCAL (sempre): sobe um Postgres LOCAL e DESCARTÁVEL (imagem supabase/postgres já baixada, --network none, sem
#   porta publicada), aplica como "postgres" (como a plataforma) todas as migrations de origin/main e, por cima, as 3
#   migrations da onda com conteúdo real, lidas de origin/feat/onda1-dados:
#     20261215090001_arq07_etapa_b_pedidos_pagamentos.sql, 20261216000001_arq07_rpc_ponte_public.sql,
#     20261216000002_validacao_ponte.sql            (a 20261215234239 no repositório é só "select 1")
#   e tira o catálogo normalizado (esquema-catalogo.sql). Antes da onda planta UMA linha sintética em catalogo.lojas
#   (a validação final da 20261215090001 depende de dado da carga; ver abaixo).
#
# Parte HOMOLOGAÇÃO (só se HOMOLOG_DB_URL existir NO AMBIENTE DA SESSÃO; o script não lê .env*): conecta com
#   default_transaction_read_only=on (PGOPTIONS e, para o Session pooler, um psqlrc com SET) e abre cada transação READ ONLY; para se a guarda não
#   confirmar "on". Tira o mesmo catálogo (esquema, pg_policies, grants efetivos) e o histórico de
#   supabase_migrations.schema_migrations (o conteúdo fica só na pasta temporária, apagada no fim; sai só o hash e,
#   para a 20261215234239, a forma dos statements sem valores). Compara com o banco local por NOME e por
#   COMPORTAMENTO. Sem a variável, a parte é pulada e o script diz isso.
#
# A URL nunca é impressa nem passada na linha de comando (vai por "docker run -e HOMOLOG_DB_URL", herdada do ambiente).
# Uso:   bash scripts/banco-local/comparar-esquema-onda.sh            (Docker Desktop ligado)
# Saída: pasta em $SAIDA (padrão: temporária, impressa no fim) com local.tsv, homolog.tsv e os relatórios (.txt).
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.."
AQUI="scripts/banco-local"
IMG_LOCAL="public.ecr.aws/supabase/postgres:17.11.0.002"
IMG_CLIENTE="postgres:17"
ONDA_REF="origin/feat/onda1-dados"
ONDA=(20261215090001_arq07_etapa_b_pedidos_pagamentos.sql 20261216000001_arq07_rpc_ponte_public.sql 20261216000002_validacao_ponte.sql)
DETALHE=20261215234239
REF_EQUIV=20261216000001   # a DETALHE equivale a esta? (texto normalizado e nomes do que cria/concede)
SENHA="local-descartavel-$$"
NOME="comparar-esquema-$$"
PY="${PYTHON:-python}"
TMP="$(mktemp -d)"; TMP_W="$(cygpath -m "$TMP" 2>/dev/null || echo "$TMP")"
SAIDA="${SAIDA:-$(mktemp -d)}"; mkdir -p "$SAIDA"
trap 'docker rm -f "$NOME" >/dev/null 2>&1; rm -rf "${TMP:?}"' EXIT
falha() { echo "PAROU: $*"; exit 3; }
# Mascara o que pode sair numa mensagem de erro do psql: URL, senha, host completo (*.supabase.co/.com, pooler), usuário
# postgres.<ref>, a ref (a da própria URL, por literal, e qualquer sequência de 20 minúsculas) e endereços IPv4/IPv6.
mascara() {
  local ref=""
  if [ -n "${HOMOLOG_DB_URL:-}" ]; then
    ref="${HOMOLOG_DB_URL#*://}"; ref="${ref%%@*}"; ref="${ref%%:*}"; ref="${ref#postgres.}"
    case "$ref" in *[!a-z0-9]*|"") ref="";; esac
  fi
  sed -E -e 's#postgres(ql)?://[^[:space:]]+#<url oculta>#g' \
         -e 's#(password|senha)=[^[:space:]]+#\1=<oculta>#gI' \
         -e 's#[A-Za-z0-9.-]+\.supabase\.(co|com|net|in)#<host oculto>#g' \
         ${ref:+-e "s#${ref}#<ref oculta>#g"} \
         -e 's#postgres\.[a-z0-9]+#postgres.<ref oculta>#g' \
         -e 's#(^|[^a-z0-9])[a-z]{20}([^a-z0-9]|$)#\1<ref oculta>\2#g' \
         -e 's#([0-9]{1,3}\.){3}[0-9]{1,3}#<ip oculto>#g' \
         -e 's#[0-9a-fA-F]{0,4}(:[0-9a-fA-F]{0,4}){3,7}#<ip oculto>#g'
}

# Formato da URL conferido ANTES de ligar qualquer coisa (o valor nunca é impresso).
if [ -n "${HOMOLOG_DB_URL:-}" ]; then
  case "$HOMOLOG_DB_URL" in
    postgres://*@*|postgresql://*@*) ;;
    *) falha "HOMOLOG_DB_URL não tem o formato postgres[ql]://usuario:senha@host:porta/banco (valor não impresso); nada foi lido" ;;
  esac
fi
docker version >/dev/null 2>&1 || falha "Docker não está rodando"
for img in "$IMG_LOCAL" "$IMG_CLIENTE"; do
  docker image inspect "$img" >/dev/null 2>&1 || falha "imagem $img não está no computador (o script não baixa nada)"
done

# ---- arquivos: só leitura do git, sem checkout -----------------------------------------------------------------------
MAIN_SHA="$(git rev-parse origin/main)" || falha "origin/main"
ONDA_SHA="$(git rev-parse "$ONDA_REF")" || falha "$ONDA_REF"
mkdir -p "$TMP/main" "$TMP/onda" "$TMP/onda-todas"
git archive "$MAIN_SHA" supabase/migrations | tar -x -C "$TMP/main" --strip-components=2 || falha "git archive da main"
git archive "$ONDA_SHA" supabase/migrations | tar -x -C "$TMP/onda-todas" --strip-components=2 || falha "git archive da onda"
for m in "${ONDA[@]}"; do cp "$TMP/onda-todas/$m" "$TMP/onda/$m" || falha "$m não está em $ONDA_REF"; done
cp "$AQUI/esquema-catalogo.sql" "$TMP/catalogo.sql"
echo "main=${MAIN_SHA:0:7} ($(ls "$TMP/main" | grep -cE '^[0-9]{14}_.+\.sql$') migrations)  onda=$ONDA_REF ${ONDA_SHA:0:7} (${#ONDA[@]} migrations)"

# ---- PARTE LOCAL -----------------------------------------------------------------------------------------------------
docker run -d --rm --name "$NOME" --network none -e POSTGRES_PASSWORD="$SENHA" -v "$TMP_W:/m:ro" "$IMG_LOCAL" >/dev/null \
  || falha "não subiu o Postgres local"
pronto=0
for _ in $(seq 1 120); do
  docker exec "$NOME" psql -U supabase_admin -h localhost -d postgres -XtAc "select 1" >/dev/null 2>&1 && { pronto=1; break; }
  sleep 2
done
[ $pronto = 1 ] || falha "o Postgres local não ficou pronto"
psql_local() { docker exec -i -e PGPASSWORD="$SENHA" "$NOME" psql -U postgres -h localhost -d postgres -X -q -v ON_ERROR_STOP=1 "$@"; }

aplicadas=0
for m in $(ls "$TMP/main" | grep -E '^[0-9]{14}_.+\.sql$' | sort); do
  psql_local -1 -f "/m/main/$m" >/dev/null 2>"$TMP/mig.err" || falha "migration da main $m: $(tail -3 "$TMP/mig.err")"
  aplicadas=$((aplicadas+1))
done
# Semente SINTÉTICA mínima (só no banco local): a 20261215090001 termina com uma validação que lê a loja CP-MATRIZ e
# exige taxa_servico de 99 centavos. Na homologação essa linha veio da carga do catálogo (dados), que não é migration;
# num banco só com migrations a tabela está vazia e a validação falha. Planta-se só código, nome fictício e a taxa que
# a própria migration exige; nenhum dado real. Não muda o esquema (não entra no catálogo comparado).
psql_local -c "insert into catalogo.lojas (codigo, nome, taxa_servico) values ('CP-MATRIZ', 'Loja sintética (comparação local)', 0.99)" \
  >/dev/null 2>"$TMP/mig.err" || falha "semente sintética: $(tail -2 "$TMP/mig.err")"
for m in "${ONDA[@]}"; do
  psql_local -1 -f "/m/onda/$m" >/dev/null 2>"$TMP/mig.err" || falha "migration da onda $m: $(tail -3 "$TMP/mig.err")"
  aplicadas=$((aplicadas+1))
done
echo "local: $aplicadas migrations aplicadas num banco limpo, como postgres (sem superusuário)"

ESQUEMAS="$(psql_local -At -c "select string_agg(nspname, ',' order by nspname) from pg_namespace
  where nspname not like 'pg\_%' and nspname not in ('information_schema','auth','storage','extensions','graphql',
  'graphql_public','realtime','_realtime','supabase_functions','vault','pgbouncer','supabase_migrations','net','cron',
  'pgsodium','pgsodium_masks','_analytics','pgtle','topology','tiger','tiger_data')")" || falha "lista de esquemas"
echo "esquemas comparados: $ESQUEMAS"
psql_local -v esquemas="$ESQUEMAS" -f /m/catalogo.sql > "$SAIDA/local.tsv" 2>"$TMP/cat.err" || falha "catálogo local: $(tail -3 "$TMP/cat.err")"
echo "local: $(grep -vc '^guarda' "$SAIDA/local.tsv") fatos no catálogo; $(cut -f1,2 "$SAIDA/local.tsv" | sort -u | cut -f1 | sort | uniq -c | tr -s ' ' | tr '\n' ';')"

# ---- PARTE HOMOLOGAÇÃO -----------------------------------------------------------------------------------------------
if [ -z "${HOMOLOG_DB_URL:-}" ]; then
  echo "HOMOLOG_DB_URL não está definida nesta sessão: parte da homologação PULADA (só a parte local rodou)."
  echo "saída: $SAIDA"
  exit 0
fi
# Somente leitura em duas camadas, as duas por sessão: PGOPTIONS (conexão direta) e um psqlrc que roda
# "set default_transaction_read_only = on" antes de -c, -f ou stdin (o Session pooler/Supavisor não repassa PGOPTIONS).
# Sem -X, para o psqlrc rodar; o PSQLRC aponta só para esse arquivo. A guarda abaixo confere "on" antes de ler.
printf '%s\n' '\set ON_ERROR_STOP 1' 'set default_transaction_read_only = on;' > "$TMP/psqlrc-somente-leitura"
homolog() { # psql só leitura, num cliente descartável; a URL vem do ambiente
  docker run --rm -i -e HOMOLOG_DB_URL -e PGOPTIONS='-c default_transaction_read_only=on' \
    -e PSQLRC=/m/psqlrc-somente-leitura \
    -e PGAPPNAME=comparar-esquema-somente-leitura -v "$TMP_W:/m:ro" "$IMG_CLIENTE" \
    bash -c 'exec psql "$HOMOLOG_DB_URL" -q -v ON_ERROR_STOP=1 "$@"' _ "$@"
}
g="$(homolog -At -c "show default_transaction_read_only" 2>"$TMP/h.err")" || falha "conexão: $(tail -2 "$TMP/h.err" | mascara)"
[ "$g" = "on" ] || falha "a sessão da homologação não ficou somente leitura (default_transaction_read_only=$g); nada foi lido"
echo "homologação: sessão somente leitura confirmada"
homolog -v esquemas="$ESQUEMAS" -f /m/catalogo.sql > "$SAIDA/homolog.tsv" 2>"$TMP/h.err" \
  || falha "catálogo da homologação: $(tail -3 "$TMP/h.err" | mascara)"
grep -qx $'guarda\ttransacao\tread_only\ton' "$SAIDA/homolog.tsv" || falha "a transação do catálogo não estava READ ONLY"
homolog -At -F $'\t' > "$TMP/historico.tsv" 2>"$TMP/h.err" <<'SQL' || falha "histórico: $(tail -3 "$TMP/h.err" | mascara)"
begin transaction read only;
select m.version, coalesce(m.name, ''), coalesce(s.ord::text, ''),
       coalesce(translate(encode(convert_to(s.stmt, 'UTF8'), 'base64'), E'\n', ''), '')
from supabase_migrations.schema_migrations m
left join lateral unnest(m.statements) with ordinality s(stmt, ord) on true
order by 1, 3;
commit;
SQL

# Autoria registrada (SEM O VALOR): por versão, se created_by está vazio ou preenchido e um rótulo de identidade
# (id1, id2…) que só diz se as versões preenchidas têm a mesma identidade. Lido por to_jsonb para não falhar se a coluna
# não existir. O valor nunca sai do banco: só o rótulo do dense_rank.
homolog -At -F $'\t' > "$SAIDA/autoria.tsv" 2>"$TMP/h.err" <<'SQL' || echo "autoria: leitura indisponível ($(tail -1 "$TMP/h.err" | mascara))"
begin transaction read only;
with a as (
  select m.version, nullif(btrim(to_jsonb(m)->>'created_by'), '') as cb,
         (to_jsonb(m) ? 'created_by') as tem_coluna
  from supabase_migrations.schema_migrations m
)
select version,
       case when not tem_coluna then 'sem-coluna' when cb is null then 'vazio' else 'preenchido' end,
       case when cb is null then '' else 'id' || dense_rank() over (order by cb) end
from a order by version;
commit;
SQL
if [ -s "$SAIDA/autoria.tsv" ]; then
  echo "autoria (created_by) por versão, sem o valor:"
  awk -F'\t' '{printf "  %s  %s  %s\n", $1, $2, $3}' "$SAIDA/autoria.tsv"
  echo "  identidades distintas entre as preenchidas: $(awk -F'\t' '$3!=""{print $3}' "$SAIDA/autoria.tsv" | sort -u | wc -l)"
fi

# Cupons (SÓ NÚMEROS): a 20261215090001 desativou os cupons ativos com categoria, pedido mínimo ou validade vazios e
# avisou os ids só por NOTICE. Lendo hoje não dá para separar quem ela desativou de quem já estava inativo: o último
# número é o TETO do que ela pode ter desativado.
homolog -At -F $'\t' > "$SAIDA/cupons.tsv" 2>"$TMP/h.err" <<'SQL' || echo "cupons: contagem indisponível ($(tail -1 "$TMP/h.err" | mascara))"
begin transaction read only;
select count(*) as total,
       count(*) filter (where ativo) as ativos,
       count(*) filter (where not ativo) as inativos,
       count(*) filter (where not ativo and (categoria is null or pedido_minimo is null or valido_ate is null))
         as inativos_com_campo_vazio_teto_da_090001
from catalogo.cupons;
commit;
SQL
[ -s "$SAIDA/cupons.tsv" ] && awk -F'\t' '{print "cupons em catalogo.cupons: total="$1" ativos="$2" inativos="$3" inativos_com_campo_vazio(teto do que a 090001 desativou)="$4}' "$SAIDA/cupons.tsv"

"$PY" -I "$AQUI/comparar-esquema.py" "$SAIDA/local.tsv" "$SAIDA/homolog.tsv" | tee "$SAIDA/diferencas-esquema.txt"
# caminhos no formato do Windows: com MSYS_NO_PATHCONV=1 o Python nativo não entende /tmp/...
"$PY" -I "$AQUI/comparar-migrations.py" "$TMP_W/historico.tsv" "$TMP_W/main" "$TMP_W/onda-todas" "$DETALHE" "$REF_EQUIV" \
  | tee "$SAIDA/diferencas-migrations.txt"
echo "saída: $SAIDA"
echo "Fim do uso da homologação: a variável HOMOLOG_DB_URL pode sair da sessão (unset HOMOLOG_DB_URL)."
