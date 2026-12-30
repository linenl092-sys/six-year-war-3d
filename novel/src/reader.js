import { initZhController, setZhDocumentTitle } from '../../src/zhDom.js';
import { matchesZhSearch } from '../../src/zhConvert.js';

const PREFS_KEY = 'syw_novel_prefs_v1';
const PROGRESS_KEY = 'syw_novel_progress_v1';

const DEFAULT_PREFS = {
  theme: 'dark',
  font: 'serif',
  size: '18',
  width: '740',
};

const state = {
  manifest: null,
  chapterIndex: new Map(), // id -> { bookId, bookLabel, actTitle, number, title, charCount }
  chapterCache: new Map(), // id -> full chapter JSON
  currentChapter: null,
  tocBookId: 'part1',
  prefs: loadPrefs(),
  progress: loadProgress(),
  restoringScroll: false,
};

const els = {
  progressBar: document.getElementById('read-progress'),
  hdrTitle: document.getElementById('hdr-title'),
  btnHome: document.getElementById('btn-home'),
  btnToc: document.getElementById('btn-toc'),
  btnTocClose: document.getElementById('btn-toc-close'),
  btnSettings: document.getElementById('btn-settings'),
  settingsPopover: document.getElementById('settings-popover'),
  tocBackdrop: document.getElementById('toc-backdrop'),
  tocDrawer: document.getElementById('toc-drawer'),
  tocSearch: document.getElementById('toc-search'),
  tocList: document.getElementById('toc-list'),
  errorBanner: document.getElementById('reader-error'),
  viewHome: document.getElementById('view-home'),
  viewChapter: document.getElementById('view-chapter'),
  heroSubtitle: document.getElementById('hero-subtitle'),
  resumeCard: document.getElementById('resume-card'),
  resumeTitle: document.getElementById('resume-title'),
  btnResume: document.getElementById('btn-resume'),
  btnStart: document.getElementById('btn-start'),
  booksGrid: document.getElementById('books-grid'),
  chapterEyebrow: document.getElementById('chapter-eyebrow'),
  chapterTitle: document.getElementById('chapter-title'),
  chapterMeta: document.getElementById('chapter-meta'),
  chapterBody: document.getElementById('chapter-body'),
  btnPrev: document.getElementById('btn-prev-ch'),
  btnNavToc: document.getElementById('btn-nav-toc'),
  btnNext: document.getElementById('btn-next-ch'),
  chapterSpecialCta: document.getElementById('chapter-special-cta'),
};

function safeReadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function loadPrefs() {
  const saved = safeReadJson(PREFS_KEY, {});
  return { ...DEFAULT_PREFS, ...saved };
}

function loadProgress() {
  const saved = safeReadJson(PROGRESS_KEY, {});
  return {
    lastChapterId: saved.lastChapterId || null,
    scrollRatio: typeof saved.scrollRatio === 'number' ? saved.scrollRatio : 0,
    readIds: Array.isArray(saved.readIds) ? saved.readIds : [],
  };
}

function applyPrefs() {
  document.documentElement.setAttribute('data-theme', state.prefs.theme);
  document.body.setAttribute('data-font', state.prefs.font);
  document.body.setAttribute('data-size', String(state.prefs.size));
  document.body.setAttribute('data-width', String(state.prefs.width));

  document.querySelectorAll('.set-group').forEach((group) => {
    const key = group.getAttribute('data-pref');
    if (key === 'zh') return;
    const val = String(state.prefs[key]);
    group.querySelectorAll('.set-chip').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-value') === val);
    });
  });
}

function showError(msg) {
  els.errorBanner.textContent = msg;
  els.errorBanner.classList.remove('hidden');
}

function hideError() {
  els.errorBanner.classList.add('hidden');
}

function setTocOpen(open) {
  els.tocDrawer.classList.toggle('open', open);
  els.tocDrawer.setAttribute('aria-hidden', String(!open));
  els.tocBackdrop.classList.toggle('hidden', !open);
  els.btnToc.setAttribute('aria-expanded', String(open));
  if (open) {
    setSettingsOpen(false);
    renderTocList();
  }
}

function setSettingsOpen(open) {
  els.settingsPopover.classList.toggle('hidden', !open);
  els.btnSettings.setAttribute('aria-expanded', String(open));
  if (open) {
    setTocOpen(false);
  }
}

function updateResumeCard() {
  const id = state.progress.lastChapterId;
  if (!id || !state.chapterIndex.has(id)) {
    els.resumeCard.classList.add('hidden');
    return;
  }
  const info = state.chapterIndex.get(id);
  const pct = Math.max(0, Math.min(100, Math.round((state.progress.scrollRatio || 0) * 100)));
  els.resumeTitle.textContent = `${info.bookLabel} 第 ${info.number} 段：${info.title}${pct > 0 ? `（${pct}%）` : ''}`;
  els.resumeCard.classList.remove('hidden');
}

function renderBooksHome() {
  const m = state.manifest;
  const wan = (m.totalChars / 10000).toFixed(1);
  els.heroSubtitle.textContent = `${m.subtitle}｜兩部共 ${m.totalActs} 幕 ${m.totalChapters} 段・約 ${wan} 萬字`;
  els.booksGrid.innerHTML = '';

  for (const book of m.books) {
    const card = document.createElement('section');
    card.className = 'book-card';

    const head = document.createElement('div');
    head.className = 'book-card-head';
    head.innerHTML = `
      <div class="book-tag">${book.label} · ${book.subtitle}</div>
      <h2 class="book-title">${book.title}</h2>
      <p class="book-desc">${book.description}</p>
      <div class="book-stats">${book.actCount} 幕 · ${book.chapterCount} 段 · ${book.totalChars.toLocaleString('en-US')} 字</div>
    `;
    card.appendChild(head);

    const actsWrap = document.createElement('div');
    actsWrap.className = 'book-acts';

    book.acts.forEach((act, idx) => {
      const details = document.createElement('details');
      details.className = 'act-group';
      if (idx === 0) details.open = true;

      const summary = document.createElement('summary');
      summary.className = 'act-summary';
      summary.textContent = act.title;
      details.appendChild(summary);

      const list = document.createElement('div');
      list.className = 'act-chapters';
      for (const ch of act.chapters) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'act-ch-link';
        btn.innerHTML = `<span>第 ${ch.number} 段：${ch.title}</span><span class="act-ch-meta">${ch.charCount.toLocaleString('en-US')} 字</span>`;
        btn.addEventListener('click', () => navigateTo(ch.id));
        list.appendChild(btn);
      }
      details.appendChild(list);
      actsWrap.appendChild(details);
    });

    card.appendChild(actsWrap);
    els.booksGrid.appendChild(card);
  }

  updateResumeCard();
}

function renderTocList() {
  if (!state.manifest) return;
  const book = state.manifest.books.find((b) => b.id === state.tocBookId) || state.manifest.books[0];
  const query = (els.tocSearch.value || '').trim().toLowerCase();
  const readSet = new Set(state.progress.readIds || []);
  const activeId = state.currentChapter ? state.currentChapter.id : null;

  document.querySelectorAll('.toc-tab').forEach((tab) => {
    const isAct = tab.getAttribute('data-book') === book.id;
    tab.classList.toggle('active', isAct);
    tab.setAttribute('aria-selected', String(isAct));
  });

  els.tocList.innerHTML = '';
  let renderedCount = 0;

  for (const act of book.acts) {
    const matched = act.chapters.filter((ch) => {
      if (!query) return true;
      return (
        matchesZhSearch(query, ch.title) ||
        matchesZhSearch(query, act.title) ||
        `第${ch.number}段`.includes(query) ||
        String(ch.number).includes(query)
      );
    });
    if (matched.length === 0) continue;

    const actEl = document.createElement('div');
    actEl.className = 'toc-act-title';
    actEl.textContent = act.title;
    els.tocList.appendChild(actEl);

    for (const ch of matched) {
      renderedCount++;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toc-item';
      if (ch.id === activeId) btn.classList.add('active');
      if (readSet.has(ch.id)) btn.classList.add('read');
      btn.innerHTML = `
        <span class="toc-item-main">
          <span class="toc-dot"></span>
          <span class="toc-item-title">第 ${ch.number} 段：${ch.title}</span>
        </span>
        <span class="toc-item-meta">${ch.charCount.toLocaleString('en-US')}</span>
      `;
      btn.addEventListener('click', () => {
        setTocOpen(false);
        navigateTo(ch.id);
      });
      els.tocList.appendChild(btn);
    }
  }

  if (renderedCount === 0) {
    const empty = document.createElement('div');
    empty.className = 'toc-empty';
    empty.textContent = '找不到符合的章節';
    els.tocList.appendChild(empty);
  } else if (activeId) {
    const actBtn = els.tocList.querySelector('.toc-item.active');
    if (actBtn) actBtn.scrollIntoView({ block: 'center' });
  }
}

async function fetchChapter(id) {
  if (state.chapterCache.has(id)) {
    return state.chapterCache.get(id);
  }
  const resp = await fetch(`./chapters/${id}.json`);
  if (!resp.ok) {
    throw new Error(`無法載入章節 ${id}（HTTP ${resp.status}）`);
  }
  const data = await resp.json();
  state.chapterCache.set(id, data);
  return data;
}

function prefetchChapter(id) {
  if (!id || state.chapterCache.has(id)) return;
  fetchChapter(id).catch(() => {});
}

function markRead(id) {
  const set = new Set(state.progress.readIds || []);
  set.add(id);
  state.progress.readIds = [...set];
}

function saveScrollProgress() {
  if (!state.currentChapter || state.restoringScroll) return;
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const ratio = Math.max(0, Math.min(1, window.scrollY / maxScroll));
  els.progressBar.style.width = `${(ratio * 100).toFixed(1)}%`;

  state.progress.lastChapterId = state.currentChapter.id;
  state.progress.scrollRatio = ratio;
  safeWriteJson(PROGRESS_KEY, state.progress);
}

let scrollTimer = null;
function onScroll() {
  if (!state.currentChapter) {
    els.progressBar.style.width = '0%';
    return;
  }
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const ratio = Math.max(0, Math.min(1, window.scrollY / maxScroll));
  els.progressBar.style.width = `${(ratio * 100).toFixed(1)}%`;

  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(saveScrollProgress, 180);
}

function showHome() {
  state.currentChapter = null;
  hideError();
  els.viewChapter.classList.add('hidden');
  els.viewHome.classList.remove('hidden');
  els.hdrTitle.textContent = '《白族戰爭》主線典藏';
  els.progressBar.style.width = '0%';
  setZhDocumentTitle('《白族戰爭》主線小說線上閱讀（第一・二部）');
  updateResumeCard();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

async function openChapter(id, restoreRatio = null) {
  hideError();
  try {
    const ch = await fetchChapter(id);
    state.currentChapter = ch;
    state.tocBookId = ch.bookId;

    els.viewHome.classList.add('hidden');
    els.viewChapter.classList.remove('hidden');

    const titleText = `第 ${ch.number} 段：${ch.title}`;
    els.hdrTitle.textContent = `${ch.bookLabel} · ${titleText}`;
    els.chapterEyebrow.textContent = `${ch.bookLabel} · ${ch.actTitle}`;
    els.chapterTitle.textContent = titleText;
    els.chapterMeta.textContent = `${ch.charCount.toLocaleString('en-US')} 字 · 預估閱讀約 ${ch.readMinutes} 分鐘`;
    setZhDocumentTitle(`${titleText} — 《白族戰爭》${ch.bookLabel}`);

    const frag = document.createDocumentFragment();
    for (const para of ch.paragraphs) {
      if (para === '---') {
        const hr = document.createElement('hr');
        hr.className = 'scene-break';
        frag.appendChild(hr);
      } else {
        const p = document.createElement('p');
        p.textContent = para;
        frag.appendChild(p);
      }
    }
    els.chapterBody.innerHTML = '';
    els.chapterBody.appendChild(frag);

    // 上一段 / 下一段按鈕
    if (ch.prev) {
      els.btnPrev.disabled = false;
      els.btnPrev.textContent = `‹ 第 ${ch.prev.number} 段：${ch.prev.title}`;
      els.btnPrev.onclick = () => navigateTo(ch.prev.id);
    } else {
      els.btnPrev.disabled = true;
      els.btnPrev.textContent = '已是開篇';
      els.btnPrev.onclick = null;
    }

    if (ch.next) {
      els.btnNext.disabled = false;
      els.btnNext.textContent = ch.next.bookId !== ch.bookId
        ? `進入${ch.next.bookLabel} ›`
        : `第 ${ch.next.number} 段：${ch.next.title} ›`;
      els.btnNext.onclick = () => navigateTo(ch.next.id);
    } else {
      els.btnNext.disabled = true;
      els.btnNext.textContent = '第二部完';
      els.btnNext.onclick = null;
    }

    // 卷末特別引導
    els.chapterSpecialCta.innerHTML = '';
    if (ch.next && ch.next.bookId !== ch.bookId) {
      els.chapterSpecialCta.classList.remove('hidden');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cta-btn cta-primary';
      b.textContent = `▶ 進入第二部：綠線與鐵壁（第 1 段）`;
      b.addEventListener('click', () => navigateTo(ch.next.id));
      els.chapterSpecialCta.appendChild(b);
    } else if (!ch.next) {
      els.chapterSpecialCta.classList.remove('hidden');
      const a = document.createElement('a');
      a.className = 'cta-btn cta-primary';
      a.href = '../';
      a.textContent = '🗺 回到 2.5D 戰略沙盤重溫戰局';
      els.chapterSpecialCta.appendChild(a);
    } else {
      els.chapterSpecialCta.classList.add('hidden');
    }

    markRead(ch.id);
    const shouldRestore = typeof restoreRatio === 'number' && restoreRatio > 0.01;
    state.progress.lastChapterId = ch.id;
    state.progress.scrollRatio = shouldRestore ? restoreRatio : 0;
    safeWriteJson(PROGRESS_KEY, state.progress);

    if (shouldRestore) {
      state.restoringScroll = true;
      requestAnimationFrame(() => {
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        window.scrollTo({ top: Math.round(maxScroll * restoreRatio), behavior: 'auto' });
        els.progressBar.style.width = `${(restoreRatio * 100).toFixed(1)}%`;
        setTimeout(() => { state.restoringScroll = false; }, 120);
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
      els.progressBar.style.width = '0%';
    }

    prefetchChapter(ch.next ? ch.next.id : null);
  } catch (err) {
    showError(err.message || '載入章節失敗，請稍後再試。');
  }
}

function navigateTo(hashId, restoreRatio = null) {
  const target = hashId ? `#${hashId}` : '#home';
  if (location.hash === target) {
    if (hashId) openChapter(hashId, restoreRatio);
    else showHome();
  } else {
    state.pendingRestore = { id: hashId, ratio: restoreRatio };
    location.hash = target;
  }
}

function handleHashChange() {
  const raw = (location.hash || '').replace(/^#/, '').trim();
  if (!raw || raw === 'home') {
    showHome();
    return;
  }
  if (!state.chapterIndex.has(raw)) {
    showHome();
    return;
  }
  let ratio = null;
  if (state.pendingRestore && state.pendingRestore.id === raw) {
    ratio = state.pendingRestore.ratio;
    state.pendingRestore = null;
  }
  openChapter(raw, ratio);
}

function bindEvents() {
  els.btnHome.addEventListener('click', () => navigateTo('home'));
  els.btnToc.addEventListener('click', () => setTocOpen(!els.tocDrawer.classList.contains('open')));
  els.btnNavToc.addEventListener('click', () => setTocOpen(true));
  els.btnTocClose.addEventListener('click', () => setTocOpen(false));
  els.tocBackdrop.addEventListener('click', () => setTocOpen(false));

  els.btnSettings.addEventListener('click', (e) => {
    e.stopPropagation();
    setSettingsOpen(els.settingsPopover.classList.contains('hidden'));
  });
  els.settingsPopover.addEventListener('click', (e) => e.stopPropagation());
  document.addEventListener('click', () => setSettingsOpen(false));

  document.querySelectorAll('.set-group').forEach((group) => {
    const key = group.getAttribute('data-pref');
    if (key === 'zh') return;
    group.querySelectorAll('.set-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.prefs[key] = btn.getAttribute('data-value');
        safeWriteJson(PREFS_KEY, state.prefs);
        applyPrefs();
      });
    });
  });

  document.querySelectorAll('.toc-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.tocBookId = tab.getAttribute('data-book');
      renderTocList();
    });
  });

  els.tocSearch.addEventListener('input', renderTocList);

  els.btnStart.addEventListener('click', () => navigateTo('part1-01'));
  els.btnResume.addEventListener('click', () => {
    if (state.progress.lastChapterId) {
      navigateTo(state.progress.lastChapterId, state.progress.scrollRatio);
    }
  });

  window.addEventListener('hashchange', handleHashChange);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      setTocOpen(false);
      setSettingsOpen(false);
      return;
    }
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (!state.currentChapter) return;
    if (e.key === 'ArrowLeft' && state.currentChapter.prev) {
      navigateTo(state.currentChapter.prev.id);
    } else if (e.key === 'ArrowRight' && state.currentChapter.next) {
      navigateTo(state.currentChapter.next.id);
    }
  });
}

async function init() {
  applyPrefs();
  initZhController();
  bindEvents();

  if (location.protocol === 'file:') {
    showError('瀏覽器安全限制無法在 file:// 模式下讀取章節 JSON。請改用線上網址（https://linenl092-sys.github.io/six-year-war-3d/novel/）或啟動本機 HTTP 伺服器開啟。');
    return;
  }

  try {
    const resp = await fetch('./manifest.json');
    if (!resp.ok) throw new Error(`無法讀取目錄索引（HTTP ${resp.status}）`);
    const manifest = await resp.json();
    state.manifest = manifest;

    for (const book of manifest.books) {
      for (const act of book.acts) {
        for (const ch of act.chapters) {
          state.chapterIndex.set(ch.id, {
            bookId: book.id,
            bookLabel: book.label,
            actTitle: act.title,
            number: ch.number,
            title: ch.title,
            charCount: ch.charCount,
          });
        }
      }
    }

    renderBooksHome();
    handleHashChange();
  } catch (err) {
    showError(err.message || '初始化閱讀器失敗。');
  }
}

init();
