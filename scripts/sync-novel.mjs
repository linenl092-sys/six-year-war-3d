import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcNovelDir = path.resolve(rootDir, '..', '六年戰爭');
const dstNovelDir = path.join(rootDir, 'novel', 'sources');

// 嚴格白名單：僅同步主線第一部與第二部精修定稿，絕不讀取番外、帳本或交接檔
const MANUSCRIPTS = [
  { src: '白族戰爭主線・第一部_精修定稿.md', dst: 'part1.md' },
  { src: '白族戰爭主線・第二部_精修定稿.md', dst: 'part2.md' },
];

function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

if (!fs.existsSync(srcNovelDir)) {
  console.error(`[sync-novel] 找不到來源資料夾：${srcNovelDir}`);
  process.exit(1);
}

fs.mkdirSync(dstNovelDir, { recursive: true });

let updatedCount = 0;
for (const { src, dst } of MANUSCRIPTS) {
  const srcPath = path.join(srcNovelDir, src);
  const dstPath = path.join(dstNovelDir, dst);

  if (!fs.existsSync(srcPath)) {
    console.error(`[sync-novel] 來源缺少檔案：${srcPath}`);
    process.exit(1);
  }

  const srcHash = sha256File(srcPath);
  const dstHash = fs.existsSync(dstPath) ? sha256File(dstPath) : null;

  if (srcHash === dstHash) {
    console.log(`[sync-novel] 已一致（略過）：${dst} (${srcHash.slice(0, 12)})`);
  } else {
    fs.copyFileSync(srcPath, dstPath);
    updatedCount++;
    console.log(`[sync-novel] 已更新：${src} -> ${dst} (${srcHash.slice(0, 12)})`);
  }
}

console.log(`[sync-novel] 唯讀同步完成：共檢查 ${MANUSCRIPTS.length} 檔，更新 ${updatedCount} 檔（未寫入原專案）。`);
