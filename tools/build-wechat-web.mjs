import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const releaseRoot = `${projectRoot}release/`;
const releaseDir = `${releaseRoot}wechat-web/`;
const version = (await readFile(`${projectRoot}VERSION`, "utf8")).trim();
const portalSource = `${projectRoot}index.html`;
const portalOutput = `${releaseDir}index.html`;

const games = [
  {
    id: "neon-serpent",
    title: "霓光蛇潮",
    version: "1.0.2-rc.1",
    source: `${projectRoot}games/neon-serpent/index.html`,
    relativePath: "games/neon-serpent/index.html"
  },
  {
    id: "stickman-breakout",
    title: "火柴人：极限突围",
    version: "1.0.0-rc.1",
    source: `${projectRoot}games/stickman-breakout/index.html`,
    relativePath: "games/stickman-breakout/index.html"
  }
];

await rm(releaseDir, { recursive: true, force: true });
await mkdir(releaseDir, { recursive: true });
await copyFile(portalSource, portalOutput);

for (const game of games) {
  const output = `${releaseDir}${game.relativePath}`;
  await mkdir(`${releaseDir}games/${game.id}/`, { recursive: true });
  await copyFile(game.source, output);
}

const sha256 = async path => createHash("sha256").update(await readFile(path)).digest("hex");
const portalHash = await sha256(portalOutput);
for (const game of games) {
  game.sha256 = await sha256(`${releaseDir}${game.relativePath}`);
}

const cacheRules = [
  ["/", "public, max-age=0, must-revalidate"],
  ["/index.html", "public, max-age=0, must-revalidate"],
  ...games.flatMap(game => [
    [`/${game.relativePath.replace(/index\.html$/, "")}`, "public, max-age=0, must-revalidate"],
    [`/${game.relativePath}`, "public, max-age=0, must-revalidate"]
  ])
]
  .map(([path, value]) => `${path}\n  Cache-Control: ${value}`)
  .join("\n\n");

const headers = `# FunPocket 游戏厅静态站点响应头

${cacheRules}

/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
`;

const pageList = [
  "- `index.html`：FunPocket 游戏厅门户",
  ...games.map(game => `- \`${game.relativePath}\`：《${game.title}》游戏`)
].join("\n");

const releaseReadme = `# FunPocket 游戏厅发布包

此目录是可直接上传到静态网站托管根目录或由 GitHub Pages 发布的完整生产包。

## 页面结构

${pageList}
- \`VERSION\`：门户版本
- \`release-manifest.json\`：版本、入口和全部游戏校验值
- \`SHA256SUMS.txt\`：生产文件 SHA-256
- \`_headers\`：CloudBase/Netlify/Cloudflare Pages 可参考的缓存与安全头
- \`.nojekyll\`：GitHub Pages 兼容标记

## GitHub Pages

推送到 \`main\` 后，\`Deploy GitHub Pages\` 工作流会构建本目录并发布。不要手工提交本目录或 ZIP。

## CloudBase 手动上传

1. 将整个目录的内容打成 ZIP，确保 \`index.html\` 位于 ZIP 根目录。
2. 打开 CloudBase → 环境 \`uneven-firefly\` → 静态网站托管。
3. 选择“本地项目上传” → “压缩包” → 上传 \`funpocket-site-${version}.zip\`。
4. 项目名称填 \`funpocket-site\`，项目框架选“其他”。
5. 安装命令、构建命令留空；构建产物目录填 \`./\`；部署路径填 \`/\`。

## 回滚

- GitHub Pages：对提交执行 \`git revert\`，推送后自动重新部署。
- CloudBase：在部署历史选择上一个成功版本，或重新上传上一版发布 ZIP。
- 回滚后验证门户、两款游戏与返回游戏厅链路。

## 边界

- 本方案只包含普通静态网页，不包含账号、排行榜或远程联机服务。
- 玩家本地记录保存在当前浏览器来源的 \`localStorage\`。
`;

await writeFile(`${releaseDir}_headers`, headers, "utf8");
await writeFile(`${releaseDir}.nojekyll`, "This file keeps GitHub Pages from running Jekyll.\n", "utf8");
await writeFile(`${releaseDir}README.md`, releaseReadme, "utf8");
await writeFile(`${releaseDir}VERSION`, `${version}\n`, "utf8");
await writeFile(
  `${releaseDir}SHA256SUMS.txt`,
  [`${portalHash}  index.html`, ...games.map(game => `${game.sha256}  ${game.relativePath}`)].join("\n") + "\n",
  "utf8"
);

const archiveName = `funpocket-site-v${version}.zip`;
const manifest = {
  product: "FunPocket 游戏厅",
  version,
  entry: "index.html",
  portalSha256: portalHash,
  generatedAt: new Date().toISOString(),
  deploymentTarget: "static HTTPS hosting root",
  containsTestScripts: false,
  archive: archiveName,
  games: games.map(({ id, title, version: gameVersion, relativePath, sha256: hash }) => ({
    id,
    title,
    version: gameVersion,
    path: relativePath,
    sha256: hash
  }))
};
await writeFile(`${releaseDir}release-manifest.json`, JSON.stringify(manifest, null, 2) + "\n", "utf8");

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
for (const game of games) {
  console.log(`${game.id.padEnd(18)} SHA-256 ${game.sha256}`);
}
console.log(`Archive        ${zipPath}`);
console.log(`ZIP SHA-256    ${zipHash}`);
