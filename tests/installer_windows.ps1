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

Invoke-NestingInstaller $before.FullName '/S'
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'legacy.cmnest') -Destination $project
$projectHash = (Get-FileHash -LiteralPath $project).Hash
Assert-NestingInstallation $v0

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

Invoke-NestingInstaller $after.FullName '/UPDATE'
Assert-NestingInstallation $v1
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
Write-Output "PASS real Windows installation $v0, failure rollback, update to $v1, restart, uninstall, project retention."
