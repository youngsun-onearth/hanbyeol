$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $projectRoot
try {
    & node (Join-Path $projectRoot 'tmp/prepare-bath-qa.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Preview asset preparation failed.' }
    $profilePath = (Get-Content -LiteralPath (Join-Path $projectRoot 'tmp/bath-preview/browser-profile-path.txt') -Raw).Trim()
    $previewUrl = ([uri](Join-Path $projectRoot 'tmp/bath-preview/index.html')).AbsoluteUri
    $edgePath = Join-Path ${env:ProgramFiles(x86)} 'Microsoft/Edge/Application/msedge.exe'
    if (-not (Test-Path -LiteralPath $edgePath)) { throw 'Microsoft Edge was not found.' }
    # The profile is created by mkdtemp under the OS temp directory, outside the watched project.
    Start-Process -FilePath $edgePath -WindowStyle Hidden -ArgumentList @(
        "--user-data-dir=`"$profilePath`"", '--no-first-run', $previewUrl
    )
} finally {
    Pop-Location
}
