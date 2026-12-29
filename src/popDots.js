// 「一點十萬人」3D 紫點人口守恆與 600 點戰火熄滅確定性資料引擎
// v7.6：對齊作者手繪原稿 × 3D 地形避峰（零高山／零雪峰）× 35 條高精度河谷聚落引力
// 總點數：2,278 點（對應 2.278 億戰前人族，不含魔族）
// 終局熄滅點數：600 點（對應 6,000 萬死難）
import {
  NATION_POLYGONS,
  CASUALTY_BY_ID,
  PARSED_RAILWAYS,
  PARSED_RESOURCES,
  PARSED_BATTLES
} from './state.js';
import { CITIES_DATA } from '../data/mapGeo.js';
import { isPointInPolygon, computeBounds, distancePointToPolygon } from './geo.js';
import { getAllRiverSamplePoints } from './rivers.js';
import { createTerrainHeightSampler } from './terrainRelief.js';

// 確定性雜湊與 PRNG（Mulberry32）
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
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randn(rng) {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

// 折線弧長預計算與走廊採樣
function samplePolylineGaussian(rng, pts, sigma) {
  const segLens = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    segLens.push(d);
    total += d;
  }
  let target = rng() * total;
  let segIdx = 0;
  while (segIdx < segLens.length - 1 && target > segLens[segIdx]) {
    target -= segLens[segIdx];
    segIdx++;
  }
  const len = Math.max(segLens[segIdx], 1e-6);
  const f = target / len;
  const ax = pts[segIdx][0];
  const ay = pts[segIdx][1];
  const bx = pts[segIdx + 1][0];
  const by = pts[segIdx + 1][1];
  const nx = -(by - ay) / len;
  const ny = (bx - ax) / len;
  const tx = (bx - ax) / len;
  const ty = (by - ay) / len;
  const offN = randn(rng) * sigma;
  const offT = randn(rng) * (sigma * 0.35);
  return {
    x: ax + (bx - ax) * f + nx * offN + tx * offT,
    y: ay + (by - ay) * f + ny * offN + ty * offT
  };
}

function isExcluded(x, y, exclusions) {
  if (!exclusions || exclusions.length === 0) return false;
  for (let i = 0; i < exclusions.length; i++) {
    const ex = exclusions[i];
    if (ex.type === 'circle') {
      const dx = x - ex.x;
      const dy = y - ex.y;
      if (dx * dx + dy * dy <= ex.r * ex.r) return true;
    } else if (typeof ex === 'function') {
      if (ex(x, y)) return true;
    }
  }
  return false;
}

function violatesSpacing(x, y, existing, minDist) {
  if (minDist <= 0 || existing.length === 0) return false;
  const d2 = minDist * minDist;
  for (let i = 0; i < existing.length; i++) {
    const dx = x - existing[i].x;
    const dy = y - existing[i].y;
    if (dx * dx + dy * dy < d2) return true;
  }
  return false;
}

/**
 * 建立 35 條河系樣本點之 2D 空間雜湊格（cell=12 SVG），提供 O(1) 沿河距離與河心判定
 */
function buildRiverSpatialIndex(riverPoints, cellSize = 12) {
  const grid = new Map();
  for (let i = 0; i < riverPoints.length; i++) {
    const p = riverPoints[i];
    if (!p) continue;
    const cx = Math.floor(p.x / cellSize);
    const cy = Math.floor(p.y / cellSize);
    const key = (cx + 200) * 1000 + (cy + 200);
    let bucket = grid.get(key);
    if (!bucket) {
      bucket = [];
      grid.set(key, bucket);
    }
    bucket.push(p);
  }
  return {
    query(x, y) {
      const cx = Math.floor(x / cellSize);
      const cy = Math.floor(y / cellSize);
      let minDist = Infinity;
      let bestOrder = 0;
      let inMainChannel = false;
      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        for (let gy = cy - 1; gy <= cy + 1; gy++) {
          const bucket = grid.get((gx + 200) * 1000 + (gy + 200));
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const p = bucket[i];
            const d = Math.hypot(x - p.x, y - p.y);
            const ord = p.order || 1;
            if (ord === 3 && d < 1.15) inMainChannel = true;
            if (d < minDist) {
              minDist = d;
              bestOrder = ord;
            }
          }
        }
      }
      return { minDist, bestOrder, inMainChannel };
    }
  };
}

/**
 * 在指定國家板塊多邊形內以嚴格條件產生確定性點位
 * 永遠強制通過：isPointInPolygon === true、魔族排斥區檢查、3D 地形避峰（零高山雪脊）與沿河谷引力
 */
function generateDotsForSpec(nationId, pathIndex, count, spec, rng, sharedExisting, env) {
  const poly = NATION_POLYGONS[nationId]?.[pathIndex];
  if (!poly || count <= 0) return [];
  const bounds = computeBounds(poly);
  const exclusions = spec.exclusions || [];
  const baseMargin = spec.margin ?? 0.85;
  const baseMinDist = spec.minDist ?? 1.4;
  const clusterFilter = spec.filter || null;
  const maxH = spec.maxH ?? 0.56;
  const maxSlope = spec.maxSlope ?? 0.052;
  const riverAffinity = spec.riverAffinity ?? 0.55;
  const coastMaxDist = spec.coastBand?.maxDist ?? Infinity;
  const plateKey = `${nationId}:${pathIndex}`;
  const terrain = env?.terrainSampler || null;
  const riverIdx = env?.riverIndex || null;

  const out = [];

  const tryAccept = (x, y, margin, minDist, hCap, slCap, allowChannel, applyHabitWeight, enforceCoast) => {
    const pt = { x, y };
    if (isExcluded(x, y, exclusions)) return false;
    if (clusterFilter && !clusterFilter(x, y)) return false;
    if (!isPointInPolygon(pt, poly)) return false;
    const edgeDist = (margin > 0 || enforceCoast) ? distancePointToPolygon(pt, poly) : 0;
    if (margin > 0 && edgeDist < margin) return false;
    if (enforceCoast && edgeDist > coastMaxDist) return false;

    const h = terrain ? terrain.sampleHeight(plateKey, x, y) : 0;
    if (h > hCap) return false;
    const sl = terrain ? terrain.sampleSlope(plateKey, x, y) : 0;
    if (sl > slCap) return false;

    const rp = riverIdx ? riverIdx.query(x, y) : { minDist: Infinity, bestOrder: 0, inMainChannel: false };
    if (!allowChannel && rp.inMainChannel) return false;

    if (violatesSpacing(x, y, sharedExisting, minDist)) return false;

    if (applyHabitWeight) {
      let acceptP = 1.0;
      // 高海拔柔和衰減：越靠近上限越稀疏，讓山腳自然過渡至無人的山脊
      if (hCap > 0.05 && h > hCap * 0.55) {
        const u = Math.min(1, (h - hCap * 0.55) / (hCap * 0.45));
        acceptP *= Math.max(0.14, 1.0 - u * 0.86);
      }
      if (sl > slCap * 0.58) {
        const u = Math.min(1, (sl - slCap * 0.58) / (slCap * 0.42));
        acceptP *= Math.max(0.18, 1.0 - u * 0.82);
      }
      // 沿河谷聚落引力（靠近主幹河谷與支流沿岸大幅提升接受率）
      if (riverAffinity > 0 && riverIdx) {
        let boost = 0;
        if (rp.bestOrder === 3 && rp.minDist <= 14) {
          boost = (1.0 - rp.minDist / 14) * 0.85;
        } else if (rp.bestOrder === 2 && rp.minDist <= 10) {
          boost = (1.0 - rp.minDist / 10) * 0.58;
        } else if (rp.bestOrder === 1 && rp.minDist <= 7 && h <= 0.42) {
          boost = (1.0 - rp.minDist / 7) * 0.30;
        }
        const riverGate = (1.0 - riverAffinity * 0.62) + riverAffinity * 0.62 * Math.min(1, 0.25 + boost * 1.15);
        acceptP *= Math.min(1.0, riverGate);
      }
      if (rng() > acceptP) return false;
    }

    return true;
  };

  // 建立樣本產生器
  const sampleCandidate = (relaxed) => {
    if (!relaxed && spec.mode === 'blob') {
      return {
        x: spec.cx + randn(rng) * spec.sx,
        y: spec.cy + randn(rng) * (spec.sy ?? spec.sx)
      };
    }
    if (!relaxed && spec.mode === 'corridor') {
      return samplePolylineGaussian(rng, spec.pts, spec.sigma);
    }
    const minX = spec.bx0 !== undefined && !relaxed ? spec.bx0 : bounds.minX;
    const maxX = spec.bx1 !== undefined && !relaxed ? spec.bx1 : bounds.maxX;
    const minY = spec.by0 !== undefined && !relaxed ? spec.by0 : bounds.minY;
    const maxY = spec.by1 !== undefined && !relaxed ? spec.by1 : bounds.maxY;
    return {
      x: minX + rng() * (maxX - minX),
      y: minY + rng() * (maxY - minY)
    };
  };

  const hasCoast = Number.isFinite(coastMaxDist);
  const phases = [
    // Phase 0：最優河谷／平原／低岸（含高度平緩與沿河引力）
    { tries: count * 140, margin: baseMargin,        minDist: baseMinDist,        hCap: maxH,                             slCap: maxSlope,         allowCh: false, weight: true,  coast: hasCoast, relaxed: false },
    // Phase 1：放寬點距與緩坡丘陵
    { tries: count * 160, margin: baseMargin * 0.55, minDist: baseMinDist * 0.72, hCap: Math.min(0.76, maxH + 0.14),      slCap: maxSlope + 0.014, allowCh: false, weight: false, coast: hasCoast, relaxed: false },
    // Phase 2：盆地／山腳保底（仍嚴格避開高山主脊與主河心）
    { tries: count * 200, margin: baseMargin * 0.25, minDist: baseMinDist * 0.45, hCap: Math.min(0.84, maxH + 0.24),      slCap: 0.072,            allowCh: false, weight: false, coast: false,    relaxed: false },
    // Phase 3：嚴禁上雪峰之安全收尾（板塊全域低地均勻重抽）
    { tries: count * 420, margin: 0,                 minDist: baseMinDist * 0.22, hCap: 0.88,                             slCap: 0.082,            allowCh: false, weight: false, coast: false,    relaxed: true  },
    // Phase 4：極端防卡死兜底（保證嚴格 2,278 守恆且 h <= 0.98）
    { tries: count * 600, margin: 0,                 minDist: 0,                  hCap: 0.98,                             slCap: 0.25,             allowCh: true,  weight: false, coast: false,    relaxed: true  }
  ];

  for (let p = 0; p < phases.length && out.length < count; p++) {
    const ph = phases[p];
    for (let t = 0; t < ph.tries && out.length < count; t++) {
      const c = sampleCandidate(ph.relaxed);
      if (tryAccept(c.x, c.y, ph.margin, ph.minDist, ph.hCap, ph.slCap, ph.allowCh, ph.weight, ph.coast)) {
        const dot = {
          nationId,
          pathIndex,
          plateKey,
          x: c.x,
          y: c.y,
          seed: rng(),
          sizeScale: 0.92 + rng() * 0.22,
          tag: spec.tag || 'general',
          deathMonth: Infinity
        };
        out.push(dot);
        sharedExisting.push(dot);
      }
    }
  }

  return out;
}

// 十六國戰前人族紫點空間配置規格（總計精準 2,278 顆）
// 空間分佈同時嚴格對齊正史文字與作者手繪紫點原稿
const EXCLUSIONS = {
  // 艾達旦聯邦：極北冰原與針葉林魔族區嚴格留白（demon-fed-north 圓心 245,106 r=34，再加寬至 r=45 與 y<148）
  federation: [
    { type: 'circle', x: 245, y: 106, r: 45 },
    (x, y) => y < 148
  ],
  // 染柒帝國西海主大陸：西部沙吉達爾高原魔族區嚴格留白（demon-shajidar 圓心 96,368 r=32，再加寬至 r=42 與西側高原）
  empireWestMain: [
    { type: 'circle', x: 96, y: 368, r: 42 },
    (x, y) => x < 152 && y > 282 && y < 418
  ],
  // 農帕：東部瘴鱗／迷霧魔族隔離區嚴格留白（demon-nongpa-east 圓心 936,392 r=28，加寬至 r=32）
  nongpa: [
    { type: 'circle', x: 936, y: 392, r: 32 }
  ],
  // 俄尼西亞：極北凍土留白
  russ: [
    (x, y) => y < 134
  ]
};

const PLATE_SPECS = [
  // 1. 染柒帝國（總計 600 點：東大陸 empire:2 = 170 點，西海本土 = 430 點）
  {
    nationId: 'empire', pathIndex: 2, target: 170,
    specs: [
      { count: 26, mode: 'blob', cx: 324, cy: 466, sx: 6.5, sy: 6, minDist: 0.95, margin: 0.7, maxH: 0.42, riverAffinity: 0.5, tag: 'kalmo' },
      { count: 16, mode: 'blob', cx: 340, cy: 454, sx: 8, sy: 7, minDist: 1.15, margin: 0.8, maxH: 0.42, riverAffinity: 0.75, tag: 'kalmo' },
      { count: 30, mode: 'blob', cx: 407.2, cy: 436.0, sx: 10, sy: 9, minDist: 1.05, margin: 0.8, maxH: 0.42, riverAffinity: 0.85, tag: 'dreva' },
      { count: 22, mode: 'blob', cx: 416, cy: 420, sx: 9.5, sy: 9, minDist: 1.15, margin: 0.8, maxH: 0.45, riverAffinity: 0.85, tag: 'dreva' },
      {
        count: 60, mode: 'corridor',
        pts: [[468, 370], [446, 382], [432, 412], [408, 434], [374, 448], [344, 458]],
        sigma: 6.5, minDist: 1.25, margin: 0.75, maxH: 0.45, riverAffinity: 0.90, tag: 'rail'
      },
      { count: 16, mode: 'uniform', bx0: 345, bx1: 458, by0: 376, by1: 492, minDist: 2.6, margin: 1.0, maxH: 0.42, riverAffinity: 0.65, tag: 'rural' }
    ]
  },
  {
    nationId: 'empire', pathIndex: 0, target: 135,
    specs: [
      { count: 38, mode: 'blob', cx: 280, cy: 479, sx: 6.2, sy: 5.8, minDist: 0.88, margin: 0.6, maxH: 0.45, riverAffinity: 0, tag: 'osviren' },
      { count: 22, mode: 'blob', cx: 290, cy: 480, sx: 5.8, sy: 5.2, minDist: 0.92, margin: 0.6, maxH: 0.45, riverAffinity: 0, tag: 'osviren' },
      { count: 18, mode: 'blob', cx: 270, cy: 492, sx: 7.5, sy: 7, minDist: 1.0, margin: 0.65, maxH: 0.45, riverAffinity: 0, tag: 'osviren' },
      { count: 18, mode: 'blob', cx: 218, cy: 502, sx: 6.5, sy: 6, minDist: 0.98, margin: 0.6, maxH: 0.45, riverAffinity: 0, tag: 'heland' },
      { count: 12, mode: 'blob', cx: 206, cy: 503, sx: 5.8, sy: 5.5, minDist: 1.02, margin: 0.6, maxH: 0.45, riverAffinity: 0, tag: 'heland' },
      { count: 10, mode: 'blob', cx: 232, cy: 515, sx: 7.5, sy: 7, minDist: 1.1, margin: 0.7, maxH: 0.45, riverAffinity: 0, tag: 'heland' },
      { count: 8,  mode: 'blob', cx: 262, cy: 526, sx: 9, sy: 9, minDist: 1.6, margin: 0.8, maxH: 0.45, coastBand: { maxDist: 10 }, riverAffinity: 0, tag: 'eastcoast' },
      { count: 6,  mode: 'blob', cx: 268, cy: 556, sx: 9, sy: 9, minDist: 1.7, margin: 0.8, maxH: 0.45, coastBand: { maxDist: 10 }, riverAffinity: 0, tag: 'eastcoast' },
      { count: 3,  mode: 'blob', cx: 278, cy: 572, sx: 8, sy: 6, minDist: 1.6, margin: 0.8, maxH: 0.45, coastBand: { maxDist: 10 }, riverAffinity: 0, tag: 'eastcoast' }
    ]
  },
  {
    nationId: 'empire', pathIndex: 1, target: 12,
    specs: [
      { count: 12, mode: 'blob', cx: 212, cy: 466, sx: 9, sy: 8, minDist: 1.6, margin: 0.8, maxH: 0.5, riverAffinity: 0, tag: 'island' }
    ]
  },
  {
    nationId: 'empire', pathIndex: 3, target: 3,
    specs: [
      { count: 3, mode: 'blob', cx: 318, cy: 319, sx: 6, sy: 6, minDist: 2.0, margin: 0.8, maxH: 0.5, riverAffinity: 0, tag: 'island' }
    ]
  },
  {
    nationId: 'empire', pathIndex: 4, target: 280,
    specs: [
      {
        count: 95, mode: 'corridor',
        pts: [[242, 226], [276, 225], [312, 228], [342, 238], [366, 250]],
        sigma: 6.5, minDist: 1.0, margin: 0.65, maxH: 0.48, riverAffinity: 0.65,
        coastBand: { maxDist: 14 }, exclusions: EXCLUSIONS.empireWestMain, tag: 'molga-strait'
      },
      {
        count: 40, mode: 'blob', cx: 360, cy: 246, sx: 8.5, sy: 6.8,
        minDist: 0.92, margin: 0.6, maxH: 0.48, riverAffinity: 0.55,
        exclusions: EXCLUSIONS.empireWestMain, tag: 'molga'
      },
      {
        count: 58, mode: 'corridor',
        pts: [[160, 342], [182, 344], [202, 354], [212, 368], [217, 381]],
        sigma: 9.5, minDist: 1.45, margin: 0.8, maxH: 0.52, riverAffinity: 0.88,
        exclusions: EXCLUSIONS.empireWestMain, tag: 'valley'
      },
      {
        count: 30, mode: 'corridor',
        pts: [[212, 272], [228, 304], [224, 338], [222, 364]],
        sigma: 10.5, minDist: 1.65, margin: 0.9, maxH: 0.50, riverAffinity: 0.72,
        exclusions: EXCLUSIONS.empireWestMain, tag: 'valley'
      },
      {
        count: 22, mode: 'corridor',
        pts: [[132, 272], [160, 274], [190, 272]],
        sigma: 6.5, minDist: 1.5, margin: 0.75, maxH: 0.46, coastBand: { maxDist: 12 },
        exclusions: EXCLUSIONS.empireWestMain, tag: 'nw-coast'
      },
      {
        count: 25, mode: 'blob', cx: 140, cy: 422, sx: 14, sy: 10,
        minDist: 1.5, margin: 0.75, maxH: 0.48, coastBand: { maxDist: 14 },
        exclusions: EXCLUSIONS.empireWestMain, tag: 'south-port'
      },
      {
        count: 10, mode: 'uniform', bx0: 170, bx1: 260, by0: 250, by1: 420,
        minDist: 3.2, margin: 1.0, maxH: 0.46, riverAffinity: 0.65,
        exclusions: EXCLUSIONS.empireWestMain, tag: 'valley'
      }
    ]
  },

  // 2. 兩姑寺共和國（300 點：雙子星與白水界河超密帶 + 衛星工礦鎮 + 西界丘陵避脊）
  {
    nationId: 'lianggusi', pathIndex: 0, target: 300,
    specs: [
      { count: 76, mode: 'blob', cx: 561, cy: 290, sx: 6.2, sy: 6.2, minDist: 0.76, margin: 0.5, maxH: 0.36, riverAffinity: 0.55, tag: 'twin-erna' },
      { count: 76, mode: 'blob', cx: 561, cy: 309, sx: 6.2, sy: 6.2, minDist: 0.76, margin: 0.5, maxH: 0.36, riverAffinity: 0.55, tag: 'twin-yindong' },
      {
        count: 40, mode: 'corridor',
        pts: [[562, 272], [560, 291], [561, 309], [561, 326]],
        sigma: 4.5, minDist: 0.72, margin: 0.5, maxH: 0.36, riverAffinity: 0.75, tag: 'twin-corridor'
      },
      { count: 18, mode: 'blob', cx: 546, cy: 336, sx: 6.5, sy: 6, minDist: 1.0, margin: 0.6, maxH: 0.38, riverAffinity: 0.3, tag: 'satellite' },
      { count: 17, mode: 'blob', cx: 555, cy: 330, sx: 6, sy: 6, minDist: 1.0, margin: 0.6, maxH: 0.38, riverAffinity: 0.3, tag: 'satellite' },
      { count: 15, mode: 'blob', cx: 532, cy: 342, sx: 7.5, sy: 7, minDist: 1.15, margin: 0.65, maxH: 0.38, riverAffinity: 0.3, tag: 'satellite' },
      { count: 14, mode: 'blob', cx: 542, cy: 354, sx: 7, sy: 6.5, minDist: 1.15, margin: 0.65, maxH: 0.38, riverAffinity: 0.3, tag: 'satellite' },
      { count: 14, mode: 'blob', cx: 520, cy: 342, sx: 8, sy: 7, minDist: 1.2, margin: 0.7, maxH: 0.38, riverAffinity: 0.3, tag: 'satellite' },
      { count: 30, mode: 'uniform', bx0: 496, bx1: 564, by0: 326, by1: 370, minDist: 1.6, margin: 0.7, maxH: 0.36, riverAffinity: 0.4, tag: 'rural' }
    ]
  },

  // 3. 農帕（280 點：徹底避開東岸雲霧高山大峽谷主脊；改沿農帕中央大河谷＋東北濕地平原＋極東濱海窄岸帶）
  {
    nationId: 'nongpa', pathIndex: 0, target: 280,
    specs: [
      {
        count: 55, mode: 'blob', cx: 816, cy: 402, sx: 11, sy: 9.5,
        minDist: 1.0, margin: 0.7, maxH: 0.48, riverAffinity: 0.55,
        exclusions: EXCLUSIONS.nongpa, tag: 'sarato'
      },
      {
        count: 63, mode: 'corridor',
        pts: [[818, 348], [846, 368], [868, 396], [882, 424], [892, 452], [892, 492]],
        sigma: 9.0, minDist: 1.15, margin: 0.75, maxH: 0.48, riverAffinity: 0.90,
        exclusions: EXCLUSIONS.nongpa, tag: 'sarato-corridor'
      },
      {
        count: 72, mode: 'corridor',
        pts: [[796, 226], [834, 232], [868, 230], [895, 220], [920, 240]],
        sigma: 10.5, minDist: 1.45, margin: 0.85, maxH: 0.48, riverAffinity: 0.82,
        exclusions: EXCLUSIONS.nongpa, tag: 'ne-plain'
      },
      {
        count: 62, mode: 'corridor',
        pts: [[942, 248], [964, 286], [974, 326], [976, 368], [968, 412]],
        sigma: 7.5, minDist: 1.15, margin: 0.7, maxH: 0.54, maxSlope: 0.052,
        coastBand: { maxDist: 14 }, riverAffinity: 0.3,
        exclusions: EXCLUSIONS.nongpa, tag: 'east-crescent'
      },
      {
        count: 18, mode: 'blob', cx: 908, cy: 454, sx: 11, sy: 8,
        minDist: 1.35, margin: 0.75, maxH: 0.48, riverAffinity: 0.85,
        exclusions: EXCLUSIONS.nongpa, tag: 'se-coast'
      },
      {
        count: 10, mode: 'blob', cx: 888, cy: 486, sx: 9, sy: 9,
        minDist: 1.45, margin: 0.75, maxH: 0.48, coastBand: { maxDist: 12 }, riverAffinity: 0.8,
        exclusions: EXCLUSIONS.nongpa, tag: 'se-coast'
      }
    ]
  },

  // 4. 希洛蒂納（250 點：徹底避開南緣山牆與風息魔金主峰脊；改貼極南濱海窄岸＋北側河谷＋塞菲爾／阿爾維亞低地）
  {
    nationId: 'hilotina', pathIndex: 0, target: 250,
    specs: [
      {
        count: 42, mode: 'blob', cx: 484, cy: 396, sx: 9.0, sy: 8.5,
        minDist: 1.0, margin: 0.65, maxH: 0.72, maxSlope: 0.068, riverAffinity: 0.35,
        filter: (x) => x <= 512, tag: 'sefir'
      },
      {
        count: 62, mode: 'blob', cx: 560.8, cy: 372, sx: 13.5, sy: 10,
        minDist: 1.15, margin: 0.75, maxH: 0.62, maxSlope: 0.060, riverAffinity: 0.78, tag: 'alvia'
      },
      {
        count: 36, mode: 'blob', cx: 576, cy: 358, sx: 10.5, sy: 9.5,
        minDist: 1.25, margin: 0.8, maxH: 0.56, riverAffinity: 0.82, tag: 'ne-wing'
      },
      {
        count: 86, mode: 'corridor',
        pts: [[506, 422], [542, 434], [582, 428], [616, 412]],
        sigma: 6.0, minDist: 1.1, margin: 0.65, maxH: 0.58, maxSlope: 0.055,
        coastBand: { maxDist: 12 }, riverAffinity: 0.45, tag: 'south-valley'
      },
      {
        count: 24, mode: 'blob', cx: 610, cy: 390, sx: 11, sy: 9,
        minDist: 1.5, margin: 0.75, maxH: 0.52, riverAffinity: 0.85, tag: 'highland'
      }
    ]
  },

  // 5. 艾達旦聯邦（220 點：徹底避開北極弧雪脊；緊貼東南海峽低岸＋維倫丹冰川主河谷與西南灣）
  {
    nationId: 'federation', pathIndex: 0, target: 220,
    specs: [
      {
        count: 98, mode: 'corridor',
        pts: [[372, 198], [366, 224], [338, 222], [306, 204], [278, 200]],
        sigma: 6.0, minDist: 1.0, margin: 0.65, maxH: 0.48, maxSlope: 0.048,
        coastBand: { maxDist: 12 }, riverAffinity: 0.55,
        exclusions: EXCLUSIONS.federation, tag: 'se-strait'
      },
      {
        count: 48, mode: 'blob', cx: 168, cy: 250, sx: 13.5, sy: 9.5,
        minDist: 1.1, margin: 0.7, maxH: 0.48, riverAffinity: 0.85,
        exclusions: EXCLUSIONS.federation, tag: 'verendan'
      },
      {
        count: 46, mode: 'corridor',
        pts: [[76, 226], [126, 238], [168, 250], [202, 248]],
        sigma: 7.5, minDist: 1.3, margin: 0.7, maxH: 0.48,
        coastBand: { maxDist: 14 }, riverAffinity: 0.75,
        exclusions: EXCLUSIONS.federation, tag: 'sw-bay'
      },
      {
        count: 16, mode: 'corridor',
        pts: [[298, 156], [308, 184], [313, 214]],
        sigma: 6.5, minDist: 1.5, margin: 0.75, maxH: 0.52, riverAffinity: 0.88,
        exclusions: EXCLUSIONS.federation, tag: 'inland'
      },
      {
        count: 12, mode: 'uniform', bx0: 76, bx1: 356, by0: 158, by1: 252,
        minDist: 4.5, margin: 1.1, maxH: 0.42, riverAffinity: 0.65,
        exclusions: EXCLUSIONS.federation, tag: 'inland'
      }
    ]
  },

  // 6. 維提方亞（180 點：沿索菲維亞—黑泉大河與黑泉東支樹枝狀聚落 + 中南部盆地城鎮）
  {
    nationId: 'vitifania', pathIndex: 0, target: 180,
    specs: [
      { count: 55, mode: 'blob', cx: 606, cy: 340.1, sx: 12.5, sy: 11.5, minDist: 1.0, margin: 0.7, maxH: 0.42, riverAffinity: 0.85, tag: 'sofiavia' },
      {
        count: 60, mode: 'corridor',
        pts: [[664, 337], [632, 340], [608, 343], [594, 354], [598, 376], [616, 396]],
        sigma: 8.5, minDist: 1.15, margin: 0.7, maxH: 0.42, riverAffinity: 0.88, tag: 'west-corridor'
      },
      { count: 18, mode: 'blob', cx: 645, cy: 326, sx: 12, sy: 10, minDist: 1.45, margin: 0.8, maxH: 0.40, riverAffinity: 0.70, tag: 'town' },
      { count: 18, mode: 'blob', cx: 656, cy: 368, sx: 12, sy: 10, minDist: 1.45, margin: 0.8, maxH: 0.40, riverAffinity: 0.80, tag: 'town' },
      { count: 16, mode: 'blob', cx: 656, cy: 398, sx: 11, sy: 9, minDist: 1.5, margin: 0.8, maxH: 0.40, riverAffinity: 0.75, tag: 'town' },
      { count: 13, mode: 'blob', cx: 676, cy: 324, sx: 10, sy: 9, minDist: 1.6, margin: 0.8, maxH: 0.40, riverAffinity: 0.75, tag: 'town' }
    ]
  },

  // 7. 黎萊弗（160 點：奧斯萊文海岬 + 沿白水界河與黑土北支農耕平原）
  {
    nationId: 'rilef', pathIndex: 0, target: 160,
    specs: [
      { count: 25, mode: 'blob', cx: 566, cy: 256, sx: 9, sy: 7, minDist: 1.0, margin: 0.65, maxH: 0.45, riverAffinity: 0.75, tag: 'oslaiwen' },
      { count: 22, mode: 'blob', cx: 588, cy: 263, sx: 9.5, sy: 7.5, minDist: 1.05, margin: 0.7, maxH: 0.45, riverAffinity: 0.82, tag: 'oslaiwen' },
      {
        count: 58, mode: 'corridor',
        pts: [[688, 250], [660, 252], [630, 260], [604, 264]],
        sigma: 8.5, minDist: 1.25, margin: 0.75, maxH: 0.45, riverAffinity: 0.85, tag: 'granary'
      },
      {
        count: 25, mode: 'corridor',
        pts: [[692, 216], [672, 224], [650, 238], [630, 260]],
        sigma: 8.0, minDist: 1.35, margin: 0.75, maxH: 0.45, riverAffinity: 0.85, tag: 'granary'
      },
      { count: 16, mode: 'blob', cx: 678, cy: 264, sx: 11, sy: 9, minDist: 1.45, margin: 0.8, maxH: 0.45, riverAffinity: 0.75, tag: 'granary' },
      { count: 14, mode: 'uniform', bx0: 565, bx1: 696, by0: 212, by1: 288, minDist: 2.0, margin: 0.85, maxH: 0.45, riverAffinity: 0.75, tag: 'granary' }
    ]
  },

  // 8. 安薩思（60 點：徹底避開中央磐岩要塞脊；改聚西北阿爾卡盆地＋北崖溪＋索菲維亞上游谷）
  {
    nationId: 'ansas', pathIndex: 0, target: 60,
    specs: [
      { count: 24, mode: 'blob', cx: 712.7, cy: 311.8, sx: 9.5, sy: 9.5, minDist: 1.2, margin: 0.75, maxH: 0.64, maxSlope: 0.062, riverAffinity: 0.80, tag: 'alka' },
      {
        count: 18, mode: 'corridor',
        pts: [[718, 294], [692, 310], [674, 332]],
        sigma: 6.5, minDist: 1.4, margin: 0.8, maxH: 0.60, riverAffinity: 0.88, tag: 'valley'
      },
      {
        count: 18, mode: 'corridor',
        pts: [[756, 326], [768, 344], [764, 376]],
        sigma: 7.0, minDist: 1.5, margin: 0.8, maxH: 0.64, maxSlope: 0.062, riverAffinity: 0.82, tag: 'valley'
      }
    ]
  },

  // 9. 南班時（50 點：徹底避開中央雙雪脊；聚於西側卡爾斯谷地＋南班時南支河谷）
  {
    nationId: 'nanbanshi', pathIndex: 0, target: 50,
    specs: [
      { count: 28, mode: 'blob', cx: 734.3, cy: 273.1, sx: 10, sy: 9, minDist: 1.3, margin: 0.75, maxH: 0.58, riverAffinity: 0.78, tag: 'kals' },
      {
        count: 22, mode: 'corridor',
        pts: [[796, 266], [818, 286], [828, 296]],
        sigma: 7.5, minDist: 1.45, margin: 0.8, maxH: 0.58, riverAffinity: 0.85, tag: 'valley'
      }
    ]
  },

  // 10. 俄尼西亞（50 點：沿維亞特北河與東西凍溪、西俄谷地，極北凍土脊留白 y >= 134）
  {
    nationId: 'russ', pathIndex: 0, target: 50,
    specs: [
      { count: 6,  mode: 'blob', cx: 695, cy: 210, sx: 10, sy: 10, minDist: 1.7, margin: 0.9, maxH: 0.55, riverAffinity: 0.75, exclusions: EXCLUSIONS.russ, tag: 'west-russ' },
      { count: 5,  mode: 'blob', cx: 684, cy: 196, sx: 9, sy: 9, minDist: 1.7, margin: 0.9, maxH: 0.55, riverAffinity: 0.75, exclusions: EXCLUSIONS.russ, tag: 'west-russ' },
      {
        count: 28, mode: 'corridor',
        pts: [[746, 198], [766, 178], [778, 156], [784, 138]],
        sigma: 9.0, minDist: 1.4, margin: 0.8, maxH: 0.55, riverAffinity: 0.88, exclusions: EXCLUSIONS.russ, tag: 'vyat'
      },
      { count: 5,  mode: 'blob', cx: 822, cy: 174, sx: 9, sy: 8, minDist: 1.6, margin: 0.85, maxH: 0.55, riverAffinity: 0.85, exclusions: EXCLUSIONS.russ, tag: 'vyat' },
      { count: 6,  mode: 'blob', cx: 725, cy: 224, sx: 8, sy: 8, minDist: 1.6, margin: 0.85, maxH: 0.52, riverAffinity: 0.82, exclusions: EXCLUSIONS.russ, tag: 'vyat' }
    ]
  },

  // 11. 烏利克地（40 點：克萊佩與中央大河谷＋東北平地，避開西側高台）
  {
    nationId: 'ulikedi', pathIndex: 0, target: 40,
    specs: [
      { count: 26, mode: 'blob', cx: 818.2, cy: 375.4, sx: 10.5, sy: 9, minDist: 1.35, margin: 0.75, maxH: 0.45, riverAffinity: 0.80, tag: 'klaiped' },
      { count: 14, mode: 'blob', cx: 862, cy: 356, sx: 10.5, sy: 9, minDist: 1.6, margin: 0.8, maxH: 0.45, riverAffinity: 0.85, tag: 'corridor' }
    ]
  },

  // 12. 尚旺脫（40 點：塞萬與索菲維亞河口＋南河河口與極南岸線，內陸留白）
  {
    nationId: 'shangwangtuo', pathIndex: 0, target: 40,
    specs: [
      { count: 22, mode: 'blob', cx: 648.8, cy: 426.4, sx: 9, sy: 8, minDist: 1.35, margin: 0.8, maxH: 0.45, riverAffinity: 0.88, tag: 'sewan' },
      { count: 10, mode: 'blob', cx: 722, cy: 512, sx: 11, sy: 7, minDist: 1.6, margin: 0.8, maxH: 0.45, coastBand: { maxDist: 14 }, riverAffinity: 0.85, tag: 'south-port' },
      { count: 8,  mode: 'blob', cx: 762, cy: 514, sx: 12, sy: 7, minDist: 1.7, margin: 0.8, maxH: 0.45, coastBand: { maxDist: 14 }, riverAffinity: 0.4, tag: 'south-port' }
    ]
  },

  // 13. 格什（20 點：西側霍爾格低谷與緩坡，避開雪脊）
  {
    nationId: 'gesh', pathIndex: 0, target: 20,
    specs: [
      { count: 14, mode: 'blob', cx: 686.5, cy: 99.1, sx: 6.5, sy: 5.5, minDist: 1.3, margin: 0.7, maxH: 0.62, riverAffinity: 0.4, tag: 'holg' },
      { count: 6,  mode: 'blob', cx: 696, cy: 114, sx: 8, sy: 6, minDist: 1.5, margin: 0.75, maxH: 0.62, riverAffinity: 0.4, tag: 'pass' }
    ]
  },

  // 14. 然安（20 點：南岸馬爾維港灣與島岸）
  {
    nationId: 'ranan', pathIndex: 0, target: 20,
    specs: [
      { count: 12, mode: 'blob', cx: 812.4, cy: 546.6, sx: 8, sy: 6, minDist: 1.4, margin: 0.7, maxH: 0.45, coastBand: { maxDist: 10 }, riverAffinity: 0.3, tag: 'malvi' },
      { count: 8,  mode: 'blob', cx: 845, cy: 526, sx: 11, sy: 8, minDist: 1.7, margin: 0.8, maxH: 0.45, coastBand: { maxDist: 10 }, riverAffinity: 0.3, tag: 'archipelago' }
    ]
  },

  // 15. 花加（5 點：沿花加南河下游與瓦萊恩）
  {
    nationId: 'huajia', pathIndex: 0, target: 5,
    specs: [
      { count: 5, mode: 'blob', cx: 800.0, cy: 472.0, sx: 5.2, sy: 5.2, minDist: 1.6, margin: 0.7, maxH: 0.45, riverAffinity: 0.90, tag: 'valen' }
    ]
  },

  // 16. 胡澎（3 點：緊貼維羅特低地）
  {
    nationId: 'hupeng', pathIndex: 0, target: 3,
    specs: [
      { count: 3, mode: 'blob', cx: 857.6, cy: 485.2, sx: 4.5, sy: 4.5, minDist: 1.8, margin: 0.7, maxH: 0.45, riverAffinity: 0.4, tag: 'virot' }
    ]
  }
];

// 依各國傷亡數據嚴格配平終局熄滅點數（總和精準等於 600）
function computeBalancedCasualtyDots(targetTotal = 600) {
  const rows = Object.entries(CASUALTY_BY_ID).map(([id, cas]) => {
    const exact = cas.total / 100000;
    const base = Math.floor(exact);
    return { id, exact, base, rem: exact - base, preWar: cas.preWar, dots: base };
  });

  let current = rows.reduce((s, r) => s + r.dots, 0);
  const diff = targetTotal - current;
  if (diff > 0) {
    rows.sort((a, b) => (b.rem - a.rem) || (a.preWar - b.preWar));
    for (let i = 0; i < diff; i++) {
      rows[i % rows.length].dots += 1;
    }
  } else if (diff < 0) {
    rows.sort((a, b) => (a.rem - b.rem) || (b.preWar - a.preWar));
    for (let i = 0; i < -diff; i++) {
      if (rows[i % rows.length].dots > 0) rows[i % rows.length].dots -= 1;
    }
  }

  const out = {};
  for (const r of rows) out[r.id] = r.dots;
  return out;
}

// 將 n 筆已依「空間危險度由高到低」排序的點分配到三個階段月份區間
function assignStagedMonths(selectedDots, stages, rng) {
  const total = selectedDots.length;
  if (total === 0) return;

  // 先算出每階段點數，保證總和等於 total
  const counts = [];
  let assigned = 0;
  for (let i = 0; i < stages.length; i++) {
    if (i === stages.length - 1) {
      counts.push(Math.max(0, total - assigned));
    } else {
      const c = Math.round(total * stages[i].share);
      const clamped = Math.min(c, total - assigned);
      counts.push(clamped);
      assigned += clamped;
    }
  }

  let cursor = 0;
  for (let s = 0; s < stages.length; s++) {
    const st = stages[s];
    const cnt = counts[s];
    for (let k = 0; k < cnt && cursor < total; k++, cursor++) {
      const u = cnt <= 1 ? 0.5 : k / (cnt - 1);
      const jitter = (rng() - 0.5) * Math.min(3.5, (st.max - st.min) * 0.22);
      const raw = st.min + (st.max - st.min) * u + jitter;
      selectedDots[cursor].deathMonth = Math.max(0.8, Math.min(71.8, raw));
    }
  }
}

// 計算單點到多個熱點的最小距離
function minDistToAnchors(dot, anchors) {
  let best = Infinity;
  for (let i = 0; i < anchors.length; i++) {
    const d = Math.hypot(dot.x - anchors[i][0], dot.y - anchors[i][1]);
    if (d < best) best = d;
  }
  return best;
}

// 依權重隨機無放回挑選 k 顆點
function weightedPick(dots, k, weightFn, rng) {
  const pool = dots.map((d) => ({ dot: d, key: Math.pow(Math.max(1e-6, rng()), 1 / Math.max(0.05, weightFn(d))) }));
  pool.sort((a, b) => b.key - a.key);
  return pool.slice(0, Math.min(k, dots.length)).map((item) => item.dot);
}

// 建立全圖 2,278 顆紫點並指派空間與階段連動的 600 顆 deathMonth
function buildPopDots() {
  const riverPoints = getAllRiverSamplePoints();
  const terrainSampler = createTerrainHeightSampler(
    NATION_POLYGONS,
    CITIES_DATA,
    PARSED_RAILWAYS,
    PARSED_RESOURCES,
    PARSED_BATTLES,
    riverPoints
  );
  const riverIndex = buildRiverSpatialIndex(riverPoints, 12);
  const env = { terrainSampler, riverIndex };

  const allDots = [];
  const dotsByNation = {};
  const dotsByPlate = {};

  for (const group of PLATE_SPECS) {
    const rng = mulberry32(hashSeed(`popdots-v7.6:${group.nationId}:${group.pathIndex}`));
    const shared = [];
    for (const spec of group.specs) {
      const generated = generateDotsForSpec(group.nationId, group.pathIndex, spec.count, spec, rng, shared, env);
      allDots.push(...generated);
    }
    if (!dotsByNation[group.nationId]) dotsByNation[group.nationId] = [];
    dotsByNation[group.nationId].push(...shared);
    dotsByPlate[`${group.nationId}:${group.pathIndex}`] = shared;
  }

  const deathTargets = computeBalancedCasualtyDots(600);

  // 為每個國家依戰史空間節奏分配熄滅月份 deathMonth ∈ [0.8, 71.8]
  // v2.2.1：六國全面改為兩步法（Step 1 weightedPick 抽誰死 -> Step 2 依戰線方向排何時死）
  for (const [nationId, targetDead] of Object.entries(deathTargets)) {
    const rng = mulberry32(hashSeed(`popdeaths-v2.2.1:${nationId}`));
    const nationDots = dotsByNation[nationId] || [];
    if (targetDead <= 0 || nationDots.length === 0) continue;

    if (nationId === 'empire') {
      // 東西陸戰損再平衡：東陸 empire:2 承擔 91 死（約 53.5%）、西海本土承擔 39 死（約 9.1%）
      const eastDots = dotsByPlate['empire:2'] || [];
      const eastDeadCount = Math.min(91, targetDead, eastDots.length);
      // Step 1：無放回加權抽樣決定終局死亡點
      const eastPicked = weightedPick(eastDots, eastDeadCount, (d) => {
        if (d.tag === 'kalmo') return 0.92;
        if (d.tag === 'rural') return 0.85;
        if (d.tag === 'dreva') return 1.56;
        return d.x > 440 ? 1.40 : 1.30;
      }, rng);
      // Step 2：僅對被抽中點依由東向西（西界 -> 德雷瓦 -> 卡爾莫）排序配月
      eastPicked.sort((a, b) => {
        const sa = (492 - a.x) + (rng() - 0.5) * 28;
        const sb = (492 - b.x) + (rng() - 0.5) * 28;
        return sa - sb;
      });
      assignStagedMonths(eastPicked, [
        { share: 0.22, min: 1.5, max: 24.0 },
        { share: 0.44, min: 24.0, max: 48.0 },
        { share: 0.34, min: 48.0, max: 71.2 }
      ], rng);

      // 西海本土承擔 39 死（偏好奧斯維倫／赫蘭德／莫爾加沿海）
      const westPool = nationDots.filter((d) => d.pathIndex !== 2);
      const westDeadCount = Math.min(targetDead - eastDeadCount, westPool.length);
      const westPicked = weightedPick(westPool, westDeadCount, (d) => {
        const anchorDist = minDistToAnchors(d, [[279.6, 476.9], [218.1, 501.7], [366, 249.9]]);
        return d.pathIndex === 0 ? 3.2 / (1 + anchorDist * 0.03) : 1.1 / (1 + anchorDist * 0.025);
      }, rng);
      assignStagedMonths(westPicked, [
        { share: 0.20, min: 3.0, max: 24.0 },
        { share: 0.46, min: 24.0, max: 48.0 },
        { share: 0.34, min: 48.0, max: 66.5 }
      ], rng);
      continue;
    }

    if (nationId === 'rilef') {
      // Step 1：加權抽樣（奧斯萊文西走廊 1.55、中東部黑土糧倉 1.0）
      const picked = weightedPick(nationDots, targetDead, (d) => (d.x < 610 ? 1.55 : 1.0), rng);
      // Step 2：僅對被抽中點依由西向東排序配月
      picked.sort((a, b) => {
        const sa = (a.x - 560) + (rng() - 0.5) * 24;
        const sb = (b.x - 560) + (rng() - 0.5) * 24;
        return sa - sb;
      });
      assignStagedMonths(picked, [
        { share: 0.35, min: 2.2, max: 24.0 },
        { share: 0.45, min: 24.0, max: 48.0 },
        { share: 0.20, min: 48.0, max: 71.5 }
      ], rng);
      continue;
    }

    if (nationId === 'hilotina') {
      // Step 1：加權抽樣（塞菲爾／阿爾維亞 1.45、南部河谷 1.10、東北翼與高地 1.05）
      const picked = weightedPick(nationDots, targetDead, (d) => {
        if (d.tag === 'sefir' || d.tag === 'alvia') return 1.45;
        if (d.tag === 'south-valley') return 1.10;
        return 1.05;
      }, rng);
      // Step 2：移除對南部的排除懲罰；北線偏藍線，塞菲爾與南部集中於綠線突破與清洗
      const hiloOrder = (d) => {
        let base = 50;
        if (d.tag === 'alvia') base = 18;
        else if (d.tag === 'ne-wing') base = 26;
        else if (d.tag === 'sefir') base = 44;
        else if (d.tag === 'highland') base = 54;
        else if (d.tag === 'south-valley') base = 62;
        return base + (rng() - 0.5) * 18;
      };
      picked.sort((a, b) => hiloOrder(a) - hiloOrder(b));
      assignStagedMonths(picked, [
        { share: 0.22, min: 12.0, max: 24.0 },
        { share: 0.53, min: 24.0, max: 48.0 },
        { share: 0.25, min: 48.0, max: 71.5 }
      ], rng);
      continue;
    }

    if (nationId === 'vitifania') {
      // Step 1：加權抽樣（索菲維亞與西走廊 1.42、東／南城鎮 1.0）
      const picked = weightedPick(nationDots, targetDead, (d) => (d.tag === 'town' ? 1.0 : 1.42), rng);
      // Step 2：依距黑泉／索菲維亞距離排序配月
      picked.sort((a, b) => {
        const da = minDistToAnchors(a, [[593.5, 348], [606, 340.1]]) + (rng() - 0.5) * 22;
        const db = minDistToAnchors(b, [[593.5, 348], [606, 340.1]]) + (rng() - 0.5) * 22;
        return da - db;
      });
      assignStagedMonths(picked, [
        { share: 0.14, min: 14.0, max: 24.0 },
        { share: 0.48, min: 24.0, max: 48.0 },
        { share: 0.38, min: 48.0, max: 71.5 }
      ], rng);
      continue;
    }

    if (nationId === 'lianggusi') {
      // 本土未淪陷：依前線西界／雙子星軍工區權重，嚴格按藍 20%／綠 50%／黃 30%
      const picked = weightedPick(nationDots, targetDead, (d) => {
        const dFront = Math.hypot(d.x - 505, d.y - 346);
        const dTwin = Math.hypot(d.x - 560, d.y - 300);
        return 1.6 / (1 + dFront * 0.025) + 1.4 / (1 + dTwin * 0.04);
      }, rng);
      assignStagedMonths(picked, [
        { share: 0.20, min: 1.2, max: 24.0 },
        { share: 0.50, min: 24.0, max: 48.0 },
        { share: 0.30, min: 48.0, max: 71.0 }
      ], rng);
      continue;
    }

    if (nationId === 'russ') {
      // 兩階段分流：前期邊境交戰 (t < 54, 6點=28.6%) + 第 5 年割讓後維亞特大凍餒 (t >= 54, 15點=71.4%)
      const earlyCount = Math.min(6, targetDead);
      const earlyPicked = weightedPick(nationDots, earlyCount, (d) => (d.tag === 'west-russ' ? 3.2 : 0.5), rng);
      earlyPicked.sort((a, b) => {
        const da = Math.hypot(a.x - 700, a.y - 220) + (rng() - 0.5) * 18;
        const db = Math.hypot(b.x - 700, b.y - 220) + (rng() - 0.5) * 18;
        return da - db;
      });
      assignStagedMonths(earlyPicked, [
        { share: 0.33, min: 12.0, max: 24.0 },
        { share: 0.67, min: 24.5, max: 53.2 }
      ], rng);

      const earlySet = new Set(earlyPicked);
      const remainingPool = nationDots.filter((d) => !earlySet.has(d));
      const lateCount = Math.min(targetDead - earlyPicked.length, remainingPool.length);
      const latePicked = weightedPick(remainingPool, lateCount, (d) => (d.tag === 'vyat' ? 2.8 : 0.5), rng);
      latePicked.sort((a, b) => {
        const da = Math.hypot(a.x - 780.6, a.y - 154) + (rng() - 0.5) * 18;
        const db = Math.hypot(b.x - 780.6, b.y - 154) + (rng() - 0.5) * 18;
        return da - db;
      });
      assignStagedMonths(latePicked, [
        { share: 1.0, min: 54.4, max: 70.8 }
      ], rng);
      continue;
    }

    if (nationId === 'shangwangtuo') {
      // Step 1：加權抽樣（塞萬周邊 1.18、南部港市 1.0）
      const picked = weightedPick(nationDots, targetDead, (d) => (d.tag === 'sewan' ? 1.18 : 1.0), rng);
      // Step 2：依距塞萬距離排序配月
      picked.sort((a, b) => {
        const da = Math.hypot(a.x - 648.8, a.y - 426.4) + (rng() - 0.5) * 18;
        const db = Math.hypot(b.x - 648.8, b.y - 426.4) + (rng() - 0.5) * 18;
        return da - db;
      });
      assignStagedMonths(picked, [
        { share: 0.06, min: 12.0, max: 24.0 },
        { share: 0.24, min: 24.0, max: 48.0 },
        { share: 0.70, min: 51.0, max: 69.0 }
      ], rng);
      continue;
    }

    if (nationId === 'huajia' || nationId === 'hupeng') {
      // 集中於第 5 年飛行旅突擊與斷糧期
      const picked = weightedPick(nationDots, targetDead, () => 1, rng);
      assignStagedMonths(picked, [
        { share: 1.0, min: 52.0, max: 60.5 }
      ], rng);
      continue;
    }

    if (nationId === 'federation') {
      // 1 點於第 1 年北洋海戰，1 點於第 4 年接納難民瘟疫
      const picked = weightedPick(nationDots, targetDead, (d) => {
        return d.tag === 'se-strait' ? 2.5 : d.tag === 'verendan' ? 1.8 : 0.8;
      }, rng);
      if (picked[0]) picked[0].deathMonth = 4.5;
      if (picked[1]) picked[1].deathMonth = 43.5;
      continue;
    }

    // 其餘邦聯成員（安薩思、南班時、烏利克地、格什、農帕、然安）
    const anchorMap = {
      ansas: [[712.7, 311.8], [678, 340]],
      nanbanshi: [[734.3, 273.1], [705, 270]],
      ulikedi: [[818.2, 375.4], [785, 340]],
      gesh: [[686.5, 99.1]],
      nongpa: [[816.1, 402.3]],
      ranan: [[812.4, 546.6]]
    };
    const anchors = anchorMap[nationId] || [[nationDots[0].x, nationDots[0].y]];
    const picked = weightedPick(nationDots, targetDead, (d) => {
      return 2.0 / (1 + minDistToAnchors(d, anchors) * 0.03);
    }, rng);
    const stages = (nationId === 'nongpa' || nationId === 'ranan')
      ? [
          { share: 0.20, min: 3.0, max: 24.0 },
          { share: 0.50, min: 24.0, max: 48.0 },
          { share: 0.30, min: 48.0, max: 71.0 }
        ]
      : [
          { share: 0.15, min: 4.0, max: 24.0 },
          { share: 0.50, min: 24.0, max: 48.0 },
          { share: 0.35, min: 48.0, max: 71.2 }
        ];
    assignStagedMonths(picked, stages, rng);
  }

  return allDots;
}

export const POP_DOTS = buildPopDots();

// 預計算排序後的死亡月份陣列以供 O(log N) 即時查詢
const SORTED_DEATH_MONTHS = POP_DOTS
  .map((d) => d.deathMonth)
  .filter((m) => Number.isFinite(m))
  .sort((a, b) => a - b);

export const POP_DOT_STATS = (() => {
  const byNation = {};
  let offLandCount = 0;
  for (const d of POP_DOTS) {
    if (!byNation[d.nationId]) byNation[d.nationId] = { preWar: 0, dead: 0 };
    byNation[d.nationId].preWar += 1;
    if (Number.isFinite(d.deathMonth)) byNation[d.nationId].dead += 1;
    const poly = NATION_POLYGONS[d.nationId]?.[d.pathIndex];
    if (!poly || !isPointInPolygon({ x: d.x, y: d.y }, poly)) offLandCount += 1;
  }
  return {
    totalDots: POP_DOTS.length,
    totalFinalDead: SORTED_DEATH_MONTHS.length,
    offLandCount,
    byNation
  };
})();

/**
 * 查詢第 month 月之存活與已熄滅紫點數量（嚴格守恆：alive + dead === 2278）
 */
export function getPopDotCountsAtMonth(month) {
  const total = POP_DOTS.length;
  if (month <= 0) return { alive: total, dead: 0, total };
  if (month >= 72) return { alive: total - SORTED_DEATH_MONTHS.length, dead: SORTED_DEATH_MONTHS.length, total };

  // 二分搜尋找出 deathMonth <= month 的個數
  let lo = 0;
  let hi = SORTED_DEATH_MONTHS.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (SORTED_DEATH_MONTHS[mid] <= month) lo = mid + 1;
    else hi = mid;
  }
  return {
    alive: total - lo,
    dead: lo,
    total
  };
}
