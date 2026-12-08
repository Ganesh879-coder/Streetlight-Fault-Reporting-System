param(
    [string]$ProjectRoot = "C:\streetlight-fault-system"
)

$pgsqlBin = Join-Path $ProjectRoot ".tools\pgsql\bin"
$pgIsReady = Join-Path $pgsqlBin "pg_isready.exe"

# 1. PostgreSQL Status
Write-Host "[1] PostgreSQL Database (Port 5432):" -ForegroundColor Cyan
$pgOk = $false
try {
    & $pgIsReady -h 127.0.0.1 -p 5432 -U postgres *>$null
    if ($LASTEXITCODE -eq 0) { $pgOk = $true }
} catch {}

if ($pgOk) {
    Write-Host "    Status:   ONLINE (Accepting connections)" -ForegroundColor Green
} else {
    Write-Host "    Status:   OFFLINE (No connection on port 5432)" -ForegroundColor Red
}

# 2. Backend API Status
Write-Host "`n[2] Express Backend API (Port 5000):" -ForegroundColor Cyan
try {
    $res = Invoke-RestMethod -Uri "http://localhost:5000/api/v1/health" -TimeoutSec 3 -ErrorAction Stop
    Write-Host ("    Status:   ONLINE (" + $res.data.status + ")") -ForegroundColor Green
    Write-Host ("    Uptime:   " + $res.data.uptimeSeconds + "s")
    Write-Host ("    DB State: " + $res.data.services.database.message) -ForegroundColor Green
} catch {
    Write-Host "    Status:   OFFLINE (Endpoint unreachable)" -ForegroundColor Red
}

# 3. Frontend Web App Status
Write-Host "`n[3] Vite Frontend Application (Port 5173):" -ForegroundColor Cyan
try {
    $res = Invoke-WebRequest -Uri "http://localhost:5173" -UseBasicParsing -TimeoutSec 3 -ErrorAction Stop
    Write-Host ("    Status:   ONLINE (HTTP " + $res.StatusCode + ")") -ForegroundColor Green
    Write-Host "    Address:  http://localhost:5173"
} catch {
    Write-Host "    Status:   OFFLINE (Unreachable on port 5173)" -ForegroundColor Red
}

# 4. Local Python AI Service Status
Write-Host "`n[4] Local Python AI Service (Port 8001):" -ForegroundColor Cyan
try {
    $aiRes = Invoke-RestMethod -Uri "http://127.0.0.1:8001/health" -TimeoutSec 2 -ErrorAction Stop
    Write-Host ("    Status:   ONLINE (" + $aiRes.status + ", models_loaded=" + $aiRes.models_loaded + ", RAM=" + $aiRes.memory_rss_mb + " MB)") -ForegroundColor Green
} catch {
    Write-Host "    Status:   OFFLINE (Manual verification fallback active)" -ForegroundColor Yellow
}

# 5. Port Table
Write-Host "`n----------------------------------------------------------------------" -ForegroundColor Gray
Write-Host "Active Port Assignments:" -ForegroundColor Gray
Get-NetTCPConnection -LocalPort 5432, 5000, 5173, 8001 -State Listen -ErrorAction SilentlyContinue | Format-Table -Property LocalPort, State, OwningProcess -AutoSize

Write-Host "======================================================================" -ForegroundColor Gray
Write-Host "To start all services, run: START-STREETLIGHT-CARE.bat"
Write-Host "To stop all services,  run: STOP-STREETLIGHT-CARE.bat"
Write-Host "======================================================================" -ForegroundColor Gray
