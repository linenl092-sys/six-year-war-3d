import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDataDir = path.resolve(rootDir, '..', 'six-year-war', 'src', 'data');
const dstDataDir = path.join(rootDir, 'data');

const DATA_FILES = [
  'mapGeo.js',
  'timeline.js',
  'battles.js',
  'nations.js',
  'demographics.js'
];

function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

if (!fs.existsSync(srcDataDir)) {
  console.error(`[sync-data] 找不到來源資料夾：${srcDataDir}`);
  process.exit(1);
}

fs.mkdirSync(dstDataDir, { recursive: true });

let updatedCount = 0;
for (const file of DATA_FILES) {
  const srcPath = path.join(srcDataDir, file);
  const dstPath = path.join(dstDataDir, file);

  if (!fs.existsSync(srcPath)) {
    console.error(`[sync-data] 來源缺少檔案：${srcPath}`);
    process.exit(1);
  }

  const srcHash = sha256File(srcPath);
  const dstHash = fs.existsSync(dstPath) ? sha256File(dstPath) : null;

  if (srcHash === dstHash) {
    console.log(`[sync-data] 已一致（略過）：${file} (${srcHash.slice(0, 12)})`);
  } else {
    fs.copyFileSync(srcPath, dstPath);
    updatedCount++;
    console.log(`[sync-data] 已更新：${file} (${srcHash.slice(0, 12)})`);
  }
}

console.log(`[sync-data] 唯讀同步完成：共檢查 ${DATA_FILES.length} 檔，更新 ${updatedCount} 檔（未寫入原專案）。`);
