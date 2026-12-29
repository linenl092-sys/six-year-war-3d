import test from 'node:test';
import assert from 'node:assert/strict';

import { WG_SCENARIOS } from '../src/wargameScenarios.js';
import {
  WG_CITIES,
  WG_ADJ,
  WG_V55_NEW_CITY_IDS,
  WG_REP_STABILIZER_BONUS,
  WG_FACTION_BASE_UNIT_CAP,
  WG_WAR_FOUNDRY_CAP_BONUS,
  WG_WAR_FOUNDRY_IP_BONUS,
  WG_MAGIC_BASE_RATE
} from '../src/wargameData.js';
import { NATION_POLYGONS } from '../src/state.js';
import { isPointInPolygon } from '../src/geo.js';
import { WargameEngine, WARGAME_SAVE_VERSION } from '../src/wargameEngine.js';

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

test('v5.5 41 節點陸地與拓撲完整性、聯軍高 IP 與兩姑寺精銳加成', () => {
  assert.equal(WG_CITIES.length, 41);
  assert.equal(WG_V55_NEW_CITY_IDS.size, 6);

  let coaIp = 0;
  let repIp = 0;
  for (const c of WG_CITIES) {
    assert.ok((WG_ADJ[c.id] || []).length >= 1, `節點 ${c.id} 為孤點`);
    const polys = NATION_POLYGONS[c.nationId] || [];
    assert.equal(
      polys.some((p) => isPointInPolygon(c.coords, p)),
      true,
      `節點 ${c.id} 落於所屬國家 ${c.nationId} 多邊形之外`
    );
    const yieldIp = (c.baseIp || 0) + (c.resourceBonus || 0);
    if (c.initialOwner === 'coalition') coaIp += yieldIp;
    else if (c.initialOwner === 'republic') repIp += yieldIp;
  }

  assert.ok(coaIp >= 130, `聯軍開局毛 IP 應 >= 130，實得 ${coaIp}`);
  assert.ok(coaIp / repIp >= 2.2, '聯軍開局 IP 應顯著高於兩姑寺以支撐非對稱對抗');
  assert.ok(WG_REP_STABILIZER_BONUS.trainAtk >= 0.25);
  assert.ok(WG_REP_STABILIZER_BONUS.defBonus >= 0.20);
});

test('v5.5 四代魔法威脅條、反空間抑制塔與佔領區合成兵工廠持久戰機制', () => {
  const engine = new WargameEngine({ storage: createMemoryStorage() });
  engine.reset('republic_vs_ai', 404, { scenarioId: 'grand_campaign' });
  assert.equal(engine.isMagicThreatEnabled(), true);
  assert.equal(engine.getMagicThreatInfo().threat, 0);

  // 推進一輪回兩姑寺回合，威脅應上升 WG_MAGIC_BASE_RATE
  engine.endTurn();
  engine.endTurn();
  assert.equal(engine.state.turn, 2);
  assert.equal(engine.getMagicThreatInfo().threat, WG_MAGIC_BASE_RATE);

  // 模擬攻陷索菲維亞觸發首次重鎮壓制 (-12% 並減速 -1.5%)
  engine.state.magicThreat = 30;
  engine._handleCityStructureLossAndMagic('sofiavia', 'republic');
  engine.state.cityOwners.sofiavia = 'republic';
  engine.recomputeSupply();
  assert.equal(engine.state.magicThreat, 18);
  assert.equal(engine.getMagicThreatInfo().keyCitiesHeld, 1);

  // 建造反空間抑制塔：即刻削 -10%、減速 -3%、庇護鄰接 1 格且免疫 100% 即死敗北
  engine.state.ip.republic = 200;
  engine.state.magicThreat = 60;
  const pyRes = engine.executeEngineer('build_null_pylon', 'yindong', 'republic');
  assert.equal(pyRes.ok, true);
  assert.equal(engine.state.magicThreat, 50);
  assert.equal(engine.isCityProtectedByNullPylon('yindong'), true);
  assert.equal(engine.isCityProtectedByNullPylon('erna'), true);
  assert.equal(engine.getMagicThreatInfo().immuneToDeterrence, true);

  // 即使威脅達 100%，有抑制塔也不會觸發即死敗北
  engine.state.magicThreat = 100;
  engine.state.magicMaxStreak = 3;
  assert.equal(engine._checkVictory(), null);

  // 失城後抑制塔應遭到摧毀
  engine._handleCityStructureLossAndMagic('yindong', 'coalition');
  assert.equal(engine.getNullPylonCount(), 0);

  // 建造佔領區合成兵工廠：+8 IP、可徵兵、編制上限 +2、失城損毀
  const baseCap = engine.getFactionUnitCap('republic');
  assert.equal(baseCap, WG_FACTION_BASE_UNIT_CAP.republic);
  engine.state.cityOwners.op_heiquan = 'republic';
  engine.recomputeSupply();
  const ipBefore = engine.getCityIpYield('op_heiquan');
  const wfRes = engine.executeEngineer('build_war_foundry', 'op_heiquan', 'republic');
  assert.equal(wfRes.ok, true);
  assert.equal(engine.getCityIpYield('op_heiquan'), ipBefore + WG_WAR_FOUNDRY_IP_BONUS);
  assert.equal(engine.getFactionUnitCap('republic'), baseCap + WG_WAR_FOUNDRY_CAP_BONUS);
  assert.equal(engine.canRecruitAt('op_heiquan', 'infantry', 'republic').ok, true);

  engine._handleCityStructureLossAndMagic('op_heiquan', 'coalition');
  assert.equal(engine.getWarFoundryCount(), 0);
  assert.equal(engine.getFactionUnitCap('republic'), baseCap);
});

test('v5.5 存檔序列化往返與 v54 舊存檔自動補齊 6 座新陣地', () => {
  const engine = new WargameEngine({ storage: createMemoryStorage() });
  engine.reset('republic_vs_ai', 505, { scenarioId: 'grand_campaign' });
  engine.state.ip.republic = 200;
  engine.state.magicThreat = 42;
  engine.executeEngineer('build_null_pylon', 'erna', 'republic');
  engine.state.cityOwners.op_heiquan = 'republic';
  engine.recomputeSupply();
  engine.executeEngineer('build_war_foundry', 'op_heiquan', 'republic');

  const snap55 = engine.serializeState();
  assert.equal(snap55.version, WARGAME_SAVE_VERSION);
  const restored55 = new WargameEngine({ storage: createMemoryStorage() });
  assert.equal(restored55.loadSerializedState(snap55).ok, true);
  assert.equal(restored55.getNullPylonCount(), 1);
  assert.equal(restored55.getWarFoundryCount(), 1);
  assert.equal(restored55.state.magicThreat, 32);

  // 模擬 v54 舊存檔（不含 6 座新增紫點陣地）
  const snap54 = JSON.parse(JSON.stringify(snap55));
  snap54.version = 54;
  for (const id of WG_V55_NEW_CITY_IDS) {
    delete snap54.cities[id];
  }
  const restored54 = new WargameEngine({ storage: createMemoryStorage() });
  const r54 = restored54.loadSerializedState(snap54);
  assert.equal(r54.ok, true, r54.reason);
  for (const id of WG_V55_NEW_CITY_IDS) {
    assert.equal(restored54.state.cityOwners[id], 'coalition');
  }
});
