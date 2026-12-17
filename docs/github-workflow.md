# GitHub 变更与部署指南

## 1. 推荐发布链路

```text
功能分支 / Pull Request
        ↓
GitHub Actions CI（构建 + 门户/游戏浏览器回归）
        ↓
合并到 main
        ↓
Deploy GitHub Pages（构建 release/wechat-web 并发布）
        ↓
GitHub Pages 地址 / 后续绑定自定义域名
```

CloudBase 当前线上地址继续保留，作为过渡和手动回滚入口。GitHub 仓库只管理 FunPocket 游戏项目，不包含工作区内其它项目、浏览器证据、ZIP 或密钥。

当前项目已经完成首次远端配置：

```text
origin = https://github.com/wangguoliang0529/minigame.git
Pages  = https://wangguoliang0529.github.io/minigame/
```

下文的首次创建步骤保留，供重新初始化仓库时参考。

## 2. 本地首次提交与推送

本次已准备本地 `main` 分支和首个项目提交。由于当前机器没有 GitHub CLI、GitHub Token 或已配置的远端，首次创建仓库与 push 需要用户在 GitHub 网页或已登录的 Git 客户端完成。

在 GitHub 新建空仓库，例如 `funpocket-arcade`，**不要**勾选自动创建 README、`.gitignore` 或 License。然后在项目目录执行：

```powershell
git remote add origin https://github.com/<你的GitHub用户名>/funpocket-arcade.git
git push -u origin main
```

如果使用 SSH：

```powershell
git remote add origin git@github.com:<你的GitHub用户名>/funpocket-arcade.git
git push -u origin main
```

不要使用 `git add .` 检查新文件；本仓库已通过根目录 `.gitignore` 隔离无关目录和生成物。

## 3. Git 分支与日常变更

推荐流程：

```powershell
git switch main
git pull --ff-only
git switch -c feature/your-change
# 修改并运行 npm run test:ci
git add <明确文件>
git commit -m "feat: describe the change"
git push -u origin feature/your-change
```

在 GitHub 创建 Pull Request，等待 CI 通过后合并到 `main`。合并会触发 Pages 自动部署。

提交类型可使用：

- `feat:` 新功能或体验改进。
- `fix:` 缺陷修复。
- `docs:` 文档。
- `ci:` 工作流和自动化。
- `chore:` 版本、依赖或维护。

版本发布时同步更新：

- `VERSION`
- `CHANGELOG.md`
- `README.md`
- 相关验收/发布文档
- 需要时创建 Git 标签，例如 `v1.2.0`

## 4. 启用 GitHub Actions

首次推送后：

1. 打开仓库 **Actions** 页面。
2. 允许工作流运行。
3. 打开 **Settings → Actions → General**。
4. 若仓库策略默认禁用 Actions，选择允许本地和第三方 Actions。
5. Workflow permissions 建议使用“Read repository contents permission”，权限由 YAML 中最小 `permissions` 显式授予。

工作流：

| 文件 | 触发 | 作用 |
| --- | --- | --- |
| `.github/workflows/ci.yml` | push、PR、手动 | Windows runner 构建并执行门户、游戏、碰撞、触控、分享、桌面首屏回归 |
| `.github/workflows/deploy-pages.yml` | push `main`、手动 | 构建 `release/wechat-web` 并部署 GitHub Pages |

两个工作流不需要 CloudBase Secret。不要在工作流或仓库中写入 Token、Cookie、身份证或备案材料。

## 5. 启用 GitHub Pages

1. 打开仓库 **Settings → Pages**。
2. 在 **Build and deployment → Source** 选择 **GitHub Actions**。
3. 打开 **Actions → Deploy GitHub Pages**，运行 `workflow_dispatch`，或向 `main` 推送一次提交。
4. 工作流成功后，Pages 地址通常为：

```text
https://<GitHub用户名>.github.io/<仓库名>/
```

项目全部使用相对路径，可以部署在域名根路径或 `/<仓库名>/` 子路径。

## 6. 绑定 `funpocket.site`

确认 GitHub Pages 默认地址正常后，在 **Settings → Pages → Custom domain** 填写主域名，例如：

```text
funpocket.site
```

保存后 GitHub 会检查 DNS，并提供需要配置的目标。DNS 在腾讯云 DNSPod 中修改，不在 Actions 中自动修改。

常见配置思路：

| 主机记录 | 类型 | 指向 |
| --- | --- | --- |
| `www` | CNAME | `<GitHub用户名>.github.io` |
| `@` | A / ALIAS / ANAME | GitHub Pages 在 Custom domain 页面给出的地址或官方公布地址 |

实际记录值以 GitHub 当时提示为准。DNS 生效后，在 Pages 页面启用 **Enforce HTTPS**。如果使用自定义域名，GitHub Pages 可能向仓库写入 `CNAME` 文件；届时提交该文件属于正常配置变更。

GitHub Pages 是境外托管服务。中国大陆网络和微信内访问速度需要实测；若要保持国内托管并使用 `funpocket.site`，仍需另行确认 ICP 备案与托管平台接入要求。不要把 GitHub Pages 配置误认为 ICP 备案。

## 7. 构建与本地复现 CI

本机要求 Node.js 22+（CI 使用 Node.js 24）、Google Chrome。Chrome 不在默认位置时设置：

```powershell
$env:CHROME_PATH = "C:\Path\To\chrome.exe"
```

常用命令：

```powershell
npm run build
npm run check:syntax
npm run test:layout
npm run test:portal
npm run test:stickman
npm run test:game
npm run test:targeted
npm run test:extra
npm run test:share
npm run test:ci
```

`npm run test:ci` 顺序与 CI 一致。构建输出位于 `release/wechat-web/`，ZIP 位于 `release/`；这些生成物不会进入 Git。

测试脚本通过自身相对位置推导门户、游戏和发布目录，不依赖 `D:\codex_game` 固定路径。

## 8. 失败排查

- **Checkout 失败**：检查仓库地址、登录状态和默认分支。
- **Pages deploy 403/404**：确认 Settings → Pages 的 Source 是 GitHub Actions，并检查工作流 `pages: write`、`id-token: write` 权限。
- **Chrome 测试找不到浏览器**：在 workflow 或本机设置 `CHROME_PATH`，Windows runner 默认路径通常是 `C:\Program Files\Google\Chrome\Application\chrome.exe`。
- **测试端口占用**：关闭残留 Chrome 或旧预览进程；CI 每次使用全新 runner。
- **入口显示 404**：确认上传产物是 `release/wechat-web`，且根目录含 `index.html`，子目录含 `games/neon-serpent/index.html` 与 `games/stickman-breakout/index.html`。
- **仍是旧版本**：等待 Pages 部署 job 完成并刷新缓存；检查当前 commit 是否为最新 `main`。
- **自定义域名未生效**：检查 DNS、Pages 域名验证与 HTTPS 状态；DNS 传播可能需要时间。

## 9. 回滚

### 代码回滚

```powershell
git log --oneline
git revert <有问题的提交哈希>
git push origin main
```

`git revert` 会产生新的回滚提交，不重写历史，并自动触发新的 CI 与 Pages 部署。紧急情况下也可以在 GitHub Actions 中重新运行上一个成功提交对应的部署，或将分支重置操作放到新 PR 中完成。

### CloudBase 过渡回滚

CloudBase 静态托管保留部署版本历史。需要紧急恢复旧线上版本时，可在 CloudBase 控制台选择上一个成功版本重新部署；该操作与 GitHub PR 流程独立记录。

回滚后应重新验证：

1. 根路径显示 FunPocket 游戏厅。
2. 门户显示两款可玩，选择任一游戏都能进入。
3. 游戏能够返回游戏厅。
4. 桌面棋盘完整位于首屏，手机无横向溢出。
