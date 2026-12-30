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
# MODO --sequencia-main (20/12, para DEPOIS dos merges dos PRs 1 a 3): a sequência regularizada já está na main, então só as
#   migrations de origin/main são aplicadas, cada uma uma vez e em ordem; nada é lido de origin/feat/onda1-dados nem aplicado
#   por cima. A semente sintética entra logo antes da 20261215090001. Para antes de ligar o banco se faltar na main alguma
#   das 4 versões da onda ou se houver versão repetida. O script não faz git fetch: a referência é o origin/main que está no
#   computador, e o SHA completo sai na tela e em referencia.txt (nos dois modos), para conferir com o do GitHub.
#
# Parte HOMOLOGAÇÃO (só se HOMOLOG_DB_URL existir NO AMBIENTE DA SESSÃO; o script não lê .env*): conecta com
#   default_transaction_read_only=on (PGOPTIONS e, para o Session pooler, um psqlrc com SET) e abre cada transação READ ONLY; para se a guarda não
#   confirmar "on". Tira o mesmo catálogo (esquema, pg_policies, grants efetivos) e o histórico de
#   supabase_migrations.schema_migrations (o conteúdo fica só na pasta temporária, apagada no fim; sai só o hash e,
#   para a 20261215234239, a forma dos statements sem valores). Compara com o banco local por NOME e por
#   COMPORTAMENTO. Sem a variável, a parte é pulada e o script diz isso.
#
# ALVO (GOV-01, 19/12): antes de ligar qualquer coisa, o alvo-homolog.py confere que a URL é a da homologação conhecida; a
#   produção e qualquer alvo desconhecido são recusados sem conectar.
# SENHA (parecer do ChatGPT, 29/12; mesmo padrão do supabase-alvo.sh): a homologação é lida pelo psql desta máquina, com
#   caminho e SHA-256 fixos, TLS obrigatório e a conexão só no ambiente dele (PGHOST, PGUSER, PGPASSWORD...). Nada dela vai
#   para contêiner (a configuração dele guardaria a senha) nem para linha de comando. O Docker só roda o banco local.
# EVIDÊNCIA: tudo, inclusive os intermediários, fica numa pasta nova, restrita ao usuário e FORA de qualquer repositório.
#   Os intermediários (histórico em base64, erros brutos do psql) ficam em .intermediarios e são apagados no fim.
#
# Uso:   bash scripts/banco-local/comparar-esquema-onda.sh [--sequencia-main]            (Docker Desktop ligado)
#   SAIDA=<pasta>  opcional; nova ou vazia. Padrão: %LOCALAPPDATA%/chefe-paulista/evidencias/comparacao-<data>-<pid>
#                  (no Linux, $XDG_STATE_HOME ou ~/.local/state).
# Código de saída (e última linha "RESULTADO: ..."):
#   0 IGUAL      as duas comparações rodaram inteiras, sem nenhuma diferença
#   1 DIFERENTE  as duas comparações rodaram inteiras e há diferença (inclusive as já conhecidas: cada uma pede explicação)
#   2 ENTRADA    entrada recusada antes de conectar: argumento, URL, alvo ou pasta de evidência
#   3 PARCIAL    não rodou inteira (sem HOMOLOG_DB_URL, Docker parado, main sem a sequência regularizada, falha ou leitura
#                no meio): nada pode ser concluído
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.."
AQUI="scripts/banco-local"
IMG_LOCAL="public.ecr.aws/supabase/postgres:17.11.0.002"
# psql 18.6 do PostgreSQL instalado em Arquivos de Programas: o mesmo caminho e SHA-256 do supabase-alvo.sh (muda por PR)
PSQL_EXE="/c/Program Files/PostgreSQL/18/bin/psql.exe"
PSQL_SHA256=fde952534f520909c02db04675588ecb1da8d618b6e5c93e106f42a752daf720
ONDA_REF="origin/feat/onda1-dados"
ONDA=(20261215090001_arq07_etapa_b_pedidos_pagamentos.sql 20261216000001_arq07_rpc_ponte_public.sql 20261216000002_validacao_ponte.sql)
DETALHE=20261215234239
EXIGE_LOJA=20261215090001   # a validação final dela lê catalogo.lojas (ver semear)
REGULARIZADAS=("$EXIGE_LOJA" "$DETALHE" 20261216000001 20261216000002)   # o que a main precisa ter no --sequencia-main
REF_EQUIV=20261216000001   # a DETALHE equivale a esta? (texto normalizado e nomes do que cria/concede)
SENHA="local-descartavel-$$"
NOME="comparar-esquema-$$"
PY="${PYTHON:-python}"
falha() { echo "PAROU: $*"; echo "RESULTADO: PARCIAL (nada pode ser concluído)"; exit 3; }
entrada() { echo "RECUSADO: $*; nada foi lido"; echo "RESULTADO: ENTRADA"; exit 2; }
MODO=onda
case "$#:${1:-}" in 0:) ;; 1:--sequencia-main) MODO=sequencia-main ;; *) entrada "o único argumento aceito é --sequencia-main" ;; esac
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

# ---- 1. alvo: identificado ANTES de ligar qualquer coisa (nenhum valor é impresso) -----------------------------------
for v in ${!PG@}; do unset "$v"; done; unset v   # PGHOSTADDR, PGSERVICE... da sessão mudariam o alvo; nada disso vai ao Docker
H_HOST=""; H_PORTA=""; H_USUARIO=""; H_BANCO=""; H_SENHA=""
export -n HOMOLOG_DB_URL 2>/dev/null || true   # daqui em diante nenhum processo filho herda a URL
if [ -n "${HOMOLOG_DB_URL:-}" ]; then
  partes="$(HOMOLOG_DB_URL="$HOMOLOG_DB_URL" "$PY" -I "$AQUI/alvo-homolog.py" scripts/banco/supabase-alvo.sh 2>&1)" \
    || entrada "$(mascara <<<"$partes" | tail -1)"
  mapfile -t P <<<"$partes"
  [ "${#P[@]}" -eq 6 ] || entrada "alvo não identificado"
  H_HOST="${P[0]}"; H_PORTA="${P[1]}"; H_USUARIO="${P[2]}"; H_BANCO="${P[3]}"; H_SENHA="${P[5]}"
  unset partes P
  [ -f "$PSQL_EXE" ] || entrada "psql não encontrado em $PSQL_EXE (o script não baixa nem instala nada)"
  h="$(sha256sum < "$PSQL_EXE")" || entrada "não deu para ler o psql em $PSQL_EXE"
  [ "${h:0:64}" = "$PSQL_SHA256" ] || entrada "o psql em $PSQL_EXE não é o conferido (SHA-256 diferente)"
  echo "alvo: homologação conhecida (host, usuário e banco conferidos)"
fi

# ---- 2. evidência: pasta nova, restrita ao usuário e fora de qualquer repositório git --------------------------------
SAIDA="${SAIDA:-${LOCALAPPDATA:-${XDG_STATE_HOME:-$HOME/.local/state}}/chefe-paulista/evidencias/comparacao-$(date +%Y%m%d-%H%M%S)-$$}"
SAIDA="$(cygpath -u "$SAIDA" 2>/dev/null || echo "$SAIDA")"
case "$SAIDA" in /*) ;; *) entrada "SAIDA tem de ser um caminho absoluto" ;; esac
[ ! -L "$SAIDA" ] || entrada "a pasta de evidência é um link"
if [ -e "$SAIDA" ]; then
  [ -d "$SAIDA" ] && [ -z "$(ls -A "$SAIDA")" ] || entrada "a pasta de evidência já existe e não está vazia"
fi
existente="$SAIDA"; while [ ! -d "$existente" ]; do existente="$(dirname "$existente")"; done
existente="$(cd "$existente" && pwd -P)" || entrada "a pasta de evidência não pôde ser resolvida"
case "${existente,,}/" in */onedrive*/*) entrada "a pasta de evidência está no OneDrive (sincroniza com a nuvem)" ;; esac
d="$existente"
while :; do
  [ ! -e "$d/.git" ] || entrada "a pasta de evidência está dentro de um repositório git"
  [ "$d" != "$(dirname "$d")" ] || break
  d="$(dirname "$d")"
done
umask 077
mkdir -p "$SAIDA" || entrada "a pasta de evidência não pôde ser criada"
if command -v icacls >/dev/null 2>&1; then   # Windows: tira as permissões herdadas e deixa só o usuário atual
  icacls "$(cygpath -w "$SAIDA")" /inheritance:r /grant:r "$(whoami.exe 2>/dev/null | tr -d '\r' || whoami):(OI)(CI)F" >/dev/null 2>&1 \
    || entrada "não deu para restringir a pasta de evidência"
else
  chmod 700 "$SAIDA" || entrada "não deu para restringir a pasta de evidência"
fi
TMP="$SAIDA/.intermediarios"; mkdir "$TMP" || entrada "a pasta de intermediários não pôde ser criada"
TMP_W="$(cygpath -m "$TMP" 2>/dev/null || echo "$TMP")"; SAIDA_W="$(cygpath -m "$SAIDA" 2>/dev/null || echo "$SAIDA")"
trap 'docker rm -f "$NOME" >/dev/null 2>&1; rm -rf "${TMP:?}"' EXIT
echo "evidência: $SAIDA_W"

docker version >/dev/null 2>&1 || falha "Docker não está rodando"
docker image inspect "$IMG_LOCAL" >/dev/null 2>&1 || falha "imagem $IMG_LOCAL não está no computador (o script não baixa nada)"

# ---- arquivos: só leitura do git, sem checkout -----------------------------------------------------------------------
MAIN_SHA="$(git rev-parse origin/main)" || falha "origin/main"
printf 'modo=%s\nmain=%s\n' "$MODO" "$MAIN_SHA" > "$SAIDA/referencia.txt" || falha "referencia.txt"
echo "modo: $MODO; main usada como referência: $MAIN_SHA (origin/main deste computador, sem fetch)"
mkdir -p "$TMP/main" "$TMP/onda" "$TMP/onda-todas"
git archive "$MAIN_SHA" supabase/migrations | tar -x -C "$TMP/main" --strip-components=2 || falha "git archive da main"
if [ "$MODO" = onda ]; then
  ONDA_SHA="$(git rev-parse "$ONDA_REF")" || falha "$ONDA_REF"
  echo "onda=$ONDA_SHA" >> "$SAIDA/referencia.txt"
  git archive "$ONDA_SHA" supabase/migrations | tar -x -C "$TMP/onda-todas" --strip-components=2 || falha "git archive da onda"
  for m in "${ONDA[@]}"; do cp "$TMP/onda-todas/$m" "$TMP/onda/$m" || falha "$m não está em $ONDA_REF"; done
  echo "onda=$ONDA_REF ${ONDA_SHA:0:7} (${#ONDA[@]} migrations)"
else   # a pasta da onda fica vazia: nada dela é aplicado nem comparado
  versoes="$(ls "$TMP/main" | sed -nE 's/^([0-9]{14})_.+\.sql$/\1/p' | sort)"
  repetidas="$(uniq -d <<<"$versoes" | tr '\n' ' ')"
  [ -z "$repetidas" ] || falha "versão repetida na main: $repetidas"
  for v in "${REGULARIZADAS[@]}"; do
    grep -qx "$v" <<<"$versoes" || falha "a main ainda não tem a sequência regularizada: falta a $v"
  done
fi
cp "$AQUI/esquema-catalogo.sql" "$TMP/catalogo.sql"
echo "main=${MAIN_SHA:0:7} ($(ls "$TMP/main" | grep -cE '^[0-9]{14}_.+\.sql$') migrations)"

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

# Semente SINTÉTICA mínima (só no banco local): a 20261215090001 termina com uma validação que lê a loja CP-MATRIZ e
# exige taxa_servico de 99 centavos. Na homologação essa linha veio da carga do catálogo (dados), que não é migration;
# num banco só com migrations a tabela está vazia e a validação falha. Planta-se só código, nome fictício e a taxa que
# a própria migration exige; nenhum dado real. Não muda o esquema (não entra no catálogo comparado).
semear() {
  psql_local -c "insert into catalogo.lojas (codigo, nome, taxa_servico) values ('CP-MATRIZ', 'Loja sintética (comparação local)', 0.99)" \
    >/dev/null 2>"$TMP/mig.err" || falha "semente sintética: $(tail -2 "$TMP/mig.err")"
}
aplicadas=0
for m in $(ls "$TMP/main" | grep -E '^[0-9]{14}_.+\.sql$' | sort); do
  [ "$MODO:${m%%_*}" != "sequencia-main:$EXIGE_LOJA" ] || semear
  psql_local -1 -f "/m/main/$m" >/dev/null 2>"$TMP/mig.err" || falha "migration da main $m: $(tail -3 "$TMP/mig.err")"
  aplicadas=$((aplicadas+1))
done
if [ "$MODO" = onda ]; then
  semear
  for m in "${ONDA[@]}"; do
    psql_local -1 -f "/m/onda/$m" >/dev/null 2>"$TMP/mig.err" || falha "migration da onda $m: $(tail -3 "$TMP/mig.err")"
    aplicadas=$((aplicadas+1))
  done
fi
echo "local: $aplicadas migrations aplicadas num banco limpo, como postgres (sem superusuário)"

# Cada lado inventaria os PRÓPRIOS esquemas (esquema-catalogo.sql): nenhum recebe a lista do outro.
psql_local -f /m/catalogo.sql > "$SAIDA/local.tsv" 2>"$TMP/cat.err" || falha "catálogo local: $(tail -3 "$TMP/cat.err")"
echo "local: $(grep -vc '^guarda' "$SAIDA/local.tsv") fatos no catálogo; $(cut -f1,2 "$SAIDA/local.tsv" | sort -u | cut -f1 | sort | uniq -c | tr -s ' ' | tr '\n' ';')"

# ---- PARTE HOMOLOGAÇÃO -----------------------------------------------------------------------------------------------
if [ -z "${HOMOLOG_DB_URL:-}" ]; then
  echo "HOMOLOG_DB_URL não está definida nesta sessão: parte da homologação PULADA (só a parte local rodou)."
  echo "RESULTADO: PARCIAL (nada pode ser concluído sobre a homologação)"
  exit 3
fi
# Somente leitura em duas camadas, as duas por sessão: PGOPTIONS (conexão direta) e um psqlrc que roda
# "set default_transaction_read_only = on" antes de -c, -f ou stdin (o Session pooler/Supavisor não repassa PGOPTIONS).
# Sem -X, para o psqlrc rodar; o PSQLRC aponta só para esse arquivo. A guarda abaixo confere "on" antes de ler.
printf '%s\n' '\set ON_ERROR_STOP 1' 'set default_transaction_read_only = on;' > "$TMP/psqlrc-somente-leitura"
homolog() { # psql desta máquina, só leitura; a conexão vai só no ambiente dele. O sed tira o CR que o psql do Windows põe no fim da linha
  PGHOST="$H_HOST" PGPORT="$H_PORTA" PGUSER="$H_USUARIO" PGDATABASE="$H_BANCO" PGPASSWORD="$H_SENHA" PGSSLMODE=require \
  PGCONNECT_TIMEOUT=20 PGCLIENTENCODING=UTF8 PGOPTIONS='-c default_transaction_read_only=on' \
  PSQLRC="$TMP_W/psqlrc-somente-leitura" PGAPPNAME=comparar-esquema-somente-leitura \
    "$PSQL_EXE" -q -w -v ON_ERROR_STOP=1 "$@" | sed 's/\r$//'
}
parcial=0   # uma leitura secundária que falha não para o resto, mas impede concluir
g="$(homolog -At -c "show default_transaction_read_only" 2>"$TMP/h.err")" || falha "conexão: $(tail -2 "$TMP/h.err" | mascara)"
[ "$g" = "on" ] || falha "a sessão da homologação não ficou somente leitura (default_transaction_read_only=$g); nada foi lido"
echo "homologação: sessão somente leitura confirmada"
homolog -f "$TMP_W/catalogo.sql" > "$SAIDA/homolog.tsv" 2>"$TMP/h.err" \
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
homolog -At -F $'\t' > "$SAIDA/autoria.tsv" 2>"$TMP/h.err" <<'SQL' || { parcial=1; echo "autoria: leitura indisponível ($(tail -1 "$TMP/h.err" | mascara))"; }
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
homolog -At -F $'\t' > "$SAIDA/cupons.tsv" 2>"$TMP/h.err" <<'SQL' || { parcial=1; echo "cupons: contagem indisponível ($(tail -1 "$TMP/h.err" | mascara))"; }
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

# Os comparadores dizem 0 (igual), 1 (diferente) ou 2 (erro). Sem "| tee", que esconderia o código. O 0 e o 1 só valem
# com a linha de total no relatório, que é a última coisa que cada comparador escreve.
compara() { # relatório, linha final esperada, comando...
  local rel="$1" fim="$2" rc; shift 2
  "$@" > "$rel" 2>"$TMP/compara.err"; rc=$?
  cat "$rel"
  case $rc in 0|1) tail -1 "$rel" | grep -q "^== $fim: [0-9]" && return $rc ;; esac
  echo "comparador não terminou (saída $rc): $(tail -1 "$TMP/compara.err" | mascara)"; return 2
}
compara "$SAIDA/diferencas-esquema.txt" "Total de diferenças" \
  "$PY" -I "$AQUI/comparar-esquema.py" "$SAIDA_W/local.tsv" "$SAIDA_W/homolog.tsv"; rc_esquema=$?
# caminhos no formato do Windows: com MSYS_NO_PATHCONV=1 o Python nativo não entende /tmp/...
compara "$SAIDA/diferencas-migrations.txt" "Versões com diferença" \
  "$PY" -I "$AQUI/comparar-migrations.py" "$TMP_W/historico.tsv" "$TMP_W/main" "$TMP_W/onda-todas" "$DETALHE" "$REF_EQUIV"; rc_migrations=$?
echo "evidência: $SAIDA_W"
echo "Fim do uso da homologação: a variável HOMOLOG_DB_URL pode sair da sessão (unset HOMOLOG_DB_URL)."
[ $rc_esquema -le 1 ] && [ $rc_migrations -le 1 ] && [ $parcial = 0 ] || falha "a comparação não terminou inteira"
if [ $rc_esquema = 0 ] && [ $rc_migrations = 0 ]; then echo "RESULTADO: IGUAL"; exit 0; fi
echo "RESULTADO: DIFERENTE (esquema: $rc_esquema, migrations: $rc_migrations; 1 = há diferença)"; exit 1
