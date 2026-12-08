param(
    [string]$ProjectRoot = "C:\streetlight-fault-system",
    [switch]$KeepPostgres
)

$pgsqlBin = Join-Path $ProjectRoot ".tools\pgsql\bin"
$pgsqlData = Join-Path $ProjectRoot ".tools\data"
$pidDir = Join-Path $ProjectRoot ".tools\pids"
$pgCtl = Join-Path $pgsqlBin "pg_ctl.exe"

function Stop-ProjectOwnedPortProcess {
    param(
        [int]$Port,
        [string]$ServiceLabel,
        [string[]]$PidFiles
    )

    $trackedPids = @()
    foreach ($pf in $PidFiles) {
        $fullPath = Join-Path $pidDir $pf
        if (Test-Path $fullPath) {
            $raw = (Get-Content $fullPath -TotalCount 1 -ErrorAction SilentlyContinue)
            $parsed = 0
            if ([int]::TryParse($raw, [ref]$parsed) -and $parsed -gt 0) {
                $trackedPids += $parsed
            }
        }
    }

    # First terminate tracked project wrapper/child PIDs if still active and project runtime
    foreach ($tp in ($trackedPids | Select-Object -Unique)) {
        $proc = Get-Process -Id $tp -ErrorAction SilentlyContinue
        if ($proc -and $proc.ProcessName -match '^(node|cmd|tsx|vite|python|python3|uvicorn)$') {
            & taskkill /T /F /PID $tp *>$null
        }
    }

    # Check listening port and verify ownership before stopping
    $portPids = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($p in $portPids) {
        $proc = Get-Process -Id $p -ErrorAction SilentlyContinue
        if (-not $proc) { continue }
        $isTracked = $trackedPids -contains $p
        $isProjectRuntime = $proc.ProcessName -match '^(node|cmd|python|uvicorn)$'
        if ($isTracked -or $isProjectRuntime) {
            & taskkill /T /F /PID $p *>$null
        } else {
            Write-Host "      [SKIPPED] Port $Port process PID $p ($($proc.ProcessName)) is not recognized as a Streetlight Care service." -ForegroundColor Yellow
        }
    }

    foreach ($pf in $PidFiles) {
        Remove-Item -Path (Join-Path $pidDir $pf) -Force -ErrorAction SilentlyContinue
    }
    Write-Host "      $ServiceLabel stopped." -ForegroundColor Green
}

# 1. Stop Frontend (5173)
Write-Host "[1/4] Stopping Vite Frontend (Port 5173)..." -ForegroundColor Cyan
Stop-ProjectOwnedPortProcess -Port 5173 -ServiceLabel "Frontend processes" -PidFiles @("web.pid", "web_port.pid")

# 2. Stop Backend API (5000)
Write-Host "[2/4] Stopping Express Backend API (Port 5000)..." -ForegroundColor Cyan
Stop-ProjectOwnedPortProcess -Port 5000 -ServiceLabel "Backend API processes" -PidFiles @("api.pid", "api_port.pid")

# 3. Stop Local Python AI Service (8001)
Write-Host "[3/4] Stopping Local Python AI Service (Port 8001)..." -ForegroundColor Cyan
Stop-ProjectOwnedPortProcess -Port 8001 -ServiceLabel "Python AI service processes" -PidFiles @("ai.pid", "ai_port.pid")

# 4. Gracefully Stop PostgreSQL (5432) for this cluster only
if (-not $KeepPostgres) {
    Write-Host "[4/4] Gracefully stopping PostgreSQL Database ($pgsqlData)..." -ForegroundColor Cyan
    if (Test-Path $pgCtl) {
        & $pgCtl -D "$pgsqlData" status *>$null
        if ($LASTEXITCODE -eq 0) {
            & $pgCtl -D "$pgsqlData" -m fast -t 30 -w stop
            if ($LASTEXITCODE -eq 0) {
                Write-Host "      PostgreSQL shut down gracefully via pg_ctl." -ForegroundColor Green
            } else {
                Write-Host "      [WARNING] pg_ctl stop returned non-zero exit code ($LASTEXITCODE)." -ForegroundColor Yellow
            }
        } else {
            Write-Host "      PostgreSQL is not currently running for $pgsqlData." -ForegroundColor Gray
        }
    }
}

Write-Host ""
Write-Host "======================================================================" -ForegroundColor Green
Write-Host "  STREETLIGHT CARE SERVICES SHUTDOWN COMPLETE." -ForegroundColor Green
Write-Host "======================================================================" -ForegroundColor Green
