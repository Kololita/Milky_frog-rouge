$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
    New-Item -ItemType Directory -Force -Path output/compare | Out-Null
    foreach ($rev in '3d873bc','baac9fd','ac5ab20') {
        $archive = "output/compare/$rev.tar"
        $folder = "output/compare/$rev"
        New-Item -ItemType Directory -Force -Path $folder | Out-Null
        git archive --format=tar --output=$archive $rev public/audio/music/stonekeeper.ogg public/audio/music/stonekeeper-1.ogg public/audio/music/stonekeeper-2.ogg
        if ($LASTEXITCODE) { throw "Cannot read $rev" }
        tar.exe -xf $archive --strip-components 3 -C $folder
        if ($LASTEXITCODE) { throw "Cannot extract $archive" }
    }
    Copy-Item -LiteralPath listen.html -Destination output/listen.html
} finally { Pop-Location }
