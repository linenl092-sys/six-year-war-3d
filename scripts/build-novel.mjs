import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'novel', 'src');
const sourcesDir = path.join(rootDir, 'novel', 'sources');
const distNovelDir = path.join(rootDir, 'dist', 'novel');
const distChaptersDir = path.join(distNovelDir, 'chapters');

const BOOKS = [
  {
    id: 'part1',
    file: 'part1.md',
    label: '第一部',
    title: '第一部：建國開戰與藍線',
    subtitle: '共和歷第 1～2 年',
    description: '兩姑寺共和國建國開戰，在資源倒數與民粹浪潮中推進藍線戰略防線的兩年死戰。',
    expectedActs: 6,
    expectedChapters: 42,
  },
  {
    id: 'part2',
    file: 'part2.md',
    label: '第二部',
    title: '第二部：綠線與鐵壁',
    subtitle: '共和歷第 3～5 年 1 月',
    description: '二十四釜點火重啟火藥命脈，從綠線鋼鐵絞肉到索菲維亞城下焦土立旗的極限拉鋸。',
    expectedActs: 5,
    expectedChapters: 30,
  },
];

const FORBIDDEN_SNIPPETS = ['核心設定備忘', '全書總覽', '【正文】', 'ALL PASS'];

function cleanHeading(raw) {
  return raw.replace(/\*\*/g, '').trim();
}

function parseBook(bookMeta) {
  const filePath = path.join(sourcesDir, bookMeta.file);
  if (!fs.existsSync(filePath)) {
    throw new Error(`[build-novel] 找不到原稿：${filePath}，請先執行 npm run sync-novel`);
  }

  const text = fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');
  const lines = text.split('\n');

  const acts = [];
  const chapters = [];
  let currentAct = null;
  let currentChapter = null;
  let inBody = false;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();

    const actMatch = line.match(/^##\s+\*\*(第[一二三四五六七八九十]+幕[^*]*)\*\*/);
    if (actMatch) {
      inBody = false;
      const actTitle = cleanHeading(actMatch[1]);
      currentAct = {
        index: acts.length + 1,
        title: actTitle,
        chapters: [],
      };
      acts.push(currentAct);
      currentChapter = null;
      continue;
    }

    const chapMatch = line.match(/^###\s+\*\*第\s*(\d+)\s*段[：:]\s*([^*]+)\*\*/);
    if (chapMatch) {
      if (!currentAct) {
        throw new Error(`[build-novel] ${bookMeta.id} 第 ${chapMatch[1]} 段出現在幕標題之前`);
      }
      inBody = false;
      const num = Number(chapMatch[1]);
      const padded = String(num).padStart(2, '0');
      const title = cleanHeading(chapMatch[2]);
      currentChapter = {
        id: `${bookMeta.id}-${padded}`,
        bookId: bookMeta.id,
        bookLabel: bookMeta.label,
        bookTitle: bookMeta.title,
        actIndex: currentAct.index,
        actTitle: currentAct.title,
        number: num,
        title,
        paragraphs: [],
      };
      chapters.push(currentChapter);
      continue;
    }

    if (!currentChapter) continue;

    if (/^\*\s+\*\*【正文】\*\*/.test(line)) {
      inBody = true;
      continue;
    }

    // 跳過路標、空白列與任何非正文區塊
    if (!inBody || !line) continue;
    if (/^\*\s+\*\*路標\*\*/.test(line)) continue;

    if (/^---+$/.test(line)) {
      currentChapter.paragraphs.push('---');
      continue;
    }

    currentChapter.paragraphs.push(line);
  }

  // 清除段落尾端多餘場景分隔符
  for (const ch of chapters) {
    while (ch.paragraphs.length > 0 && ch.paragraphs[ch.paragraphs.length - 1] === '---') {
      ch.paragraphs.pop();
    }
    while (ch.paragraphs.length > 0 && ch.paragraphs[0] === '---') {
      ch.paragraphs.shift();
    }
  }

  // 嚴格驗證
  if (acts.length !== bookMeta.expectedActs) {
    throw new Error(`[build-novel] ${bookMeta.id} 幕數不符：預期 ${bookMeta.expectedActs}，實得 ${acts.length}`);
  }
  if (chapters.length !== bookMeta.expectedChapters) {
    throw new Error(`[build-novel] ${bookMeta.id} 段數不符：預期 ${bookMeta.expectedChapters}，實得 ${chapters.length}`);
  }

  let totalChars = 0;
  for (const ch of chapters) {
    const prose = ch.paragraphs.filter((p) => p !== '---');
    const charCount = prose.reduce((sum, p) => sum + p.length, 0);
    if (prose.length < 10) {
      throw new Error(`[build-novel] ${ch.id} 段落過少（${prose.length} 段）`);
    }
    if (charCount < 1000) {
      throw new Error(`[build-novel] ${ch.id} 字數過少（${charCount} 字）`);
    }
    const joined = prose.join('\n');
    for (const bad of FORBIDDEN_SNIPPETS) {
      if (joined.includes(bad)) {
        throw new Error(`[build-novel] ${ch.id} 偵測到未清除的草稿標記：${bad}`);
      }
    }
    if (joined.includes('路標：')) {
      throw new Error(`[build-novel] ${ch.id} 偵測到未清除的路標提示`);
    }

    ch.charCount = charCount;
    ch.readMinutes = Math.max(1, Math.round(charCount / 500));
    totalChars += charCount;

    const actObj = acts[ch.actIndex - 1];
    actObj.chapters.push({
      id: ch.id,
      number: ch.number,
      title: ch.title,
      charCount: ch.charCount,
      readMinutes: ch.readMinutes,
    });
  }

  return {
    meta: {
      id: bookMeta.id,
      label: bookMeta.label,
      title: bookMeta.title,
      subtitle: bookMeta.subtitle,
      description: bookMeta.description,
      actCount: acts.length,
      chapterCount: chapters.length,
      totalChars,
      acts,
    },
    chapters,
  };
}

async function buildNovel() {
  const start = Date.now();
  fs.rmSync(distNovelDir, { recursive: true, force: true });
  fs.mkdirSync(distChaptersDir, { recursive: true });

  const parsedBooks = BOOKS.map(parseBook);
  const allChapters = parsedBooks.flatMap((b) => b.chapters);
  const totalChars = parsedBooks.reduce((sum, b) => sum + b.meta.totalChars, 0);

  // 寫入每段獨立 JSON，並串接前後章節連結
  for (let i = 0; i < allChapters.length; i++) {
    const ch = allChapters[i];
    const prev = i > 0 ? allChapters[i - 1] : null;
    const next = i < allChapters.length - 1 ? allChapters[i + 1] : null;

    const payload = {
      id: ch.id,
      bookId: ch.bookId,
      bookLabel: ch.bookLabel,
      bookTitle: ch.bookTitle,
      actIndex: ch.actIndex,
      actTitle: ch.actTitle,
      number: ch.number,
      title: ch.title,
      charCount: ch.charCount,
      readMinutes: ch.readMinutes,
      prev: prev
        ? { id: prev.id, bookId: prev.bookId, bookLabel: prev.bookLabel, number: prev.number, title: prev.title }
        : null,
      next: next
        ? { id: next.id, bookId: next.bookId, bookLabel: next.bookLabel, number: next.number, title: next.title }
        : null,
      paragraphs: ch.paragraphs,
    };

    fs.writeFileSync(
      path.join(distChaptersDir, `${ch.id}.json`),
      JSON.stringify(payload),
      'utf8'
    );
  }

  // 寫入目錄索引 manifest.json
  const manifest = {
    seriesTitle: '白族戰爭',
    edition: '主線典藏線上版（第一・二部）',
    subtitle: '共和歷元年 ～ 第 5 年 1 月',
    totalActs: parsedBooks.reduce((sum, b) => sum + b.meta.actCount, 0),
    totalChapters: allChapters.length,
    totalChars,
    books: parsedBooks.map((b) => b.meta),
  };
  fs.writeFileSync(
    path.join(distNovelDir, 'manifest.json'),
    JSON.stringify(manifest),
    'utf8'
  );

  // 編譯並內嵌閱讀器前端（零外部 CDN）
  const template = fs.readFileSync(path.join(srcDir, 'template.html'), 'utf8');
  const rawCss = fs.readFileSync(path.join(srcDir, 'reader.css'), 'utf8');
  const cssResult = await esbuild.transform(rawCss, {
    loader: 'css',
    minify: true,
    target: ['es2020'],
  });
  const jsResult = await esbuild.build({
    entryPoints: [path.join(srcDir, 'reader.js')],
    bundle: true,
    minify: true,
    charset: 'utf8',
    format: 'iife',
    target: ['es2020'],
    write: false,
    legalComments: 'none',
  });

  if (!template.includes('/*__INLINE_CSS__*/') || !template.includes('/*__INLINE_JS__*/')) {
    throw new Error('[build-novel] novel/src/template.html 缺少內嵌佔位符');
  }

  const safeCss = cssResult.code.trim();
  const safeJs = jsResult.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const finalHtml = template
    .replace('/*__INLINE_CSS__*/', () => safeCss)
    .replace('/*__INLINE_JS__*/', () => safeJs);

  const outHtmlPath = path.join(distNovelDir, 'index.html');
  fs.writeFileSync(outHtmlPath, finalHtml, 'utf8');

  console.log(`[build-novel] 完成！共 ${manifest.books.length} 部 / ${manifest.totalActs} 幕 / ${manifest.totalChapters} 段`);
  console.log(`[build-novel] 純正文總字數：${totalChars.toLocaleString('en-US')} 字`);
  console.log(`[build-novel] 輸出：dist/novel/index.html (${(Buffer.byteLength(finalHtml, 'utf8') / 1024).toFixed(1)} KB)、manifest.json 與 ${allChapters.length} 個章節 JSON`);
  console.log(`[build-novel] 耗時：${Date.now() - start} ms`);
}

buildNovel().catch((err) => {
  console.error('[build-novel] 失敗：', err);
  process.exit(1);
});
