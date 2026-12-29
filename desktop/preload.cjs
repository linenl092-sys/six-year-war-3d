// Electron Preload Bridge（嚴格啟用 contextIsolation）
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('sixYearWarDesktop', {
  isDesktop: true,
  platform: process.platform,
  toggleFullscreen: () => ipcRenderer.invoke('desktop:toggleFullscreen'),
  listSaves: () => ipcRenderer.invoke('desktop:listSaves'),
  readSave: (slot) => ipcRenderer.invoke('desktop:readSave', slot),
  writeSave: (slot, data) => ipcRenderer.invoke('desktop:writeSave', slot, data),
  deleteSave: (slot) => ipcRenderer.invoke('desktop:deleteSave', slot)
});
