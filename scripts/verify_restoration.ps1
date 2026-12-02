$pgBin = "C:\streetlight-fault-system\.tools\pgsql\bin"
$psql = Join-Path $pgBin "psql.exe"
$createdb = Join-Path $pgBin "createdb.exe"
$dropdb = Join-Path $pgBin "dropdb.exe"
$pgRestore = Join-Path $pgBin "pg_restore.exe"

$backupFile = (Get-ChildItem -Path "C:\streetlight-fault-system\.tools\backups\phase4_final\*.dump" | Sort-Object LastWriteTime -Descending | Select-Object -First 1).FullName
$tempDb = "streetlight_care_restore_test"

Write-Host "1. Dropping existing temp db if any..."
& $dropdb -h localhost -p 5432 -U postgres --if-exists $tempDb *>$null

Write-Host "2. Creating temporary restoration database $tempDb..."
& $createdb -h localhost -p 5432 -U postgres $tempDb

Write-Host "3. Restoring custom archive $backupFile into $tempDb..."
& $pgRestore -h localhost -p 5432 -U postgres -d $tempDb -v $backupFile *>$null

Write-Host "`n4. Comparing record counts between source and restored database:"
$tables = @("users", "streetlights", "reports", "technicians", "work_orders", "audit_logs", "notifications")

foreach ($t in $tables) {
    $srcCount = (& $psql -h localhost -p 5432 -U postgres -d streetlight_care -t -A -c "SELECT COUNT(*) FROM $t").Trim()
    $dstCount = (& $psql -h localhost -p 5432 -U postgres -d $tempDb -t -A -c "SELECT COUNT(*) FROM $t").Trim()
    Write-Host "   Table $t : Source = $srcCount | Restored = $dstCount"
    if ($srcCount -ne $dstCount) {
        Write-Host "   [FAIL] Count mismatch in $t" -ForegroundColor Red
        exit 1
    }
}

Write-Host "`n5. Cleaning up temporary restoration database $tempDb..."
& $dropdb -h localhost -p 5432 -U postgres $tempDb

Write-Host "RESTORATION_VERIFICATION: SUCCESS"
