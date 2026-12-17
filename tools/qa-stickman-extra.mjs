import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromePath, projectFileUrl, projectPath } from "./test-paths.mjs";

const PORT = 9730 + Math.floor(Math.random() * 80);
const PROFILE = join(tmpdir(), `funpocket-qa-stickman-extra-${process.pid}-${Date.now()}`);
const TEST_URL = `${projectFileUrl("games", "stickman-breakout", "index.html")}?test=1`;
const EVIDENCE_DIR = projectPath("docs", "stickman-evidence");
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const errors = [];

const chrome = spawn(chromePath, [
  "--headless=new",
  "--disable-gpu",
  "--no-sandbox",
  "--no-first-run",
  "--no-default-browser-check",
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${PROFILE}`,
  "about:blank"
], { stdio: ["ignore", "ignore", "ignore"] });

async function targets() {
  for (let i = 0; i < 100; i += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      if (response.ok) return await response.json();
    } catch {
      // Chrome is still starting.
    }
    await sleep(100);
  }
  throw new Error("Chrome DevTools endpoint unavailable");
}

async function connect(url) {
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
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  return {
    socket,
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
  const response = await cdp.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true
  });
  if (response.exceptionDetails) {
    throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text || "Runtime evaluation failed");
  }
  return response.result.value;
}

let cdp;
let summary;
try {
  await rm(PROFILE, { recursive: true, force: true });
  await mkdir(EVIDENCE_DIR, { recursive: true });
  const pages = await targets();
  const page = pages.find(item => item.type === "page");
  if (!page?.webSocketDebuggerUrl) throw new Error("No page target");
  cdp = await connect(page.webSocketDebuggerUrl);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Log.enable");
  cdp.on("Runtime.exceptionThrown", params => errors.push(params.exceptionDetails?.exception?.description || params.exceptionDetails?.text || "Unhandled exception"));
  cdp.on("Log.entryAdded", params => {
    if (params.entry?.level === "error") errors.push(params.entry.text);
  });
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  const loaded = cdp.once("Page.loadEventFired");
  await cdp.send("Page.navigate", { url: TEST_URL });
  await loaded;
  await sleep(250);

  const extra = await evaluate(cdp, `(() => {
    const t = __stickmanTest;

    t.startLevel(0);
    t.setPlayer({ x: 492, y: 424, vx: 0, vy: 0, grounded: true, groundedOn: null, jumpsUsed: 0 });
    t.press("right", true);
    let edge = null;
    for (let i = 0; i < 30; i += 1) {
      const current = t.advance(0.012);
      if (!current.player.grounded) {
        edge = current;
        break;
      }
    }
    t.jump();
    const coyoteJump = t.advance(0.02);
    t.press("right", false);

    t.startLevel(0);
    t.setPlayer({ x: 110, y: 416, vx: 0, vy: 210, grounded: false, groundedOn: null, jumpsUsed: 2 });
    t.jump();
    const jumpBuffer = t.advance(0.09);

    t.startLevel(0);
    t.setPlayer({ x: 180, y: 424, vx: 0, vy: 0, grounded: true, groundedOn: null, jumpsUsed: 0 });
    const cameraStart = t.snapshot().cameraX;
    t.setPlayer({ x: 1500, y: 424, vx: 0, vy: 0, grounded: true, groundedOn: null, jumpsUsed: 0 });
    const cameraMiddle = t.snapshot().cameraX;
    t.setPlayer({ x: 2700, y: 424, vx: 0, vy: 0, grounded: true, groundedOn: null, jumpsUsed: 0 });
    const cameraEnd = t.snapshot().cameraX;

    t.startLevel(0);
    t.setPlayer({ x: 578, y: 440, vx: 0, vy: 0, grounded: false, groundedOn: null, jumpsUsed: 0 });
    t.press("right", true);
    const wallBlocked = t.advance(0.12);
    t.press("right", false);

    t.startLevel(1);
    t.resetEnemies();
    t.setPlayer({ x: 1300, y: 424, vx: 0, vy: 0, grounded: true, groundedOn: null, jumpsUsed: 0 });
    const chaseBefore = t.snapshot().enemies.find(enemy => enemy.type === "chaser");
    const chaseAfter = t.advance(0.25).enemies.find(enemy => enemy.type === "chaser");

    t.startLevel(1);
    t.resetEnemies();
    t.setPlayer({ x: 1100, y: 424, vx: 0, vy: 0, grounded: true, groundedOn: null, jumpsUsed: 0 });
    const farBefore = t.snapshot().enemies.find(enemy => enemy.type === "chaser");
    const farAfter = t.advance(0.25).enemies.find(enemy => enemy.type === "chaser");

    t.startLevel(0);
    t.setPlayer({ x: 120, y: 424, grounded: true, jumpsUsed: 0 });
    t.damagePlayer();
    const scoreBeforeRestart = t.snapshot().lives;
    t.togglePause(true);
    const pauseButtons = [...document.querySelectorAll("[data-overlay-action]")].map(button => button.dataset.overlayAction);
    const returnHref = document.querySelector('#overlay a[href="../../index.html"]')?.getAttribute("href") || null;
    document.querySelector('[data-overlay-action="restart-level"]').click();
    const restarted = t.snapshot();
    t.togglePause(true);
    document.querySelector('[data-overlay-action="resume"]').click();
    const resumed = t.snapshot();

    const prevented = ["ArrowLeft", "ArrowRight", "ArrowUp", "Space", " "].map(key => {
      const event = new KeyboardEvent("keydown", { key: key === "Space" ? " " : key, bubbles: true, cancelable: true });
      const dispatched = window.dispatchEvent(event);
      return { key, defaultPrevented: event.defaultPrevented, dispatched };
    });

    return {
      coyote: {
        leftGround: Boolean(edge),
        groundedWhenJump: edge?.player.grounded ?? true,
        jumpsUsed: coyoteJump.player.jumpsUsed,
        vy: coyoteJump.player.vy
      },
      jumpBuffer: {
        grounded: jumpBuffer.player.grounded,
        jumpsUsed: jumpBuffer.player.jumpsUsed,
        vy: jumpBuffer.player.vy
      },
      camera: { start: cameraStart, middle: cameraMiddle, end: cameraEnd },
      wall: { x: wallBlocked.player.x, w: wallBlocked.player.w },
      chase: {
        alert: chaseAfter.alert,
        dx: chaseAfter.x - chaseBefore.x,
        chaseSpeedReady: chaseAfter.dir === -1
      },
      patrol: {
        alert: farAfter.alert,
        dx: farAfter.x - farBefore.x,
        dir: farAfter.dir
      },
      pauseButtons,
      returnHref,
      scoreBeforeRestart,
      restarted: { state: restarted.state, lives: restarted.lives, levelIndex: restarted.levelIndex, score: restarted.levelScore },
      resumed: { state: resumed.state },
      prevented
    };
  })()`);

  const checks = {
    coyoteTime: extra.coyote.leftGround && !extra.coyote.groundedWhenJump && extra.coyote.jumpsUsed === 1 && extra.coyote.vy < 0,
    jumpBuffer: extra.jumpBuffer.grounded === false && extra.jumpBuffer.jumpsUsed === 1 && extra.jumpBuffer.vy < 0,
    cameraFollowAndClamp: extra.camera.start === 0 && extra.camera.middle > 1000 && extra.camera.end === 1840,
    solidWallBlocking: extra.wall.x + extra.wall.w <= 600.01,
    chaserAlert: extra.chase.alert === true && extra.chase.dx < -5 && extra.chase.chaseSpeedReady,
    farEnemyPatrol: extra.patrol.alert === false && extra.patrol.dx > 5 && extra.patrol.dir === 1,
    pauseMenuActions: ["resume", "restart-level"].every(action => extra.pauseButtons.includes(action)) && extra.returnHref === "../../index.html",
    restartFromPause: extra.scoreBeforeRestart === 2 && extra.restarted.state === "playing" && extra.restarted.lives === 3 && extra.restarted.levelIndex === 0 && extra.restarted.score === 0,
    resumeFromPause: extra.resumed.state === "playing",
    keyboardPreventDefault: extra.prevented.every(item => item.defaultPrevented && item.dispatched === false)
  };

  summary = {
    generatedAt: new Date().toISOString(),
    entry: TEST_URL,
    checks,
    evidence: extra,
    consoleErrors: errors,
    passed: Object.values(checks).every(Boolean) && errors.length === 0
  };
  await writeFile(join(EVIDENCE_DIR, "qa-stickman-extra.json"), JSON.stringify(summary, null, 2) + "\n", "utf8");
  console.log(JSON.stringify(summary, null, 2));
  if (!summary.passed) process.exitCode = 1;
} finally {
  try { cdp?.socket.close(); } catch { /* ignore */ }
  chrome.kill();
}
