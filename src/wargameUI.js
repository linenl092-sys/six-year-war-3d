// 《東大陸輕戰棋》v5.2 獨立介面控制器（35 節點西線鐵路大戰重製、德雷瓦／卡爾莫地標、CP 油田紅利、自動存讀檔續玩橫幅）
import {
  WG_FACTIONS,
  WG_MODES,
  WG_TERRAIN_META,
  WG_UNIT_TYPES,
  WG_UNIT_TYPE_LIST,
  WG_CITY_BY_ID,
  WG_CITIES,
  WG_REINFORCE_AMOUNT,
  WG_MAX_CP,
  WG_RANK_THRESHOLDS,
  WG_TACTICAL_POWERS,
  WG_POWER_BY_ID,
  WG_COMMANDER_COST_CP,
  WG_COMMANDERS,
  WG_COMMANDER_LIST_BY_FACTION,
  WG_ENGINEER_PROJECTS,
  WG_ENGINEER_BY_ID,
  getUnitProfile
} from './wargameData.js';
import { MODE_GUIDES } from './guideData.js';
import { getPortraitUrl, getWargameBannerUrl } from './assetsManifest.js';
import { WG_SCENARIOS, WG_SCENARIO_BY_ID } from './wargameScenarios.js';
import { formatSaveTimestamp, isDesktopSaveAvailable } from './saveManager.js';
import { renderFlagHtml } from './nationFlags.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const WG_FAST_ACTS = new Set(['toggle-spec-pause', 'cycle-spec-speed', 'fast-forward-ai', 'takeover']);

export class WargameUI {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.root = document.getElementById('wargame-root');
    this.visible = false;
    this.badgeEls = new Map();
    this.badgeTransforms = new Map();
    this.toastTimer = 0;
    this.guideTabIndex = 0;
    this._tbActionsMode = null;

    if (this.root) {
      this.root.innerHTML = `
        <div id="wg-badges-layer" class="wg-badges-layer" aria-hidden="true"></div>
        <div id="wg-replay-bar" class="panel wg-replay-bar hidden" role="region" aria-label="縮時戰史回放控制條"></div>
        <header id="wg-topbar" class="panel wg-topbar" aria-label="東大陸輕戰棋狀態條">
          <div class="wg-tb-dynamic"></div>
          <div class="wg-tb-actions wg-tb-toggles"></div>
        </header>
        <div id="wg-tutorial-banner" class="panel wg-tutorial-banner hidden" role="region" aria-label="互動教學任務"></div>
        <aside id="wg-info-card" class="panel wg-info-card" aria-label="城市與棋子情報卡"></aside>
        <aside id="wg-combat-preview" class="panel wg-combat-preview hidden" aria-label="攻防推演預估面板"></aside>
        <footer id="wg-dock" class="panel wg-dock" aria-label="部隊操作與指令塢"></footer>
        <div id="wg-float-layer" class="wg-float-layer" aria-hidden="true"></div>
        <div id="wg-setup-layer" class="wg-modal-layer hidden" role="dialog" aria-label="選擇戰棋開局"></div>
        <div id="wg-saves-layer" class="wg-modal-layer hidden" role="dialog" aria-modal="true" aria-label="多槽存讀檔管理"></div>
        <div id="wg-victory-layer" class="wg-modal-layer hidden" role="dialog" aria-label="戰棋勝負結算"></div>
        <div id="wg-guide-layer" class="guide-modal-layer wg-guide-layer hidden" role="dialog" aria-modal="true" aria-label="東大陸輕戰棋新手指引"></div>
        <div id="wg-toast" class="wg-toast hidden" role="status"></div>
      `;
      this.el = {
        badgesLayer: this.root.querySelector('#wg-badges-layer'),
        replayBar: this.root.querySelector('#wg-replay-bar'),
        topbar: this.root.querySelector('#wg-topbar'),
        tbDynamic: this.root.querySelector('#wg-topbar .wg-tb-dynamic'),
        tbActions: this.root.querySelector('#wg-topbar .wg-tb-actions'),
        tutorialBanner: this.root.querySelector('#wg-tutorial-banner'),
        infoCard: this.root.querySelector('#wg-info-card'),
        combatPreview: this.root.querySelector('#wg-combat-preview'),
        dock: this.root.querySelector('#wg-dock'),
        floatLayer: this.root.querySelector('#wg-float-layer'),
        setupLayer: this.root.querySelector('#wg-setup-layer'),
        savesLayer: this.root.querySelector('#wg-saves-layer'),
        victoryLayer: this.root.querySelector('#wg-victory-layer'),
        guideLayer: this.root.querySelector('#wg-guide-layer'),
        toast: this.root.querySelector('#wg-toast')
      };
      this.bindEvents();
      this.initLayoutObserver();
    }
  }

  initLayoutObserver() {
    this._onResize = () => this.syncLayoutMetrics();
    window.addEventListener('resize', this._onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.layoutObserver = new ResizeObserver(() => this.syncLayoutMetrics());
      if (this.el?.dock) this.layoutObserver.observe(this.el.dock);
      if (this.el?.topbar) this.layoutObserver.observe(this.el.topbar);
    }
  }

  syncLayoutMetrics() {
    if (!this.visible) return;
    const dockH = this.el?.dock?.getBoundingClientRect().height || 0;
    if (dockH > 0) {
      document.documentElement.style.setProperty('--wg-dock-h', `${Math.ceil(dockH)}px`);
    }
    const topH = this.el?.topbar?.getBoundingClientRect().height || 0;
    if (topH > 0) {
      document.documentElement.style.setProperty('--wg-topbar-h', `${Math.ceil(topH)}px`);
    }
  }

  bindEvents() {
    this.root.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const btn = e.target.closest('button');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.wgAct;
      const id = btn.dataset.wgId;
      if (!act || !WG_FAST_ACTS.has(act)) return;
      e.preventDefault();
      if (act === 'fast-forward-ai') this.handlers.onFastForwardAi?.();
      else if (act === 'toggle-spec-pause') this.handlers.onToggleSpecPause?.();
      else if (act === 'cycle-spec-speed') this.handlers.onCycleSpecSpeed?.();
      else if (act === 'takeover') this.handlers.onTakeoverFaction?.(id);
    });

    this.root.addEventListener('click', (e) => {
      if (e.target === this.el?.guideLayer) {
        this.handlers.onCloseGuide?.();
        return;
      }
      if (e.target === this.el?.savesLayer) {
        this.handlers.onCloseSaves?.();
        return;
      }
      const btn = e.target.closest('button');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.wgAct;
      const id = btn.dataset.wgId;
      if (!act || WG_FAST_ACTS.has(act)) return;

      if (act === 'start-mode') this.handlers.onStartMode?.(id);
      else if (act === 'pick-scenario') this.handlers.onPickScenario?.(id);
      else if (act === 'start-scenario') this.handlers.onStartScenario?.(id);
      else if (act === 'open-setup') this.handlers.onOpenSetup?.();
      else if (act === 'close-setup') this.handlers.onCloseSetup?.();
      else if (act === 'open-saves') this.handlers.onOpenSaves?.();
      else if (act === 'close-saves') this.handlers.onCloseSaves?.();
      else if (act === 'save-slot') {
        const input = this.el?.savesLayer?.querySelector(`input[data-wg-slot-label="${id}"]`);
        this.handlers.onSaveSlot?.(id, input ? input.value : '');
      }
      else if (act === 'load-slot') this.handlers.onLoadSlot?.(id);
      else if (act === 'delete-slot') this.handlers.onDeleteSlot?.(id);
      else if (act === 'undo') this.handlers.onUndo?.();
      else if (act === 'toggle-confirm-mode') this.handlers.onToggleConfirmMode?.();
      else if (act === 'confirm-locked-action') this.handlers.onConfirmLockedAction?.();
      else if (act === 'cancel-locked-action') this.handlers.onCancelLockedAction?.();
      else if (act === 'focus-tutorial-city') this.handlers.onFocusCity?.(id);
      else if (act === 'skip-tutorial') this.handlers.onSkipTutorial?.();
      else if (act === 'open-guide') this.handlers.onOpenGuide?.();
      else if (act === 'close-guide') this.handlers.onCloseGuide?.();
      else if (act === 'guide-tab') {
        this.guideTabIndex = Number(id) || 0;
        this._renderGuideModal({ guideOpen: true });
      }
      else if (act === 'select-unit') this.handlers.onSelectUnit?.(id);
      else if (act === 'set-action-mode') this.handlers.onSetActionMode?.(id);
      else if (act === 'reinforce') this.handlers.onReinforceUnit?.(id);
      else if (act === 'entrench') this.handlers.onEntrenchUnit?.(id);
      else if (act === 'cast-power') this.handlers.onCastPower?.(id);
      else if (act === 'switch-dock-tab') this.handlers.onSwitchDockTab?.(id);
      else if (act === 'pick-commander') this.handlers.onPickCommander?.(id);
      else if (act === 'focus-commander-unit') this.handlers.onFocusCommanderUnit?.(id);
      else if (act === 'pick-engineer') this.handlers.onPickEngineer?.(id);
      else if (act === 'recruit-pick') this.handlers.onPickRecruitType?.(id);
      else if (act === 'end-turn') this.handlers.onEndTurn?.();
      else if (act === 'toggle-popdots') this.handlers.onTogglePopDots?.();
      else if (act === 'toggle-sfx') this.handlers.onToggleSfx?.();
      else if (act === 'extend-victory') this.handlers.onExtendVictory?.();
      else if (act === 'start-replay') this.handlers.onStartReplay?.();
      else if (act === 'stop-replay') this.handlers.onStopReplay?.();
      else if (act === 'resume-save') this.handlers.onResumeSave?.();
      else if (act === 'clear-save') this.handlers.onClearSave?.();
      else if (act === 'restart') this.handlers.onRestart?.();
      else if (act === 'exit-mode') this.handlers.onExitMode?.();
    });

    this.root.addEventListener('change', (e) => {
      const input = e.target.closest('input');
      if (!input) return;
      if (input.dataset.wgAct === 'toggle-fow-opt') {
        this.handlers.onToggleFogOption?.(Boolean(input.checked));
      }
    });

    // 底部部隊列支援滑鼠滾輪垂直轉橫向捲動
    this.el?.dock?.addEventListener('wheel', (e) => {
      const strip = e.target?.closest?.('.wg-units-strip');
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
    document.body.classList.add('wargame-mode-active');
    this.syncLayoutMetrics();
    requestAnimationFrame(() => this.syncLayoutMetrics());
  }

  hide() {
    this.visible = false;
    this.root?.classList.add('hidden');
    this.root?.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('wargame-mode-active');
    this.clearBadges();
    if (this.el?.toast) this.el.toast.classList.add('hidden');
    if (this.el?.replayBar) this.el.replayBar.classList.add('hidden');
    if (this.el?.guideLayer) this.el.guideLayer.classList.add('hidden');
    if (this.el?.tutorialBanner) this.el.tutorialBanner.classList.add('hidden');
    if (this.el?.combatPreview) this.el.combatPreview.classList.add('hidden');
    if (this.el?.savesLayer) this.el.savesLayer.classList.add('hidden');
  }

  showToast(msg) {
    if (!this.el?.toast || !msg) return;
    this.el.toast.textContent = msg;
    this.el.toast.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.el?.toast?.classList.add('hidden');
    }, 2400);
  }

  spawnFloatingTag(x, y, text, tone = 'amber') {
    const layer = this.el?.floatLayer;
    if (!layer || !text) return;
    const tag = document.createElement('div');
    tag.className = `wg-float-tag tone-${tone}`;
    tag.textContent = text;
    tag.style.left = `${Math.max(70, Math.min(window.innerWidth - 70, x))}px`;
    tag.style.top = `${Math.max(85, Math.min(window.innerHeight - 170, y))}px`;
    layer.appendChild(tag);
    setTimeout(() => tag.remove(), 1450);
  }

  clearBadges() {
    if (!this.el?.badgesLayer) return;
    this.el.badgesLayer.innerHTML = '';
    this.badgeEls.clear();
    this.badgeTransforms.clear();
  }

  syncCityBadges(projected) {
    if (!this.visible || !this.el?.badgesLayer) return;
    const seen = new Set();
    for (const item of projected) {
      seen.add(item.id);
      const c = item.city;
      let el = this.badgeEls.get(item.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'wg-city-badge';
        this.el.badgesLayer.appendChild(el);
        this.badgeEls.set(item.id, el);
      }

      const opCls = c.isOutpost ? ' is-outpost' : '';
      const dispName = c.isOutpost ? (c.badgeName || c.name) : c.name;
      const opIcoHtml = c.isOutpost ? `<span class="wg-cb-op-ico">${esc(c.outpostIcon || '◆')}</span>` : '';

      if (c.fogged) {
        const key = `fog|${c.owner}|${c.isOutpost ? 1 : 0}|${dispName}|${c.highlight || ''}`;
        if (el.dataset.sig !== key) {
          el.dataset.sig = key;
          el.className = `wg-city-badge fogged${opCls}${c.highlight ? ` hl-${c.highlight}` : ''}`;
          el.innerHTML = `${opIcoHtml}<span class="wg-cb-name">${esc(dispName)}</span><span class="wg-cb-fog" title="戰爭迷霧：情報不明">？</span>`;
        }
      } else {
        const starsHtml = c.unit && c.unit.rank > 0
          ? `<span class="wg-cb-stars" title="老兵等級 ${c.unit.rank}（攻防 +${c.unit.rank * 10}%）">${'★'.repeat(c.unit.rank)}</span>`
          : '';
        const unitHtml = c.unit
          ? `<span class="wg-cb-unit ${c.unit.faction}${c.unit.unsupplied ? ' unsupplied' : ''}">${esc(WG_UNIT_TYPES[c.unit.type]?.icon || '')}${starsHtml}${c.unit.strength}</span>`
          : '';
        const cmdHtml = c.unit?.commanderShortName
          ? `<span class="wg-cb-cmd" title="${esc(c.unit.commanderName || c.unit.commanderShortName)}">🎖${esc(c.unit.commanderShortName)}</span>`
          : '';
        const cpHtml = (c.cpBonus || 0) > 0
          ? `<span class="wg-cb-cp" title="控制者每回合額外獲得 +${c.cpBonus} CP">+${c.cpBonus}CP</span>`
          : '';
        const statusHtml = [
          c.hasNullPylon ? `<span class="wg-cb-pylon" title="反空間抑制塔：庇護周邊 1 格免疫四代過載與折減、降速 -3%/回合">📡</span>` : '',
          c.hasWarFoundry ? `<span class="wg-cb-foundry" title="佔領區合成兵工廠：+8 IP/回合、可就地徵兵、上限 +2">⚙</span>` : '',
          c.hasAirfield ? `<span class="wg-cb-airfield" title="前進野戰機場：可徵召空運旅、起飛 +100km 且免嚴冬縮程">✈</span>` : '',
          c.unit?.entrenched ? `<span class="wg-cb-entrench" title="掘壕固守 +25% 防禦">🛡</span>` : '',
          c.unit?.shocked ? `<span class="wg-cb-shock" title="空間震盪癱瘓">⚡</span>` : '',
          c.unit?.blitzReady ? `<span class="wg-cb-blitz" title="閃擊穿插：本回合可免費再動！">再動</span>` : '',
          c.breached ? `<span class="wg-cb-breach" title="魔導掘進機破堡中">⛏</span>` : '',
          c.ambushed ? `<span class="wg-cb-ambush" title="${esc(WG_FACTIONS[c.ambushOwner]?.shortName || '己方')}地下絲網伏擊佈設中">🕸</span>` : '',
          c.sabotaged ? `<span class="wg-cb-sab" title="斷橋中">✕</span>` : (c.unit?.unsupplied ? `<span class="wg-cb-warn" title="斷補 -40%">!</span>` : '')
        ].join('');
        const objDot = c.isObjective ? `<i class="wg-cb-obj"></i>` : '';

        const key = `${c.owner}|${c.isOutpost ? 1 : 0}|${c.cpBonus || 0}|${dispName}|${c.highlight || ''}|${c.isObjective ? 1 : 0}|${c.hasAirfield ? 1 : 0}|${c.hasNullPylon ? 1 : 0}|${c.hasWarFoundry ? 1 : 0}|${c.sabotaged ? 1 : 0}|${c.breached ? 1 : 0}|${c.ambushed ? 1 : 0}:${c.ambushOwner || ''}|${c.unit ? `${c.unit.faction}:${c.unit.type}:${c.unit.strength}:${c.unit.unsupplied ? 1 : 0}:${c.unit.rank || 0}:${c.unit.entrenched ? 1 : 0}:${c.unit.shocked ? 1 : 0}:${c.unit.blitzReady ? 1 : 0}:${c.unit.commanderId || ''}` : 'none'}`;
        if (el.dataset.sig !== key) {
          el.dataset.sig = key;
          el.className = `wg-city-badge owner-${c.owner}${opCls}${c.highlight ? ` hl-${c.highlight}` : ''}`;
          el.innerHTML = `${objDot}${opIcoHtml}<span class="wg-cb-name">${esc(dispName)}</span>${cpHtml}${unitHtml}${cmdHtml}${statusHtml}`;
        }
      }

      const tf = `translate3d(${item.x.toFixed(1)}px, ${(item.y - 16).toFixed(1)}px, 0) translate(-50%, -100%)`;
      if (this.badgeTransforms.get(item.id) !== tf) {
        el.style.transform = tf;
        this.badgeTransforms.set(item.id, tf);
      }
      if (el.style.display !== 'flex') el.style.display = 'flex';
    }

    for (const [id, el] of this.badgeEls.entries()) {
      if (!seen.has(id) && el.style.display !== 'none') {
        el.style.display = 'none';
      }
    }
  }

  formatTooltip(hit, engine, uiState = {}) {
    if (!hit || !engine) return '';
    const {
      selectedUnitId = null,
      selectedPowerId = null,
      selectedCommanderId = null,
      selectedEngineerId = null,
      actionMode = 'default',
      recruitType = null,
      replayActive = false
    } = uiState;

    if (replayActive) return '';

    const viewing = engine.getViewingFaction();
    const isFoggedCity = (cid) => Boolean(engine.state.fogOfWar && !engine.isCityVisible(cid, viewing));

    // 名將派駐模式 Tooltip
    if (selectedCommanderId && (hit.type === 'wgUnit' || hit.type === 'wgCity')) {
      const cmdDef = WG_COMMANDERS[selectedCommanderId];
      const u = hit.type === 'wgUnit' ? engine.getUnitById(hit.unitId) : engine.getUnitAtCity(hit.cityId);
      if (cmdDef) {
        if (u && !isFoggedCity(u.cityId)) {
          const chk = engine.canAssignCommander(selectedCommanderId, u.id, engine.state.activeFaction);
          return `
            <div class="tt-title" style="color:#fde047">🎖 派駐 ${esc(cmdDef.name)} → ${esc(u.name)}</div>
            <div class="tt-meta" style="color:${chk.ok ? '#4ade80' : '#f87171'};font-weight:700">${chk.ok ? `點擊立即就任（-${WG_COMMANDER_COST_CP} CP）` : esc(chk.reason)}</div>
            <div class="tt-meta" style="color:#cbd5e1">${esc(cmdDef.desc)}</div>
          `;
        }
        return `
          <div class="tt-title" style="color:#fde047">🎖 派駐 ${esc(cmdDef.name)}</div>
          <div class="tt-meta" style="color:#f87171">請點擊己方、滿補給且未配將的部隊</div>
        `;
      }
    }

    // 工兵建設模式 Tooltip
    if (selectedEngineerId && (hit.type === 'wgCity' || hit.type === 'wgUnit')) {
      const proj = WG_ENGINEER_BY_ID[selectedEngineerId];
      const city = WG_CITY_BY_ID[hit.cityId];
      if (proj && city) {
        const chk = engine.canExecuteEngineer(selectedEngineerId, city.id, engine.state.activeFaction);
        return `
          <div class="tt-title" style="color:#22d3ee">${esc(proj.icon)} ${esc(proj.name)} → ${esc(city.shortName)}</div>
          <div class="tt-meta" style="color:${chk.ok ? '#4ade80' : '#f87171'};font-weight:700">${chk.ok ? `點擊立即施工（-${proj.costIp} IP）` : esc(chk.reason)}</div>
          <div class="tt-meta" style="color:#cbd5e1">${esc(proj.desc)}</div>
        `;
      }
    }

    // 戰術大招選目標模式 Tooltip 預告
    if (selectedPowerId && (hit.type === 'wgCity' || hit.type === 'wgUnit')) {
      const power = WG_POWER_BY_ID[selectedPowerId];
      const cityId = hit.cityId;
      const city = WG_CITY_BY_ID[cityId];
      const effCost = engine.getEffectivePowerCost(selectedPowerId, engine.state.activeFaction);
      const targets = engine.getPowerTargets(selectedPowerId, engine.state.activeFaction);
      const valid = targets.some((t) => (hit.unitId && t.unitId === hit.unitId) || t.cityId === cityId);
      if (power && city) {
        return `
          <div class="tt-title" style="color:#e879f9">${esc(power.icon)} ${esc(power.name)} → ${esc(city.shortName)}</div>
          <div class="tt-meta" style="color:${valid ? '#4ade80' : '#f87171'};font-weight:700">${valid ? `點擊立即施放（-${effCost} CP）` : '非此大招之合法可見目標'}</div>
          <div class="tt-meta" style="color:#cbd5e1">${esc(power.desc)}</div>
        `;
      }
    }

    if (hit.type === 'wgUnit') {
      const u = engine.getUnitById(hit.unitId);
      if (!u) return '';
      if (isFoggedCity(u.cityId)) return '';
      const def = getUnitProfile(u.type, u.faction);
      const fac = WG_FACTIONS[u.faction];
      const city = WG_CITY_BY_ID[u.cityId];
      // 若選中的是己方且懸停在敵軍上，直接顯示交戰預期修正（不洩漏敵方伏擊！）
      if (selectedUnitId && selectedUnitId !== u.id && u.faction !== engine.state.activeFaction) {
        const prev = engine.previewCombat(selectedUnitId, u.cityId);
        if (prev) return this._buildCombatTooltipHtml(city, u, prev);
      }
      const cmdDef = u.commanderId ? WG_COMMANDERS[u.commanderId] : null;
      const rankTxt = u.rank > 0 ? ` · <span style="color:#fde047">${'★'.repeat(u.rank)} (+${u.rank * 10}%)</span>` : '';
      const statusBits = [];
      if (u.entrenched) statusBits.push('<span style="color:#38bdf8">🛡 築壘 +25%</span>');
      if ((u.shockedTurns || 0) > 0 || u.shockedThisTurn) statusBits.push('<span style="color:#c084fc">⚡ 震盪癱瘓</span>');
      if (u.unsupplied) statusBits.push('<span style="color:#fb923c;font-weight:700">⚠ 斷補 -40%</span>');
      else statusBits.push('<span style="color:#4ade80">補給暢通</span>');
      return `
        <div class="tt-title" style="color:${esc(fac.accent)}">${esc(def.icon)} ${esc(u.name)}${rankTxt}</div>
        <div class="tt-meta">${esc(fac.shortName)} · ${esc(def.name)} · 駐地 ${esc(city?.shortName || u.cityId)} · 戰力 ${u.strength}/100</div>
        <div class="tt-meta">攻 ${def.attack} / 防 ${def.defense} · ${statusBits.join(' · ')}${u.hasActed ? ' · 已行動' : ' · 待命'}</div>
        ${cmdDef ? `<div class="tt-meta" style="color:#fde047;margin-top:2px">🎖 ${esc(cmdDef.name)}（${esc(cmdDef.shortTrait)}）</div>` : ''}
        <div class="tt-meta" style="color:#cbd5e1;margin-top:2px">${esc(def.trait)}</div>
      `;
    }

    if (hit.type === 'wgCity') {
      const c = WG_CITY_BY_ID[hit.cityId];
      if (!c) return '';
      const terrain = WG_TERRAIN_META[c.terrain] || WG_TERRAIN_META.plains;

      // 戰爭迷霧遮罩：不顯示敵軍兵力、名將、伏擊或交戰預期
      if (isFoggedCity(c.id)) {
        return `
          <div class="tt-title" style="color:#94a3b8">🌫 ${c.isOutpost ? `${esc(c.outpostIcon || '◆')} ` : ''}${esc(c.shortName)}</div>
          <div class="tt-meta">${esc(terrain.short)}${c.isOutpost ? ' · 野戰據點（禁一般徵兵）' : c.isPort ? ' · 港城' : ''}</div>
          ${(c.cpBonus || 0) > 0 ? `<div class="tt-meta" style="color:#e879f9;font-weight:700">⚡ 戰術點紅利：控制者每回合額外 +${c.cpBonus} CP</div>` : ''}
          <div class="tt-meta" style="color:#cbd5e1">情報不明（需鄰近控制城／部隊、空運旅或艦隊偵察）</div>
        `;
      }

      const owner = engine.state.cityOwners[c.id];
      const occupant = engine.getUnitAtCity(c.id);

      if (recruitType) {
        const chk = engine.canRecruitAt(c.id, recruitType, engine.state.activeFaction);
        return `
          <div class="tt-title">${esc(c.shortName)} · 徵召 ${esc(getUnitProfile(recruitType, engine.state.activeFaction).name)}</div>
          <div class="tt-meta" style="color:${chk.ok ? '#4ade80' : '#f87171'};font-weight:700">${chk.ok ? '點擊立即編組部署（-IP）' : esc(chk.reason)}</div>
        `;
      }

      if (selectedUnitId && owner !== engine.state.activeFaction && !c.neutral) {
        const sel = engine.getUnitById(selectedUnitId);
        if (sel && sel.faction === engine.state.activeFaction && !sel.hasActed) {
          const reach = engine.getReachableTargets(selectedUnitId);
          if (actionMode === 'sabotage' && reach.sabotage.some((x) => x.cityId === c.id)) {
            const isVictor = sel.commanderId === 'cmd_victor';
            return `
              <div class="tt-title" style="color:#facc15">💣 空降破襲：${esc(c.shortName)}</div>
              <div class="tt-meta">點擊立即炸斷此鐵路樞紐 ${isVictor ? '3 回合（維克多免反傷）' : '2 回合'}，阻斷敵軍 BFS 補給網</div>
              ${occupant && !isVictor ? '<div class="tt-meta" style="color:#fb923c">城內有敵軍駐防，突襲部隊將承受輕微損耗</div>' : ''}
            `;
          }
          if (actionMode === 'bombard' && reach.bombard.some((x) => x.cityId === c.id)) {
            return `
              <div class="tt-title" style="color:#38bdf8">💥 艦砲砲擊：${esc(c.shortName)}</div>
              <div class="tt-meta">${c.minefield ? '可同時清除帝都灣水雷陣 2 回合並削弱駐軍' : '跨海砲擊削弱港城敵軍戰力'}</div>
            `;
          }
          const atkMeta = reach.attack.find((x) => x.cityId === c.id);
          if (atkMeta) {
            const prev = engine.previewCombat(selectedUnitId, c.id, atkMeta);
            if (prev) return this._buildCombatTooltipHtml(c, occupant, prev);
          }
        }
      }

      const supplyTxt = c.neutral
        ? '武裝中立緩衝區（禁入）'
        : engine.isCitySabotaged(c.id)
          ? `斷橋修復中（剩 ${engine.state.sabotageTurns[c.id]} 回合）`
          : engine.getCitySupplyState(c.id, owner)
            ? (engine.getCitySupplyState(c.id, owner) === 'trunk' ? '鐵／海幹線滿額補給' : '末段陸路補給')
            : '⚠ 斷補（無連線回補給源）';

      const ambush = engine.getCityAmbush(c.id);
      const showAmbush = Boolean(ambush && ambush.turns > 0 && (viewing === 'all' || ambush.faction === viewing));
      const ambushOwnerLabel = viewing === 'all' ? (WG_FACTIONS[ambush?.faction]?.shortName || '雙方') : '己方';
      const occCmd = occupant?.commanderId ? WG_COMMANDERS[occupant.commanderId] : null;

      return `
        <div class="tt-title">${c.isOutpost ? `${esc(c.outpostIcon || '◆')} ` : ''}${esc(c.shortName)} <span class="muted">(${esc(WG_FACTIONS[owner]?.shortName || owner)})</span></div>
        <div class="tt-meta">${esc(terrain.short)} · 軍工 +${engine.getCityIpYield(c.id)} IP${c.isPort ? ' · 港城' : ''}${engine.hasAirfield(c.id) ? ' · <span style="color:#67e8f9">✈ 野戰機場</span>' : ''}${engine.hasNullPylon?.(c.id) ? ' · <span style="color:#c084fc">📡 反空間抑制塔</span>' : ''}${engine.hasWarFoundry?.(c.id) ? ' · <span style="color:#fbbf24">⚙ 合成兵工廠 (+8 IP)</span>' : ''}${c.minefield ? (engine.isMinefieldActive(c.id) ? ' · ⚠ 水雷陣' : ' · 已掃雷') : ''}</div>
        ${engine.isMagicThreatEnabled?.() && engine.isCityProtectedByNullPylon?.(c.id) ? '<div class="tt-meta" style="color:#c4b5fd">📡 受抑制塔庇護：免疫四代空間過載與折減</div>' : ''}
        ${c.isOutpost ? `<div class="tt-meta" style="color:#fde68a">◆ 野戰據點（禁一般徵兵${engine.hasAirfield(c.id) ? '；已建機場可編空運旅' : '，建機場可編空運旅'}）</div>` : ''}
        ${(c.cpBonus || 0) > 0 ? `<div class="tt-meta" style="color:#e879f9;font-weight:700">⚡ 戰術點紅利：每回合額外 +${c.cpBonus} CP</div>` : ''}
        <div class="tt-meta">${esc(supplyTxt)}</div>
        ${c.landmarkTrait ? `<div class="tt-meta" style="color:#fde68a">地標：${esc(c.landmarkTrait.name)}（${esc(c.landmarkTrait.short)}）</div>` : ''}
        ${engine.isCityFortBreached(c.id) ? '<div class="tt-meta" style="color:#e879f9;font-weight:700">⛏ 本回合遭掘進破堡（防禦無效化）</div>' : ''}
        ${showAmbush ? `<div class="tt-meta" style="color:#38bdf8;font-weight:700">🕸 ${esc(ambushOwnerLabel)}地下絲網伏擊（剩 ${ambush.turns} 回合，敵軍強攻先損 -20）</div>` : ''}
        ${occupant ? `<div class="tt-meta" style="color:#fde68a">駐軍：${esc(occupant.name)}${occCmd ? ` · 🎖${esc(occCmd.shortName)}` : ''}${occupant.rank > 0 ? ` ${'★'.repeat(occupant.rank)}` : ''}（${occupant.strength}）</div>` : '<div class="tt-meta muted">目前空防（無駐軍）</div>'}
      `;
    }

    return '';
  }

  _buildCombatTooltipHtml(city, defender, prev) {
    const winCol = prev.winPct >= 70 ? '#4ade80' : prev.winPct >= 45 ? '#facc15' : '#f87171';
    const mods = (prev.modifiers || [])
      .map((m) => `<div class="tt-mod ${m.tone}"><span>${esc(m.label)}</span><strong>${esc(m.value)}</strong></div>`)
      .join('');
    return `
      <div class="tt-title" style="color:#facc15">⚔ 交戰預期：${esc(city?.shortName || '')}${defender ? `（${esc(defender.name)}）` : '（空城）'}</div>
      <div class="tt-meta">勝率預測：<strong style="color:${winCol}">${prev.winPct}%</strong> · 戰力 ${prev.atkPower} vs ${prev.defPower}</div>
      <div class="tt-meta">預期戰損：我 <strong style="color:#fca5a5">-${prev.estAtkLoss}</strong> / 敵 <strong style="color:#86efac">${prev.isEmptyCity ? '無' : `-${prev.estDefLoss}`}</strong></div>
      ${mods ? `<div class="tt-mods">${mods}</div>` : ''}
    `;
  }

  render(engine, uiState = {}) {
    if (!this.root) return;
    const isReplaying = Boolean(uiState.replayActive);

    this.el.topbar?.classList.toggle('hidden', isReplaying);
    this.el.infoCard?.classList.toggle('hidden', isReplaying);
    this.el.dock?.classList.toggle('hidden', isReplaying);

    this._renderReplayBar(uiState);
    if (!isReplaying) {
      this._renderTopbar(engine, uiState);
      this._renderTutorialBanner(engine, uiState);
      this._renderInfoCard(engine, uiState);
      this._renderDock(engine, uiState);
      this.updateCombatPreview(uiState.combatPreview || null, Boolean(uiState.combatPreviewLocked));
    } else {
      if (this.el?.tutorialBanner) this.el.tutorialBanner.classList.add('hidden');
      if (this.el?.combatPreview) this.el.combatPreview.classList.add('hidden');
    }
    this._renderSetupModal(engine, uiState);
    this._renderSavesModal(uiState);
    this._renderVictoryModal(engine, uiState);
    this._renderGuideModal(uiState);
    this.syncLayoutMetrics();
  }

  _renderTutorialBanner(engine, uiState) {
    const el = this.el?.tutorialBanner;
    if (!el) return;
    const tut = engine?.getTutorialState?.();
    if (!tut || !tut.active || engine.state.victory || uiState.showSetup) {
      el.classList.add('hidden');
      el.innerHTML = '';
      return;
    }
    const step = tut.currentStep;
    const dotsHtml = Array.from({ length: tut.totalSteps }, (_, idx) => {
      const done = idx < tut.stepIndex;
      const cur = idx === tut.stepIndex;
      return `<span class="wg-tut-dot ${done ? 'done' : cur ? 'current' : ''}" title="步驟 ${idx + 1}">${done ? '✓' : idx + 1}</span>`;
    }).join('');
    el.classList.remove('hidden');
    el.innerHTML = `
      <div class="wg-tut-head">
        <span class="wg-tut-badge">🎓 互動教學</span>
        <div class="wg-tut-dots">${dotsHtml}</div>
        <span class="wg-tut-step-title">${step ? `步驟 ${step.stepNum}/${tut.totalSteps}：${esc(step.title)}` : '全數教學步驟已完成！請奪取最後目標！'}</span>
        <div class="wg-tut-actions">
          ${step?.hintCityId ? `<button type="button" class="wg-mini-btn" data-wg-act="focus-tutorial-city" data-wg-id="${esc(step.hintCityId)}">🎯 定位目標</button>` : ''}
          <button type="button" class="wg-mini-btn" data-wg-act="skip-tutorial">跳過教學</button>
        </div>
      </div>
      ${step ? `<div class="wg-tut-body"><strong>${esc(step.objective)}</strong><span class="wg-tut-tip">提示：${esc(step.tip)}</span></div>` : ''}
    `;
  }

  updateCombatPreview(prev, locked = false) {
    const el = this.el?.combatPreview;
    if (!el) return;
    if (!prev) {
      el.classList.add('hidden');
      el.innerHTML = '';
      return;
    }
    const kind = prev.actionKind || 'attack';
    const verdict = prev.verdict || 'even';
    const verdictLabel = prev.verdictLabel || '推演中';
    const atkDef = WG_UNIT_TYPES[prev.attacker?.type] || {};
    const atkPortrait = prev.attacker?.commanderId ? getPortraitUrl(prev.attacker.commanderId) : null;
    const defDef = prev.defender ? (WG_UNIT_TYPES[prev.defender.type] || {}) : null;
    const defPortrait = prev.defender?.commanderId ? getPortraitUrl(prev.defender.commanderId) : null;
    const atkRemainPct = Math.max(0, Math.min(100, prev.estAtkRemaining ?? prev.attacker?.strength ?? 0));
    const atkCurPct = Math.max(0, Math.min(100, prev.attacker?.strength ?? 0));
    const defRemainPct = Math.max(0, Math.min(100, prev.estDefRemaining ?? 0));
    const defCurPct = Math.max(0, Math.min(100, prev.defender?.strength ?? 0));

    const modsHtml = (prev.modifiers || []).map((m) => `
      <div class="wg-cp-mod tone-${esc(m.tone || 'neutral')}">
        <span>${esc(m.label)}</span>
        <strong>${esc(m.value)}</strong>
      </div>
    `).join('');

    const titlePrefix = kind === 'sabotage' ? '💣 空降破襲預估' : kind === 'bombard' ? '💥 艦砲砲擊預估' : '⚔ 攻防推演預估';
    const confirmLabel = kind === 'sabotage' ? '💣 確認空降破襲' : kind === 'bombard' ? '💥 確認艦砲砲擊' : '⚔ 確認發動攻勢';

    el.classList.remove('hidden');
    el.className = `panel wg-combat-preview verdict-${esc(verdict)}${locked ? ' is-locked' : ''}`;
    el.innerHTML = `
      <div class="wg-cp-head">
        <div class="wg-cp-title">${titlePrefix}：${esc(prev.city?.name || '')}</div>
        <span class="wg-cp-verdict verdict-${esc(verdict)}">${esc(verdictLabel)}</span>
      </div>
      <div class="wg-cp-odds mono">
        ${kind === 'attack'
          ? `<span>勝率 <strong>${prev.winPct}%</strong></span><span>戰力 ${prev.atkPower} vs ${prev.defPower}</span>${prev.willCaptureEstimate ? '<span class="wg-cp-cap">可望奪城</span>' : ''}`
          : kind === 'sabotage'
            ? `<span>斷橋 <strong>${prev.turns} 回合</strong></span><span>切斷敵軍補給</span>`
            : `<span>安全射程</span><span>${prev.clearsMine ? '清除水雷 2T' : '壓制守軍'}</span>`}
      </div>
      <div class="wg-cp-versus">
        <div class="wg-cp-side atk">
          <div class="wg-cp-unit-row">
            ${atkPortrait ? `<img class="wg-cp-portrait" src="${esc(atkPortrait)}" alt="" />` : `<span class="wg-cp-ico">${esc(atkDef.icon || '▲')}</span>`}
            <div class="wg-cp-unit-meta">
              <div class="wg-cp-unit-name">${esc(prev.attacker?.name || '我方')}</div>
              <div class="wg-cp-hp mono">${prev.attacker?.strength ?? 0} → <strong>${prev.estAtkRemaining ?? 0}</strong> <span class="loss">${(prev.estAtkLoss || 0) > 0 ? `(-${prev.estAtkLoss})` : '(無損)'}</span></div>
            </div>
          </div>
          <div class="wg-cp-bar"><i class="cur" style="width:${atkCurPct}%"></i><i class="rem atk" style="width:${atkRemainPct}%"></i></div>
        </div>
        <div class="wg-cp-side def">
          <div class="wg-cp-unit-row">
            ${prev.defender
              ? `${defPortrait ? `<img class="wg-cp-portrait" src="${esc(defPortrait)}" alt="" />` : `<span class="wg-cp-ico">${esc(defDef?.icon || '▲')}</span>`}`
              : `<span class="wg-cp-ico">🏳</span>`}
            <div class="wg-cp-unit-meta">
              <div class="wg-cp-unit-name">${prev.defender ? esc(prev.defender.name) : '無駐軍（空城）'}</div>
              <div class="wg-cp-hp mono">${prev.defender ? `${prev.defender.strength} → <strong>${prev.estDefRemaining ?? 0}</strong> <span class="loss">${(prev.estDefLoss || 0) > 0 ? `(-${prev.estDefLoss})` : '(不變)'}</span>` : '—'}</div>
            </div>
          </div>
          <div class="wg-cp-bar">${prev.defender ? `<i class="cur" style="width:${defCurPct}%"></i><i class="rem def" style="width:${defRemainPct}%"></i>` : ''}</div>
        </div>
      </div>
      ${modsHtml ? `<div class="wg-cp-mods">${modsHtml}</div>` : ''}
      ${locked ? `
        <div class="wg-cp-actions">
          <button type="button" class="wg-endturn-btn wg-cp-confirm" data-wg-act="confirm-locked-action">${confirmLabel}</button>
          <button type="button" class="wg-mini-btn" data-wg-act="cancel-locked-action">取消</button>
        </div>
      ` : '<div class="wg-cp-foot-hint">右方為預估戰損；實際數值仍含戰術浮動與隱蔽伏擊。</div>'}
    `;
  }

  _renderSavesModal(uiState = {}) {
    const layer = this.el?.savesLayer;
    if (!layer) return;
    if (!uiState.savesOpen) {
      layer.classList.add('hidden');
      layer.innerHTML = '';
      return;
    }
    const slots = uiState.saveSlots || [];
    const canSave = Boolean(uiState.hasStarted && !uiState.victory);
    const desktopBadge = isDesktopSaveAvailable() ? '<span class="save-desk-badge">🖥 本機磁碟同步</span>' : '<span class="save-desk-badge web">🌐 瀏覽器存檔</span>';
    const rowsHtml = slots.map((slot) => `
      <div class="save-slot-row ${slot.exists ? 'filled' : 'empty'}">
        <div class="save-slot-head">
          <span class="save-slot-tag">${slot.isAuto ? 'AUTO' : esc(slot.defaultName)}</span>
          ${slot.isAuto
            ? `<strong class="save-slot-name">${esc(slot.label)}</strong>`
            : `<input type="text" class="save-slot-input" data-wg-slot-label="${esc(slot.slotId)}" value="${esc(slot.label)}" maxlength="28" placeholder="${esc(slot.defaultName)}" />`}
          <span class="save-slot-time mono">${slot.exists ? esc(formatSaveTimestamp(slot.savedAt)) : '空槽位'}</span>
        </div>
        <div class="save-slot-meta">${slot.exists ? esc(slot.summary || '進行中戰局') : '尚無存檔資料'}</div>
        <div class="save-slot-actions">
          ${!slot.isAuto ? `<button type="button" class="ctrl-btn small" data-wg-act="save-slot" data-wg-id="${esc(slot.slotId)}" ${!canSave ? 'disabled title="請先開局再手動存檔"' : ''}>💾 儲存</button>` : ''}
          <button type="button" class="wg-mini-btn ${slot.exists ? 'active' : ''}" data-wg-act="load-slot" data-wg-id="${esc(slot.slotId)}" ${!slot.exists ? 'disabled' : ''}>▶ 讀取</button>
          <button type="button" class="ctrl-btn small" data-wg-act="delete-slot" data-wg-id="${esc(slot.slotId)}" ${!slot.exists ? 'disabled' : ''}>刪除</button>
        </div>
      </div>
    `).join('');

    layer.classList.remove('hidden');
    layer.innerHTML = `
      <section class="panel save-slots-modal">
        <header class="save-modal-head">
          <div>
            <div class="wg-tb-kicker mono">WARGAME SAVE MANAGER · v7.5 ${desktopBadge}</div>
            <h2 class="wg-sm-title">戰棋多槽存／讀檔管理</h2>
          </div>
          <button type="button" class="ctrl-btn small" data-wg-act="close-saves">關閉 ✕</button>
        </header>
        <div class="save-slots-list">${rowsHtml}</div>
      </section>
    `;
  }

  _renderReplayBar(uiState) {
    if (!this.el?.replayBar) return;
    if (!uiState.replayActive || !uiState.replayInfo) {
      this.el.replayBar.classList.add('hidden');
      this.el.replayBar.innerHTML = '';
      return;
    }
    const r = uiState.replayInfo;
    const pct = r.total > 1 ? ((r.index / (r.total - 1)) * 100) : 100;
    this.el.replayBar.classList.remove('hidden');
    this.el.replayBar.innerHTML = `
      <div class="wg-rb-head">
        <span class="wg-rb-title">縮時回放：第 ${r.turn} 回合 · ${esc(r.seasonIcon || '')}${esc(r.seasonName || '')} · <span class="wg-rb-headline">${esc(r.headline || '')}</span></span>
        <span class="wg-rb-meta mono">${r.index + 1} / ${r.total}</span>
        <button type="button" class="wg-ff-btn" data-wg-act="stop-replay" title="結束回放 (Esc)">⏭ 結束回放</button>
      </div>
      <div class="wg-rb-track"><i style="width:${pct.toFixed(1)}%"></i></div>
    `;
  }

  _renderTopbar(engine, uiState) {
    const st = engine.state;
    const fac = WG_FACTIONS[st.activeFaction];
    const econ = engine.getFactionEconomy(st.activeFaction);
    const obj = engine.getObjectiveProgress();
    const season = engine.getCurrentSeason();
    const myCp = st.cp?.[st.activeFaction] || 0;
    const cpGain = engine.getFactionCpPerTurn(st.activeFaction);
    const cpPct = Math.max(0, Math.min(100, (myCp / WG_MAX_CP) * 100));
    const cpTitle = `戰術指揮點：基礎 +${cpGain.base}/回合${cpGain.bonus > 0 ? `、${cpGain.sources.map((s) => `${s.name} +${s.bonus}`).join('、')}` : ''}，交戰 +6，奪城 +12，上限 100`;
    const isSpectator = engine.isSpectatorMode();
    const specPaused = Boolean(uiState.spectatorPaused);
    const specSpeed = uiState.spectatorSpeed || 1;
    const isAi = uiState.aiBusy || !engine.isHumanTurn();
    const statusTagHtml = isSpectator && !st.victory
      ? ` <small class="wg-ai-tag ${specPaused ? 'paused' : ''}">${specPaused ? '觀戰已暫停' : `觀戰 ${specSpeed}×`}</small>`
      : (isAi && !st.victory ? ' <small class="wg-ai-tag">AI 推演中</small>' : '');

    const actionsMode = (isSpectator && !st.victory) ? 'spectator' : (isAi && !st.victory ? 'ai' : 'human');

    const myUnitsCount = engine.getUnitsByFaction(st.activeFaction).length;
    const myUnitCap = engine.getFactionUnitCap?.(st.activeFaction) ?? 12;
    const magic = engine.getMagicThreatInfo?.() || { enabled: false };
    const magicTip = magic.enabled
      ? `四代魔法威脅 ${Math.round(magic.threat)}%（${magic.stage.label}）｜基礎 +${magic.baseRate}%/回合，重鎮壓制 ${magic.keyCitiesHeld} 座（-${magic.keyCityReduction}%），反空間抑制塔 ${magic.nullPylonCount} 座（-${magic.pylonReduction}%）→ 淨增速 +${magic.netDelta}%/回合。${magic.immuneToDeterrence ? '【已獲抑制塔免疫 100% 即死敗北】' : '【警告：無抑制塔時 100% 連 2 回合即敗北】'}\n${magic.stage.desc}`
      : '';
    const magicHtml = magic.enabled
      ? `
        <div class="wg-stat wg-magic-stat stage-${magic.stageIdx}" title="${esc(magicTip)}">
          <span class="lb">🔮 四代威脅</span>
          <span class="vl mono" style="color:${esc(magic.stage.color)}">${Math.round(magic.threat)}% <small>(+${magic.netDelta})</small>${magic.immuneToDeterrence ? ' <small class="wg-magic-shield" title="已有抑制塔庇護，免疫即死敗北">📡護</small>' : ''}</span>
          <div class="wg-magic-bar"><i style="width:${Math.max(0, Math.min(100, magic.threat)).toFixed(1)}%;background:${esc(magic.stage.color)}"></i></div>
        </div>
      `
      : '';

    if (this.el.tbDynamic) {
      const turnText = obj.turnLimit ? `第 ${st.turn} / ${obj.turnLimit} 回合` : `第 ${st.turn} 回合`;
      const activeFlagId = st.activeFaction === 'republic' ? 'lianggusi' : 'empire';
      this.el.tbDynamic.innerHTML = `
        <div class="wg-tb-turn">
          <span class="wg-tb-kicker mono">${esc(obj.scenarioTitle || 'EAST CONTINENT WARGAME')} · v7.6${isSpectator ? ' · 👁 上帝視角' : (st.fogOfWar ? ' · 🌫 迷霧' : '')}</span>
          <div class="wg-tb-title wg-tb-title-flag">${renderFlagHtml(activeFlagId, { size: 'sm' })}<span>${turnText} · <span style="color:${esc(fac.accent)}">${esc(fac.shortName)}</span>${statusTagHtml}</span></div>
        </div>
        <div class="wg-season-badge season-${esc(season.id)}" title="${esc(season.name)}：${esc(season.desc)}" style="--season-col:${esc(season.color)}">
          <span class="wg-sb-icon">${esc(season.icon)}</span>
          <div class="wg-sb-text">
            <span class="wg-sb-name">${esc(season.name)}</span>
            <span class="wg-sb-short">${esc(season.short)}</span>
          </div>
        </div>
        <div class="wg-tb-stats">
          <div class="wg-stat ${econ.blockaded ? 'warn' : ''}" title="${econ.blockaded ? '受到皇室海軍商道封鎖，淨收入 -30%' : '軍工淨收入'}">
            <span class="lb">軍工 IP</span>
            <span class="vl mono">${st.ip[st.activeFaction]} <small class="${econ.blockaded ? 'bad' : 'good'}">(+${econ.netIp})</small></span>
          </div>
          <div class="wg-stat wg-cp-stat" title="${esc(cpTitle)}">
            <span class="lb">指揮點 CP</span>
            <span class="vl mono">${myCp}<small class="muted">/${WG_MAX_CP}</small> <small class="good">(+${cpGain.total})</small></span>
            <div class="wg-cp-bar"><i style="width:${cpPct.toFixed(1)}%"></i></div>
          </div>
          ${magicHtml}
          <div class="wg-stat" title="當前陣營部隊編制上限（兩姑寺可建「佔領區合成兵工廠」各擴編 +2）">
            <span class="lb">編制</span>
            <span class="vl mono">${myUnitsCount}/${myUnitCap}</span>
          </div>
          <div class="wg-stat">
            <span class="lb">${obj.extended ? '終極征服' : '稱霸目標'}</span>
            <span class="vl mono">${obj.heldCount} / ${obj.total}</span>
          </div>
          <div class="wg-stat ${econ.unsuppliedUnits > 0 ? 'warn' : ''}">
            <span class="lb">斷補</span>
            <span class="vl mono">${econ.unsuppliedUnits}</span>
          </div>
        </div>
      `;
    }

    if (this.el.tbActions) {
      if (this._tbActionsMode !== actionsMode || !this.el.tbActions.firstElementChild) {
        const specControlsHtml = actionsMode === 'spectator'
          ? `
            <div class="wg-spec-controls" role="group" aria-label="AI 觀戰控制">
              <button type="button" class="wg-spec-btn pause" data-wg-act="toggle-spec-pause" title="暫停／繼續觀戰 (Space)">⏸ 暫停</button>
              <button type="button" class="wg-spec-btn speed" data-wg-act="cycle-spec-speed" title="切換觀戰速度 1× / 2× / 4×">速度 1×</button>
              <button type="button" class="wg-spec-btn ff" data-wg-act="fast-forward-ai" title="立即跳過並結算當前回合陣營">⏭ 跳過本回合</button>
              <button type="button" class="wg-spec-btn takeover rep" data-wg-act="takeover" data-wg-id="republic_vs_ai" title="立即中途接管兩姑寺共和國">🖐 接管兩姑寺</button>
              <button type="button" class="wg-spec-btn takeover coa" data-wg-act="takeover" data-wg-id="coalition_vs_ai" title="立即中途接管反白族聯軍">🖐 接管聯軍</button>
            </div>
          `
          : (actionsMode === 'ai' ? '<button type="button" class="wg-ff-btn" data-wg-act="fast-forward-ai" title="立即瞬間結算完畢當前 AI 回合">⏭ 快進結算</button>' : '');
        this.el.tbActions.innerHTML = `
          ${specControlsHtml}
          <button type="button" class="wg-mini-btn wg-undo-btn" data-wg-act="undo" title="悔棋：退回本回合上一步操作 (Ctrl+Z)" disabled>↩ 悔棋</button>
          <button type="button" class="wg-mini-btn" data-wg-act="toggle-confirm-mode" title="開啟後點擊敵目標先鎖定預估面板，再確認開火">確認開火 關</button>
          <button type="button" class="wg-mini-btn" data-wg-act="open-saves" title="開啟多槽存／讀檔視窗">💾 存檔</button>
          <button type="button" class="wg-mini-btn" data-wg-act="toggle-popdots" title="切換 3D 紫點人口層">紫點 關</button>
          <button type="button" class="wg-mini-btn" data-wg-act="toggle-sfx" title="切換合成音效">音效 開</button>
          <button type="button" class="wg-mini-btn wg-guide-btn" data-wg-act="open-guide" title="開啟輕戰棋新手指引 (H)">？指引</button>
          <button type="button" class="wg-mini-btn" data-wg-act="open-setup" title="切換戰役關卡或重新開始">切換戰役</button>
        `;
        this._tbActionsMode = actionsMode;
      }

      const undoBtn = this.el.tbActions.querySelector('[data-wg-act="undo"]');
      if (undoBtn) {
        const cnt = engine.getUndoCount?.() || 0;
        const can = Boolean(engine.canUndo?.() && actionsMode === 'human');
        undoBtn.disabled = !can;
        undoBtn.textContent = cnt > 0 ? `↩ 悔棋 (${cnt})` : '↩ 悔棋';
      }
      const confirmBtn = this.el.tbActions.querySelector('[data-wg-act="toggle-confirm-mode"]');
      if (confirmBtn) {
        const on = Boolean(uiState.confirmAttackMode);
        confirmBtn.classList.toggle('active', on);
        confirmBtn.textContent = on ? '確認開火 開' : '確認開火 關';
      }

      if (actionsMode === 'spectator') {
        const pauseBtn = this.el.tbActions.querySelector('[data-wg-act="toggle-spec-pause"]');
        if (pauseBtn) {
          pauseBtn.className = `wg-spec-btn ${specPaused ? 'resume' : 'pause'}`;
          pauseBtn.textContent = specPaused ? '▶ 繼續' : '⏸ 暫停';
        }
        const speedBtn = this.el.tbActions.querySelector('[data-wg-act="cycle-spec-speed"]');
        if (speedBtn) {
          speedBtn.textContent = `速度 ${specSpeed}×`;
        }
      }
      const popBtn = this.el.tbActions.querySelector('[data-wg-act="toggle-popdots"]');
      if (popBtn) {
        popBtn.classList.toggle('active', Boolean(uiState.showPopDots));
        popBtn.textContent = uiState.showPopDots ? '紫點 開' : '紫點 關';
      }
      const sfxBtn = this.el.tbActions.querySelector('[data-wg-act="toggle-sfx"]');
      if (sfxBtn) {
        sfxBtn.classList.toggle('active', !uiState.sfxMuted);
        sfxBtn.textContent = uiState.sfxMuted ? '音效 關' : '音效 開';
      }
      const guideBtn = this.el.tbActions.querySelector('[data-wg-act="open-guide"]');
      if (guideBtn) {
        guideBtn.classList.toggle('active', Boolean(uiState.guideOpen));
      }
    }
  }

  _renderInfoCard(engine, uiState) {
    const { selectedUnitId = null, selectedCityId = null } = uiState;
    const viewing = engine.getViewingFaction();
    const selUnit = selectedUnitId ? engine.getUnitById(selectedUnitId) : null;
    const cityId = selUnit ? selUnit.cityId : (selectedCityId || 'erna');
    const city = WG_CITY_BY_ID[cityId];
    const cityFogged = Boolean(engine.state.fogOfWar && city && !engine.isCityVisible(city.id, viewing));

    let detailHtml = '';
    if (selUnit && !cityFogged) {
      const uDef = getUnitProfile(selUnit.type, selUnit.faction);
      const fac = WG_FACTIONS[selUnit.faction];
      const terrain = WG_TERRAIN_META[city?.terrain || 'plains'];
      const rank = selUnit.rank || 0;
      const nextXp = rank < 3 ? WG_RANK_THRESHOLDS[rank + 1] : null;
      const xpTxt = nextXp ? `${selUnit.xp || 0}/${nextXp} XP` : `${selUnit.xp || 0} XP (滿星)`;
      const cmdDef = selUnit.commanderId ? WG_COMMANDERS[selUnit.commanderId] : null;
      const lorenzState = cmdDef?.id === 'cmd_lorenz'
        ? (engine.state.commanders?.cmd_lorenz?.lastStandUsed ? '（死守已觸發）' : '（死守待命）')
        : '';
      const airNote = selUnit.type === 'airborne' ? ` · 射程 ${engine.getUnitAirborneRangeKm(selUnit)} km` : '';
      detailHtml = `
        <div class="wg-ic-head">
          <span class="wg-ic-tag" style="color:${esc(fac.accent)}">${esc(fac.shortName)} · ${esc(uDef.name)}</span>
          <span class="wg-ic-str mono">${selUnit.strength} / 100</span>
        </div>
        <div class="wg-ic-title">${esc(uDef.icon)} ${esc(selUnit.name)} ${rank > 0 ? `<span class="wg-ic-stars">${'★'.repeat(rank)}</span>` : ''}</div>
        <div class="wg-ic-grid mono">
          <span>攻 ${uDef.attack} / 防 ${uDef.defense}</span>
          <span>維護 ${uDef.upkeep} IP</span>
          <span>老兵：${esc(xpTxt)}</span>
          <span>${esc(terrain.short)}${airNote}</span>
        </div>
        ${cmdDef ? `
          <div class="wg-ic-cmd">
            <div class="wg-ic-cmd-name">🎖 ${esc(cmdDef.name)} <small>${esc(cmdDef.title)}${lorenzState}</small></div>
            <div class="wg-ic-cmd-desc">${esc(cmdDef.desc)}</div>
          </div>
        ` : ''}
        <div class="wg-ic-supply ${selUnit.unsupplied ? 'bad' : 'good'}">
          ${selUnit.unsupplied ? '⚠ 斷補中：攻防 -40%、無法補員' : '✓ 補給暢通（連回補給源）'}
          ${selUnit.entrenched ? ' · 🛡 築壘 +25%' : ''}
          ${(selUnit.shockedTurns || 0) > 0 || selUnit.shockedThisTurn ? ' · ⚡ 震盪癱瘓' : ''}
          ${selUnit.blitzFollowupBonus ? ' · ⚡ 閃擊追擊 +10%' : ''}
        </div>
        <div class="wg-ic-trait">${esc(uDef.trait)}</div>
      `;
    } else if (city) {
      const terrain = WG_TERRAIN_META[city.terrain];
      if (cityFogged) {
        detailHtml = `
          <div class="wg-ic-head">
            <span class="wg-ic-tag" style="color:#94a3b8">🌫 戰爭迷霧 · 情報不明</span>
            <span class="wg-ic-str mono">—</span>
          </div>
          <div class="wg-ic-title">${esc(city.shortName)}${city.isPort ? ' ⚓' : ''}</div>
          <div class="wg-ic-grid mono">
            <span>${esc(terrain.short)}</span>
            <span>${city.isPort ? '港城節點' : '內陸節點'}</span>
          </div>
          <div class="wg-ic-supply">需鄰近控制城／部隊、空運旅或艦隊偵察後顯露駐軍與動態</div>
        `;
      } else {
        const owner = engine.state.cityOwners[city.id];
        const fac = WG_FACTIONS[owner] || WG_FACTIONS.neutral;
        const occ = engine.getUnitAtCity(city.id);
        const occCmd = occ?.commanderId ? WG_COMMANDERS[occ.commanderId] : null;
        const supplyType = engine.getCitySupplyState(city.id, owner);
        const ambush = engine.getCityAmbush(city.id);
        const showAmbush = Boolean(ambush && ambush.turns > 0 && (viewing === 'all' || ambush.faction === viewing));
        const ambushOwnerLabel = viewing === 'all' ? `${WG_FACTIONS[ambush?.faction]?.shortName || ''}` : '';
        detailHtml = `
          <div class="wg-ic-head">
            <span class="wg-ic-tag" style="color:${esc(fac.accent)}">${esc(fac.shortName)} · ${esc(city.nationName)}</span>
            <span class="wg-ic-str mono">+${engine.getCityIpYield(city.id)} IP</span>
          </div>
          <div class="wg-ic-title">${city.isOutpost ? `${esc(city.outpostIcon || '◆')} ` : ''}${esc(city.shortName)}${city.isPort ? ' ⚓' : ''}${engine.hasAirfield(city.id) ? ' ✈' : ''}${engine.hasNullPylon?.(city.id) ? ' 📡' : ''}${engine.hasWarFoundry?.(city.id) ? ' ⚙' : ''}${city.isObjective ? ' ★' : ''}</div>
          <div class="wg-ic-grid mono">
            <span>${esc(terrain.short)}</span>
            <span>${engine.hasWarFoundry?.(city.id) ? '兵工廠（可徵兵）' : city.isOutpost ? (engine.hasAirfield(city.id) ? '據點機場（空運）' : '據點（禁一般徵兵）') : city.isRecruitHub ? '可徵兵樞紐' : engine.hasAirfield(city.id) ? '機場（可編空運）' : '前線節點'}</span>
            ${(city.cpBonus || 0) > 0 ? `<span style="grid-column:1/-1;color:#e879f9;font-weight:700">⚡ 控制紅利：+${city.cpBonus} CP/回合</span>` : ''}
            ${city.resourceLabel ? `<span style="grid-column:1/-1;color:#fde68a">資源：${esc(city.resourceLabel)} (+${city.resourceBonus} IP)</span>` : ''}
            ${city.landmarkTrait ? `<span style="grid-column:1/-1;color:#a5f3fc">地標：${esc(city.landmarkTrait.name)}（${esc(city.landmarkTrait.short)}）</span>` : ''}
          </div>
          <div class="wg-ic-supply ${city.neutral ? '' : engine.isCitySabotaged(city.id) || !supplyType ? 'bad' : 'good'}">
            ${city.neutral
              ? '艾達旦聯邦武裝中立緩衝區'
              : engine.isCitySabotaged(city.id)
                ? `✕ 斷橋修復中（剩 ${engine.state.sabotageTurns[city.id]} 回合）`
                : supplyType
                  ? `✓ ${supplyType === 'trunk' ? '鐵／海幹線滿額補給' : '末段陸路補給'}`
                  : '⚠ 斷補孤城（無連線回補給源）'}
            ${engine.hasAirfield(city.id) ? ' · ✈ 野戰機場' : ''}
            ${engine.hasNullPylon?.(city.id) ? ' · 📡 反空間抑制塔' : ''}
            ${engine.hasWarFoundry?.(city.id) ? ' · ⚙ 合成兵工廠 (+8 IP)' : ''}
            ${engine.isMagicThreatEnabled?.() && engine.isCityProtectedByNullPylon?.(city.id) ? ' · 🛡 免疫四代干擾' : ''}
            ${engine.isCityFortBreached(city.id) ? ' · ⛏ 已破堡' : ''}
            ${showAmbush ? ` · 🕸 ${esc(ambushOwnerLabel)}設伏` : ''}
          </div>
          ${occCmd ? `<div class="wg-ic-cmd">${getPortraitUrl(occCmd.id) ? `<img class="wg-ic-cmd-portrait" src="${esc(getPortraitUrl(occCmd.id))}" alt="${esc(occCmd.name)}" />` : ''}<div class="wg-ic-cmd-name">🎖 ${esc(occCmd.name)} <small>${esc(occCmd.shortTrait)}</small></div></div>` : ''}
          <div class="wg-ic-trait">${occ ? `駐軍：${esc(occ.name)}${occ.rank > 0 ? ` ${'★'.repeat(occ.rank)}` : ''}（${occ.strength}）` : esc(city.desc)}</div>
        `;
      }
    }

    const cpGain = engine.getFactionCpPerTurn(engine.state.activeFaction);
    const cpStripHtml = `<div class="wg-ic-cp-strip mono">本方每回合 CP：<strong>+${cpGain.total}</strong>${cpGain.bonus > 0 ? ` <span class="wg-cp-src">（含${esc(cpGain.sources.map((s) => `${s.name} +${s.bonus}`).join('、'))}）</span>` : ''}</div>`;

    const logsHtml = (engine.state.logs || [])
      .slice(0, 6)
      .map((l) => `<div class="wg-log-row tone-${esc(l.tone)}"><span class="mono muted">T${l.turn}</span> ${esc(l.text)}</div>`)
      .join('');

    this.el.infoCard.innerHTML = `
      <div class="wg-ic-detail">${detailHtml}</div>
      ${cpStripHtml}
      <div class="wg-log-title">戰況速報</div>
      <div class="wg-log-list">${logsHtml}</div>
    `;
  }

  _renderDock(engine, uiState) {
    const {
      selectedUnitId = null,
      selectedPowerId = null,
      selectedCommanderId = null,
      selectedEngineerId = null,
      dockTab = 'powers',
      actionMode = 'default',
      recruitType = null,
      aiBusy = false
    } = uiState;

    const st = engine.state;
    const isHuman = engine.isHumanTurn() && !aiBusy && !st.victory;
    const myUnits = engine.getUnitsByFaction(st.activeFaction);
    const selUnit = selectedUnitId ? engine.getUnitById(selectedUnitId) : null;
    const isSelFriendly = Boolean(selUnit && selUnit.faction === st.activeFaction && !selUnit.hasActed && !selUnit.shockedThisTurn && isHuman);
    const reinforceCost = engine.getReinforceCost();
    const myIp = st.ip[st.activeFaction] || 0;
    const myCp = st.cp?.[st.activeFaction] || 0;

    const unitsStrip = myUnits.length === 0
      ? '<span class="wg-empty">目前無存活單位，請於空閒樞紐徵兵。</span>'
      : myUnits
          .map((u) => {
            const def = WG_UNIT_TYPES[u.type];
            const c = WG_CITY_BY_ID[u.cityId];
            const stars = u.rank > 0 ? `<span class="wg-uch-stars">${'★'.repeat(u.rank)}</span>` : '';
            const cmdDef = u.commanderId ? WG_COMMANDERS[u.commanderId] : null;
            const shocked = (u.shockedTurns || 0) > 0 || u.shockedThisTurn;
            return `
              <button type="button" class="wg-unit-chip ${u.id === selectedUnitId ? 'selected' : ''} ${u.hasActed ? 'acted' : ''} ${u.unsupplied ? 'unsupplied' : ''} ${shocked ? 'shocked' : ''}" data-wg-act="select-unit" data-wg-id="${esc(u.id)}" ${!isHuman ? 'disabled' : ''}>
                <span class="wg-uch-icon">${esc(def.icon)}</span>
                <span class="wg-uch-name">${esc(c?.shortName || u.cityId)}</span>
                ${cmdDef ? `<span class="wg-uch-cmd">🎖${esc(cmdDef.shortName)}</span>` : ''}
                ${stars}
                <span class="wg-uch-str mono">${u.strength}</span>
                ${u.entrenched ? '<span class="wg-uch-entrench">🛡</span>' : ''}
                ${shocked ? '<span class="wg-uch-shock">⚡</span>' : ''}
                ${u.unsupplied ? '<span class="wg-uch-warn">!</span>' : ''}
              </button>
            `;
          })
          .join('');

    let actionBtns = '';
    if (isSelFriendly) {
      const canReinf = engine.canReinforce(selUnit.id);
      actionBtns += `<button type="button" class="wg-act-btn" data-wg-act="reinforce" data-wg-id="${esc(selUnit.id)}" ${!canReinf.ok ? `disabled title="${esc(canReinf.reason)}"` : ''}>+補員 ${WG_REINFORCE_AMOUNT} (${reinforceCost} IP)</button>`;
      if (selUnit.type === 'infantry') {
        const canEnt = engine.canEntrench(selUnit.id);
        actionBtns += `<button type="button" class="wg-act-btn entrench" data-wg-act="entrench" data-wg-id="${esc(selUnit.id)}" ${!canEnt.ok ? `disabled title="${esc(canEnt.reason)}"` : 'title="消耗本回合行動掘壕固守，防禦 +25%"'}>🛡 掘壕固守</button>`;
      } else if (selUnit.type === 'airborne') {
        actionBtns += `<button type="button" class="wg-act-btn ${actionMode === 'sabotage' ? 'active-sab' : ''}" data-wg-act="set-action-mode" data-wg-id="${actionMode === 'sabotage' ? 'default' : 'sabotage'}">${actionMode === 'sabotage' ? '取消破襲' : '💣 空降破襲斷橋'}</button>`;
      } else if (selUnit.type === 'fleet') {
        actionBtns += `<button type="button" class="wg-act-btn ${actionMode === 'bombard' ? 'active-bm' : ''}" data-wg-act="set-action-mode" data-wg-id="${actionMode === 'bombard' ? 'default' : 'bombard'}">${actionMode === 'bombard' ? '取消砲擊' : '💥 艦砲破雷砲擊'}</button>`;
      }
    }

    // 下排 4 分頁內容
    let panelHtml = '';
    let hintTxt = '';

    if (dockTab === 'powers') {
      const powers = WG_TACTICAL_POWERS[st.activeFaction] || [];
      hintTxt = selectedPowerId
        ? `<strong style="color:#e879f9">點紫金目標施放</strong>`
        : `${myCp} CP · 快捷 1-4`;
      const btns = powers.map((p, idx) => {
        const cd = st.powerCooldowns?.[st.activeFaction]?.[p.id] || 0;
        const effCost = engine.getEffectivePowerCost(p.id, st.activeFaction);
        const effCd = engine.getEffectivePowerCooldown(p.id, st.activeFaction);
        const chk = engine.canUsePower(p.id, st.activeFaction);
        const isSelected = selectedPowerId === p.id;
        const disabled = !isHuman || (!isSelected && !chk.ok);
        const statusTxt = cd > 0 ? `CD ${cd}` : `${effCost} CP`;
        return `
          <button type="button" class="wg-power-btn ${isSelected ? 'active' : ''} ${cd > 0 ? 'cooldown' : ''}" data-wg-act="cast-power" data-wg-id="${esc(p.id)}" ${disabled ? 'disabled' : ''} title="[${idx + 1}] ${esc(p.name)}（${effCost} CP${effCd ? `，冷卻 ${effCd} 回合` : ''}）&#10;${esc(p.desc)}${!chk.ok && !isSelected ? `&#10;不可施放：${esc(chk.reason)}` : ''}">
            <span class="wg-pw-name"><kbd class="wg-kbd">${idx + 1}</kbd>${esc(p.icon)} ${esc(p.shortName)}</span>
            <span class="wg-pw-cost mono">${esc(statusTxt)}</span>
          </button>
        `;
      }).join('');
      panelHtml = `<div class="wg-power-grid">${btns}</div>`;
    } else if (dockTab === 'recruit') {
      hintTxt = recruitType
        ? `<strong style="color:#4ade80">點翠綠城部署</strong>`
        : `${myIp} IP · 每城 1 支`;
      const cards = WG_UNIT_TYPE_LIST.map((baseDef) => {
        const uDef = getUnitProfile(baseDef.id, st.activeFaction);
        const hubs = engine.getRecruitableCities(baseDef.id, st.activeFaction);
        const active = recruitType === baseDef.id;
        const disabled = !isHuman || myIp < uDef.cost || hubs.length === 0;
        const hint = hubs.length === 0 ? '無空閒樞紐' : `${hubs.length} 城可編`;
        return `
          <button type="button" class="wg-recruit-card ${active ? 'active' : ''}" data-wg-act="recruit-pick" data-wg-id="${esc(baseDef.id)}" ${disabled ? 'disabled' : ''} title="${esc(uDef.name)}&#10;${esc(uDef.trait)}">
            <div class="wg-rc-top">
              <span class="wg-rc-name">${esc(uDef.icon)} ${esc(uDef.name)}</span>
              <span class="wg-rc-cost mono">${uDef.cost} IP</span>
            </div>
            <div class="wg-rc-meta mono">攻${uDef.attack} 防${uDef.defense} · 維${uDef.upkeep} · ${esc(hint)}</div>
          </button>
        `;
      }).join('');
      panelHtml = `<div class="wg-recruit-grid">${cards}</div>`;
    } else if (dockTab === 'commanders') {
      hintTxt = selectedCommanderId
        ? `<strong style="color:#fde047">點金環部隊派駐</strong>`
        : `派駐 ${WG_COMMANDER_COST_CP} CP · 重傷 3T`;
      const list = WG_COMMANDER_LIST_BY_FACTION[st.activeFaction] || [];
      const cards = list.map((cmd) => {
        const cs = st.commanders?.[cmd.id] || { unitId: null, cooldown: 0 };
        const host = cs.unitId ? engine.getUnitById(cs.unitId) : null;
        const city = host ? WG_CITY_BY_ID[host.cityId] : null;
        const isSelected = selectedCommanderId === cmd.id;
        let stateClass = 'idle';
        let badgeTxt = `待命 ${WG_COMMANDER_COST_CP} CP`;
        let act = 'pick-commander';
        let disabled = !isHuman;

        if (host) {
          stateClass = 'active-host';
          badgeTxt = `駐 ${city?.shortName || host.cityId}`;
          act = 'focus-commander-unit';
          disabled = !isHuman;
        } else if ((cs.cooldown || 0) > 0) {
          stateClass = 'wounded';
          badgeTxt = `重傷 CD ${cs.cooldown}`;
          disabled = true;
        } else {
          const chk = engine.canAssignCommander(cmd.id, null, st.activeFaction);
          if (!isSelected && !chk.ok) disabled = true;
        }
        const pUrl = getPortraitUrl(cmd.id);
        return `
          <button type="button" class="wg-cmd-card ${stateClass} ${isSelected ? 'picking' : ''}" data-wg-act="${act}" data-wg-id="${esc(cmd.id)}" ${disabled ? 'disabled' : ''} title="${esc(cmd.name)}｜${esc(cmd.title)}&#10;${esc(cmd.desc)}">
            ${pUrl
              ? `<img class="wg-cmd-portrait" src="${esc(pUrl)}" alt="${esc(cmd.name)}" />`
              : `<span class="wg-cmd-portrait portrait-monogram">🎖</span>`}
            <div class="wg-cmd-info">
              <div class="wg-cmd-top">
                <span class="wg-cmd-name">${esc(cmd.name)}</span>
                <span class="wg-cmd-state mono">${esc(badgeTxt)}</span>
              </div>
              <div class="wg-cmd-meta">${esc(cmd.shortTrait)}</div>
            </div>
          </button>
        `;
      }).join('');
      panelHtml = `<div class="wg-cmd-grid">${cards}</div>`;
    } else {
      hintTxt = selectedEngineerId
        ? `<strong style="color:#22d3ee">點青藍城施工</strong>`
        : `${myIp} IP · 戰術工兵`;
      const visibleProjs = WG_ENGINEER_PROJECTS.filter((proj) => {
        if (proj.factionOnly && proj.factionOnly !== st.activeFaction) return false;
        if (proj.grandOnly && !engine.isMagicThreatEnabled?.()) return false;
        return true;
      });
      const cards = visibleProjs.map((proj) => {
        const chk = engine.canExecuteEngineer(proj.id, null, st.activeFaction);
        const targets = engine.getEngineerTargets(proj.id, st.activeFaction);
        const isSelected = selectedEngineerId === proj.id;
        const disabled = !isHuman || (!isSelected && !chk.ok);
        const builtCnt = proj.id === 'build_null_pylon'
          ? (engine.getNullPylonCount?.() || 0)
          : proj.id === 'build_war_foundry'
            ? (engine.getWarFoundryCount?.() || 0)
            : null;
        const capTag = (builtCnt !== null && proj.maxCount) ? ` [${builtCnt}/${proj.maxCount}]` : '';
        const metaNote = proj.id === 'build_null_pylon'
          ? '削威脅 -10%／降速 -3%／護 1 格'
          : proj.id === 'build_war_foundry'
            ? '+8 IP／可徵兵／上限 +2'
            : proj.id === 'build_airfield'
              ? '射程+100km／免嚴冬'
              : '即刻恢復 BFS 補給';
        return `
          <button type="button" class="wg-eng-card ${isSelected ? 'active' : ''}" data-wg-act="pick-engineer" data-wg-id="${esc(proj.id)}" ${disabled ? 'disabled' : ''} title="${esc(proj.name)}（${proj.costIp} IP）&#10;${esc(proj.desc)}${!chk.ok && !isSelected ? `&#10;不可施工：${esc(chk.reason)}` : ''}">
            <div class="wg-eng-top">
              <span class="wg-eng-name">${esc(proj.icon)} ${esc(proj.name)}${capTag}</span>
              <span class="wg-eng-cost mono">${proj.costIp} IP</span>
            </div>
            <div class="wg-eng-meta">${targets.length > 0 ? `${targets.length} 座合法城池` : '無合法目標'} · ${metaNote}</div>
          </button>
        `;
      }).join('');
      panelHtml = `<div class="wg-eng-grid wg-eng-count-${visibleProjs.length}">${cards}</div>`;
    }

    const tabs = [
      { id: 'powers', label: '戰術大招 [1-4]' },
      { id: 'recruit', label: '徵召新軍' },
      { id: 'commanders', label: '名將配屬' },
      { id: 'engineer', label: '工兵建設' }
    ];
    const tabsHtml = tabs.map((t) => `
      <button type="button" class="wg-tab-btn ${dockTab === t.id ? 'active' : ''}" data-wg-act="switch-dock-tab" data-wg-id="${t.id}">${esc(t.label)}</button>
    `).join('');

    this.el.dock.innerHTML = `
      <div class="wg-dock-top">
        <div class="wg-units-strip">${unitsStrip}</div>
        <div class="wg-unit-actions">${actionBtns}</div>
        <button type="button" class="wg-endturn-btn" data-wg-act="end-turn" ${!isHuman ? 'disabled' : ''} title="結束回合 (Enter)">
          ${engine.isSpectatorMode() && !st.victory ? (uiState.spectatorPaused ? '觀戰已暫停' : 'AI 雙邊觀戰中…') : (aiBusy ? 'AI 行動中…' : '結束回合 ▸')}
        </button>
      </div>
      <div class="wg-dock-tabbed">
        <div class="wg-dock-tabs-col">
          <div class="wg-dock-tabs" role="tablist">${tabsHtml}</div>
          <div class="wg-dock-tab-hint">${hintTxt}</div>
        </div>
        <div class="wg-dock-panel">${panelHtml}</div>
      </div>
    `;
  }

  _renderSetupModal(engine, uiState) {
    if (!uiState.showSetup) {
      this.el.setupLayer.classList.add('hidden');
      this.el.setupLayer.innerHTML = '';
      return;
    }

    const selectedScId = WG_SCENARIO_BY_ID[uiState.selectedScenarioId] ? uiState.selectedScenarioId : 'tut_whitewater';
    const selectedSc = WG_SCENARIO_BY_ID[selectedScId];
    const progress = uiState.campaignProgress || {};

    const scCards = WG_SCENARIOS.map((sc) => {
      const active = sc.id === selectedScId;
      const cleared = Boolean(progress[sc.id]?.cleared);
      const stars = '★'.repeat(sc.difficulty) + '☆'.repeat(5 - sc.difficulty);
      const cityCount = sc.activeCityIds ? sc.activeCityIds.length : WG_CITIES.length;
      return `
        <button type="button" class="wg-sc-card ${active ? 'active' : ''} ${sc.isTutorial ? 'is-tutorial' : ''} ${cleared ? 'cleared' : ''}" data-wg-act="pick-scenario" data-wg-id="${esc(sc.id)}">
          <div class="wg-sc-top">
            <span class="wg-sc-badge">${esc(sc.badge)}</span>
            <span class="wg-sc-stars">${stars}</span>
          </div>
          <div class="wg-sc-title">${esc(sc.title)}</div>
          <div class="wg-sc-meta mono">${cityCount} 節點 · ${sc.turnLimit ? `限 ${sc.turnLimit} 回合` : '無回合限制'}${cleared ? ` · <strong style="color:#4ade80">✓ 通關</strong>` : ''}</div>
        </button>
      `;
    }).join('');

    const allowedModes = Array.isArray(selectedSc.allowedModes) ? selectedSc.allowedModes : ['republic_vs_ai'];
    const cards = WG_MODES
      .filter((m) => allowedModes.includes(m.id))
      .map((m) => {
        const modeFlags = m.id === 'republic_vs_ai'
          ? renderFlagHtml('lianggusi', { size: 'sm' })
          : m.id === 'coalition_vs_ai'
            ? `${renderFlagHtml('empire', { size: 'sm' })}${renderFlagHtml('nongpa', { size: 'sm' })}`
            : `${renderFlagHtml('lianggusi', { size: 'xs' })}<span class="wg-mc-vs">vs</span>${renderFlagHtml('empire', { size: 'xs' })}`;
        return `
      <button type="button" class="wg-mode-card compact" style="--card-accent:${esc(m.accent)}" data-wg-act="start-mode" data-wg-id="${esc(m.id)}">
        <div class="wg-mc-top">
          <span class="wg-mc-tag wg-mc-tag-flag">${modeFlags}<span>${esc(m.tag)}</span></span>
          <span class="wg-mc-sub">${esc(m.subtitle)}</span>
        </div>
        <div class="wg-mc-title">${esc(m.title)}</div>
        <div class="wg-mc-cta">${m.id === 'ai_spectator' ? '開始觀戰 ▸' : '立即開戰 ▸'}</div>
      </button>
    `;
      }).join('');

    const save = uiState.savedGame && !uiState.savedGame.finished ? uiState.savedGame : null;
    const resumeBannerHtml = save
      ? `
        <div class="wg-resume-banner">
          <button type="button" class="wg-resume-main" data-wg-act="resume-save">
            ▶ 繼續上次戰局：${esc(save.scenarioTitle || '')}（第 ${save.turn} 回合 · ${esc(save.seasonIcon)}${esc(save.seasonName)} · 輪到 ${esc(save.activeFactionName)}）
          </button>
          <button type="button" class="wg-resume-clear" data-wg-act="clear-save" title="移除瀏覽器中暫存的進行中戰局">清除存檔</button>
        </div>
      `
      : '';

    this.el.setupLayer.classList.remove('hidden');
    this.el.setupLayer.innerHTML = `
      <div class="panel wg-setup-modal wg-campaign-modal">
        <div class="art-banner art-banner-setup">
          <img src="${esc(getWargameBannerUrl('setup'))}" alt="東大陸輕戰棋戰役主視覺" />
          <div class="art-banner-shade"></div>
          <div class="art-banner-meta">
            <div>
              <div class="wg-tb-kicker mono">EAST CONTINENT WARGAME · v7.5 CAMPAIGN EDITION</div>
              <h2 class="wg-sm-title">《東大陸輕戰棋》戰役線選擇</h2>
            </div>
            <div class="wg-sm-head-btns">
              <button type="button" class="ctrl-btn small" data-wg-act="open-saves">💾 存／讀檔</button>
              ${uiState.hasStarted ? '<button type="button" class="ctrl-btn small" data-wg-act="close-setup">繼續當前局</button>' : ''}
            </div>
          </div>
        </div>
        ${resumeBannerHtml}
        <div class="wg-sc-grid">${scCards}</div>
        <div class="wg-sc-detail">
          <div class="wg-sc-detail-info">
            <div class="wg-sc-detail-title">${esc(selectedSc.title)} <span class="wg-sc-tag">${esc(selectedSc.tag)}</span></div>
            <p class="wg-sc-detail-desc">${esc(selectedSc.desc)}</p>
            <div class="wg-sc-detail-obj"><strong>勝利目標：</strong>${esc(selectedSc.objectiveText)}</div>
          </div>
          ${!selectedSc.isTutorial ? `
            <label class="wg-fow-toggle compact">
              <input type="checkbox" data-wg-act="toggle-fow-opt" ${uiState.fogOfWarOption ? 'checked' : ''} />
              <span><strong>戰爭迷霧</strong> — 僅顯示己方與偵察範圍</span>
            </label>
          ` : '<div class="wg-tut-note">🎓 教學關鎖定兩姑寺 vs AI，無迷霧並全程提供 5 步互動指引！</div>'}
        </div>
        <div class="wg-mode-grid compact">${cards}</div>
        <div class="wg-sm-foot">
          <button type="button" class="ctrl-btn small wg-setup-guide-btn" data-wg-act="open-guide" title="開啟輕戰棋新手指引 (H)">📖 新手指引</button>
          <button type="button" class="ctrl-btn small" data-wg-act="exit-mode">返回史實沙盤</button>
        </div>
      </div>
    `;
  }

  _renderVictoryModal(engine, uiState = {}) {
    const vic = engine.state.victory;
    if (!vic || uiState.replayActive) {
      this.el.victoryLayer.classList.add('hidden');
      this.el.victoryLayer.innerHTML = '';
      return;
    }

    const st = engine.state.stats;
    const isRep = vic.winner === 'republic';
    const hasReplay = (engine.state.historySnapshots?.length || 0) >= 2;
    this.el.victoryLayer.classList.remove('hidden');
    this.el.victoryLayer.innerHTML = `
      <div class="panel wg-victory-modal ${isRep ? 'rep' : 'coa'}">
        <div class="art-banner art-banner-ending">
          <img src="${esc(getWargameBannerUrl(isRep ? 'victory_rep' : 'victory_coa'))}" alt="${esc(vic.title)}" />
          <div class="art-banner-shade"></div>
          <div class="art-banner-meta">
            <div class="wg-tb-kicker mono">CAMPAIGN RESULT · TURN ${engine.state.turn}</div>
          </div>
        </div>
        <h2 class="wg-vic-title">${esc(vic.title)}</h2>
        <p class="wg-vic-summary">${esc(vic.summary)}</p>
        <div class="wg-vic-stats mono">
          <div><span class="lb">總交戰場次</span><span class="vl">${st.battles}</span></div>
          <div><span class="lb">兩姑寺奪城</span><span class="vl">${st.republicCaptured}</span></div>
          <div><span class="lb">聯軍反撲奪城</span><span class="vl">${st.coalitionCaptured}</span></div>
          <div><span class="lb">鐵路破襲次數</span><span class="vl">${st.sabotageCount}</span></div>
          <div><span class="lb">兩姑寺覆滅軍</span><span class="vl">${st.republicLost}</span></div>
          <div><span class="lb">聯軍覆滅軍</span><span class="vl">${st.coalitionLost}</span></div>
        </div>
        <div class="wg-vic-actions">
          ${hasReplay ? '<button type="button" class="wg-replay-btn" data-wg-act="start-replay">▶ 回放本局 3D 縮時戰史</button>' : ''}
          ${vic.canExtend ? '<button type="button" class="wg-endturn-btn" data-wg-act="extend-victory">挑戰延長賽【終極征服】▸</button>' : ''}
          <button type="button" class="ctrl-btn" data-wg-act="restart">${engine.isSpectatorMode() ? '再觀戰一局' : '再來一局'}</button>
          <button type="button" class="ctrl-btn" data-wg-act="exit-mode">返回史實沙盤</button>
        </div>
      </div>
    `;
  }

  _renderGuideModal(uiState = {}) {
    if (!this.el?.guideLayer) return;
    if (!uiState.guideOpen) {
      this.el.guideLayer.classList.add('hidden');
      this.el.guideLayer.innerHTML = '';
      return;
    }
    const guide = MODE_GUIDES.wargame;
    const tabIdx = Math.max(0, Math.min(guide.tabs.length - 1, this.guideTabIndex || 0));
    const tab = guide.tabs[tabIdx];
    const tabsHtml = guide.tabs
      .map(
        (t, idx) => `<button type="button" class="guide-tab-btn ${idx === tabIdx ? 'active' : ''}" data-wg-act="guide-tab" data-wg-id="${idx}">${esc(t.label)}</button>`
      )
      .join('');
    const cardsHtml = tab.cards
      .map(
        (c) => `
        <article class="guide-card tone-${esc(c.tone || 'cyan')}${c.wide ? ' is-wide' : ''}">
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
      ? `<button type="button" class="ctrl-btn small" data-wg-act="guide-tab" data-wg-id="${tabIdx + 1}">下一頁：${esc(guide.tabs[tabIdx + 1].label)} ▸</button>`
      : `<button type="button" class="ctrl-btn small" data-wg-act="guide-tab" data-wg-id="0">◂ 返回第 1 頁</button>`;

    this.el.guideLayer.classList.remove('hidden');
    this.el.guideLayer.innerHTML = `
      <section class="panel guide-modal guide-theme-wargame">
        <header class="guide-head">
          <div>
            <div class="guide-kicker mono">${esc(guide.kicker)}</div>
            <h2 class="guide-title">${esc(guide.title)}</h2>
            <p class="guide-sub">${esc(guide.subtitle)}</p>
          </div>
          <button type="button" class="guide-close" data-wg-act="close-guide" aria-label="關閉指引">✕</button>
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
          <button type="button" class="wg-endturn-btn guide-cta-btn" data-wg-act="close-guide">${esc(guide.ctaLabel)}</button>
        </footer>
      </section>
    `;
  }
}
