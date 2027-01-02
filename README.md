# 《白族戰爭》2.5D 軍事指揮室沙盤

<p align="center">
  <strong>繁體中文</strong> ｜ <a href="./README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="https://linenl092-sys.github.io/six-year-war-3d/">
    <img src="https://img.shields.io/badge/%E2%96%B6_2.5D_%E6%88%B0%E7%95%A5%E6%B2%99%E7%9B%A4-%E5%85%8D%E5%AE%89%E8%A3%9D%E9%BB%9E%E5%8D%B3%E7%9C%8B-f97316?style=for-the-badge" alt="▶ 立即開啟線上 2.5D 沙盤" />
  </a>
  &nbsp;
  <a href="https://linenl092-sys.github.io/six-year-war-3d/novel/">
    <img src="https://img.shields.io/badge/%F0%9F%93%96_%E5%8E%9F%E8%91%97%E4%B8%BB%E7%B7%9A%E5%B0%8F%E8%AA%AA-%E7%AC%AC%E4%B8%80%E3%83%BB%E4%BA%8C%E9%83%A8_46_%E8%90%AC%E5%AD%97-c8a45d?style=for-the-badge" alt="📖 線上閱讀原著小說" />
  </a>
  &nbsp;
  <a href="https://linenl092-sys.github.io/six-year-war-3d/codex/">
    <img src="https://img.shields.io/badge/%F0%9F%93%9A_%E4%B8%96%E7%95%8C%E8%A7%80%E8%A8%AD%E5%AE%9A%E9%9B%86-%E7%A8%AE%E6%97%8F%E3%83%BB%E9%AD%94%E6%B3%95%E3%83%BB%E5%8D%81%E5%85%AD%E5%9C%8B-38bdf8?style=for-the-badge" alt="📚 世界觀設定集與戰史圖鑑" />
  </a>
</p>

- 🗺 **2.5D 戰略沙盤**：https://linenl092-sys.github.io/six-year-war-3d/
- 📖 **原著主線線上閱讀（第一・二部）**：https://linenl092-sys.github.io/six-year-war-3d/novel/
- 📚 **世界觀設定集與戰史圖鑑**：https://linenl092-sys.github.io/six-year-war-3d/codex/

[![點擊立即開啟《白族戰爭》2.5D 戰略沙盤](docs/preview.png)](https://linenl092-sys.github.io/six-year-war-3d/)

<p align="center"><em>▲ 點擊圖片即可直接進入線上互動沙盤（電腦／平板瀏覽器免安裝即開即玩）</em></p>

以 **Three.js + OrbitControls** 打造的 2.5D 互動戰略沙盤，完整沿用 `six-year-war` 的 `1000 × 620` 向量國界與戰史資料。

## 三大模式亮點
- **歷史時間軸沙盤（0～72 個月）**：動態呈現藍線（第 1～2 年）、綠線（第 3～4 年）、黃線（第 5～6 年）戰局推進、8 場主要戰役、19 場次級交鋒與各國情報檔案；支援 **10 章劇院自動運鏡導覽（Story Tour）**與**離線 0–72 月 WebM 縮時錄影匯出**。
- **《總署長的六年》模擬兵棋（`G`）**：扮演總署長統籌四大執政流派、殷東內政、160 席議會表決與 **72 張條件分支事件卡／關鍵人物線**，支援 AI 推演觀戰、15 步規劃撤銷（Undo）、4 槽多槽存檔與檔案館紀錄。
- **《東大陸輕戰棋》（`W`）**：回合制戰棋模式，內含 **8 場由淺入深戰役劇本**（含 **5 回合互動新手教學關**、6 場正史局部戰役與全面大戰役），支援**攻防勝率預估面板**、戰術能力、兵種徵募、指揮官部署、鐵路工程破壞、**悔棋（`Ctrl/Cmd+Z`）**、**4 槽多槽存檔**與 AI 對戰／觀戰回放。

## 多媒體資產、桌面版與 v7.5–v7.6 核心升級
- **多媒體資產管線（`assets/`）**：內建 **5 首動態氛圍循環配樂（BGM）**、**12 組戰術音效（SFX）**（已壓縮為 MP3，音訊總體積約 `1.20 MB`）、**10 張復古戰爭油畫事件／終局插圖**與 **12 / 12 張油畫角色立繪**（含全部 8 位戰棋名將與安西、格雷、哈根上將、貝克等 4 位執政流派領袖），全部採離線相對路徑載入；可由 `npm run build:audio` 重新生成壓縮音訊。
- **Electron 桌面版封裝（`desktop/`）**：提供獨立封裝環境（與網頁版根目錄 `package.json` 隔離，不影響 GitHub Pages 部署速度），支援 `app://` 協議離線執行與本機 `saves/` 存檔雙寫同步；可使用 `npm run desktop` 啟動與 `npm run pack:win` 打包 Windows 版本。
- **v7.5 體驗升級**：補齊 **5 回合互動新手教學**、**戰鬥勝率預估與特殊行動（空降破襲／艦砲砲擊）預覽面板**、**統一 4 槽多槽存檔與復原（Undo）**、**8 場戰棋戰役劇本**與 **72 張總署長條件分支事件**。
- **v7.6 人口點地形避峰重構（`popDots.js`）**：嚴格守恆 **2,278 個戰前人口點**（終局熄滅 **600 點**，對應 6,000 萬死難），對齊作者手繪原稿分布，結合純數學 3D 地形高度／坡度查詢器避開高山雪脊（`h > 1.4` 歸零），並沿 **35 條高精度三階河谷**與低地海岸聚落分布。
- **東大陸輕戰棋擴充與地形貼合**：全面戰役擴展至 **41 節點**（依紫點密度新增 6 座聯軍大後方據點），加入**四代魔法威脅條**、兩姑寺持久戰工兵建築（**反空間抑制塔**／**佔領區合成兵工廠**），並為山地與高原據點／單位／路線加上 **3D 地形貼合與堡壘底座**。
- **全站繁體／簡體即時切換（`繁 / 简`）**：主沙盤（歷史／總署長／戰棋）、設定集與小說閱讀器三站共用離線繁簡轉換與 `localStorage` 記憶、支援無損還原繁體、繁簡雙向互通搜尋，並支援 `?lang=zh-CN` 網址直達。

## 滑鼠與鍵盤操作
- **滑鼠左鍵拖曳**：旋轉沙盤視角（已限制俯仰角，不會穿入底板）
- **滑鼠滾輪**：縮放遠近
- **滑鼠右鍵拖曳**：平移視角（相容觸控板與雙指觸控）
- **懸停／點擊**：懸停顯示即時名稱提示框；點擊國家板塊、城市錨點、攻勢弧線或戰役光柱可於右側滑出情報面板
- **快捷鍵**：`Space` 播放／暫停、`←` / `→` 前後一個月、`1`–`4` 地圖濾鏡模式、`C` 劇院自動運鏡導覽、`V` 匯出 0–72 月縮時影片、`G` 總署長模式、`W` 東大陸戰棋、`M` 測距儀、`R` 重置視角、`T` 正俯視、`H` 模式導覽、`Ctrl/Cmd+Z` 悔棋／規劃撤銷、`ESC` 關閉情報面板

## 圖層與時間軸功能
- **0～72 個月連續時間軸**：附藍／綠／黃三階段色段、戰役刻度點、年份快跳列、播放倍速（`1×` / `2×` / `4×`）、劇院自動運鏡導覽與前端離線 WebM 縮時錄影匯出。
- **圖層開關**：領土板塊與戰線、**高原／山脈雕塑地貌與 2K 沖積平原生態地表肌理**、**正史 35 條三階高精度河川水系與刻蝕河岸 Shader**、**海峽動態 Shader 水波**、戰略鐵路與斷點、攻勢弧線、重點城市（22 座）、戰役光柱（8 場主要會戰）、戰略資源節點、次級交鋒（19 場）、國家標籤、**防重疊前線兵力數字（含距離 LOD 與引線）**、**3D 人口／傷亡柱狀圖**與 **3D 紫點人口（2,278 點，地形避峰與沿河聚落）**。

## 目錄結構與資料來源
- `data/`：唯讀複製自 `../six-year-war/src/data/` 之 **7 個**資料檔（`mapGeo.js`、`timeline.js`、`battles.js`、`nations.js`、`demographics.js`、`magicTech.js`、`worldSettings.js`），原專案零改動。
- `vendor/`：本地 `three.module.js`、`three.core.js`、`OrbitControls.js` 與授權檔。
- `src/`：座標幾何、戰局狀態引擎、Three.js 場景、HUD、輸入與模式控制器、遊戲／戰棋引擎與樣式原始碼。
- `assets/`：離線多媒體資產（`audio/bgm/`、`audio/sfx/`、`illustrations/`、`portraits/`）。
- `desktop/`：Electron 桌面版封裝原始碼與獨立 `package.json`（不影響網頁部署相依套件）。
- `tests/`：基於 Node 內建 `node:test` 的核心回歸測試（時間軸、人口點守恆、總署長引擎、戰棋引擎與多槽存檔）。
- `scripts/`：`fetch-vendor.mjs`、`sync-data.mjs`、`sync-novel.mjs`、`sync-codex.mjs`、`generate-audio.mjs`、`build.mjs`、`build-novel.mjs` 與 `build-codex.mjs` 打包與生成腳本。
- `novel/`：主線第一、二部精修原稿（唯讀同步）與獨立 `/novel/` 線上閱讀器原始碼。
- `codex/`：獨立 `/codex/` 世界觀設定集與戰史圖鑑原始碼（直接彙整 `data/` 之種族、魔法、十六國、戰役、年表與人口經濟資料）。
- `docs/`：預覽截圖 `preview.png`（用於 README 與社群分享預覽卡）。

## 本地離線開啟、測試與開發建置
如需在無網路環境下本機執行，建置後直接雙擊根目錄的 `index.html` 即可於瀏覽器離線開啟（**不需啟動本機伺服器、不依賴外部 CDN**；若需瀏覽多媒體音訊與插圖，建議使用本地伺服器或 Electron 桌面版）。

```bash
npm install            # 安裝開發相依套件
npm test               # 執行 Node 內建自動化回歸測試（CI 部署前自動卡關）
npm run fetch-vendor   # 由 node_modules 更新 vendor/
npm run sync-novel     # 從 ../六年戰爭 唯讀同步主線第一・二部定稿
npm run sync-codex     # 從 ../six-year-war 唯讀同步 worldSettings.js 與 magicTech.js
npm run build:audio    # 重新生成 assets/audio/ 動態 BGM 與 SFX MP3
npm run build          # 產出離線 index.html、dist/ 沙盤、dist/novel/ 與 dist/codex/
npm run desktop:install # 安裝 desktop/ 內 Electron 相依套件
npm run desktop        # 啟動 Electron 桌面版
npm run pack:win       # 建置三站並打包 Windows 桌面安裝／執行檔
```

## 授權聲明（Dual License）
本專案採用**雙軌授權**，詳見 [LICENSE](LICENSE)：
- **專案原始碼**（`src/`、`scripts/`、`desktop/`、`tests/`）：採用 **MIT License** 授權。
- **原創世界觀內容與多媒體資產**（`novel/`、`codex/`、`data/`、`assets/`、`docs/`）：**All Rights Reserved（保留所有權利）**，未經作者書面授權不得重製、改作、散布或作為商業用途。
- **第三方函式庫**（`vendor/`）：依循各自原始開源授權條款。
