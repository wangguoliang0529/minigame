# GitHub 提交身份修复报告

## 问题

独立 QA 发现 `QA-FG-001 / P1`：最初两笔尚未推送的本地提交沿用了全局公司邮箱（本文已脱敏），不适合进入公开 GitHub 仓库。

用户随后确认为个人项目，并指定：

```text
wangguoliang <wangguoliang0529@163.com>
```

## 最终配置

只修改 `D:\codex_game` 的仓库级 Git 配置：

```powershell
git config --local user.name "wangguoliang"
git config --local user.email "wangguoliang0529@163.com"
```

全局配置 `C:\Users\wangguoliang\.gitconfig` 保持不变，公司仓库仍使用公司邮箱。

## 提交重写

三次身份状态如下：

| 阶段 | 根提交 | 文档提交 | 身份修复提交 |
| --- | --- | --- | --- |
| 原始公司邮箱 | `c6e7667` | `7e2827d` | — |
| 临时的 noreply 占位身份 | `f0869cf` | `8199c87` | `9daf956` |
| 最终个人公开邮箱 | `f952ba5` | `5210ea5` | `8db6b3c` |

最终提交完整哈希：

```text
8db6b3c9cf32c4dc35c19ed920a61325d08b079c
5210ea512df68d613dd0f7bab70b25ad9daa55d0
f952ba5ada2eb350105720381e17b8d81a1e48a0
```

由于仓库从未配置 remote 或 push，重写仅影响本地历史。已删除 `refs/original`、清理 reflog 并执行 `git gc --prune=now`。最终 `git log --all` 中所有 author 与 committer 均为：

```text
wangguoliang <wangguoliang0529@163.com>
```

## 验证

- 当前全局配置仍为公司邮箱。
- 当前仓库本地配置为 `wangguoliang0529@163.com`。
- 身份重写后的三笔提交以及随后同步文档的提交，author 与 committer 均为该个人邮箱。
- 发布前又使用 `filter-branch --tree-filter` 清除了历史文档中的公司邮箱字符串；本地可达历史和企业提交对象均已清理。
- 后续公开仓库、强制更新安全历史、GitHub Actions 与 Pages 上线记录见 `docs/22-github-pages-final-report.md`。
- QA-FG-001 已关闭。
