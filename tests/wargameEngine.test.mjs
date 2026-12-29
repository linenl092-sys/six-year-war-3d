import test from 'node:test';
import assert from 'node:assert/strict';

import { WG_SCENARIOS } from '../src/wargameScenarios.js';
import { WargameEngine } from '../src/wargameEngine.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); }
  };
}

test('8 場戰役劇本全數可正常載入且單位皆位於活躍城市', () => {
  assert.equal(WG_SCENARIOS.length, 8);
  const storage = createMemoryStorage();

  for (const sc of WG_SCENARIOS) {
    const engine = new WargameEngine({ storage });
    engine.reset('republic_vs_ai', 12345, { scenarioId: sc.id });
    assert.equal(engine.state.scenarioId, sc.id);

    const activeCities = engine.getActiveCities();
    assert.ok(activeCities.length > 0, `劇本 ${sc.id} 無活躍城市`);

    for (const u of engine.state.units) {
      assert.equal(
        engine.isCityActive(u.cityId),
        true,
        `劇本 ${sc.id} 單位 ${u.id} 位於非活躍城市 ${u.cityId}`
      );
    }

    if (sc.id === 'tut_whitewater') {
      const tut = engine.getTutorialState();
      assert.ok(tut && tut.active === true);
    }

    if (sc.id === 'scen_strait') {
      for (const u of engine.state.units.filter((x) => x.type === 'fleet')) {
        const reach = engine.getReachableTargets(u.id);
        assert.equal(
          (reach.bombard || []).includes('malvi'),
          false,
          'scen_strait 艦隊砲擊目標不可洩漏非活躍城市 malvi'
        );
      }
    }
  }
});

test('戰鬥勝率預覽計算無 NaN 且欄位合理', () => {
  const engine = new WargameEngine({ storage: createMemoryStorage() });
  engine.reset('republic_vs_ai', 2026, { scenarioId: 'grand_campaign' });

  let tested = false;
  for (const u of engine.getUnitsByFaction('republic')) {
    const reach = engine.getReachableTargets(u.id);
    if (reach.attack?.length) {
      const target = reach.attack[0];
      const targetId = typeof target === 'string' ? target : target.cityId;
      const prev = engine.previewCombat(u.id, targetId, typeof target === 'object' ? target : null);
      assert.ok(prev);
      assert.ok(Number.isFinite(prev.winPct) && prev.winPct >= 0 && prev.winPct <= 100);
      assert.ok(Number.isFinite(prev.estAtkLoss) && Number.isFinite(prev.estDefLoss));
      assert.ok(Number.isFinite(prev.estAtkRemaining) && Number.isFinite(prev.estDefRemaining));
      tested = true;
      break;
    }
  }
  assert.equal(tested, true, 'grand_campaign 開局應至少有 1 個可攻擊預覽目標');
});

test('回合推進、悔棋 (Undo)、AI 回合與勝負判定正常', () => {
  const engine = new WargameEngine({ storage: createMemoryStorage() });
  engine.reset('republic_vs_ai', 888, { scenarioId: 'tut_whitewater' });

  const repUnit = engine.getUnitsByFaction('republic')[0];
  assert.ok(repUnit);
  const startCity = repUnit.cityId;
  const reach = engine.getReachableTargets(repUnit.id);
  const moveTarget = reach.move?.[0];
  if (moveTarget) {
    engine.pushUndoSnapshot('測試移動');
    const mv = engine.executeUnitAction(repUnit.id, 'move', moveTarget);
    assert.equal(mv.ok, true);
    assert.equal(engine.getUnitById(repUnit.id).cityId, moveTarget);

    const undo = engine.undoLastAction();
    assert.equal(undo.ok, true);
    assert.equal(engine.getUnitById(repUnit.id).cityId, startCity);
  }

  const endRes = engine.endTurn();
  assert.equal(endRes.ok, true);
  assert.equal(engine.state.activeFaction, 'coalition');

  const aiRes = engine.runAiTurn('coalition');
  assert.ok(aiRes && typeof aiRes === 'object');
  assert.equal(engine.state.activeFaction, 'republic');
  assert.ok(engine.state.turn >= 2);

  // 勝負判定：移除兩姑寺全軍應判定聯軍獲勝
  engine.state.units = engine.state.units.filter((u) => u.faction !== 'republic');
  const vic = engine._checkVictory();
  assert.ok(vic);
  assert.equal(vic.winner, 'coalition');
});
