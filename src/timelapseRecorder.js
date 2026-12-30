// v6.0 0–72 月戰史縮時錄影匯出器（純離線 Composite 2D Canvas + MediaRecorder）
import { formatMonthLabel, getMonthEntry, getPhaseForMonth, getSnapshotStats, PHASE_META } from './state.js';
import { convertZh, getZhVariant } from './zhDom.js';

const RESOLUTIONS = {
  '720p': { w: 1280, h: 720, bitrate: 4_500_000 },
  '1080p': { w: 1920, h: 1080, bitrate: 7_500_000 }
};

// 動態運鏡關鍵影格（t: 0..72）
const CINEMATIC_KEYS = [
  { t: 0,  target: { x: 540, y: 318 }, offset: { x: 0,   y: 66, z: 62 } },
  { t: 10, target: { x: 585, y: 280 }, offset: { x: 6,   y: 34, z: 34 } },
  { t: 22, target: { x: 535, y: 372 }, offset: { x: -8,  y: 31, z: 31 } },
  { t: 33, target: { x: 560, y: 368 }, offset: { x: 4,   y: 36, z: 36 } },
  { t: 45, target: { x: 590, y: 350 }, offset: { x: 8,   y: 31, z: 30 } },
  { t: 54, target: { x: 615, y: 350 }, offset: { x: 2,   y: 44, z: 42 } },
  { t: 64, target: { x: 312, y: 472 }, offset: { x: -10, y: 29, z: 29 } },
  { t: 72, target: { x: 540, y: 320 }, offset: { x: 0,   y: 68, z: 62 } }
];

function sampleCinematicCamera(month) {
  if (month <= CINEMATIC_KEYS[0].t) return CINEMATIC_KEYS[0];
  const last = CINEMATIC_KEYS[CINEMATIC_KEYS.length - 1];
  if (month >= last.t) return last;
  for (let i = 0; i < CINEMATIC_KEYS.length - 1; i++) {
    const a = CINEMATIC_KEYS[i];
    const b = CINEMATIC_KEYS[i + 1];
    if (month >= a.t && month <= b.t) {
      const u = (month - a.t) / Math.max(b.t - a.t, 1e-6);
      const s = u * u * (3 - 2 * u);
      return {
        target: {
          x: a.target.x + (b.target.x - a.target.x) * s,
          y: a.target.y + (b.target.y - a.target.y) * s
        },
        offset: {
          x: a.offset.x + (b.offset.x - a.offset.x) * s,
          y: a.offset.y + (b.offset.y - a.offset.y) * s,
          z: a.offset.z + (b.offset.z - a.offset.z) * s
        }
      };
    }
  }
  return last;
}

export function detectSupportedMimeType() {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4'
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // 忽略瀏覽器差異
    }
  }
  return '';
}

function fmtDead(n) {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 10000) return `${Math.round(n / 10000).toLocaleString('zh-TW')} 萬`;
  return Math.round(n).toLocaleString('zh-TW');
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export class TimelapseRecorder {
  constructor(hooks = {}) {
    this.hooks = hooks;
    this.recording = false;
    this.cancelled = false;
    this.recorder = null;
    this.stream = null;
    this.chunks = [];
    this.canvas = null;
    this.ctx = null;
    this.opts = null;
    this.mimeType = '';
    this.startMs = 0;
    this.introSec = 0.6;
    this.outroSec = 1.4;
    this.currentMonth = 0;
    this.lastUiPushMs = 0;
  }

  isRecording() {
    return this.recording;
  }

  start(options = {}) {
    if (this.recording) return { ok: false, reason: '目前正在錄製中' };
    if (typeof MediaRecorder === 'undefined') {
      return { ok: false, reason: '此瀏覽器不支援 MediaRecorder 縮時錄影功能，請改用最新版 Chrome / Edge / Firefox。' };
    }
    const detected = detectSupportedMimeType();
    if (detected === null) {
      return { ok: false, reason: '偵測不到可用的影片編碼器（VP9 / VP8 / WebM）。' };
    }

    const resKey = RESOLUTIONS[options.resolution] ? options.resolution : '720p';
    const res = RESOLUTIONS[resKey];
    const mainSec = Number(options.durationSec) || 24;
    this.opts = {
      resolution: resKey,
      width: res.w,
      height: res.h,
      bitrate: res.bitrate,
      mainSec,
      cameraMode: options.cameraMode || 'current',
      drawLabels: options.drawLabels !== false,
      drawCaptions: options.drawCaptions !== false,
      usePopDots: Boolean(options.usePopDots)
    };

    const canvas = document.createElement('canvas');
    canvas.width = res.w;
    canvas.height = res.h;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');

    if (typeof canvas.captureStream !== 'function') {
      return { ok: false, reason: '此瀏覽器不支援 canvas.captureStream() 畫面擷取。' };
    }

    const stream = canvas.captureStream(30);
    this.stream = stream;
    this.chunks = [];
    this.mimeType = detected;

    let recorder;
    try {
      const recOpts = { videoBitsPerSecond: res.bitrate };
      if (detected) recOpts.mimeType = detected;
      recorder = new MediaRecorder(stream, recOpts);
    } catch {
      try {
        recorder = new MediaRecorder(stream);
      } catch (err2) {
        return { ok: false, reason: `啟動錄影失敗：${err2?.message || err2}` };
      }
    }

    this.recorder = recorder;
    this.cancelled = false;
    this.recording = true;
    this.startMs = performance.now();
    this.currentMonth = 0;
    this.lastUiPushMs = 0;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) this.chunks.push(ev.data);
    };
    recorder.onstop = () => this._finalize();

    // 初始化錄影前置狀態（視角、月分 0、紫點）
    this.hooks.onBegin?.(this.opts);

    try {
      recorder.start(250);
    } catch (err) {
      this.recording = false;
      this.hooks.onRestore?.();
      return { ok: false, reason: `開始錄製失敗：${err?.message || err}` };
    }

    return { ok: true, mimeType: detected || 'video/webm' };
  }

  cancel() {
    if (!this.recording) return;
    this.cancelled = true;
    try {
      if (this.recorder && this.recorder.state !== 'inactive') {
        this.recorder.stop();
      }
    } catch {
      this._finalize();
    }
  }

  /**
   * 必須於 scene.callbacks.onFrame（同一 rAF 幀內、renderer.render() 之後）呼叫，
   * 確保未開啟 preserveDrawingBuffer 時也能穩定讀取 WebGL 畫面緩衝區。
   */
  captureFrame(webglCanvas, labelsData = [], troopsData = []) {
    if (!this.recording || !this.ctx || !this.canvas) return;
    const now = performance.now();
    const elapsedSec = (now - this.startMs) / 1000;
    const totalSec = this.introSec + this.opts.mainSec + this.outroSec;

    let month = 0;
    if (elapsedSec <= this.introSec) {
      month = 0;
    } else if (elapsedSec >= this.introSec + this.opts.mainSec) {
      month = 72;
    } else {
      const f = (elapsedSec - this.introSec) / this.opts.mainSec;
      month = f * 72;
    }
    this.currentMonth = month;

    // 同步場景月份與運鏡
    this.hooks.onSetMonth?.(month);
    if (this.opts.cameraMode === 'cinematic') {
      const key = sampleCinematicCamera(month);
      this.hooks.onSetCameraInstant?.(key.target, key.offset);
    }

    // 1. 繪製 WebGL 畫面（維持寬高比 letterbox 填滿背景色不變形）
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    ctx.fillStyle = '#060a12';
    ctx.fillRect(0, 0, cw, ch);

    const srcW = webglCanvas.width || 1280;
    const srcH = webglCanvas.height || 720;
    const scale = Math.min(cw / srcW, ch / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const ox = (cw - drawW) * 0.5;
    const oy = (ch - drawH) * 0.5;
    ctx.drawImage(webglCanvas, ox, oy, drawW, drawH);

    // 計算 CSS 座標映射到輸出畫布之比例
    const cssW = webglCanvas.clientWidth || srcW;
    const cssH = webglCanvas.clientHeight || srcH;
    const mapX = (px) => ox + (px / cssW) * drawW;
    const mapY = (py) => oy + (py / cssH) * drawH;
    const fontScale = cw / 1280;

    // 2. 疊加國家標籤與防重疊兵力標籤（＋引線）
    if (this.opts.drawLabels) {
      this._drawLabelsAndTroops(ctx, labelsData, troopsData, mapX, mapY, fontScale);
    }

    // 3. 疊加紀錄片標題、數據與底部 0–72 月進度條
    if (this.opts.drawCaptions) {
      this._drawOverlayHud(ctx, cw, ch, month, fontScale);
    }

    // 節流更新 DOM 進度膠囊
    if (now - this.lastUiPushMs >= 100) {
      this.lastUiPushMs = now;
      const pct = Math.min(100, Math.round((elapsedSec / totalSec) * 100));
      this.hooks.onProgress?.(pct, month);
    }

    // 時間到自動停機封裝
    if (elapsedSec >= totalSec) {
      try {
        if (this.recorder && this.recorder.state !== 'inactive') {
          this.recorder.stop();
        }
      } catch {
        this._finalize();
      }
    }
  }

  _drawLabelsAndTroops(ctx, labelsData, troopsData, mapX, mapY, fs) {
    ctx.save();
    const isCN = getZhVariant() === 'zh-CN';
    const zhSans = isCN ? '"Noto Sans SC","Microsoft YaHei",sans-serif' : '"Noto Sans TC","Microsoft JhengHei",sans-serif';
    const zhMonoSans = isCN ? '"JetBrains Mono","Noto Sans SC",monospace' : '"JetBrains Mono","Noto Sans TC",monospace';
    // 國家標籤
    if (Array.isArray(labelsData) && labelsData.length > 0) {
      ctx.font = `700 ${Math.round(11.5 * fs)}px ${zhSans}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < labelsData.length; i++) {
        const l = labelsData[i];
        const x = mapX(l.x);
        const y = mapY(l.y);
        const labelTxt = convertZh(l.name);
        ctx.lineWidth = Math.max(2, 3 * fs);
        ctx.strokeStyle = 'rgba(2,6,23,0.92)';
        ctx.strokeText(labelTxt, x, y);
        ctx.fillStyle = l.occupied ? '#fca5a5' : 'rgba(241,245,249,0.95)';
        ctx.fillText(labelTxt, x, y);
      }
    }

    // 兵力標籤引線
    if (Array.isArray(troopsData) && troopsData.length > 0) {
      for (let i = 0; i < troopsData.length; i++) {
        const t = troopsData[i];
        if ((t.leaderDist || 0) <= 16) continue;
        const x1 = mapX(t.origX);
        const y1 = mapY(t.origY);
        const x2 = mapX(t.x);
        const y2 = mapY(t.y);
        ctx.save();
        ctx.globalAlpha = Math.max(0.25, (t.opacity ?? 1) * 0.72);
        ctx.strokeStyle = t.faction === 'republic' ? '#fca5a5' : t.faction === 'empire' ? '#c4b5fd' : '#7dd3fc';
        ctx.lineWidth = Math.max(1, 1.2 * fs);
        ctx.setLineDash([4 * fs, 3 * fs]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.beginPath();
        ctx.arc(x1, y1, 2.4 * fs, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 兵力數字本文
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < troopsData.length; i++) {
        const t = troopsData[i];
        const x = mapX(t.x);
        const y = mapY(t.y);
        const txt = convertZh(t.displayText || t.text);
        const sc = t.scale || 1;
        const isPow = t.kind === 'captured' || t.kind === 'annihilated';
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(((t.angleDeg || 0) * Math.PI) / 180);
        ctx.globalAlpha = t.opacity ?? 1;
        ctx.font = `800 ${Math.round((isPow ? 12 : 11.5) * sc * fs)}px ${zhMonoSans}`;

        if (isPow) {
          const w = ctx.measureText(txt).width + 14 * fs;
          const h = 20 * fs;
          ctx.fillStyle = t.kind === 'annihilated' ? 'rgba(153,27,27,0.94)' : 'rgba(127,29,29,0.88)';
          roundRectPath(ctx, -w / 2, -h / 2, w, h, 4 * fs);
          ctx.fill();
          ctx.strokeStyle = 'rgba(252,165,165,0.85)';
          ctx.lineWidth = Math.max(1, fs);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.fillText(txt, 0, 0);
        } else {
          ctx.lineWidth = Math.max(2.5, 3.8 * fs);
          ctx.strokeStyle = '#020617';
          ctx.strokeText(txt, 0, 0);
          ctx.fillStyle =
            t.kind === 'encircled' ? '#fdba74' :
            t.faction === 'republic' ? '#fef2f2' :
            t.faction === 'empire' ? '#ede9fe' : '#e0f2fe';
          ctx.fillText(txt, 0, 0);
        }
        ctx.restore();
      }
    }
    ctx.restore();
  }

  _drawOverlayHud(ctx, cw, ch, month, fs) {
    const rounded = Math.round(month);
    const phaseId = getPhaseForMonth(month);
    const phase = PHASE_META[phaseId] || PHASE_META.prewar;
    const stats = getSnapshotStats(month);
    const entry = getMonthEntry(rounded);
    const isCN = getZhVariant() === 'zh-CN';
    const zhSans = isCN ? '"Noto Sans SC","Microsoft YaHei",sans-serif' : '"Noto Sans TC","Microsoft JhengHei",sans-serif';
    const zhMonoSans = isCN ? '"JetBrains Mono","Noto Sans SC",monospace' : '"JetBrains Mono","Noto Sans TC",monospace';

    // 左上角紀錄片銘牌
    const pad = 22 * fs;
    const cardW = 292 * fs;
    const cardH = 98 * fs;
    ctx.save();
    ctx.fillStyle = 'rgba(8,14,26,0.78)';
    roundRectPath(ctx, pad, pad, cardW, cardH, 10 * fs);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148,163,184,0.28)';
    ctx.lineWidth = Math.max(1, fs);
    ctx.stroke();

    // 階段色點 + 標題
    ctx.fillStyle = phase.color;
    ctx.beginPath();
    ctx.arc(pad + 16 * fs, pad + 20 * fs, 4.5 * fs, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `700 ${Math.round(10.5 * fs)}px ${zhMonoSans}`;
    ctx.fillStyle = 'rgba(186,230,253,0.9)';
    ctx.textAlign = 'left';
    ctx.fillText(convertZh(`${phase.label} · ${formatMonthLabel(rounded)}`), pad + 28 * fs, pad + 24 * fs);

    ctx.font = `800 ${Math.round(20 * fs)}px ${zhSans}`;
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(convertZh('白族戰爭・六年戰史縮時'), pad + 14 * fs, pad + 52 * fs);

    ctx.font = `600 ${Math.round(11.5 * fs)}px ${zhMonoSans}`;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(convertZh(`累計死難：${fmtDead(stats.cumulativeDead)}   活躍戰役：${stats.activeBattles.length}`), pad + 14 * fs, pad + 78 * fs);
    ctx.restore();

    // 底部字幕與三階段進度條
    const barH = 68 * fs;
    const barY = ch - barH - 18 * fs;
    const barX = 22 * fs;
    const barW = cw - 44 * fs;
    ctx.save();
    ctx.fillStyle = 'rgba(8,14,26,0.78)';
    roundRectPath(ctx, barX, barY, barW, barH, 10 * fs);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148,163,184,0.25)';
    ctx.lineWidth = Math.max(1, fs);
    ctx.stroke();

    // 進度軌道
    const trackX = barX + 18 * fs;
    const trackY = barY + 18 * fs;
    const trackW = barW - 36 * fs;
    const trackH = 6 * fs;
    ctx.fillStyle = 'rgba(51,65,85,0.7)';
    roundRectPath(ctx, trackX, trackY, trackW, trackH, 3 * fs);
    ctx.fill();

    // 藍／綠／黃色段
    ctx.fillStyle = 'rgba(56,189,248,0.45)';
    ctx.fillRect(trackX + trackW * (1 / 72), trackY, trackW * (23 / 72), trackH);
    ctx.fillStyle = 'rgba(34,197,94,0.45)';
    ctx.fillRect(trackX + trackW * (24 / 72), trackY, trackW * (24 / 72), trackH);
    ctx.fillStyle = 'rgba(234,179,8,0.45)';
    ctx.fillRect(trackX + trackW * (48 / 72), trackY, trackW * (24 / 72), trackH);

    // 當前播放進度
    const prog = Math.max(0, Math.min(1, month / 72));
    ctx.fillStyle = phase.color;
    roundRectPath(ctx, trackX, trackY, Math.max(4 * fs, trackW * prog), trackH, 3 * fs);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(trackX + trackW * prog, trackY + trackH / 2, 5.5 * fs, 0, Math.PI * 2);
    ctx.fill();

    // 當月事件文字
    const tagText = rounded <= 0 ? 'Y0' : `Y${Math.floor((rounded - 1) / 12) + 1}·${String(((rounded - 1) % 12) + 1).padStart(2, '0')}`;
    const titleText = convertZh(entry?.title || '白族戰爭爆發前夕');
    const summaryText = entry?.summary ? ` — ${convertZh(entry.summary)}` : '';
    ctx.font = `700 ${Math.round(13.5 * fs)}px ${zhSans}`;
    ctx.fillStyle = '#bae6fd';
    ctx.fillText(tagText, trackX, barY + 49 * fs);
    const tagW = ctx.measureText(tagText).width + 12 * fs;
    ctx.fillStyle = '#f8fafc';
    const maxTitleW = trackW - tagW - 8 * fs;
    let line = titleText + summaryText;
    while (line.length > 10 && ctx.measureText(line).width > maxTitleW) {
      line = `${line.slice(0, -2)}…`;
    }
    ctx.fillText(line, trackX + tagW, barY + 49 * fs);
    ctx.restore();
  }

  _finalize() {
    const wasCancelled = this.cancelled;
    const chunks = this.chunks;
    const mime = this.mimeType || 'video/webm';
    const resKey = this.opts?.resolution || '720p';
    const elapsedSec = ((performance.now() - this.startMs) / 1000).toFixed(1);

    this.recording = false;
    this.cancelled = false;
    this.recorder = null;
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    this.canvas = null;
    this.ctx = null;

    this.hooks.onRestore?.();

    if (wasCancelled || chunks.length === 0) {
      this.chunks = [];
      this.hooks.onCancelled?.();
      return;
    }

    const blob = new Blob(chunks, { type: mime });
    this.chunks = [];
    const ext = mime.includes('mp4') ? 'mp4' : 'webm';
    const filename = `白族戰爭_0-72月縮時_${resKey}.${ext}`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);

    const sizeMb = (blob.size / (1024 * 1024)).toFixed(2);
    this.hooks.onFinished?.({ filename, sizeMb, durationSec: elapsedSec });
  }
}
