// 3.1.2 R1：规则抽取收敛（memory.scoring.converge）
//
// 收敛后的规则只留「当天就要能用」的即时硬事实（生日/名字/称呼/住处/工作/技能/宠物）
// 与「记住…」/待办；爱好、器材、偏好、事件、里程碑交给情境抽取，避免 2.1 规则与
// entry 抽取各写一份。converge=false 时行为必须与之前完全一致。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { classify, recordInbound } from '../src/scoring-runner.mjs';
import * as lt from '../src/longterm.mjs';

function tmpDir(tag = 'rules-converge-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), tag));
}

function readLog(dir) {
  const file = path.join(dir, 'logs', 'scoring.log');
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

test('classify 带英文 patternKey（收敛用），中文 pattern 保留作展示', () => {
  const b = classify('我生日是1999年6月18日').candidates[0];
  assert.equal(b.patternKey, 'birthday');
  assert.equal(b.pattern, '生日');

  const pref = classify('我喜欢摄影').candidates[0];
  assert.equal(pref.patternKey, 'pref');
});

test('converge=true：偏好被挡下，不写事实，日志记 convergeDropped', () => {
  const dir = tmpDir();
  const ts = Date.parse('2026-11-06T10:00:00+08:00');
  const r = recordInbound({
    key: 'private:1',
    text: '我喜欢摄影',
    ts,
    scoring: { mode: 'write', converge: true },
    dir
  });
  assert.equal(r.added.length, 0, '收敛后偏好不该进事实库');
  const rows = lt.readEvents(dir).rows.filter((x) => x.ev === 'fact');
  assert.equal(rows.length, 0);
  const log = readLog(dir).at(-1);
  assert.equal(log.convergeDropped, 1);
  assert.deepEqual(log.converged, ['pref']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('converge=true：生日 / 宠物 / 「记住…」照常写入', () => {
  const dir = tmpDir();
  const ts = Date.parse('2026-11-06T10:05:00+08:00');
  const cases = [
    ['我生日是1999年6月18日', '生日'],
    ['我养了一只猫叫团子', '宠物'],
    ['记住下下周一要交物理实验报告', 'note']
  ];
  for (const [text, expectPattern] of cases) {
    const r = recordInbound({ key: 'private:1', text, ts, scoring: { mode: 'write', converge: true }, dir });
    assert.equal(r.added.length, 1, `${text} 应写入 1 条`);
    assert.equal(r.added[0].pattern, expectPattern);
  }
  const tasks = lt.readEvents(dir).rows.filter((x) => x.ev === 'fact' && x.task === true);
  assert.equal(tasks.length, 1, '「记住…」的待办不能被收敛掉');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('converge=false：同样的偏好照旧写入（回滚开关有效）', () => {
  const dir = tmpDir();
  const ts = Date.parse('2026-11-06T10:10:00+08:00');
  const r = recordInbound({
    key: 'private:1',
    text: '我喜欢摄影',
    ts,
    scoring: { mode: 'write' },
    dir
  });
  assert.equal(r.added.length, 1, '未开收敛时保持原行为');
  assert.equal(r.added[0].class, 'pref');
  const log = readLog(dir).at(-1);
  assert.equal(log.convergeDropped, undefined);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('converge=true：全被挡时 added=0 但 mentioned 也应为 0（不产生提及）', () => {
  const dir = tmpDir();
  const ts = Date.parse('2026-11-06T10:15:00+08:00');
  const r = recordInbound({
    key: 'private:1',
    text: '我平时喜欢打游戏',
    ts,
    scoring: { mode: 'write', converge: true },
    dir
  });
  assert.equal(r.added.length, 0);
  assert.equal(r.mentioned.length, 0);
  fs.rmSync(dir, { recursive: true, force: true });
});
