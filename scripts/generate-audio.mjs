// v7.0 離線合成動態 BGM（5 首無縫循環）與分層戰術 SFX（12 種）
// 純 Node.js DSP + @breezystack/lamejs（devDependency）壓縮產出 MP3 至 assets/audio/
// BGM：22050Hz 單聲道 80 kbps MP3；SFX：22050Hz 單聲道 96 kbps MP3
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Mp3Encoder } from '@breezystack/lamejs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const bgmDir = path.join(rootDir, 'assets', 'audio', 'bgm');
const sfxDir = path.join(rootDir, 'assets', 'audio', 'sfx');

const SR = 22050;

function writeMp3(filePath, samples, kbps = 80) {
  const n = samples.length;
  const pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    let s = samples[i];
    if (s > 1) s = 1;
    else if (s < -1) s = -1;
    pcm[i] = Math.round(s * 32767);
  }
  const encoder = new Mp3Encoder(1, SR, kbps);
  const frameSize = 1152;
  const chunks = [];
  for (let i = 0; i < n; i += frameSize) {
    const slice = pcm.subarray(i, Math.min(i + frameSize, n));
    const encoded = encoder.encodeBuffer(slice);
    if (encoded.length > 0) chunks.push(Buffer.from(encoded));
  }
  const flushed = encoder.flush();
  if (flushed.length > 0) chunks.push(Buffer.from(flushed));
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, Buffer.concat(chunks));
}

function makeRng(seed) {
  let x = seed >>> 0;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return (x / 0xffffffff) * 2 - 1;
  };
}

function midiToHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function lowpass(buf, cutoffHz) {
  const rc = 1 / (2 * Math.PI * cutoffHz);
  const dt = 1 / SR;
  const a = dt / (rc + dt);
  let y = 0;
  for (let i = 0; i < buf.length; i++) {
    y += a * (buf[i] - y);
    buf[i] = y;
  }
  return buf;
}

function highpass(buf, cutoffHz) {
  const rc = 1 / (2 * Math.PI * cutoffHz);
  const dt = 1 / SR;
  const a = rc / (rc + dt);
  let y = 0;
  let px = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i];
    y = a * (y + x - px);
    px = x;
    buf[i] = y;
  }
  return buf;
}

function bandpass(buf, centerHz, lowSpread = 0.6, highSpread = 1.6) {
  lowpass(buf, Math.min(SR * 0.45, centerHz * highSpread));
  highpass(buf, Math.max(20, centerHz * lowSpread));
  return buf;
}

// 多抽頭輕量殘響（支援環狀回捲以利 BGM 無縫循環）
function addReverb(buf, wet = 0.24, wrap = false) {
  const taps = [
    [Math.floor(SR * 0.041), 0.34],
    [Math.floor(SR * 0.067), 0.26],
    [Math.floor(SR * 0.113), 0.21],
    [Math.floor(SR * 0.179), 0.15],
    [Math.floor(SR * 0.257), 0.11],
    [Math.floor(SR * 0.349), 0.07]
  ];
  const n = buf.length;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let t = 0; t < taps.length; t++) {
      const d = taps[t][0];
      const g = taps[t][1];
      let j = i - d;
      if (j < 0) {
        if (!wrap) continue;
        j += n;
      }
      r += buf[j] * g;
    }
    out[i] = buf[i] * (1 - wet * 0.45) + r * wet;
  }
  return out;
}

function normalize(buf, peak = 0.86) {
  let max = 1e-6;
  for (let i = 0; i < buf.length; i++) {
    const a = Math.abs(buf[i]);
    if (a > max) max = a;
  }
  const g = peak / max;
  for (let i = 0; i < buf.length; i++) buf[i] *= g;
  return buf;
}

// 循環交叉淡化：從 (n + tail) 緩衝將尾端融回開頭，確保零爆音無縫循環
function seamlessLoop(extended, loopLen) {
  const out = new Float32Array(loopLen);
  const tail = extended.length - loopLen;
  for (let i = 0; i < loopLen; i++) out[i] = extended[i];
  for (let i = 0; i < tail; i++) {
    const fade = 1 - i / tail;
    out[i] = out[i] * (1 - fade * 0.25) + extended[loopLen + i] * fade;
  }
  return out;
}

// 弦樂墊音（多組微失諧泛音 + 慢顫音 + 柔和包絡）
function addStrings(buf, startS, durS, midiNotes, amp = 0.12, attack = 0.45, release = 0.85, bright = 1.0) {
  const i0 = Math.floor(startS * SR);
  const len = Math.floor(durS * SR);
  const detunes = [-0.0045, 0, 0.0048];
  for (const midi of midiNotes) {
    const baseHz = midiToHz(midi);
    for (let k = 0; k < detunes.length; k++) {
      const hz = baseHz * (1 + detunes[k]);
      let phase = (midi * 0.7 + k * 1.9) % (Math.PI * 2);
      const vibFreq = 4.6 + k * 0.35;
      for (let i = 0; i < len; i++) {
        const idx = i0 + i;
        if (idx < 0 || idx >= buf.length) continue;
        const t = i / SR;
        const env = Math.min(1, t / attack) * Math.min(1, Math.max(0, (durS - t) / release));
        const sEnv = env * env * (3 - 2 * env);
        const vib = 1 + Math.sin(t * Math.PI * 2 * vibFreq + k) * 0.0022;
        phase += (Math.PI * 2 * hz * vib) / SR;
        const w =
          Math.sin(phase) * 0.56 +
          Math.sin(phase * 2) * 0.24 * bright +
          Math.sin(phase * 3) * 0.12 * bright +
          Math.sin(phase * 4) * 0.06 * bright;
        buf[idx] += w * sEnv * (amp / Math.sqrt(midiNotes.length)) * 0.42;
      }
    }
  }
}

// 弱音法國號／低音銅管
function addBrass(buf, startS, durS, midi, amp = 0.16) {
  const i0 = Math.floor(startS * SR);
  const len = Math.floor(durS * SR);
  const hz = midiToHz(midi);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const idx = i0 + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const env = Math.min(1, t / 0.16) * Math.min(1, Math.max(0, (durS - t) / 0.28));
    const bright = 0.35 + 0.65 * Math.min(1, t / 0.22);
    phase += (Math.PI * 2 * hz) / SR;
    const w =
      Math.sin(phase) * 0.52 +
      Math.sin(phase * 2) * 0.28 * bright +
      Math.sin(phase * 3) * 0.14 * bright +
      Math.sin(phase * 4) * 0.08 * bright +
      Math.sin(phase * 5) * 0.04 * bright;
    buf[idx] += w * env * amp;
  }
}

// 鋼琴／撥弦動機
function addPiano(buf, startS, durS, midi, amp = 0.18) {
  const i0 = Math.floor(startS * SR);
  const len = Math.floor(durS * SR);
  const hz = midiToHz(midi);
  for (let i = 0; i < len; i++) {
    const idx = i0 + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const env = Math.min(1, t / 0.008) * Math.exp(-t * 2.1);
    const w =
      Math.sin(Math.PI * 2 * hz * t) * 0.65 +
      Math.sin(Math.PI * 2 * hz * 2.002 * t) * 0.24 * Math.exp(-t * 3.5) +
      Math.sin(Math.PI * 2 * hz * 3.005 * t) * 0.11 * Math.exp(-t * 5.2);
    buf[idx] += w * env * amp;
  }
}

// 定音鼓／低頻戰鼓
function addTimpani(buf, startS, midi, amp = 0.24, rng = makeRng(1)) {
  const i0 = Math.floor(startS * SR);
  const len = Math.floor(1.15 * SR);
  const hz = midiToHz(midi);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const idx = i0 + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const pitch = hz * (1 + 0.26 * Math.exp(-t * 16));
    phase += (Math.PI * 2 * pitch) / SR;
    const env = Math.min(1, t / 0.005) * Math.exp(-t * 3.4);
    const hit = rng() * Math.exp(-t * 48) * 0.22;
    buf[idx] += (Math.sin(phase) * 0.85 + Math.sin(phase * 1.52) * 0.15 + hit) * env * amp;
  }
}

// 軍鼓點
function addSnare(buf, startS, amp = 0.08, rng = makeRng(7)) {
  const i0 = Math.floor(startS * SR);
  const len = Math.floor(0.16 * SR);
  for (let i = 0; i < len; i++) {
    const idx = i0 + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    const env = Math.exp(-t * 32);
    const tone = Math.sin(Math.PI * 2 * 195 * t) * Math.exp(-t * 44) * 0.35;
    buf[idx] += (rng() * 0.72 + tone) * env * amp;
  }
}

// ---------- 5 首動態 BGM ----------
function genBgmCommand() {
  // D 小調沉穩指揮室前夕（24 秒循環，68 BPM ≈ 0.882s/beat）
  const beat = 60 / 68;
  const loopLen = Math.floor(24.0 * SR);
  const tail = Math.floor(2.2 * SR);
  const buf = new Float32Array(loopLen + tail);
  const rng = makeRng(101);
  const chords = [
    [38, 50, 53, 57], // Dm
    [34, 46, 50, 53], // Bb
    [31, 43, 50, 55], // Gm
    [33, 45, 49, 52]  // A
  ];
  const barDur = 6.0;
  chords.forEach((ch, idx) => {
    addStrings(buf, idx * barDur, barDur + 1.2, ch, 0.24, 0.85, 1.3, 0.82);
    addTimpani(buf, idx * barDur, ch[0], 0.16, rng);
    addTimpani(buf, idx * barDur + 3.0, ch[0], 0.11, rng);
  });
  const motif = [
    [0.0, 69, 2.2], [2.4, 65, 1.6], [4.2, 64, 1.8],
    [6.0, 62, 2.4], [8.6, 65, 1.6], [10.4, 69, 1.8],
    [12.0, 70, 2.2], [14.4, 69, 1.8], [16.2, 67, 1.8],
    [18.0, 64, 2.0], [20.2, 61, 1.8], [22.0, 62, 2.2]
  ];
  motif.forEach(([t, m, d]) => addPiano(buf, t, d, m, 0.13));
  addBrass(buf, 12.0, 4.8, 46, 0.08);
  addBrass(buf, 18.0, 5.2, 45, 0.09);
  lowpass(buf, 3400);
  const looped = seamlessLoop(addReverb(buf, 0.34, false), loopLen);
  writeMp3(path.join(bgmDir, 'bgm_command.mp3'), normalize(addReverb(looped, 0.12, true), 0.78), 80);
}

function genBgmTension() {
  // C 小調藍線推進（22 秒循環）
  const loopLen = Math.floor(22.0 * SR);
  const tail = Math.floor(2.0 * SR);
  const buf = new Float32Array(loopLen + tail);
  const rng = makeRng(202);
  const chords = [
    [36, 48, 51, 55], // Cm
    [32, 44, 48, 51], // Ab
    [34, 46, 50, 53], // Bb
    [31, 43, 47, 50]  // G
  ];
  const bar = 5.5;
  chords.forEach((ch, idx) => {
    const t0 = idx * bar;
    addStrings(buf, t0, bar + 0.9, ch, 0.24, 0.5, 1.0, 1.0);
    // 推進感八分音符低音
    for (let s = 0; s < 8; s++) {
      addPiano(buf, t0 + s * (bar / 8), 0.55, ch[0] + (s % 4 === 2 ? 7 : 0), s % 2 === 0 ? 0.11 : 0.07);
    }
    addTimpani(buf, t0, ch[0], 0.20, rng);
    addTimpani(buf, t0 + bar * 0.5, ch[0], 0.13, rng);
    for (let s = 0; s < 4; s++) {
      addSnare(buf, t0 + s * (bar / 4) + (bar / 8), s % 2 === 1 ? 0.055 : 0.032, rng);
    }
  });
  const hornLine = [
    [0.5, 55, 2.2], [3.0, 58, 2.0], [5.5, 60, 2.5], [8.5, 58, 2.0],
    [11.0, 56, 2.2], [13.5, 55, 2.2], [16.5, 59, 2.6], [19.5, 60, 2.4]
  ];
  hornLine.forEach(([t, m, d]) => addBrass(buf, t, d, m, 0.11));
  lowpass(buf, 3600);
  const looped = seamlessLoop(addReverb(buf, 0.28, false), loopLen);
  writeMp3(path.join(bgmDir, 'bgm_tension.mp3'), normalize(looped, 0.8), 80);
}

function genBgmCrisis() {
  // F 小調綠／黃線危機（20 秒循環，緊迫不協和與重鼓）
  const loopLen = Math.floor(20.0 * SR);
  const tail = Math.floor(2.0 * SR);
  const buf = new Float32Array(loopLen + tail);
  const rng = makeRng(303);
  const chords = [
    [41, 48, 53, 56], // Fm
    [37, 44, 49, 53], // Db
    [36, 43, 49, 52], // C7b9-like tension
    [41, 47, 53, 56]  // Fm tension
  ];
  const bar = 5.0;
  chords.forEach((ch, idx) => {
    const t0 = idx * bar;
    addStrings(buf, t0, bar + 0.8, ch, 0.26, 0.28, 0.8, 1.15);
    // 急促低鼓脈搏
    for (let s = 0; s < 10; s++) {
      const accent = s === 0 || s === 5 || s === 8;
      addTimpani(buf, t0 + s * 0.5, ch[0] - (s === 9 ? 1 : 0), accent ? 0.22 : 0.09, rng);
      if (s % 2 === 1) addSnare(buf, t0 + s * 0.5, accent ? 0.07 : 0.04, rng);
    }
  });
  const alarmBrass = [
    [0.0, 53, 2.0], [2.4, 56, 2.0], [5.0, 55, 2.0], [7.5, 52, 2.0],
    [10.0, 53, 2.2], [12.5, 54, 1.9], [15.0, 53, 2.4], [17.6, 52, 2.2]
  ];
  alarmBrass.forEach(([t, m, d]) => addBrass(buf, t, d, m, 0.13));
  lowpass(buf, 3400);
  const looped = seamlessLoop(addReverb(buf, 0.26, false), loopLen);
  writeMp3(path.join(bgmDir, 'bgm_crisis.mp3'), normalize(looped, 0.82), 80);
}

function genBgmWargame() {
  // G 小調東大陸戰棋（22 秒循環，節奏感鮮明、耐聽不吵）
  const loopLen = Math.floor(22.0 * SR);
  const tail = Math.floor(2.0 * SR);
  const buf = new Float32Array(loopLen + tail);
  const rng = makeRng(404);
  const chords = [
    [43, 50, 55, 58], // Gm
    [39, 46, 51, 55], // Eb
    [41, 48, 53, 57], // F
    [38, 45, 50, 54]  // D
  ];
  const bar = 5.5;
  chords.forEach((ch, idx) => {
    const t0 = idx * bar;
    addStrings(buf, t0, bar + 0.8, ch, 0.20, 0.35, 0.85, 0.92);
    // 戰術撥弦動機
    const step = bar / 8;
    for (let s = 0; s < 8; s++) {
      const note = ch[s % ch.length] + 12;
      addPiano(buf, t0 + s * step, 0.45, note, s % 2 === 0 ? 0.10 : 0.065);
    }
    addTimpani(buf, t0, ch[0] - 12, 0.19, rng);
    addTimpani(buf, t0 + bar * 0.5, ch[0] - 12, 0.14, rng);
    addSnare(buf, t0 + bar * 0.25, 0.045, rng);
    addSnare(buf, t0 + bar * 0.75, 0.055, rng);
  });
  const theme = [
    [0.0, 62, 1.8], [2.0, 67, 1.6], [3.8, 65, 1.5],
    [5.5, 63, 2.2], [8.2, 62, 1.8],
    [11.0, 60, 1.8], [13.0, 65, 1.8], [15.0, 63, 1.4],
    [16.5, 62, 2.2], [19.2, 57, 2.2]
  ];
  theme.forEach(([t, m, d]) => addBrass(buf, t, d, m, 0.10));
  lowpass(buf, 3600);
  const looped = seamlessLoop(addReverb(buf, 0.30, false), loopLen);
  writeMp3(path.join(bgmDir, 'bgm_wargame.mp3'), normalize(looped, 0.78), 80);
}

function genBgmEnding() {
  // 莊嚴終局輓歌 → 轉 D 大調（24 秒循環）
  const loopLen = Math.floor(24.0 * SR);
  const tail = Math.floor(2.4 * SR);
  const buf = new Float32Array(loopLen + tail);
  const rng = makeRng(505);
  const chords = [
    [38, 45, 50, 53], // Dm
    [34, 46, 50, 53], // Bb
    [36, 48, 52, 55], // C
    [38, 45, 50, 54]  // D (Picardy third)
  ];
  const bar = 6.0;
  chords.forEach((ch, idx) => {
    addStrings(buf, idx * bar, bar + 1.4, ch, 0.28, 1.0, 1.5, 0.9);
    addBrass(buf, idx * bar + 0.5, bar, ch[1], 0.11);
    addTimpani(buf, idx * bar, ch[0], 0.18, rng);
  });
  const elegy = [
    [0.0, 74, 3.0], [3.2, 72, 2.4], [6.0, 70, 3.0], [9.2, 69, 2.4],
    [12.0, 67, 2.6], [15.0, 72, 2.6], [18.0, 74, 5.2]
  ];
  elegy.forEach(([t, m, d]) => addPiano(buf, t, d, m, 0.15));
  lowpass(buf, 3500);
  const looped = seamlessLoop(addReverb(buf, 0.40, false), loopLen);
  writeMp3(path.join(bgmDir, 'bgm_ending.mp3'), normalize(looped, 0.80), 80);
}

// ---------- 12 種分層戰術 SFX ----------
function makeBuf(sec) {
  return new Float32Array(Math.floor(sec * SR));
}

function genSfx() {
  // 1. telegraph.wav
  {
    const buf = makeBuf(0.46);
    const rng = makeRng(11);
    const pips = [[0.0, 0.055, 880], [0.095, 0.055, 920], [0.19, 0.055, 880], [0.29, 0.085, 920]];
    for (const [st, d, f] of pips) {
      const i0 = Math.floor(st * SR);
      const len = Math.floor(d * SR);
      for (let i = 0; i < len; i++) {
        const t = i / SR;
        const env = Math.min(1, t / 0.004) * Math.min(1, (d - t) / 0.008);
        buf[i0 + i] += (Math.sin(Math.PI * 2 * f * t) * 0.72 + rng() * 0.08 * Math.exp(-t * 90)) * env;
      }
    }
    writeMp3(path.join(sfxDir, 'telegraph.mp3'), normalize(addReverb(buf, 0.12), 0.72), 96);
  }
  // 2. stamp.wav
  {
    const buf = makeBuf(0.28);
    const rng = makeRng(12);
    const nBuf = makeBuf(0.28);
    for (let i = 0; i < buf.length; i++) {
      const t = i / SR;
      const thump = Math.sin(Math.PI * 2 * (145 * Math.exp(-t * 14) + 46) * t) * Math.exp(-t * 20);
      nBuf[i] = rng() * Math.exp(-t * 42);
      buf[i] = thump * 0.85;
    }
    lowpass(nBuf, 900);
    for (let i = 0; i < buf.length; i++) buf[i] += nBuf[i] * 0.45;
    writeMp3(path.join(sfxDir, 'stamp.mp3'), normalize(buf, 0.84), 96);
  }
  // 3. artillery.wav
  {
    const buf = makeBuf(0.95);
    const rng = makeRng(13);
    const rumble = makeBuf(0.95);
    const crack = makeBuf(0.95);
    for (let i = 0; i < buf.length; i++) {
      const t = i / SR;
      rumble[i] = rng() * Math.min(1, t / 0.015) * Math.exp(-t * 4.2);
      crack[i] = rng() * Math.exp(-t * 28);
      const sub = Math.sin(Math.PI * 2 * (98 * Math.exp(-t * 9) + 30) * t) * Math.exp(-t * 5.5);
      buf[i] = sub * 0.75;
    }
    lowpass(rumble, 340);
    bandpass(crack, 1200, 0.5, 1.8);
    for (let i = 0; i < buf.length; i++) buf[i] += rumble[i] * 1.1 + crack[i] * 0.48;
    writeMp3(path.join(sfxDir, 'artillery.mp3'), normalize(addReverb(buf, 0.28), 0.90), 96);
  }
  // 4. blast.wav
  {
    const buf = makeBuf(1.05);
    const rng = makeRng(14);
    const debris = makeBuf(1.05);
    const hi = makeBuf(1.05);
    for (let i = 0; i < buf.length; i++) {
      const t = i / SR;
      hi[i] = rng() * Math.exp(-t * 26);
      debris[i] = rng() * Math.min(1, Math.max(0, (t - 0.02) / 0.04)) * Math.exp(-t * 3.8);
      const sub = Math.sin(Math.PI * 2 * (180 * Math.exp(-t * 11) + 36) * t) * Math.exp(-t * 4.8);
      buf[i] = sub * 0.8;
    }
    highpass(hi, 1400);
    bandpass(debris, 420, 0.45, 1.9);
    for (let i = 0; i < buf.length; i++) buf[i] += hi[i] * 0.65 + debris[i] * 1.0;
    writeMp3(path.join(sfxDir, 'blast.mp3'), normalize(addReverb(buf, 0.30), 0.92), 96);
  }
  // 5. train.wav (蒸汽汽笛 + 鐵軌節奏)
  {
    const buf = makeBuf(0.95);
    const rng = makeRng(15);
    const steam = makeBuf(0.95);
    for (let i = 0; i < buf.length; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 0.07) * Math.min(1, Math.max(0, (0.72 - t) / 0.16));
      const f1 = 587.33 * (t < 0.07 ? 0.97 + 0.03 * (t / 0.07) : 1);
      const f2 = 739.99 * (t < 0.07 ? 0.97 + 0.03 * (t / 0.07) : 1);
      buf[i] = (Math.sin(Math.PI * 2 * f1 * t) * 0.45 + Math.sin(Math.PI * 2 * f2 * t) * 0.35 + Math.sin(Math.PI * 2 * f1 * 2 * t) * 0.12) * Math.max(0, env);
      steam[i] = rng() * Math.max(0, env) * 0.5;
    }
    bandpass(steam, 1650, 0.7, 1.5);
    for (let i = 0; i < buf.length; i++) buf[i] += steam[i] * 0.35;
    addSnare(buf, 0.08, 0.10, rng);
    addSnare(buf, 0.22, 0.08, rng);
    writeMp3(path.join(sfxDir, 'train.mp3'), normalize(addReverb(buf, 0.22), 0.78), 96);
  }
  // 6. alarm.wav
  {
    const buf = makeBuf(0.78);
    for (const off of [0.0, 0.32]) {
      const i0 = Math.floor(off * SR);
      const len = Math.floor(0.28 * SR);
      for (let i = 0; i < len; i++) {
        const t = i / SR;
        const env = Math.min(1, t / 0.03) * Math.min(1, (0.28 - t) / 0.05);
        const f = 228 - 40 * (t / 0.28);
        buf[i0 + i] += (Math.sin(Math.PI * 2 * f * t) * 0.7 + Math.sin(Math.PI * 2 * f * 2 * t) * 0.22) * env;
      }
    }
    lowpass(buf, 680);
    writeMp3(path.join(sfxDir, 'alarm.mp3'), normalize(addReverb(buf, 0.18), 0.80), 96);
  }
  // 7. vote_pass.wav
  {
    const buf = makeBuf(1.1);
    const rng = makeRng(17);
    addTimpani(buf, 0.0, 43, 0.24, rng);
    addTimpani(buf, 0.15, 43, 0.20, rng);
    addBrass(buf, 0.26, 0.78, 55, 0.16);
    addBrass(buf, 0.26, 0.78, 59, 0.14);
    addBrass(buf, 0.26, 0.78, 62, 0.14);
    writeMp3(path.join(sfxDir, 'vote_pass.mp3'), normalize(addReverb(buf, 0.28), 0.84), 96);
  }
  // 8. vote_fail.wav
  {
    const buf = makeBuf(1.05);
    const rng = makeRng(18);
    addTimpani(buf, 0.0, 38, 0.28, rng);
    addBrass(buf, 0.14, 0.82, 50, 0.16);
    addBrass(buf, 0.16, 0.82, 49, 0.16);
    addBrass(buf, 0.18, 0.82, 44, 0.14);
    lowpass(buf, 900);
    writeMp3(path.join(sfxDir, 'vote_fail.mp3'), normalize(addReverb(buf, 0.26), 0.84), 96);
  }
  // 9. march.wav (整齊步兵行軍踏步)
  {
    const buf = makeBuf(0.62);
    const rng = makeRng(19);
    for (const [st, g] of [[0.0, 0.26], [0.16, 0.19], [0.31, 0.25], [0.46, 0.17]]) {
      const i0 = Math.floor(st * SR);
      const len = Math.floor(0.11 * SR);
      const tmp = makeBuf(0.11);
      for (let i = 0; i < len; i++) {
        const t = i / SR;
        tmp[i] = (Math.sin(Math.PI * 2 * (105 - t * 280) * t) * 0.65 + rng() * 0.55) * Math.exp(-t * 36);
      }
      lowpass(tmp, 720);
      for (let i = 0; i < len && i0 + i < buf.length; i++) buf[i0 + i] += tmp[i] * g * 3;
    }
    writeMp3(path.join(sfxDir, 'march.mp3'), normalize(buf, 0.78), 96);
  }
  // 10. airborne.wav (飛艇螺旋槳呼嘯 + 魔晶升壓)
  {
    const buf = makeBuf(0.92);
    const rng = makeRng(20);
    const wind = makeBuf(0.92);
    for (let i = 0; i < buf.length; i++) {
      const t = i / SR;
      const env = Math.sin(Math.min(1, t / 0.92) * Math.PI);
      const mod = 0.55 + 0.45 * Math.sin(Math.PI * 2 * 13.5 * t);
      wind[i] = rng() * env * mod;
      const chime = Math.sin(Math.PI * 2 * (380 + t * 240) * t) * Math.exp(-Math.pow((t - 0.35) / 0.24, 2)) * 0.18;
      buf[i] = chime;
    }
    bandpass(wind, 520, 0.45, 2.2);
    for (let i = 0; i < buf.length; i++) buf[i] += wind[i] * 0.85;
    writeMp3(path.join(sfxDir, 'airborne.mp3'), normalize(addReverb(buf, 0.25), 0.80), 96);
  }
  // 11. naval_salvo.wav (艦隊齊射重低砲 + 海水轟鳴)
  {
    const buf = makeBuf(1.15);
    const rng = makeRng(21);
    for (const [st, g] of [[0.0, 1.0], [0.14, 0.75], [0.27, 0.6]]) {
      const i0 = Math.floor(st * SR);
      const len = Math.floor(0.75 * SR);
      const nTmp = makeBuf(0.75);
      for (let i = 0; i < len && i0 + i < buf.length; i++) {
        const t = i / SR;
        nTmp[i] = rng() * Math.exp(-t * 4.8);
        buf[i0 + i] += Math.sin(Math.PI * 2 * (76 * Math.exp(-t * 7) + 26) * t) * Math.exp(-t * 4.5) * g * 0.7;
      }
      lowpass(nTmp, 300);
      for (let i = 0; i < len && i0 + i < buf.length; i++) buf[i0 + i] += nTmp[i] * g;
    }
    writeMp3(path.join(sfxDir, 'naval_salvo.mp3'), normalize(addReverb(buf, 0.32), 0.90), 96);
  }
  // 12. capture.wav (城池易手短號角)
  {
    const buf = makeBuf(0.88);
    const rng = makeRng(22);
    addTimpani(buf, 0.0, 43, 0.20, rng);
    addBrass(buf, 0.02, 0.28, 55, 0.16);
    addBrass(buf, 0.22, 0.56, 62, 0.18);
    addBrass(buf, 0.22, 0.56, 67, 0.13);
    writeMp3(path.join(sfxDir, 'capture.mp3'), normalize(addReverb(buf, 0.30), 0.82), 96);
  }
}

console.log('[audio] 開始離線合成 5 首動態 BGM + 12 種分層音效...');
genBgmCommand();
genBgmTension();
genBgmCrisis();
genBgmWargame();
genBgmEnding();
genSfx();

const totalBytes = [...fs.readdirSync(bgmDir).filter((f) => f.endsWith('.mp3')).map((f) => fs.statSync(path.join(bgmDir, f)).size),
  ...fs.readdirSync(sfxDir).filter((f) => f.endsWith('.mp3')).map((f) => fs.statSync(path.join(sfxDir, f)).size)].reduce((a, b) => a + b, 0);
console.log(`[audio] 完成！共產出 5 首 BGM 與 12 種 SFX（MP3），總大小 ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
