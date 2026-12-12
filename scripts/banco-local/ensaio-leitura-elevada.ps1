# =====================================================================================================================
# Passo auxiliar ELEVADO e SO DE LEITURA do ensaio de restauracao (variante em memoria; parecer do ChatGPT de 11/12
# ~09h, condicao 2; docs/banco/ensaio-restauracao-03-12.md, secao 14). Roda num PowerShell de ADMINISTRADOR, antes e
# depois do ensaio. O Docker e o resto do ensaio rodam SEM elevacao (o ensaio-restauracao.sh recusa rodar elevado).
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\banco-local\ensaio-leitura-elevada.ps1 -Fase antes  -Saida B:\ensaio-elevada\antes.txt
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\banco-local\ensaio-leitura-elevada.ps1 -Fase depois -Saida B:\ensaio-elevada\depois.txt
#
# O que le (nada mais):
#   - HKLM\SYSTEM\CurrentControlSet\Control\CrashControl\FullLiveKernelReports: o valor FullLiveReportsMax (e o tipo) e
#     a data da ultima escrita da chave (RegQueryInfoKey), para provar que a chave ja estava assim ANTES do ultimo boot;
#   - LiveKernelReportsPath em ...\CrashControl\LiveKernelReports (desvio da pasta; precisa estar vazio);
#   - o build do Windows, a hora do ultimo boot (Win32_OperatingSystem) e o usuario;
#   - SO METADADOS (nome relativo; nos arquivos, tamanho e LastWriteTimeUtc; nunca o conteudo) de %SystemRoot%\LiveKernelReports e de
#     %LOCALAPPDATA%\Microsoft\Windows\TaskManager\LiveKernelDumps.
# O que grava: SO o arquivo -Saida (que nao pode existir; a pasta precisa existir). Nao muda registro, nao apaga, nao
# cria pasta, nao chama o Docker. Para ler a data da chave, compila um auxiliar pequeno (Add-Type, P/Invoke de
# RegQueryInfoKey) na pasta temporaria do usuario, como todo Add-Type.
# Falha fechada: qualquer erro de leitura = saida 3, sem gravar nada. Sem administrador = saida 2.
#
# SO PARA TESTE (testar-ensaio-restauracao.sh): -RaizLKR, -RaizTM, -SimularMax, -SimularChaveUtc, -SimularBootUtc e
# -SimularPath trocam as pastas e as leituras; a saida sai com "teste=sim", que o ensaio-restauracao.sh so aceita com o
# backup sintetico da lista fixa. Com eles, a elevacao nao e exigida.
# Arquivo so com ASCII de proposito (o Windows PowerShell 5.1 le .ps1 sem BOM como ANSI).
# =====================================================================================================================
param(
  [Parameter(Mandatory = $true)][ValidateSet('antes', 'depois')][string]$Fase,
  [Parameter(Mandatory = $true)][string]$Saida,
  [string]$RaizLKR, [string]$RaizTM, [string]$SimularMax, [string]$SimularChaveUtc, [string]$SimularBootUtc, [string]$SimularPath
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2

$teste = [bool]($RaizLKR -or $RaizTM -or $SimularMax -or $SimularChaveUtc -or $SimularBootUtc -or $PSBoundParameters.ContainsKey('SimularPath'))
function Parar([int]$codigo, [string]$msg) { [Console]::Error.WriteLine("PAROU: $msg"); exit $codigo }
function Utc([datetime]$d) { $d.ToUniversalTime().ToString('o') }

$id = [Security.Principal.WindowsIdentity]::GetCurrent()
$adm = ([Security.Principal.WindowsPrincipal]$id).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $teste -and -not $adm) { Parar 2 'rode num PowerShell de ADMINISTRADOR (este passo so le; o resto do ensaio roda sem elevacao)' }
if (Test-Path -LiteralPath $Saida) { Parar 2 'o arquivo de saida ja existe (use um nome novo; nada foi gravado)' }
$pai = Split-Path -Parent $Saida
if (-not $pai -or -not (Test-Path -LiteralPath $pai -PathType Container)) { Parar 2 'a pasta do arquivo de saida nao existe (este passo nao cria pasta)' }

try {
  $linhas = New-Object System.Collections.Generic.List[string]
  $linhas.Add('# ensaio-leitura-elevada v1 (so leitura; so metadados)')
  $linhas.Add("fase=$Fase")
  $linhas.Add('teste=' + $(if ($teste) { 'sim' } else { 'nao' }))
  $linhas.Add('elevado=' + $(if ($adm) { 'sim' } else { 'nao' }))
  $linhas.Add("usuario=$($id.Name)")
  $linhas.Add('gerado_utc=' + (Utc (Get-Date)))
  if ($SimularBootUtc) { $boot = $SimularBootUtc } else { $boot = Utc (Get-CimInstance Win32_OperatingSystem).LastBootUpTime }
  $linhas.Add("boot_utc=$boot")
  $linhas.Add('build=' + [Environment]::OSVersion.Version.Build)

  $base = 'SYSTEM\CurrentControlSet\Control\CrashControl'
  if ($teste) {
    $max = $(if ($SimularMax) { $SimularMax } else { 'ausente' })
    $chave = $(if ($SimularChaveUtc) { $SimularChaveUtc } else { 'ausente' })
    $desvio = $(if ($PSBoundParameters.ContainsKey('SimularPath')) { $SimularPath } else { '' })
  } else {
    Add-Type -Namespace EnsaioLeitura -Name Registro -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("advapi32.dll")]
public static extern int RegQueryInfoKey(Microsoft.Win32.SafeHandles.SafeRegistryHandle hKey, System.IntPtr lpClass,
  System.IntPtr lpcbClass, System.IntPtr lpReserved, System.IntPtr lpcSubKeys, System.IntPtr lpcbMaxSubKeyLen,
  System.IntPtr lpcbMaxClassLen, System.IntPtr lpcValues, System.IntPtr lpcbMaxValueNameLen, System.IntPtr lpcbMaxValueLen,
  System.IntPtr lpcbSecurityDescriptor, out long lpftLastWriteTime);
'@
    $k = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey("$base\FullLiveKernelReports", $false)
    if ($null -eq $k) { $max = 'ausente'; $chave = 'ausente' }
    else {
      $v = $k.GetValue('FullLiveReportsMax', $null)
      if ($null -eq $v) { $max = 'ausente' }
      elseif ($k.GetValueKind('FullLiveReportsMax') -ne [Microsoft.Win32.RegistryValueKind]::DWord) { $max = 'tipo-' + $k.GetValueKind('FullLiveReportsMax') }
      else { $max = [string]$v }
      $ft = [long]0; $z = [IntPtr]::Zero
      $r = [EnsaioLeitura.Registro]::RegQueryInfoKey($k.Handle, $z, $z, $z, $z, $z, $z, $z, $z, $z, $z, [ref]$ft)
      if ($r -ne 0) { throw "RegQueryInfoKey devolveu $r" }
      $chave = Utc ([DateTime]::FromFileTimeUtc($ft))
      $k.Close()
    }
    $k2 = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey("$base\LiveKernelReports", $false)
    $desvio = ''
    if ($null -ne $k2) { $desvio = [string]$k2.GetValue('LiveKernelReportsPath', ''); $k2.Close() }
  }
  $linhas.Add("FullLiveReportsMax=$max")
  $linhas.Add("chave_escrita_utc=$chave")
  $linhas.Add("LiveKernelReportsPath=$desvio")

  $meta = New-Object System.Collections.Generic.List[string]
  $pares = @(
    @('LKR', $(if ($RaizLKR) { $RaizLKR } else { Join-Path $env:SystemRoot 'LiveKernelReports' })),
    @('TM', $(if ($RaizTM) { $RaizTM } else { Join-Path $env:LOCALAPPDATA 'Microsoft\Windows\TaskManager\LiveKernelDumps' }))
  )
  foreach ($par in $pares) {
    $tag = $par[0]; $raiz = $par[1]
    if (Test-Path -LiteralPath $raiz) {
      $meta.Add("$tag|dir")
      foreach ($i in @(Get-ChildItem -LiteralPath $raiz -Recurse -Force)) {
        $rel = $i.FullName.Substring($raiz.TrimEnd('\').Length)
        # Pasta: so o nome (o NTFS atualiza a data da pasta com atraso depois de criar um arquivo nela, o que daria falso
        # alarme); arquivo: nome, tamanho e LastWriteTimeUtc (um arquivo trocado com o mesmo tamanho muda a data).
        if ($i.PSIsContainer) { $meta.Add("$tag$rel|dir") }
        else { $meta.Add("$tag$rel|" + [string]$i.Length + '|' + (Utc $i.LastWriteTimeUtc)) }
      }
    } else { $meta.Add("$tag|ausente") }
  }
  $arr = $meta.ToArray(); [Array]::Sort($arr, [StringComparer]::Ordinal)
  $linhas.Add('--- metadados')
  foreach ($l in $arr) { $linhas.Add($l) }

  $fs = [IO.File]::Open($Saida, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
  $w = New-Object IO.StreamWriter($fs, (New-Object Text.UTF8Encoding($false)))
  $w.NewLine = "`n"
  foreach ($l in $linhas) { $w.WriteLine($l) }
  $w.Close()
} catch {
  Parar 3 ('nao deu para ler (' + $_.Exception.GetType().Name + '); nada foi gravado')
}
Write-Output "leitura elevada ($Fase) gravada: $Saida (so metadados)"
