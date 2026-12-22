<#
  Carga en Bejerman (tabla ListaPrec) los precios de la app.  ESCRIBE EN LA BASE: leer antes de usar.

  Por defecto SOLO SIMULA (no escribe nada) y deja un archivo "plan_..." con lo que haria.
  Para escribir hay que agregar -Aplicar y escribir SI cuando lo pida.

  Que hace:
    - Precio distinto en una fila que ya existe  -> actualiza lpr_Precio, lpr_FecMod y lprusu_Codigo.
    - Articulo existente sin fila en la lista     -> crea la fila (variantes en blanco, lpr_Imprime = 1).
    - Articulo que no existe en ARTICULOS         -> no hace nada (lo informa).
    - Filas de la lista que no estan en el archivo -> no se tocan.
  Todo va en UNA transaccion: si algo falla, no se guarda nada.
  Antes de escribir guarda un archivo "respaldo_..." para poder volver atras con -Restaurar.

  Ejemplos (parado en la carpeta del script):
    .\cargar-lista.ps1 -Lista 003 -Moneda pesos   -Archivo C:\ruta\bejerman_pesos_2026-12-22.csv
    .\cargar-lista.ps1 -Lista 004 -Moneda dolares -Archivo C:\ruta\bejerman_dolares_2026-12-22.csv
    .\cargar-lista.ps1 -Lista 003 -Moneda pesos   -Archivo C:\ruta\bejerman_pesos_2026-12-22.csv -Aplicar -Limite 5   (prueba: solo los 5 primeros cambios)
    .\cargar-lista.ps1 -Lista 003 -Moneda pesos   -Archivo C:\ruta\bejerman_pesos_2026-12-22.csv -Aplicar
    .\cargar-lista.ps1 -Lista 003 -Restaurar .\salida\respaldo_lista003_20261222_1530.csv -Aplicar

  ANTES DE APLICAR: hacer un backup de la base (SSMS: clic derecho en la base > Tareas > Copias de seguridad).
#>
param(
  [Parameter(Mandatory = $true)][string]$Lista,
  [ValidateSet('pesos', 'dolares')][string]$Moneda,
  [string]$Archivo,
  [string]$Restaurar,
  [switch]$Aplicar,
  [string]$Servidor = 'SERVIDOR',
  [string]$Base = 'SBDAHYD',
  [string]$UsuarioBejerman = 'SEBA',
  [int]$MaxCambios = 3000,
  [int]$Limite = 0,
  [string]$Salida = (Join-Path $PSScriptRoot 'salida')
)
$ErrorActionPreference = 'Stop'
$inv = [Globalization.CultureInfo]::InvariantCulture
New-Item -ItemType Directory -Force -Path $Salida | Out-Null

if ($Restaurar) {
  if (-not (Test-Path $Restaurar)) { throw "No encuentro el archivo de respaldo: $Restaurar" }
} else {
  if (-not $Archivo) { throw 'Falta -Archivo (el CSV de la app) o -Restaurar (un archivo de respaldo).' }
  if (-not $Moneda) { throw 'Falta -Moneda pesos o dolares (tiene que coincidir con la lista).' }
  if (-not (Test-Path $Archivo)) { throw "No encuentro el archivo: $Archivo" }
}

function Fmt([double]$x) { return $x.ToString('R', $inv) }

$cred = Get-Credential -Message "Usuario y clave de SQL Server ($Servidor)."
$cs = "Server=$Servidor;Database=$Base;User ID=$($cred.UserName);Password=$($cred.GetNetworkCredential().Password);Encrypt=False;TrustServerCertificate=True;Application Name=cargar-lista"
$cn = New-Object System.Data.SqlClient.SqlConnection $cs
$cn.Open()
try {
  # --- La lista existe y su moneda coincide ---
  $c0 = $cn.CreateCommand()
  $c0.CommandText = 'SELECT dlp_Desc, dlpmon_Codigo FROM dbo.DefListP WHERE dlp_Cod = @l'
  [void]$c0.Parameters.AddWithValue('@l', $Lista)
  $r0 = $c0.ExecuteReader()
  if (-not $r0.Read()) { $r0.Close(); throw "La lista $Lista no existe en DefListP." }
  $descLista = ([string]$r0['dlp_Desc']).Trim(); $monLista = ([string]$r0['dlpmon_Codigo']).Trim()
  $r0.Close()
  Write-Host ("Lista {0} - {1} (moneda codigo {2})" -f $Lista, $descLista, $monLista)
  if (-not $Restaurar) {
    $esperada = if ($Moneda -eq 'pesos') { '1' } else { '2' }
    if ($monLista -ne $esperada) { throw "La lista $Lista es de moneda codigo $monLista y usted indico -Moneda $Moneda. Revise que archivo y lista correspondan." }
  }
  $stamp = Get-Date -Format 'yyyyMMdd_HHmm'
  $opt = @{ NoTypeInformation = $true; Delimiter = ';'; Encoding = 'UTF8' }

  # =================== MODO RESTAURAR ===================
  if ($Restaurar) {
    $rows = @(Import-Csv -Path $Restaurar -Delimiter ';' -Encoding UTF8)
    foreach ($x in $rows) { if ($x.Lista -ne $Lista) { throw "El respaldo es de la lista $($x.Lista), no de la $Lista." } }
    $nUpd = @($rows | Where-Object { $_.Accion -eq 'ACTUALIZAR' }).Count
    $nIns = @($rows | Where-Object { $_.Accion -eq 'CREAR' }).Count
    Write-Host ("Restaurar: volver {0} precios al valor anterior y borrar {1} filas creadas." -f $nUpd, $nIns)
    if (-not $Aplicar) { Write-Host 'SIMULACION: no se escribio nada. Agregue -Aplicar para restaurar.'; return }
    if ((Read-Host 'Escriba SI para restaurar') -ne 'SI') { Write-Host 'Cancelado.'; return }
    $tx = $cn.BeginTransaction()
    try {
      $cu = $cn.CreateCommand(); $cu.Transaction = $tx
      $cu.CommandText = 'UPDATE dbo.ListaPrec SET lpr_Precio = @a, lpr_FecMod = GETDATE(), lprusu_Codigo = @u WHERE lprdlp_Cod = @l AND lprart_CodGen = @c AND lpr_Precio = @n'
      [void]$cu.Parameters.Add('@a', [System.Data.SqlDbType]::Float); [void]$cu.Parameters.Add('@n', [System.Data.SqlDbType]::Float)
      [void]$cu.Parameters.Add('@u', [System.Data.SqlDbType]::VarChar, 15); [void]$cu.Parameters.Add('@l', [System.Data.SqlDbType]::VarChar, 3)
      [void]$cu.Parameters.Add('@c', [System.Data.SqlDbType]::VarChar, 20)
      $cd = $cn.CreateCommand(); $cd.Transaction = $tx
      $cd.CommandText = 'DELETE FROM dbo.ListaPrec WHERE lprdlp_Cod = @l AND lprart_CodGen = @c AND lpr_Precio = @n'
      [void]$cd.Parameters.Add('@n', [System.Data.SqlDbType]::Float); [void]$cd.Parameters.Add('@l', [System.Data.SqlDbType]::VarChar, 3)
      [void]$cd.Parameters.Add('@c', [System.Data.SqlDbType]::VarChar, 20)
      $omit = 0
      foreach ($x in $rows) {
        if ($x.Accion -eq 'ACTUALIZAR') {
          $cu.Parameters['@a'].Value = [double]::Parse($x.PrecioAnterior, $inv); $cu.Parameters['@n'].Value = [double]::Parse($x.PrecioNuevo, $inv)
          $cu.Parameters['@u'].Value = $UsuarioBejerman; $cu.Parameters['@l'].Value = $Lista; $cu.Parameters['@c'].Value = [string]$x.Codigo
          if ($cu.ExecuteNonQuery() -ne 1) { $omit++ }
        } elseif ($x.Accion -eq 'CREAR') {
          $cd.Parameters['@n'].Value = [double]::Parse($x.PrecioNuevo, $inv); $cd.Parameters['@l'].Value = $Lista; $cd.Parameters['@c'].Value = [string]$x.Codigo
          if ($cd.ExecuteNonQuery() -ne 1) { $omit++ }
        }
      }
      $tx.Commit()
      Write-Host ("Restauracion terminada. Filas que no se tocaron porque su precio ya habia cambiado despues: {0}" -f $omit)
    } catch { $tx.Rollback(); throw }
    return
  }

  # =================== MODO CARGAR ===================
  # 1) Archivo de la app
  $filas = Get-Content -Path $Archivo -Encoding UTF8 | ConvertFrom-Csv -Header codigo, precio, col3 | Select-Object -Skip 1
  $app = @{}; $invalidos = 0
  foreach ($f in $filas) {
    $cod = ([string]$f.codigo).Trim(); if (-not $cod) { continue }
    $p = 0.0
    if (-not [double]::TryParse(([string]$f.precio).Trim(), [Globalization.NumberStyles]::Float, $inv, [ref]$p) -or $p -le 0) { $invalidos++; continue }
    $app[$cod] = [math]::Round($p, 2)
  }
  Write-Host ("Archivo de la app: {0} productos con precio valido ({1} descartados por precio vacio, cero o invalido)" -f $app.Count, $invalidos)

  # 2) Lista actual y articulos
  $c1 = $cn.CreateCommand()
  $c1.CommandText = 'SELECT lprart_CodGen, lprart_CodEle1, lprart_CodEle2, lprart_CodEle3, lpr_Precio FROM dbo.ListaPrec WHERE lprdlp_Cod = @l'
  [void]$c1.Parameters.AddWithValue('@l', $Lista)
  $r1 = $c1.ExecuteReader()
  $bej = @{}; $repetidos = @{}
  while ($r1.Read()) {
    $stored = [string]$r1['lprart_CodGen']; $k = $stored.Trim()
    $conVar = (([string]$r1['lprart_CodEle1']).Trim() -ne '') -or (([string]$r1['lprart_CodEle2']).Trim() -ne '') -or (([string]$r1['lprart_CodEle3']).Trim() -ne '')
    if ($bej.ContainsKey($k) -or $conVar) { $repetidos[$k] = $true }
    $bej[$k] = @{ Stored = $stored; Precio = [double]$r1['lpr_Precio'] }
  }
  $r1.Close()
  $c2 = $cn.CreateCommand(); $c2.CommandText = 'SELECT art_CodGen FROM dbo.ARTICULOS'
  $r2 = $c2.ExecuteReader(); $art = @{}
  while ($r2.Read()) { $stored = [string]$r2['art_CodGen']; $art[$stored.Trim()] = $stored }
  $r2.Close()

  # 3) Plan
  $plan = New-Object System.Collections.ArrayList
  $sinArt = New-Object System.Collections.ArrayList; $saltados = 0; $iguales = 0
  foreach ($k in $app.Keys) {
    $nuevo = $app[$k]
    if ($bej.ContainsKey($k)) {
      if ($repetidos.ContainsKey($k)) { $saltados++; continue }
      $ant = $bej[$k].Precio
      if ([math]::Abs([math]::Round($ant, 2) - $nuevo) -lt 0.005) { $iguales++; continue }
      [void]$plan.Add([pscustomobject]@{ Accion = 'ACTUALIZAR'; Lista = $Lista; Codigo = $bej[$k].Stored; PrecioAnterior = (Fmt $ant); PrecioNuevo = (Fmt $nuevo) })
    } elseif ($art.ContainsKey($k)) {
      [void]$plan.Add([pscustomobject]@{ Accion = 'CREAR'; Lista = $Lista; Codigo = $art[$k]; PrecioAnterior = ''; PrecioNuevo = (Fmt $nuevo) })
    } else { [void]$sinArt.Add($k) }
  }
  $nUpd = @($plan | Where-Object { $_.Accion -eq 'ACTUALIZAR' }).Count
  $nIns = @($plan | Where-Object { $_.Accion -eq 'CREAR' }).Count
  $planFile = Join-Path $Salida "plan_lista${Lista}_$stamp.csv"
  $plan | Export-Csv -Path $planFile @opt
  if ($sinArt.Count -gt 0) { $sinArt | ForEach-Object { [pscustomobject]@{ Codigo = $_ } } | Export-Csv -Path (Join-Path $Salida "lista${Lista}_sin_articulo_$stamp.csv") @opt }

  Write-Host ''
  Write-Host '=== PLAN ==='
  Write-Host ("Ya iguales (sin cambios):          {0}" -f $iguales)
  Write-Host ("Precios a ACTUALIZAR:              {0}" -f $nUpd)
  Write-Host ("Filas a CREAR (articulo existe):   {0}" -f $nIns)
  Write-Host ("Sin articulo en Bejerman (no se cargan): {0}" -f $sinArt.Count)
  if ($saltados -gt 0) { Write-Host ("Saltados por tener variantes o filas repetidas: {0} (revisar a mano)" -f $saltados) }
  Write-Host ("Detalle del plan: {0}" -f $planFile)

  if (-not $Aplicar) { Write-Host ''; Write-Host 'SIMULACION: no se escribio nada en Bejerman. Revise el plan y, si esta bien, repita con -Aplicar.'; return }
  if ($plan.Count -eq 0) { Write-Host 'No hay nada para cargar.'; return }
  if ($Limite -gt 0 -and $plan.Count -gt $Limite) { $plan = @($plan | Select-Object -First $Limite); Write-Host ("PRUEBA: se aplican solo los primeros {0} cambios (-Limite)." -f $Limite) }
  if ($plan.Count -gt $MaxCambios) { throw "El plan tiene $($plan.Count) cambios y el maximo permitido es $MaxCambios (parametro -MaxCambios). Revise el archivo antes de forzarlo." }

  Write-Host ''
  Write-Host ("Se van a escribir {0} cambios en {1}.dbo.ListaPrec, lista {2} ({3})." -f $plan.Count, $Base, $Lista, $descLista)
  Write-Host 'Confirme que hizo un BACKUP de la base antes.'
  if ((Read-Host 'Escriba SI para aplicar') -ne 'SI') { Write-Host 'Cancelado. No se escribio nada.'; return }

  $respaldo = Join-Path $Salida "respaldo_lista${Lista}_$stamp.csv"
  $plan | Export-Csv -Path $respaldo @opt

  # 4) Escritura en una transaccion
  $tx = $cn.BeginTransaction()
  try {
    $cu = $cn.CreateCommand(); $cu.Transaction = $tx
    $cu.CommandText = 'UPDATE dbo.ListaPrec SET lpr_Precio = @p, lpr_FecMod = GETDATE(), lprusu_Codigo = @u WHERE lprdlp_Cod = @l AND lprart_CodGen = @c AND lpr_Precio = @a'
    [void]$cu.Parameters.Add('@p', [System.Data.SqlDbType]::Float); [void]$cu.Parameters.Add('@a', [System.Data.SqlDbType]::Float)
    [void]$cu.Parameters.Add('@u', [System.Data.SqlDbType]::VarChar, 15); [void]$cu.Parameters.Add('@l', [System.Data.SqlDbType]::VarChar, 3)
    [void]$cu.Parameters.Add('@c', [System.Data.SqlDbType]::VarChar, 20)
    $ci = $cn.CreateCommand(); $ci.Transaction = $tx
    $ci.CommandText = "INSERT INTO dbo.ListaPrec (lprdlp_Cod, lprart_CodGen, lprart_CodEle1, lprart_CodEle2, lprart_CodEle3, lpr_Precio, lpr_Imprime, lpr_FecMod, lprusu_Codigo) VALUES (@l, @c, ' ', ' ', ' ', @p, 1, GETDATE(), @u)"
    [void]$ci.Parameters.Add('@p', [System.Data.SqlDbType]::Float); [void]$ci.Parameters.Add('@u', [System.Data.SqlDbType]::VarChar, 15)
    [void]$ci.Parameters.Add('@l', [System.Data.SqlDbType]::VarChar, 3); [void]$ci.Parameters.Add('@c', [System.Data.SqlDbType]::VarChar, 20)
    foreach ($x in $plan) {
      if ($x.Accion -eq 'ACTUALIZAR') {
        $cu.Parameters['@p'].Value = [double]::Parse($x.PrecioNuevo, $inv); $cu.Parameters['@a'].Value = [double]::Parse($x.PrecioAnterior, $inv)
        $cu.Parameters['@u'].Value = $UsuarioBejerman; $cu.Parameters['@l'].Value = $Lista; $cu.Parameters['@c'].Value = [string]$x.Codigo
        $n = $cu.ExecuteNonQuery()
      } else {
        $ci.Parameters['@p'].Value = [double]::Parse($x.PrecioNuevo, $inv)
        $ci.Parameters['@u'].Value = $UsuarioBejerman; $ci.Parameters['@l'].Value = $Lista; $ci.Parameters['@c'].Value = [string]$x.Codigo
        $n = $ci.ExecuteNonQuery()
      }
      if ($n -ne 1) { throw "El cambio de '$($x.Codigo)' afecto $n filas (se esperaba 1). Se cancela todo." }
    }
    $tx.Commit()
    Write-Host ''
    Write-Host ("LISTO: {0} cambios guardados en la lista {1}." -f $plan.Count, $Lista)
    Write-Host ("Respaldo para volver atras: {0}" -f $respaldo)
  } catch { $tx.Rollback(); Write-Host 'ERROR: no se guardo nada (se deshizo la transaccion).'; throw }
}
finally { $cn.Close() }
