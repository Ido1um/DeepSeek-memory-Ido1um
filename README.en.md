# Rune (Memory Kernel 3.1.3)

> **A local-first, auditable, forgetting-aware, rotation-ready structured long-term memory kernel**  
> The core memory engine powering **[Lumielle (星语)](https://github.com/Ido1um/DeepSeek-memory-partner)** (formerly DSMP) — packaged standalone for any Node.js or MCP host.

[中文说明](README.md) · [3.1.3 Release Notes](docs/Rune-3.1.3.md) · [Integration Guide](docs/集成指南.md) · [Troubleshooting](docs/排障.md) · [Changelog](CHANGELOG.md) · [Lumielle (星语)](https://github.com/Ido1um/DeepSeek-memory-partner) · [DSMP-Benchmark](https://github.com/Ido1um/DSMP-Benchmark) · [AGPL-3.0-only](LICENSE)

**Rune** is a structured long-term memory kernel for conversational AI companions. Rather than burying chat logs in an opaque vector store, Rune organizes dialogue into plain-text, inspectable local files (JSONL + Markdown) with explicit timestamps, versioned revision chains, importance decay, controlled nightly reviews, and bounded session handovers.

> **Product vs. Kernel**: **[Lumielle (星语)](https://github.com/Ido1um/DeepSeek-memory-partner)** (`2.3.8`, formerly DSMP) provides the desktop chat UI, 3D Memory StarMap, session bridge, and optional QQ integration; **Rune** (`3.1.3`) is the underlying memory kernel that evolves independently. This repository distributes the sanitized standalone source of Rune 3.1.3.

---

## Design Principles

1. **Append-only event log + live projection**: Long-term facts persist as append-only events (`state/longterm.jsonl`). Corrections append `supersede` versions; invalidations append tombstones. The injected fact card (`profile.md`) is a deterministic, rebuildable projection.
2. **Time-anchored & traceable**: Facts keep the timestamp of when they were spoken (`saidAt`) plus semantic anchors (`dates`, `validUntil`, `birthday`) rather than database write time. Every recall links back to its source window turn (`⟵ window MM-DD turns a–b`).
3. **Host-agnostic & local-first**: The core kernel uses only built-in Node.js modules (`>= 22.13`) with zero external databases or cloud services (`@modelcontextprotocol/sdk` and `zod` are only required if you launch the optional MCP server).

---

## Multi-Layer Memory Layout

| Layer | Local Path | Contents | Consumers |
| --- | --- | --- | --- |
| **Pinned Rules** | `rules.md` | Explicit user constraints and interaction preferences | First block of every injection |
| **Window Ledger** | `window/<sessionId>/turns.jsonl` | Per-turn user text, visible assistant output, and stripped `[[feel]]` thoughts | Rotation handovers, episode segmentation, evidence verification |
| **Raw Logs** | `raw/hot/` · `raw/archive/` | 7-day hot dialogue logs + permanent monthly archives | Keyword search, gap reconciliation, audit |
| **Episodes** | `episodes/<YYYY-MM>.jsonl` | 90-minute topic segments (title, scene, topics, turn range) | Layered retrieval, extraction, source expansion |
| **Long-Term Facts** | `state/longterm.jsonl` | Structured append-only fact events (tier, score, time anchors, revisions, author, evidence) | Fact card projection, routed recall, nightly review |
| **Topic Tree** | `state/topics.jsonl` | Hierarchical topics and semantic slots (identity, preferences, plans, schedule, tasks) | Card grouping, query routing |
| **Live Fact Card** | `profile.md` | Compact projected summary card (default ≤ 1500 chars) | Session opening / `pre-step` injection |
| **Handovers & Monthly** | `digests/` · `state/monthly/` | 7-day rotation handovers and rolling monthly digests (`rolling.md` / `YYYY-MM.md`) | Cross-session and cross-month continuity |

Additional governance queues live under `state/candidates.jsonl`, `state/claims.jsonl`, `state/disputes.jsonl`, and content-addressed `media/`.

---

## What's New in Rune 3.1.3 (since 3.1.0)

Rune 3.1.3 adds 14 kernel modules focused on **real-time projection consistency, self-written memory governance, controlled nightly maintenance, and deterministic time routing**:

- **Formal Kernel Identity (`Rune 3.1.3`) & Portable Paths (`src/local-paths.mjs`)**: Clean separation from the Lumielle product version; removes hardcoded machine paths in favor of environment/host-derived directories.
- **Content-Based Live Projection & Versioning (`src/projection.mjs`, `src/fact-version.mjs`)**: Invalidations, reinstatements, dispute resolutions, and `supersede` corrections rebuild the projected fact card immediately before the next prompt injection.
- **Composite Importance Scoring & Near-Duplicate Dedupe (`src/importance.mjs`, `src/value-dedupe.mjs`)**: Computes `score = 100 × W × R` (Core / Important / General / Fringe) on read; merges near-duplicate self-writes cleanly and keeps expired facts out of default recall unless past context is explicitly requested.
- **Controlled Nightly Review & Writeback (`src/review.mjs`, `src/daily-review.mjs`, `src/nightly-writeback.mjs`, `src/self-mention.mjs`, `src/source-evidence.mjs`)**: Verifies nightly gap-fills, scope narrowing, and rewrites against original speaker evidence with per-evidence-day quotas, idempotent undo quota refunds, and strict protection for future dates, birthdays, and recurring anchors.
- **Dispute Queue & Rolling Monthly Digests (`src/disputes.mjs`, `src/monthly.mjs`)**: Extractor conflicts against self-written facts queue into `state/disputes.jsonl` for resolution rather than silently overwriting; rotation handovers expand cleanly with rolling monthly summaries.
- **Structured Tasks & Deterministic Time Routing (`src/tasks.mjs`, `src/scoring-runner.mjs`)**: Adds dated task tracking (`list / complete / cancel` with TTL and year guards) and forwards caller `now` from `search()` to `routeQuery(q, { now })` for deterministic offline replay.
- **Three-State Memory Policies & Replay Idempotency (`src/policy.mjs`)**: Per-session `off / chat / full` policies plus idempotent `itemId` inbound replay and `turnId` window completion.

See [docs/Rune-3.1.3.md](docs/Rune-3.1.3.md) and [CHANGELOG.md](CHANGELOG.md) for full details.

---

## Benchmarks (DSMP-Benchmark)

Rune is evaluated by the standalone, offline-reproducible four-layer benchmark suite **[DSMP-Benchmark](https://github.com/Ido1um/DSMP-Benchmark)**:

- **L0 Deterministic Kernel**: **87 / 87** assertions pass across 24 story families, 0 hard-gate violations (G1–G4), 0 model calls, byte-identical `freeze.json` across `--jobs 1` and `--jobs 4`.
- **L1 Isolated Host**: **20 / 20** offline sandbox checks passed; 3-entry sanitized trace passed 14/14 checks.
- **L2 Paired Semantic Eval**: `full` arm **24 / 24** vs `none` **8 / 24** (`+16 Memory Lift`, 0 hallucinations on 8 absent queries).
- **L3 30-Day Rotation Compare**: **4 / 4** scheduled rotations and one-shot handovers with 0 duplicates and **−17.8%** steady-state per-turn prompt size.

---

## Quick Start

Requires **Node.js ≥ 22.13.0**.

```bash
git clone https://github.com/Ido1um/DeepSeek-memory-Ido1um.git
cd DeepSeek-memory-Ido1um

# Run the full automated test suite (523 tests, zero external runtime deps)
npm test

# Run the privacy & secret scanner
npm run scan:secrets

# Use the built-in CLI
node scripts/memory-cli.mjs rules init
node scripts/memory-cli.mjs status
node scripts/memory-cli.mjs card
node scripts/memory-cli.mjs recall 生日
```

Override the data directory with `QQ_MEMORY_DIR` or `DSMP_MEMORY_DIR`, or configure `memory.dir`.

### Optional MCP Server & Local Workbench

```bash
npm install                               # Only needed for MCP server
DEEPSEEK_API_KEY=<your-key> npm run mcp   # Optional stdio MCP server
npm run workbench                         # Optional local UI on 127.0.0.1:7351
```

---

## Privacy & License

- **Local-first**: All logs, facts, media, and digests stay in your local directory; zero telemetry.
- **Sanitized public release**: Ships only sanitized source code, synthetic test fixtures, and example templates—verified by `npm run scan:secrets`.
- This source tree is licensed under the [GNU Affero General Public License v3.0 only](LICENSE) (`AGPL-3.0-only`). Published releases retain the license terms included at their respective tags.
- Copyright (c) 2026 Ido1um.
