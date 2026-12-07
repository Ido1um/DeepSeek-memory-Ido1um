// 记忆层适配层（qq-bridge → dsh-memory）。
//
// 桥接代码只 import 这个文件，实现放在独立包 @local/deepseek-memory。
// 这样换实现（sidecar / 新仓库 / 回退旧版）只改这里，或把 node_modules 里的 junction 指回旧目录。
//
// 安装：node scripts/install-adapter.mjs --bridge "<bridge>" --apply
// 回滚：node scripts/install-adapter.mjs --bridge "<bridge>" --uninstall --apply

export * from '@local/deepseek-memory';
export * from '@local/deepseek-memory/digest';
