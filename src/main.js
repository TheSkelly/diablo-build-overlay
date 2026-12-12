// Diablo IV build overlay (v4, floating HUD).
// Read-only: it loads Maxroll's tier list and build guide pages in a hidden window,
// reads the builds from them, and draws its own panels on a transparent layer over
// the game. It never reads game memory and never sends input to the game.

const { app, BrowserWindow, clipboard, globalShortcut, ipcMain, net, screen, session, shell } = require('electron');
const path = require('path');
const fs = require('fs');

// The ad blocker cancels ad and tracker requests on purpose, and Electron logs
// a "Failed to load URL ... ERR_BLOCKED_BY_CLIENT" warning for each one. Drop
// those and print every other warning as usual.
process.removeAllListeners('warning');
process.on('warning', w => {
  const msg = String(w && w.message || w);
  if (/Failed to load URL: .* with error: ERR_(BLOCKED_BY_CLIENT|ABORTED)/.test(msg)) return;
  console.warn(w && w.stack ? w.stack : msg);
});

// The overlay never uses Bluetooth. Web pages it loads (Maxroll's ads and scripts) can
// still make Chromium look for an adapter, which logs "Getting Default Adapter failed"
// on PCs without one. Turn Web Bluetooth off and keep Chromium's own error noise out of
// the console; the app's own messages still print.
app.commandLine.appendSwitch('disable-features', 'WebBluetooth');
app.commandLine.appendSwitch('log-level', '3');

const SETTINGS_VERSION = 4;
// Gear, Skills, Paragon, Talisman, Guide, Mercenaries and Trade are tabs of one window.
const TABBED = ['gear', 'skills', 'paragon', 'talisman', 'overview', 'mercs', 'trade'];
// The Trade tab sends you to diablo.trade in your own browser (its bot check rejects embedded views).
const TRADE_HOST = 'diablo.trade';
const hostIs = (url, list) => { try { const h = new URL(url).hostname; return list.some(x => h === x || h.endsWith('.' + x)); } catch { return false; } };
const TIER_URL = 'https://maxroll.gg/d4/tierlists/endgame-tier-list';
const TIER_MAX_AGE = 6 * 60 * 60 * 1000; // refresh the tier list every 6 hours

const DEFAULTS = {
  version: SETTINGS_VERSION,
  buildUrl: 'https://maxroll.gg/d4/build-guides/flurry-rogue-guide',
  buildName: 'Flurry Rogue',
  variantFor: null,
  tiers: null,
  // heading = the section title on the Maxroll guide page, used for "Open on Maxroll".
  sections: [
    { id: 'builds', label: 'Builds', heading: null },
    { id: 'gear', label: 'Gear', heading: 'Equipment' },
    { id: 'skills', label: 'Skills', heading: 'Skills' },
    { id: 'paragon', label: 'Paragon', heading: 'Paragon' },
    { id: 'talisman', label: 'Talisman', heading: 'Equipment' },
    { id: 'overview', label: 'Guide', heading: 'Introduction' },
    { id: 'mercs', label: 'Mercs', heading: 'Mercenary' }
  ],
  variant: 0,
  opacity: 0.96,     // panel opacity
  scale: 1,          // UI size
  locked: false,     // locked = the mouse always goes to the game
  gameOnly: true,    // show the overlay only while Diablo IV is the window in front
  display: null,     // which monitor the HUD covers (null = primary)
  panels: {},        // per panel: { x, y, w, h, open, z }
  dock: null,        // { x, y } of the command bar
  hotkeys: {
    toggleVisible: 'Control+Shift+O',
    toggleLock: 'Control+Shift+C',
    nextVariant: 'Control+Shift+V',
    closeAll: 'Control+Shift+X',
    opacityUp: 'Control+Shift+Up',
    opacityDown: 'Control+Shift+Down'
  },
  // One key per panel: opens it (or closes it if it is already open).
  sectionHotkeys: {
    builds: 'Control+Shift+B',
    gear: 'Control+Shift+1',
    skills: 'Control+Shift+2',
    paragon: 'Control+Shift+3',
    talisman: 'Control+Shift+4',
    overview: 'Control+Shift+5',
    mercs: 'Control+Shift+6'
  },
  // Ad and tracking hosts blocked in the background page so it loads fast.
  blockHosts: [
    'doubleclick.net', 'googlesyndication.com', 'googletagservices.com', 'google-analytics.com',
    'googletagmanager.com', 'adnxs.com', 'amazon-adsystem.com', 'pubmatic.com', 'rubiconproject.com',
    'openx.net', 'casalemedia.com', 'criteo.com', 'taboola.com', 'outbrain.com', 'nitropay.com',
    'btloader.com', 'scorecardresearch.com', 'quantserve.com', 'moatads.com', 'adsafeprotected.com',
    'gumgum.com', '3lift.com', 'cpmstar.com', 'primis.tech', 'zdbb.net', 'liadm.com', 'streamrail.com',
    'yellowblue.io', 'id5-sync.com', 'adsrvr.org', 'sharethrough.com', 'media.net', 'teads.tv', 'indexww.com'
  ]
};

const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');

function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(settingsPath(), 'utf8')); } catch {}
  if (saved.version !== SETTINGS_VERSION) {
    // Older settings: keep the build, tier list and opacity; the layout is new.
    saved = {
      buildUrl: saved.buildUrl, buildName: saved.buildName, variant: saved.variant,
      variantFor: saved.variantFor, tiers: saved.tiers, opacity: saved.opacity
    };
    if (!/maxroll\.gg/.test(saved.buildUrl || '')) { delete saved.buildUrl; delete saved.buildName; }
  }
  const s = {
    ...DEFAULTS,
    ...Object.fromEntries(Object.entries(saved).filter(([, v]) => v != null)),
    hotkeys: { ...DEFAULTS.hotkeys, ...(saved.hotkeys || {}) },
    sectionHotkeys: { ...DEFAULTS.sectionHotkeys, ...(saved.sectionHotkeys || {}) },
    version: SETTINGS_VERSION
  };
  if (!Array.isArray(s.sections) || !s.sections.every(x => x && x.id && x.label)) s.sections = DEFAULTS.sections;
  if (!s.panels || typeof s.panels !== 'object') s.panels = {};
  // Build sections now share one tabbed window ('build'). Fold any old separate
  // section panels into it, keeping the most recently used one's place and size.
  const old = TABBED.filter(id => s.panels[id]).sort((a, b) => (s.panels[b].z || 0) - (s.panels[a].z || 0));
  if (old.length && !s.panels.build) {
    const top = old.find(id => s.panels[id].open) || old[0];
    const { x, y, w, h, z } = s.panels[top];
    s.panels.build = { x, y, w, h, z, open: old.some(id => s.panels[id].open), tab: top };
  }
  for (const id of TABBED) delete s.panels[id];
  return s;
}

let settings;
let hud;          // the transparent layer over the game
let site;         // hidden window that loads Maxroll (shown for "Open on Maxroll")
let siteView = null;
let variantCount = 1;
let overPanel = false;
let saveTimer;

function saveSettings() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
      fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2));
    } catch (e) {
      console.error('Could not save settings:', e);
    }
  }, 300);
}

const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const isolateScript = read('isolate.js');
const extractScript = read('extract.js');
const tiersScript = read('tiers.js');

const send = (ch, data) => { if (hud && !hud.isDestroyed()) hud.webContents.send(ch, data); };

function sendState() {
  send('state', {
    sections: settings.sections.map(({ id, label }) => ({ id, label })),
    variant: settings.variant,
    opacity: settings.opacity,
    scale: settings.scale,
    locked: settings.locked,
    gameOnly: settings.gameOnly,
    focusCheck,
    panels: settings.panels,
    dock: settings.dock,
    siteView: !!siteView,
    appVersion: app.getVersion(),
    canUpdate: !!autoUpdater,
    update: updateInfo,
    buildUrl: settings.buildUrl,
    buildName: settings.buildName,
    hotkeys: settings.hotkeys,
    sectionHotkeys: settings.sectionHotkeys
  });
}

// ---------- mouse: click-through except over panels ----------

// The HUD covers the whole screen. Mouse events pass through to the game unless the
// pointer is over one of our panels (the renderer tells us), or always when locked.
// forward:true keeps mouse moves coming, so hover tooltips work even when locked.
function applyMouse() {
  if (!hud) return;
  // Faded out while another window is in front: take no mouse input at all.
  if (autoHidden) { hud.setIgnoreMouseEvents(true); return; }
  const pass = settings.locked || !overPanel;
  hud.setIgnoreMouseEvents(pass, { forward: true });
}

// Windows can stop forwarding mouse moves to a click-through window after it has been
// hidden and shown again, which leaves the panels dead to the mouse. Re-arm it.
function rearmMouse() {
  overPanel = false;
  hud.setIgnoreMouseEvents(false);
  applyMouse();
  send('rearm');
}

function setFocusable(on) {
  // Normally the HUD never takes keyboard focus from the game. Text boxes ask for it.
  hud.setFocusable(!!on);
  if (on) hud.focus(); else hud.blur();
}

// ---------- reading the build ----------

let wantTiers = false;

function sendTiers() { if (settings.tiers) send('tiers', settings.tiers); }

function loadTiers() {
  wantTiers = true;
  closeSiteView();
  site.webContents.loadURL(TIER_URL);
}

async function readTiers() {
  let data = null;
  for (let i = 0; i < 5 && !data; i++) {
    try {
      const r = await site.webContents.executeJavaScript(tiersScript, true);
      if (r && !r.error && r.tiers.some(t => t.builds.length)) data = r;
    } catch {}
    if (!data) await new Promise(r => setTimeout(r, 1200));
  }
  wantTiers = false;
  if (data) {
    settings.tiers = data;
    saveSettings();
    sendTiers();
  } else {
    send('tiers', { ...(settings.tiers || {}), error: 'Could not read the Maxroll tier list just now.' });
  }
  site.webContents.loadURL(settings.buildUrl);
}

let extractTry = 0;
async function extractBuild() {
  const myTry = ++extractTry;
  for (let i = 0; i < 6 && myTry === extractTry; i++) {
    try {
      const data = await site.webContents.executeJavaScript(extractScript, true);
      if (data && !data.error) {
        variantCount = Math.max(1, data.variants.length);
        if (settings.variantFor !== settings.buildUrl) {
          settings.variant = data.startVariant || 0;
          settings.variantFor = settings.buildUrl;
          saveSettings();
        }
        if (settings.variant >= variantCount) settings.variant = 0;
        sendState();
        send('build', data);
        collectTips(myTry);
        return;
      }
      if (i === 5) send('build', data || { error: 'The page returned nothing.' });
    } catch (e) {
      if (i === 5) send('build', { error: String(e.message || e) });
    }
    await new Promise(r => setTimeout(r, 1500));
  }
}

// ---------- Maxroll's own item tooltips ----------
// The gear tooltips are Maxroll's own: the hidden page draws each one through its
// planner and we copy the HTML, so every number matches the site. Their stylesheet
// comes along, trimmed to the tooltip rules.

const tooltipScript = fs.readFileSync(path.join(__dirname, 'tooltips.js'), 'utf8');
let tipCss = null;   // trimmed stylesheet, once it has been put into the HUD
let lastTips = null; // { buildUrl, tips }, sent again when the HUD reloads

function trimTooltipCss(css) {
  // Keep top-level @font-face rules and rules whose selectors are all Maxroll's tooltip
  // classes (.d4t-*, .d4-*). Skip @media and @container blocks and light-theme rules.
  const out = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open < 0) break;
    let depth = 1, j = open + 1;
    while (j < css.length && depth) { if (css[j] === '{') depth++; else if (css[j] === '}') depth--; j++; }
    const sel = css.slice(i, open).trim();
    const body = css.slice(open + 1, j - 1);
    i = j;
    if (sel.startsWith('@font-face')) { out.push(sel + '{' + body + '}'); continue; }
    if (sel.startsWith('@') || /html|body|:root/.test(sel)) continue;
    if (sel.split(',').every(p => /^\s*\.d4t?-[\w-]+/.test(p))) out.push(sel + '{' + body + '}');
  }
  return out.join('\n');
}

async function loadTipCss() {
  if (tipCss) return;
  const href = await site.webContents.executeJavaScript(
    "([...document.querySelectorAll('link[rel=stylesheet]')].map(l => l.href).find(h => /d4-tools\\/.*embed\\.css/.test(h)) || '')", true);
  if (!/^https:\/\/assets-ng\.maxroll\.gg\//.test(href)) return;
  const res = await net.fetch(href);
  if (!res.ok) return;
  tipCss = trimTooltipCss(await res.text());
  await hud.webContents.insertCSS(tipCss);
}

async function collectTips(myTry) {
  try {
    await loadTipCss();
    const url = settings.buildUrl;
    const r = await site.webContents.executeJavaScript(tooltipScript, true);
    if (myTry !== extractTry || url !== settings.buildUrl) return;
    if (r && r.tips && Object.keys(r.tips).length) {
      lastTips = { buildUrl: url, tips: r.tips };
      send('tips', lastTips);
    } else if (r && r.error) console.warn('Maxroll tooltips:', r.error);
  } catch (e) { console.warn('Maxroll tooltips:', e.message || e); }
}

// ---------- Maxroll's own page in a window ----------

async function applySiteView() {
  if (!siteView || wantTiers) return;
  try {
    await site.webContents.executeJavaScript(`${isolateScript}\n;window.__dovApply(${JSON.stringify(siteView)});`, true);
  } catch (e) {
    console.error('Site view script failed:', e);
  }
}

function openSiteView(opts) {
  const sec = settings.sections.find(s => s.id === (opts && opts.section));
  siteView = { heading: (opts && opts.heading) || (sec && sec.heading) || 'Introduction', variant: opts && opts.variant };
  site.setTitle('Maxroll: ' + (sec ? sec.label : siteView.heading));
  site.showInactive();
  site.setAlwaysOnTop(true, 'pop-up-menu');
  applySiteView();
  sendState();
}

function closeSiteView() {
  siteView = null;
  if (site && site.isVisible()) site.hide();
  sendState();
}

// ---------- controls ----------

function setOpacity(v) {
  settings.opacity = Math.min(1, Math.max(0.35, Math.round(v * 100) / 100));
  saveSettings();
  sendState();
}

function setVariant(i) {
  settings.variant = ((Number(i) || 0) % variantCount + variantCount) % variantCount;
  saveSettings();
  sendState();
}

function setLocked(on) {
  settings.locked = !!on;
  saveSettings();
  applyMouse();
  sendState();
}

function showHud() {
  hud.showInactive(); // do not steal focus from the game
  hud.setAlwaysOnTop(true, 'screen-saver');
  rearmMouse();
}

// Auto-hide (another window in front) fades the HUD out instead of hiding the window,
// so it never goes through a hide and show cycle. It stays out of the way: invisible
// and taking no clicks.
function fadeHud(out) {
  autoHidden = out;
  hud.setOpacity(out ? 0 : 1);
  if (out) applyMouse(); else rearmMouse();
}

function toggleVisible() {
  if (autoHidden) { fadeHud(false); if (!hud.isVisible()) showHud(); return; }
  if (hud.isVisible()) hud.hide(); else showHud();
}

function togglePanel(id, force) {
  if (!id) return;
  if (TABBED.includes(id)) {
    // A section key opens the build window on that tab, or closes it if that tab is already showing.
    const p = settings.panels.build || (settings.panels.build = {});
    const showing = p.open && p.tab === id;
    p.open = force != null ? !!force : !showing;
    p.tab = id;
    if (p.open) p.z = Date.now();
    saveSettings();
    sendState();
    return;
  }
  const p = settings.panels[id] || (settings.panels[id] = {});
  p.open = force != null ? !!force : !p.open;
  if (p.open) p.z = Date.now();
  saveSettings();
  sendState();
}

function registerHotkeys() {
  globalShortcut.unregisterAll();
  const map = {
    toggleVisible,
    toggleLock: () => setLocked(!settings.locked),
    nextVariant: () => setVariant(settings.variant + 1),
    closeAll: () => { for (const p of Object.values(settings.panels)) p.open = false; saveSettings(); sendState(); },
    opacityUp: () => setOpacity(settings.opacity + 0.08),
    opacityDown: () => setOpacity(settings.opacity - 0.08)
  };
  const fail = [];
  for (const [name, fn] of Object.entries(map)) {
    const accel = settings.hotkeys[name];
    if (accel && !globalShortcut.register(accel, fn)) fail.push(accel);
  }
  for (const [id, accel] of Object.entries(settings.sectionHotkeys || {})) {
    if (!accel) continue;
    const go = () => {
      if (!hud.isVisible()) { showHud(); togglePanel(id, true); } else togglePanel(id);
    };
    if (!globalShortcut.register(accel, go)) fail.push(accel);
  }
  if (fail.length) console.warn('These hotkeys are taken by another app:', fail.join(', '));
}

function blockAds(ses) {
  const hosts = settings.blockHosts;
  ses.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (details, cb) => {
    let host = '';
    try { host = new URL(details.url).hostname; } catch {}
    cb({ cancel: hosts.some(x => host === x || host.endsWith('.' + x)) });
  });
}

// ---------- show the overlay only while Diablo IV is the window in front ----------
// Reads which window has focus (its process name) from Windows. Nothing about the game itself.

const GAME_EXE = /^diablo iv.*\.exe$/i;
let gameFront = null, autoHidden = false, siteAutoHidden = false;
let focusCheck = process.platform === 'win32' ? 'starting' : 'Windows only'; // 'on' when working, otherwise why not

function onForeground(game) {
  if (game === gameFront) return;
  gameFront = game;
  if (!settings.gameOnly) return;
  if (!game) {
    if (hud.isVisible()) fadeHud(true);
    if (site && site.isVisible()) { siteAutoHidden = true; site.hide(); }
  } else {
    if (autoHidden) fadeHud(false);
    if (siteAutoHidden) { siteAutoHidden = false; if (siteView) site.showInactive(); }
  }
}

function setGameOnly(on) {
  settings.gameOnly = !!on;
  saveSettings();
  if (!settings.gameOnly && autoHidden) fadeHud(false);
  if (settings.gameOnly && gameFront === false && hud.isVisible() && !autoHidden) fadeHud(true);
  sendState();
}

function initFocusWatch() {
  if (process.platform !== 'win32') return;
  let fns;
  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll'), kernel32 = koffi.load('kernel32.dll');
    fns = {
      fg: user32.func('void * __stdcall GetForegroundWindow()'),
      pidOf: user32.func('uint32_t __stdcall GetWindowThreadProcessId(void *hwnd, _Out_ uint32_t *pid)'),
      open: kernel32.func('void * __stdcall OpenProcess(uint32_t access, int inherit, uint32_t pid)'),
      name: kernel32.func('int __stdcall QueryFullProcessImageNameW(void *h, uint32_t flags, void *buf, _Inout_ uint32_t *size)'),
      close: kernel32.func('int __stdcall CloseHandle(void *h)')
    };
  } catch (e) {
    focusCheck = 'could not start: ' + e.message.split('\n')[0];
    console.warn('Focus check unavailable:', e.message);
    sendState();
    return;
  }
  focusCheck = 'on';
  sendState();
  const exeOf = pid => {
    const h = fns.open(0x1000, 0, pid); // PROCESS_QUERY_LIMITED_INFORMATION
    if (!h) return '';
    try {
      const buf = Buffer.alloc(2080), size = [1040];
      return fns.name(h, 0, buf, size) ? path.basename(buf.toString('utf16le', 0, size[0] * 2)) : '';
    } finally { fns.close(h); }
  };
  let last = null;
  setInterval(() => {
    try {
      const hwnd = fns.fg();
      if (!hwnd) return;                      // switching windows: wait for the next one
      const key = String(hwnd);
      if (key === last) return;
      last = key;
      const pid = [0];
      fns.pidOf(hwnd, pid);
      if (pid[0] === process.pid) return;     // our own windows keep things as they are
      onForeground(GAME_EXE.test(exeOf(pid[0])));
    } catch {}
  }, 250);
}

function hudDisplay() {
  return screen.getAllDisplays().find(d => d.id === settings.display) || screen.getPrimaryDisplay();
}

function createWindows() {
  const d = hudDisplay();
  hud = new BrowserWindow({
    ...d.bounds,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    movable: false,
    skipTaskbar: true,
    focusable: false,
    alwaysOnTop: true,
    fullscreenable: false,
    show: false,
    title: 'Diablo Build Overlay',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });
  hud.setAlwaysOnTop(true, 'screen-saver');
  hud.setBounds(d.bounds);
  hud.setIgnoreMouseEvents(true, { forward: true });
  hud.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  hud.webContents.on('will-navigate', e => e.preventDefault());

  // Keep the HUD covering its monitor if the resolution changes.
  screen.on('display-metrics-changed', () => hud.setBounds(hudDisplay().bounds));

  const ses = session.fromPartition('persist:maxroll');
  blockAds(ses);

  const work = d.workArea;
  site = new BrowserWindow({
    width: Math.min(900, work.width - 80),
    height: Math.min(900, work.height - 80),
    x: work.x + 40, y: work.y + 40,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#121012',
    title: 'Maxroll',
    webPreferences: { session: ses, contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false }
  });
  site.on('close', e => { if (!app.quitting) { e.preventDefault(); closeSiteView(); } });

  const wc = site.webContents;
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  let loadFailed = false;
  wc.on('did-start-loading', () => { loadFailed = false; });
  wc.on('did-finish-load', () => {
    wc.setZoomFactor(0.85);
    if (loadFailed) return;
    if (wantTiers) { readTiers(); return; }
    extractBuild();
    applySiteView();
  });
  wc.on('did-navigate-in-page', () => applySiteView());
  wc.on('did-fail-load', (_e, code, desc, _url, isMain) => {
    if (isMain && code !== -3) {
      loadFailed = true;
      if (wantTiers) { wantTiers = false; wc.loadURL(settings.buildUrl); return; }
      send('build', { error: `Could not load the page (${desc}). Check your connection, then use Refresh build in settings.` });
    }
  });

  let started = false;
  hud.webContents.on('did-finish-load', () => {
    hud.webContents.setZoomFactor(settings.scale);
    sendState();
    sendTiers();
    if (tipCss) hud.webContents.insertCSS(tipCss);
    if (lastTips && lastTips.buildUrl === settings.buildUrl) send('tips', lastTips);
    showHud();
    if (!started) {
      started = true;
      const stale = !settings.tiers || !settings.tiers.fetchedAt || Date.now() - settings.tiers.fetchedAt > TIER_MAX_AGE;
      if (stale) loadTiers(); else wc.loadURL(settings.buildUrl);
    }
  });
  hud.loadFile(path.join(__dirname, 'app.html'));
}

ipcMain.on('cmd', (_e, cmd, arg) => {
  switch (cmd) {
    case 'mouse': overPanel = !!arg; applyMouse(); break;
    case 'focus': setFocusable(arg); break;
    case 'panel': togglePanel(arg && arg.id, arg && arg.open); break;
    case 'layout':
      // The renderer moved or resized panels or the command bar.
      if (arg && arg.panels) settings.panels = arg.panels;
      if (arg && arg.dock) settings.dock = arg.dock;
      saveSettings();
      break;
    case 'checkUpdate': if (autoUpdater) autoUpdater.checkForUpdates().catch(() => setUpdate('error')); break;
    case 'installUpdate': if (autoUpdater && updateInfo.state === 'ready') { app.quitting = true; autoUpdater.quitAndInstall(true, true); } break;
    case 'resetLayout': settings.panels = {}; settings.dock = null; saveSettings(); sendState(); break;
    case 'variant': setVariant(arg); break;
    case 'siteView': if (arg) openSiteView(arg); else closeSiteView(); break;
    case 'opacity': setOpacity(Number(arg)); break;
    case 'scale':
      settings.scale = Math.min(1.6, Math.max(0.7, Number(arg) || 1));
      hud.webContents.setZoomFactor(settings.scale);
      saveSettings();
      sendState();
      break;
    case 'gameOnly': setGameOnly(arg); break;
    case 'lock': setLocked(arg == null ? !settings.locked : arg); break;
    case 'reload': closeSiteView(); site.webContents.reload(); break;
    case 'url': {
      const url = typeof arg === 'string' ? arg : arg && arg.url;
      if (/^https:\/\/maxroll\.gg\/d4\/build-guides\//.test(url || '')) {
        settings.buildUrl = url.split('#')[0];
        settings.buildName = (arg && arg.name) || null;
        settings.variantFor = null;
        saveSettings();
        closeSiteView();
        sendState();
        site.webContents.loadURL(settings.buildUrl);
      }
      break;
    }
    case 'refreshTiers': loadTiers(); break;
    case 'hide': if (autoHidden) fadeHud(false); hud.hide(); break;
    case 'quit': app.quitting = true; app.quit(); break;
    case 'copy': if (typeof arg === 'string') clipboard.writeText(arg.slice(0, 200)); break;
    case 'external': if (typeof arg === 'string' && hostIs(arg, [TRADE_HOST])) shell.openExternal(arg); break;
  }
});

// ---------- automatic updates (installed copies only) ----------
// The installer build checks GitHub Releases, downloads a newer version in the
// background and installs it the next time the overlay closes (or right away
// from the Update button).
let updateInfo = { state: 'idle', version: null };
let autoUpdater = null;
function setUpdate(state, version) { updateInfo = { state, version: version || updateInfo.version }; sendState(); }
function initUpdates() {
  if (!app.isPackaged || process.env.PORTABLE_EXECUTABLE_DIR) return; // dev runs and the portable exe don't self-update
  try { ({ autoUpdater } = require('electron-updater')); } catch { return; }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => setUpdate('checking'));
  autoUpdater.on('update-available', i => setUpdate('downloading', i && i.version));
  autoUpdater.on('update-not-available', () => setUpdate('current'));
  autoUpdater.on('update-downloaded', i => setUpdate('ready', i && i.version));
  autoUpdater.on('error', () => setUpdate('error'));
  const check = () => autoUpdater.checkForUpdates().catch(() => setUpdate('error'));
  setTimeout(check, 8000);
  setInterval(check, 6 * 60 * 60 * 1000);
}

app.whenReady().then(() => {
  settings = loadSettings();
  createWindows();
  registerHotkeys();
  initUpdates();
  initFocusWatch();
});

app.on('before-quit', () => { app.quitting = true; });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());
