$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

Write-Host "=== LumaLens Optimized Release & Installer Build (ONNX DirectML Enabled) ===" -ForegroundColor Cyan

if (-not (Test-Path "node_modules")) {
    Write-Host "[1/3] Installing npm dependencies..." -ForegroundColor Yellow
    npm install
    if ($LASTEXITCODE -ne 0) { throw "npm install failed (exit code $LASTEXITCODE)" }
} else {
    Write-Host "[1/3] node_modules found, skipping npm install." -ForegroundColor Green
}

Write-Host "[2/3] Building TypeScript + Vite frontend..." -ForegroundColor Yellow
npm run build
if ($LASTEXITCODE -ne 0) { throw "Frontend build failed (exit code $LASTEXITCODE)" }

Write-Host "[3/3] Building optimized Rust release binary (with DirectML) & Windows installers (NSIS + MSI)..." -ForegroundColor Yellow
npm run tauri build
if ($LASTEXITCODE -ne 0) { throw "Tauri build failed (exit code $LASTEXITCODE)" }

Write-Host "`nBuild complete!" -ForegroundColor Green
Write-Host "Executable: src-tauri\target\release\lumalens.exe"
Write-Host "Installers: src-tauri\target\release\bundle\nsis\ and bundle\msi\"
