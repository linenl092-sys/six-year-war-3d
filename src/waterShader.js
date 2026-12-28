// v6.0 海峽動態 Shader 水波與程序化海岸距離場貼圖（零外部資源、零 CDN）
import {
  CanvasTexture,
  ClampToEdgeWrapping,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3
} from '../vendor/three.module.js';
import { MAP_HEIGHT, MAP_SCALE, MAP_WIDTH } from './geo.js';

const MASK_W = 512;
const MASK_H = 318; // 保持與 1000:620 一致之比例

function traceAllPolygons(ctx, nationPolygons, sx, sy) {
  ctx.beginPath();
  for (const polys of Object.values(nationPolygons)) {
    for (const pts of polys) {
      if (!pts || pts.length < 3) continue;
      ctx.moveTo(pts[0].x * sx, pts[0].y * sy);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x * sx, pts[i].y * sy);
      }
      ctx.closePath();
    }
  }
}

/**
 * 產生離屏程序化海岸距離場貼圖（相容全瀏覽器，不依賴 ctx.filter）
 * R: 緊密海岸線帶（驅動浪花與岸線微光）
 * G: 淺海與狹窄海峽因子（點亮染柒海峽、帝都灣與北洋航道）
 * B: 寬廣大陸棚漸層（深海 → 近岸軍圖青藍）
 */
export function buildCoastMaskTexture(nationPolygons) {
  const sx = MASK_W / MAP_WIDTH;
  const sy = MASK_H / MAP_HEIGHT;

  // 各建立一張單通道離屏 Canvas 後合併至 RGB
  const mkChan = (strokes) => {
    const c = document.createElement('canvas');
    c.width = MASK_W;
    c.height = MASK_H;
    const g = c.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, MASK_W, MASK_H);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    traceAllPolygons(g, nationPolygons, sx, sy);
    for (const [lw, alpha] of strokes) {
      g.strokeStyle = `rgba(255,255,255,${alpha})`;
      g.lineWidth = lw;
      g.stroke();
    }
    g.fillStyle = '#fff';
    g.fill();
    return g.getImageData(0, 0, MASK_W, MASK_H).data;
  };

  const rData = mkChan([
    [13, 0.22],
    [8.5, 0.34],
    [4.5, 0.52],
    [2.0, 0.8]
  ]);
  const gData = mkChan([
    [36, 0.16],
    [24, 0.24],
    [15, 0.36],
    [8, 0.45]
  ]);
  const bData = mkChan([
    [76, 0.16],
    [54, 0.22],
    [36, 0.28],
    [20, 0.36]
  ]);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = MASK_W;
  outCanvas.height = MASK_H;
  const outCtx = outCanvas.getContext('2d');
  const img = outCtx.createImageData(MASK_W, MASK_H);
  const dst = img.data;
  for (let i = 0; i < dst.length; i += 4) {
    dst[i] = rData[i];
    dst[i + 1] = gData[i];
    dst[i + 2] = bData[i];
    dst[i + 3] = 255;
  }
  outCtx.putImageData(img, 0, 0);

  const tex = new CanvasTexture(outCanvas);
  tex.flipY = true;
  tex.wrapS = ClampToEdgeWrapping;
  tex.wrapT = ClampToEdgeWrapping;
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

const VERTEX_SHADER = `
varying vec2 vUv;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

// 注意：不重複宣告 Three.js 內建 uniform `cameraPosition`
const FRAGMENT_SHADER = `
precision mediump float;
uniform float uTime;
uniform sampler2D uCoastMask;
uniform vec3 uLightDir;
uniform float uOpacity;

varying vec2 vUv;
varying vec3 vWorldPos;

float waveHeight(vec2 p, float t, float straitBoost) {
  float s = 1.0 + straitBoost * 0.45;
  float w1 = sin(p.x * 0.85 + p.y * 0.42 + t * 1.15 * s);
  float w2 = sin(p.x * -0.58 + p.y * 0.96 - t * 0.88 * s);
  float w3 = sin((p.x * 0.34 - p.y * 0.61) * 1.85 + t * 1.48);
  float w4 = cos((p.x * 1.42 + p.y * 1.18) * 1.1 - t * 0.72);
  return (w1 * 0.34 + w2 * 0.30 + w3 * 0.20 + w4 * 0.16);
}

void main() {
  vec3 mask = texture2D(uCoastMask, vUv).rgb;
  float coast = mask.r;
  float shallow = mask.g;
  float shelf = mask.b;

  // 深海暗藍 → 近岸軍圖青藍
  vec3 deepCol = vec3(0.024, 0.048, 0.098);
  vec3 shelfCol = vec3(0.040, 0.092, 0.175);
  vec3 straitCol = vec3(0.062, 0.155, 0.258);
  vec3 col = mix(deepCol, shelfCol, shelf);
  col = mix(col, straitCol, shallow * 0.82);

  // 多頻波紋法線擾動
  float e = 0.22;
  vec2 wp = vWorldPos.xz;
  float h0 = waveHeight(wp, uTime, shallow);
  float hx = waveHeight(wp + vec2(e, 0.0), uTime, shallow);
  float hz = waveHeight(wp + vec2(0.0, e), uTime, shallow);
  vec3 normal = normalize(vec3((h0 - hx) * (0.28 + shallow * 0.14), 1.0, (h0 - hz) * (0.28 + shallow * 0.14)));

  // 柔和波谷明暗變化
  col += vec3(0.015, 0.032, 0.055) * h0 * (0.55 + shallow * 0.65);

  // Blinn-Phong 鏡面反光（旋轉 2.5D 視角時海面波光微閃）
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  vec3 lightDir = normalize(uLightDir);
  vec3 halfVec = normalize(lightDir + viewDir);
  float spec = pow(max(dot(normal, halfVec), 0.0), 42.0);
  col += vec3(0.42, 0.68, 0.92) * spec * (0.22 + shallow * 0.34);

  // 邊緣菲涅耳泛光
  float fres = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.2);
  col += vec3(0.06, 0.14, 0.24) * fres * 0.55;

  // 動態岸線微浪環與等深線微光
  float waveRing = sin(coast * 24.0 - uTime * 2.15 + h0 * 1.4);
  float foamBand = smoothstep(0.55, 0.98, waveRing) * smoothstep(0.06, 0.38, coast) * (1.0 - smoothstep(0.84, 0.99, coast));
  float shoreGlow = smoothstep(0.14, 0.68, coast) * (1.0 - smoothstep(0.88, 1.0, coast));
  col += vec3(0.18, 0.42, 0.64) * shoreGlow * 0.24;
  col += vec3(0.56, 0.80, 0.96) * foamBand * 0.26;

  // 低調軍事經緯座標格線融入水面
  vec2 svgCoord = vec2(vUv.x * 1000.0, (1.0 - vUv.y) * 620.0);
  vec2 minorDist = abs(fract(svgCoord / 50.0 - 0.5) - 0.5) * 50.0;
  vec2 majorDist = abs(fract(svgCoord / 100.0 - 0.5) - 0.5) * 100.0;
  float minorLine = 1.0 - smoothstep(0.0, 1.2, min(minorDist.x, minorDist.y));
  float majorLine = 1.0 - smoothstep(0.0, 1.5, min(majorDist.x, majorDist.y));
  col += vec3(0.14, 0.24, 0.38) * (minorLine * 0.16 + majorLine * 0.28);

  gl_FragColor = vec4(col, uOpacity);
}
`;

export function createWaterShaderLayer(nationPolygons) {
  const texture = buildCoastMaskTexture(nationPolygons);
  const w = MAP_WIDTH * MAP_SCALE;
  const h = MAP_HEIGHT * MAP_SCALE;
  const geometry = new PlaneGeometry(w, h, 1, 1);
  geometry.rotateX(-Math.PI / 2);

  const lightDir = new Vector3(42, 74, 34).normalize();
  const material = new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCoastMask: { value: texture },
      uLightDir: { value: lightDir },
      uOpacity: { value: 0.96 }
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false
  });

  const mesh = new Mesh(geometry, material);
  mesh.position.y = 0.048;
  mesh.renderOrder = 1;

  return {
    mesh,
    material,
    texture,
    update(elapsed) {
      material.uniforms.uTime.value = elapsed;
    },
    setVisible(v) {
      mesh.visible = Boolean(v);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    }
  };
}
