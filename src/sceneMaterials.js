// 場景預快取色票常量、鏡頭基準姿態與共用幾何／Shader 輔助函式（自 scene.js 抽出，零行為變更）
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  QuadraticBezierCurve3,
  ShaderMaterial,
  Vector3
} from '../vendor/three.module.js';
import { COUNTRIES_GEO } from '../data/mapGeo.js';
import { MAP_SCALE, svgToWorld } from './geo.js';
import {
  PHASE_META,
  FACTION_META,
  ETHNIC_GROUPS,
  RESOURCE_TYPE_META
} from './state.js';

export function mixHexColor(baseColor, hexStr, factor) {
  const c = new Color(hexStr);
  return baseColor.clone().lerp(c, factor);
}

// 預快取顏色常量，避免在 setMonth / animateScene 迴圈中重複分配
export const BASE_SLATE = new Color('#131b2c');
export const OCCUPIED_CRIMSON = new Color('#6b1a22');
export const OCCUPIED_EDGE = new Color('#ef4444');
export const CONTESTED_MIX = new Color('#8c2f25');
export const CONTESTED_EDGE_ORANGE = new Color('#f97316');
export const RAIDED_AMBER = new Color('#a1421b');
export const RAIDED_EDGE_AMBER = new Color('#f59e0b');
export const CEDED_BROWN = new Color('#7c2d12');
export const CEDED_EDGE = new Color('#f59e0b');
export const SIDE_METAL = new Color('#1e2a3f');
export const CORE_COLOR = new Color('#7c1d24');
export const CORE_EDGE = new Color('#f87171');
export const WHITE = new Color('#ffffff');
export const CAP_DEFAULT_COLOR = new Color('#cbd5e1');
export const FALLBACK_CITY_COLOR = new Color('#cbd5e1');
export const EDGE_NEUTRAL_MIX = new Color('#94a3b8');

export const NATION_COLOR_CACHE = new Map();
for (const [id, geo] of Object.entries(COUNTRIES_GEO)) {
  NATION_COLOR_CACHE.set(id, new Color(geo.color));
}

// v2.0 多模式濾鏡預快取色票（零熱迴圈 Color 分配）
export const FACTION_COLOR_CACHE = new Map();
for (const [fid, meta] of Object.entries(FACTION_META)) {
  FACTION_COLOR_CACHE.set(fid, {
    top: mixHexColor(BASE_SLATE, meta.color, 0.56),
    edge: new Color(meta.edge)
  });
}

export const ETHNIC_COLOR_CACHE = new Map();
for (const [eid, meta] of Object.entries(ETHNIC_GROUPS)) {
  ETHNIC_COLOR_CACHE.set(eid, {
    top: mixHexColor(BASE_SLATE, meta.color, 0.62),
    edge: new Color(meta.edge)
  });
}

// 傷亡熱力漸層節點色：冷藍灰 (0%) -> 琥珀橘 (15%) -> 血紅 (35%) -> 焦暗紅 (55%+)
const HEAT_C0 = new Color('#334155');
const HEAT_C1 = new Color('#d97706');
const HEAT_C2 = new Color('#dc2626');
const HEAT_C3 = new Color('#5c1015');
const HEAT_E0 = new Color('#64748b');
const HEAT_E1 = new Color('#f59e0b');
const HEAT_E2 = new Color('#ef4444');
const HEAT_E3 = new Color('#fca5a5');

export function applyCasualtyHeatColor(pct, outTop, outEdge) {
  const clamped = Math.max(0, Math.min(55, pct));
  if (clamped <= 15) {
    const f = clamped / 15;
    outTop.lerpColors(HEAT_C0, HEAT_C1, f);
    outEdge.lerpColors(HEAT_E0, HEAT_E1, f);
  } else if (clamped <= 35) {
    const f = (clamped - 15) / 20;
    outTop.lerpColors(HEAT_C1, HEAT_C2, f);
    outEdge.lerpColors(HEAT_E1, HEAT_E2, f);
  } else {
    const f = (clamped - 35) / 20;
    outTop.lerpColors(HEAT_C2, HEAT_C3, f);
    outEdge.lerpColors(HEAT_E2, HEAT_E3, f);
  }
}

export const RESOURCE_COLOR_CACHE = new Map();
for (const [rid, meta] of Object.entries(RESOURCE_TYPE_META)) {
  RESOURCE_COLOR_CACHE.set(rid, new Color(meta.color));
}
export const RESOURCE_ALERT_RED = new Color('#ef4444');
export const DEMON_RING_COLOR = 0xc084fc;
export const DEMON_ANCHOR_COLOR = new Color('#a855f7');
export const DEMON_BASE_COLOR = new Color('#2e1065');
export const PHASE_COLOR_CACHE = new Map([
  ['blue', new Color(PHASE_META.blue.hex)],
  ['green', new Color(PHASE_META.green.hex)],
  ['yellow', new Color(PHASE_META.yellow.hex)]
]);

// v2.1 戰略鐵路與參謀部測距儀預快取色票（零熱迴圈 Color 分配）
export const RAIL_BED_NORMAL = new Color('#0f172a');
export const RAIL_BED_DISRUPT = new Color('#450a0a');
export const RAIL_DASH_REPUBLIC = new Color('#fde68a');
export const RAIL_DASH_IMPERIAL = new Color('#e2e8f0');
export const RAIL_DASH_PLATEAU = new Color('#5eead4');
export const RAIL_DASH_DISRUPT = new Color('#ef4444');
export const MEASURE_LINE_HEX = 0x38bdf8;
export const MEASURE_SNAP_HEX = 0xfacc15;
export const MEASURE_FREE_COLOR = new Color('#38bdf8');
export const MEASURE_SNAP_COLOR = new Color('#facc15');
export const MAX_MEASURE_POINTS = 64;

// v3.5 總署長模式戰術圓環與軍團預快取色票
export const GAME_COLOR_REACHABLE = new Color('#38bdf8');
export const GAME_COLOR_PLANNED = new Color('#facc15');
export const GAME_COLOR_CONTROLLED = new Color('#dc2626');
export const GAME_COLOR_ALERT = new Color('#f97316');
export const GAME_COLOR_SHAKEN = new Color('#fb4d1e');
export const GAME_COLOR_LOCKED = new Color('#475569');
export const GAME_COLOR_ENEMY_ACTIVE = new Color('#f43f5e');
export const GAME_COLOR_ENEMY_COUNTERED = new Color('#64748b');
export const GAME_COLOR_GOLD = new Color('#fde047');
export const GAME_COLOR_AIRBORNE_RANGE = 0x38bdf8;
export const GAME_AIRBORNE_RANGE_WORLD = (600 / (2100 / 280.5244)) * MAP_SCALE; // 600 km
export const GAME_FLASH_DURATION = 2.6;

// v4.5 《東大陸輕戰棋》預快取色票（零熱迴圈 Color 分配）
export const WG_COL_REPUBLIC = new Color('#ef4444');
export const WG_COL_REPUBLIC_TOP = new Color('#6e1920');
export const WG_COL_REPUBLIC_TRIM = new Color('#fde047');
export const WG_COL_REPUBLIC_BORDER = new Color('#ff4d4f');
export const WG_COL_COALITION = new Color('#6366f1');
export const WG_COL_COALITION_TOP = new Color('#1e2450');
export const WG_COL_COALITION_TRIM = new Color('#38bdf8');
export const WG_COL_COALITION_BORDER = new Color('#818cf8');
export const WG_COL_NEUTRAL = new Color('#64748b');
export const WG_COL_MOVE = new Color('#38bdf8');
export const WG_COL_ATTACK = new Color('#f97316');
export const WG_COL_SABOTAGE = new Color('#facc15');
export const WG_COL_BOMBARD = new Color('#06b6d4');
export const WG_COL_RECRUIT = new Color('#22c55e');
export const WG_COL_POWER = new Color('#e879f9');
export const WG_COL_SUPPLY_REP = new Color('#ff7a33');
export const WG_COL_SUPPLY_COA = new Color('#38bdf8');
export const WG_COL_UNSUPPLIED = new Color('#fb923c');
export const WG_COL_SELECTED = new Color('#fde047');
export const WG_COL_COMMANDER = new Color('#facc15');
export const WG_COL_ENGINEER = new Color('#22d3ee');
export const WG_COL_FOG = new Color('#334155');

export const DEFAULT_CAMERA_POS = new Vector3(6, 64, 60);
export const DEFAULT_TARGET = new Vector3(6, 0, 2);
// 確保位於目標南側且極角 atan2(2.5, 96) ≈ 0.026 > minPolarAngle (0.02)，維持正北朝上
export const TOPDOWN_CAMERA_POS = new Vector3(4, 96, 3.5);
export const TOPDOWN_TARGET = new Vector3(4, 0, 1);

/**
 * 將已旋轉貼齊 X-Z 平面的 ExtrudeGeometry 正規化至 y ∈ [0, 1]
 */
export function normalizeGeometryHeight(geometry) {
  geometry.rotateX(-Math.PI / 2);
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox;
  const h = Math.max(bb.max.y - bb.min.y, 1e-5);
  geometry.translate(0, -bb.min.y, 0);
  geometry.scale(1, 1 / h, 1);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}

// 需要以離屏 Canvas 動態局部佔領遮罩染色的板塊清單（戰線外維持原國本色）
export const PARTIAL_OVERLAY_KEYS = new Set([
  'empire:2',
  'rilef:0',
  'hilotina:0',
  'vitifania:0',
  'russ:0',
  'shangwangtuo:0',
  'huajia:0',
  'hupeng:0'
]);

/**
 * 將 SVG 多邊形點陣列繪入 2D Canvas Path
 */
export function traceSvgPolygon(ctx, pts) {
  if (!pts || pts.length < 3) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();
}

/**
 * 建立預配置頂點與可動態裁切索引的扁平光帶（Ribbon）幾何
 */
export function createRibbonGeometry(sampleCount) {
  const positions = new Float32Array(sampleCount * 2 * 3);
  const indices = new Uint16Array((sampleCount - 1) * 6);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setIndex(new BufferAttribute(indices, 1));
  return geo;
}

/**
 * 原地更新扁平光帶頂點並依陸地旗標強制裁切（落海段退化為零面積三角形）
 */
export function updateClippedRibbon(geo, pts, onLandFlags, sampleCount, halfWidth, yHeight, ySampler = null) {
  const posArr = geo.attributes.position.array;
  const idxArr = geo.index.array;
  const count = Math.min(pts.length, sampleCount);

  for (let i = 0; i < count; i++) {
    const pCurr = svgToWorld(pts[i].x, pts[i].y);
    const pPrev = i > 0 ? svgToWorld(pts[i - 1].x, pts[i - 1].y) : pCurr;
    const pNext = i < count - 1 ? svgToWorld(pts[i + 1].x, pts[i + 1].y) : pCurr;

    let tx = pNext.x - pPrev.x;
    let tz = pNext.z - pPrev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;

    const nx = -tz;
    const nz = tx;
    const py = ySampler ? ySampler(pts[i]) : yHeight;

    const baseIdx = i * 6;
    posArr[baseIdx] = pCurr.x + nx * halfWidth;
    posArr[baseIdx + 1] = py;
    posArr[baseIdx + 2] = pCurr.z + nz * halfWidth;

    posArr[baseIdx + 3] = pCurr.x - nx * halfWidth;
    posArr[baseIdx + 4] = py;
    posArr[baseIdx + 5] = pCurr.z - nz * halfWidth;
  }

  for (let i = 0; i < sampleCount - 1; i++) {
    const o = i * 6;
    if (i < count - 1 && onLandFlags[i] && onLandFlags[i + 1]) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      idxArr[o] = a;
      idxArr[o + 1] = c;
      idxArr[o + 2] = b;
      idxArr[o + 3] = b;
      idxArr[o + 4] = c;
      idxArr[o + 5] = d;
    } else {
      idxArr[o] = 0;
      idxArr[o + 1] = 0;
      idxArr[o + 2] = 0;
      idxArr[o + 3] = 0;
      idxArr[o + 4] = 0;
      idxArr[o + 5] = 0;
    }
  }

  geo.attributes.position.needsUpdate = true;
  geo.index.needsUpdate = true;
}

/**
 * 建立戰役垂直漸層發光光柱 ShaderMaterial
 */
export function createBeamMaterial(colorHex) {
  return new ShaderMaterial({
    uniforms: {
      uColor: { value: new Color(colorHex) },
      uOpacity: { value: 0.0 },
      uTime: { value: 0.0 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float fade = pow(1.0 - vUv.y, 1.65);
        float bottomBoost = smoothstep(0.0, 0.12, vUv.y);
        float scan = 0.82 + 0.18 * sin(vUv.y * 18.0 - uTime * 3.8);
        float alpha = uOpacity * fade * (0.45 + 0.55 * bottomBoost) * scan;
        gl_FragColor = vec4(uColor * (1.25 + 0.4 * (1.0 - vUv.y)), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide
  });
}

/**
 * 建立二次貝茲懸浮弧線（起訖點為 SVG 座標 {x, y}）
 */
export function createArcCurve(fromSvg, toSvg, bend, baseY, arcHeight) {
  const a = svgToWorld(fromSvg.x, fromSvg.y);
  const b = svgToWorld(toSvg.x, toSvg.y);
  const mx = (a.x + b.x) * 0.5;
  const mz = (a.z + b.z) * 0.5;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.max(Math.hypot(dx, dz), 0.001);
  const nx = -dz / len;
  const nz = dx / len;
  const offset = (bend || 0) * MAP_SCALE;

  const p0 = new Vector3(a.x, baseY, a.z);
  const p1 = new Vector3(mx + nx * offset, baseY + arcHeight, mz + nz * offset);
  const p2 = new Vector3(b.x, baseY, b.z);
  return new QuadraticBezierCurve3(p0, p1, p2);
}
