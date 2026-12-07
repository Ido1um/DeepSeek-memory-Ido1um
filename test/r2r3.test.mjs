// 3.1.2 R2/R3：模型候选合流进 entry 通道 + v10 配置改名/属性停写
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as lt from '../src/longterm.mjs';
import * as topics from '../src/topics.mjs';
import * as ep from '../src/extract-episode.mjs';
import * as v10 from '../src/v10.mjs';
import * as scoring from '../src/scoring-runner.mjs';

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'mem-r2r3-'));
}

function seed(dir) {
  topics.writeTopics(dir, topics.DEFAULT_TOPICS);
}

test('R2：候选人合流成事实，带 topicId/slot', () => {
  const dir = tmpDir();
  seed(dir);
  const out = ep.mergeCandidates(dir, [
    {
      topic: 'user:birthday',
      value: '1999年6月18日',
      quote: '我1999年6月18日生的',
      kind: 'fact',
      about: 'user',
      source: { speaker: 'user' },
      confidence: 0.9,
      saidAt: Date.parse('2026-11-01T10:00:00+08:00'),
      promptVersion: 'a2'
    }
  ], { write: true, day: '2026-11-05' });
  assert.equal(out.written, 1);
  const facts = lt.materialize(lt.readEvents(dir).rows, lt.readInvalidated(dir));
  const hit = facts.find((f) => f.value === '1999年6月18日');
  assert.ok(hit);
  assert.equal(hit.slot, 'birthday');
  assert.ok(hit.topicId);
  assert.equal(hit.source?.model, 'extract');
});

test('R2：同值重复跳过，单值槽位新值 supersede 旧值', () => {
  const dir = tmpDir();
  seed(dir);
  let at = Date.now();
  const cand = (value) => [{ topic: 'user:nickname', value, quote: `叫我${value}`, kind: 'fact', about: 'user', confidence: 0.9, source: { speaker: 'user' }, saidAt: at++ }];
  ep.mergeCandidates(dir, cand('小助手'), { write: true, day: 'd1' });
  const dup = ep.mergeCandidates(dir, cand('小助手'), { write: true, day: 'd2' });
  assert.equal(dup.skippedDup, 1);
  const upd = ep.mergeCandidates(dir, cand('小助手大人'), { write: true, day: 'd3' });
  assert.equal(upd.updated, 1);
  const facts = lt.materialize(lt.readEvents(dir).rows, lt.readInvalidated(dir));
  const active = facts.filter((f) => f.slot === 'nickname' && (!f.status || f.status === 'active'));
  assert.equal(active.length, 1);
  assert.equal(active[0].value, '小助手大人');
});

test('R2：write=false 只预览不落盘', () => {
  const dir = tmpDir();
  seed(dir);
  const before = lt.readEvents(dir).rows.length;
  const out = ep.mergeCandidates(dir, [
    { topic: 'user:note', value: '测试', quote: '测试这句话', kind: 'note', about: 'user', confidence: 0.7, source: { speaker: 'user' }, saidAt: Date.now() }
  ], { write: false });
  assert.equal(out.written, 1);
  assert.equal(lt.readEvents(dir).rows.length, before);
});

test('R3：loadV10 优先读 activation.json，回落 v10.json', () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'v10.json'), JSON.stringify({ enabled: true, emit: false, salienceFloor: 30 }));
  let cfg = v10.loadV10(dir);
  assert.equal(cfg.enabled, true);
  assert.equal(cfg.salienceFloor, 30);
  fs.writeFileSync(path.join(dir, 'activation.json'), JSON.stringify({ enabled: true, salienceFloor: 55 }));
  cfg = v10.loadV10(dir);
  assert.equal(cfg.salienceFloor, 55);
  assert.equal(v10.activationPath(dir), path.join(dir, 'activation.json'));
});

test('R3：规则写库不再派生 emo/rel/scene/fragments', () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'activation.json'), JSON.stringify({ enabled: true }));
  const res = scoring.recordInbound({
    key: 'private:1',
    text: '我最喜欢喝手冲拿铁，今天特别开心',
    ts: Date.now(),
    scoring: { mode: 'write', writeGate: false, converge: false },
    dir
  });
  assert.ok(Array.isArray(res.added));
  const rows = lt.readEvents(dir).rows.filter((r) => r.ev === 'fact');
  assert.ok(rows.length >= 1);
  for (const r of rows) {
    assert.equal(r.emo, undefined);
    assert.equal(r.rel, undefined);
    assert.equal(r.scene, undefined);
    assert.equal(r.fragments, undefined);
  }
});
