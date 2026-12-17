# FunPocket 游戏门户最终验收

## 1. 验收结论

**最终结论：通过。**

FunPocket 游戏厅门户改版已经完成本地交付、CloudBase 公网部署和上线后闭环验证：

- 未关闭的 P0/P1 产品缺陷：0。
- 未关闭的 P0/P1 功能失败：0。
- PORTAL-AC-001 至 PORTAL-AC-029 全部通过。
- 门户独立浏览器回归：19 / 19 通过。
- 游戏核心回归：30 / 30 通过。
- 公网上线后复测：9 / 9 通过，控制台未处理错误为 0。
- 公网根地址已显示 FunPocket 游戏厅，选游戏、进入游戏、返回游戏厅和手机视口流程均通过。

本次门户范围可以放行。`funpocket.site` 自定义域名尚未绑定，当前正式可访问入口仍是下方 CloudBase 默认 HTTPS 地址；该事项属于后续域名与套餐运营决策，不构成本次门户功能验收失败。

## 2. 验收对象

| 项目 | 值 |
| --- | --- |
| 产品 | FunPocket 游戏厅 |
| 门户版本 | `1.1.0-rc.1` |
| 内含游戏 | 《霓光蛇潮》`1.0.2-rc.1` |
| 根门户 | `index.html` |
| 游戏入口 | `games/neon-serpent/index.html` |
| 发布目录 | `release/wechat-web/` |
| 上传包 | `release/funpocket-site-v1.1.0-rc.1.zip` |
| CloudBase 环境 | `uneven-firefly`（ID：`uneven-firefly-d8gfbhacf285db779`） |
| 线上部署版本 | `funpocket-site-002` |
| 线上部署状态 | 成功 |
| 线上部署时间 | 2026-12-17 11:15:46（Asia/Shanghai） |
| 当前 CloudBase 默认地址 | `https://uneven-firefly-d8gfbhacf285db779-1550719633.tcloudbaseapp.com/` |

## 3. 验收依据

| 阶段或证据 | 结论 | 作用 |
| --- | --- | --- |
| `docs/12-portal-requirements.md` | 需求基准确认 | 明确门户、导航、选择、开始和迁移范围 |
| `docs/12a-portal-acceptance-checklist.md` | 29 项验收标准 | 最终验收对照表 |
| `docs/14-portal-test-report.md` | 本地与云端均可放行 | 当前权威测试结论 |
| `docs/14a-portal-defects.md` | 无 P0/P1 产品缺陷；当前发布阻塞 0 | 缺陷与阻塞跟踪 |
| `docs/16-portal-public-retest.md` | 公网复测通过 | `funpocket-site-002` 上线后闭环验证 |
| `docs/qa-evidence/qa-portal-public.json` | 9 / 9 通过 | 公网门户与游戏独立浏览器证据 |
| `docs/portal-evidence/portal-test.json` | 19 / 19 通过 | 门户独立浏览器证据 |
| `docs/qa-evidence/qa-browser-test.json` | 30 / 30 通过 | 游戏核心回归证据 |
| `docs/qa-evidence/qa-targeted-retest.json` | 两项通过 | 障碍碰撞与蛇尾临界证据 |
| `docs/portal-evidence/qa-portal-extra.json` | 通过 | 修正采样节拍后的触控与补充回归证据 |

## 4. 功能验收

| 功能域 | 结果 | 结论 |
| --- | --- | --- |
| 根路径进入 FunPocket 游戏厅 | 通过 | 不再直接进入游戏 |
| 顶部导航：首页、全部游戏、竞技挑战、即将上线 | 通过 | 导航存在并可筛选 |
| 初始未选择游戏与禁用开始按钮 | 通过 | 符合“选择后再开始” |
| 鼠标选择《霓光蛇潮》 | 通过 | 唯一选中态、详情更新、按钮启用 |
| 键盘 Enter/Space 选择 | 通过 | 可访问且状态清晰 |
| “开始游戏”跳转 | 通过 | 进入 `games/neon-serpent/index.html` |
| 游戏返回游戏厅 | 通过 | 返回根门户且交互正常 |
| 即将上线栏目 | 通过 | 只展示筹备项，清除选择并禁用开始 |
| 桌面 1280×800 | 通过 | 无整页横向溢出 |
| 手机 375×812 | 通过 | 导航、卡片、详情和开始按钮完整可见 |
| 本地 `file://` 两级流程 | 通过 | 门户与游戏均可离线运行 |
| 本地静态 HTTP 两级流程 | 通过 | 相对路径与返回链路正常 |
| 游戏核心玩法 | 通过 | 独立 QA 30 / 30，无回归 |
| 障碍与蛇尾临界 | 通过 | 定向回归两项通过 |
| 门户外链与外部素材 | 通过 | 无外部资源依赖，控制台错误 0 |
| 发布目录与 ZIP 结构 | 通过 | 根门户和游戏子路径均存在且清洁 |
| 公网根门户 HTTPS | 通过 | 返回 200，标题为“FunPocket 游戏厅 · 选一款，马上玩” |
| 公网游戏子路径 HTTPS | 通过 | 返回 200，标题为“霓光蛇潮 · 进阶贪吃蛇” |
| 公网选择与开始闭环 | 通过 | 初始禁用 → 选择后启用 → 进入游戏 → 返回游戏厅 |
| 公网手机视口 | 通过 | 375×812 下无横向溢出，卡片与开始按钮完整可见 |

## 5. 构建与校验

当前权威 ZIP 以 `release/funpocket-site-v1.1.0-rc.1.zip.sha256` 为准：

```text
d512ec45d448b9889629469fc9e30d6d9db8e447b769ff2774ebae5b701a827a  funpocket-site-v1.1.0-rc.1.zip
```

内容文件哈希：

- `index.html`：`15a35f8ce21f4f5f866a382c7b6476fa220875516d412ab3023e2e1420d71199`
- `games/neon-serpent/index.html`：`56536bea7c5ce0ae8d8039cc39696e1b2dd4aa87756632eb93375076551334c6`

开发报告中的旧 ZIP 哈希属于较早一次构建；`release-manifest.json` 含生成时间，因此每次重跑构建后 ZIP 哈希可能变化，但两个页面内容哈希保持不变。上传时应选择当前 ZIP 文件，并以同目录 `.sha256` 文件为准。

## 6. 公网上线验证

### PORTAL-AC-029：CloudBase 线上门户更新

- **状态**：已关闭，公网回归通过。
- **部署过程**：在 CloudBase 静态网站托管中更新已有服务 `funpocket-site`，上传 `funpocket-site-v1.1.0-rc.1.zip`，项目名称保持 `funpocket-site`，默认根目录和部署路径 `/`。
- **构建结果**：版本 `funpocket-site-002`，部署时间为 2026-12-17 11:15:46，状态成功；日志确认 `index.html` 与 `games/neon-serpent/index.html` 均上传到根服务。
- **公网地址**：`https://uneven-firefly-d8gfbhacf285db779-1550719633.tcloudbaseapp.com/`。
- **根门户**：HTTPS 200，显示 FunPocket 游戏厅；顶部四个导航、初始未选择状态和禁用开始按钮正常。
- **游戏子路径**：`/games/neon-serpent/index.html` HTTPS 200，显示《霓光蛇潮》和三模式菜单。
- **完整闭环**：选择《霓光蛇潮》→ 开始按钮启用 → 点击进入游戏 → 点击“返回游戏厅” → 回到根门户，全部通过。
- **手机视口**：375×812 下 `scrollWidth=375`，卡片与开始按钮均完整可见。
- **证据**：`docs/16-portal-public-retest.md`、`docs/qa-evidence/qa-portal-public.json` 及对应四张公网截图。

## 7. 非阻断遗留条件

1. 原游戏的真实扬声器静音听测、普通桌面浏览器全屏成功路径、系统级“减少动态效果”视觉效果和真实手机硬件触控仍为人工体验复核条件，不是本次门户产品缺陷，也不阻断本次门户验收。
2. QA-P-001：补充回归脚本的 90ms 触控采样早于冲刺模式最快 112ms 节拍，属于 P3 自动化稳定性问题；QA 已以 150ms 采样独立复测通过，不影响玩家操作。
3. QA-P-002：ZIP 哈希随构建时间变化，属于 P3 文档一致性问题；已明确以 `.zip.sha256` 作为权威值。
4. `funpocket.site` 自定义域名仍未绑定。CloudBase 免费体验版不支持自定义域名，域名也需完成后续实名和 ICP 备案流程；当前使用 CloudBase 默认 HTTPS 地址。该项属于后续运营事项，不改变本次门户验收结论。
5. CloudBase 默认域名受开发测试用途、访问频率和稳定性说明限制；正式长期运营前仍应评估升级套餐并绑定备案后的自定义域名。

## 8. 验收签署

| 项目 | 结论 |
| --- | --- |
| 本地门户发布包 | 通过 |
| 本地游戏迁移与回归 | 通过 |
| 云端门户上线 | 通过，`funpocket-site-002` |
| 公网选择游戏与进入、返回闭环 | 通过 |
| 最终放行状态 | 通过 |

