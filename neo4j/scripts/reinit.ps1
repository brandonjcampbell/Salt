# Wipe Aura and set every demo up again from nothing. THERE IS NO UNDO.
#
#   .\scripts\reinit.ps1            asks you to type the Aura instance id before it deletes anything
#   .\scripts\reinit.ps1 -SkipCorpora   keep the step list short: no re-embedding (only if you will re-ingest later)
#   .\scripts\reinit.ps1 -Resume        after a run that stopped partway: no wipe, no question; steps 4 and 5 only
#
# What it does, in order:
#   1. stops everything start.ps1 and play.ps1 opened (a running app holds its Relate chunk open)
#   2. empties Aura: every world (the room, deid, desk, airline) and the corpus graphs. Constraints and
#      indexes stay.
#   3. moves this machine's demo chunks (data\chunks\*.rl) into data\chunks\before-<when>\ : nothing is deleted here
#   4. ingests the corpora again: the HIPAA corpus (with embeddings), the desk's help centre, the airline's fare rules
#   5. opens each app's stack and publishes what it starts from (policy and world) into its world, so the
#      record is set up before anyone uses an app, and any refusal from Aura is shown here
param([switch]$SkipCorpora, [switch]$Resume)
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

$envFile = Join-Path $root ".env"
$http = (Get-Content $envFile | Where-Object { $_ -match '^\s*NEO4J_HTTP\s*=' } | Select-Object -First 1) -replace '^\s*NEO4J_HTTP\s*=\s*', ''
$id = ([Uri]$http.Trim().Trim('"')).Host.Split('.')[0]
if ($Resume) { Write-Host "Resuming: Aura is not emptied again; ingesting and setting up the worlds." } else {
Write-Host "This empties the Aura instance $id completely: the room, every review, every corpus graph." -ForegroundColor Yellow
Write-Host "There is no undo." -ForegroundColor Yellow
$typed = Read-Host "Type the instance id ($id) to go ahead"
if ($typed -ne $id) { Write-Host "Not done. Nothing was changed."; return }

Write-Host "`n1. Stopping everything that is running..."
& "$root\start.ps1" -Stop

Write-Host "`n2. Emptying Aura..."
node scripts/reset.mjs --everything
if ($LASTEXITCODE -ne 0) { throw "Aura was not emptied; stopping here." }

Write-Host "`n3. Setting this machine's demo chunks aside..."
$chunks = Join-Path $root "data\chunks"
$old = Get-ChildItem -Path $chunks -Filter *.rl -ErrorAction SilentlyContinue
if ($old) {
  $aside = Join-Path $chunks ("before-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
  New-Item -ItemType Directory -Path $aside | Out-Null
  $old | Move-Item -Destination $aside
  Write-Host "   moved $($old.Count) chunk(s) to $aside"
} else { Write-Host "   none" }
}
if ($Resume) { & "$root\start.ps1" -Stop }   # (a running app holds its Relate chunk open)

if (-not $SkipCorpora) {
  Write-Host "`n4. Ingesting the corpora again (the embedding takes a few minutes)..."
  node scripts/deid-ingest.mjs;   if ($LASTEXITCODE -ne 0) { throw "the HIPAA corpus did not go in" }
  node scripts/desk-ingest.mjs;   if ($LASTEXITCODE -ne 0) { throw "the desk's help centre did not go in" }
  node scripts/policy-ingest.mjs; if ($LASTEXITCODE -ne 0) { throw "the airline's fare rules did not go in" }
} else { Write-Host "`n4. Corpora skipped (-SkipCorpora): RAG and GraphRAG have nothing to retrieve until you ingest them." -ForegroundColor Yellow }

Write-Host "`n5. Setting up each app's world in the record..."
node scripts/stack-init.mjs
if ($LASTEXITCODE -ne 0) { Write-Host "   Something was not recorded: the line above says what Aura refused." -ForegroundColor Yellow }

Write-Host "`nDone. Start the demos with .\start.ps1"
