# sync-testserver.ps1
# Spiegelt das Repo in den lokalen All-Inkl-Testserver (nur Unterordner spiele-test).
# Testdaten (data\) im Ziel bleiben erhalten; data wird nur angelegt, falls sie fehlt.
# Aufruf: powershell -ExecutionPolicy Bypass -File tools\sync-testserver.ps1 [-Target <Pfad>]

param(
    [string]$Target = 'C:\allinkl-testserver\www\htdocs\w0000001\spiele-test'
)

$source = Split-Path -Parent $PSScriptRoot

# Sicherheitsnetz: /MIR loescht im Ziel - nur den vorgesehenen Ordner zulassen
if ($Target -notmatch '\\spiele-test\\?$') {
    Write-Host "Abbruch: Ziel muss auf \spiele-test enden (war: $Target)" -ForegroundColor Red
    exit 1
}
if (-not (Test-Path (Split-Path -Parent $Target))) {
    Write-Host "Abbruch: Webroot nicht gefunden: $(Split-Path -Parent $Target)" -ForegroundColor Red
    exit 1
}
if (-not (Test-Path $Target)) { New-Item -ItemType Directory -Path $Target | Out-Null }

# /XD mit vollem Pfad bzw. Namen: Quell-data (Root und Unterordner) wird nicht kopiert,
# und im Ziel nicht geloescht (excluded Verzeichnisse werden bei /MIR nicht entfernt).
robocopy $source $Target /MIR /NFL /NDL /NJH /NP /R:1 /W:1 `
    /XD '.git' '.claude' 'backups' 'dist' 'tests' 'tools' 'data' 'node_modules'
$rc = $LASTEXITCODE

$dataDir = Join-Path $Target 'data'
if (-not (Test-Path $dataDir)) {
    New-Item -ItemType Directory -Path $dataDir | Out-Null
    Write-Host 'data\ im Ziel neu angelegt (leer).' -ForegroundColor Yellow
}

# robocopy: Exit-Codes 0-7 = Erfolg, >=8 = Fehler
if ($rc -ge 8) { Write-Host "robocopy-Fehler (Code $rc)" -ForegroundColor Red; exit $rc }
Write-Host "Sync fertig (robocopy-Code $rc) -> $Target" -ForegroundColor Green
exit 0
