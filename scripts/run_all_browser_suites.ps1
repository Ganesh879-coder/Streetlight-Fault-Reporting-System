param(
    [string]$ProjectRoot = "C:\streetlight-fault-system"
)

$ErrorActionPreference = "Continue"

$pgsqlBin = Join-Path $ProjectRoot ".tools\pgsql\bin"
$pgsqlData = Join-Path $ProjectRoot ".tools\data"
$pgCtlExe = Join-Path $pgsqlBin "pg_ctl.exe"
$pgIsReadyExe = Join-Path $pgsqlBin "pg_isready.exe"
$createdbExe = Join-Path $pgsqlBin "createdb.exe"
$dropdbExe = Join-Path $pgsqlBin "dropdb.exe"

$browserDb = "streetlight_care_browser_test"
$browserStorage = Join-Path $ProjectRoot ".tools\browser_test_storage\private"
$startedPostgresHere = $false
$aiProc = $null
$apiProc = $null
$webProc = $null

Set-Location $ProjectRoot

Write-Output "=== 1. Ensuring PostgreSQL is Available for Isolated Browser Tests ==="
& $pgIsReadyExe -h 127.0.0.1 -p 5432 -U postgres *>$null
if ($LASTEXITCODE -ne 0) {
    & $pgCtlExe -D "$pgsqlData" -l "$pgsqlData\server.log" -t 30 -w start
    if ($LASTEXITCODE -ne 0) {
        Write-Output "FATAL: Unable to start PostgreSQL."
        exit 1
    }
    $startedPostgresHere = $true
}

Write-Output "=== 2. Provisioning Isolated Browser Database ($browserDb) & Storage ==="
& $dropdbExe -h 127.0.0.1 -p 5432 -U postgres --if-exists $browserDb *>$null
& $createdbExe -h 127.0.0.1 -p 5432 -U postgres $browserDb
if ($LASTEXITCODE -ne 0) {
    Write-Output "FATAL: Unable to create isolated browser test DB $browserDb."
    exit 1
}
New-Item -ItemType Directory -Path $browserStorage -Force | Out-Null

$origEnv = @{
    DB_HOST        = $env:DB_HOST
    DB_PORT        = $env:DB_PORT
    DB_NAME        = $env:DB_NAME
    DB_USER        = $env:DB_USER
    DB_PASSWORD    = $env:DB_PASSWORD
    DATABASE_URL   = $env:DATABASE_URL
    STORAGE_DIR    = $env:STORAGE_DIR
    ADMIN_EMAIL    = $env:ADMIN_EMAIL
    ADMIN_PASSWORD = $env:ADMIN_PASSWORD
    ADMIN_NAME     = $env:ADMIN_NAME
    AI_PROVIDER_MODE = $env:AI_PROVIDER_MODE
    AI_SERVICE_URL   = $env:AI_SERVICE_URL
}

$env:DB_HOST = "127.0.0.1"
$env:DB_PORT = "5432"
$env:DB_NAME = $browserDb
$env:DB_USER = "postgres"
$env:DB_PASSWORD = "postgres"
$env:DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:5432/$browserDb"
$env:STORAGE_DIR = $browserStorage
$env:ADMIN_EMAIL = "admin.auth@macche.org"
$env:ADMIN_PASSWORD = "Password123!"
$env:ADMIN_NAME = "Test Admin User"
$env:AI_PROVIDER_MODE = "REAL_LOCAL"
$env:AI_SERVICE_URL = "http://127.0.0.1:8001"

npm --prefix apps/api run migrate
if ($LASTEXITCODE -ne 0) {
    Write-Output "FATAL: Migrations failed on $browserDb."
    exit 1
}
npm --prefix apps/api run seed:admin
if ($LASTEXITCODE -ne 0) {
    Write-Output "FATAL: Admin seed failed on $browserDb."
    exit 1
}

# Also provision isolated test admin credential expected by browser verification scripts
$seedTestAdminJs = @'
import pg from 'pg';
import bcrypt from 'bcrypt';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const hash = await bcrypt.hash('Password123!', 10);
await pool.query(
  'INSERT INTO users (email, password_hash, full_name, role, is_active) VALUES ($1, $2, $3, $4, true) ON CONFLICT (email) DO UPDATE SET password_hash = $2, role = $4, is_active = true',
  ['admin.auth@macche.org', hash, 'Test Admin User', 'ADMIN']
);
await pool.end();
'@
$seedTestAdminJs | node --input-type=module
if ($LASTEXITCODE -ne 0) {
    Write-Output "FATAL: Isolated test admin provisioning failed."
    exit 1
}

Write-Output "=== 3. Starting Isolated Local AI (8001), API (5000) & Vite (5173) ==="
$aiVenvPy = Join-Path $ProjectRoot "apps\ai-service\.venv\Scripts\python.exe"
if (Test-Path $aiVenvPy) {
    $aiProc = Start-Process -FilePath "cmd.exe" -ArgumentList "/c cd /d `"$ProjectRoot\apps\ai-service`" && `"$aiVenvPy`" -m uvicorn app.main:app --host 127.0.0.1 --port 8001" -PassThru
    for ($k = 1; $k -le 15; $k++) {
        Start-Sleep -Seconds 1
        try {
            $ah = Invoke-RestMethod -Uri "http://127.0.0.1:8001/health" -TimeoutSec 2 -ErrorAction Stop
            if ($ah.models_loaded) { break }
        } catch {}
    }
}
$apiProc = Start-Process -FilePath "cmd.exe" -ArgumentList "/c cd /d `"$ProjectRoot\apps\api`" && npm run dev" -PassThru
$webProc = Start-Process -FilePath "cmd.exe" -ArgumentList "/c cd /d `"$ProjectRoot\apps\web`" && npm run dev" -PassThru

for ($i = 1; $i -le 30; $i++) {
    Start-Sleep -Seconds 1
    try {
        $h = Invoke-RestMethod -Uri "http://localhost:5000/api/v1/health" -TimeoutSec 2 -ErrorAction Stop
        $w = Invoke-WebRequest -Uri "http://localhost:5173" -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
        if ($h.data.services.database.status -eq "connected" -and $w.StatusCode -eq 200) {
            break
        }
    }
    catch {}
}

$allPassed = $true
$suites = @(
    @{ Name = "1. Map Verification Suite (12 checks)"; Script = "scripts/test_map_verification.mjs" },
    @{ Name = "2. Resident Portal Verification Suite (8 checks)"; Script = "scripts/test_resident_portal.mjs" },
    @{ Name = "3. Registration Fix Suite (7 checks)"; Script = "scripts/test_registration_fix.mjs" },
    @{ Name = "4. Phase 4 Admin Dashboard Suite (10 checks)"; Script = "scripts/test_phase4_verification.mjs" },
    @{ Name = "5. Full End-to-End Verification Suite (5 checks)"; Script = "scripts/test_full_verification.mjs" },
    @{ Name = "6. Phase 5 Technician Portal & Inventory Suite (10 checks)"; Script = "scripts/test_phase5_technician.mjs" },
    @{ Name = "7. Phase 6 Real Local ONNX AI Verification Suite (8 checks)"; Script = "scripts/test_phase6_ai.mjs" },
    @{ Name = "8. Phase 7 Production & Multi-Viewport Suite (5 checks)"; Script = "scripts/test_phase7_production.mjs" }
)

foreach ($s in $suites) {
    Write-Output "`n=== Executing $($s.Name) ==="
    node $s.Script
    if ($LASTEXITCODE -ne 0) {
        Write-Output "[FAIL] $($s.Name) exited with code $LASTEXITCODE"
        $allPassed = $false
    }
    else {
        Write-Output "[PASS] $($s.Name) completed cleanly."
    }
}

Write-Output "`n=== 4. Cleaning Up Isolated Browser Test Environment ==="
netstat -ano | Select-String "LISTENING" | Select-String ":5000 |:5173 |:8001 " | ForEach-Object {
    $parts = ($_ -replace '^\s+', '') -split '\s+'
    $listenerPid = $parts[-1]
    if ($listenerPid -match '^\d+$' -and [int]$listenerPid -gt 0) {
        & taskkill /T /F /PID $listenerPid *>$null
    }
}
@($aiProc, $apiProc, $webProc) | Where-Object { $_ } | ForEach-Object {
    Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
}

$psqlExe = Join-Path $ProjectRoot ".tools\pgsql\bin\psql.exe"
$env:PGPASSWORD = "postgres"
& $psqlExe -h 127.0.0.1 -p 5432 -U postgres -c "DROP DATABASE IF EXISTS $browserDb WITH (FORCE);" *>$null
Remove-Item -Path (Join-Path $ProjectRoot ".tools\browser_test_storage") -Recurse -Force -ErrorAction SilentlyContinue

foreach ($k in $origEnv.Keys) {
    if ($null -eq $origEnv[$k]) { Remove-Item "Env:$k" -ErrorAction SilentlyContinue }
    else { Set-Item "Env:$k" $origEnv[$k] }
}

if ($startedPostgresHere) {
    & $pgCtlExe -D "$pgsqlData" -m fast -t 30 -w stop
}

if (-not $allPassed) {
    Write-Output "`n=== ONE OR MORE BROWSER SUITES FAILED ==="
    exit 1
}

Write-Output "`n=== ALL 8 PLAYWRIGHT BROWSER SUITES PASSED IN ISOLATION ==="
