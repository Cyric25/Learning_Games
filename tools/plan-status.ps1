# plan-status.ps1 – liest die Statustabelle (Abschnitt 8) und die
# Phasenübersicht (Abschnitt 6) aus einem PLAN-*.md und schreibt sie als
# JSON für das Fortschritts-Dashboard (Artefakt „Fortschritt
# Spielverwaltung-Kern"). Lokales Werkzeug, nicht im Deploy-ZIP (.ps1).
#
#   powershell -ExecutionPolicy Bypass -File tools/plan-status.ps1
#   powershell -ExecutionPolicy Bypass -File tools/plan-status.ps1 -Plan PLAN-spielverwaltung.md -Out <pfad>.json
param(
  [string]$Plan = (Join-Path $PSScriptRoot '..\PLAN-spielverwaltung.md'),
  [string]$Out  = (Join-Path $env:TEMP 'plan-status.json')
)

$lines = [IO.File]::ReadAllLines((Resolve-Path $Plan), [Text.Encoding]::UTF8)

function Get-Cells([string]$line) {
  $t = $line.Trim()
  if (-not $t.StartsWith('|')) { return $null }
  return ($t.Trim('|') -split '\|') | ForEach-Object { $_.Trim() }
}

# Phasentitel aus Abschnitt 6
$phaseTitles = @{}
$section = ''
foreach ($l in $lines) {
  if ($l -match '^## (\d+)\.') { $section = $Matches[1]; continue }
  if ($section -eq '6') {
    $c = Get-Cells $l
    if ($c -and $c[0] -match '^\d+$') { $phaseTitles[[int]$c[0]] = $c[1] }
  }
}

# Symbole als Zeichencodes (PowerShell 5.1 liest BOM-loses UTF-8 als ANSI)
$statusMap = @{ [string][char]0x2610 = 'offen'; [string][char]0x25D0 = 'in Arbeit'; [string][char]0x2611 = 'erledigt'; [string][char]0x2717 = 'blockiert' }
$rows = New-Object System.Collections.ArrayList
$section = ''
$order = 0
foreach ($l in $lines) {
  if ($l -match '^## (\d+)\.') { $section = $Matches[1]; continue }
  if ($section -ne '8') { continue }
  $c = Get-Cells $l
  if (-not $c -or $c[0] -notmatch '^AP-(\d+)\.(\S+)$') { continue }
  $phase = [int]$Matches[1]; $nr = $Matches[2]
  $sym = $c[3].Substring(0, [Math]::Min(1, $c[3].Length))
  $status = $statusMap[$sym]; if (-not $status) { $status = 'offen' }
  $art = if ($nr -eq 'rev') { 'Review' } elseif ($nr -eq 'doc') { 'Doku' } elseif ($nr -like 'fix*') { 'Korrektur' } else { 'Umsetzung' }
  $order++
  [void]$rows.Add([ordered]@{
    ap = $c[0]; reihenfolge = $order; phase = $phase
    phaseTitel = ("Phase $phase " + [char]0x2013 + " " + $phaseTitles[$phase])
    titel = ($c[1] -replace '`', ''); modell = $c[2]; status = $status; art = $art
    abhaengig = $c[4]; notiz = $c[5]
  })
}

$doc = [ordered]@{
  rows = $rows
  meta = @(
    [ordered]@{ label = 'Quelle'; value = (Split-Path $Plan -Leaf) + ', Abschnitt 8 (Status) und 6 (Phasen)' },
    [ordered]@{ label = 'Erzeugt'; value = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ') }
  )
}
$json = $doc | ConvertTo-Json -Depth 6
[IO.File]::WriteAllText($Out, $json, (New-Object Text.UTF8Encoding($false)))
Write-Output ("{0} APs -> {1}" -f $rows.Count, $Out)
