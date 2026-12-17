import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromePath, projectFileUrl, projectPath, projectRoot } from "./test-paths.mjs";

const CHROME = chromePath;
const ROOT_FILE = projectFileUrl("index.html");
const GAME_FILE = projectFileUrl("games", "neon-serpent", "index.html");
const STICK_FILE = projectFileUrl("games", "stickman-breakout", "index.html");
const CHROME_PORT = 9460 + Math.floor(Math.random() * 100);
const PREVIEW_PORT = 4310 + Math.floor(Math.random() * 90);
const HTTP_ROOT = `http://127.0.0.1:${PREVIEW_PORT}/`;
const HTTP_GAME = `${HTTP_ROOT}games/neon-serpent/`;
const HTTP_STICK = `${HTTP_ROOT}games/stickman-breakout/`;
const PROFILE = join(tmpdir(), `funpocket-portal-${process.pid}-${Date.now()}`);
const EVIDENCE_DIR = projectPath("docs", "portal-evidence");
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const checks = [];
const consoleErrors = [];

function record(ac, title, passed, actual, priority = "P0", evidence = "") {
  checks.push({ ac, title, priority, status: passed ? "通过" : "失败", actual, evidence });
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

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

async function waitForDebugger() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${CHROME_PORT}/json/list`);
      if (response.ok) return await response.json();
    } catch {
      // Chrome is still starting.
    }
    await sleep(100);
  }
  throw new Error("Chrome DevTools endpoint unavailable");
}

async function waitForUrl(url) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Local server is still starting.
    }
    await sleep(100);
  }
  throw new Error(`Preview server unavailable: ${url}`);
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

  const ready = new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  return {
    socket,
    ready,
    send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = ++nextId;
        pending.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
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
  await cdp.send("Page.navigate", { url });
  await loaded;
  await sleep(280);
}

async function clickAndWaitForNavigation(cdp, expression) {
  const loaded = cdp.once("Page.loadEventFired");
  await evaluate(cdp, expression);
  await loaded;
  await sleep(320);
}

async function screenshot(cdp, name, fullPage = false) {
  const shot = await cdp.send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: fullPage
  });
  await writeFile(join(EVIDENCE_DIR, name), Buffer.from(shot.data, "base64"));
}

let cdp;

try {
  await rm(PROFILE, { recursive: true, force: true });
  await mkdir(EVIDENCE_DIR, { recursive: true });
  await waitForUrl(HTTP_ROOT);

  const targets = await waitForDebugger();
  const page = targets.find(target => target.type === "page");
  expect(page?.webSocketDebuggerUrl, "No page target found");

  cdp = createCdp(page.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Log.enable");
  cdp.on("Runtime.exceptionThrown", params => {
    consoleErrors.push(params.exceptionDetails?.text || "Unhandled exception");
  });
  cdp.on("Log.entryAdded", params => {
    if (params.entry?.level === "error") {
      consoleErrors.push(`${params.entry.text}${params.entry.url ? ` @ ${params.entry.url}` : ""}`);
    }
  });

  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false
  });
  await navigate(cdp, ROOT_FILE);
  await screenshot(cdp, "portal-desktop.png");

  const initial = await evaluate(cdp, `(() => {
    const nav = [...document.querySelectorAll(".nav-button")].map(button => ({
      text: button.textContent.trim(),
      current: button.getAttribute("aria-current")
    }));
    return {
      title: document.title,
      width: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      nav,
      playable: [...document.querySelectorAll('[data-kind="playable"]')].filter(card => getComputedStyle(card).display !== "none").length,
      upcoming: [...document.querySelectorAll('[data-kind="upcoming"]')].filter(card => getComputedStyle(card).display !== "none").length,
      startDisabled: document.querySelector("#startButton").disabled,
      startLabel: document.querySelector("#startButtonLabel").textContent,
      selectionTitle: document.querySelector("#selectionTitle").textContent,
      panelSelected: document.querySelector("#selectionPanel").dataset.selected,
      externalResources: performance.getEntriesByType("resource").map(item => item.name),
      scriptSrcs: [...document.scripts].filter(script => script.src).length,
      styleLinks: [...document.querySelectorAll('link[rel="stylesheet"]')].length,
      testBridge: typeof window.__neonSerpentTest,
      decorativeEnglish: /POCKET-SIZED PLAY|CURATED LIBRARY|YOUR SELECTION|FEATURED|READY|COMING SOON/.test(document.body.innerText),
      reducedMotionRule: [...document.styleSheets].some(sheet => {
        try { return [...sheet.cssRules].some(rule => rule.conditionText?.includes("prefers-reduced-motion")); }
        catch { return false; }
      })
    };
  })()`);
  record("PORTAL-AC-001/002/003", "根入口、品牌与导航", initial.title.includes("FunPocket") && initial.nav.length === 5 && initial.nav[0].current === "page", initial, "P0", "portal-desktop.png");
  record("PORTAL-AC-004", "首页显示完整游戏库", initial.playable === 2 && initial.upcoming === 2, initial, "P0");
  record("PORTAL-AC-007", "初始未选择且开始禁用", initial.startDisabled && initial.panelSelected === "false" && initial.selectionTitle === "请选择游戏", initial, "P0");
  record("PORTAL-AC-011/025", "离线无外部依赖且普通入口无测试桥", initial.externalResources.length === 0 && initial.scriptSrcs === 0 && initial.styleLinks === 0 && initial.testBridge === "undefined", initial, "P0");
  record("PORTAL-AC-013", "桌面布局无横向溢出", initial.scrollWidth <= initial.width, initial, "P0");
  record("PORTAL-AC-016", "减少动态效果规则", initial.reducedMotionRule, initial, "P2");
  record("UI-AC-002", "减少装饰性英文", initial.decorativeEnglish === false, initial, "P0");

  const competitive = await evaluate(cdp, `(() => {
    document.querySelector('[data-filter="competitive"]').click();
    return {
      current: document.querySelector('.nav-button[aria-current="page"]')?.dataset.filter,
      playable: [...document.querySelectorAll('[data-kind="playable"]')].filter(card => getComputedStyle(card).display !== "none").length,
      upcoming: [...document.querySelectorAll('[data-kind="upcoming"]')].filter(card => getComputedStyle(card).display !== "none").length,
      title: document.querySelector("#filterTitle").textContent,
      summary: document.querySelector("#filterSummary").textContent
    };
  })()`);
  record("PORTAL-AC-005", "竞技挑战筛选", competitive.current === "competitive" && competitive.playable === 1 && competitive.upcoming === 0 && competitive.title === "竞技挑战", competitive, "P0");

  const action = await evaluate(cdp, `(() => {
    document.querySelector('[data-filter="action"]').click();
    const visible = [...document.querySelectorAll('[data-kind="playable"]')].filter(card => getComputedStyle(card).display !== "none");
    return {
      current: document.querySelector('.nav-button[aria-current="page"]')?.dataset.filter,
      playable: visible.length,
      visibleIds: visible.map(card => card.dataset.gameId),
      upcoming: [...document.querySelectorAll('[data-kind="upcoming"]')].filter(card => getComputedStyle(card).display !== "none").length,
      title: document.querySelector("#filterTitle").textContent,
      summary: document.querySelector("#filterSummary").textContent
    };
  })()`);
  record("STICK-AC-002", "动作闯关筛选", action.current === "action" && action.playable === 1 && action.visibleIds[0] === "stickman-breakout" && action.upcoming === 0 && action.title === "动作闯关", action, "P0");

  const upcoming = await evaluate(cdp, `(() => {
    document.querySelector('[data-filter="upcoming"]').click();
    return {
      current: document.querySelector('.nav-button[aria-current="page"]')?.dataset.filter,
      playable: [...document.querySelectorAll('[data-kind="playable"]')].filter(card => getComputedStyle(card).display !== "none").length,
      upcoming: [...document.querySelectorAll('[data-kind="upcoming"]')].filter(card => getComputedStyle(card).display !== "none").length,
      startDisabled: document.querySelector("#startButton").disabled,
      selectionTitle: document.querySelector("#selectionTitle").textContent
    };
  })()`);
  record("PORTAL-AC-006/012", "即将上线筛选并清除选择", upcoming.current === "upcoming" && upcoming.playable === 0 && upcoming.upcoming === 2 && upcoming.startDisabled && upcoming.selectionTitle === "请选择游戏", upcoming, "P1");
  await screenshot(cdp, "portal-upcoming.png");

  await evaluate(cdp, `document.querySelector('[data-filter="competitive"]').click()`);
  await evaluate(cdp, `document.querySelector('[data-game-id="neon-serpent"]').focus()`);
  await cdp.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  await sleep(150);
  const selected = await evaluate(cdp, `({
    pressed: document.querySelector('[data-game-id="neon-serpent"]').getAttribute("aria-pressed"),
    panelSelected: document.querySelector("#selectionPanel").dataset.selected,
    title: document.querySelector("#selectionTitle").textContent,
    description: document.querySelector("#selectionDescription").textContent,
    startDisabled: document.querySelector("#startButton").disabled,
    startLabel: document.querySelector("#startButtonLabel").textContent,
    activeTag: document.activeElement?.dataset?.gameId || ""
  })`);
  record("PORTAL-AC-008/009", "键盘选择游戏并启用开始", selected.pressed === "true" && selected.panelSelected === "true" && selected.title === "霓光蛇潮" && !selected.startDisabled && selected.startLabel === "开始游戏", selected, "P0");
  await screenshot(cdp, "portal-selected.png");

  await clickAndWaitForNavigation(cdp, `document.querySelector("#startButton").click()`);
  const gameFile = await evaluate(cdp, `({
    url: location.href,
    title: document.title,
    brand: document.querySelector(".brand-copy h1")?.textContent,
    homeHref: document.querySelector("#homeButton")?.getAttribute("href"),
    homeLabel: document.querySelector("#homeButton")?.getAttribute("aria-label"),
    startButton: document.querySelector("#startButton")?.textContent.trim(),
    testBridge: typeof window.__neonSerpentTest,
    shareHidden: document.querySelector("#shareButton")?.hidden
  })`);
  record("PORTAL-AC-010/011/018", "门户离线跳转到游戏", gameFile.url === GAME_FILE && gameFile.title.includes("霓光蛇潮") && gameFile.startButton.includes("开始挑战"), gameFile, "P0");
  record("PORTAL-AC-019/022", "游戏提供返回游戏厅且普通入口无测试桥", gameFile.homeHref === "../../index.html" && gameFile.homeLabel === "返回游戏厅" && gameFile.testBridge === "undefined" && gameFile.shareHidden === true, gameFile, "P0");
  await screenshot(cdp, "portal-game-file.png");

  await clickAndWaitForNavigation(cdp, `document.querySelector("#homeButton").click()`);
  const returned = await evaluate(cdp, `({
    url: location.href,
    title: document.title,
    brand: document.querySelector(".brand-copy strong")?.textContent,
    startDisabled: document.querySelector("#startButton")?.disabled
  })`);
  record("PORTAL-AC-019", "从游戏返回门户", returned.url === ROOT_FILE && returned.title.includes("FunPocket") && returned.startDisabled, returned, "P0");

  await navigate(cdp, ROOT_FILE);
  await evaluate(cdp, `document.querySelector('[data-game-id="stickman-breakout"]').click()`);
  const stickSelected = await evaluate(cdp, `({
    pressed: document.querySelector('[data-game-id="stickman-breakout"]').getAttribute("aria-pressed"),
    snakePressed: document.querySelector('[data-game-id="neon-serpent"]').getAttribute("aria-pressed"),
    title: document.querySelector("#selectionTitle").textContent,
    preview: document.querySelector("#previewTitle").textContent,
    startDisabled: document.querySelector("#startButton").disabled,
    stats: [...document.querySelectorAll("#selectionData li")].map(item => item.innerText.replace(/\\s+/g, " ").trim())
  })`);
  record("STICK-AC-004/006", "门户选择火柴人游戏", stickSelected.pressed === "true" && stickSelected.snakePressed === "false" && stickSelected.title === "火柴人：极限突围" && stickSelected.preview.includes("火柴人") && !stickSelected.startDisabled && stickSelected.stats.join("|").includes("二段跳跃"), stickSelected, "P0");
  await clickAndWaitForNavigation(cdp, `document.querySelector("#startButton").click()`);
  const stickFile = await evaluate(cdp, `({
    url: location.href,
    title: document.title,
    overlay: document.querySelector("#overlay").innerText,
    testBridge: typeof window.__stickmanTest,
    back: document.querySelector('.brand')?.getAttribute("href")
  })`);
  record("STICK-AC-005/010", "门户离线进入火柴人游戏", stickFile.url === STICK_FILE && stickFile.title.includes("火柴人：极限突围") && stickFile.overlay.includes("开始突围") && stickFile.testBridge === "undefined" && stickFile.back === "../../index.html", stickFile, "P0");
  await clickAndWaitForNavigation(cdp, `document.querySelector('.brand').click()`);

  await navigate(cdp, HTTP_ROOT);
  const httpPortal = await evaluate(cdp, `({
    url: location.href,
    title: document.title,
    startDisabled: document.querySelector("#startButton").disabled,
    testBridge: typeof window.__neonSerpentTest
  })`);
  record("PORTAL-AC-024/027", "本地静态 HTTP 门户可用", httpPortal.title.includes("FunPocket") && httpPortal.startDisabled && httpPortal.testBridge === "undefined", httpPortal, "P0");
  await evaluate(cdp, `document.querySelector('[data-game-id="neon-serpent"]').click()`);
  await clickAndWaitForNavigation(cdp, `document.querySelector("#startButton").click()`);
  const httpGame = await evaluate(cdp, `({
    url: location.href,
    title: document.title,
    homeHref: document.querySelector("#homeButton")?.getAttribute("href"),
    testBridge: typeof window.__neonSerpentTest,
    shareHidden: document.querySelector("#shareButton")?.hidden
  })`);
  record("PORTAL-AC-027", "HTTP 游戏子路径跳转", httpGame.url.startsWith(HTTP_GAME) && httpGame.title.includes("霓光蛇潮") && httpGame.testBridge === "undefined" && httpGame.shareHidden === false, httpGame, "P0");
  await screenshot(cdp, "portal-game-http.png");

  await navigate(cdp, HTTP_ROOT);
  await evaluate(cdp, `document.querySelector('[data-game-id="stickman-breakout"]').click()`);
  await clickAndWaitForNavigation(cdp, `document.querySelector("#startButton").click()`);
  const httpStick = await evaluate(cdp, `({
    url: location.href,
    title: document.title,
    overlay: document.querySelector("#overlay").innerText,
    testBridge: typeof window.__stickmanTest
  })`);
  record("STICK-AC-005/053", "HTTP 发布入口火柴人游戏", httpStick.url.startsWith(HTTP_STICK) && httpStick.title.includes("火柴人：极限突围") && httpStick.overlay.includes("开始突围") && httpStick.testBridge === "undefined", httpStick, "P0");

  await navigate(cdp, `${HTTP_GAME}index.html?test=1`);
  const testBridge = await evaluate(cdp, `({
    type: typeof window.__neonSerpentTest,
    state: window.__neonSerpentTest?.snapshot().state,
    mode: window.__neonSerpentTest?.snapshot().mode
  })`);
  record("PORTAL-AC-022", "测试桥仅在游戏测试入口启用", testBridge.type === "object" && testBridge.state === "menu" && testBridge.mode === "classic", testBridge, "P1");

  await navigate(cdp, `${HTTP_STICK}index.html?test=1`);
  const stickTestBridge = await evaluate(cdp, `({
    type: typeof window.__stickmanTest,
    state: window.__stickmanTest?.snapshot().state,
    level: window.__stickmanTest?.snapshot().levelIndex,
    protectedFromNeon: typeof window.__neonSerpentTest
  })`);
  record("STICK-AC-060", "火柴人测试桥隔离", stickTestBridge.type === "object" && stickTestBridge.state === "menu" && stickTestBridge.level === 0 && stickTestBridge.protectedFromNeon === "undefined", stickTestBridge, "P1");

  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 375,
    height: 812,
    deviceScaleFactor: 1,
    mobile: true,
    screenWidth: 375,
    screenHeight: 812
  });
  await navigate(cdp, ROOT_FILE);
  const mobileInitial = await evaluate(cdp, `(() => {
    const nav = document.querySelector(".top-nav");
    const card = document.querySelector('[data-game-id="neon-serpent"]');
    const panel = document.querySelector("#selectionPanel");
    const rect = element => {
      const value = element.getBoundingClientRect();
      return { left: value.left, right: value.right, width: value.width };
    };
    return {
      innerWidth,
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      navDisplay: getComputedStyle(nav).display,
      navRect: rect(nav),
      cardRect: rect(card),
      panelRect: rect(panel),
      startRect: rect(document.querySelector("#startButton")),
      startDisabled: document.querySelector("#startButton").disabled,
      cardCount: document.querySelectorAll(".game-card:not([hidden])").length
    };
  })()`);
  record("PORTAL-AC-014", "手机首屏与游戏卡无横向溢出", mobileInitial.scrollWidth <= mobileInitial.clientWidth && mobileInitial.cardRect.left >= 0 && mobileInitial.cardRect.right <= mobileInitial.clientWidth && mobileInitial.panelRect.right <= mobileInitial.clientWidth, mobileInitial, "P0", "portal-mobile.png");
  await screenshot(cdp, "portal-mobile.png");

  await evaluate(cdp, `document.querySelector('[data-game-id="neon-serpent"]').click()`);
  await sleep(450);
  const mobileSelected = await evaluate(cdp, `(() => {
    const start = document.querySelector("#startButton");
    const rect = start.getBoundingClientRect();
    return {
      startDisabled: start.disabled,
      label: document.querySelector("#startButtonLabel").textContent,
      pressed: document.querySelector('[data-game-id="neon-serpent"]').getAttribute("aria-pressed"),
      panelSelected: document.querySelector("#selectionPanel").dataset.selected,
      startRect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      scrollY
    };
  })()`);
  record("PORTAL-AC-008/014", "手机选择后开始按钮可用且位于视口内", !mobileSelected.startDisabled && mobileSelected.startDisabled === false && mobileSelected.label === "开始游戏" && mobileSelected.pressed === "true" && mobileSelected.startRect.left >= 0 && mobileSelected.startRect.right <= mobileSelected.clientWidth && mobileSelected.startRect.top >= 0 && mobileSelected.startRect.bottom <= 812, mobileSelected, "P0", "portal-mobile-selected.png");
  await screenshot(cdp, "portal-mobile-selected.png");

  const semantics = await evaluate(cdp, `({
    navButtons: [...document.querySelectorAll(".nav-button")].map(button => button.textContent.trim()),
    cardLabel: document.querySelector('[data-game-id="neon-serpent"]').innerText.replace(/\\s+/g, " ").trim().slice(0,160),
    cardPressed: document.querySelector('[data-game-id="neon-serpent"]').getAttribute("aria-pressed"),
    startDisabled: document.querySelector("#startButton").disabled,
    liveRegion: document.querySelector("#filterSummary").getAttribute("aria-live"),
    focusableCards: [...document.querySelectorAll("button.game-card")].filter(card => !card.disabled).length
  })`);
  record("PORTAL-AC-015", "可访问语义与键盘控件", semantics.navButtons.length === 5 && semantics.cardPressed === "true" && semantics.startDisabled === false && semantics.liveRegion === "polite" && semantics.focusableCards === 2, semantics, "P1");

  record("PORTAL-AC-017/020/021", "门户测试过程控制台稳定", consoleErrors.length === 0, consoleErrors, "P1");

  const summary = {
    generatedAt: new Date().toISOString(),
    environment: {
      chrome: CHROME,
      desktop: "1280x800",
      mobile: "375x812",
      rootFile: ROOT_FILE,
      gameFile: GAME_FILE,
      stickFile: STICK_FILE,
      httpRoot: HTTP_ROOT,
      httpGame: HTTP_GAME,
      httpStick: HTTP_STICK
    },
    summary: {
      total: checks.length,
      passed: checks.filter(item => item.status === "通过").length,
      failed: checks.filter(item => item.status === "失败").length,
      p0Failures: checks.filter(item => item.status === "失败" && item.priority === "P0").length,
      p1Failures: checks.filter(item => item.status === "失败" && item.priority === "P1").length
    },
    checks,
    consoleErrors
  };
  await writeFile(join(EVIDENCE_DIR, "portal-test.json"), JSON.stringify(summary, null, 2) + "\n", "utf8");
  console.log(JSON.stringify(summary, null, 2));
  if (summary.summary.failed > 0) process.exitCode = 1;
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
  await writeFile(join(EVIDENCE_DIR, "portal-test.json"), JSON.stringify(failure, null, 2) + "\n", "utf8");
  console.error(error);
  process.exitCode = 1;
} finally {
  try { cdp?.socket.close(); } catch { /* ignore */ }
  chrome.kill();
  preview.kill();
}
