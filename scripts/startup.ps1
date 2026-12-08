param(
    [string]$ProjectRoot = "C:\streetlight-fault-system",
    [switch]$NoBrowser
)

$ErrorActionPreference = "Continue"

$pgsqlBin = Join-Path $ProjectRoot ".tools\pgsql\bin"
$pgsqlData = Join-Path $ProjectRoot ".tools\data"
$pidDir = Join-Path $ProjectRoot ".tools\pids"
$pgCtlExe = Join-Path $pgsqlBin "pg_ctl.exe"
$pgIsReadyExe = Join-Path $pgsqlBin "pg_isready.exe"
$pgLogFile = Join-Path $pgsqlData "server.log"

New-Item -ItemType Directory -Path $pidDir -Force | Out-Null

# 1. Verify PostgreSQL tool installation
if (-not (Test-Path $pgCtlExe)) {
    Write-Host "[ERROR] PostgreSQL pg_ctl binary not found at: $pgCtlExe" -ForegroundColor Red
    exit 1
}

# 2. Check and start PostgreSQL
Write-Host "[1/4] Checking PostgreSQL database service..." -ForegroundColor Cyan
$pgReady = $false
try {
    & $pgIsReadyExe -h 127.0.0.1 -p 5432 -U postgres *>$null
    if ($LASTEXITCODE -eq 0) { $pgReady = $true }
} catch {
    $pgReady = $false
}

if ($pgReady) {
    Write-Host "      PostgreSQL is already running and accepting connections on port 5432." -ForegroundColor Green
} else {
    Write-Host "      Starting PostgreSQL database engine via pg_ctl..." -ForegroundColor Yellow
    $pidFile = Join-Path $pgsqlData "postmaster.pid"
    if (Test-Path $pidFile) {
        $firstLine = Get-Content $pidFile -TotalCount 1 -ErrorAction SilentlyContinue
        $existingPid = 0
        if ([int]::TryParse($firstLine, [ref]$existingPid) -and $existingPid -gt 0) {
            $proc = Get-Process -Id $existingPid -ErrorAction SilentlyContinue
            if ($proc -and $proc.ProcessName -match 'postgres') {
                Write-Host "      PostgreSQL process PID $existingPid is starting up; waiting for readiness..." -ForegroundColor Yellow
            } else {
                Write-Host "      Confirmed PID $existingPid is inactive; removing stale postmaster.pid..." -ForegroundColor Gray
                Remove-Item -Force $pidFile -ErrorAction SilentlyContinue
            }
        }
    }

    & $pgCtlExe -D "$pgsqlData" -l "$pgLogFile" -t 60 -w start
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERROR] pg_ctl failed to start PostgreSQL. Check $pgLogFile" -ForegroundColor Red
        exit 1
    }

    for ($i = 1; $i -le 15; $i++) {
        & $pgIsReadyExe -h 127.0.0.1 -p 5432 -U postgres *>$null
        if ($LASTEXITCODE -eq 0) {
            $pgReady = $true
            break
        }
        Start-Sleep -Seconds 1
    }

    if ($pgReady) {
        Write-Host "      PostgreSQL is ready and accepting connections on port 5432." -ForegroundColor Green
    } else {
        Write-Host "[ERROR] PostgreSQL failed readiness check within timeout." -ForegroundColor Red
        exit 1
    }
}

# 2.5 Check and start Local Python AI Service (Port 8001, non-blocking fallback)
Write-Host "[2/5] Checking Local Python AI Service (Port 8001)..." -ForegroundColor Cyan
$aiRunning = $false
try {
    $aiHealth = Invoke-RestMethod -Uri "http://127.0.0.1:8001/health" -TimeoutSec 2 -ErrorAction Stop
    if ($aiHealth.status -eq "ok") { $aiRunning = $true }
} catch {}

if ($aiRunning) {
    Write-Host "      Python AI Service is already running on http://127.0.0.1:8001." -ForegroundColor Green
} else {
    $aiDir = Join-Path $ProjectRoot "apps\ai-service"
    $aiPy = Join-Path $aiDir ".venv\Scripts\python.exe"
    if (Test-Path $aiPy) {
        Write-Host "      Starting Local Python AI Service (ONNX/OpenCV on 127.0.0.1:8001)..." -ForegroundColor Yellow
        $psiAi = New-Object System.Diagnostics.ProcessStartInfo
        $psiAi.FileName = "cmd.exe"
        $psiAi.Arguments = "/c cd /d `"$aiDir`" && `"$aiPy`" -m uvicorn app.main:app --host 127.0.0.1 --port 8001"
        $psiAi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Minimized
        $psiAi.UseShellExecute = $true
        $startedAi = [System.Diagnostics.Process]::Start($psiAi)
        if ($startedAi) {
            Set-Content -Path (Join-Path $pidDir "ai.pid") -Value $startedAi.Id
        }

        for ($i = 1; $i -le 15; $i++) {
            Start-Sleep -Seconds 1
            try {
                $ah = Invoke-RestMethod -Uri "http://127.0.0.1:8001/health" -TimeoutSec 2 -ErrorAction Stop
                if ($ah.status -eq "ok") {
                    $aiRunning = $true
                    $listen8001 = Get-NetTCPConnection -LocalPort 8001 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty OwningProcess
                    if ($listen8001) {
                        Set-Content -Path (Join-Path $pidDir "ai_port.pid") -Value $listen8001
                    }
                    break
                }
            } catch {}
        }

        if ($aiRunning) {
            Write-Host "      Local Python AI Service is ready (models_loaded=$($ah.models_loaded))." -ForegroundColor Green
        } else {
            Write-Host "      [WARNING] Python AI Service did not start cleanly; Express API will fall back to Manual Review mode." -ForegroundColor Yellow
        }
    } else {
        Write-Host "      [WARNING] Python AI venv not found at $aiPy; running in Manual Review fallback mode." -ForegroundColor Yellow
    }
}

# 3. Check and start Express Backend API
Write-Host "[3/5] Checking Express Backend API (Port 5000)..." -ForegroundColor Cyan
$apiRunning = $false
try {
    $res = Invoke-RestMethod -Uri "http://localhost:5000/api/v1/health" -TimeoutSec 2 -ErrorAction Stop
    if ($res.data.services.database.status -eq "connected") {
        $apiRunning = $true
    }
} catch {}

if ($apiRunning) {
    Write-Host "      Backend API is already running and connected to database (port 5000)." -ForegroundColor Green
} else {
    Write-Host "      Starting Express Backend API..." -ForegroundColor Yellow
    $apiDir = Join-Path $ProjectRoot "apps\api"

    $psiApi = New-Object System.Diagnostics.ProcessStartInfo
    $psiApi.FileName = "cmd.exe"
    $psiApi.Arguments = "/c cd /d `"$apiDir`" && set AI_PROVIDER_MODE=REAL_LOCAL&& set AI_SERVICE_URL=http://127.0.0.1:8001&& npm run dev"
    $psiApi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Minimized
    $psiApi.UseShellExecute = $true
    $startedApi = [System.Diagnostics.Process]::Start($psiApi)
    if ($startedApi) {
        Set-Content -Path (Join-Path $pidDir "api.pid") -Value $startedApi.Id
    }

    for ($i = 1; $i -le 25; $i++) {
        Start-Sleep -Seconds 1
        try {
            $health = Invoke-RestMethod -Uri "http://localhost:5000/api/v1/health" -TimeoutSec 2 -ErrorAction Stop
            if ($health.data.services.database.status -eq "connected") {
                $apiRunning = $true
                $listen5000 = Get-NetTCPConnection -LocalPort 5000 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty OwningProcess
                if ($listen5000) {
                    Set-Content -Path (Join-Path $pidDir "api_port.pid") -Value $listen5000
                }
                break
            }
        } catch {}
    }

    if ($apiRunning) {
        Write-Host "      Backend API is healthy and connected to PostgreSQL (port 5000)." -ForegroundColor Green
    } else {
        Write-Host "[ERROR] Backend API did not become healthy within 25 seconds." -ForegroundColor Red
        exit 1
    }
}

# 4. Check and start Vite Web Frontend
Write-Host "[4/5] Checking Vite Frontend (Port 5173)..." -ForegroundColor Cyan
$webRunning = $false
try {
    $res = Invoke-WebRequest -Uri "http://localhost:5173" -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
    if ($res.StatusCode -eq 200) {
        $webRunning = $true
    }
} catch {}

if ($webRunning) {
    Write-Host "      Vite Frontend is already running on http://localhost:5173." -ForegroundColor Green
} else {
    Write-Host "      Starting Vite Frontend Dev Server..." -ForegroundColor Yellow
    $webDir = Join-Path $ProjectRoot "apps\web"

    $psiWeb = New-Object System.Diagnostics.ProcessStartInfo
    $psiWeb.FileName = "cmd.exe"
    $psiWeb.Arguments = "/c cd /d `"$webDir`" && npm run dev"
    $psiWeb.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Minimized
    $psiWeb.UseShellExecute = $true
    $startedWeb = [System.Diagnostics.Process]::Start($psiWeb)
    if ($startedWeb) {
        Set-Content -Path (Join-Path $pidDir "web.pid") -Value $startedWeb.Id
    }

    for ($i = 1; $i -le 20; $i++) {
        Start-Sleep -Seconds 1
        try {
            $checkWeb = Invoke-WebRequest -Uri "http://localhost:5173" -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
            if ($checkWeb.StatusCode -eq 200) {
                $webRunning = $true
                $listen5173 = Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty OwningProcess
                if ($listen5173) {
                    Set-Content -Path (Join-Path $pidDir "web_port.pid") -Value $listen5173
                }
                break
            }
        } catch {}
    }

    if ($webRunning) {
        Write-Host "      Frontend is live and serving requests on http://localhost:5173." -ForegroundColor Green
    } else {
        Write-Host "[ERROR] Frontend failed to respond within 20 seconds." -ForegroundColor Red
        exit 1
    }
}

# 5. Launch Browser
if (-not $NoBrowser) {
    Write-Host "[5/5] Launching Streetlight Care in your default browser..." -ForegroundColor Cyan
    Start-Process "http://localhost:5173"
} else {
    Write-Host "[5/5] Skipping browser launch (-NoBrowser)." -ForegroundColor Gray
}

Write-Host ""
Write-Host "======================================================================" -ForegroundColor Green
Write-Host "   STREETLIGHT CARE IS READY!" -ForegroundColor Green
Write-Host "======================================================================" -ForegroundColor Green
Write-Host "  * Web Application:  http://localhost:5173"
Write-Host "  * Backend API:      http://localhost:5000"
Write-Host "  * API Health:       http://localhost:5000/api/v1/health"
Write-Host "  * Python AI Engine: http://127.0.0.1:8001/health"
Write-Host "  * PostgreSQL:       127.0.0.1:5432"
Write-Host ""
Write-Host "  To stop all services gracefully, run: STOP-STREETLIGHT-CARE.bat" -ForegroundColor Yellow
Write-Host "======================================================================" -ForegroundColor Green
