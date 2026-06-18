param(
    [switch]$SkipInstall
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
$frontend = Join-Path $repoRoot "frontend"

Push-Location $frontend
try {
    if (!$SkipInstall) {
        npm install
    }
    npm run dev
}
finally {
    Pop-Location
}
