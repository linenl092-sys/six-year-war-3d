// 《總署長的六年》v3.6 純離線 Web Audio API 合成音效模組
// 零外部音檔、零 CDN；在 Node 或無 AudioContext 環境自動安全降級

const DEFAULT_STORAGE_KEY = 'sixYearWar_sfxMuted';

function getAudioContextCtor() {
  if (typeof window === 'undefined') return null;
  return window.AudioContext || window.webkitAudioContext || null;
}

export class SoundEngine {
  constructor(storageKey = DEFAULT_STORAGE_KEY) {
    this.storageKey = storageKey;
    this.ctx = null;
    this.noiseBuffer = null;
    this.muted = this._loadMuted();
  }

  _loadMuted() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(this.storageKey) === '1';
      }
    } catch {
      // 忽略隱私模式或無 localStorage 例外
    }
    return false;
  }

  _saveMuted(val) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(this.storageKey, val ? '1' : '0');
      }
    } catch {
      // 忽略寫入失敗
    }
  }

  isMuted() {
    return this.muted;
  }

  setMuted(val) {
    this.muted = Boolean(val);
    this._saveMuted(this.muted);
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  unlock() {
    const Ctor = getAudioContextCtor();
    if (!Ctor) return false;
    try {
      if (!this.ctx) {
        this.ctx = new Ctor();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this._ensureNoiseBuffer();
      return true;
    } catch {
      return false;
    }
  }

  _ensureReady() {
    if (this.muted) return null;
    if (!this.ctx) {
      if (!this.unlock()) return null;
    }
    if (!this.ctx || this.ctx.state === 'closed') return null;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this._ensureNoiseBuffer();
    return this.ctx;
  }

  _ensureNoiseBuffer() {
    if (!this.ctx || this.noiseBuffer) return;
    const sampleRate = this.ctx.sampleRate || 44100;
    const length = sampleRate; // 快取 1 秒白噪音
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    // 確定性偽隨機噪音避免依賴外部資源
    let seed = 0x51a7c9e3;
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  // 1. 清脆電報滴滴聲（議會公文 / 新回合）
  playTelegraph() {
    const ctx = this._ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pattern = [
      { t: 0.0, d: 0.045, f: 880 },
      { t: 0.08, d: 0.045, f: 920 },
      { t: 0.16, d: 0.045, f: 880 },
      { t: 0.24, d: 0.065, f: 920 }
    ];
    for (const p of pattern) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.f, now + p.t);
      gain.gain.setValueAtTime(0.0001, now + p.t);
      gain.gain.exponentialRampToValueAtTime(0.065, now + p.t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + p.t + p.d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + p.t);
      osc.stop(now + p.t + p.d + 0.01);
    }
  }

  // 2. 沉穩低音蓋章咚聲（指派指令 / 蓋章執行 / 裁示公文）
  playStamp() {
    const ctx = this._ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(620, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.06, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.065);
    }
  }

  // 3. 低通濾波白噪音重砲轟鳴（重砲強攻 / 閃擊 / 圍城）
  playArtillery() {
    const ctx = this._ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(440, now);
      filter.frequency.exponentialRampToValueAtTime(75, now + 0.48);
      filter.Q.setValueAtTime(1.2, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.exponentialRampToValueAtTime(0.22, now + 0.018);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.55);
    }

    const sub = ctx.createOscillator();
    const sGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(95, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.42);
    sGain.gain.setValueAtTime(0.0001, now);
    sGain.gain.exponentialRampToValueAtTime(0.18, now + 0.015);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    sub.connect(sGain);
    sGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.48);
  }

  // 4. 炸橋斷援爆破衝擊聲
  playBlast() {
    const ctx = this._ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 重低音震盪
    const boom = ctx.createOscillator();
    const bGain = ctx.createGain();
    boom.type = 'triangle';
    boom.frequency.setValueAtTime(680, now);
    boom.frequency.exponentialRampToValueAtTime(50, now + 0.36);
    bGain.gain.setValueAtTime(0.0001, now);
    bGain.gain.exponentialRampToValueAtTime(0.2, now + 0.008);
    bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    boom.connect(bGain);
    bGain.connect(ctx.destination);
    boom.start(now);
    boom.stop(now + 0.55);

    if (this.noiseBuffer) {
      // 高頻金屬引爆瞬態
      const crack = ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const hi = ctx.createBiquadFilter();
      hi.type = 'highpass';
      hi.frequency.setValueAtTime(1400, now);
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.12, now);
      cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      crack.connect(hi);
      hi.connect(cGain);
      cGain.connect(ctx.destination);
      crack.start(now);
      crack.stop(now + 0.11);

      // 帶通碎裂爆響
      const rubble = ctx.createBufferSource();
      rubble.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(520, now + 0.03);
      bp.frequency.exponentialRampToValueAtTime(130, now + 0.55);
      bp.Q.setValueAtTime(0.9, now);
      const rGain = ctx.createGain();
      rGain.gain.setValueAtTime(0.0001, now + 0.02);
      rGain.gain.exponentialRampToValueAtTime(0.18, now + 0.05);
      rGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);
      rubble.connect(bp);
      bp.connect(rGain);
      rGain.connect(ctx.destination);
      rubble.start(now + 0.02);
      rubble.stop(now + 0.58);
    }
  }

  // 5. 柔和雙音蒸氣汽笛（裝甲團 / 鐵路調度）
  playTrainWhistle() {
    const ctx = this._ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [587.33, 739.99]; // D5 + F#5

    for (const f of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f * 0.985, now);
      osc.frequency.linearRampToValueAtTime(f, now + 0.06);
      osc.frequency.setValueAtTime(f, now + 0.28);
      osc.frequency.linearRampToValueAtTime(f * 0.99, now + 0.38);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.052, now + 0.06);
      gain.gain.setValueAtTime(0.048, now + 0.27);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.39);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.41);
    }

    if (this.noiseBuffer) {
      const steam = ctx.createBufferSource();
      steam.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600, now);
      bp.Q.setValueAtTime(1.8, now);
      const stGain = ctx.createGain();
      stGain.gain.setValueAtTime(0.0001, now);
      stGain.gain.exponentialRampToValueAtTime(0.022, now + 0.05);
      stGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      steam.connect(bp);
      bp.connect(stGain);
      stGain.connect(ctx.destination);
      steam.start(now);
      steam.stop(now + 0.38);
    }
  }

  // 6. 微弱低頻警示音（四代威脅 ≥ 70% 或敵軍反撲命中）
  playAlarm() {
    const ctx = this._ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pulses = [0.0, 0.28];

    for (const offset of pulses) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210, now + offset);
      osc.frequency.linearRampToValueAtTime(175, now + offset + 0.2);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.11, now + offset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.23);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.25);
    }
  }

  // 7. 議會表決通過（兩下木槌敲擊＋穩重確認和弦）
  playVotePass() {
    const ctx = this._ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    for (const offset of [0.0, 0.14]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(195, now + offset);
      osc.frequency.exponentialRampToValueAtTime(72, now + offset + 0.09);
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.exponentialRampToValueAtTime(0.18, now + offset + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.11);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.12);

      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(980, now + offset);
        bp.Q.setValueAtTime(2.0, now + offset);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.075, now + offset);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.045);
        src.connect(bp);
        bp.connect(ng);
        ng.connect(ctx.destination);
        src.start(now + offset);
        src.stop(now + offset + 0.055);
      }
    }

    // 確認低音和弦（G3 + B3 + D4）
    const chord = [196, 246.94, 293.66];
    for (const f of chord) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + 0.24);
      g.gain.setValueAtTime(0.0001, now + 0.24);
      g.gain.exponentialRampToValueAtTime(0.045, now + 0.27);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + 0.24);
      osc.stop(now + 0.75);
    }
  }

  // 8. 議會表決否決（沉重木槌鈍響＋低頻不協和警示滑音）
  playVoteFail() {
    const ctx = this._ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    const hammer = ctx.createOscillator();
    const hg = ctx.createGain();
    hammer.type = 'triangle';
    hammer.frequency.setValueAtTime(140, now);
    hammer.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    hg.gain.setValueAtTime(0.0001, now);
    hg.gain.exponentialRampToValueAtTime(0.24, now + 0.008);
    hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    hammer.connect(hg);
    hg.connect(ctx.destination);
    hammer.start(now);
    hammer.stop(now + 0.22);

    // 不協和低頻警示（D3 滑向 C#3 ＋ G#2）
    const tones = [
      { start: 146.83, end: 138.59, t: 0.12 },
      { start: 103.83, end: 92.5, t: 0.16 }
    ];
    for (const item of tones) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(item.start, now + item.t);
      osc.frequency.linearRampToValueAtTime(item.end, now + item.t + 0.56);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, now + item.t);
      g.gain.setValueAtTime(0.0001, now + item.t);
      g.gain.exponentialRampToValueAtTime(0.075, now + item.t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + item.t + 0.62);
      osc.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      osc.start(now + item.t);
      osc.stop(now + item.t + 0.66);
    }
  }
}
