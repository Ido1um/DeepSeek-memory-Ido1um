// 自述提及（self-mention）：她自己说出的话里主动回想起/补充了某条事实。
//
// 与入站提及（review.assessMention）的关键差别：**只修「最近」，不加「重要性」**。
// 事实卡每轮会注入若干条事实，她复述卡上的内容属于常态；如果按 applyMention 记分
// （hits+1、s 拉长），就会变成「注入 → 复述 → 加分 → 更常注入」的自增强环路。
// 因此这里写出的 mention 事件一律沿用事实当前的 hits/s/supportDays/I，只推进
// lastAt / lastMentionAt（另记 lastSelfMentionAt，见 longterm.mjs）。
//
// 三种输出：
//   shadow（默认）—— 只写 state/self-mention-shadow.jsonl，不动长期库；
//   write        —— 判定为 supported 才追加 mention 事件（recency-only）；
//   off          —— 只看不记。
import fs from 'node:fs';
import path from 'node:path';

export const SELF_MENTION_DEFAULTS = Object.freeze({
  enabled: true,
  mode: 'shadow',
  dailyCapPerFact: 2,
  maxPerDay: 40,
  minGapMinutes: 60,
  skipIfInjectedSameTurn: true,
  minPhraseChars: 2,
  maxPhraseDf: 2,
  maxCandidates: 6
});

const STOP_PHRASES = new Set(['用户', '我们', '他们', '这个', '那个', '一个', '就是', '不是', '可以', '已经',
  '还是', '这样', '那样', '现在', '今天', '昨天', '明天', '时候', '东西', '事情', '问题', '因为', '所以',
  '但是', '如果', '然后', '自己', '记得', '答应', '喜欢', '觉得', '知道', '希望', '应该', '需要', '一下',
  '一点', '有点', '没有', '什么', '怎么']);

export function normalizeSelfMention(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const mode = src.mode === 'write' ? 'write' : src.mode === 'off' ? 'off' : 'shadow';
  const num = (value, fallback, min, max) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  };
  return {
    ...SELF_MENTION_DEFAULTS,
    ...src,
    enabled: src.enabled !== false,
    mode,
    dailyCapPerFact: num(src.dailyCapPerFact, SELF_MENTION_DEFAULTS.dailyCapPerFact, 0, 20),
    maxPerDay: num(src.maxPerDay, SELF_MENTION_DEFAULTS.maxPerDay, 0, 500),
    minGapMinutes: num(src.minGapMinutes, SELF_MENTION_DEFAULTS.minGapMinutes, 0, 1440),
    skipIfInjectedSameTurn: src.skipIfInjectedSameTurn !== false,
    minPhraseChars: num(src.minPhraseChars, SELF_MENTION_DEFAULTS.minPhraseChars, 2, 8),
    maxPhraseDf: num(src.maxPhraseDf, SELF_MENTION_DEFAULTS.maxPhraseDf, 1, 20),
    maxCandidates: num(src.maxCandidates, SELF_MENTION_DEFAULTS.maxCandidates, 1, 20)
  };
}

export function normalizeText(text) {
  return String(text || '').toLowerCase().replace(/[\s，。！？；、,.!?;:：""''（）()【】\[\]·—\-/]+/g, '');
}

/** 一条事实的 value 切成候选短语：短串整体保留，长串再切成 2/3/4 字片段。 */
export function phrasesOf(value) {
  const segs = String(value || '').split(/[\s，。！？；、,.!?;:：""''（）()【】\[\]·—\-/]+/).filter(Boolean);
  const out = new Set();
  for (const seg of segs) {
    const cjk = seg.replace(/[^\u4e00-\u9fa5a-z0-9]/gi, '');
    if (cjk.length < 2) continue;
    if (cjk.length <= 8) { out.add(cjk); continue; }
    for (let i = 0; i + 2 <= cjk.length; i++) {
      for (const len of [4, 3, 2]) if (i + len <= cjk.length) out.add(cjk.slice(i, i + len));
    }
  }
  return [...out].filter((p) => p.length >= 2 && !STOP_PHRASES.has(p));
}

/** 建索引：每条事实的短语 + 短语在事实集里的文档频率。 */
export function buildIndex(facts = []) {
  const byFact = new Map();
  const df = new Map();
  for (const fact of facts) {
    if (!fact || !fact.id) continue;
    const phrases = phrasesOf(fact.value);
    byFact.set(fact.id, { fact, phrases });
    for (const p of new Set(phrases)) df.set(p, (df.get(p) || 0) + 1);
  }
  return { byFact, df, facts };
}

/**
 * 召回：她这句话里出现了哪些事实的「稀有短语」。
 * 只看 value（不看 text），避免长注释里的泛词把整库拉进来。
 */
export function recall(text, index, cfg = SELF_MENTION_DEFAULTS) {
  const c = normalizeSelfMention(cfg);
  const t = String(text || '');
  if (!t) return [];
  const hits = [];
  for (const { fact, phrases } of index.byFact.values()) {
    if (fact.status && fact.status !== 'active') continue;
    const distinct = phrases.filter((p) => p.length >= c.minPhraseChars && (index.df.get(p) || 0) <= c.maxPhraseDf);
    if (!distinct.length) continue;
    const matched = distinct.filter((p) => t.includes(p));
    if (!matched.length) continue;
    hits.push({ factId: fact.id, fact, hitPhrases: matched.slice(0, 6), score: matched.reduce((s, p) => s + p.length, 0) });
  }
  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, c.maxCandidates);
}

/** 复述判据：她这句话几乎就是把事实 value 念了一遍 → 视为卡片复述，不计。 */
export function isEcho(text, value) {
  const t = normalizeText(text);
  const v = normalizeText(value);
  if (!t || !v) return false;
  if (v.length >= 4 && t.includes(v)) return true;
  if (v.length < 4) return false;
  const grams = new Set();
  for (let i = 0; i + 2 <= v.length; i++) grams.add(v.slice(i, i + 2));
  if (!grams.size) return false;
  let hit = 0;
  for (const g of grams) if (t.includes(g)) hit++;
  return hit / grams.size >= 0.75;
}

// 与 self-write.mjs 的 dayKey 口径一致：按北京时间自然日切分（UTC+8 平移后取日期）。
const dayKey = (ts) => new Date((Number(ts) || 0) + 8 * 3600000).toISOString().slice(0, 10);

/**
 * 配额：基于事件流里已有的 self mention（ev.self / by:'self-mention' / source.kind=backfill*）
 * 判断这条事实今天还能不能再记一次。
 */
export function quotaOf(events = [], { factId, at = Date.now(), cfg = SELF_MENTION_DEFAULTS } = {}) {
  const c = normalizeSelfMention(cfg);
  const today = dayKey(at);
  const selfRows = events.filter((ev) => ev && ev.ev === 'mention'
    && (ev.self === true || ev.by === 'self-mention' || String(ev.source?.kind || '').startsWith('backfill')));
  const todayRows = selfRows.filter((ev) => dayKey(Number(ev.at) || 0) === today);
  const factRows = selfRows.filter((ev) => ev.id === factId);
  const todayFact = factRows.filter((ev) => dayKey(Number(ev.at) || 0) === today).length;
  const lastAt = factRows.reduce((m, ev) => Math.max(m, Number(ev.at) || 0), 0);
  if (c.dailyCapPerFact > 0 && todayFact >= c.dailyCapPerFact) {
    return { allowed: false, reason: 'daily-cap-per-fact', todayFact, todayTotal: todayRows.length, lastAt };
  }
  if (c.maxPerDay > 0 && todayRows.length >= c.maxPerDay) {
    return { allowed: false, reason: 'daily-cap-total', todayFact, todayTotal: todayRows.length, lastAt };
  }
  if (c.minGapMinutes > 0 && lastAt && at - lastAt < c.minGapMinutes * 60000) {
    return { allowed: false, reason: 'min-gap', todayFact, todayTotal: todayRows.length, lastAt };
  }
  return { allowed: true, reason: 'ok', todayFact, todayTotal: todayRows.length, lastAt };
}

/** 写一行影子诊断（不动长期库）。 */
export function appendShadow(dir, row) {
  const file = path.join(dir, 'state', 'self-mention-shadow.jsonl');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `${JSON.stringify(row)}\n`, 'utf8');
  return file;
}

/**
 * 现场识别一句话里的自述提及。
 * 返回 { candidates, recorded, skipped, mode }；只写影子诊断，或在 write 模式下
 * 判定为 supported 时追加 recency-only 的 mention 事件（appendEvent 由调用方注入）。
 */
export async function noteSelfMention({
  dir, key = '', text = '', at = Date.now(), sessionId = '', cfg = SELF_MENTION_DEFAULTS,
  facts = [], events = [], injectedIds = [], verdicts = null, appendEvent = null
} = {}) {
  const c = normalizeSelfMention(cfg);
  if (!c.enabled || c.mode === 'off') return { mode: c.mode, candidates: [], recorded: [], skipped: [{ reason: 'disabled' }] };
  if (!dir) return { mode: c.mode, candidates: [], recorded: [], skipped: [{ reason: 'no-dir' }] };

  const index = buildIndex(facts);
  const injected = new Set((injectedIds || []).map(String));
  const recalled = recall(text, index, c);
  const candidates = [];
  const skipped = [];
  const sourceId = `self:${String(sessionId || '').slice(8, 16) || 'unknown'}:${at}`;
  for (const hit of recalled) {
    const fact = hit.fact;
    if (injected.has(fact.id) && c.skipIfInjectedSameTurn) { skipped.push({ factId: fact.id, reason: 'injected-same-turn' }); continue; }
    if (isEcho(text, fact.value)) { skipped.push({ factId: fact.id, reason: 'echo' }); continue; }
    const quota = quotaOf(events, { factId: fact.id, at, cfg: c });
    if (!quota.allowed) { skipped.push({ factId: fact.id, reason: quota.reason }); continue; }
    candidates.push({
      factId: fact.id, value: fact.value, fact, hitPhrases: hit.hitPhrases, score: hit.score,
      sourceId, at, key, sessionId, verdict: verdicts?.[fact.id] || 'candidate'
    });
  }

  const recorded = [];
  if (c.mode === 'write' && typeof appendEvent === 'function') {
    for (const cand of candidates) {
      if (cand.verdict !== 'supported') continue;
      const fact = cand.fact || {};
      appendEvent({
        ev: 'mention', id: cand.factId, at, key, self: true, by: 'self-mention',
        hits: fact.hits, s: fact.s, I: fact.I,
        text: String(text).slice(0, 120), quote: String(text).slice(0, 200),
        source: { id: cand.sourceId, side: 'assistant', kind: 'self-mention' }
      });
      recorded.push(cand.factId);
    }
  }
  appendShadow(dir, {
    at, key, sessionId, mode: c.mode, textChars: String(text).length,
    candidates: candidates.map((x) => ({ factId: x.factId, hitPhrases: x.hitPhrases, verdict: x.verdict })),
    recorded, skipped
  });
  return { mode: c.mode, candidates, recorded, skipped };
}
