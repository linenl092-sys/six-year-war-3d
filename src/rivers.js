// v6.4 正史五大河川水系引擎（零外部資源、Catmull-Rom 自然蜿蜒、漸寬河道、GLSL 流動水光）
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  ShaderMaterial
} from '../vendor/three.module.js';
import { svgToWorld } from './geo.js';
import { findContainingPlateKey } from './state.js';

// 5 大正史水系（共 12 條主支流，SVG 1000×620 座標）
export const RIVER_SYSTEMS = [
  // 1. 白水界河水系（對應 m01 界河渡河戰 & 白水界河鐵路橋斷點 564,264）
  {
    id: 'whitewater-main',
    system: 'whitewater',
    name: '白水界河主幹',
    points: [[686, 258], [662, 256], [638, 264], [614, 268], [592, 264], [576, 262], [564, 264], [555, 266]],
    headW: 0.08,
    mouthW: 0.22,
    samples: 52
  },
  {
    id: 'rilef-north',
    system: 'whitewater',
    name: '黎萊弗黑土北支',
    points: [[694, 236], [668, 242], [646, 248], [630, 262]],
    headW: 0.06,
    mouthW: 0.13,
    samples: 36
  },
  // 2. 西線三河水系（對應德雷瓦鐵路主橋 392,440 & 西線三河反推）
  {
    id: 'west-three-main',
    system: 'west-three',
    name: '德雷瓦主河',
    points: [[456, 374], [440, 394], [426, 416], [408, 434], [392, 440], [378, 452], [364, 458]],
    headW: 0.08,
    mouthW: 0.22,
    samples: 48
  },
  {
    id: 'west-three-north',
    system: 'west-three',
    name: '德雷瓦北支',
    points: [[382, 364], [396, 388], [406, 412], [408, 434]],
    headW: 0.06,
    mouthW: 0.13,
    samples: 36
  },
  {
    id: 'west-three-south',
    system: 'west-three',
    name: '西線南河',
    points: [[462, 434], [444, 454], [426, 474], [416, 492]],
    headW: 0.06,
    mouthW: 0.15,
    samples: 36
  },
  // 3. 黑泉—索菲維亞水系（對應索菲維亞東門引水渡槽 632,340）
  {
    id: 'sofiavia-main',
    system: 'sofiavia',
    name: '索菲維亞—黑泉大河',
    points: [[704, 316], [682, 328], [658, 336], [632, 340], [608, 342], [593, 352], [594, 376], [608, 396], [636, 416], [644, 444], [644, 474], [654, 504]],
    headW: 0.07,
    mouthW: 0.21,
    samples: 62
  },
  {
    id: 'sofiavia-oil-br',
    system: 'sofiavia',
    name: '黑泉支流',
    points: [[662, 384], [640, 374], [616, 360], [598, 350]],
    headW: 0.055,
    mouthW: 0.12,
    samples: 34
  },
  // 4. 農帕大河與東部濕地水網
  {
    id: 'nongpa-main',
    system: 'nongpa',
    name: '農帕中央大河',
    points: [[768, 318], [796, 334], [822, 350], [848, 370], [866, 396], [888, 412], [914, 424], [944, 432]],
    headW: 0.08,
    mouthW: 0.24,
    samples: 56
  },
  {
    id: 'nongpa-north-br',
    system: 'nongpa',
    name: '東部濕地北支',
    points: [[818, 224], [842, 248], [872, 272], [884, 306], [888, 354], [886, 406]],
    headW: 0.06,
    mouthW: 0.15,
    samples: 44
  },
  {
    id: 'nongpa-south-br',
    system: 'nongpa',
    name: '花加—胡澎南支',
    points: [[772, 418], [800, 432], [828, 448], [856, 456], [884, 452], [906, 436]],
    headW: 0.06,
    mouthW: 0.14,
    samples: 42
  },
  // 5. 西大陸河系
  {
    id: 'empire-west-riv',
    system: 'west-cont',
    name: '染柒西陸大河',
    points: [[138, 348], [172, 342], [204, 344], [216, 374], [222, 406]],
    headW: 0.08,
    mouthW: 0.22,
    samples: 42
  },
  {
    id: 'fed-central-riv',
    system: 'west-cont',
    name: '艾達旦冰原中河',
    points: [[246, 128], [226, 158], [204, 186], [184, 218], [168, 248]],
    headW: 0.075,
    mouthW: 0.20,
    samples: 42
  }
];

// 純 2D Catmull-Rom 樣條重取樣
function catmullRomSample(pts, targetCount) {
  if (!pts || pts.length < 2) return pts ? pts.map(([x, y]) => ({ x, y })) : [];
  const n = pts.length;
  const out = [];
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

    const x = 0.5 * (
      (2 * p1[0]) +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
    );
    const y = 0.5 * (
      (2 * p1[1]) +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
    );
    out.push({ x, y });
  }
  return out;
}

/**
 * 回傳所有河川重取樣點（供 terrainRelief.js 自動開鑿柔和河谷，避免河道穿進山裡）
 */
export function getAllRiverSamplePoints() {
  const all = [];
  for (const riv of RIVER_SYSTEMS) {
    const pts = catmullRomSample(riv.points, riv.samples);
    for (let i = 0; i < pts.length; i++) {
      all.push(pts[i]);
    }
  }
  return all;
}

const RIVER_VERTEX_SHADER = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// 柔和青藍河心 (#38bdf8) → 深青河岸 (#0c4a6e) + 順流微光波紋
const RIVER_FRAGMENT_SHADER = `
precision mediump float;
uniform float uTime;
uniform float uOpacity;
varying vec2 vUv;

void main() {
  float across = abs(vUv.y - 0.5) * 2.0; // 0 = 河心, 1 = 河岸
  float edge = 1.0 - smoothstep(0.55, 1.0, across);
  if (edge < 0.01) discard;

  // 順流微光波紋
  float flow1 = 0.5 + 0.5 * sin(vUv.x * 36.0 - uTime * 2.3 + vUv.y * 4.2);
  float flow2 = 0.5 + 0.5 * sin(vUv.x * 19.0 - uTime * 1.45 - vUv.y * 3.1);
  float shimmer = (flow1 * 0.62 + flow2 * 0.38) * (1.0 - across * 0.7);

  vec3 bankCol = vec3(0.047, 0.290, 0.431); // #0c4a6e
  vec3 midCol  = vec3(0.114, 0.545, 0.765); // #1d8bc3
  vec3 coreCol = vec3(0.380, 0.800, 0.980); // #61ccfa

  vec3 col = mix(bankCol, midCol, smoothstep(1.0, 0.35, across));
  col = mix(col, coreCol, smoothstep(0.45, 0.0, across) * 0.78 + shimmer * 0.26);

  // 上游源頭與河口微漸層
  float headFade = smoothstep(0.0, 0.06, vUv.x);
  float alpha = edge * (0.68 + shimmer * 0.22) * (0.45 + 0.55 * headFade) * uOpacity;
  gl_FragColor = vec4(col, alpha);
}
`;

export function createRiversLayer(sampleTerrainOffsetFn = null) {
  const group = new Group();
  const material = new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.92 }
    },
    vertexShader: RIVER_VERTEX_SHADER,
    fragmentShader: RIVER_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });

  // 預留一個非常低調的發光底層（強化暗色國家上的河道辨識度）
  const glowMat = new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.24 }
    },
    vertexShader: RIVER_VERTEX_SHADER,
    fragmentShader: RIVER_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending
  });

  const segments = [];
  const geometries = [];

  for (const riv of RIVER_SYSTEMS) {
    const sampled = catmullRomSample(riv.points, riv.samples);
    const count = sampled.length;
    const plateKeys = new Array(count);
    const worldPts = new Array(count);
    const normals = new Float32Array(count * 2);

    for (let i = 0; i < count; i++) {
      plateKeys[i] = findContainingPlateKey(sampled[i]);
      worldPts[i] = svgToWorld(sampled[i].x, sampled[i].y);
    }

    let totalLen = 0;
    const cumLen = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      if (i > 0) {
        totalLen += Math.hypot(worldPts[i].x - worldPts[i - 1].x, worldPts[i].z - worldPts[i - 1].z);
      }
      cumLen[i] = totalLen;
      const pPrev = i > 0 ? worldPts[i - 1] : worldPts[i];
      const pNext = i < count - 1 ? worldPts[i + 1] : worldPts[i];
      let tx = pNext.x - pPrev.x;
      let tz = pNext.z - pPrev.z;
      const len = Math.hypot(tx, tz) || 1;
      normals[i * 2] = -tz / len;
      normals[i * 2 + 1] = tx / len;
    }

    const buildRibbon = (widthScale, renderOrder, mat) => {
      const positions = new Float32Array(count * 2 * 3);
      const uvs = new Float32Array(count * 2 * 2);
      const indices = new Uint16Array((count - 1) * 6);
      for (let i = 0; i < count; i++) {
        const t = i / Math.max(1, count - 1);
        const halfW = (riv.headW + (riv.mouthW - riv.headW) * Math.pow(t, 0.85)) * 0.5 * widthScale;
        const nx = normals[i * 2];
        const nz = normals[i * 2 + 1];
        const wp = worldPts[i];
        const o = i * 6;
        positions[o] = wp.x + nx * halfW;
        positions[o + 1] = 1.03;
        positions[o + 2] = wp.z + nz * halfW;
        positions[o + 3] = wp.x - nx * halfW;
        positions[o + 4] = 1.03;
        positions[o + 5] = wp.z - nz * halfW;

        const u = totalLen > 1e-4 ? cumLen[i] / totalLen : t;
        const uo = i * 4;
        uvs[uo] = u * (totalLen * 0.16);
        uvs[uo + 1] = 0;
        uvs[uo + 2] = u * (totalLen * 0.16);
        uvs[uo + 3] = 1;
      }
      for (let i = 0; i < count - 1; i++) {
        const o = i * 6;
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices[o] = a;
        indices[o + 1] = c;
        indices[o + 2] = b;
        indices[o + 3] = b;
        indices[o + 4] = c;
        indices[o + 5] = d;
      }
      const geo = new BufferGeometry();
      geo.setAttribute('position', new BufferAttribute(positions, 3));
      geo.setAttribute('uv', new BufferAttribute(uvs, 2));
      geo.setIndex(new BufferAttribute(indices, 1));
      geometries.push(geo);

      const mesh = new Mesh(geo, mat);
      mesh.renderOrder = renderOrder;
      group.add(mesh);
      return { geo, mesh };
    };

    const core = buildRibbon(1.0, 4, material);
    const glow = buildRibbon(1.9, 3, glowMat);

    segments.push({
      id: riv.id,
      sampled,
      plateKeys,
      count,
      coreGeo: core.geo,
      glowGeo: glow.geo
    });
  }

  function updateHeights(platesByKey, offsetFn = sampleTerrainOffsetFn) {
    for (let s = 0; s < segments.length; s++) {
      const seg = segments[s];
      const coreArr = seg.coreGeo.attributes.position.array;
      const glowArr = seg.glowGeo.attributes.position.array;
      for (let i = 0; i < seg.count; i++) {
        const pk = seg.plateKeys[i];
        const plate = pk ? platesByKey.get(pk) : null;
        // 若流經海灣縫隙（pk === null），以 1.0 + 0.028 維持與大陸沿岸平順接軌
        const baseH = plate ? plate.currentHeight : 1.0;
        const rel = offsetFn && pk ? offsetFn(pk, seg.sampled[i]) : 0;
        const y = baseH + Math.min(0.18, rel) + 0.028; // 壓在佔領斜線(0.015)上、鐵路路基(0.042)下
        const o = i * 6;
        coreArr[o + 1] = y;
        coreArr[o + 4] = y;
        glowArr[o + 1] = y - 0.002;
        glowArr[o + 4] = y - 0.002;
      }
      seg.coreGeo.attributes.position.needsUpdate = true;
      seg.glowGeo.attributes.position.needsUpdate = true;
    }
  }

  return {
    group,
    segments,
    material,
    glowMat,
    updateTime(elapsed) {
      material.uniforms.uTime.value = elapsed;
      glowMat.uniforms.uTime.value = elapsed;
    },
    updateHeights,
    setVisible(v) {
      group.visible = Boolean(v);
    },
    dispose() {
      for (const g of geometries) g.dispose();
      material.dispose();
      glowMat.dispose();
    }
  };
}
