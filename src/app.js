// The floating HUD: a command bar and movable panels drawn over the game, with
// game-style tooltips. Built with DOM calls only (no innerHTML), so text from the
// guide page always stays text.

const $ = id => document.getElementById(id);

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : String(kid));
  }
  return el;
}

const NS = 'http://www.w3.org/2000/svg';
function svgIcon(paths, cls) {
  const el = document.createElementNS(NS, 'svg');
  el.setAttribute('viewBox', '0 0 24 24');
  el.setAttribute('fill', 'none');
  el.setAttribute('stroke', 'currentColor');
  el.setAttribute('stroke-width', '1.7');
  el.setAttribute('stroke-linecap', 'round');
  el.setAttribute('stroke-linejoin', 'round');
  if (cls) el.setAttribute('class', cls);
  for (const d of [].concat(paths)) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    el.append(p);
  }
  return el;
}

const ICONS = {
  builds: ['M3 18h18', 'M4 16l-1-9 5 4 4-7 4 7 5-4-1 9z'],
  gear: ['M12 3c-4.4 0-7.5 3.3-7.5 7.8V17l3.5 3v-6.5h8V20l3.5-3v-6.2C19.5 6.3 16.4 3 12 3z', 'M8 10.5h8'],
  skills: ['M12 2.5c.8 3.6-3.2 5-3.2 9a3.2 3.2 0 0 0 6.4 0c0-1.4-.8-2.4-.9-3.8 2.8 1.8 4.7 4.6 4.7 7.6a7 7 0 0 1-14 0c0-6.1 6-7.7 7-12.8z'],
  paragon: ['M12 2.5l9.5 9.5-9.5 9.5L2.5 12z', 'M12 7.5v9M7.5 12h9'],
  talisman: ['M6 3l6 7 6-7', 'M12 10v1', 'M12 21a5 5 0 1 0 0-10 5 5 0 0 0 0 10z', 'M12 14l1.5 2-1.5 2-1.5-2z'],
  overview: ['M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 22.5z', 'M20 5.5A2.5 2.5 0 0 0 17.5 3H12v17h5.5a2.5 2.5 0 0 1 2.5 2.5z'],
  mercs: ['M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z', 'M2.5 20c.6-3.6 3.2-6 6.5-6s5.9 2.4 6.5 6', 'M16 4.3a3.5 3.5 0 0 1 0 6.4', 'M18 14.4c2 .8 3.2 2.8 3.5 5.6'],
  settings: ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'],
  lock: ['M6 11h12v9H6z', 'M8.5 11V8a3.5 3.5 0 0 1 7 0v3'],
  unlock: ['M6 11h12v9H6z', 'M8.5 11V8a3.5 3.5 0 0 1 6.8-1.2'],
  hide: ['M3 3l18 18', 'M10.6 5.1A9.8 9.8 0 0 1 12 5c5 0 8.5 4.5 9.5 7-.4 1-1.2 2.3-2.4 3.5', 'M6.6 6.6C4.6 7.9 3.2 9.9 2.5 12c1 2.5 4.5 7 9.5 7 1.6 0 3-.4 4.3-1.1', 'M9.9 9.9a3 3 0 0 0 4.2 4.2'],
  close: ['M6 6l12 12M18 6L6 18'],
  external: ['M14 4h6v6', 'M20 4l-9 9', 'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'],
  chevron: ['M6 9l6 6 6-6'],
  trade: ['M12 3v18', 'M7 21h10', 'M4 7h16', 'M6 7l-3 7a3 3 0 0 0 6 0z', 'M18 7l-3 7a3 3 0 0 0 6 0z'],
  fit: ['M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5']
};

const img = (src, cls, alt) => src
  ? h('img', { src, class: cls, alt: alt || '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: e => { e.target.replaceWith(h('div', { class: 'ph' })); } })
  : h('div', { class: (cls ? cls + ' ' : '') + 'ph' });
const pretty = a => (a || '').replace(/Control/g, 'Ctrl');
const keyOf = a => (a || '').split('+').pop();

// ---------- guide text (Maxroll rich text) ----------

function richText(node) {
  if (!node) return null;
  const kids = () => (node.children || []).map(richText);
  switch (node.type) {
    case 'root': return h('div', { class: 'rt' }, kids());
    case 'paragraph': { const k = kids(); return k.length ? h('p', null, k) : null; }
    case 'heading': return h(/^h[1-3]$/.test(node.tag) ? 'h3' : 'h4', null, kids());
    case 'list': return h(node.listType === 'number' ? 'ol' : 'ul', null, kids());
    case 'listitem': return h('li', null, kids());
    case 'linebreak': return h('br');
    case 'link': return h('span', null, kids());
    case 'table': return h('div', { class: 'rt-table' }, kids());
    case 'tablerow': return h('div', { class: 'rt-row' }, kids());
    case 'tablecell': return h('div', { class: 'rt-cell' }, kids());
    case 'text': {
      let el = document.createTextNode(node.text || '');
      const f = node.format || 0;
      if (f & 2) el = h('i', null, el);
      if (f & 1) el = h('b', null, el);
      if (f & 8) el = h('u', null, el);
      return el;
    }
    default:
      if (node.embedType || (node.text && node.type !== 'text')) return h('span', { class: 'chip' }, node.text || '');
      return node.children ? h('span', null, kids()) : null;
  }
}

function hasText(node) {
  if (!node) return false;
  if (node.type === 'text' && node.text && node.text.trim()) return true;
  if (node.embedType) return true;
  return (node.children || []).some(hasText);
}

function notes(title, node, key) {
  if (!hasText(node)) return null;
  return h('details', { class: 'notes', open: !!ui.notesOpen[key], ontoggle: e => { ui.notesOpen[key] = e.target.open; } },
    h('summary', null, title), richText(node));
}

// ---------- state ----------

let state = null;     // settings from main
let build = null;     // extracted build
let buildError = null;
let tiers = null;     // Maxroll tier list
const ui = { variant: 0, find: '', notesOpen: {}, showAllTiers: false, classFilter: '', menu: false, scroll: {} };
let panels = {};      // live copy of panel geometry (saved back to main)
let dockPos = null;

const variant = () => build && build.variants[Math.min(ui.variant, build.variants.length - 1)];

const PANELS = {
  builds: { title: 'Builds', sub: () => 'Maxroll endgame tier list', render: renderBuilds },
  gear: { title: 'Gear', sub: () => variant() && variant().title, render: renderGear, site: true },
  skills: { title: 'Skills', sub: () => variant() && variant().title, render: renderSkills, site: true },
  paragon: { title: 'Paragon', sub: () => variant() && variant().title, render: renderParagon, site: true },
  talisman: { title: 'Talisman', sub: () => variant() && variant().title, render: renderTalisman, site: true },
  overview: { title: 'Guide', sub: () => build && build.author ? 'by ' + build.author : '', render: renderOverview, site: true },
  mercs: { title: 'Mercenaries', sub: () => variant() && variant().title, render: renderMercs, site: true },
  trade: { title: 'Trade', sub: () => '', render: v => renderTrade(v) },
  settings: { title: 'Settings', sub: () => '', render: renderSettings, icon: 'settings' }
};
// The build sections are tabs of one window, 'build'. Builds and Settings stay separate.
const TABBED = ['gear', 'skills', 'paragon', 'talisman', 'overview', 'mercs', 'trade'];
const WINDOWS = ['build', 'builds', 'settings'];
const buildTab = () => { const t = panels.build && panels.build.tab; return TABBED.includes(t) ? t : 'gear'; };
const tabShowing = id => !!(panels.build && panels.build.open && buildTab() === id);

function defaultGeom(id) {
  const W = window.innerWidth, H = window.innerHeight;
  const tall = Math.min(H - 110, 880);
  const g = {
    builds: { w: 680, h: Math.min(H - 110, 640), x: 24, y: 76 },
    build: { w: 740, h: tall, x: W - 764, y: 76 },
    gear: { w: 580, h: tall, x: W - 604, y: 76 },
    skills: { w: 640, h: tall, x: 24, y: 76 },
    paragon: { w: 720, h: tall, x: W / 2 - 360, y: 76 },
    talisman: { w: 540, h: Math.min(H - 140, 620), x: W - 580, y: 110 },
    overview: { w: 560, h: Math.min(H - 140, 680), x: 60, y: 110 },
    mercs: { w: 440, h: 380, x: W / 2 - 220, y: 130 },
    settings: { w: 440, h: Math.min(H - 110, 620), x: W / 2 - 220, y: 76 }
  }[id] || { w: 520, h: 560, x: 80, y: 80 };
  return { ...g, x: Math.round(g.x), y: Math.round(g.y) };
}

// ---------- mouse: tell main when we're over something clickable ----------

let overHit = false;
let dragging = false;
function setOver(on) {
  if (on === overHit) return;
  overHit = on;
  overlay.cmd('mouse', on);
}
document.addEventListener('mousemove', e => {
  if (!dragging) setOver(!!e.target.closest('.hit'));
  moveTip(e);
});
document.addEventListener('mouseleave', () => { if (!dragging) setOver(false); hideTip(); });
// Main reset the mouse state (the overlay was shown again): report afresh on the next move.
overlay.onRearm(() => { overHit = false; dragging = false; });

// Text boxes need keyboard focus, which the HUD normally never takes from the game.
document.addEventListener('pointerdown', e => {
  if (e.target.closest('input[type=text], input[type=search]')) overlay.cmd('focus', true);
  if (ui.menu && !e.target.closest('.vmenu, .vbtn')) { ui.menu = false; renderAll(); }
}, true);
document.addEventListener('focusout', e => {
  if (e.target.matches('input[type=text], input[type=search]')) overlay.cmd('focus', false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.activeElement && document.activeElement.blur) document.activeElement.blur();
});

// ---------- window header controls ----------

function sigil() {
  const el = document.createElementNS(NS, 'svg');
  el.setAttribute('viewBox', '0 0 32 32');
  const add = (tag, a) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); el.append(n); };
  add('path', { d: 'M16 1.5L30.5 16 16 30.5 1.5 16z', fill: '#1a0f0c', stroke: '#a07a48', 'stroke-width': '1.4' });
  add('path', { d: 'M16 6L26 16 16 26 6 16z', fill: 'none', stroke: '#e0582a', 'stroke-width': '1.2' });
  add('path', { d: 'M16 9.5c1 3-2 4-2 7a2 2 0 0 0 4 0c0-1-.6-1.6-.6-2.6 1.8 1.2 3 3 3 5a4.4 4.4 0 0 1-8.8 0c0-4 3.8-5 4.4-9.4z', fill: '#e0582a' });
  return el;
}

const clampX = (x, w) => Math.max(-w + 120, Math.min(window.innerWidth - 120, x));
const clampY = y => Math.max(0, Math.min(window.innerHeight - 42, y));

// ---------- panels ----------

// Main keeps the panel list (hotkeys open and close panels there too); we send it
// every change right away so both sides agree.
function togglePanel(id, force) {
  if (TABBED.includes(id)) {
    // Opens the build window on that tab; closes it if that tab is already showing.
    const p = panels.build || (panels.build = {});
    const showing = tabShowing(id);
    p.open = force != null ? !!force : !showing;
    p.tab = id;
    if (p.open) p.z = Date.now();
    saveLayout();
    renderAll();
    return;
  }
  const p = panels[id] || (panels[id] = {});
  p.open = force != null ? !!force : !p.open;
  if (p.open) p.z = Date.now();
  saveLayout();
  renderAll();
}

function saveLayout() {
  overlay.cmd('layout', { panels, dock: dockPos });
}

function startDrag(e, el, id, resize) {
  if (resize === true) resize = 'se';
  if (e.button !== 0 || state.locked) return;
  if (!resize && e.target.closest('button, input, select, a')) return;
  e.preventDefault();
  dragging = true;
  const r = el.getBoundingClientRect();
  const start = { x: e.clientX, y: e.clientY, l: r.left, t: r.top, w: r.width, h: r.height };
  const move = ev => {
    const dx = ev.clientX - start.x, dy = ev.clientY - start.y;
    if (resize) {
      const MINW = 340, MINH = 200;
      let { l, t, w, h } = { l: start.l, t: start.t, w: start.w, h: start.h };
      if (resize.includes('e')) w = Math.max(MINW, start.w + dx);
      if (resize.includes('s')) h = Math.max(MINH, start.h + dy);
      if (resize.includes('w')) { w = Math.max(MINW, start.w - dx); l = start.l + start.w - w; }
      if (resize.includes('n')) { h = Math.max(MINH, start.h - dy); t = Math.max(0, start.t + start.h - h); h = start.t + start.h - t; }
      Object.assign(el.style, { left: l + 'px', top: t + 'px', width: w + 'px', height: h + 'px' });
    } else {
      el.style.left = clampX(start.l + dx, start.w) + 'px';
      el.style.top = clampY(start.t + dy) + 'px';
    }
  };
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    dragging = false;
    const nr = el.getBoundingClientRect();
    if (id) Object.assign(panels[id], { x: Math.round(nr.left), y: Math.round(nr.top), w: Math.round(nr.width), h: Math.round(nr.height) });
    else dockPos = { x: Math.round(nr.left), y: Math.round(nr.top) };
    saveLayout();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}

function bringToFront(id) {
  const p = panels[id];
  if (!p) return;
  p.z = Date.now();
  orderPanels();
  saveLayout();
}

function orderPanels() {
  const ids = Object.keys(panels).filter(id => panels[id].open && $('p-' + id)).sort((a, b) => (panels[a].z || 0) - (panels[b].z || 0));
  ids.forEach((id, i) => {
    const el = $('p-' + id);
    el.style.zIndex = 10 + i;
    el.classList.toggle('front', i === ids.length - 1);
  });
}

// Switch tabs without closing the window.
function setTab(id) {
  const p = panels.build || (panels.build = {});
  if (p.tab === id) return;
  p.tab = id;
  saveLayout();
  renderAll();
}

function buildWindowEl() {
  let el = $('p-build');
  if (el) return el;
  const head = h('div', { class: 'phead' },
    h('div', { class: 'sigil mini' }, sigil()),
    h('div', { class: 'titlebox' }, h('h2', { class: 'bt' }), h('div', { class: 'vslot' })),
    h('div', { class: 'sp' }),
    h('div', { class: 'hctl' }));
  const tabs = h('div', { class: 'ptabs', role: 'tablist' });
  const body = h('div', { class: 'pbody' });
  const grip = h('div', { class: 'resize' });
  el = h('section', { id: 'p-build', class: 'panel tabbed hit' }, head, tabs, body, grip);
  addResizers(el, 'build');
  head.addEventListener('pointerdown', e => { bringToFront('build'); startDrag(e, el, 'build'); });
  tabs.addEventListener('pointerdown', e => { if (!e.target.closest('button')) { bringToFront('build'); startDrag(e, el, 'build'); } });
  // The mouse wheel scrolls the tab strip sideways while the pointer is over it.
  tabs.addEventListener('wheel', e => {
    if (tabs.scrollWidth <= tabs.clientWidth) return;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (!d) return;
    e.preventDefault();
    tabs.scrollBy({ left: d * (e.deltaMode === 1 ? 30 : 1), behavior: 'smooth' });
  }, { passive: false });
  tabs.addEventListener('scroll', () => tabEdges(tabs));
  grip.addEventListener('pointerdown', e => startDrag(e, el, 'build', 'se'));
  el.addEventListener('pointerdown', () => bringToFront('build'));
  $('hud').append(el);
  return el;
}

// Invisible handles on every edge and corner, so a window can be resized from anywhere.
function addResizers(el, id) {
  for (const dir of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']) {
    const r = h('div', { class: 'rz rz-' + dir });
    r.addEventListener('pointerdown', e => { e.stopPropagation(); bringToFront(id); startDrag(e, el, id, dir); });
    el.append(r);
  }
}

// The variant (build version) picker, shown under the window title.
function variantControl() {
  const v = variant();
  if (!build || build.variants.length < 2) return h('span', { class: 'psub' }, v ? v.title : (buildError ? 'Could not read build' : build ? '' : 'Loading…'));
  return h('button', { class: 'psub vbtn', title: 'Switch build version', onclick: () => { ui.menu = !ui.menu; renderAll(); } },
    v.title, svgIcon(ICONS.chevron, 'chev'));
}

function variantMenu() {
  return h('div', { class: 'vmenu hit' }, build.variants.map((vv, i) => h('button', {
    class: 'pill' + (i === ui.variant ? ' on' : ''),
    onclick: () => { ui.menu = false; ui.variant = i; overlay.cmd('variant', i); renderAll(); }
  }, vv.title)));
}

function updateText() {
  const u = state.update || {};
  if (!state.canUpdate) return 'updates come with the installer version';
  return { checking: 'checking for updates…', downloading: `downloading ${u.version || 'update'}…`, ready: `${u.version || 'update'} ready to install`,
    current: 'up to date', error: 'could not check for updates' }[u.state] || '';
}

// Crown (build picker), lock, settings, Maxroll, hide, close.
function headerControls() {
  const k = state.hotkeys;
  if (state.locked) return [h('span', { class: 'lockhint' }, svgIcon(ICONS.lock), 'Locked · ' + pretty(k.toggleLock))];
  return [
    state.update && state.update.state === 'ready'
      ? h('button', { class: 'upd', title: `Version ${state.update.version || ''} is downloaded. Click to restart and update.`, onclick: () => overlay.cmd('installUpdate') }, svgIcon(ICONS.chevron), 'Update')
      : null,
    h('button', { id: 'buildsbtn', class: 'pbtn crown' + (panels.builds && panels.builds.open ? ' on' : ''),
      title: `Pick a build from the Maxroll tier list${state.sectionHotkeys.builds ? '  (' + pretty(state.sectionHotkeys.builds) + ')' : ''}`,
      onclick: () => togglePanel('builds') }, svgIcon(ICONS.builds)),
    h('i', { class: 'hsep' }),
    h('button', { class: 'pbtn', title: `Lock: the mouse always goes to the game (${pretty(k.toggleLock)})`, onclick: () => overlay.cmd('lock') }, svgIcon(ICONS.unlock)),
    h('button', { class: 'pbtn' + (panels.settings && panels.settings.open ? ' on' : ''), title: 'Settings', onclick: () => togglePanel('settings') }, svgIcon(ICONS.settings)),
    buildTab() === 'trade'
      ? h('button', { class: 'pbtn', title: 'Open diablo.trade in your browser', onclick: () => overlay.cmd('external', TRADE_HOME) }, svgIcon(ICONS.external))
      : h('button', { class: 'pbtn', title: 'Open this section on Maxroll', onclick: () => openSite(buildTab()) }, svgIcon(ICONS.external)),
    h('button', { class: 'pbtn', title: `Hide everything (${pretty(k.toggleVisible)})`, onclick: () => overlay.cmd('hide') }, svgIcon(ICONS.hide)),
    h('button', { class: 'pbtn', title: `Close (${pretty(state.sectionHotkeys.gear || '')} brings it back)`, onclick: () => { panels.build.open = false; ui.menu = false; saveLayout(); renderAll(); } }, svgIcon(ICONS.close))
  ];
}

// Fade the strip's edges when there are more tabs to scroll to.
function tabEdges(strip) {
  strip.classList.toggle('more-l', strip.scrollLeft > 2);
  strip.classList.toggle('more-r', strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 2);
}

function renderTabs(el) {
  const tab = buildTab();
  const label = id => { const s = state.sections.find(x => x.id === id); return s ? s.label : PANELS[id].title; };
  const order = state.sections.map(s => s.id).filter(id => TABBED.includes(id));
  for (const id of TABBED) if (!order.includes(id)) order.push(id);
  const strip = el.querySelector('.ptabs');
  strip.replaceChildren(...order.map(id => h('button', {
    class: 'ptab' + (id === tab ? ' on' : ''), role: 'tab', 'aria-selected': String(id === tab),
    title: label(id) + (state.sectionHotkeys[id] ? '  (' + pretty(state.sectionHotkeys[id]) + ')' : ''),
    onclick: () => setTab(id)
  }, svgIcon(ICONS[id] || ICONS.overview), label(id))));
  // Bring a newly chosen tab into view (a hotkey can pick one that is scrolled off).
  if (strip.dataset.tab !== tab) {
    strip.dataset.tab = tab;
    const on = strip.querySelector('.ptab.on');
    if (on) on.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }
  tabEdges(strip);
  el.querySelector('.bt').textContent = (build && build.title ? build.title.replace(/\s*Endgame Build Guide.*$/i, '').replace(/\s*Build Guide.*$/i, '') : state.buildName) || 'Build';
  el.querySelector('.vslot').replaceChildren(variantControl(), ui.menu && build ? variantMenu() : '');
  el.querySelector('.hctl').replaceChildren(...headerControls().flat().filter(Boolean));
}

function panelEl(id) {
  if (id === 'build') return buildWindowEl();
  let el = $('p-' + id);
  if (el) return el;
  const def = PANELS[id];
  const sec = state.sections.find(s => s.id === id);
  const head = h('div', { class: 'phead' },
    svgIcon(ICONS[def.icon || id] || ICONS.overview, 'pic'),
    h('h2', null, sec ? sec.label : def.title),
    h('div', { class: 'psub' }),
    h('div', { class: 'sp' }),
    def.site ? h('button', { class: 'pbtn', title: 'Open this section on Maxroll', onclick: () => openSite(id) }, svgIcon(ICONS.external)) : null,
    h('button', { class: 'pbtn', title: 'Close', onclick: () => togglePanel(id, false) }, svgIcon(ICONS.close)));
  const body = h('div', { class: 'pbody' });
  const grip = h('div', { class: 'resize', title: 'Drag to resize' });
  if (id === 'builds') {
    // The build picker is a popout under its dock button, not a free window.
    el = h('section', { id: 'p-builds', class: 'panel popout hit' }, h('i', { class: 'caret' }), head, body);
    el.addEventListener('pointerdown', () => bringToFront(id));
    $('hud').append(el);
    return el;
  }
  el = h('section', { id: 'p-' + id, class: 'panel hit' }, head, body, grip);
  addResizers(el, id);
  head.addEventListener('pointerdown', e => { bringToFront(id); startDrag(e, el, id); });
  grip.addEventListener('pointerdown', e => startDrag(e, el, id, true));
  el.addEventListener('pointerdown', () => bringToFront(id));
  $('hud').append(el);
  return el;
}

function openSite(id) {
  const v = variant();
  overlay.cmd('siteView', { section: id, variant: v ? v.title : null });
}

function renderPanels(force) {
  for (const id of WINDOWS) {
    const p = panels[id];
    const existing = $('p-' + id);
    if (!p || !p.open) { if (existing) existing.remove(); continue; }
    let g;
    if (id === 'builds') {
      // Anchor under the Builds button on the command bar.
      const btn = panels.build && panels.build.open && $('buildsbtn');
      const b = btn ? btn.getBoundingClientRect() : { left: window.innerWidth / 2, width: 0, bottom: 40 };
      const top = b.bottom + 10;
      const w = Math.min(700, window.innerWidth - 24);
      const x = Math.max(12, Math.min(window.innerWidth - w - 12, b.left + b.width / 2 - 40));
      g = { x, y: top, w, h: Math.min(window.innerHeight - top - 20, 640) };
      const elp = panelEl(id);
      elp.style.setProperty('--caret', Math.round(b.left + b.width / 2 - x) + 'px');
    } else {
      g = { ...defaultGeom(id), ...Object.fromEntries(Object.entries(p).filter(([k, v]) => ['x', 'y', 'w', 'h'].includes(k) && v != null)) };
      Object.assign(p, g);
    }
    const el = panelEl(id);
    el.style.left = clampX(g.x, g.w) + 'px';
    el.style.top = clampY(g.y) + 'px';
    el.style.width = g.w + 'px';
    el.style.height = Math.min(g.h, window.innerHeight - 8) + 'px';
    if (id === 'builds') { el.style.height = 'auto'; el.style.maxHeight = g.h + 'px'; }
    el.classList.toggle('locked', !!state.locked);
    if (id === 'build') renderTabs(el);
    else { const sub = PANELS[id].sub(); el.querySelector('.psub').textContent = sub ? '· ' + sub : ''; }
    const body = el.querySelector('.pbody');
    const sig = contentSig(id);
    if (force || body.dataset.sig !== sig) {
      // Each tab keeps its own scroll position.
      const was = body.dataset.sig ? body.dataset.sig.split('|')[0] : null;
      if (was) ui.scroll[was] = body.scrollTop;
      const now = sig.split('|')[0];
      const keep = ui.scroll[now] || 0;
      body.replaceChildren(...[content(id)].flat(Infinity).filter(Boolean));
      body.dataset.sig = sig;
      body.scrollTop = keep;
    }
  }
  orderPanels();
}

// Only rebuild a panel's content when what it shows has changed.
let buildStamp = 0, tierStamp = 0, uiStamp = 0;
function contentSig(id) {
  if (id === 'build') id = buildTab();
  return [id, buildStamp, ui.variant, id === 'builds' ? tierStamp + ':' + uiStamp + ':' + state.buildUrl : '', id === 'settings' ? JSON.stringify([state.opacity, state.scale, state.buildUrl, state.gameOnly, state.focusCheck]) : ''].join('|');
}

function content(id) {
  if (id === 'build') id = buildTab();
  if (id === 'builds') return renderBuilds();
  if (id === 'settings') return renderSettings();
  if (buildError) {
    return h('div', { class: 'error' }, h('b', null, 'Could not read this build. '), buildError,
      h('p', null, 'Pick another build in Builds, open the section on Maxroll with the arrow button, or use Refresh build in Settings.'));
  }
  if (!build) return h('div', { class: 'loading' }, 'Reading the build from Maxroll…');
  return PANELS[id].render(variant());
}

function renderAll(force) {
  if (!state) return;
  document.documentElement.style.setProperty('--op', state.opacity);
  renderPanels(force);
}

// ---------- tooltips ----------

const tipEl = $('tip');
let tipKey = null;

function moveTip(e) {
  const t = e.target.closest && e.target.closest('[data-tip]');
  const key = t && t.getAttribute('data-tip');
  if (!key) { hideTip(); return; }
  if (key !== tipKey) {
    const body = tipFor(key);
    if (!body) { hideTip(); return; }
    tipEl.replaceChildren(...[body].flat(Infinity).filter(Boolean));
    tipEl.classList.toggle('mx', !!tipEl.querySelector(':scope > .mxwrap'));
    tipEl.style.cssText = '';
    const c = tipEl.dataset.c;
    if (c) tipEl.style.setProperty('--c', c);
    tipKey = key;
    tipEl.hidden = false;
  }
  const W = window.innerWidth, H = window.innerHeight;
  const r = tipEl.getBoundingClientRect();
  let x = e.clientX + 20, y = e.clientY + 18;
  if (x + r.width > W - 8) x = e.clientX - r.width - 16;
  if (y + r.height > H - 8) y = Math.max(8, H - r.height - 8);
  tipEl.style.left = Math.max(8, x) + 'px';
  tipEl.style.top = y + 'px';
}

function hideTip() {
  if (tipKey == null) return;
  tipKey = null;
  tipEl.hidden = true;
}

const RARITY = {
  Legendary: 'var(--legendary)', Aspect: 'var(--legendary)', Unique: 'var(--unique)', Mythic: 'var(--mythic)',
  Set: 'var(--set)', Rare: 'var(--rare)', Magic: 'var(--magic)', Seal: 'var(--mythic)', Runeword: 'var(--mythic)'
};
const NODE = {
  n: { label: 'Normal node', c: '#e2d8ca' }, m: { label: 'Magic node', c: 'var(--magic)' }, r: { label: 'Rare node', c: 'var(--rare)' },
  l: { label: 'Legendary node', c: 'var(--legendary)' }, s: { label: 'Glyph socket', c: 'var(--mythic)' },
  g: { label: 'Gate', c: '#7ed67f' }, o: { label: 'Starting node', c: '#7ed67f' }
};

function tipHead(name, type, iconSrc, color) {
  tipEl.dataset.c = color || '';
  return h('div', { class: 'th' },
    h('div', { class: 'tn' }, name),
    h('div', { class: 'tt' }, type),
    iconSrc !== undefined ? h('div', { class: 'ti' }, iconSrc ? h('img', { src: iconSrc, alt: '', referrerpolicy: 'no-referrer' }) : null) : null);
}

function tipFor(key) {
  const [kind, a, b] = key.split(':');
  const v = variant();
  if (!v) return null;
  if (kind === 'i') return itemTip((a === 't' ? v.talisman : v.gear)[Number(b)]);
  if (kind === 's') return treeTip(Number(a));
  if (kind === 'p') return paragonTip(Number(a), Number(b));
  if (kind === 'b') {
    const sk = v.skills.bar[Number(a)];
    return sk && [tipHead(sk.name, `Skill bar slot ${sk.position}`, sk.icon, 'var(--gold)'), sk.description ? h('div', { class: 'tb' }, h('div', { class: 'desc' }, sk.description)) : null];
  }
  if (kind === 'ru') {
    const g = v.gear[Number(a)] && v.gear[Number(a)].gems[Number(b)];
    return g && [tipHead(g.name, `${g.runeKind} Rune`, g.icon, g.runeKind === 'Condition' ? '#e0a050' : '#b08cff'), g.desc ? h('div', { class: 'tb' }, h('div', { class: 'desc' }, g.desc)) : null];
  }
  if (kind === 'oa') {
    const o = v.oath;
    return o && [tipHead(o.name, 'Oath', o.icon, 'var(--gold)'), o.desc ? h('div', { class: 'tb' }, h('div', { class: 'desc' }, o.desc)) : null];
  }
  if (kind === 'sp') {
    const sp = v.skills.spec[0];
    return sp && [tipHead(sp.name, 'Specialization', sp.icon, 'var(--gold)'), sp.description ? h('div', { class: 'tb' }, h('div', { class: 'desc' }, sp.description)) : null];
  }
  if (kind === 'r') {
    const g = rankGroups(v.skills)[Number(a)];
    const node = g && treeNodeByName(v, g.name);
    return g && [tipHead(g.name, `${g.ranks} point${g.ranks === 1 ? '' : 's'}`, g.icon, 'var(--gold)'),
      h('div', { class: 'tb' },
        node && node.desc ? h('div', { class: 'desc' }, node.desc) : null,
        g.ups.length ? h('ul', null, g.ups.map(u => h('li', { class: 'g' }, u.name + (u.ranks > 1 ? ' ×' + u.ranks : '')))) : null)];
  }
  return null;
}

// ---------- Maxroll's own item tooltips ----------
// Main copies each item's tooltip from the Maxroll page (keyed by the planner's item
// index). We show it as is, so the numbers match the site, after keeping only plain
// markup: no scripts, no handlers, no links, images only from Maxroll's asset host.

let mxTips = {};
const MX_TAGS = new Set(['DIV', 'SPAN', 'UL', 'LI', 'P', 'B', 'I', 'EM', 'STRONG', 'BR', 'SMALL', 'SUP', 'SUB']);
const MX_STYLE = /^(\s*(background-image:\s*url\((&quot;|"|')?https:\/\/assets-ng\.maxroll\.gg\/[^)"'\s]+(&quot;|"|')?\)|background-position:[-\d.\sem%px]+|width:[\d.]+(em|%|px)|height:[\d.]+(em|%|px))\s*;?)+$/i;
const mxCache = new Map();

function mxNode(html) {
  if (mxCache.has(html)) return mxCache.get(html).cloneNode(true);
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const clean = el => {
    for (const ch of [...el.children]) {
      if (!MX_TAGS.has(ch.tagName)) { ch.remove(); continue; }
      for (const a of [...ch.attributes]) {
        if (a.name === 'class') continue;
        if (a.name === 'style' && MX_STYLE.test(a.value)) continue;
        ch.removeAttribute(a.name);
      }
      clean(ch);
    }
  };
  const root = doc.body.firstElementChild;
  clean(root);
  const node = document.importNode(root.firstElementChild || root, true);
  mxCache.set(html, node);
  return node.cloneNode(true);
}

const mxHtml = it => it && it.iid != null && mxTips[it.iid];

// The stat lines Maxroll shows (with their real numbers) for the cards and the search.
const mxLineCache = new Map();
function mxLines(it) {
  const html = mxHtml(it);
  if (!html) return null;
  if (mxLineCache.has(html)) return mxLineCache.get(html);
  const n = mxNode(html);
  const lines = [...n.querySelectorAll(':scope > ul > li')].filter(li => !/d4t-list-unique|d4t-list-aspect/.test(li.className)).map(li => {
    const c = li.cloneNode(true);
    c.querySelectorAll('.d4-color-inactive').forEach(x => x.remove());
    return { name: c.textContent.replace(/\s+/g, ' ').trim(), greater: /greater/.test(li.className), temper: /tempered/.test(li.className) };
  }).filter(l => l.name);
  mxLineCache.set(html, lines);
  return lines;
}

function itemTip(it) {
  if (!it) return null;
  const html = mxHtml(it);
  if (html) return h('div', { class: 'mxwrap' }, mxNode(html));
  const c = RARITY[it.kind] || it.color || 'var(--bronze-hi)';
  const body = [];
  if (it.implicits.length) body.push(h('ul', null, it.implicits.map(x => h('li', { class: 'imp' }, x.name))), h('div', { class: 'div' }));
  if (it.affixes.length) body.push(h('ul', null, it.affixes.map(x => h('li', { class: x.greater ? 'g' : null }, x.name + (x.greater ? '  (Greater)' : '')))));
  if (it.tempers.length) body.push(h('ul', null, it.tempers.map(x => h('li', { class: 'tmp' }, x.name))));
  if (it.special.length) body.push(h('ul', null, it.special.map(x => h('li', { class: 'sp' }, x.name))));
  const powers = (it.aspectPowers && it.aspectPowers.length ? it.aspectPowers : []).concat(it.power ? [it.power] : []);
  if (powers.length) body.push(h('div', { class: 'div' }), ...powers.map(p => h('div', { class: 'pw' + (it.kind === 'Unique' || it.kind === 'Mythic' ? ' u' : '') }, p)));
  if (it.gems.length) body.push(h('div', { class: 'div' }), h('div', { class: 'gemrow' }, it.gems.map(g => h('span', null, g.icon ? h('img', { src: g.icon, alt: '', referrerpolicy: 'no-referrer' }) : null, g.name))));
  const type = [it.kind === 'Aspect' ? 'Legendary' : it.kind, it.slotName].filter(Boolean).join(' ') + (it.base ? ` · ${it.base}` : '');
  return [tipHead(it.name, type, it.icon || null, c), body.length ? h('div', { class: 'tb' }, body) : null];
}

let treeIndex = null, treeIndexFor = null;
function treeNode(id) {
  const v = variant();
  const tr = build.trees && v.skills.treeClass && build.trees[v.skills.treeClass];
  if (!tr) return null;
  if (treeIndexFor !== tr) { treeIndex = {}; for (const n of tr.nodes) treeIndex[n.id] = n; treeIndexFor = tr; }
  return treeIndex[id];
}
function treeNodeByName(v, name) {
  const tr = build.trees && v.skills.treeClass && build.trees[v.skills.treeClass];
  return tr && tr.nodes.find(n => n.name === name);
}

function treeTip(id) {
  const n = treeNode(id);
  if (!n) return null;
  const v = variant();
  const pts = (v.skills.treePoints || {})[id] || 0;
  const type = n.kind === 'mod' ? 'Skill upgrade' : n.kind === 'passive' ? 'Passive skill' : 'Active skill';
  return [tipHead(n.name, type, n.icon || null, pts ? 'var(--gold)' : '#b3a48f'),
    h('div', { class: 'tb' },
      h('div', { class: 'meta' }, pts ? h('span', { class: 'ok' }, 'Taken in this build') : h('span', { class: 'no' }, 'Not taken'),
        n.kind !== 'mod' ? h('span', null, 'Rank ', h('b', null, `${pts}/${n.max}`)) : null),
      n.desc ? h('div', { class: 'desc' }, n.desc) : null)];
}

function paragonTip(bi, cell) {
  const v = variant();
  const b = v.paragon.boards[bi];
  const grid = b && build.boards && build.boards[b.id];
  if (!grid) return null;
  const k = grid.grid[cell];
  const info = (grid.cells && build.pnodes && build.pnodes[grid.cells[cell]]) || {};
  const taken = (b.sel || []).includes(cell);
  const status = h('div', { class: 'meta' }, taken ? h('span', { class: 'ok' }, 'Taken in this build') : h('span', { class: 'no' }, 'Not taken'), h('span', null, `Board ${b.n}: ${b.board}`));
  if (k === 's' && b.glyph) {
    const gl = (build.glyphs && build.glyphs[b.glyphId]) || {};
    return [tipHead(b.glyph, `Glyph · level ${b.glyphLevel || '?'}`, gl.icon || null, 'var(--mythic)'),
      h('div', { class: 'tb' }, status, gl.desc ? h('div', { class: 'desc' }, gl.desc) : null)];
  }
  const def = NODE[k] || NODE.n;
  return [tipHead(info.name || def.label, def.label, info.icon || (k === 'g' || k === 'o' ? undefined : null), def.c),
    h('div', { class: 'tb' }, status,
      info.lines && info.lines.length ? h('ul', null, info.lines.map(l => h('li', null, l))) : null,
      info.desc ? h('div', { class: 'pw' }, info.desc) : null)];
}

// ---------- gear ----------

function itemCard(it, idx, list) {
  // Maxroll's stat lines (real numbers) once its tooltips are in, else the build's affix names.
  const mx = mxLines(it);
  const lines = mx ? mx.filter(l => !l.temper).slice(0, 4).map(a => h('li', { class: a.greater ? 'g' : null }, a.name))
    : it.affixes.slice(0, 4).map(a => h('li', { class: a.greater ? 'g' : null }, a.name));
  const search = searchText(it);
  return h('div', { class: `item rar-${it.kind}`, 'data-tip': `i:${list}:${idx}`, 'data-search': search, onclick: () => findOnTrade(it) },
    h('div', { class: 'slotico' }, img(it.icon)),
    h('div', { class: 'slot' }, it.slotName, h('span', { class: 'kind' }, it.kind === 'Aspect' ? 'Legendary' : it.kind)),
    h('div', { class: 'iname' }, it.name),
    lines.length ? h('ul', { class: 'mini' }, lines) : null,
    it.gems.length ? h('div', { class: 'gems' }, it.gems.map(g => g.icon ? h('img', { src: g.icon, alt: '', referrerpolicy: 'no-referrer', onerror: e => e.target.remove() }) : null)) : null);
}

function applyFind(root) {
  const words = ui.find.trim().toLowerCase().split(/\s+/).filter(Boolean);
  root.querySelectorAll('.item, .dslot').forEach(card => {
    const s = card.dataset.search || '';
    const hit = words.length && words.every(w => s.includes(w));
    card.classList.toggle('hit', !!hit);
    card.classList.toggle('dim', words.length > 0 && !hit);
  });
}

// ---------- gear: Maxroll-style paperdoll when the window is wide, cards when narrow ----------

const MEDIA = f => `https://assets-ng.maxroll.gg/d4-tools/static/media/${f}.webp`;
const CLASS_ART = {
  Sorcerer: 'sorcerer-v2.fa0ff493', Druid: 'druid-v2.da03569b', Barbarian: 'barbarian-v2.d6390af0', Rogue: 'rogue-v2.fba73149',
  Necromancer: 'necromancer-v2.93711d23', Spiritborn: 'spiritborn-v2.9c7d6b55', Paladin: 'paladin-v2.56b5c207', Warlock: 'warlock-v2.aafb9508'
};
const DOLL_LEFT = ['4', '5', '13', '14', '15', '7'];   // helm, chest, gloves, pants, boots, main hand
const DOLL_RIGHT = ['18', '16', '17', '6'];            // amulet, rings, off hand (other weapons follow)
const rarityLabel = it => it.kind === 'Aspect' ? 'Legendary' : it.kind === 'Item' ? '' : it.kind;
const shortName = it => it.kind === 'Aspect' ? it.name.replace(/^Aspect of (the )?/i, '').replace(/ Aspect(?= \+|$)/g, '').replace(/ \+ Aspect of (the )?/gi, ' + ') : it.name;
const searchText = it => [it.slotName, it.name, it.kind, it.base, ...it.affixes.map(a => a.name), ...it.tempers.map(a => a.name), ...it.special.map(a => a.name), ...(mxLines(it) || []).map(a => a.name)].join(' ').toLowerCase();

function dollSlot(it, idx, side) {
  const gems = it.gems.filter(g => !g.rune && g.icon);
  return h('div', { class: `dslot ${side} rar-${it.kind}`, 'data-tip': `i:g:${idx}`, 'data-search': searchText(it), onclick: () => findOnTrade(it) },
    h('div', { class: 'dico' }, img(it.icon),
      gems.length ? h('div', { class: 'dgems' }, gems.map(g => h('img', { src: g.icon, alt: '', referrerpolicy: 'no-referrer', onerror: e => e.target.remove() }))) : null),
    h('div', { class: 'dtxt' },
      h('div', { class: 'dn' }, shortName(it)),
      h('div', { class: 'dt' }, [rarityLabel(it), it.slotName].filter(Boolean).join(' '))));
}

function renderDoll(v) {
  const bySlot = new Map(v.gear.map((it, i) => [it.slot, [it, i]]));
  const used = new Set();
  const col = (slots, side) => slots.map(sl => { const e = bySlot.get(sl); if (!e) return null; used.add(sl); return dollSlot(e[0], e[1], side); });
  const left = col(DOLL_LEFT, 'l');
  const right = col(DOLL_RIGHT, 'r');
  v.gear.forEach((it, i) => { if (!used.has(it.slot)) right.push(dollSlot(it, i, 'r')); });

  const runes = [];
  v.gear.forEach((it, gi) => it.gems.forEach((g, ri) => { if (g.rune) runes.push({ g, key: `ru:${gi}:${ri}`, item: gi }); }));
  const runeRow = runes.length ? h('div', { class: 'druneblock' }, h('div', { class: 'deyebrow' }, 'Runes'),
    h('div', { class: 'drunes' }, runes.map((r, i) => [
      i > 0 ? h('i', { class: 'rlink' + (runes[i - 1].item === r.item ? ' pair' : '') }) : null,
      h('div', { class: 'drune', 'data-tip': r.key }, h('div', { class: 'rico' }, img(r.g.icon)), h('span', null, r.g.name))
    ]))) : null;

  const bar = v.skills && v.skills.bar && v.skills.bar.length ? h('div', { class: 'dskillblock' }, h('div', { class: 'deyebrow' }, 'Skills'),
    h('div', { class: 'dskills' }, v.skills.bar.map((b, i) => h('div', { class: 'dskill', 'data-tip': `b:${i}` }, img(b.icon))))) : null;

  const art = CLASS_ART[build && build.className];
  return h('div', { class: 'doll' },
    h('div', { class: 'dbg' }),
    art ? h('div', { class: 'dart', style: `background-image:url(${MEDIA(art)})` }) : null,
    h('div', { class: 'dcols' }, h('div', { class: 'dcol l' }, left), h('div', { class: 'dmid' }), h('div', { class: 'dcol r' }, right)),
    runeRow, bar);
}

function renderGear(v) {
  const grid = h('div', { class: 'items list' }, v.gear.map((it, i) => itemCard(it, i, 'g')));
  const view = h('div', { class: 'gearview' }, v.gear.length ? [renderDoll(v), grid] : h('div', { class: 'empty' }, 'No gear listed for this variant.'));
  const find = h('input', {
    class: 'find', type: 'search', placeholder: 'Check a drop: slot, item or affix (e.g. "ring attack speed")',
    value: ui.find, oninput: e => { ui.find = e.target.value; applyFind(view); }
  });
  applyFind(view);
  return [find, h('div', { class: 'hint' }, 'Hover any piece for its full tooltip. Click it to find it on diablo.trade. Widen the window for the character view.'),
    view, notes('Gear guide notes', v.notes.gear, 'gear')];
}

// ---------- trade: the build's pieces, found on diablo.trade in your browser ----------
// diablo.trade has no public API and its bot check rejects pages shown inside apps,
// so this opens the site in your own browser with the item's name on the clipboard.

const TRADE_HOME = 'https://diablo.trade/listings/items';

// What to search for: uniques and mythics by name, legendaries by their aspect.
function tradeQuery(it) {
  if (it.kind === 'Aspect') return shortName(it).split(' + ')[0];
  return it.name;
}

function findOnTrade(it) {
  const q = tradeQuery(it);
  if (!q) return;
  overlay.cmd('copy', q);
  overlay.cmd('external', TRADE_HOME);
}

function renderTrade(v) {
  const rows = v.gear.map((it, i) => h('div', { class: `trow rar-${it.kind}`, 'data-tip': `i:g:${i}`, onclick: () => findOnTrade(it) },
    h('div', { class: 'slotico' }, img(it.icon)),
    h('div', { class: 'ttx' }, h('div', { class: 'iname' }, shortName(it)), h('div', { class: 'slot' }, [rarityLabel(it), it.slotName].filter(Boolean).join(' '))),
    h('button', { class: 'btn' }, 'Find')));
  return [
    h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => overlay.cmd('external', TRADE_HOME) }, 'Open diablo.trade')),
    h('div', { class: 'hint' }, 'Opens in your web browser, where your diablo.trade sign-in lives. Find copies the piece\'s name: click the site\'s search box and press Ctrl+V. Clicking a piece on the Gear tab does the same.'),
    v.gear.length ? h('div', { class: 'tlistx' }, rows) : h('div', { class: 'empty' }, 'No gear listed for this variant.')
  ];
}

// ---------- talisman: the wheel, like the game and Maxroll ----------

// Charm positions around the seal, in Maxroll's order (slots 21 to 26).
const CHARM_POS = [0, 2, 4, 5, 1, 3];

function renderTalisman(v) {
  if (!v.talisman.length && !v.oath) return h('div', { class: 'empty' }, 'No talisman listed for this variant.');
  const seal = v.talisman.map((t, i) => [t, i]).find(([t]) => t.kind === 'Seal');
  const charms = v.talisman.map((t, i) => [t, i]).filter(([t]) => t.kind !== 'Seal');
  const sock = ([t, i], cls, style) => h('div', { class: 'tsock ' + cls, style, 'data-tip': `i:t:${i}` }, h('div', { class: 'tsimg' }, img(t.icon)));
  const wheel = h('div', { class: 'twheel' },
    h('div', { class: 'tart', style: `background-image:url(${MEDIA('talismans.7864b0c3')})` }),
    seal ? sock(seal, 'seal', `background-image:url(${MEDIA('seal-slot.50adcaff')})`) : null,
    charms.slice(0, 6).map((c, n) => sock(c, 'charm', `--i:${CHARM_POS[n]};background-image:url(${MEDIA('filled-charm-slot.49b415f2')})`)));
  const list = h('ul', { class: 'tlist' }, [seal, ...charms].filter(Boolean).map(([t, i]) =>
    h('li', { class: `rar-${t.kind}`, 'data-tip': `i:t:${i}` }, h('span', { class: 'tlf' }, img(t.icon)), h('span', { class: 'tln' }, t.name))));
  return [
    v.talisman.length ? h('div', { class: 'sec' }, 'Talisman') : null,
    v.talisman.length ? h('div', { class: 'talview' }, wheel, list) : null,
    v.oath ? h('div', { class: 'sec' }, 'Oath') : null,
    v.oath ? h('div', { class: 'oath', 'data-tip': 'oa' }, h('div', { class: 'oico' }, v.oath.icon ? img(v.oath.icon) : svgIcon(ICONS.talisman || ICONS.overview)), h('div', { class: 'oname' }, v.oath.name)) : null
  ];
}
// ---------- skills ----------

function rankGroups(s) {
  const groups = [], byName = {};
  for (const t of s.totals) {
    const base = s.totals
      .filter(o => o !== t && t.name.startsWith(o.name) && /^[\s:]/.test(t.name.slice(o.name.length)))
      .sort((a, b) => b.name.length - a.name.length)[0];
    if (base && byName[base.name]) byName[base.name].ups.push({ name: t.name.slice(base.name.length).replace(/^[\s:]+/, ''), ranks: t.ranks });
    else { const g = { ...t, ups: [] }; byName[t.name] = g; groups.push(g); }
  }
  return groups;
}

function mapBox(svg, cls) {
  if (!svg) return null;
  const wrap = h('div', { class: 'mapwrap ' + (cls || '') }, svg);
  const fit = h('button', { class: 'pbtn', title: 'Fit (or double-click the map)', onclick: () => svg.dispatchEvent(new MouseEvent('dblclick')) }, svgIcon(ICONS.fit));
  wrap.append(h('div', { class: 'mtools' }, fit));
  return wrap;
}

function renderSkills(v) {
  const s = v.skills;
  const groups = rankGroups(s);
  const tree = s.treeClass && build.trees && build.trees[s.treeClass];
  return [
    s.bar.length ? h('div', { class: 'skillbar' }, s.bar.map((b, i) =>
      h('div', { class: 'sb', 'data-tip': 'b:' + i },
        h('div', { class: 'frame' }, img(b.icon), h('div', { class: 'key' }, b.position)),
        h('div', { class: 'nm' }, b.name)))) : null,
    s.spec.map(sp => h('div', { class: 'spec', 'data-tip': 'sp' }, img(sp.icon),
      h('div', null, h('div', { class: 'lab' }, 'Specialization'), h('b', null, sp.name)))),
    tree ? [h('div', { class: 'sec' }, 'Skill tree', h('span', { class: 'n' }, `${s.points} points`)),
      mapBox(window.DovBoards && DovBoards.drawSkillTree(tree, s.treePoints), 'tall'),
      h('div', { class: 'maphint' }, 'Scroll to zoom, drag to move, double-click to fit. Hover a node for details.')] : null,
    groups.length ? h('div', { class: 'sec' }, 'Points by skill') : null,
    groups.length ? h('div', { class: 'ranks' }, groups.map((g, i) =>
      h('div', { class: 'rk', 'data-tip': 'r:' + i }, img(g.icon), h('div', { class: 'nm' }, g.name), h('div', { class: 'n' }, g.ranks),
        g.ups.length ? h('div', { class: 'ups' }, g.ups.map(u => h('span', { class: 'up' }, u.name))) : null))) : null,
    s.order.length ? h('details', { class: 'notes', open: !!ui.notesOpen.order, ontoggle: e => { ui.notesOpen.order = e.target.open; } },
      h('summary', null, 'Point order while leveling'),
      h('ol', { class: 'order' }, s.order.map(o => h('li', null, h('span', { class: 'pts' }, o.from === o.to ? o.from : `${o.from}-${o.to}`), h('span', null, o.name))))) : null,
    notes('Skill guide notes', v.notes.skills, 'skills')
  ];
}

// ---------- paragon ----------

function renderParagon(v) {
  const p = v.paragon;
  const map = window.DovBoards && build.boards ? DovBoards.drawParagon(p.boards, build.boards, { nodes: build.pnodes, glyphs: build.glyphs }) : null;
  const dot = (c, label) => h('span', null, h('i', { style: `background:${c}` }), label);
  return [
    map ? [h('div', { class: 'sec' }, 'Paragon map', h('span', { class: 'n' }, `${p.nodes} nodes`)),
      mapBox(map, 'xtall'),
      h('div', { class: 'maplegend' }, dot('#d8cfc2', 'Normal'), dot('#3c58d6', 'Magic'), dot('#b8951f', 'Rare'), dot('#c2581c', 'Legendary'), dot('#7a3fc0', 'Glyph'), dot('#5fc46a', 'Gate')),
      h('div', { class: 'maphint' }, 'Lit nodes are the ones to take. Boards are already rotated and in place. Scroll to zoom, drag to move.')] : null,
    h('div', { class: 'sec' }, 'Boards in order'),
    p.boards.length ? h('div', { class: 'boardchips' }, p.boards.map(b =>
      h('div', { class: 'bchip' }, h('div', { class: 'no' }, b.n),
        h('div', null, h('div', { class: 'bn' }, b.board),
          b.glyph ? h('div', { class: 'gl' }, `${b.glyph}${b.glyphLevel ? ' · ' + b.glyphLevel : ''}`) : null,
          h('div', { class: 'rot' }, b.rotation ? `Rotated ${b.rotation}°` : 'No rotation'))))) : h('div', { class: 'empty' }, 'No Paragon boards listed for this variant.'),
    notes('Paragon guide notes', v.notes.paragon, 'paragon')
  ];
}

// ---------- guide, mercs ----------

function renderOverview(v) {
  return [
    h('div', { class: 'sec' }, build.title),
    h('dl', { class: 'facts' },
      build.author ? [h('dt', null, 'Author'), h('dd', null, build.author)] : null,
      [h('dt', null, 'Variant'), h('dd', null, v.title)],
      build.updatedAt ? [h('dt', null, 'Updated'), h('dd', null, new Date(build.updatedAt).toLocaleDateString())] : null),
    hasText(build.overview) ? [h('div', { class: 'sec' }, 'How it plays'), richText(build.overview)] : null,
    notes('Frequently asked questions', build.faq, 'faq'),
    notes('Changelog', build.changelog, 'changelog')
  ];
}

function renderMercs(v) {
  const m = v.merc;
  if (!m) return [h('div', { class: 'empty' }, 'No mercenaries listed for this variant.'), notes('Mercenary notes', v.notes.merc, 'merc')];
  return [
    h('dl', { class: 'facts' },
      m.primary ? [h('dt', null, 'Hired'), h('dd', null, m.primary)] : null,
      m.skills.length ? [h('dt', null, 'Skills'), h('dd', null, m.skills.join(', '))] : null,
      m.reinforcement ? [h('dt', null, 'Reinforcement'), h('dd', null, m.reinforcement)] : null,
      m.reinforcementSkill ? [h('dt', null, 'Its skill'), h('dd', null, m.reinforcementSkill)] : null,
      m.trigger ? [h('dt', null, 'Trigger'), h('dd', null, m.trigger)] : null),
    notes('Mercenary notes', v.notes.merc, 'merc')
  ];
}

// ---------- builds ----------

const CLASS_COLORS = {
  Barbarian: '#d06a3a', Druid: '#86b35c', Necromancer: '#7fd0c0', Rogue: '#d6bb5a',
  Sorcerer: '#6fa2ef', Spiritborn: '#4fd0a6', Paladin: '#eccf7f', Warlock: '#b884e6'
};

function renderBuilds() {
  if (!tiers || !tiers.tiers) {
    return [h('div', { class: 'loading' }, tiers && tiers.error ? tiers.error : 'Loading the Maxroll tier list…'),
      h('div', { class: 'row', style: 'justify-content:center' }, h('button', { class: 'btn', onclick: () => overlay.cmd('refreshTiers') }, 'Try again'))];
  }
  const shown = tiers.tiers.filter(t => ui.showAllTiers || t.tier === 'S' || t.tier === 'A');
  const classes = [...new Set(tiers.tiers.flatMap(t => t.builds.map(b => b.className)).filter(Boolean))].sort();
  const current = (state.buildUrl || '').replace(/\/$/, '');
  const age = tiers.fetchedAt ? Math.round((Date.now() - tiers.fetchedAt) / 60000) : null;
  const rerender = () => { uiStamp++; renderAll(); };
  return [
    h('div', { class: 'filters' },
      h('button', { class: 'pill' + (!ui.classFilter ? ' on' : ''), onclick: () => { ui.classFilter = ''; rerender(); } }, 'All classes'),
      classes.map(c => h('button', {
        class: 'pill' + (ui.classFilter === c ? ' on' : ''), style: `--cc:${CLASS_COLORS[c] || 'var(--dim)'}`,
        onclick: () => { ui.classFilter = ui.classFilter === c ? '' : c; rerender(); }
      }, h('i', { class: 'dot' }), c))),
    shown.map(t => {
      const list = t.builds.filter(b => !ui.classFilter || b.className === ui.classFilter);
      if (!list.length) return null;
      return [
        h('div', { class: 'sec tierhead' }, h('span', { class: 'tier t' + t.tier }, t.tier), 'Tier', h('span', { class: 'n' }, `${list.length} builds`)),
        h('div', { class: 'tierlist' }, list.map(b => {
          const on = b.url.replace(/\/$/, '') === current;
          return h('button', {
            class: 'buildpick' + (on ? ' on' : ''), style: `--cc:${CLASS_COLORS[b.className] || 'var(--dim)'}`, title: b.className || '',
            onclick: () => {
              if (!on) {
                build = null; buildError = null; buildStamp++;
                overlay.cmd('url', { url: b.url, name: b.name });
              }
              panels.builds = { ...(panels.builds || {}), open: false };
              const bw = panels.build || (panels.build = {});
              bw.open = true; bw.z = Date.now();
              saveLayout();
              renderAll();
            }
          }, h('i', { class: 'dot' }), h('span', { class: 'bn' }, b.name), on ? h('span', { class: 'cur' }, 'Current') : null);
        }))
      ];
    }),
    h('div', { class: 'tierfoot' },
      h('button', { class: 'btn', onclick: () => { ui.showAllTiers = !ui.showAllTiers; rerender(); } }, ui.showAllTiers ? 'Show S and A only' : 'Show B, C and D too'),
      h('button', { class: 'btn', onclick: () => { tiers = null; tierStamp++; renderAll(); overlay.cmd('refreshTiers'); } }, 'Refresh'),
      h('span', { class: 'age' }, age != null ? `Updated ${age < 60 ? age + ' min' : Math.round(age / 60) + ' h'} ago` : ''))
  ];
}

// ---------- settings ----------

function renderSettings() {
  const k = state.hotkeys;
  const rows = [
    ...state.sections.filter(s => state.sectionHotkeys[s.id]).map(s => [state.sectionHotkeys[s.id], 'Open or close ' + s.label]),
    [k.nextVariant, 'Next build variant'],
    [k.toggleLock, 'Lock: mouse always goes to the game'],
    [k.toggleVisible, 'Show or hide everything'],
    [k.closeAll, 'Close all panels'],
    [k.opacityUp, 'More opaque'],
    [k.opacityDown, 'Less opaque']
  ].filter(r => r[0]);
  const url = h('input', { type: 'text', value: state.buildUrl, spellcheck: 'false' });
  return [
    h('div', { class: 'field' }, h('label', null, 'Panel opacity', h('span', null, Math.round(state.opacity * 100) + '%')),
      h('input', { type: 'range', min: '0.35', max: '1', step: '0.01', value: state.opacity, oninput: e => { document.documentElement.style.setProperty('--op', e.target.value); }, onchange: e => overlay.cmd('opacity', e.target.value) })),
    h('div', { class: 'field' }, h('label', null, 'Size', h('span', null, Math.round(state.scale * 100) + '%')),
      h('input', { type: 'range', min: '0.7', max: '1.6', step: '0.05', value: state.scale, onchange: e => overlay.cmd('scale', e.target.value) })),
    h('div', { class: 'field' }, h('label', null, 'Maxroll build guide link'), url),
    h('div', { class: 'row' },
      h('button', { class: 'btn primary', onclick: () => { build = null; buildError = null; buildStamp++; renderAll(); overlay.cmd('url', url.value.trim()); } }, 'Load build'),
      h('button', { class: 'btn', onclick: () => { build = null; buildError = null; buildStamp++; renderAll(); overlay.cmd('reload'); } }, 'Refresh build'),
      h('button', { class: 'btn', onclick: () => { dockPos = null; panels = {}; overlay.cmd('resetLayout'); } }, 'Reset layout')),
    h('div', { class: 'sec' }, 'Hotkeys'),
    h('div', { class: 'keys' }, rows.flatMap(([key, what]) => [h('kbd', null, pretty(key)), h('span', null, what)])),
    h('div', { class: 'sec' }, 'Overlay'),
    h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: state.gameOnly !== false, onchange: e => overlay.cmd('gameOnly', e.target.checked) }),
      h('span', null, 'Only show over Diablo IV (hide when another window is in front)')),
    state.gameOnly !== false && state.focusCheck && state.focusCheck !== 'on' ? h('div', { class: 'hint warn' }, 'Not working: the window check ' + state.focusCheck + '. If you run from source, close the overlay and start it again with start.bat so it installs what it needs.') : null,
    h('div', { class: 'hint' }, `Version ${state.appVersion || '?'}${updateText() ? ' · ' + updateText() : ''}`),
    h('div', { class: 'row' },
      state.update && state.update.state === 'ready' ? h('button', { class: 'btn primary', onclick: () => overlay.cmd('installUpdate') }, 'Restart and update') : null,
      state.canUpdate ? h('button', { class: 'btn', onclick: () => overlay.cmd('checkUpdate') }, 'Check for updates') : null,
      h('button', { class: 'btn', onclick: () => overlay.cmd('quit') }, 'Quit overlay'))
  ];
}

// ---------- wiring ----------

overlay.onState(s => {
  const first = !state;
  state = s;
  if (typeof s.variant === 'number') ui.variant = s.variant;
  panels = JSON.parse(JSON.stringify(s.panels || {}));
  dockPos = s.dock || null;
  document.documentElement.style.setProperty('--op', s.opacity);
  if (first && !Object.keys(panels).length) {
    // First run: start with the build picker and gear open.
    panels.build = { open: true, tab: 'gear', z: 2 };
    panels.builds = { open: true, z: 1 };
    saveLayout();
  } else if (first && !Object.values(panels).some(p => p && p.open)) {
    // Nothing open (there is no command bar any more): bring the build window back.
    panels.build = { ...(panels.build || {}), open: true, tab: buildTab(), z: Date.now() };
    saveLayout();
  }
  renderAll();
});

overlay.onTiers(t => { tiers = t; tierStamp++; renderAll(); });

overlay.onTips(t => {
  if (!t || !t.tips || (state && t.buildUrl !== state.buildUrl)) return;
  mxTips = t.tips;
  buildStamp++;
  tipKey = null;
  renderAll();
});

overlay.onBuild(b => {
  mxTips = {};
  if (b && b.error) { build = null; buildError = b.error; }
  else { build = b; buildError = null; }
  if (build && ui.variant >= build.variants.length) ui.variant = 0;
  buildStamp++;
  treeIndexFor = null;
  renderAll();
});

window.addEventListener('resize', () => renderAll());
