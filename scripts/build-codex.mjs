import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'codex', 'src');
const dataDir = path.join(rootDir, 'data');
const distCodexDir = path.join(rootDir, 'dist', 'codex');

async function verifyCounts() {
  const ws = await import(pathToFileURL(path.join(dataDir, 'worldSettings.js')).href);
  const mt = await import(pathToFileURL(path.join(dataDir, 'magicTech.js')).href);
  const na = await import(pathToFileURL(path.join(dataDir, 'nations.js')).href);
  const bt = await import(pathToFileURL(path.join(dataDir, 'battles.js')).href);
  const tl = await import(pathToFileURL(path.join(dataDir, 'timeline.js')).href);
  const dm = await import(pathToFileURL(path.join(dataDir, 'demographics.js')).href);

  const checks = [
    ['ETHNIC_SUBTYPES', ws.ETHNIC_SUBTYPES?.length, 23],
    ['DEMON_TRIBES', ws.DEMON_TRIBES?.length, 8],
    ['thirdGenBranches', mt.MAGIC_TECH_DATA?.thirdGenBranches?.length, 5],
    ['NATIONS_DATA', na.NATIONS_DATA?.length, 16],
    ['BATTLES_DATA', bt.BATTLES_DATA?.length, 8],
    ['MINOR_BATTLES', bt.MINOR_BATTLES?.length, 19],
    ['TIMELINE_DATA years', tl.TIMELINE_DATA?.length, 6],
    ['nationCasualties', dm.DEMOGRAPHICS_DATA?.nationCasualties?.length, 16],
  ];

  for (const [label, actual, expected] of checks) {
    if (actual !== expected) {
      throw new Error(`[build-codex] 資料檢驗失敗：${label} 預期 ${expected}，實得 ${actual}`);
    }
  }
  const monthCount = tl.TIMELINE_DATA.reduce((s, y) => s + (y.months?.length || 0), 0);
  console.log(`[build-codex] 資料檢驗通過：23 人族、8 魔族、5 分支、16 國、8 大戰役、19 次級交鋒、6 年 ${monthCount} 個月事件`);
}

async function buildCodex() {
  const start = Date.now();
  await verifyCounts();

  fs.rmSync(distCodexDir, { recursive: true, force: true });
  fs.mkdirSync(distCodexDir, { recursive: true });

  const template = fs.readFileSync(path.join(srcDir, 'template.html'), 'utf8');
  const rawCss = fs.readFileSync(path.join(srcDir, 'codex.css'), 'utf8');

  const cssResult = await esbuild.transform(rawCss, {
    loader: 'css',
    minify: true,
    target: ['es2020'],
  });

  const jsResult = await esbuild.build({
    entryPoints: [path.join(srcDir, 'codex.js')],
    bundle: true,
    minify: true,
    treeShaking: true,
    charset: 'utf8',
    format: 'iife',
    target: ['es2020'],
    write: false,
    legalComments: 'none',
  });

  if (!template.includes('/*__INLINE_CSS__*/') || !template.includes('/*__INLINE_JS__*/')) {
    throw new Error('[build-codex] codex/src/template.html 缺少內嵌佔位符');
  }

  const safeCss = cssResult.code.trim();
  const safeJs = jsResult.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const finalHtml = template
    .replace('/*__INLINE_CSS__*/', () => safeCss)
    .replace('/*__INLINE_JS__*/', () => safeJs);

  const outFile = path.join(distCodexDir, 'index.html');
  fs.writeFileSync(outFile, finalHtml, 'utf8');

  const externalTags = finalHtml.match(/<(script|link|img)[^>]+(src|href)=["']https?:\/\//gi) || [];
  if (externalTags.length > 0) {
    throw new Error(`[build-codex] 偵測到外部 CDN 資源標籤：${externalTags.join(', ')}`);
  }

  const kb = (Buffer.byteLength(finalHtml, 'utf8') / 1024).toFixed(1);
  console.log(`[build-codex] 完成！輸出 dist/codex/index.html (${kb} KB)，0 個外部 CDN 引用`);
  console.log(`[build-codex] 耗時：${Date.now() - start} ms`);
}

buildCodex().catch((err) => {
  console.error('[build-codex] 失敗：', err);
  process.exit(1);
});
