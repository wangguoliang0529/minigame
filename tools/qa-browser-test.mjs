import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromePath, projectFileUrl, projectPath } from "./test-paths.mjs";

const CHROME = chromePath;
const PAGE_URL = `${projectFileUrl("games", "neon-serpent", "index.html")}?test=1`;
const PORT = 9341;
const PROFILE = join(tmpdir(), "neon-serpent-qa");
const EVIDENCE_DIR = projectPath("docs", "qa-evidence");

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

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const checks = [];
const consoleErrors = [];

function record(ac, title, passed, actual, priority = "P1", evidence = "") {
  checks.push({ ac, title, priority, status: passed ? "通过" : "失败", actual, evidence });
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitForDebugger() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      if (response.ok) return response.json();
    } catch {
      // Chrome is still starting.
    }
    await sleep(100);
  }
  throw new Error("Chrome DevTools endpoint unavailable");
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
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.text || "Evaluation failed");
  return response.result.value;
}

async function navigate(cdp, url = PAGE_URL) {
  const loaded = cdp.once("Page.loadEventFired");
  await cdp.send("Page.navigate", { url });
  await loaded;
  await sleep(250);
}

async function waitFor(cdp, expression, predicate, timeout = 2500) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    last = await evaluate(cdp, expression);
    if (predicate(last)) return last;
    await sleep(35);
  }
  throw new Error(`Timed out waiting for ${expression}; last=${JSON.stringify(last)}`);
}

async function startMode(cdp, mode) {
  await evaluate(cdp, `(() => {
    document.querySelector('.mode-card[data-mode="${mode}"]').click();
    document.querySelector("#startButton").click();
  })()`);
  await sleep(60);
}

async function screenshot(cdp, name) {
  const shot = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  await writeFile(join(EVIDENCE_DIR, name), Buffer.from(shot.data, "base64"));
}

let cdp;

try {
  await rm(PROFILE, { recursive: true, force: true });
  await mkdir(EVIDENCE_DIR, { recursive: true });
  const targets = await waitForDebugger();
  const page = targets.find(target => target.type === "page");
  expect(page?.webSocketDebuggerUrl, "No page target");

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

  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false
  });
  await navigate(cdp);
  await screenshot(cdp, "qa-desktop-menu.png");

  const initial = await evaluate(cdp, `({
    title: document.title,
    width: innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    modeCount: document.querySelectorAll(".mode-card").length,
    menuVisible: !document.querySelector("#menuScreen").hidden,
    externalResources: performance.getEntriesByType("resource").map(item => item.name),
    externalScripts: [...document.scripts].filter(script => script.src).length,
    externalStyles: document.querySelectorAll('link[rel="stylesheet"]').length
  })`);
  record("AC-001/002", "离线菜单与无外部依赖", initial.externalResources.length === 0 && initial.externalScripts === 0 && initial.externalStyles === 0, initial, "P0");
  record("AC-037", "桌面无横向溢出", initial.scrollWidth <= initial.width, initial, "P0", "qa-desktop-menu.png");
  record("AC-002", "首屏包含三种模式", initial.modeCount === 3 && initial.menuVisible, initial, "P0");

  const modeSweep = await evaluate(cdp, `(() => {
    return ["classic", "wrap", "sprint"].map(mode => {
      document.querySelector('.mode-card[data-mode="' + mode + '"]').click();
      return {
        mode,
        active: document.querySelector(".mode-card.active")?.dataset.mode,
        activeCount: document.querySelectorAll(".mode-card.active").length,
        heading: document.querySelector("#modeName").textContent
      };
    });
  })()`);
  record("AC-003", "模式单选状态", modeSweep.every(item => item.active === item.mode && item.activeCount === 1), modeSweep, "P0");

  await startMode(cdp, "sprint");
  const initialized = await evaluate(cdp, `({
    overlayHidden: document.querySelector("#overlay").hidden,
    score: document.querySelector("#scoreValue").textContent,
    length: document.querySelector("#lengthValue").textContent,
    level: document.querySelector("#levelValue").textContent,
    time: document.querySelector("#timeValue").textContent,
    actual: __neonSerpentTest.snapshot()
  })`);
  record("AC-004/005", "冲刺模式启动与初始 HUD", initialized.overlayHidden && initialized.score === "000000" && initialized.length === "05" && initialized.level === "01" && initialized.time === "01:30", initialized, "P0");

  await sleep(120);
  await evaluate(cdp, `window.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }))`);
  await sleep(80);
  const pausedStart = await evaluate(cdp, `({ state: __neonSerpentTest.snapshot().state, timeLeft: __neonSerpentTest.snapshot().timeLeft, pauseVisible: !document.querySelector("#pauseScreen").hidden })`);
  await sleep(450);
  const pausedEnd = await evaluate(cdp, `({ state: __neonSerpentTest.snapshot().state, timeLeft: __neonSerpentTest.snapshot().timeLeft })`);
  record("AC-008", "暂停界面", pausedStart.state === "paused" && pausedStart.pauseVisible, pausedStart, "P0");
  record("AC-008", "暂停期间倒计时冻结", Math.abs(pausedEnd.timeLeft - pausedStart.timeLeft) < 0.02, { pausedStart, pausedEnd }, "P0");
  await evaluate(cdp, `document.querySelector("#resumeButton").click()`);
  await sleep(100);
  record("AC-009", "继续游戏", await evaluate(cdp, `document.querySelector("#overlay").hidden && __neonSerpentTest.snapshot().state === "running"`), "overlay hidden; state running", "P0");

  await navigate(cdp);
  await startMode(cdp, "classic");
  await waitFor(cdp, `__neonSerpentTest.snapshot().state`, state => state === "gameover", 2800);
  const classic = await evaluate(cdp, `({ title: document.querySelector("#gameOverTitle").textContent, visible: !document.querySelector("#gameOverScreen").hidden })`);
  record("AC-017", "经典边界碰撞", classic.visible && classic.title === "撞上边界", classic, "P0");

  await navigate(cdp);
  await startMode(cdp, "wrap");
  await sleep(2400);
  const wrap = await evaluate(cdp, `({ state: __neonSerpentTest.snapshot().state, elapsed: __neonSerpentTest.snapshot().elapsed })`);
  record("AC-018", "空间跃迁穿越边界", wrap.state === "running", wrap, "P0");

  await navigate(cdp);
  await startMode(cdp, "sprint");
  await waitFor(cdp, `__neonSerpentTest.snapshot().snake[0].x`, x => x >= 17);
  await evaluate(cdp, `window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }))`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().direction.y`, y => y === -1);
  await waitFor(cdp, `__neonSerpentTest.snapshot().snake[0].y`, y => y <= 13);
  await evaluate(cdp, `window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }))`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().direction.x`, x => x === -1);
  await evaluate(cdp, `window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }))`);
  const selfCollision = await waitFor(cdp, `__neonSerpentTest.snapshot().state`, state => state === "gameover", 1200);
  record("AC-019", "自撞结束游戏", selfCollision === "gameover", { state: selfCollision }, "P0");

  await navigate(cdp);
  await startMode(cdp, "sprint");
  await evaluate(cdp, `__neonSerpentTest.placeItemAhead("core")`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().itemCount`, count => count === 1);
  const core = await evaluate(cdp, `__neonSerpentTest.snapshot()`);
  record("AC-015", "普通核心计分成长", core.score === 10 && core.length === 6, core, "P0");

  await evaluate(cdp, `__neonSerpentTest.placeItemAhead("core")`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().itemCount`, count => count === 2);
  const combo = await evaluate(cdp, `__neonSerpentTest.snapshot()`);
  record("AC-025", "连击倍率", combo.score === 30 && combo.combo === 2, combo, "P1");

  await evaluate(cdp, `__neonSerpentTest.placeItemAhead("double")`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().itemCount`, count => count === 3);
  const double = await evaluate(cdp, `__neonSerpentTest.snapshot()`);
  record("AC-029", "双倍得分激活", double.doubleActive && double.score === 75, double, "P1");

  await evaluate(cdp, `__neonSerpentTest.placeItemAhead("core")`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().itemCount`, count => count === 4);
  const upgraded = await evaluate(cdp, `__neonSerpentTest.snapshot()`);
  record("AC-023/029", "等级、障碍和双倍计分", upgraded.level === 2 && upgraded.obstacles > 0 && upgraded.score === 155, upgraded, "P1");
  await screenshot(cdp, "qa-desktop-upgraded.png");

  await evaluate(cdp, `__neonSerpentTest.forceGameOver("QA 记录测试")`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().state`, state => state === "gameover", 1000);
  const saved = await evaluate(cdp, `__neonSerpentTest.snapshot()`);
  record("AC-032", "最高分更新", saved.bestScore === 155, saved, "P1");
  await evaluate(cdp, `document.querySelector("#backButton").click()`);
  await sleep(80);
  await evaluate(cdp, `document.querySelector('.mode-card[data-mode="classic"]').click()`);
  const modeIsolation = await evaluate(cdp, `({ shown: document.querySelector("#bestValue").textContent, stored: localStorage.getItem("neonSerpent.best.classic") })`);
  record("AC-031", "最高分按模式隔离", modeIsolation.shown === "000000" && !modeIsolation.stored, modeIsolation, "P1");

  await navigate(cdp);
  await startMode(cdp, "wrap");
  await evaluate(cdp, `__neonSerpentTest.placeItemAhead("golden")`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().itemCount`, count => count === 1);
  const golden = await evaluate(cdp, `__neonSerpentTest.snapshot()`);
  record("AC-016", "金色核心计分成长", golden.score === 35 && golden.length === 7, golden, "P1");
  await evaluate(cdp, `__neonSerpentTest.placeItemAhead("slow")`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().itemCount`, count => count === 2);
  const slow = await evaluate(cdp, `__neonSerpentTest.snapshot()`);
  record("AC-028", "时间缓流激活", slow.slowActive, slow, "P1");

  await navigate(cdp);
  await startMode(cdp, "classic");
  await sleep(50);
  await evaluate(cdp, `__neonSerpentTest.placeItemAhead("shield")`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().itemCount`, count => count === 1);
  await evaluate(cdp, `window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }))`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().shield`, active => active === false, 3000);
  await evaluate(cdp, `window.dispatchEvent(new KeyboardEvent("keydown", { key: "p", bubbles: true }))`);
  const shield = await evaluate(cdp, `__neonSerpentTest.snapshot()`);
  record("AC-027", "量子护盾碰撞救援", shield.state === "paused" && !shield.shield, shield, "P1");

  await navigate(cdp);
  await startMode(cdp, "sprint");
  await evaluate(cdp, `__neonSerpentTest.setTimeLeft(0.08)`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().state`, state => state === "gameover", 1200);
  const timeout = await evaluate(cdp, `({ title: document.querySelector("#gameOverTitle").textContent, shown: document.querySelector("#timeValue").textContent })`);
  record("AC-030", "冲刺倒计时结束", timeout.title === "时间到" && timeout.shown === "00:00", timeout, "P1");

  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 375,
    height: 812,
    deviceScaleFactor: 1,
    mobile: true,
    screenWidth: 375,
    screenHeight: 812
  });
  await navigate(cdp);
  await screenshot(cdp, "qa-mobile-menu.png");
  const mobileMenu = await evaluate(cdp, `(() => {
    const cards = [...document.querySelectorAll(".mode-card")].map(card => {
      const rect = card.getBoundingClientRect();
      return { left: rect.left, right: rect.right };
    });
    return {
      width: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      cards,
      dpad: getComputedStyle(document.querySelector(".mobile-controls")).display
    };
  })()`);
  record("AC-038", "375px 布局无横向溢出", mobileMenu.scrollWidth === mobileMenu.width && mobileMenu.cards.every(rect => rect.left >= 0 && rect.right <= mobileMenu.width), mobileMenu, "P0", "qa-mobile-menu.png");
  record("AC-035", "移动端方向键可见", mobileMenu.dpad === "grid", mobileMenu, "P0");

  await startMode(cdp, "sprint");
  const mobileCountdown = await evaluate(cdp, `(() => {
    const cell = document.querySelector(".time-cell");
    const rect = cell.getBoundingClientRect();
    return {
      display: getComputedStyle(cell).display,
      visible: rect.width > 0 && rect.height > 0,
      label: cell.querySelector(".score-label").textContent,
      value: cell.querySelector(".score-value").textContent
    };
  })()`);
  record("AC-030/038", "移动端冲刺剩余时间可见", mobileCountdown.display !== "none" && mobileCountdown.visible, mobileCountdown, "P1", "qa-mobile-gameplay.png");
  await screenshot(cdp, "qa-mobile-gameplay.png");

  await evaluate(cdp, `document.querySelector('.dpad-button[data-dir="pause"]').dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }))`);
  await sleep(80);
  record("AC-035", "移动端暂停按钮", await evaluate(cdp, `!document.querySelector("#pauseScreen").hidden && __neonSerpentTest.snapshot().state === "paused"`), "paused via pointerdown", "P0");
  await evaluate(cdp, `document.querySelector("#resumeButton").click()`);
  await sleep(80);
  await evaluate(cdp, `(() => {
    const canvas = document.querySelector("#gameCanvas");
    canvas.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch", clientX: 180, clientY: 300 }));
    canvas.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "touch", clientX: 180, clientY: 360 }));
  })()`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().direction.y`, y => y === 1, 800);
  record("AC-036", "触屏滑动转向", true, "direction y = 1", "P1");

  const accessibility = await evaluate(cdp, `({
    unnamedButtons: [...document.querySelectorAll("button")].filter(button => !(button.getAttribute("aria-label") || button.textContent.trim())).length,
    modesRole: document.querySelector(".mode-grid").getAttribute("role"),
    radios: document.querySelectorAll('[role="radio"]').length,
    canvasLabel: document.querySelector("#gameCanvas").getAttribute("aria-label"),
    reducedMotion: [...document.styleSheets].some(sheet => {
      try { return [...sheet.cssRules].some(rule => rule.conditionText?.includes("prefers-reduced-motion")); }
      catch { return false; }
    })
  })`);
  record("AC-039/040", "可访问性语义", accessibility.unnamedButtons === 0 && accessibility.modesRole === "radiogroup" && accessibility.radios === 3 && Boolean(accessibility.canvasLabel), accessibility, "P1");
  record("AC-041", "减少动态效果规则", accessibility.reducedMotion, accessibility, "P2");

  await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `
      Object.defineProperty(Storage.prototype, "getItem", { configurable: true, value() { throw new Error("storage blocked"); } });
      Object.defineProperty(Storage.prototype, "setItem", { configurable: true, value() { throw new Error("storage blocked"); } });
    `
  });
  await navigate(cdp);
  await startMode(cdp, "classic");
  const storageFallback = await evaluate(cdp, `({ title: document.title, state: __neonSerpentTest.snapshot().state })`);
  record("AC-034", "本地存储不可用时安全降级", storageFallback.state === "running" && storageFallback.title.includes("霓光蛇潮"), storageFallback, "P1");

  record("AC-042", "控制台无未处理异常", consoleErrors.length === 0, consoleErrors, "P1");

  const summary = {
    total: checks.length,
    passed: checks.filter(item => item.status === "通过").length,
    failed: checks.filter(item => item.status === "失败").length,
    p0Failures: checks.filter(item => item.status === "失败" && item.priority === "P0").length,
    p1Failures: checks.filter(item => item.status === "失败" && item.priority === "P1").length
  };
  const output = { generatedAt: new Date().toISOString(), summary, checks, consoleErrors };
  await writeFile(join(EVIDENCE_DIR, "qa-browser-test.json"), JSON.stringify(output, null, 2), "utf8");
  console.log(JSON.stringify(output, null, 2));
} finally {
  try {
    cdp?.socket.close();
  } catch {
    // Ignore.
  }
  chrome.kill();
}
