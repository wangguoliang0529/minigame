import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const chromePath = process.env.CHROME_PATH
  || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const args = process.argv.slice(2);

function argument(name, fallback = "") {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
}

const baseUrlArg = argument("--base-url");
const label = argument("--label", "local");
const outputPath = resolve(projectRoot, argument("--output", "docs/fit-github-evidence/layout-fit.json"));
const evidenceDir = resolve(
  projectRoot,
  argument("--evidence-dir", "docs/fit-github-evidence")
);
const rootUrl = baseUrlArg
  ? new URL(baseUrlArg)
  : new URL(pathToFileURL(join(projectRoot, "index.html")).href);
const gameUrl = baseUrlArg
  ? new URL("games/neon-serpent/index.html", rootUrl.href.endsWith("/") ? rootUrl.href : `${rootUrl.href}/`)
  : new URL(pathToFileURL(join(projectRoot, "games/neon-serpent/index.html")).href);
const stickUrl = baseUrlArg
  ? new URL("games/stickman-breakout/index.html", rootUrl.href.endsWith("/") ? rootUrl.href : `${rootUrl.href}/`)
  : new URL(pathToFileURL(join(projectRoot, "games/stickman-breakout/index.html")).href);
const debugPort = 9700 + Math.floor(Math.random() * 180);
const profileDir = join(tmpdir(), `funpocket-layout-${process.pid}-${Date.now()}`);
const sleep = ms => new Promise(resolveDelay => setTimeout(resolveDelay, ms));
const results = [];
const consoleErrors = [];

const chrome = spawn(chromePath, [
  "--headless=new",
  "--disable-gpu",
  "--no-sandbox",
  "--no-first-run",
  "--no-default-browser-check",
  `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=${profileDir}`,
  "about:blank"
], { stdio: ["ignore", "ignore", "ignore"] });

async function waitForDebugger() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      if (response.ok) return await response.json();
    } catch {
      // Chrome may still be starting.
    }
    await sleep(100);
  }
  throw new Error("Chrome DevTools endpoint did not become ready");
}

function createCdp(url) {
  const socket = new WebSocket(url);
  let nextId = 0;
  const pending = new Map();
  const listeners = new Map();

  socket.addEventListener("message", event => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const request = pending.get(message.id);
      if (!request) return;
      pending.delete(message.id);
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result);
      return;
    }
    for (const listener of listeners.get(message.method) || []) listener(message.params);
  });

  const ready = new Promise((resolveReady, rejectReady) => {
    socket.addEventListener("open", resolveReady, { once: true });
    socket.addEventListener("error", rejectReady, { once: true });
  });

  return {
    socket,
    ready,
    send(method, params = {}) {
      return new Promise((resolveRequest, rejectRequest) => {
        const id = ++nextId;
        pending.set(id, { resolve: resolveRequest, reject: rejectRequest });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
    once(method) {
      return new Promise(resolveEvent => {
        const handler = params => {
          listeners.set(method, (listeners.get(method) || []).filter(item => item !== handler));
          resolveEvent(params);
        };
        listeners.set(method, [...(listeners.get(method) || []), handler]);
      });
    },
    on(method, handler) {
      listeners.set(method, [...(listeners.get(method) || []), handler]);
    }
  };
}

async function evaluate(cdp, expression) {
  const response = await cdp.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true
  });
  if (response.exceptionDetails) {
    throw new Error(response.exceptionDetails.text || "Runtime evaluation failed");
  }
  return response.result.value;
}

async function navigate(cdp, url) {
  const loaded = cdp.once("Page.loadEventFired");
  await cdp.send("Page.navigate", { url: url.href });
  await loaded;
  await sleep(350);
}

async function screenshot(cdp, name) {
  const shot = await cdp.send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false
  });
  await writeFile(join(evidenceDir, name), Buffer.from(shot.data, "base64"));
}

function portalMeasurement(cdp, state) {
  return evaluate(cdp, `(() => {
    const rect = selector => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return {
        top: box.top,
        bottom: box.bottom,
        left: box.left,
        right: box.right,
        width: box.width,
        height: box.height
      };
    };
    return {
      state: ${JSON.stringify(state)},
      url: location.href,
      title: document.title,
      viewport: { width: innerWidth, height: innerHeight },
      scrollY,
      scrollHeight: document.documentElement.scrollHeight,
      scrollWidth: document.documentElement.scrollWidth,
      card: rect('button.game-card[data-kind="playable"]'),
      selectionPanel: rect('#selectionPanel'),
      startButton: rect('#startButton'),
      startDisabled: document.querySelector('#startButton')?.disabled,
      library: rect('#library')
    };
  })()`);
}

function gameMeasurement(cdp) {
  return evaluate(cdp, `(() => {
    const rect = selector => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return {
        top: box.top,
        bottom: box.bottom,
        left: box.left,
        right: box.right,
        width: box.width,
        height: box.height
      };
    };
    return {
      url: location.href,
      title: document.title,
      viewport: { width: innerWidth, height: innerHeight },
      scrollY,
      scrollHeight: document.documentElement.scrollHeight,
      scrollWidth: document.documentElement.scrollWidth,
      canvasFrame: rect('#canvasFrame'),
      scoreStrip: rect('.score-strip'),
      sidePanel: rect('.side-panel'),
      homeButton: rect('#homeButton'),
      homeLabel: document.querySelector('#homeButton')?.getAttribute('aria-label') || document.querySelector('#homeButton')?.textContent.trim()
    };
  })()`);
}

function stickmanMeasurement(cdp) {
  return evaluate(cdp, `(() => {
    const rect = selector => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return {
        top: box.top,
        bottom: box.bottom,
        left: box.left,
        right: box.right,
        width: box.width,
        height: box.height
      };
    };
    return {
      url: location.href,
      title: document.title,
      viewport: { width: innerWidth, height: innerHeight },
      scrollY,
      scrollHeight: document.documentElement.scrollHeight,
      scrollWidth: document.documentElement.scrollWidth,
      canvasFrame: rect('#stageShell'),
      hud: rect('.hud'),
      topbar: rect('.topbar'),
      hint: rect('.bottom-hint'),
      overlay: rect('#overlay')
    };
  })()`);
}

function insideViewport(rect, viewport) {
  return Boolean(rect)
    && rect.top >= -0.5
    && rect.bottom <= viewport.height + 0.5
    && rect.left >= -0.5
    && rect.right <= viewport.width + 0.5;
}

let cdp;

try {
  await rm(profileDir, { recursive: true, force: true });
  await mkdir(evidenceDir, { recursive: true });
  await mkdir(dirname(outputPath), { recursive: true });
  const targets = await waitForDebugger();
  const page = targets.find(target => target.type === "page");
  if (!page?.webSocketDebuggerUrl) throw new Error("No page target found");

  cdp = createCdp(page.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Log.enable");
  cdp.on("Runtime.exceptionThrown", params => {
    consoleErrors.push(params.exceptionDetails?.text || "Unhandled exception");
  });
  cdp.on("Log.entryAdded", params => {
    if (params.entry?.level === "error") consoleErrors.push(params.entry.text);
  });

  for (const viewport of [
    { name: "desktop-1280x800", width: 1280, height: 800 },
    { name: "desktop-1366x768", width: 1366, height: 768 }
  ]) {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: 1,
      mobile: false
    });

    await navigate(cdp, rootUrl);
    const portalInitial = await portalMeasurement(cdp, "initial");
    await evaluate(cdp, `document.querySelector('button.game-card[data-kind="playable"]').click()`);
    await sleep(500);
    const portalSelected = await portalMeasurement(cdp, "selected");
    if (label !== "before") await screenshot(cdp, `portal-${viewport.name}.png`);

    await navigate(cdp, gameUrl);
    const game = await gameMeasurement(cdp);
    if (label !== "before") await screenshot(cdp, `game-${viewport.name}.png`);

    await navigate(cdp, stickUrl);
    const stickman = await stickmanMeasurement(cdp);
    if (label !== "before") await screenshot(cdp, `stickman-${viewport.name}.png`);

    const portalCardPass = insideViewport(portalInitial.card, portalInitial.viewport);
    const portalStartPass = !portalSelected.startDisabled
      && insideViewport(portalSelected.startButton, portalSelected.viewport);
    const gameCanvasPass = insideViewport(game.canvasFrame, game.viewport)
      && game.canvasFrame
      && Math.abs(game.canvasFrame.width - game.canvasFrame.height) <= 1
      && game.canvasFrame.width >= 520;
    const gameNoOverflowPass = game.scrollHeight <= game.viewport.height + 1;
    const stickmanCanvasPass = insideViewport(stickman.canvasFrame, stickman.viewport)
      && stickman.canvasFrame
      && Math.abs(stickman.canvasFrame.width / stickman.canvasFrame.height - 16 / 9) <= 0.03
      && stickman.canvasFrame.width >= 520;
    const stickmanNoOverflowPass = stickman.scrollHeight <= stickman.viewport.height + 1;
    const noHorizontalOverflowPass = portalInitial.scrollWidth <= portalInitial.viewport.width
      && portalSelected.scrollWidth <= portalSelected.viewport.width
      && game.scrollWidth <= game.viewport.width
      && stickman.scrollWidth <= stickman.viewport.width;

    results.push({
      viewport,
      portalInitial,
      portalSelected,
      game,
      stickman,
      checks: {
        portalCardInFirstViewport: portalCardPass,
        portalStartInFirstViewport: portalStartPass,
        gameCanvasFullyVisible: Boolean(gameCanvasPass),
        gameNoVerticalOverflow: gameNoOverflowPass,
        stickmanCanvasFullyVisible: Boolean(stickmanCanvasPass),
        stickmanNoVerticalOverflow: stickmanNoOverflowPass,
        noHorizontalOverflow: noHorizontalOverflowPass
      },
      passed: portalCardPass
        && portalStartPass
        && gameCanvasPass
        && gameNoOverflowPass
        && stickmanCanvasPass
        && stickmanNoOverflowPass
        && noHorizontalOverflowPass
    });
  }

  const summary = {
    total: results.length,
    passed: results.filter(item => item.passed).length,
    failed: results.filter(item => !item.passed).length
  };
  const output = {
    generatedAt: new Date().toISOString(),
    label,
    rootUrl: rootUrl.href,
    gameUrl: gameUrl.href,
    stickUrl: stickUrl.href,
    summary,
    results,
    consoleErrors
  };
  await writeFile(outputPath, `${JSON.stringify(output, null, 2)}\n`, "utf8");
  console.log(JSON.stringify({ output: outputPath, summary, consoleErrors }, null, 2));
  process.exitCode = summary.failed || consoleErrors.length ? 1 : 0;
} finally {
  try {
    cdp?.socket.close();
  } catch {
    // Ignore shutdown errors.
  }
  chrome.kill();
  await sleep(200);
  await rm(profileDir, { recursive: true, force: true }).catch(() => {});
}
