// 時間軸、戰局階段、控制權推演與資料庫對齊引擎
import {
  COUNTRIES_GEO,
  CITIES_DATA,
  CITY_OWNERSHIP_EVENTS,
  YEAR_SNAP_MONTH,
  FRONTLINE_KEYFRAMES,
  OCCUPATION_RULES,
  DYNAMIC_ARROWS,
  RESOURCE_NODES,
  MINOR_BATTLE_LOCATIONS,
  STRATEGIC_RAILWAYS,
  RAIL_DISRUPTIONS,
  BATTLE_COORDS_OVERRIDE
} from '../data/mapGeo.js';
import { WAR_GLOBAL_OVERVIEW, TIMELINE_DATA } from '../data/timeline.js';
import { BATTLES_DATA, MINOR_BATTLES } from '../data/battles.js';
import { NATIONS_DATA } from '../data/nations.js';
import { DEMOGRAPHICS_DATA } from '../data/demographics.js';
import {
  parseSvgPathToPoints,
  computePolygonArea,
  isPointInPolygon,
  createLandChecker,
  prepareFrontlineKeyframes,
  interpolateFrontline,
  resamplePolyline
} from './geo.js';

export const PHASE_META = {
  prewar: {
    id: 'prewar',
    label: '戰前態勢',
    shortLabel: '戰前',
    color: '#94a3b8',
    hex: 0x94a3b8,
    glow: 'rgba(148, 163, 184, 0.35)'
  },
  blue: {
    id: 'blue',
    label: '第一階段・藍線',
    shortLabel: '藍線',
    color: '#38bdf8',
    hex: 0x38bdf8,
    glow: 'rgba(56, 189, 248, 0.45)'
  },
  green: {
    id: 'green',
    label: '第二階段・綠線',
    shortLabel: '綠線',
    color: '#22c55e',
    hex: 0x22c55e,
    glow: 'rgba(34, 197, 94, 0.45)'
  },
  yellow: {
    id: 'yellow',
    label: '第三階段・黃線',
    shortLabel: '黃線',
    color: '#eab308',
    hex: 0xeab308,
    glow: 'rgba(234, 179, 8, 0.48)'
  }
};

export const ARROW_KIND_LABELS = {
  land: '陸路突擊',
  air: '空運／飛行旅',
  naval: '海空遠征',
  withdraw: '撤軍回防',
  allied: '聯軍反擊／馳援'
};

export const STATUS_LABELS = {
  core: '共和國核心本土',
  native: '原屬政權控制',
  contested: '前線交戰區',
  occupied: '兩姑寺佔領區',
  raided: '飛行旅短暫突擊',
  'ceded-partial': '部分割讓／首都失陷'
};

// 解析「戰爭第 Y 年 M 月」為 1..72 月份索引
export function parseBattleTimeframe(timeframe) {
  const regex = /第\s*(\d+)\s*年\s*(\d+)\s*月/g;
  const matches = [...String(timeframe || '').matchAll(regex)];
  if (matches.length === 0) {
    return { startMonth: 1, endMonth: 2 };
  }
  const toMonth = (m) => (parseInt(m[1], 10) - 1) * 12 + parseInt(m[2], 10);
  const startMonth = toMonth(matches[0]);
  const endMonth = matches.length >= 2 ? toMonth(matches[1]) : startMonth + 1;
  return {
    startMonth,
    endMonth: Math.max(endMonth, startMonth + 1)
  };
}

// 建立 16 國名稱 -> ID 映射表
export const NATION_ID_BY_NAME = {};
for (const [id, geo] of Object.entries(COUNTRIES_GEO)) {
  NATION_ID_BY_NAME[geo.name] = id;
  NATION_ID_BY_NAME[geo.shortName] = id;
}

// 依 id 索引 NATIONS_DATA 與 DEMOGRAPHICS_DATA.nationCasualties
export const NATION_BY_ID = {};
for (const n of NATIONS_DATA) {
  NATION_BY_ID[n.id] = n;
}

export const CASUALTY_BY_ID = {};
for (const row of DEMOGRAPHICS_DATA.nationCasualties) {
  const id = NATION_ID_BY_NAME[row.nation];
  if (id) {
    CASUALTY_BY_ID[id] = row;
  }
}

// 預解析所有國家多邊形、面積與人口密度指標
export const NATION_POLYGONS = {};
export const NATION_AREAS = {};
export const NATION_DENSITY = {};
export let MAX_PREWAR_POP = 0;
export let MAX_TOTAL_DEAD = 0;
export let MAX_DENSITY = 0;

for (const [id, geo] of Object.entries(COUNTRIES_GEO)) {
  const polys = geo.paths.map((p) => parseSvgPathToPoints(p));
  NATION_POLYGONS[id] = polys;
  const totalArea = polys.reduce((acc, pts) => acc + computePolygonArea(pts), 0);
  NATION_AREAS[id] = totalArea;

  const cas = CASUALTY_BY_ID[id];
  const preWar = cas ? cas.preWar : 0;
  const totalDead = cas ? cas.total : 0;
  const density = totalArea > 0 ? preWar / totalArea : 0; // 每 SVG 平方單位人口

  NATION_DENSITY[id] = density;
  if (preWar > MAX_PREWAR_POP) MAX_PREWAR_POP = preWar;
  if (totalDead > MAX_TOTAL_DEAD) MAX_TOTAL_DEAD = totalDead;
  if (density > MAX_DENSITY) MAX_DENSITY = density;
}

/**
 * 查詢給定 SVG 座標實際落入的國家板塊 key（供 3D 物件物理貼地使用，避免穿模或浮空）
 * 若位於海岸極近外側，回退至距離最近頂點之板塊
 */
export function findContainingPlateKey(pt) {
  for (const [nationId, polys] of Object.entries(NATION_POLYGONS)) {
    for (let i = 0; i < polys.length; i++) {
      if (isPointInPolygon(pt, polys[i])) {
        return `${nationId}:${i}`;
      }
    }
  }
  let bestKey = 'lianggusi:0';
  let bestDistSq = Infinity;
  for (const [nationId, polys] of Object.entries(NATION_POLYGONS)) {
    for (let i = 0; i < polys.length; i++) {
      const poly = polys[i];
      for (let k = 0; k < poly.length; k++) {
        const dx = poly[k].x - pt.x;
        const dy = poly[k].y - pt.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestKey = `${nationId}:${i}`;
        }
      }
    }
  }
  return bestKey;
}

// 解析 8 場主要戰役起迄月份並套用陸地校正覆寫（不改動 data/battles.js）
export const PARSED_BATTLES = BATTLES_DATA.map((battle) => {
  const mapCoords = BATTLE_COORDS_OVERRIDE[battle.id]
    ? { ...BATTLE_COORDS_OVERRIDE[battle.id] }
    : battle.mapCoords;
  const isNaval = battle.id === 'battle-imperial-bay';
  return {
    ...battle,
    mapCoords,
    isNaval,
    plateKey: isNaval ? null : findContainingPlateKey(mapCoords),
    ...parseBattleTimeframe(battle.timeframe)
  };
});

// 建立城市 -> 所屬國家多邊形索引（供錨點精準貼合板塊頂面高度）
export const CITY_PLATE_INDEX = {};
for (const city of CITIES_DATA) {
  const polys = NATION_POLYGONS[city.baseOwner] || [];
  let matchedIdx = 0;
  let bestDistSq = Infinity;
  for (let i = 0; i < polys.length; i++) {
    if (isPointInPolygon(city.coords, polys[i])) {
      matchedIdx = i;
      bestDistSq = 0;
      break;
    }
    // 沿海城市可能壓在邊界外側極近處，回退最近頂點距離
    for (const p of polys[i]) {
      const dx = p.x - city.coords.x;
      const dy = p.y - city.coords.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        matchedIdx = i;
      }
    }
  }
  CITY_PLATE_INDEX[city.id] = matchedIdx;
}

// 預處理戰線關鍵影格（64 點重取樣以強化海岸裁切精細度）
export const FRONTLINE_SAMPLE_COUNT = 64;
export const PREPARED_FRONTLINES = {
  east: prepareFrontlineKeyframes(FRONTLINE_KEYFRAMES.east, FRONTLINE_SAMPLE_COUNT),
  west: prepareFrontlineKeyframes(FRONTLINE_KEYFRAMES.west, FRONTLINE_SAMPLE_COUNT)
};

// 東大陸 14 國 + 染柒帝國東大陸屬地 (pathIndex=2) 之陸地多邊形裁切檢驗器
const EAST_CONTINENT_IDS = [
  'lianggusi', 'hilotina', 'vitifania', 'rilef',
  'russ', 'gesh', 'nanbanshi', 'ansas', 'ulikedi',
  'nongpa', 'shangwangtuo', 'huajia', 'hupeng', 'ranan'
];
export const EAST_CONTINENT_POLYGONS = [
  NATION_POLYGONS.empire[OCCUPATION_RULES.westClipTarget.pathIndex],
  ...EAST_CONTINENT_IDS.flatMap((id) => NATION_POLYGONS[id] || [])
];
export const isPointOnEastLand = createLandChecker(EAST_CONTINENT_POLYGONS, 1.5, 4.2);

export function getPhaseForMonth(t) {
  if (t <= 0) return 'prewar';
  if (t <= 24) return 'blue';
  if (t <= 48) return 'green';
  return 'yellow';
}

export function getPhaseMeta(t) {
  return PHASE_META[getPhaseForMonth(t)];
}

export function formatMonthLabel(t) {
  const m = Math.round(t);
  if (m <= 0) return '戰前（第 0 年）';
  const year = Math.floor((m - 1) / 12) + 1;
  const month = ((m - 1) % 12) + 1;
  return `第 ${year} 年 ${month} 月`;
}

/**
 * 依據 CITY_OWNERSHIP_EVENTS 取得城市在第 t 月的控制權
 */
export function getCityOwnerAtMonth(city, t) {
  let owner = city.baseOwner;
  const events = CITY_OWNERSHIP_EVENTS[city.id];
  if (events && events.length > 0) {
    for (const ev of events) {
      if (ev.month <= t) {
        owner = ev.owner;
      }
    }
  }
  return owner;
}

/**
 * 取得城市截至 t 月最近一次易手事件（供脈衝動畫與提示顯示）
 */
export function getCityLastEventAtMonth(city, t) {
  const events = CITY_OWNERSHIP_EVENTS[city.id];
  if (!events || events.length === 0) return null;
  let last = null;
  for (const ev of events) {
    if (ev.month <= t) last = ev;
  }
  return last;
}

/**
 * 計算特定國家板塊（nationId, pathIndex）在第 t 月的狀態與目標高度
 */
export function getPlateStatusAtMonth(nationId, pathIndex, t) {
  if (nationId === 'lianggusi') {
    return {
      status: 'core',
      controller: 'lianggusi',
      label: '共和國核心本土',
      targetHeight: 1.65
    };
  }

  if (nationId === 'rilef') {
    if (t >= OCCUPATION_RULES.fullCollapseMonth.rilef) {
      return {
        status: 'occupied',
        controller: 'lianggusi',
        label: '兩姑寺全境佔領（黎萊弗覆滅）',
        targetHeight: 1.38
      };
    }
    if (t >= 13) {
      return {
        status: 'contested',
        controller: 'rilef',
        label: '西部奧斯萊文陷落・中東部拉鋸',
        targetHeight: 1.22
      };
    }
    if (t >= 3) {
      return {
        status: 'contested',
        controller: 'rilef',
        label: '藍線東線交戰區',
        targetHeight: 1.12
      };
    }
    return { status: 'native', controller: 'rilef', label: '原屬政權控制', targetHeight: 1.0 };
  }

  if (nationId === 'hilotina') {
    if (t >= OCCUPATION_RULES.fullCollapseMonth.hilotina) {
      return {
        status: 'occupied',
        controller: 'lianggusi',
        label: '兩姑寺佔領（希洛蒂納覆滅）',
        targetHeight: 1.38
      };
    }
    if (t >= 20) {
      return {
        status: 'contested',
        controller: 'hilotina',
        label: '北部首都失守・退守塞菲爾',
        targetHeight: 1.18
      };
    }
    if (t >= 17) {
      return {
        status: 'contested',
        controller: 'hilotina',
        label: '風息天塹高空交戰區',
        targetHeight: 1.12
      };
    }
    return { status: 'native', controller: 'hilotina', label: '原屬政權控制', targetHeight: 1.0 };
  }

  if (nationId === 'vitifania') {
    if (t >= OCCUPATION_RULES.fullCollapseMonth.vitifania) {
      return {
        status: 'occupied',
        controller: 'lianggusi',
        label: '兩姑寺佔領（索菲維亞陷落）',
        targetHeight: 1.38
      };
    }
    if (t >= 26) {
      return {
        status: 'contested',
        controller: 'vitifania',
        label: '索菲維亞圍城／封鎖區',
        targetHeight: 1.22
      };
    }
    if (t >= 22) {
      return {
        status: 'contested',
        controller: 'vitifania',
        label: '索菲維亞西半環兵臨城下',
        targetHeight: 1.16
      };
    }
    if (t >= 15) {
      return {
        status: 'contested',
        controller: 'vitifania',
        label: '黑泉盆地奪油戰・西境受壓',
        targetHeight: 1.12
      };
    }
    return { status: 'native', controller: 'vitifania', label: '原屬政權控制', targetHeight: 1.0 };
  }

  if (nationId === 'empire') {
    const isEastContinent = pathIndex === OCCUPATION_RULES.westClipTarget.pathIndex;
    if (isEastContinent) {
      if (t >= 51) {
        return {
          status: 'occupied',
          controller: 'lianggusi',
          label: '兩姑寺佔領（帝國逐出東大陸）',
          targetHeight: 1.38
        };
      }
      if (t >= 33) {
        return {
          status: 'contested',
          controller: 'empire',
          label: '德雷瓦失守・退守卡爾莫沿海防線',
          targetHeight: 1.24
        };
      }
      if (t >= 29) {
        return {
          status: 'contested',
          controller: 'empire',
          label: '德雷瓦百萬鐵路大會戰',
          targetHeight: 1.18
        };
      }
      if (t >= 1) {
        return {
          status: 'contested',
          controller: 'empire',
          label: '西線地峽陣地對峙',
          targetHeight: 1.1
        };
      }
      return { status: 'native', controller: 'empire', label: '帝國東大陸屬地', targetHeight: 1.0 };
    }
    return { status: 'native', controller: 'empire', label: '染柒帝國西海本土', targetHeight: 1.05 };
  }

  if (nationId === 'russ') {
    if (t >= 54) {
      return {
        status: 'ceded-partial',
        controller: 'russ',
        label: '西俄地區割讓（維亞特本土未失）',
        targetHeight: 1.02
      };
    }
    if (t >= OCCUPATION_RULES.russPartialStartMonth) {
      return {
        status: 'contested',
        controller: 'russ',
        label: '西俄煤田交戰受壓',
        targetHeight: 1.08
      };
    }
    return { status: 'native', controller: 'russ', label: '原屬政權控制', targetHeight: 1.0 };
  }

  if (nationId === 'shangwangtuo') {
    if (t >= 53) {
      return {
        status: 'ceded-partial',
        controller: 'shangwangtuo',
        label: '首都塞萬周邊失陷（政權南遷）',
        targetHeight: 1.02
      };
    }
    if (t >= 52) {
      return {
        status: 'contested',
        controller: 'shangwangtuo',
        label: '塞萬突擊戰前線',
        targetHeight: 1.1
      };
    }
    return { status: 'native', controller: 'shangwangtuo', label: '原屬政權控制', targetHeight: 1.0 };
  }

  if (nationId === 'huajia' || nationId === 'hupeng') {
    if (t >= 52 && t < 54.5) {
      return {
        status: 'raided',
        controller: nationId,
        label: '飛行旅短暫突擊首都（即將撤軍）',
        targetHeight: 1.14
      };
    }
    return {
      status: 'native',
      controller: nationId,
      label: t >= 54.5 ? '飛行旅已撤軍・恢復自治' : '原屬政權控制',
      targetHeight: 1.0
    };
  }

  return { status: 'native', controller: nationId, label: '原屬政權控制', targetHeight: 1.0 };
}

/**
 * 依三階段傷亡占比（藍 20%、綠 50%、黃 30%）計算第 t 月之累計傷亡比例 ∈ [0, 1]
 */
export function getCumulativeCasualtyRatio(t) {
  if (t <= 0) return 0;
  if (t <= 24) return (t / 24) * 0.2;
  if (t <= 48) return 0.2 + ((t - 24) / 24) * 0.5;
  if (t <= 72) return 0.7 + ((t - 48) / 24) * 0.3;
  return 1;
}

/**
 * 計算第 t 月累計全大陸死難估算
 */
export function getCumulativeDeadAtMonth(t) {
  return Math.round(DEMOGRAPHICS_DATA.totalWarDead * getCumulativeCasualtyRatio(t));
}

/**
 * 取得當前月份戰史記錄（t=0 回傳全局戰前概述）
 */
export function getMonthEntry(t) {
  const m = Math.round(t);
  if (m <= 0) {
    return {
      isPrewar: true,
      monthIndex: 0,
      year: 0,
      month: 0,
      phase: 'prewar',
      phaseName: '戰前態勢',
      title: '白族戰爭爆發前夕（同盟歷終章）',
      location: '東／西大陸 16 國全境',
      nations: ['兩姑寺共和國', '染柒帝國', '東方邦聯十三國', '艾達旦聯邦'],
      cause: '能源與糧食極度短缺、種族積怨深重，加上東方四代魔法研發傳聞引發先發恐慌。',
      summary: WAR_GLOBAL_OVERVIEW.coreTheme,
      details: '十六國戰前總人口約 2.278 億（不含境內魔族人口）。拖動下方時間軸或點擊播放，即可依 72 個月連續歷程觀察藍線、綠線與黃線三階段戰線推進與戰役爆發。',
      consequence: '點選任一國家板塊、城市錨點、攻勢弧線或戰役光柱，可在右側檢視完整情報。'
    };
  }

  const clamped = Math.min(72, Math.max(1, m));
  const year = Math.floor((clamped - 1) / 12) + 1;
  const month = ((clamped - 1) % 12) + 1;
  const yearObj = TIMELINE_DATA.find((y) => y.year === year);
  const monthObj = yearObj?.months?.find((item) => item.month === month);

  if (!yearObj || !monthObj) {
    return null;
  }

  return {
    isPrewar: false,
    monthIndex: clamped,
    year,
    month,
    phase: yearObj.phase,
    phaseName: yearObj.phaseName,
    yearTitle: yearObj.yearTitle,
    ...monthObj
  };
}

/**
 * 判斷指定國家是否已全境（或核心本土）淪陷為兩姑寺佔領區
 * 註：兩姑寺自身回傳 false；染柒帝國僅失東大陸屬地 (pathIndex=2) 但西海本土完好時回傳 false
 */
export function isNationFullyOccupied(nationId, t) {
  if (nationId === 'lianggusi') return false;
  const paths = COUNTRIES_GEO[nationId]?.paths;
  if (!paths || paths.length === 0) return false;
  for (let i = 0; i < paths.length; i++) {
    if (getPlateStatusAtMonth(nationId, i, t).status !== 'occupied') {
      return false;
    }
  }
  return true;
}

/**
 * 統計當前月份（t）下兩姑寺佔領的國家數與活躍戰役列表
 */
export function getSnapshotStats(t) {
  const occupiedNations = [];
  for (const id of Object.keys(COUNTRIES_GEO)) {
    if (isNationFullyOccupied(id, t)) {
      occupiedNations.push(id);
    }
  }

  const activeBattles = PARSED_BATTLES.filter(
    (b) => t >= b.startMonth && t <= b.endMonth
  );

  const activeArrows = DYNAMIC_ARROWS.filter(
    (a) => t >= a.startMonth && t <= a.endMonth
  );

  return {
    phase: getPhaseMeta(t),
    cumulativeDead: getCumulativeDeadAtMonth(t),
    occupiedCount: occupiedNations.length,
    occupiedNations,
    activeBattles,
    activeArrows
  };
}

export {
  COUNTRIES_GEO,
  CITIES_DATA,
  CITY_OWNERSHIP_EVENTS,
  YEAR_SNAP_MONTH,
  DYNAMIC_ARROWS,
  RESOURCE_NODES,
  MINOR_BATTLE_LOCATIONS,
  STRATEGIC_RAILWAYS,
  RAIL_DISRUPTIONS,
  BATTLE_COORDS_OVERRIDE,
  WAR_GLOBAL_OVERVIEW,
  TIMELINE_DATA,
  BATTLES_DATA,
  MINOR_BATTLES,
  NATIONS_DATA,
  DEMOGRAPHICS_DATA
};

// =============================================================
// v2.0 擴充：多模式地圖濾鏡、魔族聚居區、戰略資源與次級戰場
// =============================================================

// 4 種《鋼鐵雄心》風格地圖濾鏡定義
export const MAP_MODE_META = {
  political: { id: 'political', key: '1', label: '政權', title: '政權控制模式' },
  factions:  { id: 'factions',  key: '2', label: '陣營', title: '陣營同盟模式' },
  ethnic:    { id: 'ethnic',    key: '3', label: '族群', title: '族群與魔族分布' },
  casualty:  { id: 'casualty',  key: '4', label: '戰損', title: '傷亡熱力圖' }
};

// 陣營同盟色票與描述
export const FACTION_META = {
  republic: {
    id: 'republic',
    label: '兩姑寺共和國',
    color: '#dc2626',
    edge: '#f87171',
    desc: '先發制人孤軍雙線進攻方'
  },
  empire: {
    id: 'empire',
    label: '染柒帝國',
    color: '#7c3aed',
    edge: '#a78bfa',
    desc: '西線平叛與海峽本土防衛方'
  },
  nongpa: {
    id: 'nongpa',
    label: '東方邦聯（農帕支柱）',
    color: '#0369a1',
    edge: '#38bdf8',
    desc: '東方邦聯核心財政、海軍護航與軍援支柱'
  },
  coalition: {
    id: 'coalition',
    label: '東方邦聯十三國',
    color: '#0284c7',
    edge: '#38bdf8',
    desc: '東大陸聯合防禦陣營'
  },
  'fed-war': {
    id: 'fed-war',
    label: '艾達旦聯邦（北洋交戰態）',
    color: '#4f86c6',
    edge: '#93c5fd',
    desc: '第 1 年 1～6 月北洋低強度海戰交戰中'
  },
  'fed-neutral': {
    id: 'fed-neutral',
    label: '艾達旦聯邦（武裝中立）',
    color: '#64748b',
    edge: '#94a3b8',
    desc: '退戰轉為武裝中立與海上禁運'
  }
};

export function getNationFactionAtMonth(nationId, t) {
  if (nationId === 'lianggusi') return FACTION_META.republic;
  if (nationId === 'empire') return FACTION_META.empire;
  if (nationId === 'nongpa') return FACTION_META.nongpa;
  if (nationId === 'federation') {
    if (t >= 1 && t < 7) return FACTION_META['fed-war'];
    return {
      ...FACTION_META['fed-neutral'],
      label: t >= 7 ? '艾達旦聯邦（武裝中立）' : '艾達旦聯邦（戰前中立）'
    };
  }
  return FACTION_META.coalition;
}

// 12 大主體族群與支系歸類（同支系國家共享相同主色）
export const ETHNIC_GROUPS = {
  bai:         { id: 'bai',         label: '白族',                     short: '白族',         color: '#dc2626', edge: '#fca5a5', nations: ['兩姑寺共和國'] },
  peng_ling:   { id: 'peng_ling',   label: '朋族／靈族',               short: '朋／靈',       color: '#7c3aed', edge: '#c4b5fd', nations: ['染柒帝國'] },
  yi:          { id: 'yi',          label: '翼族',                     short: '翼族',         color: '#06b6d4', edge: '#67e8f9', nations: ['希洛蒂納'] },
  si:          { id: 'si',          label: '絲族',                     short: '絲族',         color: '#ec4899', edge: '#f9a8d4', nations: ['維提方亞'] },
  he:          { id: 'he',          label: '禾族',                     short: '禾族',         color: '#84cc16', edge: '#bef264', nations: ['黎萊弗'] },
  pan:         { id: 'pan',         label: '磐族（安薩思＋南班時）',   short: '磐:安/南',     color: '#ca8a04', edge: '#fde047', nations: ['安薩思', '南班時'] },
  shuang:      { id: 'shuang',      label: '霜族（俄尼西亞＋格什）',   short: '霜:俄/格',     color: '#38bdf8', edge: '#bae6fd', nations: ['俄尼西亞', '格什'] },
  ming:        { id: 'ming',        label: '銘族',                     short: '銘族',         color: '#10b981', edge: '#6ee7b7', nations: ['烏利克地'] },
  cha:         { id: 'cha',         label: '察族',                     short: '察族',         color: '#2563eb', edge: '#93c5fd', nations: ['尚旺脫'] },
  nongpa_four: { id: 'nongpa_four', label: '農帕四支系（豐/疾/鐵/暑）', short: '豐/疾/鐵/暑', color: '#0f766e', edge: '#5eead4', nations: ['農帕'] },
  fed_north:   { id: 'fed_north',   label: '聯邦四支系（聆/夜/向/抗）', short: '聆/夜/向/抗', color: '#4776b8', edge: '#93c5fd', nations: ['艾達旦聯邦'] },
  south_city:  { id: 'south_city',  label: '南方城邦支系（瀾/香/聲）', short: '南邦:花/胡/然', color: '#f97316', edge: '#fdba74', nations: ['花加', '胡澎', '然安'] }
};

export const NATION_ETHNIC_GROUP = {
  lianggusi: 'bai',
  empire: 'peng_ling',
  hilotina: 'yi',
  vitifania: 'si',
  rilef: 'he',
  ansas: 'pan',
  nanbanshi: 'pan',
  russ: 'shuang',
  gesh: 'shuang',
  ulikedi: 'ming',
  shangwangtuo: 'cha',
  nongpa: 'nongpa_four',
  federation: 'fed_north',
  huajia: 'south_city',
  hupeng: 'south_city',
  ranan: 'south_city'
};

export function getNationEthnicGroup(nationId) {
  return ETHNIC_GROUPS[NATION_ETHNIC_GROUP[nationId]] || ETHNIC_GROUPS.fed_north;
}

// 3 處正史魔族聚居區（僅於「族群模式」顯示）
export const DEMON_ZONES = [
  {
    id: 'demon-fed-north',
    coords: { x: 245, y: 106 },
    radiusSvg: 34,
    plateKey: 'federation:0',
    nationId: 'federation',
    name: '艾達旦聯邦北部魔族聚居區',
    shortName: '雪魈／影淵聚居區',
    subspecies: '雪魈族、影淵族',
    policy: '和平共存',
    policyTone: 'peace',
    region: '艾達旦聯邦・極北冰原與針葉林帶',
    desc: '同盟歷 105～106 年由艾逐連、旦澤與東北魔族政權達約拉和平合組聯邦，整合極地雪魈族與針葉林影淵族聚落，是大陸唯一在憲政架構下實踐人魔和平共存之區域。',
    countermeasure: '聯邦設族群協調委員會保障自治權，戰時並以混合防衛體系協調北境邊防，未施行隔離或奴役政策。'
  },
  {
    id: 'demon-shajidar',
    coords: { x: 96, y: 368 },
    radiusSvg: 32,
    plateKey: 'empire:4',
    nationId: 'empire',
    name: '染柒帝國西部・沙吉達爾高原',
    shortName: '沙吉達爾高原（石膚／嵐鴉）',
    subspecies: '石膚族、嵐鴉族',
    policy: '高原礦鎮管轄（戰俘黑石器械化）',
    policyTone: 'warn',
    region: '染柒帝國西陸西部（前沙吉達爾魔族故地）',
    desc: '同盟歷 101～105 年遭染柒帝國西併的高原魔族聚居帶，對應沙吉達爾高原魔族礦鎮群，為石膚族與嵐鴉族主要分布與戰略礦產補給區。',
    countermeasure: '帝國對高原部落實施軍事駐防與礦賦統轄；兩姑寺共和國則於第 2 年 11 月將 2,400 名石膚族戰俘註銷人籍，改列「黑石器械（094 號深井掘進設備）」下放負 400 公尺深井採煤，並嚴禁魔族進入首都 30 公里工業圈。'
  },
  {
    id: 'demon-nongpa-east',
    coords: { x: 936, y: 392 },
    radiusSvg: 28,
    plateKey: 'nongpa:0',
    nationId: 'nongpa',
    name: '農帕帝國東部隔離區',
    shortName: '農帕東部隔離區（瘴鱗／迷霧）',
    subspecies: '瘴鱗族、迷霧族',
    policy: '嚴密隔離（堅決人族優先）',
    policyTone: 'danger',
    region: '農帕帝國東部邊境・隔離帶',
    desc: '農帕帝國先後瓦解胡加、提卡迪亞與丁仕奈等魔族政權後，將東部瘴鱗族與迷霧族劃入封閉隔離帶，與薩拉托白石宮核心人族社會完全隔絕。',
    countermeasure: '奉行堅決「人族優先」國策，戰時一邊派皇室海軍與高原鐵路志願軍西援東方聯軍，一邊加強東部隔離帶哨所彈壓，嚴防異族外溢或呼應外敵。'
  }
];

// 預解析各國人口總損失率數字（0..55）
export const NATION_LOSS_PCT = {};
for (const [id, cas] of Object.entries(CASUALTY_BY_ID)) {
  const num = parseFloat(String(cas.popLossPct || '0').replace('%', ''));
  NATION_LOSS_PCT[id] = Number.isFinite(num) ? num : 0;
}

/**
 * 取得指定國家在 t 月之有效人口損失率（t=0 為六年終局總損失預覽）
 */
export function getNationEffectiveLossPct(nationId, t) {
  const finalPct = NATION_LOSS_PCT[nationId] ?? 0;
  if (t <= 0) return finalPct;
  return finalPct * getCumulativeCasualtyRatio(t);
}

// 戰略資源類型樣式與名稱
export const RESOURCE_TYPE_META = {
  oil:      { id: 'oil',      label: '油田',           color: '#f59e0b', hex: 0xf59e0b },
  grain:    { id: 'grain',    label: '黑土糧倉',       color: '#84cc16', hex: 0x84cc16 },
  coal:     { id: 'coal',     label: '煤田',           color: '#94a3b8', hex: 0x94a3b8 },
  metal:    { id: 'metal',    label: '魔金／魔族礦',   color: '#c084fc', hex: 0xc084fc },
  industry: { id: 'industry', label: '重工機器帶',     color: '#38bdf8', hex: 0x38bdf8 }
};

// 顯式標註各戰略資源節點的邏輯歸屬國與所在區域
const RESOURCE_NODE_META = {
  'res-oil-1':     { baseOwner: 'vitifania', region: '維提方亞・黑泉盆地' },
  'res-grain-1':   { baseOwner: 'rilef',     region: '黎萊弗・中部黑土平原' },
  'res-coal-1':    { baseOwner: 'russ',      region: '俄尼西亞・西俄煤田帶' },
  'res-metal-1':   { baseOwner: 'hilotina',  region: '希洛蒂納・風息高山礦區' },
  'res-factory-1': { baseOwner: 'lianggusi', region: '兩姑寺共和國・殷東重工走廊' },
  'res-metal-2':   { baseOwner: 'empire',    region: '染柒帝國西陸・沙吉達爾高原' }
};

export const PARSED_RESOURCES = RESOURCE_NODES.map((r) => {
  const meta = RESOURCE_NODE_META[r.id] || { baseOwner: 'lianggusi', region: '戰略要地' };
  return {
    ...r,
    baseOwner: meta.baseOwner,
    region: meta.region,
    typeMeta: RESOURCE_TYPE_META[r.type] || RESOURCE_TYPE_META.industry,
    plateKey: findContainingPlateKey(r.coords)
  };
});

/**
 * 判斷東大陸座標點在第 t 月是否已被東線推進包入佔領多邊形
 * （與 scene.js updateOccupationTexture 之 eastOccPoly 完全一致）
 */
export function isPointInEastOccupiedArea(pt, t) {
  if (t <= 0) return false;
  const eastPts = interpolateFrontline(PREPARED_FRONTLINES.east, t);
  if (eastPts.length < 2) return false;
  const eastFirst = eastPts[0];
  const eastLast = eastPts[eastPts.length - 1];
  const eastOccPoly = t >= 38
    ? [...eastPts, { x: eastLast.x, y: 465 }, { x: 450, y: 465 }, { x: 450, y: 100 }, { x: eastFirst.x, y: 100 }]
    : [...eastPts, { x: 495, y: 372 }, { x: 450, y: 372 }, { x: 450, y: 100 }, { x: eastFirst.x, y: 100 }];
  return isPointInPolygon(pt, eastOccPoly);
}

/**
 * 計算戰略資源節點在第 t 月的控制狀態（是否已易手落入兩姑寺佔領區）
 */
export function getResourceStatusAtMonth(res, t) {
  if (res.id === 'res-oil-1') {
    if (t < 15) {
      return {
        seized: false,
        controller: 'vitifania',
        statusLabel: '維提方亞控制（未失守）'
      };
    }
    if (t < 26) {
      return {
        seized: true,
        controller: 'lianggusi',
        statusLabel: '已易手・藍線奪佔西側 52 口井（日淨 180 噸）'
      };
    }
    if (t < 49) {
      return {
        seized: true,
        controller: 'lianggusi',
        statusLabel: '兩姑寺佔領（東緣清剿完成・游擊不斷）'
      };
    }
    return {
      seized: true,
      controller: 'lianggusi',
      statusLabel: '兩姑寺南境軍管廳（戰火毀損・產能不足 1/3）'
    };
  }
  if (res.baseOwner === 'lianggusi') {
    return {
      seized: false,
      controller: 'lianggusi',
      statusLabel: t >= 61 ? '兩姑寺核心控制（缺料三分之一停擺）' : '兩姑寺核心控制'
    };
  }
  if (res.baseOwner === 'empire') {
    return {
      seized: false,
      controller: 'empire',
      statusLabel: '染柒帝國控制（本土未易手）'
    };
  }

  const collapseMonth = OCCUPATION_RULES.fullCollapseMonth[res.baseOwner] ?? Infinity;
  const eligiblePartial = res.baseOwner !== 'russ' || t >= OCCUPATION_RULES.russPartialStartMonth;
  const isSeized = t >= collapseMonth || (eligiblePartial && isPointInEastOccupiedArea(res.coords, t));

  if (isSeized) {
    return {
      seized: true,
      controller: 'lianggusi',
      statusLabel: '已易手・兩姑寺佔領區'
    };
  }

  const plateSt = getPlateStatusAtMonth(res.baseOwner, 0, t);
  return {
    seized: false,
    controller: res.baseOwner,
    statusLabel: plateSt.status === 'contested' ? '原屬政權控制（戰線逼近交戰）' : '原屬政權控制'
  };
}

// 19 場次級戰場結合空間座標與觸發月份
export const PARSED_MINOR_BATTLES = MINOR_BATTLES.map((mb) => {
  const loc = MINOR_BATTLE_LOCATIONS[mb.id] || { coords: { x: 500, y: 310 }, month: (mb.year - 1) * 12 + 6, isNaval: false };
  return {
    ...mb,
    coords: loc.coords,
    month: loc.month,
    isNaval: loc.isNaval,
    plateKey: loc.isNaval ? null : findContainingPlateKey(loc.coords)
  };
});

/**
 * 計算次級戰場在第 t 月之顯隱狀態：
 * - active: |t - month| <= 1.5（亮色脈動）
 * - recent: 已發生且處於同一階段，或距離 <= 12 個月（低調小標點）
 * - hidden: 尚未發生或已過階段
 */
export function getMinorBattleStateAtMonth(mb, t) {
  if (t <= 0) return 'hidden';
  if (Math.abs(t - mb.month) <= 1.5) return 'active';
  if (t > mb.month && (getPhaseForMonth(t) === mb.phase || (t - mb.month) <= 12)) {
    return 'recent';
  }
  return 'hidden';
}

// =============================================================
// v2.1 擴充：戰略鐵路網、補給斷點與參謀部戰術測距儀數學引擎
// =============================================================

export const RAILWAY_BY_ID = {};
for (const rw of STRATEGIC_RAILWAYS) {
  RAILWAY_BY_ID[rw.id] = rw;
}

export const PARSED_RAILWAYS = STRATEGIC_RAILWAYS.map((rw) => ({
  ...rw,
  segments: rw.segments.map((seg) => {
    const sampled = resamplePolyline(seg.points, seg.sampleCount || 32);
    const plateKeys = sampled.map((pt) => findContainingPlateKey(pt));
    return {
      ...seg,
      railwayId: rw.id,
      railwayName: rw.name,
      railwayShortName: rw.shortName,
      style: rw.style,
      sampled,
      plateKeys
    };
  })
}));

export const PARSED_RAIL_DISRUPTIONS = RAIL_DISRUPTIONS.map((d) => ({
  ...d,
  plateKey: findContainingPlateKey(d.coords),
  railwayName: RAILWAY_BY_ID[d.railwayId]?.name || d.railwayId
}));

export function isDisruptionActiveAtMonth(d, t) {
  return t >= d.startMonth && t <= d.endMonth;
}

export function getActiveDisruptionsForSegment(railwayId, segmentId, t) {
  return PARSED_RAIL_DISRUPTIONS.filter(
    (d) => d.railwayId === railwayId && d.segmentId === segmentId && isDisruptionActiveAtMonth(d, t)
  );
}

// 比例尺標定基準：二納市 → 薩拉托直線距離約 2,100 公里
export const REFERENCE_ERNA_SARATO_KM = 2100;
const _ernaCity = CITIES_DATA.find((c) => c.id === 'erna');
const _saratoCity = CITIES_DATA.find((c) => c.id === 'sarato');
export const REFERENCE_ERNA_SARATO_SVG = (_ernaCity && _saratoCity)
  ? Math.hypot(_saratoCity.coords.x - _ernaCity.coords.x, _saratoCity.coords.y - _ernaCity.coords.y)
  : 280.5244;
export const KM_PER_SVG_UNIT = REFERENCE_ERNA_SARATO_KM / REFERENCE_ERNA_SARATO_SVG;

export function computeDistanceKm(p0, p1) {
  if (!p0 || !p1) return 0;
  return Math.hypot(p1.x - p0.x, p1.y - p0.y) * KM_PER_SVG_UNIT;
}

const COMPASS_DIRS = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];

export function computeBearing(fromSvg, toSvg) {
  if (!fromSvg || !toSvg) return { deg: 0, dir: '北' };
  const dx = toSvg.x - fromSvg.x;
  const dy = toSvg.y - fromSvg.y;
  if (dx * dx + dy * dy < 1e-8) return { deg: 0, dir: '北' };
  const degRaw = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
  const deg = Math.round(degRaw) % 360;
  const dir = COMPASS_DIRS[Math.round(degRaw / 45) % 8];
  return { deg, dir };
}

function stripEnglishParen(name) {
  return String(name || '').replace(/\s*\([^)]*\)\s*/g, '').trim();
}

export const SNAP_TARGETS = [
  ...CITIES_DATA.map((c) => ({
    id: `city:${c.id}`,
    kind: 'city',
    name: stripEnglishParen(c.name),
    coords: { x: c.coords.x, y: c.coords.y },
    plateKey: `${c.baseOwner}:${CITY_PLATE_INDEX[c.id] ?? 0}`
  })),
  ...PARSED_RESOURCES.map((r) => ({
    id: `res:${r.id}`,
    kind: 'resource',
    name: r.name,
    coords: { x: r.coords.x, y: r.coords.y },
    plateKey: r.plateKey
  }))
];

/**
 * 將任意 SVG 座標解析為測距節點（12 SVG 單位內智慧吸附至城市或資源節點）
 */
export function resolveMeasurePoint(svgPt, snapRadius = 12) {
  let best = null;
  let bestD2 = snapRadius * snapRadius;
  for (let i = 0; i < SNAP_TARGETS.length; i++) {
    const t = SNAP_TARGETS[i];
    const dx = t.coords.x - svgPt.x;
    const dy = t.coords.y - svgPt.y;
    const d2 = dx * dx + dy * dy;
    if (d2 <= bestD2) {
      bestD2 = d2;
      best = t;
    }
  }
  if (best) {
    return {
      x: best.coords.x,
      y: best.coords.y,
      label: best.name,
      snapped: true,
      snapKind: best.kind,
      plateKey: best.plateKey
    };
  }

  // 未吸附至地標時判斷是否落於陸地某國境內或海域
  for (const [nationId, polys] of Object.entries(NATION_POLYGONS)) {
    for (let i = 0; i < polys.length; i++) {
      if (isPointInPolygon(svgPt, polys[i])) {
        return {
          x: svgPt.x,
          y: svgPt.y,
          label: `${COUNTRIES_GEO[nationId]?.shortName || nationId}境內`,
          snapped: false,
          snapKind: 'land',
          plateKey: `${nationId}:${i}`
        };
      }
    }
  }

  return {
    x: svgPt.x,
    y: svgPt.y,
    label: '海域座標',
    snapped: false,
    snapKind: 'sea',
    plateKey: null
  };
}

function fmtHours(hours) {
  if (!Number.isFinite(hours) || hours <= 0) return '—';
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} 分`;
  if (hours < 48) return `${hours.toFixed(1)} 小時`;
  const days = hours / 24;
  return `${days.toFixed(1)} 日`;
}

function fmtDays(days) {
  if (!Number.isFinite(days) || days <= 0) return '—';
  if (days < 1) return `${Math.max(0.5, days * 24).toFixed(1)} 小時`;
  return `${days.toFixed(1)} 日`;
}

/**
 * 估算一戰前夕＋三代魔導軍隊機動耗時
 */
export function estimateTravelTimes(totalKm) {
  const km = Math.max(0, totalKm);
  return {
    infantry: fmtDays(km / 25),
    mechanized: fmtDays(km / 120),
    train: fmtHours(km / 45),
    air: fmtHours(km / 150),
    fleet: fmtHours(km / 33),
    exceedsAirRange: km > 600
  };
}
