# Removes Dinasor's autostart and ONLY its own Tailscale ports (7443 and its Funnel port). Data in .\data is kept.
$ErrorActionPreference = 'Continue'
$Root = Split-Path -Parent $PSScriptRoot
$TaskName = 'Dinasor Dashboard'
if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
  Stop-ScheduledTask -TaskName $TaskName; Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
}
$ts = (Get-Command tailscale -ErrorAction SilentlyContinue).Source
if (-not $ts) { $ts = 'C:\Program Files\Tailscale\tailscale.exe' }
$funnel = $null
foreach ($l in Get-Content (Join-Path $Root '.env') -ErrorAction SilentlyContinue) { if ($l -match '^PUBLIC_BASE_URL=.*:(\d+)$') { $funnel = $Matches[1] } }
& $ts serve --https=7443 off
if ($funnel -in @('8443', '10000')) {
  $status = & $ts serve status --json | ConvertFrom-Json
  $handlers = $status.Web.PSObject.Properties | Where-Object { $_.Name -like "*:$funnel" } | ForEach-Object { $_.Value.Handlers.PSObject.Properties }
  $ours = $handlers | Where-Object { $_.Value.Proxy -like 'http://127.0.0.1:3100*' }
  if ($ours -and $ours.Count -eq $handlers.Count) { & $ts funnel --https=$funnel off }
  else { Write-Host "Port $funnel has handlers from another project; left untouched." }
}
Write-Host 'Dinasor autostart and Tailscale ports removed. Your data folder is kept.'
