# Axis cursors for Windows 11

![Version](https://img.shields.io/badge/Version-1.2.0-0067C0)
[![Live Showcase](https://img.shields.io/badge/Live%20Showcase-GitHub%20Pages-0067C0)](https://scorpion421.github.io/Axis-Cursors/)
![Tests](https://img.shields.io/badge/Tests-passing-107C10)
![Platform](https://img.shields.io/badge/Platform-Windows%2011%20%7C%20Node.js%2024%20%7C%20Win32-5C2D91)
![License](https://img.shields.io/badge/License-Apache%202.0%20%2B%20Commons%20Clause-444444)

Axis replaces the legacy 1-bit pixel-grid compromises of traditional Windows pointers with optically aligned Fluent 2 geometry across all 17 Windows 11 cursor roles. Each pointer pairs a razor-sharp aiming tip, a centered stem along the true angle bisector, dual-contrast borders, and a subtle contact shadow across multi-DPI `.cur` layers and smooth 30 FPS `.ani` animations.

## Table of contents

- [Executive summary](#executive-summary)
- [Installation and quickstart](#installation-and-quickstart)
- [Usage and commands](#usage-and-commands)
- [Architecture](#architecture)
- [Versioning and license](#versioning-and-license)

## Executive summary

| Variant | Geometry | Core palette | Embedded DPI layers | Best suited for |
| :--- | :--- | :--- | :--- | :--- |
| `Axis-Dark-HiDPI` | Symmetric `24 deg` axis (`38 deg` apex) | `#141414` fill, `#FFFFFF` outline | `32-128 px` (`.cur`), `32-96 px` (`.ani`) | `125 %` to `300 %` HiDPI displays and dark/mixed themes |
| `Axis-Light-HiDPI` | Symmetric `24 deg` axis (`38 deg` apex) | `#FFFFFF` fill, `#141414` outline | `32-128 px` (`.cur`), `32-96 px` (`.ani`) | `125 %` to `300 %` HiDPI displays and classic light Windows feel |
| `Axis-Dark-Hybrid100` | Vertical `0 deg` left plumb, `19 deg` bisector | `#141414` fill, `#FFFFFF` outline | `32-128 px` (`.cur`), `32-96 px` (`.ani`) | `100 %` scaling `1080p`/`1440p` monitors needing crisp left vertical alignment |
| `Axis-Light-Hybrid100` | Vertical `0 deg` left plumb, `19 deg` bisector | `#FFFFFF` fill, `#141414` outline | `32-128 px` (`.cur`), `32-96 px` (`.ani`) | `100 %` scaling `1080p`/`1440p` monitors with classic bright pointer body |

## Installation and quickstart

### Install from a release archive (recommended)

1. Download your preferred variant archive (for example `Axis-Light-HiDPI-v1.2.0.zip`) or `Axis-Cursors-All-Variants-v1.2.0.zip` from [Releases](https://github.com/scorpion421/Axis-Cursors/releases/latest) or the [live project site](https://scorpion421.github.io/Axis-Cursors/#variants).
2. Extract the archive into a folder of your choice.
3. Run the bundled installer using the built-in **Windows PowerShell 5.1** (`powershell.exe`, included with every Windows 11 installation; PowerShell 7 `pwsh` also works identically; no administrator elevation required):

```powershell
powershell -ExecutionPolicy Bypass -File .\Apply-Cursor.ps1
```

Before changing any pointer setting, the installer saves an exact snapshot of your prior cursor registry configuration (`(Default)`, `Scheme Source`, and all 17 role entries including unexpanded `REG_EXPAND_SZ` paths) to `%LOCALAPPDATA%\AxisCursors\previous-cursors-backup.json`. Switching between Axis variants preserves your original pre-Axis backup.

To restore your exact previous cursor configuration at any time:

```powershell
powershell -ExecutionPolicy Bypass -File .\Apply-Cursor.ps1 -RestorePrevious
```

To reset all cursors to the built-in Windows 11 defaults instead:

```powershell
powershell -ExecutionPolicy Bypass -File .\Apply-Cursor.ps1 -RestoreDefault
```

Alternatively, right-click `Install.inf` inside any variant folder and select **Install** to register the scheme under `C:\Windows\Cursors` and apply it via Windows Mouse Properties.

### Build from source

Prerequisites: **Node.js 24+**, **Python 3.12+**, and **Microsoft Edge** (or Google Chrome) for headless Skia SVG rasterization.

```powershell
npm run build
npm run package
npm test
```

## Usage and commands

### Repository switcher script

After building from source, list, apply, restore your previous setup, or reset to Windows 11 defaults directly with `scripts/apply-scheme.ps1` (compatible with built-in Windows PowerShell 5.1 and PowerShell 7):

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\apply-scheme.ps1 -List
powershell -ExecutionPolicy Bypass -File .\scripts\apply-scheme.ps1 -Scheme Axis-Light-HiDPI
powershell -ExecutionPolicy Bypass -File .\scripts\apply-scheme.ps1 -RestorePrevious
powershell -ExecutionPolicy Bypass -File .\scripts\apply-scheme.ps1 -RestoreDefault
```

### Interactive preview workbench

Explore the [live project site and interactive workbench](https://scorpion421.github.io/Axis-Cursors/) directly in your browser, or open `preview/workbench.html` offline to compare `HiDPI optimum`, `100% DPI hybrid`, and `Windows legacy reference` side by side with an 8x pixel-grid inspector, live 30 FPS gallery preview, and real CSS `cursor: url(...)` hover test tiles.

### Included Windows 11 cursor roles

| Registry key | Filename | Type | Logical hotspot |
| :--- | :--- | :--- | :--- |
| `Arrow` | `normal.cur` | Static `.cur` | `(4, 4)` |
| `Help` | `help.cur` | Static `.cur` | `(4, 4)` |
| `AppStarting` | `working.ani` | Animated `.ani` (30 frames) | `(4, 4)` |
| `Wait` | `busy.ani` | Animated `.ani` (30 frames) | `(16, 16)` |
| `Crosshair` | `precision.cur` | Static `.cur` | `(16, 16)` |
| `IBeam` | `text.cur` | Static `.cur` | `(16, 16)` |
| `NWPen` | `handwriting.cur` | Static `.cur` | `(4, 4)` |
| `No` | `unavailable.cur` | Static `.cur` | `(16, 16)` |
| `SizeNS` | `size_ns.cur` | Static `.cur` | `(16, 16)` |
| `SizeWE` | `size_we.cur` | Static `.cur` | `(16, 16)` |
| `SizeNWSE` | `size_nwse.cur` | Static `.cur` | `(16, 16)` |
| `SizeNESW` | `size_nesw.cur` | Static `.cur` | `(16, 16)` |
| `SizeAll` | `move.cur` | Static `.cur` | `(16, 16)` |
| `UpArrow` | `alternate.cur` | Static `.cur` | `(16, 4)` |
| `Hand` | `link.cur` | Static `.cur` | `(4, 4)` |
| `Pin` | `location.cur` | Static `.cur` | `(4, 4)` |
| `Person` | `person.cur` | Static `.cur` | `(4, 4)` |

## Architecture

The build pipeline generates pure parametric `32x32` SVG definitions in `src/cursor-geometry.js`, rasterizes every required DPI layer in a single headless Microsoft Edge Skia session, encodes uncompressed 32-bit BGRA `.cur` images and RIFF `ACON` `.ani` containers in `src/win-cursor-codec.js`, and verifies every generated binary by calling Windows' native `user32.LoadCursorFromFileW` and `GetIconInfo`.

```text
Axis-Cursors/
|-- .gitignore
|-- CHANGELOG.md
|-- LICENSE
|-- README.md
|-- package.json
|-- docs/
|   |-- .nojekyll                 # Bypass Jekyll processing on GitHub Pages
|   |-- index.html                # GitHub Pages showcase with embedded interactive workbench
|-- preview/
|   |-- workbench.html          # Offline Fluent 2 comparison and pixel-grid workbench
|-- scripts/
|   |-- apply-scheme.ps1        # Zero-UAC Windows 11 registry switcher and rollback
|   |-- build-cursors.mjs       # Headless Edge CDP rasterizer and scheme builder
|   |-- package-releases.py     # Release ZIP packager and SHA256SUMS generator
|-- src/
|   |-- cursor-geometry.js      # Parametric SVG generator for all 17 Windows 11 roles
|   |-- win-cursor-codec.js     # Binary .cur (DIB) and .ani (RIFF ACON) encoder
|-- tests/
    |-- verify-binaries.py      # Binary structure, INF, PowerShell AST, and Win32 loader checks
    |-- verify-geometry.mjs     # Symmetry, bounds, hotspot scaling, and ASCII hygiene checks
```

## Versioning and license

This repository follows [Semantic Versioning 2.0.0](https://semver.org/) and [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/).

Licensed under **Apache License 2.0** with the **Commons Clause License Condition v1.0** -- see [LICENSE](LICENSE) for full terms.
