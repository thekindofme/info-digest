const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('digestDesktop', {
  status: () => ipcRenderer.invoke('digest:status'),
  days: () => ipcRenderer.invoke('digest:days'),
  refresh: () => ipcRenderer.invoke('digest:refresh'),
  exportToday: () => ipcRenderer.invoke('digest:export'),
  openExternal: (url) => ipcRenderer.invoke('digest:open-external', url),
  setTheme: (theme) => ipcRenderer.invoke('digest:set-theme', theme),
  userState: () => ipcRenderer.invoke('digest:user-state'),
  toggleFavorite: (id) => ipcRenderer.invoke('digest:toggle-favorite', id),
  onStatus: (fn) => ipcRenderer.on('digest:status-changed', (_e, value) => fn(value)),
  onCommand: (fn) => ipcRenderer.on('shell:command', (_e, value) => fn(value)),
});
