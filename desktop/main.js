import { app, BrowserWindow, ipcMain, shell, nativeImage, Tray, Menu } from 'electron';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { existsSync, cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { Store } from '../web/src/store.js';
import { buildSite, buildDesigns } from '../web/src/build.js';
import { loadRegistry } from '../web/src/registry.js';
import { runDigest, upgradeGeneratedTakeaways } from './digest-runner.js';
import { exportDailyPlaylist } from './media-export.js';
import { loadUserState, toggleFavorite } from './user-state.js';
import { ensureDailyLaunchAgent } from './daily-launch-agent.js';

const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const webRoot = join(appRoot, 'web');
let contentRoot = webRoot;
let win, tray, server, origin, busy = false, lastResult = null, refreshPromise = null, lastError = null, quitting = false;

app.whenReady().then(async () => {
  contentRoot = prepareContentRoot();
  if (app.isPackaged) {
    try { ensureDailyLaunchAgent({ executablePath: process.execPath, homeDir: homedir() }); }
    catch (error) { console.error(`Daily refresh setup failed: ${error.message}`); }
  }
  if (process.argv.includes('--background-refresh')) {
    try {
      console.log(`Info Digest background refresh started at ${new Date().toISOString()}`);
      const result = await runDigest(contentRoot, { log: console.log });
      if (result.semanticRetriesRemaining > 0) {
        throw new Error(`refresh incomplete: ${result.semanticRetriesRemaining} item(s) are queued for semantic summary retry`);
      }
      console.log(`Info Digest background refresh completed: ${JSON.stringify(result)}`);
    } catch (error) {
      process.exitCode = 1;
      console.error(`Info Digest background refresh failed: ${error.stack ?? error.message}`);
    } finally { app.quit(); }
    return;
  }
  await ensureSite();
  origin = await serve(join(contentRoot, 'site'));
  createWindow();
  createTray();
  createAppMenu();
  scheduleDaily();
  if (process.argv.includes('--e2e')) runE2E();
});
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => win ? win.show() : createWindow());

function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 820, minWidth: 820, minHeight: 600, titleBarStyle: 'hiddenInset',
    backgroundColor: '#131215',
    webPreferences: { preload: join(appRoot, 'desktop', 'preload.cjs'), contextIsolation: true, sandbox: true },
  });
  win.loadFile(join(appRoot, 'desktop', 'shell.html'), { query: { origin } });
  win.on('close', (event) => { if (!quitting) { event.preventDefault(); win.hide(); } });
}

function createTray() {
  const icon = nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAQAAAC1+jfqAAAAO0lEQVR42mNgGAVDEv7//8/AwMDA8J+BgYGB4T8DA8N/BgaG/wwMDP8ZGBj+MzAw/GdgYPjPwMDwn4GB4T8DAwMAEaYJ9ewdxgAAAABJRU5ErkJggg==');
  tray = new Tray(icon.resize({ width: 16, height: 16 }));
  tray.setToolTip('Info Digest');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Info Digest', click: () => win.show() },
    { label: 'Refresh now', click: () => refresh() },
    { type: 'separator' },
    { label: 'Quit', click: () => { quitting = true; app.quit(); } },
  ]));
  tray.on('click', () => win.show());
}

async function ensureSite() {
  const registry = loadRegistry(join(contentRoot, 'data', 'sources.yaml'));
  const store = new Store(join(contentRoot, 'data'));
  upgradeGeneratedTakeaways(store);
  buildSite(registry, store, join(contentRoot, 'site'));
  await buildDesigns(registry, store, join(contentRoot, 'site'));
}

async function refresh() {
  if (refreshPromise) return refreshPromise;
  busy = true; lastError = null; emit();
  refreshPromise = runDigest(contentRoot)
    .then((result) => { lastResult = result; win?.webContents.send('digest:reload'); return result; })
    .catch((error) => { lastError = error.message; throw error; })
    .finally(() => { busy = false; refreshPromise = null; emit(); });
  return refreshPromise;
}
function emit() { win?.webContents.send('digest:status-changed', { busy, lastResult, lastError }); }
function scheduleDaily() {
  if (app.isPackaged) return; // launchd owns the packaged app's daily schedule.
  setInterval(refresh, 24 * 60 * 60 * 1000).unref();
  const state = new Store(join(contentRoot, 'data')).loadState();
  if (!state.lastRun || Date.now() - new Date(state.lastRun).getTime() > 20 * 60 * 60 * 1000) refresh();
}

ipcMain.handle('digest:status', () => ({ busy, lastResult, lastError, origin }));
ipcMain.handle('digest:user-state', () => loadUserState(join(app.getPath('userData'), 'user-state.json')));
ipcMain.handle('digest:toggle-favorite', (_e, id) => toggleFavorite(join(app.getPath('userData'), 'user-state.json'), String(id)));
ipcMain.handle('digest:days', () => getDays());
ipcMain.handle('digest:refresh', refresh);
ipcMain.handle('digest:open-external', (_e, url) => /^https?:\/\//.test(url) && shell.openExternal(url));
ipcMain.handle('digest:set-theme', (_e, theme) => win?.webContents.executeJavaScript(`document.querySelector('#digest').contentWindow.postMessage({type:'digest-theme',theme:${JSON.stringify(theme)}}, '*')`));
ipcMain.handle('digest:export', async () => {
  const store = new Store(join(contentRoot, 'data'));
  const summarized = store.allItems().filter((i) => i.status === 'summarized');
  const date = summarized.map((i) => i.digestDate).sort().at(-1);
  const items = summarized.filter((i) => i.digestDate === date);
  busy = true; emit();
  try { lastResult = await exportDailyPlaylist({ items, date, musicDir: join(homedir(), 'Music'), onProgress: (p) => win?.webContents.send('digest:export-progress', p) }); return lastResult; }
  finally { busy = false; emit(); }
});

function serve(base) {
  const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mp3': 'audio/mpeg', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
  return new Promise((resolve) => {
    server = createServer(async (req, res) => {
      try {
        const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        let path = normalize(join(base, urlPath));
        if (!path.startsWith(base)) throw new Error('bad path');
        const info = await stat(path).catch(() => null);
        if (info?.isDirectory()) path = join(path, 'index.html');
        const body = await readFile(path);
        res.writeHead(200, { 'content-type': mime[extname(path)] || 'application/octet-stream' }); res.end(body);
      } catch { res.writeHead(404); res.end('Not found'); }
    }).listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`));
  });
}

function prepareContentRoot() {
  if (!app.isPackaged) return webRoot;
  const target = join(app.getPath('userData'), 'content');
  const dataTarget = join(target, 'data');
  if (!existsSync(join(dataTarget, 'sources.yaml'))) {
    mkdirSync(target, { recursive: true });
    cpSync(join(process.resourcesPath, 'seed-data'), dataTarget, { recursive: true });
  }
  return target;
}

function getDays() {
  const store = new Store(join(contentRoot, 'data'));
  const items = store.allItems().filter((item) => item.status === 'summarized');
  const briefs = new Map(store.allBriefs().map((brief) => [brief.date, brief.text]));
  const topics = new Map();
  try {
    const registry = JSON.parse(readFileSync(join(contentRoot, 'data', 'topics.json'), 'utf8'));
    for (const topic of registry.topics ?? []) topics.set(topic.id, topic.label);
  } catch { /* labels fall back to ids */ }
  const groups = new Map();
  for (const item of items) {
    if (!groups.has(item.digestDate)) groups.set(item.digestDate, []);
    groups.get(item.digestDate).push(item);
  }
  return [...groups.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([date, dayItems], index) => {
    const counts = new Map();
    for (const item of dayItems) for (const topic of item.topics ?? []) counts.set(topic, (counts.get(topic) ?? 0) + 1);
    const topTopics = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id]) => topics.get(id) ?? id.replaceAll('-', ' '));
    return { date, count: dayItems.length, topTopics, brief: briefs.get(date) ?? '', latest: index === 0 };
  });
}

function createAppMenu() {
  const send = (command) => win?.webContents.send('shell:command', command);
  const template = [
    { label: app.name, submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { type: 'separator' }, { role: 'quit' }] },
    { label: 'File', submenu: [
      { label: 'Refresh Sources', accelerator: 'CmdOrCtrl+R', click: () => refresh() },
      { label: 'Export Today to Music', accelerator: 'CmdOrCtrl+E', click: () => send('export') },
    ] },
    { label: 'Navigate', submenu: [
      { label: 'Today', accelerator: 'CmdOrCtrl+1', click: () => send('today') },
      { label: 'Previous Digest', accelerator: '[', click: () => send('older') },
      { label: 'Next Digest', accelerator: ']', click: () => send('newer') },
      { type: 'separator' },
      { label: 'Back', accelerator: 'CmdOrCtrl+[', click: () => send('back') },
      { label: 'Forward', accelerator: 'CmdOrCtrl+]', click: () => send('forward') },
    ] },
    { label: 'View', submenu: [
      { label: 'Find Articles', accelerator: 'CmdOrCtrl+F', click: () => send('search') },
      { label: 'Show All Digests', accelerator: 'CmdOrCtrl+Shift+A', click: () => send('archive') },
      { label: 'Toggle Sidebar', accelerator: 'CmdOrCtrl+Option+S', click: () => send('sidebar') },
      { type: 'separator' }, { role: 'togglefullscreen' },
    ] },
    { role: 'windowMenu' }, { role: 'help' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function runE2E() {
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const result = await win.webContents.executeJavaScript(`(() => {
    const frame = document.querySelector('#digest');
    const buttons = [...document.querySelectorAll('button')];
    document.querySelector('#theme').click();
    return { title: document.title, iframeLoaded: frame.src.startsWith('http://127.0.0.1:'), buttons: buttons.map(b => b.getAttribute('aria-label') || b.textContent.trim()), theme: document.documentElement.dataset.theme };
  })()`);
  const image = await win.webContents.capturePage();
  const outputArg = process.argv.find((a) => a.startsWith('--e2e-output='));
  const output = outputArg ? outputArg.slice('--e2e-output='.length) : join(app.getPath('temp'), 'info-digest-e2e.png');
  writeFileSync(output, image.toPNG());
  console.log(`E2E_RESULT ${JSON.stringify({ ...result, screenshot: output })}`);
  quitting = true;
  app.quit();
}
