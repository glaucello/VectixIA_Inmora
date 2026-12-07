# Respaldo diario de la instalación de la PC (pnpm respaldar) con el Programador de tareas de Windows.
#   powershell -ExecutionPolicy Bypass -File scripts\programar-respaldo.ps1            # todos los días 03:00
#   powershell -ExecutionPolicy Bypass -File scripts\programar-respaldo.ps1 -Hora 13:30
#   powershell -ExecutionPolicy Bypass -File scripts\programar-respaldo.ps1 -Quitar
# Corre con tu usuario, solo con la sesión iniciada (no guarda ninguna contraseña). Si la PC estaba
# apagada a esa hora, corre apenas se pueda. El registro queda en respaldos\respaldo-pc.log.
param(
  [ValidatePattern('^([01]\d|2[0-3]):[0-5]\d$')][string]$Hora = '03:00',
  [switch]$Quitar
)
$ErrorActionPreference = 'Stop'
$Nombre = 'VectixIA Inmora - respaldo diario'

if ($Quitar) {
  if (Get-ScheduledTask -TaskName $Nombre -ErrorAction SilentlyContinue) {
    Unregister-ScheduledTask -TaskName $Nombre -Confirm:$false
    Write-Host "Quité la tarea '$Nombre'."
  } else { Write-Host "No había ninguna tarea '$Nombre'." }
  return
}

$Proyecto = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Pnpm = (Get-Command pnpm -ErrorAction SilentlyContinue).Source
if (-not $Pnpm) { throw 'No encuentro pnpm en el PATH.' }
$Tarea = Join-Path $Proyecto 'scripts\respaldo-tarea.ps1'

$accion = New-ScheduledTaskAction -Execute 'powershell.exe' -WorkingDirectory $Proyecto `
  -Argument "-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$Tarea`" -Pnpm `"$Pnpm`""
$disparador = New-ScheduledTaskTrigger -Daily -At $Hora
$ajustes = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopIfGoingOnBatteries -AllowStartIfOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 2)
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $Nombre -Action $accion -Trigger $disparador -Settings $ajustes -Principal $principal -Description 'Respaldo cifrado de la base y archivos de VectixIA Inmora (pnpm respaldar).' -Force | Out-Null
Write-Host "Listo: '$Nombre' corre todos los días a las $Hora. Registro: respaldos\respaldo-pc.log"
