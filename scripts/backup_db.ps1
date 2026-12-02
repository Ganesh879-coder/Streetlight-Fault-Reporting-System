$backupDir = "C:\streetlight-fault-system\.tools\backups\phase4_final"
if (-not (Test-Path $backupDir)) {
    New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
}

$ts = Get-Date -Format "yyyyMMdd_HHmmss"
$backupFile = Join-Path $backupDir "streetlight_care_phase4_complete_$ts.dump"
$evidenceArchive = Join-Path $backupDir "private_evidence_phase4_$ts.zip"
$pgDump = "C:\streetlight-fault-system\.tools\pgsql\bin\pg_dump.exe"
$pgRestore = "C:\streetlight-fault-system\.tools\pgsql\bin\pg_restore.exe"
$evidenceDir = "C:\streetlight-fault-system\storage\private"

Write-Host "Starting pg_dump custom archive..."
& $pgDump -h 127.0.0.1 -p 5432 -U postgres -d streetlight_care -F c -b -f $backupFile

if (Test-Path $backupFile) {
    $item = Get-Item $backupFile
    $size = $item.Length
    $hash = (Get-FileHash -Path $backupFile -Algorithm SHA256).Hash
    Write-Host "BACKUP_PATH: $($item.FullName)"
    Write-Host "BACKUP_BYTES: $size"
    Write-Host "BACKUP_SHA256: $hash"
    Write-Host "`nArchive Contents (table data count):"
    $list = & $pgRestore --list $backupFile
    Write-Host "Total TOC entries: $($list.Count)"
    $list | Select-String "TABLE DATA" | ForEach-Object { Write-Host "  $_" }
} else {
    Write-Host "ERROR: Backup file was not created"
    exit 1
}

Write-Host "`nBacking up private evidence files from $evidenceDir..."
if (Test-Path $evidenceDir) {
    Compress-Archive -Path "$evidenceDir\*" -DestinationPath $evidenceArchive -Force
    $evItem = Get-Item $evidenceArchive
    $evHash = (Get-FileHash -Path $evidenceArchive -Algorithm SHA256).Hash
    $evFileCount = (Get-ChildItem -File $evidenceDir).Count
    Write-Host "EVIDENCE_BACKUP_PATH: $($evItem.FullName)"
    Write-Host "EVIDENCE_FILE_COUNT: $evFileCount"
    Write-Host "EVIDENCE_BACKUP_BYTES: $($evItem.Length)"
    Write-Host "EVIDENCE_BACKUP_SHA256: $evHash"
}
