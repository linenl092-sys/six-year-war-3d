# 更新日誌（Changelog）

本文件記錄 `six-year-war-3d`（《白族戰爭／六年戰爭》2.5D 軍事指揮室沙盤）各版本主要變更。

## [1.3.0] - 2027-01-02

### 新增（Added）
- **東大陸輕戰棋 41 節點擴充、四代魔法威脅條與持久戰工兵建築（`f15c2b3`）**：依手繪人口紫點密度新增 6 座聯軍大後方據點（35 → 41 節點、102 條連線），加入四代魔法威脅進度條與兩姑寺專屬持久戰建築（反空間抑制塔／佔領區合成兵工廠），經 5 輪 50 局 AI 觀戰校準並支援 `WARGAME_SAVE_VERSION = 55` 舊存檔自動補齊。
- **全站「繁體／簡體中文」即時切換與 GitHub 雙語入口（`f4c273c`, `733399b`）**：導入輕量離線 `opencc-js`（`tw -> cn`＋專有名詞／軍事用語校正），主沙盤（歷史／總署長／戰棋）、設定集與小說閱讀器三站共用 `localStorage` 記憶與 `?lang=zh-CN` 直達、支援 `WeakMap` 無損還原繁體與繁簡雙向互通搜尋，並新增 `README.zh-CN.md` 鏡像入口。
- **美術資產全齊補完與資產完整性測試**：
  - 補齊最後 2 張復古戰爭油畫角色立繪：貝克（`doc_chamber.jpg`）與帝國近衛艦隊總長（`cmd_admiral.jpg`），全站角色立繪達成 **12 / 12**。
  - 新增 4 張關鍵事件油畫插圖：`ev_nitrogen_factory.jpg`（特一號固氮總廠）、`ev_naval_bay.jpg`（帝都灣與北洋雷區海戰）、`ev_winter_siege.jpg`（冬線圍城壕溝）與 `ev_street_unrest.jpg`（後方街頭與廣場火炬），總計 **10 張**油畫插圖並優化 72 張事件卡路由（每張事件插圖 ≥ 6 筆命中）。
  - 新增 `tests/assets.test.mjs` 驗證所有立繪、插圖與 MP3 音訊實體檔案完整且無殘留 `.wav`，全專案自動化回歸測試增至 **30 項**。

### 優化與修復（Changed / Fixed）
- **音訊資產 MP3 壓縮瘦身**：`scripts/generate-audio.mjs` 導入純 JS `@breezystack/lamejs`（`devDependency`），將 5 首動態 BGM 轉為 80 kbps MP3、12 組 SFX 轉為 96 kbps MP3 並清除 17 個舊 `.wav`；音訊總體積由 **`5.14 MB` 降至 `1.20 MB`（-76.7%）**，`dist/assets/` 總體積由 **`5.95 MB` 降至 `2.46 MB`（-58.7%）**。
- **戰棋 3D 山地／高原據點地形貼合（`77e5679`）**：新增 9 點足跡高程採樣、自動延伸堡壘底座與 14 段貼地 `CatmullRomCurve3` 路線，解決山地與高原據點／單位／路線遭地形遮擋問題。
- **總署長與戰棋響應式排版精修（`733399b`, `2b937bc`）**：移除舊版寫死的 `right: 368px`，改以 `ResizeObserver` 動態同步 `--mode-controls-right` 確保 `1280px`–`1440px` 頂欄與右上角控制列零重疊，並還原總署長底部 `.gm-dock` 單排 6 欄緊湊高度。
- **重拍新版 `1280×640` 分享預覽圖**：更新 `docs/preview.png` 呈現 2,278 紫點地形避峰分布、35 條高精度河谷水系與新版工具列。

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
