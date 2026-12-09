// Draws the skill tree and the Paragon boards as SVG, with the game's own icons
// (served by Maxroll), framed by node type. Every node carries a data-tip key so the
// HUD can show a tooltip for it. Maps can be zoomed with the wheel and dragged to pan.
// Pure DOM calls (no innerHTML).
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  function s(tag, attrs, ...kids) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null && v !== false) el.setAttribute(k, v);
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }

  // Shared shapes for clipping icons (in each image's own box).
  function defs(extra) {
    return s('defs', null,
      s('clipPath', { id: 'cl-sq', clipPathUnits: 'objectBoundingBox' }, s('rect', { x: 0, y: 0, width: 1, height: 1, rx: 0.16 })),
      s('clipPath', { id: 'cl-ci', clipPathUnits: 'objectBoundingBox' }, s('circle', { cx: 0.5, cy: 0.5, r: 0.5 })),
      s('clipPath', { id: 'cl-di', clipPathUnits: 'objectBoundingBox' }, s('polygon', { points: '0.5,0 1,0.5 0.5,1 0,0.5' })),
      s('radialGradient', { id: 'bg-glow', cx: '50%', cy: '45%', r: '65%' },
        s('stop', { offset: '0%', 'stop-color': '#2a1c18' }), s('stop', { offset: '100%', 'stop-color': '#0c0a0b' })),
      s('linearGradient', { id: 'frame-gold', x1: 0, y1: 0, x2: 0, y2: 1 },
        s('stop', { offset: '0%', 'stop-color': '#f4d79a' }), s('stop', { offset: '55%', 'stop-color': '#b8863f' }), s('stop', { offset: '100%', 'stop-color': '#6d4b22' })),
      extra || null);
  }

  // An icon that quietly disappears if it fails to load (the frame stays).
  function icon(href, x, y, w, h, clip) {
    if (!href) return null;
    const im = s('image', { href, x, y, width: w, height: h, preserveAspectRatio: 'xMidYMid slice', 'clip-path': clip ? `url(#${clip})` : null, class: 'ic' });
    im.addEventListener('error', () => im.remove(), { once: true });
    return im;
  }

  // ---------- pan and zoom ----------
  // Wheel zooms at the cursor, drag pans, double-click fits again.
  function panZoom(svg, box) {
    let vb = { ...box };
    const apply = () => svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    apply();
    const toLocal = e => {
      const r = svg.getBoundingClientRect();
      const sc = Math.max(vb.w / r.width, vb.h / r.height);
      const ox = (r.width * sc - vb.w) / 2, oy = (r.height * sc - vb.h) / 2;
      return { x: vb.x - ox + (e.clientX - r.left) * sc, y: vb.y - oy + (e.clientY - r.top) * sc, sc };
    };
    svg.addEventListener('wheel', e => {
      e.preventDefault();
      const p = toLocal(e);
      const f = Math.exp(e.deltaY * 0.0015);
      const nw = Math.min(box.w * 1.2, Math.max(box.w / 12, vb.w * f));
      const k = nw / vb.w;
      vb = { x: p.x - (p.x - vb.x) * k, y: p.y - (p.y - vb.y) * k, w: vb.w * k, h: vb.h * k };
      apply();
    }, { passive: false });
    let drag = null;
    svg.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, vb: { ...vb }, sc: toLocal(e).sc, moved: false };
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener('pointermove', e => {
      if (!drag) return;
      const dx = (e.clientX - drag.x) * drag.sc, dy = (e.clientY - drag.y) * drag.sc;
      if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
      vb = { ...drag.vb, x: drag.vb.x - dx, y: drag.vb.y - dy };
      apply();
      svg.classList.toggle('panning', drag.moved);
    });
    const end = () => { drag = null; svg.classList.remove('panning'); };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
    svg.addEventListener('dblclick', () => { vb = { ...box }; apply(); });
  }

  // ---------- Paragon ----------
  // grid letters: . empty, n normal, m magic, r rare, l legendary, s glyph socket, g gate, o start.
  const turn = (c, r, rot, w) => {
    for (let i = 0; i < rot; i++) { const nc = w - 1 - r; r = c; c = nc; }
    return [c, r];
  };

  function drawParagon(list, grids, opts = {}) {
    const placed = (list || []).filter(b => grids && grids[b.id]);
    if (!placed.length) return null;
    const W = 21, GAP = 1.2, STEP = W + GAP;
    const xs = placed.map(b => b.x), ys = placed.map(b => b.y);
    const minX = Math.min(...xs), minY = Math.min(...ys);
    const vw = (Math.max(...xs) - minX + 1) * STEP - GAP, vh = (Math.max(...ys) - minY + 1) * STEP - GAP;
    const glyphs = opts.glyphs || {};

    const svg = s('svg', { class: 'pmap', role: 'img', preserveAspectRatio: 'xMidYMid meet' }, defs());
    const layer = s('g'), top = s('g');
    placed.forEach((b, bi) => {
      const grid = grids[b.id];
      const w = grid.width || W;
      const ox = (b.x - minX) * STEP, oy = (b.y - minY) * STEP;
      const sel = new Set(b.sel || []);
      const g = s('g', { class: 'pboard' });
      g.append(s('rect', { class: 'pbg', x: ox - 0.35, y: oy - 0.35, width: w - 0.3, height: w - 0.3, rx: 0.9 }));
      g.append(s('rect', { class: 'pbg-edge', x: ox - 0.1, y: oy - 0.1, width: w - 0.8, height: w - 0.8, rx: 0.7 }));
      let socket = null;
      for (let i = 0; i < grid.grid.length; i++) {
        const k = grid.grid[i];
        if (k === '.') continue;
        const [c, r] = turn(i % w, Math.floor(i / w), b.rot || 0, w);
        const cx = ox + c + 0.3, cy = oy + r + 0.3;
        const on = sel.has(i);
        const info = grid.cells && opts.nodes ? opts.nodes[grid.cells[i]] : null;
        const tip = `p:${bi}:${i}`;
        const cls = 'pn k' + k + (on ? ' on' : '');
        if (k === 's') {
          socket = [cx, cy];
          const gl = b.glyphId && glyphs[b.glyphId];
          g.append(s('g', { class: cls, 'data-tip': tip },
            s('circle', { class: 'fr', cx, cy, r: 0.78 }),
            icon(gl && gl.icon, cx - 0.66, cy - 0.66, 1.32, 1.32, 'cl-ci'),
            s('circle', { class: 'rim', cx, cy, r: 0.78 })));
        } else if (k === 'g' || k === 'o') {
          g.append(s('g', { class: cls, 'data-tip': tip },
            s('rect', { class: 'fr', x: cx - 0.42, y: cy - 0.42, width: 0.84, height: 0.84, rx: 0.12, transform: `rotate(45 ${cx} ${cy})` })));
        } else {
          const size = k === 'l' ? 1.18 : k === 'r' ? 0.92 : k === 'm' ? 0.8 : 0.66;
          const h = size / 2;
          g.append(s('g', { class: cls, 'data-tip': tip },
            s('rect', { class: 'fr', x: cx - h, y: cy - h, width: size, height: size, rx: size * 0.16 }),
            k !== 'n' || on ? icon(info && info.icon, cx - h + 0.07, cy - h + 0.07, size - 0.14, size - 0.14, 'cl-sq') : null,
            s('rect', { class: 'rim', x: cx - h, y: cy - h, width: size, height: size, rx: size * 0.16 })));
        }
      }
      layer.append(g);
      top.append(s('text', { class: 'plab', x: ox + 0.7, y: oy + 1.55 }, s('tspan', { class: 'num' }, b.n + '  '), b.board));
      if (b.glyph && socket) {
        top.append(s('text', { class: 'pglyph', x: socket[0], y: socket[1] - 1.25, 'text-anchor': 'middle' },
          b.glyph + (b.glyphLevel ? ` · ${b.glyphLevel}` : '')));
      }
    });
    svg.append(s('rect', { class: 'mapbg', x: -50, y: -50, width: vw + 100, height: vh + 100, fill: 'url(#bg-glow)' }), layer, top);
    panZoom(svg, { x: -0.8, y: -0.8, w: vw + 1.6, h: vh + 1.6 });
    return svg;
  }

  // ---------- Skill tree ----------
  function drawSkillTree(tree, points) {
    if (!tree || !tree.nodes || !tree.nodes.length) return null;
    points = points || {};
    const byId = {};
    for (const n of tree.nodes) byId[n.id] = n;
    const nbrs = {};
    for (const [a, b] of tree.links) {
      (nbrs[a] = nbrs[a] || []).push(b);
      (nbrs[b] = nbrs[b] || []).push(a);
    }
    const taken = id => (points[id] || 0) > 0;
    // A junction is on the path when a taken upgrade hangs off it, or it joins two lit parts.
    const lit = {};
    for (const n of tree.nodes) lit[n.id] = taken(n.id);
    for (let pass = 0; pass < 3; pass++) {
      for (const n of tree.nodes) {
        if (n.kind !== 'hub' || lit[n.id]) continue;
        const ns = (nbrs[n.id] || []).filter(id => lit[id]);
        if (ns.some(id => byId[id] && byId[id].kind === 'mod') || ns.length >= 2) lit[n.id] = true;
      }
    }

    const xs = tree.nodes.map(n => n.x), ys = tree.nodes.map(n => n.y);
    const pad = 520;
    const box = { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad };
    box.w = Math.max(...xs) + pad - box.x;
    box.h = Math.max(...ys) + pad + 300 - box.y;
    const svg = s('svg', { class: 'stree', role: 'img', preserveAspectRatio: 'xMidYMid meet' }, defs());
    svg.append(s('rect', { class: 'mapbg', x: box.x - 4000, y: box.y - 4000, width: box.w + 8000, height: box.h + 8000, fill: 'url(#bg-glow)' }));

    const lines = s('g'), litLines = s('g');
    for (const [a, b, corners] of tree.links) {
      const A = byId[a], B = byId[b];
      if (!A || !B) continue;
      const pts = [[A.x, A.y], ...(corners || []), [B.x, B.y]].map(p => p.join(',')).join(' ');
      const on = lit[a] && lit[b];
      (on ? litLines : lines).append(s('polyline', { class: 'sl' + (on ? ' on' : ''), points: pts }));
    }
    svg.append(lines, litLines);

    const nodesG = s('g'), labels = s('g');
    for (const n of tree.nodes) {
      const pts = points[n.id] || 0;
      const on = pts > 0;
      const tip = 's:' + n.id;
      if (n.kind === 'hub') {
        nodesG.append(s('circle', { class: 'sh' + (lit[n.id] ? ' on' : ''), cx: n.x, cy: n.y, r: 62 }));
      } else if (n.kind === 'mod') {
        const R = on ? 205 : 175;
        nodesG.append(s('g', { class: 'sm' + (on ? ' on' : ''), 'data-tip': tip },
          s('polygon', { class: 'fr', points: `${n.x},${n.y - R} ${n.x + R},${n.y} ${n.x},${n.y + R} ${n.x - R},${n.y}` }),
          icon(n.icon, n.x - R * 0.78, n.y - R * 0.78, R * 1.56, R * 1.56, 'cl-di'),
          s('polygon', { class: 'rim', points: `${n.x},${n.y - R} ${n.x + R},${n.y} ${n.x},${n.y + R} ${n.x - R},${n.y}` })));
      } else {
        const round = n.kind === 'passive';
        const R = 290;
        const frame = round
          ? s('circle', { class: 'fr', cx: n.x, cy: n.y, r: R })
          : s('rect', { class: 'fr', x: n.x - R, y: n.y - R, width: 2 * R, height: 2 * R, rx: 70 });
        const rim = round
          ? s('circle', { class: 'rim', cx: n.x, cy: n.y, r: R })
          : s('rect', { class: 'rim', x: n.x - R, y: n.y - R, width: 2 * R, height: 2 * R, rx: 70 });
        nodesG.append(s('g', { class: 'ss' + (on ? ' on' : ''), 'data-tip': tip },
          frame, icon(n.icon, n.x - R + 34, n.y - R + 34, 2 * R - 68, 2 * R - 68, round ? 'cl-ci' : 'cl-sq'), rim));
        if (on) {
          labels.append(s('text', { class: 'sname', x: n.x, y: n.y + R + 250, 'text-anchor': 'middle' }, n.name));
          labels.append(s('g', { class: 'srank' },
            s('rect', { x: n.x + R - 250, y: n.y + R - 210, width: 360, height: 270, rx: 135 }),
            s('text', { x: n.x + R - 70, y: n.y + R + 13, 'text-anchor': 'middle' }, pts)));
        }
      }
    }
    svg.append(nodesG, labels);
    panZoom(svg, box);
    return svg;
  }

  window.DovBoards = { drawParagon, drawSkillTree };
})();
