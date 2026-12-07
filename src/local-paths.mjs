import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PLUGIN_ROOT = path.resolve(fileURLToPath(new URL('../../../', import.meta.url)));

export function resolveDshHome() {
  return pathValue(process.env.DSH_HOME, path.join(os.homedir(), '.dsh'));
}

export function defaultMemoryDir() {
  const explicit = pathValue(process.env.DSMP_MEMORY_DIR);
  if (explicit) return explicit;
  const home = resolveDshHome();
  const current = path.join(home, 'dsmp', 'memory');
  const legacy = path.join(home, 'dsmp-memory');
  // An unconfigured installation may already have written to the old vendor default.
  try {
    if (!fs.existsSync(current) && fs.statSync(legacy, { throwIfNoEntry: false })?.isDirectory()) return legacy;
  } catch {
    // A legacy directory that cannot be inspected cannot be selected automatically.
  }
  return current;
}

export function defaultBridgeDir() {
  return pathValue(process.env.DSMP_BRIDGE_DIR, path.join(PLUGIN_ROOT, 'components', 'DSH-QQ-bridge'));
}

export function expandPlaceholders(value) {
  if (typeof value !== 'string') return value;
  return value
    .replaceAll('<DSH_HOME>', () => resolveDshHome())
    .replaceAll('<DSMP_MEMORY_DIR>', () => defaultMemoryDir())
    .replaceAll('<DSMP_BRIDGE_DIR>', () => defaultBridgeDir())
    .replaceAll('<DSMP_PLUGIN_ROOT>', () => PLUGIN_ROOT);
}

export function pathValue(value, fallback = '') {
  const text = typeof value === 'string' ? value.trim() : '';
  return text && !/<[A-Z][A-Z0-9_]*>/.test(text) ? text : fallback;
}
