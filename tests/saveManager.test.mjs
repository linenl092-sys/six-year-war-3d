import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SAVE_SLOT_IDS,
  listSaveSlots,
  saveToSlot,
  loadFromSlot,
  deleteSaveSlot,
  loadCampaignProgress,
  markScenarioCleared
} from '../src/saveManager.js';
import { GameEngine } from '../src/gameEngine.js';
import { WargameEngine } from '../src/wargameEngine.js';

function createMockStorage({ failSet = false } = {}) {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => {
      if (failSet) throw new Error('QuotaExceededError');
      store.set(k, String(v));
    },
    removeItem: (k) => { store.delete(k); },
    clear: () => { store.clear(); },
    _raw: store
  };
}

function withGlobalLocalStorage(mock, fn) {
  const prevDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: mock
  });
  try {
    return fn();
  } finally {
    if (prevDesc) {
      Object.defineProperty(globalThis, 'localStorage', prevDesc);
    } else {
      delete globalThis.localStorage;
    }
  }
}

test('多槽存檔、列表、讀檔、刪除與預設 globalThis.localStorage mock 路徑', () => {
  const mock = createMockStorage();
  withGlobalLocalStorage(mock, () => {
    assert.deepEqual(SAVE_SLOT_IDS, ['auto', 'slot1', 'slot2', 'slot3']);
    const initial = listSaveSlots('wargame');
    assert.equal(initial.length, 4);
    assert.equal(initial.every((s) => !s.exists), true);

    const saved = saveToSlot(
      'wargame',
      'slot1',
      { version: 54, turn: 3 },
      { label: '白水測試', summary: '第 3 回合' }
    );
    assert.equal(saved.ok, true);

    const loaded = loadFromSlot('wargame', 'slot1');
    assert.equal(loaded.ok, true);
    assert.equal(loaded.record.label, '白水測試');
    assert.equal(loaded.payload.turn, 3);

    const listed = listSaveSlots('wargame');
    assert.equal(listed.find((s) => s.slotId === 'slot1').exists, true);

    assert.equal(deleteSaveSlot('wargame', 'slot1'), true);
    assert.equal(loadFromSlot('wargame', 'slot1').ok, false);
  });
});

test('舊版 auto 鍵相容讀取與戰役通關進度追蹤', () => {
  const mock = createMockStorage();
  mock.setItem('sixYearWar_wargameSave_v53', JSON.stringify({
    version: 53,
    turn: 5,
    activeFaction: 'republic'
  }));
  const loaded = loadFromSlot('wargame', 'auto', mock);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.payload.turn, 5);
  assert.match(loaded.record.summary, /第 5 回合/);

  markScenarioCleared('tut_whitewater', { turn: 4, winner: 'republic' }, mock);
  markScenarioCleared('tut_whitewater', { turn: 3, winner: 'republic' }, mock);
  const prog = loadCampaignProgress(mock);
  assert.equal(prog.tut_whitewater.cleared, true);
  assert.equal(prog.tut_whitewater.bestTurn, 3);
});

test('GameEngine 與 WargameEngine 存檔序列化往返與 Undo 驗證', () => {
  const mock = createMockStorage();

  const ge = new GameEngine({ difficulty: 'standard', storage: mock });
  ge.selectDoctrine('doc_military');
  ge.pushPlanUndo('測試');
  ge.setIndustryAllocation('ammo', 60);
  const savedDir = saveToSlot('director', 'slot2', ge.serializeState(), { label: '總署槽2' }, mock);
  assert.equal(savedDir.ok, true);

  const ge2 = new GameEngine({ difficulty: 'standard', storage: mock });
  const loadedDir = loadFromSlot('director', 'slot2', mock);
  assert.equal(loadedDir.ok, true);
  assert.equal(ge2.loadSerializedState(loadedDir.payload).ok, true);
  assert.equal(ge2.state.doctrine, 'doc_military');
  assert.equal(ge.undoLastPlanAction().ok, true);

  const we = new WargameEngine({ storage: mock });
  we.reset('republic_vs_ai', 777, { scenarioId: 'scen_whitewater' });
  const savedWg = saveToSlot('wargame', 'slot3', we.serializeState(), { label: '戰棋槽3' }, mock);
  assert.equal(savedWg.ok, true);

  const we2 = new WargameEngine({ storage: mock });
  const loadedWg = loadFromSlot('wargame', 'slot3', mock);
  assert.equal(loadedWg.ok, true);
  assert.equal(we2.loadSerializedState(loadedWg.payload).ok, true);
  assert.equal(we2.state.scenarioId, 'scen_whitewater');
});

test('損毀資料、無效槽位與儲存配額例外容錯', () => {
  const mock = createMockStorage();

  // 非法 JSON / 空字串 / 缺少 payload
  mock.setItem('sixYearWar_slot_wargame_slot1', '{bad json');
  mock.setItem('sixYearWar_slot_wargame_slot2', '');
  mock.setItem('sixYearWar_slot_wargame_slot3', JSON.stringify({ foo: 'bar' }));

  assert.equal(loadFromSlot('wargame', 'slot1', mock).ok, false);
  assert.equal(loadFromSlot('wargame', 'slot2', mock).ok, false);
  assert.equal(loadFromSlot('wargame', 'slot3', mock).ok, false);
  assert.equal(loadFromSlot('invalid_mode', 'slot1', mock).ok, false);
  assert.equal(loadFromSlot('wargame', 'slot99', mock).ok, false);
  assert.equal(saveToSlot('wargame', 'slot1', null, {}, mock).ok, false);

  // 模擬寫入容量爆滿例外
  const fullMock = createMockStorage({ failSet: true });
  const res = saveToSlot('wargame', 'slot1', { version: 54 }, {}, fullMock);
  assert.equal(res.ok, false);

  // 毀損之引擎 payload
  const ge = new GameEngine({ storage: mock });
  assert.equal(ge.loadSerializedState({ broken: true }).ok, false);
  const we = new WargameEngine({ storage: mock });
  assert.equal(we.loadSerializedState({ broken: true }).ok, false);
});
