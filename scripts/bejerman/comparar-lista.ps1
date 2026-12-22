<#
  Compara los precios de la app (archivo CSV de "Archivos para Bejerman") contra una lista de precios
  de Bejerman (tabla ListaPrec). SOLO LEE: no modifica nada en la base.

  Uso (PowerShell, en tu PC o en el servidor):
    .\comparar-lista.ps1 -Lista 003 -Archivo C:\ruta\bejerman_pesos_2026-12-21.csv
    .\comparar-lista.ps1 -Lista 004 -Archivo C:\ruta\bejerman_dolares_2026-12-21.csv

  Pide usuario y clave de SQL Server en una ventana (no se guardan en ningún archivo).
#>
param(
  [Parameter(Mandatory = $true)][string]$Lista,
  [Parameter(Mandatory = $true)][string]$Archivo,
  [string]$Servidor = 'SERVIDOR',
  [string]$Base = 'SBDAHYD',
  [string]$Salida = (Join-Path $PSScriptRoot 'salida')
)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path $Archivo)) { throw "No encuentro el archivo: $Archivo" }
New-Item -ItemType Directory -Force -Path $Salida | Out-Null
$inv = [Globalization.CultureInfo]::InvariantCulture

# --- 1) Archivo de la app ---
$filas = Get-Content -Path $Archivo -Encoding UTF8 | ConvertFrom-Csv -Header codigo, precio, col3 | Select-Object -Skip 1
$app = @{}
foreach ($f in $filas) {
  $cod = ([string]$f.codigo).Trim()
  if (-not $cod) { continue }
  $app[$cod] = [math]::Round([double]::Parse(([string]$f.precio).Trim(), $inv), 2)
}
Write-Host ("Archivo de la app: {0} productos con precio" -f $app.Count)

# --- 2) Bejerman (solo SELECT) ---
$cred = Get-Credential -Message "Usuario y clave de SQL Server ($Servidor). Solo se usa para leer."
$cs = "Server=$Servidor;Database=$Base;User ID=$($cred.UserName);Password=$($cred.GetNetworkCredential().Password);Encrypt=False;TrustServerCertificate=True;Application Name=comparar-lista"
$cn = New-Object System.Data.SqlClient.SqlConnection $cs
$cn.Open()
try {
  $cmd = $cn.CreateCommand()
  $cmd.CommandText = "SELECT lprart_CodGen, lprart_CodEle1, lprart_CodEle2, lprart_CodEle3, lpr_Precio FROM dbo.ListaPrec WHERE lprdlp_Cod = @lista"
  [void]$cmd.Parameters.AddWithValue('@lista', $Lista)
  $rd = $cmd.ExecuteReader()
  $bej = @{}; $conVariantes = 0; $duplicados = 0
  while ($rd.Read()) {
    $cod = ([string]$rd['lprart_CodGen']).Trim()
    if (([string]$rd['lprart_CodEle1']).Trim() -or ([string]$rd['lprart_CodEle2']).Trim() -or ([string]$rd['lprart_CodEle3']).Trim()) { $conVariantes++ }
    if ($bej.ContainsKey($cod)) { $duplicados++ }
    $bej[$cod] = [math]::Round([double]$rd['lpr_Precio'], 2)
  }
  $rd.Close()

  $cmd2 = $cn.CreateCommand()
  $cmd2.CommandText = "SELECT art_CodGen FROM dbo.ARTICULOS"
  $rd2 = $cmd2.ExecuteReader()
  $articulos = New-Object 'System.Collections.Generic.HashSet[string]'
  while ($rd2.Read()) { [void]$articulos.Add(([string]$rd2['art_CodGen']).Trim()) }
  $rd2.Close()
} finally { $cn.Close() }
Write-Host ("Lista {0} en Bejerman: {1} filas" -f $Lista, $bej.Count)

# --- 3) Comparación ---
$iguales = 0; $dif = New-Object System.Collections.ArrayList; $faltan = New-Object System.Collections.ArrayList
foreach ($k in $app.Keys) {
  if ($bej.ContainsKey($k)) {
    if ([math]::Abs($bej[$k] - $app[$k]) -lt 0.005) { $iguales++ }
    else {
      $pct = if ($bej[$k] -ne 0) { [math]::Round(($app[$k] / $bej[$k] - 1) * 100, 2) } else { $null }
      [void]$dif.Add([pscustomobject]@{ Codigo = $k; Bejerman = $bej[$k]; App = $app[$k]; Diferencia = [math]::Round($app[$k] - $bej[$k], 2); Porcentaje = $pct })
    }
  } else {
    [void]$faltan.Add([pscustomobject]@{ Codigo = $k; PrecioApp = $app[$k]; ExisteEnArticulos = $articulos.Contains($k) })
  }
}
$soloBej = $bej.Keys | Where-Object { -not $app.ContainsKey($_) -and $bej[$_] -ne 0 } |
  ForEach-Object { [pscustomobject]@{ Codigo = $_; PrecioBejerman = $bej[$_] } }

# --- 4) Informe ---
$stamp = Get-Date -Format 'yyyyMMdd_HHmm'
$opt = @{ NoTypeInformation = $true; Delimiter = ';'; Encoding = 'UTF8' }
$dif | Sort-Object { [math]::Abs([double]$_.Diferencia) } -Descending | Export-Csv -Path (Join-Path $Salida "lista${Lista}_diferencias_$stamp.csv") @opt
$faltan | Export-Csv -Path (Join-Path $Salida "lista${Lista}_faltan_en_bejerman_$stamp.csv") @opt
@($soloBej) | Export-Csv -Path (Join-Path $Salida "lista${Lista}_solo_en_bejerman_$stamp.csv") @opt

Write-Host ""
Write-Host "=== RESULTADO (no se modificó nada en Bejerman) ==="
Write-Host ("Iguales:                         {0}" -f $iguales)
Write-Host ("Con precio distinto:             {0}" -f $dif.Count)
Write-Host ("Están en la app, no en la lista: {0}  (de esos, existen en ARTICULOS: {1})" -f $faltan.Count, @($faltan | Where-Object ExisteEnArticulos).Count)
Write-Host ("En la lista con precio, no en la app: {0}" -f @($soloBej).Count)
if ($conVariantes -gt 0 -or $duplicados -gt 0) { Write-Host ("Aviso: {0} filas con variantes y {1} códigos repetidos en la lista; revisar a mano." -f $conVariantes, $duplicados) }
Write-Host ""
Write-Host "Mayores diferencias:"
$dif | Sort-Object { [math]::Abs([double]$_.Diferencia) } -Descending | Select-Object -First 15 | Format-Table -AutoSize
Write-Host "Informes en: $Salida"
