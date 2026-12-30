# Run after building a clean, versioned release and its complete ZIP.
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$version=(Get-Content -Raw -Encoding utf8 package.json | ConvertFrom-Json).version
if($version -notmatch '^\d+\.\d+\.\d+$'){throw 'Invalid version'}
$name="静雅棋境-$version"
$dir="release/$name"
$base="$dir-"
$full=$base+'Windows-x64.zip'
$engine=$base+'Stockfish19.zip'
$model=$base+'识别资源.zip'
$src=$base+'源码.zip'
$manifest=$base+'SHA256.txt'
if(!(Test-Path -LiteralPath $full)){throw 'Build and verify the complete ZIP first'}
foreach($file in @($engine,$model,$src,$manifest)){
 if(Test-Path -LiteralPath $file){throw "Already exists $file"}
}
$program=Get-Content -Raw -Encoding utf8 -LiteralPath "$dir/resources/app/package.json"|ConvertFrom-Json
if($program.version -ne $version){throw 'Version mismatch'}
foreach($item in @('engine/stockfish-windows-x86-64-universal.exe','engine/Copying.txt','engine/src','model/board.json')){
 if(!(Test-Path -LiteralPath "$dir/$item")){throw "Missing $item"}
}
tar.exe -a -cf $engine -C $dir engine
if($LASTEXITCODE){throw 'Engine zip failed'}
tar.exe -a -cf $model -C $dir model
if($LASTEXITCODE){throw 'Model zip failed'}
tar.exe -a -cf $src --exclude "docs/夜间交接.md" src docs examples test openings model README.md 使用说明.md LICENSE prepare.ps1 pack-extras.ps1 make-bank.mjs build.mjs build-model.mjs main.cjs preload.cjs storage.cjs bank.cjs bank-db.cjs bank-ipc.cjs care.cjs print.cjs tactics.cjs engine.cjs package.json package-lock.json .gitignore
if($LASTEXITCODE){throw 'Source zip failed'}
$hashes=foreach($archive in @($full,$engine,$model,$src)){
 $items=tar.exe -tf $archive
 if($LASTEXITCODE -or !$items -or ($items -match '(^|/)(本地数据|棋谱库|夜间交接\.md|\.build|node_modules|\.git|\.\.)(/|$)')){throw "Unexpected content $archive"}
 $digest=(Get-FileHash -Algorithm SHA256 -LiteralPath $archive).Hash
 "$digest  $(Split-Path -Leaf $archive)"
}
$hashes|Set-Content -LiteralPath $manifest -Encoding utf8
$hashes
