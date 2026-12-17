import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromePath, projectFileUrl, projectPath } from "./test-paths.mjs";

const CHROME = chromePath;
const PAGE_URL = `${projectFileUrl("games", "neon-serpent", "index.html")}?test=1`;
const PORT = 9347;
const PROFILE = join(tmpdir(), "neon-serpent-qa-targeted");
const OUTPUT = projectPath("docs", "qa-evidence", "qa-targeted-retest.json");
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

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

function connectCdp(url) {
  const socket = new WebSocket(url);
  const pending = new Map();
  let nextId = 0;

  socket.addEventListener("message", event => {
    const message = JSON.parse(event.data);
    if (!message.id) return;
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    if (message.error) request.reject(new Error(message.error.message));
    else request.resolve(message.result);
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
    }
  };
}

let cdp;
try {
  const pages = await waitForDebugger();
  const page = pages.find(item => item.type === "page");
  if (!page) throw new Error("No Chrome page target found");

  cdp = connectCdp(page.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Page.navigate", { url: PAGE_URL });
  await sleep(700);

  const evaluation = await cdp.send("Runtime.evaluate", {
    awaitPromise: true,
    returnByValue: true,
    expression: `(async () => {
      const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
      const bridge = window.__neonSerpentTest;
      if (!bridge) throw new Error("Test bridge unavailable");

      document.querySelector('.mode-card[data-mode="classic"]').click();
      document.getElementById("startButton").click();
      await sleep(50);

      const obstacleTarget = bridge.placeObstacleAhead();
      const obstacleBefore = bridge.snapshot();
      bridge.advanceOneTick();
      const obstacleAfter = bridge.snapshot();
      const obstacleCollision = {
        target: obstacleTarget,
        beforeState: obstacleBefore.state,
        afterState: obstacleAfter.state,
        gameOverTitle: document.getElementById("gameOverTitle").textContent,
        passed: obstacleBefore.state === "running" &&
          obstacleAfter.state === "gameover" &&
          document.getElementById("gameOverTitle").textContent === "撞上障碍"
      };

      document.getElementById("restartButton").click();
      await sleep(50);
      const tailSetup = bridge.setupTailGateScenario();
      const tailBefore = bridge.snapshot();
      bridge.advanceOneTick();
      const tailAfter = bridge.snapshot();
      const tailGate = {
        setup: tailSetup,
        beforeHead: tailBefore.snake[0],
        beforeTail: tailBefore.snake[tailBefore.snake.length - 1],
        afterState: tailAfter.state,
        afterHead: tailAfter.snake[0],
        passed: tailBefore.state === "running" &&
          tailSetup.direction.y === 1 &&
          tailSetup.head.x === tailSetup.tail.x &&
          tailSetup.head.y + 1 === tailSetup.tail.y &&
          tailAfter.state === "running" &&
          tailAfter.snake[0].x === tailSetup.tail.x &&
          tailAfter.snake[0].y === tailSetup.tail.y
      };

      return {
        ac020: obstacleCollision,
        ac021: tailGate,
        passed: obstacleCollision.passed && tailGate.passed
      };
    })()`
  });

  const result = evaluation.result.value;
  await mkdir(projectPath("docs", "qa-evidence"), { recursive: true });
  await writeFile(OUTPUT, JSON.stringify({
    generatedAt: new Date().toISOString(),
    entry: PAGE_URL,
    result
  }, null, 2));

  console.log(JSON.stringify(result, null, 2));
  if (!result?.passed) process.exitCode = 1;
} finally {
  try {
    cdp?.socket.close();
  } catch {
    // Ignore cleanup errors.
  }
  chrome.kill();
  await sleep(200);
  await rm(PROFILE, { recursive: true, force: true }).catch(() => {});
}
