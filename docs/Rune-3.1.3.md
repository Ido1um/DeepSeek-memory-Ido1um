# Rune 3.1.3 — 独立记忆内核发布说明

- 内核名称与版本：**Rune 3.1.3**
- 公开仓库：`Ido1um/DeepSeek-memory-Ido1um`
- 配套产品：**[Lumielle（星语）2.3.8](https://github.com/Ido1um/DeepSeek-memory-partner)**（原 DSMP）
- 环境要求：**Node.js ≥ 22.13.0**（核心内核零外部运行依赖；可选 MCP Server 依赖 `@modelcontextprotocol/sdk` 与 `zod`）

---

## 1. 相对 3.1.0 的核心升级

| 能力域 | 新增 / 核心模块 | 说明 |
| --- | --- | --- |
| **实时投影与版本化** | `projection.mjs`、`fact-version.mjs` | 按当前投影内容判据即时刷新 `profile.md`；属性纠正默认写入版本化 `supersede`，作废与恢复立即生效 |
| **重要度与去重** | `importance.mjs`、`value-dedupe.mjs` | 综合重要度分 `score = 100 × W × R`（核心 / 重要 / 一般 / 边缘）；近同义事实合并，过期事实默认不挤占现行召回 |
| **受控夜间维护** | `review.mjs`、`daily-review.mjs`、`nightly-writeback.mjs`、`self-mention.mjs`、`source-evidence.mjs` | 基于原话证据校验的夜间查漏、限定收窄与重写；按证据夜计额、撤销幂等退额，保护未来日期 / 生日 / 周期日期 |
| **冲突裁决与月摘要** | `disputes.mjs`、`monthly.mjs` | 自写事实与抽取器冲突落 `state/disputes.jsonl` 待裁决；滚动月摘要（`state/monthly/rolling.md`）接入四层轮转交接 |
| **待办与时间确定性** | `tasks.mjs`、`scoring-runner.mjs` | 结构化待办生命周期与年份/TTL 护栏；`search()` 透传 `now` 给 `routeQuery()`，固定时钟回放零漂移 |
| **策略与可移植性** | `policy.mjs`、`local-paths.mjs`、`panel-prompt.mjs` | 会话记忆三态（`off / chat / full`）、`itemId` / `turnId` 重放幂等、零硬编码本机路径 |

---

## 2. 兼容与升级说明

- **向后兼容**：Rune 3.1.3 对 3.0 / 3.1.0 的本地记忆目录完全兼容，无需破坏性迁库；历史策略值 `log` 在读取时自动迁移为 `chat`。
- **升级建议**：升级前建议先备份本地记忆目录；替换源码后运行 `npm test`（预期 523/523 全通过）与 `node scripts/memory-cli.mjs doctor` 检查数据健康度。
- **隐私脱敏**：本公开版本已对开发夹具中的个人标识、账号、日期、地点、本机路径与会话 ID 做全量脱敏，并通过 `npm run scan:secrets` 全量校验。
