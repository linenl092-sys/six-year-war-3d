// 《總署長的六年》v7.5 純資料模組（零 DOM / Three.js 依賴，含 72 張條件分支事件卡）
// 四大物理死線（糧食・通膨・兵力・四代魔法）＋穩定器炸膛實戰化重構
import { DIRECTOR_EXTRA_EVENTS } from './directorEventsExtra.js';

// 與 src/state.js 二納→薩拉托 2,100 km 基準完全一致
export const KM_PER_SVG_UNIT = 2100 / 280.5244;
export const AIRBORNE_RANGE_KM = 600;

export const GAME_DIFFICULTIES = {
  standard: {
    id: 'standard',
    label: '標準參謀',
    desc: '適合首輪熟悉資源死線與安西／正史／地獄分支。',
    combatBonus: 6,
    aiIntensity: 0.85,
    magicRateMult: 0.95,
    drainOffset: 0
  },
  iron: {
    id: 'iron',
    label: '鐵血總署',
    desc: '敵軍反撲猛烈、耗損加劇、四代威脅逼近更快。',
    combatBonus: -4,
    aiIntensity: 1.15,
    magicRateMult: 1.15,
    drainOffset: -1
  },
  inferno: {
    id: 'inferno',
    label: '煉獄 1v15',
    desc: '開局全 15 國同時宣戰圍攻（聯邦不退戰、農帕首季總動員、禁用安西藍線停戰），唯有限時 24 季內雙陷奧斯維倫＋薩拉托方為勝利！',
    combatBonus: -7,
    aiIntensity: 1.25,
    magicRateMult: 1.18,
    drainOffset: -1,
    isInferno: true,
    federationRaidChance: 0.75,
    federationRaidDamage: { oil: 4, grain: 3, stability: 2 },
    firstCapitalBonus: { oil: 12, grain: 12, ammo: 12, stability: 10 }
  }
};

export const HOME_BASE = {
  id: 'lianggusi_home',
  name: '雙子星本土（二納／殷東）',
  coords: { x: 557.4, y: 298.8 },
  nationId: 'lianggusi'
};

// 4 個嚴格落於兩姑寺核心本土 (lianggusi:0) 內的集結／整補錨點
export const HOME_ANCHORS = {
  HOME_BASE: {
    id: 'HOME_BASE',
    name: '雙子星中央（二納／殷東）',
    shortName: '雙子星',
    coords: { x: 557.4, y: 298.8 },
    isHome: true
  },
  HOME_EAST: {
    id: 'HOME_EAST',
    name: '雙子星北側（二納北郊）',
    shortName: '二納北側',
    coords: { x: 562.5, y: 279.0 },
    isHome: true
  },
  HOME_SOUTH: {
    id: 'HOME_SOUTH',
    name: '雙子星南側（殷東南郊）',
    shortName: '殷東南側',
    coords: { x: 556.0, y: 324.0 },
    isHome: true
  },
  HOME_WEST: {
    id: 'HOME_WEST',
    name: '殷東西側鐵路集結區',
    shortName: '殷東西側',
    coords: { x: 522.0, y: 342.0 },
    isHome: true
  }
};

export const HOME_ANCHOR_IDS = Object.keys(HOME_ANCHORS);

// 無向戰區鄰接表（涵蓋 4 本土錨點 + 19 戰區，100% 雙向對稱）
export const THEATER_ADJACENCY = {
  HOME_BASE: ['HOME_EAST', 'HOME_SOUTH', 'HOME_WEST', 'oslaiwen', 'heiquan', 'yindong_west'],
  HOME_EAST: ['HOME_BASE', 'HOME_SOUTH', 'oslaiwen'],
  HOME_SOUTH: ['HOME_BASE', 'HOME_EAST', 'HOME_WEST', 'heiquan', 'alvia', 'yindong_west'],
  HOME_WEST: ['HOME_BASE', 'HOME_SOUTH', 'yindong_west', 'dreva'],
  yindong_west: ['HOME_WEST', 'HOME_BASE', 'HOME_SOUTH', 'dreva'],
  dreva: ['yindong_west', 'HOME_WEST', 'kalmo'],
  kalmo: ['dreva', 'osviren'],
  osviren: ['kalmo'],
  oslaiwen: ['HOME_EAST', 'HOME_BASE', 'rilef_east', 'heiquan', 'kals'],
  rilef_east: ['oslaiwen', 'west_russ', 'sofiavia', 'kals', 'alka'],
  west_russ: ['rilef_east', 'kals', 'vyat'],
  heiquan: ['HOME_SOUTH', 'HOME_BASE', 'oslaiwen', 'alvia', 'sofiavia'],
  alvia: ['heiquan', 'HOME_SOUTH', 'sefir', 'sofiavia'],
  sefir: ['alvia', 'sofiavia'],
  sofiavia: ['heiquan', 'rilef_east', 'alvia', 'sefir', 'sewan_south', 'alka'],
  sewan_south: ['sofiavia', 'alka', 'valen_virot', 'malvi'],
  alka: ['sofiavia', 'rilef_east', 'kals', 'klaiped', 'sewan_south'],
  kals: ['oslaiwen', 'rilef_east', 'alka', 'west_russ', 'vyat', 'klaiped'],
  vyat: ['west_russ', 'kals'],
  klaiped: ['alka', 'kals', 'sarato'],
  sarato: ['klaiped', 'valen_virot', 'malvi'],
  valen_virot: ['sewan_south', 'sarato', 'malvi'],
  malvi: ['sewan_south', 'valen_virot', 'sarato']
};

// 戰區對應之 3D 鐵路破襲區段與橋梁座標（對齊 data/mapGeo.js STRATEGIC_RAILWAYS segment key）
export const THEATER_RAIL_MAP = {
  yindong_west: {
    segmentKey: 'rail-west-dreva:west-eastcont',
    coords: { x: 468, y: 372 },
    label: '西線地峽鐵路橋',
    connectedTheaters: ['yindong_west', 'dreva']
  },
  dreva: {
    segmentKey: 'rail-west-dreva:west-eastcont',
    coords: { x: 392, y: 440 },
    label: '德雷瓦鐵路主橋',
    connectedTheaters: ['dreva', 'kalmo']
  },
  kalmo: {
    segmentKey: 'rail-west-dreva:west-eastcont',
    coords: { x: 344, y: 458 },
    label: '卡爾莫沿海鐵路段',
    connectedTheaters: ['kalmo', 'dreva']
  },
  oslaiwen: {
    segmentKey: 'rail-east-main:east-trunk',
    coords: { x: 586, y: 264 },
    label: '白水—奧斯萊文鐵路',
    connectedTheaters: ['oslaiwen', 'rilef_east']
  },
  rilef_east: {
    segmentKey: 'rail-east-main:east-trunk',
    coords: { x: 636, y: 244 },
    label: '黎萊弗黑土幹線',
    connectedTheaters: ['rilef_east', 'west_russ']
  },
  west_russ: {
    segmentKey: 'rail-east-main:east-coal-branch',
    coords: { x: 696, y: 242 },
    label: '西俄煤田北岔線',
    connectedTheaters: ['west_russ']
  },
  heiquan: {
    segmentKey: 'rail-eastern-plateau:plateau-main',
    coords: { x: 632, y: 340 },
    label: '索菲維亞東門高原鐵路橋',
    connectedTheaters: ['sofiavia', 'heiquan']
  },
  sofiavia: {
    segmentKey: 'rail-eastern-plateau:plateau-main',
    coords: { x: 632, y: 340 },
    label: '索菲維亞東門高原鐵路橋',
    connectedTheaters: ['sofiavia', 'heiquan']
  },
  alvia: {
    segmentKey: 'wing-canyon-depot',
    coords: { x: 525, y: 384 },
    label: '風息走廊翼衛前進補給站',
    connectedTheaters: ['alvia', 'sefir']
  },
  sefir: {
    segmentKey: 'wing-canyon-depot',
    coords: { x: 505, y: 392 },
    label: '塞菲爾空防補給索道',
    connectedTheaters: ['sefir', 'alvia']
  },
  sewan_south: {
    segmentKey: 'rail-eastern-plateau:plateau-sewan',
    coords: { x: 680, y: 414 },
    label: '塞萬鐵路樞紐入口',
    connectedTheaters: ['sewan_south']
  },
  alka: {
    segmentKey: 'rail-eastern-plateau:plateau-main',
    coords: { x: 684, y: 326 },
    label: '阿爾卡高原鐵路咽喉橋',
    connectedTheaters: ['alka', 'sofiavia', 'klaiped']
  },
  kals: {
    segmentKey: 'rail-eastern-plateau:plateau-kals',
    coords: { x: 722, y: 292 },
    label: '高原北支卡爾斯山隘線',
    connectedTheaters: ['kals', 'alka']
  },
  vyat: {
    segmentKey: 'rail-east-main:east-coal-branch',
    coords: { x: 700, y: 220 },
    label: '西俄凍土北線鐵路',
    connectedTheaters: ['vyat', 'west_russ']
  },
  klaiped: {
    segmentKey: 'rail-eastern-plateau:plateau-main',
    coords: { x: 794, y: 352 },
    label: '克萊佩高原東段鐵路樞紐',
    connectedTheaters: ['klaiped', 'sarato', 'alka']
  },
  sarato: {
    segmentKey: 'rail-eastern-plateau:plateau-main',
    coords: { x: 816.1, y: 388 },
    label: '薩拉托白石宮總樞紐鐵路',
    connectedTheaters: ['sarato', 'klaiped']
  },
  valen_virot: {
    segmentKey: 'rail-eastern-plateau:plateau-sewan',
    coords: { x: 752, y: 446 },
    label: '南方走廊農產補給道',
    connectedTheaters: ['valen_virot', 'sewan_south', 'sarato']
  },
  malvi: {
    segmentKey: 'rail-eastern-plateau:plateau-sewan',
    coords: { x: 808, y: 524 },
    label: '瑪爾維外海港埠補給線',
    connectedTheaters: ['malvi', 'valen_virot', 'sarato']
  }
};

// 6 支源自正史之 3D 兩姑寺部隊棋子
// 注意：維克多空運魔導旅副手為康拉德·萊曼少校（舊副連長霍爾已於風息天塹陣亡，嚴禁復活）
export const UNITS_DATA = [
  {
    id: 'army_west',
    name: '西線霍克集團軍',
    shortName: '霍克軍',
    role: 'regular',
    roleLabel: '常規主力',
    modelType: 'corps',
    color: '#ef4444',
    startLocation: 'yindong_west',
    homeLocation: 'HOME_WEST',
    initialUnlocked: true,
    initialStrength: 92,
    trait: '西線 +8% 勝率；駐防攔截 100% 抵銷反撲且減損 -30%'
  },
  {
    id: 'army_east',
    name: '東線第一軍團',
    shortName: '東一軍',
    role: 'regular',
    roleLabel: '常規主力',
    modelType: 'corps',
    color: '#f97316',
    startLocation: 'HOME_EAST',
    homeLocation: 'HOME_EAST',
    initialUnlocked: true,
    initialStrength: 95,
    trait: '東線 +8% 勝率；圍城削防提升至 +20%'
  },
  {
    id: 'army_south',
    name: '南路攻堅群',
    shortName: '南路群',
    role: 'regular',
    roleLabel: '常規主力',
    modelType: 'corps',
    color: '#eab308',
    startLocation: 'HOME_SOUTH',
    homeLocation: 'HOME_SOUTH',
    initialUnlocked: true,
    initialStrength: 90,
    trait: '南線 +8% 勝率；索菲維亞攻堅額外 +6%'
  },
  {
    id: 'spec_lucas',
    name: '盧卡斯裝甲團',
    shortName: '盧卡斯團',
    role: 'armor',
    roleLabel: '王牌裝甲',
    modelType: 'armor',
    color: '#facc15',
    startLocation: 'HOME_BASE',
    homeLocation: 'HOME_BASE',
    initialUnlocked: true,
    initialStrength: 96,
    detail: '編制 42 輛三號裝甲突擊車',
    trait: '無視鄰接跨戰線救火；閃擊額外 +14% 勝率並多截獲物資（耗油 +2）'
  },
  {
    id: 'spec_arnold',
    name: '阿諾德工兵營',
    shortName: '阿諾德營',
    role: 'engineer',
    roleLabel: '王牌工兵',
    modelType: 'engineer',
    color: '#22c55e',
    startLocation: 'HOME_WEST',
    homeLocation: 'HOME_WEST',
    initialUnlocked: true,
    initialStrength: 94,
    trait: '破襲 +22% 且省油彈、斷補 -22 防；配掘進機打德雷瓦/索菲維亞 +16% 勝率'
  },
  {
    id: 'spec_victor',
    name: '維克多空運魔導旅',
    shortName: '維克多旅',
    role: 'airborne',
    roleLabel: '空運王牌',
    modelType: 'airborne',
    color: '#38bdf8',
    startLocation: 'HOME_BASE',
    homeLocation: 'HOME_BASE',
    initialUnlocked: false,
    unlockProject: 'air_brigade',
    initialStrength: 100,
    deputy: '康拉德·萊曼少校',
    trait: '副手康拉德·萊曼少校；無視地形跨 600 km 空降、可直襲阿爾維亞／塞菲爾／塞萬、遠程空降瓦萊恩走廊等南翼據點與跨線炸橋'
  }
];

export const UNIT_BY_ID = Object.fromEntries(UNITS_DATA.map((u) => [u.id, u]));

// 4 種戰術指令＋駐防攔截與調防整補
export const TACTICS_DATA = [
  {
    id: 'assault',
    name: '重砲飽和強攻',
    shortName: '強攻',
    category: 'enemy',
    winBonus: 15,
    extraOil: 0,
    extraAmmo: 6,
    riskMult: 1.28,
    summary: '勝率 +15%、耗彈 +6、高傷亡；穩定器未檢修時帶炸膛風險。'
  },
  {
    id: 'blitz',
    name: '裝甲穿插閃擊',
    shortName: '閃擊',
    category: 'enemy',
    winBonus: 4,
    extraOil: 5,
    extraAmmo: 0,
    riskMult: 1.15,
    failRiskMult: 1.45,
    summary: '耗油 +5（盧卡斯 +7 / 額外 +14% 勝率）；勝時截獲敵軍油或糧。'
  },
  {
    id: 'siege',
    name: '圍城封鎖斷水',
    shortName: '圍城',
    category: 'enemy',
    winBonus: 0,
    costMult: 0.5,
    softenGain: 16,
    summary: '耗油彈減半、不奪城，穩定削防 +16%（東一軍 +20%）並壓制該目標反撲。'
  },
  {
    id: 'sabotage',
    name: '鐵路破襲／炸橋斷援',
    shortName: '破襲',
    category: 'enemy',
    oilCost: 3,
    ammoCost: 4,
    summary: '引爆 3D 鐵路紅叉 2 季，切斷該線敵軍反撲與西援並施加「斷補」-18 防。'
  },
  {
    id: 'defend',
    name: '駐防攔截',
    shortName: '駐防',
    category: 'friendly',
    oilCost: 1,
    ammoCost: 2,
    summary: '抵銷該地敵軍紅箭頭反撲並反傷來源防線（+6% 削弱）。'
  },
  {
    id: 'redeploy',
    name: '調防整補',
    shortName: '整補',
    category: 'friendly',
    oilCost: 1,
    grainCost: 2,
    summary: '移駐己方節點並回復 +18 戰力（本土錨點 +24、糧倉充裕 +4）；每回復 6 戰力耗 1 萬兵力，飢荒紅線僅可移防不回血。'
  }
];

export const TACTIC_BY_ID = Object.fromEntries(TACTICS_DATA.map((t) => [t.id, t]));

export const THEATERS_DATA = [
  // ===== 西線 =====
  {
    id: 'yindong_west',
    name: '西線地峽防線',
    shortName: '西線地峽',
    front: 'west',
    coords: { x: 472, y: 368 },
    isNaval: false,
    nationId: 'empire',
    plateKeys: [],
    cityIds: [],
    resourceIds: [],
    prereqs: [],
    supplyParents: ['HOME'],
    initialStatus: 'controlled',
    fortLayers: 1,
    baseDefense: 28,
    oilCost: 5,
    ammoCost: 8,
    troopRisk: 5,
    yields: { stability: 1 },
    attackKind: 'land',
    desc: '我方開局即固守之西線地峽防線與殷東西南鐵路橋咽喉，第 1 季即可直接反推德雷瓦。'
  },
  {
    id: 'dreva',
    name: '德雷瓦鐵路樞紐',
    shortName: '德雷瓦',
    front: 'west',
    coords: { x: 407.2, y: 437.8 },
    isNaval: false,
    nationId: 'empire',
    plateKeys: ['empire:2'],
    plateStatusWhenControlled: 'contested',
    cityIds: ['dreva'],
    resourceIds: [],
    prereqs: ['yindong_west'],
    supplyParents: ['yindong_west'],
    initialStatus: 'enemy',
    fortLayers: 1,
    baseDefense: 52,
    oilCost: 8,
    ammoCost: 14,
    troopRisk: 9,
    yields: { ammo: 3 },
    attackKind: 'land',
    desc: '染柒帝國東大陸鐵路動脈中樞；第 1 季即可強攻／閃擊／圍城／破襲，完工「魔導掘進機」後提供勝率 +22%、傷亡減半之破城加成。'
  },
  {
    id: 'kalmo',
    name: '卡爾莫軍港',
    shortName: '卡爾莫',
    front: 'west',
    coords: { x: 317.2, y: 471.1 },
    isNaval: false,
    nationId: 'empire',
    plateKeys: ['empire:2'],
    plateStatusWhenControlled: 'occupied',
    cityIds: ['kalmo'],
    resourceIds: [],
    prereqs: ['dreva'],
    supplyParents: ['dreva'],
    initialStatus: 'enemy',
    fortLayers: 1,
    baseDefense: 58,
    oilCost: 9,
    ammoCost: 15,
    troopRisk: 10,
    yields: { oil: 2, stability: 2 },
    attackKind: 'land',
    desc: '帝國東大陸最後軍事總部；攻克即可將帝國徹底逐出東大陸並開放跨海遠征航道。'
  },
  {
    id: 'osviren',
    name: '帝都灣・奧斯維倫',
    shortName: '奧斯維倫',
    front: 'west',
    coords: { x: 279.6, y: 476.9 },
    isNaval: true,
    nationId: 'empire',
    plateKeys: ['empire:0', 'empire:1', 'empire:3', 'empire:4'],
    plateStatusWhenControlled: 'occupied',
    cityIds: ['osviren', 'heland'],
    resourceIds: ['res-metal-2'],
    prereqs: ['kalmo'],
    supplyParents: ['kalmo'],
    initialStatus: 'enemy',
    fortLayers: 1,
    baseDefense: 96,
    oilCost: 18,
    ammoCost: 24,
    troopRisk: 14,
    yields: {},
    attackKind: 'naval',
    desc: '染柒帝國西海心臟，外海佈滿 4,000 枚水雷與 400mm 岸防巨砲。未完成 2 階「遠洋無畏艦與掃雷艦隊」強攻幾乎必敗折損 12 萬人！'
  },

  // ===== 東線 =====
  {
    id: 'oslaiwen',
    name: '奧斯萊文糧倉',
    shortName: '奧斯萊文',
    front: 'east',
    coords: { x: 562.1, y: 254.7 },
    isNaval: false,
    nationId: 'rilef',
    plateKeys: ['rilef:0'],
    plateStatusWhenControlled: 'contested',
    cityIds: ['oslaiwen'],
    resourceIds: [],
    prereqs: [],
    supplyParents: ['HOME'],
    initialStatus: 'enemy',
    fortLayers: 1,
    baseDefense: 30,
    oilCost: 5,
    ammoCost: 9,
    troopRisk: 6,
    yields: { grain: 8 },
    attackKind: 'land',
    desc: '黎萊弗緊貼西端海岬的要塞首都與保稅筒倉；奪下後每季淨增 8 存糧，須結合黎萊弗東、瓦萊恩走廊、化肥分流或配給策略共同平衡糧帳。'
  },
  {
    id: 'rilef_east',
    name: '黎萊弗中東部',
    shortName: '黎萊弗東',
    front: 'east',
    coords: { x: 655, y: 252 },
    isNaval: false,
    nationId: 'rilef',
    plateKeys: ['rilef:0'],
    plateStatusWhenControlled: 'occupied',
    cityIds: [],
    resourceIds: ['res-grain-1'],
    prereqs: ['oslaiwen'],
    supplyParents: ['oslaiwen'],
    initialStatus: 'enemy',
    fortLayers: 1,
    baseDefense: 40,
    oilCost: 7,
    ammoCost: 11,
    troopRisk: 7,
    yields: { grain: 6 },
    attackKind: 'land',
    desc: '黎萊弗中部黑土平原糧倉，攻陷後可北進西俄煤田，亦可從北翼威逼索菲維亞。'
  },
  {
    id: 'west_russ',
    name: '西俄露天煤田',
    shortName: '西俄煤田',
    front: 'east',
    coords: { x: 700, y: 220 },
    isNaval: false,
    nationId: 'russ',
    plateKeys: ['russ:0'],
    plateStatusWhenControlled: 'ceded-partial',
    cityIds: [],
    resourceIds: ['res-coal-1'],
    prereqs: ['rilef_east'],
    supplyParents: ['rilef_east'],
    initialStatus: 'enemy',
    fortLayers: 1,
    baseDefense: 46,
    oilCost: 8,
    ammoCost: 12,
    troopRisk: 8,
    yields: { ammo: 5, stability: 3 },
    attackKind: 'land',
    desc: '俄尼西亞西境寒帶煤田走廊，奪下可大幅緩解冬季燃料與高爐焦煤壓力。'
  },

  // ===== 南線 =====
  {
    id: 'heiquan',
    name: '黑泉盆地油田',
    shortName: '黑泉油田',
    front: 'south',
    coords: { x: 593.5, y: 348 },
    isNaval: false,
    nationId: 'vitifania',
    plateKeys: ['vitifania:0'],
    plateStatusWhenControlled: 'contested',
    cityIds: [],
    resourceIds: ['res-oil-1'],
    prereqs: [],
    supplyParents: ['HOME'],
    initialStatus: 'enemy',
    fortLayers: 1,
    baseDefense: 34,
    oilCost: 6,
    ammoCost: 10,
    troopRisk: 6,
    yields: { oil: 12 },
    attackKind: 'land',
    desc: '維提方亞西部生命線油井群（含伴生輕質凝析油井）；奪下後每季淨增 12 原油，是續戰與停戰關鍵。'
  },
  {
    id: 'alvia',
    name: '希北首都阿爾維亞',
    shortName: '阿爾維亞',
    front: 'south',
    coords: { x: 560.8, y: 374.2 },
    isNaval: false,
    nationId: 'hilotina',
    plateKeys: ['hilotina:0'],
    plateStatusWhenControlled: 'contested',
    cityIds: ['alvia'],
    resourceIds: [],
    prereqs: ['heiquan'],
    altPrereqProject: 'air_brigade',
    supplyParents: ['HOME', 'heiquan'],
    initialStatus: 'enemy',
    fortLayers: 1,
    baseDefense: 44,
    oilCost: 7,
    ammoCost: 11,
    troopRisk: 8,
    yields: { stability: 1 },
    magicSlowdown: 1.5,
    attackKind: 'air',
    desc: '希洛蒂納北部首都；可用「第一空運魔導突擊旅」直接越境突襲，奪下後減緩東方四代魔法研發速度。'
  },
  {
    id: 'sefir',
    name: '塞菲爾空防要塞',
    shortName: '塞菲爾',
    front: 'south',
    coords: { x: 488.7, y: 395.7 },
    isNaval: false,
    nationId: 'hilotina',
    plateKeys: ['hilotina:0'],
    plateStatusWhenControlled: 'occupied',
    cityIds: ['sefir'],
    resourceIds: ['res-metal-1'],
    prereqs: ['alvia'],
    supplyParents: ['alvia'],
    initialStatus: 'enemy',
    fortLayers: 1,
    baseDefense: 54,
    oilCost: 8,
    ammoCost: 14,
    troopRisk: 10,
    yields: { ammo: 4 },
    magicSlowdown: 1.0,
    attackKind: 'air',
    desc: '緊鄰風息天塹的高空要塞與魔金礦區；攻克後徹底覆滅希洛蒂納並解放南翼重砲，對索菲維亞提供 +16% 攻堅加成。'
  },
  {
    id: 'sofiavia',
    name: '維提方亞首都索菲維亞',
    shortName: '索菲維亞',
    front: 'south',
    coords: { x: 606, y: 340.1 },
    isNaval: false,
    nationId: 'vitifania',
    plateKeys: ['vitifania:0'],
    plateStatusWhenControlled: 'occupied',
    cityIds: ['sofiavia'],
    resourceIds: [],
    prereqs: ['heiquan', 'rilef_east'],
    supplyParents: ['heiquan', 'rilef_east'],
    initialStatus: 'enemy',
    fortLayers: 2,
    baseDefense: 58,
    layer2Defense: 68,
    oilCost: 10,
    ammoCost: 16,
    troopRisk: 12,
    yields: { oil: 4, stability: 3 },
    attackKind: 'land',
    desc: '千年古都與東方四代魔法研發核心，採「外圍圍城 → 地下三層終局爆破」雙層城防；徹底攻陷後四代威脅立即歸零！'
  },
  {
    id: 'sewan_south',
    name: '塞萬與南邦突擊',
    shortName: '塞萬南邦',
    front: 'south',
    coords: { x: 648.8, y: 426.4 },
    isNaval: false,
    nationId: 'shangwangtuo',
    plateKeys: ['shangwangtuo:0'],
    plateStatusWhenControlled: 'ceded-partial',
    cityIds: ['sewan'],
    resourceIds: [],
    prereqs: ['sofiavia'],
    supplyParents: ['sofiavia'],
    initialStatus: 'enemy',
    fortLayers: 1,
    baseDefense: 50,
    oilCost: 8,
    ammoCost: 13,
    troopRisk: 8,
    yields: { grain: 3, stability: 2 },
    attackKind: 'land',
    desc: '尚旺脫商業首都塞萬與南邦門戶，奪下即代表陸上版圖逼近黃線歷史極限。'
  },

  // ===== 東線與外圍大陸（v3.7 擴編 7 戰區） =====
  {
    id: 'alka',
    name: '安薩思・阿爾卡高原要塞',
    shortName: '阿爾卡',
    front: 'east',
    coords: { x: 712.7, y: 311.8 },
    isNaval: false,
    nationId: 'ansas',
    plateKeys: ['ansas:0'],
    plateStatusWhenControlled: 'occupied',
    cityIds: ['alka'],
    resourceIds: [],
    prereqs: ['sofiavia', 'rilef_east', 'kals', 'klaiped', 'sewan_south'],
    supplyParents: ['rilef_east', 'kals', 'sofiavia', 'sewan_south'],
    initialStatus: 'enemy',
    fortLayers: 1,
    baseDefense: 56,
    oilCost: 8,
    ammoCost: 14,
    troopRisk: 9,
    yields: { ammo: 4 },
    attackKind: 'land',
    desc: '高原鐵路咽喉要塞！攻陷後立刻切斷農帕西援索菲維亞的鐵路命脈（索菲維亞防禦大降、農帕西援紅箭頭失效），並每季提供 +4 彈藥／金屬產能。'
  },
  {
    id: 'kals',
    name: '南班時・卡爾斯山隘',
    shortName: '卡爾斯',
    front: 'east',
    coords: { x: 734.3, y: 273.1 },
    isNaval: false,
    nationId: 'nanbanshi',
    plateKeys: ['nanbanshi:0'],
    plateStatusWhenControlled: 'occupied',
    cityIds: ['kals'],
    resourceIds: [],
    prereqs: ['oslaiwen', 'rilef_east', 'alka', 'west_russ', 'klaiped'],
    supplyParents: ['oslaiwen', 'rilef_east', 'west_russ', 'alka'],
    initialStatus: 'enemy',
    fortLayers: 1,
    baseDefense: 48,
    oilCost: 7,
    ammoCost: 12,
    troopRisk: 8,
    yields: { ammo: 2 },
    attackKind: 'land',
    desc: '東線北支高原門戶，提供山岳礦產（每季 +2 彈藥）並可繞開索菲維亞直接北夾西俄或東插烏利克地。'
  },
  {
    id: 'vyat',
    name: '俄尼西亞・維亞特凍土核心',
    shortName: '維亞特',
    front: 'east',
    coords: { x: 780.6, y: 154 },
    isNaval: false,
    nationId: 'russ',
    plateKeys: ['russ:0'],
    plateStatusWhenControlled: 'occupied',
    cityIds: ['vyat'],
    resourceIds: [],
    prereqs: ['west_russ', 'kals'],
    supplyParents: ['west_russ', 'kals'],
    initialStatus: 'enemy',
    fortLayers: 1,
    baseDefense: 54,
    oilCost: 9,
    ammoCost: 13,
    troopRisk: 9,
    yields: { stability: 3, ammo: 3 },
    attackKind: 'land',
    desc: '俄尼西亞北境凍土中樞；攻陷後迫使俄尼西亞徹底退出戰場、解除西俄霜族游擊紅箭頭，並每季額外提供 +3 穩定與 +3 煤炭彈藥供應。'
  },
  {
    id: 'klaiped',
    name: '烏利克地・克萊佩鐵路樞紐',
    shortName: '克萊佩',
    front: 'east',
    coords: { x: 818.2, y: 375.4 },
    isNaval: false,
    nationId: 'ulikedi',
    plateKeys: ['ulikedi:0'],
    plateStatusWhenControlled: 'occupied',
    cityIds: ['klaiped'],
    resourceIds: [],
    prereqs: ['alka', 'kals', 'sarato'],
    supplyParents: ['alka', 'kals'],
    initialStatus: 'enemy',
    fortLayers: 1,
    baseDefense: 55,
    oilCost: 9,
    ammoCost: 14,
    troopRisk: 9,
    yields: { oil: 2, ammo: 2 },
    attackKind: 'land',
    desc: '高原鐵路東段門戶；奪取後阻斷烏利克地銘族繪圖支援，使東方四代魔法威脅每季增速直接減半，並打通進軍薩拉托的正面通道。'
  },
  {
    id: 'sarato',
    name: '農帕帝國・白石宮薩拉托',
    shortName: '薩拉托',
    front: 'east',
    coords: { x: 816.1, y: 402.3 },
    isNaval: false,
    nationId: 'nongpa',
    plateKeys: ['nongpa:0'],
    plateStatusWhenControlled: 'occupied',
    cityIds: ['sarato'],
    resourceIds: [],
    prereqs: ['klaiped', 'valen_virot', 'malvi'],
    supplyParents: ['klaiped', 'valen_virot', 'malvi'],
    initialStatus: 'enemy',
    fortLayers: 1,
    baseDefense: 74,
    oilCost: 12,
    ammoCost: 18,
    troopRisk: 12,
    yields: { oil: 10, grain: 10, stability: 4 },
    attackKind: 'land',
    desc: '東線終極堡壘（高防禦＋農帕疾族死守，適合先圍城／炸橋或南北合圍）；攻陷後徹底瓦解農帕帝國、永久解除東部商道封鎖並大幅補給油糧，與奧斯維倫同陷時解鎖最高隱藏結局！'
  },
  {
    id: 'valen_virot',
    name: '花加・胡澎南方走廊｜瓦萊恩—維羅特',
    shortName: '瓦萊恩走廊',
    front: 'south',
    coords: { x: 826, y: 462 },
    isNaval: false,
    nationId: 'huajia',
    plateKeys: ['huajia:0', 'hupeng:0'],
    plateStatusWhenControlled: 'occupied',
    cityIds: ['valen', 'virot'],
    resourceIds: [],
    prereqs: ['sewan_south', 'sarato', 'malvi'],
    altPrereqProject: 'air_brigade',
    supplyParents: ['sewan_south', 'sarato', 'malvi'],
    initialStatus: 'enemy',
    fortLayers: 1,
    baseDefense: 42,
    oilCost: 7,
    ammoCost: 10,
    troopRisk: 6,
    yields: { grain: 4 },
    attackKind: 'air',
    desc: '花加瓦萊恩與胡澎維羅特富饒農產走廊（位於維克多空運旅長程突擊範圍內）；奪取後每季 +4 存糧並開闢從南翼包抄薩拉托的新路線。'
  },
  {
    id: 'malvi',
    name: '然安・瑪爾維外海港群',
    shortName: '瑪爾維',
    front: 'south',
    coords: { x: 812.4, y: 546.6 },
    isNaval: false,
    nationId: 'ranan',
    plateKeys: ['ranan:0'],
    plateStatusWhenControlled: 'occupied',
    cityIds: ['malvi'],
    resourceIds: [],
    prereqs: ['sewan_south', 'valen_virot', 'sarato'],
    supplyParents: ['sewan_south', 'valen_virot', 'sarato'],
    initialStatus: 'enemy',
    fortLayers: 1,
    baseDefense: 50,
    oilCost: 9,
    ammoCost: 12,
    troopRisk: 8,
    yields: { oil: 4, ammo: 4 },
    attackKind: 'land',
    desc: '然安東南外海港群；攻陷後徹底打通東南外海通道，每季恢復海外精煉油與硝石進口（+4 油、+4 彈）。'
  }
];

export const THEATER_BY_ID = Object.fromEntries(THEATERS_DATA.map((t) => [t.id, t]));

export const PROJECTS_DATA = [
  {
    id: 'air_brigade',
    name: '第一空運魔導突擊旅',
    shortName: '空運突擊旅',
    maxLevel: 1,
    levels: [
      {
        level: 1,
        label: '編裝投放母機與突擊營',
        cost: { oil: 8, ammo: 8, stability: 0 },
        summary: '解鎖【維克多空運魔導旅】3D 棋子（副手康拉德·萊曼少校）；阿爾維亞 +18%、塞菲爾 +16%、塞萬 +12%。'
      }
    ]
  },
  {
    id: 'nitrogen_proj',
    name: '甲號→特一號國防固氮工程',
    shortName: '特一號固氮',
    maxLevel: 2,
    levels: [
      {
        level: 1,
        label: '第 1 階：甲號高壓原型釜',
        cost: { oil: 6, ammo: 6, stability: 2 },
        summary: '每季彈藥 +4，並為第 2 階總廠投產奠基。'
      },
      {
        level: 2,
        label: '第 2 階：特一號總廠投產',
        cost: { oil: 8, ammo: 6, stability: 3 },
        summary: '徹底解除 Y2 Q4 天然硝石歸零死線！每季彈藥 +14（可於議會分流化肥換糧穩）。'
      }
    ]
  },
  {
    id: 'trench_fort',
    name: '西線水泥塹壕網',
    shortName: '西線塹壕網',
    maxLevel: 1,
    levels: [
      {
        level: 1,
        label: '構築雙層水泥堡壘與機槍網',
        cost: { oil: 0, ammo: 8, stability: 2 },
        summary: '西線防禦倍增，帝國反撲傷亡與扣穩大幅降低（-55%）。'
      }
    ]
  },
  {
    id: 'drill_machine',
    name: '魔導掘進機',
    shortName: '魔導掘進機',
    maxLevel: 1,
    levels: [
      {
        level: 1,
        label: '改裝地下滲透爆破鑽機',
        cost: { oil: 8, ammo: 10, stability: 0 },
        summary: '對德雷瓦與索菲維亞提供強力破城加成（勝率 +22%、傷亡減半），無須完工亦可提前強攻。'
      }
    ]
  },
  {
    id: 'blackstone_mine',
    name: '殷東深井煤礦擴產',
    shortName: '深井煤礦',
    maxLevel: 1,
    levels: [
      {
        level: 1,
        label: '啟用黑石器械深井採煤',
        cost: { oil: 4, ammo: 0, stability: 6 },
        summary: '解決高爐凍毀危機，永久每季 +6 彈藥、+2 穩定（但將埋下國內暗湧）。'
      }
    ]
  },
  {
    id: 'dreadnought_fleet',
    name: '遠洋無畏艦與掃雷艦隊',
    shortName: '遠洋無畏艦',
    maxLevel: 2,
    levels: [
      {
        level: 1,
        label: '第 1 階：卡爾莫船塢與掃雷群',
        cost: { oil: 14, ammo: 14, stability: 4 },
        summary: '建立掃雷與登陸支援體系，解鎖跨海遠征前置能力。'
      },
      {
        level: 2,
        label: '第 2 階：遠洋無畏主力艦隊',
        cost: { oil: 16, ammo: 16, stability: 4 },
        summary: '解鎖「地獄成就」攻陷帝都灣奧斯維倫的決定性艦隊戰力。'
      }
    ]
  }
];

export const PROJECT_BY_ID = Object.fromEntries(PROJECTS_DATA.map((p) => [p.id, p]));

export const EMERGENCY_ACTIONS = [
  {
    id: 'fortify_front',
    name: '前線固守搶修',
    cost: { oil: 3, ammo: 3, grain: 0, stability: 0 },
    summary: '本季敵軍反撲強度 -40%、解除補給干擾與防線動搖、+2 穩定。'
  },
  {
    id: 'emergency_requisition',
    name: '戰時強徵調撥',
    cost: { oil: 0, ammo: 0, grain: 0, stability: 8 },
    summary: '急得 +10 油、+12 糧、+10 彈，但 -8 穩定、通膨 +35%。'
  },
  {
    id: 'bread_ration_relief',
    name: '緊急放糧安民',
    cost: { oil: 0, ammo: 0, grain: 10, stability: 0 },
    summary: '消耗 10 存糧，換取 +12 穩定、+5 萬新兵，並平抑物價（通膨指數 × 0.85，-15%）。'
  },
  {
    id: 'doc_synthetic_oil',
    name: '煤液化精煉調撥',
    doctrineId: 'doc_technocrat',
    cost: { oil: 0, ammo: 6, grain: 0, stability: 2 },
    summary: '彈 -6、穩 -2 → 急得原油 +14。'
  },
  {
    id: 'doc_total_levy',
    name: '佔領區焦土徵發',
    doctrineId: 'doc_youth',
    cost: { oil: 0, ammo: 0, grain: 0, stability: 6 },
    summary: '穩 -6 → 依已控戰區數急得原油 +10+、存糧 +14+、兵力 +8+ 萬（死難 +60 萬）。'
  },
  {
    id: 'doc_heavy_barrage',
    name: '總參謀部重砲預備齊射',
    doctrineId: 'doc_military',
    cost: { oil: 0, ammo: 10, grain: 0, stability: 0 },
    summary: '彈 -10 → 本季所有已排定攻堅／圍城目標預先削防 +12%，關聯反撲傷害減半。'
  },
  {
    id: 'doc_black_market',
    name: '北洋／東南黑市走私',
    doctrineId: 'doc_chamber',
    cost: { oil: 0, ammo: 0, grain: 0, stability: 4 },
    summary: '穩 -4、通膨 +15% → 直接採購原油 +10、硝石彈藥 +12。'
  }
];

export const EMERGENCY_BY_ID = Object.fromEntries(EMERGENCY_ACTIONS.map((a) => [a.id, a]));

// v3.8 四派系執政流派（每局 4 選 1 永久鎖定，Y1 Q3 未定調則自動彈出）
export const RULING_DOCTRINES = [
  {
    id: 'doc_technocrat',
    name: '安西・技術官僚統制流',
    shortName: '安西派',
    factionId: 'technocrat',
    leader: '安西',
    color: '#22c55e',
    trustDelta: { technocrat: 10, youth: -10 },
    exclusiveEmergencyId: 'doc_synthetic_oil',
    passiveSummary: '工程油彈 -20%（與裝具疊加最低 0.60×）、炸膛率減半、通膨增速 -4%、穩定 ≥ 50 永久享有 2 LP',
    costSummary: '全軍攻城基礎勝率 -4%、禁用「戰時強徵調撥」；溫和派 +10／青年黨 -10 信任'
  },
  {
    id: 'doc_youth',
    name: '格雷・白族總體戰狂潮流',
    shortName: '格雷派',
    factionId: 'youth',
    leader: '格雷',
    color: '#ef4444',
    trustDelta: { youth: 10, technocrat: -12 },
    exclusiveEmergencyId: 'doc_total_levy',
    passiveSummary: '全軍強攻／閃擊勝率 +10%、每季新兵 +5 萬、攻陷新戰區額外掠奪 +6 油 +6 糧',
    costSummary: '每季穩定 -2、通膨增速 +6%、敵軍反撲傷害 +15%；青年黨 +10／溫和派 -12 信任'
  },
  {
    id: 'doc_military',
    name: '哈根・陸軍鋼鐵統帥流',
    shortName: '哈根派',
    factionId: 'military',
    leader: '哈根上將',
    color: '#f59e0b',
    trustDelta: { military: 10, chamber: -8 },
    exclusiveEmergencyId: 'doc_heavy_barrage',
    passiveSummary: '2+ 軍團同季進攻／圍城同一目標時勝率 +15%、傷亡 -25%；待命休整回復提升至 +10 戰力',
    costSummary: '殷東「民用維修」產能上限鎖定 30%、每季額外耗彈 -2；軍方 +10／商會 -8 信任'
  },
  {
    id: 'doc_chamber',
    name: '貝克・戰時商會黑市流',
    shortName: '貝克派',
    factionId: 'chamber',
    leader: '貝克',
    color: '#38bdf8',
    trustDelta: { chamber: 10, military: -8 },
    exclusiveEmergencyId: 'doc_black_market',
    passiveSummary: '通膨增速 -5%、罷工減產門檻下修至穩定 < 15、每次閃擊勝出額外多截獲 +4 油或糧',
    costSummary: '國防工程油彈造價 +10%、四代魔法基礎增速 +10%；商會 +10／軍方 -8 信任'
  }
];

export const RULING_DOCTRINE_BY_ID = Object.fromEntries(RULING_DOCTRINES.map((d) => [d.id, d]));

// v3.8 互斥軍工分支（第 2 年 Q2 / turn >= 6 起可於國防工程 2 選 1 永久鎖定）
export const MILITARY_BRANCHES = [
  {
    id: 'branch_land_steel',
    name: '陸權鋼鐵洪流',
    shortName: '陸權鋼鐵',
    unlockTurn: 6,
    mutuallyExclusiveWith: 'branch_ocean_dreadnought',
    color: '#f97316',
    cost: { oil: 10, ammo: 12, stability: 0 },
    summary: '閃擊勝率 +10%；攻打重鎮（德雷瓦／索菲維亞／阿爾卡／薩拉托）傷亡 -30%；盧卡斯團與阿諾德營行動後自動整補 +8 戰力。'
  },
  {
    id: 'branch_ocean_dreadnought',
    name: '遠洋破霧艦隊',
    shortName: '遠洋艦隊',
    unlockTurn: 6,
    mutuallyExclusiveWith: 'branch_land_steel',
    color: '#38bdf8',
    cost: { oil: 10, ammo: 12, stability: 0 },
    summary: '遠洋無畏艦（1～2 階）油彈造價 -45%；控卡爾莫且 ≥ 1 階無畏艦時，解鎖維克多空運旅跨海空降帝都灣（解除 3% 水雷鎖）。'
  }
];

export const MILITARY_BRANCH_BY_ID = Object.fromEntries(MILITARY_BRANCHES.map((b) => [b.id, b]));

export const DIRECTOR_SAVE_STORAGE_KEY = 'sixYearWar_directorSave_v38';
export const DIRECTOR_ARCHIVE_STORAGE_KEY = 'sixYearWar_directorArchive_v38';

function clampAdd(state, key, delta, min = 0, max = 100) {
  state[key] = Math.max(min, Math.min(max, state[key] + delta));
}

function addDead(state, totalWan, repWan = 0) {
  state.totalDead += Math.max(0, totalWan);
  state.republicDead += Math.max(0, repWan);
}

export const DEFAULT_INDUSTRY_ALLOCATION = { ammo: 50, equipment: 25, civil: 25 };

export const INDUSTRY_SECTORS = [
  {
    id: 'ammo',
    name: '砲彈軍火',
    shortName: '軍火',
    color: '#f97316',
    desc: '拉升彈藥產出；> 60% 推高穩定器炸膛率與機床老化通膨。'
  },
  {
    id: 'equipment',
    name: '裝具與艦艇',
    shortName: '裝具',
    color: '#38bdf8',
    desc: '影響國防工程造價；≥ 40% 油彈折減 25%（> 50% 額外耗油）。'
  },
  {
    id: 'civil',
    name: '民用維修與防炸膛',
    shortName: '維修',
    color: '#22c55e',
    desc: '降低炸膛率與通膨；≥ 30% 穩定 +2/季、≥ 35% 通膨抑制加強至 -8%/季、< 15% 額外扣穩定。'
  }
];

export const INDUSTRY_PRESETS = [
  { id: 'balanced', label: '平衡 50/25/25', ammo: 50, equipment: 25, civil: 25 },
  { id: 'ammo_surge', label: '軍火 68/17/15', ammo: 68, equipment: 17, civil: 15 },
  { id: 'fleet_build', label: '造艦 35/45/20', ammo: 35, equipment: 45, civil: 20 },
  { id: 'civil_repair', label: '修繕 35/25/40', ammo: 35, equipment: 25, civil: 40 }
];

export const BREAD_RATIONS = [
  {
    id: 'generous',
    label: '320g 寬裕配給',
    shortLabel: '320g 寬裕',
    grainDelta: -5,
    stabilityDelta: 4,
    recruitDelta: 2,
    summary: '穩定 +4/季、兵力補充 +2 萬/季，額外耗糧 -5/季'
  },
  {
    id: 'standard',
    label: '220g 摻殼黑麵包',
    shortLabel: '220g 標準',
    grainDelta: 0,
    stabilityDelta: 0,
    recruitDelta: 0,
    summary: '戰時標準配給（預設），資源消耗與穩定度中性'
  },
  {
    id: 'extreme',
    label: '150g 極限配給',
    shortLabel: '150g 極限',
    grainDelta: 6,
    stabilityDelta: -5,
    recruitDelta: 0,
    summary: '省糧 +6/季，穩定 -5/季且大幅提高「麵包暴動」危機機率'
  }
];

export const BREAD_RATION_BY_ID = Object.fromEntries(BREAD_RATIONS.map((r) => [r.id, r]));

// 二納市議會 160 席四派系（由左至右光譜順序，總計固定 160 席，過半 81 席）
export const PARLIAMENT_TOTAL_SEATS = 160;
export const PARLIAMENT_MAJORITY = 81;
export const PARLIAMENT_MAX_DEALS = 2;

export const FACTIONS_DATA = [
  {
    id: 'technocrat',
    name: '技術官僚與溫和派',
    shortName: '溫和派',
    leader: '安西／威爾遜教授',
    color: '#22c55e',
    initialSeats: 40,
    initialTrust: 56,
    desc: '支持特一號分流化肥、法辦巴頓、北洋止損與藍線停戰，反對清洗與無畏艦盲賭。'
  },
  {
    id: 'chamber',
    name: '殷東工業與商會',
    shortName: '商會',
    leader: '貝克／廠長群',
    color: '#38bdf8',
    initialSeats: 56,
    initialTrust: 55,
    desc: '重視高爐不斷煤、低通膨、油糧與藍線止損；失控時傾向停戰或反對強徵。'
  },
  {
    id: 'military',
    name: '陸軍軍方',
    shortName: '軍方',
    leader: '哈根上將',
    color: '#f59e0b',
    initialSeats: 16,
    initialTrust: 58,
    desc: '開局與青年黨合占 64 席；重視彈藥與德雷瓦/塞菲爾，炸膛或無畏艦未成將倒戈反對盲目遠征。'
  },
  {
    id: 'youth',
    name: '白族青年黨',
    shortName: '青年黨',
    leader: '格雷',
    color: '#ef4444',
    initialSeats: 48,
    initialTrust: 62,
    desc: '強硬擴張、偏好總體戰、滅國總綱、黑石器械隱藏案、一黨戒嚴與帝都灣遠征。'
  }
];

export const FACTION_BY_ID = Object.fromEntries(FACTIONS_DATA.map((f) => [f.id, f]));

export const PARLIAMENT_LOBBY_DEALS = [
  {
    id: 'deal_chamber_grain',
    label: '承諾放糧換商會倒戈',
    shortLabel: '放糧換商會',
    swingVotes: 18,
    factionId: 'chamber',
    fallbackFactions: ['technocrat', 'military'],
    cost: { grain: 6 },
    trustDelta: { chamber: 5, technocrat: 1 },
    summary: '消耗存糧 -6，可優先拉攏商會至多 18 票並增商會信任。'
  },
  {
    id: 'deal_military_quota',
    label: '撥付軍備配額換哈根軍方倒戈',
    shortLabel: '軍備換軍方',
    swingVotes: 16,
    factionId: 'military',
    fallbackFactions: ['youth', 'chamber'],
    cost: { ammo: 6, oil: 3 },
    trustDelta: { military: 6 },
    summary: '消耗彈藥 -6、原油 -3，優先爭取軍方與鷹派至多 16 票。'
  },
  {
    id: 'deal_press_fomating',
    label: '壓制新聞換弗馬汀放行',
    shortLabel: '控評換放行',
    swingVotes: 15,
    factionId: 'youth',
    fallbackFactions: ['chamber', 'military', 'technocrat'],
    cost: { stability: 5 },
    inflationMult: 1.06,
    trustDelta: { youth: 4, technocrat: -5 },
    summary: '消耗穩定 -5（通膨 +6%），動用新聞審查換取至多 15 票（溫和派反感）。'
  },
  {
    id: 'deal_tech_audit',
    label: '公開技術帳本換安西與威爾遜連署',
    shortLabel: '帳本換溫和',
    swingVotes: 16,
    factionId: 'technocrat',
    fallbackFactions: ['chamber'],
    cost: { oil: 4 },
    trustDelta: { technocrat: 6, youth: -3 },
    summary: '消耗原油 -4，開放工業稽核換取溫和派至多 16 票。'
  },
  {
    id: 'deal_chamber_bonds',
    label: '核撥高爐煤額與廠長團擔保',
    shortLabel: '煤額換廠長',
    swingVotes: 18,
    factionId: 'chamber',
    fallbackFactions: ['military', 'technocrat'],
    cost: { ammo: 5, stability: 3 },
    trustDelta: { chamber: 6 },
    summary: '消耗彈藥 -5、穩定 -3，安撫殷東廠長團換取至多 18 票。'
  }
];

export const LOBBY_DEAL_BY_ID = Object.fromEntries(PARLIAMENT_LOBBY_DEALS.map((d) => [d.id, d]));

// 6 張核心議會表決卡配置（嚴格對齊正史席次與動態派系立場）
export const PARLIAMENT_VOTE_CONFIGS = {
  ev_y1q1_war_decree: {
    deals: ['deal_chamber_grain', 'deal_military_quota', 'deal_press_fomating'],
    canonNote: '建國第 22 天主戰狂潮席捲二納議會；若未遊說即強推穩健配給，極可能被主戰派聯手否決。',
    choiceSupport: {
      total_mob: {
        technocrat: { base: 0.80, note: '擔憂四面為敵，但暫時默許開戰' },
        chamber: { base: 0.96, note: '恐懼斷油停爐，全力附議動員' },
        military: { base: 1.0, note: '哈根主張先發制人壓制西線' },
        youth: { base: 1.0, note: '格雷發動街頭群眾施壓全票通過' }
      },
      strict_ration: {
        technocrat: { base: 0.88, note: '主張先鎖底糧防範後方內爆' },
        chamber: { base: 0.34, note: '多數廠長仍擔憂缺料停工' },
        military: { base: 0.14, note: '反對在開戰首日限縮彈藥配額' },
        youth: { base: 0.12, note: '斥責配給守成為軟弱妥協' }
      }
    }
  },
  ev_y2q2_four_gen_dossier: {
    deals: ['deal_chamber_grain', 'deal_tech_audit', 'deal_press_fomating'],
    canonNote: '折界一號密卷震撼朝野，滅國總綱呼聲高漲；若想封存冷靜處理，須先拉攏商會或溫和派票源。',
    choiceSupport: {
      annihilation_charter: {
        technocrat: { base: 0.25, note: '警告滅國總綱將徹底毀掉外交退路' },
        chamber: { base: 0.56, note: '憂慮四代跨代打擊殷東廠房' },
        military: { base: 0.88, note: '軍方主張徹底摧毀東方魔法研發' },
        youth: { base: 0.98, note: '格雷高喊「不滅東方則亡國」' }
      },
      seal_dossier: {
        technocrat: { base: 0.90, note: '主張封存機密、避免全面恐慌' },
        chamber: { base: 0.48, note: '觀望是否會推高通膨與擴徵' },
        military: { base: 0.22, note: '質疑隱瞞威脅會延誤動員' },
        youth: { base: 0.08, note: '怒斥封卷是背叛白族存亡' }
      }
    }
  },
  ev_y2q4_blackstone_furnace: {
    deals: ['deal_chamber_bonds', 'deal_tech_audit', 'deal_press_fomating'],
    canonNote: '高爐凍毀危急當前，商會與廠長群多傾向放行「黑石器械」；守住底線駁回提案需頂住極大議會壓力。',
    choiceSupport: {
      approve_blackstone: {
        technocrat: { base: 0.16, note: '威爾遜教授痛批註銷自然人籍' },
        chamber: { base: 0.82, note: '貝克與廠長群急求深井煤救高爐' },
        military: { base: 0.78, note: '前線彈藥離不開焦煤高爐' },
        youth: { base: 0.86, note: '雖厭惡異族但以設備名目放行' }
      },
      reject_blackstone: {
        technocrat: { base: 0.92, note: '堅守最後人道與法治底線' },
        chamber: { base: 0.22, note: '擔憂駁回將導致高爐停擺' },
        military: { base: 0.22, note: '恐懼春季砲彈產量驟減' },
        youth: { base: 0.18, note: '將駁回視作延誤軍機' }
      }
    }
  },
  ev_y2q4_blueline_truce: {
    deals: ['deal_chamber_grain', 'deal_military_quota', 'deal_press_fomating'],
    canonNote: '【安西線歷史分歧】要湊滿 81 席簽下藍線停戰，須同時爭取商會或軍方倒戈；否則青年黨與鷹派將強行撕毀密電。',
    choiceSupport: {
      sign_anxi_truce: {
        technocrat: { base: 0.95, note: '安西力推藍線止損、避免四年焦土' },
        chamber: { base: 0.56, note: '觀望油糧與通膨風險，需放糧或吃緊才會倒戈' },
        military: { base: 0.18, note: '軍方鷹派仍期待擴大東線戰果' },
        youth: { base: 0.04, note: '格雷誓死反對與東方邦聯議和' }
      },
      tear_telegram: {
        technocrat: { base: 0.06, note: '痛心錯失唯一體面停戰窗口' },
        chamber: { base: 0.44, note: '擔憂戰事拖垮工業但尚可承受' },
        military: { base: 0.82, note: '主張趁勝追擊徹底拔除東線威脅' },
        youth: { base: 0.98, note: '高喊撕毀密電、總動員到底' }
      }
    }
  },
  ev_y4q4_youth_party_purge: {
    deals: ['deal_military_quota', 'deal_chamber_grain', 'deal_press_fomating'],
    canonNote: '格雷發動戰時戒嚴清洗；若無法護住溫和派，議會權力版圖將劇烈右傾，溫和派席次大幅萎縮。',
    choiceSupport: {
      back_grey: {
        technocrat: { base: 0.06, note: '面臨取締逮捕危機，全派反對' },
        chamber: { base: 0.50, note: '忌憚青年黨接管工廠但畏懼戒嚴' },
        military: { base: 0.74, note: '支持強化戰時紀律與單一指揮' },
        youth: { base: 0.96, note: '全力推動一黨戰時總裁制' }
      },
      shield_technocrats: {
        technocrat: { base: 0.94, note: '誓死捍衛專業官僚與議會制衡' },
        chamber: { base: 0.50, note: '在戒嚴威脅下態度分歧，需籌碼爭取' },
        military: { base: 0.26, note: '擔憂憲兵護政引發前線軍令混亂' },
        youth: { base: 0.04, note: '視護住溫和派為公然抗命' }
      }
    }
  },
  ev_y6q1_imperial_bay_vote: {
    deals: ['deal_military_quota', 'deal_chamber_grain', 'deal_press_fomating'],
    canonNote: '哈根上將的陸軍軍方會依據「無畏艦是否完工」與「近期是否炸膛」決定支持或倒戈反對跨海遠征。',
    choiceSupport: {
      prepare_fleet_support: {
        technocrat: { base: 0.10, note: '警告跨海後勤與 4,000 水雷致命風險' },
        chamber: { base: 0.40, note: '擔憂榨乾最後油彈儲備' },
        military: { base: 0.92, note: '無畏艦已成軍，軍方支持強攻帝都灣' },
        youth: { base: 0.96, note: '狂熱主張徹底征服染柒帝都' }
      },
      cancel_gamble: {
        technocrat: { base: 0.90, note: '力阻集體赴死的盲目跨海豪賭' },
        chamber: { base: 0.60, note: '主張守住大陸工業與存糧底線' },
        military: { base: 0.08, note: '艦隊既成，軍方不願錯失戰機' },
        youth: { base: 0.04, note: '痛斥放棄遠征是背叛勝利果實' }
      }
    }
  }
};

// 24 張季度議會決策卡（19 張正史／架空里程碑 + 5 張動態危機卡）
export const EVENT_CARDS = [
  // 1. Y1 Q1
  {
    id: 'ev_y1q1_war_decree',
    code: '總署秘字第 001 號',
    title: '《二月三日宣戰與配給令》',
    category: '議會表決',
    isParliamentVote: true,
    turn: 1,
    body: '染柒帝國平叛前鋒壓境西線，殷東儲油罐原有戰前 45 天精煉輕油儲備，建國三週此刻僅餘約 30 天。強硬派議員齊聲要求全面總動員先發東進，後勤部則警告須立即收緊雙子星 1,800 萬人口糧配給。',
    choices: [
      {
        id: 'total_mob',
        label: '先發總動員：軍火與前線絕對優先',
        tag: '正史強硬',
        effectsHint: '兵力 +18 萬、彈藥 +8、穩定 -5、通膨 +15%',
        factionTrust: { youth: 6, military: 5, chamber: 2, technocrat: -5 },
        apply: (s) => {
          s.troops += 18;
          clampAdd(s, 'ammo', 8);
          clampAdd(s, 'stability', -5);
          s.inflation = Math.round(s.inflation * 1.15);
          addDead(s, 35, 3);
        }
      },
      {
        id: 'strict_ration',
        label: '嚴控民糧配給：鎖存底糧穩住後方',
        tag: '穩健控管',
        effectsHint: '存糧 +12、穩定 +4、兵力 +6 萬、通膨 +8%',
        factionTrust: { technocrat: 7, chamber: 4, military: -3, youth: -6 },
        apply: (s) => {
          clampAdd(s, 'grain', 12);
          clampAdd(s, 'stability', 4);
          s.troops += 6;
          s.inflation = Math.round(s.inflation * 1.08);
        }
      }
    ]
  },

  // 2. Y1 Q2
  {
    id: 'ev_y1q2_greygull_talks',
    code: '外交密電第 014 號',
    title: '《北洋灰鷗礁密談》',
    category: '外交博弈',
    turn: 2,
    body: '具備破霧探雷天賦的艾達旦聯邦艦隊在北洋航道構成實質威脅。聯邦特使透過灰鷗礁漁港遞出條件：若共和國讓渡北洋 25 海里漁業與商船緩衝線，聯邦願退出海洋交戰轉為武裝中立。',
    choices: [
      {
        id: 'cede_reef',
        label: '簽署緩衝讓渡：換取聯邦退戰中立',
        tag: '正史止損',
        effectsHint: '原油 +6、穩定 -4、北洋壓力解除',
        factionTrust: { technocrat: 7, chamber: 5, military: -2, youth: -6 },
        apply: (s) => {
          if (s.difficulty === 'inferno') {
            clampAdd(s, 'oil', 3);
            clampAdd(s, 'stability', -4);
            s.flags.federationNeutral = false;
            s.flags.federationHostile = true;
            return;
          }
          clampAdd(s, 'oil', 6);
          clampAdd(s, 'stability', -4);
          s.flags.federationNeutral = true;
        }
      },
      {
        id: 'defy_blockade',
        label: '硬頂北洋封鎖：寸海不讓激勵民氣',
        tag: '孤注強硬',
        effectsHint: '穩定 +7、原油 -8、彈藥 -6、北洋損失 6 萬',
        factionTrust: { youth: 6, military: 3, chamber: -5, technocrat: -6 },
        apply: (s) => {
          clampAdd(s, 'stability', 7);
          clampAdd(s, 'oil', -8);
          clampAdd(s, 'ammo', -6);
          s.flags.federationHostile = true;
          addDead(s, 18, 6);
        }
      }
    ]
  },

  // 3. Y1 Q3
  {
    id: 'ev_y1q3_nongpa_aid',
    code: '東線情報第 032 號',
    title: '《農帕白石宮援軍抵東線》',
    category: '戰略態勢',
    turn: 3,
    body: '最東方人口大國農帕帝國於薩拉托白石宮批准對東方邦聯的軍火貸款，首批志願軍已沿高原鐵路西抵克萊佩與阿爾卡，同時皇室海軍封鎖東部海運商道。',
    choices: [
      {
        id: 'press_east',
        label: '加碼東線強攻：搶在聯軍合攏前打穿',
        tag: '搶攻窗口',
        effectsHint: '彈藥 -6、四代威脅 -3%、死難 +25 萬',
        factionTrust: { youth: 5, military: 4, chamber: -2, technocrat: -4 },
        apply: (s) => {
          clampAdd(s, 'ammo', -6);
          clampAdd(s, 'magicThreat', -3);
          s.flags.nongpaActive = true;
          addDead(s, 25, 4);
        }
      },
      {
        id: 'stock_reserve',
        label: '轉入縱深整補：囤積燃料應對長期戰',
        tag: '持久整備',
        effectsHint: '原油 +5、存糧 +5、穩定 +3、農帕輸血加速',
        factionTrust: { chamber: 5, technocrat: 4, military: -2, youth: -3 },
        apply: (s) => {
          clampAdd(s, 'oil', 5);
          clampAdd(s, 'grain', 5);
          clampAdd(s, 'stability', 3);
          s.flags.nongpaActive = true;
          s.flags.nongpaBoost = true;
        }
      }
    ]
  },

  // 4. Y1 Q4
  {
    id: 'ev_y1q4_oil_tanks_67',
    code: '能源統制第 048 號',
    title: '《解封六七號重油罐與藍線定案》',
    category: '能源死線',
    turn: 4,
    body: '殷東西南郊煤山背側 1～5 號精煉輕油罐即將抽乾，僅剩作為國土防衛底線的 6～7 號高黏度重質原油罐。統帥部正催促簽字改建熱裂解釜，以維繫來年藍線奪油與奪糧攻勢。',
    choices: [
      {
        id: 'unseal_tanks',
        label: '立即解封熱裂解：確保開春裝甲行動力',
        tag: '正史續命',
        effectsHint: '原油 +16、彈藥 +6、穩定 -4、通膨 +15%',
        factionTrust: { military: 5, chamber: 3, youth: 3, technocrat: -3 },
        apply: (s) => {
          clampAdd(s, 'oil', 16);
          clampAdd(s, 'ammo', 6);
          clampAdd(s, 'stability', -4);
          s.inflation = Math.round(s.inflation * 1.15);
        }
      },
      {
        id: 'ration_heating',
        label: '全面停供民用取暖：極端節流保輕油',
        tag: '嚴冬苦撐',
        effectsHint: '原油 +10、穩定 -9、死難 +32 萬',
        factionTrust: { youth: 2, military: 2, chamber: -5, technocrat: -7 },
        apply: (s) => {
          clampAdd(s, 'oil', 10);
          clampAdd(s, 'stability', -9);
          addDead(s, 32, 0);
        }
      }
    ]
  },

  // 5. Y2 Q1
  {
    id: 'ev_y2q1_barton_grain',
    code: '軍管監察第 061 號',
    title: '《奧斯萊文糧帳與巴頓假報》',
    category: '佔領管治',
    characterId: 'doc_technocrat',
    characterName: '安西',
    characterRole: '總署財政與技術官僚領袖',
    characterColor: '#38bdf8',
    arcName: '安西線',
    turn: 5,
    body: '稽核組查獲東線軍需官巴頓虛報奧斯萊文北港保稅筒倉損耗，暗中強徵春耕活麥種充作績效。若縱容將重創未來兩年收成，但若法辦則短期難填補雙子星缺糧黑洞。',
    choices: [
      {
        id: 'prosecute_barton',
        label: '法辦巴頓・留活麥種保長期產糧',
        tag: '技術理性',
        effectsHint: '穩定 +6、每季額外產糧 +3、當下存糧 -4',
        factionTrust: { technocrat: 8, chamber: 4, military: -3, youth: -2 },
        apply: (s) => {
          clampAdd(s, 'stability', 6);
          clampAdd(s, 'grain', -4);
          s.flags.bonusGrainPerTurn = (s.flags.bonusGrainPerTurn || 0) + 3;
        }
      },
      {
        id: 'ignore_levy',
        label: '壓下稽核・縱容強徵解燃眉之急',
        tag: '短視掠奪',
        effectsHint: '存糧 +16、穩定 -7、每季產糧 -2、死難 +120 萬',
        factionTrust: { youth: 3, military: 3, chamber: -3, technocrat: -8 },
        apply: (s) => {
          clampAdd(s, 'grain', 16);
          clampAdd(s, 'stability', -7);
          s.flags.bonusGrainPerTurn = (s.flags.bonusGrainPerTurn || 0) - 2;
          addDead(s, 120, 2);
        }
      }
    ]
  },

  // 6. Y2 Q2
  {
    id: 'ev_y2q2_four_gen_dossier',
    code: '絕密檔案第 077 號',
    title: '《折界一號四代密卷曝光》',
    category: '議會表決',
    isParliamentVote: true,
    turn: 6,
    body: '特工自維國前線指揮所搜獲東方諸國協同研發四代空間流形術式之密卷！情報指標「東方四代魔法進度」正式對總署議會解密公開。議會頓時陷入「不滅東方則亡國」的極端恐慌。',
    choices: [
      {
        id: 'annihilation_charter',
        label: '公開密卷・通過滅國總綱動員全國',
        tag: '正史升級',
        effectsHint: '公開四代進度、兵力 +16 萬、穩定 -3、四代威脅 +2%、青年黨 +6 席',
        factionTrust: { youth: 8, military: 5, chamber: -2, technocrat: -8 },
        seatShift: { youth: 6, technocrat: -4, chamber: -2 },
        apply: (s) => {
          s.magicThreatRevealed = true;
          s.troops += 16;
          clampAdd(s, 'stability', -3);
          clampAdd(s, 'magicThreat', 2);
          s.flags.totalAnnihilation = true;
        }
      },
      {
        id: 'seal_dossier',
        label: '列為最高機密・有限度加速科研與推進',
        tag: '冷靜封存',
        effectsHint: '公開四代進度、穩定 +5、彈藥 +6、通膨 +10%、溫和派 +4 席',
        factionTrust: { technocrat: 8, chamber: 5, military: -3, youth: -7 },
        seatShift: { technocrat: 4, youth: -4 },
        apply: (s) => {
          s.magicThreatRevealed = true;
          clampAdd(s, 'stability', 5);
          clampAdd(s, 'ammo', 6);
          s.inflation = Math.round(s.inflation * 1.1);
        }
      }
    ]
  },

  // 7. Y2 Q3
  {
    id: 'ev_y2q3_census_draft',
    code: '內政軍管第 089 號',
    title: '《戶籍純正化隔離營與 17-48 歲擴大徵兵》',
    category: '體制極端化',
    turn: 7,
    body: '前線損耗居高不下，議會提案依百年教區母系譜牒核驗清查佔領區與本土 300 萬非白族，並將徵兵上限放寬至 17～48 歲、強推 14～16 小時工時制。',
    choices: [
      {
        id: 'full_draft',
        label: '全案核准：擴大徵兵與實施隔離監管',
        tag: '正史極端',
        effectsHint: '兵力 +24 萬、彈藥 +8、穩定 -10、死難 +140 萬、青年黨 +4 席',
        factionTrust: { youth: 7, military: 4, chamber: -5, technocrat: -9 },
        seatShift: { youth: 4, technocrat: -2, chamber: -2 },
        apply: (s) => {
          s.troops += 24;
          clampAdd(s, 'ammo', 8);
          clampAdd(s, 'stability', -10);
          addDead(s, 140, 8);
        }
      },
      {
        id: 'moderate_draft',
        label: '僅放寬徵兵・暫緩本土大規模隔離營',
        tag: '保留彈性',
        effectsHint: '兵力 +12 萬、穩定 -3、存糧 +4',
        factionTrust: { technocrat: 5, chamber: 4, youth: -5 },
        apply: (s) => {
          s.troops += 12;
          clampAdd(s, 'stability', -3);
          clampAdd(s, 'grain', 4);
        }
      }
    ]
  },

  // 8. 關鍵分歧卡：藍線停戰談判窗口（Y2 Q4 ~ Y3 Q4 動態條件優先觸發）
  {
    id: 'ev_y2q4_blueline_truce',
    code: '安西密電第 099 號',
    title: '《藍線停戰談判窗口（安西線）》',
    category: '議會表決',
    isParliamentVote: true,
    characterId: 'doc_technocrat',
    characterName: '安西',
    characterRole: '總署財政與技術官僚領袖',
    characterColor: '#38bdf8',
    arcName: '安西線',
    dynamic: true,
    priority: 100,
    condition: (s) =>
      s.difficulty !== 'inferno' &&
      s.turn >= 8 &&
      s.turn <= 12 &&
      !s.flags.truceRejected &&
      s.theaters.oslaiwen?.status === 'controlled' &&
      s.theaters.heiquan?.status === 'controlled' &&
      s.stability >= 45 &&
      (s.projects.nitrogen_proj || 0) >= 2,
    body: '【關鍵歷史分歧】共和國已同時掌握奧斯萊文糧倉與黑泉油田，特一號固氮廠亦告完工，國內穩定度尚可維持。透過艾達旦聯邦轉交的秘密議程顯示：東方邦聯與帝國願以當前藍線實際控制線締結體面休戰協定！',
    choices: [
      {
        id: 'sign_anxi_truce',
        label: '力排眾議・簽署藍線停戰協定（安西線）',
        tag: '技術官僚結局',
        effectsHint: '立即終局，進入【安西線：藍線止損・鐵壁休戰】',
        factionTrust: { technocrat: 12, chamber: 8, military: -4, youth: -12 },
        apply: (s) => {
          s.pendingEnding = 'anxi_truce';
        }
      },
      {
        id: 'tear_telegram',
        label: '撕毀密電・維持戰時總動員繼續東進',
        tag: '拒絕止損',
        effectsHint: '兵力 +10 萬、穩定 -4、關閉停戰談判窗口、青年黨 +4 席',
        factionTrust: { youth: 8, military: 5, chamber: -5, technocrat: -9 },
        seatShift: { youth: 4, technocrat: -4 },
        apply: (s) => {
          s.flags.truceRejected = true;
          s.troops += 10;
          clampAdd(s, 'stability', -4);
        }
      }
    ]
  },

  // 9. Y2 Q4
  {
    id: 'ev_y2q4_blackstone_furnace',
    code: '工業急電第 102 號',
    title: '《高爐凍毀危機：黑石器械深井法案》',
    category: '議會表決',
    isParliamentVote: true,
    dynamic: true,
    priority: 60,
    condition: (s) => s.turn >= 8 && (s.projects.blackstone_mine || 0) === 0 && !s.flags.blackstoneResolved,
    body: '四百公尺主焦煤深井嚴重缺工，鋼鐵廠高爐逼近凍毀停擺。工業組提交密案：將 2,400 名沙吉達爾石膚族戰俘註銷自然人籍、改列「黑石器械（094 號設備）」下放深井採煤，以維繫彈藥與合成氨高壓釜耗煤。',
    choices: [
      {
        id: 'approve_blackstone',
        label: '以設備資產名目放行下井（完工深井煤礦）',
        tag: '冷酷務實',
        effectsHint: '免費完成深井煤礦、每季 +6 彈 +2 穩、即刻穩定 -6、埋下暗湧',
        factionTrust: { chamber: 7, military: 4, youth: 3, technocrat: -9 },
        seatShift: { chamber: 2, youth: 2, technocrat: -4 },
        apply: (s) => {
          s.projects.blackstone_mine = 1;
          s.flags.blackstoneUnrest = true;
          s.flags.blackstoneResolved = true;
          if (s.runStats) s.runStats.usedBlackstone = true;
          clampAdd(s, 'stability', -6);
          addDead(s, 22, 0);
        }
      },
      {
        id: 'reject_blackstone',
        label: '駁回提案・縮減工業爐群並改調本土人力',
        tag: '守住底線',
        effectsHint: '彈藥 -12、穩定 +4、通膨 +15%',
        factionTrust: { technocrat: 8, chamber: -6, military: -4, youth: -3 },
        seatShift: { technocrat: 4, chamber: -2, youth: -2 },
        apply: (s) => {
          s.flags.blackstoneResolved = true;
          clampAdd(s, 'ammo', -12);
          clampAdd(s, 'stability', 4);
          s.inflation = Math.round(s.inflation * 1.15);
        }
      }
    ]
  },

  // 10. Y3 Q1 / 特一號完工分流
  {
    id: 'ev_y3q1_nitrogen_split',
    code: '化學總署第 118 號',
    title: '《特一號投產：化肥歸零還是分流民糧》',
    category: '資源配置',
    dynamic: true,
    priority: 70,
    condition: (s) => (s.projects.nitrogen_proj || 0) >= 2 && !s.flags.nitrogenPolicySet,
    body: '殷東鹽鹼荒灘上的 24 具高壓合成氨鉻釩釜正式投產！軍方要求 100% 液氨全轉濃硝酸與高爆火藥；農業署則懇請保留 15% 產能製作農業化肥，避免來年糧荒失控。',
    choices: [
      {
        id: 'all_ammo',
        label: '全轉軍火：零農業化肥配額',
        tag: '正史方案',
        effectsHint: '特一號每季 +14 彈藥（無化肥糧食補貼）',
        factionTrust: { military: 6, youth: 4, chamber: -2, technocrat: -6 },
        apply: (s) => {
          s.flags.nitrogenPolicySet = true;
          s.flags.nitrogenFertilizerSplit = false;
          clampAdd(s, 'ammo', 6);
        }
      },
      {
        id: 'split_fertilizer',
        label: '保留 15% 農業化肥：兼顧糧食與民心',
        tag: '平衡調度',
        effectsHint: '特一號改為每季 +10 彈 +6 糧 +3 穩',
        factionTrust: { technocrat: 8, chamber: 6, military: -3, youth: -2 },
        apply: (s) => {
          s.flags.nitrogenPolicySet = true;
          s.flags.nitrogenFertilizerSplit = true;
          clampAdd(s, 'grain', 4);
          clampAdd(s, 'stability', 3);
        }
      }
    ]
  },

  // 11. Y3 Q2
  {
    id: 'ev_y3q2_fold_one_debut',
    code: '前線急報第 129 號',
    title: '《北高地三分鐘震盪：折界一號首秀》',
    category: '四代威脅',
    dynamic: true,
    priority: 50,
    condition: (s) => s.turn >= 10 && s.theaters.sofiavia?.status !== 'controlled',
    body: '維提方亞北部高地突發異常空間高壓衝擊波，一個推進前哨營在數秒內被抹平。所幸敵方七名頂尖施法者操控三分鐘後核心過熱熔毀，證實四代魔法仍處於極限試製階段——但留給總署的時間正在加速流逝。',
    choices: [
      {
        id: 'emergency_disperse',
        label: '下令前線疏散掩體並加強空情偵測',
        tag: '穩固減損',
        effectsHint: '兵力 -4 萬、彈藥 -5、四代威脅 +3%、死難 +20 萬',
        factionTrust: { technocrat: 4, military: 2, youth: -2 },
        apply: (s) => {
          s.troops = Math.max(10, s.troops - 4);
          clampAdd(s, 'ammo', -5);
          clampAdd(s, 'magicThreat', 3);
          addDead(s, 20, 4);
        }
      },
      {
        id: 'rush_counter',
        label: '強令砲兵壓制北高地研究站',
        tag: '冒進壓制',
        effectsHint: '彈藥 -12、四代威脅 -5%、穩定 -4、死難 +30 萬',
        factionTrust: { youth: 5, military: 3, chamber: -3, technocrat: -3 },
        apply: (s) => {
          clampAdd(s, 'ammo', -12);
          clampAdd(s, 'magicThreat', -5);
          clampAdd(s, 'stability', -4);
          addDead(s, 30, 5);
        }
      }
    ]
  },

  // 12. Y3 Q3
  {
    id: 'ev_y3q3_machine_cannibalize',
    code: '軍工法令第 141 號',
    title: '《〈機器拆借互補令〉拆民廠補砲》',
    category: '工業透支',
    turn: 11,
    body: '特種金屬與機床軸承全線告急，第三機器製造廠已無法靠原裝零件組裝魔力穩定器。工業部提交《機器拆借互補令》，要求拆除次要紡織與民用工廠設備拼裝軍火。',
    choices: [
      {
        id: 'cannibalize_now',
        label: '執行拆借：硬撐前線火砲彈藥供給',
        tag: '吃乾老本',
        effectsHint: '彈藥 +15、原油 +6、穩定 -6、通膨 +25%',
        factionTrust: { military: 5, youth: 4, chamber: -7, technocrat: -4 },
        apply: (s) => {
          clampAdd(s, 'ammo', 15);
          clampAdd(s, 'oil', 6);
          clampAdd(s, 'stability', -6);
          s.inflation = Math.round(s.inflation * 1.25);
        }
      },
      {
        id: 'preserve_civil',
        label: '保留民廠底盤：忍痛縮減單季砲火額度',
        tag: '保守緩衝',
        effectsHint: '彈藥 -5、穩定 +5、存糧 +4',
        factionTrust: { chamber: 7, technocrat: 5, military: -4, youth: -3 },
        apply: (s) => {
          clampAdd(s, 'ammo', -5);
          clampAdd(s, 'stability', 5);
          clampAdd(s, 'grain', 4);
        }
      }
    ]
  },

  // 13. Y4 Q1
  {
    id: 'ev_y4q1_stabilizer_misfire',
    code: '軍械事故第 163 號',
    title: '《穩定器 30% 炸膛危機》',
    category: '後勤危機',
    turn: 13,
    body: '殷東月產穩定器雖達 1,200 套峰值，但因缺少優質鎢合金，前線故障率飆至 30%，多門野戰砲過載炸膛，將領與工廠總師在電報上公開互推責任。',
    choices: [
      {
        id: 'halt_rework',
        label: '停線檢修兩週・重申工藝標準',
        tag: '治本降險',
        effectsHint: '彈藥 -9、穩定 +4、攻堅減損並大幅降低重砲強攻炸膛風險',
        factionTrust: { technocrat: 7, chamber: 6, military: 4, youth: -4 },
        apply: (s) => {
          clampAdd(s, 'ammo', -9);
          clampAdd(s, 'stability', 4);
          s.flags.qcFixed = true;
          s.flags.misfireRecentTurns = 0;
        }
      },
      {
        id: 'force_quota',
        label: '嚴令達標出荷・不計炸膛損耗',
        tag: '硬拚產量',
        effectsHint: '彈藥 +10、兵力 -8 萬、穩定 -7、死難 +45 萬',
        factionTrust: { youth: 3, military: -8, chamber: -5, technocrat: -7 },
        apply: (s) => {
          clampAdd(s, 'ammo', 10);
          s.troops = Math.max(10, s.troops - 8);
          clampAdd(s, 'stability', -7);
          s.flags.misfireRecentTurns = 2;
          addDead(s, 45, 8);
        }
      }
    ]
  },

  // 14. Y4 Q3
  {
    id: 'ev_y4q3_cholera_siege',
    code: '疫政急報第 184 號',
    title: '《霍亂瘟疫與索菲維亞終局圍城》',
    category: '大災疫',
    turn: 15,
    body: '未掩埋屍體污染東線水源，霍亂短短數週吞噬數十萬軍民，多個步兵師喪失戰力。統帥部面臨抉擇：是否簽署三日收屍休戰以控疫，或趁敵軍虛弱全速推進。',
    choices: [
      {
        id: 'sanitary_truce',
        label: '實施三日收屍消毒・配撥潔淨水源',
        tag: '控疫止血',
        effectsHint: '存糧 -7、原油 -4、穩定 +5、死難 +80 萬',
        factionTrust: { technocrat: 7, chamber: 3, military: 2, youth: -3 },
        apply: (s) => {
          clampAdd(s, 'grain', -7);
          clampAdd(s, 'oil', -4);
          clampAdd(s, 'stability', 5);
          addDead(s, 80, 6);
        }
      },
      {
        id: 'ignore_plague',
        label: '拒絕休戰・強催全線帶疫猛攻',
        tag: '人命交換',
        effectsHint: '四代威脅 -4%、兵力 -10 萬、穩定 -8、死難 +220 萬',
        factionTrust: { youth: 4, military: -5, chamber: -4, technocrat: -8 },
        apply: (s) => {
          clampAdd(s, 'magicThreat', -4);
          s.troops = Math.max(10, s.troops - 10);
          clampAdd(s, 'stability', -8);
          addDead(s, 220, 12);
        }
      }
    ]
  },

  // 15. Y4 Q4
  {
    id: 'ev_y4q4_youth_party_purge',
    code: '議會戒嚴第 196 號',
    title: '《青年黨一黨專政清洗》',
    category: '議會表決',
    isParliamentVote: true,
    characterId: 'doc_youth',
    characterName: '格雷',
    characterRole: '青年黨主席',
    characterColor: '#fb923c',
    arcName: '格雷線',
    turn: 16,
    body: '白族青年黨強硬派格雷等人發動戰時戒嚴令，意圖取締所有溫和派政團與技術官僚內閣，宣稱「只有絕對獨裁才能打贏終局戰役」。',
    choices: [
      {
        id: 'back_grey',
        label: '配合格雷奪權：一黨戰時總裁制專政',
        tag: '正史清洗',
        effectsHint: '兵力 +14 萬、穩定 -9、通膨 +35%、青年黨 +24 席／溫和派 -20 席',
        factionTrust: { youth: 12, military: 6, chamber: -8, technocrat: -20 },
        seatShift: { youth: 24, military: 4, chamber: -8, technocrat: -20 },
        apply: (s) => {
          s.flags.youthPartyDictatorship = true;
          s.troops += 14;
          clampAdd(s, 'stability', -9);
          s.inflation = Math.round(s.inflation * 1.35);
          addDead(s, 60, 4);
        }
      },
      {
        id: 'shield_technocrats',
        label: '動用憲兵護住溫和派技術官僚',
        tag: '維持體制',
        effectsHint: '穩定 +8、彈藥 +6、兵力 -6 萬、LP +1、溫和派 +10 席／青年黨 -14 席',
        factionTrust: { technocrat: 14, chamber: 6, military: -3, youth: -14 },
        seatShift: { technocrat: 10, chamber: 4, youth: -14 },
        apply: (s) => {
          s.flags.technocratsSaved = true;
          clampAdd(s, 'stability', 8);
          clampAdd(s, 'ammo', 6);
          s.troops = Math.max(10, s.troops - 6);
          s.inflation = Math.max(100, Math.round(s.inflation * 0.9));
        }
      }
    ]
  },

  // 16. Y5 Q2
  {
    id: 'ev_y5q2_air_raid_south',
    code: '空軍遠征第 215 號',
    title: '《飛行旅突擊花加／胡澎》',
    category: '戰略決斷',
    turn: 18,
    body: '一小規模飛行旅遠程突襲攻入人口稀少的花加（瓦萊恩）與胡澎（維羅特）首都。然參謀部急報：兩城距補給主線過遠，留守駐軍將瘋狂吞噬珍貴的輕油與彈藥。',
    choices: [
      {
        id: 'raid_and_withdraw',
        label: '見好就收撤軍：帶走物資不戀戰',
        tag: '正史撤軍',
        effectsHint: '原油 +8、存糧 +8、穩定 +3、死難 +18 萬',
        factionTrust: { chamber: 5, technocrat: 5, youth: -3 },
        apply: (s) => {
          clampAdd(s, 'oil', 8);
          clampAdd(s, 'grain', 8);
          clampAdd(s, 'stability', 3);
          addDead(s, 18, 1);
        }
      },
      {
        id: 'hold_south',
        label: '強行留守宣示版圖：威懾農帕南翼',
        tag: '耗盡國力',
        effectsHint: '原油 -12、彈藥 -10、穩定 -7、每季額外耗油 -2',
        factionTrust: { youth: 5, military: -2, chamber: -6, technocrat: -6 },
        apply: (s) => {
          clampAdd(s, 'oil', -12);
          clampAdd(s, 'ammo', -10);
          clampAdd(s, 'stability', -7);
          s.flags.overextendedSouth = true;
          addDead(s, 35, 3);
        }
      }
    ]
  },

  // 17. Y5 Q3
  {
    id: 'ev_y5q3_chimneys_dark',
    code: '總署財政第 227 號',
    title: '《殷東三分之一煙囪熄火與公債歸零》',
    category: '經濟崩盤',
    turn: 19,
    body: '紙幣信用瀕臨歸零，黑市交易全面改用槍彈與原油罐，殷東市三分之一煙囪停擺。財政司提出兩份止血草案，但無論選哪一份都極為痛苦。',
    choices: [
      {
        id: 'barter_scrip',
        label: '發行物資兌換券：強行綁定糧油配給',
        tag: '冷硬控價',
        effectsHint: '原油 +6、存糧 +6、穩定 -8、通膨 +50%',
        factionTrust: { youth: 2, chamber: -8, technocrat: -5 },
        apply: (s) => {
          clampAdd(s, 'oil', 6);
          clampAdd(s, 'grain', 6);
          clampAdd(s, 'stability', -8);
          s.inflation = Math.round(s.inflation * 1.5);
        }
      },
      {
        id: 'liquidate_gold',
        label: '掏空國庫金銀：重組優先軍工供應鏈',
        tag: '最後家底',
        effectsHint: '彈藥 +12、穩定 +2、通膨 +25%',
        factionTrust: { chamber: 5, military: 4, technocrat: 2 },
        apply: (s) => {
          clampAdd(s, 'ammo', 12);
          clampAdd(s, 'stability', 2);
          s.inflation = Math.round(s.inflation * 1.25);
        }
      }
    ]
  },

  // 18. Y6 Q1
  {
    id: 'ev_y6q1_imperial_bay_vote',
    code: '最高表決第 242 號',
    title: '《帝都灣跨海遠征表決》',
    category: '議會表決',
    isParliamentVote: true,
    turn: 21,
    body: '議會狂熱派要求傾全國改裝民船與 12 萬官兵跨海遠征染柒帝國首都奧斯維倫。海軍宿將伏案警告：沒有遠洋無畏主力艦隊與掃雷艦，此去無異於集體赴死。',
    choices: [
      {
        id: 'prepare_fleet_support',
        label: '撥付最後儲備補強登陸船團與護航',
        tag: '整軍待發',
        effectsHint: '原油 -6、彈藥 -6、兵力 +8 萬（準備進攻帝都灣）',
        factionTrust: { youth: 8, military: 6, chamber: -5, technocrat: -8 },
        apply: (s) => {
          clampAdd(s, 'oil', -6);
          clampAdd(s, 'ammo', -6);
          s.troops += 8;
        }
      },
      {
        id: 'cancel_gamble',
        label: '否決盲目跨海：轉守大陸防線穩住社會',
        tag: '理性守成',
        effectsHint: '穩定 +10、存糧 +8、原油 +6',
        factionTrust: { technocrat: 9, chamber: 7, military: -3, youth: -9 },
        apply: (s) => {
          clampAdd(s, 'stability', 10);
          clampAdd(s, 'grain', 8);
          clampAdd(s, 'oil', 6);
        }
      }
    ]
  },

  // 19. Y6 Q3
  {
    id: 'ev_y6q3_verendan_mediation',
    code: '維倫丹秘使第 259 號',
    title: '《維倫丹停戰密使與最後一搏》',
    category: '終局前夕',
    turn: 23,
    body: '六年戰火將整個東大陸打成焦土。艾達旦聯邦與農帕帝國派駐維倫丹的中立代表遞交最終停戰框架草案，詢問總署願於年末體面簽署停戰，還是擠出最後血本完成餘下戰略目標。',
    choices: [
      {
        id: 'accept_framework',
        label: '接受框架籌備停戰：安撫國內罷工浪潮',
        tag: '收束大戰',
        effectsHint: '穩定 +12、存糧 +6、原油 +4',
        factionTrust: { technocrat: 8, chamber: 6, youth: -6 },
        apply: (s) => {
          clampAdd(s, 'stability', 12);
          clampAdd(s, 'grain', 6);
          clampAdd(s, 'oil', 4);
        }
      },
      {
        id: 'last_surge',
        label: '動員最後預備隊：把握最後兩季推進機會',
        tag: '極限一搏',
        effectsHint: '彈藥 +12、原油 +8、穩定 -8、通膨 +40%',
        factionTrust: { youth: 6, military: 4, chamber: -6, technocrat: -7 },
        apply: (s) => {
          clampAdd(s, 'ammo', 12);
          clampAdd(s, 'oil', 8);
          clampAdd(s, 'stability', -8);
          s.inflation = Math.round(s.inflation * 1.4);
        }
      }
    ]
  },

  // ===== 5 張動態觸發危機卡 =====
  {
    id: 'ev_crisis_oil_low',
    code: '緊急警報・油料枯竭',
    title: '《油庫見底：雙翼母機與卡車全面限航》',
    category: '危機事件',
    dynamic: true,
    cooldown: 4,
    priority: 80,
    condition: (s) => s.turn >= 2 && s.oil < 15,
    body: '全國機動原油跌破 15% 警戒紅線！前線卡車與空運母機面臨停擺，若不立即從黑市或民用儲備抽油，下一季攻勢恐全面癱瘓。',
    choices: [
      {
        id: 'strip_civil_oil',
        label: '查抄民用燃料與地方公車油庫',
        tag: '緊急補油',
        effectsHint: '原油 +13、穩定 -8、通膨 +20%',
        factionTrust: { military: 3, chamber: -6, technocrat: -4 },
        apply: (s) => {
          clampAdd(s, 'oil', 13);
          clampAdd(s, 'stability', -8);
          s.inflation = Math.round(s.inflation * 1.2);
        }
      },
      {
        id: 'halt_vehicles',
        label: '改以馬車與人力推行・硬省燃油',
        tag: '忍受遲緩',
        effectsHint: '原油 +5、存糧 -4、四代威脅 +2%',
        factionTrust: { chamber: 2, technocrat: 2, military: -4 },
        apply: (s) => {
          clampAdd(s, 'oil', 5);
          clampAdd(s, 'grain', -4);
          clampAdd(s, 'magicThreat', 2);
        }
      }
    ]
  },
  {
    id: 'ev_crisis_grain_low',
    code: '緊急警報・糧庫告急',
    title: '《麵包配給跌破 150 克：街頭排隊暴動》',
    category: '危機事件',
    dynamic: true,
    cooldown: 4,
    priority: 82,
    condition: (s) =>
      s.turn >= 2 &&
      (s.breadRation === 'extreme'
        ? (s.grain < 28 || s.stability < 45 || (s.flags.extremeRationStreak || 0) >= 2)
        : s.breadRation === 'generous'
          ? s.grain < 10
          : s.grain < 15),
    body: '雙子星 1,800 萬市民的存糧指標跌破警戒線！數座工礦衛星鎮發生搶糧騷動，若不緊急處置將嚴重動搖國內穩定與兵源補充。',
    choices: [
      {
        id: 'seize_occupied_grain',
        label: '加重佔領區徵糧指標・優先保本土',
        tag: '轉嫁飢荒',
        effectsHint: '存糧 +15、穩定 -5、佔領區死難 +150 萬',
        factionTrust: { youth: 3, chamber: -3, technocrat: -8 },
        apply: (s) => {
          clampAdd(s, 'grain', 15);
          clampAdd(s, 'stability', -5);
          addDead(s, 150, 1);
        }
      },
      {
        id: 'open_army_depots',
        label: '開倉軍用備糧・壓下城市暴動',
        tag: '穩住後方',
        effectsHint: '存糧 +7、穩定 +5、兵力 -5 萬',
        factionTrust: { technocrat: 5, chamber: 4, military: -4 },
        apply: (s) => {
          clampAdd(s, 'grain', 7);
          clampAdd(s, 'stability', 5);
          s.troops = Math.max(10, s.troops - 5);
        }
      }
    ]
  },
  {
    id: 'ev_crisis_stability_low',
    code: '緊急警報・內政失控',
    title: '《總罷工與軍令抗命蔓延》',
    category: '危機事件',
    dynamic: true,
    cooldown: 4,
    priority: 85,
    condition: (s) => s.turn >= 2 && s.stability < (s.doctrine === 'doc_chamber' ? 15 : 25),
    body: '國內穩定度已跌破 25 罷工紅線！殷東與二納鐵路站爆發集體拒工，憲兵隊警告若連續兩季跌至 0，政權將於內部徹底崩解。',
    choices: [
      {
        id: 'martial_crackdown',
        label: '出動憲兵武裝復工・逮捕工會領袖',
        tag: '高壓鎮壓',
        effectsHint: '穩定 +6、彈藥 -8、兵力 -5 萬、青年黨 +2 席',
        factionTrust: { youth: 5, military: 2, chamber: -5, technocrat: -8 },
        seatShift: { youth: 2, technocrat: -2 },
        apply: (s) => {
          clampAdd(s, 'stability', 6);
          clampAdd(s, 'ammo', -8);
          s.troops = Math.max(10, s.troops - 5);
          addDead(s, 25, 2);
        }
      },
      {
        id: 'emergency_concession',
        label: '大幅釋放儲備糧油與軍費換取復工',
        tag: '退讓安撫',
        effectsHint: '穩定 +18、存糧 -8、原油 -6、通膨 +20%',
        factionTrust: { technocrat: 6, chamber: 6, youth: -5 },
        apply: (s) => {
          clampAdd(s, 'stability', 18);
          clampAdd(s, 'grain', -8);
          clampAdd(s, 'oil', -6);
          s.inflation = Math.round(s.inflation * 1.2);
        }
      }
    ]
  },
  {
    id: 'ev_crisis_nongpa_counter',
    code: '東線特急・聯軍大反撲',
    title: '《農帕高原鐵路裝甲列車大反撲》',
    category: '危機事件',
    dynamic: true,
    cooldown: 5,
    priority: 65,
    condition: (s) =>
      s.turn >= 7 &&
      s.theaters.sofiavia?.status !== 'controlled' &&
      s.theaters.alka?.status !== 'controlled' &&
      s.theaters.sarato?.status !== 'controlled' &&
      (s.theaters.heiquan?.status === 'controlled' || s.theaters.rilef_east?.status === 'controlled'),
    body: '農帕帝國經由烏利克地與安薩思高原鐵路西運大批裝甲部隊與砲彈，猛烈襲擊我方東線突出部與運油管線！',
    choices: [
      {
        id: 'shell_rail_junction',
        label: '動用重砲飽和轟擊高原鐵路轉運站',
        tag: '火力攔截',
        effectsHint: '彈藥 -10、四代威脅 -3%、死難 +40 萬',
        factionTrust: { military: 4, youth: 3, chamber: -2 },
        apply: (s) => {
          clampAdd(s, 'ammo', -10);
          clampAdd(s, 'magicThreat', -3);
          addDead(s, 40, 4);
        }
      },
      {
        id: 'absorb_raid',
        label: '收縮前哨硬扛・保住彈藥儲備',
        tag: '保存戰力',
        effectsHint: '原油 -6、穩定 -4、四代威脅 +3%、死難 +25 萬',
        factionTrust: { chamber: 3, technocrat: 2, military: -4 },
        apply: (s) => {
          clampAdd(s, 'oil', -6);
          clampAdd(s, 'stability', -4);
          clampAdd(s, 'magicThreat', 3);
          addDead(s, 25, 3);
        }
      }
    ]
  },
  {
    id: 'ev_crisis_blackstone_unrest',
    code: '內政密件・深井暗湧',
    title: '《負四百公尺深井礦災與反人籍密件外洩》',
    category: '危機事件',
    dynamic: true,
    cooldown: 6,
    priority: 55,
    condition: (s) => Boolean(s.flags.blackstoneUnrest) && s.turn >= 12 && !s.flags.blackstoneLeakHandled,
    body: '「黑石器械（094 號設備）」深井發生瓦斯坍塌，數名大學助理冒死將石膚族戰俘改列設備資產之清單外洩至地下報刊，激起國內技術人員與外邦強烈震動。',
    choices: [
      {
        id: 'suppress_leak',
        label: '封鎖新聞查抄印刷廠・維持深井採煤',
        tag: '冷酷掩蓋',
        effectsHint: '穩定 -9、彈藥 +6、死難 +15 萬',
        factionTrust: { youth: 4, chamber: 3, technocrat: -9 },
        apply: (s) => {
          s.flags.blackstoneLeakHandled = true;
          clampAdd(s, 'stability', -9);
          clampAdd(s, 'ammo', 6);
          addDead(s, 15, 0);
        }
      },
      {
        id: 'upgrade_shaft_safety',
        label: '停產補強通風坑道・安撫國內外輿論',
        tag: '局部止血',
        effectsHint: '穩定 +7、彈藥 -8、原油 -5',
        factionTrust: { technocrat: 8, chamber: -3, youth: -4 },
        apply: (s) => {
          s.flags.blackstoneLeakHandled = true;
          clampAdd(s, 'stability', 7);
          clampAdd(s, 'ammo', -8);
          clampAdd(s, 'oil', -5);
        }
      }
    ]
  },
  ...DIRECTOR_EXTRA_EVENTS
];

export const EVENT_CARD_BY_ID = Object.fromEntries(EVENT_CARDS.map((c) => [c.id, c]));

export const ENDINGS_DATA = {
  canon_victory: {
    id: 'canon_victory',
    code: 'ENDING I · 歷史正統',
    title: '【正史終局：六千萬枯骨上的勝者】',
    badge: '正史完勝',
    tone: 'gold',
    summary:
      '六年戰火終於在第 6 年 Q4 劃下句點。你憑藉冷酷的配給、固氮與動員算帳硬撐過石油枯竭與硝石斷供，在廢墟與數千萬枯骨上鎖定了東大陸霸權；然而殷東煙囪大片熄火，戰後新秩序正由艾達旦聯邦與農帕帝國主導。'
  },
  anxi_truce: {
    id: 'anxi_truce',
    code: 'ENDING II · 隱藏分支',
    title: '【安西線：藍線止損・鐵壁休戰】',
    badge: '安西藍線',
    tone: 'cyan',
    summary:
      '你在最具誘惑力的勝利邊緣選擇了冷靜踩煞車：握有奧斯萊文糧倉、黑泉油田與特一號固氮總廠，於藍線高峰期簽署體面停戰協定。歷史避開了接下來四年的焦土瘟疫與毀滅性消耗，這是技術官僚能替這片大陸爭取到的最少流血結局。'
  },
  hell_osviren: {
    id: 'hell_osviren',
    code: 'ENDING III · 地獄成就',
    title: '【地獄成就：鐵箱子裡的瘋狂】',
    badge: '帝都陷落',
    tone: 'crimson',
    summary:
      '不可思議的跨海奇蹟！在全國工業瀕臨崩解的邊緣，你硬是建成了遠洋無畏主力與掃雷艦隊，撕開帝都灣四千枚水雷與 400mm 岸防巨砲火網，攻陷奧斯維倫！染柒帝國皇家樞密院被迫簽署無條件降書——但整個大陸也為這場豪賭付出了難以估量的代價。'
  },
  magic_doom: {
    id: 'magic_doom',
    code: 'ENDING IV · 降維敗局',
    title: '【四代降維終局：三分鐘外的黎明】',
    badge: '四代毀滅',
    tone: 'purple',
    summary:
      '東方四代高階空間流形術式終於突破三分鐘過熱限制並完成工程化！兩姑寺的初代魔力穩定器與裝甲列車在跨代空間坍縮打擊下毫無還手之力。雙子星工業走廊在黎明前夕寂靜崩解，總署長的帳本永遠停在了最後一頁。'
  },
  system_collapse: {
    id: 'system_collapse',
    code: 'ENDING V · 體系敗局',
    title: '【體系內爆：凍爐、斷粉與大罷工】',
    badge: '體系內爆',
    tone: 'slate',
    summary:
      '並非敵軍攻破了二納市，而是我們自己壓垮了國家的物理極限。油庫見底、高爐凍毀、糧票成廢紙、工人在寒冬裡集體拒工。兵工廠大門被抗議人群衝開的那一刻，國家總動員與資源統制總署徹底宣告解散。'
  },
  dual_capital_conquest: {
    id: 'dual_capital_conquest',
    code: 'ENDING VI · 最高隱藏結局',
    title: '【雙都征服：歐亞鐵籠之主】',
    badge: '雙都征服',
    tone: 'imperial',
    summary:
      '史無前例的鐵血奇蹟！你的戰旗同時插上了西海染柒帝都奧斯維倫與最東農帕白石宮薩拉托。從西海潮汐到東方高原，整片大陸的鐵路、油井、糧倉與四代魔導密庫盡歸總署帳下——然而在這座親手鑄就的歐亞鐵籠之巔，等待總署長的將是橫跨全大陸的無盡統治重擔。'
  },
  eastern_hegemon: {
    id: 'eastern_hegemon',
    code: 'ENDING VII · 東陸極限',
    title: '【白石宮傾覆：兩千公里鐵軌的盡頭】',
    badge: '白石宮陷落',
    tone: 'amber',
    summary:
      '跨過高原天塹與兩千公里補給地獄，共和國裝甲縱隊終於踏平薩拉托白石宮！農帕帝國被迫退出東大陸舞台，東方再無足以抗衡二納的陸權大國——然而西海海峽對岸的染柒帝都仍在巨砲與雷區後虎視眈眈，而無盡的高原佔領區正考驗著總署最後的油料與兵員。'
  }
};

export const VICTORY_ENDING_IDS = [
  'canon_victory',
  'anxi_truce',
  'hell_osviren',
  'eastern_hegemon',
  'dual_capital_conquest'
];

export const ENDING_LIST = [
  ENDINGS_DATA.canon_victory,
  ENDINGS_DATA.anxi_truce,
  ENDINGS_DATA.hell_osviren,
  ENDINGS_DATA.magic_doom,
  ENDINGS_DATA.system_collapse,
  ENDINGS_DATA.dual_capital_conquest,
  ENDINGS_DATA.eastern_hegemon
];

// v5.5 跨局總署檔案館：14 項挑戰勳章
export const ARCHIVE_ACHIEVEMENTS = [
  { id: 'ach_anxi_truce', name: '鐵壁止損', icon: '🕊', desc: '達成【安西線：藍線止損・鐵壁休戰】結局。' },
  { id: 'ach_canon_win', name: '枯骨勝者', icon: '⚖', desc: '達成【正史終局】完賽。' },
  { id: 'ach_hell_osviren', name: '帝都陷落', icon: '⚓', desc: '達成【地獄成就】或攻陷奧斯維倫。' },
  { id: 'ach_sarato_fall', name: '白石宮陷落', icon: '🏔', desc: '達成【白石宮傾覆】或攻陷農帕帝國首都薩拉托。' },
  { id: 'ach_dual_capital', name: '歐亞鐵籠之主', icon: '👑', desc: '同局攻陷奧斯維倫與薩拉托（達成雙都征服）。' },
  { id: 'ach_iron_clear', name: '鐵血總署長', icon: '🛡', desc: '於「鐵血總署」難度達成任一勝利結局。' },
  { id: 'ach_clean_hands', name: '最後的底線', icon: '✦', desc: '全程未使用黑石器械（含事件與工程）且未啟用 150g 極限配給，達成任一勝利結局。' },
  { id: 'ach_speed_sofiavia', name: '閃擊折界', icon: '⚡', desc: '於第 12 季（第 3 年 Q4）或更早攻陷索菲維亞。' },
  { id: 'ach_zero_misfire', name: '精工零炸膛', icon: '⚙', desc: '達成任一勝利結局且全場穩定器炸膛 0 次。' },
  { id: 'ach_full_19', name: '全大陸制霸', icon: '🗺', desc: '單局同時控制全部 19 座戰區。' },
  { id: 'ach_all_doctrines', name: '四派宗師', icon: '🏛', desc: '跨局累積使用全部 4 種執政流派各完成至少 1 局（任意結局即計入）。' },
  { id: 'ach_hold_the_line', name: '銅牆鐵壁', icon: '🧱', desc: '達成任一勝利結局且全場 0 座戰區遭敵軍反推失守。' },
  { id: 'ach_air_osviren', name: '天降帝都', icon: '🪂', desc: '選擇【遠洋破霧艦隊】分支並由維克多空運魔導旅攻陷帝都灣奧斯維倫。' },
  { id: 'ach_inferno_clear', name: '孤星焚世', icon: '🔥', desc: '於「煉獄 1v15」難度於 24 季內雙陷奧斯維倫與薩拉托，打破十五國合圍！' }
];

export const ARCHIVE_ACHIEVEMENT_BY_ID = Object.fromEntries(ARCHIVE_ACHIEVEMENTS.map((a) => [a.id, a]));
