# 《火柴人：极限突围》独立 QA 报告

## 1. 结论

**本地游戏、门户集成、构建发布包、GitHub Actions 与 Pages 公网更新均建议放行。**

- 未关闭 P0 产品缺陷：0。
- 未关闭 P1 产品缺陷：0。
- STICK-AC-001 至 STICK-AC-060：全部通过。
- STICK-AC-057：GitHub CI run `50008324938` 成功。
- STICK-AC-058：GitHub Pages run `50008324829` 成功，公网 1.3.0 门户与两款游戏均已独立复核。
- 独立执行 `npm run test:ci` 退出码：0。
- 独立补充边界回归：10 / 10 通过。

本报告依据本轮重新执行结果，不采用开发自测 JSON 或开发报告作为通过依据。

## 2. 执行环境与证据

| 项目 | 值 |
| --- | --- |
| 本地测试提交 | `9b51f3f44951e8d7d9754f42cd0bc033c29ef6c5` |
| 公网发布提交 | `29323e7efe704f09ea9e5141a802c5f41d9b0fc4` |
| 分支 | `main`，与 `origin/main` 同步 |
| 系统 | Windows |
| Node.js / 浏览器 | Node.js 24.14.0 / Google Chrome Headless |
| 桌面视口 | 1280×800、1366×768 |
| 手机视口 | 375×812 |
| 全量回归 | `npm run test:ci` |
| 火柴人独立补充 | `node tools/qa-stickman-extra.mjs` |
| 火柴人证据 | `docs/stickman-evidence/stickman-test.json` |
| 补充证据 | `docs/stickman-evidence/qa-stickman-extra.json` |
| 视觉证据 | 同目录 `stickman-menu.png`、`stickman-gameplay.png`、`stickman-mobile.png`、`stickman-victory.png`、`stickman-gameover.png` |
| 发布包 | `release/funpocket-site-v1.3.0-rc.1.zip` |
| ZIP SHA-256 | `2be5dbca1b1179fd496e41c60826936223e953458046a9d9043f21ab8bc1d917` |
| 公网地址 | `https://wangguoliang0529.github.io/minigame/` |
| 公网补充证据 | `docs/stickman-evidence/qa-stickman-public.json` |

## 3. 独立执行汇总

| 检查 | 结果 |
| --- | --- |
| 构建与静态文件 | 通过 |
| 三份源页与三份发布页 inline script/相对路由 | 通过 |
| 门户回归 | 24 / 24 |
| 火柴人专项 | 24 / 24 |
| 旧《霓光蛇潮》核心回归 | 30 / 30 |
| 蛇碰撞与蛇尾定向 | 2 / 2 |
| 稳定触控、连击/增益到期、静音 | 通过 |
| 在线分享与微信降级 | 通过 |
| 门户/蛇/火柴人桌面几何 | 2 / 2 |
| 独立边界补充 | 10 / 10 |
| 控制台未处理错误 | 0 |

独立补充证据覆盖：

- 土狼时间内离地起跳仍按第一跳处理。
- 落地前输入跳跃会被缓冲执行。
- 镜头随玩家推进并在 `worldWidth - 960` 处夹紧。
- 实心平台侧面阻挡，玩家不能穿过。
- 追击敌人进入感知范围后加速靠近；范围外继续普通巡逻。
- 暂停面板具有继续、重开、返回入口；暂停重开正确清空生命和本关分。
- 方向键与空格调用 `preventDefault()`，不会滚动页面。

## 4. 逐项验收

| AC | 级别 | 状态 | 证据摘要 |
| --- | --- | --- | --- |
| STICK-AC-001 | P0 | 通过 | 门户出现第二张原创火柴人卡，playable 数为 2 |
| STICK-AC-002 | P0 | 通过 | “动作闯关”导航只显示 `stickman-breakout`，标题/摘要/数量同步 |
| STICK-AC-003 | P0 | 通过 | 首页 4 卡：2 可玩 + 2 筹备；文案已更新为 2 款 |
| STICK-AC-004 | P0 | 通过 | 火柴人卡唯一选中，标题、说明、预览和 3 项数据更新，开始启用 |
| STICK-AC-005 | P0 | 通过 | 开始跳转 `games/stickman-breakout/index.html`，菜单显示 |
| STICK-AC-006 | P0 | 通过 | 蛇/火柴人两卡可反复切换，选中与详情不串 |
| STICK-AC-007 | P0 | 通过 | 旧蛇 30 / 30 通过，原门户路径可进入游戏 |
| STICK-AC-008 | P1 | 通过 | 两卡均为按钮并提供 `aria-pressed`，键盘选择由门户脚本覆盖 |
| STICK-AC-009 | P1 | 通过 | 选任一游戏后切“即将上线”会清选择并禁用开始 |
| STICK-AC-010 | P0 | 通过 | 火柴人普通入口无外链、无外部请求、无测试桥，控制台错误 0 |
| STICK-AC-011 | P0 | 通过 | 开始后 level 1、playing、3 生命、0 分、计时和镜头启动 |
| STICK-AC-012 | P0 | 通过 | 生命、分数、关卡、芯片/击败、用时 HUD 与快照一致 |
| STICK-AC-013 | P1 | 通过 | 菜单/暂停/结算返回链接均指向 `../../index.html`。 |
| STICK-AC-014 | P0 | 通过 | A/D 与方向键映射移动；位移方向、facing、松键减速通过 |
| STICK-AC-015 | P0 | 通过 | 玩家稳定落在 y=424 地面，grounded=true、vy=0 |
| STICK-AC-016 | P0 | 通过 | 独立测试中玩家 x+w 被墙边界限制；地图边界夹紧通过 |
| STICK-AC-017 | P0 | 通过 | 基础跳跃上升、重力落地、jumpsUsed 重置 |
| STICK-AC-018 | P0 | 通过 | 空中第二跳生效，第三跳被拒绝，落地恢复 |
| STICK-AC-019 | P1 | 通过 | 独立补充：土狼起跳 `vy=-461`；落地前缓冲跳 `vy=-407.83` |
| STICK-AC-020 | P1 | 通过 | 水平移动平台带动玩家，位移误差 <0.8，方向折返 |
| STICK-AC-021 | P0 | 通过 | 独立补充：cameraX 0 → 1166.4 → 1840（世界右边界） |
| STICK-AC-022 | P0 | 通过 | J/K 触发有效帧、角色朝向前方，冷却后再次可攻击 |
| STICK-AC-023 | P0 | 通过 | 3 关攻击击杀 +1、+100，同一挥击只结算一次 |
| STICK-AC-024 | P0 | 通过 | 背后敌人置于攻击范围外后不增加击败/分数 |
| STICK-AC-025 | P1 | 通过 | 上方踩敌击杀、+100、玩家 vy<0、生命保持 3 |
| STICK-AC-026 | P0 | 通过 | 侧碰扣 1 生命、进入无敌并回检查点 |
| STICK-AC-027 | P0 | 通过 | 普通敌人在配置 minX/maxX 内往返，不越出范围 |
| STICK-AC-028 | P1 | 通过 | 独立补充：近距 alert=true、dx=-30；远距 alert=false、dx=+18 |
| STICK-AC-029 | P0 | 通过 | 无敌期内扣血被阻止；无敌结束后可再次受伤 |
| STICK-AC-030 | P1 | 通过 | 截图检查：尖刺为红色三角、敌人有类型形态/颜色，危险与平台区分清楚 |
| STICK-AC-031 | P0 | 通过 | 尖刺扣血、进入无敌、回检查点；无敌期不重复结算 |
| STICK-AC-032 | P0 | 通过 | 掉出下边界扣血并回检查点，不无限下落 |
| STICK-AC-033 | P0 | 通过 | 3 次有效伤害后 lives=0、state=gameover |
| STICK-AC-034 | P0 | 通过 | 重试后 lives=3、levelScore/chips/kills=0、敌人全部存活 |
| STICK-AC-035 | P0 | 通过 | 芯片首次 +25，重复接触不重复计分 |
| STICK-AC-036 | P0 | 通过 | 第 1 关到出口进入 levelClear，本关统计完整 |
| STICK-AC-037 | P0 | 通过 | 下一关进入 level 2，8 芯片、3 敌人、5 移动平台 |
| STICK-AC-038 | P0 | 通过 | 第 3 关结束进入 victory，3 关结果、总分、总用时、记录展示 |
| STICK-AC-039 | P0 | 通过 | 三关 id/宽度 2800/3300/3700、对象配置不同，后两关机制递增 |
| STICK-AC-040 | P1 | 通过 | 三关用正常移动/跳跃/二段跳物理到出口；为隔离几何判定冻结敌人和开启无敌，未使用传送式跳过地形 |
| STICK-AC-041 | P1 | 通过 | 每关 `actionScore+500+timeBonus`，timeBonus 公式逐关一致，累计无重复 |
| STICK-AC-042 | P1 | 通过 | 刷新保留最佳总分/时间；Storage 抛错时从 0/null 安全运行 |
| STICK-AC-043 | P0 | 通过 | P/Esc 切换 paused；暂停期间 elapsedLevel/worldTime 不变；继续恢复 |
| STICK-AC-044 | P0 | 通过 | 独立补充：暂停面板继续、重开、返回正确；重开清空本关状态 |
| STICK-AC-045 | P1 | 通过 | 独立补充：方向键/空格事件均 defaultPrevented=true |
| STICK-AC-046 | P1 | 通过 | `visibilitychange` 模拟隐藏后 state=paused |
| STICK-AC-047 | P0 | 通过 | 1280×800 canvas 1120×630 bottom=696、scrollHeight=800；1366×768 桌面几何通过 |
| STICK-AC-048 | P0 | 通过 | 375×812 scrollWidth/clientWidth=375，canvas 与五个触控键完整 |
| STICK-AC-049 | P0 | 通过 | 右+跳、左+攻击组合按压生效，松开停止，攻击 serial 增加 |
| STICK-AC-050 | P1 | 通过 | 触屏暂停→paused、继续→playing，按钮 preventDefault |
| STICK-AC-051 | P1 | 通过 | Canvas 标签、按钮名称、`aria-live=polite`、焦点与 reduced-motion 规则存在 |
| STICK-AC-052 | P1 | 通过 | 全流程门户/三关/胜利/失败/重开控制台未处理错误 0 |
| STICK-AC-053 | P0 | 通过 | `npm run build` 生成门户+蛇+火柴人三页，headers 含新路径 |
| STICK-AC-054 | P0 | 通过 | manifest games 2 项、三页 SHA 正确；ZIP 根含三页与元数据 |
| STICK-AC-055 | P0 | 通过 | `npm run test:stickman` 24 / 24，P0/P1 失败 0 |
| STICK-AC-056 | P0 | 通过 | `npm run test:portal` 24 / 24，两游戏选择与旧蛇路径通过 |
| STICK-AC-057 | P0 | 通过 | 提交 `29323e7` 已推送；GitHub CI run `50008324938` 全步骤成功，含新增火柴人回归 |
| STICK-AC-058 | P0 | 通过 | Pages run `50008324829` 成功；公网根门户为 1.3.0，显示 2 款可玩，火柴人可进入并返回，旧蛇仍可进入 |
| STICK-AC-059 | P1 | 通过 | VERSION/package=1.3.0-rc.1；README、CHANGELOG、发布说明、开发报告同步 |
| STICK-AC-060 | P1 | 通过 | 门户与火柴人普通入口 `__stickmanTest=undefined`；仅 `?test=1` 存在且冻结 |

## 5. 原创与安全检查

- 门户和火柴人页面未发现 `4399`、具体竞品名称、外链脚本/字体/样式/图片或远程请求。
- 火柴人、敌人、背景、封面均由本地 CSS、内联 SVG 与 Canvas 绘制。
- 未新增后端、账号、支付、广告、遥测或密钥。
- Git 提交仅含项目文件；生成型 `release/`、ZIP 和浏览器证据仍被 `.gitignore` 排除。

## 6. 发布建议

1. **本地发布包：建议放行。** 无 P0/P1 产品缺陷，门户、新游戏与旧蛇回归通过。
2. **GitHub Actions 与 Pages：建议放行。** CI、Pages 均成功，公网 1.3.0 闭环通过。
3. 当前外部发布阻塞为 0；保留真实手机硬件触控、物理扬声器音质等可选人工复核。

本报告不是最终策划验收。
