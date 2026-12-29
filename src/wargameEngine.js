// 《東大陸輕戰棋》v5.2 純邏輯回合制戰棋引擎（零 DOM / Three.js 依賴）
import {
  WG_FACTIONS,
  WG_MODE_BY_ID,
  WG_TERRAIN_META,
  WG_UNIT_TYPES,
  WG_CITIES,
  WG_CITY_BY_ID,
  WG_EDGES,
  WG_ADJ,
  WG_SUPPLY_SOURCES,
  WG_REPUBLIC_CORE,
  WG_REPUBLIC_OBJECTIVES,
  WG_ULTIMATE_OBJECTIVES,
  WG_INITIAL_IP,
  WG_INITIAL_UNITS,
  WG_AIRBORNE_RANGE_KM,
  WG_WINTER_AIRBORNE_RANGE_KM,
  WG_REINFORCE_COST,
  WG_AUTUMN_REINFORCE_COST,
  WG_REINFORCE_AMOUNT,
  WG_SABOTAGE_TURNS,
  WG_UNSUPPLIED_ATTRITION,
  WG_WINTER_EXTRA_ATTRITION,
  WG_MINE_CLEAR_TURNS,
  WG_INITIAL_CP,
  WG_MAX_CP,
  WG_CP_PER_TURN,
  WG_CP_PER_BATTLE,
  WG_CP_PER_CAPTURE,
  WG_XP_PER_BATTLE,
  WG_XP_BONUS_KILL_OR_CAPTURE,
  WG_RANK_THRESHOLDS,
  WG_RANK_BONUS,
  WG_ENTRENCH_DEF_BONUS,
  WG_COMMANDER_COST_CP,
  WG_COMMANDER_WOUND_TURNS,
  WG_AIRFIELD_RANGE_BONUS_KM,
  WG_COMMANDERS,
  WG_COMMANDER_LIST_BY_FACTION,
  WG_ENGINEER_BY_ID,
  WG_IMPERIAL_BAY_CITIES,
  WG_STRAIT_305MM_PORTS,
  WG_PLATEAU_REINFORCE_CITIES,
  WG_V55_NEW_CITY_IDS,
  WG_REP_STABILIZER_BONUS,
  WG_FACTION_BASE_UNIT_CAP,
  WG_WAR_FOUNDRY_CAP_BONUS,
  WG_WAR_FOUNDRY_IP_BONUS,
  WG_MAX_WAR_FOUNDRIES,
  WG_MAX_NULL_PYLONS,
  WG_NULL_PYLON_INSTANT_REDUCE,
  WG_NULL_PYLON_RATE_REDUCE,
  WG_MAGIC_BASE_RATE,
  WG_MAGIC_KEY_CITIES,
  WG_MAGIC_KEY_CITY_INSTANT_REDUCE,
  WG_MAGIC_KEY_CITY_RATE_REDUCE,
  WG_MAGIC_STAGES,
  getMagicStageForThreat,
  WG_TACTICAL_POWERS,
  WG_POWER_BY_ID,
  getSeasonForTurn,
  getUnitProfile,
  getAirborneTargets,
  getCityDistanceKm
} from './wargameData.js';
import {
  WG_SCENARIOS,
  WG_SCENARIO_BY_ID,
  WG_TUTORIAL_STEPS,
  getScenarioActiveCitySet
} from './wargameScenarios.js';

const AI_MAX_UNITS = 15;
const AI_MAX_STEPS = 45;
const MAX_LOGS = 60;
const MAX_SAVE_LOGS = 50;
const MAX_SAVE_SNAPSHOTS = 80;
const MAX_UNDO_STEPS = 15;

export const WARGAME_SAVE_VERSION = 55;
export const WARGAME_SAVE_STORAGE_KEY = 'sixYearWar_wargameSave_v53';

function getDefaultStorage() {
  try {
    return typeof globalThis !== 'undefined' && globalThis.localStorage
      ? globalThis.localStorage
      : null;
  } catch {
    return null;
  }
}

function isValidFactionId(f) {
  return f === 'republic' || f === 'coalition';
}

function isValidOwnerId(o) {
  return o === 'republic' || o === 'coalition' || o === 'neutral';
}

export function loadWargameSaveRaw(storage = getDefaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') return null;
  try {
    const text = storage.getItem(WARGAME_SAVE_STORAGE_KEY);
    if (!text) return null;
    const parsed = JSON.parse(text);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      (parsed.version !== 53 && parsed.version !== WARGAME_SAVE_VERSION) ||
      !WG_MODE_BY_ID[parsed.mode] ||
      !parsed.cities ||
      typeof parsed.cities !== 'object' ||
      !Array.isArray(parsed.units)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveWargameState(engine, storage = getDefaultStorage()) {
  if (!engine || typeof engine.serializeState !== 'function') return false;
  if (!storage || typeof storage.setItem !== 'function') return false;
  try {
    const payload = engine.serializeState();
    storage.setItem(WARGAME_SAVE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearWargameSave(storage = getDefaultStorage()) {
  if (!storage || typeof storage.removeItem !== 'function') return false;
  try {
    storage.removeItem(WARGAME_SAVE_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function getWargameSaveSummary(raw) {
  if (
    !raw ||
    typeof raw !== 'object' ||
    (raw.version !== 53 && raw.version !== 54 && raw.version !== WARGAME_SAVE_VERSION) ||
    !WG_MODE_BY_ID[raw.mode] ||
    !isValidFactionId(raw.activeFaction) ||
    !Number.isFinite(raw.turn) ||
    raw.turn < 1 ||
    !raw.cities ||
    typeof raw.cities !== 'object' ||
    !Array.isArray(raw.units)
  ) {
    return null;
  }
  const modeDef = WG_MODE_BY_ID[raw.mode];
  const scId = WG_SCENARIO_BY_ID[raw.scenarioId] ? raw.scenarioId : 'grand_campaign';
  const scDef = WG_SCENARIO_BY_ID[scId];
  const turn = Math.max(1, Math.floor(raw.turn));
  const season = getSeasonForTurn(turn);
  return {
    mode: raw.mode,
    modeTitle: modeDef.title,
    modeSubtitle: modeDef.subtitle,
    scenarioId: scId,
    scenarioTitle: scDef?.title || '東大陸全面戰役',
    turn,
    turnLimit: scDef?.turnLimit || null,
    seasonIcon: season.icon,
    seasonName: season.name,
    activeFaction: raw.activeFaction,
    activeFactionName: WG_FACTIONS[raw.activeFaction]?.shortName || raw.activeFaction,
    fogOfWar: Boolean(raw.fogOfWar),
    extendedMode: Boolean(raw.extendedMode),
    finished: Boolean(raw.victory),
    savedAt: Number.isFinite(raw.savedAt) ? raw.savedAt : null
  };
}

function otherFaction(faction) {
  return faction === 'republic' ? 'coalition' : 'republic';
}

function clamp(v, min, max) {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function makeRandomWargameSeed(prevSeed = 0) {
  let next = ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1;
  if (next === (prevSeed >>> 0)) {
    next = ((next ^ 0x9e3779b9) >>> 0) || 1;
  }
  return next;
}

export class WargameEngine {
  constructor(options = {}) {
    this.seed = Number.isFinite(options.seed) ? (options.seed >>> 0) : makeRandomWargameSeed(0);
    this.prngState = this.seed;
    this.state = null;
    this.undoStack = [];
    this.reset(options.mode || 'republic_vs_ai', this.seed, {
      fogOfWar: Boolean(options.fogOfWar),
      scenarioId: options.scenarioId || 'grand_campaign'
    });
  }

  _rand() {
    this.prngState = (Math.imul(this.prngState, 1664525) + 1013904223) >>> 0;
    return this.prngState / 0xffffffff;
  }

  getScenario() {
    return WG_SCENARIO_BY_ID[this.state?.scenarioId] || WG_SCENARIO_BY_ID.grand_campaign;
  }

  isCityActive(cityId) {
    const activeSet = getScenarioActiveCitySet(this.state?.scenarioId);
    if (!activeSet) return Boolean(WG_CITY_BY_ID[cityId]);
    return activeSet.has(cityId);
  }

  getActiveCities() {
    const activeSet = getScenarioActiveCitySet(this.state?.scenarioId);
    if (!activeSet) return WG_CITIES;
    return WG_CITIES.filter((c) => activeSet.has(c.id));
  }

  reset(mode = 'republic_vs_ai', seed = undefined, options = {}) {
    const scenarioId = WG_SCENARIO_BY_ID[options?.scenarioId] ? options.scenarioId : 'grand_campaign';
    const scenario = WG_SCENARIO_BY_ID[scenarioId];
    const requestedMode = WG_MODE_BY_ID[mode] ? mode : (scenario.defaultMode || 'republic_vs_ai');
    const validMode = Array.isArray(scenario.allowedModes) && !scenario.allowedModes.includes(requestedMode)
      ? (scenario.defaultMode || scenario.allowedModes[0] || 'republic_vs_ai')
      : requestedMode;
    this.seed = Number.isFinite(seed) ? (seed >>> 0) : makeRandomWargameSeed(this.seed);
    this.prngState = this.seed;
    this.undoStack = [];

    const cityOwners = {};
    const sabotageTurns = {};
    const mineClearedTurns = {};
    for (const c of WG_CITIES) {
      const ovOwner = scenario.initialOwners?.[c.id];
      cityOwners[c.id] = isValidOwnerId(ovOwner) ? ovOwner : c.initialOwner;
      sabotageTurns[c.id] = 0;
      mineClearedTurns[c.id] = 0;
    }

    const initUnitsDef = Array.isArray(scenario.initialUnits) ? scenario.initialUnits : WG_INITIAL_UNITS;
    let seq = 1;
    const units = initUnitsDef.map((u) => ({
      id: `wg_${u.faction}_${seq++}`,
      faction: u.faction,
      type: u.type,
      name: u.name,
      cityId: u.cityId,
      strength: u.strength,
      hasActed: false,
      unsupplied: false,
      newlyRecruited: false,
      xp: 0,
      rank: 0,
      entrenched: Boolean(u.entrenched),
      shockedTurns: 0,
      shockedThisTurn: false,
      blitzUsedThisTurn: false,
      blitzFollowupBonus: false,
      commanderId: null
    }));

    const commanders = {};
    const customCmdMap = scenario.initialCommanders;
    for (const def of Object.values(WG_COMMANDERS)) {
      const stateEntry = {
        id: def.id,
        faction: def.faction,
        unitId: null,
        cooldown: 0
      };
      if (def.id === 'cmd_lorenz') stateEntry.lastStandUsed = false;
      const targetCityId = customCmdMap !== null && customCmdMap !== undefined
        ? customCmdMap[def.id]
        : def.initialCityId;
      if (targetCityId) {
        const host = units.find((u) => u.faction === def.faction && u.cityId === targetCityId && !u.commanderId);
        if (host) {
          host.commanderId = def.id;
          stateEntry.unitId = host.id;
        }
      }
      commanders[def.id] = stateEntry;
    }

    const initIp = scenario.initialIp || WG_INITIAL_IP;
    const initCp = scenario.initialCp || { republic: WG_INITIAL_CP, coalition: WG_INITIAL_CP };
    const tutorial = scenario.isTutorial
      ? {
          active: true,
          stepIndex: 0,
          completedIds: [],
          movedOnce: false,
          entrenchedOnce: false,
          skipped: false
        }
      : null;

    this.state = {
      scenarioId,
      mode: validMode,
      fogOfWar: (validMode === 'ai_spectator' || scenario.isTutorial) ? false : Boolean(options?.fogOfWar),
      turn: 1,
      activeFaction: 'republic',
      ip: {
        republic: initIp.republic ?? WG_INITIAL_IP.republic,
        coalition: initIp.coalition ?? WG_INITIAL_IP.coalition
      },
      cp: {
        republic: initCp.republic ?? WG_INITIAL_CP,
        coalition: initCp.coalition ?? WG_INITIAL_CP
      },
      powerCooldowns: {
        republic: {},
        coalition: {}
      },
      commanders,
      airfields: {},
      nullPylons: {},
      warFoundries: {},
      fortBreachedCities: {},
      ambushCities: {},
      blockadeTurns: {
        republic: 0,
        coalition: 0
      },
      magicThreat: 0,
      magicMaxStreak: 0,
      magicDisruptedCities: {},
      cityOwners,
      sabotageTurns,
      mineClearedTurns,
      suppliedCities: {
        republic: {},
        coalition: {}
      },
      units,
      tutorial,
      extendedMode: false,
      victory: null,
      stats: {
        battles: 0,
        republicCaptured: 0,
        coalitionCaptured: 0,
        republicLost: 0,
        coalitionLost: 0,
        sabotageCount: 0,
        recruits: { republic: 0, coalition: 0 },
        powersUsed: { republic: 0, coalition: 0 },
        blitzTriggers: 0,
        promotions: 0,
        commandersAssigned: 0,
        engineerBuilds: 0
      },
      historySnapshots: [],
      logs: [],
      nextUnitSeq: seq,
      combatEventSeq: 0
    };

    this.recomputeSupply();
    const fowNote = this.state.fogOfWar ? '（已啟用戰爭迷霧）' : '';
    const scLabel = scenarioId !== 'grand_campaign' ? `【${scenario.title}】` : '';
    this.addLog(
      'system',
      `戰棋開局：${scLabel}${WG_MODE_BY_ID[validMode].title}${fowNote}，由兩姑寺先手行動。`,
      'info'
    );
    this._recordSnapshot(`開局部署：${scenario.title}`);
    return this.state;
  }

  // ==================== 回合內悔棋系統（Undo Stack） ====================

  pushUndoSnapshot(label = '') {
    if (!this.state || this.state.victory) return false;
    try {
      const snap = this.serializeState();
      this.undoStack.push({ label: String(label || '上一步動作').slice(0, 32), snap });
      if (this.undoStack.length > MAX_UNDO_STEPS) {
        this.undoStack.shift();
      }
      return true;
    } catch {
      return false;
    }
  }

  canUndo() {
    return this.undoStack.length > 0 && !this.state?.victory;
  }

  getUndoCount() {
    return this.undoStack.length;
  }

  getLastUndoLabel() {
    if (this.undoStack.length === 0) return '';
    return this.undoStack[this.undoStack.length - 1].label || '';
  }

  clearUndoStack() {
    this.undoStack = [];
  }

  undoLastAction() {
    if (this.undoStack.length === 0) {
      return { ok: false, reason: '本回合尚無可悔棋的操作' };
    }
    const entry = this.undoStack.pop();
    const savedStack = this.undoStack;
    const res = this.loadSerializedState(entry.snap, { preserveUndoStack: true });
    this.undoStack = savedStack;
    if (!res.ok) return res;
    return {
      ok: true,
      label: entry.label,
      remaining: this.undoStack.length
    };
  }

  // ==================== 5 回合互動教學追蹤 ====================

  getTutorialState() {
    const tut = this.state?.tutorial;
    if (!tut || !tut.active || tut.skipped) return null;
    const curStep = WG_TUTORIAL_STEPS[tut.stepIndex] || null;
    return {
      active: true,
      stepIndex: tut.stepIndex,
      totalSteps: WG_TUTORIAL_STEPS.length,
      completedIds: [...(tut.completedIds || [])],
      currentStep: curStep ? {
        id: curStep.id,
        stepNum: curStep.stepNum,
        title: curStep.title,
        objective: curStep.objective,
        tip: curStep.tip,
        hintCityId: curStep.hintCityId
      } : null,
      allDone: tut.stepIndex >= WG_TUTORIAL_STEPS.length
    };
  }

  evaluateTutorialProgress(actionInfo = null) {
    const tut = this.state?.tutorial;
    if (!tut || !tut.active || tut.skipped) return { advanced: false };
    if (actionInfo?.kind === 'move') tut.movedOnce = true;
    if (actionInfo?.kind === 'entrench') tut.entrenchedOnce = true;

    const prevIndex = tut.stepIndex;
    const completedSet = new Set(tut.completedIds || []);
    let completedStep = null;

    while (tut.stepIndex < WG_TUTORIAL_STEPS.length) {
      const step = WG_TUTORIAL_STEPS[tut.stepIndex];
      let done = false;
      try {
        done = Boolean(step.check(this));
      } catch {
        done = false;
      }
      if (!done) break;
      if (!completedSet.has(step.id)) {
        completedSet.add(step.id);
        completedStep = step;
      }
      tut.stepIndex++;
    }

    tut.completedIds = Array.from(completedSet);
    if (tut.stepIndex > prevIndex && completedStep) {
      const nextStep = WG_TUTORIAL_STEPS[tut.stepIndex] || null;
      this.addLog('system', `🎓 教學完成步驟 ${completedStep.stepNum}：【${completedStep.title}】${nextStep ? ` → 下一目標：【${nextStep.title}】` : '！'}`, 'good');
      return {
        advanced: true,
        completedStep: { id: completedStep.id, stepNum: completedStep.stepNum, title: completedStep.title },
        nextStep: nextStep ? { id: nextStep.id, stepNum: nextStep.stepNum, title: nextStep.title, hintCityId: nextStep.hintCityId } : null
      };
    }
    return { advanced: false };
  }

  skipTutorial() {
    if (!this.state?.tutorial) return false;
    this.state.tutorial.skipped = true;
    this.addLog('system', '已略過互動教學提示，可自由完成戰役。', 'info');
    return true;
  }

  addLog(faction, text, tone = 'info') {
    this.state.logs.unshift({
      turn: this.state.turn,
      faction,
      text,
      tone
    });
    if (this.state.logs.length > MAX_LOGS) {
      this.state.logs.length = MAX_LOGS;
    }
  }

  isHumanTurn() {
    const modeDef = WG_MODE_BY_ID[this.state.mode];
    if (!modeDef) return true;
    return modeDef.playerFactions.includes(this.state.activeFaction);
  }

  isAiFaction(faction) {
    const modeDef = WG_MODE_BY_ID[this.state.mode];
    if (!modeDef) return false;
    return !modeDef.playerFactions.includes(faction);
  }

  isSpectatorMode() {
    return this.state.mode === 'ai_spectator';
  }

  setMode(nextMode) {
    const modeDef = WG_MODE_BY_ID[nextMode];
    if (!modeDef) return { ok: false, reason: '無效的戰棋模式' };
    const prevMode = this.state.mode;
    if (prevMode === nextMode) return { ok: true, mode: nextMode, prevMode, changed: false };
    this.state.mode = nextMode;
    if (nextMode === 'ai_spectator') {
      this.state.fogOfWar = false;
    }
    this.addLog(
      'system',
      `模式切換：【${WG_MODE_BY_ID[prevMode]?.title || prevMode}】→【${modeDef.title}（${modeDef.subtitle}）】。`,
      'info'
    );
    return { ok: true, mode: nextMode, prevMode, changed: true };
  }

  getUnitById(unitId) {
    return this.state.units.find((u) => u.id === unitId) || null;
  }

  getUnitAtCity(cityId) {
    return this.state.units.find((u) => u.cityId === cityId && u.strength > 0) || null;
  }

  getUnitsByFaction(faction) {
    return this.state.units.filter((u) => u.faction === faction && u.strength > 0);
  }

  hasFleetAt(cityId, faction) {
    const u = this.getUnitAtCity(cityId);
    return Boolean(u && u.faction === faction && u.type === 'fleet');
  }

  /**
   * 是否有己方艦隊駐守於該港城或任何海運鄰接港城（提供護航或破雷支援）
   */
  hasFriendlyFleetNearSea(cityId, faction, excludeUnitId = null) {
    const atCity = this.getUnitAtCity(cityId);
    if (atCity && atCity.id !== excludeUnitId && atCity.faction === faction && atCity.type === 'fleet') {
      return atCity;
    }
    const adj = WG_ADJ[cityId] || [];
    for (const edge of adj) {
      if (edge.type !== 'sea') continue;
      const u = this.getUnitAtCity(edge.to);
      if (u && u.id !== excludeUnitId && u.faction === faction && u.type === 'fleet') {
        return u;
      }
    }
    return null;
  }

  isCitySabotaged(cityId) {
    return (this.state.sabotageTurns[cityId] || 0) > 0;
  }

  isMinefieldActive(cityId) {
    const c = WG_CITY_BY_ID[cityId];
    return Boolean(c?.minefield) && (this.state.mineClearedTurns[cityId] || 0) <= 0;
  }

  getCurrentSeason() {
    return getSeasonForTurn(this.state.turn);
  }

  getCurrentAirborneRangeKm() {
    return this.getCurrentSeason().id === 'winter' ? WG_WINTER_AIRBORNE_RANGE_KM : WG_AIRBORNE_RANGE_KM;
  }

  getReinforceCost() {
    return this.getCurrentSeason().id === 'autumn' ? WG_AUTUMN_REINFORCE_COST : WG_REINFORCE_COST;
  }

  isCityFortBreached(cityId) {
    return Boolean(this.state.fortBreachedCities?.[cityId]);
  }

  getCityAmbush(cityId) {
    return this.state.ambushCities?.[cityId] || null;
  }

  hasAirfield(cityId) {
    return Boolean(this.state.airfields?.[cityId]);
  }

  // ==================== v5.5 四代魔法威脅條與兩姑寺持久戰工程查詢 ====================

  isMagicThreatEnabled() {
    return this.state?.scenarioId === 'grand_campaign';
  }

  hasNullPylon(cityId) {
    return this.state?.nullPylons?.[cityId] === 'republic';
  }

  hasWarFoundry(cityId) {
    return this.state?.warFoundries?.[cityId] === 'republic';
  }

  getNullPylonCount() {
    let cnt = 0;
    for (const [cid, owner] of Object.entries(this.state?.nullPylons || {})) {
      if (owner === 'republic' && this.state?.cityOwners?.[cid] === 'republic' && this.isCityActive(cid)) {
        cnt++;
      }
    }
    return cnt;
  }

  getWarFoundryCount() {
    let cnt = 0;
    for (const [cid, owner] of Object.entries(this.state?.warFoundries || {})) {
      if (owner === 'republic' && this.state?.cityOwners?.[cid] === 'republic' && this.isCityActive(cid)) {
        cnt++;
      }
    }
    return cnt;
  }

  isCityProtectedByNullPylon(cityId) {
    if (!cityId || !this.isCityActive(cityId)) return false;
    if (this.hasNullPylon(cityId) && this.state.cityOwners[cityId] === 'republic' && !this.isCitySabotaged(cityId)) {
      return true;
    }
    const adj = WG_ADJ[cityId] || [];
    for (const edge of adj) {
      if (edge.type === 'sea') continue;
      const nb = edge.to;
      if (
        this.isCityActive(nb) &&
        this.hasNullPylon(nb) &&
        this.state.cityOwners[nb] === 'republic' &&
        !this.isCitySabotaged(nb)
      ) {
        return true;
      }
    }
    return false;
  }

  getFactionUnitCap(faction) {
    const base = WG_FACTION_BASE_UNIT_CAP[faction] ?? 12;
    if (faction === 'republic') {
      return base + this.getWarFoundryCount() * WG_WAR_FOUNDRY_CAP_BONUS;
    }
    return base;
  }

  getMagicThreatInfo() {
    const enabled = this.isMagicThreatEnabled();
    const threat = enabled ? clamp(Math.round((Number(this.state?.magicThreat) || 0) * 10) / 10, 0, 100) : 0;
    const stage = getMagicStageForThreat(threat);
    const keyCitiesHeld = enabled
      ? WG_MAGIC_KEY_CITIES.filter((cid) => this.state?.cityOwners?.[cid] === 'republic').length
      : 0;
    const keyCityReduction = keyCitiesHeld * WG_MAGIC_KEY_CITY_RATE_REDUCE;
    const nullPylonCount = this.getNullPylonCount();
    const pylonReduction = nullPylonCount * WG_NULL_PYLON_RATE_REDUCE;
    const netDelta = enabled
      ? Math.max(0, Math.round((WG_MAGIC_BASE_RATE - keyCityReduction - pylonReduction) * 10) / 10)
      : 0;
    return {
      enabled,
      threat,
      stageIdx: stage.idx,
      stage,
      baseRate: WG_MAGIC_BASE_RATE,
      keyCitiesHeld,
      keyCityReduction,
      nullPylonCount,
      pylonReduction,
      netDelta,
      immuneToDeterrence: nullPylonCount >= 1,
      maxStreak: Math.max(0, Math.floor(Number(this.state?.magicMaxStreak) || 0))
    };
  }

  _handleCityStructureLossAndMagic(targetCityId, newOwner) {
    const city = WG_CITY_BY_ID[targetCityId];
    if (!city) return;
    if (this.hasAirfield(targetCityId)) {
      delete this.state.airfields[targetCityId];
      this.addLog(newOwner, `✈ 【${city.shortName}】之前進野戰機場在易手時損毀。`, 'warn');
    }
    if (this.state.nullPylons?.[targetCityId] && newOwner !== 'republic') {
      delete this.state.nullPylons[targetCityId];
      this.addLog(newOwner, `📡 【${city.shortName}】之反空間抑制塔在失守時遭到摧毀！`, 'warn');
    }
    if (this.state.warFoundries?.[targetCityId] && newOwner !== 'republic') {
      delete this.state.warFoundries[targetCityId];
      this.addLog(newOwner, `⚙ 【${city.shortName}】之佔領區合成兵工廠在失守時遭到摧毀！`, 'warn');
    }
    if (
      newOwner === 'republic' &&
      this.isMagicThreatEnabled() &&
      WG_MAGIC_KEY_CITIES.includes(targetCityId) &&
      !this.state.magicDisruptedCities?.[targetCityId]
    ) {
      if (!this.state.magicDisruptedCities) this.state.magicDisruptedCities = {};
      this.state.magicDisruptedCities[targetCityId] = true;
      const before = this.state.magicThreat || 0;
      this.state.magicThreat = clamp(before - WG_MAGIC_KEY_CITY_INSTANT_REDUCE, 0, 100);
      this.addLog(
        'republic',
        `🔮 奪佔魔法重鎮【${city.shortName}】！聯軍四代研發遭受重創（威脅 -${WG_MAGIC_KEY_CITY_INSTANT_REDUCE}%，增速永久 -${WG_MAGIC_KEY_CITY_RATE_REDUCE}%/回合）。`,
        'good'
      );
    }
  }

  getViewingFaction(overrideFaction = null) {
    if (overrideFaction === 'all' || overrideFaction === 'republic' || overrideFaction === 'coalition') {
      return overrideFaction;
    }
    if (this.state.mode === 'ai_spectator') return 'all';
    const modeDef = WG_MODE_BY_ID[this.state.mode];
    if (modeDef && modeDef.playerFactions.length === 1) return modeDef.playerFactions[0];
    return this.state.activeFaction;
  }

  getCommanderUnit(commanderId) {
    const cs = this.state.commanders?.[commanderId];
    if (!cs || !cs.unitId) return null;
    const u = this.getUnitById(cs.unitId);
    if (!u || u.strength <= 0) return null;
    return u;
  }

  isCommanderActiveOnField(commanderId) {
    return Boolean(this.getCommanderUnit(commanderId));
  }

  getUnitAirborneRangeKm(unit) {
    if (!unit) return this.getCurrentAirborneRangeKm();
    const hasAf = this.hasAirfield(unit.cityId);
    const base = (this.getCurrentSeason().id === 'winter' && !hasAf)
      ? WG_WINTER_AIRBORNE_RANGE_KM
      : WG_AIRBORNE_RANGE_KM;
    const afBonus = hasAf ? WG_AIRFIELD_RANGE_BONUS_KM : 0;
    const victorBonus = (unit.type === 'airborne' && unit.commanderId === 'cmd_victor') ? 120 : 0;
    let magicPenalty = 0;
    if (
      unit.faction === 'republic' &&
      this.isMagicThreatEnabled() &&
      !this.isCityProtectedByNullPylon(unit.cityId)
    ) {
      magicPenalty = this.getMagicThreatInfo().stage.airRangePenaltyKm || 0;
    }
    return Math.max(320, base + afBonus + victorBonus - magicPenalty);
  }

  getEffectivePowerCost(powerId, faction = this.state.activeFaction) {
    const power = WG_POWER_BY_ID[powerId];
    if (!power) return 0;
    let cost = power.cost;
    if (powerId === 'fold_one_shock' && faction === 'coalition') {
      if (this.isCommanderActiveOnField('cmd_lynn')) cost = Math.max(0, cost - 10);
      if (this.isMagicThreatEnabled()) {
        cost = Math.max(15, cost - (this.getMagicThreatInfo().stage.foldCostDiscount || 0));
      }
    }
    return cost;
  }

  getEffectivePowerCooldown(powerId, faction = this.state.activeFaction) {
    const power = WG_POWER_BY_ID[powerId];
    if (!power) return 0;
    let cd = power.cooldown || 0;
    if (powerId === 'fold_one_shock' && faction === 'coalition') {
      if (this.isCommanderActiveOnField('cmd_lynn')) cd = Math.max(0, cd - 1);
      if (this.isMagicThreatEnabled()) {
        cd = Math.max(1, cd - (this.getMagicThreatInfo().stage.foldCdDiscount || 0));
      }
    }
    return cd;
  }

  /**
   * 統一單位覆滅處理：移除棋子、累加損失統計，並讓所屬名將進入「重傷後送（冷卻 3 回合）」
   */
  _destroyUnit(unit) {
    if (!unit) return null;
    const wasPresent = this.state.units.some((u) => u.id === unit.id);
    this.state.units = this.state.units.filter((u) => u.id !== unit.id);
    if (!wasPresent) return null;
    if (unit.faction === 'republic') this.state.stats.republicLost++;
    else this.state.stats.coalitionLost++;

    let woundedCommander = null;
    if (unit.commanderId && this.state.commanders?.[unit.commanderId]) {
      const cs = this.state.commanders[unit.commanderId];
      const def = WG_COMMANDERS[unit.commanderId];
      cs.unitId = null;
      cs.cooldown = WG_COMMANDER_WOUND_TURNS;
      unit.commanderId = null;
      woundedCommander = def;
      this.addLog(
        cs.faction,
        `🏥 🎖${def.name}隨部覆滅，進入重傷後送（冷卻 ${WG_COMMANDER_WOUND_TURNS} 回合後可重新派駐）！`,
        'warn'
      );
    }
    return woundedCommander;
  }

  // ==================== v5.0 戰爭迷霧（偵察視野） ====================

  getVisibleCities(faction = this.getViewingFaction()) {
    const activeCities = this.getActiveCities();
    if (!this.state.fogOfWar || faction === 'all') {
      return new Set(activeCities.map((c) => c.id));
    }
    const visible = new Set();
    const addWithAdj1 = (cid) => {
      if (!this.isCityActive(cid)) return;
      visible.add(cid);
      for (const e of (WG_ADJ[cid] || [])) {
        if (this.isCityActive(e.to)) visible.add(e.to);
      }
    };

    // 1. 所有己方控制城及相鄰 1 跳
    for (const c of activeCities) {
      if (this.state.cityOwners[c.id] === faction) {
        addWithAdj1(c.id);
      }
    }

    // 2. 所有己方單位所在城及相鄰 1 跳，加空運偵察（依每支空運旅實際航程）與艦隊 2 跳海運港城偵察
    for (const u of this.getUnitsByFaction(faction)) {
      addWithAdj1(u.cityId);
      if (u.type === 'airborne') {
        const airScoutKm = this.getUnitAirborneRangeKm(u);
        for (const c of activeCities) {
          if (getCityDistanceKm(u.cityId, c.id) <= airScoutKm) {
            visible.add(c.id);
          }
        }
      } else if (u.type === 'fleet') {
        for (const e1 of (WG_ADJ[u.cityId] || [])) {
          if (e1.type !== 'sea' || !this.isCityActive(e1.to)) continue;
          const c1 = WG_CITY_BY_ID[e1.to];
          if (c1?.isPort) visible.add(e1.to);
          for (const e2 of (WG_ADJ[e1.to] || [])) {
            if (e2.type !== 'sea' || !this.isCityActive(e2.to)) continue;
            const c2 = WG_CITY_BY_ID[e2.to];
            if (c2?.isPort) visible.add(e2.to);
          }
        }
      }
    }
    return visible;
  }

  isCityVisible(cityId, faction = this.getViewingFaction()) {
    if (!this.state.fogOfWar || faction === 'all') return true;
    return this.getVisibleCities(faction).has(cityId);
  }

  // ==================== v5.0 名將配屬系統 ====================

  getAssignableUnitsForCommander(commanderId, faction = this.state.activeFaction) {
    const def = WG_COMMANDERS[commanderId];
    if (!def || def.faction !== faction) return [];
    return this.getUnitsByFaction(faction).filter((u) => !u.unsupplied && !u.commanderId);
  }

  canAssignCommander(commanderId, unitId = null, faction = this.state.activeFaction) {
    if (this.state.victory) return { ok: false, reason: '戰局已結束' };
    const def = WG_COMMANDERS[commanderId];
    const cs = this.state.commanders?.[commanderId];
    if (!def || !cs) return { ok: false, reason: '無效的指揮官' };
    if (def.faction !== faction || faction !== this.state.activeFaction) return { ok: false, reason: '非當前行動陣營指揮官' };
    if (cs.unitId && this.getUnitById(cs.unitId)) return { ok: false, reason: '該指揮官已駐守部隊' };
    if ((cs.cooldown || 0) > 0) return { ok: false, reason: `重傷後送中（剩 ${cs.cooldown} 回合）` };
    if ((this.state.cp[faction] || 0) < WG_COMMANDER_COST_CP) {
      return { ok: false, reason: `CP 不足（需 ${WG_COMMANDER_COST_CP} CP）` };
    }
    if (unitId) {
      const u = this.getUnitById(unitId);
      if (!u || u.strength <= 0) return { ok: false, reason: '目標單位不存在' };
      if (u.faction !== faction) return { ok: false, reason: '僅可派駐己方單位' };
      if (u.unsupplied) return { ok: false, reason: '斷補單位無法派駐指揮官' };
      if (u.commanderId) return { ok: false, reason: '該單位已有指揮官駐守' };
      return { ok: true, commander: def, unit: u };
    }
    const candidates = this.getAssignableUnitsForCommander(commanderId, faction);
    if (candidates.length === 0) return { ok: false, reason: '無滿補給且未配將之己方單位' };
    return { ok: true, commander: def, candidates };
  }

  assignCommander(commanderId, unitId, faction = this.state.activeFaction) {
    const chk = this.canAssignCommander(commanderId, unitId, faction);
    if (!chk.ok) return chk;
    const { commander, unit } = chk;
    const cs = this.state.commanders[commanderId];
    this.state.cp[faction] = Math.max(0, (this.state.cp[faction] || 0) - WG_COMMANDER_COST_CP);
    cs.unitId = unit.id;
    unit.commanderId = commanderId;
    this.state.stats.commandersAssigned = (this.state.stats.commandersAssigned || 0) + 1;
    const city = WG_CITY_BY_ID[unit.cityId];
    this.addLog(
      faction,
      `🎖 【${commander.name}】就任【${city?.shortName || unit.cityId}】之【${unit.name}】（-${WG_COMMANDER_COST_CP} CP）。`,
      'good'
    );
    return {
      ok: true,
      kind: 'commander',
      commanderId,
      unitId: unit.id,
      toCityId: unit.cityId,
      label: `🎖 ${commander.shortName} 就任`,
      tone: 'amber',
      sound: 'stamp'
    };
  }

  // ==================== v5.0 輕量工兵建設 ====================

  getEngineerTargets(projectId, faction = this.state.activeFaction) {
    const proj = WG_ENGINEER_BY_ID[projectId];
    if (!proj) return [];
    const activeCities = this.getActiveCities();
    if (projectId === 'repair_bridge') {
      return activeCities
        .filter((c) => !c.neutral && this.state.cityOwners[c.id] === faction && this.isCitySabotaged(c.id))
        .map((c) => ({ cityId: c.id, label: c.shortName }));
    }
    if (projectId === 'build_airfield') {
      return activeCities
        .filter((c) => (
          !c.neutral &&
          this.state.cityOwners[c.id] === faction &&
          !this.isCitySabotaged(c.id) &&
          Boolean(this.getCitySupplyState(c.id, faction)) &&
          !this.hasAirfield(c.id)
        ))
        .map((c) => ({ cityId: c.id, label: c.shortName }));
    }
    if (projectId === 'build_null_pylon') {
      if (faction !== 'republic' || !this.isMagicThreatEnabled() || this.getNullPylonCount() >= WG_MAX_NULL_PYLONS) {
        return [];
      }
      return activeCities
        .filter((c) => (
          !c.neutral &&
          this.state.cityOwners[c.id] === 'republic' &&
          !this.isCitySabotaged(c.id) &&
          Boolean(this.getCitySupplyState(c.id, 'republic')) &&
          !this.hasNullPylon(c.id)
        ))
        .map((c) => ({ cityId: c.id, label: c.shortName }));
    }
    if (projectId === 'build_war_foundry') {
      if (faction !== 'republic' || this.getWarFoundryCount() >= WG_MAX_WAR_FOUNDRIES) {
        return [];
      }
      return activeCities
        .filter((c) => (
          !c.neutral &&
          c.initialOwner === 'coalition' &&
          this.state.cityOwners[c.id] === 'republic' &&
          !this.isCitySabotaged(c.id) &&
          Boolean(this.getCitySupplyState(c.id, 'republic')) &&
          !this.hasWarFoundry(c.id)
        ))
        .map((c) => ({ cityId: c.id, label: c.shortName }));
    }
    return [];
  }

  canExecuteEngineer(projectId, cityId = null, faction = this.state.activeFaction) {
    if (this.state.victory) return { ok: false, reason: '戰局已結束' };
    const proj = WG_ENGINEER_BY_ID[projectId];
    if (!proj) return { ok: false, reason: '未知工兵項目' };
    if (faction !== this.state.activeFaction) return { ok: false, reason: '非當前行動陣營' };
    if (proj.factionOnly && proj.factionOnly !== faction) {
      return { ok: false, reason: '此工程為兩姑寺專屬反制建設' };
    }
    if (proj.grandOnly && !this.isMagicThreatEnabled()) {
      return { ok: false, reason: '僅於全面戰役啟用四代魔法威脅時需建造' };
    }
    if (projectId === 'build_null_pylon' && this.getNullPylonCount() >= WG_MAX_NULL_PYLONS) {
      return { ok: false, reason: `反空間抑制塔已達上限（${WG_MAX_NULL_PYLONS} 座）` };
    }
    if (projectId === 'build_war_foundry' && this.getWarFoundryCount() >= WG_MAX_WAR_FOUNDRIES) {
      return { ok: false, reason: `佔領區合成兵工廠已達上限（${WG_MAX_WAR_FOUNDRIES} 座）` };
    }
    if ((this.state.ip[faction] || 0) < proj.costIp) {
      return { ok: false, reason: `軍工 IP 不足（需 ${proj.costIp} IP）` };
    }
    const targets = this.getEngineerTargets(projectId, faction);
    if (cityId) {
      const hit = targets.find((t) => t.cityId === cityId);
      if (!hit) {
        if (projectId === 'repair_bridge') return { ok: false, reason: '僅可搶修己方處於斷橋狀態的城市' };
        if (projectId === 'build_war_foundry') return { ok: false, reason: '須為攻陷之原聯軍城池／據點、有補給且未斷橋' };
        return { ok: false, reason: '須為己方有補給、未斷橋且尚未建設的城池' };
      }
      return { ok: true, project: proj };
    }
    if (targets.length === 0) {
      if (projectId === 'repair_bridge') return { ok: false, reason: '目前無斷橋城池需要搶修' };
      if (projectId === 'build_war_foundry') return { ok: false, reason: '尚無可擴建的已攻陷聯軍城池' };
      return { ok: false, reason: '目前無符合條件之建設城池' };
    }
    return { ok: true, project: proj, targets };
  }

  executeEngineer(projectId, cityId, faction = this.state.activeFaction) {
    const chk = this.canExecuteEngineer(projectId, cityId, faction);
    if (!chk.ok) return chk;
    const proj = chk.project;
    const city = WG_CITY_BY_ID[cityId];
    this.state.ip[faction] = Math.max(0, (this.state.ip[faction] || 0) - proj.costIp);
    this.state.stats.engineerBuilds = (this.state.stats.engineerBuilds || 0) + 1;

    if (projectId === 'repair_bridge') {
      this.state.sabotageTurns[cityId] = 0;
      this.recomputeSupply();
      this.addLog(faction, `🔧 工兵搶修【${city.shortName}】斷橋完畢！鐵路與 BFS 補給網立即恢復（-${proj.costIp} IP）。`, 'good');
      return {
        ok: true,
        kind: 'engineer',
        projectId,
        toCityId: cityId,
        label: '🔧 搶修通車',
        tone: 'cyan',
        sound: 'stamp'
      };
    }

    if (projectId === 'build_airfield') {
      this.state.airfields[cityId] = faction;
      this.addLog(
        faction,
        `✈ 於【${city.shortName}】擴建前進野戰機場（-${proj.costIp} IP）！已解鎖徵召空運旅、起飛射程 +${WG_AIRFIELD_RANGE_BONUS_KM} km 且免嚴冬縮程。`,
        'good'
      );
      return {
        ok: true,
        kind: 'engineer',
        projectId,
        toCityId: cityId,
        label: '✈ 野戰機場落成',
        tone: 'cyan',
        sound: 'stamp'
      };
    }

    if (projectId === 'build_null_pylon') {
      if (!this.state.nullPylons) this.state.nullPylons = {};
      this.state.nullPylons[cityId] = faction;
      this.state.magicThreat = clamp((this.state.magicThreat || 0) - WG_NULL_PYLON_INSTANT_REDUCE, 0, 100);
      this.state.magicMaxStreak = 0;
      this.addLog(
        faction,
        `📡 於【${city.shortName}】建成反空間抑制塔（-${proj.costIp} IP）！四代威脅 -${WG_NULL_PYLON_INSTANT_REDUCE}%、增速 -${WG_NULL_PYLON_RATE_REDUCE}%/回合，鄰接 1 格免疫過載與折減。`,
        'good'
      );
      return {
        ok: true,
        kind: 'engineer',
        projectId,
        toCityId: cityId,
        label: '📡 抑制塔啟動',
        tone: 'cyan',
        sound: 'stamp'
      };
    }

    if (projectId === 'build_war_foundry') {
      if (!this.state.warFoundries) this.state.warFoundries = {};
      this.state.warFoundries[cityId] = faction;
      this.addLog(
        faction,
        `⚙ 於【${city.shortName}】建成佔領區合成兵工廠（-${proj.costIp} IP）！該城 +${WG_WAR_FOUNDRY_IP_BONUS} IP/回合、解鎖前線徵召，全軍編制上限提升至 ${this.getFactionUnitCap('republic')}。`,
        'good'
      );
      return {
        ok: true,
        kind: 'engineer',
        projectId,
        toCityId: cityId,
        label: '⚙ 兵工廠投產',
        tone: 'amber',
        sound: 'stamp'
      };
    }

    return { ok: false, reason: '未知工兵項目' };
  }

  _addCp(faction, delta) {
    if (faction !== 'republic' && faction !== 'coalition') return;
    this.state.cp[faction] = clamp((this.state.cp[faction] || 0) + delta, 0, WG_MAX_CP);
  }

  _grantUnitXp(unit, xpDelta) {
    if (!unit || unit.strength <= 0 || !Number.isFinite(xpDelta) || xpDelta <= 0) return 0;
    unit.xp = (unit.xp || 0) + xpDelta;
    const prevRank = unit.rank || 0;
    let nextRank = prevRank;
    for (let r = 1; r < WG_RANK_THRESHOLDS.length; r++) {
      if (unit.xp >= WG_RANK_THRESHOLDS[r]) nextRank = r;
    }
    if (nextRank > prevRank) {
      unit.rank = nextRank;
      this.state.stats.promotions = (this.state.stats.promotions || 0) + 1;
      this.addLog(
        unit.faction,
        `★ 【${unit.name}】晉升為 ${'★'.repeat(nextRank)} 老兵（攻防 +${nextRank * 10}%）！`,
        'good'
      );
      return nextRank;
    }
    return 0;
  }

  _findNearestFriendlyCity(targetCityId, faction) {
    const adj = WG_ADJ[targetCityId] || [];
    for (const e of adj) {
      if (this.state.cityOwners[e.to] === faction) return e.to;
    }
    let bestId = null;
    let bestDist = Infinity;
    for (const c of WG_CITIES) {
      if (this.state.cityOwners[c.id] !== faction) continue;
      const d = getCityDistanceKm(targetCityId, c.id);
      if (d < bestDist) {
        bestDist = d;
        bestId = c.id;
      }
    }
    return bestId;
  }

  _hasAdjacentFriendlyPresence(cityId, faction) {
    const adj = WG_ADJ[cityId] || [];
    for (const e of adj) {
      if (this.state.cityOwners[e.to] === faction) return true;
      const u = this.getUnitAtCity(e.to);
      if (u && u.faction === faction) return true;
    }
    return false;
  }

  /**
   * 核心演算法：兩階段 BFS 鐵路／海運補給網
   * - 幹線（trunk）：沿己方控制且未斷橋（sabotageTurns <= 0）之城市走 rail 或 sea（海峽直通／外海需艦隊護航）
   * - 末段（overland）：從已連通幹線的己方未斷橋城市，沿 land 邊延伸 1 跳
   */
  recomputeSupply() {
    const scSupply = this.getScenario().supplySources || WG_SUPPLY_SOURCES;
    for (const faction of ['republic', 'coalition']) {
      const cfg = scSupply[faction] || WG_SUPPLY_SOURCES[faction];
      const supplied = {};
      const trunkQueue = [];
      const trunkList = [];

      // 永久核心補給源：即使遭破襲仍可自給，但斷橋時不得對外轉運
      for (const cid of cfg.permanent || []) {
        if (!this.isCityActive(cid)) continue;
        if (this.state.cityOwners[cid] === faction) {
          supplied[cid] = 'trunk';
          if (!this.isCitySabotaged(cid)) {
            trunkQueue.push(cid);
            trunkList.push(cid);
          }
        }
      }

      // 奪下後啟用的資源補給樞紐：須未斷橋才成為額外根節點
      for (const cid of cfg.capturable || []) {
        if (!this.isCityActive(cid)) continue;
        if (this.state.cityOwners[cid] === faction && !this.isCitySabotaged(cid) && !supplied[cid]) {
          supplied[cid] = 'trunk';
          trunkQueue.push(cid);
          trunkList.push(cid);
        }
      }

      // 第一階段：rail / sea 幹線 BFS
      let head = 0;
      while (head < trunkQueue.length) {
        const curr = trunkQueue[head++];
        const adj = WG_ADJ[curr] || [];
        for (const edge of adj) {
          if (edge.type !== 'rail' && edge.type !== 'sea') continue;
          const next = edge.to;
          if (!this.isCityActive(next)) continue;
          if (supplied[next]) continue;
          if (this.state.cityOwners[next] !== faction) continue;
          if (this.isCitySabotaged(next)) continue;

          if (edge.type === 'sea') {
            const escorted = edge.supplyStrait ||
              this.hasFleetAt(curr, faction) ||
              this.hasFleetAt(next, faction);
            if (!escorted) continue;
          }

          supplied[next] = 'trunk';
          trunkQueue.push(next);
          trunkList.push(next);
        }
      }

      // 第二階段：自幹線城市沿 land 邊延伸 1 跳
      for (const curr of trunkList) {
        const adj = WG_ADJ[curr] || [];
        for (const edge of adj) {
          if (edge.type !== 'land') continue;
          const next = edge.to;
          if (!this.isCityActive(next)) continue;
          if (supplied[next]) continue;
          if (this.state.cityOwners[next] !== faction) continue;
          if (this.isCitySabotaged(next)) continue;
          supplied[next] = 'overland';
        }
      }

      this.state.suppliedCities[faction] = supplied;
    }

    for (const u of this.state.units) {
      if (u.strength <= 0) continue;
      u.unsupplied = !Boolean(this.state.suppliedCities[u.faction]?.[u.cityId]);
    }
  }

  getCitySupplyState(cityId, faction = null) {
    if (!this.isCityActive(cityId)) return false;
    const owner = faction || this.state.cityOwners[cityId];
    if (owner !== 'republic' && owner !== 'coalition') return false;
    return this.state.suppliedCities[owner]?.[cityId] || false;
  }

  getCityIpYield(cityId) {
    if (!this.isCityActive(cityId)) return 0;
    const c = WG_CITY_BY_ID[cityId];
    if (!c || c.neutral) return 0;
    const foundryBonus = (this.hasWarFoundry(cityId) && this.state.cityOwners[cityId] === 'republic')
      ? WG_WAR_FOUNDRY_IP_BONUS
      : 0;
    const raw = c.baseIp + (c.resourceBonus || 0) + foundryBonus;
    return this.isCitySabotaged(cityId) ? Math.max(1, Math.floor(raw * 0.5)) : raw;
  }

  getFactionCpPerTurn(faction) {
    let bonus = 0;
    const sources = [];
    for (const c of this.getActiveCities()) {
      if ((c.cpBonus || 0) > 0 && this.state.cityOwners[c.id] === faction) {
        bonus += c.cpBonus;
        sources.push({ id: c.id, name: c.shortName, bonus: c.cpBonus });
      }
    }
    return {
      base: WG_CP_PER_TURN,
      bonus,
      total: WG_CP_PER_TURN + bonus,
      sources
    };
  }

  getFactionEconomy(faction) {
    let rawGrossIp = 0;
    let cityCount = 0;
    let suppliedCount = 0;
    for (const c of this.getActiveCities()) {
      if (this.state.cityOwners[c.id] === faction) {
        cityCount++;
        rawGrossIp += this.getCityIpYield(c.id);
        if (this.state.suppliedCities[faction]?.[c.id]) suppliedCount++;
      }
    }
    const season = this.getCurrentSeason();
    const seasonBonusIp = season.id === 'autumn' ? Math.round(rawGrossIp * 0.15) : 0;
    const grossIp = rawGrossIp + seasonBonusIp;
    let upkeep = 0;
    let unsuppliedUnits = 0;
    for (const u of this.getUnitsByFaction(faction)) {
      upkeep += WG_UNIT_TYPES[u.type]?.upkeep || 0;
      if (u.unsupplied) unsuppliedUnits++;
    }
    const baseNet = Math.max(5, grossIp - upkeep);
    const blockaded = (this.state.blockadeTurns?.[faction] || 0) > 0;
    const netIp = blockaded ? Math.max(5, Math.round(baseNet * 0.70)) : baseNet;
    const cpInfo = this.getFactionCpPerTurn(faction);
    return {
      grossIp,
      rawGrossIp,
      seasonBonusIp,
      upkeep,
      netIp,
      cpPerTurn: cpInfo.total,
      cpBonus: cpInfo.bonus,
      blockaded,
      cityCount,
      suppliedCount,
      unsuppliedUnits
    };
  }

  /**
   * 計算某單位本回合所有合法可達目標（move / attack / sabotage / bombard）
   */
  getReachableTargets(unitId) {
    const empty = { move: [], attack: [], sabotage: [], bombard: [] };
    const unit = this.getUnitById(unitId);
    if (!unit || unit.strength <= 0 || unit.hasActed || unit.shockedThisTurn) return empty;
    const faction = unit.faction;
    const enemy = otherFaction(faction);
    const fromId = unit.cityId;
    const adj = WG_ADJ[fromId] || [];

    const moveMap = new Map();
    const attackMap = new Map();
    const sabotageList = [];
    const bombardList = [];

    const registerTarget = (cityId, meta) => {
      const c = WG_CITY_BY_ID[cityId];
      if (!c || c.neutral || cityId === fromId || !this.isCityActive(cityId)) return;
      const occupant = this.getUnitAtCity(cityId);
      const owner = this.state.cityOwners[cityId];

      if (owner === enemy) {
        if (!attackMap.has(cityId) || (meta.path.length < attackMap.get(cityId).path.length)) {
          attackMap.set(cityId, { cityId, ...meta });
        }
      } else if (owner === faction && !occupant) {
        if (!moveMap.has(cityId) || (meta.path.length < moveMap.get(cityId).path.length)) {
          moveMap.set(cityId, { cityId, ...meta });
        }
      }
    };

    const hasAdjacentSeaTo = (a, b) => (WG_ADJ[a] || []).some((e) => e.to === b && e.type === 'sea');
    const isEscortedSea = (edge) => edge.supplyStrait ||
      this.hasFleetAt(fromId, faction) ||
      this.hasFleetAt(edge.to, faction) ||
      Boolean(this.hasFriendlyFleetNearSea(edge.to, faction, unit.id));

    if (unit.type === 'fleet') {
      // 艦隊僅沿海上航道最多 2 格（第 1 格須為己方港城才可續航第 2 格）
      for (const e1 of adj) {
        if (e1.type !== 'sea' || !this.isCityActive(e1.to)) continue;
        const c1 = WG_CITY_BY_ID[e1.to];
        if (!c1 || c1.neutral || !c1.isPort) continue;

        registerTarget(e1.to, {
          via: 'sea',
          isSea: true,
          isAirborne: false,
          isRailDash: false,
          path: [fromId, e1.to]
        });

        if (this.state.cityOwners[e1.to] === enemy) {
          bombardList.push({
            cityId: e1.to,
            distKm: e1.distKm,
            clearsMine: Boolean(c1.minefield)
          });
        }

        if (this.state.cityOwners[e1.to] === faction) {
          for (const e2 of (WG_ADJ[e1.to] || [])) {
            if (e2.type !== 'sea' || e2.to === fromId || !this.isCityActive(e2.to)) continue;
            const c2 = WG_CITY_BY_ID[e2.to];
            if (!c2 || c2.neutral || !c2.isPort) continue;
            registerTarget(e2.to, {
              via: 'sea',
              isSea: true,
              isAirborne: false,
              isRailDash: false,
              path: [fromId, e1.to, e2.to]
            });
          }
        }
      }
    } else {
      // 陸軍通用：1 步 land / rail /（符合護航條件之）sea
      for (const e1 of adj) {
        const c1 = WG_CITY_BY_ID[e1.to];
        if (!c1 || c1.neutral) continue;
        if (e1.type === 'sea') {
          if (!isEscortedSea(e1)) continue;
          registerTarget(e1.to, {
            via: 'sea',
            isSea: true,
            isAirborne: false,
            isRailDash: false,
            unescortedMineRisk: Boolean(c1.minefield) && !this.hasFriendlyFleetNearSea(e1.to, faction, unit.id),
            path: [fromId, e1.to]
          });
        } else {
          registerTarget(e1.to, {
            via: e1.type,
            isSea: false,
            isAirborne: false,
            isRailDash: false,
            path: [fromId, e1.to]
          });
        }
      }

      // 裝甲列車：己方未斷橋鐵路上單回合連衝第 2 格（中繼城有友軍亦可借道）
      if (unit.type === 'train' && !this.isCitySabotaged(fromId)) {
        for (const e1 of adj) {
          if (e1.type !== 'rail' || !this.isCityActive(e1.to)) continue;
          if (this.state.cityOwners[e1.to] !== faction) continue;
          if (this.isCitySabotaged(e1.to)) continue;
          for (const e2 of (WG_ADJ[e1.to] || [])) {
            if (e2.type !== 'rail' || e2.to === fromId || !this.isCityActive(e2.to)) continue;
            if (this.isCitySabotaged(e2.to)) continue;
            registerTarget(e2.to, {
              via: 'rail',
              isSea: false,
              isAirborne: false,
              isRailDash: true,
              path: [fromId, e1.to, e2.to]
            });
          }
        }
      }

      // 空運魔導旅：600 km（嚴冬 420 km；前進機場 +100 km 免嚴冬；維克多 +120 km）內無視地形與敵阻隔空降 ＋ 空降破襲斷橋
      if (unit.type === 'airborne') {
        const airRangeKm = this.getUnitAirborneRangeKm(unit);
        const airTargets = getAirborneTargets(fromId, airRangeKm);
        for (const at of airTargets) {
          if (!this.isCityActive(at.cityId)) continue;
          const isAdjLand = adj.some((e) => e.to === at.cityId && (e.type === 'land' || e.type === 'rail'));
          if (!isAdjLand) {
            registerTarget(at.cityId, {
              via: 'air',
              isSea: hasAdjacentSeaTo(fromId, at.cityId),
              isAirborne: true,
              isRailDash: false,
              distKm: at.distKm,
              path: [fromId, at.cityId]
            });
          }
          if (this.state.cityOwners[at.cityId] === enemy) {
            sabotageList.push({
              cityId: at.cityId,
              distKm: at.distKm,
              alreadySabotaged: this.isCitySabotaged(at.cityId)
            });
          }
        }
      }
    }

    return {
      move: Array.from(moveMap.values()),
      attack: Array.from(attackMap.values()),
      sabotage: sabotageList,
      bombard: bombardList
    };
  }

  /**
   * 統計除指定攻擊者外，還有幾支友軍駐守於目標城相鄰格（陸／鐵／海）提供夾擊加成
   */
  countFlankSupport(targetCityId, faction, excludeUnitId) {
    let count = 0;
    const adj = WG_ADJ[targetCityId] || [];
    const seen = new Set();
    for (const e of adj) {
      if (seen.has(e.to)) continue;
      seen.add(e.to);
      const u = this.getUnitAtCity(e.to);
      if (u && u.id !== excludeUnitId && u.faction === faction && u.strength > 0) {
        count++;
      }
    }
    return Math.min(2, count);
  }

  /**
   * 計算戰鬥預期戰損、勝率與所有修正細項（含斷補 -40%、地形、艦砲破雷、水雷陣）
   */
  previewCombat(unitId, targetCityId, meta = null) {
    const atk = this.getUnitById(unitId);
    const city = WG_CITY_BY_ID[targetCityId];
    if (!atk || !city) return null;

    if (!meta) {
      const reach = this.getReachableTargets(unitId);
      meta = reach.attack.find((x) => x.cityId === targetCityId) ||
        reach.move.find((x) => x.cityId === targetCityId) ||
        { via: 'land', isSea: false, isAirborne: false };
    }

    const def = this.getUnitAtCity(targetCityId);
    const atkDef = WG_UNIT_TYPES[atk.type];
    const terrain = WG_TERRAIN_META[city.terrain] || WG_TERRAIN_META.plains;
    const season = this.getCurrentSeason();
    const isBreached = this.isCityFortBreached(targetCityId);
    // v5.0 修復「明牌伏擊」：previewCombat() 絕不提前洩漏敵方伏擊扣血！
    const ambushLoss = 0;
    const modifiers = [];

    if (!def || def.faction === atk.faction) {
      let mineRiskLoss = 0;
      const isMineActive = Boolean(meta.isSea && !meta.isAirborne && this.isMinefieldActive(targetCityId));
      const hasFleetHelp = atk.type === 'fleet' || Boolean(this.hasFriendlyFleetNearSea(targetCityId, atk.faction, atk.id));
      if (isMineActive && !hasFleetHelp) {
        mineRiskLoss = 25;
        modifiers.push({ label: '帝都灣水雷陣（無艦隊護航）', value: '-25 戰力', tone: 'bad' });
      } else if (isMineActive && hasFleetHelp) {
        modifiers.push({ label: '艦隊破雷護航', value: '安全登陸', tone: 'good' });
      }
      const totalEmptyLoss = mineRiskLoss;
      const winPctEmpty = totalEmptyLoss >= atk.strength ? 15 : 100;
      return {
        actionKind: 'attack',
        isEmptyCity: true,
        attacker: {
          id: atk.id, name: atk.name, type: atk.type, faction: atk.faction,
          strength: atk.strength, rank: atk.rank || 0, commanderId: atk.commanderId || null,
          unsupplied: Boolean(atk.unsupplied), entrenched: Boolean(atk.entrenched)
        },
        defender: null,
        city: {
          id: city.id, name: city.shortName, terrain: city.terrain,
          terrainLabel: terrain.label, isObjective: Boolean(city.isRepublicObjective)
        },
        atkPower: Math.round(atkDef.attack * (atk.strength / 100) * (atk.unsupplied ? 0.6 : 1) * (1 + (WG_RANK_BONUS[atk.rank || 0] || 0))),
        defPower: 0,
        rawCombatAtkLoss: 0,
        estAtkLoss: totalEmptyLoss,
        estDefLoss: 0,
        estAtkRemaining: Math.max(0, atk.strength - totalEmptyLoss),
        estDefRemaining: 0,
        willEliminateDefender: true,
        willCaptureEstimate: totalEmptyLoss < atk.strength,
        verdict: winPctEmpty >= 80 ? 'decisive' : 'risky',
        verdictLabel: winPctEmpty >= 80 ? '直接進佔' : '水雷高危',
        ambushLoss,
        hawkeCounterLoss: 0,
        extraAtkFlatLoss: totalEmptyLoss,
        winPct: winPctEmpty,
        isMineRisk: isMineActive && !hasFleetHelp,
        hasNavalSupport: isMineActive && hasFleetHelp,
        modifiers
      };
    }

    const defDef = WG_UNIT_TYPES[def.type];
    let atkMult = 1.0;
    let defMult = 1.0;
    let atkLossMult = 1.0;
    let hawkeCounterLoss = 0;
    let extraAtkFlatLoss = 0;
    let ignoreMountainDef = false;

    // 1. 補給判定（包餃子斷補 -40%）
    if (atk.unsupplied) {
      atkMult *= 0.60;
      modifiers.push({ label: '我方斷補', value: '-40%', tone: 'bad' });
    }
    if (def.unsupplied) {
      defMult *= 0.60;
      modifiers.push({ label: '敵方斷補（包圍）', value: '-40%', tone: 'good' });
    }

    // 1.2 老兵星等加成（★ +10% / ★★ +20% / ★★★ +30%）
    const atkRank = atk.rank || 0;
    if (atkRank > 0) {
      atkMult *= (1 + (WG_RANK_BONUS[atkRank] || 0));
      modifiers.push({ label: `我方老兵 ${'★'.repeat(atkRank)}`, value: `+${atkRank * 10}%`, tone: 'good' });
    }
    const defRank = def.rank || 0;
    if (defRank > 0) {
      defMult *= (1 + (WG_RANK_BONUS[defRank] || 0));
      modifiers.push({ label: `敵軍老兵 ${'★'.repeat(defRank)}`, value: `+${defRank * 10}%`, tone: 'bad' });
    }

    // 1.3 四季天氣修正（索倫·巴爾克無視春融泥沼）
    if (season.id === 'spring' && atk.type === 'train' && meta.via === 'land') {
      const nungpaMountainExempt = atk.faction === 'coalition' && city.terrain === 'mountain';
      if (atk.commanderId === 'cmd_soren') {
        modifiers.push({ label: '🎖索倫·巴爾克（高原機動）', value: '無視春融泥沼', tone: 'good' });
      } else if (!nungpaMountainExempt) {
        atkMult *= 0.85;
        modifiers.push({ label: '春融泥沼（非鐵路裝甲）', value: '-15%', tone: 'bad' });
      }
    } else if (season.id === 'summer') {
      atkMult *= 1.10;
      modifiers.push({ label: '盛夏決戰窗口', value: '+10%', tone: 'good' });
    }

    // 1.4 非對稱陣營兵種特質（v5.5 兩姑寺三代穩定器精銳化 + 四代魔法動態干擾與抑制塔庇護）
    const magicInfo = this.getMagicThreatInfo();
    const atkShielded = atk.faction === 'republic' && (this.isCityProtectedByNullPylon(atk.cityId) || this.isCityProtectedByNullPylon(targetCityId));
    const defShielded = def.faction === 'republic' && this.isCityProtectedByNullPylon(def.cityId);

    if (atk.faction === 'republic') {
      if (atk.type === 'infantry') {
        const b = WG_REP_STABILIZER_BONUS.infantryAtk;
        atkMult *= (1 + b);
        modifiers.push({ label: '穩定器步兵師精銳火力', value: `+${Math.round(b * 100)}%`, tone: 'good' });
      } else if (atk.type === 'train') {
        const b = WG_REP_STABILIZER_BONUS.trainAtk;
        atkMult *= (1 + b);
        modifiers.push({ label: '黑石裝甲穩控齊射', value: `+${Math.round(b * 100)}%`, tone: 'good' });
      } else if (atk.type === 'airborne') {
        const b = WG_REP_STABILIZER_BONUS.airborneAtk;
        atkMult *= (1 + b);
        modifiers.push({ label: '空運魔導突擊火力', value: `+${Math.round(b * 100)}%`, tone: 'good' });
      }
      if (atk.type !== 'fleet') {
        const lm = WG_REP_STABILIZER_BONUS.atkLossMult;
        atkLossMult *= lm;
        modifiers.push({ label: '三代魔力穩定器代差', value: `攻損 -${Math.round((1 - lm) * 100)}%`, tone: 'good' });
      }
      if (magicInfo.enabled && magicInfo.stage.repUnshieldedAtkPenalty > 0) {
        if (atkShielded) {
          modifiers.push({ label: '📡 反空間抑制塔庇護', value: '免疫四代干擾', tone: 'good' });
        } else {
          const p = magicInfo.stage.repUnshieldedAtkPenalty;
          atkMult *= (1 - p);
          modifiers.push({ label: `🔮 四代空間擾動（${magicInfo.stage.label}）`, value: `-${Math.round(p * 100)}%`, tone: 'bad' });
        }
      }
    }
    if (def.faction === 'republic' && def.type !== 'fleet') {
      const db = WG_REP_STABILIZER_BONUS.defBonus || 0;
      if (db > 0) {
        defMult *= (1 + db);
        modifiers.push({ label: '三代穩定器精銳防禦', value: `+${Math.round(db * 100)}%`, tone: 'good' });
      }
      if (magicInfo.enabled && magicInfo.stage.repUnshieldedAtkPenalty > 0 && defShielded) {
        modifiers.push({ label: '📡 反空間抑制塔庇護', value: '免疫四代過載', tone: 'good' });
      }
    }
    if (atk.faction === 'coalition' && magicInfo.enabled && magicInfo.stage.coaAtkBonus > 0) {
      const cb = magicInfo.stage.coaAtkBonus;
      atkMult *= (1 + cb);
      modifiers.push({ label: `🔮 四代魔法加持（${magicInfo.stage.label}）`, value: `+${Math.round(cb * 100)}%`, tone: 'good' });
    }
    if (def.faction === 'coalition' && def.type === 'infantry') {
      defMult *= 1.10;
      modifiers.push({ label: '邦聯守備師防禦', value: '+10%', tone: 'bad' });
    }
    if (atk.faction === 'coalition' && atk.type === 'train') {
      if (terrain.isPlains || city.terrain === 'mountain') {
        atkMult *= 1.15;
        modifiers.push({ label: '農帕疾族裝甲突擊', value: '+15%', tone: 'good' });
      }
      if (city.terrain === 'mountain') {
        ignoreMountainDef = true;
      }
    }
    if (def.faction === 'coalition' && def.type === 'airborne' && atk.type === 'airborne') {
      defMult *= 1.25;
      modifiers.push({ label: '希國皇家翼衛空防', value: '+25%', tone: 'bad' });
    }
    if (def.faction === 'coalition' && def.type === 'fleet' && WG_IMPERIAL_BAY_CITIES.includes(city.id)) {
      defMult *= 1.20;
      modifiers.push({ label: '帝都灣鐵甲艦隊防禦', value: '+20%', tone: 'bad' });
    }

    // 1.5 核心首都本土防禦加成（雙子星 / 帝都 / 薩拉托）
    if (
      (def.faction === 'republic' && city.isRepublicCore) ||
      (def.faction === 'coalition' && city.isUltimateObjective)
    ) {
      defMult *= 1.25;
      modifiers.push({ label: '首都核心防線', value: '+25%', tone: 'bad' });
    }

    // 2. 地形、步兵山地／要塞、掘壕固守與魔導掘進機破堡（阿諾德無視掘壕固守）
    const isAirAttack = Boolean(meta.isAirborne || atk.type === 'airborne');
    if (isBreached) {
      modifiers.push({ label: '魔導掘進機破堡', value: '無視地形／工事與地下網', tone: 'good' });
    } else {
      if (isAirAttack) {
        if (terrain.defBonus > 0) {
          modifiers.push({ label: '空運垂降突擊', value: `無視 ${terrain.label} 加成`, tone: 'good' });
        }
      } else if (ignoreMountainDef && city.terrain === 'mountain') {
        modifiers.push({ label: '農帕疾族山地適應', value: '無視山地防禦', tone: 'good' });
      } else {
        if (terrain.defBonus > 0) {
          defMult *= (1 + terrain.defBonus);
          modifiers.push({ label: `${terrain.label}防禦`, value: `+${Math.round(terrain.defBonus * 100)}%`, tone: 'bad' });
        }
        if (def.type === 'infantry' && (city.terrain === 'mountain' || city.terrain === 'fortress')) {
          defMult *= 1.20;
          modifiers.push({ label: '步兵山地／要塞專精', value: '+20%', tone: 'bad' });
        }
      }
      if (def.entrenched) {
        if (atk.commanderId === 'cmd_arnold') {
          modifiers.push({ label: '🎖阿諾德營長（破壕攻堅）', value: '無視掘壕固守', tone: 'good' });
        } else {
          defMult *= (1 + WG_ENTRENCH_DEF_BONUS);
          modifiers.push({ label: '掘壕固守掩體', value: '+25%', tone: 'bad' });
        }
      }
    }

    // 2.5 正史名城防禦特質（阿諾德無視絲族地下感應網反傷）
    if (city.id === 'sofiavia' && def.faction === 'coalition' && !isBreached) {
      if (atk.commanderId === 'cmd_arnold') {
        modifiers.push({ label: '🎖阿諾德營長（反感應滲透）', value: '無視絲族地下網反傷', tone: 'good' });
      } else {
        extraAtkFlatLoss += 10;
        modifiers.push({ label: '絲族地下感應網反傷', value: '+10 戰損', tone: 'bad' });
      }
    }
    if ((city.id === 'sefir' || city.id === 'alvia') && def.faction === 'coalition' && isAirAttack) {
      defMult *= 1.15;
      modifiers.push({ label: '風息高空空防', value: '+15%', tone: 'bad' });
    }
    if ((city.id === 'vyat' || city.id === 'holg') && def.faction === 'coalition' && season.id === 'winter') {
      defMult *= 1.20;
      modifiers.push({ label: '霜族凍土防線（嚴冬）', value: '+20%', tone: 'bad' });
    }
    if ((city.id === 'yindong' || city.id === 'erna') && def.faction === 'republic' && !isBreached) {
      defMult *= 1.20;
      modifiers.push({ label: '雙子星水泥要塞群', value: '+20%', tone: 'bad' });
    }
    let drevaRailNetActive = false;
    if (city.id === 'dreva' && def.faction === 'coalition' && !isBreached && !this.isCitySabotaged('dreva')) {
      drevaRailNetActive = true;
      defMult *= 1.20;
      modifiers.push({ label: '德雷瓦鐵路防線網（掘進／斷橋可破）', value: '+20% / 免裝甲克制', tone: 'bad' });
    }
    if (city.id === 'kalmo' && def.faction === 'coalition') {
      const hasStraitFleet = this.getUnitsByFaction('coalition').some(
        (u) => u.type === 'fleet' && WG_STRAIT_305MM_PORTS.includes(u.cityId)
      );
      if (hasStraitFleet) {
        defMult *= 1.15;
        modifiers.push({ label: '海峽 305mm 艦砲鐵壁', value: '+15%', tone: 'bad' });
      }
    }

    // 2.8 v5.0 名將與高階術師指揮官戰鬥加成
    if (atk.commanderId === 'cmd_lucas' && atk.type === 'train') {
      atkLossMult *= 0.75;
      modifiers.push({ label: '🎖盧卡斯上校（裝甲突擊）', value: '攻損 -25%', tone: 'good' });
      if (atk.blitzFollowupBonus) {
        atkMult *= 1.10;
        modifiers.push({ label: '🎖盧卡斯上校（閃擊追擊）', value: '攻擊 +10%', tone: 'good' });
      }
    }
    if (atk.commanderId === 'cmd_victor' && isAirAttack) {
      modifiers.push({ label: '🎖維克多·蘭登（空運魔導旅長）', value: '射程 +120km／破襲免傷 3T', tone: 'good' });
    }
    if (atk.commanderId === 'cmd_soren') {
      atkMult *= 1.15;
      modifiers.push({ label: '🎖索倫·巴爾克（高原鐵騎）', value: '攻擊 +15%', tone: 'good' });
    }
    if (atk.commanderId === 'cmd_admiral' && atk.type === 'fleet') {
      atkMult *= 1.20;
      modifiers.push({ label: '🎖帝國艦隊總長（旗艦強攻）', value: '+20%', tone: 'good' });
    }
    if (def.commanderId === 'cmd_hawke') {
      defMult *= 1.15;
      hawkeCounterLoss = 10;
      extraAtkFlatLoss += 10;
      modifiers.push({ label: '🎖霍克將軍（重裝防禦＋反擊）', value: '防 +15% / 攻方 -10 反傷', tone: 'bad' });
    }
    if (def.commanderId === 'cmd_lorenz') {
      if (city.terrain === 'fortress' || city.terrain === 'harbor_fort' || city.terrain === 'urban' || city.isCapital) {
        defMult *= 1.15;
        modifiers.push({ label: '🎖洛倫茲司令（要塞／都城防禦）', value: '+15%', tone: 'bad' });
      }
      if (!this.state.commanders?.cmd_lorenz?.lastStandUsed) {
        modifiers.push({ label: '🎖洛倫茲「死守城垣」（未觸發）', value: '致死鎖血 15／反傷 -12', tone: 'bad' });
      }
    }
    if (def.commanderId === 'cmd_admiral' && def.type === 'fleet') {
      defMult *= 1.20;
      modifiers.push({ label: '🎖帝國艦隊總長（旗艦防衛）', value: '+20%', tone: 'bad' });
    }
    if (def.faction === 'coalition' && city.isPort) {
      const admUnit = this.getCommanderUnit('cmd_admiral');
      if (admUnit && admUnit.type === 'fleet' && WG_CITY_BY_ID[admUnit.cityId]?.isPort) {
        const covered = admUnit.cityId === city.id ||
          (WG_ADJ[admUnit.cityId] || []).some((e) => e.type === 'sea' && e.to === city.id);
        if (covered) {
          defMult *= 1.15;
          modifiers.push({ label: '🎖艦隊總長・艦砲援護防禦', value: '+15%', tone: 'bad' });
        }
      }
    }

    // 3. 裝甲列車突破步兵克制（德雷瓦鐵路防線網生效時免疫）
    if (atk.type === 'train' && def.type === 'infantry' && !drevaRailNetActive) {
      if (terrain.isPlains) {
        atkMult *= 1.25;
        modifiers.push({ label: '裝甲平原突破步兵', value: '+25%', tone: 'good' });
      } else if (city.terrain === 'urban') {
        atkMult *= 1.10;
        modifiers.push({ label: '裝甲都城突擊步兵', value: '+10%', tone: 'good' });
      }
    }

    // 4. 遠洋艦隊支援與帝都灣水雷陣
    let hasNavalSupport = false;
    let isMineRisk = false;
    if (city.isPort) {
      const friendFleet = atk.type === 'fleet' ? atk : this.hasFriendlyFleetNearSea(targetCityId, atk.faction, atk.id);
      if (atk.type === 'fleet') {
        const portBonus = atk.faction === 'republic' ? 1.20 : 1.15;
        atkMult *= portBonus;
        modifiers.push({
          label: atk.faction === 'republic' ? '遠洋無畏艦隊攻港' : '艦隊重砲壓制港城',
          value: `+${Math.round((portBonus - 1) * 100)}%`,
          tone: 'good'
        });
      } else if (friendFleet) {
        atkMult *= 1.20;
        modifiers.push({ label: '友軍艦隊跨海砲擊支援', value: '+20%', tone: 'good' });
      }

      if (meta.isSea && !meta.isAirborne && this.isMinefieldActive(targetCityId)) {
        if (friendFleet) {
          atkMult *= 1.25;
          hasNavalSupport = true;
          modifiers.push({ label: '帝都灣破雷支援', value: '+25%', tone: 'good' });
        } else {
          atkMult *= 0.55;
          extraAtkFlatLoss += 25;
          isMineRisk = true;
          modifiers.push({ label: '帝都灣水雷陣（強攻重創）', value: '-45% / +25 戰損', tone: 'bad' });
        }
      }
    }

    // 5. 多向夾擊加成
    const flankCount = this.countFlankSupport(targetCityId, atk.faction, atk.id);
    if (flankCount > 0) {
      const bonus = flankCount * 0.10;
      atkMult *= (1 + bonus);
      modifiers.push({ label: `多線夾擊（${flankCount} 路）`, value: `+${Math.round(bonus * 100)}%`, tone: 'good' });
    }

    const atkPower = Math.max(4, atkDef.attack * (0.30 + 0.70 * (atk.strength / 100)) * atkMult);
    const defPower = Math.max(4, defDef.defense * (0.30 + 0.70 * (def.strength / 100)) * defMult);
    const ratio = atkPower / Math.max(1, defPower);

    const estDefLoss = clamp(Math.round(38 * Math.pow(ratio, 0.9)), 10, 100);
    const rawCombatAtkLoss = Math.round(24 * Math.pow(1 / ratio, 0.9) * atkLossMult);
    const estAtkLoss = clamp(rawCombatAtkLoss + extraAtkFlatLoss, 4, 98);
    const killMargin = estDefLoss - (def.strength - 10);
    const winPct = clamp(
      Math.round(52 + (ratio - 1) * 38 + (killMargin >= 0 ? 22 : Math.max(-18, killMargin * 0.4)) - (extraAtkFlatLoss > 0 ? Math.min(28, extraAtkFlatLoss * 0.85) : 0)),
      8,
      97
    );

    const verdict = winPct >= 80 ? 'decisive'
      : winPct >= 60 ? 'advantage'
        : winPct >= 42 ? 'even'
          : 'risky';
    const verdictLabel = verdict === 'decisive' ? '必克奪城'
      : verdict === 'advantage' ? '優勢強攻'
        : verdict === 'even' ? '慘烈拉鋸'
          : '高風險受挫';
    const estAtkRemaining = Math.max(0, atk.strength - estAtkLoss);
    const estDefRemaining = Math.max(0, def.strength - estDefLoss);

    return {
      actionKind: 'attack',
      isEmptyCity: false,
      attacker: {
        id: atk.id, name: atk.name, type: atk.type, faction: atk.faction,
        strength: atk.strength, rank: atk.rank || 0, commanderId: atk.commanderId || null,
        unsupplied: Boolean(atk.unsupplied), entrenched: Boolean(atk.entrenched)
      },
      defender: {
        id: def.id, name: def.name, type: def.type, faction: def.faction,
        strength: def.strength, rank: def.rank || 0, commanderId: def.commanderId || null,
        unsupplied: Boolean(def.unsupplied), entrenched: Boolean(def.entrenched)
      },
      city: {
        id: city.id, name: city.shortName, terrain: city.terrain,
        terrainLabel: terrain.label, isObjective: Boolean(city.isRepublicObjective)
      },
      atkPower: Math.round(atkPower),
      defPower: Math.round(defPower),
      rawCombatAtkLoss,
      estAtkLoss,
      estDefLoss,
      estAtkRemaining,
      estDefRemaining,
      willEliminateDefender: def.strength - estDefLoss <= 0,
      willCaptureEstimate: def.strength - estDefLoss <= 10,
      verdict,
      verdictLabel,
      ambushLoss,
      hawkeCounterLoss,
      extraAtkFlatLoss,
      winPct,
      isMineRisk,
      hasNavalSupport,
      modifiers
    };
  }

  /**
   * 預估空降破襲（sabotage）或艦砲砲擊（bombard）之戰術效益與損耗
   */
  previewSpecialAction(unitId, actionType, targetCityId) {
    const atk = this.getUnitById(unitId);
    const city = WG_CITY_BY_ID[targetCityId];
    if (!atk || !city || !this.isCityActive(targetCityId)) return null;
    const def = this.getUnitAtCity(targetCityId);
    const terrain = WG_TERRAIN_META[city.terrain] || WG_TERRAIN_META.plains;

    if (actionType === 'sabotage') {
      const isVictor = atk.commanderId === 'cmd_victor';
      const turns = isVictor ? 3 : WG_SABOTAGE_TURNS;
      const selfLoss = (def && def.faction !== atk.faction && !isVictor) ? 12 : 0;
      const modifiers = [
        { label: `切斷樞紐補給網`, value: `斷橋 ${turns} 回合`, tone: 'good' },
        { label: '目標產能受創', value: 'IP 減半', tone: 'good' }
      ];
      if (isVictor) {
        modifiers.push({ label: '🎖 維克多·蘭登', value: '延長 +1 回合且免反傷', tone: 'good' });
      } else if (selfLoss > 0) {
        modifiers.push({ label: '城內駐軍對空防禦', value: `預估損耗 -${selfLoss}`, tone: 'bad' });
      } else {
        modifiers.push({ label: '城內空防無阻', value: '無損破襲', tone: 'good' });
      }
      return {
        actionKind: 'sabotage',
        attacker: {
          id: atk.id, name: atk.name, type: atk.type, faction: atk.faction,
          strength: atk.strength, rank: atk.rank || 0, commanderId: atk.commanderId || null
        },
        defender: def ? {
          id: def.id, name: def.name, type: def.type, faction: def.faction,
          strength: def.strength, rank: def.rank || 0, commanderId: def.commanderId || null
        } : null,
        city: { id: city.id, name: city.shortName, terrain: city.terrain, terrainLabel: terrain.label },
        turns,
        estAtkLoss: selfLoss,
        estAtkRemaining: Math.max(0, atk.strength - selfLoss),
        estDefLoss: 0,
        winPct: 100,
        verdict: 'decisive',
        verdictLabel: '斷橋破襲',
        modifiers
      };
    }

    if (actionType === 'bombard') {
      const clearsMine = Boolean(city.minefield && this.isMinefieldActive(targetCityId));
      const estDefLoss = def && def.faction !== atk.faction ? 21 : 0;
      const modifiers = [];
      if (clearsMine) {
        modifiers.push({ label: '掃蕩帝都灣水雷陣', value: `清除 ${WG_MINE_CLEAR_TURNS} 回合`, tone: 'good' });
      }
      if (def && def.faction !== atk.faction) {
        modifiers.push({ label: '跨海艦砲覆蓋打擊', value: '預估 -18～-24 戰力', tone: 'good' });
        modifiers.push({ label: '安全射程砲擊', value: '我方零反傷', tone: 'good' });
      } else {
        modifiers.push({ label: '無敵方駐軍', value: clearsMine ? '僅掃雷開道' : '空城壓制', tone: 'warn' });
      }
      return {
        actionKind: 'bombard',
        attacker: {
          id: atk.id, name: atk.name, type: atk.type, faction: atk.faction,
          strength: atk.strength, rank: atk.rank || 0, commanderId: atk.commanderId || null
        },
        defender: def ? {
          id: def.id, name: def.name, type: def.type, faction: def.faction,
          strength: def.strength, rank: def.rank || 0, commanderId: def.commanderId || null
        } : null,
        city: { id: city.id, name: city.shortName, terrain: city.terrain, terrainLabel: terrain.label },
        clearsMine,
        estAtkLoss: 0,
        estAtkRemaining: atk.strength,
        estDefLoss,
        estDefRemaining: def ? Math.max(0, def.strength - estDefLoss) : 0,
        winPct: 100,
        verdict: 'advantage',
        verdictLabel: clearsMine ? '掃雷砲擊' : '艦砲覆蓋',
        modifiers
      };
    }

    return null;
  }

  canRecruitAt(cityId, unitType, faction = this.state.activeFaction) {
    if (this.state.victory) return { ok: false, reason: '戰局已結束' };
    if (!this.isCityActive(cityId)) return { ok: false, reason: '非本戰役活躍節點' };
    const uDef = WG_UNIT_TYPES[unitType];
    const city = WG_CITY_BY_ID[cityId];
    if (!uDef || !city) return { ok: false, reason: '無效的城池或兵種' };
    if (city.neutral) return { ok: false, reason: '維倫丹為武裝中立緩衝區' };
    if (this.state.cityOwners[cityId] !== faction) return { ok: false, reason: '非己方控制城市' };
    const hasFoundry = faction === 'republic' && this.hasWarFoundry(cityId);
    if (city.isOutpost) {
      if (!(unitType === 'airborne' && this.hasAirfield(cityId)) && !hasFoundry) {
        return { ok: false, reason: '野戰據點不可徵兵，需建野戰機場（空運）或合成兵工廠（陸軍）' };
      }
    } else if (!city.isRecruitHub && !(unitType === 'airborne' && this.hasAirfield(cityId)) && !hasFoundry) {
      return { ok: false, reason: '非徵兵核心樞紐（擴建機場或合成兵工廠可就地徵兵）' };
    }
    if (uDef.portOnly && !city.isPort) return { ok: false, reason: '鐵甲艦隊僅能於港城徵召' };
    if (this.isCitySabotaged(cityId)) return { ok: false, reason: '鐵路樞紐斷橋修復中' };
    if (!this.getCitySupplyState(cityId, faction)) return { ok: false, reason: '城市斷補，無法徵召新軍' };
    if (this.getUnitAtCity(cityId)) return { ok: false, reason: '該城已有駐軍（每城限 1 支）' };
    const cap = this.getFactionUnitCap(faction);
    if (this.getUnitsByFaction(faction).length >= cap) {
      return {
        ok: false,
        reason: faction === 'republic'
          ? `已達兩姑寺編制上限（${cap} 支）；可建「佔領區合成兵工廠」各擴編 +${WG_WAR_FOUNDRY_CAP_BONUS}`
          : `已達聯軍編制上限（${cap} 支）`
      };
    }
    if ((this.state.ip[faction] || 0) < uDef.cost) return { ok: false, reason: `軍工 IP 不足（需 ${uDef.cost} IP）` };
    return { ok: true };
  }

  getRecruitableCities(unitType, faction = this.state.activeFaction) {
    return this.getActiveCities().filter((c) => this.canRecruitAt(c.id, unitType, faction).ok).map((c) => c.id);
  }

  recruitUnit(cityId, unitType, faction = this.state.activeFaction) {
    const check = this.canRecruitAt(cityId, unitType, faction);
    if (!check.ok) return check;

    const uDef = getUnitProfile(unitType, faction);
    const city = WG_CITY_BY_ID[cityId];
    this.state.ip[faction] -= uDef.cost;

    const unit = {
      id: `wg_${faction}_${this.state.nextUnitSeq++}`,
      faction,
      type: unitType,
      name: `${city.shortName}${uDef.shortName}${unitType === 'fleet' ? '' : ''}`,
      cityId,
      strength: 100,
      hasActed: true,
      unsupplied: false,
      newlyRecruited: true,
      xp: 0,
      rank: 0,
      entrenched: false,
      shockedTurns: 0,
      shockedThisTurn: false,
      blitzUsedThisTurn: false,
      blitzFollowupBonus: false,
      commanderId: null
    };
    this.state.units.push(unit);
    this.state.stats.recruits[faction] = (this.state.stats.recruits[faction] || 0) + 1;
    this.recomputeSupply();
    this.addLog(faction, `於【${city.shortName}】徵召 ${uDef.name}（-${uDef.cost} IP）。`, 'recruit');

    return {
      ok: true,
      kind: 'recruit',
      unitId: unit.id,
      toCityId: cityId,
      label: `新編 ${uDef.shortName}`,
      tone: faction === 'republic' ? 'amber' : 'cyan',
      sound: unitType === 'train' ? 'train' : 'stamp'
    };
  }

  canReinforce(unitId) {
    const unit = this.getUnitById(unitId);
    if (!unit || unit.strength <= 0) return { ok: false, reason: '單位不存在' };
    if (this.state.victory) return { ok: false, reason: '戰局已結束' };
    if (unit.faction !== this.state.activeFaction) return { ok: false, reason: '非當前行動陣營' };
    if (unit.hasActed || unit.shockedThisTurn) return { ok: false, reason: '本回合無法行動' };
    if (unit.unsupplied) return { ok: false, reason: '斷補狀態無法補員' };
    if (unit.strength >= 100) return { ok: false, reason: '已達滿編戰力' };
    const cost = this.getReinforceCost();
    if (this.state.ip[unit.faction] < cost) return { ok: false, reason: `補員需 ${cost} IP` };
    return { ok: true, cost };
  }

  canEntrench(unitId) {
    const unit = this.getUnitById(unitId);
    if (!unit || unit.strength <= 0) return { ok: false, reason: '單位不存在' };
    if (this.state.victory) return { ok: false, reason: '戰局已結束' };
    if (unit.faction !== this.state.activeFaction) return { ok: false, reason: '非當前行動陣營' };
    if (unit.type !== 'infantry') return { ok: false, reason: '僅步兵師可掘壕固守' };
    if (unit.hasActed || unit.shockedThisTurn) return { ok: false, reason: '本回合無法行動' };
    if (unit.entrenched) return { ok: false, reason: '已處於掘壕固守狀態' };
    return { ok: true };
  }

  executeUnitAction(unitId, actionType, targetCityId = null) {
    if (this.state.victory) return { ok: false, reason: '戰局已結束' };
    const unit = this.getUnitById(unitId);
    if (!unit || unit.strength <= 0) return { ok: false, reason: '無效單位' };
    if (unit.faction !== this.state.activeFaction) return { ok: false, reason: '非當前行動陣營' };
    if (unit.shockedThisTurn) return { ok: false, reason: '該單位遭空間震盪癱瘓，本回合無法行動' };
    if (unit.hasActed) return { ok: false, reason: '該單位本回合已行動' };

    const faction = unit.faction;
    const fromCityId = unit.cityId;
    const fromCity = WG_CITY_BY_ID[fromCityId];

    // 0. 步兵專屬：掘壕固守（防禦 +25%）
    if (actionType === 'entrench') {
      const check = this.canEntrench(unitId);
      if (!check.ok) return check;
      unit.entrenched = true;
      unit.hasActed = true;
      this.addLog(faction, `🛡 【${unit.name}】於【${fromCity.shortName}】掘壕固守（防禦 +25%）。`, 'good');
      return {
        ok: true,
        kind: 'entrench',
        unitId,
        fromCityId,
        toCityId: fromCityId,
        label: '🛡 掘壕固守 +25%',
        tone: 'cyan',
        sound: 'stamp'
      };
    }

    // 1. 原地補員（保留老兵等級）
    if (actionType === 'reinforce') {
      const check = this.canReinforce(unitId);
      if (!check.ok) return check;
      const cost = check.cost || this.getReinforceCost();
      const before = unit.strength;
      unit.strength = Math.min(100, unit.strength + WG_REINFORCE_AMOUNT);
      unit.hasActed = true;
      this.state.ip[faction] -= cost;
      const gained = unit.strength - before;
      this.addLog(faction, `【${unit.name}】於${fromCity.shortName}整補 +${gained}（現 ${unit.strength}，-${cost} IP）。`, 'good');
      return {
        ok: true,
        kind: 'reinforce',
        unitId,
        fromCityId,
        toCityId: fromCityId,
        label: `整補 +${gained}`,
        tone: 'green',
        sound: 'stamp'
      };
    }

    const reach = this.getReachableTargets(unitId);
    const targetCity = WG_CITY_BY_ID[targetCityId];
    if (!targetCity || targetCity.neutral) return { ok: false, reason: '無效目標城池' };

    // 2. 空運魔導旅：空降破襲（炸斷敵鐵路樞紐 2 回合；維克多·蘭登免受守軍反傷且延長至 3 回合）
    if (actionType === 'sabotage') {
      const sab = reach.sabotage.find((x) => x.cityId === targetCityId);
      if (!sab) return { ok: false, reason: '不在空降破襲範圍' };
      const isVictor = unit.commanderId === 'cmd_victor';
      const sabTurns = isVictor ? 3 : WG_SABOTAGE_TURNS;
      unit.hasActed = true;
      unit.blitzFollowupBonus = false;
      this.state.sabotageTurns[targetCityId] = Math.max(this.state.sabotageTurns[targetCityId] || 0, sabTurns);
      this.state.stats.sabotageCount++;

      // 維克多·蘭登空降破襲免受守軍反傷
      let atkLoss = 0;
      const guard = this.getUnitAtCity(targetCityId);
      if (guard && guard.faction !== faction && !isVictor) {
        atkLoss = Math.min(12, Math.max(4, Math.round(guard.strength * 0.08)));
        unit.strength = Math.max(10, unit.strength - atkLoss);
      }
      this.recomputeSupply();
      this.addLog(
        faction,
        `💣 【${unit.name}】空降破襲【${targetCity.shortName}】，炸斷鐵路樞紐 ${sabTurns} 回合${isVictor ? '（維克多免反傷）' : atkLoss ? `（損耗 -${atkLoss}）` : ''}！`,
        'warn'
      );
      return {
        ok: true,
        kind: 'sabotage',
        unitId,
        fromCityId,
        toCityId: targetCityId,
        isAirborne: true,
        bounceBack: true,
        atkLoss,
        sabotageTurns: sabTurns,
        label: `破襲斷橋 ${sabTurns} 回合`,
        tone: 'orange',
        sound: 'blast'
      };
    }

    // 3. 遠洋鐵甲艦隊：跨海砲擊破雷（帝國近衛艦隊總長砲擊 +20%）
    if (actionType === 'bombard') {
      const bm = reach.bombard.find((x) => x.cityId === targetCityId);
      if (!bm) return { ok: false, reason: '不在艦砲射程內' };
      unit.hasActed = true;
      unit.blitzFollowupBonus = false;
      const guard = this.getUnitAtCity(targetCityId);
      let defLoss = 0;
      let killed = false;
      if (guard && guard.faction !== faction) {
        const admMult = (unit.commanderId === 'cmd_admiral' && unit.type === 'fleet') ? 1.20 : 1.0;
        defLoss = Math.round(22 * admMult * (0.5 + 0.5 * (unit.strength / 100)) * (unit.unsupplied ? 0.6 : 1));
        guard.strength = Math.max(0, guard.strength - defLoss);
        this._addCp(faction, WG_CP_PER_BATTLE);
        if (guard.strength <= 0) {
          killed = true;
          this._destroyUnit(guard);
        }
      }
      const promotedRank = killed ? this._grantUnitXp(unit, WG_XP_BONUS_KILL_OR_CAPTURE) : 0;
      let cleared = false;
      if (targetCity.minefield) {
        this.state.mineClearedTurns[targetCityId] = Math.max(this.state.mineClearedTurns[targetCityId] || 0, WG_MINE_CLEAR_TURNS);
        cleared = true;
      }
      this.state.combatEventSeq++;
      this.addLog(
        faction,
        `💥 【${unit.name}】跨海砲擊【${targetCity.shortName}】${defLoss ? `（敵損 -${defLoss}）` : ''}${cleared ? '，成功掃除水雷陣' : ''}。`,
        'good'
      );
      return {
        ok: true,
        kind: 'bombard',
        unitId,
        fromCityId,
        toCityId: targetCityId,
        defLoss,
        clearedMine: cleared,
        promotedRank,
        label: cleared ? `破雷砲擊 -${defLoss}` : `艦砲 -${defLoss}`,
        tone: 'cyan',
        sound: 'artillery'
      };
    }

    // 4. 移動（己方空城；阿諾德營長配屬步兵移防後自動免費掘壕固守）
    if (actionType === 'move') {
      const mv = reach.move.find((x) => x.cityId === targetCityId);
      if (!mv) return { ok: false, reason: '目標城不可移動進入' };
      unit.cityId = targetCityId;
      unit.blitzFollowupBonus = false;
      const autoEntrench = unit.commanderId === 'cmd_arnold' && unit.type === 'infantry';
      unit.entrenched = autoEntrench;
      unit.hasActed = true;
      this.recomputeSupply();
      const viaTxt = mv.isAirborne ? '空降轉進' : mv.isRailDash ? '鐵路疾馳' : mv.isSea ? '海運航行' : '移防';
      this.addLog(
        faction,
        `【${unit.name}】${viaTxt}至【${targetCity.shortName}】${autoEntrench ? '（🎖阿諾德：自動掘壕固守 🛡）' : ''}。`,
        autoEntrench ? 'good' : 'info'
      );
      return {
        ok: true,
        kind: 'move',
        unitId,
        fromCityId,
        toCityId: targetCityId,
        isAirborne: Boolean(mv.isAirborne),
        autoEntrench,
        label: autoEntrench ? `${viaTxt}・自動掘壕 🛡` : viaTxt,
        tone: autoEntrench ? 'good' : 'cyan',
        sound: unit.type === 'train' ? 'train' : 'stamp'
      };
    }

    // 5. 進攻敵城（含空城佔領、隱藏地下絲網伏擊與名將實戰修正）
    if (actionType === 'attack') {
      const atkMeta = reach.attack.find((x) => x.cityId === targetCityId);
      if (!atkMeta) return { ok: false, reason: '目標敵城不在攻擊範圍' };

      const prev = this.previewCombat(unitId, targetCityId, atkMeta);
      const defender = this.getUnitAtCity(targetCityId);
      unit.hasActed = true;
      unit.blitzFollowupBonus = false;

      // 優先觸發敵方隱藏之「地下絲網伏擊」先手傷亡（-20）
      let ambushTriggered = false;
      let ambushLoss = 0;
      const ambush = this.getCityAmbush(targetCityId);
      if (ambush && ambush.faction !== faction && ambush.turns > 0) {
        ambushTriggered = true;
        ambushLoss = 20;
        delete this.state.ambushCities[targetCityId];
        unit.strength = Math.max(0, unit.strength - ambushLoss);
        this.addLog(
          ambush.faction,
          `🕸 【${targetCity.shortName}】地下絲網伏擊觸發！來襲之【${unit.name}】先手損耗 -${ambushLoss}！`,
          'warn'
        );
        if (unit.strength <= 0) {
          this._destroyUnit(unit);
          this.recomputeSupply();
          this._checkVictory();
          return {
            ok: true,
            kind: 'attack',
            unitId,
            fromCityId,
            toCityId: targetCityId,
            hadDefender: Boolean(defender),
            captured: false,
            attackerDestroyed: true,
            ambushTriggered: true,
            ambushLoss,
            atkLoss: ambushLoss,
            defLoss: 0,
            label: '伏擊覆滅',
            tone: 'red',
            sound: 'blast'
          };
        }
      }

      if (!defender) {
        // 空城直接佔領（僅計帝都灣無護航水雷損耗；機場易手即損毀）
        const mineLoss = Math.max(0, prev.estAtkLoss);
        unit.strength = Math.max(0, unit.strength - mineLoss);
        if (unit.strength <= 0) {
          this._destroyUnit(unit);
          this.recomputeSupply();
          this.addLog(faction, `【${unit.name}】強渡【${targetCity.shortName}】誤觸水雷陣全滅！`, 'bad');
          this._checkVictory();
          return {
            ok: true,
            kind: 'attack',
            unitId,
            fromCityId,
            toCityId: targetCityId,
            hadDefender: false,
            captured: false,
            attackerDestroyed: true,
            ambushTriggered,
            ambushLoss,
            atkLoss: mineLoss + ambushLoss,
            defLoss: 0,
            label: '觸雷全滅',
            tone: 'red',
            sound: 'blast'
          };
        }

        this._handleCityStructureLossAndMagic(targetCityId, faction);
        this.state.cityOwners[targetCityId] = faction;
        unit.cityId = targetCityId;
        unit.entrenched = false;
        if (faction === 'republic') this.state.stats.republicCaptured++;
        else this.state.stats.coalitionCaptured++;
        this.state.combatEventSeq++;
        const sorenBonus = unit.commanderId === 'cmd_soren' ? 10 : 0;
        this._addCp(faction, WG_CP_PER_CAPTURE + sorenBonus);
        const promotedRank = this._grantUnitXp(unit, WG_XP_BONUS_KILL_OR_CAPTURE);
        this.recomputeSupply();
        this.addLog(
          faction,
          `🚩 【${unit.name}】攻佔空防之【${targetCity.shortName}】${(mineLoss + ambushLoss) ? `（損耗 -${mineLoss + ambushLoss}）` : ''}（+${WG_CP_PER_CAPTURE + sorenBonus} CP${sorenBonus ? '，含索倫獎勵' : ''}）！`,
          'good'
        );
        this._checkVictory();
        return {
          ok: true,
          kind: 'attack',
          unitId,
          fromCityId,
          toCityId: targetCityId,
          hadDefender: false,
          captured: true,
          ambushTriggered,
          ambushLoss,
          sorenBonus,
          promotedRank,
          isAirborne: Boolean(atkMeta.isAirborne),
          atkLoss: mineLoss + ambushLoss,
          defLoss: 0,
          label: `佔領 ${targetCity.shortName}`,
          tone: 'green',
          sound: (mineLoss > 0 || ambushTriggered) ? 'blast' : 'stamp'
        };
      }

      // 兩軍實戰（加入 ±6% 確定性波動；平損額外扣項包含霍克反傷、地下網、水雷陣）
      this.state.stats.battles++;
      this.state.combatEventSeq++;
      const jitterA = 0.94 + this._rand() * 0.12;
      const jitterD = 0.94 + this._rand() * 0.12;
      const nonAmbushFlat = Math.max(0, prev.extraAtkFlatLoss || 0);
      const baseRawAtk = Number.isFinite(prev.rawCombatAtkLoss) ? prev.rawCombatAtkLoss : Math.max(4, prev.estAtkLoss - nonAmbushFlat);
      const combatAtkLoss = clamp(Math.round(baseRawAtk * jitterD) + nonAmbushFlat, 4, 98);
      const defLoss = clamp(Math.round(prev.estDefLoss * jitterA), 8, 100);
      let totalAtkLoss = ambushLoss + combatAtkLoss;

      defender.strength = Math.max(0, defender.strength - defLoss);
      unit.strength = Math.max(0, unit.strength - combatAtkLoss);

      let defenderDestroyed = false;
      let attackerDestroyed = false;
      let captured = false;
      let blitzTriggered = false;
      let lorenzLastStand = false;
      let promotedRank = 0;

      // 洛倫茲司令「死守城垣」：每場戰局 1 次，致命傷時鎖血 15 不滅並反傷敵軍 -12
      const defWouldDie = (defender.strength <= 10 && unit.strength > 0) || defender.strength <= 0;
      if (
        defWouldDie &&
        defender.commanderId === 'cmd_lorenz' &&
        this.state.commanders?.cmd_lorenz &&
        !this.state.commanders.cmd_lorenz.lastStandUsed
      ) {
        this.state.commanders.cmd_lorenz.lastStandUsed = true;
        defender.strength = 15;
        unit.strength = Math.max(0, unit.strength - 12);
        totalAtkLoss += 12;
        lorenzLastStand = true;
        this.addLog(
          defender.faction,
          `🛡 🎖洛倫茲司令觸發「死守城垣」！鎖定保留 15 戰力絕不後退，並反傷敵軍 -12！`,
          'warn'
        );
      } else if (defWouldDie) {
        defender.strength = 0;
        defenderDestroyed = true;
        this._destroyUnit(defender);
      }

      if (unit.strength <= 0) {
        attackerDestroyed = true;
        this._destroyUnit(unit);
      }

      // CP 獎勵（雙方交戰 +6 CP）
      this._addCp(faction, WG_CP_PER_BATTLE);
      this._addCp(defender.faction, WG_CP_PER_BATTLE);

      // 若守軍遭殲滅且攻軍仍存活，進佔城市（並損毀敵方前進機場）
      if (defenderDestroyed && !attackerDestroyed) {
        captured = true;
        this._handleCityStructureLossAndMagic(targetCityId, faction);
        this.state.cityOwners[targetCityId] = faction;
        unit.cityId = targetCityId;
        unit.entrenched = false;
        if (faction === 'republic') this.state.stats.republicCaptured++;
        else this.state.stats.coalitionCaptured++;
        this._addCp(faction, WG_CP_PER_CAPTURE);
      }

      // 索倫·巴爾克：殲敵或奪城時額外獲得 +10 CP
      let sorenBonus = 0;
      if (unit.commanderId === 'cmd_soren' && (defenderDestroyed || captured)) {
        sorenBonus = 10;
        this._addCp(faction, sorenBonus);
      }

      // 老兵經驗晉升
      if (!attackerDestroyed) {
        const atkXp = WG_XP_PER_BATTLE + ((defenderDestroyed || captured) ? WG_XP_BONUS_KILL_OR_CAPTURE : 0);
        promotedRank = this._grantUnitXp(unit, atkXp);
      }
      if (!defenderDestroyed) {
        const defXp = WG_XP_PER_BATTLE + (attackerDestroyed ? WG_XP_BONUS_KILL_OR_CAPTURE : 0);
        this._grantUnitXp(defender, defXp);
      }

      this.recomputeSupply();
      this._checkVictory();

      // 兩姑寺「黑石裝甲突擊團」閃擊穿插：每次進攻殲敵奪城，每回合至多免費刷新行動 1 次
      if (
        faction === 'republic' &&
        unit.type === 'train' &&
        defenderDestroyed &&
        captured &&
        !attackerDestroyed &&
        !unit.blitzUsedThisTurn &&
        !this.state.victory
      ) {
        unit.hasActed = false;
        unit.blitzUsedThisTurn = true;
        unit.blitzFollowupBonus = true;
        blitzTriggered = true;
        this.state.stats.blitzTriggers = (this.state.stats.blitzTriggers || 0) + 1;
        this.addLog(faction, `⚡ 【${unit.name}】觸發「閃擊穿插」，免費刷新行動可乘勝追擊！`, 'good');
      }

      const sorenNote = sorenBonus ? '（索倫 +10 CP）' : '';
      const msg = captured
        ? `⚔️ 【${unit.name}】擊潰守軍奪取【${targetCity.shortName}】（我-${totalAtkLoss} / 敵全滅）${sorenNote}！`
        : attackerDestroyed
          ? `☠️ 【${unit.name}】強攻【${targetCity.shortName}】失利覆滅（敵-${defLoss}）！`
          : `⚔️ 【${unit.name}】進攻【${targetCity.shortName}】（我-${totalAtkLoss} / 敵-${defLoss}）${lorenzLastStand ? '（死守城垣）' : ''}。`;

      this.addLog(faction, msg, captured ? 'good' : attackerDestroyed ? 'bad' : 'warn');

      return {
        ok: true,
        kind: 'attack',
        unitId,
        fromCityId,
        toCityId: targetCityId,
        hadDefender: true,
        captured,
        defenderDestroyed,
        attackerDestroyed,
        ambushTriggered,
        ambushLoss,
        lorenzLastStand,
        sorenBonus,
        blitzTriggered,
        promotedRank,
        isAirborne: Boolean(atkMeta.isAirborne),
        bounceBack: !captured,
        atkLoss: totalAtkLoss,
        defLoss,
        label: captured
          ? (blitzTriggered ? `奪城・閃擊再動！` : `奪城 ${targetCity.shortName}`)
          : lorenzLastStand
            ? '🛡 死守城垣！'
            : attackerDestroyed
              ? '強攻覆滅'
              : `交戰 -${defLoss}/-${totalAtkLoss}`,
        tone: captured ? 'green' : attackerDestroyed ? 'red' : 'amber',
        sound: (prev.isMineRisk || ambushTriggered || lorenzLastStand) ? 'blast' : 'artillery'
      };
    }

    return { ok: false, reason: '未知指令類型' };
  }

  // ==================== v4.5 CP 戰術指揮點大招 ====================

  getPowerTargets(powerId, faction = this.state.activeFaction) {
    const power = WG_POWER_BY_ID[powerId];
    if (!power || power.faction !== faction) return [];
    const enemy = otherFaction(faction);
    const vis = this.state.fogOfWar ? this.getVisibleCities(faction) : null;
    const isVis = (cid) => !vis || vis.has(cid);

    if (power.targetType === 'instant') return [];

    const activeCities = this.getActiveCities();
    if (power.targetType === 'enemy_city_adj') {
      return activeCities
        .filter((c) => isVis(c.id) && this.state.cityOwners[c.id] === enemy && this.getUnitAtCity(c.id) && this._hasAdjacentFriendlyPresence(c.id, faction))
        .map((c) => ({ cityId: c.id, label: c.shortName }));
    }

    if (power.targetType === 'enemy_fort_city') {
      return activeCities
        .filter((c) => {
          if (!isVis(c.id) || this.state.cityOwners[c.id] !== enemy || this.isCityFortBreached(c.id)) return false;
          const occ = this.getUnitAtCity(c.id);
          return (WG_TERRAIN_META[c.terrain]?.defBonus || 0) > 0 || c.id === 'dreva' || Boolean(c.landmarkTrait) || Boolean(occ?.entrenched);
        })
        .map((c) => ({ cityId: c.id, label: c.shortName }));
    }

    if (power.targetType === 'friendly_acted_unit') {
      return this.getUnitsByFaction(faction)
        .filter((u) => u.hasActed && !u.unsupplied && !u.shockedThisTurn)
        .map((u) => ({ cityId: u.cityId, unitId: u.id, label: u.name }));
    }

    if (power.targetType === 'enemy_unit_adj') {
      return this.getUnitsByFaction(enemy)
        .filter((u) => isVis(u.cityId) && this._hasAdjacentFriendlyPresence(u.cityId, faction))
        .map((u) => ({ cityId: u.cityId, unitId: u.id, label: u.name }));
    }

    if (power.targetType === 'plateau_city') {
      return WG_PLATEAU_REINFORCE_CITIES
        .filter((cid) => this.isCityActive(cid) && this.state.cityOwners[cid] === faction && !this.getUnitAtCity(cid))
        .map((cid) => ({ cityId: cid, label: WG_CITY_BY_ID[cid]?.shortName || cid }));
    }

    if (power.targetType === 'friendly_city_no_ambush') {
      return activeCities
        .filter((c) => this.state.cityOwners[c.id] === faction && !this.getCityAmbush(c.id))
        .map((c) => ({ cityId: c.id, label: c.shortName }));
    }

    return [];
  }

  canUsePower(powerId, faction = this.state.activeFaction) {
    if (this.state.victory) return { ok: false, reason: '戰局已結束' };
    const power = WG_POWER_BY_ID[powerId];
    if (!power) return { ok: false, reason: '無效戰術大招' };
    if (power.faction !== faction || faction !== this.state.activeFaction) return { ok: false, reason: '非當前陣營大招' };
    const cd = this.state.powerCooldowns[faction]?.[powerId] || 0;
    if (cd > 0) return { ok: false, reason: `冷卻中（剩 ${cd} 回合）` };
    const effCost = this.getEffectivePowerCost(powerId, faction);
    if ((this.state.cp[faction] || 0) < effCost) return { ok: false, reason: `CP 不足（需 ${effCost} CP）` };
    if (powerId === 'naval_blockade' && (this.state.blockadeTurns.republic || 0) > 0) {
      return { ok: false, reason: '商道封鎖已生效中' };
    }
    if (power.targetType !== 'instant' && this.getPowerTargets(powerId, faction).length === 0) {
      return { ok: false, reason: '目前無符合條件之可見目標' };
    }
    return { ok: true, power, cost: effCost };
  }

  useTacticalPower(powerId, target = {}, faction = this.state.activeFaction) {
    const chk = this.canUsePower(powerId, faction);
    if (!chk.ok) return chk;
    const power = chk.power;
    const effCost = this.getEffectivePowerCost(powerId, faction);
    const effCooldown = this.getEffectivePowerCooldown(powerId, faction);
    const targetCityId = target?.cityId || null;
    const targetUnitId = target?.unitId || null;

    if (power.targetType !== 'instant') {
      const valid = this.getPowerTargets(powerId, faction);
      const matched = valid.find((v) =>
        (targetUnitId && v.unitId === targetUnitId) || (targetCityId && v.cityId === targetCityId)
      );
      if (!matched) return { ok: false, reason: '無效的大招施放目標' };
    }

    // 扣減 CP（含琳恩術師減耗）並進入冷卻（含琳恩減 CD）
    this.state.cp[faction] = Math.max(0, (this.state.cp[faction] || 0) - effCost);
    if (effCooldown > 0) {
      this.state.powerCooldowns[faction][powerId] = effCooldown;
    }
    this.state.stats.powersUsed[faction] = (this.state.stats.powersUsed[faction] || 0) + 1;

    // 1. 穩定器重砲飽和覆蓋（琳恩所在城池傷害減半）
    if (powerId === 'artillery_barrage') {
      const city = WG_CITY_BY_ID[targetCityId];
      const def = this.getUnitAtCity(targetCityId);
      const fromCityId = this._findNearestFriendlyCity(targetCityId, faction);
      let defLoss = 0;
      let killed = false;
      let lynnReduced = false;
      if (def) {
        lynnReduced = def.commanderId === 'cmd_lynn';
        const rawDmg = lynnReduced ? 13 : 26;
        defLoss = Math.min(def.strength, rawDmg);
        def.strength = Math.max(0, def.strength - rawDmg);
        def.entrenched = false;
        if (def.strength <= 0) {
          killed = true;
          this._destroyUnit(def);
        }
      }
      this.state.combatEventSeq++;
      if (killed) this.recomputeSupply();
      this._checkVictory();
      this.addLog(
        faction,
        `☄ 【${power.name}】轟擊【${city.shortName}】，敵軍 -${defLoss}${lynnReduced ? '（🎖琳恩空間折射減半）' : ''}並摧毀掩體${killed ? '（守軍覆滅）' : ''}！`,
        'warn'
      );
      return {
        ok: true,
        kind: 'power',
        powerId,
        fromCityId,
        toCityId: targetCityId,
        defLoss,
        lynnReduced,
        killed,
        salvoColor: 0xf97316,
        label: lynnReduced ? `☄ 重砲 -${defLoss} (減半)` : `☄ 重砲 -${defLoss}`,
        tone: 'orange',
        sound: 'artillery'
      };
    }

    // 2. 魔導掘進機破堡
    if (powerId === 'drill_breach') {
      const city = WG_CITY_BY_ID[targetCityId];
      const fromCityId = this._findNearestFriendlyCity(targetCityId, faction);
      this.state.fortBreachedCities[targetCityId] = true;
      const def = this.getUnitAtCity(targetCityId);
      if (def) def.entrenched = false;
      this.addLog(faction, `⛏ 【${power.name}】貫穿【${city.shortName}】！本回合無視地形、築壘、德雷瓦鐵路防線網與絲族地下網反傷。`, 'good');
      return {
        ok: true,
        kind: 'power',
        powerId,
        fromCityId,
        toCityId: targetCityId,
        salvoColor: 0xe879f9,
        label: '⛏ 破堡成功',
        tone: 'amber',
        sound: 'blast'
      };
    }

    // 3. 裝甲強行軍令
    if (powerId === 'blitz_order') {
      const u = (targetUnitId && this.getUnitById(targetUnitId)) || this.getUnitAtCity(targetCityId);
      if (!u) return { ok: false, reason: '找不到目標單位' };
      u.hasActed = false;
      this.addLog(faction, `⚡ 【${power.name}】下達予【${u.name}】，立即重置行動可再動一次！`, 'good');
      return {
        ok: true,
        kind: 'power',
        powerId,
        fromCityId: u.cityId,
        toCityId: u.cityId,
        unitId: u.id,
        label: '⚡ 強行軍再動',
        tone: 'amber',
        sound: 'train'
      };
    }

    // 4. 特一號緊急軍工增產
    if (powerId === 'nitrogen_surge') {
      this.state.ip[faction] = (this.state.ip[faction] || 0) + 40;
      const homeId = this.state.cityOwners.yindong === faction ? 'yindong' : 'erna';
      this.addLog(faction, `🏭 【${power.name}】啟動！立即獲得 +40 IP。`, 'good');
      return {
        ok: true,
        kind: 'power',
        powerId,
        fromCityId: homeId,
        toCityId: homeId,
        ipGain: 40,
        label: '🏭 +40 IP',
        tone: 'green',
        sound: 'stamp'
      };
    }

    // 5. 折界一號・空間震盪
    if (powerId === 'fold_one_shock') {
      const u = (targetUnitId && this.getUnitById(targetUnitId)) || this.getUnitAtCity(targetCityId);
      if (!u) return { ok: false, reason: '找不到目標敵軍' };
      const city = WG_CITY_BY_ID[u.cityId];
      const fromCityId = this._findNearestFriendlyCity(u.cityId, faction);
      const dmg = Math.min(u.strength, 30);
      u.strength = Math.max(0, u.strength - 30);
      let killed = false;
      if (u.strength <= 0) {
        killed = true;
        this._destroyUnit(u);
      } else {
        u.shockedTurns = Math.max(u.shockedTurns || 0, 1);
      }
      this.state.combatEventSeq++;
      if (killed) this.recomputeSupply();
      this._checkVictory();
      this.addLog(
        faction,
        `🌀 【${power.name}】命中【${city.shortName}】之【${u.name}】！造成 -${dmg} 重創${killed ? '並直接覆滅' : '並施加空間震盪（下回合無法行動）'}！`,
        'warn'
      );
      return {
        ok: true,
        kind: 'power',
        powerId,
        fromCityId,
        toCityId: u.cityId,
        defLoss: dmg,
        killed,
        salvoColor: 0x38bdf8,
        label: killed ? '🌀 折界湮滅！' : `🌀 震盪 -${dmg}`,
        tone: 'cyan',
        sound: 'blast'
      };
    }

    // 6. 高原鐵路緊急增援
    if (powerId === 'plateau_reinforce') {
      const city = WG_CITY_BY_ID[targetCityId];
      const unit = {
        id: `wg_${faction}_${this.state.nextUnitSeq++}`,
        faction,
        type: 'train',
        name: `${city.shortName}高原增援裝甲旅`,
        cityId: targetCityId,
        strength: 85,
        hasActed: false,
        unsupplied: false,
        newlyRecruited: false,
        xp: 0,
        rank: 0,
        entrenched: false,
        shockedTurns: 0,
        shockedThisTurn: false,
        blitzUsedThisTurn: false,
        blitzFollowupBonus: false,
        commanderId: null
      };
      this.state.units.push(unit);
      this.recomputeSupply();
      this.addLog(faction, `🚂 【${power.name}】抵達【${city.shortName}】！編成 85 戰力農帕疾族增援裝甲旅。`, 'recruit');
      return {
        ok: true,
        kind: 'power',
        powerId,
        fromCityId: 'sarato',
        toCityId: targetCityId,
        unitId: unit.id,
        label: '🚂 高原增援 85',
        tone: 'cyan',
        sound: 'train'
      };
    }

    // 7. 地下絲網伏擊
    if (powerId === 'silk_ambush') {
      const city = WG_CITY_BY_ID[targetCityId];
      this.state.ambushCities[targetCityId] = { faction, turns: 2 };
      this.addLog(faction, `🕸 【${power.name}】佈設於【${city.shortName}】（2 回合，敵軍強攻先損 -20）。`, 'good');
      return {
        ok: true,
        kind: 'power',
        powerId,
        fromCityId: targetCityId,
        toCityId: targetCityId,
        label: '🕸 絲網伏擊',
        tone: 'cyan',
        sound: 'stamp'
      };
    }

    // 8. 皇室海軍商道封鎖
    if (powerId === 'naval_blockade') {
      this.state.blockadeTurns.republic = Math.max(this.state.blockadeTurns.republic || 0, 1);
      const bayId = this.state.cityOwners.osviren === faction ? 'osviren' : this.state.cityOwners.heland === faction ? 'heland' : 'sarato';
      this.addLog(faction, `⚓ 【${power.name}】實施！兩姑寺下回合軍工淨收入減少 30%。`, 'warn');
      return {
        ok: true,
        kind: 'power',
        powerId,
        fromCityId: bayId,
        toCityId: 'erna',
        label: '⚓ 封鎖商道 -30%',
        tone: 'cyan',
        sound: 'artillery'
      };
    }

    return { ok: false, reason: '未知戰術大招' };
  }

  // ==================== v5.0 輕量回合快照與 3D 縮時回放 ====================

  _recordSnapshot(headline = null) {
    if (!this.state) return null;
    if (!Array.isArray(this.state.historySnapshots)) {
      this.state.historySnapshots = [];
    }
    const season = this.getCurrentSeason();
    const cityOwners = { ...this.state.cityOwners };
    const sabotagedIds = WG_CITIES.filter((c) => this.isCitySabotaged(c.id)).map((c) => c.id);
    const airfieldIds = Object.keys(this.state.airfields || {});
    const unitCounts = {
      republic: this.getUnitsByFaction('republic').length,
      coalition: this.getUnitsByFaction('coalition').length
    };
    const latestLog = this.state.logs?.[0]?.text || '';
    const snap = {
      turn: this.state.turn,
      activeFaction: this.state.activeFaction,
      seasonId: season.id,
      seasonName: season.name,
      seasonIcon: season.icon,
      cityOwners,
      sabotagedIds,
      airfieldIds,
      unitCounts,
      lastHeadline: String(headline || latestLog).slice(0, 48)
    };
    this.state.historySnapshots.push(snap);
    return snap;
  }

  getReplayVisualState(snapshotIndex) {
    const snaps = this.state.historySnapshots || [];
    if (snaps.length === 0) return null;
    const idx = clamp(Math.floor(Number(snapshotIndex) || 0), 0, snaps.length - 1);
    const snap = snaps[idx];
    const prev = idx > 0 ? snaps[idx - 1] : null;
    const sabSet = new Set(snap.sabotagedIds || []);
    const afSet = new Set(snap.airfieldIds || []);
    const flippedCityIds = [];

    const cities = WG_CITIES.map((c) => {
      const owner = snap.cityOwners[c.id] || c.initialOwner;
      if (prev && prev.cityOwners[c.id] !== owner) {
        flippedCityIds.push(c.id);
      }
      return {
        id: c.id,
        name: c.shortName,
        badgeName: c.badgeName || c.shortName,
        outpostIcon: c.outpostIcon || null,
        isOutpost: Boolean(c.isOutpost),
        cpBonus: c.cpBonus || 0,
        resourceLabel: c.resourceLabel || null,
        coords: c.coords,
        owner,
        neutral: c.neutral,
        isCapital: c.isCapital,
        isPort: c.isPort,
        terrain: c.terrain,
        isObjective: this.state.extendedMode ? c.isUltimateObjective : c.isRepublicObjective,
        isCore: Boolean(c.isRepublicCore),
        isSupplySource: WG_SUPPLY_SOURCES.republic.permanent.includes(c.id) || WG_SUPPLY_SOURCES.coalition.permanent.includes(c.id),
        sabotaged: sabSet.has(c.id),
        sabotageTurns: sabSet.has(c.id) ? 1 : 0,
        breached: false,
        ambushed: false,
        hasAirfield: afSet.has(c.id),
        fogged: false,
        landmarkTrait: c.landmarkTrait || null,
        mineActive: false,
        supplied: owner !== 'neutral' && !sabSet.has(c.id),
        supplyType: (owner !== 'neutral' && !sabSet.has(c.id)) ? 'trunk' : false,
        highlight: flippedCityIds.includes(c.id) ? 'selected' : null,
        unit: null
      };
    });

    const edges = WG_EDGES
      .filter((e) => this.isCityActive(e.a) && this.isCityActive(e.b))
      .map((e) => {
      const oa = snap.cityOwners[e.a] || WG_CITY_BY_ID[e.a].initialOwner;
      const ob = snap.cityOwners[e.b] || WG_CITY_BY_ID[e.b].initialOwner;
      const sab = sabSet.has(e.a) || sabSet.has(e.b);
      let ownerTint = 'mixed';
      if (oa === 'republic' && ob === 'republic') ownerTint = 'republic';
      else if (oa === 'coalition' && ob === 'coalition') ownerTint = 'coalition';
      else if (oa === 'neutral' || ob === 'neutral') ownerTint = 'neutral';
      return {
        ...e,
        ca: WG_CITY_BY_ID[e.a].coords,
        cb: WG_CITY_BY_ID[e.b].coords,
        ownerTint,
        sabotaged: e.type === 'rail' && sab,
        supplyFlow: ((e.type === 'rail' || e.type === 'sea') && (ownerTint === 'republic' || ownerTint === 'coalition') && !sab) ? ownerTint : null,
        cutOff: e.type === 'rail' && sab
      };
    });

    const plateStates = {};
    for (const c of WG_CITIES) {
      if (c.isOutpost) continue;
      if (!c.isCapital && c.id !== 'molga' && c.id !== 'kalmo') continue;
      const o = snap.cityOwners[c.id] || c.initialOwner;
      const key = c.id === 'kalmo' ? 'empire:2' : c.id === 'molga' ? 'empire:4' : `${c.nationId}:0`;
      if (o === 'republic') {
        plateStates[key] = { owner: 'republic', height: c.isRepublicCore ? 1.72 : 1.48 };
      } else if (o === 'neutral') {
        plateStates[key] = { owner: 'neutral', height: 0.92 };
      } else {
        plateStates[key] = { owner: 'coalition', height: 0.98 };
      }
    }
    if (plateStates['empire:0']) {
      plateStates['empire:1'] = { ...plateStates['empire:0'] };
      plateStates['empire:3'] = { ...plateStates['empire:0'] };
    }

    return {
      isReplay: true,
      snapshotIndex: idx,
      totalSnapshots: snaps.length,
      snapshot: snap,
      flippedCityIds,
      turn: snap.turn,
      activeFaction: snap.activeFaction,
      season: getSeasonForTurn(snap.turn),
      airRangeKm: WG_AIRBORNE_RANGE_KM,
      fogOfWar: false,
      viewingFaction: 'republic',
      cities,
      edges,
      units: [],
      plateStates,
      selectedUnitId: null,
      selectedCityId: null,
      selectedPowerId: null,
      airRangeCoords: null,
      showPopDots: false,
      casualtyMonth: Math.min(72, idx * 2.5)
    };
  }

  _checkVictory() {
    if (this.state.victory) return this.state.victory;

    const sc = this.getScenario();
    const isGrand = sc.id === 'grand_campaign';
    const owners = this.state.cityOwners;
    const repCore = sc.republicCore || WG_REPUBLIC_CORE;
    const repObj = sc.republicObjectives || WG_REPUBLIC_OBJECTIVES;

    // 反白族聯軍勝利：攻下共和國核心城、殲滅兩姑寺全軍，或四代魔法 100% 全面威懾且無抑制塔連 2 回合
    const lostCore = repCore.some((cid) => owners[cid] === 'coalition');
    const repUnits = this.getUnitsByFaction('republic').length;
    if (lostCore || repUnits === 0) {
      this.state.victory = {
        winner: 'coalition',
        tier: 'coalition_victory',
        title: isGrand ? '反白族聯軍大勝' : `戰役失利：${sc.title}`,
        summary: lostCore
          ? '聯軍成功突破共和國核心防線，戰局宣告敗北。'
          : '兩姑寺共和國野戰軍團全數覆滅，防線瓦解。',
        canExtend: false
      };
      this.addLog('coalition', `🏆 ${this.state.victory.title}！`, 'victory');
      this._recordSnapshot(this.state.victory.title);
      return this.state.victory;
    }

    if (
      isGrand &&
      this.isMagicThreatEnabled() &&
      (this.state.magicThreat || 0) >= 100 &&
      this.getNullPylonCount() === 0 &&
      (this.state.magicMaxStreak || 0) >= 2
    ) {
      this.state.victory = {
        winner: 'coalition',
        tier: 'magic_deterrence',
        title: '四代魔法全面威懾勝',
        summary: '聯軍完成四代空間魔法全面實戰化，而兩姑寺未能保有任何「反空間抑制塔」反制，防線在連續威懾下宣告崩解！',
        canExtend: false
      };
      this.addLog('coalition', `🔮🏆 ${this.state.victory.title}！`, 'victory');
      this._recordSnapshot(this.state.victory.title);
      return this.state.victory;
    }

    // 局部戰役回合上限判定
    if (!isGrand && sc.turnLimit && this.state.turn > sc.turnLimit) {
      this.state.victory = {
        winner: 'coalition',
        tier: 'turn_limit',
        title: `回合到期：${sc.title}`,
        summary: `已超過 ${sc.turnLimit} 回合限期，反白族聯軍成功拖住攻勢守住防線。`,
        canExtend: false
      };
      this.addLog('coalition', `⏳ ${this.state.victory.title}`, 'victory');
      this._recordSnapshot(this.state.victory.title);
      return this.state.victory;
    }

    // 兩姑寺勝利
    if (isGrand) {
      const hasStandard = WG_REPUBLIC_OBJECTIVES.every((cid) => owners[cid] === 'republic');
      const hasUltimate = WG_ULTIMATE_OBJECTIVES.every((cid) => owners[cid] === 'republic');

      if (this.state.extendedMode) {
        if (hasUltimate) {
          this.state.victory = {
            winner: 'republic',
            tier: 'ultimate',
            title: '兩姑寺【終極征服】！',
            summary: '奧斯維倫與薩拉托雙雙插上共和國戰旗，整片大陸盡歸統一霸權。',
            canExtend: false
          };
          this.addLog('republic', `👑 ${this.state.victory.title}`, 'victory');
          this._recordSnapshot(this.state.victory.title);
        }
      } else if (hasUltimate) {
        this.state.victory = {
          winner: 'republic',
          tier: 'ultimate',
          title: '兩姑寺【終極征服】！',
          summary: '五大戰略目標與染柒帝都、農帕白石宮全數易手，史詩級霸業完成。',
          canExtend: false
        };
        this.addLog('republic', `👑 ${this.state.victory.title}`, 'victory');
        this._recordSnapshot(this.state.victory.title);
      } else if (hasStandard) {
        this.state.victory = {
          winner: 'republic',
          tier: 'standard',
          title: '兩姑寺共和國大勝（東大陸稱霸）',
          summary: '已成功奪取奧斯萊文、阿爾維亞、塞菲爾、索菲維亞與卡爾莫五大樞紐！可立即結算或開啟延長賽直搗帝都與薩拉托。',
          canExtend: true
        };
        this.addLog('republic', `🏆 ${this.state.victory.title}`, 'victory');
        this._recordSnapshot(this.state.victory.title);
      }
    } else {
      const allObj = repObj.every((cid) => owners[cid] === 'republic');
      const coaUnits = this.getUnitsByFaction('coalition').length;
      if (allObj || coaUnits === 0) {
        this.state.victory = {
          winner: 'republic',
          tier: sc.isTutorial ? 'tutorial_clear' : 'scenario_clear',
          title: sc.isTutorial ? '🎓 教學戰役通關！' : `戰役勝利：${sc.title}`,
          summary: sc.isTutorial
            ? '🎓 教學戰役通關！您已掌握行軍、地形掘壕、斷補破襲與名將協同，現在可挑戰正史戰役線或全面戰役！'
            : `兩姑寺共和國成功於第 ${this.state.turn} 回合達成【${sc.objectiveText}】，獲得本場戰役勝利！`,
          canExtend: false
        };
        this.addLog('republic', `🏆 ${this.state.victory.title}`, 'victory');
        this._recordSnapshot(this.state.victory.title);
      }
    }

    return this.state.victory;
  }

  enableExtendedMode() {
    if (!this.state.victory || !this.state.victory.canExtend) return false;
    this.state.extendedMode = true;
    this.state.victory = null;
    this.addLog('republic', '已開啟延長賽【終極征服】：下一目標——奧斯維倫（帝都）與薩拉托！', 'warn');
    return true;
  }

  getObjectiveProgress() {
    const sc = this.getScenario();
    const isGrand = sc.id === 'grand_campaign';
    const owners = this.state.cityOwners;
    const list = isGrand
      ? (this.state.extendedMode ? WG_ULTIMATE_OBJECTIVES : WG_REPUBLIC_OBJECTIVES)
      : (sc.republicObjectives || WG_REPUBLIC_OBJECTIVES);
    const repCore = sc.republicCore || WG_REPUBLIC_CORE;
    const held = list.filter((cid) => owners[cid] === 'republic');
    return {
      list,
      heldCount: held.length,
      total: list.length,
      extended: isGrand && this.state.extendedMode,
      coreSafe: repCore.every((cid) => owners[cid] === 'republic'),
      turnLimit: sc.turnLimit || null,
      scenarioId: sc.id,
      scenarioTitle: sc.title
    };
  }

  /**
   * 結束當前陣營回合：推進計時、切換行動方、重算補給、斷補損耗 -10、發放淨 IP
   */
  endTurn() {
    if (this.state.victory) {
      return { ok: false, reason: '戰局已結束', victory: this.state.victory };
    }
    this.clearUndoStack();

    const ending = this.state.activeFaction;
    // 結算剛剛結束回合陣營敵對城／己方城之斷橋與水雷倒數
    for (const c of WG_CITIES) {
      if (this.state.cityOwners[c.id] === ending) {
        if (this.state.sabotageTurns[c.id] > 0) this.state.sabotageTurns[c.id]--;
        if (this.state.mineClearedTurns[c.id] > 0) this.state.mineClearedTurns[c.id]--;
      }
    }
    // 清除本回合之掘進破堡效果
    this.state.fortBreachedCities = {};

    const next = otherFaction(ending);
    if (next === 'republic') {
      this.state.turn++;
    }
    this.state.activeFaction = next;

    // 遞減下一個行動方之大招冷卻、伏擊陷阱倒數與名將重傷冷卻
    const nextCds = this.state.powerCooldowns[next] || {};
    for (const pid of Object.keys(nextCds)) {
      if (nextCds[pid] > 0) nextCds[pid]--;
    }
    for (const cs of Object.values(this.state.commanders || {})) {
      if (cs.faction === next && cs.cooldown > 0) {
        cs.cooldown--;
        if (cs.cooldown === 0) {
          this.addLog(next, `🎖 ${WG_COMMANDERS[cs.id]?.name || cs.id} 已康復歸隊，可再次花費 ${WG_COMMANDER_COST_CP} CP 派駐！`, 'good');
        }
      }
    }
    for (const cid of Object.keys(this.state.ambushCities || {})) {
      const trap = this.state.ambushCities[cid];
      if (trap && trap.faction === next) {
        trap.turns--;
        if (trap.turns <= 0) delete this.state.ambushCities[cid];
      }
    }

    // 重算 BFS 補給並執行斷補／嚴冬損耗
    this.recomputeSupply();
    const season = this.getCurrentSeason();
    const attrited = [];
    const shockedUnits = [];
    for (const u of [...this.state.units]) {
      if (u.faction !== next) continue;
      u.newlyRecruited = false;
      u.blitzUsedThisTurn = false;
      u.blitzFollowupBonus = false;

      if ((u.shockedTurns || 0) > 0) {
        u.shockedTurns--;
        u.hasActed = true;
        u.shockedThisTurn = true;
        shockedUnits.push(u.name);
      } else {
        u.hasActed = false;
        u.shockedThisTurn = false;
      }

      if (u.unsupplied) {
        const isFrostImmune = season.id === 'winter' && u.faction === 'coalition' && (u.cityId === 'vyat' || u.cityId === 'holg');
        const loss = WG_UNSUPPLIED_ATTRITION + ((season.id === 'winter' && !isFrostImmune) ? WG_WINTER_EXTRA_ATTRITION : 0);
        u.strength = Math.max(0, u.strength - loss);
        attrited.push({ unitId: u.id, name: u.name, cityId: u.cityId, loss, dead: u.strength <= 0 });
        if (u.strength <= 0) {
          this._destroyUnit(u);
        }
      }
    }

    if (shockedUnits.length > 0) {
      this.addLog(next, `🌀 空間震盪癱瘓：${shockedUnits.join('、')} 本回合無法行動！`, 'warn');
    }
    if (attrited.length > 0) {
      const deadCnt = attrited.filter((x) => x.dead).length;
      const winterNote = season.id === 'winter' ? '（含嚴冬寒潮）' : '';
      this.addLog(
        next,
        `⚠ 斷補損耗${winterNote}：${attrited.length} 支部隊受創（-${attrited[0].loss} 戰力${deadCnt ? `，${deadCnt} 支潰散消滅` : ''}）！`,
        'bad'
      );
    }

    // 發放每回合 CP（基礎 +15 ＋ 黑泉油田等戰略據點紅利）
    const cpGain = this.getFactionCpPerTurn(next);
    this._addCp(next, cpGain.total);

    // 發放淨軍工 IP（含秋收 +15% 與商道封鎖 -30%）
    const econ = this.getFactionEconomy(next);
    this.state.ip[next] = Math.max(0, this.state.ip[next] + econ.netIp);
    const blockNote = econ.blockaded ? '（受商道封鎖 -30%）' : '';
    const autumnNote = econ.seasonBonusIp > 0 ? `（秋收 +${econ.seasonBonusIp}）` : '';
    const cpBonusNote = cpGain.bonus > 0
      ? `（含${cpGain.sources.map((s) => `${s.name} +${s.bonus}`).join('、')}）`
      : '';
    this.addLog(
      next,
      `第 ${this.state.turn} 回合｜${season.icon}${season.name}｜${WG_FACTIONS[next].shortName} 收入 +${econ.netIp} IP${autumnNote}${blockNote}、+${cpGain.total} CP${cpBonusNote}。`,
      'info'
    );
    if (econ.blockaded) {
      this.state.blockadeTurns[next] = Math.max(0, (this.state.blockadeTurns[next] || 0) - 1);
    }

    // v5.5 四代魔法逐回合推進與空間過載損耗（僅每輪進入兩姑寺回合時結算一次）
    if (next === 'republic' && this.state.turn >= 2 && this.isMagicThreatEnabled()) {
      const mInfo = this.getMagicThreatInfo();
      const prevThreat = this.state.magicThreat || 0;
      const nextThreat = clamp(Math.round((prevThreat + mInfo.netDelta) * 10) / 10, 0, 100);
      this.state.magicThreat = nextThreat;
      const stageNow = getMagicStageForThreat(nextThreat);
      const pylonCnt = this.getNullPylonCount();

      if (nextThreat >= 100 && pylonCnt === 0) {
        this.state.magicMaxStreak = (this.state.magicMaxStreak || 0) + 1;
        this.addLog(
          'coalition',
          `🔮 警告！四代魔法威懾達 100% 且兩姑寺無抑制塔（連續 ${this.state.magicMaxStreak}/2 回合），下回合將宣告威懾勝！`,
          'bad'
        );
      } else {
        this.state.magicMaxStreak = 0;
      }

      if (stageNow.overloadLoss > 0) {
        let affected = 0;
        let deadCnt = 0;
        const floorVal = (nextThreat >= 100 && pylonCnt === 0) ? 0 : stageNow.overloadFloor;
        for (const u of [...this.state.units]) {
          if (u.faction !== 'republic' || u.type === 'fleet') continue;
          if (this.isCityProtectedByNullPylon(u.cityId)) continue;
          const nextStr = Math.max(floorVal, u.strength - stageNow.overloadLoss);
          if (nextStr < u.strength) {
            u.strength = nextStr;
            affected++;
            if (u.strength <= 0) {
              deadCnt++;
              this._destroyUnit(u);
            }
          }
        }
        if (affected > 0) {
          this.addLog(
            'republic',
            `🔮 四代空間過載（${Math.round(nextThreat)}%・${stageNow.label}）：${affected} 支未庇護部隊受創 -${stageNow.overloadLoss}${deadCnt ? `（${deadCnt} 支潰散）` : ''}；速建「📡 反空間抑制塔」可庇護周邊 1 格！`,
            'warn'
          );
        }
      } else if (mInfo.netDelta > 0 && Math.floor(prevThreat / 25) < Math.floor(nextThreat / 25)) {
        this.addLog(
          'coalition',
          `🔮 四代魔法威脅升至 ${Math.round(nextThreat)}%（${stageNow.label}）：${stageNow.desc}`,
          'warn'
        );
      }
    }

    const hadVictoryBefore = Boolean(this.state.victory);
    this._checkVictory();
    if (!hadVictoryBefore && !this.state.victory) {
      this._recordSnapshot(`${WG_FACTIONS[next].shortName}回合 · ${season.name}`);
    }

    return {
      ok: true,
      turn: this.state.turn,
      activeFaction: next,
      season,
      econ,
      attrited,
      shockedUnits,
      victory: this.state.victory
    };
  }

  // ==================== 啟發式戰術 AI ====================

  _pickPriorityTargetCoords(faction) {
    const sc = this.getScenario();
    const isGrand = sc.id === 'grand_campaign';
    const repObj = sc.republicObjectives || WG_REPUBLIC_OBJECTIVES;
    const repCore = sc.republicCore || WG_REPUBLIC_CORE;
    const coaCore = sc.coalitionCore || ['osviren', 'sarato'];
    if (faction === 'republic') {
      const list = (isGrand && this.state.extendedMode) ? WG_ULTIMATE_OBJECTIVES : repObj;
      const missing = list.filter((cid) => this.state.cityOwners[cid] !== 'republic');
      return missing.length > 0 ? missing : (isGrand ? WG_ULTIMATE_OBJECTIVES : coaCore);
    }
    const urgent = repObj.filter((cid) => this.state.cityOwners[cid] === 'republic');
    return urgent.length > 0 ? [...urgent, ...repCore] : repCore;
  }

  _minDistToCities(fromCityId, targetIds) {
    let best = Infinity;
    for (const tid of targetIds) {
      const d = getCityDistanceKm(fromCityId, tid);
      if (d < best) best = d;
    }
    return best;
  }

  /**
   * 判斷核心城市周圍是否面臨敵軍即時威脅
   */
  _isCoreCityThreatened(cityId, faction) {
    const enemy = otherFaction(faction);
    const adj = WG_ADJ[cityId] || [];
    for (const e of adj) {
      const u = this.getUnitAtCity(e.to);
      if (u && u.faction === enemy) return true;
      if (e.type === 'rail' && this.state.cityOwners[e.to] === enemy && !this.isCitySabotaged(e.to)) {
        for (const e2 of (WG_ADJ[e.to] || [])) {
          if (e2.type !== 'rail' || e2.to === cityId) continue;
          const u2 = this.getUnitAtCity(e2.to);
          if (u2 && u2.faction === enemy && u2.type === 'train') return true;
        }
      }
    }
    return false;
  }

  _pickAiPowerAction(faction, priorityTargets) {
    // 教學關前 2 回合 AI 不主動施放破壞性大招，確保新手順利熟悉機制
    if (this.state.scenarioId === 'tut_whitewater' && faction === 'coalition' && this.state.turn <= 2) {
      return null;
    }
    const myCp = this.state.cp[faction] || 0;
    if (myCp < 25) return null;

    if (faction === 'republic') {
      const readyAttackers = this.getUnitsByFaction(faction).filter((u) => !u.hasActed && !u.shockedThisTurn && u.strength >= 45);
      const reachableAtkSet = new Set();
      for (const u of readyAttackers) {
        for (const a of this.getReachableTargets(u.id).attack) {
          reachableAtkSet.add(a.cityId);
        }
      }
      const drevaRailNetLive = this.state.cityOwners.dreva === 'coalition' &&
        !this.isCityFortBreached('dreva') &&
        !this.isCitySabotaged('dreva');

      // 1. 穩定器重砲飽和覆蓋：僅打實際可追擊目標或陸路直威脅雙子星之敵軍（絕不跨海白炸）
      if (this.canUsePower('artillery_barrage', faction).ok) {
        const targets = this.getPowerTargets('artillery_barrage', faction).filter((t) => {
          const landThreatCore = WG_REPUBLIC_CORE.some((cid) =>
            (WG_ADJ[cid] || []).some((ed) => ed.to === t.cityId && ed.type !== 'sea')
          );
          return reachableAtkSet.has(t.cityId) || landThreatCore;
        });
        if (targets.length > 0) {
          const scored = targets.map((t) => {
            const u = this.getUnitAtCity(t.cityId);
            const landThreatCore = WG_REPUBLIC_CORE.some((cid) =>
              (WG_ADJ[cid] || []).some((ed) => ed.to === t.cityId && ed.type !== 'sea')
            );
            const s = (priorityTargets.includes(t.cityId) ? 55 : 0) +
              (t.cityId === 'dreva' && this.state.cityOwners.kalmo !== 'republic' ? 25 : 0) +
              (reachableAtkSet.has(t.cityId) ? 25 : 0) +
              (landThreatCore ? 50 : 0) +
              (u?.entrenched ? 30 : 0) +
              ((u && u.strength <= 36) ? 45 : 0) +
              (t.cityId === 'sofiavia' ? 25 : 0);
            return { t, s };
          }).sort((a, b) => b.s - a.s);
          if (scored[0].s >= 45) {
            return { kind: 'power', powerId: 'artillery_barrage', target: scored[0].t };
          }
        }
      }

      // 2. 魔導掘進機破堡：僅在待命部隊本回合確實能攻打且有破防價值時施放（優先瓦解德雷瓦鐵路防線網與索菲維亞地下網）
      if (this.canUsePower('drill_breach', faction).ok) {
        const targets = this.getPowerTargets('drill_breach', faction).filter((t) => {
          const def = this.getUnitAtCity(t.cityId);
          const isDrevaNetTarget = t.cityId === 'dreva' && drevaRailNetLive;
          if (!def || (!priorityTargets.includes(t.cityId) && !isDrevaNetTarget) || !reachableAtkSet.has(t.cityId)) return false;
          return readyAttackers.some((u) => {
            const a = this.getReachableTargets(u.id).attack.find((x) => x.cityId === t.cityId);
            if (!a) return false;
            if (u.type === 'airborne' && t.cityId !== 'sofiavia' && !isDrevaNetTarget && !def.entrenched) return false;
            const prev = this.previewCombat(u.id, t.cityId, a);
            return Boolean(prev && prev.winPct >= 20);
          });
        });
        if (targets.length > 0) {
          targets.sort((a, b) => {
            const sa = (a.cityId === 'dreva' && drevaRailNetLive) ? 60 : a.cityId === 'sofiavia' ? 55 : 10;
            const sb = (b.cityId === 'dreva' && drevaRailNetLive) ? 60 : b.cityId === 'sofiavia' ? 55 : 10;
            return sb - sa;
          });
          return { kind: 'power', powerId: 'drill_breach', target: targets[0] };
        }
      }

      // 3. 裝甲強行軍令：給貼近目標的已行動高戰力裝甲／空運再動一次
      if (this.canUsePower('blitz_order', faction).ok && myCp >= 40) {
        const targets = this.getPowerTargets('blitz_order', faction)
          .filter((t) => {
            const u = this.getUnitById(t.unitId);
            return u && u.strength >= 58 && (u.type === 'train' || u.type === 'airborne');
          });
        if (targets.length > 0) {
          return { kind: 'power', powerId: 'blitz_order', target: targets[0] };
        }
      }

      // 4. IP 偏低時啟動特一號緊急軍工增產
      if (this.canUsePower('nitrogen_surge', faction).ok && this.state.ip[faction] < 65) {
        return { kind: 'power', powerId: 'nitrogen_surge', target: {} };
      }
      return null;
    }

    // 反白族聯軍 AI 大招邏輯
    // 1. 折界一號・空間震盪：優先震盪高星王牌或高戰力兩姑寺前線主力
    if (this.canUsePower('fold_one_shock', faction).ok) {
      const targets = this.getPowerTargets('fold_one_shock', faction);
      if (targets.length > 0) {
        const best = targets.sort((a, b) => {
          const ua = this.getUnitById(a.unitId);
          const ub = this.getUnitById(b.unitId);
          const sa = (ua?.rank || 0) * 40 + (ua?.strength || 0) + (ua?.type === 'train' ? 25 : 0);
          const sb = (ub?.rank || 0) * 40 + (ub?.strength || 0) + (ub?.type === 'train' ? 25 : 0);
          return sb - sa;
        })[0];
        return { kind: 'power', powerId: 'fold_one_shock', target: best };
      }
    }

    // 2. 高原鐵路緊急增援：索菲維亞受威脅或兵力偏低時救場（遵守編制上限）
    if (this.canUsePower('plateau_reinforce', faction).ok && this.getUnitsByFaction(faction).length < this.getFactionUnitCap(faction)) {
      const myCount = this.getUnitsByFaction(faction).length;
      const sofiaRisk = this.state.cityOwners.sofiavia === faction && this._hasAdjacentFriendlyPresence('sofiavia', 'republic');
      if (sofiaRisk || myCount < 10) {
        const targets = this.getPowerTargets('plateau_reinforce', faction)
          .sort((a, b) => getCityDistanceKm(a.cityId, 'sofiavia') - getCityDistanceKm(b.cityId, 'sofiavia'));
        if (targets.length > 0) {
          return { kind: 'power', powerId: 'plateau_reinforce', target: targets[0] };
        }
      }
    }

    // 3. 地下絲網伏擊：在臨近兩姑寺的關鍵聯軍城設伏（全圖上限 2 處，避免鋪滿陷阱海）
    const activeAmbushCount = Object.values(this.state.ambushCities || {}).filter((t) => t && t.turns > 0).length;
    if (activeAmbushCount < 2 && this.canUsePower('silk_ambush', faction).ok) {
      const targets = this.getPowerTargets('silk_ambush', faction)
        .filter((t) => this._hasAdjacentFriendlyPresence(t.cityId, 'republic'));
      if (targets.length > 0) {
        const best = targets.sort((a, b) => {
          const ca = WG_CITY_BY_ID[a.cityId];
          const cb = WG_CITY_BY_ID[b.cityId];
          const sa = (a.cityId === 'sofiavia' ? 40 : 0) + (ca?.isRepublicObjective ? 25 : 0);
          const sb = (b.cityId === 'sofiavia' ? 40 : 0) + (cb?.isRepublicObjective ? 25 : 0);
          return sb - sa;
        })[0];
        return { kind: 'power', powerId: 'silk_ambush', target: best };
      }
    }

    // 4. 皇室海軍商道封鎖
    if (this.canUsePower('naval_blockade', faction).ok && myCp >= 45) {
      return { kind: 'power', powerId: 'naval_blockade', target: {} };
    }
    return null;
  }

  _pickAiCommanderAction(faction) {
    const myCp = this.state.cp?.[faction] || 0;
    if (myCp < WG_COMMANDER_COST_CP) return null;
    const list = WG_COMMANDER_LIST_BY_FACTION[faction] || [];
    for (const def of list) {
      if (!this.canAssignCommander(def.id, null, faction).ok) continue;
      const candidates = this.getAssignableUnitsForCommander(def.id, faction);
      if (candidates.length === 0) continue;
      const hasPrefUnit = candidates.some((u) => def.preferredTypes?.includes(u.type));
      // 當 CP >= 30，或高優先核心兵種無將時自動派駐
      if (myCp < 30 && !hasPrefUnit) continue;
      const best = [...candidates].sort((a, b) => {
        const pa = (def.preferredTypes?.includes(a.type) ? 100 : 0) + a.strength + (a.rank || 0) * 20;
        const pb = (def.preferredTypes?.includes(b.type) ? 100 : 0) + b.strength + (b.rank || 0) * 20;
        return pb - pa;
      })[0];
      if (best) {
        return { kind: 'commander', commanderId: def.id, unitId: best.id };
      }
    }
    return null;
  }

  /**
   * 決定 AI 陣營的下一步最佳單一行動（回傳 null 表示結束回合）
   */
  getNextAiAction(faction = this.state.activeFaction) {
    if (this.state.victory || faction !== this.state.activeFaction) return null;

    const sc = this.getScenario();
    const myUnits = this.getUnitsByFaction(faction);
    const enemy = otherFaction(faction);
    const priorityTargets = this._pickPriorityTargetCoords(faction);
    const coreCities = (faction === 'republic' ? (sc.republicCore || WG_REPUBLIC_CORE) : (sc.coalitionCore || ['osviren', 'sarato']))
      .filter((cid) => this.isCityActive(cid));
    const maxUnitsCap = sc.isTutorial ? 3 : this.getFactionUnitCap(faction);
    const aiTargetCap = faction === 'coalition' ? Math.min(AI_MAX_UNITS, maxUnitsCap) : maxUnitsCap;
    const myIp = this.state.ip[faction] || 0;
    const isLateWar = this.state.turn >= 8 && myIp >= 70;
    const infCount = myUnits.filter((u) => u.type === 'infantry').length;
    const trainCount = myUnits.filter((u) => u.type === 'train').length;
    const airCount = myUnits.filter((u) => u.type === 'airborne').length;

    // 0. 最高優先：空防核心首都立即徵兵（兩姑寺若已有 2 支步兵且核心安全，優先編組空運／黑石裝甲，不硬塞龜縮步兵）
    if (myIp >= WG_UNIT_TYPES.infantry.cost) {
      for (const cid of coreCities) {
        if (this.state.cityOwners[cid] !== faction || this.getUnitAtCity(cid)) continue;
        const cityMeta = WG_CITY_BY_ID[cid];
        const threatened = this._isCoreCityThreatened(cid, faction);
        if (faction === 'coalition' && !threatened) continue;
        let wantType = 'infantry';
        if (faction === 'republic' && !threatened && infCount >= 2) {
          if (cid === 'erna') {
            if (airCount < 2 && myIp >= WG_UNIT_TYPES.airborne.cost) wantType = 'airborne';
            else if (myIp >= WG_UNIT_TYPES.train.cost) wantType = 'train';
            else continue;
          } else if (cid === 'yindong') {
            if (myIp >= WG_UNIT_TYPES.train.cost) wantType = 'train';
            else continue;
          }
        } else {
          wantType = cid === 'erna'
            ? (faction === 'republic' && airCount === 0 && myIp >= WG_UNIT_TYPES.airborne.cost && !threatened
                ? 'airborne'
                : 'infantry')
            : (cid === 'yindong' && myIp >= WG_UNIT_TYPES.train.cost && trainCount < 4)
              ? 'train'
              : (myIp >= 55 && trainCount < 2 && !cityMeta?.isPort)
                ? 'train'
                : 'infantry';
        }
        if (this.canRecruitAt(cid, wantType, faction).ok) {
          return { kind: 'recruit', cityId: cid, unitType: wantType };
        }
        if ((faction !== 'republic' || threatened || infCount < 2) && this.canRecruitAt(cid, 'infantry', faction).ok) {
          return { kind: 'recruit', cityId: cid, unitType: 'infantry' };
        }
      }
    }

    // 0.3 名將配屬（CP >= 30 或核心兵種無將時自動派駐）
    const cmdDecision = this._pickAiCommanderAction(faction);
    if (cmdDecision) return cmdDecision;

    // 0.4 工兵搶修斷橋；兩姑寺積極建設持久戰反制工程（反空間抑制塔 / 佔領區合成兵工廠）與前進野戰機場
    if (myIp >= 35 && this.canExecuteEngineer('repair_bridge', null, faction).ok) {
      const broken = this.getEngineerTargets('repair_bridge', faction);
      if (broken.length > 0) {
        return { kind: 'engineer', projectId: 'repair_bridge', cityId: broken[0].cityId };
      }
    }
    if (faction === 'republic' && this.isMagicThreatEnabled()) {
      const mInfo = this.getMagicThreatInfo();
      const needPylon = (mInfo.threat >= 28 && this.getNullPylonCount() < 1)
        || (mInfo.threat >= 55 && this.getNullPylonCount() < 2)
        || (mInfo.threat >= 80 && this.getNullPylonCount() < WG_MAX_NULL_PYLONS);
      if (needPylon && myIp >= 40 && this.canExecuteEngineer('build_null_pylon', null, faction).ok) {
        const pyTargets = this.getEngineerTargets('build_null_pylon', faction);
        if (pyTargets.length > 0) {
          pyTargets.sort((a, b) => this._minDistToCities(a.cityId, priorityTargets) - this._minDistToCities(b.cityId, priorityTargets));
          return { kind: 'engineer', projectId: 'build_null_pylon', cityId: pyTargets[0].cityId };
        }
      }
      if (myIp >= 45 && this.getWarFoundryCount() < WG_MAX_WAR_FOUNDRIES && this.canExecuteEngineer('build_war_foundry', null, faction).ok) {
        const wfTargets = this.getEngineerTargets('build_war_foundry', faction);
        if (wfTargets.length > 0 && (myUnits.length >= aiTargetCap - 2 || this.state.turn >= 5)) {
          wfTargets.sort((a, b) => this._minDistToCities(a.cityId, priorityTargets) - this._minDistToCities(b.cityId, priorityTargets));
          return { kind: 'engineer', projectId: 'build_war_foundry', cityId: wfTargets[0].cityId };
        }
      }
    }
    if (faction === 'republic' && myIp >= 95 && myUnits.length < aiTargetCap && this.canExecuteEngineer('build_airfield', null, faction).ok) {
      const afTargets = this.getEngineerTargets('build_airfield', faction)
        .filter((t) => WG_CITY_BY_ID[t.cityId]?.isOutpost);
      if (afTargets.length > 0) {
        afTargets.sort((a, b) => this._minDistToCities(a.cityId, priorityTargets) - this._minDistToCities(b.cityId, priorityTargets));
        return { kind: 'engineer', projectId: 'build_airfield', cityId: afTargets[0].cityId };
      }
    }

    // 0.5 戰術大招擇機施放（AI 也會主動放 CP 大招）
    const powerDecision = this._pickAiPowerAction(faction, priorityTargets);
    if (powerDecision) return powerDecision;

    // 1. 低戰力核心單位優先原地整補（避免送死）
    for (const u of myUnits) {
      if (u.hasActed || u.shockedThisTurn) continue;
      if (u.strength <= 44 && this.canReinforce(u.id).ok) {
        return { kind: 'action', unitId: u.id, actionType: 'reinforce', targetCityId: u.cityId };
      }
    }

    // 2. 艦隊優先砲擊破雷或削弱港城敵軍
    for (const u of myUnits) {
      if (u.hasActed || u.shockedThisTurn || u.type !== 'fleet') continue;
      const reach = this.getReachableTargets(u.id);
      if (reach.bombard.length > 0) {
        const bestBm = reach.bombard.sort((a, b) => (b.clearsMine ? 10 : 0) - (a.clearsMine ? 10 : 0))[0];
        if (bestBm.clearsMine || this.getUnitAtCity(bestBm.cityId)) {
          return { kind: 'action', unitId: u.id, actionType: 'bombard', targetCityId: bestBm.cityId };
        }
      }
    }

    // 預計算本回合所有待命單位可達目標與協同夾擊人數
    const attackersPerCity = new Map();
    const reachCache = new Map();
    for (const u of myUnits) {
      if (u.hasActed || u.shockedThisTurn) continue;
      const r = this.getReachableTargets(u.id);
      reachCache.set(u.id, r);
      for (const a of r.attack) {
        attackersPerCity.set(a.cityId, (attackersPerCity.get(a.cityId) || 0) + 1);
      }
    }

    // 預計算西線鐵路反推態勢與德雷瓦防線網狀態
    const westRailOrder = ['kalmo', 'dreva', 'op_blackstone_bend', 'op_west_isthmus', 'yindong', 'erna'];
    const westOpen = faction === 'coalition' && (
      (this.state.cityOwners.op_west_isthmus === 'republic' && !this.getUnitAtCity('op_west_isthmus')) ||
      (this.state.cityOwners.yindong === 'republic' && !this.getUnitAtCity('yindong'))
    );
    const drevaRailNetLive = this.state.cityOwners.dreva === 'coalition' &&
      !this.isCityFortBreached('dreva') &&
      !this.isCitySabotaged('dreva');
    const isDrevaHoldUnit = (u) => faction === 'coalition' &&
      u.cityId === 'dreva' &&
      u.type === 'infantry' &&
      drevaRailNetLive &&
      ['op_blackstone_bend', 'sefir', 'lorili', 'op_west_isthmus'].some((cid) => {
        const eu = this.getUnitAtCity(cid);
        return Boolean(eu && eu.faction === 'republic');
      });
    const canInstantRefillCore = myIp >= 45 && myUnits.length < aiTargetCap;

    // 3. 評估最佳進攻行動（解除無威脅守家死鎖、搶奪黑泉／白水動脈、閃擊追擊與協同集火破防）
    const REP_SOFTEN_TARGETS = new Set(['oslaiwen', 'alvia', 'sefir', 'sofiavia', 'dreva', 'kalmo']);
    let bestAtk = null;
    for (const u of myUnits) {
      if (u.hasActed || u.shockedThisTurn) continue;
      if (isDrevaHoldUnit(u)) continue;
      const isCoreCity = coreCities.includes(u.cityId);
      const isGuardingCore = isCoreCity && this._isCoreCityThreatened(u.cityId, faction);
      if (isGuardingCore && myIp < WG_UNIT_TYPES.infantry.cost) continue;
      if (isGuardingCore && u.type === 'infantry' && !(canInstantRefillCore && u.strength >= 70)) continue;
      const isHoldingThreatObj = faction === 'republic' &&
        u.type === 'infantry' &&
        WG_REPUBLIC_OBJECTIVES.includes(u.cityId) &&
        this._hasAdjacentFriendlyPresence(u.cityId, enemy);
      if (isHoldingThreatObj && myIp < WG_UNIT_TYPES.infantry.cost) continue;

      const reach = reachCache.get(u.id);
      for (const a of reach.attack) {
        const prev = this.previewCombat(u.id, a.cityId, a);
        if (!prev) continue;
        // 禁止自殺式消耗最後一支軍團
        if (!prev.isEmptyCity && myUnits.length === 1 && prev.winPct < 75) continue;
        if (prev.isMineRisk && !prev.isEmptyCity) continue;

        const c = WG_CITY_BY_ID[a.cityId];
        const isObj = priorityTargets.includes(a.cityId);
        const isKeyArtery = faction === 'republic' && (a.cityId === 'op_heiquan' || a.cityId === 'op_whitewater');
        const isCoaArtery = faction === 'coalition' && ['op_whitewater', 'op_west_isthmus', 'op_heiquan', 'op_blackstone_bend'].includes(a.cityId);
        const isEnemyCore = faction === 'coalition' && WG_REPUBLIC_CORE.includes(a.cityId);
        const threatensOwnCore = coreCities.some((cid) =>
          (WG_ADJ[cid] || []).some((ed) => ed.to === a.cityId && ed.type !== 'sea')
        );
        const coordCount = attackersPerCity.get(a.cityId) || 1;
        const isWestGateway = faction === 'republic' &&
          this.state.cityOwners.kalmo !== 'republic' &&
          (a.cityId === 'dreva' || a.cityId === 'op_blackstone_bend');
        const isCoalitionWestCounter = westOpen &&
          u.type === 'train' &&
          westRailOrder.includes(u.cityId) &&
          ['op_blackstone_bend', 'op_west_isthmus', 'yindong', 'erna'].includes(a.cityId);
        const isNonObjWestSea = faction === 'republic' &&
          !this.state.extendedMode &&
          ['heland', 'osviren', 'molga'].includes(a.cityId);

        const allowSoften = faction === 'republic'
          ? (!isGuardingCore && !isHoldingThreatObj && !isNonObjWestSea && (isObj || isKeyArtery || REP_SOFTEN_TARGETS.has(a.cityId) || isWestGateway || isLateWar) && (coordCount >= 2 || myIp >= 75 || u.blitzFollowupBonus) && u.strength >= 48 && prev.estAtkLoss < u.strength - 12 && prev.estDefLoss >= 14)
          : (!isGuardingCore && (isEnemyCore || isObj || isCoaArtery || isCoalitionWestCounter || isLateWar) && (coordCount >= 2 || isCoalitionWestCounter || isLateWar || myIp >= 75) && u.strength >= 50 && prev.estAtkLoss < u.strength - 14 && prev.estDefLoss >= 15);

        let score = 0;
        if (prev.isEmptyCity) {
          const distToPrio = this._minDistToCities(a.cityId, priorityTargets);
          score = (isObj ? 225 : ((c.cpBonus || 0) > 0 ? 140 : distToPrio <= 340 ? 115 : 42)) + (c.baseIp + c.resourceBonus) * 3;
          if (isKeyArtery) score += 65;
          if (isCoaArtery) score += 40;
          if (isWestGateway) score += 45;
          if (isEnemyCore) score += 180;
          if (isCoalitionWestCounter) {
            score += (a.cityId === 'yindong' || a.cityId === 'op_west_isthmus') ? 75 : 55;
          }
          if (faction === 'coalition' && (this.hasNullPylon(a.cityId) || this.hasWarFoundry(a.cityId))) {
            score += this.hasNullPylon(a.cityId) ? 70 : 50;
          }
          if (faction === 'republic' && u.blitzFollowupBonus) score += 50;
        } else {
          const baseSoften = faction === 'republic'
            ? (isLateWar ? 18 : 22)
            : (isLateWar ? 22 : 28);
          const minWin = (isGuardingCore || isHoldingThreatObj)
            ? 68
            : (faction === 'republic' && u.blitzFollowupBonus)
              ? 30
              : (allowSoften ? baseSoften : (faction === 'republic' && isObj ? 42 : 48));
          if (prev.winPct < minWin) continue;
          const defU = this.getUnitAtCity(a.cityId);
          score = prev.winPct * 1.45 - prev.estAtkLoss * 0.55 + (c.baseIp + c.resourceBonus) * 2.8;
          if (isObj) score += (faction === 'republic' ? 88 : 45);
          if (isKeyArtery) score += 65;
          if (isCoaArtery) score += 40;
          if (isWestGateway) score += a.cityId === 'dreva' ? 50 : 38;
          if (isEnemyCore) score += 110;
          if (isCoalitionWestCounter) {
            score += (a.cityId === 'yindong' || a.cityId === 'op_west_isthmus') ? 75 : 55;
          }
          if (faction === 'coalition' && (this.hasNullPylon(a.cityId) || this.hasWarFoundry(a.cityId))) {
            score += this.hasNullPylon(a.cityId) ? 70 : 50;
          }
          if (isNonObjWestSea) score -= 65;
          if (threatensOwnCore) score += 35;
          if (defU && prev.estDefLoss >= defU.strength - 10) score += 65;
          if (defU?.unsupplied) score += 30;
          if (u.type === 'train' && faction === 'republic' && defU && prev.estDefLoss >= defU.strength - 10) score += 28;
          if (faction === 'republic' && u.blitzFollowupBonus) score += 50;
          if (this.isCityFortBreached(a.cityId)) score += 35;
        }
        score += (this._rand() - 0.5) * 12;
        if (!bestAtk || score > bestAtk.score) {
          bestAtk = { score, winPct: prev.winPct, isEmptyCity: prev.isEmptyCity, unitId: u.id, actionType: 'attack', targetCityId: a.cityId };
        }
      }
    }
    if (bestAtk && (bestAtk.isEmptyCity || bestAtk.winPct >= 56)) {
      return { kind: 'action', unitId: bestAtk.unitId, actionType: bestAtk.actionType, targetCityId: bestAtk.targetCityId };
    }

    // 4. 空運魔導旅：若無高勝算奪城機會，才炸斷敵方硬守衛之重要鐵路樞紐（優先空降斷橋瓦解德雷瓦鐵路防線網）
    const hubPriority = faction === 'republic'
      ? (drevaRailNetLive ? ['dreva', 'sofiavia', 'alka', 'oslaiwen', 'klaiped'] : ['sofiavia', 'alka', 'dreva', 'oslaiwen', 'klaiped'])
      : ['yindong', 'erna', 'dreva', 'sofiavia', 'oslaiwen'];

    for (const u of myUnits) {
      if (u.hasActed || u.shockedThisTurn || u.type !== 'airborne') continue;
      const reach = reachCache.get(u.id);
      const sabCands = reach.sabotage
        .filter((s) => !s.alreadySabotaged)
        .sort((a, b) => {
          const ia = hubPriority.indexOf(a.cityId);
          const ib = hubPriority.indexOf(b.cityId);
          return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        });
      for (const tgt of sabCands) {
        const guard = this.getUnitAtCity(tgt.cityId);
        const minGuard = (faction === 'republic' && tgt.cityId === 'dreva' && drevaRailNetLive) ? 45 : 60;
        if (guard && guard.strength >= minGuard) {
          return { kind: 'action', unitId: u.id, actionType: 'sabotage', targetCityId: tgt.cityId };
        }
      }
    }

    // 5. 若有次佳（或協同破防）進攻機會，執行之
    if (bestAtk) {
      return { kind: 'action', unitId: bestAtk.unitId, actionType: bestAtk.actionType, targetCityId: bestAtk.targetCityId };
    }

    // 徵兵小函式（兩姑寺先徵兵固守戰果再移動；聯軍先移動再徵兵）
    const doRecruit = () => {
      if (myUnits.length >= maxUnitsCap || myIp < WG_UNIT_TYPES.infantry.cost) return null;
      if (faction === 'republic') {
        for (const oid of WG_REPUBLIC_OBJECTIVES) {
          if (
            this.state.cityOwners[oid] === 'republic' &&
            !this.getUnitAtCity(oid) &&
            this._hasAdjacentFriendlyPresence(oid, enemy) &&
            this.canRecruitAt(oid, 'infantry', 'republic').ok
          ) {
            return { kind: 'recruit', cityId: oid, unitType: 'infantry' };
          }
        }
      }
      const desiredOrder = faction === 'republic'
        ? (infCount < 2
            ? ['infantry', 'train', 'airborne']
            : (airCount === 0 && myIp >= WG_UNIT_TYPES.airborne.cost)
              ? ['airborne', 'train', 'infantry']
              : (airCount < 2 && trainCount >= 3)
                ? ['airborne', 'train', 'infantry']
                : ['train', 'airborne', 'infantry'])
        : (trainCount < 3 ? ['train', 'infantry', 'fleet'] : ['infantry', 'train', 'fleet']);

      // 兩姑寺已有 2 支步兵且資金尚不足裝甲 (20~34 IP) 時，不塞入多餘龜縮步兵以保留樞紐空間
      if (faction === 'republic' && infCount >= 2 && myIp < WG_UNIT_TYPES.train.cost) {
        return null;
      }

      for (const uType of desiredOrder) {
        if (myIp < WG_UNIT_TYPES[uType].cost) continue;
        if (uType === 'fleet' && faction === 'republic' && this.state.cityOwners.kalmo !== 'republic') continue;
        if (uType === 'fleet' && myUnits.filter((x) => x.type === 'fleet').length >= 2) continue;
        const hubs = this.getRecruitableCities(uType, faction);
        if (hubs.length === 0) continue;
        hubs.sort((a, b) => this._minDistToCities(a, priorityTargets) - this._minDistToCities(b, priorityTargets));
        return { kind: 'recruit', cityId: hubs[0], unitType: uType };
      }
      return null;
    };

    if (faction === 'republic') {
      const rec = doRecruit();
      if (rec) return rec;
    }

    // 6. 移動推進（解除無威脅核心城死鎖；失守黑泉／白水納入移動目標；樞紐有錢時主動前推騰位）
    const lostArteries = faction === 'republic'
      ? ['op_whitewater', 'op_heiquan'].filter((cid) => this.state.cityOwners[cid] !== 'republic')
      : [];
    const moveTargets = lostArteries.length > 0 ? [...priorityTargets, ...lostArteries] : priorityTargets;
    const needSpace = faction === 'republic' &&
      myUnits.length < AI_MAX_UNITS &&
      myIp >= 35 &&
      this.getRecruitableCities('train', faction).length === 0;
    let bestMove = null;
    for (const u of myUnits) {
      if (u.hasActed || u.shockedThisTurn) continue;
      if (isDrevaHoldUnit(u)) continue;
      const isCoreCity = coreCities.includes(u.cityId);
      const isGuardingCore = isCoreCity && this._isCoreCityThreatened(u.cityId, faction);
      if (isGuardingCore) continue;
      if (faction === 'republic' && u.type === 'infantry' && WG_REPUBLIC_OBJECTIVES.includes(u.cityId) && this._hasAdjacentFriendlyPresence(u.cityId, enemy)) {
        continue;
      }

      const curDist = this._minDistToCities(u.cityId, moveTargets);
      const reach = reachCache.get(u.id);
      const isHub = WG_CITY_BY_ID[u.cityId]?.isRecruitHub;
      const curWestIdx = westRailOrder.indexOf(u.cityId);
      for (const mv of reach.move) {
        const nextDist = this._minDistToCities(mv.cityId, moveTargets);
        let score = (curDist - nextDist) * 0.42;
        if (u.unsupplied && this.getCitySupplyState(mv.cityId, faction)) score += 90;
        if (mv.isRailDash) score += 14;
        if (westOpen && u.type === 'train' && curWestIdx !== -1) {
          const nextWestIdx = westRailOrder.indexOf(mv.cityId);
          if (nextWestIdx > curWestIdx) score += 65;
        }
        if (
          faction === 'republic' &&
          u.cityId === 'op_west_isthmus' &&
          u.type === 'infantry' &&
          this.state.cityOwners.op_blackstone_bend === 'republic' &&
          this.state.cityOwners.dreva === 'republic' &&
          nextDist < curDist
        ) {
          score += 20;
        }
        if (faction === 'republic' && (isCoreCity || isHub) && myIp >= 35 && myUnits.length < maxUnitsCap && nextDist <= curDist + 60 && this.getCitySupplyState(mv.cityId, faction)) {
          score += needSpace ? 45 : 24;
        }
        if (!this.getCitySupplyState(mv.cityId, faction) && !u.unsupplied) score -= 40;
        score += (this._rand() - 0.5) * 12;
        if (score > 8 && (!bestMove || score > bestMove.score)) {
          bestMove = { score, unitId: u.id, actionType: 'move', targetCityId: mv.cityId };
        }
      }
    }
    if (bestMove) {
      return { kind: 'action', unitId: bestMove.unitId, actionType: 'move', targetCityId: bestMove.targetCityId };
    }

    if (faction === 'coalition') {
      const rec = doRecruit();
      if (rec) return rec;
    }

    // 7. 尚有受損但非極低戰力單位可補員
    for (const u of myUnits) {
      if (!u.hasActed && !u.shockedThisTurn && u.strength < 82 && this.canReinforce(u.id).ok) {
        return { kind: 'action', unitId: u.id, actionType: 'reinforce', targetCityId: u.cityId };
      }
    }

    // 8. 前線未行動且未築壘之步兵：掘壕固守強化防線
    for (const u of myUnits) {
      if (u.hasActed || u.shockedThisTurn || u.type !== 'infantry' || u.entrenched) continue;
      if (this.canEntrench(u.id).ok && (coreCities.includes(u.cityId) || this._hasAdjacentFriendlyPresence(u.cityId, enemy))) {
        return { kind: 'action', unitId: u.id, actionType: 'entrench', targetCityId: u.cityId };
      }
    }

    void enemy;
    return null;
  }

  /**
   * 一次跑完 AI 回合（回傳所有執行步驟事件陣列，並內建硬上限保證絕不死鎖）
   */
  runAiTurn(faction = this.state.activeFaction) {
    const events = [];
    for (let step = 0; step < AI_MAX_STEPS; step++) {
      if (this.state.victory || this.state.activeFaction !== faction) break;
      const decision = this.getNextAiAction(faction);
      if (!decision) break;
      let res;
      if (decision.kind === 'recruit') {
        res = this.recruitUnit(decision.cityId, decision.unitType, faction);
      } else if (decision.kind === 'commander') {
        res = this.assignCommander(decision.commanderId, decision.unitId, faction);
      } else if (decision.kind === 'engineer') {
        res = this.executeEngineer(decision.projectId, decision.cityId, faction);
      } else if (decision.kind === 'power') {
        res = this.useTacticalPower(decision.powerId, decision.target, faction);
      } else {
        res = this.executeUnitAction(decision.unitId, decision.actionType, decision.targetCityId);
      }
      if (!res || !res.ok) break;
      events.push(res);
    }
    const endRes = this.state.victory ? { ok: true, victory: this.state.victory } : this.endTurn();
    return { events, endRes };
  }

  // ==================== 視覺狀態輸出 ====================

  getVisualState(uiState = {}) {
    const {
      selectedUnitId = null,
      selectedCityId = null,
      selectedPowerId = null,
      selectedCommanderId = null,
      selectedEngineerId = null,
      viewingFaction = null,
      actionMode = 'default', // 'default' | 'sabotage' | 'bombard'
      recruitType = null,
      showPopDots = false
    } = uiState;

    const viewing = this.getViewingFaction(viewingFaction);
    const visibleSet = this.getVisibleCities(viewing);

    const selUnit = selectedUnitId ? this.getUnitById(selectedUnitId) : null;
    const isSelFriendly = Boolean(selUnit && selUnit.faction === this.state.activeFaction && !selUnit.hasActed && !selUnit.shockedThisTurn && !this.state.victory);
    const reach = isSelFriendly ? this.getReachableTargets(selUnit.id) : { move: [], attack: [], sabotage: [], bombard: [] };
    const recruitableSet = recruitType ? new Set(this.getRecruitableCities(recruitType, this.state.activeFaction)) : new Set();
    const powerTargetSet = selectedPowerId
      ? new Set(this.getPowerTargets(selectedPowerId, this.state.activeFaction).map((x) => x.cityId))
      : new Set();
    const commanderTargetSet = selectedCommanderId
      ? new Set(this.getAssignableUnitsForCommander(selectedCommanderId, this.state.activeFaction).map((u) => u.cityId))
      : new Set();
    const engineerTargetSet = selectedEngineerId
      ? new Set(this.getEngineerTargets(selectedEngineerId, this.state.activeFaction).map((t) => t.cityId))
      : new Set();

    const moveSet = new Set(reach.move.map((x) => x.cityId));
    const attackSet = new Set(reach.attack.map((x) => x.cityId));
    const sabotageSet = new Set(reach.sabotage.map((x) => x.cityId));
    const bombardSet = new Set(reach.bombard.map((x) => x.cityId));

    const sc = this.getScenario();
    const scObjSet = new Set(sc.republicObjectives || WG_REPUBLIC_OBJECTIVES);
    const scCoreSet = new Set(sc.republicCore || WG_REPUBLIC_CORE);
    const scSup = sc.supplySources || WG_SUPPLY_SOURCES;
    const scSupRoots = new Set([
      ...(scSup.republic?.permanent || []),
      ...(scSup.coalition?.permanent || [])
    ]);

    const cities = WG_CITIES.map((c) => {
      const outOfScenario = !this.isCityActive(c.id);
      const owner = this.state.cityOwners[c.id];
      const fogged = !outOfScenario && Boolean(this.state.fogOfWar && !visibleSet.has(c.id));
      const sabotaged = !outOfScenario && this.isCitySabotaged(c.id);
      const supplyType = outOfScenario ? false : this.getCitySupplyState(c.id, owner);
      const ambush = outOfScenario ? null : this.getCityAmbush(c.id);
      let highlight = null;
      if (!outOfScenario) {
        if (selectedCommanderId && commanderTargetSet.has(c.id)) highlight = 'commander';
        else if (selectedEngineerId && engineerTargetSet.has(c.id)) highlight = 'engineer';
        else if (selectedPowerId && powerTargetSet.has(c.id)) highlight = 'power';
        else if (recruitType && recruitableSet.has(c.id)) highlight = 'recruit';
        else if (actionMode === 'sabotage' && sabotageSet.has(c.id)) highlight = 'sabotage';
        else if (actionMode === 'bombard' && bombardSet.has(c.id)) highlight = 'bombard';
        else if (attackSet.has(c.id)) highlight = 'attack';
        else if (moveSet.has(c.id)) highlight = 'move';
        else if (selectedCityId === c.id) highlight = 'selected';
      }

      const occupant = (outOfScenario || fogged) ? null : this.getUnitAtCity(c.id);
      const cmdDef = occupant?.commanderId ? WG_COMMANDERS[occupant.commanderId] : null;
      // v5.0 修復「明牌伏擊」：唯有 viewingFaction === ambush.faction 或上帝視角（'all'）時才顯示伏擊標記！
      const showAmbush = Boolean(!outOfScenario && !fogged && ambush && ambush.turns > 0 && (viewing === 'all' || ambush.faction === viewing));

      return {
        id: c.id,
        name: c.shortName,
        badgeName: c.badgeName || c.shortName,
        outpostIcon: c.outpostIcon || null,
        isOutpost: Boolean(c.isOutpost),
        outOfScenario,
        cpBonus: c.cpBonus || 0,
        resourceLabel: c.resourceLabel || null,
        coords: c.coords,
        owner,
        neutral: c.neutral,
        isCapital: c.isCapital,
        isPort: c.isPort,
        terrain: c.terrain,
        isObjective: sc.id === 'grand_campaign'
          ? (this.state.extendedMode ? c.isUltimateObjective : c.isRepublicObjective)
          : scObjSet.has(c.id),
        isCore: scCoreSet.has(c.id),
        isSupplySource: scSupRoots.has(c.id),
        fogged,
        hasAirfield: Boolean(!fogged && this.hasAirfield(c.id)),
        hasNullPylon: Boolean(!fogged && this.hasNullPylon(c.id)),
        hasWarFoundry: Boolean(!fogged && this.hasWarFoundry(c.id)),
        magicProtected: Boolean(!fogged && this.isCityProtectedByNullPylon(c.id)),
        sabotaged: Boolean(!fogged && sabotaged),
        sabotageTurns: fogged ? 0 : (this.state.sabotageTurns[c.id] || 0),
        breached: Boolean(!fogged && this.isCityFortBreached(c.id)),
        ambushed: showAmbush,
        ambushOwner: showAmbush ? ambush.faction : null,
        landmarkTrait: c.landmarkTrait || null,
        mineActive: this.isMinefieldActive(c.id),
        supplied: Boolean(supplyType),
        supplyType,
        highlight,
        unit: occupant
          ? {
              id: occupant.id,
              faction: occupant.faction,
              type: occupant.type,
              strength: occupant.strength,
              unsupplied: occupant.unsupplied,
              hasActed: occupant.hasActed,
              xp: occupant.xp || 0,
              rank: occupant.rank || 0,
              entrenched: Boolean(occupant.entrenched),
              shocked: Boolean((occupant.shockedTurns || 0) > 0 || occupant.shockedThisTurn),
              blitzReady: occupant.faction === 'republic' && occupant.type === 'train' && !occupant.hasActed && Boolean(occupant.blitzUsedThisTurn),
              commanderId: occupant.commanderId || null,
              commanderShortName: cmdDef?.shortName || null,
              commanderName: cmdDef?.name || null
            }
          : null
      };
    });

    const edges = WG_EDGES
      .filter((e) => this.isCityActive(e.a) && this.isCityActive(e.b))
      .map((e) => {
      const oa = this.state.cityOwners[e.a];
      const ob = this.state.cityOwners[e.b];
      const sab = this.isCitySabotaged(e.a) || this.isCitySabotaged(e.b);
      let ownerTint = 'mixed';
      if (oa === 'republic' && ob === 'republic') ownerTint = 'republic';
      else if (oa === 'coalition' && ob === 'coalition') ownerTint = 'coalition';
      else if (oa === 'neutral' || ob === 'neutral') ownerTint = 'neutral';

      const sa = this.getCitySupplyState(e.a, oa);
      const sb = this.getCitySupplyState(e.b, ob);
      let supplyFlow = null;
      if ((e.type === 'rail' || e.type === 'sea') && (ownerTint === 'republic' || ownerTint === 'coalition') && !sab && sa && sb) {
        if (e.type === 'rail') {
          supplyFlow = ownerTint;
        } else {
          const escorted = e.supplyStrait || this.hasFleetAt(e.a, ownerTint) || this.hasFleetAt(e.b, ownerTint);
          if (escorted) supplyFlow = ownerTint;
        }
      }
      const cutOff = e.type === 'rail' && (sab || ((ownerTint === 'republic' || ownerTint === 'coalition') && (!sa || !sb)));

      return {
        ...e,
        ca: WG_CITY_BY_ID[e.a].coords,
        cb: WG_CITY_BY_ID[e.b].coords,
        ownerTint,
        sabotaged: e.type === 'rail' && sab,
        supplyFlow,
        cutOff
      };
    });

    const units = this.getUnitsByFaction('republic')
      .concat(this.getUnitsByFaction('coalition'))
      .filter((u) => !this.state.fogOfWar || viewing === 'all' || u.faction === viewing || visibleSet.has(u.cityId))
      .map((u) => {
        const c = WG_CITY_BY_ID[u.cityId];
        return {
          ...u,
          coords: c ? c.coords : { x: 500, y: 310 },
          cityName: c ? c.shortName : u.cityId,
          selected: u.id === selectedUnitId,
          typeMeta: getUnitProfile(u.type, u.faction),
          commanderMeta: u.commanderId ? WG_COMMANDERS[u.commanderId] : null
        };
      });

    // 16 國板塊依首都／核心城歸屬染色（跳過外圍野戰據點，絕不誤染整國）
    const plateStates = {};
    for (const c of WG_CITIES) {
      if (c.isOutpost) continue;
      if (!c.isCapital && c.id !== 'molga' && c.id !== 'kalmo') continue;
      const o = this.state.cityOwners[c.id];
      const key = c.id === 'kalmo' ? 'empire:2' : c.id === 'molga' ? 'empire:4' : `${c.nationId}:0`;
      if (o === 'republic') {
        plateStates[key] = { owner: 'republic', height: c.isRepublicCore ? 1.72 : 1.48 };
      } else if (o === 'neutral') {
        plateStates[key] = { owner: 'neutral', height: 0.92 };
      } else {
        plateStates[key] = { owner: 'coalition', height: 0.98 };
      }
    }
    if (plateStates['empire:0']) {
      plateStates['empire:1'] = { ...plateStates['empire:0'] };
      plateStates['empire:3'] = { ...plateStates['empire:0'] };
    }

    const totalLosses = this.state.stats.republicLost + this.state.stats.coalitionLost;
    const casualtyMonth = clamp(this.state.stats.battles * 2.4 + totalLosses * 5, 0, 72);
    const airRangeKm = (selUnit && selUnit.type === 'airborne')
      ? this.getUnitAirborneRangeKm(selUnit)
      : this.getCurrentAirborneRangeKm();

    return {
      turn: this.state.turn,
      activeFaction: this.state.activeFaction,
      season: this.getCurrentSeason(),
      airRangeKm,
      fogOfWar: this.state.fogOfWar,
      viewingFaction: viewing,
      magicThreatInfo: this.getMagicThreatInfo(),
      unitCap: {
        republic: this.getFactionUnitCap('republic'),
        coalition: this.getFactionUnitCap('coalition')
      },
      cities,
      edges,
      units,
      plateStates,
      selectedUnitId,
      selectedCityId,
      selectedPowerId,
      selectedCommanderId,
      selectedEngineerId,
      airRangeCoords: (selUnit && selUnit.type === 'airborne' && !selUnit.hasActed && !selUnit.shockedThisTurn && selUnit.faction === this.state.activeFaction)
        ? WG_CITY_BY_ID[selUnit.cityId].coords
        : null,
      showPopDots: Boolean(showPopDots),
      casualtyMonth
    };
  }

  // ==================== v5.1.1 純資料序列化與安全還原 ====================

  serializeState() {
    const s = this.state;
    const cities = {};
    for (const c of WG_CITIES) {
      cities[c.id] = {
        owner: s.cityOwners[c.id] || c.initialOwner,
        sabotageTurns: Math.max(0, Math.floor(Number(s.sabotageTurns[c.id]) || 0)),
        mineClearedTurns: Math.max(0, Math.floor(Number(s.mineClearedTurns[c.id]) || 0)),
        airfield: s.airfields?.[c.id] || null,
        nullPylon: s.nullPylons?.[c.id] || null,
        warFoundry: s.warFoundries?.[c.id] || null,
        fortBreached: Boolean(s.fortBreachedCities?.[c.id])
      };
    }

    const units = this.state.units
      .filter((u) => u && u.strength > 0)
      .map((u) => ({
        id: u.id,
        faction: u.faction,
        type: u.type,
        name: u.name,
        cityId: u.cityId,
        strength: Math.round(clamp(Number(u.strength) || 0, 0, 100)),
        hasActed: Boolean(u.hasActed),
        unsupplied: Boolean(u.unsupplied),
        newlyRecruited: Boolean(u.newlyRecruited),
        xp: Math.max(0, Math.floor(Number(u.xp) || 0)),
        rank: clamp(Math.floor(Number(u.rank) || 0), 0, 3),
        entrenched: Boolean(u.entrenched),
        shockedTurns: Math.max(0, Math.floor(Number(u.shockedTurns) || 0)),
        shockedThisTurn: Boolean(u.shockedThisTurn),
        blitzUsedThisTurn: Boolean(u.blitzUsedThisTurn),
        blitzFollowupBonus: Boolean(u.blitzFollowupBonus),
        commanderId: u.commanderId || null
      }));

    const commanders = {};
    for (const def of Object.values(WG_COMMANDERS)) {
      const cs = s.commanders?.[def.id] || { id: def.id, faction: def.faction, unitId: null, cooldown: 0 };
      const entry = {
        id: def.id,
        faction: def.faction,
        unitId: cs.unitId || null,
        cooldown: Math.max(0, Math.floor(Number(cs.cooldown) || 0))
      };
      if (def.id === 'cmd_lorenz') entry.lastStandUsed = Boolean(cs.lastStandUsed);
      commanders[def.id] = entry;
    }

    const ambushes = {};
    for (const [cid, trap] of Object.entries(s.ambushCities || {})) {
      if (WG_CITY_BY_ID[cid] && trap && isValidFactionId(trap.faction) && (trap.turns || 0) > 0) {
        ambushes[cid] = {
          faction: trap.faction,
          turns: Math.max(1, Math.floor(Number(trap.turns) || 1))
        };
      }
    }

    const powerCooldowns = {
      republic: { ...(s.powerCooldowns?.republic || {}) },
      coalition: { ...(s.powerCooldowns?.coalition || {}) }
    };

    const logs = Array.isArray(s.logs)
      ? s.logs.slice(0, MAX_SAVE_LOGS).map((l) => ({
          turn: Math.max(1, Math.floor(Number(l.turn) || 1)),
          faction: String(l.faction || 'system'),
          text: String(l.text || ''),
          tone: String(l.tone || 'info')
        }))
      : [];

    const historySnapshots = Array.isArray(s.historySnapshots)
      ? s.historySnapshots.slice(-MAX_SAVE_SNAPSHOTS).map((snap) => ({
          turn: Math.max(1, Math.floor(Number(snap.turn) || 1)),
          activeFaction: isValidFactionId(snap.activeFaction) ? snap.activeFaction : 'republic',
          seasonId: String(snap.seasonId || 'spring'),
          seasonName: String(snap.seasonName || ''),
          seasonIcon: String(snap.seasonIcon || ''),
          cityOwners: { ...(snap.cityOwners || {}) },
          sabotagedIds: Array.isArray(snap.sabotagedIds) ? [...snap.sabotagedIds] : [],
          airfieldIds: Array.isArray(snap.airfieldIds) ? [...snap.airfieldIds] : [],
          unitCounts: {
            republic: Math.max(0, Math.floor(Number(snap.unitCounts?.republic) || 0)),
            coalition: Math.max(0, Math.floor(Number(snap.unitCounts?.coalition) || 0))
          },
          lastHeadline: String(snap.lastHeadline || '').slice(0, 48)
        }))
      : [];

    return {
      version: WARGAME_SAVE_VERSION,
      savedAt: Date.now(),
      seed: this.seed >>> 0,
      prngState: this.prngState >>> 0,
      scenarioId: s.scenarioId || 'grand_campaign',
      tutorial: s.tutorial ? {
        active: Boolean(s.tutorial.active),
        stepIndex: Math.max(0, Math.floor(Number(s.tutorial.stepIndex) || 0)),
        completedIds: Array.isArray(s.tutorial.completedIds) ? [...s.tutorial.completedIds] : [],
        movedOnce: Boolean(s.tutorial.movedOnce),
        entrenchedOnce: Boolean(s.tutorial.entrenchedOnce),
        skipped: Boolean(s.tutorial.skipped)
      } : null,
      mode: s.mode,
      turn: s.turn,
      activeFaction: s.activeFaction,
      fogOfWar: Boolean(s.fogOfWar),
      extendedMode: Boolean(s.extendedMode),
      ip: {
        republic: Math.max(0, Math.floor(Number(s.ip.republic) || 0)),
        coalition: Math.max(0, Math.floor(Number(s.ip.coalition) || 0))
      },
      cp: {
        republic: Math.round(clamp(Number(s.cp.republic) || 0, 0, WG_MAX_CP)),
        coalition: Math.round(clamp(Number(s.cp.coalition) || 0, 0, WG_MAX_CP))
      },
      blockadeTurns: {
        republic: Math.max(0, Math.floor(Number(s.blockadeTurns?.republic) || 0)),
        coalition: Math.max(0, Math.floor(Number(s.blockadeTurns?.coalition) || 0))
      },
      cities,
      units,
      commanders,
      ambushes,
      powerCooldowns,
      magicThreat: clamp(Number(s.magicThreat) || 0, 0, 100),
      magicMaxStreak: Math.max(0, Math.floor(Number(s.magicMaxStreak) || 0)),
      magicDisruptedCities: { ...(s.magicDisruptedCities || {}) },
      victory: s.victory ? { ...s.victory } : null,
      stats: {
        battles: Math.max(0, Math.floor(Number(s.stats?.battles) || 0)),
        republicCaptured: Math.max(0, Math.floor(Number(s.stats?.republicCaptured) || 0)),
        coalitionCaptured: Math.max(0, Math.floor(Number(s.stats?.coalitionCaptured) || 0)),
        republicLost: Math.max(0, Math.floor(Number(s.stats?.republicLost) || 0)),
        coalitionLost: Math.max(0, Math.floor(Number(s.stats?.coalitionLost) || 0)),
        sabotageCount: Math.max(0, Math.floor(Number(s.stats?.sabotageCount) || 0)),
        recruits: {
          republic: Math.max(0, Math.floor(Number(s.stats?.recruits?.republic) || 0)),
          coalition: Math.max(0, Math.floor(Number(s.stats?.recruits?.coalition) || 0))
        },
        powersUsed: {
          republic: Math.max(0, Math.floor(Number(s.stats?.powersUsed?.republic) || 0)),
          coalition: Math.max(0, Math.floor(Number(s.stats?.powersUsed?.coalition) || 0))
        },
        blitzTriggers: Math.max(0, Math.floor(Number(s.stats?.blitzTriggers) || 0)),
        promotions: Math.max(0, Math.floor(Number(s.stats?.promotions) || 0)),
        commandersAssigned: Math.max(0, Math.floor(Number(s.stats?.commandersAssigned) || 0)),
        engineerBuilds: Math.max(0, Math.floor(Number(s.stats?.engineerBuilds) || 0))
      },
      nextUnitSeq: Math.max(1, Math.floor(Number(s.nextUnitSeq) || 1)),
      combatEventSeq: Math.max(0, Math.floor(Number(s.combatEventSeq) || 0)),
      logs,
      historySnapshots
    };
  }

  loadSerializedState(raw, options = {}) {
    try {
      const payload = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!payload || typeof payload !== 'object') {
        return { ok: false, reason: '存檔格式無效' };
      }
      if (payload.version !== 53 && payload.version !== 54 && payload.version !== WARGAME_SAVE_VERSION) {
        return { ok: false, reason: `存檔版本不相容（需 v${WARGAME_SAVE_VERSION}）` };
      }
      const scenarioId = WG_SCENARIO_BY_ID[payload.scenarioId] ? payload.scenarioId : 'grand_campaign';
      const scenario = WG_SCENARIO_BY_ID[scenarioId];
      if (!WG_MODE_BY_ID[payload.mode]) {
        return { ok: false, reason: '無效的戰棋模式' };
      }
      if (!isValidFactionId(payload.activeFaction)) {
        return { ok: false, reason: '無效的行動陣營' };
      }
      if (!Number.isFinite(payload.turn) || payload.turn < 1 || payload.turn > 999) {
        return { ok: false, reason: '回合數異常' };
      }
      if (!payload.ip || !Number.isFinite(payload.ip.republic) || !Number.isFinite(payload.ip.coalition)) {
        return { ok: false, reason: '軍工 IP 欄位異常' };
      }
      if (!payload.cp || !Number.isFinite(payload.cp.republic) || !Number.isFinite(payload.cp.coalition)) {
        return { ok: false, reason: '指揮點 CP 欄位異常' };
      }
      if (!payload.cities || typeof payload.cities !== 'object') {
        return { ok: false, reason: '缺少節點資料' };
      }
      if (!Array.isArray(payload.units)) {
        return { ok: false, reason: '單位陣列格式無效' };
      }

      // 驗證全部 41 節點 ID 與歸屬合法性（v53/v54 舊存檔若缺 v5.5 新增 6 座紫點陣地則自動補預設歸屬）
      const isLegacyPre55 = payload.version <= 54;
      const cityOwners = {};
      const sabotageTurns = {};
      const mineClearedTurns = {};
      const airfields = {};
      const nullPylons = {};
      const warFoundries = {};
      const fortBreachedCities = {};
      for (const c of WG_CITIES) {
        let entry = payload.cities[c.id];
        if (!entry && isLegacyPre55 && WG_V55_NEW_CITY_IDS.has(c.id)) {
          entry = { owner: c.initialOwner, sabotageTurns: 0, mineClearedTurns: 0 };
        }
        if (!entry || typeof entry !== 'object' || !isValidOwnerId(entry.owner)) {
          return { ok: false, reason: `節點 ${c.id} 資料缺失或損毀` };
        }
        if (c.neutral && entry.owner !== 'neutral') {
          return { ok: false, reason: `中立節點 ${c.id} 歸屬異常` };
        }
        if (!c.neutral && entry.owner === 'neutral') {
          return { ok: false, reason: `非中立節點 ${c.id} 歸屬異常` };
        }
        if (!Number.isFinite(entry.sabotageTurns ?? 0) || !Number.isFinite(entry.mineClearedTurns ?? 0)) {
          return { ok: false, reason: `節點 ${c.id} 計時欄位異常` };
        }
        cityOwners[c.id] = entry.owner;
        sabotageTurns[c.id] = Math.max(0, Math.floor(Number(entry.sabotageTurns) || 0));
        mineClearedTurns[c.id] = Math.max(0, Math.floor(Number(entry.mineClearedTurns) || 0));
        if (entry.airfield && isValidFactionId(entry.airfield)) {
          airfields[c.id] = entry.airfield;
        }
        if (entry.nullPylon === 'republic' && entry.owner === 'republic') {
          nullPylons[c.id] = 'republic';
        }
        if (entry.warFoundry === 'republic' && entry.owner === 'republic') {
          warFoundries[c.id] = 'republic';
        }
        if (entry.fortBreached) {
          fortBreachedCities[c.id] = true;
        }
      }

      // 驗證單位陣列（禁止 NaN、無效節點、同城疊軍、重複 ID）
      const seenUnitIds = new Set();
      const occupiedCities = new Set();
      const units = [];
      let maxSeq = 0;
      for (const u of payload.units) {
        if (!u || typeof u !== 'object') return { ok: false, reason: '單位資料損毀' };
        if (!u.id || typeof u.id !== 'string' || seenUnitIds.has(u.id)) {
          return { ok: false, reason: '單位 ID 無效或重複' };
        }
        if (!isValidFactionId(u.faction) || !WG_UNIT_TYPES[u.type]) {
          return { ok: false, reason: `單位 ${u.id} 陣營或兵種無效` };
        }
        if (!WG_CITY_BY_ID[u.cityId] || WG_CITY_BY_ID[u.cityId].neutral) {
          return { ok: false, reason: `單位 ${u.id} 駐地無效` };
        }
        if (occupiedCities.has(u.cityId)) {
          return { ok: false, reason: `節點 ${u.cityId} 出現重複駐軍` };
        }
        if (!Number.isFinite(u.strength) || u.strength <= 0 || u.strength > 100) {
          return { ok: false, reason: `單位 ${u.id} 戰力數值異常` };
        }
        if (
          !Number.isFinite(u.xp ?? 0) ||
          !Number.isFinite(u.rank ?? 0) ||
          !Number.isFinite(u.shockedTurns ?? 0)
        ) {
          return { ok: false, reason: `單位 ${u.id} 進階數值異常` };
        }
        seenUnitIds.add(u.id);
        occupiedCities.add(u.cityId);
        const seqMatch = /_(\d+)$/.exec(u.id);
        if (seqMatch) maxSeq = Math.max(maxSeq, Number(seqMatch[1]) || 0);
        units.push({
          id: u.id,
          faction: u.faction,
          type: u.type,
          name: String(u.name || getUnitProfile(u.type, u.faction).name),
          cityId: u.cityId,
          strength: Math.round(clamp(Number(u.strength), 1, 100)),
          hasActed: Boolean(u.hasActed),
          unsupplied: Boolean(u.unsupplied),
          newlyRecruited: Boolean(u.newlyRecruited),
          xp: Math.max(0, Math.floor(Number(u.xp) || 0)),
          rank: clamp(Math.floor(Number(u.rank) || 0), 0, 3),
          entrenched: Boolean(u.entrenched),
          shockedTurns: Math.max(0, Math.floor(Number(u.shockedTurns) || 0)),
          shockedThisTurn: Boolean(u.shockedThisTurn),
          blitzUsedThisTurn: Boolean(u.blitzUsedThisTurn),
          blitzFollowupBonus: Boolean(u.blitzFollowupBonus),
          commanderId: (u.commanderId && WG_COMMANDERS[u.commanderId]?.faction === u.faction) ? u.commanderId : null
        });
      }

      // 雙向校驗名將配屬
      const unitById = new Map(units.map((u) => [u.id, u]));
      const commanders = {};
      for (const def of Object.values(WG_COMMANDERS)) {
        const saved = payload.commanders?.[def.id];
        const entry = {
          id: def.id,
          faction: def.faction,
          unitId: null,
          cooldown: Math.max(0, Math.floor(Number(saved?.cooldown) || 0))
        };
        if (def.id === 'cmd_lorenz') entry.lastStandUsed = Boolean(saved?.lastStandUsed);
        if (saved?.unitId && unitById.has(saved.unitId)) {
          const host = unitById.get(saved.unitId);
          if (host.faction === def.faction && (!host.commanderId || host.commanderId === def.id)) {
            entry.unitId = host.id;
            host.commanderId = def.id;
          }
        }
        commanders[def.id] = entry;
      }
      // 清除孤立的 unit.commanderId
      for (const u of units) {
        if (u.commanderId && commanders[u.commanderId]?.unitId !== u.id) {
          u.commanderId = null;
        }
      }

      // 驗證伏擊與大招冷卻
      const ambushCities = {};
      if (payload.ambushes && typeof payload.ambushes === 'object') {
        for (const [cid, trap] of Object.entries(payload.ambushes)) {
          if (WG_CITY_BY_ID[cid] && trap && isValidFactionId(trap.faction) && Number.isFinite(trap.turns) && trap.turns > 0) {
            ambushCities[cid] = { faction: trap.faction, turns: Math.floor(trap.turns) };
          }
        }
      }

      const powerCooldowns = { republic: {}, coalition: {} };
      if (payload.powerCooldowns && typeof payload.powerCooldowns === 'object') {
        for (const fac of ['republic', 'coalition']) {
          const src = payload.powerCooldowns[fac];
          if (!src || typeof src !== 'object') continue;
          for (const [pid, cd] of Object.entries(src)) {
            if (WG_POWER_BY_ID[pid] && Number.isFinite(cd) && cd > 0) {
              powerCooldowns[fac][pid] = Math.floor(cd);
            }
          }
        }
      }

      // 驗證歷史快照
      const historySnapshots = [];
      if (Array.isArray(payload.historySnapshots)) {
        for (const snap of payload.historySnapshots.slice(-MAX_SAVE_SNAPSHOTS)) {
          if (!snap || typeof snap !== 'object' || !snap.cityOwners || typeof snap.cityOwners !== 'object') continue;
          const snapOwners = {};
          let snapOk = true;
          for (const c of WG_CITIES) {
            const ov = snap.cityOwners[c.id];
            if (!isValidOwnerId(ov)) { snapOk = false; break; }
            snapOwners[c.id] = ov;
          }
          if (!snapOk) continue;
          historySnapshots.push({
            turn: Math.max(1, Math.floor(Number(snap.turn) || 1)),
            activeFaction: isValidFactionId(snap.activeFaction) ? snap.activeFaction : 'republic',
            seasonId: String(snap.seasonId || 'spring'),
            seasonName: String(snap.seasonName || ''),
            seasonIcon: String(snap.seasonIcon || ''),
            cityOwners: snapOwners,
            sabotagedIds: Array.isArray(snap.sabotagedIds) ? snap.sabotagedIds.filter((id) => Boolean(WG_CITY_BY_ID[id])) : [],
            airfieldIds: Array.isArray(snap.airfieldIds) ? snap.airfieldIds.filter((id) => Boolean(WG_CITY_BY_ID[id])) : [],
            unitCounts: {
              republic: Math.max(0, Math.floor(Number(snap.unitCounts?.republic) || 0)),
              coalition: Math.max(0, Math.floor(Number(snap.unitCounts?.coalition) || 0))
            },
            lastHeadline: String(snap.lastHeadline || '').slice(0, 48)
          });
        }
      }

      const logs = Array.isArray(payload.logs)
        ? payload.logs.slice(0, MAX_SAVE_LOGS).map((l) => ({
            turn: Math.max(1, Math.floor(Number(l?.turn) || 1)),
            faction: String(l?.faction || 'system'),
            text: String(l?.text || ''),
            tone: String(l?.tone || 'info')
          }))
        : [];

      const victory = payload.victory && typeof payload.victory === 'object' && isValidFactionId(payload.victory.winner)
        ? {
            winner: payload.victory.winner,
            tier: String(payload.victory.tier || ''),
            title: String(payload.victory.title || ''),
            summary: String(payload.victory.summary || ''),
            canExtend: Boolean(payload.victory.canExtend)
          }
        : null;

      // 全數驗證通過後才套用至引擎狀態
      this.seed = Number.isFinite(payload.seed) ? (payload.seed >>> 0) : this.seed;
      this.prngState = Number.isFinite(payload.prngState) ? (payload.prngState >>> 0) : this.seed;
      if (!options?.preserveUndoStack) {
        this.undoStack = [];
      }
      const tutorial = payload.tutorial && typeof payload.tutorial === 'object'
        ? {
            active: Boolean(payload.tutorial.active),
            stepIndex: Math.max(0, Math.floor(Number(payload.tutorial.stepIndex) || 0)),
            completedIds: Array.isArray(payload.tutorial.completedIds) ? payload.tutorial.completedIds.filter((x) => typeof x === 'string') : [],
            movedOnce: Boolean(payload.tutorial.movedOnce),
            entrenchedOnce: Boolean(payload.tutorial.entrenchedOnce),
            skipped: Boolean(payload.tutorial.skipped)
          }
        : (scenario.isTutorial ? { active: true, stepIndex: 0, completedIds: [], movedOnce: false, entrenchedOnce: false, skipped: false } : null);
      this.state = {
        scenarioId,
        tutorial,
        mode: payload.mode,
        fogOfWar: payload.mode === 'ai_spectator' ? false : Boolean(payload.fogOfWar),
        turn: Math.max(1, Math.floor(payload.turn)),
        activeFaction: payload.activeFaction,
        ip: {
          republic: Math.max(0, Math.floor(payload.ip.republic)),
          coalition: Math.max(0, Math.floor(payload.ip.coalition))
        },
        cp: {
          republic: Math.round(clamp(payload.cp.republic, 0, WG_MAX_CP)),
          coalition: Math.round(clamp(payload.cp.coalition, 0, WG_MAX_CP))
        },
        powerCooldowns,
        commanders,
        airfields,
        nullPylons,
        warFoundries,
        fortBreachedCities,
        ambushCities,
        blockadeTurns: {
          republic: Math.max(0, Math.floor(Number(payload.blockadeTurns?.republic) || 0)),
          coalition: Math.max(0, Math.floor(Number(payload.blockadeTurns?.coalition) || 0))
        },
        magicThreat: clamp(Number(payload.magicThreat) || 0, 0, 100),
        magicMaxStreak: Math.max(0, Math.floor(Number(payload.magicMaxStreak) || 0)),
        magicDisruptedCities: (payload.magicDisruptedCities && typeof payload.magicDisruptedCities === 'object')
          ? { ...payload.magicDisruptedCities }
          : {},
        cityOwners,
        sabotageTurns,
        mineClearedTurns,
        suppliedCities: { republic: {}, coalition: {} },
        units,
        extendedMode: Boolean(payload.extendedMode),
        victory,
        stats: {
          battles: Math.max(0, Math.floor(Number(payload.stats?.battles) || 0)),
          republicCaptured: Math.max(0, Math.floor(Number(payload.stats?.republicCaptured) || 0)),
          coalitionCaptured: Math.max(0, Math.floor(Number(payload.stats?.coalitionCaptured) || 0)),
          republicLost: Math.max(0, Math.floor(Number(payload.stats?.republicLost) || 0)),
          coalitionLost: Math.max(0, Math.floor(Number(payload.stats?.coalitionLost) || 0)),
          sabotageCount: Math.max(0, Math.floor(Number(payload.stats?.sabotageCount) || 0)),
          recruits: {
            republic: Math.max(0, Math.floor(Number(payload.stats?.recruits?.republic) || 0)),
            coalition: Math.max(0, Math.floor(Number(payload.stats?.recruits?.coalition) || 0))
          },
          powersUsed: {
            republic: Math.max(0, Math.floor(Number(payload.stats?.powersUsed?.republic) || 0)),
            coalition: Math.max(0, Math.floor(Number(payload.stats?.powersUsed?.coalition) || 0))
          },
          blitzTriggers: Math.max(0, Math.floor(Number(payload.stats?.blitzTriggers) || 0)),
          promotions: Math.max(0, Math.floor(Number(payload.stats?.promotions) || 0)),
          commandersAssigned: Math.max(0, Math.floor(Number(payload.stats?.commandersAssigned) || 0)),
          engineerBuilds: Math.max(0, Math.floor(Number(payload.stats?.engineerBuilds) || 0))
        },
        historySnapshots,
        logs,
        nextUnitSeq: Math.max(maxSeq + 1, Math.floor(Number(payload.nextUnitSeq) || 1)),
        combatEventSeq: Math.max(0, Math.floor(Number(payload.combatEventSeq) || 0))
      };

      this.recomputeSupply();
      return {
        ok: true,
        turn: this.state.turn,
        activeFaction: this.state.activeFaction,
        mode: this.state.mode
      };
    } catch (err) {
      return { ok: false, reason: `存檔讀取失敗：${err?.message || '未知錯誤'}` };
    }
  }
}
