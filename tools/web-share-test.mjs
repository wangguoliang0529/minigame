import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromePath, projectFileUrl, projectPath, projectRoot } from "./test-paths.mjs";

const CHROME = chromePath;
const TEST_RUN_ID = `${process.pid}-${Date.now()}`;
const CHROME_PORT = 9400 + Math.floor(Math.random() * 150);
const PREVIEW_PORT = 4200 + Math.floor(Math.random() * 150);
const BASE_URL = `http://127.0.0.1:${PREVIEW_PORT}/games/neon-serpent/index.html`;
const FILE_URL = projectFileUrl("release", "wechat-web", "games", "neon-serpent", "index.html");
const PROFILE = join(tmpdir(), `neon-serpent-web-share-cdp-${TEST_RUN_ID}`);
const EVIDENCE_DIR = projectPath("docs", "qa-evidence");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const preview = spawn(process.execPath, ["tools/serve-wechat-web.mjs"], {
  cwd: projectRoot,
  env: { ...process.env, PORT: String(PREVIEW_PORT) },
  stdio: ["ignore", "ignore", "inherit"]
});

const chrome = spawn(CHROME, [
  "--headless=new",
  "--disable-gpu",
  "--no-sandbox",
  "--no-first-run",
  "--no-default-browser-check",
  `--remote-debugging-port=${CHROME_PORT}`,
  `--user-data-dir=${PROFILE}`,
  "about:blank"
], { stdio: ["ignore", "ignore", "ignore"] });

async function waitForUrl(url, attempts = 100) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return response;
    } catch {
      // Service is still starting.
    }
    await sleep(100);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function createCdp(url) {
  const socket = new WebSocket(url);
  let id = 0;
  const pending = new Map();
  const listeners = new Map();

  socket.addEventListener("message", (event) => {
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

  const ready = new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  return {
    socket,
    ready,
    send(method, params = {}) {
      return new Promise((resolve, reject) => {
        id += 1;
        const requestId = id;
        pending.set(requestId, { resolve, reject });
        socket.send(JSON.stringify({ id: requestId, method, params }));
      });
    },
    once(method) {
      return new Promise((resolve) => {
        const handler = (params) => {
          listeners.set(method, (listeners.get(method) || []).filter((item) => item !== handler));
          resolve(params);
        };
        listeners.set(method, [...(listeners.get(method) || []), handler]);
      });
    },
    on(method, handler) {
      listeners.set(method, [...(listeners.get(method) || []), handler]);
    }
  };
}

async function evaluate(cdp, expression, userGesture = false) {
  const result = await cdp.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  }
  return result.result.value;
}

async function navigate(cdp, url) {
  const loaded = cdp.once("Page.loadEventFired");
  await cdp.send("Page.navigate", { url });
  await loaded;
  await sleep(350);
}

async function clickSelector(cdp, selector) {
  const found = await evaluate(cdp, `(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!element) return false;
    element.click();
    return true;
  })()`, true);
  if (!found) throw new Error(`Missing click target: ${selector}`);
  await sleep(250);
}

async function screenshot(cdp, name) {
  const result = await cdp.send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false
  });
  await writeFile(join(EVIDENCE_DIR, name), Buffer.from(result.data, "base64"));
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

let cdp;

try {
  await rm(PROFILE, { recursive: true, force: true });
  await mkdir(EVIDENCE_DIR, { recursive: true });
  await waitForUrl(BASE_URL);
  const targetsResponse = await waitForUrl(`http://127.0.0.1:${CHROME_PORT}/json/list`);
  const targets = await targetsResponse.json();
  const page = targets.find((target) => target.type === "page");
  assert(page?.webSocketDebuggerUrl, "No Chrome page target");

  cdp = createCdp(page.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Log.enable");
  await cdp.send("Network.enable");

  const consoleErrors = [];
  cdp.on("Runtime.exceptionThrown", (params) => {
    consoleErrors.push(params.exceptionDetails?.text || "Unhandled exception");
  });
  cdp.on("Log.entryAdded", (params) => {
    if (params.entry?.level === "error") consoleErrors.push(params.entry.text);
  });

  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false
  });
  console.log("Testing desktop HTTP production entry");
  await navigate(cdp, BASE_URL);
  const desktop = await evaluate(cdp, `(() => {
    const share = document.querySelector("#shareButton");
    const rect = share.getBoundingClientRect();
    return {
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.content,
      shareVisible: !share.hidden,
      shareRect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
      testBridge: typeof window.__neonSerpentTest,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth,
      externalResources: performance.getEntriesByType("resource")
        .map((entry) => entry.name)
        .filter((resource) => new URL(resource).origin !== location.origin)
    };
  })()`);
  const originalUserAgent = await evaluate(cdp, "navigator.userAgent");
  assert(desktop.shareVisible, "Share button is not visible on HTTP page");
  assert(desktop.testBridge === "undefined", "Production entry exposes the test bridge");
  assert(desktop.description?.includes("进阶贪吃蛇游戏"), "Description metadata missing");
  assert(desktop.scrollWidth <= desktop.innerWidth, "Desktop page has horizontal overflow");
  assert(desktop.externalResources.length === 0, "Production page loaded external resources");
  await screenshot(cdp, "web-share-desktop.png");

  await clickSelector(cdp, "#startButton");
  const desktopGameplay = await evaluate(cdp, `({
    overlayHidden: document.querySelector("#overlay").hidden,
    state: window.__neonSerpentTest ? window.__neonSerpentTest.snapshot().state : "running",
    score: document.querySelector("#scoreValue").textContent
  })`);
  assert(desktopGameplay.overlayHidden && desktopGameplay.score === "000000", "Core game did not start");

  const testUrl = `${BASE_URL}?test=1#private-fragment`;
  console.log("Testing clipboard and native-share fallback URL");
  await navigate(cdp, testUrl);
  const testState = await evaluate(cdp, `({
    bridge: typeof window.__neonSerpentTest,
    share: window.__neonSerpentTest.shareState()
  })`);
  assert(testState.bridge === "object", "Test bridge missing with ?test=1");
  assert(testState.share.url === BASE_URL, `Shared URL not sanitized: ${testState.share.url}`);

  await evaluate(cdp, `(() => {
    window.__copiedShareUrl = "";
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: undefined
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (value) => {
          window.__copiedShareUrl = value;
        }
      }
    });
  })()`);
  await clickSelector(cdp, "#shareButton");
  const copyResult = await evaluate(cdp, `({
    copied: window.__copiedShareUrl,
    toast: document.querySelector("#toast").textContent
  })`);
  assert(copyResult.copied === BASE_URL, `Clipboard URL incorrect: ${JSON.stringify(copyResult)}`);
  assert(copyResult.toast.includes("已复制"), "Copy success feedback missing");

  await evaluate(cdp, `Object.defineProperty(navigator, "share", {
    configurable: true,
    value: async (payload) => { window.__sharePayload = payload; }
  })`);
  await clickSelector(cdp, "#shareButton");
  const nativeShare = await evaluate(cdp, `({
    payload: window.__sharePayload,
    toast: document.querySelector("#toast").textContent
  })`);
  assert(nativeShare.payload?.url === BASE_URL, "Native share payload URL was not sanitized");
  assert(nativeShare.toast.includes("系统分享"), "Native share completion feedback missing");

  const wechatUa = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Mobile Safari/537.36 MicroMessenger/8.0.50";
  console.log("Testing WeChat user-agent share guidance");
  await cdp.send("Network.setUserAgentOverride", { userAgent: wechatUa });
  await navigate(cdp, `${BASE_URL}?test=1&wechat=1#private-fragment`);
  console.log("Testing WeChat clipboard fallback");
  await evaluate(cdp, `(() => {
    window.__copiedShareUrl = "";
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (value) => {
          window.__copiedShareUrl = value;
        }
      }
    });
  })()`);
  await clickSelector(cdp, "#shareButton");
  const wechatShare = await evaluate(cdp, `({
    toast: document.querySelector("#toast").textContent,
    copied: window.__copiedShareUrl,
    share: window.__neonSerpentTest.shareState()
  })`);
  assert(wechatShare.share.wechat === true, "WeChat browser detection failed");
  assert(wechatShare.copied === `${BASE_URL}?wechat=1`, "WeChat copy fallback URL was not sanitized");
  assert(wechatShare.toast.includes("右上角菜单"), "WeChat share guidance missing");
  assert(!wechatShare.toast.includes("已分享"), "WeChat path falsely reports a completed share");
  await cdp.send("Network.setUserAgentOverride", { userAgent: originalUserAgent });

  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 375,
    height: 812,
    deviceScaleFactor: 1,
    mobile: true,
    screenWidth: 375,
    screenHeight: 812
  });
  await navigate(cdp, BASE_URL);
  const mobile = await evaluate(cdp, `(() => {
    const share = document.querySelector("#shareButton").getBoundingClientRect();
    return {
      innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      share: { left: share.left, right: share.right },
      dpad: getComputedStyle(document.querySelector(".mobile-controls")).display,
      modes: [...document.querySelectorAll(".mode-card")].map((card) => {
        const rect = card.getBoundingClientRect();
        return { left: rect.left, right: rect.right };
      }),
      testBridge: typeof window.__neonSerpentTest
    };
  })()`);
  assert(mobile.scrollWidth <= mobile.innerWidth, `Mobile page overflows: ${JSON.stringify(mobile)}`);
  assert(mobile.share.left >= 0 && mobile.share.right <= mobile.innerWidth, "Mobile share button overflows");
  assert(mobile.dpad === "grid", "Mobile D-pad missing");
  assert(mobile.modes.every((rect) => rect.left >= 0 && rect.right <= mobile.innerWidth), "Mobile mode cards overflow");
  assert(mobile.testBridge === "undefined", "Mobile production entry exposes test bridge");
  await screenshot(cdp, "web-share-mobile.png");

  await navigate(cdp, FILE_URL);
  const offline = await evaluate(cdp, `({
    shareHidden: document.querySelector("#shareButton").hidden,
    menuVisible: !document.querySelector("#menuScreen").hidden,
    testBridge: typeof window.__neonSerpentTest
  })`);
  assert(offline.shareHidden, "Share button should be hidden for file:// usage");
  assert(offline.menuVisible, "Offline menu failed to load");
  await clickSelector(cdp, "#startButton");
  const offlineStarted = await evaluate(cdp, `document.querySelector("#overlay").hidden`);
  assert(offlineStarted, "Offline game failed to start");

  assert(consoleErrors.length === 0, `Console errors: ${JSON.stringify(consoleErrors)}`);
  const results = {
    passed: true,
    testedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    desktop,
    desktopGameplay,
    testState,
    copyResult,
    nativeShare,
    wechatShare,
    mobile,
    offline,
    consoleErrors
  };
  await writeFile(join(EVIDENCE_DIR, "web-share-dev-results.json"), JSON.stringify(results, null, 2), "utf8");
  console.log(JSON.stringify(results, null, 2));
} finally {
  try {
    cdp?.socket.close();
  } catch {
    // Ignore shutdown errors.
  }
  chrome.kill();
  preview.kill();
}
