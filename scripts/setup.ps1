# Dinasor dashboard: one-time setup on the Windows PC (safe to re-run; it keeps existing settings).
#   - installs packages and the template renderer
#   - writes .env (keeps existing values)
#   - adds ONLY Dinasor's own Tailscale ports: private 7443, public Funnel 8443 or 10000 (/media and /hooks only)
#   - keeps the PC awake on power, autostarts the dashboard at Windows log-on, starts it now
# Usage: double-click SETUP.bat, or: powershell -ExecutionPolicy Bypass -File scripts\setup.ps1 [-SkipAdmin]
param([switch]$SkipAdmin)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$TaskName = 'Dinasor Dashboard'
$Port = 3100
function Step($m) { Write-Host "`n== $m" -ForegroundColor Cyan }

Step 'Checking Node.js and Tailscale'
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { throw 'Node.js is missing. Install Node 22 LTS from https://nodejs.org and run setup again.' }
$v = [version]((& node --version).TrimStart('v'))
if ($v -lt [version]'22.13.0') { throw "Node $v is too old. Install Node 22.13 or newer from https://nodejs.org." }
$ts = (Get-Command tailscale -ErrorAction SilentlyContinue).Source
if (-not $ts -and (Test-Path 'C:\Program Files\Tailscale\tailscale.exe')) { $ts = 'C:\Program Files\Tailscale\tailscale.exe' }
if (-not $ts) { throw 'Tailscale is missing. Install it from https://tailscale.com/download and sign in with the company account.' }
$tsStatus = & $ts status --json | ConvertFrom-Json
if ($tsStatus.BackendState -ne 'Running') { throw 'Tailscale is not signed in. Open Tailscale, sign in, then run setup again.' }
$HostName = $tsStatus.Self.DNSName.TrimEnd('.')
Write-Host "Node $v, Tailscale host $HostName"

Step 'Installing packages'
if (-not (Test-Path (Join-Path $Root 'node_modules\next'))) { & npm ci --no-audit --no-fund; if ($LASTEXITCODE) { throw 'npm ci failed' } }
& npx playwright install chromium; if ($LASTEXITCODE) { throw 'Playwright install failed' }

Step 'Planning Tailscale ports (other projects are left untouched)'
$statusFile = Join-Path $env:TEMP 'dinasor-serve-status.json'
& $ts serve status --json | Out-File -FilePath $statusFile -Encoding utf8
if ($LASTEXITCODE) { throw 'Could not read tailscale serve status' }
$plan = (& npx tsx scripts/plan-tailscale.ts $statusFile | Out-String) | ConvertFrom-Json
if ($plan.error) { throw $plan.error }
Write-Host "Private UI port $($plan.privatePort), public Funnel port $($plan.funnelPort)"

Step 'Writing .env (existing values are kept)'
$envFile = Join-Path $Root '.env'
$existing = @{}
if (Test-Path $envFile) { foreach ($l in Get-Content $envFile) { if ($l -match '^\s*([A-Z0-9_]+)=(.*)$') { $existing[$Matches[1]] = $Matches[2] } } }
$bytes = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$defaults = [ordered]@{
  PORT = "$Port"; DATA_DIR = './data'
  PUBLIC_BASE_URL = "https://$($HostName):$($plan.funnelPort)"
  PRIVATE_BASE_URL = "https://$($HostName):$($plan.privatePort)"
  SESSION_SECRET = [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}
# URLs come from Tailscale, so they are always refreshed; everything else is only added when missing.
$always = @('PUBLIC_BASE_URL', 'PRIVATE_BASE_URL')
foreach ($k in $defaults.Keys) { if ($always -contains $k -or -not $existing[$k]) { $existing[$k] = $defaults[$k] } }
$order = @($defaults.Keys) + @($existing.Keys | Where-Object { $defaults.Keys -notcontains $_ } | Sort-Object)
$lines = @('# Local settings for this PC only (git-ignored). Re-running setup keeps your values.') + ($order | ForEach-Object { "$_=$($existing[$_])" })
[IO.File]::WriteAllLines($envFile, $lines)
Write-Host "Saved $($order.Count) settings to .env"

Step 'Building the app'
& npx next build; if ($LASTEXITCODE) { throw 'Build failed' }

Step 'Adding Dinasor''s Tailscale ports'
foreach ($c in $plan.commands) { Write-Host "tailscale $($c -join ' ')"; & $ts @c; if ($LASTEXITCODE) { throw "tailscale $($c -join ' ') failed" } }

Step 'Keeping the PC awake while plugged in'
& powercfg /change standby-timeout-ac 0

Step 'Autostart at Windows log-on'
if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) { Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue }
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*server.ts*--prod*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
$conhost = Join-Path $env:SystemRoot 'System32\conhost.exe'
$ps = (Get-Command powershell).Source
$action = New-ScheduledTaskAction -Execute $conhost -Argument "--headless `"$ps`" -NoProfile -ExecutionPolicy Bypass -File `"$Root\scripts\run.ps1`"" -WorkingDirectory $Root
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
  -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Description 'Dinasor social dashboard (runs in the background).' -Force | Out-Null
Start-ScheduledTask -TaskName $TaskName

Step 'Waiting for the dashboard to start'
$ok = $false
for ($i = 0; $i -lt 60; $i++) { try { $r = Invoke-WebRequest "http://127.0.0.1:$Port/login" -UseBasicParsing -TimeoutSec 3; if ($r.StatusCode -eq 200) { $ok = $true; break } } catch {}; Start-Sleep 2 }
if (-not $ok) { throw "The dashboard did not start. See data\logs\server.log" }

if (-not $SkipAdmin) {
  Step 'First admin'
  $answer = Read-Host 'Create or reset an admin login now? (y/n)'
  if ($answer -match '^[yY]') { & npm run add-admin }
}

Write-Host "`nDone." -ForegroundColor Green
Write-Host "Dashboard (company devices on Tailscale): https://$($HostName):$($plan.privatePort)"
Write-Host "Public media link (for Instagram):        https://$($HostName):$($plan.funnelPort)/media/..."
