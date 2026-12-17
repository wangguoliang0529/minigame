# 《火柴人：极限突围》GitHub Pages 公网回归

## 结论

**通过。**

- 公网版本：`1.3.0-rc.1`
- 发布提交：`29323e7efe704f09ea9e5141a802c5f41d9b0fc4`
- GitHub CI：run `50008324938`，成功
- GitHub Pages：run `50008324829`，成功
- 公网地址：`https://wangguoliang0529.github.io/minigame/`
- 公网阻塞缺陷：0

## HTTP 验证

| 页面 | 状态 | 大小 | 标题 |
| --- | ---: | ---: | --- |
| 根门户 | 200 | 57293 | FunPocket 游戏厅 · 选一款，马上玩 |
| 霓光蛇潮 | 200 | 89380 | 霓光蛇潮 · 进阶贪吃蛇 |
| 火柴人：极限突围 | 200 | 90142 | 火柴人：极限突围 · 单人动作闯关 |

## 浏览器闭环

1. 根门户显示“2 款现已可玩”，导航有 5 项，游戏库共 4 项（2 可玩 + 2 筹备）。
2. 初始开始按钮禁用。
3. 选择《火柴人：极限突围》后，卡片 `aria-pressed=true`，详情标题更新，开始按钮启用。
4. 点击开始进入 `games/stickman-breakout/index.html`，菜单标题与开始按钮正常，普通入口 `__stickmanTest` 为 `undefined`。
5. 点击“返回游戏厅”回到根门户。
6. 改选《霓光蛇潮》并进入，品牌与三模式正常，普通入口 `__neonSerpentTest` 为 `undefined`，可再次返回。
7. 浏览器控制台错误：0。

机器证据：`docs/stickman-evidence/qa-stickman-public.json`。

## 保留的非阻断人工条件

- 真实手机硬件触控属于可选体验复核；375×812 设备模拟与 PointerEvent 已通过。
- Web Audio 音效只验证状态与稳定性，不判断真实扬声器听感。
