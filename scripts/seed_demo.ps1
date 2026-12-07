$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..\backend')
& '.\.venv\Scripts\Activate.ps1'
python -m app.core.seed
