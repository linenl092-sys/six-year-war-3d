// 《白族戰爭》2.5D 軍事指揮室沙盤進入點（含 v3.6 總署長模式、殷東內政、160 席議會表決與離線音效）
import { WarSandtableScene } from './scene.js';
import { WarUI } from './ui.js';
import {
  GameEngine,
  GAME_DIFFICULTIES,
  RULING_DOCTRINE_BY_ID,
  loadDirectorArchive,
  clearDirectorArchive,
  loadDirectorSaveRaw,
  saveDirectorState,
  clearDirectorSave
} from './gameEngine.js';
import {
  DIRECTOR_AI_STYLE_BY_ID,
  pickDirectorAiDoctrine,
  resolveDirectorAiEvent,
  planDirectorAiTurn
} from './gameAI.js';
import { GameUI } from './gameUI.js';
import { SoundEngine } from './soundEngine.js';
import {
  WargameEngine,
  loadWargameSaveRaw,
  saveWargameState,
  clearWargameSave,
  getWargameSaveSummary
} from './wargameEngine.js';
import { WargameUI } from './wargameUI.js';
import { WG_CITY_BY_ID, WG_POWER_BY_ID, WG_TACTICAL_POWERS, WG_COMMANDERS, getUnitProfile } from './wargameData.js';
import { WG_SCENARIO_BY_ID } from './wargameScenarios.js';
import {
  listSaveSlots,
  saveToSlot,
  loadFromSlot,
  deleteSaveSlot,
  syncDesktopSavesToLocal,
  loadCampaignProgress,
  markScenarioCleared
} from './saveManager.js';
import { loadGuideSeen, markGuideSeen } from './guideData.js';
import { StoryTourController } from './storyTour.js';
import { TimelapseRecorder } from './timelapseRecorder.js';

const SPEEDS = [1, 2, 4]; // 月／秒 基礎倍率
const BASE_MONTHS_PER_SEC = 1.6;

let currentMonth = 0;
let playing = false;
let speedIdx = 0;
let measureMode = false;
let activeMode = 'historical'; // 'historical' | 'director' | 'wargame'
let gameModeActive = false;
let wargameModeActive = false;
let savedHistoricalMonth = 0;
let lastTickMs = performance.now();
let lastUiMonth = -1;

// v3.8 遊戲互動與檔案館／自動存讀檔狀態
let selectedUnitId = null;
let gamePopDotsEnabled = true;
let isPlayingTurn = false;
let playbackTimers = [];
let playbackFinishCb = null;
let directorArchiveOpen = false;
let directorDoctrineModalOpen = false;
let directorGuideOpen = false;
let directorSavesOpen = false;
let directorSessionLoaded = false;
let directorArchive = loadDirectorArchive();

// v5.3 總署長 AI 推演觀戰狀態
let directorSpecActive = false;
let directorSpecPaused = false;
let directorSpecSpeed = 1; // 1 | 2 | 4
let directorSpecStyle = 'random';
let directorSpecResolvedDoctrine = null;
let directorSpecDiff = 'standard';
let directorSpecSetupOpen = false;
let directorSpecStatus = '';
let directorSpecTimers = [];
let directorSpecWasPureNewRun = false;
let directorSpecAnnouncedEventId = null;

// v5.3 東大陸輕戰棋互動與觀戰狀態
let wgSelectedUnitId = null;
let wgSelectedCityId = 'erna';
let wgSelectedPowerId = null;
let wgSelectedCommanderId = null;
let wgSelectedEngineerId = null;
let wgDockTab = 'powers'; // 'powers' | 'recruit' | 'commanders' | 'engineer'
let wgFogOfWarOption = false;
let wgActionMode = 'default'; // 'default' | 'sabotage' | 'bombard'
let wgRecruitType = null;
let wgPopDotsEnabled = false;
let wgShowSetup = true;
let wgHasStarted = false;
let wgGuideOpen = false;
let wgSavesOpen = false;
let wgConfirmAttackMode = false;
let wgLockedAction = null; // { unitId, actionType, cityId, preview }
let wgCampaignProgress = loadCampaignProgress();
let wgSelectedScenarioId = wgCampaignProgress?.tut_whitewater?.cleared ? 'grand_campaign' : 'tut_whitewater';
let wgDeferAiUntilGuideClose = false;
let wgAiBusy = false;
let wgAiTimers = [];
let wgSpectatorPaused = false;
let wgSpectatorSpeed = 1; // 1 | 2 | 4
let wgSpectatorPauseCap = 60;
const WG_SPEC_STEP_MS = { 1: 380, 2: 170, 4: 80 };
const WG_SPEC_HANDOFF_MS = { 1: 520, 2: 260, 4: 120 };
let wgReplayActive = false;
let wgReplayTimers = [];
let wgReplayInfo = null;
let wgSavedSummary = getWargameSaveSummary(loadWargameSaveRaw());

function makeRandomSeed() {
  return ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1;
}

const canvasRoot = document.getElementById('canvas-root');
const btnGameMode = document.getElementById('btn-game-mode');
const btnWargameMode = document.getElementById('btn-wargame-mode');
const gameEngine = new GameEngine({ difficulty: 'standard' });
const wargameEngine = new WargameEngine({ mode: 'republic_vs_ai', seed: makeRandomSeed() });
const soundEngine = new SoundEngine();

// 啟動時非同步將 Electron 桌面本機 saves/ 同步回 localStorage
syncDesktopSavesToLocal().then(({ synced }) => {
  if (synced > 0) {
    refreshWgSavedSummary();
    if (wargameModeActive) syncWargameState();
    else if (gameModeActive) syncGameState();
  }
}).catch(() => {});

// 首次互動自動解鎖 AudioContext
const unlockAudioOnce = () => {
  soundEngine.unlock();
};
window.addEventListener('pointerdown', unlockAudioOnce, { once: true });
window.addEventListener('keydown', unlockAudioOnce, { once: true });

function getUiState() {
  return {
    selectedUnitId,
    showPopDots: gamePopDotsEnabled,
    sfxMuted: soundEngine.isMuted(),
    isPlayingTurn,
    archiveOpen: directorArchiveOpen,
    doctrineModalOpen: directorDoctrineModalOpen,
    guideOpen: directorGuideOpen,
    savesOpen: directorSavesOpen,
    saveSlots: directorSavesOpen ? listSaveSlots('director') : [],
    archive: directorArchive,
    directorSpecActive,
    directorSpecPaused,
    directorSpecSpeed,
    directorSpecStyle,
    directorSpecResolvedDoctrine,
    directorSpecDiff,
    directorSpecSetupOpen,
    directorSpecStatus
  };
}

function persistDirectorProgress() {
  if (gameEngine.state.isSpectator) return;
  if (gameEngine.state.ending) {
    clearDirectorSave();
    deleteSaveSlot('director', 'auto');
    directorArchive = loadDirectorArchive();
  } else {
    saveDirectorState(gameEngine);
    const s = gameEngine.state;
    const y = Math.floor((s.turn - 1) / 4) + 1;
    const q = ((s.turn - 1) % 4) + 1;
    const docName = s.doctrine ? (RULING_DOCTRINE_BY_ID[s.doctrine]?.shortName || '') : '待定流派';
    const ctrl = Object.values(s.theaters || {}).filter((t) => t.status === 'controlled').length;
    saveToSlot('director', 'auto', gameEngine.serializeState(), {
      label: '自動存檔',
      summary: `第 ${y} 年 Q${q} · ${docName} · 控制 ${ctrl} 戰區`
    });
  }
}

function stopDirectorSpecTimers() {
  for (const t of directorSpecTimers) clearTimeout(t);
  directorSpecTimers = [];
  directorSpecAnnouncedEventId = null;
}

function scheduleDirectorSpec(fn, delayMs) {
  const t = setTimeout(() => {
    directorSpecTimers = directorSpecTimers.filter((x) => x !== t);
    if (!gameModeActive || !directorSpecActive || directorSpecPaused) return;
    fn();
  }, delayMs);
  directorSpecTimers.push(t);
}

function runDirectorSpecStep() {
  if (!gameModeActive || !directorSpecActive || directorSpecPaused) return;
  if (gameEngine.state.ending) {
    stopDirectorSpecTimers();
    directorSpecActive = false;
    directorSpecPaused = false;
    directorSpecStatus = `終局：${gameEngine.state.ending.badge}`;
    syncGameState();
    return;
  }

  const spd = directorSpecSpeed || 1;

  // 若議會表決公報開啟中，短停展示後自動關閉
  if (gameEngine.state.parliament?.lastVoteResult) {
    const holdMs = spd === 4 ? 120 : spd === 2 ? 360 : 820;
    syncGameState();
    scheduleDirectorSpec(() => {
      gameEngine.dismissVoteResult();
      runDirectorSpecStep();
    }, holdMs);
    return;
  }

  // 若尚未定調執政流派，立即依設定定調
  if (!gameEngine.state.doctrine) {
    const docId = pickDirectorAiDoctrine(gameEngine, directorSpecResolvedDoctrine || directorSpecStyle);
    directorSpecResolvedDoctrine = docId;
    const dRes = gameEngine.selectDoctrine(docId);
    if (dRes.ok) {
      directorSpecStatus = `定調【${dRes.doctrine.shortName}】`;
      persistDirectorProgress();
      soundEngine.playStamp();
      syncGameState();
      scheduleDirectorSpec(runDirectorSpecStep, spd === 4 ? 80 : spd === 2 ? 220 : 480);
      return;
    }
  }

  // 若有待處理事件卡／160 席議會表決卡（只要存在待裁示公文就絕不穿透至 executeTurn）
  const ev = gameEngine.getCurrentEvent();
  if (ev) {
    gameUI.eventCollapsed = false;
    const alreadyAnnounced = directorSpecAnnouncedEventId === ev.id;
    directorSpecAnnouncedEventId = ev.id;
    directorSpecStatus = ev.isParliamentVote
      ? `議會表決《${ev.title.replace(/[《》]/g, '')}》`
      : `審閱公文《${ev.title.replace(/[《》]/g, '')}》`;
    syncGameState();
    const previewMs = alreadyAnnounced
      ? (spd === 4 ? 40 : 120)
      : (spd === 4 ? 140 : spd === 2 ? 380 : 820);
    scheduleDirectorSpec(() => {
      const cur = gameEngine.getCurrentEvent();
      if (!cur) {
        directorSpecAnnouncedEventId = null;
        scheduleDirectorSpec(runDirectorSpecStep, 40);
        return;
      }
      const res = resolveDirectorAiEvent(gameEngine, directorSpecResolvedDoctrine || directorSpecStyle);
      directorSpecAnnouncedEventId = null;
      if (res.ok) {
        directorSpecStatus = res.summary;
        persistDirectorProgress();
        if (res.isParliamentVote) {
          if (res.passed) soundEngine.playVotePass();
          else soundEngine.playVoteFail();
        } else {
          soundEngine.playStamp();
        }
        syncGameState();
      }
      const afterMs = spd === 4 ? 40 : spd === 2 ? 120 : 220;
      scheduleDirectorSpec(runDirectorSpecStep, afterMs);
    }, previewMs);
    return;
  }

  // 規劃本季內政、配給、政令 LP 與 6 支軍團指令
  const summaries = planDirectorAiTurn(gameEngine, directorSpecResolvedDoctrine || directorSpecStyle);
  directorSpecStatus = summaries.length > 0 ? summaries.slice(0, 3).join(' · ') : '維持防線待機';
  syncGameState();

  const planPauseMs = spd === 4 ? 50 : spd === 2 ? 150 : 320;
  scheduleDirectorSpec(() => {
    const execRes = gameEngine.executeTurn();
    if (!execRes.ok) {
      // 若因新事件或流派限制暫停執行，回到下一步自動處理
      scheduleDirectorSpec(runDirectorSpecStep, spd === 4 ? 60 : 180);
      return;
    }
    persistDirectorProgress();
    selectedUnitId = null;
    runTurnPlayback(execRes, {
      spectatorSpeed: spd,
      onDone: () => {
        if (gameModeActive && directorSpecActive && !directorSpecPaused) {
          scheduleDirectorSpec(runDirectorSpecStep, spd === 4 ? 40 : spd === 2 ? 100 : 180);
        }
      }
    });
  }, planPauseMs);
}

function startDirectorSpectator({ newRun }) {
  stopDirectorSpecTimers();
  stopPlayback(false);
  selectedUnitId = null;
  directorArchiveOpen = false;
  directorDoctrineModalOpen = false;
  directorGuideOpen = false;
  directorSpecSetupOpen = false;
  directorSpecAnnouncedEventId = null;
  gameUI.hideTacticPopover();
  gameUI.eventCollapsed = false;
  gameUI.reportCollapsed = false;

  if (newRun) {
    directorSpecWasPureNewRun = true;
    // 不清除玩家手動存檔，以 isSpectator: true 啟動隔離局
    gameEngine.reset(directorSpecDiff, { isSpectator: true });
    directorSpecResolvedDoctrine = pickDirectorAiDoctrine(gameEngine, directorSpecStyle);
    const docShort = RULING_DOCTRINE_BY_ID[directorSpecResolvedDoctrine]?.shortName || directorSpecResolvedDoctrine;
    directorSpecStatus = `啟動新局觀戰（${docShort}）`;
  } else {
    if (gameEngine.state.ending) {
      gameUI.showToast('本局已終局，請點擊「開新局觀看 AI 推演」');
      syncGameState();
      return;
    }
    directorSpecWasPureNewRun = false;
    directorSpecResolvedDoctrine = gameEngine.state.doctrine || pickDirectorAiDoctrine(gameEngine, directorSpecStyle);
    const docShort = RULING_DOCTRINE_BY_ID[directorSpecResolvedDoctrine]?.shortName || directorSpecResolvedDoctrine;
    directorSpecStatus = `AI 接管目前進度（${docShort}）`;
  }

  directorSpecActive = true;
  directorSpecPaused = false;
  soundEngine.unlock();
  soundEngine.playTelegraph();
  syncGameState();
  scheduleDirectorSpec(runDirectorSpecStep, directorSpecSpeed === 4 ? 80 : 220);
}

function stopDirectorSpectator({ restoreSave = false, toastMsg = '' } = {}) {
  stopDirectorSpecTimers();
  stopPlayback(false);
  const wasPure = directorSpecWasPureNewRun;
  directorSpecActive = false;
  directorSpecPaused = false;
  directorSpecSetupOpen = false;
  directorSpecAnnouncedEventId = null;
  directorSpecStatus = '';
  directorSpecWasPureNewRun = false;

  if (restoreSave && wasPure) {
    const savedRaw = loadDirectorSaveRaw();
    if (savedRaw && !savedRaw?.state?.ending) {
      const loadRes = gameEngine.loadSerializedState(savedRaw);
      if (!loadRes.ok) gameEngine.reset('standard');
    } else {
      gameEngine.reset('standard');
    }
  } else if (!restoreSave) {
    gameEngine.setSpectatorMode(false);
    persistDirectorProgress();
  }

  if (toastMsg) gameUI.showToast(toastMsg);
  syncGameState();
}

function syncGameState() {
  if (!gameModeActive) return;
  if (selectedUnitId) {
    const u = gameEngine.state.units[selectedUnitId];
    if (!u || !u.unlocked || u.strength <= 0) selectedUnitId = null;
  }
  gameUI.render(gameEngine, getUiState());
  scene.setGameVisualState(
    gameEngine.getVisualState(selectedUnitId, { showPopDots: gamePopDotsEnabled })
  );
  updateDynamicBgm();
}

function stopPlayback(runFinish = true) {
  for (const t of playbackTimers) clearTimeout(t);
  playbackTimers = [];
  isPlayingTurn = false;
  gameUI.setPlaybackBar(null);
  const cb = playbackFinishCb;
  playbackFinishCb = null;
  if (runFinish && typeof cb === 'function') cb();
}

function playStepSound(soundKey) {
  if (soundKey === 'artillery') soundEngine.playArtillery();
  else if (soundKey === 'blast') soundEngine.playBlast();
  else if (soundKey === 'train') soundEngine.playTrainWhistle();
  else if (soundKey === 'alarm') soundEngine.playAlarm();
  else if (soundKey === 'telegraph') soundEngine.playTelegraph();
  else soundEngine.playStamp();
}

function runTurnPlayback(result, opts = {}) {
  const steps = result.playbackSteps || [];
  const specSpeed = opts.spectatorSpeed || null;
  const onDone = typeof opts.onDone === 'function' ? opts.onDone : null;
  const finish = () => {
    isPlayingTurn = false;
    gameUI.setPlaybackBar(null);
    gameUI.reportCollapsed = false;
    syncGameState();
    if (gameEngine.state.magicThreat >= 70 && gameEngine.state.theaters.sofiavia?.status !== 'controlled') {
      soundEngine.playAlarm();
    } else if (gameEngine.getCurrentEvent()) {
      soundEngine.playTelegraph();
    }
    if (onDone) onDone();
  };

  if (steps.length === 0) {
    finish();
    return;
  }

  stopPlayback(false);
  isPlayingTurn = true;
  playbackFinishCb = finish;
  gameUI.hideTacticPopover();
  gameUI.render(gameEngine, getUiState());

  // 演播節奏：手動維持 2.0 ~ 4.0 秒；觀戰 1× ≈ 2.2s、2× ≈ 1.0s、4× ≈ 350ms（跳過運鏡）
  let perStepMs;
  let endTailMs = 360;
  if (specSpeed === 4) {
    perStepMs = Math.max(25, Math.min(70, Math.round(280 / steps.length)));
    endTailMs = 70;
  } else if (specSpeed === 2) {
    perStepMs = Math.max(130, Math.min(300, Math.round(880 / steps.length)));
    endTailMs = 120;
  } else if (specSpeed === 1) {
    perStepMs = Math.max(260, Math.min(560, Math.round(2000 / steps.length)));
    endTailMs = 200;
  } else {
    perStepMs = Math.max(420, Math.min(820, Math.round(3400 / steps.length)));
  }

  steps.forEach((step, idx) => {
    const timer = setTimeout(() => {
      if (!gameModeActive || !isPlayingTurn) return;
      gameUI.setPlaybackBar({
        index: idx + 1,
        total: steps.length,
        text: step.label || '戰局結算中'
      });

      if (step.toCoords && specSpeed !== 4) {
        scene.focusOnSvgCoords(step.toCoords, Math.min(420, Math.max(80, perStepMs - 60)));
      }
      if (step.unitId && step.fromCoords && step.toCoords && step.kind !== 'magic_strike' && step.kind !== 'misfire' && specSpeed !== 4) {
        scene.animateUnitMove(step.unitId, step.fromCoords, step.toCoords, {
          durationMs: Math.min(540, Math.max(90, perStepMs - 40)),
          bounceBack: Boolean(step.bounceBack)
        });
      }
      const flashColor = step.tone === 'green'
        ? 0x22c55e
        : step.tone === 'cyan'
          ? 0x38bdf8
          : step.tone === 'amber'
            ? 0xfacc15
            : step.tone === 'orange'
              ? 0xf97316
              : step.tone === 'purple'
                ? 0xa855f7
                : 0xef4444;
      if (step.toCoords && (step.outcome || step.kind === 'sabotage' || step.kind === 'magic_strike' || step.kind === 'misfire')) {
        scene.spawnSingleCombatFlash(step.toCoords, flashColor, 1.15);
      }
      if (specSpeed !== 4 || idx === steps.length - 1) {
        playStepSound(step.sound);
      }

      if (step.toCoords && step.label) {
        const pt = scene.projectSvgToScreen(step.toCoords, 2.8);
        gameUI.spawnFloatingTag(pt.x, pt.y, step.label, step.tone || 'amber');
      }
    }, idx * perStepMs);
    playbackTimers.push(timer);
  });

  const endTimer = setTimeout(() => {
    playbackTimers = [];
    const cb = playbackFinishCb;
    playbackFinishCb = null;
    if (cb) cb();
  }, specSpeed === 4 ? Math.min(350, steps.length * perStepMs + endTailMs) : steps.length * perStepMs + endTailMs);
  playbackTimers.push(endTimer);
}

function handleGameUnitSelect(unitId, clientX = null, clientY = null) {
  if (!gameModeActive || isPlayingTurn || directorSpecActive) return;
  const u = gameEngine.state.units[unitId];
  if (!u || !u.unlocked || u.strength <= 0) return;
  const fromMapClick = Number.isFinite(clientX) && Number.isFinite(clientY);
  if (selectedUnitId === unitId) {
    if (fromMapClick && u.location) {
      handleGameTargetSelect(u.location, clientX, clientY);
      return;
    }
    selectedUnitId = null;
    gameUI.hideTacticPopover();
    syncGameState();
    return;
  }
  selectedUnitId = unitId;
  gameUI.hideTacticPopover();
  if (selectedUnitId === 'spec_lucas') soundEngine.playTrainWhistle();
  else soundEngine.playStamp();
  scene.focusOnSvgCoords(gameEngine.getLocationCoords(u.location), 380);
  syncGameState();
}

function handleGameTargetSelect(theaterId, clientX, clientY) {
  if (!gameModeActive || isPlayingTurn || directorSpecActive) return;
  if (gameEngine.getCurrentEvent()) {
    gameUI.showToast('請先裁示本季議會公文。');
    return;
  }
  if (!selectedUnitId) {
    // 若未選取軍團但目標駐有己方軍團，方便直接點擊該區選軍
    const stationed = gameEngine.getActiveUnits().find((u) => u.location === theaterId);
    if (stationed) {
      handleGameUnitSelect(stationed.id);
      return;
    }
    gameUI.showToast('請先點擊一支己方 3D 軍團棋子或底部部隊卡。');
    return;
  }
  const options = gameEngine.getAvailableActionsForTarget(selectedUnitId, theaterId);
  if (!options || options.length === 0) {
    const reason = gameEngine.getUnreachableReason(theaterId, selectedUnitId);
    gameUI.showToast(`${gameEngine.getLocationName(theaterId)}：${reason}`);
    return;
  }
  soundEngine.playStamp();
  gameUI.showTacticPopover(selectedUnitId, theaterId, options, clientX, clientY, gameEngine);
}

function getWgUiState() {
  return {
    selectedUnitId: wgSelectedUnitId,
    selectedCityId: wgSelectedCityId,
    selectedPowerId: wgSelectedPowerId,
    selectedCommanderId: wgSelectedCommanderId,
    selectedEngineerId: wgSelectedEngineerId,
    dockTab: wgDockTab,
    fogOfWarOption: wgFogOfWarOption,
    actionMode: wgActionMode,
    recruitType: wgRecruitType,
    showPopDots: wgPopDotsEnabled,
    sfxMuted: soundEngine.isMuted(),
    showSetup: wgShowSetup,
    hasStarted: wgHasStarted,
    guideOpen: wgGuideOpen,
    savesOpen: wgSavesOpen,
    saveSlots: wgSavesOpen ? listSaveSlots('wargame') : [],
    selectedScenarioId: wgSelectedScenarioId,
    campaignProgress: wgCampaignProgress,
    confirmAttackMode: wgConfirmAttackMode,
    combatPreview: wgLockedAction?.preview || null,
    combatPreviewLocked: Boolean(wgLockedAction),
    victory: wargameEngine.state.victory,
    aiBusy: wgAiBusy,
    spectatorPaused: wgSpectatorPaused,
    spectatorSpeed: wgSpectatorSpeed,
    replayActive: wgReplayActive,
    replayInfo: wgReplayInfo,
    savedGame: wgSavedSummary
  };
}

function refreshWgSavedSummary() {
  const raw = loadWargameSaveRaw();
  const summary = getWargameSaveSummary(raw);
  if (summary?.finished) {
    clearWargameSave();
    wgSavedSummary = null;
    return null;
  }
  wgSavedSummary = summary;
  return summary;
}

function persistWargameProgress() {
  if (wargameEngine.isSpectatorMode()) return;
  if (wargameEngine.state.victory) {
    const vic = wargameEngine.state.victory;
    if (vic.winner === 'republic' || wargameEngine.state.mode === 'coalition_vs_ai') {
      wgCampaignProgress = markScenarioCleared(wargameEngine.state.scenarioId, {
        turn: wargameEngine.state.turn,
        winner: vic.winner
      });
    }
    clearWargameSave();
    deleteSaveSlot('wargame', 'auto');
    wgSavedSummary = null;
    return;
  }
  if (!wgHasStarted) return;
  const serialized = wargameEngine.serializeState();
  if (saveWargameState(wargameEngine)) {
    wgSavedSummary = getWargameSaveSummary(serialized);
  }
  const sc = wargameEngine.getScenario();
  const facName = wargameEngine.state.activeFaction === 'coalition' ? '反白族聯軍' : '兩姑寺';
  saveToSlot('wargame', 'auto', serialized, {
    label: '自動存檔',
    summary: `${sc.title} · 第 ${wargameEngine.state.turn} 回合 · ${facName}`
  });
}

function afterWgHumanAction(res) {
  wgLockedAction = null;
  const tutRes = wargameEngine.evaluateTutorialProgress(res);
  persistWargameProgress();
  syncWargameState();
  playWgEventFx(res);
  if (tutRes?.advanced) {
    soundEngine.playVotePass();
    const nextMsg = tutRes.nextStep
      ? ` → 下一目標：${tutRes.nextStep.title}`
      : '！現在可奪取最後目標通關！';
    wargameUI.showToast(`🎓 完成步驟 ${tutRes.completedStep.stepNum}【${tutRes.completedStep.title}】${nextMsg}`);
  }
}

function executeWgLockedOrDirectAction(unitId, actionType, cityId) {
  const sel = wargameEngine.getUnitById(unitId);
  if (!sel) return false;
  const labelMap = {
    attack: `進攻 ${WG_CITY_BY_ID[cityId]?.shortName || cityId}`,
    sabotage: `破襲 ${WG_CITY_BY_ID[cityId]?.shortName || cityId}`,
    bombard: `砲擊 ${WG_CITY_BY_ID[cityId]?.shortName || cityId}`
  };
  wargameEngine.pushUndoSnapshot(labelMap[actionType] || '部隊行動');
  const res = wargameEngine.executeUnitAction(unitId, actionType, cityId);
  if (!res.ok) {
    wargameEngine.undoStack.pop();
    wargameUI.showToast(res.reason);
    return false;
  }
  wgActionMode = 'default';
  wgSelectedCityId = cityId;
  wgSelectedUnitId = (actionType === 'attack' && res.blitzTriggered) ? sel.id : null;
  scene.setWargameHoverArc(null, null);
  afterWgHumanAction(res);
  if (actionType === 'attack' && res.blitzTriggered) {
    wargameUI.showToast('⚡ 黑石裝甲團觸發「閃擊穿插」，可立即乘勝追擊！');
  }
  return true;
}

function clearWgTargetModes() {
  wgSelectedPowerId = null;
  wgSelectedCommanderId = null;
  wgSelectedEngineerId = null;
  wgRecruitType = null;
  wgActionMode = 'default';
  wgLockedAction = null;
  scene.setWargameHoverArc(null, null);
  wargameUI?.updateCombatPreview?.(null, false);
}

function stopWgAiTimers() {
  for (const t of wgAiTimers) clearTimeout(t);
  wgAiTimers = [];
  wgAiBusy = false;
}

function stopWgReplay(restoreVisual = true) {
  for (const t of wgReplayTimers) clearTimeout(t);
  wgReplayTimers = [];
  const wasActive = wgReplayActive;
  wgReplayActive = false;
  wgReplayInfo = null;
  if (restoreVisual && wasActive && wargameModeActive) {
    syncWargameState();
  }
}

function startWgReplay() {
  const snaps = wargameEngine.state.historySnapshots || [];
  if (!wargameModeActive || snaps.length < 2) {
    wargameUI.showToast('本局回合快照不足，無法回放縮時戰史。');
    return;
  }
  stopWgAiTimers();
  stopWgReplay(false);
  clearWgTargetModes();
  wgReplayActive = true;
  scene.resetView();

  // 動態控管總播放時長約 4.5～5.5 秒（每幀 160～620 ms）
  const perFrameMs = Math.max(160, Math.min(620, Math.round(5000 / snaps.length)));

  snaps.forEach((snap, idx) => {
    const t = setTimeout(() => {
      if (!wargameModeActive || !wgReplayActive) return;
      const view = wargameEngine.getReplayVisualState(idx);
      if (!view) return;
      wgReplayInfo = {
        index: idx,
        total: snaps.length,
        turn: snap.turn,
        seasonIcon: snap.seasonIcon,
        seasonName: snap.seasonName,
        headline: snap.lastHeadline || ''
      };
      scene.setWargameVisualState(view);
      wargameUI.render(wargameEngine, getWgUiState());
      wargameUI.syncCityBadges(scene.getProjectedWargameCities());
      if (view.flippedCityIds?.length) {
        for (const cid of view.flippedCityIds) {
          const coords = WG_CITY_BY_ID[cid]?.coords;
          const col = snap.cityOwners[cid] === 'republic' ? 0xef4444 : 0x6366f1;
          if (coords) scene.spawnWargameCombatFlash(coords, col, 0.55);
        }
      }
    }, idx * perFrameMs);
    wgReplayTimers.push(t);
  });

  const endTimer = setTimeout(() => {
    wgReplayTimers = [];
    wgReplayActive = false;
    wgReplayInfo = null;
    if (wargameModeActive) {
      soundEngine.playTelegraph();
      syncWargameState();
    }
  }, snaps.length * perFrameMs + 420);
  wgReplayTimers.push(endTimer);
}

function syncWargameState() {
  if (!wargameModeActive || wgReplayActive) return;
  if (wgSelectedUnitId) {
    const u = wargameEngine.getUnitById(wgSelectedUnitId);
    if (!u || u.strength <= 0) {
      wgSelectedUnitId = null;
      wgActionMode = 'default';
    }
  }
  const view = wargameEngine.getVisualState(getWgUiState());
  scene.setWargameVisualState(view);
  wargameUI.render(wargameEngine, getWgUiState());
  wargameUI.syncCityBadges(scene.getProjectedWargameCities());
  updateDynamicBgm();
}

function playWgEventFx(res) {
  if (!res || !res.ok) return;
  const fromCoords = res.fromCityId ? WG_CITY_BY_ID[res.fromCityId]?.coords : null;
  const toCoords = res.toCityId ? WG_CITY_BY_ID[res.toCityId]?.coords : null;

  if (res.sound === 'artillery') soundEngine.playArtillery();
  else if (res.sound === 'blast') soundEngine.playBlast();
  else if (res.sound === 'train') soundEngine.playTrainWhistle();
  else if (res.kind === 'bombard') soundEngine.playNavalSalvo();
  else if (res.isAirborne) soundEngine.playAirborne();
  else if (res.captured) soundEngine.playCapture();
  else if (res.kind === 'move' || res.kind === 'attack') soundEngine.playMarch();
  else soundEngine.playStamp();

  if (res.powerId === 'fold_one_shock') {
    soundEngine.playAlarm();
  }
  if (res.promotedRank > 0) {
    soundEngine.playVotePass();
  }

  if (res.unitId && fromCoords && toCoords && res.fromCityId !== res.toCityId && res.kind !== 'power') {
    scene.animateWargameUnitMove(res.unitId, fromCoords, toCoords, {
      durationMs: res.isAirborne ? 460 : 340,
      bounceBack: Boolean(res.bounceBack),
      isAirborne: Boolean(res.isAirborne)
    });
  }

  // 3D 砲火齊射軌跡＋爆裂衝擊波＋微震
  const isHeavySalvo =
    (res.kind === 'attack' && res.hadDefender) ||
    res.kind === 'bombard' ||
    res.kind === 'sabotage' ||
    (res.kind === 'power' && (res.powerId === 'artillery_barrage' || res.powerId === 'drill_breach' || res.powerId === 'fold_one_shock'));

  if (toCoords && isHeavySalvo) {
    const salvoCol = res.salvoColor || (
      res.tone === 'green' ? 0xf97316
        : res.tone === 'cyan' ? 0x38bdf8
          : res.tone === 'orange' ? 0xf97316
            : res.tone === 'red' ? 0xef4444
              : 0xfacc15
    );
    const salvoCount = (res.powerId === 'artillery_barrage' || res.powerId === 'fold_one_shock') ? 5 : 4;
    scene.spawnWargameSalvo(fromCoords, toCoords, salvoCol, salvoCount);
  } else if (toCoords && res.kind === 'power' && (res.powerId === 'blitz_order' || res.powerId === 'silk_ambush' || res.powerId === 'plateau_reinforce')) {
    scene.spawnWargameCombatFlash(toCoords, res.powerId === 'blitz_order' ? 0xfacc15 : 0x38bdf8, 0.85);
  }

  if (toCoords && res.label) {
    const pt = scene.projectSvgToScreen(toCoords, 2.7);
    wargameUI.spawnFloatingTag(pt.x, pt.y, res.label, res.tone || 'amber');
    if (res.ambushTriggered) {
      wargameUI.spawnFloatingTag(pt.x, pt.y + 24, `🕸 地下絲網伏擊 -${res.ambushLoss || 20}！`, 'red');
    }
    if (res.lorenzLastStand) {
      wargameUI.spawnFloatingTag(pt.x, pt.y - 26, '🛡 死守城垣！鎖血 15 反傷 -12', 'amber');
    }
    if (res.promotedRank > 0) {
      wargameUI.spawnFloatingTag(pt.x, pt.y - (res.lorenzLastStand ? 50 : 26), `★ 晉升 ${'★'.repeat(res.promotedRank)} 老兵！`, 'amber');
    }
  }
  if (toCoords && res.kind === 'commander') {
    scene.spawnWargameCombatFlash(toCoords, 0xfacc15, 0.72);
  }
  if (toCoords && res.kind === 'engineer') {
    scene.spawnWargameCombatFlash(toCoords, 0x22d3ee, 0.68);
  }
}

function _finishWgAiTurnAndMaybeContinue(alreadyEnded = false) {
  if (!alreadyEnded && !wargameEngine.state.victory) {
    wargameEngine.endTurn();
  }
  persistWargameProgress();
  wgAiBusy = false;
  soundEngine.playTelegraph();

  if (
    wargameEngine.isSpectatorMode() &&
    !wargameEngine.state.victory &&
    wargameEngine.state.turn >= wgSpectatorPauseCap
  ) {
    wgSpectatorPaused = true;
    wgSpectatorPauseCap = wargameEngine.state.turn + 60;
    syncWargameState();
    wargameUI.showToast('已達 60 回合拉鋸，可點擊繼續或接管戰局');
    return;
  }

  syncWargameState();

  if (
    wargameModeActive &&
    !wargameEngine.state.victory &&
    !wargameEngine.isHumanTurn() &&
    !(wargameEngine.isSpectatorMode() && wgSpectatorPaused)
  ) {
    const handoffMs = wargameEngine.isSpectatorMode()
      ? (WG_SPEC_HANDOFF_MS[wgSpectatorSpeed] ?? 520)
      : 520;
    wgAiTimers.push(setTimeout(() => runWgAiTurnIfNeeded(), handoffMs));
  }
}

function fastForwardWgAiTurn() {
  if (!wargameModeActive || wargameEngine.state.victory || wargameEngine.isHumanTurn()) return;
  stopWgAiTimers();
  const res = wargameEngine.runAiTurn(wargameEngine.state.activeFaction);
  if (res.events?.length > 0 && !(wargameEngine.isSpectatorMode() && wgSpectatorSpeed >= 4)) {
    const last = res.events[res.events.length - 1];
    if (last?.toCityId) {
      scene.focusOnSvgCoords(WG_CITY_BY_ID[last.toCityId]?.coords, 280);
    }
  }
  wargameUI.showToast(`已快進結算 AI 回合（執行 ${res.events?.length || 0} 項行動）`);
  _finishWgAiTurnAndMaybeContinue(true);
}

function runWgAiTurnIfNeeded() {
  if (!wargameModeActive || wargameEngine.state.victory || wargameEngine.isHumanTurn()) return;
  if (wargameEngine.isSpectatorMode() && wgSpectatorPaused) {
    wgAiBusy = false;
    syncWargameState();
    return;
  }
  stopWgAiTimers();
  wgAiBusy = true;
  wgSelectedUnitId = null;
  clearWgTargetModes();
  syncWargameState();

  let steps = 0;
  const maxSteps = 40;
  const tick = () => {
    if (!wargameModeActive || wargameEngine.state.victory || wargameEngine.isHumanTurn()) {
      wgAiBusy = false;
      syncWargameState();
      return;
    }
    if (wargameEngine.isSpectatorMode() && wgSpectatorPaused) {
      wgAiBusy = false;
      syncWargameState();
      return;
    }
    if (steps >= maxSteps) {
      _finishWgAiTurnAndMaybeContinue(false);
      return;
    }
    const decision = wargameEngine.getNextAiAction(wargameEngine.state.activeFaction);
    if (!decision) {
      _finishWgAiTurnAndMaybeContinue(false);
      return;
    }
    steps++;
    const res = decision.kind === 'recruit'
      ? wargameEngine.recruitUnit(decision.cityId, decision.unitType, wargameEngine.state.activeFaction)
      : decision.kind === 'commander'
        ? wargameEngine.assignCommander(decision.commanderId, decision.unitId, wargameEngine.state.activeFaction)
        : decision.kind === 'engineer'
          ? wargameEngine.executeEngineer(decision.projectId, decision.cityId, wargameEngine.state.activeFaction)
          : decision.kind === 'power'
            ? wargameEngine.useTacticalPower(decision.powerId, decision.target, wargameEngine.state.activeFaction)
            : wargameEngine.executeUnitAction(decision.unitId, decision.actionType, decision.targetCityId);
    if (!res?.ok) {
      _finishWgAiTurnAndMaybeContinue(false);
      return;
    }
    persistWargameProgress();
    const skipCamera = wargameEngine.isSpectatorMode() && wgSpectatorSpeed >= 4;
    if (!skipCamera && res.toCityId && (res.kind === 'attack' || res.kind === 'sabotage' || res.kind === 'bombard' || (res.kind === 'power' && res.powerId !== 'nitrogen_surge' && res.powerId !== 'naval_blockade'))) {
      scene.focusOnSvgCoords(WG_CITY_BY_ID[res.toCityId]?.coords, 280);
    }
    syncWargameState();
    playWgEventFx(res);
    if (wargameEngine.state.victory) {
      wgAiBusy = false;
      syncWargameState();
      return;
    }
    const stepMs = wargameEngine.isSpectatorMode()
      ? (WG_SPEC_STEP_MS[wgSpectatorSpeed] ?? 380)
      : 380;
    wgAiTimers.push(setTimeout(tick, stepMs));
  };

  const initDelay = wargameEngine.isSpectatorMode()
    ? (WG_SPEC_STEP_MS[wgSpectatorSpeed] ?? 280)
    : 280;
  wgAiTimers.push(setTimeout(tick, initDelay));
}

function handleWargamePowerTarget(cityId, unitId = null) {
  if (!wgSelectedPowerId) return false;
  const pName = WG_POWER_BY_ID[wgSelectedPowerId]?.shortName || '戰術大招';
  wargameEngine.pushUndoSnapshot(`施放 ${pName}`);
  const res = wargameEngine.useTacticalPower(wgSelectedPowerId, { cityId, unitId });
  if (!res.ok) {
    wargameEngine.undoStack.pop();
    wargameUI.showToast(res.reason);
    return true;
  }
  wgSelectedPowerId = null;
  wgSelectedCityId = res.toCityId || cityId;
  if ((res.powerId === 'blitz_order' || res.powerId === 'plateau_reinforce') && res.unitId) {
    wgSelectedUnitId = res.unitId;
  }
  scene.setWargameHoverArc(null, null);
  afterWgHumanAction(res);
  return true;
}

function closeDirectorGuide() {
  if (!directorGuideOpen) return;
  directorGuideOpen = false;
  markGuideSeen('director');
  soundEngine.playStamp();
  syncGameState();
}

function closeWgGuide() {
  if (!wgGuideOpen) return;
  wgGuideOpen = false;
  markGuideSeen('wargame');
  const shouldRunAi = wgDeferAiUntilGuideClose;
  wgDeferAiUntilGuideClose = false;
  soundEngine.playStamp();
  syncWargameState();
  if (shouldRunAi && wargameModeActive && !wgShowSetup && !wargameEngine.state.victory) {
    runWgAiTurnIfNeeded();
  }
}

function handleWargameUnitClick(unitId) {
  if (!wargameModeActive || wgReplayActive || wgShowSetup || wgGuideOpen || wargameEngine.state.victory) return;
  const u = wargameEngine.getUnitById(unitId);
  if (!u) return;
  if (wargameEngine.isSpectatorMode()) {
    wgSelectedCityId = u.cityId;
    wgSelectedUnitId = u.id;
    syncWargameState();
    return;
  }
  if (wgAiBusy) return;

  // -1. 名將派駐模式
  if (wgSelectedCommanderId) {
    const cName = WG_COMMANDERS[wgSelectedCommanderId]?.shortName || '名將';
    wargameEngine.pushUndoSnapshot(`派駐 ${cName}`);
    const res = wargameEngine.assignCommander(wgSelectedCommanderId, u.id);
    if (!res.ok) {
      wargameEngine.undoStack.pop();
      wargameUI.showToast(res.reason);
      return;
    }
    wgSelectedCommanderId = null;
    wgSelectedUnitId = u.id;
    wgSelectedCityId = u.cityId;
    afterWgHumanAction(res);
    return;
  }

  // -0.5 工兵建設模式（點單位視同點其所在城市）
  if (wgSelectedEngineerId) {
    handleWargameCityClick(u.cityId);
    return;
  }

  // 0. 大招目標選擇模式
  if (wgSelectedPowerId) {
    handleWargamePowerTarget(u.cityId, u.id);
    return;
  }

  // 若已選中己方待命單位且點擊了敵軍棋子 -> 視同點擊該敵城（攻擊／破襲／砲擊）
  if (wgSelectedUnitId && wgSelectedUnitId !== unitId && u.faction !== wargameEngine.state.activeFaction) {
    handleWargameCityClick(u.cityId);
    return;
  }

  clearWgTargetModes();
  wgSelectedCityId = u.cityId;
  wgSelectedUnitId = (wgSelectedUnitId === unitId) ? null : unitId;
  soundEngine.playStamp();
  syncWargameState();
}

function handleWargameCityClick(cityId) {
  if (!wargameModeActive || wgReplayActive || wgShowSetup || wgGuideOpen || wargameEngine.state.victory) return;
  const city = WG_CITY_BY_ID[cityId];
  if (!city) return;
  if (wargameEngine.isSpectatorMode()) {
    wgSelectedCityId = cityId;
    const occ = wargameEngine.getUnitAtCity(cityId);
    wgSelectedUnitId = occ ? occ.id : null;
    syncWargameState();
    return;
  }
  if (wgAiBusy) return;

  // -1. 名將派駐模式（點己方駐軍城亦可直接派駐）
  if (wgSelectedCommanderId) {
    const occ = wargameEngine.getUnitAtCity(cityId);
    if (!occ) {
      wargameUI.showToast('請點擊駐有己方滿補給且未配將部隊的城市或棋子。');
      return;
    }
    const cName = WG_COMMANDERS[wgSelectedCommanderId]?.shortName || '名將';
    wargameEngine.pushUndoSnapshot(`派駐 ${cName}`);
    const res = wargameEngine.assignCommander(wgSelectedCommanderId, occ.id);
    if (!res.ok) {
      wargameEngine.undoStack.pop();
      wargameUI.showToast(res.reason);
      return;
    }
    wgSelectedCommanderId = null;
    wgSelectedUnitId = occ.id;
    wgSelectedCityId = cityId;
    afterWgHumanAction(res);
    return;
  }

  // -0.5 工兵建設模式
  if (wgSelectedEngineerId) {
    wargameEngine.pushUndoSnapshot(`工兵 ${WG_CITY_BY_ID[cityId]?.shortName || cityId}`);
    const res = wargameEngine.executeEngineer(wgSelectedEngineerId, cityId);
    if (!res.ok) {
      wargameEngine.undoStack.pop();
      wargameUI.showToast(res.reason);
      return;
    }
    wgSelectedEngineerId = null;
    wgSelectedCityId = cityId;
    afterWgHumanAction(res);
    return;
  }

  // 0. 大招目標選擇模式
  if (wgSelectedPowerId) {
    const occ = wargameEngine.getUnitAtCity(cityId);
    handleWargamePowerTarget(cityId, occ?.id || null);
    return;
  }

  // 1. 徵兵放置模式
  if (wgRecruitType) {
    wargameEngine.pushUndoSnapshot(`徵兵 ${WG_CITY_BY_ID[cityId]?.shortName || cityId}`);
    const res = wargameEngine.recruitUnit(cityId, wgRecruitType, wargameEngine.state.activeFaction);
    if (!res.ok) {
      wargameEngine.undoStack.pop();
      wargameUI.showToast(res.reason);
      return;
    }
    wgRecruitType = null;
    wgSelectedCityId = cityId;
    wgSelectedUnitId = null;
    afterWgHumanAction(res);
    return;
  }

  // 2. 已選中己方待命軍團 -> 判斷是否執行破襲／砲擊／進攻／移動
  if (wgSelectedUnitId) {
    const sel = wargameEngine.getUnitById(wgSelectedUnitId);
    if (sel && sel.faction === wargameEngine.state.activeFaction && !sel.hasActed) {
      const reach = wargameEngine.getReachableTargets(sel.id);
      if (wgActionMode === 'sabotage' && reach.sabotage.some((x) => x.cityId === cityId)) {
        if (wgConfirmAttackMode && !(wgLockedAction && wgLockedAction.unitId === sel.id && wgLockedAction.actionType === 'sabotage' && wgLockedAction.cityId === cityId)) {
          const prev = wargameEngine.previewSpecialAction(sel.id, 'sabotage', cityId);
          wgLockedAction = { unitId: sel.id, actionType: 'sabotage', cityId, preview: prev };
          wargameUI.updateCombatPreview(prev, true);
          soundEngine.playStamp();
          return;
        }
        executeWgLockedOrDirectAction(sel.id, 'sabotage', cityId);
        return;
      }
      if (wgActionMode === 'bombard' && reach.bombard.some((x) => x.cityId === cityId)) {
        if (wgConfirmAttackMode && !(wgLockedAction && wgLockedAction.unitId === sel.id && wgLockedAction.actionType === 'bombard' && wgLockedAction.cityId === cityId)) {
          const prev = wargameEngine.previewSpecialAction(sel.id, 'bombard', cityId);
          wgLockedAction = { unitId: sel.id, actionType: 'bombard', cityId, preview: prev };
          wargameUI.updateCombatPreview(prev, true);
          soundEngine.playStamp();
          return;
        }
        executeWgLockedOrDirectAction(sel.id, 'bombard', cityId);
        return;
      }
      if (reach.attack.some((x) => x.cityId === cityId)) {
        if (wgConfirmAttackMode && !(wgLockedAction && wgLockedAction.unitId === sel.id && wgLockedAction.actionType === 'attack' && wgLockedAction.cityId === cityId)) {
          const prev = wargameEngine.previewCombat(sel.id, cityId);
          wgLockedAction = { unitId: sel.id, actionType: 'attack', cityId, preview: prev };
          wargameUI.updateCombatPreview(prev, true);
          soundEngine.playStamp();
          return;
        }
        executeWgLockedOrDirectAction(sel.id, 'attack', cityId);
        return;
      }
      if (reach.move.some((x) => x.cityId === cityId)) {
        wargameEngine.pushUndoSnapshot(`移動至 ${WG_CITY_BY_ID[cityId]?.shortName || cityId}`);
        const res = wargameEngine.executeUnitAction(sel.id, 'move', cityId);
        if (res.ok) {
          wgActionMode = 'default';
          wgSelectedCityId = cityId;
          wgSelectedUnitId = null;
          scene.setWargameHoverArc(null, null);
          afterWgHumanAction(res);
        } else {
          wargameEngine.undoStack.pop();
          wargameUI.showToast(res.reason);
        }
        return;
      }
    }
  }

  // 3. 一般點選城市：若城內有己方單位則自動選取該單位
  const occupant = wargameEngine.getUnitAtCity(cityId);
  wgSelectedCityId = cityId;
  wgActionMode = 'default';
  if (occupant && occupant.faction === wargameEngine.state.activeFaction) {
    wgSelectedUnitId = occupant.id;
  } else {
    wgSelectedUnitId = null;
  }
  soundEngine.playStamp();
  syncWargameState();
}

const scene = new WarSandtableScene(canvasRoot, {
  onHover: (hit, cx, cy) => {
    if (wargameModeActive) {
      if (wgReplayActive) {
        scene.setWargameHoverArc(null, null);
        ui.updateTooltip(null, cx, cy);
        return;
      }
      if (hit && (hit.type === 'wgUnit' || hit.type === 'wgCity')) {
        const targetCityId = hit.type === 'wgUnit' ? hit.cityId : hit.cityId;
        if (wgSelectedUnitId && targetCityId && !wgShowSetup) {
          const sel = wargameEngine.getUnitById(wgSelectedUnitId);
          if (sel && sel.faction === wargameEngine.state.activeFaction && !sel.hasActed && sel.cityId !== targetCityId) {
            const reach = wargameEngine.getReachableTargets(sel.id);
            const isSab = wgActionMode === 'sabotage' && reach.sabotage.some((x) => x.cityId === targetCityId);
            const isBm = wgActionMode === 'bombard' && reach.bombard.some((x) => x.cityId === targetCityId);
            const isAtk = reach.attack.some((x) => x.cityId === targetCityId);
            const isMv = reach.move.some((x) => x.cityId === targetCityId);
            if (isSab || isBm || isAtk || isMv) {
              const col = isSab ? 0xfacc15 : isBm ? 0x06b6d4 : isAtk ? 0xf97316 : 0x38bdf8;
              scene.setWargameHoverArc(WG_CITY_BY_ID[sel.cityId]?.coords, WG_CITY_BY_ID[targetCityId]?.coords, col);
              if (!wgLockedAction) {
                if (isSab) wargameUI.updateCombatPreview(wargameEngine.previewSpecialAction(sel.id, 'sabotage', targetCityId), false);
                else if (isBm) wargameUI.updateCombatPreview(wargameEngine.previewSpecialAction(sel.id, 'bombard', targetCityId), false);
                else if (isAtk) wargameUI.updateCombatPreview(wargameEngine.previewCombat(sel.id, targetCityId), false);
                else wargameUI.updateCombatPreview(null, false);
              }
            } else {
              scene.setWargameHoverArc(null, null);
              if (!wgLockedAction) wargameUI.updateCombatPreview(null, false);
            }
          } else {
            scene.setWargameHoverArc(null, null);
            if (!wgLockedAction) wargameUI.updateCombatPreview(null, false);
          }
        } else {
          scene.setWargameHoverArc(null, null);
          if (!wgLockedAction) wargameUI.updateCombatPreview(null, false);
        }
        const tipHtml = wargameUI.formatTooltip(hit, wargameEngine, getWgUiState());
        if (tipHtml) {
          ui.updateTooltip({ ...hit, tooltipHtml: tipHtml }, cx, cy);
        } else {
          ui.updateTooltip(null, cx, cy);
        }
      } else {
        scene.setWargameHoverArc(null, null);
        if (!wgLockedAction) wargameUI.updateCombatPreview(null, false);
        ui.updateTooltip(null, cx, cy);
      }
      return;
    }
    if (gameModeActive) {
      if (hit && (hit.type === 'gameTheater' || hit.type === 'gameUnit' || hit.type === 'gameEnemyIntent')) {
        ui.updateTooltip(
          { ...hit, tooltipHtml: gameUI.formatGameTooltip(hit, gameEngine, selectedUnitId) },
          cx,
          cy
        );
      } else {
        ui.updateTooltip(null, cx, cy);
      }
      return;
    }
    ui.updateTooltip(hit, cx, cy);
  },
  onSelect: (hit) => {
    if (gameModeActive || wargameModeActive) return;
    if (hit) ui.openSelectionDrawer(hit);
    else ui.closeDrawer();
  },
  onGameUnitSelect: (unitId, cx, cy) => handleGameUnitSelect(unitId, cx, cy),
  onGameTargetSelect: (theaterId, cx, cy) => handleGameTargetSelect(theaterId, cx, cy),
  onGameEmptyClick: () => {
    if (!gameModeActive || isPlayingTurn) return;
    gameUI.hideTacticPopover();
    if (selectedUnitId) {
      selectedUnitId = null;
      syncGameState();
    }
  },
  onWargameUnitClick: (unitId) => handleWargameUnitClick(unitId),
  onWargameCityClick: (cityId) => handleWargameCityClick(cityId),
  onWargameEmptyClick: () => {
    if (!wargameModeActive || wgReplayActive || wgAiBusy) return;
    if (wgSelectedUnitId || wgSelectedPowerId || wgSelectedCommanderId || wgSelectedEngineerId || wgRecruitType || wgActionMode !== 'default') {
      wgSelectedUnitId = null;
      clearWgTargetModes();
      syncWargameState();
    }
  },
  onMeasureChange: (state) => {
    ui.updateMeasureHUD(state);
  },
  onUserCameraControl: () => {
    if (storyTour.active) {
      storyTour.setManualCameraHold(true);
    }
  },
  onFrame: () => {
    if (wargameModeActive) {
      wargameUI.syncCityBadges(scene.getProjectedWargameCities());
      return;
    }
    if (!gameModeActive) {
      ui.syncTroopLabels(scene.getProjectedTroopLabels(), scene.getCameraDistance());
    }
    ui.syncLabels(scene.getProjectedLabels());
    if (!gameModeActive && timelapseRecorder.isRecording()) {
      timelapseRecorder.captureFrame(
        scene.getWebGLCanvas(),
        ui.lastResolvedLabels,
        ui.lastResolvedTroops
      );
    }
  }
});

const wargameUI = new WargameUI({
  onPickScenario: (scId) => {
    if (!WG_SCENARIO_BY_ID[scId]) return;
    wgSelectedScenarioId = scId;
    soundEngine.playStamp();
    syncWargameState();
  },
  onStartMode: (modeId) => {
    stopWgReplay(false);
    stopWgAiTimers();
    const sc = WG_SCENARIO_BY_ID[wgSelectedScenarioId] || WG_SCENARIO_BY_ID.grand_campaign;
    if (modeId !== 'ai_spectator') {
      clearWargameSave();
    }
    wgSpectatorPaused = false;
    wgSpectatorPauseCap = 60;
    wargameEngine.reset(modeId, makeRandomSeed(), {
      scenarioId: sc.id,
      fogOfWar: (modeId === 'ai_spectator' || sc.isTutorial) ? false : wgFogOfWarOption
    });
    wgHasStarted = true;
    wgShowSetup = false;
    wgSelectedUnitId = null;
    wgDockTab = 'powers';
    clearWgTargetModes();
    wgSelectedCityId = modeId === 'coalition_vs_ai' ? (sc.coalitionCore?.[0] || 'sofiavia') : (sc.republicCore?.[0] || 'yindong');
    persistWargameProgress();
    soundEngine.unlock();
    soundEngine.playTelegraph();
    const isHumanMode = modeId === 'republic_vs_ai' || modeId === 'coalition_vs_ai' || modeId === 'hotseat_pvp';
    const shouldAutoGuide = !sc.isTutorial && isHumanMode && !loadGuideSeen().wargame;
    if (shouldAutoGuide) {
      wargameUI.guideTabIndex = 0;
      wgGuideOpen = true;
      wgDeferAiUntilGuideClose = true;
    } else {
      wgGuideOpen = false;
      wgDeferAiUntilGuideClose = false;
    }
    syncWargameState();
    if (sc.cameraFocus) {
      scene.focusOnSvgCoords(sc.cameraFocus, 600);
    }
    if (sc.isTutorial) {
      wargameUI.showToast('🎓 已啟動 5 回合互動教學！請依上方任務條操作。');
    } else if (modeId === 'ai_spectator') {
      wargameUI.showToast('已啟動 AI 雙邊對戰觀戰（按 Space 暫停／繼續）');
    }
    if (!shouldAutoGuide) {
      runWgAiTurnIfNeeded();
    }
  },
  onUndo: () => {
    if (wgAiBusy || wgReplayActive || wargameEngine.state.victory) return;
    const res = wargameEngine.undoLastAction();
    if (!res.ok) {
      wargameUI.showToast(res.reason);
      return;
    }
    wgSelectedUnitId = null;
    clearWgTargetModes();
    persistWargameProgress();
    soundEngine.playStamp();
    syncWargameState();
    wargameUI.showToast(`↩ 已悔棋：${res.label}`);
  },
  onToggleConfirmMode: () => {
    wgConfirmAttackMode = !wgConfirmAttackMode;
    wgLockedAction = null;
    wargameUI.updateCombatPreview(null, false);
    soundEngine.playStamp();
    wargameUI.showToast(wgConfirmAttackMode ? '已開啟「點擊確認開火」模式' : '已切換為「懸停預估・點擊直攻」模式');
    syncWargameState();
  },
  onConfirmLockedAction: () => {
    if (!wgLockedAction) return;
    const { unitId, actionType, cityId } = wgLockedAction;
    executeWgLockedOrDirectAction(unitId, actionType, cityId);
  },
  onCancelLockedAction: () => {
    wgLockedAction = null;
    wargameUI.updateCombatPreview(null, false);
    soundEngine.playStamp();
  },
  onFocusCity: (cityId) => {
    const coords = WG_CITY_BY_ID[cityId]?.coords;
    if (coords) scene.focusOnSvgCoords(coords, 460);
    soundEngine.playStamp();
  },
  onSkipTutorial: () => {
    wargameEngine.skipTutorial();
    persistWargameProgress();
    soundEngine.playStamp();
    syncWargameState();
  },
  onOpenSaves: () => {
    wgSavesOpen = true;
    soundEngine.playStamp();
    syncWargameState();
  },
  onCloseSaves: () => {
    wgSavesOpen = false;
    syncWargameState();
  },
  onSaveSlot: (slotId, label) => {
    if (!wgHasStarted || wargameEngine.state.victory) {
      wargameUI.showToast('目前無進行中戰局可存檔。');
      return;
    }
    const sc = wargameEngine.getScenario();
    const facName = wargameEngine.state.activeFaction === 'coalition' ? '反白族聯軍' : '兩姑寺';
    const res = saveToSlot('wargame', slotId, wargameEngine.serializeState(), {
      label,
      summary: `${sc.title} · 第 ${wargameEngine.state.turn} 回合 · ${facName}`
    });
    if (!res.ok) wargameUI.showToast(res.reason);
    else {
      soundEngine.playStamp();
      wargameUI.showToast(`💾 已儲存至【${res.record.label}】`);
    }
    syncWargameState();
  },
  onLoadSlot: (slotId) => {
    const loaded = loadFromSlot('wargame', slotId);
    if (!loaded.ok) {
      wargameUI.showToast(loaded.reason);
      return;
    }
    stopWgReplay(false);
    stopWgAiTimers();
    const res = wargameEngine.loadSerializedState(loaded.payload);
    if (!res.ok) {
      wargameUI.showToast(res.reason);
      return;
    }
    wgSavesOpen = false;
    wgShowSetup = false;
    wgHasStarted = true;
    wgGuideOpen = false;
    wgSelectedUnitId = null;
    wgSelectedScenarioId = wargameEngine.state.scenarioId || 'grand_campaign';
    wgFogOfWarOption = Boolean(wargameEngine.state.fogOfWar);
    clearWgTargetModes();
    const sc = wargameEngine.getScenario();
    wgSelectedCityId = sc.republicCore?.[0] || 'yindong';
    refreshWgSavedSummary();
    soundEngine.playTelegraph();
    syncWargameState();
    if (sc.cameraFocus) scene.focusOnSvgCoords(sc.cameraFocus, 520);
    wargameUI.showToast(`▶ 已讀取【${loaded.record.label}】（第 ${res.turn} 回合）`);
    runWgAiTurnIfNeeded();
  },
  onDeleteSlot: (slotId) => {
    deleteSaveSlot('wargame', slotId);
    if (slotId === 'auto') wgSavedSummary = null;
    soundEngine.playStamp();
    wargameUI.showToast('已刪除該槽位存檔。');
    syncWargameState();
  },
  onResumeSave: () => {
    stopWgReplay(false);
    stopWgAiTimers();
    wgGuideOpen = false;
    wgDeferAiUntilGuideClose = false;
    const raw = loadWargameSaveRaw();
    if (!raw) {
      refreshWgSavedSummary();
      wargameUI.showToast('找不到有效的進行中存檔。');
      syncWargameState();
      return;
    }
    const loadRes = wargameEngine.loadSerializedState(raw);
    if (!loadRes.ok) {
      clearWargameSave();
      wgSavedSummary = null;
      wargameUI.showToast(loadRes.reason || '存檔損毀，已安全清除。');
      syncWargameState();
      return;
    }
    wgHasStarted = true;
    wgShowSetup = false;
    wgSelectedUnitId = null;
    wgDockTab = 'powers';
    wgFogOfWarOption = Boolean(wargameEngine.state.fogOfWar);
    clearWgTargetModes();
    wgSelectedCityId = wargameEngine.state.activeFaction === 'coalition' ? 'sofiavia' : 'yindong';
    refreshWgSavedSummary();
    soundEngine.unlock();
    soundEngine.playTelegraph();
    syncWargameState();
    wargameUI.showToast(`已載入第 ${loadRes.turn} 回合戰局`);
    runWgAiTurnIfNeeded();
  },
  onClearSave: () => {
    clearWargameSave();
    wgSavedSummary = null;
    soundEngine.playStamp();
    wargameUI.showToast('已清除暫存戰局。');
    syncWargameState();
  },
  onToggleFogOption: (checked) => {
    wgFogOfWarOption = Boolean(checked);
  },
  onSwitchDockTab: (tab) => {
    if (!['powers', 'recruit', 'commanders', 'engineer'].includes(tab)) return;
    wgDockTab = tab;
    clearWgTargetModes();
    soundEngine.playStamp();
    syncWargameState();
  },
  onPickCommander: (commanderId) => {
    if (wgAiBusy || wgReplayActive || wargameEngine.state.victory) return;
    if (wgSelectedCommanderId === commanderId) {
      wgSelectedCommanderId = null;
      syncWargameState();
      return;
    }
    const chk = wargameEngine.canAssignCommander(commanderId);
    if (!chk.ok) {
      wargameUI.showToast(chk.reason);
      return;
    }
    clearWgTargetModes();
    wgSelectedUnitId = null;
    wgSelectedCommanderId = commanderId;
    soundEngine.playStamp();
    syncWargameState();
  },
  onFocusCommanderUnit: (commanderId) => {
    const unit = wargameEngine.getCommanderUnit(commanderId);
    if (!unit) return;
    clearWgTargetModes();
    wgSelectedUnitId = unit.id;
    wgSelectedCityId = unit.cityId;
    scene.focusOnSvgCoords(WG_CITY_BY_ID[unit.cityId]?.coords, 360);
    soundEngine.playStamp();
    syncWargameState();
  },
  onPickEngineer: (projectId) => {
    if (wgAiBusy || wgReplayActive || wargameEngine.state.victory) return;
    if (wgSelectedEngineerId === projectId) {
      wgSelectedEngineerId = null;
      syncWargameState();
      return;
    }
    const chk = wargameEngine.canExecuteEngineer(projectId);
    if (!chk.ok) {
      wargameUI.showToast(chk.reason);
      return;
    }
    clearWgTargetModes();
    wgSelectedUnitId = null;
    wgSelectedEngineerId = projectId;
    soundEngine.playStamp();
    syncWargameState();
  },
  onStartReplay: () => startWgReplay(),
  onStopReplay: () => stopWgReplay(true),
  onOpenSetup: () => {
    stopWgReplay(false);
    stopWgAiTimers();
    refreshWgSavedSummary();
    wgShowSetup = true;
    syncWargameState();
  },
  onCloseSetup: () => {
    wgShowSetup = false;
    syncWargameState();
    if (!wargameEngine.state.victory && !wargameEngine.isHumanTurn() && !(wargameEngine.isSpectatorMode() && wgSpectatorPaused)) {
      runWgAiTurnIfNeeded();
    }
  },
  onOpenGuide: () => {
    if (wgGuideOpen) {
      closeWgGuide();
      return;
    }
    wargameUI.guideTabIndex = 0;
    wgGuideOpen = true;
    soundEngine.playStamp();
    syncWargameState();
  },
  onCloseGuide: () => closeWgGuide(),
  onSelectUnit: (unitId) => {
    const u = wargameEngine.getUnitById(unitId);
    if (!u) return;
    if (wgSelectedCommanderId) {
      handleWargameUnitClick(unitId);
      return;
    }
    clearWgTargetModes();
    wgSelectedUnitId = wgSelectedUnitId === unitId ? null : unitId;
    wgSelectedCityId = u.cityId;
    scene.focusOnSvgCoords(WG_CITY_BY_ID[u.cityId]?.coords, 360);
    soundEngine.playStamp();
    syncWargameState();
  },
  onSetActionMode: (mode) => {
    clearWgTargetModes();
    wgActionMode = mode || 'default';
    soundEngine.playStamp();
    syncWargameState();
  },
  onReinforceUnit: (unitId) => {
    wargameEngine.pushUndoSnapshot('部隊補員');
    const res = wargameEngine.executeUnitAction(unitId, 'reinforce');
    if (!res.ok) {
      wargameEngine.undoStack.pop();
      wargameUI.showToast(res.reason);
      return;
    }
    clearWgTargetModes();
    afterWgHumanAction(res);
  },
  onEntrenchUnit: (unitId) => {
    wargameEngine.pushUndoSnapshot('掘壕固守');
    const res = wargameEngine.executeUnitAction(unitId, 'entrench');
    if (!res.ok) {
      wargameEngine.undoStack.pop();
      wargameUI.showToast(res.reason);
      return;
    }
    clearWgTargetModes();
    afterWgHumanAction(res);
  },
  onCastPower: (powerId) => {
    if (wgAiBusy || wgReplayActive || wargameEngine.state.victory) return;
    if (wgSelectedPowerId === powerId) {
      wgSelectedPowerId = null;
      syncWargameState();
      return;
    }
    const chk = wargameEngine.canUsePower(powerId);
    if (!chk.ok) {
      wargameUI.showToast(chk.reason);
      return;
    }
    const power = WG_POWER_BY_ID[powerId];
    if (power?.targetType === 'instant') {
      wargameEngine.pushUndoSnapshot(`施放 ${power.shortName}`);
      const res = wargameEngine.useTacticalPower(powerId);
      if (!res.ok) {
        wargameEngine.undoStack.pop();
        wargameUI.showToast(res.reason);
        return;
      }
      wgSelectedPowerId = null;
      afterWgHumanAction(res);
      return;
    }
    clearWgTargetModes();
    wgSelectedUnitId = null;
    wgSelectedPowerId = powerId;
    soundEngine.playStamp();
    syncWargameState();
  },
  onFastForwardAi: () => fastForwardWgAiTurn(),
  onToggleSpecPause: () => {
    if (!wargameEngine.isSpectatorMode() || wargameEngine.state.victory) return;
    wgSpectatorPaused = !wgSpectatorPaused;
    if (wgSpectatorPaused) {
      stopWgAiTimers();
      syncWargameState();
      wargameUI.showToast('已暫停 AI 雙邊觀戰');
    } else {
      soundEngine.playStamp();
      syncWargameState();
      runWgAiTurnIfNeeded();
    }
  },
  onCycleSpecSpeed: () => {
    const order = [1, 2, 4];
    wgSpectatorSpeed = order[(order.indexOf(wgSpectatorSpeed) + 1) % order.length];
    soundEngine.playStamp();
    wargameUI.showToast(`觀戰速度已切換為 ${wgSpectatorSpeed}×${wgSpectatorSpeed >= 4 ? '（高速固定鏡頭）' : ''}`);
    syncWargameState();
  },
  onTakeoverFaction: (targetMode) => {
    if (targetMode !== 'republic_vs_ai' && targetMode !== 'coalition_vs_ai') return;
    stopWgAiTimers();
    wgSpectatorPaused = false;
    const swRes = wargameEngine.setMode(targetMode);
    if (!swRes.ok) {
      wargameUI.showToast(swRes.reason);
      return;
    }
    clearWgTargetModes();
    wgSelectedUnitId = null;
    wgSelectedCityId = targetMode === 'coalition_vs_ai' ? 'sofiavia' : 'yindong';
    persistWargameProgress();
    soundEngine.playVotePass();
    syncWargameState();
    const facName = targetMode === 'republic_vs_ai' ? '兩姑寺共和國' : '反白族聯軍';
    wargameUI.showToast(`已中途接管【${facName}】，恢復自動存檔`);
    runWgAiTurnIfNeeded();
  },
  onPickRecruitType: (unitType) => {
    if (wgRecruitType === unitType) {
      wgRecruitType = null;
      syncWargameState();
      return;
    }
    // 若目前已選中一個空閒可編樞紐城且無駐軍，直接於該城徵兵
    if (wgSelectedCityId && !wgSelectedUnitId && wargameEngine.canRecruitAt(wgSelectedCityId, unitType, wargameEngine.state.activeFaction).ok) {
      wargameEngine.pushUndoSnapshot(`徵兵 ${WG_CITY_BY_ID[wgSelectedCityId]?.shortName || wgSelectedCityId}`);
      const res = wargameEngine.recruitUnit(wgSelectedCityId, unitType, wargameEngine.state.activeFaction);
      if (res.ok) {
        clearWgTargetModes();
        afterWgHumanAction(res);
        return;
      }
      wargameEngine.undoStack.pop();
    }
    const hubs = wargameEngine.getRecruitableCities(unitType, wargameEngine.state.activeFaction);
    if (hubs.length === 0) {
      wargameUI.showToast(`目前沒有可用的空閒樞紐可編組${getUnitProfile(unitType, wargameEngine.state.activeFaction).name}`);
      return;
    }
    clearWgTargetModes();
    wgSelectedUnitId = null;
    wgRecruitType = unitType;
    soundEngine.playStamp();
    syncWargameState();
  },
  onEndTurn: () => {
    if (wgAiBusy || wgReplayActive || wargameEngine.state.victory) return;
    wgSelectedUnitId = null;
    clearWgTargetModes();
    const res = wargameEngine.endTurn();
    if (!res.ok) {
      wargameUI.showToast(res.reason);
      return;
    }
    persistWargameProgress();
    soundEngine.playTelegraph();
    syncWargameState();
    runWgAiTurnIfNeeded();
  },
  onTogglePopDots: () => {
    wgPopDotsEnabled = !wgPopDotsEnabled;
    syncWargameState();
  },
  onToggleSfx: () => {
    const muted = soundEngine.toggleMute();
    if (!muted) {
      soundEngine.unlock();
      soundEngine.playStamp();
    }
    syncWargameState();
  },
  onExtendVictory: () => {
    if (wargameEngine.enableExtendedMode()) {
      persistWargameProgress();
      soundEngine.playTelegraph();
      syncWargameState();
      runWgAiTurnIfNeeded();
    }
  },
  onRestart: () => {
    stopWgReplay(false);
    stopWgAiTimers();
    wgGuideOpen = false;
    wgDeferAiUntilGuideClose = false;
    const mode = wargameEngine.state.mode;
    const scId = wargameEngine.state.scenarioId || 'grand_campaign';
    const sc = WG_SCENARIO_BY_ID[scId] || WG_SCENARIO_BY_ID.grand_campaign;
    if (mode !== 'ai_spectator') {
      clearWargameSave();
    }
    wgSpectatorPaused = false;
    wgSpectatorPauseCap = 60;
    wargameEngine.reset(mode, makeRandomSeed(), {
      scenarioId: scId,
      fogOfWar: (mode === 'ai_spectator' || sc.isTutorial) ? false : Boolean(wargameEngine.state.fogOfWar)
    });
    wgHasStarted = true;
    wgShowSetup = false;
    wgSelectedUnitId = null;
    wgDockTab = 'powers';
    clearWgTargetModes();
    wgSelectedCityId = mode === 'coalition_vs_ai' ? (sc.coalitionCore?.[0] || 'sofiavia') : (sc.republicCore?.[0] || 'yindong');
    persistWargameProgress();
    soundEngine.playTelegraph();
    syncWargameState();
    if (sc.cameraFocus) scene.focusOnSvgCoords(sc.cameraFocus, 520);
    runWgAiTurnIfNeeded();
  },
  onExitMode: () => setActiveMode('historical')
});

const gameUI = new GameUI({
  onRefresh: () => gameUI.render(gameEngine, getUiState()),
  onIndustryInput: (key, val) => {
    gameEngine.setIndustryAllocation(key, val);
    gameUI.updateIndustryLive(gameEngine, getUiState());
  },
  onIndustryCommit: () => {
    persistDirectorProgress();
    syncGameState();
  },
  onIndustryPreset: (ammo, equipment, civil) => {
    gameEngine.pushPlanUndo('調整工業配比');
    gameEngine.setIndustryPreset(ammo, equipment, civil);
    persistDirectorProgress();
    soundEngine.playStamp();
    syncGameState();
  },
  onSetBreadRation: (rationId) => {
    gameEngine.pushPlanUndo('調整配給標準');
    const res = gameEngine.setBreadRation(rationId);
    if (!res.ok) {
      gameEngine.planUndoStack.pop();
      gameUI.showToast(res.reason);
    } else {
      persistDirectorProgress();
      soundEngine.playStamp();
    }
    syncGameState();
  },
  onUndoPlan: () => {
    const res = gameEngine.undoLastPlanAction();
    if (!res.ok) {
      gameUI.showToast(res.reason);
      return;
    }
    persistDirectorProgress();
    soundEngine.playStamp();
    syncGameState();
    gameUI.showToast(`↩ 已撤銷：${res.label}`);
  },
  onOpenSaves: () => {
    directorSavesOpen = true;
    soundEngine.playStamp();
    syncGameState();
  },
  onCloseSaves: () => {
    directorSavesOpen = false;
    syncGameState();
  },
  onSaveSlot: (slotId, label) => {
    if (directorSpecActive || isPlayingTurn) {
      gameUI.showToast('AI 觀戰或演播期間暫無法手動存檔。');
      return;
    }
    const s = gameEngine.state;
    const y = Math.floor((s.turn - 1) / 4) + 1;
    const q = ((s.turn - 1) % 4) + 1;
    const docName = s.doctrine ? (RULING_DOCTRINE_BY_ID[s.doctrine]?.shortName || '') : '待定流派';
    const ctrl = Object.values(s.theaters || {}).filter((t) => t.status === 'controlled').length;
    const res = saveToSlot('director', slotId, gameEngine.serializeState(), {
      label,
      summary: `第 ${y} 年 Q${q} · ${docName} · 控制 ${ctrl} 戰區`
    });
    if (!res.ok) gameUI.showToast(res.reason);
    else {
      soundEngine.playStamp();
      gameUI.showToast(`💾 已儲存至【${res.record.label}】`);
    }
    syncGameState();
  },
  onLoadSlot: (slotId) => {
    const loaded = loadFromSlot('director', slotId);
    if (!loaded.ok) {
      gameUI.showToast(loaded.reason);
      return;
    }
    stopPlayback(false);
    const res = gameEngine.loadSerializedState(loaded.payload);
    if (!res.ok) {
      gameUI.showToast(res.reason);
      return;
    }
    directorSavesOpen = false;
    selectedUnitId = null;
    directorSessionLoaded = true;
    soundEngine.playTelegraph();
    syncGameState();
    gameUI.showToast(`▶ 已讀取【${loaded.record.label}】（${res.turnLabel || ''}）`);
  },
  onDeleteSlot: (slotId) => {
    deleteSaveSlot('director', slotId);
    if (slotId === 'auto') clearDirectorSave();
    soundEngine.playStamp();
    gameUI.showToast('已刪除該槽位存檔。');
    syncGameState();
  },
  onOpenArchive: () => {
    directorArchive = loadDirectorArchive();
    directorArchiveOpen = true;
    soundEngine.playStamp();
    syncGameState();
  },
  onCloseArchive: () => {
    directorArchiveOpen = false;
    syncGameState();
  },
  onClearArchive: () => {
    directorArchive = clearDirectorArchive();
    soundEngine.playStamp();
    gameUI.showToast('已清空總署檔案館紀錄。');
    syncGameState();
  },
  onOpenDoctrineModal: () => {
    directorDoctrineModalOpen = true;
    soundEngine.playStamp();
    syncGameState();
  },
  onCloseDoctrineModal: () => {
    directorDoctrineModalOpen = false;
    syncGameState();
  },
  onSelectDoctrine: (doctrineId) => {
    const res = gameEngine.selectDoctrine(doctrineId);
    if (!res.ok) {
      gameUI.showToast(res.reason);
      return;
    }
    directorDoctrineModalOpen = false;
    persistDirectorProgress();
    soundEngine.playVotePass();
    gameUI.showToast(`已永久定調【${res.doctrine.name}】！`);
    syncGameState();
  },
  onSelectVoteChoice: (choiceId) => {
    const res = gameEngine.selectVoteChoice(choiceId);
    if (!res.ok) gameUI.showToast(res.reason);
    else {
      persistDirectorProgress();
      soundEngine.playStamp();
    }
    syncGameState();
  },
  onApplyLobbyDeal: (dealId) => {
    const res = gameEngine.applyVoteLobbyDeal(dealId);
    if (!res.ok) gameUI.showToast(res.reason);
    else {
      persistDirectorProgress();
      soundEngine.playStamp();
    }
    syncGameState();
  },
  onCastParliamentVote: () => {
    const res = gameEngine.castParliamentVote();
    if (!res.ok) {
      gameUI.showToast(res.reason);
      return;
    }
    persistDirectorProgress();
    if (res.result?.passed) soundEngine.playVotePass();
    else soundEngine.playVoteFail();
    syncGameState();
  },
  onDismissVoteResult: () => {
    gameEngine.dismissVoteResult();
    soundEngine.playStamp();
    syncGameState();
  },
  onSelectUnit: (unitId) => handleGameUnitSelect(unitId),
  onGameTargetSelect: (theaterId, cx, cy) => handleGameTargetSelect(theaterId, cx, cy),
  onAssignUnitOrder: (unitId, action, targetId) => {
    gameEngine.pushPlanUndo(`軍團指令 ${gameEngine.getLocationName(targetId)}`);
    const res = gameEngine.setUnitOrder(unitId, action, targetId);
    if (!res.ok) {
      gameEngine.planUndoStack.pop();
      gameUI.showToast(res.reason);
      return;
    }
    gameUI.hideTacticPopover();
    persistDirectorProgress();
    if (action === 'sabotage') soundEngine.playBlast();
    else if (unitId === 'spec_lucas' || action === 'redeploy') soundEngine.playTrainWhistle();
    else soundEngine.playStamp();
    syncGameState();
  },
  onClearUnitOrder: (unitId) => {
    gameEngine.pushPlanUndo('取消軍團指令');
    gameEngine.clearUnitOrder(unitId);
    persistDirectorProgress();
    syncGameState();
  },
  onToggleProject: (projectId) => {
    gameEngine.pushPlanUndo('國防工程排程');
    const res = gameEngine.toggleProjectOrder(projectId);
    if (!res.ok) {
      gameEngine.planUndoStack.pop();
      gameUI.showToast(res.reason);
    } else {
      persistDirectorProgress();
      soundEngine.playStamp();
    }
    syncGameState();
  },
  onToggleBranch: (branchId) => {
    gameEngine.pushPlanUndo('軍工分支選擇');
    const res = gameEngine.toggleBranchOrder(branchId);
    if (!res.ok) {
      gameEngine.planUndoStack.pop();
      gameUI.showToast(res.reason);
    } else {
      persistDirectorProgress();
      soundEngine.playStamp();
    }
    syncGameState();
  },
  onToggleEmergency: (actionId) => {
    gameEngine.pushPlanUndo('緊急調撥排程');
    const res = gameEngine.toggleEmergencyOrder(actionId);
    if (!res.ok) {
      gameEngine.planUndoStack.pop();
      gameUI.showToast(res.reason);
    } else {
      persistDirectorProgress();
      soundEngine.playStamp();
    }
    syncGameState();
  },
  onClearOrders: () => {
    gameEngine.pushPlanUndo('清空本季指令');
    gameEngine.clearAllOrders();
    gameUI.hideTacticPopover();
    persistDirectorProgress();
    syncGameState();
  },
  onTogglePopDots: () => {
    gamePopDotsEnabled = !gamePopDotsEnabled;
    syncGameState();
  },
  onToggleSfx: () => {
    const muted = soundEngine.toggleMute();
    if (!muted) {
      soundEngine.unlock();
      soundEngine.playStamp();
    }
    syncGameState();
  },
  onOpenSpecSetup: () => {
    if (directorSpecActive) {
      directorSpecPaused = true;
      stopDirectorSpecTimers();
      stopPlayback(false);
    }
    directorArchiveOpen = false;
    directorDoctrineModalOpen = false;
    directorGuideOpen = false;
    directorSpecDiff = gameEngine.difficulty || 'standard';
    directorSpecSetupOpen = true;
    soundEngine.playStamp();
    syncGameState();
  },
  onOpenGuide: () => {
    if (isPlayingTurn) return;
    if (directorGuideOpen) {
      closeDirectorGuide();
      return;
    }
    directorSpecSetupOpen = false;
    gameUI.guideTabIndex = 0;
    directorGuideOpen = true;
    soundEngine.playStamp();
    syncGameState();
  },
  onCloseGuide: () => closeDirectorGuide(),
  onCloseSpecSetup: () => {
    directorSpecSetupOpen = false;
    syncGameState();
  },
  onPickSpecStyle: (styleId) => {
    if (!DIRECTOR_AI_STYLE_BY_ID[styleId]) return;
    directorSpecStyle = styleId;
    soundEngine.playStamp();
    syncGameState();
  },
  onPickSpecDiff: (diffId) => {
    if (!GAME_DIFFICULTIES[diffId]) return;
    directorSpecDiff = diffId;
    soundEngine.playStamp();
    syncGameState();
  },
  onStartSpecNew: () => startDirectorSpectator({ newRun: true }),
  onStartSpecTakeover: () => startDirectorSpectator({ newRun: false }),
  onToggleSpecPause: () => {
    if (!directorSpecActive) return;
    directorSpecPaused = !directorSpecPaused;
    if (directorSpecPaused) {
      stopDirectorSpecTimers();
      stopPlayback(false);
      soundEngine.playStamp();
      syncGameState();
    } else {
      stopDirectorSpecTimers();
      soundEngine.playStamp();
      syncGameState();
      scheduleDirectorSpec(runDirectorSpecStep, 80);
    }
  },
  onCycleSpecSpeed: () => {
    const order = [1, 2, 4];
    directorSpecSpeed = order[(order.indexOf(directorSpecSpeed) + 1) % order.length];
    soundEngine.playStamp();
    gameUI.showToast(`總署長觀戰速度：${directorSpecSpeed}×${directorSpecSpeed === 4 ? '（極速快覽）' : ''}`);
    syncGameState();
  },
  onSpecTakeover: () => {
    stopDirectorSpectator({ restoreSave: false, toastMsg: '已接管指揮，切回手動操作並恢復存檔' });
  },
  onSpecStop: () => {
    stopDirectorSpectator({
      restoreSave: true,
      toastMsg: directorSpecWasPureNewRun ? '已結束 AI 觀戰並還原先前進度' : '已結束 AI 代打，恢復手動指揮'
    });
  },
  onRestartSpec: () => startDirectorSpectator({ newRun: true }),
  onSkipPlayback: () => {
    stopPlayback(true);
  },
  onExecuteTurn: () => {
    if (isPlayingTurn) return;
    soundEngine.playStamp();
    const res = gameEngine.executeTurn();
    if (!res.ok) {
      gameUI.showToast(res.reason);
      return;
    }
    persistDirectorProgress();
    selectedUnitId = null;
    runTurnPlayback(res);
  },
  onResolveEvent: (choiceId) => {
    const res = gameEngine.resolveEvent(choiceId);
    if (!res.ok) gameUI.showToast(res.reason);
    else {
      persistDirectorProgress();
      soundEngine.playStamp();
    }
    syncGameState();
  },
  onDismissReport: () => {
    gameEngine.dismissLastReport();
    syncGameState();
  },
  onRestart: (diff) => {
    stopPlayback(false);
    selectedUnitId = null;
    directorArchiveOpen = false;
    directorDoctrineModalOpen = false;
    directorGuideOpen = false;
    clearDirectorSave();
    gameEngine.reset(diff);
    soundEngine.playTelegraph();
    syncGameState();
  },
  onContinueDual: () => {
    const res = gameEngine.continueForDualCapital();
    if (!res.ok) {
      gameUI.showToast(res.reason);
      return;
    }
    selectedUnitId = null;
    persistDirectorProgress();
    soundEngine.playTelegraph();
    gameUI.showToast(
      res.direction === 'west'
        ? '揮師西進！目標染柒帝都奧斯維倫'
        : '揮師東進！目標農帕白石宮薩拉托'
    );
    syncGameState();
  },
  onExitMode: () => setGameMode(false),
  onFocusTheater: (theaterId) => {
    scene.focusOnSvgCoords(gameEngine.getLocationCoords(theaterId));
  }
});

function setActiveMode(nextMode) {
  const target = (nextMode === 'director' || nextMode === 'wargame') ? nextMode : 'historical';
  if (target === activeMode) return;

  const prevMode = activeMode;

  // 僅在離開史實模式時記住月份
  if (prevMode === 'historical') {
    savedHistoricalMonth = currentMonth;
    if (storyTour.active) stopStoryTour();
    if (timelapseRecorder.isRecording()) timelapseRecorder.cancel();
    if (playing) {
      playing = false;
      ui.setPlaying(false);
    }
    if (measureMode) setMeasureMode(false);
    ui.closeGuide();
    ui.closeDrawer();
    ui.setLayersPanelVisible(false);
    document.body.classList.remove('mobile-layers-open', 'measure-mode-active', 'timelapse-recording');
    ui.syncTroopLabels([], scene.getCameraDistance());
    scene.setSelected(null);
  } else if (prevMode === 'director') {
    stopDirectorSpecTimers();
    if (directorSpecActive && directorSpecWasPureNewRun) {
      directorSessionLoaded = false;
    }
    directorSpecActive = false;
    directorSpecPaused = false;
    directorSpecSetupOpen = false;
    directorGuideOpen = false;
    directorSpecAnnouncedEventId = null;
    directorSpecWasPureNewRun = false;
    stopPlayback(false);
    selectedUnitId = null;
    gameUI.hide();
    scene.setGameVisualState(null);
  } else if (prevMode === 'wargame') {
    stopWgReplay(false);
    stopWgAiTimers();
    wgGuideOpen = false;
    wgDeferAiUntilGuideClose = false;
    clearWgTargetModes();
    wargameUI.hide();
    scene.setWargameVisualState(null);
  }

  ui.updateTooltip(null, 0, 0);
  activeMode = target;
  gameModeActive = target === 'director';
  wargameModeActive = target === 'wargame';

  btnGameMode?.classList.toggle('active', gameModeActive);
  if (btnGameMode) btnGameMode.textContent = gameModeActive ? '返回史實' : '總署長模式';
  btnWargameMode?.classList.toggle('active', wargameModeActive);
  if (btnWargameMode) btnWargameMode.textContent = wargameModeActive ? '返回史實' : '東大陸戰棋';

  if (target === 'director') {
    gameUI.show();
    soundEngine.unlock();
    directorArchive = loadDirectorArchive();
    let resumedLabel = null;
    if (!directorSessionLoaded) {
      directorSessionLoaded = true;
      const savedRaw = loadDirectorSaveRaw();
      if (savedRaw) {
        if (savedRaw?.state?.ending) {
          clearDirectorSave();
        } else {
          const loadRes = gameEngine.loadSerializedState(savedRaw);
          if (loadRes.ok && !gameEngine.state.ending) {
            resumedLabel = loadRes.turnLabel;
          } else {
            clearDirectorSave();
          }
        }
      }
    }
    if (!directorSpecActive && !gameEngine.state.ending && gameEngine.state.turn === 1 && !loadGuideSeen().director) {
      gameUI.guideTabIndex = 0;
      directorGuideOpen = true;
    }
    if (gameEngine.getCurrentEvent()) soundEngine.playTelegraph();
    syncGameState();
    if (resumedLabel) {
      gameUI.showToast(`已續接上次總署進度（${resumedLabel}）`);
    }
  } else if (target === 'wargame') {
    wargameUI.show();
    soundEngine.unlock();
    refreshWgSavedSummary();
    if (!wgHasStarted) wgShowSetup = true;
    syncWargameState();
  } else {
    lastUiMonth = -1;
    setMonth(savedHistoricalMonth);
  }
}

function setGameMode(enabled) {
  setActiveMode(enabled ? 'director' : 'historical');
}

function setWargameMode(enabled) {
  setActiveMode(enabled ? 'wargame' : 'historical');
}

btnGameMode?.addEventListener('click', () => setGameMode(!gameModeActive));
btnWargameMode?.addEventListener('click', () => setWargameMode(!wargameModeActive));

function setMeasureMode(enabled) {
  measureMode = Boolean(enabled);
  scene.setMeasureMode(measureMode);
  ui.setMeasureMode(measureMode);
}

const ui = new WarUI({
  onMonthChange: (m, pauseOnScrub = false) => {
    if (pauseOnScrub && playing) {
      playing = false;
      ui.setPlaying(false);
    }
    setMonth(m);
  },
  onStepMonth: (delta) => {
    if (playing) {
      playing = false;
      ui.setPlaying(false);
    }
    setMonth(Math.round(currentMonth) + delta);
  },
  onTogglePlay: () => {
    if (!playing && currentMonth >= 72) setMonth(0);
    playing = !playing;
    lastTickMs = performance.now();
    ui.setPlaying(playing);
  },
  onCycleSpeed: () => {
    speedIdx = (speedIdx + 1) % SPEEDS.length;
    ui.setSpeed(SPEEDS[speedIdx]);
  },
  onResetView: () => scene.resetView(),
  onTopDownView: () => scene.topDownView(),
  onToggleMeasure: () => setMeasureMode(!measureMode),
  onMeasureUndo: () => scene.undoMeasurePoint(),
  onMeasureClear: () => scene.clearMeasure(),
  onMeasureExit: () => setMeasureMode(false),
  onLayerToggle: (key, enabled) => {
    scene.setLayers({ [key]: enabled });
    if (key === 'labels' && !enabled) {
      ui.syncLabels([]);
    } else if (key === 'troops' && !enabled) {
      ui.syncTroopLabels([], scene.getCameraDistance());
    }
  },
  onBarModeChange: (mode) => {
    scene.setBarMode(mode);
  },
  onPopEmbersToggle: (enabled) => {
    scene.setPopDotsEmbers(enabled);
  },
  onMapModeChange: (mode) => {
    scene.setMapMode(mode);
  },
  onDrawerClose: () => {
    scene.setSelected(null);
  },
  onNavigateSelection: (hit) => {
    scene.setSelected(hit);
  }
});

function setMapMode(mode) {
  scene.setMapMode(mode);
  ui.setMapMode(mode);
}

function setMonth(m) {
  currentMonth = Math.max(0, Math.min(72, m));
  scene.setMonth(currentMonth);
  ui.updatePopDotsStatus(currentMonth);
  const rounded = Math.round(currentMonth);
  if (rounded !== lastUiMonth) {
    lastUiMonth = rounded;
    ui.updateMonth(rounded);
    updateDynamicBgm();
  }
}

function showSandboxToast(msg, durationMs = 3400) {
  const el = document.getElementById('sandbox-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showSandboxToast._timer);
  showSandboxToast._timer = setTimeout(() => {
    el.classList.add('hidden');
  }, durationMs);
}

// ---------- v6.0 劇院自動運鏡導覽（Story Tour）整合 ----------
const elTourBar = document.getElementById('story-tour-bar');
const elTourBadge = document.getElementById('tour-badge');
const elTourMonth = document.getElementById('tour-month');
const elTourDots = document.getElementById('tour-dots');
const elTourTitle = document.getElementById('tour-title');
const elTourCaption = document.getElementById('tour-caption');
const elTourFill = document.getElementById('tour-progress-fill');
const btnStoryTour = document.getElementById('btn-story-tour');
const btnTourPrev = document.getElementById('btn-tour-prev');
const btnTourPause = document.getElementById('btn-tour-pause');
const btnTourNext = document.getElementById('btn-tour-next');
const btnTourResumeCam = document.getElementById('btn-tour-resume-cam');
const btnTourExit = document.getElementById('btn-tour-exit');

let tourSavedState = null;

function formatTourMonth(m) {
  const rounded = Math.round(m);
  if (rounded <= 0) return '第 0 年（戰前）';
  const y = Math.floor((rounded - 1) / 12) + 1;
  const mo = ((rounded - 1) % 12) + 1;
  return `第 ${y} 年 ${String(mo).padStart(2, '0')} 月`;
}

function renderStoryTourUI(snap) {
  if (!elTourBar) return;
  if (!snap.active) {
    elTourBar.classList.add('hidden');
    document.body.classList.remove('story-tour-active');
    btnStoryTour?.classList.remove('active');
    return;
  }
  elTourBar.classList.remove('hidden');
  document.body.classList.add('story-tour-active');
  btnStoryTour?.classList.add('active');

  const ch = snap.chapter;
  elTourBadge.textContent = ch.badge;
  elTourBadge.className = `tour-badge phase-${ch.phase}`;
  elTourMonth.textContent = formatTourMonth(currentMonth);
  elTourTitle.textContent = `${ch.index + 1}/${snap.chapterCount}・${ch.title}`;
  elTourCaption.textContent = ch.caption;
  elTourFill.style.width = `${Math.round(snap.progress * 100)}%`;
  btnTourPause.textContent = snap.paused ? '▶ 繼續' : '❚❚ 暫停';
  btnTourResumeCam?.classList.toggle('hidden', !snap.manualCameraHold);

  if (elTourDots) {
    if (elTourDots.childElementCount !== snap.chapterCount) {
      elTourDots.innerHTML = '';
      for (let i = 0; i < snap.chapterCount; i++) {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'tour-dot';
        dot.title = `跳至第 ${i + 1} 章：${storyTour.chapters[i]?.title || ''}`;
        dot.addEventListener('click', () => {
          storyTour.goToChapter(i, true);
          soundEngine.playStamp();
        });
        elTourDots.appendChild(dot);
      }
    }
    Array.from(elTourDots.children).forEach((dot, idx) => {
      dot.classList.toggle('active', idx === snap.chapterIndex);
      dot.classList.toggle('done', idx < snap.chapterIndex);
    });
  }
}

const storyTour = new StoryTourController({
  onApplyShot: (ch) => {
    if (ch.mapMode) setMapMode(ch.mapMode);
    if (typeof ch.popDots === 'boolean') {
      scene.setLayers({ popDots: ch.popDots });
      ui.setLayerCheckbox('popDots', ch.popDots);
    }
    if (!ch.keepCamera) {
      scene.flyToTourShot(ch.targetSvg, ch.camOffset, 1350, ch.orbitDriftRad, ch.durationSec);
    }
  },
  onMonthTick: (m) => {
    setMonth(m);
    if (elTourMonth) elTourMonth.textContent = formatTourMonth(m);
  },
  onProgressTick: (frac) => {
    if (elTourFill) elTourFill.style.width = `${Math.round(frac * 100)}%`;
  },
  onStateChange: (snap) => renderStoryTourUI(snap),
  onComplete: () => {
    showSandboxToast('劇院導覽播放完畢，可自由拖曳視角或按 Esc 退出', 4200);
  }
});

function startStoryTour() {
  if (activeMode !== 'historical' || timelapseRecorder.isRecording()) return;
  if (playing) {
    playing = false;
    ui.setPlaying(false);
  }
  if (measureMode) setMeasureMode(false);
  ui.closeGuide();
  ui.closeDrawer();
  ui.setLayersPanelVisible(false);
  scene.setSelected(null);

  tourSavedState = {
    month: currentMonth,
    mapMode: ui.mapMode,
    popDots: Boolean(scene.layers.popDots),
    camera: scene.getCameraState()
  };
  soundEngine.playTelegraph();
  storyTour.start(0);
}

function stopStoryTour() {
  if (!storyTour.active) return;
  storyTour.stop(true);
  scene.stopTourDrift();
  renderStoryTourUI(storyTour.getSnapshot());
  if (tourSavedState) {
    setMapMode(tourSavedState.mapMode);
    scene.setLayers({ popDots: tourSavedState.popDots });
    ui.setLayerCheckbox('popDots', tourSavedState.popDots);
    setMonth(tourSavedState.month);
    scene.restoreCameraState(tourSavedState.camera, 620);
    tourSavedState = null;
  }
}

btnStoryTour?.addEventListener('click', () => {
  if (storyTour.active) stopStoryTour();
  else startStoryTour();
});
btnTourPrev?.addEventListener('click', () => storyTour.stepChapter(-1));
btnTourPause?.addEventListener('click', () => storyTour.togglePause());
btnTourNext?.addEventListener('click', () => storyTour.stepChapter(1));
btnTourResumeCam?.addEventListener('click', () => storyTour.resumeCamera());
btnTourExit?.addEventListener('click', () => stopStoryTour());

// ---------- v6.0 0–72 月戰史縮時錄影匯出整合 ----------
const elTlModal = document.getElementById('timelapse-modal');
const elTlError = document.getElementById('tl-error');
const elTlStatus = document.getElementById('timelapse-status-pill');
const elTlStatusText = document.getElementById('tl-status-text');
const btnTimelapse = document.getElementById('btn-timelapse');
const btnTlClose = document.getElementById('btn-tl-close');
const btnTlCancel = document.getElementById('btn-tl-cancel');
const btnTlStart = document.getElementById('btn-tl-start');
const btnTlAbort = document.getElementById('btn-tl-abort');

const tlOptions = {
  resolution: '720p',
  durationSec: 24,
  cameraMode: 'cinematic'
};
let tlSavedState = null;

function openTimelapseModal() {
  if (activeMode !== 'historical' || timelapseRecorder.isRecording()) return;
  if (storyTour.active) stopStoryTour();
  elTlError?.classList.add('hidden');
  elTlModal?.classList.remove('hidden');
  soundEngine.playStamp();
}

function closeTimelapseModal() {
  elTlModal?.classList.add('hidden');
}

elTlModal?.querySelectorAll('.tl-seg').forEach((seg) => {
  const group = seg.dataset.tlGroup;
  seg.querySelectorAll('.tl-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      seg.querySelectorAll('.tl-chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      const val = chip.dataset.tlVal;
      tlOptions[group] = group === 'durationSec' ? Number(val) : val;
    });
  });
});

const timelapseRecorder = new TimelapseRecorder({
  onBegin: (opts) => {
    tlSavedState = {
      month: currentMonth,
      camera: scene.getCameraState(),
      popDots: Boolean(scene.layers.popDots)
    };
    if (playing) {
      playing = false;
      ui.setPlaying(false);
    }
    ui.closeDrawer();
    ui.setLayersPanelVisible(false);
    if (opts.usePopDots) {
      scene.setLayers({ popDots: true });
      ui.setLayerCheckbox('popDots', true);
    }
    if (opts.cameraMode === 'overview') {
      scene.setCameraInstant({ x: 540, y: 318 }, { x: 0, y: 66, z: 62 });
    } else if (opts.cameraMode === 'topdown') {
      scene.setCameraInstant({ x: 540, y: 310 }, { x: 0, y: 96, z: 3.5 });
    } else if (opts.cameraMode === 'cinematic') {
      scene.setCameraInstant({ x: 540, y: 318 }, { x: 0, y: 66, z: 62 });
    }
    setMonth(0);
    document.body.classList.add('timelapse-recording');
    elTlStatus?.classList.remove('hidden');
    if (elTlStatusText) elTlStatusText.textContent = '錄製中 0% · 第 0 年（戰前）';
    btnTimelapse?.classList.add('active');
  },
  onSetMonth: (m) => setMonth(m),
  onSetCameraInstant: (targetSvg, offset) => scene.setCameraInstant(targetSvg, offset),
  onProgress: (pct, m) => {
    if (elTlStatusText) elTlStatusText.textContent = `錄製中 ${pct}% · ${formatTourMonth(m)}`;
  },
  onRestore: () => {
    document.body.classList.remove('timelapse-recording');
    elTlStatus?.classList.add('hidden');
    btnTimelapse?.classList.remove('active');
    if (tlSavedState) {
      setMonth(tlSavedState.month);
      scene.setLayers({ popDots: tlSavedState.popDots });
      ui.setLayerCheckbox('popDots', tlSavedState.popDots);
      scene.restoreCameraState(tlSavedState.camera, 480);
      tlSavedState = null;
    }
  },
  onFinished: ({ filename, sizeMb, durationSec }) => {
    showSandboxToast(`縮時影片匯出完成：${filename}（${sizeMb} MB · ${durationSec}s）`, 5200);
  },
  onCancelled: () => {
    showSandboxToast('已取消縮時錄影');
  }
});

btnTimelapse?.addEventListener('click', () => {
  if (timelapseRecorder.isRecording()) timelapseRecorder.cancel();
  else openTimelapseModal();
});
btnTlClose?.addEventListener('click', closeTimelapseModal);
btnTlCancel?.addEventListener('click', closeTimelapseModal);
elTlModal?.addEventListener('click', (e) => {
  if (e.target === elTlModal) closeTimelapseModal();
});
btnTlAbort?.addEventListener('click', () => timelapseRecorder.cancel());
btnTlStart?.addEventListener('click', () => {
  const res = timelapseRecorder.start({
    ...tlOptions,
    drawLabels: Boolean(document.getElementById('chk-tl-labels')?.checked),
    drawCaptions: Boolean(document.getElementById('chk-tl-captions')?.checked),
    usePopDots: Boolean(document.getElementById('chk-tl-popdots')?.checked)
  });
  if (!res.ok) {
    if (elTlError) {
      elTlError.textContent = res.reason;
      elTlError.classList.remove('hidden');
    } else {
      showSandboxToast(res.reason, 4500);
    }
    return;
  }
  closeTimelapseModal();
  soundEngine.playTelegraph();
});

function playbackLoop(now) {
  const dt = Math.min((now - lastTickMs) / 1000, 0.1);
  lastTickMs = now;

  if (storyTour.active && activeMode === 'historical') {
    storyTour.update(dt);
  } else if (playing) {
    const next = currentMonth + dt * BASE_MONTHS_PER_SEC * SPEEDS[speedIdx];
    if (next >= 72) {
      setMonth(72);
      playing = false;
      ui.setPlaying(false);
    } else {
      setMonth(next);
    }
  }
  requestAnimationFrame(playbackLoop);
}
requestAnimationFrame(playbackLoop);

window.addEventListener('keydown', (e) => {
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    if (e.code === 'Escape') {
      e.target.blur();
      ui.closeDrawer();
      scene.setSelected(null);
    }
    return;
  }

  if (e.key === 'g' || e.key === 'G') {
    setGameMode(!gameModeActive);
    return;
  }

  if (e.key === 'w' || e.key === 'W') {
    setWargameMode(!wargameModeActive);
    return;
  }

  if ((e.key === 'h' || e.key === 'H') && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    if (activeMode === 'historical') {
      ui.toggleGuide();
      soundEngine.playStamp();
    } else if (activeMode === 'director') {
      if (!isPlayingTurn) {
        if (directorGuideOpen) {
          closeDirectorGuide();
        } else {
          directorSpecSetupOpen = false;
          gameUI.guideTabIndex = 0;
          directorGuideOpen = true;
          soundEngine.playStamp();
          syncGameState();
        }
      }
    } else if (activeMode === 'wargame') {
      if (wgGuideOpen) {
        closeWgGuide();
      } else {
        wargameUI.guideTabIndex = 0;
        wgGuideOpen = true;
        soundEngine.playStamp();
        syncWargameState();
      }
    }
    return;
  }

  if (wargameModeActive) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      if (!wgShowSetup && !wgGuideOpen && !wgSavesOpen && !wgReplayActive && !wgAiBusy && !wargameEngine.state.victory && wargameEngine.isHumanTurn()) {
        e.preventDefault();
        const res = wargameEngine.undoLastAction();
        if (res.ok) {
          wgSelectedUnitId = null;
          clearWgTargetModes();
          persistWargameProgress();
          soundEngine.playStamp();
          syncWargameState();
          wargameUI.showToast(`↩ 已悔棋：${res.label}`);
        }
      }
      return;
    }
    if (e.key === 'r' || e.key === 'R') {
      scene.resetView();
      return;
    }
    if (e.key === 't' || e.key === 'T') {
      scene.topDownView();
      return;
    }
    if (e.code === 'Escape') {
      if (wgSavesOpen) {
        wgSavesOpen = false;
        syncWargameState();
      } else if (wgLockedAction) {
        wgLockedAction = null;
        wargameUI.updateCombatPreview(null, false);
      } else if (wgGuideOpen) {
        closeWgGuide();
      } else if (wgReplayActive) {
        stopWgReplay(true);
      } else if (wgShowSetup && wgHasStarted) {
        wgShowSetup = false;
        syncWargameState();
      } else if (wgSelectedPowerId) {
        wgSelectedPowerId = null;
        syncWargameState();
      } else if (wgSelectedCommanderId) {
        wgSelectedCommanderId = null;
        syncWargameState();
      } else if (wgSelectedEngineerId) {
        wgSelectedEngineerId = null;
        syncWargameState();
      } else if (wgRecruitType) {
        wgRecruitType = null;
        syncWargameState();
      } else if (wgActionMode !== 'default' || wgSelectedUnitId) {
        wgActionMode = 'default';
        wgSelectedUnitId = null;
        scene.setWargameHoverArc(null, null);
        syncWargameState();
      }
      return;
    }

    if (e.code === 'Space' && wargameEngine.isSpectatorMode() && !wgShowSetup && !wgReplayActive && !wargameEngine.state.victory) {
      e.preventDefault();
      wgSpectatorPaused = !wgSpectatorPaused;
      if (wgSpectatorPaused) {
        stopWgAiTimers();
        syncWargameState();
        wargameUI.showToast('已暫停 AI 雙邊觀戰');
      } else {
        soundEngine.playStamp();
        syncWargameState();
        runWgAiTurnIfNeeded();
      }
      return;
    }

    // 以下快捷鍵僅於非彈窗／非回放／非 AI 忙碌／輪到玩家時生效
    if (wgShowSetup || wgGuideOpen || wgReplayActive || wgAiBusy || wargameEngine.state.victory || !wargameEngine.isHumanTurn()) {
      return;
    }

    if (e.code === 'Tab') {
      e.preventDefault();
      const ready = wargameEngine
        .getUnitsByFaction(wargameEngine.state.activeFaction)
        .filter((u) => !u.hasActed && !u.shockedThisTurn);
      if (ready.length === 0) {
        wargameUI.showToast('本回合全軍已行動，按 Enter 結束回合');
        return;
      }
      const curIdx = ready.findIndex((u) => u.id === wgSelectedUnitId);
      const nextUnit = ready[(curIdx + 1) % ready.length];
      clearWgTargetModes();
      wgSelectedUnitId = nextUnit.id;
      wgSelectedCityId = nextUnit.cityId;
      scene.focusOnSvgCoords(WG_CITY_BY_ID[nextUnit.cityId]?.coords, 340);
      soundEngine.playStamp();
      syncWargameState();
      return;
    }

    if (['1', '2', '3', '4'].includes(e.key)) {
      const idx = Number(e.key) - 1;
      const power = (WG_TACTICAL_POWERS[wargameEngine.state.activeFaction] || [])[idx];
      if (!power) return;
      wgDockTab = 'powers';
      if (wgSelectedPowerId === power.id) {
        wgSelectedPowerId = null;
        syncWargameState();
        return;
      }
      const chk = wargameEngine.canUsePower(power.id);
      if (!chk.ok) {
        wargameUI.showToast(chk.reason);
        syncWargameState();
        return;
      }
      if (power.targetType === 'instant') {
        wargameEngine.pushUndoSnapshot(`施放 ${power.shortName}`);
        const res = wargameEngine.useTacticalPower(power.id);
        if (!res.ok) {
          wargameEngine.undoStack.pop();
          wargameUI.showToast(res.reason);
        } else {
          wgSelectedPowerId = null;
          afterWgHumanAction(res);
        }
        return;
      }
      clearWgTargetModes();
      wgSelectedUnitId = null;
      wgSelectedPowerId = power.id;
      soundEngine.playStamp();
      syncWargameState();
      return;
    }

    if (e.code === 'Enter' && !e.repeat) {
      e.preventDefault();
      wgSelectedUnitId = null;
      clearWgTargetModes();
      const res = wargameEngine.endTurn();
      if (!res.ok) {
        wargameUI.showToast(res.reason);
        return;
      }
      persistWargameProgress();
      soundEngine.playTelegraph();
      syncWargameState();
      runWgAiTurnIfNeeded();
      return;
    }
    return;
  }

  if (gameModeActive) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      if (!isPlayingTurn && !directorSpecActive && !directorSavesOpen && gameEngine.canUndoPlan()) {
        e.preventDefault();
        const res = gameEngine.undoLastPlanAction();
        if (res.ok) {
          persistDirectorProgress();
          soundEngine.playStamp();
          syncGameState();
          gameUI.showToast(`↩ 已撤銷：${res.label}`);
        }
      }
      return;
    }
    if (e.key === 'r' || e.key === 'R') {
      scene.resetView();
    } else if (e.key === 't' || e.key === 'T') {
      scene.topDownView();
    } else if (e.code === 'Space' && directorSpecActive) {
      e.preventDefault();
      directorSpecPaused = !directorSpecPaused;
      if (directorSpecPaused) {
        stopDirectorSpecTimers();
        stopPlayback(false);
        syncGameState();
      } else {
        stopDirectorSpecTimers();
        soundEngine.playStamp();
        syncGameState();
        scheduleDirectorSpec(runDirectorSpecStep, 80);
      }
    } else if (e.code === 'Space' && isPlayingTurn) {
      e.preventDefault();
      stopPlayback(true);
    } else if (e.code === 'Escape') {
      if (directorSavesOpen) {
        directorSavesOpen = false;
        syncGameState();
      } else if (directorGuideOpen) {
        closeDirectorGuide();
      } else if (directorSpecSetupOpen) {
        directorSpecSetupOpen = false;
        syncGameState();
      } else if (isPlayingTurn) {
        stopPlayback(true);
      } else if (directorArchiveOpen) {
        directorArchiveOpen = false;
        gameUI.archiveClearConfirm = false;
        syncGameState();
      } else if (directorDoctrineModalOpen) {
        directorDoctrineModalOpen = false;
        syncGameState();
      } else if (!gameUI.el?.tacticPopover?.classList.contains('hidden')) {
        gameUI.hideTacticPopover();
      } else if (selectedUnitId) {
        selectedUnitId = null;
        syncGameState();
      } else if (gameEngine.state.lastReport) {
        gameEngine.dismissLastReport();
        syncGameState();
      } else if (gameEngine.getCurrentEvent() && !gameUI.eventCollapsed) {
        gameUI.eventCollapsed = true;
        gameUI.render(gameEngine, getUiState());
      }
    }
    return;
  }

  if (e.key === 'c' || e.key === 'C') {
    if (activeMode === 'historical' && !timelapseRecorder.isRecording()) {
      if (storyTour.active) stopStoryTour();
      else startStoryTour();
    }
    return;
  }

  if (e.key === 'v' || e.key === 'V') {
    if (activeMode === 'historical') {
      if (timelapseRecorder.isRecording()) timelapseRecorder.cancel();
      else if (elTlModal && !elTlModal.classList.contains('hidden')) closeTimelapseModal();
      else openTimelapseModal();
    }
    return;
  }

  if (storyTour.active && activeMode === 'historical') {
    if (e.code === 'Space') {
      e.preventDefault();
      storyTour.togglePause();
    } else if (e.code === 'ArrowLeft') {
      storyTour.stepChapter(-1);
    } else if (e.code === 'ArrowRight') {
      storyTour.stepChapter(1);
    } else if (e.code === 'Escape') {
      stopStoryTour();
    }
    return;
  }

  if (elTlModal && !elTlModal.classList.contains('hidden')) {
    if (e.code === 'Escape') closeTimelapseModal();
    return;
  }

  if (e.code === 'Space') {
    e.preventDefault();
    if (!playing && currentMonth >= 72) setMonth(0);
    playing = !playing;
    lastTickMs = performance.now();
    ui.setPlaying(playing);
  } else if (e.key === 'r' || e.key === 'R') {
    scene.resetView();
  } else if (e.key === 't' || e.key === 'T') {
    scene.topDownView();
  } else if (e.key === 'm' || e.key === 'M') {
    setMeasureMode(!measureMode);
  } else if (e.code === 'Escape') {
    if (timelapseRecorder.isRecording()) timelapseRecorder.cancel();
    else if (ui.isGuideOpen()) ui.closeGuide();
    else if (measureMode) setMeasureMode(false);
    else {
      ui.closeDrawer();
      scene.setSelected(null);
    }
  } else if (e.code === 'ArrowLeft') {
    playing = false;
    ui.setPlaying(false);
    setMonth(Math.round(currentMonth) - 1);
  } else if (e.code === 'ArrowRight') {
    playing = false;
    ui.setPlaying(false);
    setMonth(Math.round(currentMonth) + 1);
  } else if (e.key === '1') {
    setMapMode('political');
  } else if (e.key === '2') {
    setMapMode('factions');
  } else if (e.key === '3') {
    setMapMode('ethnic');
  } else if (e.key === '4') {
    setMapMode('casualty');
  }
});

// 離線 file:// 雙擊開啟根目錄 index.html 時，連結改導向線上版
if (window.location.protocol === 'file:') {
  const base = 'https:' + '//linenl092-sys.github.io/six-year-war-3d';
  const btnReadNovel = document.getElementById('btn-read-novel');
  const btnOpenCodex = document.getElementById('btn-open-codex');
  if (btnReadNovel) btnReadNovel.setAttribute('href', `${base}/novel/`);
  if (btnOpenCodex) btnOpenCodex.setAttribute('href', `${base}/codex/`);
}

// ---------- v7.0 動態配樂氛圍切換 & 全域音訊混音面板 ----------
function resolveBgmMood() {
  if (activeMode === 'wargame') {
    if (wargameEngine?.state?.victory) return 'ending';
    return 'wargame';
  }
  if (activeMode === 'director') {
    const s = gameEngine?.state;
    if (s?.ending) return 'ending';
    if (s?.difficulty === 'inferno' || (s?.magicThreat || 0) >= 65 || (s?.inflation || 0) >= 180) {
      return 'crisis';
    }
    if ((s?.turn || 1) >= 9) return 'tension';
    return 'command';
  }
  if (currentMonth >= 68) return 'ending';
  if (currentMonth >= 36) return 'crisis';
  if (currentMonth >= 12) return 'tension';
  return 'command';
}

function updateDynamicBgm() {
  soundEngine.setBgmMood(resolveBgmMood());
}

const btnAudio = document.getElementById('btn-audio');
const audioPopover = document.getElementById('audio-popover');
const btnAudioClose = document.getElementById('btn-audio-close');
const audioBgmLabel = document.getElementById('audio-bgm-label');
const chkBgmEnabled = document.getElementById('chk-bgm-enabled');
const rngMasterVol = document.getElementById('rng-master-vol');
const rngBgmVol = document.getElementById('rng-bgm-vol');
const rngSfxVol = document.getElementById('rng-sfx-vol');
const valMasterVol = document.getElementById('val-master-vol');
const valBgmVol = document.getElementById('val-bgm-vol');
const valSfxVol = document.getElementById('val-sfx-vol');
const btnAudioMute = document.getElementById('btn-audio-mute');
const btnAudioTest = document.getElementById('btn-audio-test');

function syncAudioPopoverUI(snap = soundEngine.getSettings()) {
  if (btnAudio) {
    btnAudio.textContent = snap.muted ? '🔇 靜音' : '🔊 音訊';
    btnAudio.classList.toggle('active', !audioPopover?.classList.contains('hidden'));
  }
  if (audioBgmLabel) audioBgmLabel.textContent = snap.currentBgmLabel || '—';
  if (chkBgmEnabled) chkBgmEnabled.checked = Boolean(snap.bgmEnabled);
  if (rngMasterVol) rngMasterVol.value = String(Math.round(snap.masterVol * 100));
  if (rngBgmVol) rngBgmVol.value = String(Math.round(snap.bgmVol * 100));
  if (rngSfxVol) rngSfxVol.value = String(Math.round(snap.sfxVol * 100));
  if (valMasterVol) valMasterVol.textContent = `${Math.round(snap.masterVol * 100)}%`;
  if (valBgmVol) valBgmVol.textContent = `${Math.round(snap.bgmVol * 100)}%`;
  if (valSfxVol) valSfxVol.textContent = `${Math.round(snap.sfxVol * 100)}%`;
  if (btnAudioMute) btnAudioMute.textContent = snap.muted ? '解除靜音' : '全部靜音';
}

soundEngine.onChange((snap) => {
  syncAudioPopoverUI(snap);
});

btnAudio?.addEventListener('click', () => {
  soundEngine.unlock();
  const willShow = audioPopover?.classList.contains('hidden');
  audioPopover?.classList.toggle('hidden', !willShow);
  btnAudio.setAttribute('aria-expanded', willShow ? 'true' : 'false');
  syncAudioPopoverUI();
});
btnAudioClose?.addEventListener('click', () => {
  audioPopover?.classList.add('hidden');
  btnAudio?.setAttribute('aria-expanded', 'false');
  syncAudioPopoverUI();
});
chkBgmEnabled?.addEventListener('change', () => {
  soundEngine.unlock();
  soundEngine.setBgmEnabled(chkBgmEnabled.checked);
});
rngMasterVol?.addEventListener('input', () => {
  soundEngine.unlock();
  soundEngine.setMasterVolume(Number(rngMasterVol.value) / 100);
});
rngBgmVol?.addEventListener('input', () => {
  soundEngine.unlock();
  soundEngine.setBgmVolume(Number(rngBgmVol.value) / 100);
});
rngSfxVol?.addEventListener('input', () => {
  soundEngine.unlock();
  soundEngine.setSfxVolume(Number(rngSfxVol.value) / 100);
});
btnAudioMute?.addEventListener('click', () => {
  soundEngine.toggleMute();
  if (gameModeActive) syncGameState();
  if (wargameModeActive) syncWargameState();
});
btnAudioTest?.addEventListener('click', () => {
  soundEngine.unlock();
  if (soundEngine.isMuted()) soundEngine.setMuted(false);
  soundEngine.playCapture();
});

syncAudioPopoverUI();

// 初始化顯示
setMonth(0);
