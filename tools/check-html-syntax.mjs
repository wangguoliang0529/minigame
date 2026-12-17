import { readFile } from "node:fs/promises";
import { projectPath } from "./test-paths.mjs";

const pages = [
  { label: "portal", path: projectPath("index.html") },
  { label: "snake", path: projectPath("games", "neon-serpent", "index.html") },
  { label: "stickman", path: projectPath("games", "stickman-breakout", "index.html") },
  { label: "release-portal", path: projectPath("release", "wechat-web", "index.html") },
  {
    label: "release-snake",
    path: projectPath("release", "wechat-web", "games", "neon-serpent", "index.html")
  },
  {
    label: "release-stickman",
    path: projectPath("release", "wechat-web", "games", "stickman-breakout", "index.html")
  }
];

let failed = false;

for (const page of pages) {
  try {
    const html = await readFile(page.path, "utf8");
    const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
    if (!scripts.length) throw new Error("No inline script found");

    for (const match of scripts) {
      if (/\bsrc\s*=/i.test(match[0].slice(0, match[0].indexOf(">")))) {
        throw new Error("External script dependencies are not allowed");
      }
      new Function(match[1]);
    }

    if (page.label === "portal" || page.label === "release-portal") {
      if (!html.includes("games/neon-serpent/index.html") || !html.includes("games/stickman-breakout/index.html")) {
        throw new Error("Portal does not reference both game sub-routes");
      }
    }
    if (["snake", "stickman", "release-snake", "release-stickman"].includes(page.label)) {
      if (!html.includes("../../index.html")) {
        throw new Error("Game does not include the relative return-to-portal link");
      }
    }
    console.log(`PASS ${page.label}: ${scripts.length} inline script(s)`);
  } catch (error) {
    failed = true;
    console.error(`FAIL ${page.label}: ${error.message}`);
  }
}

if (failed) process.exit(1);
