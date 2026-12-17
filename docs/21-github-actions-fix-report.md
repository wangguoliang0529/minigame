# GitHub Actions 首跑修复记录

## 首跑结果

首次推送到 `https://github.com/wangguoliang0529/minigame` 后，两个工作流均被触发：

| 工作流 | 运行编号 | 结果 | 失败步骤 | 原因 |
| --- | ---: | --- | --- | --- |
| CI | `49974077890` | 失败 | Portal browser regression | 工作流配置 Node.js 20，而测试脚本使用 Node.js 22+ 的全局 `WebSocket` |
| Deploy GitHub Pages | `49974077815` | 失败 | Configure GitHub Pages | 私有仓库尚未启用 Pages；账号当前套餐不支持私有仓库 Pages（API 返回 422） |

## 已完成的修复

1. `.github/workflows/ci.yml` 与 `.github/workflows/deploy-pages.yml` 的 Node.js 从 20 升级到 24。
2. `package.json` 的 `engines.node` 调整为 `>=22`。
3. `docs/github-workflow.md` 同步说明 Node.js 22+/CI 24。
4. `actions/configure-pages@v5` 增加 `enablement: true`，当仓库套餐允许时可自动启用 Pages。
5. QA/修复文档中的原企业邮箱已脱敏；个人提交身份保持 `wangguoliang0529@163.com`。

## 尚待外部决策

私有仓库 Pages 受 GitHub 套餐限制。要使用 GitHub Pages，需二选一：

1. 将仓库设为公开，再让 `Deploy GitHub Pages` 自动启用并部署。
2. 保持私有并升级支持 Pages 的 GitHub 套餐。
3. 不启用 Pages，改为在 GitHub Actions 中配置 CloudBase 密钥，构建后自动上传到现有 CloudBase 托管。

在选定方案前，不擅自修改仓库公开状态、不购买 GitHub 套餐，也不写入 CloudBase Secret。
