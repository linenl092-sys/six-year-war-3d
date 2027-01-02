# 音訊資產目錄（`assets/audio/`）

此目錄存放由 `node scripts/generate-audio.mjs` 離線合成並壓縮的動態配樂與分層音效（MP3，零外部授權風險；BGM 為 22050Hz 單聲道 80 kbps、SFX 為 96 kbps）。

若未來要替換為 **Suno AI 配樂、真實樂團授權曲目或錄音室音效**，只需將新檔案以**相同檔名覆蓋**（若改用 `.ogg`／`.wav`，請同步更新 `src/soundEngine.js` 內 `BGM_TRACKS` 或 `SFX_FILES` 的副檔名），再執行 `node scripts/build.mjs` 即可自動複製到 `dist/assets/audio/` 與 Electron 桌面版。

## 配樂（`bgm/`）
- `bgm_command.mp3` — 指揮室前夕（D 小調）
- `bgm_tension.mp3` — 藍線推進（C 小調）
- `bgm_crisis.mp3` — 綠／黃線危機（F 小調）
- `bgm_wargame.mp3` — 東大陸戰棋（G 小調）
- `bgm_ending.mp3` — 戰史終局（D 小調轉大調）

## 音效（`sfx/`）
- `telegraph.mp3`, `stamp.mp3`, `artillery.mp3`, `blast.mp3`, `train.mp3`, `alarm.mp3`, `vote_pass.mp3`, `vote_fail.mp3`, `march.mp3`, `airborne.mp3`, `naval_salvo.mp3`, `capture.mp3`
