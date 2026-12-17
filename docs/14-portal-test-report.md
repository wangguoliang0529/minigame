# FunPocket 游戏门户独立 QA 报告

## 1. 结论

**本地发布包与云端线上更新均可放行。**

- 未关闭的 P0 产品缺陷：0
- 未关闭的 P1 产品缺陷：0
- 门户独立浏览器回归：19 / 19 通过
- 游戏核心回归：30 / 30 通过
- 障碍碰撞与蛇尾临界定向回归：两项均通过
- 本地验证通过项目：PORTAL-AC-001 至 PORTAL-AC-028
- 公网复测：9 / 9 通过，PORTAL-AC-029 已由阻塞转为通过

本报告只依据 QA 在本轮重新执行当前文件的输出，不采用开发报告中的“通过”结论作为证据。

## 2. 测试环境与证据

| 项目 | 值 |
| --- | --- |
| 测试日期 | 2026-12-17 |
| 系统 | Windows |
| 浏览器 | Google Chrome Headless |
| 桌面视口 | 1280×800 |
| 手机视口 | 375×812 |
| 门户入口 | `file:///D:/codex_game/index.html` |
| 游戏入口 | `file:///D:/codex_game/games/neon-serpent/index.html` |
| 门户证据 | `docs/portal-evidence/portal-test.json` |
| 门户截图 | `docs/portal-evidence/portal-*.png` |
| 修正节拍后的补充证据 | `docs/portal-evidence/qa-portal-extra.json` |
| 游戏主回归证据 | `docs/qa-evidence/qa-browser-test.json` |
| 碰撞定向证据 | `docs/qa-evidence/qa-targeted-retest.json` |
| 分享回归证据 | `docs/qa-evidence/web-share-test.json` |
| 冒烟回归证据 | `docs/evidence/browser-smoke.json` |
| 公网复测证据 | `docs/qa-evidence/qa-portal-public.json` |
| 公网测试脚本 | `tools/qa-portal-public.mjs` |
| 公网地址 | `https://uneven-firefly-d8gfbhacf285db779-1550719633.tcloudbaseapp.com/` |

## 3. 独立执行结果

| 命令/检查 | 结果 | 说明 |
| --- | --- | --- |
| 两页内联脚本 `new Function` 编译 | 通过 | 根门户与游戏子路径均无语法错误 |
| `node tools/portal-test.mjs` | 19 / 19 通过 | 重新构建发布包后再次执行，结果一致 |
| `node tools/qa-browser-test.mjs` | 30 / 30 通过 | 已迁移至游戏子路径；P0/P1 失败均为 0 |
| `node tools/qa-targeted-retest.mjs` | 通过 | 撞上障碍进入 gameover；合法尾格移动保持 running |
| `node tools/qa-portal-extra.mjs` | 通过 | 使用大于 112ms 最快节拍的 150ms 采样；四方向触控全部通过 |
| `node tools/web-share-test.mjs` | 通过 | 分享 URL 指向 `games/neon-serpent/index.html`，不含测试参数 |
| `node tools/browser-smoke.mjs` | 通过 | 控制台未处理异常 0 |
| `node tools/build-wechat-web.mjs` | 通过 | 生成完整门户目录、manifest、校验值和 ZIP |
| ZIP 根结构检查 | 通过 | 根含 `index.html`，子路径含 `games/neon-serpent/index.html` |
| 发布目录清洁扫描 | 通过 | 无测试脚本、原始日志、证据目录、密钥或本机绝对路径 |
| 公网门户与游戏闭环 | 9 / 9 通过 | 根门户、选择、开始、进入游戏、返回、手机视口均通过；控制台错误 0 |

## 4. 逐项验收结果

| AC | 优先级 | 状态 | 独立证据摘要 |
| --- | --- | --- | --- |
| PORTAL-AC-001 | P0 | 通过 | `file://` 根入口标题为 FunPocket 游戏厅，不是游戏本体 |
| PORTAL-AC-002 | P0 | 通过 | 品牌、宣传语、浏览入口、即点即玩/本地存档等说明可见 |
| PORTAL-AC-003 | P0 | 通过 | 导航含首页、全部游戏、竞技挑战、即将上线 |
| PORTAL-AC-004 | P0 | 通过 | 全部视图显示 1 个可玩游戏、2 个筹备项 |
| PORTAL-AC-005 | P0 | 通过 | 竞技挑战仅显示《霓光蛇潮》，数量 1，标题同步 |
| PORTAL-AC-006 | P1 | 通过 | 即将上线仅显示 2 个筹备项，无启用开始按钮 |
| PORTAL-AC-007 | P0 | 通过 | 初始选择“等待选择”，开始按钮禁用 |
| PORTAL-AC-008 | P0 | 通过 | 鼠标点击后唯一选中，详情更新，开始按钮启用 |
| PORTAL-AC-009 | P0 | 通过 | 卡片聚焦后 Space 选择成功，`aria-pressed=true` |
| PORTAL-AC-010 | P0 | 通过 | 开始游戏跳到 `games/neon-serpent/index.html` |
| PORTAL-AC-011 | P0 | 通过 | `file://` 门户→游戏→门户链路成功，外部资源 0 |
| PORTAL-AC-012 | P1 | 通过 | 切到即将上线后选择清除、标题恢复“等待选择”、按钮禁用 |
| PORTAL-AC-013 | P0 | 通过 | 1280×800：scrollWidth 1265，无横向溢出 |
| PORTAL-AC-014 | P0 | 通过 | 375×812：scrollWidth/clientWidth 均 375，导航/卡片/详情/开始按钮完整可见 |
| PORTAL-AC-015 | P1 | 通过 | 导航按钮、卡片名称、aria-pressed、禁用状态、live region 完整 |
| PORTAL-AC-016 | P2 | 通过 | 存在 `prefers-reduced-motion` 规则 |
| PORTAL-AC-017 | P1 | 通过 | 门户与各游戏回归控制台错误均为 0 |
| PORTAL-AC-018 | P0 | 通过 | 游戏独立入口标题、品牌、三模式菜单正常 |
| PORTAL-AC-019 | P0 | 通过 | 游戏“返回游戏厅”链接指向 `../../index.html`，点击返回门户 |
| PORTAL-AC-020 | P0 | 通过 | 独立重跑游戏核心回归 30 / 30 |
| PORTAL-AC-021 | P0 | 通过 | 障碍碰撞、蛇尾临界两项定向测试通过 |
| PORTAL-AC-022 | P1 | 通过 | 门户普通入口和游戏普通入口均无测试桥；仅游戏 `?test=1` 存在 |
| PORTAL-AC-023 | P1 | 通过 | 标题为“霓光蛇潮 · 进阶贪吃蛇”，三模式与新版文案保持 |
| PORTAL-AC-024 | P0 | 通过 | 构建脚本重新执行成功，发布目录含门户与游戏子路径 |
| PORTAL-AC-025 | P0 | 通过 | 发布目录清洁扫描通过，无测试脚本/密钥/本机绝对路径 |
| PORTAL-AC-026 | P1 | 通过 | `VERSION` 为 `1.1.0-rc.1`；门户与游戏哈希与 manifest 一致 |
| PORTAL-AC-027 | P0 | 通过 | 本地静态 HTTP 访问根门户、选择并进入游戏、返回均成功 |
| PORTAL-AC-028 | P1 | 通过 | ZIP 根包含 `index.html` 和 `games/neon-serpent/index.html` |
| PORTAL-AC-029 | P0 | 通过 | `funpocket-site-002` 已上线；根路径返回 FunPocket 游戏厅，选择《霓光蛇潮》后进入 `/games/neon-serpent/index.html` 并成功返回；公网补充回归 9 / 9 |

## 5. 当前构建与校验值

QA 重新执行构建脚本后，manifest 时间戳与 ZIP 校验值更新为：

- 版本：`1.1.0-rc.1`
- 门户 `index.html` SHA-256：`15a35f8ce21f4f5f866a382c7b6476fa220875516d412ab3023e2e1420d71199`
- 游戏 `games/neon-serpent/index.html` SHA-256：`56536bea7c5ce0ae8d8039cc39696e1b2dd4aa87756632eb93375076551334c6`
- 当前 ZIP：`release/funpocket-site-v1.1.0-rc.1.zip`
- 当前 ZIP SHA-256：`d512ec45d448b9889629469fc9e30d6d9db8e447b769ff2774ebae5b701a827a`

`docs/13-portal-development-report.md` 中记录的 ZIP 哈希属于开发者上一次构建，时间戳变化导致 ZIP 哈希不同；上传时应使用当前路径文件和同目录的 `.zip.sha256`，不要手工输入旧哈希。

## 6. 测试脚本时序说明

原 `tools/qa-regression-extra.mjs` 的 `tapTouch` 固定等待 90ms，而“90 秒狂飙”最快移动节拍为 112ms。连续四次转向时，最后一个方向输入已正确进入队列，但 90ms 采样可能早于下一次 tick，导致读取到上一方向。该脚本在本轮两次执行中均复现这一时序问题。

QA 创建 `tools/qa-portal-extra.mjs`，仅把采样等待调整为大于最快节拍的 150ms，其余逻辑保持一致；四项触控方向、暂停/继续、滑动、冲刺计时、连击、道具到期和静音等全部通过。因此该现象判定为测试采样时序问题，不判定为触控功能失败。

## 7. 发布建议

1. **本地发布包：建议放行。** PORTAL-AC-001 至 028 全部通过，无已确认 P0/P1 产品缺陷。
2. **云端：建议放行。** `funpocket-site-002` 已成功部署，PORTAL-AC-029 和公网补充回归全部通过。
3. 公网已验证：根地址为 FunPocket 游戏厅；初始开始按钮禁用；选择《霓光蛇潮》后启用并进入游戏；游戏可返回门户；375×812 视口无横向溢出且控制台错误为 0。
4. 先前游戏的人工条件仍保留：真实扬声器静音、成功全屏、系统级减少动态效果和真实手机触控。

本报告不是策划最终验收。
