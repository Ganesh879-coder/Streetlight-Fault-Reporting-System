param(
    [string]$ProjectRoot = "C:\streetlight-fault-system"
)

$ErrorActionPreference = "Continue"

$pgsqlBin = Join-Path $ProjectRoot ".tools\pgsql\bin"
$pgIsReadyExe = Join-Path $pgsqlBin "pg_isready.exe"
$createdbExe = Join-Path $pgsqlBin "createdb.exe"
$dropdbExe = Join-Path $pgsqlBin "dropdb.exe"
$testDb = "streetlight_care_test"
$testStorageDir = Join-Path $ProjectRoot ".tools\test_storage\private"

Write-Output "=== 1. Verifying PostgreSQL Connectivity (Port 5432) ==="
& $pgIsReadyExe -h 127.0.0.1 -p 5432 -U postgres
if ($LASTEXITCODE -ne 0) {
    Write-Output "FATAL: PostgreSQL must be running on 127.0.0.1:5432 before running tests."
    exit 1
}

Write-Output "=== 2. Provisioning Isolated Test Database ($testDb) & Storage ==="
& $dropdbExe -h 127.0.0.1 -p 5432 -U postgres --if-exists $testDb *>$null
& $createdbExe -h 127.0.0.1 -p 5432 -U postgres $testDb
if ($LASTEXITCODE -ne 0) {
    Write-Output "FATAL: Unable to create isolated test database $testDb."
    exit 1
}
New-Item -ItemType Directory -Path $testStorageDir -Force | Out-Null

$origEnv = @{
    DB_HOST      = $env:DB_HOST
    DB_PORT      = $env:DB_PORT
    DB_NAME      = $env:DB_NAME
    DB_USER      = $env:DB_USER
    DB_PASSWORD  = $env:DB_PASSWORD
    DATABASE_URL = $env:DATABASE_URL
    STORAGE_DIR  = $env:STORAGE_DIR
    NODE_ENV     = $env:NODE_ENV
}

$env:DB_HOST = "127.0.0.1"
$env:DB_PORT = "5432"
$env:DB_NAME = $testDb
$env:DB_USER = "postgres"
$env:DB_PASSWORD = "postgres"
$env:DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:5432/$testDb"
$env:STORAGE_DIR = $testStorageDir
$env:NODE_ENV = "test"

Write-Output "=== 3. Applying Migrations to Isolated Test Database ==="
Set-Location $ProjectRoot
npm --prefix apps/api run migrate
if ($LASTEXITCODE -ne 0) {
    Write-Output "FATAL: Migrations failed on $testDb."
    exit 1
}

Write-Output "=== 4. Running Backend Test Suites Suite-by-Suite against $testDb ==="
$suites = @(
    "test/app.test.ts",
    "test/auth.test.ts",
    "test/evidence.test.ts",
    "test/reports.test.ts",
    "test/admin.test.ts",
    "test/ai.test.ts",
    "test/streetlights.test.ts",
    "test/residentPortal.test.ts",
    "test/maintenanceSecurity.test.ts",
    "test/technicianPortal.test.ts",
    "test/realAiIntegration.test.ts",
    "test/phase7Production.test.ts"
)

Set-Location (Join-Path $ProjectRoot "apps\api")

$totalPass = 0
$totalFail = 0
$results = @()

foreach ($s in $suites) {
    Write-Output "--- Running $s ---"
    $output = npx tsx --test $s 2>&1
    $outputStr = $output -join "`n"

    $passMatch = [regex]::Match($outputStr, '(?m)\bpass\s+(\d+)')
    $failMatch = [regex]::Match($outputStr, '(?m)\bfail\s+(\d+)')

    $p = if ($passMatch.Success) { [int]$passMatch.Groups[1].Value } else { 0 }
    $f = if ($failMatch.Success) { [int]$failMatch.Groups[1].Value } else { 0 }

    $totalPass += $p
    $totalFail += $f
    $results += "$s : PASS $p | FAIL $f"
    Write-Output "$s -> PASS: $p, FAIL: $f"
    if ($p -eq 0 -or $f -gt 0 -or $LASTEXITCODE -ne 0) {
        Write-Output $outputStr
        if ($p -eq 0) { $totalFail += 1 }
    }
}

Write-Output "================================================="
Write-Output "BACKEND TEST SUITE SUMMARY ($testDb):"
foreach ($r in $results) {
    Write-Output "  $r"
}
Write-Output "OVERALL: PASS $totalPass | FAIL $totalFail"
Write-Output "================================================="

Set-Location $ProjectRoot
& $dropdbExe -h 127.0.0.1 -p 5432 -U postgres --if-exists $testDb *>$null
Remove-Item -Path (Join-Path $ProjectRoot ".tools\test_storage") -Recurse -Force -ErrorAction SilentlyContinue

foreach ($k in $origEnv.Keys) {
    if ($null -eq $origEnv[$k]) { Remove-Item "Env:$k" -ErrorAction SilentlyContinue }
    else { Set-Item "Env:$k" $origEnv[$k] }
}

if ($totalFail -gt 0) {
    exit 1
}
