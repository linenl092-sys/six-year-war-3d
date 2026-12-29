// v6.5 軍圖級三階樹枝狀水文河系引擎（零外部資源）
// Catmull-Rom 樣條 + 三頻段分形曲流 + 釘錨保護 + 物理刻蝕河岸著色器 + 喇叭狀入海河口
import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  ShaderMaterial,
  Vector3
} from '../vendor/three.module.js';
import { isPointInPolygon, MAP_SCALE, svgToWorld } from './geo.js';
import { NATION_POLYGONS } from './state.js';

// ---------- 數學與雜訊工具 ----------
function clamp01(v) {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0 || 1e-6));
  return t * t * (3 - 2 * t);
}

function hash1(n, seed) {
  let x = Math.imul(n ^ seed, 0x27d4eb2d);
  x = (x ^ (x >>> 15)) | 0;
  x = Math.imul(x, 0x85ebca6b);
  return (((x ^ (x >>> 13)) >>> 0) / 4294967295) * 2 - 1;
}

function noise1D(t, seed) {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  return hash1(i, seed) * (1 - u) + hash1(i + 1, seed) * u;
}

// 嚴格陸地多邊形查詢（不使用會回退到海峽的 findContainingPlateKey）
const PLATE_ENTRIES = [];
for (const [nid, polys] of Object.entries(NATION_POLYGONS)) {
  for (let i = 0; i < polys.length; i++) {
    const pts = polys[i];
    if (!pts || pts.length < 3) continue;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let j = 0; j < pts.length; j++) {
      const p = pts[j];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    PLATE_ENTRIES.push({ key: `${nid}:${i}`, pts, minX, maxX, minY, maxY });
  }
}

export function strictPlateAt(x, y) {
  for (let i = 0; i < PLATE_ENTRIES.length; i++) {
    const e = PLATE_ENTRIES[i];
    if (x < e.minX || x > e.maxX || y < e.minY || y > e.maxY) continue;
    if (isPointInPolygon({ x, y }, e.pts)) return e.key;
  }
  return null;
}

function isSafeLandPoint(x, y, marginSvg = 0.9) {
  if (!strictPlateAt(x, y)) return false;
  if (marginSvg <= 0) return true;
  if (!strictPlateAt(x + marginSvg, y)) return false;
  if (!strictPlateAt(x - marginSvg, y)) return false;
  if (!strictPlateAt(x, y + marginSvg)) return false;
  if (!strictPlateAt(x, y - marginSvg)) return false;
  return true;
}

// ---------- 7 大流域、35 條 Strahler 三階正史水系定義 ----------
// order: 3 = 通航主幹, 2 = 區域支流 / 分流, 1 = 山地源流
// pinnedIndices: 必須零偏移之控制點（起終點預設自動釘錨）
// joins: { parentId, target } 匯流終點自動精準吸附至母河實際曲流點
// branchesFrom: { parentId, target } 分流起點自動精準吸附至母河實際曲流點
export const RIVER_SYSTEMS = [
  // === 1. 白水界河水系（黎萊弗／南班時／兩姑寺） ===
  {
    id: 'whitewater-main',
    system: 'whitewater',
    name: '白水界河主幹',
    order: 3,
    isOceanMouth: true,
    sinuosity: 1.9,
    seed: 101,
    points: [[722, 246], [688, 250], [660, 252], [630, 260], [604, 264], [586, 263], [572, 263.5], [564, 264], [557, 264.5]],
    pinnedIndices: [0, 3, 4, 5, 7, 8],
    confluenceBoosts: [{ u: 0.56, add: 0.042 }, { u: 0.72, add: 0.026 }],
    headW: 0.145,
    mouthW: 0.370,
    samples: 185
  },
  {
    id: 'rilef-north-trib',
    system: 'whitewater',
    name: '黎萊弗黑土北支',
    order: 2,
    isOceanMouth: false,
    joins: { parentId: 'whitewater-main', target: [630, 260] },
    sinuosity: 1.45,
    seed: 113,
    points: [[698, 214], [672, 224], [650, 238], [630, 260]],
    pinnedIndices: [0, 2, 3],
    headW: 0.102,
    mouthW: 0.215,
    samples: 92
  },
  {
    id: 'rilef-nw-brook',
    system: 'whitewater',
    name: '黎萊弗北丘源溪',
    order: 1,
    isOceanMouth: false,
    joins: { parentId: 'rilef-north-trib', target: [650, 238] },
    sinuosity: 0.75,
    seed: 127,
    points: [[648, 224], [649, 231], [650, 238]],
    pinnedIndices: [0, 2],
    headW: 0.060,
    mouthW: 0.124,
    samples: 46
  },
  {
    id: 'whitewater-south-brook',
    system: 'whitewater',
    name: '界河南坡溪',
    order: 1,
    isOceanMouth: false,
    joins: { parentId: 'whitewater-main', target: [604, 264] },
    sinuosity: 0.9,
    seed: 139,
    points: [[644, 286], [622, 276], [604, 264]],
    pinnedIndices: [0, 2],
    headW: 0.062,
    mouthW: 0.128,
    samples: 54
  },

  // === 2. 西線三河水系（德雷瓦，empire:2） ===
  {
    id: 'dreva-main',
    system: 'west-three',
    name: '德雷瓦主河',
    order: 3,
    isOceanMouth: true,
    sinuosity: 2.3,
    seed: 201,
    points: [[468, 370], [446, 382], [432, 412], [416, 428], [408, 434], [392, 440], [374, 448], [358, 454], [343.6, 458.1]],
    pinnedIndices: [0, 1, 2, 4, 5, 8],
    confluenceBoosts: [{ u: 0.48, add: 0.045 }],
    headW: 0.145,
    mouthW: 0.375,
    samples: 180
  },
  {
    id: 'dreva-delta-north',
    system: 'west-three',
    name: '德雷瓦三角洲北汊',
    order: 2,
    isDistributary: true,
    isOceanMouth: true,
    branchesFrom: { parentId: 'dreva-main', target: [368, 450] },
    sinuosity: 0.85,
    seed: 211,
    points: [[368, 450], [357, 446], [346.3, 442.6]],
    pinnedIndices: [0, 2],
    headW: 0.178,
    mouthW: 0.222,
    samples: 56
  },
  {
    id: 'dreva-north-trib',
    system: 'west-three',
    name: '德雷瓦北支',
    order: 2,
    isOceanMouth: false,
    joins: { parentId: 'dreva-main', target: [408, 434] },
    sinuosity: 1.45,
    seed: 223,
    points: [[374, 366], [394, 386], [405, 410], [408, 434]],
    pinnedIndices: [0, 2, 3],
    headW: 0.100,
    mouthW: 0.214,
    samples: 88
  },
  {
    id: 'dreva-ne-brook',
    system: 'west-three',
    name: '德雷瓦東北源溪',
    order: 1,
    isOceanMouth: false,
    joins: { parentId: 'dreva-north-trib', target: [405, 410] },
    sinuosity: 0.85,
    seed: 239,
    points: [[426, 372], [416, 392], [405, 410]],
    pinnedIndices: [0, 2],
    headW: 0.060,
    mouthW: 0.125,
    samples: 52
  },
  {
    id: 'dreva-south-riv',
    system: 'west-three',
    name: '西線南河',
    order: 2,
    isOceanMouth: true,
    sinuosity: 1.8,
    seed: 251,
    points: [[452, 424], [446, 444], [436, 464], [426, 478], [418.4, 495.7]],
    pinnedIndices: [0, 4],
    headW: 0.102,
    mouthW: 0.224,
    samples: 92
  },

  // === 3. 黑泉—索菲維亞—塞萬水系（安薩思／維提方亞／尚旺脫） ===
  {
    id: 'sofiavia-main',
    system: 'sofiavia',
    name: '索菲維亞—黑泉大河',
    order: 3,
    isOceanMouth: true,
    sinuosity: 2.1,
    seed: 301,
    points: [[722, 326], [694, 332], [664, 337], [632, 340], [608, 343], [594, 354], [598, 376], [616, 396], [642, 410], [654, 422], [658, 438], [651, 460], [642.5, 482.9]],
    pinnedIndices: [0, 2, 3, 6, 7, 11, 12],
    confluenceBoosts: [{ u: 0.24, add: 0.025 }, { u: 0.49, add: 0.025 }, { u: 0.59, add: 0.042 }, { u: 0.89, add: 0.032 }],
    headW: 0.140,
    mouthW: 0.375,
    samples: 210
  },
  {
    id: 'ansas-north-brook',
    system: 'sofiavia',
    name: '安薩思北崖溪',
    order: 1,
    isOceanMouth: false,
    joins: { parentId: 'sofiavia-main', target: [664, 337] },
    sinuosity: 0.72,
    seed: 311,
    points: [[718, 294], [692, 310], [664, 337]],
    pinnedIndices: [0, 2],
    headW: 0.060,
    mouthW: 0.128,
    samples: 58
  },
  {
    id: 'blackspring-east-trib',
    system: 'sofiavia',
    name: '黑泉東支',
    order: 2,
    isOceanMouth: false,
    joins: { parentId: 'sofiavia-main', target: [616, 396] },
    sinuosity: 1.35,
    seed: 323,
    points: [[706, 368], [672, 374], [642, 384], [616, 396]],
    pinnedIndices: [0, 3],
    headW: 0.098,
    mouthW: 0.212,
    samples: 94
  },
  {
    id: 'hilotina-north-brook',
    system: 'sofiavia',
    name: '希洛蒂納北坡溪',
    order: 1,
    isOceanMouth: false,
    joins: { parentId: 'sofiavia-main', target: [598, 376] },
    sinuosity: 0.65,
    seed: 337,
    points: [[566, 372], [582, 374], [598, 376]],
    pinnedIndices: [0, 2],
    headW: 0.058,
    mouthW: 0.120,
    samples: 46
  },
  {
    id: 'sewan-east-trib',
    system: 'sofiavia',
    name: '塞萬東支',
    order: 2,
    isOceanMouth: false,
    joins: { parentId: 'sofiavia-main', target: [651, 460] },
    sinuosity: 1.4,
    seed: 349,
    points: [[708, 434], [684, 450], [662, 460], [651, 460]],
    pinnedIndices: [0, 3],
    headW: 0.098,
    mouthW: 0.208,
    samples: 86
  },
  {
    id: 'shangwangtuo-south-riv',
    system: 'sofiavia',
    name: '尚旺脫南河',
    order: 2,
    isOceanMouth: true,
    sinuosity: 1.8,
    seed: 359,
    points: [[750, 468], [736, 488], [724, 506], [722.5, 520.7]],
    pinnedIndices: [0, 3],
    headW: 0.100,
    mouthW: 0.222,
    samples: 82
  },

  // === 4. 農帕—烏利克地—花加胡澎水網（東陸內谷＋東沼澤＋南三角洲） ===
  {
    id: 'nongpa-central-main',
    system: 'nongpa',
    name: '農帕中央大河',
    order: 3,
    isOceanMouth: true,
    sinuosity: 2.0,
    seed: 401,
    points: [[758, 324], [788, 334], [818, 348], [846, 368], [868, 396], [882, 424], [892, 452], [894, 474], [892.2, 493.5]],
    pinnedIndices: [0, 3, 5, 6, 8],
    confluenceBoosts: [{ u: 0.44, add: 0.042 }, { u: 0.69, add: 0.025 }],
    headW: 0.150,
    mouthW: 0.385,
    samples: 195
  },
  {
    id: 'nongpa-delta-east',
    system: 'nongpa',
    name: '農帕三角洲東汊',
    order: 2,
    isDistributary: true,
    isOceanMouth: true,
    branchesFrom: { parentId: 'nongpa-central-main', target: [892, 452] },
    sinuosity: 0.9,
    seed: 409,
    points: [[892, 452], [912, 455], [929.3, 456.2]],
    pinnedIndices: [0, 2],
    headW: 0.184,
    mouthW: 0.228,
    samples: 58
  },
  {
    id: 'nanbanshi-south-trib',
    system: 'nongpa',
    name: '南班時南支',
    order: 2,
    isOceanMouth: false,
    joins: { parentId: 'nongpa-central-main', target: [846, 368] },
    sinuosity: 1.35,
    seed: 421,
    points: [[796, 266], [822, 294], [842, 326], [848, 348], [846, 368]],
    pinnedIndices: [0, 4],
    headW: 0.104,
    mouthW: 0.220,
    samples: 108
  },
  {
    id: 'nongpa-range-brook',
    system: 'nongpa',
    name: '東岸雲霧山溪',
    order: 1,
    isOceanMouth: false,
    joins: { parentId: 'nongpa-central-main', target: [882, 424] },
    sinuosity: 0.72,
    seed: 433,
    points: [[924, 380], [906, 402], [882, 424]],
    pinnedIndices: [0, 2],
    headW: 0.060,
    mouthW: 0.128,
    samples: 56
  },
  {
    id: 'nongpa-marsh-north',
    system: 'nongpa',
    name: '東部濕地北河',
    order: 2,
    isOceanMouth: true,
    sinuosity: 2.2,
    seed: 443,
    points: [[824, 246], [850, 244], [874, 236], [894.7, 219.3]],
    pinnedIndices: [0, 2, 3],
    headW: 0.102,
    mouthW: 0.226,
    samples: 92
  },
  {
    id: 'nongpa-marsh-feeder',
    system: 'nongpa',
    name: '瘴鱗沼澤支溪',
    order: 1,
    isOceanMouth: false,
    joins: { parentId: 'nongpa-marsh-north', target: [874, 236] },
    sinuosity: 0.85,
    seed: 457,
    points: [[876, 260], [880, 248], [874, 236]],
    pinnedIndices: [0, 2],
    headW: 0.058,
    mouthW: 0.122,
    samples: 44
  },
  {
    id: 'huajia-south-riv',
    system: 'nongpa',
    name: '花加南河',
    order: 2,
    isOceanMouth: true,
    sinuosity: 1.9,
    seed: 463,
    points: [[762, 396], [776, 404], [790, 426], [796, 456], [798.0, 484.8]],
    pinnedIndices: [0, 2, 4],
    headW: 0.100,
    mouthW: 0.224,
    samples: 102
  },
  {
    id: 'huajia-west-brook',
    system: 'nongpa',
    name: '花加西坡溪',
    order: 1,
    isOceanMouth: false,
    joins: { parentId: 'huajia-south-riv', target: [790, 426] },
    sinuosity: 0.82,
    seed: 479,
    points: [[758, 434], [774, 430], [790, 426]],
    pinnedIndices: [0, 2],
    headW: 0.058,
    mouthW: 0.122,
    samples: 48
  },

  // === 5. 維亞特凍土水系（俄尼西亞／南班時北坡） ===
  {
    id: 'russ-vyat-main',
    system: 'russ',
    name: '維亞特北河',
    order: 3,
    isOceanMouth: true,
    sinuosity: 2.1,
    seed: 503,
    points: [[746, 198], [766, 178], [778, 156], [784, 134], [786, 118], [786.8, 108.9]],
    pinnedIndices: [0, 1, 2, 5],
    confluenceBoosts: [{ u: 0.30, add: 0.025 }, { u: 0.56, add: 0.025 }],
    headW: 0.135,
    mouthW: 0.345,
    samples: 155
  },
  {
    id: 'russ-west-brook',
    system: 'russ',
    name: '維亞特西凍溪',
    order: 1,
    isOceanMouth: false,
    joins: { parentId: 'russ-vyat-main', target: [766, 178] },
    sinuosity: 0.8,
    seed: 521,
    points: [[710, 192], [738, 186], [766, 178]],
    pinnedIndices: [0, 2],
    headW: 0.060,
    mouthW: 0.126,
    samples: 56
  },
  {
    id: 'russ-east-brook',
    system: 'russ',
    name: '維亞特東凍溪',
    order: 1,
    isOceanMouth: false,
    joins: { parentId: 'russ-vyat-main', target: [778, 156] },
    sinuosity: 0.78,
    seed: 541,
    points: [[826, 172], [804, 164], [778, 156]],
    pinnedIndices: [0, 2],
    headW: 0.060,
    mouthW: 0.126,
    samples: 52
  },

  // === 6. 艾達旦冰原水系（聯邦雙冰川流域） ===
  {
    id: 'fed-verendan-main',
    system: 'federation',
    name: '維倫丹冰川主河',
    order: 3,
    isOceanMouth: true,
    sinuosity: 2.4,
    seed: 601,
    points: [[236, 114], [218, 146], [200, 176], [186, 204], [176, 230], [168, 250], [164.3, 266.3]],
    pinnedIndices: [0, 2, 3, 5, 6],
    confluenceBoosts: [{ u: 0.42, add: 0.025 }, { u: 0.62, add: 0.042 }],
    headW: 0.140,
    mouthW: 0.365,
    samples: 185
  },
  {
    id: 'fed-west-glacier',
    system: 'federation',
    name: '艾達旦西冰川支流',
    order: 2,
    isOceanMouth: false,
    joins: { parentId: 'fed-verendan-main', target: [186, 204] },
    sinuosity: 1.5,
    seed: 617,
    points: [[128, 178], [154, 188], [172, 196], [186, 204]],
    pinnedIndices: [0, 3],
    headW: 0.100,
    mouthW: 0.214,
    samples: 86
  },
  {
    id: 'fed-north-brook',
    system: 'federation',
    name: '冰原北脊源溪',
    order: 1,
    isOceanMouth: false,
    joins: { parentId: 'fed-verendan-main', target: [200, 176] },
    sinuosity: 0.72,
    seed: 631,
    points: [[178, 142], [188, 158], [200, 176]],
    pinnedIndices: [0, 2],
    headW: 0.060,
    mouthW: 0.125,
    samples: 48
  },
  {
    id: 'fed-east-glacier',
    system: 'federation',
    name: '艾達旦東冰川河',
    order: 2,
    isOceanMouth: true,
    sinuosity: 2.0,
    seed: 643,
    points: [[288, 126], [298, 156], [308, 184], [313.3, 214.7]],
    pinnedIndices: [0, 2, 3],
    headW: 0.106,
    mouthW: 0.228,
    samples: 102
  },
  {
    id: 'fed-east-brook',
    system: 'federation',
    name: '東冰原支溪',
    order: 1,
    isOceanMouth: false,
    joins: { parentId: 'fed-east-glacier', target: [308, 184] },
    sinuosity: 0.7,
    seed: 659,
    points: [[338, 158], [324, 172], [308, 184]],
    pinnedIndices: [0, 2],
    headW: 0.060,
    mouthW: 0.122,
    samples: 46
  },

  // === 7. 染柒西陸水系（沙吉達爾高原＋莫爾加北河，empire:4） ===
  {
    id: 'empire-west-main',
    system: 'west-cont',
    name: '染柒西陸大河',
    order: 3,
    isOceanMouth: true,
    sinuosity: 2.2,
    seed: 701,
    points: [[134, 336], [158, 342], [182, 344], [202, 354], [212, 368], [217.5, 381.7]],
    pinnedIndices: [0, 2, 3, 5],
    confluenceBoosts: [{ u: 0.48, add: 0.025 }, { u: 0.70, add: 0.025 }],
    headW: 0.140,
    mouthW: 0.355,
    samples: 155
  },
  {
    id: 'empire-shajidar-south',
    system: 'west-cont',
    name: '沙吉達爾南溪',
    order: 1,
    isOceanMouth: false,
    joins: { parentId: 'empire-west-main', target: [182, 344] },
    sinuosity: 0.78,
    seed: 719,
    points: [[136, 380], [160, 364], [182, 344]],
    pinnedIndices: [0, 2],
    headW: 0.064,
    mouthW: 0.132,
    samples: 56
  },
  {
    id: 'empire-north-brook',
    system: 'west-cont',
    name: '染柒北嶺溪',
    order: 1,
    isOceanMouth: false,
    joins: { parentId: 'empire-west-main', target: [202, 354] },
    sinuosity: 0.75,
    seed: 733,
    points: [[184, 304], [198, 326], [202, 354]],
    pinnedIndices: [0, 2],
    headW: 0.060,
    mouthW: 0.126,
    samples: 54
  },
  {
    id: 'empire-molga-riv',
    system: 'west-cont',
    name: '莫爾加北河',
    order: 2,
    isOceanMouth: true,
    sinuosity: 1.9,
    seed: 751,
    points: [[226, 272], [246, 254], [264, 236], [277.8, 218.1]],
    pinnedIndices: [0, 3],
    headW: 0.098,
    mouthW: 0.220,
    samples: 94
  }
];

// ---------- Catmull-Rom 樣條 + 三頻段分形曲流 + 釘錨包絡 ----------
function catmullRomSample(pts, targetCount) {
  if (!pts || pts.length < 2) return pts ? pts.map(([x, y]) => ({ x, y })) : [];
  const n = pts.length;
  const out = new Array(targetCount);
  for (let i = 0; i < targetCount; i++) {
    const u = (i / Math.max(1, targetCount - 1)) * (n - 1);
    const seg = Math.min(n - 2, Math.floor(u));
    const t = u - seg;
    const t2 = t * t;
    const t3 = t2 * t;

    const p0 = pts[Math.max(0, seg - 1)];
    const p1 = pts[seg];
    const p2 = pts[seg + 1];
    const p3 = pts[Math.min(n - 1, seg + 2)];

    out[i] = {
      x: 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      y: 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
    };
  }
  return out;
}

function buildMeanderedPath(riv, overridePoints = null) {
  const ctrl = overridePoints || riv.points;
  const count = riv.samples;
  const base = catmullRomSample(ctrl, count);
  const nCtrl = ctrl.length;

  // 計算弧長
  const cumArc = new Float32Array(count);
  for (let i = 1; i < count; i++) {
    cumArc[i] = cumArc[i - 1] + Math.hypot(base[i].x - base[i - 1].x, base[i].y - base[i - 1].y);
  }
  const totalArc = cumArc[count - 1] || 1;

  // 收集釘錨弧長（起終點預設必釘）
  const pinSet = new Set([0, nCtrl - 1]);
  if (Array.isArray(riv.pinnedIndices)) {
    for (const idx of riv.pinnedIndices) {
      if (idx >= 0 && idx < nCtrl) pinSet.add(idx);
    }
  }
  const pinArcs = [];
  for (const idx of pinSet) {
    const sampleIdx = Math.round((idx / Math.max(1, nCtrl - 1)) * (count - 1));
    pinArcs.push(cumArc[sampleIdx]);
  }

  const seed = riv.seed || 1;
  const sinu = riv.sinuosity ?? 1.2;
  const pinSigma = Math.max(4.5, Math.min(9.5, totalArc * 0.085));
  const out = new Array(count);

  for (let i = 0; i < count; i++) {
    const s = cumArc[i];
    const p = base[i];
    const pPrev = base[Math.max(0, i - 1)];
    const pNext = base[Math.min(count - 1, i + 1)];
    let tx = pNext.x - pPrev.x;
    let ty = pNext.y - pPrev.y;
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;

    // 距離最近釘錨點的平滑歸零包絡
    let env = 1.0;
    for (let k = 0; k < pinArcs.length; k++) {
      const d = Math.abs(s - pinArcs[k]);
      const e = 1.0 - Math.exp(-(d * d) / (2 * pinSigma * pinSigma * 0.35));
      if (e < env) env = e;
    }
    // 首尾強制絕對 0 偏移
    if (i === 0 || i === count - 1) env = 0;

    // 3 頻段確定性曲流（谷地大彎 + 平原 S 彎 + 微尺幅自然岸線）
    const nLarge = noise1D(s / 21.0, seed);
    const nMid = noise1D(s / 11.2, seed + 47);
    const nFine = noise1D(s / 4.8, seed + 131);
    const disp = (nLarge * 0.56 + nMid * 0.31 + nFine * 0.13) * sinu * env * 1.35;

    let rx = p.x + nx * disp;
    let ry = p.y + ny * disp;

    // 若基準點原本在陸地上，避免曲流越界戳進外海
    const origLand = strictPlateAt(p.x, p.y) !== null;
    if (origLand && Math.abs(disp) > 0.05 && !isSafeLandPoint(rx, ry, 0.85)) {
      let scale = 0.65;
      while (scale >= 0.05) {
        const tx2 = p.x + nx * disp * scale;
        const ty2 = p.y + ny * disp * scale;
        if (isSafeLandPoint(tx2, ty2, 0.75)) {
          rx = tx2;
          ry = ty2;
          break;
        }
        scale -= 0.2;
      }
      if (scale < 0.05) {
        rx = p.x;
        ry = p.y;
      }
    }
    out[i] = { x: rx, y: ry };
  }

  return out;
}

function findClosestSamplePoint(sampled, targetXY) {
  let best = sampled[0];
  let bestD2 = Infinity;
  for (let i = 0; i < sampled.length; i++) {
    const dx = sampled[i].x - targetXY[0];
    const dy = sampled[i].y - targetXY[1];
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = sampled[i];
    }
  }
  return { x: best.x, y: best.y };
}

function computeRiverWidthAt(riv, t) {
  let w = riv.headW + (riv.mouthW - riv.headW) * Math.pow(t, 0.88);
  if (riv.confluenceBoosts) {
    for (let i = 0; i < riv.confluenceBoosts.length; i++) {
      const b = riv.confluenceBoosts[i];
      w += b.add * smoothstep(b.u - 0.04, b.u + 0.06, t);
    }
  }
  if (riv.isOceanMouth) {
    const flare = smoothstep(0.85, 1.0, t);
    w *= 1.0 + flare * 0.78;
  }
  return w;
}

// 快取所有已曲流化並完成主支流／分流精準對齊的河川路徑
let _cachedBuiltPaths = null;

export function getBuiltRiverPaths() {
  if (_cachedBuiltPaths) return _cachedBuiltPaths;
  const byId = new Map();
  const built = [];

  // 第一輪：Order 3 主幹先行建立（供支流／分流精準對齊）
  const passOrder = [3, 2, 1];
  for (const ord of passOrder) {
    for (const riv of RIVER_SYSTEMS) {
      if (riv.order !== ord) continue;
      let ctrl = riv.points.map((p) => [p[0], p[1]]);

      if (riv.branchesFrom) {
        const parent = byId.get(riv.branchesFrom.parentId);
        if (parent) {
          const snap = findClosestSamplePoint(parent.sampled, riv.branchesFrom.target);
          ctrl[0] = [snap.x, snap.y];
        }
      }
      if (riv.joins) {
        const parent = byId.get(riv.joins.parentId);
        if (parent) {
          const snap = findClosestSamplePoint(parent.sampled, riv.joins.target);
          ctrl[ctrl.length - 1] = [snap.x, snap.y];
        }
      }

      const sampled = buildMeanderedPath(riv, ctrl);
      const count = sampled.length;
      const widths = new Float32Array(count);
      const plateKeys = new Array(count);
      for (let i = 0; i < count; i++) {
        widths[i] = computeRiverWidthAt(riv, i / Math.max(1, count - 1));
        plateKeys[i] = strictPlateAt(sampled[i].x, sampled[i].y);
      }

      const entry = {
        ...riv,
        sampled,
        widths,
        plateKeys
      };
      byId.set(riv.id, entry);
      built.push(entry);
    }
  }

  _cachedBuiltPaths = built;
  return built;
}

/**
 * 回傳所有河川取樣點及 Strahler 河階（供 terrainRelief.js 依河階開鑿不同深度的河谷／山溪峽溝）
 */
export function getAllRiverSamplePoints() {
  const paths = getBuiltRiverPaths();
  const all = [];
  for (let p = 0; p < paths.length; p++) {
    const r = paths[p];
    for (let i = 0; i < r.sampled.length; i++) {
      all.push({ x: r.sampled[i].x, y: r.sampled[i].y, order: r.order });
    }
  }
  return all;
}

// ---------- 物理刻蝕河道著色器（無 AdditiveBlending 霓虹光暈） ----------
// 注意：絕不重複宣告 Three.js 內建 cameraPosition / position / uv
const RIVER_VERTEX_SHADER = `
attribute vec4 aFlow;    // x: 沿河世界距離, y: Strahler order (1..3), z: startMode (0=源頭, 1=分流), w: endMode (0=匯流, 1=入海)
attribute vec2 aTangent; // 沿河單位切向量 (tx, tz)
attribute float aSlope;  // 局部坡度 (0..1)

varying vec2 vUv;
varying vec4 vFlow;
varying vec2 vTangent;
varying float vSlope;
varying vec3 vWorldPos;

void main() {
  vUv = uv;
  vFlow = aFlow;
  vTangent = aTangent;
  vSlope = aSlope;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const RIVER_FRAGMENT_SHADER = `
precision mediump float;
uniform float uTime;
uniform vec3 uLightDir;
uniform float uOpacity;

varying vec2 vUv;
varying vec4 vFlow;
varying vec2 vTangent;
varying float vSlope;
varying vec3 vWorldPos;

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  float u = vUv.x;             // 0 = 起點, 1 = 終點
  float signedAcross = (vUv.y - 0.5) * 2.0; // -1..+1
  float distFlow = vFlow.x;
  float order = vFlow.y;
  float startMode = vFlow.z;
  float endMode = vFlow.w;

  // 微幅自然河岸擾動，避免電腦直線邊緣
  float bankJitter = (sin(distFlow * 5.2 + order * 3.1) * 0.045 + cos(distFlow * 11.7 - order * 1.9) * 0.025);
  float across = abs(signedAcross) + bankJitter;

  if (across > 1.0) discard;

  // 端點收尖與淡出遮罩
  float headMask = startMode > 0.5
    ? 1.0
    : smoothstep(0.0, 0.055, u);
  float bankFadeStart = startMode > 0.5 ? smoothstep(0.0, 0.10, u) : 1.0;
  float bankFadeEnd = endMode > 0.5
    ? (1.0 - smoothstep(0.84, 0.96, u))
    : (1.0 - smoothstep(0.88, 1.0, u));
  float bankFade = bankFadeStart * bankFadeEnd;

  // 河床寬度比例（約 80% 真實水體、外側 16%~22% 作為俐落立體刻蝕岸肩）
  float orderNorm = clamp((order - 1.0) * 0.5, 0.0, 1.0);
  float waterEdge = mix(0.78, 0.84, orderNorm);
  float deepEdge = waterEdge * 0.58;

  // 計算兩岸水平外法線與主光源夾角：背光岸柔和暗影、向陽岸微亮岩肩
  vec2 bankNormalXZ = normalize(vec2(-vTangent.y, vTangent.x) * (signedAcross >= 0.0 ? 1.0 : -1.0) + vec2(1e-5, 0.0));
  vec2 lDirXZ = normalize(uLightDir.xz);
  float litSide = dot(bankNormalXZ, lDirXZ); // -1..+1

  vec3 bankShadow = vec3(0.042, 0.075, 0.115);
  vec3 bankRim    = vec3(0.380, 0.485, 0.560);
  vec3 bankCol    = mix(bankShadow, bankRim, smoothstep(-0.20, 0.90, litSide) * 0.68);

  // sRGB 校正之高雅軍圖鋼藍／深海青藍水色（不暗沉如黑縫、也不螢光刺眼）
  vec3 deepCol    = mix(vec3(0.125, 0.405, 0.595), vec3(0.088, 0.318, 0.492), orderNorm);
  vec3 shallowCol = vec3(0.158, 0.495, 0.688);
  vec3 straitCol  = vec3(0.105, 0.295, 0.455);

  // 順流三頻水面波紋法線擾動
  float spd = 1.65 + vSlope * 2.2;
  float w1 = sin(distFlow * 9.5 - uTime * spd + signedAcross * 4.8);
  float w2 = sin(distFlow * 16.3 - uTime * (spd * 1.28) - signedAcross * 3.2);
  float w3 = cos(distFlow * 28.0 - uTime * (spd * 0.85) + signedAcross * 7.5);
  float wave = w1 * 0.48 + w2 * 0.34 + w3 * 0.18;

  vec3 waterNormal = normalize(vec3(
    vTangent.x * wave * 0.16 - bankNormalXZ.x * smoothstep(deepEdge, waterEdge, across) * 0.12,
    1.0,
    vTangent.y * wave * 0.16 - bankNormalXZ.y * smoothstep(deepEdge, waterEdge, across) * 0.12
  ));

  // Blinn-Phong 鋼藍鏡面反光 + 菲涅耳天光反射（斜角清晰高雅）
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  vec3 lightDir = normalize(uLightDir);
  vec3 halfVec = normalize(lightDir + viewDir);
  float spec = pow(max(dot(waterNormal, halfVec), 0.0), 28.0);
  float fres = pow(1.0 - max(dot(waterNormal, viewDir), 0.0), 2.6);

  // 基礎水面漸層：深水航道 → 淺水肩帶
  vec3 waterCol = mix(deepCol, shallowCol, smoothstep(deepEdge * 0.45, waterEdge, across));
  // 順流絲絨波紋亮絲
  float streak = smoothstep(0.45, 0.98, wave) * (1.0 - (across / waterEdge) * 0.55);
  waterCol += vec3(0.15, 0.30, 0.42) * streak * 0.52;
  // 近岸水線微光半月邊
  float meniscus = exp(-pow((across - (waterEdge - 0.05)) / 0.06, 2.0));
  waterCol += vec3(0.10, 0.24, 0.34) * meniscus * 0.35;
  waterCol += vec3(0.62, 0.84, 0.96) * spec * (0.36 + 0.14 * orderNorm);
  waterCol += vec3(0.18, 0.42, 0.60) * fres * 0.42;

  // 高山急流白沫（僅於高原陡降處顯現）
  float rapidNoise = 0.5 + 0.5 * sin(distFlow * 24.0 - uTime * 3.8 + signedAcross * 8.2);
  float rapids = smoothstep(0.14, 0.42, vSlope) * smoothstep(0.55, 0.92, rapidNoise) * (1.0 - across * 0.55);
  waterCol = mix(waterCol, vec3(0.76, 0.89, 0.96), rapids * 0.58);

  // 河口漸融至海峽底色
  float mouthBlend = endMode > 0.5 ? smoothstep(0.84, 1.0, u) : 0.0;
  waterCol = mix(waterCol, straitCol, mouthBlend * 0.78);

  // 混合河岸刻蝕斜坡與河道水面
  float inWater = 1.0 - smoothstep(waterEdge - 0.045, waterEdge + 0.025, across);
  float bankAlpha = (1.0 - smoothstep(waterEdge + 0.02, 1.0, across)) * (0.50 + 0.16 * (1.0 - clamp(litSide, 0.0, 1.0))) * bankFade;
  float waterAlpha = inWater * mix(0.88, 0.97, orderNorm);

  vec3 finalCol = mix(bankCol, waterCol, inWater);
  float finalAlpha = max(waterAlpha, bankAlpha) * headMask;

  // 入海口柔和消融於海面 Shader
  if (endMode > 0.5) {
    finalAlpha *= (1.0 - smoothstep(0.90, 1.0, u));
  } else {
    // 支流匯入主河處柔和銜接
    finalAlpha *= (1.0 - smoothstep(0.94, 1.0, u) * 0.65);
  }

  finalAlpha *= uOpacity;
  if (finalAlpha < 0.01) discard;
  gl_FragColor = vec4(finalCol, finalAlpha);
}
`;

export function createRiversLayer(sampleTerrainOffsetFn = null) {
  const paths = getBuiltRiverPaths();
  const group = new Group();
  const lightDir = new Vector3(42, 74, 34).normalize();

  const material = new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uLightDir: { value: lightDir },
      uOpacity: { value: 0.98 }
    },
    vertexShader: RIVER_VERTEX_SHADER,
    fragmentShader: RIVER_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });

  const segments = [];
  const geometries = [];

  for (let p = 0; p < paths.length; p++) {
    const riv = paths[p];
    const sampled = riv.sampled;
    const widths = riv.widths;
    const count = sampled.length;
    const worldPts = new Array(count);
    const tangents = new Float32Array(count * 2);
    const normals = new Float32Array(count * 2);

    for (let i = 0; i < count; i++) {
      worldPts[i] = svgToWorld(sampled[i].x, sampled[i].y);
    }

    const cumLen = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      if (i > 0) {
        cumLen[i] = cumLen[i - 1] + Math.hypot(worldPts[i].x - worldPts[i - 1].x, worldPts[i].z - worldPts[i - 1].z);
      }
      const pPrev = worldPts[Math.max(0, i - 1)];
      const pNext = worldPts[Math.min(count - 1, i + 1)];
      let tx = pNext.x - pPrev.x;
      let tz = pNext.z - pPrev.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;
      tangents[i * 2] = tx;
      tangents[i * 2 + 1] = tz;
      normals[i * 2] = -tz;
      normals[i * 2 + 1] = tx;
    }

    const startMode = riv.isDistributary ? 1.0 : 0.0;
    const endMode = riv.isOceanMouth ? 1.0 : 0.0;

    const positions = new Float32Array(count * 2 * 3);
    const uvs = new Float32Array(count * 2 * 2);
    const aFlow = new Float32Array(count * 2 * 4);
    const aTangent = new Float32Array(count * 2 * 2);
    const aSlope = new Float32Array(count * 2);
    const indices = new Uint16Array((count - 1) * 6);

    const bankSampleL = new Array(count);
    const bankSampleR = new Array(count);

    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const halfW = widths[i] * 0.5;
      const nx = normals[i * 2];
      const nz = normals[i * 2 + 1];
      const tx = tangents[i * 2];
      const tz = tangents[i * 2 + 1];
      const wp = worldPts[i];

      const o = i * 6;
      positions[o] = wp.x + nx * halfW;
      positions[o + 1] = 1.024;
      positions[o + 2] = wp.z + nz * halfW;
      positions[o + 3] = wp.x - nx * halfW;
      positions[o + 4] = 1.024;
      positions[o + 5] = wp.z - nz * halfW;

      // 儲存左右岸對應 SVG 座標供貼地採樣最高點，避免傾斜坡面穿模
      const svgOff = (halfW / MAP_SCALE) * 0.9;
      bankSampleL[i] = { x: sampled[i].x + nx * svgOff, y: sampled[i].y + nz * svgOff };
      bankSampleR[i] = { x: sampled[i].x - nx * svgOff, y: sampled[i].y - nz * svgOff };

      const uo = i * 4;
      uvs[uo] = t;
      uvs[uo + 1] = 0.0;
      uvs[uo + 2] = t;
      uvs[uo + 3] = 1.0;

      const fo = i * 8;
      const distW = cumLen[i];
      aFlow[fo] = distW;
      aFlow[fo + 1] = riv.order;
      aFlow[fo + 2] = startMode;
      aFlow[fo + 3] = endMode;
      aFlow[fo + 4] = distW;
      aFlow[fo + 5] = riv.order;
      aFlow[fo + 6] = startMode;
      aFlow[fo + 7] = endMode;

      const to = i * 4;
      aTangent[to] = tx;
      aTangent[to + 1] = tz;
      aTangent[to + 2] = tx;
      aTangent[to + 3] = tz;
    }

    for (let i = 0; i < count - 1; i++) {
      const o = i * 6;
      const a = i * 2;
      indices[o] = a;
      indices[o + 1] = a + 2;
      indices[o + 2] = a + 1;
      indices[o + 3] = a + 1;
      indices[o + 4] = a + 2;
      indices[o + 5] = a + 3;
    }

    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(positions, 3));
    geo.setAttribute('uv', new BufferAttribute(uvs, 2));
    geo.setAttribute('aFlow', new BufferAttribute(aFlow, 4));
    geo.setAttribute('aTangent', new BufferAttribute(aTangent, 2));
    geo.setAttribute('aSlope', new BufferAttribute(aSlope, 1));
    geo.setIndex(new BufferAttribute(indices, 1));
    geometries.push(geo);

    const mesh = new Mesh(geo, material);
    // 壓在佔領斜線(3)之上、鐵路路基(4)之下；主幹壓過支流銜接處
    mesh.renderOrder = riv.order === 3 ? 3.6 : riv.order === 2 ? 3.45 : 3.35;
    group.add(mesh);

    segments.push({
      id: riv.id,
      order: riv.order,
      sampled,
      plateKeys: riv.plateKeys,
      bankSampleL,
      bankSampleR,
      cumLen,
      count,
      geo,
      mesh,
      rawHeights: new Float32Array(count),
      smoothHeights: new Float32Array(count)
    });
  }

  function updateHeights(platesByKey, offsetFn = sampleTerrainOffsetFn) {
    for (let s = 0; s < segments.length; s++) {
      const seg = segments[s];
      const count = seg.count;
      const raw = seg.rawHeights;
      const sm = seg.smoothHeights;

      // 1. 逐點取得陸地板塊基準高度 + 中心／左右岸最大地形高程
      for (let i = 0; i < count; i++) {
        const pk = seg.plateKeys[i];
        const plate = pk ? platesByKey.get(pk) : null;
        if (!plate) {
          raw[i] = NaN;
          continue;
        }
        let rel = 0;
        if (offsetFn) {
          const hc = offsetFn(pk, seg.sampled[i]);
          const hl = offsetFn(pk, seg.bankSampleL[i]);
          const hr = offsetFn(pk, seg.bankSampleR[i]);
          rel = Math.max(hc, hl, hr);
        }
        raw[i] = plate.currentHeight + rel + 0.026;
      }

      // 2. 跨板塊縫隙（內陸國界 NaN）以兩側鄰近陸地線性插值
      let lastValid = -1;
      for (let i = 0; i < count; i++) {
        if (!Number.isNaN(raw[i])) {
          if (lastValid === -1) {
            for (let k = 0; k < i; k++) raw[k] = raw[i];
          } else if (i - lastValid > 1) {
            const h0 = raw[lastValid];
            const h1 = raw[i];
            for (let k = lastValid + 1; k < i; k++) {
              const f = (k - lastValid) / (i - lastValid);
              raw[k] = h0 + (h1 - h0) * f;
            }
          }
          lastValid = i;
        }
      }
      if (lastValid === -1) {
        raw.fill(1.026);
      } else {
        for (let k = lastValid + 1; k < count; k++) raw[k] = raw[lastValid];
      }

      // 3. 局部 3 次平滑（形成順暢瀑布滑坡，並夾緊 >= raw[i] 絕不埋入地表）
      sm.set(raw);
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 1; i < count - 1; i++) {
          const avg = sm[i - 1] * 0.25 + sm[i] * 0.5 + sm[i + 1] * 0.25;
          sm[i] = Math.max(raw[i], avg);
        }
      }

      const posArr = seg.geo.attributes.position.array;
      const slopeArr = seg.geo.attributes.aSlope.array;
      for (let i = 0; i < count; i++) {
        const y = sm[i];
        const o = i * 6;
        posArr[o + 1] = y;
        posArr[o + 4] = y;

        const iPrev = Math.max(0, i - 1);
        const iNext = Math.min(count - 1, i + 1);
        const ds = Math.max(1e-3, seg.cumLen[iNext] - seg.cumLen[iPrev]);
        const slope = Math.min(1.0, Math.abs(sm[iNext] - sm[iPrev]) / ds);
        slopeArr[i * 2] = slope;
        slopeArr[i * 2 + 1] = slope;
      }
      seg.geo.attributes.position.needsUpdate = true;
      seg.geo.attributes.aSlope.needsUpdate = true;
    }
  }

  return {
    group,
    segments,
    material,
    updateTime(elapsed) {
      material.uniforms.uTime.value = elapsed;
    },
    updateHeights,
    setVisible(v) {
      group.visible = Boolean(v);
    },
    dispose() {
      for (const g of geometries) g.dispose();
      material.dispose();
    }
  };
}
