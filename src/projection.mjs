// 事实卡投影（v2.3.3）：把长期库投影成 profile.md 的卡面文本。
//
// 为什么单独成模块：引擎日终、面板作废/导入后即时重建、导入器 apply 都需要同一套
// 「长期库 → 卡面」逻辑。以前这段只在 engine.buildProjectedCard 里，导入/作废后
// 只能等下一次日终，导致「作废了但下一次注入仍带旧值」（S1）。
//
// 本模块只做纯文件投影，不碰 store 状态（注入标记由调用方/renderProfileCard 负责）。
import * as card from './card.mjs';
import * as cardTree from './card-tree.mjs';
import * as topicsMod from './topics.mjs';
import { openIndex } from './longterm.mjs';
import fs from 'node:fs';
import path from 'node:path';

/**
 * 从长期库生成卡面文本（不写文件）。
 * @param {string} dir 记忆目录
 * @param {object} profileCfg memory.profile 配置
 * @param {object} timeCfg memory.time 配置
 * @param {number} _now 保留参数（卡面当前不依赖时间，调用方语义一致）
 * @returns {{text:string, facts:number, mode:'tree'|'flat', dropped?:Array}|null}
 */
export function buildProjectedCard(dir, profileCfg = {}, timeCfg = {}, _now = Date.now()) {
  if (profileCfg?.enabled === false) return null;
  let facts = [];
  try {
    facts = openIndex(dir).facts();
  } catch {
    facts = [];
  }
  if (!facts.length) return null;
  // 有主题表就按主题树投影（一个主题一行、槽位缩进），没有就走扁平投影。
  if (profileCfg?.tree !== false) {
    try {
      const topics = topicsMod.readTopics(dir);
      if (topics.length) {
        // 卡面预算不超过注入预算（默认 1500），否则注入时还要二次裁剪、容易把子主题拦腰截断
        const treeCfg = {
          ...profileCfg,
          maxChars: Math.min(Number(profileCfg?.maxChars) || 1500, 1500),
          timeEnabled: timeCfg?.enabled !== false,
        };
        const tree = cardTree.buildTreeCard(facts, treeCfg, topics);
        if (tree.text) return { ...tree, facts: facts.length, mode: 'tree' };
      }
    } catch {
      /* 主题表坏了不影响出卡：回退扁平投影 */
    }
  }
  const built = card.buildCard(facts, profileCfg);
  return { ...built, facts: facts.length, mode: 'flat' };
}

/**
 * 生成并写入 profile.md（写前备份由 card.writeCard 负责）。
 * @returns {{chars:number, facts:number, mode:string, backup?:string}|null}
 */
export function writeProjectedCard(dir, profileCfg = {}, timeCfg = {}, now = Date.now()) {
  if (profileCfg?.enabled === false) return null;
  const built = buildProjectedCard(dir, profileCfg, timeCfg, now);
  const text = built?.text || '';
  // 没有有效事实（例如整批撤销后）要清空卡面，否则旧卡会一直注入失效证据（S1）。
  if (!text) {
    const file = path.join(dir, 'profile.md');
    try {
      if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.bak-empty-${Date.now()}`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, '', 'utf8');
    } catch {
      /* 清卡失败不阻塞调用方 */
    }
    return { chars: 0, facts: 0, mode: 'empty', backup: '' };
  }
  const written = card.writeCard(dir, text, profileCfg);
  return { chars: written.chars, facts: built.facts, mode: built.mode, backup: written.backup };
}
