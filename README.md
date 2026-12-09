# Rune（记忆内核 3.1.3）

> **本地优先、可审计、会遗忘、能轮转的结构化长期记忆内核**  
> 驱动 **[Lumielle（星语）](https://github.com/Ido1um/DeepSeek-memory-partner)**（原 DSMP）的核心记忆引擎 · 独立可嵌入 Node.js 包

[English](README.en.md) · [3.1.3 发布说明](docs/Rune-3.1.3.md) · [集成指南](docs/集成指南.md) · [排障指南](docs/排障.md) · [变更记录](CHANGELOG.md) · [Lumielle（星语）](https://github.com/Ido1um/DeepSeek-memory-partner) · [DSMP-Benchmark](https://github.com/Ido1um/DSMP-Benchmark) · [AGPL-3.0-only](LICENSE)

**Rune** 是一套面向对话式 AI 伙伴的**结构化长期记忆内核**。它不把历史对话一股脑塞进不可见的向量黑盒，而是以纯本地 JSONL / Markdown 文件构建**可追溯、可修订、有时间锚、可自动遗忘与会话轮转**的多层记忆系统——既可以作为 **[Lumielle（星语）](https://github.com/Ido1um/DeepSeek-memory-partner)** 的内置记忆内核运行，也可以零外部数据库直接嵌入任意 Node.js 宿主或通过 MCP Server 独立调用。

> **产品与内核的关系**：**Lumielle（星语）**（当前 2.3.8，原名 DSMP）负责桌面交互面板、3D 星图、会话宿主与可选 QQ 桥接；**Rune**（当前 **3.1.3**）是底层独立演进的记忆内核，本仓库发布的是经全量脱敏与回归验证的 Rune 3.1.3 独立源码包。

---

## 核心设计理念

1. **事件流真源 + 实时投影**：所有长期事实以追加式事件流（`state/longterm.jsonl`）持久化，每次改口写版本化 `supersede`、作废写墓碑事件，不物理抹除历史；事实卡（`profile.md`）只是可随时重算的投影视图。
2. **记忆带时间与出处**：事实记录的是「说出那一刻」（`saidAt`）与语义时间锚（`dates` / `validUntil` / `birthday`），而非落库时间；每条召回结果都能沿 `⟵ 窗口 MM-DD 轮 a–b` 精确回到原话上下文。
3. **宿主无关、纯本地零依赖**：核心引擎只依赖 Node.js 内置模块（`>= 22.13`），不依赖向量数据库、云端服务或第三方运行时；`@modelcontextprotocol/sdk` 与 `zod` 仅在启用可选 MCP Server 时使用。

---

## 多层记忆架构

Rune 把「说过的话」拆成职责清晰的 8 层本地文件，每层只做一件事：

| 层级 | 本地路径 | 存什么 | 主要消费方 |
| --- | --- | --- | --- |
| **手写规则** | `rules.md` | 用户显式设定的长期约束与偏好 | 每次注入首段 |
| **窗口账本** | `window/<sessionId>/turns.jsonl` | 每轮用户原话、助手真实发出的内容与 `[[feel]]` 内部想法 | 轮转交接、情境切段、证据核验 |
| **原文日志** | `raw/hot/` · `raw/archive/` | 最近 7 天热日志与永久按月归档原文 | 关键词检索、窗口缺口回填、审计 |
| **情境段** | `episodes/<YYYY-MM>.jsonl` | 按 90 分钟切分的连续话题段（标题 / 场景 / 主题 / 轮次范围） | 分层检索、事件抽取、原文展开 |
| **长期事实流** | `state/longterm.jsonl` | 追加式结构化事实（档位、重要度、时间锚、版本链、作者、来源证据） | 事实卡投影、路由召回、复习 |
| **主题树** | `state/topics.jsonl` | 层次化主题簇与语义槽位（身份 / 偏好 / 计划 / 课表 / 待办…） | 投影分组、检索路由 |
| **实时事实卡** | `profile.md` | 按内容判据即时投影的紧凑事实卡（默认 ≤ 1500 字） | 会话首包 / `pre-step` 注入 |
| **交接与月摘要** | `digests/` · `state/monthly/` | 轮转 7 天交接摘要与滚动月摘要（`rolling.md` / `YYYY-MM.md`） | 跨会话与跨月轮转交接 |

此外还维护 `state/candidates.jsonl`（待确认候选）、`state/claims.jsonl`（纠正候选）、`state/disputes.jsonl`（自写与抽取冲突待裁决）与 `media/`（SHA-1 内容寻址媒体索引）。

---

## 3.1.3 核心演进（相对 3.1.0）

从 3.1.0 到 **Rune 3.1.3**，内核新增 14 个核心模块，重点补齐**实时一致性、自主记忆治理、受控夜间复习与时间确定性**：

- **内核正式定名 Rune 3.1.3**：明确产品层（Lumielle）与内核层（Rune）版本解耦；通过 `src/local-paths.mjs` 全面移除本机硬编码路径，按环境变量与宿主目录自动推导数据根。
- **实时内容判据重投影（`src/projection.mjs`、`src/fact-version.mjs`）**：事实作废、恢复、裁决或 `supersede` 纠正后按当前投影内容即时重建事实卡，下一轮注入立即可见；属性纠正默认开启版本化覆盖。
- **综合重要度评分与近同义去重（`src/importance.mjs`、`src/value-dedupe.mjs`）**：引入 `score = 100 × W × R`（结合初始重要度 `I`、档位基值、作者/类别/提及加成与时间衰减，分为核心 / 重要 / 一般 / 边缘四档）；近同义事实自动合并为修订事件而不叠版本；过期事实默认不挤占现行召回。
- **受控夜间复习与写回（`src/review.mjs`、`src/daily-review.mjs`、`src/nightly-writeback.mjs`、`src/self-mention.mjs`、`src/source-evidence.mjs`）**：支持按双方真实提及与原话证据进行夜间查漏、限定收窄与重写；按证据所属自然日独立计额，撤销后幂等退还额度；未来日期、生日与周期性日期锚受严格保护。
- **自写冲突裁决与滚动月摘要（`src/disputes.mjs`、`src/monthly.mjs`）**：抽取器遇到与自写事实冲突的同槽位值时不静默覆盖，落入 `state/disputes.jsonl` 等待裁决；轮转交接升级为「规则 + 事实卡 + 最近一天原话 + 七天摘要 + 滚动月摘要」四层交接体系。
- **结构化待办与检索时间确定性（`src/tasks.mjs`、`src/scoring-runner.mjs`）**：新增待办生命周期（列出 / 完成 / 取消、TTL 与年份护栏）；`search()` 向 `routeQuery(q, { now })` 透传调用方时间戳，相对日期与待办窗口在离线回放与固定时钟场景下完全确定。
- **会话记忆三态策略（`src/policy.mjs`）**：支持按会话 key 配置 `off`（不记不注不轮转）/ `chat`（仅原话与交接，不碰长期库）/ `full`（全能力），同一 `itemId` 入站重放与同一 `turnId` 窗口收尾严格幂等。

完整演进细节见 [docs/Rune-3.1.3.md](docs/Rune-3.1.3.md) 与 [CHANGELOG.md](CHANGELOG.md)。

---

## 轮转契约与交接预算

```text
真实上下文 token ≥ 70% × 上下文窗口   →  允许自动轮转（也允许手动）
真实上下文 token < 70% × 上下文窗口   →  仅在用户明确批准时轮转
```

轮转后按固定顺序装配交接首屏（总预算由 `memory.handoverMaxChars` 兜底）：

| 段落 | 职责 |
| --- | --- |
| **手写规则** | 持久生效的边界与称呼规则（默认上限 600 字） |
| **实时事实卡** | 经主题树与清洗管线投影的长期事实（默认上限 1500 字） |
| **最近 24h 原话** | 近期真实对话与精简内部想法，避免轮转后丢失当下语境 |
| **七天摘要 & 滚动月摘要** | 跨日与跨月压缩交接，控制稳态上下文增长 |

---

## 四层基准测试（DSMP-Benchmark）

Rune 记忆内核配套独立、离线可复现的四层评测框架 **[DSMP-Benchmark](https://github.com/Ido1um/DSMP-Benchmark)**：

- **L0 确定性内核回归**：24 个故事族 / **87/87 断言全通过**，G1–G4 硬门零违规，0 模型调用，`--jobs 1/4` 冻结字节一致。
- **L1 隔离宿主签收**：断网沙箱 **20/20** 通过，三入口脱敏 Trace 14/14 校验通过。
- **L2 双臂语义评测**：24 道合成用例中 `full` 臂 **24/24**（`none` 臂 8/24，`Memory Lift = +16`，8 道无依据题零编造）。
- **L3 30 天跨月轮转**：**4/4** 次轮转与一次性交接零重复，稳态每轮提示词降低 **17.8%**。

---

## 快速开始

需要 **Node.js ≥ 22.13.0**。

```bash
git clone https://github.com/Ido1um/DeepSeek-memory-Ido1um.git
cd DeepSeek-memory-Ido1um

# 运行全量自动化单元测试（523 项，零外部依赖）
npm test

# 运行发布前隐私与密钥扫描
npm run scan:secrets

# 使用内置 CLI 检查状态 / 预览事实卡 / 检索事实与原文
node scripts/memory-cli.mjs rules init
node scripts/memory-cli.mjs status
node scripts/memory-cli.mjs card
node scripts/memory-cli.mjs recall 生日
node scripts/memory-cli.mjs search 拿铁
```

数据目录可通过环境变量 `QQ_MEMORY_DIR` 或 `DSMP_MEMORY_DIR` 覆盖，也可以在配置文件的 `memory.dir` 中指定。

### 嵌入到任意宿主

Rune 与宿主完全解耦，只需注入 8 个轻量回调即可接管轮转、注入、记账与日终维护（完整示例见 [examples/bridge-adapter/bridge-memory.js](examples/bridge-adapter/bridge-memory.js) 与 [docs/集成指南.md](docs/集成指南.md)）：

```js
import { createMemoryEngine } from './src/engine.mjs';
import { createNullHost } from './src/host.mjs';
import * as win from './src/window.mjs';

const host = createNullHost({ ownerKey: 'private:10001' });
const engine = createMemoryEngine({ host });

// 1. 入站记录（支持按 itemId 幂等）
engine.onInbound(key, userText, { ts: Date.now() });

// 2. 拼装本轮记忆注入（纯函数返回文本，不负责外发）
const composed = engine.composePrompt(key, sessionId, userText);

// 3. 记录窗口账本并剥离内部想法
win.beginTurn({ key, sessionId, userRaw: userText, windowText: composed.text });
const { text: visible } = win.stripFeels(modelReply);
win.noteSpoken({ key, sessionId, tool: 'send_message', text: visible });
win.finishTurn({ dir: engine.dataDir(), key, sessionId, reply: modelReply });

// 4. 送达成功后提交注入消费状态
engine.commitInjections(key, sessionId, composed);
```

### 可选 MCP Server 与独立本地工作台

```bash
# 仅使用 MCP Server 时安装依赖
npm install
DEEPSEEK_API_KEY=<your-key> npm run mcp

# 可选：启动零依赖本地工作台（仅监听 127.0.0.1:7351）
npm run workbench
```

---

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `src/` | Rune 3.1.3 记忆内核全部 60 个 ESM 模块（存储、投影、评分、路由、复习、轮转、待办、MCP 等） |
| `test/` | 66 个自动化测试文件，共 523 项单元与集成回归测试（`node:test`） |
| `scripts/` | CLI（`memory-cli.mjs`）、迁移/修复脚本、路由预览与发布前隐私扫描（`scan-secrets.mjs`） |
| `examples/` | 宿主桥接适配示例（`bridge-adapter/bridge-memory.js`） |
| `workbench/` | 可选独立本地记忆工作台（仅绑定回环地址 `127.0.0.1`） |
| `docs/` | 3.1.3 发布说明、架构设计文档、集成指南与排障手册 |

---

## 隐私与安全边界

- **纯本地存储**：所有日志、事实、媒体与摘要均保存在你指定的本地目录；核心内核无遥测、无隐式外发。
- **公开仓库脱敏验证**：本仓库仅包含脱敏后的源码、合成测试夹具与示例配置，不含任何真实账号、个人隐私、凭据或生产聊天记录；每次发布均通过 `npm run scan:secrets` 全量校验。

---

## 许可证

版权所有 © 2026 Ido1um。

当前源码采用 [GNU Affero 通用公共许可证第 3 版](LICENSE)（仅第 3 版，SPDX 标识符为 `AGPL-3.0-only`）。已发布版本的许可条款以对应标签中的许可证文件为准。
