#!/usr/bin/env bash
# =====================================================================================================================
# PROD-01: roteiro da fase de produção do banco (plano: supabase/producao/plano-fase-producao.md).
# Implementado SÓ o modo "inventario" (seção 9 do plano; autorizado pelo Alfredo em 09/12: PR sem merge, só testes
# locais, SEM rodar contra a produção). Rodar de verdade exige auditoria do ChatGPT (GOV-01) e um OK do Alfredo à parte.
# Os outros modos existem só como recusa explícita.
#
# Uso (Git Bash, na raiz ou em qualquer pasta do repositório). A URL com a senha vem do KeePassXC, colada num read
# silencioso; NUNCA digitada no comando (iria para o histórico do shell):
#   read -rs PROD_DB_URL && export PROD_DB_URL      # colar a URL copiada do KeePassXC; nada aparece nem fica no histórico
#   PRODUCAO_DIR_CIFRADO=<pasta no volume cifrado> scripts/banco/producao.sh inventario
#   unset PROD_DB_URL
#
# Não reutiliza o supabase-alvo.sh nem lê .env (seção 2). A credencial vem só do ambiente do processo (o Alfredo a
# põe a partir do KeePassXC, em memória). O roteiro:
#   1. trava o código exato: origin oficial, ramo main, HEAD = origin/main = remoto, árvore limpa, e o COMMIT_APROVADO
#      da seção 3.4 do plano (do próprio HEAD) tem de ser o HEAD ou um ancestral dele cujo diff até o HEAD mexa SÓ no
#      plano (o PR que preenche a 3.4 não pode trazer código novo; um commit não contém o próprio hash);
#   2. confere os hashes da 3.4: lista FECHADA de migrations (conteúdo, ordem e quantidade das versões depois de
#      20261116112829), inventario.sql e pos-aplicacao.sql (os scripts de desfazer e a staging são dos outros modos);
#   3. confere o alvo: PROD_DB_URL no pooler da produção (porta 6543, usuário postgres.<ref>, banco postgres), recusa
#      se o ref da homologação aparecer em QUALQUER variável do ambiente, ou se já houver PG* no ambiente;
#   4. senha só por PGPASSFILE (seção 3.3): arquivo de nome aleatório dentro de PRODUCAO_DIR_CIFRADO, uma linha presa
#      a host:6543:postgres:usuário, ACL só do usuário (icacls), apagado em sucesso, erro e Ctrl+C (trap), e conferido
#      que sumiu; arquivo que sobrou de execução anterior = recusa (só o caminho é mostrado);
#   5. psql nativo 17, sem URL na linha de comando, com PGOPTIONS só de leitura e statement_timeout; o SQL roda de uma
#      cópia tirada do commit (git show);
#   6. evidência numa pasta nova por execução (PRODUCAO_DIR_CIFRADO/producao-AAAA-MM-DD/inventario-HHMMSSZ/): saída
#      FILTRADA (URL, senha e usuário com senha trocados por <redigido>), SHA-256 por seção, metadados (commit, hashes
#      conferidos), SHA256SUMS.txt e, no fim, varredura de segredo em tudo o que foi escrito (achou = código 12).
# Códigos: 0 ok · 9 recusa (nada conectou) · 11 erro de formato ou ferramenta · 12 segredo na evidência · outro = psql.
# Testes: scripts/banco/testar-producao.sh (psql falso, nada conecta) e scripts/banco/testar-inventario-pg.sh
# (o inventario.sql num Postgres 17 local descartável).
# =====================================================================================================================
set -euo pipefail
export MSYS_NO_PATHCONV=1
# (o Python roda com -I -X utf8: isolado e com saída em UTF-8 também no Windows)
REF_PRODUCAO=rlwmeirtxlocznbpfvff
REF_HOMOLOG=lyxlfhoajxqsdxodlqph
ORIGEM_OFICIAL=https://github.com/Alfredsan/Alfredsiteloja.git
PLANO=supabase/producao/plano-fase-producao.md
SQL_INVENTARIO=supabase/producao/inventario.sql
SQL_CONFERENCIA=supabase/conferencia/pos-aplicacao.sql
ULTIMA_APLICADA=20261116112829        # última versão já no histórico da produção antes da Fase 1 (MIG-01)
PREFIXO_PASS=pgpass-prod-inventario-
falha() { echo "RECUSADO: $*" >&2; exit 9; }
w() { cygpath -m "$1" 2>/dev/null || printf '%s' "$1"; }   # caminho que o Python e o psql do Windows abrem
erro()  { echo "ERRO: $*" >&2; exit 11; }

cd "$(dirname "$0")/../.."
MODO="${1:-}"
[ $# -eq 1 ] || falha "uso: scripts/banco/producao.sh <modo> (um argumento só; hoje só 'inventario' está implementado)"
case "$MODO" in
  inventario) ;;
  backup|ensaio-restauracao|reexportar|previa-push|repair|push|carga|desfazer-carga)
    falha "modo '$MODO' ainda não implementado (PROD-01, seção 9: só o inventario existe; nada foi executado)" ;;
  *) falha "modo desconhecido: '$MODO'" ;;
esac

# ---- 1. código exato ------------------------------------------------------------------------------------------------
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || falha "exige o repositório git"
url_cfg="$(git config --get remote.origin.url 2>/dev/null)" || falha "exige o remote origin"
url_exp="$(git remote get-url origin 2>/dev/null)" || falha "exige o remote origin"
[ "$url_cfg" = "$ORIGEM_OFICIAL" ] && [ "$url_exp" = "$ORIGEM_OFICIAL" ] \
  || falha "o origin não é o repositório oficial ($ORIGEM_OFICIAL); espelho, fork ou insteadOf não valem"
RAMO="$(git symbolic-ref --quiet --short HEAD 2>/dev/null)" || falha "HEAD destacado; exige o ramo main"
[ "$RAMO" = main ] || falha "exige o ramo main (atual: $RAMO)"
git fetch --quiet origin main 2>/dev/null || falha "git fetch origin main falhou"
COMMIT="$(git rev-parse HEAD)"
COMMIT_ORIGEM="$(git rev-parse --verify --quiet origin/main)" || falha "origin/main não existe"
remoto="$(git ls-remote origin refs/heads/main 2>/dev/null)" || falha "git ls-remote origin falhou"
remoto="${remoto%%[[:space:]]*}"
[ -n "$remoto" ] && [ "$remoto" = "$COMMIT_ORIGEM" ] || falha "o origin/main local não bate com o remoto"
[ "$COMMIT" = "$COMMIT_ORIGEM" ] || falha "HEAD ($COMMIT) difere do origin/main ($COMMIT_ORIGEM)"
sujo="$(git status --porcelain --untracked-files=all)"
[ -z "$sujo" ] || falha "a árvore não está limpa: $(head -3 <<<"$sujo" | tr '\n' ' ')"

TMPD="$(mktemp -d)"
PASSFILE=""
limpar() {
  local rc=$?
  if [ -n "$PASSFILE" ] && [ -e "$PASSFILE" ]; then
    # sobrescreve antes de apagar; depois confere que sumiu. Em SSD isso NÃO garante apagamento forense (nivelamento de
    # desgaste, TRIM): a proteção é o arquivo só existir dentro do volume cifrado (plano, 3.3 e 7.5).
    head -c 512 /dev/zero > "$PASSFILE" 2>/dev/null || true
    rm -f -- "$PASSFILE"
    if [ -e "$PASSFILE" ]; then echo "ATENÇÃO: o arquivo de senha NÃO foi apagado: $PASSFILE (apague à mão)" >&2; rc=13; fi
  fi
  rm -rf -- "$TMPD"
  exit $rc
}
trap limpar EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# ---- 2. seção 3.4 do plano (lida do commit) e hashes -----------------------------------------------------------------
git show "HEAD:$PLANO" > "$TMPD/plano.md" 2>/dev/null || falha "não deu para ler $PLANO do commit"
python -I -X utf8 - "$(w "$TMPD/plano.md")" > "$TMPD/aprovado.txt" <<'PY' || exit $?
import re, sys
texto = open(sys.argv[1], encoding="utf-8").read()
m = re.search(r"^### 3\.4 .*?^```\n(.*?)^```", texto, re.S | re.M)
if not m:
    print("RECUSADO: seção 3.4 do plano sem o bloco de código", file=sys.stderr); sys.exit(9)
bloco = m.group(1)
commit, migs, shas, total = None, [], [], None
for l in bloco.splitlines():
    l = l.split("#", 1)[0].strip()
    if not l: continue
    p = l.split()
    if p[0].startswith("COMMIT_APROVADO="):
        commit = p[0].split("=", 1)[1]
    elif p[0] == "migration":
        if len(p) != 4 or "<" in p[2] or not re.fullmatch(r"[0-9a-f]{64}", p[3]):
            print(f"RECUSADO: linha de migration não preenchida (preencha ou apague a linha opcional): {l}", file=sys.stderr); sys.exit(9)
        migs.append((p[1], p[2], p[3]))
    elif p[0] == "total":
        total = p[1]
    elif p[0] == "sha256":
        if len(p) != 3: continue
        shas.append((p[1], p[2]))
    # staging e outras linhas: dos outros modos
if not commit or not re.fullmatch(r"[0-9a-f]{40}", commit):
    print("RECUSADO: COMMIT_APROVADO não preenchido na seção 3.4 do plano (40 hex)", file=sys.stderr); sys.exit(9)
if not total or not total.isdigit() or int(total) != len(migs):
    print(f"RECUSADO: 'total' da 3.4 ({total}) não confere com as {len(migs)} linhas de migration", file=sys.stderr); sys.exit(9)
if [int(n) for n, _, _ in migs] != list(range(1, len(migs) + 1)):
    print("RECUSADO: numeração das migrations na 3.4 fora de ordem", file=sys.stderr); sys.exit(9)
print("COMMIT", commit)
for _, cam, h in migs: print("MIG", cam, h)
for cam, h in shas: print("SHA", cam, h)
PY
sed -i "s/\r$//" "$TMPD/aprovado.txt"
COMMIT_APROVADO="$(awk '$1=="COMMIT"{print $2}' "$TMPD/aprovado.txt")"
if [ "$COMMIT_APROVADO" != "$COMMIT" ]; then
  git merge-base --is-ancestor "$COMMIT_APROVADO" "$COMMIT" 2>/dev/null \
    || falha "COMMIT_APROVADO ($COMMIT_APROVADO) não é o HEAD nem um ancestral dele"
  mudou="$(git diff --name-only "$COMMIT_APROVADO" "$COMMIT")"
  [ "$mudou" = "$PLANO" ] || falha "entre o COMMIT_APROVADO e o HEAD mudou mais que o plano: $(tr '\n' ' ' <<<"$mudou")"
fi
sha_commit() { git show "HEAD:$1" 2>/dev/null | sha256sum | cut -c1-64; }
# lista fechada: as versões depois de ULTIMA_APLICADA no commit têm de ser exatamente as da 3.4, na mesma ordem
git ls-tree --name-only HEAD supabase/migrations/ | sort > "$TMPD/todas.txt"
awk -F/ -v u="$ULTIMA_APLICADA" '{split($3,a,"_"); if (a[1] > u) print $0}' "$TMPD/todas.txt" > "$TMPD/no-commit.txt"
awk '$1=="MIG"{print $2}' "$TMPD/aprovado.txt" > "$TMPD/na-lista.txt"
cmp -s "$TMPD/no-commit.txt" "$TMPD/na-lista.txt" \
  || falha "migrations do commit (depois de $ULTIMA_APLICADA) diferem da lista fechada da 3.4: $(diff "$TMPD/na-lista.txt" "$TMPD/no-commit.txt" | grep '^[<>]' | tr '\n' ' ')"
while read -r tipo cam h; do
  [ "$tipo" = MIG ] || continue
  [ "$(sha_commit "$cam")" = "$h" ] || falha "SHA-256 de $cam não confere com a 3.4"
done < "$TMPD/aprovado.txt"
for exigido in "$SQL_INVENTARIO" "$SQL_CONFERENCIA"; do
  h="$(awk -v c="$exigido" '$1=="SHA" && $2==c {print $3}' "$TMPD/aprovado.txt")"
  [[ "$h" =~ ^[0-9a-f]{64}$ ]] || falha "a 3.4 não traz o SHA-256 de $exigido"
  [ "$(sha_commit "$exigido")" = "$h" ] || falha "SHA-256 de $exigido não confere com a 3.4"
done
git show "HEAD:$SQL_INVENTARIO" > "$TMPD/inventario.sql" || erro "não deu para copiar o $SQL_INVENTARIO do commit"
HASH_SQL="$(sha256sum "$TMPD/inventario.sql" | cut -c1-64)"
HASH_WRAPPER="$(sha_commit scripts/banco/producao.sh)"

# ---- 3. alvo ---------------------------------------------------------------------------------------------------------
[ -n "${PROD_DB_URL:-}" ] || falha "defina PROD_DB_URL (a partir do KeePassXC, só no ambiente deste processo)"
for v in PGPASSWORD PGPASSFILE PGHOST PGHOSTADDR PGPORT PGUSER PGDATABASE PGSERVICE PGSERVICEFILE PGOPTIONS PGSSLMODE; do
  [ -z "${!v+x}" ] || falha "a variável $v já está no ambiente; o roteiro só aceita a conexão que ele mesmo monta"
done
if env | grep -q "$REF_HOMOLOG"; then falha "o ref da homologação aparece no ambiente deste processo"; fi
# decompõe a URL sem imprimi-la (só host, porta, usuário e banco saem; a senha fica no ambiente)
python -I -X utf8 - > "$TMPD/alvo.txt" <<'PY' || falha "PROD_DB_URL fora do formato esperado (postgresql://usuário:senha@host:porta/banco)"
import os, sys
from urllib.parse import urlsplit, unquote
u = urlsplit(os.environ["PROD_DB_URL"])
if u.scheme not in ("postgresql", "postgres") or not u.hostname or not u.username or u.password is None:
    sys.exit(1)
if u.query or u.fragment: sys.exit(1)
print(u.hostname, u.port or "", unquote(u.username), (u.path or "/").lstrip("/"))
PY
sed -i "s/\r$//" "$TMPD/alvo.txt"
read -r HOST PORTA USUARIO BANCO < "$TMPD/alvo.txt"
[[ "$HOST" =~ ^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$ ]] || falha "host não é o pooler do Supabase ($HOST)"
[ "$PORTA" = 6543 ] || falha "porta tem de ser 6543 (pooler); veio '${PORTA:-vazia}'"
[ "$USUARIO" = "postgres.$REF_PRODUCAO" ] || falha "usuário tem de ser postgres.$REF_PRODUCAO"
[ "$BANCO" = postgres ] || falha "banco tem de ser postgres"

# ---- 4. pasta cifrada, resíduos e arquivo de senha ----------------------------------------------------------------
DIR_C="${PRODUCAO_DIR_CIFRADO:-}"
[ -n "$DIR_C" ] && [ -d "$DIR_C" ] && [ -w "$DIR_C" ] && [ ! -L "$DIR_C" ] \
  || falha "defina PRODUCAO_DIR_CIFRADO com uma pasta gravável dentro do volume cifrado montado (seção 7.5)"
raiz="$(pwd -P)"; dc="$(cd "$DIR_C" && pwd -P)"
case "${dc,,}/" in "${raiz,,}"/*) falha "PRODUCAO_DIR_CIFRADO está dentro do checkout" ;; esac
residuos="$( { find "$DIR_C" -maxdepth 1 -name "${PREFIXO_PASS}*" 2>/dev/null; find "${TEMP:-/tmp}" -maxdepth 1 -name "${PREFIXO_PASS}*" 2>/dev/null; } | sort -u)"
[ -z "$residuos" ] || falha "sobrou arquivo de senha de execução anterior (apague à mão, sem abrir): $(tr '\n' ' ' <<<"$residuos")"
command -v psql >/dev/null || falha "psql nativo não encontrado no PATH"
versao="$(psql --version 2>/dev/null)" || falha "psql --version falhou"
[[ "$versao" =~ \ 17(\.|$) ]] || falha "o psql tem de ser da versão 17 (veio: $versao)"

PASSFILE="$DIR_C/${PREFIXO_PASS}$(od -An -tx1 -N12 /dev/urandom | tr -d ' \n')"
( umask 077; : > "$PASSFILE" ) || erro "não deu para criar o arquivo de senha"
if command -v icacls >/dev/null 2>&1; then
  PW="$(cygpath -w "$PASSFILE" 2>/dev/null || echo "$PASSFILE")"
  icacls "$PW" /inheritance:r /grant:r "${USERNAME:-$USER}:(R,W)" >/dev/null 2>&1 || erro "icacls não conseguiu restringir o arquivo de senha"
  aces="$(icacls "$PW" 2>/dev/null | grep -c ':(' || true)"
  [ "$aces" = 1 ] || erro "a ACL do arquivo de senha tem $aces entradas (esperado: só o usuário)"
fi
# a senha vai do ambiente direto para o arquivo (sem argumento, eco ou log); ':' e '\' escapados (formato do pgpass)
PASSFILE="$(w "$PASSFILE")" python -I -X utf8 - <<'PY' || erro "não deu para escrever o arquivo de senha"
import os
from urllib.parse import urlsplit, unquote
u = urlsplit(os.environ["PROD_DB_URL"])
esc = lambda s: s.replace("\\", "\\\\").replace(":", "\\:")
with open(os.environ["PASSFILE"], "w", encoding="utf-8", newline="\n") as f:
    f.write(":".join([esc(u.hostname), "6543", "postgres", esc(unquote(u.username)), esc(unquote(u.password))]) + "\n")
PY

# ---- 5 e 6. roda e grava a evidência -------------------------------------------------------------------------------
QUANDO="$(date -u +%Y%m%dT%H%M%SZ)"
EVID="$DIR_C/producao-$(date -u +%Y-%m-%d)/inventario-${QUANDO#*T}"
mkdir -p "$EVID" || erro "não deu para criar a pasta de evidência"
echo "alvo: produção · ref $REF_PRODUCAO · host $HOST · porta $PORTA · usuário $USUARIO · banco $BANCO (senha não exibida)"
echo "código: commit $COMMIT (= origin/main = remoto) · aprovado $COMMIT_APROVADO · inventario.sql $HASH_SQL"
echo "evidência: $EVID"
set +e
env -u PROD_DB_URL PGHOST="$HOST" PGPORT=6543 PGUSER="$USUARIO" PGDATABASE=postgres PGSSLMODE=require \
    PGPASSFILE="$(w "$PASSFILE")" PGAPPNAME=prod01-inventario \
    PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=30s' \
    psql -X -A -t -F '|' -v ON_ERROR_STOP=1 -f "$(w "$TMPD/inventario.sql")" > "$TMPD/bruta.txt" 2> "$TMPD/erro.txt"
RC=$?
set -e
# filtro: tira a URL, a senha (crua e codificada) e o par usuário:senha de tudo o que vai para a evidência
filtrar() {
  python -I -X utf8 - "$(w "$1")" "$(w "$2")" <<'PY'
import os, sys
from urllib.parse import urlsplit, unquote
url = os.environ["PROD_DB_URL"]; u = urlsplit(url)
segredos = sorted({s for s in (url, u.password, unquote(u.password or "")) if s}, key=len, reverse=True)
t = open(sys.argv[1], encoding="utf-8", errors="replace").read()
for s in segredos: t = t.replace(s, "<redigido>")
open(sys.argv[2], "w", encoding="utf-8", newline="\n").write(t)
PY
}
filtrar "$TMPD/erro.txt" "$EVID/stderr.txt"
filtrar "$TMPD/bruta.txt" "$EVID/saida.txt"
rm -f "$TMPD/bruta.txt" "$TMPD/erro.txt"
{
  echo "quando_utc=$QUANDO"; echo "modo=inventario"; echo "commit=$COMMIT"; echo "commit_aprovado=$COMMIT_APROVADO"
  echo "inventario_sql_sha256=$HASH_SQL"; echo "wrapper_sha256=$HASH_WRAPPER"; echo "psql_codigo=$RC"
  echo "alvo=$REF_PRODUCAO host=$HOST porta=$PORTA usuario=$USUARIO banco=$BANCO"
  sed -n 's/^MIG /migration_conferida /p; s/^SHA /sha256_conferido /p' "$TMPD/aprovado.txt"
} > "$EVID/metadados.txt"
if [ $RC = 0 ]; then
  # SHA-256 por seção ("== id título"); as marcadas [fora do hash] ficam de fora da comparação, mas listadas
  python -I -X utf8 - "$(w "$EVID/saida.txt")" > "$EVID/secoes-sha256.txt" <<'PY' || erro "não deu para calcular os hashes por seção"
import hashlib, sys
secoes, atual = {}, None
for l in open(sys.argv[1], encoding="utf-8"):
    if l.startswith("== "):
        atual = l[3:].strip(); secoes[atual] = []
    elif atual is not None:
        secoes[atual].append(l)
if "fim" not in secoes: sys.exit(1)
for nome, linhas in secoes.items():
    if nome == "fim": continue
    h = hashlib.sha256("".join(linhas).encode()).hexdigest()
    print(f"{h}  {nome}{'  (fora da comparação)' if '[fora do hash]' in nome else ''}")
PY
fi
( cd "$EVID" && sha256sum metadados.txt saida.txt stderr.txt $( [ -f secoes-sha256.txt ] && echo secoes-sha256.txt ) > SHA256SUMS.txt )
# varredura final: nenhum segredo em nada do que foi escrito
python -I -X utf8 - "$(w "$EVID")" <<'PY' || { echo "SEGREDO ENCONTRADO NA EVIDÊNCIA: não compartilhe a pasta; avise o Alfredo." >&2; exit 12; }
import os, sys
from urllib.parse import urlsplit, unquote
url = os.environ["PROD_DB_URL"]; u = urlsplit(url)
segredos = {s.encode() for s in (url, u.password, unquote(u.password or "")) if s}
for raiz, _, arqs in os.walk(sys.argv[1]):
    for a in arqs:
        dados = open(os.path.join(raiz, a), "rb").read()
        if any(s in dados for s in segredos): sys.exit(1)
PY
if [ $RC != 0 ]; then
  echo "o psql falhou (código $RC); veja $EVID/stderr.txt (filtrado). Nada foi declarado." >&2
  exit $RC
fi
echo "inventário: ok · $(wc -l < "$EVID/secoes-sha256.txt") seções · varredura de segredo limpa"
