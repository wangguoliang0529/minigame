# 文档索引

## 权威来源

发生冲突时，按以下顺序确认：

1. 策划需求与验收标准决定产品范围。
2. QA 回归报告和证据决定测试状态。
3. 策划最终验收决定放行状态。
4. 产品经理维护的玩家说明和发布资料只汇总，不覆盖上述结论。

## 产品与流程

| 文档 | 用途 | 状态 |
| --- | --- | --- |
| [协作流程](./00-workflow.md) | 四 Agent 角色、门禁和交接规则 | 当前 |
| [需求规格](./01-requirements.md) | 玩法和质量范围 | 当前 |
| [验收清单](./acceptance-checklist.md) | AC-001 至 AC-042 | 需求基线 |
| [最终功能验收](./06-final-acceptance.md) | 策划放行结论 | 有条件通过 |
| [门户需求规格](./12-portal-requirements.md) | 根入口门户、导航与选择流程 | 当前 |
| [门户验收清单](./12a-portal-acceptance-checklist.md) | PORTAL-AC-001 至 PORTAL-AC-029 | 已执行 |
| [门户开发报告](./13-portal-development-report.md) | 门户实现、迁移、打包与自测 | 当前候选 |
| [桌面适配与 GitHub 需求](./17-desktop-fit-github-requirements.md) | 首屏几何、Git 仓库、CI、Pages | 当前 |
| [桌面适配与 GitHub 验收清单](./17a-desktop-fit-github-acceptance-checklist.md) | FIT-GH-AC-001 至 038 | 待独立 QA |
| [桌面适配与 GitHub 开发报告](./18-fit-github-development-report.md) | 根因、修复前后数据、提交与远端步骤 | 当前 |

## 技术与开发

| 文档 | 用途 | 状态 |
| --- | --- | --- |
| [技术设计](./02b-technical-design.md) | 架构、循环、状态、碰撞、存档和测试桥 | 当前 |
| [开发交付报告](./03-development-report.md) | 初始实现与开发自测 | 历史阶段记录 |
| [开发修复报告](./05-fix-report.md) | 缺陷修复和受限测试补强 | 当前 |
| [GitHub 变更与部署指南](./github-workflow.md) | 分支、PR、Actions、Pages、域名与回滚 | 当前 |

## 测试与质量

| 文档 | 用途 | 状态 |
| --- | --- | --- |
| [QA 测试计划](./02-test-plan.md) | 测试策略、范围和环境 | 当前 |
| [QA 初测报告](./04-test-report.md) | 初次独立测试及失败结果 | 历史阶段记录 |
| [QA 缺陷记录](./04a-defects.md) | 缺陷、关闭状态和剩余人工条件 | 当前 |
| [QA 修复后回归](./04-retest-report.md) | 最终主回归和定向回归 | 当前权威测试结论 |
| [QA 证据目录](./qa-evidence/) | JSON 结果和桌面/手机截图 | 只读证据 |

## 发布

| 文档 | 用途 | 状态 |
| --- | --- | --- |
| [README](../README.md) | 玩家入口说明和文档导航 | 当前 |
| [VERSION](../VERSION) | 当前版本 `1.2.0-rc.1` | 当前 |
| [CHANGELOG](../CHANGELOG.md) | 版本变更 | 当前 |
| [候选版本发布说明](./release-notes-v1.0.0-rc.1.md) | 功能、验证和回滚说明 | 历史版本 |
| [门户候选版本发布说明](./release-notes-v1.1.0-rc.1.md) | 门户改版内容、包与更新方法 | 历史版本 |
| [桌面适配与 GitHub 发布说明](./release-notes-v1.2.0-rc.1.md) | 桌面首屏和自动发布能力 | 当前候选 |
| [已知问题](./known-issues.md) | 人工验证条件和兼容性边界 | 当前 |
| [发布目录说明](../release/README.md) | 正式包、校验值和归档规则 | 模板 |

## 数据、许可证与第三方

| 文档 | 用途 | 状态 |
| --- | --- | --- |
| [本地存档格式](./save-data-schema.md) | `localStorage` 键和兼容规则 | 当前 |
| [第三方声明](../THIRD_PARTY_NOTICES.md) | 外部依赖与素材声明 | 当前 |
| [许可证决策清单](./license-decision.md) | 版权和分发授权待决策事项 | 待确认 |

## 维护规则

- 修改玩法或用户可见行为时，产品经理同步更新 README、CHANGELOG 和发布说明。
- QA 新增或重跑证据后，更新测试索引和已知问题；不得改写原始证据。
- 最终验收状态变化时，产品经理更新 VERSION、发布说明和本索引。
- 正式发布前完成许可证决策并生成不可变发布包。
- 文档中的相对链接必须指向真实文件。
