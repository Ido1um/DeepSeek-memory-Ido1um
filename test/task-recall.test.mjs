import test from 'node:test';
import assert from 'node:assert/strict';
import { routeQuery, taskWindow } from '../src/route.mjs';
import { search } from '../src/scoring-runner.mjs';
import { dueText, rowLine, emptyRecallText, diagnoseRecall } from '../src/recall-format.mjs';
import { factOf } from '../src/extract-episode.mjs';

const NOW = Date.parse('2026-11-05T21:00:00+08:00');
const DAY = 86400000;

function fact(over = {}) {
  return {
    id: over.id || 'h-task-1',
    ev: 'fact',
    status: 'active',
    tier: 'general',
    value: over.value || '交物理实验报告',
    text: over.value || '交物理实验报告',
    label: '事件',
    about: 'user',
    slot: 'event',
    topicId: 't-study',
    lastAt: NOW,
    at: NOW,
    saidAt: NOW,
    I: 0.6,
    s: 3,
    hits: 1,
    ...over
  };
}

test('routeQuery：待办问法命中 task，并给时间窗', () => {
  const r = routeQuery('我下周要交什么', { now: NOW });
  assert.equal(r.task.on, true);
  assert.equal(r.task.label, '下周');
  const monday = Date.parse('2026-11-09T00:00:00+08:00');
  assert.equal(r.task.from, monday);
  assert.equal(r.task.to, monday + 6 * DAY + DAY - 1);

  const recent = routeQuery('最近有什么事要做', { now: NOW });
  assert.equal(recent.task.on, true);
  assert.equal(recent.task.label, '最近');

  assert.equal(routeQuery('用户什么时候过生日', { now: NOW }).task.on, false);
});

test('taskWindow：这周 / 这个月 / 默认两周', () => {
  const week = taskWindow('这周有啥安排', { now: NOW });
  assert.equal(week.label, '这周');
  assert.equal(new Date(week.from + 8 * 3600e3).toISOString().slice(0, 10), '2026-11-02');
  const month = taskWindow('这个月要做什么', { now: NOW });
  assert.equal(new Date(month.from + 8 * 3600e3).toISOString().slice(0, 10), '2026-11-01');
  const def = taskWindow('有什么待办', { now: NOW });
  assert.equal(def.label, '未来两周');
});

test('search：任务模式按到期日升序，只取带日期的待办', () => {
  const facts = [
    fact({ id: 'h-a', value: '下周一交物理实验报告', task: true, due: '2026-11-09', dueAt: Date.parse('2026-11-09T23:00:00+08:00') }),
    fact({ id: 'h-b', value: '下周要交英语作文', task: true, due: '2026-11-11', dueAt: Date.parse('2026-11-11T20:00:00+08:00') }),
    fact({ id: 'h-c', value: '最近在调试桥接工具', task: false }),
    fact({ id: 'h-d', value: '很久以前交过的报告', task: true, due: '2026-09-01', dueAt: Date.parse('2026-09-01T12:00:00+08:00') })
  ];
  const rows = search({ query: '我下周要交什么', match: 'smart', facts, limit: 5, now: NOW });
  assert.deepEqual(rows.map((r) => r.id), ['h-a', 'h-b']);
  assert.equal(rows[0].due, '2026-11-09');
  assert.ok(rows[0].dueAt > 0);
});

test('search：任务问法不再被「最近」带偏', () => {
  const facts = [
    fact({ id: 'h-noisy', value: '用户常亲自调试记忆与桥接工具；现方案保留最近 7 天滚动窗口', task: false }),
    fact({ id: 'h-task', value: '下周一交物理实验报告', task: true, dueAt: Date.parse('2026-11-09T23:00:00+08:00') })
  ];
  const rows = search({ query: '最近有什么事要做', match: 'smart', facts, limit: 5 });
  assert.deepEqual(rows.map((r) => r.id), ['h-task']);
});

test('search：普通问法里填充词（最近/什么）不算命中', () => {
  const facts = [fact({ id: 'h-noisy', value: '保留最近 7 天滚动窗口' })];
  const rows = search({ query: '最近有什么', match: 'smart', facts, limit: 5 });
  assert.equal(rows.length, 0);
});

test('dueText / rowLine：行里带到期日', () => {
  const f = { ...fact({ value: '交物理实验报告', task: true, dueAt: Date.parse('2026-11-09T23:00:00+08:00') }), score: 80 };
  assert.equal(dueText(f, NOW), '（11-09 到期 · 还有 4 天）');
  const overdue = { ...f, dueAt: Date.parse('2026-11-04T12:00:00+08:00') };
  assert.equal(dueText(overdue, NOW), '（11-04 已过期 1 天）');
  const line = rowLine(f, { now: NOW });
  assert.ok(line.includes('11-09 到期'));
});

test('emptyRecallText：待办问法的空结果说「没有带日期的待办」', () => {
  const diag = diagnoseRecall({ query: '有什么待办', facts: [fact()], now: NOW });
  const text = emptyRecallText({ query: '有什么待办', diag });
  assert.ok(text.includes('带日期的待办'));
  assert.ok(text.includes('具体日期'));
});

test('factOf：episode 抽取把「要交 + 日期」写成待办', () => {
  const episode = {
    id: 'ep-2026-11-04-x-1',
    atFrom: '2026-11-04T06:30:00.000Z',
    atTo: '2026-11-04T06:40:00.000Z'
  };
  const entry = {
    topicId: 't-study',
    slot: 'event',
    value: '下下个星期一要交物理实验报告',
    quote: '记住我下下个星期一要交物理实验报告',
    kind: 'event',
    confidence: 0.9,
    turnAt: Date.parse('2026-11-04T14:33:00+08:00')
  };
  const f = factOf(entry, { episode });
  assert.equal(f.task, true);
  assert.equal(f.due, '2026-11-16');
  assert.ok(f.dueAt > 0);
  assert.ok(f.duePhrase.includes('下下个星期一'));
});
