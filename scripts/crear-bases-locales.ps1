# VectixIA Inmora · Crea las bases locales de la Fase 1 en MySQL80 (puerto 3306).
#
#   inmora_dev   base de desarrollo
#   inmora_test  base de pruebas automáticas (se borra y se recrea en cada corrida)
#   inmora_app   usuario propio de la aplicación (nunca root), solo con permisos sobre esas dos bases
#
# Uso (PowerShell, desde la carpeta del proyecto):
#   powershell -ExecutionPolicy Bypass -File scripts\crear-bases-locales.ps1
#
# - Pide la clave de root de MySQL una sola vez (la escribe en la consola de mysql; el script no la ve).
# - Genera una clave al azar para inmora_app y la guarda en .env.local (gitignored). No se muestra en pantalla.
# - Se puede correr de nuevo sin problema: si .env.local ya tiene DB_PASSWORD, la reutiliza.
# - No toca ninguna otra base ni usuario (las del CRM quedan como están).
param(
  [int]$Puerto = 3306,
  [string]$MySql = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe'
)
$ErrorActionPreference = 'Stop'

$raiz = Split-Path -Parent $PSScriptRoot
$envArchivo = Join-Path $raiz '.env.local'
if (-not (Test-Path $MySql)) { throw "No encuentro mysql.exe en '$MySql'. Indicá la ruta con -MySql." }

# ---------- Leer .env.local (si existe) ----------
$lineas = @()
if (Test-Path $envArchivo) { $lineas = @(Get-Content -LiteralPath $envArchivo -Encoding UTF8) }
function Get-Valor($nombre) {
  foreach ($l in $lineas) { if ($l -match "^\s*$nombre\s*=\s*(.*)$") { return $Matches[1].Trim() } }
  return ''
}

# ---------- Clave de inmora_app ----------
$clave = Get-Valor 'DB_PASSWORD'
if (-not $clave) {
  # 28 caracteres al azar; incluye mayúscula, minúscula, número y símbolo (por si MySQL exige política de claves).
  $letras = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $bytes = New-Object byte[] 24
  $rng.GetBytes($bytes)
  $clave = -join ($bytes | ForEach-Object { $letras[$_ % $letras.Length] })
  $clave = 'Aa9_' + $clave
  Write-Host 'Generé una clave nueva para inmora_app.'
} else {
  Write-Host 'Uso la clave de inmora_app que ya estaba en .env.local.'
}
if ($clave -match "['\\\s]") { throw 'DB_PASSWORD en .env.local tiene comillas, barras o espacios. Borrala y corré el script de nuevo.' }

# ---------- SQL (no se escribe en disco) ----------
$sql = @"
CREATE DATABASE IF NOT EXISTS inmora_dev  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE DATABASE IF NOT EXISTS inmora_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER IF NOT EXISTS 'inmora_app'@'localhost' IDENTIFIED BY '$clave';
CREATE USER IF NOT EXISTS 'inmora_app'@'127.0.0.1' IDENTIFIED BY '$clave';
ALTER USER 'inmora_app'@'localhost' IDENTIFIED BY '$clave';
ALTER USER 'inmora_app'@'127.0.0.1' IDENTIFIED BY '$clave';
GRANT ALL PRIVILEGES ON inmora_dev.*  TO 'inmora_app'@'localhost', 'inmora_app'@'127.0.0.1';
GRANT ALL PRIVILEGES ON inmora_test.* TO 'inmora_app'@'localhost', 'inmora_app'@'127.0.0.1';
FLUSH PRIVILEGES;
"@

Write-Host ''
Write-Host "Conectando a MySQL (127.0.0.1:$Puerto) como root. Escribí la clave de root cuando la pida:"
$sql | & $MySql -h 127.0.0.1 -P $Puerto -u root -p --default-character-set=utf8mb4
if ($LASTEXITCODE -ne 0) { throw 'MySQL devolvió un error: no se creó nada nuevo en .env.local.' }

# ---------- Guardar en .env.local (sin BOM, sin tocar las otras claves) ----------
$valores = [ordered]@{
  DB_HOST      = '127.0.0.1'
  DB_PORT      = "$Puerto"
  DB_NAME      = 'inmora_dev'
  DB_TEST_NAME = 'inmora_test'
  DB_USER      = 'inmora_app'
  DB_PASSWORD  = $clave
}
$nuevas = New-Object System.Collections.Generic.List[string]
$puestas = @{}
foreach ($l in $lineas) {
  $hecho = $false
  foreach ($k in $valores.Keys) {
    if ($l -match "^\s*$k\s*=") { $nuevas.Add("$k=$($valores[$k])"); $puestas[$k] = $true; $hecho = $true; break }
  }
  if (-not $hecho) { $nuevas.Add($l) }
}
$faltan = @($valores.Keys | Where-Object { -not $puestas[$_] })
if ($faltan.Count) {
  $nuevas.Add('')
  $nuevas.Add('# Base local MySQL80 (la creó scripts/crear-bases-locales.ps1). La app usa inmora_app, nunca root.')
  foreach ($k in $faltan) { $nuevas.Add("$k=$($valores[$k])") }
}
[System.IO.File]::WriteAllText($envArchivo, (($nuevas -join "`r`n") + "`r`n"), (New-Object System.Text.UTF8Encoding($false)))

# ---------- Verificar entrando como inmora_app ----------
$env:MYSQL_PWD = $clave
try {
  $r = & $MySql -h 127.0.0.1 -P $Puerto -u inmora_app -N -e "SELECT CONCAT('Entré como ', CURRENT_USER(), '. Bases visibles: ', GROUP_CONCAT(SCHEMA_NAME ORDER BY SCHEMA_NAME SEPARATOR ', ')) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME LIKE 'inmora%'" 2>$null
} finally { Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue }
if ($LASTEXITCODE -ne 0 -or -not $r) { throw 'Se crearon las bases, pero no pude entrar como inmora_app. Avisá a Claude.' }

Write-Host ''
Write-Host $r
Write-Host "Listo. Datos de conexión guardados en $envArchivo (la clave no se muestra)."
