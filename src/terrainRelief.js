// v6.2 雕塑級高原／山脈連續拓撲高度場引擎（零外部依賴、純 Three.js）
// 結合：Domain-Warped 折線脊線場 × Ridged FBM × 階梯高原懸崖 × 坡度地質著色 × Marching-Triangles 軍事等高線
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial
} from '../vendor/three.module.js';
import {
  computeBounds,
  distancePointToPolygon,
  isPointInPolygon,
  svgToWorld
} from './geo.js';

// 高地板塊基礎抬升表（嚴格確保最高頂面 <= 1.32 < 1.43 戰線光帶高度，絕不穿模）
export const TERRAIN_PLATE_ELEVATION = {
  ansas: 0.32,     // 中央高原要塞公國（基礎 1.0 → 1.32）
  nanbanshi: 0.26, // 東北山地王國（基礎 1.0 → 1.26）
  gesh: 0.24       // 北境寒山口堡壘（基礎 1.0 → 1.24）
};

export function getTerrainPlateBonus(nationId, enabled = true) {
  if (!enabled) return 0;
  return TERRAIN_PLATE_ELEVATION[nationId] || 0;
}

// ---------- 數學與雜訊工具 ----------
function clamp01(v) {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0 || 1e-6));
  return t * t * (3 - 2 * t);
}

function hash2(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2D(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

// 4 八度平滑 FBM ∈ [0, 1]
function fbm2(x, y, seed) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < 4; i++) {
    sum += valueNoise2D(x * freq, y * freq, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return sum / norm;
}

// 脊線強化多碎形 Ridged FBM ∈ [0, 1]（打造阿爾卑斯型尖銳主脊與支脈）
function ridgedFBM(x, y, seed) {
  let sum = 0;
  let amp = 0.56;
  let freq = 1.0;
  let weight = 1.0;
  let norm = 0;
  for (let i = 0; i < 4; i++) {
    const n = valueNoise2D(x * freq, y * freq, seed + i * 131);
    let r = 1.0 - Math.abs(n * 2.0 - 1.0);
    r = Math.pow(r, 1.65) * weight;
    weight = clamp01(r * 1.45);
    sum += r * amp;
    norm += amp;
    amp *= 0.48;
    freq *= 2.12;
  }
  return clamp01(sum / norm);
}

// 階梯高原雕塑函式（寬緩台面 + 陡峭層狀斷崖峭壁）
function terraceHeight(u, tiers = 2, steepness = 5.4) {
  const cu = clamp01(u);
  const scaled = cu * tiers;
  const idx = Math.floor(scaled);
  const f = scaled - idx;
  // 在每一層前半段急速爬升（懸崖），後半段迅速拉平（高台台面）
  const cliff = 1.0 - Math.pow(1.0 - f, steepness);
  const flatTop = smoothstep(0.0, 0.36, f) * 0.88 + f * 0.12;
  return (idx + Math.min(1, cliff * 0.42 + flatTop * 0.58)) / tiers;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const len2 = vx * vx + vy * vy || 1e-9;
  const t = clamp01(((px - ax) * vx + (py - ay) * vy) / len2);
  const dx = px - (ax + t * vx);
  const dy = py - (ay + t * vy);
  return Math.hypot(dx, dy);
}

function distToPolyline(px, py, pts) {
  let minD = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = distToSegment(px, py, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    if (d < minD) minD = d;
  }
  return minD;
}

// ---------- 10 大正史地貌定義（SVG 1000×620） ----------
const PLATEAU_REGIONS = [
  {
    id: 'shajidar-plateau',
    plateKey: 'empire:4',
    baseH: 1.38,
    tiers: 2,
    steepness: 5.8,
    warpAmp: 12,
    warpScale: 0.032,
    lobes: [
      { cx: 108, cy: 332, rx: 62, ry: 44 },
      { cx: 118, cy: 396, rx: 52, ry: 44 }
    ],
    palette: {
      foot: '#5a3a30',
      cliff: '#7c4c3d',
      top: '#c48d6d',
      high: '#deb294',
      snow: '#f2ece6'
    },
    snowLine: 1.78
  },
  {
    id: 'ansas-plateau',
    plateKey: 'ansas:0',
    baseH: 1.18,
    tiers: 2,
    steepness: 5.4,
    warpAmp: 9,
    warpScale: 0.038,
    lobes: [
      { cx: 734, cy: 342, rx: 46, ry: 54 }
    ],
    palette: {
      foot: '#345242',
      cliff: '#586f60',
      top: '#7fa184',
      high: '#b5cbb8',
      snow: '#ebf2ee'
    },
    snowLine: 1.62
  },
  {
    id: 'nanbanshi-bench',
    plateKey: 'nanbanshi:0',
    baseH: 0.80,
    tiers: 2,
    steepness: 4.8,
    warpAmp: 9,
    warpScale: 0.036,
    lobes: [
      { cx: 786, cy: 234, rx: 44, ry: 50 }
    ],
    palette: {
      foot: '#584733',
      cliff: '#786045',
      top: '#a88a62',
      high: '#cfbc9f',
      snow: '#eef3f8'
    },
    snowLine: 1.32
  },
  {
    id: 'hilotina-zephyr-massif',
    plateKey: 'hilotina:0',
    baseH: 0.68,
    tiers: 2,
    steepness: 4.4,
    warpAmp: 6,
    warpScale: 0.045,
    lobes: [
      { cx: 506, cy: 390, rx: 32, ry: 22 },
      { cx: 536, cy: 392, rx: 32, ry: 24 }
    ],
    palette: {
      foot: '#2c4152',
      cliff: '#486073',
      top: '#78887f',
      high: '#c8b47c',
      snow: '#eef5fb'
    },
    snowLine: 1.46
  },
  {
    id: 'ulikedi-west-terrace',
    plateKey: 'ulikedi:0',
    baseH: 0.56,
    tiers: 2,
    steepness: 4.5,
    warpAmp: 8,
    warpScale: 0.038,
    lobes: [
      { cx: 816, cy: 332, rx: 30, ry: 32 }
    ],
    palette: {
      foot: '#445937',
      cliff: '#62784f',
      top: '#8ea86d',
      high: '#c2d1a7',
      snow: '#eff3ea'
    },
    snowLine: 1.5
  },
  {
    id: 'nongpa-highland',
    plateKey: 'nongpa:0',
    baseH: 0.78,
    tiers: 2,
    steepness: 4.6,
    warpAmp: 10,
    warpScale: 0.034,
    lobes: [
      { cx: 924, cy: 356, rx: 40, ry: 82 }
    ],
    palette: {
      foot: '#2e4e4a',
      cliff: '#486b66',
      top: '#6e968f',
      high: '#a9c7c1',
      snow: '#e6f1ef'
    },
    snowLine: 1.56
  }
];

const RIDGE_CHAINS = [
  // 1. 沙吉達爾西側斷崖山脊 + 西海脊峰
  {
    id: 'shajidar-west-scarp',
    plateKey: 'empire:4',
    pts: [[64, 294], [62, 336], [76, 376], [88, 412]],
    width: 30,
    peakH: 2.38,
    noiseSeed: 101,
    snowLine: 1.65,
    palette: { foot: '#58382f', cliff: '#7a4b3c', top: '#b87f61', high: '#d6ac8e', snow: '#f4efe9' }
  },
  {
    id: 'empire-north-ridge',
    plateKey: 'empire:4',
    pts: [[126, 292], [166, 294], [204, 286]],
    width: 24,
    peakH: 1.48,
    noiseSeed: 107,
    snowLine: 1.58,
    palette: { foot: '#4e3b3a', cliff: '#6e524e', top: '#9c786e', high: '#c4a69b', snow: '#edeae8' }
  },
  // 2. 艾達旦極北冰原雙主脊
  {
    id: 'fed-north-main',
    plateKey: 'federation:0',
    pts: [[82, 184], [122, 166], [174, 152], [218, 128], [268, 102], [312, 118], [352, 146]],
    width: 34,
    peakH: 2.88,
    noiseSeed: 211,
    snowLine: 0.96,
    palette: { foot: '#3d5169', cliff: '#566d87', top: '#7f99b8', high: '#bfd1e6', snow: '#f0f6fc' }
  },
  {
    id: 'fed-arctic-arc',
    plateKey: 'federation:0',
    pts: [[194, 72], [228, 80], [268, 72], [296, 94], [336, 134], [362, 182]],
    width: 30,
    peakH: 2.66,
    noiseSeed: 229,
    snowLine: 0.92,
    palette: { foot: '#394c63', cliff: '#526882', top: '#7b94b2', high: '#bacce0', snow: '#f2f7fd' }
  },
  {
    id: 'fed-west-hills',
    plateKey: 'federation:0',
    pts: [[68, 212], [116, 198], [156, 192]],
    width: 24,
    peakH: 1.42,
    noiseSeed: 239,
    snowLine: 1.15,
    palette: { foot: '#44586e', cliff: '#5e738a', top: '#839cb3', high: '#bdd0e0', snow: '#eef4fa' }
  },
  // 3. 希洛蒂納南緣與風息天塹雙壁峽谷＋高山魔金礦脈主峰群
  {
    id: 'hilotina-magic-gold-peaks',
    plateKey: 'hilotina:0',
    pts: [[508, 372], [521, 376], [536, 386], [556, 398], [586, 404], [616, 394]],
    width: 24,
    peakH: 2.48,
    noiseSeed: 313,
    snowLine: 1.48,
    palette: { foot: '#2d3f50', cliff: '#4e5f6e', top: '#8e8868', high: '#d8bc74', snow: '#f1f7fc' }
  },
  {
    id: 'hilotina-sefir-cliff',
    plateKey: 'hilotina:0',
    pts: [[476, 398], [489, 395], [496, 380], [492, 408]],
    width: 18,
    peakH: 2.15,
    noiseSeed: 317,
    snowLine: 1.40,
    palette: { foot: '#2c4152', cliff: '#455f75', top: '#6d8fa8', high: '#aec8db', snow: '#eff6fc' }
  },
  {
    id: 'hilotina-south-wall',
    plateKey: 'hilotina:0',
    pts: [[494, 412], [526, 420], [570, 424], [616, 410]],
    width: 22,
    peakH: 2.18,
    noiseSeed: 307,
    snowLine: 1.26,
    palette: { foot: '#31495c', cliff: '#4a667c', top: '#6d93ad', high: '#abc9dc', snow: '#edf5fb' }
  },
  // 4. 阿斯爾德中央高原磐岩要塞脊
  {
    id: 'ansas-fortress-spine',
    plateKey: 'ansas:0',
    pts: [[726, 286], [734, 326], [738, 362], [726, 402]],
    width: 24,
    peakH: 2.36,
    noiseSeed: 401,
    snowLine: 1.46,
    palette: { foot: '#324f40', cliff: '#526b5c', top: '#789c7f', high: '#b8cfb9', snow: '#eef4ef' }
  },
  {
    id: 'ansas-west-spur',
    plateKey: 'ansas:0',
    pts: [[686, 336], [704, 356], [716, 384]],
    width: 19,
    peakH: 1.66,
    noiseSeed: 419,
    snowLine: 1.52,
    palette: { foot: '#355243', cliff: '#536e5e', top: '#7c9f82', high: '#b4cbb7', snow: '#ecf3ed' }
  },
  // 5. 南班時東北阿爾卑斯雙分支山鏈
  {
    id: 'nanbanshi-main',
    plateKey: 'nanbanshi:0',
    pts: [[744, 162], [776, 186], [800, 224], [818, 268], [834, 298]],
    width: 26,
    peakH: 2.58,
    noiseSeed: 503,
    snowLine: 1.18,
    palette: { foot: '#574632', cliff: '#786043', top: '#a8895e', high: '#d4c3ab', snow: '#f1f5fa' }
  },
  {
    id: 'nanbanshi-spur',
    plateKey: 'nanbanshi:0',
    pts: [[762, 226], [786, 250], [798, 286]],
    width: 22,
    peakH: 2.24,
    noiseSeed: 521,
    snowLine: 1.24,
    palette: { foot: '#584733', cliff: '#775f44', top: '#a4865d', high: '#d1c1a9', snow: '#eff4f9' }
  },
  // 6. 格什極北寒山口雪脊
  {
    id: 'gesh-pass-ridge',
    plateKey: 'gesh:0',
    pts: [[686, 98], [712, 102], [748, 102]],
    width: 20,
    peakH: 2.38,
    noiseSeed: 607,
    snowLine: 0.90,
    palette: { foot: '#415266', cliff: '#5b6f85', top: '#889db5', high: '#cad8e8', snow: '#f3f8fd' }
  },
  // 7. 俄尼西亞北境凍土山脈
  {
    id: 'russ-tundra-arc',
    plateKey: 'russ:0',
    pts: [[724, 134], [766, 114], [812, 122], [834, 152], [858, 192]],
    width: 26,
    peakH: 2.18,
    noiseSeed: 709,
    snowLine: 1.05,
    palette: { foot: '#39526b', cliff: '#526e8a', top: '#7a9ab8', high: '#c3d6e8', snow: '#eef5fb' }
  },
  {
    id: 'russ-west-crag',
    plateKey: 'russ:0',
    pts: [[662, 174], [678, 148], [704, 138]],
    width: 20,
    peakH: 1.48,
    noiseSeed: 727,
    snowLine: 1.12,
    palette: { foot: '#39526b', cliff: '#516d89', top: '#7898b6', high: '#c0d3e6', snow: '#edf4fa' }
  },
  // 8. 農帕東岸雲霧深山大峽谷
  {
    id: 'nongpa-coastal-range',
    plateKey: 'nongpa:0',
    pts: [[864, 224], [904, 256], [928, 304], [950, 358], [938, 412], [898, 458]],
    width: 30,
    peakH: 2.42,
    noiseSeed: 811,
    snowLine: 1.46,
    palette: { foot: '#2f4e4b', cliff: '#496e68', top: '#6d9992', high: '#b4d2cc', snow: '#eaf3f1' }
  },
  // 9. 烏利克地北緣高原東坡
  {
    id: 'ulikedi-east-slope',
    plateKey: 'ulikedi:0',
    pts: [[834, 286], [872, 294], [896, 322], [894, 356]],
    width: 22,
    peakH: 1.32,
    noiseSeed: 907,
    snowLine: 1.48,
    palette: { foot: '#445937', cliff: '#62784f', top: '#8ea86d', high: '#c2d1a7', snow: '#eff3ea' }
  },
  // 9b. 農帕西緣緩坡低嶺（銜接中央高原往薩拉托平原過渡）
  {
    id: 'nongpa-west-foothill',
    plateKey: 'nongpa:0',
    pts: [[846, 342], [876, 368]],
    width: 18,
    peakH: 0.74,
    noiseSeed: 919,
    snowLine: 1.65,
    palette: { foot: '#33524d', cliff: '#4b6e68', top: '#739991', high: '#b2cbc5', snow: '#e8f1ef' }
  },
  // 9c. 西俄山口凍土脊線（m15 西俄凍土阻擊戰北境門戶）
  {
    id: 'russ-west-pass',
    plateKey: 'russ:0',
    pts: [[658, 198], [676, 178], [696, 168], [714, 186]],
    width: 19,
    peakH: 1.38,
    noiseSeed: 733,
    snowLine: 1.02,
    palette: { foot: '#39526b', cliff: '#526e8a', top: '#7a9ab8', high: '#c3d6e8', snow: '#eef5fb' }
  },
  // 9d. 維提方亞黑泉盆地北／東緣低丘（凸顯黑泉盆地地形層次）
  {
    id: 'vitifania-basin-rim',
    plateKey: 'vitifania:0',
    pts: [[582, 286], [622, 294], [658, 304], [676, 336], [672, 372]],
    width: 15,
    peakH: 0.54,
    noiseSeed: 941,
    snowLine: 2.0,
    palette: { foot: '#4f354d', cliff: '#6b4968', top: '#946d90', high: '#b894b4', snow: '#e6dce5' }
  },
  // 10. 戰術低丘與邊境脊線（兩姑寺、尚旺脫、帝國東陸南緣）
  {
    id: 'lianggusi-mid-hills',
    plateKey: 'lianggusi:0',
    pts: [[506, 336], [526, 332], [540, 344]],
    width: 14,
    peakH: 0.78,
    noiseSeed: 1009,
    snowLine: 2.5,
    palette: { foot: '#4d2b30', cliff: '#6e3d44', top: '#945760', high: '#b5747d', snow: '#d9b8bc' }
  },
  {
    id: 'shangwangtuo-south-hills',
    plateKey: 'shangwangtuo:0',
    pts: [[666, 494], [712, 502], [760, 498], [798, 514]],
    width: 22,
    peakH: 1.14,
    noiseSeed: 1031,
    snowLine: 2.5,
    palette: { foot: '#243a63', cliff: '#38558a', top: '#5878ad', high: '#89a3cc', snow: '#cad8eb' }
  },
  {
    id: 'empire-east-ridge',
    plateKey: 'empire:2',
    pts: [[366, 396], [386, 404], [430, 456], [446, 474]],
    width: 18,
    peakH: 0.94,
    noiseSeed: 1061,
    snowLine: 2.5,
    palette: { foot: '#3d305c', cliff: '#594785', top: '#7d67b0', high: '#a896cf', snow: '#d8d0e8' }
  }
];

const CONTOUR_LEVELS = [0.42, 0.90, 1.42, 1.95];

// 山地／懸崖豁免集合：這些地標本就坐落於高山、斷崖或峽谷之上，不可挖平歸零
const MOUNTAIN_CITY_IDS = new Set(['sefir']);
const MOUNTAIN_RESOURCE_IDS = new Set(['res-metal-1', 'res-metal-2']);
const MOUNTAIN_BATTLE_IDS = new Set(['battle-zephyr-gap']);

// 峽谷開鑿通道（形成兩側峭壁陡聳、中央谷底高懸之 V 型天塹）
const CANYON_CUTS = [
  {
    id: 'zephyr-gap-canyon',
    plateKey: 'hilotina:0',
    pts: [[496, 370], [504, 385], [511, 401]],
    r0: 1.6,
    r1: 7.4,
    floorFactor: 0.42
  }
];

function evalCanyonFactor(sx, sy, plateKey) {
  let factor = 1.0;
  for (let i = 0; i < CANYON_CUTS.length; i++) {
    const cut = CANYON_CUTS[i];
    if (cut.plateKey !== plateKey) continue;
    const d = distToPolyline(sx, sy, cut.pts);
    if (d >= cut.r1) continue;
    const f = cut.floorFactor + (1.0 - cut.floorFactor) * smoothstep(cut.r0, cut.r1, d);
    if (f < factor) factor = f;
  }
  return factor;
}

// 按 plateKey 聚合高原與山脈定義
function indexTerrainByPlate() {
  const map = new Map();
  const ensure = (pk) => {
    if (!map.has(pk)) map.set(pk, { plateaus: [], ridges: [] });
    return map.get(pk);
  };
  for (const p of PLATEAU_REGIONS) ensure(p.plateKey).plateaus.push(p);
  for (const r of RIDGE_CHAINS) ensure(r.plateKey).ridges.push(r);
  return map;
}

// 計算各板塊地貌影響之聯集包圍盒
function computePlateRegionBounds(entry, hostBounds) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const pad = 16;
  for (const pl of entry.plateaus) {
    for (const lb of pl.lobes) {
      minX = Math.min(minX, lb.cx - lb.rx - pl.warpAmp - pad);
      maxX = Math.max(maxX, lb.cx + lb.rx + pl.warpAmp + pad);
      minY = Math.min(minY, lb.cy - lb.ry - pl.warpAmp - pad);
      maxY = Math.max(maxY, lb.cy + lb.ry + pl.warpAmp + pad);
    }
  }
  for (const rg of entry.ridges) {
    const ext = rg.width + 14;
    for (const pt of rg.pts) {
      minX = Math.min(minX, pt[0] - ext);
      maxX = Math.max(maxX, pt[0] + ext);
      minY = Math.min(minY, pt[1] - ext);
      maxY = Math.max(maxY, pt[1] + ext);
    }
  }
  return {
    minX: Math.max(hostBounds.minX, minX),
    maxX: Math.min(hostBounds.maxX, maxX),
    minY: Math.max(hostBounds.minY, minY),
    maxY: Math.min(hostBounds.maxY, maxY)
  };
}

// 收集所有必須開鑿谷地避讓之城市／鐵路／資源／戰役／河道（排除高山／懸崖地標）
function collectClearanceFeatures(cities, railways, resources, battles, riverPoints = []) {
  const feats = [];
  if (Array.isArray(riverPoints)) {
    // 依 Strahler 河階分級開鑿：主幹寬谷 / 支流丘陵谷 / 山溪保留周圍高峰之淺峽溝
    for (let i = 0; i < riverPoints.length; i += 3) {
      const p = riverPoints[i];
      if (!p) continue;
      const ord = p.order || 2;
      if (ord === 3) {
        feats.push({ x: p.x, y: p.y, r0: 1.5, r1: 5.2, floorFactor: 0.0 });
      } else if (ord === 2) {
        feats.push({ x: p.x, y: p.y, r0: 1.1, r1: 3.8, floorFactor: 0.08 });
      } else {
        feats.push({ x: p.x, y: p.y, r0: 0.85, r1: 2.8, floorFactor: 0.56 });
      }
    }
  }
  if (Array.isArray(cities)) {
    for (const c of cities) {
      if (!c?.coords || MOUNTAIN_CITY_IDS.has(c.id)) continue;
      feats.push({ x: c.coords.x, y: c.coords.y, r0: 6.5, r1: 12.5, floorFactor: 0.0 });
    }
  }
  if (Array.isArray(railways)) {
    for (const rw of railways) {
      for (const seg of rw.segments || []) {
        const pts = seg.sampled || seg.points || [];
        for (let i = 0; i < pts.length; i += 2) {
          feats.push({ x: pts[i].x, y: pts[i].y, r0: 3.8, r1: 8.8, floorFactor: 0.0 });
        }
        if (pts.length > 0) {
          const last = pts[pts.length - 1];
          feats.push({ x: last.x, y: last.y, r0: 3.8, r1: 8.8, floorFactor: 0.0 });
        }
      }
    }
  }
  if (Array.isArray(resources)) {
    for (const res of resources) {
      const id = res?.id || res?.resource?.id;
      const pt = res?.coords || res?.resource?.coords;
      if (!pt || MOUNTAIN_RESOURCE_IDS.has(id)) continue;
      feats.push({ x: pt.x, y: pt.y, r0: 6.0, r1: 11.5, floorFactor: 0.0 });
    }
  }
  if (Array.isArray(battles)) {
    for (const b of battles) {
      const id = b?.id || b?.battle?.id;
      const pt = b?.mapCoords || b?.battle?.mapCoords;
      if (!pt || MOUNTAIN_BATTLE_IDS.has(id)) continue;
      feats.push({ x: pt.x, y: pt.y, r0: 7.0, r1: 12.5, floorFactor: 0.0 });
    }
  }
  return feats;
}

function evalClearance(sx, sy, feats) {
  let factor = 1.0;
  for (let i = 0; i < feats.length; i++) {
    const f = feats[i];
    const dx = sx - f.x;
    if (dx > f.r1 || dx < -f.r1) continue;
    const dy = sy - f.y;
    if (dy > f.r1 || dy < -f.r1) continue;
    const d2 = dx * dx + dy * dy;
    if (d2 >= f.r1 * f.r1) continue;
    const ff = f.floorFactor || 0.0;
    if (d2 <= f.r0 * f.r0) {
      if (ff === 0.0) return 0.0;
      if (ff < factor) factor = ff;
      continue;
    }
    const s = ff + (1.0 - ff) * smoothstep(f.r0, f.r1, Math.sqrt(d2));
    if (s < factor) factor = s;
  }
  return factor;
}

// 計算單一 SVG 座標點在該板塊上的原始高度與主導配色
function sampleRawTerrain(sx, sy, entry, colorCache) {
  let hPlateau = 0;
  let hRidge = 0;
  let domPalette = null;
  let domSnow = 1.6;
  let domIsPlateau = false;
  let bestWeight = 0;

  // 1. 階梯高原
  for (let i = 0; i < entry.plateaus.length; i++) {
    const pl = entry.plateaus[i];
    const wx = (fbm2(sx * pl.warpScale, sy * pl.warpScale, 31 + i * 53) - 0.5) * 2 * pl.warpAmp;
    const wy = (fbm2(sx * pl.warpScale + 17.3, sy * pl.warpScale + 9.1, 79 + i * 47) - 0.5) * 2 * pl.warpAmp;
    const px = sx + wx;
    const py = sy + wy;

    let minNorm = Infinity;
    for (let j = 0; j < pl.lobes.length; j++) {
      const lb = pl.lobes[j];
      const nd = Math.hypot((px - lb.cx) / lb.rx, (py - lb.cy) / lb.ry);
      if (nd < minNorm) minNorm = nd;
    }
    if (minNorm >= 1.12) continue;
    const u = clamp01(1.12 - minNorm);
    const stepH = terraceHeight(u, pl.tiers, pl.steepness);
    const detail = (fbm2(sx * 0.085, sy * 0.085, 193 + i * 37) - 0.5) * 0.16;
    const ph = Math.max(0, stepH * pl.baseH + detail * smoothstep(0.08, 0.35, u));
    if (ph > hPlateau) {
      hPlateau = ph;
      if (ph * 0.92 > bestWeight) {
        bestWeight = ph * 0.92;
        domPalette = colorCache ? colorCache.get(pl.id) : null;
        domSnow = pl.snowLine;
        domIsPlateau = true;
      }
    }
  }

  // 2. 折線阿爾卑斯脊線（Domain-Warped + Ridged FBM）
  for (let i = 0; i < entry.ridges.length; i++) {
    const rg = entry.ridges[i];
    const warp = (fbm2(sx * 0.036, sy * 0.036, rg.noiseSeed + 19) - 0.5) * 14.0;
    const warpY = (fbm2(sx * 0.036 + 11.4, sy * 0.036 - 7.8, rg.noiseSeed + 41) - 0.5) * 14.0;
    const d = distToPolyline(sx + warp, sy + warpY, rg.pts);
    if (d >= rg.width * 1.18) continue;

    const falloff = Math.pow(clamp01(1.0 - d / (rg.width * 1.18)), 1.45);
    const ridge = ridgedFBM(sx * 0.052, sy * 0.052, rg.noiseSeed);
    const macro = 0.58 + fbm2(sx * 0.025, sy * 0.025, rg.noiseSeed + 71) * 0.55;
    // 核心山脊再加強一層銳利脊峰
    const crest = Math.pow(clamp01(1.0 - d / (rg.width * 0.56)), 2.2) * (0.42 + ridge * 0.58);
    const rh = (falloff * (0.28 + ridge * 0.88) * macro + crest * 0.24) * rg.peakH * 0.82;
    if (rh > hRidge) {
      hRidge = rh;
      if (rh > bestWeight) {
        bestWeight = rh;
        domPalette = colorCache ? colorCache.get(rg.id) : null;
        domSnow = rg.snowLine;
        domIsPlateau = false;
      }
    }
  }

  // 兩者採平滑混合疊加（讓山脊長在高原之上更具真實感）
  const rawH = Math.max(hPlateau, hRidge) + Math.min(hPlateau, hRidge) * 0.24;
  return { rawH, domPalette, domSnow, domIsPlateau };
}

function buildPaletteCache() {
  const map = new Map();
  const pack = (p) => ({
    foot: new Color(p.foot),
    cliff: new Color(p.cliff),
    top: new Color(p.top),
    high: new Color(p.high),
    snow: new Color(p.snow)
  });
  for (const pl of PLATEAU_REGIONS) map.set(pl.id, pack(pl.palette));
  for (const rg of RIDGE_CHAINS) map.set(rg.id, pack(rg.palette));
  return map;
}

// 確保三角面繞向朝上（normal.y > 0）避免背面剔除
function pushUpwardTri(pos, col, ax, ay, az, bx, by, bz, cx, cy, cz, c) {
  let ux = bx - ax;
  let uy = by - ay;
  let uz = bz - az;
  let vx = cx - ax;
  let vy = cy - ay;
  let vz = cz - az;
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;

  if (ny < 0) {
    pos.push(ax, ay, az, cx, cy, cz, bx, by, bz);
    nx = -nx;
    ny = -ny;
    nz = -nz;
  } else {
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  }
  col.push(c.r, c.g, c.b, c.r, c.g, c.b, c.r, c.g, c.b);
  const len = Math.hypot(nx, ny, nz) || 1;
  return ny / len;
}

// Marching-Triangles 等高線萃取
function appendContoursForTri(outSegs, ax, ay, az, bx, by, bz, cx, cy, cz, level) {
  const yLift = 0.024;
  const pts = [];
  const edges = [
    [ax, ay, az, bx, by, bz],
    [bx, by, bz, cx, cy, cz],
    [cx, cy, cz, ax, ay, az]
  ];
  for (let i = 0; i < 3; i++) {
    const e = edges[i];
    const h0 = e[1];
    const h1 = e[4];
    if ((h0 < level && h1 >= level) || (h1 < level && h0 >= level)) {
      const denom = h1 - h0;
      const t = Math.abs(denom) > 1e-6 ? (level - h0) / denom : 0.5;
      pts.push(
        e[0] + (e[3] - e[0]) * t,
        level + yLift,
        e[2] + (e[5] - e[2]) * t
      );
    }
  }
  if (pts.length === 6) {
    outSegs.push(pts[0], pts[1], pts[2], pts[3], pts[4], pts[5]);
  }
}

function sampleGridValue(grid, sx, sy) {
  const { rb, step: gStep, rows, cols, vy } = grid;
  const fy = (sy - rb.minY) / gStep;
  if (fy < 0 || fy > rows - 1) return 0;
  const r0 = Math.min(rows - 2, Math.max(0, Math.floor(fy)));
  const ty = fy - r0;
  const xShift0 = (r0 & 1) ? gStep * 0.5 : 0;
  const xShift1 = ((r0 + 1) & 1) ? gStep * 0.5 : 0;
  const fx0 = (sx - rb.minX - xShift0) / gStep;
  const fx1 = (sx - rb.minX - xShift1) / gStep;
  if (fx0 < 0 || fx0 > cols - 1 || fx1 < 0 || fx1 > cols - 1) return 0;
  const c0 = Math.min(cols - 2, Math.max(0, Math.floor(fx0)));
  const c1 = Math.min(cols - 2, Math.max(0, Math.floor(fx1)));
  const tx0 = fx0 - c0;
  const tx1 = fx1 - c1;
  const base0 = r0 * cols;
  const base1 = (r0 + 1) * cols;
  const h0 = vy[base0 + c0] * (1 - tx0) + vy[base0 + c0 + 1] * tx0;
  const h1 = vy[base1 + c1] * (1 - tx1) + vy[base1 + c1 + 1] * tx1;
  return h0 * (1 - ty) + h1 * ty;
}

/**
 * 輕量純數學地形高度與坡度查詢器（零 Three.js 網格分配，與 3D 雕塑網格高度完全一致）
 */
export function createTerrainHeightSampler(nationPolygons, cities, railways, resources, battles, riverPoints = []) {
  const byPlateDef = indexTerrainByPlate();
  const clearanceFeats = collectClearanceFeatures(cities, railways, resources, battles, riverPoints);
  const plateGrids = new Map();
  const step = 3.0;

  for (const [plateKey, entry] of byPlateDef.entries()) {
    const [nationId, idxStr] = plateKey.split(':');
    const hostPoly = (nationPolygons[nationId] || [])[Number(idxStr)];
    if (!hostPoly || hostPoly.length < 4) continue;

    const hostBounds = computeBounds(hostPoly);
    const rb = computePlateRegionBounds(entry, hostBounds);
    const cols = Math.max(2, Math.ceil((rb.maxX - rb.minX) / step) + 1);
    const rows = Math.max(2, Math.ceil((rb.maxY - rb.minY) / step) + 1);
    const vy = new Float32Array(rows * cols);
    const vFeats = clearanceFeats.filter(
      (f) => f.x >= rb.minX - f.r1 && f.x <= rb.maxX + f.r1 && f.y >= rb.minY - f.r1 && f.y <= rb.maxY + f.r1
    );

    for (let r = 0; r < rows; r++) {
      const sy = rb.minY + r * step;
      const xShift = (r & 1) ? step * 0.5 : 0;
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const sx = rb.minX + c * step + xShift;
        const sample = sampleRawTerrain(sx, sy, entry, null);
        if (sample.rawH <= 0.025 || !isPointInPolygon({ x: sx, y: sy }, hostPoly)) {
          vy[idx] = 0;
          continue;
        }
        const edgeDist = distancePointToPolygon({ x: sx, y: sy }, hostPoly);
        const minEdge = plateKey === 'hilotina:0' ? 1.2 : 2.0;
        const maxEdge = plateKey === 'hilotina:0' ? 5.2 : 7.5;
        if (edgeDist < minEdge) {
          vy[idx] = 0;
          continue;
        }
        const edgeFade = smoothstep(minEdge, maxEdge, edgeDist);
        const clearFade = evalClearance(sx, sy, vFeats);
        const canyonFade = evalCanyonFactor(sx, sy, plateKey);
        vy[idx] = sample.rawH * edgeFade * clearFade * canyonFade;
      }
    }
    plateGrids.set(plateKey, { rb, step, rows, cols, vy });
  }

  function sampleHeight(plateKey, sx, sy) {
    const grid = plateGrids.get(plateKey);
    if (!grid) return 0;
    return sampleGridValue(grid, sx, sy);
  }

  function sampleSlope(plateKey, sx, sy) {
    const grid = plateGrids.get(plateKey);
    if (!grid) return 0;
    const hx = sampleGridValue(grid, sx + 2, sy) - sampleGridValue(grid, sx - 2, sy);
    const hy = sampleGridValue(grid, sx, sy + 2) - sampleGridValue(grid, sx, sy - 2);
    return Math.hypot(hx, hy) / 4;
  }

  return { sampleHeight, sampleSlope };
}

/**
 * 依據板塊高度場建置連續雕塑三角網與軍事等高線（同時供 Node 冒煙測試與 Three.js 共用）
 */
export function buildTerrainReliefClusters(nationPolygons, cities, railways, resources, battles, riverPoints = []) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const byPlateDef = indexTerrainByPlate();
  const clearanceFeats = collectClearanceFeatures(cities, railways, resources, battles, riverPoints);
  const colorCache = buildPaletteCache();

  const group = new Group();
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.80,
    metalness: 0.08,
    flatShading: true
  });
  const contourMat = new LineBasicMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.22,
    depthWrite: false
  });

  const clusters = [];
  const clusterByPlate = new Map();
  const plateGrids = new Map();
  const disposables = [];
  const tmpColor = new Color();
  const strataColor = new Color();
  const step = 3.0; // SVG 單位（0.30 世界單位）
  let totalTris = 0;
  let totalContourSegs = 0;
  let clearanceCheckViolations = 0;

  for (const [plateKey, entry] of byPlateDef.entries()) {
    const [nationId, idxStr] = plateKey.split(':');
    const hostPoly = (nationPolygons[nationId] || [])[Number(idxStr)];
    if (!hostPoly || hostPoly.length < 4) continue;

    const hostBounds = computeBounds(hostPoly);
    const rb = computePlateRegionBounds(entry, hostBounds);
    const cols = Math.max(2, Math.ceil((rb.maxX - rb.minX) / step) + 1);
    const rows = Math.max(2, Math.ceil((rb.maxY - rb.minY) / step) + 1);
    const vertCount = rows * cols;

    const vx = new Float32Array(vertCount);
    const vy = new Float32Array(vertCount);
    const vz = new Float32Array(vertCount);
    const vSnow = new Float32Array(vertCount);
    const vIsPlateau = new Uint8Array(vertCount);
    const vPalette = new Array(vertCount);
    const vFeats = clearanceFeats.filter(
      (f) => f.x >= rb.minX - f.r1 && f.x <= rb.maxX + f.r1 && f.y >= rb.minY - f.r1 && f.y <= rb.maxY + f.r1
    );

    // 1. 採樣交錯等腰網格高度場（偶數列偏移半格）
    for (let r = 0; r < rows; r++) {
      const sy = rb.minY + r * step;
      const xShift = (r & 1) ? step * 0.5 : 0;
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const sx = rb.minX + c * step + xShift;
        const w = svgToWorld(sx, sy);
        vx[idx] = w.x;
        vz[idx] = w.z;

        const sample = sampleRawTerrain(sx, sy, entry, colorCache);
        if (sample.rawH <= 0.025 || !isPointInPolygon({ x: sx, y: sy }, hostPoly)) {
          vy[idx] = 0;
          continue;
        }
        const edgeDist = distancePointToPolygon({ x: sx, y: sy }, hostPoly);
        const minEdge = plateKey === 'hilotina:0' ? 1.2 : 2.0;
        const maxEdge = plateKey === 'hilotina:0' ? 5.2 : 7.5;
        if (edgeDist < minEdge) {
          vy[idx] = 0;
          continue;
        }
        const edgeFade = smoothstep(minEdge, maxEdge, edgeDist);
        const clearFade = evalClearance(sx, sy, vFeats);
        const canyonFade = evalCanyonFactor(sx, sy, plateKey);
        const finalH = sample.rawH * edgeFade * clearFade * canyonFade;
        vy[idx] = finalH;
        vSnow[idx] = sample.domSnow;
        vIsPlateau[idx] = sample.domIsPlateau ? 1 : 0;
        vPalette[idx] = sample.domPalette;

        if (clearFade === 0 && finalH > 0.01) {
          clearanceCheckViolations++;
        }
      }
    }

    // 儲存網格供 O(1) 雙線性地形高度查詢（供城市、資源、戰役、紫點與戰線光帶貼地）
    plateGrids.set(plateKey, { rb, step, rows, cols, vy });

    // 2. 構建三角面、坡度×高度×岩層地質著色與 Marching-Triangles 等高線
    const pos = [];
    const col = [];
    const contourPts = [];

    const emitTri = (i0, i1, i2) => {
      const h0 = vy[i0];
      const h1 = vy[i1];
      const h2 = vy[i2];
      // 剔除三個頂點皆貼平底板之三角形，保留平地國色與斜線佔領層、零 z-fighting
      if (h0 < 0.045 && h1 < 0.045 && h2 < 0.045) return;

      const avgH = (h0 + h1 + h2) / 3;
      const pal = vPalette[i0] || vPalette[i1] || vPalette[i2];
      if (!pal) return;

      const ax = vx[i0], ay = h0, az = vz[i0];
      const bx = vx[i1], by = h1, bz = vz[i1];
      const cx = vx[i2], cy = h2, cz = vz[i2];

      // 預計算面法線 Y 分量以決定坡度著色
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const wx = cx - ax, wy = cy - ay, wz = cz - az;
      const nx = uy * wz - uz * wy;
      const nyAbs = Math.abs(uz * wx - ux * wz);
      const nz = ux * wy - uy * wx;
      // 修正：ny 應為 uz*wx - ux*wz
      const nLen = Math.hypot(nx, nyAbs, nz) || 1;
      const ny = nyAbs / nLen;
      const slope = 1.0 - ny;

      const snowLine = (vSnow[i0] || vSnow[i1] || vSnow[i2] || 1.5);
      const isPlat = vIsPlateau[i0] || vIsPlateau[i1] || vIsPlateau[i2];

      // 地質著色：山麓 AO → 高原台面 / 層狀斷崖峭壁 → 高山緩坡雪冠
      if (avgH < 0.35) {
        tmpColor.copy(pal.foot).lerp(pal.top, smoothstep(0.05, 0.35, avgH) * 0.45);
      } else if (isPlat && slope < 0.28) {
        tmpColor.copy(pal.top).lerp(pal.high, smoothstep(0.55, 1.35, avgH) * 0.65);
      } else if (slope > 0.36) {
        // 陡峭斷崖峭壁露出深色水平沉積岩層紋理
        const strata = 0.86 + Math.sin(avgH * 14.0) * 0.14;
        strataColor.copy(pal.cliff).multiplyScalar(strata);
        tmpColor.copy(pal.top).lerp(strataColor, smoothstep(0.28, 0.56, slope));
      } else {
        tmpColor.copy(pal.top).lerp(pal.high, smoothstep(0.42, snowLine, avgH) * 0.72);
      }

      // 高山積雪（僅累積於緩坡與脊線，峭壁保持深岩嶙峋感）
      if (avgH > snowLine * 0.88) {
        const snowH = smoothstep(snowLine, snowLine + 0.42, avgH);
        const snowSlope = 1.0 - smoothstep(0.40, 0.72, slope);
        const snowMix = snowH * snowSlope;
        if (snowMix > 0.01) {
          tmpColor.lerp(pal.snow, snowMix * 0.94);
        }
      }

      pushUpwardTri(pos, col, ax, ay, az, bx, by, bz, cx, cy, cz, tmpColor);

      // Marching-Triangles 等高線
      for (let li = 0; li < CONTOUR_LEVELS.length; li++) {
        const lvl = CONTOUR_LEVELS[li];
        if (h0 < lvl && h1 < lvl && h2 < lvl) continue;
        if (h0 >= lvl && h1 >= lvl && h2 >= lvl) continue;
        appendContoursForTri(contourPts, ax, ay, az, bx, by, bz, cx, cy, cz, lvl);
      }
    };

    for (let r = 0; r < rows - 1; r++) {
      const shifted = (r & 1) === 1;
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c;
        const b = a + 1;
        const d = (r + 1) * cols + c;
        const e = d + 1;
        if (shifted) {
          emitTri(a, b, e);
          emitTri(a, e, d);
        } else {
          emitTri(a, b, d);
          emitTri(b, e, d);
        }
      }
    }

    if (pos.length === 0) continue;

    const meshGeo = new BufferGeometry();
    meshGeo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    meshGeo.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    meshGeo.computeVertexNormals();
    disposables.push(meshGeo);

    const terrainMesh = new Mesh(meshGeo, material);
    terrainMesh.castShadow = true;
    terrainMesh.receiveShadow = true;
    terrainMesh.renderOrder = 2;

    const clusterGroup = new Group();
    clusterGroup.position.y = 0.98;
    clusterGroup.add(terrainMesh);

    const contourSegs = contourPts.length / 6;
    if (contourPts.length > 0) {
      const cGeo = new BufferGeometry();
      cGeo.setAttribute('position', new BufferAttribute(new Float32Array(contourPts), 3));
      disposables.push(cGeo);
      const contourLines = new LineSegments(cGeo, contourMat);
      contourLines.renderOrder = 3;
      clusterGroup.add(contourLines);
    }

    const triCount = pos.length / 9;
    totalTris += triCount;
    totalContourSegs += contourSegs;
    group.add(clusterGroup);

    const clusterObj = {
      plateKey,
      mesh: clusterGroup, // 保持與 scene.js 現有 cl.mesh.position.y / scale.y 相容
      triCount,
      contourSegs
    };
    clusters.push(clusterObj);
    clusterByPlate.set(plateKey, clusterObj);
  }

  const buildMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;

  function sampleGrid(grid, sx, sy) {
    const { rb, step: gStep, rows, cols, vy } = grid;
    const fy = (sy - rb.minY) / gStep;
    if (fy < 0 || fy > rows - 1) return 0;
    const r0 = Math.min(rows - 2, Math.max(0, Math.floor(fy)));
    const ty = fy - r0;
    const xShift0 = (r0 & 1) ? gStep * 0.5 : 0;
    const xShift1 = ((r0 + 1) & 1) ? gStep * 0.5 : 0;
    const fx0 = (sx - rb.minX - xShift0) / gStep;
    const fx1 = (sx - rb.minX - xShift1) / gStep;
    if (fx0 < 0 || fx0 > cols - 1 || fx1 < 0 || fx1 > cols - 1) return 0;
    const c0 = Math.min(cols - 2, Math.max(0, Math.floor(fx0)));
    const c1 = Math.min(cols - 2, Math.max(0, Math.floor(fx1)));
    const tx0 = fx0 - c0;
    const tx1 = fx1 - c1;
    const base0 = r0 * cols;
    const base1 = (r0 + 1) * cols;
    const h0 = vy[base0 + c0] * (1 - tx0) + vy[base0 + c0 + 1] * tx0;
    const h1 = vy[base1 + c1] * (1 - tx1) + vy[base1 + c1 + 1] * tx1;
    return h0 * (1 - ty) + h1 * ty;
  }

  function sampleHeight(plateKey, sx, sy) {
    const grid = plateGrids.get(plateKey);
    if (!grid) return 0;
    return sampleGridValue(grid, sx, sy);
  }

  function sampleMaxHeight(sx, sy) {
    let best = 0;
    for (const grid of plateGrids.values()) {
      const h = sampleGridValue(grid, sx, sy);
      if (h > best) best = h;
    }
    return best;
  }

  return {
    group,
    clusters,
    clusterByPlate,
    material,
    contourMat,
    sampleHeight,
    sampleMaxHeight,
    stats: {
      plateCount: clusters.length,
      totalTris,
      totalContourSegs,
      buildMs,
      clearanceCheckViolations
    },
    dispose() {
      for (const d of disposables) d.dispose();
      material.dispose();
      contourMat.dispose();
    }
  };
}
