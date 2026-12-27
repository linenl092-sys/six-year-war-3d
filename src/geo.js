// 座標轉換、SVG Path 解析、多邊形面積與戰線關鍵影格插值工具
export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 620;
export const MAP_SCALE = 0.1;

/**
 * 將 SVG 地圖座標 (1000 × 620) 轉換為 Three.js 世界座標 (100 × 62，中心於原點)
 * +X 向東、+Z 向南、+Y 向上
 */
export function svgToWorld(x, y) {
  return {
    x: (x - MAP_WIDTH * 0.5) * MAP_SCALE,
    z: (y - MAP_HEIGHT * 0.5) * MAP_SCALE
  };
}

/**
 * 將 Three.js Shape 平面座標轉成與 rotateX(-Math.PI/2) 後對齊之座標
 * rotateX(-Math.PI/2): (sx, sy, sz) -> (sx, sz, -sy)
 */
export function svgToShape(x, y) {
  return {
    x: (x - MAP_WIDTH * 0.5) * MAP_SCALE,
    y: -(y - MAP_HEIGHT * 0.5) * MAP_SCALE
  };
}

/**
 * 解析 SVG Path（支援 M / L / H / V / Z，含大小寫相對指令）為 2D 點陣列（SVG 座標系）
 * 自動過濾相鄰重複點與首尾重合點，避免 Earcut 產生退化三角形
 */
export function parseSvgPathToPoints(pathStr, epsSq = 1e-6) {
  if (!pathStr || typeof pathStr !== 'string') return [];

  const tokens = pathStr.match(/[MLHVZmlhvz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens || tokens.length === 0) return [];

  const rawPoints = [];
  let i = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;

  const isCmd = (tok) => /^[MLHVZmlhvz]$/.test(tok);

  while (i < tokens.length) {
    if (isCmd(tokens[i])) {
      cmd = tokens[i++];
    }

    if (cmd === 'M' || cmd === 'm') {
      if (i + 1 >= tokens.length) break;
      const nx = parseFloat(tokens[i++]);
      const ny = parseFloat(tokens[i++]);
      if (cmd === 'M') {
        cx = nx;
        cy = ny;
      } else {
        cx += nx;
        cy += ny;
      }
      sx = cx;
      sy = cy;
      rawPoints.push({ x: cx, y: cy });
      // M 後續若緊接座標對，視同 L
      cmd = cmd === 'M' ? 'L' : 'l';
    } else if (cmd === 'L' || cmd === 'l') {
      if (i + 1 >= tokens.length) break;
      const nx = parseFloat(tokens[i++]);
      const ny = parseFloat(tokens[i++]);
      if (cmd === 'L') {
        cx = nx;
        cy = ny;
      } else {
        cx += nx;
        cy += ny;
      }
      rawPoints.push({ x: cx, y: cy });
    } else if (cmd === 'H' || cmd === 'h') {
      if (i >= tokens.length) break;
      const nx = parseFloat(tokens[i++]);
      cx = cmd === 'H' ? nx : cx + nx;
      rawPoints.push({ x: cx, y: cy });
    } else if (cmd === 'V' || cmd === 'v') {
      if (i >= tokens.length) break;
      const ny = parseFloat(tokens[i++]);
      cy = cmd === 'V' ? ny : cy + ny;
      rawPoints.push({ x: cx, y: cy });
    } else if (cmd === 'Z' || cmd === 'z') {
      cx = sx;
      cy = sy;
      cmd = '';
    } else {
      i++;
    }
  }

  // 移除相鄰重複點
  const cleaned = [];
  for (let k = 0; k < rawPoints.length; k++) {
    const p = rawPoints[k];
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    if (cleaned.length === 0) {
      cleaned.push(p);
    } else {
      const prev = cleaned[cleaned.length - 1];
      const dx = p.x - prev.x;
      const dy = p.y - prev.y;
      if (dx * dx + dy * dy > epsSq) {
        cleaned.push(p);
      }
    }
  }

  // 若尾端與首點重合則剔除（Shape 會自動閉合）
  while (cleaned.length > 2) {
    const first = cleaned[0];
    const last = cleaned[cleaned.length - 1];
    const dx = last.x - first.x;
    const dy = last.y - first.y;
    if (dx * dx + dy * dy <= epsSq) {
      cleaned.pop();
    } else {
      break;
    }
  }

  return cleaned;
}

/**
 * Shoelace 公式計算多邊形面積（正值）
 */
export function computePolygonArea(points) {
  if (!points || points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) * 0.5;
}

/**
 * 計算多邊形包圍盒與幾何中心（SVG 座標系）
 */
export function computeBounds(points) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    maxX,
    minY,
    maxY,
    cx: (minX + maxX) * 0.5,
    cy: (minY + maxY) * 0.5
  };
}

/**
 * 判斷點是否在多邊形內（Ray-casting 演算法，SVG 座標系）
 */
export function isPointInPolygon(pt, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * 計算點到多邊形邊界之最短歐氏距離（SVG 座標系）
 */
export function distancePointToPolygon(pt, polygon) {
  let minD2 = Infinity;
  const n = polygon.length;
  for (let i = 0; i < n; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % n];
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const len2 = vx * vx + vy * vy || 1e-9;
    let t = ((pt.x - a.x) * vx + (pt.y - a.y) * vy) / len2;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const dx = pt.x - (a.x + t * vx);
    const dy = pt.y - (a.y + t * vy);
    const d2 = dx * dx + dy * dy;
    if (d2 < minD2) minD2 = d2;
  }
  return Math.sqrt(minD2);
}

/**
 * 建立東大陸陸地裁切檢測器（含 bounding box 預篩）
 * - 點在任一陸地多邊形內 -> true
 * - 距最近陸地 <= coastTol (預設 1.5 SVG 單位) -> true
 * - 夾在兩塊相鄰不同國家邊界縫隙中（兩者皆 <= borderGapTol）-> true
 * - 其餘海灣與外海一律 -> false
 */
export function createLandChecker(polygons, coastTol = 1.5, borderGapTol = 4.2) {
  const entries = polygons.map((pts) => ({
    pts,
    bounds: computeBounds(pts)
  }));
  const maxTol = Math.max(coastTol, borderGapTol);

  return function isOnLand(pt) {
    let d1 = Infinity;
    let d2 = Infinity;
    for (let i = 0; i < entries.length; i++) {
      const { pts, bounds } = entries[i];
      if (
        pt.x < bounds.minX - maxTol ||
        pt.x > bounds.maxX + maxTol ||
        pt.y < bounds.minY - maxTol ||
        pt.y > bounds.maxY + maxTol
      ) {
        continue;
      }
      if (isPointInPolygon(pt, pts)) return true;
      const d = distancePointToPolygon(pt, pts);
      if (d <= coastTol) return true;
      if (d < d1) {
        d2 = d1;
        d1 = d;
      } else if (d < d2) {
        d2 = d;
      }
    }
    return d1 <= borderGapTol && d2 <= borderGapTol;
  };
}

/**
 * 將折線依弧長均勻重取樣為固定點數
 */
export function resamplePolyline(points, sampleCount = 48) {
  if (!points || points.length === 0) return [];
  if (points.length === 1) {
    return Array.from({ length: sampleCount }, () => ({ x: points[0].x, y: points[0].y }));
  }

  const cumLen = [0];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    total += Math.hypot(dx, dy);
    cumLen.push(total);
  }

  if (total < 1e-6) {
    return Array.from({ length: sampleCount }, () => ({ x: points[0].x, y: points[0].y }));
  }

  const out = [];
  let seg = 0;
  for (let s = 0; s < sampleCount; s++) {
    const target = (s / (sampleCount - 1)) * total;
    while (seg < cumLen.length - 2 && cumLen[seg + 1] < target) {
      seg++;
    }
    const segStart = cumLen[seg];
    const segEnd = cumLen[seg + 1];
    const denom = Math.max(segEnd - segStart, 1e-9);
    const f = Math.min(1, Math.max(0, (target - segStart) / denom));
    const a = points[seg];
    const b = points[seg + 1];
    out.push({
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f
    });
  }
  return out;
}

/**
 * 預先將戰線關鍵影格解析並重取樣為固定點數
 */
export function prepareFrontlineKeyframes(keyframes, sampleCount = 48) {
  return keyframes
    .map((kf) => ({
      t: kf.t,
      points: resamplePolyline(parseSvgPathToPoints(kf.path), sampleCount)
    }))
    .sort((a, b) => a.t - b.t);
}

/**
 * 依月分 t ∈ [0, 72] 對重取樣後的戰線關鍵影格做平滑線性插值
 */
export function interpolateFrontline(preparedKeyframes, month) {
  if (!preparedKeyframes || preparedKeyframes.length === 0) return [];
  if (month <= preparedKeyframes[0].t) return preparedKeyframes[0].points;
  const last = preparedKeyframes[preparedKeyframes.length - 1];
  if (month >= last.t) return last.points;

  for (let i = 0; i < preparedKeyframes.length - 1; i++) {
    const k0 = preparedKeyframes[i];
    const k1 = preparedKeyframes[i + 1];
    if (month >= k0.t && month <= k1.t) {
      const span = Math.max(k1.t - k0.t, 1e-9);
      const u = (month - k0.t) / span;
      // 平滑緩動讓戰線推進更具參謀部沙盤流動感
      const f = u * u * (3 - 2 * u);
      const len = Math.min(k0.points.length, k1.points.length);
      const pts = new Array(len);
      for (let j = 0; j < len; j++) {
        pts[j] = {
          x: k0.points[j].x + (k1.points[j].x - k0.points[j].x) * f,
          y: k0.points[j].y + (k1.points[j].y - k0.points[j].y) * f
        };
      }
      return pts;
    }
  }
  return last.points;
}
