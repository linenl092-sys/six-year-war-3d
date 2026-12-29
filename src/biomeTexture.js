// v6.5 高解析度平原生態與沖積河谷程序化地表肌理生成器（2048×1270）
// 100% 離線生成，完整保留政權／陣營／族群／戰損四種地圖濾鏡色調，並雕刻河床微凹與自然堤陰影
import {
  CanvasTexture,
  ClampToEdgeWrapping,
  LinearFilter,
  SRGBColorSpace
} from '../vendor/three.module.js';
import { MAP_HEIGHT, MAP_SCALE, MAP_WIDTH } from './geo.js';

const TEX_W = 2048;
const TEX_H = 1270; // 保持與 1000:620 一致之比例，2× 高解析度
const RES_SCALE = TEX_W / 1024;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tracePoly(ctx, pts, sx, sy) {
  if (!pts || pts.length < 3) return;
  ctx.moveTo(pts[0].x * sx, pts[0].y * sy);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x * sx, pts[i].y * sy);
  }
  ctx.closePath();
}

function clipToPlate(ctx, polys, idx, sx, sy) {
  const pts = (polys || [])[idx];
  if (!pts || pts.length < 3) return false;
  ctx.beginPath();
  tracePoly(ctx, pts, sx, sy);
  ctx.clip();
  return true;
}

function strokeRiverSegmentBatch(ctx, riverPaths, sx, sy, styleFn) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const buckets = 4;
  for (let r = 0; r < riverPaths.length; r++) {
    const riv = riverPaths[r];
    const pts = riv.sampled;
    const widths = riv.widths;
    if (!pts || pts.length < 2) continue;
    const segLen = Math.max(1, Math.floor((pts.length - 1) / buckets));
    for (let b = 0; b < buckets; b++) {
      const i0 = b * segLen;
      const i1 = b === buckets - 1 ? pts.length - 1 : Math.min(pts.length - 1, (b + 1) * segLen);
      if (i1 <= i0) continue;
      const iMid = Math.floor((i0 + i1) * 0.5);
      const wSvg = (widths ? widths[iMid] : 0.14) / MAP_SCALE;
      const st = styleFn(wSvg, riv.order || 2, (b + 0.5) / buckets);
      if (!st) continue;
      ctx.beginPath();
      ctx.moveTo(pts[i0].x * sx, pts[i0].y * sy);
      for (let i = i0 + 1; i <= i1; i++) {
        ctx.lineTo(pts[i].x * sx, pts[i].y * sy);
      }
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.width;
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function createBiomeTextures(nationPolygons, riverPaths = []) {
  const sx = TEX_W / MAP_WIDTH;
  const sy = TEX_H / MAP_HEIGHT;
  const rng = mulberry32(0x64b10ee5);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = TEX_W;
  albedoCanvas.height = TEX_H;
  const aCtx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = TEX_W;
  bumpCanvas.height = TEX_H;
  const bCtx = bumpCanvas.getContext('2d');

  // 1. 高明度中性基準底色（乘法混色後保留 92%~100% 原始濾鏡色彩飽和度）
  aCtx.fillStyle = '#eceef2';
  aCtx.fillRect(0, 0, TEX_W, TEX_H);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, TEX_W, TEX_H);

  // 2. 全域微縮軍事紙圖顆粒
  for (let i = 0; i < 8500; i++) {
    const x = rng() * TEX_W;
    const y = rng() * TEX_H;
    const r = (0.6 + rng() * 1.4) * RES_SCALE;
    const bright = rng() > 0.5;
    aCtx.fillStyle = bright ? 'rgba(255,255,255,0.085)' : 'rgba(30,41,59,0.05)';
    aCtx.fillRect(x, y, r, r);
    bCtx.fillStyle = bright ? 'rgba(205,205,205,0.13)' : 'rgba(55,55,55,0.13)';
    bCtx.fillRect(x, y, r, r);
  }

  // 3. 黎萊弗黑土大平原（rilef:0）：肥沃農耕條紋與幾何麥田區塊
  if (nationPolygons.rilef) {
    aCtx.save();
    bCtx.save();
    if (clipToPlate(aCtx, nationPolygons.rilef, 0, sx, sy) && clipToPlate(bCtx, nationPolygons.rilef, 0, sx, sy)) {
      aCtx.translate(632 * sx, 250 * sy);
      aCtx.rotate(-0.22);
      bCtx.translate(632 * sx, 250 * sy);
      bCtx.rotate(-0.22);
      for (let gx = -90; gx <= 90; gx += 7) {
        for (let gy = -60; gy <= 60; gy += 6) {
          const v = rng();
          const w = 5.6;
          const h = 4.6;
          if (v > 0.66) {
            aCtx.fillStyle = 'rgba(232,216,178,0.22)';
            bCtx.fillStyle = 'rgba(165,165,165,0.38)';
          } else if (v > 0.3) {
            aCtx.fillStyle = 'rgba(164,174,158,0.18)';
            bCtx.fillStyle = 'rgba(98,98,98,0.38)';
          } else {
            aCtx.fillStyle = 'rgba(205,220,196,0.18)';
            bCtx.fillStyle = 'rgba(142,142,142,0.28)';
          }
          aCtx.fillRect(gx * sx, gy * sy, w * sx, h * sy);
          bCtx.fillRect(gx * sx, gy * sy, w * sx, h * sy);
        }
      }
      aCtx.strokeStyle = 'rgba(30,41,59,0.08)';
      aCtx.lineWidth = 0.7 * RES_SCALE;
      for (let gx = -90; gx <= 90; gx += 14) {
        aCtx.beginPath();
        aCtx.moveTo(gx * sx, -60 * sy);
        aCtx.lineTo(gx * sx, 60 * sy);
        aCtx.stroke();
      }
    }
    aCtx.restore();
    bCtx.restore();
  }

  // 4. 維提方亞黑泉盆地（vitifania:0）：同心暗調盆地凹影與微弱頁岩油紋理
  if (nationPolygons.vitifania) {
    aCtx.save();
    bCtx.save();
    if (clipToPlate(aCtx, nationPolygons.vitifania, 0, sx, sy) && clipToPlate(bCtx, nationPolygons.vitifania, 0, sx, sy)) {
      const cx = 598 * sx;
      const cy = 348 * sy;
      const grad = aCtx.createRadialGradient(cx, cy, 8 * sx, cx, cy, 62 * sx);
      grad.addColorStop(0, 'rgba(30,24,42,0.24)');
      grad.addColorStop(0.48, 'rgba(55,48,72,0.13)');
      grad.addColorStop(1, 'rgba(255,255,255,0.0)');
      aCtx.fillStyle = grad;
      aCtx.fillRect(550 * sx, 260 * sy, 170 * sx, 170 * sy);

      const bGrad = bCtx.createRadialGradient(cx, cy, 6 * sx, cx, cy, 60 * sx);
      bGrad.addColorStop(0, 'rgba(40,40,40,0.58)');
      bGrad.addColorStop(1, 'rgba(128,128,128,0.0)');
      bCtx.fillStyle = bGrad;
      bCtx.fillRect(550 * sx, 260 * sy, 170 * sx, 170 * sy);

      aCtx.strokeStyle = 'rgba(255,255,255,0.09)';
      aCtx.lineWidth = 0.8 * RES_SCALE;
      for (const rad of [20, 34, 48]) {
        aCtx.beginPath();
        aCtx.ellipse(cx, cy, rad * sx, rad * 0.78 * sy, -0.25, 0, Math.PI * 2);
        aCtx.stroke();
      }
    }
    aCtx.restore();
    bCtx.restore();
  }

  // 5. 德雷瓦西線三河平原（empire:2）：沖積平原條帶與戰地等高細紋
  if (nationPolygons.empire) {
    aCtx.save();
    bCtx.save();
    if (clipToPlate(aCtx, nationPolygons.empire, 2, sx, sy) && clipToPlate(bCtx, nationPolygons.empire, 2, sx, sy)) {
      aCtx.strokeStyle = 'rgba(180,196,220,0.12)';
      bCtx.strokeStyle = 'rgba(155,155,155,0.22)';
      aCtx.lineWidth = 2.6 * RES_SCALE;
      bCtx.lineWidth = 2.2 * RES_SCALE;
      for (let i = 0; i < 24; i++) {
        const y0 = 360 + i * 6.5;
        aCtx.beginPath();
        aCtx.moveTo(335 * sx, (y0 + 18) * sy);
        aCtx.quadraticCurveTo(405 * sx, (y0 - 8 + rng() * 14) * sy, 485 * sx, (y0 - 16) * sy);
        aCtx.stroke();
        bCtx.beginPath();
        bCtx.moveTo(335 * sx, (y0 + 18) * sy);
        bCtx.quadraticCurveTo(405 * sx, (y0 - 8) * sy, 485 * sx, (y0 - 16) * sy);
        bCtx.stroke();
      }
    }
    aCtx.restore();
    bCtx.restore();
  }

  // 6. 農帕大平原 + 東部瘴鱗族濕地沼澤（nongpa:0）
  if (nationPolygons.nongpa) {
    aCtx.save();
    bCtx.save();
    if (clipToPlate(aCtx, nationPolygons.nongpa, 0, sx, sy) && clipToPlate(bCtx, nationPolygons.nongpa, 0, sx, sy)) {
      for (let gx = 770; gx <= 880; gx += 8) {
        for (let gy = 320; gy <= 465; gy += 7) {
          if (rng() > 0.55) {
            aCtx.fillStyle = 'rgba(218,226,196,0.15)';
            aCtx.fillRect(gx * sx, gy * sy, 6 * sx, 5 * sy);
            bCtx.fillStyle = 'rgba(152,152,152,0.22)';
            bCtx.fillRect(gx * sx, gy * sy, 6 * sx, 5 * sy);
          }
        }
      }
      for (let i = 0; i < 65; i++) {
        const x = (852 + rng() * 94) * sx;
        const y = (225 + rng() * 115) * sy;
        const rx = (3.5 + rng() * 9.5) * sx;
        const ry = (2.0 + rng() * 5.0) * sy;
        aCtx.fillStyle = 'rgba(30,68,78,0.20)';
        aCtx.beginPath();
        aCtx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
        aCtx.fill();

        bCtx.fillStyle = 'rgba(65,65,65,0.34)';
        bCtx.beginPath();
        bCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        bCtx.fill();
      }
    }
    aCtx.restore();
    bCtx.restore();
  }

  // 7. 艾達旦南部與俄尼西亞低地（federation:0, russ:0）：寒帶針葉林群落與凍土霜斑
  for (const nid of ['federation', 'russ']) {
    if (!nationPolygons[nid]) continue;
    aCtx.save();
    bCtx.save();
    if (clipToPlate(aCtx, nationPolygons[nid], 0, sx, sy) && clipToPlate(bCtx, nationPolygons[nid], 0, sx, sy)) {
      const box = nid === 'federation'
        ? { x0: 60, y0: 155, w: 300, h: 120, n: 420 }
        : { x0: 648, y0: 145, w: 220, h: 120, n: 260 };
      for (let i = 0; i < box.n; i++) {
        const x = (box.x0 + rng() * box.w) * sx;
        const y = (box.y0 + rng() * box.h) * sy;
        const r = (1.1 + rng() * 2.1) * sx;
        if (rng() > 0.38) {
          aCtx.fillStyle = 'rgba(42,68,62,0.16)';
          aCtx.beginPath();
          aCtx.arc(x, y, r, 0, Math.PI * 2);
          aCtx.fill();
          bCtx.fillStyle = 'rgba(182,182,182,0.32)';
          bCtx.beginPath();
          bCtx.arc(x, y, r, 0, Math.PI * 2);
          bCtx.fill();
        } else {
          aCtx.fillStyle = 'rgba(255,255,255,0.16)';
          aCtx.beginPath();
          aCtx.ellipse(x, y, r * 2.4, r * 1.4, rng() * Math.PI, 0, Math.PI * 2);
          aCtx.fill();
        }
      }
    }
    aCtx.restore();
    bCtx.restore();
  }

  // 8. 南方濱海商市低地（huajia, hupeng, ranan, shangwangtuo）：溫暖沿海等高細紋
  for (const nid of ['huajia', 'hupeng', 'ranan', 'shangwangtuo']) {
    if (!nationPolygons[nid]) continue;
    aCtx.save();
    if (clipToPlate(aCtx, nationPolygons[nid], 0, sx, sy)) {
      aCtx.strokeStyle = 'rgba(255,255,255,0.09)';
      aCtx.lineWidth = 1.0 * RES_SCALE;
      for (let i = 0; i < 42; i++) {
        const y = (400 + i * 4.5) * sy;
        aCtx.beginPath();
        aCtx.moveTo(620 * sx, y);
        aCtx.quadraticCurveTo(750 * sx, y + (rng() - 0.5) * 14 * RES_SCALE, 900 * sx, y);
        aCtx.stroke();
      }
    }
    aCtx.restore();
  }

  // 8.5 沖積河谷與河床微凹雕刻（讓 3D 河川真正嵌入陸地板塊河谷中）
  if (Array.isArray(riverPaths) && riverPaths.length > 0) {
    aCtx.save();
    bCtx.save();
    aCtx.beginPath();
    bCtx.beginPath();
    for (const polys of Object.values(nationPolygons)) {
      for (const pts of polys) {
        if (!pts || pts.length < 3) continue;
        tracePoly(aCtx, pts, sx, sy);
        tracePoly(bCtx, pts, sx, sy);
      }
    }
    aCtx.clip();
    bCtx.clip();

    // 寬版微暗潮濕沖積谷地陰影（albedo，輕柔低對比避免關閉河川時留下深黑泥痕）
    strokeRiverSegmentBatch(aCtx, riverPaths, sx, sy, (wSvg, order) => ({
      width: wSvg * (order === 3 ? 3.8 : order === 2 ? 3.4 : 2.8) * sx,
      color: order === 3 ? 'rgba(20,42,50,0.08)' : order === 2 ? 'rgba(22,44,52,0.065)' : 'rgba(24,46,54,0.05)'
    }));
    // 貼岸河谷 AO（albedo）
    strokeRiverSegmentBatch(aCtx, riverPaths, sx, sy, (wSvg, order) => ({
      width: wSvg * 1.65 * sx,
      color: order === 3 ? 'rgba(12,24,34,0.14)' : order === 2 ? 'rgba(12,24,34,0.11)' : 'rgba(12,24,34,0.08)'
    }));

    // 外側微隆自然堤 / 谷肩（bump）
    strokeRiverSegmentBatch(bCtx, riverPaths, sx, sy, (wSvg, order) => ({
      width: wSvg * 2.8 * sx,
      color: order === 3 ? 'rgba(154,154,154,0.28)' : 'rgba(154,154,154,0.20)'
    }));
    // 中央下凹河床溝槽（bump，方向光照射時自然產生凹槽明暗邊）
    strokeRiverSegmentBatch(bCtx, riverPaths, sx, sy, (wSvg, order) => ({
      width: wSvg * 1.25 * sx,
      color: order === 3 ? 'rgba(46,46,46,0.48)' : order === 2 ? 'rgba(46,46,46,0.38)' : 'rgba(46,46,46,0.30)'
    }));

    aCtx.restore();
    bCtx.restore();
  }

  // 9. 全國界內緣柔和暗邊（強化每塊領土板塊的雕塑立體邊框感）
  aCtx.save();
  aCtx.lineJoin = 'round';
  aCtx.lineCap = 'round';
  for (const polys of Object.values(nationPolygons)) {
    for (const pts of polys) {
      if (!pts || pts.length < 3) continue;
      aCtx.save();
      aCtx.beginPath();
      tracePoly(aCtx, pts, sx, sy);
      aCtx.clip();
      aCtx.strokeStyle = 'rgba(15,23,42,0.22)';
      aCtx.lineWidth = 7 * RES_SCALE;
      aCtx.stroke();
      aCtx.strokeStyle = 'rgba(15,23,42,0.14)';
      aCtx.lineWidth = 14 * RES_SCALE;
      aCtx.stroke();
      aCtx.restore();
    }
  }
  aCtx.restore();

  const albedoMap = new CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = SRGBColorSpace;
  albedoMap.flipY = true;
  albedoMap.wrapS = ClampToEdgeWrapping;
  albedoMap.wrapT = ClampToEdgeWrapping;
  albedoMap.minFilter = LinearFilter;
  albedoMap.magFilter = LinearFilter;
  albedoMap.generateMipmaps = false;
  albedoMap.needsUpdate = true;

  const bumpMap = new CanvasTexture(bumpCanvas);
  bumpMap.flipY = true;
  bumpMap.wrapS = ClampToEdgeWrapping;
  bumpMap.wrapT = ClampToEdgeWrapping;
  bumpMap.minFilter = LinearFilter;
  bumpMap.magFilter = LinearFilter;
  bumpMap.generateMipmaps = false;
  bumpMap.needsUpdate = true;

  return {
    albedoMap,
    bumpMap,
    dispose() {
      albedoMap.dispose();
      bumpMap.dispose();
    }
  };
}
