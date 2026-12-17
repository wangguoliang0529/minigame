# 桌面首屏适配与 GitHub 发布链路缺陷记录

## 汇总

| 编号 | 级别 | 状态 | 标题 |
| --- | --- | --- | --- |
| QA-FG-001 | P1 | 已关闭-回归通过 | 本地 Git 提交暴露企业邮箱 |
| QA-FG-002 | 外部阻塞 | 阻塞 | 缺少 GitHub 远端与凭据，无法 push/运行真实 Actions |
| QA-FG-003 | 外部阻塞 | 阻塞 | 无 GitHub Pages 公网地址，无法执行 Pages 公网闭环 |

未发现桌面首屏、移动端、游戏核心、测试脚本、构建或工作流结构方面的 P0/P1 产品缺陷。

## QA-FG-001：本地 Git 提交暴露企业邮箱

- **严重级别**：P1（公开前的隐私风险）
- **所属项**：FIT-GH-AC-023
- **状态**：已关闭-回归通过
- **证据**：`git show -s` 显示两笔提交的 author 与 committer 均为 `wangguoliang <[redacted-enterprise-email]>`：
  - `c6e7667bcceac5cb9654cd290b30018c2a59cdf7`
  - `7e2827da5a790916a228048bf194b2706b7e7be0`
- **影响**：GitHub 免费 Pages 通常要求仓库公开；push 后企业邮箱会写入公开提交历史，可能被采集。
- **修复结果**：用户确认为个人仓库，并指定公开邮箱 `wangguoliang0529@163.com`。该邮箱仅写入 `D:\codex_game` 的仓库级配置，全局配置仍保留公司邮箱；全部尚未推送的提交已重写并清理旧对象。
- **回归证据**：`git log --all` 中所有 author/committer 均为 `wangguoliang <wangguoliang0529@163.com>`；`git show --format=fuller` 与对象清理结果见 `docs/20-fit-github-fix-report.md`。

## QA-FG-002：缺少 GitHub 远端与凭据

- **严重级别**：外部阻塞（属于 FIT-GH-AC-035/036 P0）
- **状态**：阻塞
- **证据**：`git remote -v` 为空；环境无 `gh` CLI、GitHub Token 或仓库地址。
- **影响**：无法创建远端、`git push`、触发真实 Actions。
- **解除条件**：用户创建空仓库并提供远程 URL/登录凭据，然后推送并检查 Actions。

## QA-FG-003：无 GitHub Pages 公网地址

- **级别**：外部阻塞（属于 FIT-GH-AC-037 P0）
- **状态**：阻塞
- **证据**：尚无 GitHub remote、Actions 运行及 Pages URL。
- **解除条件**：远端 push 后，在仓库 Settings → Pages 将 Source 设为 GitHub Actions，工作流成功并提供 Pages URL，再执行门户/游戏/返回闭环验收。

## 非阻断观察

1. 1366×768 门户卡片底边为 766.67px，距离视口下沿约 1.3px；当前通过验收阈值，但实际浏览器窗口可视高度更小时仍可能滚动。
2. `deploy-pages.yml` 只做构建和语法检查，未等待完整 CI 成功；建议通过分支保护和 PR 合并流程防止失败提交直接进入 `main`。
3. ZIP 哈希随 manifest 生成时间变化；发布时以 `release/funpocket-site-v1.2.0-rc.1.zip.sha256` 为准。
