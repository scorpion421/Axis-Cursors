import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CURSOR_ROLES,
  DEFAULT_HOTSPOT,
  PRESETS,
  THEMES,
  VIEWBOX_SIZE,
  buildArrowPoints,
  buildCursorSvg,
  buildHandSpec,
  computePolygonCentroid,
  normalRight,
  unitDown
} from "../src/cursor-geometry.js";

const ROOT = path.resolve(import.meta.dirname, "..");

function assertWellFormedSvg(svg) {
  assert.ok(svg.startsWith("<svg "), "SVG must start with <svg");
  assert.ok(svg.endsWith("</svg>"), "SVG must end with </svg>");
  assert.ok(svg.includes('viewBox="0 0 32 32"'), "SVG must use 32x32 viewBox");
}

// 1 & 2. All 17 roles + hand-classic across all presets and themes stay inside [0, 32] x [0, 32].
assert.equal(CURSOR_ROLES.length, 17, "Must define all 17 Windows 11 cursor roles");
const allKinds = [...CURSOR_ROLES.map((r) => r.id), "hand-classic"];
let svgCheckCount = 0;

for (const presetId of Object.keys(PRESETS)) {
  const preset = PRESETS[presetId];
  for (const themeId of Object.keys(THEMES)) {
    for (const kind of allKinds) {
      const res = buildCursorSvg(kind, preset, themeId, { showGuides: true, showShadow: true });
      assertWellFormedSvg(res.svg);
      assert.ok(
        res.svg.includes('filterUnits="userSpaceOnUse"'),
        `Shadow SVG must use userSpaceOnUse filterUnits (${presetId}/${themeId}/${kind})`
      );
      assert.ok(
        !res.svg.includes('x="-25%"'),
        `Shadow SVG must not use objectBoundingBox percentage bounds (${presetId}/${themeId}/${kind})`
      );
      svgCheckCount += 1;

      const pad = preset.outlineWidth + 1.5;
      assert.ok(
        res.bounds.minX - pad >= 0 &&
          res.bounds.minY - pad >= 0 &&
          res.bounds.maxX + pad <= VIEWBOX_SIZE &&
          res.bounds.maxY + pad <= VIEWBOX_SIZE,
        `Bounds out of [0, 32] for ${presetId}/${themeId}/${kind}: ${JSON.stringify(res.bounds)} pad=${pad}`
      );
    }
  }
}

// Validate all 30 animation frames for wait and app-starting across main presets and themes.
for (const presetId of ["hidpi-optimum", "hybrid-100"]) {
  const preset = PRESETS[presetId];
  for (const themeId of Object.keys(THEMES)) {
    for (const roleId of ["wait", "app-starting"]) {
      const frameSvgs = new Set();
      for (let f = 0; f < 30; f++) {
        const res = buildCursorSvg(roleId, preset, themeId, {
          showGuides: false,
          showShadow: true,
          frameIndex: f,
          frameCount: 30
        });
        assertWellFormedSvg(res.svg);
        frameSvgs.add(res.svg);
        svgCheckCount += 1;
      }
      assert.equal(frameSvgs.size, 30, `All 30 frames must be distinct for ${presetId}/${themeId}/${roleId}`);
    }
  }
}

// Validate that Dark core and Light core produce distinct SVGs for all 17 roles,
// and that Unavailable ("no") follows theme.stroke without translucent rim strokes.
for (const presetId of ["hidpi-optimum", "hybrid-100"]) {
  const preset = PRESETS[presetId];
  for (const role of CURSOR_ROLES) {
    const darkRes = buildCursorSvg(role.id, preset, "dark", { showGuides: false, showShadow: true });
    const lightRes = buildCursorSvg(role.id, preset, "light", { showGuides: false, showShadow: true });
    assert.notEqual(
      darkRes.svg,
      lightRes.svg,
      `Dark and Light SVGs must differ for ${presetId}/${role.id}`
    );
  }
  const noDark = buildCursorSvg("no", preset, "dark", { showGuides: false, showShadow: true });
  const noLight = buildCursorSvg("no", preset, "light", { showGuides: false, showShadow: true });
  assert.ok(noDark.svg.includes('stroke="#FFFFFF"'), `Dark "no" must use #FFFFFF stroke (${presetId})`);
  assert.ok(noLight.svg.includes('stroke="#141414"'), `Light "no" must use #141414 stroke (${presetId})`);
  assert.ok(
    !noDark.svg.includes("rgba(") && !noLight.svg.includes("rgba("),
    `"no" must not emit translucent rim strokes (${presetId})`
  );
}

// 3. HiDPI optimum bilateral symmetry check.
{
  const arrow = buildArrowPoints(PRESETS["hidpi-optimum"]);
  const centroid = computePolygonCentroid(arrow.points);
  const nAxis = normalRight(24);

  const lRel = { x: arrow.points[1].x - arrow.hotspot.x, y: arrow.points[1].y - arrow.hotspot.y };
  const rRel = { x: arrow.points[6].x - arrow.hotspot.x, y: arrow.points[6].y - arrow.hotspot.y };
  const dLeft = Math.abs(lRel.x * nAxis.x + lRel.y * nAxis.y);
  const dRight = Math.abs(rRel.x * nAxis.x + rRel.y * nAxis.y);
  assert.ok(Math.abs(dLeft - dRight) < 1e-6, `Wing symmetry mismatch: ${dLeft} vs ${dRight}`);

  const cRel = { x: centroid.x - arrow.hotspot.x, y: centroid.y - arrow.hotspot.y };
  const cAxisOffset = Math.abs(cRel.x * nAxis.x + cRel.y * nAxis.y);
  assert.ok(cAxisOffset < 1e-6, `Centroid must lie on 24 deg bisector, offset=${cAxisOffset}`);
}

// 4. 100% DPI hybrid vertical-left and bisector invariants.
{
  const preset = PRESETS["hybrid-100"];
  const arrow = buildArrowPoints(preset);
  assert.ok(
    Math.abs(arrow.points[1].x - arrow.points[0].x) < 1e-6,
    `Hybrid left edge must be strictly vertical, dx=${Math.abs(arrow.points[1].x - arrow.points[0].x)}`
  );
  assert.equal(arrow.angles.rightAngle, preset.apexAngle);

  const stemMid = {
    x: (arrow.points[3].x + arrow.points[4].x) / 2 - arrow.hotspot.x,
    y: (arrow.points[3].y + arrow.points[4].y) / 2 - arrow.hotspot.y
  };
  const nBisector = normalRight(preset.apexAngle / 2);
  const stemBisectorOffset = Math.abs(stemMid.x * nBisector.x + stemMid.y * nBisector.y);
  assert.ok(
    stemBisectorOffset < 1e-6,
    `Hybrid stem midpoint must lie on apexAngle/2 bisector, offset=${stemBisectorOffset}`
  );
  const uBisector = unitDown(preset.apexAngle / 2);
  assert.ok(stemMid.x * uBisector.x + stemMid.y * uBisector.y > 0);
}

// 5. Hotspot scaling invariant for all 17 roles at all DPI scales.
{
  const scales = [1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
  for (const s of scales) {
    assert.ok(Number.isInteger(DEFAULT_HOTSPOT.x * s), `Default hotspot X not integer at scale ${s}`);
    assert.ok(Number.isInteger(DEFAULT_HOTSPOT.y * s), `Default hotspot Y not integer at scale ${s}`);
    for (const role of CURSOR_ROLES) {
      assert.ok(Number.isInteger(role.hotspot.x * s), `${role.id} hotspot X not integer at scale ${s}`);
      assert.ok(Number.isInteger(role.hotspot.y * s), `${role.id} hotspot Y not integer at scale ${s}`);
    }
  }
}

// 6. Ergonomic hand invariants.
{
  const arrowOpt = buildArrowPoints(PRESETS["hidpi-optimum"]);
  const arrowCentroid = computePolygonCentroid(arrowOpt.points);
  const ergo = buildHandSpec("ergonomic", PRESETS["hidpi-optimum"]);
  const classic = buildHandSpec("classic", PRESETS["hidpi-optimum"]);

  assert.deepEqual(ergo.hotspot, { x: 4, y: 4 });
  const minX = Math.min(...ergo.sampledPoints.map((pt) => pt.x));
  assert.ok(minX >= 3.8, `Ergonomic hand thumb overhang minX=${minX} < 3.8`);

  const ergoDist = Math.hypot(ergo.centroid.x - arrowCentroid.x, ergo.centroid.y - arrowCentroid.y);
  const classicDist = Math.hypot(classic.centroid.x - arrowCentroid.x, classic.centroid.y - arrowCentroid.y);
  assert.ok(ergoDist < 2.5, `Ergonomic hand centroid distance ${ergoDist} >= 2.5`);
  assert.ok(
    ergoDist < classicDist,
    `Ergonomic hand centroid distance (${ergoDist}) must be < classic (${classicDist})`
  );
}

// 7 & 8. Script parsing, portability, and strict ASCII / dash hygiene across repo files.
const filesToInspect = [
  path.join(ROOT, "src", "cursor-geometry.js"),
  path.join(ROOT, "src", "win-cursor-codec.js"),
  path.join(ROOT, "scripts", "build-cursors.mjs"),
  path.join(ROOT, "scripts", "apply-scheme.ps1"),
  path.join(ROOT, "scripts", "package-releases.py"),
  path.join(ROOT, "preview", "workbench.html"),
  path.join(ROOT, "docs", "index.html"),
  path.join(ROOT, "README.md"),
  path.join(ROOT, "CHANGELOG.md"),
  path.join(ROOT, "LICENSE"),
  path.join(ROOT, "tests", "verify-geometry.mjs"),
  path.join(ROOT, "tests", "verify-binaries.py")
];

const htmlFiles = [
  path.join(ROOT, "preview", "workbench.html"),
  path.join(ROOT, "docs", "index.html")
];

for (const filePath of htmlFiles) {
  const html = fs.readFileSync(filePath, "utf8");
  assert.ok(
    html.includes('filterUnits="userSpaceOnUse"'),
    `Missing userSpaceOnUse shadow filter in ${filePath}`
  );
  assert.ok(
    html.includes('data-spinner-arc="1"'),
    `Missing data-spinner-arc hook in ${filePath}`
  );
  assert.ok(
    !html.includes("slot.stage.innerHTML"),
    `Forbidden per-frame innerHTML teardown found in ${filePath}`
  );
  const scriptMatches = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(scriptMatches.length > 0, `Expected inline script in ${filePath}`);
  for (const m of scriptMatches) {
    new Function(m[1]);
  }
}

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const pagesNoJekyll = path.join(ROOT, "docs", ".nojekyll");
assert.ok(fs.existsSync(pagesNoJekyll), "docs/.nojekyll must exist for GitHub Pages");

const pagesHtml = fs.readFileSync(path.join(ROOT, "docs", "index.html"), "utf8");
const requiredPageMarkers = [
  "https://github.com/scorpion421/Axis-Cursors",
  "https://github.com/scorpion421/Axis-Cursors/releases/latest",
  `https://github.com/scorpion421/Axis-Cursors/releases/download/v${pkg.version}/Axis-Dark-HiDPI-v${pkg.version}.zip`,
  `https://github.com/scorpion421/Axis-Cursors/releases/download/v${pkg.version}/Axis-Light-HiDPI-v${pkg.version}.zip`,
  `https://github.com/scorpion421/Axis-Cursors/releases/download/v${pkg.version}/Axis-Dark-Hybrid100-v${pkg.version}.zip`,
  `https://github.com/scorpion421/Axis-Cursors/releases/download/v${pkg.version}/Axis-Light-Hybrid100-v${pkg.version}.zip`,
  `https://github.com/scorpion421/Axis-Cursors/releases/download/v${pkg.version}/Axis-Cursors-All-Variants-v${pkg.version}.zip`,
  `https://github.com/scorpion421/Axis-Cursors/releases/download/v${pkg.version}/SHA256SUMS.txt`,
  'id="workbench"',
  'id="compare-grid"',
  'id="gallery-grid"',
  'id="testpad-grid"',
  'id="json-output"'
];
for (const marker of requiredPageMarkers) {
  assert.ok(pagesHtml.includes(marker), `docs/index.html is missing required marker: ${marker}`);
}

const forbiddenLocalPaths = [
  "C:" + "/Users/",
  "C:" + "\\Users\\",
  ".gemini" + "/antigravity"
];

for (const filePath of filesToInspect) {
  const content = fs.readFileSync(filePath, "utf8");
  assert.ok(!content.includes("\u2014"), `Forbidden em-dash found in ${filePath}`);
  assert.ok(!content.includes("\u2013"), `Forbidden en-dash found in ${filePath}`);
  for (const bad of forbiddenLocalPaths) {
    assert.ok(!content.includes(bad), `Hardcoded local developer path (${bad}) found in ${filePath}`);
  }
  for (let i = 0; i < content.length; i++) {
    const code = content.charCodeAt(i);
    assert.ok(
      code <= 0x7f,
      `Non-ASCII character (U+${code.toString(16).toUpperCase()}) at index ${i} in ${filePath}`
    );
  }
}

console.log(
  `PASS: verified ${svgCheckCount} SVG variants across all 17 roles, symmetry/hybrid/hand invariants, inline scripts, and ASCII hygiene across ${filesToInspect.length} files.`
);
