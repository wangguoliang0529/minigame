# FunPocket 游戏门户缺陷与阻塞记录

## 结论

- 已确认的 P0 产品缺陷：0
- 已确认的 P1 产品缺陷：0
- 已确认的 P3 自动化/文档问题：2
- 当前发布阻塞：0（PORTAL-AC-029 已随公网回归关闭）

## 产品缺陷

无未关闭的 P0/P1 产品缺陷。

## QA 发现的问题

### QA-P-001：补充回归脚本触控采样早于游戏节拍

- **级别**：P3
- **类别**：自动化测试稳定性
- **涉及文件**：`tools/qa-regression-extra.mjs`
- **现象**：`tapTouch` 固定等待 90ms，但冲刺模式最快 tick 为 112ms；连续四次方向测试的最后一个“右”输入已进入队列，却可能在应用前被读取为上一方向“下”。
- **复现**：在当前机器连续两次执行 `node tools/qa-regression-extra.mjs`，`mobileTouchDirections` 的 `right` 项实际为 `{x:0,y:1}`，`passed=false`。
- **影响**：不影响玩家操作；会让补充回归脚本在当前机器产生假失败。
- **独立验证**：`tools/qa-portal-extra.mjs` 使用 150ms 等待（大于最快 tick），其余逻辑相同；四个方向均通过，且 `docs/portal-evidence/qa-portal-extra.json` 的 `passed=true`。
- **建议**：后续将开发版脚本改为等待到方向状态变更或至少等待 130ms；当前不阻断门户发布。

### QA-P-002：开发报告中的 ZIP 哈希会随重新构建变化

- **级别**：P3
- **类别**：发布文档一致性
- **涉及文件**：`docs/13-portal-development-report.md`
- **现象**：报告记录 ZIP 哈希 `3e92feb...`；QA 重新运行构建脚本后，`release-manifest.json` 的 `generatedAt` 更新，ZIP 哈希变为 `d512ec45...`。
- **影响**：不影响 ZIP 内容与页面文件哈希；若用户手动查找旧哈希会造成困惑。
- **当前权威值**：以 `release/funpocket-site-v1.1.0-rc.1.zip.sha256` 为准，当前为 `d512ec45d448b9889629469fc9e30d6d9db8e447b769ff2774ebae5b701a827a`。
- **建议**：上传当前 ZIP；后续可让 manifest 时间戳固定到 SOURCE_DATE_EPOCH 或从 ZIP 内容移除动态时间，以获得可复现哈希。

## 已关闭的公网发布阻塞

### PORTAL-AC-029：CloudBase 线上门户更新

- **状态**：已关闭-公网回归通过
- **级别**：P0 发布阻塞（外部操作，不是产品缺陷）
- **部署版本**：`funpocket-site-002`
- **回归结果**：公网补充回归 9 / 9 通过，控制台错误 0。
- **根地址**：`https://uneven-firefly-d8gfbhacf285db779-1550719633.tcloudbaseapp.com/` 返回 FunPocket 游戏厅。
- **游戏路径**：`/games/neon-serpent/index.html` 返回《霓光蛇潮》，三种模式存在。
- **完整闭环**：初始开始按钮禁用 → 选择《霓光蛇潮》后启用 → 点击进入游戏 → 返回游戏厅成功。
- **手机验证**：375×812 下 `scrollWidth=375`，卡片和开始按钮完整位于视口内。
- **证据**：`docs/qa-evidence/qa-portal-public.json`、`docs/16-portal-public-retest.md`。

## 非产品人工条件

以下为原游戏既有人工/环境条件，不改变本次门户本地发布包结论：

- 真实扬声器静音听测。
- 普通桌面浏览器成功进入/退出全屏。
- 系统开启“减少动态效果”后的视觉复核。
- 真实手机硬件触控复核（设备模拟与触控事件已通过）。
