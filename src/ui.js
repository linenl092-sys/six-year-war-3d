// 指揮室 HUD、懸停提示、右側情報面板與時間軸 UI 控制器（v1.1）
import {
  COUNTRIES_GEO,
  CITY_OWNERSHIP_EVENTS,
  YEAR_SNAP_MONTH,
  PHASE_META,
  FACTION_META,
  ETHNIC_GROUPS,
  DEMON_ZONES,
  ARROW_KIND_LABELS,
  NATION_BY_ID,
  CASUALTY_BY_ID,
  NATION_DENSITY,
  PARSED_BATTLES,
  KM_PER_SVG_UNIT,
  formatMonthLabel,
  getCityOwnerAtMonth,
  getPlateStatusAtMonth,
  getCumulativeCasualtyRatio,
  getMonthEntry,
  getSnapshotStats,
  getNationFactionAtMonth,
  getNationEthnicGroup,
  getNationEffectiveLossPct,
  getResourceStatusAtMonth,
  getMinorBattleStateAtMonth,
  isDisruptionActiveAtMonth,
  getActiveDisruptionsForSegment,
  estimateTravelTimes
} from './state.js';
import { getNationFlagMeta, renderFlagHtml } from './nationFlags.js';
import { getPopDotCountsAtMonth } from './popDots.js';
import { MODE_GUIDES, markGuideSeen } from './guideData.js';
import { LabelLayoutSolver } from './labelLayout.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtNum(n) {
  if (!Number.isFinite(n)) return '—';
  if (n >= 10000) {
    return `${(n / 10000).toLocaleString('zh-TW', { maximumFractionDigits: 1 })} 萬`;
  }
  return Math.round(n).toLocaleString('zh-TW');
}

function fmtFull(n) {
  if (!Number.isFinite(n)) return '—';
  return Math.round(n).toLocaleString('zh-TW');
}

// 戰役傷亡欄位中文對照（含國家 ID 與集合角色）
const CASUALTY_KEY_LABELS = {
  republic: '兩姑寺共和國',
  lianggusi: '兩姑寺共和國',
  empire: '染柒帝國',
  hilotina: '希洛蒂納',
  vitifania: '維提方亞',
  rilef: '黎萊弗',
  federation: '艾達旦聯邦',
  nongpa: '農帕',
  nanbanshi: '南班時',
  ansas: '安薩思',
  ulikedi: '烏利克地',
  shangwangtuo: '尚旺脫',
  huajia: '花加',
  hupeng: '胡澎',
  russ: '俄尼西亞',
  gesh: '格什',
  ranan: '然安',
  allies: '東方聯軍',
  defenders: '守軍／聯軍',
  attackers: '進攻方',
  civilians: '平民',
  military: '軍人',
  total: '合計'
};

function formatCasualtyKey(key) {
  return CASUALTY_KEY_LABELS[key] || COUNTRIES_GEO[key]?.name || key;
}

function getBattleStateLabel(state) {
  if (state === 'active') return '當月活躍戰役';
  if (state === 'past') return '已結束戰役';
  if (state === 'future') return '尚未爆發';
  return '戰役檔案';
}

function getBattleStateAtMonth(battle, month) {
  if (month >= battle.startMonth && month <= battle.endMonth) return 'active';
  if (month > battle.endMonth) return 'past';
  return 'future';
}

const SNAP_DEFS = [
  { year: 0, label: '戰前' },
  { year: 1, label: 'Y1' },
  { year: 2, label: 'Y2 藍線' },
  { year: 3, label: 'Y3' },
  { year: 4, label: 'Y4 綠線' },
  { year: 5, label: 'Y5 黃線' },
  { year: 6, label: 'Y6 終局' }
];

export class WarUI {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.currentMonth = 0;
    this.mapMode = 'political';
    this.barMode = 'population';
    this.labelEls = new Map();
    this.labelTransforms = new Map();
    this.troopEls = new Map();
    this._troopSeen = new Set();
    this.labelLayout = new LabelLayoutSolver();
    this.lastResolvedTroops = [];
    this.lastResolvedLabels = [];
    this.leaderPool = [];
    this.leaderSvg = null;
    this.activeDrawer = null;
    this.guideOpen = false;
    this._lastPopAlive = -1;
    this._lastPopDead = -1;

    this.el = {
      hudBrand: document.getElementById('hud-brand'),
      hudControls: document.getElementById('hud-controls'),
      viewButtons: document.querySelector('#hud-controls .view-buttons'),
      brandMiniDead: document.getElementById('brand-mini-dead'),
      btnBrandExpand: document.getElementById('btn-brand-expand'),
      btnLayersClose: document.getElementById('btn-layers-close'),
      mobileBackdrop: document.getElementById('mobile-sheet-backdrop'),
      labelsLayer: document.getElementById('labels-layer'),
      troopsLayer: document.getElementById('troops-layer'),
      phaseDot: document.getElementById('phase-dot'),
      phaseBadge: document.getElementById('phase-badge'),
      monthBadge: document.getElementById('month-badge'),
      kpiDead: document.getElementById('kpi-dead'),
      kpiOccupied: document.getElementById('kpi-occupied'),
      kpiBattles: document.getElementById('kpi-battles'),
      mapModeLegend: document.getElementById('map-mode-legend'),
      btnMeasure: document.getElementById('btn-measure'),
      btnReset: document.getElementById('btn-reset-view'),
      btnTopDown: document.getElementById('btn-topdown-view'),
      btnToggleLayers: document.getElementById('btn-toggle-layers'),
      layersPanel: document.getElementById('layers-panel'),
      barModeWrap: document.getElementById('bar-mode-wrap'),
      barLegend: document.getElementById('bar-legend'),
      popDotsWrap: document.getElementById('popdots-wrap'),
      popDotsStatus: document.getElementById('popdots-status'),
      chkPopDotsEmbers: document.getElementById('chk-popdots-embers'),
      measureHud: document.getElementById('measure-hud'),
      measureScale: document.getElementById('measure-scale'),
      measureBody: document.getElementById('measure-body'),
      btnMeasureUndo: document.getElementById('btn-measure-undo'),
      btnMeasureClear: document.getElementById('btn-measure-clear'),
      btnMeasureExit: document.getElementById('btn-measure-exit'),
      drawer: document.getElementById('intel-drawer'),
      drawerKind: document.getElementById('drawer-kind'),
      drawerTitle: document.getElementById('drawer-title'),
      drawerSubtitle: document.getElementById('drawer-subtitle'),
      drawerBody: document.getElementById('drawer-body'),
      drawerClose: document.getElementById('drawer-close'),
      timelineDock: document.getElementById('timeline-dock'),
      btnPrev: document.getElementById('btn-prev'),
      btnPlay: document.getElementById('btn-play'),
      btnNext: document.getElementById('btn-next'),
      btnSpeed: document.getElementById('btn-speed'),
      monthSlider: document.getElementById('month-slider'),
      battleTicks: document.getElementById('battle-ticks'),
      yearSnaps: document.getElementById('year-snaps'),
      briefingBar: document.getElementById('briefing-bar'),
      briefingTag: document.getElementById('briefing-tag'),
      briefingTitle: document.getElementById('briefing-title'),
      briefingSummary: document.getElementById('briefing-summary'),
      tooltip: document.getElementById('hover-tooltip')
    };

    this.buildBattleTicks();
    this.buildYearSnaps();
    this.bindControls();
    this.initGuideUi();
    this.initDockObserver();
    this.updateBarLegend('population');
    this.renderMapModeLegend();
    if (this.el.measureScale) {
      this.el.measureScale.textContent = `1 單位 ≈ ${KM_PER_SVG_UNIT.toFixed(2)} km`;
    }
    if (window.innerWidth <= 900) {
      this.setLayersPanelVisible(false);
    }
    this.updateMonth(0);
  }

  initDockObserver() {
    this.syncDockMetrics();
    window.addEventListener('resize', () => {
      this.syncDockMetrics();
      this.syncMobileBackdrop();
    });
    if (typeof ResizeObserver !== 'undefined') {
      this.dockObserver = new ResizeObserver(() => this.syncDockMetrics());
      if (this.el.timelineDock) this.dockObserver.observe(this.el.timelineDock);
      if (this.el.hudBrand) this.dockObserver.observe(this.el.hudBrand);
      if (this.el.viewButtons) this.dockObserver.observe(this.el.viewButtons);
    }
  }

  syncDockMetrics() {
    if (this.el.timelineDock) {
      const h = this.el.timelineDock.getBoundingClientRect().height;
      if (h > 0) {
        document.documentElement.style.setProperty('--dock-h', `${Math.ceil(h)}px`);
      }
    }
    if (this.el.hudBrand) {
      const bh = this.el.hudBrand.getBoundingClientRect().height;
      if (bh > 0) {
        document.documentElement.style.setProperty('--brand-h', `${Math.ceil(bh)}px`);
      }
    }
    if (this.el.viewButtons) {
      const ch = this.el.viewButtons.getBoundingClientRect().height;
      if (ch > 0) {
        document.documentElement.style.setProperty('--controls-h', `${Math.ceil(ch)}px`);
      }
    }
  }

  syncMobileBackdrop() {
    if (!this.el.mobileBackdrop) return;
    const isMobile = window.innerWidth <= 900;
    const layersOpen = this.el.layersPanel && !this.el.layersPanel.classList.contains('hidden');
    const drawerOpen = this.el.drawer && this.el.drawer.classList.contains('open');
    this.el.mobileBackdrop.classList.toggle('hidden', !(isMobile && (layersOpen || drawerOpen)));
  }

  setLayersPanelVisible(visible) {
    this.el.layersPanel.classList.toggle('hidden', !visible);
    this.el.btnToggleLayers.classList.toggle('active', visible);
    document.body.classList.toggle('mobile-layers-open', Boolean(visible));
    this.syncMobileBackdrop();
  }

  buildBattleTicks() {
    const frag = document.createDocumentFragment();
    for (const b of PARSED_BATTLES) {
      const tick = document.createElement('span');
      tick.className = 'battle-tick';
      tick.style.left = `${(b.startMonth / 72) * 100}%`;
      tick.style.background = PHASE_META[b.phase]?.color || '#f8fafc';
      tick.title = `${b.name}（${b.timeframe}）`;
      frag.appendChild(tick);
    }
    this.el.battleTicks.appendChild(frag);
  }

  buildYearSnaps() {
    const frag = document.createDocumentFragment();
    this.snapBtns = [];
    for (const def of SNAP_DEFS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'snap-btn';
      btn.dataset.month = String(YEAR_SNAP_MONTH[def.year]);
      btn.textContent = def.label;
      btn.addEventListener('click', () => {
        this.handlers.onMonthChange?.(YEAR_SNAP_MONTH[def.year], true);
      });
      frag.appendChild(btn);
      this.snapBtns.push(btn);
    }
    this.el.yearSnaps.appendChild(frag);
  }

  bindControls() {
    this.el.btnMeasure?.addEventListener('click', () => this.handlers.onToggleMeasure?.());
    this.el.btnMeasureUndo?.addEventListener('click', () => this.handlers.onMeasureUndo?.());
    this.el.btnMeasureClear?.addEventListener('click', () => this.handlers.onMeasureClear?.());
    this.el.btnMeasureExit?.addEventListener('click', () => this.handlers.onMeasureExit?.());
    this.el.btnReset.addEventListener('click', () => this.handlers.onResetView?.());
    this.el.btnTopDown.addEventListener('click', () => this.handlers.onTopDownView?.());

    this.el.btnToggleLayers.addEventListener('click', () => {
      const willShow = this.el.layersPanel.classList.contains('hidden');
      this.setLayersPanelVisible(willShow);
      // 展開圖層面板時收合情報抽屜，避免兩塊半透明面板重疊透字
      if (willShow && this.el.drawer.classList.contains('open')) {
        this.closeDrawer();
        this.handlers.onDrawerClose?.();
      }
    });
    this.el.btnToggleLayers.classList.add('active');

    this.el.btnLayersClose?.addEventListener('click', () => {
      this.setLayersPanelVisible(false);
    });

    this.el.mobileBackdrop?.addEventListener('click', () => {
      this.setLayersPanelVisible(false);
      if (this.el.drawer.classList.contains('open')) {
        this.closeDrawer();
        this.handlers.onDrawerClose?.();
      }
    });

    const toggleBrandExpand = () => {
      if (!this.el.hudBrand || window.innerWidth > 900) return;
      const expanded = this.el.hudBrand.classList.toggle('brand-expanded');
      if (this.el.btnBrandExpand) {
        this.el.btnBrandExpand.setAttribute('aria-expanded', expanded ? 'true' : 'false');
        this.el.btnBrandExpand.textContent = expanded ? '▴' : '▾';
      }
      this.syncDockMetrics();
    };
    this.el.btnBrandExpand?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleBrandExpand();
    });
    this.el.hudBrand?.querySelector('.brand-top')?.addEventListener('click', (e) => {
      if (e.target.closest('button,a')) return;
      toggleBrandExpand();
    });

    const layerMap = {
      'chk-territories': 'territories',
      'chk-terrain': 'terrain',
      'chk-rivers': 'rivers',
      'chk-water': 'water',
      'chk-railways': 'railways',
      'chk-arrows': 'arrows',
      'chk-cities': 'cities',
      'chk-battles': 'battles',
      'chk-resources': 'resources',
      'chk-minor-battles': 'minorBattles',
      'chk-labels': 'labels',
      'chk-troops': 'troops',
      'chk-bars': 'bars',
      'chk-popdots': 'popDots'
    };

    for (const [elId, key] of Object.entries(layerMap)) {
      const chk = document.getElementById(elId);
      chk.addEventListener('change', () => {
        if (key === 'bars') {
          this.el.barModeWrap.classList.toggle('hidden', !chk.checked);
        } else if (key === 'popDots') {
          this.el.popDotsWrap?.classList.toggle('hidden', !chk.checked);
          if (chk.checked) this.updatePopDotsStatus(this.currentMonth);
        }
        this.handlers.onLayerToggle?.(key, chk.checked);
      });
    }

    this.el.chkPopDotsEmbers?.addEventListener('change', () => {
      this.handlers.onPopEmbersToggle?.(this.el.chkPopDotsEmbers.checked);
    });

    this.modeBtns = Array.from(document.querySelectorAll('.mode-btn'));
    this.modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mapmode;
        this.setMapMode(mode);
        this.handlers.onMapModeChange?.(mode);
      });
    });

    document.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.barmode;
        this.barMode = mode;
        document.querySelectorAll('.seg-btn').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        this.updateBarLegend(mode);
        this.handlers.onBarModeChange?.(mode);
      });
    });

    this.el.btnPlay.addEventListener('click', () => this.handlers.onTogglePlay?.());
    this.el.btnPrev.addEventListener('click', () => this.handlers.onStepMonth?.(-1));
    this.el.btnNext.addEventListener('click', () => this.handlers.onStepMonth?.(1));
    this.el.btnSpeed.addEventListener('click', () => this.handlers.onCycleSpeed?.());

    this.el.monthSlider.addEventListener('input', () => {
      const v = parseInt(this.el.monthSlider.value, 10);
      this.handlers.onMonthChange?.(v, true);
    });

    this.el.briefingBar.addEventListener('click', () => {
      this.handlers.onNavigateSelection?.(null);
      this.openMonthDrawer(this.currentMonth);
    });

    this.el.drawerClose.addEventListener('click', () => {
      this.closeDrawer();
      this.handlers.onDrawerClose?.();
    });
  }

  setMeasureMode(active) {
    this.el.btnMeasure?.classList.toggle('active', Boolean(active));
    this.el.measureHud?.classList.toggle('hidden', !active);
    document.body.classList.toggle('measure-mode-active', Boolean(active));
  }

  updateMeasureHUD(state) {
    if (!state || !this.el.measureBody) return;
    if (!state.active) {
      this.el.measureHud?.classList.add('hidden');
      return;
    }
    this.el.measureHud?.classList.remove('hidden');

    const pts = state.points || [];
    if (pts.length === 0) {
      const hoverLine = state.hoverPt
        ? `<div class="measure-preview">游標位置：${esc(state.hoverPt.label)}${state.hoverPt.snapped ? '（已吸附）' : ''}</div>`
        : '';
      this.el.measureBody.innerHTML =
        `<div class="muted">點擊地圖設定起點；靠近城市／資源自動吸附。支援多段折線量測，右鍵短按或按 Esc 清除／退出。</div>${hoverLine}`;
      return;
    }

    const pathText = pts.map((p) => esc(p.label)).join(' → ');
    const lastSeg = state.lastSegment;
    const displayKm = state.totalKm > 0 ? state.totalKm : state.previewKm;
    const eta = estimateTravelTimes(displayKm);
    const previewHint = state.hoverPt && pts.length > 0
      ? `<div class="measure-preview">預覽延伸：至 ${esc(state.hoverPt.label)}${state.hoverPt.snapped ? '（吸附）' : ''} ＋${Math.round(state.previewKm).toLocaleString('zh-TW')} km（${esc(state.previewBearing?.dir || '')} ${state.previewBearing?.deg ?? 0}°）</div>`
      : '';

    const lastSegText = lastSeg
      ? `${Math.round(lastSeg.km).toLocaleString('zh-TW')} km · ${esc(lastSeg.dir)} ${lastSeg.deg}°`
      : (state.previewBearing ? `${esc(state.previewBearing.dir)} ${state.previewBearing.deg}°` : '待點終點');

    const warnHtml = eta.exceedsAirRange
      ? `<div class="measure-warn">⚠ 空運距離逾 600 km：超單程航程，需中途油站</div>`
      : '';

    this.el.measureBody.innerHTML = `
      <div class="measure-path">${pathText}</div>
      <div class="measure-kpi-row">
        <div class="measure-kpi">
          <div class="lb">${state.totalKm > 0 ? '累計總距離' : '即時預覽距離'}</div>
          <div class="vl">${Math.round(displayKm).toLocaleString('zh-TW')} km</div>
        </div>
        <div class="measure-kpi">
          <div class="lb">${lastSeg ? '最新段／方位角' : '方位角'}</div>
          <div class="vl" style="font-size:11.5px;line-height:1.65">${lastSegText}</div>
        </div>
      </div>
      ${previewHint}
      <div class="measure-eta-grid">
        <span class="eta-lb">步兵師強行軍（25 km/日）</span><span class="eta-vl">${esc(eta.infantry)}</span>
        <span class="eta-lb">機械化／裝甲（120 km/日）</span><span class="eta-vl">${esc(eta.mechanized)}</span>
        <span class="eta-lb">軍用蒸汽裝甲列車（45 km/時）</span><span class="eta-vl">${esc(eta.train)}</span>
        <span class="eta-lb">「信天翁四型」空運（150 km/時）</span><span class="eta-vl">${esc(eta.air)}</span>
        <span class="eta-lb">遠洋鐵甲艦隊（18 節 ≈ 33 km/時）</span><span class="eta-vl">${esc(eta.fleet)}</span>
        ${warnHtml}
      </div>
    `;
  }

  setMapMode(mode) {
    if (!mode) return;
    this.mapMode = mode;
    if (this.modeBtns) {
      for (const btn of this.modeBtns) {
        const active = btn.dataset.mapmode === mode;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      }
    }
    this.renderMapModeLegend();
  }

  renderMapModeLegend() {
    const el = this.el.mapModeLegend;
    if (!el) return;

    if (this.mapMode === 'political') {
      el.classList.add('hidden');
      el.innerHTML = '';
      return;
    }

    el.classList.remove('hidden');

    if (this.mapMode === 'factions') {
      const fed = getNationFactionAtMonth('federation', this.currentMonth);
      const fedShort = this.currentMonth >= 1 && this.currentMonth < 7
        ? '聯邦（北洋交戰）'
        : '聯邦（武裝中立）';
      el.innerHTML =
        `<span class="mml-item"><i class="mml-dot" style="background:${FACTION_META.republic.color}"></i>兩姑寺</span>` +
        `<span class="mml-item"><i class="mml-dot" style="background:${FACTION_META.empire.color}"></i>染柒帝國</span>` +
        `<span class="mml-item"><i class="mml-dot" style="background:${FACTION_META.coalition.color}"></i>東方邦聯</span>` +
        `<span class="mml-item"><i class="mml-dot" style="background:${FACTION_META.nongpa.color}"></i>農帕支柱</span>` +
        `<span class="mml-item"><i class="mml-dot" style="background:${fed.color}"></i>${esc(fedShort)}</span>` +
        `<span class="mml-sep"></span>` +
        `<span class="mml-item"><i class="mml-hatch"></i>佔領區</span>`;
      return;
    }

    if (this.mapMode === 'ethnic') {
      const items = Object.values(ETHNIC_GROUPS)
        .map((g) => `<span class="mml-item"><i class="mml-dot" style="background:${g.color}"></i>${esc(g.short)}</span>`)
        .join('');
      el.innerHTML = `${items}<span class="mml-sep"></span><span class="mml-item"><i class="mml-dash"></i>魔族聚居區(${DEMON_ZONES.length})</span>`;
      return;
    }

    // casualty
    const note = this.currentMonth === 0 ? '六年終局預覽' : `當月累計（${formatMonthLabel(this.currentMonth)}）`;
    el.innerHTML =
      `<span class="mml-note">人口損失率 0%</span>` +
      `<span class="mml-heat-bar" aria-hidden="true"></span>` +
      `<span class="mml-note">55%+</span>` +
      `<span class="mml-sep"></span>` +
      `<span class="mml-note">${esc(note)}</span>`;
  }

  updateBarLegend(mode) {
    if (mode === 'population') {
      this.el.barLegend.innerHTML = '各國戰前人口（線性高度對比：染柒帝國 6,000 萬 vs 胡澎 30 萬）。';
    } else if (mode === 'casualties') {
      const suffix = this.currentMonth === 0 ? '（戰前顯示六年終局總量預覽）' : '（隨時間軸動態累計）';
      this.el.barLegend.innerHTML =
        `<span class="bar-legend-dot" style="background:#dc2626"></span>軍人陣亡 ` +
        `<span class="bar-legend-dot" style="background:#fb923c;margin-left:6px"></span>平民死難${suffix}`;
    } else {
      this.el.barLegend.innerHTML = '人口密度（戰前人口 ÷ 多邊形面積），凸顯核心都會帶與邊境荒原反差。';
    }
  }

  setPlaying(playing) {
    this.el.btnPlay.textContent = playing ? '❚❚ 暫停' : '▶ 播放';
    this.el.btnPlay.classList.toggle('playing', playing);
  }

  setSpeed(speed) {
    this.el.btnSpeed.textContent = `${speed}×`;
  }

  updatePopDotsStatus(month) {
    if (!this.el.popDotsStatus) return;
    const { alive, dead } = getPopDotCountsAtMonth(month);
    if (alive === this._lastPopAlive && dead === this._lastPopDead) return;
    this._lastPopAlive = alive;
    this._lastPopDead = dead;
    const aliveYi = (alive / 1000).toFixed(3);
    const deadWan = (dead * 10).toLocaleString('zh-TW');
    this.el.popDotsStatus.textContent =
      `存活 ${alive.toLocaleString('zh-TW')} 點（${aliveYi} 億）｜已熄滅 ${dead.toLocaleString('zh-TW')} 點（${deadWan} 萬）`;
  }

  updateMonth(month) {
    const m = Math.round(month);
    this.currentMonth = m;
    this.el.monthSlider.value = String(m);

    const stats = getSnapshotStats(m);
    const { phase } = stats;

    this.el.phaseDot.style.background = phase.color;
    this.el.phaseDot.style.color = phase.color;
    this.el.phaseBadge.textContent = phase.label;
    this.el.phaseBadge.style.borderColor = phase.color;
    this.el.phaseBadge.style.color = phase.id === 'prewar' ? '#e2e8f0' : phase.color;
    this.el.phaseBadge.style.background = phase.glow.replace(/0\.\d+\)$/, '0.16)');

    this.el.monthBadge.textContent = formatMonthLabel(m);
    this.el.kpiDead.textContent = fmtNum(stats.cumulativeDead);
    if (this.el.brandMiniDead) {
      this.el.brandMiniDead.textContent = `死難 ${fmtNum(stats.cumulativeDead)}`;
    }
    this.el.kpiOccupied.textContent = `${stats.occupiedCount} / 15`;
    this.el.kpiBattles.textContent = String(stats.activeBattles.length);
    this.updatePopDotsStatus(m);

    if (this.barMode === 'casualties') {
      this.updateBarLegend('casualties');
    }
    if (this.mapMode === 'factions' || this.mapMode === 'casualty') {
      this.renderMapModeLegend();
    }

    for (const btn of this.snapBtns) {
      btn.classList.toggle('active', parseInt(btn.dataset.month, 10) === m);
    }

    const entry = getMonthEntry(m);
    if (entry) {
      this.el.briefingTag.textContent = entry.isPrewar
        ? '戰前'
        : `Y${entry.year}·${String(entry.month).padStart(2, '0')}月`;
      this.el.briefingTitle.textContent = entry.title;
      this.el.briefingSummary.textContent = entry.summary || '';
    }

    // 抽屜開啟期間即時同步時間軸相關狀態與控制權文字
    this.refreshOpenDrawer();
  }

  refreshOpenDrawer() {
    if (!this.activeDrawer || !this.el.drawer.classList.contains('open')) return;
    const d = this.activeDrawer;

    if (d.type === 'nation') {
      const st = getPlateStatusAtMonth(d.nationId, d.pathIndex ?? 0, this.currentMonth);
      const pillCls =
        st.status === 'occupied' || st.status === 'core' ? 'occupied' :
        st.status === 'contested' || st.status === 'raided' ? 'contested' : '';
      const pill = this.el.drawerSubtitle.querySelector('.status-pill');
      if (pill) {
        pill.className = `status-pill ${pillCls}`;
        pill.textContent = st.label;
      } else {
        this.el.drawerSubtitle.innerHTML = `<span class="status-pill ${pillCls}">${esc(st.label)}</span>`;
      }
    } else if (d.type === 'city') {
      const heading = this.el.drawerBody.querySelector('#city-control-heading');
      const ownerCell = this.el.drawerBody.querySelector('#city-current-owner');
      if (heading && ownerCell) {
        const owner = getCityOwnerAtMonth(d.city, this.currentMonth);
        const ownerGeo = COUNTRIES_GEO[owner];
        heading.textContent = `控制權狀態（${formatMonthLabel(this.currentMonth)}）`;
        ownerCell.textContent = ownerGeo?.name || owner;
      } else {
        const scrollTop = this.el.drawerBody.scrollTop;
        this.openCityDrawer(d.city);
        this.el.drawerBody.scrollTop = scrollTop;
      }
    } else if (d.type === 'battle') {
      const st = getBattleStateAtMonth(d.battle, this.currentMonth);
      this.el.drawerKind.textContent = getBattleStateLabel(st);
    } else if (d.type === 'minorBattle') {
      const st = getMinorBattleStateAtMonth(d.minorBattle, this.currentMonth);
      this.el.drawerKind.textContent = st === 'active' ? '活躍次級交鋒' : '前線交鋒檔案';
    } else if (d.type === 'resource') {
      const st = getResourceStatusAtMonth(d.resource, this.currentMonth);
      const pill = this.el.drawerSubtitle.querySelector('.status-pill');
      if (pill) {
        pill.className = `status-pill ${st.seized ? 'occupied' : ''}`;
        pill.textContent = st.statusLabel;
      }
      const ctrlCell = this.el.drawerBody.querySelector('#res-current-controller');
      if (ctrlCell) {
        ctrlCell.textContent = COUNTRIES_GEO[st.controller]?.name || st.controller;
      }
      const heading = this.el.drawerBody.querySelector('#res-control-heading');
      if (heading) {
        heading.textContent = `當前控制狀態（${formatMonthLabel(this.currentMonth)}）`;
      }
    } else if (d.type === 'railway') {
      const activeDis = getActiveDisruptionsForSegment(d.railway.id, d.segment.id, this.currentMonth);
      const pill = this.el.drawerSubtitle.querySelector('.status-pill');
      if (pill) {
        pill.className = `status-pill ${activeDis.length > 0 ? 'occupied' : 'peace'}`;
        pill.textContent = activeDis.length > 0 ? '當月區段斷裂' : '路線正常通行';
      }
    } else if (d.type === 'railDisruption') {
      const active = isDisruptionActiveAtMonth(d.disruption, this.currentMonth);
      const pill = this.el.drawerSubtitle.querySelector('.status-pill');
      if (pill) {
        pill.className = `status-pill ${active ? 'occupied' : ''}`;
        pill.textContent = active ? '當月斷裂生效中' : '非斷裂時段（歷史檔案）';
      }
    } else if (d.type === 'month') {
      this.openMonthDrawer(this.currentMonth);
    }
  }

  setLayerCheckbox(key, checked) {
    const idMap = {
      territories: 'chk-territories',
      terrain: 'chk-terrain',
      rivers: 'chk-rivers',
      water: 'chk-water',
      railways: 'chk-railways',
      arrows: 'chk-arrows',
      cities: 'chk-cities',
      battles: 'chk-battles',
      resources: 'chk-resources',
      minorBattles: 'chk-minor-battles',
      labels: 'chk-labels',
      troops: 'chk-troops',
      bars: 'chk-bars',
      popDots: 'chk-popdots'
    };
    const elId = idMap[key];
    if (!elId) return;
    const chk = document.getElementById(elId);
    if (chk) chk.checked = Boolean(checked);
    if (key === 'bars') {
      this.el.barModeWrap?.classList.toggle('hidden', !checked);
    } else if (key === 'popDots') {
      this.el.popDotsWrap?.classList.toggle('hidden', !checked);
      if (checked) this.updatePopDotsStatus(this.currentMonth);
    }
  }

  _ensureLeaderSvg() {
    if (this.leaderSvg || !this.el.troopsLayer) return this.leaderSvg;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'troop-leaders-svg');
    svg.setAttribute('aria-hidden', 'true');
    this.el.troopsLayer.appendChild(svg);
    this.leaderSvg = svg;
    return svg;
  }

  _syncLeaderLines(resolved) {
    const svg = this._ensureLeaderSvg();
    if (!svg) return;
    const ns = 'http://www.w3.org/2000/svg';
    let used = 0;

    for (let i = 0; i < resolved.length; i++) {
      const lbl = resolved[i];
      if ((lbl.leaderDist || 0) <= 16) continue;

      let pair = this.leaderPool[used];
      if (!pair) {
        const line = document.createElementNS(ns, 'line');
        line.setAttribute('class', 'troop-leader-line');
        const dot = document.createElementNS(ns, 'circle');
        dot.setAttribute('class', 'troop-leader-dot');
        dot.setAttribute('r', '2.4');
        svg.appendChild(line);
        svg.appendChild(dot);
        pair = { line, dot };
        this.leaderPool.push(pair);
      }

      const strokeCol = lbl.faction === 'republic'
        ? '#fca5a5'
        : lbl.faction === 'empire'
          ? '#c4b5fd'
          : '#7dd3fc';
      const op = Math.max(0.25, (lbl.opacity ?? 1) * 0.72).toFixed(2);

      pair.line.setAttribute('x1', lbl.origX.toFixed(1));
      pair.line.setAttribute('y1', lbl.origY.toFixed(1));
      pair.line.setAttribute('x2', lbl.x.toFixed(1));
      pair.line.setAttribute('y2', lbl.y.toFixed(1));
      pair.line.setAttribute('stroke', strokeCol);
      pair.line.setAttribute('stroke-opacity', op);
      pair.line.style.display = 'inline';

      pair.dot.setAttribute('cx', lbl.origX.toFixed(1));
      pair.dot.setAttribute('cy', lbl.origY.toFixed(1));
      pair.dot.setAttribute('fill', strokeCol);
      pair.dot.setAttribute('fill-opacity', op);
      pair.dot.style.display = 'inline';

      used++;
    }

    for (let i = used; i < this.leaderPool.length; i++) {
      this.leaderPool[i].line.style.display = 'none';
      this.leaderPool[i].dot.style.display = 'none';
    }
  }

  syncLabels(projected) {
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    const resolved = this.labelLayout.resolveCountryLabels(projected, this.lastResolvedTroops, w, h);
    this.lastResolvedLabels = resolved;

    const seen = new Set();
    for (const lbl of resolved) {
      seen.add(lbl.id);
      let el = this.labelEls.get(lbl.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'map-label';
        el.innerHTML = `<span class="ml-flag"></span><span class="ml-name"></span>`;
        el.querySelector('.ml-name').textContent = lbl.name;
        this.el.labelsLayer.appendChild(el);
        this.labelEls.set(lbl.id, el);
      }
      const occBy = lbl.occupied && lbl.id !== 'lianggusi' ? 'lianggusi' : '';
      const flagKey = occBy ? `${lbl.id}->${occBy}` : lbl.id;
      if (el.dataset.flagKey !== flagKey) {
        const flagSlot = el.querySelector('.ml-flag');
        if (flagSlot) flagSlot.innerHTML = renderFlagHtml(lbl.id, { size: 'xs', occupiedBy: occBy });
        el.dataset.flagKey = flagKey;
      }
      const nextTransform = `translate3d(${lbl.x.toFixed(1)}px, ${lbl.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      if (this.labelTransforms.get(lbl.id) !== nextTransform) {
        el.style.transform = nextTransform;
        this.labelTransforms.set(lbl.id, nextTransform);
      }
      if (el.style.display !== 'inline-flex') el.style.display = 'inline-flex';
      el.classList.toggle('occupied', lbl.occupied);
    }
    for (const [id, el] of this.labelEls.entries()) {
      if (!seen.has(id) && el.style.display !== 'none') {
        el.style.display = 'none';
      }
    }
  }

  syncTroopLabels(projected, cameraDist = 86) {
    const layer = this.el.troopsLayer;
    if (!layer) return;

    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    const resolved = projected && projected.length > 0
      ? this.labelLayout.resolveTroopLabels(projected, w, h, cameraDist)
      : this.labelLayout.resolveTroopLabels([], w, h, cameraDist);
    this.lastResolvedTroops = resolved;
    this._syncLeaderLines(resolved);

    const seen = this._troopSeen;
    seen.clear();

    if (resolved.length > 0) {
      for (let i = 0; i < resolved.length; i++) {
        const lbl = resolved[i];
        seen.add(lbl.id);

        let entry = this.troopEls.get(lbl.id);
        if (!entry) {
          const root = document.createElement('div');
          const inner = document.createElement('div');
          inner.className = 'troop-inner';
          const numEl = document.createElement('span');
          numEl.className = 'troop-num';
          const subEl = document.createElement('span');
          subEl.className = 'troop-sub';
          inner.appendChild(numEl);
          inner.appendChild(subEl);
          root.appendChild(inner);
          layer.appendChild(root);
          entry = {
            root,
            numEl,
            subEl,
            cls: '',
            text: '',
            subText: '',
            transform: '',
            opacity: '',
            visible: false
          };
          this.troopEls.set(lbl.id, entry);
        }

        const nextCls = `troop-label kind-${lbl.kind} faction-${lbl.faction}`;
        if (entry.cls !== nextCls) {
          entry.root.className = nextCls;
          entry.cls = nextCls;
        }

        const nextText = lbl.displayText || lbl.text;
        if (entry.text !== nextText) {
          entry.numEl.textContent = nextText;
          entry.text = nextText;
        }

        const nextSub = lbl.subText || '';
        if (entry.subText !== nextSub) {
          entry.subEl.textContent = nextSub;
          entry.subEl.style.display = nextSub ? 'block' : 'none';
          entry.subText = nextSub;
        }

        const sc = lbl.scale || 1;
        const nextTransform = `translate3d(${lbl.x.toFixed(1)}px, ${lbl.y.toFixed(1)}px, 0) translate(-50%, -50%) rotate(${lbl.angleDeg.toFixed(1)}deg) scale(${sc.toFixed(2)})`;
        if (entry.transform !== nextTransform) {
          entry.root.style.transform = nextTransform;
          entry.transform = nextTransform;
        }

        const nextOpacity = (lbl.opacity ?? 1).toFixed(2);
        if (entry.opacity !== nextOpacity) {
          entry.root.style.opacity = nextOpacity;
          entry.opacity = nextOpacity;
        }

        if (!entry.visible) {
          entry.root.style.display = 'block';
          entry.visible = true;
        }
      }
    }

    for (const [id, entry] of this.troopEls.entries()) {
      if (!seen.has(id) && entry.visible) {
        entry.root.style.display = 'none';
        entry.visible = false;
      }
    }
  }

  updateTooltip(hit, clientX, clientY) {
    const tt = this.el.tooltip;
    if (!hit) {
      tt.classList.add('hidden');
      return;
    }

    let html = '';
    if (hit.tooltipHtml) {
      html = hit.tooltipHtml;
    } else if (hit.type === 'gameTheater') {
      html = `<div class="tt-title">${esc(hit.theater?.name || hit.theaterId)}</div>`;
    } else if (hit.type === 'nation') {
      const geo = COUNTRIES_GEO[hit.nationId];
      const cas = CASUALTY_BY_ID[hit.nationId];
      const st = getPlateStatusAtMonth(hit.nationId, hit.pathIndex ?? 0, this.currentMonth);
      let extra = '';
      if (this.barMode === 'population' && hit.fromBar && cas) {
        extra = `<div class="tt-meta">戰前人口：${fmtNum(cas.preWar)}</div>`;
      } else if (this.barMode === 'casualties' && hit.fromBar && cas) {
        const ratio = this.currentMonth === 0 ? 1 : getCumulativeCasualtyRatio(this.currentMonth);
        extra = `<div class="tt-meta">傷亡累計：${fmtNum(cas.total * ratio)}（軍 ${fmtNum(cas.military * ratio)}／民 ${fmtNum(cas.civilian * ratio)}）</div>`;
      } else if (this.barMode === 'density' && hit.fromBar) {
        extra = `<div class="tt-meta">密度指標：${Math.round(NATION_DENSITY[hit.nationId]).toLocaleString('zh-TW')} 人／單位面積</div>`;
      } else if (this.mapMode === 'factions') {
        const fac = getNationFactionAtMonth(hit.nationId, this.currentMonth);
        extra = `<div class="tt-meta" style="color:${fac.edge}">陣營：${esc(fac.label)}</div>`;
      } else if (this.mapMode === 'ethnic') {
        const eth = getNationEthnicGroup(hit.nationId);
        const nat = NATION_BY_ID[hit.nationId];
        extra = `<div class="tt-meta" style="color:${eth.edge}">族群歸類：${esc(eth.label)}</div>` +
                (nat ? `<div class="tt-meta">${esc(nat.dominantEthnic)}</div>` : '');
      } else if (this.mapMode === 'casualty' && cas) {
        const effPct = getNationEffectiveLossPct(hit.nationId, this.currentMonth);
        const ratio = this.currentMonth === 0 ? 1 : getCumulativeCasualtyRatio(this.currentMonth);
        const prefix = this.currentMonth === 0 ? '終局總損失' : '當月累計損失';
        extra = `<div class="tt-meta" style="color:#fca5a5">${prefix}：${effPct.toFixed(1)}%（約 ${fmtNum(cas.total * ratio)}）</div>` +
                `<div class="tt-meta">終局總損失率：${esc(cas.popLossPct)}・戰前 ${fmtNum(cas.preWar)}</div>`;
      } else if (cas) {
        extra = `<div class="tt-meta">戰前 ${fmtNum(cas.preWar)}・總損失 ${cas.popLossPct}</div>`;
      }
      const ttFlagOcc = st.status === 'occupied' && hit.nationId !== 'lianggusi' ? 'lianggusi' : '';
      const ttFlag = renderFlagHtml(hit.nationId, { size: 'xs', occupiedBy: ttFlagOcc, className: 'tt-flag' });
      html = `<div class="tt-title tt-title-flag">${ttFlag}<span>${esc(geo?.name || hit.nationId)}</span></div>
              <div class="tt-meta">${esc(st.label)}</div>${extra}`;
    } else if (hit.type === 'city') {
      const ownerName = COUNTRIES_GEO[hit.owner]?.shortName || hit.owner;
      const role = hit.city.type === 'capital' ? '首都' : '重點城市';
      html = `<div class="tt-title">${esc(hit.city.name)}</div>
              <div class="tt-meta">${role}・當前控制：${esc(ownerName)}</div>`;
    } else if (hit.type === 'resource') {
      const st = getResourceStatusAtMonth(hit.resource, this.currentMonth);
      const alertStyle = st.seized ? ' style="color:#fca5a5"' : '';
      html = `<div class="tt-title">${esc(hit.resource.name)}</div>
              <div class="tt-meta">${esc(hit.resource.typeMeta.label)}・${esc(hit.resource.region)}</div>
              <div class="tt-meta"${alertStyle}>${esc(st.statusLabel)}</div>`;
    } else if (hit.type === 'minorBattle') {
      const tag = hit.state === 'active' ? '活躍交鋒' : '近期交鋒';
      html = `<div class="tt-title">${esc(hit.minorBattle.name)}</div>
              <div class="tt-meta">${tag}・第 ${hit.minorBattle.year} 年・${esc(hit.minorBattle.location)}</div>`;
    } else if (hit.type === 'demonZone') {
      html = `<div class="tt-title">${esc(hit.zone.name)}</div>
              <div class="tt-meta" style="color:#e9d5ff">亞種：${esc(hit.zone.subspecies)}</div>
              <div class="tt-meta">政策：${esc(hit.zone.policy)}</div>`;
    } else if (hit.type === 'railDisruption') {
      html = `<div class="tt-title" style="color:#fca5a5">✕ ${esc(hit.disruption.name)}</div>
              <div class="tt-meta">${esc(hit.disruption.timeframe)}</div>
              <div class="tt-meta">${esc(hit.disruption.location)}</div>`;
    } else if (hit.type === 'railway') {
      const stateTag = hit.disrupted
        ? '<span style="color:#fca5a5">當月補給線斷裂</span>'
        : '正常通行';
      html = `<div class="tt-title">${esc(hit.railway.name)}</div>
              <div class="tt-meta">${esc(hit.segment.label)}</div>
              <div class="tt-meta">狀態：${stateTag}</div>`;
    } else if (hit.type === 'battle') {
      const tag = hit.state === 'active' ? '活躍交戰' : '戰場遺址';
      html = `<div class="tt-title">${esc(hit.battle.name)}</div>
              <div class="tt-meta">${tag}・${esc(hit.battle.timeframe)}</div>`;
    } else if (hit.type === 'arrow') {
      const kindLbl = ARROW_KIND_LABELS[hit.arrow.kind] || hit.arrow.kind;
      const phaseLbl = PHASE_META[hit.arrow.phase]?.shortLabel || '';
      html = `<div class="tt-title">${esc(hit.arrow.label)}</div>
              <div class="tt-meta">${esc(phaseLbl)}・${esc(kindLbl)}</div>`;
    }

    tt.innerHTML = html;
    tt.classList.remove('hidden');

    const pad = 14;
    const rect = tt.getBoundingClientRect();
    let x = clientX + pad;
    let y = clientY + pad;
    if (x + rect.width > window.innerWidth - 10) x = clientX - rect.width - pad;
    if (y + rect.height > window.innerHeight - 10) y = clientY - rect.height - pad;
    tt.style.left = `${Math.max(8, x)}px`;
    tt.style.top = `${Math.max(8, y)}px`;
  }

  openSelectionDrawer(hit) {
    if (!hit) {
      this.closeDrawer();
      return;
    }
    if (hit.type === 'nation') this.openNationDrawer(hit.nationId, hit.pathIndex ?? 0);
    else if (hit.type === 'city') this.openCityDrawer(hit.city);
    else if (hit.type === 'resource') this.openResourceDrawer(hit.resource);
    else if (hit.type === 'minorBattle') this.openMinorBattleDrawer(hit.minorBattle, hit.state);
    else if (hit.type === 'demonZone') this.openDemonZoneDrawer(hit.zone);
    else if (hit.type === 'railway') this.openRailwayDrawer(hit.railway, hit.segment);
    else if (hit.type === 'railDisruption') this.openRailDisruptionDrawer(hit.disruption);
    else if (hit.type === 'battle') this.openBattleDrawer(hit.battle, hit.state);
    else if (hit.type === 'arrow') this.openArrowDrawer(hit.arrow);
  }

  openRailwayDrawer(rw, seg) {
    this.activeDrawer = { type: 'railway', railway: rw, segment: seg };
    const activeDis = getActiveDisruptionsForSegment(rw.id, seg.id, this.currentMonth);
    const isBroken = activeDis.length > 0;

    this.el.drawerKind.textContent = '戰略鐵路幹線';
    this.el.drawerTitle.textContent = rw.name;
    this.el.drawerSubtitle.innerHTML =
      `<span class="status-pill ${isBroken ? 'occupied' : 'peace'}">${isBroken ? '當月區段斷裂' : '路線正常通行'}</span>`;

    const disHtml = activeDis.length > 0
      ? `<div class="info-card" style="border-color:rgba(239,68,68,0.5)">
          <h3 style="color:#fca5a5">當月斷裂警報</h3>
          ${activeDis.map((d) => `<p><strong>${esc(d.name)}（${esc(d.timeframe)}）：</strong>${esc(d.cause)}</p>`).join('')}
        </div>`
      : '';

    this.el.drawerBody.innerHTML = `
      <div class="info-card">
        <h3>幹線參數</h3>
        <dl class="info-kv">
          <dt>區段</dt><dd>${esc(seg.label)}</dd>
          <dt>歸屬陣營</dt><dd>${esc(rw.faction)}</dd>
        </dl>
      </div>
      ${disHtml}
      <div class="info-card">
        <h3>戰略定位</h3>
        <p>${esc(rw.role)}</p>
        <p style="margin-top:6px;color:#cbd5e1">${esc(rw.desc)}</p>
      </div>
    `;
    this.el.drawerBody.scrollTop = 0;
    this.openDrawer();
  }

  openRailDisruptionDrawer(d) {
    this.activeDrawer = { type: 'railDisruption', disruption: d };
    const active = isDisruptionActiveAtMonth(d, this.currentMonth);

    this.el.drawerKind.textContent = '補給線斷裂節點';
    this.el.drawerTitle.textContent = d.name;
    this.el.drawerSubtitle.innerHTML =
      `<span class="status-pill ${active ? 'occupied' : ''}">${active ? '當月斷裂生效中' : '非斷裂時段（歷史檔案）'}</span>`;

    this.el.drawerBody.innerHTML = `
      <div class="info-card" style="border-color:rgba(239,68,68,0.45)">
        <h3 style="color:#fca5a5">事件參數</h3>
        <dl class="info-kv">
          <dt>所屬幹線</dt><dd>${esc(d.railwayName)}</dd>
          <dt>發生時段</dt><dd>${esc(d.timeframe)}</dd>
          <dt>斷裂位置</dt><dd>${esc(d.location)}</dd>
        </dl>
      </div>
      <div class="info-card">
        <h3>斷裂原因</h3>
        <p>${esc(d.cause)}</p>
      </div>
      <div class="info-card">
        <h3>後勤與戰略衝擊</h3>
        <p>${esc(d.impact)}</p>
      </div>
    `;
    this.el.drawerBody.scrollTop = 0;
    this.openDrawer();
  }

  openResourceDrawer(res) {
    this.activeDrawer = { type: 'resource', resource: res };
    const st = getResourceStatusAtMonth(res, this.currentMonth);
    const baseGeo = COUNTRIES_GEO[res.baseOwner];
    const ctrlGeo = COUNTRIES_GEO[st.controller];

    this.el.drawerKind.textContent = '戰略資源節點';
    this.el.drawerTitle.textContent = res.name;
    this.el.drawerSubtitle.innerHTML =
      `<span class="status-pill ${st.seized ? 'occupied' : ''}">${esc(st.statusLabel)}</span>`;

    this.el.drawerBody.innerHTML = `
      <div class="info-card">
        <h3 id="res-control-heading">當前控制狀態（${esc(formatMonthLabel(this.currentMonth))}）</h3>
        <dl class="info-kv">
          <dt>資源類型</dt><dd><span style="color:${res.typeMeta.color};font-weight:700">●</span> ${esc(res.typeMeta.label)}</dd>
          <dt>所在區域</dt><dd>${esc(res.region)}</dd>
          <dt>原屬政權</dt><dd>${esc(baseGeo?.name || res.baseOwner)}</dd>
          <dt>當前控制</dt><dd id="res-current-controller">${esc(ctrlGeo?.name || st.controller)}</dd>
          <dt>座標</dt><dd class="mono">(${res.coords.x}, ${res.coords.y})</dd>
        </dl>
      </div>
      <div class="info-card">
        <h3>戰略價值描述</h3>
        <p>${esc(res.desc)}</p>
      </div>
      <button type="button" class="link-btn" id="jump-res-nation">
        檢視原屬國家情報：${esc(baseGeo?.name || res.baseOwner)} ▸
      </button>
    `;

    this.el.drawerBody.querySelector('#jump-res-nation')?.addEventListener('click', () => {
      this.handlers.onNavigateSelection?.({
        type: 'nation',
        key: `nation:${res.baseOwner}`,
        nationId: res.baseOwner,
        pathIndex: 0
      });
      this.openNationDrawer(res.baseOwner, 0);
    });
    this.el.drawerBody.scrollTop = 0;
    this.openDrawer();
  }

  openMinorBattleDrawer(mb, state) {
    const resolvedState = state || getMinorBattleStateAtMonth(mb, this.currentMonth);
    this.activeDrawer = { type: 'minorBattle', minorBattle: mb };
    const phaseMeta = PHASE_META[mb.phase] || PHASE_META.blue;

    this.el.drawerKind.textContent = resolvedState === 'active' ? '活躍次級交鋒' : '前線交鋒檔案';
    this.el.drawerTitle.textContent = mb.name;
    this.el.drawerSubtitle.innerHTML =
      `<span class="status-pill" style="border-color:${phaseMeta.color};color:${phaseMeta.color}">${esc(phaseMeta.label)}</span> ` +
      `<span style="margin-left:6px">第 ${mb.year} 年（${esc(formatMonthLabel(mb.month))}）</span>`;

    this.el.drawerBody.innerHTML = `
      <div class="info-card">
        <h3>戰況概覽</h3>
        <dl class="info-kv">
          <dt>年份／月份</dt><dd>第 ${mb.year} 年・${esc(formatMonthLabel(mb.month))}</dd>
          <dt>作戰階段</dt><dd>${esc(phaseMeta.label)}</dd>
          <dt>地點</dt><dd>${esc(mb.location)}</dd>
          <dt>作戰性質</dt><dd>${mb.isNaval ? '海上／海峽作戰' : '陸上／空襲交鋒'}</dd>
          <dt>傷亡統計</dt><dd style="color:#fda4af">${esc(mb.casualties)}</dd>
        </dl>
      </div>
      <div class="info-card">
        <h3>戰鬥經過</h3>
        <p>${esc(mb.summary)}</p>
      </div>
      <div class="info-card">
        <h3>戰果</h3>
        <p>${esc(mb.result)}</p>
      </div>
    `;
    this.el.drawerBody.scrollTop = 0;
    this.openDrawer();
  }

  openDemonZoneDrawer(zone) {
    this.activeDrawer = { type: 'demonZone', zone };
    const nationGeo = COUNTRIES_GEO[zone.nationId];
    const toneCls = zone.policyTone === 'peace' ? 'peace' : zone.policyTone === 'danger' ? 'occupied' : 'demon';

    this.el.drawerKind.textContent = '魔族聚居區檔案';
    this.el.drawerTitle.textContent = zone.name;
    this.el.drawerSubtitle.innerHTML = `<span class="status-pill ${toneCls}">${esc(zone.policy)}</span>`;

    this.el.drawerBody.innerHTML = `
      <div class="info-card">
        <h3>聚居區基本情資</h3>
        <dl class="info-kv">
          <dt>所在國家</dt><dd>${esc(nationGeo?.name || zone.nationId)}</dd>
          <dt>地理範圍</dt><dd>${esc(zone.region)}</dd>
          <dt>主要亞種</dt><dd style="color:#e9d5ff;font-weight:700">${esc(zone.subspecies)}</dd>
          <dt>管轄政策</dt><dd>${esc(zone.policy)}</dd>
        </dl>
      </div>
      <div class="info-card">
        <h3>歷史脈絡與分布</h3>
        <p>${esc(zone.desc)}</p>
      </div>
      <div class="info-card">
        <h3>政權措施與排異對策</h3>
        <p>${esc(zone.countermeasure)}</p>
      </div>
      <button type="button" class="link-btn" id="jump-demon-nation">
        檢視所在國家情報：${esc(nationGeo?.name || zone.nationId)} ▸
      </button>
    `;

    this.el.drawerBody.querySelector('#jump-demon-nation')?.addEventListener('click', () => {
      this.handlers.onNavigateSelection?.({
        type: 'nation',
        key: `nation:${zone.nationId}`,
        nationId: zone.nationId,
        pathIndex: 0
      });
      this.openNationDrawer(zone.nationId, 0);
    });
    this.el.drawerBody.scrollTop = 0;
    this.openDrawer();
  }

  openNationDrawer(nationId, pathIndex = 0) {
    const geo = COUNTRIES_GEO[nationId];
    const nation = NATION_BY_ID[nationId];
    const cas = CASUALTY_BY_ID[nationId];
    if (!geo || !nation) return;

    this.activeDrawer = { type: 'nation', nationId, pathIndex };

    const st = getPlateStatusAtMonth(nationId, pathIndex, this.currentMonth);
    const pillCls =
      st.status === 'occupied' || st.status === 'core' ? 'occupied' :
      st.status === 'contested' || st.status === 'raided' ? 'contested' : '';

    const flagMeta = getNationFlagMeta(nationId);
    const flagLgHtml = renderFlagHtml(nationId, { size: 'lg', decorative: false, className: 'drawer-nation-flag' });
    this.el.drawerKind.textContent = '國家戰略檔案';
    this.el.drawerTitle.innerHTML = `<span class="drawer-title-flag-row">${flagLgHtml}<span>${esc(geo.name)}</span></span>`;
    const flagTagHtml = flagMeta
      ? `<span class="flag-title-pill${flagMeta.canon ? ' is-canon' : ''}">${esc(flagMeta.title)}${flagMeta.canon ? '・正史' : ''}</span>`
      : '';
    this.el.drawerSubtitle.innerHTML = `<span class="status-pill ${pillCls}">${esc(st.label)}</span>${flagTagHtml}`;

    const milPct = cas && cas.preWar > 0 ? (cas.military / cas.preWar) * 100 : 0;
    const civPct = cas && cas.preWar > 0 ? (cas.civilian / cas.preWar) * 100 : 0;

    const decisions = (nation.overview?.vitalDecisions || [])
      .map((d) => `<li>${esc(d)}</li>`)
      .join('');

    this.el.drawerBody.innerHTML = `
      <div class="info-card">
        <h3>基本情資</h3>
        <dl class="info-kv">
          <dt>首都</dt><dd>${esc(nation.capital)}</dd>
          <dt>要鎮</dt><dd>${esc(nation.primaryCity || '—')}</dd>
          <dt>主體族群</dt><dd>${esc(nation.dominantEthnic)}</dd>
          <dt>政體</dt><dd>${esc(nation.regimeType)}</dd>
          ${flagMeta ? `<dt>國旗紋章</dt><dd><strong>${esc(flagMeta.title)}</strong> — ${esc(flagMeta.description)}</dd>` : ''}
          <dt>戰爭結局</dt><dd>${esc(nation.warFate)}</dd>
        </dl>
      </div>

      ${cas ? `
      <div class="info-card">
        <h3>人口與終局傷亡統計</h3>
        <div class="stat-grid">
          <div class="stat-box"><div class="lb">戰前人口</div><div class="vl">${fmtNum(cas.preWar)}</div></div>
          <div class="stat-box"><div class="lb">總損失率</div><div class="vl" style="color:#fda4af">${esc(cas.popLossPct)}</div></div>
          <div class="stat-box"><div class="lb">軍人陣亡</div><div class="vl" style="color:#f87171">${fmtNum(cas.military)}</div></div>
          <div class="stat-box"><div class="lb">平民死難</div><div class="vl" style="color:#fb923c">${fmtNum(cas.civilian)}</div></div>
        </div>
        <div class="loss-bar" title="紅：軍人陣亡占比／橘：平民死難占比">
          <span class="seg-mil" style="width:${Math.min(100, milPct).toFixed(2)}%"></span>
          <span class="seg-civ" style="width:${Math.min(100 - Math.min(100, milPct), civPct).toFixed(2)}%"></span>
        </div>
        <div class="loss-legend">
          <span>總死難：${fmtFull(cas.total)} 人</span>
          <span>密度指標：${Math.round(NATION_DENSITY[nationId]).toLocaleString('zh-TW')}</span>
        </div>
        <p style="margin-top:6px;font-size:11.5px;color:#94a3b8">${esc(cas.cause)}</p>
      </div>` : ''}

      <div class="info-card">
        <h3>概述與戰略目標</h3>
        <p>${esc(nation.summary)}</p>
        <p style="margin-top:6px;color:#cbd5e1"><strong>戰略目標：</strong>${esc(nation.overview?.strategicGoal)}</p>
      </div>

      <div class="info-card">
        <h3>軍工體系與動員</h3>
        <p>${esc(nation.overview?.militaryIndustry)}</p>
      </div>

      ${decisions ? `
      <div class="info-card">
        <h3>關鍵決策歷程</h3>
        <ul class="decision-list">${decisions}</ul>
      </div>` : ''}

      <div class="info-card">
        <h3>領土變化與戰後狀態</h3>
        <p><strong>疆界：</strong>${esc(nation.overview?.territoryShift)}</p>
        <p style="margin-top:5px"><strong>戰後：</strong>${esc(nation.overview?.postWarStatus)}</p>
      </div>
    `;
    this.el.drawerBody.scrollTop = 0;
    this.openDrawer();
  }

  openCityDrawer(city) {
    this.activeDrawer = { type: 'city', city };

    const owner = getCityOwnerAtMonth(city, this.currentMonth);
    const baseGeo = COUNTRIES_GEO[city.baseOwner];
    const ownerGeo = COUNTRIES_GEO[owner];
    const events = CITY_OWNERSHIP_EVENTS[city.id] || [];

    this.el.drawerKind.textContent = city.type === 'capital' ? '首都錨點' : '重點城市錨點';
    this.el.drawerTitle.textContent = city.name;
    this.el.drawerSubtitle.textContent = `座標 (${city.coords.x}, ${city.coords.y})`;

    const evHtml = events.length > 0
      ? `<ul class="decision-list">${events.map((ev) =>
          `<li><strong>${esc(formatMonthLabel(ev.month))}</strong>：${esc(ev.label)}</li>`
        ).join('')}</ul>`
      : '<p class="muted">六年戰爭期間控制權始終未曾易手。</p>';

    this.el.drawerBody.innerHTML = `
      <div class="info-card">
        <h3 id="city-control-heading">控制權狀態（${esc(formatMonthLabel(this.currentMonth))}）</h3>
        <dl class="info-kv">
          <dt>原屬國家</dt><dd>${esc(baseGeo?.name || city.baseOwner)}</dd>
          <dt>當前控制</dt><dd id="city-current-owner">${esc(ownerGeo?.name || owner)}</dd>
          <dt>據點等級</dt><dd>${city.type === 'capital' ? '國家首都' : '關鍵非首都城市'}</dd>
        </dl>
      </div>
      <div class="info-card">
        <h3>戰略價值與概述</h3>
        <p>${esc(city.desc)}</p>
      </div>
      <div class="info-card">
        <h3>易手歷程</h3>
        ${evHtml}
      </div>
      <button type="button" class="link-btn" id="jump-owner-nation">
        檢視所屬國家情報：${esc(baseGeo?.name || city.baseOwner)} ▸
      </button>
    `;

    this.el.drawerBody.querySelector('#jump-owner-nation')?.addEventListener('click', () => {
      this.handlers.onNavigateSelection?.({
        type: 'nation',
        key: `nation:${city.baseOwner}`,
        nationId: city.baseOwner,
        pathIndex: 0
      });
      this.openNationDrawer(city.baseOwner, 0);
    });
    this.openDrawer();
  }

  openBattleDrawer(battle, state) {
    const resolvedState = state || getBattleStateAtMonth(battle, this.currentMonth);
    this.activeDrawer = { type: 'battle', battle };

    const phaseMeta = PHASE_META[battle.phase];
    this.el.drawerKind.textContent = getBattleStateLabel(resolvedState);
    this.el.drawerTitle.textContent = battle.name;
    this.el.drawerSubtitle.innerHTML =
      `<span class="status-pill" style="border-color:${phaseMeta.color};color:${phaseMeta.color}">${esc(battle.phaseName)}</span> ` +
      `<span style="margin-left:6px">${esc(battle.timeframe)}</span>`;

    const attackers = (battle.belligerents?.attackers || []).join('、');
    const defenders = (battle.belligerents?.defenders || []).join('、');
    const casLines = Object.entries(battle.casualties || {})
      .map(([k, v]) => `<li><strong>${esc(formatCasualtyKey(k))}：</strong>${esc(v)}</li>`)
      .join('');

    this.el.drawerBody.innerHTML = `
      <div class="info-card">
        <h3>戰場概況</h3>
        <dl class="info-kv">
          <dt>地點</dt><dd>${esc(battle.location)}</dd>
          <dt>進攻方</dt><dd>${esc(attackers)}</dd>
          <dt>防禦方</dt><dd>${esc(defenders)}</dd>
          <dt>結果</dt><dd>${esc(battle.outcome)}</dd>
        </dl>
      </div>
      <div class="info-card">
        <h3>兵力與裝備</h3>
        <p>${esc(battle.forcesAndEquipment)}</p>
      </div>
      <div class="info-card">
        <h3>戰役經過</h3>
        <p>${esc(battle.courseOfBattle)}</p>
      </div>
      <div class="info-card">
        <h3>傷亡統計</h3>
        <ul class="decision-list">${casLines}</ul>
      </div>
      <div class="info-card">
        <h3>戰略與政治影響</h3>
        <p>${esc(battle.strategicImpact)}</p>
        <p style="margin-top:5px;color:#cbd5e1">${esc(battle.politicalDiplomaticAftermath)}</p>
      </div>
    `;
    this.el.drawerBody.scrollTop = 0;
    this.openDrawer();
  }

  openArrowDrawer(arrow) {
    this.activeDrawer = { type: 'arrow', arrow };

    const phaseMeta = PHASE_META[arrow.phase];
    const kindLbl = ARROW_KIND_LABELS[arrow.kind] || arrow.kind;
    this.el.drawerKind.textContent = '攻勢箭頭情報';
    this.el.drawerTitle.textContent = arrow.label;
    this.el.drawerSubtitle.innerHTML =
      `<span class="status-pill" style="border-color:${phaseMeta.color};color:${phaseMeta.color}">${esc(phaseMeta.label)}</span>`;

    this.el.drawerBody.innerHTML = `
      <div class="info-card">
        <h3>行動參數</h3>
        <dl class="info-kv">
          <dt>行動類型</dt><dd>${esc(kindLbl)}</dd>
          <dt>起始月份</dt><dd>${esc(formatMonthLabel(Math.round(arrow.startMonth)))}</dd>
          <dt>結束月份</dt><dd>${esc(formatMonthLabel(Math.round(arrow.endMonth)))}</dd>
          <dt>起點座標</dt><dd class="mono">(${arrow.from.x}, ${arrow.from.y})</dd>
          <dt>終點座標</dt><dd class="mono">(${arrow.to.x}, ${arrow.to.y})</dd>
        </dl>
      </div>
      ${arrow.disasterAtEnd ? `
      <div class="info-card" style="border-color:rgba(239,68,68,0.45)">
        <h3 style="color:#fca5a5">重大戰損標記</h3>
        <p>於 ${esc(formatMonthLabel(arrow.disasterAtEnd.month))} 左右在帝都灣遭遇水雷與岸防巨砲伏擊，遠征艦隊主力全殲（折損約 12 萬人）。</p>
      </div>` : ''}
    `;
    this.el.drawerBody.scrollTop = 0;
    this.openDrawer();
  }

  openMonthDrawer(month) {
    this.activeDrawer = { type: 'month' };

    const entry = getMonthEntry(month);
    if (!entry) return;
    const stats = getSnapshotStats(month);
    const phaseMeta = PHASE_META[entry.phase] || PHASE_META.prewar;

    this.el.drawerKind.textContent = entry.isPrewar ? '全局概述' : `${formatMonthLabel(month)} 戰報`;
    this.el.drawerTitle.textContent = entry.title;
    this.el.drawerSubtitle.innerHTML =
      `<span class="status-pill" style="border-color:${phaseMeta.color};color:${phaseMeta.color}">${esc(entry.phaseName)}</span>`;

    const battlesHtml = stats.activeBattles.length > 0
      ? stats.activeBattles.map((b) =>
          `<button type="button" class="link-btn" data-battle-id="${esc(b.id)}">⚔ ${esc(b.name)}</button>`
        ).join('')
      : '<p class="muted">本月份無標記於主要戰役光柱之大型會戰。</p>';

    this.el.drawerBody.innerHTML = `
      <div class="info-card">
        <h3>當月概要</h3>
        <dl class="info-kv">
          <dt>地點</dt><dd>${esc(entry.location)}</dd>
          <dt>涉及國</dt><dd>${esc((entry.nations || []).join('、'))}</dd>
        </dl>
        <p style="margin-top:6px">${esc(entry.summary)}</p>
      </div>
      <div class="info-card">
        <h3>起因與詳情</h3>
        <p><strong>起因：</strong>${esc(entry.cause)}</p>
        <p style="margin-top:5px">${esc(entry.details)}</p>
      </div>
      <div class="info-card">
        <h3>戰略後果</h3>
        <p>${esc(entry.consequence)}</p>
      </div>
      <div class="info-card">
        <h3>同期活躍主要戰役</h3>
        ${battlesHtml}
      </div>
    `;

    this.el.drawerBody.querySelectorAll('[data-battle-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = PARSED_BATTLES.find((item) => item.id === btn.dataset.battleId);
        if (b) {
          const st = getBattleStateAtMonth(b, this.currentMonth);
          this.handlers.onNavigateSelection?.({
            type: 'battle',
            key: `battle:${b.id}`,
            battle: b,
            state: st
          });
          this.openBattleDrawer(b, st);
        }
      });
    });

    this.openDrawer();
  }

  openDrawer() {
    // 打開右側情報抽屜時自動收合圖層面板，避免重疊透字
    this.setLayersPanelVisible(false);
    this.el.drawer.classList.add('open');
    this.el.drawer.setAttribute('aria-hidden', 'false');
    this.syncMobileBackdrop();
  }

  closeDrawer() {
    this.activeDrawer = null;
    this.el.drawer.classList.remove('open');
    this.el.drawer.setAttribute('aria-hidden', 'true');
    this.syncMobileBackdrop();
  }

  initGuideUi() {
    const viewBtns = document.querySelector('#hud-controls .view-buttons');
    let guideBtn = document.getElementById('btn-hist-guide');
    if (viewBtns && !guideBtn) {
      guideBtn = document.createElement('button');
      guideBtn.id = 'btn-hist-guide';
      guideBtn.type = 'button';
      guideBtn.className = 'ctrl-btn small';
      guideBtn.title = '史實沙盤操作指引 (H)';
      guideBtn.textContent = '？指引';
      viewBtns.appendChild(guideBtn);
    }
    this.el.btnGuide = guideBtn;

    let guideLayer = document.getElementById('hist-guide-layer');
    if (!guideLayer) {
      guideLayer = document.createElement('div');
      guideLayer.id = 'hist-guide-layer';
      guideLayer.className = 'guide-modal-layer hidden';
      guideLayer.setAttribute('role', 'dialog');
      guideLayer.setAttribute('aria-modal', 'true');
      guideLayer.setAttribute('aria-label', '史實動態沙盤操作指引');
      document.body.appendChild(guideLayer);
    }
    this.el.guideLayer = guideLayer;

    this.el.btnGuide?.addEventListener('click', () => this.toggleGuide());
    this.el.guideLayer.addEventListener('click', (e) => {
      if (e.target === this.el.guideLayer || e.target.closest('[data-hg-act="close-guide"]')) {
        this.closeGuide();
      }
    });
  }

  isGuideOpen() {
    return Boolean(this.guideOpen);
  }

  openGuide() {
    this.guideOpen = true;
    this.renderGuideModal();
    this.el.guideLayer?.classList.remove('hidden');
    this.el.btnGuide?.classList.add('active');
  }

  closeGuide() {
    if (!this.guideOpen) return;
    this.guideOpen = false;
    this.el.guideLayer?.classList.add('hidden');
    this.el.btnGuide?.classList.remove('active');
    markGuideSeen('historical');
  }

  toggleGuide() {
    if (this.guideOpen) this.closeGuide();
    else this.openGuide();
  }

  renderGuideModal() {
    if (!this.el.guideLayer) return;
    const guide = MODE_GUIDES.historical;
    const tab = guide.tabs[0];
    const cardsHtml = tab.cards
      .map(
        (c) => `
        <article class="guide-card tone-${esc(c.tone || 'cyan')}${c.wide ? ' is-wide' : ''}">
          <div class="guide-card-title"><span class="guide-card-ico">${esc(c.icon)}</span><span>${esc(c.title)}</span></div>
          <p class="guide-card-body">${esc(c.body)}</p>
        </article>`
      )
      .join('');
    const keysHtml = guide.shortcuts
      .map((s) => `<span class="guide-key-item"><kbd>${esc(s.key)}</kbd><span>${esc(s.label)}</span></span>`)
      .join('');

    this.el.guideLayer.innerHTML = `
      <section class="panel guide-modal guide-theme-historical">
        <header class="guide-head">
          <div>
            <div class="guide-kicker mono">${esc(guide.kicker)}</div>
            <h2 class="guide-title">${esc(guide.title)}</h2>
            <p class="guide-sub">${esc(guide.subtitle)}</p>
          </div>
          <button type="button" class="guide-close" data-hg-act="close-guide" aria-label="關閉指引">✕</button>
        </header>
        <div class="guide-cards cols-${tab.cols || 3}">${cardsHtml}</div>
        <div class="guide-keys">${keysHtml}</div>
        <footer class="guide-foot">
          <span class="guide-foot-note">隨時點擊右上角「？指引」或按 <kbd>H</kbd> 鍵再次開啟</span>
          <button type="button" class="ctrl-btn guide-cta-btn" data-hg-act="close-guide">${esc(guide.ctaLabel)}</button>
        </footer>
      </section>
    `;
  }
}
