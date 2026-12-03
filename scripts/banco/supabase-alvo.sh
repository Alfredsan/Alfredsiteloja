#!/usr/bin/env bash
# =====================================================================================================================
# Único caminho para mexer no histórico de migrations, aplicar migrations ou rodar a carga num projeto Supabase.
# Sempre pela CONEXÃO EXPLÍCITA (--remote=<url> do CLI v3, ou psql), lida do .env.local; NUNCA pelo projeto "ligado" (supabase link).
#
# Uso (Git Bash, na raiz do repositório):
#   scripts/banco/supabase-alvo.sh <alvo> <ação> [--simular]
#     alvo:  homolog   → HOMOLOG_DB_URL
#            producao  → PROD_DB_URL
#     ação:  list | repair | push | carga | conferir
#            conferir = supabase/conferencia/pos-aplicacao.sql (só leitura, READ ONLY + ROLLBACK), só na homologação
#     --simular: só confere as travas e mostra o comando, com a conexão mascarada; não conecta em nada.
#
# Travas:
#   - Recusa qualquer ação se a URL tiver o ref da produção (rlwmeirtxlocznbpfvff), EXCETO "producao repair" com
#     CONFIRMO_REPAIR_PRODUCAO=rlwmeirtxlocznbpfvff no ambiente (confirmação própria, digitada na hora).
#   - "homolog" com URL da produção: recusa sempre (alguém colou a conexão errada).
#   - "producao push" e "producao carga": recusa sempre (só por ADR e OK do Alfredo, fora deste roteiro).
#   - "producao conferir": recusa por enquanto (a conferência é da homologação; a da produção vem com o ADR do push).
#   - Recusa se existir supabase/.temp/project-ref (projeto ligado): o roteiro não depende nem convive com link.
#   - Nunca imprime a conexão; os comandos recebem a URL por variável de ambiente.
# Nada aqui roda sem o OK explícito do Alfredo na mensagem (CLAUDE.md, regra do Supabase; supabase/reparo-historico.md).
# =====================================================================================================================
set -euo pipefail
export MSYS_NO_PATHCONV=1
REF_PRODUCAO=rlwmeirtxlocznbpfvff
CLI="npx --yes supabase@3.5.0"           # versão fixa do CLI (nada de "latest" mexendo no comportamento)
ALVO="${1:-}"; ACAO="${2:-}"; SIMULAR="${3:-}"
falha() { echo "RECUSADO: $*" >&2; exit 9; }

case "$ALVO" in homolog) VAR=HOMOLOG_DB_URL ;; producao) VAR=PROD_DB_URL ;; *) falha "alvo deve ser homolog ou producao" ;; esac
case "$ACAO" in list|repair|push|carga|conferir) ;; *) falha "ação deve ser list, repair, push, carga ou conferir" ;; esac
[ -e supabase/.temp/project-ref ] && falha "há um projeto ligado (supabase/.temp/project-ref); desfaça o link: este roteiro só usa conexão explícita"

URL="$(python -I -c "
import re,sys
v=None
for l in open('.env.local',encoding='utf-8'):
    m=re.match(r'^$VAR=(.*)$',l.rstrip('\r\n'))
    if m: v=m[1].strip()
print(v or '',end='')
")"
[ -n "$URL" ] || falha "$VAR não está no .env.local"
case "$URL" in postgresql://*|postgres://*) ;; *) falha "$VAR não é uma URL postgresql://" ;; esac

TEM_REF_PROD=0; case "$URL" in *"$REF_PRODUCAO"*) TEM_REF_PROD=1 ;; esac
if [ "$ALVO" = homolog ] && [ $TEM_REF_PROD = 1 ]; then falha "HOMOLOG_DB_URL aponta para a PRODUÇÃO"; fi
if [ "$ALVO" = producao ]; then
  [ $TEM_REF_PROD = 1 ] || falha "PROD_DB_URL não tem o ref da produção; confira a variável"
  case "$ACAO" in
    push|carga) falha "push e carga na produção não passam por este roteiro (só com ADR e OK do Alfredo)" ;;
    conferir)   falha "conferir na produção ainda não passa por este roteiro (vem com o ADR do push da produção)" ;;
    list) ;;   # só leitura do histórico
    repair) [ "${CONFIRMO_REPAIR_PRODUCAO:-}" = "$REF_PRODUCAO" ] \
              || falha "repair na produção exige CONFIRMO_REPAIR_PRODUCAO=$REF_PRODUCAO no ambiente" ;;
  esac
fi

export DB_URL="$URL"
case "$ALVO:$ACAO" in
  *:list)            CMD="$CLI migration list --remote=\"\$DB_URL\"" ;;
  producao:repair)   CMD="$CLI migration repair --remote=\"\$DB_URL\" --status applied 20261005120000 20261005130000 && $CLI migration repair --remote=\"\$DB_URL\" --status reverted 20261115062110" ;;
  homolog:repair)    CMD="$CLI migration repair --remote=\"\$DB_URL\" --status applied 20261005120000 20261005130000 20261116112829" ;;
  homolog:push)      CMD="$CLI db push --remote=\"\$DB_URL\"" ;;
  homolog:carga)     : "${STAGING_DIR:?defina STAGING_DIR com a pasta dos CSVs da staging (commit db5986f)}"
                     CMD="docker run --rm -e DB_URL -v \"$(pwd -W):/repo:ro\" -v \"$STAGING_DIR:/stg:ro\" postgres:17 psql \"\$DB_URL\" -X -v ON_ERROR_STOP=1 -1 -v dir=/stg -f /repo/supabase/carga/carga_staging.sql" ;;
  homolog:conferir)  CMD="docker run --rm -e DB_URL -v \"$(pwd -W):/repo:ro\" postgres:17 psql \"\$DB_URL\" -X -At -v ON_ERROR_STOP=1 -f /repo/supabase/conferencia/pos-aplicacao.sql" ;;
esac

echo "alvo: $ALVO ($VAR, host $(python -I -c "from urllib.parse import urlsplit;import os;print(urlsplit(os.environ['DB_URL']).hostname)"))"
echo "comando: $CMD"
if [ "$SIMULAR" = "--simular" ]; then echo "SIMULAÇÃO: travas ok, nada foi executado."; exit 0; fi
eval "$CMD"   # sem pipe: o CLI pede confirmação no terminal antes de escrever no histórico
