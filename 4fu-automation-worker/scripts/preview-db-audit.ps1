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

  $commands = @(
    "SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name;",
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'd1_migrations';",
    "SELECT * FROM d1_migrations ORDER BY id;",
    "PRAGMA table_info(source_registry);",
    "PRAGMA table_info(discovered_items);",
    "PRAGMA table_info(approvals);",
    "PRAGMA table_info(ai_content_drafts);",
    "PRAGMA table_info(scheduled_posts);",
    "PRAGMA table_info(automation_runs);",
    "PRAGMA table_info(activity_logs);",
    "PRAGMA table_info(platform_connections);",
    "PRAGMA table_info(automation_jobs);",
    "PRAGMA table_info(automation_locks);",
    "PRAGMA table_info(source_poll_state);"
  )

  foreach ($command in $commands) {
    Write-Host ""
    Write-Host ">>> $command"
    npx wrangler d1 execute 4fu-automation-pr6-preview-db --env previews --remote --command $command
    if ($LASTEXITCODE -ne 0) {
      throw "Wrangler D1 read-only query failed with exit code $LASTEXITCODE."
    }
  }

  Write-Host ""
  Write-Host "AUDIT COMPLETE. Compare the actual columns and migration history with migrations/0001_initial.sql and 0002_runtime_schema_alignment.sql."
  Write-Host "Do not apply 0002 unless the Preview DB is confirmed to match the original 0001 bootstrap schema."
}
finally {
  Set-Location $previousLocation
}
