// v6.0 螢幕空間防重疊標籤排布引擎（純 JS，零 DOM / Three.js 依賴）
// 支援距離 LOD、旋轉包圍盒估算、對峙配對法線推開、軟障礙避讓與時間平滑

export function formatCompactTroop(val) {
  if (!Number.isFinite(val) || val <= 0) return '0';
  if (val >= 10000) {
    const wan = val / 10000;
    const formatted = wan >= 100 ? Math.round(wan).toLocaleString('en-US') : wan.toFixed(1).replace(/\.0$/, '');
    return `${formatted}萬`;
  }
  return Math.round(val).toLocaleString('en-US');
}

function estimateTextHalfSize(text, subText, scale, isHighlight) {
  const str = String(text || '');
  let emUnits = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    // CJK 與全形字元寬度較大
    emUnits += code > 0x2e7f ? 1.05 : 0.62;
  }
  const baseFont = isHighlight ? 12.8 : 11.6;
  const padX = isHighlight ? 10 : 5;
  const padY = isHighlight ? 6 : 3;
  const w = (emUnits * baseFont + padX * 2) * scale;
  const h = ((subText ? 24.5 : 15.5) + padY) * scale;
  return { w, h };
}

function computeRotatedAABB(text, subText, angleDeg, scale, isHighlight) {
  const { w, h } = estimateTextHalfSize(text, subText, scale, isHighlight);
  const rad = (angleDeg * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  // 緊湊係數 0.86，再保留 5px 安全間距
  const hw = (w * c + h * s) * 0.5 * 0.86 + 2.5;
  const hh = (w * s + h * c) * 0.5 * 0.86 + 2.5;
  return { hw, hh };
}

function getPriority(item) {
  if (item.kind === 'annihilated' || item.kind === 'captured') return 100;
  if (item.kind === 'encircled') return 90;
  if (item.id === 'east-rep' || item.id === 'east-coal' || item.id === 'west-rep' || item.id === 'west-emp') {
    return 80;
  }
  return 70;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export class LabelLayoutSolver {
  constructor() {
    this._troopOffsets = new Map();
    this._countryOffsets = new Map();
  }

  reset() {
    this._troopOffsets.clear();
    this._countryOffsets.clear();
  }

  /**
   * 排布兵力標籤（防重疊 + 距離 LOD + 引線距離 + 時間平滑）
   * @param {Array} rawItems scene.getProjectedTroopLabels() 回傳陣列
   * @param {number} viewportW 視口寬度
   * @param {number} viewportH 視口高度
   * @param {number} cameraDist 相機距離目標點距離
   * @param {object} [opts] { instant?: boolean } 單元測試或無平滑模式
   */
  resolveTroopLabels(rawItems, viewportW, viewportH, cameraDist = 86, opts = {}) {
    if (!rawItems || rawItems.length === 0) {
      this._troopOffsets.clear();
      return [];
    }

    const vw = Math.max(320, viewportW || 1280);
    const vh = Math.max(240, viewportH || 720);
    const isNarrow = vw <= 640;
    const minX = isNarrow ? 30 : 42;
    const maxX = vw - (isNarrow ? 30 : 42);
    const minY = isNarrow ? 98 : 58;
    const maxY = isNarrow ? Math.max(150, vh - 165) : vh - 96;
    const compactMode = (Number.isFinite(cameraDist) && cameraDist >= 96) || isNarrow;
    const rawScale = compactMode ? 0.9 : (cameraDist < 55 ? 1.05 : 0.96);
    const baseScale = isNarrow ? rawScale * 0.85 : rawScale;
    const maxDisp = isNarrow ? 66 : 92;
    const instant = Boolean(opts.instant);

    const nodes = rawItems.map((it) => {
      const useCompact = compactMode && it.kind === 'front' && Number.isFinite(it.rawValue) && it.rawValue > 0;
      const displayText = useCompact ? formatCompactTroop(it.rawValue) : it.text;
      const isHighlight = it.kind === 'captured' || it.kind === 'annihilated' || it.kind === 'encircled';
      const { hw, hh } = computeRotatedAABB(displayText, it.subText, it.angleDeg || 0, baseScale, isHighlight);
      return {
        item: it,
        id: it.id,
        origX: it.x,
        origY: it.y,
        x: it.x,
        y: it.y,
        hw,
        hh,
        priority: getPriority(it),
        displayText,
        scale: baseScale,
        pairGroup: it.pairGroup || null,
        faction: it.faction || null
      };
    });

    // 10 輪分離迭代（低優先權承擔 70%，高優先權承擔 30%）
    const iters = 10;
    for (let k = 0; k < iters; k++) {
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i];
          const b = nodes[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const overlapX = a.hw + b.hw - Math.abs(dx);
          const overlapY = a.hh + b.hh - Math.abs(dy);
          if (overlapX <= 0 || overlapY <= 0) continue;

          // 決定推開權重
          let wa = 0.5;
          let wb = 0.5;
          if (a.priority > b.priority) {
            wa = 0.3;
            wb = 0.7;
          } else if (b.priority > a.priority) {
            wa = 0.7;
            wb = 0.3;
          }

          // 同一對峙配對優先沿原本相對方向（戰線兩側法線）散開，避免越過戰線跑到對面
          const samePair = a.pairGroup && a.pairGroup === b.pairGroup && a.faction !== b.faction;
          const refDx = samePair ? (b.origX - a.origX) : dx;
          const refDy = samePair ? (b.origY - a.origY) : dy;
          const refLen = Math.hypot(refDx, refDy);

          if (samePair && refLen > 1.5) {
            const nx = refDx / refLen;
            const ny = refDy / refLen;
            const push = Math.min(overlapX, overlapY) * 0.92 + 1.2;
            a.x -= nx * push * wa;
            a.y -= ny * push * wa;
            b.x += nx * push * wb;
            b.y += ny * push * wb;
          } else if (overlapX < overlapY) {
            const sign = dx >= 0 ? 1 : -1;
            const push = overlapX + 0.8;
            a.x -= sign * push * wa;
            b.x += sign * push * wb;
          } else {
            const sign = dy >= 0 ? 1 : -1;
            const push = overlapY + 0.8;
            a.y -= sign * push * wa;
            b.y += sign * push * wb;
          }
        }
      }

      // 輕微回彈力拉回原始投影點，並限制最大偏移與視口安全區
      const spring = 0.14;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.x += (n.origX - n.x) * spring;
        n.y += (n.origY - n.y) * spring;

        let ox = n.x - n.origX;
        let oy = n.y - n.origY;
        const d = Math.hypot(ox, oy);
        if (d > maxDisp) {
          const s = maxDisp / d;
          ox *= s;
          oy *= s;
          n.x = n.origX + ox;
          n.y = n.origY + oy;
        }
        n.x = clamp(n.x, minX, maxX);
        n.y = clamp(n.y, minY, maxY);
      }
    }

    // 額外 8 輪純分離收尾（不加回彈，確保殘餘重疊徹底歸零）
    for (let k = 0; k < 8; k++) {
      let moved = false;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i];
          const b = nodes[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const overlapX = a.hw + b.hw - Math.abs(dx);
          const overlapY = a.hh + b.hh - Math.abs(dy);
          if (overlapX <= 0 || overlapY <= 0) continue;
          moved = true;

          let wa = 0.5;
          let wb = 0.5;
          if (a.priority > b.priority) { wa = 0.3; wb = 0.7; }
          else if (b.priority > a.priority) { wa = 0.7; wb = 0.3; }

          if (overlapX < overlapY) {
            const sign = dx >= 0 ? 1 : -1;
            const push = overlapX + 1.0;
            a.x -= sign * push * wa;
            b.x += sign * push * wb;
          } else {
            const sign = dy >= 0 ? 1 : -1;
            const push = overlapY + 1.0;
            a.y -= sign * push * wa;
            b.y += sign * push * wb;
          }
          a.x = clamp(a.x, minX, maxX);
          a.y = clamp(a.y, minY, maxY);
          b.x = clamp(b.x, minX, maxX);
          b.y = clamp(b.y, minY, maxY);
        }
      }
      if (!moved) break;
    }

    // 時間平滑偏移量
    const seen = new Set();
    const alpha = instant ? 1.0 : 0.28;
    const out = nodes.map((n) => {
      seen.add(n.id);
      const targetDx = n.x - n.origX;
      const targetDy = n.y - n.origY;
      const prev = this._troopOffsets.get(n.id);
      let sdx = targetDx;
      let sdy = targetDy;
      if (prev && !instant) {
        sdx = prev.dx + (targetDx - prev.dx) * alpha;
        sdy = prev.dy + (targetDy - prev.dy) * alpha;
      }
      this._troopOffsets.set(n.id, { dx: sdx, dy: sdy });
      const finalX = clamp(n.origX + sdx, minX, maxX);
      const finalY = clamp(n.origY + sdy, minY, maxY);
      const leaderDist = Math.hypot(finalX - n.origX, finalY - n.origY);

      return {
        ...n.item,
        displayText: n.displayText,
        scale: n.scale,
        x: finalX,
        y: finalY,
        origX: n.origX,
        origY: n.origY,
        hw: n.hw,
        hh: n.hh,
        leaderDist
      };
    });

    for (const id of this._troopOffsets.keys()) {
      if (!seen.has(id)) this._troopOffsets.delete(id);
    }

    return out;
  }

  /**
   * 國家標籤避開兵力標籤障礙（4 輪輕量推開，最大偏移 30px）
   */
  resolveCountryLabels(rawCountryItems, troopObstacles, viewportW, viewportH, opts = {}) {
    if (!rawCountryItems || rawCountryItems.length === 0) {
      this._countryOffsets.clear();
      return [];
    }
    const vw = Math.max(320, viewportW || 1280);
    const vh = Math.max(240, viewportH || 720);
    const maxDisp = 30;
    const instant = Boolean(opts.instant);
    const obstacles = Array.isArray(troopObstacles) ? troopObstacles : [];

    const nodes = rawCountryItems.map((c) => {
      const len = String(c.name || '').length;
      return {
        item: c,
        id: c.id,
        origX: c.x,
        origY: c.y,
        x: c.x,
        y: c.y,
        hw: len * 6.4 + 6,
        hh: 10
      };
    });

    if (obstacles.length > 0) {
      for (let k = 0; k < 4; k++) {
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          for (let j = 0; j < obstacles.length; j++) {
            const ob = obstacles[j];
            const ohw = ob.hw || 34;
            const ohh = ob.hh || 11;
            const dx = n.x - ob.x;
            const dy = n.y - ob.y;
            const overlapX = n.hw + ohw - Math.abs(dx);
            const overlapY = n.hh + ohh - Math.abs(dy);
            if (overlapX <= 0 || overlapY <= 0) continue;

            // 偏好垂直避讓，維持國家左右位置直覺
            if (overlapY <= overlapX * 1.35) {
              const sign = dy >= 0 ? 1 : -1;
              n.y += sign * Math.min(overlapY, 14) * 0.72;
            } else {
              const sign = dx >= 0 ? 1 : -1;
              n.x += sign * Math.min(overlapX, 14) * 0.65;
            }
          }

          let ox = n.x - n.origX;
          let oy = n.y - n.origY;
          const d = Math.hypot(ox, oy);
          if (d > maxDisp) {
            const s = maxDisp / d;
            ox *= s;
            oy *= s;
            n.x = n.origX + ox;
            n.y = n.origY + oy;
          }
          n.x = clamp(n.x, 36, vw - 36);
          n.y = clamp(n.y, 44, vh - 86);
        }
      }
    }

    const seen = new Set();
    const alpha = instant ? 1.0 : 0.25;
    const out = nodes.map((n) => {
      seen.add(n.id);
      const tdx = n.x - n.origX;
      const tdy = n.y - n.origY;
      const prev = this._countryOffsets.get(n.id);
      let sdx = tdx;
      let sdy = tdy;
      if (prev && !instant) {
        sdx = prev.dx + (tdx - prev.dx) * alpha;
        sdy = prev.dy + (tdy - prev.dy) * alpha;
      }
      this._countryOffsets.set(n.id, { dx: sdx, dy: sdy });
      return {
        ...n.item,
        x: clamp(n.origX + sdx, 36, vw - 36),
        y: clamp(n.origY + sdy, 44, vh - 86)
      };
    });

    for (const id of this._countryOffsets.keys()) {
      if (!seen.has(id)) this._countryOffsets.delete(id);
    }

    return out;
  }
}
