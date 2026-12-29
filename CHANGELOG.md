# 更新日誌（Changelog）

本文件記錄 `six-year-war-3d`（《白族戰爭／六年戰爭》2.5D 軍事指揮室沙盤）各版本主要變更。

## [1.2.0] - 2026-12-29

### 新增（Added）
- **自動化回歸測試與 CI 部署關卡**：使用 Node 內建 `node:test` 與 `node:assert/strict` 新增 `tests/`（涵蓋 `state`、`popDots`、`gameEngine`、`wargameEngine`、`saveManager`），並於 `.github/workflows/deploy-pages.yml` 的建置步驟前加入 `npm test` 關卡。
- **v7.6 地形避峰與河谷聚落人口點（`5ce29fd`）**：`src/popDots.js` 對齊作者手繪人口分布原稿，結合 `createTerrainHeightSampler` 實現零雪峰（`h > 1.4` 歸零）、避陡坡與沿 35 條河谷聚落分布，嚴格維持戰前 `2,278` 點、終局熄滅 `600` 點守恆。
- **v7.5 前 15 分鐘體驗、8 場戰役與 72 個分支事件（`cf542db`）**：
  - 新增 5 回合互動式新手教學關（`tut_whitewater`）。
  - 新增戰棋攻防勝率預估與特殊行動（空降破襲／艦砲砲擊）預覽面板。
  - 新增統一 4 槽多槽存檔管理器（`src/saveManager.js`）與悔棋／總署規劃撤銷（Undo）。
  - 擴充《東大陸輕戰棋》為 8 場由淺入深戰役劇本。
  - 擴充《總署長的六年》至 72 張條件分支事件卡與關鍵人物線（新增 `src/directorEventsExtra.js`）。
- **v7.0 多媒體資產管線與 Electron 桌面版（`48c62d3`）**：
  - 新增 5 首循環配樂 BGM、12 組戰術 SFX（`scripts/generate-audio.mjs`）、6 張復古戰爭油畫插圖、組合式 3D 單位模型（`src/unitModels.js`）與 `src/assetsManifest.js`。
  - 新增獨立封裝之 Electron 桌面版目錄（`desktop/`），支援本機 `saves/` 存檔雙寫同步。
- **油畫角色立繪補齊至 10 / 12（`5f4f21e`）**：新增格雷（`doc_youth.jpg`）與哈根上將（`doc_military.jpg`）復古戰爭油畫立繪。
- **v6.5 高精度三階水系與 2K 沖積平原肌理（`89269dc`, `4cbdb34`, `dc8dd0f`）**：升級 35 條三階曲流河川、刻蝕河岸 Shader、2K 沖積平原／高原地貌紋理，並精雕風息天塹與魔山礦脈地形。
- **雙軌版權聲明與文件同步**：新增雙軌 `LICENSE`（程式碼 MIT、世界觀與文本／資產 All Rights Reserved），全面同步 `README.md`（修正 `data/` 檔案數為 7 個並補齊新功能與指令）。

### 修復（Fixed）
- **總署長模式 AI 觀戰暫停／恢復卡死修復（`f346534`）**：於 `stopDirectorSpecTimers()` 中重置 `directorSpecAnnouncedEventId` 並確保待處理公文分支絕不穿透至 `executeTurn()`，同步補上議會表決視窗的領袖立繪標頭。
- **右鍵平移失效與 HUD 隱形死區修復（`d89084e`）**：修正 `#hud-controls` 指標穿透與 `OrbitControls` 右鍵／失焦保護邏輯。

### 重構（Changed / Refactored）
- **漸進式模組拆分**：自 `src/main.js` 抽出全域快捷鍵綁定（`src/inputBindings.js`）與模式／觀戰／導覽／錄影／音訊控制器（`src/modeController.js`）；自 `src/scene.js` 抽出材質色票（`src/sceneMaterials.js`）、標記建構（`src/sceneMarkers.js`）與鏡頭運鏡控制器（`src/sceneCamera.js`）。

## [1.1.0] - 基準版本

- 具備 2.5D 軍事指揮室沙盤（0–72 月時間軸、防重疊兵力標籤、高原山脈雕塑地貌、海峽動態水波 Shader、劇院自動運鏡導覽、0–72 月縮時錄影匯出與行動端佈局優化）。
- 整合獨立 `/novel/` 原著小說線上閱讀器（46 萬字）與 `/codex/` 世界觀設定集與戰史圖鑑。
- 完成 Cloudflare Workers 與 GitHub Pages 零外部 CDN 離線單檔自動部署流程。
