import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromePath, projectFileUrl, projectPath } from "./test-paths.mjs";

const CHROME = chromePath;
const NORMAL_URL = projectFileUrl("games", "neon-serpent", "index.html");
const TEST_URL = `${NORMAL_URL}?test=1`;
const PORT = 9547;
const PROFILE = join(tmpdir(), "funpocket-qa-portal-extra");
const EVIDENCE_DIR = projectPath("docs", "portal-evidence");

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

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function waitForDebugger() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      if (response.ok) return response.json();
    } catch {
      // Chrome may still be starting.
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

async function waitForSnapshot(cdp, predicate, timeoutMs = 1500) {
  const deadline = Date.now() + timeoutMs;
  let snapshot = await evaluate(cdp, `__neonSerpentTest.snapshot()`);
  while (!predicate(snapshot) && Date.now() < deadline) {
    await sleep(30);
    snapshot = await evaluate(cdp, `__neonSerpentTest.snapshot()`);
  }
  return snapshot;
}

async function navigate(cdp, url) {
  const loaded = cdp.once("Page.loadEventFired");
  await cdp.send("Page.navigate", { url });
  await loaded;
  await sleep(200);
}

async function pressKey(cdp, key, code, virtualKeyCode) {
  const common = {
    key,
    code,
    windowsVirtualKeyCode: virtualKeyCode,
    nativeVirtualKeyCode: virtualKeyCode
  };
  await cdp.send("Input.dispatchKeyEvent", {
    type: "keyDown",
    text: key === " " ? " " : key === "Enter" ? "\r" : undefined,
    unmodifiedText: key === "Enter" ? "\r" : undefined,
    ...common
  });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...common });
}

async function tapTouch(cdp, selector) {
  const point = await evaluate(cdp, `(() => {
    const rect = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  })()`);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ ...point, id: 1, radiusX: 2, radiusY: 2, force: 1 }]
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: []
  });
  // Wait past the fastest sprint tick (112ms) so the queued direction has
  // actually been applied before the test samples the game state.
  await sleep(150);
}

async function swipeTouch(cdp, selector, dx, dy) {
  const point = await evaluate(cdp, `(() => {
    const rect = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2
    };
  })()`);
  const start = { ...point, id: 2, radiusX: 2, radiusY: 2, force: 1 };
  const end = { ...start, x: point.x + dx, y: point.y + dy };
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [end] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(100);
}

async function startSprint(cdp) {
  await evaluate(cdp, `(() => {
    document.querySelector('.mode-card[data-mode="sprint"]').click();
    document.querySelector("#startButton").click();
  })()`);
  await sleep(55);
}

let cdp;

try {
  await rm(PROFILE, { recursive: true, force: true });
  await mkdir(EVIDENCE_DIR, { recursive: true });

  const targets = await waitForDebugger();
  const page = targets.find(target => target.type === "page");
  if (!page?.webSocketDebuggerUrl) throw new Error("No Chrome page target found");

  cdp = createCdp(page.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false
  });

  const sprintRuns = [];
  for (let run = 1; run <= 8; run += 1) {
    await navigate(cdp, TEST_URL);
    await startSprint(cdp);
    sprintRuns.push(await evaluate(cdp, `({
      run: ${run},
      shown: document.querySelector("#timeValue").textContent,
      state: __neonSerpentTest.snapshot().state,
      timeLeft: __neonSerpentTest.snapshot().timeLeft
    })`));
  }

  await navigate(cdp, TEST_URL);
  await evaluate(cdp, `document.querySelector('.mode-card[data-mode="wrap"]').focus()`);
  await pressKey(cdp, " ", "Space", 32);
  await sleep(120);
  const modeButtonSpace = await evaluate(cdp, `({
    menuVisible: !document.querySelector("#menuScreen").hidden,
    overlayHidden: document.querySelector("#overlay").hidden,
    checkedMode: document.querySelector(".mode-card.active")?.dataset.mode,
    state: __neonSerpentTest.snapshot().state
  })`);

  await evaluate(cdp, `document.querySelector("#startButton").focus()`);
  await pressKey(cdp, " ", "Space", 32);
  await sleep(120);
  const startButtonSpace = await evaluate(cdp, `({
    overlayHidden: document.querySelector("#overlay").hidden,
    mode: __neonSerpentTest.snapshot().mode,
    state: __neonSerpentTest.snapshot().state
  })`);

  await navigate(cdp, TEST_URL);
  await evaluate(cdp, `document.querySelector('.mode-card[data-mode="wrap"]').click(); document.querySelector("#startButton").focus()`);
  await pressKey(cdp, "Enter", "Enter", 13);
  await sleep(120);
  const startButtonEnter = await evaluate(cdp, `({
    overlayHidden: document.querySelector("#overlay").hidden,
    mode: __neonSerpentTest.snapshot().mode,
    state: __neonSerpentTest.snapshot().state
  })`);

  await navigate(cdp, TEST_URL);
  await evaluate(cdp, `document.activeElement?.blur()`);
  await pressKey(cdp, "Enter", "Enter", 13);
  await sleep(120);
  const noFocusEnter = await evaluate(cdp, `({
    overlayHidden: document.querySelector("#overlay").hidden,
    state: __neonSerpentTest.snapshot().state
  })`);

  const modeStarts = [];
  for (const mode of ["classic", "wrap", "sprint"]) {
    await navigate(cdp, TEST_URL);
    await evaluate(cdp, `document.querySelector('.mode-card[data-mode="${mode}"]').click(); document.querySelector("#startButton").click()`);
    await sleep(80);
    modeStarts.push(await evaluate(cdp, `({
      requested: "${mode}",
      actual: __neonSerpentTest.snapshot().mode,
      state: __neonSerpentTest.snapshot().state,
      overlayHidden: document.querySelector("#overlay").hidden
    })`));
  }

  await navigate(cdp, TEST_URL);
  await startSprint(cdp);
  await evaluate(cdp, `window.dispatchEvent(new KeyboardEvent("keydown", { key: "w", bubbles: true }))`);
  await sleep(180);
  const wasdUp = await evaluate(cdp, `__neonSerpentTest.snapshot().direction`);
  await evaluate(cdp, `window.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }))`);
  await sleep(180);
  const wasdLeft = await evaluate(cdp, `__neonSerpentTest.snapshot().direction`);

  await navigate(cdp, TEST_URL);
  await startSprint(cdp);
  await evaluate(cdp, `window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }))`);
  await sleep(180);
  const reverseGuard = await evaluate(cdp, `__neonSerpentTest.snapshot().direction`);

  await navigate(cdp, TEST_URL);
  await startSprint(cdp);
  const visibilityPause = await evaluate(cdp, `(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
    return {
      state: __neonSerpentTest.snapshot().state,
      pauseVisible: !document.querySelector("#pauseScreen").hidden
    };
  })()`);

  await navigate(cdp, TEST_URL);
  await startSprint(cdp);
  await evaluate(cdp, `__neonSerpentTest.placeItemAhead("core")`);
  await sleep(180);
  await evaluate(cdp, `__neonSerpentTest.forceGameOver("重开测试")`);
  await evaluate(cdp, `document.querySelector("#restartButton").click()`);
  await sleep(100);
  const restartState = await evaluate(cdp, `__neonSerpentTest.snapshot()`);

  await evaluate(cdp, `__neonSerpentTest.forceGameOver("返回测试")`);
  await evaluate(cdp, `document.querySelector("#backButton").click()`);
  await sleep(80);
  const menuAfterBack = await evaluate(cdp, `({
    state: __neonSerpentTest.snapshot().state,
    menuVisible: !document.querySelector("#menuScreen").hidden,
    score: document.querySelector("#scoreValue").textContent
  })`);

  await navigate(cdp, TEST_URL);
  await startSprint(cdp);
  const comboProgress = [];
  for (let count = 1; count <= 6; count += 1) {
    await evaluate(cdp, `__neonSerpentTest.placeItemAhead("core")`);
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const current = await evaluate(cdp, `__neonSerpentTest.snapshot().itemCount`);
      if (current === count) break;
      await sleep(30);
    }
    comboProgress.push(await evaluate(cdp, `({
      itemCount: __neonSerpentTest.snapshot().itemCount,
      combo: __neonSerpentTest.snapshot().combo,
      maxCombo: __neonSerpentTest.snapshot().maxCombo
    })`));
  }

  await navigate(cdp, TEST_URL);
  await startSprint(cdp);
  const comboBefore = await evaluate(cdp, `__neonSerpentTest.snapshot().itemCount`);
  await evaluate(cdp, `__neonSerpentTest.placeItemAhead("core")`);
  await waitForSnapshot(cdp, snapshot => snapshot.itemCount > comboBefore, 2000);
  const comboExpiry = await waitForSnapshot(cdp, snapshot => snapshot.combo === 1, 6000);

  await navigate(cdp, TEST_URL);
  await evaluate(cdp, `document.querySelector('.mode-card[data-mode="wrap"]').click(); document.querySelector("#startButton").click()`);
  await sleep(80);
  await evaluate(cdp, `__neonSerpentTest.placeItemAhead("slow")`);
  await waitForSnapshot(cdp, snapshot => snapshot.slowActive, 2000);
  const slowExpiry = await waitForSnapshot(cdp, snapshot => !snapshot.slowActive, 9000);

  await navigate(cdp, TEST_URL);
  await evaluate(cdp, `document.querySelector('.mode-card[data-mode="wrap"]').click(); document.querySelector("#startButton").click()`);
  await sleep(80);
  await evaluate(cdp, `__neonSerpentTest.placeItemAhead("double")`);
  await waitForSnapshot(cdp, snapshot => snapshot.doubleActive, 2000);
  const doubleExpiry = await waitForSnapshot(cdp, snapshot => !snapshot.doubleActive, 10000);

  await navigate(cdp, TEST_URL);
  await evaluate(cdp, `localStorage.setItem("neonSerpent.muted", "false"); location.reload()`);
  await sleep(250);
  await evaluate(cdp, `document.querySelector("#soundButton").click()`);
  const muteBeforeReload = await evaluate(cdp, `({
    stored: localStorage.getItem("neonSerpent.muted"),
    label: document.querySelector("#soundButton").getAttribute("aria-label")
  })`);
  await navigate(cdp, TEST_URL);
  const muteAfterReload = await evaluate(cdp, `({
    stored: localStorage.getItem("neonSerpent.muted"),
    label: document.querySelector("#soundButton").getAttribute("aria-label")
  })`);
  await evaluate(cdp, `localStorage.setItem("neonSerpent.muted", "false")`);

  await navigate(cdp, NORMAL_URL);
  const normalEntry = await evaluate(cdp, `({
    bridgeType: typeof window.__neonSerpentTest,
    menuVisible: !document.querySelector("#menuScreen").hidden,
    externalResources: performance.getEntriesByType("resource").length
  })`);

  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 375,
    height: 812,
    deviceScaleFactor: 1,
    mobile: true,
    screenWidth: 375,
    screenHeight: 812
  });
  await cdp.send("Emulation.setTouchEmulationEnabled", {
    enabled: true,
    maxTouchPoints: 5
  });
  await navigate(cdp, TEST_URL);
  const cards = await evaluate(cdp, `[...document.querySelectorAll(".mode-card")].map(card => {
    const rect = card.getBoundingClientRect();
    return { left: rect.left, right: rect.right };
  })`);
  await startSprint(cdp);
  const mobileSprint = await evaluate(cdp, `(() => {
    const timeCell = document.querySelector(".time-cell");
    const timeRect = timeCell.getBoundingClientRect();
    const controls = [...document.querySelectorAll(".dpad-button")].map(button => {
      const rect = button.getBoundingClientRect();
      return { dir: button.dataset.dir, visible: rect.width > 0 && rect.height > 0 };
    });
    return {
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      timeLabel: document.querySelector("#timeLabel").textContent,
      timeValue: document.querySelector("#timeValue").textContent,
      timeVisible: timeRect.width > 0 && timeRect.height > 0,
      controls
    };
  })()`);

  const mobileTouchDirections = [];
  for (const [dir, expected] of [
    ["up", { x: 0, y: -1 }],
    ["left", { x: -1, y: 0 }],
    ["down", { x: 0, y: 1 }],
    ["right", { x: 1, y: 0 }]
  ]) {
    await tapTouch(cdp, `.dpad-button[data-dir="${dir}"]`);
    const direction = await evaluate(cdp, `__neonSerpentTest.snapshot().direction`);
    mobileTouchDirections.push({
      dir,
      expected,
      actual: direction,
      passed: direction.x === expected.x && direction.y === expected.y
    });
  }

  await navigate(cdp, TEST_URL);
  await startSprint(cdp);
  await tapTouch(cdp, '.dpad-button[data-dir="pause"]');
  const mobilePause = await evaluate(cdp, `({
    state: __neonSerpentTest.snapshot().state,
    pauseVisible: !document.querySelector("#pauseScreen").hidden
  })`);
  await tapTouch(cdp, '.dpad-button[data-dir="pause"]');
  const mobileResume = await evaluate(cdp, `({
    state: __neonSerpentTest.snapshot().state,
    overlayHidden: document.querySelector("#overlay").hidden
  })`);

  await swipeTouch(cdp, "#gameCanvas", 0, 80);
  const mobileSwipe = await evaluate(cdp, `__neonSerpentTest.snapshot().direction`);

  const result = {
    generatedAt: new Date().toISOString(),
    sprintRuns,
    keyboard: {
      modeButtonSpace,
      startButtonSpace,
      startButtonEnter,
      noFocusEnter
    },
    modeStarts,
    keyboardDirections: { wasdUp, wasdLeft, reverseGuard },
    visibilityPause,
    restartState,
    menuAfterBack,
    comboProgress,
    comboExpiry: { combo: comboExpiry.combo, state: comboExpiry.state },
    slowExpiry: { slowActive: slowExpiry.slowActive, state: slowExpiry.state },
    doubleExpiry: { doubleActive: doubleExpiry.doubleActive, state: doubleExpiry.state },
    muteBeforeReload,
    muteAfterReload,
    normalEntry,
    mobileSprint: {
      ...mobileSprint,
      cards
    },
    mobileTouchDirections,
    mobilePause,
    mobileResume,
    mobileSwipe
  };

  result.passed =
    sprintRuns.every(run => run.shown === "01:30" && run.state === "running" && run.timeLeft <= 90 && run.timeLeft > 89) &&
    modeButtonSpace.menuVisible &&
    !modeButtonSpace.overlayHidden &&
    modeButtonSpace.checkedMode === "wrap" &&
    modeButtonSpace.state === "menu" &&
    startButtonSpace.overlayHidden &&
    startButtonSpace.mode === "wrap" &&
    startButtonSpace.state === "running" &&
    startButtonEnter.overlayHidden &&
    startButtonEnter.mode === "wrap" &&
    startButtonEnter.state === "running" &&
    noFocusEnter.overlayHidden &&
    noFocusEnter.state === "running" &&
    modeStarts.length === 3 &&
    modeStarts.every(item => item.actual === item.requested && item.state === "running" && item.overlayHidden) &&
    wasdUp.x === 0 &&
    wasdUp.y === -1 &&
    wasdLeft.x === -1 &&
    wasdLeft.y === 0 &&
    reverseGuard.x === 1 &&
    reverseGuard.y === 0 &&
    visibilityPause.state === "paused" &&
    visibilityPause.pauseVisible &&
    restartState.state === "running" &&
    restartState.score === 0 &&
    restartState.length === 5 &&
    restartState.level === 1 &&
    menuAfterBack.state === "menu" &&
    menuAfterBack.menuVisible &&
    menuAfterBack.score === "000000" &&
    comboProgress.length === 6 &&
    comboProgress.every((item, index) => item.itemCount === index + 1 && item.combo <= 5) &&
    comboProgress.at(-1).maxCombo === 5 &&
    comboExpiry.combo === 1 &&
    slowExpiry.slowActive === false &&
    slowExpiry.state === "running" &&
    doubleExpiry.doubleActive === false &&
    doubleExpiry.state === "running" &&
    muteBeforeReload.stored === "true" &&
    muteBeforeReload.label === "开启音效" &&
    muteAfterReload.stored === "true" &&
    muteAfterReload.label === "开启音效" &&
    normalEntry.bridgeType === "undefined" &&
    normalEntry.menuVisible &&
    normalEntry.externalResources === 0 &&
    mobileSprint.scrollWidth === mobileSprint.clientWidth &&
    mobileSprint.timeVisible &&
    mobileSprint.timeValue === "01:30" &&
    mobileSprint.controls.length === 5 &&
    mobileSprint.controls.every(control => control.visible) &&
    cards.length === 3 &&
    cards.every(card => card.left >= 0 && card.right <= mobileSprint.clientWidth) &&
    mobileTouchDirections.length === 4 &&
    mobileTouchDirections.every(item => item.passed) &&
    mobilePause.state === "paused" &&
    mobilePause.pauseVisible &&
    mobileResume.state === "running" &&
    mobileResume.overlayHidden &&
    mobileSwipe.x === 0 &&
    mobileSwipe.y === 1;

  await writeFile(
    join(EVIDENCE_DIR, "qa-portal-extra.json"),
    JSON.stringify(result, null, 2),
    "utf8"
  );
  console.log(JSON.stringify(result, null, 2));
  if (!result.passed) process.exitCode = 1;
} finally {
  try {
    cdp?.socket.close();
  } catch {
    // Ignore shutdown errors.
  }
  chrome.kill();
}
