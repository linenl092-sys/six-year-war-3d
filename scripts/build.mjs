import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'src');
const outFile = path.join(rootDir, 'index.html');
const distDir = path.join(rootDir, 'dist');
const distOutFile = path.join(distDir, 'index.html');

async function build() {
  const start = Date.now();
  const template = fs.readFileSync(path.join(srcDir, 'template.html'), 'utf8');
  const rawCss = fs.readFileSync(path.join(srcDir, 'styles.css'), 'utf8');

  // 壓縮 CSS
  const cssResult = await esbuild.transform(rawCss, {
    loader: 'css',
    minify: true,
    target: ['es2020']
  });

  // 打包 JS（全本地 vendor + data，IIFE 確保 file:// 雙擊離線執行；utf8 避免中文轉 \uXXXX 膨脹）
  const jsResult = await esbuild.build({
    entryPoints: [path.join(srcDir, 'main.js')],
    bundle: true,
    minify: true,
    treeShaking: true,
    charset: 'utf8',
    format: 'iife',
    target: ['es2020'],
    write: false,
    legalComments: 'none'
  });

  if (!jsResult.outputFiles || jsResult.outputFiles.length === 0) {
    throw new Error('esbuild 未產出任何 JS 內容');
  }

  const rawJs = jsResult.outputFiles[0].text;
  const safeJs = rawJs.replace(/<\/script/gi, '<\\/script');
  const safeCss = cssResult.code.trim();

  if (!template.includes('/*__INLINE_CSS__*/') || !template.includes('/*__INLINE_JS__*/')) {
    throw new Error('template.html 缺少內嵌佔位符');
  }

  const finalHtml = template
    .replace('/*__INLINE_CSS__*/', () => safeCss)
    .replace('/*__INLINE_JS__*/', () => safeJs);

  fs.writeFileSync(outFile, finalHtml, 'utf8');
  fs.mkdirSync(distDir, { recursive: true });
  fs.writeFileSync(distOutFile, finalHtml, 'utf8');

  const previewSrc = path.join(rootDir, 'docs', 'preview.png');
  const distPreviewFile = path.join(distDir, 'preview.png');
  if (fs.existsSync(previewSrc)) {
    fs.copyFileSync(previewSrc, distPreviewFile);
  }

  // v7.0 同步多資源目錄（assets/ → dist/assets/）
  const assetsSrc = path.join(rootDir, 'assets');
  const distAssetsDir = path.join(distDir, 'assets');
  let assetCount = 0;
  let assetBytes = 0;
  if (fs.existsSync(assetsSrc)) {
    fs.rmSync(distAssetsDir, { recursive: true, force: true });
    fs.cpSync(assetsSrc, distAssetsDir, { recursive: true });
    const walk = (dir) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const fp = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(fp);
        else {
          assetCount++;
          assetBytes += fs.statSync(fp).size;
        }
      }
    };
    walk(distAssetsDir);
  }

  const bytes = Buffer.byteLength(finalHtml, 'utf8');
  const kb = (bytes / 1024).toFixed(1);
  const mb = (bytes / (1024 * 1024)).toFixed(2);
  console.log(`[build] 完成！輸出 ${outFile}`);
  console.log(`[build] 同步輸出部署檔：${distOutFile}`);
  if (fs.existsSync(distPreviewFile)) {
    console.log(`[build] 同步複製預覽圖：${distPreviewFile}`);
  }
  if (assetCount > 0) {
    console.log(`[build] 同步多媒體資產：${assetCount} 個檔案 (${(assetBytes / 1024 / 1024).toFixed(2)} MB) → dist/assets/`);
  }
  console.log(`[build] 檔案大小：${bytes.toLocaleString('en-US')} bytes (${kb} KB / ${mb} MB)`);
  console.log(`[build] 內嵌 JS：${rawJs.length.toLocaleString('en-US')} chars，內嵌 CSS：${safeCss.length.toLocaleString('en-US')} chars`);
  console.log(`[build] 耗時：${Date.now() - start} ms`);

  // 離線安全性檢查：確認沒有外部 CDN / script / link 資源載入
  const externalTags = finalHtml.match(/<(script|link|img)[^>]+(src|href)=["']https?:\/\//gi) || [];
  if (externalTags.length > 0) {
    console.warn('[build] 警告：偵測到外部資源標籤：', externalTags);
  } else {
    console.log('[build] 離線檢查通過：0 個外部 CDN 資源引用。');
  }
}

build().catch((err) => {
  console.error('[build] 失敗：', err);
  process.exit(1);
});
