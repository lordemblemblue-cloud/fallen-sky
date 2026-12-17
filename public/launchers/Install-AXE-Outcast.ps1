# Native local-game migration and launcher. Review before running.
# No download, extraction of game assets, upload, executable patching, elevation
# or execution-policy changes. The browser cannot supply a path or argument.
[CmdletBinding()]
param(
    [ValidateSet('Install','RegisterExisting','Validate','CopyOnly','Launch','Multiplayer','Uninstall')]
    [string] $Action = 'Install',
    [string] $Source,
    [string] $Destination,
    [string] $ExpectedManifest
)
$ErrorActionPreference = 'Stop'
$homeDir = Join-Path $env:LOCALAPPDATA 'AtomXEve\LocalGames'
$gamesDir = Join-Path $env:LOCALAPPDATA 'AtomXEve\Games'
$defaultDestination = Join-Path $gamesDir 'JediOutcast'
$installed = Join-Path $homeDir 'Install-AXE-Outcast.ps1'
$config = Join-Path $homeDir 'Outcast.json'
$schemes = @('axe-outcast','axe-outcast-mp')
$required = @('jk2sp.exe','jk2gamex86.dll','base\assets0.pk3','base\assets1.pk3','base\assets2.pk3')

function Require-File([string] $File) {
    if (-not (Test-Path -LiteralPath $File -PathType Leaf) -or (Get-Item -LiteralPath $File).Length -le 0) {
        throw "Missing or empty required file: $File"
    }
}
function Assert-PlainItem($Item) {
    if (($Item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
        throw "Reparse point or cloud placeholder cannot be migrated: $($Item.FullName). Download or extract a fully local copy first."
    }
}
function Resolve-GameData([string] $Folder) {
    $root = Get-Item -LiteralPath $Folder
    if (-not $root.PSIsContainer) { throw 'Select a directory.' }
    Assert-PlainItem $root
    $gameData = $root.FullName
    if (Test-Path -LiteralPath (Join-Path $gameData 'GameData') -PathType Container) {
        $gameData = Join-Path $gameData 'GameData'
        Assert-PlainItem (Get-Item -LiteralPath $gameData)
    }
    foreach ($name in $required) { Require-File (Join-Path $gameData $name) }
    return $gameData
}
function Get-GameInventory([string] $Folder) {
    $gameData = Resolve-GameData $Folder
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $base = Get-Item -LiteralPath (Join-Path $gameData 'base')
    Assert-PlainItem $base
    $maps = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
    $packages = @(Get-ChildItem -LiteralPath $base.FullName -File -Filter '*.pk3' -Force)
    foreach ($package in $packages) {
        Assert-PlainItem $package
        Require-File $package.FullName
        $zip = [IO.Compression.ZipFile]::OpenRead($package.FullName)
        try {
            # Inspect archive directory metadata only. Never extract levels, scripts, or models.
            foreach ($entry in $zip.Entries) {
                if ($entry.FullName -match '^maps/.+\.bsp$' -and $entry.Length -gt 0) {
                    [void] $maps.Add($entry.FullName)
                }
            }
        } finally { $zip.Dispose() }
    }
    if ($maps.Count -eq 0) { throw 'No non-empty map entries were found in the base archives.' }
    $mp = Join-Path $gameData 'jk2mp.exe'
    $hasMP = (Test-Path -LiteralPath $mp -PathType Leaf) -and ((Get-Item -LiteralPath $mp).Length -gt 0)
    return [pscustomobject]@{ ArchiveCount=$packages.Count; DistinctMapEntries=$maps.Count; Multiplayer=$hasMP }
}
function Get-LocalTree([string] $Root) {
    $rootItem = Get-Item -LiteralPath $Root
    Assert-PlainItem $rootItem
    if (-not $rootItem.PSIsContainer) { throw 'Expected a directory.' }
    $prefix = $rootItem.FullName.TrimEnd('\') + '\'
    $queue = New-Object 'System.Collections.Generic.Queue[System.IO.DirectoryInfo]'
    $queue.Enqueue($rootItem)
    while ($queue.Count -gt 0) {
        $folder = $queue.Dequeue()
        foreach ($item in Get-ChildItem -LiteralPath $folder.FullName -Force) {
            Assert-PlainItem $item
            $relative = $item.FullName.Substring($prefix.Length)
            [pscustomobject]@{ Relative=$relative; FullName=$item.FullName; IsDirectory=$item.PSIsContainer; Length=if($item.PSIsContainer){0}else{$item.Length} }
            if ($item.PSIsContainer) { $queue.Enqueue($item) }
        }
    }
}
function Test-ExpectedInventory([string] $Folder) {
    if (-not $ExpectedManifest) { return }
    $manifest = Get-Content -LiteralPath $ExpectedManifest -Raw | ConvertFrom-Json
    if ($manifest.version -ne 1 -or -not $manifest.files -or $manifest.files.Count -gt 100000) {
        throw 'Invalid expected inventory manifest.'
    }
    $actual = @{}
    foreach ($item in Get-LocalTree $Folder) {
        if (-not $item.IsDirectory) { $actual[$item.Relative] = [int64]$item.Length }
    }
    $seen = @{}
    foreach ($entry in $manifest.files) {
        $relative = ([string]$entry.path).Replace('/','\')
        if (-not $relative -or [IO.Path]::IsPathRooted($relative) -or $relative.Contains(':') -or
            ($relative.Split('\') | Where-Object { $_ -in @('', '.', '..') }) -or $seen.ContainsKey($relative)) {
            throw 'Invalid or duplicate relative path in expected manifest.'
        }
        $size = [int64]$entry.size
        if ($size -lt 0 -or -not $actual.ContainsKey($relative) -or $actual[$relative] -ne $size) {
            throw "Download is missing or differs in size from the expected inventory: $relative. Select the full installation root."
        }
        $seen[$relative] = $true
    }
    Write-Host "Expected inventory matched: $($seen.Count) files."
}
function Copy-CompleteInstallation([string] $Folder,[string] $Target) {
    $root = (Get-Item -LiteralPath $Folder).FullName.TrimEnd('\')
    $target = [IO.Path]::GetFullPath($Target).TrimEnd('\')
    if ($target.Equals($root,[StringComparison]::OrdinalIgnoreCase) -or
        $target.StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase) -or
        $root.StartsWith($target+'\',[StringComparison]::OrdinalIgnoreCase)) {
        throw 'The source and target must be separate directory trees.'
    }
    if (Test-Path -LiteralPath $target) { throw "Destination already exists; nothing was overwritten. Use RegisterExisting or choose a new CopyOnly destination: $target" }
    [void] (Get-GameInventory $root)
    Test-ExpectedInventory $root
    $items = @(Get-LocalTree $root)
    $fileItems = @($items | Where-Object { -not $_.IsDirectory })
    $stage = $target + '.migrating-' + [Guid]::NewGuid().ToString('N')
    [void] [IO.Directory]::CreateDirectory($stage)
    $bytes = [int64]0; $count = 0
    try {
        foreach ($item in $items) {
            $to = Join-Path $stage $item.Relative
            if ($item.IsDirectory) { [void] [IO.Directory]::CreateDirectory($to); continue }
            [void] [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($to))
            [IO.File]::Copy($item.FullName,$to,$false)
            $srcHash = (Get-FileHash -LiteralPath $item.FullName -Algorithm SHA256).Hash
            $dstHash = (Get-FileHash -LiteralPath $to -Algorithm SHA256).Hash
            if ($srcHash -ne $dstHash -or (Get-Item -LiteralPath $to).Length -ne $item.Length) {
                throw "Source changed or copied bytes differ: $($item.Relative)"
            }
            $count++; $bytes += $item.Length
            Write-Progress -Activity 'Copying the full game and checking SHA-256' -Status "$count of $($fileItems.Count) files" -PercentComplete ([int](100*$count/[Math]::Max(1,$fileItems.Count)))
        }
        # Detect added/removed files or directories before promoting the verified copy.
        $endItems = @(Get-LocalTree $root)
        $initialNames = @($items | ForEach-Object {"$($_.IsDirectory)|$($_.Length)|$($_.Relative)" } | Sort-Object)
        $endNames = @($endItems | ForEach-Object {"$($_.IsDirectory)|$($_.Length)|$($_.Relative)" } | Sort-Object)
        if (Compare-Object $initialNames $endNames) { throw 'The source tree changed during migration. Close the original game and retry.' }
        $inventory = Get-GameInventory $stage
        Test-ExpectedInventory $stage
        [IO.Directory]::Move($stage,$target)
        Write-Progress -Activity 'Copying the full game and checking SHA-256' -Completed
        return [pscustomobject]@{ Destination=$target; VerifiedFiles=$count; VerifiedBytes=$bytes; ArchiveCount=$inventory.ArchiveCount; DistinctMapEntries=$inventory.DistinctMapEntries; Multiplayer=$inventory.Multiplayer }
    } catch {
        # Keep the original and incomplete staging folder; never replace an existing install.
        throw "Migration did not complete. Originals unchanged. Staging: $stage. $($_.Exception.Message)"
    }
}
function Choose-Source {
    if ($Source) { return $Source }
    Add-Type -AssemblyName System.Windows.Forms
    $picker = New-Object System.Windows.Forms.FolderBrowserDialog
    $picker.Description = 'Select your trusted, fully downloaded original Jedi Outcast installation folder.'
    $picker.ShowNewFolderButton = $false
    try {
        if ($picker.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) { return $null }
        return $picker.SelectedPath
    } finally { $picker.Dispose() }
}
function Assert-ProtocolOwnership {
    foreach ($scheme in $schemes) {
        $key = "HKCU:\Software\Classes\$scheme"
        if (Test-Path -LiteralPath $key) {
            $existing = (Get-Item -LiteralPath $key).GetValue('AXEGameLauncher', '')
            if ($existing -ne '1') { throw "Protocol already registered by another application: $scheme" }
        }
    }
}
function Register-Launcher([string] $Folder) {
    $root = Resolve-GameData $Folder
    Assert-ProtocolOwnership
    [void] [IO.Directory]::CreateDirectory($homeDir)
    if ((Get-Item -LiteralPath $PSCommandPath).FullName -ne $installed) {
        Copy-Item -LiteralPath $PSCommandPath -Destination $installed -Force
    }
    @{root=$root;game='Outcast'} | ConvertTo-Json | Set-Content -LiteralPath $config -Encoding UTF8
    $ps = Join-Path $PSHOME 'powershell.exe'
    Require-File $ps
    foreach ($scheme in $schemes) {
        $key = "HKCU:\Software\Classes\$scheme"
        $mode = if ($scheme -eq 'axe-outcast-mp') { 'Multiplayer' } else { 'Launch' }
        New-Item -Path $key -Force | Out-Null
        Set-Item -LiteralPath $key -Value 'URL:Atom X Eve Jedi Outcast'
        New-ItemProperty -LiteralPath $key -Name 'URL Protocol' -Value '' -PropertyType String -Force | Out-Null
        New-ItemProperty -LiteralPath $key -Name 'AXEGameLauncher' -Value '1' -PropertyType String -Force | Out-Null
        $commandKey = "$key\shell\open\command"
        New-Item -Path $commandKey -Force | Out-Null
        # No %1: callers cannot inject a path, game arguments, or a command.
        $command = '"{0}" -NoProfile -File "{1}" -Action {2}' -f $ps,$installed,$mode
        Set-Item -LiteralPath $commandKey -Value $command
    }
}
try {
    switch ($Action) {
        'Validate' {
            if (-not $Source) { throw 'Specify -Source with a local folder.' }
            Test-ExpectedInventory $Source
            Get-GameInventory $Source | ConvertTo-Json
        }
        'CopyOnly' {
            if (-not $Source -or -not $Destination) { throw 'Specify -Source and a new -Destination directory.' }
            Copy-CompleteInstallation $Source $Destination | ConvertTo-Json
        }
        {$_ -in @('Install','RegisterExisting')} {
            $selected = Choose-Source
            if (-not $selected) { return }
            $summary = Get-GameInventory $selected
            Test-ExpectedInventory $selected
            Assert-ProtocolOwnership
            Add-Type -AssemblyName System.Windows.Forms
            if ($Action -eq 'Install') {
                if (Test-Path -LiteralPath $defaultDestination) { throw 'A migrated copy already exists. Nothing was overwritten. Run RegisterExisting and select that copy.' }
                $message = "Copy all files in the original game folder to your private local games directory and register the game launcher?`nSource: $selected`nDestination: $defaultDestination`nArchive files: $($summary.ArchiveCount)`nOriginal files will not be changed."
            } else {
                $message = "Register Atom X Eve Games to request launch of this trusted local game?`n$selected`nNo web URI arguments are forwarded."
            }
            $answer = [System.Windows.Forms.MessageBox]::Show($message,'Atom X Eve local game setup','YesNo','Question')
            if ($answer -ne [System.Windows.Forms.DialogResult]::Yes) { return }
            if ($Action -eq 'Install') {
                $report = Copy-CompleteInstallation $selected $defaultDestination
                $report | ConvertTo-Json | Write-Host
                Register-Launcher $report.Destination
                $success = "Migration verified: $($report.VerifiedFiles) files, $($report.ArchiveCount) readable archives. Return to Atom X Eve Games to launch."
            } else { Register-Launcher $selected; $success = 'Setup complete. Return to Atom X Eve Games to launch.' }
            [System.Windows.Forms.MessageBox]::Show($success,'Atom X Eve') | Out-Null
        }
        'Uninstall' {
            foreach ($scheme in $schemes) {
                $key = "HKCU:\Software\Classes\$scheme"
                if ((Test-Path -LiteralPath $key) -and (Get-Item -LiteralPath $key).GetValue('AXEGameLauncher','') -eq '1') {
                    Remove-Item -LiteralPath $key -Recurse -Force
                }
            }
            if (Test-Path -LiteralPath $config -PathType Leaf) { Remove-Item -LiteralPath $config -Force }
            Write-Host 'Local launch registration removed. No game files were deleted.'
        }
        default {
            Require-File $config
            $saved = Get-Content -LiteralPath $config -Raw | ConvertFrom-Json
            if ($saved.game -ne 'Outcast' -or -not $saved.root) { throw 'Invalid launcher configuration. Run setup again.' }
            $root = Resolve-GameData $saved.root
            $name = if ($Action -eq 'Multiplayer') { 'jk2mp.exe' } else { 'jk2sp.exe' }
            $binary = Join-Path $root $name
            Require-File $binary
            Start-Process -FilePath $binary -WorkingDirectory $root
        }
    }
} catch {
    if ($Action -notin @('Validate','CopyOnly')) {
        Add-Type -AssemblyName System.Windows.Forms
        [System.Windows.Forms.MessageBox]::Show($_.Exception.Message, 'Atom X Eve launcher error') | Out-Null
    }
    throw
}
