$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent

Write-Host 'Running backend tests...'
Set-Location (Join-Path $root 'backend')
& '.\.venv\Scripts\Activate.ps1'
python -m pytest -q

Write-Host 'Running frontend tests...'
Set-Location (Join-Path $root 'frontend')
npm test -- --run
