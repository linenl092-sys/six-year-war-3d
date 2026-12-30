// 繁體／簡體中文純邏輯轉換模組（離線零 CDN、零 DOM 依賴，Node 與瀏覽器共用）
// 僅匯入 opencc-js 的 tw -> cn（排除 1 MB 的 cn -> t 反向字典與 twp 地區詞過度替換）
import { ConverterFactory } from 'opencc-js/core';
import fromTw from 'opencc-js/from/tw';
import toCn from 'opencc-js/to/cn';

export const ZH_STORAGE_KEY = 'syw_zh_variant_v1';

export const ZH_VARIANTS = Object.freeze({
  TW: 'zh-TW',
  CN: 'zh-CN',
});

// 經全庫（沙盤 + 設定集 + 43.6 萬字小說）實測後，僅保留無歧義且 OpenCC tw->cn 未處理之校正
// 刻意不納入「游標」「預設」「匯入」「視窗」「支援」「檔案」等小說中具軍事／地質實義的詞彙
const CUSTOM_TW2CN_OVERRIDES = [
  ['阅读原着', '阅读原著'],
  ['读原着', '读原著'],
  ['原着小说', '原著小说'],
  ['原着', '原著'],
  ['砲', '炮'],
  ['滑鼠', '鼠标'],
  ['萤幕', '屏幕'],
  ['螢幕', '屏幕'],
  ['牠', '它'],
  ['妳', '你'],
];

const OVERRIDE_MAP = new Map(CUSTOM_TW2CN_OVERRIDES);
const OVERRIDE_REGEX = new RegExp(
  CUSTOM_TW2CN_OVERRIDES.map(([src]) => src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'),
  'g'
);

const CJK_TEST_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;

const baseConverter = ConverterFactory(...fromTw, ...toCn);

/**
 * 將任意語系字串標準化為 'zh-TW' 或 'zh-CN'
 */
export function normalizeZhVariant(val) {
  if (typeof val !== 'string') return ZH_VARIANTS.TW;
  const s = val.trim().toLowerCase();
  if (s === 'zh-cn' || s === 'cn' || s === 'zh-hans' || s === 'hans' || s === 'sc' || s.startsWith('zh-cn-') || s.startsWith('zh-hans-')) {
    return ZH_VARIANTS.CN;
  }
  return ZH_VARIANTS.TW;
}

/**
 * 繁體中文（含台灣常用異體字）→ 簡體中文
 * 非字串、空字串或不含 CJK 字元時直接原樣回傳
 */
export function toSimplified(text) {
  if (typeof text !== 'string') {
    if (text === null || text === undefined) return '';
    const str = String(text);
    if (!str || !CJK_TEST_RE.test(str)) return str;
    return baseConverter(str).replace(OVERRIDE_REGEX, (m) => OVERRIDE_MAP.get(m) ?? m);
  }
  if (!text || !CJK_TEST_RE.test(text)) return text;
  const out = baseConverter(text);
  return out.replace(OVERRIDE_REGEX, (m) => OVERRIDE_MAP.get(m) ?? m);
}

/**
 * 依目標語系回傳文字（'zh-TW' 維持原字串，'zh-CN' 轉為簡體）
 */
export function convertForVariant(text, variant) {
  if (variant === ZH_VARIANTS.CN) return toSimplified(text);
  return typeof text === 'string' ? text : String(text ?? '');
}

/**
 * 繁簡雙向互通搜尋：無論輸入或來源為繁體或簡體皆可匹配
 */
export function matchesZhSearch(query, haystack) {
  const q = toSimplified(String(query ?? '')).trim().toLowerCase();
  if (!q) return true;
  const h = toSimplified(String(haystack ?? '')).toLowerCase();
  return h.includes(q);
}
