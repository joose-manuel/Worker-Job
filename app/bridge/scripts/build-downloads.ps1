$ErrorActionPreference = 'Stop'

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path
$bridgeDir = Join-Path $repoRoot 'app\bridge'
$outDir = Join-Path $repoRoot 'app\front\public\downloads'
$stageDir = Join-Path $bridgeDir '.stage'

New-Item -ItemType Directory -Force -Path $outDir | Out-Null
if (Test-Path $stageDir) { Remove-Item -Recurse -Force $stageDir }
New-Item -ItemType Directory -Force -Path $stageDir | Out-Null

Push-Location $bridgeDir
try {
    $env:CGO_ENABLED = '0'

    Write-Host '==> Compilando Windows (amd64) con ventana nativa sin consola...'
    $env:GOOS = 'windows'
    $env:GOARCH = 'amd64'
    go build -trimpath -ldflags='-s -w -H=windowsgui' -o (Join-Path $outDir 'nexo-puente.exe') ./cmd/bridge
    if ($LASTEXITCODE -ne 0) { throw 'Falló compilación Windows' }

    $macLauncher = @'
#!/bin/bash
cd "$(dirname "$0")"
chmod +x ./nexo-puente
./nexo-puente
'@

    foreach ($arch in @('arm64', 'amd64')) {
        Write-Host "==> Compilando macOS ($arch)..."
        $env:GOOS = 'darwin'
        $env:GOARCH = $arch
        $pkgDir = Join-Path $stageDir "nexo-puente-macos-$arch"
        New-Item -ItemType Directory -Force -Path $pkgDir | Out-Null

        go build -trimpath -ldflags='-s -w' -o (Join-Path $pkgDir 'nexo-puente') ./cmd/bridge
        if ($LASTEXITCODE -ne 0) { throw "Falló compilación macOS $arch" }

        $launcherPath = Join-Path $pkgDir 'Iniciar-Nexo-Puente.command'
        [System.IO.File]::WriteAllText($launcherPath, ($macLauncher -replace "`r`n", "`n"), (New-Object System.Text.UTF8Encoding($false)))

        $tarPath = Join-Path $outDir "nexo-puente-macos-$arch.tar.gz"
        if (Test-Path $tarPath) { Remove-Item -Force $tarPath }
        tar -czf $tarPath -C $stageDir "nexo-puente-macos-$arch"
        if ($LASTEXITCODE -ne 0) { throw "Falló empaquetado macOS $arch" }
    }

    Write-Host '==> Binarios generados en app/front/public/downloads:'
    Get-ChildItem $outDir | Format-Table Name, @{Name='MB';Expression={[math]::Round($_.Length/1MB,2)}}
}
finally {
    Remove-Item Env:GOOS -ErrorAction SilentlyContinue
    Remove-Item Env:GOARCH -ErrorAction SilentlyContinue
    Remove-Item Env:CGO_ENABLED -ErrorAction SilentlyContinue
    if (Test-Path $stageDir) { Remove-Item -Recurse -Force $stageDir }
    Pop-Location
}
