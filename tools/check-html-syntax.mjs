import { readFile } from "node:fs/promises";
import { projectPath } from "./test-paths.mjs";

const pages = [
  { label: "portal", path: projectPath("index.html") },
  { label: "game", path: projectPath("games", "neon-serpent", "index.html") },
  { label: "release-portal", path: projectPath("release", "wechat-web", "index.html") },
  {
    label: "release-game",
    path: projectPath("release", "wechat-web", "games", "neon-serpent", "index.html")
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
      if (!html.includes("games/neon-serpent/index.html")) {
        throw new Error("Portal does not reference the game sub-route");
      }
    }
    if (page.label === "game" || page.label === "release-game") {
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
