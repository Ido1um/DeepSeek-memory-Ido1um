import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as lt from '../src/longterm.mjs';
import { listTasks, finishTask, tasksText, taskSummaryLine } from '../src/tasks.mjs';

const NOW = Date.parse('2026-11-05T21:00:00+08:00');

function tmpDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasks-'));
  fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
  return dir;
}

function addTask(dir, over = {}) {
  const id = over.id || 'h-task-1';
  lt.appendEvent({
    ev: 'fact',
    id,
    sig: `user:task:${id}`,
    key: 'private:10001',
    about: 'user',
    pattern: 'task',
    label: '待办',
    value: over.value || '下周一交物理实验报告',
    text: over.value || '下周一交物理实验报告',
    class: 'task',
    tier: 'general',
    I: 0.8,
    task: true,
    due: over.due || '2026-11-16',
    dueAt: over.dueAt || Date.parse('2026-11-16T09:00:00+08:00'),
    duePhrase: over.duePhrase || '下下个星期一',
    saidAt: NOW - 86400e3,
    createdAt: NOW - 86400e3
  }, dir);
}

test('listTasks：按到期日排序，带「还有几天 / 已过期」', () => {
  const dir = tmpDir();
  addTask(dir, { id: 'h-late', due: '2026-11-20', dueAt: Date.parse('2026-11-20T09:00:00+08:00') });
  addTask(dir, { id: 'h-soon', due: '2026-11-09', dueAt: Date.parse('2026-11-09T09:00:00+08:00') });
  addTask(dir, { id: 'h-over', due: '2026-11-04', dueAt: Date.parse('2026-11-04T09:00:00+08:00') });
  const r = listTasks(dir, { now: NOW });
  assert.deepEqual(r.items.map((t) => t.id), ['h-over', 'h-soon', 'h-late']);
  assert.equal(r.items[0].overdue, true);
  assert.ok(taskSummaryLine(r.items[1], NOW).includes('还有 4 天'));
  assert.ok(tasksText(r, { now: NOW }).includes('待办'));
});

test('finishTask：done 后从列表消失，事件流留下 taskStatus', () => {
  const dir = tmpDir();
  addTask(dir, { id: 'h-done', due: '2026-11-09', dueAt: Date.parse('2026-11-09T09:00:00+08:00') });
  const r = finishTask(dir, 'h-done', { status: 'done', by: 'self' });
  assert.equal(r.ok, true);
  assert.equal(r.action, 'done');
  assert.equal(listTasks(dir, { now: NOW }).items.length, 0);
  const last = lt.readEvents(dir).rows.filter((e) => e.ev === 'update' && e.id === 'h-done').pop();
  assert.equal(last.taskStatus, 'done');
  assert.equal(last.task, false);
  assert.equal(last.doneBy, 'self');
});

test('finishTask：cancel 与重复操作', () => {
  const dir = tmpDir();
  addTask(dir, { id: 'h-x', due: '2026-11-09', dueAt: Date.parse('2026-11-09T09:00:00+08:00') });
  assert.equal(finishTask(dir, 'h-x', { status: 'cancelled' }).action, 'cancelled');
  assert.equal(finishTask(dir, 'h-x', { status: 'done' }).action, 'noop');
  assert.equal(finishTask(dir, 'h-none', { status: 'done' }).code, 'not-found');
  assert.equal(finishTask(dir, 'h-x', { status: 'weird' }).code, 'bad-status');
});

test('listTasks：非待办（没有 dueAt）不进列表', () => {
  const dir = tmpDir();
  addTask(dir);
  lt.appendEvent({ ev: 'fact', id: 'h-note', sig: 'user:note:x', about: 'user', value: '普通备注', class: 'note', tier: 'general', I: 0.5 }, dir);
  const r = listTasks(dir, { now: NOW });
  assert.deepEqual(r.items.map((t) => t.id), ['h-task-1']);
});
