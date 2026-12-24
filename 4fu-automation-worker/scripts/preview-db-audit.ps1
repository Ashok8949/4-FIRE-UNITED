$ErrorActionPreference = "Stop"

# Read-only schema audit. This script never applies migrations or writes rows.
$configPath = Join-Path $PSScriptRoot "..\wrangler.jsonc"
$config = Get-Content -Raw $configPath

if ($config -notmatch '"name"\s*:\s*"4fu-preview-automation-worker"') {
  throw "Preview Worker name check failed. Refusing to continue."
}
if ($config -notmatch '"database_name"\s*:\s*"4fu-automation-pr6-preview-db"') {
  throw "Preview D1 database check failed. Refusing to continue."
}
if ($config -notmatch '"database_id"\s*:\s*"c1bd5b9c-0501-402e-bc59-78fdd0394832"') {
  throw "Preview D1 database ID check failed. Refusing to continue."
}

$previousLocation = Get-Location
try {
  Set-Location (Split-Path -Parent $PSScriptRoot)
  Write-Host "READ-ONLY AUDIT: 4fu-automation-pr6-preview-db (env previews)"
  Write-Host "No migrations will be applied and no rows will be modified."
  npx wrangler d1 execute 4fu-automation-pr6-preview-db --env previews --remote --command "SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name;"
  if ($LASTEXITCODE -ne 0) {
    throw "Wrangler D1 schema read failed with exit code $LASTEXITCODE."
  }
}
finally {
  Set-Location $previousLocation
}
