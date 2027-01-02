// v7.0 多軌動態 BGM + 分層真實音檔 SFX 雙軌引擎（自動回退 Web Audio 合成）
// 支援主音量／BGM／SFX 獨立調節、1.4s 無縫交叉淡入淡出與 localStorage 持久化

const LEGACY_MUTE_KEY = 'sixYearWar_sfxMuted';
const PREFS_STORAGE_KEY = 'sixYearWar_audioPrefs_v1';

export const BGM_TRACKS = {
  command: { id: 'command', label: '指揮室前夕（D 小調）', file: './assets/audio/bgm/bgm_command.mp3' },
  tension: { id: 'tension', label: '藍線推進（C 小調）', file: './assets/audio/bgm/bgm_tension.mp3' },
  crisis: { id: 'crisis', label: '黃線危機（F 小調）', file: './assets/audio/bgm/bgm_crisis.mp3' },
  wargame: { id: 'wargame', label: '東大陸戰棋（G 小調）', file: './assets/audio/bgm/bgm_wargame.mp3' },
  ending: { id: 'ending', label: '戰史終局（輓歌）', file: './assets/audio/bgm/bgm_ending.mp3' }
};

export const SFX_FILES = {
  telegraph: './assets/audio/sfx/telegraph.mp3',
  stamp: './assets/audio/sfx/stamp.mp3',
  artillery: './assets/audio/sfx/artillery.mp3',
  blast: './assets/audio/sfx/blast.mp3',
  train: './assets/audio/sfx/train.mp3',
  alarm: './assets/audio/sfx/alarm.mp3',
  vote_pass: './assets/audio/sfx/vote_pass.mp3',
  vote_fail: './assets/audio/sfx/vote_fail.mp3',
  march: './assets/audio/sfx/march.mp3',
  airborne: './assets/audio/sfx/airborne.mp3',
  naval_salvo: './assets/audio/sfx/naval_salvo.mp3',
  capture: './assets/audio/sfx/capture.mp3'
};

function clamp01(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

function getAudioContextCtor() {
  if (typeof window === 'undefined') return null;
  return window.AudioContext || window.webkitAudioContext || null;
}

export class SoundEngine {
  constructor(storageKey = LEGACY_MUTE_KEY) {
    this.storageKey = storageKey;
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.noiseBuffer = null;
    this.sfxBuffers = new Map();
    this._sfxLoadingStarted = false;
    this._listeners = new Set();

    // BGM 雙軌淡入淡出
    this._bgmUnlocked = false;
    this._currentMood = 'command';
    this._activeDeck = null; // 'A' | 'B' | null
    this._deckA = null;
    this._deckB = null;
    this._fadeTimer = null;

    const prefs = this._loadPrefs();
    this.muted = prefs.muted;
    this.bgmEnabled = prefs.bgmEnabled;
    this.masterVol = prefs.masterVol;
    this.bgmVol = prefs.bgmVol;
    this.sfxVol = prefs.sfxVol;
  }

  _loadPrefs() {
    const def = {
      muted: false,
      bgmEnabled: true,
      masterVol: 0.85,
      bgmVol: 0.42,
      sfxVol: 0.78
    };
    try {
      if (typeof window === 'undefined' || !window.localStorage) return def;
      const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          return {
            muted: Boolean(p.muted),
            bgmEnabled: p.bgmEnabled !== false,
            masterVol: clamp01(p.masterVol ?? def.masterVol),
            bgmVol: clamp01(p.bgmVol ?? def.bgmVol),
            sfxVol: clamp01(p.sfxVol ?? def.sfxVol)
          };
        }
      }
      if (window.localStorage.getItem(this.storageKey) === '1') {
        def.muted = true;
      }
    } catch {
      // 忽略隱私模式或無 localStorage 例外
    }
    return def;
  }

  _savePrefs() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(this.storageKey, this.muted ? '1' : '0');
        window.localStorage.setItem(
          PREFS_STORAGE_KEY,
          JSON.stringify({
            muted: this.muted,
            bgmEnabled: this.bgmEnabled,
            masterVol: this.masterVol,
            bgmVol: this.bgmVol,
            sfxVol: this.sfxVol
          })
        );
      }
    } catch {
      // 忽略寫入失敗
    }
  }

  _emit() {
    const snap = this.getSettings();
    for (const cb of this._listeners) {
      try { cb(snap); } catch { /* ignore */ }
    }
  }

  onChange(cb) {
    if (typeof cb === 'function') this._listeners.add(cb);
    return () => this._listeners.delete(cb);
  }

  getCurrentBgmMeta() {
    return BGM_TRACKS[this._currentMood] || BGM_TRACKS.command;
  }

  getSettings() {
    const meta = this.getCurrentBgmMeta();
    return {
      muted: this.muted,
      bgmEnabled: this.bgmEnabled,
      masterVol: this.masterVol,
      bgmVol: this.bgmVol,
      sfxVol: this.sfxVol,
      currentMood: this._currentMood,
      currentBgmLabel: meta.label,
      bgmActive: Boolean(this._bgmUnlocked && this.bgmEnabled && !this.muted)
    };
  }

  _applyGains() {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : this.masterVol, this.ctx.currentTime);
    }
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setValueAtTime(this.sfxVol, this.ctx.currentTime);
    }
    const targetBgm = this.muted || !this.bgmEnabled ? 0 : this.masterVol * this.bgmVol;
    const active = this._getActiveAudioEl();
    if (active && !this._fadeTimer) {
      active.volume = clamp01(targetBgm);
    }
    if (!this.bgmEnabled || this.muted) {
      this._deckA?.pause?.();
      this._deckB?.pause?.();
    } else if (this._bgmUnlocked && active && active.paused) {
      active.play?.().catch(() => {});
    }
  }

  isMuted() {
    return this.muted;
  }

  setMuted(val) {
    this.muted = Boolean(val);
    this._savePrefs();
    this._applyGains();
    if (!this.muted && this._bgmUnlocked && this.bgmEnabled) {
      this.setBgmMood(this._currentMood, true);
    }
    this._emit();
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  setMasterVolume(val) {
    this.masterVol = clamp01(val);
    this._savePrefs();
    this._applyGains();
    this._emit();
  }

  setBgmVolume(val) {
    this.bgmVol = clamp01(val);
    this._savePrefs();
    this._applyGains();
    this._emit();
  }

  setSfxVolume(val) {
    this.sfxVol = clamp01(val);
    this._savePrefs();
    this._applyGains();
    this._emit();
  }

  setBgmEnabled(val) {
    this.bgmEnabled = Boolean(val);
    this._savePrefs();
    this._applyGains();
    if (this.bgmEnabled && !this.muted && this._bgmUnlocked) {
      this.setBgmMood(this._currentMood, true);
    }
    this._emit();
  }

  _ensureDecks() {
    if (typeof Audio === 'undefined') return false;
    if (!this._deckA) {
      this._deckA = new Audio();
      this._deckA.loop = true;
      this._deckA.preload = 'auto';
    }
    if (!this._deckB) {
      this._deckB = new Audio();
      this._deckB.loop = true;
      this._deckB.preload = 'auto';
    }
    return true;
  }

  _getActiveAudioEl() {
    if (this._activeDeck === 'A') return this._deckA;
    if (this._activeDeck === 'B') return this._deckB;
    return null;
  }

  setBgmMood(moodId, forceRestart = false) {
    const validMood = BGM_TRACKS[moodId] ? moodId : 'command';
    const moodChanged = validMood !== this._currentMood;
    this._currentMood = validMood;
    if (!this._bgmUnlocked || !this.bgmEnabled || this.muted) {
      this._emit();
      return;
    }
    if (!this._ensureDecks()) {
      this._emit();
      return;
    }
    const track = BGM_TRACKS[validMood];
    const current = this._getActiveAudioEl();
    if (!forceRestart && !moodChanged && current && !current.paused && current.dataset?.mood === validMood) {
      return;
    }

    const incomingKey = this._activeDeck === 'A' ? 'B' : 'A';
    const incoming = incomingKey === 'A' ? this._deckA : this._deckB;
    const outgoing = this._getActiveAudioEl();

    if (this._fadeTimer) {
      clearInterval(this._fadeTimer);
      this._fadeTimer = null;
    }

    incoming.dataset.mood = validMood;
    if (incoming.getAttribute('src') !== track.file) {
      incoming.src = track.file;
      incoming.currentTime = 0;
    }
    const targetVol = clamp01(this.masterVol * this.bgmVol);
    incoming.volume = 0;
    this._activeDeck = incomingKey;

    const p = incoming.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // 忽略自動播放阻擋或缺少音檔
      });
    }

    const startOutVol = outgoing ? outgoing.volume : 0;
    const steps = 28; // ~1.4s @ 50ms
    let step = 0;
    this._fadeTimer = setInterval(() => {
      step++;
      const frac = Math.min(1, step / steps);
      const liveTarget = this.muted || !this.bgmEnabled ? 0 : clamp01(this.masterVol * this.bgmVol);
      incoming.volume = liveTarget * frac;
      if (outgoing && outgoing !== incoming) {
        outgoing.volume = Math.max(0, startOutVol * (1 - frac));
      }
      if (frac >= 1) {
        clearInterval(this._fadeTimer);
        this._fadeTimer = null;
        if (outgoing && outgoing !== incoming) {
          outgoing.pause();
        }
      }
    }, 50);

    this._emit();
  }

  unlock() {
    const Ctor = getAudioContextCtor();
    if (!Ctor) return false;
    try {
      if (!this.ctx) {
        this.ctx = new Ctor();
        this.masterGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this._applyGains();
      this._ensureNoiseBuffer();
      this._preloadSfxBuffers();

      if (!this._bgmUnlocked) {
        this._bgmUnlocked = true;
        if (this.bgmEnabled && !this.muted) {
          this.setBgmMood(this._currentMood, true);
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  _preloadSfxBuffers() {
    if (this._sfxLoadingStarted || !this.ctx || typeof fetch !== 'function') return;
    // 在 file:// 下 fetch 本地音檔可能被瀏覽器阻擋，靜默回退至內建合成
    if (typeof window !== 'undefined' && window.location?.protocol === 'file:') return;
    this._sfxLoadingStarted = true;
    for (const [key, url] of Object.entries(SFX_FILES)) {
      fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((ab) => (ab && this.ctx ? this.ctx.decodeAudioData(ab) : null))
        .then((decoded) => {
          if (decoded) this.sfxBuffers.set(key, decoded);
        })
        .catch(() => {
          // 靜默回退合成器
        });
    }
  }

  _getSfxDestination() {
    return this.sfxGain || this.ctx.destination;
  }

  _playSample(key, gainScale = 0.85, rateJitter = 0.03) {
    const ctx = this._ensureReady();
    if (!ctx) return false;
    const buf = this.sfxBuffers.get(key);
    if (!buf) return false;
    try {
      const src = ctx.createBufferSource();
      const g = ctx.createGain();
      src.buffer = buf;
      const jitter = rateJitter > 0 ? 1 + (Math.random() * 2 - 1) * rateJitter : 1;
      src.playbackRate.setValueAtTime(jitter, ctx.currentTime);
      g.gain.setValueAtTime(gainScale, ctx.currentTime);
      src.connect(g);
      g.connect(this._getSfxDestination());
      src.start(ctx.currentTime);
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
    const length = sampleRate;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x51a7c9e3;
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  // 1. 電報滴滴聲
  playTelegraph() {
    if (this._playSample('telegraph', 0.65, 0.02)) return;
    const ctx = this._ensureReady();
    if (!ctx) return;
    const dst = this._getSfxDestination();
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
      gain.connect(dst);
      osc.start(now + p.t);
      osc.stop(now + p.t + p.d + 0.01);
    }
  }

  // 2. 蓋章咚聲
  playStamp() {
    if (this._playSample('stamp', 0.72, 0.04)) return;
    const ctx = this._ensureReady();
    if (!ctx) return;
    const dst = this._getSfxDestination();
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
    gain.connect(dst);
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
      nGain.connect(dst);
      src.start(now);
      src.stop(now + 0.065);
    }
  }

  // 3. 重砲轟鳴
  playArtillery() {
    if (this._playSample('artillery', 0.85, 0.05)) return;
    const ctx = this._ensureReady();
    if (!ctx) return;
    const dst = this._getSfxDestination();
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
      nGain.connect(dst);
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
    sGain.connect(dst);
    sub.start(now);
    sub.stop(now + 0.48);
  }

  // 4. 炸橋斷援爆破
  playBlast() {
    if (this._playSample('blast', 0.88, 0.05)) return;
    const ctx = this._ensureReady();
    if (!ctx) return;
    const dst = this._getSfxDestination();
    const now = ctx.currentTime;

    const boom = ctx.createOscillator();
    const bGain = ctx.createGain();
    boom.type = 'triangle';
    boom.frequency.setValueAtTime(680, now);
    boom.frequency.exponentialRampToValueAtTime(50, now + 0.36);
    bGain.gain.setValueAtTime(0.0001, now);
    bGain.gain.exponentialRampToValueAtTime(0.2, now + 0.008);
    bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    boom.connect(bGain);
    bGain.connect(dst);
    boom.start(now);
    boom.stop(now + 0.55);

    if (this.noiseBuffer) {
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
      rGain.connect(dst);
      rubble.start(now + 0.02);
      rubble.stop(now + 0.58);
    }
  }

  // 5. 蒸氣汽笛
  playTrainWhistle() {
    if (this._playSample('train', 0.68, 0.025)) return;
    const ctx = this._ensureReady();
    if (!ctx) return;
    const dst = this._getSfxDestination();
    const now = ctx.currentTime;
    const freqs = [587.33, 739.99];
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
      gain.connect(dst);
      osc.start(now);
      osc.stop(now + 0.41);
    }
  }

  // 6. 低頻警示音
  playAlarm() {
    if (this._playSample('alarm', 0.72, 0.015)) return;
    const ctx = this._ensureReady();
    if (!ctx) return;
    const dst = this._getSfxDestination();
    const now = ctx.currentTime;
    for (const offset of [0.0, 0.28]) {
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
      gain.connect(dst);
      osc.start(now + offset);
      osc.stop(now + offset + 0.25);
    }
  }

  // 7. 議會表決通過
  playVotePass() {
    if (this._playSample('vote_pass', 0.75, 0.01)) return;
    const ctx = this._ensureReady();
    if (!ctx) return;
    const dst = this._getSfxDestination();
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
      g.connect(dst);
      osc.start(now + offset);
      osc.stop(now + offset + 0.12);
    }
  }

  // 8. 議會表決否決
  playVoteFail() {
    if (this._playSample('vote_fail', 0.78, 0.01)) return;
    const ctx = this._ensureReady();
    if (!ctx) return;
    const dst = this._getSfxDestination();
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
    hg.connect(dst);
    hammer.start(now);
    hammer.stop(now + 0.22);
  }

  // 9. 步兵行軍踏步（新增）
  playMarch() {
    if (this._playSample('march', 0.65, 0.04)) return;
    this.playStamp();
  }

  // 10. 空運魔導飛艇起降（新增）
  playAirborne() {
    if (this._playSample('airborne', 0.72, 0.03)) return;
    this.playTelegraph();
  }

  // 11. 艦隊齊射重砲（新增）
  playNavalSalvo() {
    if (this._playSample('naval_salvo', 0.85, 0.04)) return;
    this.playArtillery();
  }

  // 12. 城池易手短號角（新增）
  playCapture() {
    if (this._playSample('capture', 0.78, 0.015)) return;
    this.playVotePass();
  }
}
