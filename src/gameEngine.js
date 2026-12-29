// 《總署長的六年》v3.9 純狀態機引擎（零 DOM / Three.js 依賴）
// 四大物理死線（糧食・通膨・兵力・四代魔法）＋穩定器炸膛實戰化重構、純資料自動存讀檔
import {
  KM_PER_SVG_UNIT,
  AIRBORNE_RANGE_KM,
  GAME_DIFFICULTIES,
  HOME_BASE,
  HOME_ANCHORS,
  HOME_ANCHOR_IDS,
  THEATERS_DATA,
  THEATER_BY_ID,
  THEATER_ADJACENCY,
  THEATER_RAIL_MAP,
  UNITS_DATA,
  UNIT_BY_ID,
  TACTICS_DATA,
  TACTIC_BY_ID,
  PROJECTS_DATA,
  PROJECT_BY_ID,
  EMERGENCY_ACTIONS,
  EMERGENCY_BY_ID,
  RULING_DOCTRINES,
  RULING_DOCTRINE_BY_ID,
  MILITARY_BRANCHES,
  MILITARY_BRANCH_BY_ID,
  DIRECTOR_SAVE_STORAGE_KEY,
  DIRECTOR_ARCHIVE_STORAGE_KEY,
  DEFAULT_INDUSTRY_ALLOCATION,
  INDUSTRY_SECTORS,
  INDUSTRY_PRESETS,
  BREAD_RATIONS,
  BREAD_RATION_BY_ID,
  PARLIAMENT_TOTAL_SEATS,
  PARLIAMENT_MAJORITY,
  PARLIAMENT_MAX_DEALS,
  FACTIONS_DATA,
  FACTION_BY_ID,
  PARLIAMENT_LOBBY_DEALS,
  LOBBY_DEAL_BY_ID,
  PARLIAMENT_VOTE_CONFIGS,
  EVENT_CARDS,
  EVENT_CARD_BY_ID,
  ENDINGS_DATA,
  VICTORY_ENDING_IDS,
  ENDING_LIST,
  ARCHIVE_ACHIEVEMENTS,
  ARCHIVE_ACHIEVEMENT_BY_ID
} from './gameData.js';

function getDefaultStorage() {
  try {
    return typeof globalThis !== 'undefined' && globalThis.localStorage ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

export function createEmptyArchive() {
  return {
    version: 38,
    totalRuns: 0,
    victoryRuns: 0,
    ironClears: 0,
    infernoClears: 0,
    endings: {},
    doctrinesUsed: [],
    achievements: {},
    bestControlled: 0,
    lowestVictoryDead: null,
    updatedAt: null
  };
}

export function normalizeArchive(raw) {
  const base = createEmptyArchive();
  if (!raw || typeof raw !== 'object') return base;
  base.totalRuns = Math.max(0, Math.round(num(raw.totalRuns, 0)));
  base.victoryRuns = Math.max(0, Math.round(num(raw.victoryRuns, 0)));
  base.ironClears = Math.max(0, Math.round(num(raw.ironClears, 0)));
  base.infernoClears = Math.max(0, Math.round(num(raw.infernoClears, 0)));
  base.bestControlled = Math.max(0, Math.min(THEATERS_DATA.length, Math.round(num(raw.bestControlled, 0))));
  base.lowestVictoryDead = Number.isFinite(raw.lowestVictoryDead) && raw.lowestVictoryDead >= 0
    ? Math.round(raw.lowestVictoryDead)
    : null;
  base.updatedAt = typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : null;

  if (raw.endings && typeof raw.endings === 'object') {
    for (const [eid, entry] of Object.entries(raw.endings)) {
      if (!ENDINGS_DATA[eid] || !entry || typeof entry !== 'object') continue;
      base.endings[eid] = {
        count: Math.max(1, Math.round(num(entry.count, 1))),
        earliestTurn: Math.max(1, Math.min(24, Math.round(num(entry.earliestTurn, 24)))),
        latestTurnLabel: typeof entry.latestTurnLabel === 'string' ? entry.latestTurnLabel : formatTurnLabel(entry.earliestTurn || 24)
      };
    }
  }

  if (Array.isArray(raw.doctrinesUsed)) {
    const validDocs = new Set(raw.doctrinesUsed.filter((id) => Boolean(RULING_DOCTRINE_BY_ID[id])));
    base.doctrinesUsed = [...validDocs];
  }

  if (raw.achievements && typeof raw.achievements === 'object') {
    for (const [aid, entry] of Object.entries(raw.achievements)) {
      if (!ARCHIVE_ACHIEVEMENT_BY_ID[aid]) continue;
      if (entry === true || (entry && typeof entry === 'object')) {
        base.achievements[aid] = {
          unlockedAt: entry && typeof entry.unlockedAt === 'number' ? entry.unlockedAt : Date.now(),
          turnLabel: entry && typeof entry.turnLabel === 'string' ? entry.turnLabel : ''
        };
      }
    }
  }

  return base;
}

export function loadDirectorArchive(storage = getDefaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') return createEmptyArchive();
  try {
    const text = storage.getItem(DIRECTOR_ARCHIVE_STORAGE_KEY);
    if (!text) return createEmptyArchive();
    return normalizeArchive(JSON.parse(text));
  } catch {
    return createEmptyArchive();
  }
}

export function saveDirectorArchive(archive, storage = getDefaultStorage()) {
  const clean = normalizeArchive(archive);
  if (!storage || typeof storage.setItem !== 'function') return clean;
  try {
    storage.setItem(DIRECTOR_ARCHIVE_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // 忽略配額或隱私模式錯誤
  }
  return clean;
}

export function clearDirectorArchive(storage = getDefaultStorage()) {
  if (storage && typeof storage.removeItem === 'function') {
    try {
      storage.removeItem(DIRECTOR_ARCHIVE_STORAGE_KEY);
    } catch {
      // 忽略例外
    }
  }
  return createEmptyArchive();
}

export function loadDirectorSaveRaw(storage = getDefaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') return null;
  try {
    const text = storage.getItem(DIRECTOR_SAVE_STORAGE_KEY);
    if (!text) return null;
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function saveDirectorState(engine, storage = getDefaultStorage()) {
  if (!engine || typeof engine.serializeState !== 'function') return false;
  if (!storage || typeof storage.setItem !== 'function') return false;
  try {
    const payload = engine.serializeState();
    storage.setItem(DIRECTOR_SAVE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearDirectorSave(storage = getDefaultStorage()) {
  if (!storage || typeof storage.removeItem !== 'function') return false;
  try {
    storage.removeItem(DIRECTOR_SAVE_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function recordEndingToArchive(archive, state, ending) {
  const next = normalizeArchive(archive);
  if (!state || !ending || !ending.id) {
    return { archive: next, newlyUnlocked: [] };
  }

  const now = Date.now();
  const turn = Math.max(1, Math.min(24, Math.round(num(ending.turn ?? state.turn, 1))));
  const turnLabel = ending.turnLabel || formatTurnLabel(turn);
  const controlledCount = Math.max(
    0,
    Math.min(
      THEATERS_DATA.length,
      num(
        ending.controlledCount,
        THEATERS_DATA.filter((d) => state.theaters?.[d.id]?.status === 'controlled').length
      )
    )
  );
  const isVictory = VICTORY_ENDING_IDS.includes(ending.id);
  const runStats = state.runStats || {};

  next.totalRuns += 1;
  if (isVictory) {
    next.victoryRuns += 1;
    if (state.difficulty === 'iron') next.ironClears += 1;
    if (state.difficulty === 'inferno' && ending.id === 'dual_capital_conquest') next.infernoClears += 1;
    const dead = Math.max(0, Math.round(num(ending.totalDead ?? state.totalDead, 0)));
    if (next.lowestVictoryDead === null || dead < next.lowestVictoryDead) {
      next.lowestVictoryDead = dead;
    }
  }
  if (controlledCount > next.bestControlled) {
    next.bestControlled = controlledCount;
  }

  const prevEnd = next.endings[ending.id];
  next.endings[ending.id] = {
    count: prevEnd ? prevEnd.count + 1 : 1,
    earliestTurn: prevEnd ? Math.min(prevEnd.earliestTurn, turn) : turn,
    latestTurnLabel: turnLabel
  };

  if (state.doctrine && RULING_DOCTRINE_BY_ID[state.doctrine] && !next.doctrinesUsed.includes(state.doctrine)) {
    next.doctrinesUsed.push(state.doctrine);
  }

  const checks = {
    ach_anxi_truce: ending.id === 'anxi_truce',
    ach_canon_win: ending.id === 'canon_victory',
    ach_hell_osviren:
      ending.id === 'hell_osviren' ||
      ending.id === 'dual_capital_conquest' ||
      state.theaters?.osviren?.status === 'controlled',
    ach_sarato_fall:
      ending.id === 'eastern_hegemon' ||
      ending.id === 'dual_capital_conquest' ||
      state.theaters?.sarato?.status === 'controlled',
    ach_dual_capital:
      ending.id === 'dual_capital_conquest' ||
      (state.theaters?.osviren?.status === 'controlled' && state.theaters?.sarato?.status === 'controlled'),
    ach_iron_clear: isVictory && state.difficulty === 'iron',
    ach_clean_hands:
      isVictory &&
      !runStats.usedBlackstone &&
      !(state.projects?.blackstone_mine > 0) &&
      !state.flags?.blackstoneUnrest &&
      !runStats.usedExtremeRation &&
      state.breadRation !== 'extreme',
    ach_speed_sofiavia:
      (runStats.sofiaviaConqueredTurn !== null && runStats.sofiaviaConqueredTurn !== undefined && runStats.sofiaviaConqueredTurn <= 12) ||
      (state.theaters?.sofiavia?.status === 'controlled' && turn <= 12),
    ach_zero_misfire: isVictory && (runStats.misfireCount || 0) === 0,
    ach_full_19: controlledCount >= THEATERS_DATA.length,
    ach_all_doctrines: RULING_DOCTRINES.every((d) => next.doctrinesUsed.includes(d.id)),
    ach_hold_the_line: isVictory && (runStats.theatersLostCount || 0) === 0,
    ach_air_osviren: state.militaryBranch === 'branch_ocean_dreadnought' && Boolean(runStats.osvirenByVictor),
    ach_inferno_clear:
      state.difficulty === 'inferno' &&
      ending.id === 'dual_capital_conquest' &&
      state.theaters?.osviren?.status === 'controlled' &&
      state.theaters?.sarato?.status === 'controlled'
  };

  const newlyUnlocked = [];
  for (const ach of ARCHIVE_ACHIEVEMENTS) {
    if (checks[ach.id] && !next.achievements[ach.id]) {
      next.achievements[ach.id] = { unlockedAt: now, turnLabel };
      newlyUnlocked.push(ach.id);
    }
  }

  next.updatedAt = now;
  return { archive: next, newlyUnlocked };
}

function num(v, fallback = 0) {
  return Number.isFinite(v) ? v : fallback;
}

function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, num(v, min)));
}

function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function formatTurnLabel(turn) {
  const t = Math.max(1, Math.min(24, Math.round(num(turn, 1))));
  const year = Math.floor((t - 1) / 4) + 1;
  const q = ((t - 1) % 4) + 1;
  return `第 ${year} 年 Q${q}`;
}

export function formatTurnShort(turn) {
  const t = Math.max(1, Math.min(24, Math.round(num(turn, 1))));
  const year = Math.floor((t - 1) / 4) + 1;
  const q = ((t - 1) % 4) + 1;
  return `Y${year} Q${q}`;
}

// 與 data/mapGeo.js 對齊之 16 國預設狀態，供遊戲模式板塊染色使用
const ALL_NATION_IDS = [
  'lianggusi', 'empire', 'vitifania', 'hilotina', 'rilef',
  'federation', 'nongpa', 'nanbanshi', 'ansas', 'ulikedi',
  'shangwangtuo', 'huajia', 'hupeng', 'russ', 'gesh', 'ranan'
];

// 四代魔法 Stage 1（40%~64%）折界一號試射干擾影響之東／南重鎮
const MAGIC_STAGE1_TARGETS = new Set(['sofiavia', 'alka', 'klaiped', 'sefir', 'sarato']);

export class GameEngine {
  constructor({ difficulty = 'standard', rng = Math.random, storage = undefined } = {}) {
    this.rng = typeof rng === 'function' ? rng : Math.random;
    this.storage = storage === undefined ? getDefaultStorage() : storage;
    this.reset(difficulty);
  }

  reset(difficulty = this.difficulty || 'standard', options = {}) {
    this.difficulty = GAME_DIFFICULTIES[difficulty] ? difficulty : 'standard';
    this.planUndoStack = [];
    const isInferno = this.difficulty === 'inferno';

    const theaters = {};
    for (const def of THEATERS_DATA) {
      theaters[def.id] = {
        id: def.id,
        status: def.initialStatus || 'enemy', // 'enemy' | 'contested' | 'controlled'
        siegeLayer: 0, // sofiavia 專用：0=外圍未破, 1=外圍已破(地下三層), 2=已陷落
        softened: 0, // 攻堅失敗或圍城累積削弱值（上限 48）
        raidHits: 0, // v3.8 防線動搖計數（1=預警, 2 或斷補無駐軍=失守）
        unsupplied: false,
        underAttack: false
      };
    }

    const projects = {};
    for (const p of PROJECTS_DATA) {
      projects[p.id] = 0;
    }

    const units = {};
    for (const u of UNITS_DATA) {
      units[u.id] = {
        id: u.id,
        location: u.startLocation,
        strength: u.initialStrength,
        unlocked: Boolean(u.initialUnlocked),
        destroyed: false,
        lastAction: null
      };
    }

    const initSeats = {};
    const initTrust = {};
    for (const f of FACTIONS_DATA) {
      initSeats[f.id] = f.initialSeats;
      initTrust[f.id] = f.initialTrust;
    }

    this.state = {
      difficulty: this.difficulty,
      isSpectator: Boolean(options?.isSpectator),
      turn: 1,
      maxTurns: 24,
      oil: 36,
      grain: 44,
      ammo: 62,
      stability: 66,
      magicThreat: 10,
      magicThreatRevealed: false,
      troops: 115, // 萬
      totalDead: 0, // 萬
      republicDead: 0, // 萬
      inflation: 100,
      doctrine: null, // v3.8 四派系執政流派
      militaryBranch: null, // v3.8 互斥軍工分支
      runStats: {
        misfireCount: 0,
        theatersLostCount: 0,
        usedBlackstone: false,
        usedExtremeRation: false,
        sofiaviaConqueredTurn: null,
        osvirenByVictor: false
      },
      industry: { ...DEFAULT_INDUSTRY_ALLOCATION },
      breadRation: 'standard',
      parliament: {
        totalSeats: PARLIAMENT_TOTAL_SEATS,
        majority: PARLIAMENT_MAJORITY,
        seats: initSeats,
        trust: initTrust,
        activeVote: null,
        lastVoteResult: null
      },
      unitOrders: {}, // { [unitId]: { unitId, action, targetId } }
      policyOrders: [], // [{ kind: 'project'|'emergency', targetId }]
      railSabotage: {}, // { [segmentKey]: { segmentKey, turnsLeft, coords, label, theaterId, connectedTheaters, strong } }
      enemyIntents: [],
      lastPlaybackSteps: [],
      units,
      theaters,
      projects,
      flags: {
        nitrogenDepleted: false,
        nitrogenFertilizerSplit: false,
        nitrogenPolicySet: false,
        federationNeutral: false,
        federationHostile: isInferno,
        nongpaActive: isInferno,
        nongpaBoost: isInferno,
        bonusGrainPerTurn: 0,
        blackstoneUnrest: false,
        blackstoneResolved: false,
        blackstoneLeakHandled: false,
        truceRejected: false,
        youthPartyDictatorship: false,
        technocratsSaved: false,
        overextendedSouth: false,
        qcFixed: false,
        misfireRecentTurns: 0,
        extremeRationStreak: 0,
        totalAnnihilation: false,
        fortifiedThisTurn: false,
        heavyBarrageAppliedThisTurn: false,
        zeroStabilityStreak: 0,
        continueAfterOsviren: isInferno,
        continueAfterSarato: isInferno,
        infernoFirstCapitalBonusClaimed: false,
        pendingEnding: null
      },
      pendingEnding: null,
      eventQueue: [],
      triggeredEvents: {},
      eventCooldowns: {},
      logs: [
        isInferno
          ? {
              turn: 1,
              tag: '煉獄',
              tone: 'loss',
              text: '🔥 【煉獄 1v15 死局啟動】開局全 15 國同時宣戰圍攻：聯邦不退戰、農帕首季總動員、禁用安西藍線停戰。唯有限時 24 季內雙陷奧斯維倫與薩拉托方為勝利！'
            }
          : {
              turn: 1,
              tag: '開局',
              tone: 'info',
              text: '總署 v3.9 體制啟動：四大物理死線（糧食・通膨・兵力・四代魔法）與穩定器炸膛全面實戰化。可隨時於「總署內政」定調流派（Y1 Q3 強制選擇）。'
            }
      ],
      lastReport: null,
      ending: null,
      combatEventId: 0,
      recentCombats: [],
      lastDeltas: { oil: 0, grain: 0, ammo: 0, stability: 0, magicThreat: 0 }
    };

    this.recomputeSupply();
    this.generateEnemyIntents();
    this.enqueueTurnEvents(1);
    this.syncActiveParliamentVote();
    return this.state;
  }

  getDifficultyMeta() {
    return GAME_DIFFICULTIES[this.difficulty] || GAME_DIFFICULTIES.standard;
  }

  setSpectatorMode(enabled) {
    this.state.isSpectator = Boolean(enabled);
    return this.state.isSpectator;
  }

  getCurrentEvent() {
    return this.state.eventQueue[0] || null;
  }

  getLpMax() {
    const s = this.state;
    const techBonus = (s.flags.technocratsSaved && s.stability >= 35) || (s.doctrine === 'doc_technocrat' && s.stability >= 50);
    return 1 + (techBonus ? 1 : 0);
  }

  needsDoctrineChoice() {
    return !this.state.ending && !this.state.doctrine && this.state.turn >= 3;
  }

  getCivilIndustryCap() {
    return this.state.doctrine === 'doc_military' ? 30 : 100;
  }

  getStrikeThreshold() {
    return this.state.doctrine === 'doc_chamber' ? 15 : 25;
  }

  selectDoctrine(doctrineId) {
    const doc = RULING_DOCTRINE_BY_ID[doctrineId];
    if (!doc) return { ok: false, reason: '無效的執政流派。' };
    if (this.state.ending) return { ok: false, reason: '戰局已終止。' };
    if (this.state.doctrine) {
      return { ok: false, reason: `本局已永久定調為【${RULING_DOCTRINE_BY_ID[this.state.doctrine]?.shortName || this.state.doctrine}】。` };
    }
    this.state.doctrine = doctrineId;
    if (doc.trustDelta) this.adjustFactionTrust(doc.trustDelta);
    if (doctrineId === 'doc_technocrat') {
      this.state.policyOrders = this.state.policyOrders.filter(
        (o) => !(o.kind === 'emergency' && o.targetId === 'emergency_requisition')
      );
    }
    this.sanitizeStateNumbers();
    this.addLog('路線定調', `總署永久鎖定【${doc.name}】`, 'project');
    return { ok: true, doctrine: doc };
  }

  getRemainingLP() {
    return Math.max(0, this.getLpMax() - this.state.policyOrders.length);
  }

  getActiveUnits() {
    return UNITS_DATA.map((def) => this.state.units[def.id]).filter(
      (u) => u && u.unlocked && u.strength > 0
    );
  }

  getLocationMeta(locId) {
    if (HOME_ANCHORS[locId]) return HOME_ANCHORS[locId];
    return THEATER_BY_ID[locId] || null;
  }

  getLocationCoords(locId) {
    const meta = this.getLocationMeta(locId);
    return meta ? meta.coords : HOME_BASE.coords;
  }

  getLocationName(locId) {
    const meta = this.getLocationMeta(locId);
    return meta ? (meta.shortName || meta.name) : locId;
  }

  getDistanceKm(locA, locB) {
    const a = this.getLocationCoords(locA);
    const b = this.getLocationCoords(locB);
    return Math.hypot(b.x - a.x, b.y - a.y) * KM_PER_SVG_UNIT;
  }

  isFriendlyLocation(locId) {
    if (HOME_ANCHORS[locId]) return true;
    const th = this.state.theaters[locId];
    return Boolean(th && th.status === 'controlled');
  }

  sanitizeStateNumbers() {
    const s = this.state;
    s.oil = clamp(s.oil, 0, 100);
    s.grain = clamp(s.grain, 0, 100);
    s.ammo = clamp(s.ammo, 0, 100);
    s.stability = clamp(s.stability, 0, 100);
    s.magicThreat = clamp(s.magicThreat, 0, 100);
    s.troops = Math.max(0, Math.round(num(s.troops, 0) * 10) / 10);
    s.totalDead = Math.max(0, Math.round(num(s.totalDead, 0)));
    s.republicDead = Math.max(0, Math.round(num(s.republicDead, 0)));
    s.inflation = Math.max(100, Math.round(num(s.inflation, 100)));
    const strCap = this.getUnitStrengthCap();
    for (const u of Object.values(s.units)) {
      u.strength = clamp(Math.round(num(u.strength, 0)), 0, strCap);
    }
    for (const th of Object.values(s.theaters)) {
      th.softened = clamp(Math.round(num(th.softened, 0)), 0, 48);
      th.raidHits = clamp(Math.round(num(th.raidHits, 0)), 0, 2);
    }
    if (!s.runStats || typeof s.runStats !== 'object') {
      s.runStats = {
        misfireCount: 0,
        theatersLostCount: 0,
        usedBlackstone: false,
        usedExtremeRation: false,
        sofiaviaConqueredTurn: null,
        osvirenByVictor: false
      };
    } else {
      s.runStats.misfireCount = Math.max(0, Math.round(num(s.runStats.misfireCount, 0)));
      s.runStats.theatersLostCount = Math.max(0, Math.round(num(s.runStats.theatersLostCount, 0)));
      s.runStats.usedBlackstone = Boolean(s.runStats.usedBlackstone);
      s.runStats.usedExtremeRation = Boolean(s.runStats.usedExtremeRation);
      s.runStats.osvirenByVictor = Boolean(s.runStats.osvirenByVictor);
      s.runStats.sofiaviaConqueredTurn =
        Number.isFinite(s.runStats.sofiaviaConqueredTurn) ? Math.round(s.runStats.sofiaviaConqueredTurn) : null;
    }
    this.normalizeIndustry();
    this.normalizeParliamentSeats();
    if (s.parliament?.trust) {
      for (const f of FACTIONS_DATA) {
        s.parliament.trust[f.id] = clamp(Math.round(num(s.parliament.trust[f.id], f.initialTrust)), 0, 100);
      }
    }
  }

  // ===== 殷東工業產能分配條 & 雙子星麵包配給 =====
  normalizeIndustry() {
    const ind = this.state.industry || (this.state.industry = { ...DEFAULT_INDUSTRY_ALLOCATION });
    const civilCap = this.getCivilIndustryCap();
    const keys = ['ammo', 'equipment', 'civil'];
    let vals = keys.map((k) => {
      const n = Number(ind[k]);
      return Number.isFinite(n) ? Math.max(0, Math.round(n)) : DEFAULT_INDUSTRY_ALLOCATION[k];
    });
    let sum = vals[0] + vals[1] + vals[2];
    if (!Number.isFinite(sum) || sum <= 0) {
      vals = [
        DEFAULT_INDUSTRY_ALLOCATION.ammo,
        DEFAULT_INDUSTRY_ALLOCATION.equipment,
        DEFAULT_INDUSTRY_ALLOCATION.civil
      ];
    } else if (sum !== 100) {
      const raw = vals.map((v) => (v / sum) * 100);
      const floored = raw.map((v) => Math.floor(v));
      let rem = 100 - (floored[0] + floored[1] + floored[2]);
      const order = [0, 1, 2].sort((a, b) => (raw[b] - floored[b]) - (raw[a] - floored[a]));
      for (let i = 0; i < rem; i++) {
        floored[order[i % 3]] += 1;
      }
      vals = floored;
    }
    if (vals[2] > civilCap) {
      const overflow = vals[2] - civilCap;
      vals[2] = civilCap;
      const ammoAdd = Math.ceil(overflow / 2);
      const equipAdd = overflow - ammoAdd;
      vals[0] += ammoAdd;
      vals[1] += equipAdd;
    }
    ind.ammo = vals[0];
    ind.equipment = vals[1];
    ind.civil = vals[2];
    return { ...ind };
  }

  setIndustryAllocation(sectorKey, rawValue) {
    const keys = ['ammo', 'equipment', 'civil'];
    if (!keys.includes(sectorKey)) return { ok: false, industry: this.normalizeIndustry() };
    const civilCap = this.getCivilIndustryCap();
    const current = this.normalizeIndustry();
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) {
      return { ok: true, industry: current };
    }
    const maxForKey = sectorKey === 'civil' ? civilCap : 100;
    const target = Math.max(0, Math.min(maxForKey, Math.round(parsed)));
    const others = keys.filter((k) => k !== sectorKey);
    const rem = 100 - target;
    const otherSum = current[others[0]] + current[others[1]];

    let nextA = 0;
    let nextB = 0;
    if (otherSum <= 0) {
      nextA = Math.floor(rem / 2);
      nextB = rem - nextA;
    } else {
      nextA = Math.max(0, Math.min(rem, Math.round((current[others[0]] / otherSum) * rem)));
      nextB = rem - nextA;
    }

    const next = {
      [sectorKey]: target,
      [others[0]]: nextA,
      [others[1]]: nextB
    };
    if (next.civil > civilCap) {
      const overflow = next.civil - civilCap;
      next.civil = civilCap;
      const nonCivilOther = others.find((k) => k !== 'civil');
      if (nonCivilOther) next[nonCivilOther] += overflow;
    }
    this.state.industry = next;
    return { ok: true, industry: this.normalizeIndustry() };
  }

  setIndustryPreset(ammo, equipment, civil) {
    const a = Number(ammo);
    const e = Number(equipment);
    const c = Number(civil);
    this.state.industry = {
      ammo: Number.isFinite(a) ? a : DEFAULT_INDUSTRY_ALLOCATION.ammo,
      equipment: Number.isFinite(e) ? e : DEFAULT_INDUSTRY_ALLOCATION.equipment,
      civil: Number.isFinite(c) ? c : DEFAULT_INDUSTRY_ALLOCATION.civil
    };
    return { ok: true, industry: this.normalizeIndustry() };
  }

  setBreadRation(rationId) {
    if (!BREAD_RATION_BY_ID[rationId]) {
      return { ok: false, reason: '無效的配給檔位。', breadRation: this.state.breadRation };
    }
    this.state.breadRation = rationId;
    if (rationId === 'extreme' && this.state.runStats) {
      this.state.runStats.usedExtremeRation = true;
    }
    return { ok: true, breadRation: rationId, meta: BREAD_RATION_BY_ID[rationId] };
  }

  getBreadRationMeta() {
    return BREAD_RATION_BY_ID[this.state.breadRation] || BREAD_RATION_BY_ID.standard;
  }

  // ===== v3.9 四大物理死線狀態判定 =====
  getGrainStatus(grainVal = this.state.grain) {
    const g = num(grainVal, 0);
    if (g >= 60) {
      return {
        tier: 'abundant',
        label: '糧倉充裕',
        shortLabel: '充裕 +4%',
        tone: 'good',
        combatBonus: 4,
        redeployHealBonus: 4,
        idleHealMult: 1,
        canRedeployHeal: true,
        starvationStrLoss: 0,
        desc: '糧倉充裕（≥ 60）：全軍攻城勝率 +4%，調防整補額外 +4 戰力'
      };
    }
    if (g >= 25) {
      return {
        tier: 'normal',
        label: '正常配給',
        shortLabel: '正常',
        tone: 'neutral',
        combatBonus: 0,
        redeployHealBonus: 0,
        idleHealMult: 1,
        canRedeployHeal: true,
        starvationStrLoss: 0,
        desc: '正常配給（25~59）：存糧平穩，無額外修正'
      };
    }
    if (g >= 10) {
      return {
        tier: 'tight',
        label: '糧食緊張',
        shortLabel: '緊張 -8%',
        tone: 'warn',
        combatBonus: -8,
        redeployHealBonus: 0,
        idleHealMult: 0.5,
        canRedeployHeal: true,
        starvationStrLoss: 0,
        desc: '糧食緊張（10~24）：全軍攻城勝率 -8%，待機休整回血減半'
      };
    }
    const zero = g <= 0;
    return {
      tier: 'famine',
      label: '飢荒紅線',
      shortLabel: '飢荒 -18%',
      tone: 'danger',
      combatBonus: -18,
      redeployHealBonus: 0,
      idleHealMult: 0,
      canRedeployHeal: false,
      starvationStrLoss: zero ? 10 : 6,
      desc: zero
        ? '飢荒紅線（≤ 0）：攻城 -18%、禁調防整補回血、每季全軍戰力 -10、穩定額外 -10'
        : '飢荒紅線（< 10）：攻城 -18%、禁調防整補回血、每季全軍戰力 -6'
    };
  }

  getInflationTier(infVal = this.state.inflation) {
    const inf = num(infVal, 100);
    const chamberHedge = this.state.doctrine === 'doc_chamber' && inf >= 800;
    if (inf >= 2000) {
      const eff = chamberHedge ? 0.25 : 0.50;
      const pct = Math.round(eff * 100);
      return {
        tier: 4,
        label: '惡性崩盤',
        shortLabel: `崩盤 +${pct}%`,
        tone: 'danger',
        projectSurcharge: 0.50,
        effectiveProjectSurcharge: eff,
        chamberHedge,
        productionMult: 0.70,
        combatPenalty: -8,
        stabilityDelta: -6,
        chamberTrustDelta: -3,
        lobbyExtraCost: 3,
        desc: `惡性崩盤（≥ 2,000）：工程/分支造價 +${pct}%${chamberHedge ? '（貝克商會避險減半）' : ''}、軍工糧產 -30%、攻城 -8%、每季穩 -6 / 商會 -3、密室遊說 +3`
      };
    }
    if (inf >= 800) {
      const eff = chamberHedge ? 0.15 : 0.30;
      const pct = Math.round(eff * 100);
      return {
        tier: 3,
        label: '紙幣失信',
        shortLabel: `失信 +${pct}%`,
        tone: 'orange',
        projectSurcharge: 0.30,
        effectiveProjectSurcharge: eff,
        chamberHedge,
        productionMult: 0.85,
        combatPenalty: 0,
        stabilityDelta: -3,
        chamberTrustDelta: -2,
        lobbyExtraCost: 2,
        desc: `紙幣失信（800~1,999）：工程/分支造價 +${pct}%${chamberHedge ? '（貝克商會避險減半）' : ''}、軍工糧產 -15%、每季穩 -3 / 商會 -2、密室遊說 +2`
      };
    }
    if (inf >= 300) {
      return {
        tier: 2,
        label: '公債打折',
        shortLabel: '打折 +15%',
        tone: 'warn',
        projectSurcharge: 0.15,
        effectiveProjectSurcharge: 0.15,
        chamberHedge: false,
        productionMult: 1.0,
        combatPenalty: 0,
        stabilityDelta: -1,
        chamberTrustDelta: -1,
        lobbyExtraCost: 0,
        desc: '公債打折（300~799）：工程/分支造價 +15%、每季穩 -1 / 商會 -1'
      };
    }
    return {
      tier: 1,
      label: '可控',
      shortLabel: '可控',
      tone: 'good',
      projectSurcharge: 0,
      effectiveProjectSurcharge: 0,
      chamberHedge: false,
      productionMult: 1.0,
      combatPenalty: 0,
      stabilityDelta: 0,
      chamberTrustDelta: 0,
      lobbyExtraCost: 0,
      desc: '物價可控（< 300）：無額外經濟懲罰'
    };
  }

  getManpowerStatus(troopsVal = this.state.troops, repDeadVal = this.state.republicDead) {
    const tr = num(troopsVal, 0);
    const dead = num(repDeadVal, 0);

    let poolTier = 'normal';
    let poolLabel = '青壯充裕';
    let recruitMult = 1.0;
    if (dead >= 190) {
      poolTier = 'exhausted';
      poolLabel = '兵源枯竭';
      recruitMult = 0.2;
    } else if (dead >= 140) {
      poolTier = 'scraping';
      poolLabel = '刮地皮期';
      recruitMult = 0.45;
    } else if (dead >= 80) {
      poolTier = 'tight';
      poolLabel = '青壯吃緊';
      recruitMult = 0.7;
    }

    if (tr >= 130) {
      return {
        poolTier,
        poolLabel,
        recruitMult,
        stanceTier: 'abundant',
        stanceLabel: '兵源充沛',
        shortLabel: '兵源充沛 +8%',
        tone: 'good',
        combatBonus: 8,
        enemyRaidMult: 1.0,
        unitStrengthCap: 100,
        stabilityDelta: 0,
        desc: `兵源充沛（≥ 130 萬）：攻城勝率 +8%｜青壯池：${poolLabel}（徵兵 ×${recruitMult}）`
      };
    }
    if (tr >= 60) {
      const lin = Math.round(((tr - 60) / 69) * 5);
      return {
        poolTier,
        poolLabel,
        recruitMult,
        stanceTier: 'steady',
        stanceLabel: '常態維持',
        shortLabel: lin > 0 ? `常態 +${lin}%` : '常態維持',
        tone: 'neutral',
        combatBonus: lin,
        enemyRaidMult: 1.0,
        unitStrengthCap: 100,
        stabilityDelta: 0,
        desc: `常態維持（60~129 萬）：攻城勝率 +${lin}%｜青壯池：${poolLabel}（徵兵 ×${recruitMult}）`
      };
    }
    if (tr >= 30) {
      return {
        poolTier,
        poolLabel,
        recruitMult,
        stanceTier: 'strained',
        stanceLabel: '兵員吃緊',
        shortLabel: '兵員吃緊 -10%',
        tone: 'warn',
        combatBonus: -10,
        enemyRaidMult: 1.2,
        unitStrengthCap: 100,
        stabilityDelta: 0,
        desc: `兵員吃緊（30~59 萬）：攻城 -10%、敵軍反撲傷害 +20%｜青壯池：${poolLabel}（徵兵 ×${recruitMult}）`
      };
    }
    return {
      poolTier,
      poolLabel,
      recruitMult,
      stanceTier: 'crisis',
      stanceLabel: '兵荒紅線',
      shortLabel: '兵荒 -22%',
      tone: 'danger',
      combatBonus: -22,
      enemyRaidMult: 1.35,
      unitStrengthCap: 70,
      stabilityDelta: -4,
      desc: `兵荒紅線（< 30 萬）：攻城 -22%、軍團戰力上限鎖在 70、每季穩 -4、敵軍反撲 +35%｜青壯池：${poolLabel}（徵兵 ×${recruitMult}）`
    };
  }

  getUnitStrengthCap() {
    return this.getManpowerStatus().unitStrengthCap;
  }

  getMagicThreatStage(threatVal = this.state.magicThreat) {
    const eliminated = this.state.theaters?.sofiavia?.status === 'controlled';
    const val = eliminated ? 0 : num(threatVal, 0);
    if (val >= 85) {
      return {
        stage: 3,
        label: '臨界量產・全線恐慌',
        shortLabel: '臨界量產',
        tone: 'danger',
        eastSouthCombatPenalty: 0,
        allCombatPenalty: -20,
        misfireBonus: 0.20,
        stabilityDelta: -5,
        trustDelta: -3,
        strikeStrLoss: 16,
        strikeTroopLoss: 6,
        strikeStabLoss: 5,
        desc: '臨界量產（85~99%）：全線攻城 -20%、炸膛率 +20%、每季穩 -5 / 溫和商會 -3，並觸發折界坍縮試射（戰力 -16 / 兵 -6 萬 / 穩 -5）'
      };
    }
    if (val >= 65) {
      return {
        stage: 2,
        label: '折界二號・局部空間坍縮',
        shortLabel: '空間坍縮',
        tone: 'purple',
        eastSouthCombatPenalty: 0,
        allCombatPenalty: -12,
        misfireBonus: 0.12,
        stabilityDelta: 0,
        trustDelta: 0,
        strikeStrLoss: 10,
        strikeTroopLoss: 4,
        strikeStabLoss: 3,
        desc: '折界二號（65~84%）：全線攻城 -12%、炸膛率 +12%，每季觸發空間過壓試射（戰力 -10 / 兵 -4 萬 / 穩 -3）'
      };
    }
    if (val >= 40) {
      return {
        stage: 1,
        label: '折界一號・試射干擾',
        shortLabel: '試射干擾',
        tone: 'warn',
        eastSouthCombatPenalty: -6,
        allCombatPenalty: 0,
        misfireBonus: 0.06,
        stabilityDelta: 0,
        trustDelta: 0,
        strikeStrLoss: 0,
        strikeTroopLoss: 0,
        strikeStabLoss: 0,
        desc: '折界一號（40~64%）：東／南重鎮攻城 -6%、全線炸膛率 +6%（空間相位逆流干擾晶芯）'
      };
    }
    return {
      stage: 0,
      label: eliminated ? '已解除' : '理論研發',
      shortLabel: '',
      tone: 'neutral',
      eastSouthCombatPenalty: 0,
      allCombatPenalty: 0,
      misfireBonus: 0,
      stabilityDelta: 0,
      trustDelta: 0,
      strikeStrLoss: 0,
      strikeTroopLoss: 0,
      strikeStabLoss: 0,
      desc: eliminated ? '索菲維亞已陷落，四代威脅解除' : '理論研發（< 40%）：暫無實戰空間干擾'
    };
  }

  getStabilizerMisfireRate() {
    const s = this.state;
    const ind = this.normalizeIndustry();
    const magicBonus = this.getMagicThreatStage().misfireBonus;
    let baseRate = 0;
    if (!(s.flags.qcFixed && ind.ammo <= 60 && ind.civil >= 25)) {
      let rate = s.flags.qcFixed ? 0.04 : 0.18;
      if (ind.ammo > 60) {
        rate += (ind.ammo - 60) * 0.01;
      }
      if (ind.civil >= 25) {
        rate -= (ind.civil - 25) * 0.008;
      } else {
        rate += (25 - ind.civil) * 0.008;
      }
      if (s.doctrine === 'doc_technocrat') {
        rate *= 0.5;
      }
      baseRate = clamp(rate, 0, 0.65);
    }
    return Math.round(clamp((baseRate + magicBonus) * 100, 0, 85)) / 100;
  }

  getIndustryModifiers() {
    const s = this.state;
    const ind = this.normalizeIndustry();
    const ammoDelta = Math.round((ind.ammo - 50) * 0.25);
    const oilDelta = ind.equipment > 50 ? -Math.max(1, Math.round((ind.equipment - 50) * 0.25)) : 0;
    const stabilityDelta = ind.civil >= 30 ? 2 : ind.civil < 15 ? -3 : 0;
    const baseIndMult = ind.equipment >= 40
      ? 0.75
      : ind.equipment >= 30
        ? 0.9
        : ind.equipment < 15
          ? 1.15
          : 1.0;
    let projectCostMult = baseIndMult;
    if (s.doctrine === 'doc_technocrat') {
      projectCostMult = Math.max(0.60, Math.round((baseIndMult - 0.20) * 100) / 100);
    } else if (s.doctrine === 'doc_chamber') {
      projectCostMult = Math.round((baseIndMult + 0.10) * 100) / 100;
    }
    const equipmentCombatBonus = ind.equipment >= 40 ? 4 : 0;
    const civilRelief = ind.civil >= 35
      ? 0.08
      : ind.civil >= 30
        ? Math.min(0.06, (ind.civil - 25) * 0.002)
        : 0;
    const inflationRateDelta =
      (ind.ammo > 60 ? (ind.ammo - 60) * 0.002 : 0) -
      civilRelief +
      (ind.civil < 15 ? 0.03 : 0);
    const misfireRate = this.getStabilizerMisfireRate();
    return {
      industry: ind,
      ammoDelta,
      oilDelta,
      stabilityDelta,
      projectCostMult,
      discountPct: Math.round((1 - projectCostMult) * 100),
      equipmentCombatBonus,
      inflationRateDelta: Math.round(inflationRateDelta * 1000) / 1000,
      misfireRate
    };
  }

  getProjectEffectiveCost(projectId, levelIdx = null) {
    const p = PROJECT_BY_ID[projectId];
    if (!p) return { oil: 0, ammo: 0, stability: 0, discounted: false, surcharged: false, discountPct: 0, surchargePct: 0, inflationSurchargePct: 0, mult: 1 };
    const idx = levelIdx === null ? (this.state.projects[projectId] || 0) : levelIdx;
    const lv = p.levels[idx];
    if (!lv?.cost) return { oil: 0, ammo: 0, stability: 0, discounted: false, surcharged: false, discountPct: 0, surchargePct: 0, inflationSurchargePct: 0, mult: 1 };
    const mod = this.getIndustryModifiers();
    const infTier = this.getInflationTier();
    let mult = mod.projectCostMult;
    const oceanBranchPlanned =
      this.state.militaryBranch === 'branch_ocean_dreadnought' ||
      this.state.policyOrders.some((o) => o.kind === 'branch' && o.targetId === 'branch_ocean_dreadnought');
    if (projectId === 'dreadnought_fleet' && oceanBranchPlanned) {
      mult = Math.round(mult * 0.55 * 1000) / 1000;
    }
    if (infTier.effectiveProjectSurcharge > 0) {
      mult = Math.round(mult * (1 + infTier.effectiveProjectSurcharge) * 1000) / 1000;
    }
    const scale = (v) => (v > 0 ? Math.max(1, Math.round(v * mult)) : 0);
    const discountPct = Math.round((1 - mult) * 100);
    return {
      oil: scale(lv.cost.oil || 0),
      ammo: scale(lv.cost.ammo || 0),
      stability: lv.cost.stability || 0,
      rawOil: lv.cost.oil || 0,
      rawAmmo: lv.cost.ammo || 0,
      discounted: mult < 1,
      surcharged: mult > 1,
      discountPct,
      surchargePct: mult > 1 ? Math.round((mult - 1) * 100) : 0,
      inflationSurchargePct: Math.round(infTier.effectiveProjectSurcharge * 100),
      mult
    };
  }

  getBranchEffectiveCost(branchId) {
    const br = MILITARY_BRANCH_BY_ID[branchId];
    if (!br?.cost) return { oil: 0, ammo: 0, stability: 0, surcharged: false, surchargePct: 0, inflationSurchargePct: 0, mult: 1 };
    const infTier = this.getInflationTier();
    const mult = Math.round((1 + infTier.effectiveProjectSurcharge) * 1000) / 1000;
    const scale = (v) => (v > 0 ? Math.max(1, Math.round(v * mult)) : 0);
    return {
      oil: scale(br.cost.oil || 0),
      ammo: scale(br.cost.ammo || 0),
      stability: br.cost.stability || 0,
      rawOil: br.cost.oil || 0,
      rawAmmo: br.cost.ammo || 0,
      surcharged: mult > 1,
      surchargePct: mult > 1 ? Math.round((mult - 1) * 100) : 0,
      inflationSurchargePct: Math.round(infTier.effectiveProjectSurcharge * 100),
      mult
    };
  }

  getEffectiveLobbyDealCost(deal) {
    const base = deal?.cost || {};
    const extra = this.getInflationTier().lobbyExtraCost || 0;
    const out = {};
    for (const k of ['oil', 'grain', 'ammo', 'stability']) {
      if (base[k] > 0) {
        out[k] = base[k] + extra;
      }
    }
    return { cost: out, extra };
  }

  // ===== 二納市議會 160 席動態派系投票系統 =====
  normalizeParliamentSeats() {
    const p = this.state.parliament;
    if (!p || !p.seats) return {};
    const ids = FACTIONS_DATA.map((f) => f.id);
    for (const id of ids) {
      const n = Number(p.seats[id]);
      p.seats[id] = Number.isFinite(n) ? Math.max(0, Math.round(n)) : (FACTION_BY_ID[id]?.initialSeats || 0);
    }
    let total = ids.reduce((acc, id) => acc + p.seats[id], 0);
    if (total <= 0) {
      for (const f of FACTIONS_DATA) p.seats[f.id] = f.initialSeats;
      return { ...p.seats };
    }
    // 優先微調差額，保持非負整數且總和嚴格等於 160
    const adjustOrder = ['chamber', 'technocrat', 'youth', 'military'];
    let guard = 0;
    while (total !== PARLIAMENT_TOTAL_SEATS && guard < 400) {
      guard += 1;
      const diff = PARLIAMENT_TOTAL_SEATS - total;
      const sorted = [...adjustOrder].sort((a, b) =>
        diff > 0 ? p.seats[a] - p.seats[b] : p.seats[b] - p.seats[a]
      );
      const pick = diff > 0 ? sorted[0] : sorted.find((id) => p.seats[id] > 0);
      if (!pick) break;
      p.seats[pick] += diff > 0 ? 1 : -1;
      total += diff > 0 ? 1 : -1;
    }
    p.totalSeats = PARLIAMENT_TOTAL_SEATS;
    p.majority = PARLIAMENT_MAJORITY;
    return { ...p.seats };
  }

  shiftParliamentSeats(deltas = {}) {
    const p = this.state.parliament;
    if (!p || !p.seats || !deltas) return this.normalizeParliamentSeats();
    const ids = FACTIONS_DATA.map((f) => f.id);
    const positiveIds = new Set();
    const negativeIds = new Set();

    for (const id of ids) {
      const d = Number(deltas[id] || 0);
      if (!Number.isFinite(d) || d === 0) continue;
      if (d > 0) positiveIds.add(id);
      else negativeIds.add(id);
      p.seats[id] = Math.max(0, Math.round(num(p.seats[id], 0) + d));
    }

    // 補償因 floor(0) 或不對稱調整產生的差額，保證總席次嚴格守恆 160
    let total = ids.reduce((acc, id) => acc + p.seats[id], 0);
    let guard = 0;
    while (total !== PARLIAMENT_TOTAL_SEATS && guard < 400) {
      guard += 1;
      const diff = PARLIAMENT_TOTAL_SEATS - total;
      const pool = diff > 0
        ? ids.filter((id) => !negativeIds.has(id)).sort((a, b) => p.seats[b] - p.seats[a])
        : ids.filter((id) => !positiveIds.has(id) && p.seats[id] > 0).sort((a, b) => p.seats[b] - p.seats[a]);
      const fallbackPool = diff > 0
        ? ids.sort((a, b) => p.seats[b] - p.seats[a])
        : ids.filter((id) => p.seats[id] > 0).sort((a, b) => p.seats[b] - p.seats[a]);
      const target = pool[0] || fallbackPool[0];
      if (!target) break;
      p.seats[target] += diff > 0 ? 1 : -1;
      total += diff > 0 ? 1 : -1;
    }
    return this.normalizeParliamentSeats();
  }

  adjustFactionTrust(deltas = {}) {
    const p = this.state.parliament;
    if (!p || !p.trust || !deltas) return;
    for (const f of FACTIONS_DATA) {
      const d = Number(deltas[f.id] || 0);
      if (!Number.isFinite(d) || d === 0) continue;
      p.trust[f.id] = clamp(Math.round(num(p.trust[f.id], f.initialTrust) + d), 0, 100);
    }
  }

  syncActiveParliamentVote() {
    const card = this.getCurrentEvent();
    const p = this.state.parliament;
    if (!p) return null;
    if (card && card.isParliamentVote) {
      if (!p.activeVote || p.activeVote.cardId !== card.id) {
        p.activeVote = {
          cardId: card.id,
          selectedChoiceId: card.choices[0].id,
          dealsUsed: [],
          dealsByChoice: {}
        };
      }
      return p.activeVote;
    }
    p.activeVote = null;
    return null;
  }

  _canAffordCost(cost = {}) {
    const s = this.state;
    if ((cost.oil || 0) > s.oil) return false;
    if ((cost.grain || 0) > s.grain) return false;
    if ((cost.ammo || 0) > s.ammo) return false;
    if ((cost.stability || 0) > s.stability) return false;
    return true;
  }

  _applyDealsToBreakdown(factions, deals = []) {
    const byId = Object.fromEntries(factions.map((f) => [f.id, f]));
    let totalSwing = 0;
    for (const deal of deals) {
      let rem = deal.swingVotes;
      const order = [deal.factionId, ...(deal.fallbackFactions || [])];
      for (const fid of order) {
        if (rem <= 0) break;
        const entry = byId[fid];
        if (!entry) continue;
        const flipAbstain = Math.min(rem, entry.abstainSeats);
        if (flipAbstain > 0) {
          entry.abstainSeats -= flipAbstain;
          entry.forSeats += flipAbstain;
          rem -= flipAbstain;
          totalSwing += flipAbstain;
        }
        const flipAgainst = Math.min(rem, entry.againstSeats);
        if (flipAgainst > 0) {
          entry.againstSeats -= flipAgainst;
          entry.forSeats += flipAgainst;
          rem -= flipAgainst;
          totalSwing += flipAgainst;
          entry.lobbied = (entry.lobbied || 0) + flipAgainst;
        }
      }
    }
    return totalSwing;
  }

  computeParliamentForecast(card = this.getCurrentEvent(), choiceId = null) {
    if (!card || !card.isParliamentVote) return null;
    const s = this.state;
    const p = s.parliament;
    const cfg = PARLIAMENT_VOTE_CONFIGS[card.id];
    if (!cfg) return null;
    this.normalizeParliamentSeats();

    const activeVote = p.activeVote?.cardId === card.id ? p.activeVote : null;
    const chosenId = choiceId || activeVote?.selectedChoiceId || card.choices[0].id;
    const chosenObj = card.choices.find((c) => c.id === chosenId) || card.choices[0];
    const oppObj = card.choices.find((c) => c.id !== chosenObj.id) || card.choices[0];
    const supportMap = cfg.choiceSupport[chosenObj.id] || {};
    const misfireRate = this.getStabilizerMisfireRate();
    const fleetReady = (s.projects.dreadnought_fleet || 0) >= 2;
    const hasMisfireWarning = misfireRate >= 0.25 || (s.flags.misfireRecentTurns || 0) > 0;

    const factions = FACTIONS_DATA.map((f) => {
      const seats = p.seats[f.id] || 0;
      const trust = clamp(Math.round(num(p.trust[f.id], f.initialTrust)), 0, 100);
      const entryCfg = supportMap[f.id] || { base: 0.5, note: '' };
      let ratio = entryCfg.base;
      let stanceNote = entryCfg.note || '';

      // 動態局勢與正史連動修正
      if (card.id === 'ev_y2q4_blueline_truce') {
        if (f.id === 'chamber' && (s.inflation >= 250 || s.oil < 30 || s.grain < 30)) {
          ratio += chosenObj.id === 'sign_anxi_truce' ? 0.18 : -0.18;
          if (chosenObj.id === 'sign_anxi_truce') stanceNote = '通膨與油糧逼近警戒，商會傾力支持止損';
        }
        if (f.id === 'military' && (s.ammo < 35 || hasMisfireWarning)) {
          ratio += chosenObj.id === 'sign_anxi_truce' ? 0.30 : -0.30;
          if (chosenObj.id === 'sign_anxi_truce') stanceNote = '軍械吃緊／炸膛，哈根傾向暫時休整';
        }
      }

      if (card.id === 'ev_y6q1_imperial_bay_vote' && f.id === 'military') {
        if (!fleetReady || hasMisfireWarning) {
          if (chosenObj.id === 'prepare_fleet_support') {
            ratio = 0.12;
            stanceNote = !fleetReady
              ? '哈根倒戈：無畏艦隊未成，反對盲目遠征'
              : '哈根倒戈：穩定器炸膛率過高，反對跨海送死';
          } else {
            ratio = 0.88;
            stanceNote = !fleetReady
              ? '哈根力主否決：未建 2 階無畏艦不得跨海'
              : '哈根力主否決：先整頓穩定器再談遠征';
          }
        }
      }

      // 信任度微調（影響票數但不破壞基本立場）
      const trustMod = clamp((trust - 55) * 0.004, -0.14, 0.14);
      ratio = clamp(ratio + trustMod, 0.02, 1.0);

      let forSeats = Math.round(seats * ratio);
      let abstainSeats = 0;
      let againstSeats = seats - forSeats;

      // 重現正史「二月三日壓倒性贊成、1 票棄權」氛圍
      if (card.id === 'ev_y1q1_war_decree' && chosenObj.id === 'total_mob' && f.id === 'technocrat' && seats >= 4 && againstSeats >= 1) {
        abstainSeats = 1;
        againstSeats -= 1;
      }

      return {
        id: f.id,
        name: f.name,
        shortName: f.shortName,
        leader: f.leader,
        color: f.color,
        seats,
        trust,
        forSeats,
        againstSeats,
        abstainSeats,
        lobbied: 0,
        stanceNote
      };
    });

    // 套用本方案已簽訂之密室遊說
    const usedDealIdsForChoice = activeVote?.dealsByChoice?.[chosenObj.id] || [];
    const usedDealIdsAll = activeVote?.dealsUsed || [];
    const appliedDealObjs = usedDealIdsForChoice.map((id) => LOBBY_DEAL_BY_ID[id]).filter(Boolean);
    this._applyDealsToBreakdown(factions, appliedDealObjs);

    // 雙重保證每派與總和嚴格為 160
    const forSeats = factions.reduce((a, f) => a + f.forSeats, 0);
    const abstainSeats = factions.reduce((a, f) => a + f.abstainSeats, 0);
    const againstSeats = factions.reduce((a, f) => a + f.againstSeats, 0);

    const remainingDeals = Math.max(0, PARLIAMENT_MAX_DEALS - usedDealIdsAll.length);
    const deals = (cfg.deals || [])
      .map((did) => {
        const d = LOBBY_DEAL_BY_ID[did];
        if (!d) return null;
        const alreadyUsed = usedDealIdsAll.includes(did);
        const simFactions = factions.map((f) => ({ ...f }));
        const estGain = alreadyUsed ? 0 : this._applyDealsToBreakdown(simFactions, [d]);
        const effDeal = this.getEffectiveLobbyDealCost(d);
        const canAfford = this._canAffordCost(effDeal.cost);
        return {
          ...d,
          cost: effDeal.cost,
          extraInflationCost: effDeal.extra,
          alreadyUsed,
          estGain,
          canAfford,
          disabled: alreadyUsed || remainingDeals <= 0 || !canAfford
        };
      })
      .filter(Boolean);

    return {
      cardId: card.id,
      title: card.title,
      canonNote: cfg.canonNote || '',
      selectedChoiceId: chosenObj.id,
      selectedChoiceLabel: chosenObj.label,
      opposingChoiceId: oppObj.id,
      opposingChoiceLabel: oppObj.label,
      totalSeats: PARLIAMENT_TOTAL_SEATS,
      majority: PARLIAMENT_MAJORITY,
      forSeats,
      againstSeats,
      abstainSeats,
      willPass: forSeats >= PARLIAMENT_MAJORITY,
      margin: forSeats - PARLIAMENT_MAJORITY,
      factions,
      deals,
      dealsUsed: usedDealIdsAll.length,
      dealsMax: PARLIAMENT_MAX_DEALS,
      dealsRemaining: remainingDeals
    };
  }

  selectVoteChoice(choiceId) {
    const card = this.getCurrentEvent();
    if (!card || !card.isParliamentVote) return { ok: false, reason: '目前非議會表決法案。' };
    if (!card.choices.some((c) => c.id === choiceId)) return { ok: false, reason: '無效表決方案。' };
    this.syncActiveParliamentVote();
    this.state.parliament.activeVote.selectedChoiceId = choiceId;
    return { ok: true, forecast: this.computeParliamentForecast(card, choiceId) };
  }

  applyVoteLobbyDeal(dealId) {
    const card = this.getCurrentEvent();
    if (!card || !card.isParliamentVote) return { ok: false, reason: '目前無進行中之議會表決。' };
    const cfg = PARLIAMENT_VOTE_CONFIGS[card.id];
    const deal = LOBBY_DEAL_BY_ID[dealId];
    if (!cfg || !deal || !cfg.deals.includes(dealId)) {
      return { ok: false, reason: '此提案不適用該密室交易。' };
    }
    this.syncActiveParliamentVote();
    const av = this.state.parliament.activeVote;
    if (av.dealsUsed.length >= PARLIAMENT_MAX_DEALS) {
      return { ok: false, reason: `本案密室交易已達上限（${PARLIAMENT_MAX_DEALS} 次）。` };
    }
    if (av.dealsUsed.includes(dealId)) {
      return { ok: false, reason: '此籌碼交易已使用過。' };
    }
    const effDeal = this.getEffectiveLobbyDealCost(deal);
    if (!this._canAffordCost(effDeal.cost)) {
      return { ok: false, reason: '資源不足，無法兌現此政治籌碼。' };
    }

    const s = this.state;
    if (effDeal.cost.oil) s.oil -= effDeal.cost.oil;
    if (effDeal.cost.grain) s.grain -= effDeal.cost.grain;
    if (effDeal.cost.ammo) s.ammo -= effDeal.cost.ammo;
    if (effDeal.cost.stability) s.stability -= effDeal.cost.stability;
    if (deal.inflationMult) s.inflation = Math.round(s.inflation * deal.inflationMult);
    if (deal.trustDelta) this.adjustFactionTrust(deal.trustDelta);

    av.dealsUsed.push(dealId);
    if (!av.dealsByChoice[av.selectedChoiceId]) av.dealsByChoice[av.selectedChoiceId] = [];
    av.dealsByChoice[av.selectedChoiceId].push(dealId);
    this.sanitizeStateNumbers();

    const forecast = this.computeParliamentForecast(card, av.selectedChoiceId);
    this.addLog('遊說', `${card.title}：${deal.label}（預估贊成 ${forecast.forSeats}/160）`, 'event');
    return { ok: true, deal, forecast };
  }

  castParliamentVote() {
    const card = this.getCurrentEvent();
    if (!card || !card.isParliamentVote || this.state.ending) {
      return { ok: false, reason: '目前無待表決法案。' };
    }
    this.syncActiveParliamentVote();
    const s = this.state;
    const beforeSeats = { ...s.parliament.seats };
    const forecast = this.computeParliamentForecast(card, s.parliament.activeVote.selectedChoiceId);
    const sponsoredChoice = card.choices.find((c) => c.id === forecast.selectedChoiceId) || card.choices[0];
    const opposingChoice = card.choices.find((c) => c.id !== sponsoredChoice.id) || sponsoredChoice;

    const passed = forecast.forSeats >= PARLIAMENT_MAJORITY;
    const enactedChoice = passed ? sponsoredChoice : opposingChoice;

    enactedChoice.apply(s);
    if (enactedChoice.factionTrust) this.adjustFactionTrust(enactedChoice.factionTrust);
    if (enactedChoice.seatShift) this.shiftParliamentSeats(enactedChoice.seatShift);

    if (!passed) {
      // 無法湊滿 81 席：多數派強行改行反案並造成政治反彈
      s.stability -= 3;
      const hostiles = {};
      for (const f of forecast.factions) {
        if (f.againstSeats > f.forSeats) hostiles[f.id] = -4;
      }
      this.adjustFactionTrust(hostiles);
    }

    this.sanitizeStateNumbers();

    const seatDeltas = {};
    for (const f of FACTIONS_DATA) {
      const diff = (s.parliament.seats[f.id] || 0) - (beforeSeats[f.id] || 0);
      if (diff !== 0) seatDeltas[f.id] = diff;
    }

    const result = {
      cardId: card.id,
      title: card.title,
      turn: s.turn,
      turnLabel: formatTurnLabel(s.turn),
      passed,
      sponsoredChoiceId: sponsoredChoice.id,
      sponsoredChoiceLabel: sponsoredChoice.label,
      enactedChoiceId: enactedChoice.id,
      enactedChoiceLabel: enactedChoice.label,
      enactedEffectsHint: enactedChoice.effectsHint,
      forSeats: forecast.forSeats,
      againstSeats: forecast.againstSeats,
      abstainSeats: forecast.abstainSeats,
      totalSeats: PARLIAMENT_TOTAL_SEATS,
      majority: PARLIAMENT_MAJORITY,
      factions: forecast.factions,
      seatDeltas,
      dealsUsed: forecast.dealsUsed,
      commentary: passed
        ? `議會以 ${forecast.forSeats} 票贊成、${forecast.againstSeats} 票反對${forecast.abstainSeats ? `、${forecast.abstainSeats} 票棄權` : ''}通過總署擬定方案。`
        : `僅獲 ${forecast.forSeats} 票（差 ${PARLIAMENT_MAJORITY - forecast.forSeats} 席過半）。多數派在冷酷的掌聲中否決總署提案，強行通過「${enactedChoice.label}」（穩定 -3）。`
    };

    s.parliament.lastVoteResult = result;
    s.parliament.activeVote = null;
    this.addLog(
      passed ? '表決通過' : '表決否決',
      `${card.title}（${result.forSeats}:${result.againstSeats}${result.abstainSeats ? `:${result.abstainSeats}` : ''}）→「${enactedChoice.label}」`,
      passed ? 'win' : 'loss'
    );
    s.eventQueue.shift();

    if (s.pendingEnding) {
      this.triggerEnding(s.pendingEnding);
      return { ok: true, result, ending: s.ending };
    }
    this.checkEndings(false);
    this.syncActiveParliamentVote();
    return { ok: true, result, ending: s.ending };
  }

  dismissVoteResult() {
    if (this.state.parliament) {
      this.state.parliament.lastVoteResult = null;
    }
  }

  addLog(tag, text, tone = 'info') {
    this.state.logs.unshift({
      turn: this.state.turn,
      tag,
      tone,
      text
    });
    if (this.state.logs.length > 60) {
      this.state.logs.length = 60;
    }
  }

  // BFS 判定 19 戰區與雙子星本土的補給連通性
  recomputeSupply() {
    const { theaters } = this.state;
    const connected = new Set(HOME_ANCHOR_IDS);
    const queue = [...HOME_ANCHOR_IDS];
    if ((this.state.projects.air_brigade || 0) >= 1) {
      for (const airId of ['alvia', 'sefir', 'valen_virot']) {
        if (theaters[airId]?.status === 'controlled' && !connected.has(airId)) {
          connected.add(airId);
          queue.push(airId);
        }
      }
    }
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const nb of THEATER_ADJACENCY[cur] || []) {
        if (connected.has(nb)) continue;
        if (theaters[nb]?.status === 'controlled') {
          connected.add(nb);
          queue.push(nb);
        }
      }
    }

    for (const def of THEATERS_DATA) {
      const th = theaters[def.id];
      if (!th) continue;
      if (th.status === 'controlled') {
        th.unsupplied = !connected.has(def.id);
      } else {
        const adjConnected = (THEATER_ADJACENCY[def.id] || []).some((nb) => connected.has(nb));
        const airSupplied =
          (this.state.projects.air_brigade || 0) >= 1 &&
          (def.id === 'alvia' || def.id === 'sefir' || def.id === 'valen_virot');
        th.unsupplied = !adjConnected && !airSupplied;
      }
    }
  }

  isTheaterReachable(theaterId) {
    const def = THEATER_BY_ID[theaterId];
    const th = this.state.theaters[theaterId];
    if (!def || !th || th.status === 'controlled') return false;
    if ((THEATER_ADJACENCY[theaterId] || []).some((nb) => this.isFriendlyLocation(nb))) {
      return true;
    }
    if (def.altPrereqProject && (this.state.projects[def.altPrereqProject] || 0) >= 1) {
      return true;
    }
    return false;
  }

  // 不限跳數完整 BFS：沿己方控制戰區與本土錨點取得連通己方節點
  _getConnectedFriendly(startLoc) {
    const seeds = startLoc && this.isFriendlyLocation(startLoc) ? [startLoc] : [...HOME_ANCHOR_IDS];
    const visited = new Set(seeds);
    const queue = [...seeds];
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const nb of THEATER_ADJACENCY[cur] || []) {
        if (visited.has(nb)) continue;
        if (!this.isFriendlyLocation(nb)) continue;
        visited.add(nb);
        queue.push(nb);
      }
    }
    return [...visited];
  }

  getAllFriendlyLocations() {
    const out = [...HOME_ANCHOR_IDS];
    for (const def of THEATERS_DATA) {
      if (this.isFriendlyLocation(def.id)) out.push(def.id);
    }
    return out;
  }

  getUnreachableReason(theaterId, unitId = null) {
    if (HOME_ANCHORS[theaterId]) {
      return '該節點與目前軍團駐地尚未透過己方控制網連通。';
    }
    const def = THEATER_BY_ID[theaterId];
    const th = this.state.theaters[theaterId];
    if (!def || !th) return '無效戰區。';
    if (th.status === 'controlled') {
      return '該節點與目前軍團駐地尚未透過己方控制網連通。';
    }
    if (
      theaterId === 'osviren' &&
      this.state.theaters.kalmo?.status === 'controlled' &&
      unitId === 'spec_victor'
    ) {
      if (this.state.militaryBranch !== 'branch_ocean_dreadnought') {
        return '維克多空運旅須先完工【遠洋破霧艦隊】分支（且至少 1 階無畏艦）方能跨海空降帝都灣；否則請改派陸軍集團軍或盧卡斯裝甲團';
      }
      if ((this.state.projects.dreadnought_fleet || 0) < 1) {
        return '已鎖定【遠洋破霧艦隊】分支，尚須完工至少 1 階「遠洋無畏艦與掃雷艦隊」方能派維克多空運旅跨海空降帝都灣。';
      }
    }
    const adj = THEATER_ADJACENCY[theaterId] || [];
    const neededNames = adj
      .filter((id) => !HOME_ANCHORS[id] && this.state.theaters[id]?.status !== 'controlled')
      .map((id) => this.getLocationName(id));
    if (def.isNaval) {
      return `尚須先奪取【${neededNames.join(' 或 ') || '卡爾莫'}】打通跨海遠征航道。`;
    }
    if (unitId === 'spec_victor') {
      return `超出維克多空運旅 ${AIRBORNE_RANGE_KM} km 作戰半徑，尚須先奪取【${neededNames.join(' 或 ')}】建立前進機場走廊。`;
    }
    return `尚須先奪取【${neededNames.join(' 或 ')}】打通進軍通道（或派維克多空運旅跨線突擊）。`;
  }

  // 取得指定軍團本季可觸達目標（區分己方駐防整補 / 敵方攻堅 / 僅供破襲）
  getReachableTargetsForUnit(unitId) {
    const unit = this.state.units[unitId];
    if (!unit || !unit.unlocked || unit.strength <= 0) {
      return { friendly: [], enemy: [], sabotageOnly: [] };
    }

    const allFriendly = this.getAllFriendlyLocations();
    const enemyTheaters = THEATERS_DATA.filter((d) => this.state.theaters[d.id]?.status !== 'controlled');

    if (unitId === 'spec_lucas') {
      // 盧卡斯裝甲團：無視距離沿控制網／鐵路馳援並發動閃擊
      const enemy = enemyTheaters
        .filter((d) => this.isTheaterReachable(d.id))
        .map((d) => d.id);
      return { friendly: allFriendly, enemy, sabotageOnly: [] };
    }

    if (unitId === 'spec_victor') {
      // 維克多空運魔導旅：無視地形跨 600 km 空降（含前進機場走廊與南翼空襲走廊）
      const connectedSet = new Set(this._getConnectedFriendly(unit.location));
      const friendly = allFriendly.filter(
        (loc) => loc === unit.location || connectedSet.has(loc) || this.getDistanceKm(unit.location, loc) <= AIRBORNE_RANGE_KM
      );
      const enemySet = new Set();
      const sabotageSet = new Set();
      for (const d of enemyTheaters) {
        if (d.isNaval) {
          if (
            d.id === 'osviren' &&
            this.state.militaryBranch === 'branch_ocean_dreadnought' &&
            this.state.theaters.kalmo?.status === 'controlled' &&
            (this.state.projects.dreadnought_fleet || 0) >= 1
          ) {
            enemySet.add(d.id);
          }
          continue;
        }
        const dist = this.getDistanceKm(unit.location, d.id);
        const nearForwardAirfield = allFriendly.some((fLoc) => this.getDistanceKm(fLoc, d.id) <= AIRBORNE_RANGE_KM);
        const airCorridor =
          d.id === 'alvia' ||
          d.id === 'sefir' ||
          d.id === 'valen_virot' ||
          (d.id === 'sewan_south' && (
            this.state.theaters.sofiavia?.status === 'controlled' ||
            this.state.theaters.heiquan?.status === 'controlled' ||
            this.state.theaters.alvia?.status === 'controlled' ||
            this.state.theaters.alka?.status === 'controlled'
          ));
        if (dist <= AIRBORNE_RANGE_KM || nearForwardAirfield || airCorridor || this.isTheaterReachable(d.id)) {
          enemySet.add(d.id);
        } else if (THEATER_RAIL_MAP[d.id] && dist <= AIRBORNE_RANGE_KM * 1.25) {
          sabotageSet.add(d.id);
        }
      }
      return { friendly, enemy: [...enemySet], sabotageOnly: [...sabotageSet] };
    }

    // 常規集團軍與阿諾德工兵營：沿己方控制網與本土錨點無跳數連通調防，並可攻打所有與己方連通區接壤的敵方戰區
    const friendly = this._getConnectedFriendly(unit.location);
    const connectedSet = new Set(friendly);
    const enemySet = new Set();
    for (const d of enemyTheaters) {
      if ((THEATER_ADJACENCY[d.id] || []).some((nb) => connectedSet.has(nb))) {
        enemySet.add(d.id);
      }
    }

    if (unitId === 'spec_arnold') {
      const sabotageSet = new Set();
      for (const d of enemyTheaters) {
        if (enemySet.has(d.id) || d.isNaval || !THEATER_RAIL_MAP[d.id]) continue;
        const nearEnemyFront = (THEATER_ADJACENCY[d.id] || []).some((nb) => enemySet.has(nb));
        if (nearEnemyFront) sabotageSet.add(d.id);
      }
      return { friendly, enemy: [...enemySet], sabotageOnly: [...sabotageSet] };
    }

    return { friendly, enemy: [...enemySet], sabotageOnly: [] };
  }

  getActiveSabotageEffectsForTheater(theaterId, includePlanned = true) {
    const list = [];
    for (const sab of Object.values(this.state.railSabotage)) {
      if (sab.turnsLeft > 0 && sab.connectedTheaters?.includes(theaterId)) {
        list.push({ ...sab, planned: false });
      }
    }
    if (includePlanned) {
      for (const order of Object.values(this.state.unitOrders)) {
        if (order.action !== 'sabotage') continue;
        const rail = THEATER_RAIL_MAP[order.targetId];
        if (!rail || !rail.connectedTheaters?.includes(theaterId)) continue;
        if (!list.some((x) => x.segmentKey === rail.segmentKey)) {
          list.push({
            segmentKey: rail.segmentKey,
            label: rail.label,
            coords: rail.coords,
            strong: order.unitId === 'spec_arnold',
            planned: true
          });
        }
      }
    }
    return list;
  }

  isTheaterCutOffBySabotage(theaterId, includePlanned = true) {
    return this.getActiveSabotageEffectsForTheater(theaterId, includePlanned).length > 0;
  }

  // 確定性生成每季 1~3 筆敵軍意圖預告
  generateEnemyIntents() {
    const s = this.state;
    const controlledMask = THEATERS_DATA.map((d) => (s.theaters[d.id]?.status === 'controlled' ? '1' : '0')).join('');
    const rng = mulberry32(hashSeed(`intent-v3.5:${s.turn}:${s.difficulty}:${controlledMask}`));
    const diff = this.getDifficultyMeta();
    const maxIntents = s.difficulty === 'inferno' ? 4 : 3;
    const intents = [];

    const mkId = (code) => `int_t${s.turn}_${code}`;

    // 1. 染柒帝國西線反撲（卡爾莫未失前頻繁觸發；失守後若奧斯維倫還在則艦砲砲擊卡爾莫）
    if (s.theaters.kalmo?.status !== 'controlled') {
      const targetId = s.theaters.dreva?.status === 'controlled' ? 'dreva' : 'yindong_west';
      const sourceId = s.theaters.dreva?.status !== 'controlled' ? 'dreva' : 'kalmo';
      const scale = s.projects.trench_fort >= 1 ? 0.5 : 1.0;
      const westChance = s.turn === 1 ? 1.0 : clamp(0.72 * diff.aiIntensity, 0.4, 0.95);
      if (rng() < westChance) {
        intents.push({
          id: mkId('empire_west'),
          kind: 'empire_west_raid',
          faction: '染柒帝國',
          label: targetId === 'dreva' ? '帝國裝甲列車反撲' : '帝國西線砲擊突破',
          sourceId,
          sourceCoords: this.getLocationCoords(sourceId),
          targetId,
          targetCoords: this.getLocationCoords(targetId),
          railSegmentKey: 'rail-west-dreva:west-eastcont',
          damage: {
            ammo: Math.max(2, Math.round(5 * scale * diff.aiIntensity)),
            oil: Math.max(0, Math.round(1 * scale)),
            stability: Math.max(2, Math.round(4 * scale * diff.aiIntensity)),
            troops: Math.max(1, Math.round(4 * scale * diff.aiIntensity)),
            magicThreat: 0
          }
        });
      }
    } else if (s.theaters.osviren?.status !== 'controlled' && rng() < 0.65 * diff.aiIntensity) {
      intents.push({
        id: mkId('empire_shell'),
        kind: 'empire_kalmo_shell',
        faction: '染柒帝國海軍',
        label: '帝國艦隊砲擊卡爾莫',
        sourceId: 'osviren',
        sourceCoords: this.getLocationCoords('osviren'),
        targetId: 'kalmo',
        targetCoords: this.getLocationCoords('kalmo'),
        railSegmentKey: null,
        damage: {
          ammo: Math.max(2, Math.round(4 * diff.aiIntensity)),
          oil: Math.max(1, Math.round(2 * diff.aiIntensity)),
          stability: Math.max(2, Math.round(4 * diff.aiIntensity)),
          troops: Math.max(1, Math.round(3 * diff.aiIntensity)),
          magicThreat: 0
        }
      });
    }

    // 2. 農帕索倫疾族／高原鐵路西援與反撲（攻陷 alka 或 sarato 後立刻切斷失效）
    const nongpaTrigger =
      s.theaters.sofiavia?.status !== 'controlled' &&
      s.theaters.alka?.status !== 'controlled' &&
      s.theaters.sarato?.status !== 'controlled' &&
      (s.turn >= 3 || s.flags.nongpaActive || s.theaters.heiquan?.status === 'controlled' || s.theaters.rilef_east?.status === 'controlled');
    if (nongpaTrigger && intents.length < maxIntents) {
      const targetCand = ['heiquan', 'rilef_east', 'oslaiwen'].find(
        (id) => s.theaters[id]?.status === 'controlled'
      );
      const targetId = targetCand || 'sofiavia';
      const isReinforce = targetId === 'sofiavia';
      intents.push({
        id: mkId('nongpa_plateau'),
        kind: 'nongpa_plateau_push',
        faction: '農帕帝國・索倫疾族',
        label: isReinforce ? '高原鐵路西援索菲維亞' : `高原鐵路反撲${this.getLocationName(targetId)}`,
        sourceId: 'alka',
        sourceCoords: this.getLocationCoords('alka'),
        targetId,
        targetCoords: this.getLocationCoords(targetId),
        railSegmentKey: 'rail-eastern-plateau:plateau-main',
        isReinforce,
        damage: isReinforce
          ? { ammo: 0, oil: 0, stability: 2, troops: 0, magicThreat: Math.round(3 * diff.aiIntensity) }
          : {
              ammo: Math.max(2, Math.round(4 * diff.aiIntensity)),
              oil: targetId === 'heiquan' ? Math.max(2, Math.round(5 * diff.aiIntensity)) : 1,
              stability: Math.max(2, Math.round(3 * diff.aiIntensity)),
              troops: Math.max(1, Math.round(3 * diff.aiIntensity)),
              magicThreat: 0
            }
      });
    }

    // 2b. 農帕白石宮東線反擊（我方攻佔任一東線新戰區且 sarato 未失時）
    const eastPushHeld = ['klaiped', 'alka', 'valen_virot', 'malvi', 'kals'].filter(
      (id) => s.theaters[id]?.status === 'controlled'
    );
    if (s.theaters.sarato?.status !== 'controlled' && eastPushHeld.length > 0 && intents.length < maxIntents) {
      const eastEnemyPriority = ['sarato', 'klaiped', 'alka', 'kals', 'valen_virot', 'malvi'];
      let pickedPair = null;
      for (const tid of eastPushHeld) {
        const adjEnemy = eastEnemyPriority.find(
          (eid) => s.theaters[eid]?.status !== 'controlled' && (THEATER_ADJACENCY[tid] || []).includes(eid)
        );
        if (adjEnemy) {
          pickedPair = { targetId: tid, sourceId: adjEnemy };
          break;
        }
      }
      if (pickedPair && !intents.some((x) => x.targetId === pickedPair.targetId && x.sourceId === pickedPair.sourceId)) {
        const isSaratoSrc = pickedPair.sourceId === 'sarato';
        intents.push({
          id: mkId('nongpa_east_counter'),
          kind: 'nongpa_east_counter',
          faction: isSaratoSrc ? '農帕白石宮近衛軍' : '東方聯軍反擊縱隊',
          label: `${isSaratoSrc ? '白石宮' : this.getLocationName(pickedPair.sourceId)}反撲${this.getLocationName(pickedPair.targetId)}`,
          sourceId: pickedPair.sourceId,
          sourceCoords: this.getLocationCoords(pickedPair.sourceId),
          targetId: pickedPair.targetId,
          targetCoords: this.getLocationCoords(pickedPair.targetId),
          railSegmentKey: THEATER_RAIL_MAP[pickedPair.sourceId]?.segmentKey || 'rail-eastern-plateau:plateau-main',
          damage: {
            ammo: Math.max(2, Math.round((isSaratoSrc ? 5 : 4) * diff.aiIntensity)),
            oil: Math.max(1, Math.round((isSaratoSrc ? 3 : 2) * diff.aiIntensity)),
            stability: Math.max(2, Math.round((isSaratoSrc ? 4 : 3) * diff.aiIntensity)),
            troops: Math.max(1, Math.round((isSaratoSrc ? 3 : 2) * diff.aiIntensity)),
            magicThreat: 0
          }
        });
      }
    }

    // 3. 希洛蒂納翼衛夜襲白水界河鐵路（塞菲爾尚未失守）
    if (
      s.theaters.sefir?.status !== 'controlled' &&
      s.turn >= 2 &&
      intents.length < maxIntents &&
      rng() < (s.turn <= 4 ? 0.68 : 0.48) * diff.aiIntensity
    ) {
      const targetId = s.theaters.oslaiwen?.status === 'controlled' ? 'oslaiwen' : 'HOME_EAST';
      intents.push({
        id: mkId('hilotina_wing'),
        kind: 'hilotina_wing_raid',
        faction: '希洛蒂納皇家翼衛',
        label: '翼衛夜襲白水界河鐵路',
        sourceId: s.theaters.alvia?.status !== 'controlled' ? 'alvia' : 'sefir',
        sourceCoords: this.getLocationCoords(s.theaters.alvia?.status !== 'controlled' ? 'alvia' : 'sefir'),
        targetId,
        targetCoords: this.getLocationCoords(targetId),
        railSegmentKey: 'wing-canyon-depot',
        damage: {
          ammo: Math.max(3, Math.round(6 * diff.aiIntensity)),
          oil: 1,
          stability: Math.max(1, Math.round(2 * diff.aiIntensity)),
          troops: 1,
          magicThreat: 0
        }
      });
    }

    // 4. 西俄霜族雪地游擊（攻陷 vyat 後永久解除）
    if (
      intents.length < maxIntents &&
      s.theaters.west_russ?.status === 'controlled' &&
      s.theaters.vyat?.status !== 'controlled' &&
      rng() < 0.72
    ) {
      intents.push({
        id: mkId('russ_partisan'),
        kind: 'russ_partisan',
        faction: '西俄霜族游擊隊',
        label: '雪地游擊襲擊煤田鐵路',
        sourceId: 'vyat',
        sourceCoords: this.getLocationCoords('vyat'),
        targetId: 'west_russ',
        targetCoords: this.getLocationCoords('west_russ'),
        railSegmentKey: 'rail-east-main:east-coal-branch',
        damage: {
          ammo: Math.max(2, Math.round(3 * diff.aiIntensity)),
          oil: Math.max(1, Math.round(2 * diff.aiIntensity)),
          stability: Math.max(2, Math.round(3 * diff.aiIntensity)),
          troops: Math.max(1, Math.round(2 * diff.aiIntensity)),
          magicThreat: 0
        }
      });
    }

    // 4b. 尚旺脫／東南走廊反撲塞萬（valen_virot 或 malvi 未失時）
    if (
      intents.length < maxIntents &&
      s.theaters.sewan_south?.status === 'controlled' &&
      (s.theaters.valen_virot?.status !== 'controlled' || s.theaters.malvi?.status !== 'controlled') &&
      rng() < 0.72
    ) {
      const southSrc = s.theaters.valen_virot?.status !== 'controlled' ? 'valen_virot' : 'malvi';
      intents.push({
        id: mkId('sewan_counter'),
        kind: 'frontier_partisan_raid',
        faction: southSrc === 'valen_virot' ? '花加—胡澎南翼支隊' : '然安外海反擊群',
        label: '東南反撲塞萬樞紐',
        sourceId: southSrc,
        sourceCoords: this.getLocationCoords(southSrc),
        targetId: 'sewan_south',
        targetCoords: this.getLocationCoords('sewan_south'),
        railSegmentKey: 'rail-eastern-plateau:plateau-sewan',
        damage: {
          ammo: Math.max(2, Math.round(3 * diff.aiIntensity)),
          oil: Math.max(1, Math.round(2 * diff.aiIntensity)),
          stability: Math.max(2, Math.round(3 * diff.aiIntensity)),
          troops: Math.max(1, Math.round(2 * diff.aiIntensity)),
          magicThreat: 0
        }
      });
    }

    // 確保在尚有敵方戰區未控時至少 1 筆可預告威脅（全控 19 城後則無幽靈反撲）
    if (intents.length === 0) {
      const controlledIds = THEATERS_DATA.filter((d) => s.theaters[d.id]?.status === 'controlled').map((d) => d.id);
      for (const cid of controlledIds) {
        const srcId = (THEATER_ADJACENCY[cid] || []).find(
          (nb) => !HOME_ANCHORS[nb] && s.theaters[nb]?.status !== 'controlled'
        );
        if (!srcId) continue;
        intents.push({
          id: mkId('fallback_raid'),
          kind: THEATER_BY_ID[srcId]?.nationId === 'empire' ? 'empire_west_raid' : 'frontier_partisan_raid',
          faction: '敵方殘餘守備支隊',
          label: `擾襲${this.getLocationName(cid)}防線`,
          sourceId: srcId,
          sourceCoords: this.getLocationCoords(srcId),
          targetId: cid,
          targetCoords: this.getLocationCoords(cid),
          railSegmentKey: THEATER_RAIL_MAP[srcId]?.segmentKey || THEATER_RAIL_MAP[cid]?.segmentKey || null,
          damage: { ammo: 3, oil: cid === 'heiquan' ? 3 : 0, stability: 2, troops: 1, magicThreat: 0 }
        });
        break;
      }
    }

    // 第 15 國「艾達旦聯邦北洋艦隊壓迫」（僅煉獄模式，置於既有 1~4b 之後以保持 standard/iron RNG 順序 100% 不變）
    if (
      s.difficulty === 'inferno' &&
      s.theaters.osviren?.status !== 'controlled' &&
      (s.projects.dreadnought_fleet || 0) < 2 &&
      rng() < (diff.federationRaidChance ?? 0.72)
    ) {
      const targetId = s.theaters.oslaiwen?.status === 'controlled' ? 'oslaiwen' : 'HOME_EAST';
      const fleetLv = s.projects.dreadnought_fleet || 0;
      const fleetScale = fleetLv >= 1 ? 0.5 : 1.0;
      const baseDmg = diff.federationRaidDamage || { oil: 3, grain: 3, stability: 2 };
      const scalePos = (v) => (v > 0 ? Math.max(1, Math.round(v * fleetScale)) : 0);
      intents.unshift({
        id: mkId('federation_north'),
        kind: 'federation_north_raid',
        faction: '艾達旦聯邦北洋艦隊',
        label: '北洋破霧艦隊砲擊封鎖',
        sourceId: null,
        sourceCoords: { x: 465, y: 210 },
        targetId,
        targetCoords: this.getLocationCoords(targetId),
        railSegmentKey: null,
        isBlockade: true,
        halvedByFleet: fleetLv >= 1,
        damage: {
          ammo: 0,
          oil: scalePos(baseDmg.oil || 0),
          grain: scalePos(baseDmg.grain || 0),
          stability: scalePos(baseDmg.stability || 0),
          troops: 0,
          magicThreat: 0
        }
      });
    }

    s.enemyIntents = intents.slice(0, maxIntents);
    return s.enemyIntents;
  }

  // 即時判定單條敵軍意圖是否被現存破襲、排程破襲、駐防攔截或圍城壓制
  evaluateIntentCounter(intent, { includePlanned = true } = {}) {
    const s = this.state;
    const orders = includePlanned ? Object.values(s.unitOrders) : [];

    // 0. 艾達旦聯邦北洋艦隊封鎖：建滿 2 階無畏艦或攻陷奧斯維倫即徹底解除
    if (intent.kind === 'federation_north_raid') {
      const fleetLv = s.projects.dreadnought_fleet || 0;
      const fleetCompleting =
        includePlanned &&
        fleetLv === 1 &&
        s.policyOrders.some((o) => o.kind === 'project' && o.targetId === 'dreadnought_fleet');
      if (s.theaters.osviren?.status === 'controlled' || fleetLv >= 2 || fleetCompleting) {
        return {
          countered: true,
          mode: 'sabotaged',
          statusLabel: '無畏艦破封',
          byUnitId: null,
          planned: fleetLv < 2,
          reason: '2 階遠洋無畏艦隊破除北洋封鎖'
        };
      }
    }

    // 1. 鐵路破襲切斷（現存或本季排程）
    if (intent.railSegmentKey) {
      const activeSab = s.railSabotage[intent.railSegmentKey];
      if (activeSab && activeSab.turnsLeft > 0) {
        return {
          countered: true,
          mode: 'sabotaged',
          statusLabel: '斷援失效',
          byUnitId: null,
          planned: false,
          reason: `鐵路「${activeSab.label}」斷裂中`
        };
      }
      if (includePlanned) {
        const sabOrder = orders.find((o) => {
          if (o.action !== 'sabotage') return false;
          const r = THEATER_RAIL_MAP[o.targetId];
          return r && r.segmentKey === intent.railSegmentKey;
        });
        if (sabOrder) {
          const uDef = UNIT_BY_ID[sabOrder.unitId];
          return {
            countered: true,
            mode: 'sabotaged',
            statusLabel: '斷援失效',
            byUnitId: sabOrder.unitId,
            planned: true,
            reason: `${uDef?.shortName || ''} 預定炸橋切斷`
          };
        }
      }
    }

    // 2. 駐防攔截
    const defOrder = orders.find((o) => o.action === 'defend' && o.targetId === intent.targetId);
    if (defOrder) {
      const uDef = UNIT_BY_ID[defOrder.unitId];
      return {
        countered: true,
        mode: 'intercepted',
        statusLabel: '已攔截',
        byUnitId: defOrder.unitId,
        planned: true,
        reason: `${uDef?.shortName || ''} 駐防攔截`
      };
    }

    // 3. 圍城封鎖壓制（對敵軍來源戰區或西援目標執行 siege）
    const siegeOrder = orders.find(
      (o) => o.action === 'siege' && (o.targetId === intent.sourceId || o.targetId === intent.targetId)
    );
    if (siegeOrder) {
      const uDef = UNIT_BY_ID[siegeOrder.unitId];
      return {
        countered: false,
        suppressed: true,
        mode: 'suppressed',
        statusLabel: '圍城壓制 -55%',
        byUnitId: siegeOrder.unitId,
        planned: true,
        reason: `${uDef?.shortName || ''} 封鎖壓制反撲`
      };
    }

    return {
      countered: false,
      suppressed: false,
      mode: 'active',
      statusLabel: '未反制',
      byUnitId: null,
      planned: false,
      reason: ''
    };
  }

  getVisualEnemyIntents({ includePlanned = true } = {}) {
    return this.state.enemyIntents.map((intent) => ({
      ...intent,
      ...this.evaluateIntentCounter(intent, { includePlanned })
    }));
  }

  // 計算當季預期收支（供頂部儀表顯示淨變化預覽，已納入 v3.9 四大物理死線、殷東產能與麵包配給）
  computeQuarterlyIncome() {
    const s = this.state;
    const diff = this.getDifficultyMeta();
    const strikeThresh = this.getStrikeThreshold();
    const strikePenalty = s.stability < strikeThresh ? 0.65 : 1.0;
    const grainStatus = this.getGrainStatus();
    const inflationTier = this.getInflationTier();
    const manpowerStatus = this.getManpowerStatus();
    const magicStage = this.getMagicThreatStage();
    const prodEfficiency = Math.max(
      0.45,
      Math.round(strikePenalty * inflationTier.productionMult * 1000) / 1000
    );
    const indMod = this.getIndustryModifiers();
    const ration = this.getBreadRationMeta();

    const controlledCount = THEATERS_DATA.filter((d) => s.theaters[d.id]?.status === 'controlled').length;
    const armyGrainDrain = Math.floor(s.troops / 30);
    const rawOccDrain = controlledCount > 5 ? Math.floor((controlledCount - 5) / 3) : 0;
    const occGrainDrain = (s.projects.nitrogen_proj >= 2 && s.flags.nitrogenFertilizerSplit)
      ? Math.round(rawOccDrain * 0.5 * 10) / 10
      : rawOccDrain;

    let oil = -5 + diff.drainOffset + indMod.oilDelta;
    let grain = -7 + ration.grainDelta - armyGrainDrain - occGrainDrain;
    let ammo = -8 + (indMod.ammoDelta > 0 ? indMod.ammoDelta * prodEfficiency : indMod.ammoDelta);
    let stability =
      indMod.stabilityDelta +
      ration.stabilityDelta +
      inflationTier.stabilityDelta +
      manpowerStatus.stabilityDelta +
      magicStage.stabilityDelta;
    let docInfDelta = 0;

    if (s.doctrine === 'doc_technocrat') {
      docInfDelta = -0.04;
    } else if (s.doctrine === 'doc_youth') {
      stability -= 2;
      docInfDelta = 0.06;
    } else if (s.doctrine === 'doc_military') {
      ammo -= 2;
    } else if (s.doctrine === 'doc_chamber') {
      docInfDelta = -0.05;
    }

    if (s.flags.overextendedSouth) oil -= 2;
    if (s.flags.nitrogenDepleted && s.projects.nitrogen_proj < 2) ammo -= 6;
    if (s.flags.bonusGrainPerTurn) grain += s.flags.bonusGrainPerTurn;

    for (const def of THEATERS_DATA) {
      const th = s.theaters[def.id];
      if (th?.status !== 'controlled') continue;
      const mult = (th.unsupplied ? 0.5 : 1.0) * prodEfficiency;
      if (def.yields.oil) oil += def.yields.oil * mult;
      if (def.yields.grain) grain += def.yields.grain * mult;
      if (def.yields.ammo) ammo += def.yields.ammo * mult;
      if (def.yields.stability) stability += def.yields.stability;
    }

    if (s.projects.nitrogen_proj === 1) {
      ammo += Math.round(4 * prodEfficiency);
    } else if (s.projects.nitrogen_proj >= 2) {
      if (s.flags.nitrogenFertilizerSplit) {
        ammo += Math.round(10 * prodEfficiency);
        grain += Math.round(6 * prodEfficiency * 10) / 10;
        stability += 3;
      } else {
        ammo += Math.round(14 * prodEfficiency);
      }
    }

    if (s.projects.blackstone_mine >= 1) {
      ammo += Math.round(6 * prodEfficiency);
      stability += 2;
    }

    if (s.oil <= 0) stability -= 5;
    if (s.grain <= 0) stability -= 10;

    let magic = 0;
    if (s.theaters.sofiavia?.status !== 'controlled') {
      const baseMagic = (s.turn <= 8 ? 4.2 : 5.4) * (s.doctrine === 'doc_chamber' ? 1.1 : 1.0);
      magic = baseMagic * diff.magicRateMult;
      if (
        s.flags.nongpaActive &&
        s.theaters.alka?.status !== 'controlled' &&
        s.theaters.sarato?.status !== 'controlled'
      ) {
        magic += s.flags.nongpaBoost ? 2.0 : 1.5;
      }
      if (s.theaters.alvia?.status === 'controlled') magic -= 1.5;
      if (s.theaters.sefir?.status === 'controlled') magic -= 1.0;
      if (s.theaters.sofiavia?.siegeLayer >= 1) magic -= 1.5;
      magic = Math.max(0.5, magic);
      if (s.theaters.klaiped?.status === 'controlled') {
        magic = Math.max(0.25, magic * 0.5);
      }
    }

    const baseRecruit = s.stability >= strikeThresh && s.grain > 5 ? 6 : 2;
    const rawRecruit = baseRecruit + ration.recruitDelta + (s.doctrine === 'doc_youth' ? 5 : 0);
    const recruit = Math.max(1, Math.round(rawRecruit * manpowerStatus.recruitMult));
    const inflationMult = Math.max(
      1.02,
      Math.round((1.14 + (s.oil < 15 ? 0.08 : 0) + (s.grain < 15 ? 0.08 : 0) + indMod.inflationRateDelta + docInfDelta) * 1000) / 1000
    );

    return {
      oil: Math.round(oil * 10) / 10,
      grain: Math.round(grain * 10) / 10,
      ammo: Math.round(ammo * 10) / 10,
      stability: Math.round(stability * 10) / 10,
      magicThreat: Math.round(magic * 10) / 10,
      recruit,
      armyGrainDrain,
      occGrainDrain,
      prodEfficiency,
      grainStatus,
      inflationTier,
      manpowerStatus,
      magicStage,
      inflationMult,
      misfireRate: indMod.misfireRate,
      industryMod: indMod,
      breadRation: ration,
      strikeThreshold: strikeThresh,
      strikeActive: s.stability < strikeThresh
    };
  }

  computeTacticPreview(unitId, action, targetId) {
    const unitDef = UNIT_BY_ID[unitId];
    const unit = this.state.units[unitId];
    const tactic = TACTIC_BY_ID[action];
    if (!unitDef || !unit || !tactic) return null;

    const s = this.state;
    const diff = this.getDifficultyMeta();
    const isHome = Boolean(HOME_ANCHORS[targetId]);
    const def = THEATER_BY_ID[targetId];
    const th = s.theaters[targetId];

    // 己方戰術：駐防攔截 / 調防整補
    if (action === 'defend') {
      const matchingIntents = s.enemyIntents.filter((i) => i.targetId === targetId);
      return {
        unitId,
        action,
        targetId,
        name: tactic.name,
        targetName: this.getLocationName(targetId),
        oilCost: 1,
        ammoCost: 2,
        grainCost: 0,
        winPct: 100,
        winChance: 1,
        estLossTroops: 0,
        estStrengthLoss: 0,
        counterHint: matchingIntents.length > 0
          ? `可直接攔截 ${matchingIntents.length} 條敵軍反撲`
          : '戒備防區（本季尚無預告反撲）',
        factors: [
          matchingIntents.length > 0 ? '抵銷敵軍紅箭頭反撲並反傷來源 +6%' : '穩固防線待命',
          ...(unitId === 'army_west' ? ['霍克集團軍固守加成：反撲傷亡 -30%'] : [])
        ]
      };
    }

    if (action === 'redeploy') {
      const moveOil = unit.location === targetId ? 0 : 1;
      const grainSt = this.getGrainStatus();
      const strCap = this.getUnitStrengthCap();
      if (!grainSt.canRedeployHeal) {
        return {
          unitId,
          action,
          targetId,
          name: tactic.name,
          targetName: this.getLocationName(targetId),
          oilCost: moveOil,
          ammoCost: 0,
          grainCost: 0,
          troopCost: 0,
          grainBlocked: true,
          winPct: 100,
          winChance: 1,
          healAmt: 0,
          estLossTroops: 0,
          estStrengthLoss: 0,
          counterHint: '⚠ 存糧不足無法野戰整補（僅移防不回血）',
          factors: ['⚠ 飢荒紅線（存糧 < 10）：存糧不足無法野戰整補，僅可移防不回血']
        };
      }
      const baseHeal = (isHome ? 24 : 18) + grainSt.redeployHealBonus;
      const missing = Math.max(0, strCap - unit.strength);
      const wantHeal = Math.min(baseHeal, missing);
      const fullNeed = wantHeal > 0 ? Math.round((wantHeal / 6) * 10) / 10 : 0;
      let healAmt = wantHeal;
      let troopCost = fullNeed;
      const factors = [
        isHome ? '本土工廠整補 +24 戰力' : '前線野戰整補 +18 戰力'
      ];
      if (grainSt.redeployHealBonus > 0) {
        factors.push(`+${grainSt.redeployHealBonus} 糧倉充裕整補加成`);
      }
      if (strCap < 100) {
        factors.push(`兵荒紅線：軍團戰力上限壓縮至 ${strCap}`);
      }
      let counterHint = '';
      if (wantHeal === 0) {
        counterHint = `戰力已達上限 (${unit.strength}/${strCap})`;
      } else if (s.troops < fullNeed) {
        healAmt = Math.min(wantHeal, Math.floor(Math.max(0, s.troops) * 6));
        troopCost = healAmt > 0 ? Math.min(s.troops, Math.round((healAmt / 6) * 10) / 10) : 0;
        counterHint = healAmt > 0
          ? `兵源不足，僅能回復 +${healAmt}（耗 ${troopCost} 萬）`
          : '兵源不足，無法回復戰力';
        factors.push(`⚠ ${counterHint}`);
      } else {
        counterHint = `戰力回復 +${healAmt}（耗 ${troopCost} 萬兵力，目前 ${unit.strength}/${strCap}）`;
        factors.push(`每回復 6 戰力耗 1 萬兵力（需 ${troopCost} 萬）`);
      }
      return {
        unitId,
        action,
        targetId,
        name: tactic.name,
        targetName: this.getLocationName(targetId),
        oilCost: moveOil,
        ammoCost: 0,
        grainCost: 2,
        troopCost,
        grainBlocked: false,
        winPct: 100,
        winChance: 1,
        healAmt,
        estLossTroops: 0,
        estStrengthLoss: -healAmt,
        counterHint,
        factors
      };
    }

    if (!def || !th) return null;

    // 鐵路破襲／炸橋斷援
    if (action === 'sabotage') {
      const rail = THEATER_RAIL_MAP[targetId];
      if (!rail) return null;
      const isArnold = unitId === 'spec_arnold';
      const isVictor = unitId === 'spec_victor';
      const oilCost = isArnold ? 2 : 3;
      const ammoCost = isArnold ? 2 : 4;
      let chance = 66 + diff.combatBonus;
      const factors = [];
      if (isArnold) {
        chance += 22;
        factors.push('+22% 阿諾德工兵營專精');
      } else if (isVictor) {
        chance += 18;
        factors.push('+18% 維克多空運越線破襲');
      }
      const strMod = Math.round((unit.strength - 75) * 0.2);
      if (strMod !== 0) {
        chance += strMod;
        factors.push(`${strMod > 0 ? '+' : ''}${strMod}% 軍團戰力`);
      }
      if (s.oil < oilCost) { chance -= 15; factors.push('-15% 原油不足'); }
      if (s.ammo < ammoCost) { chance -= 15; factors.push('-15% 彈藥不足'); }
      const winPct = Math.round(clamp(chance, 25, 96));
      const cutCount = s.enemyIntents.filter((i) => i.railSegmentKey === rail.segmentKey).length;
      return {
        unitId,
        action,
        targetId,
        name: tactic.name,
        targetName: def.name,
        railLabel: rail.label,
        railSegmentKey: rail.segmentKey,
        oilCost,
        ammoCost,
        grainCost: 0,
        winPct,
        winChance: winPct / 100,
        estLossTroops: isArnold ? 1 : 2,
        estStrengthLoss: isArnold ? 4 : 7,
        sabotagePenalty: isArnold ? 22 : 18,
        counterHint: cutCount > 0 ? `成功可切斷 ${cutCount} 條敵軍紅箭頭 2 季` : `斷補相連戰區防禦 -${isArnold ? 22 : 18}`,
        factors
      };
    }

    // 圍城封鎖斷水
    if (action === 'siege') {
      const oilCost = Math.max(2, Math.ceil(def.oilCost * 0.5));
      const ammoCost = Math.max(3, Math.ceil(def.ammoCost * 0.5));
      const softenGain = unitId === 'army_east' ? 20 : 16;
      const indMod = this.getIndustryModifiers();
      const misfireRate = indMod.misfireRate >= 0.20 ? Math.round(indMod.misfireRate * 35) / 100 : 0;
      const suppressCount = s.enemyIntents.filter(
        (i) => i.sourceId === targetId || i.targetId === targetId
      ).length;
      const otherCoopCount = Object.values(s.unitOrders).filter(
        (o) => o.unitId !== unitId && o.targetId === targetId && ['assault', 'blitz', 'siege'].includes(o.action)
      ).length;
      const siegeFactors = [
        `油彈消耗減半（油 -${oilCost} / 彈 -${ammoCost}）`,
        unitId === 'army_east' ? '東線第一軍團圍城 +20% 削防' : '穩定削防 +16%（不直接奪城）',
        '缺點：耗時拖長將使四代魔法威脅多升 +1%'
      ];
      if (misfireRate > 0) {
        siegeFactors.push(`⚠ 炸膛風險 ${Math.round(misfireRate * 100)}%（觸發時削防減半、彈 -3、戰力 -10）`);
      }
      if (s.doctrine === 'doc_military' && otherCoopCount >= 1) {
        siegeFactors.unshift('哈根多軍協同重砲覆蓋（同目標參戰軍團 +15% 勝率、傷亡 -25%）');
      }
      return {
        unitId,
        action,
        targetId,
        name: tactic.name,
        targetName: def.name,
        oilCost,
        ammoCost,
        grainCost: 0,
        winPct: 100,
        winChance: 1,
        softenGain,
        misfireRate,
        misfireRisk: misfireRate > 0,
        estLossTroops: 1,
        estStrengthLoss: 3,
        counterHint: suppressCount > 0
          ? `削防 +${softenGain}%・並壓制 ${suppressCount} 條敵軍反撲 -55%`
          : `削防 +${softenGain}%（累計上限 48%）`,
        factors: siegeFactors
      };
    }

    // 攻城類戰術：assault / blitz
    const isLayer2 = def.id === 'sofiavia' && th.siegeLayer >= 1;
    const rawDefense = isLayer2 ? def.layer2Defense : def.baseDefense;
    const sabEffects = this.getActiveSabotageEffectsForTheater(def.id, true);
    const sabPenalty = sabEffects.length > 0 ? (sabEffects.some((x) => x.strong) ? 22 : 18) : 0;
    const alkaDefensePenalty = def.id === 'sofiavia' && s.theaters.alka?.status === 'controlled' ? 24 : 0;
    const targetDefense = Math.max(10, rawDefense - sabPenalty - alkaDefensePenalty);
    const layerLabel = def.id === 'sofiavia'
      ? (isLayer2 ? '第 2 層・地下三層爆破' : '第 1 層・外圍圍城')
      : '單層防線';

    let score = 56 + diff.combatBonus + (100 - targetDefense) * 0.45;
    const factors = [];

    if (sabPenalty > 0) {
      factors.push(`斷補生效：守軍防禦 -${sabPenalty}`);
    }

    // 戰術修正
    let oilCost = def.oilCost;
    let ammoCost = def.ammoCost;
    let riskMult = tactic.riskMult || 1.0;
    let lootHint = '';
    const indMod = this.getIndustryModifiers();
    const blitzMisfireOn = indMod.industry.ammo > 55 || (s.theaters.sofiavia?.status !== 'controlled' && s.magicThreat >= 40);
    const misfireRate = action === 'assault'
      ? indMod.misfireRate
      : (action === 'blitz' && blitzMisfireOn ? Math.round(indMod.misfireRate * 45) / 100 : 0);
    const misfireRisk = misfireRate > 0;

    if (indMod.equipmentCombatBonus > 0) {
      score += indMod.equipmentCombatBonus;
      factors.push(`+${indMod.equipmentCombatBonus}% 殷東裝具產能加成`);
    }

    if (action === 'assault') {
      score += 15;
      ammoCost += 6;
      factors.push('+15% 重砲飽和強攻');
    } else if (action === 'blitz') {
      score += 4;
      oilCost += 5;
      factors.push('+4% 裝甲穿插閃擊');
      const chamberBonus = s.doctrine === 'doc_chamber' ? 4 : 0;
      if (unitId === 'spec_lucas') {
        score += 14;
        oilCost += 2;
        factors.push('+14% 盧卡斯裝甲團突擊車');
        lootHint = `勝時截獲 +${8 + chamberBonus} 油或 +${10 + chamberBonus} 糧`;
      } else {
        lootHint = `勝時截獲 +${6 + chamberBonus} 油或 +${8 + chamberBonus} 糧`;
      }
      if (chamberBonus > 0) {
        factors.push('+4 油/糧 商會黑市閃擊截獲加成');
      }
    }
    if (misfireRate > 0) {
      factors.push(`⚠ 炸膛風險 ${Math.round(misfireRate * 100)}%（觸發時勝率 -15%、彈 -5、戰力 -14）`);
    }

    // v3.8 執政流派被動與代價
    if (s.doctrine === 'doc_technocrat') {
      score -= 4;
      factors.push('-4% 安西官僚體制審慎作戰');
    } else if (s.doctrine === 'doc_youth') {
      score += 10;
      factors.push('+10% 格雷總體戰狂潮');
    }

    // 哈根派：多軍協同重砲覆蓋
    const otherCoopCount = Object.values(s.unitOrders).filter(
      (o) => o.unitId !== unitId && o.targetId === targetId && ['assault', 'blitz', 'siege'].includes(o.action)
    ).length;
    if (s.doctrine === 'doc_military' && otherCoopCount >= 1) {
      score += 15;
      riskMult *= 0.75;
      factors.push('+15% 哈根多軍協同重砲覆蓋（傷亡 -25%）');
    }

    // 哈根派：重砲預備齊射預覽（執行後 heavyBarrageAppliedThisTurn = true 不重複加計）
    if (
      !s.flags.heavyBarrageAppliedThisTurn &&
      s.policyOrders.some((o) => o.kind === 'emergency' && o.targetId === 'doc_heavy_barrage')
    ) {
      const pendingBarrage = Math.min(48, th.softened + 12) - th.softened;
      if (pendingBarrage > 0) {
        score += pendingBarrage;
        factors.push(`+${pendingBarrage}% 總參謀部重砲預備齊射`);
      }
    }

    // v3.8 軍工分支：陸權鋼鐵洪流
    if (s.militaryBranch === 'branch_land_steel') {
      if (action === 'blitz') {
        score += 10;
        factors.push('+10% 陸權鋼鐵洪流（閃擊加成）');
      }
      if (['dreva', 'sofiavia', 'alka', 'sarato'].includes(def.id)) {
        riskMult *= 0.7;
        factors.push('傷亡 -30% 陸權鋼鐵洪流（重鎮攻堅）');
      }
    }

    // 軍團戰力修正
    const strMod = Math.round((unit.strength - 75) * 0.32);
    if (strMod !== 0) {
      score += strMod;
      factors.push(`${strMod > 0 ? '+' : ''}${strMod}% 軍團戰力 (${unit.strength})`);
    }

    // 部隊角色與戰區專長
    if (unitId === 'army_west' && def.front === 'west') {
      score += 8;
      factors.push('+8% 霍克軍西線老兵');
    } else if (unitId === 'army_east' && def.front === 'east') {
      score += 8;
      factors.push('+8% 東一軍東線主力');
    } else if (unitId === 'army_south' && def.front === 'south') {
      score += 8;
      factors.push('+8% 南路攻堅群專長');
      if (def.id === 'sofiavia') {
        score += 6;
        factors.push('+6% 索菲維亞圍城經驗');
      }
    } else if (
      unitId === 'spec_victor' &&
      (def.id === 'alvia' || def.id === 'sefir' || def.id === 'sewan_south' || def.id === 'valen_virot')
    ) {
      score += 14;
      riskMult *= 0.85;
      factors.push('+14% 維克多空運奇襲');
    } else if (unitId === 'spec_arnold' && s.projects.drill_machine >= 1 && (def.id === 'dreva' || def.id === 'sofiavia')) {
      score += 16;
      riskMult *= 0.65;
      factors.push('+16% 阿諾德＋魔導掘進機（傷亡 -35%）');
    }

    if (alkaDefensePenalty > 0) {
      score += 10;
      riskMult *= 0.85;
      factors.push('阿爾卡失守切斷高原鐵路：索菲維亞防禦 -24、孤立攻堅 +10%');
    }

    // v3.9 四大物理死線戰場修正：糧食・通膨・兵力・四代魔法
    const grainSt = this.getGrainStatus();
    if (grainSt.combatBonus !== 0) {
      score += grainSt.combatBonus;
      factors.push(`${grainSt.combatBonus > 0 ? '+' : ''}${grainSt.combatBonus}% ${grainSt.label}（存糧 ${Math.round(s.grain)}）`);
    }

    const infTier = this.getInflationTier();
    if (infTier.combatPenalty !== 0) {
      score += infTier.combatPenalty;
      factors.push(`${infTier.combatPenalty}% 惡性通膨軍餉作廢（通膨 ${s.inflation.toLocaleString('zh-TW')}）`);
    }

    const manpowerSt = this.getManpowerStatus();
    if (manpowerSt.combatBonus !== 0) {
      score += manpowerSt.combatBonus;
      factors.push(`${manpowerSt.combatBonus > 0 ? '+' : ''}${manpowerSt.combatBonus}% ${manpowerSt.stanceLabel}（在役 ${Math.round(s.troops)} 萬）`);
    }

    const magicStage = this.getMagicThreatStage();
    if (magicStage.stage === 1 && MAGIC_STAGE1_TARGETS.has(def.id)) {
      score += magicStage.eastSouthCombatPenalty;
      factors.push(`${magicStage.eastSouthCombatPenalty}% 折界一號・東／南重鎮試射干擾（四代 ${Math.round(s.magicThreat)}%）`);
    } else if (magicStage.allCombatPenalty !== 0) {
      score += magicStage.allCombatPenalty;
      factors.push(`${magicStage.allCombatPenalty}% ${magicStage.label}（四代 ${Math.round(s.magicThreat)}%）`);
    }

    if (s.oil < oilCost) { score -= 22; factors.push('-22% 原油不足（裝甲受限）'); }
    else if (s.oil >= oilCost + 18) { score += 5; factors.push('+5% 燃油充裕'); }
    if (s.ammo < ammoCost) { score -= 24; factors.push('-24% 彈藥短缺'); }
    if (s.flags.nitrogenDepleted && s.projects.nitrogen_proj < 2) {
      score -= 20;
      factors.push('-20% 天然硝石枯竭');
    }
    if (s.stability < this.getStrikeThreshold()) { score -= 12; factors.push('-12% 國內罷工拖累'); }
    if (th.unsupplied && !unitDef.id.includes('victor')) { score -= 10; factors.push('-10% 補給線受阻'); }
    if (th.softened > 0) {
      score += th.softened;
      factors.push(`+${th.softened}% 圍城／先前削弱`);
    }

    // 工程協同加成
    if (s.projects.air_brigade >= 1) {
      if (def.id === 'alvia') { score += 18; riskMult *= 0.8; factors.push('+18% 空運突擊旅支援'); }
      else if (def.id === 'sefir') { score += 16; riskMult *= 0.82; factors.push('+16% 空運高空壓制'); }
      else if (def.id === 'sewan_south' || def.id === 'valen_virot') { score += 12; factors.push('+12% 空運遠程滲透'); }
    } else if (def.id === 'alvia' || def.id === 'sefir') {
      score -= 16;
      factors.push('-16% 缺空運旅（仰攻天塹）');
    }
    if (s.projects.drill_machine >= 1 && (def.id === 'dreva' || def.id === 'sofiavia')) {
      score += 22;
      riskMult *= 0.5;
      factors.push('+22% 魔導掘進機破城（傷亡減半）');
    }
    if (def.id === 'sofiavia' && s.theaters.sefir?.status === 'controlled') {
      score += 16;
      riskMult *= 0.85;
      factors.push('+16% 塞菲爾南翼重砲支援');
    }
    if (
      def.id === 'sarato' &&
      s.theaters.klaiped?.status === 'controlled' &&
      (s.theaters.valen_virot?.status === 'controlled' || s.theaters.malvi?.status === 'controlled')
    ) {
      score += 14;
      riskMult *= 0.85;
      factors.push('+14% 南北兩翼合圍薩拉托');
    }
    if (s.flags.qcFixed) {
      riskMult *= 0.85;
      factors.push('傷亡 -15% 穩定器已檢修');
    }

    let winChance = clamp(score, 8, 96) / 100;
    let osvirenTrap = false;
    if (def.id === 'osviren') {
      const fleetLv = s.projects.dreadnought_fleet || 0;
      const victorOceanAirDrop =
        unitId === 'spec_victor' &&
        s.militaryBranch === 'branch_ocean_dreadnought' &&
        s.theaters.kalmo?.status === 'controlled' &&
        fleetLv >= 1;
      if (victorOceanAirDrop) {
        osvirenTrap = false;
        if (fleetLv >= 2) {
          score += 18;
          winChance = clamp(score, 68, 94) / 100;
          factors.push('+18% 遠洋破霧艦隊（2 階無畏艦）＋維克多跨海空降協同');
        } else {
          score -= 16;
          const minFloor = (s.oil >= oilCost && s.ammo >= ammoCost) ? 55 : 28;
          winChance = clamp(score, minFloor, 74) / 100;
          factors.push('遠洋破霧艦隊（1 階掃雷護航）＋維克多跨海空降（解除 3% 水雷鎖）');
        }
      } else if (fleetLv < 2) {
        winChance = 0.03;
        osvirenTrap = true;
        factors.length = 0;
        factors.push('鎖死 3% 缺 2 階無畏艦與掃雷艦隊（強攻恐全殲 12 萬）');
      } else {
        score += 50;
        winChance = clamp(score, 58, 94) / 100;
        factors.push('+50% 遠洋無畏艦與掃雷群');
      }
    }

    const estLossTroops = osvirenTrap ? 12 : Math.max(2, Math.round(def.troopRisk * riskMult));
    const estStrengthLoss = osvirenTrap ? 35 : Math.max(4, Math.round(estLossTroops * 1.4));

    return {
      unitId,
      action,
      targetId,
      name: tactic.name,
      targetName: def.name,
      layerLabel,
      targetDefense,
      sabPenalty,
      oilCost,
      ammoCost,
      grainCost: 0,
      winChance,
      winPct: Math.round(winChance * 100),
      estLossTroops,
      estStrengthLoss,
      misfireRisk,
      misfireRate,
      lootHint,
      osvirenTrap,
      factors
    };
  }

  getAvailableActionsForTarget(unitId, targetId) {
    const unit = this.state.units[unitId];
    if (!unit || !unit.unlocked || unit.strength <= 0) return [];
    const reach = this.getReachableTargetsForUnit(unitId);

    if (reach.friendly.includes(targetId)) {
      return ['defend', 'redeploy'].map((aid) => this.computeTacticPreview(unitId, aid, targetId)).filter(Boolean);
    }

    if (reach.sabotageOnly.includes(targetId)) {
      const sab = this.computeTacticPreview(unitId, 'sabotage', targetId);
      return sab ? [sab] : [];
    }

    if (reach.enemy.includes(targetId)) {
      const def = THEATER_BY_ID[targetId];
      const actionIds =
        unitId === 'spec_victor' && targetId === 'osviren'
          ? ['assault', 'blitz']
          : ['assault', 'blitz', 'siege'];
      if (def && !def.isNaval && THEATER_RAIL_MAP[targetId]) {
        actionIds.push('sabotage');
      }
      return actionIds.map((aid) => this.computeTacticPreview(unitId, aid, targetId)).filter(Boolean);
    }

    return [];
  }

  setUnitOrder(unitId, action, targetId) {
    if (this.state.ending || this.getCurrentEvent()) {
      return { ok: false, reason: '請先處理目前議會公文。' };
    }
    const unit = this.state.units[unitId];
    if (!unit || !unit.unlocked || unit.strength <= 0) {
      return { ok: false, reason: '該軍團尚未登場或已暫時損毀整補中。' };
    }
    if (!TACTIC_BY_ID[action]) {
      return { ok: false, reason: '無效的戰術指令。' };
    }
    const available = this.getAvailableActionsForTarget(unitId, targetId);
    if (!available.some((x) => x.action === action)) {
      return { ok: false, reason: `${UNIT_BY_ID[unitId]?.shortName || ''} 本季無法對該目標執行「${TACTIC_BY_ID[action].shortName}」。` };
    }
    this.state.unitOrders[unitId] = { unitId, action, targetId };
    return { ok: true, order: this.state.unitOrders[unitId] };
  }

  clearUnitOrder(unitId) {
    delete this.state.unitOrders[unitId];
  }

  clearAllOrders() {
    this.state.unitOrders = {};
    this.state.policyOrders = [];
  }

  toggleProjectOrder(projectId) {
    if (this.state.ending || this.getCurrentEvent()) {
      return { ok: false, reason: '請先處理目前議會公文。' };
    }
    const p = PROJECT_BY_ID[projectId];
    if (!p) return { ok: false, reason: '無效工程。' };

    const existingIdx = this.state.policyOrders.findIndex(
      (o) => o.kind === 'project' && o.targetId === projectId
    );
    if (existingIdx >= 0) {
      this.state.policyOrders.splice(existingIdx, 1);
      return { ok: true, action: 'removed' };
    }
    const curLv = this.state.projects[projectId] || 0;
    if (curLv >= p.maxLevel) {
      return { ok: false, reason: '該工程已全數完工。' };
    }
    if (this.getRemainingLP() <= 0) {
      return { ok: false, reason: `本季總署政令點（LP）已用盡（目前上限 ${this.getLpMax()}）。` };
    }
    const eff = this.getProjectEffectiveCost(projectId, curLv);
    const afford = this.checkCostAffordability(eff, {
      includePlanned: true,
      actionName: p.shortName
    });
    if (!afford.ok) return { ok: false, reason: afford.reason };
    this.state.policyOrders.push({ kind: 'project', targetId: projectId });
    return { ok: true, action: 'added' };
  }

  toggleBranchOrder(branchId) {
    if (this.state.ending || this.getCurrentEvent()) {
      return { ok: false, reason: '請先處理目前議會公文。' };
    }
    if (this.needsDoctrineChoice()) {
      return { ok: false, reason: '第 1 年 Q3 須先定調總署執政路線。' };
    }
    const br = MILITARY_BRANCH_BY_ID[branchId];
    if (!br) return { ok: false, reason: '無效的軍工分支。' };

    const existingIdx = this.state.policyOrders.findIndex(
      (o) => o.kind === 'branch' && o.targetId === branchId
    );
    if (existingIdx >= 0) {
      this.state.policyOrders.splice(existingIdx, 1);
      return { ok: true, action: 'removed' };
    }
    if (this.state.turn < br.unlockTurn) {
      return { ok: false, reason: `軍工分支須於第 2 年 Q2（第 ${br.unlockTurn} 季）起方能解鎖。` };
    }
    if (this.state.militaryBranch) {
      const curName = MILITARY_BRANCH_BY_ID[this.state.militaryBranch]?.name || this.state.militaryBranch;
      return { ok: false, reason: `已永久鎖定【${curName}】，互斥軍工分支無法再變更。` };
    }
    if (this.state.policyOrders.some((o) => o.kind === 'branch')) {
      return { ok: false, reason: '互斥軍工分支僅能 2 選 1，請先取消已排定分支。' };
    }
    if (this.getRemainingLP() <= 0) {
      return { ok: false, reason: `本季總署政令點（LP）已用盡（目前上限 ${this.getLpMax()}）。` };
    }
    const afford = this.checkCostAffordability(this.getBranchEffectiveCost(branchId), {
      includePlanned: true,
      actionName: br.name
    });
    if (!afford.ok) return { ok: false, reason: afford.reason };
    this.state.policyOrders.push({ kind: 'branch', targetId: branchId });
    return { ok: true, action: 'added' };
  }

  toggleEmergencyOrder(actionId) {
    if (this.state.ending || this.getCurrentEvent()) {
      return { ok: false, reason: '請先處理目前議會公文。' };
    }
    if (this.needsDoctrineChoice()) {
      return { ok: false, reason: '第 1 年 Q3 須先定調總署執政路線。' };
    }
    const em = EMERGENCY_BY_ID[actionId];
    if (!em) return { ok: false, reason: '無效調撥。' };

    const existingIdx = this.state.policyOrders.findIndex(
      (o) => o.kind === 'emergency' && o.targetId === actionId
    );
    if (existingIdx >= 0) {
      this.state.policyOrders.splice(existingIdx, 1);
      return { ok: true, action: 'removed' };
    }
    if (em.doctrineId && em.doctrineId !== this.state.doctrine) {
      const ownerDoc = RULING_DOCTRINE_BY_ID[em.doctrineId];
      return { ok: false, reason: `此為【${ownerDoc?.name || em.doctrineId}】專屬緊急政令。` };
    }
    if (actionId === 'emergency_requisition' && this.state.doctrine === 'doc_technocrat') {
      return { ok: false, reason: '【安西・技術官僚統制流】禁用「戰時強徵調撥」。' };
    }
    if (this.getRemainingLP() <= 0) {
      return { ok: false, reason: `本季政令點（LP）已用盡（目前上限 ${this.getLpMax()}）。` };
    }
    const afford = this.checkCostAffordability(em.cost, {
      includePlanned: true,
      actionName: em.name
    });
    if (!afford.ok) return { ok: false, reason: afford.reason };
    this.state.policyOrders.push({ kind: 'emergency', targetId: actionId });
    return { ok: true, action: 'added' };
  }

  checkCostAffordability(cost, { includePlanned = true, actionName = '' } = {}) {
    const s = this.state;
    const planned = includePlanned
      ? this.getPlannedCostSummary()
      : { oil: 0, ammo: 0, grain: 0, stability: 0 };
    const avail = {
      oil: s.oil - planned.oil,
      grain: s.grain - planned.grain,
      ammo: s.ammo - planned.ammo,
      stability: s.stability - planned.stability
    };
    const checks = [
      { key: 'oil', label: '機動原油' },
      { key: 'grain', label: '存糧' },
      { key: 'ammo', label: '硝石彈藥' },
      { key: 'stability', label: '國內穩定' }
    ];
    const lacking = [];
    for (const c of checks) {
      const req = cost?.[c.key] || 0;
      if (req > 0 && avail[c.key] < req) {
        lacking.push({
          key: c.key,
          label: c.label,
          required: req,
          available: Math.max(0, Math.floor(avail[c.key]))
        });
      }
    }
    if (lacking.length > 0) {
      const names = lacking.map((x) => x.label).join('、');
      const details = lacking.map((x) => `${x.label} ${x.required}／可用 ${x.available}`).join('，');
      const suffix = actionName ? `，無法執行${actionName}` : '';
      return {
        ok: false,
        lacking,
        reason: `${names}不足${suffix}（需 ${details}）。`
      };
    }
    return { ok: true, lacking: [], reason: '' };
  }

  getPlannedCostSummary() {
    const sum = { oil: 0, ammo: 0, grain: 0, stability: 0 };
    for (const order of Object.values(this.state.unitOrders)) {
      const p = this.computeTacticPreview(order.unitId, order.action, order.targetId);
      if (p) {
        sum.oil += p.oilCost || 0;
        sum.ammo += p.ammoCost || 0;
        sum.grain += p.grainCost || 0;
      }
    }
    for (const order of this.state.policyOrders) {
      if (order.kind === 'project') {
        const eff = this.getProjectEffectiveCost(order.targetId);
        sum.oil += eff.oil;
        sum.ammo += eff.ammo;
        sum.stability += eff.stability;
      } else if (order.kind === 'branch') {
        const effBr = this.getBranchEffectiveCost(order.targetId);
        sum.oil += effBr.oil;
        sum.ammo += effBr.ammo;
        sum.stability += effBr.stability;
      } else if (order.kind === 'emergency') {
        const em = EMERGENCY_BY_ID[order.targetId];
        if (em?.cost) {
          sum.oil += em.cost.oil || 0;
          sum.ammo += em.cost.ammo || 0;
          sum.grain += em.cost.grain || 0;
          sum.stability += em.cost.stability || 0;
        }
      }
    }
    return sum;
  }

  // 事件派發器（固定季度里程碑 + 動態危機條件卡）
  enqueueTurnEvents(turn) {
    const s = this.state;
    const queuedIds = new Set(s.eventQueue.map((e) => e.id));

    const dynamicHits = [];
    for (const card of EVENT_CARDS) {
      if (!card.dynamic || queuedIds.has(card.id)) continue;
      if (card.cooldown) {
        const lastTurn = s.eventCooldowns[card.id];
        const cd = card.id === 'ev_crisis_grain_low' && s.breadRation === 'extreme' ? 2 : card.cooldown;
        if (lastTurn && turn - lastTurn < cd) continue;
      } else if (s.triggeredEvents[card.id]) {
        continue;
      }
      if (typeof card.condition === 'function' && card.condition(s)) {
        dynamicHits.push(card);
      }
    }
    dynamicHits.sort((a, b) => (b.priority || 0) - (a.priority || 0));

    const fixedCard = EVENT_CARDS.find(
      (c) => !c.dynamic && c.turn === turn && !s.triggeredEvents[c.id] && !queuedIds.has(c.id)
    );

    const pushCard = (card) => {
      s.eventQueue.push(card);
      queuedIds.add(card.id);
      if (card.cooldown) s.eventCooldowns[card.id] = turn;
      else s.triggeredEvents[card.id] = true;
    };

    const truceCard = dynamicHits.find((c) => c.id === 'ev_y2q4_blueline_truce');
    if (truceCard) pushCard(truceCard);
    if (fixedCard) pushCard(fixedCard);

    const queuedArcs = new Set(s.eventQueue.map((e) => e?.arcName).filter(Boolean));
    for (const card of dynamicHits) {
      if (card.id === 'ev_y2q4_blueline_truce') continue;
      if (s.eventQueue.length >= 2) break;
      // 同一季避免連塞兩張同一人物線事件，確保節奏豐富不洗頻
      if (card.arcName && queuedArcs.has(card.arcName)) continue;
      pushCard(card);
      if (card.arcName) queuedArcs.add(card.arcName);
    }
  }

  resolveEvent(choiceId) {
    const card = this.getCurrentEvent();
    if (!card || this.state.ending) return { ok: false, reason: '目前無待裁示事件。' };
    if (card.isParliamentVote) {
      const sel = this.selectVoteChoice(choiceId);
      if (!sel.ok) return sel;
      return this.castParliamentVote();
    }
    const choice = card.choices.find((c) => c.id === choiceId);
    if (!choice) return { ok: false, reason: '無效選項。' };

    choice.apply(this.state);
    if (choice.factionTrust) this.adjustFactionTrust(choice.factionTrust);
    if (choice.seatShift) this.shiftParliamentSeats(choice.seatShift);
    this.sanitizeStateNumbers();
    if (this.state.difficulty === 'inferno' && card.id === 'ev_y1q2_greygull_talks' && choice.id === 'cede_reef') {
      this.addLog('議會', `${card.title} → 聯邦撕毀密談維持北洋封鎖（僅換原油 +3、穩定 -4）`, 'loss');
    } else {
      this.addLog('議會', `${card.title} →「${choice.label}」`, 'event');
    }
    this.state.eventQueue.shift();

    if (this.state.pendingEnding) {
      this.triggerEnding(this.state.pendingEnding);
      return { ok: true, ending: this.state.ending };
    }

    this.checkEndings(false);
    this.syncActiveParliamentVote();
    return { ok: true, ending: this.state.ending };
  }

  triggerEnding(endingId, opts = {}) {
    const baseMeta = ENDINGS_DATA[endingId] || ENDINGS_DATA.canon_victory;
    let meta = { ...baseMeta };
    if (endingId === 'system_collapse' && opts.infernoTimeout) {
      meta = {
        ...meta,
        title: '【煉獄圍城失利：十五國鐵環合龍】',
        badge: '煉獄失利',
        summary: '未能在六年內同時踏平奧斯維倫與薩拉托，雙子星在十五國海陸合圍與耗竭中黯然熄火。'
      };
    }
    if (endingId === 'canon_victory') {
      const overCanonTheaters = ['alka', 'klaiped', 'vyat', 'malvi'];
      const overCanonCount = overCanonTheaters.filter(
        (tid) => this.state.theaters[tid]?.status === 'controlled'
      ).length;
      if (overCanonCount >= 2) {
        meta = {
          ...meta,
          title: '【超限黃線：撕裂的高原霸權】',
          badge: '超限完勝',
          summary:
            '共和國大軍撕裂了中央高原與外圍防線，迫使農帕帝國退守薩拉托焦土邊境；東大陸舊有的戰後均勢已被徹底打碎，雖未渡海攻克帝都與白石宮，二納的鐵幕已遠遠越過正史黃線的極限。'
        };
      }
    }
    const controlledCount = THEATERS_DATA.filter(
      (d) => this.state.theaters[d.id]?.status === 'controlled'
    ).length;
    const achievements = [];
    if (this.state.theaters.osviren?.status === 'controlled' && this.state.theaters.sarato?.status === 'controlled') {
      achievements.push('雙都征服：歐亞鐵籠之主');
    }
    if (this.state.theaters.osviren?.status === 'controlled') achievements.push('帝都灣征服者');
    if (this.state.theaters.sarato?.status === 'controlled') achievements.push('白石宮征服者');
    if (controlledCount >= THEATERS_DATA.length) achievements.push('全大陸制霸');
    if (this.state.projects.nitrogen_proj >= 2) achievements.push('特一號固氮總師');
    if (this.state.theaters.sofiavia?.status === 'controlled') achievements.push('折界終結者');
    if (this.state.theaters.sewan_south?.status === 'controlled') achievements.push('黃線極限');
    if (this.state.units.spec_victor?.unlocked) achievements.push('康拉德空降編隊');
    if (this.state.totalDead < 1800) achievements.push('止損技術官僚');
    if (this.difficulty === 'iron') achievements.push('鐵血總署挑戰者');
    if (this.difficulty === 'inferno') {
      if (endingId === 'dual_capital_conquest') achievements.unshift('🔥 煉獄 1v15 破局者');
      else achievements.push('煉獄 1v15 挑戰者');
    }
    if (achievements.length === 0) achievements.push('戰時帳簿保存者');

    const docMeta = this.state.doctrine ? RULING_DOCTRINE_BY_ID[this.state.doctrine] : null;
    const branchMeta = this.state.militaryBranch ? MILITARY_BRANCH_BY_ID[this.state.militaryBranch] : null;

    const canContinueFromOsviren =
      endingId === 'hell_osviren' &&
      this.state.theaters.sarato?.status !== 'controlled' &&
      this.state.turn < this.state.maxTurns;
    const canContinueFromSarato =
      endingId === 'eastern_hegemon' &&
      this.state.theaters.osviren?.status !== 'controlled' &&
      this.state.turn < this.state.maxTurns;

    this.state.ending = {
      ...meta,
      turn: this.state.turn,
      turnLabel: formatTurnLabel(this.state.turn),
      controlledCount,
      totalTheaters: THEATERS_DATA.length,
      totalDead: this.state.totalDead,
      republicDead: this.state.republicDead,
      inflation: this.state.inflation,
      oil: Math.round(this.state.oil),
      grain: Math.round(this.state.grain),
      ammo: Math.round(this.state.ammo),
      stability: Math.round(this.state.stability),
      magicThreat: Math.round(this.state.magicThreat),
      doctrine: this.state.doctrine,
      doctrineName: docMeta?.name || '未定調',
      militaryBranch: this.state.militaryBranch,
      militaryBranchName: branchMeta?.name || '未選定',
      runStats: { ...(this.state.runStats || {}) },
      isSpectatorRun: Boolean(this.state.isSpectator),
      canContinueDual: canContinueFromOsviren || canContinueFromSarato,
      continueDualDirection: canContinueFromSarato ? 'west' : (canContinueFromOsviren ? 'east' : null),
      infernoTimeout: Boolean(opts.infernoTimeout),
      achievements,
      newlyUnlockedAchievements: []
    };

    if (!this.state.isSpectator) {
      try {
        const prevArch = loadDirectorArchive(this.storage);
        const { archive: nextArch, newlyUnlocked } = recordEndingToArchive(prevArch, this.state, this.state.ending);
        saveDirectorArchive(nextArch, this.storage);
        this.state.ending.newlyUnlockedAchievements = newlyUnlocked;
        clearDirectorSave(this.storage);
      } catch {
        // 避免無 localStorage 環境影響終局流程
      }
    }

    this.addLog('終局', `${meta.title}（${formatTurnLabel(this.state.turn)}）`, 'ending');
  }

  checkEndings(isEndOfTurn = false) {
    const s = this.state;
    if (s.ending) return s.ending;

    if (s.theaters.osviren?.status === 'controlled' && s.theaters.sarato?.status === 'controlled') {
      this.triggerEnding('dual_capital_conquest');
      return s.ending;
    }
    if (s.theaters.osviren?.status === 'controlled' && !s.flags.continueAfterOsviren) {
      this.triggerEnding('hell_osviren');
      return s.ending;
    }
    if (s.theaters.sarato?.status === 'controlled' && !s.flags.continueAfterSarato) {
      this.triggerEnding('eastern_hegemon');
      return s.ending;
    }
    if (s.magicThreat >= 100) {
      this.triggerEnding('magic_doom');
      return s.ending;
    }
    if (s.flags.zeroStabilityStreak >= 2 || (s.oil <= 0 && s.grain <= 0 && s.ammo <= 0) || s.troops <= 0) {
      this.triggerEnding('system_collapse');
      return s.ending;
    }
    if (isEndOfTurn && s.turn >= s.maxTurns) {
      if (s.difficulty === 'inferno') {
        this.triggerEnding('system_collapse', { infernoTimeout: true });
        return s.ending;
      }
      if (s.theaters.osviren?.status === 'controlled') {
        this.triggerEnding('hell_osviren');
      } else if (s.theaters.sarato?.status === 'controlled') {
        this.triggerEnding('eastern_hegemon');
      } else {
        this.triggerEnding('canon_victory');
      }
      return s.ending;
    }
    return null;
  }

  continueForDualCapital() {
    const s = this.state;
    const fromOsviren =
      s.ending?.id === 'hell_osviren' &&
      s.theaters.sarato?.status !== 'controlled' &&
      s.turn < s.maxTurns;
    const fromSarato =
      s.ending?.id === 'eastern_hegemon' &&
      s.theaters.osviren?.status !== 'controlled' &&
      s.turn < s.maxTurns;
    if (!fromOsviren && !fromSarato) {
      return { ok: false, reason: '目前無法續戰衝刺雙都征服。' };
    }
    if (fromOsviren) {
      s.flags.continueAfterOsviren = true;
    } else {
      s.flags.continueAfterSarato = true;
    }
    s.ending = null;
    if (s.turn < s.maxTurns) {
      s.turn += 1;
    }
    s.unitOrders = {};
    s.policyOrders = [];
    this.recomputeSupply();
    this.generateEnemyIntents();
    this.enqueueTurnEvents(s.turn);
    this.syncActiveParliamentVote();
    const direction = fromOsviren ? 'east' : 'west';
    this.addLog(
      '遠征續戰',
      fromOsviren
        ? '揮師東進・目標白石宮薩拉托（衝刺【雙都征服】）'
        : '揮師西進・目標染柒帝都奧斯維倫（衝刺【雙都征服】）',
      'win'
    );
    return { ok: true, turn: s.turn, direction };
  }

  // ==================== 本季規劃悔棋（Plan Undo Stack） ====================

  pushPlanUndo(label = '上一步規劃') {
    if (!this.state || this.state.ending) return false;
    if (!Array.isArray(this.planUndoStack)) this.planUndoStack = [];
    try {
      const snap = {
        label: String(label || '上一步規劃').slice(0, 28),
        unitOrders: JSON.parse(JSON.stringify(this.state.unitOrders || {})),
        policyOrders: JSON.parse(JSON.stringify(this.state.policyOrders || [])),
        railSabotage: JSON.parse(JSON.stringify(this.state.railSabotage || {})),
        industry: { ...this.normalizeIndustry() },
        breadRation: this.state.breadRation
      };
      this.planUndoStack.push(snap);
      if (this.planUndoStack.length > 15) this.planUndoStack.shift();
      return true;
    } catch {
      return false;
    }
  }

  canUndoPlan() {
    return Array.isArray(this.planUndoStack) && this.planUndoStack.length > 0 && !this.state?.ending;
  }

  getPlanUndoCount() {
    return Array.isArray(this.planUndoStack) ? this.planUndoStack.length : 0;
  }

  clearPlanUndo() {
    this.planUndoStack = [];
  }

  undoLastPlanAction() {
    if (!this.canUndoPlan()) {
      return { ok: false, reason: '本季尚無可撤銷的規劃步驟' };
    }
    const snap = this.planUndoStack.pop();
    this.state.unitOrders = snap.unitOrders;
    this.state.policyOrders = snap.policyOrders;
    this.state.railSabotage = snap.railSabotage;
    this.state.industry = snap.industry;
    this.state.breadRation = snap.breadRation;
    this.recomputeSupply();
    return {
      ok: true,
      label: snap.label,
      remaining: this.planUndoStack.length
    };
  }

  executeTurn() {
    const s = this.state;
    if (s.ending) return { ok: false, reason: '戰局已終止。' };
    if (this.getCurrentEvent()) return { ok: false, reason: '請先裁示本季議會公文。' };
    if (this.needsDoctrineChoice()) return { ok: false, reason: '第 1 年 Q3 須先定調總署執政路線。' };
    this.clearPlanUndo();

    const turnExecuted = s.turn;
    const prevSnapshot = {
      oil: s.oil,
      grain: s.grain,
      ammo: s.ammo,
      stability: s.stability,
      magicThreat: s.magicThreat
    };

    for (const th of Object.values(s.theaters)) {
      th.underAttack = false;
    }
    s.flags.fortifiedThisTurn = false;
    s.flags.heavyBarrageAppliedThisTurn = false;
    const reportLines = [];
    const playbackSteps = [];
    const combats = [];
    const unitsActed = new Set();
    const barrageTargetsThisTurn = new Set();
    let siegeMagicExtra = 0;

    // 1. 政令 LP：緊急調撥 → 互斥軍工分支 → 國防工程
    for (const order of s.policyOrders) {
      if (order.kind !== 'emergency') continue;
      const em = EMERGENCY_BY_ID[order.targetId];
      if (!em) continue;
      if (em.doctrineId && em.doctrineId !== s.doctrine) continue;
      if (order.targetId === 'emergency_requisition' && s.doctrine === 'doc_technocrat') {
        reportLines.push('【調撥禁用】安西・技術官僚統制流禁用「戰時強徵調撥」。');
        continue;
      }
      const afford = this.checkCostAffordability(em.cost, {
        includePlanned: false,
        actionName: em.name
      });
      if (!afford.ok) {
        reportLines.push(`【調撥中止】${afford.reason}`);
        this.addLog('調撥中止', `${em.name}：資源不足未執行`, 'loss');
        continue;
      }
      if (order.targetId === 'fortify_front') {
        s.oil -= 3; s.ammo -= 3; s.stability += 2;
        s.flags.fortifiedThisTurn = true;
        for (const th of Object.values(s.theaters)) {
          th.unsupplied = false;
          th.raidHits = 0;
        }
        reportLines.push('【防務搶修】全線強化陣地工事，本季未反制敵軍反撲 -40%、防線動搖歸零、穩定 +2。');
      } else if (order.targetId === 'emergency_requisition') {
        s.oil += 10; s.grain += 12; s.ammo += 10; s.stability -= 8;
        s.inflation = Math.round(s.inflation * 1.35);
        reportLines.push('【戰時強徵】+10 油 / +12 糧 / +10 彈，穩定 -8、通膨 +35%。');
      } else if (order.targetId === 'bread_ration_relief') {
        const prevInf = s.inflation;
        s.grain -= 10;
        s.stability += 12;
        s.troops += 5;
        s.inflation = Math.max(100, Math.round(s.inflation * 0.85));
        reportLines.push(`【放糧安民】消耗 10 糧，穩定 +12、兵力 +5 萬，平抑物價（通膨 ${prevInf} → ${s.inflation}，-15%）。`);
      } else if (order.targetId === 'doc_synthetic_oil') {
        s.ammo -= 6; s.stability -= 2; s.oil += 14;
        reportLines.push('【煤液化精煉】彈 -6 / 穩 -2 → 急得原油 +14。');
        this.addLog('專屬政令', '煤液化精煉調撥（原油 +14）', 'project');
      } else if (order.targetId === 'doc_total_levy') {
        const controlledCount = THEATERS_DATA.filter((d) => s.theaters[d.id]?.status === 'controlled').length;
        const extraScale = Math.min(6, Math.max(0, controlledCount - 1));
        const gOil = 10 + extraScale;
        const gGrain = 14 + extraScale;
        const gTroops = 8 + Math.floor(extraScale / 2);
        s.stability -= 6;
        s.oil += gOil;
        s.grain += gGrain;
        s.troops += gTroops;
        s.totalDead += 60;
        reportLines.push(`【焦土徵發】穩 -6、死難 +60 萬 → 急得原油 +${gOil}、存糧 +${gGrain}、兵力 +${gTroops} 萬。`);
        this.addLog('專屬政令', `佔領區焦土徵發（油 +${gOil} / 糧 +${gGrain} / 兵 +${gTroops} 萬）`, 'event');
      } else if (order.targetId === 'doc_heavy_barrage') {
        s.ammo -= 10;
        s.flags.heavyBarrageAppliedThisTurn = true;
        const targetIds = new Set();
        for (const uo of Object.values(s.unitOrders)) {
          if (['assault', 'blitz', 'siege'].includes(uo.action) && s.theaters[uo.targetId]?.status !== 'controlled') {
            targetIds.add(uo.targetId);
          }
        }
        for (const tid of targetIds) {
          barrageTargetsThisTurn.add(tid);
          const tObj = s.theaters[tid];
          if (tObj) tObj.softened = Math.min(48, (tObj.softened || 0) + 12);
        }
        const names = [...targetIds].map((id) => this.getLocationName(id)).join('、') || '無排定目標';
        reportLines.push(`【重砲預備齊射】彈 -10 → 對 ${names} 預先削防 +12%，關聯反撲傷害減半。`);
        this.addLog('專屬政令', `總參謀部重砲預備齊射（${names}）`, 'win');
      } else if (order.targetId === 'doc_black_market') {
        s.stability -= 4;
        s.inflation = Math.round(s.inflation * 1.15);
        s.oil += 10;
        s.ammo += 12;
        reportLines.push('【黑市走私】穩 -4、通膨 +15% → 直接採購原油 +10、硝石彈藥 +12。');
        this.addLog('專屬政令', '北洋／東南黑市走私（油 +10 / 彈 +12）', 'event');
      }
      this.sanitizeStateNumbers();
    }

    // 互斥軍工分支（排在國防工程前，使同季 2 LP 選「遠洋艦隊＋無畏艦」可立即套用 -45% 折減）
    for (const order of s.policyOrders) {
      if (order.kind !== 'branch') continue;
      const br = MILITARY_BRANCH_BY_ID[order.targetId];
      if (!br) continue;
      if (s.turn < br.unlockTurn || s.militaryBranch) continue;
      const effBr = this.getBranchEffectiveCost(br.id);
      const afford = this.checkCostAffordability(effBr, {
        includePlanned: false,
        actionName: br.name
      });
      if (!afford.ok) {
        reportLines.push(`【分支中止】${afford.reason}`);
        this.addLog('分支中止', `${br.name}：資源不足未能鎖定`, 'loss');
        continue;
      }
      s.oil -= effBr.oil;
      s.ammo -= effBr.ammo;
      s.stability -= effBr.stability;
      s.militaryBranch = br.id;
      this.sanitizeStateNumbers();
      reportLines.push(`【軍工分支鎖定】永久確立【${br.name}】！（互斥分支已永久鎖閉）`);
      this.addLog('軍工分支', `確立【${br.name}】`, 'project');
    }

    for (const order of s.policyOrders) {
      if (order.kind !== 'project') continue;
      const p = PROJECT_BY_ID[order.targetId];
      const curLv = s.projects[order.targetId] || 0;
      if (!p || curLv >= p.maxLevel) continue;
      const lv = p.levels[curLv];
      const eff = this.getProjectEffectiveCost(order.targetId, curLv);
      const afford = this.checkCostAffordability(eff, {
        includePlanned: false,
        actionName: p.shortName
      });
      if (!afford.ok) {
        reportLines.push(`【工程中止】${afford.reason}`);
        this.addLog('工程中止', `${p.shortName}：資源不足未能推進`, 'loss');
        continue;
      }
      s.oil -= eff.oil;
      s.ammo -= eff.ammo;
      s.stability -= eff.stability;
      s.projects[order.targetId] = curLv + 1;

      if (order.targetId === 'nitrogen_proj' && curLv + 1 >= 2) {
        s.flags.nitrogenDepleted = false;
        this.adjustFactionTrust({ military: 4, chamber: 3 });
      }
      if (order.targetId === 'blackstone_mine') {
        s.flags.blackstoneUnrest = true;
        s.flags.blackstoneResolved = true;
        if (s.runStats) s.runStats.usedBlackstone = true;
      }
      if (order.targetId === 'air_brigade' && !s.units.spec_victor.unlocked) {
        s.units.spec_victor.unlocked = true;
        s.units.spec_victor.location = 'HOME_BASE';
        s.units.spec_victor.strength = 100;
        reportLines.push('【新編軍團】「維克多空運魔導旅」成軍（副手康拉德·萊曼少校），可跨 600 km 空降作戰！');
        this.addLog('成軍', '維克多空運魔導旅登場（副手康拉德·萊曼少校）', 'project');
      }

      this.sanitizeStateNumbers();
      const discText = eff.discounted ? `（裝具產能折減 -${eff.discountPct}%）` : '';
      reportLines.push(`【工程推進】${p.name} 完工：${lv.label}${discText}。`);
      this.addLog('工程', `${p.name} 完工（${lv.label}）`, 'project');
    }

    // 2. 軍團指令排序：redeploy → defend → sabotage → siege → assault/blitz
    const PRIORITY = { redeploy: 1, defend: 2, sabotage: 3, siege: 4, blitz: 5, assault: 6 };
    const orderedUnits = Object.values(s.unitOrders).sort(
      (a, b) => (PRIORITY[a.action] || 9) - (PRIORITY[b.action] || 9)
    );
    const defendedTargetsThisTurn = new Set();
    const sabotagedSegmentsSucceeded = new Set();
    const siegedTargetsThisTurn = new Set();

    for (const order of orderedUnits) {
      const unit = s.units[order.unitId];
      const uDef = UNIT_BY_ID[order.unitId];
      if (!unit || !uDef || !unit.unlocked || unit.strength <= 0) continue;

      const preview = this.computeTacticPreview(order.unitId, order.action, order.targetId);
      if (!preview) continue;
      const fromLoc = unit.location;
      const fromCoords = this.getLocationCoords(fromLoc);
      const targetCoords = this.getLocationCoords(order.targetId);
      unitsActed.add(order.unitId);
      unit.lastAction = order.action;

      if (order.action === 'redeploy') {
        const grainStNow = this.getGrainStatus();
        const strCapNow = this.getUnitStrengthCap();
        s.oil -= preview.oilCost;
        unit.location = order.targetId;
        if (s.theaters[order.targetId]) s.theaters[order.targetId].raidHits = 0;

        if (!grainStNow.canRedeployHeal) {
          reportLines.push(`【調防（禁整補）】${uDef.shortName} 移駐${this.getLocationName(order.targetId)}，⚠ 存糧不足無法野戰整補（僅移防不回血）。`);
          playbackSteps.push({
            kind: 'redeploy',
            unitId: unit.id,
            fromCoords,
            toCoords: targetCoords,
            bounceBack: false,
            label: '移防（缺糧禁補）',
            tone: 'orange',
            sound: unit.id === 'spec_lucas' ? 'train' : 'stamp'
          });
        } else {
          const isHomeDest = Boolean(HOME_ANCHORS[order.targetId]);
          const baseHeal = (isHomeDest ? 24 : 18) + grainStNow.redeployHealBonus;
          const missing = Math.max(0, strCapNow - unit.strength);
          const wantHeal = Math.min(baseHeal, missing);
          const fullNeed = wantHeal > 0 ? Math.round((wantHeal / 6) * 10) / 10 : 0;
          let actualHeal = wantHeal;
          let troopCost = fullNeed;
          if (s.troops < fullNeed) {
            actualHeal = Math.min(wantHeal, Math.floor(Math.max(0, s.troops) * 6));
            troopCost = actualHeal > 0 ? Math.min(s.troops, Math.round((actualHeal / 6) * 10) / 10) : 0;
          }
          s.grain -= preview.grainCost;
          s.troops = Math.max(0, Math.round((s.troops - troopCost) * 10) / 10);
          unit.strength = clamp(unit.strength + actualHeal, 0, strCapNow);
          const shortNote = s.troops === 0 && actualHeal < wantHeal ? '（兵源耗盡等比縮減）' : '';
          reportLines.push(`【調防整補】${uDef.shortName} 進駐${this.getLocationName(order.targetId)}，消耗 ${troopCost} 萬兵力，戰力 +${actualHeal}（${unit.strength}/${strCapNow}）${shortNote}。`);
          playbackSteps.push({
            kind: 'redeploy',
            unitId: unit.id,
            fromCoords,
            toCoords: targetCoords,
            bounceBack: false,
            label: actualHeal > 0 ? `整補 +${actualHeal}` : '調防到位',
            tone: 'cyan',
            sound: unit.id === 'spec_lucas' ? 'train' : 'stamp'
          });
        }
        this.sanitizeStateNumbers();
        continue;
      }

      if (order.action === 'defend') {
        s.oil -= preview.oilCost;
        s.ammo -= preview.ammoCost;
        unit.location = order.targetId;
        defendedTargetsThisTurn.add(order.targetId);
        if (s.theaters[order.targetId]) s.theaters[order.targetId].raidHits = 0;
        reportLines.push(`【駐防攔截】${uDef.shortName} 固守${this.getLocationName(order.targetId)}戒備反撲。`);
        playbackSteps.push({
          kind: 'defend',
          unitId: unit.id,
          fromCoords,
          toCoords: targetCoords,
          bounceBack: false,
          label: '駐防戒備',
          tone: 'cyan',
          sound: 'stamp'
        });
        this.sanitizeStateNumbers();
        continue;
      }

      if (order.action === 'sabotage') {
        const rail = THEATER_RAIL_MAP[order.targetId];
        s.oil -= preview.oilCost;
        s.ammo -= preview.ammoCost;
        const won = this.rng() < preview.winChance;
        if (won && rail) {
          sabotagedSegmentsSucceeded.add(rail.segmentKey);
          s.railSabotage[rail.segmentKey] = {
            segmentKey: rail.segmentKey,
            turnsLeft: 2,
            coords: rail.coords,
            label: rail.label,
            theaterId: order.targetId,
            connectedTheaters: rail.connectedTheaters,
            strong: unit.id === 'spec_arnold'
          };
          const loss = unit.id === 'spec_arnold' ? 1 : 2;
          s.troops = Math.max(0, s.troops - loss);
          s.republicDead += loss;
          s.totalDead += loss * 4;
          unit.strength = Math.max(10, unit.strength - (unit.id === 'spec_arnold' ? 3 : 6));
          reportLines.push(`【炸橋成功】${uDef.shortName} 炸斷「${rail.label}」2 季！相連戰區陷入斷補（防禦 -${preview.sabotagePenalty}）。`);
          this.addLog('破襲', `${uDef.shortName} 炸斷「${rail.label}」`, 'win');
          playbackSteps.push({
            kind: 'sabotage',
            unitId: unit.id,
            fromCoords,
            toCoords: rail.coords,
            bounceBack: true,
            label: '斷橋失效!',
            tone: 'amber',
            sound: 'blast',
            outcome: 'siege'
          });
          combats.push({ theaterId: order.targetId, outcome: 'siege', coords: rail.coords, name: rail.label });
        } else {
          const loss = 2;
          s.troops = Math.max(0, s.troops - loss);
          s.republicDead += loss;
          s.totalDead += loss * 5;
          unit.strength = Math.max(0, unit.strength - 8);
          reportLines.push(`【破襲受挫】${uDef.shortName} 未能摧毀「${rail?.label || order.targetId}」。`);
          playbackSteps.push({
            kind: 'sabotage_fail',
            unitId: unit.id,
            fromCoords,
            toCoords: targetCoords,
            bounceBack: true,
            label: '破襲受挫',
            tone: 'red',
            sound: 'artillery',
            outcome: 'loss'
          });
          combats.push({ theaterId: order.targetId, outcome: 'loss', coords: targetCoords, name: preview.targetName });
        }
        this.sanitizeStateNumbers();
        continue;
      }

      if (order.action === 'siege') {
        const th = s.theaters[order.targetId];
        s.oil -= preview.oilCost;
        s.ammo -= preview.ammoCost;
        siegedTargetsThisTurn.add(order.targetId);

        let actualSoften = preview.softenGain;
        let siegeMisfired = false;
        if (preview.misfireRate > 0 && this.rng() < preview.misfireRate) {
          siegeMisfired = true;
          actualSoften = Math.floor(preview.softenGain * 0.5);
          unit.strength = Math.max(0, unit.strength - 10);
          s.ammo = Math.max(0, s.ammo - 3);
          s.flags.misfireRecentTurns = 2;
          if (s.runStats) s.runStats.misfireCount += 1;
          this.adjustFactionTrust({ military: -3, chamber: -2 });
          reportLines.push(`【圍城炸膛】${uDef.shortName} 長砲穩定器炸膛！本季削防減半（+${actualSoften}%）、彈 -3、戰力 -10。`);
          this.addLog('炸膛', `${uDef.shortName} 圍城長砲炸膛（彈 -3、戰力 -10）`, 'loss');
          playbackSteps.push({
            kind: 'misfire',
            unitId: unit.id,
            fromCoords,
            toCoords: fromCoords,
            label: '💥 圍城炸膛! 削防減半',
            tone: 'red',
            sound: 'blast',
            outcome: 'loss'
          });
        }

        if (th && th.status !== 'controlled') {
          th.softened = Math.min(48, th.softened + actualSoften);
        }
        siegeMagicExtra += 1;
        unit.strength = Math.max(siegeMisfired ? 0 : 10, unit.strength - 3);
        if (unit.strength === 0) unit.destroyed = true;
        s.totalDead += 12;
        s.republicDead += 1;
        reportLines.push(`【圍城斷水】${uDef.shortName} 封鎖${preview.targetName}，守軍削防 +${actualSoften}%（目前 ${th?.softened || 0}%）。`);
        this.addLog('圍城', `${uDef.shortName} 封鎖${preview.targetName}（削防 +${actualSoften}%）`, 'project');
        playbackSteps.push({
          kind: 'siege',
          unitId: unit.id,
          fromCoords,
          toCoords: targetCoords,
          bounceBack: true,
          label: `削防 +${actualSoften}%`,
          tone: 'amber',
          sound: 'artillery',
          outcome: 'siege',
          misfired: siegeMisfired
        });
        combats.push({ theaterId: order.targetId, outcome: 'siege', coords: targetCoords, name: preview.targetName });
        this.sanitizeStateNumbers();
        continue;
      }

      // 攻城指令：assault / blitz
      const def = THEATER_BY_ID[order.targetId];
      const th = s.theaters[order.targetId];
      if (!def || !th) continue;

      // 若同季前一支軍團已奪下此地，自動轉協同進駐避免浪費彈藥
      if (th.status === 'controlled') {
        unit.location = def.id;
        defendedTargetsThisTurn.add(def.id);
        reportLines.push(`【協同進駐】${uDef.shortName} 隨隊進駐已攻克之${def.name}。`);
        playbackSteps.push({
          kind: 'redeploy',
          unitId: unit.id,
          fromCoords,
          toCoords: targetCoords,
          bounceBack: false,
          label: '協同進駐',
          tone: 'green',
          sound: 'stamp'
        });
        continue;
      }

      s.oil -= preview.oilCost;
      s.ammo -= preview.ammoCost;
      this.sanitizeStateNumbers();

      // v3.9 穩定器炸膛實戰重創（assault 100% / blitz 45% 觸發條件已在 computeTacticPreview 計算）
      let effectiveWinChance = preview.winChance;
      let misfired = false;
      let misfireLoss = 0;
      const misfireChance = preview.misfireRate || 0;
      if (misfireChance > 0 && (order.action === 'assault' || order.action === 'blitz') && this.rng() < misfireChance) {
        misfired = true;
        effectiveWinChance = preview.osvirenTrap
          ? preview.winChance
          : clamp(preview.winChance - 0.15, 0.05, 0.95);
        misfireLoss = misfireChance >= 0.35 ? 5 : 3;
        s.troops = Math.max(0, s.troops - misfireLoss);
        s.republicDead += misfireLoss;
        s.totalDead += misfireLoss * 4;
        unit.strength = Math.max(0, unit.strength - 14);
        s.ammo = Math.max(0, s.ammo - 5);
        s.stability -= 3;
        s.flags.misfireRecentTurns = 2;
        if (s.runStats) s.runStats.misfireCount += 1;
        this.adjustFactionTrust({ military: -5, chamber: -3 });
        reportLines.push(`【穩定器炸膛】${uDef.shortName} 過載炸膛！本場勝率 -15%（${Math.round(effectiveWinChance * 100)}%）、彈 -5、戰力 -14、穩 -3、折損 ${misfireLoss} 萬（軍方 -5 / 商會 -3）。`);
        this.addLog('炸膛', `${uDef.shortName} 穩定器炸膛（勝率 -15%、彈 -5、戰力 -14）`, 'loss');
        playbackSteps.push({
          kind: 'misfire',
          unitId: unit.id,
          fromCoords,
          toCoords: fromCoords,
          label: '💥 穩定器炸膛! 勝率-15%',
          tone: 'red',
          sound: 'blast',
          outcome: 'loss'
        });
        this.sanitizeStateNumbers();
      }

      const effectiveWinPct = Math.round(effectiveWinChance * 100);
      const roll = this.rng();
      const won = roll < effectiveWinChance;
      const lossMult = won ? 0.78 : (order.action === 'blitz' ? 1.38 : 1.25);
      const troopLoss = preview.osvirenTrap && !won
        ? 12
        : Math.max(2, Math.round(preview.estLossTroops * lossMult));
      const strLoss = preview.osvirenTrap && !won
        ? 40
        : Math.max(4, Math.round(troopLoss * (won ? 1.25 : 1.9)));

      s.troops = Math.max(0, s.troops - troopLoss);
      unit.strength = Math.max(0, unit.strength - strLoss);
      if (unit.strength === 0) unit.destroyed = true;
      const civilMult = def.id === 'sofiavia' ? 22 : def.id === 'oslaiwen' ? 14 : 9;
      s.totalDead += troopLoss * civilMult;
      s.republicDead += troopLoss;

      if (won) {
        let lootText = '';
        if (order.action === 'blitz') {
          const isLucas = unit.id === 'spec_lucas';
          const chamberBonus = s.doctrine === 'doc_chamber' ? 4 : 0;
          if (s.oil <= s.grain) {
            const gOil = (isLucas ? 8 : 6) + chamberBonus;
            s.oil += gOil;
            lootText = `截獲 +${gOil} 油`;
          } else {
            const gGrain = (isLucas ? 10 : 8) + chamberBonus;
            s.grain += gGrain;
            lootText = `截獲 +${gGrain} 糧`;
          }
        }

        if (def.id === 'sofiavia' && th.siegeLayer === 0) {
          th.siegeLayer = 1;
          th.status = 'contested';
          th.softened = 0;
          reportLines.push(`【攻堅突破】${uDef.shortName} 撕開索菲維亞外圍防線（勝率 ${effectiveWinPct}%${lootText ? `，${lootText}` : ''}）！下季可決戰地下三層。`);
          this.addLog('捷報', `${uDef.shortName} 突破索菲維亞外圍`, 'win');
          playbackSteps.push({
            kind: order.action,
            unitId: unit.id,
            fromCoords,
            toCoords: targetCoords,
            bounceBack: true,
            label: lootText ? `突破! ${lootText}` : '突破!',
            tone: 'amber',
            sound: unit.id === 'spec_lucas' ? 'train' : 'artillery',
            outcome: 'siege',
            misfired,
            baseWinChance: preview.winChance,
            effectiveWinChance
          });
          combats.push({ theaterId: def.id, outcome: 'siege', coords: def.coords, name: def.name });
        } else {
          th.status = 'controlled';
          th.softened = 0;
          th.raidHits = 0;
          unit.location = def.id;
          let youthPlunderNote = '';
          if (s.doctrine === 'doc_youth') {
            s.oil += 6;
            s.grain += 6;
            youthPlunderNote = '・總體戰掠奪 +6 油 +6 糧';
          }
          if (def.id === 'sofiavia' && s.runStats && s.runStats.sofiaviaConqueredTurn === null) {
            s.runStats.sofiaviaConqueredTurn = turnExecuted;
          }
          if (def.id === 'osviren' && unit.id === 'spec_victor' && s.militaryBranch === 'branch_ocean_dreadnought' && s.runStats) {
            s.runStats.osvirenByVictor = true;
          }
          if (def.id === 'sofiavia') {
            th.siegeLayer = 2;
            s.magicThreat = 0;
            reportLines.push(`【決定性大捷】${uDef.shortName} 攻陷索菲維亞地下總部！四代魔法威脅徹底歸零！${lootText ? `（${lootText}）` : ''}${youthPlunderNote}`);
            this.addLog('大捷', `攻陷索菲維亞・四代威脅歸零`, 'win');
          } else if (def.id === 'osviren') {
            const airDropNote = unit.id === 'spec_victor' && s.militaryBranch === 'branch_ocean_dreadnought'
              ? '維克多空運魔導旅在遠洋破霧艦隊掩護下奇襲空降！'
              : '遠洋無畏艦隊轟開帝都灣！';
            reportLines.push(`【奇蹟陷落】${airDropNote}${uDef.shortName} 奪取奧斯維倫！${youthPlunderNote}`);
            this.addLog('大捷', `攻陷帝都奧斯維倫！`, 'win');
          } else if (def.id === 'alka') {
            reportLines.push(`【咽喉截斷】${uDef.shortName} 攻陷阿爾卡高原要塞！農帕西援索菲維亞鐵路命脈立刻斷裂（索菲維亞防禦 -24）！${youthPlunderNote}`);
            this.addLog('大捷', `攻陷阿爾卡・切斷農帕西援`, 'win');
          } else if (def.id === 'vyat') {
            reportLines.push(`【北境肅清】${uDef.shortName} 攻陷維亞特凍土核心！俄尼西亞退出戰場、西俄霜族游擊永久解除！${youthPlunderNote}`);
            this.addLog('大捷', `攻陷維亞特・俄尼西亞退出戰場`, 'win');
          } else if (def.id === 'klaiped') {
            reportLines.push(`【東段門戶】${uDef.shortName} 奪取克萊佩鐵路樞紐！烏利克地銘族支援斷絕，東方四代威脅每季增速減半！${youthPlunderNote}`);
            this.addLog('大捷', `奪取克萊佩・四代增速減半`, 'win');
          } else if (def.id === 'sarato') {
            reportLines.push(`【白石宮陷落】${uDef.shortName} 攻陷農帕帝國首都薩拉托！東部商道封鎖永久解除，大幅補給油糧！${youthPlunderNote}`);
            this.addLog('大捷', `攻陷白石宮薩拉托・瓦解農帕帝國！`, 'win');
          } else if (def.id === 'malvi') {
            reportLines.push(`【外海開通】${uDef.shortName} 奪取瑪爾維外海港群！恢復海外精煉油與硝石進口（+4 油 / +4 彈）！${youthPlunderNote}`);
            this.addLog('大捷', `奪取瑪爾維・外海航道暢通`, 'win');
          } else {
            reportLines.push(`【捷報】${uDef.shortName} 以「${preview.name}」奪取 ${def.name}（勝率 ${effectiveWinPct}%，折損 ${troopLoss} 萬${lootText ? `，${lootText}` : ''}${youthPlunderNote}）。`);
            this.addLog('捷報', `${uDef.shortName} 奪取 ${def.name}${lootText ? `・${lootText}` : ''}`, 'win');
          }
          if (def.id === 'dreva' || def.id === 'sefir' || def.id === 'sofiavia' || def.id === 'alka' || def.id === 'sarato') {
            this.adjustFactionTrust({ military: 4, youth: 3 });
          }
          // 煉獄 1v15：攻陷首座首都時觸發「首城震懾」補給獎勵，續戰另一座首都
          if (
            s.difficulty === 'inferno' &&
            (def.id === 'osviren' || def.id === 'sarato') &&
            !s.flags.infernoFirstCapitalBonusClaimed
          ) {
            const otherId = def.id === 'osviren' ? 'sarato' : 'osviren';
            if (s.theaters[otherId]?.status !== 'controlled') {
              s.flags.infernoFirstCapitalBonusClaimed = true;
              const bonus = this.getDifficultyMeta().firstCapitalBonus || { oil: 12, grain: 12, ammo: 12, stability: 10 };
              s.oil += bonus.oil;
              s.grain += bonus.grain;
              s.ammo += bonus.ammo;
              s.stability += bonus.stability;
              const otherName = otherId === 'sarato' ? '白石宮薩拉托' : '染柒帝都奧斯維倫';
              reportLines.push(`【首城震懾】攻陷首座敵都震懾十五國聯軍！獲戰略補給 +${bonus.oil} 油 / +${bonus.grain} 糧 / +${bonus.ammo} 彈 / +${bonus.stability} 穩，立刻續戰${otherName}！`);
              this.addLog('首城震懾', `獲 +${bonus.oil}油/+${bonus.grain}糧/+${bonus.ammo}彈/+${bonus.stability}穩，續戰${otherName}`, 'win');
            }
          }
          playbackSteps.push({
            kind: order.action,
            unitId: unit.id,
            fromCoords,
            toCoords: targetCoords,
            bounceBack: false,
            label: lootText ? `突破! ${lootText}` : '突破!',
            tone: 'green',
            sound: unit.id === 'spec_lucas' ? 'train' : 'artillery',
            outcome: 'win',
            misfired,
            baseWinChance: preview.winChance,
            effectiveWinChance
          });
          combats.push({ theaterId: def.id, outcome: 'win', coords: def.coords, name: def.name });
        }
      } else {
        if (preview.osvirenTrap) {
          s.stability -= 22;
          reportLines.push(`【帝都灣慘敗】缺乏 2 階無畏艦隊，${uDef.shortName} 遭 400mm 岸防砲與水雷全殲（折損 12 萬、穩定 -22）！`);
          this.addLog('慘敗', `帝都灣遠征慘敗（折損 12 萬、穩定 -22）`, 'loss');
        } else {
          th.softened = Math.min(48, th.softened + 8);
          s.stability -= 4;
          reportLines.push(`【攻堅受挫】${uDef.shortName} 進攻 ${def.name} 受阻（勝率 ${effectiveWinPct}%，折損 ${troopLoss} 萬，守軍削弱 +8%）。`);
          this.addLog('受挫', `${uDef.shortName} 攻 ${def.name} 受挫（損 ${troopLoss} 萬）`, 'loss');
        }
        playbackSteps.push({
          kind: order.action,
          unitId: unit.id,
          fromCoords,
          toCoords: targetCoords,
          bounceBack: true,
          label: preview.osvirenTrap ? '帝都灣慘敗!' : '受挫',
          tone: 'red',
          sound: 'artillery',
          outcome: 'loss',
          misfired,
          baseWinChance: preview.winChance,
          effectiveWinChance
        });
        combats.push({ theaterId: def.id, outcome: 'loss', coords: def.coords, name: def.name });
      }
      this.sanitizeStateNumbers();
    }

    // 3. 待命休整（耗 1 萬兵力且受存糧檔位影響）、陸權鋼鐵自動整補與損毀重組（耗 6 萬兵力）
    const grainStIdle = this.getGrainStatus();
    const curCap = this.getUnitStrengthCap();
    const baseIdleHeal = s.doctrine === 'doc_military' ? 10 : 6;
    const idleHeal = Math.round(baseIdleHeal * grainStIdle.idleHealMult);
    for (const uDef of UNITS_DATA) {
      const u = s.units[uDef.id];
      if (!u || !u.unlocked) continue;
      if (u.strength <= 0) {
        u.location = uDef.homeLocation;
        const usedTroops = Math.min(6, Math.max(0, s.troops));
        s.troops = Math.max(0, Math.round((s.troops - usedTroops) * 10) / 10);
        const rebuiltStr = usedTroops >= 6 ? 25 : Math.max(10, Math.round(10 + (usedTroops / 6) * 15));
        u.strength = Math.min(curCap, rebuiltStr);
        u.destroyed = false;
        reportLines.push(`【重組整補】${uDef.shortName} 退回本土重組完成（消耗 ${usedTroops} 萬兵力，戰力 ${u.strength}）。`);
      } else if (!unitsActed.has(uDef.id) && this.isFriendlyLocation(u.location)) {
        if (idleHeal > 0 && u.strength < curCap && s.troops >= 1) {
          s.troops = Math.max(0, Math.round((s.troops - 1) * 10) / 10);
          u.strength = clamp(u.strength + idleHeal, 0, curCap);
        }
      } else if (
        s.militaryBranch === 'branch_land_steel' &&
        unitsActed.has(uDef.id) &&
        (uDef.id === 'spec_lucas' || uDef.id === 'spec_arnold') &&
        u.strength > 0
      ) {
        const before = u.strength;
        u.strength = clamp(u.strength + 8, 0, curCap);
        if (u.strength > before) {
          reportLines.push(`【鋼鐵整補】${uDef.shortName} 戰後自動整補 +${u.strength - before} 戰力（${u.strength}）。`);
        }
      }
    }

    // 4. 重算補給與季度經濟收支
    this.recomputeSupply();
    const income = this.computeQuarterlyIncome();

    if (turnExecuted === 8 && s.projects.nitrogen_proj < 2) {
      s.flags.nitrogenDepleted = true;
      s.ammo -= 18;
      s.stability -= 6;
      reportLines.push('【硝石死線】天然硝石強制枯竭！彈藥 -18、穩定 -6、攻堅 -20%！請立即完工「特一號固氮」。');
      this.addLog('警報', '第 2 年 Q4 天然硝石枯竭！', 'loss');
    }

    s.oil += income.oil;
    s.grain += income.grain;
    s.ammo += income.ammo;
    s.stability += income.stability;
    if (s.theaters.sofiavia?.status !== 'controlled') {
      s.magicThreat += income.magicThreat + Math.min(2, siegeMagicExtra);
    }

    const recruit = income.recruit;
    s.troops += recruit;
    const baseDeadWan = 55 + turnExecuted * 8 + (s.grain <= 0 ? 180 : 0);
    s.totalDead += baseDeadWan;
    s.inflation = Math.round(s.inflation * income.inflationMult);

    // 內政與派系信任微調
    const indNow = this.normalizeIndustry();
    if (indNow.civil >= 30) {
      this.adjustFactionTrust({ technocrat: 2, chamber: 1 });
    } else if (indNow.civil < 15) {
      this.adjustFactionTrust({ technocrat: -2, chamber: -2 });
    }
    if (s.breadRation === 'generous') {
      this.adjustFactionTrust({ technocrat: 1, chamber: 1 });
    } else if (s.breadRation === 'extreme') {
      s.flags.extremeRationStreak = (s.flags.extremeRationStreak || 0) + 1;
      if (s.runStats) s.runStats.usedExtremeRation = true;
      this.adjustFactionTrust({ technocrat: -2, chamber: -1 });
    } else {
      s.flags.extremeRationStreak = 0;
    }
    if (income.inflationTier.chamberTrustDelta < 0) {
      this.adjustFactionTrust({ chamber: income.inflationTier.chamberTrustDelta });
    }
    if (s.stability < 35) {
      this.adjustFactionTrust({ chamber: -1 });
    }
    if (income.magicStage.trustDelta < 0) {
      this.adjustFactionTrust({ technocrat: income.magicStage.trustDelta, chamber: income.magicStage.trustDelta });
    }
    if ((s.flags.misfireRecentTurns || 0) > 0) {
      s.flags.misfireRecentTurns -= 1;
    }

    if (income.strikeActive) {
      reportLines.push(`【罷工警報】穩定度低於 ${this.getStrikeThreshold()}，後方軍工與糧產減產 35%！`);
    }

    // 飢荒紅線：全軍飢餓損耗（< 10 扣 6；<= 0 扣 10 且穩定額外 -10 已於 income 計算）
    if (s.grain < 10) {
      const starveLoss = s.grain <= 0 ? 10 : 6;
      for (const u of Object.values(s.units)) {
        if (!u || !u.unlocked || u.strength <= 0) continue;
        u.strength = Math.max(0, u.strength - starveLoss);
        if (u.strength === 0) u.destroyed = true;
      }
      reportLines.push(`【飢荒損耗】存糧跌破紅線（${Math.round(s.grain)}），所有存活軍團額外飢餓損耗戰力 -${starveLoss}${s.grain <= 0 ? '、國內穩定 -10' : ''}！`);
      this.addLog('飢荒', `全軍飢餓損耗戰力 -${starveLoss}`, 'loss');
    }

    // 四代魔法 Stage 2 / Stage 3：每季觸發「折界空間過壓／坍縮試射」
    const magicStageAfter = this.getMagicThreatStage();
    if (s.theaters.sofiavia?.status !== 'controlled' && magicStageAfter.stage >= 2) {
      const eastSouthUnits = Object.values(s.units)
        .filter((u) => {
          if (!u || !u.unlocked || u.strength <= 0 || HOME_ANCHORS[u.location]) return false;
          const thDef = THEATER_BY_ID[u.location];
          return thDef && (thDef.front === 'east' || thDef.front === 'south');
        })
        .sort((a, b) => b.strength - a.strength);
      const controlledES = [...THEATERS_DATA]
        .reverse()
        .find((d) => (d.front === 'east' || d.front === 'south') && s.theaters[d.id]?.status === 'controlled');
      const anyFrontUnits = Object.values(s.units)
        .filter((u) => u && u.unlocked && u.strength > 0 && !HOME_ANCHORS[u.location])
        .sort((a, b) => b.strength - a.strength);
      let targetUnit = eastSouthUnits[0] || null;
      let strikeLocId = targetUnit ? targetUnit.location : (controlledES ? controlledES.id : null);
      if (!strikeLocId) {
        targetUnit = anyFrontUnits[0] || null;
        strikeLocId = targetUnit ? targetUnit.location : 'HOME_EAST';
      }
      const strikeCoords = this.getLocationCoords(strikeLocId);
      const strLoss = magicStageAfter.strikeStrLoss;
      const troopLoss = magicStageAfter.strikeTroopLoss;
      const stabLoss = magicStageAfter.strikeStabLoss;

      if (targetUnit) {
        targetUnit.strength = Math.max(0, targetUnit.strength - strLoss);
        if (targetUnit.strength === 0) targetUnit.destroyed = true;
      }
      s.troops = Math.max(0, s.troops - troopLoss);
      s.republicDead += troopLoss;
      s.totalDead += 25;
      s.stability -= stabLoss;

      const targetDesc = targetUnit ? `${UNIT_BY_ID[targetUnit.id]?.shortName || targetUnit.id}` : this.getLocationName(strikeLocId);
      const stageTag = magicStageAfter.stage >= 3 ? '折界空間坍縮試射' : '折界空間過壓試射';
      reportLines.push(`【${stageTag}】東方四代試射鎖定「${targetDesc}」！（${targetUnit ? `戰力 -${strLoss}、` : ''}兵力 -${troopLoss} 萬、穩定 -${stabLoss}、死難 +25 萬）`);
      this.addLog('折界試射', `${targetDesc}遭四代試射（戰力 -${strLoss} / 兵 -${troopLoss} 萬）`, 'loss');
      playbackSteps.push({
        kind: 'magic_strike',
        unitId: targetUnit ? targetUnit.id : null,
        fromCoords: strikeCoords,
        toCoords: strikeCoords,
        label: targetUnit ? `⚡ 折界試射! 戰力-${strLoss}` : `⚡ 折界空間坍縮! 穩-${stabLoss}`,
        tone: 'purple',
        sound: 'alarm',
        outcome: 'magic'
      });
      combats.push({ theaterId: strikeLocId, outcome: 'magic', coords: strikeCoords, name: stageTag });
    }
    this.sanitizeStateNumbers();

    // 5. 結算本季敵軍意圖（檢驗戰區失守瓦解、破襲斷援、駐防攔截、圍城壓制與實戰反推奪城）
    const fortMult = s.flags.fortifiedThisTurn ? 0.6 : 1.0;
    const doctrineRaidMult = s.doctrine === 'doc_youth' ? 1.15 : 1.0;
    const manpowerRaidMult = this.getManpowerStatus().enemyRaidMult;
    for (const intent of s.enemyIntents) {
      const targetCoords = this.getLocationCoords(intent.targetId);

      if (
        intent.kind === 'federation_north_raid' &&
        (s.theaters.osviren?.status === 'controlled' || (s.projects.dreadnought_fleet || 0) >= 2)
      ) {
        reportLines.push(`【北洋破封】我方遠洋無畏艦隊／帝都陷落瓦解聯邦封鎖，「${intent.label}」徹底退卻！`);
        this.addLog('反制', `「${intent.label}」遭無畏艦破封退卻`, 'win');
        playbackSteps.push({
          kind: 'enemy_sabotaged',
          fromCoords: intent.sourceCoords,
          toCoords: targetCoords,
          label: '無畏艦破封!',
          tone: 'cyan',
          sound: 'artillery',
          outcome: 'win'
        });
        continue;
      }

      if (
        intent.kind === 'nongpa_plateau_push' &&
        (s.theaters.alka?.status === 'controlled' || s.theaters.sarato?.status === 'controlled')
      ) {
        reportLines.push(`【斷援失效】阿爾卡／薩拉托失守，敵軍「${intent.label}」立刻失去高原鐵路支撐而失效！`);
        this.addLog('反制', `「${intent.label}」斷援失效`, 'win');
        playbackSteps.push({
          kind: 'enemy_sabotaged',
          fromCoords: intent.sourceCoords,
          toCoords: targetCoords,
          label: '斷援失效!',
          tone: 'green',
          sound: 'blast',
          outcome: 'win'
        });
        continue;
      }

      if (intent.kind === 'russ_partisan' && s.theaters.vyat?.status === 'controlled') {
        reportLines.push(`【俄軍退戰失效】維亞特陷落，敵軍「${intent.label}」全面解散！`);
        this.addLog('反制', `「${intent.label}」俄軍退戰失效`, 'win');
        playbackSteps.push({
          kind: 'enemy_sabotaged',
          fromCoords: intent.sourceCoords,
          toCoords: targetCoords,
          label: '俄軍退戰!',
          tone: 'green',
          sound: 'stamp',
          outcome: 'win'
        });
        continue;
      }

      if (intent.sourceId && !HOME_ANCHORS[intent.sourceId] && s.theaters[intent.sourceId]?.status === 'controlled') {
        reportLines.push(`【來源失守瓦解】${this.getLocationName(intent.sourceId)}已為我軍控制，敵軍「${intent.label}」瓦解！`);
        this.addLog('反制', `「${intent.label}」來源失守瓦解`, 'win');
        playbackSteps.push({
          kind: 'enemy_sabotaged',
          fromCoords: intent.sourceCoords,
          toCoords: targetCoords,
          label: '反撲瓦解!',
          tone: 'green',
          sound: 'stamp',
          outcome: 'win'
        });
        continue;
      }

      const sabCut =
        intent.railSegmentKey &&
        (sabotagedSegmentsSucceeded.has(intent.railSegmentKey) ||
          (s.railSabotage[intent.railSegmentKey]?.turnsLeft > 0));

      if (sabCut) {
        reportLines.push(`【斷援失效】敵軍「${intent.label}」因補給線遭炸斷而徹底失效！`);
        this.addLog('反制', `「${intent.label}」斷援失效`, 'win');
        playbackSteps.push({
          kind: 'enemy_sabotaged',
          fromCoords: intent.sourceCoords,
          toCoords: targetCoords,
          label: '斷援失效!',
          tone: 'green',
          sound: 'blast',
          outcome: 'win'
        });
        continue;
      }

      if (defendedTargetsThisTurn.has(intent.targetId)) {
        const srcTh = intent.sourceId ? s.theaters[intent.sourceId] : null;
        if (srcTh && srcTh.status !== 'controlled') {
          srcTh.softened = Math.min(48, srcTh.softened + 6);
        }
        const defenderOrder = orderedUnits.find((o) => o.action === 'defend' && o.targetId === intent.targetId);
        const isHawk = defenderOrder?.unitId === 'army_west';
        if (defenderOrder && s.units[defenderOrder.unitId]) {
          s.units[defenderOrder.unitId].strength = Math.max(10, s.units[defenderOrder.unitId].strength - (isHawk ? 3 : 5));
        }
        reportLines.push(
          intent.kind === 'federation_north_raid'
            ? `【已攔截】駐防部隊成功化解「${intent.label}」，逼退聯邦艦隊。`
            : `【已攔截】駐防部隊成功化解「${intent.label}」，反傷敵軍來源（削弱 +6%）。`
        );
        this.addLog('攔截', `化解「${intent.label}」`, 'win');
        playbackSteps.push({
          kind: 'enemy_blocked',
          fromCoords: intent.sourceCoords,
          toCoords: targetCoords,
          label: '已攔截!',
          tone: 'cyan',
          sound: 'stamp',
          outcome: 'win'
        });
        continue;
      }

      // 敵軍反撲命中
      const suppressed = siegedTargetsThisTurn.has(intent.sourceId) || siegedTargetsThisTurn.has(intent.targetId);
      const barrageMult =
        barrageTargetsThisTurn.has(intent.sourceId) || barrageTargetsThisTurn.has(intent.targetId) ? 0.5 : 1.0;
      const newFleetHalfMult =
        intent.kind === 'federation_north_raid' && !intent.halvedByFleet && (s.projects.dreadnought_fleet || 0) >= 1
          ? 0.5
          : 1.0;
      const dmgMult = fortMult * (suppressed ? 0.45 : 1.0) * doctrineRaidMult * barrageMult * manpowerRaidMult * newFleetHalfMult;
      const ammoHit = Math.round((intent.damage.ammo || 0) * dmgMult);
      const oilHit = Math.round((intent.damage.oil || 0) * dmgMult);
      const grainHit = Math.round((intent.damage.grain || 0) * dmgMult);
      const stabHit = Math.round((intent.damage.stability || 0) * dmgMult);
      const troopHit = Math.round((intent.damage.troops || 0) * dmgMult);
      const magicHit = intent.isReinforce && s.theaters.sofiavia?.status !== 'controlled'
        ? Math.max(0, Math.round((intent.damage.magicThreat || 0) * dmgMult))
        : 0;

      s.ammo -= ammoHit;
      s.oil -= oilHit;
      s.grain -= grainHit;
      s.stability -= stabHit;
      s.troops = Math.max(0, s.troops - troopHit);
      s.republicDead += troopHit;
      s.totalDead += troopHit * 7 + (magicHit > 0 ? 15 : 0);
      if (magicHit > 0) s.magicThreat += magicHit;

      const targetTh = s.theaters[intent.targetId];
      if (targetTh) targetTh.underAttack = true;

      const lossParts = [];
      if (oilHit > 0) lossParts.push(`油 -${oilHit}`);
      if (grainHit > 0) lossParts.push(`糧 -${grainHit}`);
      if (ammoHit > 0) lossParts.push(`彈 -${ammoHit}`);
      if (stabHit > 0) lossParts.push(`穩 -${stabHit}`);
      if (troopHit > 0) lossParts.push(`損 ${troopHit} 萬`);
      if (magicHit > 0) lossParts.push(`四代 +${magicHit}%`);

      // v3.8 敵軍實戰反推奪城判定
      const canRecapture =
        !intent.isReinforce &&
        !intent.isBlockade &&
        !suppressed &&
        !s.flags.fortifiedThisTurn &&
        targetTh &&
        targetTh.status === 'controlled' &&
        !HOME_ANCHORS[intent.targetId];

      let capturedByEnemy = false;
      if (canRecapture) {
        const stationedUnits = Object.values(s.units).filter(
          (u) => u && u.unlocked && u.strength > 0 && u.location === intent.targetId
        );
        if (stationedUnits.length > 0) {
          for (const su of stationedUnits) {
            su.strength = Math.max(5, su.strength - 5);
          }
          reportLines.push(`【敵軍反撲・駐軍死守】${intent.label}命中（${lossParts.join(' / ')}）；駐軍死守擋下反推（戰力 -5）。`);
          this.addLog('反撲', `${intent.label}（駐軍死守擋下反推，${lossParts.join('、')}）`, 'loss');
        } else if (targetTh.unsupplied === true || (targetTh.raidHits || 0) >= 1) {
          capturedByEnemy = true;
          if (intent.targetId === 'sofiavia') {
            targetTh.status = 'contested';
            targetTh.siegeLayer = 1;
            targetTh.raidHits = 0;
            targetTh.softened = 0;
            s.magicThreat = Math.max(45, clamp(s.magicThreat, 0, 100));
          } else {
            targetTh.status = 'enemy';
            targetTh.raidHits = 0;
            targetTh.softened = 0;
          }
          if (s.runStats) s.runStats.theatersLostCount += 1;
          s.stability -= 5;
          this.recomputeSupply();
          const lostName = this.getLocationName(intent.targetId);
          const extraMsg = intent.targetId === 'sofiavia' ? '，四代威脅跳回 45% 並重啟！' : '，相連突出部補給重算！';
          reportLines.push(`【失守！敵軍反推】無人駐守之【${lostName}】遭「${intent.label}」反推奪回（${lossParts.join(' / ')} / 穩定 -5${extraMsg}）。`);
          this.addLog('失守', `【${lostName}】遭敵軍反推奪回（穩定 -5）`, 'loss');
          playbackSteps.push({
            kind: 'theater_lost',
            fromCoords: intent.sourceCoords,
            toCoords: targetCoords,
            label: '失守! 敵軍反推',
            tone: 'red',
            sound: 'alarm',
            outcome: 'loss'
          });
          combats.push({ theaterId: intent.targetId, outcome: 'loss', coords: targetCoords, name: `失守・${lostName}` });
        } else {
          targetTh.raidHits = Math.min(2, (targetTh.raidHits || 0) + 1);
          const targetName = this.getLocationName(intent.targetId);
          reportLines.push(`【敵軍反撲】${intent.label}命中（${lossParts.join(' / ')}）。⚠ 【${targetName}】防線動搖（1/2），下季再漏防將遭敵軍反推奪回！`);
          this.addLog('防線動搖', `【${targetName}】遭反撲動搖（1/2）`, 'loss');
        }
      } else {
        reportLines.push(`【敵軍反撲${suppressed ? '·圍城壓制' : ''}】${intent.label}命中（${lossParts.join(' / ')}）。`);
        this.addLog('反撲', `${intent.label}（${lossParts.join('、')}）`, 'loss');
      }

      if (!capturedByEnemy) {
        playbackSteps.push({
          kind: 'enemy_raid',
          fromCoords: intent.sourceCoords,
          toCoords: targetCoords,
          label: suppressed ? '反撲受壓' : '遭反撲!',
          tone: 'orange',
          sound: 'alarm',
          outcome: 'ai'
        });
        combats.push({ theaterId: intent.targetId, outcome: 'ai', coords: targetCoords, name: intent.label });
      }
    }

    // 6. 鐵路破襲倒數遞減（含當季新建，共精準阻斷 2 季：第 N 季與第 N+1 季有效，第 N+2 季恢復通行）
    for (const [segKey, sab] of Object.entries(s.railSabotage)) {
      sab.turnsLeft -= 1;
      if (sab.turnsLeft <= 0) {
        delete s.railSabotage[segKey];
      }
    }

    // 連續零穩定計數
    this.sanitizeStateNumbers();
    if (s.stability <= 0) s.flags.zeroStabilityStreak += 1;
    else s.flags.zeroStabilityStreak = 0;

    s.lastDeltas = {
      oil: Math.round(s.oil - prevSnapshot.oil),
      grain: Math.round(s.grain - prevSnapshot.grain),
      ammo: Math.round(s.ammo - prevSnapshot.ammo),
      stability: Math.round(s.stability - prevSnapshot.stability),
      magicThreat: Math.round(s.magicThreat - prevSnapshot.magicThreat)
    };

    s.lastPlaybackSteps = playbackSteps;
    if (combats.length > 0) {
      s.combatEventId += 1;
      s.recentCombats = combats;
    } else {
      s.recentCombats = [];
    }

    if (reportLines.length === 0) {
      reportLines.push('本季前線無重大推進，總署按配額完成例行調度。');
    }

    s.lastReport = {
      turn: turnExecuted,
      turnLabel: formatTurnLabel(turnExecuted),
      lines: reportLines,
      deltas: { ...s.lastDeltas },
      troops: s.troops,
      totalDead: s.totalDead
    };

    const ended = this.checkEndings(true);
    if (ended) {
      s.unitOrders = {};
      s.policyOrders = [];
      s.enemyIntents = [];
      return { ok: true, ending: ended, report: s.lastReport, playbackSteps };
    }

    // 推進下一季
    s.turn += 1;
    s.unitOrders = {};
    s.policyOrders = [];
    this.recomputeSupply();
    this.generateEnemyIntents();
    this.enqueueTurnEvents(s.turn);
    this.syncActiveParliamentVote();

    return { ok: true, ending: null, report: s.lastReport, playbackSteps };
  }

  dismissLastReport() {
    this.state.lastReport = null;
  }

  // v3.8 純資料序列化與安全還原（eventQueue 僅序列化為 eventQueueIds，嚴禁含函式）
  serializeState() {
    const s = this.state;
    const pureState = {
      difficulty: s.difficulty,
      turn: s.turn,
      maxTurns: s.maxTurns,
      oil: s.oil,
      grain: s.grain,
      ammo: s.ammo,
      stability: s.stability,
      magicThreat: s.magicThreat,
      magicThreatRevealed: Boolean(s.magicThreatRevealed),
      troops: s.troops,
      totalDead: s.totalDead,
      republicDead: s.republicDead,
      inflation: s.inflation,
      doctrine: s.doctrine || null,
      militaryBranch: s.militaryBranch || null,
      runStats: { ...(s.runStats || {}) },
      industry: { ...this.normalizeIndustry() },
      breadRation: s.breadRation,
      parliament: JSON.parse(JSON.stringify(s.parliament || {})),
      unitOrders: JSON.parse(JSON.stringify(s.unitOrders || {})),
      policyOrders: JSON.parse(JSON.stringify(s.policyOrders || [])),
      railSabotage: JSON.parse(JSON.stringify(s.railSabotage || {})),
      enemyIntents: JSON.parse(JSON.stringify(s.enemyIntents || [])),
      units: JSON.parse(JSON.stringify(s.units || {})),
      theaters: JSON.parse(JSON.stringify(s.theaters || {})),
      projects: JSON.parse(JSON.stringify(s.projects || {})),
      flags: JSON.parse(JSON.stringify(s.flags || {})),
      pendingEnding: s.pendingEnding || null,
      eventQueueIds: (s.eventQueue || []).map((c) => (typeof c === 'string' ? c : c?.id)).filter(Boolean),
      triggeredEvents: JSON.parse(JSON.stringify(s.triggeredEvents || {})),
      eventCooldowns: JSON.parse(JSON.stringify(s.eventCooldowns || {})),
      logs: JSON.parse(JSON.stringify((s.logs || []).slice(0, 60))),
      lastReport: s.lastReport ? JSON.parse(JSON.stringify(s.lastReport)) : null,
      ending: s.ending ? JSON.parse(JSON.stringify(s.ending)) : null,
      combatEventId: num(s.combatEventId, 0),
      recentCombats: JSON.parse(JSON.stringify(s.recentCombats || [])),
      lastDeltas: JSON.parse(JSON.stringify(s.lastDeltas || { oil: 0, grain: 0, ammo: 0, stability: 0, magicThreat: 0 }))
    };
    return {
      version: 39,
      savedAt: Date.now(),
      state: pureState
    };
  }

  loadSerializedState(raw) {
    try {
      const payload = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!payload || typeof payload !== 'object' || (payload.version !== 38 && payload.version !== 39) || !payload.state || typeof payload.state !== 'object') {
        this.reset('standard');
        return { ok: false, reason: '存檔格式不符或版本過舊，已安全重開新局。' };
      }
      const saved = payload.state;
      const diff = GAME_DIFFICULTIES[saved.difficulty] ? saved.difficulty : 'standard';
      this.reset(diff);
      const s = this.state;

      const copyNums = ['turn', 'maxTurns', 'oil', 'grain', 'ammo', 'stability', 'magicThreat', 'troops', 'totalDead', 'republicDead', 'inflation', 'combatEventId'];
      for (const k of copyNums) {
        if (Number.isFinite(saved[k])) s[k] = saved[k];
      }
      s.turn = Math.max(1, Math.min(24, Math.round(num(s.turn, 1))));
      s.maxTurns = 24;
      s.magicThreatRevealed = Boolean(saved.magicThreatRevealed);
      s.doctrine = saved.doctrine && RULING_DOCTRINE_BY_ID[saved.doctrine] ? saved.doctrine : null;
      s.militaryBranch = saved.militaryBranch && MILITARY_BRANCH_BY_ID[saved.militaryBranch] ? saved.militaryBranch : null;
      s.breadRation = BREAD_RATION_BY_ID[saved.breadRation] ? saved.breadRation : 'standard';
      s.pendingEnding = typeof saved.pendingEnding === 'string' ? saved.pendingEnding : null;

      if (saved.runStats && typeof saved.runStats === 'object') {
        s.runStats = { ...s.runStats, ...saved.runStats };
      }
      if (saved.industry && typeof saved.industry === 'object') {
        s.industry = { ...s.industry, ...saved.industry };
      }
      if (saved.theaters && typeof saved.theaters === 'object') {
        for (const def of THEATERS_DATA) {
          if (saved.theaters[def.id] && typeof saved.theaters[def.id] === 'object') {
            s.theaters[def.id] = {
              ...s.theaters[def.id],
              ...saved.theaters[def.id],
              id: def.id
            };
          }
        }
      }
      if (saved.units && typeof saved.units === 'object') {
        for (const uDef of UNITS_DATA) {
          if (saved.units[uDef.id] && typeof saved.units[uDef.id] === 'object') {
            s.units[uDef.id] = {
              ...s.units[uDef.id],
              ...saved.units[uDef.id],
              id: uDef.id
            };
          }
        }
      }
      if (saved.projects && typeof saved.projects === 'object') {
        for (const p of PROJECTS_DATA) {
          if (Number.isFinite(saved.projects[p.id])) {
            s.projects[p.id] = clamp(Math.round(saved.projects[p.id]), 0, p.maxLevel);
          }
        }
      }
      if (saved.flags && typeof saved.flags === 'object') {
        s.flags = { ...s.flags, ...saved.flags };
      }
      if (saved.parliament && typeof saved.parliament === 'object') {
        s.parliament = {
          ...s.parliament,
          ...saved.parliament,
          seats: { ...s.parliament.seats, ...(saved.parliament.seats || {}) },
          trust: { ...s.parliament.trust, ...(saved.parliament.trust || {}) }
        };
      }
      if (saved.unitOrders && typeof saved.unitOrders === 'object') {
        s.unitOrders = { ...saved.unitOrders };
      }
      if (Array.isArray(saved.policyOrders)) {
        s.policyOrders = saved.policyOrders.filter((o) => o && typeof o === 'object' && o.kind && o.targetId);
      }
      if (saved.railSabotage && typeof saved.railSabotage === 'object') {
        s.railSabotage = { ...saved.railSabotage };
      }
      if (Array.isArray(saved.enemyIntents)) {
        s.enemyIntents = saved.enemyIntents.filter((i) => i && typeof i === 'object' && i.targetId);
      }
      if (saved.triggeredEvents && typeof saved.triggeredEvents === 'object') {
        s.triggeredEvents = { ...saved.triggeredEvents };
      }
      if (saved.eventCooldowns && typeof saved.eventCooldowns === 'object') {
        s.eventCooldowns = { ...saved.eventCooldowns };
      }
      if (Array.isArray(saved.logs)) {
        s.logs = saved.logs.slice(0, 60);
      }
      s.lastReport = saved.lastReport && typeof saved.lastReport === 'object' ? saved.lastReport : null;
      s.ending = saved.ending && typeof saved.ending === 'object' ? saved.ending : null;
      s.recentCombats = Array.isArray(saved.recentCombats) ? saved.recentCombats : [];
      if (saved.lastDeltas && typeof saved.lastDeltas === 'object') {
        s.lastDeltas = { ...s.lastDeltas, ...saved.lastDeltas };
      }
      s.lastPlaybackSteps = [];

      // 依 EVENT_CARD_BY_ID 還原完整事件卡物件（保留 choices[].apply 函式）
      const qIds = Array.isArray(saved.eventQueueIds) ? saved.eventQueueIds : [];
      s.eventQueue = qIds.map((id) => EVENT_CARD_BY_ID[id]).filter(Boolean);

      this.sanitizeStateNumbers();
      this.recomputeSupply();
      this.syncActiveParliamentVote();
      return { ok: true, turn: s.turn, turnLabel: formatTurnLabel(s.turn) };
    } catch {
      this.reset('standard');
      return { ok: false, reason: '存檔損毀無法解析，已安全重開新局。' };
    }
  }

  // 產出給 scene.js setGameVisualState() 使用的純資料視覺快照
  getVisualState(selectedUnitId = null, opts = {}) {
    const s = this.state;
    const activeSelId =
      selectedUnitId && s.units[selectedUnitId]?.unlocked && s.units[selectedUnitId]?.strength > 0
        ? selectedUnitId
        : null;
    const reach = activeSelId
      ? this.getReachableTargetsForUnit(activeSelId)
      : { friendly: [], enemy: [], sabotageOnly: [] };

    const plannedTargetIds = new Set(Object.values(s.unitOrders).map((o) => o.targetId));

    const theaters = THEATERS_DATA.map((def) => {
      const th = s.theaters[def.id];
      const reachableGlobal = this.isTheaterReachable(def.id);
      const reachableForSelected = activeSelId
        ? reach.enemy.includes(def.id) || reach.friendly.includes(def.id) || reach.sabotageOnly.includes(def.id)
        : reachableGlobal;
      const planned = plannedTargetIds.has(def.id);
      const cutOff = this.isTheaterCutOffBySabotage(def.id, true);
      const preview = activeSelId
        ? (this.getAvailableActionsForTarget(activeSelId, def.id)[0] || null)
        : null;

      let visualState = 'locked';
      if (th.underAttack || (th.status === 'controlled' && (th.raidHits || 0) >= 1)) visualState = 'underAttack';
      else if (planned) visualState = 'planned';
      else if (th.status === 'controlled') visualState = 'controlled';
      else if (def.id === 'sofiavia' && th.siegeLayer >= 1) visualState = 'siege';
      else if (reachableForSelected) visualState = 'reachable';

      return {
        id: def.id,
        name: def.name,
        shortName: def.shortName,
        front: def.front,
        coords: def.coords,
        isNaval: def.isNaval,
        status: th.status,
        siegeLayer: th.siegeLayer,
        softened: th.softened,
        raidHits: th.raidHits || 0,
        unsupplied: th.unsupplied,
        underAttack: th.underAttack,
        cutOff,
        reachable: reachableGlobal,
        reachableForSelected,
        planned,
        visualState,
        preview,
        unreachableReason: !reachableForSelected && th.status !== 'controlled'
          ? this.getUnreachableReason(def.id, activeSelId)
          : null,
        yields: def.yields,
        desc: def.desc
      };
    });

    const homeNodes = HOME_ANCHOR_IDS.map((hid) => {
      const h = HOME_ANCHORS[hid];
      return {
        id: h.id,
        name: h.name,
        shortName: h.shortName,
        coords: h.coords,
        isHome: true,
        reachableForSelected: activeSelId ? reach.friendly.includes(h.id) : false
      };
    });

    const units = UNITS_DATA.map((def) => {
      const u = s.units[def.id];
      const order = s.unitOrders[def.id] || null;
      return {
        ...def,
        location: u.location,
        coords: this.getLocationCoords(u.location),
        locationName: this.getLocationName(u.location),
        strength: u.strength,
        unlocked: u.unlocked,
        destroyed: u.destroyed,
        order,
        selected: def.id === activeSelId
      };
    });

    // 本季已指派軍團指令之 3D 預覽弧線
    const plannedArcs = Object.values(s.unitOrders).map((o) => {
      const u = s.units[o.unitId];
      const from = this.getLocationCoords(u.location);
      const rail = o.action === 'sabotage' ? THEATER_RAIL_MAP[o.targetId] : null;
      const to = rail ? rail.coords : this.getLocationCoords(o.targetId);
      return {
        id: `plan-${o.unitId}`,
        unitId: o.unitId,
        action: o.action,
        targetId: o.targetId,
        from,
        to,
        kind: o.unitId === 'spec_victor'
          ? 'air'
          : o.action === 'sabotage'
            ? 'sabotage'
            : o.action === 'siege'
              ? 'siege'
              : o.action === 'defend' || o.action === 'redeploy'
                ? 'move'
                : 'land'
      };
    });

    // 合併現存破襲與本季排程破襲，即時呈現 3D 鐵路紅叉
    const sabotageMarkers = Object.values(s.railSabotage).map((sab) => ({
      ...sab,
      planned: false
    }));
    for (const o of Object.values(s.unitOrders)) {
      if (o.action !== 'sabotage') continue;
      const r = THEATER_RAIL_MAP[o.targetId];
      if (!r || sabotageMarkers.some((x) => x.segmentKey === r.segmentKey)) continue;
      sabotageMarkers.push({
        segmentKey: r.segmentKey,
        coords: r.coords,
        label: r.label,
        turnsLeft: 2,
        planned: true
      });
    }

    // 16 國板塊即時控制染色狀態
    const plateStates = {};
    for (const nid of ALL_NATION_IDS) {
      if (nid === 'lianggusi') plateStates[`${nid}:0`] = { status: 'core', height: 1.65 };
      else plateStates[`${nid}:0`] = { status: 'native', height: 1.0 };
    }
    for (let i = 0; i < 5; i++) {
      plateStates[`empire:${i}`] = { status: 'native', height: i === 2 ? 1.0 : 1.05 };
    }
    if (s.theaters.oslaiwen?.status === 'controlled') plateStates['rilef:0'] = { status: 'contested', height: 1.2 };
    if (s.theaters.rilef_east?.status === 'controlled') plateStates['rilef:0'] = { status: 'occupied', height: 1.38 };
    if (s.theaters.west_russ?.status === 'controlled') plateStates['russ:0'] = { status: 'ceded-partial', height: 1.12 };
    if (s.theaters.vyat?.status === 'controlled') plateStates['russ:0'] = { status: 'occupied', height: 1.38 };
    if (s.theaters.alka?.status === 'controlled') plateStates['ansas:0'] = { status: 'occupied', height: 1.38 };
    if (s.theaters.kals?.status === 'controlled') plateStates['nanbanshi:0'] = { status: 'occupied', height: 1.38 };
    if (s.theaters.klaiped?.status === 'controlled') plateStates['ulikedi:0'] = { status: 'occupied', height: 1.38 };
    if (s.theaters.sarato?.status === 'controlled') plateStates['nongpa:0'] = { status: 'occupied', height: 1.38 };
    if (s.theaters.valen_virot?.status === 'controlled') {
      plateStates['huajia:0'] = { status: 'occupied', height: 1.34 };
      plateStates['hupeng:0'] = { status: 'occupied', height: 1.34 };
    }
    if (s.theaters.malvi?.status === 'controlled') plateStates['ranan:0'] = { status: 'occupied', height: 1.34 };
    if (s.theaters.heiquan?.status === 'controlled') plateStates['vitifania:0'] = { status: 'contested', height: 1.18 };
    if (s.theaters.sofiavia?.status === 'controlled') plateStates['vitifania:0'] = { status: 'occupied', height: 1.38 };
    else if (s.theaters.sofiavia?.siegeLayer >= 1) plateStates['vitifania:0'] = { status: 'contested', height: 1.25 };
    if (s.theaters.alvia?.status === 'controlled') plateStates['hilotina:0'] = { status: 'contested', height: 1.2 };
    if (s.theaters.sefir?.status === 'controlled') plateStates['hilotina:0'] = { status: 'occupied', height: 1.38 };
    if (s.theaters.dreva?.status === 'controlled') plateStates['empire:2'] = { status: 'contested', height: 1.24 };
    if (s.theaters.kalmo?.status === 'controlled') plateStates['empire:2'] = { status: 'occupied', height: 1.38 };
    if (s.theaters.osviren?.status === 'controlled') {
      for (let i = 0; i < 5; i++) plateStates[`empire:${i}`] = { status: 'occupied', height: 1.38 };
    }
    if (s.theaters.sewan_south?.status === 'controlled') plateStates['shangwangtuo:0'] = { status: 'ceded-partial', height: 1.15 };

    const cityOwners = {};
    const seizedResources = {};
    for (const def of THEATERS_DATA) {
      if (s.theaters[def.id]?.status === 'controlled') {
        for (const cid of def.cityIds || []) cityOwners[cid] = 'lianggusi';
        for (const rid of def.resourceIds || []) seizedResources[rid] = true;
      }
    }

    return {
      turn: s.turn,
      totalDead: s.totalDead,
      doctrine: s.doctrine,
      militaryBranch: s.militaryBranch,
      showPopDots: opts.showPopDots !== undefined ? Boolean(opts.showPopDots) : true,
      lpMax: this.getLpMax(),
      lpLeft: this.getRemainingLP(),
      combatEventId: s.combatEventId,
      selectedUnitId: activeSelId,
      reachableForSelected: reach,
      theaters,
      homeNodes,
      units,
      plannedArcs,
      enemyIntents: this.getVisualEnemyIntents({ includePlanned: true }),
      railSabotage: sabotageMarkers,
      recentCombats: s.recentCombats,
      plateStates,
      cityOwners,
      seizedResources
    };
  }
}

export {
  KM_PER_SVG_UNIT,
  AIRBORNE_RANGE_KM,
  GAME_DIFFICULTIES,
  HOME_BASE,
  HOME_ANCHORS,
  HOME_ANCHOR_IDS,
  THEATERS_DATA,
  THEATER_BY_ID,
  THEATER_ADJACENCY,
  THEATER_RAIL_MAP,
  UNITS_DATA,
  UNIT_BY_ID,
  TACTICS_DATA,
  TACTIC_BY_ID,
  PROJECTS_DATA,
  PROJECT_BY_ID,
  EMERGENCY_ACTIONS,
  EMERGENCY_BY_ID,
  RULING_DOCTRINES,
  RULING_DOCTRINE_BY_ID,
  MILITARY_BRANCHES,
  MILITARY_BRANCH_BY_ID,
  DIRECTOR_SAVE_STORAGE_KEY,
  DIRECTOR_ARCHIVE_STORAGE_KEY,
  DEFAULT_INDUSTRY_ALLOCATION,
  INDUSTRY_SECTORS,
  INDUSTRY_PRESETS,
  BREAD_RATIONS,
  BREAD_RATION_BY_ID,
  PARLIAMENT_TOTAL_SEATS,
  PARLIAMENT_MAJORITY,
  PARLIAMENT_MAX_DEALS,
  FACTIONS_DATA,
  FACTION_BY_ID,
  PARLIAMENT_LOBBY_DEALS,
  LOBBY_DEAL_BY_ID,
  PARLIAMENT_VOTE_CONFIGS,
  EVENT_CARD_BY_ID,
  ENDINGS_DATA,
  VICTORY_ENDING_IDS,
  ENDING_LIST,
  ARCHIVE_ACHIEVEMENTS,
  ARCHIVE_ACHIEVEMENT_BY_ID
};
