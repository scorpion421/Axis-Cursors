import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parent.parent
DIST_DIR = ROOT / "dist"
RELEASES_DIR = ROOT / "releases"

SCHEMES = [
    "Axis-Dark-HiDPI",
    "Axis-Light-HiDPI",
    "Axis-Dark-Hybrid100",
    "Axis-Light-Hybrid100",
]

FIXED_ZIP_TIME = (2026, 11, 29, 0, 0, 0)

APPLY_CURSOR_PS1_TEMPLATE = """[CmdletBinding(DefaultParameterSetName = "Apply")]
param(
    [Parameter(ParameterSetName = "RestorePrevious", Mandatory = $true)]
    [switch]$RestorePrevious,

    [Parameter(ParameterSetName = "RestoreDefault", Mandatory = $true)]
    [switch]$RestoreDefault,

    [string]$RegistrySubKey = "Control Panel\\Cursors",
    [string]$BackupPath = (Join-Path (Join-Path $env:LOCALAPPDATA "AxisCursors") "previous-cursors-backup.json"),
    [switch]$NoRefresh
)

$ErrorActionPreference = "Stop"

$SchemeName = "__SCHEME_NAME__"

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

Save-PreviousCursorConfig -SubKeyPath $RegistrySubKey -BackupFile $BackupPath

$TargetDir = Join-Path (Join-Path $env:LOCALAPPDATA "AxisCursors") $SchemeName
New-Item -Path $TargetDir -ItemType Directory -Force | Out-Null

$SchemePaths = @()
foreach ($role in $RoleMap) {
    $srcFile = Join-Path $PSScriptRoot $role.File
    if (-not (Test-Path $srcFile)) {
        throw "Missing cursor file next to Apply-Cursor.ps1: $srcFile"
    }
    $dstFile = Join-Path $TargetDir $role.File
    Copy-Item -Path $srcFile -Destination $dstFile -Force
    $SchemePaths += $dstFile
}

$SchemesSubKey = "$RegistrySubKey\\Schemes"
$schemesKey = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($SchemesSubKey)
try {
    $schemesKey.SetValue($SchemeName, ($SchemePaths -join ","), [Microsoft.Win32.RegistryValueKind]::String)
} finally {
    $schemesKey.Close()
}

$regKey = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($RegistrySubKey)
try {
    $regKey.SetValue("", $SchemeName, [Microsoft.Win32.RegistryValueKind]::String)
    $regKey.SetValue("Scheme Source", 1, [Microsoft.Win32.RegistryValueKind]::DWord)
    foreach ($role in $RoleMap) {
        $dstFile = Join-Path $TargetDir $role.File
        $regKey.SetValue($role.Key, $dstFile, [Microsoft.Win32.RegistryValueKind]::String)
    }
} finally {
    $regKey.Close()
}

Invoke-CursorRefresh
Write-Output "Applied Windows 11 cursor scheme '$SchemeName' from $TargetDir"
Write-Output "Run with -RestorePrevious to restore your prior cursors, or -RestoreDefault for Windows 11 defaults."
"""


def validate_powershell_syntax(script_text: str) -> None:
    cmd = (
        "$inputText = [Console]::In.ReadToEnd(); "
        "$errors = $null; $tokens = $null; "
        "[void][System.Management.Automation.Language.Parser]::ParseInput($inputText, [ref]$tokens, [ref]$errors); "
        "if ($errors.Count -gt 0) { $errors | ForEach-Object { Write-Error $_.Message }; exit 1 }"
    )
    res = subprocess.run(["powershell.exe", "-NoProfile", "-Command", cmd], input=script_text, capture_output=True, text=True)
    assert res.returncode == 0, f"Generated Apply-Cursor.ps1 failed Windows PowerShell 5.1 AST validation:\n{res.stderr}\n{res.stdout}"
    if shutil.which("pwsh"):
        res7 = subprocess.run(["pwsh", "-NoProfile", "-Command", cmd], input=script_text, capture_output=True, text=True)
        assert res7.returncode == 0, f"Generated Apply-Cursor.ps1 failed pwsh AST validation:\n{res7.stderr}\n{res7.stdout}"


def write_zip_bytes(zf: zipfile.ZipFile, arcname: str, data: bytes) -> None:
    info = zipfile.ZipInfo(arcname, date_time=FIXED_ZIP_TIME)
    info.compress_type = zipfile.ZIP_DEFLATED
    info.external_attr = 0o644 << 16
    zf.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED)


def verify_zip_archive(zip_path: Path, expected_count: int) -> None:
    with zipfile.ZipFile(zip_path, "r") as zf:
        bad = zf.testzip()
        assert bad is None, f"Corrupt zip member {bad} in {zip_path}"
        names = zf.namelist()
        assert len(names) == expected_count, (
            f"Expected {expected_count} entries in {zip_path.name}, got {len(names)}"
        )


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        while True:
            chunk = f.read(65536)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    version = pkg["version"]

    license_bytes = (ROOT / "LICENSE").read_bytes()
    readme_bytes = (ROOT / "README.md").read_bytes()
    changelog_bytes = (ROOT / "CHANGELOG.md").read_bytes()
    apply_scheme_bytes = (ROOT / "scripts" / "apply-scheme.ps1").read_bytes()
    workbench_bytes = (ROOT / "preview" / "workbench.html").read_bytes()

    if RELEASES_DIR.exists():
        shutil.rmtree(RELEASES_DIR)
    RELEASES_DIR.mkdir(parents=True, exist_ok=True)

    # Validate template once before packaging variants.
    validate_powershell_syntax(APPLY_CURSOR_PS1_TEMPLATE.replace("__SCHEME_NAME__", SCHEMES[0]))

    created_zips: list[Path] = []

    for scheme in SCHEMES:
        scheme_dir = DIST_DIR / scheme
        assert scheme_dir.is_dir(), f"Missing built scheme folder: {scheme_dir}"
        manifest = json.loads((scheme_dir / "manifest.json").read_text(encoding="utf-8"))
        cursor_files = [entry["file"] for entry in manifest["cursors"]]
        assert len(cursor_files) == 17, f"Expected 17 cursor files in {scheme}"

        zip_path = RELEASES_DIR / f"{scheme}-v{version}.zip"
        apply_ps1_bytes = APPLY_CURSOR_PS1_TEMPLATE.replace("__SCHEME_NAME__", scheme).encode("ascii")

        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
            prefix = f"{scheme}/"
            for fname in cursor_files:
                write_zip_bytes(zf, prefix + fname, (scheme_dir / fname).read_bytes())
            write_zip_bytes(zf, prefix + "Install.inf", (scheme_dir / "Install.inf").read_bytes())
            write_zip_bytes(zf, prefix + "manifest.json", (scheme_dir / "manifest.json").read_bytes())
            write_zip_bytes(zf, prefix + "Apply-Cursor.ps1", apply_ps1_bytes)
            write_zip_bytes(zf, prefix + "LICENSE", license_bytes)

        verify_zip_archive(zip_path, expected_count=21)
        created_zips.append(zip_path)

    # Bundle all 4 variants + switcher + workbench + docs into one complete archive.
    bundle_path = RELEASES_DIR / f"Axis-Cursors-All-Variants-v{version}.zip"
    bundle_root = f"Axis-Cursors-v{version}/"
    bundle_count = 0

    with zipfile.ZipFile(bundle_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for scheme in SCHEMES:
            scheme_dir = DIST_DIR / scheme
            manifest = json.loads((scheme_dir / "manifest.json").read_text(encoding="utf-8"))
            for entry in manifest["cursors"]:
                fname = entry["file"]
                write_zip_bytes(zf, f"{bundle_root}dist/{scheme}/{fname}", (scheme_dir / fname).read_bytes())
                bundle_count += 1
            for extra in ("Install.inf", "manifest.json"):
                write_zip_bytes(zf, f"{bundle_root}dist/{scheme}/{extra}", (scheme_dir / extra).read_bytes())
                bundle_count += 1

        write_zip_bytes(zf, f"{bundle_root}scripts/apply-scheme.ps1", apply_scheme_bytes)
        write_zip_bytes(zf, f"{bundle_root}preview/workbench.html", workbench_bytes)
        write_zip_bytes(zf, f"{bundle_root}README.md", readme_bytes)
        write_zip_bytes(zf, f"{bundle_root}CHANGELOG.md", changelog_bytes)
        write_zip_bytes(zf, f"{bundle_root}LICENSE", license_bytes)
        bundle_count += 5

    verify_zip_archive(bundle_path, expected_count=bundle_count)
    created_zips.append(bundle_path)

    checksum_lines = [f"{sha256_file(zp)}  {zp.name}" for zp in created_zips]
    (RELEASES_DIR / "SHA256SUMS.txt").write_text("\n".join(checksum_lines) + "\n", encoding="ascii")

    for zp in created_zips:
        size_mb = zp.stat().st_size / (1024 * 1024)
        print(f"PACKED: {zp.name} ({size_mb:.2f} MB)")
    print(f"PASS: created {len(created_zips)} verified release archives and SHA256SUMS.txt in {RELEASES_DIR}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
