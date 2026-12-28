// v6.0 劇院自動運鏡導覽（Story Tour）：10 章涵蓋 0–72 月正史關鍵時刻

export const STORY_TOUR_CHAPTERS = [
  {
    id: 'ch01-prewar',
    index: 0,
    badge: '序章 · 戰前',
    phase: 'prewar',
    title: '雙大陸與十六國格局',
    caption: '西陸染柒帝國與艾達旦聯邦隔海相望，東陸兩姑寺共和國獨立在即，十六國脆弱均衡即將傾覆。',
    monthStart: 0,
    monthEnd: 0.5,
    durationSec: 4.5,
    targetSvg: { x: 540, y: 318 },
    camOffset: { x: 0, y: 66, z: 62 },
    orbitDriftRad: 0.08,
    mapMode: 'political',
    popDots: false
  },
  {
    id: 'ch02-yindong',
    index: 1,
    badge: '藍線 · 第 1 年',
    phase: 'blue',
    title: '建國開戰：殷東外圍鐵路阻擊',
    caption: '帝國先頭部隊直逼雙子星工業核心，國民自衛軍以魔導重砲死守鐵路隘口七十二小時。',
    monthStart: 1,
    monthEnd: 5,
    durationSec: 5.5,
    targetSvg: { x: 525, y: 332 },
    camOffset: { x: -4, y: 27, z: 27 },
    orbitDriftRad: 0.1,
    mapMode: 'political',
    popDots: false
  },
  {
    id: 'ch03-rilef',
    index: 2,
    badge: '藍線 · 第 1～2 年',
    phase: 'blue',
    title: '藍線閃擊：黎萊弗黑土糧倉合圍',
    caption: '共和國東線主力切斷平原糧道，合圍奧斯萊文與北部港區；白水界河鐵路橋夜襲首拉防空警報。',
    monthStart: 6,
    monthEnd: 15,
    durationSec: 6.5,
    targetSvg: { x: 610, y: 266 },
    camOffset: { x: 8, y: 29, z: 28 },
    orbitDriftRad: -0.09,
    mapMode: 'political',
    popDots: false
  },
  {
    id: 'ch04-zephyr',
    index: 3,
    badge: '藍線 · 第 2 年',
    phase: 'blue',
    title: '高空破壁：風息天塹與阿爾維亞',
    caption: '首批空運魔導突擊旅自四千公尺高空俯衝，撕開翼族懸崖防線並攻克希洛蒂納北部首都阿爾維亞。',
    monthStart: 16,
    monthEnd: 24,
    durationSec: 6.0,
    targetSvg: { x: 530, y: 382 },
    camOffset: { x: -8, y: 26, z: 26 },
    orbitDriftRad: 0.1,
    mapMode: 'political',
    popDots: false
  },
  {
    id: 'ch05-sofiavia-1',
    index: 4,
    badge: '綠線 · 第 3 年',
    phase: 'green',
    title: '綠線泥潭：第一次索菲維亞圍城',
    caption: '農帕西援物資沿東方高原鐵路湧入，絲族地下坑道與感應絲陷阱讓共和國吞下首次攻堅挫敗。',
    monthStart: 25,
    monthEnd: 32,
    durationSec: 6.5,
    targetSvg: { x: 635, y: 344 },
    camOffset: { x: 10, y: 31, z: 30 },
    orbitDriftRad: -0.09,
    mapMode: 'factions',
    popDots: false
  },
  {
    id: 'ch06-dreva',
    index: 5,
    badge: '綠線 · 第 3～4 年',
    phase: 'green',
    title: '鋼鐵絞肉：德雷瓦破襲與西線崩潰',
    caption: '魔導掘進機夜爆德雷瓦鐵路主橋，帝國四十八萬主力補給斷絕，西線全線撤往沿海卡爾莫。',
    monthStart: 32.5,
    monthEnd: 40,
    durationSec: 6.5,
    targetSvg: { x: 424, y: 424 },
    camOffset: { x: -12, y: 30, z: 29 },
    orbitDriftRad: 0.1,
    mapMode: 'political',
    popDots: false
  },
  {
    id: 'ch07-sofiavia-2',
    index: 6,
    badge: '綠線終章 · 第 4～5 年',
    phase: 'green',
    title: '孤城焦土：第二次索菲維亞終局圍城',
    caption: '東門高原鐵路橋與渡槽轟毀，圍城化為無差別高爆焦土，戰損熱圖映出古都百萬軍民血債。',
    monthStart: 41,
    monthEnd: 49.5,
    durationSec: 6.5,
    targetSvg: { x: 610, y: 342 },
    camOffset: { x: 6, y: 24, z: 23 },
    orbitDriftRad: -0.11,
    mapMode: 'casualty',
    popDots: false
  },
  {
    id: 'ch08-yellow-limit',
    index: 7,
    badge: '黃線 · 第 5 年',
    phase: 'yellow',
    title: '黃線極限：卡爾莫、西俄與塞萬突擊',
    caption: '帝國被逐出東大陸、西俄煤田割讓、塞萬周邊陷落；飛行旅奇襲花加與胡澎後因補給極限撤回黃線。',
    monthStart: 50,
    monthEnd: 57,
    durationSec: 6.5,
    targetSvg: { x: 640, y: 340 },
    camOffset: { x: 2, y: 48, z: 46 },
    orbitDriftRad: 0.08,
    mapMode: 'political',
    popDots: false
  },
  {
    id: 'ch09-imperial-bay',
    index: 8,
    badge: '黃線 · 第 6 年',
    phase: 'yellow',
    title: '海峽葬禮：帝都灣海空遠征全殲',
    caption: '共和國傾全部艦隊跨海遠征，卻在赫蘭德岸防巨砲與水雷伏擊下覆沒，十二萬遠征官兵沉入染柒海峽。',
    monthStart: 61,
    monthEnd: 66,
    durationSec: 6.5,
    targetSvg: { x: 298, y: 478 },
    camOffset: { x: -10, y: 25, z: 26 },
    orbitDriftRad: 0.12,
    mapMode: 'political',
    popDots: false
  },
  {
    id: 'ch10-epilogue',
    index: 9,
    badge: '終局 · 第 6 年末',
    phase: 'yellow',
    title: '餘燼終局：六千萬死難與戰後大陸',
    caption: '《大戰全境停戰協定》落筆。開啟 3D 紫點人口（一點代表十萬人），凝視大陸上永不復燃的餘燼。',
    monthStart: 66,
    monthEnd: 72,
    durationSec: 7.5,
    targetSvg: { x: 540, y: 320 },
    camOffset: { x: 0, y: 68, z: 62 },
    orbitDriftRad: -0.08,
    mapMode: 'casualty',
    popDots: true
  }
];

export class StoryTourController {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.active = false;
    this.paused = false;
    this.chapterIndex = 0;
    this.chapterElapsed = 0;
    this.manualCameraHold = false;
    this.chapters = STORY_TOUR_CHAPTERS;
  }

  get currentChapter() {
    return this.chapters[this.chapterIndex] || this.chapters[0];
  }

  start(startIndex = 0) {
    this.active = true;
    this.paused = false;
    this.manualCameraHold = false;
    this.goToChapter(startIndex, true);
  }

  stop(silent = false) {
    if (!this.active) return;
    this.active = false;
    this.paused = false;
    this.manualCameraHold = false;
    this.chapterElapsed = 0;
    if (!silent) {
      this.callbacks.onStateChange?.(this.getSnapshot());
      this.callbacks.onStop?.();
    }
  }

  togglePause() {
    if (!this.active) return;
    this.paused = !this.paused;
    this.callbacks.onStateChange?.(this.getSnapshot());
  }

  setManualCameraHold(hold) {
    if (!this.active) return;
    const next = Boolean(hold);
    if (this.manualCameraHold === next) return;
    this.manualCameraHold = next;
    this.callbacks.onStateChange?.(this.getSnapshot());
  }

  resumeCamera() {
    if (!this.active) return;
    this.manualCameraHold = false;
    const ch = this.currentChapter;
    this.callbacks.onApplyShot?.(ch, true);
    this.callbacks.onStateChange?.(this.getSnapshot());
  }

  goToChapter(idx, forceShot = true) {
    const clamped = Math.max(0, Math.min(this.chapters.length - 1, idx));
    this.chapterIndex = clamped;
    this.chapterElapsed = 0;
    const ch = this.currentChapter;
    this.callbacks.onMonthTick?.(ch.monthStart);
    if (forceShot && !this.manualCameraHold) {
      this.callbacks.onApplyShot?.(ch, false);
    } else if (forceShot) {
      // 保留鏡頭位置，但仍套用地圖模式與紫點設定
      this.callbacks.onApplyShot?.({ ...ch, keepCamera: true }, false);
    }
    this.callbacks.onStateChange?.(this.getSnapshot());
  }

  stepChapter(delta) {
    if (!this.active) return;
    const next = this.chapterIndex + delta;
    if (next < 0) this.goToChapter(0, true);
    else if (next >= this.chapters.length) this.goToChapter(this.chapters.length - 1, true);
    else this.goToChapter(next, true);
  }

  update(dt) {
    if (!this.active || this.paused) return;
    const ch = this.currentChapter;
    this.chapterElapsed += dt;
    const frac = Math.max(0, Math.min(1, this.chapterElapsed / ch.durationSec));
    const m = ch.monthStart + (ch.monthEnd - ch.monthStart) * frac;
    this.callbacks.onMonthTick?.(m);

    if (this.chapterElapsed >= ch.durationSec) {
      if (this.chapterIndex + 1 < this.chapters.length) {
        this.goToChapter(this.chapterIndex + 1, true);
      } else {
        // 停留在終局最後一幀，讓觀眾自由欣賞
        this.paused = true;
        this.chapterElapsed = ch.durationSec;
        this.callbacks.onMonthTick?.(72);
        this.callbacks.onComplete?.();
        this.callbacks.onStateChange?.(this.getSnapshot());
      }
    } else {
      this.callbacks.onProgressTick?.(frac, m);
    }
  }

  getSnapshot() {
    const ch = this.currentChapter;
    const progress = ch ? Math.max(0, Math.min(1, this.chapterElapsed / ch.durationSec)) : 0;
    return {
      active: this.active,
      paused: this.paused,
      chapterIndex: this.chapterIndex,
      chapterCount: this.chapters.length,
      chapter: ch,
      progress,
      manualCameraHold: this.manualCameraHold
    };
  }
}
