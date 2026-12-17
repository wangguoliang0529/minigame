import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const releaseRoot = `${projectRoot}release/`;
const releaseDir = `${releaseRoot}wechat-web/`;
const portalSource = `${projectRoot}index.html`;
const gameSource = `${projectRoot}games/neon-serpent/index.html`;
const portalOutput = `${releaseDir}index.html`;
const gameOutput = `${releaseDir}games/neon-serpent/index.html`;

const version = (await readFile(`${projectRoot}VERSION`, "utf8")).trim();
const gameVersion = "1.0.2-rc.1";

await rm(releaseDir, { recursive: true, force: true });
await mkdir(`${releaseDir}games/neon-serpent/`, { recursive: true });
await copyFile(portalSource, portalOutput);
await copyFile(gameSource, gameOutput);

const sha256 = async path => createHash("sha256").update(await readFile(path)).digest("hex");
const portalHash = await sha256(portalOutput);
const gameHash = await sha256(gameOutput);

const headers = `# FunPocket 游戏厅静态站点响应头
/
  Cache-Control: public, max-age=0, must-revalidate

/index.html
  Cache-Control: public, max-age=0, must-revalidate

/games/neon-serpent/
  Cache-Control: public, max-age=0, must-revalidate

/games/neon-serpent/index.html
  Cache-Control: public, max-age=0, must-revalidate

/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
`;

const releaseReadme = `# FunPocket 游戏厅发布包

此目录是可直接上传到静态网站托管根目录的完整生产包。

## 页面结构

- \`index.html\`：FunPocket 游戏厅门户
- \`games/neon-serpent/index.html\`：《霓光蛇潮》游戏
- \`VERSION\`：门户版本
- \`release-manifest.json\`：版本、入口和文件校验值
- \`SHA256SUMS.txt\`：生产文件 SHA-256
- \`_headers\`：CloudBase/Netlify/Cloudflare Pages 可参考的缓存与安全头
- \`.nojekyll\`：GitHub Pages 兼容标记

## 上传到 CloudBase

1. 将整个目录的内容打成 ZIP，确保 \`index.html\` 位于 ZIP 根目录。
2. 打开 CloudBase → 环境 \`uneven-firefly\` → 静态网站托管。
3. 选择“本地项目上传” → “压缩包” → 上传 \`funpocket-site-${version}.zip\`。
4. 项目名称填 \`funpocket-site\`，项目框架选“其他”。
5. 安装命令、构建命令留空；构建产物目录填 \`./\`；部署路径填 \`/\`。
6. 部署成功后访问根域名，应显示游戏厅门户；选择《霓光蛇潮》后进入游戏。

## 使用 GitHub Actions

主发布链路为 GitHub Actions：合并到 \`main\` 后，CI 在 Windows runner 构建并执行浏览器回归，Pages 工作流上传本目录并发布。CloudBase 可继续作为手动发布或紧急回滚入口。

## 回滚

1. 在静态网站托管的部署历史中选择上一个成功版本。
2. 或重新上传上一版发布 ZIP，部署路径仍为 \`/\`。
3. 若无部署历史，将备份的上一版目录整体覆盖上传至根路径。
4. 清除 CDN 缓存后重新访问门户和游戏页面，确认版本与玩法正常。

## 边界

- 本方案只包含普通静态网页，不包含账号、排行榜或远程联机服务。
- 自定义域名与 ICP 备案由域名和 CloudBase 套餐状态决定。
- 玩家最高分和静音状态只保存在当前浏览器来源的 \`localStorage\`。
`;

await writeFile(`${releaseDir}_headers`, headers, "utf8");
await writeFile(`${releaseDir}.nojekyll`, "This file keeps GitHub Pages from running Jekyll.\n", "utf8");
await writeFile(`${releaseDir}README.md`, releaseReadme, "utf8");
await writeFile(`${releaseDir}VERSION`, `${version}\n`, "utf8");
await writeFile(
  `${releaseDir}SHA256SUMS.txt`,
  `${portalHash}  index.html\n${gameHash}  games/neon-serpent/index.html\n`,
  "utf8"
);

const archiveName = `funpocket-site-v${version}.zip`;
await writeFile(`${releaseDir}release-manifest.json`, JSON.stringify({
  product: "FunPocket 游戏厅",
  version,
  entry: "index.html",
  portalSha256: portalHash,
  generatedAt: new Date().toISOString(),
  deploymentTarget: "static HTTPS hosting root",
  containsTestScripts: false,
  archive: archiveName,
  games: [
    {
      id: "neon-serpent",
      title: "霓光蛇潮",
      version: gameVersion,
      path: "games/neon-serpent/index.html",
      sha256: gameHash
    }
  ]
}, null, 2) + "\n", "utf8");

const zipPath = `${releaseRoot}${archiveName}`;
const quotePowerShell = value => `'${value.replaceAll("'", "''")}'`;
const compression = spawnSync("powershell.exe", [
  "-NoProfile",
  "-Command",
  `Compress-Archive -Path ${quotePowerShell(`${releaseDir}*`)} -DestinationPath ${quotePowerShell(zipPath)} -Force`
], { stdio: "inherit" });

if (compression.status !== 0) {
  throw new Error(`Failed to create ZIP archive (${compression.status})`);
}

const zipHash = await sha256(zipPath);
await writeFile(`${zipPath}.sha256`, `${zipHash}  ${archiveName}\n`, "utf8");

console.log(`Built ${portalOutput}`);
console.log(`Portal SHA-256 ${portalHash}`);
console.log(`Game SHA-256   ${gameHash}`);
console.log(`Archive        ${zipPath}`);
console.log(`ZIP SHA-256    ${zipHash}`);
