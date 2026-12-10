#!/usr/bin/env bash
# =====================================================================================================================
# Ensaio de restauração do backup de 03/12 (docs/banco/ensaio-restauracao-03-12.md, PR #99). NÃO conecta no Supabase:
# não lê .env, não usa URL remota. Postgres descartável no Docker, SEM rede e SEM porta publicada (tudo por docker exec).
#
# Uso (Git Bash, Docker ligado):
#   scripts/banco-local/ensaio-restauracao.sh <pasta do backup> <pasta de evidência> [<pasta do export de 06/12>]
#   - backup: roles.sql, schema.sql, data.sql (e schema-supabase-internos.sql, se existir). Só leitura.
#   - evidência: fora do repositório; recebe SÓ nomes, contagens e hashes.
#   - export de 06/12 (opcional): os *_rows.sql; deles sai só a contagem de linhas por tabela.
#   - INVENTARIO_COMMIT (padrão 6f1b22d, head do #95): de onde vem o supabase/producao/inventario.sql (git show).
#
# Regras (seção 2 do documento):
#   - os arquivos são copiados para uma pasta temporária fora do repositório; o container lê a cópia, só leitura;
#   - erros do psql saem só como arquivo:linha:SQLSTATE (VERBOSITY=sqlstate); o resto do stderr não é mostrado;
#   - ON_ERROR_STOP em toda etapa: qualquer erro para o ensaio;
#   - container, volume e cópia temporária são apagados no fim (trap), e o roteiro confere que sumiram.
# Saída: 0 = ensaio aprovado; 2 = parou (com a etapa); 3 = algo sobrou depois da limpeza.
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
[ $# -ge 2 ] || { echo "uso: $0 <pasta do backup> <pasta de evidência> [<pasta do export de 06/12>]"; exit 2; }
BACKUP="$1"; EVID="$2"; EXPORT="${3:-}"
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"; RAIZ_W="$(cd "$RAIZ" && (pwd -W 2>/dev/null || pwd))"   # o git (Windows) precisa do C:/...
INV_COMMIT="${INVENTARIO_COMMIT:-6f1b22d}"
NOME="ensaio-0312-$$"; VOL="$NOME-dados"
TMPD="$(mktemp -d "${ENSAIO_TMP:-${TMPDIR:-/tmp}}/ensaio-0312-XXXXXX")"
SUBIU=""

limpar() {
  if [ -n "$SUBIU" ]; then docker rm -f -v "$NOME" >/dev/null 2>&1; docker volume rm -f "$VOL" >/dev/null 2>&1; fi
  rm -rf "${TMPD:?}"
  local sobra=""
  [ -n "$(docker ps -aq --filter "name=^${NOME}\$" 2>/dev/null)" ] && sobra="container $NOME"
  [ -n "$(docker volume ls -q --filter "name=^${VOL}\$" 2>/dev/null)" ] && sobra="$sobra volume $VOL"
  [ -e "$TMPD" ] && sobra="$sobra cópia temporária"
  if [ -n "$sobra" ]; then echo "LIMPEZA: SOBROU $sobra. Ensaio reprovado até conferir."; exit 3; fi
  echo "limpeza: container, volume e cópia temporária apagados (conferido)."
}
trap limpar EXIT
parar() { echo "PAROU na etapa $1: $2"; exit 2; }
sha() { sha256sum "$1" | cut -c1-64; }

# ---- 1. arquivos e hashes ----------------------------------------------------------------------------------------
[ -d "$BACKUP" ] || parar 1 "a pasta do backup não existe"
for f in roles.sql schema.sql data.sql; do [ -f "$BACKUP/$f" ] || parar 1 "falta $f na pasta do backup"; done
mkdir -p "$EVID" || parar 1 "não dá para criar a pasta de evidência"
case "$(cd "$EVID" && pwd)/" in "$RAIZ"/*) parar 1 "a pasta de evidência não pode ficar dentro do repositório";; esac
ARQS="roles.sql schema.sql data.sql"; [ -f "$BACKUP/schema-supabase-internos.sql" ] && ARQS="roles.sql schema-supabase-internos.sql schema.sql data.sql"
: > "$EVID/hashes-backup.txt"
for f in $ARQS; do printf '%s  %s  %s bytes\n' "$(sha "$BACKUP/$f")" "$f" "$(wc -c < "$BACKUP/$f" | tr -d ' ')" >> "$EVID/hashes-backup.txt"; done
echo "== 1. hashes do backup (SHA-256, nome, bytes)"; cat "$EVID/hashes-backup.txt"
LISTA="$(cd "$BACKUP" && ls -1 2>/dev/null | grep -iE 'sha256|sha-256|hashes|checksum' | head -1)"
if [ -n "$LISTA" ]; then
  echo "lista de hashes encontrada na pasta: $LISTA"
  for f in $ARQS; do
    esperado="$(grep -iE "[[:space:]*]$f\$|[[:space:]]$f[[:space:]]" "$BACKUP/$LISTA" | grep -oiE '[0-9a-f]{64}' | head -1 | tr 'A-F' 'a-f')"
    [ -n "$esperado" ] || parar 1 "$f não está na lista $LISTA"
    [ "$esperado" = "$(sha "$BACKUP/$f")" ] || parar 1 "o hash de $f não confere com a lista $LISTA"
  done
  echo "hashes conferidos com a lista da época ($LISTA)." | tee -a "$EVID/hashes-backup.txt"
else
  echo "SEM lista de hashes na pasta: os hashes acima valem a partir de $(date +%d/%m/%Y) (provam só que os arquivos não mudam daqui em diante)." | tee -a "$EVID/hashes-backup.txt"
fi
for f in $ARQS; do cp "$BACKUP/$f" "$TMPD/$f" || parar 1 "cópia de $f"; [ "$(sha "$TMPD/$f")" = "$(sha "$BACKUP/$f")" ] || parar 1 "a cópia de $f não confere"; done
git -C "$RAIZ_W" show "$INV_COMMIT:supabase/producao/inventario.sql" > "$TMPD/inventario.sql" 2>/dev/null || parar 1 "não achei o inventario.sql no commit $INV_COMMIT"
echo "inventario.sql: commit $INV_COMMIT, SHA-256 $(sha "$TMPD/inventario.sql")" | tee "$EVID/inventario-origem.txt"

# ---- 2. versão major (do cabeçalho do próprio dump da produção) ---------------------------------------------------
VERSAO="$(grep -m1 -oE 'Dumped from database version [0-9]+(\.[0-9]+)*' "$TMPD/schema.sql" | grep -oE '[0-9]+(\.[0-9]+)*$')"
[ -n "$VERSAO" ] || parar 2 "o schema.sql não tem a linha 'Dumped from database version'"
MAJOR="${VERSAO%%.*}"
echo "== 2. versão da produção no dump: $VERSAO (major $MAJOR); imagem postgres:$MAJOR" | tee "$EVID/versao.txt"

# ---- 3. Postgres descartável ---------------------------------------------------------------------------------------
docker version >/dev/null 2>&1 || parar 3 "o Docker não está rodando"
TMPD_W="$(cygpath -m "$TMPD" 2>/dev/null || echo "$TMPD")"
SENHA="$(head -c 18 /dev/urandom | base64 | tr -dc 'A-Za-z0-9')"
SUBIU=1
docker run -d --name "$NOME" --network none --mount "type=volume,src=$VOL,dst=/var/lib/postgresql/data" \
  -e POSTGRES_PASSWORD="$SENHA" -v "$TMPD_W:/b:ro" "postgres:$MAJOR" >/dev/null 2>&1 || parar 3 "não subiu o postgres:$MAJOR"
unset SENHA
pronto=0
for _ in $(seq 1 90); do
  if docker logs "$NOME" 2>&1 | grep -q "PostgreSQL init process complete" \
     && docker exec "$NOME" psql -U postgres -XtAc "select 1" >/dev/null 2>&1; then pronto=1; break; fi
  sleep 1
done
[ $pronto = 1 ] || parar 3 "o Postgres local não ficou pronto"
LOCAL="$(docker exec "$NOME" psql -U postgres -XtAc "show server_version" | tr -d '\r ')"
[ "${LOCAL%%.*}" = "$MAJOR" ] || parar 3 "o container é $LOCAL, não $MAJOR"
echo "== 3. container $NOME: Postgres $LOCAL, sem rede, sem porta publicada, volume $VOL"

# ---- 4. restauração --------------------------------------------------------------------------------------------------
restaurar() {  # $1 = etapa, $2.. = argumentos do psql
  local etapa="$1"; shift
  if ! docker exec -e PGOPTIONS='-c client_min_messages=warning' "$NOME" \
       psql -U postgres -X -q -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate "$@" >/dev/null 2>"$TMPD/erro.txt"; then
    local onde; onde="$(grep -oE '^psql:/b/[A-Za-z0-9._-]+:[0-9]+: (ERROR|FATAL): +[0-9A-Z]{5}' "$TMPD/erro.txt" | head -1)"
    parar 4 "$etapa falhou (${onde:-sem linha psql:arquivo:linha:SQLSTATE; o resto do erro não é mostrado})"
  fi
  echo "ok: $etapa"
}
echo "== 4. restauração (ON_ERROR_STOP; erro só como arquivo:linha:SQLSTATE)"
restaurar "roles.sql" -f /b/roles.sql
restaurar "extensões (extensions, pgcrypto, uuid-ossp)" -c 'create schema if not exists extensions; create extension if not exists pgcrypto schema extensions; create extension if not exists "uuid-ossp" schema extensions;'
[ -f "$TMPD/schema-supabase-internos.sql" ] && restaurar "schema-supabase-internos.sql" -f /b/schema-supabase-internos.sql
restaurar "schema.sql" -f /b/schema.sql
restaurar "data.sql" -c 'set session_replication_role = replica' -f /b/data.sql

# ---- 5. contagens por tabela -----------------------------------------------------------------------------------------
echo "== 5. contagens por tabela (schema.tabela|linhas)"
docker exec -i "$NOME" psql -U postgres -X -At -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate <<'SQL' > "$EVID/contagens-backup.txt" 2>"$TMPD/erro.txt" \
  || parar 5 "contagem ($(grep -oE '(ERROR|FATAL): +[0-9A-Z]{5}' "$TMPD/erro.txt" | head -1))"
select format('select %L || ''|'' || count(*) from %I.%I', n.nspname || '.' || c.relname, n.nspname, c.relname)
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where c.relkind in ('r','p') and n.nspname not in ('pg_catalog','information_schema') and n.nspname not like 'pg\_%'
 order by n.nspname collate "C", c.relname collate "C" \gexec
SQL
cat "$EVID/contagens-backup.txt"

if [ -n "$EXPORT" ]; then
  echo "== 5b. export de 06/12: linhas por arquivo (só a contagem) e comparação"
  : > "$EVID/contagens-export.txt"
  for f in "$EXPORT"/*_rows.sql; do
    [ -f "$f" ] || continue
    n="$(PYTHONUTF8=1 python -I - "$(cygpath -m "$f" 2>/dev/null || echo "$f")" <<'PY'
import sys
s = open(sys.argv[1], encoding='utf-8').read()
i = s.find(' VALUES ')
if i < 0: print(0); sys.exit()
d = 0; q = False; n = 0; k = i + 8
while k < len(s):
    ch = s[k]
    if q:
        if ch == "'":
            if k + 1 < len(s) and s[k + 1] == "'": k += 1
            else: q = False
    elif ch == "'": q = True
    elif ch == '(':
        if d == 0: n += 1
        d += 1
    elif ch == ')': d -= 1
    elif ch == ';' and d == 0: break
    k += 1
print(n)
PY
)"
    [[ "$n" =~ ^[0-9]+$ ]] || parar 5 "não deu para contar as linhas de $(basename "$f")"
    t="$(basename "$f" _rows.sql)"; echo "public.$t|$n" >> "$EVID/contagens-export.txt"
  done
  printf '%-28s %14s %14s %s\n' "tabela" "backup 03/12" "export 06/12" "diferença" | tee "$EVID/comparacao.txt"
  while IFS='|' read -r t ne; do
    nb="$(grep -m1 "^$t|" "$EVID/contagens-backup.txt" | cut -d'|' -f2)"
    if [ -z "$nb" ]; then
      nb="$(docker exec "$NOME" psql -U postgres -X -At -c "select count(*) from $t" 2>/dev/null | tr -d '\r')"; nb="${nb:-ausente}"
      [ "$nb" != ausente ] && t="$t (view)"
    fi
    if [[ "$nb" =~ ^[0-9]+$ ]]; then dif=$((ne - nb)); else dif="—"; fi
    printf '%-28s %14s %14s %s\n' "$t" "$nb" "$ne" "$dif" | tee -a "$EVID/comparacao.txt"
  done < "$EVID/contagens-export.txt"
fi

# ---- 6. inventário do #95 sobre o restaurado -----------------------------------------------------------------------
echo "== 6. inventario.sql ($INV_COMMIT) sobre o restaurado: SHA-256 por seção"
docker exec -e PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=30s' "$NOME" \
  psql -U postgres -X -A -t -F '|' -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate -f /b/inventario.sql > "$TMPD/inventario-saida.txt" 2>"$TMPD/erro.txt" \
  || parar 6 "inventário ($(grep -oE '^psql:/b/[a-z._]+:[0-9]+: (ERROR|FATAL): +[0-9A-Z]{5}' "$TMPD/erro.txt" | head -1))"
awk -v saida="$EVID/inventario-hashes.txt" '
  /^== / { if (sec != "") { close(cmd) } sec = substr($0, 4); cmd = "sha256sum | cut -c1-64 | sed \"s|^|" sec " · |\" >> \"" saida "\""; next }
  sec != "" { print | cmd }
  END { if (sec != "") close(cmd) }' "$TMPD/inventario-saida.txt"
echo "seções: $(grep -c '^== ' "$TMPD/inventario-saida.txt"); a saída completa fica só na cópia temporária e é apagada."
cat "$EVID/inventario-hashes.txt"
for sec in 12 90; do   # impressões digitais e contagens: só hashes e números
  awk -v s="== $sec" '$0 ~ "^== " { dentro = (index($0, s) == 1); next } dentro' "$TMPD/inventario-saida.txt" \
    | grep -E '^[A-Za-z0-9_.]+\|[0-9a-f]{64}(\|[0-9a-f]{64})?$|^[A-Za-z0-9_.]+\|[0-9]+$' > "$EVID/inventario-secao-$sec.txt"
  echo "seção $sec (só nome|hash ou nome|contagem):"; cat "$EVID/inventario-secao-$sec.txt"
done

echo "== ENSAIO APROVADO: restaurado sem erro, contado e inventariado. Evidência (só nomes, contagens e hashes) em $EVID"
