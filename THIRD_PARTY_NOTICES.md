# Third-Party Notices

## Current status

`index.html` 是自包含单文件页面。当前版本：

- 不加载第三方 JavaScript。
- 不加载第三方 CSS。
- 不加载远程字体、图片、音频或视频。
- 不使用第三方包管理器依赖。
- 不使用外部 CDN。

界面、蛇身、食物、障碍、粒子和装饰均由 HTML、CSS、Canvas 2D 与原生 JavaScript 绘制。音效通过浏览器 Web Audio API 在运行时生成。

系统字体回退列表只引用用户设备已有字体，不随项目分发字体文件。

## Test tooling

`tools/` 下的自动化脚本使用 Node.js 内置模块、浏览器 DevTools Protocol 和本机 Google Chrome。测试工具不构成游戏运行依赖。

## Distribution note

如果后续加入第三方代码、字体、音效、图片、图标或关卡资源，必须在发布前补充：

- 资源名称和来源。
- 版本或素材编号。
- 许可证类型。
- 署名要求。
- 商业使用和再分发限制。
- 许可证全文或链接。

本文件不是项目自身的软件许可证。项目代码和内容的授权范围见 [许可证决策清单](./docs/license-decision.md)。
