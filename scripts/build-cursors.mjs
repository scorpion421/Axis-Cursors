import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CURSOR_ROLES, PRESETS, VIEWBOX_SIZE, buildCursorSvg } from "../src/cursor-geometry.js";
import { encodeAni, encodeCur } from "../src/win-cursor-codec.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIST_DIR = path.join(ROOT, "dist");

const STATIC_SIZES = [32, 40, 48, 64, 96, 128];
const ANIMATED_SIZES = [32, 48, 64, 96];

const SCHEMES = [
  { name: "Axis-Dark-HiDPI", displayName: "Axis Dark HiDPI", presetId: "hidpi-optimum", themeId: "dark" },
  { name: "Axis-Light-HiDPI", displayName: "Axis Light HiDPI", presetId: "hidpi-optimum", themeId: "light" },
  { name: "Axis-Dark-Hybrid100", displayName: "Axis Dark Hybrid 100", presetId: "hybrid-100", themeId: "dark" },
  { name: "Axis-Light-Hybrid100", displayName: "Axis Light Hybrid 100", presetId: "hybrid-100", themeId: "light" }
];

function findBrowserExecutable() {
  const candidates = [
    process.env.CURSOR_BROWSER,
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error("Could not find msedge.exe or chrome.exe for headless SVG rasterization");
}

function launchHeadlessBrowser(exePath, userDataDir) {
  return new Promise((resolve, reject) => {
    const args = [
      "--headless=new",
      "--disable-gpu",
      "--remote-debugging-port=0",
      "--no-first-run",
      "--no-default-browser-check",
      `--user-data-dir=${userDataDir}`,
      "about:blank"
    ];
    const proc = spawn(exePath, args, { stdio: ["ignore", "ignore", "pipe"] });
    const portFile = path.join(userDataDir, "DevToolsActivePort");
    let stderrBuf = "";
    let settled = false;

    const cleanupTimers = (pollTimer, timeoutTimer) => {
      clearInterval(pollTimer);
      clearTimeout(timeoutTimer);
    };

    const timeoutTimer = setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanupTimers(pollTimer, timeoutTimer);
        try { proc.kill("SIGKILL"); } catch {}
        reject(new Error(`Timed out waiting for DevToolsActivePort. stderr: ${stderrBuf}`));
      }
    }, 15000);

    const pollTimer = setInterval(() => {
      if (settled) return;
      if (fs.existsSync(portFile)) {
        try {
          const lines = fs.readFileSync(portFile, "utf8").trim().split(/\r?\n/);
          const port = Number(lines[0]);
          const wsPath = lines[1];
          if (port > 0 && wsPath) {
            settled = true;
            cleanupTimers(pollTimer, timeoutTimer);
            resolve({ proc, port, browserWsUrl: `ws://127.0.0.1:${port}${wsPath}` });
          }
        } catch {}
      }
    }, 50);

    proc.stderr.on("data", (chunk) => {
      stderrBuf += chunk.toString("utf8");
      const m = stderrBuf.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:(\d+)(\/[^\s]+))/);
      if (m && !settled) {
        settled = true;
        cleanupTimers(pollTimer, timeoutTimer);
        resolve({ proc, port: Number(m[2]), browserWsUrl: m[1] });
      }
    });

    proc.on("exit", (code) => {
      if (code && code !== 0 && !settled) {
        settled = true;
        cleanupTimers(pollTimer, timeoutTimer);
        reject(new Error(`Headless browser exited with error code ${code}. stderr: ${stderrBuf}`));
      }
    });
  });
}

async function closeBrowserCdp(browserWsUrl) {
  try {
    const ws = new WebSocket(browserWsUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", reject, { once: true });
    });
    ws.send(JSON.stringify({ id: 1, method: "Browser.close", params: {} }));
    await new Promise((r) => setTimeout(r, 150));
    ws.close();
  } catch {}
}

async function connectPageCdp(port) {
  const listRes = await fetch(`http://127.0.0.1:${port}/json/list`);
  const targets = await listRes.json();
  let pageTarget = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
  if (!pageTarget) {
    const newRes = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" });
    pageTarget = await newRes.json();
  }
  if (!pageTarget || !pageTarget.webSocketDebuggerUrl) {
    throw new Error("Failed to acquire CDP page WebSocket URL");
  }

  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", (ev) => reject(new Error(`WebSocket error: ${ev.message || "unknown"}`)), {
      once: true
    });
  });

  let nextId = 1;
  const pending = new Map();
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data.toString());
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`CDP error: ${msg.error.message}`));
      else resolve(msg.result);
    }
  });

  const call = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

  await call("Runtime.enable");
  await call("Runtime.evaluate", {
    expression: `
      window.__rasterBatch = async (items) => {
        const results = [];
        for (const item of items) {
          const img = new Image();
          await new Promise((res, rej) => {
            img.onload = res;
            img.onerror = () => rej(new Error("SVG load error"));
            img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(item.svg);
          });
          const perSize = [];
          for (const sz of item.sizes) {
            const canvas = document.createElement("canvas");
            canvas.width = sz;
            canvas.height = sz;
            const ctx = canvas.getContext("2d");
            ctx.clearRect(0, 0, sz, sz);
            ctx.drawImage(img, 0, 0, sz, sz);
            const data = ctx.getImageData(0, 0, sz, sz).data;
            let bin = "";
            const chunk = 0x8000;
            for (let i = 0; i < data.length; i += chunk) {
              bin += String.fromCharCode.apply(null, data.subarray(i, i + chunk));
            }
            perSize.push({ size: sz, rgbaB64: btoa(bin) });
          }
          results.push(perSize);
        }
        return JSON.stringify(results);
      };
      true;
    `,
    returnByValue: true
  });

  return {
    async rasterBatch(items) {
      const res = await call("Runtime.evaluate", {
        expression: `window.__rasterBatch(${JSON.stringify(items)})`,
        awaitPromise: true,
        returnByValue: true
      });
      if (res.exceptionDetails) {
        throw new Error(`Browser raster exception: ${JSON.stringify(res.exceptionDetails)}`);
      }
      return JSON.parse(res.result.value);
    },
    close() {
      try { ws.close(); } catch {}
    }
  };
}

function scaledHotspot(logicalHotspot, pxSize) {
  const scale = pxSize / VIEWBOX_SIZE;
  return {
    hotspotX: Math.round(logicalHotspot.x * scale),
    hotspotY: Math.round(logicalHotspot.y * scale)
  };
}

function buildInstallInf(scheme) {
  const mapByReg = Object.fromEntries(CURSOR_ROLES.map((r) => [r.regKey, r.file]));
  const lines = [
    "[Version]",
    'signature="$CHICAGO$"',
    "",
    "[DefaultInstall]",
    "CopyFiles = Scheme.Cur",
    "AddReg    = Scheme.Reg",
    "",
    "[DestinationDirs]",
    'Scheme.Cur = 10,"%CUR_DIR%"',
    "",
    "[Scheme.Reg]",
    'HKCU,"Control Panel\\Cursors\\Schemes","%SCHEME_NAME%",,"%10%\\%CUR_DIR%\\%pointer%,%10%\\%CUR_DIR%\\%help%,%10%\\%CUR_DIR%\\%work%,%10%\\%CUR_DIR%\\%busy%,%10%\\%CUR_DIR%\\%cross%,%10%\\%CUR_DIR%\\%text%,%10%\\%CUR_DIR%\\%hand%,%10%\\%CUR_DIR%\\%unavailiable%,%10%\\%CUR_DIR%\\%vert%,%10%\\%CUR_DIR%\\%horz%,%10%\\%CUR_DIR%\\%dgn1%,%10%\\%CUR_DIR%\\%dgn2%,%10%\\%CUR_DIR%\\%move%,%10%\\%CUR_DIR%\\%alternate%,%10%\\%CUR_DIR%\\%link%,%10%\\%CUR_DIR%\\%pin%,%10%\\%CUR_DIR%\\%person%"',
    "",
    "[Scheme.Cur]",
    ...CURSOR_ROLES.map((r) => `"${r.file}"`),
    "",
    "[Strings]",
    `CUR_DIR       = "Cursors\\${scheme.name}"`,
    `SCHEME_NAME   = "${scheme.displayName}"`,
    `pointer       = "${mapByReg.Arrow}"`,
    `help          = "${mapByReg.Help}"`,
    `work          = "${mapByReg.AppStarting}"`,
    `busy          = "${mapByReg.Wait}"`,
    `cross         = "${mapByReg.Crosshair}"`,
    `text          = "${mapByReg.IBeam}"`,
    `hand          = "${mapByReg.NWPen}"`,
    `unavailiable  = "${mapByReg.No}"`,
    `vert          = "${mapByReg.SizeNS}"`,
    `horz          = "${mapByReg.SizeWE}"`,
    `dgn1          = "${mapByReg.SizeNWSE}"`,
    `dgn2          = "${mapByReg.SizeNESW}"`,
    `move          = "${mapByReg.SizeAll}"`,
    `alternate     = "${mapByReg.UpArrow}"`,
    `link          = "${mapByReg.Hand}"`,
    `pin           = "${mapByReg.Pin}"`,
    `person        = "${mapByReg.Person}"`,
    ""
  ];
  return lines.join("\r\n");
}

async function buildAllSchemes() {
  const exePath = findBrowserExecutable();
  const tempProfile = fs.mkdtempSync(path.join(os.tmpdir(), "axis-cursor-edge-"));
  const { proc, port, browserWsUrl } = await launchHeadlessBrowser(exePath, tempProfile);
  let cdp = null;

  try {
    cdp = await connectPageCdp(port);
    fs.mkdirSync(DIST_DIR, { recursive: true });

    for (const scheme of SCHEMES) {
      const schemeDir = path.join(DIST_DIR, scheme.name);
      fs.mkdirSync(schemeDir, { recursive: true });
      const preset = PRESETS[scheme.presetId];
      const manifestEntries = [];

      // Static .cur files in batches of 3 roles.
      const staticRoles = CURSOR_ROLES.filter((r) => !r.animated);
      for (let i = 0; i < staticRoles.length; i += 3) {
        const chunk = staticRoles.slice(i, i + 3);
        const batchInput = chunk.map((role) => {
          const built = buildCursorSvg(role.id, preset, scheme.themeId, {
            size: 128,
            showGuides: false,
            showShadow: true,
            uid: `${scheme.name}-${role.id}`
          });
          return { role, built, svg: built.svg, sizes: STATIC_SIZES };
        });

        const rastered = await cdp.rasterBatch(batchInput.map((b) => ({ svg: b.svg, sizes: b.sizes })));
        for (let idx = 0; idx < chunk.length; idx++) {
          const { role, built } = batchInput[idx];
          const frames = rastered[idx].map((entry) => {
            const { hotspotX, hotspotY } = scaledHotspot(built.hotspot, entry.size);
            return {
              width: entry.size,
              height: entry.size,
              hotspotX,
              hotspotY,
              rgba: Buffer.from(entry.rgbaB64, "base64")
            };
          });
          const curBuf = encodeCur(frames);
          fs.writeFileSync(path.join(schemeDir, role.file), curBuf);
          manifestEntries.push({
            id: role.id,
            regKey: role.regKey,
            file: role.file,
            animated: false,
            sizes: STATIC_SIZES,
            logicalHotspot: built.hotspot,
            bytes: curBuf.length
          });
        }
      }

      // Animated .ani files in 6-frame chunks.
      const animRoles = CURSOR_ROLES.filter((r) => r.animated);
      for (const role of animRoles) {
        const frameCount = role.frames || 30;
        const jiffies = role.jiffies || 2;
        const curFrames = [];
        let logicalHotspot = role.hotspot;

        for (let fStart = 0; fStart < frameCount; fStart += 6) {
          const fEnd = Math.min(frameCount, fStart + 6);
          const batchInput = [];
          for (let f = fStart; f < fEnd; f++) {
            const built = buildCursorSvg(role.id, preset, scheme.themeId, {
              size: 128,
              showGuides: false,
              showShadow: true,
              frameIndex: f,
              frameCount,
              uid: `${scheme.name}-${role.id}-f${f}`
            });
            logicalHotspot = built.hotspot;
            batchInput.push({ svg: built.svg, sizes: ANIMATED_SIZES, hotspot: built.hotspot });
          }

          const rastered = await cdp.rasterBatch(batchInput.map((b) => ({ svg: b.svg, sizes: b.sizes })));
          for (let idx = 0; idx < batchInput.length; idx++) {
            const framesForSingleCur = rastered[idx].map((entry) => {
              const { hotspotX, hotspotY } = scaledHotspot(batchInput[idx].hotspot, entry.size);
              return {
                width: entry.size,
                height: entry.size,
                hotspotX,
                hotspotY,
                rgba: Buffer.from(entry.rgbaB64, "base64")
              };
            });
            curFrames.push(encodeCur(framesForSingleCur));
          }
        }

        const aniBuf = encodeAni({
          frames: curFrames,
          jiffies,
          title: `${scheme.displayName} - ${role.label}`,
          author: "Antigravity"
        });
        fs.writeFileSync(path.join(schemeDir, role.file), aniBuf);
        manifestEntries.push({
          id: role.id,
          regKey: role.regKey,
          file: role.file,
          animated: true,
          frameCount,
          jiffies,
          sizes: ANIMATED_SIZES,
          logicalHotspot,
          bytes: aniBuf.length
        });
      }

      fs.writeFileSync(path.join(schemeDir, "Install.inf"), buildInstallInf(scheme), "ascii");
      fs.writeFileSync(
        path.join(schemeDir, "manifest.json"),
        JSON.stringify(
          {
            scheme: scheme.name,
            displayName: scheme.displayName,
            presetId: scheme.presetId,
            themeId: scheme.themeId,
            cursors: manifestEntries
          },
          null,
          2
        ) + "\n",
        "utf8"
      );

      console.log(`Built ${scheme.name}: ${manifestEntries.length} cursors + Install.inf`);
    }
  } finally {
    if (cdp) cdp.close();
    await closeBrowserCdp(browserWsUrl);
    try { proc.kill("SIGKILL"); } catch {}
    await new Promise((r) => setTimeout(r, 350));
    try { fs.rmSync(tempProfile, { recursive: true, force: true }); } catch {}
  }
}

buildAllSchemes().catch((err) => {
  console.error(err);
  process.exit(1);
});
