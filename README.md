# FunPocket 游戏厅

把轻量、即点即玩的网页游戏装进口袋。根入口是游戏门户，用户可通过导航筛选并选择游戏，再点击“开始游戏”进入。

当前版本：`1.3.1-rc.1`

当前状态：GitHub Actions 会自动构建、测试并部署到腾讯云 CloudBase；GitHub Pages 保留为备用静态入口。

## 直接运行

双击根目录下的 [index.html](./index.html) 打开 FunPocket 游戏厅。选择《霓光蛇潮》或《火柴人：极限突围》并点击“开始游戏”，即可进入对应游戏；每款游戏都可返回游戏厅。

游戏本体没有外部脚本、字体、图片或样式依赖。Node.js 只用于运行自动化浏览器测试。

## 门户结构

- 导航：首页、全部游戏、竞技挑战、动作闯关、即将上线。
- 游戏库：已有《霓光蛇潮》《火柴人：极限突围》两款可玩游戏，另有两个明确标注“筹备中”的条目。
- 选择流程：进入门户时开始按钮禁用；选择游戏后才可点击“开始游戏”。
- 游戏页：两款游戏均可独立离线运行，并保留“返回游戏厅”入口。
- 页面布局：深蓝/青色简洁门户，两张可玩游戏卡为主视觉，筹备项使用紧凑次要条目；桌面首屏无需滚动即可选择并开始。

## 玩法

游戏提供三种模式：

| 模式 | 特色 |
| --- | --- |
| 绝境边界 | 撞到边界立即结束，动态障碍随危险等级增加 |
| 无界回廊 | 从边界对侧穿出，适合连续追逐和叠连击 |
| 90 秒狂飙 | 90 秒倒计时抢分，速度更快 |

光点、耀光点、棱光护盾、缓速力场和双倍加成会改变分数或生存能力。每收集 4 个物品提升一级，速度增加并生成新障碍。

### 火柴人：极限突围

原创单人横向动作闯关，包含“训练天台”“机关仓库”“天际塔”三个关卡。玩家可移动、二段跳、近战攻击和踩敌，躲避尖刺与坑洞，借助普通及移动平台收集芯片并抵达传送门。

| 操作 | 键盘 | 手机 |
| --- | --- | --- |
| 左右移动 | `A/D`、`←/→` | 左 / 右 |
| 跳跃与二段跳 | `W`、`↑`、`Space` | 跳跃 |
| 近战攻击 | `J`、`K` | 攻 |
| 暂停 / 继续 | `P`、`Escape` | Ⅱ |

玩家有 3 点生命、受击无敌和检查点复活；得分由芯片、击败敌人、过关奖励与时间奖励组成，最佳总分和最快通关保存在浏览器本地。

## 操作

| 操作 | 键位 |
| --- | --- |
| 移动 | 方向键或 `W` `A` `S` `D` |
| 暂停 / 继续 | `Space`、`P` 或 `Escape` |
| 快捷开始 / 重开 | `Enter` 或 `Space` |
| 静音开关 | `M` |

移动端提供方向键和暂停按钮，也可以在游戏画布上滑动改变方向。

## 当前验证状态

- 门户独立回归：24 / 24 通过。
- 《火柴人：极限突围》专项回归：24 / 24 通过，三关正常物理路径自动通关。
- 《霓光蛇潮》核心回归：30 / 30 通过。
- 桌面首屏几何回归：1280×800、1366×768 均通过，旧游戏棋盘与火柴人主画面无需滚动。
- AC-020 障碍碰撞和 AC-021 蛇尾临界定向回归通过。
- 发布目录在线分享测试通过。
- 桌面 1280 × 800、移动设备模拟 375 × 812 通过。
- 浏览器控制台未处理错误：0。
- 已关闭缺陷：QA-D-001、QA-D-002、QA-D-003。

GitHub 仓库与当前主发布入口：

```text
https://github.com/wangguoliang0529/minigame
https://uneven-firefly-d8gfbhacf285db779-1550719633.tcloudbaseapp.com/
```

`funpocket.site` 自定义域名尚未绑定。CloudBase 默认域名为自动部署主入口；GitHub Pages 当前保留上一版备用入口。

## 自动化测试

在 Windows PowerShell 中运行：

```powershell
npm run test:layout
npm run test:portal
npm run test:stickman
npm run test:game
npm run test:targeted
npm run test:extra
npm run test:share
npm run test:ci
```

测试使用本机 Google Chrome Headless；可用 `CHROME_PATH` 覆盖浏览器路径。测试脚本从自身位置推导项目路径，可直接在 GitHub Actions 的 `windows-latest` runner 运行。

不要在生产玩家入口使用 `?test=1`。该查询参数会启用仅供自动化验证的受控测试桥。

## 项目结构

```text
codex_game/
├─ index.html                      FunPocket 游戏厅门户
├─ games/
│  ├─ neon-serpent/index.html      《霓光蛇潮》
│  └─ stickman-breakout/index.html 《火柴人：极限突围》
├─ README.md                       玩家与项目说明
├─ CHANGELOG.md                    版本变更
├─ VERSION                         当前候选版本
├─ THIRD_PARTY_NOTICES.md          第三方资源声明
├─ docs/                           需求、设计、测试、验收和发布文档
├─ .github/workflows/              CI 与 CloudBase 自动部署
├─ tools/                          构建、浏览器回归与结构检查
└─ release/                        本地生成、不会提交 Git 的发布产物
```

## 重要文档

- [文档索引](./docs/07-documentation-index.md)
- [门户需求规格](./docs/12-portal-requirements.md)
- [门户验收清单](./docs/12a-portal-acceptance-checklist.md)
- [门户开发报告](./docs/13-portal-development-report.md)
- [需求规格](./docs/01-requirements.md)
- [技术设计](./docs/02b-technical-design.md)
- [验收清单](./docs/acceptance-checklist.md)
- [QA 回归报告](./docs/04-retest-report.md)
- [最终功能验收](./docs/06-final-acceptance.md)
- [已知问题](./docs/known-issues.md)
- [存档格式](./docs/save-data-schema.md)
- [候选版本发布说明](./docs/release-notes-v1.0.0-rc.1.md)
- [GitHub 变更与部署指南](./docs/github-workflow.md)
- [桌面适配与 GitHub 验收清单](./docs/17a-desktop-fit-github-acceptance-checklist.md)
- [火柴人动作闯关需求](./docs/23-stickman-action-requirements.md)
- [火柴人验收清单](./docs/23a-stickman-action-acceptance-checklist.md)
- [火柴人开发报告](./docs/24-stickman-development-report.md)

## 数据与隐私

游戏不连接服务器，不收集账号、遥测或个人信息。最高分和静音设置只保存在当前浏览器的 `localStorage` 中，键名和降级规则见 [存档格式](./docs/save-data-schema.md)。

## 许可证

项目尚未确定开源许可证或商业分发授权，不能默认视为可自由复制、修改或再分发。选择发布许可证前请完成 [许可证决策清单](./docs/license-decision.md)。
