import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { EVENT_CARDS } from '../src/gameData.js';
import { GameEngine } from '../src/gameEngine.js';
import {
  pickDirectorAiDoctrine,
  resolveDirectorAiEvent,
  planDirectorAiTurn
} from '../src/gameAI.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function makeRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); }
  };
}

function sumSeats(engine) {
  return Object.values(engine.state.parliament?.seats || {}).reduce((acc, v) => acc + v, 0);
}

test('三種難度初始化正常且議會席次恆為 160 席', () => {
  const storage = createMemoryStorage();
  for (const diff of ['standard', 'iron', 'inferno']) {
    const engine = new GameEngine({ difficulty: diff, rng: makeRng(100), storage });
    assert.equal(engine.state.turn, 1);
    assert.equal(engine.state.difficulty, diff);
    assert.equal(sumSeats(engine), 160);
    assert.ok(engine.getActiveUnits().length >= 1);
    assert.ok(Object.keys(engine.state.theaters).length > 0);
  }
});

test('內政產能分配總和恆為 100、流派定調與規劃復原 (Undo) 正常', () => {
  const engine = new GameEngine({ difficulty: 'standard', rng: makeRng(202), storage: createMemoryStorage() });

  engine.setIndustryAllocation('ammo', 55);
  const ind = engine.state.industry;
  assert.equal(ind.ammo + ind.equipment + ind.civil, 100);

  const docRes = engine.selectDoctrine('doc_technocrat');
  assert.equal(docRes.ok, true);
  assert.equal(engine.state.doctrine, 'doc_technocrat');

  const beforeRation = engine.state.breadRation;
  engine.pushPlanUndo('調整配給');
  engine.setBreadRation(beforeRation === 'extreme' ? 'generous' : 'extreme');
  assert.notEqual(engine.state.breadRation, beforeRation);
  const undoRes = engine.undoLastPlanAction();
  assert.equal(undoRes.ok, true);
  assert.equal(engine.state.breadRation, beforeRation);
});

test('開局 160 席議會表決完整流程', () => {
  const engine = new GameEngine({ difficulty: 'standard', rng: makeRng(303), storage: createMemoryStorage() });
  const ev = engine.getCurrentEvent();
  assert.ok(ev && ev.isParliamentVote);

  const fc = engine.computeParliamentForecast(ev);
  assert.ok(fc && Number.isFinite(fc.forSeats) && Number.isFinite(fc.againstSeats) && Number.isFinite(fc.abstainSeats));
  assert.equal(fc.forSeats + fc.againstSeats + fc.abstainSeats, 160);

  if (ev.choices?.length) {
    const sel = engine.selectVoteChoice(ev.choices[0].id);
    assert.equal(sel.ok, true);
  }

  const castRes = engine.castParliamentVote();
  assert.equal(castRes.ok, true);
  assert.ok(engine.state.parliament.lastVoteResult);

  engine.dismissVoteResult();
  assert.equal(engine.state.parliament.lastVoteResult, null);
  assert.equal(sumSeats(engine), 160);
});

test('72 張分支事件卡完整度驗證與多局 24 季 AI 模擬觸發', () => {
  assert.equal(EVENT_CARDS.length, 72);
  const ids = new Set();
  for (const ev of EVENT_CARDS) {
    assert.ok(ev.id && typeof ev.id === 'string');
    assert.equal(ids.has(ev.id), false, `重複事件 ID: ${ev.id}`);
    ids.add(ev.id);
    assert.ok(Array.isArray(ev.choices) && ev.choices.length >= 1, `事件缺少選項: ${ev.id}`);
  }

  const triggeredIds = new Set();
  for (let run = 0; run < 2; run++) {
    const engine = new GameEngine({
      difficulty: 'standard',
      rng: makeRng(1000 + run * 97),
      storage: createMemoryStorage()
    });
    const docId = pickDirectorAiDoctrine(engine, run === 0 ? 'technocrat' : 'youth');
    engine.selectDoctrine(docId);

    for (let step = 0; step < 80 && !engine.state.ending; step++) {
      if (engine.state.parliament?.lastVoteResult) {
        engine.dismissVoteResult();
      }
      const ev = engine.getCurrentEvent();
      if (ev) {
        triggeredIds.add(ev.id);
        const r = resolveDirectorAiEvent(engine, docId);
        assert.equal(r.ok, true, `事件無法決策: ${ev.id}`);
        continue;
      }
      planDirectorAiTurn(engine, docId);
      const exec = engine.executeTurn();
      assert.equal(exec.ok, true, `回合執行失敗: ${exec.reason}`);
      const s = engine.state;
      for (const k of ['oil', 'ammo', 'grain', 'stability', 'inflation', 'magicThreat', 'troops']) {
        assert.ok(Number.isFinite(s[k]), `狀態欄位 ${k} 出現 NaN/Infinity（run=${run}, turn=${s.turn}）`);
      }
      assert.equal(sumSeats(engine), 160);
    }
  }

  assert.ok(triggeredIds.size >= 8, `2 局模擬至少應觸發 8 張以上事件，實得 ${triggeredIds.size}`);
});

test('防止 f346534 回歸：事件待處理期間 executeTurn 必被阻擋且觀戰暫停會重置事件鎖', () => {
  const engine = new GameEngine({ difficulty: 'standard', rng: makeRng(555), storage: createMemoryStorage() });
  assert.ok(engine.getCurrentEvent(), '開局應有待裁示事件');

  const blocked = engine.executeTurn();
  assert.equal(blocked.ok, false);
  assert.equal(engine.state.turn, 1);

  const docId = pickDirectorAiDoctrine(engine, 'technocrat');
  engine.selectDoctrine(docId);
  const res = resolveDirectorAiEvent(engine, docId);
  assert.equal(res.ok, true);
  if (engine.state.parliament?.lastVoteResult) {
    engine.dismissVoteResult();
  }
  while (engine.getCurrentEvent()) {
    resolveDirectorAiEvent(engine, docId);
    if (engine.state.parliament?.lastVoteResult) engine.dismissVoteResult();
  }

  const okExec = engine.executeTurn();
  assert.equal(okExec.ok, true);
  assert.equal(engine.state.turn, 2);

  // 驗證觀戰計時器重置函式確實清除 announcedEventId 且事件分支不穿透至 executeTurn
  const mainSrc = fs.readFileSync(path.join(rootDir, 'src', 'main.js'), 'utf8');
  const specFile = path.join(rootDir, 'src', 'modeController.js');
  const srcToCheck = fs.existsSync(specFile)
    ? fs.readFileSync(specFile, 'utf8')
    : mainSrc;
  assert.match(srcToCheck, /announcedEventId\s*=\s*null|directorSpecAnnouncedEventId\s*=\s*null/);
  assert.match(srcToCheck, /if\s*\(\s*ev\s*\)\s*\{[\s\S]{0,1200}return;/);
});
