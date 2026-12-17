import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromePath, projectFileUrl, projectPath } from "./test-paths.mjs";

const CHROME = chromePath;
const PAGE_URL = `${projectFileUrl("games", "neon-serpent", "index.html")}?test=1`;
const PORT = 9339;
const PROFILE = join(tmpdir(), "neon-serpent-cdp");
const EVIDENCE_DIR = projectPath("docs", "evidence");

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

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForDebugger() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/json/list`);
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
    for (const listener of listeners.get(message.method) || []) {
      listener(message.params);
    }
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
          const current = listeners.get(method) || [];
          listeners.set(method, current.filter((item) => item !== handler));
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
  const result = await cdp.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text || "Runtime evaluation failed");
  }
  return result.result.value;
}

async function waitFor(cdp, expression, predicate, timeout = 2500) {
  const deadline = Date.now() + timeout;
  let lastValue;
  while (Date.now() < deadline) {
    const value = await evaluate(cdp, expression);
    lastValue = value;
    if (predicate(value)) return value;
    await sleep(35);
  }
  throw new Error(`Timed out waiting for: ${expression}; last value: ${JSON.stringify(lastValue)}`);
}

async function navigate(cdp, url) {
  const loaded = cdp.once("Page.loadEventFired");
  await cdp.send("Page.navigate", { url });
  await loaded;
  await sleep(400);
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

  const targets = await waitForDebugger();
  const page = targets.find((target) => target.type === "page");
  assert(page?.webSocketDebuggerUrl, "No page target found");

  cdp = createCdp(page.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Log.enable");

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
  await navigate(cdp, PAGE_URL);

  const desktop = await evaluate(cdp, `(() => {
    const rect = (element) => {
      const value = element.getBoundingClientRect();
      return { x: value.x, y: value.y, width: value.width, height: value.height };
    };
    return {
      title: document.title,
      innerWidth,
      innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      modeCount: document.querySelectorAll(".mode-card").length,
      menuVisible: !document.querySelector("#menuScreen").hidden,
      startRect: rect(document.querySelector("#startButton")),
      canvasRect: rect(document.querySelector("#gameCanvas")),
      resources: performance.getEntriesByType("resource").map((entry) => entry.name),
      externalScripts: [...document.scripts].filter((script) => script.src).length,
      externalStyles: [...document.querySelectorAll("link[rel=stylesheet]")].length,
      resizeObserver: typeof ResizeObserver,
      storageAvailable: (() => {
        try {
          localStorage.setItem("__neon_test__", "1");
          localStorage.removeItem("__neon_test__");
          return true;
        } catch {
          return false;
        }
      })()
    };
  })()`);

  assert(desktop.title.includes("霓光蛇潮"), "Page title missing");
  assert(desktop.modeCount === 3, "Expected three game modes");
  assert(desktop.menuVisible, "Menu is not visible on load");
  assert(desktop.scrollWidth <= desktop.innerWidth, "Desktop page has horizontal overflow");
  assert(desktop.externalScripts === 0 && desktop.externalStyles === 0, "External assets found");
  assert(desktop.resources.length === 0, "Page loaded external resources");
  await screenshot(cdp, "desktop-menu.png");

  const modeSweep = await evaluate(cdp, `(() => {
    const result = [];
    for (const mode of ["classic", "wrap", "sprint"]) {
      document.querySelector('.mode-card[data-mode="' + mode + '"]').click();
      result.push({
        mode,
        activeCount: document.querySelectorAll(".mode-card.active").length,
        activeMode: document.querySelector(".mode-card.active")?.dataset.mode,
        heading: document.querySelector("#modeName").textContent
      });
    }
    return result;
  })()`);
  assert(modeSweep.every((item) => item.activeCount === 1 && item.activeMode === item.mode), "Mode selection state is inconsistent");
  assert(modeSweep[2].heading === "90 秒狂飙", "Sprint mode heading did not update");

  await evaluate(cdp, `document.querySelector('.mode-card[data-mode="wrap"]').focus()`);
  await cdp.send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: " ",
    code: "Space",
    windowsVirtualKeyCode: 32,
    nativeVirtualKeyCode: 32
  });
  await cdp.send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: " ",
    code: "Space",
    windowsVirtualKeyCode: 32,
    nativeVirtualKeyCode: 32
  });
  await sleep(80);
  const keyboardModeSelection = await evaluate(cdp, `({
    menuVisible: !document.querySelector("#menuScreen").hidden,
    activeMode: document.querySelector(".mode-card.active")?.dataset.mode,
    checkedMode: document.querySelector('[role="radio"][aria-checked="true"]')?.dataset.mode
  })`);
  assert(
    keyboardModeSelection.menuVisible &&
      keyboardModeSelection.activeMode === "wrap" &&
      keyboardModeSelection.checkedMode === "wrap",
    `Keyboard mode selection failed: ${JSON.stringify(keyboardModeSelection)}`
  );
  await evaluate(cdp, `document.querySelector('.mode-card[data-mode="sprint"]').click()`);

  await evaluate(cdp, `document.querySelector('#startButton').click()`);
  await sleep(550);
  const started = await evaluate(cdp, `({
    overlayHidden: document.querySelector("#overlay").hidden,
    score: document.querySelector("#scoreValue").textContent,
    length: document.querySelector("#lengthValue").textContent,
    level: document.querySelector("#levelValue").textContent,
    time: document.querySelector("#timeValue").textContent,
    mode: document.querySelector("#modeName").textContent,
    canvasSize: [document.querySelector("#gameCanvas").width, document.querySelector("#gameCanvas").height]
  })`);
  assert(started.overlayHidden, "Overlay did not close after starting");
  assert(
    started.score === "000000" && started.level === "01",
    `HUD did not initialize: ${JSON.stringify(started)}`
  );
  assert(started.mode === "90 秒狂飙", "Wrong selected mode started");
  assert(started.canvasSize[0] > 0 && started.canvasSize[1] > 0, "Canvas has no backing size");
  await screenshot(cdp, "desktop-gameplay.png");

  await evaluate(cdp, `window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }))`);
  await sleep(220);
  await evaluate(cdp, `window.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }))`);
  await sleep(120);
  const paused = await evaluate(cdp, `({
    overlayHidden: document.querySelector("#overlay").hidden,
    pauseVisible: !document.querySelector("#pauseScreen").hidden,
    time: document.querySelector("#timeValue").textContent
  })`);
  assert(!paused.overlayHidden && paused.pauseVisible, "Pause screen did not open");
  await sleep(260);
  const pausedTime = await evaluate(cdp, `document.querySelector("#timeValue").textContent`);
  assert(pausedTime === paused.time, "Timer changed while paused");

  await evaluate(cdp, `document.querySelector("#resumeButton").click()`);
  await sleep(120);
  const resumed = await evaluate(cdp, `({
    overlayHidden: document.querySelector("#overlay").hidden,
    runTime: document.querySelector("#timeValue").textContent
  })`);
  assert(resumed.overlayHidden, "Game did not resume");

  await evaluate(cdp, `window.dispatchEvent(new KeyboardEvent("keydown", { key: "p", bubbles: true }))`);
  await sleep(80);
  await evaluate(cdp, `document.querySelector("#quitButton").click()`);
  await sleep(120);
  const returned = await evaluate(cdp, `({
    menuVisible: !document.querySelector("#menuScreen").hidden,
    score: document.querySelector("#scoreValue").textContent,
    level: document.querySelector("#levelValue").textContent
  })`);
  assert(returned.menuVisible, "Return to menu failed");
  assert(
    returned.score === "000000" && returned.level === "01",
    `HUD did not reset after returning: ${JSON.stringify(returned)}`
  );

  await evaluate(cdp, `(() => {
    document.querySelector('.mode-card[data-mode="classic"]').click();
    document.querySelector("#startButton").click();
  })()`);
  await sleep(2400);
  const classicCollision = await evaluate(cdp, `({
    overlayVisible: !document.querySelector("#overlay").hidden,
    gameOverVisible: !document.querySelector("#gameOverScreen").hidden,
    title: document.querySelector("#gameOverTitle").textContent,
    resultScore: document.querySelector("#resultScore").textContent
  })`);
  assert(classicCollision.overlayVisible && classicCollision.gameOverVisible, "Classic boundary collision did not end the game");
  assert(classicCollision.title === "撞上边界", "Classic collision reason is wrong");
  await screenshot(cdp, "desktop-classic-collision.png");

  await evaluate(cdp, `document.querySelector("#backButton").click()`);
  await sleep(100);

  const obstacleCollision = await evaluate(cdp, `(() => {
    document.querySelector('.mode-card[data-mode="classic"]').click();
    document.querySelector("#startButton").click();
    const before = __neonSerpentTest.snapshot();
    const target = __neonSerpentTest.placeObstacleAhead();
    __neonSerpentTest.advanceOneTick();
    return {
      before,
      target,
      after: __neonSerpentTest.snapshot(),
      title: document.querySelector("#gameOverTitle").textContent,
      gameOverVisible: !document.querySelector("#gameOverScreen").hidden
    };
  })()`);
  assert(
    obstacleCollision.target.x === obstacleCollision.before.snake[0].x + obstacleCollision.before.direction.x &&
      obstacleCollision.target.y === obstacleCollision.before.snake[0].y + obstacleCollision.before.direction.y,
    `Obstacle was not placed directly ahead: ${JSON.stringify(obstacleCollision)}`
  );
  assert(
    obstacleCollision.after.state === "gameover" &&
      obstacleCollision.title === "撞上障碍" &&
      obstacleCollision.gameOverVisible,
    `Obstacle collision did not end the game: ${JSON.stringify(obstacleCollision)}`
  );
  await evaluate(cdp, `document.querySelector("#backButton").click()`);
  await sleep(80);

  const tailGate = await evaluate(cdp, `(() => {
    document.querySelector('.mode-card[data-mode="classic"]').click();
    document.querySelector("#startButton").click();
    const setup = __neonSerpentTest.setupTailGateScenario();
    const before = __neonSerpentTest.snapshot();
    __neonSerpentTest.advanceOneTick();
    const after = __neonSerpentTest.snapshot();
    if (after.state === "running") {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "p", bubbles: true }));
    }
    return { setup, before, after, final: __neonSerpentTest.snapshot() };
  })()`);
  assert(
    tailGate.after.state === "running" &&
      tailGate.after.snake[0].x === tailGate.before.snake[tailGate.before.snake.length - 1].x &&
      tailGate.after.snake[0].y === tailGate.before.snake[tailGate.before.snake.length - 1].y,
    `Moving into the departing tail cell was rejected: ${JSON.stringify(tailGate)}`
  );
  assert(tailGate.final.state === "paused", "Tail-gate scenario did not pause after the deterministic step");

  await evaluate(cdp, `document.querySelector("#quitButton").click()`);
  await sleep(80);
  await evaluate(cdp, `(() => {
    document.querySelector('.mode-card[data-mode="wrap"]').click();
    document.querySelector("#startButton").click();
  })()`);
  await sleep(2600);
  const wrapBoundary = await evaluate(cdp, `({
    overlayHidden: document.querySelector("#overlay").hidden,
    mode: document.querySelector("#modeName").textContent,
    time: document.querySelector("#timeValue").textContent
  })`);
  assert(wrapBoundary.overlayHidden && wrapBoundary.mode === "无界回廊", "Wrap mode ended at a boundary");
  await screenshot(cdp, "desktop-wrap-gameplay.png");
  await evaluate(cdp, `window.dispatchEvent(new KeyboardEvent("keydown", { key: "p", bubbles: true }))`);
  await sleep(80);
  await evaluate(cdp, `document.querySelector("#quitButton").click()`);
  await sleep(100);

  await navigate(cdp, PAGE_URL);
  await evaluate(cdp, `(() => {
    document.querySelector('.mode-card[data-mode="sprint"]').click();
    document.querySelector("#startButton").click();
  })()`);
  await sleep(45);
  assert(await evaluate(cdp, `__neonSerpentTest.placeItemAhead("core")`), "Test bridge failed to place first core");
  await waitFor(cdp, `__neonSerpentTest.snapshot().itemCount`, value => value === 1);
  const firstCore = await evaluate(cdp, `__neonSerpentTest.snapshot()`);
  assert(firstCore.score === 10 && firstCore.length === 6 && firstCore.combo === 1, "First core scoring or growth is wrong");

  await evaluate(cdp, `__neonSerpentTest.placeItemAhead("core")`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().itemCount`, value => value === 2);
  const secondCore = await evaluate(cdp, `__neonSerpentTest.snapshot()`);
  assert(secondCore.score === 30 && secondCore.combo === 2, "Combo scoring is wrong");

  await evaluate(cdp, `__neonSerpentTest.placeItemAhead("double")`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().itemCount`, value => value === 3);
  const doubleBuff = await evaluate(cdp, `__neonSerpentTest.snapshot()`);
  assert(doubleBuff.doubleActive && doubleBuff.score === 75, "Double-score buff did not activate");

  await evaluate(cdp, `__neonSerpentTest.placeItemAhead("core")`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().itemCount`, value => value === 4);
  const leveled = await evaluate(cdp, `__neonSerpentTest.snapshot()`);
  assert(leveled.score === 155 && leveled.level === 2 && leveled.obstacles > 0, "Double scoring or level progression is wrong");
  await screenshot(cdp, "desktop-upgraded-gameplay.png");

  await evaluate(cdp, `__neonSerpentTest.forceGameOver("测试结束")`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().state`, value => value === "gameover", 1000);
  const savedRecord = await evaluate(cdp, `__neonSerpentTest.snapshot()`);
  assert(savedRecord.bestScore === 155, "Best score did not persist after game over");

  await evaluate(cdp, `document.querySelector("#backButton").click()`);
  await sleep(80);
  await evaluate(cdp, `document.querySelector('.mode-card[data-mode="wrap"]').click()`);
  const isolatedBest = await evaluate(cdp, `document.querySelector("#bestValue").textContent`);
  assert(isolatedBest === "000000", "Best score leaked between game modes");

  await evaluate(cdp, `document.querySelector("#startButton").click()`);
  await sleep(45);
  await evaluate(cdp, `__neonSerpentTest.placeItemAhead("golden")`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().itemCount`, value => value === 1);
  const golden = await evaluate(cdp, `__neonSerpentTest.snapshot()`);
  assert(golden.score === 35 && golden.length === 7, "Golden core scoring or growth is wrong");
  await evaluate(cdp, `__neonSerpentTest.placeItemAhead("slow")`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().itemCount`, value => value === 2);
  const slowBuff = await evaluate(cdp, `__neonSerpentTest.snapshot()`);
  assert(slowBuff.slowActive, "Slow-time buff did not activate");

  await navigate(cdp, PAGE_URL);
  await evaluate(cdp, `(() => {
    document.querySelector('.mode-card[data-mode="sprint"]').click();
    document.querySelector("#startButton").click();
    __neonSerpentTest.setTimeLeft(0.08);
  })()`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().state`, value => value === "gameover", 1500);
  const timedOut = await evaluate(cdp, `({
    state: __neonSerpentTest.snapshot().state,
    title: document.querySelector("#gameOverTitle").textContent,
    time: document.querySelector("#timeValue").textContent
  })`);
  assert(
    timedOut.title === "时间到" && timedOut.time === "00:00",
    `Sprint countdown did not end correctly: ${JSON.stringify(timedOut)}`
  );

  await navigate(cdp, PAGE_URL);
  await evaluate(cdp, `(() => {
    document.querySelector('.mode-card[data-mode="classic"]').click();
    document.querySelector("#startButton").click();
  })()`);
  await sleep(45);
  await evaluate(cdp, `__neonSerpentTest.placeItemAhead("shield")`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().itemCount`, value => value === 1);
  assert(await evaluate(cdp, `__neonSerpentTest.snapshot().shield`), "Shield buff did not activate");
  await evaluate(cdp, `window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }))`);
  await waitFor(cdp, `__neonSerpentTest.snapshot().shield`, value => value === false, 3000);
  await evaluate(cdp, `window.dispatchEvent(new KeyboardEvent("keydown", { key: "p", bubbles: true }))`);
  const shieldRescue = await evaluate(cdp, `__neonSerpentTest.snapshot()`);
  assert(shieldRescue.state === "paused" && !shieldRescue.shield, "Shield did not rescue the collision");

  await navigate(cdp, PAGE_URL);
  await evaluate(cdp, `document.querySelector("#startButton").click()`);
  await sleep(80);
  await evaluate(cdp, `(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  })()`);
  await sleep(80);
  const autoPaused = await evaluate(cdp, `({
    state: __neonSerpentTest.snapshot().state,
    pauseVisible: !document.querySelector("#pauseScreen").hidden
  })`);
  assert(autoPaused.state === "paused" && autoPaused.pauseVisible, "Visibility change did not auto-pause");

  await evaluate(cdp, `localStorage.setItem("neonSerpent.muted", "false")`);
  await navigate(cdp, PAGE_URL);
  await evaluate(cdp, `document.querySelector("#soundButton").click()`);
  const mutedLabel = await evaluate(cdp, `document.querySelector("#soundButton").getAttribute("aria-label")`);
  assert(mutedLabel === "开启音效", "Sound button did not update its accessible label after muting");
  await navigate(cdp, PAGE_URL);
  const persistedMute = await evaluate(cdp, `({
    label: document.querySelector("#soundButton").getAttribute("aria-label"),
    stored: localStorage.getItem("neonSerpent.muted")
  })`);
  assert(persistedMute.label === "开启音效" && persistedMute.stored === "true", "Mute state did not persist after reload");

  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 375,
    height: 812,
    deviceScaleFactor: 1,
    mobile: true,
    screenWidth: 375,
    screenHeight: 812
  });
  await navigate(cdp, PAGE_URL);
  const mobile = await evaluate(cdp, `(() => {
    const viewportWidth = document.documentElement.clientWidth;
    const selectors = [".app", ".score-strip", "#canvasFrame", "#menuScreen", ...Array.from({length: 3}, (_, i) => '.mode-card:nth-child(' + (i + 1) + ')')];
    const geometry = selectors.map((selector) => {
      const element = document.querySelector(selector);
      const rect = element?.getBoundingClientRect();
      return rect ? { selector, left: rect.left, right: rect.right, width: rect.width } : { selector, missing: true };
    });
    return {
      innerWidth,
      clientWidth: viewportWidth,
      scrollWidth: document.documentElement.scrollWidth,
      geometry,
      dpadDisplay: getComputedStyle(document.querySelector(".mobile-controls")).display,
      modeRects: [...document.querySelectorAll(".mode-card")].map((element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right, width: rect.width };
      }),
      startRect: (() => {
        const rect = document.querySelector("#startButton").getBoundingClientRect();
        return { left: rect.left, right: rect.right, width: rect.width };
      })()
    };
  })()`);
  assert(mobile.scrollWidth <= mobile.clientWidth, `Mobile page has horizontal overflow: ${JSON.stringify(mobile)}`);
  assert(mobile.dpadDisplay === "grid", "Mobile D-pad is not visible at 375px");
  assert(mobile.modeRects.every((rect) => rect.left >= 0 && rect.right <= mobile.clientWidth), `Mobile mode cards overflow: ${JSON.stringify(mobile.modeRects)}`);
  assert(mobile.startRect.left >= 0 && mobile.startRect.right <= mobile.clientWidth, "Mobile start button overflows");
  await screenshot(cdp, "mobile-menu.png");

  await evaluate(cdp, `(() => {
    document.querySelector('.mode-card[data-mode="sprint"]').click();
    document.querySelector("#startButton").click();
  })()`);
  await sleep(220);
  await evaluate(cdp, `document.querySelector('.dpad-button[data-dir="pause"]').dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }))`);
  await sleep(100);
  const mobilePaused = await evaluate(cdp, `({
    overlayVisible: !document.querySelector("#overlay").hidden,
    pauseVisible: !document.querySelector("#pauseScreen").hidden,
    time: document.querySelector("#timeValue").textContent
  })`);
  assert(mobilePaused.overlayVisible && mobilePaused.pauseVisible, "Mobile pause button did not pause the game");
  await evaluate(cdp, `document.querySelector("#resumeButton").click()`);
  await sleep(100);
  await evaluate(cdp, `(() => {
    const canvas = document.querySelector("#gameCanvas");
    canvas.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch", clientX: 180, clientY: 300 }));
    canvas.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "touch", clientX: 180, clientY: 360 }));
  })()`);
  await sleep(120);
  const mobilePlaying = await evaluate(cdp, `({
    overlayHidden: document.querySelector("#overlay").hidden,
    canvasRect: (() => {
      const rect = document.querySelector("#gameCanvas").getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    })(),
    mode: document.querySelector("#modeName").textContent,
    time: document.querySelector("#timeValue").textContent,
    timeVisible: getComputedStyle(document.querySelector(".time-cell")).display !== "none"
  })`);
  assert(mobilePlaying.overlayHidden, "Mobile resume failed");
  assert(Math.abs(mobilePlaying.canvasRect.width - mobilePlaying.canvasRect.height) < 1, "Mobile canvas is not square");
  assert(mobilePlaying.mode === "90 秒狂飙", "Wrong mobile mode started");
  assert(mobilePlaying.timeVisible && mobilePlaying.time === "01:30", "Mobile sprint time is not visible");
  await screenshot(cdp, "mobile-gameplay.png");

  const accessibility = await evaluate(cdp, `({
    unlabeledButtons: [...document.querySelectorAll("button")].filter((button) => !(button.getAttribute("aria-label") || button.textContent.trim())).length,
    iconLabels: [...document.querySelectorAll(".icon-button")].map((button) => button.getAttribute("aria-label")),
    modeGroup: document.querySelector(".mode-grid").getAttribute("role"),
    radioCount: document.querySelectorAll('[role="radio"]').length,
    canvasLabel: document.querySelector("#gameCanvas").getAttribute("aria-label"),
    reducedMotionRule: [...document.styleSheets].some((sheet) => {
      try {
        return [...sheet.cssRules].some((rule) => rule.conditionText?.includes("prefers-reduced-motion"));
      } catch {
        return false;
      }
    })
  })`);
  assert(accessibility.unlabeledButtons === 0, "Found unlabeled buttons");
  assert(accessibility.radioCount === 3 && accessibility.modeGroup === "radiogroup", "Mode accessibility semantics missing");
  assert(Boolean(accessibility.canvasLabel), "Canvas accessible label missing");

  const result = {
    passed: true,
    desktop,
    modeSweep,
    keyboardModeSelection,
    started,
    paused,
    resumed,
    returned,
    gameplay: {
      firstCore,
      secondCore,
      doubleBuff,
      leveled,
      savedRecord,
      golden,
      slowBuff,
      timedOut,
      shieldRescue,
      classicCollision,
      obstacleCollision,
      tailGate,
      wrapBoundary,
      autoPaused
    },
    persistence: persistedMute,
    mobile,
    mobileInteraction: {
      mobilePaused,
      mobilePlaying
    },
    accessibility,
    consoleErrors
  };
  await writeFile(
    join(EVIDENCE_DIR, "browser-smoke.json"),
    JSON.stringify(result, null, 2),
    "utf8"
  );
  console.log(JSON.stringify(result, null, 2));
} finally {
  try {
    cdp?.socket.close();
  } catch {
    // Ignore shutdown errors.
  }
  chrome.kill();
}
