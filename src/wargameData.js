// 《東大陸輕戰棋》v5.2 純資料模組（零 DOM / Three.js 依賴）
// 直接匯入 data/mapGeo.js 之 22 座正史主城與戰略鐵路參數，補完 4 座擴充主城（共 26 座主城）＋ 9 座野戰據點共 35 戰略節點，不修改任何正史資料檔
import { CITIES_DATA, STRATEGIC_RAILWAYS, COUNTRIES_GEO } from '../data/mapGeo.js';
import { KM_PER_SVG_UNIT, computeDistanceKm } from './state.js';

export const WG_AIRBORNE_RANGE_KM = 600;
export const WG_WINTER_AIRBORNE_RANGE_KM = 420;
export const WG_REINFORCE_COST = 10;
export const WG_AUTUMN_REINFORCE_COST = 6;
export const WG_REINFORCE_AMOUNT = 30;
export const WG_SABOTAGE_TURNS = 2;
export const WG_UNSUPPLIED_ATTRITION = 10;
export const WG_WINTER_EXTRA_ATTRITION = 5;
export const WG_MINE_CLEAR_TURNS = 2;

// v4.5 CP 指揮點、老兵晉升與築壘常數
export const WG_INITIAL_CP = 35;
export const WG_MAX_CP = 100;
export const WG_CP_PER_TURN = 15;
export const WG_CP_PER_BATTLE = 6;
export const WG_CP_PER_CAPTURE = 12;

export const WG_XP_PER_BATTLE = 35;
export const WG_XP_BONUS_KILL_OR_CAPTURE = 45;
export const WG_RANK_THRESHOLDS = [0, 60, 140, 240];
export const WG_RANK_BONUS = [0, 0.10, 0.20, 0.30];
export const WG_ENTRENCH_DEF_BONUS = 0.25;

// v5.0 指揮官配屬與工兵設施常數
export const WG_COMMANDER_COST_CP = 15;
export const WG_COMMANDER_WOUND_TURNS = 3;
export const WG_AIRFIELD_RANGE_BONUS_KM = 100;

export const WG_IMPERIAL_BAY_CITIES = ['osviren', 'heland', 'kalmo', 'molga', 'lorili', 'empire_northbay'];
export const WG_STRAIT_305MM_PORTS = ['kalmo', 'lorili', 'osviren', 'heland'];
export const WG_PLATEAU_REINFORCE_CITIES = ['sarato', 'klaiped', 'alka', 'talinga'];

// v5.5 紫點密集區新增之 6 座聯軍陣地 ID（供 v53/v54 舊存檔向下相容自動補齊）
export const WG_V55_NEW_CITY_IDS = new Set([
  'nongpa_east',
  'nongpa_north',
  'hilotina_south',
  'vitifania_valley',
  'kalmo_ridge',
  'empire_northbay'
]);

// v5.5 兩姑寺三代魔力穩定器單兵精銳化參數（搭配聯軍高 IP 與四代魔法倒數，經 50 場 AI 對戰校準）
export const WG_REP_STABILIZER_BONUS = {
  infantryAtk: 0.30,
  trainAtk: 0.32,
  airborneAtk: 0.28,
  defBonus: 0.24,
  atkLossMult: 0.70
};

// v5.5 陣營編制上限與兩姑寺持久戰反制工程常數
export const WG_FACTION_BASE_UNIT_CAP = {
  republic: 11,
  coalition: 15
};
export const WG_WAR_FOUNDRY_CAP_BONUS = 2;
export const WG_WAR_FOUNDRY_IP_BONUS = 8;
export const WG_MAX_WAR_FOUNDRIES = 3;
export const WG_MAX_NULL_PYLONS = 3;
export const WG_NULL_PYLON_INSTANT_REDUCE = 10;
export const WG_NULL_PYLON_RATE_REDUCE = 3;

// v5.5 四代魔法逐回合威脅條常數（僅 grand_campaign 啟用）
export const WG_MAGIC_BASE_RATE = 8; // 每回合基礎增長 %
export const WG_MAGIC_KEY_CITIES = ['sofiavia', 'alka', 'osviren', 'sarato'];
export const WG_MAGIC_KEY_CITY_INSTANT_REDUCE = 12;
export const WG_MAGIC_KEY_CITY_RATE_REDUCE = 1.5;
export const WG_MAGIC_STAGES = [
  {
    idx: 0,
    min: 0,
    max: 24,
    id: 'dormant',
    label: '潛伏研發',
    color: '#38bdf8',
    coaAtkBonus: 0,
    repUnshieldedAtkPenalty: 0,
    airRangePenaltyKm: 0,
    overloadLoss: 0,
    overloadFloor: 15,
    foldCostDiscount: 0,
    foldCdDiscount: 0,
    desc: '四代魔法尚未成形，兩姑寺處於黃金閃擊窗口。'
  },
  {
    idx: 1,
    min: 25,
    max: 49,
    id: 'interference',
    label: '空間擾動',
    color: '#a855f7',
    coaAtkBonus: 0.05,
    repUnshieldedAtkPenalty: 0.05,
    airRangePenaltyKm: 60,
    overloadLoss: 0,
    overloadFloor: 15,
    foldCostDiscount: 5,
    foldCdDiscount: 0,
    desc: '聯軍攻 +5%、「折界震盪」-5 CP；兩姑寺未庇護空運 -60km、攻 -5%。'
  },
  {
    idx: 2,
    min: 50,
    max: 74,
    id: 'fielded',
    label: '折界實戰',
    color: '#f59e0b',
    coaAtkBonus: 0.10,
    repUnshieldedAtkPenalty: 0.10,
    airRangePenaltyKm: 120,
    overloadLoss: 6,
    overloadFloor: 15,
    foldCostDiscount: 10,
    foldCdDiscount: 1,
    desc: '聯軍攻 +10%、「折界震盪」-10 CP/CD-1；未庇護部隊每回合過載 -6（保底 15）、攻 -10%、空運 -120km。'
  },
  {
    idx: 3,
    min: 75,
    max: 99,
    id: 'critical',
    label: '臨界威懾',
    color: '#f97316',
    coaAtkBonus: 0.18,
    repUnshieldedAtkPenalty: 0.16,
    airRangePenaltyKm: 160,
    overloadLoss: 12,
    overloadFloor: 10,
    foldCostDiscount: 15,
    foldCdDiscount: 1,
    desc: '聯軍攻 +18%、「折界震盪」-15 CP/CD-1；未庇護部隊每回合過載 -12（保底 10）、攻 -16%、空運 -160km。'
  },
  {
    idx: 4,
    min: 100,
    max: 100,
    id: 'deterrence',
    label: '全面四代威懾',
    color: '#ef4444',
    coaAtkBonus: 0.25,
    repUnshieldedAtkPenalty: 0.22,
    airRangePenaltyKm: 180,
    overloadLoss: 18,
    overloadFloor: 0,
    foldCostDiscount: 15,
    foldCdDiscount: 2,
    desc: '聯軍攻 +25%、「折界震盪」-15 CP/CD-2；若兩姑寺無「反空間抑制塔」，連續 2 回合即敗北且過載可潰散！'
  }
];

export function getMagicStageForThreat(threat) {
  const val = Math.max(0, Math.min(100, Number(threat) || 0));
  for (let i = WG_MAGIC_STAGES.length - 1; i >= 0; i--) {
    if (val >= WG_MAGIC_STAGES[i].min) return WG_MAGIC_STAGES[i];
  }
  return WG_MAGIC_STAGES[0];
}

// v5.0 名將與高階術師指揮官（每方 4 位，共 8 位；維克多·蘭登副手為康拉德·萊曼少校）
export const WG_COMMANDERS = {
  // 兩姑寺共和國
  cmd_lucas: {
    id: 'cmd_lucas',
    faction: 'republic',
    name: '盧卡斯上校',
    shortName: '盧卡斯',
    title: '黑石裝甲突擊指揮官',
    initialCityId: 'yindong',
    preferredTypes: ['train'],
    shortTrait: '裝甲攻損 -25% · 閃擊追擊 +10%',
    desc: '所率裝甲主動進攻戰損 -25%，觸發「閃擊穿插」後該次追擊攻擊 +10%。'
  },
  cmd_victor: {
    id: 'cmd_victor',
    faction: 'republic',
    name: '維克多·蘭登',
    shortName: '維克多',
    title: '空運魔導旅長（副手：康拉德·萊曼少校）',
    initialCityId: 'erna',
    preferredTypes: ['airborne'],
    shortTrait: '空運射程 +120km · 破襲免傷 3T',
    desc: '所率空運旅射程 +120 km（平時 720 km／嚴冬 540 km），空降破襲免受守軍反傷且將斷橋延長至 3 回合。'
  },
  cmd_hawke: {
    id: 'cmd_hawke',
    faction: 'republic',
    name: '霍克將軍',
    shortName: '霍克',
    title: '野戰重防總監',
    initialCityId: null,
    preferredTypes: ['infantry', 'train'],
    shortTrait: '防禦 +15% · 受攻反傷 -10',
    desc: '所率部隊防禦 +15%，遭敵軍主動強攻時額外對攻擊方造成 -10 反傷。'
  },
  cmd_arnold: {
    id: 'cmd_arnold',
    faction: 'republic',
    name: '阿諾德營長',
    shortName: '阿諾德',
    title: '先鋒破壕營長',
    initialCityId: null,
    preferredTypes: ['infantry', 'train'],
    shortTrait: '無視掘壕與地下網 · 步兵移防自動掘壕',
    desc: '所率部隊攻堅無視敵方「掘壕固守」與「絲族地下感應網」反傷；配屬步兵時移動進駐己方空城後自動免費進入掘壕固守。'
  },

  // 反白族聯軍
  cmd_lorenz: {
    id: 'cmd_lorenz',
    faction: 'coalition',
    name: '洛倫茲司令',
    shortName: '洛倫茲',
    title: '索菲維亞城防司令',
    initialCityId: 'sofiavia',
    preferredTypes: ['infantry'],
    shortTrait: '要塞／都城防 +15% · 死守城垣 1 次',
    desc: '駐守要塞／都城防禦 +15%；每場戰局可觸發 1 次「死守城垣」（交戰承受致命傷時鎖定保留 15 戰力不滅並反傷敵軍 -12）。'
  },
  cmd_soren: {
    id: 'cmd_soren',
    faction: 'coalition',
    name: '索倫·巴爾克',
    shortName: '索倫',
    title: '高原裝甲機動團長',
    initialCityId: 'sarato',
    preferredTypes: ['train', 'infantry'],
    shortTrait: '攻 +15% · 免泥沼 · 殲敵奪城 +10 CP',
    desc: '所率部隊主動攻擊 +15%、無視春融泥沼，殲敵或奪城時額外獲得 +10 CP。'
  },
  cmd_lynn: {
    id: 'cmd_lynn',
    faction: 'coalition',
    name: '「灰梭」琳恩',
    shortName: '琳恩',
    title: '高階空間術師',
    initialCityId: null,
    preferredTypes: ['infantry', 'airborne'],
    shortTrait: '折界 35CP／CD3 · 重砲傷減半',
    desc: '在場時聯軍施放「折界一號・空間震盪」消耗 -10 CP（35 CP）、冷卻 -1 回合（3 回合），且所在城池承受敵方「重砲覆蓋」時傷害減半。'
  },
  cmd_admiral: {
    id: 'cmd_admiral',
    faction: 'coalition',
    name: '帝國近衛艦隊總長',
    shortName: '艦隊總長',
    title: '染柒帝國皇家海軍總司令',
    initialCityId: null,
    preferredTypes: ['fleet'],
    shortTrait: '艦隊攻防 +20% · 港城援護防 +15%',
    desc: '配屬艦隊時攻防 +20%，且所在港城與海運鄰接港城（帝都灣／卡爾莫）之聯軍守軍額外獲得艦砲援護防禦 +15%。'
  }
};

export const WG_COMMANDER_LIST_BY_FACTION = {
  republic: [
    WG_COMMANDERS.cmd_lucas,
    WG_COMMANDERS.cmd_victor,
    WG_COMMANDERS.cmd_hawke,
    WG_COMMANDERS.cmd_arnold
  ],
  coalition: [
    WG_COMMANDERS.cmd_lorenz,
    WG_COMMANDERS.cmd_soren,
    WG_COMMANDERS.cmd_lynn,
    WG_COMMANDERS.cmd_admiral
  ]
};

// v5.5 輕量工兵建設（2 項通用設施 + 2 項兩姑寺持久戰反制工程）
export const WG_ENGINEER_PROJECTS = [
  {
    id: 'repair_bridge',
    name: '緊急搶修斷橋',
    shortName: '搶修斷橋',
    icon: '🔧',
    costIp: 20,
    desc: '指定己方任一斷橋城市，立即清零斷橋倒數並重算 BFS 補給網。'
  },
  {
    id: 'build_airfield',
    name: '擴建前進野戰機場',
    shortName: '野戰機場',
    icon: '✈',
    costIp: 30,
    desc: '指定己方有補給且未斷橋之非中立城市永久建設機場：解鎖徵召空運旅、起飛射程 +100 km 且免嚴冬縮程（失城損毀）。'
  },
  {
    id: 'build_null_pylon',
    name: '反空間抑制塔',
    shortName: '空間抑制塔',
    icon: '📡',
    costIp: 40,
    factionOnly: 'republic',
    grandOnly: true,
    maxCount: WG_MAX_NULL_PYLONS,
    desc: `兩姑寺持久戰反制（上限 ${WG_MAX_NULL_PYLONS} 座）：建成即削四代威脅 -${WG_NULL_PYLON_INSTANT_REDUCE}%、每座降速 -${WG_NULL_PYLON_RATE_REDUCE}%/回合；鄰接 1 格免疫四代過載與折減，保有 ≥1 座即免疫 100% 即死敗北（失城損毀）。`
  },
  {
    id: 'build_war_foundry',
    name: '佔領區合成兵工廠',
    shortName: '合成兵工廠',
    icon: '⚙',
    costIp: 35,
    factionOnly: 'republic',
    maxCount: WG_MAX_WAR_FOUNDRIES,
    desc: `兩姑寺持久戰擴編（上限 ${WG_MAX_WAR_FOUNDRIES} 座，限建於攻陷之原聯軍城）：該城 +${WG_WAR_FOUNDRY_IP_BONUS} IP/回合、解鎖前線徵召樞紐、全軍編制上限 +${WG_WAR_FOUNDRY_CAP_BONUS}（失城損毀）。`
  }
];

export const WG_ENGINEER_BY_ID = Object.fromEntries(WG_ENGINEER_PROJECTS.map((p) => [p.id, p]));

// 四季輪替天氣（每 4 回合循環）
export const WG_SEASONS = [
  {
    id: 'spring',
    name: '春融泥沼',
    icon: '🌧',
    color: '#84cc16',
    short: '非鐵路陸戰裝甲攻 -15%',
    desc: '春融道路泥濘：非鐵路／非海運之陸路交戰時，裝甲攻擊 -15%（沿鐵路出擊不受影響）。'
  },
  {
    id: 'summer',
    name: '盛夏決戰',
    icon: '☀',
    color: '#facc15',
    short: '全軍攻堅 +10%',
    desc: '晴朗乾燥的黃金進攻窗口：雙方全軍主動進攻戰力 +10%。'
  },
  {
    id: 'autumn',
    name: '秋收整補',
    icon: '🍂',
    color: '#fb923c',
    short: 'IP +15% · 補員 6 IP',
    desc: '秋收後勤豐沛：雙方軍工收入 +15%，部隊整補費用降至 6 IP。'
  },
  {
    id: 'winter',
    name: '嚴冬寒潮',
    icon: '❄',
    color: '#38bdf8',
    short: '斷補 -15 · 空降 420km · 霜族 +20%',
    desc: '嚴冬酷寒暴雪：斷補部隊額外承受 -5 嚴寒損耗（共 -15）；空降射程縮減為 420 km；維亞特／霍爾格霜族聯軍守軍防禦 +20% 且免疫額外嚴冬損耗。'
  }
];

export function getSeasonForTurn(turn) {
  const idx = ((Math.max(1, Number(turn) || 1) - 1) % WG_SEASONS.length);
  return WG_SEASONS[idx];
}

export const WG_FACTIONS = {
  republic: {
    id: 'republic',
    name: '兩姑寺共和國',
    shortName: '兩姑寺',
    color: '#ef4444',
    darkColor: '#7f1d1d',
    accent: '#fde047',
    pieceColor: 0xdc2626,
    pieceTrim: 0xfde047
  },
  coalition: {
    id: 'coalition',
    name: '反白族聯軍',
    shortName: '聯軍',
    color: '#4f46e5',
    darkColor: '#312e81',
    accent: '#38bdf8',
    pieceColor: 0x4f46e5,
    pieceTrim: 0x38bdf8
  },
  neutral: {
    id: 'neutral',
    name: '艾達旦聯邦（武裝中立）',
    shortName: '中立',
    color: '#64748b',
    darkColor: '#334155',
    accent: '#94a3b8',
    pieceColor: 0x64748b,
    pieceTrim: 0x94a3b8
  }
};

export const WG_MODES = [
  {
    id: 'republic_vs_ai',
    title: '兩姑寺共和國',
    subtitle: 'vs. AI 反白族聯軍',
    tag: '雙線閃擊',
    playerFactions: ['republic'],
    accent: '#ef4444',
    desc: '執掌二納／殷東雙子星工業核心，以裝甲列車與空運魔導旅閃擊合圍，奪取 5 大目標城或挑戰終極征服奧斯維倫與薩拉托。'
  },
  {
    id: 'coalition_vs_ai',
    title: '反白族聯軍',
    subtitle: 'vs. AI 兩姑寺共和國',
    tag: '高原鐵路',
    playerFactions: ['coalition'],
    accent: '#6366f1',
    desc: '統率染柒帝國與東方邦聯，前期死守奧斯萊文與索菲維亞，沿高原鐵路自薩拉托西運援軍並以西線裝甲列車反推二納。'
  },
  {
    id: 'hotseat_pvp',
    title: '雙人本地熱座',
    subtitle: 'PvP 同機輪流操作',
    tag: '兵推對決',
    playerFactions: ['republic', 'coalition'],
    accent: '#22c55e',
    desc: '兩姑寺與反白族聯軍由雙方於同一台電腦輪流執子，完整測試斷補包圍、空降破襲與帝都灣水雷攻防。'
  },
  {
    id: 'ai_spectator',
    title: 'AI 雙邊對戰觀戰',
    subtitle: '兩姑寺 AI vs. 聯軍 AI',
    tag: '上帝視角',
    playerFactions: [],
    accent: '#f59e0b',
    desc: '全自動觀看兩姑寺三代精銳 AI 與反白族聯軍物量 AI 展開 41 節點全面兵推，支援 1×/2×/4× 變速、暫停與隨時中途接管任一陣營。'
  }
];

export const WG_MODE_BY_ID = Object.fromEntries(WG_MODES.map((m) => [m.id, m]));

export const WG_TERRAIN_META = {
  plains: { id: 'plains', label: '平原', defBonus: 0.0, short: '平原 +0%', isPlains: true },
  urban: { id: 'urban', label: '重工／都城', defBonus: 0.10, short: '都城 +10%' },
  mountain: { id: 'mountain', label: '山地', defBonus: 0.20, short: '山地 +20%' },
  fortress: { id: 'fortress', label: '高山要塞', defBonus: 0.25, short: '要塞 +25%' },
  harbor_fort: { id: 'harbor_fort', label: '海防雷區要塞', defBonus: 0.30, short: '海防 +30%' },
  isthmus_fort: { id: 'isthmus_fort', label: '平原地峽堡', defBonus: 0.10, short: '平原堡 +10%', isPlains: true },
  oil_plains: { id: 'oil_plains', label: '油田平原', defBonus: 0.0, short: '油田 +0%', isPlains: true },
  granary_plains: { id: 'granary_plains', label: '黑土平原', defBonus: 0.0, short: '黑土 +0%', isPlains: true },
  cold_mine: { id: 'cold_mine', label: '寒帶礦區', defBonus: 0.05, short: '礦區 +5%' },
  highland_pass: { id: 'highland_pass', label: '高地隘口', defBonus: 0.10, short: '隘口 +10%' },
  plateau_mine: { id: 'plateau_mine', label: '高原礦鎮', defBonus: 0.10, short: '高原礦 +10%' }
};

export const WG_UNIT_TYPES = {
  infantry: {
    id: 'infantry',
    name: '步兵師團',
    shortName: '步兵',
    cost: 20,
    upkeep: 2,
    attack: 36,
    defense: 46,
    moveLand: 1,
    moveRail: 1,
    moveSea: 0,
    maxStrength: 100,
    portOnly: false,
    icon: '▲',
    trait: '山地／要塞防禦額外 +20%，適合守城與卡死補給線'
  },
  train: {
    id: 'train',
    name: '裝甲列車／裝甲團',
    shortName: '裝甲',
    cost: 35,
    upkeep: 5,
    attack: 52,
    defense: 36,
    moveLand: 1,
    moveRail: 2,
    moveSea: 0,
    maxStrength: 100,
    portOnly: false,
    icon: '■',
    trait: '己方未斷橋鐵路單回合可連衝 2 格；平原攻步兵 +25%（都城 +10%）'
  },
  airborne: {
    id: 'airborne',
    name: '空運魔導旅',
    shortName: '空運',
    cost: 40,
    upkeep: 4,
    attack: 46,
    defense: 30,
    moveLand: 1,
    moveRail: 1,
    moveSea: 0,
    airRangeKm: WG_AIRBORNE_RANGE_KM,
    maxStrength: 100,
    portOnly: false,
    icon: '✦',
    trait: '600 km 內無視阻隔空降、攻堅無視地形與山地加成、可破襲炸斷鐵路 2 回合'
  },
  fleet: {
    id: 'fleet',
    name: '遠洋鐵甲艦隊',
    shortName: '艦隊',
    cost: 45,
    upkeep: 5,
    attack: 54,
    defense: 44,
    moveLand: 0,
    moveRail: 0,
    moveSea: 2,
    maxStrength: 100,
    portOnly: true,
    icon: '⚓',
    trait: '僅限港城徵召；航道移動 2 格，跨海砲擊破雷並護航登陸部隊'
  }
};

export const WG_UNIT_TYPE_LIST = [
  WG_UNIT_TYPES.infantry,
  WG_UNIT_TYPES.train,
  WG_UNIT_TYPES.airborne,
  WG_UNIT_TYPES.fleet
];

const _repInfPct = Math.round(WG_REP_STABILIZER_BONUS.infantryAtk * 100);
const _repTrnPct = Math.round(WG_REP_STABILIZER_BONUS.trainAtk * 100);
const _repAirPct = Math.round(WG_REP_STABILIZER_BONUS.airborneAtk * 100);
const _repDefPct = Math.round(WG_REP_STABILIZER_BONUS.defBonus * 100);
const _repLossPct = Math.round((1 - WG_REP_STABILIZER_BONUS.atkLossMult) * 100);

// v4.5 / v5.5 非對稱陣營兵種命名與專屬特質
export const WG_FACTION_UNIT_PROFILES = {
  republic: {
    infantry: {
      name: '穩定器步兵師',
      shortName: '穩定步兵',
      trait: `三代穩定器精銳（攻 +${_repInfPct}%、防 +${_repDefPct}%、攻損 -${_repLossPct}%）；山地／要塞防禦 +20%；可消耗行動「掘壕固守」(+25% 防禦)`
    },
    train: {
      name: '黑石裝甲突擊團',
      shortName: '黑石裝甲',
      trait: `黑石裝甲穩控精銳（攻 +${_repTrnPct}%、防 +${_repDefPct}%、攻損 -${_repLossPct}%）；己方鐵路連衝 2 格；閃擊穿插：殲敵奪城可免費再動 1 次`
    },
    airborne: {
      name: '空運魔導旅',
      shortName: '空運魔導',
      trait: `空運魔導突擊精銳（攻 +${_repAirPct}%、防 +${_repDefPct}%、攻損 -${_repLossPct}%）；600 km（嚴冬 420 km）無視地形空降；可破襲炸斷鐵路 2 回合`
    },
    fleet: {
      name: '遠洋無畏艦隊',
      shortName: '無畏艦隊',
      trait: '僅限港城徵召；航道 2 格，跨海砲擊破雷，攻港戰力 +20%'
    }
  },
  coalition: {
    infantry: {
      name: '邦聯守備師',
      shortName: '邦聯守備',
      trait: '受攻防禦 +10%（與山地／要塞 +20% 疊加）；可「掘壕固守」(+25% 防禦)'
    },
    train: {
      name: '農帕疾族裝甲團',
      shortName: '疾族裝甲',
      trait: '己方鐵路連衝 2 格；山地地形不受減益（無視山地防禦與春融泥沼），平原／山地突擊 +15%'
    },
    airborne: {
      name: '希國皇家翼衛旅',
      shortName: '皇家翼衛',
      trait: '600 km（嚴冬 420 km）空中機動與破襲；對敵軍空運旅防禦 +25%'
    },
    fleet: {
      name: '帝國鐵甲艦隊',
      shortName: '鐵甲艦隊',
      trait: '僅限港城徵召；航道 2 格與砲擊破雷，於帝都灣周邊港城防禦 +20%'
    }
  }
};

export function getUnitProfile(type, faction = 'republic') {
  const base = WG_UNIT_TYPES[type] || WG_UNIT_TYPES.infantry;
  const ov = WG_FACTION_UNIT_PROFILES[faction]?.[type] || {};
  return { ...base, ...ov };
}

// v4.5 陣營專屬 CP 戰術大招（各 4 招，即點即放）
export const WG_TACTICAL_POWERS = {
  republic: [
    {
      id: 'artillery_barrage',
      faction: 'republic',
      name: '穩定器重砲飽和覆蓋',
      shortName: '重砲覆蓋',
      icon: '☄',
      cost: 30,
      cooldown: 0,
      targetType: 'enemy_city_adj',
      desc: '選任一鄰近己方陣地且有守軍之敵城，立刻轟炸扣敵軍 -26 戰力並摧毀其築壘掩體。'
    },
    {
      id: 'drill_breach',
      faction: 'republic',
      name: '魔導掘進機破堡',
      shortName: '掘進破堡',
      icon: '⛏',
      cost: 35,
      cooldown: 0,
      targetType: 'enemy_fort_city',
      desc: '指定一座敵方要塞／防禦城（如德雷瓦／索菲維亞／塞菲爾），本回合無效化其地形防禦、築壘、德雷瓦鐵路防線網與絲族地下網反傷。'
    },
    {
      id: 'blitz_order',
      faction: 'republic',
      name: '裝甲強行軍令',
      shortName: '強行軍令',
      icon: '⚡',
      cost: 40,
      cooldown: 0,
      targetType: 'friendly_acted_unit',
      desc: '指定一支本回合已行動、滿補給且未遭震盪之己方單位，立即重置行動狀態再動一次。'
    },
    {
      id: 'nitrogen_surge',
      faction: 'republic',
      name: '特一號緊急軍工增產',
      shortName: '緊急增產',
      icon: '🏭',
      cost: 25,
      cooldown: 3,
      targetType: 'instant',
      desc: '立即啟動特一號合成氨增產方案，立刻獲得 +40 IP（冷卻 3 回合）。'
    }
  ],
  coalition: [
    {
      id: 'fold_one_shock',
      faction: 'coalition',
      name: '折界一號・空間震盪',
      shortName: '折界震盪',
      icon: '🌀',
      cost: 45,
      cooldown: 4,
      targetType: 'enemy_unit_adj',
      desc: '對任一鄰近聯軍之敵軍單位發動 3 分鐘空間震盪：造成 -30 戰力重創並令其下回合無法行動（冷卻 4 回合）。'
    },
    {
      id: 'plateau_reinforce',
      faction: 'coalition',
      name: '高原鐵路緊急增援',
      shortName: '高原增援',
      icon: '🚂',
      cost: 35,
      cooldown: 3,
      targetType: 'plateau_city',
      desc: '於薩拉托、克萊佩、阿爾卡或塔林加任選一座空閒聯軍城，立刻刷出一支 85 戰力且可立即機動的農帕疾族增援裝甲旅（冷卻 3 回合）。'
    },
    {
      id: 'silk_ambush',
      faction: 'coalition',
      name: '地下絲網伏擊',
      shortName: '絲網伏擊',
      icon: '🕸',
      cost: 25,
      cooldown: 1,
      targetType: 'friendly_city_no_ambush',
      desc: '為一座己方城市佈設 2 回合地下絲網陷阱，敵軍下次強攻該城時先承受 -20 先手傷亡（冷卻 1 回合）。'
    },
    {
      id: 'naval_blockade',
      faction: 'coalition',
      name: '皇室海軍商道封鎖',
      shortName: '商道封鎖',
      icon: '⚓',
      cost: 30,
      cooldown: 3,
      targetType: 'instant',
      desc: '封鎖帝都灣與外海商道，令兩姑寺下回合軍工淨收入減少 30%（冷卻 3 回合）。'
    }
  ]
};

export const WG_POWER_BY_ID = Object.fromEntries(
  [...WG_TACTICAL_POWERS.republic, ...WG_TACTICAL_POWERS.coalition].map((p) => [p.id, p])
);

function stripEn(name) {
  return String(name || '')
    .replace(/\s*\([^)]*\)\s*/g, '')
    .replace(/（帝都）/g, '')
    .trim();
}

// 22 座城市之戰棋參數覆寫表（ID 與 coords 一律取自 data/mapGeo.js 的 CITIES_DATA）
const CITY_OVERRIDES = {
  verendan: {
    initialOwner: 'neutral', neutral: true, terrain: 'mountain',
    baseIp: 0, resourceBonus: 0, isPort: false, isRecruitHub: false
  },
  erna: {
    initialOwner: 'republic', terrain: 'urban',
    baseIp: 21, resourceBonus: 0, isPort: true, isRecruitHub: true, isRepublicCore: true,
    landmarkTrait: {
      id: 'twin_fortress',
      owner: 'republic',
      name: '雙子星水泥要塞群',
      short: '兩姑寺守軍防禦 +20%',
      desc: '兩姑寺駐守雙子星核心工業帶時，獲得 +20% 水泥工事防禦加成。'
    }
  },
  yindong: {
    initialOwner: 'republic', terrain: 'urban',
    baseIp: 17, resourceBonus: 6, resourceLabel: '殷東重工帶',
    isPort: false, isRecruitHub: true, isRepublicCore: true,
    landmarkTrait: {
      id: 'twin_fortress',
      owner: 'republic',
      name: '雙子星水泥要塞群',
      short: '兩姑寺守軍防禦 +20%',
      desc: '兩姑寺駐守雙子星核心工業帶時，獲得 +20% 水泥工事防禦加成。'
    }
  },
  oslaiwen: {
    initialOwner: 'coalition', terrain: 'fortress',
    baseIp: 5, resourceBonus: 0, resourceLabel: null,
    isPort: false, isRecruitHub: true, isRepublicObjective: true
  },
  alvia: {
    initialOwner: 'coalition', terrain: 'mountain',
    baseIp: 4, resourceBonus: 0, resourceLabel: null,
    isPort: false, isRecruitHub: true, isRepublicObjective: true,
    landmarkTrait: {
      id: 'wind_aa',
      owner: 'coalition',
      name: '風息高空空防',
      short: '聯軍守城防空降 +15%',
      desc: '聯軍駐守時，面對敵方空降強攻額外獲得 +15% 防禦。'
    }
  },
  sefir: {
    initialOwner: 'coalition', terrain: 'fortress',
    baseIp: 2, resourceBonus: 0, isPort: false, isRecruitHub: false, isRepublicObjective: true,
    landmarkTrait: {
      id: 'wind_aa',
      owner: 'coalition',
      name: '風息高空空防',
      short: '聯軍守城防空降 +15%',
      desc: '聯軍駐守時，面對敵方空降強攻額外獲得 +15% 防禦。'
    }
  },
  sofiavia: {
    initialOwner: 'coalition', terrain: 'fortress',
    baseIp: 5, resourceBonus: 1, resourceLabel: '油田精煉樞紐',
    isPort: false, isRecruitHub: true, isRepublicObjective: true,
    landmarkTrait: {
      id: 'silk_net',
      owner: 'coalition',
      name: '絲族地下感應網',
      short: '聯軍守城敵非掘進機強攻 +10 反傷',
      desc: '聯軍駐守時，敵軍若未使用魔導掘進機破堡，強攻額外承受 +10 反傷。'
    }
  },
  kalmo: {
    initialOwner: 'coalition', terrain: 'urban',
    baseIp: 6, resourceBonus: 0, isPort: true, isRecruitHub: true, isRepublicObjective: true,
    landmarkTrait: {
      id: 'strait_305mm',
      owner: 'coalition',
      name: '海峽 305mm 艦砲鐵壁',
      short: '帝國艦隊存於海峽鄰海時聯軍防 +15%',
      desc: '只要聯軍於卡爾莫、洛厘里、奧斯維倫或赫蘭德保有存活鐵甲艦隊，卡爾莫守軍即獲得海峽 305mm 艦砲援護防禦 +15%（可與艦隊總長疊加）。'
    }
  },
  dreva: {
    initialOwner: 'coalition', terrain: 'urban',
    baseIp: 4, resourceBonus: 0, isPort: false, isRecruitHub: true,
    landmarkTrait: {
      id: 'dreva_rail_net',
      owner: 'coalition',
      name: '德雷瓦鐵路防線網',
      short: '未破堡／未斷橋時聯軍防 +20% 且免裝甲克制',
      desc: '聯軍駐守德雷瓦且未遭掘進破堡或斷橋時，防禦額外 +20% 並免疫裝甲列車突擊步兵加成；以「掘進破堡」或「空降斷橋」即可瓦解。'
    }
  },
  osviren: {
    initialOwner: 'coalition', terrain: 'harbor_fort',
    baseIp: 9, resourceBonus: 0, isPort: true, isRecruitHub: true,
    minefield: true, isUltimateObjective: true
  },
  heland: {
    initialOwner: 'coalition', terrain: 'harbor_fort',
    baseIp: 3, resourceBonus: 0, isPort: true, isRecruitHub: true
  },
  molga: {
    initialOwner: 'coalition', terrain: 'urban',
    baseIp: 4, resourceBonus: 3, resourceLabel: '西陸礦運港',
    isPort: true, isRecruitHub: true
  },
  alka: {
    initialOwner: 'coalition', terrain: 'fortress',
    baseIp: 2, resourceBonus: 0, isPort: false, isRecruitHub: true
  },
  klaiped: {
    initialOwner: 'coalition', terrain: 'plains',
    baseIp: 2, resourceBonus: 0, isPort: false, isRecruitHub: true
  },
  sarato: {
    initialOwner: 'coalition', terrain: 'urban',
    baseIp: 11, resourceBonus: 0, isPort: true, isRecruitHub: true, isUltimateObjective: true
  },
  kals: {
    initialOwner: 'coalition', terrain: 'mountain',
    baseIp: 2, resourceBonus: 0, isPort: false, isRecruitHub: false
  },
  sewan: {
    initialOwner: 'coalition', terrain: 'urban',
    baseIp: 4, resourceBonus: 0, isPort: true, isRecruitHub: true
  },
  vyat: {
    initialOwner: 'coalition', terrain: 'mountain',
    baseIp: 3, resourceBonus: 0, resourceLabel: null,
    isPort: false, isRecruitHub: true,
    landmarkTrait: {
      id: 'frost_line',
      owner: 'coalition',
      name: '霜族凍土防線',
      short: '嚴冬聯軍防禦 +20% 且免嚴冬損耗',
      desc: '嚴冬季節聯軍守軍防禦 +20%，並免疫斷補額外 -5 嚴寒損耗。'
    }
  },
  holg: {
    initialOwner: 'coalition', terrain: 'fortress',
    baseIp: 1, resourceBonus: 0, isPort: false, isRecruitHub: false,
    landmarkTrait: {
      id: 'frost_line',
      owner: 'coalition',
      name: '霜族凍土防線',
      short: '嚴冬聯軍防禦 +20% 且免嚴冬損耗',
      desc: '嚴冬季節聯軍守軍防禦 +20%，並免疫斷補額外 -5 嚴寒損耗。'
    }
  },
  valen: {
    initialOwner: 'coalition', terrain: 'plains',
    baseIp: 1, resourceBonus: 0, isPort: false, isRecruitHub: false
  },
  virot: {
    initialOwner: 'coalition', terrain: 'plains',
    baseIp: 1, resourceBonus: 0, isPort: false, isRecruitHub: false
  },
  malvi: {
    initialOwner: 'coalition', terrain: 'urban',
    baseIp: 2, resourceBonus: 0, isPort: true, isRecruitHub: true
  }
};

// v5.2 擴編為 9 座野戰據點／資源礦區（座標皆經陸地多邊形內縮安全檢查，與鄰近大城留足間距防重疊）
export const WG_OUTPOST_DEFS = [
  {
    id: 'op_west_isthmus',
    name: '殷東西線地峽堡',
    shortName: '西線地峽堡',
    badgeName: '地峽堡',
    outpostIcon: '◆',
    nationId: 'lianggusi',
    coords: { x: 502, y: 346 },
    initialOwner: 'republic',
    terrain: 'isthmus_fort',
    baseIp: 4,
    resourceBonus: 0,
    resourceLabel: null,
    cpBonus: 0,
    desc: '兩姑寺西線前進堡壘，扼守殷東市通往德雷瓦的裝甲列車咽喉。'
  },
  {
    id: 'op_blackstone_bend',
    name: '黑石彎道',
    shortName: '黑石彎道',
    badgeName: '黑石彎',
    outpostIcon: '◆',
    nationId: 'empire',
    coords: { x: 440, y: 382 },
    initialOwner: 'coalition',
    terrain: 'highland_pass',
    baseIp: 1,
    resourceBonus: 0,
    resourceLabel: null,
    cpBonus: 0,
    desc: '西線鐵路曲折狹谷要衝，曾爆發黑石彎道伏擊戰；扼守通往德雷瓦的必經鐵軌。'
  },
  {
    id: 'op_whitewater',
    name: '白水界河橋堡',
    shortName: '白水橋堡',
    badgeName: '白水橋',
    outpostIcon: '◆',
    nationId: 'rilef',
    coords: { x: 586, y: 265 },
    initialOwner: 'republic',
    terrain: 'plains',
    baseIp: 4,
    resourceBonus: 0,
    resourceLabel: null,
    cpBonus: 0,
    desc: '跨越白水界河的共和國前哨橋頭堡，鐵路直連二納與奧斯萊文，並可側擊黑泉油田。'
  },
  {
    id: 'op_heiquan',
    name: '黑泉盆地油田',
    shortName: '黑泉油田',
    badgeName: '黑泉',
    outpostIcon: '⛽',
    nationId: 'vitifania',
    coords: { x: 596, y: 362 },
    initialOwner: 'coalition',
    terrain: 'oil_plains',
    baseIp: 0,
    resourceBonus: 3,
    resourceLabel: '黑泉油田',
    cpBonus: 2,
    desc: '東大陸最關鍵的能源戰略油田，控制者每回合額外獲得 +2 CP 戰術點紅利。'
  },
  {
    id: 'op_rilef_granary',
    name: '黎萊弗黑土糧倉',
    shortName: '黑土糧倉',
    badgeName: '黎東',
    outpostIcon: '🌾',
    nationId: 'rilef',
    coords: { x: 655, y: 252 },
    initialOwner: 'coalition',
    terrain: 'granary_plains',
    baseIp: 0,
    resourceBonus: 3,
    resourceLabel: '黑土糧倉',
    cpBonus: 0,
    desc: '東方鐵路沿線核心糧產區，串連奧斯萊文、西俄煤田、索菲維亞與中央高原。'
  },
  {
    id: 'op_west_russ',
    name: '西俄露天煤田',
    shortName: '西俄煤田',
    badgeName: '西俄',
    outpostIcon: '⛏',
    nationId: 'russ',
    coords: { x: 700, y: 220 },
    initialOwner: 'coalition',
    terrain: 'cold_mine',
    baseIp: 0,
    resourceBonus: 3,
    resourceLabel: '西俄煤田',
    cpBonus: 0,
    desc: '俄尼西亞西境寒帶露天煤礦，維繫北境鐵路工業與嚴冬前線供暖。'
  },
  {
    id: 'op_wind_pass',
    name: '斷鷹台・風息天塹',
    shortName: '斷鷹台',
    badgeName: '斷鷹台',
    outpostIcon: '⛰',
    nationId: 'hilotina',
    coords: { x: 524, y: 388 },
    initialOwner: 'coalition',
    terrain: 'highland_pass',
    baseIp: 1,
    resourceBonus: 2,
    resourceLabel: '風息魔金礦',
    cpBonus: 0,
    desc: '夾於阿爾維亞與塞菲爾間的高地險隘，附帶高山魔金礦脈與 +10% 隘口防禦。'
  },
  {
    id: 'op_plateau_pass',
    name: '高原東隘口',
    shortName: '高原東隘口',
    badgeName: '東隘口',
    outpostIcon: '⛰',
    nationId: 'ansas',
    coords: { x: 766, y: 344 },
    initialOwner: 'coalition',
    terrain: 'highland_pass',
    baseIp: 2,
    resourceBonus: 0,
    resourceLabel: null,
    cpBonus: 0,
    desc: '安薩思與烏利克地之間的高原鐵路峽口，扼守薩拉托援軍西進通道。'
  },
  {
    id: 'op_shajidar',
    name: '沙吉達爾高原礦鎮',
    shortName: '沙吉達爾',
    badgeName: '沙吉達',
    outpostIcon: '⛏',
    nationId: 'empire',
    coords: { x: 158, y: 360 },
    initialOwner: 'coalition',
    terrain: 'plateau_mine',
    baseIp: 0,
    resourceBonus: 2,
    resourceLabel: '沙吉達爾礦區',
    cpBonus: 0,
    desc: '染柒帝國西陸高原魔族礦鎮，陸路接通莫爾加與赫蘭德維持西陸補給暢通。'
  }
];

const MAIN_CITIES = CITIES_DATA.map((city) => {
  const ov = CITY_OVERRIDES[city.id] || {
    initialOwner: 'coalition', terrain: 'plains',
    baseIp: 3, resourceBonus: 0, isPort: false, isRecruitHub: false
  };
  const nationName = COUNTRIES_GEO[city.baseOwner]?.shortName || city.baseOwner;
  const cleanName = stripEn(city.name);
  return {
    id: city.id,
    name: cleanName,
    fullName: city.name,
    shortName: cleanName,
    badgeName: cleanName,
    outpostIcon: null,
    nationId: city.baseOwner,
    nationName,
    coords: { x: city.coords.x, y: city.coords.y },
    isCapital: city.type === 'capital',
    isOutpost: false,
    initialOwner: ov.initialOwner,
    neutral: Boolean(ov.neutral),
    terrain: ov.terrain,
    baseIp: ov.baseIp,
    resourceBonus: ov.resourceBonus || 0,
    resourceLabel: ov.resourceLabel || null,
    cpBonus: 0,
    isPort: Boolean(ov.isPort),
    isRecruitHub: Boolean(ov.isRecruitHub),
    minefield: Boolean(ov.minefield),
    isRepublicCore: Boolean(ov.isRepublicCore),
    isRepublicObjective: Boolean(ov.isRepublicObjective),
    isUltimateObjective: Boolean(ov.isUltimateObjective),
    landmarkTrait: ov.landmarkTrait || null,
    desc: city.desc
  };
});

const OUTPOST_CITIES = WG_OUTPOST_DEFS.map((op) => ({
  id: op.id,
  name: op.name,
  fullName: op.name,
  shortName: op.shortName,
  badgeName: op.badgeName,
  outpostIcon: op.outpostIcon,
  nationId: op.nationId,
  nationName: COUNTRIES_GEO[op.nationId]?.shortName || op.nationId,
  coords: { x: op.coords.x, y: op.coords.y },
  isCapital: false,
  isOutpost: true,
  initialOwner: op.initialOwner,
  neutral: false,
  terrain: op.terrain,
  baseIp: op.baseIp,
  resourceBonus: op.resourceBonus || 0,
  resourceLabel: op.resourceLabel || null,
  cpBonus: op.cpBonus || 0,
  isPort: false,
  isRecruitHub: false,
  minefield: false,
  isRepublicCore: false,
  isRepublicObjective: false,
  isUltimateObjective: false,
  landmarkTrait: null,
  desc: op.desc
}));

// v5.1.1 / v5.2 補完農帕帝國 3 座正史擴充主城 ＋ 染柒帝國東領「洛厘里」（isOutpost: false、isCapital: false，維持以首都 sarato／kalmo 決定板塊染色）
export const WG_EXTRA_MAIN_CITIES = [
  {
    id: 'lorili',
    name: '洛厘里',
    fullName: '洛厘里 (Lorili)',
    shortName: '洛厘里',
    badgeName: '洛厘里',
    outpostIcon: null,
    nationId: 'empire',
    nationName: COUNTRIES_GEO.empire?.shortName || '染柒帝國',
    coords: { x: 418, y: 484 },
    isCapital: false,
    isOutpost: false,
    initialOwner: 'coalition',
    neutral: false,
    terrain: 'urban',
    baseIp: 2,
    resourceBonus: 0,
    resourceLabel: null,
    cpBonus: 0,
    isPort: true,
    isRecruitHub: true,
    minefield: false,
    isRepublicCore: false,
    isRepublicObjective: false,
    isUltimateObjective: false,
    landmarkTrait: null,
    desc: '染柒帝國東大陸領地西南沿海重鎮與補給輔港，南扼塞菲爾側翼、西連帝國本土赫蘭德航道。'
  },
  {
    id: 'talinga',
    name: '塔林加',
    fullName: '塔林加 (Talinga)',
    shortName: '塔林加',
    badgeName: '塔林加',
    outpostIcon: null,
    nationId: 'nongpa',
    nationName: COUNTRIES_GEO.nongpa?.shortName || '農帕',
    coords: { x: 874, y: 248 },
    isCapital: false,
    isOutpost: false,
    initialOwner: 'coalition',
    neutral: false,
    terrain: 'urban',
    baseIp: 4,
    resourceBonus: 1,
    resourceLabel: '農帕軍械重工',
    cpBonus: 0,
    isPort: false,
    isRecruitHub: true,
    minefield: false,
    isRepublicCore: false,
    isRepublicObjective: false,
    isUltimateObjective: false,
    landmarkTrait: null,
    desc: '農帕帝國東北內陸重工業與租借軍械生產基地，北連俄尼西亞維亞特、南通白石宮薩拉托。'
  },
  {
    id: 'kolen',
    name: '科倫港',
    fullName: '科倫港 (Kolen)',
    shortName: '科倫港',
    badgeName: '科倫港',
    outpostIcon: null,
    nationId: 'nongpa',
    nationName: COUNTRIES_GEO.nongpa?.shortName || '農帕',
    coords: { x: 924, y: 312 },
    isCapital: false,
    isOutpost: false,
    initialOwner: 'coalition',
    neutral: false,
    terrain: 'urban',
    baseIp: 4,
    resourceBonus: 0,
    resourceLabel: null,
    cpBonus: 0,
    isPort: true,
    isRecruitHub: true,
    minefield: false,
    isRepublicCore: false,
    isRepublicObjective: false,
    isUltimateObjective: false,
    landmarkTrait: null,
    desc: '農帕帝國東部深水軍港與皇室海軍護航艦隊母港，扼守東部外海商道。'
  },
  {
    id: 'cadis',
    name: '卡迪斯',
    fullName: '卡迪斯 (Cadis)',
    shortName: '卡迪斯',
    badgeName: '卡迪斯',
    outpostIcon: null,
    nationId: 'nongpa',
    nationName: COUNTRIES_GEO.nongpa?.shortName || '農帕',
    coords: { x: 894, y: 454 },
    isCapital: false,
    isOutpost: false,
    initialOwner: 'coalition',
    neutral: false,
    terrain: 'plains',
    baseIp: 2,
    resourceBonus: 0,
    resourceLabel: null,
    cpBonus: 0,
    isPort: true,
    isRecruitHub: false,
    minefield: false,
    isRepublicCore: false,
    isRepublicObjective: false,
    isUltimateObjective: false,
    landmarkTrait: null,
    desc: '農帕南部熱帶種植園與東南沿海經濟重心，連接薩拉托與南翼維羅特走廊。'
  },
  // v5.5 依 popDots 高密度紫點聚落帶增設之 6 座聯軍陣地（僅於 grand_campaign 啟用）
  {
    id: 'nongpa_east',
    name: '東農帕河谷鎮',
    fullName: '東農帕河谷鎮',
    shortName: '東農帕',
    badgeName: '東農帕',
    outpostIcon: null,
    nationId: 'nongpa',
    nationName: COUNTRIES_GEO.nongpa?.shortName || '農帕',
    coords: { x: 960, y: 392 },
    isCapital: false,
    isOutpost: false,
    initialOwner: 'coalition',
    neutral: false,
    terrain: 'plains',
    baseIp: 5,
    resourceBonus: 2,
    resourceLabel: '東岸糧倉兵站',
    cpBonus: 0,
    isPort: true,
    isRecruitHub: true,
    minefield: false,
    isRepublicCore: false,
    isRepublicObjective: false,
    isUltimateObjective: false,
    landmarkTrait: null,
    desc: '農帕東岸河谷高密度聚落帶，提供充沛後備兵員與沿海補給產能。'
  },
  {
    id: 'nongpa_north',
    name: '北農帕兵工廠',
    fullName: '北農帕兵工廠',
    shortName: '北農帕',
    badgeName: '北農帕',
    outpostIcon: null,
    nationId: 'nongpa',
    nationName: COUNTRIES_GEO.nongpa?.shortName || '農帕',
    coords: { x: 812, y: 236 },
    isCapital: false,
    isOutpost: false,
    initialOwner: 'coalition',
    neutral: false,
    terrain: 'urban',
    baseIp: 4,
    resourceBonus: 2,
    resourceLabel: '北原軍工帶',
    cpBonus: 0,
    isPort: false,
    isRecruitHub: true,
    minefield: false,
    isRepublicCore: false,
    isRepublicObjective: false,
    isUltimateObjective: false,
    landmarkTrait: null,
    desc: '農帕北境平原聚落與軍械工廠帶，串連維亞特、克萊佩與塔林加鐵路動脈。'
  },
  {
    id: 'hilotina_south',
    name: '希洛南岸陣地',
    fullName: '希洛南岸陣地',
    shortName: '希南岸',
    badgeName: '希南岸',
    outpostIcon: null,
    nationId: 'hilotina',
    nationName: COUNTRIES_GEO.hilotina?.shortName || '希洛蒂納',
    coords: { x: 574, y: 422 },
    isCapital: false,
    isOutpost: false,
    initialOwner: 'coalition',
    neutral: false,
    terrain: 'urban',
    baseIp: 4,
    resourceBonus: 2,
    resourceLabel: '南岸聚落徵兵區',
    cpBonus: 0,
    isPort: true,
    isRecruitHub: true,
    minefield: false,
    isRepublicCore: false,
    isRepublicObjective: false,
    isUltimateObjective: false,
    landmarkTrait: null,
    desc: '希洛蒂納南部沿海人口密集走廊，支撐南翼反撲與側翼迂迴防線。'
  },
  {
    id: 'vitifania_valley',
    name: '維提東谷堡',
    fullName: '維提東谷堡',
    shortName: '維提東谷',
    badgeName: '維提谷',
    outpostIcon: null,
    nationId: 'vitifania',
    nationName: COUNTRIES_GEO.vitifania?.shortName || '維提方亞',
    coords: { x: 648, y: 334 },
    isCapital: false,
    isOutpost: false,
    initialOwner: 'coalition',
    neutral: false,
    terrain: 'highland_pass',
    baseIp: 3,
    resourceBonus: 2,
    resourceLabel: '河谷聯軍兵站',
    cpBonus: 0,
    isPort: false,
    isRecruitHub: true,
    minefield: false,
    isRepublicCore: false,
    isRepublicObjective: false,
    isUltimateObjective: false,
    landmarkTrait: null,
    desc: '維提方亞東側河谷聚落要衝，拱衛索菲維亞並扼守通往阿爾卡的高原鐵路。'
  },
  {
    id: 'kalmo_ridge',
    name: '卡爾莫東陵堡',
    fullName: '卡爾莫東陵堡',
    shortName: '卡東陵',
    badgeName: '卡東陵',
    outpostIcon: null,
    nationId: 'empire',
    nationName: COUNTRIES_GEO.empire?.shortName || '染柒帝國',
    coords: { x: 351, y: 450 },
    isCapital: false,
    isOutpost: false,
    initialOwner: 'coalition',
    neutral: false,
    terrain: 'highland_pass',
    baseIp: 3,
    resourceBonus: 1,
    resourceLabel: '西線聚落堡壘',
    cpBonus: 0,
    isPort: false,
    isRecruitHub: true,
    minefield: false,
    isRepublicCore: false,
    isRepublicObjective: false,
    isUltimateObjective: false,
    landmarkTrait: null,
    desc: '染柒帝國東領人口聚落防線，位於德雷瓦與卡爾莫之間，加深西線鐵路縱深。'
  },
  {
    id: 'empire_northbay',
    name: '北灣軍港鎮',
    fullName: '北灣軍港鎮',
    shortName: '北灣港',
    badgeName: '北灣港',
    outpostIcon: null,
    nationId: 'empire',
    nationName: COUNTRIES_GEO.empire?.shortName || '染柒帝國',
    coords: { x: 291, y: 232 },
    isCapital: false,
    isOutpost: false,
    initialOwner: 'coalition',
    neutral: false,
    terrain: 'urban',
    baseIp: 4,
    resourceBonus: 2,
    resourceLabel: '帝國北岸船廠',
    cpBonus: 0,
    isPort: true,
    isRecruitHub: true,
    minefield: false,
    isRepublicCore: false,
    isRepublicObjective: false,
    isUltimateObjective: false,
    landmarkTrait: null,
    desc: '染柒帝國西陸北灣重鎮與造船基地，支撐皇家艦隊後勤與帝都北翼防禦。'
  }
];

export const WG_CITIES = [...MAIN_CITIES, ...WG_EXTRA_MAIN_CITIES, ...OUTPOST_CITIES];

export const WG_CITY_BY_ID = Object.fromEntries(WG_CITIES.map((c) => [c.id, c]));

// 對齊 data/mapGeo.js 的 STRATEGIC_RAILWAYS，保留鐵路總線清單以供查閱與驗證
export const WG_RAILWAY_REF_COUNT = STRATEGIC_RAILWAYS.length;

// 35 節點無向拓撲網：22 鐵路 + 38 陸路 + 16 海峽／外海航道（共 76 條邊）
const RAW_EDGES = [
  // 戰略鐵路（22 條）
  { a: 'erna', b: 'yindong', type: 'rail', label: '雙子星動脈' },
  { a: 'yindong', b: 'op_west_isthmus', type: 'rail', label: '西線鐵路（東段）' },
  { a: 'op_west_isthmus', b: 'op_blackstone_bend', type: 'rail', label: '西線鐵路・地峽段' },
  { a: 'op_blackstone_bend', b: 'dreva', type: 'rail', label: '西線鐵路・黑石彎道段' },
  { a: 'dreva', b: 'kalmo', type: 'rail', label: '西線鐵路' },
  { a: 'osviren', b: 'heland', type: 'rail', label: '帝都本土鐵路' },
  { a: 'erna', b: 'op_whitewater', type: 'rail', label: '白水界河鐵路' },
  { a: 'op_whitewater', b: 'oslaiwen', type: 'rail', label: '東線主幹線' },
  { a: 'oslaiwen', b: 'op_rilef_granary', type: 'rail', label: '黑土糧倉鐵路' },
  { a: 'op_rilef_granary', b: 'op_west_russ', type: 'rail', label: '西俄煤田支線' },
  { a: 'op_west_russ', b: 'vyat', type: 'rail', label: '北俄煤運鐵路' },
  { a: 'op_heiquan', b: 'sofiavia', type: 'rail', label: '黑泉油田支線' },
  { a: 'sarato', b: 'klaiped', type: 'rail', label: '高原鐵路幹線' },
  { a: 'klaiped', b: 'op_plateau_pass', type: 'rail', label: '高原東隘口鐵路' },
  { a: 'op_plateau_pass', b: 'alka', type: 'rail', label: '高原鐵路中段' },
  { a: 'alka', b: 'sofiavia', type: 'rail', label: '高原鐵路西段' },
  { a: 'alka', b: 'kals', type: 'rail', label: '高原北支' },
  { a: 'alka', b: 'sewan', type: 'rail', label: '高原南支' },
  { a: 'kals', b: 'vyat', type: 'rail', label: '北境聯絡線' },
  { a: 'vyat', b: 'talinga', type: 'rail', label: '北俄—農帕鐵路' },
  { a: 'talinga', b: 'sarato', type: 'rail', label: '農帕南北幹線' },
  { a: 'talinga', b: 'kolen', type: 'rail', label: '科倫軍港支線' },

  // 陸路連線（38 條）
  { a: 'yindong', b: 'alvia', type: 'land' },
  { a: 'yindong', b: 'op_whitewater', type: 'land' },
  { a: 'yindong', b: 'op_heiquan', type: 'land' },
  { a: 'op_whitewater', b: 'op_heiquan', type: 'land' },
  { a: 'op_heiquan', b: 'alvia', type: 'land' },
  { a: 'alvia', b: 'op_wind_pass', type: 'land' },
  { a: 'op_wind_pass', b: 'sefir', type: 'land' },
  { a: 'op_wind_pass', b: 'op_heiquan', type: 'land' },
  { a: 'sefir', b: 'dreva', type: 'land' },
  { a: 'lorili', b: 'dreva', type: 'land' },
  { a: 'lorili', b: 'kalmo', type: 'land' },
  { a: 'lorili', b: 'sefir', type: 'land' },
  { a: 'alvia', b: 'sofiavia', type: 'land' },
  { a: 'alvia', b: 'sewan', type: 'land' },
  { a: 'sofiavia', b: 'sewan', type: 'land' },
  { a: 'oslaiwen', b: 'sofiavia', type: 'land' },
  { a: 'op_rilef_granary', b: 'kals', type: 'land' },
  { a: 'op_rilef_granary', b: 'sofiavia', type: 'land' },
  { a: 'op_rilef_granary', b: 'alka', type: 'land' },
  { a: 'op_west_russ', b: 'kals', type: 'land' },
  { a: 'op_west_russ', b: 'holg', type: 'land' },
  { a: 'op_plateau_pass', b: 'kals', type: 'land' },
  { a: 'vyat', b: 'holg', type: 'land' },
  { a: 'kals', b: 'klaiped', type: 'land' },
  { a: 'sewan', b: 'valen', type: 'land' },
  { a: 'sarato', b: 'valen', type: 'land' },
  { a: 'sarato', b: 'virot', type: 'land' },
  { a: 'valen', b: 'virot', type: 'land' },
  { a: 'virot', b: 'malvi', type: 'land' },
  { a: 'osviren', b: 'molga', type: 'land' },
  { a: 'heland', b: 'molga', type: 'land' },
  { a: 'molga', b: 'verendan', type: 'land' },
  { a: 'op_shajidar', b: 'molga', type: 'land' },
  { a: 'op_shajidar', b: 'heland', type: 'land' },
  { a: 'talinga', b: 'klaiped', type: 'land' },
  { a: 'kolen', b: 'sarato', type: 'land' },
  { a: 'sarato', b: 'cadis', type: 'land' },
  { a: 'cadis', b: 'virot', type: 'land' },

  // 海峽／外海航道（16 條）
  { a: 'lorili', b: 'heland', type: 'sea', supplyStrait: true },
  { a: 'lorili', b: 'osviren', type: 'sea', supplyStrait: false },
  { a: 'kalmo', b: 'osviren', type: 'sea', supplyStrait: true },
  { a: 'osviren', b: 'heland', type: 'sea', supplyStrait: true },
  { a: 'heland', b: 'molga', type: 'sea', supplyStrait: true },
  { a: 'osviren', b: 'molga', type: 'sea', supplyStrait: true },
  { a: 'malvi', b: 'sarato', type: 'sea', supplyStrait: true },
  { a: 'kolen', b: 'cadis', type: 'sea', supplyStrait: true },
  { a: 'cadis', b: 'malvi', type: 'sea', supplyStrait: true },
  { a: 'kalmo', b: 'molga', type: 'sea', supplyStrait: false },
  { a: 'kalmo', b: 'heland', type: 'sea', supplyStrait: false },
  { a: 'kalmo', b: 'erna', type: 'sea', supplyStrait: false },
  { a: 'kalmo', b: 'malvi', type: 'sea', supplyStrait: false },
  { a: 'kalmo', b: 'sarato', type: 'sea', supplyStrait: false },
  { a: 'sewan', b: 'malvi', type: 'sea', supplyStrait: false },
  { a: 'kolen', b: 'malvi', type: 'sea', supplyStrait: false },

  // v5.5 新增 6 座紫點密集區聯軍陣地拓撲連線
  { a: 'nongpa_east', b: 'kolen', type: 'rail', label: '東農帕沿海鐵路' },
  { a: 'nongpa_east', b: 'sarato', type: 'land' },
  { a: 'nongpa_east', b: 'cadis', type: 'land' },
  { a: 'nongpa_east', b: 'kolen', type: 'sea', supplyStrait: true },
  { a: 'nongpa_east', b: 'cadis', type: 'sea', supplyStrait: true },

  { a: 'nongpa_north', b: 'vyat', type: 'rail', label: '北農帕軍工幹線' },
  { a: 'nongpa_north', b: 'talinga', type: 'rail', label: '北原兵工支線' },
  { a: 'nongpa_north', b: 'klaiped', type: 'land' },
  { a: 'nongpa_north', b: 'kals', type: 'land' },

  { a: 'hilotina_south', b: 'alvia', type: 'land' },
  { a: 'hilotina_south', b: 'op_wind_pass', type: 'land' },
  { a: 'hilotina_south', b: 'sofiavia', type: 'land' },
  { a: 'hilotina_south', b: 'sewan', type: 'land' },
  { a: 'hilotina_south', b: 'sewan', type: 'sea', supplyStrait: false },
  { a: 'hilotina_south', b: 'lorili', type: 'sea', supplyStrait: false },

  { a: 'vitifania_valley', b: 'sofiavia', type: 'rail', label: '維提東谷鐵路' },
  { a: 'vitifania_valley', b: 'alka', type: 'rail', label: '東谷高原鐵路' },
  { a: 'vitifania_valley', b: 'op_rilef_granary', type: 'land' },
  { a: 'vitifania_valley', b: 'sewan', type: 'land' },

  { a: 'kalmo_ridge', b: 'dreva', type: 'rail', label: '西線東陵鐵路' },
  { a: 'kalmo_ridge', b: 'kalmo', type: 'rail', label: '卡東陵支線' },
  { a: 'kalmo_ridge', b: 'lorili', type: 'land' },

  { a: 'empire_northbay', b: 'molga', type: 'land' },
  { a: 'empire_northbay', b: 'osviren', type: 'land' },
  { a: 'empire_northbay', b: 'molga', type: 'sea', supplyStrait: true },
  { a: 'empire_northbay', b: 'osviren', type: 'sea', supplyStrait: true }
];

export const WG_EDGES = RAW_EDGES.map((e, idx) => {
  const ca = WG_CITY_BY_ID[e.a];
  const cb = WG_CITY_BY_ID[e.b];
  const distKm = ca && cb ? Math.round(computeDistanceKm(ca.coords, cb.coords)) : 0;
  return {
    id: `e_${idx}_${e.a}_${e.b}_${e.type}`,
    a: e.a,
    b: e.b,
    type: e.type,
    supplyStrait: Boolean(e.supplyStrait),
    label: e.label || (e.type === 'rail' ? '戰略鐵路' : e.type === 'sea' ? (e.supplyStrait ? '海峽補給航道' : '外海航道') : '陸路'),
    distKm
  };
});

export const WG_ADJ = {};
for (const c of WG_CITIES) {
  WG_ADJ[c.id] = [];
}
for (const e of WG_EDGES) {
  if (!WG_ADJ[e.a] || !WG_ADJ[e.b]) continue;
  WG_ADJ[e.a].push({ to: e.b, type: e.type, supplyStrait: e.supplyStrait, distKm: e.distKm, edgeId: e.id });
  WG_ADJ[e.b].push({ to: e.a, type: e.type, supplyStrait: e.supplyStrait, distKm: e.distKm, edgeId: e.id });
}

export function getEdgeSummaryCounts() {
  let rail = 0;
  let land = 0;
  let sea = 0;
  for (const e of WG_EDGES) {
    if (e.type === 'rail') rail++;
    else if (e.type === 'sea') sea++;
    else land++;
  }
  return { total: WG_EDGES.length, rail, land, sea };
}

export function getCityDistanceKm(aId, bId) {
  const ca = WG_CITY_BY_ID[aId];
  const cb = WG_CITY_BY_ID[bId];
  if (!ca || !cb) return Infinity;
  return computeDistanceKm(ca.coords, cb.coords);
}

/**
 * 依 KM_PER_SVG_UNIT 計算 600 km 空降可達目標城（排除自身與中立緩衝城）
 */
export function getAirborneTargets(fromCityId, maxKm = WG_AIRBORNE_RANGE_KM) {
  const src = WG_CITY_BY_ID[fromCityId];
  if (!src) return [];
  const out = [];
  for (const c of WG_CITIES) {
    if (c.id === fromCityId || c.neutral) continue;
    const distKm = computeDistanceKm(src.coords, c.coords);
    if (distKm <= maxKm) {
      out.push({ cityId: c.id, distKm: Math.round(distKm) });
    }
  }
  return out;
}

export { KM_PER_SVG_UNIT };

// 補給源定義
export const WG_SUPPLY_SOURCES = {
  republic: {
    permanent: ['erna', 'yindong'],
    capturable: ['sofiavia', 'oslaiwen']
  },
  coalition: {
    permanent: ['osviren', 'sarato'],
    capturable: []
  }
};

export const WG_REPUBLIC_CORE = ['erna', 'yindong'];
export const WG_REPUBLIC_OBJECTIVES = ['oslaiwen', 'alvia', 'sefir', 'sofiavia', 'kalmo'];
export const WG_ULTIMATE_OBJECTIVES = [...WG_REPUBLIC_OBJECTIVES, 'osviren', 'sarato'];

export const WG_INITIAL_IP = {
  republic: 90,
  coalition: 35
};

// 開局部署（每城最多 1 支主力棋子）
export const WG_INITIAL_UNITS = [
  // 兩姑寺共和國：4 支主力（預支駐防西線地峽堡與白水界河橋堡，保留 75 IP 靈活徵兵雙線展開）
  { faction: 'republic', type: 'train', cityId: 'yindong', strength: 100, name: '殷東裝甲突擊列車' },
  { faction: 'republic', type: 'airborne', cityId: 'erna', strength: 100, name: '二納空運魔導旅' },
  { faction: 'republic', type: 'infantry', cityId: 'op_west_isthmus', strength: 70, entrenched: true, name: '西線地峽守備師' },
  { faction: 'republic', type: 'infantry', cityId: 'op_whitewater', strength: 65, entrenched: true, name: '白水界河先遣師' },

  // 反白族聯軍：14 支分散佈防（帝國西線＋高原東線＋帝都灣艦隊＋紫點密集區新陣地駐軍）
  { faction: 'coalition', type: 'infantry', cityId: 'oslaiwen', strength: 42, name: '黎萊弗守備師' },
  { faction: 'coalition', type: 'infantry', cityId: 'alvia', strength: 65, name: '阿爾維亞翼族師' },
  { faction: 'coalition', type: 'infantry', cityId: 'sefir', strength: 70, name: '塞菲爾空防旅' },
  { faction: 'coalition', type: 'infantry', cityId: 'sofiavia', strength: 85, name: '索菲維亞近衛師' },
  { faction: 'coalition', type: 'infantry', cityId: 'op_blackstone_bend', strength: 48, name: '黑石彎道前哨營' },
  { faction: 'coalition', type: 'infantry', cityId: 'dreva', strength: 75, entrenched: true, name: '德雷瓦朋族鐵路師' },
  { faction: 'coalition', type: 'train', cityId: 'kalmo', strength: 90, name: '皇冠裁決號重甲列車' },
  { faction: 'coalition', type: 'fleet', cityId: 'osviren', strength: 100, name: '皇家近衛鐵甲艦隊' },
  { faction: 'coalition', type: 'infantry', cityId: 'alka', strength: 75, name: '阿爾卡高原師' },
  { faction: 'coalition', type: 'train', cityId: 'sarato', strength: 95, name: '薩拉托高原裝甲團' },
  { faction: 'coalition', type: 'infantry', cityId: 'vyat', strength: 60, name: '西俄凍土步兵師' },
  { faction: 'coalition', type: 'infantry', cityId: 'hilotina_south', strength: 65, name: '希南岸守備師' },
  { faction: 'coalition', type: 'infantry', cityId: 'vitifania_valley', strength: 60, name: '維提東谷駐防營' },
  { faction: 'coalition', type: 'infantry', cityId: 'nongpa_east', strength: 65, name: '東農帕後備步兵師' }
];
