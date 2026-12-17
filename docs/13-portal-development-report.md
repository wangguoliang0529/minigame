# FunPocket 游戏门户改版开发报告

## 阶段结论

门户和《霓光蛇潮》子路径迁移已完成，本地文件、静态 HTTP 和发布包验证通过。CloudBase 线上仍是旧版单游戏部署，尚未上传本版本。

当前版本：`1.1.0-rc.1`

## 实现内容

### 根门户

- 根 `index.html` 改为 FunPocket 游戏厅。
- 顶部导航：首页、全部游戏、竞技挑战、即将上线。
- 游戏库显示《霓光蛇潮》和两项明确标注“筹备中”的占位内容。
- 初始未选择任何游戏，“开始游戏”按钮禁用。
- 点击游戏卡或使用键盘 Enter/Space 选择后，卡片显示选中态，详情和按钮同步启用。
- 点击“开始游戏”跳转到 `games/neon-serpent/index.html`。
- “即将上线”筛选会隐藏可玩游戏、显示筹备项并清除选择。
- 手机端选择后自动将“开始游戏”按钮滚动到完整可见位置。

### 游戏页面

- 《霓光蛇潮》完整迁移到 `games/neon-serpent/index.html`。
- 新增“返回游戏厅”入口，指向相对路径 `../../index.html`。
- 原有三模式、计分、连击、等级、障碍、道具、倒计时、触控、静音和最高分逻辑保持不变。
- 线上游戏继续显示分享按钮；`file://` 模式继续隐藏分享按钮。

### 构建与发布

- `tools/build-wechat-web.mjs` 现在生成完整门户发布目录，包含：
  - `index.html`
  - `games/neon-serpent/index.html`
  - `VERSION`
  - `README.md`
  - `_headers`
  - `.nojekyll`
  - `release-manifest.json`
  - `SHA256SUMS.txt`
- 生成 ZIP：`release/funpocket-site-v1.1.0-rc.1.zip`
- ZIP SHA-256：`3e92feb3985e1bd9e04456bfb79d6494c9f18f07ce13554499f7fda0920a9a97`
- 门户 SHA-256：`15a35f8ce21f4f5f866a382c7b6476fa220875516d412ab3023e2e1420d71199`
- 游戏 SHA-256：`56536bea7c5ce0ae8d8039cc39696e1b2dd4aa87756632eb93375076551334c6`

## 自动化测试

| 测试 | 结果 | 证据 |
| --- | --- | --- |
| 门户独立浏览器回归 | 19 / 19 通过 | `docs/portal-evidence/portal-test.json` |
| 原游戏核心回归 | 30 / 30 通过 | `docs/qa-evidence/qa-browser-test.json` |
| 游戏补充回归 | 通过 | `docs/qa-evidence/qa-regression-extra.json` |
| 障碍碰撞与蛇尾定向回归 | 通过 | `docs/qa-evidence/qa-targeted-retest.json` |
| 发布包在线分享测试 | 通过 | `docs/qa-evidence/web-share-test.json` |
| 开发冒烟回归 | 通过 | `docs/evidence/browser-smoke.json` |

门户证据包含桌面、手机、即将上线、已选择、离线游戏页和 HTTP 游戏页截图，保存在 `docs/portal-evidence/`。

## 运行方式

- 本地门户：双击根目录 `index.html`。
- 本地游戏：直接打开 `games/neon-serpent/index.html`。
- 发布目录预览：运行 `node tools/serve-wechat-web.mjs`，访问 `http://127.0.0.1:4173/`。
- 重新打包：运行 `node tools/build-wechat-web.mjs`。

## 未完成与交接

1. CloudBase 线上尚未上传新 ZIP，根地址仍显示旧版单游戏。
2. 域名 `funpocket.site` 尚未绑定；CloudBase 免费体验版不支持自定义域名，且新注册域名需完成后续实名/备案条件。
3. 需要由用户在 CloudBase 静态网站托管上传 `funpocket-site-v1.1.0-rc.1.zip`，部署路径 `/`。
4. 上传后由独立 QA 对公网根地址执行门户、选择和游戏跳转验收。

本报告不代表 QA 最终验收或策划最终放行。
