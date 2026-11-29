import ctypes
from ctypes import wintypes
import json
import os
from pathlib import Path
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import winreg
import zipfile

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
SCHEMES = [
    "Axis-Dark-HiDPI",
    "Axis-Light-HiDPI",
    "Axis-Dark-Hybrid100",
    "Axis-Light-Hybrid100",
]

EXPECTED_STATIC_SIZES = [32, 40, 48, 64, 96, 128]
EXPECTED_ANIM_SIZES = [32, 48, 64, 96]


class BITMAP(ctypes.Structure):
    _fields_ = [
        ("bmType", wintypes.LONG),
        ("bmWidth", wintypes.LONG),
        ("bmHeight", wintypes.LONG),
        ("bmWidthBytes", wintypes.LONG),
        ("bmPlanes", wintypes.WORD),
        ("bmBitsPixel", wintypes.WORD),
        ("bmBits", wintypes.LPVOID),
    ]


class ICONINFO(ctypes.Structure):
    _fields_ = [
        ("fIcon", wintypes.BOOL),
        ("xHotspot", wintypes.DWORD),
        ("yHotspot", wintypes.DWORD),
        ("hbmMask", wintypes.HBITMAP),
        ("hbmColor", wintypes.HBITMAP),
    ]


user32 = ctypes.windll.user32
gdi32 = ctypes.windll.gdi32

user32.LoadCursorFromFileW.argtypes = [wintypes.LPCWSTR]
user32.LoadCursorFromFileW.restype = wintypes.HANDLE
user32.GetIconInfo.argtypes = [wintypes.HANDLE, ctypes.POINTER(ICONINFO)]
user32.GetIconInfo.restype = wintypes.BOOL
user32.DestroyCursor.argtypes = [wintypes.HANDLE]
user32.DestroyCursor.restype = wintypes.BOOL
gdi32.GetObjectW.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p]
gdi32.GetObjectW.restype = ctypes.c_int
gdi32.DeleteObject.argtypes = [wintypes.HANDLE]
gdi32.DeleteObject.restype = wintypes.BOOL


def parse_cur(data: bytes, expected_sizes: list[int], logical_hx: float, logical_hy: float) -> None:
    assert len(data) >= 6, "CUR file too short"
    reserved, typ, count = struct.unpack_from("<HHH", data, 0)
    assert reserved == 0, f"Invalid ICONDIR reserved={reserved}"
    assert typ == 2, f"Invalid ICONDIR type={typ}, expected 2"
    assert count == len(expected_sizes), f"Expected {len(expected_sizes)} entries, got {count}"

    seen_sizes = []
    for i in range(count):
        offset = 6 + i * 16
        bw, bh, cc, res, hx, hy, bytes_in_res, img_off = struct.unpack_from("<BBBBHHII", data, offset)
        w = 256 if bw == 0 else bw
        h = 256 if bh == 0 else bh
        assert cc == 0 and res == 0
        seen_sizes.append(w)
        assert w == h, f"Non-square frame {w}x{h}"
        exp_hx = round(logical_hx * (w / 32.0))
        exp_hy = round(logical_hy * (h / 32.0))
        assert hx == exp_hx and hy == exp_hy, f"Hotspot mismatch at {w}px: got ({hx},{hy}), expected ({exp_hx},{exp_hy})"
        assert img_off + bytes_in_res <= len(data), "DIB out of file bounds"

        dib = data[img_off : img_off + bytes_in_res]
        bi_size, bi_w, bi_h, planes, bpp, comp, size_img = struct.unpack_from("<IiiHHII", dib, 0)
        assert bi_size == 40
        assert bi_w == w and bi_h == h * 2
        assert planes == 1 and bpp == 32 and comp == 0
        xor_size = w * h * 4
        and_stride = ((w + 31) // 32) * 4
        and_size = and_stride * h
        assert size_img == xor_size + and_size
        assert len(dib) == 40 + xor_size + and_size

    assert seen_sizes == expected_sizes, f"Sizes {seen_sizes} != {expected_sizes}"


def parse_ani(data: bytes, expected_frames: int, expected_jiffies: int, logical_hx: float, logical_hy: float) -> None:
    assert len(data) >= 12
    riff_id, riff_size, form_type = struct.unpack_from("<4sI4s", data, 0)
    assert riff_id == b"RIFF" and form_type == b"ACON"
    assert riff_size == len(data) - 8

    pos = 12
    anih_found = False
    frames = []

    while pos + 8 <= len(data):
        cid, csize = struct.unpack_from("<4sI", data, pos)
        payload = data[pos + 8 : pos + 8 + csize]
        assert len(payload) == csize
        if cid == b"anih":
            assert csize == 36
            cb_size, n_frames, n_steps, _, _, _, _, disp_rate, flags = struct.unpack_from("<9I", payload, 0)
            assert cb_size == 36
            assert n_frames == expected_frames and n_steps == expected_frames
            assert disp_rate == expected_jiffies
            assert flags == 1
            anih_found = True
        elif cid == b"LIST":
            ltype = payload[:4]
            if ltype == b"fram":
                sub_pos = 4
                while sub_pos + 8 <= len(payload):
                    scid, scsize = struct.unpack_from("<4sI", payload, sub_pos)
                    spayload = payload[sub_pos + 8 : sub_pos + 8 + scsize]
                    assert scid == b"icon"
                    parse_cur(spayload, EXPECTED_ANIM_SIZES, logical_hx, logical_hy)
                    frames.append(spayload)
                    sub_pos += 8 + scsize + (scsize & 1)
        pos += 8 + csize + (csize & 1)

    assert anih_found, "Missing anih chunk"
    assert len(frames) == expected_frames, f"Expected {expected_frames} frames, got {len(frames)}"
    assert len(set(frames)) == expected_frames, "Animation frames must not be identical"


def verify_win32_load(file_path: Path, logical_hx: float, logical_hy: float) -> None:
    h_cur = user32.LoadCursorFromFileW(str(file_path))
    assert h_cur, f"Win32 LoadCursorFromFileW failed for {file_path}"
    info = ICONINFO()
    try:
        ok = user32.GetIconInfo(h_cur, ctypes.byref(info))
        assert ok, f"Win32 GetIconInfo failed for {file_path}"
        assert not info.fIcon, f"Loaded handle is icon instead of cursor: {file_path}"
        bmp = BITMAP()
        hbmp = info.hbmColor if info.hbmColor else info.hbmMask
        assert gdi32.GetObjectW(hbmp, ctypes.sizeof(bmp), ctypes.byref(bmp)) > 0
        loaded_w = bmp.bmWidth
        exp_hx = round(logical_hx * (loaded_w / 32.0))
        exp_hy = round(logical_hy * (loaded_w / 32.0))
        assert abs(info.xHotspot - exp_hx) <= 1 and abs(info.yHotspot - exp_hy) <= 1, (
            f"Win32 hotspot mismatch for {file_path} at loaded {loaded_w}px: "
            f"got ({info.xHotspot},{info.yHotspot}), expected ({exp_hx},{exp_hy})"
        )
    finally:
        if info.hbmMask:
            gdi32.DeleteObject(info.hbmMask)
        if info.hbmColor:
            gdi32.DeleteObject(info.hbmColor)
        user32.DestroyCursor(h_cur)


def verify_install_inf(scheme_dir: Path, expected_files: list[str]) -> None:
    inf_path = scheme_dir / "Install.inf"
    assert inf_path.exists(), f"Missing Install.inf in {scheme_dir}"
    text = inf_path.read_text(encoding="ascii")
    quoted = re.findall(r'"([^"]+\.(?:cur|ani))"', text)
    # 17 entries in [Scheme.Cur] + 17 entries in [Strings] = 34 quoted filenames.
    assert len(quoted) == 34, f"Expected 34 cursor filename references in {inf_path}, got {len(quoted)}"
    for fname in expected_files:
        assert fname in quoted, f"Missing {fname} in {inf_path}"
        assert (scheme_dir / fname).exists(), f"Referenced file missing: {scheme_dir / fname}"


def verify_powershell_ast(ps_path: Path) -> None:
    cmd = (
        "$errors = $null; "
        "$tokens = $null; "
        f"[void][System.Management.Automation.Language.Parser]::ParseFile('{ps_path}', [ref]$tokens, [ref]$errors); "
        "if ($errors.Count -gt 0) { $errors | ForEach-Object { Write-Error $_.Message }; exit 1 }"
    )
    res = subprocess.run(["powershell.exe", "-NoProfile", "-Command", cmd], capture_output=True, text=True)
    assert res.returncode == 0, f"Windows PowerShell 5.1 parse error: {res.stderr}\n{res.stdout}"
    if shutil.which("pwsh"):
        res7 = subprocess.run(["pwsh", "-NoProfile", "-Command", cmd], capture_output=True, text=True)
        assert res7.returncode == 0, f"pwsh parse error: {res7.stderr}\n{res7.stdout}"


def delete_reg_tree(root_key: int, subkey_path: str) -> None:
    try:
        with winreg.OpenKey(root_key, subkey_path, 0, winreg.KEY_ALL_ACCESS) as key:
            while True:
                try:
                    child = winreg.EnumKey(key, 0)
                    delete_reg_tree(root_key, f"{subkey_path}\\{child}")
                except OSError:
                    break
        winreg.DeleteKey(root_key, subkey_path)
    except FileNotFoundError:
        pass


def verify_ps51_backup_and_restore(
    script_path: Path,
    extra_apply_args: list[str],
    extra_switch_args: list[str] | None = None,
) -> None:
    subkey_path = f"Software\\AxisCursorsTest_{os.getpid()}"
    temp_dir = Path(tempfile.mkdtemp(prefix="axis-ps51-test-"))
    backup_file = temp_dir / "previous-cursors-backup.json"

    try:
        delete_reg_tree(winreg.HKEY_CURRENT_USER, subkey_path)
        with winreg.CreateKeyEx(winreg.HKEY_CURRENT_USER, subkey_path, 0, winreg.KEY_SET_VALUE) as key:
            winreg.SetValueEx(key, "", 0, winreg.REG_SZ, "CustomUserScheme")
            winreg.SetValueEx(key, "Scheme Source", 0, winreg.REG_DWORD, 1)
            winreg.SetValueEx(key, "Arrow", 0, winreg.REG_EXPAND_SZ, "%SYSTEMROOT%\\cursors\\custom_arrow.cur")
            winreg.SetValueEx(key, "Hand", 0, winreg.REG_SZ, "C:\\Custom\\custom_hand.cur")

        base_args = [
            "powershell.exe",
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            str(script_path),
        ]
        isolated_args = [
            "-RegistrySubKey",
            subkey_path,
            "-BackupPath",
            str(backup_file),
            "-NoRefresh",
        ]

        res1 = subprocess.run(base_args + extra_apply_args + isolated_args, capture_output=True, text=True)
        assert res1.returncode == 0, f"PS 5.1 apply failed: {res1.stderr}\n{res1.stdout}"
        assert backup_file.exists(), "Backup JSON was not created during apply"

        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, subkey_path, 0, winreg.KEY_READ) as key:
            arrow_val, arrow_kind = winreg.QueryValueEx(key, "Arrow")
            assert arrow_val.endswith("normal.cur") and arrow_kind == winreg.REG_SZ

        if extra_switch_args:
            res2 = subprocess.run(base_args + extra_switch_args + isolated_args, capture_output=True, text=True)
            assert res2.returncode == 0, f"PS 5.1 switch failed: {res2.stderr}\n{res2.stdout}"
            backup_data = json.loads(backup_file.read_text(encoding="utf-8"))
            default_entry = next(e for e in backup_data["Entries"] if e["Name"] == "")
            assert default_entry["Value"] == "CustomUserScheme", "Backup was overwritten on second apply"

        res3 = subprocess.run(
            base_args + ["-RestorePrevious"] + isolated_args, capture_output=True, text=True
        )
        assert res3.returncode == 0, f"PS 5.1 RestorePrevious failed: {res3.stderr}\n{res3.stdout}"
        assert not backup_file.exists(), "Backup JSON should be deleted after RestorePrevious"

        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, subkey_path, 0, winreg.KEY_READ) as key:
            assert winreg.QueryValueEx(key, "") == ("CustomUserScheme", winreg.REG_SZ)
            assert winreg.QueryValueEx(key, "Scheme Source") == (1, winreg.REG_DWORD)
            assert winreg.QueryValueEx(key, "Arrow") == (
                "%SYSTEMROOT%\\cursors\\custom_arrow.cur",
                winreg.REG_EXPAND_SZ,
            )
            assert winreg.QueryValueEx(key, "Hand") == ("C:\\Custom\\custom_hand.cur", winreg.REG_SZ)
            try:
                winreg.QueryValueEx(key, "Pin")
                raise AssertionError("Previously absent 'Pin' value should be deleted on RestorePrevious")
            except FileNotFoundError:
                pass
    finally:
        delete_reg_tree(winreg.HKEY_CURRENT_USER, subkey_path)
        shutil.rmtree(temp_dir, ignore_errors=True)


def main() -> int:
    total_files = 0
    for scheme_name in SCHEMES:
        scheme_dir = DIST / scheme_name
        manifest_path = scheme_dir / "manifest.json"
        assert manifest_path.exists(), f"Missing manifest.json in {scheme_dir}"
        manifest = json.loads(manifest_path.read_text(encoding="utf8"))
        cursors = manifest["cursors"]
        assert len(cursors) == 17, f"Expected 17 cursors in {scheme_name}, got {len(cursors)}"

        expected_files = [c["file"] for c in cursors]
        verify_install_inf(scheme_dir, expected_files)

        for entry in cursors:
            fpath = scheme_dir / entry["file"]
            raw = fpath.read_bytes()
            hx = entry["logicalHotspot"]["x"]
            hy = entry["logicalHotspot"]["y"]
            if entry["animated"]:
                parse_ani(raw, entry["frameCount"], entry["jiffies"], hx, hy)
            else:
                parse_cur(raw, EXPECTED_STATIC_SIZES, hx, hy)
            verify_win32_load(fpath, hx, hy)
            total_files += 1

    ps_script = ROOT / "scripts" / "apply-scheme.ps1"
    verify_powershell_ast(ps_script)
    verify_ps51_backup_and_restore(
        ps_script,
        extra_apply_args=["-Scheme", "Axis-Light-HiDPI"],
        extra_switch_args=["-Scheme", "Axis-Dark-HiDPI"],
    )

    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    release_zip = ROOT / "releases" / f"Axis-Light-HiDPI-v{pkg['version']}.zip"
    if release_zip.exists():
        extract_dir = Path(tempfile.mkdtemp(prefix="axis-zip-ps51-"))
        try:
            with zipfile.ZipFile(release_zip, "r") as zf:
                zf.extractall(extract_dir)
            bundled_ps1 = extract_dir / "Axis-Light-HiDPI" / "Apply-Cursor.ps1"
            verify_powershell_ast(bundled_ps1)
            verify_ps51_backup_and_restore(bundled_ps1, extra_apply_args=[])
        finally:
            shutil.rmtree(extract_dir, ignore_errors=True)

    print(
        f"PASS: parsed and Win32 LoadCursorFromFileW-verified all {total_files} cursor binaries "
        f"across {len(SCHEMES)} schemes, 4 Install.inf files, and Windows PowerShell 5.1 backup/restore."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
