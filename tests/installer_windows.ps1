# Optional, destructive *only* within an otherwise empty GitHub-hosted CI VM.
# Pass the real previous and current Windows installers after checking their
# hashes. Do not use Start-Process -Wait with /UPDATE: that would also wait
# for the relaunched Electron process to exit.
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Previous,
    [Parameter(Mandatory = $true)][string]$Current
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if ($env:GITHUB_ACTIONS -ne 'true' -or
    $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or
    $env:RUNNER_OS -ne 'Windows') {
    throw 'Only run on a disposable GitHub-hosted Windows runner.'
}
$root = Join-Path $env:LOCALAPPDATA 'Programs\CM Nesting'
$key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\CMNesting'
if ((Test-Path -LiteralPath $root) -or (Test-Path -LiteralPath $key)) {
    throw 'A fresh runner is required.'
}
$classes = 'HKCU:\Software\Classes'
$projectId = 'CMNesting.Project'
$prog = Join-Path $classes $projectId
$ext = Join-Path $classes '.cmnest'
$openWith = Join-Path $ext 'OpenWithProgids'
$icon = Join-Path $root 'project.ico'
$language = Join-Path $env:APPDATA 'CM Nesting\language.txt'
if ((Test-Path -LiteralPath $ext) -or (Test-Path -LiteralPath $prog) -or (Test-Path -LiteralPath $language)) {
    throw 'The test requires an empty user profile without a CM Nesting association.'
}
$before = Get-Item -LiteralPath $Previous
$after = Get-Item -LiteralPath $Current
$v0 = [version]$before.VersionInfo.FileVersion
$v1 = [version]$after.VersionInfo.FileVersion
if ($v0 -lt [version]'0.9.0.0' -or $v0 -ge $v1) {
    throw "Require ascending real installers from 0.9.0 or later. Got $v0, $v1."
}

function Invoke-NestingInstaller([string]$File, [string]$Mode, [int]$ExpectedCode = 0) {
    $proc = Start-Process -FilePath $File -ArgumentList $Mode -PassThru
    if (-not $proc.WaitForExit(150000)) {
        throw "$File $Mode timed out."
    }
    if ($proc.ExitCode -ne $ExpectedCode) {
        throw "$File $Mode returned $($proc.ExitCode) instead of $ExpectedCode."
    }
}
$exe = Join-Path $root 'CM-Nesting.exe'
$entry = Join-Path $root 'resources\app\main.cjs'
$project = Join-Path $root 'legacy.cmnest'
function Assert-NestingInstallation([version]$Expected) {
    if ([version](Get-Item -LiteralPath $exe).VersionInfo.FileVersion -ne $Expected) {
        throw "Unexpected application version after installing $Expected."
    }
    $registered = Get-ItemPropertyValue -Path $key -Name DisplayVersion
    if ($registered -ne $Expected.ToString(3)) {
        throw "Registration mismatch $registered."
    }
    if ((Get-FileHash -LiteralPath $project).Hash -ne $projectHash) {
        throw 'User project was modified.'
    }
}

function Assert-ProjectAssociation([string]$Default, [string]$Locale) {
    if ((Get-Item -LiteralPath $ext).GetValue('') -ne $Default) {
        throw 'Unexpected .cmnest default.'
    }
    if ((Get-Item -LiteralPath $openWith).GetValueNames() -notcontains $projectId) {
        throw 'Missing Open With entry for .cmnest.'
    }
    if ((Get-Item -LiteralPath "$prog\shell\open\command").GetValue('') -ne ('"' + $exe + '" "%1"')) {
        throw 'Incorrect project open command.'
    }
    if ((Get-Item -LiteralPath "$prog\DefaultIcon").GetValue('') -ne ('"' + $icon + '",0') -or
        -not (Test-Path -LiteralPath $icon -PathType Leaf)) {
        throw 'Incorrect project icon.'
    }
    if ([System.IO.File]::ReadAllText($language) -cne $Locale) {
        throw "Expected saved language $Locale."
    }
}

function Assert-AssociationRemoved {
    if ((Test-Path -LiteralPath $icon) -or (Test-Path -LiteralPath $prog)) {
        throw 'The uninstaller left the program class or icon behind.'
    }
    if ((Test-Path -LiteralPath $ext) -and ((Get-Item -LiteralPath $ext).GetValue('') -eq $projectId)) {
        throw 'The uninstaller left the default application behind.'
    }
    if ((Test-Path -LiteralPath $openWith) -and
        ((Get-Item -LiteralPath $openWith).GetValueNames() -contains $projectId)) {
        throw 'The uninstaller left the Open With entry behind.'
    }
}

Invoke-NestingInstaller $before.FullName '/S'
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'legacy.cmnest') -Destination $project
$projectHash = (Get-FileHash -LiteralPath $project).Hash
Assert-NestingInstallation $v0

# A user-selected locale must survive both rollback and a silent update.
[System.IO.Directory]::CreateDirectory((Split-Path -Parent $language)) | Out-Null
[System.IO.File]::WriteAllText($language, 'hu', [System.Text.Encoding]::ASCII)

# A deny-share handle on the entry point forces a live move failure AFTER
# backing up the application executable. No artificial registry edits.
$original = (Get-FileHash -LiteralPath $exe).Hash
$lock = [System.IO.File]::Open($entry, 'Open', 'Read', 'None')
try {
    Invoke-NestingInstaller $after.FullName '/S' 1603
} finally {
    $lock.Dispose()
}
Assert-NestingInstallation $v0
if ((Get-FileHash -LiteralPath $exe).Hash -ne $original) {
    throw 'Rollback did not restore the original executable.'
}

if ([System.IO.File]::ReadAllText($language) -cne 'hu') { throw 'Rollback changed the locale.' }
Invoke-NestingInstaller $after.FullName '/UPDATE'
Assert-NestingInstallation $v1
Assert-ProjectAssociation $projectId 'hu'
$window = $null
for ($i = 0; $i -lt 80; $i++) {
    Start-Sleep -Milliseconds 500
    $window = Get-Process -Name 'CM-Nesting' -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -eq $exe -and $_.MainWindowHandle -ne 0 } |
        Select-Object -First 1
    if ($window) { break }
}
if (-not $window) { throw 'The updated application did not relaunch.' }
if (-not $window.CloseMainWindow() -or -not $window.WaitForExit(20000)) {
    throw 'The restarted application could not close normally.'
}

# NSIS copies the uninstaller to TEMP before executing its actual section.
$uninstaller = Join-Path $root 'Deinstallieren.exe'
$proc = Start-Process -FilePath $uninstaller -ArgumentList '/S' -Wait -PassThru
if ($proc.ExitCode -ne 0 -or (Test-Path -LiteralPath $exe) -or (Test-Path -LiteralPath $key)) {
    throw 'Uninstall failed.'
}
if ((Get-FileHash -LiteralPath $project).Hash -ne $projectHash) {
    throw 'Uninstall changed or removed an unrelated project.'
}
Assert-AssociationRemoved
Write-Output "PASS real Windows installation $v0, failure rollback, update to $v1, restart, uninstall, project retention."

# Simulate a user who has chosen a different program for this extension.
# The same installer must still register Open With without taking over.
$other = 'QAFixture.OtherProgram'
$fixture = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Software\Classes\.cmnest')
try {
    $fixture.SetValue('', $other)
    $ow = $fixture.CreateSubKey('OpenWithProgids')
    try { $ow.SetValue($other, '') } finally { $ow.Dispose() }
} finally { $fixture.Dispose() }
Invoke-NestingInstaller $after.FullName '/S /LANG=fr'
Assert-NestingInstallation $v1
Assert-ProjectAssociation $other 'fr'
$proc = Start-Process -FilePath $uninstaller -ArgumentList '/S' -Wait -PassThru
if ($proc.ExitCode -ne 0) { throw 'Second uninstall failed.' }
Assert-AssociationRemoved
if ((Get-Item -LiteralPath $ext).GetValue('') -ne $other -or
    (Get-Item -LiteralPath $openWith).GetValueNames() -notcontains $other) {
    throw 'A third-party association was removed.'
}
if ((Get-FileHash -LiteralPath $project).Hash -ne $projectHash) {
    throw 'Reinstallation changed or removed an unrelated project.'
}
Write-Output 'PASS Hungarian update, French setup, icon, quoted command, default and third-party associations.'
