# 《白族戰爭》2.5D 軍事指揮室沙盤

<p align="center">
  <a href="https://linenl092-sys.github.io/six-year-war-3d/">
    <img src="https://img.shields.io/badge/%E2%96%B6_%E7%AB%8B%E5%8D%B3%E9%96%8B%E5%95%9F%E7%B7%9A%E4%B8%8A_2.5D_%E6%B2%99%E7%9B%A4-%E5%85%8D%E5%AE%89%E8%A3%9D%E3%83%BB%E9%BB%9E%E5%8D%B3%E7%9C%8B-f97316?style=for-the-badge" alt="▶ 立即開啟線上 2.5D 沙盤 — 免安裝・點即看" />
  </a>
  &nbsp;
  <a href="https://linenl092-sys.github.io/six-year-war-3d/novel/">
    <img src="https://img.shields.io/badge/%F0%9F%93%96_%E7%B7%9A%E4%B8%8A%E9%96%B1%E8%AE%80%E5%8E%9F%E8%91%97%E5%B0%8F%E8%AA%AA-%E7%AC%AC%E4%B8%80%E3%83%BB%E4%BA%8C%E9%83%A8_46_%E8%90%AC%E5%AD%97-c8a45d?style=for-the-badge" alt="📖 線上閱讀原著小說 — 第一・二部 46 萬字" />
  </a>
</p>

- 👉 **線上開啟沙盤**：https://linenl092-sys.github.io/six-year-war-3d/
- 📖 **線上閱讀原著主線（第一・二部）**：https://linenl092-sys.github.io/six-year-war-3d/novel/

[![點擊立即開啟《白族戰爭》2.5D 戰略沙盤](docs/preview.png)](https://linenl092-sys.github.io/six-year-war-3d/)

<p align="center"><em>▲ 點擊圖片即可直接進入線上互動沙盤（電腦／平板瀏覽器免安裝即開即玩）</em></p>

以 **Three.js + OrbitControls** 打造的 2.5D 互動戰略沙盤，完整沿用 `six-year-war` 的 `1000 × 620` 向量國界與戰史資料。

## 三大模式亮點
- **歷史時間軸沙盤（0～72 個月）**：動態呈現藍線（第 1～2 年）、綠線（第 3～4 年）、黃線（第 5～6 年）戰局推進、8 場主要戰役、19 場次級交鋒與各國情報檔案。
- **《總署長的六年》模擬兵棋（`G`）**：扮演總署長統籌國策路線、內政與議會表決，並支援 AI 推演觀戰與檔案館紀錄。
- **《東大陸輕戰棋》（`W`）**：回合制戰棋模式，支援戰術能力、兵種徵募、指揮官部署、鐵路工程破壞與 AI 對戰／觀戰回放。

## 滑鼠與鍵盤操作
- **滑鼠左鍵拖曳**：旋轉沙盤視角（已限制俯仰角，不會穿入底板）
- **滑鼠滾輪**：縮放遠近
- **滑鼠右鍵拖曳**：平移視角（相容觸控板與雙指觸控）
- **懸停／點擊**：懸停顯示即時名稱提示框；點擊國家板塊、城市錨點、攻勢弧線或戰役光柱可於右側滑出情報面板
- **快捷鍵**：`Space` 播放／暫停、`←` / `→` 前後一個月、`1`–`4` 地圖濾鏡模式、`G` 總署長模式、`W` 東大陸戰棋、`M` 測距儀、`R` 重置視角、`T` 正俯視、`ESC` 關閉情報面板

## 圖層與時間軸功能
- **0～72 個月連續時間軸**：附藍／綠／黃三階段色段、戰役刻度點、年份快跳列與播放倍速（`1×` / `2×` / `4×`）。
- **圖層開關**：領土板塊與戰線、戰略鐵路與斷點、攻勢弧線、重點城市（22 座）、戰役光柱（8 場主要會戰）、戰略資源節點、次級交鋒（19 場）、國家標籤、前線兵力數字、**3D 人口／傷亡柱狀圖**與 **3D 紫點人口**。

## 目錄結構與資料來源
- `data/`：唯讀複製自 `../six-year-war/src/data/` 之 5 個資料檔（`mapGeo.js`、`timeline.js`、`battles.js`、`nations.js`、`demographics.js`），原專案零改動。
- `vendor/`：本地 `three.module.js`、`three.core.js`、`OrbitControls.js` 與授權檔。
- `src/`：座標幾何、戰局狀態引擎、Three.js 場景、HUD 與樣式原始碼。
- `scripts/`：`fetch-vendor.mjs`、`sync-data.mjs`、`sync-novel.mjs`、`build.mjs` 與 `build-novel.mjs` 打包腳本。
- `novel/`：主線第一、二部精修原稿（唯讀同步）與獨立 `/novel/` 線上閱讀器原始碼。
- `docs/`：預覽截圖 `preview.png`（用於 README 與社群分享預覽卡）。

## 本地離線開啟與開發建置
如需在無網路環境下本機執行，建置後直接雙擊根目錄的 `index.html` 即可於瀏覽器離線開啟（**不需啟動本機伺服器、不依賴外部 CDN**）。

```bash
npm install            # 安裝開發相依套件
npm run fetch-vendor   # 由 node_modules 更新 vendor/
npm run sync-novel     # 從 ../六年戰爭 唯讀同步主線第一・二部定稿
npm run build          # 產出離線 index.html、dist/ 沙盤與 dist/novel/ 閱讀器
```
