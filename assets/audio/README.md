# 音訊資產目錄（`assets/audio/`）

此目錄存放由 `node scripts/generate-audio.mjs` 離線合成的初始商業化動態配樂與分層音效（PCM WAV，零外部授權風險）。

若未來要替換為 **Suno AI 配樂、真實樂團授權曲目或錄音室音效**，只需將新檔案以**相同檔名覆蓋**（若改用 `.mp3`／`.ogg`，請同步更新 `src/soundEngine.js` 內 `BGM_TRACKS` 或 `SFX_FILES` 的副檔名），再執行 `node scripts/build.mjs` 即可自動複製到 `dist/assets/audio/` 與 Electron 桌面版。

## 配樂（`bgm/`）
- `bgm_command.wav` — 指揮室前夕（D 小調）
- `bgm_tension.wav` — 藍線推進（C 小調）
- `bgm_crisis.wav` — 綠／黃線危機（F 小調）
- `bgm_wargame.wav` — 東大陸戰棋（G 小調）
- `bgm_ending.wav` — 戰史終局（D 小調轉大調）

## 音效（`sfx/`）
- `telegraph.wav`, `stamp.wav`, `artillery.wav`, `blast.wav`, `train.wav`, `alarm.wav`, `vote_pass.wav`, `vote_fail.wav`, `march.wav`, `airborne.wav`, `naval_salvo.wav`, `capture.wav`
