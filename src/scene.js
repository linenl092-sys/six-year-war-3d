// Three.js 2.5D 軍事指揮室沙盤場景引擎（v1.1：具名匯入啟用 Tree-shaking）
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  FogExp2,
  Group,
  HemisphereLight,
  Line,
  LineBasicMaterial,
  LineDashedMaterial,
  LineLoop,
  LineSegments,
  LinearFilter,
  MOUSE,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  QuadraticBezierCurve3,
  Raycaster,
  RingGeometry,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TOUCH,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer
} from '../vendor/three.module.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import {
  COUNTRIES_GEO,
  CITIES_DATA,
  OCCUPATION_RULES,
  DYNAMIC_ARROWS
} from '../data/mapGeo.js';
import {
  MAP_WIDTH,
  MAP_HEIGHT,
  MAP_SCALE,
  svgToWorld,
  svgToShape,
  interpolateFrontline
} from './geo.js';
import {
  PHASE_META,
  FACTION_META,
  ETHNIC_GROUPS,
  DEMON_ZONES,
  RESOURCE_TYPE_META,
  PARSED_RESOURCES,
  PARSED_MINOR_BATTLES,
  PARSED_RAILWAYS,
  PARSED_RAIL_DISRUPTIONS,
  NATION_POLYGONS,
  NATION_DENSITY,
  CASUALTY_BY_ID,
  PARSED_BATTLES,
  CITY_PLATE_INDEX,
  FRONTLINE_SAMPLE_COUNT,
  PREPARED_FRONTLINES,
  isPointOnEastLand,
  MAX_PREWAR_POP,
  MAX_TOTAL_DEAD,
  MAX_DENSITY,
  getPhaseForMonth,
  getCityOwnerAtMonth,
  getCityLastEventAtMonth,
  getPlateStatusAtMonth,
  getCumulativeCasualtyRatio,
  getNationFactionAtMonth,
  getNationEthnicGroup,
  getNationEffectiveLossPct,
  getResourceStatusAtMonth,
  getMinorBattleStateAtMonth,
  isDisruptionActiveAtMonth,
  getActiveDisruptionsForSegment,
  resolveMeasurePoint,
  computeDistanceKm,
  computeBearing
} from './state.js';
import { POP_DOTS } from './popDots.js';
import { findContainingPlateKey } from './state.js';
import { getActiveTroopLabelsAtMonth } from './troopStrength.js';
import { buildTerrainReliefClusters, getTerrainPlateBonus } from './terrainRelief.js';
import { createWaterShaderLayer } from './waterShader.js';
import { createBiomeTextures } from './biomeTexture.js';
import { createRiversLayer, getAllRiverSamplePoints, getBuiltRiverPaths } from './rivers.js';

// 預快取顏色常量，避免在 setMonth / animateScene 迴圈中重複分配
const BASE_SLATE = new Color('#131b2c');
const OCCUPIED_CRIMSON = new Color('#6b1a22');
const OCCUPIED_EDGE = new Color('#ef4444');
const CONTESTED_MIX = new Color('#8c2f25');
const CONTESTED_EDGE_ORANGE = new Color('#f97316');
const RAIDED_AMBER = new Color('#a1421b');
const RAIDED_EDGE_AMBER = new Color('#f59e0b');
const CEDED_BROWN = new Color('#7c2d12');
const CEDED_EDGE = new Color('#f59e0b');
const SIDE_METAL = new Color('#1e2a3f');
const CORE_COLOR = new Color('#7c1d24');
const CORE_EDGE = new Color('#f87171');
const WHITE = new Color('#ffffff');
const CAP_DEFAULT_COLOR = new Color('#cbd5e1');
const FALLBACK_CITY_COLOR = new Color('#cbd5e1');
const EDGE_NEUTRAL_MIX = new Color('#94a3b8');

const NATION_COLOR_CACHE = new Map();
for (const [id, geo] of Object.entries(COUNTRIES_GEO)) {
  NATION_COLOR_CACHE.set(id, new Color(geo.color));
}

// v2.0 多模式濾鏡預快取色票（零熱迴圈 Color 分配）
const FACTION_COLOR_CACHE = new Map();
for (const [fid, meta] of Object.entries(FACTION_META)) {
  FACTION_COLOR_CACHE.set(fid, {
    top: mixHexColor(BASE_SLATE, meta.color, 0.56),
    edge: new Color(meta.edge)
  });
}

const ETHNIC_COLOR_CACHE = new Map();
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

function applyCasualtyHeatColor(pct, outTop, outEdge) {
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

const RESOURCE_COLOR_CACHE = new Map();
for (const [rid, meta] of Object.entries(RESOURCE_TYPE_META)) {
  RESOURCE_COLOR_CACHE.set(rid, new Color(meta.color));
}
const RESOURCE_ALERT_RED = new Color('#ef4444');
const DEMON_RING_COLOR = 0xc084fc;
const DEMON_ANCHOR_COLOR = new Color('#a855f7');
const DEMON_BASE_COLOR = new Color('#2e1065');
const PHASE_COLOR_CACHE = new Map([
  ['blue', new Color(PHASE_META.blue.hex)],
  ['green', new Color(PHASE_META.green.hex)],
  ['yellow', new Color(PHASE_META.yellow.hex)]
]);

// v2.1 戰略鐵路與參謀部測距儀預快取色票（零熱迴圈 Color 分配）
const RAIL_BED_NORMAL = new Color('#0f172a');
const RAIL_BED_DISRUPT = new Color('#450a0a');
const RAIL_DASH_REPUBLIC = new Color('#fde68a');
const RAIL_DASH_IMPERIAL = new Color('#e2e8f0');
const RAIL_DASH_PLATEAU = new Color('#5eead4');
const RAIL_DASH_DISRUPT = new Color('#ef4444');
const MEASURE_LINE_HEX = 0x38bdf8;
const MEASURE_SNAP_HEX = 0xfacc15;
const MEASURE_FREE_COLOR = new Color('#38bdf8');
const MEASURE_SNAP_COLOR = new Color('#facc15');
const MAX_MEASURE_POINTS = 64;

// v3.5 總署長模式戰術圓環與軍團預快取色票
const GAME_COLOR_REACHABLE = new Color('#38bdf8');
const GAME_COLOR_PLANNED = new Color('#facc15');
const GAME_COLOR_CONTROLLED = new Color('#dc2626');
const GAME_COLOR_ALERT = new Color('#f97316');
const GAME_COLOR_SHAKEN = new Color('#fb4d1e');
const GAME_COLOR_LOCKED = new Color('#475569');
const GAME_COLOR_ENEMY_ACTIVE = new Color('#f43f5e');
const GAME_COLOR_ENEMY_COUNTERED = new Color('#64748b');
const GAME_COLOR_GOLD = new Color('#fde047');
const GAME_COLOR_AIRBORNE_RANGE = 0x38bdf8;
const GAME_AIRBORNE_RANGE_WORLD = (600 / (2100 / 280.5244)) * MAP_SCALE; // 600 km
const GAME_FLASH_DURATION = 2.6;

// v4.5 《東大陸輕戰棋》預快取色票（零熱迴圈 Color 分配）
const WG_COL_REPUBLIC = new Color('#ef4444');
const WG_COL_REPUBLIC_TOP = new Color('#6e1920');
const WG_COL_REPUBLIC_TRIM = new Color('#fde047');
const WG_COL_REPUBLIC_BORDER = new Color('#ff4d4f');
const WG_COL_COALITION = new Color('#6366f1');
const WG_COL_COALITION_TOP = new Color('#1e2450');
const WG_COL_COALITION_TRIM = new Color('#38bdf8');
const WG_COL_COALITION_BORDER = new Color('#818cf8');
const WG_COL_NEUTRAL = new Color('#64748b');
const WG_COL_MOVE = new Color('#38bdf8');
const WG_COL_ATTACK = new Color('#f97316');
const WG_COL_SABOTAGE = new Color('#facc15');
const WG_COL_BOMBARD = new Color('#06b6d4');
const WG_COL_RECRUIT = new Color('#22c55e');
const WG_COL_POWER = new Color('#e879f9');
const WG_COL_SUPPLY_REP = new Color('#ff7a33');
const WG_COL_SUPPLY_COA = new Color('#38bdf8');
const WG_COL_UNSUPPLIED = new Color('#fb923c');
const WG_COL_SELECTED = new Color('#fde047');
const WG_COL_COMMANDER = new Color('#facc15');
const WG_COL_ENGINEER = new Color('#22d3ee');
const WG_COL_FOG = new Color('#334155');

const DEFAULT_CAMERA_POS = new Vector3(6, 64, 60);
const DEFAULT_TARGET = new Vector3(6, 0, 2);
// 確保位於目標南側且極角 atan2(2.5, 96) ≈ 0.026 > minPolarAngle (0.02)，維持正北朝上
const TOPDOWN_CAMERA_POS = new Vector3(4, 96, 3.5);
const TOPDOWN_TARGET = new Vector3(4, 0, 1);

function mixHexColor(baseColor, hexStr, factor) {
  const c = new Color(hexStr);
  return baseColor.clone().lerp(c, factor);
}

/**
 * 將已旋轉貼齊 X-Z 平面的 ExtrudeGeometry 正規化至 y ∈ [0, 1]
 */
function normalizeGeometryHeight(geometry) {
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
const PARTIAL_OVERLAY_KEYS = new Set([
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
function traceSvgPolygon(ctx, pts) {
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
function createRibbonGeometry(sampleCount) {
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
function updateClippedRibbon(geo, pts, onLandFlags, sampleCount, halfWidth, yHeight, ySampler = null) {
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
function createBeamMaterial(colorHex) {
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
function createArcCurve(fromSvg, toSvg, bend, baseY, arcHeight) {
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

export class WarSandtableScene {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    this.month = 0;
    this.mapMode = 'political'; // 'political' | 'factions' | 'ethnic' | 'casualty'
    this.layers = {
      territories: true,
      terrain: true,
      water: true,
      rivers: true,
      arrows: true,
      cities: true,
      battles: true,
      resources: true,
      minorBattles: true,
      railways: true,
      bars: false,
      popDots: false,
      labels: true,
      troops: true
    };
    this.showPopEmbers = true;
    this._popDotsHeightsDirty = true;
    this.barMode = 'population'; // 'population' | 'casualties' | 'density'
    this.measureMode = false;
    this.measurePoints = [];
    this.measureHoverPt = null;

    this.hovered = null;
    this.selected = null;

    this.plates = [];
    this.platesByKey = new Map();
    this.platesByNation = new Map();
    this.cityMarkers = [];
    this.battleMarkers = [];
    this.arrowItems = [];
    this.barItems = [];
    this.frontlineItems = [];
    this.specialRings = [];
    this.demonZoneMarkers = [];
    this.resourceMarkers = [];
    this.minorBattleMarkers = [];
    this.railwaySegments = [];
    this.railDisruptionMarkers = [];
    this.measureNodeMarkers = [];

    // v3.5 總署長模式 3D 棋子、敵軍意圖預告與破襲紅叉覆蓋層
    this.gameMode = false;
    this.gameView = null;
    this.gameTheaterNodes = [];
    this.gameTheaterNodeById = new Map();
    this.gameUnitNodes = [];
    this.gameUnitNodeById = new Map();
    this.gameUnitAnims = new Map();
    this.gameHomeNodes = [];
    this.gameArcItems = [];
    this.gameEnemyIntentItems = [];
    this.gameSabotageItems = [];
    this.gameFlashItems = [];
    this.gameCombatBurstId = -1;
    this.gameCombatBurstStart = -999;
    this.gameSelectRing = null;
    this.gameRangeRing = null;
    this._gameSharedGeos = null;

    // v4.5 《東大陸輕戰棋》獨立 3D 覆蓋層
    this.wargameMode = false;
    this.wargameView = null;
    this.wgCityNodes = [];
    this.wgCityNodeById = new Map();
    this.wgEdgeItems = [];
    this.wgSupplyBeads = [];
    this.wgUnitNodes = new Map();
    this.wgUnitAnims = new Map();
    this.wgFlashItems = [];
    this.wgSalvoItems = [];
    this.wgShake = null;
    this._shakeOffset = new Vector3();
    this.wgHoverArcItem = null;
    this.wgSelectRing = null;
    this.wgAirRangeRing = null;
    this._wgSharedGeos = null;
    this._wgEdgeKey = '';

    this.cameraAnim = null;
    this.tourDrift = null;
    this.waterLayer = null;
    this.biomeTextures = null;
    this.riversLayer = null;
    this.riversGroup = null;
    this.terrainRelief = null;
    this.terrainGroup = null;
    this.isOrbitDragging = false;
    this.pointerDownPos = null;
    this.pointerDownMoved = false;
    this.rightDownPos = null;
    this.rightDownMoved = false;
    this.activePointers = new Set();
    this.wasMultiTouch = false;
    this.raycaster = new Raycaster();
    this.pointerNdc = new Vector2(-10, -10);
    // 預配暫存向量，避免每幀分配
    this._projVec = new Vector3();
    this._arrowPt = new Vector3();
    this._arrowTan = new Vector3();
    this._activeTroopLabels = [];
    this._troopProjAnchor = new Vector3();
    this._troopProjFrom = new Vector3();
    this._troopProjTo = new Vector3();
    this._lastOccMonth = -999;

    // 使用 performance.now() 取代已棄用的 THREE.Clock
    this.lastFrameTime = performance.now();
    this.elapsed = 0;
    this.rafId = 0;
    this.disposed = false;

    this.initRenderer();
    this.initLights();
    this.initBoardAndGrid();
    this.initWaterShader();
    this.initOccupationOverlay();
    this.initTerritories();
    this.initTerrainRelief();
    this.initRivers();
    this.initFrontlines();
    this.initRailways();
    this.initDemonZones();
    this.initCities();
    this.initResources();
    this.initBattles();
    this.initMinorBattles();
    this.initArrows();
    this.initBars();
    this.initPopDots();
    this.initMeasureTool();
    this.initControls();
    this.bindEvents();

    this.setMonth(0);
    this.startLoop();
  }

  initRenderer() {
    this.scene = new Scene();
    this.scene.background = new Color('#060a12');
    this.scene.fog = new FogExp2(0x060a12, 0.0038);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const initPose = this.getResponsiveDefaultPose(w, h);

    this.camera = new PerspectiveCamera(initPose.fov, w / h, 0.5, 480);
    this.camera.position.copy(initPose.pos);

    this.renderer = new WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';

    this.container.appendChild(this.renderer.domElement);

    this.boardGroup = new Group();
    this.territoryGroup = new Group();
    this.terrainGroup = new Group();
    this.riversGroup = new Group();
    this.frontlineGroup = new Group();
    this.railwaysGroup = new Group();
    this.demonZonesGroup = new Group();
    this.citiesGroup = new Group();
    this.resourcesGroup = new Group();
    this.battlesGroup = new Group();
    this.minorBattlesGroup = new Group();
    this.arrowsGroup = new Group();
    this.barsGroup = new Group();
    this.popDotsGroup = new Group();
    this.measureGroup = new Group();
    this.gameGroup = new Group();
    this.gameNodesGroup = new Group();
    this.gameHomeNodesGroup = new Group();
    this.gameRangeRingGroup = new Group();
    this.gameUnitsGroup = new Group();
    this.gameEnemyIntentsGroup = new Group();
    this.gameSabotageGroup = new Group();
    this.gameArcsGroup = new Group();
    this.gameFlashesGroup = new Group();
    this.gameGroup.add(this.gameNodesGroup);
    this.gameGroup.add(this.gameHomeNodesGroup);
    this.gameGroup.add(this.gameRangeRingGroup);
    this.gameGroup.add(this.gameUnitsGroup);
    this.gameGroup.add(this.gameEnemyIntentsGroup);
    this.gameGroup.add(this.gameSabotageGroup);
    this.gameGroup.add(this.gameArcsGroup);
    this.gameGroup.add(this.gameFlashesGroup);

    this.wargameGroup = new Group();
    this.wgEdgesGroup = new Group();
    this.wgCityNodesGroup = new Group();
    this.wgUnitsGroup = new Group();
    this.wgPreviewGroup = new Group();
    this.wgFlashesGroup = new Group();
    this.wargameGroup.add(this.wgEdgesGroup);
    this.wargameGroup.add(this.wgCityNodesGroup);
    this.wargameGroup.add(this.wgUnitsGroup);
    this.wargameGroup.add(this.wgPreviewGroup);
    this.wargameGroup.add(this.wgFlashesGroup);

    this.scene.add(this.boardGroup);
    this.scene.add(this.territoryGroup);
    this.scene.add(this.terrainGroup);
    this.scene.add(this.riversGroup);
    this.scene.add(this.frontlineGroup);
    this.scene.add(this.railwaysGroup);
    this.scene.add(this.demonZonesGroup);
    this.scene.add(this.citiesGroup);
    this.scene.add(this.resourcesGroup);
    this.scene.add(this.battlesGroup);
    this.scene.add(this.minorBattlesGroup);
    this.scene.add(this.arrowsGroup);
    this.scene.add(this.barsGroup);
    this.scene.add(this.popDotsGroup);
    this.scene.add(this.measureGroup);
    this.scene.add(this.gameGroup);
    this.scene.add(this.wargameGroup);

    this.railwaysGroup.visible = this.layers.railways;
    this.demonZonesGroup.visible = false;
    this.resourcesGroup.visible = this.layers.resources;
    this.minorBattlesGroup.visible = this.layers.minorBattles;
    this.barsGroup.visible = this.layers.bars;
    this.popDotsGroup.visible = this.layers.popDots;
    this.measureGroup.visible = false;
    this.gameGroup.visible = false;
    this.wargameGroup.visible = false;
  }

  initLights() {
    const hemi = new HemisphereLight(0x95b4dc, 0x0b1220, 0.85);
    this.scene.add(hemi);

    const keyLight = new DirectionalLight(0xdbeafe, 1.95);
    keyLight.position.set(42, 74, 34);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 200;
    keyLight.shadow.camera.left = -68;
    keyLight.shadow.camera.right = 68;
    keyLight.shadow.camera.top = 52;
    keyLight.shadow.camera.bottom = -52;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.04;
    this.scene.add(keyLight);

    const rimLight = new DirectionalLight(0x60a5fa, 0.95);
    rimLight.position.set(-58, 38, -46);
    this.scene.add(rimLight);

    const warmFill = new DirectionalLight(0xfef3c7, 0.34);
    warmFill.position.set(10, 28, 56);
    this.scene.add(warmFill);
  }

  initBoardAndGrid() {
    const boardW = 114;
    const boardD = 76;

    const baseGeo = new BoxGeometry(boardW, 2.0, boardD);
    const baseMat = new MeshStandardMaterial({
      color: 0x080f1c,
      roughness: 0.84,
      metalness: 0.28
    });
    const baseMesh = new Mesh(baseGeo, baseMat);
    baseMesh.position.y = -1.0;
    baseMesh.receiveShadow = true;
    this.boardGroup.add(baseMesh);

    const frameMat = new MeshStandardMaterial({
      color: 0x182235,
      roughness: 0.4,
      metalness: 0.72
    });
    const railH = 1.6;
    const railT = 1.4;
    const rails = [
      { w: boardW + railT * 2, d: railT, x: 0, z: -(boardD + railT) * 0.5 },
      { w: boardW + railT * 2, d: railT, x: 0, z: (boardD + railT) * 0.5 },
      { w: railT, d: boardD, x: -(boardW + railT) * 0.5, z: 0 },
      { w: railT, d: boardD, x: (boardW + railT) * 0.5, z: 0 }
    ];
    for (const r of rails) {
      const m = new Mesh(new BoxGeometry(r.w, railH, r.d), frameMat);
      m.position.set(r.x, -0.5, r.z);
      m.receiveShadow = true;
      this.boardGroup.add(m);
    }

    const mapHalfW = MAP_WIDTH * MAP_SCALE * 0.5;
    const mapHalfH = MAP_HEIGHT * MAP_SCALE * 0.5;
    const borderPts = [
      new Vector3(-mapHalfW, 0.06, -mapHalfH),
      new Vector3(mapHalfW, 0.06, -mapHalfH),
      new Vector3(mapHalfW, 0.06, mapHalfH),
      new Vector3(-mapHalfW, 0.06, mapHalfH)
    ];
    const borderGeo = new BufferGeometry().setFromPoints(borderPts);
    const borderMat = new LineBasicMaterial({
      color: 0x334e75,
      transparent: true,
      opacity: 0.75
    });
    this.boardGroup.add(new LineLoop(borderGeo, borderMat));

    const minorVerts = [];
    const majorVerts = [];
    const yGrid = 0.03;

    for (let sx = 0; sx <= MAP_WIDTH; sx += 50) {
      const w0 = svgToWorld(sx, 0);
      const w1 = svgToWorld(sx, MAP_HEIGHT);
      const target = sx % 100 === 0 ? majorVerts : minorVerts;
      target.push(w0.x, yGrid, w0.z, w1.x, yGrid, w1.z);
    }
    for (let sy = 0; sy <= MAP_HEIGHT; sy += 50) {
      const w0 = svgToWorld(0, sy);
      const w1 = svgToWorld(MAP_WIDTH, sy);
      const target = sy % 100 === 0 ? majorVerts : minorVerts;
      target.push(w0.x, yGrid, w0.z, w1.x, yGrid, w1.z);
    }

    const minorGeo = new BufferGeometry();
    minorGeo.setAttribute('position', new Float32BufferAttribute(minorVerts, 3));
    const minorMat = new LineBasicMaterial({
      color: 0x16243a,
      transparent: true,
      opacity: 0.28
    });
    this.boardGroup.add(new LineSegments(minorGeo, minorMat));

    const majorGeo = new BufferGeometry();
    majorGeo.setAttribute('position', new Float32BufferAttribute(majorVerts, 3));
    const majorMat = new LineBasicMaterial({
      color: 0x263b5c,
      transparent: true,
      opacity: 0.48
    });
    this.boardGroup.add(new LineSegments(majorGeo, majorMat));

    const cornerMat = new MeshStandardMaterial({
      color: 0x2b3c58,
      roughness: 0.3,
      metalness: 0.85
    });
    const cx = boardW * 0.5 + railT * 0.55;
    const cz = boardD * 0.5 + railT * 0.55;
    for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const cap = new Mesh(new BoxGeometry(3.2, 2.0, 3.2), cornerMat);
      cap.position.set(dx * cx, -0.35, dz * cz);
      this.boardGroup.add(cap);
    }

    const floorGlow = new Mesh(
      new PlaneGeometry(240, 180),
      new MeshBasicMaterial({ color: 0x05080f })
    );
    floorGlow.rotation.x = -Math.PI / 2;
    floorGlow.position.y = -2.2;
    this.boardGroup.add(floorGlow);
  }

  initWaterShader() {
    try {
      this.waterLayer = createWaterShaderLayer(NATION_POLYGONS);
      this.waterLayer.setVisible(this.layers.water);
      this.boardGroup.add(this.waterLayer.mesh);
    } catch (err) {
      console.warn('[waterShader] 初始化失敗，回退純底板海面：', err);
      this.waterLayer = null;
    }
  }

  initTerrainRelief() {
    try {
      this.terrainRelief = buildTerrainReliefClusters(
        NATION_POLYGONS,
        CITIES_DATA,
        PARSED_RAILWAYS,
        PARSED_RESOURCES,
        PARSED_BATTLES,
        getAllRiverSamplePoints()
      );
      this.terrainGroup.add(this.terrainRelief.group);
      this.terrainGroup.visible = this.layers.terrain;
    } catch (err) {
      console.warn('[terrainRelief] 初始化失敗，略過微縮山脈：', err);
      this.terrainRelief = null;
    }
  }

  initRivers() {
    try {
      this.riversLayer = createRiversLayer((pk, pt) => this.getTerrainSurfaceOffset(pk, pt));
      this.riversLayer.updateHeights(this.platesByKey);
      this.riversLayer.setVisible(this.layers.rivers && this.layers.territories);
      this.riversGroup.add(this.riversLayer.group);
    } catch (err) {
      console.warn('[rivers] 初始化失敗，略過正史河川水系：', err);
      this.riversLayer = null;
    }
  }

  initOccupationOverlay() {
    // 單一離屏 1000×620 Canvas + 共享 CanvasTexture，提供 8 塊東大陸板塊精準局部佔領斜線染色
    const canvas = document.createElement('canvas');
    canvas.width = MAP_WIDTH;
    canvas.height = MAP_HEIGHT;
    const ctx = canvas.getContext('2d');

    // 建立 45° 暗緋紅斜線佔領花紋
    const patCanvas = document.createElement('canvas');
    patCanvas.width = 16;
    patCanvas.height = 16;
    const pctx = patCanvas.getContext('2d');
    pctx.fillStyle = 'rgba(155, 26, 36, 0.72)';
    pctx.fillRect(0, 0, 16, 16);
    pctx.strokeStyle = 'rgba(252, 165, 165, 0.28)';
    pctx.lineWidth = 2.4;
    pctx.beginPath();
    pctx.moveTo(-4, 16);
    pctx.lineTo(16, -4);
    pctx.moveTo(4, 24);
    pctx.lineTo(24, 4);
    pctx.stroke();

    this.occCanvas = canvas;
    this.occCtx = ctx;
    this.occPattern = ctx.createPattern(patCanvas, 'repeat');

    this.occTexture = new CanvasTexture(canvas);
    this.occTexture.colorSpace = SRGBColorSpace;
    this.occTexture.minFilter = LinearFilter;
    this.occTexture.magFilter = LinearFilter;
    this.occTexture.generateMipmaps = false;

    this.occOverlayMat = new MeshBasicMaterial({
      map: this.occTexture,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
  }

  initTerritories() {
    try {
      this.biomeTextures = createBiomeTextures(NATION_POLYGONS, getBuiltRiverPaths());
    } catch (err) {
      console.warn('[biomeTexture] 初始化失敗，維持純色板塊：', err);
      this.biomeTextures = null;
    }
    const worldW = MAP_WIDTH * MAP_SCALE;
    const worldH = MAP_HEIGHT * MAP_SCALE;

    for (const [nationId, geo] of Object.entries(COUNTRIES_GEO)) {
      const polys = NATION_POLYGONS[nationId];
      const baseTopColor = nationId === 'lianggusi'
        ? CORE_COLOR.clone()
        : mixHexColor(BASE_SLATE, geo.color, 0.34);
      const baseEdgeColor = nationId === 'lianggusi'
        ? CORE_EDGE.clone()
        : NATION_COLOR_CACHE.get(nationId).clone().lerp(EDGE_NEUTRAL_MIX, 0.25);

      const list = [];

      polys.forEach((pts, pathIndex) => {
        if (pts.length < 3) return;

        const shape = new Shape();
        pts.forEach((p, idx) => {
          const sp = svgToShape(p.x, p.y);
          if (idx === 0) shape.moveTo(sp.x, sp.y);
          else shape.lineTo(sp.x, sp.y);
        });
        shape.closePath();

        const geometry = new ExtrudeGeometry(shape, {
          depth: 1.0,
          bevelEnabled: true,
          bevelThickness: 0.11,
          bevelSize: 0.085,
          bevelSegments: 2,
          curveSegments: 1
        });
        normalizeGeometryHeight(geometry);

        // 寫入正規化世界 UV（與 overlayMesh 1:1 對齊）以套用平原生態地表肌理
        if (this.biomeTextures && geometry.attributes?.position) {
          const pAttr = geometry.attributes.position;
          const uvArr = new Float32Array(pAttr.count * 2);
          for (let vi = 0; vi < pAttr.count; vi++) {
            const wx = pAttr.getX(vi);
            const wz = pAttr.getZ(vi);
            uvArr[vi * 2] = wx / worldW + 0.5;
            uvArr[vi * 2 + 1] = 1 - (wz / worldH + 0.5);
          }
          geometry.setAttribute('uv', new BufferAttribute(uvArr, 2));
        }

        const topMat = new MeshStandardMaterial({
          color: baseTopColor.clone(),
          map: this.biomeTextures && this.layers.terrain ? this.biomeTextures.albedoMap : null,
          bumpMap: this.biomeTextures && this.layers.terrain ? this.biomeTextures.bumpMap : null,
          bumpScale: 0.08,
          roughness: 0.68,
          metalness: 0.18,
          emissive: new Color(0x000000),
          emissiveIntensity: 0
        });

        const sideMat = new MeshStandardMaterial({
          color: SIDE_METAL.clone(),
          roughness: 0.36,
          metalness: 0.72,
          emissive: new Color(0x000000),
          emissiveIntensity: 0
        });

        const mesh = new Mesh(geometry, [topMat, sideMat]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.scale.y = 1.0;

        const linePts = pts.map((p) => {
          const w = svgToWorld(p.x, p.y);
          return new Vector3(w.x, 0, w.z);
        });
        const edgeGeo = new BufferGeometry().setFromPoints(linePts);
        const edgeMat = new LineBasicMaterial({
          color: baseEdgeColor.clone(),
          transparent: true,
          opacity: nationId === 'lianggusi' ? 0.92 : 0.62
        });
        const edgeLine = new LineLoop(edgeGeo, edgeMat);
        edgeLine.position.y = 1.03;

        const plateKey = `${nationId}:${pathIndex}`;
        let overlayMesh = null;
        if (PARTIAL_OVERLAY_KEYS.has(plateKey)) {
          const ovGeo = new ShapeGeometry(shape);
          ovGeo.rotateX(-Math.PI / 2);
          const posAttr = ovGeo.attributes.position;
          const uvArr = new Float32Array(posAttr.count * 2);
          const worldW = MAP_WIDTH * MAP_SCALE;
          const worldH = MAP_HEIGHT * MAP_SCALE;
          for (let vi = 0; vi < posAttr.count; vi++) {
            const wx = posAttr.getX(vi);
            const wz = posAttr.getZ(vi);
            uvArr[vi * 2] = wx / worldW + 0.5;
            uvArr[vi * 2 + 1] = 1 - (wz / worldH + 0.5);
          }
          ovGeo.setAttribute('uv', new BufferAttribute(uvArr, 2));
          overlayMesh = new Mesh(ovGeo, this.occOverlayMat);
          overlayMesh.position.y = 1.015;
          overlayMesh.renderOrder = 3;
          this.territoryGroup.add(overlayMesh);
        }

        const plate = {
          kind: 'nation',
          key: plateKey,
          nationId,
          pathIndex,
          mesh,
          overlayMesh,
          usesPartialOverlay: Boolean(overlayMesh),
          topMat,
          sideMat,
          edgeLine,
          edgeMat,
          baseTopColor,
          baseEdgeColor,
          targetTopColor: baseTopColor.clone(),
          targetEdgeColor: baseEdgeColor.clone(),
          targetEdgeOpacity: nationId === 'lianggusi' ? 0.92 : 0.62,
          currentHeight: 1.0,
          targetHeight: nationId === 'lianggusi' ? 1.65 : 1.0,
          status: nationId === 'lianggusi' ? 'core' : 'native',
          statusLabel: nationId === 'lianggusi' ? '共和國核心本土' : '原屬政權控制'
        };

        mesh.userData = { hitType: 'nation', ref: plate };

        this.territoryGroup.add(mesh);
        this.territoryGroup.add(edgeLine);
        this.plates.push(plate);
        this.platesByKey.set(plate.key, plate);
        list.push(plate);
      });

      this.platesByNation.set(nationId, list);
    }
  }

  initFrontlines() {
    // 雙層貼地扁平光帶（核心高對比光帶＋外暈光帶），強化斜視角辨識度且零每幀重建
    const makeRibbon = (id, sampleCount = 48) => {
      const coreGeo = createRibbonGeometry(sampleCount);
      const coreMat = new MeshBasicMaterial({
        color: PHASE_META.blue.hex,
        transparent: true,
        opacity: 0,
        side: DoubleSide,
        depthWrite: false
      });
      const coreMesh = new Mesh(coreGeo, coreMat);
      coreMesh.renderOrder = 6;
      this.frontlineGroup.add(coreMesh);

      const glowGeo = createRibbonGeometry(sampleCount);
      const glowMat = new MeshBasicMaterial({
        color: PHASE_META.blue.hex,
        transparent: true,
        opacity: 0,
        side: DoubleSide,
        depthWrite: false,
        blending: AdditiveBlending
      });
      const glowMesh = new Mesh(glowGeo, glowMat);
      glowMesh.renderOrder = 5;
      this.frontlineGroup.add(glowMesh);

      return { id, coreMesh, coreGeo, coreMat, glowMesh, glowGeo, glowMat, sampleCount };
    };

    this.frontlineItems = [
      makeRibbon('east', FRONTLINE_SAMPLE_COUNT),
      makeRibbon('west', FRONTLINE_SAMPLE_COUNT)
    ];

    // 特殊事件區域脈動環（貼近板塊頂面 y = 1.47）
    const makeRing = (id, svgCoords, radiusSvg, colorHex, checkFn) => {
      const w = svgToWorld(svgCoords.x, svgCoords.y);
      const r = radiusSvg * MAP_SCALE;
      const geo = new RingGeometry(r * 0.78, r, 40);
      geo.rotateX(-Math.PI / 2);
      const mat = new MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending
      });
      const mesh = new Mesh(geo, mat);
      mesh.position.set(w.x, 1.47, w.z);
      mesh.renderOrder = 5;
      this.frontlineGroup.add(mesh);
      return { id, mesh, mat, baseRadius: r, checkFn, active: false };
    };

    this.specialRings = [
      makeRing(
        'sofiavia-siege',
        OCCUPATION_RULES.sofiaviaSiege.coords,
        24,
        0xf97316,
        (t) =>
          (t >= 26 && t <= 31.5) || (t >= 39 && t < 49)
      ),
      makeRing(
        'sewan-salient',
        OCCUPATION_RULES.sewanSalient.center,
        OCCUPATION_RULES.sewanSalient.maxRadius,
        0xeab308,
        (t) => t >= 52 && t <= 58
      ),
      ...OCCUPATION_RULES.raidPockets.map((rp) =>
        makeRing(
          `raid-${rp.id}`,
          rp.coords,
          rp.maxRadius,
          0xf59e0b,
          (t) => t >= rp.startMonth && t < rp.endMonth
        )
      )
    ];
  }

  initRailways() {
    // 預先建立每段鐵路：暗色路基底帶 + 上層虛線枕木紋理 + 寬版隱形點擊帶
    for (const rw of PARSED_RAILWAYS) {
      const styleDashColor = rw.style === 'plateau'
        ? RAIL_DASH_PLATEAU
        : rw.style === 'imperial'
          ? RAIL_DASH_IMPERIAL
          : RAIL_DASH_REPUBLIC;

      for (const seg of rw.segments) {
        const count = seg.sampled.length;
        const worldPts = seg.sampled.map((pt) => svgToWorld(pt.x, pt.y));

        // 預計算每個點的水平單位法向量（避免每幀重複計算）
        const normals = new Float32Array(count * 2);
        for (let i = 0; i < count; i++) {
          const pPrev = i > 0 ? worldPts[i - 1] : worldPts[i];
          const pNext = i < count - 1 ? worldPts[i + 1] : worldPts[i];
          let tx = pNext.x - pPrev.x;
          let tz = pNext.z - pPrev.z;
          const len = Math.hypot(tx, tz) || 1;
          tx /= len;
          tz /= len;
          normals[i * 2] = -tz;
          normals[i * 2 + 1] = tx;
        }

        const buildRibbon = (halfW) => {
          const geo = createRibbonGeometry(count);
          const pos = geo.attributes.position.array;
          const idx = geo.index.array;
          for (let i = 0; i < count; i++) {
            const p = worldPts[i];
            const nx = normals[i * 2];
            const nz = normals[i * 2 + 1];
            const o = i * 6;
            pos[o] = p.x + nx * halfW;
            pos[o + 1] = 1.045;
            pos[o + 2] = p.z + nz * halfW;
            pos[o + 3] = p.x - nx * halfW;
            pos[o + 4] = 1.045;
            pos[o + 5] = p.z - nz * halfW;
          }
          for (let i = 0; i < count - 1; i++) {
            const o = i * 6;
            const a = i * 2;
            idx[o] = a;
            idx[o + 1] = a + 2;
            idx[o + 2] = a + 1;
            idx[o + 3] = a + 1;
            idx[o + 4] = a + 2;
            idx[o + 5] = a + 3;
          }
          geo.attributes.position.needsUpdate = true;
          geo.index.needsUpdate = true;
          return geo;
        };

        const bedGeo = buildRibbon(0.155);
        const bedMat = new MeshBasicMaterial({
          color: RAIL_BED_NORMAL.clone(),
          transparent: true,
          opacity: 0.88,
          side: DoubleSide,
          depthWrite: false
        });
        const bedMesh = new Mesh(bedGeo, bedMat);
        bedMesh.renderOrder = 4;
        this.railwaysGroup.add(bedMesh);

        const dashPos = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          dashPos[i * 3] = worldPts[i].x;
          dashPos[i * 3 + 1] = 1.06;
          dashPos[i * 3 + 2] = worldPts[i].z;
        }
        const dashGeo = new BufferGeometry();
        dashGeo.setAttribute('position', new BufferAttribute(dashPos, 3));
        const dashMat = new LineDashedMaterial({
          color: styleDashColor.clone(),
          dashSize: 0.36,
          gapSize: 0.24,
          transparent: true,
          opacity: 0.92,
          depthWrite: false
        });
        const dashLine = new Line(dashGeo, dashMat);
        dashLine.computeLineDistances();
        dashLine.renderOrder = 5;
        this.railwaysGroup.add(dashLine);

        const hitGeo = buildRibbon(0.46);
        const hitMat = new MeshBasicMaterial({ visible: false, side: DoubleSide });
        const hitMesh = new Mesh(hitGeo, hitMat);

        const segItem = {
          kind: 'railway',
          segKey: `${rw.id}:${seg.id}`,
          railway: rw,
          segment: seg,
          count,
          plateKeys: seg.plateKeys,
          bedGeo,
          bedMat,
          dashGeo,
          dashMat,
          dashLine,
          hitGeo,
          hitMesh,
          normalDashColor: styleDashColor,
          disrupted: false
        };
        hitMesh.userData = { hitType: 'railway', ref: segItem };
        this.railwaysGroup.add(hitMesh);
        this.railwaySegments.push(segItem);
      }
    }

    // 4 處關鍵補給線斷裂節點：脈動紅色「✕」立體警示標記
    const barGeo = new BoxGeometry(1.18, 0.20, 0.20);
    const ringGeo = new RingGeometry(0.54, 0.80, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const hitGeo = new CylinderGeometry(0.95, 0.95, 1.0, 10);
    hitGeo.translate(0, 0.5, 0);
    const hitMat = new MeshBasicMaterial({ visible: false });

    for (const d of PARSED_RAIL_DISRUPTIONS) {
      const w = svgToWorld(d.coords.x, d.coords.y);
      const group = new Group();
      group.position.set(w.x, 1.05, w.z);
      group.visible = false;

      const xGroup = new Group();
      xGroup.position.y = 0.42;
      const xMat = new MeshBasicMaterial({
        color: RAIL_DASH_DISRUPT.clone(),
        transparent: true,
        opacity: 0.95,
        depthWrite: false
      });
      const b1 = new Mesh(barGeo, xMat);
      b1.rotation.y = Math.PI / 4;
      b1.renderOrder = 9;
      xGroup.add(b1);
      const b2 = new Mesh(barGeo, xMat);
      b2.rotation.y = -Math.PI / 4;
      b2.renderOrder = 9;
      xGroup.add(b2);
      group.add(xGroup);

      const ringMat = new MeshBasicMaterial({
        color: RAIL_DASH_DISRUPT.clone(),
        transparent: true,
        opacity: 0.8,
        side: DoubleSide,
        depthWrite: false,
        blending: AdditiveBlending
      });
      const ring = new Mesh(ringGeo, ringMat);
      ring.position.y = 0.08;
      ring.renderOrder = 8;
      group.add(ring);

      const hitMesh = new Mesh(hitGeo, hitMat);
      const marker = {
        kind: 'railDisruption',
        disruption: d,
        plateKey: d.plateKey,
        group,
        xGroup,
        xMat,
        ring,
        ringMat,
        hitMesh,
        active: false
      };
      hitMesh.userData = { hitType: 'railDisruption', ref: marker };
      group.add(hitMesh);

      this.railwaysGroup.add(group);
      this.railDisruptionMarkers.push(marker);
    }
  }

  updateRailwaySegmentHeights(seg) {
    const bedArr = seg.bedGeo.attributes.position.array;
    const hitArr = seg.hitGeo.attributes.position.array;
    const dashArr = seg.dashGeo.attributes.position.array;
    for (let i = 0; i < seg.count; i++) {
      const plate = this.platesByKey.get(seg.plateKeys[i]);
      const baseH = plate ? plate.currentHeight : 1.0;
      const bedY = baseH + 0.042;
      const dashY = baseH + 0.06;
      const o = i * 6;
      bedArr[o + 1] = bedY;
      bedArr[o + 4] = bedY;
      hitArr[o + 1] = bedY + 0.02;
      hitArr[o + 4] = bedY + 0.02;
      dashArr[i * 3 + 1] = dashY;
    }
    seg.bedGeo.attributes.position.needsUpdate = true;
    seg.hitGeo.attributes.position.needsUpdate = true;
    seg.dashGeo.attributes.position.needsUpdate = true;
  }

  initMeasureTool() {
    // 主量尺發光折線（懸浮）
    const glowPos = new Float32Array(MAX_MEASURE_POINTS * 3);
    this.measureGlowGeo = new BufferGeometry();
    this.measureGlowGeo.setAttribute('position', new BufferAttribute(glowPos, 3));
    this.measureGlowGeo.setDrawRange(0, 0);
    this.measureGlowMat = new LineBasicMaterial({
      color: MEASURE_LINE_HEX,
      transparent: true,
      opacity: 0.96,
      depthWrite: false
    });
    this.measureGlowLine = new Line(this.measureGlowGeo, this.measureGlowMat);
    this.measureGlowLine.renderOrder = 11;
    this.measureGroup.add(this.measureGlowLine);

    // 貼地投影線
    const groundPos = new Float32Array(MAX_MEASURE_POINTS * 3);
    this.measureGroundGeo = new BufferGeometry();
    this.measureGroundGeo.setAttribute('position', new BufferAttribute(groundPos, 3));
    this.measureGroundGeo.setDrawRange(0, 0);
    this.measureGroundMat = new LineBasicMaterial({
      color: MEASURE_LINE_HEX,
      transparent: true,
      opacity: 0.36,
      depthWrite: false
    });
    this.measureGroundLine = new Line(this.measureGroundGeo, this.measureGroundMat);
    this.measureGroundLine.renderOrder = 10;
    this.measureGroup.add(this.measureGroundLine);

    // 游標即時預覽虛線
    const prevPos = new Float32Array(6);
    this.measurePreviewGeo = new BufferGeometry();
    this.measurePreviewGeo.setAttribute('position', new BufferAttribute(prevPos, 3));
    this.measurePreviewMat = new LineDashedMaterial({
      color: MEASURE_SNAP_HEX,
      dashSize: 0.55,
      gapSize: 0.35,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });
    this.measurePreviewLine = new Line(this.measurePreviewGeo, this.measurePreviewMat);
    this.measurePreviewLine.visible = false;
    this.measurePreviewLine.renderOrder = 11;
    this.measureGroup.add(this.measurePreviewLine);

    // 即時吸附準心環
    const snapGeo = new RingGeometry(0.45, 0.72, 24);
    snapGeo.rotateX(-Math.PI / 2);
    this.measureSnapMat = new MeshBasicMaterial({
      color: MEASURE_FREE_COLOR.clone(),
      transparent: true,
      opacity: 0.9,
      side: DoubleSide,
      depthWrite: false,
      blending: AdditiveBlending
    });
    this.measureSnapRing = new Mesh(snapGeo, this.measureSnapMat);
    this.measureSnapRing.visible = false;
    this.measureSnapRing.renderOrder = 12;
    this.measureGroup.add(this.measureSnapRing);

    this.measureNodePinGeo = new CylinderGeometry(0.14, 0.14, 0.95, 10);
    this.measureNodePinGeo.translate(0, 0.475, 0);
    this.measureNodeRingGeo = new RingGeometry(0.32, 0.54, 20);
    this.measureNodeRingGeo.rotateX(-Math.PI / 2);
    this.measureNodesGroup = new Group();
    this.measureGroup.add(this.measureNodesGroup);
  }

  sampleMeasurePointFromNdc() {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    let worldX = 0;
    let worldZ = 0;
    let hitFound = false;

    const plateHits = this.raycaster.intersectObjects(this.plates.map((p) => p.mesh), false);
    if (plateHits.length > 0) {
      worldX = plateHits[0].point.x;
      worldZ = plateHits[0].point.z;
      hitFound = true;
    } else {
      const origin = this.raycaster.ray.origin;
      const dir = this.raycaster.ray.direction;
      if (Math.abs(dir.y) > 1e-4) {
        const tHit = (0.06 - origin.y) / dir.y;
        if (tHit > 0) {
          worldX = origin.x + dir.x * tHit;
          worldZ = origin.z + dir.z * tHit;
          hitFound = true;
        }
      }
    }

    if (!hitFound) return null;
    const svgX = worldX / MAP_SCALE + MAP_WIDTH * 0.5;
    const svgY = worldZ / MAP_SCALE + MAP_HEIGHT * 0.5;
    if (svgX < 0 || svgX > MAP_WIDTH || svgY < 0 || svgY > MAP_HEIGHT) return null;

    const resolved = resolveMeasurePoint({ x: svgX, y: svgY }, 12);
    const w = svgToWorld(resolved.x, resolved.y);
    const plate = resolved.plateKey ? this.platesByKey.get(resolved.plateKey) : null;
    return {
      ...resolved,
      worldX: w.x,
      worldZ: w.z,
      worldY: plate ? plate.currentHeight : 0.08
    };
  }

  syncMeasureGeometry() {
    const pts = this.measurePoints;
    const glowArr = this.measureGlowGeo.attributes.position.array;
    const groundArr = this.measureGroundGeo.attributes.position.array;

    for (let i = 0; i < pts.length && i < MAX_MEASURE_POINTS; i++) {
      const p = pts[i];
      const o = i * 3;
      glowArr[o] = p.worldX;
      glowArr[o + 1] = p.worldY + 0.95;
      glowArr[o + 2] = p.worldZ;

      groundArr[o] = p.worldX;
      groundArr[o + 1] = p.worldY + 0.11;
      groundArr[o + 2] = p.worldZ;
    }
    const drawCount = Math.min(pts.length, MAX_MEASURE_POINTS);
    this.measureGlowGeo.attributes.position.needsUpdate = true;
    this.measureGlowGeo.setDrawRange(0, drawCount);
    this.measureGroundGeo.attributes.position.needsUpdate = true;
    this.measureGroundGeo.setDrawRange(0, drawCount);

    // 同步節點標記
    while (this.measureNodeMarkers.length < pts.length) {
      const g = new Group();
      const mat = new MeshBasicMaterial({
        color: MEASURE_FREE_COLOR.clone(),
        transparent: true,
        opacity: 0.92,
        depthWrite: false
      });
      const pin = new Mesh(this.measureNodePinGeo, mat);
      pin.renderOrder = 11;
      g.add(pin);
      const rMesh = new Mesh(this.measureNodeRingGeo, mat);
      rMesh.position.y = 0.09;
      rMesh.renderOrder = 11;
      g.add(rMesh);
      this.measureNodesGroup.add(g);
      this.measureNodeMarkers.push({ group: g, mat });
    }
    for (let i = 0; i < this.measureNodeMarkers.length; i++) {
      const m = this.measureNodeMarkers[i];
      if (i < pts.length) {
        const p = pts[i];
        m.group.visible = true;
        m.group.position.set(p.worldX, p.worldY, p.worldZ);
        m.mat.color.copy(p.snapped ? MEASURE_SNAP_COLOR : MEASURE_FREE_COLOR);
      } else {
        m.group.visible = false;
      }
    }

    // 同步預覽虛線與準心環
    const hover = this.measureHoverPt;
    if (this.measureMode && hover) {
      this.measureSnapRing.visible = true;
      this.measureSnapRing.position.set(hover.worldX, hover.worldY + 0.12, hover.worldZ);
      this.measureSnapMat.color.copy(hover.snapped ? MEASURE_SNAP_COLOR : MEASURE_FREE_COLOR);
    } else {
      this.measureSnapRing.visible = false;
    }

    if (this.measureMode && hover && pts.length > 0) {
      const last = pts[pts.length - 1];
      const pa = this.measurePreviewGeo.attributes.position.array;
      pa[0] = last.worldX;
      pa[1] = last.worldY + 0.95;
      pa[2] = last.worldZ;
      pa[3] = hover.worldX;
      pa[4] = hover.worldY + 0.95;
      pa[5] = hover.worldZ;
      this.measurePreviewGeo.attributes.position.needsUpdate = true;
      this.measurePreviewLine.computeLineDistances();
      this.measurePreviewLine.visible = true;
    } else {
      this.measurePreviewLine.visible = false;
    }
  }

  getMeasureState() {
    const pts = this.measurePoints;
    const hover = this.measureHoverPt;
    let totalKm = 0;
    const segments = [];
    for (let i = 1; i < pts.length; i++) {
      const km = computeDistanceKm(pts[i - 1], pts[i]);
      const br = computeBearing(pts[i - 1], pts[i]);
      totalKm += km;
      segments.push({ from: pts[i - 1].label, to: pts[i].label, km, deg: br.deg, dir: br.dir });
    }

    let previewKm = 0;
    let previewBearing = null;
    if (pts.length > 0 && hover) {
      previewKm = computeDistanceKm(pts[pts.length - 1], hover);
      previewBearing = computeBearing(pts[pts.length - 1], hover);
    }

    return {
      active: this.measureMode,
      points: pts,
      segments,
      totalKm,
      lastSegment: segments.length > 0 ? segments[segments.length - 1] : null,
      hoverPt: hover,
      previewKm,
      previewBearing
    };
  }

  setMeasureMode(enabled) {
    this.measureMode = Boolean(enabled);
    this.measureGroup.visible = this.measureMode;
    this.renderer.domElement.style.cursor = this.measureMode ? 'crosshair' : 'grab';
    if (this.measureMode && this.hovered) {
      this.hovered = null;
      this.callbacks.onHover?.(null, 0, 0);
    }
    if (!this.measureMode) {
      this.measureHoverPt = null;
    }
    this.syncMeasureGeometry();
    this.callbacks.onMeasureChange?.(this.getMeasureState());
  }

  undoMeasurePoint() {
    if (this.measurePoints.length > 0) {
      this.measurePoints.pop();
      this.syncMeasureGeometry();
      this.callbacks.onMeasureChange?.(this.getMeasureState());
    }
  }

  clearMeasure() {
    this.measurePoints = [];
    this.syncMeasureGeometry();
    this.callbacks.onMeasureChange?.(this.getMeasureState());
  }

  initDemonZones() {
    const anchorBaseGeo = new CylinderGeometry(0.36, 0.44, 0.16, 8);
    const anchorGemGeo = new OctahedronGeometry(0.24, 0);
    const anchorRingGeo = new RingGeometry(0.46, 0.60, 20);
    anchorRingGeo.rotateX(-Math.PI / 2);
    const hitGeo = new CylinderGeometry(1.05, 1.05, 0.85, 10);
    const hitMat = new MeshBasicMaterial({ visible: false });
    const baseMat = new MeshStandardMaterial({
      color: DEMON_BASE_COLOR,
      roughness: 0.4,
      metalness: 0.55
    });

    for (const zone of DEMON_ZONES) {
      const w = svgToWorld(zone.coords.x, zone.coords.y);
      const r = zone.radiusSvg * MAP_SCALE;
      const group = new Group();
      group.position.set(w.x, 1.04, w.z);

      // 外圈紫色虛線環
      const segs = 64;
      const ringPts = [];
      for (let i = 0; i <= segs; i++) {
        const ang = (i / segs) * Math.PI * 2;
        ringPts.push(new Vector3(Math.cos(ang) * r, 0.04, Math.sin(ang) * r));
      }
      const dashedGeo = new BufferGeometry().setFromPoints(ringPts);
      const dashedMat = new LineDashedMaterial({
        color: DEMON_RING_COLOR,
        dashSize: 0.45,
        gapSize: 0.28,
        transparent: true,
        opacity: 0.85,
        depthWrite: false
      });
      const dashedLine = new Line(dashedGeo, dashedMat);
      dashedLine.computeLineDistances();
      dashedLine.renderOrder = 6;
      group.add(dashedLine);

      // 內帶半透明紫暈
      const haloGeo = new RingGeometry(r * 0.86, r, 48);
      haloGeo.rotateX(-Math.PI / 2);
      const haloMat = new MeshBasicMaterial({
        color: DEMON_RING_COLOR,
        transparent: true,
        opacity: 0.14,
        side: DoubleSide,
        depthWrite: false
      });
      const halo = new Mesh(haloGeo, haloMat);
      halo.position.y = 0.02;
      halo.renderOrder = 4;
      group.add(halo);

      // 中心低調錨點
      const pedestal = new Mesh(anchorBaseGeo, baseMat);
      pedestal.position.y = 0.08;
      group.add(pedestal);

      const gemMat = new MeshStandardMaterial({
        color: DEMON_ANCHOR_COLOR.clone(),
        emissive: DEMON_ANCHOR_COLOR.clone(),
        emissiveIntensity: 0.52,
        roughness: 0.25,
        metalness: 0.35
      });
      const gem = new Mesh(anchorGemGeo, gemMat);
      gem.position.y = 0.44;
      group.add(gem);

      const innerRingMat = new MeshBasicMaterial({
        color: DEMON_RING_COLOR,
        transparent: true,
        opacity: 0.58,
        side: DoubleSide,
        depthWrite: false
      });
      const innerRing = new Mesh(anchorRingGeo, innerRingMat);
      innerRing.position.y = 0.03;
      group.add(innerRing);

      // 點擊盒僅涵蓋中心錨點，不遮擋大虛線環內其他國家板塊
      const hitMesh = new Mesh(hitGeo, hitMat);
      hitMesh.position.y = 0.42;

      const marker = {
        kind: 'demonZone',
        zone,
        plateKey: zone.plateKey,
        group,
        dashedMat,
        haloMat,
        gem,
        gemMat,
        innerRing,
        innerRingMat,
        hitMesh
      };
      hitMesh.userData = { hitType: 'demonZone', ref: marker };
      group.add(hitMesh);

      this.demonZonesGroup.add(group);
      this.demonZoneMarkers.push(marker);
    }
  }

  initResources() {
    const groundRingGeo = new RingGeometry(0.56, 0.74, 24);
    groundRingGeo.rotateX(-Math.PI / 2);
    const alertRingGeo = new RingGeometry(0.76, 0.92, 24);
    alertRingGeo.rotateX(-Math.PI / 2);
    const hitGeo = new CylinderGeometry(0.95, 0.95, 1.1, 10);
    const hitMat = new MeshBasicMaterial({ visible: false });

    const metalTrimMat = new MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.78
    });

    // 各類資源共享幾何（高度低於城市與戰役光柱）
    const oilLowerGeo = new CylinderGeometry(0.34, 0.42, 0.34, 12);
    const oilUpperGeo = new CylinderGeometry(0.14, 0.24, 0.38, 10);
    const grainBodyGeo = new CylinderGeometry(0.42, 0.46, 0.44, 6);
    const grainCapGeo = new CylinderGeometry(0.26, 0.42, 0.14, 6);
    const coalBaseGeo = new CylinderGeometry(0.38, 0.44, 0.14, 6);
    const coalCrystalGeo = new BoxGeometry(0.42, 0.46, 0.42);
    const metalTrayGeo = new CylinderGeometry(0.38, 0.44, 0.14, 8);
    const metalOctaGeo = new OctahedronGeometry(0.29, 0);
    const indLowerGeo = new CylinderGeometry(0.44, 0.48, 0.16, 12);
    const indUpperGeo = new CylinderGeometry(0.28, 0.30, 0.26, 8);
    const indToothGeo = new BoxGeometry(0.84, 0.12, 0.14);

    for (const res of PARSED_RESOURCES) {
      const w = svgToWorld(res.coords.x, res.coords.y);
      const group = new Group();
      group.position.set(w.x, 1.0, w.z);

      const baseColor = RESOURCE_COLOR_CACHE.get(res.type) || FALLBACK_CITY_COLOR;
      const bodyMat = new MeshStandardMaterial({
        color: baseColor.clone(),
        emissive: baseColor.clone(),
        emissiveIntensity: 0.28,
        roughness: 0.32,
        metalness: 0.45
      });

      const iconGroup = new Group();
      let floatingMesh = null;

      if (res.type === 'oil') {
        const lower = new Mesh(oilLowerGeo, bodyMat);
        lower.position.y = 0.17;
        lower.castShadow = true;
        iconGroup.add(lower);
        const upper = new Mesh(oilUpperGeo, metalTrimMat);
        upper.position.y = 0.52;
        upper.castShadow = true;
        iconGroup.add(upper);
      } else if (res.type === 'grain') {
        const body = new Mesh(grainBodyGeo, bodyMat);
        body.position.y = 0.22;
        body.castShadow = true;
        iconGroup.add(body);
        const cap = new Mesh(grainCapGeo, metalTrimMat);
        cap.position.y = 0.51;
        iconGroup.add(cap);
      } else if (res.type === 'coal') {
        const base = new Mesh(coalBaseGeo, metalTrimMat);
        base.position.y = 0.07;
        iconGroup.add(base);
        const crys = new Mesh(coalCrystalGeo, bodyMat);
        crys.position.y = 0.38;
        crys.rotation.set(0.35, Math.PI / 4, 0.28);
        crys.castShadow = true;
        iconGroup.add(crys);
      } else if (res.type === 'metal') {
        const tray = new Mesh(metalTrayGeo, metalTrimMat);
        tray.position.y = 0.07;
        iconGroup.add(tray);
        const octa = new Mesh(metalOctaGeo, bodyMat);
        octa.position.y = 0.52;
        octa.scale.set(0.95, 1.25, 0.95);
        octa.castShadow = true;
        iconGroup.add(octa);
        floatingMesh = octa;
      } else {
        const lower = new Mesh(indLowerGeo, metalTrimMat);
        lower.position.y = 0.08;
        iconGroup.add(lower);
        const upper = new Mesh(indUpperGeo, bodyMat);
        upper.position.y = 0.29;
        upper.castShadow = true;
        iconGroup.add(upper);
        const t1 = new Mesh(indToothGeo, bodyMat);
        t1.position.y = 0.26;
        iconGroup.add(t1);
        const t2 = new Mesh(indToothGeo, bodyMat);
        t2.position.y = 0.26;
        t2.rotation.y = Math.PI / 2;
        iconGroup.add(t2);
      }

      group.add(iconGroup);

      const ringMat = new MeshBasicMaterial({
        color: baseColor.clone(),
        transparent: true,
        opacity: 0.52,
        side: DoubleSide,
        depthWrite: false
      });
      const ring = new Mesh(groundRingGeo, ringMat);
      ring.position.y = 0.05;
      ring.renderOrder = 5;
      group.add(ring);

      const alertMat = new MeshBasicMaterial({
        color: RESOURCE_ALERT_RED.clone(),
        transparent: true,
        opacity: 0,
        side: DoubleSide,
        depthWrite: false,
        blending: AdditiveBlending
      });
      const alertRing = new Mesh(alertRingGeo, alertMat);
      alertRing.position.y = 0.06;
      alertRing.visible = false;
      alertRing.renderOrder = 6;
      group.add(alertRing);

      const hitMesh = new Mesh(hitGeo, hitMat);
      hitMesh.position.y = 0.55;

      const marker = {
        kind: 'resource',
        resource: res,
        plateKey: res.plateKey,
        baseColor,
        group,
        iconGroup,
        floatingMesh,
        bodyMat,
        ring,
        ringMat,
        alertRing,
        alertMat,
        hitMesh,
        seized: false,
        controller: res.baseOwner,
        statusLabel: '原屬政權控制'
      };
      hitMesh.userData = { hitType: 'resource', ref: marker };
      group.add(hitMesh);

      this.resourcesGroup.add(group);
      this.resourceMarkers.push(marker);
    }
  }

  initMinorBattles() {
    const sparkGeo = new OctahedronGeometry(0.26, 0);
    const ringGeo = new RingGeometry(0.36, 0.50, 20);
    ringGeo.rotateX(-Math.PI / 2);
    const crossHGeo = new PlaneGeometry(1.12, 0.09);
    crossHGeo.rotateX(-Math.PI / 2);
    const crossVGeo = new PlaneGeometry(0.09, 1.12);
    crossVGeo.rotateX(-Math.PI / 2);

    const activeHitGeo = new CylinderGeometry(0.85, 0.85, 0.9, 10);
    activeHitGeo.translate(0, 0.45, 0);
    const recentHitGeo = new CylinderGeometry(0.65, 0.65, 0.32, 10);
    recentHitGeo.translate(0, 0.16, 0);
    const hitMat = new MeshBasicMaterial({ visible: false });

    for (const mb of PARSED_MINOR_BATTLES) {
      const w = svgToWorld(mb.coords.x, mb.coords.y);
      const phaseColor = PHASE_COLOR_CACHE.get(mb.phase) || PHASE_COLOR_CACHE.get('blue');
      const group = new Group();
      group.position.set(w.x, mb.isNaval ? 0.14 : 1.02, w.z);
      group.visible = false;

      const sparkMat = new MeshBasicMaterial({
        color: phaseColor.clone(),
        transparent: true,
        opacity: 0.9,
        depthWrite: false
      });
      const spark = new Mesh(sparkGeo, sparkMat);
      spark.position.y = 0.34;
      spark.scale.set(1.0, 1.45, 1.0);
      spark.renderOrder = 7;
      group.add(spark);

      const crossGroup = new Group();
      const crossMat = new MeshBasicMaterial({
        color: phaseColor.clone(),
        transparent: true,
        opacity: 0.72,
        side: DoubleSide,
        depthWrite: false,
        blending: AdditiveBlending
      });
      const ring = new Mesh(ringGeo, crossMat);
      ring.position.y = 0.06;
      crossGroup.add(ring);
      const barH = new Mesh(crossHGeo, crossMat);
      barH.position.y = 0.065;
      crossGroup.add(barH);
      const barV = new Mesh(crossVGeo, crossMat);
      barV.position.y = 0.065;
      crossGroup.add(barV);
      group.add(crossGroup);

      const activeHitMesh = new Mesh(activeHitGeo, hitMat);
      const recentHitMesh = new Mesh(recentHitGeo, hitMat);
      group.add(activeHitMesh);
      group.add(recentHitMesh);

      const marker = {
        kind: 'minorBattle',
        minorBattle: mb,
        plateKey: mb.plateKey,
        isNaval: mb.isNaval,
        group,
        spark,
        sparkMat,
        crossGroup,
        crossMat,
        activeHitMesh,
        recentHitMesh,
        state: 'hidden' // 'hidden' | 'active' | 'recent'
      };
      activeHitMesh.userData = { hitType: 'minorBattle', ref: marker };
      recentHitMesh.userData = { hitType: 'minorBattle', ref: marker };

      this.minorBattlesGroup.add(group);
      this.minorBattleMarkers.push(marker);
    }
  }

  initCities() {
    const capitalBaseGeo = new CylinderGeometry(0.62, 0.78, 0.24, 8);
    const capitalGemGeo = new OctahedronGeometry(0.46, 0);
    const capitalRingGeo = new RingGeometry(0.76, 1.0, 24);
    capitalRingGeo.rotateX(-Math.PI / 2);

    const majorPinGeo = new CylinderGeometry(0.32, 0.42, 0.46, 10);
    const majorCapGeo = new SphereGeometry(0.28, 12, 10);
    const hitGeo = new CylinderGeometry(1.15, 1.15, 1.6, 10);
    const hitMat = new MeshBasicMaterial({ visible: false });

    const baseMetalMat = new MeshStandardMaterial({
      color: 0x26344a,
      roughness: 0.32,
      metalness: 0.8
    });

    for (const city of CITIES_DATA) {
      const w = svgToWorld(city.coords.x, city.coords.y);
      const isCapital = city.type === 'capital';
      const group = new Group();
      group.position.set(w.x, 1.0, w.z);

      const ownerColor = NATION_COLOR_CACHE.get(city.baseOwner) || FALLBACK_CITY_COLOR;
      const coreMat = new MeshStandardMaterial({
        color: ownerColor.clone(),
        emissive: ownerColor.clone(),
        emissiveIntensity: isCapital ? 0.55 : 0.35,
        roughness: 0.28,
        metalness: 0.3
      });

      let ringMat = null;
      let gem = null;
      let ring = null;

      if (isCapital) {
        const pedestal = new Mesh(capitalBaseGeo, baseMetalMat);
        pedestal.position.y = 0.12;
        pedestal.castShadow = true;
        group.add(pedestal);

        gem = new Mesh(capitalGemGeo, coreMat);
        gem.position.y = 0.92;
        gem.scale.set(0.88, 1.35, 0.88);
        group.add(gem);

        ringMat = new MeshBasicMaterial({
          color: ownerColor.clone(),
          transparent: true,
          opacity: 0.58,
          side: DoubleSide,
          depthWrite: false
        });
        ring = new Mesh(capitalRingGeo, ringMat);
        ring.position.y = 0.06;
        group.add(ring);
      } else {
        const pin = new Mesh(majorPinGeo, baseMetalMat);
        pin.position.y = 0.23;
        group.add(pin);

        gem = new Mesh(majorCapGeo, coreMat);
        gem.position.y = 0.58;
        group.add(gem);
      }

      const hitMesh = new Mesh(hitGeo, hitMat);
      hitMesh.position.y = 0.8;

      const marker = {
        kind: 'city',
        city,
        group,
        gem,
        ring,
        ringMat,
        coreMat,
        plateKey: `${city.baseOwner}:${CITY_PLATE_INDEX[city.id] ?? 0}`,
        owner: city.baseOwner,
        lastEventMonth: -999,
        hitMesh,
        isCapital
      };
      hitMesh.userData = { hitType: 'city', ref: marker };
      group.add(hitMesh);

      this.citiesGroup.add(group);
      this.cityMarkers.push(marker);
    }
  }

  initBattles() {
    const beamGeo = new CylinderGeometry(0.45, 1.15, 11.5, 20, 1, true);
    beamGeo.translate(0, 5.75, 0);

    const pulseGeo = new RingGeometry(1.1, 1.48, 36);
    pulseGeo.rotateX(-Math.PI / 2);

    const ruinGeo = new RingGeometry(0.65, 0.92, 24);
    ruinGeo.rotateX(-Math.PI / 2);

    const coreGeo = new OctahedronGeometry(0.55, 0);
    // 活躍戰役使用高柱點擊盒；已結束戰役僅使用貼地扁平圓盤避免阻擋城市與國家點擊
    const activeHitGeo = new CylinderGeometry(2.0, 2.0, 9.5, 12);
    activeHitGeo.translate(0, 4.75, 0);
    const pastHitGeo = new CylinderGeometry(1.05, 1.05, 0.35, 12);
    pastHitGeo.translate(0, 0.18, 0);
    const hitMat = new MeshBasicMaterial({ visible: false });

    for (const battle of PARSED_BATTLES) {
      const w = svgToWorld(battle.mapCoords.x, battle.mapCoords.y);
      const phaseColor = PHASE_META[battle.phase]?.hex ?? 0xef4444;

      const group = new Group();
      group.position.set(w.x, battle.isNaval ? 0.22 : 1.05, w.z);

      const beamMat = createBeamMaterial(phaseColor);
      const beam = new Mesh(beamGeo, beamMat);
      beam.renderOrder = 8;
      group.add(beam);

      const ring1Mat = new MeshBasicMaterial({
        color: phaseColor,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide
      });
      const ring1 = new Mesh(pulseGeo, ring1Mat);
      ring1.position.y = 0.08;
      group.add(ring1);

      const ring2Mat = ring1Mat.clone();
      const ring2 = new Mesh(pulseGeo, ring2Mat);
      ring2.position.y = 0.1;
      group.add(ring2);

      const coreMat = new MeshBasicMaterial({
        color: phaseColor,
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false
      });
      const core = new Mesh(coreGeo, coreMat);
      core.position.y = 1.65;
      group.add(core);

      const ruinMat = new MeshBasicMaterial({
        color: phaseColor,
        transparent: true,
        opacity: 0,
        side: DoubleSide,
        depthWrite: false
      });
      const ruin = new Mesh(ruinGeo, ruinMat);
      ruin.position.y = 0.06;
      group.add(ruin);

      const activeHitMesh = new Mesh(activeHitGeo, hitMat);
      const pastHitMesh = new Mesh(pastHitGeo, hitMat);
      group.add(activeHitMesh);
      group.add(pastHitMesh);

      const marker = {
        kind: 'battle',
        battle,
        plateKey: battle.plateKey,
        isNaval: Boolean(battle.isNaval),
        group,
        beam,
        beamMat,
        ring1,
        ring1Mat,
        ring2,
        ring2Mat,
        core,
        coreMat,
        ruin,
        ruinMat,
        activeHitMesh,
        pastHitMesh,
        phaseColor,
        state: 'future' // 'future' | 'active' | 'past'
      };
      activeHitMesh.userData = { hitType: 'battle', ref: marker };
      pastHitMesh.userData = { hitType: 'battle', ref: marker };

      this.battlesGroup.add(group);
      this.battleMarkers.push(marker);
    }
  }

  initArrows() {
    const headGeoLand = new ConeGeometry(0.56, 1.45, 10);
    headGeoLand.rotateX(Math.PI / 2);

    const headGeoAir = new ConeGeometry(0.72, 1.6, 4);
    headGeoAir.rotateX(Math.PI / 2);

    const runnerGeo = new SphereGeometry(0.32, 10, 10);
    const hitMat = new MeshBasicMaterial({ visible: false });

    for (const arrow of DYNAMIC_ARROWS) {
      const phaseHex = PHASE_META[arrow.phase]?.hex ?? 0x38bdf8;
      let colorHex = phaseHex;
      let baseY = 1.92;
      let arcHeight = 4.2;
      let tubeRadius = 0.22;

      if (arrow.kind === 'air') {
        baseY = 2.05;
        arcHeight = 9.5;
        tubeRadius = 0.14;
      } else if (arrow.kind === 'naval') {
        colorHex = 0x38bdf8;
        baseY = 0.6;
        arcHeight = 2.2;
        tubeRadius = 0.18;
      } else if (arrow.kind === 'withdraw') {
        colorHex = 0xfb923c;
        baseY = 2.0;
        arcHeight = 6.2;
        tubeRadius = 0.13;
      } else if (arrow.kind === 'allied') {
        colorHex = 0xbe123c;
        baseY = 2.02;
        arcHeight = 5.6;
        tubeRadius = 0.15;
      }

      const curve = createArcCurve(arrow.from, arrow.to, arrow.bend, baseY, arcHeight);
      const group = new Group();

      const tubularSegments = 48;
      const radialSegments = 6;
      const tubeGeo = new TubeGeometry(curve, tubularSegments, tubeRadius, radialSegments, false);
      const totalIndexCount = tubeGeo.index ? tubeGeo.index.count : tubeGeo.attributes.position.count;

      const isSolid = arrow.kind === 'land';
      const tubeMat = new MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: AdditiveBlending
      });
      const tubeMesh = new Mesh(tubeGeo, tubeMat);
      tubeMesh.renderOrder = 7;
      group.add(tubeMesh);

      let dashLine = null;
      let dashMat = null;
      let dashVertexCount = 0;
      if (!isSolid) {
        const dashPts = curve.getPoints(56);
        dashVertexCount = dashPts.length;
        const dashGeo = new BufferGeometry().setFromPoints(dashPts);
        dashMat = new LineDashedMaterial({
          color: arrow.kind === 'naval' ? 0xfacc15 : arrow.kind === 'allied' ? 0xf43f5e : colorHex,
          dashSize: arrow.kind === 'air' ? 0.9 : arrow.kind === 'allied' ? 0.85 : 0.7,
          gapSize: arrow.kind === 'withdraw' ? 0.75 : 0.55,
          transparent: true,
          opacity: 0,
          depthWrite: false
        });
        dashLine = new Line(dashGeo, dashMat);
        dashLine.computeLineDistances();
        dashLine.renderOrder = 7;
        group.add(dashLine);
      }

      let dropLine = null;
      let dropMat = null;
      if (arrow.kind === 'air') {
        const endW = svgToWorld(arrow.to.x, arrow.to.y);
        const dropGeo = new BufferGeometry().setFromPoints([
          new Vector3(endW.x, baseY, endW.z),
          new Vector3(endW.x, 1.15, endW.z)
        ]);
        dropMat = new LineBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0
        });
        dropLine = new Line(dropGeo, dropMat);
        group.add(dropLine);
      }

      const headMat = new MeshBasicMaterial({
        color: arrow.kind === 'naval' ? 0xfacc15 : arrow.kind === 'allied' ? 0xf43f5e : colorHex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: AdditiveBlending
      });
      const headMesh = new Mesh(
        arrow.kind === 'air' ? headGeoAir : headGeoLand,
        headMat
      );
      group.add(headMesh);

      const runnerMat = new MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: AdditiveBlending
      });
      const runners = [
        new Mesh(runnerGeo, runnerMat),
        new Mesh(runnerGeo, runnerMat)
      ];
      runners.forEach((r) => group.add(r));

      let disasterRing = null;
      let disasterMat = null;
      if (arrow.disasterAtEnd) {
        const dw = svgToWorld(arrow.disasterAtEnd.x, arrow.disasterAtEnd.y);
        const dGeo = new RingGeometry(1.1, 1.65, 32);
        dGeo.rotateX(-Math.PI / 2);
        disasterMat = new MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0,
          side: DoubleSide,
          depthWrite: false,
          blending: AdditiveBlending
        });
        disasterRing = new Mesh(dGeo, disasterMat);
        disasterRing.position.set(dw.x, 0.9, dw.z);
        group.add(disasterRing);
      }

      const hitGeo = new TubeGeometry(curve, 20, 0.85, 6, false);
      const hitMesh = new Mesh(hitGeo, hitMat);

      const item = {
        kind: 'arrow',
        arrow,
        curve,
        group,
        tubeGeo,
        tubeMesh,
        tubeMat,
        totalIndexCount,
        tubularSegments,
        radialSegments,
        dashLine,
        dashMat,
        dashVertexCount,
        dropLine,
        dropMat,
        headMesh,
        headMat,
        runners,
        runnerMat,
        disasterRing,
        disasterMat,
        hitMesh,
        isSolid,
        baseTubeOpacity: 0,
        baseDashOpacity: 0,
        baseHeadOpacity: 0,
        state: 'hidden', // 'hidden' | 'active' | 'trail'
        progress: 0
      };
      hitMesh.userData = { hitType: 'arrow', ref: item };
      group.add(hitMesh);

      this.arrowsGroup.add(group);
      this.arrowItems.push(item);
    }
  }

  initBars() {
    const basePrismGeo = new BoxGeometry(1.9, 1.0, 1.9);
    basePrismGeo.translate(0, 0.5, 0);

    const capEdgesGeo = new EdgesGeometry(new BoxGeometry(1.96, 0.14, 1.96));
    const basePadGeo = new RingGeometry(1.05, 1.38, 4);
    basePadGeo.rotateX(-Math.PI / 2);
    basePadGeo.rotateY(Math.PI / 4);

    for (const [nationId, geo] of Object.entries(COUNTRIES_GEO)) {
      const w = svgToWorld(geo.label.x, geo.label.y);
      const group = new Group();
      group.position.set(w.x, 1.15, w.z);

      const primaryColor = NATION_COLOR_CACHE.get(nationId) || FALLBACK_CITY_COLOR;
      const mainMat = new MeshStandardMaterial({
        color: primaryColor.clone(),
        emissive: primaryColor.clone(),
        emissiveIntensity: 0.32,
        transparent: true,
        opacity: 0.82,
        roughness: 0.25,
        metalness: 0.2
      });
      const mainMesh = new Mesh(basePrismGeo, mainMat);
      group.add(mainMesh);

      const subMat = new MeshStandardMaterial({
        color: 0xfb923c,
        emissive: 0xf97316,
        emissiveIntensity: 0.38,
        transparent: true,
        opacity: 0.84,
        roughness: 0.28,
        metalness: 0.15
      });
      const subMesh = new Mesh(basePrismGeo, subMat);
      subMesh.visible = false;
      group.add(subMesh);

      const capMat = new LineBasicMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0.72
      });
      const capEdge = new LineSegments(capEdgesGeo, capMat);
      group.add(capEdge);

      const padMat = new MeshBasicMaterial({
        color: primaryColor.clone(),
        transparent: true,
        opacity: 0.45,
        side: DoubleSide,
        depthWrite: false
      });
      const pad = new Mesh(basePadGeo, padMat);
      pad.position.y = 0.05;
      group.add(pad);

      const cas = CASUALTY_BY_ID[nationId] || {
        preWar: 0,
        military: 0,
        civilian: 0,
        total: 0,
        popLossPct: '0%'
      };

      const item = {
        kind: 'bar',
        nationId,
        geo,
        cas,
        density: NATION_DENSITY[nationId] || 0,
        group,
        mainMesh,
        mainMat,
        subMesh,
        subMat,
        capEdge,
        capMat,
        pad,
        padMat,
        currentMainH: 0.01,
        currentSubH: 0.01,
        targetMainH: 0.01,
        targetSubH: 0.01
      };

      mainMesh.userData = { hitType: 'bar', ref: item };
      subMesh.userData = { hitType: 'bar', ref: item };

      this.barsGroup.add(group);
      this.barItems.push(item);
    }
  }

  initPopDots() {
    const count = POP_DOTS.length;
    const positions = new Float32Array(count * 3);
    const deathMonths = new Float32Array(count);
    const seeds = new Float32Array(count);
    const sizes = new Float32Array(count);
    this.popDotPlateKeys = new Array(count);

    for (let i = 0; i < count; i++) {
      const d = POP_DOTS[i];
      const w = svgToWorld(d.x, d.y);
      const plate = this.platesByKey.get(d.plateKey);
      const baseH = plate ? plate.currentHeight : 1.0;

      positions[i * 3] = w.x;
      positions[i * 3 + 1] = baseH + 0.09;
      positions[i * 3 + 2] = w.z;

      deathMonths[i] = Number.isFinite(d.deathMonth) ? d.deathMonth : 999.0;
      seeds[i] = d.seed;
      sizes[i] = d.sizeScale;
      this.popDotPlateKeys[i] = d.plateKey;
    }

    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(positions, 3));
    geo.setAttribute('aDeathMonth', new BufferAttribute(deathMonths, 1));
    geo.setAttribute('aSeed', new BufferAttribute(seeds, 1));
    geo.setAttribute('aSize', new BufferAttribute(sizes, 1));

    const h = this.container.clientHeight || window.innerHeight;
    const mat = new ShaderMaterial({
      uniforms: {
        uMonth: { value: this.month },
        uTime: { value: 0.0 },
        uShowEmbers: { value: this.showPopEmbers ? 1.0 : 0.0 },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uScaleFactor: { value: h * 0.5 }
      },
      vertexShader: `
        attribute float aDeathMonth;
        attribute float aSeed;
        attribute float aSize;
        uniform float uMonth;
        uniform float uTime;
        uniform float uShowEmbers;
        uniform float uPixelRatio;
        uniform float uScaleFactor;
        varying float vState;
        varying float vFlash;
        varying float vSeed;

        void main() {
          vSeed = aSeed;
          float dtDeath = uMonth - aDeathMonth;
          float baseWorldSize = 0.58 * aSize;

          if (dtDeath < 0.0) {
            // 存活：柔和發光紫點帶微幅呼吸
            vState = 0.0;
            vFlash = 0.0;
            float breath = 0.94 + 0.09 * sin(uTime * 1.9 + aSeed * 18.0);
            baseWorldSize *= breath;
          } else if (dtDeath <= 1.2) {
            // 剛熄滅瞬間：先微膨脹綻放猩紅餘燼微光再縮小淡出
            vState = 1.0;
            vFlash = dtDeath / 1.2;
            float pop = vFlash < 0.28
              ? mix(1.0, 1.85, vFlash / 0.28)
              : mix(1.85, 0.56, (vFlash - 0.28) / 0.72);
            baseWorldSize *= pop;
          } else {
            // 已熄滅：冷灰殘燼點或完全消失
            vState = 2.0;
            vFlash = 1.0;
            if (uShowEmbers < 0.5) {
              gl_PointSize = 0.0;
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              return;
            }
            baseWorldSize *= 0.52;
          }

          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          float dist = max(1.0, -mvPosition.z);
          float px = baseWorldSize * (uScaleFactor / dist) * uPixelRatio;
          float maxPx = vState < 1.5 ? 20.0 * uPixelRatio : 7.0 * uPixelRatio;
          float minPx = vState < 0.5 ? 2.4 * uPixelRatio : 1.5 * uPixelRatio;
          gl_PointSize = clamp(px, minPx, maxPx);
        }
      `,
      fragmentShader: `
        uniform float uShowEmbers;
        varying float vState;
        varying float vFlash;
        varying float vSeed;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;

          if (vState < 0.5) {
            // 存活紫點：#a855f7 ~ #c084fc 柔暈＋亮紫核心
            vec3 outerCol = vec3(0.659, 0.333, 0.969);
            vec3 innerCol = vec3(0.753, 0.518, 0.988);
            vec3 coreCol  = vec3(0.953, 0.898, 1.000);
            float halo = smoothstep(0.5, 0.06, d);
            float core = smoothstep(0.26, 0.0, d);
            vec3 col = mix(outerCol, innerCol, 0.35 + 0.5 * vSeed);
            col = mix(col, coreCol, core * 0.65);
            float alpha = pow(halo, 1.35) * 0.78;
            gl_FragColor = vec4(col, alpha);
          } else if (vState < 1.5) {
            // 剛熄滅猩紅餘燼瞬間
            vec3 redCol = vec3(0.937, 0.267, 0.267);
            vec3 hotCol = vec3(1.000, 0.620, 0.320);
            float halo = smoothstep(0.5, 0.04, d);
            float core = smoothstep(0.25, 0.0, d);
            vec3 col = mix(redCol, hotCol, core * (1.0 - vFlash * 0.7));
            float fade = 1.0 - smoothstep(0.2, 1.0, vFlash);
            float alpha = halo * (0.28 + 0.72 * fade);
            gl_FragColor = vec4(col, alpha);
          } else {
            // 冷灰殘燼點
            if (uShowEmbers < 0.5) discard;
            float halo = smoothstep(0.5, 0.08, d);
            vec3 ashCol = vec3(0.42, 0.47, 0.56);
            float alpha = halo * 0.19;
            gl_FragColor = vec4(ashCol, alpha);
          }
        }
      `,
      transparent: true,
      depthWrite: false,
      depthTest: true
    });

    this.popDotsGeo = geo;
    this.popDotsMat = mat;
    this.popDotsMesh = new Points(geo, mat);
    this.popDotsMesh.renderOrder = 6;
    this.popDotsMesh.frustumCulled = false;
    this.popDotsGroup.add(this.popDotsMesh);
  }

  getTerrainSurfaceOffset(plateKey, svgCoords) {
    if (!this.layers.terrain || !this.terrainGroup?.visible || !this.terrainRelief || !plateKey || !svgCoords) {
      return 0;
    }
    const cl = this.terrainRelief.clusterByPlate?.get(plateKey);
    const sy = cl ? cl.mesh.scale.y : 1.0;
    return this.terrainRelief.sampleHeight(plateKey, svgCoords.x, svgCoords.y) * sy;
  }

  getAnyTerrainSurfaceOffset(svgCoords) {
    if (!this.layers.terrain || !this.terrainGroup?.visible || !this.terrainRelief || !svgCoords) {
      return 0;
    }
    let best = 0;
    const clusters = this.terrainRelief.clusters;
    for (let i = 0; i < clusters.length; i++) {
      const cl = clusters[i];
      const h = this.terrainRelief.sampleHeight(cl.plateKey, svgCoords.x, svgCoords.y) * cl.mesh.scale.y;
      if (h > best) {
        best = h;
      }
    }
    return best;
  }

  sampleFrontlineBaseY(svgCoords, fallbackY, extraLift) {
    const terrainOff = this.getAnyTerrainSurfaceOffset(svgCoords);
    if (terrainOff <= 0.02) return fallbackY;
    const pk = findContainingPlateKey(svgCoords);
    const plate = pk ? this.platesByKey.get(pk) : null;
    const baseH = plate ? Math.max(plate.currentHeight, plate.targetHeight) : 1.0;
    return Math.max(fallbackY, baseH + terrainOff + extraLift);
  }

  updateFrontlineRibbons(eastPts, westPts) {
    const sampleCoreY = (pt) => this.sampleFrontlineBaseY(pt, 1.46, 0.14);
    const sampleGlowY = (pt) => this.sampleFrontlineBaseY(pt, 1.43, 0.11);
    for (const fl of this.frontlineItems) {
      const pts = fl.id === 'east' ? eastPts : westPts;
      const onLandFlags = pts.map((p) => isPointOnEastLand(p));
      updateClippedRibbon(fl.coreGeo, pts, onLandFlags, fl.sampleCount, 0.17, 1.46, sampleCoreY);
      updateClippedRibbon(fl.glowGeo, pts, onLandFlags, fl.sampleCount, 0.46, 1.43, sampleGlowY);
    }
  }

  updatePopDotsHeights() {
    if (!this.popDotsGeo || !this.popDotPlateKeys) return;
    const posArr = this.popDotsGeo.attributes.position.array;
    const count = this.popDotPlateKeys.length;
    for (let i = 0; i < count; i++) {
      const pk = this.popDotPlateKeys[i];
      const plate = this.platesByKey.get(pk);
      const sx = posArr[i * 3] / MAP_SCALE + MAP_WIDTH * 0.5;
      const sz = posArr[i * 3 + 2] / MAP_SCALE + MAP_HEIGHT * 0.5;
      const relief = this.getTerrainSurfaceOffset(pk, { x: sx, y: sz });
      posArr[i * 3 + 1] = (plate ? plate.currentHeight : 1.0) + relief + 0.09;
    }
    this.popDotsGeo.attributes.position.needsUpdate = true;
  }

  setPopDotsEmbers(enabled) {
    this.showPopEmbers = Boolean(enabled);
    if (this.popDotsMat) {
      this.popDotsMat.uniforms.uShowEmbers.value = this.showPopEmbers ? 1.0 : 0.0;
    }
  }

  initControls() {
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const aspect = w / Math.max(h, 1);
    this.controls.target.copy(DEFAULT_TARGET);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.enableRotate = true;
    this.controls.enableZoom = true;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = false;
    this.controls.minPolarAngle = 0.02;
    this.controls.maxPolarAngle = Math.PI * 0.44;
    this.controls.minDistance = 20;
    this.controls.maxDistance = aspect < 1.0 ? 235 : 155;
    this.controls.mouseButtons = {
      LEFT: MOUSE.ROTATE,
      MIDDLE: MOUSE.DOLLY,
      RIGHT: MOUSE.PAN
    };
    this.controls.touches = {
      ONE: TOUCH.ROTATE,
      TWO: TOUCH.DOLLY_PAN
    };
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.cameraAnim = null;
      this.tourDrift = null;
      this.isOrbitDragging = true;
      this.renderer.domElement.style.cursor = 'grabbing';
      this.callbacks.onUserCameraControl?.();
      if (this.hovered) {
        this.hovered = null;
        this.callbacks.onHover?.(null, 0, 0);
      }
    });

    this.controls.addEventListener('end', () => {
      this.isOrbitDragging = false;
      this.renderer.domElement.style.cursor = 'grab';
    });
  }

  bindEvents() {
    const dom = this.renderer.domElement;
    this._suppressContextMenuUntil = 0;

    this.onResize = () => {
      if (this.disposed) return;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const aspect = w / Math.max(h, 1);
      const pose = this.getResponsiveDefaultPose(w, h);
      this.camera.fov = pose.fov;
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
      if (this.controls) {
        this.controls.maxDistance = aspect < 1.0 ? 235 : 155;
      }
      this.renderer.setSize(w, h);
      if (this.popDotsMat) {
        this.popDotsMat.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
        this.popDotsMat.uniforms.uScaleFactor.value = h * 0.5;
      }
    };
    window.addEventListener('resize', this.onResize);

    this.onPointerMove = (e) => {
      if (e.target !== dom) {
        if (this.hovered) {
          this.hovered = null;
          this.callbacks.onHover?.(null, 0, 0);
        }
        return;
      }

      if (this.pointerDownPos) {
        const moveThresh = e.pointerType === 'touch' ? 14 : 6;
        const d = Math.hypot(
          e.clientX - this.pointerDownPos.x,
          e.clientY - this.pointerDownPos.y
        );
        if (d > moveThresh) this.pointerDownMoved = true;
      }

      if (this.rightDownPos) {
        const dr = Math.hypot(
          e.clientX - this.rightDownPos.x,
          e.clientY - this.rightDownPos.y
        );
        if (dr > 6) this.rightDownMoved = true;
      }

      // 觸控滑動不觸發懸停 Tooltip，避免浮動提示框卡死在手指點擊處
      if (e.pointerType === 'touch') {
        if (this.hovered) {
          this.hovered = null;
          this.callbacks.onHover?.(null, 0, 0);
        }
        return;
      }

      // 拖曳旋轉或平移視角時暫停 Raycasting 避免掉幀
      if (this.isOrbitDragging || e.buttons !== 0) {
        dom.style.cursor = 'grabbing';
        if (this.hovered) {
          this.hovered = null;
          this.callbacks.onHover?.(null, 0, 0);
        }
        return;
      }

      const rect = dom.getBoundingClientRect();
      this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (this.measureMode) {
        dom.style.cursor = 'crosshair';
        if (this.hovered) {
          this.hovered = null;
          this.callbacks.onHover?.(null, 0, 0);
        }
        this.measureHoverPt = this.sampleMeasurePointFromNdc();
        this.syncMeasureGeometry();
        this.callbacks.onMeasureChange?.(this.getMeasureState());
        return;
      }

      const hit = this.pickInteractive();
      const prevKey = this.hovered?.key || null;
      const nextKey = hit?.key || null;

      if (prevKey !== nextKey || hit) {
        this.hovered = hit;
        dom.style.cursor = hit ? 'pointer' : 'grab';
        this.callbacks.onHover?.(hit, e.clientX, e.clientY);
      }
    };

    this.onPointerDown = (e) => {
      if (e.target !== dom) return;
      if (e.pointerType === 'mouse') {
        this.activePointers.clear();
        this.wasMultiTouch = false;
        this.activePointers.add(e.pointerId);
      } else {
        this.activePointers.add(e.pointerId);
        if (this.activePointers.size > 1) {
          this.wasMultiTouch = true;
          this.pointerDownPos = null;
          return;
        }
      }
      if (e.button === 0 || e.pointerType === 'touch') {
        this.pointerDownPos = { x: e.clientX, y: e.clientY };
        this.pointerDownMoved = false;
      } else if (e.button === 2) {
        this.rightDownPos = { x: e.clientX, y: e.clientY };
        this.rightDownMoved = false;
        this._suppressContextMenuUntil = performance.now() + 600;
      }
    };

    this.onPointerCancel = (e) => {
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size === 0) {
        this.wasMultiTouch = false;
      }
      this.pointerDownPos = null;
      this.rightDownPos = null;
    };

    this.onPointerUp = (e) => {
      this.activePointers.delete(e.pointerId);
      const multiTouchGesture = this.wasMultiTouch;
      if (this.activePointers.size === 0) {
        this.wasMultiTouch = false;
      }
      if (e.target !== dom) {
        this.pointerDownPos = null;
        this.rightDownPos = null;
        return;
      }
      if (e.button === 2) {
        const wasRightClick = this.rightDownPos && !this.rightDownMoved;
        this.rightDownPos = null;
        if (wasRightClick && this.measureMode) {
          this.clearMeasure();
        }
        return;
      }

      if (multiTouchGesture) {
        this.pointerDownPos = null;
        return;
      }

      const wasClick = (e.button === 0 || e.pointerType === 'touch') && this.pointerDownPos && !this.pointerDownMoved;
      this.pointerDownPos = null;
      if (!wasClick) return;

      const rect = dom.getBoundingClientRect();
      this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (this.measureMode) {
        const pt = this.sampleMeasurePointFromNdc();
        if (pt && this.measurePoints.length < MAX_MEASURE_POINTS) {
          this.measurePoints.push(pt);
          this.measureHoverPt = pt;
          this.syncMeasureGeometry();
          this.callbacks.onMeasureChange?.(this.getMeasureState());
        }
        return;
      }

      const hit = this.pickInteractive();
      if (this.wargameMode) {
        if (hit?.type === 'wgUnit') {
          this.callbacks.onWargameUnitClick?.(hit.unitId, e.clientX, e.clientY);
        } else if (hit?.type === 'wgCity') {
          this.callbacks.onWargameCityClick?.(hit.cityId, e.clientX, e.clientY);
        } else {
          this.callbacks.onWargameEmptyClick?.();
        }
        return;
      }
      if (this.gameMode) {
        if (hit?.type === 'gameUnit') {
          this.callbacks.onGameUnitSelect?.(hit.unitId, e.clientX, e.clientY);
        } else if (hit?.type === 'gameEnemyIntent') {
          this.focusOnSvgCoords(hit.intent.targetCoords);
          this.callbacks.onGameTargetSelect?.(hit.intent.targetId, e.clientX, e.clientY);
        } else if (hit?.type === 'gameTheater') {
          this.callbacks.onGameTargetSelect?.(hit.theaterId, e.clientX, e.clientY);
        } else {
          this.callbacks.onGameEmptyClick?.();
        }
        return;
      }
      this.selected = hit;
      this.callbacks.onSelect?.(hit);
    };

    this.onPointerLeave = () => {
      if (this.hovered) {
        this.hovered = null;
        this.callbacks.onHover?.(null, 0, 0);
      }
    };

    // 跨 HUD 拖曳／失焦防護：避免右鍵拖出畫布後彈出右鍵選單或殘留指標狀態
    this.onWindowPointerMove = (e) => {
      if (this.rightDownPos) {
        const dr = Math.hypot(
          e.clientX - this.rightDownPos.x,
          e.clientY - this.rightDownPos.y
        );
        if (dr > 6) {
          this.rightDownMoved = true;
          this._suppressContextMenuUntil = performance.now() + 600;
        }
      }
    };

    this.onWindowContextMenu = (e) => {
      if (
        e.target === dom ||
        this.rightDownPos ||
        this.isOrbitDragging ||
        performance.now() < this._suppressContextMenuUntil
      ) {
        e.preventDefault();
      }
    };

    this.onWindowPointerEnd = (e) => {
      if (e.target === dom) return;
      if (this.rightDownPos && (e.button === 2 || this.rightDownMoved)) {
        this._suppressContextMenuUntil = performance.now() + 450;
      }
      this.activePointers.delete(e.pointerId);
      if (e.pointerType === 'mouse' || this.activePointers.size === 0) {
        this.activePointers.clear();
        this.wasMultiTouch = false;
        this.pointerDownPos = null;
        this.rightDownPos = null;
        this.isOrbitDragging = false;
      }
    };

    this.onWindowBlur = () => {
      this.activePointers.clear();
      this.wasMultiTouch = false;
      this.pointerDownPos = null;
      this.rightDownPos = null;
      this.isOrbitDragging = false;
      dom.style.cursor = 'grab';
    };

    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointercancel', this.onPointerCancel);
    dom.addEventListener('pointerleave', this.onPointerLeave);
    window.addEventListener('pointermove', this.onWindowPointerMove);
    window.addEventListener('pointerup', this.onWindowPointerEnd);
    window.addEventListener('pointercancel', this.onWindowPointerEnd);
    window.addEventListener('contextmenu', this.onWindowContextMenu, true);
    window.addEventListener('blur', this.onWindowBlur);
  }

  pickInteractive() {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    // v4.0 東大陸輕戰棋點擊偵測：立體棋子 > 22 城圓環
    if (this.wargameMode) {
      const unitTargets = [];
      for (const node of this.wgUnitNodes.values()) {
        if (node.group.visible && node.hitMesh) unitTargets.push(node.hitMesh);
      }
      if (unitTargets.length > 0) {
        const uHits = this.raycaster.intersectObjects(unitTargets, false);
        if (uHits.length > 0) {
          const ref = uHits[0].object.userData.ref;
          return {
            type: 'wgUnit',
            key: `wgUnit:${ref.id}`,
            unitId: ref.id,
            cityId: ref.data?.cityId,
            unit: ref.data
          };
        }
      }
      const cityTargets = this.wgCityNodes.map((n) => n.hitMesh);
      if (cityTargets.length > 0) {
        const cHits = this.raycaster.intersectObjects(cityTargets, false);
        if (cHits.length > 0) {
          const ref = cHits[0].object.userData.ref;
          return {
            type: 'wgCity',
            key: `wgCity:${ref.id}`,
            cityId: ref.id,
            city: ref.data
          };
        }
      }
      return null;
    }

    // 遊戲模式專屬點擊偵測：己方 3D 軍團棋子 > 敵軍意圖棋標 > 12 戰區／4 本土節點
    if (this.gameMode) {
      const unitTargets = this.gameUnitNodes.filter((n) => n.group.visible).map((n) => n.hitMesh);
      if (unitTargets.length > 0) {
        const uHits = this.raycaster.intersectObjects(unitTargets, false);
        if (uHits.length > 0) {
          const ref = uHits[0].object.userData.ref;
          return {
            type: 'gameUnit',
            key: `gameUnit:${ref.id}`,
            unitId: ref.id,
            unit: ref.data
          };
        }
      }
      const intentTargets = this.gameEnemyIntentItems.filter((x) => x.hitMesh).map((x) => x.hitMesh);
      if (intentTargets.length > 0) {
        const iHits = this.raycaster.intersectObjects(intentTargets, false);
        if (iHits.length > 0) {
          const ref = iHits[0].object.userData.ref;
          return {
            type: 'gameEnemyIntent',
            key: `gameEnemyIntent:${ref.id}`,
            intentId: ref.id,
            intent: ref.data
          };
        }
      }
      const nodeTargets = [
        ...this.gameTheaterNodes.map((n) => n.hitMesh),
        ...this.gameHomeNodes.map((n) => n.hitMesh)
      ];
      if (nodeTargets.length > 0) {
        const hits = this.raycaster.intersectObjects(nodeTargets, false);
        if (hits.length > 0) {
          const ref = hits[0].object.userData.ref;
          return {
            type: 'gameTheater',
            key: `gameTheater:${ref.id}`,
            theaterId: ref.id,
            theater: ref.data
          };
        }
      }
      return null;
    }

    // 優先序：1. 活躍主要戰役 > 2. 城市錨點 > 3. 戰略資源節點 > 4. 活躍鐵路斷點 & 活躍次級戰場 >
    //         5. 魔族聚居區（僅族群模式） > 6. 已結束主要／次級戰場 > 7. 3D 柱狀圖 > 8. 攻勢弧線 > 9. 戰略鐵路 > 10. 國家板塊
    if (this.layers.battles) {
      const activeTargets = this.battleMarkers
        .filter((b) => b.state === 'active')
        .map((b) => b.activeHitMesh);
      if (activeTargets.length > 0) {
        const hits = this.raycaster.intersectObjects(activeTargets, false);
        if (hits.length > 0) {
          const ref = hits[0].object.userData.ref;
          return {
            type: 'battle',
            key: `battle:${ref.battle.id}`,
            battle: ref.battle,
            state: ref.state
          };
        }
      }
    }

    if (this.layers.cities) {
      const cityTargets = this.cityMarkers.map((c) => c.hitMesh);
      const hits = this.raycaster.intersectObjects(cityTargets, false);
      if (hits.length > 0) {
        const ref = hits[0].object.userData.ref;
        return {
          type: 'city',
          key: `city:${ref.city.id}`,
          city: ref.city,
          owner: ref.owner
        };
      }
    }

    if (this.layers.resources) {
      const resTargets = this.resourceMarkers.map((r) => r.hitMesh);
      if (resTargets.length > 0) {
        const hits = this.raycaster.intersectObjects(resTargets, false);
        if (hits.length > 0) {
          const ref = hits[0].object.userData.ref;
          return {
            type: 'resource',
            key: `resource:${ref.resource.id}`,
            resource: ref.resource,
            seized: ref.seized,
            controller: ref.controller,
            statusLabel: ref.statusLabel
          };
        }
      }
    }

    if (this.layers.railways) {
      const activeDisruptTargets = this.railDisruptionMarkers
        .filter((d) => d.active)
        .map((d) => d.hitMesh);
      if (activeDisruptTargets.length > 0) {
        const hits = this.raycaster.intersectObjects(activeDisruptTargets, false);
        if (hits.length > 0) {
          const ref = hits[0].object.userData.ref;
          return {
            type: 'railDisruption',
            key: `railDisruption:${ref.disruption.id}`,
            disruption: ref.disruption
          };
        }
      }
    }

    if (this.layers.minorBattles) {
      const activeMinorTargets = this.minorBattleMarkers
        .filter((m) => m.state === 'active')
        .map((m) => m.activeHitMesh);
      if (activeMinorTargets.length > 0) {
        const hits = this.raycaster.intersectObjects(activeMinorTargets, false);
        if (hits.length > 0) {
          const ref = hits[0].object.userData.ref;
          return {
            type: 'minorBattle',
            key: `minorBattle:${ref.minorBattle.id}`,
            minorBattle: ref.minorBattle,
            state: ref.state
          };
        }
      }
    }

    if (this.mapMode === 'ethnic' && this.layers.territories) {
      const demonTargets = this.demonZoneMarkers.map((d) => d.hitMesh);
      if (demonTargets.length > 0) {
        const hits = this.raycaster.intersectObjects(demonTargets, false);
        if (hits.length > 0) {
          const ref = hits[0].object.userData.ref;
          return {
            type: 'demonZone',
            key: `demonZone:${ref.zone.id}`,
            zone: ref.zone
          };
        }
      }
    }

    const pastTargets = [];
    if (this.layers.battles) {
      for (const b of this.battleMarkers) {
        if (b.state === 'past') pastTargets.push(b.pastHitMesh);
      }
    }
    if (this.layers.minorBattles) {
      for (const m of this.minorBattleMarkers) {
        if (m.state === 'recent') pastTargets.push(m.recentHitMesh);
      }
    }
    if (pastTargets.length > 0) {
      const hits = this.raycaster.intersectObjects(pastTargets, false);
      if (hits.length > 0) {
        const ud = hits[0].object.userData;
        if (ud.hitType === 'battle') {
          return {
            type: 'battle',
            key: `battle:${ud.ref.battle.id}`,
            battle: ud.ref.battle,
            state: ud.ref.state
          };
        }
        return {
          type: 'minorBattle',
          key: `minorBattle:${ud.ref.minorBattle.id}`,
          minorBattle: ud.ref.minorBattle,
          state: ud.ref.state
        };
      }
    }

    if (this.layers.bars) {
      const barTargets = [];
      for (const b of this.barItems) {
        if (b.mainMesh.visible) barTargets.push(b.mainMesh);
        if (b.subMesh.visible) barTargets.push(b.subMesh);
      }
      const hits = this.raycaster.intersectObjects(barTargets, false);
      if (hits.length > 0) {
        const ref = hits[0].object.userData.ref;
        return {
          type: 'nation',
          key: `nation:${ref.nationId}`,
          nationId: ref.nationId,
          fromBar: true,
          barMode: this.barMode
        };
      }
    }

    if (this.layers.arrows) {
      const arrowTargets = this.arrowItems
        .filter((a) => a.state !== 'hidden')
        .map((a) => a.hitMesh);
      if (arrowTargets.length > 0) {
        const hits = this.raycaster.intersectObjects(arrowTargets, false);
        if (hits.length > 0) {
          const ref = hits[0].object.userData.ref;
          return {
            type: 'arrow',
            key: `arrow:${ref.arrow.id}`,
            arrow: ref.arrow,
            state: ref.state
          };
        }
      }
    }

    if (this.layers.railways) {
      const railTargets = this.railwaySegments.map((s) => s.hitMesh);
      if (railTargets.length > 0) {
        const hits = this.raycaster.intersectObjects(railTargets, false);
        if (hits.length > 0) {
          const ref = hits[0].object.userData.ref;
          return {
            type: 'railway',
            key: `railway:${ref.railway.id}:${ref.segment.id}`,
            railway: ref.railway,
            segment: ref.segment,
            disrupted: ref.disrupted
          };
        }
      }
    }

    if (this.layers.territories) {
      const plateTargets = this.plates.map((p) => p.mesh);
      const hits = this.raycaster.intersectObjects(plateTargets, false);
      if (hits.length > 0) {
        const ref = hits[0].object.userData.ref;
        return {
          type: 'nation',
          key: `nation:${ref.nationId}`,
          nationId: ref.nationId,
          pathIndex: ref.pathIndex,
          status: ref.status,
          statusLabel: ref.statusLabel
        };
      }
    }

    return null;
  }

  updatePlateVisuals() {
    if (this.gameMode || this.wargameMode) return;
    const mode = this.mapMode;

    // 同步動態佔領斜線遮罩透明度與魔族聚居區可見性
    if (mode === 'political') {
      this.occOverlayMat.opacity = 1.0;
    } else if (mode === 'factions') {
      this.occOverlayMat.opacity = 0.78;
    } else {
      this.occOverlayMat.opacity = 0.0;
    }
    const showOverlay = mode === 'political' || mode === 'factions';
    this.demonZonesGroup.visible = this.layers.territories && mode === 'ethnic';

    for (const plate of this.plates) {
      const st = getPlateStatusAtMonth(plate.nationId, plate.pathIndex, this.month);
      plate.status = st.status;
      plate.statusLabel = st.label;
      plate.targetHeight = st.targetHeight + getTerrainPlateBonus(plate.nationId, this.layers.terrain);

      if (plate.overlayMesh) {
        plate.overlayMesh.visible = showOverlay;
      }

      if (mode === 'factions') {
        const fac = getNationFactionAtMonth(plate.nationId, this.month);
        const palette = FACTION_COLOR_CACHE.get(fac.id) || FACTION_COLOR_CACHE.get('coalition');
        plate.targetTopColor.copy(palette.top);
        plate.targetEdgeColor.copy(palette.edge);
        plate.targetEdgeOpacity = plate.nationId === 'lianggusi' || st.status === 'occupied' ? 0.92 : 0.7;
      } else if (mode === 'ethnic') {
        const eth = getNationEthnicGroup(plate.nationId);
        const palette = ETHNIC_COLOR_CACHE.get(eth.id) || ETHNIC_COLOR_CACHE.get('fed_north');
        plate.targetTopColor.copy(palette.top);
        plate.targetEdgeColor.copy(palette.edge);
        plate.targetEdgeOpacity = 0.76;
      } else if (mode === 'casualty') {
        const effPct = getNationEffectiveLossPct(plate.nationId, this.month);
        applyCasualtyHeatColor(effPct, plate.targetTopColor, plate.targetEdgeColor);
        plate.targetEdgeOpacity = effPct >= 30 ? 0.92 : 0.68;
      } else {
        // political（100% 維持 v1.2 表現）
        if (st.status === 'core') {
          plate.targetTopColor.copy(CORE_COLOR);
          plate.targetEdgeColor.copy(CORE_EDGE);
          plate.targetEdgeOpacity = 0.94;
        } else if (st.status === 'occupied') {
          plate.targetTopColor.copy(plate.usesPartialOverlay ? plate.baseTopColor : OCCUPIED_CRIMSON);
          plate.targetEdgeColor.copy(OCCUPIED_EDGE);
          plate.targetEdgeOpacity = 0.9;
        } else if (st.status === 'contested') {
          plate.targetTopColor.copy(plate.baseTopColor);
          if (!plate.usesPartialOverlay) plate.targetTopColor.lerp(CONTESTED_MIX, 0.56);
          plate.targetEdgeColor.copy(plate.baseEdgeColor).lerp(CONTESTED_EDGE_ORANGE, 0.55);
          plate.targetEdgeOpacity = 0.82;
        } else if (st.status === 'raided') {
          plate.targetTopColor.copy(plate.baseTopColor);
          if (!plate.usesPartialOverlay) plate.targetTopColor.lerp(RAIDED_AMBER, 0.62);
          plate.targetEdgeColor.copy(RAIDED_EDGE_AMBER);
          plate.targetEdgeOpacity = 0.92;
        } else if (st.status === 'ceded-partial') {
          plate.targetTopColor.copy(plate.baseTopColor);
          if (!plate.usesPartialOverlay) plate.targetTopColor.lerp(CEDED_BROWN, 0.35);
          plate.targetEdgeColor.copy(CEDED_EDGE);
          plate.targetEdgeOpacity = 0.88;
        } else {
          plate.targetTopColor.copy(plate.baseTopColor);
          plate.targetEdgeColor.copy(plate.baseEdgeColor);
          plate.targetEdgeOpacity = 0.58;
        }
      }
    }
  }

  setMapMode(mode) {
    if (!mode || this.mapMode === mode) return;
    this.mapMode = mode;
    this.updatePlateVisuals();
  }

  setMonth(month) {
    this.month = Math.max(0, Math.min(72, month));
    if (this.gameMode || this.wargameMode) return;
    const phaseId = getPhaseForMonth(this.month);
    const phaseMeta = PHASE_META[phaseId];

    // 1. 依當前濾鏡模式更新國家板塊控制權目標色與目標高度（零 new Color()）
    this.updatePlateVisuals();

    // 2. 更新東／西雙層貼地戰線光帶（含陸地多邊形裁切，嚴禁跨海懸空）
    const eastPts = interpolateFrontline(PREPARED_FRONTLINES.east, this.month);
    const westPts = interpolateFrontline(PREPARED_FRONTLINES.west, this.month);
    this._activeEastPts = eastPts;
    this._activeWestPts = westPts;
    this._activeTroopLabels = this.month > 0
      ? getActiveTroopLabelsAtMonth(this.month, eastPts, westPts)
      : [];
    const showFrontline = this.month > 0 && this.layers.territories;
    const sampleCoreY = (pt) => this.sampleFrontlineBaseY(pt, 1.46, 0.14);
    const sampleGlowY = (pt) => this.sampleFrontlineBaseY(pt, 1.43, 0.11);
    for (const fl of this.frontlineItems) {
      const pts = fl.id === 'east' ? eastPts : westPts;
      const onLandFlags = pts.map((p) => isPointOnEastLand(p));
      const anyVisibleSeg = onLandFlags.some((flag, i) => i < onLandFlags.length - 1 && flag && onLandFlags[i + 1]);

      updateClippedRibbon(fl.coreGeo, pts, onLandFlags, fl.sampleCount, 0.17, 1.46, sampleCoreY);
      updateClippedRibbon(fl.glowGeo, pts, onLandFlags, fl.sampleCount, 0.46, 1.43, sampleGlowY);

      const vis = showFrontline && anyVisibleSeg;
      fl.coreMat.color.setHex(phaseMeta.hex);
      fl.glowMat.color.setHex(phaseMeta.hex);
      fl.coreMat.opacity = vis ? 0.94 : 0;
      fl.glowMat.opacity = vis ? 0.28 : 0;
      fl.coreMesh.visible = vis;
      fl.glowMesh.visible = vis;
    }

    // 2b. 更新動態局部佔領遮罩貼圖
    if (Math.abs(this.month - this._lastOccMonth) >= 0.05 || this._lastOccMonth < 0) {
      this._lastOccMonth = this.month;
      this.updateOccupationTexture(this.month, eastPts, westPts);
    }

    for (const sr of this.specialRings) {
      sr.active = this.month > 0 && sr.checkFn(this.month);
      if (!sr.active) sr.mat.opacity = 0;
    }

    // 3. 更新城市控制權顏色（使用預快取顏色）
    for (const cm of this.cityMarkers) {
      const newOwner = getCityOwnerAtMonth(cm.city, this.month);
      cm.owner = newOwner;
      const ev = getCityLastEventAtMonth(cm.city, this.month);
      cm.lastEventMonth = ev ? ev.month : -999;
      const c = NATION_COLOR_CACHE.get(newOwner) || FALLBACK_CITY_COLOR;
      cm.coreMat.color.copy(c);
      cm.coreMat.emissive.copy(c);
      if (cm.ringMat) cm.ringMat.color.copy(c);
    }

    // 3b. 更新戰略資源節點易手狀態（進入兩姑寺佔領區時亮警戒紅環）
    for (const rm of this.resourceMarkers) {
      const st = getResourceStatusAtMonth(rm.resource, this.month);
      rm.seized = st.seized;
      rm.controller = st.controller;
      rm.statusLabel = st.statusLabel;
      rm.ringMat.color.copy(st.seized ? RESOURCE_ALERT_RED : rm.baseColor);
      rm.ringMat.opacity = st.seized ? 0.88 : 0.52;
      rm.alertRing.visible = st.seized;
      if (!st.seized) rm.alertMat.opacity = 0;
    }

    // 3c. 更新戰略鐵路段斷裂狀態與斷點紅色「✕」標記
    for (const seg of this.railwaySegments) {
      const activeList = getActiveDisruptionsForSegment(seg.railway.id, seg.segment.id, this.month);
      const disrupted = activeList.length > 0;
      seg.disrupted = disrupted;
      seg.bedMat.color.copy(disrupted ? RAIL_BED_DISRUPT : RAIL_BED_NORMAL);
      seg.dashMat.color.copy(disrupted ? RAIL_DASH_DISRUPT : seg.normalDashColor);
      seg.dashMat.opacity = disrupted ? 0.98 : 0.9;
    }
    for (const dm of this.railDisruptionMarkers) {
      dm.active = isDisruptionActiveAtMonth(dm.disruption, this.month);
      dm.group.visible = dm.active;
    }

    // 4. 更新主要戰役狀態（活躍光柱 vs 過去貼地遺址 vs 未來隱藏）
    for (const bm of this.battleMarkers) {
      if (this.month >= bm.battle.startMonth && this.month <= bm.battle.endMonth) {
        bm.state = 'active';
        bm.group.visible = true;
        bm.beam.visible = true;
        bm.ring1.visible = true;
        bm.ring2.visible = true;
        bm.core.visible = true;
        bm.ruin.visible = false;
        bm.activeHitMesh.visible = true;
        bm.pastHitMesh.visible = false;
      } else if (this.month > bm.battle.endMonth) {
        bm.state = 'past';
        bm.group.visible = true;
        bm.beam.visible = false;
        bm.ring1.visible = false;
        bm.ring2.visible = false;
        bm.core.visible = false;
        bm.ruin.visible = true;
        bm.ruinMat.opacity = 0.36;
        bm.activeHitMesh.visible = false;
        bm.pastHitMesh.visible = true;
      } else {
        bm.state = 'future';
        bm.group.visible = false;
        bm.activeHitMesh.visible = false;
        bm.pastHitMesh.visible = false;
      }
    }

    // 4b. 更新次級戰場狀態（活躍脈動火花 vs 同階段／12 月內低調小標點 vs 隱藏）
    for (const mm of this.minorBattleMarkers) {
      const st = getMinorBattleStateAtMonth(mm.minorBattle, this.month);
      mm.state = st;
      if (st === 'active') {
        mm.group.visible = true;
        mm.spark.visible = true;
        mm.crossGroup.visible = true;
        mm.sparkMat.opacity = 0.94;
        mm.crossMat.opacity = 0.78;
        mm.activeHitMesh.visible = true;
        mm.recentHitMesh.visible = false;
      } else if (st === 'recent') {
        mm.group.visible = true;
        mm.spark.visible = true;
        mm.crossGroup.visible = false;
        mm.spark.scale.set(0.66, 0.85, 0.66);
        mm.spark.position.y = 0.2;
        mm.sparkMat.opacity = 0.42;
        mm.crossMat.opacity = 0;
        mm.activeHitMesh.visible = false;
        mm.recentHitMesh.visible = true;
      } else {
        mm.group.visible = false;
        mm.activeHitMesh.visible = false;
        mm.recentHitMesh.visible = false;
      }
    }

    // 5. 更新攻勢弧線進度（含虛線同步截斷）與預設透明度
    for (const ai of this.arrowItems) {
      const { arrow } = ai;
      if (this.month <= 0 || this.month < arrow.startMonth) {
        ai.state = 'hidden';
        ai.group.visible = false;
        continue;
      }

      if (this.month <= arrow.endMonth) {
        ai.state = 'active';
        ai.group.visible = true;
        const span = Math.max(arrow.endMonth - arrow.startMonth, 0.5);
        ai.progress = Math.min(1, Math.max(0.18, (this.month - arrow.startMonth) / span));
      } else if (
        arrow.phase === phaseId ||
        arrow.kind === 'naval' ||
        (arrow.disasterAtEnd && this.month >= arrow.disasterAtEnd.month)
      ) {
        ai.state = 'trail';
        ai.group.visible = true;
        ai.progress = 1.0;
      } else {
        ai.state = 'hidden';
        ai.group.visible = false;
        continue;
      }

      const drawSegs = Math.max(2, Math.floor(ai.tubularSegments * ai.progress));
      const idxPerSeg = ai.radialSegments * 6;
      const drawCount = Math.min(ai.totalIndexCount, drawSegs * idxPerSeg);
      ai.tubeGeo.setDrawRange(0, drawCount);

      if (ai.dashLine) {
        const dashDraw = Math.max(2, Math.min(ai.dashVertexCount, Math.round(ai.dashVertexCount * ai.progress) + 1));
        ai.dashLine.geometry.setDrawRange(0, dashDraw);
      }

      const isTrail = ai.state === 'trail';
      ai.baseTubeOpacity = ai.isSolid
        ? (isTrail ? 0.22 : 0.72)
        : (isTrail ? 0.1 : 0.28);
      ai.baseDashOpacity = isTrail ? 0.22 : 0.88;
      ai.baseHeadOpacity = isTrail ? 0.26 : 0.92;

      ai.tubeMat.opacity = ai.baseTubeOpacity;
      if (ai.dashMat) {
        ai.dashMat.opacity = ai.baseDashOpacity;
      }
      if (ai.dropMat) {
        if (ai.progress < 0.85) {
          ai.dropMat.opacity = 0;
        } else {
          const dropFade = Math.min(1, (ai.progress - 0.85) / 0.15);
          ai.dropMat.opacity = (isTrail ? 0.12 : 0.58) * dropFade;
        }
      }

      ai.curve.getPointAt(ai.progress, this._arrowPt);
      ai.curve.getTangentAt(ai.progress, this._arrowTan);
      ai.headMesh.position.copy(this._arrowPt);
      ai.headMesh.lookAt(
        this._arrowPt.x + this._arrowTan.x,
        this._arrowPt.y + this._arrowTan.y,
        this._arrowPt.z + this._arrowTan.z
      );
      ai.headMat.opacity = ai.baseHeadOpacity;
      ai.runnerMat.opacity = isTrail ? 0.0 : 0.95;

      if (ai.disasterRing && arrow.disasterAtEnd) {
        const showDisaster = this.month >= arrow.disasterAtEnd.month;
        ai.disasterRing.visible = showDisaster;
        if (!showDisaster) ai.disasterMat.opacity = 0;
      }
    }

    // 6. 重新計算 3D 人口／傷亡／密度柱目標高度並同步紫點時間軸 uniform
    this.updateBarTargets();
    if (this.popDotsMat) {
      this.popDotsMat.uniforms.uMonth.value = this.month;
    }
    this._popDotsHeightsDirty = true;
  }

  updateOccupationTexture(t, eastPts, westPts) {
    const ctx = this.occCtx;
    const pat = this.occPattern;
    ctx.clearRect(0, 0, MAP_WIDTH, MAP_HEIGHT);

    if (t <= 0 || !pat) {
      this.occTexture.needsUpdate = true;
      return;
    }

    const fillNationFull = (pts) => {
      ctx.save();
      ctx.beginPath();
      traceSvgPolygon(ctx, pts);
      ctx.clip();
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
      ctx.restore();
    };

    const fillClipped = (nationPts, maskPts) => {
      ctx.save();
      ctx.beginPath();
      traceSvgPolygon(ctx, nationPts);
      ctx.clip();
      ctx.beginPath();
      traceSvgPolygon(ctx, maskPts);
      ctx.fillStyle = pat;
      ctx.fill();
      ctx.restore();
    };

    // 構造東線以西已佔領區域多邊形
    const eastFirst = eastPts[0];
    const eastLast = eastPts[eastPts.length - 1];
    const eastOccPoly = t >= 38
      ? [...eastPts, { x: eastLast.x, y: 465 }, { x: 450, y: 465 }, { x: 450, y: 100 }, { x: eastFirst.x, y: 100 }]
      : [...eastPts, { x: 495, y: 372 }, { x: 450, y: 372 }, { x: 450, y: 100 }, { x: eastFirst.x, y: 100 }];

    // 1. 染柒帝國東大陸屬地 (pathIndex=2)
    const empEast = NATION_POLYGONS.empire[OCCUPATION_RULES.westClipTarget.pathIndex];
    if (t >= 51) {
      fillNationFull(empEast);
    } else if (westPts.length >= 2) {
      const wFirst = westPts[0];
      const wLast = westPts[westPts.length - 1];
      let southY;
      if (t <= 12) {
        southY = wLast.y;
      } else if (t < 18) {
        const u = (t - 12) / 6;
        southY = wLast.y + (530 - wLast.y) * u;
      } else {
        southY = 530;
      }
      const westOccPoly = [
        ...westPts,
        { x: 525, y: southY },
        { x: 525, y: 315 },
        { x: wFirst.x, y: 315 }
      ];
      fillClipped(empEast, westOccPoly);
    }

    // 2. 黎萊弗（t>=48 全佔；前期僅西部奧斯萊文與推進帶）
    const rilefPts = NATION_POLYGONS.rilef[0];
    if (t >= OCCUPATION_RULES.fullCollapseMonth.rilef) fillNationFull(rilefPts);
    else fillClipped(rilefPts, eastOccPoly);

    // 3. 希洛蒂納（t>=38 全佔；前期僅北方，塞菲爾與南部留原色）
    const hiloPts = NATION_POLYGONS.hilotina[0];
    if (t >= OCCUPATION_RULES.fullCollapseMonth.hilotina) fillNationFull(hiloPts);
    else fillClipped(hiloPts, eastOccPoly);

    // 4. 維提方亞（t>=49 全佔；t=26~48 索菲維亞孤城挖出未陷落留白）
    const vitiPts = NATION_POLYGONS.vitifania[0];
    if (t >= OCCUPATION_RULES.fullCollapseMonth.vitifania) {
      fillNationFull(vitiPts);
    } else {
      fillClipped(vitiPts, eastOccPoly);
      const siege = OCCUPATION_RULES.sofiaviaSiege;
      if (t >= siege.firstSiege[0] && t < siege.islandEnd) {
        let holeR = 16;
        if (t >= siege.islandStart) {
          const u = (t - siege.islandStart) / (siege.islandEnd - siege.islandStart);
          holeR = 16 - u * 5;
        }
        ctx.save();
        ctx.beginPath();
        traceSvgPolygon(ctx, vitiPts);
        ctx.clip();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.arc(siege.coords.x, siege.coords.y, holeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 勾勒索菲維亞圍城亮橘圓環
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.92)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(siege.coords.x, siege.coords.y, holeR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 5. 俄尼西亞（t>=41 僅染西俄煤田帶，維亞特本土保留原色）
    if (t >= OCCUPATION_RULES.russPartialStartMonth) {
      fillClipped(NATION_POLYGONS.russ[0], eastOccPoly);
    }

    // 6. 尚旺脫（t>=52 僅染塞萬周邊突出部，南部保留原色）
    const sewan = OCCUPATION_RULES.sewanSalient;
    if (t >= sewan.startMonth) {
      const u = Math.min(1, (t - sewan.startMonth) / Math.max(0.5, sewan.peakMonth - sewan.startMonth));
      const r = sewan.maxRadius * u;
      ctx.save();
      ctx.beginPath();
      traceSvgPolygon(ctx, NATION_POLYGONS.shangwangtuo[0]);
      ctx.clip();
      ctx.beginPath();
      ctx.arc(sewan.center.x, sewan.center.y, r, 0, Math.PI * 2);
      ctx.fillStyle = pat;
      ctx.fill();
      ctx.restore();
    }

    // 7. 花加／胡澎飛行旅突擊口袋（t=52~55 短暫出現後收縮復原）
    for (const rp of OCCUPATION_RULES.raidPockets) {
      if (t >= rp.startMonth && t < rp.endMonth) {
        let frac = 1;
        if (t < rp.peakMonth) {
          frac = (t - rp.startMonth) / Math.max(0.1, rp.peakMonth - rp.startMonth);
        } else if (t > rp.withdrawStart) {
          frac = Math.max(0, 1 - (t - rp.withdrawStart) / Math.max(0.1, rp.endMonth - rp.withdrawStart));
        }
        const r = rp.maxRadius * frac;
        if (r > 0.5) {
          ctx.save();
          ctx.beginPath();
          traceSvgPolygon(ctx, NATION_POLYGONS[rp.nation][0]);
          ctx.clip();
          ctx.beginPath();
          ctx.arc(rp.coords.x, rp.coords.y, r, 0, Math.PI * 2);
          ctx.fillStyle = pat;
          ctx.fill();
          ctx.restore();
        }
      }
    }

    this.occTexture.needsUpdate = true;
  }

  updateBarTargets() {
    const ratio = this.month <= 0 ? 1.0 : getCumulativeCasualtyRatio(this.month);
    const maxBarHeight = 16.5;

    for (const b of this.barItems) {
      if (this.barMode === 'population') {
        const frac = MAX_PREWAR_POP > 0 ? b.cas.preWar / MAX_PREWAR_POP : 0;
        b.targetMainH = Math.max(0.32, frac * maxBarHeight);
        b.targetSubH = 0;
        const c = NATION_COLOR_CACHE.get(b.nationId) || FALLBACK_CITY_COLOR;
        b.mainMat.color.copy(c);
        b.mainMat.emissive.copy(c);
        b.subMesh.visible = false;
      } else if (this.barMode === 'casualties') {
        const mil = b.cas.military * ratio;
        const civ = b.cas.civilian * ratio;
        const scale = MAX_TOTAL_DEAD > 0 ? maxBarHeight / MAX_TOTAL_DEAD : 0;
        b.targetMainH = Math.max(0.18, mil * scale);
        b.targetSubH = Math.max(0.02, civ * scale);
        b.mainMat.color.set('#dc2626');
        b.mainMat.emissive.set('#b91c1c');
        b.subMat.color.set('#fb923c');
        b.subMat.emissive.set('#ea580c');
        b.subMesh.visible = true;
      } else {
        const frac = MAX_DENSITY > 0 ? b.density / MAX_DENSITY : 0;
        b.targetMainH = Math.max(0.32, frac * maxBarHeight);
        b.targetSubH = 0;
        b.mainMat.color.set('#38bdf8');
        b.mainMat.emissive.set('#0284c7');
        b.subMesh.visible = false;
      }
    }
  }

  setLayers(nextLayers) {
    this.layers = { ...this.layers, ...nextLayers };
    this.territoryGroup.visible = this.layers.territories;
    if (this.terrainGroup) this.terrainGroup.visible = this.layers.terrain && this.layers.territories;
    if (this.riversLayer) this.riversLayer.setVisible(this.layers.rivers && this.layers.territories);
    if (this.waterLayer) this.waterLayer.setVisible(this.layers.water);
    this.frontlineGroup.visible = this.layers.territories;
    this.railwaysGroup.visible = this.layers.railways;
    this.demonZonesGroup.visible = this.layers.territories && this.mapMode === 'ethnic';
    this.arrowsGroup.visible = this.layers.arrows;
    this.citiesGroup.visible = this.layers.cities;
    this.resourcesGroup.visible = this.layers.resources;
    this.battlesGroup.visible = this.layers.battles;
    this.minorBattlesGroup.visible = this.layers.minorBattles;
    this.barsGroup.visible = this.layers.bars;
    this.popDotsGroup.visible = this.layers.popDots;
    if ('terrain' in nextLayers) {
      if (this.biomeTextures) {
        const useTex = Boolean(this.layers.terrain);
        for (const p of this.plates) {
          p.topMat.map = useTex ? this.biomeTextures.albedoMap : null;
          p.topMat.bumpMap = useTex ? this.biomeTextures.bumpMap : null;
          p.topMat.needsUpdate = true;
        }
      }
      this.updatePlateVisuals();
      this._popDotsHeightsDirty = true;
      if (this.riversLayer) this.riversLayer.updateHeights(this.platesByKey);
      if (this._activeEastPts && this._activeWestPts) {
        this.updateFrontlineRibbons(this._activeEastPts, this._activeWestPts);
      }
    }
    if (this.layers.bars) this.updateBarTargets();
    if (this.layers.popDots) {
      this._popDotsHeightsDirty = true;
      this.updatePopDotsHeights();
      this._popDotsHeightsDirty = false;
    }
  }

  setBarMode(mode) {
    this.barMode = mode;
    this.updateBarTargets();
  }

  setSelected(sel) {
    this.selected = sel;
  }

  getResponsiveDefaultPose(w, h) {
    const vw = w || this.container.clientWidth || window.innerWidth;
    const vh = h || this.container.clientHeight || window.innerHeight;
    const aspect = vw / Math.max(vh, 1);
    if (aspect >= 1.15) {
      return {
        fov: 40,
        pos: DEFAULT_CAMERA_POS.clone(),
        target: DEFAULT_TARGET.clone()
      };
    }
    const t = Math.max(0, Math.min(1, (1.15 - aspect) / 0.65));
    const fov = 40 + t * 14;
    const distScale = Math.min(1.52, Math.max(1.0, 1.15 / Math.max(aspect, 0.52)));
    const target = DEFAULT_TARGET.clone();
    const offset = DEFAULT_CAMERA_POS.clone().sub(target).multiplyScalar(distScale);
    return {
      fov,
      pos: target.clone().add(offset),
      target
    };
  }

  getResponsiveTopDownPose(w, h) {
    const vw = w || this.container.clientWidth || window.innerWidth;
    const vh = h || this.container.clientHeight || window.innerHeight;
    const aspect = vw / Math.max(vh, 1);
    if (aspect >= 1.15) {
      return {
        pos: TOPDOWN_CAMERA_POS.clone(),
        target: TOPDOWN_TARGET.clone()
      };
    }
    const distScale = Math.min(1.65, Math.max(1.0, 1.15 / Math.max(aspect, 0.5)));
    const target = TOPDOWN_TARGET.clone();
    const offset = TOPDOWN_CAMERA_POS.clone().sub(target).multiplyScalar(distScale);
    return {
      pos: target.clone().add(offset),
      target
    };
  }

  resetView() {
    const pose = this.getResponsiveDefaultPose();
    this.animateCameraTo(pose.pos, pose.target, 620);
  }

  topDownView() {
    const pose = this.getResponsiveTopDownPose();
    this.animateCameraTo(pose.pos, pose.target, 620);
  }

  focusOnSvgCoords(coords, durationMs = 480) {
    if (!coords) return;
    const w = svgToWorld(coords.x, coords.y);
    const offset = this.camera.position.clone().sub(this.controls.target);
    const destTarget = new Vector3(
      Math.max(-46, Math.min(46, w.x)),
      0,
      Math.max(-28, Math.min(28, w.z))
    );
    const destPos = destTarget.clone().add(offset);
    this.animateCameraTo(destPos, destTarget, durationMs);
  }

  projectSvgToScreen(coords, yOffset = 2.6) {
    if (!coords) return { x: window.innerWidth * 0.5, y: window.innerHeight * 0.45 };
    const w = svgToWorld(coords.x, coords.y);
    const v = this._projVec.set(w.x, yOffset, w.z);
    v.project(this.camera);
    const rect = this.container.getBoundingClientRect();
    return {
      x: (v.x * 0.5 + 0.5) * rect.width + rect.left,
      y: (-v.y * 0.5 + 0.5) * rect.height + rect.top
    };
  }

  _ensureGameSharedGeos() {
    if (this._gameSharedGeos) return this._gameSharedGeos;
    const hexBase = new CylinderGeometry(0.66, 0.78, 0.34, 6);
    const octBase = new CylinderGeometry(0.62, 0.74, 0.28, 8);
    const banner = new OctahedronGeometry(0.42, 0);
    const hull = new BoxGeometry(1.18, 0.32, 0.74);
    const turret = new CylinderGeometry(0.32, 0.38, 0.26, 6);
    const barrel = new CylinderGeometry(0.065, 0.065, 0.82, 6);
    barrel.rotateZ(Math.PI / 2);
    const cone = new ConeGeometry(0.28, 0.82, 6);
    const wing = new BoxGeometry(1.26, 0.08, 0.34);
    const crystal = new OctahedronGeometry(0.38, 0);
    const assignedRing = new RingGeometry(0.76, 0.94, 24);
    assignedRing.rotateX(-Math.PI / 2);
    const selectRing = new RingGeometry(0.96, 1.24, 32);
    selectRing.rotateX(-Math.PI / 2);
    const unitHit = new CylinderGeometry(1.12, 1.12, 2.1, 10);
    unitHit.translate(0, 1.05, 0);
    const sabBar = new BoxGeometry(1.28, 0.22, 0.22);
    const sabRing = new RingGeometry(0.6, 0.92, 24);
    sabRing.rotateX(-Math.PI / 2);
    const enemyGem = new OctahedronGeometry(0.36, 0);
    const enemyHit = new CylinderGeometry(1.05, 1.05, 1.4, 8);
    enemyHit.translate(0, 0.7, 0);
    const arcHead = new ConeGeometry(0.52, 1.35, 10);
    arcHead.rotateX(Math.PI / 2);
    const arcRunner = new SphereGeometry(0.28, 8, 8);

    this._gameSharedGeos = {
      hexBase, octBase, banner, hull, turret, barrel, cone, wing, crystal,
      assignedRing, selectRing, unitHit, sabBar, sabRing, enemyGem, enemyHit,
      arcHead, arcRunner
    };
    return this._gameSharedGeos;
  }

  ensureGameHomeNodes(homeNodes) {
    if (this.gameHomeNodes.length > 0 || !homeNodes?.length) return;
    const ringGeo = new RingGeometry(0.65, 0.92, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const hitGeo = new CylinderGeometry(1.25, 1.25, 1.2, 10);
    hitGeo.translate(0, 0.6, 0);
    const hitMat = new MeshBasicMaterial({ visible: false });

    for (const h of homeNodes) {
      const w = svgToWorld(h.coords.x, h.coords.y);
      const group = new Group();
      group.position.set(w.x, 1.72, w.z);

      const mat = new MeshBasicMaterial({
        color: 0xfca5a5,
        transparent: true,
        opacity: 0.42,
        side: DoubleSide,
        depthWrite: false
      });
      const ring = new Mesh(ringGeo, mat);
      ring.renderOrder = 9;
      group.add(ring);

      const hitMesh = new Mesh(hitGeo, hitMat);
      const node = {
        id: h.id,
        group,
        ring,
        mat,
        hitMesh,
        data: { ...h, isHome: true, status: 'controlled', visualState: 'controlled' }
      };
      hitMesh.userData = { hitType: 'gameTheater', ref: node };
      group.add(hitMesh);

      this.gameHomeNodesGroup.add(group);
      this.gameHomeNodes.push(node);
    }
  }

  ensureGameUnits(units) {
    if (this.gameUnitNodes.length > 0 || !units?.length) return;
    const g = this._ensureGameSharedGeos();
    const darkMetal = new MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.72 });
    const hitMat = new MeshBasicMaterial({ visible: false });

    // 選取腳底脈動金環
    this.gameSelectRing = new Mesh(
      g.selectRing,
      new MeshBasicMaterial({
        color: GAME_COLOR_GOLD.clone(),
        transparent: true,
        opacity: 0.94,
        side: DoubleSide,
        depthWrite: false,
        blending: AdditiveBlending
      })
    );
    this.gameSelectRing.renderOrder = 14;
    this.gameSelectRing.visible = false;
    this.gameRangeRingGroup.add(this.gameSelectRing);

    // 維克多空運魔導旅 600 km 空降範圍虛線圓環
    const segs = 72;
    const rPts = [];
    for (let i = 0; i <= segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      rPts.push(new Vector3(Math.cos(ang) * GAME_AIRBORNE_RANGE_WORLD, 0.08, Math.sin(ang) * GAME_AIRBORNE_RANGE_WORLD));
    }
    const rangeGeo = new BufferGeometry().setFromPoints(rPts);
    const rangeMat = new LineDashedMaterial({
      color: GAME_COLOR_AIRBORNE_RANGE,
      dashSize: 0.75,
      gapSize: 0.45,
      transparent: true,
      opacity: 0.78,
      depthWrite: false
    });
    this.gameRangeRing = new Line(rangeGeo, rangeMat);
    this.gameRangeRing.computeLineDistances();
    this.gameRangeRing.visible = false;
    this.gameRangeRing.renderOrder = 11;
    this.gameRangeRingGroup.add(this.gameRangeRing);

    for (const u of units) {
      const group = new Group();
      const bodyMat = new MeshStandardMaterial({
        color: new Color(u.color),
        emissive: new Color(u.color),
        emissiveIntensity: 0.34,
        roughness: 0.3,
        metalness: 0.45
      });
      const visual = new Group();

      if (u.modelType === 'armor') {
        // 盧卡斯裝甲團：斜切裝甲底座 + 砲塔 + 砲管
        const hull = new Mesh(g.hull, bodyMat);
        hull.position.y = 0.22;
        hull.castShadow = true;
        visual.add(hull);
        const turret = new Mesh(g.turret, darkMetal);
        turret.position.y = 0.5;
        visual.add(turret);
        const barrel = new Mesh(g.barrel, bodyMat);
        barrel.position.set(0.46, 0.52, 0);
        visual.add(barrel);
      } else if (u.modelType === 'engineer') {
        // 阿諾德工兵營：八角工兵座 + 雙交叉錐台
        const base = new Mesh(g.octBase, darkMetal);
        base.position.y = 0.14;
        visual.add(base);
        const c1 = new Mesh(g.cone, bodyMat);
        c1.position.set(0, 0.58, 0);
        c1.rotation.z = 0.46;
        visual.add(c1);
        const c2 = new Mesh(g.cone, bodyMat);
        c2.position.set(0, 0.58, 0);
        c2.rotation.z = -0.46;
        visual.add(c2);
      } else if (u.modelType === 'airborne') {
        // 維克多空運魔導旅：懸浮翼晶
        const crys = new Mesh(g.crystal, bodyMat);
        crys.position.y = 1.05;
        crys.scale.set(0.9, 1.35, 0.9);
        visual.add(crys);
        const wing = new Mesh(g.wing, darkMetal);
        wing.position.y = 1.02;
        wing.rotation.y = Math.PI / 6;
        visual.add(wing);
        const base = new Mesh(g.octBase, bodyMat);
        base.scale.set(0.75, 0.3, 0.75);
        base.position.y = 0.08;
        visual.add(base);
      } else {
        // 常規主力集團軍：六角徽章基座 + 戰旗菱柱
        const base = new Mesh(g.hexBase, darkMetal);
        base.position.y = 0.17;
        base.castShadow = true;
        visual.add(base);
        const banner = new Mesh(g.banner, bodyMat);
        banner.position.y = 0.86;
        banner.scale.set(0.82, 1.48, 0.82);
        banner.castShadow = true;
        visual.add(banner);
      }

      group.add(visual);

      const assignedMat = new MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.8,
        side: DoubleSide,
        depthWrite: false
      });
      const assignedRing = new Mesh(g.assignedRing, assignedMat);
      assignedRing.position.y = 0.07;
      assignedRing.visible = false;
      assignedRing.renderOrder = 12;
      group.add(assignedRing);

      const hitMesh = new Mesh(g.unitHit, hitMat);
      const node = {
        id: u.id,
        modelType: u.modelType,
        group,
        visual,
        bodyMat,
        assignedRing,
        assignedMat,
        hitMesh,
        baseColor: new Color(u.color),
        baseY: 1.72,
        data: u
      };
      hitMesh.userData = { hitType: 'gameUnit', ref: node };
      group.add(hitMesh);

      this.gameUnitsGroup.add(group);
      this.gameUnitNodes.push(node);
      this.gameUnitNodeById.set(u.id, node);
    }
  }

  _layoutGameUnits(units) {
    // 依駐地分組，同地點自動圓周錯開排版避免互遮
    const byLoc = new Map();
    for (const u of units) {
      if (!u.unlocked || u.strength <= 0) continue;
      if (!byLoc.has(u.location)) byLoc.set(u.location, []);
      byLoc.get(u.location).push(u);
    }

    for (const u of units) {
      const node = this.gameUnitNodeById.get(u.id);
      if (!node) continue;
      node.data = u;
      node.group.visible = Boolean(u.unlocked && u.strength > 0);
      if (!node.group.visible) continue;

      const siblings = byLoc.get(u.location) || [u];
      const idx = siblings.indexOf(u);
      const w = svgToWorld(u.coords.x, u.coords.y);
      let ox = 0;
      let oz = 0;
      if (siblings.length > 1) {
        const ang = (idx / siblings.length) * Math.PI * 2 + 0.35;
        const r = siblings.length === 2 ? 1.15 : 1.48;
        ox = Math.cos(ang) * r;
        oz = Math.sin(ang) * r;
      }
      const plateKey = findContainingPlateKey(u.coords);
      const plate = this.platesByKey.get(plateKey);
      const baseY = (plate ? plate.currentHeight : 1.0) + 0.08;
      node.baseY = baseY;

      if (!this.gameUnitAnims.has(u.id)) {
        node.group.position.set(w.x + ox, baseY, w.z + oz);
      }

      node.assignedRing.visible = Boolean(u.order);
      if (u.order) {
        const actColor = u.order.action === 'sabotage'
          ? 0xf59e0b
          : u.order.action === 'defend'
            ? 0x38bdf8
            : u.order.action === 'siege'
              ? 0xeab308
              : u.order.action === 'redeploy'
                ? 0x4ade80
                : 0xfacc15;
        node.assignedMat.color.setHex(actColor);
      }
      node.bodyMat.emissiveIntensity = u.selected ? 0.92 : (u.strength < 40 ? 0.14 : 0.36);
    }
  }

  animateUnitMove(unitId, fromCoords, toCoords, { durationMs = 520, arcHeight = 1.6, bounceBack = false } = {}) {
    const node = this.gameUnitNodeById.get(unitId);
    if (!node || !fromCoords || !toCoords) return;
    const fw = svgToWorld(fromCoords.x, fromCoords.y);
    const tw = svgToWorld(toCoords.x, toCoords.y);
    const fromPlate = this.platesByKey.get(findContainingPlateKey(fromCoords));
    const toPlate = this.platesByKey.get(findContainingPlateKey(toCoords));
    const fy = (fromPlate ? fromPlate.currentHeight : 1.0) + 0.12;
    const ty = (toPlate ? toPlate.currentHeight : 1.0) + 0.12;

    this.gameUnitAnims.set(unitId, {
      node,
      startPos: new Vector3(fw.x, fy, fw.z),
      endPos: new Vector3(tw.x, ty, tw.z),
      arcHeight: node.modelType === 'airborne' ? Math.max(4.5, arcHeight) : arcHeight,
      bounceBack,
      startTime: performance.now(),
      duration: durationMs
    });
  }

  spawnSingleCombatFlash(coords, colorHex = 0xfacc15, durationSec = 1.2) {
    if (!coords) return;
    const w = svgToWorld(coords.x, coords.y);
    const plate = this.platesByKey.get(findContainingPlateKey(coords));
    const y = (plate ? plate.currentHeight : 1.0) + 0.2;
    const root = new Group();
    root.position.set(w.x, y, w.z);

    const beamGeo = new CylinderGeometry(0.5, 1.3, 13.0, 18, 1, true);
    beamGeo.translate(0, 6.5, 0);
    const beamMat = createBeamMaterial(colorHex);
    beamMat.uniforms.uOpacity.value = 0.96;
    const beam = new Mesh(beamGeo, beamMat);
    beam.renderOrder = 15;
    root.add(beam);

    const ringGeo = new RingGeometry(1.0, 1.72, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      side: DoubleSide,
      depthWrite: false,
      blending: AdditiveBlending
    });
    const ring = new Mesh(ringGeo, ringMat);
    ring.position.y = 0.18;
    ring.renderOrder = 15;
    root.add(ring);

    this.gameFlashesGroup.add(root);
    this.gameFlashItems.push({
      root,
      beamMat,
      ring,
      ringMat,
      startTime: this.elapsed,
      duration: durationSec,
      disposables: [beamGeo, beamMat, ringGeo, ringMat]
    });
  }

  rebuildGameEnemyIntents(intents) {
    this.clearGameGroupItems(this.gameEnemyIntentItems, this.gameEnemyIntentsGroup);
    if (!intents || intents.length === 0) return;
    const g = this._ensureGameSharedGeos();
    const hitMat = new MeshBasicMaterial({ visible: false });

    for (const intent of intents) {
      const countered = Boolean(intent.countered);
      const suppressed = Boolean(intent.suppressed);
      const col = countered ? GAME_COLOR_ENEMY_COUNTERED : GAME_COLOR_ENEMY_ACTIVE;
      const curve = createArcCurve(
        intent.sourceCoords,
        intent.targetCoords,
        16,
        2.1,
        intent.kind === 'hilotina_wing_raid' ? 6.8 : 4.2
      );
      const root = new Group();

      const pts = curve.getPoints(44);
      const lineGeo = new BufferGeometry().setFromPoints(pts);
      const lineMat = new LineDashedMaterial({
        color: col.clone(),
        dashSize: countered ? 0.5 : 0.72,
        gapSize: countered ? 0.55 : 0.42,
        transparent: true,
        opacity: countered ? 0.36 : suppressed ? 0.58 : 0.92,
        depthWrite: false
      });
      const line = new Line(lineGeo, lineMat);
      line.computeLineDistances();
      line.renderOrder = 12;
      root.add(line);

      const headMat = new MeshBasicMaterial({
        color: col.clone(),
        transparent: true,
        opacity: countered ? 0.38 : 0.95,
        depthWrite: false
      });
      const head = new Mesh(g.arcHead, headMat);
      const endPt = curve.getPointAt(0.96);
      const endTan = curve.getTangentAt(0.96);
      head.position.copy(endPt);
      head.lookAt(endPt.x + endTan.x, endPt.y + endTan.y, endPt.z + endTan.z);
      head.renderOrder = 12;
      root.add(head);

      const runnerMat = new MeshBasicMaterial({
        color: 0xffa4b4,
        transparent: true,
        opacity: countered ? 0.0 : 0.95,
        depthWrite: false,
        blending: AdditiveBlending
      });
      const runner = new Mesh(g.arcRunner, runnerMat);
      runner.visible = !countered;
      runner.renderOrder = 13;
      root.add(runner);

      // 迷你敵方棋標（位於來源端高點，供滑鼠懸停檢視反撲詳情）
      const markerPos = curve.getPointAt(0.14);
      const gemMat = new MeshStandardMaterial({
        color: col.clone(),
        emissive: col.clone(),
        emissiveIntensity: countered ? 0.08 : 0.65,
        transparent: true,
        opacity: countered ? 0.45 : 0.95
      });
      const gem = new Mesh(g.enemyGem, gemMat);
      gem.position.copy(markerPos);
      gem.renderOrder = 13;
      root.add(gem);

      const hitMesh = new Mesh(g.enemyHit, hitMat);
      hitMesh.position.set(markerPos.x, markerPos.y - 0.6, markerPos.z);
      const item = {
        id: intent.id,
        root,
        curve,
        line,
        lineMat,
        runner,
        gem,
        gemMat,
        hitMesh,
        countered,
        suppressed,
        data: intent,
        disposables: [lineGeo, lineMat, headMat, runnerMat, gemMat]
      };
      hitMesh.userData = { hitType: 'gameEnemyIntent', ref: item };
      root.add(hitMesh);

      this.gameEnemyIntentsGroup.add(root);
      this.gameEnemyIntentItems.push(item);
    }
  }

  rebuildGameSabotageMarkers(sabotageList) {
    this.clearGameGroupItems(this.gameSabotageItems, this.gameSabotageGroup);
    const activeKeys = new Set();
    if (sabotageList && sabotageList.length > 0) {
      const g = this._ensureGameSharedGeos();
      for (const sab of sabotageList) {
        activeKeys.add(sab.segmentKey);
        const w = svgToWorld(sab.coords.x, sab.coords.y);
        const plateKey = findContainingPlateKey(sab.coords);
        const plate = this.platesByKey.get(plateKey);
        const baseY = (plate ? plate.currentHeight : 1.0) + 0.1;

        const root = new Group();
        root.position.set(w.x, baseY, w.z);

        const xMat = new MeshBasicMaterial({
          color: sab.planned ? 0xfbbf24 : 0xef4444,
          transparent: true,
          opacity: sab.planned ? 0.85 : 0.98,
          depthWrite: false
        });
        const xGroup = new Group();
        xGroup.position.y = 0.56;
        const b1 = new Mesh(g.sabBar, xMat);
        b1.rotation.y = Math.PI / 4;
        b1.renderOrder = 14;
        xGroup.add(b1);
        const b2 = new Mesh(g.sabBar, xMat);
        b2.rotation.y = -Math.PI / 4;
        b2.renderOrder = 14;
        xGroup.add(b2);
        root.add(xGroup);

        const ringMat = new MeshBasicMaterial({
          color: sab.planned ? 0xf59e0b : 0xef4444,
          transparent: true,
          opacity: 0.78,
          side: DoubleSide,
          depthWrite: false,
          blending: AdditiveBlending
        });
        const ring = new Mesh(g.sabRing, ringMat);
        ring.position.y = 0.08;
        ring.renderOrder = 13;
        root.add(ring);

        this.gameSabotageGroup.add(root);
        this.gameSabotageItems.push({
          root,
          plateKey,
          xGroup,
          ring,
          ringMat,
          planned: Boolean(sab.planned),
          disposables: [xMat, ringMat]
        });
      }
    }

    // 同步將對應 3D 鐵路段染成斷裂警戒紅
    for (const seg of this.railwaySegments) {
      const cut = activeKeys.has(seg.segKey);
      seg.disrupted = cut;
      seg.bedMat.color.copy(cut ? RAIL_BED_DISRUPT : RAIL_BED_NORMAL);
      seg.dashMat.color.copy(cut ? RAIL_DASH_DISRUPT : seg.normalDashColor);
      seg.dashMat.opacity = cut ? 1.0 : 0.82;
    }
  }

  clearGameGroupItems(list, group) {
    for (const item of list) {
      group.remove(item.root);
      item.disposables?.forEach((d) => d.dispose?.());
    }
    list.length = 0;
  }

  ensureGameTheaterNodes(theaters) {
    if (!theaters?.length) return;
    if (this.gameTheaterNodes.length === theaters.length) return;
    if (this.gameTheaterNodes.length > 0) {
      for (const node of this.gameTheaterNodes) {
        this.gameNodesGroup.remove(node.group);
        node.outerMat?.dispose?.();
        node.innerMat?.dispose?.();
        node.coreMat?.dispose?.();
      }
      this.gameTheaterNodes.length = 0;
      this.gameTheaterNodeById.clear();
    }

    const ringOuterGeo = new RingGeometry(1.18, 1.56, 32);
    ringOuterGeo.rotateX(-Math.PI / 2);
    const ringInnerGeo = new RingGeometry(0.62, 0.88, 24);
    ringInnerGeo.rotateX(-Math.PI / 2);
    const coreGeo = new OctahedronGeometry(0.42, 0);
    const hitGeo = new CylinderGeometry(1.85, 1.85, 1.8, 12);
    hitGeo.translate(0, 0.9, 0);
    const hitMat = new MeshBasicMaterial({ visible: false });

    for (const t of theaters) {
      const w = svgToWorld(t.coords.x, t.coords.y);
      const plateKey = t.isNaval ? null : findContainingPlateKey(t.coords);
      const group = new Group();
      group.position.set(w.x, t.isNaval ? 0.35 : 1.08, w.z);

      const outerMat = new MeshBasicMaterial({
        color: GAME_COLOR_LOCKED.clone(),
        transparent: true,
        opacity: 0.72,
        side: DoubleSide,
        depthWrite: false,
        blending: AdditiveBlending
      });
      const outerRing = new Mesh(ringOuterGeo, outerMat);
      outerRing.position.y = 0.14;
      outerRing.renderOrder = 10;
      group.add(outerRing);

      const innerMat = new MeshBasicMaterial({
        color: GAME_COLOR_LOCKED.clone(),
        transparent: true,
        opacity: 0.9,
        side: DoubleSide,
        depthWrite: false
      });
      const innerRing = new Mesh(ringInnerGeo, innerMat);
      innerRing.position.y = 0.15;
      innerRing.renderOrder = 10;
      group.add(innerRing);

      const coreMat = new MeshStandardMaterial({
        color: GAME_COLOR_LOCKED.clone(),
        emissive: GAME_COLOR_LOCKED.clone(),
        emissiveIntensity: 0.55,
        roughness: 0.28,
        metalness: 0.35
      });
      const core = new Mesh(coreGeo, coreMat);
      core.position.y = 0.78;
      core.scale.set(0.95, 1.35, 0.95);
      core.renderOrder = 11;
      group.add(core);

      const hitMesh = new Mesh(hitGeo, hitMat);
      const node = {
        id: t.id,
        plateKey,
        isNaval: Boolean(t.isNaval),
        group,
        outerRing,
        outerMat,
        innerRing,
        innerMat,
        core,
        coreMat,
        hitMesh,
        visualState: 'locked',
        baseEmissiveIntensity: 0.55,
        data: t
      };
      hitMesh.userData = { hitType: 'gameTheater', ref: node };
      group.add(hitMesh);

      this.gameNodesGroup.add(group);
      this.gameTheaterNodes.push(node);
      this.gameTheaterNodeById.set(t.id, node);
    }
  }

  rebuildGamePlannedArcs(plannedArcs) {
    this.clearGameGroupItems(this.gameArcItems, this.gameArcsGroup);
    if (!plannedArcs || plannedArcs.length === 0) return;

    const g = this._ensureGameSharedGeos();

    for (const arc of plannedArcs) {
      const colorHex = arc.kind === 'air'
        ? 0x38bdf8
        : arc.kind === 'naval'
          ? 0xf97316
          : arc.kind === 'sabotage'
            ? 0xef4444
            : arc.kind === 'siege'
              ? 0xf59e0b
              : arc.kind === 'move'
                ? 0x4ade80
                : 0xfacc15;
      const curve = createArcCurve(
        arc.from,
        arc.to,
        arc.kind === 'air' ? -18 : -10,
        arc.kind === 'naval' ? 1.15 : 1.95,
        arc.kind === 'air' ? 8.2 : arc.kind === 'move' ? 3.2 : 4.4
      );
      const root = new Group();
      const tubeGeo = new TubeGeometry(curve, 32, arc.kind === 'move' ? 0.14 : 0.18, 6, false);
      const tubeMat = new MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: arc.kind === 'move' ? 0.62 : 0.84,
        depthWrite: false,
        blending: AdditiveBlending
      });
      const tube = new Mesh(tubeGeo, tubeMat);
      tube.renderOrder = 11;
      root.add(tube);

      const headMat = new MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: AdditiveBlending
      });
      const head = new Mesh(g.arcHead, headMat);
      const endPt = curve.getPointAt(1);
      const endTan = curve.getTangentAt(1);
      head.position.copy(endPt);
      head.lookAt(endPt.x + endTan.x, endPt.y + endTan.y, endPt.z + endTan.z);
      head.renderOrder = 12;
      root.add(head);

      const runnerMat = new MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        blending: AdditiveBlending
      });
      const runner = new Mesh(g.arcRunner, runnerMat);
      runner.renderOrder = 12;
      root.add(runner);

      this.gameArcsGroup.add(root);
      this.gameArcItems.push({
        root,
        curve,
        runner,
        disposables: [tubeGeo, tubeMat, headMat, runnerMat]
      });
    }
  }

  spawnGameCombatFlashes(recentCombats) {
    this.clearGameGroupItems(this.gameFlashItems, this.gameFlashesGroup);
    if (!recentCombats || recentCombats.length === 0) return;

    for (const c of recentCombats) {
      const w = svgToWorld(c.coords.x, c.coords.y);
      const colorHex = c.outcome === 'win'
        ? 0x22c55e
        : c.outcome === 'siege'
          ? 0xfacc15
          : c.outcome === 'ai'
            ? 0xf97316
            : c.outcome === 'magic'
              ? 0xa855f7
              : 0xef4444;

      const root = new Group();
      root.position.set(w.x, 1.45, w.z);

      const beamGeo = new CylinderGeometry(0.55, 1.35, 13.5, 18, 1, true);
      beamGeo.translate(0, 6.75, 0);
      const beamMat = createBeamMaterial(colorHex);
      beamMat.uniforms.uOpacity.value = 0.95;
      const beam = new Mesh(beamGeo, beamMat);
      beam.renderOrder = 13;
      root.add(beam);

      const ringGeo = new RingGeometry(1.1, 1.75, 32);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
        side: DoubleSide,
        depthWrite: false,
        blending: AdditiveBlending
      });
      const ring = new Mesh(ringGeo, ringMat);
      ring.position.y = 0.2;
      ring.renderOrder = 13;
      root.add(ring);

      this.gameFlashesGroup.add(root);
      this.gameFlashItems.push({
        root,
        beamMat,
        ring,
        ringMat,
        disposables: [beamGeo, beamMat, ringGeo, ringMat]
      });
    }
    this.gameCombatBurstStart = this.elapsed;
  }

  /**
   * 切換／更新《總署長的六年》v3.5 遊戲態 3D 覆蓋層。
   * 傳入 null 時立即退出遊戲模式並完整復原史實沙盤與原有月份／紫點狀態。
   */
  setGameVisualState(gameView) {
    if (!gameView) {
      if (!this.gameMode) return;
      this.gameMode = false;
      this.gameView = null;
      this.gameGroup.visible = false;
      this.gameUnitAnims.clear();
      this.clearGameGroupItems(this.gameArcItems, this.gameArcsGroup);
      this.clearGameGroupItems(this.gameEnemyIntentItems, this.gameEnemyIntentsGroup);
      this.clearGameGroupItems(this.gameSabotageItems, this.gameSabotageGroup);
      this.clearGameGroupItems(this.gameFlashItems, this.gameFlashesGroup);
      if (this.gameSelectRing) this.gameSelectRing.visible = false;
      if (this.gameRangeRing) this.gameRangeRing.visible = false;
      this.gameCombatBurstId = -1;

      // 還原史實模式各圖層、紫點時間軸與動態佔領斜線貼圖
      this.setLayers(this.layers);
      if (this.popDotsMat) {
        this.popDotsMat.uniforms.uMonth.value = this.month;
      }
      this.occOverlayMat.opacity = this.mapMode === 'political' ? 1.0 : this.mapMode === 'factions' ? 0.78 : 0.0;
      this._lastOccMonth = -999;
      this.setMonth(this.month);
      this.hovered = null;
      this.callbacks.onHover?.(null, 0, 0);
      return;
    }

    this.gameMode = true;
    this.gameView = gameView;
    this.gameGroup.visible = true;

    // 隱藏史實動態覆蓋層，保留底圖板塊、城市、鐵路與資源節點；連動遊戲態 3D 紫點人口層
    this.territoryGroup.visible = true;
    this.citiesGroup.visible = true;
    this.railwaysGroup.visible = true;
    this.resourcesGroup.visible = true;
    this.frontlineGroup.visible = false;
    this.arrowsGroup.visible = false;
    this.battlesGroup.visible = false;
    this.minorBattlesGroup.visible = false;
    this.demonZonesGroup.visible = false;
    this.barsGroup.visible = false;
    for (const dm of this.railDisruptionMarkers) dm.group.visible = false;
    this.occOverlayMat.opacity = 0.0;

    // 遊戲態預設開啟低調 3D 紫點人口層，並以累計死難驅動 uMonth（零點位重建）
    const showPopDots = gameView.showPopDots !== false;
    this.popDotsGroup.visible = showPopDots;
    if (this.popDotsMat) {
      const deadMonth = Math.max(0, Math.min(72, ((gameView.totalDead || 0) / 6000) * 72));
      this.popDotsMat.uniforms.uMonth.value = deadMonth;
      this._popDotsHeightsDirty = true;
    }

    // 依遊戲戰局更新 16 國板塊染色與高度
    for (const plate of this.plates) {
      if (plate.overlayMesh) plate.overlayMesh.visible = false;
      const pst = gameView.plateStates?.[plate.key];
      const st = pst?.status || 'native';
      plate.status = st;
      plate.targetHeight = pst?.height ?? 1.0;

      if (st === 'core') {
        plate.targetTopColor.copy(CORE_COLOR);
        plate.targetEdgeColor.copy(CORE_EDGE);
        plate.targetEdgeOpacity = 0.94;
      } else if (st === 'occupied') {
        plate.targetTopColor.copy(OCCUPIED_CRIMSON);
        plate.targetEdgeColor.copy(OCCUPIED_EDGE);
        plate.targetEdgeOpacity = 0.92;
      } else if (st === 'contested') {
        plate.targetTopColor.copy(plate.baseTopColor).lerp(CONTESTED_MIX, 0.62);
        plate.targetEdgeColor.copy(CONTESTED_EDGE_ORANGE);
        plate.targetEdgeOpacity = 0.88;
      } else if (st === 'ceded-partial') {
        plate.targetTopColor.copy(plate.baseTopColor).lerp(CEDED_BROWN, 0.52);
        plate.targetEdgeColor.copy(CEDED_EDGE);
        plate.targetEdgeOpacity = 0.9;
      } else {
        plate.targetTopColor.copy(plate.baseTopColor);
        plate.targetEdgeColor.copy(plate.baseEdgeColor);
        plate.targetEdgeOpacity = 0.55;
      }
    }

    // 依遊戲控制狀態同步城市顏色與資源紅環
    for (const cm of this.cityMarkers) {
      const owner = gameView.cityOwners?.[cm.city.id] || cm.city.baseOwner;
      cm.owner = owner;
      const c = NATION_COLOR_CACHE.get(owner) || FALLBACK_CITY_COLOR;
      cm.coreMat.color.copy(c);
      cm.coreMat.emissive.copy(c);
      if (cm.ringMat) cm.ringMat.color.copy(c);
    }

    for (const rm of this.resourceMarkers) {
      const seized = Boolean(gameView.seizedResources?.[rm.resource.id]);
      rm.seized = seized;
      rm.ringMat.color.copy(seized ? RESOURCE_ALERT_RED : rm.baseColor);
      rm.ringMat.opacity = seized ? 0.9 : 0.45;
      rm.alertRing.visible = seized;
      if (!seized) rm.alertMat.opacity = 0;
    }

    // 初始化並更新 4 個本土集結錨點
    this.ensureGameHomeNodes(gameView.homeNodes || []);
    for (const h of gameView.homeNodes || []) {
      const hNode = this.gameHomeNodes.find((x) => x.id === h.id);
      if (!hNode) continue;
      hNode.data = { ...h, isHome: true, status: 'controlled', visualState: 'controlled' };
      hNode.mat.color.setHex(h.reachableForSelected ? 0x38bdf8 : 0xfca5a5);
      hNode.mat.opacity = h.reachableForSelected ? 0.88 : 0.36;
    }

    // 初始化並更新 12 個可互動戰區戰術圓環
    this.ensureGameTheaterNodes(gameView.theaters || []);
    for (const t of gameView.theaters || []) {
      const node = this.gameTheaterNodeById.get(t.id);
      if (!node) continue;
      node.data = t;
      node.visualState = t.visualState;
      node.raidHits = t.raidHits || 0;
      node.isShaken = t.status === 'controlled' && node.raidHits >= 1;

      let col = GAME_COLOR_LOCKED;
      if (t.visualState === 'reachable') col = GAME_COLOR_REACHABLE;
      else if (t.visualState === 'planned') col = GAME_COLOR_PLANNED;
      else if (t.visualState === 'controlled') col = GAME_COLOR_CONTROLLED;
      else if (node.isShaken) col = GAME_COLOR_SHAKEN;
      else if (t.visualState === 'underAttack' || t.visualState === 'siege') col = GAME_COLOR_ALERT;

      const dimForSelection = Boolean(gameView.selectedUnitId) && !t.reachableForSelected && !t.planned && t.visualState !== 'controlled';
      node.outerMat.color.copy(col);
      node.innerMat.color.copy(col);
      node.coreMat.color.copy(col);
      node.coreMat.emissive.copy(col);
      node.outerMat.opacity = dimForSelection ? 0.18 : (t.visualState === 'locked' ? 0.34 : 0.85);
      node.innerMat.opacity = dimForSelection ? 0.24 : (t.visualState === 'locked' ? 0.45 : 0.95);
      node.baseEmissiveIntensity = dimForSelection ? 0.08 : (t.visualState === 'locked' ? 0.18 : 0.72);
      node.coreMat.emissiveIntensity = node.baseEmissiveIntensity;
    }

    // 初始化並更新 6 支 3D 實體軍團棋子
    this.ensureGameUnits(gameView.units || []);
    this._layoutGameUnits(gameView.units || []);

    // 重建本季已指派軍團指令弧線、敵軍意圖紅箭頭與鐵路破襲紅叉
    this.rebuildGamePlannedArcs(gameView.plannedArcs || []);
    this.rebuildGameEnemyIntents(gameView.enemyIntents || []);
    this.rebuildGameSabotageMarkers(gameView.railSabotage || []);

    // 更新選取金環與維克多 600 km 空降範圍圓環
    if (this.gameSelectRing && this.gameRangeRing) {
      const selNode = gameView.selectedUnitId ? this.gameUnitNodeById.get(gameView.selectedUnitId) : null;
      if (selNode && selNode.group.visible) {
        this.gameSelectRing.visible = true;
        this.gameSelectRing.position.set(selNode.group.position.x, selNode.baseY + 0.05, selNode.group.position.z);
        if (selNode.id === 'spec_victor') {
          this.gameRangeRing.visible = true;
          this.gameRangeRing.position.set(selNode.group.position.x, selNode.baseY + 0.12, selNode.group.position.z);
        } else {
          this.gameRangeRing.visible = false;
        }
      } else {
        this.gameSelectRing.visible = false;
        this.gameRangeRing.visible = false;
      }
    }

    // 非演播模式下交由外部 spawnSingleCombatFlash 控制；此處保留 combatEventId 同步
    if (gameView.combatEventId === 0) {
      this.gameCombatBurstId = 0;
      this.clearGameGroupItems(this.gameFlashItems, this.gameFlashesGroup);
    } else {
      this.gameCombatBurstId = gameView.combatEventId;
    }
  }

  // ==================== v4.0《東大陸輕戰棋》3D 視覺層 ====================

  _ensureWargameSharedGeos() {
    if (this._wgSharedGeos) return this._wgSharedGeos;
    const cityOuter = new RingGeometry(1.12, 1.46, 32);
    cityOuter.rotateX(-Math.PI / 2);
    const cityInner = new RingGeometry(0.45, 0.92, 24);
    cityInner.rotateX(-Math.PI / 2);
    const cityCore = new CylinderGeometry(0.36, 0.44, 0.34, 8);
    const cityHit = new CylinderGeometry(1.55, 1.55, 1.5, 10);
    cityHit.translate(0, 0.75, 0);

    // v5.1 野戰據點（0.78× 六角形外環與低矮六角核心座）
    const outpostOuter = new RingGeometry(1.12 * 0.78, 1.46 * 0.78, 6);
    outpostOuter.rotateX(-Math.PI / 2);
    const outpostInner = new RingGeometry(0.34, 0.72, 6);
    outpostInner.rotateX(-Math.PI / 2);
    const outpostCore = new CylinderGeometry(0.28, 0.34, 0.20, 6);
    const outpostHit = new CylinderGeometry(1.25, 1.25, 1.35, 6);
    outpostHit.translate(0, 0.675, 0);

    const sabBar = new BoxGeometry(1.36, 0.22, 0.22);

    // 4 種低面數兵種造型
    const infBase = new CylinderGeometry(0.58, 0.68, 0.32, 6);
    const infBanner = new OctahedronGeometry(0.44, 0);
    const trBase = new BoxGeometry(1.18, 0.32, 0.66);
    const trTurret = new CylinderGeometry(0.28, 0.34, 0.26, 6);
    const trBarrel = new CylinderGeometry(0.065, 0.065, 0.85, 6);
    trBarrel.rotateZ(Math.PI / 2);
    const trWheel = new CylinderGeometry(0.14, 0.14, 0.74, 8);
    trWheel.rotateX(Math.PI / 2);
    const airCrystal = new OctahedronGeometry(0.38, 0);
    const airWing = new BoxGeometry(1.38, 0.08, 0.32);
    const airBase = new CylinderGeometry(0.45, 0.52, 0.14, 6);
    const shipHull = new BoxGeometry(1.34, 0.28, 0.52);
    const shipBow = new ConeGeometry(0.30, 0.56, 4);
    shipBow.rotateZ(-Math.PI / 2);
    shipBow.rotateY(Math.PI / 4);
    const shipBridge = new BoxGeometry(0.48, 0.34, 0.32);
    const shipMast = new CylinderGeometry(0.04, 0.06, 0.52, 6);

    const unsupRing = new RingGeometry(0.76, 1.02, 24);
    unsupRing.rotateX(-Math.PI / 2);
    const unsupDiamond = new OctahedronGeometry(0.22, 0);
    const selRing = new RingGeometry(0.95, 1.24, 32);
    selRing.rotateX(-Math.PI / 2);
    const entrenchRing = new RingGeometry(0.68, 0.84, 6);
    entrenchRing.rotateX(-Math.PI / 2);
    const supplyBead = new SphereGeometry(0.16, 8, 8);
    const salvoCore = new SphereGeometry(0.22, 8, 8);
    const unitHit = new CylinderGeometry(1.08, 1.08, 2.0, 10);
    unitHit.translate(0, 1.0, 0);
    const arcHead = new ConeGeometry(0.46, 1.18, 8);
    arcHead.rotateX(Math.PI / 2);

    // v5.0 名將金色菱冠徽記 & 前進野戰機場跑道光標
    const cmdCrown = new OctahedronGeometry(0.26, 0);
    const cmdHalo = new RingGeometry(0.24, 0.34, 6);
    cmdHalo.rotateX(-Math.PI / 2);
    const airfieldStrip = new BoxGeometry(0.95, 0.08, 0.28);
    const airfieldEdge = new BoxGeometry(0.95, 0.10, 0.05);

    this._wgSharedGeos = {
      cityOuter, cityInner, cityCore, cityHit,
      outpostOuter, outpostInner, outpostCore, outpostHit,
      sabBar,
      infBase, infBanner, trBase, trTurret, trBarrel, trWheel,
      airCrystal, airWing, airBase, shipHull, shipBow, shipBridge, shipMast,
      unsupRing, unsupDiamond, selRing, entrenchRing, supplyBead, salvoCore, unitHit, arcHead,
      cmdCrown, cmdHalo, airfieldStrip, airfieldEdge
    };
    return this._wgSharedGeos;
  }

  _createWargameUnitNode(u) {
    const g = this._ensureWargameSharedGeos();
    const isRep = u.faction === 'republic';
    const bodyCol = isRep ? WG_COL_REPUBLIC : WG_COL_COALITION;
    const trimCol = isRep ? WG_COL_REPUBLIC_TRIM : WG_COL_COALITION_TRIM;

    const group = new Group();
    const visual = new Group();

    const bodyMat = new MeshStandardMaterial({
      color: bodyCol.clone(),
      emissive: bodyCol.clone(),
      emissiveIntensity: 0.38,
      roughness: 0.28,
      metalness: 0.42
    });
    const trimMat = new MeshStandardMaterial({
      color: trimCol.clone(),
      emissive: trimCol.clone(),
      emissiveIntensity: 0.22,
      roughness: 0.32,
      metalness: 0.68
    });
    const darkMat = new MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.45,
      metalness: 0.72
    });

    if (u.type === 'train') {
      const hull = new Mesh(g.trBase, bodyMat);
      hull.position.y = 0.28;
      hull.castShadow = true;
      visual.add(hull);
      const w1 = new Mesh(g.trWheel, darkMat);
      w1.position.set(-0.34, 0.14, 0);
      visual.add(w1);
      const w2 = new Mesh(g.trWheel, darkMat);
      w2.position.set(0.34, 0.14, 0);
      visual.add(w2);
      const turret = new Mesh(g.trTurret, trimMat);
      turret.position.y = 0.56;
      visual.add(turret);
      const barrel = new Mesh(g.trBarrel, darkMat);
      barrel.position.set(0.46, 0.58, 0);
      visual.add(barrel);
    } else if (u.type === 'airborne') {
      const base = new Mesh(g.airBase, darkMat);
      base.position.y = 0.08;
      visual.add(base);
      const crys = new Mesh(g.airCrystal, bodyMat);
      crys.position.y = 1.08;
      crys.scale.set(0.88, 1.38, 0.88);
      crys.castShadow = true;
      visual.add(crys);
      const wing = new Mesh(g.airWing, trimMat);
      wing.position.y = 1.04;
      wing.rotation.y = Math.PI / 8;
      visual.add(wing);
    } else if (u.type === 'fleet') {
      const hull = new Mesh(g.shipHull, bodyMat);
      hull.position.y = 0.22;
      hull.castShadow = true;
      visual.add(hull);
      const bow = new Mesh(g.shipBow, bodyMat);
      bow.position.set(0.88, 0.22, 0);
      visual.add(bow);
      const bridge = new Mesh(g.shipBridge, trimMat);
      bridge.position.set(-0.18, 0.5, 0);
      visual.add(bridge);
      const mast = new Mesh(g.shipMast, darkMat);
      mast.position.set(-0.18, 0.84, 0);
      visual.add(mast);
    } else {
      // infantry: 六角底座＋高挺戰旗菱柱
      const base = new Mesh(g.infBase, darkMat);
      base.position.y = 0.16;
      base.castShadow = true;
      visual.add(base);
      const banner = new Mesh(g.infBanner, bodyMat);
      banner.position.y = 0.86;
      banner.scale.set(0.8, 1.52, 0.8);
      banner.castShadow = true;
      visual.add(banner);
    }
    group.add(visual);

    // 斷補橘紅警報環與頭頂菱晶
    const unsupRingMat = new MeshBasicMaterial({
      color: WG_COL_UNSUPPLIED.clone(),
      transparent: true,
      opacity: 0.92,
      side: DoubleSide,
      depthWrite: false,
      blending: AdditiveBlending
    });
    const unsupRing = new Mesh(g.unsupRing, unsupRingMat);
    unsupRing.position.y = 0.08;
    unsupRing.visible = false;
    unsupRing.renderOrder = 14;
    group.add(unsupRing);

    const unsupAlertMat = new MeshBasicMaterial({
      color: 0xff5a1f,
      transparent: true,
      opacity: 0.96
    });
    const unsupAlert = new Mesh(g.unsupDiamond, unsupAlertMat);
    unsupAlert.position.y = 1.92;
    unsupAlert.visible = false;
    unsupAlert.renderOrder = 15;
    group.add(unsupAlert);

    // 步兵「掘壕固守」六角青藍盾環
    const entrenchMat = new MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      side: DoubleSide,
      depthWrite: false,
      blending: AdditiveBlending
    });
    const entrenchRing = new Mesh(g.entrenchRing, entrenchMat);
    entrenchRing.position.y = 0.09;
    entrenchRing.visible = false;
    entrenchRing.renderOrder = 13;
    group.add(entrenchRing);

    // v5.0 名將頭頂懸浮自轉金色菱冠徽記
    const cmdCrownGroup = new Group();
    cmdCrownGroup.position.y = 2.04;
    cmdCrownGroup.visible = false;
    const cmdCrownMat = new MeshStandardMaterial({
      color: WG_COL_COMMANDER.clone(),
      emissive: new Color('#f59e0b'),
      emissiveIntensity: 0.72,
      roughness: 0.18,
      metalness: 0.85
    });
    const cmdGem = new Mesh(g.cmdCrown, cmdCrownMat);
    cmdGem.scale.set(0.86, 1.25, 0.86);
    cmdGem.renderOrder = 16;
    cmdCrownGroup.add(cmdGem);
    const cmdHaloMat = new MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.88,
      side: DoubleSide,
      depthWrite: false,
      blending: AdditiveBlending
    });
    const cmdHalo = new Mesh(g.cmdHalo, cmdHaloMat);
    cmdHalo.position.y = -0.22;
    cmdHalo.renderOrder = 15;
    cmdCrownGroup.add(cmdHalo);
    group.add(cmdCrownGroup);

    const hitMat = new MeshBasicMaterial({ visible: false });
    const hitMesh = new Mesh(g.unitHit, hitMat);
    const node = {
      id: u.id,
      type: u.type,
      faction: u.faction,
      group,
      visual,
      bodyMat,
      trimMat,
      unsupRing,
      unsupRingMat,
      unsupAlert,
      entrenchRing,
      entrenchMat,
      cmdCrownGroup,
      cmdCrownMat,
      cmdHaloMat,
      hitMesh,
      baseY: 1.4,
      data: u,
      disposables: [bodyMat, trimMat, darkMat, unsupRingMat, unsupAlertMat, entrenchMat, cmdCrownMat, cmdHaloMat, hitMat]
    };
    hitMesh.userData = { hitType: 'wgUnit', ref: node };
    group.add(hitMesh);

    this.wgUnitsGroup.add(group);
    return node;
  }

  _ensureWargameRings() {
    const g = this._ensureWargameSharedGeos();
    if (!this.wgSelectRing) {
      const selMat = new MeshBasicMaterial({
        color: WG_COL_SELECTED.clone(),
        transparent: true,
        opacity: 0.95,
        side: DoubleSide,
        depthWrite: false,
        blending: AdditiveBlending
      });
      this.wgSelectRing = new Mesh(g.selRing, selMat);
      this.wgSelectRing.visible = false;
      this.wgSelectRing.renderOrder = 14;
      this.wgPreviewGroup.add(this.wgSelectRing);
    }
    if (!this.wgAirRangeRing) {
      const segs = 72;
      const rPts = [];
      for (let i = 0; i <= segs; i++) {
        const ang = (i / segs) * Math.PI * 2;
        rPts.push(new Vector3(Math.cos(ang) * GAME_AIRBORNE_RANGE_WORLD, 0.09, Math.sin(ang) * GAME_AIRBORNE_RANGE_WORLD));
      }
      const rGeo = new BufferGeometry().setFromPoints(rPts);
      const rMat = new LineDashedMaterial({
        color: 0x38bdf8,
        dashSize: 0.75,
        gapSize: 0.45,
        transparent: true,
        opacity: 0.85,
        depthWrite: false
      });
      this.wgAirRangeRing = new Line(rGeo, rMat);
      this.wgAirRangeRing.computeLineDistances();
      this.wgAirRangeRing.visible = false;
      this.wgAirRangeRing.renderOrder = 12;
      this.wgPreviewGroup.add(this.wgAirRangeRing);
    }
  }

  _ensureWargameCityNodes(cities) {
    if (!cities?.length) return;
    const g = this._ensureWargameSharedGeos();
    const hitMat = new MeshBasicMaterial({ visible: false });

    for (const c of cities) {
      if (this.wgCityNodeById.has(c.id)) continue;
      const isOutpost = Boolean(c.isOutpost);
      const w = svgToWorld(c.coords.x, c.coords.y);
      const plateKey = findContainingPlateKey(c.coords);
      const group = new Group();
      group.position.set(w.x, 1.1, w.z);

      const outerMat = new MeshBasicMaterial({
        color: WG_COL_NEUTRAL.clone(),
        transparent: true,
        opacity: isOutpost ? 0.72 : 0.78,
        side: DoubleSide,
        depthWrite: false,
        blending: AdditiveBlending
      });
      const outerRing = new Mesh(isOutpost ? g.outpostOuter : g.cityOuter, outerMat);
      outerRing.position.y = 0.08;
      outerRing.renderOrder = 9;
      group.add(outerRing);

      const innerMat = new MeshBasicMaterial({
        color: WG_COL_NEUTRAL.clone(),
        transparent: true,
        opacity: 0.45,
        side: DoubleSide,
        depthWrite: false
      });
      const innerRing = new Mesh(isOutpost ? g.outpostInner : g.cityInner, innerMat);
      innerRing.position.y = 0.07;
      innerRing.renderOrder = 8;
      group.add(innerRing);

      const coreMat = new MeshStandardMaterial({
        color: WG_COL_NEUTRAL.clone(),
        emissive: WG_COL_NEUTRAL.clone(),
        emissiveIntensity: isOutpost ? 0.34 : 0.4,
        roughness: 0.3,
        metalness: 0.5
      });
      const core = new Mesh(isOutpost ? g.outpostCore : g.cityCore, coreMat);
      core.position.y = isOutpost ? 0.10 : 0.17;
      group.add(core);

      // 斷橋紅色「✕」標記
      const sabGroup = new Group();
      sabGroup.position.y = isOutpost ? 0.54 : 0.65;
      sabGroup.scale.setScalar(isOutpost ? 0.82 : 1.0);
      sabGroup.visible = false;
      const sabMat = new MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.96 });
      const b1 = new Mesh(g.sabBar, sabMat);
      b1.rotation.y = Math.PI / 4;
      sabGroup.add(b1);
      const b2 = new Mesh(g.sabBar, sabMat);
      b2.rotation.y = -Math.PI / 4;
      sabGroup.add(b2);
      group.add(sabGroup);

      // v5.0 前進野戰機場跑道青藍光標
      const airfieldGroup = new Group();
      airfieldGroup.position.set(isOutpost ? 1.12 : 1.42, 0.12, isOutpost ? 0.34 : 0.42);
      airfieldGroup.rotation.y = -0.35;
      airfieldGroup.visible = false;
      const afStripMat = new MeshBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.72,
        depthWrite: false
      });
      const afEdgeMat = new MeshBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        blending: AdditiveBlending
      });
      const strip = new Mesh(g.airfieldStrip, afStripMat);
      strip.renderOrder = 10;
      airfieldGroup.add(strip);
      const edgeL = new Mesh(g.airfieldEdge, afEdgeMat);
      edgeL.position.z = 0.15;
      edgeL.renderOrder = 11;
      airfieldGroup.add(edgeL);
      const edgeR = new Mesh(g.airfieldEdge, afEdgeMat);
      edgeR.position.z = -0.15;
      edgeR.renderOrder = 11;
      airfieldGroup.add(edgeR);
      group.add(airfieldGroup);

      const hitMesh = new Mesh(isOutpost ? g.outpostHit : g.cityHit, hitMat);
      const node = {
        id: c.id,
        isOutpost,
        plateKey,
        coords: c.coords,
        group,
        outerRing,
        outerMat,
        innerRing,
        innerMat,
        core,
        coreMat,
        sabGroup,
        airfieldGroup,
        afEdgeMat,
        hitMesh,
        highlight: null,
        data: c
      };
      hitMesh.userData = { hitType: 'wgCity', ref: node };
      group.add(hitMesh);

      this.wgCityNodesGroup.add(group);
      this.wgCityNodes.push(node);
      this.wgCityNodeById.set(c.id, node);
    }
  }

  _clearWargameSupplyBeads() {
    for (const bead of this.wgSupplyBeads) {
      this.wgEdgesGroup.remove(bead.mesh);
      bead.mat?.dispose?.();
    }
    this.wgSupplyBeads = [];
  }

  _clearWargameSalvos() {
    for (const sv of this.wgSalvoItems) {
      this.wgFlashesGroup.remove(sv.root);
      sv.disposables?.forEach((d) => d.dispose?.());
    }
    this.wgSalvoItems = [];
  }

  _rebuildWargameEdges(edges) {
    this._clearWargameSupplyBeads();
    for (const item of this.wgEdgeItems) {
      this.wgEdgesGroup.remove(item.obj);
      item.geo.dispose?.();
      item.mat.dispose?.();
    }
    this.wgEdgeItems = [];
    if (!edges?.length) return;

    const g = this._ensureWargameSharedGeos();

    for (const e of edges) {
      const a = svgToWorld(e.ca.x, e.ca.y);
      const b = svgToWorld(e.cb.x, e.cb.y);
      const pa = this.platesByKey.get(findContainingPlateKey(e.ca));
      const pb = this.platesByKey.get(findContainingPlateKey(e.cb));
      const ya = e.type === 'sea' ? 0.35 : (pa ? pa.targetHeight : 1.0) + 0.14;
      const yb = e.type === 'sea' ? 0.35 : (pb ? pb.targetHeight : 1.0) + 0.14;

      let geo;
      let mat;
      let obj;
      let flowCurve = null;
      const isAlertRail = e.type === 'rail' && (e.sabotaged || e.cutOff);

      if (e.type === 'rail') {
        const col = isAlertRail
          ? 0xef4444
          : e.ownerTint === 'republic'
            ? 0xfca5a5
            : e.ownerTint === 'coalition'
              ? 0x93c5fd
              : 0xfde047;
        const mid = new Vector3((a.x + b.x) * 0.5, Math.max(ya, yb) + 0.18, (a.z + b.z) * 0.5);
        flowCurve = new QuadraticBezierCurve3(new Vector3(a.x, ya, a.z), mid, new Vector3(b.x, yb, b.z));
        geo = new TubeGeometry(flowCurve, 14, isAlertRail ? 0.14 : 0.11, 5, false);
        mat = new MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: isAlertRail ? 0.95 : 0.86,
          depthWrite: false
        });
        obj = new Mesh(geo, mat);
        obj.renderOrder = 6;
      } else if (e.type === 'sea') {
        flowCurve = createArcCurve(e.ca, e.cb, 14, 0.38, 1.35);
        const pts = flowCurve.getPoints(24);
        geo = new BufferGeometry().setFromPoints(pts);
        mat = new LineDashedMaterial({
          color: e.supplyStrait ? 0x22d3ee : 0x0284c7,
          dashSize: e.supplyStrait ? 0.65 : 0.45,
          gapSize: e.supplyStrait ? 0.35 : 0.55,
          transparent: true,
          opacity: e.supplyStrait ? 0.82 : 0.5,
          depthWrite: false
        });
        obj = new Line(geo, mat);
        obj.computeLineDistances();
        obj.renderOrder = 5;
      } else {
        const pts = [new Vector3(a.x, ya, a.z), new Vector3(b.x, yb, b.z)];
        geo = new BufferGeometry().setFromPoints(pts);
        mat = new LineDashedMaterial({
          color: e.ownerTint === 'neutral' ? 0x64748b : 0x94a3b8,
          dashSize: 0.42,
          gapSize: 0.42,
          transparent: true,
          opacity: 0.42,
          depthWrite: false
        });
        obj = new Line(geo, mat);
        obj.computeLineDistances();
        obj.renderOrder = 5;
      }

      this.wgEdgesGroup.add(obj);
      this.wgEdgeItems.push({ obj, geo, mat, sabotaged: isAlertRail, type: e.type });

      // 沿連通且未斷橋之鐵路／海峽補給線加入 2 顆緩慢流動光珠
      if (flowCurve && (e.supplyFlow === 'republic' || e.supplyFlow === 'coalition')) {
        const beadCol = e.supplyFlow === 'republic' ? WG_COL_SUPPLY_REP : WG_COL_SUPPLY_COA;
        for (let k = 0; k < 2; k++) {
          const beadMat = new MeshBasicMaterial({
            color: beadCol.clone(),
            transparent: true,
            opacity: 0.92,
            depthWrite: false,
            blending: AdditiveBlending
          });
          const mesh = new Mesh(g.supplyBead, beadMat);
          mesh.renderOrder = 10;
          this.wgEdgesGroup.add(mesh);
          this.wgSupplyBeads.push({
            mesh,
            mat: beadMat,
            curve: flowCurve,
            offset: k * 0.5,
            speed: e.type === 'rail' ? 0.24 : 0.17
          });
        }
      }
    }
  }

  _clearWargameUnits() {
    for (const node of this.wgUnitNodes.values()) {
      this.wgUnitsGroup.remove(node.group);
      node.disposables?.forEach((d) => d.dispose?.());
    }
    this.wgUnitNodes.clear();
    this.wgUnitAnims.clear();
  }

  setWargameHoverArc(fromCoords, toCoords, colorHex = 0xfacc15) {
    if (this.wgHoverArcItem) {
      this.wgPreviewGroup.remove(this.wgHoverArcItem.root);
      this.wgHoverArcItem.disposables?.forEach((d) => d.dispose?.());
      this.wgHoverArcItem = null;
    }
    if (!this.wargameMode || !fromCoords || !toCoords) return;

    const g = this._ensureWargameSharedGeos();
    const curve = createArcCurve(fromCoords, toCoords, -12, 2.0, 4.8);
    const root = new Group();
    const tubeGeo = new TubeGeometry(curve, 24, 0.14, 6, false);
    const tubeMat = new MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: AdditiveBlending
    });
    const tube = new Mesh(tubeGeo, tubeMat);
    tube.renderOrder = 14;
    root.add(tube);

    const headMat = new MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.96,
      depthWrite: false
    });
    const head = new Mesh(g.arcHead, headMat);
    const ep = curve.getPointAt(1);
    const et = curve.getTangentAt(1);
    head.position.copy(ep);
    head.lookAt(ep.x + et.x, ep.y + et.y, ep.z + et.z);
    head.renderOrder = 15;
    root.add(head);

    this.wgPreviewGroup.add(root);
    this.wgHoverArcItem = { root, disposables: [tubeGeo, tubeMat, headMat] };
  }

  animateWargameUnitMove(unitId, fromCoords, toCoords, { durationMs = 380, bounceBack = false, isAirborne = false } = {}) {
    const node = this.wgUnitNodes.get(unitId);
    if (!node || !fromCoords || !toCoords) return;
    const fw = svgToWorld(fromCoords.x, fromCoords.y);
    const tw = svgToWorld(toCoords.x, toCoords.y);
    const fp = this.platesByKey.get(findContainingPlateKey(fromCoords));
    const tp = this.platesByKey.get(findContainingPlateKey(toCoords));
    const fy = (fp ? fp.currentHeight : 1.0) + 0.16;
    const ty = (tp ? tp.currentHeight : 1.0) + 0.16;

    this.wgUnitAnims.set(unitId, {
      node,
      startPos: new Vector3(fw.x, fy, fw.z),
      endPos: new Vector3(tw.x, ty, tw.z),
      arcHeight: isAirborne ? 6.0 : 1.8,
      bounceBack,
      startTime: performance.now(),
      duration: durationMs
    });
  }

  triggerWargameShake(durationMs = 180, intensity = 0.34) {
    this.wgShake = {
      startTime: performance.now(),
      duration: Math.max(80, durationMs),
      intensity: Math.max(0.05, Math.min(0.8, intensity))
    };
  }

  /**
   * 3D 砲火齊射軌跡：發射 3～5 道弧線砲彈光點飛向目標，落地觸發光柱、擴散衝擊環與鏡頭微震
   */
  spawnWargameSalvo(fromCoords, toCoords, colorHex = 0xf97316, count = 4) {
    if (!toCoords) return;
    if (!fromCoords) {
      this.spawnWargameCombatFlash(toCoords, colorHex, 0.95);
      this.triggerWargameShake(180, 0.34);
      return;
    }
    const g = this._ensureWargameSharedGeos();
    const shellCount = Math.max(3, Math.min(5, count | 0));
    const fp = this.platesByKey.get(findContainingPlateKey(fromCoords));
    const tp = this.platesByKey.get(findContainingPlateKey(toCoords));
    const baseY = Math.max(fp ? fp.currentHeight : 1.0, tp ? tp.currentHeight : 1.0) + 0.45;

    for (let i = 0; i < shellCount; i++) {
      const spreadBend = (i - (shellCount - 1) * 0.5) * 10;
      const arcH = 4.6 + (i % 3) * 1.15;
      const curve = createArcCurve(fromCoords, toCoords, spreadBend, baseY, arcH);
      const root = new Group();
      root.visible = false;

      const coreMat = new MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.98,
        depthWrite: false,
        blending: AdditiveBlending
      });
      const core = new Mesh(g.salvoCore, coreMat);
      core.renderOrder = 16;
      root.add(core);

      const trailCount = 6;
      const trailArr = new Float32Array(trailCount * 3);
      const trailGeo = new BufferGeometry();
      trailGeo.setAttribute('position', new BufferAttribute(trailArr, 3));
      const trailMat = new LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: AdditiveBlending
      });
      const trail = new Line(trailGeo, trailMat);
      trail.renderOrder = 15;
      root.add(trail);

      this.wgFlashesGroup.add(root);
      this.wgSalvoItems.push({
        root,
        core,
        trailGeo,
        trailArr,
        trailCount,
        curve,
        toCoords,
        colorHex,
        startTime: this.elapsed + i * 0.055,
        duration: 0.34,
        triggerFlash: i === 0 || i === shellCount - 1,
        disposables: [coreMat, trailGeo, trailMat]
      });
    }
  }

  spawnWargameCombatFlash(coords, colorHex = 0xfacc15, durationSec = 1.05) {
    if (!coords) return;
    const w = svgToWorld(coords.x, coords.y);
    const plate = this.platesByKey.get(findContainingPlateKey(coords));
    const y = (plate ? plate.currentHeight : 1.0) + 0.2;
    const root = new Group();
    root.position.set(w.x, y, w.z);

    const beamGeo = new CylinderGeometry(0.45, 1.25, 12.0, 16, 1, true);
    beamGeo.translate(0, 6.0, 0);
    const beamMat = createBeamMaterial(colorHex);
    beamMat.uniforms.uOpacity.value = 0.96;
    const beam = new Mesh(beamGeo, beamMat);
    beam.renderOrder = 15;
    root.add(beam);

    const ringGeo = new RingGeometry(0.95, 1.65, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      side: DoubleSide,
      depthWrite: false,
      blending: AdditiveBlending
    });
    const ring = new Mesh(ringGeo, ringMat);
    ring.position.y = 0.18;
    ring.renderOrder = 15;
    root.add(ring);

    this.wgFlashesGroup.add(root);
    this.wgFlashItems.push({
      root,
      beamMat,
      ring,
      ringMat,
      startTime: this.elapsed,
      duration: durationSec,
      disposables: [beamGeo, beamMat, ringGeo, ringMat]
    });
  }

  getProjectedWargameCities() {
    if (!this.wargameMode || !this.wargameView?.cities) return [];
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const tmp = this._projVec;
    const out = [];
    for (const c of this.wargameView.cities) {
      const node = this.wgCityNodeById.get(c.id);
      const posY = (node ? node.group.position.y : 1.1) + (c.isOutpost ? 0.44 : 0.55);
      const world = svgToWorld(c.coords.x, c.coords.y);
      tmp.set(world.x, posY, world.z);
      tmp.project(this.camera);
      if (tmp.z < -1 || tmp.z > 1) continue;
      const sx = (tmp.x * 0.5 + 0.5) * w;
      const sy = (-tmp.y * 0.5 + 0.5) * h;
      if (sx < -60 || sx > w + 60 || sy < -40 || sy > h + 40) continue;
      out.push({ id: c.id, x: sx, y: sy, city: c });
    }
    return out;
  }

  /**
   * 切換／更新《東大陸輕戰棋》v4.0 3D 覆蓋層。傳入 null 時完整清除並無損復原史實沙盤。
   */
  setWargameVisualState(wgView) {
    if (!wgView) {
      if (!this.wargameMode) return;
      this.wargameMode = false;
      this.wargameView = null;
      this.wargameGroup.visible = false;
      this.setWargameHoverArc(null, null);
      this._clearWargameSupplyBeads();
      this._clearWargameSalvos();
      this._clearWargameUnits();
      this._wgEdgeKey = '';
      this.wgShake = null;
      for (const fl of this.wgFlashItems) {
        this.wgFlashesGroup.remove(fl.root);
        fl.disposables?.forEach((d) => d.dispose?.());
      }
      this.wgFlashItems = [];
      if (this.wgSelectRing) this.wgSelectRing.visible = false;
      if (this.wgAirRangeRing) this.wgAirRangeRing.visible = false;

      // 無損復原史實圖層、紫點時間軸與動態佔領斜線
      this.setLayers(this.layers);
      if (this.popDotsMat) {
        this.popDotsMat.uniforms.uMonth.value = this.month;
      }
      this.occOverlayMat.opacity = this.mapMode === 'political' ? 1.0 : this.mapMode === 'factions' ? 0.78 : 0.0;
      this._lastOccMonth = -999;
      this.setMonth(this.month);
      this.hovered = null;
      this.callbacks.onHover?.(null, 0, 0);
      return;
    }

    // 若自總署長模式直切，先隱藏 gameGroup
    if (this.gameMode) {
      this.gameMode = false;
      this.gameGroup.visible = false;
    }

    this.wargameMode = true;
    this.wargameView = wgView;
    this.wargameGroup.visible = true;

    // 只保留 3D 地形板塊與戰棋覆蓋層（隱藏史實城市／箭頭／戰役／鐵路／資源避免重疊）
    this.territoryGroup.visible = true;
    this.citiesGroup.visible = false;
    this.railwaysGroup.visible = false;
    this.resourcesGroup.visible = false;
    this.frontlineGroup.visible = false;
    this.arrowsGroup.visible = false;
    this.battlesGroup.visible = false;
    this.minorBattlesGroup.visible = false;
    this.demonZonesGroup.visible = false;
    this.barsGroup.visible = false;
    this.occOverlayMat.opacity = 0.0;

    // 同步低調紫點人口層
    this.popDotsGroup.visible = Boolean(wgView.showPopDots);
    if (this.popDotsMat) {
      this.popDotsMat.uniforms.uMonth.value = wgView.casualtyMonth ?? 0;
      this._popDotsHeightsDirty = true;
    }

    // 16 國板塊保留原國低飽和底色並與陣營色輕微混合（lerp 0.38），改以高亮邊線與高度落差表現歸屬
    for (const plate of this.plates) {
      if (plate.overlayMesh) plate.overlayMesh.visible = false;
      const pst = wgView.plateStates?.[plate.key];
      if (pst?.owner === 'republic') {
        plate.targetTopColor.copy(plate.baseTopColor).lerp(WG_COL_REPUBLIC, 0.38);
        plate.targetEdgeColor.copy(WG_COL_REPUBLIC_BORDER);
        plate.targetEdgeOpacity = 0.96;
        plate.targetHeight = pst.height ?? 1.48;
      } else if (pst?.owner === 'coalition') {
        plate.targetTopColor.copy(plate.baseTopColor).lerp(WG_COL_COALITION, 0.38);
        plate.targetEdgeColor.copy(WG_COL_COALITION_BORDER);
        plate.targetEdgeOpacity = 0.86;
        plate.targetHeight = pst.height ?? 0.98;
      } else {
        plate.targetTopColor.copy(plate.baseTopColor).lerp(BASE_SLATE, 0.25);
        plate.targetEdgeColor.copy(WG_COL_NEUTRAL);
        plate.targetEdgeOpacity = 0.55;
        plate.targetHeight = pst?.height ?? 0.92;
      }
    }

    // 30 節點圓環／六角據點
    this._ensureWargameRings();
    this._ensureWargameCityNodes(wgView.cities);
    for (const c of wgView.cities || []) {
      const node = this.wgCityNodeById.get(c.id);
      if (!node) continue;
      node.data = c;
      node.highlight = c.highlight;

      const ownerCol = c.fogged
        ? WG_COL_FOG
        : c.owner === 'republic'
          ? WG_COL_REPUBLIC
          : c.owner === 'coalition'
            ? WG_COL_COALITION
            : WG_COL_NEUTRAL;

      let ringCol = ownerCol;
      let outerOp = c.fogged ? 0.34 : (c.isObjective ? 0.92 : 0.72);
      if (c.highlight === 'commander') { ringCol = WG_COL_COMMANDER; outerOp = 1.0; }
      else if (c.highlight === 'engineer') { ringCol = WG_COL_ENGINEER; outerOp = 0.98; }
      else if (c.highlight === 'power') { ringCol = WG_COL_POWER; outerOp = 0.99; }
      else if (c.highlight === 'move') { ringCol = WG_COL_MOVE; outerOp = 0.95; }
      else if (c.highlight === 'attack') { ringCol = WG_COL_ATTACK; outerOp = 0.98; }
      else if (c.highlight === 'sabotage') { ringCol = WG_COL_SABOTAGE; outerOp = 0.98; }
      else if (c.highlight === 'bombard') { ringCol = WG_COL_BOMBARD; outerOp = 0.98; }
      else if (c.highlight === 'recruit') { ringCol = WG_COL_RECRUIT; outerOp = 0.98; }
      else if (c.highlight === 'selected') { ringCol = WG_COL_SELECTED; outerOp = 0.95; }

      node.outerMat.color.copy(ringCol);
      node.outerMat.opacity = outerOp;
      node.innerMat.color.copy(ownerCol);
      node.innerMat.opacity = c.fogged ? 0.14 : (c.supplied ? 0.36 : 0.14);
      node.coreMat.color.copy(ownerCol);
      node.coreMat.emissive.copy(c.fogged ? WG_COL_FOG : (c.sabotaged ? WG_COL_ATTACK : c.breached ? WG_COL_POWER : ownerCol));
      node.coreMat.emissiveIntensity = c.fogged ? 0.12 : (c.isObjective ? 0.72 : 0.36);
      node.sabGroup.visible = Boolean(c.sabotaged && !c.fogged);
      if (node.airfieldGroup) {
        node.airfieldGroup.visible = Boolean(c.hasAirfield && !c.fogged);
      }
    }

    // 60 條連線網與流動補給光珠（僅在歸屬、斷橋或補給流向變化時重建）
    const edgeSig = (wgView.edges || [])
      .map((e) => `${e.ownerTint}:${e.sabotaged ? 1 : 0}:${e.supplyFlow || ''}:${e.cutOff ? 1 : 0}`)
      .join('|');
    if (edgeSig !== this._wgEdgeKey) {
      this._wgEdgeKey = edgeSig;
      this._rebuildWargameEdges(wgView.edges);
    }

    // 敵我全部立體棋子
    const liveIds = new Set();
    for (const u of wgView.units || []) {
      liveIds.add(u.id);
      let node = this.wgUnitNodes.get(u.id);
      if (!node) {
        node = this._createWargameUnitNode(u);
        this.wgUnitNodes.set(u.id, node);
      }
      node.data = u;
      node.group.visible = true;
      const plate = this.platesByKey.get(findContainingPlateKey(u.coords));
      const baseY = (plate ? plate.currentHeight : 1.0) + 0.14;
      node.baseY = baseY;
      if (!this.wgUnitAnims.has(u.id)) {
        const w = svgToWorld(u.coords.x, u.coords.y);
        node.group.position.set(w.x, baseY, w.z);
      }
      node.bodyMat.emissiveIntensity = u.selected
        ? 0.92
        : u.hasActed
          ? 0.08
          : 0.42;
      node.trimMat.emissiveIntensity = u.selected ? 0.65 : 0.22;
      node.unsupRing.visible = Boolean(u.unsupplied);
      node.unsupAlert.visible = Boolean(u.unsupplied);
      if (node.entrenchRing) node.entrenchRing.visible = Boolean(u.entrenched);
      if (node.cmdCrownGroup) node.cmdCrownGroup.visible = Boolean(u.commanderId);
    }
    for (const [id, node] of this.wgUnitNodes.entries()) {
      if (!liveIds.has(id)) {
        this.wgUnitsGroup.remove(node.group);
        node.disposables?.forEach((d) => d.dispose?.());
        this.wgUnitNodes.delete(id);
        this.wgUnitAnims.delete(id);
      }
    }

    // 選中金環與動態空降虛線圈（嚴冬縮至 420 km）
    const selNode = wgView.selectedUnitId ? this.wgUnitNodes.get(wgView.selectedUnitId) : null;
    if (this.wgSelectRing) {
      if (selNode && selNode.group.visible) {
        this.wgSelectRing.visible = true;
        this.wgSelectRing.position.set(selNode.group.position.x, selNode.baseY + 0.06, selNode.group.position.z);
      } else {
        this.wgSelectRing.visible = false;
      }
    }
    if (this.wgAirRangeRing) {
      if (wgView.airRangeCoords) {
        const aw = svgToWorld(wgView.airRangeCoords.x, wgView.airRangeCoords.y);
        const ap = this.platesByKey.get(findContainingPlateKey(wgView.airRangeCoords));
        const ratio = (wgView.airRangeKm || 600) / 600;
        this.wgAirRangeRing.visible = true;
        this.wgAirRangeRing.scale.set(ratio, 1, ratio);
        this.wgAirRangeRing.position.set(aw.x, (ap ? ap.currentHeight : 1.0) + 0.22, aw.z);
      } else {
        this.wgAirRangeRing.visible = false;
      }
    }
  }

  _animateWargame(dt, lerpSpeed) {
    const hoveredCityId = this.hovered?.type === 'wgCity' ? this.hovered.cityId : null;
    const hoveredUnitId = this.hovered?.type === 'wgUnit' ? this.hovered.unitId : null;

    for (let i = 0; i < this.wgCityNodes.length; i++) {
      const n = this.wgCityNodes[i];
      const plate = this.platesByKey.get(n.plateKey);
      n.group.position.y = (plate ? plate.currentHeight : 1.0) + 0.04;
      const isHov = hoveredCityId === n.id;
      let pulse = 1.0;
      if (n.highlight) {
        pulse = 1.0 + Math.sin(this.elapsed * 5.2 + i) * 0.14;
      } else if (n.data?.isObjective) {
        pulse = 1.0 + Math.sin(this.elapsed * 2.4 + i) * 0.06;
      }
      const sc = pulse * (isHov ? 1.22 : 1.0);
      n.outerRing.scale.set(sc, 1, sc);
      if (n.sabGroup.visible) {
        const sp = 1.0 + Math.sin(this.elapsed * 6.5 + i) * 0.14;
        n.sabGroup.scale.set(sp, sp, sp);
      }
      if (n.airfieldGroup?.visible && n.afEdgeMat) {
        n.afEdgeMat.opacity = 0.62 + Math.abs(Math.sin(this.elapsed * 3.0 + i)) * 0.36;
      }
    }

    // 斷橋／斷補鐵路紅線微閃爍
    for (let i = 0; i < this.wgEdgeItems.length; i++) {
      const ei = this.wgEdgeItems[i];
      if (ei.sabotaged) {
        ei.mat.opacity = 0.45 + Math.abs(Math.sin(this.elapsed * 6.5 + i)) * 0.55;
      }
    }

    // 流動補給光珠沿鐵路與海峽補給線推進
    for (let i = 0; i < this.wgSupplyBeads.length; i++) {
      const bead = this.wgSupplyBeads[i];
      const t = (this.elapsed * bead.speed + bead.offset) % 1;
      bead.curve.getPointAt(t, this._arrowPt);
      bead.mesh.position.copy(this._arrowPt);
      bead.mat.opacity = 0.55 + Math.sin(this.elapsed * 4.5 + i) * 0.35;
    }

    // 3D 砲火齊射彈道推進與落地衝擊波觸發
    for (let i = this.wgSalvoItems.length - 1; i >= 0; i--) {
      const sv = this.wgSalvoItems[i];
      const age = this.elapsed - sv.startTime;
      if (age < 0) continue;
      if (!sv.root.visible) sv.root.visible = true;
      const frac = age / sv.duration;
      if (frac >= 1) {
        this.wgFlashesGroup.remove(sv.root);
        sv.disposables?.forEach((d) => d.dispose?.());
        this.wgSalvoItems.splice(i, 1);
        if (sv.triggerFlash) {
          this.spawnWargameCombatFlash(sv.toCoords, sv.colorHex, 0.95);
          this.triggerWargameShake(180, 0.34);
        }
      } else {
        sv.curve.getPointAt(frac, this._arrowPt);
        sv.core.position.copy(this._arrowPt);
        for (let k = 0; k < sv.trailCount; k++) {
          const tk = Math.max(0, frac - k * 0.045);
          sv.curve.getPointAt(tk, this._arrowTan);
          sv.trailArr[k * 3] = this._arrowTan.x;
          sv.trailArr[k * 3 + 1] = this._arrowTan.y;
          sv.trailArr[k * 3 + 2] = this._arrowTan.z;
        }
        sv.trailGeo.attributes.position.needsUpdate = true;
      }
    }

    // 棋子移動拋物線動畫
    const nowMs = performance.now();
    for (const [uid, anim] of this.wgUnitAnims.entries()) {
      const rawT = Math.min(1, (nowMs - anim.startTime) / anim.duration);
      const effT = anim.bounceBack
        ? (rawT < 0.55 ? rawT / 0.55 : (1 - rawT) / 0.45)
        : rawT;
      const ease = effT * effT * (3 - 2 * effT);
      anim.node.group.position.lerpVectors(anim.startPos, anim.endPos, ease);
      anim.node.group.position.y += Math.sin(ease * Math.PI) * anim.arcHeight;
      if (rawT >= 1) this.wgUnitAnims.delete(uid);
    }

    // 立體棋子呼吸、懸停放大與斷補閃爍警報
    let idx = 0;
    for (const node of this.wgUnitNodes.values()) {
      idx++;
      if (!node.group.visible) continue;
      if (!this.wgUnitAnims.has(node.id)) {
        const plate = this.platesByKey.get(findContainingPlateKey(node.data.coords));
        node.baseY = (plate ? plate.currentHeight : 1.0) + 0.14;
        node.group.position.y = node.baseY;
      }
      const isHov = hoveredUnitId === node.id;
      const isSel = Boolean(node.data?.selected);
      const sc = isSel ? 1.18 : isHov ? 1.14 : 1.0;
      node.visual.scale.x += (sc - node.visual.scale.x) * lerpSpeed;
      node.visual.scale.y += (sc - node.visual.scale.y) * lerpSpeed;
      node.visual.scale.z += (sc - node.visual.scale.z) * lerpSpeed;

      if (node.type === 'airborne') {
        node.visual.position.y = Math.sin(this.elapsed * 3.2 + idx) * 0.14;
        node.visual.rotation.y += dt * 0.65;
      } else if (node.type === 'infantry') {
        node.visual.rotation.y += dt * 0.3;
      }

      if (node.data?.unsupplied) {
        const blink = 0.45 + Math.abs(Math.sin(this.elapsed * 7.2 + idx)) * 0.55;
        node.unsupRingMat.opacity = blink;
        const rp = 0.94 + Math.sin(this.elapsed * 6.0 + idx) * 0.16;
        node.unsupRing.scale.set(rp, 1, rp);
        node.unsupAlert.position.y = 1.9 + Math.sin(this.elapsed * 5.0 + idx) * 0.12;
        node.unsupAlert.rotation.y += dt * 3.2;
      }

      if (node.cmdCrownGroup?.visible) {
        const crownBaseY = node.data?.unsupplied ? 2.42 : 2.04;
        node.cmdCrownGroup.position.y = crownBaseY + Math.sin(this.elapsed * 3.6 + idx) * 0.11;
        node.cmdCrownGroup.rotation.y += dt * 2.2;
      }

      if (isSel && this.wgSelectRing && this.wgSelectRing.visible) {
        this.wgSelectRing.position.set(node.group.position.x, node.baseY + 0.06, node.group.position.z);
        const rp = 1.0 + Math.sin(this.elapsed * 5.0) * 0.14;
        this.wgSelectRing.scale.set(rp, 1, rp);
      }
    }

    // 戰鬥光柱淡出
    for (let i = this.wgFlashItems.length - 1; i >= 0; i--) {
      const fl = this.wgFlashItems[i];
      const age = this.elapsed - fl.startTime;
      if (age >= fl.duration) {
        this.wgFlashesGroup.remove(fl.root);
        fl.disposables?.forEach((d) => d.dispose?.());
        this.wgFlashItems.splice(i, 1);
      } else {
        const frac = Math.max(0, age / fl.duration);
        const fade = 1 - Math.pow(frac, 1.5);
        fl.beamMat.uniforms.uTime.value = this.elapsed;
        fl.beamMat.uniforms.uOpacity.value = 0.96 * fade;
        const rs = 0.85 + frac * 2.6;
        fl.ring.scale.set(rs, 1, rs);
        fl.ringMat.opacity = fade * 0.92;
      }
    }
  }

  animateCameraTo(destPos, destTarget, durationMs = 600, opts = {}) {
    this.tourDrift = null;
    this.cameraAnim = {
      startPos: this.camera.position.clone(),
      endPos: destPos.clone(),
      startTarget: this.controls.target.clone(),
      endTarget: destTarget.clone(),
      startTime: performance.now(),
      duration: durationMs,
      easeInOut: Boolean(opts.easeInOut),
      onDone: opts.onDone || null
    };
  }

  getCameraDistance() {
    return this.camera.position.distanceTo(this.controls.target);
  }

  getCameraState() {
    return {
      pos: this.camera.position.clone(),
      target: this.controls.target.clone()
    };
  }

  restoreCameraState(state, durationMs = 620) {
    if (!state?.pos || !state?.target) return;
    this.animateCameraTo(state.pos, state.target, durationMs, { easeInOut: true });
  }

  setCameraInstant(targetSvg, offsetObj) {
    this.cameraAnim = null;
    this.tourDrift = null;
    const w = svgToWorld(targetSvg.x, targetSvg.y);
    const tx = Math.max(-46, Math.min(46, w.x));
    const tz = Math.max(-28, Math.min(28, w.z));
    this.controls.target.set(tx, 0, tz);
    this.camera.position.set(tx + offsetObj.x, offsetObj.y, tz + offsetObj.z);
    this.controls.update();
  }

  flyToTourShot(targetSvg, camOffset, durationMs = 1350, orbitDriftRad = 0, driftDurationSec = 6.0) {
    const w = svgToWorld(targetSvg.x, targetSvg.y);
    const tx = Math.max(-46, Math.min(46, w.x));
    const tz = Math.max(-28, Math.min(28, w.z));
    const destTarget = new Vector3(tx, 0, tz);
    const destPos = new Vector3(tx + camOffset.x, camOffset.y, tz + camOffset.z);
    this.animateCameraTo(destPos, destTarget, durationMs, {
      easeInOut: true,
      onDone: () => {
        if (Math.abs(orbitDriftRad) > 1e-4) {
          this.tourDrift = {
            baseOffset: new Vector3(camOffset.x, camOffset.y, camOffset.z),
            target: destTarget.clone(),
            startTime: performance.now(),
            durationMs: Math.max(1000, driftDurationSec * 1000),
            totalAngle: orbitDriftRad
          };
        }
      }
    });
  }

  stopTourDrift() {
    this.tourDrift = null;
  }

  getWebGLCanvas() {
    return this.renderer.domElement;
  }

  getProjectedLabels() {
    if (!this.layers.labels) return [];
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const out = [];
    const tmp = this._projVec;

    for (const [nationId, geo] of Object.entries(COUNTRIES_GEO)) {
      const plates = this.platesByNation.get(nationId) || [];
      // 帝國標籤取西海本土板塊（非 pathIndex=2 東大陸屬地）避免隨屬地升降
      const homelandPlate = nationId === 'empire'
        ? plates.find((p) => p.pathIndex !== OCCUPATION_RULES.westClipTarget.pathIndex) || plates[0]
        : plates[0];
      const refY = homelandPlate ? homelandPlate.currentHeight + 0.55 : 1.5;
      const world = svgToWorld(geo.label.x, geo.label.y);
      tmp.set(world.x, refY, world.z);
      tmp.project(this.camera);

      if (tmp.z < -1 || tmp.z > 1) continue;
      const sx = (tmp.x * 0.5 + 0.5) * w;
      const sy = (-tmp.y * 0.5 + 0.5) * h;
      if (sx < -60 || sx > w + 60 || sy < -40 || sy > h + 40) continue;

      const occupied = (this.mapMode === 'political' || this.mapMode === 'factions')
        && plates.length > 0
        && plates.every((p) => p.status === 'occupied');
      out.push({
        id: nationId,
        name: geo.shortName,
        x: sx,
        y: sy,
        color: occupied ? '#fca5a5' : geo.color,
        occupied
      });
    }
    return out;
  }

  getProjectedTroopLabels() {
    if (this.gameMode || this.wargameMode || !this.layers.troops || this.month <= 0) return [];
    const items = this._activeTroopLabels;
    if (!items || items.length === 0) return [];

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const yHeight = 1.65;
    const vAnchor = this._troopProjAnchor;
    const vFrom = this._troopProjFrom;
    const vTo = this._troopProjTo;
    const out = [];

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const wa = svgToWorld(it.anchorSvg.x, it.anchorSvg.y);
      vAnchor.set(wa.x, yHeight, wa.z);
      vAnchor.project(this.camera);

      if (vAnchor.z < -1 || vAnchor.z > 1) continue;
      const sx = (vAnchor.x * 0.5 + 0.5) * w;
      const sy = (-vAnchor.y * 0.5 + 0.5) * h;
      if (sx < -120 || sx > w + 120 || sy < -60 || sy > h + 60) continue;

      const wf = svgToWorld(it.tangentFromSvg.x, it.tangentFromSvg.y);
      const wt = svgToWorld(it.tangentToSvg.x, it.tangentToSvg.y);
      vFrom.set(wf.x, yHeight, wf.z).project(this.camera);
      vTo.set(wt.x, yHeight, wt.z).project(this.camera);

      let angleDeg = 0;
      if (vFrom.z >= -1 && vFrom.z <= 1 && vTo.z >= -1 && vTo.z <= 1) {
        const p1x = (vFrom.x * 0.5 + 0.5) * w;
        const p1y = (-vFrom.y * 0.5 + 0.5) * h;
        const p2x = (vTo.x * 0.5 + 0.5) * w;
        const p2y = (-vTo.y * 0.5 + 0.5) * h;
        angleDeg = (Math.atan2(p2y - p1y, p2x - p1x) * 180) / Math.PI;
        while (angleDeg > 90) angleDeg -= 180;
        while (angleDeg < -90) angleDeg += 180;
      }

      out.push({
        id: it.id,
        kind: it.kind,
        faction: it.faction,
        pairGroup: it.pairGroup || null,
        rawValue: it.rawValue ?? null,
        text: it.text,
        subText: it.subText,
        x: sx,
        y: sy,
        angleDeg,
        opacity: it.opacity
      });
    }
    return out;
  }

  startLoop() {
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);

      const dt = Math.min(Math.max((now - this.lastFrameTime) / 1000, 0), 0.05);
      this.lastFrameTime = now;
      this.elapsed += dt;

      if (this.cameraAnim) {
        const rawT = Math.min(1, (now - this.cameraAnim.startTime) / this.cameraAnim.duration);
        const ease = this.cameraAnim.easeInOut
          ? (rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2)
          : (1 - Math.pow(1 - rawT, 3));
        this.camera.position.lerpVectors(this.cameraAnim.startPos, this.cameraAnim.endPos, ease);
        this.controls.target.lerpVectors(this.cameraAnim.startTarget, this.cameraAnim.endTarget, ease);
        if (rawT >= 1) {
          const cb = this.cameraAnim.onDone;
          this.cameraAnim = null;
          cb?.();
        }
      } else if (this.tourDrift) {
        const d = this.tourDrift;
        const frac = Math.min(1, (now - d.startTime) / d.durationMs);
        const angle = d.totalAngle * frac;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const bx = d.baseOffset.x;
        const bz = d.baseOffset.z;
        this.controls.target.copy(d.target);
        this.camera.position.set(
          d.target.x + bx * cosA - bz * sinA,
          d.baseOffset.y,
          d.target.z + bx * sinA + bz * cosA
        );
        if (frac >= 1) this.tourDrift = null;
      }

      this.controls.target.x = Math.max(-52, Math.min(52, this.controls.target.x));
      this.controls.target.z = Math.max(-34, Math.min(34, this.controls.target.z));
      this.controls.target.y = 0;
      this.controls.update();

      this.animateScene(dt);

      let shaking = false;
      if (this.wgShake) {
        const sT = (now - this.wgShake.startTime) / this.wgShake.duration;
        if (sT >= 1) {
          this.wgShake = null;
        } else {
          const decay = 1 - sT;
          const amp = this.wgShake.intensity * decay * decay;
          this._shakeOffset.set(
            Math.sin(now * 0.095) * amp,
            Math.cos(now * 0.13) * amp * 0.45,
            Math.sin(now * 0.115 + 1.3) * amp
          );
          this.camera.position.add(this._shakeOffset);
          shaking = true;
        }
      }

      this.renderer.render(this.scene, this.camera);

      if (shaking) {
        this.camera.position.sub(this._shakeOffset);
      }

      this.callbacks.onFrame?.();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  animateScene(dt) {
    const lerpSpeed = Math.min(1, dt * 6.5);
    const hoveredNation = this.hovered?.type === 'nation' ? this.hovered.nationId : null;
    const selectedNation = this.selected?.type === 'nation' ? this.selected.nationId : null;

    // 1. 板塊高度與顏色平滑過渡
    let plateHeightsChanged = false;
    for (const p of this.plates) {
      const prevH = p.currentHeight;
      const diffH = p.targetHeight - prevH;
      if (Math.abs(diffH) > 1e-4) {
        p.currentHeight = prevH + diffH * lerpSpeed;
        plateHeightsChanged = true;
      } else if (prevH !== p.targetHeight) {
        p.currentHeight = p.targetHeight;
        plateHeightsChanged = true;
      }
      p.mesh.scale.y = p.currentHeight;
      if (p.overlayMesh) {
        p.overlayMesh.position.y = p.currentHeight + 0.015;
      }
      p.edgeLine.position.y = p.currentHeight + 0.032;

      p.topMat.color.lerp(p.targetTopColor, lerpSpeed);
      p.edgeMat.color.lerp(p.targetEdgeColor, lerpSpeed);
      p.edgeMat.opacity += (p.targetEdgeOpacity - p.edgeMat.opacity) * lerpSpeed;

      const isSelected = selectedNation === p.nationId;
      const isHovered = hoveredNation === p.nationId;
      let targetEmissive = 0;
      if (isSelected) {
        p.topMat.emissive.copy(p.targetEdgeColor);
        p.sideMat.emissive.copy(p.targetEdgeColor);
        targetEmissive = 0.28;
      } else if (isHovered) {
        p.topMat.emissive.copy(p.targetEdgeColor);
        p.sideMat.emissive.copy(p.targetEdgeColor);
        targetEmissive = 0.16;
      }
      p.topMat.emissiveIntensity += (targetEmissive - p.topMat.emissiveIntensity) * lerpSpeed;
      p.sideMat.emissiveIntensity += (targetEmissive * 0.55 - p.sideMat.emissiveIntensity) * lerpSpeed;
    }
    if (plateHeightsChanged) {
      this._popDotsHeightsDirty = true;
    }

    // 1b. 海峽 Shader 水波與正史河川流動時間推進
    if (this.waterLayer && this.layers.water) {
      this.waterLayer.update(this.elapsed);
    }
    if (this.riversLayer && this.layers.rivers && this.layers.territories) {
      this.riversLayer.updateTime(this.elapsed);
      if (plateHeightsChanged) {
        this.riversLayer.updateHeights(this.platesByKey);
      }
    }

    // 1c. 高原／山脈微縮地貌貼合板塊高度（遊戲／戰棋模式微降高度保留棋子主視覺）
    if (this.terrainRelief && this.terrainGroup && this.terrainGroup.visible) {
      const targetScaleY = (this.gameMode || this.wargameMode) ? 0.48 : 1.0;
      for (let i = 0; i < this.terrainRelief.clusters.length; i++) {
        const cl = this.terrainRelief.clusters[i];
        const plate = this.platesByKey.get(cl.plateKey);
        cl.mesh.position.y = (plate ? plate.currentHeight : 1.0) - 0.02;
        if (Math.abs(cl.mesh.scale.y - targetScaleY) > 1e-3) {
          cl.mesh.scale.y += (targetScaleY - cl.mesh.scale.y) * lerpSpeed;
        }
      }
    }

    // 2. 城市錨點貼合所屬板塊頂面高度與地形表面
    for (const cm of this.cityMarkers) {
      const plate = this.platesByKey.get(cm.plateKey);
      const topY = (plate ? plate.currentHeight : 1.0) + this.getTerrainSurfaceOffset(cm.plateKey, cm.city.coords);
      cm.group.position.y = topY;

      const isHovered = this.hovered?.type === 'city' && this.hovered.city.id === cm.city.id;
      const isSelected = this.selected?.type === 'city' && this.selected.city.id === cm.city.id;
      const justFlipped = Math.abs(this.month - cm.lastEventMonth) < 1.2 && cm.lastEventMonth > 0;

      const targetScale = isSelected ? 1.42 : isHovered ? 1.28 : 1.0;
      cm.gem.scale.x += ((cm.isCapital ? 0.88 : 1) * targetScale - cm.gem.scale.x) * lerpSpeed;
      cm.gem.scale.z += ((cm.isCapital ? 0.88 : 1) * targetScale - cm.gem.scale.z) * lerpSpeed;
      cm.gem.scale.y += ((cm.isCapital ? 1.35 : 1) * targetScale - cm.gem.scale.y) * lerpSpeed;

      if (cm.isCapital) {
        cm.gem.rotation.y += dt * (justFlipped ? 2.8 : 0.75);
        if (cm.ring && cm.ringMat) {
          const pulse = justFlipped
            ? 1.0 + ((this.elapsed * 2.1) % 1.0) * 1.4
            : 1.0 + Math.sin(this.elapsed * 2.4) * 0.08;
          cm.ring.scale.set(pulse, 1, pulse);
          cm.ringMat.opacity = justFlipped ? 0.9 - ((this.elapsed * 2.1) % 1.0) * 0.7 : 0.56;
        }
      }
      cm.coreMat.emissiveIntensity = (isSelected || isHovered || justFlipped) ? 0.95 : (cm.isCapital ? 0.55 : 0.32);
    }

    // 2a. 戰略鐵路段動態貼地與斷點「✕」脈動警示
    if (this.layers.railways) {
      const hoveredRailKey = this.hovered?.type === 'railway' ? this.hovered.key : null;
      const selectedRailKey = this.selected?.type === 'railway' ? this.selected.key : null;
      for (let i = 0; i < this.railwaySegments.length; i++) {
        const seg = this.railwaySegments[i];
        this.updateRailwaySegmentHeights(seg);
        const key = `railway:${seg.railway.id}:${seg.segment.id}`;
        const isFocus = hoveredRailKey === key || selectedRailKey === key;
        seg.dashMat.opacity = isFocus ? 1.0 : seg.disrupted ? (0.72 + Math.sin(this.elapsed * 7.5) * 0.25) : 0.88;
      }
      for (let i = 0; i < this.railDisruptionMarkers.length; i++) {
        const dm = this.railDisruptionMarkers[i];
        if (!dm.active) continue;
        const plate = this.platesByKey.get(dm.plateKey);
        dm.group.position.y = (plate ? plate.currentHeight : 1.0) + 0.04;
        const pulse = 1.0 + Math.sin(this.elapsed * 6.0 + i) * 0.14;
        dm.xGroup.scale.set(pulse, pulse, pulse);
        dm.xGroup.position.y = 0.44 + Math.sin(this.elapsed * 4.5 + i) * 0.07;
        const p = (this.elapsed * 1.2 + i * 0.25) % 1.0;
        const rs = 0.8 + p * 1.1;
        dm.ring.scale.set(rs, 1, rs);
        dm.ringMat.opacity = (1 - p) * 0.9;
      }
    }

    // 2a+. 測距準心環呼吸脈動
    if (this.measureMode && this.measureSnapRing && this.measureSnapRing.visible) {
      const sp = 1.0 + Math.sin(this.elapsed * 5.2) * 0.14;
      const baseSc = this.measureHoverPt?.snapped ? 1.28 : 0.92;
      this.measureSnapRing.scale.set(baseSc * sp, 1, baseSc * sp);
    }

    // 2b. 戰略資源節點貼地、魔金晶體自轉與警戒紅環脈動
    if (this.layers.resources) {
      for (let i = 0; i < this.resourceMarkers.length; i++) {
        const rm = this.resourceMarkers[i];
        const plate = this.platesByKey.get(rm.plateKey);
        rm.group.position.y = (plate ? plate.currentHeight : 1.0) + this.getTerrainSurfaceOffset(rm.plateKey, rm.resource.coords);

        const isFocus =
          (this.hovered?.type === 'resource' && this.hovered.resource.id === rm.resource.id) ||
          (this.selected?.type === 'resource' && this.selected.resource.id === rm.resource.id);
        const sTarget = isFocus ? 1.24 : 1.0;
        rm.iconGroup.scale.x += (sTarget - rm.iconGroup.scale.x) * lerpSpeed;
        rm.iconGroup.scale.y += (sTarget - rm.iconGroup.scale.y) * lerpSpeed;
        rm.iconGroup.scale.z += (sTarget - rm.iconGroup.scale.z) * lerpSpeed;

        if (rm.floatingMesh) {
          rm.floatingMesh.rotation.y += dt * 1.15;
          rm.floatingMesh.position.y = 0.52 + Math.sin(this.elapsed * 2.2 + i * 1.3) * 0.08;
        }
        rm.bodyMat.emissiveIntensity = isFocus ? 0.85 : rm.seized ? 0.48 : 0.28;

        if (rm.seized) {
          const p = (this.elapsed * 1.15 + i * 0.3) % 1.0;
          const sc = 0.95 + p * 0.65;
          rm.alertRing.scale.set(sc, 1, sc);
          rm.alertMat.opacity = (1 - p) * 0.88;
        }
      }
    }

    // 2c. 魔族聚居區貼地與中心錨點慢速呼吸（僅族群模式可見）
    if (this.demonZonesGroup.visible) {
      for (let i = 0; i < this.demonZoneMarkers.length; i++) {
        const dm = this.demonZoneMarkers[i];
        const plate = this.platesByKey.get(dm.plateKey);
        dm.group.position.y = (plate ? plate.currentHeight : 1.0) + this.getTerrainSurfaceOffset(dm.plateKey, dm.zone.coords) + 0.04;

        const isFocus =
          (this.hovered?.type === 'demonZone' && this.hovered.zone.id === dm.zone.id) ||
          (this.selected?.type === 'demonZone' && this.selected.zone.id === dm.zone.id);
        dm.gem.rotation.y += dt * (isFocus ? 2.2 : 0.7);
        const gs = isFocus ? 1.38 : 1.0;
        dm.gem.scale.x += (gs - dm.gem.scale.x) * lerpSpeed;
        dm.gem.scale.y += (gs - dm.gem.scale.y) * lerpSpeed;
        dm.gem.scale.z += (gs - dm.gem.scale.z) * lerpSpeed;
        dm.gemMat.emissiveIntensity = isFocus ? 0.95 : 0.52;
        dm.haloMat.opacity = isFocus ? 0.28 : 0.14 + Math.sin(this.elapsed * 1.8 + i) * 0.03;
      }
    }

    // 3b. 次級戰場火花旋轉與十字環短促脈動
    if (this.layers.minorBattles) {
      for (let idx = 0; idx < this.minorBattleMarkers.length; idx++) {
        const mm = this.minorBattleMarkers[idx];
        if (mm.state === 'hidden') continue;
        if (!mm.isNaval && mm.plateKey) {
          const plate = this.platesByKey.get(mm.plateKey);
          mm.group.position.y = (plate ? plate.currentHeight : 1.0) + this.getTerrainSurfaceOffset(mm.plateKey, mm.minorBattle.coords) + 0.02;
        }
        const isFocus =
          (this.hovered?.type === 'minorBattle' && this.hovered.minorBattle.id === mm.minorBattle.id) ||
          (this.selected?.type === 'minorBattle' && this.selected.minorBattle.id === mm.minorBattle.id);

        if (mm.state === 'active') {
          mm.spark.rotation.y += dt * 2.6;
          mm.spark.position.y = 0.34 + Math.sin(this.elapsed * 4.5 + idx) * 0.08;
          const sc = isFocus ? 1.35 : 1.0;
          mm.spark.scale.set(sc, sc * 1.45, sc);
          mm.sparkMat.opacity = isFocus ? 1.0 : 0.92;

          const p = (this.elapsed * 1.15 + idx * 0.23) % 1.0;
          const cs = 0.65 + p * 1.15;
          mm.crossGroup.scale.set(cs, 1, cs);
          mm.crossMat.opacity = (1 - p) * (isFocus ? 0.95 : 0.78);
        } else {
          mm.sparkMat.opacity = isFocus ? 0.85 : 0.42;
        }
      }
    }

    // 3. 戰役光柱與脈動圓環（並同步貼合板塊頂面高度，避免遺址環沉入高板塊）
    for (let idx = 0; idx < this.battleMarkers.length; idx++) {
      const bm = this.battleMarkers[idx];
      if (bm.state === 'future') continue;
      if (!bm.isNaval && bm.plateKey) {
        const plate = this.platesByKey.get(bm.plateKey);
        bm.group.position.y = (plate ? plate.currentHeight : 1.0) + this.getTerrainSurfaceOffset(bm.plateKey, bm.battle.mapCoords) + 0.04;
      } else {
        bm.group.position.y = 0.22;
      }
      if (bm.state !== 'active') continue;

      const isFocus =
        (this.hovered?.type === 'battle' && this.hovered.battle.id === bm.battle.id) ||
        (this.selected?.type === 'battle' && this.selected.battle.id === bm.battle.id);

      bm.beamMat.uniforms.uTime.value = this.elapsed + idx * 0.9;
      bm.beamMat.uniforms.uOpacity.value = isFocus ? 0.88 : 0.56;
      bm.coreMat.opacity = isFocus ? 0.95 : 0.76;
      bm.core.rotation.y += dt * 1.8;
      bm.core.position.y = 1.65 + Math.sin(this.elapsed * 3.0 + idx) * 0.25;

      const p1 = (this.elapsed * 0.65 + idx * 0.27) % 1.0;
      const p2 = (p1 + 0.5) % 1.0;
      bm.ring1.scale.set(0.6 + p1 * 2.1, 1, 0.6 + p1 * 2.1);
      bm.ring1Mat.opacity = (1 - p1) * (isFocus ? 0.95 : 0.72);
      bm.ring2.scale.set(0.6 + p2 * 2.1, 1, 0.6 + p2 * 2.1);
      bm.ring2Mat.opacity = (1 - p2) * (isFocus ? 0.95 : 0.72);
    }

    // 4. 攻勢弧線動態光珠流動、雙態透明度復原與帝都灣警示環
    for (let i = 0; i < this.arrowItems.length; i++) {
      const ai = this.arrowItems[i];
      if (ai.state === 'hidden') continue;

      const isFocus =
        (this.hovered?.type === 'arrow' && this.hovered.arrow.id === ai.arrow.id) ||
        (this.selected?.type === 'arrow' && this.selected.arrow.id === ai.arrow.id);

      if (ai.state === 'active') {
        const speed = ai.arrow.kind === 'air' ? 0.65 : 0.42;
        ai.runners.forEach((r, rIdx) => {
          const u = ((this.elapsed * speed + rIdx * 0.5 + i * 0.13) % 1.0) * ai.progress;
          ai.curve.getPointAt(u, r.position);
          r.visible = true;
        });
        const targetTube = isFocus ? (ai.isSolid ? 0.92 : 0.45) : ai.baseTubeOpacity;
        const targetDash = isFocus ? 1.0 : ai.baseDashOpacity;
        const targetHead = isFocus ? 1.0 : ai.baseHeadOpacity;
        ai.tubeMat.opacity += (targetTube - ai.tubeMat.opacity) * lerpSpeed;
        if (ai.dashMat) ai.dashMat.opacity += (targetDash - ai.dashMat.opacity) * lerpSpeed;
        ai.headMat.opacity += (targetHead - ai.headMat.opacity) * lerpSpeed;
      } else {
        ai.runners.forEach((r) => { r.visible = false; });
        const targetTube = isFocus ? 0.55 : ai.baseTubeOpacity;
        const targetDash = isFocus ? 0.72 : ai.baseDashOpacity;
        const targetHead = isFocus ? 0.75 : ai.baseHeadOpacity;
        ai.tubeMat.opacity += (targetTube - ai.tubeMat.opacity) * lerpSpeed;
        if (ai.dashMat) ai.dashMat.opacity += (targetDash - ai.dashMat.opacity) * lerpSpeed;
        ai.headMat.opacity += (targetHead - ai.headMat.opacity) * lerpSpeed;
      }

      if (ai.disasterRing && ai.disasterRing.visible) {
        const p = (this.elapsed * 0.9) % 1.0;
        ai.disasterRing.scale.set(0.75 + p * 1.9, 1, 0.75 + p * 1.9);
        ai.disasterMat.opacity = (1 - p) * 0.85;
      }
    }

    // 5. 特殊圍城／突擊區域脈動環
    for (let i = 0; i < this.specialRings.length; i++) {
      const sr = this.specialRings[i];
      if (!sr.active) continue;
      const pulse = 0.92 + Math.sin(this.elapsed * 3.1 + i * 1.2) * 0.12;
      sr.mesh.scale.set(pulse, 1, pulse);
      sr.mat.opacity = 0.4 + Math.sin(this.elapsed * 3.1 + i * 1.2) * 0.2;
    }

    // 6. 3D 人口／傷亡／密度柱平滑升降
    if (this.layers.bars) {
      for (const b of this.barItems) {
        const plates = this.platesByNation.get(b.nationId) || [];
        const baseY = plates.length > 0 ? plates[0].currentHeight : 1.0;
        b.group.position.y = baseY + 0.02;

        b.currentMainH += (b.targetMainH - b.currentMainH) * lerpSpeed;
        b.mainMesh.scale.y = Math.max(0.02, b.currentMainH);

        if (b.subMesh.visible) {
          b.currentSubH += (b.targetSubH - b.currentSubH) * lerpSpeed;
          b.subMesh.scale.y = Math.max(0.02, b.currentSubH);
          b.subMesh.position.y = b.currentMainH;
          b.capEdge.position.y = b.currentMainH + b.currentSubH;
        } else {
          b.currentSubH += (0 - b.currentSubH) * lerpSpeed;
          b.capEdge.position.y = b.currentMainH;
        }

        const isSel = selectedNation === b.nationId;
        const isHov = hoveredNation === b.nationId;
        b.mainMat.emissiveIntensity = isSel ? 0.72 : isHov ? 0.55 : 0.3;
        b.subMat.emissiveIntensity = isSel ? 0.75 : isHov ? 0.58 : 0.35;
        b.capMat.color.copy(isSel || isHov ? WHITE : CAP_DEFAULT_COLOR);
      }
    }

    // 7. 3D 紫點人口層動態貼地與呼吸時間軸同步（支援史實模式與總署長模式共用）
    if (this.popDotsGroup.visible && this.popDotsMat) {
      this.popDotsMat.uniforms.uTime.value = this.elapsed;
      if (this._popDotsHeightsDirty) {
        this.updatePopDotsHeights();
        this._popDotsHeightsDirty = false;
      }
    }

    // 8. 總署長模式 v3.5：戰術圓環、軍團棋子呼吸／移動動畫、敵軍意圖紅箭頭、破襲紅叉與單步戰役光柱
    if (this.wargameMode) {
      this._animateWargame(dt, lerpSpeed);
    }
    if (this.gameMode) {
      const hoveredTheaterId = this.hovered?.type === 'gameTheater' ? this.hovered.theaterId : null;
      const hoveredUnitId = this.hovered?.type === 'gameUnit' ? this.hovered.unitId : null;

      for (let i = 0; i < this.gameTheaterNodes.length; i++) {
        const n = this.gameTheaterNodes[i];
        const plate = n.plateKey ? this.platesByKey.get(n.plateKey) : null;
        n.group.position.y = n.isNaval ? 0.35 : (plate ? plate.currentHeight : 1.0) + 0.06;

        const isHov = hoveredTheaterId === n.id;
        let pulse = 1.0;
        if (n.visualState === 'reachable') {
          pulse = 0.96 + Math.sin(this.elapsed * 3.8 + i) * 0.14;
          n.core.rotation.y += dt * 1.4;
        } else if (n.visualState === 'planned') {
          pulse = 1.08 + Math.sin(this.elapsed * 5.2 + i) * 0.16;
          n.core.rotation.y += dt * 3.2;
        } else if (n.isShaken) {
          pulse = 1.04 + Math.abs(Math.sin(this.elapsed * 8.6 + i)) * 0.36;
          n.outerMat.opacity = 0.5 + Math.abs(Math.sin(this.elapsed * 9.2 + i)) * 0.5;
          n.core.rotation.y += dt * 3.8;
        } else if (n.visualState === 'underAttack' || n.visualState === 'siege') {
          pulse = 1.0 + Math.abs(Math.sin(this.elapsed * 6.5 + i)) * 0.28;
          n.outerMat.opacity = 0.45 + Math.abs(Math.sin(this.elapsed * 7.0)) * 0.55;
          n.core.rotation.y += dt * 2.6;
        } else if (n.visualState === 'controlled') {
          pulse = 0.92 + Math.sin(this.elapsed * 1.8 + i) * 0.05;
          n.core.rotation.y += dt * 0.5;
        } else {
          pulse = 0.8;
        }
        const scale = pulse * (isHov ? 1.24 : 1.0);
        n.outerRing.scale.set(scale, 1, scale);
        n.coreMat.emissiveIntensity = isHov ? 1.18 : (n.baseEmissiveIntensity ?? 0.55);
      }

      // 3D 軍團移動演播插值
      const nowMs = performance.now();
      for (const [uid, anim] of this.gameUnitAnims.entries()) {
        const rawT = Math.min(1, (nowMs - anim.startTime) / anim.duration);
        const effT = anim.bounceBack
          ? (rawT < 0.55 ? rawT / 0.55 : (1 - rawT) / 0.45)
          : rawT;
        const ease = effT * effT * (3 - 2 * effT);
        anim.node.group.position.lerpVectors(anim.startPos, anim.endPos, ease);
        anim.node.group.position.y += Math.sin(ease * Math.PI) * anim.arcHeight;
        if (rawT >= 1) {
          this.gameUnitAnims.delete(uid);
        }
      }

      // 軍團懸浮翼晶呼吸與懸停放大
      for (let i = 0; i < this.gameUnitNodes.length; i++) {
        const un = this.gameUnitNodes[i];
        if (!un.group.visible) continue;
        if (!this.gameUnitAnims.has(un.id)) {
          const plate = this.platesByKey.get(findContainingPlateKey(un.data.coords));
          un.baseY = (plate ? plate.currentHeight : 1.0) + 0.08;
          un.group.position.y = un.baseY;
        }
        const isHov = hoveredUnitId === un.id;
        const isSel = Boolean(un.data?.selected);
        const sc = isSel ? 1.18 : isHov ? 1.14 : 1.0;
        un.visual.scale.x += (sc - un.visual.scale.x) * lerpSpeed;
        un.visual.scale.y += (sc - un.visual.scale.y) * lerpSpeed;
        un.visual.scale.z += (sc - un.visual.scale.z) * lerpSpeed;

        if (un.modelType === 'airborne') {
          un.visual.position.y = Math.sin(this.elapsed * 3.2 + i) * 0.16;
          un.visual.rotation.y += dt * 0.7;
        } else if (un.modelType === 'corps') {
          un.visual.rotation.y += dt * 0.35;
        }
        if (isSel && this.gameSelectRing && this.gameSelectRing.visible) {
          this.gameSelectRing.position.set(un.group.position.x, un.baseY + 0.05, un.group.position.z);
          const rp = 1.0 + Math.sin(this.elapsed * 5.2) * 0.14;
          this.gameSelectRing.scale.set(rp, 1, rp);
        }
        if (isSel && un.id === 'spec_victor' && this.gameRangeRing && this.gameRangeRing.visible) {
          this.gameRangeRing.position.set(un.group.position.x, un.baseY + 0.12, un.group.position.z);
        }
      }

      for (let i = 0; i < this.gameArcItems.length; i++) {
        const ai = this.gameArcItems[i];
        const u = (this.elapsed * 0.55 + i * 0.25) % 1.0;
        ai.curve.getPointAt(u, ai.runner.position);
      }

      // 敵軍意圖預警紅箭頭脈動
      for (let i = 0; i < this.gameEnemyIntentItems.length; i++) {
        const ei = this.gameEnemyIntentItems[i];
        if (!ei.countered) {
          const u = (this.elapsed * 0.48 + i * 0.33) % 1.0;
          ei.curve.getPointAt(u, ei.runner.position);
          ei.gem.rotation.y += dt * 2.4;
          ei.lineMat.opacity = ei.suppressed
            ? 0.45 + Math.abs(Math.sin(this.elapsed * 3.5)) * 0.25
            : 0.62 + Math.abs(Math.sin(this.elapsed * 5.2 + i)) * 0.34;
        }
      }

      // 鐵路破襲紅叉脈動
      for (let i = 0; i < this.gameSabotageItems.length; i++) {
        const sb = this.gameSabotageItems[i];
        const plate = sb.plateKey ? this.platesByKey.get(sb.plateKey) : null;
        sb.root.position.y = (plate ? plate.currentHeight : 1.0) + 0.1;
        const p = (this.elapsed * 1.3 + i * 0.25) % 1.0;
        const sc = 0.8 + p * 1.05;
        sb.ring.scale.set(sc, 1, sc);
        sb.ringMat.opacity = (1 - p) * (sb.planned ? 0.65 : 0.9);
        const xp = 1.0 + Math.sin(this.elapsed * 6.0 + i) * 0.12;
        sb.xGroup.scale.set(xp, xp, xp);
      }

      // 戰鬥光柱個別淡出
      for (let i = this.gameFlashItems.length - 1; i >= 0; i--) {
        const fl = this.gameFlashItems[i];
        const startT = fl.startTime ?? this.gameCombatBurstStart;
        const dur = fl.duration ?? GAME_FLASH_DURATION;
        const age = this.elapsed - startT;
        if (age >= dur) {
          this.gameFlashesGroup.remove(fl.root);
          fl.disposables?.forEach((d) => d.dispose?.());
          this.gameFlashItems.splice(i, 1);
        } else {
          const frac = Math.max(0, age / dur);
          const fade = 1 - Math.pow(frac, 1.5);
          fl.beamMat.uniforms.uTime.value = this.elapsed;
          fl.beamMat.uniforms.uOpacity.value = 0.95 * fade;
          const rs = 0.85 + frac * 2.8;
          fl.ring.scale.set(rs, 1, rs);
          fl.ringMat.opacity = fade * 0.92;
        }
      }
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onWindowPointerMove);
    window.removeEventListener('pointerup', this.onWindowPointerEnd);
    window.removeEventListener('pointercancel', this.onWindowPointerEnd);
    window.removeEventListener('contextmenu', this.onWindowContextMenu, true);
    window.removeEventListener('blur', this.onWindowBlur);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointercancel', this.onPointerCancel);
    dom.removeEventListener('pointerleave', this.onPointerLeave);
    this.waterLayer?.dispose();
    this.riversLayer?.dispose();
    this.biomeTextures?.dispose();
    this.terrainRelief?.dispose();
    this.controls.dispose();
    this.renderer.dispose();
  }
}
