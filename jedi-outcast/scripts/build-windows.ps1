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

if (-not (Test-Path (Join-Path $engine 'CMakeLists.txt'))) {
  git -C (Split-Path -Parent $root) submodule update --init jedi-outcast/openjk
  if ($LASTEXITCODE -ne 0) { throw 'Could not download the OpenJK engine source (git submodule).' }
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
