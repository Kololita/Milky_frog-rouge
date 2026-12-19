$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -Raw -LiteralPath (Join-Path $root 'package.json') | ConvertFrom-Json).version
$dir = Join-Path $root "release/$version"
$portable = Join-Path $dir "Naiwa-$version-Portable-x64.zip"
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory((Join-Path $dir 'win-unpacked'), $portable,
    [System.IO.Compression.CompressionLevel]::Optimal, $false, [System.Text.Encoding]::UTF8)
node (Join-Path $PSScriptRoot 'verify_release.mjs') --portable
if ($LASTEXITCODE) { throw 'Package verification failed' }
