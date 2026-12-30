// 三站共用（主沙盤、設定集、小說閱讀器）之無損繁簡 DOM 即時切換控制器
// 切回 zh-TW 時一律從 WeakMap 還原原始繁體文字，絕不使用有損的 cn2t 反向轉換
import {
  ZH_STORAGE_KEY,
  ZH_VARIANTS,
  normalizeZhVariant,
  toSimplified,
} from './zhConvert.js';

export { ZH_STORAGE_KEY, ZH_VARIANTS };

const TARGET_ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA']);
const ATTR_FILTER = TARGET_ATTRS;

let currentVariant = ZH_VARIANTS.TW;
let activeController = null;

function readStorage(storage) {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    return store ? store.getItem(ZH_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

function writeStorage(variant, storage) {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    if (store) store.setItem(ZH_STORAGE_KEY, variant);
  } catch {
    // 無痕或受限環境下忽略寫入錯誤
  }
}

function readUrlLangParam() {
  try {
    if (typeof location === 'undefined' || !location.search) return null;
    const params = new URLSearchParams(location.search);
    const raw = params.get('lang');
    return raw ? normalizeZhVariant(raw) : null;
  } catch {
    return null;
  }
}

export function getZhVariant() {
  return currentVariant;
}

export function convertZh(text) {
  if (currentVariant === ZH_VARIANTS.CN) return toSimplified(text);
  return typeof text === 'string' ? text : String(text ?? '');
}

export function setZhVariant(variant, opts) {
  if (activeController) {
    return activeController.applyVariant(variant, opts);
  }
  currentVariant = normalizeZhVariant(variant);
  return currentVariant;
}

export function toggleZhVariant() {
  return setZhVariant(currentVariant === ZH_VARIANTS.CN ? ZH_VARIANTS.TW : ZH_VARIANTS.CN);
}

/**
 * 設定 document.title（保留原始繁體字串，即時依目前語系轉換並支援無損還原）
 */
export function setZhDocumentTitle(rawTitle) {
  if (typeof document === 'undefined') return;
  const orig = String(rawTitle ?? '');
  if (activeController && activeController.setDocumentTitle) {
    activeController.setDocumentTitle(orig);
    return;
  }
  document.title = currentVariant === ZH_VARIANTS.CN ? toSimplified(orig) : orig;
}

function isSkippedElement(el) {
  if (!el || el.nodeType !== 1) return false;
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (el.hasAttribute && el.hasAttribute('data-no-zh-convert')) return true;
  return false;
}

function hasSkippedAncestor(node) {
  let cur = node && node.nodeType === 1 ? node : node?.parentElement;
  while (cur) {
    if (isSkippedElement(cur)) return true;
    cur = cur.parentElement;
  }
  return false;
}

/**
 * 初始化全站繁簡 DOM 即時切換控制器
 */
export function initZhController(options = {}) {
  if (activeController) {
    activeController.syncControls();
    return activeController;
  }

  if (typeof document === 'undefined') {
    return {
      getVariant: getZhVariant,
      applyVariant: setZhVariant,
      toggle: toggleZhVariant,
      syncControls: () => {},
      destroy: () => {},
    };
  }

  const storage = options.storage;
  const buttonSelector = options.buttonSelector || '[data-zh-toggle]';
  const extraButtons = Array.isArray(options.extraButtons) ? options.extraButtons : [];

  const origTextMap = new WeakMap(); // Text -> { orig, converted }
  const origAttrMap = new WeakMap(); // Element -> Map<attr, { orig, converted }>
  let origTitleRec = { orig: null, converted: null };

  let applying = false;
  let bodyObserver = null;
  let titleObserver = null;

  function convertTextNode(node) {
    if (!node || node.nodeType !== 3) return;
    const val = node.nodeValue;
    if (!val) return;
    const rec = origTextMap.get(node);
    if (rec && val === rec.converted) return;
    const conv = toSimplified(val);
    origTextMap.set(node, { orig: val, converted: conv });
    if (conv !== val) {
      node.nodeValue = conv;
    }
  }

  function restoreTextNode(node) {
    if (!node || node.nodeType !== 3) return;
    const rec = origTextMap.get(node);
    if (!rec) return;
    if (node.nodeValue === rec.converted && rec.orig !== rec.converted) {
      node.nodeValue = rec.orig;
    }
  }

  function convertElementAttr(el, attr) {
    if (!el || el.nodeType !== 1 || !el.hasAttribute(attr)) return;
    const val = el.getAttribute(attr);
    if (!val) return;
    let map = origAttrMap.get(el);
    if (!map) {
      map = new Map();
      origAttrMap.set(el, map);
    }
    const rec = map.get(attr);
    if (rec && val === rec.converted) return;
    const conv = toSimplified(val);
    map.set(attr, { orig: val, converted: conv });
    if (conv !== val) {
      el.setAttribute(attr, conv);
    }
  }

  function restoreElementAttrs(el) {
    const map = origAttrMap.get(el);
    if (!map) return;
    for (const [attr, rec] of map.entries()) {
      if (el.hasAttribute(attr) && el.getAttribute(attr) === rec.converted && rec.orig !== rec.converted) {
        el.setAttribute(attr, rec.orig);
      }
    }
  }

  function convertElement(el) {
    if (!el || el.nodeType !== 1) return;
    if (isSkippedElement(el)) return;
    for (let i = 0; i < TARGET_ATTRS.length; i++) {
      convertElementAttr(el, TARGET_ATTRS[i]);
    }
  }

  function walkSubtree(root, mode) {
    if (!root) return;
    if (root.nodeType === 3) {
      if (!hasSkippedAncestor(root)) {
        if (mode === ZH_VARIANTS.CN) convertTextNode(root);
        else restoreTextNode(root);
      }
      return;
    }
    if (root.nodeType !== 1) return;
    if (hasSkippedAncestor(root)) return;

    if (mode === ZH_VARIANTS.CN) convertElement(root);
    else restoreElementAttrs(root);

    const walker = document.createTreeWalker(
      root,
      5, // NodeFilter.SHOW_ELEMENT (1) | NodeFilter.SHOW_TEXT (4)
      {
        acceptNode(n) {
          if (n.nodeType === 1) {
            return isSkippedElement(n) ? 2 /* FILTER_REJECT */ : 1 /* FILTER_ACCEPT */;
          }
          return 1; /* FILTER_ACCEPT */
        },
      }
    );

    let cur = walker.nextNode();
    while (cur) {
      if (cur.nodeType === 3) {
        if (mode === ZH_VARIANTS.CN) convertTextNode(cur);
        else restoreTextNode(cur);
      } else if (cur.nodeType === 1) {
        if (mode === ZH_VARIANTS.CN) convertElement(cur);
        else restoreElementAttrs(cur);
      }
      cur = walker.nextNode();
    }
  }

  function convertDocumentTitle() {
    const val = document.title;
    if (!val) return;
    if (origTitleRec.converted !== null && val === origTitleRec.converted) return;
    const conv = toSimplified(val);
    origTitleRec = { orig: val, converted: conv };
    if (conv !== val) {
      document.title = conv;
    }
  }

  function restoreDocumentTitle() {
    if (origTitleRec.orig !== null && document.title === origTitleRec.converted && origTitleRec.orig !== origTitleRec.converted) {
      document.title = origTitleRec.orig;
    }
  }

  function flushObserverQueues() {
    if (bodyObserver) bodyObserver.takeRecords();
    if (titleObserver) titleObserver.takeRecords();
  }

  function handleBodyMutations(mutations) {
    if (applying || currentVariant !== ZH_VARIANTS.CN) return;
    applying = true;
    try {
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.type === 'childList') {
          const added = m.addedNodes;
          for (let j = 0; j < added.length; j++) {
            walkSubtree(added[j], ZH_VARIANTS.CN);
          }
        } else if (m.type === 'characterData') {
          if (!hasSkippedAncestor(m.target)) {
            convertTextNode(m.target);
          }
        } else if (m.type === 'attributes') {
          if (!hasSkippedAncestor(m.target) && m.attributeName) {
            convertElementAttr(m.target, m.attributeName);
          }
        }
      }
    } finally {
      flushObserverQueues();
      applying = false;
    }
  }

  function handleTitleMutations() {
    if (applying || currentVariant !== ZH_VARIANTS.CN) return;
    applying = true;
    try {
      convertDocumentTitle();
    } finally {
      flushObserverQueues();
      applying = false;
    }
  }

  function ensureObservers() {
    if (typeof MutationObserver === 'undefined') return;
    if (!bodyObserver && document.body) {
      bodyObserver = new MutationObserver(handleBodyMutations);
    }
    if (bodyObserver && document.body) {
      bodyObserver.observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ATTR_FILTER,
      });
    }
    const titleEl = document.querySelector('title');
    if (titleEl) {
      if (!titleObserver) {
        titleObserver = new MutationObserver(handleTitleMutations);
      }
      titleObserver.observe(titleEl, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    }
  }

  function disconnectObservers() {
    if (bodyObserver) bodyObserver.disconnect();
    if (titleObserver) titleObserver.disconnect();
  }

  function getToggleButtons() {
    const found = Array.from(document.querySelectorAll(buttonSelector));
    for (const b of extraButtons) {
      if (b && !found.includes(b)) found.push(b);
    }
    return found;
  }

  function syncControls() {
    const isCN = currentVariant === ZH_VARIANTS.CN;
    const html = document.documentElement;
    if (html) {
      html.lang = isCN ? 'zh-Hans' : 'zh-Hant';
      html.dataset.zh = currentVariant;
    }

    for (const btn of getToggleButtons()) {
      btn.setAttribute('aria-pressed', String(isCN));
      btn.setAttribute('title', isCN ? '切换为繁体中文' : '切換為簡體中文');
      const twOpt = btn.querySelector('[data-zh-opt="zh-TW"]');
      const cnOpt = btn.querySelector('[data-zh-opt="zh-CN"]');
      if (twOpt) twOpt.classList.toggle('active', !isCN);
      if (cnOpt) cnOpt.classList.toggle('active', isCN);
    }

    const chips = document.querySelectorAll('[data-zh-set]');
    chips.forEach((chip) => {
      const target = normalizeZhVariant(chip.getAttribute('data-zh-set'));
      const active = target === currentVariant;
      chip.classList.toggle('active', active);
      chip.setAttribute('aria-pressed', String(active));
    });
  }

  function applyVariant(nextRaw, opts = {}) {
    const next = normalizeZhVariant(nextRaw);
    const persist = opts.persist !== false;
    const force = Boolean(opts.force);
    const changed = next !== currentVariant;
    currentVariant = next;

    if (persist) {
      writeStorage(next, storage);
    }

    applying = true;
    try {
      if (next === ZH_VARIANTS.CN) {
        convertDocumentTitle();
        if (document.body) walkSubtree(document.body, ZH_VARIANTS.CN);
        ensureObservers();
      } else {
        disconnectObservers();
        restoreDocumentTitle();
        if (document.body) walkSubtree(document.body, ZH_VARIANTS.TW);
      }
      syncControls();
    } finally {
      flushObserverQueues();
      applying = false;
    }

    if ((changed || force) && typeof window !== 'undefined' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('syw:zhchange', { detail: { variant: next } }));
    }
    return next;
  }

  function onDocumentClick(e) {
    const target = e.target && e.target.closest ? e.target : null;
    if (!target) return;
    const toggleBtn = target.closest(buttonSelector);
    if (toggleBtn) {
      e.preventDefault();
      applyVariant(currentVariant === ZH_VARIANTS.CN ? ZH_VARIANTS.TW : ZH_VARIANTS.CN, { persist: true });
      return;
    }
    const setBtn = target.closest('[data-zh-set]');
    if (setBtn) {
      e.preventDefault();
      const wanted = normalizeZhVariant(setBtn.getAttribute('data-zh-set'));
      if (wanted !== currentVariant) {
        applyVariant(wanted, { persist: true });
      }
    }
  }

  function onStorage(e) {
    if (!e || e.key !== ZH_STORAGE_KEY || !e.newValue) return;
    const next = normalizeZhVariant(e.newValue);
    if (next !== currentVariant) {
      applyVariant(next, { persist: false });
    }
  }

  document.addEventListener('click', onDocumentClick);
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }

  const urlLang = readUrlLangParam();
  const initialVariant = urlLang || normalizeZhVariant(readStorage(storage) || ZH_VARIANTS.TW);
  applyVariant(initialVariant, { persist: Boolean(urlLang), force: false });

  function setDocumentTitle(rawTitle) {
    const orig = String(rawTitle ?? '');
    const conv = toSimplified(orig);
    origTitleRec = { orig, converted: conv };
    const targetVal = currentVariant === ZH_VARIANTS.CN ? conv : orig;
    if (document.title !== targetVal) {
      applying = true;
      try {
        document.title = targetVal;
      } finally {
        flushObserverQueues();
        applying = false;
      }
    }
  }

  activeController = {
    getVariant: getZhVariant,
    applyVariant,
    setDocumentTitle,
    toggle: () => applyVariant(currentVariant === ZH_VARIANTS.CN ? ZH_VARIANTS.TW : ZH_VARIANTS.CN, { persist: true }),
    syncControls,
    destroy() {
      disconnectObservers();
      document.removeEventListener('click', onDocumentClick);
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', onStorage);
      }
      if (activeController === this) activeController = null;
    },
  };

  return activeController;
}
