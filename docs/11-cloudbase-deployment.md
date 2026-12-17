# CloudBase 公网部署记录

## 当前状态

FunPocket 游戏厅门户与《霓光蛇潮》游戏已成功部署到腾讯云 CloudBase 静态网站托管，并通过默认 HTTPS 地址完成公网闭环验证。

- 当前线上部署时间：2026-12-17 11:15:46（Asia/Shanghai）
- 环境名称：`uneven-firefly`
- 环境 ID：`uneven-firefly-d8gfbhacf285db779`
- 套餐：免费体验版
- 服务名：`funpocket-site`
- 当前线上版本：`funpocket-site-002`
- 部署路径：`/`
- 状态：成功
- 门户版本：`1.1.0-rc.1`
- 游戏版本：`1.0.2-rc.1`
- 发布包：`release/funpocket-site-v1.1.0-rc.1.zip`

## 公网访问地址

```text
https://uneven-firefly-d8gfbhacf285db779-1550719633.tcloudbaseapp.com/
```

门户验证结果：

- HTTPS 返回 `200 OK`。
- 返回类型为 `text/html`。
- 门户内容长度 `45275` 字节，页面标题为“FunPocket 游戏厅 · 选一款，马上玩”。
- 首页初始未选择游戏，“开始游戏”按钮禁用。
- 选择《霓光蛇潮》后按钮启用，并跳转至：

```text
https://uneven-firefly-d8gfbhacf285db779-1550719633.tcloudbaseapp.com/games/neon-serpent/index.html
```

- 游戏路径 HTTPS 返回 `200 OK`，内容长度 `87729` 字节，页面标题为“霓光蛇潮 · 进阶贪吃蛇”。
- 游戏页“返回游戏厅”可以回到门户首页。
- 375×812 手机视口无横向溢出，卡片与“开始游戏”按钮完整可见。
- 公网补充 QA 回归 9 / 9 通过，控制台未处理错误为 0。

## 自定义域名状态

域名 `funpocket.site` 已注册，但当前尚未绑定到 CloudBase。

原因：

1. CloudBase 当前为免费体验版，控制台提示“当前版本暂不支持自定义域名”，需要升级到个人版或更高套餐。
2. 控制台显示个人版页面起价为 `¥19.90/月`（原价 `¥39.90/月`）。本次未执行任何付费升级。
3. 域名刚完成注册，尚未完成后续实名信息同步与 ICP 备案；中国大陆托管的自定义域名需要满足备案要求。
4. `funpocket.site` 当前尚无指向 CloudBase 的 A/CNAME 解析记录。

## 后续处理

- 立即可用：分享上面的 CloudBase 默认 HTTPS 地址；当前根路径为 FunPocket 游戏厅门户。
- 正式域名上线前：先完成域名实名认证与 ICP 备案。
- 备案完成后再决定是否升级 CloudBase 套餐并添加 `funpocket.site`。
- 默认域名受开发测试用途和访问频率限制，适合验收与临时分享，不建议作为长期正式运营入口。
