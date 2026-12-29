# 《白族戰爭》2.5D 戰略沙盤 — Electron 桌面版

此目錄獨立於網頁版 `package.json`，確保 GitHub Pages CI（`npm ci && npm run build`）保持數秒內完成、完全不受 Electron 套件體積影響。

## 本機執行步驟
1. 先建置多資源網頁產物（含 `dist/assets/`）：
   ```powershell
   npm run build
   ```
2. 安裝桌面版相依套件（僅需一次）：
   ```powershell
   npm run desktop:install
   ```
3. 啟動桌面視窗（支援 `F11` 全螢幕、零 CORS `app://` 音訊與立繪載入、本地存檔目錄）：
   ```powershell
   npm run desktop
   ```

## 打包 Windows `.exe`（安裝版 NSIS + 綠色免安裝 Portable）
```powershell
npm run pack:win
```
產出位於 `desktop/release/`，內含完整的 3D 沙盤、動態配樂、分層音效、角色油畫立繪與事件插畫，可直接離線發行或作為 Steam Depot 封裝。
