[CmdletBinding(DefaultParameterSetName = "List")]
param(
    [Parameter(ParameterSetName = "Apply", Mandatory = $true)]
    [ValidateSet("Axis-Dark-HiDPI", "Axis-Light-HiDPI", "Axis-Dark-Hybrid100", "Axis-Light-Hybrid100")]
    [string]$Scheme,

    [Parameter(ParameterSetName = "RestorePrevious", Mandatory = $true)]
    [switch]$RestorePrevious,

    [Parameter(ParameterSetName = "RestoreDefault", Mandatory = $true)]
    [switch]$RestoreDefault,

    [Parameter(ParameterSetName = "List")]
    [switch]$List,

    [string]$RegistrySubKey = "Control Panel\Cursors",
    [string]$BackupPath = (Join-Path (Join-Path $env:LOCALAPPDATA "AxisCursors") "previous-cursors-backup.json"),
    [switch]$NoRefresh
)

$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
$DistDir = Join-Path $RootDir "dist"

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

function Get-ManagedValueNames {
    $names = @("", "Scheme Source")
    foreach ($role in $RoleMap) {
        $names += $role.Key
    }
    return $names
}

function Invoke-CursorRefresh {
    if ($NoRefresh) {
        return
    }
    $sig = @"
using System;
using System.Runtime.InteropServices;
public static class AxisCursorRefreshNative {
    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool SystemParametersInfo(uint uiAction, uint uiParam, IntPtr pvParam, uint fWinIni);
}
"@
    if (-not ("AxisCursorRefreshNative" -as [type])) {
        Add-Type -TypeDefinition $sig -Language CSharp
    }
    $ok = [AxisCursorRefreshNative]::SystemParametersInfo(0x0057, 0, [IntPtr]::Zero, 0x0002)
    if (-not $ok) {
        $err = [System.Runtime.InteropServices.Marshal]::GetLastWin32Error()
        throw "SystemParametersInfo(SPI_SETCURSORS) failed with Win32 error $err"
    }
}

function Save-PreviousCursorConfig {
    param(
        [string]$SubKeyPath,
        [string]$BackupFile
    )

    if (Test-Path $BackupFile) {
        return
    }

    $backupDir = Split-Path -Parent $BackupFile
    if ($backupDir -and -not (Test-Path $backupDir)) {
        New-Item -Path $backupDir -ItemType Directory -Force | Out-Null
    }

    $regKey = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($SubKeyPath, $false)
    $entries = @()
    try {
        foreach ($name in (Get-ManagedValueNames)) {
            $val = $null
            if ($null -ne $regKey) {
                $val = $regKey.GetValue($name, $null, [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
            }
            if ($null -ne $val) {
                $kind = $regKey.GetValueKind($name).ToString()
                $entries += [pscustomobject]@{
                    Name = $name
                    Exists = $true
                    Kind = $kind
                    Value = $val
                }
            } else {
                $entries += [pscustomobject]@{
                    Name = $name
                    Exists = $false
                    Kind = $null
                    Value = $null
                }
            }
        }
    } finally {
        if ($null -ne $regKey) {
            $regKey.Close()
        }
    }

    $payload = [pscustomobject]@{
        Version = 1
        CapturedAt = (Get-Date).ToString("o")
        SubKey = $SubKeyPath
        Entries = $entries
    }
    $json = $payload | ConvertTo-Json -Depth 5
    [System.IO.File]::WriteAllText($BackupFile, $json, (New-Object System.Text.UTF8Encoding($false)))
}

function Restore-PreviousCursorConfig {
    param(
        [string]$SubKeyPath,
        [string]$BackupFile
    )

    if (-not (Test-Path $BackupFile)) {
        throw "No previous cursor backup found at $BackupFile. Use -RestoreDefault to reset to Windows 11 defaults."
    }

    $rawJson = [System.IO.File]::ReadAllText($BackupFile, [System.Text.Encoding]::UTF8)
    $backup = $rawJson | ConvertFrom-Json
    $regKey = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($SubKeyPath)
    try {
        foreach ($entry in $backup.Entries) {
            if ($entry.Exists) {
                $kind = [System.Enum]::Parse([Microsoft.Win32.RegistryValueKind], [string]$entry.Kind)
                if ($kind -eq [Microsoft.Win32.RegistryValueKind]::DWord) {
                    $regKey.SetValue([string]$entry.Name, [int]$entry.Value, $kind)
                } else {
                    $regKey.SetValue([string]$entry.Name, [string]$entry.Value, $kind)
                }
            } else {
                $regKey.DeleteValue([string]$entry.Name, $false)
            }
        }
    } finally {
        $regKey.Close()
    }

    Remove-Item -Path $BackupFile -Force
    Invoke-CursorRefresh
    Write-Output "Restored previous Windows cursor configuration."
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

if ($PSCmdlet.ParameterSetName -eq "RestorePrevious") {
    Restore-PreviousCursorConfig -SubKeyPath $RegistrySubKey -BackupFile $BackupPath
    exit 0
}

if ($PSCmdlet.ParameterSetName -eq "RestoreDefault") {
    $regKey = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($RegistrySubKey)
    try {
        $regKey.SetValue("", "", [Microsoft.Win32.RegistryValueKind]::String)
        $regKey.SetValue("Scheme Source", 0, [Microsoft.Win32.RegistryValueKind]::DWord)
        foreach ($role in $RoleMap) {
            $regKey.SetValue($role.Key, "", [Microsoft.Win32.RegistryValueKind]::String)
        }
    } finally {
        $regKey.Close()
    }
    Invoke-CursorRefresh
    Write-Output "Restored default Windows 11 cursor scheme."
    if (Test-Path $BackupPath) {
        Write-Output "Previous custom backup is still saved at $BackupPath (use -RestorePrevious to restore it)."
    }
    exit 0
}

$SourceDir = Join-Path $DistDir $Scheme
if (-not (Test-Path $SourceDir)) {
    throw "Scheme folder not found: $SourceDir. Run 'node scripts/build-cursors.mjs' first."
}

Save-PreviousCursorConfig -SubKeyPath $RegistrySubKey -BackupFile $BackupPath

$TargetDir = Join-Path (Join-Path $env:LOCALAPPDATA "AxisCursors") $Scheme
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

$SchemesSubKey = "$RegistrySubKey\Schemes"
$schemesKey = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($SchemesSubKey)
try {
    $schemesKey.SetValue($Scheme, ($SchemePaths -join ","), [Microsoft.Win32.RegistryValueKind]::String)
} finally {
    $schemesKey.Close()
}

$regKey = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($RegistrySubKey)
try {
    $regKey.SetValue("", $Scheme, [Microsoft.Win32.RegistryValueKind]::String)
    $regKey.SetValue("Scheme Source", 1, [Microsoft.Win32.RegistryValueKind]::DWord)
    foreach ($role in $RoleMap) {
        $dstFile = Join-Path $TargetDir $role.File
        $regKey.SetValue($role.Key, $dstFile, [Microsoft.Win32.RegistryValueKind]::String)
    }
} finally {
    $regKey.Close()
}

Invoke-CursorRefresh
Write-Output "Applied Windows 11 cursor scheme '$Scheme' from $TargetDir"
Write-Output "Run with -RestorePrevious to restore your prior cursors, or -RestoreDefault for Windows 11 defaults."
