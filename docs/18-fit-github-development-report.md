# 桌面首屏适配与 GitHub 发布链路开发报告

## 1. 结论

桌面端“需要拖到最下面”的问题已定位为布局高度适配，不是浏览器兼容性故障。门户与游戏页的桌面布局已经调整，常见电脑视口下无需滚动即可完成选择、开始和查看完整棋盘。

GitHub 本地仓库、CI 和 GitHub Pages 自动部署工作流已经准备完成。由于当前环境没有 GitHub 登录、Token 或远端仓库，首次创建远端和 push 属于外部阻塞，未宣称 Actions 或 Pages 已在 GitHub 上运行。

当前版本：`1.2.0-rc.1`

## 2. 根因与修改

### 根因

- 门户首屏 Hero、特点栏和卡片总高度过大，首个可玩卡片在 1280×800 下从 `y=832` 开始。
- 游戏页桌面棋盘按左侧列宽保持正方形，在 1280×800 下宽约 897px，叠加上方导航和 HUD 后底边超过视口。

### 门户修改

- 在宽屏断点增加紧凑桌面布局：压缩 Header、Hero、特点栏、卡片封面和选择面板间距。
- 将“开始游戏”按钮移动到选择面板的说明文字之后，保证选中后立即可见。
- 保留手机断点原有布局。

### 游戏页修改

- 新增桌面高度约束：左列和棋盘的最大尺寸由视口高度计算，整体双栏居中。
- 棋盘保持正方形；1280×800 为 630px，1366×768 为 598px。
- 压缩 HUD 和侧栏卡片间距，使整页高度等于视口高度，不通过 `overflow:hidden` 裁切。
- 手机端 375×812 仍使用全宽棋盘和原有触控布局。

## 3. 修复前后几何数据

完整机器证据：

- `docs/fit-github-evidence/before-layout.json`
- `docs/fit-github-evidence/layout-fit.json`
- `docs/fit-github-evidence/portal-desktop-1280x800.png`
- `docs/fit-github-evidence/portal-desktop-1366x768.png`
- `docs/fit-github-evidence/game-desktop-1280x800.png`
- `docs/fit-github-evidence/game-desktop-1366x768.png`

| 视口 | 指标 | 修复前 | 修复后 |
| --- | --- | ---: | ---: |
| 1280×800 | 门户可玩卡片底边 | 1218px（失败） | 765.6px |
| 1280×800 | 选中后开始按钮底边 | 1237px（失败） | 648.6px |
| 1280×800 | 游戏棋盘底边 | 1068px（失败） | 756px |
| 1280×800 | 棋盘边长 | 897px | 630px |
| 1280×800 | 游戏页 `scrollHeight` | 1127px（失败） | 800px |
| 1366×768 | 门户可玩卡片底边 | 1218px（失败） | 766.7px |
| 1366×768 | 选中后开始按钮底边 | 1237px（失败） | 649.7px |
| 1366×768 | 游戏棋盘底边 | 1123px（失败） | 724px |
| 1366×768 | 棋盘边长 | 952px | 598px |
| 1366×768 | 游戏页 `scrollHeight` | 1182px（失败） | 768px |

修复前 `tools/layout-fit-test.mjs` 为 0 / 2 通过，修复后为 2 / 2 通过。

## 4. 测试与 CI

新增或调整：

- `tools/test-paths.mjs`：统一从脚本位置生成项目、页面和证据路径，支持 `CHROME_PATH`。
- `tools/check-html-syntax.mjs`：检查源页面与发布页内联脚本和相对路由。
- `tools/layout-fit-test.mjs`：检查桌面门户与游戏几何。
- `package.json`：统一构建与测试命令。
- `.github/workflows/ci.yml`：Windows runner 执行构建和全部浏览器回归。
- `.github/workflows/deploy-pages.yml`：构建 `release/wechat-web` 并部署 GitHub Pages。

本地按 CI 相同顺序执行 `npm run test:ci`，全部通过：

| 检查 | 结果 |
| --- | --- |
| 静态构建 | 通过 |
| 内联脚本与相对路由 | 4 个页面全部通过 |
| 门户浏览器回归 | 19 / 19 |
| 游戏核心回归 | 30 / 30 |
| 障碍碰撞与蛇尾定向回归 | 2 / 2 |
| 稳定补充回归（触控、增益、计时） | 通过 |
| 在线分享回归 | 通过 |
| 桌面首屏几何回归 | 2 / 2 |

当前构建：

- 发布目录：`release/wechat-web/`
- ZIP：`release/funpocket-site-v1.2.0-rc.1.zip`
- ZIP SHA-256：以同目录 `.zip.sha256` 为准
- 构建脚本在 Windows 上使用系统 `Compress-Archive`，CI 和 GitHub Pages 构建均使用 `windows-latest`。

## 5. Git 与仓库边界

- 分支：`main`
- 根提交：`f0869cf`（`feat: establish FunPocket portal and GitHub delivery workflow`）
- 文档提交：`8199c87`（`docs: record desktop fit results and GitHub delivery guide`）
- 提交身份：`wangguoliang <wangguoliang@users.noreply.github.com>`（公开安全的 GitHub noreply 身份；两笔尚未推送的初稿提交已重写）
- 初始提交文件数：58
- `.gitignore` 排除了工作区其它项目、本地配置、发布目录、ZIP、浏览器证据和日志。
- 已扫描暂存内容，未发现 GitHub Token、CloudBase Secret、私钥或密码模式。
- `release/wechat-web/` 和浏览器证据均由脚本生成，不进入 Git。

## 6. 远端阻塞与下一步

当前环境没有 GitHub CLI、GitHub Token 或已配置的 Git remote，因此无法代为创建 GitHub 仓库和 push。需要用户：

1. 在 GitHub 新建空仓库 `funpocket-arcade`。
2. 执行：

   ```powershell
   git remote add origin https://github.com/<用户名>/funpocket-arcade.git
   git push -u origin main
   ```

3. 在仓库 Settings → Pages 将 Source 设为 GitHub Actions。
4. 打开 Actions 页面运行或重新运行 `Deploy GitHub Pages`。
5. 获得 `github.io` 地址后，再按 `docs/github-workflow.md` 配置 `funpocket.site`。

CloudBase 当前线上版本不会由本报告自动更新；本轮桌面适配要上线，仍需上传 `release/funpocket-site-v1.2.0-rc.1.zip` 或完成 GitHub Pages 首次部署。
