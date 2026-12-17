# 桌面首屏适配与 GitHub 发布链路独立 QA 报告

## 1. 结论

**产品布局与本地 GitHub 工作流通过；首次 push 前发现的 1 个 P1 提交隐私问题已修复关闭；远端创建、推送与 Pages 上线仍阻塞。**

本次验证版本：`1.2.0-rc.1`  
独立测试日期：2026-12-17

- 桌面首屏适配：通过。
- 门户独立回归：19 / 19 通过。
- 游戏核心回归：30 / 30 通过。
- 障碍碰撞与蛇尾定向回归：2 / 2 通过。
- 稳定触控、增益、分享、桌面几何回归：全部通过。
- `npm run test:ci`：退出码 0。
- 未关闭 P0 产品/工作流缺陷：0。
- 未关闭 P1：0。`QA-FG-001` 已通过将本仓库提交身份重写为个人公开邮箱关闭。
- 远端创建、push、真实 Actions 和 GitHub Pages 公网：3 项阻塞，原因是当前无 GitHub 凭据、CLI 和 remote。

本报告依据本轮重新执行当前文件的输出，不采用开发报告中的“通过”结论作为证据。

## 2. 执行环境与证据

| 项目 | 值 |
| --- | --- |
| 系统 | Windows |
| 浏览器 | Google Chrome Headless + CDP |
| Node.js | v24.14.0（本机）；工作流初版配置 Node 20，Actions 首跑后已修正为 Node 24 |
| 桌面视口 | 1280×800、1366×768 |
| 手机视口 | 375×812 |
| 门户 | `file:///D:/codex_game/index.html` |
| 游戏 | `file:///D:/codex_game/games/neon-serpent/index.html` |
| 独立几何证据 | `docs/qa-evidence/qa-layout-fit.json` |
| 独立截图 | `docs/qa-evidence/portal-desktop-1280x800.png` 等 4 张 |
| 修复前证据 | `docs/fit-github-evidence/before-layout.json` |
| 门户证据 | `docs/portal-evidence/portal-test.json` |
| 游戏证据 | `docs/qa-evidence/qa-browser-test.json` |
| 定向证据 | `docs/qa-evidence/qa-targeted-retest.json` |
| 补充回归 | `docs/portal-evidence/qa-portal-extra.json` |
| 分享回归 | `docs/qa-evidence/web-share-test.json` |

## 3. 独立执行结果

### 3.1 完整 CI

实际执行：

```powershell
npm run test:ci
```

退出码：`0`。

| 步骤 | 结果 |
| --- | --- |
| 构建 `release/wechat-web` 与 ZIP | 通过 |
| 4 个门户/游戏源页与发布页的 inline JS 和相对路由检查 | 通过 |
| 门户浏览器回归 | 19 / 19 |
| 游戏核心回归 | 30 / 30 |
| 障碍碰撞与蛇尾临界 | 2 / 2 |
| 稳定触控、计时、增益回归 | 通过 |
| 本地 HTTP 分享与微信降级回归 | 通过 |
| 桌面几何回归 | 2 / 2 |
| 控制台未处理错误 | 0 |

### 3.2 独立桌面几何

QA 使用独立参数重新执行：

```powershell
node tools/layout-fit-test.mjs --label qa-independent --output docs/qa-evidence/qa-layout-fit.json --evidence-dir docs/qa-evidence
```

| 视口 | 门户卡片 | 开始按钮 | 游戏棋盘 | 游戏页 scrollHeight |
| --- | --- | --- | --- | --- |
| 1280×800 | top 495.64 / bottom 765.64 | top 604.64 / bottom 648.64 | top 126 / bottom 756；630×630 | 800 |
| 1366×768 | top 496.67 / bottom 766.67 | top 605.67 / bottom 649.67 | top 126 / bottom 724；598×598 | 768 |

两组视口的门户卡片、开始按钮和完整棋盘均在视口内；宽高相等；桌面棋盘均大于 520px；横向溢出为 0；控制台错误为 0。

### 3.3 修复前后对比

| 指标 | 修复前 | 修复后 |
| --- | ---: | ---: |
| 1280×800 门户可玩卡片底边 | 1218px | 765.64px |
| 1280×800 开始按钮底边 | 1237px | 648.64px |
| 1280×800 棋盘底边 | 1068px | 756px |
| 1280×800 棋盘边长 | 897px | 630px |
| 1280×800 游戏页 scrollHeight | 1127px | 800px |
| 1366×768 棋盘底边 | 1123px | 724px |
| 1366×768 棋盘边长 | 952px | 598px |
| 1366×768 游戏页 scrollHeight | 1182px | 768px |

修复前数据来自已上线旧版本，修复后数据来自本轮 QA 独立执行。结论：用户反馈的滚动问题来自桌面布局高度适配，不是浏览器兼容性错误。

### 3.4 回滚文档实操

QA 在 `D:\codex_game\.qa-revert-temp` 创建临时本地克隆，不修改主工作树：

1. 对重写前的等价提交 `7e2827d` 执行 `git revert --no-edit`，成功生成回滚提交；当前历史对应提交为 `8db6b3c`。
2. 执行 `npm run build`，成功生成发布目录与 ZIP。
3. 执行 `node tools/check-html-syntax.mjs`，4 个页面通过。
4. 删除临时克隆。

说明文档中的 `git revert` 流程可执行，并会触发新的提交；真实 Pages 重部署因无远端仍阻塞。

## 4. 逐项验收

| AC | 优先级 | 状态 | QA 证据 |
| --- | --- | --- | --- |
| FIT-GH-AC-001 | P0 | 通过 | 1280×800 可玩卡片 bottom 765.64 <= 800 |
| FIT-GH-AC-002 | P0 | 通过 | 选中后按钮启用且 bottom 648.64 <= 800 |
| FIT-GH-AC-003 | P0 | 通过 | 1366×768 卡片 bottom 766.67 <= 768 |
| FIT-GH-AC-004 | P0 | 通过 | 选中后按钮启用且 bottom 649.67 <= 768 |
| FIT-GH-AC-005 | P1 | 通过 | QA 检查 4 张桌面截图，无重叠或裁切，文字可读 |
| FIT-GH-AC-006 | P0 | 通过 | `portal-test` 导航四栏、筛选、即将上线清选择全部通过 |
| FIT-GH-AC-007 | P0 | 通过 | 1280×800 canvasFrame bottom 756 <= 800 |
| FIT-GH-AC-008 | P0 | 通过 | 1366×768 canvasFrame bottom 724 <= 768 |
| FIT-GH-AC-009 | P0 | 通过 | 1280×800 游戏 scrollHeight=800 |
| FIT-GH-AC-010 | P0 | 通过 | 1366×768 游戏 scrollHeight=768 |
| FIT-GH-AC-011 | P0 | 通过 | 棋盘 630×630 与 598×598，均 >=520，无裁切 |
| FIT-GH-AC-012 | P0 | 通过 | 游戏 30 项核心回归覆盖键盘、暂停、重开、返回 |
| FIT-GH-AC-013 | P1 | 通过 | 1280 视口棋盘 right=792，侧栏 left=808；无重叠 |
| FIT-GH-AC-014 | P0 | 通过 | 375×812 门户无横向溢出，选择后按钮位于视口 |
| FIT-GH-AC-015 | P0 | 通过 | 手机核心、触控四方向、暂停/继续、滑动均通过 |
| FIT-GH-AC-016 | P0 | 通过 | 门户 19 / 19 |
| FIT-GH-AC-017 | P0 | 通过 | 游戏 30 / 30 |
| FIT-GH-AC-018 | P0 | 通过 | 碰撞与蛇尾 2 / 2 |
| FIT-GH-AC-019 | P1 | 通过 | 稳定补充回归与分享回归通过 |
| FIT-GH-AC-020 | P1 | 通过 | 修复前 JSON 与 QA 独立 after JSON、截图齐全 |
| FIT-GH-AC-021 | P0 | 通过 | `.gitignore` 与 `git check-ignore -v` 覆盖全部要求对象 |
| FIT-GH-AC-022 | P0 | 通过 | 分支 `main`，两笔项目提交，工作区干净 |
| FIT-GH-AC-023 | P0 | 通过 | 修复后所有提交 author/committer 均为本仓库公开身份 `wangguoliang <wangguoliang0529@163.com>`，不再含企业邮箱或 noreply 占位地址 |
| FIT-GH-AC-024 | P1 | 通过 | `release/`、ZIP、证据目录均未被 `git ls-files` 跟踪 |
| FIT-GH-AC-025 | P0 | 通过 | `ci.yml`：push/PR/manual，windows-latest；首跑暴露 Node 20 缺少全局 WebSocket，现已升级 Node 24 |
| FIT-GH-AC-026 | P0 | 通过 | CI 含 build、syntax、portal、game、targeted、extra、share、layout |
| FIT-GH-AC-027 | P0 | 通过 | `rg` 未发现硬编码 `D:/codex_game`；`CHROME_PATH` 已统一支持 |
| FIT-GH-AC-028 | P0 | 通过 | Pages workflow 权限、concurrency、environment、main/manual 均存在 |
| FIT-GH-AC-029 | P0 | 通过 | 上传路径 `release/wechat-web`，含门户和游戏子路径 |
| FIT-GH-AC-030 | P1 | 通过 | Actions 使用明确主版本；无 Secret、用户输入拼接或无关路径 |
| FIT-GH-AC-031 | P0 | 通过 | 本机完整 `npm run test:ci` 退出码 0 |
| FIT-GH-AC-032 | P0 | 通过 | `docs/github-workflow.md` 涵盖首次 push、Pages、排障、回滚、域名 |
| FIT-GH-AC-033 | P1 | 通过 | README、CHANGELOG、VERSION、发布说明同步为 `1.2.0-rc.1` |
| FIT-GH-AC-034 | P1 | 通过 | 临时克隆实际 `git revert` 后 build 与语法检查通过 |
| FIT-GH-AC-035 | P0 | 阻塞 | `git remote -v` 为空；环境无 `gh`、Token、远端仓库 |
| FIT-GH-AC-036 | P0 | 阻塞 | 无远端/凭据，未执行 push 与真实 Actions |
| FIT-GH-AC-037 | P0 | 阻塞 | 无 GitHub Pages URL，未验证公网 |
| FIT-GH-AC-038 | P1 | 通过 | 文档说明 Pages Source、DNS、HTTPS、备案与国内访问限制 |

## 5. 构建与仓库快照

- 当前版本：`1.2.0-rc.1`
- 当前分支：`main`
- 身份修复后提交：`8db6b3c9cf32c4dc35c19ed920a61325d08b079c`
- 身份修复后根提交：`f952ba5ada2eb350105720381e17b8d81a1e48a0`
- 跟踪文件：60
- 当前发布 ZIP：`release/funpocket-site-v1.2.0-rc.1.zip`
- 本次 QA 重建 ZIP SHA-256：`ed210b64c55fe3ab3503169cb2dc0fc0231867f7ca110e8f135d3b5d2a7ce8ed`
- ZIP 根目录：`index.html`
- 游戏路径：`games/neon-serpent/index.html`
- 控制台错误：0

ZIP 哈希会随 manifest 的生成时间变化，上传或归档时以同目录 `.zip.sha256` 为准。

## 6. 风险与发布建议

### 已关闭的 P1

`QA-FG-001`：最初两笔本地提交沿用了企业邮箱。项目确认使用个人仓库后，已将 `D:\codex_game` 的仓库级身份改为 `wangguoliang <wangguoliang0529@163.com>`，并重写全部尚未推送的提交；全局公司身份未改变。最终身份复核与文档同步见 `docs/20-fit-github-fix-report.md`。

### 外部阻塞

`FIT-GH-AC-035`、`036`、`037`：当前环境没有 GitHub 登录信息，不能创建远端、push、运行真实 Actions 或取得 Pages URL。用户提供空仓库地址/凭据后，才能完成首次推送与公网验收。

### 非阻断风险

- 1366×768 门户可玩卡片底边距离视口仅约 1.3px，当前满足需求，但若用户浏览器实际可视高度低于该视口仍可能滚动。
- `deploy-pages.yml` 只执行 build 和语法检查，没有在部署任务前强制等待完整浏览器 CI；建议通过分支保护要求 PR 的 CI 成功后再合并 `main`。
- GitHub Pages 属于境外静态托管，中国大陆和微信访问速度需真机测试；自定义域名不自动解决 ICP 备案要求。

**QA 建议：**

1. 提交邮箱和工作流本地验证已经完成。
2. 创建 GitHub 空仓库、push、启用 Pages。
3. Actions 和 Pages 公网通过前，不宣称 GitHub 自动发布已上线。

