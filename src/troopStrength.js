// v5.1 紀錄片風格：沿戰線動態兵力時間軸引擎（純資料與幾何計算，不更動 data/）
import { isPointOnEastLand } from './state.js';

// FNV-1a 32-bit 穩定雜湊
function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

// 確定性整數雜湊 -> [-1, 1]
function hashInt(n) {
  let x = n | 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = x ^ (x >>> 16);
  return ((x >>> 0) / 4294967295) * 2 - 1;
}

// 1D 平滑雜湊噪聲 -> [-1, 1]
function smoothNoise1D(seed, t) {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  const a = hashInt((seed + Math.imul(i, 374761393)) | 0);
  const b = hashInt((seed + Math.imul(i + 1, 374761393)) | 0);
  return a + (b - a) * u;
}

// 確定性平滑微幅抖動（同一月份固定，播放／拖動時間軸時個位與十位自然跳動）
function applyDeterministicJitter(id, month, baseValue) {
  if (!Number.isFinite(baseValue) || baseValue <= 0) return 0;
  const seed = hashString(id);
  const coarseAmp = Math.min(2400, Math.round(baseValue * 0.006));
  const fineAmp = Math.min(180, Math.round(baseValue * 0.0006));
  const coarse = smoothNoise1D(seed, month) * coarseAmp;
  const fine = smoothNoise1D((seed ^ 0x9e3779b9) >>> 0, month / 0.12) * fineAmp;
  return Math.max(0, Math.round(baseValue + coarse + fine));
}

function formatTroopNumber(n) {
  return Math.round(n).toLocaleString('en-US');
}

// 關鍵影格夾緊線性插值 [[t0, v0], [t1, v1], ...]
function sampleKeyframes(keyframes, month) {
  if (!keyframes || keyframes.length === 0) return 0;
  if (month <= keyframes[0][0]) return keyframes[0][1];
  const last = keyframes[keyframes.length - 1];
  if (month >= last[0]) return last[1];
  for (let i = 0; i < keyframes.length - 1; i++) {
    const [t0, v0] = keyframes[i];
    const [t1, v1] = keyframes[i + 1];
    if (month >= t0 && month <= t1) {
      const span = Math.max(t1 - t0, 1e-9);
      const u = (month - t0) / span;
      return v0 + (v1 - v0) * u;
    }
  }
  return last[1];
}

// 建立固定方向的切線端點（以自身錨點為中心 ±halfLen）
function makeTangentPair(anchor, tx, ty, halfLen = 10) {
  return {
    tangentFromSvg: { x: anchor.x - tx * halfLen, y: anchor.y - ty * halfLen },
    tangentToSvg: { x: anchor.x + tx * halfLen, y: anchor.y + ty * halfLen }
  };
}

// 計算主戰線有效陸地段中點、單位切線與兩側法線偏移錨點
// repOnPositiveNormal: 東線 false（-ty, tx 指向西／北兩姑寺側）；西線 true（ty, -tx 指向東兩姑寺側）
function sampleMainFrontAnchor(pts, frac, repOnPositiveNormal, offsetSvg = 16) {
  if (!pts || pts.length < 2) return null;

  const landIndices = [];
  for (let i = 0; i < pts.length; i++) {
    if (isPointOnEastLand(pts[i])) {
      landIndices.push(i);
    }
  }

  // 西線 m=49.5..51 退至海峽時陸地點不足 16，回退使用整條戰線避免跳動或空值
  const midIdx = landIndices.length >= 16
    ? landIndices[Math.round((landIndices.length - 1) * frac)]
    : Math.round((pts.length - 1) * frac);

  const clampedMid = Math.max(0, Math.min(pts.length - 1, midIdx));
  const i0 = Math.max(0, clampedMid - 4);
  const i1 = Math.min(pts.length - 1, clampedMid + 4);
  const mid = pts[clampedMid];
  const p0 = pts[i0];
  const p1 = pts[i1];

  let tx = p1.x - p0.x;
  let ty = p1.y - p0.y;
  const len = Math.hypot(tx, ty);
  if (len < 1e-4) {
    tx = 0;
    ty = 1;
  } else {
    tx /= len;
    ty /= len;
  }

  const nx = repOnPositiveNormal ? ty : -ty;
  const ny = repOnPositiveNormal ? -tx : tx;

  const repAnchor = { x: mid.x + nx * offsetSvg, y: mid.y + ny * offsetSvg };
  const foeAnchor = { x: mid.x - nx * offsetSvg, y: mid.y - ny * offsetSvg };

  return { repAnchor, foeAnchor, tx, ty };
}

// ---------- 正史兵力關鍵影格定義（方案 A：戰區總兵力・全面總動員口徑） ----------

const WEST_REP_KF = [
  [1, 90000],
  [4, 250000],
  [12, 290000],
  [24, 380000],
  [29, 680000],
  [33, 640000],
  [48, 580000],
  [51, 520000]
];

const WEST_EMP_KF = [
  [1, 120000],
  [4, 340000],
  [12, 620000],
  [24, 1180000],
  [29, 2150000],
  [33, 1720000],
  [48, 1150000],
  [51, 480000]
];

const EAST_REP_KF = [
  [3, 280000],
  [8, 320000],
  [14, 350000],
  [24, 380000],
  [26, 720000],
  [39, 860000],
  [49, 780000],
  [54, 720000],
  [65, 540000],
  [72, 460000]
];

const EAST_COAL_KF = [
  [3, 380000],
  [8, 640000],
  [14, 880000],
  [24, 1380000],
  [26, 1850000],
  [39, 2480000],
  [49, 2120000],
  [54, 2760000],
  [65, 2240000],
  [72, 1980000]
];

// 次級區域戰線：南翼（風息走廊／塞菲爾）單位切線沿塞菲爾 (488.7, 395.7) -> 阿爾維亞 (560.8, 374.2)
const SOUTH_TX = 0.956;
const SOUTH_TY = -0.293;
const SOUTH_REP_ANCHOR = { x: 521, y: 372 };
const SOUTH_HILO_ANCHOR = { x: 529, y: 398 };
const SOUTH_REP_KF = [[15, 180000], [24, 240000], [32, 320000], [38, 280000]];
const SOUTH_HILO_KF = [[15, 420000], [24, 860000], [29, 1080000], [38, 360000]];

// 次級區域戰線：北翼（西俄煤田線）單位切線沿 (692, 168) -> (716, 222)
const NORTH_TX = 0.406;
const NORTH_TY = 0.914;
const NORTH_REP_ANCHOR = { x: 690, y: 201 };
const NORTH_RUSS_ANCHOR = { x: 718, y: 189 };
const NORTH_REP_KF = [[41, 180000], [54, 230000], [72, 160000]];
const NORTH_RUSS_KF = [[41, 260000], [54, 340000], [72, 240000]];

// 南方飛行旅突擊（花加／胡澎）：單位切線沿瓦萊恩 (802.6, 475.4) -> 維羅特 (857.6, 485.2)
const RAID_DX = 857.6 - 802.6;
const RAID_DY = 485.2 - 475.4;
const RAID_LEN = Math.hypot(RAID_DX, RAID_DY);
const RAID_TX = RAID_DX / RAID_LEN;
const RAID_TY = RAID_DY / RAID_LEN;
const RAID_ANCHOR = { x: 830, y: 472 };
const RAID_KF = [[52, 18500], [54, 18500], [54.8, 18200]];

// 被合圍口袋定義（< endMonth 避免在破城月份與被俘標籤重疊）
const ENCIRCLED_EVENTS = [
  {
    id: 'encircled-oslaiwen',
    startMonth: 8,
    endMonth: 13,
    inclusiveEnd: false,
    faction: 'coalition',
    anchorSvg: { x: 566, y: 256 },
    keyframes: [[8, 280000], [13, 168000]]
  },
  {
    id: 'encircled-sofiavia',
    startMonth: 39,
    endMonth: 48.9,
    inclusiveEnd: true,
    faction: 'coalition',
    anchorSvg: { x: 606, y: 340 },
    keyframes: [[39, 360000], [48.9, 145000]]
  }
];

// 被俘／覆滅／全殲事件定義（精確正史數字，前 2/3 滿不透明度，後 1/3 平滑淡出）
const OUTCOME_EVENTS = [
  {
    id: 'captured-oslaiwen',
    kind: 'captured',
    startMonth: 13,
    endMonth: 16,
    faction: 'coalition',
    anchorSvg: { x: 566, y: 256 },
    text: '165,000 被俘',
    subText: 'CAPTURED'
  },
  {
    id: 'captured-sefir',
    kind: 'captured',
    startMonth: 38,
    endMonth: 41,
    faction: 'coalition',
    anchorSvg: { x: 489, y: 396 },
    text: '248,000 被俘',
    subText: 'CAPTURED'
  },
  {
    id: 'captured-sofiavia',
    kind: 'annihilated',
    startMonth: 49,
    endMonth: 52,
    faction: 'coalition',
    anchorSvg: { x: 606, y: 340 },
    text: '240,000 覆滅',
    subText: 'ANNIHILATED'
  },
  {
    id: 'captured-kalmo',
    kind: 'captured',
    startMonth: 51,
    endMonth: 54,
    faction: 'empire',
    anchorSvg: { x: 322, y: 468 },
    text: '385,000 被俘',
    subText: 'CAPTURED'
  },
  {
    id: 'annihilated-imperial-bay',
    kind: 'annihilated',
    startMonth: 64,
    endMonth: 68,
    faction: 'republic',
    anchorSvg: { x: 292, y: 480 },
    text: '120,000 全殲',
    subText: 'ANNIHILATED'
  }
];

/**
 * 取得指定月份所有應顯示的沿戰線兵力與戰果標籤
 * @param {number} month 0..72 連續月份
 * @param {Array<{x:number,y:number}>} eastPts 東線插值點
 * @param {Array<{x:number,y:number}>} westPts 西線插值點
 */
export function getActiveTroopLabelsAtMonth(month, eastPts, westPts) {
  if (!Number.isFinite(month) || month <= 0) return [];

  const out = [];

  // 1. 西線主戰線配對（m = 1..51）
  if (month >= 1 && month <= 51) {
    const westGeo = sampleMainFrontAnchor(westPts, 0.50, true, 16);
    if (westGeo) {
      const repVal = applyDeterministicJitter('west-rep', month, sampleKeyframes(WEST_REP_KF, month));
      const empVal = applyDeterministicJitter('west-emp', month, sampleKeyframes(WEST_EMP_KF, month));
      out.push({
        id: 'west-rep',
        kind: 'front',
        faction: 'republic',
        pairGroup: 'west',
        rawValue: repVal,
        text: formatTroopNumber(repVal),
        subText: '',
        anchorSvg: westGeo.repAnchor,
        ...makeTangentPair(westGeo.repAnchor, westGeo.tx, westGeo.ty, 10),
        opacity: 1
      });
      out.push({
        id: 'west-emp',
        kind: 'front',
        faction: 'empire',
        pairGroup: 'west',
        rawValue: empVal,
        text: formatTroopNumber(empVal),
        subText: '',
        anchorSvg: westGeo.foeAnchor,
        ...makeTangentPair(westGeo.foeAnchor, westGeo.tx, westGeo.ty, 10),
        opacity: 1
      });
    }
  }

  // 2. 東線主戰線配對（m = 3..72）
  if (month >= 3 && month <= 72) {
    const eastGeo = sampleMainFrontAnchor(eastPts, 0.48, false, 16);
    if (eastGeo) {
      const repVal = applyDeterministicJitter('east-rep', month, sampleKeyframes(EAST_REP_KF, month));
      const coalVal = applyDeterministicJitter('east-coal', month, sampleKeyframes(EAST_COAL_KF, month));
      out.push({
        id: 'east-rep',
        kind: 'front',
        faction: 'republic',
        pairGroup: 'east',
        rawValue: repVal,
        text: formatTroopNumber(repVal),
        subText: '',
        anchorSvg: eastGeo.repAnchor,
        ...makeTangentPair(eastGeo.repAnchor, eastGeo.tx, eastGeo.ty, 10),
        opacity: 1
      });
      out.push({
        id: 'east-coal',
        kind: 'front',
        faction: 'coalition',
        pairGroup: 'east',
        rawValue: coalVal,
        text: formatTroopNumber(coalVal),
        subText: '',
        anchorSvg: eastGeo.foeAnchor,
        ...makeTangentPair(eastGeo.foeAnchor, eastGeo.tx, eastGeo.ty, 10),
        opacity: 1
      });
    }
  }

  // 3. 南翼（風息走廊／塞菲爾，m = 15..38）
  if (month >= 15 && month <= 38) {
    const repVal = applyDeterministicJitter('south-rep', month, sampleKeyframes(SOUTH_REP_KF, month));
    const hiloVal = applyDeterministicJitter('south-hilo', month, sampleKeyframes(SOUTH_HILO_KF, month));
    out.push({
      id: 'south-rep',
      kind: 'front',
      faction: 'republic',
      pairGroup: 'south',
      rawValue: repVal,
      text: formatTroopNumber(repVal),
      subText: '',
      anchorSvg: { x: SOUTH_REP_ANCHOR.x, y: SOUTH_REP_ANCHOR.y },
      ...makeTangentPair(SOUTH_REP_ANCHOR, SOUTH_TX, SOUTH_TY, 10),
      opacity: 1
    });
    out.push({
      id: 'south-hilo',
      kind: 'front',
      faction: 'coalition',
      pairGroup: 'south',
      rawValue: hiloVal,
      text: formatTroopNumber(hiloVal),
      subText: '',
      anchorSvg: { x: SOUTH_HILO_ANCHOR.x, y: SOUTH_HILO_ANCHOR.y },
      ...makeTangentPair(SOUTH_HILO_ANCHOR, SOUTH_TX, SOUTH_TY, 10),
      opacity: 1
    });
  }

  // 4. 北翼（西俄煤田線，m = 41..72）
  if (month >= 41 && month <= 72) {
    const repVal = applyDeterministicJitter('north-rep', month, sampleKeyframes(NORTH_REP_KF, month));
    const russVal = applyDeterministicJitter('north-russ', month, sampleKeyframes(NORTH_RUSS_KF, month));
    out.push({
      id: 'north-rep',
      kind: 'front',
      faction: 'republic',
      pairGroup: 'north',
      rawValue: repVal,
      text: formatTroopNumber(repVal),
      subText: '',
      anchorSvg: { x: NORTH_REP_ANCHOR.x, y: NORTH_REP_ANCHOR.y },
      ...makeTangentPair(NORTH_REP_ANCHOR, NORTH_TX, NORTH_TY, 10),
      opacity: 1
    });
    out.push({
      id: 'north-russ',
      kind: 'front',
      faction: 'coalition',
      pairGroup: 'north',
      rawValue: russVal,
      text: formatTroopNumber(russVal),
      subText: '',
      anchorSvg: { x: NORTH_RUSS_ANCHOR.x, y: NORTH_RUSS_ANCHOR.y },
      ...makeTangentPair(NORTH_RUSS_ANCHOR, NORTH_TX, NORTH_TY, 10),
      opacity: 1
    });
  }

  // 5. 南方飛行旅突擊（花加／胡澎，m = 52..54.8）
  if (month >= 52 && month <= 54.8) {
    const val = applyDeterministicJitter('south-air-raid', month, sampleKeyframes(RAID_KF, month));
    let opacity = 1;
    if (month < 52.25) {
      opacity = (month - 52) / 0.25;
    } else if (month > 54.2) {
      opacity = Math.max(0, (54.8 - month) / 0.6);
    }
    out.push({
      id: 'south-air-raid',
      kind: 'front',
      faction: 'republic',
      pairGroup: null,
      rawValue: val,
      text: formatTroopNumber(val),
      subText: '飛行旅',
      anchorSvg: { x: RAID_ANCHOR.x, y: RAID_ANCHOR.y },
      ...makeTangentPair(RAID_ANCHOR, RAID_TX, RAID_TY, 10),
      opacity
    });
  }

  // 6. 被合圍口袋（encircled）
  for (const ev of ENCIRCLED_EVENTS) {
    const inRange = ev.inclusiveEnd
      ? month >= ev.startMonth && month <= ev.endMonth
      : month >= ev.startMonth && month < ev.endMonth;
    if (!inRange) continue;
    const val = applyDeterministicJitter(ev.id, month, sampleKeyframes(ev.keyframes, month));
    out.push({
      id: ev.id,
      kind: 'encircled',
      faction: ev.faction,
      pairGroup: null,
      rawValue: null,
      text: `${formatTroopNumber(val)} 被合圍`,
      subText: 'ENCIRCLED',
      anchorSvg: { x: ev.anchorSvg.x, y: ev.anchorSvg.y },
      ...makeTangentPair(ev.anchorSvg, 1, 0, 12),
      opacity: 1
    });
  }

  // 7. 被俘／全殲事件（精確正史數字，後 1/3 平滑淡出）
  for (const ev of OUTCOME_EVENTS) {
    if (month < ev.startMonth || month >= ev.endMonth) continue;
    const span = ev.endMonth - ev.startMonth;
    const fadeStart = ev.startMonth + span * (2 / 3);
    const opacity = month <= fadeStart
      ? 1
      : Math.max(0, 1 - (month - fadeStart) / (ev.endMonth - fadeStart));
    out.push({
      id: ev.id,
      kind: ev.kind,
      faction: ev.faction,
      pairGroup: null,
      rawValue: null,
      text: ev.text,
      subText: ev.subText,
      anchorSvg: { x: ev.anchorSvg.x, y: ev.anchorSvg.y },
      ...makeTangentPair(ev.anchorSvg, 1, 0, 12),
      opacity
    });
  }

  return out;
}
