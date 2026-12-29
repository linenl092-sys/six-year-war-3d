// 全域鍵盤快捷鍵綁定模組（自 main.js 抽出，零行為變更）

export function bindGlobalShortcuts(deps) {
  const onKeyDown = (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      if (e.code === 'Escape') {
        e.target.blur();
        deps.closeDrawerAndClearSelection();
      }
      return;
    }

    if (e.key === 'g' || e.key === 'G') {
      deps.toggleGameMode();
      return;
    }

    if (e.key === 'w' || e.key === 'W') {
      deps.toggleWargameMode();
      return;
    }

    if ((e.key === 'h' || e.key === 'H') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      deps.toggleGuideForActiveMode();
      return;
    }

    if (deps.isWargameMode()) {
      deps.handleWargameKeyDown(e);
      return;
    }

    if (deps.isGameMode()) {
      deps.handleDirectorKeyDown(e);
      return;
    }

    deps.handleHistoricalKeyDown(e);
  };

  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
