const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('calligraDesktop', Object.freeze({
  platform: process.platform,
  saveProject: (content, suggestedName) => ipcRenderer.invoke('project:save', content, suggestedName),
  openProject: () => ipcRenderer.invoke('project:open'),
  exportPng: (dataUrl, suggestedName) => ipcRenderer.invoke('artwork:export-png', dataUrl, suggestedName),
}));