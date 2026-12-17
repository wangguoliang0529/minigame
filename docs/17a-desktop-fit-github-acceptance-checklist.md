# 桌面首屏适配与 GitHub 发布链路验收清单

## 使用规则

- 状态填写：`未测`、`通过`、`失败`、`阻塞`、`不适用`。
- QA 必须实际运行页面与脚本，不直接采用开发自测结论。
- 未登录 GitHub 或没有远端仓库时，远端创建、推送、Actions 和 Pages 公网结果必须标为阻塞。
- 不得用裁切、隐藏棋盘或不可用的小棋盘代替桌面适配。

## A. 门户桌面首屏

| 编号 | 优先级 | 验收项 | 操作步骤 | 预期结果 | 状态/证据 |
| --- | --- | --- | --- | --- | --- |
| FIT-GH-AC-001 | P0 | 1280×800 首屏可见游戏卡 | 以 1280×800 打开根门户 | 可玩的《霓光蛇潮》卡片完整位于首屏，用户无需滚动即可选择 | 未测 |
| FIT-GH-AC-002 | P0 | 1280×800 选择后开始可见 | 选择《霓光蛇潮》 | “开始游戏”按钮完整位于视口内且可用 | 未测 |
| FIT-GH-AC-003 | P0 | 1366×768 首屏可见游戏卡 | 以 1366×768 打开根门户 | 可玩卡片完整可见且可操作 | 未测 |
| FIT-GH-AC-004 | P0 | 1366×768 选择后开始可见 | 选择《霓光蛇潮》 | “开始游戏”按钮完整位于视口内且可用 | 未测 |
| FIT-GH-AC-005 | P1 | 门户桌面视觉质量 | 检查 1280×800、1366×768 截图 | 首屏紧凑但层级清楚，不出现重叠、裁切或不可读文字 | 未测 |
| FIT-GH-AC-006 | P0 | 门户导航不回归 | 依次点击四个导航项 | 筛选、数量、即将上线清选择和禁用按钮行为保持正确 | 未测 |

## B. 游戏桌面首屏

| 编号 | 优先级 | 验收项 | 操作步骤 | 预期结果 | 状态/证据 |
| --- | --- | --- | --- | --- | --- |
| FIT-GH-AC-007 | P0 | 1280×800 棋盘完整可见 | 进入游戏，测量 `#canvasFrame` | `top >= 0`、`bottom <= innerHeight`，无需滚动即可看到完整棋盘和底边 | 未测 |
| FIT-GH-AC-008 | P0 | 1366×768 棋盘完整可见 | 同上 | 完整棋盘位于视口内，无需滚到页面底部 | 未测 |
| FIT-GH-AC-009 | P0 | 1280×800 游戏页无纵向溢出 | 进入游戏并检查 `scrollHeight` | `scrollHeight <= innerHeight + 1`，棋盘和必要状态不被裁切 | 未测 |
| FIT-GH-AC-010 | P0 | 1366×768 游戏页无纵向溢出 | 同上 | `scrollHeight <= innerHeight + 1`，无需拖动页面 | 未测 |
| FIT-GH-AC-011 | P0 | 棋盘比例和可用尺寸 | 读取棋盘 `width`、`height` | 宽高相等，桌面最短边 `>= 520px`，没有被 `overflow:hidden` 截断 | 未测 |
| FIT-GH-AC-012 | P0 | 桌面游戏仍可实际操作 | 键盘移动、暂停/继续、重开、返回 | 操作正常，Canvas 逻辑与显示尺寸保持一致 | 未测 |
| FIT-GH-AC-013 | P1 | HUD 与侧栏不重叠 | 检查 1280×800、1366×768 截图和边界矩形 | HUD、棋盘、侧栏互不遮挡，关键内容可读 | 未测 |

## C. 移动端与既有回归

| 编号 | 优先级 | 验收项 | 操作步骤 | 预期结果 | 状态/证据 |
| --- | --- | --- | --- | --- | --- |
| FIT-GH-AC-014 | P0 | 门户手机端不回归 | 375×812 打开门户、筛选并选择 | 无横向溢出，卡片和开始按钮可操作 | 未测 |
| FIT-GH-AC-015 | P0 | 游戏手机端不回归 | 375×812 进入游戏、方向键、滑动、暂停 | 操作正常，无横向溢出 | 未测 |
| FIT-GH-AC-016 | P0 | 门户独立回归 | 运行 `node tools/portal-test.mjs` | 19 / 19 或更新后的全部用例通过，P0/P1 失败 0 | 未测 |
| FIT-GH-AC-017 | P0 | 游戏核心回归 | 运行 `node tools/qa-browser-test.mjs` | 30 / 30 通过，P0/P1 失败 0 | 未测 |
| FIT-GH-AC-018 | P0 | 碰撞定向回归 | 运行 `node tools/qa-targeted-retest.mjs` | 障碍碰撞与蛇尾临界两项通过 | 未测 |
| FIT-GH-AC-019 | P1 | 补充与分享回归 | 运行稳定版补充回归和 `web-share-test.mjs` | 全部通过，控制台未处理错误 0 | 未测 |
| FIT-GH-AC-020 | P1 | 修复前后证据 | 检查几何 JSON/截图 | 记录修复前会溢出的数据和修复后通过数据，含视口、URL、尺寸 | 未测 |

## D. Git 仓库与内容边界

| 编号 | 优先级 | 验收项 | 操作步骤 | 预期结果 | 状态/证据 |
| --- | --- | --- | --- | --- | --- |
| FIT-GH-AC-021 | P0 | 忽略文件配置 | 检查 `.gitignore` 和 `git status` | 无关项目、私有配置、生成证据、ZIP、发布目录和临时截图不会进入提交 | 未测 |
| FIT-GH-AC-022 | P0 | 默认分支与提交 | 检查 `git branch`、`git log`、`git show --stat` | 分支为 `main`，存在首个项目提交，提交内容仅含项目文件 | 未测 |
| FIT-GH-AC-023 | P0 | 敏感信息扫描 | 扫描跟踪文件 | 不含 GitHub Token、CloudBase Secret、身份证、密码或私有材料 | 未测 |
| FIT-GH-AC-024 | P1 | 构建产物不入库 | 检查 Git 跟踪列表 | `release/wechat-web/`、ZIP 和校验文件为生成物，不从 Git 跟踪 | 未测 |

## E. GitHub Actions

| 编号 | 优先级 | 验收项 | 操作步骤 | 预期结果 | 状态/证据 |
| --- | --- | --- | --- | --- | --- |
| FIT-GH-AC-025 | P0 | CI 工作流存在 | 检查 `.github/workflows/ci.yml` | 具名、可读，触达 push/PR/manual，使用 windows-latest 和 Node 24 | 未测 |
| FIT-GH-AC-026 | P0 | CI 构建与测试步骤完整 | 检查 CI YAML | 包含构建、语法检查、门户回归、游戏核心回归、定向回归、补充回归和分享测试 | 未测 |
| FIT-GH-AC-027 | P0 | 路径可移植 | 扫描测试脚本和 CI | 不写死 `D:/codex_game`，从脚本相对位置生成 file URL；支持 `CHROME_PATH` | 未测 |
| FIT-GH-AC-028 | P0 | Pages 工作流存在 | 检查 `.github/workflows/deploy-pages.yml` | push main/manual，具备 pages/id-token 权限、concurrency 和部署 environment | 未测 |
| FIT-GH-AC-029 | P0 | Pages 发布内容 | 检查工作流上传路径 | 上传 `release/wechat-web`，包含根门户与 `games/neon-serpent/index.html` | 未测 |
| FIT-GH-AC-030 | P1 | 工作流安全与可维护性 | 审查 YAML 和提交 | Actions 使用明确主版本，不使用用户输入拼接命令，不输出 Secret，不部署无关目录 | 未测 |
| FIT-GH-AC-031 | P0 | 本地模拟构建/测试命令 | 按 CI 相同命令在干净检出或当前仓库执行 | 构建和全部指定测试通过，退出码 0 | 未测 |

## F. 文档与远端发布

| 编号 | 优先级 | 验收项 | 操作步骤 | 预期结果 | 状态/证据 |
| --- | --- | --- | --- | --- | --- |
| FIT-GH-AC-032 | P0 | GitHub 操作文档 | 阅读 `docs/github-workflow.md` | 包含首次 push、仓库创建、Pages 设置、CI 排查、回滚和域名说明 | 未测 |
| FIT-GH-AC-033 | P1 | README 与发布信息 | 检查 README、CHANGELOG、VERSION | 与本地构建、GitHub Pages、CloudBase 过渡状态一致，版本已更新 | 未测 |
| FIT-GH-AC-034 | P1 | 回滚流程 | 按文档模拟一次提交回滚/重放 | 可明确使用 `git revert` 或恢复上一成功提交，由 Pages 重新部署 | 未测 |
| FIT-GH-AC-035 | P0 | 创建或关联 GitHub 远端 | 检查 `git remote -v` 与 GitHub 仓库 | 有正确远端；若环境无凭据，则明确阻塞，不能伪造 | 未测 |
| FIT-GH-AC-036 | P0 | 推送并触发 Actions | `git push -u origin main` 后检查 GitHub Actions | CI 与 Pages 工作流成功；若无法鉴权则保持阻塞 | 未测 |
| FIT-GH-AC-037 | P0 | GitHub Pages 公网验收 | 打开 Pages URL，选择并进入游戏 | 根门户、选择、开始、游戏、返回全部正常，无控制台错误 | 未测 |
| FIT-GH-AC-038 | P1 | 自定义域名说明 | 检查 GitHub Docs 与配置 | 说明 `funpocket.site` / `www` 的 Pages Source、DNS 和 HTTPS 步骤，不擅自修改 DNS | 未测 |

## G. 最终结论

| 项目 | 结果 |
| --- | --- |
| 桌面适配 P0 未关闭数 | 待 QA 填写 |
| 桌面适配 P1 未关闭数 | 待 QA 填写 |
| GitHub 本地工作流 P0/P1 | 待 QA 填写 |
| 远端仓库与 Pages 状态 | 待开发/QA 验证；无凭据时为阻塞 |
| QA 发布建议 | 待 QA 填写 |
| 策划最终结论 | 待最终验收 |
