import { readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const releaseDir = path.join(root, 'release');
const FINAL_ARTIFACTS = new Set(['.dmg', '.exe', '.msi', '.pkg', '.zip', '.appimage', '.deb', '.rpm']);

try {
  const entries = await readdir(releaseDir, { withFileTypes: true });
  const removed = [];

  for (const entry of entries) {
    const extension = path.extname(entry.name).toLowerCase();
    const keep = entry.isFile() && FINAL_ARTIFACTS.has(extension);
    if (keep) continue;

    await rm(path.join(releaseDir, entry.name), { recursive: true, force: true });
    removed.push(entry.name);
  }

  if (removed.length > 0) {
    console.log(`已清理 release 中间产物：${removed.join('、')}`);
  } else {
    console.log('release 已只包含最终安装包');
  }
} catch (error) {
  if (error.code === 'ENOENT') {
    console.log('release 目录不存在，跳过清理');
  } else {
    throw error;
  }
}
