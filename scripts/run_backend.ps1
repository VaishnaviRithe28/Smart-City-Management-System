$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..\backend')

if (!(Test-Path '.\.venv\Scripts\Activate.ps1')) {
    throw 'Backend virtual environment not found. Create backend\\.venv first.'
}

& '.\.venv\Scripts\Activate.ps1'
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
