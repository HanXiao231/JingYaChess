$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$expected = '995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3'
New-Item -ItemType Directory -Path .build/electron -Force | Out-Null
if (!(Test-Path .build/electron.zip)){
    curl.exe --fail --location --retry 2 --output .build/electron.zip 'https://github.com/electron/electron/releases/download/v45.8.2/electron-v45.8.2-win32-x64.zip'
    if ($LASTEXITCODE) { throw 'Electron download failed' }
}
if ((Get-FileHash -LiteralPath .build/electron.zip -Algorithm SHA256).Hash -ne $expected) { throw 'Electron zip hash mismatch' }
tar.exe -xf .build/electron.zip -C .build/electron
if ($LASTEXITCODE) { throw 'Extraction failed' }
