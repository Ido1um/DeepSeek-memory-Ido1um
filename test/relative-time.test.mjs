// 展示层相对时间补日期 + 一次性相对说法过期（2026-11-07）
//
// 事故背景：卡里出现「好久没玩原神，今晚打算启动看看」——这句是 11-01 说的，
// 到 11-07 还只写「今晚」，读起来就像今晚。两条修法：
//   1) 卡/召回展示时把「今晚」补成「今晚（11-01 晚）」，真源不动；
//   2) 没有有效期、但原文是一次性相对说法且已过去两天的，按旧事处理。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { annotateRelativeTime } from '../src/timeparse.mjs';
import * as lt from '../src/longterm.mjs';

const TZ = 8 * 3600e3;
const at = (s) => Date.parse(`${s}+08:00`);

test('今晚补成带日期的写法', () => {
  const ref = at('2026-11-01T21:59:00');
  assert.equal(annotateRelativeTime('好久没玩原神，今晚打算启动看看', ref), '好久没玩原神，今晚（11-01 晚）打算启动看看');
  assert.equal(annotateRelativeTime('明天见', ref), '明天（11-02）见');
  assert.equal(annotateRelativeTime('大后天交报告', ref), '大后天（11-04）交报告');
});

test('本周三 / 上周三 按周算', () => {
  const ref = at('2026-11-07T12:00:00'); // 周六
  assert.equal(annotateRelativeTime('本周三上课', ref), '本周三（11-04）上课');
  assert.equal(annotateRelativeTime('上周三说的', ref), '上周三（10-28）说的');
  assert.equal(annotateRelativeTime('下周一交', ref), '下周一（11-09）交');
});

test('已经带日期的不重复补', () => {
  const ref = at('2026-11-01T21:59:00');
  assert.equal(annotateRelativeTime('今晚（11-01 晚）打算启动看看', ref), '今晚（11-01 晚）打算启动看看');
  assert.equal(annotateRelativeTime('没有时间词的一句话', ref), '没有时间词的一句话');
});

test('一次性相对说法过去两天 → 旧事；新鲜的不算', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rel-'));
  const now = Date.now();
  lt.appendEvent({
    ev: 'fact', id: 'h-old', value: '好久没玩原神，今晚打算启动看看', topicId: 't-life', slot: 'game',
    tier: 'general', I: 0.5, status: 'active', createdAt: now - 3 * 86400000, lastAt: now - 3 * 86400000,
    saidAt: now - 3 * 86400000
  }, dir);
  lt.appendEvent({
    ev: 'fact', id: 'h-new', value: '今晚打算启动看看', topicId: 't-life', slot: 'game',
    tier: 'general', I: 0.5, status: 'active', createdAt: now - 3600e3, lastAt: now - 3600e3,
    saidAt: now - 3600e3
  }, dir);
  const facts = lt.openIndex(dir).facts();
  const old = facts.find((f) => f.id === 'h-old');
  const fresh = facts.find((f) => f.id === 'h-new');
  assert.equal(old.expired, true);
  assert.equal(old.expiredReason, 'relative-past');
  assert.equal(fresh.expired, false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('有未来日期的计划不按旧事处理', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rel2-'));
  const now = Date.now();
  const future = new Date(now + 5 * 86400000 + TZ).toISOString().slice(0, 10);
  lt.appendEvent({
    ev: 'fact', id: 'h-plan', value: '今晚复习，五天后的考试再说', topicId: 't-study', slot: 'plan',
    tier: 'long', I: 0.6, status: 'active', createdAt: now - 3 * 86400000, lastAt: now - 3 * 86400000,
    saidAt: now - 3 * 86400000, dates: [{ date: future, kind: 'plan', phrase: '今晚' }]
  }, dir);
  const f = lt.openIndex(dir).facts().find((x) => x.id === 'h-plan');
  assert.equal(f.expired, false);
  fs.rmSync(dir, { recursive: true, force: true });
});
