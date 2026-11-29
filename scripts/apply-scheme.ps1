[CmdletBinding(DefaultParameterSetName = "List")]
param(
    [Parameter(ParameterSetName = "Apply", Mandatory = $true)]
    [ValidateSet("Axis-Dark-HiDPI", "Axis-Light-HiDPI", "Axis-Dark-Hybrid100", "Axis-Light-Hybrid100")]
    [string]$Scheme,

    [Parameter(ParameterSetName = "Restore", Mandatory = $true)]
    [switch]$RestoreDefault,

    [Parameter(ParameterSetName = "List")]
    [switch]$List
)

$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
$DistDir = Join-Path $RootDir "dist"
$CursorsRegPath = "HKCU:\Control Panel\Cursors"
$SchemesRegPath = "HKCU:\Control Panel\Cursors\Schemes"

$RoleMap = @(
    @{ Key = "Arrow"; File = "normal.cur" },
    @{ Key = "Help"; File = "help.cur" },
    @{ Key = "AppStarting"; File = "working.ani" },
    @{ Key = "Wait"; File = "busy.ani" },
    @{ Key = "Crosshair"; File = "precision.cur" },
    @{ Key = "IBeam"; File = "text.cur" },
    @{ Key = "NWPen"; File = "handwriting.cur" },
    @{ Key = "No"; File = "unavailable.cur" },
    @{ Key = "SizeNS"; File = "size_ns.cur" },
    @{ Key = "SizeWE"; File = "size_we.cur" },
    @{ Key = "SizeNWSE"; File = "size_nwse.cur" },
    @{ Key = "SizeNESW"; File = "size_nesw.cur" },
    @{ Key = "SizeAll"; File = "move.cur" },
    @{ Key = "UpArrow"; File = "alternate.cur" },
    @{ Key = "Hand"; File = "link.cur" },
    @{ Key = "Pin"; File = "location.cur" },
    @{ Key = "Person"; File = "person.cur" }
)

function Reload-WindowsCursors {
    $sig = @"
using System;
using System.Runtime.InteropServices;
public static class CursorRefreshNative {
    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool SystemParametersInfo(uint uiAction, uint uiParam, IntPtr pvParam, uint fWinIni);
}
"@
    if (-not ("CursorRefreshNative" -as [type])) {
        Add-Type -TypeDefinition $sig -Language CSharp
    }
    $SPI_SETCURSORS = 0x0057
    $SPIF_SENDCHANGE = 0x0002
    $ok = [CursorRefreshNative]::SystemParametersInfo($SPI_SETCURSORS, 0, [IntPtr]::Zero, $SPIF_SENDCHANGE)
    if (-not $ok) {
        $err = [System.Runtime.InteropServices.Marshal]::GetLastWin32Error()
        throw "SystemParametersInfo(SPI_SETCURSORS) failed with Win32 error $err"
    }
}

if ($PSCmdlet.ParameterSetName -eq "List") {
    if (-not (Test-Path $DistDir)) {
        Write-Output "No built schemes found in $DistDir. Run 'node scripts/build-cursors.mjs' first."
        exit 0
    }
    $dirs = Get-ChildItem -Path $DistDir -Directory | Sort-Object Name
    foreach ($d in $dirs) {
        $count = (Get-ChildItem -Path $d.FullName -File | Where-Object { $_.Extension -in ".cur", ".ani" }).Count
        Write-Output "$($d.Name) ($count cursor files)"
    }
    exit 0
}

if ($PSCmdlet.ParameterSetName -eq "Restore") {
    if (-not (Test-Path $CursorsRegPath)) {
        New-Item -Path $CursorsRegPath -Force | Out-Null
    }
    Set-ItemProperty -Path $CursorsRegPath -Name "(Default)" -Value ""
    Set-ItemProperty -Path $CursorsRegPath -Name "Scheme Source" -Value 0 -Type DWord
    foreach ($role in $RoleMap) {
        Set-ItemProperty -Path $CursorsRegPath -Name $role.Key -Value ""
    }
    Reload-WindowsCursors
    Write-Output "Restored default Windows 11 cursor scheme."
    exit 0
}

$SourceDir = Join-Path $DistDir $Scheme
if (-not (Test-Path $SourceDir)) {
    throw "Scheme folder not found: $SourceDir. Run 'node scripts/build-cursors.mjs' first."
}

$TargetDir = Join-Path $env:LOCALAPPDATA (Join-Path "AxisCursors" $Scheme)
New-Item -Path $TargetDir -ItemType Directory -Force | Out-Null

$SchemePaths = @()
foreach ($role in $RoleMap) {
    $srcFile = Join-Path $SourceDir $role.File
    if (-not (Test-Path $srcFile)) {
        throw "Missing cursor file: $srcFile"
    }
    $dstFile = Join-Path $TargetDir $role.File
    Copy-Item -Path $srcFile -Destination $dstFile -Force
    $SchemePaths += $dstFile
}

if (-not (Test-Path $CursorsRegPath)) {
    New-Item -Path $CursorsRegPath -Force | Out-Null
}
if (-not (Test-Path $SchemesRegPath)) {
    New-Item -Path $SchemesRegPath -Force | Out-Null
}

$SchemeValue = ($SchemePaths -join ",")
Set-ItemProperty -Path $SchemesRegPath -Name $Scheme -Value $SchemeValue
Set-ItemProperty -Path $CursorsRegPath -Name "(Default)" -Value $Scheme
Set-ItemProperty -Path $CursorsRegPath -Name "Scheme Source" -Value 1 -Type DWord

foreach ($role in $RoleMap) {
    $dstFile = Join-Path $TargetDir $role.File
    Set-ItemProperty -Path $CursorsRegPath -Name $role.Key -Value $dstFile
}

Reload-WindowsCursors
Write-Output "Applied Windows 11 cursor scheme '$Scheme' from $TargetDir"
