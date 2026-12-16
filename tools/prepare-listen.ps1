$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
    New-Item -ItemType Directory -Force -Path output/compare | Out-Null
    foreach ($rev in 'e3271b9','ac5ab20') {
        $archive = "output/compare/$rev.tar"
        git archive --format=tar --output=$archive $rev public/audio/music/stonekeeper.ogg public/audio/music/stonekeeper-1.ogg public/audio/music/stonekeeper-2.ogg
        if ($LASTEXITCODE) { throw "Cannot read $rev" }
        $strip = if ($rev -eq 'ac5ab20') {3} else {0}
        tar.exe -xf $archive --strip-components $strip -C output/compare
        if ($LASTEXITCODE) { throw "Cannot extract $archive" }
    }
    Copy-Item -LiteralPath listen.html -Destination output/listen.html
} finally { Pop-Location }
