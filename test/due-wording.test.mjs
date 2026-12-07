// 到期口径：同一个 dueAt，召回与待办工具必须用同一套「日历日」说法。
// 真实 bug（2026-11-07）：11-09 09:00 到期，22:33 问「最近有什么事要做」，
// 召回按 24 小时 round 算成「明天」，待办工具按 ceil 算成「还有 2 天」；
// 实际是「后天」。
import test from 'node:test';
import assert from 'node:assert/strict';

import { dueText } from '../src/recall-format.mjs';
import { taskSummaryLine, listTasks } from '../src/tasks.mjs';
import { calendarDaysUntil, dueWording } from '../src/timeparse.mjs';

const t = (s) => new Date(s).getTime();
const NOW = t('2026-11-07T22:30:00+08:00');

const fact = (dueIso) => {
  const dueAt = t(dueIso);
  const due = new Date(dueAt + 8 * 3600e3).toISOString().slice(5, 10);
  return { id: 'h-test-due', value: '记住我下下个星期一要交物理实验报告', task: true, due, dueAt };
};

test('日历日：11-07 晚上看 11-09 = 后天，不是明天', () => {
  const f = fact('2026-11-09T09:00:00+08:00');
  assert.equal(calendarDaysUntil(f.dueAt, NOW), 2);
  assert.equal(dueWording(2), '后天');
  assert.equal(dueText(f, NOW), '（11-09 到期 · 后天）');
  assert.doesNotMatch(dueText(f, NOW), /明天/);
  assert.match(taskSummaryLine(f, NOW), /11-09 到期 · 后天/);
});

test('日历日：明天 / 今天 / 已过期', () => {
  assert.equal(dueText(fact('2026-11-08T09:00:00+08:00'), NOW), '（11-08 到期 · 明天）');
  assert.equal(dueText(fact('2026-11-07T23:00:00+08:00'), NOW), '（11-07 到期 · 今天）');
  assert.equal(dueText(fact('2026-11-06T09:00:00+08:00'), NOW), '（11-06 已过期 1 天）');
  assert.equal(dueWording(5), '还有 5 天');
});

test('跨零点不跳档：23:59 说「明天」仍是明天', () => {
  const late = t('2026-11-07T23:59:00+08:00');
  assert.equal(calendarDaysUntil(t('2026-11-08T00:01:00+08:00'), late), 1);
  assert.equal(calendarDaysUntil(t('2026-11-08T23:59:00+08:00'), late), 1);
});

test('listTasks 的 days 与召回同源（日历日）', () => {
  const dir = process.env.DUE_TEST_DIR;
  if (!dir) return; // 只做纯函数断言时不需要真实数据目录
  const items = listTasks(dir, { now: NOW, limit: 5 }).items;
  for (const it of items) assert.equal(it.days, calendarDaysUntil(it.dueAt, NOW));
});
