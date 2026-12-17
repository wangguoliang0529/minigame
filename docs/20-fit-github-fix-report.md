# GitHub 提交身份修复报告

## 问题

独立 QA 发现 `QA-FG-001 / P1`：两笔尚未推送的本地提交使用了企业邮箱，不适合进入可能公开的 GitHub 仓库。

旧提交：

| 阶段 | 旧提交 | 旧 Tree |
| --- | --- | --- |
| 根提交 | `c6e7667bcceac5cb9654cd290b30018c2a59cdf7` | `855dc3742222cccd0fc29b9a742eaab085df4818` |
| 文档提交 | `7e2827da5a790916a228048bf194b2706b7e7be0` | `fbb6938fb9ebe4147acd20bc944025030dafd94c` |

## 修复

- 仅修改本仓库本地 Git 身份，未修改全局配置。
- 提交身份改为：

```text
wangguoliang <wangguoliang@users.noreply.github.com>
```

- 因为两笔提交尚未配置 remote、尚未 push，使用 `git filter-branch --env-filter` 重写 author 与 committer。
- 删除 `refs/original`，清空 reflog 并执行 `git gc --prune=now`。
- 未修改任何提交内的项目文件。

新提交：

| 阶段 | 新提交 | Tree |
| --- | --- | --- |
| 根提交 | `f0869cf63e312a982391d34e7e50202f3f0990ee` | `855dc3742222cccd0fc29b9a742eaab085df4818` |
| 文档提交 | `8199c8723b73b1c814b781dd5b8c79d1f6c105d4` | `fbb6938fb9ebe4147acd20bc944025030dafd94c` |

新旧提交的 tree 哈希一一相同，证明源码与文档内容没有因身份重写发生变化。

## 验证

1. `git log --all` 中所有 author/committer 均为 `wangguoliang <wangguoliang@users.noreply.github.com>`。
2. 旧提交对象已从本地对象库移除，`git cat-file -e <旧提交>^{commit}` 返回不存在。
3. `refs/original` 与 reflog 中不再保留旧企业邮箱身份。
4. 按 GitHub Actions 相同顺序重新执行 `npm run test:ci`，退出码为 `0`：
   - 构建与 4 个页面语法检查通过。
   - 门户回归：19 / 19。
   - 游戏核心回归：30 / 30。
   - 碰撞与蛇尾定向回归：2 / 2。
   - 稳定触控、计时、增益回归通过。
   - 本地 HTTP 分享与微信降级回归通过。
   - 桌面几何回归：2 / 2。
5. 本次重新构建的 ZIP SHA-256 以同目录 `.zip.sha256` 为准：

```text
69a11023e5610bb758959b37dc6fe7880ced9e941c2b348e1b9228a4f202a4a5  funpocket-site-v1.2.0-rc.1.zip
```

## 仍未完成的远端事项

当前仍没有 GitHub CLI、Token、Git 登录凭据或 `origin`，因此未执行远端仓库创建、push、真实 Actions 或 GitHub Pages 公网部署。这些事项必须继续保持阻塞，直到用户创建空仓库并配置凭据。
