# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.2.0] - 2026-11-30

### Added

- Added the GitHub Pages project showcase (`docs/index.html` and `docs/.nojekyll`) featuring an embedded interactive cursor workbench, direct per-variant and all-in-one release download cards, and copyable Windows PowerShell 5.1 install and rollback commands.
- Extended `tests/verify-geometry.mjs` to verify GitHub Pages metadata, release download URLs, inline JavaScript syntax, shadow filter invariants, and strict ASCII hygiene across `docs/index.html`.

## [1.1.0] - 2026-11-29

### Added

- Added lossless pre-install cursor registry backup (`%LOCALAPPDATA%\AxisCursors\previous-cursors-backup.json`) and `-RestorePrevious` rollback in both `scripts/apply-scheme.ps1` and per-variant `Apply-Cursor.ps1` installers, preserving custom schemes, `REG_EXPAND_SZ` paths, and previously unset keys without overwriting the original backup when switching between Axis variants.
- Added automated regression checks verifying repository path portability and isolated Windows PowerShell 5.1 backup-switch-restore round-trips.

### Fixed

- Removed the hardcoded local developer artifact path from `tests/verify-geometry.mjs` so `npm test` runs cleanly on any machine and fails if personal paths are reintroduced.
- Replaced PowerShell 7 (`pwsh`) examples in documentation and release tooling with built-in Windows PowerShell 5.1 (`powershell -ExecutionPolicy Bypass -File ...`) and verified full Windows PowerShell 5.1 compatibility.

## [1.0.2] - 2026-11-29

### Fixed

- Aligned the `Unavailable` (`no` / `unavailable.cur`) cursor outline with the active `Dark core` (`#FFFFFF` border) and `Light core` (`#141414` border) contrast system using a single crisp stroke and theme-tuned Fluent red fill instead of a hardcoded white-and-gray double rim.

## [1.0.1] - 2026-11-29

### Fixed

- Fixed SVG drop-shadow filter bounds to use fixed canvas coordinates (`userSpaceOnUse`), eliminating shadow pulsation during animated ring previews and preventing subtle shadow clipping on narrow cursors (`Text select`, `Vertical resize`, `Horizontal resize`, and `Busy`).
- Updated the preview workbench animation loop to mutate only the rotating progress arc in place with elapsed-time pacing instead of rebuilding the SVG DOM and filter layer each frame.

## [1.0.0] - 2026-11-29

### Added

- Built all 17 Windows 11 pointer roles across 15 static multi-DPI cursor files and 2 smooth 30 FPS animated rings (`Working in background` and `Busy`), aligning each pointer's stem and notch along the exact optical bisector with razor-sharp zero-radius hotspots, dual-contrast outlines, and subtle contact shadows.
- Packaged four ready-to-install variants (`Axis-Dark-HiDPI`, `Axis-Light-HiDPI`, `Axis-Dark-Hybrid100`, and `Axis-Light-Hybrid100`) so both high-DPI displays and classic 100%-scaling office monitors render crisp edges without stair-stepping or haloing.
- Designed an ergonomically tilted link-selection hand anchored at the same `(4, 4)` relative hotspot as the primary arrow so hovering over hyperlinks no longer causes a jarring horizontal body shift.
- Added zero-UAC per-user PowerShell installers (`Apply-Cursor.ps1` inside each variant archive and a unified switcher script in the repository) alongside standard Windows `Install.inf` packages for instant activation and one-command rollback to Windows defaults.
- Included an offline Fluent 2 comparison workbench (`preview/workbench.html`) with an 8x pixel-grid inspector and live CSS hover surfaces, backed by automated geometry checks and native Win32 cursor loading verification.
