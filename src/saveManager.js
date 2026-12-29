// v7.5 統一多槽存檔管理模組（戰棋與總署長共用）
// 支援 auto + slot1..slot3，網頁端寫入 localStorage（並向後相容舊鍵），Electron 桌面端雙寫本機 saves/ 目錄

export const SAVE_SLOT_IDS = ['auto', 'slot1', 'slot2', 'slot3'];

const SLOT_DEFAULT_NAMES = {
  auto: '自動存檔',
  slot1: '存檔槽 1',
  slot2: '存檔槽 2',
  slot3: '存檔槽 3'
};

const LEGACY_AUTO_KEYS = {
  wargame: 'sixYearWar_wargameSave_v53',
  director: 'sixYearWar_directorSave_v38'
};

export const WG_CAMPAIGN_PROGRESS_KEY = 'sixYearWar_wgCampaignProgress_v1';

function getStorage() {
  try {
    return typeof globalThis !== 'undefined' && globalThis.localStorage
      ? globalThis.localStorage
      : null;
  } catch {
    return null;
  }
}

function getDesktopBridge() {
  try {
    if (typeof window !== 'undefined' && window.sixYearWarDesktop?.isDesktop) {
      return window.sixYearWarDesktop;
    }
  } catch {
    // 忽略非瀏覽器環境例外
  }
  return null;
}

function slotStorageKey(mode, slotId) {
  return `sixYearWar_slot_${mode}_${slotId}`;
}

function desktopSlotKey(mode, slotId) {
  return `${mode}_${slotId}`;
}

function isValidMode(mode) {
  return mode === 'wargame' || mode === 'director';
}

function isValidSlotId(slotId) {
  return SAVE_SLOT_IDS.includes(slotId);
}

function safeParseJson(text) {
  if (!text || typeof text !== 'string') return null;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function buildRecordFromLegacy(mode, rawPayload) {
  if (!rawPayload || typeof rawPayload !== 'object') return null;
  const savedAt = Number.isFinite(rawPayload.savedAt) ? rawPayload.savedAt : Date.now();
  let summary = '';
  if (mode === 'wargame') {
    const turn = Number.isFinite(rawPayload.turn) ? rawPayload.turn : 1;
    const fac = rawPayload.activeFaction === 'coalition' ? '反白族聯軍' : '兩姑寺共和國';
    summary = `第 ${turn} 回合 · ${fac}`;
  } else {
    const turn = Number.isFinite(rawPayload.state?.turn) ? rawPayload.state.turn : 1;
    const y = Math.floor((turn - 1) / 4) + 1;
    const q = ((turn - 1) % 4) + 1;
    summary = `第 ${y} 年 Q${q}（T${turn}）`;
  }
  return {
    slotId: 'auto',
    mode,
    label: SLOT_DEFAULT_NAMES.auto,
    savedAt,
    summary,
    payload: rawPayload
  };
}

function readSlotRecord(mode, slotId, storage = getStorage()) {
  if (!isValidMode(mode) || !isValidSlotId(slotId) || !storage || typeof storage.getItem !== 'function') {
    return null;
  }
  try {
    const rec = safeParseJson(storage.getItem(slotStorageKey(mode, slotId)));
    if (rec && rec.payload && typeof rec.payload === 'object') {
      return {
        slotId,
        mode,
        label: typeof rec.label === 'string' && rec.label.trim() ? rec.label.trim() : SLOT_DEFAULT_NAMES[slotId],
        savedAt: Number.isFinite(rec.savedAt) ? rec.savedAt : 0,
        summary: typeof rec.summary === 'string' ? rec.summary : '',
        payload: rec.payload
      };
    }
    if (slotId === 'auto' && LEGACY_AUTO_KEYS[mode]) {
      const legacyPayload = safeParseJson(storage.getItem(LEGACY_AUTO_KEYS[mode]));
      if (legacyPayload) return buildRecordFromLegacy(mode, legacyPayload);
    }
    return null;
  } catch {
    return null;
  }
}

export function formatSaveTimestamp(ts) {
  if (!Number.isFinite(ts) || ts <= 0) return '—';
  try {
    const d = new Date(ts);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${mm}/${dd} ${hh}:${mi}`;
  } catch {
    return '—';
  }
}

export function isDesktopSaveAvailable() {
  return Boolean(getDesktopBridge());
}

export function listSaveSlots(mode, storage = getStorage()) {
  if (!isValidMode(mode)) return [];
  return SAVE_SLOT_IDS.map((slotId) => {
    const rec = readSlotRecord(mode, slotId, storage);
    return {
      slotId,
      isAuto: slotId === 'auto',
      defaultName: SLOT_DEFAULT_NAMES[slotId],
      label: rec ? rec.label : SLOT_DEFAULT_NAMES[slotId],
      savedAt: rec ? rec.savedAt : null,
      summary: rec ? rec.summary : '',
      exists: Boolean(rec)
    };
  });
}

export function saveToSlot(mode, slotId, payload, { label = '', summary = '' } = {}, storage = getStorage()) {
  if (!isValidMode(mode) || !isValidSlotId(slotId)) {
    return { ok: false, reason: '無效的存檔槽位' };
  }
  if (!payload || typeof payload !== 'object') {
    return { ok: false, reason: '存檔內容無效' };
  }
  const cleanLabel = (typeof label === 'string' && label.trim())
    ? label.trim().slice(0, 32)
    : SLOT_DEFAULT_NAMES[slotId];
  const record = {
    slotId,
    mode,
    label: cleanLabel,
    savedAt: Date.now(),
    summary: typeof summary === 'string' ? summary.slice(0, 80) : '',
    payload
  };

  let localOk = false;
  if (storage && typeof storage.setItem === 'function') {
    try {
      const json = JSON.stringify(record);
      storage.setItem(slotStorageKey(mode, slotId), json);
      if (slotId === 'auto' && LEGACY_AUTO_KEYS[mode]) {
        storage.setItem(LEGACY_AUTO_KEYS[mode], JSON.stringify(payload));
      }
      localOk = true;
    } catch {
      localOk = false;
    }
  }

  const desktop = getDesktopBridge();
  if (desktop && typeof desktop.writeSave === 'function') {
    Promise.resolve(desktop.writeSave(desktopSlotKey(mode, slotId), record)).catch(() => {});
  }

  return localOk
    ? { ok: true, record }
    : { ok: false, reason: '瀏覽器儲存空間不足或受限' };
}

export function loadFromSlot(mode, slotId, storage = getStorage()) {
  if (!isValidMode(mode) || !isValidSlotId(slotId)) {
    return { ok: false, record: null, payload: null, reason: '無效的存檔槽位' };
  }
  const rec = readSlotRecord(mode, slotId, storage);
  if (!rec) {
    return { ok: false, record: null, payload: null, reason: '此槽位尚無存檔' };
  }
  return { ok: true, record: rec, payload: rec.payload, reason: '' };
}

export function deleteSaveSlot(mode, slotId, storage = getStorage()) {
  if (!isValidMode(mode) || !isValidSlotId(slotId)) return false;
  let ok = false;
  if (storage && typeof storage.removeItem === 'function') {
    try {
      storage.removeItem(slotStorageKey(mode, slotId));
      if (slotId === 'auto' && LEGACY_AUTO_KEYS[mode]) {
        storage.removeItem(LEGACY_AUTO_KEYS[mode]);
      }
      ok = true;
    } catch {
      ok = false;
    }
  }
  const desktop = getDesktopBridge();
  if (desktop && typeof desktop.deleteSave === 'function') {
    Promise.resolve(desktop.deleteSave(desktopSlotKey(mode, slotId))).catch(() => {});
  }
  return ok;
}

/**
 * Electron 桌面版啟動時：將本機 saves/ 目錄中的較新存檔同步回 localStorage
 */
export async function syncDesktopSavesToLocal(storage = getStorage()) {
  const desktop = getDesktopBridge();
  if (!desktop || typeof desktop.listSaves !== 'function' || typeof desktop.readSave !== 'function') {
    return { synced: 0 };
  }
  if (!storage || typeof storage.setItem !== 'function') return { synced: 0 };

  let synced = 0;
  try {
    const list = await desktop.listSaves();
    if (!Array.isArray(list)) return { synced: 0 };
    for (const item of list) {
      const slotName = typeof item === 'string' ? item : item?.slot || item?.name;
      if (!slotName || typeof slotName !== 'string') continue;
      const m = /^(wargame|director)_(auto|slot1|slot2|slot3)$/.exec(slotName.replace(/\.json$/i, ''));
      if (!m) continue;
      const [, mode, slotId] = m;
      const raw = await desktop.readSave(desktopSlotKey(mode, slotId));
      const rec = typeof raw === 'string' ? safeParseJson(raw) : (raw && typeof raw === 'object' ? raw : null);
      if (!rec || !rec.payload || typeof rec.payload !== 'object') continue;
      const localRec = readSlotRecord(mode, slotId, storage);
      const remoteTs = Number.isFinite(rec.savedAt) ? rec.savedAt : 0;
      const localTs = Number.isFinite(localRec?.savedAt) ? localRec.savedAt : -1;
      if (!localRec || remoteTs > localTs) {
        storage.setItem(slotStorageKey(mode, slotId), JSON.stringify(rec));
        if (slotId === 'auto' && LEGACY_AUTO_KEYS[mode]) {
          storage.setItem(LEGACY_AUTO_KEYS[mode], JSON.stringify(rec.payload));
        }
        synced++;
      }
    }
  } catch {
    // 桌面同步失敗時維持 localStorage 正常運作
  }
  return { synced };
}

export function loadCampaignProgress(storage = getStorage()) {
  if (!storage || typeof storage.getItem !== 'function') return {};
  try {
    const parsed = safeParseJson(storage.getItem(WG_CAMPAIGN_PROGRESS_KEY));
    return parsed || {};
  } catch {
    return {};
  }
}

export function markScenarioCleared(scenarioId, { turn = 1, winner = 'republic' } = {}, storage = getStorage()) {
  if (!scenarioId || !storage || typeof storage.setItem !== 'function') return {};
  const progress = loadCampaignProgress(storage);
  const prev = progress[scenarioId];
  const bestTurn = prev?.bestTurn ? Math.min(prev.bestTurn, Math.max(1, Math.floor(turn))) : Math.max(1, Math.floor(turn));
  progress[scenarioId] = {
    cleared: true,
    winner,
    bestTurn,
    clearedAt: Date.now()
  };
  try {
    storage.setItem(WG_CAMPAIGN_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // 忽略儲存配額限制
  }
  return progress;
}
