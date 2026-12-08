# The de-identification comparison, end to end, in one go:
#   1. corpus + world facts into Aura          (node scripts/deid-ingest.mjs)      ~3 min, skipped with -SkipIngest
#   2. Neo4j's own GraphRAG library as a sidecar (.venv-graphrag\Scripts\python demo/deid/graphrag_service.py)  started in a new window, left running
#   3. the six setups, three runs each          (node scripts/deid-compare.mjs --stock --runs 3)   ~15 min on Haiku
#   4. the report page for that run, opened in the browser
#
#   .\scripts\deid-run-all.ps1              everything
#   .\scripts\deid-run-all.ps1 -SkipIngest  Aura already has the corpus
#   .\scripts\deid-run-all.ps1 -Runs 1      quicker
param([switch]$SkipIngest, [int]$Runs = 3, [string]$Model = "claude-haiku-5-5", [string]$Effort = "high")
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

if (-not $SkipIngest) {
  Write-Host "`n== 1. Ingesting the corpus and the world into Aura" -ForegroundColor Cyan
  node scripts/deid-ingest.mjs
  if ($LASTEXITCODE -ne 0) { throw "ingest failed" }
}

Write-Host "`n== 2. Starting neo4j-graphrag (Python sidecar) in its own window" -ForegroundColor Cyan
# its own virtual environment under the repo, so nothing in the system Python is touched
$venv = Join-Path (Get-Location) ".venv-graphrag"
$py = Join-Path $venv "Scripts\python.exe"
if (-not (Test-Path $py)) { Write-Host "   creating $venv"; cmd /c "python -m venv `"$venv`""; if ($LASTEXITCODE -ne 0) { throw "could not create the virtual environment" } }
$prev = $ErrorActionPreference; $ErrorActionPreference = "Continue"
cmd /c "`"$py`" -c ""import neo4j_graphrag, sentence_transformers, anthropic"" >nul 2>&1"
$have = ($LASTEXITCODE -eq 0); $ErrorActionPreference = $prev
if (-not $have) { Write-Host "   installing neo4j-graphrag sentence-transformers anthropic into the venv (a few minutes; torch is large)..."; cmd /c "`"$py`" -m pip install --quiet --disable-pip-version-check neo4j-graphrag sentence-transformers anthropic"; if ($LASTEXITCODE -ne 0) { throw "pip install failed" } }
$env:DEID_EFFORT = $Effort
$svc = Start-Process -FilePath $py -ArgumentList "demo/deid/graphrag_service.py" -WorkingDirectory (Get-Location) -PassThru -WindowStyle Normal
$up = $false
for ($i = 0; $i -lt 90 -and -not $up; $i++) { Start-Sleep -Seconds 2; try { $h = Invoke-RestMethod -Uri "http://127.0.0.1:4950/health" -TimeoutSec 2; if ($h.ok) { $up = $true } } catch {} }
if (-not $up) { throw "the neo4j-graphrag service did not come up on :4950 - look at its window" }
Write-Host "   up: $($h.library) against $($h.uri), model $($h.model)"

Write-Host "`n== 3. Six setups x $Runs run(s) on $Model, effort $Effort" -ForegroundColor Cyan
node scripts/deid-compare.mjs --stock --runs $Runs --model $Model --effort $Effort 2>&1 | Tee-Object -Variable out
if ($LASTEXITCODE -ne 0) { throw "compare failed" }
$json = ($out | Select-String -Pattern "written (demo/deid/runs/compare-[^\s]+\.json)").Matches[0].Groups[1].Value

Write-Host "`n== 4. Report" -ForegroundColor Cyan
node scripts/deid-report.mjs $json
$html = $json -replace "\.json$", ".html"
Start-Process $html
Write-Host "`nDone. Report: $html`nThe neo4j-graphrag window is still running (pid $($svc.Id)); close it when you are finished, or leave it for the review page:  npm run deid:ui -- --stock"
