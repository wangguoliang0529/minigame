import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const chromePath = process.env.CHROME_PATH
  || (process.platform === "win32"
    ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
    : process.platform === "darwin"
      ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
      : "/usr/bin/google-chrome");

export function projectPath(...segments) {
  return join(projectRoot, ...segments);
}

export function projectFileUrl(...segments) {
  return pathToFileURL(projectPath(...segments)).href;
}
