# 桌面首屏适配与 GitHub 发布链路需求

## 1. 背景

当前网站已经包含：

- 根路径 `index.html`：FunPocket 游戏厅门户。
- `games/neon-serpent/index.html`：《霓光蛇潮》游戏。
- `release/wechat-web/`：CloudBase 静态托管发布目录。

近期有两个问题需要解决：

1. 电脑端用户反馈必须把页面拖到最下面才能看到完整游戏区域。该现象主要来自桌面布局按宽度放大方形棋盘，叠加顶部导航、HUD 和侧栏后，在常见 1280×800、1366×768 视口下超出首屏，而不是浏览器不兼容。
2. 当前发布依赖人工上传 ZIP，变更记录和回滚不够规范。项目应迁入 GitHub，由 GitHub Actions 自动构建、测试和发布，后续通过提交、分支和合并管理变更。

## 2. 桌面首屏适配目标

### 2.1 门户首页

在常见电脑视口下：

- 首屏必须显示可玩的《霓光蛇潮》游戏卡及选择控件。
- 用户不需要为了第一次选择游戏而滚动到页面中下部。
- 选择《霓光蛇潮》后，“开始游戏”按钮必须完整处于当前视口内。
- 如果通过界面逻辑自动滚动，只能作为兜底，不能依赖用户手动拖动；首选仍是紧凑首屏布局。
- 页面下方的 “下一款游戏”等补充信息允许继续位于折叠线以下。
- 不通过隐藏核心内容、缩小不可读文字或裁切卡片来伪装“适配”。

### 2.2 游戏页面

在 1280×800 与 1366×768 桌面视口下：

- 进入游戏后，棋盘容器 `#canvasFrame` 完整位于视口内，底边不得超过视口高度。
- 棋盘必须保持正方形，宽度与高度相等，桌面最短边原则上不少于 520 CSS 像素。
- 顶部 HUD、完整棋盘和必要侧栏信息不得相互重叠。
- 整页在参考视口下不应出现纵向溢出；用户无需滚动即可看到完整棋盘与底部边界。
- 不得使用 `overflow: hidden` 裁掉棋盘或把棋盘缩小到无法正常游玩。
- 键盘操作、暂停、重开和返回游戏厅入口保持可用。

### 2.3 移动端保持

- 375×812 手机视口保持当前完整可玩体验。
- 手机端允许页面纵向滚动，但不得出现整页横向溢出。
- 触控方向键、滑动、暂停、选择游戏和开始游戏不回归。

### 2.4 几何验收指标

下列指标必须写入自动化证据：

- 门户 1280×800、1366×768：
  - 可玩游戏卡 `getBoundingClientRect()` 的 `top >= 0` 且 `bottom <= innerHeight`。
  - 选中游戏后 `#startButton` 的 `top >= 0` 且 `bottom <= innerHeight`。
- 游戏页 1280×800、1366×768：
  - `#canvasFrame` 的 `top >= 0`、`bottom <= innerHeight`、`width === height`。
  - `canvasFrame.width >= 520`。
  - `document.documentElement.scrollHeight <= innerHeight + 1`。
- 记录修复前失败数据和修复后通过数据，测试脚本不得写死 `D:/codex_game`。

## 3. GitHub 仓库与变更管理

### 3.1 仓库内容边界

GitHub 仓库只管理 FunPocket/FunPocket 游戏项目文件，不提交工作区中其它无关项目。

需要忽略：

- `advanced-ranking-lab/`
- `recommendation-platform/`
- `output/`
- `resume_edit/`
- `resume_review_pages/`
- `resume_review.pdf`
- `wangguoliang_assets/`
- `wangguoliang_pdf_pages/`
- 根目录临时截图 `desktop-smoke.png`、`mobile-smoke.png`
- 生成型发布目录 `release/wechat-web/`
- ZIP、`.sha256` 产物
- 浏览器原始证据目录 `docs/evidence/`、`docs/qa-evidence/`、`docs/local-evidence/`、`docs/portal-evidence/`
- `.agents/`、`.codex/`、`.aws/` 等本地配置
- 密钥、令牌、日志和临时文件

需要提交：

- 根门户 `index.html`
- 游戏 `games/neon-serpent/index.html`
- `tools/` 中构建、测试与预览脚本
- `docs/` 中 Markdown 文档
- `.github/workflows/`
- `README.md`、`CHANGELOG.md`、`VERSION`、`THIRD_PARTY_NOTICES.md`
- 项目许可证/授权决策文档；不擅自替用户选择开源许可证

### 3.2 分支和提交

- 默认分支使用 `main`。
- 本次交付建立首个本地提交，只包含项目文件。
- 后续变更遵循：功能分支 → 提交 → Pull Request → CI → 合并 `main` → 自动部署。
- 不提交任何 GitHub Token、CloudBase Secret、身份证、备案材料或私有凭据。

### 3.3 CI 工作流

新增 `.github/workflows/ci.yml`：

- 触发：`push`、`pull_request`、`workflow_dispatch`。
- Runner：`windows-latest`，与现有 Chrome/CDP 测试脚本环境一致。
- Node.js 24（测试脚本使用 Node.js 内置 WebSocket）。
- 执行构建：`node tools/build-wechat-web.mjs`。
- 执行页面语法/结构检查。
- 执行门户回归：`node tools/portal-test.mjs`。
- 执行游戏核心回归：`node tools/qa-browser-test.mjs`。
- 执行碰撞定向回归：`node tools/qa-targeted-retest.mjs`。
- 执行稳定补充回归：`node tools/qa-portal-extra.mjs`。
- 执行在线分享链路测试：`node tools/web-share-test.mjs`。
- 测试脚本必须通过脚本相对路径定位 `index.html`、游戏页和发布目录，不写死 `D:/codex_game`。
- Chrome 路径支持 `CHROME_PATH` 环境变量，未设置时使用 runner 的标准 Chrome 安装路径。

### 3.4 GitHub Pages 自动部署

新增 `.github/workflows/deploy-pages.yml`：

- 触发：推送到 `main` 或手动 `workflow_dispatch`。
- 权限：
  - `contents: read`
  - `pages: write`
  - `id-token: write`
- 使用 `concurrency` 控制 Pages 部署，不并行覆盖发布。
- 构建项目并生成 `release/wechat-web/`。
- 上传整个 `release/wechat-web/`，确保根目录有门户 `index.html`，并包含 `games/neon-serpent/index.html`。
- 使用当前官方 GitHub Pages Actions 完成部署。
- 不依赖 CloudBase 密钥。

### 3.5 自定义域名

- GitHub Pages 部署成功后，可在仓库 Settings → Pages 中配置 `funpocket.site` 或 `www.funpocket.site`。
- DNS 步骤由文档说明，不在自动化中擅自修改 DNS。
- GitHub Pages 提供 HTTPS；自定义域名实际生效依赖 DNS、Pages 自定义域名验证和证书签发。
- 若继续使用 `funpocket.site` 并面向中国大陆访问，仍需自行确认备案和访问稳定性；GitHub Pages 是境外托管服务。

### 3.6 文档

新增或更新：

- `docs/github-workflow.md`：
  - 本地首次提交和推送步骤。
  - GitHub 新仓库创建步骤。
  - Pages Source 设置为 GitHub Actions。
  - CI/部署失败排查。
  - 自定义域名 DNS 配置说明。
  - 回滚步骤：`git revert`、恢复标签或重新部署上一个成功提交。
- `README.md`：增加 GitHub Actions、Pages 地址、本地构建和发布目录说明。
- `CHANGELOG.md`：记录桌面适配和 GitHub 发布链路。
- `VERSION`：升级为 `1.2.0-rc.1` 或语义合理的候选版本。

## 4. 权限与外部条件

- 当前环境没有已认证的 `gh` CLI，也没有 GitHub Token。
- 若无法通过已有凭据创建远端仓库，开发必须完成本地提交、工作流和操作文档，并把“创建远端仓库/首次 push”标为阻塞。
- 没有真实 GitHub 仓库、Pages 配置和公网部署结果时，不得声称 GitHub Pages 已上线。
- 不得把其他项目目录推送到远端。

## 5. 非目标

- 不新增第二款可玩游戏。
- 不改变《霓光蛇潮》核心玩法、计分或控制方式。
- 不删除 CloudBase 当前线上部署。
- 不自动购买 GitHub 付费功能，不自动变更域名 DNS。
- 不引入前端框架、第三方字体或外部图片。
- 不解决与本次无关的工作区其它项目。

## 6. 风险

- 游戏页桌面画布缩小后，Canvas `ResizeObserver`、键盘事件和触控布局必须回归，避免视觉变小但逻辑尺寸不一致。
- 门户为了首屏紧凑调整后，手机断点可能被桌面样式误伤。
- Windows Git 工作区存在大量未跟踪的无关目录，错误执行 `git add .` 会泄露或污染仓库。
- GitHub Pages 的站点可能位于 `/<repo>/` 子路径，所有跳转必须保持相对路径。
- GitHub Pages 与 CloudBase 是两套发布入口，文档必须明确当前主发布渠道和 CloudBase 的过渡/回滚角色。

## 7. 完成定义

本地交付完成需同时满足：

1. 桌面门户和游戏在 1280×800、1366×768 下的几何指标全部通过。
2. 原门户 19 项与游戏 30 项回归通过，手机端不回归。
3. `.github/workflows/ci.yml`、`.github/workflows/deploy-pages.yml` 和 GitHub 操作文档齐全。
4. 测试脚本支持 GitHub runner 路径。
5. 生成只包含游戏项目的 Git 提交，工作树中剩余项均为明确忽略的无关/生成文件。
6. 如凭据可用，则完成远端推送并触发 Actions；如不可用，则准确标记远端步骤为阻塞并给出用户可执行命令。
