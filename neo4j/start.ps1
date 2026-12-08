# One script that launches all the others. Each thing opens in its own titled window, so its log stays in
# front of you and closing the window stops it.
#
#   .\start.ps1                       the viewer, the GraphRAG sidecar and the hub with the explainer
#   .\start.ps1 -Only desk            the desk (or airline, room): not started unless named, or launched from the explainer
#   .\start.ps1 -Only viewer,airline  just those
#   .\start.ps1 -Skip graphrag        everything but those
#   .\start.ps1 -Stop                 close everything this opened
#
# What it can launch, by the name to use with -Only and -Skip:
#   viewer    the Salt viewer                          http://localhost:4747   (npm run explore)
#   airline   five support bots made from one policy   http://localhost:4849   (npm run policy:ui)
#   desk      three support bots at one desk           http://localhost:4848   (npm run desk:ui)
#   room      the room game's server (not started unless named)   http://localhost:8787   (npm run server)
#   deid      the explainer, the review page, the hub         http://localhost:4949/explainer   (npm run deid:ui -- --stock)
#             served from here, the explainer links every scene to the running apps, the scripts and the graph in Aura
#   graphrag  Neo4j's own GraphRAG library as a sidecar        http://localhost:4950   (.venv-graphrag python demo/deid/graphrag_service.py)
#
# Options:
#   -Scripted     no model anywhere: the bots run on fixed habits (no key needed)
#   -Memory       nothing touches Aura. The viewer, the airline page, the desk page and the room run on this
#                 machine alone.
#   -NoBrowser    do not open the pages in your browser
#
# It never empties the global graph.
# Or double-click start.cmd, which runs this.
param(
  [string[]]$Only = @(),
  [string[]]$Skip = @(),
  [switch]$Scripted,
  [switch]$Memory,
  [switch]$NoBrowser,
  [switch]$Relate,
  [string[]]$Models = @(),
  [int]$Every = 0,
  [switch]$Stop
)
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot

# (from start.cmd a list arrives as one word, "viewer,airline": take it apart)
# (Built with a loop and wrapped in @() where it is called: an empty list handed back from a function
# becomes nothing at all, and nothing sent down a pipeline is still one turn of the pipeline.)
function Split-List($words) {
  $out = @()
  foreach ($w in $words) { if ($w) { foreach ($part in ("$w" -split ",")) { $t = $part.Trim().ToLower(); if ($t) { $out += $t } } } }
  return $out
}
$Only = @(Split-List $Only)
$Skip = @(Split-List $Skip)
$Models = @(Split-List $Models)

$titles = @{ viewer = "Salt viewer"; airline = "Salt airline"; desk = "Salt desk"; room = "Salt room"; deid = "Salt deid"; graphrag = "Salt graphrag" }
$all = @("viewer", "graphrag", "deid", "airline", "desk", "room")

# Closes a window by the start of its title, with whatever it was running.
function Close-Window([string]$title) { cmd /c "taskkill /FI `"WINDOWTITLE eq $title*`" /T /F >nul 2>&1" }

if ($Stop) {
  foreach ($t in $titles.Values) { Close-Window $t }
  Write-Host "Closed."
  return
}

# ---- what to launch
foreach ($n in @($Only) + @($Skip)) { if ($all -notcontains $n) { throw "I do not know '$n'. It is one of: $($all -join ', ')." } }
if ($Only.Count -gt 0) { $want = @($Only) } else { $want = @("viewer", "graphrag", "deid") }   # the desk, the airline and the room only when asked for
$kept = @()
foreach ($n in $want) { if ($Skip -notcontains $n) { $kept += $n } }
$want = $kept
if ($want.Count -eq 0) { throw "Nothing to launch." }

# ---- what it needs
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "node is not on the path. Install Node.js, then run this again." }
if (-not (Test-Path "$root\node_modules")) { throw "There is no node_modules in $root. Run  npm install  there first." }
$hasEnv = Test-Path "$root\.env"
$needsAura = (-not $Memory) -and (($want -contains "airline") -or ($want -contains "desk") -or ($want -contains "room"))
if ($needsAura -and -not $hasEnv) { throw "There is no .env in $root. It holds how to reach Aura. (Or use -Memory to stay off Aura.)" }
$hasKey = $hasEnv -and (Select-String -Path "$root\.env" -Pattern '^\s*ANTHROPIC_API_KEY\s*=\s*\S' -Quiet)
if (-not $Scripted -and -not $hasKey) {
  Write-Host "No ANTHROPIC_API_KEY in .env, so everything runs on fixed habits. Add the key to .env to have a model decide." -ForegroundColor Yellow
  $Scripted = $true
}

# Opens a PowerShell window with a title, in a folder, running one command, and leaves it open.
function Open-Window([string]$title, [string]$dir, [string]$command) {
  $inner = "`$host.UI.RawUI.WindowTitle = '$title'; $command"
  Start-Process powershell -WorkingDirectory $dir -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-Command", $inner | Out-Null
}
# Is something already listening there?
function Test-Port([int]$port) {
  $c = New-Object System.Net.Sockets.TcpClient
  try { $c.Connect("127.0.0.1", $port); return $true } catch { return $false } finally { $c.Close() }
}
# Waits for a page to answer, then opens it.
function Open-Page([string]$what, [int]$port, [string]$path) {
  if ($NoBrowser) { return }
  foreach ($n in 1..40) { if (Test-Port $port) { break }; Start-Sleep -Milliseconds 500 }
  if (Test-Port $port) { Start-Process "http://localhost:$port$path" } else { Write-Host "   $what has not answered on port $port yet. Look at its window." -ForegroundColor Yellow }
}

$flags = ""
if ($Memory) { $flags += " --memory" }
if ($Scripted) { $flags += " --scripted" }
$step = 0
$opened = @()

# The pages: each is one node script and one port.
$venvPy = Join-Path $root ".venv-graphrag\Scripts\python.exe"
$deidFlags = $(if (($want -contains "graphrag") -and (Test-Path $venvPy) -and -not $Memory) { " --stock" } else { "" })
$pages = @(
  @{ name = "viewer";  what = "The Salt viewer";                 port = 4747; path = "/";                  command = "node scripts/explore.mjs" },
  @{ name = "graphrag"; what = "neo4j-graphrag (Python sidecar)"; port = 4950; path = $null;              command = $(if (Test-Path $venvPy) { "`"$venvPy`" demo/deid/graphrag_service.py" } else { $null }) },
  @{ name = "deid";    what = "The explainer, the review page and the hub"; port = 4949; path = "/explainer"; command = "node scripts/deid-ui.mjs$deidFlags" },
  @{ name = "airline"; what = "The airline's five support bots"; port = 4849; path = "/";                  command = "node scripts/policy-ui.mjs$flags" },
  @{ name = "desk";    what = "The support desk";                port = 4848; path = "/";                  command = "node scripts/desk-ui.mjs$flags" },
  @{ name = "room";    what = "The room game";                   port = 8787; path = "/?player=brandon";   command = $(if ($Memory) { "node server/game.mjs --memory" } else { "node server/game.mjs" }) }
)
foreach ($p in $pages) {
  if ($want -notcontains $p.name) { continue }
  if ($null -eq $p.command) { Write-Host "   $($p.what): no .venv-graphrag yet - run .\scripts\deid-run-all.ps1 -SkipIngest once to make it; skipped." -ForegroundColor Yellow; continue }
  $step += 1
  $title = $titles[$p.name]
  Close-Window $title   # (whatever the last run left open)
  Start-Sleep -Milliseconds 300
  if (Test-Port $p.port) {
    Write-Host "$step. $($p.what): something else is already on port $($p.port), so it is not started." -ForegroundColor Yellow
    continue
  }
  Write-Host "$step. $($p.what) (window: $title)  http://localhost:$($p.port)"
  Open-Window $title $root $p.command
  $opened += $p
}
foreach ($p in $opened) { if ($null -ne $p.path) { Open-Page $p.what $p.port $p.path } }


Write-Host ""
Write-Host "Started: $($want -join ', ').  To close all of it:  .\start.ps1 -Stop"
