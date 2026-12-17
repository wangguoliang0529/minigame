import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromePath, projectFileUrl, projectPath } from "./test-paths.mjs";

const CHROME = chromePath;
const NORMAL_URL = projectFileUrl("games", "stickman-breakout", "index.html");
const TEST_URL = `${NORMAL_URL}?test=1`;
const PORTAL_URL = projectFileUrl("index.html");
const PORT = 9570 + Math.floor(Math.random() * 80);
const PROFILE = join(tmpdir(), `funpocket-stickman-${process.pid}-${Date.now()}`);
const EVIDENCE_DIR = projectPath("docs", "stickman-evidence");
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const checks = [];
const consoleErrors = [];

function record(id, title, passed, actual, priority = "P0", evidence = "") {
  checks.push({ id, title, priority, status: passed ? "通过" : "失败", actual, evidence });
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
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      if (response.ok) return await response.json();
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
    throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text || "Runtime evaluation failed");
  }
  return response.result.value;
}

async function navigate(cdp, url) {
  const loaded = cdp.once("Page.loadEventFired");
  await cdp.send("Page.navigate", { url });
  await loaded;
  await sleep(240);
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
  if (!page?.webSocketDebuggerUrl) throw new Error("No page target");
  cdp = createCdp(page.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Log.enable");
  cdp.on("Runtime.exceptionThrown", params => consoleErrors.push(params.exceptionDetails?.exception?.description || params.exceptionDetails?.text || "Unhandled exception"));
  cdp.on("Log.entryAdded", params => {
    if (params.entry?.level === "error") consoleErrors.push(params.entry.text);
  });
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

  // Normal offline entry and menu.
  await navigate(cdp, NORMAL_URL);
  const menu = await evaluate(cdp, `({
    title: document.title,
    overlay: document.querySelector("#overlay").innerText,
    canvasLabel: document.querySelector("#gameCanvas").getAttribute("aria-label"),
    testBridge: typeof window.__stickmanTest,
    external: performance.getEntriesByType("resource").map(item => item.name),
    scriptSrcs: [...document.scripts].filter(script => script.src).length,
    links: document.querySelectorAll('link[rel="stylesheet"]').length,
    startFocused: document.activeElement?.dataset?.overlayAction === "start",
    ariaLive: document.querySelector("#liveRegion").getAttribute("aria-live")
  })`);
  record("STICK-AC-010/051", "离线菜单、无外链与可访问性", menu.title.includes("火柴人：极限突围") && menu.overlay.includes("开始突围") && menu.canvasLabel.includes("火柴人") && menu.testBridge === "undefined" && menu.external.length === 0 && menu.scriptSrcs === 0 && menu.links === 0 && menu.ariaLive === "polite", menu, "P0", "stickman-menu.png");
  await screenshot(cdp, "stickman-menu.png");

  await evaluate(cdp, `document.querySelector('[data-overlay-action="start"]').click()`);
  await sleep(100);
  const started = await evaluate(cdp, `({
    overlayHidden: document.querySelector("#overlay").hidden,
    lives: document.querySelector("#livesHud").textContent,
    level: document.querySelector("#levelHud").textContent,
    chips: document.querySelector("#chipsHud").textContent,
    kills: document.querySelector("#killsHud").textContent,
    score: document.querySelector("#scoreHud").textContent,
    canvas: (() => { const r = document.querySelector("#stageShell").getBoundingClientRect(); return { top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:r.width,height:r.height }; })(),
    viewport: { width: innerWidth, height: innerHeight },
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight
  })`);
  record("STICK-AC-011/012/047", "开始游戏、HUD 与桌面首屏", started.overlayHidden && started.lives === "♥♥♥" && started.level === "1 / 3" && started.score === "00000" && started.canvas.bottom <= 800.5 && started.canvas.width >= 520 && started.scrollWidth <= started.viewport.width && started.scrollHeight <= 801, started, "P0", "stickman-gameplay.png");
  await screenshot(cdp, "stickman-gameplay.png");

  // Use a clean test page for deterministic gameplay checks.
  await navigate(cdp, TEST_URL);
  const bridgeType = await evaluate(cdp, `({ stickman: typeof window.__stickmanTest, snake: typeof window.__neonSerpentTest, frozen: Object.isFrozen(window.__stickmanTest) })`);
  record("STICK-AC-060", "测试桥仅在测试入口启用且冻结", bridgeType.stickman === "object" && bridgeType.snake === "undefined" && bridgeType.frozen, bridgeType, "P1");

  // Keyboard movement and boundaries.
  await evaluate(cdp, `__stickmanTest.startLevel(0)`);
  await cdp.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "d", code: "KeyD", windowsVirtualKeyCode: 68 });
  const moved = await evaluate(cdp, `(() => { const a=__stickmanTest.snapshot().player.x; const b=__stickmanTest.advance(0.25); return { a, b:b.player.x, vx:b.player.vx, facing:b.player.facing }; })()`);
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "d", code: "KeyD", windowsVirtualKeyCode: 68 });
  const stopped = await evaluate(cdp, `(() => { const a=__stickmanTest.advance(0.35); return { vx:a.player.vx, facing:a.player.facing }; })()`);
  const leftBound = await evaluate(cdp, `(() => { const t=__stickmanTest; t.startLevel(0); t.setPlayer({ x:2,y:424,vx:0,vy:0,grounded:true }); t.press("left",true); t.advance(0.3); t.press("left",false); return t.snapshot().player.x; })()`);
  record("STICK-AC-014/016", "键盘左右移动、减速与地图边界", moved.b > moved.a + 25 && moved.vx > 0 && moved.facing === 1 && Math.abs(stopped.vx) < 2 && leftBound >= 0, { moved, stopped, leftBound }, "P0");

  const landed = await evaluate(cdp, `(() => { const t=__stickmanTest; t.startLevel(0); t.setPlayer({ x:130,y:285,vx:0,vy:180,grounded:false,jumpsUsed:1 }); const a=t.advance(1.0); return { y:a.player.y, vy:a.player.vy, grounded:a.player.grounded, groundedOn:a.player.groundedOn }; })()`);
  record("STICK-AC-015", "地面与平台碰撞稳定落地", Math.abs(landed.y - 424) < 0.8 && landed.grounded && Math.abs(landed.vy) < 0.1, landed, "P0");

  // Jump, double jump, third jump denied, landing reset.
  const jumps = await evaluate(cdp, `(() => {
    const t=__stickmanTest; t.startLevel(0); t.setPlayer({ x:200,y:424,vx:0,vy:0,grounded:true,jumpsUsed:0 });
    t.advance(0.02); const ground=t.snapshot();
    t.press("jump",true); const first=t.advance(0.08); t.press("jump",false);
    t.advance(0.16); t.press("jump",true); const second=t.advance(0.05); t.press("jump",false);
    t.advance(0.04); t.press("jump",true); const third=t.advance(0.03); t.press("jump",false);
    t.advance(1.0); const rest=t.snapshot();
    return { groundY:ground.player.y, first, second, third, rest };
  })()`);
  record("STICK-AC-017/018", "基础跳跃、二段跳与第三次跳跃限制", jumps.first.player.jumpsUsed === 1 && jumps.first.player.y < jumps.groundY && jumps.first.player.vy < 0 && jumps.second.player.jumpsUsed === 2 && jumps.second.player.vy < jumps.third.player.vy && jumps.third.player.jumpsUsed === 2 && jumps.rest.player.grounded && jumps.rest.player.jumpsUsed === 0, jumps, "P0");

  const moving = await evaluate(cdp, `(() => {
    const t=__stickmanTest; t.startLevel(1); const a=t.attachToMovingPlatform(0); const b=t.advance(0.55); return { before:a.player, after:b.player, platformBefore:a.movingPlatforms[0], platformAfter:b.movingPlatforms[0] }; })()`);
  record("STICK-AC-020", "移动平台带动玩家并折返运动", Math.abs((moving.after.x - moving.before.x) - (moving.platformAfter.x - moving.platformBefore.x)) < 0.8 && Math.abs(moving.after.y - moving.before.y) < 0.8 && Math.abs(moving.platformAfter.x - moving.platformBefore.x) > 2, moving, "P1");

  // Front attack, single hit, back attack invalid.
  const combat = await evaluate(cdp, `(() => {
    const t=__stickmanTest; t.startLevel(0); t.setPlayer({ x:200,y:424,vx:0,vy:0,facing:1,grounded:true,resetAttack:true });
    t.placeEnemyAt(38,4,"patrol"); t.attack(); const hit=t.advance(0.12);
    t.advance(0.06); const sameSwing=t.snapshot();
    t.advance(0.35); t.placeEnemyAt(-40,4,"patrol"); t.attack(); const back=t.advance(0.12);
    return { hit, sameSwing, back };
  })()`);
  record("STICK-AC-022/023/024", "近战攻击命中、单次结算与背后不命中", combat.hit.kills === 1 && combat.hit.levelScore === 100 && combat.hit.enemies.filter(enemy => !enemy.alive).length === 1 && combat.sameSwing.kills === 1 && combat.sameSwing.levelScore === 100 && combat.back.kills === 1 && combat.back.levelScore === 100, combat, "P0");

  const stomp = await evaluate(cdp, `(() => {
    const t=__stickmanTest; t.startLevel(0); t.resetEnemies();
    t.setPlayer({ x:200,y:330,vx:0,vy:260,grounded:false,jumpsUsed:1,resetAttack:true });
    t.placeEnemyAt(4,72,"patrol"); const before=t.snapshot(); const after=t.advance(0.12); return { before, after };
  })()`);
  record("STICK-AC-025", "从上方踩敌反弹并计分", stomp.after.kills === 1 && stomp.after.levelScore === 100 && stomp.after.player.vy < 0 && stomp.after.lives === 3, stomp, "P1");

  const sideHit = await evaluate(cdp, `(() => {
    const t=__stickmanTest; t.startLevel(0); t.resetEnemies(); t.setPlayer({ x:200,y:424,vx:0,vy:0,grounded:true,invuln:0,resetAttack:true });
    t.placeEnemyAt(8,4,"patrol"); const hit=t.advance(0.06); return hit;
  })()`);
  record("STICK-AC-026", "侧向碰敌扣血并复活", sideHit.lives === 2 && sideHit.invuln > 0 && sideHit.state === "playing" && sideHit.player.x === sideHit.checkpoint.x, sideHit, "P0");

  const invuln = await evaluate(cdp, `(() => {
    const t=__stickmanTest; t.startLevel(0); t.resetEnemies();
    t.damagePlayer(); const after1=t.snapshot(); t.damagePlayer(); const blocked=t.snapshot();
    t.advance(1.1); t.damagePlayer(); const after2=t.snapshot();
    t.advance(1.1); t.damagePlayer(); const over=t.snapshot();
    return { after1, blocked, after2, over };
  })()`);
  record("STICK-AC-029/033", "受击无敌与生命归零失败", invuln.after1.lives === 2 && invuln.blocked.lives === 2 && invuln.after2.lives === 1 && invuln.over.lives === 0 && invuln.over.state === "gameover", invuln, "P0");
  await screenshot(cdp, "stickman-gameover.png");

  const retry = await evaluate(cdp, `(() => { const t=__stickmanTest; t.restartLevel(); return t.snapshot(); })()`);
  record("STICK-AC-034", "失败后重试正确重置本关", retry.state === "playing" && retry.lives === 3 && retry.levelScore === 0 && retry.chipsCollected === 0 && retry.kills === 0 && retry.enemies.every(enemy => enemy.alive), retry, "P0");

  const hazards = await evaluate(cdp, `(() => {
    const t=__stickmanTest; t.startLevel(0); const spike=t.snapshot().spikes[0]; t.setPlayer({ x:spike.x+20,y:spike.y-25,vx:0,vy:0,grounded:false,invuln:0 }); const spikeHit=t.advance(0.04);
    t.startLevel(0); t.setPlayer({ x:200,y:660,vx:0,vy:0,grounded:false,invuln:0 }); const fall=t.advance(0.05);
    return { spikeHit, fall };
  })()`);
  record("STICK-AC-031/032", "尖刺与掉坑伤害并返回检查点", hazards.spikeHit.lives === 2 && hazards.spikeHit.invuln > 0 && hazards.spikeHit.player.x === hazards.spikeHit.checkpoint.x && hazards.fall.lives === 2 && hazards.fall.player.y === hazards.fall.checkpoint.y, hazards, "P0");

  const chip = await evaluate(cdp, `(() => { const t=__stickmanTest; t.startLevel(0); t.setPlayer({ x:200,y:424,vx:0,vy:0,grounded:true,resetAttack:true }); const placed=t.placeChipAhead(); const hit=t.advance(0.05); const again=t.advance(0.05); return { placed, hit, again }; })()`);
  record("STICK-AC-035", "芯片收集与单次计分", chip.hit.chipsCollected === 1 && chip.hit.levelScore === 25 && chip.again.levelScore === 25 && chip.hit.chips.filter(item => item.collected).length === 1, chip, "P0");

  const pause = await evaluate(cdp, `(() => { const t=__stickmanTest; t.startLevel(0); t.setPlayer({ x:200,y:424,vx:0,vy:0,grounded:true }); const a=t.advance(0.2); t.togglePause(true); const p1=t.snapshot(); t.advance(1); const p2=t.snapshot(); t.togglePause(false); const r=t.advance(0.25); return { a,p1,p2,r }; })()`);
  record("STICK-AC-043", "暂停冻结计时与物理并可继续", pause.p1.state === "paused" && Math.abs(pause.p2.elapsedLevel - pause.p1.elapsedLevel) < 0.001 && Math.abs(pause.p2.worldTime - pause.p1.worldTime) < 0.001 && pause.r.state === "playing" && pause.r.elapsedLevel > pause.p1.elapsedLevel, pause, "P0");

  await evaluate(cdp, `__stickmanTest.startLevel(0)`);
  const hiddenPause = await evaluate(cdp, `(() => { Object.defineProperty(document,"hidden",{ configurable:true, value:true }); document.dispatchEvent(new Event("visibilitychange")); const s=__stickmanTest.snapshot(); Object.defineProperty(document,"hidden",{ configurable:true, value:false }); return s; })()`);
  record("STICK-AC-046", "页面隐藏自动暂停", hiddenPause.state === "paused", { state: hiddenPause.state }, "P1");
  await evaluate(cdp, `__stickmanTest.togglePause(false)`);

  const traversal = await evaluate(cdp, `(() => {
    const t=__stickmanTest; const results=[];
    for(let level=0; level<3; level+=1){
      t.startLevel(level,true); t.setEnemyFrozen(true);
      const first=t.snapshot();
      t.setPlayer({x:first.player.x,y:first.player.y,vx:0,vy:0,grounded:true,jumpsUsed:0,invuln:999,resetAttack:true});
      t.press("right",true);
      let steps=0, fell=false, previousX=t.snapshot().player.x, maxX=previousX; const falls=[];
      while(t.snapshot().state==="playing" && steps<1600){
        const s=t.snapshot();
        if(s.player.x < previousX-80) { fell=true; falls.push(Math.round(previousX)); }
        previousX=s.player.x;
        maxX=Math.max(maxX,s.player.x);
        const solids=[...s.platforms,...s.movingPlatforms];
        const feetY=s.player.y+s.player.h;
        const lookX=s.player.x+s.player.w+52;
        const hasFloorAhead=solids.some(platform => lookX>=platform.x && lookX<=platform.x+platform.w && platform.y>=feetY-3 && platform.y<=feetY+24);
        const spikeAhead=s.spikes.some(spike => spike.x+spike.w>=s.player.x+s.player.w && spike.x<=s.player.x+s.player.w+92 && Math.abs((spike.y+spike.h)-feetY)<20);
        const edgeAhead=!hasFloorAhead || spikeAhead;
        if(s.player.grounded && edgeAhead){
          t.press("jump",false); t.press("jump",true); t.press("jump",false);
        } else if(s.player.vy > -35 && s.player.jumpsUsed===1){
          t.press("jump",true); t.advance(0.02); t.press("jump",false);
        }
        t.advance(0.075); steps+=1;
      }
      t.press("right",false);
      const end=t.snapshot();
      results.push({level:level+1,state:end.state,x:end.player.x,exitX:end.exit.x,fell,falls,maxX,steps});
    }
    return results;
  })()`);
  record("STICK-AC-039/040", "三关原创地图可沿正常物理路径到达终点", traversal.length === 3 && traversal.every((item, index) => (index < 2 ? item.state === "levelClear" : item.state === "victory") && !item.fell), traversal, "P1");

  // Three-level flow and scoring.
  const runFlow = await evaluate(cdp, `(() => {
    const t=__stickmanTest; t.startLevel(0);
    t.setScore(125,0); const clear1=t.enterExit();
    const next1=t.nextLevel();
    t.setScore(200,clear1.bankedScore); const clear2=t.enterExit();
    const next2=t.nextLevel();
    t.setScore(300,clear2.bankedScore); const victory=t.enterExit();
    return { clear1,next1,clear2,next2,victory };
  })()`);
  const formula = result => result.total === result.actionScore + 500 + result.timeBonus && result.timeBonus === Math.max(0, 300 - Math.floor(result.time) * 5);
  record("STICK-AC-036/037/038/039/041", "三关过关、下一关、胜利与计分公式", runFlow.clear1.state === "levelClear" && formula(runFlow.clear1.lastResult) && runFlow.next1.levelIndex === 1 && runFlow.next1.state === "playing" && runFlow.next1.chipsTotal === 8 && runFlow.next1.enemiesTotal === 3 && runFlow.next1.movingPlatforms.length >= 4 && runFlow.clear2.state === "levelClear" && formula(runFlow.clear2.lastResult) && runFlow.next2.levelIndex === 2 && runFlow.next2.chipsTotal === 10 && runFlow.next2.enemiesTotal === 4 && runFlow.victory.state === "victory" && runFlow.victory.runResults.length === 3 && formula(runFlow.victory.lastResult) && runFlow.victory.score === runFlow.victory.bankedScore, runFlow, "P0", "stickman-victory.png");
  await screenshot(cdp, "stickman-victory.png");

  const saved = runFlow.victory;
  await navigate(cdp, TEST_URL);
  const reloaded = await evaluate(cdp, `__stickmanTest.snapshot()`);
  record("STICK-AC-042", "最佳总分与最佳总用时持久化", reloaded.bestScore === saved.bestScore && reloaded.bestTime !== null && Math.abs(reloaded.bestTime - saved.bankedTime) < 0.11, { bestScore: reloaded.bestScore, bestTime: reloaded.bestTime, expectedScore: saved.bestScore, expectedTime: saved.bankedTime }, "P1");

  // Mobile layout and touch combinations.
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 1, mobile: true, screenWidth: 375, screenHeight: 812 });
  await navigate(cdp, TEST_URL);
  await evaluate(cdp, `__stickmanTest.startLevel(0); __stickmanTest.setPlayer({ x:200,y:424,vx:0,vy:0,grounded:true,jumpsUsed:0,resetAttack:true })`);
  const mobileLayout = await evaluate(cdp, `(() => {
    const controls=[...document.querySelectorAll("[data-control]")].map(button=>({control:button.dataset.control,label:button.getAttribute("aria-label"),rect:(()=>{const r=button.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}})()}));
    const c=document.querySelector("#stageShell").getBoundingClientRect();
    return {innerWidth,clientWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,canvas:{left:c.left,right:c.right,width:c.width,height:c.height},controls,display:getComputedStyle(document.querySelector("#touchControls")).display};
  })()`);
  record("STICK-AC-048", "375×812 手机布局与五个触控键", mobileLayout.scrollWidth <= mobileLayout.clientWidth && mobileLayout.canvas.left >= 0 && mobileLayout.canvas.right <= mobileLayout.clientWidth && mobileLayout.display === "flex" && mobileLayout.controls.length === 5 && mobileLayout.controls.every(control => control.rect.left >= 0 && control.rect.right <= mobileLayout.clientWidth && control.label), mobileLayout, "P0", "stickman-mobile.png");
  await screenshot(cdp, "stickman-mobile.png");

  const touch = await evaluate(cdp, `(() => {
    const t=__stickmanTest; const fire=(control,type)=>document.querySelector('[data-control="'+control+'"]').dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:7,pointerType:"touch"}));
    fire("right","pointerdown"); fire("jump","pointerdown"); const a=t.advance(0.1); fire("jump","pointerup"); fire("right","pointerup");
    const b=t.advance(0.25); fire("left","pointerdown"); fire("attack","pointerdown"); const c=t.advance(0.08); fire("attack","pointerup"); fire("left","pointerup"); const d=t.advance(0.15);
    fire("pause","pointerdown"); const paused=t.snapshot(); fire("pause","pointerdown"); const resumed=t.snapshot();
    return { a,b,c,d,paused,resumed };
  })()`);
  record("STICK-AC-049/050", "触屏组合移动、跳跃、攻击与暂停", touch.a.player.jumpsUsed >= 1 && touch.a.player.vx > 0 && touch.b.player.x > touch.a.player.x && touch.c.player.facing === -1 && touch.c.player.attackSerial >= 1 && touch.d.player.attackSerial >= 1 && touch.paused.state === "paused" && touch.resumed.state === "playing", touch, "P0");

  // Storage blocked fallback.
  await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `Object.defineProperty(Storage.prototype,"getItem",{configurable:true,value(){throw new Error("blocked")}});Object.defineProperty(Storage.prototype,"setItem",{configurable:true,value(){throw new Error("blocked")}});`
  });
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await navigate(cdp, TEST_URL);
  const fallback = await evaluate(cdp, `(() => { const t=__stickmanTest; t.startGame(); const s=t.advance(0.1); return { state:s.state, bestScore:s.bestScore, bestTime:s.bestTime }; })()`);
  record("STICK-AC-042", "本地存储禁用时安全降级", fallback.state === "playing" && fallback.bestScore === 0 && fallback.bestTime === null, fallback, "P1");

  // Ordinary portal and game do not expose test bridges.
  await navigate(cdp, PORTAL_URL);
  const portalBridge = await evaluate(cdp, `typeof window.__stickmanTest`);
  record("STICK-AC-060", "门户普通入口不暴露火柴人测试桥", portalBridge === "undefined", { portalBridge }, "P1");

  record("STICK-AC-052", "全流程控制台无未处理异常", consoleErrors.length === 0, consoleErrors, "P1");

  const summary = {
    generatedAt: new Date().toISOString(),
    environment: { chrome: CHROME, desktop: "1280x800", mobile: "375x812", normalUrl: NORMAL_URL, testUrl: TEST_URL },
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
  await writeFile(join(EVIDENCE_DIR, "stickman-test.json"), JSON.stringify(summary, null, 2) + "\n", "utf8");
  console.log(JSON.stringify(summary, null, 2));
  if (summary.summary.failed > 0) process.exitCode = 1;
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  try { cdp?.socket.close(); } catch { /* ignore */ }
  chrome.kill();
  await sleep(200);
  await rm(PROFILE, { recursive: true, force: true }).catch(() => {});
}
