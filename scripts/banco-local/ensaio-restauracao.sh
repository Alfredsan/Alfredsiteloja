#!/usr/bin/env bash
# =====================================================================================================================
# Ensaio de restauração do backup de 03/12 (docs/banco/ensaio-restauracao-03-12.md, PR #99). NÃO conecta no Supabase:
# não lê .env, não usa URL remota. Postgres descartável no Docker, SEM rede e SEM porta publicada (tudo por docker exec).
#
# Uso (Git Bash, Docker ligado):
#   scripts/banco-local/ensaio-restauracao.sh <pasta do backup> <pasta de evidência> [<pasta do export de 06/12>]
#   - backup: roles.sql, schema.sql, data.sql (e schema-supabase-internos.sql, se existir). Só leitura.
#   - evidência: fora do repositório; recebe SÓ nomes, contagens e hashes.
#   - export de 06/12 (opcional): os *_rows.sql. Reconciliação por tabela (etapa 7): contagem de todas; hash só das colunas
#     não pessoais das tabelas listadas em ensaio-reconciliacao.conf (admins: só contagem); diferenças esperadas em
#     ensaio-diferencas-esperadas.conf (ENSAIO_DIFERENCAS troca o arquivo, para teste).
#   - INVENTARIO_COMMIT (padrão 6f1b22d, head do #95): de onde vem o supabase/producao/inventario.sql (git show).
#   - SÓ PARA TESTE, e só com um backup SINTÉTICO: o trio de SHA-256 (roles.sql, schema.sql, data.sql) precisa estar na
#     lista fixa scripts/banco-local/ensaio-sinteticos.sha256, lida do commit (git show HEAD:), não da cópia de trabalho.
#     As fixtures são geradas de forma determinística pelo testar-ensaio-restauracao.sh, que confere os hashes com a
#     lista. Nenhum comentário ou marcador dentro dos arquivos conta (parecer do ChatGPT, 11/12). Com qualquer outro
#     backup, o roteiro recusa na etapa 0:
#       ENSAIO_DISCO_CMD: troca a leitura de cifragem (recebe o caminho Windows; imprime o BitLockerProtection);
#       ENSAIO_ICACLS: troca o icacls (padrão: o do System32).
#     Com o backup sintético, o ensaio sai sempre marcado como "de teste".
#   - O local dos dados do Docker NÃO vem de variável: sai do próprio Docker (Docker Desktop com WSL2, sem DOCKER_HOST,
#     disco no lugar padrão); ENSAIO_DOCKER_DADOS é recusada.
#
# Regras (seção 2 do documento):
#   - os arquivos são copiados para uma pasta temporária fora do repositório; o container lê a cópia, só leitura;
#   - erros do psql saem só como arquivo:linha:SQLSTATE (VERBOSITY=sqlstate); o resto do stderr não é mostrado;
#   - ON_ERROR_STOP em toda etapa: qualquer erro para o ensaio;
#   - container, volume e cópia temporária são apagados no fim (trap), e o roteiro confere que sumiram. O trap NÃO cobre
#     kill -9, queda de energia, travamento da máquina ou do Docker: por isso a etapa 0 exige disco cifrado e recusa
#     começar se houver restos de um ensaio anterior;
#   - etapa 0: o disco da cópia temporária e o do Docker precisam ter BitLocker/criptografia de dispositivo ligada; a
#     cópia temporária e a evidência recebem uma ACL só do usuário (sem herança), conferida; icacls ausente ou ACL que
#     não dá para conferir = para (falha fechada).
# Saída: 0 = ensaio aprovado; 2 = parou (com a etapa); 3 = algo sobrou depois da limpeza, ou restos de ensaio anterior.
# =====================================================================================================================
#
# Variante em memória (--memoria; seção 10 do documento, escolha A do Alfredo em 10/12, noite):
#   - PGDATA em tmpfs (no lugar do volume declarado pela imagem), conferido pelo Docker: .HostConfig.Tmpfs, nenhum
#     volume em .Mounts, tipo tmpfs visto de dentro do container e show data_directory sob ele;
#   - log do container desligado (--log-driver none), conferido pelo docker inspect;
#   - backup, cópia temporária (ENSAIO_TMP, obrigatória) e evidência no MESMO volume, que precisa ser do VeraCrypt
#     (o Windows diz \Device\VeraCryptVolumeX) e NTFS (para a ACL). Se não der para saber se é VeraCrypt, o roteiro
#     PARA (falha fechada; parecer do ChatGPT, 11/12: o aceite digitado saiu). Nenhuma variável aceita no lugar;
#   - hibernação desligada (sem hiberfil.sys) e swap do WSL zerado (SwapTotal da máquina virtual, lido de dentro do
#     container, antes de restaurar);
#   - o container precisa ver a cópia em B: (hash conferido de dentro dele): o WSL só enxerga unidades montadas ANTES de
#     o Docker iniciar;
#   - o disco cifrado do Docker (docker_data.vhdx) deixa de ser exigido: o dado restaurado não vai para ele. Continua
#     exigido o Docker Desktop com WSL2, sem DOCKER_HOST.
#   - paginação desligada e o Windows já reiniciado (11/12): nenhum arquivo de paginação em uso neste boot
#     (Win32_PageFileUsage), nenhum configurado (Win32_PageFileSetting e PagingFiles no registro) e sem gerência
#     automática. O arquivo só some depois de reiniciar; sem paginação, o Windows não grava despejo de falha;
#   - despejo de memória do Windows desligado (parecer do ChatGPT, 11/12): CrashControl com CrashDumpEnabled = 0
#     ("(Nenhum)") e sem DedicatedDumpFile; nenhuma configuração de LocalDumps do Windows Error Reporting (nem na visão de
#     32 bits). Qualquer destino configurado é recusado, mesmo em volume do VeraCrypt (o volume não está montado no
#     boot). Não deu para ler = para. DumpFile e MinidumpDir vão para a evidência;
#   - despejo AO VIVO do kernel (parecer do ChatGPT, 11/12; Microsoft Learn, "WER Settings", seções FullLiveKernelReports
#     e LiveKernelReports): o Windows 10 1803 e depois desliga o recurso com FullLiveReportsMax = 0 em
#     HKLM\SYSTEM\CurrentControlSet\Control\CrashControl\FullLiveKernelReports; sem a chave, o padrão é 1 (LIGADO).
#     Desde 11/12 ~09h (condições 2 e 3 do ChatGPT) a leitura é de um PASSO ELEVADO SÓ DE LEITURA, separado:
#     scripts/banco-local/ensaio-leitura-elevada.ps1, rodado pelo Alfredo num PowerShell de administrador, antes e depois.
#     Este roteiro roda SEM elevação (recusa rodar elevado) e só confere os arquivos que o passo grava em ENSAIO_ELEVADA
#     (pasta no volume do backup, obrigatória): antes.txt na etapa 0 e depois.txt na limpeza (o roteiro mostra o comando
#     e espera até ENSAIO_ESPERA_DEPOIS segundos, padrão 1800). Exige: leitura feita como administrador, pelo mesmo
#     usuário, NESTE boot, com no máximo 2 horas (antes); FullLiveReportsMax = 0 (REG_DWORD); a chave escrita ANTES do
#     último boot (a data da chave vem do RegQueryInfoKey: prova que o Windows já reiniciou com ela); LiveKernelReportsPath
#     não definido; build >= 17134; e as duas pastas (%SystemRoot%\LiveKernelReports e
#     %LOCALAPPDATA%\Microsoft\Windows\TaskManager\LiveKernelDumps) com nome, tamanho e LastWriteTimeUtc IGUAIS antes e
#     depois (arquivo trocado com o mesmo tamanho também reprova). O depois precisa ser posterior ao fim do ensaio, do mesmo
#     boot e com a mesma data da chave. Qualquer falha = para (etapa 0) ou saída 3 (depois);
#   - --preflight (depois de --memoria; condição 5): só a etapa 0 completa e mais o swap do WSL e a visão do volume pelo
#     Docker (um container descartável lê uma marca aleatória da pasta temporária em B:); não copia nem restaura nada do
#     backup. Para rodar depois de reiniciar, antes do ensaio;
#   - container (11/12): --ulimit core=0 (e core_pattern sem pipe, porque com pipe o kernel ignora o limite), --read-only
#     (raiz só leitura; escrevem só os tmpfs de PGDATA, /var/run/postgresql e /tmp) e --memory-swap igual a --memory (sem
#     swap do container). Tudo conferido pelo docker inspect e de dentro do container, antes de restaurar;
#   SÓ PARA TESTE, e só com o backup sintético: ENSAIO_VOLUME_CMD (imprime o dispositivo do Windows da unidade),
#   ENSAIO_HIBERNACAO_CMD (imprime 1 = ligada), ENSAIO_PAGINACAO_CMD (imprime 0 = desligada), ENSAIO_DESPEJO_CMD
#   (imprime 0 = desligado), ENSAIO_DEPOIS_CMD (roda no lugar da espera pela leitura elevada do depois; recebe o caminho
#   do depois.txt), ENSAIO_ELEVADO_CMD (imprime sim/nao no lugar da conferência de elevação), ENSAIO_SWAP_CMD (imprime o SwapTotal em kB)
#   e ENSAIO_SEM_CONTROLE=core|ro|swap (sobe o container SEM aquele controle, para o teste negativo provar que a
#   conferência pelo Docker para o ensaio).
#
# Lista de hashes da época (etapa 1): um arquivo da pasta do backup com sha256/hashes/checksum no nome ou, se não houver,
# o MANIFEST.txt (11/12), desde que traga linhas de hash; só as linhas com um SHA-256 contam (o texto do manifesto não).
set -uo pipefail
export MSYS_NO_PATHCONV=1
MEMORIA=""; PREFLIGHT=""; [ "${1:-}" = --memoria ] && { MEMORIA=1; shift; }
[ -n "$MEMORIA" ] && [ "${1:-}" = --preflight ] && { PREFLIGHT=1; shift; }
[ $# -ge 2 ] || { echo "uso: $0 [--memoria [--preflight]] <pasta do backup> <pasta de evidência> [<pasta do export de 06/12>]"; exit 2; }
BACKUP="$1"; EVID="$2"; EXPORT="${3:-}"
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"; RAIZ_W="$(cd "$RAIZ" && (pwd -W 2>/dev/null || pwd))"   # o git (Windows) precisa do C:/...
INV_COMMIT="${INVENTARIO_COMMIT:-6f1b22d}"
NOME="ensaio-0312-$$"; VOL="$NOME-dados"
BASE_TMP="${ENSAIO_TMP:-${TMPDIR:-/tmp}}"
CONF_REC="$RAIZ/scripts/banco-local/ensaio-reconciliacao.conf"
CONF_ESP="${ENSAIO_DIFERENCAS:-$RAIZ/scripts/banco-local/ensaio-diferencas-esperadas.conf}"
TMPD=""; SUBIU=""; TESTE=""; INTEGRIDADE="hashes conferidos contra o manifesto recebido (o roteiro não confere a data do manifesto)"; LISTA=""; VEREDITO_OK=""
ELEV="${ENSAIO_ELEVADA:-}"; PRECISA_DEPOIS=""; A_META=""; A_BOOT=""; A_CHAVE=""   # leitura elevada (despejo ao vivo)
# O ensaio NÃO restaura o data-supabase-internos.sql (dados dos schemas internos do Supabase): todo relatório diz isso.
PARCIAL="restauração PARCIAL: não cobre data-supabase-internos.sql, a extensão supabase_vault nem os event triggers; roles.sql rodou com 1 linha omitida (CREATE ROLE supabase_admin)"
# Comandos que não rodam no postgres:17 (14/12, opção B do Alfredo): lista fechada e exata, lida do commit (como a dos
# sintéticos). ENSAIO_OMISSOES troca o arquivo só com o backup sintético (etapa 0), para os negativos dos testes.
LISTA_OMI="scripts/banco-local/ensaio-omissoes.conf"

limpar() {
  if [ -n "$SUBIU" ]; then docker rm -f -v "$NOME" >/dev/null 2>&1; docker volume rm -f "$VOL" >/dev/null 2>&1; fi
  [ -n "$TMPD" ] && rm -rf "${TMPD:?}"
  local sobra=""
  if [ -n "$SUBIU" ]; then
    [ -n "$(docker ps -aq --filter "name=^${NOME}\$" 2>/dev/null)" ] && sobra="container $NOME"
    [ -n "$(docker volume ls -q --filter "name=^${VOL}\$" 2>/dev/null)" ] && sobra="$sobra volume $VOL"
  fi
  [ -n "$TMPD" ] && [ -e "$TMPD" ] && sobra="$sobra cópia temporária"
  if [ -n "$sobra" ]; then echo "LIMPEZA: SOBROU $sobra. Ensaio reprovado até conferir."; reprovar "sobrou $sobra depois da limpeza"; fi
  echo "limpeza: container, volume e cópia temporária apagados (conferido)."
  if [ -n "$PRECISA_DEPOIS" ]; then   # o dado foi copiado: a leitura elevada DEPOIS tem de bater com a de antes
    local fim dep lim
    fim="$(date -u +%s)"; dep="$ELEV/depois.txt"
    echo "despejo ao vivo: falta a leitura elevada DEPOIS. Num PowerShell de ADMINISTRADOR, rode:"
    echo "  powershell -NoProfile -ExecutionPolicy Bypass -File \"$(janelas "$RAIZ")/scripts/banco-local/ensaio-leitura-elevada.ps1\" -Fase depois -Saida \"$(janelas "$dep")\""
    if [ -n "${ENSAIO_DEPOIS_CMD:-}" ]; then "$ENSAIO_DEPOIS_CMD" "$(janelas "$dep")" >/dev/null 2>&1
    else
      lim=$(( fim + ${ENSAIO_ESPERA_DEPOIS:-1800} ))
      echo "  (esperando até $(date -d "@$lim" +%H:%M); sem essa leitura o ensaio é reprovado)"
      while [ ! -f "$dep" ] && [ "$(date -u +%s)" -lt "$lim" ]; do sleep 5; done
      [ -f "$dep" ] && sleep 2   # deixa o PowerShell terminar de gravar
    fi
    ler_elevada "$dep" depois || { echo "DESPEJO AO VIVO: leitura elevada DEPOIS ausente ou inválida ($EL_ERRO). Ensaio reprovado até conferir."; reprovar "leitura elevada DEPOIS ausente ou inválida"; }
    [ -d "$EVID" ] && { cp "$dep" "$EVID/leitura-elevada-depois.txt"; printf '%s\n' "$EL_META" > "$EVID/despejo-vivo-depois.txt"; }
    [ "$EL_GERADO" -ge "$fim" ] || { echo "DESPEJO AO VIVO: a leitura DEPOIS é anterior ao fim do ensaio. Ensaio reprovado até conferir."; reprovar "leitura elevada DEPOIS anterior ao fim do ensaio"; }
    [ "$EL_BOOT" = "$A_BOOT" ] && [ "$EL_CHAVE" = "$A_CHAVE" ] \
      || { echo "DESPEJO AO VIVO: o boot ou a data da chave FullLiveKernelReports mudaram entre antes e depois. Ensaio reprovado até conferir."; reprovar "boot ou chave mudaram entre antes e depois"; }
    if [ "$EL_META" != "$A_META" ]; then
      echo "DESPEJO AO VIVO: as pastas mudaram durante o ensaio (nome, tamanho ou LastWriteTimeUtc; antes: $(wc -l <<<"$A_META") linhas, depois: $(wc -l <<<"$EL_META")). Ensaio reprovado até conferir."
      reprovar "leitura elevada DEPOIS diverge da de antes"
    fi
    echo "despejo ao vivo: pastas iguais antes e depois (nomes, tamanhos e LastWriteTimeUtc, lidos como administrador; conferido)."
  fi
  if [ -n "$VEREDITO_OK" ]; then   # só aqui, depois da limpeza e da leitura elevada DEPOIS conferidas, o veredito vira o final
    sed -i '/^== VEREDITO PROVISÓRIO: REPROVADO/d' "$EVID/veredito.txt"
    echo "$VEREDITO_OK" | tee -a "$EVID/veredito.txt"
  fi
}
# Veredito reprovado: troca a linha provisória pelo motivo e sai com 3. Sem veredito escrito (parou antes), só sai.
reprovar() {
  if [ -n "$VEREDITO_OK" ] && [ -f "$EVID/veredito.txt" ]; then
    sed -i '/^== VEREDITO PROVISÓRIO: REPROVADO/d' "$EVID/veredito.txt"
    echo "== ENSAIO REPROVADO: $1" | tee -a "$EVID/veredito.txt"
  fi
  exit 3
}
trap limpar EXIT
trap 'exit 130' INT TERM HUP   # Ctrl+C, fechar o terminal: o trap EXIT roda. kill -9 e queda de energia: não (etapa 0).
parar() { echo "PAROU na etapa $1: $2"; exit 2; }
# Superusuário do cluster local (14/12): a 1ª rodada real parou na etapa 4 em CREATE ROLE postgres (42710), porque a imagem
# nasce com o superusuário postgres e o roles.sql do Supabase cria a role postgres (e a rebaixa a NOSUPERUSER). No Supabase
# o superusuário do bootstrap é supabase_admin, e os GRANT ... GRANTED BY supabase_admin só valem (Postgres 16+) se o
# grantor for o superusuário do bootstrap ou tiver ADMIN na role (senão 42501). Por isso o cluster nasce com supabase_admin
# e a ÚNICA linha não executada do roles.sql é a que cria essa role (exatamente uma, linha inteira; senão para na etapa 4),
# trocada por comentário numa cópia derivada dentro da cópia temporária (mesmo número de linhas: o erro aponta a linha do
# original). O roles.sql com hash conferido não muda; o ALTER ROLE supabase_admin e o resto rodam como estão.
SU="supabase_admin"
sha() { sha256sum "$1" | cut -c1-64; }
janelas() { cygpath -m "$1" 2>/dev/null || echo "$1"; }
LISTA_SINT="scripts/banco-local/ensaio-sinteticos.sha256"; SINT_TRIO=""
trio() { echo "$(sha "$1/roles.sql") $(sha "$1/schema.sql") $(sha "$1/data.sql")"; }
sintetico() {  # o backup é uma fixture sintética dos testes: o trio de SHA-256 está na lista fixa do commit (HEAD)
  local f t lista
  for f in roles.sql schema.sql data.sql; do [ -f "$BACKUP/$f" ] || return 1; done
  [ ! -e "$BACKUP/schema-supabase-internos.sql" ] || return 1   # as fixtures não têm o 4º arquivo
  t="$(trio "$BACKUP")"
  lista="$(git -C "$RAIZ_W" show "HEAD:$LISTA_SINT" 2>/dev/null | tr -d '\r')" || return 1
  grep -E '^[0-9a-f]{64} [0-9a-f]{64} [0-9a-f]{64} [a-z0-9-]+$' <<<"$lista" | cut -d' ' -f1-3 | grep -qxF "$t" || return 1
  SINT_TRIO="$t"
}
cifrado() {  # $1 = caminho; imprime o BitLockerProtection do disco (1 = ligado)
  local letra; letra="$(janelas "$1" | cut -c1-2)"
  if [ -n "${ENSAIO_DISCO_CMD:-}" ]; then "$ENSAIO_DISCO_CMD" "$(janelas "$1")"; return; fi
  command -v powershell.exe >/dev/null 2>&1 || { echo "?"; return; }
  powershell.exe -NoProfile -NonInteractive -Command \
    "(New-Object -ComObject Shell.Application).NameSpace('$letra\').Self.ExtendedProperty('System.Volume.BitLockerProtection')" 2>/dev/null | tr -d '\r '
}

dados_docker() {  # imprime o disco virtual onde o Docker guarda os volumes, conferido pelo próprio Docker; senão, falha
  [ -z "${DOCKER_HOST:-}" ] || { echo "DOCKER_HOST definido (o Docker pode ser outra máquina)"; return 1; }
  local info; info="$(docker info --format '{{.Name}}|{{.OperatingSystem}}|{{.KernelVersion}}' 2>/dev/null)"
  case "$info" in "docker-desktop|Docker Desktop|"*WSL2*) ;; *) echo "o Docker não é o Docker Desktop com WSL2 (${info:-sem resposta})"; return 1;; esac
  grep -q '"CustomWslDistroDir"' "${APPDATA:-/nao-existe}/Docker/settings-store.json" 2>/dev/null \
    && { echo "o disco do Docker Desktop está num local trocado nas configurações; o roteiro só aceita o local padrão"; return 1; }
  local vhdx="${LOCALAPPDATA:-/nao-existe}/Docker/wsl/disk/docker_data.vhdx"
  [ -f "$vhdx" ] || { echo "não achei o disco do Docker Desktop no local padrão"; return 1; }
  echo "$vhdx"
}
ICACLS="${SYSTEMROOT:-C:/Windows}/System32/icacls.exe"
so_do_usuario() {  # $1 = pasta: ACL só do usuário atual, sem herança, e conferida; qualquer dúvida = falha
  local w eu bruto linhas outros
  [ -n "${ENSAIO_ICACLS:-}" ] && ICACLS="$ENSAIO_ICACLS"
  [ -x "$ICACLS" ] || command -v "$ICACLS" >/dev/null 2>&1 || { echo "icacls não encontrado ($ICACLS)"; return 1; }
  eu="$("${SYSTEMROOT:-C:/Windows}/System32/whoami.exe" 2>/dev/null | tr -d '\r')"   # DOMÍNIO\usuário (o whoami do Git Bash não traz o domínio)
  case "$eu" in *\\*) ;; *) echo "não deu para saber o usuário do Windows (${eu:-vazio})"; return 1;; esac
  w="$(janelas "$1")"
  "$ICACLS" "$w" /inheritance:r /grant:r "$eu:(OI)(CI)F" >/dev/null 2>&1 || { echo "o icacls não aplicou a ACL"; return 1; }
  bruto="$("$ICACLS" "$w" 2>/dev/null)" || { echo "o icacls não leu a ACL"; return 1; }
  linhas="$(tr -d '\r' <<<"$bruto" | sed "s|^$w||I" | { grep -E ':\(' || true; } | sed -E 's/^[[:space:]]+//; s/:\(.*$//')"
  [ -n "$linhas" ] || { echo "a ACL veio vazia ou num formato que não dá para conferir"; return 1; }
  outros="$(grep -viFx "$eu" <<<"$linhas")"
  [ -z "$outros" ] || { echo "a ACL tem outras entradas além de $eu: $(tr '\n' ' ' <<<"$outros")"; return 1; }
}
letra() { janelas "$1" | cut -c1-2 | tr 'a-z' 'A-Z'; }
dispositivo() {  # $1 = letra (B:); imprime o dispositivo do Windows por trás dela (QueryDosDevice); vazio = não deu
  if [ -n "${ENSAIO_VOLUME_CMD:-}" ]; then "$ENSAIO_VOLUME_CMD" "$1"; return; fi
  command -v powershell.exe >/dev/null 2>&1 || return 0
  powershell.exe -NoProfile -NonInteractive -Command "Add-Type -Namespace E -Name K -MemberDefinition '[DllImport(\"kernel32.dll\",CharSet=CharSet.Unicode)] public static extern uint QueryDosDevice(string d, System.Text.StringBuilder b, int n);'; \$s = New-Object System.Text.StringBuilder 1024; if ([E.K]::QueryDosDevice('$1', \$s, 1024) -gt 0) { \$s.ToString() }" 2>/dev/null | tr -d '\r' | head -1
}
formato() {  # $1 = letra; imprime o sistema de arquivos (NTFS, FAT32...)
  command -v powershell.exe >/dev/null 2>&1 || return 0
  powershell.exe -NoProfile -NonInteractive -Command "([System.IO.DriveInfo]'$1').DriveFormat" 2>/dev/null | tr -d '\r '
}
hibernacao() {  # imprime 1 se a hibernação pode gravar a RAM em C: (hiberfil.sys existe ou o registro diz ligada), 0 se não
  if [ -n "${ENSAIO_HIBERNACAO_CMD:-}" ]; then "$ENSAIO_HIBERNACAO_CMD"; return; fi
  local sd; sd="$(cygpath -u "${SYSTEMDRIVE:-C:}/" 2>/dev/null || echo /c/)"
  [ -e "${sd%/}/hiberfil.sys" ] && { echo 1; return; }
  "${SYSTEMROOT:-C:/Windows}/System32/reg.exe" query 'HKLM\SYSTEM\CurrentControlSet\Control\Power' /v HibernateEnabled 2>/dev/null \
    | tr -d '\r' | grep -qiE 'HibernateEnabled[[:space:]]+REG_DWORD[[:space:]]+0x0*1$' && { echo 1; return; }
  echo 0
}
paginacao() {  # imprime 0 se não há arquivo de paginação em uso neste boot nem configurado; senão, o que achou
  if [ -n "${ENSAIO_PAGINACAO_CMD:-}" ]; then "$ENSAIO_PAGINACAO_CMD"; return; fi
  command -v powershell.exe >/dev/null 2>&1 || { echo "sem powershell.exe para conferir"; return; }
  powershell.exe -NoProfile -NonInteractive -Command "\$u = @(Get-CimInstance Win32_PageFileUsage -ErrorAction Stop).Count; \$s = @(Get-CimInstance Win32_PageFileSetting -ErrorAction Stop).Count; \$a = (Get-CimInstance Win32_ComputerSystem -ErrorAction Stop).AutomaticManagedPagefile; \$r = ((Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management' -ErrorAction Stop).PagingFiles -join '').Trim(); if (\$u -eq 0 -and \$s -eq 0 -and \$a -eq \$false -and \$r -eq '') { '0' } else { \"em uso neste boot: \$u; configurados: \$s; gerência automática: \$a; registro: [\$r]\" }" 2>/dev/null | tr -d '\r'
}
despejo() {  # imprime 0 se o Windows não grava despejo de memória (CrashControl e LocalDumps); senão, o que achou
  if [ -n "${ENSAIO_DESPEJO_CMD:-}" ]; then "$ENSAIO_DESPEJO_CMD"; return; fi
  command -v powershell.exe >/dev/null 2>&1 || { echo "sem powershell.exe para conferir"; return; }
  powershell.exe -NoProfile -NonInteractive -Command "\$c = Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\CrashControl' -ErrorAction Stop; \$e = \$c.CrashDumpEnabled; \$d = [string]\$c.DedicatedDumpFile; \$l = Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\Windows Error Reporting\\LocalDumps'; \$l32 = Test-Path 'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\Windows Error Reporting\\LocalDumps'; if ((\$e -is [int]) -and \$e -eq 0 -and \$d -eq '' -and -not \$l -and -not \$l32) { '0' } else { \"CrashDumpEnabled=\$e; DedicatedDumpFile=[\$d]; LocalDumps=\$l; LocalDumps32=\$l32\" }" 2>/dev/null | tr -d '\r'
}
despejo_destinos() {  # DumpFile e MinidumpDir (só para a evidência; não decidem nada)
  command -v powershell.exe >/dev/null 2>&1 || return 0
  [ -n "${ENSAIO_DESPEJO_CMD:-}" ] && { echo "stub de teste"; return 0; }
  powershell.exe -NoProfile -NonInteractive -Command "\$c = Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\CrashControl'; \"DumpFile=[\$(\$c.DumpFile)]; MinidumpDir=[\$(\$c.MinidumpDir)]\"" 2>/dev/null | tr -d '\r'
}
eu_windows() { "${SYSTEMROOT:-C:/Windows}/System32/whoami.exe" 2>/dev/null | tr -d '\r'; }
elevado() {  # imprime sim se este processo tem token de administrador, nao se não tem; o ensaio roda SEM elevação
  if [ -n "${ENSAIO_ELEVADO_CMD:-}" ]; then "$ENSAIO_ELEVADO_CMD"; return; fi
  command -v powershell.exe >/dev/null 2>&1 || { echo "?"; return; }
  powershell.exe -NoProfile -NonInteractive -Command "if (([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { 'sim' } else { 'nao' }" 2>/dev/null | tr -d '\r '
}
boot_utc() {  # hora do último boot, em UTC, no mesmo formato do ensaio-leitura-elevada.ps1 (ISO 8601 'o')
  command -v powershell.exe >/dev/null 2>&1 || return 0
  powershell.exe -NoProfile -NonInteractive -Command "(Get-CimInstance Win32_OperatingSystem).LastBootUpTime.ToUniversalTime().ToString('o')" 2>/dev/null | tr -d '\r '
}
seg() { date -u -d "$1" +%s 2>/dev/null; }   # ISO 8601 em UTC -> segundos
EL_TXT=""; EL_ERRO=""; EL_META=""; EL_GERADO=""; EL_BOOT=""; EL_CHAVE=""
el() { sed -n "s/^$1=//p" <<<"$EL_TXT" | head -1; }
ler_elevada() {  # $1 = arquivo, $2 = fase: confere a leitura do ensaio-leitura-elevada.ps1; falha com EL_ERRO
  local b c g n
  EL_ERRO=""; [ -f "$1" ] || { EL_ERRO="não achei $(janelas "$1")"; return 1; }
  EL_TXT="$(tr -d '\r' < "$1")"
  [ "$(head -1 <<<"$EL_TXT")" = "# ensaio-leitura-elevada v1 (so leitura; so metadados)" ] || { EL_ERRO="o arquivo não é uma leitura do ensaio-leitura-elevada.ps1"; return 1; }
  [ "$(el fase)" = "$2" ] || { EL_ERRO="a leitura é da fase '$(el fase)', não $2"; return 1; }
  if [ -z "$TESTE" ]; then   # pastas ou registro simulados (teste=sim) só valem com o backup sintético da lista fixa
    [ "$(el teste)" = nao ] || { EL_ERRO="leitura de TESTE (pastas ou registro simulados) só vale com o backup sintético"; return 1; }
    [ "$(el elevado)" = sim ] || { EL_ERRO="a leitura não foi feita como administrador"; return 1; }
  fi
  [ "$(el usuario | tr 'A-Z' 'a-z')" = "$(eu_windows | tr 'A-Z' 'a-z')" ] \
    || { EL_ERRO="a leitura é de outro usuário do Windows ($(el usuario)); a pasta do Gerenciador de Tarefas seria a dele"; return 1; }
  b="$(boot_utc)"
  [ -n "$b" ] && [ "$(el boot_utc)" = "$b" ] || { EL_ERRO="a leitura não é deste boot (boot da leitura: $(el boot_utc); boot atual: ${b:-não deu para ler})"; return 1; }
  g="$(seg "$(el gerado_utc)")"; n="$(date -u +%s)"
  [ -n "$g" ] && [ "$g" -ge "$(seg "$b")" ] && [ "$g" -le $((n + 60)) ] || { EL_ERRO="hora da leitura inválida ($(el gerado_utc))"; return 1; }
  [ "$(el FullLiveReportsMax)" = 0 ] || { EL_ERRO="FullLiveReportsMax=$(el FullLiveReportsMax) (precisa ser 0, REG_DWORD)"; return 1; }
  c="$(el chave_escrita_utc)"
  [ -n "$(seg "$c")" ] && [ "$(seg "$c")" -lt "$(seg "$b")" ] \
    || { EL_ERRO="a chave FullLiveKernelReports não foi escrita antes do último boot (chave: $c; boot: $b): reinicie o Windows depois de criá-la"; return 1; }
  [ -z "$(el LiveKernelReportsPath)" ] || { EL_ERRO="LiveKernelReportsPath definido (desvio da pasta): [$(el LiveKernelReportsPath)]"; return 1; }
  [ "$(el build)" -ge 17134 ] 2>/dev/null || { EL_ERRO="build $(el build) anterior ao 17134 (Windows 10 1803)"; return 1; }
  EL_META="$(sed -n '/^--- metadados$/,$p' <<<"$EL_TXT" | tail -n +2)"
  grep -qE '^LKR\|(dir|ausente)$' <<<"$EL_META" && grep -qE '^TM\|(dir|ausente)$' <<<"$EL_META" \
    || { EL_ERRO="metadados incompletos (faltam as duas pastas)"; return 1; }
  EL_GERADO="$g"; EL_BOOT="$(el boot_utc)"; EL_CHAVE="$c"
}
CMD_CHAVE='reg add "HKLM\SYSTEM\CurrentControlSet\Control\CrashControl\FullLiveKernelReports" /v FullLiveReportsMax /t REG_DWORD /d 0 /f'
boot() {  # data e hora do último boot do Windows (para a evidência)
  command -v powershell.exe >/dev/null 2>&1 || return 0
  powershell.exe -NoProfile -NonInteractive -Command "(Get-CimInstance Win32_OperatingSystem).LastBootUpTime.ToString('dd/MM/yyyy HH:mm')" 2>/dev/null | tr -d '\r'
}
swap_kb() {  # SwapTotal da máquina virtual do Docker (WSL2), lido de dentro do container do ensaio
  if [ -n "${ENSAIO_SWAP_CMD:-}" ]; then "$ENSAIO_SWAP_CMD"; return; fi
  docker exec "$NOME" awk '/^SwapTotal:/ {print $2}' /proc/meminfo 2>/dev/null | tr -d '\r '
}

# ---- 0. disco cifrado, acesso restrito e restos de ensaio anterior (antes de copiar qualquer arquivo) ----------------
[ -d "$BACKUP" ] || parar 0 "a pasta do backup não existe"
[ -z "${ENSAIO_DOCKER_DADOS:-}" ] || parar 0 "ENSAIO_DOCKER_DADOS não é aceita: o local dos dados do Docker é conferido pelo próprio Docker"
if sintetico; then TESTE=1
elif [ -n "${ENSAIO_DISCO_CMD:-}${ENSAIO_ICACLS:-}${ENSAIO_VOLUME_CMD:-}${ENSAIO_HIBERNACAO_CMD:-}${ENSAIO_PAGINACAO_CMD:-}${ENSAIO_DESPEJO_CMD:-}${ENSAIO_DEPOIS_CMD:-}${ENSAIO_ELEVADO_CMD:-}${ENSAIO_SWAP_CMD:-}${ENSAIO_SEM_CONTROLE:-}${ENSAIO_OMISSOES:-}" ]; then
  parar 0 "ENSAIO_DISCO_CMD/ENSAIO_ICACLS/ENSAIO_VOLUME_CMD/ENSAIO_HIBERNACAO_CMD/ENSAIO_PAGINACAO_CMD/ENSAIO_DESPEJO_CMD/ENSAIO_DEPOIS_CMD/ENSAIO_ELEVADO_CMD/ENSAIO_SWAP_CMD/ENSAIO_SEM_CONTROLE/ENSAIO_OMISSOES só valem com o backup sintético dos testes (trio de SHA-256 na lista fixa $LISTA_SINT do commit); este backup não é o sintético"
fi
[ "$(elevado)" = nao ] || parar 0 "o roteiro precisa rodar SEM elevação (Git Bash comum; só o ensaio-leitura-elevada.ps1 roda como administrador); elevação: $(elevado)"
docker version >/dev/null 2>&1 || parar 0 "o Docker não está rodando"
DOCKER_DADOS="$(dados_docker)" || parar 0 "local dos dados do Docker não confirmado: $DOCKER_DADOS"
if [ -n "$MEMORIA" ]; then
  [ -n "${ENSAIO_TMP:-}" ] || parar 0 "na variante em memória, ENSAIO_TMP é obrigatória e precisa estar no volume cifrado do backup"
  L="$(letra "$BACKUP")"
  [ "$(letra "$BASE_TMP")" = "$L" ] || parar 0 "a cópia temporária (ENSAIO_TMP) não está no volume do backup ($L)"
  [ "$(letra "$EVID")" = "$L" ] || parar 0 "a pasta de evidência não está no volume do backup ($L)"
  [ -n "$ELEV" ] || parar 0 "na variante em memória, ENSAIO_ELEVADA é obrigatória: a pasta, no volume do backup, com o antes.txt do ensaio-leitura-elevada.ps1 (rodado como administrador)"
  [ "$(letra "$ELEV")" = "$L" ] || parar 0 "a pasta da leitura elevada (ENSAIO_ELEVADA) não está no volume do backup ($L)"
  [ ! -e "$ELEV/depois.txt" ] || parar 0 "já existe $(janelas "$ELEV")/depois.txt (de um ensaio anterior?): mova ou apague antes"
  IDADE="${ENSAIO_ELEVADA_IDADE:-7200}"; [[ "$IDADE" =~ ^[0-9]+$ ]] && [ "$IDADE" -le 7200 ] || parar 0 "ENSAIO_ELEVADA_IDADE só pode apertar o limite de 7200 s"
  ler_elevada "$ELEV/antes.txt" antes || parar 0 "leitura elevada ANTES (despejo ao vivo) inválida: $EL_ERRO. Se falta a chave, como administrador: $CMD_CHAVE; reinicie; depois, num PowerShell de administrador: powershell -NoProfile -ExecutionPolicy Bypass -File $(janelas "$RAIZ")/scripts/banco-local/ensaio-leitura-elevada.ps1 -Fase antes -Saida $(janelas "$ELEV")/antes.txt"
  [ $(( $(date -u +%s) - EL_GERADO )) -le "$IDADE" ] || parar 0 "a leitura elevada ANTES tem mais de $IDADE s: gere de novo, logo antes do ensaio"
  A_META="$EL_META"; A_BOOT="$EL_BOOT"; A_CHAVE="$EL_CHAVE"
  dev="$(dispositivo "$L")"
  if [[ "$dev" =~ ^\\Device\\VeraCryptVolume[A-Z]$ ]]; then
    VOLUME="VeraCrypt ($dev)"
  elif [ -n "$dev" ] && [ "$dev" != "?" ]; then
    parar 0 "o volume $L não é do VeraCrypt (o Windows diz $dev)"
  else
    parar 0 "não deu para conferir se $L é um volume do VeraCrypt (falha fechada: sem aceite digitado nem variável no lugar)"
  fi
  if [ -z "$TESTE" ]; then   # nos testes a pasta fica em C:; o formato real é conferido sempre fora deles
    fs="$(formato "$L")"; [ "$fs" = NTFS ] || parar 0 "o volume $L está em ${fs:-formato desconhecido}; precisa ser NTFS (a ACL só do usuário não existe em FAT/exFAT)"
  fi
  [ "$(hibernacao)" = 0 ] || parar 0 "a hibernação está ligada (hiberfil.sys em C:): desligue com powercfg /h off (administrador) antes do ensaio"
  pg="$(paginacao)"
  [ "$pg" = 0 ] || parar 0 "a paginação não está desligada neste boot (${pg:-não deu para conferir}): tire o arquivo de paginação de todos os discos e reinicie o Windows (o arquivo só some depois de reiniciar)"
  dp="$(despejo)"
  [ "$dp" = 0 ] || parar 0 "o Windows pode gravar despejo de memória (${dp:-não deu para conferir}): ponha \"Gravar informações de depuração\" em (Nenhum), sem arquivo de despejo dedicado, e tire a configuração LocalDumps do Windows Error Reporting; um destino no VeraCrypt também não vale (o volume não está montado no boot)"
  DESTINOS="$(despejo_destinos)"
  BOOT="$(boot)"
else
for alvo in "$BASE_TMP|cópia temporária" "$DOCKER_DADOS|dados do Docker (volume do Postgres)"; do
  cam="${alvo%%|*}"; rot="${alvo#*|}"; v="$(cifrado "$cam")"
  [ "$v" = 1 ] || parar 0 "o disco $(janelas "$cam" | cut -c1-2) ($rot) não tem cifragem confirmada (BitLockerProtection=${v:-?}; só 1 = ligada vale). Ligue o BitLocker ou a criptografia de dispositivo, ou indique em ENSAIO_TMP uma pasta num disco cifrado"
done
fi
mkdir -p "$BASE_TMP" || parar 0 "não dá para criar $BASE_TMP"
RESTOS="$( { docker ps -a --filter "name=^ensaio-0312-" --format '{{.Names}}'; docker volume ls -q --filter "name=^ensaio-0312-"; ls -d "$BASE_TMP"/ensaio-0312-* 2>/dev/null; } | tr '\n' ' ')"
if [ -n "${RESTOS// /}" ]; then
  echo "PAROU na etapa 0: restos de um ensaio anterior (encerrado à força?): $RESTOS"
  echo "  apague com: docker rm -f -v <container>; docker volume rm <volume>; rm -rf <pasta>; e rode de novo."
  exit 3
fi
TMPD="$(mktemp -d "$BASE_TMP/ensaio-0312-XXXXXX")" || parar 0 "mktemp"
chmod 700 "$TMPD"
msg="$(so_do_usuario "$TMPD")" || parar 0 "cópia temporária sem acesso restrito conferido: $msg"
mkdir -p "$EVID" || parar 0 "não dá para criar a pasta de evidência"
case "$(cd "$EVID" && pwd)/" in "$RAIZ"/*) parar 0 "a pasta de evidência não pode ficar dentro do repositório";; esac
msg="$(so_do_usuario "$EVID")" || parar 0 "evidência sem acesso restrito conferido: $msg"
if [ -n "$MEMORIA" ]; then
  { echo "variante em memória: backup, cópia temporária e evidência em $L, volume $VOLUME"
    echo "despejo ao vivo desligado (FullLiveReportsMax=0, chave escrita antes do boot de $A_BOOT, sem LiveKernelReportsPath), lido pelo passo elevado só de leitura; pastas LiveKernelReports e LiveKernelDumps: $(wc -l <<<"$A_META") linhas antes (nome, tamanho e LastWriteTimeUtc, em despejo-vivo-antes.txt), conferidas de novo depois"
    echo "hibernação desligada (conferida); paginação desligada, nenhum arquivo em uso desde o boot de ${BOOT:-?} (conferida); despejo de memória desligado (CrashDumpEnabled=0, sem arquivo dedicado, sem LocalDumps; ${DESTINOS:-destinos não lidos}); swap do WSL conferido na etapa 3, antes de restaurar"; } | tee "$EVID/variante-memoria.txt"
  printf '%s\n' "$A_META" > "$EVID/despejo-vivo-antes.txt"; cp "$ELEV/antes.txt" "$EVID/leitura-elevada-antes.txt"
  echo "== 0. variante em memória: volume $L ($VOLUME$([ -z "$TESTE" ] && echo ", NTFS")), hibernação e paginação desligadas, cópia temporária e evidência só do usuário (ACL conferida), nenhum resto de ensaio anterior$([ -n "$TESTE" ] && echo "; BACKUP SINTÉTICO: ensaio de teste")"
else
echo "== 0. disco cifrado (cópia temporária e dados do Docker em $(janelas "$DOCKER_DADOS")), cópia temporária e evidência só do usuário (ACL conferida), nenhum resto de ensaio anterior$([ -n "$TESTE" ] && echo "; BACKUP SINTÉTICO: ensaio de teste")"
fi

# ---- preflight (--memoria --preflight; condição 5 do ChatGPT, 11/12 ~09h): só a etapa 0, mais swap e visão do volume --
if [ -n "$PREFLIGHT" ]; then
  IMG="postgres:${ENSAIO_PREFLIGHT_MAJOR:-17}"
  docker image inspect "$IMG" >/dev/null 2>&1 || parar 0 "preflight: a imagem $IMG não está baixada (baixe antes: docker pull $IMG)"
  MARCA="$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n')"; printf '%s' "$MARCA" > "$TMPD/preflight-marca"
  PF="$(docker run --rm --name "$NOME-pf" --network none --read-only --log-driver none -v "$(janelas "$TMPD"):/b:ro" \
        --entrypoint sh "$IMG" -c 'awk "/^SwapTotal:/ {print \$2}" /proc/meminfo; cat /b/preflight-marca' 2>/dev/null | tr -d '\r')"
  [ -z "$(docker ps -aq --filter "name=^${NOME}-pf\$" 2>/dev/null)" ] || parar 0 "preflight: sobrou o container $NOME-pf"
  if [ -n "${ENSAIO_SWAP_CMD:-}" ]; then SW="$("$ENSAIO_SWAP_CMD")"; else SW="$(sed -n 1p <<<"$PF")"; fi
  [ "$SW" = 0 ] || parar 0 "preflight: o swap do WSL está ligado (SwapTotal=${SW:-?} kB): ponha swap=0 em %USERPROFILE%\\.wslconfig, rode wsl --shutdown e inicie o Docker de novo (com o volume já montado)"
  [ "$(sed -n 2p <<<"$PF")" = "$MARCA" ] || parar 0 "preflight: o Docker não vê a pasta temporária no volume $L (o WSL só enxerga unidades montadas ANTES de o Docker iniciar: monte o VeraCrypt, depois inicie o Docker)"
  { echo "PREFLIGHT da variante em memória ($(date -u +%Y-%m-%dT%H:%M:%SZ)); nada do backup foi copiado nem restaurado"
    echo "ok: roteiro sem elevação; leitura elevada ANTES deste boot ($A_BOOT): FullLiveReportsMax=0, chave escrita antes do boot, sem LiveKernelReportsPath, $(wc -l <<<"$A_META") linhas de metadados"
    echo "ok: volume $L = $VOLUME$([ -z "$TESTE" ] && echo ", NTFS"); backup, cópia temporária, evidência e leitura elevada no mesmo volume"
    echo "ok: hibernação desligada; paginação desligada e nenhum arquivo em uso desde o boot; despejo de memória desligado (${DESTINOS:-destinos não lidos})"
    echo "ok: swap do WSL 0 kB; o Docker vê a pasta temporária em $L (marca aleatória lida pelo container $IMG, sem rede, raiz só leitura)"
    echo "ok: cópia temporária e evidência só do usuário (ACL conferida); nenhum resto de ensaio anterior (container, volume ou pasta)"
  } | tee "$EVID/preflight.txt"
  echo "== PREFLIGHT OK$([ -n "$TESTE" ] && echo " (BACKUP SINTÉTICO: preflight de teste)"): o ensaio NÃO rodou. Evidência em $EVID/preflight.txt"
  exit 0
fi

# ---- 1. arquivos e hashes ----------------------------------------------------------------------------------------
for f in roles.sql schema.sql data.sql; do [ -f "$BACKUP/$f" ] || parar 1 "falta $f na pasta do backup"; done
ARQS="roles.sql schema.sql data.sql"; [ -f "$BACKUP/schema-supabase-internos.sql" ] && ARQS="roles.sql schema-supabase-internos.sql schema.sql data.sql"
: > "$EVID/hashes-backup.txt"
for f in $ARQS; do printf '%s  %s  %s bytes\n' "$(sha "$BACKUP/$f")" "$f" "$(wc -c < "$BACKUP/$f" | tr -d ' ')" >> "$EVID/hashes-backup.txt"; done
echo "== 1. hashes do backup (SHA-256, nome, bytes)"; cat "$EVID/hashes-backup.txt"
LISTA="$(cd "$BACKUP" && ls -1 2>/dev/null | grep -iE 'sha256|sha-256|hashes|checksum' | head -1)"
# Sem lista pelo nome: o MANIFEST.txt do backup de 03/12 (texto + seção "SHA-256:" no formato do sha256sum, "<hash> *<arquivo>").
[ -z "$LISTA" ] && [ -f "$BACKUP/MANIFEST.txt" ] && tr -d '\r' < "$BACKUP/MANIFEST.txt" | grep -qiE '^[0-9a-f]{64} [ *]' && LISTA=MANIFEST.txt
if [ -n "$LISTA" ]; then
  echo "lista de hashes encontrada na pasta: $LISTA"
  for f in $ARQS; do   # só as linhas que têm um SHA-256 (o texto do manifesto cita os arquivos e não conta)
    esperado="$(tr -d '\r' < "$BACKUP/$LISTA" | grep -iE '[0-9a-f]{64}' | grep -iE "[[:space:]*]$f\$|[[:space:]]$f[[:space:]]" | grep -oiE '[0-9a-f]{64}' | head -1 | tr 'A-F' 'a-f')"
    [ -n "$esperado" ] || parar 1 "$f não está na lista $LISTA"
    [ "$esperado" = "$(sha "$BACKUP/$f")" ] || parar 1 "o hash de $f não confere com a lista $LISTA"
  done
  echo "hashes conferidos contra o manifesto recebido ($LISTA) (o roteiro não confere a data do manifesto: o Alfredo confirma que é da época)." | tee -a "$EVID/hashes-backup.txt"
else
  INTEGRIDADE="NÃO validada (sem manifesto na pasta)"
  echo "SEM lista de hashes da época na pasta. Os hashes acima registram o PACOTE RECEBIDO em $(date +%d/%m/%Y): valem como ensaio deste pacote e provam só que ele não muda daqui em diante. NÃO validam a integridade histórica (não provam que são os arquivos gerados em 03/12)." | tee -a "$EVID/hashes-backup.txt"
fi
[ -n "$MEMORIA" ] && PRECISA_DEPOIS=1   # daqui em diante há dado do backup na máquina: a leitura elevada DEPOIS é obrigatória
for f in $ARQS; do cp "$BACKUP/$f" "$TMPD/$f" || parar 1 "cópia de $f"; [ "$(sha "$TMPD/$f")" = "$(sha "$BACKUP/$f")" ] || parar 1 "a cópia de $f não confere"; done
[ -z "$TESTE" ] || [ "$(trio "$TMPD")" = "$SINT_TRIO" ] || parar 1 "o backup sintético mudou depois da etapa 0 (a cópia não bate com o trio da lista fixa)"
if [ -n "$EXPORT" ]; then   # export de 06/12: confere com a lista da própria pasta (ADR-062) e copia só as tabelas com hash
  [ -d "$EXPORT" ] || parar 1 "a pasta do export não existe"
  LX="$(cd "$EXPORT" && ls -1 2>/dev/null | grep -iE 'sha256|hashes|checksum' | head -1)"
  mkdir -p "$TMPD/x"
  for f in "$EXPORT"/*_rows.sql; do
    [ -f "$f" ] || continue; b="$(basename "$f")"
    if [ -n "$LX" ]; then
      esp="$(grep -iE "[\\/ *]$b[[:space:]]*\$" "$EXPORT/$LX" | grep -oiE '[0-9a-f]{64}' | head -1 | tr 'A-F' 'a-f')"
      [ "$esp" = "$(sha "$f")" ] || parar 1 "o hash de $b (export) não confere com $LX"
    fi
    t="public.${b%_rows.sql}"
    if tr -d '\r' < "$CONF_REC" | grep -qE "^$t\|hash\|"; then
      sed -E 's/^INSERT INTO ("?public"?)\./INSERT INTO exp0612./' "$f" > "$TMPD/x/$b" || parar 1 "cópia de $b"
    fi
  done
  echo "export de 06/12: $( [ -n "$LX" ] && echo "hashes conferidos com $LX" || echo "SEM lista de hashes na pasta" )" | tee "$EVID/export-origem.txt"
fi
git -C "$RAIZ_W" show "$INV_COMMIT:supabase/producao/inventario.sql" > "$TMPD/inventario.sql" 2>/dev/null || parar 1 "não achei o inventario.sql no commit $INV_COMMIT"
echo "inventario.sql: commit $INV_COMMIT, SHA-256 $(sha "$TMPD/inventario.sql")" | tee "$EVID/inventario-origem.txt"

# ---- 2. versão major (do cabeçalho do próprio dump da produção) ---------------------------------------------------
VERSAO="$(grep -m1 -oE 'Dumped from database version [0-9]+(\.[0-9]+)*' "$TMPD/schema.sql" | grep -oE '[0-9]+(\.[0-9]+)*$')"
[ -n "$VERSAO" ] || parar 2 "o schema.sql não tem a linha 'Dumped from database version'"
MAJOR="${VERSAO%%.*}"
echo "== 2. versão da produção no dump: $VERSAO (major $MAJOR); imagem postgres:$MAJOR" | tee "$EVID/versao.txt"

# ---- 3. Postgres descartável ---------------------------------------------------------------------------------------
TMPD_W="$(janelas "$TMPD")"
SENHA="$(head -c 18 /dev/urandom | base64 | tr -dc 'A-Za-z0-9')"
if [ -n "$MEMORIA" ]; then   # PGDATA em tmpfs no lugar do volume que a imagem declara; log desligado
  docker image inspect "postgres:$MAJOR" >/dev/null 2>&1 || docker pull -q "postgres:$MAJOR" >/dev/null 2>&1 || parar 3 "não baixou a imagem postgres:$MAJOR"
  DEST="$(docker image inspect -f '{{range $k, $v := .Config.Volumes}}{{$k}} {{end}}' "postgres:$MAJOR" 2>/dev/null | tr -d '\r' | xargs)"
  case "$DEST" in /var/lib/postgresql|/var/lib/postgresql/data) ;; *) parar 3 "a imagem postgres:$MAJOR declara volumes inesperados (${DEST:-nenhum})";; esac
  MEMC="${ENSAIO_MEMORIA_TAM:-3g}"
  CTL=(--ulimit core=0 --read-only --memory "$MEMC" --memory-swap "$MEMC")   # 11/12: sem core, raiz só leitura, sem swap
  case "${ENSAIO_SEM_CONTROLE:-}" in   # só com o backup sintético (etapa 0): prova que a conferência pelo Docker para
    core) CTL=(--read-only --memory "$MEMC" --memory-swap "$MEMC");;
    ro)   CTL=(--ulimit core=0 --memory "$MEMC" --memory-swap "$MEMC");;
    swap) CTL=(--ulimit core=0 --read-only --memory "$MEMC" --memory-swap -1);;
    "") ;; *) parar 3 "ENSAIO_SEM_CONTROLE desconhecido";;
  esac
  SUBIU=1
  docker run -d --name "$NOME" --network none --log-driver none "${CTL[@]}" \
    --tmpfs "$DEST:rw,size=${ENSAIO_TMPFS_TAM:-1g},mode=0700" -e PGDATA="$DEST" \
    --tmpfs /var/run/postgresql:rw,size=16m --tmpfs /tmp:rw,size=64m \
    -e POSTGRES_USER="$SU" -e POSTGRES_DB=postgres -e POSTGRES_PASSWORD="$SENHA" -v "$TMPD_W:/b:ro" "postgres:$MAJOR" >/dev/null 2>&1 || parar 3 "não subiu o postgres:$MAJOR"
else
  SUBIU=1
  docker run -d --name "$NOME" --network none --mount "type=volume,src=$VOL,dst=/var/lib/postgresql/data" \
    -e POSTGRES_USER="$SU" -e POSTGRES_DB=postgres -e POSTGRES_PASSWORD="$SENHA" -v "$TMPD_W:/b:ro" "postgres:$MAJOR" >/dev/null 2>&1 || parar 3 "não subiu o postgres:$MAJOR"
fi
unset SENHA
pronto=0
for _ in $(seq 1 90); do   # o servidor temporário da inicialização tem listen_addresses vazio; só o definitivo tem '*'
  [ "$(docker exec "$NOME" psql -U "$SU" -d postgres -XtAc "show listen_addresses" 2>/dev/null | tr -d '\r ')" = "*" ] && { pronto=1; break; }
  sleep 1
done
[ $pronto = 1 ] || parar 3 "o Postgres local não ficou pronto"
LOCAL="$(docker exec "$NOME" psql -U "$SU" -d postgres -XtAc "show server_version" | tr -d '\r ')"
[ "${LOCAL%%.*}" = "$MAJOR" ] || parar 3 "o container é $LOCAL, não $MAJOR"
PGD="$(docker exec "$NOME" psql -U "$SU" -d postgres -XtAc "show data_directory" | tr -d '\r ')"
if [ -n "$MEMORIA" ]; then   # tudo conferido pelo Docker e de dentro do container, ANTES de restaurar
  [ "$(docker inspect -f '{{.HostConfig.LogConfig.Type}}' "$NOME" 2>/dev/null | tr -d '\r')" = none ] || parar 3 "o log do container não está desligado (docker inspect)"
  docker inspect -f '{{range $k, $v := .HostConfig.Tmpfs}}{{$k}}{{"\n"}}{{end}}' "$NOME" 2>/dev/null | tr -d '\r' | grep -qxF "$DEST" \
    || parar 3 "o docker inspect não mostra tmpfs em $DEST"
  MONT="$(docker inspect -f '{{range .Mounts}}{{.Type}}|{{.Destination}} {{end}}' "$NOME" 2>/dev/null)"
  case " $MONT" in *" volume|"*) parar 3 "há volume do Docker no container ($MONT): o dado iria para o docker_data.vhdx";; esac
  [ "$(docker exec "$NOME" stat -f -c %T "$DEST" 2>/dev/null | tr -d '\r ')" = tmpfs ] || parar 3 "$DEST não é tmpfs visto de dentro do container"
  case "$PGD/" in "$DEST"/*) ;; *) parar 3 "o PGDATA ($PGD) não está no tmpfs $DEST";; esac
  [ "$(docker inspect -f '{{range .HostConfig.Ulimits}}{{.Name}}={{.Soft}}:{{.Hard}} {{end}}' "$NOME" 2>/dev/null | tr -d '\r')" = "core=0:0 " ] \
    || parar 3 "o container não tem --ulimit core=0 (docker inspect)"
  [ "$(docker exec "$NOME" awk '/^Max core file size/ {print $5 ":" $6}' /proc/1/limits 2>/dev/null | tr -d '\r ')" = "0:0" ] \
    || parar 3 "o limite de core dentro do container não é 0 (/proc/1/limits)"
  case "$(docker exec "$NOME" cat /proc/sys/kernel/core_pattern 2>/dev/null | tr -d '\r')" in
    ""|"|"*) parar 3 "o core_pattern da máquina virtual é vazio ou um pipe (com pipe o kernel ignora o ulimit core=0)";; esac
  [ "$(docker inspect -f '{{.HostConfig.ReadonlyRootfs}}' "$NOME" 2>/dev/null | tr -d '\r')" = true ] \
    || parar 3 "a raiz do container não é só leitura (--read-only, docker inspect)"
  docker exec "$NOME" sh -c ': > /ensaio-escrita' >/dev/null 2>&1 && parar 3 "deu para escrever na raiz do container (a camada gravável receberia dado)"
  for d in /var/run/postgresql /tmp; do
    docker inspect -f '{{range $k, $v := .HostConfig.Tmpfs}}{{$k}}{{"\n"}}{{end}}' "$NOME" 2>/dev/null | tr -d '\r' | grep -qxF "$d" \
      || parar 3 "o docker inspect não mostra tmpfs em $d"
  done
  mm="$(docker inspect -f '{{.HostConfig.Memory}}|{{.HostConfig.MemorySwap}}' "$NOME" 2>/dev/null | tr -d '\r')"
  [[ "$mm" =~ ^([1-9][0-9]*)\|([0-9-]+)$ ]] && [ "${BASH_REMATCH[1]}" = "${BASH_REMATCH[2]}" ] \
    || parar 3 "o container pode usar swap (--memory-swap diferente de --memory: $mm)"
  sw="$(swap_kb)"
  [ "$sw" = 0 ] || parar 3 "o swap do WSL está ligado (SwapTotal=${sw:-?} kB): ponha swap=0 em %USERPROFILE%\\.wslconfig (sem extensão: .wslconfig.txt não vale), rode wsl --shutdown e inicie o Docker de novo (com o volume já montado)"
  for f in $ARQS; do
    [ "$(docker exec "$NOME" sha256sum "/b/$f" 2>/dev/null | cut -c1-64)" = "$(sha "$TMPD/$f")" ] \
      || parar 3 "o container não vê a cópia de $f no volume $L (o WSL só enxerga unidades montadas antes de o Docker iniciar)"
  done
  echo "tmpfs em $DEST (docker inspect e stat -f), PGDATA $PGD, log do container: none, SwapTotal 0 kB, cópia vista pelo container (hash)" | tee -a "$EVID/variante-memoria.txt"
  echo "container: ulimit core=0 (docker inspect e /proc/1/limits; core_pattern sem pipe), raiz só leitura (docker inspect e escrita recusada), tmpfs em /var/run/postgresql e /tmp, --memory-swap = --memory ($mm)" | tee -a "$EVID/variante-memoria.txt"
  echo "== 3. container $NOME: Postgres $LOCAL, sem rede, sem porta publicada, PGDATA em tmpfs, sem volume, log desligado, swap 0, sem core, raiz só leitura"
else
  MONT="$(docker inspect -f '{{range .Mounts}}{{.Type}}|{{.Name}}|{{.Destination}} {{end}}' "$NOME" 2>/dev/null)"
  case " $MONT" in *" volume|$VOL|/var/lib/postgresql/data "*) ;; *) parar 3 "o volume $VOL não está montado onde se espera (conferido pelo docker inspect)";; esac
  case "$PGD/" in /var/lib/postgresql/data/*) ;; *) parar 3 "o PGDATA ($PGD) não está no volume $VOL";; esac
  echo "== 3. container $NOME: Postgres $LOCAL, sem rede, sem porta publicada, PGDATA no volume $VOL (docker inspect)"
fi

# ---- 4. restauração --------------------------------------------------------------------------------------------------
restaurar() {  # $1 = etapa, $2.. = argumentos do psql
  local etapa="$1"; shift
  if ! docker exec -e PGOPTIONS='-c client_min_messages=warning' "$NOME" \
       psql -U "$SU" -d postgres -X -q -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate "$@" >/dev/null 2>"$TMPD/erro.txt"; then
    local onde; onde="$(grep -oE '^psql:/b/[A-Za-z0-9._-]+:[0-9]+: (ERROR|FATAL): +[0-9A-Z]{5}' "$TMPD/erro.txt" | head -1)"
    parar 4 "$etapa falhou (${onde:-sem linha psql:arquivo:linha:SQLSTATE; o resto do erro não é mostrado})"
  fi
  echo "ok: $etapa"
}
echo "== 4. restauração (ON_ERROR_STOP; erro só como arquivo:linha:SQLSTATE)"
awk '{ l = $0; sub(/\r$/, "", l)
       if (l == "CREATE ROLE supabase_admin;" || l == "CREATE ROLE \"supabase_admin\";") { n++; print "-- (ensaio) " l " não executada: supabase_admin é o superusuário do bootstrap local"; next }
       print }
     END { print n + 0 > "/dev/stderr" }' "$TMPD/roles.sql" > "$TMPD/roles-ensaio.sql" 2>"$TMPD/roles-n.txt" \
  || parar 4 "não deu para preparar a cópia derivada do roles.sql"
NL="$(tr -d '\r ' < "$TMPD/roles-n.txt")"
[ "$NL" = 1 ] || parar 4 "o roles.sql tem $NL linhas CREATE ROLE supabase_admin (esperada exatamente 1)"
[ "$(awk 'END { print NR }' "$TMPD/roles.sql")" = "$(awk 'END { print NR }' "$TMPD/roles-ensaio.sql")" ] || parar 4 "a cópia derivada do roles.sql mudou o número de linhas"
echo "roles.sql: 1 linha não executada (CREATE ROLE supabase_admin: é o superusuário do bootstrap local, como no Supabase); o resto roda como está"
restaurar "roles.sql" -f /b/roles-ensaio.sql
restaurar "extensões (extensions, pgcrypto, uuid-ossp)" -c 'create schema if not exists extensions; create extension if not exists pgcrypto schema extensions; create extension if not exists "uuid-ossp" schema extensions;'
if [ -n "${ENSAIO_OMISSOES:-}" ]; then tr -d '\r' < "$ENSAIO_OMISSOES" > "$TMPD/omissoes.conf" || parar 4 "não leu $ENSAIO_OMISSOES"
else git -C "$RAIZ_W" show "HEAD:$LISTA_OMI" 2>/dev/null | tr -d '\r' > "$TMPD/omissoes.conf" && [ -s "$TMPD/omissoes.conf" ] \
  || parar 4 "não leu $LISTA_OMI do commit (HEAD)"; fi
OMI_COMMIT="$(git -C "$RAIZ_W" rev-parse --short HEAD 2>/dev/null)"
omitir() {  # $1 = arquivo: cópia derivada <nome>-ensaio.sql (mesmas linhas) com os comandos da lista embrulhados; imprime a contagem
  python -I -X utf8 - "$(janelas "$TMPD/omissoes.conf")" "$(janelas "$TMPD/$1")" "$(janelas "$TMPD/${1%.sql}-ensaio.sql")" "$1" "$ARQS" <<'PY2'
import re, sys
conf, orig, dest, nome, arqs = sys.argv[1:6]
ent = []
for k, l in enumerate(open(conf, encoding='utf-8').read().split('\n'), 1):
    if not l.strip() or l.startswith('#'): continue
    p = l.split('|', 3)
    if len(p) != 4 or p[0] not in ('schema.sql', 'schema-supabase-internos.sql') or not re.fullmatch(r'[0-9A-Z]{5}', p[1]) \
       or not re.fullmatch(r'[1-9][0-9]*', p[2]) or not p[3].strip():
        sys.exit(f'lista de omissões: linha {k} fora do formato arquivo|SQLSTATE|contagem|primeira linha')
    if p[0] not in arqs.split(): sys.exit(f'lista de omissões: linha {k} cita {p[0]}, que não está no backup')
    ent.append((k, p[0], p[1], int(p[2]), p[3]))
if len({(e[1], e[4]) for e in ent}) != len(ent): sys.exit('lista de omissões: comando repetido')
meus = {e[4]: e for e in ent if e[1] == nome}
linhas = open(orig, encoding='utf-8', newline='').read().splitlines(keepends=True)
achou = {e[0]: 0 for e in meus.values()}
i = 0
while i < len(linhas):
    e = meus.get(linhas[i].rstrip('\r\n'))
    if e is None: i += 1; continue
    j = i
    while not linhas[j].rstrip('\r\n').endswith(';'):
        j += 1
        if j >= len(linhas) or j - i > 20: sys.exit(f'lista de omissões: o comando da linha {e[0]} não termina em ; (linha {i + 1})')
    corpo = ''.join(linhas[i:j + 1])
    if '$ensaio' in corpo: sys.exit(f'lista de omissões: o comando da linha {e[0]} tem $ensaio')
    fim = linhas[j][len(linhas[j].rstrip('\r\n')):]
    linhas[i] = 'DO $ensaio$ BEGIN EXECUTE $ensaio_q$' + linhas[i]
    linhas[j] = linhas[j].rstrip('\r\n') + "$ensaio_q$; RAISE EXCEPTION USING MESSAGE = 'ensaio: comando da lista passou', ERRCODE = 'ENS02'; " \
        + f"EXCEPTION WHEN SQLSTATE '{e[2]}' THEN RAISE WARNING USING MESSAGE = 'ensaio-omitido', ERRCODE = 'ENS01'; END $ensaio$;" + fim
    achou[e[0]] += 1
    i = j + 1
for e in meus.values():
    if achou[e[0]] != e[3]:
        sys.exit(f'lista de omissões: o comando da linha {e[0]} aparece {achou[e[0]]} vez(es) em {nome}; a lista fixa {e[3]}')
open(dest, 'w', encoding='utf-8', newline='').write(''.join(linhas))
print(sum(achou.values()))
PY2
}
restaurar_omitindo() {  # $1 = arquivo: restaura a cópia derivada e confere que cada comando da lista falhou como esperado
  local n w
  n="$(omitir "$1" 2>"$TMPD/omitir-erro.txt")" || parar 4 "$1: $(tail -1 "$TMPD/omitir-erro.txt" | tr -d '\r')"
  [[ "$n" =~ ^[0-9]+$ ]] || parar 4 "$1: não deu para preparar a cópia derivada"
  restaurar "$1" -f "/b/${1%.sql}-ensaio.sql"
  w="$(grep -cE '^psql:/b/[A-Za-z0-9._-]+:[0-9]+: WARNING: +ENS01' "$TMPD/erro.txt")"
  [ "$w" = "$n" ] || parar 4 "$1: $w comandos da lista falharam como esperado; a lista fixa $n"
  echo "$1: $n comando(s) da lista fechada falharam com o SQLSTATE esperado e ficaram de fora ($LISTA_OMI, $OMI_COMMIT)"
}
[ -f "$TMPD/schema-supabase-internos.sql" ] && restaurar_omitindo schema-supabase-internos.sql
restaurar_omitindo schema.sql
restaurar "data.sql" -c 'set session_replication_role = replica' -f /b/data.sql

# ---- 5. contagens por tabela -----------------------------------------------------------------------------------------
echo "== 5. contagens por tabela (schema.tabela|linhas)"
docker exec -i "$NOME" psql -U "$SU" -d postgres -X -At -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate <<'SQL' > "$EVID/contagens-backup.txt" 2>"$TMPD/erro.txt" \
  || parar 5 "contagem ($(grep -oE '(ERROR|FATAL): +[0-9A-Z]{5}' "$TMPD/erro.txt" | head -1))"
select format('select %L || ''|'' || count(*) from %I.%I', n.nspname || '.' || c.relname, n.nspname, c.relname)
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where c.relkind in ('r','p') and n.nspname not in ('pg_catalog','information_schema') and n.nspname not like 'pg\_%'
 order by n.nspname collate "C", c.relname collate "C" \gexec
SQL
cat "$EVID/contagens-backup.txt"

# ---- 6. inventário do #95 sobre o restaurado -----------------------------------------------------------------------
echo "== 6. inventario.sql ($INV_COMMIT) sobre o restaurado: SHA-256 por seção"
docker exec -e PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=30s' "$NOME" \
  psql -U "$SU" -d postgres -X -A -t -F '|' -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate -f /b/inventario.sql > "$TMPD/inventario-saida.txt" 2>"$TMPD/erro.txt" \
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

# ---- 7. reconciliação com o export de 06/12 (depois do inventário, para não entrar nele) ----------------------------
if [ -n "$EXPORT" ]; then
  echo "== 7. reconciliação com o export de 06/12 (contagens; hash das colunas não pessoais; diferenças esperadas)"
  : > "$EVID/contagens-export.txt"
  for f in "$EXPORT"/*_rows.sql; do
    [ -f "$f" ] || continue
    n="$(PYTHONUTF8=1 python -I - "$(janelas "$f")" <<'PY'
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
    [[ "$n" =~ ^[0-9]+$ ]] || parar 7 "não deu para contar as linhas de $(basename "$f")"
    echo "public.$(basename "$f" _rows.sql)|$n" >> "$EVID/contagens-export.txt"
  done
  psqlr() { docker exec -i "$NOME" psql -U "$SU" -d postgres -X -At -q -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate "$@" 2>"$TMPD/erro.txt"; }
  psqlr <<'SQL' >/dev/null || parar 7 "funções de hash ($(grep -oE '(ERROR|FATAL): +[0-9A-Z]{5}' "$TMPD/erro.txt" | head -1))"
create schema exp0612; create schema ensaio;
create function ensaio.h(rel text, expr text) returns text language plpgsql as $f$
declare r text;
begin
  execute format('select encode(sha256(convert_to(coalesce(string_agg(x, E''\n'' order by x collate "C"), ''''), ''UTF8'')), ''hex'') from (select %s as x from %s) q', expr, rel) into r;
  return r;
end $f$;
create function ensaio.reconciliar(tab text, excl text[]) returns setof text language plpgsql as $f$
declare esq text := split_part(tab, '.', 1); nome text := split_part(tab, '.', 2); cols text[]; c text; e text;
begin
  select array_agg(attname::text order by attnum) into cols from pg_attribute
   where attrelid = format('exp0612.%I', nome)::regclass and attnum > 0 and not attisdropped and attname::text <> all(excl);
  if cols is null then return; end if;
  e := 'row(' || (select string_agg(quote_ident(x), ',') from unnest(cols) x) || ')::text';
  return next '*|' || ensaio.h(format('%I.%I', esq, nome), e) || '|' || ensaio.h(format('exp0612.%I', nome), e);
  foreach c in array cols loop
    e := format('coalesce(%I::text, ''<nulo>'')', c);
    return next c || '|' || ensaio.h(format('%I.%I', esq, nome), e) || '|' || ensaio.h(format('exp0612.%I', nome), e);
  end loop;
end $f$;
SQL
  : > "$EVID/reconciliacao-hashes.txt"
  printf 'tabela|backup 03/12|export 06/12|diferença|modo|resultado\n' > "$EVID/reconciliacao.txt"
  iguais=0; esperadas=0; nao=0; so=0
  while IFS='|' read -r t ne <&3; do   # fd 3: o docker exec -i não come a lista
    nb="$(grep -m1 "^$t|" "$EVID/contagens-backup.txt" | cut -d'|' -f2)"
    if [ -z "$nb" ]; then
      nb="$(docker exec "$NOME" psql -U "$SU" -d postgres -X -At -c "select count(*) from $t" 2>/dev/null | tr -d '\r')"; nb="${nb:-ausente}"
    fi
    if [[ "$nb" =~ ^[0-9]+$ ]]; then dif=$((ne - nb)); else dif="—"; fi
    # os .conf podem vir com CRLF (autocrlf do Windows): o \r sai antes de comparar
    linha="$(grep -m1 -E "^$t\|" "$CONF_REC" | tr -d '\r' || true)"; modo="$(cut -d'|' -f2 <<<"$linha")"; excl="$(cut -d'|' -f3 <<<"$linha")"
    [ "$modo" = hash ] || modo=contagem
    itens=""
    [ "$dif" = 0 ] || itens="linhas"
    if [ "$nb" = ausente ]; then
      res="ausente no backup"; nao=$((nao+1))
    elif [ "$modo" = contagem ]; then
      res="só contagem ($( [ "$dif" = 0 ] && echo igual || echo diferente))"; so=$((so+1))
      [ "$dif" = 0 ] || itens="linhas"
    else
      b="${t#public.}"
      if ! psqlr -c "create table exp0612.\"$b\" as select * from $t limit 0" >/dev/null; then
        itens="estrutura"
      elif ! docker exec "$NOME" psql -U "$SU" -d postgres -X -q -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate -f "/b/x/${b}_rows.sql" >/dev/null 2>"$TMPD/erro.txt"; then
        itens="${itens:+$itens,}estrutura($(grep -oE '(ERROR|FATAL): +[0-9A-Z]{5}' "$TMPD/erro.txt" | head -1 | grep -oE '[0-9A-Z]{5}$'))"
      else
        psqlr -c "select * from ensaio.reconciliar('$t', '{${excl}}')" > "$TMPD/rec.txt" || parar 7 "hash de $t"
        sed "s|^|$t\||" "$TMPD/rec.txt" >> "$EVID/reconciliacao-hashes.txt"
        cols="$(awk -F'|' '$1 != "*" && $2 != $3 {print $1}' "$TMPD/rec.txt" | paste -sd, -)"
        tab="$(awk -F'|' '$1 == "*" && $2 != $3 {print "conteúdo"}' "$TMPD/rec.txt")"
        [ -n "$cols" ] && itens="${itens:+$itens,}$cols"
        [ -n "$tab" ] && [ -z "$cols" ] && itens="${itens:+$itens,}conteúdo"
      fi
      if [ -z "$itens" ]; then res="igual (contagem e hash)"; iguais=$((iguais+1))
      else
        falta=""; motivos=""
        for it in ${itens//,/ }; do
          base="${it%%(*}"; m="$(grep -m1 -E "^$t\|($base|\*)\|" "$CONF_ESP" 2>/dev/null | cut -d'|' -f3- | tr -d '\r')"
          if [ -n "$m" ]; then motivos="${motivos:+$motivos; }$base: $m"; else falta="${falta:+$falta,}$it"; fi
        done
        if [ -z "$falta" ]; then res="diferente, ESPERADA ($motivos)"; esperadas=$((esperadas+1))
        else res="diferente, NÃO EXPLICADA: $falta"; nao=$((nao+1)); fi
      fi
    fi
    [ "$modo" = contagem ] && [ "$dif" != 0 ] && [ "$nb" != ausente ] && {
      m="$(grep -m1 -E "^$t\|(linhas|\*)\|" "$CONF_ESP" 2>/dev/null | cut -d'|' -f3- | tr -d '\r')"
      if [ -n "$m" ]; then res="$res, ESPERADA (linhas: $m)"; else res="$res, NÃO EXPLICADA: linhas"; nao=$((nao+1)); fi; }
    printf '%s|%s|%s|%s|%s|%s\n' "$t" "$nb" "$ne" "$dif" "$modo" "$res" >> "$EVID/reconciliacao.txt"
  done 3< "$EVID/contagens-export.txt"
  column -t -s'|' "$EVID/reconciliacao.txt" 2>/dev/null || cat "$EVID/reconciliacao.txt"
  echo "reconciliação: $iguais iguais, $esperadas diferentes esperadas, $nao NÃO explicadas, $so só contagem" | tee -a "$EVID/reconciliacao.txt"
fi

# ---- relatório de cobertura (condição 4 do ChatGPT, 11/12 ~09h): só nomes, hashes e contagens; nenhum valor de dado ----
{ echo "RELATÓRIO DE COBERTURA DO ENSAIO (só nomes de arquivos, schemas e serviços; nenhum valor de dado)"
  if [ -n "$LISTA" ]; then echo "arquivos com hashes conferidos contra o manifesto recebido ($LISTA): ${ARQS// /, }"
  else echo "arquivos com hash calculado, SEM lista da época (integridade NÃO validada): ${ARQS// /, }"; fi
  echo "restaurados, contados e inventariados: ${ARQS// /, }"
  if [ -n "$EXPORT" ]; then echo "reconciliados com o export de 06/12: as tabelas de public do export (etapa 7, reconciliacao.txt)"
  else echo "reconciliação com o export de 06/12: NÃO feita (sem a pasta do export)"; fi
  echo "EXCLUSÕES:"
  echo "- roles.sql: 1 linha omitida (CREATE ROLE supabase_admin;): supabase_admin é o superusuário do bootstrap local, como no Supabase"
  echo "- comandos omitidos (lista fechada $LISTA_OMI, commit $OMI_COMMIT; cada um falhou com o SQLSTATE esperado, na contagem exata; texto entre aspas trocado por <texto>):"
  grep -vE '^(#|$)' "$TMPD/omissoes.conf" | sed "s/'[^']*'/<texto>/g; s/^/  - /"
  echo "- data-supabase-internos.sql ($([ -e "$BACKUP/data-supabase-internos.sql" ] && echo "presente na pasta do backup" || echo "ausente da pasta do backup")): sem hash conferido, não copiado, não restaurado e não reconciliado ($PARCIAL)"
  echo "- schemas e tabelas do data-supabase-internos.sql (auth, storage...): só como metadados (schema.tabela e número de linhas, pelo contar-data-internos.py, que este roteiro não roda e que depende de novo OK do Alfredo)"
  echo "- serviços do Supabase que uma restauração local não valida: Auth (login, sessões, provedores), API (PostgREST, chaves, RLS vista pela API), Storage (buckets e objetos), Realtime e Edge Functions"
} | tee "$EVID/cobertura.txt"
echo "integridade histórica do backup: $INTEGRIDADE" | tee "$EVID/veredito.txt"
echo "$PARCIAL (os dados dos schemas internos do Supabase, como auth, não são restaurados nem contados por este roteiro)" | tee -a "$EVID/veredito.txt"
echo "evidência RESTRITA: hash de campo de baixa entropia (nomes de bairro, taxas, preços) não é anonimização; dá para confirmar um palpite recalculando o hash. Não tratar como livre de informação inferível." | tee -a "$EVID/veredito.txt"
[ -n "$MEMORIA" ] && echo "variante em memória: paginação desligada e conferida (nenhum arquivo de paginação em uso desde o boot de ${BOOT:-?}); sem paginação, o Windows não grava despejo de falha. Aceite do Alfredo (11/12) dos riscos de remover a paginação." | tee -a "$EVID/veredito.txt"
# O veredito final só é escrito no limpar(), depois da limpeza conferida e (variante em memória) da leitura elevada DEPOIS
# igual à de antes. Até lá, o arquivo diz REPROVADO: se o roteiro morrer no meio, nada fica como aprovado.
echo "== VEREDITO PROVISÓRIO: REPROVADO até a limpeza$([ -n "$PRECISA_DEPOIS" ] && echo " e a leitura elevada DEPOIS") serem conferidas" >> "$EVID/veredito.txt"
if [ -n "$TESTE" ]; then
  VEREDITO_OK="== ENSAIO DE TESTE (conferência de disco substituída; $PARCIAL): não vale como ensaio do backup. Evidência em $EVID"
else
  VEREDITO_OK="== ENSAIO APROVADO ($PARCIAL): restaurado sem erro, contado e inventariado; limpeza$([ -n "$PRECISA_DEPOIS" ] && echo " e leitura elevada DEPOIS") conferidas. Evidência (só nomes, contagens e hashes) em $EVID"
fi
