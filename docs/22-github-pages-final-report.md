# GitHub Pages 上线与 CI 收口记录

## 仓库发布状态

- 仓库：`https://github.com/wangguoliang0529/minigame`
- 可见性：公开
- 默认分支：`main`
- Pages Source：GitHub Actions
- Pages 地址：`https://wangguoliang0529.github.io/minigame/`
- HTTPS：启用
- 提交身份：`wangguoliang <wangguoliang0529@163.com>`

方案 A 已获用户确认。发布前已重写历史，清除旧文档里的企业邮箱字符串并清理旧对象；全局 Git 配置未修改。

## 首次 Actions 运行与修复

| 工作流 | 运行编号 | 结果 | 处理 |
| --- | ---: | --- | --- |
| CI | `49974077890` | 失败 | Node 20 缺少全局 WebSocket；升级到 Node 24 |
| Deploy GitHub Pages | `49974077815` | 失败 | 私有仓库不支持当前套餐 Pages；用户确认后公开仓库并启用 Pages |
| CI | `50000571300` | 成功 | Node 24 下构建与全部浏览器回归通过 |
| Deploy GitHub Pages | `50001436736` | 成功 | 构建 artifact 与 Pages 发布均成功 |
| CI | `50001398045` | 失败 | 历史重写后的全套运行中，`qa-portal-extra` 的连击过期等待受 runner 时序影响；已改为事件轮询 |

## Pages 构建内容

`deploy-pages.yml` 在 Windows runner 上执行：

1. Checkout
2. Node.js 24
3. Configure Pages（`enablement: true`）
4. `npm run build`
5. `npm run check:syntax`
6. 上传 `release/wechat-web`
7. 部署到 `github-pages` environment

产物根目录包含 FunPocket 门户 `index.html`，子路径包含 `games/neon-serpent/index.html`。

## 补充回归稳定性修复

`tools/qa-portal-extra.mjs` 原先对连击、缓速和双倍到期使用固定 sleep。CI runner 较快或较慢时，读取可能发生在状态更新前。现改为：

- 先轮询到收集物被吃下；
- 再轮询对应增益激活；
- 最后轮询到连击或增益状态结束。

不改变产品逻辑，只消除测试时序波动。本机 `npm run test:extra` 已通过，推送后由新的 GitHub CI 重新验证。
