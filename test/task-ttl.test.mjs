import test from 'node:test';
import assert from 'node:assert/strict';

import { SCORING_DEFAULTS, tierAfter, expireReasonOf } from '../src/score.mjs';

const DAY = 86400000;
const NOW = Date.parse('2026-11-07T12:00:00+08:00');

function taskFact(overrides = {}) {
  return {
    id: 'h-task-1',
    sig: 'sig-task',
    tier: 'temp',
    task: true,
    due: '2026-11-09',
    dueAt: Date.parse('2026-11-09T23:59:00+08:00'),
    score: 25,
    I: 0.6,
    s: 3,
    since: NOW - 8 * DAY,
    lastAt: NOW - 8 * DAY,
    ...overrides
  };
}

test('未到期的待办不会因为久未提及被 temp TTL 判死', () => {
  const fact = taskFact();
  assert.equal(tierAfter(fact, NOW, SCORING_DEFAULTS), 'temp');
  assert.notEqual(tierAfter(fact, NOW, SCORING_DEFAULTS), 'expired');
});

test('未到期的待办即使掉到临时档也不被降成过期', () => {
  const fact = taskFact({ tier: 'general', score: 10, lastAt: NOW - 30 * DAY, since: NOW - 30 * DAY });
  assert.equal(tierAfter(fact, NOW, SCORING_DEFAULTS), 'general');
});

test('到了截止日 + taskTtlDays 之后才过期，理由是 task-overdue', () => {
  const fact = taskFact({
    dueAt: Date.parse('2026-10-20T00:00:00+08:00'),
    lastAt: NOW - 20 * DAY,
    since: NOW - 20 * DAY
  });
  assert.equal(tierAfter(fact, NOW, SCORING_DEFAULTS), 'expired');
  assert.equal(expireReasonOf(fact, NOW, SCORING_DEFAULTS), 'task-overdue');
});

test('普通临时事实仍然按 tempTtlDays 过期，理由是 temp-ttl', () => {
  const fact = { id: 'h-x', tier: 'temp', class: 'note', score: 5, s: 2, lastAt: NOW - 10 * DAY, since: NOW - 10 * DAY };
  assert.equal(tierAfter(fact, NOW, SCORING_DEFAULTS), 'expired');
  assert.equal(expireReasonOf(fact, NOW, SCORING_DEFAULTS), 'temp-ttl');
});

test('事件按 eventTtlDays 过期，理由是 event-ttl', () => {
  const fact = {
    id: 'h-e',
    tier: 'general',
    class: 'event',
    ttlDays: 3,
    score: 60,
    s: 14,
    lastAt: NOW - 5 * DAY,
    since: NOW - 5 * DAY
  };
  assert.equal(tierAfter(fact, NOW, SCORING_DEFAULTS), 'expired');
  assert.equal(expireReasonOf(fact, NOW, SCORING_DEFAULTS), 'event-ttl');
});

test('真实回归：10-30 降 temp 的 11-09 待办，在 11-07 仍然是 active 档位', () => {
  const fact = taskFact({
    tier: 'temp',
    lastAt: Date.parse('2026-10-30T20:00:00+08:00'),
    since: Date.parse('2026-10-29T20:00:00+08:00')
  });
  const next = tierAfter(fact, NOW, SCORING_DEFAULTS);
  assert.notEqual(next, 'expired');
});
