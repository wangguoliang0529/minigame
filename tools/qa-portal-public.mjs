import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromePath, projectPath } from "./test-paths.mjs";

const CHROME = chromePath;
const ROOT_URL = "https://uneven-firefly-d8gfbhacf285db779-1550719633.tcloudbaseapp.com/?v=1117";
const ROOT_PLAIN = "https://uneven-firefly-d8gfbhacf285db779-1550719633.tcloudbaseapp.com/";
const GAME_URL = "https://uneven-firefly-d8gfbhacf285db779-1550719633.tcloudbaseapp.com/games/neon-serpent/index.html";
const PORT = 9620 + Math.floor(Math.random() * 100);
const PROFILE = join(tmpdir(), `funpocket-public-${process.pid}-${Date.now()}`);
const EVIDENCE_DIR = projectPath("docs", "qa-evidence");
const checks = [];
const consoleErrors = [];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function record(id, title, passed, actual, priority = "P0", evidence = "") {
  checks.push({ id, title, priority, status: passed ? "通过" : "失败", actual, evidence });
  if (!passed) throw new Error(`${id} failed: ${JSON.stringify(actual)}`);
}

const chrome = spawn(CHROME, [
  "--headless=new",
  "--disable-gpu",
  "--no-sandbox",
  "--no-first-run",
  "--no-default-browser-check",
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${PROFILE}`,
  "about:blank"
], { stdio: ["ignore", "ignore", "ignore"] });

async function waitForDebugger() {
  for (let i = 0; i < 100; i += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      if (response.ok) return await response.json();
    } catch {
      // Chrome is starting.
    }
    await sleep(100);
  }
  throw new Error("Chrome DevTools endpoint unavailable");
}

function createCdp(url) {
  const socket = new WebSocket(url);
  let id = 0;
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
  const ready = new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  return {
    socket,
    ready,
    send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const requestId = ++id;
        pending.set(requestId, { resolve, reject });
        socket.send(JSON.stringify({ id: requestId, method, params }));
      });
    },
    once(method) {
      return new Promise(resolve => {
        const handler = params => {
          listeners.set(method, (listeners.get(method) || []).filter(item => item !== handler));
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

async function evaluate(cdp, expression) {
  const result = await cdp.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || "Runtime evaluation failed");
  return result.result.value;
}

async function navigate(cdp, url) {
  const loaded = cdp.once("Page.loadEventFired");
  await cdp.send("Page.navigate", { url });
  await loaded;
  await sleep(450);
}

async function screenshot(cdp, name) {
  const shot = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  await writeFile(join(EVIDENCE_DIR, name), Buffer.from(shot.data, "base64"));
}

async function clickAndWait(cdp, expression) {
  const loaded = cdp.once("Page.loadEventFired");
  await evaluate(cdp, expression);
  await loaded;
  await sleep(450);
}

let cdp;
try {
  await rm(PROFILE, { recursive: true, force: true });
  await mkdir(EVIDENCE_DIR, { recursive: true });

  const rootResponse = await fetch(ROOT_URL, { cache: "no-store" });
  const rootHtml = await rootResponse.text();
  const gameResponse = await fetch(`${GAME_URL}?v=1117`, { cache: "no-store" });
  const gameHtml = await gameResponse.text();
  const http = {
    root: {
      url: ROOT_URL,
      status: rootResponse.status,
      contentType: rootResponse.headers.get("content-type"),
      bytes: Buffer.byteLength(rootHtml),
      title: rootHtml.match(/<title>(.*?)<\/title>/i)?.[1] || ""
    },
    game: {
      url: GAME_URL,
      status: gameResponse.status,
      contentType: gameResponse.headers.get("content-type"),
      bytes: Buffer.byteLength(gameHtml),
      title: gameHtml.match(/<title>(.*?)<\/title>/i)?.[1] || ""
    }
  };
  record("PORTAL-AC-029A", "公网根门户 HTTPS 响应", rootResponse.status === 200 && http.root.title.includes("FunPocket"), http.root, "P0");
  record("PORTAL-AC-029B", "公网游戏子路径 HTTPS 响应", gameResponse.status === 200 && http.game.title.includes("霓光蛇潮"), http.game, "P0");

  const targets = await waitForDebugger();
  const page = targets.find(target => target.type === "page");
  if (!page?.webSocketDebuggerUrl) throw new Error("No page target");
  cdp = createCdp(page.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Log.enable");
  cdp.on("Runtime.exceptionThrown", params => consoleErrors.push(params.exceptionDetails?.text || "Unhandled exception"));
  cdp.on("Log.entryAdded", params => {
    if (params.entry?.level === "error") consoleErrors.push(`${params.entry.text}${params.entry.url ? ` @ ${params.entry.url}` : ""}`);
  });

  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false
  });
  await navigate(cdp, ROOT_URL);
  const initial = await evaluate(cdp, `(() => {
    const start = document.querySelector("#startButton");
    const nav = [...document.querySelectorAll(".nav-button")].map(button => button.textContent.trim());
    return {
      url: location.href,
      title: document.title,
      width: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      nav,
      startDisabled: start.disabled,
      startLabel: start.textContent.replace(/\\s+/g, " ").trim(),
      selectionTitle: document.querySelector("#selectionTitle").textContent,
      playable: [...document.querySelectorAll('[data-kind="playable"]')].filter(card => !card.hidden).length,
      upcoming: [...document.querySelectorAll('[data-kind="upcoming"]')].filter(card => !card.hidden).length,
      testBridge: typeof window.__neonSerpentTest,
      externalResources: performance.getEntriesByType("resource").map(item => item.name).filter(url => !url.startsWith(location.origin))
    };
  })()`);
  record("PORTAL-AC-029C", "公网首页加载与初始禁用", initial.title.includes("FunPocket") && initial.startDisabled && initial.selectionTitle === "等待选择", initial, "P0", "qa-portal-public-desktop.png");
  record("PORTAL-AC-029D", "公网导航、游戏库与布局", initial.nav.length === 4 && initial.playable === 1 && initial.upcoming === 2 && initial.scrollWidth <= initial.width && initial.testBridge === "undefined", initial, "P0");
  await screenshot(cdp, "qa-portal-public-desktop.png");

  await evaluate(cdp, `document.querySelector('[data-game-id="neon-serpent"]').click()`);
  await sleep(250);
  const selected = await evaluate(cdp, `({
    pressed: document.querySelector('[data-game-id="neon-serpent"]').getAttribute("aria-pressed"),
    startDisabled: document.querySelector("#startButton").disabled,
    startLabel: document.querySelector("#startButtonLabel").textContent,
    selectionTitle: document.querySelector("#selectionTitle").textContent
  })`);
  record("PORTAL-AC-029E", "公网选择游戏后按钮启用", selected.pressed === "true" && !selected.startDisabled && selected.startLabel === "开始游戏" && selected.selectionTitle === "霓光蛇潮", selected, "P0", "qa-portal-public-selected.png");
  await screenshot(cdp, "qa-portal-public-selected.png");

  await clickAndWait(cdp, `document.querySelector("#startButton").click()`);
  const game = await evaluate(cdp, `({
    url: location.href,
    title: document.title,
    brand: document.querySelector(".brand-copy h1")?.textContent,
    modes: [...document.querySelectorAll(".mode-card .mode-name")].map(item => item.textContent.trim()),
    homeText: document.querySelector("#homeButton")?.getAttribute("aria-label"),
    homeHref: document.querySelector("#homeButton")?.href,
    testBridge: typeof window.__neonSerpentTest
  })`);
  record("PORTAL-AC-029F", "公网门户跳转进入游戏", game.url.includes("/games/neon-serpent/index.html") && game.title.includes("霓光蛇潮") && game.modes.length === 3 && game.testBridge === "undefined", game, "P0", "qa-portal-public-game.png");
  await screenshot(cdp, "qa-portal-public-game.png");

  await clickAndWait(cdp, `document.querySelector("#homeButton").click()`);
  const returned = await evaluate(cdp, `({
    url: location.href,
    title: document.title,
    startDisabled: document.querySelector("#startButton")?.disabled,
    brand: document.querySelector(".brand-copy strong")?.textContent
  })`);
  record("PORTAL-AC-029G", "公网游戏返回游戏厅", returned.title.includes("FunPocket") && returned.startDisabled, returned, "P0");

  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 375,
    height: 812,
    deviceScaleFactor: 1,
    mobile: true,
    screenWidth: 375,
    screenHeight: 812
  });
  await navigate(cdp, `${ROOT_PLAIN}?v=1118`);
  await evaluate(cdp, `document.querySelector('[data-game-id="neon-serpent"]').click()`);
  await sleep(500);
  const mobile = await evaluate(cdp, `(() => {
    const start = document.querySelector("#startButton").getBoundingClientRect();
    const card = document.querySelector('[data-game-id="neon-serpent"]').getBoundingClientRect();
    return {
      url: location.href,
      title: document.title,
      innerWidth,
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      card: { left: card.left, right: card.right, width: card.width },
      start: { left: start.left, right: start.right, top: start.top, bottom: start.bottom },
      startDisabled: document.querySelector("#startButton").disabled,
      startLabel: document.querySelector("#startButtonLabel").textContent,
      pressed: document.querySelector('[data-game-id="neon-serpent"]').getAttribute("aria-pressed"),
      navButtons: document.querySelectorAll(".nav-button").length
    };
  })()`);
  record("PORTAL-AC-029H", "公网手机视口门户与选择流程", mobile.title.includes("FunPocket") && mobile.scrollWidth <= mobile.clientWidth && mobile.card.left >= 0 && mobile.card.right <= mobile.clientWidth && !mobile.startDisabled && mobile.start.top >= 0 && mobile.start.bottom <= 812 && mobile.navButtons === 4, mobile, "P0", "qa-portal-public-mobile.png");
  await screenshot(cdp, "qa-portal-public-mobile.png");

  record("PORTAL-AC-017", "公网流程控制台无未处理错误", consoleErrors.length === 0, consoleErrors, "P1");

  const summary = {
    generatedAt: new Date().toISOString(),
    environment: {
      browser: CHROME,
      deployment: "funpocket-site-002",
      desktop: "1280x800",
      mobile: "375x812",
      rootUrl: ROOT_URL,
      gameUrl: GAME_URL
    },
    summary: {
      total: checks.length,
      passed: checks.filter(item => item.status === "通过").length,
      failed: checks.filter(item => item.status === "失败").length,
      p0Failures: checks.filter(item => item.status === "失败" && item.priority === "P0").length,
      p1Failures: checks.filter(item => item.status === "失败" && item.priority === "P1").length
    },
    checks,
    http,
    consoleErrors
  };
  await writeFile(join(EVIDENCE_DIR, "qa-portal-public.json"), JSON.stringify(summary, null, 2) + "\n", "utf8");
  console.log(JSON.stringify(summary, null, 2));
} catch (error) {
  const failure = {
    generatedAt: new Date().toISOString(),
    summary: {
      total: checks.length + 1,
      passed: checks.filter(item => item.status === "通过").length,
      failed: checks.filter(item => item.status === "失败").length + 1,
      p0Failures: checks.filter(item => item.status === "失败" && item.priority === "P0").length,
      p1Failures: checks.filter(item => item.status === "失败" && item.priority === "P1").length
    },
    checks,
    error: error?.stack || String(error),
    consoleErrors
  };
  await mkdir(EVIDENCE_DIR, { recursive: true });
  await writeFile(join(EVIDENCE_DIR, "qa-portal-public.json"), JSON.stringify(failure, null, 2) + "\n", "utf8");
  console.error(error);
  process.exitCode = 1;
} finally {
  try { cdp?.socket.close(); } catch { /* ignore */ }
  chrome.kill();
}
