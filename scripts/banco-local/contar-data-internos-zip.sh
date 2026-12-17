#!/usr/bin/env bash
# =====================================================================================================================
# Conta as linhas por tabela do data-supabase-internos.sql DENTRO do zip cifrado do backup de 03/12, sem extrair o
# arquivo para o disco: 7z x -so (para a saída padrão) | contar-data-internos.py --real - (decisão do Alfredo, 15/12).
#
#   scripts/banco-local/contar-data-internos-zip.sh --real <zip> <nome-da-entrada>
#
# NÃO rodar no zip real antes do parecer do ChatGPT e de um OK separado do Alfredo (15/12).
#
# Garantias (conferidas por scripts/banco-local/testar-contar-data-internos.sh, caso 9):
#   - a senha é digitada no terminal e lida pelo próprio 7-Zip; este script não recebe, não guarda e não repassa senha
#     (nenhum -p na linha de comando do 7z);
#   - nada é gravado: o conteúdo só passa pelo pipe; a saída do contador fica numa variável e só é impressa no fim;
#   - a entrada precisa existir EXATAMENTE uma vez no zip (por nome completo ou pelo nome do arquivo em qualquer pasta),
#     senão para antes de pedir a senha: o 7z x -so com um nome que não existe sai com 0 e não manda nada, e o
#     contador imprimiria "0 tabelas" como se fosse verdade;
#   - o caminho ACHADO no zip (que é o que vai ao 7-Zip) também é conferido (parecer do ChatGPT, 17/12): curinga ou
#     parte que começa com @ ou - para; e ele precisa ser único como o 7-Zip o casaria (sem diferenciar maiúsculas,
#     \ igual a /, e também numa pasta mais funda);
#   - a contagem SÓ é impressa se o 7-Zip E o contador terminarem com 0 (pipefail e PIPESTATUS dos dois). Senha
#     errada, zip corrompido ou leitura interrompida: "PAROU", nenhuma contagem, saída 4;
#   - a lista do zip (7z l) não é impressa; nos erros sai só a contagem de entradas que casaram, nunca nomes.
# CONTAR_7Z (opcional): caminho do executável do 7-Zip, quando ele não está no PATH (ex.: "/c/Program Files/7-Zip/7z.exe").
# Os testes usam a mesma variável para pôr um 7z falso que simula falha.
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.."
P=scripts/banco-local/contar-data-internos.py
Z="${CONTAR_7Z:-7z}"
para() { echo "PAROU: $1. Nenhuma contagem impressa." >&2; exit "${2:-4}"; }

[ "${1:-}" = --real ] && [ $# = 3 ] || para "uso: contar-data-internos-zip.sh --real <zip> <nome-da-entrada>" 2
ZIP="$2"; ENT="$3"
[ -f "$ZIP" ] || para "o zip não existe" 2
case "$ENT" in ''|-*|*'*'*|*'?'*|*'['*|@*) para "nome de entrada inválido (vazio, curinga, @lista ou começa com -)" 2;; esac
if [ -n "${CONTAR_7Z:-}" ]; then
  [ -f "$Z" ] && [ -x "$Z" ] || para "CONTAR_7Z não aponta um executável que exista" 2
else
  command -v 7z >/dev/null 2>&1 || para "7-Zip (7z) não está no PATH; instale o 7-Zip ou aponte o executável em CONTAR_7Z" 2
fi
command -v python >/dev/null 2>&1 || para "python não encontrado" 2
zw() { case "$1" in /*) cygpath -m "$1";; *) printf '%s' "$1";; esac; }   # o 7z e o Python do Windows querem C:/...

# 1) a entrada existe uma vez só (a lista de nomes de um zip não pede senha; nada da lista é impresso)
LISTA="$("$Z" l -ba -slt -- "$(zw "$ZIP")" 2>/dev/null)"; cod=$?
[ $cod = 0 ] || para "o 7-Zip não conseguiu listar o zip (código $cod)"
CASA="$(printf '%s\n' "$LISTA" | tr -d '\r' | sed -n 's/^Path = //p' | awk -v e="$ENT" '
  { n = $0; gsub(/\\/, "/", n); b = n; sub(/.*\//, "", b) }
  n == e || b == e { print n; k++ } END { exit (k == 1 ? 0 : 1) }')"
n="$(printf '%s' "$CASA" | grep -c .)"
[ "$n" = 1 ] || para "a entrada precisa existir exatamente uma vez no zip (casaram $n)"
# 1b) o caminho ACHADO (CASA) é o que vai literal ao 7-Zip; casando só pelo nome do arquivo, ele traz a pasta do zip,
#     que não passou pela checagem do nome pedido: curinga (* ? [) ou parte que começa com @ ou - para aqui.
case "/$CASA" in *'*'*|*'?'*|*'['*|*/@*|*/-*) para "o caminho achado no zip tem curinga ou uma parte que começa com @ ou - (não é passado ao 7-Zip)";; esac
# 1c) a unicidade vale para o caminho literal usado na extração: o 7-Zip no Windows não diferencia maiúsculas, aceita
#     \ e /, e um nome com pasta pode casar também numa pasta mais funda. Conta assim, por cima, e exige 1.
m="$(printf '%s\n' "$LISTA" | tr -d '\r' | sed -n 's/^Path = //p' | awk -v c="$CASA" '
  BEGIN { c = tolower(c) }
  { n = tolower($0); gsub(/\\/, "/", n) }
  n == c || (length(c) < length(n) && substr(n, length(n) - length(c)) == "/" c) { k++ } END { print k + 0 }')"
[ "$m" = 1 ] || para "o caminho achado precisa ser único no zip, sem diferenciar maiúsculas nem numa pasta mais funda (casaram $m)"

# 2) 7z x -so | contador; a senha é pedida pelo 7-Zip no terminal (stdin dele é o terminal)
SAIDA="$("$Z" x -so -- "$(zw "$ZIP")" "$CASA" | PYTHONUTF8=1 python -I "$(zw "$PWD/$P")" --real -; echo "status ${PIPESTATUS[0]} ${PIPESTATUS[1]}")"
ST="$(printf '%s\n' "$SAIDA" | tail -n 1)"; SAIDA="$(printf '%s\n' "$SAIDA" | sed '$d')"
read -r _ c7 cpy <<<"$ST"
[ "$c7" = 0 ] || para "o 7-Zip terminou com código $c7 (senha errada, zip corrompido ou leitura interrompida)"
[ "$cpy" = 0 ] || para "o contador terminou com código $cpy"
printf '%s\n' "$SAIDA"
