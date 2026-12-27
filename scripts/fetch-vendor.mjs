import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const nodeModulesThree = path.join(rootDir, 'node_modules', 'three');
const vendorDir = path.join(rootDir, 'vendor');

fs.mkdirSync(vendorDir, { recursive: true });

if (!fs.existsSync(nodeModulesThree)) {
  console.error('[fetch-vendor] 找不到 node_modules/three，請先執行 npm install。');
  process.exit(1);
}

// 寫入 sideEffects: false 讓 esbuild 能對 vendor/ 進行真正的 Tree-shaking
const vendorPkg = {
  type: 'module',
  sideEffects: false
};
fs.writeFileSync(
  path.join(vendorDir, 'package.json'),
  `${JSON.stringify(vendorPkg, null, 2)}\n`,
  'utf8'
);
console.log('[fetch-vendor] 已寫入 vendor/package.json (sideEffects: false)');

// 複製 Three.js 核心模組
const buildFiles = ['three.module.js', 'three.core.js'];
for (const file of buildFiles) {
  const src = path.join(nodeModulesThree, 'build', file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(vendorDir, file));
    console.log(`[fetch-vendor] 已複製 vendor/${file} (${fs.statSync(src).size} bytes)`);
  }
}

// 複製並改寫 OrbitControls 的匯入路徑為本地 ./three.module.js
const orbitSrc = path.join(nodeModulesThree, 'examples', 'jsm', 'controls', 'OrbitControls.js');
if (!fs.existsSync(orbitSrc)) {
  console.error('[fetch-vendor] 找不到 OrbitControls.js');
  process.exit(1);
}

let orbitCode = fs.readFileSync(orbitSrc, 'utf8');
orbitCode = orbitCode.replace(/from\s+['"]three['"]/g, "from './three.module.js'");

// 檢查是否還有其他外部匯入
const importMatches = [...orbitCode.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
const unexpectedImports = importMatches.filter((spec) => spec !== './three.module.js');
if (unexpectedImports.length > 0) {
  console.warn('[fetch-vendor] 警告：OrbitControls.js 含有額外匯入：', unexpectedImports);
}

const orbitDest = path.join(vendorDir, 'OrbitControls.js');
fs.writeFileSync(orbitDest, orbitCode, 'utf8');
console.log(`[fetch-vendor] 已產出 vendor/OrbitControls.js (${Buffer.byteLength(orbitCode, 'utf8')} bytes), imports=${JSON.stringify(importMatches)}`);

// 複製授權檔案
const licenseSrc = path.join(nodeModulesThree, 'LICENSE');
if (fs.existsSync(licenseSrc)) {
  fs.copyFileSync(licenseSrc, path.join(vendorDir, 'LICENSE'));
  console.log('[fetch-vendor] 已複製 vendor/LICENSE');
}
