# 开发修复报告

## 修复范围

本轮针对 QA 报告中的两个未关闭缺陷执行修复：

| 缺陷 | 级别 | 处理结果 |
| --- | --- | --- |
| QA-D-001：冲刺开局可能显示 `01:31` | P0 | 已修复 |
| QA-D-002：模式按钮聚焦时按空格绕过选择并直接开局 | P1 | 已修复 |

回归过程中另发现并修复一项 P1：375px 手机视口隐藏了冲刺剩余时间。

## QA-D-001 修复说明

`requestAnimationFrame` 的回调时间戳可能略早于启动游戏时的 `performance.now()`，导致首帧差值为负数并把剩余时间加到 90 秒以上，经过向上取整后显示为 `01:31`。

修复：在游戏主循环中将帧差值约束为 `0..50ms`。冲刺开局现在稳定显示 `01:30`，归零后仍正确显示 `00:00`。

## QA-D-002 修复说明

全局 Enter/Space 快捷键此前会抢走聚焦模式按钮的原生激活行为。现在当菜单中的焦点位于按钮、链接、输入框、可编辑区域或单选按钮时，Enter/Space 交由控件原生处理；模式按钮可正常获得选中态，开始按钮仍可正常启动。

修复后实际键盘回归：

- 焦点在“空间跃迁”模式按钮。
- 按空格。
- 页面仍停留在菜单。
- “空间跃迁”成为唯一选中模式。

## 移动端时间显示修复

375px 视口原先隐藏整个时间单元格，导致冲刺模式看不到倒计时。现在前四项 HUD 保持首行，时间独立显示在第二行；页面仍无横向溢出，冲刺开局可见 `01:30`。

## 回归结果

| 命令 | 结果 |
| --- | --- |
| 内联 JavaScript 语法编译检查 | 通过 |
| `node tools/browser-smoke.mjs` | 通过，控制台错误 0 |
| `node tools/qa-browser-test.mjs` | 30/30 通过，P0 失败 0，P1 失败 0 |

新增回归证据：

- `docs/evidence/browser-smoke.json`
- `docs/evidence/qa-browser-results.json`
- `docs/evidence/qa-desktop-menu.png`
- `docs/evidence/qa-mobile-gameplay.png`

## 剩余事项

QA 报告列出的真实触屏、物理扬声器、成功全屏、系统级减少动态效果、障碍碰撞和蛇尾临界判定属于环境或测试控制限制。开发代码已具备对应实现，但最终仍需 QA 回归或策划判断是否允许以已提供的替代证据验收。

本报告不包含最终验收结论。

## QA 阻塞项补强（AC-020、AC-021）

为消除 QA 报告中的确定性测试阻塞，在仅传入 `?test=1` 时启用的测试桥中增加以下只读/受控能力：

- `snapshot().obstacleCells`：返回障碍坐标数组，保留原有 `obstacles` 数量字段以兼容现有脚本。
- `placeObstacleAhead()`：在蛇头下一格放置障碍，并返回目标坐标。
- `setupTailGateScenario()`：构造蛇头下一格等于即将离开尾格的合法场景。
- `advanceOneTick()`：同步推进一个游戏 tick，消除随机时序对边界断言的干扰。

普通入口不会安装上述接口，生产玩法不受影响。

开发自测已使用同一真实浏览器脚本执行确定性断言：

- AC-020：障碍坐标等于蛇头下一格；推进一个 tick 后状态为 `gameover`，结算标题为“链路碰撞”。
- AC-021：推进前蛇头位于 `(14,14)`、尾格位于 `(14,15)`，方向向下；推进一个 tick 后游戏仍为 `running`，蛇头进入 `(14,15)`，随后正常暂停。

本轮命令与结果：

| 命令 | 结果 |
| --- | --- |
| 内联 JavaScript 语法检查 | 通过 |
| `node tools/browser-smoke.mjs` | 通过，新增 AC-020/AC-021 断言通过，控制台错误 0 |
| `node tools/qa-browser-test.mjs` | 30/30 通过，P0/P1 失败 0 |
| `node tools/qa-regression-extra.mjs` | 通过，控制台错误 0 |

证据：`docs/evidence/browser-smoke.json` 中的 `gameplay.obstacleCollision` 和 `gameplay.tailGate`。

以上仅为开发自测，不改变 QA 对 AC-020、AC-021 的最终判定；需由 QA 使用补充接口独立复测并更新测试报告。
