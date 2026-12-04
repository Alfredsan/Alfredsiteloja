#!/usr/bin/env bash
# =====================================================================================================================
# Único caminho para mexer no histórico de migrations, aplicar migrations ou rodar a carga num projeto Supabase.
# Sempre pela CONEXÃO EXPLÍCITA (--remote=<url> do CLI v3, ou psql), lida do .env.local; NUNCA pelo projeto "ligado" (supabase link).
#
# Uso (Git Bash; pode ser chamado de qualquer pasta, trabalha na raiz do repositório):
#   scripts/banco/supabase-alvo.sh <alvo> <ação> [--simular]
#     alvo:  homolog   → HOMOLOG_DB_URL (+ HOMOLOG_REF obrigatório)
#            producao  → PROD_DB_URL
#     ação:  list | repair | push | carga | conferir
#            list e conferir só leem; repair, push e carga escrevem (mostram o alvo e o pendente e pedem confirmação)
#            conferir = supabase/conferencia/pos-aplicacao.sql (READ ONLY + ROLLBACK), só na homologação
#     --simular: só confere as travas e mostra os comandos, com a conexão mascarada; não conecta em nada.
#
# Travas (parecer GOV-01 sobre o #74, 04/12):
#   - homolog exige HOMOLOG_REF no .env.local: não vazio, 20 letras minúsculas, diferente do ref da produção e igual ao
#     ref conhecido da homologação (REF_HOMOLOG_CONHECIDO abaixo; trocar de projeto de homologação = mudar esta linha por PR).
#   - A URL da homologação só passa se apontar para esse ref: host db.<ref>.supabase.co com usuário postgres, ou host
#     *.pooler.supabase.com com usuário postgres.<ref>. Qualquer outra forma é recusada, e o ref da produção em qualquer
#     parte da URL também.
#   - producao: a URL tem de ter a mesma forma, com o ref da produção. "producao push", "producao carga" e
#     "producao conferir" são recusados sempre; "producao repair" exige CONFIRMO_REPAIR_PRODUCAO=<ref da produção>.
#   - Recusa se existir supabase/.temp/project-ref (projeto ligado): o roteiro não depende nem convive com link.
#   - Antes de escrever: imprime o alvo (ref, host, usuário; nunca a senha), a lista do que está pendente (consulta só de
#     leitura) e pede que se digite o ref do alvo. Qualquer outra resposta cancela. O CLI ainda pede a própria confirmação
#     (SUPABASE_YES é apagado do ambiente para ela não ser pulada).
#   - Sem eval: cada comando é um array, executado com argumentos diretos. DB_URL e STAGING_DIR são sempre um argumento
#     só e nunca são lidos como sintaxe de shell (testado por scripts/banco/testar-supabase-alvo.sh).
# Nada aqui roda sem o OK explícito do Alfredo na mensagem (CLAUDE.md, regra do Supabase; supabase/reparo-historico.md).
# =====================================================================================================================
set -euo pipefail
export MSYS_NO_PATHCONV=1
unset SUPABASE_YES
cd "$(dirname "$0")/../.."

REF_PRODUCAO=rlwmeirtxlocznbpfvff
REF_HOMOLOG_CONHECIDO=lyxlfhoajxqsdxodlqph   # chefe-paulista-homolog (us-west-2), conferido na lista de projetos em 04/12
CLI=(npx --yes supabase@3.5.0)               # versão fixa do CLI (nada de "latest" mexendo no comportamento)
ALVO="${1:-}"; ACAO="${2:-}"; SIMULAR="${3:-}"
falha() { echo "RECUSADO: $*" >&2; exit 9; }

case "$ALVO" in homolog) VAR=HOMOLOG_DB_URL ;; producao) VAR=PROD_DB_URL ;; *) falha "alvo deve ser homolog ou producao" ;; esac
case "$ACAO" in list|repair|push|carga|conferir) ;; *) falha "ação deve ser list, repair, push, carga ou conferir" ;; esac
case "$SIMULAR" in ""|--simular) ;; *) falha "terceiro argumento só pode ser --simular" ;; esac
[ -e supabase/.temp/project-ref ] && falha "há um projeto ligado (supabase/.temp/project-ref); desfaça o link: este roteiro só usa conexão explícita"
[ -f .env.local ] || falha ".env.local não encontrado na raiz do repositório"

# Lê uma variável do .env.local como TEXTO (a última ocorrência vale). O nome vai por argumento, não dentro do código.
ler_env() {
  python -I -c '
import re, sys
nome, v = sys.argv[1], None
for l in open(".env.local", encoding="utf-8"):
    m = re.match(r"^" + re.escape(nome) + r"=(.*)$", l.rstrip("\r\n"))
    if m: v = m[1].strip()
print(v or "", end="")' "$1"
}

# Partes da URL (sem a senha): esquema, host, usuário, porta, banco. Uma por linha.
partes_url() {
  DB_URL="$1" python -I -c '
import os, sys
from urllib.parse import urlsplit
u = urlsplit(os.environ["DB_URL"])
try: porta = str(u.port or "")
except ValueError: porta = "invalida"
partes = [u.scheme, u.hostname or "", u.username or "", porta, u.path.lstrip("/")]
sys.stdout.buffer.write("\n".join(partes).encode() + b"\n")   # \n puro (no Windows, print daria \r\n)'
}

if [ "$ALVO" = homolog ]; then
  REF="$(ler_env HOMOLOG_REF)"
  [ -n "$REF" ] || falha "HOMOLOG_REF vazio ou ausente no .env.local (deve ser o ref da homologação)"
  [ "$REF" != "$REF_PRODUCAO" ] || falha "HOMOLOG_REF é o ref da PRODUÇÃO"
  [[ "$REF" =~ ^[a-z]{20}$ ]] || falha "HOMOLOG_REF não tem a forma de um ref do Supabase (20 letras minúsculas)"
  [ "$REF" = "$REF_HOMOLOG_CONHECIDO" ] || falha "HOMOLOG_REF não é o ref conhecido da homologação ($REF_HOMOLOG_CONHECIDO)"
else
  REF="$REF_PRODUCAO"
fi

URL="$(ler_env "$VAR")"
[ -n "$URL" ] || falha "$VAR não está no .env.local"
mapfile -t P < <(partes_url "$URL")
ESQUEMA="${P[0]:-}"; HOST="${P[1]:-}"; USUARIO="${P[2]:-}"; PORTA="${P[3]:-}"; BANCO="${P[4]:-}"
case "$ESQUEMA" in postgresql|postgres) ;; *) falha "$VAR não é uma URL postgresql://" ;; esac
[[ "$PORTA" =~ ^[0-9]*$ ]] || falha "$VAR tem porta inválida (caractere especial na senha precisa ir codificado, %XX)"
if [ "$ALVO" = homolog ]; then
  case "$URL" in *"$REF_PRODUCAO"*) falha "HOMOLOG_DB_URL contém o ref da PRODUÇÃO" ;; esac
fi
if [ "$HOST" = "db.$REF.supabase.co" ] && [ "$USUARIO" = postgres ]; then
  FORMA="direta (db.<ref>.supabase.co)"
elif [[ "$HOST" =~ ^[a-z0-9-]+\.pooler\.supabase\.com$ ]] && [ "$USUARIO" = "postgres.$REF" ]; then
  FORMA="pooler (usuário postgres.<ref>)"
else
  falha "$VAR não aponta para o ref $REF (aceito: host db.$REF.supabase.co com usuário postgres, ou *.pooler.supabase.com com usuário postgres.$REF)"
fi

if [ "$ALVO" = producao ]; then
  case "$ACAO" in
    push|carga) falha "push e carga na produção não passam por este roteiro (só com ADR e OK do Alfredo)" ;;
    conferir)   falha "conferir na produção ainda não passa por este roteiro (vem com o ADR do push da produção)" ;;
    list) ;;   # só leitura do histórico
    repair) [ "${CONFIRMO_REPAIR_PRODUCAO:-}" = "$REF_PRODUCAO" ] \
              || falha "repair na produção exige CONFIRMO_REPAIR_PRODUCAO=$REF_PRODUCAO no ambiente" ;;
  esac
fi

export DB_URL="$URL"
RAIZ_W="$(pwd -W 2>/dev/null || pwd)"
# Dentro do container, o psql recebe a URL pela variável DB_URL; o texto do sh -c é fixo (aspas simples) e só expande
# "$DB_URL" como valor, sem reinterpretar.
PSQL_NO_DOCKER=(sh -c 'exec psql "$DB_URL" "$@"' psql)

PASSOS=()   # nomes dos arrays a executar, em ordem
case "$ALVO:$ACAO" in
  *:list)
    C1=("${CLI[@]}" migration list "--remote=$DB_URL"); PASSOS=(C1) ;;
  producao:repair)
    C1=("${CLI[@]}" migration repair "--remote=$DB_URL" --status applied 20261005120000 20261005130000)
    C2=("${CLI[@]}" migration repair "--remote=$DB_URL" --status reverted 20261115062110)
    PASSOS=(C1 C2) ;;
  homolog:repair)
    C1=("${CLI[@]}" migration repair "--remote=$DB_URL" --status applied 20261005120000 20261005130000 20261116112829)
    PASSOS=(C1) ;;
  homolog:push)
    C1=("${CLI[@]}" db push "--remote=$DB_URL"); PASSOS=(C1) ;;
  homolog:carga)
    [ -n "${STAGING_DIR:-}" ] || falha "defina STAGING_DIR com a pasta dos CSVs da staging (commit db5986f)"
    [ -d "$STAGING_DIR" ] || falha "STAGING_DIR não é uma pasta"
    C1=(docker run --rm -e DB_URL -v "$RAIZ_W:/repo:ro" -v "$STAGING_DIR:/stg:ro" postgres:17
        "${PSQL_NO_DOCKER[@]}" -X -v ON_ERROR_STOP=1 -1 -v dir=/stg -f /repo/supabase/carga/carga_staging.sql)
    PASSOS=(C1) ;;
  homolog:conferir)
    C1=(docker run --rm -e DB_URL -v "$RAIZ_W:/repo:ro" postgres:17
        "${PSQL_NO_DOCKER[@]}" -X -At -v ON_ERROR_STOP=1 -f /repo/supabase/conferencia/pos-aplicacao.sql)
    PASSOS=(C1) ;;
esac

# Mostra um comando com cada argumento entre aspas de shell e a URL trocada por <DB_URL> (a senha nunca sai).
mostrar() {
  local a saida=()
  for a in "$@"; do a="${a//"$DB_URL"/<DB_URL>}"; saida+=("$(printf '%q' "$a")"); done
  echo "  ${saida[*]}"
}
rodar_passos() { local n; for n in "${PASSOS[@]}"; do local -n arr="$n"; "${arr[@]}"; done; }

echo "alvo: $ALVO · ref $REF · conexão $FORMA · host $HOST · usuário $USUARIO · porta ${PORTA:-padrão} · banco ${BANCO:-padrão} (senha não exibida)"
echo "comandos:"; for n in "${PASSOS[@]}"; do declare -n arr="$n"; mostrar "${arr[@]}"; done

ESCREVE=0; case "$ACAO" in repair|push|carga) ESCREVE=1 ;; esac
if [ $ESCREVE = 1 ]; then
  # O que está pendente, por consulta só de leitura, antes de pedir a confirmação.
  if [ "$ACAO" = push ]; then
    L=("${CLI[@]}" db push --dry-run "--remote=$DB_URL")
    TITULO="migrations pendentes (db push --dry-run, só leitura):"
  else
    L=("${CLI[@]}" migration list "--remote=$DB_URL")
    TITULO="histórico de migrations, local × remoto (pendente = sem versão no remoto; só leitura):"
  fi
  [ "$ACAO" = carga ] && echo "carga: supabase/carga/carga_staging.sql numa transação, CSVs de $(printf '%q' "$STAGING_DIR")"
  if [ "$SIMULAR" = --simular ]; then
    echo "$TITULO"; mostrar "${L[@]}"
    echo "SIMULAÇÃO: travas ok; aqui pediria que se digitasse '$REF'. Nada foi executado."; exit 0
  fi
  echo "$TITULO"; "${L[@]}"
  printf 'Para escrever em %s (%s), digite o ref do alvo: ' "$ALVO" "$REF"
  RESPOSTA=""; read -r RESPOSTA || true
  [ "$RESPOSTA" = "$REF" ] || falha "confirmação não confere; nada foi escrito"
elif [ "$SIMULAR" = --simular ]; then
  echo "SIMULAÇÃO: travas ok, nada foi executado."; exit 0
fi

rodar_passos   # sem pipe: o CLI ainda pede a própria confirmação no terminal antes de escrever no histórico
