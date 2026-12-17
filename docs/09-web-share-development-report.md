# 微信 H5 普通链接分享开发报告

## 阶段结论

本地静态发布包、在线分享入口和本地 HTTP 验证已完成，可以交给独立 QA 测试。

真实公网 HTTPS 部署尚未完成：当前环境没有 GitHub CLI、Vercel、Netlify、Cloudflare/Wrangler 等发布工具，也没有已配置的托管账号或域名。因此不能生成一个可供其他微信用户实际打开的公网链接，也不能将 `WEB-AC-022` 至 `WEB-AC-025` 标记为通过。

## 实现内容

| 文件 | 改动 |
| --- | --- |
| `index.html` | 增加在线分享按钮、链接清理、Web Share API、剪贴板降级、微信右上角转发提示、页面描述和 Open Graph 元信息 |
| `VERSION` | 更新为 `1.0.1-rc.2` |
| `CHANGELOG.md` | 记录微信 H5 普通链接分享改动 |
| `release/wechat-web/` | 新增最小生产静态发布目录 |
| `tools/build-wechat-web.mjs` | 从根入口构建生产副本并生成 SHA-256 与发布清单 |
| `tools/serve-wechat-web.mjs` | 新增本地静态预览服务器 |
| `tools/web-share-test.mjs` | 新增 HTTP、分享、微信 UA、移动布局和离线回归 |
| `release/README.md` | 更新当前候选包和公网阻塞状态 |

## 分享行为

- 仅在 HTTP/HTTPS 环境显示分享按钮；直接打开 `file://` 时保持隐藏。
- 分享 URL 删除 `test` 查询参数和全部 URL 哈希。
- 微信 UA 下不尝试伪造原生分享，复制链接并提示使用右上角菜单。
- 非微信环境优先调用 `navigator.share`；取消不显示成功，失败时回退复制。
- 剪贴板不可用时显示失败提示，不伪造复制或分享成功。

## 发布包

- 目录：`release/wechat-web/`
- 压缩包：`release/neon-serpent-wechat-v1.0.1-rc.2.zip`
- 入口：`index.html`
- 生产入口 `index.html` SHA-256：`7ef7b547cdbc67f298b69e5b07e3253728a931e2a8e7b12f31c752c97ace503a`
- 发布包内不包含测试脚本、测试截图、开发文档、密钥或本机绝对路径。

## 本地验证命令

```powershell
node tools\build-wechat-web.mjs
node tools\serve-wechat-web.mjs
node tools\web-share-test.mjs
node tools\qa-browser-test.mjs
node tools\qa-targeted-retest.mjs
```

## 自测结果

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| 根入口内联 JavaScript 语法 | 通过 | Node `new Function` |
| HTTP 生产入口加载 | 通过 | `docs/qa-evidence/web-share-dev-results.json` |
| 桌面 1280×800 无横向溢出 | 通过 | `web-share-desktop.png` |
| 375×812 无横向溢出 | 通过 | `web-share-mobile.png` |
| 普通入口不暴露测试桥 | 通过 | HTTP 与移动视口均为 `undefined` |
| 分享 URL 去除 test 和 hash | 通过 | 复制与原生分享 payload 均为公开 URL |
| Web Share API 路径 | 通过 | 测试中注入分享实现并校验 payload |
| 剪贴板降级路径 | 通过 | 测试中拦截 `writeText` 并校验 URL |
| 微信 UA 提示 | 通过 | 提示“链接已复制，请使用右上角菜单发送给朋友” |
| `file://` 离线模式 | 通过 | 分享按钮隐藏，菜单和游戏启动正常 |
| 控制台异常 | 0 | `web-share-dev-results.json` |
| 原有核心 QA | 30/30 通过 | `docs/qa-evidence/qa-browser-test.json` |
| AC-020 / AC-021 定向回归 | 通过 | `docs/qa-evidence/qa-targeted-retest.json` |

## 未完成与风险

1. 未获得公网 HTTPS URL，因此无法执行微信聊天链接和另一台手机的真实闭环。
2. 未完成中国大陆域名与 ICP 备案；托管区域和可用性需部署时验证。
3. 普通链接方案无法自定义微信分享卡片，微信仍可能自动生成标题或摘要。
4. 玩家最高分和静音状态绑定最终站点域名；更换域名后旧记录不会迁移。
5. 剪贴板行为在不同微信版本上可能受客户端策略影响，已提供手动复制提示。

## 交接 QA

QA 应读取：

- `docs/08-web-share-requirements.md`
- `docs/08a-web-share-acceptance-checklist.md`
- 本报告
- `release/wechat-web/`
- `tools/web-share-test.mjs`
- `docs/qa-evidence/web-share-dev-results.json`

QA 不得直接沿用本报告结论，应自行运行当前发布目录并更新逐项 AC 结果。公网和微信真机项继续作为外部阻塞。
