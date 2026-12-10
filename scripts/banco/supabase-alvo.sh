#!/usr/bin/env bash
# =====================================================================================================================
# Único caminho para mexer no histórico de migrations, aplicar migrations ou rodar a carga num projeto Supabase.
# Sempre pela CONEXÃO EXPLÍCITA (--remote=<url> do CLI v3, ou psql), lida do .env.local; NUNCA pelo projeto "ligado" (supabase link).
#
# Uso (Git Bash; pode ser chamado de qualquer pasta, trabalha na raiz do repositório):
#   scripts/banco/supabase-alvo.sh <alvo> <ação> [--simular]
#   scripts/banco/supabase-alvo.sh homolog corrigir supabase/correcoes/<AAAAMMDD_nome>.sql [--simular]
#   scripts/banco/supabase-alvo.sh homolog contar-bairros [--simular]
#   scripts/banco/supabase-alvo.sh homolog deriva [--simular] [--para-e2e]   (--para-e2e: a ficha ainda NÃO é trava efetiva: o lançador do E2E não a exige até a fatia 2)
#     alvo:  homolog   → HOMOLOG_DB_URL (+ HOMOLOG_REF obrigatório)
#            producao  → PROD_DB_URL
#     ação:  list | repair | push | carga | conferir | corrigir | deriva
#            list, conferir e deriva só leem; repair, push e carga escrevem (mostram o alvo e o pendente e pedem confirmação)
#            conferir = supabase/conferencia/pos-aplicacao.sql (READ ONLY + ROLLBACK), só na homologação
#            corrigir = script de correção de deriva (ADR-064 do cofre, card SEG-03), só na homologação; escreve:
#              - só arquivo supabase/correcoes/<AAAAMMDD_nome>.sql, regular (não link), caminho relativo à raiz;
#              - SHA-256 igual ao registrado em supabase/correcoes/SHA256SUMS (registro muda só por PR revisado);
#              - roda uma CÓPIA conferida do arquivo (o que roda é o que foi conferido), com psql -v ON_ERROR_STOP=1 e
#                SEM -1 (o script abre e fecha a própria transação e termina com asserções);
#              - ref digitado antes; depois, o conferir completo. "producao corrigir" é recusado sempre.
#              - git (parecer do ChatGPT sobre o #80): só no ramo main, com HEAD igual ao origin/main (depois de um
#                git fetch) e árvore limpa (nada modificado nem fora do git; o que estiver no .gitignore não conta);
#                o arquivo e o SHA256SUMS têm de estar no git. Qualquer divergência recusa.
#              - imprime e registra (REGISTRO_CORRECOES; padrão abaixo, fora do repositório) commit, SHA-256 do script
#                e do wrapper, ref digitado, código de saída da correção e do conferir; a saída do conferir vai para
#                um arquivo ao lado do registro. Sem registro gravável, recusa antes de pedir o ref.
#              - depois do conferir, o E2E continua bloqueado até a saída ser comparada com a referência (ação deriva,
#                SEG-03); se divergir, parar.
#            contar-bairros = três contagens de catalogo.bairros (ADM-BAIRROS, PR #89; OK do Alfredo em 09/12 para
#              implementar e rodar UMA vez na homologação). Só homologação ("producao contar-bairros" recusa); só leitura;
#              sem ref digitado. Travas antes de conectar (recusa = 9): origin = repositório oficial (ORIGEM_OFICIAL), só
#              o ramo main (desde 09/12), com HEAD = origin/main = remoto (ls-remote), depois de um git fetch, árvore limpa;
#              registro (REGISTRO_CORRECOES) fora do checkout; o SQL
#              (supabase/conferencia/contar-bairros.sql) no git, sem mudança local e com o SHA-256 da linha única do
#              SHA256SUMS; roda uma cópia tirada do commit (git show), com psql -X -q -A -t -F '|' -v ON_ERROR_STOP=1;
#              o próprio SQL abre "begin transaction read only", com statement_timeout, e termina em rollback.
#              v2 (OK de 09/12, versão estendida): imprime só as três contagens (com_polo|vizinhos_a_materializar|
#              com_taxa), o número de bairros lidos e o SHA-256 do SQL; as linhas nome|taxa|ativo vão para um arquivo
#              ao lado do registro (fora do repositório), para scripts/banco/comparar-bairros.py. Saída do psql fora do
#              formato (C|n|n|n e B|nome|taxa|ativo) = código 11 e nada dela aparece. Uma linha no registro por execução.
#              Testes: scripts/banco/testar-contagem.sh (docker falso) e scripts/banco/testar-contagem-pg.sh
#              (Postgres local descartável: a escrita falha dentro da transação do SQL).
#            deriva = o conferir comparado com a referência versionada (SEG-03, desenho v5 em docs/banco/acao-deriva.md,
#              implementação de 08/12, autorizada pelo Alfredo: PR sem merge, só testes locais). Só homologação; só leitura;
#              não pede ref digitado. Travas antes de conectar (recusa = 9): ramo main, origin = repositório oficial
#              (ORIGEM_OFICIAL), git fetch que dá certo, HEAD = origin/main = remoto (ls-remote), árvore limpa; referência
#              regular, no git, sem CR e com o SHA-256 da linha única do SHA256SUMS; registro gravável. Depois: roda o
#              conferir, normaliza (tira as linhas BEGIN, ROLLBACK e DO) e compara com diff -u. Códigos: 0 = nenhuma
#              deriva; 10 = DERIVA (ou conferir incompleto); 11 = erro na comparação (nada declarado); o do psql se ele
#              falhar. Uma linha no registro por execução. --para-e2e: com "nenhuma", grava a ficha do E2E
#              (deriva-e2e-<id>.ficha, válida por 30 minutos, uso único) ao lado do registro. ATENÇÃO (08/12):
#              a ficha ainda NÃO é trava efetiva: o lançador do E2E não a exige até a fatia 2
#              (o E2E roda sem ela); a ficha leva trava_efetiva=nao e a saída avisa. Testes:
#              scripts/banco/testar-deriva.sh.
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
REGISTRO_PADRAO=/c/projetos/backups-supabase/registro-correcoes.log   # fora do repositório (a árvore fica limpa)
ORIGEM_OFICIAL=https://github.com/Alfredsan/Alfredsiteloja.git        # deriva: o origin tem de ser exatamente este
# (vale também para a contar-bairros)
VALIDADE_FICHA_S=1800                                                 # deriva --para-e2e: 30 minutos (muda só por PR)
ALVO="${1:-}"; ACAO="${2:-}"; PARA_E2E=""
if [ "$ACAO" = corrigir ]; then ARQ="${3:-}"; SIMULAR="${4:-}"; EXTRA="${5:-}"
elif [ "$ACAO" = deriva ]; then
  ARQ=""; SIMULAR=""; EXTRA=""
  for a in "${@:3}"; do
    case "$a" in
      --simular)  [ -z "$SIMULAR" ] && SIMULAR=--simular || EXTRA="$a" ;;
      --para-e2e) [ -z "$PARA_E2E" ] && PARA_E2E=--para-e2e || EXTRA="$a" ;;
      *) EXTRA="$a" ;;
    esac
  done
else ARQ=""; SIMULAR="${3:-}"; EXTRA="${4:-}"; fi
falha() { echo "RECUSADO: $*" >&2; exit 9; }

case "$ALVO" in homolog) VAR=HOMOLOG_DB_URL ;; producao) VAR=PROD_DB_URL ;; *) falha "alvo deve ser homolog ou producao" ;; esac
case "$ACAO" in list|repair|push|carga|conferir|corrigir|deriva|contar-bairros) ;; *) falha "ação deve ser list, repair, push, carga, conferir, corrigir, deriva ou contar-bairros" ;; esac
case "$SIMULAR" in ""|--simular) ;; *) falha "depois da ação (e do arquivo, no corrigir) só pode vir --simular" ;; esac
[ -z "$EXTRA" ] || falha "argumentos demais"
[ "$ALVO:$ACAO" = producao:corrigir ] && falha "corrigir na produção não passa por este roteiro (só homologação; ADR-064)"
[ "$ALVO:$ACAO" = producao:deriva ] && falha "deriva na produção ainda não passa por este roteiro (vem com o conferir da produção, PROD-01)"
[ "$ALVO:$ACAO" = producao:contar-bairros ] && falha "contar-bairros na produção não passa por este roteiro (só homologação; ADM-BAIRROS, OK de 09/12)"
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
    corrigir)   falha "corrigir na produção não passa por este roteiro (só homologação; ADR-064)" ;;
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

# ---- registro (corrigir e contar-bairros): gravável e FORA do checkout -----------------------------------------------
# Parecer do ChatGPT sobre o #89 (09/12): dentro do checkout, o registro sujaria a árvore e poderia ir para um commit.
# Compara os caminhos físicos (pwd -P, links resolvidos), sem diferença de maiúsculas (Windows). O registro não pode ser
# um link.
preparar_registro() {
  REGISTRO="${REGISTRO_CORRECOES:-$REGISTRO_PADRAO}"
  DIR_REGISTRO="$(dirname "$REGISTRO")"
  [ -d "$DIR_REGISTRO" ] && [ -w "$DIR_REGISTRO" ] && { [ ! -e "$REGISTRO" ] || [ -w "$REGISTRO" ]; } \
    || falha "não dá para gravar o registro em $REGISTRO (pasta inexistente ou sem escrita; REGISTRO_CORRECOES muda o caminho)"
  [ ! -L "$REGISTRO" ] || falha "o registro ($REGISTRO) é um link"
  local raiz reg
  raiz="$(pwd -P)"; reg="$(cd "$DIR_REGISTRO" && pwd -P)" || falha "não deu para resolver a pasta do registro ($DIR_REGISTRO)"
  raiz="${raiz,,}"; reg="${reg,,}"
  case "$reg/" in
    "$raiz"/*) falha "o registro ($REGISTRO) está dentro do checkout ($(pwd -P)); REGISTRO_CORRECOES tem de apontar para fora do repositório" ;;
  esac
}

# ---- contar-bairros (ADM-BAIRROS): travas de repositório e do SQL, antes de conectar ------------------------------
SQL_CONTAGEM=supabase/conferencia/contar-bairros.sql
travas_contagem() {
  git rev-parse --is-inside-work-tree >/dev/null 2>&1 || falha "contar-bairros exige o repositório git (não achei .git na raiz)"
  local url_cfg url_exp remoto sujo sums=supabase/conferencia/SHA256SUMS nome registrado
  url_cfg="$(git config --get remote.origin.url 2>/dev/null)" || falha "contar-bairros exige o remote origin"
  url_exp="$(git remote get-url origin 2>/dev/null)" || falha "contar-bairros exige o remote origin"
  [ "$url_cfg" = "$ORIGEM_OFICIAL" ] && [ "$url_exp" = "$ORIGEM_OFICIAL" ] \
    || falha "o origin não é o repositório oficial ($ORIGEM_OFICIAL); espelho, fork ou insteadOf não valem"
  RAMO="$(git symbolic-ref --quiet --short HEAD 2>/dev/null)" || falha "HEAD destacado; contar-bairros exige o ramo main"
  # Parecer do ChatGPT sobre o #89 (09/12): só a main. A rodada de 09/12, 06:22 UTC, no ramo docs/adm-bairros (commit
  # 6238080, SQL c4d44ef0…), foi feita antes do merge e fica registrada como exceção em docs/banco/adm-bairros.md.
  [ "$RAMO" = main ] || falha "contar-bairros só roda no ramo main (ramo atual: $RAMO)"
  git fetch --quiet origin "$RAMO" 2>/dev/null || falha "git fetch origin $RAMO falhou (rede, autenticação ou ramo não publicado)"
  COMMIT="$(git rev-parse HEAD)"
  COMMIT_ORIGEM="$(git rev-parse --verify --quiet "refs/remotes/origin/$RAMO")" || falha "origin/$RAMO não existe"
  remoto="$(git ls-remote origin "refs/heads/$RAMO" 2>/dev/null)" || falha "git ls-remote origin falhou"
  remoto="${remoto%%[[:space:]]*}"
  [ -n "$remoto" ] && [ "$remoto" = "$COMMIT_ORIGEM" ] || falha "o origin/$RAMO local ($COMMIT_ORIGEM) não bate com o remoto (${remoto:-vazio})"
  [ "$COMMIT" = "$COMMIT_ORIGEM" ] || falha "HEAD ($COMMIT) difere do origin/$RAMO ($COMMIT_ORIGEM); a contagem só roda o que já foi publicado"
  sujo="$(git status --porcelain --untracked-files=all)"
  [ -z "$sujo" ] || falha "a árvore não está limpa (modificado ou fora do git; o .gitignore não conta): $(head -5 <<<"$sujo" | tr '\n' ' ')"
  [ ! -L "$SQL_CONTAGEM" ] && [ ! -L supabase/conferencia ] && [ ! -L "$sums" ] || falha "o SQL, a pasta ou o SHA256SUMS é um link"
  git ls-files --error-unmatch -- "$SQL_CONTAGEM" "$sums" >/dev/null 2>&1 || falha "$SQL_CONTAGEM e $sums têm de estar no git"
  # O que roda é o conteúdo do commit (LF), não a cópia de trabalho.
  COPIA_DIR="$(mktemp -d)"; ERRO_ARQ="$COPIA_DIR.erro"; trap 'rm -rf "$COPIA_DIR" "$ERRO_ARQ"' EXIT   # o erro fica fora da pasta montada
  nome="${SQL_CONTAGEM##*/}"
  git show "HEAD:$SQL_CONTAGEM" > "$COPIA_DIR/$nome" 2>/dev/null || falha "não deu para ler $SQL_CONTAGEM do commit"
  git show "HEAD:$sums" > "$COPIA_DIR/SHA256SUMS" 2>/dev/null || falha "não deu para ler $sums do commit"
  registrado="$(python -I -c '
import re, sys
nome, achados = sys.argv[1], []
for l in open(sys.argv[2], encoding="utf-8"):
    m = re.match(r"^([0-9a-f]{64}) [ *](\S+)\s*$", l)
    if m and m[2] == nome: achados.append(m[1])
print(achados[0] if len(achados) == 1 else ("DUPLICADO" if achados else ""), end="")' "$nome" "$(cygpath -m "$COPIA_DIR/SHA256SUMS" 2>/dev/null || echo "$COPIA_DIR/SHA256SUMS")")"
  [ -n "$registrado" ] || falha "$nome não está registrado em $sums"
  [ "$registrado" != DUPLICADO ] || falha "$nome aparece mais de uma vez em $sums"
  HASH_SQL="$(sha256sum -- "$COPIA_DIR/$nome" | cut -c1-64)"
  [ "$HASH_SQL" = "$registrado" ] || falha "SHA-256 de $nome no commit ($HASH_SQL) não confere com o registrado em $sums ($registrado)"
  rm -f "$COPIA_DIR/SHA256SUMS"
  COPIA_W="$(cygpath -m "$COPIA_DIR" 2>/dev/null || echo "$COPIA_DIR")"
  HASH_WRAPPER="$(sha256sum scripts/banco/supabase-alvo.sh | cut -c1-64)"
  preparar_registro
}

# ---- deriva (SEG-03): funções -----------------------------------------------------------------------------------
# Erro na comparação: nunca vira sucesso nem deriva. Código 11, e "resultado=ERRO" no registro quando ele já existe.
erro_comparacao() { echo "erro na comparação: nada foi declarado ($*)" >&2; exit 11; }
# SHA-256 de um arquivo; qualquer falha (ferramenta, arquivo) devolve status 11 (quem chama decide o registro).
sha_de() {
  local h; h="$(sha256sum -- "$1" 2>/dev/null)" || return 11
  h="${h:0:64}"; [[ "$h" =~ ^[0-9a-f]{64}$ ]] || return 11
  printf '%s' "$h"
}
# Travas de repositório da deriva (desenho v5, seção 5): as do corrigir, mais o origin oficial e em dia com o remoto.
travas_git_deriva() {
  git rev-parse --is-inside-work-tree >/dev/null 2>&1 || falha "deriva exige o repositório git (não achei .git na raiz)"
  local url_cfg url_exp remoto sujo
  url_cfg="$(git config --get remote.origin.url 2>/dev/null)" || falha "deriva exige o remote origin"
  url_exp="$(git remote get-url origin 2>/dev/null)" || falha "deriva exige o remote origin"
  # As duas formas: a gravada e a expandida (um url.<x>.insteadOf redirecionaria o fetch para outro lugar).
  [ "$url_cfg" = "$ORIGEM_OFICIAL" ] && [ "$url_exp" = "$ORIGEM_OFICIAL" ] \
    || falha "o origin não é o repositório oficial ($ORIGEM_OFICIAL); espelho, fork ou insteadOf não valem"
  RAMO="$(git symbolic-ref --quiet --short HEAD 2>/dev/null)" || falha "HEAD destacado; deriva exige o ramo main"
  [ "$RAMO" = main ] || falha "deriva exige o ramo main (atual: $RAMO)"
  git fetch --quiet origin main 2>/dev/null || falha "git fetch origin main falhou (rede ou autenticação); a deriva não segue com o origin/main antigo"
  COMMIT="$(git rev-parse HEAD)"; COMMIT_ORIGEM="$(git rev-parse --verify --quiet origin/main)" || falha "origin/main não existe"
  remoto="$(git ls-remote origin refs/heads/main 2>/dev/null)" || falha "git ls-remote origin falhou"
  remoto="${remoto%%[[:space:]]*}"
  [ -n "$remoto" ] && [ "$remoto" = "$COMMIT_ORIGEM" ] || falha "o origin/main local ($COMMIT_ORIGEM) não bate com o remoto (${remoto:-vazio})"
  [ "$COMMIT" = "$COMMIT_ORIGEM" ] || falha "HEAD ($COMMIT) difere do origin/main ($COMMIT_ORIGEM); a deriva só usa o que já está no origin/main"
  sujo="$(git status --porcelain --untracked-files=all)"
  [ -z "$sujo" ] || falha "a árvore não está limpa (modificado ou fora do git; o .gitignore não conta): $(head -5 <<<"$sujo" | tr '\n' ' ')"
}
# Referência (seção 6, passo 2): regular, no git, sem mudança local, sem CR e com o hash da linha única do SHA256SUMS.
conferir_referencia() {
  REF_ARQ="supabase/conferencia/referencia-$ALVO.txt"; local sums=supabase/conferencia/SHA256SUMS nome registrado
  nome="${REF_ARQ##*/}"
  [ ! -L "$REF_ARQ" ] && [ ! -L supabase/conferencia ] || falha "a referência (ou a pasta) é um link"
  [ -f "$REF_ARQ" ] || falha "referência não encontrada: $REF_ARQ"
  [ -f "$sums" ] && [ ! -L "$sums" ] || falha "$sums não existe (ou é um link)"
  git ls-files --error-unmatch -- "$REF_ARQ" "$sums" supabase/conferencia/pos-aplicacao.sql >/dev/null 2>&1 \
    || falha "a referência, o SHA256SUMS e o pos-aplicacao.sql têm de estar no git"
  git diff --quiet HEAD -- "$REF_ARQ" "$sums" supabase/conferencia/pos-aplicacao.sql 2>/dev/null \
    || falha "a referência, o SHA256SUMS ou o pos-aplicacao.sql têm mudança local"
  cmp -s "$REF_ARQ" <(tr -d '\r' < "$REF_ARQ") || falha "a referência tem CR (CRLF); ela é versionada com LF"
  registrado="$(python -I -c '
import re, sys
nome, achados = sys.argv[1], []
for l in open(sys.argv[2], encoding="utf-8"):
    m = re.match(r"^([0-9a-f]{64}) [ *](\S+)\s*$", l)
    if m and m[2] == nome: achados.append(m[1])
print(achados[0] if len(achados) == 1 else ("DUPLICADO" if achados else ""), end="")' "$nome" "$sums")"
  [ -n "$registrado" ] || falha "$nome não está registrado em $sums"
  [ "$registrado" != DUPLICADO ] || falha "$nome aparece mais de uma vez em $sums"
  HASH_REF="$(sha_de "$REF_ARQ")" || erro_comparacao "SHA-256 da referência"
  [ "$HASH_REF" = "$registrado" ] || falha "SHA-256 de $nome não confere com o registrado em $sums"
  # Hash do conteúdo versionado (o do git, LF), igual em qualquer máquina; a cópia de trabalho pode estar em CRLF.
  HASH_CONF="$(git show HEAD:supabase/conferencia/pos-aplicacao.sql | sha256sum)" || erro_comparacao "SHA-256 do pos-aplicacao.sql"
  HASH_CONF="${HASH_CONF:0:64}"
  HASH_WRAPPER="$(sha_de scripts/banco/supabase-alvo.sh)" || erro_comparacao "SHA-256 do wrapper"
}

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
  homolog:contar-bairros)
    travas_contagem
    C1=(docker run --rm -e DB_URL -v "$COPIA_W:/contagem:ro" postgres:17
        "${PSQL_NO_DOCKER[@]}" -X -q -A -t -F '|' -v ON_ERROR_STOP=1 -f /contagem/contar-bairros.sql)
    PASSOS=(C1) ;;
  homolog:deriva)
    C1=(docker run --rm -e DB_URL -v "$RAIZ_W:/repo:ro" postgres:17
        "${PSQL_NO_DOCKER[@]}" -X -At -v ON_ERROR_STOP=1 -f /repo/supabase/conferencia/pos-aplicacao.sql)
    PASSOS=(C1)
    travas_git_deriva     # 1. repositório
    conferir_referencia   # 2. referência
    preparar_registro ;;  # 3. registro (tudo antes de conectar)
  homolog:corrigir)
    [[ "$ARQ" =~ ^supabase/correcoes/[0-9]{8}_[a-z0-9_]+\.sql$ ]] \
      || falha "corrigir aceita só supabase/correcoes/<AAAAMMDD_nome>.sql (caminho relativo à raiz do repositório)"
    [ ! -L "$ARQ" ] && [ ! -L supabase/correcoes ] || falha "o arquivo de correção (ou a pasta) é um link"
    [ -f "$ARQ" ] || falha "arquivo de correção não encontrado: $ARQ"
    NOME="${ARQ##*/}"
    [ -f supabase/correcoes/SHA256SUMS ] || falha "supabase/correcoes/SHA256SUMS não existe (o hash tem de estar registrado)"
    REGISTRADO="$(python -I -c '
import re, sys
nome, achados = sys.argv[1], []
for l in open("supabase/correcoes/SHA256SUMS", encoding="utf-8"):
    m = re.match(r"^([0-9a-f]{64}) [ *](\S+)\s*$", l)
    if m and m[2] == nome: achados.append(m[1])
print(achados[0] if len(achados) == 1 else ("DUPLICADO" if achados else ""), end="")' "$NOME")"
    [ -n "$REGISTRADO" ] || falha "$NOME não está registrado em supabase/correcoes/SHA256SUMS"
    [ "$REGISTRADO" != DUPLICADO ] || falha "$NOME aparece mais de uma vez em supabase/correcoes/SHA256SUMS"
    # Roda uma cópia: o hash é o da cópia, e é ela que vai para o psql (nada muda entre conferir e rodar).
    COPIA_DIR="$(mktemp -d)"; trap 'rm -rf "$COPIA_DIR"' EXIT
    cp "$ARQ" "$COPIA_DIR/$NOME"
    COPIA_W="$(cygpath -m "$COPIA_DIR" 2>/dev/null || echo "$COPIA_DIR")"   # o python do Windows não abre /tmp/...
    HASH="$(python -I -c 'import hashlib, sys; print(hashlib.sha256(open(sys.argv[1], "rb").read()).hexdigest(), end="")' "$COPIA_W/$NOME")"
    if [ "$HASH" != "$REGISTRADO" ]; then
      # (o grep do Git Bash ignora o CR do fim de linha; por isso a comparação com o arquivo sem CR)
      cmp -s "$COPIA_DIR/$NOME" <(tr -d '\r' < "$COPIA_DIR/$NOME") || falha "SHA-256 de $NOME não confere com o registrado (o arquivo tem CRLF; o registrado é do arquivo com LF)"
      falha "SHA-256 de $NOME não confere com o registrado em supabase/correcoes/SHA256SUMS"
    fi
    # Estado do git: o que roda é exatamente o que está no origin/main.
    git rev-parse --is-inside-work-tree >/dev/null 2>&1 || falha "corrigir exige o repositório git (não achei .git na raiz)"
    RAMO="$(git symbolic-ref --quiet --short HEAD 2>/dev/null)" || falha "HEAD destacado; corrigir exige o ramo main"
    [ "$RAMO" = main ] || falha "corrigir exige o ramo main (atual: $RAMO)"
    git fetch --quiet origin main 2>/dev/null || falha "não deu para atualizar o origin/main (git fetch origin main); sem isso não há como conferir o commit"
    COMMIT="$(git rev-parse HEAD)"; COMMIT_ORIGEM="$(git rev-parse --verify --quiet origin/main)" || falha "origin/main não existe"
    [ "$COMMIT" = "$COMMIT_ORIGEM" ] || falha "HEAD ($COMMIT) difere do origin/main ($COMMIT_ORIGEM); corrigir só roda o que já está no origin/main"
    SUJO="$(git status --porcelain --untracked-files=all)"
    [ -z "$SUJO" ] || falha "a árvore não está limpa (modificado ou fora do git; o .gitignore não conta): $(head -5 <<<"$SUJO" | tr '\n' ' ')"
    git ls-files --error-unmatch -- "$ARQ" supabase/correcoes/SHA256SUMS >/dev/null 2>&1 \
      || falha "$ARQ e supabase/correcoes/SHA256SUMS têm de estar no git"
    HASH_WRAPPER="$(sha256sum scripts/banco/supabase-alvo.sh | cut -c1-64)"
    preparar_registro
    C1=(docker run --rm -e DB_URL -v "$COPIA_W:/correcao:ro" postgres:17
        "${PSQL_NO_DOCKER[@]}" -X -v ON_ERROR_STOP=1 -f "/correcao/$NOME")
    C2=(docker run --rm -e DB_URL -v "$RAIZ_W:/repo:ro" postgres:17
        "${PSQL_NO_DOCKER[@]}" -X -At -v ON_ERROR_STOP=1 -f /repo/supabase/conferencia/pos-aplicacao.sql)
    PASSOS=(C1 C2) ;;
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

if [ "$ACAO" = contar-bairros ]; then
  echo "git: ramo $RAMO · commit $COMMIT (= origin/$RAMO = remoto) · origin oficial · árvore limpa · wrapper SHA-256 $HASH_WRAPPER"
  echo "SQL: $SQL_CONTAGEM (cópia do commit) · SHA-256 $HASH_SQL (= SHA256SUMS) · transação READ ONLY com statement_timeout"
  echo "registro: $REGISTRO"
  if [ "$SIMULAR" = --simular ]; then echo "SIMULAÇÃO: travas ok, nada foi executado nem registrado."; exit 0; fi
  QUANDO="$(date -u +%Y%m%dT%H%M%SZ)"
  linha_contagem() {  # contagens, código → uma linha no registro (sem segredo, sem nome de bairro)
    printf '%s contar-bairros alvo=%s ramo=%s commit=%s sql_sha256=%s wrapper_sha256=%s contagens=%s codigo=%s\n' \
      "$QUANDO" "$ALVO" "$RAMO" "$COMMIT" "$HASH_SQL" "$HASH_WRAPPER" "$1" "$2" >> "$REGISTRO"
  }
  set +e; BRUTA="$("${C1[@]}" 2>"$ERRO_ARQ")"; RC=$?; set -e
  if [ $RC != 0 ]; then
    linha_contagem - "$RC" || true
    echo "a contagem falhou (código $RC do psql); nada foi contado. Mensagem do psql:" >&2
    while IFS= read -r l; do printf '%s\n' "${l//"$DB_URL"/<DB_URL>}"; done < <(head -5 "$ERRO_ARQ") >&2
    exit $RC
  fi
  LIMPA="$(tr -d '\r' <<<"$BRUTA")"
  LINHA="$(head -1 <<<"$LIMPA")"; DETALHE="$(tail -n +2 <<<"$LIMPA")"
  # 1ª linha C|n|n|n; as demais, B|nome|taxa|ativo (nome sem "|"; taxa com 2 casas ou "-"; ativo t/f). Qualquer outra
  # coisa = 11, e nada da saída aparece.
  FORMATO=1
  [[ "$LINHA" =~ ^C\|[0-9]+\|[0-9]+\|[0-9]+$ ]] || FORMATO=0
  NLIN=0
  if [ $FORMATO = 1 ] && [ -n "$DETALHE" ]; then
    while IFS= read -r l; do
      [[ "$l" =~ ^B\|[^|]+\|([0-9]+\.[0-9]{2}|-)\|[tf]$ ]] || { FORMATO=0; break; }
      NLIN=$((NLIN+1))
    done <<<"$DETALHE"
  fi
  if [ $FORMATO = 0 ]; then
    linha_contagem fora_do_formato 11 || true
    echo "saída do psql fora do formato (C|n|n|n e linhas B|nome|taxa|ativo); ela não é mostrada. Nada foi declarado." >&2
    exit 11
  fi
  CONTAGENS="${LINHA#C|}"
  DETALHE_ARQ="$DIR_REGISTRO/contar-bairros-$ALVO-$QUANDO.txt"
  if [ $NLIN -gt 0 ]; then sed 's/^B|//' <<<"$DETALHE" > "$DETALHE_ARQ"; else : > "$DETALHE_ARQ"; fi \
    || falha "não deu para gravar o detalhe em $DETALHE_ARQ"
  DETALHE_SHA="$(sha256sum "$DETALHE_ARQ" | cut -c1-64)"
  linha_contagem "$CONTAGENS linhas=$NLIN detalhe=$DETALHE_ARQ detalhe_sha256=$DETALHE_SHA" 0 || falha "não deu para gravar o registro em $REGISTRO"
  echo "contagens (com_polo|vizinhos_a_materializar|com_taxa): $CONTAGENS"
  echo "bairros lidos (nome|taxa|ativo): $NLIN, gravados em $DETALHE_ARQ (SHA-256 $DETALHE_SHA; não mostrados aqui)"
  echo "contar-bairros.sql SHA-256: $HASH_SQL"
  exit 0
fi

if [ "$ACAO" = deriva ]; then
  # 4. Imprime e, com --simular, para.
  echo "git: ramo main · commit $COMMIT (= origin/main = remoto) · origin oficial · árvore limpa"
  echo "referência: $REF_ARQ · SHA-256 $HASH_REF (= SHA256SUMS)"
  echo "wrapper SHA-256 $HASH_WRAPPER · pos-aplicacao.sql (versionado) SHA-256 $HASH_CONF"
  echo "registro: $REGISTRO${PARA_E2E:+ · com ficha do E2E se não houver deriva}"
  [ -n "$PARA_E2E" ] && echo "AVISO: --para-e2e: a ficha ainda NÃO é trava efetiva: o lançador do E2E não a exige até a fatia 2."
  if [ "$SIMULAR" = --simular ]; then echo "SIMULAÇÃO: travas ok, nada foi executado nem registrado."; exit 0; fi
  QUANDO="$(date -u +%Y%m%dT%H%M%SZ)"
  SAIDA="$DIR_REGISTRO/deriva-$ALVO-$QUANDO.txt"
  TMPD="$(mktemp -d)"; trap 'rm -rf "$TMPD"' EXIT
  FICHA_ID=""
  linha_deriva() {  # resultado, sha da saída, [extra] → uma linha no registro (sem segredo)
    printf '%s deriva alvo=%s commit=%s referencia_sha256=%s conferencia_sha256=%s saida=%s saida_sha256=%s resultado=%s%s\n' \
      "$QUANDO" "$ALVO" "$COMMIT" "$HASH_REF" "$HASH_CONF" "$SAIDA" "$2" "$1" "${3:-}" >> "$REGISTRO"
  }
  erro_registrado() { linha_deriva ERRO "${SAIDA_SHA:--}" " motivo=$1" || true; erro_comparacao "$1"; }
  # 5. Conferir (só leitura). psql com erro: para com o código dele e não declara nem "nenhuma" nem "deriva".
  set +e; "${C1[@]}" > "$SAIDA"; RC=$?; set -e
  SAIDA_SHA=""
  if [ $RC != 0 ]; then
    linha_deriva ERRO "$(sha_de "$SAIDA" || echo -)" " psql_codigo=$RC" || true
    echo "o conferir falhou (código $RC do psql): nada foi declarado. Traga a mensagem acima." >&2
    exit $RC
  fi
  SAIDA_SHA="$(sha_de "$SAIDA")" || erro_registrado "sha256_da_saida"
  # 6. Normaliza (só tira as linhas exatamente BEGIN, ROLLBACK e DO) e compara. grep 1 = nada sobrou = saída vazia.
  set +e; grep -v -x -E 'BEGIN|ROLLBACK|DO' "$SAIDA" > "$TMPD/normalizada"; RCG=$?; set -e
  case $RCG in 0) ;; 1) : > "$TMPD/normalizada" ;; *) erro_registrado "normalizacao_grep_$RCG" ;; esac
  if [ ! -s "$TMPD/normalizada" ] || ! grep -q '^3e veredito: OK' "$TMPD/normalizada"; then
    linha_deriva DERIVA "$SAIDA_SHA" " motivo=conferir_incompleto" || erro_comparacao "não deu para gravar o registro"
    echo "DERIVA DETECTADA: a fase para. conferir incompleto (saída vazia ou sem \"3e veredito: OK\"); saída em $SAIDA" >&2
    exit 10
  fi
  set +e; diff -u --label "referência ($REF_ARQ)" --label "alvo agora" "$REF_ARQ" "$TMPD/normalizada" > "$TMPD/diff"; RCD=$?; set -e
  case $RCD in
    0) ;;
    1) linha_deriva DERIVA "$SAIDA_SHA" || erro_comparacao "não deu para gravar o registro"
       echo "DERIVA DETECTADA: a fase para. Diferença (referência → alvo agora; só catálogo e privilégio):" >&2
       cat "$TMPD/diff" >&2
       exit 10 ;;
    *) erro_registrado "diff_$RCD" ;;
  esac
  # 7 e 8. Nenhuma deriva: registra; com --para-e2e, a ficha (escrita à parte e renomeada no fim).
  EXTRA_LINHA=""
  if [ -n "$PARA_E2E" ]; then
    FICHA_ID="$(od -An -tx1 -N12 /dev/urandom | tr -d ' \n')"
    [[ "$FICHA_ID" =~ ^[0-9a-f]{24}$ ]] || erro_registrado "id_da_ficha"
    AGORA="$(date -u +%s)"
    FICHA="$DIR_REGISTRO/deriva-e2e-$FICHA_ID.ficha"
    printf 'id=%s\ncriada_utc=%s\nexpira_utc=%s\ncommit=%s\nreferencia_sha256=%s\nsaida_sha256=%s\ntrava_efetiva=nao\n' "$FICHA_ID" \
      "$(date -u -d "@$AGORA" +%Y-%m-%dT%H:%M:%SZ)" "$(date -u -d "@$((AGORA + VALIDADE_FICHA_S))" +%Y-%m-%dT%H:%M:%SZ)" \
      "$COMMIT" "$HASH_REF" "$SAIDA_SHA" > "$TMPD/ficha" || erro_registrado "ficha"
    EXTRA_LINHA=" ficha=$FICHA_ID"
  fi
  linha_deriva nenhuma "$SAIDA_SHA" "$EXTRA_LINHA" || erro_comparacao "não deu para gravar o registro"
  if [ -n "$PARA_E2E" ]; then
    mv "$TMPD/ficha" "$FICHA.tmp" && mv "$FICHA.tmp" "$FICHA" || erro_comparacao "não deu para gravar a ficha do E2E"
    echo "ficha do E2E: $FICHA (vale ${VALIDADE_FICHA_S}s, uso único)"
    echo "AVISO: a ficha ainda NÃO é trava efetiva: o lançador do E2E não a exige até a fatia 2 (fatia 2)."
  fi
  echo "deriva: nenhuma (referência ${HASH_REF:0:12}, commit ${COMMIT:0:12})"
  exit 0
fi

ESCREVE=0; case "$ACAO" in repair|push|carga|corrigir) ESCREVE=1 ;; esac
if [ $ESCREVE = 1 ] && [ "$ACAO" = corrigir ]; then
  echo "correção: $ARQ · SHA-256 $HASH (= registrado em supabase/correcoes/SHA256SUMS) · psql ON_ERROR_STOP=1, sem -1; depois, conferir"
  echo "git: ramo main · commit $COMMIT (= origin/main) · árvore limpa · wrapper SHA-256 $HASH_WRAPPER"
  echo "registro: $REGISTRO"
  echo "cabeçalho do script:"; sed -n '/^--/!q;p' "$COPIA_DIR/$NOME" | sed 's/^/  /'
  if [ "$SIMULAR" = --simular ]; then
    echo "SIMULAÇÃO: travas ok; aqui pediria que se digitasse '$REF'. Nada foi executado."; exit 0
  fi
  printf 'Para escrever em %s (%s), digite o ref do alvo: ' "$ALVO" "$REF"
  RESPOSTA=""; read -r RESPOSTA || true
  [ "$RESPOSTA" = "$REF" ] || falha "confirmação não confere; nada foi escrito"
  # Registro (uma linha por evento, sem segredo) e execução passo a passo: o código de cada passo vai para o registro.
  QUANDO="$(date -u +%Y%m%dT%H%M%SZ)"
  registrar() { printf '%s %s\n' "$QUANDO" "$*" >> "$REGISTRO" || falha "não deu para gravar em $REGISTRO"; echo "registro: $QUANDO $*"; }
  registrar "início alvo=$ALVO ref_digitado=$RESPOSTA commit=$COMMIT arquivo=$ARQ sha256=$HASH wrapper_sha256=$HASH_WRAPPER"
  set +e; "${C1[@]}"; RC1=$?; set -e
  registrar "correção código=$RC1"
  if [ $RC1 != 0 ]; then
    echo "A CORREÇÃO FALHOU (código $RC1): a transação voltou. Não rode o conferir nem o E2E; traga o erro inteiro." >&2
    exit $RC1
  fi
  SAIDA_CONFERIR="$DIR_REGISTRO/conferir-$QUANDO.txt"
  set +e; "${C2[@]}" > "$SAIDA_CONFERIR"; RC2=$?; set -e
  cat "$SAIDA_CONFERIR"
  registrar "conferir código=$RC2 saída=$SAIDA_CONFERIR sha256=$(sha256sum "$SAIDA_CONFERIR" | cut -c1-64)"
  echo "E2E DA HOMOLOGAÇÃO CONTINUA BLOQUEADO: compare $SAIDA_CONFERIR com a referência (ação deriva, SEG-03). Se divergir, pare."
  exit $RC2
elif [ $ESCREVE = 1 ]; then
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
