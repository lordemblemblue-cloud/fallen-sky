# Builds the original Jedi Outcast single player (OpenJO) on Windows.
# Needs: Git, CMake 3.12+ and Visual Studio 2022 with "Desktop development with C++".
# Run from anywhere:  powershell -ExecutionPolicy Bypass -File jedi-outcast\scripts\build-windows.ps1
param(
  [ValidateSet('x64', 'Win32')] [string]$Arch = 'x64',
  [ValidateSet('Release', 'Debug')] [string]$Config = 'Release'
)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Resolve-Path (Join-Path $here '..')
$engine = Join-Path $root 'openjk'
$build = Join-Path $root "build\windows-$Arch"
$install = Join-Path $root 'dist'

# The engine source is not stored in this repository: fetch OpenJK at the pinned commit.
$commit = (Get-Content (Join-Path $root 'openjk.commit') -Raw).Trim()
if (-not (Test-Path (Join-Path $engine '.git'))) {
  git init -q $engine
  git -C $engine remote add origin https://github.com/JACoders/OpenJK.git
}
$head = git -C $engine rev-parse -q --verify HEAD 2>$null
if ($head -ne $commit) {
  git -C $engine fetch -q --depth 1 origin $commit
  if ($LASTEXITCODE -ne 0) { throw 'Could not download the OpenJK engine source.' }
  git -C $engine checkout -q --detach FETCH_HEAD
  if ($LASTEXITCODE -ne 0) { throw 'Could not check out the OpenJK engine source.' }
}

$options = @(
  "-DCMAKE_INSTALL_PREFIX=$install",
  '-DBuildMPEngine=OFF', '-DBuildMPRdVanilla=OFF', '-DBuildMPDed=OFF', '-DBuildMPGame=OFF',
  '-DBuildMPCGame=OFF', '-DBuildMPUI=OFF', '-DBuildMPRend2=OFF',
  '-DBuildSPEngine=OFF', '-DBuildSPGame=OFF', '-DBuildSPRdVanilla=OFF',
  '-DBuildJK2SPEngine=ON', '-DBuildJK2SPGame=ON', '-DBuildJK2SPRdVanilla=ON'
)
cmake -S $engine -B $build -A $Arch @options
if ($LASTEXITCODE -ne 0) { throw 'CMake configure failed' }
cmake --build $build --config $Config --parallel
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
cmake --install $build --config $Config
if ($LASTEXITCODE -ne 0) { throw 'Install step failed' }

Write-Host ''
Write-Host "Done. Copy everything inside $install\JediOutcast into your Jedi Outcast GameData folder"
Write-Host '(the folder that holds base\assets0.pk3), then run openjo_sp.x86_64.exe from there.'
