// 《總署長的六年》v3.9 遊戲專屬 HUD、四大物理死線狀態警示、穩定器炸膛預覽與自動存讀檔介面
import {
  DIRECTOR_AI_STYLES,
  DIRECTOR_AI_STYLE_BY_ID
} from './gameAI.js';
import { MODE_GUIDES } from './guideData.js';
import {
  getPortraitUrl,
  getDirectorUnitPortraitUrl,
  getEventIllustrationUrl,
  getEndingIllustrationUrl
} from './assetsManifest.js';
import { formatSaveTimestamp, isDesktopSaveAvailable } from './saveManager.js';
import { renderFlagHtml } from './nationFlags.js';
import {
  GAME_DIFFICULTIES,
  THEATERS_DATA,
  THEATER_BY_ID,
  HOME_ANCHORS,
  UNITS_DATA,
  UNIT_BY_ID,
  TACTIC_BY_ID,
  PROJECTS_DATA,
  PROJECT_BY_ID,
  EMERGENCY_ACTIONS,
  EMERGENCY_BY_ID,
  RULING_DOCTRINES,
  RULING_DOCTRINE_BY_ID,
  MILITARY_BRANCHES,
  MILITARY_BRANCH_BY_ID,
  ENDING_LIST,
  VICTORY_ENDING_IDS,
  ARCHIVE_ACHIEVEMENTS,
  ARCHIVE_ACHIEVEMENT_BY_ID,
  INDUSTRY_SECTORS,
  INDUSTRY_PRESETS,
  BREAD_RATIONS,
  BREAD_RATION_BY_ID,
  FACTIONS_DATA,
  FACTION_BY_ID,
  PARLIAMENT_TOTAL_SEATS,
  PARLIAMENT_MAJORITY,
  formatTurnLabel,
  formatTurnShort
} from './gameEngine.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtSigned(n) {
  const v = Math.round(n * 10) / 10;
  return v > 0 ? `+${v}` : `${v}`;
}

function formatDealCost(cost = {}) {
  const parts = [];
  if (cost.oil) parts.push(`油-${cost.oil}`);
  if (cost.grain) parts.push(`糧-${cost.grain}`);
  if (cost.ammo) parts.push(`彈-${cost.ammo}`);
  if (cost.stability) parts.push(`穩-${cost.stability}`);
  return parts.join(' · ') || '無消耗';
}

// 精確產生 160 席（5 層同心半圓：22+27+32+37+42 = 160）SVG 議會圖
function buildHemicycleSlots() {
  const rings = [
    { r: 54, n: 22 },
    { r: 72, n: 27 },
    { r: 90, n: 32 },
    { r: 108, n: 37 },
    { r: 126, n: 42 }
  ];
  const cx = 160;
  const cy = 140;
  const slots = [];
  for (const ring of rings) {
    for (let i = 0; i < ring.n; i++) {
      const t = ring.n === 1 ? 0.5 : i / (ring.n - 1);
      const angle = Math.PI - t * Math.PI; // 左 π → 右 0
      slots.push({
        x: Math.round((cx + Math.cos(angle) * ring.r) * 10) / 10,
        y: Math.round((cy - Math.sin(angle) * ring.r) * 10) / 10,
        angle
      });
    }
  }
  slots.sort((a, b) => b.angle - a.angle || a.x - b.x);
  return slots;
}

const HEMICYCLE_SLOTS = buildHemicycleSlots();

function renderParliamentHemicycleSvg(factions, forSeats, againstSeats, abstainSeats) {
  const forTokens = [];
  const abstainTokens = [];
  const againstTokens = [];

  for (const f of factions) {
    for (let i = 0; i < f.forSeats; i++) forTokens.push({ color: f.color, kind: 'for', name: f.shortName });
    for (let i = 0; i < f.abstainSeats; i++) abstainTokens.push({ color: f.color, kind: 'abstain', name: f.shortName });
    for (let i = 0; i < f.againstSeats; i++) againstTokens.push({ color: f.color, kind: 'against', name: f.shortName });
  }
  const ordered = [...forTokens, ...abstainTokens, ...againstTokens];

  const dots = HEMICYCLE_SLOTS.map((slot, idx) => {
    const tok = ordered[idx];
    if (!tok) return '';
    if (tok.kind === 'for') {
      return `<circle cx="${slot.x}" cy="${slot.y}" r="4.1" fill="${esc(tok.color)}" opacity="0.96" stroke="#0f172a" stroke-width="0.6" />`;
    }
    if (tok.kind === 'abstain') {
      return `<circle cx="${slot.x}" cy="${slot.y}" r="4.1" fill="none" stroke="#e2e8f0" stroke-width="1.5" opacity="0.9" />`;
    }
    return `<circle cx="${slot.x}" cy="${slot.y}" r="3.9" fill="${esc(tok.color)}" opacity="0.24" stroke="${esc(tok.color)}" stroke-width="0.7" />`;
  }).join('');

  return `
    <svg class="gm-hemi-svg" viewBox="0 0 320 156" role="img" aria-label="二納市議會 160 席投票分佈圖">
      <path d="M 30 140 A 130 130 0 0 1 290 140" fill="none" stroke="rgba(148,163,184,0.16)" stroke-width="1" />
      <line x1="160" y1="8" x2="160" y2="144" stroke="#fde047" stroke-width="1.4" stroke-dasharray="4 3" opacity="0.88" />
      ${dots}
      <text x="160" y="152" text-anchor="middle" fill="#fde047" font-size="9" font-weight="700">過半門檻 ${PARLIAMENT_MAJORITY} 席</text>
      <text x="18" y="152" text-anchor="start" fill="#4ade80" font-size="9.5" font-weight="700">贊成 ${forSeats}</text>
      <text x="302" y="152" text-anchor="end" fill="#f87171" font-size="9.5" font-weight="700">反對 ${againstSeats}${abstainSeats ? ` · 棄${abstainSeats}` : ''}</text>
    </svg>
  `;
}

const GM_FAST_ACTS = new Set(['toggle-spec-pause', 'cycle-spec-speed', 'spec-takeover', 'spec-stop']);

export class GameUI {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.root = document.getElementById('game-root');
    this.visible = false;
    this.eventCollapsed = false;
    this.reportCollapsed = false;
    this.lastRenderedEventId = null;
    this.leftTab = 'war'; // 'war' | 'domestic'
    this.dockTab = 'units'; // 'units' | 'projects' | 'emergency'
    this.archiveClearConfirm = false;
    this.doctrineCollapsed = false;
    this.guideTabIndex = 0;
    this._isGuideModalShown = false;
    this.toastTimer = 0;
    this._specBarEls = null;

    if (this.root) {
      this.root.innerHTML = `
        <header id="gm-topbar" class="panel gm-topbar" aria-label="總署五大物理死線儀表"></header>
        <div id="gm-spectator-bar" class="panel gm-spectator-bar hidden" role="region" aria-label="總署長 AI 觀戰控制條"></div>
        <aside id="gm-left" class="panel gm-left" aria-label="敵軍意圖預警與國力帳本"></aside>
        <footer id="gm-dock" class="panel gm-dock" aria-label="總署軍團與政令指令塢"></footer>
        <div id="gm-tactic-popover" class="panel gm-tactic-popover hidden" role="dialog" aria-label="戰術指令選擇"></div>
        <div id="gm-report-bar" class="panel gm-report-bar hidden" role="region" aria-label="精簡本季戰報"></div>
        <div id="gm-playback-bar" class="panel gm-playback-bar hidden" role="status"></div>
        <div id="gm-float-layer" class="gm-float-layer" aria-hidden="true"></div>
        <div id="gm-modal-layer" class="gm-modal-layer hidden" aria-live="polite"></div>
        <div id="gm-saves-layer" class="gm-modal-layer hidden" role="dialog" aria-modal="true" aria-label="總署長多槽存讀檔"></div>
        <div id="gm-event-pill-wrap" class="gm-event-pill-wrap hidden"></div>
        <div id="gm-toast" class="gm-toast hidden" role="status"></div>
      `;
      this.el = {
        topbar: this.root.querySelector('#gm-topbar'),
        spectatorBar: this.root.querySelector('#gm-spectator-bar'),
        left: this.root.querySelector('#gm-left'),
        dock: this.root.querySelector('#gm-dock'),
        tacticPopover: this.root.querySelector('#gm-tactic-popover'),
        reportBar: this.root.querySelector('#gm-report-bar'),
        playbackBar: this.root.querySelector('#gm-playback-bar'),
        floatLayer: this.root.querySelector('#gm-float-layer'),
        modalLayer: this.root.querySelector('#gm-modal-layer'),
        savesLayer: this.root.querySelector('#gm-saves-layer'),
        eventPillWrap: this.root.querySelector('#gm-event-pill-wrap'),
        toast: this.root.querySelector('#gm-toast')
      };
      this.bindDelegatedEvents();
      this.initLayoutObserver();
    }
  }

  initLayoutObserver() {
    this._onWindowResize = () => {
      this.syncLayoutMetrics();
      requestAnimationFrame(() => this.syncLayoutMetrics());
    };
    window.addEventListener('resize', this._onWindowResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.layoutObserver = new ResizeObserver(() => this.syncLayoutMetrics());
      if (this.el?.dock) this.layoutObserver.observe(this.el.dock);
      if (this.el?.topbar) this.layoutObserver.observe(this.el.topbar);
      if (this.el?.spectatorBar) this.layoutObserver.observe(this.el.spectatorBar);
    }
  }

  syncLayoutMetrics() {
    if (!this.visible) return;
    const dockH = this.el?.dock?.getBoundingClientRect().height || 0;
    if (dockH > 0) {
      document.documentElement.style.setProperty('--gm-dock-h', `${Math.ceil(dockH)}px`);
    }
    const topbarH = Math.max(
      this.el?.topbar?.getBoundingClientRect().height || 0,
      this.el?.topbar?.offsetHeight || 0
    );
    if (topbarH > 0) {
      document.documentElement.style.setProperty('--gm-topbar-h', `${Math.ceil(topbarH)}px`);
    }
    const specVisible = this.el?.spectatorBar && !this.el.spectatorBar.classList.contains('hidden');
    const specH = specVisible ? Math.ceil(this.el.spectatorBar.getBoundingClientRect().height || 0) : 0;
    document.documentElement.style.setProperty('--gm-spec-bar-h', specH > 0 ? `${specH + 8}px` : '0px');
  }

  bindDelegatedEvents() {
    this.root.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const btn = e.target.closest('button');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.gmAct;
      if (!act || !GM_FAST_ACTS.has(act)) return;
      e.preventDefault();
      if (act === 'toggle-spec-pause') this.handlers.onToggleSpecPause?.();
      else if (act === 'cycle-spec-speed') this.handlers.onCycleSpecSpeed?.();
      else if (act === 'spec-takeover') this.handlers.onSpecTakeover?.();
      else if (act === 'spec-stop') this.handlers.onSpecStop?.();
    });

    this.root.addEventListener('click', (e) => {
      if (e.target === this.el?.modalLayer && this._isGuideModalShown) {
        this.handlers.onCloseGuide?.();
        return;
      }
      if (e.target === this.el?.savesLayer) {
        this.handlers.onCloseSaves?.();
        return;
      }
      const btn = e.target.closest('button');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.gmAct;
      const id = btn.dataset.gmId;
      const targetId = btn.dataset.gmTarget;
      const unitId = btn.dataset.gmUnit;
      if (!act || GM_FAST_ACTS.has(act)) return;

      if (act === 'undo-plan') {
        this.handlers.onUndoPlan?.();
      } else if (act === 'open-saves') {
        this.handlers.onOpenSaves?.();
      } else if (act === 'close-saves') {
        this.handlers.onCloseSaves?.();
      } else if (act === 'save-slot') {
        const input = this.el?.savesLayer?.querySelector(`input[data-gm-slot-label="${id}"]`);
        this.handlers.onSaveSlot?.(id, input ? input.value : '');
      } else if (act === 'load-slot') {
        this.handlers.onLoadSlot?.(id);
      } else if (act === 'delete-slot') {
        this.handlers.onDeleteSlot?.(id);
      } else if (act === 'tab') {
        this.dockTab = id;
        this.handlers.onRefresh?.();
      } else if (act === 'left-tab') {
        this.leftTab = id;
        this.handlers.onRefresh?.();
      } else if (act === 'ind-preset') {
        const preset = INDUSTRY_PRESETS.find((p) => p.id === id);
        if (preset) this.handlers.onIndustryPreset?.(preset.ammo, preset.equipment, preset.civil);
      } else if (act === 'bread-ration') {
        this.handlers.onSetBreadRation?.(id);
      } else if (act === 'vote-choice') {
        this.handlers.onSelectVoteChoice?.(id);
      } else if (act === 'vote-deal') {
        this.handlers.onApplyLobbyDeal?.(id);
      } else if (act === 'cast-vote') {
        this.handlers.onCastParliamentVote?.();
      } else if (act === 'dismiss-vote-result') {
        this.handlers.onDismissVoteResult?.();
      } else if (act === 'select-unit') {
        this.handlers.onSelectUnit?.(id);
      } else if (act === 'clear-unit-order') {
        this.handlers.onClearUnitOrder?.(id);
      } else if (act === 'pick-target') {
        const rect = btn.getBoundingClientRect();
        this.handlers.onGameTargetSelect?.(id, rect.left + rect.width * 0.5, rect.top);
      } else if (act === 'assign-tactic') {
        this.handlers.onAssignUnitOrder?.(unitId, id, targetId);
      } else if (act === 'close-tactic') {
        this.hideTacticPopover();
      } else if (act === 'project') {
        this.handlers.onToggleProject?.(id);
      } else if (act === 'branch') {
        this.handlers.onToggleBranch?.(id);
      } else if (act === 'emergency') {
        this.handlers.onToggleEmergency?.(id);
      } else if (act === 'open-archive') {
        this.archiveClearConfirm = false;
        this.handlers.onOpenArchive?.();
      } else if (act === 'close-archive') {
        this.archiveClearConfirm = false;
        this.handlers.onCloseArchive?.();
      } else if (act === 'clear-archive') {
        if (!this.archiveClearConfirm) {
          this.archiveClearConfirm = true;
          this.handlers.onRefresh?.();
        } else {
          this.archiveClearConfirm = false;
          this.handlers.onClearArchive?.();
        }
      } else if (act === 'open-doctrine-modal') {
        this.doctrineCollapsed = false;
        this.handlers.onOpenDoctrineModal?.();
      } else if (act === 'close-doctrine-modal') {
        this.handlers.onCloseDoctrineModal?.();
      } else if (act === 'collapse-doctrine') {
        this.doctrineCollapsed = true;
        this.handlers.onRefresh?.();
      } else if (act === 'expand-doctrine') {
        this.doctrineCollapsed = false;
        this.handlers.onRefresh?.();
      } else if (act === 'select-doctrine') {
        this.doctrineCollapsed = false;
        this.handlers.onSelectDoctrine?.(id);
      } else if (act === 'execute') {
        this.handlers.onExecuteTurn?.();
      } else if (act === 'clear-orders') {
        this.handlers.onClearOrders?.();
      } else if (act === 'toggle-popdots') {
        this.handlers.onTogglePopDots?.();
      } else if (act === 'toggle-sfx') {
        this.handlers.onToggleSfx?.();
      } else if (act === 'open-spec-setup') {
        this.handlers.onOpenSpecSetup?.();
      } else if (act === 'open-guide') {
        this.handlers.onOpenGuide?.();
      } else if (act === 'close-guide') {
        this.handlers.onCloseGuide?.();
      } else if (act === 'guide-tab') {
        this.guideTabIndex = Number(id) || 0;
        this.handlers.onRefresh?.();
      } else if (act === 'close-spec-setup') {
        this.handlers.onCloseSpecSetup?.();
      } else if (act === 'pick-spec-style') {
        this.handlers.onPickSpecStyle?.(id);
      } else if (act === 'pick-spec-diff') {
        this.handlers.onPickSpecDiff?.(id);
      } else if (act === 'start-spec-new') {
        this.handlers.onStartSpecNew?.();
      } else if (act === 'start-spec-takeover') {
        this.handlers.onStartSpecTakeover?.();
      } else if (act === 'restart-spec') {
        this.eventCollapsed = false;
        this.reportCollapsed = false;
        this.hideTacticPopover();
        this.handlers.onRestartSpec?.();
      } else if (act === 'skip-playback') {
        this.handlers.onSkipPlayback?.();
      } else if (act === 'toggle-report-collapse') {
        this.reportCollapsed = !this.reportCollapsed;
        this.handlers.onRefresh?.();
      } else if (act === 'dismiss-report') {
        this.reportCollapsed = false;
        this.handlers.onDismissReport?.();
      } else if (act === 'resolve-event') {
        this.eventCollapsed = false;
        this.handlers.onResolveEvent?.(id);
      } else if (act === 'collapse-event') {
        this.eventCollapsed = true;
        this.handlers.onRefresh?.();
      } else if (act === 'expand-event') {
        this.eventCollapsed = false;
        this.handlers.onRefresh?.();
      } else if (act === 'restart') {
        this.eventCollapsed = false;
        this.reportCollapsed = false;
        this.hideTacticPopover();
        this.handlers.onRestart?.(id || 'standard');
      } else if (act === 'continue-dual') {
        this.eventCollapsed = false;
        this.reportCollapsed = false;
        this.hideTacticPopover();
        this.handlers.onContinueDual?.();
      } else if (act === 'switch-diff') {
        this.eventCollapsed = false;
        this.reportCollapsed = false;
        this.hideTacticPopover();
        this.handlers.onRestart?.(id);
      } else if (act === 'exit-mode') {
        this.hideTacticPopover();
        this.handlers.onExitMode?.();
      } else if (act === 'focus-theater') {
        this.handlers.onFocusTheater?.(id);
      }
    });

    // 殷東三段滑桿拖曳：input 時原地更新 DOM 不重建整塊面板，避免中斷拖曳
    this.root.addEventListener('input', (e) => {
      const inp = e.target;
      if (!inp || !inp.matches('input[data-gm-ind]')) return;
      this.handlers.onIndustryInput?.(inp.dataset.gmInd, Number(inp.value));
    });
    this.root.addEventListener('change', (e) => {
      const inp = e.target;
      if (!inp || !inp.matches('input[data-gm-ind]')) return;
      this.handlers.onIndustryCommit?.();
    });

    // 底部戰區快選條支援垂直滾輪轉橫向捲動
    this.el?.dock?.addEventListener('wheel', (e) => {
      const strip = e.target?.closest?.('.gm-target-strip');
      if (!strip || strip.scrollWidth <= strip.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        strip.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    }, { passive: false });
  }

  show() {
    this.visible = true;
    this.root?.classList.remove('hidden');
    this.root?.setAttribute('aria-hidden', 'false');
    document.body.classList.add('game-mode-active');
    this.syncLayoutMetrics();
    requestAnimationFrame(() => this.syncLayoutMetrics());
  }

  hide() {
    this.visible = false;
    this.hideTacticPopover();
    this.setPlaybackBar(null);
    this.root?.classList.add('hidden');
    this.root?.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('game-mode-active');
    if (this.el?.toast) this.el.toast.classList.add('hidden');
  }

  showToast(msg) {
    if (!this.el?.toast || !msg) return;
    this.el.toast.textContent = msg;
    this.el.toast.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.el?.toast?.classList.add('hidden');
    }, 2500);
  }

  showTacticPopover(unitId, targetId, options, clientX, clientY, engine) {
    const pop = this.el?.tacticPopover;
    if (!pop || !options?.length) return;
    const uDef = UNIT_BY_ID[unitId];
    const targetName = engine.getLocationName(targetId);
    const currentOrder = engine.state.unitOrders[unitId];

    const buttonsHtml = options
      .map((opt) => {
        const active = currentOrder && currentOrder.action === opt.action && currentOrder.targetId === targetId;
        const pctCls = opt.winPct >= 70 ? 'high' : opt.winPct >= 45 ? 'mid' : 'low';
        const costParts = [];
        if (opt.oilCost) costParts.push(`油-${opt.oilCost}`);
        if (opt.ammoCost) costParts.push(`彈-${opt.ammoCost}`);
        if (opt.grainCost) costParts.push(`糧-${opt.grainCost}`);
        const misfirePct = opt.misfireRate ? Math.round(opt.misfireRate * 100) : 0;
        const misfireHint = misfirePct > 0
          ? (opt.action === 'siege'
            ? `⚠ 炸膛風險 ${misfirePct}%（觸發時削防減半、彈 -3、戰力 -10）`
            : `⚠ 炸膛風險 ${misfirePct}%（觸發時勝率 -15%、彈 -5、戰力 -14）`)
          : '';
        const keyFactors = (opt.factors || []).filter(
          (f) =>
            f.includes('哈根') ||
            f.includes('陸權鋼鐵') ||
            f.includes('遠洋破霧') ||
            f.includes('總體戰') ||
            f.includes('重砲預備') ||
            f.includes('商會黑市') ||
            f.includes('安西') ||
            f.includes('糧倉充裕') ||
            f.includes('糧食緊張') ||
            f.includes('飢荒') ||
            f.includes('惡性通膨') ||
            f.includes('兵源充沛') ||
            f.includes('兵員吃緊') ||
            f.includes('兵荒') ||
            f.includes('折界') ||
            f.includes('臨界量產') ||
            f.includes('兵源不足')
        );
        const extra = [opt.counterHint || opt.lootHint, ...keyFactors, misfireHint].filter(Boolean).join(' · ');
        return `
          <button type="button" class="gm-tac-btn ${active ? 'active' : ''}" data-gm-act="assign-tactic" data-gm-unit="${esc(unitId)}" data-gm-id="${esc(opt.action)}" data-gm-target="${esc(targetId)}">
            <div class="gm-tac-top">
              <span class="gm-tac-name">${esc(opt.name)}</span>
              <span class="gm-tac-pct mono ${pctCls}">${opt.action === 'siege' || opt.action === 'defend' || opt.action === 'redeploy' ? '必成' : `${opt.winPct}%`}</span>
            </div>
            <div class="gm-tac-meta mono">${esc(costParts.join(' · ') || '免耗')}${opt.estLossTroops ? ` · 損≈${opt.estLossTroops}萬` : ''}</div>
            ${extra ? `<div class="gm-tac-hint">${esc(extra)}</div>` : ''}
          </button>
        `;
      })
      .join('');

    pop.innerHTML = `
      <div class="gm-tac-head">
        <div>
          <span class="gm-tac-unit" style="color:${esc(uDef?.color || '#facc15')}">${esc(uDef?.shortName || unitId)}</span>
          <span class="muted"> → </span>
          <strong>${esc(targetName)}</strong>
        </div>
        <button type="button" class="gm-tac-close" data-gm-act="close-tactic" aria-label="關閉戰術條">✕</button>
      </div>
      <div class="gm-tac-list">${buttonsHtml}</div>
    `;
    pop.classList.remove('hidden');

    // 貼近游標／點擊處但確保不遮擋頂欄、左側面板與底部指令塢
    const w = 290;
    const estH = 60 + options.length * 64;
    const topSafe = Math.ceil((this.el?.topbar?.getBoundingClientRect().height || 84) + 18);
    const bottomSafe = Math.ceil((this.el?.dock?.getBoundingClientRect().height || 152) + 20);
    const x = Math.max(316, Math.min(window.innerWidth - w - 16, (clientX || window.innerWidth * 0.5) + 12));
    const y = Math.max(topSafe, Math.min(window.innerHeight - bottomSafe - estH, (clientY || window.innerHeight * 0.5) - estH * 0.45));
    pop.style.left = `${x}px`;
    pop.style.top = `${y}px`;
  }

  hideTacticPopover() {
    this.el?.tacticPopover?.classList.add('hidden');
  }

  setPlaybackBar(info) {
    const bar = this.el?.playbackBar;
    if (!bar) return;
    if (!info) {
      bar.classList.add('hidden');
      bar.innerHTML = '';
      return;
    }
    bar.classList.remove('hidden');
    bar.innerHTML = `
      <span class="gm-pb-dot"></span>
      <span class="gm-pb-text">${esc(info.text)} <span class="mono muted">(${info.index}/${info.total})</span></span>
      <button type="button" class="ctrl-btn small" data-gm-act="skip-playback">⏭ 跳過演出</button>
    `;
  }

  spawnFloatingTag(x, y, text, tone = 'amber') {
    const layer = this.el?.floatLayer;
    if (!layer || !text) return;
    const tag = document.createElement('div');
    tag.className = `gm-float-tag tone-${tone}`;
    tag.textContent = text;
    tag.style.left = `${Math.max(60, Math.min(window.innerWidth - 60, x))}px`;
    tag.style.top = `${Math.max(80, Math.min(window.innerHeight - 190, y))}px`;
    layer.appendChild(tag);
    setTimeout(() => {
      tag.remove();
    }, 1550);
  }

  formatGameTooltip(hit, engine, selectedUnitId = null) {
    if (!hit || !engine) return '';
    const vis = engine.getVisualState(selectedUnitId);

    if (hit.type === 'gameUnit') {
      const u = vis.units.find((x) => x.id === hit.unitId);
      if (!u) return '';
      const ordTxt = u.order
        ? `${TACTIC_BY_ID[u.order.action]?.shortName || u.order.action} → ${engine.getLocationName(u.order.targetId)}`
        : '本季尚未指派指令';
      return `
        <div class="tt-title" style="color:${esc(u.color)}">${esc(u.name)}</div>
        <div class="tt-meta">${esc(u.roleLabel)} · 駐地：${esc(u.locationName)} · 戰力 ${u.strength}/100</div>
        <div class="tt-meta" style="color:#cbd5e1">${esc(u.trait)}</div>
        <div class="tt-meta" style="color:#fde047;margin-top:3px">${esc(ordTxt)}${u.selected ? '（再點可原地駐防／整補）' : '（點擊選取）'}</div>
      `;
    }

    if (hit.type === 'gameEnemyIntent') {
      const it = vis.enemyIntents.find((x) => x.id === hit.intentId);
      if (!it) return '';
      const dmg = [];
      if (it.damage?.oil) dmg.push(`油-${it.damage.oil}`);
      if (it.damage?.grain) dmg.push(`糧-${it.damage.grain}`);
      if (it.damage?.ammo) dmg.push(`彈-${it.damage.ammo}`);
      if (it.damage?.stability) dmg.push(`穩-${it.damage.stability}`);
      if (it.damage?.troops) dmg.push(`損${it.damage.troops}萬`);
      if (it.damage?.magicThreat) dmg.push(`四代+${it.damage.magicThreat}%`);
      const stCol = it.countered ? '#4ade80' : it.suppressed ? '#facc15' : '#fb7185';
      return `
        <div class="tt-title" style="color:${stCol}">⚠ ${esc(it.label)}</div>
        <div class="tt-meta">${esc(it.faction)} → ${esc(engine.getLocationName(it.targetId))}</div>
        <div class="tt-meta">預計衝擊：${esc(dmg.join(' / '))}</div>
        <div class="tt-meta" style="color:${stCol};font-weight:700">狀態：${esc(it.statusLabel)}${it.reason ? `（${esc(it.reason)}）` : ''}</div>
      `;
    }

    if (hit.type !== 'gameTheater') return '';
    if (HOME_ANCHORS[hit.theaterId]) {
      const h = HOME_ANCHORS[hit.theaterId];
      return `
        <div class="tt-title">${esc(h.name)}</div>
        <div class="tt-meta">本土集結錨點（調防整補 +24 戰力／可駐防攔截）</div>
      `;
    }

    const t = vis.theaters.find((x) => x.id === hit.theaterId);
    if (!t) return '';
    const statusMap = {
      controlled: '已佔領（己方控制）',
      siege: '圍城中（待終局爆破）',
      planned: '已排入本季指令',
      underAttack: '曾遭敵軍反撲',
      reachable: selectedUnitId ? '選中軍團可觸達' : '可進攻目標',
      locked: '尚未連通前置戰區'
    };
    const yieldParts = [];
    if (t.yields?.oil) yieldParts.push(`油 +${t.yields.oil}/季`);
    if (t.yields?.grain) yieldParts.push(`糧 +${t.yields.grain}/季`);
    if (t.yields?.ammo) yieldParts.push(`彈 +${t.yields.ammo}/季`);
    if (t.yields?.stability) yieldParts.push(`穩 +${t.yields.stability}/季`);
    if (t.id === 'alvia') yieldParts.push('四代增速 -1.5%');
    if (t.id === 'sefir') yieldParts.push('索菲維亞 +16%');
    if (t.id === 'sofiavia') yieldParts.push('四代威脅歸零');
    if (t.id === 'alka') yieldParts.push('切斷農帕西援・索菲維亞防禦 -24');
    if (t.id === 'vyat') yieldParts.push('解除西俄霜族游擊');
    if (t.id === 'klaiped') yieldParts.push('四代增速減半');
    if (t.id === 'sarato') yieldParts.push('瓦解農帕・雙都征服關鍵');
    if (t.id === 'valen_virot') yieldParts.push('南翼包抄薩拉托');
    if (t.id === 'malvi') yieldParts.push('重啟外海油彈航道');

    const statusTags = [];
    if (t.softened > 0) statusTags.push(`已削防 +${t.softened}%`);
    if (t.cutOff) statusTags.push('斷補');
    if (t.unsupplied && t.status === 'controlled') statusTags.push('補給受阻');
    if (t.status === 'controlled' && (t.raidHits || 0) >= 1) statusTags.push(`防線動搖 ${t.raidHits}/2`);

    const shakenHtml = t.status === 'controlled' && (t.raidHits || 0) >= 1
      ? `<div class="tt-meta" style="color:#fb923c;font-weight:700;margin-top:3px">⚠ 防線動搖 (${t.raidHits}/2)：請駐防、炸橋或派軍留守，否則下季遭反推恐失守！</div>`
      : '';

    let previewHtml = '';
    if (t.preview) {
      const p = t.preview;
      const col = p.winPct >= 70 ? '#4ade80' : p.winPct >= 45 ? '#facc15' : '#f87171';
      previewHtml = `<div class="tt-meta" style="color:${col};margin-top:3px">點擊開啟戰術選擇（${esc(p.name)} 約 ${p.winPct}%）</div>`;
    } else if (t.status !== 'controlled' && (t.visualState === 'locked' || (selectedUnitId && !t.reachableForSelected))) {
      const reason = t.unreachableReason || engine.getUnreachableReason(t.id, selectedUnitId);
      previewHtml = `<div class="tt-meta" style="color:#fbbf24;margin-top:3px">⚠ ${esc(reason)}</div>`;
    } else if (!selectedUnitId) {
      previewHtml = `<div class="tt-meta" style="color:#93c5fd;margin-top:3px">請先選取一支己方軍團棋子再點擊目標</div>`;
    }

    return `
      <div class="tt-title">${esc(t.name)}</div>
      <div class="tt-meta">${esc(statusMap[t.visualState] || '')}${statusTags.length ? ` · ${esc(statusTags.join(' / '))}` : ''}</div>
      ${yieldParts.length ? `<div class="tt-meta" style="color:#fde68a">產出：${esc(yieldParts.join('・'))}</div>` : ''}
      ${shakenHtml}
      ${previewHtml}
    `;
  }

  render(engine, uiState = {}) {
    if (!this.root || !engine) return;
    const s = engine.state;
    const income = engine.computeQuarterlyIncome();
    const cost = engine.getPlannedCostSummary();
    const vis = engine.getVisualState(uiState.selectedUnitId || null, {
      showPopDots: uiState.showPopDots
    });
    const currentEvent = engine.getCurrentEvent();

    if (currentEvent && currentEvent.id !== this.lastRenderedEventId) {
      this.eventCollapsed = false;
      this.lastRenderedEventId = currentEvent.id;
    } else if (!currentEvent) {
      this.lastRenderedEventId = null;
    }

    this.renderTopbar(s, income, cost, uiState, engine);
    this.renderSpectatorBar(s, uiState);
    this.renderLeftPanel(s, vis, income, engine, uiState);
    this.renderDock(s, vis, cost, engine, Boolean(currentEvent), uiState);
    this.renderReportBar(s, uiState);
    this.renderModal(s, currentEvent, engine, uiState);
    this.renderSavesModal(uiState);
    this.syncLayoutMetrics();
  }

  renderSavesModal(uiState = {}) {
    const layer = this.el?.savesLayer;
    if (!layer) return;
    if (!uiState.savesOpen) {
      layer.classList.add('hidden');
      layer.innerHTML = '';
      return;
    }
    const slots = uiState.saveSlots || [];
    const canSave = !uiState.directorSpecActive && !uiState.isPlayingTurn;
    const desktopBadge = isDesktopSaveAvailable()
      ? '<span class="save-desk-badge">🖥 本機磁碟同步</span>'
      : '<span class="save-desk-badge web">🌐 瀏覽器存檔</span>';
    const rowsHtml = slots.map((slot) => `
      <div class="save-slot-row ${slot.exists ? 'filled' : 'empty'}">
        <div class="save-slot-head">
          <span class="save-slot-tag">${slot.isAuto ? 'AUTO' : esc(slot.defaultName)}</span>
          ${slot.isAuto
            ? `<strong class="save-slot-name">${esc(slot.label)}</strong>`
            : `<input type="text" class="save-slot-input" data-gm-slot-label="${esc(slot.slotId)}" value="${esc(slot.label)}" maxlength="28" placeholder="${esc(slot.defaultName)}" />`}
          <span class="save-slot-time mono">${slot.exists ? esc(formatSaveTimestamp(slot.savedAt)) : '空槽位'}</span>
        </div>
        <div class="save-slot-meta">${slot.exists ? esc(slot.summary || '總署長存檔') : '尚無存檔資料'}</div>
        <div class="save-slot-actions">
          ${!slot.isAuto ? `<button type="button" class="ctrl-btn small" data-gm-act="save-slot" data-gm-id="${esc(slot.slotId)}" ${!canSave ? 'disabled' : ''}>💾 儲存</button>` : ''}
          <button type="button" class="gm-mini-toggle ${slot.exists ? 'active' : ''}" data-gm-act="load-slot" data-gm-id="${esc(slot.slotId)}" ${!slot.exists ? 'disabled' : ''}>▶ 讀取</button>
          <button type="button" class="ctrl-btn small" data-gm-act="delete-slot" data-gm-id="${esc(slot.slotId)}" ${!slot.exists ? 'disabled' : ''}>刪除</button>
        </div>
      </div>
    `).join('');

    layer.classList.remove('hidden');
    layer.innerHTML = `
      <section class="panel save-slots-modal">
        <header class="save-modal-head">
          <div>
            <div class="gm-m-code mono">DIRECTOR SAVE MANAGER · v7.5 ${desktopBadge}</div>
            <h2 class="gm-m-title" style="margin:2px 0 0">總署長多槽存／讀檔管理</h2>
          </div>
          <button type="button" class="ctrl-btn small" data-gm-act="close-saves">關閉 ✕</button>
        </header>
        <div class="save-slots-list">${rowsHtml}</div>
      </section>
    `;
  }

  _ensureSpectatorBarDom() {
    const bar = this.el?.spectatorBar;
    if (!bar) return null;
    if (!this._specBarEls || !bar.firstElementChild) {
      bar.innerHTML = `
        <div class="gm-sb-info">
          <span class="gm-sb-dot"></span>
          <span class="gm-sb-text"><strong class="gm-sb-title"></strong> · <span class="gm-sb-detail"></span></span>
        </div>
        <div class="gm-sb-actions">
          <button type="button" class="gm-sb-btn" data-gm-act="toggle-spec-pause" title="暫停／繼續 AI 推演 (Space)">⏸ 暫停</button>
          <button type="button" class="gm-sb-btn speed" data-gm-act="cycle-spec-speed" title="切換推演速度 1× / 2× / 4×">速度 1×</button>
          <button type="button" class="gm-sb-btn takeover" data-gm-act="spec-takeover" title="關閉 AI 代打並立即接管目前這局">🖐 接管指揮</button>
          <button type="button" class="gm-sb-btn stop" data-gm-act="spec-stop" title="結束觀戰並回復原本進度">⏹ 結束觀戰</button>
        </div>
      `;
      this._specBarEls = {
        dot: bar.querySelector('.gm-sb-dot'),
        title: bar.querySelector('.gm-sb-title'),
        detail: bar.querySelector('.gm-sb-detail'),
        pauseBtn: bar.querySelector('[data-gm-act="toggle-spec-pause"]'),
        speedBtn: bar.querySelector('[data-gm-act="cycle-spec-speed"]')
      };
    }
    return this._specBarEls;
  }

  renderSpectatorBar(s, uiState = {}) {
    const bar = this.el?.spectatorBar;
    if (!bar) return;
    if (!uiState.directorSpecActive || s.ending) {
      bar.classList.add('hidden');
      return;
    }
    const els = this._ensureSpectatorBarDom();
    const paused = Boolean(uiState.directorSpecPaused);
    const speed = uiState.directorSpecSpeed || 1;
    const docMeta = uiState.directorSpecResolvedDoctrine
      ? RULING_DOCTRINE_BY_ID[uiState.directorSpecResolvedDoctrine]
      : null;
    const styleLabel = docMeta?.shortName || DIRECTOR_AI_STYLE_BY_ID[uiState.directorSpecStyle]?.shortLabel || '隨機';
    const statusTxt = uiState.directorSpecStatus || '準備排程本季內政與軍團…';
    bar.classList.remove('hidden');
    bar.classList.toggle('is-paused', paused);
    if (els) {
      els.dot?.classList.toggle('paused', paused);
      if (els.title) {
        els.title.textContent = `${paused ? '⏸ AI 推演已暫停' : '👁 AI 推演中'}（${styleLabel}）`;
      }
      if (els.detail) els.detail.textContent = statusTxt;
      if (els.pauseBtn) {
        els.pauseBtn.classList.toggle('resume', paused);
        els.pauseBtn.textContent = paused ? '▶ 繼續' : '⏸ 暫停';
      }
      if (els.speedBtn) els.speedBtn.textContent = `速度 ${speed}×`;
    }
  }

  // 滑桿拖曳時原地更新殷東產能 UI、頂欄收支預覽與工程造價（不銷毀 slider 元素）
  updateIndustryLive(engine, uiState = {}) {
    if (!this.el?.left || !engine) return;
    const s = engine.state;
    const income = engine.computeQuarterlyIncome();
    const cost = engine.getPlannedCostSummary();
    const vis = engine.getVisualState(uiState.selectedUnitId || null, {
      showPopDots: uiState.showPopDots
    });
    const ind = income.industryMod.industry;

    for (const sec of INDUSTRY_SECTORS) {
      const val = ind[sec.id] ?? 0;
      const inp = this.el.left.querySelector(`input[data-gm-ind="${sec.id}"]`);
      if (inp && Number(inp.value) !== val) inp.value = String(val);
      const valEl = this.el.left.querySelector(`[data-gm-ind-val="${sec.id}"]`);
      if (valEl) valEl.textContent = `${val}%`;
      const segEl = this.el.left.querySelector(`[data-gm-ind-seg="${sec.id}"]`);
      if (segEl) segEl.style.width = `${val}%`;
    }

    const fxEl = this.el.left.querySelector('#gm-ind-effects');
    if (fxEl) fxEl.innerHTML = this._buildIndustryEffectsHtml(income);

    this.renderTopbar(s, income, cost, uiState, engine);
    this.renderDock(s, vis, cost, engine, Boolean(engine.getCurrentEvent()), uiState);
    this.syncLayoutMetrics();
  }

  _buildIndustryEffectsHtml(income) {
    const mod = income.industryMod;
    const misfirePct = Math.round(mod.misfireRate * 100);
    const chips = [];
    chips.push(
      `<span class="gm-fx-chip ${mod.ammoDelta >= 0 ? 'good' : 'warn'}">彈藥 ${fmtSigned(mod.ammoDelta)}/季</span>`
    );
    chips.push(
      `<span class="gm-fx-chip ${misfirePct >= 25 ? 'bad' : misfirePct > 0 ? 'warn' : 'good'}">炸膛 ${misfirePct}%</span>`
    );
    if (mod.discountPct > 0) {
      chips.push(`<span class="gm-fx-chip good">工程油彈 -${mod.discountPct}%</span>`);
    } else if (mod.discountPct < 0) {
      chips.push(`<span class="gm-fx-chip bad">工程油彈 +${Math.abs(mod.discountPct)}%</span>`);
    }
    if (mod.equipmentCombatBonus > 0) {
      chips.push(`<span class="gm-fx-chip good">攻堅 +${mod.equipmentCombatBonus}%</span>`);
    }
    if (mod.oilDelta < 0) {
      chips.push(`<span class="gm-fx-chip bad">額外耗油 ${mod.oilDelta}/季</span>`);
    }
    if (mod.stabilityDelta !== 0) {
      chips.push(`<span class="gm-fx-chip ${mod.stabilityDelta > 0 ? 'good' : 'bad'}">維修穩定 ${fmtSigned(mod.stabilityDelta)}/季</span>`);
    }
    const infPct = Math.round((income.inflationMult - 1) * 100);
    chips.push(`<span class="gm-fx-chip ${infPct >= 18 ? 'warn' : ''}">通膨 +${infPct}%/季</span>`);
    return chips.join('');
  }

  renderTopbar(s, income, cost, uiState, engine = null) {
    const makeGauge = (label, value, delta, plannedSpend, tone, opts = {}) => {
      const pct = Math.max(0, Math.min(100, Math.round(value)));
      const danger = opts.reverse ? pct >= 70 : pct <= (opts.dangerAt ?? 15);
      const valText = opts.masked ? '未公開' : opts.suffix ? `${pct}${opts.suffix}` : String(pct);
      const deltaText = opts.masked
        ? ''
        : `<span class="gm-g-delta ${delta > 0 ? (opts.reverse ? 'bad' : 'good') : delta < 0 ? (opts.reverse ? 'good' : 'bad') : ''}">${fmtSigned(delta)}/季</span>`;
      const spendText = !opts.masked && plannedSpend > 0
        ? `<span class="gm-g-spend">-${plannedSpend}</span>`
        : '';
      const stageTag = !opts.masked && opts.stageLabel
        ? `<span class="gm-magic-stage-tag tone-${esc(opts.stageTone || 'warn')}">${esc(opts.stageLabel)}</span>`
        : '';
      return `
        <div class="gm-gauge ${danger ? 'danger' : ''}" ${opts.title ? `title="${esc(opts.title)}"` : ''}>
          <div class="gm-g-head">
            <span class="gm-g-label">${esc(label)}</span>
            <span class="gm-g-val mono">${esc(valText)}</span>
          </div>
          <div class="gm-g-track">
            <span class="gm-g-fill tone-${tone}" style="width:${opts.masked ? 0 : pct}%"></span>
          </div>
          <div class="gm-g-foot mono">${deltaText}${spendText}${stageTag}</div>
        </div>
      `;
    };

    const magicLabel = s.theaters.sofiavia?.status === 'controlled' ? '四代(已除)' : '四代進度';
    const turnPct = Math.round((s.turn / s.maxTurns) * 100);
    const popOn = uiState.showPopDots !== false;
    const sfxMuted = Boolean(uiState.sfxMuted);
    const docMeta = s.doctrine ? RULING_DOCTRINE_BY_ID[s.doctrine] : null;
    const docBadgeHtml = docMeta
      ? `<span class="gm-doc-tag" style="color:${esc(docMeta.color)}">${esc(docMeta.shortName)}</span>`
      : `<span class="gm-doc-tag muted">待定流派</span>`;
    const strikeAt = engine ? engine.getStrikeThreshold() : (s.doctrine === 'doc_chamber' ? 15 : 25);
    const grainStatus = income.grainStatus || engine?.getGrainStatus?.();
    const magicStage = income.magicStage || engine?.getMagicThreatStage?.();
    const showMagicStage =
      Boolean(s.magicThreatRevealed) &&
      s.theaters.sofiavia?.status !== 'controlled' &&
      magicStage &&
      magicStage.stage >= 1;
    const grainFootLabel = grainStatus && (grainStatus.tier === 'famine' || grainStatus.tier === 'tight' || grainStatus.tier === 'abundant')
      ? grainStatus.shortLabel
      : '';
    const grainTitle = grainStatus
      ? `${grainStatus.desc}｜野戰軍口糧 -${income.armyGrainDrain || 0} / 佔領補給 -${income.occGrainDrain || 0}`
      : '';
    const magicTitle = magicStage ? magicStage.desc : '';

    const isInferno = s.difficulty === 'inferno';
    this.el.topbar.classList.toggle('is-inferno', isInferno);
    const diffLabel = GAME_DIFFICULTIES[s.difficulty]?.label || '標準參謀';
    const diffBadgeHtml = isInferno
      ? `<span class="gm-diff-badge is-inferno">🔥 ${esc(diffLabel)}</span>`
      : esc(diffLabel);

    this.el.topbar.innerHTML = `
      <div class="gm-turn-box">
        <div class="gm-turn-kicker mono">v5.5 · ${diffBadgeHtml} · ${docBadgeHtml}</div>
        <div class="gm-turn-title mono gm-turn-title-flag">${renderFlagHtml('lianggusi', { size: 'xs' })}<span>${esc(formatTurnLabel(s.turn))} <span class="muted">/ 24</span></span></div>
        <div class="gm-turn-bar"><span style="width:${turnPct}%"></span></div>
      </div>
      <div class="gm-gauges">
        ${makeGauge('機動原油', s.oil, income.oil, cost.oil, 'oil', { dangerAt: 15 })}
        ${makeGauge('全國存糧', s.grain, income.grain, cost.grain, 'grain', {
          dangerAt: 24,
          stageLabel: grainFootLabel,
          stageTone: grainStatus?.tone === 'good' ? 'good' : (grainStatus?.tone === 'danger' ? 'danger' : 'warn'),
          title: grainTitle
        })}
        ${makeGauge('硝石彈藥', s.ammo, income.ammo, cost.ammo, 'ammo', { dangerAt: 18 })}
        ${makeGauge('國內穩定', s.stability, income.stability, cost.stability, 'stability', { dangerAt: strikeAt })}
        ${makeGauge(magicLabel, s.magicThreat, income.magicThreat, 0, 'magic', {
          reverse: true,
          suffix: '%',
          masked: !s.magicThreatRevealed && s.theaters.sofiavia?.status !== 'controlled',
          stageLabel: showMagicStage ? magicStage.shortLabel : '',
          stageTone: showMagicStage ? magicStage.tone : 'warn',
          title: s.magicThreatRevealed ? magicTitle : '尚待情報解密'
        })}
      </div>
      <div class="gm-top-toggles">
        <button type="button" class="gm-mini-toggle" data-gm-act="open-saves" title="開啟總署長多槽存／讀檔管理">💾 存檔</button>
        <button type="button" class="gm-mini-toggle gm-spec-launch-btn ${uiState.directorSpecActive ? 'spec-active' : ''}" data-gm-act="open-spec-setup" title="開啟總署長 AI 自動推演觀戰設定">👁 AI 觀戰</button>
        <button type="button" class="gm-mini-toggle gm-guide-btn ${uiState.guideOpen ? 'active' : ''}" data-gm-act="open-guide" title="開啟總署長新手指引 (H)">？指引</button>
        <button type="button" class="gm-mini-toggle ${popOn ? 'active' : ''}" data-gm-act="toggle-popdots" title="切換 3D 紫點人口連動（隨死難熄滅）">紫點 ${popOn ? '開' : '關'}</button>
        <button type="button" class="gm-mini-toggle ${!sfxMuted ? 'active' : ''}" data-gm-act="toggle-sfx" title="切換離線 Web Audio 合成音效">${sfxMuted ? '🔇 靜音' : '🔊 音效'}</button>
      </div>
    `;
  }

  renderLeftPanel(s, vis, income, engine, uiState = {}) {
    const controlledCount = vis.theaters.filter((t) => t.status === 'controlled').length;
    const nitrogenDone = (s.projects.nitrogen_proj || 0) >= 2;
    const diffOrder = ['standard', 'iron', 'inferno'];
    const curDiffIdx = Math.max(0, diffOrder.indexOf(s.difficulty));
    const nextDiffId = diffOrder[(curDiffIdx + 1) % diffOrder.length];
    const nextDiffMeta = GAME_DIFFICULTIES[nextDiffId];
    const ind = income.industryMod.industry;
    const ration = BREAD_RATION_BY_ID[s.breadRation] || BREAD_RATION_BY_ID.standard;
    const archive = uiState.archive;
    const achCount = archive?.achievements ? Object.keys(archive.achievements).length : 0;
    const docMeta = s.doctrine ? RULING_DOCTRINE_BY_ID[s.doctrine] : null;
    const civilCap = engine ? engine.getCivilIndustryCap() : 100;
    const strikeThresh = engine ? engine.getStrikeThreshold() : 25;
    const diffBarHtml = `
      <div class="gm-diff-bar" role="group" aria-label="難度切換">
        ${diffOrder.map((did) => {
          const df = GAME_DIFFICULTIES[did];
          const active = s.difficulty === did;
          const isInf = did === 'inferno';
          return `<button type="button" class="gm-diff-pill ${active ? 'active' : ''} ${isInf ? 'is-inferno' : ''}" data-gm-act="switch-diff" data-gm-id="${did}" ${active ? 'disabled aria-current="true"' : ''} title="${esc(df.desc)}">${isInf ? '🔥 ' : ''}${esc(df.label)}</button>`;
        }).join('')}
      </div>
    `;

    const tabsHtml = `
      <div class="gm-left-head">
        <div>
          <div class="gm-kicker mono">${this.leftTab === 'domestic' ? 'DOMESTIC & DOCTRINE' : 'ENEMY INTENTS & LEDGER'}</div>
          <h2 class="gm-left-title">${this.leftTab === 'domestic' ? '總署內政與流派' : '敵軍預警與帳本'}</h2>
        </div>
        <div class="gm-left-head-actions">
          <button type="button" class="ctrl-btn small gm-archive-btn" data-gm-act="open-archive" title="開啟跨局總署檔案館（${ENDING_LIST.length} 結局＋${ARCHIVE_ACHIEVEMENTS.length} 勳章）">🏆 ${achCount}/${ARCHIVE_ACHIEVEMENTS.length}</button>
          <button type="button" class="ctrl-btn small ${nextDiffId === 'inferno' ? 'gm-inferno-btn' : ''}" data-gm-act="switch-diff" data-gm-id="${nextDiffId}" title="切換難度至「${esc(nextDiffMeta.label)}」並重新開局">${nextDiffId === 'inferno' ? '🔥切煉獄' : `切${esc(nextDiffMeta.label.slice(0, 2))}`}</button>
        </div>
      </div>
      ${diffBarHtml}
      <div class="gm-left-tabs">
        <button type="button" class="gm-ltab-btn ${this.leftTab === 'war' ? 'active' : ''}" data-gm-act="left-tab" data-gm-id="war">戰況帳本</button>
        <button type="button" class="gm-ltab-btn ${this.leftTab === 'domestic' ? 'active' : ''}" data-gm-act="left-tab" data-gm-id="domestic">總署內政</button>
      </div>
    `;

    if (this.leftTab === 'domestic') {
      const specLocked = Boolean(uiState.directorSpecActive);
      const specDis = specLocked ? 'disabled' : '';
      const doctrineSecHtml = docMeta
        ? `
          <div class="gm-doc-active-card" style="border-left-color:${esc(docMeta.color)}">
            <div class="gm-doc-ac-head">
              <strong style="color:${esc(docMeta.color)}">${esc(docMeta.name)}</strong>
              <span class="mono gm-cap-badge">已鎖定</span>
            </div>
            <div class="gm-doc-ac-line"><b>優勢：</b>${esc(docMeta.passiveSummary)}</div>
            <div class="gm-doc-ac-line warn"><b>代價：</b>${esc(docMeta.costSummary)}</div>
          </div>
        `
        : `
          <div class="gm-doc-mini-grid">
            ${RULING_DOCTRINES.map((d) => `
              <button type="button" class="gm-doc-mini-btn" style="border-left-color:${esc(d.color)}" data-gm-act="select-doctrine" data-gm-id="${esc(d.id)}" title="${esc(d.passiveSummary)}｜代價：${esc(d.costSummary)}" ${specDis}>
                <strong style="color:${esc(d.color)}">${esc(d.shortName)}</strong>
                <span>${esc(d.leader)}</span>
              </button>
            `).join('')}
          </div>
          <button type="button" class="gm-preset-btn" data-gm-act="open-doctrine-modal" ${specDis}>📖 開啟四派系流派完整對比</button>
        `;

      const stackBar = INDUSTRY_SECTORS.map(
        (sec) => `<span data-gm-ind-seg="${sec.id}" style="width:${ind[sec.id]}%;background:${sec.color}" title="${esc(sec.name)} ${ind[sec.id]}%"></span>`
      ).join('');

      const slidersHtml = INDUSTRY_SECTORS.map(
        (sec) => {
          const maxVal = sec.id === 'civil' ? civilCap : 100;
          const capBadge = sec.id === 'civil' && civilCap < 100 ? `<span class="gm-cap-badge">上限 ${civilCap}%</span>` : '';
          return `
        <label class="gm-ind-row">
          <div class="gm-ind-row-head">
            <span><i class="gm-ind-dot" style="background:${sec.color}"></i>${esc(sec.name)}${capBadge}</span>
            <strong class="mono" data-gm-ind-val="${sec.id}">${ind[sec.id]}%</strong>
          </div>
          <input type="range" class="gm-ind-slider" data-gm-ind="${sec.id}" min="0" max="${maxVal}" step="1" value="${ind[sec.id]}" style="accent-color:${sec.color}" ${specDis} />
        </label>`;
        }
      ).join('');

      const presetsHtml = INDUSTRY_PRESETS.map(
        (p) => `<button type="button" class="gm-preset-btn" data-gm-act="ind-preset" data-gm-id="${esc(p.id)}" ${specDis}>${esc(p.label)}</button>`
      ).join('');

      const rationsHtml = BREAD_RATIONS.map((r) => {
        const active = s.breadRation === r.id;
        return `
          <button type="button" class="gm-ration-btn ${active ? 'active' : ''} tone-${esc(r.id)}" data-gm-act="bread-ration" data-gm-id="${esc(r.id)}" title="${esc(r.summary)}" ${specDis}>
            <span class="gm-rb-name">${esc(r.shortLabel)}</span>
            <span class="gm-rb-sub mono">${r.grainDelta === 0 ? '中性' : `糧${fmtSigned(r.grainDelta)} 穩${fmtSigned(r.stabilityDelta)}`}</span>
          </button>
        `;
      }).join('');

      const seats = s.parliament?.seats || {};
      const trust = s.parliament?.trust || {};
      const seatBar = FACTIONS_DATA.map((f) => {
        const st = seats[f.id] || 0;
        const pct = (st / PARLIAMENT_TOTAL_SEATS) * 100;
        return `<span style="width:${pct}%;background:${f.color}" title="${esc(f.name)} ${st} 席"></span>`;
      }).join('');

      const factionCards = FACTIONS_DATA.map((f) => {
        const st = seats[f.id] || 0;
        const tr = trust[f.id] ?? f.initialTrust;
        return `
          <div class="gm-fac-row">
            <div class="gm-fac-top">
              <span><i class="gm-ind-dot" style="background:${f.color}"></i>${esc(f.shortName)} <span class="gm-fac-leader">${esc(f.leader)}</span></span>
              <span class="mono gm-fac-seats">${st} 席</span>
            </div>
            <div class="gm-fac-trust">
              <span class="gm-fac-tlb">信任</span>
              <div class="gm-fac-tbar"><span style="width:${tr}%;background:${f.color}"></span></div>
              <span class="mono gm-fac-tvl">${tr}</span>
            </div>
          </div>
        `;
      }).join('');

      this.el.left.innerHTML = `
        ${tabsHtml}
        <div class="gm-dom-scroll">
          <section class="gm-dom-sec">
            <div class="gm-dom-head">
              <span>執政流派（每局 4 選 1）</span>
              <span class="mono muted">${docMeta ? esc(docMeta.shortName) : 'Y1 Q3 必選'}</span>
            </div>
            ${doctrineSecHtml}
          </section>

          <section class="gm-dom-sec">
            <div class="gm-dom-head">
              <span>殷東工業產能分配</span>
              <span class="mono muted">鎖定 100%</span>
            </div>
            <div class="gm-ind-stack">${stackBar}</div>
            <div class="gm-ind-list">${slidersHtml}</div>
            <div class="gm-preset-row">${presetsHtml}</div>
            <div id="gm-ind-effects" class="gm-fx-row">${this._buildIndustryEffectsHtml(income)}</div>
          </section>

          <section class="gm-dom-sec">
            <div class="gm-dom-head">
              <span>雙子星麵包配給</span>
              <span class="mono muted">${esc(ration.shortLabel)}</span>
            </div>
            <div class="gm-ration-grid">${rationsHtml}</div>
            <div class="gm-ration-note">${esc(ration.summary)}</div>
          </section>

          <section class="gm-dom-sec">
            <div class="gm-dom-head">
              <span>二納市議會席次</span>
              <span class="mono muted">160 席 · 過半 81</span>
            </div>
            <div class="gm-seat-bar">${seatBar}</div>
            <div class="gm-fac-list">${factionCards}</div>
          </section>
        </div>
      `;
      return;
    }

    const intentHtml = vis.enemyIntents.length === 0
      ? '<div class="gm-intent-empty">本季暫無敵軍預告反撲。</div>'
      : vis.enemyIntents
          .map((it) => {
            const cls = it.countered
              ? 'countered'
              : it.suppressed
                ? 'suppressed'
                : 'active';
            const badge = it.countered
              ? (it.mode === 'sabotaged' ? '✕ 斷援失效' : '🛡 已攔截')
              : it.suppressed
                ? '⊘ 圍城壓制'
                : '⚠ 未反制';
            const dmg = [];
            if (it.damage?.oil) dmg.push(`油-${it.damage.oil}`);
            if (it.damage?.grain) dmg.push(`糧-${it.damage.grain}`);
            if (it.damage?.ammo) dmg.push(`彈-${it.damage.ammo}`);
            if (it.damage?.stability) dmg.push(`穩-${it.damage.stability}`);
            if (it.damage?.troops) dmg.push(`損${it.damage.troops}萬`);
            if (it.damage?.magicThreat) dmg.push(`四代+${it.damage.magicThreat}%`);
            return `
              <button type="button" class="gm-intent-card ${cls}" data-gm-act="focus-theater" data-gm-id="${esc(it.targetId)}">
                <div class="gm-ic-top">
                  <span class="gm-ic-name">${esc(it.label)}</span>
                  <span class="gm-ic-badge">${esc(badge)}</span>
                </div>
                <div class="gm-ic-meta mono">${esc(dmg.join(' '))}${it.reason ? ` · ${esc(it.reason)}` : ''}</div>
              </button>
            `;
          })
          .join('');

    const grainSt = income.grainStatus || engine?.getGrainStatus?.();
    const infTier = income.inflationTier || engine?.getInflationTier?.();
    const mpSt = income.manpowerStatus || engine?.getManpowerStatus?.();
    const magicSt = income.magicStage || engine?.getMagicThreatStage?.();

    const alerts = [];
    if (s.difficulty === 'inferno') {
      const osvDone = s.theaters.osviren?.status === 'controlled';
      const sarDone = s.theaters.sarato?.status === 'controlled';
      alerts.push({
        tone: 'inferno',
        text: `🔥 煉獄 1v15（限 24 季雙都）：奧斯維倫 ${osvDone ? '✓已陷' : '未陷'} ／ 薩拉托 ${sarDone ? '✓已陷' : '未陷'}`
      });
    }
    if (!nitrogenDone && s.turn <= 8) {
      alerts.push({ tone: 'amber', text: `⚠ Y2 Q4（剩 ${Math.max(0, 8 - s.turn + 1)} 季）硝石枯竭，請推進「特一號固氮」。` });
    } else if (s.flags.nitrogenDepleted && !nitrogenDone) {
      alerts.push({ tone: 'red', text: '✖ 硝石已枯竭！彈藥與攻堅重挫！' });
    }
    if (s.grain < 10) {
      alerts.push({ tone: 'red', text: `✖ 飢荒紅線（糧 ${Math.round(s.grain)}）：攻城 -18%、禁整補回血、全軍戰力 -${s.grain <= 0 ? 10 : 6}/季${s.grain <= 0 ? '、穩 -10' : ''}。` });
    } else if (s.grain < 25) {
      alerts.push({ tone: 'orange', text: `⚠ 糧食緊張（糧 ${Math.round(s.grain)}）：攻城 -8%、待機回血減半。` });
    }
    if (infTier && infTier.tier >= 4) {
      alerts.push({ tone: 'red', text: `✖ 惡性通膨崩盤：造價 +${Math.round(infTier.effectiveProjectSurcharge * 100)}%、產能 -30%、攻城 -8%、穩 -6/季、遊說 +3。` });
    } else if (infTier && infTier.tier === 3) {
      alerts.push({ tone: 'orange', text: `⚠ 紙幣失信（通膨 ${s.inflation.toLocaleString('zh-TW')}）：造價 +${Math.round(infTier.effectiveProjectSurcharge * 100)}%、產能 -15%、穩 -3/季、遊說 +2。` });
    }
    if (mpSt && mpSt.stanceTier === 'crisis') {
      alerts.push({ tone: 'red', text: `✖ 兵荒紅線（${s.troops.toFixed(0)} 萬）：攻城 -22%、戰力上限 70、反撲 +35%、穩 -4/季。` });
    } else if (mpSt && mpSt.stanceTier === 'strained') {
      alerts.push({ tone: 'orange', text: `⚠ 兵員吃緊（${s.troops.toFixed(0)} 萬）：攻城 -10%、敵軍反撲傷害 +20%。` });
    }
    if (s.magicThreatRevealed && s.theaters.sofiavia?.status !== 'controlled' && magicSt && magicSt.stage >= 1) {
      const mTone = magicSt.stage >= 3 ? 'red' : 'purple';
      const mText = magicSt.stage === 1
        ? `⚡ 折界一號（${Math.round(s.magicThreat)}%）：東／南重鎮攻城 -6%、炸膛 +6%。`
        : magicSt.stage === 2
          ? `⚡ 折界二號（${Math.round(s.magicThreat)}%）：全線 -12%、炸膛 +12%、每季空間試射（戰力 -10 / 兵 -4 萬）。`
          : `⚡ 臨界量產（${Math.round(s.magicThreat)}%）：全線 -20%、炸膛 +20%、穩 -5/季、每季坍縮試射（戰力 -16 / 兵 -6 萬）。`;
      alerts.push({ tone: mTone, text: mText });
    }
    if (s.stability < strikeThresh) {
      alerts.push({ tone: 'red', text: `✖ 罷工減產（門檻 ${strikeThresh}｜歸零 ${s.flags.zeroStabilityStreak}/2 季內爆）。` });
    }
    const shakenTheaters = vis.theaters.filter((t) => t.status === 'controlled' && (t.raidHits || 0) >= 1);
    if (shakenTheaters.length > 0) {
      alerts.push({ tone: 'orange', text: `⚠ 防線動搖：${shakenTheaters.map((t) => `${t.shortName}(${t.raidHits}/2)`).join('、')}，再漏防恐遭反推失守！` });
    }
    if (income.misfireRate >= 0.25) {
      alerts.push({ tone: 'amber', text: `⚠ 穩定器炸膛率升至 ${Math.round(income.misfireRate * 100)}%（觸發勝率 -15%），請調升維修產能。` });
    }

    const logHtml = s.logs
      .slice(0, 6)
      .map(
        (l) => `
        <div class="gm-log-row tone-${esc(l.tone || 'info')}">
          <span class="gm-log-tag mono">${esc(formatTurnShort(l.turn))}·${esc(l.tag)}</span>
          <span class="gm-log-text">${esc(l.text)}</span>
        </div>`
      )
      .join('');

    this.el.left.innerHTML = `
      ${tabsHtml}
      <button type="button" class="gm-dom-summary" data-gm-act="left-tab" data-gm-id="domestic" title="點擊調整執政流派、殷東產能與麵包配給">
        <span>${docMeta ? esc(docMeta.shortName) : '待定流派'}</span>
        <span>·</span>
        <span class="mono">產能 ${ind.ammo}/${ind.equipment}/${ind.civil}</span>
        <span>·</span>
        <span class="mono">炸膛${Math.round(income.misfireRate * 100)}% ▸</span>
      </button>
      <div class="gm-intent-list">${intentHtml}</div>
      <div class="gm-ledger-grid">
        <div class="gm-ledger-box tone-${esc(mpSt?.tone || 'neutral')}" title="${esc(mpSt?.desc || '')}">
          <div class="gm-lb-head"><span class="lb">在役兵力</span>${mpSt ? `<span class="gm-lb-badge tone-${esc(mpSt.tone)}">${esc(mpSt.shortLabel)}</span>` : ''}</div>
          <span class="vl mono">${s.troops.toFixed(0)} 萬</span>
        </div>
        <div class="gm-ledger-box" title="${esc(grainSt?.desc || '')}｜口糧 -${income.armyGrainDrain || 0} / 佔領 -${income.occGrainDrain || 0}">
          <div class="gm-lb-head"><span class="lb">控制戰區</span><span class="gm-lb-badge tone-neutral">耗糧-${Math.round(((income.armyGrainDrain || 0) + (income.occGrainDrain || 0)) * 10) / 10}</span></div>
          <span class="vl mono">${controlledCount} / ${THEATERS_DATA.length}</span>
        </div>
        <div class="gm-ledger-box" title="共和國軍損：${s.republicDead.toLocaleString('zh-TW')} 萬｜${esc(mpSt?.poolLabel || '')}（徵兵 ×${mpSt?.recruitMult ?? 1}）">
          <div class="gm-lb-head"><span class="lb">累計死難</span>${mpSt && mpSt.recruitMult < 1 ? `<span class="gm-lb-badge tone-warn">${esc(mpSt.poolLabel)}</span>` : ''}</div>
          <span class="vl mono">${s.totalDead.toLocaleString('zh-TW')} 萬</span>
        </div>
        <div class="gm-ledger-box tone-${esc(infTier?.tone || 'neutral')}" title="${esc(infTier?.desc || '')}">
          <div class="gm-lb-head"><span class="lb">通膨指數</span>${infTier ? `<span class="gm-lb-badge tone-${esc(infTier.tone)}">${esc(infTier.shortLabel)}</span>` : ''}</div>
          <span class="vl mono">${s.inflation.toLocaleString('zh-TW')}</span>
        </div>
      </div>
      ${alerts.length ? `<div class="gm-alerts">${alerts.map((a) => `<div class="gm-alert-item tone-${esc(a.tone)}">${esc(a.text)}</div>`).join('')}</div>` : ''}
      <div class="gm-log-title">近期日誌</div>
      <div class="gm-log-list">${logHtml}</div>
    `;
  }

  renderDock(s, vis, cost, engine, hasPendingEvent, uiState) {
    const activeUnits = vis.units.filter((u) => u.unlocked && u.strength > 0);
    const assignedCount = activeUnits.filter((u) => Boolean(u.order)).length;
    const lpMax = vis.lpMax;
    const lpLeft = vis.lpLeft;
    const isPlaying = Boolean(uiState.isPlayingTurn);
    const isSpec = Boolean(uiState.directorSpecActive);
    const needDoctrine = Boolean(engine.needsDoctrineChoice?.());
    const locked = hasPendingEvent || needDoctrine || Boolean(s.ending) || isPlaying || isSpec;

    const orderChips = [];
    for (const u of activeUnits) {
      if (!u.order) continue;
      const tShort = TACTIC_BY_ID[u.order.action]?.shortName || u.order.action;
      const destName = engine.getLocationName(u.order.targetId);
      orderChips.push(
        `<button type="button" class="gm-order-chip kind-attack" data-gm-act="clear-unit-order" data-gm-id="${esc(u.id)}" title="點擊取消">${esc(u.shortName)}·${esc(tShort)}→${esc(destName)} ✕</button>`
      );
    }
    for (const po of s.policyOrders) {
      if (po.kind === 'project') {
        const pr = PROJECT_BY_ID[po.targetId];
        orderChips.push(
          `<button type="button" class="gm-order-chip kind-project" data-gm-act="project" data-gm-id="${esc(po.targetId)}" title="點擊取消">LP·${esc(pr?.shortName || po.targetId)} ✕</button>`
        );
      } else if (po.kind === 'branch') {
        const br = MILITARY_BRANCH_BY_ID[po.targetId];
        orderChips.push(
          `<button type="button" class="gm-order-chip kind-branch" data-gm-act="branch" data-gm-id="${esc(po.targetId)}" title="點擊取消">分支·${esc(br?.shortName || po.targetId)} ✕</button>`
        );
      } else {
        const em = EMERGENCY_BY_ID[po.targetId];
        orderChips.push(
          `<button type="button" class="gm-order-chip kind-emergency" data-gm-act="emergency" data-gm-id="${esc(po.targetId)}" title="點擊取消">LP·${esc(em?.name || po.targetId)} ✕</button>`
        );
      }
    }

    const chipStripHtml = orderChips.length === 0
      ? '<span class="gm-chip-empty">點選 3D 軍團棋子或下方部隊卡，再點目標戰區指派 4 種戰術；LP 專用於工程與調撥</span>'
      : orderChips.join('');

    let targetStripHtml = '';
    if (this.dockTab === 'units' && uiState.selectedUnitId) {
      const selUnit = vis.units.find((u) => u.id === uiState.selectedUnitId);
      const reach = vis.reachableForSelected;
      if (selUnit && selUnit.unlocked && reach) {
        const frontFriendly = reach.friendly.filter((id) => !HOME_ANCHORS[id]);
        const homeFriendly = reach.friendly.filter((id) => Boolean(HOME_ANCHORS[id]));
        const items = [
          ...reach.enemy.map((id) => ({ id, cls: 'enemy', label: engine.getLocationName(id) })),
          ...reach.sabotageOnly.map((id) => ({ id, cls: 'sab', label: `${engine.getLocationName(id)}(破襲)` })),
          ...frontFriendly.map((id) => ({ id, cls: 'friendly', label: engine.getLocationName(id) })),
          ...homeFriendly.map((id) => ({ id, cls: 'friendly home', label: engine.getLocationName(id) }))
        ];
        targetStripHtml = `
          <div class="gm-target-strip">
            <span class="gm-ts-label" style="color:${esc(selUnit.color)}">${esc(selUnit.shortName)} 可達 (${reach.enemy.length}攻/${reach.friendly.length}調)：</span>
            ${items.map((it) => `<button type="button" class="gm-ts-btn ${it.cls}" data-gm-act="pick-target" data-gm-id="${esc(it.id)}" ${locked ? 'disabled' : ''}>${esc(it.label)}</button>`).join('')}
          </div>
        `;
      }
    }

    let tabBody = '';
    const strCap = engine?.getUnitStrengthCap?.() || 100;
    if (this.dockTab === 'units') {
      tabBody = vis.units
        .map((u) => {
          const isLockedUnit = !u.unlocked;
          const isSel = u.id === uiState.selectedUnitId;
          const unitPortrait = getDirectorUnitPortraitUrl(u.id);
          const ordTxt = u.order
            ? `${TACTIC_BY_ID[u.order.action]?.shortName} → ${engine.getLocationName(u.order.targetId)}`
            : isLockedUnit
              ? '完工空運旅解鎖'
              : `駐：${u.locationName}`;
          return `
            <button type="button" class="gm-unit-card ${isSel ? 'selected' : ''} ${u.order ? 'ordered' : ''} ${isLockedUnit ? 'locked' : ''}" data-gm-act="select-unit" data-gm-id="${esc(u.id)}" title="${esc(u.trait)}" ${locked || isLockedUnit ? 'disabled' : ''}>
              <div class="gm-uc-top">
                ${unitPortrait ? `<img class="gm-uc-portrait" src="${esc(unitPortrait)}" alt="${esc(u.shortName)}" loading="lazy" />` : `<span class="gm-uc-dot" style="background:${esc(u.color)}"></span>`}
                <span class="gm-uc-name">${esc(u.shortName)}</span>
                <span class="gm-uc-str mono">${isLockedUnit ? '🔒' : (strCap < 100 ? `${u.strength}/${strCap}` : u.strength)}</span>
              </div>
              <div class="gm-uc-bar"><span style="width:${isLockedUnit ? 0 : u.strength}%;background:${esc(u.color)}"></span></div>
              <div class="gm-uc-meta">${esc(ordTxt)}</div>
            </button>
          `;
        })
        .join('');
    } else if (this.dockTab === 'projects') {
      tabBody = PROJECTS_DATA.map((pr) => {
        const curLv = s.projects[pr.id] || 0;
        const done = curLv >= pr.maxLevel;
        const selected = s.policyOrders.some((o) => o.kind === 'project' && o.targetId === pr.id);
        const nextLv = !done ? pr.levels[curLv] : null;
        const eff = !done ? engine.getProjectEffectiveCost(pr.id, curLv) : null;
        const afford = eff
          ? engine.checkCostAffordability(eff, { includePlanned: true, actionName: pr.shortName })
          : { ok: true, reason: '', lacking: [] };
        const unaffordable = !done && !selected && !afford.ok;
        const disabled = locked || done || (!selected && (lpLeft <= 0 || !afford.ok));
        const costTxt = eff
          ? [
              eff.oil ? `油-${eff.oil}` : '',
              eff.ammo ? `彈-${eff.ammo}` : '',
              eff.stability ? `穩-${eff.stability}` : ''
            ].filter(Boolean).join(' ')
          : '已完工';
        const discTag = eff && eff.discounted
          ? `<span class="gm-disc-tag">-${eff.discountPct}%</span>`
          : (eff && eff.surcharged ? `<span class="gm-surcharge-tag">+${eff.surchargePct}%</span>` : '');
        const baseSummary = nextLv ? nextLv.summary : '已完成全部階段';
        const titleTxt = unaffordable
          ? `${afford.reason}｜${baseSummary}`
          : (!done && !selected && lpLeft <= 0)
            ? `本季政令點（LP）已用盡｜${baseSummary}`
            : baseSummary;
        const metaTxt = unaffordable
          ? `⚠ ${afford.lacking.map((x) => x.label).join('、')}不足 · ${costTxt}`
          : `${costTxt} · 1 LP`;
        return `
          <button type="button" class="gm-action-card ${selected ? 'selected' : ''} ${done ? 'done' : ''} ${unaffordable ? 'unaffordable' : ''}" data-gm-act="project" data-gm-id="${esc(pr.id)}" title="${esc(titleTxt)}" ${disabled ? 'disabled' : ''}>
            <div class="gm-ac-top">
              <span class="gm-ac-name">${esc(pr.shortName)}</span>
              <span class="gm-ac-lv mono">${discTag}${curLv}/${pr.maxLevel}</span>
            </div>
            <div class="gm-ac-meta mono">${esc(metaTxt)}</div>
          </button>
        `;
      }).join('');
    } else {
      const visibleEmergencies = EMERGENCY_ACTIONS.filter(
        (em) => !em.doctrineId || em.doctrineId === s.doctrine
      );
      tabBody = visibleEmergencies.map((em) => {
        const selected = s.policyOrders.some((o) => o.kind === 'emergency' && o.targetId === em.id);
        const bannedByTech = em.id === 'emergency_requisition' && s.doctrine === 'doc_technocrat';
        const isExclusive = Boolean(em.doctrineId);
        const afford = engine.checkCostAffordability(em.cost, { includePlanned: true, actionName: em.name });
        const unaffordable = !bannedByTech && !selected && !afford.ok;
        const disabled = locked || bannedByTech || (!selected && (lpLeft <= 0 || !afford.ok));
        const titleTxt = bannedByTech
          ? '【安西・技術官僚統制流】禁用戰時強徵調撥'
          : unaffordable
            ? `${afford.reason}｜${em.summary}`
            : (!selected && lpLeft <= 0)
              ? `本季政令點（LP）已用盡｜${em.summary}`
              : em.summary;
        const metaTxt = bannedByTech
          ? '安西派禁用'
          : unaffordable
            ? `⚠ ${afford.lacking.map((x) => x.label).join('、')}不足`
            : `${em.summary.slice(0, 22)}${em.summary.length > 22 ? '…' : ''}`;
        return `
          <button type="button" class="gm-action-card ${isExclusive ? 'doctrine-exclusive' : ''} ${selected ? 'selected' : ''} ${unaffordable || bannedByTech ? 'unaffordable' : ''}" data-gm-act="emergency" data-gm-id="${esc(em.id)}" title="${esc(titleTxt)}" ${disabled ? 'disabled' : ''}>
            <div class="gm-ac-top">
              <span class="gm-ac-name">${isExclusive ? '★ ' : ''}${esc(em.name)}</span>
              <span class="gm-ac-lv mono">${bannedByTech ? '禁用' : isExclusive ? '專屬·1 LP' : '1 LP'}</span>
            </div>
            <div class="gm-ac-meta">${esc(metaTxt)}</div>
          </button>
        `;
      }).join('');
    }

    let branchStripHtml = '';
    if (this.dockTab === 'projects') {
      branchStripHtml = `
        <div class="gm-branch-strip">
          ${MILITARY_BRANCHES.map((br) => {
            const isChosen = s.militaryBranch === br.id;
            const otherChosen = Boolean(s.militaryBranch && s.militaryBranch !== br.id);
            const isPlanned = s.policyOrders.some((o) => o.kind === 'branch' && o.targetId === br.id);
            const otherPlanned = !isPlanned && s.policyOrders.some((o) => o.kind === 'branch');
            const tooEarly = s.turn < br.unlockTurn;
            const effBr = engine.getBranchEffectiveCost ? engine.getBranchEffectiveCost(br.id) : br.cost;
            const afford = engine.checkCostAffordability(effBr, { includePlanned: true, actionName: br.name });
            const disabled = locked || isChosen || otherChosen || tooEarly || (!isPlanned && (otherPlanned || lpLeft <= 0 || !afford.ok));
            const surTag = effBr.surcharged ? `<span class="gm-surcharge-tag">+${effBr.surchargePct}%</span>` : '';
            const statusBadge = isChosen
              ? '已鎖定'
              : otherChosen
                ? '互斥已鎖'
                : tooEarly
                  ? 'Y2 Q2 解鎖'
                  : isPlanned
                    ? '已排程'
                    : `油-${effBr.oil} 彈-${effBr.ammo} · 1 LP`;
            return `
              <button type="button" class="gm-branch-card ${isChosen ? 'chosen' : ''} ${isPlanned ? 'selected' : ''} ${otherChosen ? 'muted-out' : ''}" style="border-left-color:${esc(br.color)}" data-gm-act="branch" data-gm-id="${esc(br.id)}" title="${esc(br.summary)}" ${disabled ? 'disabled' : ''}>
                <div class="gm-ac-top">
                  <span class="gm-ac-name">${esc(br.name)}</span>
                  <span class="gm-ac-lv mono">${surTag}${esc(statusBadge)}</span>
                </div>
                <div class="gm-ac-meta">${esc(br.summary)}</div>
              </button>
            `;
          }).join('')}
        </div>
      `;
    }

    const lpDots = Array.from({ length: lpMax }, (_, i) =>
      `<i class="gm-lp-dot ${i < lpLeft ? 'active' : ''}"></i>`
    ).join('');

    this.el.dock.innerHTML = `
      <div class="gm-dock-top">
        <div class="gm-ap-box">
          <span class="gm-ap-label">軍團</span>
          <span class="gm-ap-num mono">${assignedCount}/${activeUnits.length}</span>
          <span class="gm-ap-sep"></span>
          <span class="gm-lp-label">政令 LP</span>
          <span class="gm-ap-dots">${lpDots}</span>
          <span class="gm-ap-num mono">${lpLeft}/${lpMax}</span>
        </div>
        <div class="gm-order-strip">${chipStripHtml}</div>
        <div class="gm-dock-exec">
          <button type="button" class="ctrl-btn small" data-gm-act="undo-plan" ${locked || !engine?.canUndoPlan?.() ? 'disabled' : ''} title="撤銷本季最後一項規劃操作 (Ctrl+Z)">↩ 撤銷${(engine?.getPlanUndoCount?.() || 0) > 0 ? ` (${engine.getPlanUndoCount()})` : ''}</button>
          ${orderChips.length > 0 ? `<button type="button" class="ctrl-btn small" data-gm-act="clear-orders" ${locked ? 'disabled' : ''}>清空</button>` : ''}
          <button type="button" class="gm-exec-btn" data-gm-act="execute" ${locked ? 'disabled' : ''}>
            ${isSpec ? (uiState.directorSpecPaused ? '觀戰已暫停' : 'AI 觀戰中…') : isPlaying ? '戰局演播中…' : needDoctrine ? '先定調流派' : hasPendingEvent ? '先裁示公文' : '執行本季指令 ▸'}
          </button>
        </div>
      </div>
      <div class="gm-dock-tabs">
        <button type="button" class="gm-tab-btn ${this.dockTab === 'units' ? 'active' : ''}" data-gm-act="tab" data-gm-id="units">作戰軍團 (${activeUnits.length}/6)</button>
        <button type="button" class="gm-tab-btn ${this.dockTab === 'projects' ? 'active' : ''}" data-gm-act="tab" data-gm-id="projects">國防工程與分支 (1 LP)</button>
        <button type="button" class="gm-tab-btn ${this.dockTab === 'emergency' ? 'active' : ''}" data-gm-act="tab" data-gm-id="emergency">緊急調撥 (1 LP)</button>
        <div class="gm-tab-cost mono">預扣：油 -${cost.oil} · 彈 -${cost.ammo} · 糧 -${cost.grain} · 穩 -${cost.stability}</div>
      </div>
      ${targetStripHtml}
      ${branchStripHtml}
      <div class="gm-action-grid">${tabBody}</div>
    `;
  }

  // 非阻擋式精簡可折疊本季戰報條（取代每季強制 modal；演播期間隱藏）
  renderReportBar(s, uiState = {}) {
    const bar = this.el?.reportBar;
    if (!bar) return;
    if (uiState.isPlayingTurn || !s.lastReport || s.ending) {
      bar.classList.add('hidden');
      bar.innerHTML = '';
      return;
    }
    const r = s.lastReport;
    bar.classList.remove('hidden');
    bar.classList.toggle('collapsed', this.reportCollapsed);
    bar.innerHTML = `
      <div class="gm-rb-head">
        <span class="gm-rb-title mono">${esc(r.turnLabel)} 戰報</span>
        <span class="gm-rb-deltas mono">油${fmtSigned(r.deltas.oil)} 糧${fmtSigned(r.deltas.grain)} 彈${fmtSigned(r.deltas.ammo)} 穩${fmtSigned(r.deltas.stability)}</span>
        <button type="button" class="gm-rb-btn" data-gm-act="toggle-report-collapse">${this.reportCollapsed ? '展開' : '收合'}</button>
        <button type="button" class="gm-rb-btn" data-gm-act="dismiss-report" aria-label="關閉戰報">✕</button>
      </div>
      ${this.reportCollapsed ? '' : `<ul class="gm-rb-list">${r.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`}
    `;
  }

  // 大型置中 Modal 僅保留給：終局評價、議會表決公報、160 席議會表決與一般公文（演播期間隱藏）
  renderModal(s, currentEvent, engine, uiState = {}) {
    const ml = this.el.modalLayer;
    const pillWrap = this.el.eventPillWrap;
    this._isGuideModalShown = false;

    if (uiState.isPlayingTurn) {
      pillWrap.classList.add('hidden');
      pillWrap.innerHTML = '';
      ml.classList.add('hidden');
      ml.innerHTML = '';
      return;
    }

    // 0. AI 觀戰設定卡片
    if (uiState.directorSpecSetupOpen) {
      const curStyle = uiState.directorSpecStyle || 'random';
      const curDiff = uiState.directorSpecDiff || 'standard';
      pillWrap.classList.add('hidden');
      ml.classList.remove('hidden');
      ml.innerHTML = `
        <section class="panel gm-modal gm-spec-setup-modal">
          <div class="gm-m-head">
            <span class="gm-m-code mono">DIRECTOR AI SPECTATOR · v5.5</span>
            <div class="gm-m-head-right">
              <span class="gm-m-cat">自動推演觀戰</span>
              <button type="button" class="ctrl-btn small" data-gm-act="close-spec-setup">取消 ✕</button>
            </div>
          </div>
          <h2 class="gm-m-title">👁 《總署長的六年》AI 觀戰設定</h2>
          <p class="gm-m-body">選擇 AI 執政流派與難度。開新局觀戰將掛載隔離標記，<strong>不會覆蓋玩家原存檔，也不會計入檔案館紀錄</strong>。</p>
          <div class="gm-spec-sec">
            <div class="gm-spec-label">執政流派風格</div>
            <div class="gm-spec-style-grid">
              ${DIRECTOR_AI_STYLES.map((st) => `
                <button type="button" class="gm-spec-style-btn ${curStyle === st.id ? 'active' : ''}" style="--st-col:${esc(st.color)}" data-gm-act="pick-spec-style" data-gm-id="${esc(st.id)}" title="${esc(st.desc)}">
                  <strong style="color:${esc(st.color)}">${esc(st.label)}</strong>
                  <span>${esc(st.desc)}</span>
                </button>
              `).join('')}
            </div>
          </div>
          <div class="gm-spec-sec">
            <div class="gm-spec-label">難度選擇</div>
            <div class="gm-spec-diff-row">
              ${Object.values(GAME_DIFFICULTIES).map((df) => `
                <button type="button" class="gm-spec-diff-btn ${curDiff === df.id ? 'active' : ''} ${df.id === 'inferno' ? 'is-inferno' : ''}" data-gm-act="pick-spec-diff" data-gm-id="${esc(df.id)}">
                  <strong>${df.id === 'inferno' ? '🔥 ' : ''}${esc(df.label)}</strong>
                  <small>${esc(df.desc)}</small>
                </button>
              `).join('')}
            </div>
          </div>
          <div class="gm-m-actions gm-spec-launch-actions">
            <button type="button" class="gm-exec-btn" data-gm-act="start-spec-new">▶ 開新局觀看 AI 推演</button>
            <button type="button" class="ctrl-btn gm-spec-takeover-btn" data-gm-act="start-spec-takeover" ${s.ending ? 'disabled title="本局已終局，請開新局觀看"' : ''}>🤖 AI 接管目前這局</button>
            <button type="button" class="ctrl-btn" data-gm-act="close-spec-setup">返回</button>
          </div>
        </section>
      `;
      return;
    }

    // 0.5 新手指引彈窗（高於議會公文與流派定調，僅低於 AI 觀戰設定）
    if (uiState.guideOpen) {
      const guide = MODE_GUIDES.director;
      const tabIdx = Math.max(0, Math.min(guide.tabs.length - 1, this.guideTabIndex || 0));
      const tab = guide.tabs[tabIdx];
      const tabsHtml = guide.tabs
        .map(
          (t, idx) => `<button type="button" class="guide-tab-btn ${idx === tabIdx ? 'active' : ''}" data-gm-act="guide-tab" data-gm-id="${idx}">${esc(t.label)}</button>`
        )
        .join('');
      const cardsHtml = tab.cards
        .map(
          (c) => `
          <article class="guide-card tone-${esc(c.tone || 'amber')}${c.wide ? ' is-wide' : ''}">
            <div class="guide-card-title"><span class="guide-card-ico">${esc(c.icon)}</span><span>${esc(c.title)}</span></div>
            <p class="guide-card-body">${esc(c.body)}</p>
          </article>`
        )
        .join('');
      const tipsHtml = tab.tips?.length
        ? `<div class="guide-tips">
            ${tab.tipsTitle ? `<div class="guide-tips-title">${esc(tab.tipsTitle)}</div>` : ''}
            <ol class="guide-tips-list">${tab.tips.map((tip) => `<li>${esc(tip)}</li>`).join('')}</ol>
          </div>`
        : '';
      const keysHtml = guide.shortcuts
        .map((sk) => `<span class="guide-key-item"><kbd>${esc(sk.key)}</kbd><span>${esc(sk.label)}</span></span>`)
        .join('');
      const nextTabBtn = tabIdx < guide.tabs.length - 1
        ? `<button type="button" class="ctrl-btn small" data-gm-act="guide-tab" data-gm-id="${tabIdx + 1}">下一頁：${esc(guide.tabs[tabIdx + 1].label)} ▸</button>`
        : `<button type="button" class="ctrl-btn small" data-gm-act="guide-tab" data-gm-id="0">◂ 返回第 1 頁</button>`;

      this._isGuideModalShown = true;
      pillWrap.classList.add('hidden');
      ml.classList.remove('hidden');
      ml.innerHTML = `
        <section class="panel gm-modal guide-modal guide-theme-director">
          <header class="guide-head">
            <div>
              <div class="guide-kicker mono">${esc(guide.kicker)}</div>
              <h2 class="guide-title">${esc(guide.title)}</h2>
              <p class="guide-sub">${esc(guide.subtitle)}</p>
            </div>
            <button type="button" class="guide-close" data-gm-act="close-guide" aria-label="關閉指引">✕</button>
          </header>
          <div class="guide-tabs" role="tablist">${tabsHtml}</div>
          <div class="guide-cards cols-${tab.cols || 2}">${cardsHtml}</div>
          ${tipsHtml}
          <div class="guide-keys">${keysHtml}</div>
          <footer class="guide-foot">
            <div class="guide-foot-left">
              ${nextTabBtn}
              <span class="guide-foot-note">第 ${tabIdx + 1} / ${guide.tabs.length} 頁 · 隨時按 <kbd>H</kbd> 開關</span>
            </div>
            <button type="button" class="gm-exec-btn guide-cta-btn" data-gm-act="close-guide">${esc(guide.ctaLabel)}</button>
          </footer>
        </section>
      `;
      return;
    }

    // 1. 總署檔案館（跨局 7 結局＋14 挑戰勳章）
    if (uiState.archiveOpen) {
      const arch = uiState.archive || { totalRuns: 0, victoryRuns: 0, ironClears: 0, infernoClears: 0, endings: {}, doctrinesUsed: [], achievements: {}, bestControlled: 0, lowestVictoryDead: null };
      const unlockedEndCount = ENDING_LIST.filter((e) => arch.endings?.[e.id]).length;
      const unlockedAchCount = ARCHIVE_ACHIEVEMENTS.filter((a) => arch.achievements?.[a.id]).length;
      pillWrap.classList.add('hidden');
      ml.classList.remove('hidden');
      ml.innerHTML = `
        <section class="panel gm-modal gm-archive-modal">
          <div class="gm-m-head">
            <span class="gm-m-code mono">DIRECTOR ARCHIVE · v5.5 跨局紀錄</span>
            <div class="gm-m-head-right">
              <span class="gm-m-cat">結局 ${unlockedEndCount}/${ENDING_LIST.length} · 勳章 ${unlockedAchCount}/${ARCHIVE_ACHIEVEMENTS.length}</span>
              <button type="button" class="ctrl-btn small" data-gm-act="close-archive">關閉 ✕</button>
            </div>
          </div>
          <h2 class="gm-m-title">🏆 總署檔案館</h2>
          <div class="gm-archive-stats">
            <div class="gm-stat-card"><span class="lb">總完賽場次</span><span class="vl mono">${arch.totalRuns || 0}</span></div>
            <div class="gm-stat-card"><span class="lb">已用流派</span><span class="vl mono">${(arch.doctrinesUsed || []).length} / 4</span></div>
            <div class="gm-stat-card"><span class="lb">最佳控制戰區</span><span class="vl mono">${arch.bestControlled || 0} / ${THEATERS_DATA.length}</span></div>
            <div class="gm-stat-card"><span class="lb">勝利最低死難</span><span class="vl mono">${arch.lowestVictoryDead !== null && arch.lowestVictoryDead !== undefined ? `${Number(arch.lowestVictoryDead).toLocaleString('zh-TW')} 萬` : '尚無'}</span></div>
            <div class="gm-stat-card"><span class="lb">鐵血通關</span><span class="vl mono">${arch.ironClears || 0}</span></div>
            <div class="gm-stat-card is-inferno"><span class="lb">🔥 煉獄破局</span><span class="vl mono">${arch.infernoClears || 0}</span></div>
          </div>
          <div class="gm-archive-sec-title">七大結局收集牆（${unlockedEndCount} / ${ENDING_LIST.length}）</div>
          <div class="gm-archive-endings">
            ${ENDING_LIST.map((end) => {
              const rec = arch.endings?.[end.id];
              const isWin = VICTORY_ENDING_IDS.includes(end.id);
              return `
                <div class="gm-archive-end-card ${rec ? 'unlocked' : 'locked'} ${isWin ? 'is-win' : 'is-loss'}">
                  <div class="gm-ae-top">
                    <span class="gm-ae-code mono">${esc(end.code.split(' · ')[0])}</span>
                    <span class="gm-ae-badge">${rec ? `已達成 ×${rec.count}` : '未解鎖'}</span>
                  </div>
                  <div class="gm-ae-title">${esc(end.badge)}</div>
                  <div class="gm-ae-meta mono">${rec ? `最早 ${formatTurnLabel(rec.earliestTurn)}` : (isWin ? '勝利終局' : '敗局終局')}</div>
                </div>
              `;
            }).join('')}
          </div>
          <div class="gm-archive-sec-title">十四項挑戰勳章（${unlockedAchCount} / ${ARCHIVE_ACHIEVEMENTS.length}）</div>
          <div class="gm-archive-ach-grid">
            ${ARCHIVE_ACHIEVEMENTS.map((ach) => {
              const rec = arch.achievements?.[ach.id];
              return `
                <div class="gm-archive-ach-card ${rec ? 'unlocked' : 'locked'} ${ach.id === 'ach_inferno_clear' ? 'is-inferno' : ''}">
                  <div class="gm-ach-ico">${rec ? esc(ach.icon) : '🔒'}</div>
                  <div class="gm-ach-info">
                    <div class="gm-ach-name">${esc(ach.name)}</div>
                    <div class="gm-ach-desc">${esc(ach.desc)}</div>
                    ${rec?.turnLabel ? `<div class="gm-ach-when mono">首次達成：${esc(rec.turnLabel)}</div>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
          <div class="gm-m-actions gm-archive-actions">
            <button type="button" class="ctrl-btn small ${this.archiveClearConfirm ? 'gm-danger-confirm' : ''}" data-gm-act="clear-archive">
              ${this.archiveClearConfirm ? '⚠ 再次點擊確認清空所有紀錄' : '清空檔案館紀錄'}
            </button>
            <button type="button" class="gm-exec-btn" data-gm-act="close-archive">關閉檔案館</button>
          </div>
        </section>
      `;
      return;
    }

    if (s.ending) {
      const e = s.ending;
      const newAchNames = (e.newlyUnlockedAchievements || [])
        .map((id) => ARCHIVE_ACHIEVEMENT_BY_ID[id]?.name)
        .filter(Boolean);
      pillWrap.classList.add('hidden');
      ml.classList.remove('hidden');
      ml.innerHTML = `
        <section class="panel gm-modal gm-ending tone-${esc(e.tone)}">
          <div class="art-banner art-banner-ending">
            <img src="${esc(getEndingIllustrationUrl(e.id))}" alt="${esc(e.title)}" />
            <div class="art-banner-shade"></div>
            <div class="art-banner-meta">
              <span class="gm-m-code mono">${esc(e.code)} · ${esc(e.turnLabel)} · ${esc(e.doctrineName || '未定調')}</span>
              <span class="gm-ending-badge">${esc(e.badge)}</span>
            </div>
          </div>
          ${e.isSpectatorRun ? '<div class="gm-spec-ending-badge">👁 AI 觀戰推演終局（不計入檔案館紀錄）</div>' : ''}
          <h2 class="gm-m-title">${esc(e.title)}</h2>
          <p class="gm-m-body">${esc(e.summary)}</p>
          <div class="gm-ending-stats">
            <div class="gm-stat-card"><span class="lb">統治版圖</span><span class="vl mono">${e.controlledCount} / ${e.totalTheaters} 戰區</span></div>
            <div class="gm-stat-card"><span class="lb">全大陸總死難</span><span class="vl mono">${e.totalDead.toLocaleString('zh-TW')} 萬</span></div>
            <div class="gm-stat-card"><span class="lb">共和國軍損</span><span class="vl mono">${e.republicDead.toLocaleString('zh-TW')} 萬</span></div>
            <div class="gm-stat-card"><span class="lb">終局通膨指數</span><span class="vl mono">${e.inflation.toLocaleString('zh-TW')}</span></div>
            <div class="gm-stat-card"><span class="lb">剩餘油／糧／彈</span><span class="vl mono">${e.oil} / ${e.grain} / ${e.ammo}</span></div>
            <div class="gm-stat-card"><span class="lb">軍工分支／失守</span><span class="vl mono">${esc(e.militaryBranchName || '未選')} / ${e.runStats?.theatersLostCount || 0}</span></div>
          </div>
          ${newAchNames.length > 0 ? `<div class="gm-badges-row"><span class="gm-ach-chip legendary">🏆 本局新解鎖勳章：${esc(newAchNames.join('、'))}</span></div>` : ''}
          <div class="gm-badges-row">
            ${e.achievements.map((a) => {
              const isInfernoWin = a === '🔥 煉獄 1v15 破局者';
              const isLegendary = a === '雙都征服：歐亞鐵籠之主' || isInfernoWin;
              return `<span class="gm-ach-chip ${isLegendary ? 'legendary' : ''} ${isInfernoWin ? 'is-inferno' : ''}">${isInfernoWin ? '' : (isLegendary ? '👑 ' : '★ ')}${esc(a)}</span>`;
            }).join('')}
          </div>
          <div class="gm-m-actions">
            ${e.isSpectatorRun ? '<button type="button" class="gm-exec-btn" data-gm-act="restart-spec">▶ 再看一場 AI 推演</button>' : ''}
            <button type="button" class="ctrl-btn" data-gm-act="open-archive">🏆 檢視總署檔案館</button>
            ${!e.isSpectatorRun && e.canContinueDual ? `<button type="button" class="gm-exec-btn" data-gm-act="continue-dual">${e.id === 'eastern_hegemon' ? '揮師西進・衝刺【雙都征服】 ▸' : '揮師東進・衝刺【雙都征服】 ▸'}</button>` : ''}
            <button type="button" class="gm-exec-btn ${s.difficulty === 'inferno' ? 'gm-inferno-btn' : ''}" data-gm-act="restart" data-gm-id="${esc(s.difficulty)}">再玩一局（${s.difficulty === 'inferno' ? '🔥 ' : ''}${esc(GAME_DIFFICULTIES[s.difficulty]?.label || '標準')}）</button>
            ${Object.values(GAME_DIFFICULTIES).filter((df) => df.id !== s.difficulty).map((df) => `<button type="button" class="ctrl-btn ${df.id === 'inferno' ? 'gm-inferno-btn' : ''}" data-gm-act="restart" data-gm-id="${esc(df.id)}">挑戰${df.id === 'inferno' ? '🔥 ' : ''}${esc(df.label)}</button>`).join('')}
            <button type="button" class="ctrl-btn" data-gm-act="exit-mode">返回史實沙盤</button>
          </div>
        </section>
      `;
      return;
    }

    // 表決結果公報
    const vr = s.parliament?.lastVoteResult;
    if (vr) {
      pillWrap.classList.add('hidden');
      ml.classList.remove('hidden');
      const shiftChips = Object.entries(vr.seatDeltas || {})
        .map(([fid, d]) => `<span class="gm-shift-chip ${d > 0 ? 'up' : 'down'}">${esc(FACTION_BY_ID[fid]?.shortName || fid)} ${d > 0 ? `+${d}` : d} 席</span>`)
        .join('');
      const hemi = renderParliamentHemicycleSvg(vr.factions, vr.forSeats, vr.againstSeats, vr.abstainSeats);
      ml.innerHTML = `
        <section class="panel gm-modal gm-parliament-modal">
          <div class="gm-m-head">
            <span class="gm-m-code mono">二納議會表決公報 · ${esc(vr.turnLabel)}</span>
            <span class="gm-vote-stamp ${vr.passed ? 'pass' : 'fail'}">${vr.passed ? '表決通過' : '遭多數否決'}</span>
          </div>
          <h2 class="gm-m-title">${esc(vr.title)}</h2>
          <div class="gm-parl-grid">
            <div class="gm-parl-col-left">
              <div class="gm-hemi-wrap">${hemi}</div>
            </div>
            <div class="gm-parl-col-right">
              <p class="gm-m-body">${esc(vr.commentary)}</p>
              <div class="gm-vr-enacted">
                <div class="lb">實際執行法案</div>
                <div class="vl">${esc(vr.enactedChoiceLabel)}</div>
                <div class="hint mono">${esc(vr.enactedEffectsHint || '')}</div>
              </div>
              ${shiftChips ? `<div class="gm-shift-row">${shiftChips}</div>` : ''}
              <div class="gm-m-actions">
                <button type="button" class="gm-exec-btn" data-gm-act="dismiss-vote-result" ${uiState.directorSpecActive ? 'disabled' : ''}>${uiState.directorSpecActive ? 'AI 推演中…' : '確認公報 ▸'}</button>
              </div>
            </div>
          </div>
        </section>
      `;
      return;
    }

    // 4. 總署執政路線定調彈窗（Y1 Q3 強制彈出或玩家手動開啟對比）
    const mustChooseDoctrine = Boolean(engine?.needsDoctrineChoice?.());
    if (mustChooseDoctrine || (uiState.doctrineModalOpen && !s.doctrine)) {
      if (mustChooseDoctrine && this.doctrineCollapsed) {
        ml.classList.add('hidden');
        ml.innerHTML = '';
        pillWrap.classList.remove('hidden');
        pillWrap.innerHTML = `
          <button type="button" class="gm-event-pill" data-gm-act="expand-doctrine">
            🏛 待定調執政流派（4 選 1，免議會表決） ▸
          </button>
        `;
        return;
      }
      pillWrap.classList.add('hidden');
      ml.classList.remove('hidden');
      ml.innerHTML = `
        <section class="panel gm-modal gm-doctrine-modal">
          <div class="gm-m-head">
            <span class="gm-m-code mono">DOCTRINE SELECTION · ${esc(formatTurnLabel(s.turn))}</span>
            <div class="gm-m-head-right">
              <span class="gm-m-cat">${mustChooseDoctrine ? '必選・點選即生效' : '免議會表決'}</span>
              ${mustChooseDoctrine
                ? `<button type="button" class="ctrl-btn small" data-gm-act="collapse-doctrine">檢視沙盤</button>`
                : `<button type="button" class="ctrl-btn small" data-gm-act="close-doctrine-modal">暫不選擇 ✕</button>`}
            </div>
          </div>
          <h2 class="gm-m-title">總署執政路線定調（每局 4 選 1 永久鎖定）</h2>
          <p class="gm-m-body">選定流派後即刻生效（無需議會表決），將決定全場被動機制、體制代價與 1 項專屬緊急政令（1 LP）。</p>
          <div class="gm-doctrine-grid">
            ${RULING_DOCTRINES.map((d) => {
              const exEm = EMERGENCY_BY_ID[d.exclusiveEmergencyId];
              const pUrl = getPortraitUrl(d.id);
              return `
                <button type="button" class="gm-doc-modal-card" style="border-top-color:${esc(d.color)}" data-gm-act="select-doctrine" data-gm-id="${esc(d.id)}">
                  <div class="gm-dmc-profile">
                    ${pUrl
                      ? `<img class="gm-doc-portrait" src="${esc(pUrl)}" alt="${esc(d.leader || d.shortName)}" />`
                      : `<span class="gm-doc-portrait portrait-monogram" style="color:${esc(d.color)};border-color:${esc(d.color)}">${esc((d.leader || d.shortName || '?').slice(0, 1))}</span>`}
                    <div class="gm-dmc-title-wrap">
                      <div class="gm-dmc-head">
                        <strong style="color:${esc(d.color)}">${esc(d.name)}</strong>
                        <span class="mono gm-dmc-tag">${esc(d.shortName)}</span>
                      </div>
                      ${d.leader ? `<div class="gm-dmc-leader">領袖：${esc(d.leader)}</div>` : ''}
                    </div>
                  </div>
                  <div class="gm-dmc-sec"><span class="lb">被動優勢：</span>${esc(d.passiveSummary)}</div>
                  <div class="gm-dmc-sec cost"><span class="lb">明確代價：</span>${esc(d.costSummary)}</div>
                  ${exEm ? `<div class="gm-dmc-sec ex"><span class="lb">專屬政令（1 LP）：</span>${esc(exEm.name)}（${esc(exEm.summary)}）</div>` : ''}
                </button>
              `;
            }).join('')}
          </div>
        </section>
      `;
      return;
    }

    if (currentEvent) {
      if (this.eventCollapsed) {
        ml.classList.add('hidden');
        ml.innerHTML = '';
        pillWrap.classList.remove('hidden');
        pillWrap.innerHTML = `
          <button type="button" class="gm-event-pill" data-gm-act="expand-event">
            ✉ 待裁示${currentEvent.isParliamentVote ? '表決' : '公文'}：${esc(currentEvent.title)} ▸
          </button>
        `;
        return;
      }

      pillWrap.classList.add('hidden');
      ml.classList.remove('hidden');

      const charPortraitUrl = currentEvent.characterId ? getPortraitUrl(currentEvent.characterId) : null;
      const charColor = currentEvent.characterColor || '#eab308';
      const charBarHtml = currentEvent.characterName
        ? `
          <div class="gm-ev-char-bar" style="--char-col:${esc(charColor)}">
            ${charPortraitUrl
              ? `<img class="gm-ev-char-avatar" src="${esc(charPortraitUrl)}" alt="${esc(currentEvent.characterName)}" />`
              : `<span class="gm-ev-char-avatar monogram" style="color:${esc(charColor)};border-color:${esc(charColor)}">${esc(currentEvent.characterName.slice(0, 1))}</span>`}
            <div class="gm-ev-char-meta">
              <div class="gm-ev-char-name"><strong>${esc(currentEvent.characterName)}</strong>${currentEvent.arcName ? `<span class="gm-ev-arc-badge">📜 ${esc(currentEvent.arcName)}${currentEvent.arcStep ? ` · 第 ${currentEvent.arcStep} 幕` : ''}</span>` : ''}</div>
              ${currentEvent.characterRole ? `<div class="gm-ev-char-role">${esc(currentEvent.characterRole)}</div>` : ''}
            </div>
          </div>
        `
        : '';

      // 6 張核心議會表決卡：真實 160 席投票 GUI
      if (currentEvent.isParliamentVote && engine) {
        const forecast = engine.computeParliamentForecast(currentEvent);
        const hemi = renderParliamentHemicycleSvg(
          forecast.factions,
          forecast.forSeats,
          forecast.againstSeats,
          forecast.abstainSeats
        );

        const factionGrid = forecast.factions
          .map(
            (f) => `
          <div class="gm-vf-card" style="border-top-color:${esc(f.color)}">
            <div class="gm-vf-top">
              <strong style="color:${esc(f.color)}">${esc(f.shortName)}</strong>
              <span class="mono">${f.seats} 席</span>
            </div>
            <div class="gm-vf-votes mono">
              <span class="for">贊 ${f.forSeats}</span>
              <span class="agt">反 ${f.againstSeats}</span>
              ${f.abstainSeats ? `<span class="abs">棄 ${f.abstainSeats}</span>` : ''}
            </div>
            <div class="gm-vf-trust mono">信任 ${f.trust}</div>
            ${f.stanceNote ? `<div class="gm-vf-note">${esc(f.stanceNote)}</div>` : ''}
          </div>`
          )
          .join('');

        const specEventDis = uiState.directorSpecActive ? 'disabled' : '';
        const choiceButtons = currentEvent.choices
          .map((c) => {
            const active = c.id === forecast.selectedChoiceId;
            return `
            <button type="button" class="gm-choice-btn gm-vote-choice ${active ? 'active' : ''}" data-gm-act="vote-choice" data-gm-id="${esc(c.id)}" ${specEventDis}>
              <div class="gm-choice-top">
                <span class="gm-choice-label">${active ? '◉ ' : '○ '}${esc(c.label)}</span>
                <span class="gm-choice-tag">${active ? '擬推動方案' : esc(c.tag)}</span>
              </div>
              <div class="gm-choice-hint mono">${esc(c.effectsHint)}</div>
            </button>`;
          })
          .join('');

        const dealButtons = forecast.deals
          .map((d) => {
            const statusText = d.alreadyUsed
              ? '已交易'
              : !d.canAfford
                ? '資源不足'
                : forecast.dealsRemaining <= 0
                  ? '已達上限'
                  : `預估 +${d.estGain} 票`;
            return `
            <button type="button" class="gm-deal-btn ${d.alreadyUsed ? 'used' : ''}" data-gm-act="vote-deal" data-gm-id="${esc(d.id)}" ${d.disabled || uiState.directorSpecActive ? 'disabled' : ''} title="${esc(d.summary)}">
              <div class="gm-deal-top">
                <span class="gm-deal-name">${esc(d.shortLabel)}</span>
                <span class="gm-deal-gain mono">${esc(statusText)}</span>
              </div>
              <div class="gm-deal-cost mono">${esc(formatDealCost(d.cost))}${d.inflationMult ? ` · 通膨+${Math.round((d.inflationMult - 1) * 100)}%` : ''}</div>
            </button>`;
          })
          .join('');

        const passCls = forecast.willPass ? 'will-pass' : 'will-fail';
        const castLabel = forecast.willPass
          ? `正式唱名表決 ▸（預估 ${forecast.forSeats} 席過半通過）`
          : `正式唱名表決 ▸（⚠ 僅 ${forecast.forSeats} 席，恐遭否決強推反案）`;

        ml.innerHTML = `
          <section class="panel gm-modal gm-parliament-modal">
            <div class="art-banner art-banner-compact">
              <img src="${esc(getEventIllustrationUrl(currentEvent))}" alt="${esc(currentEvent.title)}" />
              <div class="art-banner-shade"></div>
              <div class="art-banner-meta">
                <span class="gm-m-code mono">${esc(currentEvent.code)} · 二納議會 160 席表決</span>
                <div class="gm-m-head-right">
                  <span class="gm-m-cat">過半 ${PARLIAMENT_MAJORITY} 席</span>
                  <button type="button" class="ctrl-btn small" data-gm-act="collapse-event" title="暫時收合檢視 3D 沙盤">檢視沙盤</button>
                </div>
              </div>
            </div>
            ${charBarHtml}
            <h2 class="gm-m-title">${esc(currentEvent.title)}</h2>
            <div class="gm-parl-grid">
              <div class="gm-parl-col-left">
                <div class="gm-hemi-wrap ${passCls}">
                  ${hemi}
                  <div class="gm-hemi-status mono">
                    ${forecast.willPass
                      ? `✓ 預估領先過半 +${forecast.margin} 席`
                      : `✖ 尚缺 ${PARLIAMENT_MAJORITY - forecast.forSeats} 席過半`}
                  </div>
                </div>
                <div class="gm-vf-grid">${factionGrid}</div>
                ${forecast.canonNote ? `<div class="gm-canon-note">${esc(forecast.canonNote)}</div>` : ''}
              </div>
              <div class="gm-parl-col-right">
                <p class="gm-m-body">${esc(currentEvent.body)}</p>
                <div class="gm-choices">${choiceButtons}</div>
                <div class="gm-deal-sec">
                  <div class="gm-deal-head">
                    <span>密室政治籌碼交易</span>
                    <span class="mono muted">剩餘 ${forecast.dealsRemaining} / ${forecast.dealsMax} 次</span>
                  </div>
                  <div class="gm-deal-grid">${dealButtons}</div>
                </div>
                <div class="gm-m-actions">
                  <button type="button" class="gm-exec-btn gm-cast-btn ${passCls}" data-gm-act="cast-vote" ${uiState.directorSpecActive ? 'disabled' : ''}>${uiState.directorSpecActive ? 'AI 評估票數並唱名表決中…' : esc(castLabel)}</button>
                </div>
              </div>
            </div>
          </section>
        `;
        return;
      }

      const isInfernoGreygull = s.difficulty === 'inferno' && currentEvent.id === 'ev_y1q2_greygull_talks';
      const displayEventBody = isInfernoGreygull
        ? `${currentEvent.body} 【🔥 煉獄 1v15 警告】聯邦早已決定撕毀停戰談判、強制維持敵對圍攻，即使讓渡灰鷗礁也無法使聯邦退戰中立！`
        : currentEvent.body;
      ml.innerHTML = `
        <section class="panel gm-modal gm-event">
          <div class="art-banner art-banner-event">
            <img src="${esc(getEventIllustrationUrl(currentEvent))}" alt="${esc(currentEvent.title)}" />
            <div class="art-banner-shade"></div>
            <div class="art-banner-meta">
              <span class="gm-m-code mono">${esc(currentEvent.code)}</span>
              <div class="gm-m-head-right">
                <span class="gm-m-cat">${esc(currentEvent.category)}</span>
                <button type="button" class="ctrl-btn small" data-gm-act="collapse-event" title="暫時收合檢視 3D 沙盤">檢視沙盤</button>
              </div>
            </div>
          </div>
          ${charBarHtml}
          <h2 class="gm-m-title">${esc(currentEvent.title)}</h2>
          <p class="gm-m-body">${esc(displayEventBody)}</p>
          <div class="gm-choices">
            ${currentEvent.choices
              .map((c) => {
                const infCede = isInfernoGreygull && c.id === 'cede_reef';
                const label = infCede ? '試圖讓渡緩衝礁島（聯邦將撕毀談判強制開戰）' : c.label;
                const tag = infCede ? '煉獄撕約' : c.tag;
                const hint = infCede ? '原油 +3、穩定 -4；聯邦仍維持敵對並持續北洋封鎖！' : c.effectsHint;
                return `
              <button type="button" class="gm-choice-btn" data-gm-act="resolve-event" data-gm-id="${esc(c.id)}" ${uiState.directorSpecActive ? 'disabled' : ''}>
                <div class="gm-choice-top">
                  <span class="gm-choice-label">${esc(label)}</span>
                  <span class="gm-choice-tag">${esc(tag)}</span>
                </div>
                <div class="gm-choice-hint mono">${esc(hint)}</div>
              </button>`;
              })
              .join('')}
          </div>
        </section>
      `;
      return;
    }

    pillWrap.classList.add('hidden');
    ml.classList.add('hidden');
    ml.innerHTML = '';
  }
}
