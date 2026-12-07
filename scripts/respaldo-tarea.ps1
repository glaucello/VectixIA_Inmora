# Lo ejecuta la tarea diaria de Windows (scripts\programar-respaldo.ps1): corre pnpm respaldar en
# la carpeta del proyecto y agrega el resultado a respaldos\respaldo-pc.log.
param([Parameter(Mandatory)][string]$Pnpm)
$Proyecto = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location -LiteralPath $Proyecto
New-Item -ItemType Directory -Force respaldos | Out-Null
$log = Join-Path $Proyecto 'respaldos\respaldo-pc.log'
"--- $(Get-Date -Format s)" | Out-File -Append -Encoding utf8 $log
& $Pnpm respaldar 2>&1 | ForEach-Object { "$_" } | Out-File -Append -Encoding utf8 $log
exit $LASTEXITCODE
