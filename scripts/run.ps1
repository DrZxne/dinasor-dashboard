# Starts the dashboard in production mode and appends output to data\logs\server.log.
# Started by the "Dinasor Dashboard" scheduled task (setup.ps1); safe to run by hand too.
$ErrorActionPreference = 'Continue'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
New-Item -ItemType Directory -Force (Join-Path $Root 'data\logs') | Out-Null
$log = Join-Path $Root 'data\logs\server.log'
$env:NODE_ENV = 'production'
& node --import tsx server.ts --prod *>> $log
