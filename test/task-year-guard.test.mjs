import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTime } from '../src/timeparse.mjs';
import { parseDue } from '../src/due.mjs';
import { classify } from '../src/scoring-runner.mjs';

const NOW = Date.parse('2026-11-05T21:00:00+08:00');

test('不带年的月日：过去不久的按今年算（学期开始日不跳年）', () => {
  const r = parseTime('记一下我这学期的课表，我这学期8月31号开始的第一周', { refMs: NOW });
  assert.equal(r.dates[0].date, '2026-08-31');
  const due = parseDue('这学期8月31号开始的第一周', NOW);
  assert.equal(due.due, '2026-08-31');
  assert.ok(due.dueAt < NOW);
});

test('不带年的月日：过去太久的才算明年（跨年待办仍然对）', () => {
  const r = parseTime('1月5号要交材料', { refMs: NOW });
  assert.equal(r.dates[0].date, '2027-01-05');
  const due = parseDue('1月5号要交材料', NOW);
  assert.equal(due.due, '2027-01-05');
  assert.ok(due.dueAt > NOW);
});

test('「记一下课表」不再被当成待办，也不会把学期开始日当到期日', () => {
  const { candidates: cands } = classify('记一下我这学期的课表，我这学期8月31号开始的第一周，平时不用刻意提醒我[图片]');
  assert.ok(Array.isArray(cands));
  const tasks = cands.filter((c) => c.task);
  assert.equal(tasks.length, 0, '不该生成待办：' + JSON.stringify(tasks));
});

test('真正的待办仍会生成，且日期在半年内', (t) => {
  t.mock.method(Date, 'now', () => NOW);
  const { candidates: cands } = classify('记住我下下个星期一要交物理实验报告');
  const task = cands.find((c) => c.task);
  assert.ok(task, '应该生成待办');
  assert.equal(task.due, '2026-11-16');
});

test('半年以外的日期不生成待办', (t) => {
  t.mock.method(Date, 'now', () => NOW);
  const { candidates: cands } = classify('记住我明年12月31号要交毕业论文');
  assert.equal(cands.filter((c) => c.task).length, 0);
});
