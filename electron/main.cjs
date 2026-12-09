const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1050,
    minHeight: 700,
    backgroundColor: '#111416',
    title: 'CalligraCraft Studio',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (isDev) {
    window.loadURL(process.env.VITE_DEV_SERVER_URL);
    window.webContents.openDevTools({ mode: 'detach' });
  } else {
    window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

ipcMain.handle('project:save', async (_event, content, suggestedName) => {
  if (typeof content !== 'string' || content.length > 100 * 1024 * 1024) {
    throw new Error('Project data is invalid or too large.');
  }
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: 'Save CalligraCraft project',
    defaultPath: suggestedName || 'Untitled.calligra.json',
    filters: [{ name: 'CalligraCraft Project', extensions: ['json'] }],
  });
  if (canceled || !filePath) return { canceled: true };
  await fs.writeFile(filePath, content, 'utf8');
  return { canceled: false, filePath };
});

ipcMain.handle('project:open', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: 'Open CalligraCraft project',
    properties: ['openFile'],
    filters: [{ name: 'CalligraCraft Project', extensions: ['json'] }],
  });
  if (canceled || !filePaths[0]) return { canceled: true };
  const content = await fs.readFile(filePaths[0], 'utf8');
  if (content.length > 100 * 1024 * 1024) throw new Error('Project file is too large.');
  return { canceled: false, content, fileName: path.basename(filePaths[0]) };
});

ipcMain.handle('artwork:export-png', async (_event, dataUrl, suggestedName) => {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) {
    throw new Error('PNG data is invalid.');
  }
  const base64 = dataUrl.slice('data:image/png;base64,'.length);
  const buffer = Buffer.from(base64, 'base64');
  if (!buffer.length || buffer.length > 100 * 1024 * 1024) throw new Error('PNG export is empty or too large.');
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: 'Export transparent PNG',
    defaultPath: suggestedName || 'CalligraCraft.png',
    filters: [{ name: 'PNG Image', extensions: ['png'] }],
  });
  if (canceled || !filePath) return { canceled: true };
  await fs.writeFile(filePath, buffer);
  return { canceled: false, filePath };
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});