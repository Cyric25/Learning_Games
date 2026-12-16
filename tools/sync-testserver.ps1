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
# /XF .git: in einem Git-Worktree ist .git eine DATEI (Verweis auf das Haupt-Repo) - nicht kopieren.
robocopy $source $Target /MIR /NFL /NDL /NJH /NP /R:1 /W:1 `
    /XD '.git' '.claude' 'backups' 'dist' 'tests' 'tools' 'data' 'node_modules' `
    /XF '.git'
$rc = $LASTEXITCODE

# Ausgeschlossene Dateien loescht /MIR im Ziel nicht -> eine frueher kopierte .git-Datei entfernen
$gitFile = Join-Path $Target '.git'
if (Test-Path $gitFile -PathType Leaf) {
    Remove-Item -LiteralPath $gitFile -Force
    Write-Host '.git-Datei im Ziel entfernt.' -ForegroundColor Yellow
}

# NUR TESTSERVER (Repo-Datei bleibt unveraendert): Die Webroot-.htaccess des Testservers
# gehoert zu einem anderen Projekt und setzt "Content-Security-Policy ... script-src 'self'".
# Das blockiert alle Inline-Skripte und onclick-Handler der Spiele. Deshalb wird an die
# .htaccess des ZIELS ein Block angehaengt, der den Header fuer spiele-test aufhebt.
# Idempotent: Marker pruefen, nie doppelt anhaengen.
$marker = '# BEGIN sync-testserver: CSP-Override'
$htaccess = Join-Path $Target '.htaccess'
$block = @(
    '',
    $marker,
    '# NUR TESTSERVER (von tools/sync-testserver.ps1 angehaengt, nicht im Repo): CSP der',
    '# Webroot-.htaccess aufheben, sonst sind die Inline-Skripte der Spiele blockiert.',
    '<IfModule mod_headers.c>',
    '    Header always unset Content-Security-Policy',
    '</IfModule>',
    '# END sync-testserver: CSP-Override',
    ''
) -join "`r`n"
$current = ''
if (Test-Path $htaccess) { $current = [System.IO.File]::ReadAllText($htaccess) }
if ($current.Contains($marker)) {
    Write-Host 'CSP-Override in .htaccess bereits vorhanden.' -ForegroundColor Gray
} else {
    [System.IO.File]::AppendAllText($htaccess, $block, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host 'CSP-Override an .htaccess (Ziel) angehaengt.' -ForegroundColor Yellow
}

$dataDir = Join-Path $Target 'data'
if (-not (Test-Path $dataDir)) {
    New-Item -ItemType Directory -Path $dataDir | Out-Null
    Write-Host 'data\ im Ziel neu angelegt (leer).' -ForegroundColor Yellow
}

# robocopy: Exit-Codes 0-7 = Erfolg, >=8 = Fehler
if ($rc -ge 8) { Write-Host "robocopy-Fehler (Code $rc)" -ForegroundColor Red; exit $rc }
Write-Host "Sync fertig (robocopy-Code $rc) -> $Target" -ForegroundColor Green
exit 0
