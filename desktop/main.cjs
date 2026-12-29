// 《白族戰爭》2.5D 軍事指揮室沙盤 — Electron 桌面版主程序
const { app, BrowserWindow, ipcMain, protocol, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg'
};

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
]);

function resolveDistRoot() {
  const bundled = path.join(__dirname, 'app-dist');
  if (fs.existsSync(path.join(bundled, 'index.html'))) return bundled;
  return path.resolve(__dirname, '..', 'dist');
}

function getSavesDir() {
  const dir = path.join(app.getPath('userData'), 'saves');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function safeSlotPath(slot) {
  const clean = String(slot || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!clean) throw new Error('無效的存檔槽位名稱');
  return path.join(getSavesDir(), `${clean}.json`);
}

let mainWin = null;

function createWindow() {
  mainWin = new BrowserWindow({
    width: 1440,
    height: 860,
    minWidth: 1024,
    minHeight: 620,
    backgroundColor: '#060a12',
    autoHideMenuBar: true,
    title: '《白族戰爭》2.5D 軍事指揮室沙盤',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  Menu.setApplicationMenu(null);
  mainWin.loadURL('app://local/index.html');

  mainWin.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      mainWin.setFullScreen(!mainWin.isFullScreen());
      event.preventDefault();
    }
  });

  mainWin.on('closed', () => {
    mainWin = null;
  });
}

app.whenReady().then(() => {
  const distRoot = resolveDistRoot();

  protocol.handle('app', (request) => {
    try {
      const url = new URL(request.url);
      let rel = decodeURIComponent(url.pathname || '/');
      if (rel === '/' || rel === '') rel = '/index.html';
      let target = path.normalize(path.join(distRoot, rel));
      if (!target.startsWith(distRoot)) {
        return new Response('Forbidden', { status: 403 });
      }
      if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
        target = path.join(target, 'index.html');
      }
      if (!fs.existsSync(target)) {
        return new Response('Not found', { status: 404 });
      }
      const ext = path.extname(target).toLowerCase();
      const body = fs.readFileSync(target);
      return new Response(body, {
        status: 200,
        headers: {
          'Content-Type': MIME_MAP[ext] || 'application/octet-stream',
          'Accept-Ranges': 'bytes'
        }
      });
    } catch (err) {
      return new Response(String(err?.message || err), { status: 500 });
    }
  });

  ipcMain.handle('desktop:toggleFullscreen', () => {
    if (!mainWin) return false;
    const next = !mainWin.isFullScreen();
    mainWin.setFullScreen(next);
    return next;
  });

  ipcMain.handle('desktop:listSaves', () => {
    const dir = getSavesDir();
    return fs.readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => {
        const fp = path.join(dir, f);
        const st = fs.statSync(fp);
        return { slot: f.replace(/\.json$/, ''), size: st.size, mtimeMs: st.mtimeMs };
      });
  });

  ipcMain.handle('desktop:readSave', (_e, slot) => {
    const fp = safeSlotPath(slot);
    if (!fs.existsSync(fp)) return null;
    return JSON.parse(fs.readFileSync(fp, 'utf8'));
  });

  ipcMain.handle('desktop:writeSave', (_e, slot, data) => {
    const fp = safeSlotPath(slot);
    fs.writeFileSync(fp, JSON.stringify(data), 'utf8');
    return true;
  });

  ipcMain.handle('desktop:deleteSave', (_e, slot) => {
    const fp = safeSlotPath(slot);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
    return true;
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
