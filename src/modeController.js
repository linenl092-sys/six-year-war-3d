// 模式切換、總署長 AI 觀戰狀態機、劇院導覽、縮時錄影與動態音訊橋接模組
// 注意：頂層保持零 DOM 依賴，以便 Node 測試直接匯入 createDirectorSpectatorController

import { StoryTourController } from './storyTour.js';
import { TimelapseRecorder } from './timelapseRecorder.js';

/**
 * 總署長模式 AI 觀戰狀態機（支援注入 setTimer/clearTimer，供測試精確驗證暫停／恢復與事件鎖重置）
 * 修復保證（f346534）：stopTimers() 必定重置 announcedEventId = null，且待處理事件存在時絕不穿透至 executeTurn()
 */
export function createDirectorSpectatorController(deps) {
  const setTimer = deps.setTimer || ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer || ((id) => clearTimeout(id));
  const getDoctrineShort = deps.getDoctrineShort || ((id) => id);

  let active = false;
  let paused = false;
  let speed = 1; // 1 | 2 | 4
  let style = 'random';
  let resolvedDoctrine = null;
  let diff = 'standard';
  let setupOpen = false;
  let status = '';
  let timers = [];
  let wasPureNewRun = false;
  let announcedEventId = null;

  function stopTimers() {
    for (const t of timers) clearTimer(t);
    timers = [];
    announcedEventId = null;
  }

  function schedule(fn, delayMs) {
    const t = setTimer(() => {
      timers = timers.filter((x) => x !== t);
      if (!deps.isGameModeActive() || !active || paused) return;
      fn();
    }, delayMs);
    timers.push(t);
    return t;
  }

  function runStep() {
    if (!deps.isGameModeActive() || !active || paused) return;
    const gameEngine = deps.gameEngine;

    if (gameEngine.state.ending) {
      stopTimers();
      active = false;
      paused = false;
      status = `終局：${gameEngine.state.ending.badge}`;
      deps.syncGameState();
      return;
    }

    const spd = speed || 1;

    // 若議會表決公報開啟中，短停展示後自動關閉
    if (gameEngine.state.parliament?.lastVoteResult) {
      const holdMs = spd === 4 ? 120 : spd === 2 ? 360 : 820;
      deps.syncGameState();
      schedule(() => {
        gameEngine.dismissVoteResult();
        runStep();
      }, holdMs);
      return;
    }

    // 若尚未定調執政流派，立即依設定定調
    if (!gameEngine.state.doctrine) {
      const docId = deps.pickDoctrine(gameEngine, resolvedDoctrine || style);
      resolvedDoctrine = docId;
      const dRes = gameEngine.selectDoctrine(docId);
      if (dRes.ok) {
        status = `定調【${dRes.doctrine.shortName}】`;
        deps.persistProgress();
        deps.sound?.playStamp?.();
        deps.syncGameState();
        schedule(runStep, spd === 4 ? 80 : spd === 2 ? 220 : 480);
        return;
      }
    }

    // 若有待處理事件卡／160 席議會表決卡（只要存在待裁示公文就絕不穿透至 executeTurn）
    const ev = gameEngine.getCurrentEvent();
    if (ev) {
      deps.onEnsureEventVisible?.();
      const alreadyAnnounced = announcedEventId === ev.id;
      announcedEventId = ev.id;
      status = ev.isParliamentVote
        ? `議會表決《${ev.title.replace(/[《》]/g, '')}》`
        : `審閱公文《${ev.title.replace(/[《》]/g, '')}》`;
      deps.syncGameState();
      const previewMs = alreadyAnnounced
        ? (spd === 4 ? 40 : 120)
        : (spd === 4 ? 140 : spd === 2 ? 380 : 820);
      schedule(() => {
        const cur = gameEngine.getCurrentEvent();
        if (!cur) {
          announcedEventId = null;
          schedule(runStep, 40);
          return;
        }
        const res = deps.resolveEvent(gameEngine, resolvedDoctrine || style);
        announcedEventId = null;
        if (res.ok) {
          status = res.summary;
          deps.persistProgress();
          if (res.isParliamentVote) {
            if (res.passed) deps.sound?.playVotePass?.();
            else deps.sound?.playVoteFail?.();
          } else {
            deps.sound?.playStamp?.();
          }
          deps.syncGameState();
        }
        const afterMs = spd === 4 ? 40 : spd === 2 ? 120 : 220;
        schedule(runStep, afterMs);
      }, previewMs);
      return;
    }

    // 規劃本季內政、配給、政令 LP 與 6 支軍團指令
    const summaries = deps.planTurn(gameEngine, resolvedDoctrine || style);
    status = summaries.length > 0 ? summaries.slice(0, 3).join(' · ') : '維持防線待機';
    deps.syncGameState();

    const planPauseMs = spd === 4 ? 50 : spd === 2 ? 150 : 320;
    schedule(() => {
      const execRes = gameEngine.executeTurn();
      if (!execRes.ok) {
        schedule(runStep, spd === 4 ? 60 : 180);
        return;
      }
      deps.persistProgress();
      deps.onAfterTurnExecute?.(execRes, spd, () => {
        if (deps.isGameModeActive() && active && !paused) {
          schedule(runStep, spd === 4 ? 40 : spd === 2 ? 100 : 180);
        }
      });
    }, planPauseMs);
  }

  function start({ newRun }) {
    stopTimers();
    deps.stopPlayback?.(false);
    deps.onBeforeStart?.();

    const gameEngine = deps.gameEngine;
    if (newRun) {
      wasPureNewRun = true;
      gameEngine.reset(diff, { isSpectator: true });
      resolvedDoctrine = deps.pickDoctrine(gameEngine, style);
      const docShort = getDoctrineShort(resolvedDoctrine);
      status = `啟動新局觀戰（${docShort}）`;
    } else {
      if (gameEngine.state.ending) {
        deps.showToast?.('本局已終局，請點擊「開新局觀看 AI 推演」');
        deps.syncGameState();
        return;
      }
      wasPureNewRun = false;
      resolvedDoctrine = gameEngine.state.doctrine || deps.pickDoctrine(gameEngine, style);
      const docShort = getDoctrineShort(resolvedDoctrine);
      status = `AI 接管目前進度（${docShort}）`;
    }

    active = true;
    paused = false;
    deps.sound?.unlock?.();
    deps.sound?.playTelegraph?.();
    deps.syncGameState();
    schedule(runStep, speed === 4 ? 80 : 220);
  }

  function stop({ restoreSave = false, toastMsg = '' } = {}) {
    stopTimers();
    deps.stopPlayback?.(false);
    const wasPure = wasPureNewRun;
    active = false;
    paused = false;
    setupOpen = false;
    announcedEventId = null;
    status = '';
    wasPureNewRun = false;

    const gameEngine = deps.gameEngine;
    if (restoreSave && wasPure) {
      const savedRaw = deps.loadSaveRaw?.();
      if (savedRaw && !savedRaw?.state?.ending) {
        const loadRes = gameEngine.loadSerializedState(savedRaw);
        if (!loadRes.ok) gameEngine.reset('standard');
      } else {
        gameEngine.reset('standard');
      }
    } else if (!restoreSave) {
      gameEngine.setSpectatorMode(false);
      deps.persistProgress();
    }

    if (toastMsg) deps.showToast?.(toastMsg);
    deps.syncGameState();
  }

  function togglePause({ withSound = true } = {}) {
    if (!active) return false;
    paused = !paused;
    stopTimers();
    if (paused) {
      deps.stopPlayback?.(false);
      if (withSound) deps.sound?.playStamp?.();
      deps.syncGameState();
    } else {
      if (withSound) deps.sound?.playStamp?.();
      deps.syncGameState();
      schedule(runStep, 80);
    }
    return paused;
  }

  function pauseSilently() {
    if (!active) return;
    paused = true;
    stopTimers();
    deps.stopPlayback?.(false);
  }

  function cycleSpeed() {
    const order = [1, 2, 4];
    speed = order[(order.indexOf(speed) + 1) % order.length];
    deps.sound?.playStamp?.();
    deps.showToast?.(`總署長觀戰速度：${speed}×${speed === 4 ? '（極速快覽）' : ''}`);
    deps.syncGameState();
    return speed;
  }

  function resetOnModeExit() {
    stopTimers();
    const shouldReloadSession = active && wasPureNewRun;
    active = false;
    paused = false;
    setupOpen = false;
    announcedEventId = null;
    wasPureNewRun = false;
    return shouldReloadSession;
  }

  return {
    get active() { return active; },
    get paused() { return paused; },
    get speed() { return speed; },
    get style() { return style; },
    set style(v) { style = v; },
    get resolvedDoctrine() { return resolvedDoctrine; },
    get diff() { return diff; },
    set diff(v) { diff = v; },
    get setupOpen() { return setupOpen; },
    set setupOpen(v) { setupOpen = Boolean(v); },
    get status() { return status; },
    get wasPureNewRun() { return wasPureNewRun; },
    get announcedEventId() { return announcedEventId; },
    get pendingTimerCount() { return timers.length; },
    stopTimers,
    schedule,
    runStep,
    start,
    stop,
    togglePause,
    pauseSilently,
    cycleSpeed,
    resetOnModeExit
  };
}

/**
 * 沙盤／總署長／戰棋三大模式切換協調器
 */
export function createModeSwitchController(deps) {
  function setActiveMode(nextMode) {
    const target = (nextMode === 'director' || nextMode === 'wargame') ? nextMode : 'historical';
    const prevMode = deps.getActiveMode();
    if (target === prevMode) return;

    if (prevMode === 'historical') {
      deps.onExitHistorical();
    } else if (prevMode === 'director') {
      deps.onExitDirector();
    } else if (prevMode === 'wargame') {
      deps.onExitWargame();
    }

    deps.onBeforeEnterMode(target);
    deps.setActiveModeState(target);

    if (target === 'director') {
      deps.onEnterDirector();
    } else if (target === 'wargame') {
      deps.onEnterWargame();
    } else {
      deps.onEnterHistorical();
    }
  }

  const setGameMode = (enabled) => setActiveMode(enabled ? 'director' : 'historical');
  const setWargameMode = (enabled) => setActiveMode(enabled ? 'wargame' : 'historical');

  deps.btnGameMode?.addEventListener('click', () => setGameMode(deps.getActiveMode() !== 'director'));
  deps.btnWargameMode?.addEventListener('click', () => setWargameMode(deps.getActiveMode() !== 'wargame'));

  return { setActiveMode, setGameMode, setWargameMode };
}

export function formatTourMonth(m) {
  const rounded = Math.round(m);
  if (rounded <= 0) return '第 0 年（戰前）';
  const y = Math.floor((rounded - 1) / 12) + 1;
  const mo = ((rounded - 1) % 12) + 1;
  return `第 ${y} 年 ${String(mo).padStart(2, '0')} 月`;
}

/**
 * 劇院自動運鏡導覽（Story Tour）UI 與場景橋接器
 */
export function createStoryTourBridge(deps) {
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

  function renderUI(snap) {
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
    elTourMonth.textContent = formatTourMonth(deps.getCurrentMonth());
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
            deps.soundEngine.playStamp();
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
      if (ch.mapMode) deps.setMapMode(ch.mapMode);
      if (typeof ch.popDots === 'boolean') {
        deps.scene.setLayers({ popDots: ch.popDots });
        deps.ui.setLayerCheckbox('popDots', ch.popDots);
      }
      if (!ch.keepCamera) {
        deps.scene.flyToTourShot(ch.targetSvg, ch.camOffset, 1350, ch.orbitDriftRad, ch.durationSec);
      }
    },
    onMonthTick: (m) => {
      deps.setMonth(m);
      if (elTourMonth) elTourMonth.textContent = formatTourMonth(m);
    },
    onProgressTick: (frac) => {
      if (elTourFill) elTourFill.style.width = `${Math.round(frac * 100)}%`;
    },
    onStateChange: (snap) => renderUI(snap),
    onComplete: () => {
      deps.showSandboxToast('劇院導覽播放完畢，可自由拖曳視角或按 Esc 退出', 4200);
    }
  });

  function start() {
    if (deps.getActiveMode() !== 'historical' || deps.isRecording()) return;
    deps.prepareHistoricalOverlay();
    tourSavedState = {
      month: deps.getCurrentMonth(),
      mapMode: deps.ui.mapMode,
      popDots: Boolean(deps.scene.layers.popDots),
      camera: deps.scene.getCameraState()
    };
    deps.soundEngine.playTelegraph();
    storyTour.start(0);
  }

  function stop() {
    if (!storyTour.active) return;
    storyTour.stop(true);
    deps.scene.stopTourDrift();
    renderUI(storyTour.getSnapshot());
    if (tourSavedState) {
      deps.setMapMode(tourSavedState.mapMode);
      deps.scene.setLayers({ popDots: tourSavedState.popDots });
      deps.ui.setLayerCheckbox('popDots', tourSavedState.popDots);
      deps.setMonth(tourSavedState.month);
      deps.scene.restoreCameraState(tourSavedState.camera, 620);
      tourSavedState = null;
    }
  }

  btnStoryTour?.addEventListener('click', () => {
    if (storyTour.active) stop();
    else start();
  });
  btnTourPrev?.addEventListener('click', () => storyTour.stepChapter(-1));
  btnTourPause?.addEventListener('click', () => storyTour.togglePause());
  btnTourNext?.addEventListener('click', () => storyTour.stepChapter(1));
  btnTourResumeCam?.addEventListener('click', () => storyTour.resumeCamera());
  btnTourExit?.addEventListener('click', () => stop());

  return { storyTour, start, stop, renderUI };
}

/**
 * 0–72 月戰史縮時錄影匯出（TimelapseRecorder）UI 橋接器
 */
export function createTimelapseBridge(deps) {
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

  function openModal() {
    if (deps.getActiveMode() !== 'historical' || timelapseRecorder.isRecording()) return;
    if (deps.isTourActive()) deps.stopStoryTour();
    elTlError?.classList.add('hidden');
    elTlModal?.classList.remove('hidden');
    deps.soundEngine.playStamp();
  }

  function closeModal() {
    elTlModal?.classList.add('hidden');
  }

  function isModalOpen() {
    return Boolean(elTlModal && !elTlModal.classList.contains('hidden'));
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
        month: deps.getCurrentMonth(),
        camera: deps.scene.getCameraState(),
        popDots: Boolean(deps.scene.layers.popDots)
      };
      deps.prepareForRecording();
      if (opts.usePopDots) {
        deps.scene.setLayers({ popDots: true });
        deps.ui.setLayerCheckbox('popDots', true);
      }
      if (opts.cameraMode === 'overview') {
        deps.scene.setCameraInstant({ x: 540, y: 318 }, { x: 0, y: 66, z: 62 });
      } else if (opts.cameraMode === 'topdown') {
        deps.scene.setCameraInstant({ x: 540, y: 310 }, { x: 0, y: 96, z: 3.5 });
      } else if (opts.cameraMode === 'cinematic') {
        deps.scene.setCameraInstant({ x: 540, y: 318 }, { x: 0, y: 66, z: 62 });
      }
      deps.setMonth(0);
      document.body.classList.add('timelapse-recording');
      elTlStatus?.classList.remove('hidden');
      if (elTlStatusText) elTlStatusText.textContent = '錄製中 0% · 第 0 年（戰前）';
      btnTimelapse?.classList.add('active');
    },
    onSetMonth: (m) => deps.setMonth(m),
    onSetCameraInstant: (targetSvg, offset) => deps.scene.setCameraInstant(targetSvg, offset),
    onProgress: (pct, m) => {
      if (elTlStatusText) elTlStatusText.textContent = `錄製中 ${pct}% · ${formatTourMonth(m)}`;
    },
    onRestore: () => {
      document.body.classList.remove('timelapse-recording');
      elTlStatus?.classList.add('hidden');
      btnTimelapse?.classList.remove('active');
      if (tlSavedState) {
        deps.setMonth(tlSavedState.month);
        deps.scene.setLayers({ popDots: tlSavedState.popDots });
        deps.ui.setLayerCheckbox('popDots', tlSavedState.popDots);
        deps.scene.restoreCameraState(tlSavedState.camera, 480);
        tlSavedState = null;
      }
    },
    onFinished: ({ filename, sizeMb, durationSec }) => {
      deps.showSandboxToast(`縮時影片匯出完成：${filename}（${sizeMb} MB · ${durationSec}s）`, 5200);
    },
    onCancelled: () => {
      deps.showSandboxToast('已取消縮時錄影');
    }
  });

  btnTimelapse?.addEventListener('click', () => {
    if (timelapseRecorder.isRecording()) timelapseRecorder.cancel();
    else openModal();
  });
  btnTlClose?.addEventListener('click', closeModal);
  btnTlCancel?.addEventListener('click', closeModal);
  elTlModal?.addEventListener('click', (e) => {
    if (e.target === elTlModal) closeModal();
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
        deps.showSandboxToast(res.reason, 4500);
      }
      return;
    }
    closeModal();
    deps.soundEngine.playTelegraph();
  });

  return { timelapseRecorder, openModal, closeModal, isModalOpen };
}

/**
 * 動態配樂氛圍切換與全域音訊混音面板控制器
 */
export function createAudioController(deps) {
  const { soundEngine } = deps;

  function resolveBgmMood() {
    const activeMode = deps.getActiveMode();
    if (activeMode === 'wargame') {
      if (deps.wargameEngine?.state?.victory) return 'ending';
      return 'wargame';
    }
    if (activeMode === 'director') {
      const s = deps.gameEngine?.state;
      if (s?.ending) return 'ending';
      if (s?.difficulty === 'inferno' || (s?.magicThreat || 0) >= 65 || (s?.inflation || 0) >= 180) {
        return 'crisis';
      }
      if ((s?.turn || 1) >= 9) return 'tension';
      return 'command';
    }
    const currentMonth = deps.getCurrentMonth();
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

  function syncUI(snap = soundEngine.getSettings()) {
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

  soundEngine.onChange((snap) => syncUI(snap));

  btnAudio?.addEventListener('click', () => {
    soundEngine.unlock();
    const willShow = audioPopover?.classList.contains('hidden');
    audioPopover?.classList.toggle('hidden', !willShow);
    btnAudio.setAttribute('aria-expanded', willShow ? 'true' : 'false');
    syncUI();
  });
  btnAudioClose?.addEventListener('click', () => {
    audioPopover?.classList.add('hidden');
    btnAudio?.setAttribute('aria-expanded', 'false');
    syncUI();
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
    deps.onMuteChanged?.();
  });
  btnAudioTest?.addEventListener('click', () => {
    soundEngine.unlock();
    if (soundEngine.isMuted()) soundEngine.setMuted(false);
    soundEngine.playCapture();
  });

  syncUI();

  return { resolveBgmMood, updateDynamicBgm, syncUI };
}
